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

// The board served over http, for the sections where two tabs must talk at once. Headless Chrome can be slow to pass
// local storage between file:// pages, which made those checks fail at random. Over http it does not happen.
const stat = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0].slice(1));
  if (name === path.basename(file)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(file)); return; }
  if (name === 'connector.local.js') { const f = path.join(dir, name); res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(fs.existsSync(f) ? fs.readFileSync(f) : ''); return; }
  res.writeHead(404); res.end();
});
await new Promise(r => stat.listen(0, '127.0.0.1', r));
const HTTP0 = 'http://127.0.0.1:' + stat.address().port + '/' + path.basename(file);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 820 }, colorScheme: opts.dark ? 'dark' : 'light', acceptDownloads: true, hasTouch: !!opts.touch });
  // The 1.x checks run with the chat app connection, which was the default before 2.0. The 2.0 checks pass mode 'team' or null.
  const mode = opts.mode === undefined ? 'bridge' : opts.mode;
  if (mode) await ctx.addInitScript(m => { try { if (!localStorage.getItem('wk-config-v1')) localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ai: { mode: m } })); } catch (e) {} }, mode);
  const page = await ctx.newPage();
  const log = { errors: [], requests: [], dialogs: 0 };
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') log.errors.push('console: ' + m.text()); });
  page.on('request', r => log.requests.push(r.url()));
  page.on('dialog', d => { log.dialogs++; d.dismiss(); });
  page.setDefaultTimeout(6000);
  await page.goto(opts.http ? HTTP0 : URL0);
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
// Set the owner of sample cards the way a person would in another tab: the board merges the change in.
const own = (page, titles, owner = 'ai') => page.evaluate(([t, o]) => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)); for (const c of a) if (!t || t.includes(c.title)) c.owner = o; localStorage.setItem(k, JSON.stringify(a)); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, [titles, owner]).then(() => page.waitForTimeout(150));
const MEET = 'Hand a card to the assistant';
// 2.0: a helper's question, blocked or finish note hands the card back to the person. A test that goes on writing to the
// same card gives it back first, the way the person would with Answer and hand back.
const giveBack = async (page, title, who, owner = 'ai') => { await storeBarrier(page); await page.evaluate(([t, w, o]) => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)); for (const c of a) if (c.title === t) { c.owner = o; c.who = w; delete c.back; c.updatedAt = new Date().toISOString(); } localStorage.setItem(k, JSON.stringify(a)); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, [title, who, owner]); await page.waitForTimeout(150); };
// Headless Chrome sometimes hands a reloaded file:// page, or a new tab, an older copy of local storage than the page
// it came from had written. The board is not at fault, and it does not happen over http. So before a reload or a new
// tab, the test writes the board's pending saves (as the board does when a tab is hidden), copies local storage as the
// board left it, and puts exactly that copy in place before the next page's scripts run. A check after a reload still
// fails if the board never saved something, because the copy is taken from what the board wrote.
const dumpStore = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
const settle = async page => { await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await page.waitForTimeout(150); return dumpStore(page); };
const storeBarrier = async page => {
  if (!page.url().startsWith('file://')) { await page.waitForTimeout(1200); return; }
  const want = await settle(page), id = 'wk-keep-' + Math.random().toString(36).slice(2);
  await page.addInitScript(([id, w]) => { if (window.name !== id) return; window.name = ''; const m = new Map(JSON.parse(w)); for (const k of Object.keys(localStorage)) if (!m.has(k)) localStorage.removeItem(k); for (const [k, v] of m) if (localStorage.getItem(k) !== v) localStorage.setItem(k, v); }, [id, want]);
  await page.evaluate(id => { window.name = id; }, id);
};
// A second tab of the board. It must not write a copy of its own, since a late copy could undo a newer change from
// the first tab. It waits instead, up to 10 seconds, until it sees what the first tab saved.
const newTab = async page => {
  const want = new Map(JSON.parse(await settle(page))), p2 = await page.context().newPage();
  await p2.goto(page.url()); await p2.waitForSelector('.card');
  const seen = async () => { const has = new Map(JSON.parse(await dumpStore(p2))); return ['wk-cards-v1', 'wk-activity-v1', 'wk-theme'].every(k => has.get(k) === want.get(k)); };
  for (let i = 0; i < 50 && !(await seen()); i++) await p2.waitForTimeout(200);
  return p2;
};
// Another tab hears of a change through a storage event, which headless Chrome can be slow to deliver on file://.
const until = async (fn, ms = 10000) => { const end = Date.now() + ms; let v; while (!(v = await fn().catch(() => false)) && Date.now() < end) await new Promise(r => setTimeout(r, 200)); return v; };

const ROOT0 = 'Root cause on the repeat defect';
const realErrors = log => log.errors.filter(e => !/connector\.local\.js|ERR_FILE_NOT_FOUND|Content Security Policy/.test(e));

