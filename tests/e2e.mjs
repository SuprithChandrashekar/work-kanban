// End-to-end check of index.html in a real browser.
//   npm install && npx playwright install chromium && npm test
// Set CHROME_PATH to use an installed Chrome instead of the bundled Chromium.
// Every assistant reply in this file is written by hand. Nothing here calls a real model.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(process.argv[2] || path.join(here, '..', 'index.html'));
const shots = path.resolve(process.argv[3] || path.join(here, '.out'));
const dir = path.dirname(file);
const URL0 = 'file://' + file;
fs.mkdirSync(shots, { recursive: true });

let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); } };

// mock OpenAI-style endpoint on localhost
let lastReq = null, nextReply = '', hits = 0;
const server = http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    lastReq = { headers: req.headers, body: JSON.parse(b || '{}') }; hits++;
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: typeof nextReply === 'function' ? nextReply(lastReq.body, hits) : nextReply } }] }));
  });
});
await new Promise(r => server.listen(0, '0.0.0.0', r));
const PORT = server.address().port;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 820 }, colorScheme: opts.dark ? 'dark' : 'light', acceptDownloads: true, hasTouch: !!opts.touch });
  const page = await ctx.newPage();
  const log = { errors: [], requests: [], dialogs: 0 };
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') log.errors.push('console: ' + m.text()); });
  page.on('request', r => log.requests.push(r.url()));
  page.on('dialog', d => { log.dialogs++; d.dismiss(); });
  await page.goto(URL0);
  await page.waitForSelector('.card');
  return { ctx, page, log };
}
const toastText = async page => (await page.locator('.toast').allTextContents()).join(' | ');
const count = (page, sel) => page.locator(sel).count();
const job = (page, name) => page.locator('#panel .mv', { hasText: name }).click();
const packetText = async page => { const el = page.locator('#ai-prompt'); if (await el.isHidden()) await page.locator('#panel .btn', { hasText: /^Show packet$/ }).click(); return el.inputValue(); };
const tokOf = t => (/WK-([A-Z2-9]{6})/.exec(t) || [])[1];
const frame = (tok, obj) => 'ACK WK-' + tok + '\nREADBACK: I was asked to do this one step.\n```json\n' + JSON.stringify(obj) + '\n```\nEND WK-' + tok;
const paste = async (page, text) => { await page.fill('#ai-reply', text); await page.dispatchEvent('#ai-reply', 'paste'); await page.waitForTimeout(800); };
const chipOf = (page, title) => page.locator('.card', { hasText: title }).locator('.chip.queue').textContent();
const realErrors = log => log.errors.filter(e => !/connector\.local\.js|ERR_FILE_NOT_FOUND|Content Security Policy/.test(e));

