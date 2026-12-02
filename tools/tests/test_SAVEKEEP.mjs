// test_SAVEKEEP.mjs <build-dir> — patch SAVEKEEP: a save the office database refuses is never lost silently (owner 12/2).
// Offline harness, made-up people / jobs; an emulated iPhone in GrayCo Field (390 x 844, installed app). The database's answer to
// the schedule list's writes is set by the test (page.route): taken, 503 (busy), or 403 "new row violates row-level security".
//   B. a temporary failure (503 for a while, then a single 403) that later succeeds: the save waits on the phone, the ⚠ shows past
//      the limit, then the save reaches the cloud and the ⚠ goes away by itself;
//   A. a refused schedule save (403, RLS): it stays queued on the phone (not dropped), the ⚠ shows past the limit and its card
//      says what and why in plain words; after N refusals it is not tried by itself any more, reported ONCE to 🆘 Problem
//      reports, archived on the phone; it survives a reload (still kept, still not retried, not reported again); "Try again"
//      makes exactly one more try; "Send to office" files the person's report; once the database takes it, it reaches the cloud
//      and the ⚠ goes away;
//   no page errors.
// Usage: node tools/tests/test_SAVEKEEP.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import path from 'path'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || SP + '/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const acct = n => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA');
const LIMIT = 8000;   /* the Field ⚠'s limit for the test (2 minutes in the app) */
resetCloud();
cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' }]);
cset('projects', [
  { id: 'P1', name: 'Sample Deck', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contractSigned: true, updatedAt: ago(1) },
  { id: 'P2', name: 'Sample Porch', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contractSigned: true, updatedAt: ago(1) }]);
cset('schedule', [{ id: 'SCH1', pid: 'P1', title: 'Framing', date: ymd(0), time: '8:00 AM', assignee: 'Nick Gray', type: 'work', scope: 'company', updatedAt: ago(1) },
  { id: 'SCH2', pid: 'P2', title: 'Demo', date: ymd(1), time: '9:00 AM', assignee: 'Demo PM', type: 'work', scope: 'company', updatedAt: ago(1) }]);
cset('leads', [{ id: 'L1', name: 'Sample Lead', client: 'Sample City', type: 'Commercial', pm: 'Nick Gray', stage: 'Bidding', address: '5 Demo Way', createdAt: ago(3) }]);
cset('invoices', []); cset('projectDocs', []); cset('punch', []); cset('timesheets', []);

