// Net hours back: the sum, its band and its meter.
//   node tests/hours.mjs
// The board says how many hours the helpers gave back. These checks work each figure out by hand and hold the board
// to it: the helpers' share of a card, the time the person spent looking after the work, the band around the sum,
// what a rating does to it, and that a card nobody can vouch for counts as nothing.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html');
const exe = process.env.CHROME_PATH || undefined;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x !== undefined ? ' :: ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const near = (a, b) => Math.abs(a - b) < 0.011;
const html = fs.readFileSync(NOW);
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u.endsWith('/connector.local.js')) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(''); return; }
  if (u.endsWith('/index.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html); return; }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: exe, headless: true });

const iso = d => new Date(Date.now() + d * 864e5).toISOString();
const card = (id, o) => ({ id, order: 16, createdAt: iso(-9), updatedAt: iso(-1), by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'done', doneAt: iso(-2), title: 'Card ' + id, note: '', steps: [], ...o });
const st = (n, by) => Array.from({ length: n }, (_, i) => ({ t: 'Step ' + (i + 1), d: true, at: iso(-2), ...(by && i < by[1] ? { by: by[0] } : {}) }));
const HOURS = { action: 2, decision: 1, issue: 3, follow: 0.5, admin: 0.5, idea: 0.5 };
// c1: Atlas closed 3 of 4 steps. c2: no steps, Vega finished it and left a note. c3: the person's own work.
// c4: a helper held it and left nothing behind. Only c1 and c2 may count.
const BASE_CARDS = () => [
  card('c1', { owner: 'ai', who: 'Atlas', title: 'Chart the leaks', steps: st(4, ['Atlas', 3]) }),
  card('c2', { owner: 'you', who: '', title: 'Write the summary', back: { why: 'done', ask: 'Check it.', by: 'Vega', at: iso(-2), was: 'ai', end: iso(-2), res: 'kept' }, agent: [{ t: iso(-2), by: 'Vega', text: 'Outcome: The summary is written.' }] }),
  card('c3', { type: 'issue', title: 'My own fix', steps: st(2) }),
  card('c4', { type: 'decision', owner: 'ai', who: 'Atlas', title: 'Pick a supplier' })
];
async function open(cards, cfg, store) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  await ctx.addInitScript(([c, g, s]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1, ...g })); localStorage.setItem('wk-cards-v1', c); for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); },
    [JSON.stringify(cards), { hours: HOURS, ...(cfg || {}) }, store || {}]);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/index.html'); await page.waitForSelector('.card'); await sleep(350);
  return { ctx, page, errs };
}
const hours = page => page.evaluate(() => WorkKanban.hours());
const section = async (name, fn) => { console.log('\n' + name); try { await fn(); } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); } };
const openCard = async (page, id) => { await page.evaluate(id => document.querySelector('.card[data-id="' + id + '"]').click(), id); await page.waitForSelector('#f-title'); await sleep(450); };
const closeCard = async page => { await page.keyboard.press('Escape'); await sleep(450); };
// Long ago, so the meter never claims to have watched these cards.
const NO_METER = { 'wk-time-v1': { since: iso(1), card: {}, panel: {}, ask: {}, skip: {} } };

