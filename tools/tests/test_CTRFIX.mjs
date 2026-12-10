// test_CTRFIX.mjs <build-dir> — patch CTRFIX (owner 12/10: Company view, Contracted 1.6M -> 1.14M -> back -> down again; Backlog
// 0.50M -> 15.8K; Billed unchanged). The drop was exactly the jobs whose contract the contract reader had filled from their signed
// papers: an older copy of those jobs (contract 0, no signed date, an old status) was on the screen for a while.
// Made-up jobs and amounts only.
//   A  the rule (node, the page's own CONTOTAL script): once a job's filled contract has been seen, an older copy (shorter contract
//      log, contract 0) does not take it off Contracted / Backlog; a newer entry (an ↩ Undo) does; an old status does not beat a
//      newer one; a real later status change (completed with a stamp) wins; jobs never seen filled count as before
//   B  the CRM in the harness, owner on the desk computer, Company view: the tiles say "loading…" (not a partial total) until the
//      first pull; then Contracted / Backlog stay the same through 12 syncs in which another device keeps sending the OLD copy of
//      the filled jobs (re-stamped "updated now", as an old phone's start-up sweep does) and old copies reach the screen directly
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const build = path.resolve(process.argv[2] || '.');
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

const SIGNED = '2026-12-04T21:27:43.390Z', FILLED = '2026-12-09T02:24:19.000Z';
const base = { id: 'JA', name: 'Alpha Hall', client: 'Alpha Client', status: 'completed', contract: 100000, startDate: '2026-03-01', completionDate: '2026-06-01', created: '2026-02-01', updatedAt: '2026-12-01T10:00:00.000Z' };
function oldCopy(i, stamp){ return { id: 'JF' + i, name: 'Filled Job ' + i, client: 'Filled Client ' + i, status: 'active', contract: 0, startDate: '2026-11-20', created: '2026-11-01', updatedAt: stamp || '2026-12-07T10:00:00.000Z' }; }
function filled(i){
  const amt = 50000 * i, src = { kind: 'doc', via: 'contractamt', docId: 'D' + i, file: 'Contract ' + i + ' signed.pdf', amount: amt, signedAt: SIGNED, at: FILLED };
  return Object.assign(oldCopy(i), { contract: amt, contractSignedAt: SIGNED, contractFrom: src, updatedAt: FILLED,
    contractLog: [{ id: 'cl' + i, at: FILLED, by: 'Office Person', how: 'signed', src, was: { status: 'active', contract: 0 }, now: { status: 'active', contract: amt } }],
    _fe: { contract: { v: amt, at: FILLED, by: 'office@example.test', was: [0] }, contractFrom: { v: src, at: FILLED, by: 'office@example.test', was: [] }, contractSignedAt: { v: SIGNED, at: FILLED, by: 'office@example.test', was: [] } } });
}
const FRESH = [base, filled(1), filled(2), filled(3)];
// 2026: Contracted = 100,000 (JA) + 50,000 + 100,000 + 150,000; Backlog = the three open filled jobs, nothing billed = 300,000
const WANT_C = 400000, WANT_B = 300000;

/* ── A. the rule ── */
console.log('A. the rule');
const a = INDEX.indexOf('<script id="gc-patch-contotal">');
ok(a >= 0 && INDEX.indexOf('__GC_PATCH_CTRFIX__') > 0, 'CONTOTAL + CTRFIX are in the page');
const core = INDEX.slice(a + 31, INDEX.indexOf('</script>', a));
const mk = () => { const w = { _crm: { cos: [], projects: [] } }; w.window = w; new Function('window', core)(w); return w; };
{
  const w = mk(), M = w._gcDashMoney;
  ok(M.contracted(FRESH, 2026) === WANT_C && M.backlog(FRESH, 2026, []) === WANT_B, 'the current copies: Contracted 400,000 · Backlog 300,000', [M.contracted(FRESH, 2026), M.backlog(FRESH, 2026, [])]);
  const OLD = [base, oldCopy(1, new Date().toISOString()), oldCopy(2, new Date().toISOString()), oldCopy(3)];
  ok(M.contracted(OLD, 2026) === WANT_C && M.backlog(OLD, 2026, []) === WANT_B, 'then the OLD copies (contract 0, no signed date, re-stamped now): still 400,000 / 300,000', [M.contracted(OLD, 2026), M.backlog(OLD, 2026, [])]);
  const w2 = mk();
  ok(w2._gcDashMoney.contracted(OLD, 2026) === 100000, 'a page that never saw the filled copies counts the old ones as they are (no guessing)');
  const w3 = mk(); w3._crm.projects = FRESH.slice();
  ok(w3._gcDashMoney.contracted(OLD, 2026) === WANT_C, 'the CRM\'s own list counts as seen (the screen hands the tile an older copy)');
  // an undo is a NEWER log entry: it wins
  const undone = Object.assign({}, filled(2), { contract: 0, contractFrom: { cleared: '2026-12-10T12:00:00.000Z' }, contractSignedAt: '', contractLog: filled(2).contractLog.map(x => Object.assign({}, x, { undone: { at: '2026-12-10T12:00:00.000Z' } })).concat([{ id: 'u2', at: '2026-12-10T12:00:00.000Z', how: 'undo', of: 'cl2', was: { contract: 100000 }, now: { contract: 0 } }]) });
  ok(M.contracted([base, filled(1), undone, filled(3)], 2026) === WANT_C - 100000, 'an ↩ Undo (a newer log entry) takes the contract off at once');
  // status: an old copy's status does not beat a newer status; a newer status does
  const w4 = mk(), M4 = w4._gcDashMoney;
  const act = Object.assign(filled(1), { statusChangedAt: '2026-12-10T20:30:02.000Z', statusLog: [{ from: 'bidding', to: 'active', at: '2026-12-10T20:30:02.000Z' }] });
  M4.contracted([act], 2026);
  ok(M4.contracted([Object.assign({}, act, { status: 'bidding', statusChangedAt: '', statusLog: [] })], 2026) === 50000, 'an old copy at "bidding" (no newer status stamp) does not take an active job off');
  ok(M4.contracted([Object.assign({}, act, { status: 'lost', statusChangedAt: '2026-12-10T21:00:00.000Z' })], 2026) === 0, 'a newer status (lost, stamped later) wins at once');
  ok(typeof M.ready === 'function' && M.ready() === true, 'ready() is true where the page has no pull counter (as before)');
}
ok(/window\._gcPullsDone = function\(\)\{ return __gcPullDoneN; \}/.test(INDEX), 'the pull counter is readable (window._gcPullsDone)');
ok((INDEX.match(/window\._gcDashMoney\.ready&&!window\._gcDashMoney\.ready\(\)\)\?"loading…"/g) || []).length === 7, 'the seven money tiles wait for the first pull');