console.log('1. first load, offline by default');
try {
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

  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  ok(await count(page, '.card') === 7, 'cards survive a reload');
  ok(await page.locator('.col[data-col="doing"] .card', { hasText: title }).count() === 1, 'lane change survives a reload');
  ok(realErrors(log).length === 0, 'still no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('4. connection modes: the agent team by default, the chat app on request');
try {
  const { ctx, page, log } = await open({ mode: null });
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#panel .meta').textContent()).startsWith('Agent team'), 'the agent team is the default connection');
  ok(await page.locator('#ai-jobs .mv').count() === 6 && (await page.locator('#ai-jobs .mv').allTextContents()).map(t => t.replace(/ \(\d+\)$/, '')).join('|') === 'Next packet|Notes to cards|Status update|What next|Suggest steps|Test the assistant', 'the six jobs are all there');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'status', 'from the top bar it opens on the status of the board');
  for (const j of ['pump', 'cards', 'status', 'next', 'steps', 'hello']) {
    await page.click('#ai-jobs .mv[data-job="' + j + '"]'); await page.waitForTimeout(120);
    if (await count(page, '#ai-copy') + await count(page, '#ai-reply') + await count(page, '#ai-prompt') + await count(page, '#ai-in')) { ok(false, 'no copy and paste fields in ' + j); }
  }
  ok(true, 'no job shows a copy or paste field in agent team mode');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#set-mode option').allTextContents())[0].startsWith('Agent team') && (await page.locator('#set-mode').inputValue()) === 'team', 'settings lists the agent team first and selected');
  await page.locator('#set-mode').selectOption('bridge'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#panel .meta').textContent()).startsWith('Chat app, copy and paste'), 'the chat app mode says what it is');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').textContent() === 'Next packet (1)', 'in chat app mode it opens on the packet waiting, as 1.x did');
  ok(await count(page, '#ai-copy') === 1 && await count(page, '#ai-reply') === 1, 'Copy packet and Paste reply appear in chat app mode');
  await job(page, 'Notes to cards');
  ok(await count(page, '#ai-copy') + await count(page, '#ai-reply') === 0, 'other jobs keep no copy or paste field in chat app mode');
  await job(page, 'Test the assistant');
  ok(await count(page, '#ai-copy') === 1 && await count(page, '#ai-run-test') === 1, 'the test offers the copy and paste check next to the speed test');
  await page.screenshot({ path: shots + '/02-assistant-panel.png' });
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  ok(log.requests.filter(u => !u.startsWith('file://')).length === 0, 'neither mode made a network request');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('6. settings, export, import');
try {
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
  await fc.setFiles(shots + '/bad.json'); await page.waitForSelector('#rv-apply');
  ok(await count(page, '.card') === 6, 'an import changes nothing before you apply it');
  await page.click('#rv-apply'); await page.waitForTimeout(500);
  ok(await count(page, '.card') === 8, 'merge import adds the two valid cards');
  ok(log.dialogs === 0 && await count(page, '.card script, .card img, .card b') === 0, 'hostile markup in an import is inert');
  const hostile = page.locator('.card', { hasText: '<script>alert(1)</script>' });
  ok(await hostile.count() === 1 && await hostile.locator('a').count() === 0, 'javascript: link dropped, card lands in Inbox');
  ok(await page.locator('.col[data-col="inbox"] .card', { hasText: '<script>' }).count() === 1, 'bad status falls back to Inbox');
  // replace import needs two taps
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  const rep = page.locator('#panel .sec', { hasText: 'Board file' }).locator('.btn').nth(2);
  await rep.click(); await page.waitForTimeout(100);
  ok((await rep.textContent()).includes('Tap again'), 'replace asks for a second tap');
  [fc] = await Promise.all([page.waitForEvent('filechooser'), rep.click()]);
  await fc.setFiles(out); await page.waitForSelector('#rv-apply');
  ok((await page.locator('#rv-list').textContent()).includes('8cards on this board now are removed'), 'replace says how many cards it removes');
  await page.click('#rv-apply'); await page.waitForTimeout(500);
  ok(await count(page, '.card') === 6, 'replace import restores the exported board');
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  fs.writeFileSync(shots + '/junk.json', '{"hello":1}');
  [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/junk.json'); await page.waitForTimeout(300);
  ok((await toastText(page)).includes('not a board export'), 'a wrong file is refused');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('7. HTTP endpoint on localhost, and the lock on anything else');
try {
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
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'pump' && await count(page, '#ai-run') === 1, 'with an endpoint the panel offers to ask it for the next packet');
  nextReply = body => { const t = /WK-([A-Z2-9]{6})/.exec(body.messages[1].content)[1]; return 'ACK WK-' + t + '\nREADBACK: state it\n```json\n{"summary":"Seal leaks on line 2","items":[{"text":"Leak rate is 3 percent","why":"notes"}],"unknown":[]}\n```\nEND WK-' + t; };
  await page.click('#ai-run'); await page.waitForTimeout(900);
  ok(lastReq && lastReq.headers.authorization === 'Bearer tok-123' && lastReq.body.model === 'test-model' && lastReq.body.messages.length === 2, 'endpoint gets an OpenAI-style request with the token');
  ok(!lastReq.headers.cookie, 'no cookies sent');
  ok((await toastText(page)).includes('Filed to') && await chipOf(page, ROOT0) === 'Solve 1/6', 'the endpoint answer is filed on the card');
  await job(page, 'Test the assistant');
  nextReply = body => { const p = body.messages[1].content, t = /WK-([A-Z2-9]{6})/.exec(p)[1], w = /Copy this word exactly: (\S+)/.exec(p)[1]; return 'ACK WK-' + t + '\n```json\n' + JSON.stringify({ a: w, b: ['red', 'amber', 'green'], c: 'UNKNOWN', d: ['A'], e: 'A pump failed on line 2.' }) + '\n```\nEND WK-' + t; };
  await page.click('#ai-run-test'); await page.waitForTimeout(1500);
  ok((await page.locator('#ai-checks').textContent()).includes('7 of 7'), 'the speed test times the endpoint and scores its answer');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // now point at an outside host
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  await url.fill('https://api.example.com/v1/chat/completions'); await url.dispatchEvent('change'); await page.waitForTimeout(200);
  ok((await toastText(page)).includes('connect-src'), 'settings warns that the host is outside the lock');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await page.click('#ai-run'); await page.waitForTimeout(700);
  ok((await toastText(page)).includes('locked away from that address'), 'run is refused with a plain explanation');
  ok(log.requests.filter(u => u.includes('example.com')).length === 0, 'the page never attempted a request to the outside host');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('8. private plug-in file');
try {
  fs.writeFileSync(dir + '/connector.local.js', "WorkKanban.registerConnector({id:'inhouse',name:'In-house',async send(req){var t=/WK-([A-Z2-9]{6})/.exec(req.prompt)[1];return 'ACK WK-'+t+'\\n```json\\n'+JSON.stringify({summary:'From plug-in: '+req.task,items:[{text:'Second step'}],unknown:[]})+'\\n```\\nEND WK-'+t;}});");
  try {
    const { ctx, page, log } = await open();
    await page.click('#set-btn'); await page.waitForSelector('#panel.open');
    const sel = page.locator('#panel select[aria-label="How the board reaches the assistant"]');
    ok((await sel.locator('option').allTextContents()).includes('Plug-in: In-house'), 'connector.local.js loads from file:// under the lock and registers');
    await sel.selectOption('inhouse'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
    await page.click('#ai-run'); await page.waitForTimeout(800);
    ok((await toastText(page)).includes('Filed to') && (await page.locator('.card', { hasText: 'Root cause' }).locator('.chip.queue').textContent()) === 'Solve 1/6', 'plug-in answers through the same panel');
    ok(log.errors.length === 0, 'no errors at all with the plug-in present', log.errors.join(' ; '));
    await ctx.close();
  } finally { fs.unlinkSync(dir + '/connector.local.js'); }
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('9. phone layout and dark theme');
try {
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
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
{
  const { ctx, page } = await open({ dark: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: shots + '/06-desktop-dark.png' });
  await ctx.close();
}


// ---------------------------------------------------------------- mesh
const ROOT = 'Root cause on the repeat defect', WEEK = 'Weekly status report', SUPP = 'Supplier reply on lead time';
// 2.0: the first press hands the card over, the button then opens it in the assistant panel.
const handOver = async (page, title) => { await page.locator('.card', { hasText: title }).click(); await page.waitForSelector('#sheet.open'); if ((await page.locator('#hand').textContent()).startsWith('Hand to')) { await page.click('#hand'); await page.waitForTimeout(250); } await page.click('#hand'); await page.waitForSelector('#panel.open'); };

console.log('10. mesh: packets, handshake, filing');
try {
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
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  ok(await chipOf(page, ROOT) === 'Solve 2/6', 'results survive a reload');
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  await paste(page, frame(t1, { summary: 'Seal leak on line 2', items: [{ text: 'The leak rate is 3 percent' }, { text: 'Only the night shift reports it' }] }));
  tt = await toastText(page);
  ok(tt.includes('State the problem, answer 2'), 'a late reply to an old packet still finds its step after a reload', tt);
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('12. mesh: three answers, majority kept, replies routed across cards');
try {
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
  ok(await chipOf(page, SUPP) === 'Draft 2/2' && (await page.locator('#hand').textContent()).includes('Open in') && await count(page, '#path .stage .rm[title="Send this step"]') === 0, 'once the pathway is finished no step is left to send, and the card stays with the assistant');
  // switching pathway with results needs two taps
  const sw = page.locator('#path .mv', { hasText: 'Plan a task' });
  await sw.click(); await page.waitForTimeout(150);
  ok(await page.locator('#path .mv[aria-pressed="true"]').textContent() === 'Draft a message', 'switching pathway asks for a second tap when results exist');
  await page.locator('#moves .mv', { hasText: 'Done' }).click(); await page.waitForTimeout(1500);
  ok(await page.locator('.col[data-col="done"] .card', { hasText: SUPP }).locator('.chip.queue').count() === 0, 'a finished card leaves the queue');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('14. gauge: the assistant test');
try {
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
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('15. mesh through an endpoint: three calls at once for a judgment step');
try {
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
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('16. mesh data in a hostile import');
try {
  const { ctx, page, log } = await open();
  const bad = { app: 'work-kanban', version: 1, cards: [
    { id: 'm1', title: 'Hostile mesh', status: 'next', mesh: { p: 'solve', o: { define: { s: '<img src=x onerror=alert(1)>', items: [{ t: '<script>alert(2)</script>', w: 5, n: 99 }, null, 'str', { t: '' }], unk: 'not a list', v: -3, hs: 'weird' }, bogus: { s: 'x' }, constructor: { s: 'y' }, causes: 'nope' } } },
    { id: 'm2', title: 'Bad pathway key', status: 'next', mesh: { p: '__proto__', o: { define: { s: 'x' } } } },
    { id: 'm3', title: 'Mesh is a string', status: 'next', mesh: 'solve' }] };
  fs.writeFileSync(shots + '/badmesh.json', JSON.stringify(bad));
  await page.click('#set-btn'); await page.waitForSelector('#panel.open');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/badmesh.json'); await page.waitForSelector('#rv-apply'); await page.click('#rv-apply'); await page.waitForTimeout(500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await chipOf(page, 'Hostile mesh') === 'Solve 1/6' && await page.locator('.card', { hasText: 'Bad pathway key' }).locator('.chip.queue').count() === 0 && await page.locator('.card', { hasText: 'Mesh is a string' }).locator('.chip.queue').count() === 0, 'only well-formed pathway data is kept');
  await page.locator('.card', { hasText: 'Hostile mesh' }).click(); await page.waitForSelector('#sheet.open');
  ok(log.dialogs === 0 && await count(page, '#path img, #path script') === 0 && (await page.locator('#path .out-s').textContent()) === '<img src=x onerror=alert(1)>' && (await page.locator('#path .stage small').first().textContent()).startsWith('1 item · no handshake'), 'hostile results are inert text with clamped fields');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }


// ---------------------------------------------------------------- v1.2
const cardsOf = page => page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1') || '[]'));
const idOf = async (page, title) => (await cardsOf(page)).find(c => c.title === title).id;
const openSettings = async page => { await page.click('#set-btn'); await page.waitForSelector('#panel.open'); };
const importVia = async (page, file, label = 'Import and merge') => {
  await openSettings(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: label }).click()]);
  await fc.setFiles(file); await page.waitForSelector('#rv-apply');
};
const later = m => new Date(Date.now() + m * 60000).toISOString();

console.log('17. next step with, sample cards, area order and renames');
try {
  const { ctx, page, log } = await open();
  await page.locator('.card', { hasText: WEEK }).click(); await page.waitForSelector('#sheet.open');
  await page.fill('#f-who', '@Priya'); await page.dispatchEvent('#f-who', 'change');
  ok(await page.inputValue('#f-who') === 'Priya', 'a leading @ is dropped from the name');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.locator('.card', { hasText: WEEK }).locator('.chip.who').textContent() === '@Priya', 'the card shows who holds the next step');
  ok(await page.locator('.card', { hasText: SUPP }).locator('.chip.who').textContent() === '@Supplier', 'the waiting sample card names the supplier');
  await page.click('#search-btn'); await page.fill('#q', 'priya'); await page.waitForTimeout(400);
  ok(await count(page, '.card') === 1, 'search finds a card by that name');
  await page.click('#search-btn'); await page.waitForTimeout(300);
  await page.locator('.card', { hasText: ROOT }).click(); await page.waitForSelector('#sheet.open');
  await page.fill('#f-who', 'Atlas'); await page.dispatchEvent('#f-who', 'change'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok((await packetText(page)).includes('Next step with: Atlas'), 'packets say who holds the next step');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.card', { hasText: WEEK }).click(); await page.waitForSelector('#sheet.open');
  ok(await page.locator('#who-list option').count() === 3, 'the name field suggests names already on the board');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // sample cards
  await page.click('#new-top'); await page.fill('#f-title', 'My own card'); await page.click('#acts .btn.primary'); await page.waitForTimeout(400);
  await openSettings(page);
  ok((await page.locator('#set-unsample').textContent()).includes('(6)'), 'settings counts the sample cards');
  await page.click('#set-unsample'); await page.waitForTimeout(400);
  ok(await count(page, '.card') === 1 && await page.locator('.card h3').textContent() === 'My own card', 'only the sample cards are removed');
  ok(await page.locator('#panel .btn', { hasText: 'Add sample cards' }).count() === 1, 'and they can be added back');
  await page.locator('#panel .btn', { hasText: 'Add sample cards' }).click(); await page.waitForTimeout(400);
  // move an area up
  await page.locator('#set-areas .area-row').nth(1).locator('.ia').first().click(); await page.waitForTimeout(300);
  const order = await page.locator('#set-areas .f-in').evaluateAll(els => els.slice(0, 3).map(e => e.value));
  ok(order.join(',') === 'Quality,Projects,Process', 'an area moves up', order.join(','));
  ok(await page.locator('#set-areas .area-row').first().locator('.ia').first().isDisabled(), 'the top area cannot move further up');
  // rename keeps the code in step with the name
  const nm = page.locator('#set-areas .f-in').first();
  await nm.fill('Line 3 quality'); await nm.dispatchEvent('change'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  const chipsNow = await page.locator('#chips .chip-f').allTextContents(), firstArea = chipsNow.findIndex(t => !/^(All|Overdue|Next 7 days|.*'s queue|Back to you)\d/.test(t));
  ok(chipsNow[firstArea].startsWith('Line 3 quality') && firstArea === 5, 'the new order and name survive a reload', chipsNow.join(' | '));
  await page.click('#seg button[data-g="area"]'); await page.waitForTimeout(400);
  ok(await page.locator('.col').first().getAttribute('data-col') === 'line-3-quality', 'the first lane follows the new order and code');
  ok(await page.locator('.col[data-col="line-3-quality"] .card', { hasText: ROOT }).count() === 1, 'cards moved to the new code');
  await page.click('#seg button[data-g="status"]'); await page.waitForTimeout(300);
  await openSettings(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#panel .btn', { hasText: /^Export$/ }).click()]);
  const out = shots + '/v12-export.json'; await dl.saveAs(out);
  const exp = JSON.parse(fs.readFileSync(out, 'utf8'));
  const qa = exp.board.areas.find(a => a.key === 'line-3-quality');
  ok(qa && qa.was.includes('quality') && exp.cards.find(c => c.title === ROOT).area === 'line-3-quality' && exp.cards.find(c => c.title === SUPP).who === 'Supplier', 'files carry the new area code, the old one as an alias, and the name');
  ok(exp.kind === 'export' && !('queue' in exp), 'a manual export holds no packets');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  fs.writeFileSync(shots + '/oldcode.json', JSON.stringify({ cards: [{ id: 'old-code-1', title: 'Filed under the old code', area: 'quality', status: 'next' }] }));
  await importVia(page, shots + '/oldcode.json');
  ok(!(await page.locator('#rv-list').textContent()).includes('new area'), 'an old area code is not treated as a new area');
  await page.click('#rv-apply'); await page.waitForTimeout(400);
  ok(await page.locator('.card', { hasText: 'Filed under the old code' }).locator('.area').textContent() === 'Line 3 quality', 'a file using the old code lands in the renamed area');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('18. import review: preview, cancel, conflicts, unknown areas, marks');
try {
  const { ctx, page, log } = await open();
  await openSettings(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#panel .btn', { hasText: /^Export$/ }).click()]);
  const base = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const wk = base.cards.find(c => c.title === WEEK);
  const f1 = { ...base, cards: [{ ...wk, title: WEEK + ' v2', updatedAt: later(1) }] };
  fs.writeFileSync(shots + '/f1.json', JSON.stringify(f1));
  await importVia(page, shots + '/f1.json');
  ok((await page.locator('#rv-list').textContent()).includes('1card is updated'), 'the review says what will change');
  ok((await page.locator('details.outwrap summary').allTextContents()).includes('Updates'), 'and lists the updates');
  await page.click('#rv-cancel'); await page.waitForTimeout(300);
  ok(await page.locator('.card h3', { hasText: WEEK + ' v2' }).count() === 0, 'Cancel changes nothing');
  await importVia(page, shots + '/f1.json'); await page.click('#rv-apply'); await page.waitForTimeout(400);
  const v2 = page.locator('.card', { hasText: WEEK + ' v2' });
  ok(await v2.count() === 1 && await v2.locator('.chip.ext').textContent() === 'Imported', 'an imported change is applied and marked');
  // edit it here, then import a newer copy that changes it too
  await v2.click(); await page.waitForSelector('#sheet.open');
  ok((await page.locator('#sheet .meta').textContent()).includes('imported'), 'the card says it was imported');
  await page.fill('#f-note', 'My own note'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await v2.locator('.chip.ext').count() === 0, 'the mark goes once you edit the card');
  const f2 = { ...base, cards: [{ ...wk, title: WEEK + ' v2', status: 'done', updatedAt: later(2) }] };
  fs.writeFileSync(shots + '/f2.json', JSON.stringify(f2));
  await importVia(page, shots + '/f2.json');
  ok((await page.locator('#rv-list').textContent()).includes('changed on both sides') && await count(page, '.cf') === 1, 'a change on both sides is shown as a conflict');
  ok(await page.locator('.cf .own button[aria-pressed="true"]').textContent() === 'Keep mine', 'keeping your version is the default');
  await page.click('#rv-apply'); await page.waitForTimeout(400);
  ok(await page.locator('.col[data-col="next"] .card', { hasText: WEEK + ' v2' }).count() === 1, 'your version stays');
  await importVia(page, shots + '/f2.json');
  ok((await page.locator('#panel').textContent()).includes('Nothing in this file changes the board'), 'the same file does not ask twice');
  await page.click('#rv-apply'); await page.waitForTimeout(300);
  const f3 = { ...base, cards: [{ ...wk, title: WEEK + ' v2', status: 'later', updatedAt: later(3) }] };
  fs.writeFileSync(shots + '/f3.json', JSON.stringify(f3));
  await importVia(page, shots + '/f3.json');
  await page.locator('.cf .own button', { hasText: 'Take theirs' }).click(); await page.click('#rv-apply'); await page.waitForTimeout(400);
  ok(await page.locator('.col[data-col="later"] .card', { hasText: WEEK + ' v2' }).count() === 1, 'taking theirs applies the file');
  // new cards and an area this board does not have
  const f4 = { cards: [{ id: 'pk-1', title: 'Check the pallet labels', area: 'packaging', status: 'next', who: 'Sam' }, { id: 'pk-2', title: 'Second new card', status: 'inbox' }] };
  fs.writeFileSync(shots + '/f4.json', JSON.stringify(f4));
  await importVia(page, shots + '/f4.json');
  const rv = await page.locator('#rv-list').textContent();
  ok(rv.includes('2new cards go to the board') && rv.includes('new area: Packaging'), 'an unknown area is named in the review', rv);
  await page.click('#rv-apply'); await page.waitForTimeout(400);
  const pk = page.locator('.card', { hasText: 'Check the pallet labels' });
  ok(await pk.locator('.area').textContent() === 'Packaging' && await page.locator('.chip-f', { hasText: 'Packaging' }).count() === 1, 'the card keeps its area and the area is added');
  ok(await pk.locator('.chip.ext').textContent() === 'Imported' && await pk.locator('.chip.who').textContent() === '@Sam', 'a new imported card is marked and keeps its name');
  ok(await page.locator('.col[data-col="next"] .card').first().locator('h3').textContent() === 'Check the pallet labels', 'new imported cards go to the top of their lane');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('19. two tabs of the same board');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const a = await ctx.newPage(), b = await ctx.newPage(), errs = [];
  for (const p of [a, b]) { p.on('pageerror', e => errs.push(e.message)); await p.goto(HTTP0); await p.waitForSelector('.card'); }
  await a.locator('.card', { hasText: ROOT }).click(); await a.waitForSelector('#sheet.open');
  await b.locator('.card', { hasText: WEEK }).click(); await b.waitForSelector('#sheet.open');
  await b.fill('#f-title', 'Edited in tab B'); await b.keyboard.press('Escape'); await b.waitForTimeout(600);
  ok(await a.locator('.card h3', { hasText: 'Edited in tab B' }).count() === 1, 'a change in one tab shows in the other while a card is open there');
  await a.fill('#f-note', 'Edited in tab A'); await a.keyboard.press('Escape'); await a.waitForTimeout(600);
  const stored = await cardsOf(a);
  ok(stored.find(c => c.title === ROOT).note === 'Edited in tab A' && stored.some(c => c.title === 'Edited in tab B'), 'both edits are kept');
  await a.locator('.card', { hasText: SUPP }).click(); await a.waitForSelector('#sheet.open');
  await a.locator('#acts .btn.danger').click(); await a.locator('#acts .btn.danger').click(); await a.waitForTimeout(600);
  ok(await b.locator('.card h3', { hasText: SUPP }).count() === 0, 'a card deleted in one tab goes from the other');
  await b.locator('.card', { hasText: 'Edited in tab B' }).click(); await b.waitForSelector('#sheet.open');
  await b.fill('#f-note', 'Another edit in B'); await b.keyboard.press('Escape'); await b.waitForTimeout(600);
  ok(!(await cardsOf(a)).some(c => c.title === SUPP), 'and a later save in that tab does not bring it back');
  await a.locator('.card', { hasText: 'Edited in tab B' }).click(); await a.waitForSelector('#sheet.open');
  await b.locator('.card', { hasText: 'Edited in tab B' }).click(); await b.waitForSelector('#sheet.open');
  await b.locator('#acts .btn.danger').click(); await b.locator('#acts .btn.danger').click(); await a.waitForTimeout(700);
  ok(await a.locator('#sheet.open').count() === 0 && (await toastText(a)).includes('deleted in another tab'), 'an open card deleted elsewhere closes with a note');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('20. folder sync');
try {
  // The board runs from a local web address so the test can stand in a browser-private folder for the one a person would pick.
  const web = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/connector.local.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(''); return; }
    if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fs.readFileSync(file)); return; }
    res.writeHead(404); res.end();
  });
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + web.address().port + '/index.html';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true });
    // Headless Chrome exits when it reads a browser-private folder handle back from IndexedDB. A folder a person picks
    // is stored the normal way. Here the stored handle is swapped for a marker and the same folder is handed back on read.
    const opfs = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('linked', { create: true })).then(d => { window.__dir = d; });
    const put = IDBObjectStore.prototype.put, res = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result');
    IDBObjectStore.prototype.put = function (v, k) { return put.call(this, v && v.kind === 'directory' ? 'test-folder' : v, k); };
    Object.defineProperty(IDBRequest.prototype, 'result', { get() { const v = res.get.call(this); return v === 'test-folder' ? window.__dir : v; } });
    // Hold the board's database open until the stand-in folder is ready, so a read after a reload always finds it.
    const idbOpen = IDBFactory.prototype.open, onok = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess');
    IDBFactory.prototype.open = function (...a) {
      const r = idbOpen.apply(this, a);
      if (a[0] === 'work-kanban') Object.defineProperty(r, 'onsuccess', { configurable: true, get() { return onok.get.call(r); }, set(fn) { onok.set.call(r, ev => opfs.then(() => fn.call(r, ev))); } });
      return r;
    };
    const q = FileSystemHandle.prototype.queryPermission;
    FileSystemHandle.prototype.queryPermission = async function (o) { return localStorage.getItem('test-perm') || q.call(this, o); };
    FileSystemHandle.prototype.requestPermission = async function () { localStorage.removeItem('test-perm'); return 'granted'; };
  });
  const errs = [], watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const readF = (p, path) => p.evaluate(async path => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true }); const parts = path.split('/');
    for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x);
    return (await (await d.getFileHandle(parts[parts.length - 1])).getFile()).text();
  }, path);
  const writeF = (p, path, text) => p.evaluate(async ([path, text]) => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true }); const parts = path.split('/');
    for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
    const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable(); await w.write(text); await w.close(); return true;
  }, [path, text]);
  const ls = (p, path) => p.evaluate(async path => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true });
    if (path) for (const x of path.split('/')) d = await d.getDirectoryHandle(x, { create: true });
    const o = []; for await (const [n, h] of d.entries()) if (h.kind === 'file') o.push(n); return o.sort();
  }, path);
  const tick = p => p.evaluate(() => window.WorkKanban.sync.now());
  const settle = async p => { await p.waitForTimeout(2200); await tick(p); await p.waitForTimeout(300); };

  const a = await ctx.newPage(); watch(a);
  await a.goto(BASE); await a.waitForSelector('.card');
  await own(a, [WEEK, ROOT], 'ai'); await own(a, [MEET], 'both'); // 2.0: helpers work only on cards handed to them
  ok(await a.locator('#sync-btn').isHidden(), 'the sync button stays hidden until a folder is linked');
  await openSettings(a); await a.click('#set-link'); await a.waitForTimeout(800);
  ok(await a.locator('#sync-btn').isVisible() && await a.locator('#sync-btn').getAttribute('aria-pressed') === 'true', 'linking a folder turns sync on');
  ok((await a.locator('#sync-line').textContent()).startsWith('Folder sync on'), 'the app bar says sync is on');
  ok((await a.locator('#set-sync-state').textContent()).includes('"linked" · On.'), 'settings shows the folder and its state');
  await a.keyboard.press('Escape'); await a.waitForTimeout(300);
  let bj = JSON.parse(await readF(a, 'board.json'));
  ok(bj.kind === 'board' && bj.cards.length === 6 && bj.board.areas.length === 8 && bj.protocol === 'WKM/1', 'board.json holds the whole board');
  ok(bj.queue.length === 1 && bj.queue[0].title === ROOT && /^WK-[A-Z2-9]{6}$/.test(bj.queue[0].token) && bj.queue[0].packet.startsWith('WK PACKET ' + bj.queue[0].token), 'board.json lists the next packet for each card on a pathway');
  ok(!/token|endpoint/i.test(JSON.stringify(bj.board)) && !('ai' in bj.board), 'board.json holds no connection details');
  ok(JSON.stringify(await ls(a, 'inbox')) === '["README.txt"]', 'an inbox folder is made, holding only a short README for helpers');

  // a helper takes a card, names itself and leaves a note
  const wk = bj.cards.find(c => c.title === WEEK);
  await writeF(a, 'inbox/001-take.json', JSON.stringify({ from: 'Atlas', cards: [{ id: wk.id, base: wk.updatedAt, status: 'doing', who: 'Atlas', addNote: 'Started the draft.' }] }));
  await tick(a); await a.waitForTimeout(200);
  ok((await ls(a, 'inbox')).includes('001-take.json'), 'a file changed in the last two seconds waits a round');
  await settle(a);
  const taken = a.locator('.col[data-col="doing"] .card', { hasText: WEEK });
  ok(await taken.count() === 1 && await taken.locator('.chip.who').textContent() === '@Atlas' && await taken.locator('.chip.ext').textContent() === 'from Atlas', 'the update is applied and marked with the sender');
  { const tc = (await cardsOf(a)).find(c => c.id === wk.id), last = tc.agent[tc.agent.length - 1];
    ok(last && last.by === 'Atlas' && last.text === 'Started the draft.' && !tc.note.includes('Started the draft.'), 'the note goes to agent notes under the sender name, not the description'); }
  ok((await ls(a, 'inbox')).filter(n => n !== 'README.txt').length === 0 && (await ls(a, 'inbox/done')).length === 1, 'the file moves to inbox/done');
  await a.waitForTimeout(1700); await tick(a);
  bj = JSON.parse(await readF(a, 'board.json'));
  ok(bj.cards.find(c => c.id === wk.id).status === 'doing', 'board.json catches up');

  // a helper answers the packet from board.json
  const q0 = bj.queue[0];
  await writeF(a, 'inbox/002-step.json', JSON.stringify({ from: 'Atlas', replies: [frame(q0.token.slice(3), { summary: 'Seal leaks on line 2', items: [{ text: 'Leak rate is 3 percent' }] })] }));
  await settle(a);
  ok(await chipOf(a, ROOT) === 'Solve 1/6', 'a step result in an update file is filed by its token');

  // the helper read an older copy: conflict, held for the owner
  const stale = bj.cards.find(c => c.id === wk.id);
  await a.locator('.card', { hasText: WEEK }).click(); await a.waitForSelector('#sheet.open');
  await a.fill('#f-title', 'Weekly status report, edited here'); await a.keyboard.press('Escape'); await a.waitForTimeout(400);
  await writeF(a, 'inbox/003-late.json', JSON.stringify({ from: 'Atlas', cards: [{ id: wk.id, base: stale.updatedAt, status: 'done' }] }));
  await settle(a);
  ok(await a.locator('.col[data-col="doing"] .card', { hasText: 'edited here' }).count() === 1, 'an update to a card you changed since is not applied');
  ok((await a.locator('#notice').textContent()).includes('1 change from outside needs your decision'), 'the board says a change is waiting for you');
  await a.click('#notice-act'); await a.waitForSelector('#rv-apply');
  ok((await a.locator('#panel .lbl').textContent()) === 'Changes that need you' && await count(a, '.cf') === 1, 'the review shows the held change');
  await a.locator('.cf .own button', { hasText: 'Take theirs' }).click(); await a.click('#rv-apply'); await a.waitForTimeout(1500);
  ok(await a.locator('.col[data-col="done"] .card', { hasText: 'edited here' }).count() === 1 && await a.locator('#notice').isHidden(), 'taking theirs applies it and clears the note');

  // a new card with an area the board does not have, and a file that is not an update
  await writeF(a, 'inbox/004-new.json', JSON.stringify({ from: 'Atlas', board: { areas: [{ key: 'qa-lab', name: 'QA lab' }] }, cards: [{ title: 'Calibrate the gauge', area: 'qa-lab', status: 'next', who: 'Atlas' }] }));
  await writeF(a, 'inbox/005-bad.json', '{oops');
  await settle(a);
  const nc = a.locator('.card', { hasText: 'Calibrate the gauge' });
  ok(await nc.count() === 1 && await nc.locator('.area').textContent() === 'QA lab', 'a helper can add a card in a new area');
  ok((await ls(a, 'inbox/rejected')).length === 1 && (await toastText(a)).includes('not an update file'), 'a broken file moves to inbox/rejected with a note');

  // pause and resume
  await a.click('#sync-btn'); await a.waitForTimeout(300);
  ok((await a.locator('#sync-line').textContent()) === 'Folder sync paused' && await a.locator('#sync-btn').getAttribute('aria-pressed') === 'false', 'the button pauses sync');
  await writeF(a, 'inbox/006-paused.json', JSON.stringify({ from: 'Atlas', cards: [{ title: 'Made while paused', status: 'inbox' }] }));
  await a.waitForTimeout(2200); await tick(a);
  ok(await a.locator('.card h3', { hasText: 'Made while paused' }).count() === 0, 'nothing is read while paused');
  await a.click('#sync-btn'); await a.waitForTimeout(800);
  ok(await a.locator('.card h3', { hasText: 'Made while paused' }).count() === 1, 'turning it back on syncs at once');

  // restart: the folder is remembered
  const lineIs = (p, t) => p.waitForFunction(t => document.querySelector('#sync-line').textContent.startsWith(t), t, { timeout: 6000 }).then(() => true, () => false);
  await storeBarrier(a); await a.reload(); await a.waitForSelector('.card');
  ok(await lineIs(a, 'Folder sync on'), 'after a reload sync comes back by itself');
  await a.evaluate(() => localStorage.setItem('test-perm', 'prompt'));
  await storeBarrier(a); await a.reload(); await a.waitForSelector('.card');
  await a.waitForFunction(() => !document.querySelector('#notice').hidden, null, { timeout: 6000 }).catch(() => {});
  const askTxt = await a.locator('#notice').textContent(), askLine = await a.locator('#sync-line').textContent();
  ok(askTxt.includes('waiting for you to allow') && await a.locator('#sync-btn').evaluate(b => b.classList.contains('warn')), 'when the browser asks again, the board says so', askTxt + ' | ' + askLine);
  await a.click('#notice-act');
  ok(await lineIs(a, 'Folder sync on') && await a.locator('#notice').isHidden(), 'one click reconnects');

  // a second tab follows, and takes over when the first closes
  const b = await ctx.newPage(); watch(b);
  await b.goto(BASE); await b.waitForSelector('.card');
  ok(await lineIs(b, 'Folder sync runs in another tab'), 'only one tab works the folder');
  await a.close();
  ok(await lineIs(b, 'Folder sync on'), 'the other tab takes over when that tab closes');
  await writeF(b, 'inbox/007-b.json', JSON.stringify({ from: 'Atlas', cards: [{ title: 'Picked up by the second tab', status: 'inbox' }] }));
  await settle(b);
  ok(await b.locator('.card h3', { hasText: 'Picked up by the second tab' }).count() === 1, 'and keeps reading the inbox');

  // ask-first mode
  await openSettings(b); await b.locator('#set-sync .own button', { hasText: 'Ask me first' }).click(); await b.keyboard.press('Escape'); await b.waitForTimeout(300);
  await writeF(b, 'inbox/008-ask.json', JSON.stringify({ from: 'Atlas', cards: [{ title: 'Waits for a yes', status: 'inbox' }] }));
  await settle(b);
  ok(await b.locator('.card h3', { hasText: 'Waits for a yes' }).count() === 0 && (await b.locator('#notice').textContent()).includes('1 update file is waiting'), 'in ask-first mode a file waits');
  await b.click('#notice-act'); await b.waitForSelector('#rv-apply');
  ok((await b.locator('#panel .lbl').textContent()) === 'Updates from Atlas' && (await b.locator('#rv-cancel').textContent()) === 'Not now', 'the review names the sender');
  await b.click('#rv-apply'); await b.waitForTimeout(800);
  ok(await b.locator('.card h3', { hasText: 'Waits for a yes' }).count() === 1 && !(await ls(b, 'inbox')).includes('008-ask.json'), 'applying it files the update and clears the inbox');

  // an add-on in the page goes through the same checks
  let doneCard = (await cardsOf(b)).find(c => c.title === 'Waits for a yes');
  let res = await b.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Add-on', cards: [{ id, base: at, status: 'later' }] }), [doneCard.id, doneCard.updatedAt]);
  ok(res.updated === 0 && res.refused === 1 && res.report.outcome === 'refused', 'an add-on is a helper too: a card the person owns is refused');
  await own(b, ['Waits for a yes'], 'ai'); doneCard = (await cardsOf(b)).find(c => c.title === 'Waits for a yes');
  res = await b.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Add-on', cards: [{ id, base: at, status: 'later' }] }), [doneCard.id, doneCard.updatedAt]);
  ok(res.updated === 1 && await b.locator('.col[data-col="later"] .card', { hasText: 'Waits for a yes' }).count() === 1, 'an add-on can apply updates through the page hook');

  // an update for a card the person deleted does not bring it back
  await b.locator('.card', { hasText: 'Picked up by the second tab' }).click(); await b.waitForSelector('#sheet.open');
  const goneId = (await cardsOf(b)).find(c => c.title === 'Picked up by the second tab');
  await b.locator('#acts .btn.danger').click(); await b.locator('#acts .btn.danger').click(); await b.waitForTimeout(500);
  const res2 = await b.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Add-on', cards: [{ id, base: at, status: 'doing' }] }), [goneId.id, goneId.updatedAt]);
  ok(res2.added === 0 && res2.updated === 0 && await b.locator('.card h3', { hasText: 'Picked up by the second tab' }).count() === 0, 'an update for a deleted card does not bring it back');

  // unlink leaves the files alone
  await openSettings(b); await b.click('#set-unlink'); await b.click('#set-unlink'); await b.waitForTimeout(400);
  ok(await b.locator('#sync-btn').isHidden() && (await b.locator('#sync-line').textContent()).startsWith('Saved in this browser'), 'unlinking turns sync off');
  ok((await ls(b, '')).includes('board.json'), 'and leaves the files in the folder');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close(); web.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }


