// test_ESTPIPE.mjs <build-dir> — patch ESTPIPE (owner 12/8: jobs being estimated with a real estimate must show in Pipeline on
// Projects, not only finished estimates). Offline harness (GC_HARNESS = harness_N.mjs), made-up people, jobs and estimates only.
//   1  backfill on the Owner's computer: 7 draft versions of one priced commercial estimate → exactly ONE 'estimating' job, Est. $ =
//      the most recently edited version's total, 7 versions on the job, estimator = the estimate's author, contract 0, logged
//   2  an unpriced draft → nothing; an estimate older than 12 months → nothing
//   3  an estimate matching an existing bidding job → linked (Est. $ set), never a second job; contract untouched
//   4  an estimate matching a lost job → the lost job untouched, nothing made; a real-work job: contract / status untouched
//   5  contract / P&L: the new job counts nothing in the P&L; the active job's contract unchanged
//   6  the Owner sees it on Projects (no duplicate Estimating pill, no 🤝 / ↩ chips); 🤝 Negotiating on the job page, no dialog; tap again → cleared
//   7  a new priced estimate saved now (live) → its job made by itself; a sent estimate → "📤 Bid sent"
//   8  ↩ Undo → archived (never deleted, still in the cloud list); a re-run does not revive it; re-runs make no duplicates
//   9  the cloud copy holds the jobs; no page errors, no blocking dialogs
// Usage: node tools/tests/test_ESTPIPE.mjs <dir with index.html>
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const OWNER = 'owner.estpipe@grayco-cs.com', EST = 'est.estpipe@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-epown', name: 'Demo Owner EP', role: 'admin' };
ACCOUNTS[EST] = { id: 'u-epest', name: 'Demo Estimator EP', role: 'staff' };

