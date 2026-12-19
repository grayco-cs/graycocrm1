// test_HEALTH_PAIDBEAT — a fully paid job is never set to Completed by the "paid in full" heartbeat, even on a slow phone.
//   Owner 12/14 (PMCLOSEOUT) + 12/17 (CLOSEOUT2): no automation completes a job; the job's PM (or an admin / the office) closes it out,
//   and the PM's commission starts at that tap. pmcloseout.js replaces the old heartbeat, but on a slow phone / busy computer the old
//   one ran first (seen in the health sweep 12/19: three paid jobs "Marked complete by paid in full" before pmcloseout.js was in).
//   Here pmcloseout.js arrives 3 minutes late (a slow connection) while the CRM is open and signed in: the paid job must stay open.
//   Made-up data only.   node tools/tests/test_HEALTH_PAIDBEAT.mjs <repo>
import path from 'path';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const HN = process.env.GC_HARNESS_N || BUILD + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin');
const PMEM = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-pm'), PMNAME = ACCOUNTS[PMEM].name;
const TD = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })).toISOString().slice(0, 10);
resetCloud();
cset('users', [{ id: ACCOUNTS[ADMIN].id, name: 'Tess Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: ACCOUNTS[PMEM].id, name: PMNAME, email: PMEM, role: 'PM', active: true, payType: 'commission' }]);
cset('projects', [{ id: 'JPAID', name: 'Demo Paid Job', status: 'active', pct: 100, pm: PMNAME, pmEmail: PMEM, contract: 10000, contractStatus: 'signed', client: 'Demo Customer' }]);
const inv = { id: 'IPAID', pid: 'JPAID', type: 'client', amt: 10000, status: 'paid', paid: true, num: 'IPAID', date: TD, paidDate: TD };
cset('invs', [inv]); cset('invoices', [inv]);
cset('gc_office_tasks', []);

let CLOSEOUT_LATE = true;
const A = await computer('admin-slow', { build: BUILD, init: [`try{localStorage.setItem('grayco_user','${ADMIN}');}catch(e){}`] });
/* a slow connection: pmcloseout.js (the PM closeout rules) arrives 3 minutes after the page asks for it */
await A.ctx.route(/\/pmcloseout\.js(\?|$)/, async r => { if (CLOSEOUT_LATE) await sleep(180000); return r.fallback(); });
try {
  ok(await signIn(A, ADMIN, 60000), 'the admin signs in');
  await waitFor(A, () => !!(window._crm && (window._crm.projects || []).some(p => p.id === 'JPAID')), null, 60000);
  /* the heartbeat ticks every 2.5 s; the "paid in full" job runs at most every 2 minutes (its first run can be before the lists are in) — watch for 2.5 minutes */
  const look = () => A.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'JPAID') || {}; let runs = 0; try { const st = window.__GC_BEAT_STATS ? (console.table = () => {}, window.__GC_BEAT_STATS()) : []; runs = ((st || []).find(r => r.job === 'paid in full') || {}).runs || 0; } catch (e) {} return { status: p.status, completedBy: p.completedBy || '', closeoutLoaded: !!window._gcPmCloseout, beatRuns: runs }; });
  let early = await look();
  for (let i = 0; i < 75 && !early.closeoutLoaded && !/complet/i.test(String(early.status)); i++) { await sleep(2000); early = await look(); }
  if (process.env.HEALTH_SHOTS) { await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(2500); await A.page().screenshot({ path: process.env.HEALTH_SHOTS + '/paidbeat_projects_before_closeout_rules.png' }).catch(() => {}); }
  console.log('   (the "paid in full" heartbeat ran ' + early.beatRuns + ' time(s) before the closeout rules were in: ' + !early.closeoutLoaded + ')');
  const cloud = (cget('projects') || []).find(p => p.id === 'JPAID') || {};
  ok(!/complet|closed/i.test(String(early.status)) && !early.completedBy, 'before the closeout rules are in: the paid job is still open on the screen (not "Marked complete by paid in full")', early);
  ok(!/complet|closed/i.test(String(cloud.status)) && !cloud.completedBy, '…and in the cloud', { status: cloud.status, completedBy: cloud.completedBy });
  /* once pmcloseout.js is in, the heartbeat only marks it paid in full (no completion) */
  await waitFor(A, () => !!window._gcPmCloseout, null, 60000);
  const r = await A.ev(async () => { const x = await window._gcAutoCompletePaidJobs(); const p = (window._crm.projects || []).find(y => y.id === 'JPAID') || {}; return { r: x, status: p.status, paidInFull: !!p.paidInFull }; });
  ok(!/complet|closed/i.test(String(r.status)) && (!r.r.completed || !r.r.completed.length), 'after: the heartbeat marks it paid in full and leaves it open for the PM to close out', r);
  ok(A.dialogs.length === 0, 'no pop-up dialogs', A.dialogs);
} catch (e) { ok(false, 'the run stopped: ' + String(e && e.message || e).slice(0, 300)); }
try { await A.ctx.close(); } catch (e) {} try { await A.b.close(); } catch (e) {}
console.log('HEALTH_PAIDBEAT ' + pass + '/' + (pass + fail) + (fail ? ' — ' + fail + ' FAILED' : ''));
process.exit(fail ? 1 : 0);