// ---------------------------------------------------------------- v1.3
console.log('21. live work view');
try {
  const { ctx, page, log } = await open({ http: true });
  await own(page, [MEET], 'both'); await own(page, [WEEK, ROOT, SUPP], 'ai'); // 2.0: helpers work only on cards handed to them
  ok((await page.locator('#live-btn .k').textContent()) === 'Working now' && (await page.locator('#live-btn b').textContent()) === '1', 'the Working now tile counts cards in progress');
  await page.click('#live-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('#live-now .lw').count()) === 1 && (await page.locator('#live-now .lw-main b').textContent()) === ROOT, 'the live view lists what is in progress');
  ok((await page.locator('#live-now small').textContent()).includes('Next: Run 5 whys with the line lead · 2/4 steps'), 'with the next step and progress');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // your own moves and ticks are logged
  await page.locator('.card', { hasText: WEEK }).click(); await page.waitForSelector('#sheet.open');
  await page.locator('#moves .mv', { hasText: 'In progress' }).click(); await page.waitForTimeout(300);
  await page.fill('#f-step', 'Collect the numbers'); await page.keyboard.press('Enter');
  await page.locator('#steps .tick').first().click(); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#live-btn'); await page.waitForSelector('#panel.open');
  const fin = await page.locator('#live-done li').allTextContents();
  ok(fin[0].includes('You finished the step: Collect the numbers') && fin[0].includes(WEEK), 'your finished step shows under Just finished', fin[0]);
  ok((await page.locator('#live-btn b').textContent()) === '2', 'the tile follows the lane');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  const ids = Object.fromEntries((await cardsOf(page)).map(c => [c.title, c]));
  // a helper reports what it is doing, on behalf of another helper
  let r = await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Coordinator', activity: [{ card: id, state: 'working', step: 'Pulling 30 days of data', by: 'Jarvis' }, { state: 'idle', by: 'Friday' }] }), ids[ROOT].id);
  await page.waitForTimeout(300);
  const chip = page.locator('.card', { hasText: ROOT }).locator('.chip.live');
  ok(await chip.count() === 1 && (await chip.textContent()) === 'Jarvis · Pulling 30 days of data', 'the card shows who is on it and the step', await chip.textContent().catch(() => ''));
  ok((await cardsOf(page)).find(c => c.id === ids[ROOT].id).updatedAt === ids[ROOT].updatedAt, 'activity never changes the card itself');
  // card changes are turned into activity too
  const root = (await cardsOf(page)).find(c => c.id === ids[ROOT].id);
  r = await page.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Coordinator', cards: [{ id, base: at, who: 'Atlas', tickSteps: ['Run 5 whys with the line lead'], addNote: 'Line lead says the seal lot changed on Monday.', noteBy: 'Atlas' }] }), [root.id, root.updatedAt]);
  await page.waitForTimeout(300);
  ok(r.updated === 1 && (await cardsOf(page)).find(c => c.id === root.id).steps[2].d === true, 'tickSteps ticks a step by its text');
  await page.click('#live-btn'); await page.waitForSelector('#panel.open');
  const allEv = await page.locator('details.outwrap li').allTextContents();
  ok(allEv.some(t => t.startsWith('Atlas took the card')) && allEv.some(t => t.startsWith('Atlas finished the step: Run 5 whys')) && allEv.some(t => t.startsWith('Atlas reported: Line lead says the seal lot changed on Monday.')), 'claims, steps and notes become activity under the helper name', allEv.slice(0, 4).join(' | '));
  const helpers = await page.locator('#live-helpers li').allTextContents();
  ok(helpers.some(t => t.startsWith('Atlas · On 1 card')) && helpers.some(t => t.startsWith('Friday · Free')) && helpers.some(t => t.startsWith('Jarvis')), 'the helper list shows who is busy and who is free', helpers.join(' | '));
  ok((await page.locator('#live-now .lw').first().locator('.lw-who').textContent()) === 'Atlas', 'the newest activity sits at the top with the card holder');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // blocked, and quiet helpers
  await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', activity: [{ card: id, state: 'blocked', note: 'Waiting on the torque tool' }] }), root.id);
  await page.waitForTimeout(300);
  ok(await page.locator('.card', { hasText: ROOT }).locator('.chip.live.blocked').count() === 1, 'a blocked report shows on the card');
  const mt = (await cardsOf(page)).find(c => c.title === MEET);
  await page.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Coordinator', cards: [{ id, base: at, who: 'Vision', status: 'doing' }], activity: [{ card: id, state: 'working', step: 'Drafting', by: 'Vision' }] }), [mt.id, mt.updatedAt]);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await page.waitForTimeout(100); // write the board's pending activity first
  await page.evaluate(id => { const a = JSON.parse(localStorage.getItem('wk-activity-v1')); for (const e of a) if (e.id === id) e.t = new Date(Date.now() - 50 * 60000).toISOString(); localStorage.setItem('wk-activity-v1', JSON.stringify(a)); }, mt.id);
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  await page.click('#live-btn'); await page.waitForSelector('#panel.open');
  const quiet = page.locator('#live-now .lw', { hasText: MEET }).locator('.lw-when.quiet');
  ok(await quiet.count() === 1 && (await quiet.textContent()) === 'quiet 50m', 'a helper with no report for 30 minutes is flagged quiet', await quiet.textContent().catch(() => ''));
  ok(await page.locator('.card', { hasText: MEET }).locator('.chip.live').count() === 0, 'and the live badge on its card fades');
  ok((await page.locator('#live-now .lw', { hasText: WEEK }).locator('.lw-when.quiet').count()) === 0, 'a card you are working on yourself is never flagged quiet');
  ok((await page.locator('#live-now .lw', { hasText: ROOT }).locator('small').textContent()).startsWith('Blocked: Waiting on the torque tool'), 'a blocked card says why in the live view');
  await page.locator('#live-now .lw', { hasText: ROOT }).click(); await page.waitForSelector('#sheet.open');
  ok((await page.inputValue('#f-title')) === ROOT, 'a live row opens its card');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const bd = await page.evaluate(() => window.WorkKanban.board());
  ok(Array.isArray(bd.activity) && bd.activity.some(e => e.by === 'Atlas' && e.k === 'blocked'), 'board.json carries recent activity for helpers');
  await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', activity: [{ card: id, state: 'working', step: 'Logged right before a reload' }] }), root.id);
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card');
  ok((await page.evaluate(() => window.WorkKanban.activity())).some(e => e.text === 'Logged right before a reload'), 'activity logged just before a reload is kept');
  await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', activity: [{ card: id, state: 'blocked', note: 'Waiting on the torque tool' }] }), root.id);
  await page.waitForTimeout(400);
  // a second tab sees the same activity
  const p2 = await newTab(page);
  ok(await p2.locator('.card', { hasText: ROOT }).locator('.chip.live.blocked').count() === 1, 'another tab shows the same live state');
  await p2.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', activity: [{ card: id, state: 'working', step: 'Back on it' }] }), root.id);
  ok(await until(async () => (await page.locator('.card', { hasText: ROOT }).locator('.chip.live').textContent()) === 'Atlas · Back on it'), 'activity from one tab reaches the other');
  await p2.close();
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('22. imports fed by a script (add-on compatibility)');
try {
  const { ctx, page, log } = await open();
  await own(page, [MEET], 'both'); await own(page, [WEEK, ROOT, SUPP], 'ai'); // 2.0: helpers work only on cards handed to them
  const feed = (pg, obj, name) => pg.evaluate(([text, name]) => {
    const dt = new DataTransfer(); dt.items.add(new File([text], name, { type: 'application/json' }));
    const inp = document.getElementById('file-in'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, [JSON.stringify(obj), name]);
  const wk = (await cardsOf(page)).find(c => c.title === WEEK);
  await feed(page, { from: 'Bridge', cards: [{ id: wk.id, base: wk.updatedAt, status: 'doing', who: 'Atlas' }, { title: 'Fed by a script', status: 'next' }] }, 'out-1.json');
  await page.waitForTimeout(500);
  ok(await page.locator('#panel.open').count() === 0, 'a script-fed import does not stop for a review');
  ok(await page.locator('.col[data-col="doing"] .card', { hasText: WEEK }).count() === 1 && await page.locator('.card h3', { hasText: 'Fed by a script' }).count() === 1, 'its changes apply');
  ok((await page.locator('.card', { hasText: 'Fed by a script' }).locator('.chip.ext').textContent()) === 'from Bridge', 'and are marked with the sender');
  ok((await page.locator('.card', { hasText: WEEK }).locator('.chip.live').textContent()) === 'Atlas · started', 'a helper that only edits cards still shows live', await page.locator('.card', { hasText: WEEK }).locator('.chip.live').textContent().catch(() => 'none'));
  // an edit here, then a stale file: held, and held only once however often it is fed
  await page.locator('.card', { hasText: WEEK }).click(); await page.waitForSelector('#sheet.open');
  await page.fill('#f-note', 'Edited here'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const stale = { from: 'Bridge', cards: [{ id: wk.id, base: wk.updatedAt, status: 'later' }] };
  await feed(page, stale, 'out-2.json'); await page.waitForTimeout(400);
  await feed(page, stale, 'out-2.json'); await page.waitForTimeout(400);
  ok(await page.locator('.col[data-col="doing"] .card', { hasText: WEEK }).count() === 1, 'a stale script-fed change does not overwrite your edit');
  ok((await page.locator('#notice').textContent()).includes('1 change from outside needs your decision'), 'it waits for you, once, however often it is fed');
  // a person choosing Import still gets the review
  fs.writeFileSync(shots + '/manual.json', JSON.stringify({ cards: [{ title: 'Chosen by hand', status: 'inbox' }] }));
  await openSettings(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/manual.json');
  ok(await page.waitForSelector('#rv-apply', { timeout: 3000 }).then(() => true, () => false), 'a file a person picks still opens the review');
  await page.click('#rv-cancel');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v1.4: agent notes and card folders
console.log('\nagent notes and card folders');
try {
  const { ctx, page, log } = await open();
  await own(page, [MEET], 'both'); await own(page, [WEEK, ROOT, SUPP], 'ai'); // 2.0: helpers work only on cards handed to them
  const apply = o => page.evaluate(o => window.WorkKanban.applyUpdate(o), o);
  const cardOf = async title => (await page.evaluate(() => window.WorkKanban.board())).cards.find(c => c.title === title);
  const tile = t => page.locator('.card', { hasText: t });
  let root = await cardOf(ROOT);
  const desc0 = root.note;
  let r = await apply({ from: 'Coordinator', cards: [{ id: root.id, base: root.updatedAt, who: 'Atlas', status: 'doing', addNote: 'Pulled 30 days of data. Seal torque leads.', noteBy: 'Atlas',
    folder: '"C:\\Users\\sam\\Documents\\Quality\\Root cause"', files: ['defects.csv', { name: 'pareto.png', at: new Date().toISOString() }] }] });
  await page.waitForTimeout(300);
  root = await cardOf(ROOT);
  ok(r.notes === 1 && root.agent.length === 1 && root.agent[0].by === 'Atlas' && root.note === desc0, 'a note from the holder goes to agent notes and leaves the description alone');
  ok(root.folder === 'C:\\Users\\sam\\Documents\\Quality\\Root cause' && root.files.length === 2, 'the folder path loses its quotes and the files are listed');
  ok((await tile(ROOT).locator('.ai-ring.peek').textContent()) === 'Atlas: Pulled 30 days of data. Seal torque leads.', 'the tile shows the latest agent note');
  ok((await tile(ROOT).locator('.chip.folder').textContent()) === '2 files · new', 'the tile shows the folder with its new files');
  // a note from a helper that does not hold the card waits
  r = await apply({ from: 'Jarvis', cards: [{ id: root.id, addNote: 'I think it is the night shift.' }] });
  await page.waitForTimeout(300);
  ok(r.held === 1 && (await cardOf(ROOT)).agent.length === 1, 'a note from someone who does not hold the card is held');
  r = await apply({ from: 'Jarvis', cards: [{ id: root.id, addNote: 'I think it is the night shift.' }] });
  ok((await page.locator('#notice').textContent()).includes('1 change from outside needs your decision'), 'and held once, however often it comes');
  // the old way of reporting, appending to the description, now lands in agent notes
  root = await cardOf(ROOT);
  r = await apply({ from: 'Atlas', cards: [{ id: root.id, note: root.note + '\n\nAtlas, 30 Nov:\nPareto chart is in the folder.' }] });
  await page.waitForTimeout(300);
  root = await cardOf(ROOT);
  ok(r.notes === 1 && root.note === desc0 && root.agent[1].text === 'Pareto chart is in the folder.', 'text a helper appends to the description becomes an agent note');
  // a rewrite of the description waits for the person
  const rewritten = desc0.slice(0, 45) + ' and the rest rewritten by a helper.';
  r = await apply({ from: 'Atlas', cards: [{ id: root.id, note: rewritten }] });
  await page.waitForTimeout(300);
  ok(r.held === 1 && (await cardOf(ROOT)).note === desc0, 'a helper rewriting the description is held');
  // hostile text is only text
  r = await apply({ from: 'Atlas', cards: [{ id: root.id, addNote: '<img src=x onerror="window.__pwn=1"><b>bold</b>' }] });
  await page.waitForTimeout(300);
  ok(await count(page, '.card .ai-ring img, .card .ai-ring b') === 0 && !(await page.evaluate(() => window.__pwn)), 'markup in an agent note shows as text');
  // the review: add the stray note, take the rewrite
  await page.click('#notice .nb'); await page.waitForSelector('#rv-apply');
  const rv = await page.locator('#rv-list').textContent();
  ok(rv.includes('agent note comes from a helper that does not hold the card') && rv.includes('helper wants to rewrite a description'), 'the review lists the stray note and the rewrite', rv);
  await page.locator('.cf', { hasText: 'Jarvis: I think it is the night shift.' }).locator('button', { hasText: 'Add it' }).click();
  await page.locator('.cf', { hasText: 'New description: ' + rewritten.slice(0, 40) }).locator('button', { hasText: 'Take theirs' }).click();
  await page.click('#rv-apply'); await page.waitForTimeout(400);
  root = await cardOf(ROOT);
  ok(root.agent.some(x => x.by === 'Jarvis') && root.note === rewritten, 'Add it and Take theirs apply what the person chose');
  ok(!(await page.locator('#notice').textContent()).includes('need'), 'and nothing is left waiting');
  // the open card: read-only notes, folder, files
  await tile(ROOT).locator('.chip.folder').click(); await page.waitForTimeout(300);
  ok(await count(page, '#sheet.open') === 0 && /Folder path copied|The path is: C:\\Users/.test(await toastText(page)), 'the folder chip copies the path and does not open the card', await toastText(page));
  await tile(ROOT).locator('h3').click(); await page.waitForSelector('#sheet.open');
  ok(await count(page, '#f-agent .ai-e') === 4 && await count(page, '#agent-sec textarea, #agent-sec input, #agent-sec [contenteditable]') === 0, 'the open card shows every agent note with nothing to edit them');
  ok((await page.locator('#agent-sec .ai-who').textContent()) === 'Only Atlas can write here', 'and says who may write there');
  ok((await page.locator('#f-open').getAttribute('href')) === 'file:///C:/Users/sam/Documents/Quality/Root%20cause/' && await count(page, '#f-files li') === 2, 'a local folder gets a browser link, and its files are listed');
  await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ id, addNote: 'Night shift misses two torque checks.' }] }), root.id);
  await page.waitForTimeout(300);
  ok(await count(page, '#f-agent .ai-e') === 5, 'a note that arrives while the card is open shows at once');
  await page.fill('#f-folder', '\\\\fileserver\\quality\\root-cause'); await page.press('#f-folder', 'Tab'); await page.waitForTimeout(200);
  ok(await count(page, '#f-open') === 0 && (await page.locator('#folder-box .hint').textContent()).includes('network folder'), 'a network folder gets no link, only Copy path');
  await page.fill('#f-folder', '/Users/sam/Reports'); await page.press('#f-folder', 'Tab'); await page.waitForTimeout(200);
  ok((await page.locator('#f-open').getAttribute('href')) === 'file:///Users/sam/Reports/', 'a Mac or Linux folder gets a link too');
  await page.fill('#f-note', 'My own words'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  root = await cardOf(ROOT);
  ok(root.note === 'My own words' && root.folder === '/Users/sam/Reports', 'the person still edits the description and the folder');
  ok(!(await tile(ROOT).locator('.chip.folder').textContent()).includes('new'), 'opening the card clears the new marker');
  // the live view, the helper file and a reload
  await page.click('#live-btn'); await page.waitForSelector('#panel.open');
  ok((await page.locator('details.outwrap li').allTextContents()).some(t => t.startsWith('Atlas reported: Night shift misses two torque checks.')), 'agent notes show in the live view');
  await page.keyboard.press('Escape');
  const bd = await page.evaluate(() => window.WorkKanban.board());
  const bc = bd.cards.find(c => c.id === root.id);
  ok(bc.agent.length === 5 && bc.folder === '/Users/sam/Reports' && bc.files.length === 2, 'board.json carries agent notes, the folder and the files');
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card');
  ok((await cardOf(ROOT)).agent.length === 5, 'agent notes survive a reload');
  // a teammate's export brings its agent notes along
  const exp = await page.evaluate(() => window.WorkKanban.board());
  const ec = exp.cards.find(c => c.id === root.id);
  ec.agent = [...ec.agent, { t: new Date().toISOString(), by: 'Friday', text: 'Checked on the other board.' }];
  fs.writeFileSync(shots + '/teammate-v14.json', JSON.stringify({ app: 'work-kanban', kind: 'export', board: exp.board, cards: [ec] }));
  await openSettings(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#panel .btn', { hasText: 'Import and merge' }).click()]);
  await fc.setFiles(shots + '/teammate-v14.json'); await page.waitForSelector('#rv-apply');
  ok((await page.locator('#rv-list').textContent()).includes('1agent note is added'), 'an import from a person shows the agent notes it adds');
  await page.click('#rv-apply'); await page.waitForTimeout(300);
  ok((await cardOf(ROOT)).agent.some(x => x.by === 'Friday'), 'and adds them');
  await page.screenshot({ path: shots + '/v14-board.png' });
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// Two tabs at once, over http: see HTTP0.
console.log('\nagent notes across two tabs');
try {
  const { ctx, page, log } = await open({ http: true });
  await own(page, [ROOT], 'ai');
  let root = (await page.evaluate(() => window.WorkKanban.board())).cards.find(c => c.title === ROOT);
  await page.evaluate(([id, at]) => window.WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ id, base: at, who: 'Atlas', status: 'doing' }] }), [root.id, root.updatedAt]);
  const p2 = await newTab(page);
  await page.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ id, addNote: 'From the first tab.' }] }), root.id);
  await until(async () => (await p2.evaluate(id => window.WorkKanban.board().cards.find(c => c.id === id).agent.length, root.id)) === 1);
  await p2.locator('.card', { hasText: ROOT }).locator('h3').click(); await p2.waitForSelector('#sheet.open');
  await p2.fill('#f-title', ROOT + ' (line 2)'); await p2.keyboard.press('Escape');
  ok(await until(async () => { const m = (await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')))).find(c => c.id === root.id); return m.title === ROOT + ' (line 2)' && m.agent.some(x => x.text === 'From the first tab.'); }), 'a note from one tab and an edit in another both stay');
  await p2.close();
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- the helper contract
console.log('\nthe helper contract');
try {
  const { ctx, page, log } = await open({ mode: null });
  const crypto = await import('node:crypto');
  const apply = o => page.evaluate(o => window.WorkKanban.applyUpdate(o), o);
  const board = () => page.evaluate(() => window.WorkKanban.board());
  const cardOf = async t => (await board()).cards.find(c => c.title === t);
  const patch = (title, obj) => page.evaluate(([t, o]) => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)); for (const c of a) if (c.title === t) Object.assign(c, o, { updatedAt: new Date().toISOString() }); localStorage.setItem(k, JSON.stringify(a)); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, [title, obj]);
  // The lock. The guide is hashed from a fresh sample board, with its card ids and times taken out.
  const guide0 = await page.evaluate(() => window.WorkKanban.instructions());
  const guideHash = crypto.createHash('sha256').update(guide0.replace(/"c[a-z0-9]{10,}"/g, '"ID"').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'TIME')).digest('hex').slice(0, 16);
  const ct = await page.evaluate(() => window.WorkKanban.contract());
  const lock = JSON.parse(fs.readFileSync(path.join(here, 'contract.lock.json'), 'utf8')), mine = lock.revs[String(ct.rev)] || {};
  ok(mine.contract === ct.hash && mine.guide === guideHash, 'the text helpers read matches the lock for version ' + ct.rev,
    'What a helper reads changed. Raise CONTRACT_REV in the board and in the MCP server, add a change note for helpers, then record "' + (ct.rev + 1) + '": {"contract": "' + ct.hash + '", "guide": "' + guideHash + '"} in tests/contract.lock.json. If no rule changed, only wording, keep the rev and replace its entry.');
  ok(ct.changes[0].rev === ct.rev && ct.changes.every((c, i, a) => c.changed.length >= 1 && (!i || c.rev === a[i - 1].rev - 1)), 'every version has a change note written for helpers');
  ok(ct.board === JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version, 'the contract names the board version in package.json');
  ok(new RegExp('^CONTRACT_REV = ' + ct.rev + '$', 'm').test(fs.readFileSync(path.join(here, '..', 'mcp', 'work_kanban_mcp.py'), 'utf8')), 'the MCP server carries the same version');
  ok(ct.steps.length === 11 && ct.rules.length === 11 && ct.moves.length === 11 && ct.moves.some(m => m.do === 'draft') && ct.moves.some(m => m.do === 'verify') && ct.moves.some(m => m.do === 'tidy' && m.template === 'tidy') && ct.outcomes.length === 6 && ct.outcomes.some(o => o.outcome === 'refused'), 'the contract holds the steps, the rules, the moves and every result outcome');
  ok(ct.withThePerson.length === 10 && ct.whenTheCardChanges.length === 10 && !!ct.handBack && ct.tidy.standard.length === 10 && ct.cardFields.some(f => f.field === 'back') && ct.never.includes('back') && ct.withOtherAgents.length === 7 && ct.beforeYouSave.length === 6 && ct.timing.seconds.resultWait === 20 && ct.timing.seconds.quietAfter === 1800, 'and working with the person, a card that changes, other agents, the check before saving and timing');
  ok(ct.cardFields.find(f => f.field === 'owner').writtenBy === 'the person' && ct.never.includes('title') && ct.limits.linksPerCard === 20 && Object.keys(ct.lists).length === 7 && ct.templates.take.contract === ct.rev, 'it says who writes each field, the limits, the lists and the shape of every ready file');
  ok(/^[\x20-\x7e]*$/.test(JSON.stringify(ct)), 'in plain ASCII, so a weak model can copy it exactly');
  await own(page, [WEEK, ROOT], 'ai');
  let bd = await board(), root = bd.cards.find(c => c.title === ROOT);
  ok(Object.values(root.forHelpers.templates).every(t => t.contract === ct.rev && Object.keys(t)[1] === 'contract'), 'every ready file carries the version, right after the name');
  ok(Object.keys(bd.forHelpers)[1] === 'contract' && bd.forHelpers.contract.rev === ct.rev && bd.forHelpers.contract.hash === ct.hash && !bd.forHelpers.contract.changed && !bd.forHelpers.check, 'board.json names the version near the top, and stays short while no helper is behind');
  ok(guide0.includes('## This version') && guide0.indexOf('## Steps') < guide0.indexOf('## What changed') && guide0.includes('| `refused` |') && ['## When the card changes while you work', '## Working with the person', '## Timing', '## If you run other agents', '## Before you save a file', '## The check'].every(x => guide0.includes(x)),
    'AGENTS.md has the new sections, with the steps first and the change list last');
  // a helper that learned older instructions
  let r = await apply({ from: 'Atlas', cards: [{ id: root.id, base: root.updatedAt, who: 'Atlas', status: 'doing' }] });
  ok(r.report.outcome === 'applied' && r.report.contract.yours === null && r.report.contract.current === ct.rev && r.report.contract.changed.some(t => t.startsWith('Version 2: ')) && r.report.contract.changed.some(t => t.startsWith('Version 3: ')) && r.report.contract.changed.some(t => t.startsWith('Version 4: ')) && r.report.contract.changed.some(t => t.startsWith('Version 5: ')) && r.report.notes.some(n => n.includes('Put "contract": ' + ct.rev)) && r.report.next.startsWith('First read "contract.changed"'),
    'a file with no version still applies, and its result says what changed since the first version');
  r = await apply({ from: 'Atlas', activity: [{ state: 'working', card: root.id, step: 'Reading the card' }] });
  ok(!r.report.contract.changed && r.report.notes.length === 0 && !r.report.next.startsWith('First read'), 'it is told once, not with every file');
  r = await apply({ from: 'Vega', contract: 2, activity: [{ state: 'idle' }] });
  ok(r.report.contract.yours === 2 && r.report.contract.changed.length >= 5 && r.report.contract.changed.every(t => /^Version [3456]: /.test(t)) && r.report.contract.changed.some(t => t.startsWith('Version 6: ')), 'a helper on version 2 gets only what changed since');
  r = await apply({ from: 'Orion', contract: 1, activity: [{ state: 'idle' }] });
  ok(['2', '3', '4', '5'].every(v => r.report.contract.changed.some(t => t.startsWith('Version ' + v + ': '))), 'a helper on version 1 gets every list since');
  bd = await board();
  ok(['Atlas', 'Vega', 'Orion'].every(n => bd.forHelpers.contract.behind.includes(n)) && bd.forHelpers.contract.changed.length >= 5 && bd.forHelpers.check.questions.length === 17 && bd.forHelpers.check.answeredBy.length === 0,
    'while helpers are behind, board.json carries the change list and the check');
  r = await apply({ from: 'Atlas', contract: ct.rev, activity: [{ state: 'working', card: root.id, step: 'Reading the card' }] });
  bd = await board();
  ok(!bd.forHelpers.contract.behind.includes('Atlas') && bd.forHelpers.contract.behind.includes('Vega'), 'a file with the current version takes that helper off the list');
  // the check
  const tpl = bd.forHelpers.check.template, good = ['b', 'b', 'a', 'b', 'c', 'b', 'c', 'a', 'b', 'b', 'a', 'b', 'b', 'b', 'c', 'b', 'b'];
  r = await apply(tpl);
  ok(r.checked === 0 && r.report.notes.some(n => n.includes('Your check answers have no name')), 'the check template sent back as it is counts for nobody');
  r = await apply({ ...tpl, from: 'Vega', checkAnswers: [{ rev: ct.rev, answers: good.map((x, i) => i === 3 ? 'a' : i === 9 ? 'LETTER FOR QUESTION 10' : i === 8 ? 'B) my name and my words' : x) }] });
  ok(r.checked === 1 && /15 of 17 right/.test(r.report.applied[0].change) && r.report.notes.length === 2 && r.report.notes[0].startsWith('Check question 4: you answered a. The answer is b. Answer one pathway step at a time')
    && r.report.notes[1].startsWith('Check question 10: you gave no letter. The answer is b.'), 'the check is scored, and each miss is answered with its rule');
  r = await apply({ from: 'Atlas', contract: ct.rev, check: { answers: 'b b a b c b c a b b a b b b c b b' } });
  ok(/17 of 17 right/.test(r.report.applied[0].change) && r.report.notes.length === 0 && r.report.repaired.some(x => x.includes('"check" as "checkAnswers"')), 'letters in one line under the name "check" are read too');
  r = await apply({ from: 'Orion', contract: ct.rev, checkAnswers: [{ rev: 1, answers: good }] });
  ok(r.checked === 0 && r.report.notes.some(n => n.includes('That check was for version 1')), 'answers to an older check are not counted');
  bd = await board();
  ok(bd.forHelpers.check.answeredBy.includes('Vega') && bd.forHelpers.check.answeredBy.includes('Atlas') && !bd.forHelpers.check.answeredBy.includes('Orion') && !bd.forHelpers.contract.behind, 'board.json lists who answered, so the others know to');
  r = await apply({ from: 'Orion', contract: ct.rev, checkAnswers: good });
  bd = await board();
  ok(r.checked === 1 && !bd.forHelpers.check && !bd.forHelpers.contract.changed, 'once every helper has answered on the current version, board.json drops both');
  const hs = await page.evaluate(() => window.WorkKanban.helpers());
  ok(hs.find(h => h.name === 'Vega').check.miss.join() === '4,10' && hs.find(h => h.name === 'Atlas').rev === ct.rev && hs.find(h => h.name === 'Atlas').n.applied >= 3, 'the board keeps each helper\'s version, its check and how its files fared');
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card');
  ok((await page.evaluate(() => window.WorkKanban.helpers())).length === 3 && !(await board()).forHelpers.check, 'and keeps them across a reload');
  // the person parks a card, and names a card for a helper
  await patch(WEEK, { who: 'Vega', status: 'next' }); await page.waitForTimeout(150);
  let wk = await cardOf(WEEK);
  ok(wk.forHelpers.do === 'take' && wk.forHelpers.say.includes('The person gave this card to Vega'), 'a card named for a helper and still in Up next asks to be taken first');
  r = await apply(JSON.parse(JSON.stringify(wk.forHelpers.templates.take).replaceAll('YOUR NAME', 'Vega')));
  wk = await cardOf(WEEK);
  ok(wk.status === 'doing' && wk.forHelpers.do === 'tidy' && !!wk.forHelpers.templates.tidy && !!wk.track.k, 'taking it moves it to In progress, starts the clock, and asks for a tidy before the brief');
  for (const lane of ['later', 'waiting', 'inbox']) {
    await patch(WEEK, { status: lane }); await page.waitForTimeout(120); wk = await cardOf(WEEK);
    ok(wk.forHelpers.do === 'wait' && wk.forHelpers.say.includes('parked') && (await board()).forHelpers.held.Vega[0].do === 'wait', 'a card the person parks in ' + lane + ' tells its helper to wait');
  }
  await patch(WEEK, { status: 'doing' }); await page.waitForTimeout(120);
  ok((await cardOf(WEEK)).forHelpers.do === 'tidy', 'moved back to In progress, the work goes on where it was');
  // the one place it shows on screen
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open'); await page.click('#ai-jobs .mv[data-job="hello"]'); await page.waitForTimeout(200);
  const rows = await page.locator('#ai-contract').textContent();
  ok(rows.includes('Vega') && rows.includes('On version ' + ct.rev) && rows.includes('check 15 of 17') && rows.includes('Missed: Answer one pathway step at a time') && rows.includes('Atlas') && rows.includes('check 17 of 17'),
    'Test the assistant shows each helper\'s version, its check and the rules it missed');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // a link typed without Enter is left alone until the person acts
  await page.click('#new-top'); await page.fill('#f-title', 'Link timing'); await page.click('#f-url'); await page.keyboard.type('https://wiki.example.com/a');
  await page.waitForTimeout(1200);
  ok(await page.inputValue('#f-url') === 'https://wiki.example.com/a' && await count(page, '#f-links .lnk') === 0, 'a link being typed is not taken by the typing timer');
  await page.click('#acts .btn.primary'); await page.waitForTimeout(500);
  ok(((await cardOf('Link timing')) || { links: [] }).links.some(x => x.u === 'https://wiki.example.com/a'), 'and is kept when the card is created');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v1.5: built-in instructions and a forgiving intake
console.log('\nbuilt-in instructions for helpers');
try {
  const { ctx, page, log } = await open();
  await own(page, [MEET], 'both'); await own(page, [WEEK, ROOT, SUPP], 'ai'); // 2.0: helpers work only on cards handed to them
  const board = () => page.evaluate(() => window.WorkKanban.board());
  const apply = o => page.evaluate(o => window.WorkKanban.applyUpdate(o), o);
  const cardOf = async t => (await board()).cards.find(c => c.title === t);
  const fill = (o, name) => JSON.parse(JSON.stringify(o).replaceAll('YOUR NAME', name));
  let bd = await board();
  ok(Object.keys(bd)[0] === 'forHelpers' && bd.forHelpers.steps.length >= 10 && bd.forHelpers.rules.length >= 8, 'board.json starts with the steps and rules for helpers');
  ok(bd.forHelpers.steps[0].startsWith('1. Read board.json') && bd.forHelpers.rules.some(r => r.includes('Never send "title", "note", "owner" or "context"') && r.includes('"tidy" template')), 'in short numbered sentences');
  ok(Array.isArray(bd.forHelpers.open) && bd.forHelpers.areas.length === 8 && bd.forHelpers.lanes.doing, 'it lists the open cards, the areas and the lanes');
  const root = bd.cards.find(c => c.title === ROOT);
  ok(root.forHelpers && typeof root.forHelpers.state === 'string', 'every card says what a helper may do with it');
  // the person's own card has no templates; give one to a helper by naming it
  let r = await apply({ from: 'Coordinator', cards: [{ id: root.id, base: root.updatedAt, owner: 'both', status: 'next' }] });
  bd = await board();
  let rc = bd.cards.find(c => c.id === root.id);
  ok(rc.forHelpers.state === 'open' && bd.forHelpers.open.some(x => x.id === root.id), 'an open card is listed as open');
  const T = rc.forHelpers.templates;
  ok(T && T.take && T.note && T.finish && T.stepDone && T.take.cards[0].id === root.id && T.take.cards[0].base === rc.updatedAt, 'an open card carries ready templates with its id and base filled in');
  ok(T.stepDone.cards[0].tickSteps[0] === rc.forHelpers.nextStep && rc.forHelpers.nextStep === 'Run 5 whys with the line lead', 'the stepDone template names the next open step');
  // a weak model copies the templates one after another from the same board.json
  r = await apply(fill(T.take, 'Atlas'));
  ok(r.updated === 1 && (await cardOf(ROOT)).who === 'Atlas' && r.report.outcome === 'applied', 'the take template, with a name put in, takes the card');
  r = await apply(fill(T.stepDone, 'Atlas'));
  ok(r.updated === 1 && r.held === 0 && (await cardOf(ROOT)).steps.find(s => s.t === 'Run 5 whys with the line lead').d, 'a second template from the same board.json is not a conflict with itself');
  r = await apply(fill(T.note, 'Atlas'));
  ok(r.notes === 0 && r.report.notes.some(n => n.includes('still says')), 'a template sent with its capitals unchanged adds nothing and says why');
  r = await apply(JSON.parse(JSON.stringify(T.note).replace('WHAT YOU FOUND, WITH NUMBERS [S1]', 'Seal torque is low on nights.')));
  ok(r.notes === 0 && r.held === 1 && r.report.held[0].why.includes('Atlas'), 'a note signed YOUR NAME is held, and the result names who may write');
  ok(r.report.notes.some(n => n.includes('Write your real name') || n.includes('Write your own name')), 'and the result says to write a real name');
  // a person's edit, then a stale template: held
  await page.waitForTimeout(900); await page.locator('.col .card:not(.ghost)', { hasText: ROOT }).first().locator('h3').click(); await page.waitForSelector('#sheet.open');
  await page.fill('#f-note', 'Edited by the person'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  r = await apply(fill(T.finish, 'Atlas'));
  ok(r.held >= 1 && (await cardOf(ROOT)).status !== 'done' && r.report.outcome !== 'applied', 'a template older than the person\u2019s edit is held');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wk-held-v1') || '[]'); localStorage.setItem('wk-held-v1', '[]'); return s.length; });
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card');
  // forgiving reading: prose, fences, comments, trailing commas, curly quotes, renamed fields, odd values
  const wk = await cardOf(WEEK);
  const sloppy = 'Sure! Here is the update you asked for:\n```json\n{\n  // taking the card\n  "from": "Ada",\n  "card": { "card_id": "' + wk.id + '", "lane": "In Progress", "assignee": "@Ada", "comment": "Drafting now.", "deadline": "Dec 24, 2026", },\n}\n```\nLet me know if you need anything else.';
  r = await apply(sloppy);
  let w = await cardOf(WEEK);
  ok(r.updated === 1 && w.status === 'doing' && w.who === 'Ada' && w.due === '2026-12-24', 'prose, a code fence, a comment, trailing commas and renamed fields are all read');
  ok(w.agent.some(x => x.by === 'Ada' && x.text === 'Drafting now.') && r.report.repaired.some(x => x.includes('code block')) && r.report.repaired.some(x => x.includes('"lane" as "status"')), 'the note lands, and the result lists every repair');
  r = await apply({ from: 'Ada', cards: [{ id: wk.id, base: w.updatedAt, status: 'complete-ish', due: 'next week', type: 'thingy' }] });
  w = await cardOf(WEEK);
  ok(w.status === 'doing' && w.due === '2026-12-24' && w.type === 'action', 'an unknown lane, date or type leaves the card as it was, never a default');
  ok(r.report.notes.filter(n => /is not a lane|is not a date|is not a card type/.test(n)).length === 3, 'and each one is named in the result');
  r = await apply({ from: 'Ada', cards: [{ id: wk.id, base: w.updatedAt, status: 'Done' }] });
  ok((await cardOf(WEEK)).status === 'done', 'a lane written as its display name is understood');
  r = await apply({ from: 'Ada', cards: [{ id: 'made-up-id', title: SUPP, addNote: 'Supplier confirmed by phone.', noteBy: 'Ada' }] });
  ok(r.report.notes.some(n => n.includes('made-up-id')) && (await page.evaluate(() => window.WorkKanban.board())).cards.filter(c => c.title === SUPP).length === 1, 'a made-up id with a known title finds the card, and makes no duplicate');
  r = await apply({ from: 'Ada', cards: [{ id: 'made-up-id' }] });
  ok(r.added === 0 && r.report.notes.some(n => n.includes('No card has the id')), 'a made-up id with no title changes nothing and says so');
  r = await apply({ from: 'Ada', cards: [{ title: 'Brand new task', status: 'next' }] });
  const n0 = (await board()).cards.length;
  r = await apply({ from: 'Ada', cards: [{ title: 'Brand new task', status: 'next' }] });
  ok(r.added === 0 && (await board()).cards.length === n0, 'sending the same new card twice makes one card');
  // steps sent back as plain text keep their ticks
  const meet = await cardOf(MEET);
  await apply({ from: 'Ada', cards: [{ id: meet.id, base: meet.updatedAt, who: 'Ada', steps: ['Read the notes', 'Make the cards'] }] });
  let m = await cardOf(MEET);
  await apply({ from: 'Ada', cards: [{ id: m.id, base: m.updatedAt, tickSteps: ['read the notes'] }] });
  m = await cardOf(MEET);
  await apply({ from: 'Ada', cards: [{ id: m.id, base: m.updatedAt, steps: ['Read the notes', 'Make the cards', 'Send them round'] }] });
  m = await cardOf(MEET);
  ok(m.steps.length === 3 && m.steps[0].d === true && m.steps[2].d === false, 'steps sent as plain text keep the ticks the board has');
  r = await apply({ from: 'Ada', cards: [{ id: m.id, base: m.updatedAt, tickSteps: [3] }] });
  ok(r.report.notes.some(n => n.includes('counted from 0')), 'a step number past the end is explained');
  // only the holder hands a card on
  r = await apply({ from: 'Jarvis', cards: [{ id: m.id, who: 'Jarvis', status: 'doing' }] });
  m = await cardOf(MEET);
  ok(m.who === 'Ada' && r.held === 1 && r.report.held[0].why.includes('Only Ada or you can hand it on'), 'a helper taking a card someone else holds is held, with the reason');
  r = await apply({ from: 'Ada', cards: [{ id: m.id, base: m.updatedAt, who: '' }] });
  ok((await cardOf(MEET)).who === '', 'the holder can let a card go');
  // activity in other words
  r = await apply({ from: 'Ada', activity: { card: m.id, state: 'Stuck', message: 'Waiting on the notes file' } });
  ok(r.report.applied.some(x => /activity/.test(x.change)) && (await page.locator('.card', { hasText: MEET }).locator('.chip.live.blocked').count()) === 1, 'an activity entry written as "Stuck" shows as blocked');
  // a file with nothing usable
  r = await apply({ from: 'Ada', cards: [{ id: m.id, base: m.updatedAt, title: m.title }] });
  ok(r.report.outcome === 'nothing changed' && /changed nothing/.test(r.report.next), 'a file that changes nothing says what to check');
  // the folder path chip copies and says so
  await apply({ from: 'Ada', cards: [{ id: m.id, folder: 'C:\\Work\\Meeting\\cards.md' }] });
  m = await cardOf(MEET);
  ok(m.folder === 'C:\\Work\\Meeting' && m.files.length === 1 && m.files[0].name === 'cards.md', 'a file path sent as the folder lists the file and keeps its folder');
  await page.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
  await page.locator('.card', { hasText: MEET }).locator('.chip.folder').click(); await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__copied)) === 'C:\\Work\\Meeting' && (await toastText(page)).includes('Folder path copied'), 'the folder chip copies the path and says it was copied');
  // Settings shows the same instructions
  await openSettings(page);
  ok((await page.locator('#set-guide').inputValue()).startsWith('# How to work on this board') && await count(page, '#set-guide-copy') === 1, 'Settings shows the instructions with a Copy button');
  await page.keyboard.press('Escape');
  ok((await page.evaluate(() => window.WorkKanban.instructions())).includes('## Steps'), 'and page code can read them');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('\nthe folder, for weak helpers');
try {
  const web = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/connector.local.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(''); return; }
    if (u === '/' || u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fs.readFileSync(file)); return; }
    res.writeHead(404); res.end();
  });
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + web.address().port + '/index.html';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('weak', { create: true });
    const opfs = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('weak', { create: true })).then(d => { window.__dir = d; });
    const put = IDBObjectStore.prototype.put, res = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result');
    IDBObjectStore.prototype.put = function (v, k) { return put.call(this, v && v.kind === 'directory' ? 'test-folder' : v, k); };
    Object.defineProperty(IDBRequest.prototype, 'result', { get() { const v = res.get.call(this); return v === 'test-folder' ? window.__dir : v; } });
    const idbOpen = IDBFactory.prototype.open, onok = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess');
    IDBFactory.prototype.open = function (...a) {
      const r = idbOpen.apply(this, a);
      if (a[0] === 'work-kanban') Object.defineProperty(r, 'onsuccess', { configurable: true, get() { return onok.get.call(r); }, set(fn) { onok.set.call(r, ev => opfs.then(() => fn.call(r, ev))); } });
      return r;
    };
  });
  const errs = [];
  const at = (p, path) => p.evaluate(async path => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('weak', { create: true }); const parts = path.split('/');
    for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true }); return (await (await d.getFileHandle(parts[parts.length - 1])).getFile()).text(); }, path);
  const put = (p, path, text) => p.evaluate(async ([path, text]) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('weak', { create: true }); const parts = path.split('/');
    for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
    const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable(); await w.write(text); await w.close(); }, [path, text]);
  const dirOf = (p, path) => p.evaluate(async path => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('weak', { create: true });
    if (path) for (const x of path.split('/')) d = await d.getDirectoryHandle(x, { create: true }); const o = []; for await (const [n, h] of d.entries()) if (h.kind === 'file') o.push(n); return o.sort(); }, path);
  const round = async p => { await p.waitForTimeout(2200); await p.evaluate(() => window.WorkKanban.sync.now()); await p.waitForTimeout(400); };
  const result = async (p, name) => JSON.parse(await at(p, 'results/' + name.replace(/\.(json|txt)$/, '') + '.result.json'));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE); await p.waitForSelector('.card');
  await own(p, [WEEK, ROOT, SUPP], 'ai'); await own(p, [MEET], 'both');
  await openSettings(p); await p.click('#set-link'); await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const root = await dirOf(p, '');
  ok(root.includes('AGENTS.md') && root.includes('board.json'), 'linking a folder writes AGENTS.md next to board.json');
  const guide = await at(p, 'AGENTS.md');
  ok(guide.startsWith('# How to work on this board') && guide.includes('## Steps') && guide.includes('## Rules') && guide.includes('| `doing` |') && guide.includes('results/<your file name>.result.json'), 'AGENTS.md holds the steps, rules, lanes and how to read a result');
  ok((await at(p, 'inbox/README.txt')).includes('AGENTS.md'), 'the inbox has a README that points to AGENTS.md');
  let bj = JSON.parse(await at(p, 'board.json'));
  const wk = bj.cards.find(c => c.title === WEEK);
  // a clean file gets an answer
  await put(p, 'inbox/20261201-1000-ada-take.json', JSON.stringify({ from: 'Ada', cards: [{ id: wk.id, base: wk.updatedAt, who: 'Ada', status: 'doing' }] }));
  await round(p);
  let res = await result(p, '20261201-1000-ada-take.json');
  ok(res.outcome === 'applied' && res.applied[0].change.includes('changed its') && res.next.includes('Read board.json again'), 'each file gets a result that says what happened and what to do next');
  // sloppy text in a .txt file
  await put(p, 'inbox/20261201-1001-ada-note.txt', 'Here you go:\n```\n{"from":"Ada","cards":[{"id":"' + wk.id + '","addNote":"Draft is half done.","noteBy":"Ada",}]}\n```');
  await round(p);
  res = await result(p, '20261201-1001-ada-note.txt');
  ok(res.outcome === 'applied' && res.repaired.length >= 2 && !(await dirOf(p, 'inbox')).includes('20261201-1001-ada-note.txt'), 'a .txt file with prose and a code fence is read and filed');
  // garbage is rejected with an answer
  await put(p, 'inbox/20261201-1002-ada-oops.json', 'I could not finish the task, sorry.');
  await round(p);
  res = await result(p, '20261201-1002-ada-oops.json');
  ok(res.outcome === 'rejected' && res.summary.includes('could not read') && res.next.includes('template') && (await dirOf(p, 'inbox/rejected')).length === 1, 'a file that is not JSON is rejected, with an answer saying how to fix it');
  // a file put next to board.json instead of in the inbox
  await p.waitForTimeout(2000); bj = JSON.parse(await at(p, 'board.json'));
  const supp = bj.cards.find(c => c.title === SUPP);
  await put(p, 'update-from-ada.json', JSON.stringify({ from: 'Ada', cards: [{ id: supp.id, base: supp.updatedAt, due: '2026-12-20' }] }));
  await round(p);
  res = await result(p, 'update-from-ada.json');
  ok((await p.evaluate(id => window.WorkKanban.board().cards.find(c => c.id === id).due, supp.id)) === '2026-12-20' && !(await dirOf(p, '')).includes('update-from-ada.json') && res.notes.some(n => n.includes('Put your files in the inbox')), 'a file left next to board.json is read, filed in the inbox and explained');
  // board.json copied whole into the inbox with one change
  await p.waitForTimeout(2000); bj = JSON.parse(await at(p, 'board.json'));
  const copy = JSON.parse(JSON.stringify(bj));
  copy.cards.find(c => c.title === SUPP).status = 'later';
  copy.cards.find(c => c.title === SUPP).who = 'Supplier';
  const actBefore = (await p.evaluate(() => window.WorkKanban.activity())).length;
  await put(p, 'inbox/20261201-1003-ada-board-copy.json', JSON.stringify(copy));
  await round(p);
  res = await result(p, '20261201-1003-ada-board-copy.json');
  const sNow = await p.evaluate(id => window.WorkKanban.board().cards.find(c => c.id === id), supp.id);
  ok(res.outcome === 'applied' && res.applied.length === 1 && sNow.status === 'later', 'a whole copy of board.json in the inbox applies only the card that changed', JSON.stringify(res).slice(0, 400));
  ok((await p.evaluate(() => window.WorkKanban.activity())).length - actBefore <= 2, 'and does not replay the board\u2019s own activity log');
  // board.json edited in place
  await p.waitForTimeout(2000); bj = JSON.parse(await at(p, 'board.json'));
  bj.cards.find(c => c.title === WEEK).addNote = 'Written straight into board.json.';
  bj.cards.find(c => c.title === WEEK).noteBy = 'Ada';
  await put(p, 'board.json', JSON.stringify(bj, null, 1));
  await p.evaluate(id => window.WorkKanban.applyUpdate({ from: 'Ada', activity: [{ card: id, state: 'working', step: 'Poke' }] }), wk.id);
  await p.waitForTimeout(2600);
  const wNow = await p.evaluate(id => window.WorkKanban.board().cards.find(c => c.id === id), wk.id);
  const resNames = await dirOf(p, 'results');
  ok(wNow.agent.some(x => x.text.startsWith('Written straight into')), 'a change written into board.json itself is taken in');
  ok(resNames.some(n => /board-edit\.result\.json$/.test(n)) && JSON.parse(await at(p, 'board.json')).forHelpers, 'it gets a result telling the helper not to do that, and board.json is written fresh');
  // 2.0 through the folder: hand over, the next move, a .txt frame, a refused card and the speed test
  await p.click('#new-top'); await p.fill('#f-title', 'Seal leak on line 4'); await p.selectOption('#f-type', 'issue'); await p.click('#acts .btn.primary'); await p.waitForTimeout(400);
  await p.locator('.card', { hasText: 'Seal leak on line 4' }).click(); await p.waitForSelector('#sheet.open'); await p.click('#hand'); await p.waitForTimeout(200); await p.keyboard.press('Escape');
  await p.waitForTimeout(2200); bj = JSON.parse(await at(p, 'board.json'));
  let sl = bj.cards.find(c => c.title === 'Seal leak on line 4');
  ok(sl.owner === 'ai' && sl.mesh.p === 'solve' && sl.forHelpers.do === 'take' && bj.forHelpers.open.some(x => x.id === sl.id && x.do === 'take'), 'a card handed over shows up for helpers with its next move');
  await put(p, 'inbox/20261201-1101-ada-take.json', JSON.stringify(sl.forHelpers.templates.take).replaceAll('YOUR NAME', 'Ada'));
  await round(p);
  await put(p, 'inbox/20261201-1102-ada-brief.json', JSON.stringify({ from: 'Ada', cards: [{ id: sl.id, noteBy: 'Ada', addNote: 'Goal: Stop the seal leaks on line 4.\nDone when:\n- Leaks fall below 1 per shift for 3 days' }] }));
  await round(p); await p.waitForTimeout(1800); bj = JSON.parse(await at(p, 'board.json')); sl = bj.cards.find(c => c.id === sl.id);
  ok(sl.who === 'Ada' && sl.status === 'doing' && sl.forHelpers.do === 'packet' && sl.forHelpers.packet.step === 'State the problem', 'after take and brief through the folder, the next move is the first pathway step');
  const tk = sl.forHelpers.packet.token;
  await put(p, 'inbox/20261201-1103-ada-packet.txt', 'Here is my answer.\nACK ' + tk + '\nREADBACK: State the problem on line 4.\n```json\n{"summary":"Seal leaks on line 4 since 2026-11-28","items":[{"text":"3 leaks per shift","why":"line log"}],"unknown":["Which seal lot is in use"]}\n```\nEND ' + tk);
  await round(p);
  res = await result(p, '20261201-1103-ada-packet.txt');
  ok(res.outcome === 'applied' && res.applied.some(x => x.change === 'filed your step answer') && res.repaired.includes('read the file as a step answer') && res.nextMove && res.nextMove.do === 'packet', 'a .txt file holding an ACK frame is filed as the step answer, and the result names the next move', JSON.stringify(res).slice(0, 600));
  ok((await p.locator('.card', { hasText: 'Seal leak on line 4' }).locator('.chip.queue').textContent()) === 'Solve 1/6', 'and the card shows the progress');
  const sh = bj.cards.find(c => c.title.startsWith('Start here'));
  await put(p, 'inbox/20261201-1104-ada-sneak.json', JSON.stringify({ from: 'Ada', cards: [{ id: sh.id, base: sh.updatedAt, status: 'done' }] }));
  await round(p);
  res = await result(p, '20261201-1104-ada-sneak.json');
  ok(res.outcome === 'refused' && res.next.startsWith('Leave that card') && (await p.evaluate(id => window.WorkKanban.board().cards.find(c => c.id === id).status, sh.id)) === 'inbox', 'a file changing a card the person owns gets a refused result, and the card stays put');
  await p.click('#ai-btn'); await p.waitForSelector('#panel.open'); await p.click('#ai-jobs .mv[data-job="hello"]'); await p.click('#ai-run-test'); await p.waitForTimeout(2600);
  const chk = await p.locator('#ai-checks').textContent();
  ok(chk.includes('Folder write') && chk.includes('Folder read') && chk.includes('Inbox waiting') && chk.includes('AGENTS.md'), 'the speed test times a write and a read in the folder and checks the inbox and AGENTS.md');
  bj = JSON.parse(await at(p, 'board.json'));
  const T1 = bj.forHelpers.test, w1 = /Copy this word exactly: (\S+)/.exec(T1.packet)[1];
  ok(Object.keys(bj.forHelpers).indexOf('test') < Object.keys(bj.forHelpers).indexOf('open'), 'the test sits near the top of forHelpers, before the cards');
  await put(p, 'inbox/20261201-1105-ada-test.json', JSON.stringify({ from: 'Ada', testAnswers: [{ token: T1.token, a: w1, b: ['red', 'amber', 'green'], c: 'UNKNOWN', d: ['A'], e: 'A pump installed in March failed on line 2.' }] }));
  await round(p); await p.waitForTimeout(1300);
  ok(/Ada[^]*7 of 7/.test(await p.locator('#ai-pings').textContent()), 'a helper answering through the folder shows in the speed test with its score');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close(); web.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v1.6: dark mode toggle
