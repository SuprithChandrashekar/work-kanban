// Data safety checks: the guard on stored data, backups, the storage meter, the archive and the Done lane.
// The "older copy" in these checks is the real v1.5.0 board from the repo's history, run in the same browser profile.
//   node tests/safety.mjs            the older-copy checks need the repo cloned with its tags
// The board is served from a small local server. Headless Chrome can hand a page opened as a file an older copy of
// local storage right after another page closes, which a real browser does not do. Over http it does not happen.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html');   // another build can be named, to try the checks on it
const exe = process.env.CHROME_PATH || undefined;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-safety-'));
// Each path serves whatever file the check puts there, so a check can swap the board for an older one in place.
const pages = new Map([['/index.html', fs.readFileSync(NOW)]]);
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u.endsWith('/connector.local.js')) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(''); return; }
  const b = pages.get(u);
  if (b) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); return; }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const URL0 = BASE + '/index.html';
const NEWB = fs.readFileSync(NOW);
let OLD = null;
try { OLD = execFileSync('git', ['show', 'v1.5.0:index.html'], { cwd: root, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { }
// The real v2.0.0 board. It knows every card field this version has, so what it saves is never "repaired".
let V20 = null;
try { V20 = execFileSync('git', ['show', 'v2.0.0:index.html'], { cwd: root, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { }
// The real 2.1.0 board, once that release is tagged. WK_REF_21 names another commit to take it from. It stamps its
// saves, so its saves look like this version's own, and it drops the tidy record 2.2 added.
let V21 = null;
// 2.1.0 was never tagged, so its commit is the fallback. Both are tried, the tag first.
for (const ref of [process.env.WK_REF_21, 'v2.1.0', 'd55529c'].filter(Boolean)) {
  if (V21) break;
  try { V21 = execFileSync('git', ['show', ref + ':index.html'], { cwd: root, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { }
}

const iso = d => new Date(Date.now() + d * 864e5).toISOString();
const card = (id, o) => ({ id, order: 16, createdAt: iso(-60), updatedAt: iso(-1), by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'inbox', title: 'Card ' + id, ...o });
// A card that holds everything a board from before 2.0 does not know.
const FULL = card('cfull', { title: 'Leak test failures on station 4', status: 'doing', type: 'issue', owner: 'ai', who: 'Atlas',
  links: [{ u: 'https://a.example.com/1' }, { u: 'https://b.example.com/2' }, { u: 'https://c.example.com/3' }], url: 'https://a.example.com/1',
  context: [{ t: iso(-1), text: 'Use the March data.' }], blockers: [{ id: 'B1', by: 'Atlas', t: iso(-1), text: 'No access to the defect log.' }],
  team: [{ by: 'Atlas', t: iso(-1), name: 'Lyra', did: 'pulled the log' }], steps: [{ t: 'Pull the log', d: true, by: 'Atlas', at: iso(-1) }, { t: 'Confirm the cause' }],
  track: { h: iso(-2), k: iso(-2), by: 'Atlas' }, agent: [{ t: iso(-1), by: 'Atlas', text: 'Result: started.', shape: 'update' }] });
const seedScript = cards => `if(!localStorage.getItem('wk-seeded')){localStorage.setItem('wk-seeded','1');localStorage.setItem('wk-config-v1',JSON.stringify({v:2,ownNote:1}));localStorage.setItem('wk-cards-v1',${JSON.stringify(JSON.stringify(cards))});}`;
const boardOf = page => page.evaluate(() => WorkKanban.board().cards);
const full = async page => { const c = (await boardOf(page)).find(x => x.id === 'cfull'); return c ? { links: c.links.length, context: c.context.length, blockers: c.blockers.length, team: c.team.length, by: c.steps.filter(s => s.by).length } : null; };
const snaps = page => page.evaluate(() => new Promise(res => { const r = indexedDB.open('work-kanban-vault'); r.onsuccess = () => { const q = r.result.transaction('snaps').objectStore('snaps').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.map(s => ({ t: s.t, why: s.why, n: s.n, cards: s.cards }))); }; }; r.onerror = () => res([]); }));
// Makes the older board save, the way any change in it would.
const oldSaves = page => page.evaluate(() => { const c = WorkKanban.board().cards.find(x => x.id !== 'cfull'); return WorkKanban.applyUpdate({ from: 'Vega', cards: [{ id: c.id, base: c.updatedAt, due: '2026-12-20' }] }); });

const browser = await chromium.launch({ executablePath: exe, headless: true });

// ---------------------------------------------------------------- the stamp, and data from a newer version
console.log('\nThe stamp and the guard');
try {
  const ctx = await browser.newContext(); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next' })]));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await sleep(700);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-stamp-v1')));
  ok(st && st.v === 2 && /^\d+:/.test(st.sig) && st.sig.startsWith((await page.evaluate(() => localStorage.getItem('wk-cards-v1').length)) + ':'), 'a board with no stamp gets one for the cards as they are', JSON.stringify(st));
  await page.evaluate(() => { const c = WorkKanban.board().cards.find(x => x.id === 'c2'); WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ title: 'A new card from a helper', status: 'next', owner: 'ai' }] }); }); await sleep(500);
  const st2 = await page.evaluate(() => [JSON.parse(localStorage.getItem('wk-stamp-v1')).sig, localStorage.getItem('wk-cards-v1').length]);
  ok(st2[0] !== st.sig && st2[0].startsWith(st2[1] + ':'), 'every save stamps the cards again');
  const p2 = await ctx.newPage(); await p2.goto(URL0); await p2.waitForSelector('.card'); await sleep(900);
  ok(await p2.locator('#notice').isHidden(), 'a second tab of this version raises no alarm', await p2.locator('#notice').textContent());
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
try {
  const ctx = await browser.newContext(); await ctx.addInitScript(seedScript([FULL]) + `if(!sessionStorage.getItem('s')){sessionStorage.setItem('s','1');localStorage.setItem('wk-stamp-v1',JSON.stringify({v:99,sig:'x',at:'2030-01-01T00:00:00.000Z',app:'9.0.0'}));}`);
  const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card'); await sleep(600);
  ok((await page.locator('#notice').textContent()).includes('A newer version of the board saved this data'), 'data stamped by a newer version: the board says so');
  const before = await page.evaluate(() => [localStorage.getItem('wk-cards-v1'), localStorage.getItem('wk-config-v1'), localStorage.getItem('wk-stamp-v1')]);
  await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ title: 'Should never be stored', status: 'next', owner: 'ai' }] })); await sleep(600);
  const after = await page.evaluate(() => [localStorage.getItem('wk-cards-v1'), localStorage.getItem('wk-config-v1'), localStorage.getItem('wk-stamp-v1')]);
  ok(JSON.stringify(before) === JSON.stringify(after), 'and writes nothing: cards, settings and stamp are untouched');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- an older copy of the board saves over newer data
