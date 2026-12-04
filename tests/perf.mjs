// Speed and size at scale, with limits the board has to stay under.
// The main case is a year of work: 150 open cards and 2,400 Done cards, ten closed each working day.
//   node tests/perf.mjs
// Each limit sits several times above what this suite measures on a laptop, so a slow CI machine passes and a
// real slowdown still fails. tests/.out/perf.json keeps the measured numbers from the last run.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEWB = fs.readFileSync(path.join(root, 'index.html'));
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(NEWB); return; }
  res.writeHead(u.endsWith('.js') ? 200 : 404, { 'Content-Type': 'text/javascript' }); res.end('');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = 'http://127.0.0.1:' + server.address().port + '/index.html';

const LIMIT = { openMs: 2500, changeMs: 150, burstMs: 1500, domNodes: 15000, storageShare: 0.35, boardJsonKB: 1200 };

// Cards of the size real ones have: a description, three steps, a link, and for helper cards a note and a file.
function year(open, done) {
  const now = Date.now(), iso = ms => new Date(ms).toISOString(), out = [], lanes = ['inbox', 'next', 'doing', 'waiting', 'later'];
  const mk = (i, o) => ({ id: 'cp' + i, order: i * 16, by: 'you', area: ['quality', 'process', 'data', 'projects'][i % 4], type: ['issue', 'action', 'decision', 'follow'][i % 4],
    title: 'Leak test failures on station ' + i, note: 'Seal leaks on the pack line. Numbers come from the line tracker for the week.',
    links: [{ u: 'https://tickets.example.com/ABC-' + i }], url: 'https://tickets.example.com/ABC-' + i, ...o });
  for (let i = 0; i < open; i++) { const t = iso(now - (i % 20) * 864e5); out.push(mk(i, { status: lanes[i % 5], owner: i % 2 ? 'ai' : 'you', who: i % 2 ? ['Atlas', 'Vega', 'Orion'][i % 3] : '', createdAt: t, updatedAt: t, steps: [{ t: 'Pull the data' }, { t: 'Check it' }, { t: 'Write it up' }] })); }
  for (let j = 0; j < done; j++) {
    const i = open + j, at = now - Math.floor(j / 10) * 1.4 * 864e5 - (j % 10) * 3600e3, t = iso(at), who = ['Atlas', 'Vega', 'Orion'][j % 3], helper = j % 3 !== 0;
    out.push(mk(i, { status: 'done', doneAt: t, xp: 35, owner: helper ? 'ai' : 'you', who: helper ? who : '', createdAt: iso(at - 3 * 864e5), updatedAt: t,
      steps: [{ t: 'Pull the data', d: true, ...(helper ? { by: who, at: t } : {}) }, { t: 'Check it', d: true, ...(helper ? { by: who, at: t } : {}) }, { t: 'Write it up', d: true }],
      ...(helper ? { track: { h: iso(at - 2 * 864e5), k: iso(at - 864e5), f: t, by: who }, files: [{ name: 'report.md', at: t }],
        agent: [{ t, by: who, shape: 'finish', flags: [], text: 'Outcome: Seal leaks are 61 % of the 56 failures.\nEvidence: Pareto in `pareto.png`, from the defect log.\nFiles: `report.md`' }] } : {}) }));
  }
  return out;
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
async function run(label, cards, cfg, waitSweep) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(([j, c]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', c); localStorage.setItem('wk-cards-v1', j); }, [JSON.stringify(cards), JSON.stringify({ v: 2, ownNote: 1, ...cfg })]);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  const t0 = Date.now(); await page.goto(URL0); await page.waitForSelector('.card', { timeout: 60000 }); const first = Date.now() - t0;
  if (waitSweep) await page.waitForFunction(() => !!localStorage.getItem('wk-ledger-v1'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // A second visit, as on any later day: the archive is already in place.
  const t1 = Date.now(); await page.reload(); await page.waitForSelector('.card', { timeout: 60000 }); const open = Date.now() - t1;
  await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const b = WorkKanban.board(), text = JSON.stringify(b), c = b.cards.find(x => x.owner === 'ai' && x.status === 'doing');
    const times = [];
    for (let i = 0; i < 5; i++) {
      const cur = WorkKanban.board().cards.find(x => x.id === c.id), t = performance.now();
      WorkKanban.applyUpdate({ from: cur.who, contract: 5, cards: [{ id: cur.id, base: cur.updatedAt, addSteps: ['Extra step ' + i] }] });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      times.push(performance.now() - t); await new Promise(r => setTimeout(r, 250));
    }
    times.sort((a, b) => a - b);
    // A burst: 30 helper files in one task, each moving a different card between lanes, with no frame between
    // them. This is the case that froze 2.0: it measured the page again for every card after every file.
    const ids = WorkKanban.board().cards.filter(x => x.owner === 'ai' && (x.status === 'doing' || x.status === 'next')).map(x => x.id).slice(0, 30);
    const tb = performance.now();
    for (const id of ids) {
      const cur = WorkKanban.board().cards.find(x => x.id === id);
      WorkKanban.applyUpdate({ from: cur.who, contract: 5, cards: [{ id, base: cur.updatedAt, status: cur.status === 'doing' ? 'next' : 'doing', addSteps: ['Burst step'] }] });
    }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const burstMs = Math.round(performance.now() - tb), burstOk = WorkKanban.board().cards.filter(x => ids.includes(x.id) && x.steps.some(s => s.t === 'Burst step')).length;
    let chars = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); chars += k.length + localStorage.getItem(k).length; }
    const stats = document.querySelector('#stats').innerText.replace(/\s+/g, ' ');
    return { live: b.cards.length, changeMs: Math.round(times[2]), burstMs, burstOk, dom: document.querySelectorAll('*').length, share: chars / 5200000, jsonKB: Math.round(text.length / 1024), stats };
  });
  await ctx.close();
  return { label, first, open, ...r, errs };
}

