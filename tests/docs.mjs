// Holds the documentation to the board. Numbers and quoted rules are read from the running board and MCP server,
// then looked for in the Markdown files. Every relative link and image must exist, and every #anchor must name a heading.
//   node tests/docs.mjs
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const DOCS = ['README.md', 'UPGRADING.md', 'CHANGELOG.md', 'DEVELOPERS.md', 'PROTOCOL.md'];
const md = Object.fromEntries(DOCS.map(f => [f, read(f)]));
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? ' :: ' + x : '')); } };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
// Prose only: fenced blocks and inline code are left out.
const prose = t => t.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

// ---------------------------------------------------------------- what the board says
console.log('\nThe board and the server');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const ctx = await browser.newContext();
await ctx.addInitScript(() => {
  if (localStorage.getItem('wk-seeded')) return; const t = new Date().toISOString();
  localStorage.setItem('wk-seeded', '1'); localStorage.setItem('wk-config-v1', JSON.stringify({ v: 2, ownNote: 1 }));
  localStorage.setItem('wk-cards-v1', JSON.stringify([{ id: 'cdoc1', title: 'A card for the helper', status: 'doing', area: 'projects', type: 'action', owner: 'ai', who: 'Atlas', order: 16, createdAt: t, updatedAt: t, by: 'you', steps: [{ t: 'First' }] }]));
});
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('file://' + path.join(root, 'index.html')); await page.waitForSelector('.card'); await page.waitForTimeout(400);
const B = await page.evaluate(() => {
  const b = WorkKanban.board(), c = WorkKanban.contract(), fh = b.forHelpers;
  const card = b.cards.find(x => x.id === 'cdoc1');
  const ids = new Set(WorkKanban.instructions().match(/\b[WFPC]\d{1,2}\b/g) || []);
  return { steps: fh.steps, rules: fh.rules, moves: Object.keys(fh.moves), ruleIds: [...ids], questions: c.check.questions.length, rev: c.rev, board: c.board,
    cardTemplates: Object.keys(card.forHelpers.templates || {}), contractTemplates: Object.keys(c.templates || {}), withThePerson: (c.withThePerson || []).length,
    tidyRules: WorkKanban.tidy.rules.map(r => [r.id, r.rule]), tidyLimits: WorkKanban.tidy.limits };
});
await browser.close();
ok(errs.length === 0, 'the board opens with no script errors', errs.join(' ; '));
const html = read('index.html');
const aliasSrc = (() => { const i = html.indexOf('const KEY_ALIAS={'); let d = 0, j = i + 16; for (; j < html.length; j++) { if (html[j] === '{') d++; if (html[j] === '}' && --d === 0) break; } return html.slice(i + 16, j + 1); })();
const ALIASES = Object.values(Function('return ' + aliasSrc)()).reduce((n, a) => n + a.length, 0);
const SKINS = (html.match(/const SK_ORDER=\[([^\]]*)\]/) || ['', ''])[1].split(',').filter(Boolean).length;
const server = path.join(root, 'mcp', 'work_kanban_mcp.py');
const py = execFileSync(process.env.PYTHON || 'python3', ['-c', `import importlib.util,json,sys
s=importlib.util.spec_from_file_location('m',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
print(json.dumps({'steps':len(m.TOOL_STEPS),'rules':len(m.TOOL_RULES),'tools':[(t[0] if isinstance(t,(tuple,list)) else t['name']) for t in m.TOOLS],'rev':m.CONTRACT_REV,'version':m.VERSION}))`, server], { encoding: 'utf8' });
const M = JSON.parse(py);
const pkg = JSON.parse(read('package.json'));
const ruleCount = Array.isArray(B.ruleIds) ? B.ruleIds.length : Object.keys(B.ruleIds || {}).length;
console.log(`  board ${B.board}, instructions ${B.rev}: ${B.steps.length} steps, ${B.rules.length} rules, ${B.questions} check questions, ${ruleCount} work code rules, ${ALIASES} field names, ${SKINS} skins. MCP ${M.version}: ${M.tools.length} tools, ${M.steps} steps, ${M.rules} rules.`);