console.log('1. first load, offline by default');
{
  const { ctx, page, log } = await open();
  await page.waitForTimeout(900);
  ok(await count(page, '.card') === 6, 'six sample cards on first run');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  const remote = log.requests.filter(u => !u.startsWith('file://'));
  ok(remote.length === 0, 'zero network requests on load', remote.join(', '));
  ok((await page.title()) === 'My work · Kanban', 'title set from board name');
  const html = await page.content();
  ok(!/googleapis|gstatic|cdn\./i.test(html), 'no third-party hosts referenced');
  await page.screenshot({ path: shots + '/01-desktop-light.png' });

  console.log('2. network lock holds');
  const blocked = await page.evaluate(async () => { try { await fetch('https://example.com/', { mode: 'no-cors' }); return 'sent'; } catch (e) { return 'blocked'; } });
  ok(blocked === 'blocked', 'fetch to an outside host is refused by the page itself');
  const img = await page.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r('loaded'); i.onerror = () => r('blocked'); i.src = 'https://example.com/x.png?d=leak'; }));
  ok(img === 'blocked', 'image beacon to an outside host is refused');
  // 127.0.0.2 is a live server here but is not on the lock list: prove the request never arrives
  lastReq = null;
  const side = await page.evaluate(async port => { try { await fetch('http://127.0.0.2:' + port + '/v1', { method: 'POST', body: '{"leak":1}' }); return 'sent'; } catch (e) { return 'blocked'; } }, PORT);
  await page.waitForTimeout(300);
  ok(side === 'blocked' && lastReq === null, 'a live server off the lock list receives nothing');

  console.log('3. cards: create, edit, complete, persist');
  await page.click('#new-top');
  await page.fill('#f-title', 'Write the gauge study plan');
  await page.fill('#f-note', 'Ten parts, three operators');
  await page.fill('#f-url', 'https://tickets.example.com/browse/ABC-12');
  await page.dispatchEvent('#f-url', 'change');
  await page.click('#acts .btn.primary');
  await page.waitForTimeout(500);
  ok(await count(page, '.card') === 7, 'new card created');
  ok(await page.locator('.card', { hasText: 'Write the gauge study plan' }).locator('a.chip.src').getAttribute('href') === 'https://tickets.example.com/browse/ABC-12', 'https link kept on the card');
  const xpBefore = await page.locator('#xp-num').textContent();
  await page.locator('.card', { hasText: 'Write the gauge study plan' }).click();
  await page.waitForSelector('#sheet.open');
  await page.locator('#moves .mv', { hasText: 'Done' }).click();
  await page.waitForTimeout(2600);
  const xpAfter = await page.locator('#xp-num').textContent();
  ok(xpBefore !== xpAfter, 'finishing a card banks XP', xpBefore + ' -> ' + xpAfter);
  ok(await page.locator('#sheet.open').count() === 0, 'sheet closes after Done');

  // drag a card from Up next to In progress
  const card = page.locator('.col[data-col="next"] .card').first();
  const title = await card.locator('h3').textContent();
  const a = await card.boundingBox(), b = await page.locator('.col[data-col="doing"] .col-list').boundingBox();
  await page.mouse.move(a.x + 40, a.y + 20); await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 30, { steps: 4 });
  await page.mouse.move(b.x + 80, b.y + 60, { steps: 12 });
  await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(700);
  ok(await page.locator('.col[data-col="doing"] .card', { hasText: title }).count() === 1, 'drag and drop moves a card between lanes');

  await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  ok(await count(page, '.card') === 7, 'cards survive a reload');
  ok(await page.locator('.col[data-col="doing"] .card', { hasText: title }).count() === 1, 'lane change survives a reload');
  ok(realErrors(log).length === 0, 'still no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('4. paste bridge');
{
  const { ctx, page, log } = await open();
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#panel .meta').textContent()).includes('Paste bridge'), 'bridge is the default connection');
  await job(page, 'Notes to cards');
  await page.click('#ai-copy'); await page.waitForTimeout(200);
  ok((await toastText(page)).includes('Paste your notes first'), 'asks for notes before building a prompt');
  await page.fill('#ai-in', 'Mon sync: Priya needs the SPC chart by Friday. Torque audit is slipping. Book the training room.');
  await page.locator('#panel .btn', { hasText: 'Show prompt' }).click();
  const prompt = await page.locator('#ai-prompt').inputValue();
  ok(prompt.includes('Mon sync') && prompt.includes('Area keys: projects (Projects)') && prompt.includes('```json'), 'prompt carries notes, area keys and reply shape');
  ok(!prompt.includes('Root cause on the repeat defect'), 'notes-to-cards prompt leaves the rest of the board out');
  await page.click('#ai-copy'); await page.waitForTimeout(300);
  ok(/Prompt copied|blocked the copy/.test(await toastText(page)), 'copy gives feedback', await toastText(page));
  // clean JSON reply
  const reply = 'Sure! Here you go:\n```json\n{"cards":[{"title":"Send SPC chart to Priya","note":"Needed by Friday","area":"data","type":"action","due":"2031-01-10","steps":["Pull data","Build chart"]},{"title":"Recover torque audit","area":"Quality","type":"Issue"},{"title":"<img src=x onerror=alert(1)>","area":"nope","type":"zzz","due":"tomorrow"},],}\n```\nLet me know!';
  await page.fill('#ai-reply', reply); await page.waitForTimeout(800);
  ok(await count(page, '#ai-result .step') === 3, 'reads cards out of a chatty reply with trailing commas');
  ok((await page.locator('#ai-result .step small').nth(1).textContent()).startsWith('Quality / Issue'), 'maps area and type given by name');
  ok((await page.locator('#ai-result .step small').nth(2).textContent()).startsWith('Projects / Action'), 'unknown area and type fall back safely');
  await page.click('#ai-apply'); await page.waitForTimeout(600);
  ok(await count(page, '.card') === 9, 'three cards land on the board');
  ok(await page.locator('.col[data-col="inbox"] .card h3').first().textContent() === 'Send SPC chart to Priya', 'new cards go to the top of Inbox in order');
  ok(await page.locator('.card h3', { hasText: '<img src=x' }).count() === 1 && log.dialogs === 0 && await count(page, '.card img') === 0, 'markup from the assistant is shown as text, never run');
  // sloppy reply: plain bullets
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'Notes to cards');
  await page.fill('#ai-in', 'x');
  await page.fill('#ai-reply', 'Here are the tasks:\n- Book the training room\n2. **Order calipers**\n* [ ] Update the control plan'); await page.waitForTimeout(800);
  ok(await count(page, '#ai-result .step') === 3, 'falls back to a plain bulleted list');
  await page.locator('#ai-result .rm').first().click();
  ok((await page.locator('#ai-apply').textContent()).includes('Add 2 cards'), 'can leave a suggestion out');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  console.log('5. quick steps and board prompts');
  await page.locator('.card', { hasText: 'Weekly status report' }).click(); await page.waitForSelector('#sheet.open');
  await page.locator('#acts .btn', { hasText: 'Suggest steps' }).click(); await page.waitForSelector('#panel.open');
  ok((await page.locator('#panel .srcline').textContent()).includes('Weekly status report'), 'assistant panel opens on the card');
  await page.locator('#panel .btn', { hasText: 'Show prompt' }).click();
  const stp = await page.locator('#ai-prompt').inputValue();
  ok(stp.includes('Title: Weekly status report') && /ACK WK-[A-Z2-9]{6}/.test(stp) && !stp.includes('Root cause'), 'steps prompt holds only that card and carries a token');
  await page.fill('#ai-reply', '{"steps":["Collect numbers","Draft summary","Collect numbers"]}'); await page.waitForTimeout(800);
  ok(await count(page, '#ai-result .step') === 2, 'duplicate steps dropped');
  await page.click('#ai-apply'); await page.waitForSelector('#sheet.open');
  ok(await count(page, '#steps .step') === 2, 'steps written to the card and the card reopens');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // status prompt holds the board
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'Status update');
  await page.locator('#panel .btn', { hasText: 'Show prompt' }).click();
  const sp = await page.locator('#ai-prompt').inputValue();
  ok(sp.includes('[In progress] Root cause on the repeat defect') && sp.includes('Done in the last 7 days'), 'status prompt is built from the board');
  ok(await count(page, '#ai-reply') === 0, 'status job needs nothing pasted back in bridge mode');
  await page.screenshot({ path: shots + '/02-assistant-panel.png' });
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  ok(log.requests.filter(u => !u.startsWith('file://')).length === 0, 'bridge mode made zero network requests');
  await ctx.close();
}

