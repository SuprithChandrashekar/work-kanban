// Generated checks on what the board reads from helpers.
//   1. Sloppy files: one correct change, rewritten hundreds of ways a weak model might write it. Each must land the same.
//   2. Broken files: cut-off, mistyped and hostile input. None may throw, lose a card or reach outside its card.
//   3. Parity: the board and the MCP server check notes with separate code. The same notes must get the same verdict.
//   node tests/intake.mjs [seed]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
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
  if (u === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(NEWB); return; }
  res.writeHead(u.endsWith('.js') ? 200 : 404, { 'Content-Type': 'text/javascript' }); res.end('');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = 'http://127.0.0.1:' + server.address().port + '/index.html';

// A small seeded generator, so a failure can be run again: node tests/intake.mjs <seed>
const SEED = +(process.argv[2] || 20261203);
let s = SEED >>> 0;
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], maybe = p => rnd() < p;

const N = 300;
const t0 = new Date().toISOString();
const cards = Array.from({ length: N }, (_, i) => ({ id: 'cf' + i, title: 'Fuzz card ' + i, status: 'next', owner: 'ai', who: '', area: 'projects', type: 'action', order: i, createdAt: t0, updatedAt: t0, by: 'you' }));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const ctx = await browser.newContext();
await ctx.addInitScript(([c]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 })); localStorage.setItem('wk-cards-v1', c); }, [JSON.stringify(cards)]);
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(URL0); await page.waitForSelector('.card'); await page.waitForTimeout(500);

// ---------------------------------------------------------------- 1. sloppy files
console.log('\nSloppy files, seed ' + SEED);
// The one correct change: Atlas takes the card and adds a step.
function sloppy(i) {
  const K = { id: pick(['id', 'id', 'card_id', 'cardId', 'ticket', 'taskId']), status: pick(['status', 'status', 'lane', 'column', 'stage']), who: pick(['who', 'who', 'assignee', 'holder', 'assignedTo', 'claimedBy']), cards: pick(['cards', 'cards', 'tasks', 'items', 'changes']), add: pick(['addSteps', 'addSteps', 'newSteps', 'addChecklist']) };
  const lane = pick(['doing', 'doing', 'In progress', 'in progress', 'Doing', 'DOING']);
  const card = { [K.id]: 'cf' + i, base: t0, [K.who]: 'Atlas', [K.status]: lane, [K.add]: ['Check the data'] };
  const how = [];
  let text = JSON.stringify({ from: 'Atlas', contract: 4, [K.cards]: [card] }, null, maybe(.5) ? 1 : 0);
  if (maybe(.3)) { text = text.replace(/"/g, (m, o) => maybe(.5) ? '“' : '”'); how.push('curly quotes'); }
  if (maybe(.3)) { text = text.replace(/\}\s*\]/, '},]'); how.push('trailing comma'); }
  if (maybe(.2)) { text = text.replace('{', '{ // my update\n'); how.push('comment'); }
  if (maybe(.3)) { text = '```json\n' + text + '\n```'; how.push('code fence'); }
  if (maybe(.3)) { text = pick(['Here is the update you asked for:\n\n', 'Sure. I took the card.\n', 'Update file:\n']) + text + pick(['', '\n\nLet me know if you need anything else.', '\nDone.']); how.push('prose around it'); }
  if (maybe(.1)) { text = '﻿' + text; how.push('byte order mark'); }
  return { text, how: how.concat(Object.values(K), [lane]).join(', ') };
}
{
  const files = Array.from({ length: N }, (_, i) => sloppy(i));
  const res = [];
  for (let at = 0; at < N; at += 30) res.push(...await page.evaluate(([part, at]) => part.map((f, j) => { const i = at + j; let threw = ''; try { WorkKanban.applyUpdate(f.text); } catch (e) { threw = String(e.message || e); } const c = WorkKanban.board().cards.find(x => x.id === 'cf' + i); return { ok: c.who === 'Atlas' && c.status === 'doing' && c.steps.length === 1 && c.steps[0].t === 'Check the data', threw }; }), [files.slice(at, at + 30), at]));
  const bad = res.map((r, i) => ({ ...r, how: files[i].how })).filter(r => !r.ok);
  ok(bad.length === 0, `${N} of ${N} sloppy versions of one change land exactly like the clean one`, bad.length + ' failed, first: ' + (bad[0] ? bad[0].how + ' :: ' + bad[0].threw : ''));
  ok(await page.evaluate(() => WorkKanban.board().cards.length) === N, 'no card was added or lost along the way');
}

