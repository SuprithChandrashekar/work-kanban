// Real upgrades. Each tagged release is taken from the repo's history, opened in a fresh browser profile and given
// cards the way a helper would send them. Then the current index.html replaces it at the same address, and every
// field of every card is compared. Each old export is also imported into a new profile.
//   node tests/upgrade.mjs            needs the repo cloned with its tags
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
const NOW = path.join(root, 'index.html');
const exe = process.env.CHROME_PATH || undefined;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let tags = [];
try { tags = execFileSync('git', ['tag', '--list', 'v*', '--sort=version:refname'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) { }
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
// Versions that were pushed and never tagged are taken from their commits, so the upgrade from each is still run.
const UNTAGGED = { 'v2.1.0': 'd55529c', 'v2.2.0': '755a9d1' }, REF = {};
for (const [name, ref] of Object.entries(UNTAGGED)) {
  if (tags.includes(name)) continue;
  try { execFileSync('git', ['cat-file', '-e', ref + ':index.html'], { cwd: root, stdio: 'ignore' }); tags.push(name); REF[name] = ref; } catch (e) { }
}
tags = tags.filter(t => t.slice(1) !== version);
if (!tags.length) { console.log('No tagged releases in this checkout, so there is nothing to upgrade from. Clone the repo with its tags to run this.'); process.exit(0); }

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-upgrade-'));
const pages = new Map(), NEWB = fs.readFileSync(NOW);
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u.endsWith('/connector.local.js')) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(''); return; }
  const b = pages.get(u);
  if (b) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); return; }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: exe, headless: true });
const CARDS = [
  { title: 'Q4 scrap report for line 2', status: 'next', type: 'action', due: '2026-12-10', value: 400, steps: ['Collect the numbers', 'Write the summary'], url: 'https://tickets.example.com/ABC-1' },
  { title: 'Leak test failures on station 4', status: 'doing', type: 'issue', who: 'Atlas', due: '2026-12-04', steps: ['Pull the defect log', 'Pareto by failure mode', 'Confirm the top cause'] },
  { title: 'Close audit finding 7', status: 'done', type: 'admin' },
  { title: 'Choose the trial lot', status: 'next', type: 'decision', owner: 'ai' },
];

// What the person would see of a card, from storage before the upgrade and from the board after it.
const view = (c, url) => ({ title: c.title, status: c.status, area: c.area, type: c.type, due: c.due || '', value: c.value || 0, who: c.who || '', owner: c.owner || 'you',
  steps: (c.steps || []).map(s => (s.d ? '[x] ' : '[ ] ') + s.t), agent: (c.agent || []).map(a => a.by + ': ' + a.text), folder: c.folder || '', files: (c.files || []).map(f => f.name || f), link: url });

async function seed(page) {
  const hooks = await page.evaluate(() => !!(window.WorkKanban && WorkKanban.applyUpdate));
  if (hooks) {
    // 1.3 and later: the board's own page hook, as a helper's file would arrive.
    await page.evaluate(cards => WorkKanban.applyUpdate({ from: 'Atlas', cards }), CARDS); await sleep(300);
    await page.evaluate(() => { const c = WorkKanban.board().cards.find(x => x.title === 'Leak test failures on station 4');
      return WorkKanban.applyUpdate({ from: 'Atlas', cards: [{ id: c.id, base: c.updatedAt, addNote: 'Pareto is done. Seal leaks are 61 % of the defects.', noteBy: 'Atlas', folder: 'C:\\Work\\Leak test', files: ['pareto.png', 'defects.csv'], tickSteps: ['Pull the defect log'] }] }); });
  } else {
    // 1.1 and 1.2 have no page hook: the cards go straight into storage, as the board would have saved them.
    await page.evaluate(cards => { const k = 'wk-cards-v1', cs = JSON.parse(localStorage.getItem(k)), t = new Date().toISOString();
      cards.forEach((c, i) => cs.push({ id: 'cup' + i, area: cs[0].area, owner: 'you', who: '', order: 900 + i, createdAt: t, updatedAt: t, ...c, steps: (c.steps || []).map((x, j) => ({ t: x, d: i === 1 && j === 0 })) }));
      localStorage.setItem(k, JSON.stringify(cs)); }, CARDS);
    await page.reload(); await page.waitForSelector('.card');
  }
  await sleep(500);
  // Older boards ignore steps a helper sends on a new card. The person adds them by hand there, which lands the same in storage.
  const added = await page.evaluate(cards => { const k = 'wk-cards-v1', cs = JSON.parse(localStorage.getItem(k)); let n = 0;
    for (const want of cards) { const c = cs.find(x => x.title === want.title); if (c && want.steps && !(c.steps || []).length) { c.steps = want.steps.map((t, j) => ({ t, d: want.who === 'Atlas' && j === 0 })); n++; } }
    localStorage.setItem(k, JSON.stringify(cs)); return n; }, CARDS);
  if (added) { await page.reload(); await page.waitForSelector('.card'); await sleep(400); }
}

