// test_P10SCHED.mjs <build-dir> — patch P10SCHED (owner 12/14, Schedule screenshot: "only priority 10s should be showing on my auto schedule").
//   A. the server (_lib/prebid.js): the Owner 2 seat's auto pre-bid row only for a Priority 10 bid (or one an owner answered); the PM /
//      estimator rows unchanged; dropped below 10 → the unanswered owner-seat row is ARCHIVED (kept in the list), a person's row untouched;
//      back to 10 → re-added; the priority read from the lead / the person-set record (newest wins).
//   B. the Schedule (👁 Everything / 👤 My Schedule of an owner): Priority 10 pre-bid + bid due show; Priority 9 / 4 pre-bids and a
//      Priority 4 bid due do not; an answered Priority 5 pre-bid stays; a server owner-seat row below 10 is hidden; a server-only bid
//      at 10 shows, at 5 not; a person's own schedule item always shows; raising a lead to 10 brings its row in. No dialogs, no errors.
// Usage: node tools/tests/test_P10SCHED.mjs <build-dir>   (GC_HARNESS = the offline harness; local fixtures only)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/p10sched/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. the server');
const PB = require(path.join(BUILD, 'prebid-core.js'));
const PBL = require(path.join(BUILD, 'netlify/functions/_lib/prebid.js'));
const ix = { byEmail: { 'o2@example.test': { name: 'Owner Two' }, 'est@example.test': { name: 'Est One' } }, uid: {} };
const T = Date.parse('2026-12-14T12:00:00Z');
const grp = (prio, extra) => Object.assign({ gk: 'lead:L9', leadId: 'L9', title: 'Demo Gym Reroof', m: PB.of({ preBid: '2027-01-08T09:00' }), est: 'est@example.test', pm: '', jobIds: [], prio }, extra || {});
let W = PBL.schedWant([grp(9)], ix, 'o2@example.test', T, '');
ok(W.length === 1 && W[0].e === 'est@example.test', 'Priority 9: no Owner 2 seat row; the estimator\'s row stays', W.map(w => [w.e, w.row.prebidFor]));
W = PBL.schedWant([grp(10)], ix, 'o2@example.test', T, '');
ok(W.length === 2 && W.some(w => w.e === 'o2@example.test' && w.row.prebidPrio === 10), 'Priority 10: the Owner 2 seat row is added (stamped Priority 10)', W.map(w => [w.e, w.row.prebidPrio]));
W = PBL.schedWant([grp(6, { going: { answers: { 'o2@example.test': { going: false, for: '2027-01-08T09:00' } } } })], ix, 'o2@example.test', T, '');
ok(W.some(w => w.e === 'o2@example.test'), 'Priority 6 but an owner answered (Not going) for this meeting: the owner row stays', W.map(w => w.e));
W = PBL.schedWant([grp(6, { going: { answers: { 'o2@example.test': { going: true, for: '2027-01-01T09:00' } } } })], ix, 'o2@example.test', T, '');
ok(!W.some(w => w.e === 'o2@example.test'), 'an answer for an older meeting time does not count', W.map(w => w.e));
// dropped below 10: the owner-seat row archived (not purged), the estimator row and a person's own row untouched
const want10 = PBL.schedWant([grp(10)], ix, 'o2@example.test', T, '');
const list0 = want10.map(w => Object.assign({ id: w.id, by: PBL.SCHED_BY }, w.row)).concat([{ id: 'S_manual', title: 'Pre-bid: my own note', date: '2027-01-08', assignee: 'Owner Two', by: 'Owner Two' }]);
const want9 = PBL.schedWant([grp(9)], ix, 'o2@example.test', T, '');
let M = PBL.schedMutate(list0, want9, { at: '2026-12-14T12:00:00Z', scope: () => true, lowPrio: { 'lead:L9': 1 } });
const o2row = M && M.list.find(r => r.assigneeEmail === 'o2@example.test');
ok(M && M.list.length === 3 && o2row && o2row.archived === true && o2row.deleted === true && /no longer Priority 10/.test(o2row.archivedWhy), 'below 10: the unanswered owner row is archived (still in the list, with the reason)', M && M.list.map(r => [r.id, r.archived, r.archivedWhy]));
ok(M && !M.list.find(r => r.assigneeEmail === 'est@example.test').archived && !M.list.find(r => r.id === 'S_manual').archived, 'the estimator\'s row and a person\'s own item are untouched');
let M2 = PBL.schedMutate(M.list, want10, { at: '2026-12-14T13:00:00Z', scope: () => true, lowPrio: {} });
const back = M2 && M2.list.find(r => r.assigneeEmail === 'o2@example.test');
ok(back && !back.archived && !back.deleted && M2.list.length === 3, 'back to 10: the same row comes back (no duplicate)', back);
// the priority from the lead / the person-set record
try {
  const G = PBL.groupsOf({ leads: [{ id: 'LA', name: 'A', priority: 10, prioritySetAt: '2026-12-01T00:00:00Z', preBid: '2027-01-08T09:00' }, { id: 'LB', name: 'B', priority: 10, prioritySetAt: '2026-12-01T00:00:00Z', preBid: '2027-01-09T09:00' }],
    keep: { recs: [{ k: ['id:LB'], f: { prio: { v: 7, at: '2026-12-10T00:00:00Z', by: 'x' } } }] } }, ix);
  ok(G.find(g => g.leadId === 'LA').prio === 10 && G.find(g => g.leadId === 'LB').prio === 7, 'the bid\'s priority: the lead, or the newer person-set record', G.map(g => [g.leadId, g.prio]));
} catch (e) { ok(false, 'groupsOf reads the priority', String(e && e.message)); }