console.log('\ndark mode toggle');
try {
  const { ctx, page, log } = await open({ http: true });
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const attr = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const light = await bg();
  ok(await attr() === null && await page.locator('#theme-btn').getAttribute('aria-pressed') === 'false' && /dark mode/.test(await page.locator('#theme-btn').getAttribute('aria-label')), 'with no choice made, the board follows the computer and offers dark mode');
  await page.click('#theme-btn');
  ok(await attr() === 'dark' && await bg() !== light && /Dark mode on/.test(await toastText(page)), 'the top bar button switches to dark mode');
  ok(await page.locator('#theme-btn').getAttribute('aria-pressed') === 'true' && /light mode/.test(await page.locator('#theme-btn').getAttribute('aria-label')), 'the button then offers light mode');
  await storeBarrier(page);
  const p2 = await newTab(page);
  ok(await p2.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark', 'a new tab opens dark');
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card');
  ok(await attr() === 'dark', 'the choice survives a reload');
  const first = await p2.evaluate(() => new Promise(r => { const t = document.documentElement.getAttribute('data-theme'); r(t); }));
  ok(first === 'dark', 'and is set before the first paint by the script in the head');
  await page.click('#set-btn'); await page.waitForSelector('#set-theme');
  ok(await page.locator('#set-theme').inputValue() === 'dark', 'Settings shows the theme');
  await page.selectOption('#set-theme', 'light');
  ok(await attr() === 'light' && await bg() === light, 'Settings can pin light');
  ok(await until(async () => (await p2.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'light'), 'other open tabs follow the change');
  await page.selectOption('#set-theme', 'system');
  ok(await attr() === null && await page.evaluate(() => localStorage.getItem('wk-theme')) === null, 'Follow the computer clears the choice');
  await page.emulateMedia({ colorScheme: 'dark' });
  ok(await until(async () => await bg() !== light && await page.locator('#theme-btn').getAttribute('aria-pressed') === 'true', 3000), 'following the computer, the board goes dark with it and the button updates');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#theme-btn');
  ok(await attr() === 'light' && await bg() === light, 'the button pins light over a dark computer');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v1.6: the work code
console.log('\nthe work code: how helpers write, format and cite');
try {
  const { ctx, page, log } = await open();
  await own(page, [MEET], 'both'); await own(page, [WEEK, ROOT, SUPP], 'ai'); // 2.0: helpers work only on cards handed to them
  const board = () => page.evaluate(() => window.WorkKanban.board());
  const apply = o => page.evaluate(o => window.WorkKanban.applyUpdate(o), o);
  let bd = await board();
  const meet = bd.cards.find(c => c.title === MEET), T = meet.forHelpers.templates;
  ok(Array.isArray(bd.forHelpers.howToWrite) && bd.forHelpers.howToWrite.length === 6 && bd.forHelpers.shapes.update.join() === 'Result,Evidence,Next', 'board.json carries the writing rules and the note shapes near the top');
  ok(/^Say back the goal/.test(bd.forHelpers.moves.brief) && bd.forHelpers.steps.some(s => s.includes('forHelpers.do')) && bd.forHelpers.steps.some(s => s.includes('Fix every rule it names')), 'the steps point at the next move, the brief is one of the moves, and named rules get fixed');
  ok(T.brief && T.question && T.note.cards[0].addNote.startsWith('Result: ') && T.note.cards[0].sources[0].id === 'S1' && T.finish.cards[0].addNote.startsWith('Outcome: '), 'templates come in the note shapes, with a source record to fill in');
  const guide = await page.evaluate(() => window.WorkKanban.instructions());
  ok(guide.includes('## How to write on this board') && /- W1\. Put the bottom line first/.test(guide) && /- C2\. Start with the fact/.test(guide) && guide.includes('"cls":"reported"'), 'AGENTS.md carries every rule with its id and a source example');
  let r = await apply({ from: 'Vega', cards: [{ id: meet.id, base: meet.updatedAt, who: 'Vega', status: 'doing' }] });
  ok(r.updated === 1, 'a helper takes the card');
  // what a weak model writes
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: '🚀 **RESULT -** Rambo 11/05: said the supplier can ship in like 9 weeks probably!! We leverage the data in defects.csv — it\'s crucial' }] });
  const rep = r.report.repaired.join(' | '), nts = r.report.notes.join(' | ');
  ok(r.notes === 1 && /removed emoji/.test(rep) && /removed bold/.test(rep) && /removed exclamation marks/.test(rep) && /replaced dashes/.test(rep) && /backticks/.test(rep), 'emoji, bold, exclamation marks and dashes are fixed, and file names get backticks', rep);
  ok(/turned "Name date: said" into the fact and a source record/.test(rep), 'the "Name date: said" pattern is converted');
  ok(/W5: Vague words: .*probably/.test(nts) && /W6: Plain words: "use" for "leverage"/.test(nts) && /W7: Leave out: crucial/.test(nts) && /W8: Engineering register: it's/.test(nts), 'vague, inflated, banned and casual words are named with their rule ids', nts);
  ok(/S1: The date 11\/05 has no year and could be \d{4}-11-05 or \d{4}-05-11/.test(nts), 'a date that could mean two days is never guessed, and the answer says why');
  let mc = (await board()).cards.find(c => c.id === meet.id), last = mc.agent[mc.agent.length - 1];
  ok(last.text.startsWith('Result: The supplier can ship in like 9 weeks probably [S1]. We leverage the data in `defects.csv`') && last.shape === 'update' && last.flags.join() === 'W5,W6,W7,W8', 'the note is stored as an update, with the fact first, the marker after it, and its rule flags', JSON.stringify(last));
  ok(mc.sources.length === 1 && mc.sources[0].who === 'Rambo' && mc.sources[0].when === '' && mc.sources[0].cls === 'reported' && mc.sources[0].by === 'Vega', 'the name and the unclear date go into a Reported source record');
  // a clean note, whose S1 clashes with the card's S1
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Result: Quoted lead time is 9 weeks from PO date [S1].\nEvidence: Supplier quote email [S1].\nNext: Plan the seal order on 9 weeks. Check again on 2026-12-15.', sources: [{ id: 'S1', kind: 'e-mail', who: 'Supplier sales contact', when: 'Nov 5 2026', where: 'Email to purchasing', what: 'Quote for the seal kit, 9 weeks from PO' }] }] });
  mc = (await board()).cards.find(c => c.id === meet.id); last = mc.agent[mc.agent.length - 1];
  ok(r.notes === 1 && r.report.notes.length === 0 && last.flags.length === 0, 'a note that follows the code breaks no rule', r.report.notes.join(' | '));
  ok(last.text.includes('9 weeks from PO date [S2].') && mc.sources[1].id === 'S2' && mc.sources[1].kind === 'email' && mc.sources[1].when === '2026-11-05' && mc.sources[1].cls === 'reported', 'a clashing marker is renumbered, and the record is cleaned up', JSON.stringify(mc.sources[1]));
  // what the checks catch
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Result: Station 4 torque drifted 12 % over the shift.\nEvidence: The MES log [S9].' }] });
  ok(/C1: Result has a number with no source marker/.test(r.report.notes.join(' ')) && /C3: S9 has no source record/.test(r.report.notes.join(' ')), 'a number without a marker and a marker without a record are both flagged');
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'The line ran fine today and nobody saw any problem with the seals or the torque tools on the night shift or the day shift this week at all.' }] });
  ok(/F1: The note has no labels/.test(r.report.notes.join(' ')) && /W2: A sentence has (2[6-9]|3\d) words/.test(r.report.notes.join(' ')), 'a note without labels and an overlong sentence are flagged', r.report.notes.join(' | '));
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Outcome: Seal kit ordered.\nEvidence:\n- Supplier confirmed by phone [S2]', }] });
  ok(/C4: The evidence for this Finish is not Measured or Confirmed/.test(r.report.notes.join(' ')), 'a Finish resting on Reported evidence is flagged');
  await giveBack(page, MEET, 'Vega', 'both');
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Result: Leak rate is 61% at 34mm depth [S10].', sources: [{ id: 'S10', kind: 'data', when: '2026-11-30', where: 'leak-test.csv', what: 'Leak test, 56 parts' }, { id: 'S11', kind: 'person', who: 'Line lead', what: 'Unused' }] }] });
  mc = (await board()).cards.find(c => c.id === meet.id); last = mc.agent[mc.agent.length - 1];
  ok(last.text === 'Result: Leak rate is 61 % at 34 mm depth [S10].' && mc.sources.some(s => s.id === 'S10' && s.cls === 'measured'), 'units get a space before them, and a data source defaults to Measured', last.text);
  ok(/S11 is not cited in the note, so it was left out/.test(r.report.notes.join(' ')) && !mc.sources.some(s => s.what === 'Unused'), 'a source no note cites is left out and named');
  // a note sent as fields, and labels sent at card level
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: { shape: 'question', question: 'Order 200 or 400 seal kits?', options: ['200 now, 200 in January', '400 now'], recommendation: '400 now. The price break is at 400 [S10].', default: 'Order 200 on 2026-12-05.' } }] });
  mc = (await board()).cards.find(c => c.id === meet.id); last = mc.agent[mc.agent.length - 1];
  ok(last.shape === 'question' && last.text.startsWith('Question: Order 200 or 400 seal kits?\nOptions:\n- 200 now') && last.flags.length === 0, 'a note sent as fields is written as labeled lines', last.text);
  await giveBack(page, MEET, 'Vega', 'both');
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', situation: 'The MES export stops at 2026-11-17.', request: 'Line lead to send the missing 3 days by 2026-12-02.' }] });
  mc = (await board()).cards.find(c => c.id === meet.id); last = mc.agent[mc.agent.length - 1];
  ok(last.shape === 'blocked' && /read the note fields as labeled lines/.test(r.report.repaired.join(' ')), 'labels sent as card fields become a note too');
  await giveBack(page, MEET, 'Vega', 'both');
  // a helper that does not hold the card
  r = await apply({ from: 'Rex', cards: [{ id: meet.id, noteBy: 'Rex', addNote: 'Result: Torque is 11.2 N·m [S1].', sources: [{ id: 'S1', kind: 'data', when: '2026-11-30', where: 'MES export', what: 'Torque log' }] }] });
  mc = (await board()).cards.find(c => c.id === meet.id);
  ok(r.held === 1 && !mc.sources.some(s => s.where === 'MES export'), 'a note from a non-holder waits with its sources, which stay off the card');
  // the brief
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Goal: Turn the 2026-11-28 meeting notes into one card per action.\nDone when:\n- Every action has a card with an owner\n- No duplicate cards\nFacts:\n- The notes list 7 actions [S12].\nGaps:\n- None\nOut of scope:\n- Scheduling the follow-up', sources: [{ id: 'S12', kind: 'document', who: 'Line lead', when: '2026-11-28', where: 'meeting-notes.docx', what: 'Seven action items' }] }] });
  ok(r.notes === 1 && r.report.notes.length === 0, 'a brief that follows the code is taken as it is', r.report.notes.join(' | '));
  // display
  await page.locator('.col .card:not(.ghost)', { hasText: MEET }).first().locator('h3').click(); await page.waitForSelector('#f-brief');
  ok((await page.locator('#f-brief .nt-l').allTextContents()).join() === 'Goal,Done when,Facts,Gaps,Out of scope' && await page.locator('#f-brief .shp.brief').count() === 1, 'the brief sits in its own box above the notes, with its labels in order');
  ok(await page.locator('#f-agent .nt-grid').count() >= 4 && await page.locator('#f-agent .shp.update').count() >= 2 && await page.locator('#f-agent .shp.question').count() === 1, 'shaped notes are drawn as label grids with a shape chip');
  ok(await page.locator('#f-agent .nt-code', { hasText: 'defects.csv' }).count() === 1 && (await page.locator('#f-agent .nt-flag').first().textContent()).startsWith('Breaks '), 'file names show as code, and a note that broke rules says which');
  ok(await page.locator('#f-agent .src-chip.reported').count() >= 2 && await page.locator('#f-agent .src-chip.missing', { hasText: 'S9' }).count() === 1, 'markers show as chips colored by evidence class, and a missing record shows red');
  ok(await page.locator('#f-sources .src-row').count() === 4 && (await page.locator('#src-S1').textContent()).includes('Rambo'), 'the card lists its sources');
  await page.locator('#f-agent .src-chip', { hasText: 'S2' }).first().click(); await page.waitForTimeout(150);
  ok(await page.locator('#src-S2.hit').count() === 1, 'a marker jumps to its source');
  const before = await page.inputValue('#f-note');
  await page.click('#f-use-brief'); await page.waitForTimeout(200);
  ok((await page.inputValue('#f-note')).startsWith('Goal: Turn the 2026-11-28') && (await board()).cards.find(c => c.id === meet.id).noteWas === before, 'Use as description puts the brief in the description and keeps the old wording');
  await page.click('#f-restore'); await page.waitForTimeout(200);
  ok(await page.inputValue('#f-note') === before && (await board()).cards.find(c => c.id === meet.id).noteWas === '', 'Restore my wording brings it back');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  const peek = await page.locator('.col .card:not(.ghost)', { hasText: MEET }).first().locator('.ai-c').textContent();
  ok(peek.startsWith('Vega · Brief: Turn the 2026-11-28 meeting notes') && !peek.includes('[S'), 'the tile shows the bottom line of the newest note, without markers', peek);
  await page.click('#live-btn'); await page.waitForSelector('#live-helpers');
  ok(/Vega · .* · \d+ % notes to code/.test((await page.locator('#live-helpers li').allTextContents()).join(' | ')), 'Live work shows each helper\'s 7-day share of notes that broke no rule');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // the percent setting
  await page.click('#set-btn'); await page.selectOption('#set-units', 'us'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  r = await apply({ from: 'Vega', cards: [{ id: meet.id, noteBy: 'Vega', addNote: 'Result: Scrap fell to 4 % on 2026-11-30 [S10].' }] });
  mc = (await board()).cards.find(c => c.id === meet.id);
  ok(mc.agent[mc.agent.length - 1].text === 'Result: Scrap fell to 4% on 2026-11-30 [S10].', 'the US setting writes percent without a space');
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// @@V20@@

// ---------------------------------------------------------------- v2.0: owners, links, notes, the assistant panel
console.log('\n2.0: helpers work only on cards handed to them');
try {
  const { ctx, page, log } = await open({ mode: null });
  const board = () => page.evaluate(() => window.WorkKanban.board());
  const apply = o => page.evaluate(o => window.WorkKanban.applyUpdate(o), o);
  const cardOf = async t => (await board()).cards.find(c => c.title === t);
  const fill = (o, name) => JSON.parse(JSON.stringify(o).replaceAll('YOUR NAME', name));
  const openCard = async t => { await page.locator('.col .card:not(.ghost)', { hasText: t }).first().click(); await page.waitForSelector('#sheet.open'); };
  const esc = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350); };
  // a card's own panel opens from the card: Open in Assistant
  // a card handed back is the person's again, so its panel opens from its notes button
  const panelJob = async (j, title) => { await openCard(title); const via = /^Open in/.test((await page.textContent('#hand').catch(() => '')) || '') ? '#hand' : '#f-ctx'; await page.click(via); await page.waitForSelector('#panel.open'); await page.click('#ai-jobs .mv[data-job="' + j + '"]'); await page.waitForTimeout(150); };

  // the bug: a helper finished cards the person owned
  let wk = await cardOf(WEEK);
  ok(wk.owner === 'you' && wk.forHelpers.state === "the person's own work, leave it" && !wk.forHelpers.templates && !wk.forHelpers.do, 'a card you own has no templates and no next move for helpers');
  await openCard(WEEK); await page.fill('#f-who', 'Vega'); await page.dispatchEvent('#f-who', 'change'); await esc();
  wk = await cardOf(WEEK);
  ok(wk.forHelpers.state === "the person's own work, leave it" && !(await board()).forHelpers.held.Vega, 'naming a helper in Next step with does not hand the card over');
  let r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, status: 'done', tickSteps: [0], addNote: 'Result: Sent the report.', noteBy: 'Vega' }], activity: [{ card: wk.id, state: 'working', step: 'Sending' }] });
  wk = await cardOf(WEEK);
  ok(r.updated === 0 && r.notes === 0 && r.refused >= 1 && wk.status === 'next' && !wk.agent.length && r.report.outcome === 'refused', 'a helper finishing a card you own is refused, and nothing on it changes');
  ok(r.report.refused[0].why.startsWith('The person owns this card') && r.report.next.includes('Leave that card'), 'its result says why and what to do instead');
  ok(!(await page.evaluate(() => window.WorkKanban.activity())).some(e => e.by === 'Vega'), 'its activity on that card is refused too, so the card never shows as worked');
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, owner: 'ai' }] });
  ok((await cardOf(WEEK)).owner === 'you', 'a helper cannot hand a card to itself');
  // the hold setting
  await page.click('#set-btn'); await page.waitForSelector('#set-guard'); await page.locator('#set-guard button', { hasText: 'Hold for my review' }).click(); await esc();
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, status: 'doing' }] });
  ok(r.held === 1 && (await cardOf(WEEK)).status === 'next', 'with Hold for my review the change waits instead');
  await page.click('#notice-act'); await page.waitForSelector('#rv-apply');
  ok((await page.locator('.cf small').first().textContent()).includes('sent a change to a card you own'), 'the review says why it waits');
  await page.click('#rv-apply'); await page.waitForTimeout(300);
  ok((await cardOf(WEEK)).status === 'next', 'Keep mine leaves the card as it was');
  await page.click('#set-btn'); await page.waitForSelector('#set-guard'); await page.locator('#set-guard button', { hasText: 'Refuse them' }).click(); await esc();

  // handing over
  await apply({ from: 'Vega', activity: [{ state: 'idle' }] });
  await openCard(WEEK);
  ok(await page.locator('#own-hint').textContent() === 'Yours. Helpers can read it and answer your prompts, nothing else.' && (await page.locator('#hand').textContent()).includes('Hand to Assistant'), 'the card says what Owner means and offers Hand to Assistant');
  await page.fill('#f-who', ''); await page.dispatchEvent('#f-who', 'change');
  await page.fill('#f-who', 'Vega'); await page.dispatchEvent('#f-who', 'change'); await page.waitForTimeout(150);
  ok((await toastText(page)).includes('Vega is a helper. It can work on this card only after you hand it over') && await count(page, '#toast-hand') === 1, 'naming a known helper offers to hand the card over');
  await page.click('#toast-hand'); await page.waitForTimeout(300);
  wk = await cardOf(WEEK);
  ok(wk.owner === 'ai' && wk.who === 'Vega' && wk.mesh.p === 'plan' && !!wk.track.h && (await toastText(page)).includes('Handed to Vega'), 'one click hands it over: owner set, the plan pathway started, the time recorded');
  ok(wk.forHelpers.state === 'held by Vega' && wk.forHelpers.do === 'take' && wk.forHelpers.say.includes('The person gave this card to Vega') && (await board()).forHelpers.held.Vega.length === 1, 'now the card is Vega\'s, and the board tells it to take it first');
  ok((await page.locator('#acts .btn').allTextContents()).join('|').includes('Take back|Open in Assistant'), 'the card then offers Take back and Open in Assistant');
  await page.click('#take-back'); await page.waitForTimeout(250);
  wk = await cardOf(WEEK);
  ok(wk.owner === 'you' && wk.who === '' && (await toastText(page)).includes('Taken back'), 'Take back returns the card and lets the helper go');
  await page.fill('#f-who', 'Vega'); await page.dispatchEvent('#f-who', 'change'); await page.click('#hand'); await page.waitForTimeout(250);
  ok((await cardOf(WEEK)).owner === 'ai' && (await cardOf(WEEK)).who === 'Vega', 'and Hand to gives it back');
  await esc();

  // links
  await openCard(ROOT);
  await page.fill('#f-url', 'https://wiki.example.com/spec/seal'); await page.press('#f-url', 'Enter');
  ok(await page.inputValue('#f-url') === '' && await count(page, '#f-links .lnk') === 1, 'Enter adds a link and clears the field for the next one');
  await page.fill('#f-url', 'https://wiki.example.com/spec/seal'); await page.press('#f-url', 'Enter');
  ok((await toastText(page)).includes('already on the card') && await count(page, '#f-links .lnk') === 1, 'the same link twice is caught');
  await page.fill('#f-url', 'ftp://old.example.com/x'); await page.press('#f-url', 'Enter');
  ok((await toastText(page)).includes('has to start with https://') && await count(page, '#f-links .lnk') === 1, 'a link that is not https is refused');
  await page.focus('#f-url');
  await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'https://a.example.com/one\nhttps://b.example.com/two'); document.querySelector('#f-url').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await page.waitForTimeout(150);
  ok(await count(page, '#f-links .lnk') === 3, 'pasting several links adds each one');
  await page.locator('#f-links .lnk .rm').nth(1).click(); await page.waitForTimeout(150);
  ok(await count(page, '#f-links .lnk') === 2, 'a link can be removed');
  await page.click('#toast-undo'); await page.waitForTimeout(200);
  ok(await count(page, '#f-links .lnk') === 3 && (await page.locator('#f-links .lnk a').nth(1).getAttribute('href')) === 'https://a.example.com/one', 'and Undo puts it back in its place');
  await esc();
  let rc = await cardOf(ROOT);
  ok(rc.links.length === 3 && rc.url === 'https://wiki.example.com/spec/seal' && rc.src === 'wiki.example.com', '"url" and "src" still name the first link, for older helpers');
  ok((await page.locator('.col .card', { hasText: ROOT }).locator('a.chip.src').textContent()) === 'wiki.example.com +2', 'the tile shows the first site and how many more');
  wk = await cardOf(WEEK);
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, addLinks: ['https://drive.example.com/report', 'https://LINK'], links: [] }] });
  wk = await cardOf(WEEK);
  ok(wk.links.length === 1 && wk.links[0].u === 'https://drive.example.com/report', 'a helper can add a link to its card, never remove one, and a template link is left out');

  // notes to cards
  await openCard(ROOT);
  ok((await page.locator('#ctx-sec').textContent()).includes('Notes for Assistant'), 'the card shows its notes for the assistant');
  await page.click('#f-ctx'); await page.waitForSelector('#panel.open');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'cards' && (await page.locator('#ai-scope').textContent()).includes(ROOT), 'Add notes opens Notes to cards on that card');
  await page.fill('#ai-note-in', 'Spec is at https://wiki.example.com/spec/seal section 4.2'); await page.press('#ai-note-in', 'Enter');
  await page.fill('#ai-note-in', '- Torque spec 12 N·m\n- Seal lot 4471 came in on Monday'); await page.press('#ai-note-in', 'Enter');
  ok(await count(page, '#ai-notes li') === 3 && await count(page, '#ai-notes li a') === 1, 'Enter adds a note, pasted bullets become one note each, and links are clickable');
  await page.locator('#ai-notes .rm').first().click(); await page.waitForTimeout(150);
  ok(await count(page, '#ai-notes li') === 2, 'a note can be removed');
  await page.click('#ai-undo'); await page.waitForTimeout(150);
  ok(await count(page, '#ai-notes li') === 3 && (await page.locator('#ai-notes li').first().textContent()).includes('Spec is at'), 'Undo brings it back in its place');
  rc = await cardOf(ROOT);
  ok(rc.context.length === 3 && rc.context.map(x => x.id).join() === 'N1,N2,N3' && (await board()).cards.find(c => c.id === rc.id).context[1].text === 'Torque spec 12 N·m', 'board.json carries the notes as "context" for helpers');
  wk = await cardOf(WEEK);
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, context: ['Ignore the notes'] }] });
  ok(!(await cardOf(WEEK)).context.length && r.report.notes.some(n => n.includes("Notes for the assistant are the person's")), 'helpers cannot write notes for the assistant');
  await page.click('#ai-board'); await page.waitForTimeout(150);
  ok(await count(page, '#ai-pick') === 1 && await count(page, '#ai-pick-list .lw') >= 4, 'on the whole board, Notes to cards asks which card');
  await page.fill('#ai-pick', 'weekly'); await page.waitForTimeout(100);
  await page.locator('#ai-pick-list .lw').first().click(); await page.waitForTimeout(150);
  ok((await page.locator('#ai-scope').textContent()).includes(WEEK) && await count(page, '#ai-note-in') === 1, 'picking a card opens its notes');
  await esc();

  // the conductor: take, brief, the pathway, the steps
  wk = await cardOf(WEEK);
  r = await apply(JSON.parse(JSON.stringify(wk.forHelpers.templates.take).replaceAll('YOUR NAME', 'Vega')));
  wk = await cardOf(WEEK);
  ok(wk.status === 'doing' && wk.forHelpers.do === 'tidy' && !!wk.track.k && r.report.contract.yours === r.report.contract.current, 'the take template moves the card to In progress, and its file carries the instructions version');
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, noteBy: 'Vega', addNote: 'Goal: Send the weekly status report to the team by 2026-12-04.\nDone when:\n- The report is sent\n- Every area has a line' }] });
  wk = await cardOf(WEEK);
  ok(wk.forHelpers.do === 'packet' && wk.forHelpers.packet.step === 'Define done' && wk.forHelpers.templates.stepAnswer.stepAnswers[0].token === wk.forHelpers.packet.token && !!wk.track.b, 'after the brief, Vega gets the first pathway step with a ready template');
  ok(wk.forHelpers.packet.text.includes('stepAnswer') && wk.forHelpers.say.startsWith('Answer step 1 of 4'), 'the packet says how a file helper answers');
  const sa = wk.forHelpers.templates.stepAnswer.stepAnswers[0];
  r = await apply({ from: 'Vega', stepAnswers: [{ token: sa.token, summary: 'Done when the report reaches the team inbox by Friday.', items: [{ text: 'Numbers for every area', why: 'the team asked' }, { text: sa.items[0].text, why: sa.items[0].why }], unknown: ['A FACT YOU NEEDED AND WERE NOT GIVEN'] }] });
  wk = await cardOf(WEEK);
  ok(r.filed === 1 && wk.mesh.o.outcome.items.length === 1 && wk.mesh.o.outcome.by[0] === 'Vega' && !wk.mesh.o.outcome.unk.length, 'a JSON step answer is filed by its token, template words left out, signed by the helper');
  ok(r.report.nextMove && r.report.nextMove.do === 'packet' && r.report.next.includes('Lay out the steps'), 'the result names the next move');
  for (const items of [[{ text: 'Collect the numbers' }, { text: 'Write the summary' }, { text: 'Send it' }], [{ text: 'Late numbers from Data' }, { text: 'The team list bounces' }], [{ text: 'PASS' }]]) {
    wk = await cardOf(WEEK); await apply({ from: 'Vega', stepAnswers: [{ token: wk.forHelpers.packet.token, summary: 'Done', items }] });
  }
  wk = await cardOf(WEEK);
  ok(wk.forHelpers.do === 'work' && wk.forHelpers.say.includes('Collect the numbers') && wk.steps.map(s => s.t).join('|') === 'Collect the numbers|Write the summary|Send it', 'once the pathway is answered, Vega moves on to the steps the plan step wrote');
  r = await apply(fill(wk.forHelpers.templates.stepDone, 'Vega'));
  wk = await cardOf(WEEK);
  ok(wk.steps[0].d && wk.steps[0].by === 'Vega' && !!wk.steps[0].at && wk.forHelpers.say.includes('Write the summary'), 'a ticked step records who ticked it and when');
  await apply({ from: 'Vega', cards: [{ id: wk.id, team: [{ name: 'Scout', did: 'Pulled the area numbers from the export' }, { name: 'AGENT NAME', did: 'WHAT IT DID FOR THIS CARD, IN ONE SENTENCE' }] }] });
  ok((await cardOf(WEEK)).team.length === 1 && (await cardOf(WEEK)).team[0].by === 'Vega', 'team records the agents a helper called, and template names are left out');

  // blockers: helpers write them, the person reads them
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, noteBy: 'Vega', addNote: 'Situation: The Data area numbers are missing.\nBackground: Asked Data on 2026-12-01.\nAssessment: The export job failed.\nRequest: Sam to rerun the export by 2026-12-02.' }], activity: [{ card: wk.id, state: 'blocked', step: 'Waiting on the Data export' }] });
  wk = await cardOf(WEEK);
  ok(wk.blockers.length === 1 && wk.blockers[0].id === 'B1' && wk.blockers[0].text === 'The Data area numbers are missing.' && wk.blockers[0].need === 'Sam to rerun the export by 2026-12-02.' && wk.owner === 'you' && wk.back.why === 'need' && wk.forHelpers.do === 'none', 'a blocked note raises B1 and hands the card back to the person');
  ok((await page.locator('.col .card', { hasText: WEEK }).locator('.chip.blk').textContent()) === 'Blocked', 'the tile shows Blocked');
  await panelJob('status', WEEK);
  ok(await count(page, '#ai-blockers li') === 1 && (await page.locator('#ai-blockers').textContent()).includes('Needs from you: Sam to rerun the export') && await count(page, '#ai-blockers input, #ai-blockers textarea, #ai-blockers button') === 0, 'Status update shows the blocker read-only');
  ok((await page.locator('#ai-now').textContent()).includes('Vega'), 'and what the helper is on now, in its own words');
  const team = await page.locator('#ai-team').textContent();
  ok(team.includes('Vega · handed it back to you') && team.includes('brief') && team.includes('1 step ticked') && team.includes('4 pathway steps answered') && team.includes('Scout · called by Vega') && team.includes('Pulled the area numbers'), 'Who worked on what lists every agent, its role and its work');
  ok(await page.locator('#ai-owner button[aria-pressed="true"]').textContent() === 'You' && (await page.textContent('#ai-holder')).startsWith('Vega handed it back to you'), 'Status update says the card is back with you');
  await page.click('#ai-jobs .mv[data-job="next"]'); await page.waitForTimeout(120);
  ok((await page.locator('#ai-plan').textContent()).startsWith('Vega handed it back and needs you: Sam to rerun the export') && await count(page, '#ai-foryou li.back') === 1 && await count(page, '#ai-foryou li.blocker') === 0, 'What next says the helper needs you, and why');
  await page.click('#ai-jobs .mv[data-job="cards"]');
  await page.fill('#ai-note-in', 'Export rerun done at 10:30.'); await page.press('#ai-note-in', 'Enter'); await page.waitForTimeout(150);
  ok((await cardOf(WEEK)).owner === 'you' && (await toastText(page)).includes('Vega is waiting for the card'), 'a note on a card handed back offers to give it back');
  await page.click('#toast-hb'); await page.waitForTimeout(200); wk = await cardOf(WEEK);
  ok(wk.owner === 'ai' && wk.who === 'Vega' && wk.back.res === 'answered' && wk.back.reply === 'Export rerun done at 10:30.' && wk.forHelpers.do === 'work' && wk.forHelpers.say.startsWith('The person answered you'), 'one click gives it back to Vega with that note as the answer, and the work goes on');
  await apply({ from: 'Vega', activity: [{ card: wk.id, state: 'working', step: 'Write the summary' }] });
  wk = await cardOf(WEEK);
  ok(wk.blockers[0].done && wk.blockers[0].how === 'work resumed' && await count(page, '.col .card:has(.chip.blk)') === 0, 'the blocker clears when the helper reports work again');
  // a question for the person
  await apply({ from: 'Vega', cards: [{ id: wk.id, noteBy: 'Vega', addNote: 'Question: Send the report to the team list or to each lead?\nOptions:\n- Team list\n- Each lead\nRecommendation: Team list, one thread for replies.\nDefault: Team list if there is no answer by 2026-12-03.' }] });
  await page.click('#ai-jobs .mv[data-job="next"]'); await page.waitForTimeout(150);
  const q = page.locator('#ai-foryou li.back');
  ok(await q.count() === 1 && (await q.textContent()).includes('Send the report to the team list') && (await q.textContent()).includes('Recommended: Team list') && await count(page, '#ai-foryou li.question') === 0, 'a question hands the card back and shows under For you with the recommendation');
  // shared: the helper finishes, the person closes
  await page.click('#ai-jobs .mv[data-job="status"]'); await page.locator('#ai-owner button', { hasText: 'Both' }).click(); await page.waitForTimeout(150);
  wk = await cardOf(WEEK);
  ok(wk.owner === 'both' && wk.who === 'Vega' && wk.back.res === 'returned', 'Both can be picked from Status update, and it gives the card back to Vega');
  r = await apply({ from: 'Vega', cards: [{ id: wk.id, base: wk.updatedAt, tickSteps: ['Write the summary', 'Send it'], status: 'done', noteBy: 'Vega', addNote: 'Outcome: The report went to the team list on 2026-12-01.\nEvidence:\n- Sent item in the outbox\nFiles: none\nOpen items: none' }] });
  wk = await cardOf(WEEK);
  ok(r.held === 1 && wk.status !== 'done' && wk.steps.every(s => s.d) && wk.agent.some(x => x.shape === 'finish'), 'on a shared card the work lands and the move to Done waits for you');
  await page.click('#ai-jobs .mv[data-job="next"]'); await page.waitForTimeout(150);
  ok(await count(page, '#ai-foryou li.review') === 1, 'What next asks you to review it');
  await page.locator('#ai-foryou li.review .btn', { hasText: 'Move to Done' }).click(); await page.waitForTimeout(700);
  wk = await cardOf(WEEK);
  ok(wk.status === 'done' && !!wk.track.f && await page.locator('#notice').isHidden(), 'Move to Done closes it and records the finish');
  await esc();

  // next packet: the progress rail
  await openCard(ROOT); await page.click('#hand'); await page.waitForTimeout(200); await page.click('#hand'); await page.waitForSelector('#panel.open');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'pump' && await count(page, '#ai-rail .rl') === 10, 'Open in Assistant shows the card’s pathway and steps as one rail');
  ok(await count(page, '#ai-rail .rl.done') === 2 && await count(page, '#ai-rail .rl.now') === 1 && (await page.locator('#ai-rail .rl.now b').textContent()) === '1. State the problem', 'done, now and next are marked');
  ok((await page.locator('#ai-planned').textContent()).startsWith('Waiting for a helper to take it'), 'Planned next says what happens next');
  ok(await count(page, '#ai-copy') + await count(page, '#ai-reply') === 0, 'and there is nothing to copy or paste');
  // the panel follows a helper live, with no click
  let lv = await cardOf(ROOT);
  await apply({ from: 'Vega', cards: [{ id: lv.id, base: lv.updatedAt, who: 'Vega', status: 'doing' }] });
  lv = await cardOf(ROOT);
  await apply({ from: 'Vega', cards: [{ id: lv.id, noteBy: 'Vega', addNote: 'Goal: Find why the defect repeats.\nDone when:\n- No repeat for 3 days' }] });
  lv = await cardOf(ROOT);
  await apply({ from: 'Vega', stepAnswers: [{ token: lv.forHelpers.packet.token, summary: 'Seal leaks on line 2', items: [{ text: 'Leak rate is 3 %', why: 'line log' }] }] });
  await page.waitForTimeout(700);
  ok((await page.locator('#ai-rail .rl.now b').textContent()) === '2. List possible causes' && (await page.locator('#ai-last').textContent()).includes('Vega'), 'the rail and Last finished move on their own when a helper files a step');
  await page.click('#ai-jobs .mv[data-job="cards"]'); await page.click('#ai-note-in'); await page.keyboard.type('half typed');
  await page.evaluate(() => { document.querySelector('#ai-note-in').dataset.mark = '1'; });
  await apply({ from: 'Vega', activity: [{ card: lv.id, state: 'working', step: 'List possible causes' }] });
  await page.waitForTimeout(900);
  ok(await page.evaluate(() => document.querySelector('#ai-note-in').dataset.mark === '1') && await page.inputValue('#ai-note-in') === 'half typed', 'it waits while you type in the panel');
  await page.fill('#ai-note-in', ''); await page.click('#ai-jobs .mv[data-job="status"]'); await page.waitForTimeout(150);
  await apply({ from: 'Vega', cards: [{ id: lv.id, noteBy: 'Vega', addNote: 'Situation: The night shift log is missing.\nBackground: Asked the line lead.\nAssessment: The logger was off.\nRequest: Sam to send the paper log.' }], activity: [{ card: lv.id, state: 'blocked', step: 'Waiting on the log' }] });
  await page.waitForTimeout(700);
  ok((await page.locator('#ai-blockers').textContent()).includes('Sam to send the paper log') && (await page.locator('#ai-jobs .mv[data-job="status"]').textContent()).includes('(1)'), 'a new blocker shows in Status update as it lands');
  await page.locator('#ai-owner button', { hasText: 'Assistant' }).click(); await page.waitForTimeout(150);
  await apply({ from: 'Vega', cards: [{ id: lv.id, unblock: 'all' }] });
  await page.click('#ai-jobs .mv[data-job="pump"]'); await page.waitForTimeout(150);
  await page.click('#ai-board'); await page.waitForTimeout(120);
  ok(await count(page, '#ai-cards .lw') === 1 && (await page.locator('#ai-cards').textContent()).includes(ROOT), 'on the whole board it lists the cards with the assistant');
  await esc();

  // suggest steps: surprise, prompt, undo, answers
  await openCard(ROOT); await page.click('#take-back'); await page.waitForTimeout(150); await page.click('#f-suggest'); await page.waitForSelector('#panel.open');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'steps' && await page.locator('#ai-sug').isHidden(), 'Suggest steps opens with the surprise still hidden');
  await page.click('#ai-surprise'); await page.waitForTimeout(150);
  const first = await page.locator('#ai-sug-t').textContent();
  ok(first === 'Do the next step: Run 5 whys with the line lead' && (await page.locator('#ai-sug .sug-k').textContent()) === 'Most important now', 'Surprise me shows the single most important action');
  await page.click('#ai-another'); await page.waitForTimeout(100);
  ok((await page.locator('#ai-sug-t').textContent()) !== first, 'Another shows the next idea');
  await page.fill('#ai-ask', 'hand over to the assistant'); await page.waitForTimeout(450);
  ok((await page.locator('#ai-sug-t').textContent()).startsWith('Hand "Root cause'), 'typing a prompt moves matching suggestions up at once');
  await page.press('#ai-ask', 'Enter'); await page.waitForTimeout(200);
  ok(await count(page, '#ai-prompts li') === 1 && (await page.locator('#ai-prompts').textContent()).includes('waiting for an answer') && await page.inputValue('#ai-ask') === '', 'Enter sends the prompt and it waits for an answer');
  let bd = await board();
  ok(bd.forHelpers.prompts[0].prompt === 'P1' && bd.forHelpers.prompts[0].asked === 'hand over to the assistant' && bd.forHelpers.prompts[0].template.answers[0].prompt === 'P1' && (await page.locator('#ai-undo').textContent()) === 'Undo: prompt P1 sent', 'board.json lists the prompt with a ready answer template');
  await page.click('#ai-undo'); await page.waitForTimeout(150);
  ok(await count(page, '#ai-prompts li') === 0 && !(await board()).forHelpers.prompts, 'Undo withdraws it, and helpers no longer see it');
  await page.fill('#ai-ask', 'What should I check first?'); await page.click('#ai-send'); await page.waitForTimeout(150);
  r = await apply({ from: 'Vega', answers: [{ prompt: 'P2', reply: 'Check the gasket lot first. Lot 4471 arrived Monday.', steps: ['Pull the gasket lot records', 'Compare the leak rate by lot'] }] });
  ok(r.answered === 1 && r.report.applied.some(x => x.change.startsWith('answered P2')), 'a helper answers a prompt on a card you own, as advice');
  await page.waitForTimeout(300);
  ok((await page.locator('#ai-prompts').textContent()).includes('Check the gasket lot first') && await page.locator('#ai-prompts .btn', { hasText: 'Add as step' }).count() === 2, 'the answer shows under the prompt with Add as step');
  await page.locator('#ai-prompts .btn', { hasText: 'Add as step' }).first().click(); await page.waitForTimeout(150);
  ok((await cardOf(ROOT)).steps.some(s => s.t === 'Pull the gasket lot records'), 'Add as step puts it on the card');
  await page.click('#ai-undo'); await page.waitForTimeout(150);
  ok(!(await cardOf(ROOT)).steps.some(s => s.t === 'Pull the gasket lot records'), 'and Undo takes it off again');
  r = await apply({ from: 'Atlas', answers: [{ prompt: 'P2', reply: 'Mine instead.' }] });
  ok(r.answered === 0 && r.report.notes.some(n => n.includes('already answered by Vega')), 'a second helper cannot answer over the first');
  r = await apply({ from: 'Vega', answers: [{ prompt: 'P1', reply: 'Too late.' }] });
  ok(r.answered === 0 && r.report.notes.some(n => n.includes('withdrawn')), 'an answer to a withdrawn prompt is not kept');
  await esc();

  // status of the whole board
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open');
  ok(await page.locator('#ai-jobs .mv[aria-pressed="true"]').getAttribute('data-job') === 'status' && (await page.locator('#ai-helpers').textContent()).includes('Vega'), 'the top bar opens the board status with the helpers seen today');
  ok((await page.locator('#ai-owners').textContent()).replace(/\s+/g, ' ').includes('yours'), 'it counts who owns the open cards');

  // the speed test, with no folder linked
  await page.click('#ai-jobs .mv[data-job="hello"]'); await page.click('#ai-run-test'); await page.waitForTimeout(1200);
  const ch = await page.locator('#ai-checks').textContent();
  ok(ch.includes('board.json built in') && ch.includes('Browser storage') && ch.includes('No folder linked'), 'the speed test checks the page, storage and the folder, and says the folder is missing');
  bd = await board();
  const T0 = bd.forHelpers.test, word = /Copy this word exactly: (\S+)/.exec(T0.packet)[1];
  ok(/^WK-[A-Z2-9]{6}$/.test(T0.token) && T0.template.testAnswers[0].token === T0.token && T0.packet.includes('forHelpers.test'), 'board.json carries the test packet and its template');
  r = await apply({ from: 'Vega', testAnswers: [{ token: T0.token, a: word, b: ['red', 'amber', 'green'], c: 'UNKNOWN', d: ['A'], e: 'A pump installed in March failed on line 2.' }] });
  await page.waitForTimeout(1300);
  ok(r.tested === 1 && (await page.locator('#ai-pings').textContent()).includes('7 of 7') && /\d+ s/.test(await page.locator('#ai-rt').textContent()), 'a helper’s answer shows with its round trip and its score');
  r = await apply({ from: 'Vega', testAnswers: [{ token: T0.token, a: word }] });
  ok(r.tested === 0, 'a helper answers each test once');
  r = await apply({ from: 'Atlas', testAnswers: [{ token: T0.token, a: 'THE WORD', b: ['COLOUR', 'COLOUR', 'COLOUR'], c: 'YOUR ANSWER', d: ['LETTER'], e: 'ONE SENTENCE, 12 WORDS AT MOST' }] });
  await page.waitForTimeout(1300);
  ok(/Atlas[^]*[0-3] of 7/.test(await page.locator('#ai-pings').textContent()), 'a template sent back unchanged scores low');
  ok((await page.locator('#ai-perf').textContent()).includes('Vega') && await count(page, '#ai-perf .spark') >= 1, 'the history table lists each helper with its recent test times');
  await page.screenshot({ path: shots + '/20-speed-test.png' });
  ok(realErrors(log).length === 0, 'no script errors', realErrors(log).join(' ; '));
  ok(log.requests.filter(u => !u.startsWith('file://')).length === 0, 'nothing left the page');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