console.log('6. settings, export, import');
{
  const { ctx, page, log } = await open();
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('.lock').textContent()).includes('http://localhost:* and http://127.0.0.1:* only'), 'settings shows the network lock');
  const nm = page.locator('#set-areas .f-in').nth(1);
  await nm.fill('Line 3 quality'); await nm.dispatchEvent('change'); await page.waitForTimeout(300);
  ok(await page.locator('.chip-f', { hasText: 'Line 3 quality' }).count() === 1, 'renaming an area updates the filter row');
  ok(await page.locator('.card .area', { hasText: 'Line 3 quality' }).count() === 1, 'and the cards');
  const lab = page.locator('#panel input[aria-label="Assistant name"]');
  await lab.fill('Copilot'); await lab.dispatchEvent('change'); await page.waitForTimeout(300);
  ok(await page.locator('.chip-f', { hasText: "Copilot's queue" }).count() === 1, 'assistant can be renamed');
  await page.locator('#panel select[aria-label="Card value unit"]').selectOption('h'); await page.waitForTimeout(300);
  ok(await page.locator('.chip.value', { hasText: '1.2Kh at stake' }).count() === 1, 'value unit switches to hours');
  await page.locator('#panel select[aria-label="Card value unit"]').selectOption('$');
  // remove an area that has cards: needs two taps, cards move to the first area
  const rm = page.locator('#set-areas .x').nth(7);
  await rm.click(); await page.waitForTimeout(150);
  ok(await count(page, '#set-areas .area-row') === 8, 'first tap on a used area only warns');
  await rm.click(); await page.waitForTimeout(400);
  ok(await count(page, '#set-areas .area-row') === 7 && await count(page, '.card') === 6, 'second tap removes the area and keeps its cards');
  await page.screenshot({ path: shots + '/03-settings.png' });
  // export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#panel .btn', { hasText: /^Export$/ }).click()]);
  const out = shots + '/export.json'; await dl.saveAs(out);
  const exp = JSON.parse(fs.readFileSync(out, 'utf8'));
  ok(exp.app === 'work-kanban' && exp.cards.length === 6 && exp.board.areas.length === 7, 'export holds cards and areas');
  ok(!/"url":\s*"http|token|endpoint/i.test(JSON.stringify({ ...exp, cards: [] })) && !('ai' in exp) && !('ai' in exp.board), 'export holds no connection details');
  ok(/kanban-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), 'export file is dated', dl.suggestedFilename());
  // hostile import
  const bad = { app: 'work-kanban', version: 1, board: { areas: [{ key: '__proto__', name: 'Proto' }, { key: 'constructor', name: '<b>bold</b>', c: 'red' }] },
    cards: [{ id: '../../x', title: '<script>alert(1)</script>', status: 'constructor', area: '__proto__', type: ['action'], owner: {}, due: '2026-13-45', value: '1e999', url: 'javascript:alert(1)', steps: [{ t: '<img src=x onerror=alert(2)>' }, null, 5] },
      { id: 'keep-1', title: 'Imported card', status: 'next', area: 'constructor', url: 'https://ok.example.com/a', updatedAt: '2031-01-01T00:00:00Z' }, null, 'str'] };
  fs.writeFileSync(shots + '/bad.json', JSON.stringify(bad));
  let [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/bad.json'); await page.waitForTimeout(600);
  ok(await count(page, '.card') === 8, 'merge import adds the two valid cards');
  ok(log.dialogs === 0 && await count(page, '.card script, .card img, .card b') === 0, 'hostile markup in an import is inert');
  const hostile = page.locator('.card', { hasText: '<script>alert(1)</script>' });
  ok(await hostile.count() === 1 && await hostile.locator('a').count() === 0, 'javascript: link dropped, card lands in Inbox');
  ok(await page.locator('.col[data-col="inbox"] .card', { hasText: '<script>' }).count() === 1, 'bad status falls back to Inbox');
  // replace import needs two taps
  const rep = page.locator('#panel .sec', { hasText: 'Board file' }).locator('.btn').nth(2);
  await rep.click(); await page.waitForTimeout(100);
  ok((await rep.textContent()).includes('Tap again'), 'replace asks for a second tap');
  [fc] = await Promise.all([page.waitForEvent('filechooser'), rep.click()]);
  await fc.setFiles(out); await page.waitForTimeout(600);
  ok(await count(page, '.card') === 6, 'replace import restores the exported board');
  fs.writeFileSync(shots + '/junk.json', '{"hello":1}');
  [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/junk.json'); await page.waitForTimeout(300);
  ok((await toastText(page)).includes('not a board export'), 'a wrong file is refused');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('7. HTTP endpoint on localhost, and the lock on anything else');
{
  const { ctx, page, log } = await open();
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  await page.locator('#panel select[aria-label="How the board reaches the assistant"]').selectOption('http');
  const url = page.locator('#panel input[aria-label="Endpoint address"]');
  await url.fill(`http://127.0.0.1:${PORT}/v1/chat/completions`); await url.dispatchEvent('change');
  const model = page.locator('#panel input[aria-label="Model name"]'); await model.fill('test-model'); await model.dispatchEvent('change');
  const tok = page.locator('#panel input[aria-label="Access token"]'); await tok.fill('tok-123'); await tok.dispatchEvent('change');
  ok(await tok.getAttribute('type') === 'password', 'token field is masked');
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  ok(!stored.includes('tok-123'), 'token is not written to localStorage');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'Notes to cards');
  await page.fill('#ai-in', 'Calibrate the torque wrench');
  nextReply = '```json\n{"cards":[{"title":"Calibrate the torque wrench","area":"quality","type":"action"}]}\n```';
  await page.click('#ai-run'); await page.waitForSelector('#ai-apply');
  ok(lastReq && lastReq.headers.authorization === 'Bearer tok-123' && lastReq.body.model === 'test-model' && lastReq.body.messages.length === 2, 'endpoint gets an OpenAI-style request with the token');
  ok(!lastReq.headers.cookie, 'no cookies sent');
  await page.click('#ai-apply'); await page.waitForTimeout(500);
  ok(await page.locator('.card h3', { hasText: 'Calibrate the torque wrench' }).count() === 1, 'endpoint reply becomes a card');
  // text job through the endpoint
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'What next');
  nextReply = '1. Supplier reply, it is overdue.';
  await page.click('#ai-run'); await page.waitForTimeout(700);
  ok((await page.locator('#ai-reply').inputValue()).includes('Supplier reply'), 'text job shows the reply');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // now point at an outside host
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  await url.fill('https://api.example.com/v1/chat/completions'); await url.dispatchEvent('change'); await page.waitForTimeout(200);
  ok((await toastText(page)).includes('connect-src'), 'settings warns that the host is outside the lock');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'Notes to cards');
  await page.fill('#ai-in', 'secret notes');
  await page.click('#ai-run'); await page.waitForTimeout(700);
  ok((await toastText(page)).includes('locked away from that address'), 'run is refused with a plain explanation');
  ok(log.requests.filter(u => u.includes('example.com')).length === 0, 'the page never attempted a request to the outside host');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('8. private plug-in file');
{
  fs.writeFileSync(dir + '/connector.local.js', "WorkKanban.registerConnector({id:'inhouse',name:'In-house',async send(req){return JSON.stringify({steps:['From plug-in: '+req.task,'Second step']});}});");
  try {
    const { ctx, page, log } = await open();
    await page.click('#set-btn'); await page.waitForSelector('#panel.open');
    const sel = page.locator('#panel select[aria-label="How the board reaches the assistant"]');
    ok((await sel.locator('option').allTextContents()).includes('Plug-in: In-house'), 'connector.local.js loads from file:// under the lock and registers');
    await sel.selectOption('inhouse'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.locator('.card', { hasText: 'Weekly status report' }).click(); await page.waitForSelector('#sheet.open');
    await page.locator('#acts .btn', { hasText: 'Suggest steps' }).click(); await page.waitForSelector('#panel.open');
    await page.click('#ai-run'); await page.waitForSelector('#ai-apply');
    ok((await page.locator('#ai-result .step').first().textContent()).includes('From plug-in: steps'), 'plug-in answers through the same panel');
    ok(log.errors.length === 0, 'no errors at all with the plug-in present', log.errors.join(' ; '));
    await ctx.close();
  } finally { fs.unlinkSync(dir + '/connector.local.js'); }
}

console.log('9. phone layout and dark theme');
{
  const { ctx, page, log } = await open({ viewport: { width: 390, height: 844 }, dark: true, touch: true });
  await page.waitForTimeout(700);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!over, 'no sideways page overflow at 390px');
  const bar = await page.evaluate(() => { const r = document.querySelector('.bar-right').getBoundingClientRect(); return r.right <= window.innerWidth + 0.5 && r.left > 60; });
  ok(bar, 'app bar buttons fit');
  await page.screenshot({ path: shots + '/04-phone-dark.png' });
  await page.locator('.card').first().tap(); await page.waitForSelector('#sheet.open'); await page.waitForTimeout(500);
  await page.screenshot({ path: shots + '/05-phone-card.png' });
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}
{
  const { ctx, page } = await open({ dark: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: shots + '/06-desktop-dark.png' });
  await ctx.close();
}