console.log('\nA year of work: 150 open cards and 2,400 Done cards');
const cards = year(150, 2400);
const base = await run('every card kept on the board', cards, { keepDays: 0 }, false);
const arch = await run('Done cards archived after 30 days', cards, {}, true);
const row = r => `  ${r.label.padEnd(36)} open ${String(r.open).padStart(5)} ms   change ${String(r.changeMs).padStart(4)} ms   burst ${String(r.burstMs).padStart(5)} ms   ${String(r.live).padStart(5)} cards   ${String(r.dom).padStart(6)} nodes   storage ${String(Math.round(r.share * 100)).padStart(3)} %   board.json ${String(r.jsonKB).padStart(5)} KB`;
console.log(row(base)); console.log(row(arch));
ok(arch.errs.length === 0 && base.errs.length === 0, 'no script errors', arch.errs.concat(base.errs).join(' ; '));
ok(arch.live < 400, 'the archive leaves under 400 cards on the board', String(arch.live));
ok(arch.open <= LIMIT.openMs, `the board opens in under ${LIMIT.openMs} ms`, arch.open + ' ms');
ok(arch.changeMs <= LIMIT.changeMs, `a helper's change shows in under ${LIMIT.changeMs} ms`, arch.changeMs + ' ms');
ok(arch.burstOk === 30 && arch.burstMs <= LIMIT.burstMs, `30 helper files in a row, each moving a card, are all applied and drawn in under ${LIMIT.burstMs} ms`, arch.burstMs + ' ms, ' + arch.burstOk + ' of 30 applied');
ok(arch.dom <= LIMIT.domNodes, `the page holds under ${LIMIT.domNodes} elements`, String(arch.dom));
ok(arch.share <= LIMIT.storageShare, `the board uses under ${LIMIT.storageShare * 100} % of the browser's space`, Math.round(arch.share * 100) + ' %');
ok(arch.jsonKB <= LIMIT.boardJsonKB, `board.json stays under ${LIMIT.boardJsonKB} KB`, arch.jsonKB + ' KB');
const num = (s, k) => { const m = s.match(new RegExp(k + ' ([\\d,.]+)', 'i')); return m ? m[1] : ''; };
ok(num(arch.stats, 'Done') === num(base.stats, 'Done') && num(arch.stats, 'Handled for you') === num(base.stats, 'Handled for you') && num(arch.stats, 'est\\.') === num(base.stats, 'est\\.'),
  'with the archive, Done, hours back and handled for you read the same as with every card on the board', arch.stats + ' | ' + base.stats);
ok(base.changeMs <= LIMIT.changeMs * 2 && base.burstMs <= LIMIT.burstMs * 2, `even with all 2,550 cards on the board, a change shows in under ${LIMIT.changeMs * 2} ms and the burst in under ${LIMIT.burstMs * 2} ms`, base.changeMs + ' ms, burst ' + base.burstMs + ' ms');
ok(base.dom <= LIMIT.domNodes, 'and the Done lane draws its newest cards only', String(base.dom));

fs.mkdirSync(path.join(root, 'tests', '.out'), { recursive: true });
fs.writeFileSync(path.join(root, 'tests', '.out', 'perf.json'), JSON.stringify({ at: new Date().toISOString(), limit: LIMIT, runs: [base, arch] }, null, 1));
await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