// ---------------------------------------------------------------- 2. broken and hostile files
console.log('\nBroken and hostile files');
{
  const good = JSON.stringify({ from: 'Atlas', contract: 4, cards: [{ id: 'cf0', base: t0, addNote: 'Result: Seal leaks are 61 % of the failures [S1].\nEvidence: Pareto from the defect log.\nNext: Confirm the cause.', noteBy: 'Atlas', sources: [{ id: 'S1', kind: 'data', who: 'Atlas', when: '2026-12-01', where: 'defect log', what: 'Leak counts', cls: 'measured' }] }] });
  const junk = ['', ' ', 'null', '[]', '{}', '42', '"text"', 'true', '{"cards":"x"}', '{"cards":[null,5,"a",[],{}]}', '{"cards":[{"id":{}}]}', '{"cards":[{"id":["cf1"],"status":{"a":1}}]}',
    '{"from":{"toString":"x"},"cards":[{"id":"cf1","who":["Atlas"],"steps":"not a list","due":20261203,"value":"lots","links":"https://x.example.com"}]}',
    '{"__proto__":{"polluted":true},"cards":[{"__proto__":{"polluted":true},"id":"cf1","constructor":{"prototype":{"polluted":true}}}]}',
    '{"from":"Atlas","cards":[{"id":"cf1","base":"' + t0 + '","owner":"you","title":"<img src=x onerror=window.pwned=1>","context":["mine now"]}]}',
    '{"from":"Atlas","cards":[{"id":"cf1","base":"' + t0 + '","addNote":"<script>window.pwned=1</script> Result: done.","noteBy":"Atlas"}]}',
    '{"from":"Atlas","activity":[{"card":"nope","state":"exploding","step":' + JSON.stringify('x'.repeat(5000)) + '}]}',
    '{"from":"Atlas","cards":' + JSON.stringify(Array.from({ length: 400 }, (_, i) => ({ id: 'cf' + (i % 5), base: t0, addSteps: Array(60).fill('step ' + i) }))) + '}',
    '['.repeat(4000) + ']'.repeat(4000), '{"a":'.repeat(2000) + '1' + '}'.repeat(2000), 'x'.repeat(200000)];
  for (let i = 0; i < 220; i++) {
    let t = good;
    const how = Math.floor(rnd() * 5);
    if (how === 0) t = t.slice(0, Math.floor(rnd() * t.length));
    else if (how === 1) { const a = Math.floor(rnd() * t.length); t = t.slice(0, a) + pick(['"', '{', '}', '[', ']', ',', ':', '\\', '\n', '\u0000', '\ud800']) + t.slice(a); }
    else if (how === 2) { const a = Math.floor(rnd() * t.length), b = a + Math.floor(rnd() * 40); t = t.slice(0, a) + t.slice(b); }
    else if (how === 3) t = t.replace(/"([a-zA-Z]+)":/g, (m, k) => maybe(.2) ? '"' + k.toUpperCase() + '":' : maybe(.1) ? k + ':' : m);
    else t = t.replace(/"(cf0|Atlas|data|measured|2026-12-01)"/g, m => maybe(.4) ? pick(['null', '0', '[]', '{}', 'true', '""', '"' + 'z'.repeat(300) + '"']) : m);
    junk.push(t);
  }
  const before = await page.evaluate(() => WorkKanban.board().cards.length);
  const r = await page.evaluate(junk => {
    const out = { threw: [], reports: 0, refused: 0 };
    for (const t of junk) {
      try { const x = WorkKanban.applyUpdate(t); if (x && x.report) out.reports++; }
      catch (e) { const m = String(e && e.message || e); if (m.startsWith('applyUpdate could not read that text as JSON') || m.startsWith('applyUpdate needs one of these lists')) out.refused++; else out.threw.push(m.slice(0, 120)); }
    }
    const b = WorkKanban.board(), lanes = { inbox: 1, next: 1, doing: 1, waiting: 1, later: 1, done: 1 };
    out.cards = b.cards.length; out.valid = b.cards.every(c => typeof c.id === 'string' && c.id && lanes[c.status] && typeof c.title === 'string' && Array.isArray(c.steps) && c.steps.length <= 40 && Array.isArray(c.agent) && Array.isArray(c.links));
    out.polluted = ({}).polluted === true || Object.prototype.polluted !== undefined; out.pwned = window.pwned === 1;
    const c1 = b.cards.find(c => c.id === 'cf1'); out.c1 = { owner: c1.owner, title: c1.title, context: c1.context.length };
    out.inDom = !!document.querySelector('.card img[src="x"], .card script');
    return out;
  }, junk);
  ok(r.threw.length === 0, `${junk.length} broken files: each gets an answer or one of the two documented errors, never a crash`, r.threw.slice(0, 3).join(' | '));
  ok(r.reports + r.refused === junk.length && r.refused > 0 && r.reports > 0, 'text with no JSON or no list in it is refused by name, and the rest is answered', `${r.reports} answered, ${r.refused} refused`);
  ok(r.cards >= before && r.valid, 'no card is lost and every card is still well formed', `${before} -> ${r.cards}, valid ${r.valid}`);
  ok(!r.polluted, 'a file cannot reach into the page through __proto__ or constructor');
  ok(!r.pwned && !r.inDom, 'markup in a title or a note stays text');
  ok(r.c1.owner === 'ai' && r.c1.title === 'Fuzz card 1' && r.c1.context === 0, 'a helper cannot set the owner, the title or the notes for the assistant', JSON.stringify(r.c1));
  await page.waitForTimeout(400);
  ok(errs.length === 0, 'no script errors on the page', errs.slice(0, 3).join(' ; '));
}