console.log('B. the Schedule');
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, ACCOUNTS } = H;
const O1 = 'wjohnson@grayco-cs.com', O2 = 'ngray@grayco-cs.com';
const nm = e => ACCOUNTS[e].name;
const at0 = new Date(Date.now() - 864e5).toISOString();
resetCloud();
cset('users', [{ id: 'u1', name: nm(O1), email: O1, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: nm(O2), email: O2, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', []);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at0, updatedAt: at0, leadKind: 'Commercial', source: 'BuildingConnected' }, o);
cset('leads', [
  L('LP10', { name: 'Demo Ten School Roof', priority: 10, preBid: '2027-01-07T10:00', preBidLocation: 'Demo gym', bidDue: '2027-01-21T14:00' }),
  L('LP9', { name: 'Demo Nine Library', priority: 9, preBid: '2027-01-08T09:00', bidDue: '2027-01-22T14:00' }),
  L('LP4', { name: 'Demo Four Depot', priority: 4, preBid: '2027-01-12T14:00', bidDue: '2027-01-23T14:00' }),
  L('LP5', { name: 'Demo Five Answered', priority: 5, preBid: '2027-01-13T10:00', preBidGoing: { answers: { [O2]: { by: nm(O2), email: O2, at: at0, going: true, for: '2027-01-13T10:00' } } } })]);
cset('schedule', [
  { id: 'SCH_prebid_seat9', source: 'prebid', prebidKey: 'lead:LP9', leadId: 'LP9', prebidFor: ['owner2'], prebidPrio: 9, title: 'Pre-bid meeting — Demo Nine Library', date: '2027-01-08', time: '09:00', type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(O2) },
  { id: 'SCH_prebid_bj10', source: 'prebid', prebidKey: 'bid:BJ10', bidJobId: 'BJ10', prebidFor: ['owner2'], prebidPrio: 10, title: 'Pre-bid meeting — Demo Portal Ten', date: '2027-01-19', time: '08:30', type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(O2) },
  { id: 'SCH_prebid_bj5', source: 'prebid', prebidKey: 'bid:BJ5', bidJobId: 'BJ5', prebidFor: ['owner2'], prebidPrio: 5, title: 'Pre-bid meeting — Demo Portal Five', date: '2027-01-20', time: '08:30', type: 'meeting', scope: 'company', by: 'Pre-bid meetings', assignee: nm(O2) },
  { id: 'S_manual1', title: 'Pre-bid walk I added myself', date: '2027-01-09', time: '11:00', type: 'meeting', scope: 'company', by: nm(O2), assignee: nm(O2) }]);

const OPEN = [];
try {
  const c = await computer('owner2', { build: BUILD, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); OPEN.push(c);
  await signIn(c, O2, 15000);
  await waitFor(c, () => typeof window._setView === 'function' && !!window._gcPrebidSched && (window._crm && window._crm.leads || []).length >= 4 && (window._crm.users || []).length >= 2, null, 40000);
  await sleep(3500);
  await c.ev(() => window._setView('schedule')); await sleep(2500);
  const clickBtn = (re) => c.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('main button, button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : null; }, re.source);
  const goJan = async (tab) => { await clickBtn(tab); await sleep(400); await clickBtn(/^2027$/); await sleep(300); await clickBtn(/^Jan( \(\d+\))?$/); await sleep(800); };
  const texts = () => c.ev(() => [...document.querySelectorAll('tbody tr')].map(tr => tr.textContent.replace(/\s+/g, ' ')));
  for (const tab of [/^👁 Everything/, /^👤 My Schedule/]) {
    await goJan(tab);
    const R = await texts(), has = re => R.some(t => re.test(t));
    const lbl = tab.source.slice(1, 14);
    ok(has(/Pre-bid: Demo Ten School Roof/) && has(/Bid due: Demo Ten School Roof/), lbl + ': Priority 10 → its pre-bid and bid due show', R.filter(t => /Demo/.test(t)));
    if (/Everything/.test(lbl)) {   /* PREBIDCAL (owner 12/17): 👁 Everything is the company view — every open lead's pre-bid (once), no bid due below 10 */
      ok(R.filter(t => /Demo Nine Library/.test(t)).length === 1 && has(/Pre-bid: Demo Nine Library/) && !has(/Pre-bid meeting — Demo Nine/), lbl + ': Priority 9 → its pre-bid once (the server owner-seat row stays hidden)', R.filter(t => /Nine/.test(t)));
      ok(has(/Pre-bid: Demo Four Depot/) && !has(/Bid due: Demo Four Depot/), lbl + ': Priority 4 → its pre-bid, no bid due', R.filter(t => /Four/.test(t)));
    } else {
      ok(!has(/Demo Nine Library/), lbl + ': Priority 9 → no pre-bid (and its server owner-seat row is hidden)', R.filter(t => /Nine/.test(t)));
      ok(!has(/Demo Four Depot/), lbl + ': Priority 4 → no pre-bid, no bid due');
    }
    ok(has(/Pre-bid: Demo Five Answered/), lbl + ': an answered pre-bid (I\'m going) stays');
    ok(has(/Demo Portal Ten/) && !has(/Demo Portal Five/), lbl + ': a bid only the server knows — at 10 shown, at 5 not', R.filter(t => /Portal/.test(t)));
    ok(has(/Pre-bid walk I added myself/), lbl + ': a person\'s own item always shows');
  }
  await c.page().screenshot({ path: SHOTS + 'p10sched_desktop_schedule.png' });
  // the home dashboard's personal schedule (HOMEDUP): the same filter
  const dash = await c.ev(() => { try { const P = window._gcPrebidSched; const S = (window._crm && window._crm.schedule) || []; return { seat9: P.lowSeat(S.find(r => r.id === 'SCH_prebid_seat9') || {}, S), bj10: P.lowSeat(S.find(r => r.id === 'SCH_prebid_bj10') || {}, S), man: P.lowSeat(S.find(r => r.id === 'S_manual1') || {}, S) }; } catch (e) { return String(e); } });
  ok(dash && dash.seat9 === true && dash.bj10 === false && dash.man === false, 'the shared filter (home dashboard too): the below-10 owner-seat row is hidden, the 10 and the person\'s item are not', dash);
  // the lead raised to 10 → its row comes in
  await c.ev(() => { window._crm.leads = window._crm.leads.map(l => l.id === 'LP9' ? Object.assign({}, l, { priority: 10 }) : l); try { const K = window._gcLeadsHubKit; if (K && K.setLeads) K.setLeads(list => list.map(l => l && l.id === 'LP9' ? Object.assign({}, l, { priority: 10 }) : l)); } catch (e) {} window._gcPrebidSched._reset(); });
  await sleep(2000); await clickBtn(/^👤 My Schedule/); await sleep(300); await goJan(/^👁 Everything/);
  let R = await texts();
  ok(R.some(t => /Pre-bid: Demo Nine Library/.test(t)) && R.filter(t => /Demo Nine Library/.test(t) && /Pre-bid/.test(t)).length === 1, 'raised to 10 → "Pre-bid: Demo Nine Library" appears, once', R.filter(t => /Nine/.test(t)));
  ok(c.dialogs.length === 0, 'no alert / confirm / prompt', c.dialogs);
  const errs = c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
  ok(errs.length === 0, 'no page errors', errs);

  const m = await computer('phone', { build: BUILD, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); OPEN.push(m);
  await signIn(m, O2, 15000);
  await waitFor(m, () => typeof window._setView === 'function' && !!window._gcPrebidSched && (window._crm && window._crm.leads || []).length >= 4, null, 40000);
  await sleep(3000); await m.ev(() => window._setView('schedule')); await sleep(2500);
  const clickM = (re) => m.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => rx.test(x.textContent.trim())); if (b) b.click(); return !!b; }, re.source);
  await clickM(/^👤 My Schedule/); await sleep(400); await clickM(/^2027$/); await sleep(300); await clickM(/^Jan( \(\d+\))?$/); await sleep(800);
  const pt = await m.ev(() => document.body.innerText);
  ok(/Demo Ten School Roof/.test(pt) && !/Demo Four Depot/.test(pt), 'phone: the owner\'s schedule shows the 10, not the 4');
  await m.page().screenshot({ path: SHOTS + 'p10sched_phone_schedule.png' });
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
