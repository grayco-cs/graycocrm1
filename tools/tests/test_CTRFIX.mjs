// test_CTRFIX.mjs <build-dir> — patch CTRFIX (owner 12/10: Company view, Contracted 1.6M -> 1.14M -> back -> down again; Backlog
// 0.50M -> 15.8K; Billed unchanged). The drop was exactly the jobs whose contract the contract reader had filled from their signed
// papers: an older copy of those jobs (contract 0, no signed date, an old status) was on the screen for a while.
// Made-up jobs and amounts only.
//   A  the rule (node, the page's own CONTOTAL script): once a job's filled contract has been seen, an older copy (shorter contract
//      log, contract 0) does not take it off Contracted / Backlog; a newer entry (an ↩ Undo) does; an old status does not beat a
//      newer one; a real later status change (completed with a stamp) wins; jobs never seen filled count as before
//   B  the CRM in the harness, owner on the desk computer, Company view: the tiles say "loading…" (not a partial total) until the
//      first pull's job list (20 s fallback); then Contracted / Backlog stay the same through 12 syncs in which another device keeps sending the OLD copy of
//      the filled jobs (re-stamped "updated now", as an old phone's start-up sweep does) and old copies reach the screen directly
//   C  (CTRFIX2) an old copy never wins: the union merge keeps the newer stamped status and contract in either order (a newer
//      stamped status / an Undo still win); a whole-list write carrying old copies leaves the cloud's newer jobs; an out-of-date
//      build never uploads the job list, even right after a tap ("Updating…" note, no alert; BOOTWATCH updates the page by itself)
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
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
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
  /* the boxes under the five numbers are drawn a moment after the page: wait for them */
  const tiles = async () => { await H.waitFor(A, () => { const y = new Date().getFullYear(); return [...document.querySelectorAll('#root div')].some(x => !x.childElementCount && [/* the old tile */ 'Contracted', 'Contracts signed ' + y].includes(x.textContent.trim())); }, null, 9000); return tiles0(); };
  const tiles0 = () => A.ev(() => { const els = [...document.querySelectorAll('#root div')]; const g = l => { const e = els.find(x => x.childElementCount === 0 && x.textContent.trim() === l); return e && e.nextElementSibling ? e.nextElementSibling.textContent.trim() : null; };
    const y = new Date().getFullYear(); return { c: g('Contracted') || g('Contracts signed ' + y), b: g('Backlog (unbilled)') || g('Backlog (signed, not billed)'), billed: g('Billed (invoices sent)'), view: (document.body.innerText.match(/Company-wide view|My jobs/) || [''])[0] }; });
  // the gate: pretend no pull has finished yet
  await A.ev(() => { window.__ctrPD = window._gcPullsDone; window.__ctrJP = window._gcJobsPulled; window._gcPullsDone = () => 0; window._gcJobsPulled = () => 0; window.__GC_CTR_T0__ = Date.now(); });
  await A.ev(() => window._setView('projects')); await sleep(800); await A.ev(() => window._setView('dashboard')); await sleep(1500);
  const g0 = await tiles();
  ok(g0.c === 'loading…' && g0.b === 'loading…' && g0.billed === 'loading…', 'before the first pull: Contracted / Backlog / Billed say "loading…", never a partial total', g0);
  ok(await A.ev(() => typeof window.__ctrJP === 'function' && window.__ctrJP() > 0), 'the job list of the first pull is marked (window._gcJobsPulled)');
  await A.ev(() => { window._gcPullsDone = window.__ctrPD; window._gcJobsPulled = () => Date.now(); });   /* only the JOBS are in: enough */
  await A.ev(() => window._setView('projects')); await sleep(800); await A.ev(() => window._setView('dashboard')); await sleep(1500);
  const gj = await tiles();
  ok(money(gj.c) === WANT_C, 'the jobs in (the rest of the pull not needed): the tiles draw', gj);
  await A.ev(() => { window._gcJobsPulled = () => 0; window._gcPullsDone = () => 0; window.__GC_CTR_T0__ = Date.now() - 21000; });
  await A.ev(() => window._setView('projects')); await sleep(800); await A.ev(() => window._setView('dashboard')); await sleep(1500);
  const gf = await tiles();
  ok(money(gf.c) === WANT_C, 'no answer at all: the tiles draw after 20 s anyway', gf);
  await A.ev(() => { window._gcPullsDone = window.__ctrPD; window._gcJobsPulled = window.__ctrJP; delete window.__GC_CTR_T0__; });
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

  console.log('C. an old copy never wins: the merges, the whole-list write, an out-of-date build');
  cset('projects', FRESH);
  try { await A.ev(() => window._gcPullNow && window._gcPullNow(true)); } catch (e) {}
  await sleep(2500);
  // a job a rule made active (statusLog) and the reader filled (contractLog); the old copy: "bidding", contract 0, re-stamped now
  const newer = Object.assign(filled(1), { statusChangedAt: '2026-12-10T20:30:02.000Z', statusLog: [{ from: 'bidding', to: 'active', at: '2026-12-10T20:30:02.000Z', why: 'signed' }] });
  const older = Object.assign(oldCopy(1, new Date(Date.now() + 60000).toISOString()), { status: 'bidding' });
  const JM = x => Object.assign({}, x, { id: 'JM1' });   /* the merge checks use their own job: the page learns every copy it sees */
  const m = await A.ev(([n, o]) => { const r = { }; for (const [k, a, b] of [['oldSecond', [n], [o]], ['oldFirst', [o], [n]]]) { const u = window._gcUnionMerge('projects', a, b)[0]; r[k] = { status: u.status, contract: u.contract, signed: u.contractSignedAt || '' }; } return r; }, [JM(newer), JM(older)]);
  ok(m.oldSecond.status === 'active' && m.oldSecond.contract === 50000 && m.oldSecond.signed && m.oldFirst.status === 'active' && m.oldFirst.contract === 50000,
    'the union merge: an old copy stamped "updated now" keeps neither its "bidding" nor its contract 0 (either order)', m);
  const later = Object.assign({}, newer, { status: 'completed', statusChangedAt: '2026-12-11T09:00:00.000Z', statusLog: newer.statusLog.concat([{ from: 'active', to: 'completed', at: '2026-12-11T09:00:00.000Z' }]) });
  const m2 = await A.ev(([n, l]) => window._gcUnionMerge('projects', [n], [l])[0].status, [JM(newer), JM(later)]);
  ok(m2 === 'completed', 'a NEWER stamped status still wins (completed)', m2);
  const undo = Object.assign({}, newer, { contract: 0, contractSignedAt: '', contractLog: newer.contractLog.concat([{ id: 'u1', at: '2026-12-11T10:00:00.000Z', how: 'undo', of: 'cl1' }]),
    _fe: Object.assign({}, newer._fe, { contract: { v: 0, at: '2026-12-11T10:00:00.000Z', by: 'owner@example.test', was: [50000, 0] } }) });   /* an Undo is a person's edit (_gcxPatchJob stamps it) */
  const m3 = await A.ev(([n, u]) => window._gcUnionMerge('projects', [n], [u])[0].contract, [JM(newer), JM(undo)]);
  ok(m3 === 0, 'a NEWER contract-log entry (an Undo) still wins', m3);
  // the screen-hold park merge (__gcSafePark): a held list OLDER than the screen it was held on looked as if it edited every newer field
  const pk = await A.ev(([n, o]) => { const c = window._crm || (window._crm = {}); const keep = c.projects; let u = null;
    try { c.projects = [n]; const args = [[o]]; window.__gcSafePark('_setProjects', args, null); u = args[0]; } finally { c.projects = keep; }
    if (typeof u !== 'function') return { kind: typeof u }; const r = u([Object.assign({}, n)])[0]; return { kind: 'merge', status: r.status, contract: r.contract, signed: r.contractSignedAt || '' }; }, [JM(newer), JM(older)]);
  ok(pk.kind === 'merge' && pk.status === 'active' && pk.contract === 50000 && !!pk.signed, 'the screen-hold merge: an older held job list keeps neither its "bidding" nor its contract 0 on the screen', pk);
  // AUTOSTAGE counts a signed amount when the job has no contract: the signature's own stamp is contract state (no contract-log entry here)
  const sgn = Object.assign(oldCopy(7), { id: 'JM2', status: 'approved', statusChangedAt: '2026-12-10T21:00:00.000Z', statusLog: [{ from: 'estimating', to: 'approved', at: '2026-12-10T21:00:00.000Z', by: 'auto' }],
    contractSigned: { at: '2026-12-10T21:00:00.000Z', amount: 70000, rid: 'r7' }, updatedAt: '2026-12-10T21:00:00.000Z' });
  const sgOld = Object.assign(oldCopy(7, new Date(Date.now() + 60000).toISOString()), { id: 'JM2', status: 'estimating' });
  const m4 = await A.ev(([n, o]) => [[n], [o]].map((x, i) => { const u = window._gcUnionMerge('projects', i ? [o] : [n], i ? [n] : [o])[0]; return [u.status, !!(u.contractSigned && u.contractSigned.amount === 70000)]; }), [sgn, sgOld]);
  ok(m4.every(x => x[0] === 'approved' && x[1]), 'a job counted by its SIGNED amount (no contract typed): an old copy keeps neither its stage nor drops the signature (either order)', m4);
  // the whole-list write from a current build whose own copy is old: the cloud keeps the newer job
  cset('projects', [base, newer, filled(2), filled(3)]);
  const wr = await A.ev(async (list) => { try { await (window._supaUpsertNow || window._supaUpsert)('projects', list); return 'sent'; } catch (e) { return 'err ' + e.message; } },
    [Object.assign({}, base, { updatedAt: new Date().toISOString() }), older, oldCopy(2, new Date().toISOString()), oldCopy(3, new Date().toISOString())]);
  await sleep(2500);
  const c1 = (cget('projects') || []).find(p => p.id === 'JF1') || {}, c2 = (cget('projects') || []).find(p => p.id === 'JF2') || {};
  ok(c1.status === 'active' && c1.contract === 50000 && c2.contract === 100000, 'a whole-list write carrying old copies leaves the cloud\'s newer status / contracts in place (' + wr + ')', { JF1: [c1.status, c1.contract], JF2: c2.contract });
  // this computer's OWN newer change (an Undo, through _gcxPatchJob as the reader's ↩ Undo does: back to estimating, contract off): it goes up
  try { await A.ev(() => window._gcPullNow && window._gcPullNow(true)); } catch (e) {}
  await sleep(2500);
  const U = new Date().toISOString();
  const wr2 = await A.ev(async ([U, log, slog]) => window._gcxPatchJob('JF1', { status: 'estimating', statusChangedAt: U, statusLog: slog.concat([{ from: 'active', to: 'estimating', at: U, why: 'contract fill undone' }]),
    contract: 0, contractSignedAt: '', contractFrom: { cleared: U }, contractSkip: ['doc:D1'],
    contractLog: log.map(x => Object.assign({}, x, { undone: { at: U, by: 'Owner' } })).concat([{ id: 'u2', at: U, how: 'undo', of: 'cl1', now: { contract: 0, status: 'estimating' } }]) }, 'contract fill undone'),
    [U, newer.contractLog, newer.statusLog]);
  let c3 = {}; for (let i = 0; i < 30; i++) { await sleep(1000); c3 = (cget('projects') || []).find(p => p.id === 'JF1') || {}; if (c3.status === 'estimating') break; }
  await sleep(2000); c3 = (cget('projects') || []).find(p => p.id === 'JF1') || {};
  ok(wr2 && c3.status === 'estimating' && !(+c3.contract > 0), 'this computer\'s own NEWER change (an Undo) goes up to the cloud as made', { wr2, JF1: [c3.status, c3.contract] });
  // an out-of-date build: the job list is never uploaded, even right after a tap; "Updating…", no alert
  for (let i = 0, last = '', same = 0; i < 30 && same < 3; i++) { await sleep(1000); const x = JSON.stringify(cget('projects')); same = x === last ? same + 1 : 0; last = x; }   /* the Undo's push has settled */
  const before = JSON.stringify(cget('projects'));
  const st = await A.ev(async (list) => {
    window.__ctrUpd = 0; if (window._gcBootWatch) window._gcBootWatch.auto = function(){ window.__ctrUpd++; return true; };
    window._gcStaleGate._set('stale'); window._gcStaleGate._person();
    let res; try { await window._supaUpsert('projects', list); res = 'sent'; } catch (e) { res = 'held'; }
    let sb = 'none'; try { if (typeof window._gcSbPush === 'function') sb = String(await window._gcSbPush('projects', list.concat([{ id: 'JSB', name: 'sb path', status: 'bidding', updatedAt: new Date().toISOString() }]))); } catch (e) { sb = 'threw'; }   /* the sync's own path (sbWrite → gc_kv, no _supaUpsert) */
    let other; try { await window._supaUpsert('gc_ctr_probe', [{ id: 'x' }]); other = 'sent'; } catch (e) { other = 'held'; }
    const n = document.getElementById('gc-ctr-updating');
    const out = { res, other, sb, note: n ? n.textContent : null, upd: window.__ctrUpd, jobsHeld: window._gcStaleGate.info().jobsHeld || 0 };
    return out;
  }, [older]);
  await sleep(1500);
  const after = JSON.stringify(cget('projects'));
  await A.ev(() => window._gcStaleGate._set('current'));
  ok(st.res === 'held' && st.jobsHeld >= 2 && after === before && !after.includes('JSB'), 'an out-of-date build: the job list is held even right after a tap, by _supaUpsert and by the sync\'s own push (sbWrite); the cloud is untouched', st);
  ok(st.other === 'sent', 'other lists keep the existing rule (a person\'s own save right after a tap goes)', st);
  ok(st.note === 'Updating…' && !A.dialogs.length, 'a small "Updating…" note; no alert()', { st, dialogs: A.dialogs });
  ok(!errs.length, 'no page errors', errs);
  await A.close();
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 400)); }
console.log(`\nCTRFIX ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