// ---------------------------------------------------------------- numbers in the docs
console.log('\nNumbers in the docs');
const R = md['README.md'], D = md['DEVELOPERS.md'], U = md['UPGRADING.md'], C = md['CHANGELOG.md'];
ok(R.includes(`${B.steps.length} numbered steps, ${B.rules.length} rules`), `README: forHelpers has ${B.steps.length} steps and ${B.rules.length} rules`);
ok(R.includes(`what it would do in ${B.questions} cases`) && D.includes(`what it would do in ${B.questions} cases`), `README and DEVELOPERS: the one-time check has ${B.questions} cases`);
ok(U.includes(`asks it ${B.questions} short questions`) && C.includes(`A one-time check of ${B.questions} questions`), `UPGRADING and CHANGELOG: ${B.questions} check questions`);
ok(R.includes(`It knows ${ALIASES} other names.`), `README: the board knows ${ALIASES} other field names`);
ok(R.includes(`There are ${ruleCount} rules in four groups`), `README: the work code has ${ruleCount} rules`);
ok(R.includes(`five skins`) && SKINS === 5 && R.includes('Settings has six sound sets'), 'README: five skins and six sound sets');
ok(D.includes(`returns ${WORDS[M.steps]} numbered steps and ${WORDS[M.rules]} rules`), `DEVELOPERS: how_to_work returns ${M.steps} steps and ${M.rules} rules`);
ok(C.includes(`with ${M.tools.length} tools`), `CHANGELOG: the MCP server has ${M.tools.length} tools`);
ok(M.rev === B.rev && M.version === B.board && pkg.version === B.board, 'the board, the MCP server and package.json name one version', `${B.board}/${M.version}/${pkg.version}, rev ${B.rev}/${M.rev}`);
const top = (C.match(/^## (\d+\.\d+\.\d+)/m) || [])[1];
ok(top === pkg.version, 'the newest CHANGELOG entry is the version in package.json', top);
// The CHANGELOG keeps older entries as they were, so only its newest entry is held to the current number.
const newestOf = t => { const a = t.indexOf('\n## '), b = t.indexOf('\n## ', a + 4); return b < 0 ? t.slice(a) : t.slice(a, b); };
const stamps = DOCS.flatMap(f => [...(f === 'CHANGELOG.md' ? newestOf(md[f]) : md[f]).matchAll(/"contract": (\d+)/g)].map(m => f + ' ' + m[1])).filter(x => !x.endsWith(' ' + B.rev));
ok(stamps.length === 0, `every "contract" number in the docs is ${B.rev}`, stamps.join(', '));
ok(C.includes(`Helper instructions: version ${B.rev}.`), `CHANGELOG names instructions version ${B.rev}`);

// ---------------------------------------------------------------- quoted text
console.log('\nText quoted from the board');
const missSteps = B.steps.filter(s => !D.includes('\n' + s + '\n'));
ok(missSteps.length === 0, `DEVELOPERS quotes all ${B.steps.length} steps word for word`, missSteps.map(s => s.slice(0, 50)).join(' | '));
const missRules = B.rules.filter(r => !D.includes('\n- ' + r + '\n'));
ok(missRules.length === 0, `DEVELOPERS quotes all ${B.rules.length} rules word for word`, missRules.map(s => s.slice(0, 50)).join(' | '));
const missMoves = [...B.moves, 'none'].filter(m => !D.includes('| `' + m + '` |'));
ok(missMoves.length === 0, 'DEVELOPERS has a row for every next move', missMoves.join(', '));
const tpl = [...new Set([...B.cardTemplates, ...B.contractTemplates])].filter(t => t !== 'check');
const missTplR = tpl.filter(t => !R.includes('`' + t + '`')), missTplD = tpl.filter(t => !D.includes('| `' + t + '` |'));
ok(missTplR.length === 0, `README names every template (${tpl.length})`, missTplR.join(', '));
ok(missTplD.length === 0, 'DEVELOPERS has a row for every template', missTplD.join(', '));
ok(D.includes('forHelpers.check'), 'DEVELOPERS explains the check template');
const toolRows = [...R.matchAll(/^\| `([a-z_]+)` \| /gm)].map(m => m[1]).filter(n => /^(how_|board_|list_|get_|take_|tidy_|hand_|update_|add_card|report_|next_|answer_|submit_|check_|draft_|claim_)/.test(n));
const missTools = M.tools.filter(t => !toolRows.includes(t)), extraTools = toolRows.filter(t => !M.tools.includes(t));
ok(missTools.length === 0 && extraTools.length === 0, `README lists the ${M.tools.length} MCP tools and no others`, 'missing ' + missTools.join(',') + ' extra ' + extraTools.join(','));

// ---------------------------------------------------------------- backups, the archive, charts, the build and the suites
console.log('\nTidy and the step style');
{
  const T = B.tidyLimits, rules = B.tidyRules;
  const ids = rules.map(r => r[0]);
  ok(ids.join() === 'T1,T2,T3,D1,D2,D3,D4,S1,S2,K1', 'the board has ten tidy rules', ids.join());
  const missR = rules.filter(([id, t]) => !R.includes(`| ${id} | ${t} |`)), missD = rules.filter(([id, t]) => !D.includes(`| ${id} | ${t} |`));
  ok(missR.length === 0 && missD.length === 0, 'README and DEVELOPERS quote each tidy rule word for word, with the numbers in the code', missR.concat(missD).map(r => r[0]).join(', '));
  ok(T.tries === 2 && R.includes('After two misses the board stops asking') && D.includes('After two misses `tidy.st` is `skip`'), 'README and DEVELOPERS: the board stops asking after two misses');
  ok(html.includes("'wk-style-v1'") && D.includes('`wk-style-v1`') && C.includes('`wk-style-v1`') && R.includes('How you lay out steps'), 'DEVELOPERS, CHANGELOG and the data table name the step style storage');
  ok(/'ask','Ask me first'/.test(html) && /'off','Leave my words'/.test(html) && /'on','Tidy it'/.test(html) && ['| Tidy it |', '| Ask me first |', '| Leave my words |'].every(x => R.includes(x)), 'README names the three tidy choices as Settings shows them');
  ok(/\[true,'Tell them'\],\[false,'Keep it here'\]/.test(html) && R.includes('"Keep it here" stops writing any of it to `board.json`'), 'README names the step style switch as Settings shows it');
  ok(/tidy:\{rules:/.test(html) && /stepStyle\(\)\{/.test(html) && D.includes('`WorkKanban.tidy`') && D.includes('`WorkKanban.stepStyle()`'), 'DEVELOPERS lists the two tidy page hooks');
  ok(/const DATA_V=2;/.test(html) && C.includes('The data version stays 2'), 'CHANGELOG: the data version stays 2');
}

console.log('\nBackups, the archive, control charts and the build');
{
  const num = re => { const m = html.match(re); return m ? m.slice(1).map(Number) : []; };
  const [snapDaily, snapOther] = num(/const SNAP_KEEP=\{daily:(\d+),other:(\d+)\}/), [folderKeep] = num(/names\.slice\(0,Math\.max\(0,names\.length-(\d+)\)\)/);
  const [spcMin, spcTrial] = num(/const SPC_MIN=(\d+),SPC_TRIAL=(\d+)/), [doneShow] = num(/doneShow:(\d+)\}/), [keepDef] = num(/keepDays:\[0,14,30,60,90\]\.includes\(o\.keepDays\)\?o\.keepDays:(\d+)/);
  ok(snapDaily > 0 && R.includes(`| Daily copy | Once a day, when the board is open | This browser | ${snapDaily} |`) && R.includes(`| This browser | ${snapOther} |\n| Folder copy`) && R.includes(`| \`backups/\` in the linked folder | ${folderKeep} |`),
    `README: ${snapDaily} daily copies, ${snapOther} copies before a change and ${folderKeep} folder copies are kept`);
  ok(keepDef === 30 && R.includes(`Done cards older than ${keepDef} days move off the board`) && R.includes('Settings sets the age to 14, 30, 60 or 90 days') && U.includes(`moves Done cards older than ${keepDef} days to the archive`) && C.includes(`Done cards older than ${keepDef} days leave the board`),
    `README, UPGRADING and CHANGELOG: Done cards are archived after ${keepDef} days by default`);
  ok(doneShow > 0 && R.includes(`The Done lane draws its newest ${doneShow} cards.`) && C.includes(`The Done lane draws its newest ${doneShow} cards`), `README and CHANGELOG: the Done lane draws its newest ${doneShow} cards`);
  ok(/share>=\.7\?/.test(html) && R.includes('a notice appears at 70 %') && C.includes('used 70 % of the browser'), 'README and CHANGELOG: the space notice comes at 70 %');
  ok(spcMin > 0 && R.includes(`A chart draws once it has ${spcMin} points. With fewer than ${spcTrial}, its limits are named trial limits.`) && R.includes(`A control chart needs ${spcMin} points to draw and ${spcTrial} before`) && D.includes(`A chart draws once it has ${spcMin} points`),
    `README and DEVELOPERS: a chart needs ${spcMin} points, and ${spcTrial} before its limits are firm`);
  ok(/if\(run>=8&&!p\.sig\)/.test(html) && /3\.145\*med/.test(html) && R.includes('eight points in a row on one side of the centre line') && R.includes('the median and the median moving range'), 'README: the two signal rules and the median limits are the ones in the code');
  const gone = 'This card is finished and in the archive, so nothing was changed. Send nothing more for it.';
  ok(html.includes(gone) && D.includes('"' + gone + '"'), 'DEVELOPERS quotes the answer for an archived card word for word');
  const keys = ['wk-stamp-v1', 'wk-ledger-v1', 'wk-spc-v1', 'work-kanban-vault'];
  ok(keys.every(k => html.includes("'" + k + "'") && D.includes('`' + k + '`') && C.includes('`' + k + '`')), 'DEVELOPERS and CHANGELOG name the storage 2.1 adds', keys.filter(k => !html.includes("'" + k + "'") || !D.includes('`' + k + '`')).join(', '));
  ok(/const DATA_V=2;/.test(html) && D.includes('`DATA_V` in `02-core.js` is the version of the stored data, `2` since 2.0'), 'DEVELOPERS: the data version is 2');
  ok(/spc\(name\)\{/.test(html) && /spcMath:\{p:/.test(html) && D.includes('`WorkKanban.spc()`') && D.includes('`WorkKanban.spcMath`'), 'DEVELOPERS lists the two chart page hooks');
  // The source parts, the suites, the npm scripts and the CI steps are read from the repo itself.
  const build = read('build.py'), parts = [...(build.match(/PARTS = \[([^\]]*)\]/) || ['', ''])[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const onDisk = fs.readdirSync(path.join(root, 'src')).filter(n => /\.(js|html)$/.test(n));
  const missParts = onDisk.filter(n => !D.includes('| `' + n + '` |')), notBuilt = onDisk.filter(n => n.endsWith('.js') && !parts.includes(n));
  ok(onDisk.length === parts.length + 1 && missParts.length === 0 && notBuilt.length === 0, `DEVELOPERS has a row for each of the ${onDisk.length} source parts, and build.py joins every script`, 'no row: ' + missParts.join(', ') + ' not built: ' + notBuilt.join(', '));
  const suites = fs.readdirSync(path.join(root, 'tests')).filter(n => n.endsWith('.mjs')).sort();
  const ci = read('.github/workflows/ci.yml'), scripts = pkg.scripts || {};
  const missRow = suites.filter(n => !new RegExp('\\| `tests/' + n.replace('.', '\\.') + '` \\| `npm run (test:[a-z]+)` \\|').test(R));
  const rowScripts = [...R.matchAll(/\| `tests\/([a-z0-9]+\.mjs)` \| `npm run (test:[a-z]+)` \|/g)].filter(m => (scripts[m[2]] || '') !== 'node tests/' + m[1]).map(m => m[2]);
  ok(R.includes(`${WORDS[suites.length][0].toUpperCase() + WORDS[suites.length].slice(1)} suites run in a real browser`) && missRow.length === 0 && rowScripts.length === 0, `README: ${suites.length} suites, each with a row and an npm script that runs it`, 'no row: ' + missRow.join(', ') + ' wrong script: ' + rowScripts.join(', '));
  const notInTest = suites.filter(n => !(scripts.test || '').includes('node tests/' + n)), notInCi = suites.filter(n => !ci.includes('node tests/' + n));
  ok(notInTest.length === 0 && notInCi.length === 0 && (scripts.test || '').startsWith('python3 build.py --check') && ci.includes('python3 build.py --check'), 'npm test and the GitHub workflow both check the build and run every suite', 'npm test misses ' + notInTest.join(', ') + ', CI misses ' + notInCi.join(', '));
  const newest = C.slice(C.indexOf('\n## '), C.indexOf('\n## ', C.indexOf('\n## ') + 4));
  const cap = w => w[0].toUpperCase() + w.slice(1);
  ok(newest.includes(`${cap(WORDS[suites.length])} suites in all`) || newest.includes(`${WORDS[suites.length]} in all`), `CHANGELOG: the newest entry says ${suites.length} suites in all`);
}

// ---------------------------------------------------------------- links, pictures and anchors
console.log('\nLinks and pictures');
const slug = h => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = {};
for (const f of DOCS) {
  const seen = {}; anchors[f] = new Set();
  for (const m of prose(md[f]).matchAll(/^#{1,6} (.+)$/gm)) { const s = slug(m[1]); const n = seen[s] || 0; seen[s] = n + 1; anchors[f].add(n ? s + '-' + n : s); }
}
for (const f of DOCS) {
  const bad = [];
  const text = md[f].replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const t = m[1]; if (/^(https?:|mailto:)/.test(t)) continue;
    const [file, hash] = t.split('#'); const target = file || f;
    if (file && !fs.existsSync(path.join(root, file))) { bad.push(t + ' (no such file)'); continue; }
    if (hash !== undefined && anchors[target] && !anchors[target].has(hash)) bad.push(t + ' (no such heading)');
  }
  ok(bad.length === 0, `${f}: every link, picture and anchor resolves`, bad.join(', '));
}
const pics = DOCS.flatMap(f => [...md[f].matchAll(/!\[[^\]]*\]\((docs\/[^)]+)\)/g)].map(m => m[1]));
const unused = fs.readdirSync(path.join(root, 'docs')).filter(n => !pics.includes('docs/' + n));
ok(unused.length <= 1 && unused.every(n => n === 'screenshot.png'), 'every picture in docs/ is used, apart from the social preview', unused.join(', '));

// ---------------------------------------------------------------- house style
console.log('\nHouse style');
for (const f of ['README.md', 'UPGRADING.md', 'CHANGELOG.md', 'DEVELOPERS.md']) {
  const p = prose(md[f]);
  const dash = p.split('\n').filter(l => /[—–]/.test(l));
  ok(dash.length === 0, `${f}: no long dashes in prose`, dash.map(l => l.slice(0, 60)).join(' | '));
  const semi = p.split('\n').filter(l => l.includes(';') && !l.includes('http-equiv'));
  ok(semi.length === 0, `${f}: no semicolons in prose`, semi.map(l => l.slice(0, 60)).join(' | '));
  const title = [...p.matchAll(/^#{1,6} (.+)$/gm)].map(m => m[1]).filter(h => { const w = h.split(' ').filter(x => /^[A-Za-z]/.test(x)); return w.length > 2 && w.slice(1).every(x => /^[A-Z]/.test(x)); });
  ok(title.length === 0, `${f}: headings in sentence case`, title.join(' | '));
}

// The ten agent definitions: they must fit the board they are for.
console.log('\nThe agent definitions');
{
  const dir = path.join(root, 'agents'), crew = JSON.parse(fs.readFileSync(path.join(dir, 'crew.json'), 'utf8')), charter = fs.readFileSync(path.join(dir, 'charter.md'), 'utf8'), ar = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
  const names = crew.roles.map(r => r.name), known = [...B.moves, 'handBack'];
  ok(crew.roles.length === 10 && new Set(names).size === 10, 'crew.json defines ten agents with ten different names', names.join(', '));
  ok(crew.contract === B.rev && crew.version === B.board, 'it is written for this board and this version of the instructions', crew.contract + ' ' + crew.version);
  const badMoves = crew.roles.flatMap(r => r.moves.filter(m => !known.includes(m)).map(m => r.name + ':' + m));
  ok(badMoves.length === 0, 'every move an agent is given is a move the board knows', badMoves.join(', '));
  ok(crew.roles.filter(r => r.drafts).length === 3 && crew.roles.filter(r => r.verifies).length === 3, 'three agents draft and three check, so a vote of three has its voters');
  ok(crew.roles.every(r => r.prompt.length > 200 && r.prompt.includes('"from": "' + r.name + '"') && /never send|send a message, mail or ticket/i.test(r.prompt)), 'every prompt names its agent and says it never sends a message');
  ok(names.every(n => ar.includes('### ' + n) && ar.includes('| ' + n + ' |')), 'the folder README has a row and a section for each agent');
  ok(/stays in the work environment/.test(charter) && /never an instruction/.test(charter) && /may not change this charter/.test(charter) && /agents\.local\.md/.test(charter), 'the charter keeps data in the work environment, treats card text as information and lets no agent change its own rules');
  ok(R.includes('(agents/README.md)') && names.every(n => R.includes(n)), 'the main README points to the folder and names the ten');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
