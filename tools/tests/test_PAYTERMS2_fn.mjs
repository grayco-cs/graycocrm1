// test_PAYTERMS2_fn.mjs [repo] — patch PAYTERMS2 in node (vm), MADE-UP jobs and money (owner 12/17):
//   · the drag rule: a 25/50/25 schedule bills the milestone passed (several at once → one invoice); pay on completion / no schedule
//     bills only at 100% (the final invoice, due completion + the job's 15 / 30 days); dragging back never bills; an invoice already
//     made is never billed twice; an Undo-archived one does not count; no contract → a note, no invoice; insurance / pay apps skipped
//   · the portal's one invoice rule: an invoice with visibleAt in the future is not the customer's yet
//   · each PM's default record keeps terms + due days (15 default, 30 when picked)
//   · the switch is ON by default (page + server registry); the server never sweeps; the slider has no pop-ups; no 1-day grace for a drag
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module';
const ARG = path.resolve(process.argv[2] || '.');
const ROOT = fs.statSync(ARG).isDirectory() ? ARG : path.dirname(ARG);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const require = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const blockOf = (open) => { const i = html.indexOf(open); if (i < 0) return ''; return html.slice(i + open.length, html.indexOf('\n</script>', i)); };
const read = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };

console.log('1. the drag rule (window._gcPayTerms2.core)');
const B = blockOf('<script id="gc-patch-payterms2">');
ok(B.length > 5000, 'index.html has <script id="gc-patch-payterms2">');
let K = null;
try {
  const doc = { addEventListener() {}, getElementById() { return null; }, createElement() { return { style: {}, setAttribute() {}, appendChild() {} }; }, head: { appendChild() {} }, body: { appendChild() {} } };
  const w = { document: doc, console: { log() {}, warn() {} } }; w.window = w;
  const ctx = vm.createContext(Object.assign(w, { JSON, Math, Date, String, Array, Object, RegExp, Promise, parseFloat, parseInt, isFinite, isNaN, setTimeout: () => 0, clearTimeout() {} }));
  vm.runInContext(B, ctx); K = w._gcPayTerms2 && w._gcPayTerms2.core;
} catch (e) { ok(false, 'the block runs in node', String(e && e.stack || e).slice(0, 300)); }
ok(!!(K && K.plan && K.kindOf), 'the pure rule is there without a page');
if (K) {
  const T = '2026-12-17';
  const J = (o) => Object.assign({ id: 'PJ1', name: 'Sample Deck Job', contract: 20000, pct: 0 }, o);
  const D25 = J({ drawSchedule: '25/50/25' });
  let r = K.plan(D25, 0, 30, [], T);
  ok(r.what === 'draw' && r.amt === 5000 && r.label === 'Draw #1' && /^Draw 1 /.test(r.drawType), 'drag past 25 on a 25/50/25 job → Draw #1, $5,000', r);
  r = K.plan(D25, 0, 80, [], T);
  ok(r.what === 'draw' && r.amt === 15000 && r.label === 'Draw #1 + #2', 'past 25 and 75 at once → ONE invoice "Draw #1 + #2", $15,000', r);
  const inv1 = { id: 'I1', pid: 'PJ1', type: 'client', amt: 5000, status: 'sent', visibleAt: '2026-12-17T10:02:00Z' };
  r = K.plan(D25, 25, 30, [inv1], T);
  ok(r.what === 'none', 'Draw #1 already made → a re-drag inside the same step makes nothing (never twice)', r);
  r = K.plan(D25, 30, 80, [inv1], T);
  ok(r.what === 'draw' && r.amt === 10000 && r.label === 'Draw #2', 'then past 75 → Draw #2, $10,000 (contract × 75% − $5,000 billed)', r);
  r = K.plan(D25, 30, 80, [Object.assign({}, inv1, { status: 'void', archived: true })], T);
  ok(r.what === 'draw' && r.amt === 15000, 'an Undo-archived invoice does not count as billed', r);
  r = K.plan(D25, 80, 20, [inv1], T);
  ok(r.what === 'none', 'dragging back never makes (or removes) an invoice', r);
  r = K.plan(D25, 0, 100, [], T);
  ok(r.what === 'final' && r.amt === 20000 && r.drawType === 'Final (100%)', '0 → 100 with nothing billed → ONE final invoice for the whole contract', r);
  const OC = J({ payOnCompletion: true, drawMode: 'plan', drawPlan: { key: 'oncomp' }, payTerms: 'net15', payTermsDays: 15 });
  ok(K.kindOf(OC) === 'oncomp', 'a pay-on-completion job is its own kind');
  r = K.plan(OC, 0, 90, [], T);
  ok(r.what === 'none', 'pay on completion: drag to 90 → nothing', r);
  r = K.plan(OC, 90, 100, [], T);
  ok(r.what === 'final' && r.amt === 20000 && r.due === '2027-01-01' && r.days === 15 && !/draw/i.test(r.desc + ' ' + r.label + ' ' + r.drawType), 'drag to 100 → the final invoice, due completion + 15 days (2027-01-01), no "Draw" wording', r);
  r = K.plan(Object.assign({}, OC, { payTermsDays: 30, payTerms: 'net30' }), 90, 100, [], T);
  ok(r.what === 'final' && r.due === '2027-01-16', '… with 30 days → due 2027-01-16', r);
  r = K.plan(OC, 90, 100, [{ id: 'IF', pid: 'PJ1', type: 'client', amt: 20000, status: 'sent' }], T);
  ok(r.what === 'none', 'the final invoice already there → a second drag to 100 makes nothing', r);
  const NS = J({ drawSchedule: '' });
  ok(K.kindOf(NS) === 'none', 'no draw schedule → "none"');
  ok(K.plan(NS, 0, 60, [], T).what === 'none' && K.plan(NS, 60, 100, [], T).what === 'final' && K.plan(NS, 60, 100, [], T).days === 15, 'no schedule: only 100% bills — the final invoice (15 days when the job has no terms)');
  ok(K.plan(J({ contract: 0, payOnCompletion: true }), 0, 100, [], T).what === 'nocontract', 'no contract amount → "nocontract" (a note, no invoice)');
  ok(K.plan(J({ contract: 0, drawSchedule: '25/50/25' }), 0, 10, [], T).what === 'none', 'no contract, no milestone crossed → nothing at all');
  ok(K.plan(J({ drawMode: 'insurance', drawSchedule: '50/50' }), 0, 100, [], T).what === 'none' && K.plan(J({ payApps: [{ id: 'a' }] }), 0, 100, [], T).what === 'none', 'insurance (as the carrier pays) and pay-application jobs are skipped');
  ok(K.plan(J({ drawMode: 'plan', drawPlan: { key: 'dep5050', rows: [] } }), 0, 60, [], T).what === 'plan', 'a proposal schedule (PAYTERMS rows) → its own milestone invoices');
  ok(K.WIN_MS === 120000, 'the Undo window is 2 minutes');
}

