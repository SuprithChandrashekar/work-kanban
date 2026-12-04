// Control charts for helpers: the arithmetic against values worked by hand, then the charts on a seeded board.
//   node tests/spc.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEWB = fs.readFileSync(path.join(root, 'index.html'));
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const near = (a, b, tol = 0.0005) => Math.abs(a - b) <= tol;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(NEWB); return; }
  res.writeHead(u.endsWith('.js') ? 200 : 404, { 'Content-Type': 'text/javascript' }); res.end('');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = 'http://127.0.0.1:' + server.address().port + '/index.html';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const iso = d => new Date(Date.now() + d * 864e5).toISOString();
const local = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const seed = (cards, extra) => `if(!localStorage.getItem('wk-seeded')){localStorage.setItem('wk-seeded','1');localStorage.setItem('wk-config-v1',JSON.stringify({v:2,ownNote:1}));localStorage.setItem('wk-cards-v1',${JSON.stringify(JSON.stringify(cards))});${extra || ''}}`;

// ---------------------------------------------------------------- the arithmetic
console.log('\nThe arithmetic, against values worked by hand');
try {
  const ctx = await browser.newContext(); const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card');
  const m = await page.evaluate(() => {
    const M = WorkKanban.spcMath;
    // Nine days of 46 good files out of 50, then a day of 35 out of 50.
    const p = M.p([...Array(9).fill(0).map((_, i) => ({ label: 'd' + i, n: 50, x: 46 })), { label: 'bad', n: 50, x: 35 }]);
    // Days of different size: the limits follow the size.
    const v = M.p([{ label: 'a', n: 100, x: 90 }, { label: 'b', n: 25, x: 22 }, { label: 'c', n: 400, x: 361 }]);
    // Eight cycle times in hours, the last one far out.
    const x = M.x([10, 12, 11, 13, 12, 10, 11, 25].map((v, i) => ({ label: 'c' + i, v })));
    // Twenty points that swing between 8 and 12, then eight at 12.5: above the centre of 12 and inside the limits.
    const run = M.x([...Array(20).fill(0).map((_, i) => i % 2 ? 12 : 8), ...Array(8).fill(12.5)].map((v, i) => ({ label: 'c' + i, v })));
    // Many equal values: the median moving range is zero, so the average one is used.
    const flat = M.x([4, 4, 4, 4, 4, 4, 6, 4, 4, 4].map((v, i) => ({ label: 'c' + i, v })));
    return { p: { cl: p.cl, ucl: p.pts[9].ucl, lcl: p.pts[9].lcl, sig: p.pts.map(q => q.sig), signals: p.signals }, v: v.pts.map(q => [q.lcl, q.ucl]), vcl: v.cl,
      x: { cl: x.cl, mr: x.mr, ucl: x.pts[0].ucl, lcl: x.pts[0].lcl, sig: x.pts.map(q => q.sig) }, run: { cl: run.cl, sig: run.pts.map(q => q.sig), ucl: run.pts[0].ucl, lcl: run.pts[0].lcl }, flat: { cl: flat.cl, mr: flat.mr, ucl: flat.pts[0].ucl, sig: flat.pts.map(q => q.sig) }, empty: [M.p([]).pts.length, M.x([]).pts.length, M.x([{ label: 'one', v: 3 }]).pts[0].ucl] };
  });
  // p bar = 449/500 = 0.898. Three sigma at n = 50: 3 * sqrt(0.898 * 0.102 / 50) = 0.12840.
  ok(near(m.p.cl, 0.898) && near(m.p.lcl, 0.76960) && m.p.ucl === 1, 'p chart: centre 0.898, lower limit 0.7696, upper limit capped at 1', JSON.stringify(m.p));
  ok(m.p.sig[9] === 'limit' && m.p.sig.slice(0, 7).every(s => s === ''), 'p chart: the day of 35 out of 50 is outside the limits', m.p.sig.join(','));
  // p bar = 473/525 = 0.900952. n = 100: +-0.08960. n = 25: +-0.17921 (upper capped). n = 400: +-0.04480.
  ok(near(m.vcl, 0.900952) && near(m.v[0][0], 0.81135) && near(m.v[0][1], 0.99056) && near(m.v[1][0], 0.72175) && m.v[1][1] === 1 && near(m.v[2][0], 0.85615) && near(m.v[2][1], 0.94575), 'p chart: limits are wider on a day with fewer files', JSON.stringify(m.v));
  // Median 11.5. Moving ranges 2,1,2,1,2,1,14, median 2. Limits 11.5 +- 3.145 * 2 = 5.21 and 17.79.
  ok(m.x.cl === 11.5 && m.x.mr === 2 && near(m.x.ucl, 17.79) && near(m.x.lcl, 5.21), 'XmR chart: centre is the median 11.5, limits 5.21 and 17.79 from the median moving range', JSON.stringify(m.x));
  ok(m.x.sig[7] === 'limit' && m.x.sig.slice(0, 7).every(s => s === ''), 'XmR chart: the 25 hour card is outside the limits, and it does not move them');
  ok(m.run.cl === 12 && m.run.sig.slice(0, 27).every(s => s === '') && m.run.sig[27] === 'run' && m.run.ucl > 12.5 && m.run.lcl < 8, 'run rule: the eighth point in a row on one side of the centre is a signal', JSON.stringify(m.run));
  // Median 4. Median moving range 0, so average: (2 + 2) / 9 = 0.4444. Limit 4 + 2.66 * 0.4444 = 5.182.
  ok(m.flat.cl === 4 && near(m.flat.mr, 0.44444) && near(m.flat.ucl, 5.18222) && m.flat.sig[6] === 'limit', 'XmR chart: with mostly equal values the average moving range sets the limits', JSON.stringify(m.flat));
  ok(m.empty[0] === 0 && m.empty[1] === 0 && m.empty[2] === 3, 'no data and one point are handled');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- counting files as they arrive
console.log('\nCounting files as they arrive');
try {
  const t = iso(0);
  const cards = [{ id: 'c1', title: 'Handed to a helper', status: 'next', owner: 'ai', who: '', area: 'projects', type: 'action', order: 1, createdAt: t, updatedAt: t, by: 'you' },
    { id: 'c2', title: 'The person\'s own card', status: 'next', owner: 'you', who: '', area: 'projects', type: 'action', order: 2, createdAt: t, updatedAt: t, by: 'you' }];
  const ctx = await browser.newContext(); await ctx.addInitScript(seed(cards));
  const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card'); await sleep(300);
  await page.evaluate(() => {
    WorkKanban.applyUpdate({ from: 'Atlas', contract: 4, cards: [{ id: 'c1', base: WorkKanban.board().cards[0].updatedAt, who: 'Atlas', status: 'doing' }] });
    WorkKanban.applyUpdate({ from: 'Atlas', contract: 4, cards: [{ id: 'c1', base: WorkKanban.board().cards.find(c => c.id === 'c1').updatedAt, addSteps: ['Check the data'] }] });
    WorkKanban.applyUpdate({ from: 'Atlas', contract: 4, cards: [{ id: 'c2', base: WorkKanban.board().cards.find(c => c.id === 'c2').updatedAt, status: 'done' }] });
  });
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-spc-v1')));
  const day = log && log.f.atlas && log.f.atlas.d[local(0)];
  ok(day && day[0] === 3 && day[1] === 2, 'three files from Atlas today, two clean and one refused, are counted for the chart', JSON.stringify(log));
  ok(!(await page.evaluate(() => JSON.stringify(WorkKanban.board()))).includes('spc'), 'board.json says nothing about the charts');
  const d = await page.evaluate(() => WorkKanban.spc('Atlas'));
  ok(d.files.pts.length === 1 && near(d.files.pts[0].v, 2 / 3, 0.001), 'the page hook returns the same day as a point');
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- the charts on a board with history
console.log('\nThe charts in Test the assistant');
try {
  const cards = [], f = {}, g = {};
  // Atlas: fourteen days, steady, then a bad last day. Vega: steady throughout. Orion: two days only.
  for (let i = 0; i < 14; i++) {
    const d = -(14 - i), end = Date.parse(iso(d)), hrs = i === 13 ? 30 : 5 + (i % 3);
    const mk = (who, id, h, bad) => ({ id, title: who + ' card ' + i, status: 'done', doneAt: iso(d), xp: 20, owner: 'ai', who, area: 'quality', type: 'issue', order: i, createdAt: iso(d - 2), updatedAt: iso(d), by: 'you',
      track: { h: new Date(end - (h + 1) * 3600e3).toISOString(), k: new Date(end - h * 3600e3).toISOString(), f: iso(d), by: who },
      agent: Array.from({ length: 6 }, (_, j) => ({ t: iso(d), by: who, shape: 'update', text: 'Result: checked ' + j + '.', flags: bad(j) ? ['W2'] : [] })) });
    cards.push(mk('Atlas', 'ca' + i, hrs, j => i === 13 ? j < 5 : j === 0 && i % 4 === 0));
    cards.push(mk('Vega', 'cv' + i, 4 + (i % 2), j => j === 0 && i % 5 === 0));
    f[local(d)] = [10, i === 13 ? 4 : 9 + (i % 2)]; g[local(d)] = [8, 7 + (i % 2)];
  }
  cards.push({ id: 'cx', title: 'Open card', status: 'doing', owner: 'ai', who: 'Atlas', area: 'quality', type: 'issue', order: 99, createdAt: iso(-1), updatedAt: iso(-1), by: 'you' });
  const log = { v: 1, f: { atlas: { name: 'Atlas', d: f }, vega: { name: 'Vega', d: g }, orion: { name: 'Orion', d: { [local(-2)]: [5, 5], [local(-1)]: [5, 4] } } } };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(seed(cards, `localStorage.setItem('wk-spc-v1',${JSON.stringify(JSON.stringify(log))});`));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL0); await page.waitForSelector('.card'); await sleep(500);
  ok((await page.evaluate(() => WorkKanban.spc())).join() === 'Atlas,Orion,Vega', 'the page hook lists the helpers that have data');
  const a = await page.evaluate(() => WorkKanban.spc('Atlas'));
  ok(a.files.pts.length === 14 && a.files.last.sig === 'limit' && near(a.files.last.v, 0.4), 'Atlas, clean files: the last day at 40 % is a signal', JSON.stringify(a.files.last));
  ok(a.notes.pts.length === 14 && a.notes.last.sig === 'limit' && a.notes.last.n === 6 && a.notes.last.x === 1, 'Atlas, notes to code: one clean note of six on the last day is a signal');
  ok(a.cycle.pts.length === 14 && a.cycle.last.sig === 'limit' && a.cycle.last.v === 30 && a.cycle.signals === 1 && a.cycle.cl === 6, 'Atlas, cycle time: the 30 hour card is the one signal, against a centre of 6 hours', JSON.stringify([a.cycle.cl, a.cycle.signals]));
  await page.click('#ai-btn'); await page.waitForSelector('#ai-jobs'); await page.locator('#ai-jobs .mv', { hasText: 'Test the assistant' }).click(); await page.waitForSelector('#ai-spc');
  ok((await page.locator('#spc-now').textContent()) === 'Signal at the latest point: Atlas (clean files), Atlas (notes to code), Atlas (cycle time).', 'the panel names every helper with a signal at its latest point', await page.locator('#spc-now').textContent());
  ok(await page.locator('#spc-who').inputValue() === 'Atlas' && await page.locator('#spc-body .spc').count() === 3 && await page.locator('#spc-body .spc[data-state="signal"]').count() === 3, 'three charts for the chosen helper, each marked Signal');
  ok(await page.locator('#spc-body .spc[data-chart="files"] svg circle.spc-sig').count() === 1 && await page.locator('#spc-body .spc[data-chart="files"] svg circle').count() === 14, 'the chart draws 14 points and marks the one outside the limits');
  const said = await page.locator('#spc-body .spc[data-chart="files"] .hint').textContent();
  ok(said.includes('1 signal in 14 points') && said.includes('The latest point, 40 %, is outside the limits') && said.includes('Look for what changed') && said.includes('Trial limits, from fewer than 20 points'), 'and says it in words, with the limits and that they are trial limits', said);
  ok((await page.locator('#spc-body .spc[data-chart="files"] svg').getAttribute('aria-label')).includes('1 signal in 14 points'), 'the chart carries the same words for a screen reader');
  await page.selectOption('#spc-who', 'Vega'); await sleep(200);
  ok(await page.locator('#spc-body .spc[data-state="ok"]').count() === 3 && (await page.locator('#spc-body .spc[data-chart="cycle"] .hint').textContent()).startsWith('In control over 14 points.'), 'a steady helper reads In control on all three');
  await page.selectOption('#spc-who', 'Orion'); await sleep(200);
  ok((await page.locator('#spc-body .spc[data-chart="files"] .hint').textContent()).includes('Not enough data yet: 2 of 5 points.') && await page.locator('#spc-body .spc[data-chart="files"] svg').count() === 0, 'with fewer than five points the board waits before drawing limits');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

// ---------------------------------------------------------------- history that outlives the board
console.log('\nHistory from the archive');
try {
  const cards = Array.from({ length: 8 }, (_, i) => { const d = -(40 + i), end = Date.parse(iso(d)); return { id: 'co' + i, title: 'Old card ' + i, status: 'done', doneAt: iso(d), xp: 20, owner: 'ai', who: 'Atlas', area: 'quality', type: 'issue', order: i, createdAt: iso(d - 2), updatedAt: iso(d), by: 'you', track: { h: new Date(end - 7 * 3600e3).toISOString(), k: new Date(end - (5 + i % 2) * 3600e3).toISOString(), f: iso(d), by: 'Atlas' } }; });
  cards.push({ id: 'cx', title: 'Open card', status: 'next', owner: 'you', who: '', area: 'quality', type: 'issue', order: 99, createdAt: iso(-1), updatedAt: iso(-1), by: 'you' });
  const ctx = await browser.newContext(); await ctx.addInitScript(seed(cards));
  const page = await ctx.newPage(); await page.goto(URL0); await page.waitForSelector('.card'); await sleep(400);
  const before = (await page.evaluate(() => WorkKanban.spc('Atlas'))).cycle;
  await page.waitForFunction(() => !!localStorage.getItem('wk-ledger-v1'), null, { timeout: 20000 }); await sleep(300);
  const after = (await page.evaluate(() => WorkKanban.spc('Atlas'))).cycle;
  ok(await page.evaluate(() => WorkKanban.board().cards.length) === 1 && before.pts.length === 8 && JSON.stringify(after.pts.map(p => p.v)) === JSON.stringify(before.pts.map(p => p.v)) && after.cl === before.cl, 'cards that moved to the archive keep their place on the cycle time chart', JSON.stringify([before.pts.length, after.pts.length]));
  await ctx.close();
} catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); }

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

