// test_PRIODUP.mjs <build-dir> — patch PRIODUP (owner 12/8: a lead's activity showed "⭐ Priority 10 · 12/8/2026, 1:54:00 PM · <the
// Owner>" 13+ times, all the same second). Made-up data; roles only.
//   A. node (the build's own code, taken from its index.html):
//      · the priority save's mutator (patch HOT2 setPriority) run on the copies one change goes through (the overlay, the list
//        copy, a React updater run again, the disk fallback) → ONE "Priority 10" line once the copies meet; run again on the
//        saved copy (re-entrant save / the same number again) → no new line; 10 → 7 → ONE "Priority 10 → 7"
//      · the hub's logAct called 13× in one second (ms apart) → ONE entry; another second / another person → kept
//      · the merge of lead copies (BIDMERGE core — the server's, verbatim —, the Leads "merge duplicates") → one per line
//      · stored duplicates: the read / list-write de-duplication (window._gcActUniq) keeps one; the panel timeline folds them
//        into one row with n = 13
//      · the patch is idempotent ("already patched")
//   B. the CRM (offline harness): a lead holding 13 stored "Priority 10" lines (one second, ms apart) → the lead panel shows the
//      line ONCE with "×13"; tapping 10 again adds nothing; tapping 7 → ONE "Priority 10 → 7"; the save keeps one "Priority 10".
// Usage: node tools/tests/test_PRIODUP.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; GC_NO_BROWSER=1 → A only)
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const BASE = Date.parse('2026-12-08T19:54:00.000Z');
const OWNER = 'Owner One';
const prioLines = l => (l.activity || []).filter(a => a && a.type === 'priority');

console.log('A. node');
/* the hub's logAct and the priority mutator, as the build has them; nowIso ticks 7 ms per call (the same second) */
let CLOCK = BASE;
const ctx = { arr: v => Array.isArray(v) ? v : [], s: v => v == null ? '' : String(v).trim(), nowIso: () => new Date(CLOCK += 7).toISOString(), myName: () => OWNER, myEmail: () => '',
  prioOf: l => { const p = Math.round(+(l && l.priority)); return p >= 1 && p <= 10 ? p : 0; }, Date, Math, isFinite, Object, Array, String, JSON };
ctx.W = ctx; ctx.window = ctx;
vm.createContext(ctx);
const pd = /<script id="gc-patch-priodup">([\s\S]*?)<\/script>/.exec(html);
if (pd) vm.runInContext('(function(window){' + pd[1] + '})(this)', ctx);
const la = /function logAct\(l, type, text\)\{[^\n]*/.exec(html);
ok(!!la, 'the hub\'s logAct found');
vm.runInContext(la[0].replace(/\/\*[^*]*\*\/\s*$/, ''), ctx);
const sp = /return patchLead\(id, (function\(l\)\{ var was = prioOf\(l\);[^\n]*?logAct\(l, 'priority', [^\n]*?\); \})\)/.exec(html);
ok(!!sp, 'the priority save\'s mutator found');
vm.runInContext('function mutFor(p, at){ return ' + sp[1] + '; }', ctx);
const setOn = (l, p) => { const c = JSON.parse(JSON.stringify(l)); ctx.mutFor(p, new Date(BASE).toISOString())(c); return c; };
/* the merge of lead copies, as the build has it (BIDMERGE core, the server's verbatim) */
const coreTxt = (() => { const a = html.indexOf('/* CORE-BEGIN'), b = html.indexOf('/* CORE-END */'); return a >= 0 && b > a ? html.slice(a, b) : ''; })();
const cctx = { module: { exports: {} }, console, Date, Math, JSON, Object, Array, String, RegExp, isFinite, parseInt, parseFloat }; vm.createContext(cctx);
vm.runInContext(coreTxt, cctx); const BM = cctx.module.exports;
ok(typeof BM.mergeLeads === 'function', 'the BIDMERGE core (merge of lead copies) found');
/* ASGTEXT's de-duplication (window._gcActUniq) + the panel timeline fold, as the build has them */
const ablk = /<script id="gc-patch-asgtext">([\s\S]*?)<\/script>/.exec(html);
const STORE = {};
const AW = { document: { hidden: false, addEventListener(){} }, console: { log(){} }, setTimeout: () => 0, setInterval: () => 0, addEventListener(){}, Promise, JSON, Date, Math, Object, Array, String, WeakMap, isFinite,
  localStorage: { getItem: k => STORE[k] == null ? null : STORE[k], setItem: (k, v) => { STORE[k] = String(v); } }, __GC_AUTH__: { email: () => '' }, _crm: { users: [] }, fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }) };
vm.createContext(AW);
if (pd) vm.runInContext('(function(window){' + pd[1] + '})(this)', AW);
vm.runInContext('(function(window){' + ablk[1] + '})(this)', AW);