/* ── B. the CRM ── */
console.log('B. the Dashboard, owner, desk computer, Company view, repeated syncs');
const H = await import(pathToFileURL(process.env.GC_HARNESS || SP + '/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor } = H;
const money = t => { const m = /-?\$?-?[\d,]+(\.\d+)?/.exec(String(t || '')); return m ? +m[0].replace(/[$,]/g, '') : NaN; };
try {
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Owner One', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', FRESH); cset('invs', []); cset('invoices', []); cset('cos', []); cset('expenses', []); cset('schedule', []); cset('leads', []);
  const A = await computer('wjohnson@grayco-cs.com', { build });
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await signIn(A, 'wjohnson@grayco-cs.com', 30000);
  await waitFor(A, () => document.readyState === 'complete' && !!window._gcYearMoney && (window._crm && (window._crm.projects || []).length >= 4), null, 240000);
  await A.ev(() => window._setView('dashboard')); await sleep(2500);
  const tiles = () => A.ev(() => { const els = [...document.querySelectorAll('#root div')]; const g = l => { const e = els.find(x => x.childElementCount === 0 && x.textContent.trim() === l); return e && e.nextElementSibling ? e.nextElementSibling.textContent.trim() : null; };
    return { c: g('Contracted'), b: g('Backlog (unbilled)'), billed: g('Billed (invoices sent)'), view: (document.body.innerText.match(/Company-wide view|My jobs/) || [''])[0] }; });
  // the gate: pretend no pull has finished yet
  await A.ev(() => { window.__ctrPD = window._gcPullsDone; window._gcPullsDone = () => 0; window.dispatchEvent(new Event('gc-sync-updated')); });
  await A.ev(() => window._setView('projects')); await sleep(800); await A.ev(() => window._setView('dashboard')); await sleep(1500);
  const g0 = await tiles();
  ok(g0.c === 'loading…' && g0.b === 'loading…' && g0.billed === 'loading…', 'before the first pull: Contracted / Backlog / Billed say "loading…", never a partial total', g0);
  await A.ev(() => { window._gcPullsDone = window.__ctrPD; });
  await A.ev(() => window._setView('projects')); await sleep(800); await A.ev(() => window._setView('dashboard')); await sleep(2000);
  const g1 = await tiles();
  ok(money(g1.c) === WANT_C && money(g1.b) === WANT_B && g1.view === 'Company-wide view', 'after the pull: Contracted $400,000 · Backlog $300,000 (Company-wide view)', g1);
  // repeated syncs: another device keeps pushing its OLD copy, re-stamped "updated now"; old copies also reach the screen directly
  const seen = {};
  for (let k = 0; k < 12; k++) {
    const stamp = new Date().toISOString();
    cset('projects', [Object.assign({}, base, { updatedAt: stamp }), oldCopy(1, stamp), oldCopy(2, stamp), oldCopy(3, stamp)]);
    if (k % 3 === 1) await A.ev(st => { if (window._setProjects) window._setProjects(prev => prev.map(p => { const o = st.find(x => x.id === p.id); return o ? Object.assign({}, o) : p; })); }, [oldCopy(1, stamp), oldCopy(2, stamp), oldCopy(3, stamp)]);
    try { await A.ev(() => window._gcPullNow && window._gcPullNow()); } catch (e) {}
    for (let j = 0; j < 4; j++) { await sleep(500); const t = await tiles(); const key = t.c + ' | ' + t.b; seen[key] = (seen[key] || 0) + 1; }
  }
  const keys = Object.keys(seen);
  ok(keys.length === 1 && money(keys[0].split(' | ')[0]) === WANT_C && money(keys[0].split(' | ')[1]) === WANT_B, 'through 12 syncs with old copies: Contracted / Backlog never move (48 looks)', seen);
  ok(!errs.length, 'no page errors', errs);
  await A.close();
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 400)); }
console.log(`\nCTRFIX ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