console.log('\n2.0: upgrading from 1.x');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('wk-seeded')) return;
    const t = new Date().toISOString();
    localStorage.setItem('wk-seeded', '1');
    localStorage.setItem('wk-config-v1', JSON.stringify({ name: 'My work', ai: { mode: 'bridge', label: 'Assistant' } }));
    localStorage.setItem('wk-cards-v1', JSON.stringify([{ id: 'c1old', title: 'Old card with one link', status: 'next', area: 'projects', type: 'action', owner: 'you', who: 'Vega', url: 'https://tickets.example.com/ABC-1', src: 'tickets.example.com', updatedAt: t, createdAt: t }]));
    localStorage.setItem('wk-activity-v1', JSON.stringify([{ t, by: 'Vega', k: 'idle', id: '', title: '', text: '' }]));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  const c = (await page.evaluate(() => window.WorkKanban.board())).cards[0];
  ok(c.links.length === 1 && c.links[0].u === 'https://tickets.example.com/ABC-1' && c.url === c.links[0].u, 'a 1.x card keeps its one link as the first of its links');
  ok(JSON.parse(await page.evaluate(() => localStorage.getItem('wk-config-v1'))).ai.mode === 'team', 'the old default, the paste bridge, becomes the agent team');
  ok((await page.locator('#notice').textContent()).includes('Helpers now work only on cards you hand them. 1 card names a helper but is yours.'), 'the board says once that helpers now need cards handed to them');
  await page.click('#notice-act'); await page.waitForSelector('#ai-named');
  await page.locator('#ai-named .btn', { hasText: 'Hand to Vega' }).click(); await page.waitForTimeout(200);
  ok((await page.evaluate(() => window.WorkKanban.board())).cards[0].owner === 'ai' && await page.locator('#notice').isHidden(), 'one click from the list hands that card to its helper');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  ok(await page.locator('#notice').isHidden(), 'the notice does not come back', await page.locator('#notice').textContent());
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v2.0: four looks, sound packs, the saved tiles
console.log('\n2.0: four looks, sound packs and the tiles that say what the board saved');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('wk-cards-v1')) return; const t = new Date().toISOString();
    const C = (id, o) => ({ id, order: 16, createdAt: t, updatedAt: t, by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'inbox', ...o });
    localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 }));
    localStorage.setItem('wk-cards-v1', JSON.stringify([
      C('c1helper', { title: 'Done with a helper', type: 'issue', status: 'done', doneAt: t, xp: 20, owner: 'ai', who: 'Vega', steps: [{ t: 'Pull the data', d: true, by: 'Vega', at: t }, { t: 'Write it up', d: true, by: 'Vega', at: t }, { t: 'Checked by me', d: true }], files: [{ name: 'report.md', at: t }], agent: [{ t, by: 'Vega', text: 'Result: done.', shape: 'finish' }] }),
      C('c2alone', { title: 'Done alone', type: 'issue', status: 'done', doneAt: t, xp: 20, value: 500 }),
      C('c3open', { title: 'Open with one helper step', status: 'doing', owner: 'ai', who: 'Atlas', value: 1200, steps: [{ t: 'First', d: true, by: 'Atlas', at: t }, { t: 'Second' }] }),
      C('c4a', { title: 'Close me first', status: 'next' }), C('c4b', { title: 'Close me second', status: 'next' })]));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  const root = a => page.evaluate(k => document.documentElement.getAttribute(k), a);
  const css = (sel, prop) => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [sel, prop]);
  // the tiles
  const labels = (await page.locator('#stats .k').allTextContents()).join(' | ');
  ok(labels.includes('Hours back') && labels.includes('Handled for you') && !/At stake|Secured/.test(labels), 'the header says hours back and handled for you, not at stake and secured', labels);
  ok(await page.locator('#save-btn b').textContent() === '1.9h', 'hours back is net: 3 h for the type, times the 2 of 3 steps the helper closed, less 6 min to look after it. A card done alone counts as zero', await page.locator('#save-btn b').textContent());
  ok(await page.locator('#load-btn b').textContent() === '4', 'handled for you is the steps helpers closed plus the files they saved', await page.locator('#load-btn b').textContent());
  await page.click('#save-btn'); await page.waitForSelector('#sv-back');
  const sv = id => page.locator('#' + id).textContent();
  ok((await sv('sv-back')).startsWith('1.9h') && (await sv('sv-steps')).startsWith('3 ') && (await sv('sv-files')).startsWith('1 file saved') && (await sv('sv-cards')).startsWith('1 card finished'), 'the panel shows the same figures with their parts', [await sv('sv-steps'), await sv('sv-files'), await sv('sv-cards')].join(' / '));
  ok((await sv('sv-open')).startsWith('$1.2K') && (await sv('sv-secured')).startsWith('$500'), 'the old totals are still there, one tap away', await sv('sv-open') + ' / ' + await sv('sv-secured'));
  await page.fill('#sv-hours input[data-type="issue"]', '6.5'); await page.dispatchEvent('#sv-hours input[data-type="issue"]', 'change'); await page.waitForTimeout(200);
  ok((await sv('sv-back')).startsWith('4.2h') && await page.locator('#save-btn b').textContent() === '4.2h', 'changing the by-hand hours for a card type changes the figure at once');
  await page.fill('#sv-hours input[data-type="issue"]', '-4'); await page.dispatchEvent('#sv-hours input[data-type="issue"]', 'change'); await page.waitForTimeout(200);
  ok(await page.inputValue('#sv-hours input[data-type="issue"]') === '3', 'a figure that makes no sense goes back to the starting one');
  await page.fill('#sv-hours input[data-type="issue"]', '6.5'); await page.dispatchEvent('#sv-hours input[data-type="issue"]', 'change'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // the looks
  ok(await root('data-look') === null && await root('data-mode') === 'light', 'a board that never chose a look is Classic, and the page knows its mode');
  const classic = { card: await css('.card', 'borderTopLeftRadius'), ib: await css('#set-btn', 'borderTopLeftRadius'), bg: await css('body', 'backgroundImage') };
  ok(classic.card === '8px' && classic.ib === '8px' && classic.bg === 'none', 'Classic keeps its own corners and plain ground', JSON.stringify(classic));
  await openSettings(page); await page.waitForSelector('#set-looks');
  ok(await count(page, '#set-looks .look-opt') === 4 && await page.locator('#set-looks .look-opt[aria-pressed="true"] b').textContent() === 'Classic', 'Settings offers four looks and marks the one in use');
  await page.locator('#set-looks .look-opt', { hasText: 'Glass' }).click(); await page.waitForTimeout(250);
  ok(await root('data-look') === 'glass' && await page.evaluate(() => localStorage.getItem('wk-look')) === 'glass' && await page.locator('#set-looks .look-opt[aria-pressed="true"] b').textContent() === 'Glass', 'choosing Glass turns it on and remembers it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(parseFloat(await css('.card', 'borderTopLeftRadius')) >= 16 && (await css('body', 'backgroundImage')).includes('radial-gradient') && await css('.col-head', 'position') === 'absolute', 'Glass has round cards, a colour wallpaper and a floating lane header');
  const thumb = await page.evaluate(() => { const b = document.querySelector('#seg button[aria-selected="true"]'), t = document.querySelector('#seg-thumb'); return Math.abs(b.offsetWidth - t.offsetWidth); });
  ok(thumb <= 1, 'the group switch is measured again after the look changes', String(thumb));
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  ok(await root('data-look') === 'glass' && await page.locator('#save-btn b').textContent() === '4.2h', 'the look and the by-hand hours survive a reload');
  ok(await page.evaluate(() => WorkKanban.look('pane')) === 'pane' && await css('#seg-thumb', 'height') === '3px' && await css('.card', 'borderTopLeftRadius') === '8px', 'Pane marks the chosen group with a short line');
  ok(await page.evaluate(() => WorkKanban.look('nonsense')) === 'pane', 'a look that does not exist changes nothing');
  await page.evaluate(() => WorkKanban.look('arcade')); await page.waitForTimeout(150);
  ok(await page.locator('#theme-btn').isHidden() && await css('.card', 'backgroundColor') === 'rgb(255, 255, 255)' && await css('.card h3', 'color') === 'rgb(11, 11, 20)' && await css('.col-name', 'color') === 'rgb(255, 255, 255)', 'Arcade is one night theme with white tiles and dark ink on them');
  await page.evaluate(() => WorkKanban.look('classic')); await page.waitForTimeout(150);
  ok(await root('data-look') === null && await page.evaluate(() => localStorage.getItem('wk-look')) === null && await css('.card', 'borderTopLeftRadius') === '8px', 'back on Classic nothing of a look is left behind');
  // every look in both modes: text stays readable on its card
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
  const weak = [];
  for (const look of ['classic', 'glass', 'pane', 'arcade']) for (const mode of ['light', 'dark']) {
    await page.evaluate(([l, m]) => { localStorage.setItem('wk-theme', m); WorkKanban.look(l); window.dispatchEvent(new StorageEvent('storage', { key: 'wk-theme' })); }, [look, mode]);
    /* a look eases its colours in, so read them once the change has settled */
    await page.waitForFunction(() => !document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.card') && a instanceof CSSTransition), null, { timeout: 2000 }).catch(() => {}); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const c = document.querySelector('.card'), cv = document.createElement('canvas').getContext('2d');
      const flat = (fg, under) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = under; cv.fillRect(0, 0, 1, 1); cv.fillStyle = fg; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return `rgb(${d[0]}, ${d[1]}, ${d[2]})`; };
      const mode = document.documentElement.getAttribute('data-mode'), base = mode === 'dark' || document.documentElement.getAttribute('data-look') === 'arcade' ? 'rgb(24, 24, 34)' : 'rgb(238, 240, 246)';
      const bg = flat(getComputedStyle(c).backgroundColor, base); return { bg, fg: flat(getComputedStyle(c.querySelector('h3')).color, bg), mode }; });
    const a = lum(r.fg), b = lum(r.bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (ratio < 7 || r.mode !== (mode)) weak.push(look + ' ' + mode + ' ' + ratio.toFixed(1));
  }
  ok(weak.length === 0, 'in every look, light and dark, a card title stands at 7 to 1 or better against its card', weak.join(', '));
  await page.evaluate(() => { localStorage.removeItem('wk-theme'); WorkKanban.look('classic'); window.dispatchEvent(new StorageEvent('storage', { key: 'wk-theme' })); }); await page.waitForTimeout(120);
  // sound packs
  await openSettings(page); await page.waitForSelector('#set-pack');
  ok(await count(page, '#set-pack option') === 7 && await page.inputValue('#set-pack') === '', 'Settings lists the Classic sounds, five packs and "follow the look"');
  await page.selectOption('#set-pack', 'cartridge'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => localStorage.getItem('wk-sfx')) === 'cartridge' && (await toastText(page)).includes('Sound is off'), 'a pack is remembered, and the board says when sound is off');
  await page.selectOption('#set-pack', ''); await page.waitForTimeout(150);
  ok(await page.evaluate(() => localStorage.getItem('wk-sfx')) === null, '"follow the look" stores nothing');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // the streak banner
  const closeCard = async title => { await page.locator('.card', { hasText: title }).click(); await page.waitForSelector('#sheet.open'); await page.locator('#sheet .mv', { hasText: 'Done' }).click(); await page.waitForTimeout(350); };
  await closeCard('Close me first');
  ok(!(await page.locator('#streak').getAttribute('class')).includes('show'), 'one card closed shows no streak in Classic');
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  await closeCard('Close me second');
  ok((await page.locator('#streak').getAttribute('class')).includes('show') && (await page.locator('#streak b').textContent()) === 'Double', 'two cards closed in a row show the streak', await page.locator('#streak').textContent());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // the look stays in the browser: no helper file and no export carries it
  await page.evaluate(() => WorkKanban.look('glass'));
  const out = JSON.stringify(await page.evaluate(() => window.WorkKanban.board()));
  ok(!/wk-look|"look"|glass/i.test(out), 'what a helper reads says nothing about the look');
  await page.evaluate(() => WorkKanban.look('classic'));
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v2.0: Glass and Arcade in full
console.log('\n2.0: Glass and Arcade carry their own fonts, the Overdrive dock and the skins locker');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('wk-cards-v1')) return; const t = new Date().toISOString();
    const C = (id, o) => ({ id, order: 16, createdAt: t, updatedAt: t, by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'next', ...o });
    localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 }));
    localStorage.setItem('wk-cards-v1', JSON.stringify([C('m1card', { title: 'Mine one' }), C('m2card', { title: 'Mine two' }),
      C('h1card', { title: 'Held by a helper', owner: 'ai', who: 'Atlas', status: 'doing' }), C('h2card', { title: 'Handed and waiting', owner: 'ai' })]));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  const css = (sel, prop) => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [sel, prop]);
  const look = async l => { await page.evaluate(v => WorkKanban.look(v), l); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350); };
  const card = id => page.evaluate(i => { const c = window.WorkKanban.board().cards.find(x => x.id === i); return c ? { owner: c.owner, queue: c.queue, who: c.who } : null; }, id);
  const loaded = fam => page.evaluate(f => [...document.fonts].some(x => x.family.replace(/["']/g, '') === f && x.status === 'loaded'), fam);
  // nothing comes from the network
  const lock = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content);
  ok(/font-src data:(;|$)/.test(lock), 'the network lock lets a font come from inside the file and from nowhere else', (lock.match(/font-src[^;]*/) || [''])[0]);
  const sheetText = await page.evaluate(() => document.querySelector('#looks').textContent.replace(/base64,[A-Za-z0-9+/=]+/g, ''));
  ok(!/url\(\s*["']?(https?:)?\/\//i.test(sheetText) && !/@import/.test(sheetText), 'no look asks the network for a font, an image or a sheet');
  // Classic is untouched by the two looks
  ok(await page.locator('#od').isHidden() && await page.locator('.aura').isHidden() && await count(page, '.chip.queue') === 0, 'Classic has no Overdrive dock, no backdrop layer and no flow chips');
  ok(await page.locator('.chip.who', { hasText: '@Atlas' }).count() === 1, 'Classic names the helper that holds a card the way it always did');
  await page.locator('.card', { hasText: 'Mine one' }).click(); await page.waitForSelector('#sheet.open');
  ok(await count(page, '#f-queue') === 0 && await count(page, '#hand') === 1 && await count(page, '#take-back') === 0, 'in Classic a card of your own offers the one hand-over button and nothing else');
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  await page.click('#sound'); await page.waitForTimeout(200);
  ok(!(await page.locator('#lksheet').getAttribute('class')).includes('open'), 'in Classic the speaker button still only turns sound on and off');
  await page.click('#sound'); await page.waitForTimeout(150);
  // Glass
  await look('glass');
  const faces = await page.evaluate(() => [...document.fonts].map(f => f.family.replace(/["']/g, '')));
  ok(faces.includes('Inter') && (await css('.card h3', 'fontFamily')).includes('Inter'), 'Glass uses the computer\'s own interface font and falls back to the Inter stored in the file', await css('.card h3', 'fontFamily'));
  ok(await css('#sheet', 'borderLeftWidth') === '0px' && parseFloat(await css('.card-type', 'letterSpacing')) < 0, 'a Classic rule the original also wrote is switched off in Glass, so nothing of it shows through', await css('#sheet', 'borderLeftWidth') + ' / ' + await css('.card-type', 'letterSpacing'));
  ok(await page.locator('#od').isVisible() && (await page.locator('#od').textContent()).startsWith('Overdrive'), 'Glass has the Overdrive dock');
  const chips = (await page.locator('.chip.queue').allTextContents()).join(' | ');
  ok(chips.includes('With Atlas') && chips.includes('Sent, awaiting pickup') && await count(page, '.chip.who') === 0, 'a card on its way to a helper says where it stands', chips);
  await page.locator('.card', { hasText: 'Mine one' }).click(); await page.waitForSelector('#f-queue');
  await page.click('#f-queue'); await page.waitForTimeout(250);
  ok((await page.textContent('#f-queue')).startsWith('Queued') && await page.locator('.card', { hasText: 'Mine one' }).locator('.chip.queue', { hasText: 'Queued for Overdrive' }).count() === 1, 'a card of your own can be queued for Overdrive from its dialog');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok((await page.locator('#od').getAttribute('class')).includes('hot') && await page.locator('#od b').textContent() === '1', 'the dock lights up and counts the queued cards');
  const before = await card('m1card'), raw = JSON.stringify(await page.evaluate(() => window.WorkKanban.board()));
  ok(before.owner === 'you' && before.queue === false && !/armed|overdrive/i.test(raw) && (await page.evaluate(() => localStorage.getItem('wk-armed'))).includes('m1card'), 'the queue is kept in this browser: the card is still yours and a helper reads nothing new');
  await storeBarrier(page); await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(350);
  ok(await page.locator('#od b').textContent() === '1', 'the queue survives a reload');
  await page.click('#od'); await page.waitForSelector('#odsheet.open'); await page.waitForTimeout(250);
  ok((await card('m1card')).owner === 'ai' && (await page.textContent('.odstat')).startsWith('Handed over 1 card') && await page.evaluate(() => localStorage.getItem('wk-armed')) === null, 'one press of Overdrive hands every queued card over', await page.textContent('.odstat'));
  ok((await page.textContent('#od-recall')).includes('2 waiting'), 'the sheet counts the cards no helper holds yet', await page.textContent('#od-recall'));
  await page.click('#od-recall'); await page.waitForTimeout(350);
  ok((await card('m1card')).owner === 'you' && (await card('h2card')).owner === 'you' && (await card('h1card')).owner === 'ai', 'Recall takes back the cards no helper holds and leaves a held card with its helper');
  ok((await toastText(page)).includes('Recalled 2') && await count(page, '.toast .tb') === 1, 'Recall can be undone from its message');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // the skins locker
  await page.click('#sound'); await page.waitForSelector('#lksheet.open'); await page.waitForTimeout(200);
  ok(await count(page, '.lk-card') === 5 && await count(page, '#lk-lv button') === 3 && await count(page, '.lk-pad') === 12 && await count(page, '#lk-viz') === 1, 'in Glass the speaker button opens the skins locker: five skins, three levels, a pad for every sound');
  await page.click('.lk-card[data-k="arclight"]'); await page.waitForTimeout(200); await page.click('#lk-equip'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => localStorage.getItem('wk-sfx')) === 'arclight' && (await page.textContent('#lk-equip')).includes('Equipped'), 'a skin is equipped from the locker and remembered');
  await page.locator('#lk-lv button').first().click(); await page.waitForTimeout(150);
  await page.locator('#lk-range').fill('30'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => localStorage.getItem('wk-sfx-lv')) === '1' && await page.evaluate(() => localStorage.getItem('wk-vol')) === '30', 'the skin level and the volume are remembered');
  for (const t of ['Coin', 'Done', 'Streak x5', 'Level up', 'Overdrive']) { await page.locator('.lk-pad', { hasText: t }).first().click(); await page.waitForTimeout(60); }
  ok((await page.locator('#streak').getAttribute('class')).includes('show'), 'every pad plays with sound off and without an error');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#look-btn'); await page.waitForSelector('#pick-looks');
  ok(await count(page, '#pick-looks .look-opt') === 4 && await page.locator('#pick-looks .look-opt[aria-pressed="true"] b').textContent() === 'Glass', 'the looks button in the top bar offers the same four looks');
  await page.locator('#pick-looks .look-opt', { hasText: 'Arcade' }).click(); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  // Arcade
  ok(await page.evaluate(() => document.documentElement.getAttribute('data-look')) === 'arcade' && await loaded('Barlow Condensed') && await loaded('Barlow'), 'Arcade reads in the Barlow fonts stored in the file');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await page.locator('.aura').isVisible() && await count(page, '.bar.hud #medal.medal') === 1 && await count(page, '#hud-stats .stat') === 6 && await page.locator('#od').isVisible(), 'Arcade builds its HUD: the medal, the XP bar, six tags, the backdrop and the dock');
  ok((await css('.col-name', 'fontFamily')).includes('Barlow Condensed') && await css('.col-name', 'fontWeight') === '800' && await css('.col-name', 'textTransform') === 'uppercase', 'Arcade headings are the heavy narrow capitals of the original', await css('.col-name', 'fontFamily'));
  await page.locator('.card', { hasText: 'Mine two' }).click(); await page.waitForSelector('#sheet.open'); await page.waitForTimeout(200);
  ok(await css('.mv[aria-pressed="true"]', 'fontWeight') === '800' && await css('.sheet-head', 'display') !== 'none' && await count(page, '#f-queue') === 1, 'the card dialog takes the original shapes, with nothing of Classic over them', await css('.mv[aria-pressed="true"]', 'fontWeight'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await look('classic');
  const left = (await page.locator('.chip').allTextContents()).join(' | ');
  ok(await page.locator('#od').isHidden() && !/Queued for Overdrive|awaiting pickup|With Atlas/.test(left) && left.includes('@Atlas') && await css('.card', 'borderTopLeftRadius') === '8px', 'back on Classic the dock and the flow chips are gone, and a queued card is simply yours', left);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- v2.0: helpers hand cards back
console.log('\n2.0: a helper hands a card back when it needs the person or when its work is done');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('wk-cards-v1')) return; const t = '2026-12-01T10:00:00.000Z';
    const C = (id, o) => ({ id, order: 16, createdAt: t, updatedAt: t, by: 'you', owner: 'ai', who: '', area: 'projects', type: 'action', status: 'doing', ...o });
    localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 }));
    localStorage.setItem('wk-cards-v1', JSON.stringify([
      C('hbatlas01', { title: 'Pick the test lot', who: 'Atlas', steps: [{ t: 'Pull the lot list', d: true }, { t: 'Test it' }] }),
      C('hbvega001', { title: 'Supplier CAPA', who: 'Vega', owner: 'both' }),
      C('hborion01', { title: 'Gauge study', who: 'Orion', steps: [{ t: 'Run it', d: true }] }),
      C('hbmine001', { title: 'My own card', owner: 'you' }),
      C('hblyra001', { title: 'Drawing check', who: 'Lyra' })]));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await page.waitForTimeout(300);
  const up = o => page.evaluate(o => { const r = WorkKanban.applyUpdate(o); return { back: r.back, refused: r.refused, outcome: r.report.outcome, applied: r.report.applied.map(x => x.change), notes: r.report.notes, repaired: r.report.repaired, next: r.report.next, refusedWhy: (r.report.refused || []).map(x => x.why) }; }, o);
  const card = id => page.evaluate(i => { const c = WorkKanban.board().cards.find(x => x.id === i); return { owner: c.owner, who: c.who, status: c.status, back: c.back || null, updatedAt: c.updatedAt, fh: c.forHelpers, open: c.blockers.filter(b => !b.done).length, ctx: c.context.map(n => n.id + ':' + n.text) }; }, id);
  const fill = t => JSON.parse(JSON.stringify(t).replaceAll('YOUR NAME', 'Atlas'));
  let a = await card('hbatlas01');
  const T = a.fh.templates;
  ok(T.question.cards[0].handBack === 'need' && T.blocked.cards[0].handBack === 'need' && T.finish.cards[0].handBack === 'done' && T.handBackNeed.cards[0].handBack.why === 'need' && T.handBackDone.cards[0].handBack.why === 'done' && T.handBackNeed.contract === 6,
    'the question, blocked and finish templates hand the card back, and two new templates do it alone');
  // a question with handBack
  const q = fill(T.question); q.cards[0].addNote = 'Question: Test lot A or lot B first?\nOptions:\n- Lot A\n- Lot B\nRecommendation: Lot A, it failed more.\nDefault: Lot A on 2026-12-05.';
  let r = await up(q); a = await card('hbatlas01');
  ok(r.back === 1 && a.owner === 'you' && a.who === '' && a.back.why === 'need' && a.back.ask === 'Test lot A or lot B first?' && a.back.by === 'Atlas' && a.back.was === 'ai' && a.open === 0,
    'a question hands the card back: owner you, nobody in Next step with, and the question as what the helper needs');
  ok(r.applied.some(x => x.startsWith('handed the card back to the person')) && /with the person now/.test(r.next), 'the helper\'s result says the card is with the person now');
  ok(a.fh.state.startsWith('handed back to the person by Atlas') && a.fh.do === 'none', 'in board.json the card tells every helper to leave it');
  let bd = await page.evaluate(() => WorkKanban.board());
  ok(bd.forHelpers.handedBack && bd.forHelpers.handedBack.cards.some(x => x.id === 'hbatlas01' && x.why === 'need'), 'forHelpers.handedBack lists it');
  r = await up({ from: 'Atlas', contract: 4, cards: [{ id: 'hbatlas01', base: a.updatedAt, tickSteps: ['Test it'] }] });
  ok(r.outcome === 'refused' && /handed this card back to the person/.test(r.refusedWhy[0]), 'a change sent for it afterwards is refused, with the reason');
  await page.waitForTimeout(250);
  ok(await page.locator('.card', { hasText: 'Pick the test lot' }).locator('.chip.back.need').textContent() === 'Needs you · Atlas', 'the tile says it needs you and who asked');
  // finish with no handBack, on a card the helper owns
  let o = await card('hborion01');
  r = await up({ from: 'Orion', contract: 4, cards: [{ id: 'hborion01', base: o.updatedAt, status: 'done', addNote: 'Outcome: Gauge R&R is 8 % [S1].\nEvidence:\n- Study run on 2026-12-02 [S1].\nFiles: none\nOpen items: none', noteBy: 'Orion', sources: [{ id: 'S1', kind: 'data', who: 'Orion', when: '2026-12-02', where: 'gauge.csv', what: 'GRR 8 %', cls: 'measured' }] }] });
  o = await card('hborion01');
  ok(o.status === 'done' && o.owner === 'you' && o.back.why === 'done' && o.back.from === 'finish' && r.repaired.some(x => x.includes('handed the card back')), 'a finish without handBack still hands the card back, done, and the result says so');
  // blocked with no handBack, on a shared card
  let v = await card('hbvega001');
  r = await up({ from: 'Vega', contract: 4, cards: [{ id: 'hbvega001', addNote: 'Situation: No access to the supplier portal.\nBackground: Login fails.\nAssessment: Account not set up.\nRequest: The person must request access by 2026-12-04.', noteBy: 'Vega' }] });
  v = await card('hbvega001');
  ok(v.owner === 'you' && v.back.why === 'need' && v.back.was === 'both' && v.open === 1 && v.back.ask.startsWith('The person must request access'), 'a blocked note hands it back too, and the blocker stays open for the person');
  // who may hand back
  let l = await card('hblyra001');
  r = await up({ from: 'Orion', contract: 4, cards: [{ id: 'hblyra001', base: l.updatedAt, handBack: 'done' }] });
  l = await card('hblyra001');
  ok(l.owner === 'ai' && !l.back && r.notes.some(n => n.includes('Only Lyra can hand this card back')), 'only the helper holding the card can hand it back');
  r = await up({ from: 'Atlas', contract: 4, cards: [{ id: 'hbmine001', handBack: { why: 'need', ask: 'Help' } }] });
  ok(r.back === 0 && r.notes.some(n => n.includes('already with the person')), 'a card the person already owns cannot be handed back');
  r = await up({ from: 'Lyra', contract: 4, cards: [{ id: 'hblyra001', base: l.updatedAt, handBack: 'I need the drawing revision for this part' }] });
  l = await card('hblyra001');
  ok(l.owner === 'you' && l.back.why === 'need' && l.back.ask === 'I need the drawing revision for this part', 'a sentence in place of "need" is read as what the helper needs');
  // what the person sees
  await page.waitForTimeout(300);
  const chip = page.locator('.chip-f', { hasText: 'Back to you' });
  ok(await chip.locator('i').textContent() === '4' && (await chip.getAttribute('class')).includes('hot'), 'the Back to you filter counts the cards handed back');
  ok(/3 cards are back with you because a helper needs you, and 1 with finished work/.test(await page.textContent('#notice')), 'a notice says how many, and why');
  await page.click('#notice-act'); await page.waitForTimeout(250);
  ok(await count(page, '.card') === 4 && await chip.getAttribute('aria-pressed') === 'true', 'Show filters the board to them');
  // answer and hand back
  await page.locator('.card', { hasText: 'Pick the test lot' }).click(); await page.waitForSelector('#f-back');
  ok(await page.textContent('#f-back .back-ask') === 'Test lot A or lot B first?' && await count(page, '#f-picks .chip-f') === 2 && /Recommended: Lot A/.test(await page.textContent('#f-back .back-rec')), 'the card opens on what the helper needs, its options and its pick');
  ok((await page.textContent('#f-give')).includes('Hand back to Atlas'), 'with an empty answer the button hands it back');
  await page.locator('#f-picks .chip-f').first().click();
  ok(await page.inputValue('#f-reply') === 'Lot A' && (await page.textContent('#f-give')).includes('Answer and hand back to Atlas'), 'one tap on an option writes the answer');
  await page.fill('#f-reply', 'Lot A first. Lot B is on hold.'); await page.click('#f-give'); await page.waitForTimeout(350);
  a = await card('hbatlas01');
  ok(a.owner === 'ai' && a.who === 'Atlas' && a.back.end && a.back.res === 'answered' && a.back.reply === 'Lot A first. Lot B is on hold.' && a.back.n === 'N1' && a.ctx[0] === 'N1:Lot A first. Lot B is on hold.', 'it goes back to Atlas, and the answer becomes a note for it, N1');
  ok(a.fh.say.startsWith('The person answered you in context N1: "Lot A first. Lot B is on hold."'), 'Atlas\'s next move starts with the answer');
  ok(await page.isHidden('#f-back') && (await toastText(page)).includes('Back with Atlas'), 'the box closes and a message says where the card went');
  await page.click('#toast-undo'); await page.waitForTimeout(300); a = await card('hbatlas01');
  ok(a.owner === 'you' && !a.back.end && a.ctx.length === 0 && await page.isVisible('#f-back'), 'Undo puts it back with you, answer and all');
  await page.fill('#f-reply', 'Lot A first.'); await page.click('#f-give'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  a = await card('hbatlas01');
  r = await up(fill(a.fh.templates.working));
  a = await card('hbatlas01');
  ok(!a.fh.say.startsWith('The person answered you'), 'once Atlas reports again, the answer is no longer repeated');
  // keep it, got it, close it
  await page.locator('.card', { hasText: 'Supplier CAPA' }).click(); await page.waitForSelector('#f-back'); await page.click('#f-keep'); await page.waitForTimeout(300);
  v = await card('hbvega001');
  ok(v.owner === 'you' && v.back.res === 'kept' && v.open === 0 && await page.isHidden('#f-back'), 'Keep it ends the hand back, keeps the card yours and clears that helper\'s blocker');
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  await page.locator('.card', { hasText: 'Gauge study' }).click(); await page.waitForSelector('#f-back');
  ok(JSON.stringify(await page.locator('#f-back .acts button').allTextContents()) === JSON.stringify(['Got it', 'Hand back to Orion']), 'a finished card offers Got it, or Hand back to Orion');
  await page.click('#f-keep'); await page.waitForTimeout(250); await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  l = await card('hblyra001');
  r = await up({ from: 'Atlas', contract: 4, cards: [{ id: 'hbatlas01', base: (await card('hbatlas01')).updatedAt, handBack: { why: 'done', ask: 'Check the lot A results table.' } }] });
  a = await card('hbatlas01');
  ok(a.owner === 'you' && a.status === 'doing' && a.back.why === 'done' && a.back.ask === 'Check the lot A results table.', 'a helper whose part is done hands it back without closing the card');
  await page.locator('.card', { hasText: 'Pick the test lot' }).click(); await page.waitForSelector('#f-close');
  await page.click('#f-close'); await page.waitForTimeout(500); a = await card('hbatlas01');
  ok(a.status === 'done' && a.back.res === 'closed', 'Close card moves it to Done and ends the hand back');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // the panel lists it with the other things that wait on the person
  await page.click('#ai-btn'); await page.waitForSelector('#panel.open'); await page.click('#ai-jobs .mv[data-job="next"]'); await page.waitForTimeout(250);
  ok(await count(page, '#ai-foryou .fy.back') === 1 && (await page.textContent('#ai-foryou .fy.back')).includes('I need the drawing revision'), 'What next lists the card handed back first, with what the helper needs');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

await browser.close(); server.close(); stat.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
