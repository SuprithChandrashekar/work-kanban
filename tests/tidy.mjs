// Tidy, the step style the board learns, step reordering and sideways scrolling.
//   node tests/tidy.mjs
// A helper's "tidy" puts a card into the standard shape: title, description and steps. These checks hold the board
// to what it promises about it: a tidy that meets the standard lands by itself, one that lost a fact does not, the
// person's own words stay on the card, and one click puts them back. They also drag steps with a real mouse, scroll
// the board with a real sideways wheel in all four looks, and follow what the board learns about the person's steps.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html');
const exe = process.env.CHROME_PATH || undefined;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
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
const card = (id, o) => ({ id, order: 16, createdAt: iso(-5), updatedAt: iso(-1), by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'next', title: 'Card ' + id, note: '', steps: [], ...o });
// The card the person wrote fast. Every fact in it must survive a tidy.
const SLOPPY = { title: 'leak thing line 2 asap', note: 'need to figure out why 56 seals leaked on line 2 in nov. Sam has the torque tool. see FN-2231 and https://example.com/defects?id=7 . report by 12/15, ask QA' };
const GOOD = { title: 'Find the cause of the seal leaks on line 2', goal: 'Find why 56 seals leaked on line 2 in November and stop it.',
  context: ['56 seals leaked on line 2 in Nov', 'Sam has the torque tool', 'Reference FN-2231 and https://example.com/defects?id=7', 'Report by 12/15 and ask QA'],
  doneWhen: ['The cause is named with data', 'The report is sent by 12/15'], steps: ['Pull the 30-day defect log', 'Chart leaks by cause', 'Check the torque tool with Sam', 'Send the report to QA'] };
const GOOD_NOTE = 'Goal: Find why 56 seals leaked on line 2 in November and stop it.\nContext:\n- 56 seals leaked on line 2 in Nov\n- Sam has the torque tool\n- Reference FN-2231 and https://example.com/defects?id=7\n- Report by 12/15 and ask QA\nDone when:\n- The cause is named with data\n- The report is sent by 12/15';
// The person's own cards. The board learns how they lay out steps from these.
const OWN = [
  card('p1', { title: 'Audit prep for line 2', type: 'action', steps: [{ t: 'Pull the open findings' }, { t: 'Check each owner' }, { t: 'Send the summary to QA' }] }),
  card('p2', { title: 'Supplier scorecard', type: 'admin', area: 'data', steps: [{ t: 'Pull Q3 deliveries' }, { t: 'Check late lots' }, { t: 'Score each supplier' }, { t: 'Send the scorecard to buyers' }] }),
  card('p3', { title: 'Torque tool calibration', steps: [{ t: 'Check the due date' }, { t: 'Book the lab' }, { t: 'Send the cert to QA' }] }),
  card('p4', { title: 'Gauge study on station 4', steps: [{ t: 'Pull ten parts' }, { t: 'Check them with three operators' }, { t: 'Chart the spread' }, { t: 'Send the study to QA' }] }),
  card('p5', { title: 'Leak rework plan', steps: [{ t: 'Pull the scrap list' }, { t: 'Check the rework cost' }, { t: 'Send the plan to the lead' }] })
];
const held = (id, o) => card(id, { owner: 'ai', who: 'Atlas', status: 'doing', ...SLOPPY, ...o });
async function open(cards, cfg, extra) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...(extra || {}) });
  await ctx.addInitScript(([c, g]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1, ...g })); localStorage.setItem('wk-cards-v1', c); }, [JSON.stringify(cards), cfg || {}]);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/index.html'); await page.waitForSelector('.card'); await sleep(350);
  return { ctx, page, errs };
}
const board = page => page.evaluate(() => WorkKanban.board());
const cardOf = async (page, id) => (await board(page)).cards.find(c => c.id === id);
const send = (page, o) => page.evaluate(o => WorkKanban.applyUpdate(o).report, o);
const tidy = async (page, id, t, from) => { const c = await cardOf(page, id); return send(page, { from: from || 'Atlas', contract: 6, cards: [{ id, base: c.updatedAt, tidy: t }] }); };
const section = async (name, fn) => { console.log('\n' + name); try { await fn(); } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); } };
const stepsIn = page => page.locator('#steps .step .st-t').evaluateAll(els => els.map(e => e.firstChild ? e.firstChild.textContent : ''));
const openCard = async (page, id) => { await page.evaluate(id => document.querySelector('.card[data-id="' + id + '"]').click(), id); await page.waitForSelector('#f-title'); await sleep(450); };
const closeCard = async page => { await page.keyboard.press('Escape'); await sleep(450); };

