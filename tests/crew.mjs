// The crew: reliable work from helpers that are not.
//   node tests/crew.mjs
// A helper gets a step wrong some of the time. These checks hold the board to how it deals with that: several helpers
// draft the steps and the board keeps what most agree on, a helper only closes its own steps, another helper checks
// each closed step and most votes decide, the card stops at a step that is the person's, and each helper's record
// sets how many votes a card gets and how closely the person looks.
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

const REV = 6;
const iso = d => new Date(Date.now() + d * 864e5).toISOString();
const card = (id, o) => ({ id, order: 16, createdAt: iso(-5), updatedAt: iso(-1), by: 'you', owner: 'you', who: '', area: 'projects', type: 'action', status: 'next', title: 'Card ' + id, note: '', steps: [], ...o });
const SHAPED = { note: 'Goal: Prepare the audit pack.\nDone when:\n- The pack is sent', tidy: null };
const held = (id, o) => card(id, { owner: 'ai', who: 'Atlas', status: 'doing', title: 'Prepare the audit pack', ...SHAPED, ...o });
async function open(cards, cfg, store) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(([c, g, st]) => { if (localStorage.getItem('wk-seeded')) return; localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1, ...g })); localStorage.setItem('wk-cards-v1', c); for (const k in st) localStorage.setItem(k, JSON.stringify(st[k])); },
    [JSON.stringify(cards), cfg || {}, store || {}]);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/index.html'); await page.waitForSelector('.card'); await sleep(350);
  return { ctx, page, errs };
}
const board = page => page.evaluate(() => WorkKanban.board());
const cardOf = async (page, id) => (await board(page)).cards.find(c => c.id === id);
const send = (page, o) => page.evaluate(o => WorkKanban.applyUpdate(o).report, { contract: REV, ...o });
const one = async (page, from, id, o, base) => { const c = await cardOf(page, id); return send(page, { from, cards: [{ id, ...(base ? { base: c.updatedAt } : {}), ...o }] }); };
const seen = async (page, names) => { for (const n of names) await send(page, { from: n, activity: [{ state: 'idle' }] }); };
const said = r => JSON.stringify([r.applied || [], r.notes || [], r.held || [], r.refused || []]);
const section = async (name, fn) => { console.log('\n' + name); try { await fn(); } catch (e) { fail++; console.log('  CRASH ' + String((e && e.message) || e).split('\n')[0]); } };
const openCard = async (page, id) => { await page.evaluate(id => document.querySelector('.card[data-id="' + id + '"]').click(), id); await page.waitForSelector('#f-title'); await sleep(450); };
const closeCard = async page => { await page.keyboard.press('Escape'); await sleep(450); };
const record = page => page.evaluate(() => WorkKanban.crew.record());
const stepsOf = c => c.steps.map(s => s.t);

// ---------------------------------------------------------------- the arithmetic
await section('How many votes: the arithmetic of a majority', async () => {
  const { ctx, page, errs } = await open([card('a')]);
  const w = (n, e) => page.evaluate(([n, e]) => WorkKanban.crew.wrong(n, e), [n, e]);
  ok(Math.abs(await w(3, 0.1) - 0.028) < 1e-9, 'three helpers, each wrong 10 % of the time: most are wrong 2.8 % of the time', await w(3, 0.1));
  ok(Math.abs(await w(5, 0.1) - 0.00856) < 1e-9, 'five helpers at 10 %: 0.856 %');
  ok(Math.abs(await w(3, 0.5) - 0.5) < 1e-12 && await w(3, 0.6) > 0.6, 'at 50 % a vote changes nothing, and past it a vote makes things worse');
  ok(await w(1, 0.2) === 0.2, 'one helper is its own error rate');
  let v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.n === 1 && v.have === 1 && Math.abs(v.e - 0.1) < 1e-9, 'with no record the board starts from 1 wrong step in 10, and with no helper seen a card gets one vote', v);
  await seen(page, ['Atlas', 'Vega']); v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.n === 2 && v.want === 3, 'two helpers seen: three votes are wanted, so each step gets a second check', v);
  await seen(page, ['Orion']); v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.n === 3 && !v.human, 'three helpers seen: three votes', v);
  await page.evaluate(() => { localStorage.setItem('wk-crew-v1', JSON.stringify({ v: 1, h: { atlas: { name: 'Atlas', st: 190, df: 2, lots: '', insp: 'normal' } } })); });
  await page.reload(); await page.waitForSelector('.card'); await sleep(300);
  v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.want === 1 && Math.abs(v.e - 3 / 200) < 1e-9, 'a clean record (2 misses in 190 steps) earns one vote', v);
  await page.evaluate(() => { localStorage.setItem('wk-crew-v1', JSON.stringify({ v: 1, h: { atlas: { name: 'Atlas', st: 90, df: 29, lots: '', insp: 'normal' } } })); });
  await page.reload(); await page.waitForSelector('.card'); await sleep(300);
  v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.want === 5 && v.human === true && Math.abs(v.e - 0.3) < 1e-9, 'at 30 % wrong even five votes miss the target, so the person is put in the loop', v);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