for (const tag of tags) {
  console.log('\n' + tag + ' to ' + version);
  const dir = path.join(work, tag), at = '/' + tag + '/index.html', url = BASE + at;
  fs.mkdirSync(dir, { recursive: true });
  pages.set(at, execFileSync('git', ['show', (REF[tag] || tag) + ':index.html'], { cwd: root, maxBuffer: 64 << 20 }));
  const ctx = await browser.newContext({ acceptDownloads: true });
  const errs = [];
  try {
    let page = await ctx.newPage(); page.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(500);
    await seed(page);
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')));
    await page.click('#set-btn'); await sleep(400);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: /^Export$/ }).first().click()]);
    const backup = path.join(dir, 'backup.json'); await dl.saveAs(backup);
    await page.close();

    pages.set(at, NEWB);
    page = await ctx.newPage(); page.on('pageerror', e => errs.push(version + ': ' + e.message));
    await page.goto(url); await page.waitForSelector('.card'); await sleep(900);
    const after = await page.evaluate(() => WorkKanban.board().cards);
    const A = Object.fromEntries(after.map(c => [c.id, c]));
    const diffs = [];
    for (const c of before) {
      const d = A[c.id]; if (!d) { diffs.push('missing: ' + c.title); continue; }
      const x = view(c, c.url || ''), y = view(d, (d.links[0] || {}).u || '');
      for (const k of Object.keys(x)) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) diffs.push(c.title + ' ' + k + ': ' + JSON.stringify(x[k]) + ' became ' + JSON.stringify(y[k]));
    }
    ok(before.length === after.length && diffs.length === 0, `all ${before.length} cards carry over, every field the same`, diffs.slice(0, 4).join(' | '));
    const mine = after.find(c => c.title === 'Leak test failures on station 4');
    ok(mine && mine.steps.length === 3 && mine.steps[0].d && mine.who === 'Atlas', 'steps, ticks and the helper\'s name are kept');
    if (before.some(c => c.agent && c.agent.length)) ok(mine.agent.length === 1 && mine.files.length === 2 && mine.folder, 'the agent note, the folder and its files are kept');
    ok(after.find(c => c.title === 'Q4 scrap report for line 2').links.length === 1, 'the card\'s one link becomes the first of its links');
    ok(await page.evaluate(() => (JSON.parse(localStorage.getItem('wk-config-v1') || '{}').ai || {}).mode) === 'team', 'the connection becomes the agent team');
    await page.reload(); await page.waitForSelector('.card'); await sleep(500);
    ok((await page.evaluate(() => WorkKanban.board().cards.length)) === before.length, 'a reload shows the same board');
    await page.close();

    // The export, imported into a new profile.
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push('import: ' + e.message));
    await p2.goto(url); await p2.waitForSelector('.card'); await sleep(500);
    await p2.click('#set-btn'); await sleep(400);
    const [fc] = await Promise.all([p2.waitForEvent('filechooser'), p2.locator('button', { hasText: 'Import and merge' }).first().click()]);
    await fc.setFiles(backup); await sleep(800);
    const apply = p2.locator('button', { hasText: /^Apply/ }).first(); if (await apply.count()) { await apply.click(); await sleep(800); }
    const got = await p2.evaluate(() => WorkKanban.board().cards.map(c => c.title));
    const lost = CARDS.map(c => c.title).filter(t => !got.includes(t));
    ok(lost.length === 0, 'its export imports into a new browser profile with every card', lost.join(', '));
    await ctx2.close();
  } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
}
await browser.close(); server.close();
fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