console.log('\nAn older copy of the board saves over the cards');
if (!OLD) console.log('  skipped: this checkout has no v1.5.0 tag to take the older board from');
else {
  // After a reload: the older board saved while this version was closed.
  try {
    const at = '/reload/index.html', url = BASE + at; pages.set(at, NEWB);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1800);
    const was = await full(page); await page.close();
    pages.set(at, OLD);
    page = await ctx.newPage(); await page.goto(url); await page.waitForSelector('.card'); await sleep(500); await oldSaves(page); await sleep(600);
    const stripped = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'cfull'); return [(c.links || []).length, (c.context || []).length, (c.blockers || []).length]; });
    await page.close();
    ok(was.links === 3 && stripped.join() === '0,0,0', 'the older board drops the links, notes and blockers it does not know when it saves', JSON.stringify([was, stripped]));
    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1500);
    const now = await full(page);
    ok(JSON.stringify(now) === JSON.stringify(was), 'opened again, this version puts every dropped part back', JSON.stringify(now));
    ok((await page.locator('#notice').textContent()).includes('An older copy of the board saved over 1 card'), 'and says what happened', await page.locator('#notice').textContent());
    const inStore = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'cfull').links.length);
    ok(inStore === 3, 'the repaired card is saved');
    ok((await snaps(page)).some(s => s.why === 'before repair'), 'the cards as the older board left them are kept as a backup first', (await snaps(page)).map(s => s.why).join(','));
    await page.click('#notice-act'); await page.reload(); await page.waitForSelector('.card'); await sleep(900);
    ok(await page.locator('#notice').isHidden() && (await full(page)).links === 3, 'after that the board is quiet and the card stays whole');
    ok(errs.length === 0, 'no script errors', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  // While open: an older tab saves next to this one.
  try {
    pages.set('/live/index.html', NEWB); pages.set('/live/old.html', OLD);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next' })]));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/live/index.html'); await page.waitForSelector('.card'); await sleep(900);
    const tab = await ctx.newPage(); await tab.goto(BASE + '/live/old.html'); await tab.waitForSelector('.card'); await sleep(500);
    await oldSaves(tab); await sleep(1500);
    const now = await full(page);
    ok(now.links === 3 && now.context === 1 && now.blockers === 1 && now.team === 1 && now.by === 1, 'an older tab saves while this one is open: nothing is lost here', JSON.stringify(now));
    ok((await page.locator('#notice').textContent()).includes('An older copy of the board saved over'), 'the open tab says an older copy saved over the cards');
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'cfull').links.length) === 3, 'and stores the whole card again');
    ok((await boardOf(page)).find(x => x.id === 'c2').due === '2026-12-20', 'the change the older tab made is kept');
    ok(errs.length === 0, 'no script errors', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  // The first run after an upgrade keeps the stored text as it was.
  try {
    const at = '/upgrade/index.html', url = BASE + at; pages.set(at, OLD);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    let page = await ctx.newPage(); await page.goto(url); await page.waitForSelector('.card'); await sleep(500);
    const raw = await page.evaluate(() => localStorage.getItem('wk-cards-v1')); await page.close();
    pages.set(at, NEWB);
    page = await ctx.newPage(); await page.goto(url); await page.waitForSelector('.card'); await sleep(1200);
    const up = (await snaps(page)).find(s => s.why === 'upgrade');
    ok(up && up.cards === raw, 'the first run after an upgrade keeps the cards exactly as the old version stored them');
    await page.reload(); await page.waitForSelector('.card'); await sleep(900);
    ok((await snaps(page)).filter(s => s.why === 'upgrade').length === 1, 'that copy is made once');
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
}

// ---------------------------------------------------------------- backups and restore
console.log('\nBackups in the browser');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next', title: 'Gauge R&R on the torque tool' }), card('c3', { status: 'later', title: 'Retire the old fixture' })]));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await sleep(1200);
  let list = await snaps(page);
  ok(list.filter(s => s.why === 'daily').length === 1 && list.find(s => s.why === 'daily').n === 3, 'a daily copy is made when the board opens');
  await page.reload(); await page.waitForSelector('.card'); await sleep(1000);
  ok((await snaps(page)).filter(s => s.why === 'daily').length === 1, 'one a day, not one each time the board opens');
  // change the board: delete one card, rename another, add a third
  await page.evaluate(() => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)).filter(c => c.id !== 'c3'), t = new Date().toISOString(); a.find(c => c.id === 'c2').title = 'Renamed after the backup'; a.find(c => c.id === 'c2').updatedAt = t; a.push({ id: 'c9', title: 'Added after the backup', status: 'inbox', area: 'projects', type: 'action', owner: 'you', order: 99, createdAt: t, updatedAt: t }); localStorage.setItem(k, JSON.stringify(a)); });
  await page.reload(); await page.waitForSelector('.card'); await sleep(900);
  ok((await boardOf(page)).map(c => c.title).sort().join('|') === 'Added after the backup|Leak test failures on station 4|Renamed after the backup', 'the board has changed since the backup');
  await page.click('#set-btn'); await page.waitForSelector('#set-snaps .snap-row'); await sleep(300);
  ok((await page.locator('#set-snaps .snap-row').first().innerText()).replace(/\s+/g, ' ').includes('3 cards · daily copy'), 'Settings lists the backup with its card count', (await page.locator('#set-snaps').innerText()).replace(/\s+/g, ' '));
  const rb = page.locator('#set-snaps .snap-row button', { hasText: 'Restore' }).first(); await rb.click(); await sleep(150); await rb.click(); await sleep(900);
  ok((await boardOf(page)).map(c => c.title).sort().join('|') === 'Gauge R&R on the torque tool|Leak test failures on station 4|Retire the old fixture', 'Restore, tapped twice, puts the board back as the backup has it');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')).length) === 3, 'and saves it');
  list = await snaps(page);
  ok(list.some(s => s.why === 'before restore' && s.n === 3 && s.cards.includes('Added after the backup')), 'the board as it was just before is kept as a backup too');
  await page.click('#toast-unrestore'); await sleep(900);
  ok((await boardOf(page)).some(c => c.title === 'Added after the backup') && !(await boardOf(page)).some(c => c.id === 'c3'), 'Undo brings the newer board back');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- the storage meter