// ---------------------------------------------------------------- drafts
const D1 = ['Pull the 30-day defect log', 'Chart leaks by cause', 'Check the torque tool with Sam', { t: 'Approve the containment plan', for: 'person' }, 'Send the report to QA'];
const D2 = ['Pull the defect log for 30 days', 'Chart the leaks by cause', 'Interview the night shift', 'Person: approve the containment plan', 'Send the report to QA'];
const D3 = ['Pull the 30-day defect log', 'Chart leaks by cause', 'Check the torque tool', 'Send the report to QA'];
await section('One helper: its draft lands as a draft', async () => {
  const { ctx, page, errs } = await open([card('n1', { title: 'Find the cause of the seal leaks on line 2' }), card('s1', { steps: [{ t: 'Pull the log' }] }), card('dn', { status: 'done' })]);
  let c = await cardOf(page, 'n1');
  ok(!c.forHelpers.crew, 'with no helper seen yet, a new card asks nobody for a draft');
  await seen(page, ['Atlas']); c = await cardOf(page, 'n1');
  ok(c.forHelpers.crew && c.forHelpers.crew.any.do === 'draft' && c.forHelpers.crew.any.need === 1 && c.forHelpers.templates.draft.contract === REV, 'a card the person created with no steps asks for a draft, with a template', c.forHelpers.crew);
  ok(c.owner === 'you' && (!c.forHelpers.do || c.forHelpers.do === 'none'), 'the card is still the person\'s: its own move stays "none"', c.forHelpers.do);
  const b = await board(page);
  ok(b.forHelpers.crewWork && b.forHelpers.crewWork.any.some(x => x.id === 'n1' && x.do === 'draft') && b.forHelpers.moves.draft && b.forHelpers.moves.claim && b.forHelpers.moves.verify, 'the top of board.json lists the crew work and names the three new moves');
  ok(!(await cardOf(page, 's1')).forHelpers.crew && !(await cardOf(page, 'dn')).forHelpers.crew, 'a card with steps and a done card ask for none');
  let r = await one(page, 'Atlas', 'n1', { draftSteps: [] });
  ok(/S1/.test(said(r)) && !(await cardOf(page, 'n1')).steps.length, 'an empty draft is not taken', said(r));
  r = await one(page, 'Atlas', 'n1', { draftSteps: ['Pull the log', 'Chart every leak by cause and by shift and by station and by operator and by seal lot and by torque tool and by week, then compare each chart with last year'] });
  ok(/S2/.test(said(r)), 'a step past 140 characters is not taken', said(r));
  r = await one(page, 'Atlas', 'n1', { draftSteps: D1, status: 'doing', who: 'Atlas' });
  c = await cardOf(page, 'n1');
  ok(c.steps.length === 5 && c.steps.every(s => s.dr === 1 && !s.d), 'the draft lands at once: 5 steps, each marked as a draft', said(r));
  ok(c.steps[3].w === 'you' && c.steps.filter(s => s.w).length === 1, 'the step marked for the person is the person\'s', c.steps[3]);
  ok(c.owner === 'you' && c.status === 'next' && !c.who, 'nothing else on the person\'s card moved: owner, lane and holder are as they were', [c.owner, c.status, c.who]);
  ok(c.crew && c.crew.by[0] === 'Atlas' && c.crew.k === 1, 'the card says who drafted', c.crew);
  r = await one(page, 'Atlas', 'n1', { draftSteps: D3 });
  ok(/has its steps already/.test(said(r)) && (await cardOf(page, 'n1')).steps.length === 5, 'a second draft is left out', said(r));
  await openCard(page, 'n1');
  ok(/Atlas drafted these steps/.test(await page.locator('#draft-say').innerText()) && await page.locator('#steps .step.dr').count() === 5, 'the open card says the steps are Atlas\'s draft');
  await page.click('#draft-keep'); await sleep(250);
  ok(await page.locator('#draft-sec').isHidden() && (await cardOf(page, 'n1')).steps.every(s => !s.dr) && (await cardOf(page, 'n1')).steps.length === 5, '"Keep them" makes them the person\'s steps');
  await closeCard(page);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Three helpers: the board keeps what most drafts agree on', async () => {
  const { ctx, page, errs } = await open([card('n1', { title: 'Find the cause of the seal leaks on line 2' }), card('n2', { title: 'Plan the gauge study' }), card('n3', { title: 'Sort the scrap list' })], {},
    { 'wk-crew-v1': { v: 1, h: { orion: { name: 'Orion', st: 40, df: 0, lots: '', insp: 'normal' }, vega: { name: 'Vega', st: 40, df: 12, lots: '', insp: 'normal' } } } });
  await seen(page, ['Atlas', 'Vega', 'Orion']);
  let r = await one(page, 'Atlas', 'n1', { draftSteps: D1 });
  ok(/waits for 2 more/.test(said(r)) && !(await cardOf(page, 'n1')).steps.length, 'the first draft waits for two more', said(r));
  let c = await cardOf(page, 'n1');
  ok(c.forHelpers.crew.any.got.join() === 'Atlas' && c.forHelpers.crew.any.need === 3, 'the card tells the others who has drafted', c.forHelpers.crew.any);
  r = await one(page, 'Atlas', 'n1', { draftSteps: D3 });
  ok(/one draft only/.test(said(r)), 'the same helper cannot vote twice', said(r));
  await one(page, 'Vega', 'n1', { draftSteps: D2 });
  r = await one(page, 'Orion', 'n1', { draftSteps: D3 });
  c = await cardOf(page, 'n1');
  ok(stepsOf(c).join('|') === 'Pull the 30-day defect log|Chart leaks by cause|Check the torque tool|Approve the containment plan|Send the report to QA', 'five steps stay: each one most drafts have, in the order the drafts gave', stepsOf(c));
  ok(c.steps[2].t === 'Check the torque tool', 'a step is worded as the helper with the best record wrote it (Orion)', c.steps[2].t);
  ok(c.steps[3].w === 'you', 'two of three drafts said the approval is the person\'s, so it is');
  ok(c.crew.cut.join() === 'Interview the night shift' && c.crew.k === 3 && c.crew.by[0] === 'Orion', 'the step only one draft had is left out and kept on record', c.crew);
  await openCard(page, 'n1');
  ok(/most of the 3 drafts agree/.test(await page.locator('#draft-say').innerText()) && /1 step only one draft had/.test(await page.locator('#draft-cut summary').innerText()), 'the open card says how the steps were chosen and what was left out');
  await page.click('#draft-drop'); await sleep(250);
  ok(!(await cardOf(page, 'n1')).steps.length, '"Remove them" clears the draft');
  await closeCard(page);
  ok(!(await cardOf(page, 'n1')).forHelpers.crew, 'a card whose draft the person removed does not ask again');
  // Drafts that do not agree at all, and a draft that waits too long.
  await one(page, 'Atlas', 'n2', { draftSteps: ['Book the lab'] }); await one(page, 'Vega', 'n2', { draftSteps: ['Order ten parts'] }); await one(page, 'Orion', 'n2', { draftSteps: ['Train three operators'] });
  c = await cardOf(page, 'n2');
  ok(stepsOf(c).join() === 'Train three operators' && /did not agree/.test(JSON.stringify(c.crew.talk)), 'three drafts with nothing in common: the best helper\'s draft stands and the card says so', c.crew);
  await one(page, 'Vega', 'n3', { draftSteps: ['Pull the scrap list', 'Sort it by cause'] });
  ok(await page.evaluate(() => WorkKanban.crew.tick(Date.now() + 9 * 60000)) === false && !(await cardOf(page, 'n3')).steps.length, 'one draft of three waits');
  ok(await page.evaluate(() => WorkKanban.crew.tick(Date.now() + 11 * 60000)) === true && (await cardOf(page, 'n3')).steps.length === 2, 'after ten minutes it lands alone, so an absent helper holds nothing up');
  const m = await page.evaluate(d => WorkKanban.crew.merge(d), [{ by: 'A', at: '1', s: [{ t: 'Pull the log' }, { t: 'Chart it' }] }, { by: 'B', at: '2', s: [{ t: 'Chart it' }, { t: 'Pull the log' }] }, { by: 'C', at: '3', s: [{ t: 'Pull the log' }, { t: 'Chart it' }, { t: 'Email Sam' }] }]);
  ok(m.steps.map(x => x.t).join() === 'Pull the log,Chart it' && m.cut.join() === 'Email Sam', 'order is the average place across the drafts', m);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Drafting can be turned off', async () => {
  const { ctx, page, errs } = await open([card('n1')], { draft: 'off' });
  await seen(page, ['Atlas']);
  ok(!(await cardOf(page, 'n1')).forHelpers.crew, 'with the setting off, no card asks for a draft');
  const r = await one(page, 'Atlas', 'n1', { draftSteps: D3 });
  ok(/turned step drafts off/.test(said(r)) && !(await cardOf(page, 'n1')).steps.length, 'and a draft sent anyway is left out', said(r));
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

// ---------------------------------------------------------------- who does which step
const STEPS4 = [{ t: 'Pull the open findings' }, { t: 'Check each owner' }, { t: 'Chart findings by area' }, { t: 'Send the pack to QA' }];
await section('Helpers split the steps and close only their own', async () => {
  const { ctx, page, errs } = await open([held('h1', { steps: STEPS4, agent: [{ t: iso(-1), by: 'Atlas', shape: 'brief', text: 'Goal: Prepare the pack.\nDone when:\n- Sent' }] }), card('p1', { steps: STEPS4 })]);
  await seen(page, ['Atlas', 'Vega', 'Orion']);
  let c = await cardOf(page, 'h1');
  ok(c.forHelpers.crew.any.do === 'claim' && c.forHelpers.crew.any.steps.length === 4 && c.forHelpers.crew.lead === 'Atlas' && c.forHelpers.templates.claim, 'a held card with free steps asks the other helpers to claim', c.forHelpers.crew);
  let r = await one(page, 'Vega', 'h1', { claimSteps: ['Check each owner', 'Chart findings by area', 'Send the pack to QA'], say: 'I have the owner list open.' });
  c = await cardOf(page, 'h1');
  ok(c.steps.filter(s => s.w === 'Vega').length === 2 && /your share/.test(said(r)), 'Vega gets a fair share, 2 of 4 with three helpers, and is told why not more', said(r));
  ok(c.crew.talk.some(x => x.by === 'Vega' && /owner list/.test(x.text)) && c.crew.n === 3, 'its line is in the crew talk, and the card now asks for three votes', c.crew);
  r = await one(page, 'Orion', 'h1', { claimSteps: ['Check each owner'] });
  ok(/is Vega's step/.test(said(r)), 'a claimed step cannot be claimed twice', said(r));
  r = await one(page, 'Orion', 'h1', { claimSteps: ['Nothing like this'] });
  ok(/No step is called/.test(said(r)), 'a step that does not exist is named in the result');
  r = await one(page, 'Vega', 'p1', { claimSteps: ['Check each owner'] });
  ok(/person owns this card/.test(said(r)) && !(await cardOf(page, 'p1')).steps.some(s => s.w), 'no step of a card the person owns can be claimed', said(r));
  c = await cardOf(page, 'h1');
  ok(c.forHelpers.nextStep === 'Pull the open findings' && c.forHelpers.crew.for.Vega.step === 'Check each owner', 'each helper is told its own next step', [c.forHelpers.nextStep, c.forHelpers.crew.for]);
  r = await one(page, 'Atlas', 'h1', { tickSteps: ['Pull the open findings', 'Check each owner'], addNote: 'ACK: Pulled 12 open findings from the tracker.\nEND', noteBy: 'Atlas' }, true);
  c = await cardOf(page, 'h1');
  ok(c.steps[0].d && c.steps[0].by === 'Atlas' && !c.steps[1].d && /Vega's step/.test(said(r)), 'the holder closes its own step, and a tick for Vega\'s step is left out', said(r));
  r = await one(page, 'Vega', 'h1', { tickSteps: ['Check each owner'], addNote: 'ACK: Each of the 12 findings has an owner.\nEND', noteBy: 'Vega' }, true);
  c = await cardOf(page, 'h1');
  ok(c.steps[1].d && c.steps[1].by === 'Vega' && c.who === 'Atlas' && c.agent.some(n => n.by === 'Vega'), 'Vega closes its step and files its note without holding the card', said(r));
  r = await one(page, 'Orion', 'h1', { tickSteps: ['Send the pack to QA'], noteBy: 'Orion' }, true);
  ok(!(await cardOf(page, 'h1')).steps[3].d && /not your step/.test(said(r)), 'a helper with no step on the card closes nothing, and is told to claim first', said(r));
  const rec = await record(page);
  ok(rec.atlas.st === 1 && rec.vega.st === 1 && !rec.orion, 'each closed step counts in its helper\'s record', rec);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('A tidy does not lay out steps the crew voted on', async () => {
  const SLOPPY = { title: 'leak thing line 2 asap', note: 'need to figure out why 56 seals leaked on line 2 in nov. Sam has the torque tool. see FN-2231 . report by 12/15, ask QA' };
  const GOOD = { title: 'Find the cause of the seal leaks on line 2', goal: 'Find why 56 seals leaked on line 2 in November and stop it.', context: ['56 seals leaked on line 2 in Nov', 'Sam has the torque tool', 'Reference FN-2231', 'Report by 12/15 and ask QA'],
    doneWhen: ['The cause is named with data', 'The report is sent by 12/15'], steps: ['Pull the log', 'Chart it', 'Write it up', 'Send it'] };
  const voted = [{ t: 'Pull the 30-day defect log', dr: 1 }, { t: 'Approve the containment plan', w: 'you', dr: 1 }, { t: 'Send the report to QA', dr: 1 }];
  const { ctx, page, errs } = await open([card('t1', { owner: 'ai', who: 'Atlas', status: 'doing', ...SLOPPY, steps: voted, crew: { n: 3, by: ['Vega', 'Orion', 'Atlas'], k: 3, at: iso(-1) } })]);
  await seen(page, ['Atlas']);
  const r = await one(page, 'Atlas', 't1', { tidy: GOOD }, true), c = await cardOf(page, 't1');
  ok(c.title === GOOD.title && c.tidy && c.tidy.st === 'done', 'the tidy lands: title and description are in the standard shape', said(r));
  ok(stepsOf(c).join('|') === voted.map(s => s.t).join('|') && c.steps[1].w === 'you', 'the steps the crew voted on stay as they are, and the person\'s step is still theirs', c.steps);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

// ---------------------------------------------------------------- votes
const DONE2 = [{ t: 'Pull the open findings', d: true, by: 'Atlas', at: iso(-1) }, { t: 'Check each owner', d: true, by: 'Atlas', at: iso(-1) }, { t: 'Chart findings by area' }, { t: 'Send the pack to QA' }];
await section('Three votes: most decide, and a step voted down twice goes to the person', async () => {
  const { ctx, page, errs } = await open([held('h1', { steps: DONE2, crew: { n: 3 } })]);
  await seen(page, ['Atlas', 'Vega', 'Orion']);
  let c = await cardOf(page, 'h1');
  ok(c.forHelpers.crew.any.do === 'verify' && c.forHelpers.crew.any.step === 'Pull the open findings' && c.forHelpers.crew.any.not.join() === 'Atlas' && c.forHelpers.templates.verify, 'a step a helper closed asks another helper for a check', c.forHelpers.crew.any);
  let r = await one(page, 'Atlas', 'h1', { checkSteps: [{ step: 'Pull the open findings', ok: true, why: 'I pulled them myself.' }] });
  ok(/closed .* yourself/.test(said(r)), 'a helper cannot check its own step', said(r));
  r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Pull the open findings', ok: true }] });
  ok(/needs ..why/.test(said(r)), 'a check with no reason is not a check', said(r));
  r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Pull the open findings', ok: true, why: 'The tracker export has the same 12 findings.' }] });
  c = await cardOf(page, 'h1');
  ok(/it stands/.test(said(r)) && c.steps[0].ck.length === 1 && c.forHelpers.crew.any.step === 'Check each owner', 'the doer and one more agree: 2 of 3, the step stands, and the next one is up', said(r));
  r = await one(page, 'Orion', 'h1', { checkSteps: [{ step: 'Pull the open findings', ok: false, why: 'Too late to matter here.' }] });
  ok(/has its votes already/.test(said(r)), 'a settled step takes no more votes');
  r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 7 has no owner in the tracker.' }] });
  c = await cardOf(page, 'h1');
  ok(/One more vote/.test(said(r)) && c.steps[1].d, 'one for, one against: the third vote settles it', said(r));
  r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 7 has no owner in the tracker.' }] });
  ok(/checked .* already/.test(said(r)), 'the same helper cannot vote twice');
  r = await one(page, 'Orion', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Findings 7 and 9 have no owner.' }] });
  c = await cardOf(page, 'h1');
  ok(/back to Atlas to do again/.test(said(r)) && !c.steps[1].d && c.steps[1].x === 1 && c.steps[1].w === 'Atlas' && !c.steps[1].ck, 'two against: the step is open again and goes back to Atlas', said(r));
  ok(c.crew.talk.some(x => x.by === 'Orion' && /7 and 9/.test(x.text)) && (await record(page)).atlas.df === 1, 'the reason is in the crew talk and the miss is on Atlas\'s record', c.crew.talk);
  ok(c.forHelpers.nextStep === 'Check each owner', 'Atlas is told to do it again', c.forHelpers.nextStep);
  await one(page, 'Atlas', 'h1', { tickSteps: ['Check each owner'], noteBy: 'Atlas' }, true);
  await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 9 still has no owner.' }] });
  r = await one(page, 'Orion', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 9 still has no owner.' }] });
  c = await cardOf(page, 'h1');
  ok(/goes to the person/.test(said(r)) && c.steps[1].w === 'you' && c.steps[1].x === 2, 'voted down a second time: the step is the person\'s', said(r));
  ok(c.owner === 'you' && c.back && c.back.from === 'gate' && /did not agree/.test(c.back.ask) && c.back.by === 'Atlas', 'and the card is with the person, with the reason why', c.back);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Two votes: a second helper checks, and the person breaks a tie', async () => {
  const { ctx, page, errs } = await open([held('h1', { steps: DONE2, crew: { n: 2 } }), held('h2', { steps: DONE2, crew: { n: 1 } })]);
  await seen(page, ['Atlas', 'Vega']);
  let r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Pull the open findings', ok: true, why: 'The tracker export has the same 12 findings.' }] });
  ok(/it stands/.test(said(r)), 'the second helper agrees: the step stands', said(r));
  r = await one(page, 'Vega', 'h1', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 7 has no owner in the tracker.' }] });
  const c = await cardOf(page, 'h1');
  ok(/goes to the person/.test(said(r)) && c.steps[1].w === 'you' && c.owner === 'you' && c.back.from === 'gate', 'the second helper disagrees: two cannot outvote each other, so the person decides', said(r));
  ok(!(await cardOf(page, 'h2')).forHelpers.crew || !(await cardOf(page, 'h2')).forHelpers.crew.any || (await cardOf(page, 'h2')).forHelpers.crew.any.do !== 'verify', 'a card with one vote asks for no checks');
  r = await one(page, 'Vega', 'h2', { checkSteps: [{ step: 'Check each owner', ok: false, why: 'Finding 7 has no owner in the tracker.' }] });
  ok(/does not ask for checks/.test(said(r)), 'and takes none', said(r));
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

// ---------------------------------------------------------------- the person's steps
await section('The card stops at a step that is the person\'s', async () => {
  const GATE = [{ t: 'Pull the open findings' }, { t: 'Approve the pack', w: 'you' }, { t: 'Sign the cover sheet', w: 'you' }, { t: 'Send the pack to QA' }];
  const { ctx, page, errs } = await open([held('h1', { steps: GATE, crew: { n: 1 } }), held('h2', { steps: STEPS4, crew: { n: 1 } })]);
  await seen(page, ['Atlas']);
  let c = await cardOf(page, 'h1');
  ok(c.forHelpers.nextStep === 'Pull the open findings', 'the helper works up to the person\'s step', c.forHelpers.nextStep);
  let r = await one(page, 'Atlas', 'h1', { tickSteps: ['Pull the open findings', 'Approve the pack'], noteBy: 'Atlas' }, true);
  c = await cardOf(page, 'h1');
  ok(/person's step/.test(said(r)) && !c.steps[1].d, 'a helper cannot tick the person\'s step', said(r));
  ok(c.owner === 'you' && !c.who && c.back.why === 'need' && c.back.from === 'gate' && /Your step: "Approve the pack"/.test(c.back.ask) && c.back.by === 'Atlas', 'the board hands the card to the person with the step as the ask', c.back);
  await openCard(page, 'h1');
  ok(await page.locator('#steps .st-w.me').count() === 2 && (await page.locator('#steps .st-w.me').first().innerText()) === 'You', 'the open card marks the steps that are the person\'s');
  await page.locator('#steps .step .tick').nth(1).click(); await sleep(500);
  c = await cardOf(page, 'h1');
  ok(c.steps[1].d && !c.steps[1].by && c.owner === 'you' && c.back && !c.back.end && /Sign the cover sheet/.test(c.back.ask), 'the person ticks their step. The next one is theirs too, so the card stays with them', c.back);
  await page.locator('#steps .step .tick').nth(2).click(); await sleep(600);
  c = await cardOf(page, 'h1');
  ok(c.steps[2].d && c.owner === 'ai' && c.who === 'Atlas' && c.forHelpers.nextStep === 'Send the pack to QA', 'they tick the last of theirs and the card goes back to Atlas by itself', [c.owner, c.who, c.forHelpers.nextStep]);
  await closeCard(page).catch(() => {});
  // The person gives themselves a step on a card a helper holds.
  await openCard(page, 'h2');
  const chip = page.locator('#steps .st-w').first();
  ok((await chip.innerText()) === 'Helper', 'on a helper\'s card each open step shows who it is for');
  await chip.click(); await sleep(250);
  ok((await page.locator('#steps .st-w').first().innerText()) === 'You' && (await cardOf(page, 'h2')).steps[0].w === 'you', 'one press makes the step the person\'s');
  await closeCard(page);
  await page.evaluate(() => WorkKanban.crew.tick()); await sleep(200);
  c = await cardOf(page, 'h2');
  ok(c.owner === 'you' && c.back && c.back.from === 'gate', 'within half a minute the card is with the person', c.back);
  await openCard(page, 'h2'); await page.click('#f-give'); await sleep(600);
  c = await cardOf(page, 'h2');
  ok(c.steps[0].d && c.owner === 'ai' && c.who === 'Atlas', '"Hand back" closes the person\'s step and returns the card', [c.steps[0], c.owner]);
  await closeCard(page).catch(() => {});
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

// ---------------------------------------------------------------- the record and the review
const backDone = (id, by) => card(id, { owner: 'you', who: '', status: 'done', doneAt: iso(0), title: 'Finished ' + id, steps: [{ t: 'Do it', d: true, by, at: iso(0) }], back: { why: 'done', ask: 'Check the result.', by, at: iso(0), was: 'ai' } });
const hash = id => { let x = 0; for (let i = 0; i < id.length; i++) x = (x * 31 + id.charCodeAt(i)) >>> 0; return x % 4; };
await section('The record sets how closely the person looks', async () => {
  const ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'];
  const { ctx, page, errs } = await open([...ids.map(id => backDone(id, 'Atlas')), held('w1', { steps: STEPS4, crew: { n: 1 } }), held('w2', { steps: STEPS4.slice(0, 2), crew: { n: 1 } })]);
  await seen(page, ['Atlas']);
  const act = async (id, btn) => { await openCard(page, id); await page.click(btn); await sleep(500); await closeCard(page).catch(() => {}); };
  await act('d1', '#f-keep'); let rec = await record(page);
  ok(rec.atlas.lots === '1' && rec.atlas.insp === 'normal', '"Got it" on a finished card counts as accepted', rec.atlas);
  await act('d2', '#f-give'); rec = await record(page);
  ok(rec.atlas.lots === '10' && rec.atlas.df === 1 && rec.atlas.insp === 'normal', 'handing it back counts as rejected, and as a miss', rec.atlas);
  await act('d3', '#f-give'); rec = await record(page);
  ok(rec.atlas.insp === 'tight', 'two of the last five handed back: tightened review', rec.atlas);
  let c = await cardOf(page, 'w1');
  await one(page, 'Atlas', 'w1', { addNote: 'ACK: Started on the findings.\nEND', noteBy: 'Atlas' }, true);
  c = await cardOf(page, 'w1');
  ok(stepsOf(c)[2] === 'Check the work so far' && c.steps[2].w === 'you' && c.steps.length === 5 && c.crew.tg === 1, 'under tightened review the person gets a step to check the work half way', stepsOf(c));
  await one(page, 'Atlas', 'w1', { addNote: 'ACK: Still on the findings.\nEND', noteBy: 'Atlas' }, true);
  ok((await cardOf(page, 'w1')).steps.length === 5, 'once for a card');
  await one(page, 'Atlas', 'w2', { addNote: 'ACK: Started.\nEND', noteBy: 'Atlas' }, true);
  ok((await cardOf(page, 'w2')).steps.length === 2, 'a card with two steps left gets none');
  for (const id of ['d4', 'd5', 'd6', 'd7']) await act(id, '#f-keep');
  rec = await record(page);
  ok(rec.atlas.insp === 'tight' && rec.atlas.lots === '1001111', 'four accepted in a row is not yet enough', rec.atlas);
  await act('d8', '#f-keep'); rec = await record(page);
  ok(rec.atlas.insp === 'normal', 'five in a row: back to normal', rec.atlas);
  await page.keyboard.press('Control+z').catch(() => {});
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await section('Reduced review is earned, and only when the person allows it', async () => {
  const skipId = ['ka', 'kb', 'kc', 'kd', 'ke', 'kf'].find(id => hash(id) !== 0), seeId = ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sh'].find(id => hash(id) === 0);
  const nine = { 'wk-crew-v1': { v: 1, h: { atlas: { name: 'Atlas', st: 60, df: 0, lots: '111111111', insp: 'normal' } } } };
  const cards = [backDone('d1', 'Atlas'), held(skipId, { steps: [{ t: 'Do it', d: true, by: 'Atlas', at: iso(0) }], crew: { n: 1 } }), held(seeId, { steps: [{ t: 'Do it', d: true, by: 'Atlas', at: iso(0) }], crew: { n: 1 } }), held('un', { steps: [{ t: 'Do it', d: true, by: 'Atlas', at: iso(0) }], crew: { n: 3 } })];
  for (const mode of ['all', 'earned']) {
    const { ctx, page, errs } = await open(cards, { inspect: mode }, nine);
    await seen(page, ['Atlas']);
    await openCard(page, 'd1'); await page.click('#f-keep'); await sleep(500); await closeCard(page).catch(() => {});
    const rec = await record(page);
    if (mode === 'all') ok(rec.atlas.insp === 'reduced' && rec.atlas.lots === '1111111111', 'ten finished cards in a row taken as they were: reduced review is earned', rec.atlas);
    await one(page, 'Atlas', skipId, { handBack: { why: 'done', ask: 'Check the result.' } }, true);
    let c = await cardOf(page, skipId);
    if (mode === 'all') ok(c.owner === 'you' && c.back && !c.back.end, 'with "I review every card" it still comes to the person', c.back);
    else {
      ok(c.owner === 'you' && c.back && c.back.end && c.back.res === 'closed' && c.back.au === 1, 'with "Skip some once earned" a finished card from that helper is taken without review', c.back);
      await one(page, 'Atlas', seeId, { handBack: { why: 'done', ask: 'Check the result.' } }, true);
      c = await cardOf(page, seeId);
      ok(c.back && !c.back.end, 'one card in four still comes to the person', c.back);
      await one(page, 'Atlas', 'un', { handBack: { why: 'done', ask: 'Check the result.' } }, true);
      c = await cardOf(page, 'un');
      ok(c.back && !c.back.end && /1 step was not checked by a second helper/.test(c.back.ask), 'and so does any card with a step no second helper checked, and it says so', c.back);
      await openCard(page, seeId); await page.click('#f-give'); await sleep(500); await closeCard(page).catch(() => {});
      ok((await record(page)).atlas.insp === 'normal', 'one card handed back ends reduced review');
    }
    ok(!errs.length, 'no script errors (' + mode + ')', errs.join(' | ')); await ctx.close();
  }
});

await section('Unticking a helper\'s step counts against it, and settings show the record', async () => {
  const { ctx, page, errs } = await open([held('h1', { steps: DONE2, crew: { n: 1 } })]);
  await seen(page, ['Atlas', 'Vega', 'Orion']);
  await openCard(page, 'h1'); await page.locator('#steps .step .tick').first().click(); await sleep(300); await closeCard(page);
  const rec = await record(page);
  ok(rec.atlas.df === 1 && !(await cardOf(page, 'h1')).steps.find(s => s.t === 'Pull the open findings').d, 'the person unticks a step Atlas closed: one miss on Atlas\'s record', rec.atlas);
  await page.click('#set-btn');
  await page.waitForSelector('#set-crew-sec', { timeout: 4000 });
  ok(await page.locator('#set-draft button[aria-pressed="true"]').innerText() === 'Helpers draft the steps' && await page.locator('#set-votes button[aria-pressed="true"]').innerText() === 'Auto' && await page.locator('#set-inspect button[aria-pressed="true"]').innerText() === 'I review every card', 'settings start at: helpers draft, votes on auto, the person reviews every card');
  ok(/Atlas/.test(await page.locator('#crew-table').innerText()), 'the record table lists Atlas');
  await page.locator('#set-votes button', { hasText: '5' }).click(); await sleep(250);
  const v = await page.evaluate(() => WorkKanban.crew.votes());
  ok(v.want === 5 && v.n === 3, 'votes set to 5 with three helpers seen: three is what a card gets', v);
  await page.locator('#set-inspect button', { hasText: 'Skip some once earned' }).click(); await sleep(250);
  await page.locator('#set-draft button', { hasText: 'Leave it empty' }).click(); await sleep(250);
  const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('wk-config-v1')));
  ok(cfg.votes === 5 && cfg.inspect === 'earned' && cfg.draft === 'off', 'each choice is saved', [cfg.votes, cfg.inspect, cfg.draft]);
  ok(!errs.length, 'no script errors', errs.join(' | ')); await ctx.close();
});

await browser.close(); server.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