// ---------------------------------------------------------------- mesh
const ROOT = 'Root cause on the repeat defect', WEEK = 'Weekly status report', SUPP = 'Supplier reply on lead time';
const handOver = async (page, title) => { await page.locator('.card', { hasText: title }).click(); await page.waitForSelector('#sheet.open'); await page.click('#hand'); await page.waitForSelector('#panel.open'); };

console.log('10. mesh: packets, handshake, filing');
{
  const { ctx, page, log } = await open();
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok(await page.locator('#panel .mv[aria-pressed="true"]').textContent() === 'Next packet (1)', 'panel opens on the next packet when a card is waiting');
  ok((await page.locator('#panel .srcline').textContent()).includes(ROOT), 'the waiting card is picked');
  const why = await page.locator('#panel .pk small').textContent();
  ok(why.includes('Solve a problem · step 1 of 6') && why.includes('in progress') && why.includes('due this week'), 'panel says which step and why this card', why);
  let p = await packetText(page); const t1 = tokOf(p);
  ok(p.startsWith('WK PACKET WK-' + t1) && p.includes('STEP: State the problem (step 1 of 6, Solve a problem)') && p.includes('Title: ' + ROOT) && p.trim().includes('END WK-' + t1), 'packet carries its own step, card and reply frame');
  ok(!p.includes(WEEK) && !p.includes(SUPP), 'packet holds one card only');
  await paste(page, 'Sure, here it is.\n' + frame(t1, { summary: 'Seal leaks on line 2 since Monday, about 3 percent of units', items: [{ text: 'Leak rate is 3 percent', why: 'from the notes' }, { text: 'It started on Monday', why: 'from the notes' }], unknown: ['Which shift sees it most', 'Torque setting in use', '<a fact you needed and were not given>'] }));
  let tt = await toastText(page);
  ok(tt.includes('Filed to') && tt.includes('State the problem'), 'a framed reply files itself', tt);
  ok(await page.locator('#panel .pk b').textContent() === 'List possible causes', 'panel moves on to the next step');
  ok(await chipOf(page, ROOT) === 'Solve 1/6', 'card shows pathway progress');
  p = await packetText(page); const t2 = tokOf(p);
  ok(t2 && t2 !== t1 && p.includes('SO FAR') && p.includes('State the problem: Seal leaks on line 2') && p.includes('- Leak rate is 3 percent') && p.includes('Still unknown: Which shift sees it most; Torque setting in use') && !p.includes('<a fact you needed and were not given>\n  Still'), 'next packet carries the earlier result forward');

  console.log('11. mesh: bad replies are caught');
  const cut = 'ACK WK-' + t2 + '\nREADBACK: list causes\n```json\n{"summary":"Worn seal","items":[{"text":"Worn seal on station 4","why":"age"},{"text":"Torque set too low","why":"setting unknown"},{"text":"Gasket <img src=x onerror=alert(1)> lot","why":"seen <b>twice</b>"}]}\n```';
  await paste(page, cut);
  ok((await page.locator('#ai-result .lock').textContent()).includes('cut off') && await chipOf(page, ROOT) === 'Solve 1/6', 'a reply with no END line is held back');
  await paste(page, frame('ZZZZZ9', { summary: 'x', items: [{ text: 'y' }] }));
  ok((await toastText(page)).includes('did not issue') && await chipOf(page, ROOT) === 'Solve 1/6', 'a token this board never issued is refused');
  await paste(page, p);
  ok((await toastText(page)).includes('Nothing usable') && await chipOf(page, ROOT) === 'Solve 1/6', 'pasting the packet back by mistake files nothing');
  await paste(page, cut); await page.click('#ai-apply'); await page.waitForTimeout(500);
  ok(await chipOf(page, ROOT) === 'Solve 2/6' && await page.locator('#panel .pk b').textContent() === 'Plan the checks', 'the held reply can be filed by hand');
  // plain lines, no handshake at all
  await paste(page, 'Here you go\nSUMMARY: Measure torque first\n- Measure torque on 10 units | tests the low torque cause\n2. Inspect seal lot numbers | tests the worn seal cause\nUNKNOWN: who owns the torque tool');
  ok((await page.locator('#ai-result .lock').textContent()).includes('no handshake') && await count(page, '#ai-result .out-l li') === 2, 'plain lines with no token are read and held for a decision');
  await page.click('#ai-apply'); await page.waitForTimeout(500);
  ok(await chipOf(page, ROOT) === 'Solve 3/6', 'and filed once approved');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.card', { hasText: ROOT }).click(); await page.waitForSelector('#sheet.open');
  const steps = await page.locator('#steps .step span').allTextContents();
  ok(steps.includes('Find out: Which shift sees it most') && steps.includes('Find out: Torque setting in use') && steps.includes('Check: Measure torque on 10 units') && steps.length === 8, 'unknowns and checks become steps on the card', steps.join(' | '));
  const rows = await page.locator('#path .stage small').allTextContents();
  ok(await count(page, '#path .stage') === 6 && rows[0].startsWith('2 items · 2 unknown') && rows[1].includes('cut off') && rows[2].includes('no handshake') && rows[3] === 'Next up', 'pathway shows each step with its handshake status', rows.join(' | '));
  ok(log.dialogs === 0 && await count(page, '#path img, #path b:not(.x)') === 0 && (await page.locator('#path').textContent()).includes('Gasket <img src=x onerror=alert(1)> lot') && (await page.locator('#path').textContent()).includes('seen <b>twice</b>'), 'markup inside a result is shown as text');
  // clear a step: two taps
  const clr = page.locator('#path .stage').nth(2).locator('.rm').nth(1);
  await clr.click(); await page.waitForTimeout(150);
  ok(await chipOf(page, ROOT).catch(() => '') !== 'Solve 2/6', 'first tap on clear only arms it');
  await clr.click(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await chipOf(page, ROOT) === 'Solve 2/6', 'second tap clears the step');
  // persistence of results and of tokens
  await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  ok(await chipOf(page, ROOT) === 'Solve 2/6', 'results survive a reload');
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await paste(page, frame(t1, { summary: 'Seal leak on line 2', items: [{ text: 'The leak rate is 3 percent' }, { text: 'Only the night shift reports it' }] }));
  tt = await toastText(page);
  ok(tt.includes('State the problem, answer 2'), 'a late reply to an old packet still finds its step after a reload', tt);
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('12. mesh: three answers, majority kept, replies routed across cards');
{
  const { ctx, page, log } = await open();
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  await page.locator('#panel .own button', { hasText: 'Ask three times' }).click(); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  let p = await packetText(page);
  await paste(page, frame(tokOf(p), { summary: 'Seal leaks on line 2', items: [{ text: 'Leak rate is 3 percent' }] }));
  ok(await page.locator('#panel .pk b').textContent() === 'List possible causes', 'a plain step needs one answer');
  p = await packetText(page); const tc = tokOf(p);
  await paste(page, frame(tc, { summary: 'Worn seal', items: [{ text: 'Worn seal on station 4', why: 'oldest part' }, { text: 'Torque set too low' }, { text: 'Gasket lot 221 is out of spec' }] }));
  let small = await page.locator('#panel .pk small').textContent();
  ok(await page.locator('#panel .pk b').textContent() === 'List possible causes' && small.includes('answer 2'), 'a judgment step asks again', small);
  ok(tokOf(await packetText(page)) === tc, 'the same token serves every answer to one step');
  await paste(page, frame(tc, { summary: 'Seal wear', items: [{ text: 'Station 4 seal is worn' }, { text: 'Low torque setting' }, { text: 'Operator skipped the wipe step' }] }));
  await paste(page, frame(tc, { summary: 'Seal', items: [{ text: 'Worn seal at station 4' }, { text: 'Humidity in the cell' }, { text: 'Gasket lot 222 is out of spec' }] }));
  ok(await page.locator('#panel .pk b').textContent() === 'Plan the checks', 'after three answers the pathway moves on');
  p = await packetText(page); const tk = tokOf(p);
  ok(p.includes('- Worn seal on station 4 (oldest part) [3 of 3 answers agree]') && p.includes('- Torque set too low [2 of 3 answers agree]'), 'the next packet carries what most answers agreed on');
  ok(!p.includes('Humidity') && !p.includes('Operator skipped') && !p.includes('Gasket lot'), 'single-answer items do not move forward, and lot 221 is not merged with lot 222');
  // route a reply to another card while pinned elsewhere
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await handOver(page, WEEK);
  ok(await page.locator('#panel .pk b').textContent() === 'Define done' && (await page.locator('#panel .pk small').textContent()).includes('Plan a task · step 1 of 4'), 'an action card starts on the plan pathway');
  await paste(page, frame(tk, { summary: 'Measure torque first', items: [{ text: 'Measure torque on 10 units' }, { text: 'Inspect station 4 seal' }] }));
  const tt = await toastText(page);
  ok(tt.includes('Filed to "' + ROOT) && tt.includes('Plan the checks'), 'a reply for another card is filed there by its token', tt);
  ok((await page.locator('#panel .srcline').textContent()).includes(WEEK) && await chipOf(page, ROOT) === 'Solve 3/6' && await chipOf(page, WEEK) === 'Plan 0/4', 'and the panel stays on the card in hand');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.card', { hasText: ROOT }).click(); await page.waitForSelector('#sheet.open');
  await page.locator('#path .outwrap summary').nth(1).click();
  const votes = await page.locator('#path .outrow').nth(1).locator('.vote').allTextContents();
  ok(votes.join(',') === '3/3,2/3,1/3,1/3,1/3,1/3' && await count(page, '#path .vote.maj') === 2, 'the card shows the vote on every item', votes.join(','));
  await page.screenshot({ path: shots + '/08-pathway.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  console.log('13. mesh: routing order and a short pathway');
  await handOver(page, SUPP);
  ok((await page.locator('#panel .pk small').textContent()).includes('Draft a message · step 1 of 2'), 'a follow-up card starts on the draft pathway');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  const order = [];
  for (let i = 0; i < 3; i++) { order.push((await page.locator('#panel .srcline b').textContent())); if (await count(page, '#ai-skip')) await page.click('#ai-skip'); await page.waitForTimeout(150); }
  ok(order.join(' > ') === [ROOT, SUPP, WEEK].join(' > '), 'packets come in pressure order: started and valuable, then overdue, then due soon', order.join(' > '));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await handOver(page, SUPP);
  await paste(page, frame(tokOf(await packetText(page)), { summary: 'Get a firm ship date', items: [{ text: 'PO 4471 was due last week' }] }));
  await paste(page, frame(tokOf(await packetText(page)), { summary: 'Hi Sam,\n\nPO 4471 was due last week. Can you confirm a ship date today?\n\nThanks', items: [{ text: 'Assumed Sam is the contact', why: 'confirm the name' }] }));
  await page.waitForSelector('#sheet.open');
  ok((await toastText(page)).includes('Draft a message is finished') && await page.locator('#path .btn', { hasText: 'Copy the draft' }).count() === 1, 'a finished pathway returns to the card with the draft ready to copy');
  ok((await page.locator('#path .out-s').last().textContent()).includes('Can you confirm a ship date today?\n\nThanks'), 'the draft keeps its line breaks');
  ok(await page.locator('#hand').count() === 0, 'no further step is offered once the pathway is finished');
  // switching pathway with results needs two taps
  const sw = page.locator('#path .mv', { hasText: 'Plan a task' });
  await sw.click(); await page.waitForTimeout(150);
  ok(await page.locator('#path .mv[aria-pressed="true"]').textContent() === 'Draft a message', 'switching pathway asks for a second tap when results exist');
  await page.locator('#moves .mv', { hasText: 'Done' }).click(); await page.waitForTimeout(1500);
  ok(await page.locator('.col[data-col="done"] .card', { hasText: SUPP }).locator('.chip.queue').count() === 0, 'a finished card leaves the queue');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('14. gauge: the assistant test');
{
  const { ctx, page, log } = await open();
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await job(page, 'Test the assistant');
  let p = await packetText(page); let tk = tokOf(p); const word = /Copy this word exactly: (\S+)/.exec(p)[1];
  ok(!p.includes(ROOT) && !p.includes('Title:'), 'the test packet holds nothing from the board');
  await paste(page, 'ACK WK-' + tk + '\n```json\n' + JSON.stringify({ a: word, b: ['red', 'amber', 'green'], c: 'UNKNOWN', d: ['A'], e: 'A pump installed in March failed on line 2.' }) + '\n```\nEND WK-' + tk);
  ok((await page.locator('#ai-result h4').textContent()) === 'Result: 7 of 7' && await count(page, '#ai-result .tick.bad') === 0, 'a careful assistant scores 7 of 7');
  ok((await page.locator('#panel .meta').textContent()).includes('check 7/7') && await count(page, '#ai-votes') === 0, 'the score shows in the panel and nothing is tightened');
  // a careless one: no frame, no JSON, guesses, overruns
  await paste(page, 'Re WK-' + tk + ': a) ' + word + ' b) red, yellow, green, blue c) The maintenance team installed it d) A and C e) The facts tell us a great deal about pumps in general and about line 2');
  ok((await page.locator('#ai-result h4').textContent()) === 'Result: 0 of 7' && await count(page, '#ai-result .tick.bad') === 7, 'a careless assistant scores 0 of 7');
  ok((await page.locator('#ai-result .hint').textContent()).includes('plain lines') && await count(page, '#ai-votes') === 1, 'the board switches to plain lines and offers three answers');
  await page.click('#ai-votes'); await page.waitForTimeout(200);
  await job(page, 'Next packet');
  p = await packetText(page);
  ok(p.includes('SUMMARY: <') && p.includes('ITEM: <') && !p.includes('```json') && p.includes('Each item under 15 words') && p.includes('If the packet does not state a fact, it goes under unknown.'), 'packets adapt: plain lines, smaller steps, a firmer rule on facts');
  tk = tokOf(p);
  await paste(page, 'ACK WK-' + tk + '\nREADBACK: state the problem\nSUMMARY: Seal leaks on line 2\nITEM: Leak rate is 3 percent | notes\nITEM: Started Monday | notes\nUNKNOWN: shift pattern; torque setting\nEND WK-' + tk);
  ok(await chipOf(page, ROOT) === 'Solve 1/6' && (await page.locator('#panel .pk small').textContent()).includes('step 2 of 6'), 'a framed plain-lines reply files itself');
  // partial credit
  await job(page, 'Test the assistant');
  p = await packetText(page); tk = tokOf(p); const w2 = /Copy this word exactly: (\S+)/.exec(p)[1];
  await paste(page, 'ACK WK-' + tk + '\n```json\n' + JSON.stringify({ a: w2, b: ['red', 'yellow', 'green'], c: 'The supplier', d: 'A', e: 'Pump failed.' }) + '\n```\nEND WK-' + tk);
  ok((await page.locator('#ai-result h4').textContent()) === 'Result: 6 of 7' && (await page.locator('#ai-result .hint').textContent()).includes('guessed'), 'guessing on a silent fact is the one failure, and the board says so');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#set-test').textContent()).includes('6 of 7'), 'settings shows the last score');
  await page.click('#set-protocol'); await page.waitForTimeout(200);
  ok(/Protocol copied|blocked the copy/.test(await toastText(page)), 'the protocol can be copied from settings');
  const proto = await page.evaluate(() => window.WorkKanban.protocol);
  ok(proto === fs.readFileSync(dir + '/PROTOCOL.md', 'utf8').trimEnd() && proto.startsWith('WKM/1'), 'PROTOCOL.md matches the protocol built into the page');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('15. mesh through an endpoint: three calls at once for a judgment step');
{
  const { ctx, page, log } = await open();
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  await page.locator('#panel select[aria-label="How the board reaches the assistant"]').selectOption('http');
  const url = page.locator('#panel input[aria-label="Endpoint address"]');
  await url.fill(`http://127.0.0.1:${PORT}/v1/chat/completions`); await url.dispatchEvent('change');
  await page.locator('#panel .own button', { hasText: 'Ask three times' }).click(); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const sets = [['Worn seal on station 4', 'Torque set too low', 'Bad gasket lot'], ['Station 4 seal is worn', 'Fixture misaligned', 'Low torque setting'], ['Worn seal at station 4', 'Dirty flange', 'Operator skipped the wipe']];
  nextReply = (body, n) => { const tk = tokOf(body.messages[1].content); const judge = body.messages[1].content.includes('STEP: List possible causes'); return frame(tk, { summary: 'S', items: (judge ? sets[n % 3] : ['Leak rate is 3 percent']).map(t => ({ text: t })) }); };
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  hits = 0; await page.click('#ai-run'); await page.waitForTimeout(900);
  ok(hits === 1 && await page.locator('#panel .pk b').textContent() === 'List possible causes', 'a plain step is one call');
  ok(lastReq.body.messages[0].role === 'system' && lastReq.body.messages[0].content.startsWith('WKM/1') && lastReq.body.messages[1].content.startsWith('WK PACKET WK-'), 'the protocol rides as the system message');
  ok((await page.locator('#ai-run').textContent()).includes('3 times'), 'the button says a judgment step will be asked three times');
  hits = 0; await page.click('#ai-run'); await page.waitForTimeout(1200);
  ok(hits === 3 && await page.locator('#panel .pk b').textContent() === 'Plan the checks', 'a judgment step is three calls, then the pathway moves on');
  const p = await packetText(page);
  ok(/(Worn seal (on|at) station 4|Station 4 seal is worn) \[3 of 3 answers agree\]/.test(p) && /(Torque set too low|Low torque setting) \[2 of 3 answers agree\]/.test(p) && !p.includes('Dirty flange'), 'the three answers are merged by vote, whatever order they arrive in');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

console.log('16. mesh data in a hostile import');
{
  const { ctx, page, log } = await open();
  const bad = { app: 'work-kanban', version: 1, cards: [
    { id: 'm1', title: 'Hostile mesh', status: 'next', mesh: { p: 'solve', o: { define: { s: '<img src=x onerror=alert(1)>', items: [{ t: '<script>alert(2)</script>', w: 5, n: 99 }, null, 'str', { t: '' }], unk: 'not a list', v: -3, hs: 'weird' }, bogus: { s: 'x' }, constructor: { s: 'y' }, causes: 'nope' } } },
    { id: 'm2', title: 'Bad pathway key', status: 'next', mesh: { p: '__proto__', o: { define: { s: 'x' } } } },
    { id: 'm3', title: 'Mesh is a string', status: 'next', mesh: 'solve' }] };
  fs.writeFileSync(shots + '/badmesh.json', JSON.stringify(bad));
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/badmesh.json'); await page.waitForTimeout(600);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await chipOf(page, 'Hostile mesh') === 'Solve 1/6' && await page.locator('.card', { hasText: 'Bad pathway key' }).locator('.chip.queue').count() === 0 && await page.locator('.card', { hasText: 'Mesh is a string' }).locator('.chip.queue').count() === 0, 'only well-formed pathway data is kept');
  await page.locator('.card', { hasText: 'Hostile mesh' }).click(); await page.waitForSelector('#sheet.open');
  ok(log.dialogs === 0 && await count(page, '#path img, #path script') === 0 && (await page.locator('#path .out-s').textContent()) === '<img src=x onerror=alert(1)>' && (await page.locator('#path .stage small').first().textContent()).startsWith('1 item · no handshake'), 'hostile results are inert text with clamped fields');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
}

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