console.log('\nThe storage meter');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL]));
  const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card'); await sleep(600);
  await page.click('#set-btn'); await page.waitForSelector('#set-space');
  ok((await page.locator('#set-space-t').textContent()).startsWith('Under 1 %') && !(await page.locator('#set-space').getAttribute('class')).includes('warn'), 'Settings shows how much of the browser\'s space the board uses');
  await page.keyboard.press('Escape'); await sleep(300);
  await page.evaluate(() => localStorage.setItem('other-page-data', 'x'.repeat(3900000)));
  await page.reload(); await page.waitForSelector('.card'); await sleep(700);
  ok(/The board has used 7\d % of the space/.test(await page.locator('#notice').textContent()), 'at 70 % a notice says so, whatever page of this browser used the space', await page.locator('#notice').textContent());
  await page.click('#notice-act'); await page.waitForSelector('#set-space');
  ok((await page.locator('#set-space').getAttribute('class')).includes('warn'), 'the notice opens Settings, where the meter is marked');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- a 2.0 board next to this one
console.log('\nA 2.0 board saves the same cards');
// The person's own change, made in a 2.0 board: two of three links removed and the notes for the assistant cleared.
// Makes the 2.0 board save: a helper adds a card, which 2.0 accepts.
const saves20 = page => page.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 5, cards: [{ title: 'Added in 2.0', status: 'next', owner: 'ai' }] }));
const trim20 = page => page.evaluate(() => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)), c = a.find(x => x.id === 'cfull'); c.links = c.links.slice(0, 1); c.context = []; c.updatedAt = new Date().toISOString(); localStorage.setItem(k, JSON.stringify(a)); });
if (!V20) console.log('  skipped: this checkout has no v2.0.0 tag');
else {
  try {
    const at = '/v20/index.html', url = BASE + at; pages.set(at, NEWB);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1800); await page.close();
    pages.set(at, V20);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push('2.0: ' + e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(500);
    const seen = await full(page);
    await trim20(page); await page.reload(); await page.waitForSelector('.card'); await sleep(500); await saves20(page); await sleep(600);
    const wrote = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('wk-cards-v1')), c = a.find(x => x.id === 'cfull'); return [a.every(x => Array.isArray(x.links)) && a.some(x => x.title === 'Added in 2.0'), c.links.length, c.context.length, c.blockers.length, c.team.length, c.steps.filter(s => s.by).length]; });
    await page.close();
    ok(seen.links === 3 && seen.context === 1 && wrote.join() === 'true,1,0,1,1,1', '2.0 reads what this version stored and keeps every field when it saves', JSON.stringify([seen, wrote]));
    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(1500);
    const now = await full(page);
    ok(now.links === 1 && now.context === 0 && now.blockers === 1 && now.team === 1 && now.by === 1, 'a change the person made in 2.0 stays as they made it. Nothing is put back', JSON.stringify(now));
    ok(await page.locator('#notice').isHidden(), 'and there is no notice about an older copy', await page.locator('#notice').textContent());
    ok((await boardOf(page)).some(x => x.title === 'Added in 2.0'), 'the card added in 2.0 is there too');
    const st = await page.evaluate(() => [JSON.parse(localStorage.getItem('wk-stamp-v1')).sig, localStorage.getItem('wk-cards-v1').length]);
    ok(st[0].startsWith(st[1] + ':'), 'the cards are stamped again by this version');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    pages.set('/v20live/index.html', NEWB); pages.set('/v20live/old.html', V20);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([FULL, card('c2', { status: 'next' })]));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/v20live/index.html'); await page.waitForSelector('.card'); await sleep(900);
    const tab = await ctx.newPage(); tab.on('pageerror', e => errs.push('2.0: ' + e.message)); await tab.goto(BASE + '/v20live/old.html'); await tab.waitForSelector('.card'); await sleep(500);
    await trim20(tab); await tab.reload(); await tab.waitForSelector('.card'); await sleep(500); await saves20(tab); await sleep(1500);
    const now = await full(page);
    ok(now.links === 1 && now.context === 0 && now.blockers === 1 && now.by === 1 && (await boardOf(page)).some(x => x.title === 'Added in 2.0'), 'a 2.0 tab left open saves a change: this tab takes it as it is', JSON.stringify(now));
    ok(await page.locator('#notice').isHidden(), 'with no notice and nothing put back', await page.locator('#notice').textContent());
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
}