const INIT = l => () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'standalone', { get: () => true });
    const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} } : mm(q); } catch (e) {}
  try { localStorage.setItem('gc_away_push_later', String(Date.now())); localStorage.setItem('gc_away_home_later', String(Date.now())); } catch (e) {}
};
/* the database's answer to writes of the schedule list */
let MODE = 'ok', refusedSched = [], once403 = 0;
const RX = /\/rest\/v1\/gc_kv(\?|$)/;
const keyOf = body => { try { const b = JSON.parse(body || 'null'); const l = Array.isArray(b) ? b : [b]; return l.map(r => r && r.key).filter(Boolean); } catch (e) { return []; } };
const ACAO = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
async function wire(p){
  await p.route(RX, r => {
    const rq = r.request();
    if (rq.method() !== 'POST' || keyOf(rq.postData()).indexOf('schedule') < 0) return r.fallback();
    if (MODE === 'refuse' || once403 > 0) { if (once403 > 0) once403--; refusedSched.push(Date.now()); return r.fulfill({ status: 403, contentType: 'application/json', headers: ACAO, body: JSON.stringify({ code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "gc_kv"' }) }); }
    if (MODE === 'busy') { refusedSched.push(Date.now()); return r.fulfill({ status: 503, contentType: 'application/json', headers: ACAO, body: '{"message":"Service Unavailable"}' }); }
    return r.fallback();
  });
}
/* GrayCo Field's guard sends a shared list only after a person's own input (a trusted tap / key within 8 s) — the save is the person's */
const person = A => A.page().keyboard.press('Shift');
const sched = async (A, id, title) => { await person(A); return schedRaw(A, id, title); };
const schedRaw = (A, id, title) => A.ev(([id, title]) => window._gcPmField.saveSched([{ id, pid: 'P1', title, date: new Date().toLocaleDateString('en-CA'), time: '3:00 PM', assignee: 'Nick Gray', type: 'work', scope: 'company', by: 'Nick Gray', updatedAt: new Date().toISOString() }], []), [id, title]);
const inCloud = id => (cget('schedule') || []).some(x => x && x.id === id);
const cloudWait = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return Math.round((Date.now() - t) / 1000) + 1; await sleep(500); } return 0; };
const onPhone = (A, id) => A.ev(async id => { const L = await window.idbGet('schedule'); return Array.isArray(L) && L.some(x => x && x.id === id); }, id);
const warnOn = A => A.ev(() => { const s = document.getElementById('gc-fh-sync'); return !!s && getComputedStyle(s).visibility === 'visible'; });
const card = async A => { await A.ev(() => { if (!document.getElementById('gc-fq-info')) { const s = document.getElementById('gc-fh-sync'); if (s && s.getAttribute('data-stuck') === '1') s.click(); } }); return waitFor(A, () => { const d = document.getElementById('gc-fq-info'); return d && d.getClientRects().length ? d.innerText : ''; }, null, 8000); };
const reports = () => { let v = cget('gc_problem_reports'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : []).filter(r => r && /Schedule could not be saved/.test(r.text || '')); };
const keep = A => A.ev(() => { const L = window._gcSaveKeep ? window._gcSaveKeep.list() : []; return L.filter(x => x.key === 'schedule')[0] || null; });
async function fieldHome(A){
  ok(!!(await waitFor(A, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-top') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 60000)), 'the Field home opens on the iPhone');
  await waitFor(A, () => (window._crm && window._crm.schedule || []).length >= 2, null, 30000);
  await A.ev(ms => { window.__gcFieldQuietMs = ms; }, LIMIT);
}

try {
  const A = await computer('Nick', { build, mobile: true, init: INIT() });
  const p = A.page(); await wire(p);
  await signIn(A, NICK, 20000);
  await fieldHome(A);
  await sleep(6000);
  const has = await A.ev(() => !!window._gcSaveKeep);
  console.log('  (build: ' + (has ? 'SAVEKEEP' : 'before SAVEKEEP') + ')');
  const N = has ? await A.ev(() => window._gcSaveKeep.max()) : 4;

  console.log('B · a temporary failure that later succeeds');
  MODE = 'busy'; refusedSched = [];
  await sched(A, 'SKB1', 'Saved while the database was busy');
  const bw = await waitFor(A, () => !!document.querySelector('#gc-fh-sync[data-stuck="1"]'), null, 60000);
  ok(!!bw && await warnOn(A), 'the save waits on the phone: the ⚠ shows past the limit', { refused: refusedSched.length });
  ok(await onPhone(A, 'SKB1') && !inCloud('SKB1'), 'kept on the phone, not in the cloud yet');
  const bt = await card(A);
  ok(/busy|did not answer|not sent|kept on this phone/i.test(bt || '') && /trying/i.test(bt || ''), 'its card says why (in plain words)', bt);
  await sleep(8000);
  MODE = 'ok'; once403 = 1;   /* the database answers again (one more refusal first, then it takes it) */
  const bs = await cloudWait(() => inCloud('SKB1'), 120000);
  ok(bs, 'the save reaches the cloud by itself (' + bs + ' s)', { refused: refusedSched.length });
  const boff = await waitFor(A, () => { const s = document.getElementById('gc-fh-sync'); return s && getComputedStyle(s).visibility === 'hidden' && !document.getElementById('gc-fq-info'); }, null, 60000);
  ok(!!boff, 'the ⚠ (and its card) go away');
  ok(!(await keep(A)) && !(await A.ev(() => (window._gcUnsent ? window._gcUnsent() : []).length)), 'nothing is left waiting');

  console.log('A · a refused schedule save (403, row-level security)');
  MODE = 'refuse'; refusedSched = [];
  const r0 = reports().length;
  await sched(A, 'SKA1', 'Refused save');
  const q1 = await waitFor(A, () => (window._gcUnsent ? window._gcUnsent() : []).some(x => x.key === 'schedule'), null, 40000);
  ok(!!q1, 'the refused write stays queued (waiting, not dropped)', await A.ev(() => window._gcSyncDebug && window._gcSyncDebug()));
  ok(await onPhone(A, 'SKA1') && !inCloud('SKA1'), 'the save is kept on the phone (not in the cloud)');
  const aw = await waitFor(A, () => !!document.querySelector('#gc-fh-sync[data-stuck="1"]'), null, 60000);
  ok(!!aw && await warnOn(A), 'the ⚠ shows past the limit');
  const at1 = await card(A);
  ok(/Schedule/.test(at1 || '') && /refused|not allowed/i.test(at1 || ''), 'the card says what and why', at1);
  const st = await waitFor(A, () => { const L = window._gcSaveKeep ? window._gcSaveKeep.list() : []; return L.some(x => x.key === 'schedule' && x.stopped); }, null, 180000);
  const nStop = refusedSched.length;
  ok(!!st, 'after ' + N + ' refusals it is not tried by itself any more (' + nStop + ' refused writes, the phone\'s own direct write included)', await keep(A));
  ok(nStop >= N && nStop <= N + 2, 'it was tried with the back-off, N times (' + N + ')', { nStop, gaps: refusedSched.map((t, i) => i ? Math.round((t - refusedSched[i - 1]) / 1000) : 0) });
  const rep = await cloudWait(() => reports().length > r0, 30000);
  ok(rep, 'reported to 🆘 Problem reports');
  await card(A);
  const at2 = await waitFor(A, () => { const d = document.getElementById('gc-fq-info'); const t = d ? d.innerText : ''; return /the office has been told/.test(t) ? t : ''; }, null, 15000) || await A.ev(() => (document.getElementById('gc-fq-info') || {}).innerText);
  ok(/Not allowed to save this — the office has been told/.test(at2 || '') && /Try again/.test(at2 || '') && /Send to office/.test(at2 || ''), 'the card: "Not allowed to save this — the office has been told", Try again, Send to office', at2);
  const arch = await A.ev(() => window._gcSaveKeep ? window._gcSaveKeep.archive() : []);
  ok(arch.some(a => a && a.key === 'schedule' && (a.recs || []).some(r => r && r.id === 'SKA1')), 'archived on the phone (with what was saved)', arch);
  await sleep(45000);
  ok(refusedSched.length === nStop, 'no more tries by itself (45 s later)', { before: nStop, now: refusedSched.length });
  ok(reports().length - r0 === 1, 'reported once', reports().length - r0);
  ok(!A.dialogs.length, 'no blocking popups', A.dialogs);

  console.log('A · after a reload');
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await fieldHome(A);
  ok(await onPhone(A, 'SKA1') && !inCloud('SKA1'), 'the save is still on the phone after the reload');
  const kr = await waitFor(A, () => { const L = window._gcSaveKeep ? window._gcSaveKeep.list() : []; return L.filter(x => x.key === 'schedule' && x.stopped)[0]; }, null, 20000);
  ok(!!kr, 'still kept as not sent (stopped) after the reload', kr);
  const aw2 = await waitFor(A, () => !!document.querySelector('#gc-fh-sync[data-stuck="1"]'), null, 60000);
  ok(!!aw2, 'the ⚠ shows again past the limit');
  await sleep(30000);
  ok(refusedSched.length === nStop, 'not tried again by itself after the reload', { before: nStop, now: refusedSched.length });
  ok(reports().length - r0 === 1, 'not reported again', reports().length - r0);
  await card(A);
  await p.click('#gc-fq-info [data-fq="retry"]', { timeout: 5000 }).catch(e => console.log('  (no retry button: ' + String(e).slice(0, 80) + ')'));
  await sleep(12000);
  const kt = await keep(A);
  ok(refusedSched.length - nStop >= 1 && refusedSched.length - nStop <= 2 && kt && kt.stopped, 'Try again: one more try, refused → kept again', { tries: refusedSched.length - nStop, kt });
  ok(reports().length - r0 === 1, 'still reported once');
  await card(A);
  const nR = cget('gc_problem_reports');
  await p.click('#gc-fq-info [data-fq="office"]', { timeout: 5000 }).catch(e => console.log('  (no office button: ' + String(e).slice(0, 80) + ')'));
  const sent = await waitFor(A, () => { const d = document.getElementById('gc-fq-info'); return d && /Sent to the office ✓/.test(d.innerText); }, null, 20000);
  let all = cget('gc_problem_reports'); if (typeof all === 'string') all = JSON.parse(all);
  ok(!!sent && (all || []).some(r => r && /Sent by hand/.test(r.text || '') && /SKA1|Refused save/.test(r.text || '')), 'Send to office: the person\'s report with what was saved', { sent, n: (all || []).length, had: !!nR });
  console.log('A · the database takes it again');
  MODE = 'ok';
  await card(A); await p.click('#gc-fq-info [data-fq="retry"]', { timeout: 5000 }).catch(() => A.ev(() => window._gcSaveKeep.retry()));
  const as = await cloudWait(() => inCloud('SKA1'), 60000);
  ok(as, 'Try again: the save reaches the cloud (' + as + ' s)');
  const aoff = await waitFor(A, () => { const s = document.getElementById('gc-fh-sync'); return s && getComputedStyle(s).visibility === 'hidden' && !document.getElementById('gc-fq-info'); }, null, 60000);
  ok(!!aoff && !(await keep(A)), 'the ⚠ goes away, nothing waiting');
  ok(!A.errs.length, 'no page errors', A.errs);
  await A.close();
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
console.log('SAVEKEEP ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