// ---------------------------------------------------------------- the move
await section('The helper is asked to tidy, once, before it starts', async () => {
  const { ctx, page, errs } = await open([card('c1', { owner: 'ai', who: 'Atlas', ...SLOPPY }), card('mine', { ...SLOPPY, title: 'my own card' }), ...OWN,
    held('shaped', { title: 'Check the gauge', note: 'Goal: Confirm the gauge reads true.\nDone when:\n- It matches the master', steps: [{ t: 'Pull the master' }] }),
    held('begun', { steps: [{ t: 'Pull the log', d: true, by: 'Atlas', at: iso(-1) }, { t: 'Chart it' }] }),
    held('briefed', { agent: [{ t: iso(-1), by: 'Atlas', shape: 'brief', text: 'Goal: Find the cause.\nDone when:\n- Named' }] })]);
  let c = await cardOf(page, 'c1');
  ok(c.forHelpers.do === 'take' && !c.forHelpers.templates.tidy, 'a card handed over says "take" first, and carries no tidy template yet', c.forHelpers.do);
  await send(page, c.forHelpers.templates.take.cards ? { ...c.forHelpers.templates.take, from: 'Atlas', cards: [{ ...c.forHelpers.templates.take.cards[0], who: 'Atlas' }], activity: [] } : {});
  c = await cardOf(page, 'c1'); const t = c.forHelpers.templates.tidy;
  ok(c.forHelpers.do === 'tidy' && c.forHelpers.use === 'tidy' && /standard shape/.test(c.forHelpers.say), 'once taken, its one move is "tidy"', c.forHelpers.do + ' ' + c.forHelpers.say);
  ok(t && t.contract === 6 && t.cards[0].id === 'c1' && t.cards[0].base === c.updatedAt && ['title', 'goal', 'context', 'doneWhen', 'steps'].every(k => k in t.cards[0].tidy), 'with a ready tidy template: id, base, contract 6 and the five parts', JSON.stringify(t).slice(0, 200));
  ok(Array.isArray(c.forHelpers.stepsLike) && c.forHelpers.stepsLike.length === 3 && c.forHelpers.stepsLike.every(x => x.title && x.steps.length >= 2), 'and three of the person\'s own cards as examples of how they lay out steps');
  const b = await board(page);
  ok(b.forHelpers.moves.tidy && b.forHelpers.contract.rev === 6, 'board.json explains the move, under instructions version 6');
  const mine = b.cards.find(x => x.id === 'mine');
  ok(mine.forHelpers.do === undefined && !(mine.forHelpers.templates || {}).tidy, 'a card the person owns is never offered for a tidy');
  const r = await tidy(page, 'mine', GOOD), after = await cardOf(page, 'mine');
  ok(r.outcome === 'refused' && after.title === 'my own card' && after.tidy === null, 'and a tidy sent for it is refused, with the card untouched', r.outcome + ' ' + after.title);
  ok((await cardOf(page, 'shaped')).forHelpers.do === 'brief', 'a card the person already wrote in the standard shape goes straight to the brief');
  ok((await cardOf(page, 'begun')).forHelpers.do !== 'tidy' && (await cardOf(page, 'briefed')).forHelpers.do !== 'tidy', 'a card whose work has begun, with a ticked step or a brief, is not asked for one');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- it lands
await section('A tidy that meets the standard lands by itself', async () => {
  const { ctx, page, errs } = await open([held('c1'), held('c2'), held('c3', { steps: [{ t: 'Pull the 30-day defect log', d: true, by: 'Atlas', at: iso(-1) }, { t: 'old loose step' }] }), held('c4'), ...OWN]);
  const before = await cardOf(page, 'c1');
  const r = await tidy(page, 'c1', { ...GOOD, title: 'find the cause of the seal leaks on line 2.' });
  const c = await cardOf(page, 'c1');
  ok(r.outcome === 'applied' && r.applied.length === 1 && /tidied the card/.test(r.applied[0].change) && r.held.length === 0, 'the result says applied, with nothing held for the person', JSON.stringify(r).slice(0, 300));
  ok(c.title === GOOD.title, 'the card has the new title, with its capital put on and its period taken off', c.title);
  ok(r.repaired.some(x => /capital/.test(x)) && r.repaired.some(x => /end of the title/.test(x)), 'and the result says the board made those two small fixes', JSON.stringify(r.repaired));
  ok(c.note === GOOD_NOTE, 'the description is written by the board in the one shape: Goal, Context, Done when', JSON.stringify(c.note));
  ok(c.steps.map(s => s.t).join('|') === GOOD.steps.join('|') && c.steps.every(s => !s.d), 'the steps are laid out in the order sent');
  ok(c.tidy && c.tidy.st === 'done' && c.tidy.by === 'Atlas' && c.tidy.title === SLOPPY.title && c.tidy.note === SLOPPY.note && c.tidy.steps.length === 0, 'the person\'s own title and description are kept on the card, word for word', JSON.stringify(c.tidy).slice(0, 200));
  ok(c.updatedAt > before.updatedAt && c.owner === 'ai' && c.who === 'Atlas' && c.status === 'doing', 'nothing else on the card moved: owner, holder and lane are as they were');
  ok(c.forHelpers.do === 'brief' && r.nextMove && r.nextMove.do === 'brief', 'the next move is the brief');
  ok((await page.evaluate(() => WorkKanban.activity())).some(e => e.k === 'tidy' && e.by === 'Atlas' && e.id === 'c1'), 'the activity log says who tidied the card');
  ok(await page.locator('#notice').isHidden(), 'and no review is waiting');
  const again = await tidy(page, 'c1', { ...GOOD, title: 'Another title for line 2 with 56 seals' }), c1b = await cardOf(page, 'c1');
  ok(again.outcome === 'nothing changed' && /already tidied/.test(again.notes.join(' ')) && c1b.title === GOOD.title, 'a second tidy for the same card is not taken', again.notes.join(' '));
  // the same tidy, written the way a weak model writes it
  const loose = await send(page, { from: 'Atlas', contract: 5, cards: [{ id: 'c2', base: (await cardOf(page, 'c2')).updatedAt, rewrite: { name: GOOD.title, objective: GOOD.goal, facts: GOOD.context.map((x, i) => (i + 1) + '. ' + x), done_when: GOOD.doneWhen.map(x => '- ' + x).join('\n'), checklist: GOOD.steps.map(x => ({ text: x })) } }] });
  const c2 = await cardOf(page, 'c2');
  ok(loose.outcome === 'applied' && c2.title === GOOD.title && c2.note === GOOD_NOTE && c2.steps.map(s => s.t).join('|') === GOOD.steps.join('|'), 'renamed fields, numbered lines and step objects land the same card', loose.outcome + ' ' + loose.notes.join(' ') + JSON.stringify(c2.note));
  const asText = await tidy(page, 'c4', { title: GOOD.title, description: GOOD_NOTE, steps: GOOD.steps.join('\n') }), c4 = await cardOf(page, 'c4');
  ok(asText.outcome === 'applied' && c4.note === GOOD_NOTE && c4.steps.length === 4, 'a description sent as one labeled text is read back into the same shape', asText.notes.join(' '));
  const r3 = await tidy(page, 'c3', GOOD), c3 = await cardOf(page, 'c3');
  ok(r3.outcome === 'applied' && c3.steps[0].t === 'Pull the 30-day defect log' && c3.steps[0].d === true && c3.steps[0].by === 'Atlas' && c3.steps.length === 4, 'a step that was already ticked stays ticked, with who ticked it', JSON.stringify(c3.steps));
  ok(c3.tidy.steps.length === 2 && c3.tidy.steps[1].t === 'old loose step', 'and the steps the person had are kept with their words');
  // a helper that was never told about "tidy" and just sends a new title with a new description
  const plain = await open([held('n1', { steps: [{ t: 'Pull the log' }, { t: 'Check the torque tool with Sam' }] }), held('n2'), held('n3'), held('n4')]);
  const base = async id => (await cardOf(plain.page, id)).updatedAt;
  let rp = await send(plain.page, { from: 'Atlas', contract: 4, cards: [{ id: 'n1', base: await base('n1'), title: GOOD.title, note: GOOD_NOTE }] });
  let n = await cardOf(plain.page, 'n1');
  ok(rp.report === undefined && rp.outcome === 'applied' && n.title === GOOD.title && n.note === GOOD_NOTE && n.steps.length === 2 && n.tidy.st === 'done' && n.tidy.title === SLOPPY.title, 'a new title sent with a new description in the standard shape is read as a tidy and lands, with the card\'s own steps', rp.outcome + ' ' + rp.notes.join(' '));
  ok(rp.repaired.some(x => /read your new title and description as a tidy/.test(x)), 'and the result says so, and names the template to use');
  rp = await send(plain.page, { from: 'Atlas', contract: 4, cards: [{ id: 'n2', base: await base('n2'), title: 'Seal leak investigation', description: 'This card is about investigating the 56 seal leaks on line 2 in Nov with Sam, FN-2231, https://example.com/defects?id=7, due 12/15, with QA.' }] });
  n = await cardOf(plain.page, 'n2');
  ok(rp.outcome === 'nothing changed' && n.title === SLOPPY.title && n.note === SLOPPY.note && /D1:/.test(rp.notes.join(' ')) && /D2:/.test(rp.notes.join(' ')) && /S1:/.test(rp.notes.join(' ')), 'the same in loose prose is not taken: the result names the goal, the checks and the steps it needs', rp.notes.join(' '));
  rp = await send(plain.page, { from: 'Atlas', contract: 4, cards: [{ id: 'n3', base: await base('n3'), title: 'A new title only' }] });
  ok((await cardOf(plain.page, 'n3')).title === SLOPPY.title && /A title changes only through "tidy"/.test(rp.notes.join(' ')), 'a new title on its own is left out, and the result points to tidy', rp.notes.join(' '));
  rp = await send(plain.page, { from: 'Atlas', contract: 4, cards: [{ id: 'n4', base: await base('n4'), title: SLOPPY.title, note: SLOPPY.note + '\n\nResult: 34 of 56 leaks came from torque [S1].', sources: [{ id: 'S1', kind: 'data', who: '', when: '2026-11-30', where: 'defect log', what: '56 leaks in 30 days', cls: 'measured' }] }] });
  n = await cardOf(plain.page, 'n4');
  ok(n.note === SLOPPY.note && n.tidy === null && n.agent.length === 1 && /34 of 56 leaks/.test(n.agent[0].text), 'a report added to the end of the description is still a note, not a tidy');
  ok(plain.errs.length === 0, 'no script errors', plain.errs.join(' ; '));
  await plain.ctx.close();
  const other = await open([held('x1')]);
  const ro = await tidy(other.page, 'x1', GOOD, 'Vega'), x1 = await cardOf(other.page, 'x1');
  ok(/Only Atlas can tidy this card/.test(ro.notes.join(' ')) && x1.title === SLOPPY.title, 'only the helper holding the card can tidy it', ro.notes.join(' '));
  await other.ctx.close();
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- the standard
await section('The standard, rule by rule', async () => {
  const { ctx, page, errs } = await open([held('c1'), held('c2'), ...OWN]);
  const rules = await page.evaluate(() => WorkKanban.tidy.rules.map(r => r.id));
  ok(rules.join() === 'T1,T2,T3,D1,D2,D3,D4,S1,S2,K1', 'the board lists its ten rules', rules.join());
  const check = (id, t) => page.evaluate(([id, t]) => WorkKanban.tidy.check(id, t), [id, t]);
  const bad = [
    ['T1', 'no title', { ...GOOD, title: '' }],
    ['T3', 'a title still in the template\'s capitals', { ...GOOD, title: 'A VERB FIRST, THEN WHAT, 80 CHARACTERS AT MOST' }],
    ['D1', 'a goal still in the template\'s capitals', { ...GOOD, goal: 'WHAT THE CARD MUST ACHIEVE, IN ONE SENTENCE' }],
    ['T2', 'a title of 95 characters', { ...GOOD, title: 'Find the cause of the 56 seal leaks on line 2 in November with Sam and the torque tool and FN-2231' }],
    ['T3', 'a title in capitals', { ...GOOD, title: 'FIND THE CAUSE OF THE SEAL LEAKS ON LINE 2' }],
    ['D1', 'no goal', { ...GOOD, goal: '' }],
    ['D1', 'a goal of 50 words', { ...GOOD, goal: 'Find why 56 seals leaked on line 2 in November and stop it ' + 'and then keep looking at it '.repeat(7) + 'for good.' }],
    ['D2', 'no check under doneWhen', { ...GOOD, doneWhen: [] }],
    ['D3', 'fourteen lines of context', { ...GOOD, context: [...GOOD.context, ...Array.from({ length: 10 }, (_, i) => 'Extra fact number ' + (i + 100))] }],
    ['S1', 'no steps', { ...GOOD, steps: [] }],
    ['S1', 'eighteen steps', { ...GOOD, steps: Array.from({ length: 18 }, (_, i) => 'Check item ' + (i + 1)) }],
    ['S2', 'a step of 200 characters', { ...GOOD, steps: [...GOOD.steps, 'Check ' + 'every single part again '.repeat(9)] }]
  ];
  for (const [rule, name, t] of bad) { const k = await check('c1', t); ok(k && !k.ok && k.fails.some(f => f.id === rule), rule + ' stops ' + name, JSON.stringify(k && k.fails.map(f => f.id))); }
  const good = await check('c1', GOOD);
  ok(good.ok && good.note === GOOD_NOTE, 'the good tidy passes every rule');
  // K1: what the person wrote must still be there
  const lost = (was, now) => page.evaluate(([a, b]) => WorkKanban.tidy.lost(a, b), [was, now]);
  const K = [
    ['a number', '56 seals leaked', 'Seals leaked', ['56']],
    ['a code', 'see FN-2231 for the lot', 'See the finding for the lot', ['FN-2231']],
    ['a link', 'log at https://example.com/defects?id=7 today', 'The log is online', ['https://example.com/defects?id=7']],
    ['a mail address', 'send to maria.lopez@example.com', 'Send it to Maria Lopez', ['maria.lopez@example.com']],
    ['a name', 'check the fixture and ask Priya about it', 'Check the fixture and ask the lead about it', ['Priya']],
    ['a name at the start of a sentence, from someone who writes in lower case', 'need the tool back. Sam has it. ask him', 'Get the tool back from the owner', ['Sam']],
    ['a word in capitals', 'the NCR is still open', 'The nonconformance is still open', ['NCR']],
    ['a date written as numbers', 'report by 12/15', 'Report by mid December', ['12', '15']]
  ];
  for (const [name, was, now, want] of K) { const l = await lost(was, now); ok(JSON.stringify(l) === JSON.stringify(want), 'K1 names ' + name + ' that a rewrite dropped', JSON.stringify(l)); }
  const fine = [
    ['1,200 units at 0.5 mm, 3rd shift, 5mm gap', 'Check 1200 units at 0.5 mm on the 3rd shift for the 5 mm gap'],
    ['due 12/05', 'Due 2026-12-05, which is 12/5'],
    ['Update The Weekly Report For The Team', 'Update the weekly report for the team'],
    ['ask priya and sam, see the ncr', 'Ask Priya and Sam. See the NCR.'],
    ['Rev-B2 drawing for PO 4500123', 'Use drawing Rev-B2 for PO 4500123'],
    ['the QA team owns it', 'QA owns it']
  ];
  let allFine = true, why = '';
  for (const [was, now] of fine) { const l = await lost(was, now); if (l.length) { allFine = false; why += JSON.stringify([was, l]); } }
  ok(allFine, 'the same fact written another way is not called lost: commas in numbers, leading zeros, units, case', why);
  // a tidy that misses changes nothing, and after two misses the board stops asking
  const lossy = { ...GOOD, context: ['Seals leaked in November'], doneWhen: ['Cause named'], goal: 'Find why seals leaked and stop it.', steps: ['Pull the defect log', 'Chart leaks by cause', 'Send the write-up'] };
  const r1 = await tidy(page, 'c1', lossy), c1 = await cardOf(page, 'c1');
  ok(r1.outcome === 'nothing changed' && c1.title === SLOPPY.title && c1.note === SLOPPY.note && c1.steps.length === 0, 'a tidy that lost facts changes nothing on the card', r1.outcome);
  const said = r1.notes.join(' ');
  ok(/K1: Your tidy lost these/.test(said) && ['56', 'FN-2231', 'https://example.com/defects?id=7', '12', '15', 'Sam', 'QA'].every(x => said.includes('"' + x + '"')), 'the result names each lost fact, as the person wrote it', said);
  ok(/send the tidy template once more/.test(r1.next) && c1.tidy.st === 'try' && c1.tidy.tries === 1 && c1.forHelpers.do === 'tidy', 'and tells the helper to send the template once more. The move is still "tidy"', r1.next);
  const r2 = await tidy(page, 'c1', { ...GOOD, steps: [] }), c1b = await cardOf(page, 'c1');
  ok(/S1:/.test(r2.notes.join(' ')) && c1b.tidy.st === 'skip' && c1b.forHelpers.do === 'brief' && !c1b.forHelpers.templates.tidy && /stopped asking/.test(r2.next), 'after two misses the board stops asking, and the helper moves on to its brief', c1b.tidy.st + ' ' + c1b.forHelpers.do);
  const r3 = await tidy(page, 'c1', GOOD), c1c = await cardOf(page, 'c1');
  ok(r3.outcome === 'nothing changed' && c1c.title === SLOPPY.title, 'a third try is not taken, so a weak model cannot loop');
  await openCard(page, 'c1');
  ok(/could not put this card into the standard shape in 2 tries/.test(await page.locator('#tidy-skip').textContent()), 'the card tells the person their words are as they wrote them');
  await closeCard(page);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- the person's words
await section('A tidy that dropped a "not" or an "only" waits for the person', async () => {
  const HOLD = { title: 'line 3 hold', note: 'do not ship lot 44 until QA signs. only Sam can release it' };
  const { ctx, page, errs } = await open([held('n1', HOLD), held('n2', HOLD), ...OWN]);
  // Every number and name is kept, so the fact check passes. The meaning is turned around.
  let r = await tidy(page, 'n1', { title: 'Ship lot 44 from line 3', goal: 'Ship lot 44 once QA signs.', context: ['Lot 44 is on line 3', 'Sam can release it'], doneWhen: ['QA signed', 'Lot 44 shipped'], steps: ['Ask QA to sign', 'Ask Sam to release lot 44'] });
  let c = await cardOf(page, 'n1');
  ok(c.title === 'line 3 hold' && c.note === HOLD.note && (!c.tidy || c.tidy.st !== 'done'), 'the card keeps the person\'s words', [c.title, c.tidy]);
  const h = r.held && r.held[0];
  ok(r.outcome === 'held for the person' && h && /"not" and "only"/.test(h.why) && /You choose/.test(h.why), 'the tidy waits in Review and says which words are gone', [r.outcome, h && h.why]);
  r = await tidy(page, 'n2', { title: 'Hold lot 44 on line 3 until QA signs', goal: 'Do not ship lot 44 until QA signs.', context: ['Lot 44 is on line 3', 'Only Sam can release it'], doneWhen: ['QA signed', 'Sam released lot 44'], steps: ['Ask QA to sign', 'Ask Sam to release lot 44'] });
  c = await cardOf(page, 'n2');
  ok(r.outcome === 'applied' && c.tidy && c.tidy.st === 'done' && c.title === 'Hold lot 44 on line 3 until QA signs', 'a tidy that keeps them lands by itself', [r.outcome, c.title]);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('The person\'s own words stay, and one click puts them back', async () => {
  const { ctx, page, errs } = await open([held('c1'), held('c2', { steps: [{ t: 'my first step' }, { t: 'my second step' }] }), ...OWN]);
  await tidy(page, 'c1', GOOD); await tidy(page, 'c2', GOOD); await sleep(200);
  ok(await page.locator('.card[data-id="c1"]').textContent().then(t => t.includes(GOOD.title)), 'the board shows the tidied title on the card');
  await openCard(page, 'c1');
  ok(/Atlas tidied this card/.test(await page.locator('#tidy-say').textContent()) && /Your own words are kept/.test(await page.locator('#tidy-say').textContent()), 'the open card says who tidied it and that the person\'s words are kept');
  await page.locator('#tidy-other summary').click();
  const kept = await page.locator('#tidy-other .tidy-o').innerText();
  ok(kept.includes(SLOPPY.title) && kept.includes('need to figure out why 56 seals leaked'), '"See my words" shows the title and the description as the person wrote them');
  await page.click('#tidy-swap'); await sleep(450);
  let c = await cardOf(page, 'c1');
  ok(c.title === SLOPPY.title && c.note === SLOPPY.note && c.steps.length === 0 && c.tidy.st === 'kept', '"Put my words back" restores the title, the description and the steps', c.title + ' ' + c.steps.length);
  ok(await page.locator('#f-title').inputValue() === SLOPPY.title && await page.locator('#f-note').inputValue() === SLOPPY.note && /Your own words are on this card/.test(await page.locator('#tidy-say').textContent()), 'the open card shows them at once');
  ok(c.tidy.title === GOOD.title && c.tidy.note === GOOD_NOTE && c.tidy.steps.length === 4, 'the tidy version is kept in their place');
  ok(c.forHelpers.do !== 'tidy' && !c.forHelpers.templates.tidy, 'the helper is not asked to tidy that card again');
  const again = await tidy(page, 'c1', GOOD);
  ok(/put their own words back/.test(again.notes.join(' ')) && (await cardOf(page, 'c1')).title === SLOPPY.title, 'and a tidy it sends anyway is not taken', again.notes.join(' '));
  await page.click('#tidy-swap'); await sleep(450); c = await cardOf(page, 'c1');
  ok(c.title === GOOD.title && c.note === GOOD_NOTE && c.steps.length === 4 && c.tidy.st === 'done' && c.tidy.title === SLOPPY.title, '"Use the tidy version" swaps them again, and the person\'s words are kept once more');
  await closeCard(page);
  // work has started on the tidied steps: the steps stay
  await send(page, { from: 'Atlas', contract: 5, cards: [{ id: 'c2', base: (await cardOf(page, 'c2')).updatedAt, tickSteps: ['Pull the 30-day defect log'] }] });
  await openCard(page, 'c2'); await page.click('#tidy-swap'); await sleep(450); c = await cardOf(page, 'c2');
  ok(c.title === SLOPPY.title && c.steps.length === 4 && c.steps[0].d && c.tidy.steps.length === 2, 'with a step already ticked, the words go back and the steps stay, so no finished work is lost', c.steps.length + ' ' + c.tidy.steps.length);
  await closeCard(page);
  await page.reload(); await page.waitForSelector('.card'); await sleep(350); c = await cardOf(page, 'c1');
  ok(c.tidy && c.tidy.st === 'done' && c.tidy.title === SLOPPY.title, 'a reload keeps the record');
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-cards-v1')));
  ok(raw.every(x => 'tidy' in x) && raw.find(x => x.id === 'p1').tidy === null, 'every stored card carries the tidy key, empty when it was never tidied');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- ask first, off, and a card that changed
await section('Ask me first, leave my words, and a card the person changed meanwhile', async () => {
  let { ctx, page, errs } = await open([held('a1'), held('a2'), ...OWN], { tidy: 'ask' });
  ok((await cardOf(page, 'a1')).forHelpers.do === 'tidy', 'with "Ask me first" the helper is still asked to tidy');
  const r = await tidy(page, 'a1', GOOD); await tidy(page, 'a2', GOOD); await sleep(200);
  let a1 = await cardOf(page, 'a1');
  ok(r.outcome === 'held for the person' && /You choose/.test(r.held[0].why) && a1.title === SLOPPY.title && a1.tidy === null, 'its tidy waits for the person, and the card is as they wrote it', r.outcome);
  ok(a1.forHelpers.do === 'brief', 'the helper is not asked twice while it waits');
  const dup = await tidy(page, 'a1', GOOD);
  ok(/waiting for the person/.test(dup.notes.join(' ')), 'a second copy of the same tidy is not queued');
  ok(/2 changes from outside need your decision/.test(await page.locator('#notice').textContent()), 'a notice says two changes need the person');
  await page.locator('#notice button').click(); await page.waitForSelector('#rv-tidy'); await sleep(300);
  const rows = page.locator('#rv-tidy .cf');
  ok(await rows.count() === 2 && (await page.locator('#rv-tidy .tidy-o').first().textContent()).includes('Goal: Find why 56 seals leaked'), 'Review lists both, each with the tidy version to read');
  await rows.nth(0).locator('button', { hasText: 'Take the tidy' }).click(); await page.click('#rv-apply'); await sleep(500);
  a1 = await cardOf(page, 'a1'); const a2 = await cardOf(page, 'a2');
  ok(a1.title === GOOD.title && a1.tidy.st === 'done' && a1.tidy.title === SLOPPY.title, '"Take the tidy" lands it, with the person\'s words kept');
  ok(a2.title === SLOPPY.title && a2.tidy.st === 'kept' && a2.tidy.title === GOOD.title && a2.forHelpers.do !== 'tidy', '"Keep mine" leaves the card alone, keeps the tidy version for later, and ends the asking');
  ok(await page.locator('#notice').isHidden() && errs.length === 0, 'the notice is gone, with no script errors', errs.join(' ; '));
  await ctx.close();
  ({ ctx, page, errs } = await open([held('o1'), ...OWN], { tidy: 'off' }));
  const o1 = await cardOf(page, 'o1');
  ok(o1.forHelpers.do === 'brief' && !o1.forHelpers.templates.tidy, 'with "Leave my words" the helper goes straight to its brief, and has no tidy template');
  const ro = await tidy(page, 'o1', GOOD);
  ok(/turned tidy off/.test(ro.notes.join(' ')) && (await cardOf(page, 'o1')).title === SLOPPY.title, 'a tidy sent anyway is not taken');
  await ctx.close();
  ({ ctx, page, errs } = await open([held('s1'), ...OWN]));
  const base = (await cardOf(page, 's1')).updatedAt;
  await openCard(page, 's1'); await page.fill('#f-note', SLOPPY.note + ' Also check lot 88.'); await closeCard(page);
  const rs = await send(page, { from: 'Atlas', contract: 5, cards: [{ id: 's1', base, tidy: { ...GOOD, context: [...GOOD.context, 'Lot 88'] } }] });
  const s1 = await cardOf(page, 's1');
  ok(rs.outcome === 'held for the person' && /You changed this card after Atlas read it/.test(rs.held[0].why) && s1.title === SLOPPY.title, 'a tidy made from words the person has since changed waits for them, even when tidies land by themselves', rs.outcome + ' ' + JSON.stringify(rs.held));
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- steps: drag, keys, reword
await section('Steps move by drag and by key, and their words can be changed', async () => {
  const { ctx, page, errs } = await open([card('d1', { title: 'Reorder me', steps: [{ t: 'Alpha step' }, { t: 'Bravo step', d: true, by: 'Atlas', at: iso(-1) }, { t: 'Charlie step' }, { t: 'Delta step' }] })]);
  await openCard(page, 'd1'); await page.locator('#f-step').scrollIntoViewIfNeeded(); await sleep(250);
  const grips = page.locator('#steps .step .grip');
  ok(await grips.count() === 4 && await grips.first().evaluate(e => getComputedStyle(e).touchAction) === 'none', 'every step has a grip, and a finger on it drags the step, not the page');
  const drag = async (from, to, above) => { const a = await grips.nth(from).boundingBox(), b = await grips.nth(to).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + (to > from ? 12 : -12), { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + (above ? -14 : 14), { steps: 8 }); };
  await drag(3, 0, true);
  ok(await page.locator('#steps .step.dragging').count() === 1 && await page.locator('#steps.sorting').count() === 1, 'while dragged, the step is lifted and the others make room');
  await page.mouse.up(); await sleep(300);
  ok((await stepsIn(page)).join() === 'Delta step,Alpha step,Bravo step,Charlie step', 'dropping the last step above the first makes it the first', (await stepsIn(page)).join());
  await drag(0, 2, false); await page.mouse.up(); await sleep(300);
  ok((await stepsIn(page)).join() === 'Alpha step,Bravo step,Delta step,Charlie step', 'dragging down works the same way', (await stepsIn(page)).join());
  let c = await cardOf(page, 'd1');
  ok(c.steps.map(s => s.t).join() === 'Alpha step,Bravo step,Delta step,Charlie step', 'the new order is saved on the card');
  ok(c.steps[1].d && c.steps[1].by === 'Atlas' && c.steps.filter(s => s.d).length === 1, 'a ticked step keeps its tick and who ticked it when it moves');
  const g0 = await grips.nth(0).boundingBox(); await page.mouse.move(g0.x + 10, g0.y + 14); await page.mouse.down(); await page.mouse.move(g0.x + 10, g0.y + 15); await page.mouse.up(); await sleep(200);
  ok((await stepsIn(page)).join() === 'Alpha step,Bravo step,Delta step,Charlie step', 'a press on the grip without a drag moves nothing');
  await grips.nth(3).focus(); await page.keyboard.press('ArrowUp'); await sleep(200);
  ok((await stepsIn(page)).join() === 'Alpha step,Bravo step,Charlie step,Delta step' && await page.evaluate(() => document.activeElement === document.querySelectorAll('#steps .step .grip')[2]), 'the up arrow on a grip moves the step up, and the focus goes with it', (await stepsIn(page)).join());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await sleep(200);
  ok((await stepsIn(page)).join() === 'Alpha step,Bravo step,Delta step,Charlie step', 'the down arrow moves it down and stops at the end', (await stepsIn(page)).join());
  // a finger: the same code path, driven by touch pointer events
  await page.evaluate(() => { const li = document.querySelectorAll('#steps .step'), g = li[0].querySelector('.grip'), r = g.getBoundingClientRect(), t = li[3].getBoundingClientRect(); const ev = (type, y) => g.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + 8, clientY: y, button: 0 }));
    ev('pointerdown', r.top + 10); ev('pointermove', r.top + 40); ev('pointermove', t.bottom + 6); ev('pointerup', t.bottom + 6); });
  await sleep(300);
  ok((await stepsIn(page)).join() === 'Bravo step,Delta step,Charlie step,Alpha step', 'a touch drag moves a step too', (await stepsIn(page)).join());
  await page.locator('#steps .step .st-t').nth(1).click(); await page.waitForSelector('#steps .st-in');
  await page.keyboard.press('Control+A'); await page.keyboard.type('Delta step, twice'); await page.keyboard.press('Enter'); await sleep(250);
  ok((await stepsIn(page))[1] === 'Delta step, twice' && (await cardOf(page, 'd1')).steps[1].t === 'Delta step, twice', 'a click on a step\'s words opens them for editing, and Enter saves');
  await page.locator('#steps .step .st-t').nth(2).click(); await page.waitForSelector('#steps .st-in'); await page.keyboard.press('Control+A'); await page.keyboard.type('thrown away'); await page.keyboard.press('Escape'); await sleep(250);
  ok((await stepsIn(page))[2] === 'Charlie step' && await page.locator('#sheet.open').count() === 1, 'Escape leaves the words as they were and keeps the card open');
  await page.locator('#steps .step .st-t').nth(2).click(); await page.waitForSelector('#steps .st-in'); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await sleep(250);
  ok((await stepsIn(page)).length === 4 && (await stepsIn(page))[2] === 'Charlie step', 'emptied words do not remove the step');
  c = await cardOf(page, 'd1');
  ok(c.steps[0].d && c.steps[0].by === 'Atlas', 'the tick survived every move');
  await closeCard(page);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- what the board learns
await section('Steps keep a work order, and ready-made steps drop in', async () => {
  const S3 = [{ t: 'Pull the defect log' }, { t: 'Chart leaks by cause' }, { t: 'Send the report to QA' }];
  const { ctx, page, errs } = await open([card('o1', { steps: S3 }), card('o2', { steps: S3 }), card('o3', { steps: S3, status: 'waiting' }),
    card('o4', { owner: 'ai', who: 'Atlas', status: 'doing', note: 'Goal: Find the cause.\nDone when:\n- Named', tidy: null, steps: S3 }), card('o5', { type: 'decision' }), ...OWN]);
  const ph = t => page.evaluate(t => WorkKanban.steps.phase(t), t);
  ok(await ph('Pull the log') === 1 && await ph('Chart it') === 2 && await ph('Draft a follow-up email') === 3 && await ph('Get approval') === 4 && await ph('Send the report') === 5 && await ph('Check back if there is no reply') === 6 && await ph('File it') === 7 && await ph('Zzz') === -1,
    'each step has a stage from its first words: gather, check, make, review, send, follow up, close');
  const sorted = await page.evaluate(() => WorkKanban.steps.sort([{ t: 'Send it', d: false }, { t: 'Done late', d: true, at: '2026-12-02T10:00:00Z' }, { t: 'Pull it by 12/15', d: false }, { t: 'Pull it by 12/01', d: false }, { t: 'Done early', d: true, at: '2026-12-01T10:00:00Z' }]).map(s => s.t));
  ok(sorted.join('|') === 'Done early|Done late|Pull it by 12/01|Pull it by 12/15|Send it', 'a full sort: done steps by when they were done, then open steps by stage, earlier dates first', sorted);
  const kept = await page.evaluate(() => WorkKanban.steps.place([], [{ t: 'Send it' }, { t: 'Pull it' }, { t: 'Chart it' }, { t: 'File it' }]).map(s => s.t));
  ok(kept.join('|') === 'Send it|Pull it|Chart it|File it', 'a whole new layout is left as it was laid out');
  await openCard(page, 'o1');
  await page.locator('#steps .step .tick').nth(1).click(); await sleep(350);
  ok((await stepsIn(page)).join('|') === 'Chart leaks by cause|Pull the defect log|Send the report to QA', 'a ticked step moves up to the done steps', await stepsIn(page));
  await page.locator('#steps .step .tick').nth(2).click(); await sleep(350);
  ok((await stepsIn(page)).join('|') === 'Chart leaks by cause|Send the report to QA|Pull the defect log', 'the next one ticked goes below it: done steps read in the order they were done', await stepsIn(page));
  await page.locator('#steps .step .tick').nth(0).click(); await sleep(350);
  ok((await stepsIn(page)).join('|') === 'Send the report to QA|Pull the defect log|Chart leaks by cause', 'a step opened again goes back to its place in the work', await stepsIn(page));
  await page.fill('.addstep input', 'Compare with last month'); await page.keyboard.press('Enter'); await sleep(300);
  await page.fill('.addstep input', 'Zzz something odd'); await page.keyboard.press('Enter'); await sleep(300);
  ok((await stepsIn(page)).join('|') === 'Send the report to QA|Pull the defect log|Chart leaks by cause|Compare with last month|Zzz something odd', 'a typed step goes after the last step of its stage, and one the board cannot place goes to the end', await stepsIn(page));
  await closeCard(page);
  // By hand
  await openCard(page, 'o2');
  ok(await page.locator('#steps-sort').count() === 0 && await page.locator('#kit-btn').isVisible(), 'a list already in order shows no Sort button');
  await page.locator('#steps .step .grip').first().focus(); await page.keyboard.press('ArrowDown'); await sleep(300);
  let c = await cardOf(page, 'o2');
  ok(c.crew && c.crew.so === 1 && await page.locator('#steps-pin').isVisible() && await page.locator('#steps-sort').isVisible(), 'moving a step by hand pins the card to the person\'s order, and says so', c.crew);
  await page.locator('#steps .step .tick').nth(2).click(); await sleep(350);
  ok((await stepsIn(page)).join('|') === 'Chart leaks by cause|Pull the defect log|Send the report to QA', 'on a pinned card a ticked step stays where it is', await stepsIn(page));
  await page.click('#steps-sort'); await sleep(350);
  c = await cardOf(page, 'o2');
  ok((await stepsIn(page)).join('|') === 'Send the report to QA|Pull the defect log|Chart leaks by cause' && !(c.crew && c.crew.so) && await page.locator('#steps-sort').count() === 0, 'Sort steps puts the list in order and lifts the pin', await stepsIn(page));
  await closeCard(page);
  // Ready-made steps
  await openCard(page, 'o3');
  await page.click('#kit-btn'); await sleep(250);
  ok((await page.locator('#kit .kit-g .lab').first().innerText()) === 'Follow up' && await page.locator('#kit .kit-c').count() >= 18, 'ready-made steps open in groups, and a card that waits on someone starts with Follow up');
  await page.locator('#kit .kit-c', { hasText: 'By email' }).click(); await sleep(350);
  c = await cardOf(page, 'o3');
  ok(c.steps.map(s => s.t).join('|') === 'Pull the defect log|Chart leaks by cause|Draft a follow-up email|Send the report to QA|Send the follow-up email' && !c.steps.some(s => s.w), 'one tap adds both steps, each in its place: the draft before the sending', c.steps.map(s => s.t));
  await page.locator('#kit .kit-c', { hasText: 'By email' }).click(); await sleep(300);
  ok((await cardOf(page, 'o3')).steps.length === 5, 'the same entry is not added twice');
  // Headless Chrome does not start a native drag from a mouse it fakes, so the drag events are sent as the browser would.
  const dropped = await page.evaluate(() => {
    const chip = [...document.querySelectorAll('#kit .kit-c')].find(x => x.textContent === 'Lessons'), row = document.querySelectorAll('#steps .step')[1], r = row.getBoundingClientRect(), dt = new DataTransfer();
    chip.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 40, clientY: r.top + 4 }); row.dispatchEvent(over);
    row.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 40, clientY: r.top + 4 }));
    return [chip.draggable, over.defaultPrevented, dt.getData('text/plain')];
  }); await sleep(400);
  ok(dropped[0] === true && dropped[1] === true && (await stepsIn(page))[1] === 'Write down what was learned' && (await stepsIn(page)).length === 6, 'an entry dragged onto the list lands on the row it was dropped on', JSON.stringify([dropped, await stepsIn(page)]));
  await closeCard(page);
  await openCard(page, 'o4'); await page.click('#kit-btn'); await sleep(250);
  await page.locator('#kit .kit-c', { hasText: 'Get approval' }).click(); await sleep(350);
  c = await cardOf(page, 'o4');
  ok(c.steps.find(s => s.t === 'Get approval').w === 'you' && !c.steps.find(s => s.t === 'Summarise what needs approval').w, 'on a helper\'s card the approval is the person\'s step and the summary is the helper\'s', c.steps);
  await closeCard(page);
  await openCard(page, 'o5'); await page.click('#kit-btn'); await sleep(250);
  ok((await page.locator('#kit .kit-g .lab').first().innerText()) === 'Decide', 'a decision card starts with Decide');
  await closeCard(page);
  // The person's own habit: three hand-made orders teach the board where a first word goes.
  ok(await ph('Email the lab') === 5, 'before any habit, "Email" is a sending step');
  for (let i = 0; i < 3; i++) await page.evaluate(() => WorkKanban.steps.learn([{ t: 'Email the lab' }, { t: 'Pull the log' }, { t: 'Chart it' }, { t: 'Zzz the thing' }]));
  ok(await ph('Email the supplier') === 0 && await ph('Zzz it again') === 7, 'after the person put "Email" first three times it goes first, and a word the table did not know gets a place', [await ph('Email the supplier'), await ph('Zzz it again')]);
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem('wk-order-v1')))).n >= 4 && !JSON.stringify(await board(page)).includes('wk-order'), 'hand moves in the editor were counted too, and the habit stays in this browser');
  await page.click('#set-btn'); await page.waitForSelector('#set-newowner'); await page.locator('#set-newowner button', { hasText: 'My helpers' }).click(); await sleep(250);
  ok(/learned where you put steps/.test(await page.locator('#order-learned').innerText()), 'settings say what was learned');
  await page.click('#order-forget'); await sleep(250); await page.keyboard.press('Escape'); await sleep(400);
  ok(await ph('Email the supplier') === 5, 'Forget my step order puts the table back');
  await page.click('#new-top'); await page.waitForSelector('#f-title'); await sleep(300);
  await page.fill('#f-title', 'Card for the helpers'); await page.click('#acts .btn.primary'); await sleep(500);
  const made = (await board(page)).cards.find(x => x.title === 'Card for the helpers');
  ok(made && made.owner === 'ai' && !made.who, 'with "My helpers" a new card starts with the helpers, open for the first one to take', made && [made.owner, made.who]);
  // A helper's tick settles too, and the setting turns it all off.
  c = await cardOf(page, 'o4');
  await send(page, { from: 'Atlas', contract: 6, cards: [{ id: 'o4', base: c.updatedAt, tickSteps: ['Chart leaks by cause'], noteBy: 'Atlas' }] });
  c = await cardOf(page, 'o4');
  ok(c.steps[0].t === 'Chart leaks by cause' && c.steps[0].d, 'a step a helper ticks moves up the same way', c.steps.map(s => s.t));
  await page.click('#set-btn'); await page.waitForSelector('#set-steps-sec'); await page.locator('#set-order button', { hasText: 'Leave my order' }).click(); await sleep(250); await page.keyboard.press('Escape'); await sleep(400);
  await openCard(page, 'o5'); await page.fill('.addstep input', 'Send it'); await page.keyboard.press('Enter'); await sleep(250); await page.fill('.addstep input', 'Pull it'); await page.keyboard.press('Enter'); await sleep(250);
  await page.locator('#steps .step .tick').nth(1).click(); await sleep(300);
  ok((await stepsIn(page)).join('|') === 'Send it|Pull it', 'with "Leave my order" nothing moves');
  await closeCard(page);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('The board learns how the person lays out steps', async () => {
  const { ctx, page, errs } = await open([held('c1'), held('c2', { title: 'second leak card line 3', note: 'look at 12 leaks on line 3' }), ...OWN, card('one', { title: 'One step only', steps: [{ t: 'Do it' }] }),
    card('helpers', { title: 'A helper wrote these', by: 'ai', steps: [{ t: 'Step by a helper' }, { t: 'Another one' }] })]);
  let st = await page.evaluate(() => WorkKanban.stepStyle());
  ok(st.layouts.length === 5 && st.layouts.every(x => x.src === 'own'), 'on first run it learns from the five cards the person wrote with two steps or more, and from no other', st.layouts.length + '');
  ok(st.numbers.lo === 3 && st.numbers.hi === 4 && st.numbers.words === 4 && !st.numbers.period, 'it knows they write 3 to 4 steps of about 4 words, with no period', JSON.stringify(st.numbers));
  ok(st.numbers.starts.slice(0, 3).join() === 'Check,Send,Pull' && st.numbers.opens[0] === 'Pull' && st.numbers.closes[0] === 'Send', 'that their steps start with Check, Send and Pull, the first with Pull and the last with Send', JSON.stringify(st.numbers));
  let fh = (await board(page)).forHelpers;
  ok(fh.stepStyle && fh.stepStyle.say[0] === 'The person writes 3 to 4 steps on a card, about 4 words each.' && fh.stepStyle.steps.from === 3 && fh.stepStyle.steps.to === 4 && fh.stepStyle.examples.length === 3 && !fh.stepStyle.lessons, 'board.json tells helpers the same, with three of the person\'s cards as examples', JSON.stringify(fh.stepStyle).slice(0, 200));
  const like = (await cardOf(page, 'c1')).forHelpers.stepsLike.map(x => x.title);
  ok(like[0] === 'Torque tool calibration' && like.includes('Leak rework plan'), 'the examples on a card are the person\'s closest cards: the one about the torque tool first, for a card that names it', like.join(' | '));
  // the helper lays out steps, and the person changes them
  await tidy(page, 'c1', { ...GOOD, steps: ['Pull the 30-day defect log', 'Schedule a meeting with the team', 'Chart leaks by cause', 'Check the torque tool with Sam', 'Send the report to QA'] });
  await openCard(page, 'c1'); await page.locator('#f-step').scrollIntoViewIfNeeded(); await sleep(250);
  await page.locator('#steps .step', { hasText: 'Schedule a meeting' }).locator('.rm').click(); await sleep(150);
  await page.locator('#steps .step .st-t', { hasText: 'Chart leaks by cause' }).click(); await page.keyboard.press('Control+A'); await page.keyboard.type('Chart leaks by cause and by shift'); await page.keyboard.press('Enter'); await sleep(200);
  await page.fill('#f-step', 'Tell Sam what was found'); await page.keyboard.press('Enter'); await sleep(150);
  const g = page.locator('#steps .step .grip'); await g.nth(2).focus(); await page.keyboard.press('ArrowUp'); await sleep(150);
  ok((await stepsIn(page)).join('|') === 'Pull the 30-day defect log|Check the torque tool with Sam|Chart leaks by cause and by shift|Send the report to QA|Tell Sam what was found', 'the person removes a step, rewords one, adds one and moves one', (await stepsIn(page)).join('|'));
  await closeCard(page);
  st = await page.evaluate(() => WorkKanban.stepStyle());
  const kinds = st.changes.map(c => c.k).sort().join();
  ok(kinds === 'add,cut,move,word', 'closing the card records four changes: one of each kind', JSON.stringify(st.changes.map(c => c.say)));
  const says = st.changes.map(c => c.say);
  ok(says.includes('You removed the step "Schedule a meeting with the team".') && says.includes('You changed "Chart leaks by cause" to "Chart leaks by cause and by shift".') && says.includes('You added the step "Tell Sam what was found" at the end.') && says.some(s => /^You moved "Check the torque tool with Sam" before "Chart leaks by cause and by shift"\.$/.test(s)), 'each one is said in plain words', JSON.stringify(says));
  fh = (await board(page)).forHelpers;
  ok(fh.stepStyle.lessons.length === 4 && fh.stepStyle.lessons.every(l => /^The person /.test(l)) && fh.stepStyle.lessons.includes('The person removed the step "Schedule a meeting with the team".') && fh.stepStyle.learnedFrom.changes === 4, 'the next helper reads them as lessons at the top of board.json', JSON.stringify(fh.stepStyle.lessons));
  ok(st.layouts.find(x => x.id === 'c1').src === 'fixed' && st.layouts.find(x => x.id === 'c1').steps.length === 5, 'and the layout the person left becomes one of their examples');
  ok((await cardOf(page, 'c2')).forHelpers.stepsLike[0].title === GOOD.title, 'for the next card about leaks, that corrected layout is the first example', JSON.stringify((await cardOf(page, 'c2')).forHelpers.stepsLike.map(x => x.title)));
  // ticking is not a change to the layout
  await openCard(page, 'p1'); await page.locator('#f-step').scrollIntoViewIfNeeded(); await page.locator('#steps .step .tick').first().click(); await sleep(150); await closeCard(page);
  ok((await page.evaluate(() => WorkKanban.stepStyle())).changes.length === 4, 'ticking a step teaches nothing');
  // a new card of the person's own
  await page.click('#new-top'); await page.waitForSelector('#f-title'); await sleep(450);
  await page.fill('#f-title', 'Weekly scrap review'); for (const s of ['Pull the scrap report', 'Check the top three causes', 'Send the notes to the lead']) { await page.fill('#f-step', s); await page.keyboard.press('Enter'); }
  await page.locator('#acts button', { hasText: 'Create card' }).click(); await sleep(500);
  st = await page.evaluate(() => WorkKanban.stepStyle());
  ok(st.layouts.some(x => x.title === 'Weekly scrap review' && x.src === 'own' && x.steps.length === 3), 'a new card the person writes with steps is learned from at once', st.layouts.map(x => x.title).join(' | '));
  // finishing: was the helper's layout kept as written?
  await tidy(page, 'c2', { title: 'Check the 12 leaks on line 3', goal: 'Look at the 12 leaks on line 3.', context: ['12 leaks on line 3'], doneWhen: ['Each leak has a cause'], steps: ['Pull the leak list', 'Check each leak', 'Send the causes to QA'] });
  const finish = id => page.evaluate(id => { const c = WorkKanban.board().cards.find(x => x.id === id); return WorkKanban.applyUpdate({ from: 'Atlas', contract: 5, cards: [{ id, base: c.updatedAt, status: 'done', tickSteps: c.steps.map(s => s.t) }] }).report.outcome; }, id);
  await finish('c1'); await finish('c2'); await sleep(200);
  st = await page.evaluate(() => WorkKanban.stepStyle());
  ok(st.tidied.done === 2 && st.tidied.changedByYou === 1, 'of two tidied cards that finished, it counts one the person changed and one they kept as written', JSON.stringify(st.tidied));
  await page.click('#set-btn'); await page.waitForSelector('#set-tidy-sec'); await sleep(300);
  const txt = (await page.locator('#set-tidy-sec').innerText()).replace(/\s+/g, ' ');
  ok(/Learned from \d+ cards of yours and 4 changes you made/.test(txt) && /You write 3 to \d steps on a card/.test(txt) && /Layouts you kept as the helper wrote them: 1 of 2\./.test(txt), 'Settings says what was learned, in the person\'s terms', txt.slice(0, 400));
  await page.locator('#style-fix summary').click();
  ok((await page.locator('#style-fix li').allTextContents()).includes('You removed the step "Schedule a meeting with the team".'), 'and lists what they changed');
  // keep it here
  await page.locator('#style-share button', { hasText: 'Keep it here' }).click(); await sleep(300);
  fh = (await board(page)).forHelpers;
  ok(!fh.stepStyle && (await board(page)).cards.every(c => !c.forHelpers.stepsLike), 'with "Keep it here", nothing about the person\'s steps is written to board.json');
  await page.locator('#style-share button', { hasText: 'Tell them' }).click(); await sleep(200);
  await page.click('#style-forget'); await sleep(200);
  ok((await page.evaluate(() => WorkKanban.stepStyle())).layouts.length > 0, 'one tap on "Forget what was learned" forgets nothing');
  await page.click('#style-forget'); await sleep(300); st = await page.evaluate(() => WorkKanban.stepStyle());
  ok(st.layouts.length === 0 && st.changes.length === 0 && st.tidied.done === 0 && !(await board(page)).forHelpers.stepStyle, 'the second tap forgets it all, and helpers are told nothing');
  await page.reload(); await page.waitForSelector('.card'); await sleep(350);
  ok((await page.evaluate(() => WorkKanban.stepStyle())).layouts.length === 0, 'and it stays forgotten after a reload, until the person writes steps again');
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

await section('A layout far from the person\'s gets advice, and still lands', async () => {
  const { ctx, page, errs } = await open([held('c1'), ...OWN]);
  const many = Array.from({ length: 9 }, (_, i) => 'Carefully review and then double check every single item number ' + (i + 1) + ' on the long list');
  const r = await tidy(page, 'c1', { ...GOOD, steps: many }), c = await cardOf(page, 'c1'), said = r.notes.join(' ');
  ok(r.outcome === 'applied' && c.steps.length === 9, 'a tidy with nine long steps lands');
  ok(/S4: The person lays out 3 to 4 steps on a card\. You sent 9\./.test(said) && /S5: The person's steps are about 4 words\. Yours are about \d+\./.test(said), 'and its result says how the person does it: S4 for the count, S5 for the length', said);
  ok(errs.length === 0, 'no script errors', errs.join(' ; '));
  await ctx.close();
});

// ---------------------------------------------------------------- sideways scroll
await section('A sideways swipe on a touchpad scrolls the board', async () => {
  const many = Array.from({ length: 30 }, (_, i) => card('n' + i, { title: 'Up next card ' + i, order: i * 16 }));
  for (const look of ['classic', 'glass', 'pane', 'arcade']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(([c, l]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-look', l); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 })); localStorage.setItem('wk-cards-v1', c); }, [JSON.stringify(many), look]);
    const page = await ctx.newPage(); await page.goto(BASE + '/index.html'); await page.waitForSelector('.card'); await sleep(500);
    const spots = await page.evaluate(() => { const r = e => e.getBoundingClientRect(), col = document.querySelector('.col[data-col="next"]') || document.querySelectorAll('.col')[1], ls = col.querySelector('.col-list'), cd = col.querySelector('.card'), bd = document.querySelector('.board');
      return { wide: bd.scrollWidth - bd.clientWidth, look: document.documentElement.dataset.look || 'classic', lane: [r(ls).left + r(ls).width / 2, r(ls).bottom - 30], card: [r(cd).left + r(cd).width / 2, r(cd).top + r(cd).height / 2], header: [r(col).left + 60, r(col).top + 20] }; });
    const left = () => page.evaluate(() => Math.round(document.querySelector('.board').scrollLeft));
    const out = {};
    for (const k of ['lane', 'card', 'header']) { await page.evaluate(() => { document.querySelector('.board').scrollLeft = 0; }); await sleep(120); await page.mouse.move(...spots[k]); await page.mouse.wheel(260, 0); await sleep(450); out[k] = await left(); }
    ok(spots.wide > 200 && out.lane === 260 && out.card === 260 && out.header === 260, look + ': over a lane, over a card and over a lane header, the board scrolls sideways by the full swipe', JSON.stringify({ ...out, wide: spots.wide, look: spots.look }));
    await page.evaluate(() => { document.querySelector('.board').scrollLeft = 0; }); await sleep(120);
    await page.mouse.move(...spots.card); await page.mouse.wheel(0, 300); await sleep(450);
    const v = await page.evaluate(() => { const col = document.querySelector('.col[data-col="next"]') || document.querySelectorAll('.col')[1]; return [Math.round(col.querySelector('.col-list').scrollTop), Math.round(document.querySelector('.board').scrollLeft), Math.round(window.scrollY)]; });
    ok(v[0] === 300 && v[1] === 0 && v[2] === 0, look + ': an up and down swipe still scrolls the lane, and only the lane', JSON.stringify(v));
    await ctx.close();
  }
});

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