{
  const lead = { id: 'L1', name: 'Demo Office Reroof', activity: [{ type: 'note', text: 'Called the GC', at: '2026-12-08T15:00:00.000Z', by: OWNER }] };
  /* one tap on "10": the overlay copy, the list copy, a React updater run again, the disk fallback — each runs the mutator */
  const copies = [setOn(lead, 10), setOn(lead, 10), setOn(lead, 10), setOn(lead, 10)];
  ok(copies.every(c => c.priority === 10 && prioLines(c).length === 1 && prioLines(c)[0].text === 'Priority 10'), 'each copy carries one "Priority 10" (ms apart)', copies.map(c => prioLines(c).map(a => a.at)));
  const merged = BM.mergeLeads(copies[0], copies.slice(1), { at: '2026-12-08T20:00:00.000Z', by: 'GrayCo' });
  ok(prioLines(merged).length === 1, 'setting the priority once logs ONCE: the copies merged (BIDMERGE core) keep one "Priority 10"', prioLines(merged).map(a => a.at));
  ok(merged.activity.some(a => a.text === 'Called the GC'), '…the other history is kept');
  const u = AW._gcActUniq(copies.reduce((acc, c) => acc.concat(c.activity), []));
  ok(u.filter(a => a.type === 'priority').length === 1 && u.filter(a => a.text === 'Called the GC').length === 1, 'the list-write de-duplication (window._gcActUniq) keeps one of each', u.map(a => a.text));
  /* re-entrant: the mutator run again on the copy that already holds the change */
  const again = setOn(copies[0], 10);
  ok(prioLines(again).length === 1 && !prioLines(again).some(a => /10 → 10/.test(a.text)), 're-saving the same value (a re-entrant save / the same number tapped again) logs nothing', prioLines(again).map(a => a.text));
  const seven = setOn(again, 7);
  ok(seven.priority === 7 && prioLines(seven).length === 2 && prioLines(seven)[1].text === 'Priority 10 → 7', 'a real change (10 → 7) logs ONE "Priority 10 → 7"', prioLines(seven).map(a => a.text));
}
{
  const l = { activity: [] }; CLOCK = BASE;
  for (let i = 0; i < 13; i++) ctx.logAct(l, 'priority', 'Priority 10');
  ok(l.activity.length === 1, 'logAct called 13× in one second (ms apart) → ONE entry (the same type + value + second never twice)', l.activity.map(a => a.at));
  CLOCK = BASE + 5000; ctx.logAct(l, 'priority', 'Priority 10');
  ok(l.activity.length === 2, '…the same line in another second is kept (real history)', l.activity.length);
}
{
  /* stored duplicates (what the screenshot shows): 13 lines, one second, ms apart, the same person */
  const act = Array.from({ length: 13 }, (_, i) => ({ type: 'priority', text: 'Priority 10', at: new Date(BASE + i * 9).toISOString(), by: OWNER }));
  act.push({ type: 'priority', text: 'Priority 10', at: new Date(BASE + 2000).toISOString(), by: 'Office Admin' }, { type: 'note', text: 'n' });
  const u = AW._gcActUniq(act);
  ok(u.length === 3 && u[0] === act[0] && u[1].by === 'Office Admin' && u[2].text === 'n', 'stored: 13 "Priority 10" in one second → one kept (the first); another person / another second and an undated note stay', u.map(a => [a.text, a.at, a.by]));
  ok(act.length === 15, 'the stored history object is not changed (the copy is cleaned on the next save)');
  const fold = ctx._gcPrioDup && ctx._gcPrioDup.fold;
  const tl = act.map(h => ({ at: h.at, t: '⭐ ' + h.text, by: h.by })).sort((x, y) => String(y.at).localeCompare(String(x.at)));
  const f = fold ? fold(tl) : tl;
  const p10 = f.filter(r => r.t === '⭐ Priority 10' && r.by === OWNER);
  ok(p10.length === 1 && p10[0].n === 13, 'the panel timeline folds the 13 identical lines into one row, n = 13', f.map(r => [r.t, r.by, r.n || 1]));
  const lead = { id: 'L9', activity: act }, lead2 = { id: 'L10', activity: act.slice(0, 5) };
  const m = BM.mergeLeads(lead, [lead2], { at: '2026-12-08T20:00:00.000Z', by: 'GrayCo' });
  ok(m.activity.filter(a => a.type === 'priority' && a.by === OWNER).length === 1, 'the merge of two copies each holding the stored duplicates keeps one', m.activity.filter(a => a.type === 'priority').length);
}
/* the Leads "merge duplicates" (mergeInto) uses the same key */
ok(/keep\.activity = uniqBy\(\[\]\.concat\.apply\(\[\], all\.map\(function\(l\)\{ return arr\(l\.activity\); \}\)\), function\(a\)\{ var t = Date\.parse\(s\(a\.at\)\); return \(isFinite\(t\) \? Math\.floor\(t \/ 1000\)/.test(html), 'the Leads "merge duplicates" keeps one entry per (second, type, text, person)');
/* server copy in step */
{
  const lib = fs.readFileSync(path.join(build, 'netlify/functions/_lib/bid-merge.js'), 'utf8');
  const core = lib.slice(lib.indexOf('/* CORE-BEGIN'), lib.indexOf('/* CORE-END */') + 14);
  ok(html.includes(core), 'the server\'s _lib/bid-merge.js core is in the page verbatim (the same merge key on the server)');
}
/* idempotent */
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'prio-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, html);
  let out = ''; try { out = execFileSync('python3', [path.join(build, 'tools/patch_PRIODUP.py'), f]).toString(); } catch (e) { out = String(e.message); }
  ok(/already patched/.test(out) && fs.readFileSync(f, 'utf8') === html, 'the patch run again → "already patched", nothing changed', out.slice(0, 200));
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (process.env.GC_NO_BROWSER) { console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0); }

console.log('B. the CRM (offline harness)');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, sleep, waitFor, cset, cget, signIn, ACCOUNTS } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), ADMN = ACCOUNTS[ADMIN].name;
cset('users', Object.keys(ACCOUNTS).map(e => ({ id: ACCOUNTS[e].id, name: ACCOUNTS[e].name, email: e, role: ACCOUNTS[e].role === 'admin' ? 'Admin' : ACCOUNTS[e].role === 'office' ? 'Office' : 'Estimator', active: true })));
const ago = m => new Date(Date.now() - m * 60e3).toISOString();
const T0 = Date.now() - 90 * 60e3;
const DUPS = Array.from({ length: 13 }, (_, i) => ({ type: 'priority', text: 'Priority 10', at: new Date(T0 + i * 11).toISOString(), by: ADMN }));
cset('leads', [{ id: 'L_dup', name: 'Demo Office Reroof', stage: 'New Lead', status: 'new', type: 'Residential', source: 'Website', createdAt: ago(120), updatedAt: ago(60), priority: 10, prioritySetAt: new Date(T0).toISOString(), prioritySetBy: ADMN, activity: DUPS.concat([{ type: 'note', text: 'Called the owner', at: ago(100), by: ADMN }]) }]);
const lead = id => { let v = cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(l => l && l.id === id) || null; };
const cpu = await computer('PRIO', { build });
try {
  await signIn(cpu, ADMIN, 12000);
  const p = cpu.page();
  await p.evaluate(() => window._setView && window._setView('leads'));
  await waitFor(cpu, () => !!document.querySelector('#gc-leads-hub tr[data-gcl-id="L_dup"]'), null, 60000);
  await p.evaluate(() => window._gcLeadsHub.open('L_dup'));
  const tl = await waitFor(cpu, () => { const d = document.getElementById('gcl-drawer'); return d && /Called the owner/.test(d.textContent) ? d.innerText : null; }, null, 15000);
  const n10 = (String(tl || '').match(/⭐ Priority 10\b(?! →)/g) || []).length;
  ok(n10 === 1, 'the lead panel shows the 13 stored "⭐ Priority 10" lines ONCE', { shown: n10 });
  const xn = await p.evaluate(() => { const b = document.querySelector('#gcl-drawer [data-gcl-xn]'); return b ? b.textContent : null; });
  ok(xn === '×13', '…with a small "×13" badge', xn);
  /* tap 10 again: nothing new */
  await p.evaluate(() => { const b = document.querySelector('#gcl-drawer [data-gcl-prio="10"]'); if (b) b.click(); });
  await sleep(3000);
  const cr = await p.evaluate(() => { const l = ((window._crm && window._crm.leads) || []).find(y => y && y.id === 'L_dup'); return l ? (l.activity || []).filter(a => a.type === 'priority').map(a => a.text) : null; });
  ok(cr && cr.filter(t => /→/.test(t)).length === 0, 'tapping the same number (10) again adds no line', cr);
  /* tap 7: one line */
  await waitFor(cpu, () => !!document.querySelector('#gcl-drawer [data-gcl-prio="7"]'), null, 10000);
  await p.evaluate(() => { const b = document.querySelector('#gcl-drawer [data-gcl-prio="7"]'); if (b) b.click(); });
  let x = null; for (let i = 0; i < 60 && !(x && +x.priority === 7); i++) { await sleep(400); x = lead('L_dup'); }
  await sleep(2500); x = lead('L_dup');
  const pl = ((x && x.activity) || []).filter(a => a.type === 'priority').map(a => a.text);
  ok(x && +x.priority === 7 && pl.filter(t => t === 'Priority 10 → 7').length === 1, 'tapping 7 → saved with ONE "Priority 10 → 7"', pl);
  ok(pl.filter(t => t === 'Priority 10').length === 1 && ((x && x.activity) || []).some(a => a.text === 'Called the owner'), 'the save keeps ONE of the 13 stored "Priority 10" (the rest of the history untouched)', pl);
  ok(!cpu.errs.length, 'no page errors', cpu.errs.slice(0, 3));
} finally { try { await cpu.close(); } catch (e) {} }
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
