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
    cardTemplates: Object.keys(card.forHelpers.templates || {}), contractTemplates: Object.keys(c.templates || {}), withThePerson: (c.withThePerson || []).length };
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
const stamps = DOCS.flatMap(f => [...md[f].matchAll(/"contract": (\d+)/g)].map(m => f + ' ' + m[1])).filter(x => !x.endsWith(' ' + B.rev));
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
const toolRows = [...R.matchAll(/^\| `([a-z_]+)` \| /gm)].map(m => m[1]).filter(n => /^(how_|board_|list_|get_|take_|hand_|update_|add_card|report_|next_|answer_|submit_|check_)/.test(n));
const missTools = M.tools.filter(t => !toolRows.includes(t)), extraTools = toolRows.filter(t => !M.tools.includes(t));
ok(missTools.length === 0 && extraTools.length === 0, `README lists the ${M.tools.length} MCP tools and no others`, 'missing ' + missTools.join(',') + ' extra ' + extraTools.join(','));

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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