console.log('2. the portal: visibleAt');
try {
  const OS = require(path.join(ROOT, 'onesource-core.js'));
  const base = { id: 'X', pid: 'P', type: 'client', amt: 100, status: 'sent' };
  ok(OS.inv.isCustomer(Object.assign({}, base, { visibleAt: new Date(Date.now() + 90e3).toISOString() })) === false, 'visibleAt in 90 s → not the customer\'s yet (portal list, Pay, e-mail card)');
  ok(OS.inv.isCustomer(Object.assign({}, base, { visibleAt: new Date(Date.now() - 1e3).toISOString() })) === true, 'visibleAt passed → shown');
  ok(OS.inv.isCustomer(base) === true, 'an invoice without visibleAt → as before');
  ok(OS.inv.isCustomer(Object.assign({}, base, { status: 'void', archived: true, visibleAt: new Date(Date.now() - 1e3).toISOString() })) === false, 'an Undo-archived one → never shown');
} catch (e) { ok(false, 'onesource-core loads', String(e).slice(0, 200)); }

console.log('3. each PM\'s default (PROPTERMS prefOk)');
try {
  const PTB = blockOf('<script id="gc-patch-propterms">');
  const pick = (re) => { const m = re.exec(PTB); return m ? m[0] : ''; };
  const src = [pick(/function s\(v\)\{[^\n]*\n/), pick(/function low\(v\)\{[^\n]*\n/), pick(/function num\(v\)\{[^\n]*\n/), pick(/var PAY = \[[^\n]*\n/), pick(/function payKey\(k\)\{[^\n]*\n/),
    (() => { const i = PTB.indexOf('function prefOk(v){'); if (i < 0) return ''; const j = PTB.indexOf('\nfunction ', i + 10); return PTB.slice(i, j); })()].join('\n');
  const c = vm.createContext({ parseFloat, isFinite, Math, String }); vm.runInContext(src + '\nthis.prefOk = prefOk;', c);
  const a = c.prefOk({ terms: 'oncomp', due: 30 }), b = c.prefOk({ terms: 'oncomp' }), d = c.prefOk({ pay: 'net30', days: 30, final: '' }), e = c.prefOk({ terms: 'draw' });
  ok(a && a.terms === 'oncomp' && a.due === 30 && a.pay === 'net30' && a.days === 30 && a.final === 'completion', 'Pay on completion, 30 days → net30, final on completion', a);
  ok(b && b.terms === 'oncomp' && b.due === 15 && b.pay === 'net15', 'Pay on completion without days → 15 (the default)', b);
  ok(d && d.pay === 'net30' && !d.terms, 'an older record (payment terms only) still reads', d);
  ok(e && e.terms === 'draw' && e.pay === '', 'Draw schedule only → GrayCo\'s payment terms stay', e);
  ok(/savePrefFor: savePrefFor/.test(PTB) && /if \(p\.drawPlan\.key === 'oncomp'\) return plus\(/.test(PTB) && /data-pt-terms="oncomp"/.test(PTB) && /data-pt-due="30"/.test(PTB), 'the builder has the control; an admin can save anyone\'s default; a pay-on-completion invoice is due completion + its days');
} catch (e) { ok(false, 'prefOk runs', String(e && e.stack || e).slice(0, 300)); }

console.log('4. switches, the server, no pop-ups');
ok(/\['progress_autodraw', 'rec', 'C', 0, 1, 'page'/.test(html), 'index.html: "Progress-slider auto-draw" ON by default');
ok(/\['progress_autodraw', 'rec', 'C', 0, 1, 'page'/.test(read('netlify/functions/_lib/automations.js')), 'the server registry: ON by default');
const SJ = read('netlify/functions/_lib/srvjobs.js'), jd = SJ.slice(SJ.indexOf('async function jobDraws'), SJ.indexOf('async function jobDraws') + 600);
ok(/return Object\.assign\(out, \{ drag: true \}\)/.test(jd), 'the server\'s progress_autodraw job never sweeps every job (a person\'s drag bills)');
const a0 = html.indexOf('window._gcBillDraw = function(pid, drawNum){'), b0 = html.indexOf('// ── ACCOUNTS: who we bill', a0), seg = html.slice(a0, b0);
ok(a0 > 0 && !/(^|[^\w.])alert\(/.test(seg), 'the slider / draw button never call alert() (notes instead)', (seg.match(/.{40}alert\(.{40}/) || [])[0]);
ok(/window\._gcPayTerms2\.drag\(proj, pct\)/.test(seg), 'a person\'s drag goes to the drag rule');
ok(/_gcPayTerms2\.owns\(p0\)/.test(read('stagesync.js')), 'no 1-day grace for a move the drag rule bills');
ok(/'data-fi-line'/.test(read('portal.html')), 'the portal\'s Final invoice card says when it is due');
const QB = blockOf('<script id="gc-patch-quickest">');
ok(/data-qe="terms" data-v="oncomp"/.test(QB) && /drawPlan: st\.terms === 'oncomp' \? \{ key: 'oncomp'/.test(QB), 'the phone\'s Quick estimate: the control, saved as drawPlan oncomp');
ok(read('tools/propterms.js').trim() === blockOf('<script id="gc-patch-propterms">').trim() && read('tools/quickest_tail.js').trim() === QB.trim() && read('tools/payterms2_tail.js').trim() === B.trim(), 'tools copies are identical to their index.html blocks');
ok(!/\bSteven\b/i.test(B + QB), 'no person\'s name in the code (by role and the person\'s own record)');

console.log('\nPAYTERMS2_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