function seed(){
  resetCloud();
  cset('users', [
    { id: 'u1', name: 'Demo Owner EP', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo Estimator EP', email: EST, role: 'Estimator', active: true }]);
  cset('projects', [
    { id: 'PBID', name: 'Demo Warehouse Bid', client: 'Demo GC Co', address: '200 Demo Ave, Memphis TN', autoPO: 'A101', status: 'bidding', contract: 0, type: 'Commercial Reno', createdAt: ago(40), updatedAt: ago(40) },
    { id: 'PLOST', name: 'Demo Lost Job', client: 'Demo Lost Client', address: '300 Demo Rd, Memphis TN', autoPO: 'A102', status: 'lost', contract: 0, type: 'Residential Reno', createdAt: ago(60), updatedAt: ago(30) },
    { id: 'PACT', name: 'Demo Active Job', client: 'Demo Active Client', address: '400 Demo Ln, Memphis TN', autoPO: 'A103', status: 'active', contract: 50000, contractTypedAt: ago(50), pm: 'Demo Owner EP', type: 'Residential Reno', startDate: ago(20).slice(0, 10), pct: 30, createdAt: ago(70), updatedAt: ago(20) }]);
  const es = [];
  /* 7 autosaved / saved versions of one commercial bid (draft ids, Draft or no status); the most recently edited one is NOT last */
  const tot = [41000, 42500, 44000, 45250, 48500, 46000, 47000], days = [20, 18, 15, 12, 2, 9, 6];
  for (let i = 0; i < 7; i++) es.push({ id: i < 4 ? 'draft_slotA' + i : 'EST_clinic_' + i, _isDraft: i < 4, status: i % 2 ? 'Draft' : '', name: 'Demo Clinic Remodel', gc: 'Demo Builders LLC', address: '100 Demo Blvd, Memphis TN',
    estimator: 'Demo Estimator EP', lines: [{ id: 'l' + i, desc: 'Demo framing', qty: 1, cost: tot[i] * 0.7, charge: tot[i] }], totalCost: tot[i] * 0.7, totalCharge: tot[i], savedAt: ago(days[i]), updatedAt: ago(days[i]) });
  es.push({ id: 'draft_unpriced', _isDraft: true, status: 'Draft', name: 'Demo Unpriced Job', client: 'Demo Unpriced Client', address: '500 Demo Way', estimator: 'Demo Estimator EP', lines: [{ id: 'u1', desc: 'Demo scope only', qty: 1, cost: 0 }], totalCost: 0, totalCharge: 0, savedAt: ago(3), updatedAt: ago(3) });
  es.push({ id: 'EST_old', status: 'Draft', name: 'Demo Old Job', client: 'Demo Old Client', address: '600 Demo Ct', estimator: 'Demo Estimator EP', lines: [{ id: 'o1', desc: 'x', qty: 1, cost: 900, charge: 1200 }], totalCharge: 1200, savedAt: ago(400), updatedAt: ago(400) });
  es.push({ id: 'EST_bid', status: 'Draft', name: 'Demo Warehouse Bid', client: 'Demo GC Co', address: '200 Demo Ave, Memphis TN', estimator: 'Demo Estimator EP', lines: [{ id: 'b1', desc: 'x', qty: 1, cost: 70000, charge: 90000 }], totalCharge: 90000, savedAt: ago(4), updatedAt: ago(4) });
  es.push({ id: 'EST_lost', status: 'Draft', name: 'Demo Lost Job', client: 'Demo Lost Client', address: '300 Demo Rd, Memphis TN', estimator: 'Demo Estimator EP', lines: [{ id: 'x1', desc: 'x', qty: 1, cost: 9000, charge: 12000 }], totalCharge: 12000, savedAt: ago(5), updatedAt: ago(5) });
  es.push({ id: 'EST_act', status: 'Draft', name: 'Demo Active Job', client: 'Demo Active Client', address: '400 Demo Ln, Memphis TN', estimator: 'Demo Estimator EP', lines: [{ id: 'a1', desc: 'x', qty: 1, cost: 5000, charge: 7000 }], totalCharge: 7000, savedAt: ago(5), updatedAt: ago(5) });
  cset('estimates', es);
  ['invs', 'expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'projectDocs', 'customers', 'cos', 'changeOrders'].forEach(k => cset(k, []));
}

const jobsNamed = (A, n) => A.ev(n => (window._crm.projects || []).filter(p => p && p.name === n).map(p => ({ id: p.id, status: p.status, estValue: p.estValue, contract: p.contract, estimator: p.estimator, archived: p.archived === true,
  ids: (p.estimateIds || []).length, versions: ((p.estPipe || {}).versions || []).length, made: (p.estPipe || {}).made || null, sent: !!(p.estPipe || {}).sent, bidStage: p.bidStage || '', deleted: !!p.deleted })), n);
const job = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x && x.id === id); return p ? { status: p.status, estValue: p.estValue, contract: p.contract, archived: p.archived === true, ids: p.estimateIds || [], updatedAt: p.updatedAt } : null; }, id);

const OPEN = [];
try {
  seed();
  const T_SINCE = new Date(Date.now() - 3600e3).toISOString();   /* the release an hour ago: the seeded estimates are older → backfill */
  const A = await computer('OwnerDesk', { build, init: ['window.__GC_ESTPIPE_SINCE__ = ' + JSON.stringify(T_SINCE) + '; window.__GC_ESTPIPE_DELAY__ = 1500;'] }); OPEN.push(A);
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 3 && (window._crm.estimates || []).length >= 11 && !!window._gcEstPipe, null, 90000);
  await waitFor(A, () => window._gcEstPipe.stats().made >= 1, null, 60000);
  await sleep(2500);

  console.log('1. backfill: 7 draft versions → one job');
  let J = await jobsNamed(A, 'Demo Clinic Remodel');
  ok(J.length === 1, 'exactly one job for the 7 versions', J.length ? J : { jobs: await A.ev(() => (window._crm.projects || []).map(p => [p.id, p.name, p.status, p.client])), stats: await A.ev(() => window._gcEstPipe.stats()) });
  const C = J[0] || {};
  ok(C.status === 'estimating', 'stage: estimating', C.status);
  ok(C.estValue === 48500, 'Est. $ = the most recently edited version (48,500)', C.estValue);
  ok(C.ids === 7 && C.versions === 7, 'the 7 versions are linked / listed on the job', { ids: C.ids, versions: C.versions });
  ok(C.estimator === 'Demo Estimator EP', 'estimator = the estimate author (role scoping)', C.estimator);
  ok(!(+C.contract > 0), 'no contract written', C.contract);
  ok(C.made && C.made.via === 'backfill' && C.made.by === 'Demo Owner EP' && !!C.made.at && !!C.made.estId, 'logged: who / when / from which estimate (backfill)', C.made);
  const estPid = await A.ev(() => (window._gcEST && window._gcEST.all ? window._gcEST.all() : (window._gcEstimatesState || [])).filter(e => /clinic|slotA/.test(e.id)).map(e => e.pid || ''));
  ok(estPid.length === 7 && estPid.every(x => x === C.id), 'the 7 versions point to the job (est.pid)', estPid);

  console.log('2. unpriced / old');
  ok((await jobsNamed(A, 'Demo Unpriced Job')).length === 0, 'an unpriced draft makes nothing');
  ok((await jobsNamed(A, 'Demo Old Job')).length === 0, 'an estimate older than 12 months makes nothing');

  console.log('3. an existing bidding job is linked, not doubled');
  const B = await jobsNamed(A, 'Demo Warehouse Bid');
  ok(B.length === 1 && B[0].id === 'PBID', 'one Demo Warehouse Bid job (the existing one)', B);
  ok(B[0] && B[0].estValue === 90000 && !(+B[0].contract > 0), 'its Est. $ = 90,000, contract untouched', B[0]);

  console.log('4. lost / real-work jobs untouched');
  const L = await jobsNamed(A, 'Demo Lost Job');
  ok(L.length === 1 && L[0].id === 'PLOST' && L[0].status === 'lost' && !L[0].estValue && !L[0].ids && !L[0].made, 'the lost job: untouched, not revived, nothing made', L);
  const ACT = await jobsNamed(A, 'Demo Active Job');
  ok(ACT.length === 1 && ACT[0].status === 'active' && ACT[0].contract === 50000 && !ACT[0].estValue, 'the active job: contract and status untouched', ACT);

  console.log('5. contract / P&L');
  const pl = await A.ev(async (id) => { const out = {}; try { out.acct = window._gcAcctContract ? window._gcAcctContract((window._crm.projects || []).find(p => p.id === id)) : null; } catch (e) { out.acctErr = String(e); }
    try { if (window._gcCompanyPnL) { const d = await window._gcCompanyPnL(); out.rev = (d.jobs.find(j => j.pid === id) || {}).revenue || 0; out.act = (d.jobs.find(j => j.pid === 'PACT') || {}).revenue; } } catch (e) { out.pnlErr = String(e); } return out; }, C.id);
  ok(!(pl.acct > 0) && !(pl.rev > 0), 'the new Pipeline job counts nothing as contract / P&L revenue', pl);

  console.log('6. the Owner sees it on Projects');
  await A.ev(() => { window._setView('projects'); });
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca]').length >= 1, null, 20000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^(Pipeline|Bidding)\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(800);
  /* patch PROJCLEAN (owner 12/9: "doubling up and whats the handshake dont like it"): no "Estimating" pill beside ESTIMATING, no 🤝 / ↩ chips on the list */
  const row = await waitFor(A, id => { const c = document.querySelector('[data-gc-ca="' + id + '"]'); if (!c) return null; const tr = c.closest('tr') || c.parentElement; return { text: tr.innerText.replace(/\s+/g, ' ').slice(0, 300), est: !!tr.querySelector('[data-gc-ep-est]'), btn: !!tr.querySelector('[data-gc-ep-negbtn]'), undo: !!tr.querySelector('[data-gc-ep-undo]') }; }, C.id, 15000);
  ok(row && /Demo Clinic Remodel/.test(row.text) && !row.est, 'the job row on Projects, ESTIMATING once (no second "Estimating" pill)', row);
  ok(row && !row.btn && !row.undo && !/🤝/.test(row.text), 'no 🤝 / ↩ chips on the list (patch PROJCLEAN)', row);
  const dlg0 = A.dialogs.length;
  await A.ev(id => { window._gcOpenProject = { id }; window._navToJob(id); }, C.id);
  await waitFor(A, () => !!document.querySelector('[data-gc-ep-stage]'), null, 20000);
  await A.page().click('[data-gc-ep-stage]').catch(() => {});
  await waitFor(A, id => ((window._crm.projects || []).find(p => p.id === id) || {}).bidStage === 'negotiating', C.id, 10000);
  ok((await jobsNamed(A, 'Demo Clinic Remodel'))[0].bidStage === 'negotiating', '🤝 one tap on the job page (Bid stage) → Negotiating');
  await waitFor(A, () => { const b = document.querySelector('[data-gc-ep-stage]'); return b && b.getAttribute('data-gc-ep-stage') === 'negotiating'; }, null, 10000);
  ok(await A.ev(() => { const b = document.querySelector('[data-gc-ep-stage]'); return !!b && b.getAttribute('data-gc-ep-stage') === 'negotiating'; }), 'the job page shows "Negotiating"');
  await A.page().click('[data-gc-ep-stage]').catch(() => {});
  await waitFor(A, id => ((window._crm.projects || []).find(p => p.id === id) || {}).bidStage === '', C.id, 10000);
  ok((await jobsNamed(A, 'Demo Clinic Remodel'))[0].bidStage === '', 'tap again → cleared');
  ok(A.dialogs.length === dlg0, 'no pop-up for the 🤝 tap', A.dialogs.slice(dlg0));
  await A.ev(() => { const bt = [...document.querySelectorAll('main button, #root button')].find(x => /← All Projects/.test(x.textContent || '')); if (bt) bt.click(); window._setView('projects'); });
  await sleep(800);

  console.log('7. live: a new priced estimate saved now → its job by itself; a sent one → Bid sent');
  await A.ev(() => {
    const at = new Date().toISOString();
    const e = { id: 'EST_live1', status: 'Sent', sentDate: at.slice(0, 10), name: 'Demo School Addition', gc: 'Demo Prime GC', address: '700 Demo Pkwy, Memphis TN', estimator: 'Demo Estimator EP', lines: [{ id: 'z', desc: 'x', qty: 1, cost: 100000, charge: 130000 }], totalCharge: 130000, savedAt: at, updatedAt: at };
    const next = [e].concat(window._crm.estimates || []); window._crm.estimates = next; if (window._gcApplySync) window._gcApplySync('estimates', next);
  });
  await waitFor(A, () => (window._crm.projects || []).some(p => p && p.name === 'Demo School Addition'), null, 20000);
  const S = await jobsNamed(A, 'Demo School Addition');
  ok(S.length === 1 && S[0].status === 'estimating' && S[0].estValue === 130000 && S[0].made && S[0].made.via === 'auto', 'the live estimate made one Pipeline job (auto)', S);
  ok(S[0] && S[0].sent, 'it is marked sent', S[0]);
  await sleep(600);
  ok(await waitFor(A, id => !!document.querySelector('[data-gc-ep="' + id + '"] [data-gc-ep-sent]'), S[0] && S[0].id, 10000), 'the row shows "📤 Bid sent"');

  console.log('8. ↩ Undo archives; re-runs do not revive or double');
  await A.ev(id => window._gcEstPipe.undo(id), C.id);   /* patch PROJCLEAN: ↩ Undo is in 💎 → 🧾 Jobs made from estimates, not on the list */
  await waitFor(A, id => ((window._crm.projects || []).find(p => p.id === id) || {}).archived === true, C.id, 10000);
  let U = await jobsNamed(A, 'Demo Clinic Remodel');
  ok(U.length === 1 && U[0].archived && !U[0].deleted, '↩ Undo → archived, not deleted', U);
  await A.ev(() => { window._gcEstPipe.backfill(true); window._gcEstPipe.run({ all: true }); });
  await sleep(1500);
  U = await jobsNamed(A, 'Demo Clinic Remodel');
  ok(U.length === 1 && U[0].archived, 'a re-run neither revives nor re-makes it', U);
  const S2 = await jobsNamed(A, 'Demo School Addition'), B2 = await jobsNamed(A, 'Demo Warehouse Bid');
  ok(S2.length === 1 && B2.length === 1, 're-runs make no duplicates', { S2, B2 });
  ok(A.dialogs.length === 0, 'no blocking dialogs', A.dialogs);

  console.log('9. the cloud');
  await waitFor(A, () => true, null, 100);
  let cl = null; for (let i = 0; i < 40; i++) { cl = cget('projects') || []; const c1 = cl.filter(p => p.name === 'Demo Clinic Remodel'); if (c1.length === 1 && c1[0].archived === true && cl.some(p => p.name === 'Demo School Addition')) break; await sleep(500); }
  const cc = cl.filter(p => p.name === 'Demo Clinic Remodel');
  ok(cc.length === 1 && cc[0].archived === true && cc[0].status === 'estimating', 'the cloud holds the archived job (kept, not deleted)', cc.map(p => ({ id: p.id, archived: p.archived, status: p.status })));
  ok(cl.filter(p => p.name === 'Demo School Addition').length === 1, 'the cloud holds the live job once');
  const ca = cl.find(p => p.id === 'PACT') || {};
  ok(ca.contract === 50000 && ca.status === 'active', 'the cloud: the active job contract unchanged', { c: ca.contract, s: ca.status });
  const errs = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(!errs.some(e => /estpipe|_gcEstPipe/i.test(e)), 'no ESTPIPE page errors', errs);
  console.log('  (page errors, all: ' + errs.length + ')');
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\nESTPIPE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