await section('The sum, worked by hand', async () => {
  const { ctx, page, errs } = await open(BASE_CARDS(), {}, NO_METER);
  const r = await hours(page);
  // c1: 2 h x 3/4 = 1.5. c2: 2 h x 1 = 2. Looking after: 6 min each = 0.2. Net 3.3.
  ok(r.cards === 2 && r.rows.map(x => x.id).sort().join() === 'c1,c2', 'two cards count: the one with helper steps and the one a helper finished with a note', r.rows.map(x => x.id));
  const c1 = r.rows.find(x => x.id === 'c1'), c2 = r.rows.find(x => x.id === 'c2');
  ok(c1.share === 0.75 && near(c1.gross, 1.5) && c1.tier === 'C', 'a card where the helper closed 3 of 4 steps counts for three quarters of its hours', c1);
  ok(c2.share === 1 && near(c2.gross, 2), 'a card with no steps counts in full when a helper finished it and left a note', c2);
  ok(!r.rows.some(x => x.id === 'c3'), 'the person\'s own work counts as nothing');
  ok(!r.rows.some(x => x.id === 'c4'), 'a helper card with no step, file or note counts as nothing: in doubt the board claims less');
  ok(near(r.gross, 3.5) && near(r.overCards, 0.2) && near(r.net, 3.3) && r.measured === 0 && r.ovEst === 6, 'gross 3.5 h, looking after 2 x 6 min, net 3.3 h', [r.gross, r.overCards, r.net]);
  // Band: sqrt((.5*1.5)^2 + (.5*2)^2 + (.35*3.5)^2) = 1.7502. Times 1.28 = 2.24.
  ok(near(r.sd, 1.75) && near(r.low, 1.06) && near(r.high, 5.54), 'the band is 1.06 h to 5.54 h', [r.sd, r.low, r.high]);
  ok(r.grade === 'rough' && r.rated === 0 && r.ratio === 1, 'with no card rated the figure is graded rough');
  ok(r.byHelper.find(x => x.name === 'Vega').hours === 2 && r.byHelper.find(x => x.name === 'Atlas').hours === 1.5, 'each helper is credited with its part', r.byHelper);
  ok(/3\.3\s*h/.test((await page.locator('#save-btn').innerText()).replace(/\s+/g, ' ')) && /hours back/i.test(await page.locator('#save-btn').innerText()) && /net/i.test(await page.locator('#save-btn').innerText()), 'the tile shows the net figure', await page.locator('#save-btn').innerText());
  await page.click('#save-btn'); await page.waitForSelector('#sv-time'); await sleep(250);
  const txt = (await page.locator('#sv-time').innerText()).replace(/\s+/g, ' ');
  ok(/3\.3\s*h net/.test(txt) && /between 1\.1\s*h and 5\.5\s*h/.test(txt) && /Rough/.test(txt), 'the panel gives the figure, its band and its grade', txt.slice(0, 260));
  ok(/0 of 2 cards measured/.test(txt) && /6 min a card/.test(txt), 'and says how much of the looking-after time is measured');
  const dl = page.waitForEvent('download'); await page.click('#sv-csv'); const f = await (await dl).path(); const csv = fs.readFileSync(f, 'utf8');
  ok(/Chart the leaks/.test(csv) && /Write the summary/.test(csv) && !/My own fix/.test(csv) && csv.split('\n').filter(Boolean).length >= 3 && /0\.75/.test(csv), 'the CSV lists each counted card with its share, so the sum can be checked', csv.slice(0, 200));
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('A rating replaces the guess and corrects the rest', async () => {
  const { ctx, page, errs } = await open(BASE_CARDS(), {}, NO_METER);
  await openCard(page, 'c1');
  ok(await page.locator('#hr-sec').isVisible() && await page.locator('#hr-sec .hr-chips button').count() === 6, 'a finished helper card asks how long it would have taken by hand, with six choices');
  await page.locator('#hr-sec .hr-chips button[data-h="4"]').click(); await sleep(300); await closeCard(page);
  let r = await hours(page);
  // R = (4 + 2*2) / (2 + 2*2) = 1.333. c1: 4 x .75 = 3. c2: 2 x 1.333 = 2.667. Net 5.667 - 0.2 = 5.47.
  const c1 = r.rows.find(x => x.id === 'c1'), c2 = r.rows.find(x => x.id === 'c2');
  ok(c1.tier === 'A' && near(c1.gross, 3), 'the rated card uses the person\'s own figure: 4 h x 3/4 = 3 h', c1);
  ok(near(r.ratio, 1.33) && near(c2.gross, 2.67), 'the unrated card moves part of the way: one rating of twice the type figure lifts the others by a third, not by double', [r.ratio, c2.gross]);
  ok(near(r.net, 5.47) && near(r.low, 3.45) && near(r.high, 7.48) && r.rated === 1, 'net 5.47 h, band 3.45 h to 7.48 h', [r.net, r.low, r.high]);
  await openCard(page, 'c1'); await page.locator('#hr-sec .hr-chips button[data-h="4"]').click(); await sleep(300); await closeCard(page);
  r = await hours(page);
  ok(near(r.net, 3.3) && r.rated === 0, 'pressing the same choice again takes the rating back', r.net);
  await openCard(page, 'c3');
  ok(await page.locator('#hr-sec').isHidden(), 'the person\'s own card is not asked about');
  await closeCard(page);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Time spent looking after the work comes off', async () => {
  const { ctx, page, errs } = await open(BASE_CARDS(), {}, { 'wk-time-v1': { since: iso(-10), card: { c1: 1800 }, panel: { review: 600, ai: 300 }, ask: {}, skip: {} } });
  const r = await hours(page);
  // c1 measured at 30 min, c2 measured at 0. Panels 15 min. Net 3.5 - 0.5 - 0.25 = 2.75.
  ok(r.measured === 2 && near(r.overCards, 0.5) && near(r.panel, 0.25) && near(r.net, 2.75), 'measured: 30 min on the card and 15 min in Review and the assistant. Net 2.75 h', [r.overCards, r.panel, r.net]);
  ok(near(r.rows.find(x => x.id === 'c1').net, 1), 'the card itself nets 1.5 h - 0.5 h = 1 h');
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('The meter runs while a helper card is open and the person is there', async () => {
  const live = card('w1', { owner: 'ai', who: 'Atlas', status: 'doing', doneAt: '', title: 'Live card', steps: [{ t: 'Pull the log', d: true, by: 'Atlas', at: iso(0) }, { t: 'Chart it' }] });
  const { ctx, page, errs } = await open([live, card('m1', { status: 'next', doneAt: '', title: 'Mine' })]);
  await openCard(page, 'w1'); await page.mouse.move(300, 300); await sleep(3000); await page.mouse.move(320, 320); await sleep(3200); await closeCard(page);
  let tm = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-time-v1') || '{}'));
  ok(tm.since && tm.card && tm.card.w1 >= 5 && tm.card.w1 <= 10, 'six seconds on a helper card are counted', tm.card);
  await openCard(page, 'm1'); await page.mouse.move(300, 300); await sleep(5600); await closeCard(page);
  tm = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-time-v1') || '{}'));
  ok(!tm.card.m1, 'time on the person\'s own card is not');
  const b = await page.evaluate(() => JSON.stringify(WorkKanban.board()));
  ok(!/wk-time|"since"/.test(b) && !b.includes('"card":{"w1"'), 'the meter stays on this computer: board.json carries none of it');
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Hours on the card, card size, and the grade', async () => {
  let { ctx, page, errs } = await open([card('b1', { owner: 'ai', who: 'Atlas', value: 3, steps: st(4, ['Atlas', 3]) })], { unit: 'h' }, NO_METER);
  let r = await hours(page);
  ok(r.rows[0].tier === 'B' && near(r.rows[0].gross, 2.25) && near(r.sd, 0.25 * 2.25), 'with the board counting in hours, the hours on the card are used: 3 h x 3/4, at plus or minus a quarter', r.rows[0]);
  await ctx.close();
  // Five action cards with 2, 2, 4, 4 and 8 steps: the usual size is 4.
  const five = [2, 2, 4, 4, 8].map((n, i) => card('s' + i, { owner: 'ai', who: 'Atlas', steps: st(n, ['Atlas', n]) }));
  ({ ctx, page, errs } = await open(five, {}, NO_METER));
  r = await hours(page);
  const g = id => r.rows.find(x => x.id === id).gross;
  ok(r.med.action === 4 && near(g('s4'), 4) && near(g('s0'), 1) && near(g('s2'), 2), 'a card with twice the usual steps counts double, one with half counts half', r.rows.map(x => [x.id, x.gross]));
  // Rate all five at exactly what the model says: the ratio stays 1 and the band tightens.
  await page.evaluate(() => { const t = JSON.parse(localStorage.getItem('wk-time-v1')); t.ask = { s0: 1, s1: 1, s2: 2, s3: 2, s4: 4 }; localStorage.setItem('wk-time-v1', JSON.stringify(t)); });
  await page.reload(); await page.waitForSelector('.card'); await sleep(300);
  const r2 = await hours(page);
  ok(r2.grade === 'calibrated' && r2.rated === 5 && r2.ratio === 1 && near(r2.gross, 10) && r2.sd < r.sd, 'five ratings make the figure calibrated, and its band narrower', [r2.grade, r2.sd, r.sd]);
  ok(near(r2.sd, 0.15 * Math.sqrt(1 + 1 + 4 + 4 + 16)), 'the band is then 15 % of each rated card, added in quadrature');
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await browser.close(); server.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