// ---------------------------------------------------------------- older boards and the tidy record
console.log('\nOlder boards and a tidied card');
// 2.2 keeps the person's own words on a tidied card. No older board knows that record.
const TIDIED = card('ctidy', { title: 'Find the cause of the seal leaks', status: 'doing', owner: 'ai', who: 'Atlas', note: 'Goal: Find the cause.\nDone when:\n- It is named', steps: [{ t: 'Pull the log' }],
  tidy: { st: 'done', by: 'Atlas', at: iso(-1), title: 'leak thing asap', note: 'why do 56 seals leak', steps: [], sent: ['Pull the log'] } });
const tidyOf = async page => { const c = (await boardOf(page)).find(x => x.id === 'ctidy'); return c && c.tidy ? c.tidy.st + ':' + c.tidy.title : 'none'; };
if (!V20) console.log('  skipped: this checkout has no v2.0.0 tag');
else {
  try {
    const at = '/v20tidy/index.html', url = BASE + at; pages.set(at, NEWB);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([TIDIED, card('c2', { status: 'next' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1800);
    ok(await tidyOf(page) === 'done:leak thing asap', 'a tidied card holds the person\'s own words');
    await page.close();
    pages.set(at, V20);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push('2.0: ' + e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(500);
    await saves20(page); await sleep(600);
    const wrote = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('wk-cards-v1')), c = a.find(x => x.id === 'ctidy'); return [a.some(x => x.title === 'Added in 2.0'), 'tidy' in c, c.title]; });
    await page.close();
    ok(wrote[0] && wrote[1] === false && wrote[2] === 'Find the cause of the seal leaks', 'a 2.0 board saves the card with its tidied words and without the record', JSON.stringify(wrote));
    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(1500);
    ok(await tidyOf(page) === 'done:leak thing asap', 'this version puts the record back, so "Put my words back" still works', await tidyOf(page));
    ok(/An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()), 'and says that an older copy saved over one card');
    ok((await boardOf(page)).some(x => x.title === 'Added in 2.0') && (await snaps(page)).some(s => s.why === 'before repair'), 'the card added in 2.0 stays, and the cards as 2.0 left them are kept as a backup');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    pages.set('/v20tidylive/index.html', NEWB); pages.set('/v20tidylive/old.html', V20);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([TIDIED, card('c2', { status: 'next' })]));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/v20tidylive/index.html'); await page.waitForSelector('.card'); await sleep(900);
    const tab = await ctx.newPage(); tab.on('pageerror', e => errs.push('2.0: ' + e.message)); await tab.goto(BASE + '/v20tidylive/old.html'); await tab.waitForSelector('.card'); await sleep(500);
    await saves20(tab); await sleep(1500);
    ok(await tidyOf(page) === 'done:leak thing asap' && /An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()), 'a 2.0 tab left open saves: this tab keeps the record and says so', await tidyOf(page));
    const stored = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'ctidy'); return c.tidy ? c.tidy.st : 'none'; });
    ok(stored === 'done' && errs.length === 0, 'and writes it back to storage, with no script errors', stored + ' ' + errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
}
if (!V21) console.log('  skipped: this checkout has neither a v2.1.0 tag nor commit d55529c, so the 2.1 board was not run');
else {
  try {
    const at = '/v21/index.html', url = BASE + at; pages.set(at, NEWB);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([TIDIED, card('c2', { status: 'next' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1800);
    await page.close();
    pages.set(at, V21);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push('2.1: ' + e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(700);
    ok(await page.locator('#notice').isHidden() && await page.locator('.card').count() >= 2, 'the 2.1 board opens data this version saved, with no notice: going back is a file swap');
    await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 4, cards: [{ title: 'Added in 2.1', status: 'next', owner: 'ai' }] })); await sleep(900);
    const wrote = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('wk-cards-v1')), c = a.find(x => x.id === 'ctidy'), st = JSON.parse(localStorage.getItem('wk-stamp-v1')); return [a.some(x => x.title === 'Added in 2.1'), 'tidy' in c, c.title, st.app, st.sig.startsWith(localStorage.getItem('wk-cards-v1').length + ':')]; });
    await page.close();
    ok(wrote[0] && wrote[1] === false && wrote[2] === 'Find the cause of the seal leaks' && wrote[3] === '2.1.0' && wrote[4], 'it saves and stamps the cards, without the tidy record', JSON.stringify(wrote));
    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(1500);
    ok(await tidyOf(page) === 'done:leak thing asap' && /An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()), 'back in this version the record is put back, and a notice says so', await tidyOf(page));
    const sn = await snaps(page);
    ok((await boardOf(page)).some(x => x.title === 'Added in 2.1') && sn.some(s => s.why === 'before repair') && sn.some(s => s.why === 'upgrade'), 'the card added in 2.1 stays, and the cards as 2.1 left them are kept as backups');
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-stamp-v1')));
    ok(st.app === (await page.evaluate(() => WorkKanban.contract().board)) && st.v === 2, 'this version stamps the cards again, at data version 2', JSON.stringify(st));
    await page.reload(); await page.waitForSelector('.card'); await sleep(1200);
    ok(await page.locator('#notice').isHidden() && await tidyOf(page) === 'done:leak thing asap', 'the next open is quiet');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    pages.set('/v21live/index.html', NEWB); pages.set('/v21live/old.html', V21);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([TIDIED, card('c2', { status: 'next' })]));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/v21live/index.html'); await page.waitForSelector('.card'); await sleep(1800);
    const tab = await ctx.newPage(); tab.on('pageerror', e => errs.push('2.1: ' + e.message)); await tab.goto(BASE + '/v21live/old.html'); await tab.waitForSelector('.card'); await sleep(600);
    await tab.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 4, cards: [{ title: 'Added in 2.1', status: 'next', owner: 'ai' }] })); await sleep(1500);
    ok(await tidyOf(page) === 'done:leak thing asap' && /An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()) && (await boardOf(page)).some(x => x.title === 'Added in 2.1'), 'a 2.1 tab left open saves: this tab keeps the record and the new card, and says so', await tidyOf(page));
    const stored = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'ctidy'); return c.tidy ? c.tidy.st : 'none'; });
    ok(stored === 'done', 'and writes the record back to storage', stored);
    // a change made in this version is never mistaken for one from 2.1
    await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 6, cards: [{ title: 'Added in 2.2', status: 'next', owner: 'ai' }] })); await sleep(900);
    ok((await page.evaluate(() => JSON.parse(localStorage.getItem('wk-guard-log') || '[]').length)) === 1, 'its own saves after that are not counted as repairs');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    // A normal upgrade from 2.1: the person never tidied anything, so there is nothing to put back and no notice.
    pages.set('/v21up/index.html', V21);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([card('c1', { status: 'next' }), card('c2', { status: 'doing', owner: 'ai', who: 'Atlas' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push('2.1: ' + e.message));
    await page.goto(BASE + '/v21up/index.html'); await page.waitForSelector('.card'); await sleep(1800); await page.close();
    pages.set('/v21up/index.html', NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(BASE + '/v21up/index.html'); await page.waitForSelector('.card'); await sleep(1500);
    const sn = await snaps(page);
    ok(await page.locator('#notice').isHidden() && sn.filter(s => s.why === 'upgrade').length >= 1 && !sn.some(s => s.why === 'before repair'), 'an ordinary upgrade from 2.1 is quiet, with a backup named "before the upgrade"');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
}

// ---------------------------------------------------------------- the real 2.2 board
// 2.2 knows nothing of the crew: it drops the crew record and what a step holds beyond its text and tick.
console.log('\nThe 2.2 board and the crew record');
let V22 = null;
for (const ref of [process.env.WK_REF_22, 'v2.2.0', '755a9d1'].filter(Boolean)) {
  if (V22) break;
  try { V22 = execFileSync('git', ['show', ref + ':index.html'], { cwd: root, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { }
}
const CREWED = card('ccrew', { status: 'doing', owner: 'ai', who: 'Atlas', title: 'Prepare the audit pack', note: 'Goal: Prepare the audit pack.\nDone when:\n- The pack is sent', tidy: null,
  steps: [{ t: 'Pull the open findings', d: true, by: 'Atlas', at: '2026-12-01T10:00:00.000Z', ck: [{ by: 'Vega', ok: true, why: 'The export has the same 12 findings.' }] }, { t: 'Check each owner', w: 'Vega' }, { t: 'Chart findings by area', x: 1, w: 'Atlas' }, { t: 'Approve the pack', w: 'you' }],
  crew: { n: 3, by: ['Atlas', 'Vega', 'Orion'], k: 3, at: '2026-12-01T09:00:00.000Z', talk: [{ by: 'Vega', t: '2026-12-01T09:30:00.000Z', text: 'I have the owner list open.' }] } });
const crewOf = page => page.evaluate(() => { const c = WorkKanban.board().cards.find(x => x.id === 'ccrew'); return [c.crew ? c.crew.n + '/' + (c.crew.talk || []).length : 'none', c.steps.map(s => s.w || '-').join(','), c.steps[0].ck ? c.steps[0].ck.length : 0, c.steps[2].x || 0].join(' '); });
const WHOLE = '3/1 -,Vega,Atlas,you 1 1';
if (!V22) console.log('  skipped: this checkout has neither a v2.2.0 tag nor commit 755a9d1, so the 2.2 board was not run');
else {
  try {
    const at = '/v22/index.html', url = BASE + at; pages.set(at, NEWB);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([CREWED, card('c2', { status: 'next' })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(1800);
    ok(await crewOf(page) === WHOLE, 'this version holds the crew record, who each step is for, a check and a vote count', await crewOf(page));
    await page.close();
    pages.set(at, V22);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push('2.2: ' + e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(700);
    ok(await page.locator('#notice').isHidden() && await page.locator('.card').count() >= 2, 'the 2.2 board opens data this version saved, with no notice: going back is a file swap');
    await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 5, cards: [{ title: 'Added in 2.2', status: 'next', owner: 'ai' }] })); await sleep(900);
    const wrote = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('wk-cards-v1')), c = a.find(x => x.id === 'ccrew'), st = JSON.parse(localStorage.getItem('wk-stamp-v1')); return [a.some(x => x.title === 'Added in 2.2'), 'crew' in c, c.steps.some(s => s.w || s.ck || s.x), 'tidy' in c, st.app]; });
    await page.close();
    ok(wrote[0] && wrote[1] === false && wrote[2] === false && wrote[3] === true && wrote[4] === '2.2.0', 'it saves and stamps the cards, without the crew record and the step extras', JSON.stringify(wrote));
    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(url); await page.waitForSelector('.card'); await sleep(1500);
    ok(await crewOf(page) === WHOLE && /An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()), 'back in this version all of it is put back, and a notice says so', await crewOf(page));
    const sn = await snaps(page);
    ok((await boardOf(page)).some(x => x.title === 'Added in 2.2') && sn.some(s => s.why === 'before repair'), 'the card added in 2.2 stays, and the cards as 2.2 left them are kept as a backup');
    await page.reload(); await page.waitForSelector('.card'); await sleep(1200);
    ok(await page.locator('#notice').isHidden() && await crewOf(page) === WHOLE, 'the next open is quiet');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    pages.set('/v22live/index.html', NEWB); pages.set('/v22live/old.html', V22);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([CREWED, card('c2', { status: 'next' })]));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/v22live/index.html'); await page.waitForSelector('.card'); await sleep(1800);
    const tab = await ctx.newPage(); tab.on('pageerror', e => errs.push('2.2: ' + e.message)); await tab.goto(BASE + '/v22live/old.html'); await tab.waitForSelector('.card'); await sleep(600);
    await tab.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 5, cards: [{ title: 'Added in 2.2', status: 'next', owner: 'ai' }] })); await sleep(1500);
    ok(await crewOf(page) === WHOLE && /An older copy of the board saved over 1 card/.test(await page.locator('#notice').textContent()) && (await boardOf(page)).some(x => x.title === 'Added in 2.2'), 'a 2.2 tab left open saves: this tab keeps the crew record and the new card, and says so', await crewOf(page));
    const stored = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wk-cards-v1')).find(x => x.id === 'ccrew'); return (c.crew ? c.crew.n : 0) + ' ' + c.steps.filter(s => s.w).length; });
    ok(stored === '3 3', 'and writes it back to storage', stored);
    await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Vega', contract: 6, cards: [{ title: 'Added in 2.3', status: 'next', owner: 'ai' }] })); await sleep(900);
    ok((await page.evaluate(() => JSON.parse(localStorage.getItem('wk-guard-log') || '[]').length)) === 1, 'its own saves after that are not counted as repairs');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  try {
    // A normal upgrade from 2.2: no crew record existed, so there is nothing to put back and no notice.
    pages.set('/v22up/index.html', V22);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript([card('c1', { status: 'next' }), card('c2', { status: 'doing', owner: 'ai', who: 'Atlas', steps: [{ t: 'Pull the log', d: true, by: 'Atlas' }, { t: 'Chart it' }] })]));
    let page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push('2.2: ' + e.message));
    await page.goto(BASE + '/v22up/index.html'); await page.waitForSelector('.card'); await sleep(1800); await page.close();
    pages.set('/v22up/index.html', NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); await page.goto(BASE + '/v22up/index.html'); await page.waitForSelector('.card'); await sleep(1500);
    const sn = await snaps(page);
    ok(await page.locator('#notice').isHidden() && sn.filter(s => s.why === 'upgrade').length >= 1 && !sn.some(s => s.why === 'before repair'), 'an ordinary upgrade from 2.2 is quiet, with a backup named "before the upgrade"');
    ok((await boardOf(page)).length === 2 && (await page.evaluate(() => WorkKanban.board().cards.every(c => 'crew' in c))), 'every card comes through, and now carries the crew key');
    ok(errs.length === 0, 'no script errors in either version', errs.join(' ; '));
    await ctx.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
}