// ---------------------------------------------------------------- 3. the board and the MCP server judge notes alike
console.log('\nThe board and the MCP server judge a note the same way');
{
  const src = id => ({ id, kind: 'data', who: 'Atlas', when: '2026-12-01', where: 'defect log', what: 'Leak counts by failure mode', cls: 'measured' });
  const CASES = [
    { name: 'a clean update', note: 'Result: Seal leaks are 61 % of the 56 failures [S1].\nEvidence: Pareto from the defect log [S1].\nNext: Confirm the seal cause on station 4.', sources: [src('S1')] },
    { name: 'no labels', note: 'I looked at the data and the seals are the problem.', sources: [] },
    { name: 'a number with no marker', note: 'Result: Seal leaks are 61 % of the 56 failures.\nEvidence: Pareto from the defect log.\nNext: Confirm the cause.', sources: [] },
    { name: 'a marker with no record', note: 'Result: Seal leaks lead the list [S7].\nEvidence: Pareto from the defect log [S7].\nNext: Confirm the cause.', sources: [] },
    { name: 'inflated words', note: 'Result: This is a crucial and pivotal finding about the seals [S1].\nEvidence: Pareto from the defect log [S1].\nNext: Confirm the cause.', sources: [src('S1')] },
    { name: 'office words', note: 'Result: We will leverage the log and utilize the tool [S1].\nEvidence: Pareto from the defect log [S1].\nNext: Confirm the cause.', sources: [src('S1')] },
    { name: 'a long sentence', note: 'Result: The seals on station 4 leak because the torque tool that fastens the cover drifts over the course of a shift and nobody checks it until the end of the week when the report is due [S1].\nEvidence: Pareto from the defect log [S1].\nNext: Confirm the cause.', sources: [src('S1')] },
    { name: 'a quoted person', note: 'Result: The line lead said the seals are fine [S1].\nEvidence: Pareto from the defect log [S1].\nNext: Confirm the cause.', sources: [src('S1')] },
    { name: 'a blocked note', note: 'Situation: The defect log is locked.\nBackground: Access ended on 2026-12-01.\nAssessment: The Pareto cannot be finished.\nRequest: The person renews access by 2026-12-05.', sources: [] },
    { name: 'a brief', note: 'Goal: Find the top cause of the leak failures.\nDone when: The top cause is confirmed on station 4.\nFacts: The line tracker holds the counts.\nGaps: The shift split is unknown.\nOut of scope: Supplier changes.', sources: [] },
  ];
  await page.evaluate(n => { const k = 'wk-cards-v1', a = JSON.parse(localStorage.getItem(k)); for (let i = 0; i < n; i++) { a[i + 10].who = 'Atlas'; a[i + 10].status = 'doing'; a[i + 10].steps = []; } localStorage.setItem(k, JSON.stringify(a)); }, CASES.length);
  await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(400);
  const board = await page.evaluate(cases => cases.map((c, i) => {
    const id = 'cf' + (i + 10), cur = WorkKanban.board().cards.find(x => x.id === id);
    WorkKanban.applyUpdate({ from: 'Atlas', contract: 4, cards: [{ id, base: cur.updatedAt, addNote: c.note, noteBy: 'Atlas', sources: c.sources }] });
    const a = WorkKanban.board().cards.find(x => x.id === id).agent; return a.length ? (a[a.length - 1].flags || []).slice().sort() : null;
  }), CASES);
  const py = JSON.parse(execFileSync(process.env.PYTHON || 'python3', ['-c', `import importlib.util,json,sys
s=importlib.util.spec_from_file_location('m',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
out=[]
for c in json.loads(sys.stdin.read()):
    out.append(sorted(set(x.split(':')[0] for x in m.note_checks(c['note'],set(r['id'] for r in c['sources'])))))
print(json.dumps(out))`, path.join(root, 'mcp', 'work_kanban_mcp.py')], { input: JSON.stringify(CASES), encoding: 'utf8' }));
  CASES.forEach((c, i) => ok(board[i] && JSON.stringify(board[i]) === JSON.stringify(py[i]), `${c.name}: both say ${py[i].length ? py[i].join(', ') : 'clean'}`, 'board ' + JSON.stringify(board[i]) + ' vs server ' + JSON.stringify(py[i])));
}

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