// ---------------------------------------------------------------- the archive
console.log('\nThe archive');
try {
  const old = (id, d, o) => card(id, { status: 'done', doneAt: iso(-d), xp: 20, value: 100, owner: 'ai', who: 'Atlas', track: { h: iso(-d - 2), k: iso(-d - 1), f: iso(-d), by: 'Atlas' }, steps: [{ t: 'Step', d: true, by: 'Atlas', at: iso(-d) }], files: [{ name: 'report.md', at: iso(-d) }], ...o });
  const cards = [old('ca', 45, { title: 'Close audit finding 7', note: 'Finding from the October audit.', agent: [{ t: iso(-45), by: 'Atlas', text: 'Outcome: closed.', shape: 'finish' }] }), old('cb', 60, { title: 'Supplier scorecard for Q3' }), old('cc', 90, { title: 'Calibrate the torque tool' }),
    old('cd', 5, { title: 'Recent done card' }), old('ce', 50, { title: 'Done, but a helper handed it back', owner: 'you', who: '', back: { why: 'done', ask: 'Check the report.', by: 'Atlas', at: iso(-50), was: 'ai', from: 'finish' } }),
    card('cf', { status: 'next', title: 'Open card' })];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true }); await ctx.addInitScript(seedScript(cards));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await sleep(2600);
  const tiles = () => page.evaluate(() => ({ done: document.querySelector('#stats') ? document.querySelector('#stats').innerText.replace(/\s+/g, ' ') : '', xp: (document.querySelector('.xp-num, #xp-num, .lvl-xp') || {}).textContent || '' }));
  const before = await tiles();
  const n = await page.evaluate(() => new Promise(res => setTimeout(() => res(WorkKanban.board().cards.length), 5200)));
  ok(n === 3, 'Done cards older than 30 days leave the board. A recent one and one handed back stay', String(n));
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')).length) === 3 && !(await page.evaluate(() => localStorage.getItem('wk-cards-v1'))).includes('Supplier scorecard'), 'they leave local storage');
  ok(!(await page.evaluate(() => JSON.stringify(WorkKanban.board()))).includes('Supplier scorecard'), 'and board.json, so helpers no longer read them');
  const after = await tiles();
  ok(before.done === after.done && /Done 5/i.test(after.done), 'the header counts them as before: Done, XP, hours back and handled for you', before.done + ' -> ' + after.done);
  ok((await page.locator('.toast').first().textContent()).includes('Moved 3 Done cards older than 30 days to the archive'), 'the first time, a message says where they went');
  ok((await page.locator('#done-arch').textContent()).includes('3 in the archive'), 'a row under the Done lane leads to them');
  await page.click('#done-arch'); await page.waitForSelector('#arch-list .arch-row');
  ok(await page.locator('#arch-list .arch-row').count() === 3 && (await page.locator('#arch-list .arch-row').first().innerText()).includes('Close audit finding 7'), 'the archive lists them, newest first');
  await page.fill('#arch-q', 'torque'); await sleep(200);
  ok(await page.locator('#arch-list .arch-row').count() === 1 && (await page.locator('#arch-count').textContent()).startsWith('1 card match'), 'search narrows the list');
  await page.fill('#arch-q', ''); await sleep(200);
  await page.locator('#arch-list .arch-open').first().click(); await page.waitForSelector('#arch-card .arch-f');
  const view = await page.locator('#arch-card').innerText();
  ok(view.includes('Finding from the October audit.') && view.includes('Outcome: closed.') && view.includes('Done: Step (Atlas)') && view.includes('report.md'), 'a card opens for reading: description, steps, agent notes and files', view.replace(/\s+/g, ' '));
  await page.locator('#arch-list .arch-row button', { hasText: 'Restore' }).first().click(); await sleep(700);
  ok((await boardOf(page)).some(c => c.id === 'ca' && c.status === 'done' && c.agent.length === 1 && c.steps[0].by === 'Atlas'), 'Restore puts the whole card back in the Done lane');
  ok(await page.locator('#arch-list .arch-row').count() === 2, 'and takes it out of the archive');
  const late = await page.evaluate(() => { const r = WorkKanban.applyUpdate({ from: 'Atlas', contract: 5, cards: [{ id: 'cb', addNote: 'Outcome: one more check.\nEvidence: none.' }] }); return { text: JSON.stringify(r), n: WorkKanban.board().cards.length }; });
  ok(late.text.includes('This card is finished and in the archive') && late.text.includes('Supplier scorecard for Q3') && late.n === 4, 'a helper that writes to an archived card is told so by name, and nothing changes', late.text.slice(0, 300));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.reload(); await page.waitForSelector('.card');
  const n2 = await page.evaluate(() => new Promise(res => setTimeout(() => res(WorkKanban.board().cards.length), 5200)));
  ok(n2 === 4 && (await tiles()).done === before.done, 'a restored card stays on the board, and the counts hold', String(n2));
  await page.click('#set-btn'); await page.waitForSelector('#set-vault');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: /^Export$/ }).first().click()]);
  const out = path.join(work, 'export.json'); await dl.saveAs(out);
  const exp = JSON.parse(fs.readFileSync(out, 'utf8'));
  ok(exp.cards.length === 6 && exp.cards.some(c => c.title === 'Calibrate the torque tool' && c.files.length === 1), 'an export holds every card, the archived ones in full');
  if (V20) {
    // The way back to 2.0: its Import and merge reads this export.
    pages.set('/back20/index.html', V20);
    const c20 = await browser.newContext(), p20 = await c20.newPage(), e20 = []; p20.on('pageerror', e => e20.push(e.message));
    await p20.goto(BASE + '/back20/index.html'); await p20.waitForSelector('.card'); await sleep(500);
    await p20.click('#set-btn'); await sleep(400);
    const [fc] = await Promise.all([p20.waitForEvent('filechooser'), p20.locator('button', { hasText: 'Import and merge' }).first().click()]);
    await fc.setFiles(out); await sleep(800);
    const apply = p20.locator('button', { hasText: /^Apply/ }).first(); if (await apply.count()) { await apply.click(); await sleep(800); }
    const back = await p20.evaluate(() => WorkKanban.board().cards), torque = back.find(c => c.title === 'Calibrate the torque tool');
    const want = ['Close audit finding 7', 'Supplier scorecard for Q3', 'Calibrate the torque tool', 'Recent done card', 'Done, but a helper handed it back', 'Open card'];
    ok(want.every(t => back.some(c => c.title === t)) && torque && torque.status === 'done' && torque.files.length === 1 && e20.length === 0, 'a 2.0 board imports that export with every card, so there is a way back', want.filter(t => !back.some(c => c.title === t)).join(', ') + ' ' + e20.join(' ; '));
    await c20.close();
  }
  await page.selectOption('#set-keep', '0'); await sleep(300);
  await page.evaluate(() => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)); a.find(c => c.id === 'cd').doneAt = new Date(Date.now() - 80 * 864e5).toISOString(); localStorage.setItem(k, JSON.stringify(a)); });
  await page.reload(); await page.waitForSelector('.card');
  const n3 = await page.evaluate(() => new Promise(res => setTimeout(() => res(WorkKanban.board().cards.length), 5200)));
  ok(n3 === 4, 'with "Keep every card on the board" nothing more is archived', String(n3));
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- the Done lane
console.log('\nA long Done lane');
try {
  const cards = Array.from({ length: 45 }, (_, i) => card('cd' + i, { status: 'done', doneAt: new Date(Date.now() - i * 3600e3).toISOString(), title: 'Done card ' + i })).concat([card('co', { status: 'next', title: 'Open card' })]);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript(seedScript(cards));
  const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card'); await sleep(500);
  const lane = page.locator('.col[data-col="done"]');
  ok(await lane.locator('.card').count() === 30 && (await lane.locator('.col-count').textContent()) === '45', 'the Done lane draws its 30 newest cards and still counts all 45');
  ok((await page.locator('#done-more').innerText()).replace(/\s+/g, ' ').includes('Show 15 more'), 'a button under the lane offers the rest');
  await page.click('#done-more'); await sleep(300);
  ok(await lane.locator('.card').count() === 45 && await page.locator('#done-more').count() === 0, 'one tap shows them all');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- a daily copy in the linked folder
console.log('\nA daily copy in the linked folder');
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  // Headless Chrome cannot use a folder a person picks. A folder private to the browser stands in for it, as in e2e.mjs.
  await ctx.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true });
    const opfs = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('linked', { create: true })).then(d => { window.__dir = d; });
    const put = IDBObjectStore.prototype.put, res = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result');
    IDBObjectStore.prototype.put = function (v, k) { return k === undefined ? put.call(this, v) : put.call(this, v && v.kind === 'directory' ? 'test-folder' : v, k); };
    Object.defineProperty(IDBRequest.prototype, 'result', { get() { const v = res.get.call(this); return v === 'test-folder' ? window.__dir : v; } });
    const idbOpen = IDBFactory.prototype.open, onok = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess');
    IDBFactory.prototype.open = function (...a) {
      const r = idbOpen.apply(this, a);
      if (a[0] === 'work-kanban') Object.defineProperty(r, 'onsuccess', { configurable: true, get() { return onok.get.call(r); }, set(fn) { onok.set.call(r, ev => opfs.then(() => fn.call(r, ev))); } });
      return r;
    };
  });
  const old = (id, d, title) => card(id, { status: 'done', doneAt: iso(-d), title, xp: 20 });
  await ctx.addInitScript(seedScript([old('ca', 45, 'Close audit finding 7'), old('cb', 70, 'Supplier scorecard for Q3'), card('cc', { status: 'next', title: 'Open card' })]));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card');
  await page.waitForFunction(() => !!localStorage.getItem('wk-ledger-v1'), null, { timeout: 20000 }); await sleep(300);
  const inDir = (fn, ...a) => page.evaluate(async ([fn, a]) => {
    let d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('linked', { create: true })).getDirectoryHandle('backups', { create: true });
    if (fn === 'write') { const w = await (await d.getFileHandle(a[0], { create: true })).createWritable(); await w.write('{}'); await w.close(); return true; }
    if (fn === 'read') return (await (await d.getFileHandle(a[0])).getFile()).text();
    const o = []; for await (const [n, h] of d.entries()) if (h.kind === 'file') o.push(n); return o.sort();
  }, [fn, a]);
  for (let i = 1; i <= 9; i++) await inDir('write', 'board-2026-01-0' + i + '.json');
  await inDir('write', 'notes.txt');
  await page.click('#set-btn'); await page.click('#set-link'); await sleep(1500);
  await page.evaluate(() => WorkKanban.sync.now()); await sleep(900);
  const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const names = await inDir('list');
  ok(names.includes('board-' + today + '.json'), 'with a folder linked, today\'s copy goes to backups/', names.join(','));
  ok(names.filter(n => n.startsWith('board-')).length === 7 && !names.includes('board-2026-01-01.json') && names.includes('notes.txt'), 'the newest seven are kept, and other files there are left alone', names.join(','));
  const f = JSON.parse(await inDir('read', 'board-' + today + '.json'));
  ok(f.kind === 'export' && f.cards.length === 3 && f.cards.some(c => c.title === 'Supplier scorecard for Q3'), 'the copy is a full export: the cards on the board and the archived ones');
  await page.evaluate(() => WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ title: 'Added later today', status: 'next', owner: 'ai' }] })); await sleep(2200);
  await page.evaluate(() => WorkKanban.sync.now()); await sleep(600);
  ok(JSON.parse(await inDir('read', 'board-' + today + '.json')).cards.length === 3, 'one copy a day: later changes that day do not rewrite it');
  ok((await page.locator('#set-fb').textContent()).includes('Newest: board-' + today + '.json'), 'Settings names the newest copy');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

await browser.close(); server.close();
fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
