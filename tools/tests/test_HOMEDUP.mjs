// test_HOMEDUP.mjs <build-dir> [shot-dir] — patch HOMEDUP (owner 12/11, phone Home → 🏢 Company schedule: "Lagging back and forth
// and duplicates"). Offline harness, made-up people / leads / schedule only (generic example.test accounts), iPhone 13 size (390x664,
// touch, iPhone user agent):
//   · 2 pre-bid meetings today, each written by the server once per owner (2 × 2 SCH_prebid rows) + a person's own entry for one of
//     them + a "✋ I'm going" answer (PREBIDGO lead.preBidGoing) → an admin who is not on them sees EXACTLY 2 pre-bid rows on
//     🏢 Company schedule, the people merged into the line ("Owner Alpha, Owner Beta"), "✓ going: Owner Beta", the real entry kept;
//   · stable: no DOM change in the Home schedule over ~3 s, the same rows in the same order after repeated Home draws, and after the
//     duplicate sweep runs (it used to take the per-owner copies out and the sync put them back — the back-and-forth);
//   · nothing is deleted: every schedule row is still in the screen's list and the cloud;
//   · an owner's own Home: 👤 My schedule has their own copies (2), the company list does not repeat them;
//   · the Schedule page lists (PREBIDSCHED mix): 👤 My Schedule for each owner 2 pre-bids, 🏢 Active Company / 👁 Everything one row per
//     meeting (the real entry wins over the derived row);
//   · the bid hub's toast is white (no navy) and sits above the phone's bottom bar; no page errors, no dialogs.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const OA = 'owner-a@example.test', OB = 'owner-b@example.test', AD = 'admin-d@example.test', PM = 'pm-c@example.test';
H.ACCOUNTS[OA] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[OB] = { id: 'u-ownb', name: 'Owner Beta', role: 'admin' };
H.ACCOUNTS[AD] = { id: 'u-admd', name: 'Admin Delta', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmc', name: 'Demo PM', role: 'staff' };
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = new Date(Date.now() - 864e5).toISOString(), T = ymd(0), AT = T + 'T10:00';
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OA, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Owner Beta', email: OB, role: 'Admin', payType: 'owner', active: true },
    { id: 'u4', name: 'Admin Delta', email: AD, role: 'Office Manager', active: true },
    { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  H.cset('projects', []);
  const go = { by: 'Owner Beta', email: OB, at: ago, going: true, for: AT };
  H.cset('leads', [
    { id: 'LA', name: 'Demo Armory', stage: 'New Lead', leadKind: 'Commercial', priority: 10, preBid: AT, preBidLocation: 'the project site 1600 W Demo', createdAt: ago, updatedAt: ago, preBidGoing: Object.assign({ answers: { [OB]: go } }, go) },
    { id: 'LE', name: 'Demo Commons Office', stage: 'New Lead', leadKind: 'Commercial', priority: 10, preBid: AT, preBidLocation: '600 Commons Demo Drive', createdAt: ago, updatedAt: ago }]);
  const srv = (lid, nm, who, em, where) => ({ id: 'SCH_prebid_' + lid + '_' + (em === OA ? 'a' : 'b'), source: 'prebid', prebidKey: 'lead:' + lid, leadId: lid, title: 'Pre-bid meeting — ' + nm, date: T, time: '10:00', endTime: '11:00',
    type: 'meeting', scope: 'company', by: 'Pre-bid meetings', createdBy: 'Pre-bid meetings', acceptedBy: 'Pre-bid meetings', assignee: who, assigneeEmail: em, schedFor: who, address: where, pid: '', internal: true, staffOnly: true, prebidFor: ['owner2'], preBidAt: AT, updatedAt: ago });
  H.cset('schedule', [
    srv('LA', 'Demo Armory', 'Owner Alpha', OA, 'the project site 1600 W Demo'), srv('LE', 'Demo Commons Office', 'Owner Alpha', OA, '600 Commons Demo Drive'),
    srv('LA', 'Demo Armory', 'Owner Beta', OB, 'the project site 1600 W Demo'), srv('LE', 'Demo Commons Office', 'Owner Beta', OB, '600 Commons Demo Drive'),
    { id: 'S_REALPB', title: 'Pre-bid walk — Demo Armory', leadId: 'LA', date: T, time: '10:00', type: 'meeting', scope: 'company', by: 'Office Helper', address: 'the project site 1600 W Demo', updatedAt: ago },
    { id: 'S_CREW', title: 'Demo crew day', date: T, time: '13:00', type: 'work', scope: 'company', vendor: 'Sample Electric', updatedAt: ago }]);
  ['invoices', 'projectDocs', 'punch', 'timesheets'].forEach(k => H.cset(k, []));
}
const IDS = ['SCH_prebid_LA_a', 'SCH_prebid_LE_a', 'SCH_prebid_LA_b', 'SCH_prebid_LE_b', 'S_REALPB', 'S_CREW'];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && (window._crm && window._crm.schedule || []).length >= 6 && !!window._gcHomeDup, null, 90000);
  await sleep(2500);
  return c;
}
const home = async c => { await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,._gcSheetOv,#_gcJobDash').forEach(o => o.remove()); window._gcJobPicker(); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 10000); await sleep(800); };
const read = c => c.ev(() => {
  const sec = k => { const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="' + k + '"]'); if (!b) return null;
    return { title: b.querySelector('.fh-sec > span').textContent, rows: [...b.querySelectorAll('.gc-pmf-it')].map(r => ({ id: r.getAttribute('data-id'), t: (r.querySelector('.tx b') || {}).textContent || '', sub: (r.querySelector('.tx small') || {}).textContent || '' })) }; };
  return { mine: sec('mine'), co: sec('co') };
});
const pb = rows => (rows || []).filter(r => /pre-?bid/i.test(r.t));
const sig = R => JSON.stringify([R.mine && R.mine.rows, R.co && R.co.rows]);

try {
  world();
  console.log('1. an admin not on the meetings: 🏢 Company schedule — one row per pre-bid meeting');
  const ad = await phone(AD, 'DELTA');
  await home(ad);
  let R = await read(ad);
  const P1 = pb(R.co && R.co.rows);
  ok(!!R.co && P1.length === 2, 'exactly 2 pre-bid rows on the company schedule (2 meetings × 2 owner copies + a real entry)', R);
  const arm = P1.find(r => /Armory/.test(r.t)), com = P1.find(r => /Commons/.test(r.t));
  ok(!!arm && arm.id === 'S_REALPB' && /Pre-bid walk/.test(arm.t), 'Armory: the person\'s own entry is the row kept (the automatic copies fold into it)', arm);
  ok(!!arm && /Owner Alpha, Owner Beta/.test(arm.sub) && /✓ going: Owner Beta/.test(arm.sub), 'Armory\'s line names both owners and "✓ going: Owner Beta"', arm);
  ok(!!com && /Owner Alpha, Owner Beta/.test(com.sub) && !/going/.test(com.sub), 'Commons: one row, both owners on its line', com);
  ok(R.co.rows.some(r => /Demo crew day/.test(r.t)) && /\(3\)/.test(R.co.title), 'the other company row is still there; the count says 3', R.co.title);
  if (SHOTS) await ad.page().screenshot({ path: path.join(SHOTS, 'after_phone_company_schedule.png') });

  console.log('2. stable: no churn, the same rows after redraws and after the duplicate sweep');
  await ad.ev(() => { window.__hdM = 0; const box = document.querySelector('#_gcJobPick .gc-pmf'); window.__hdMo = new MutationObserver(ms => { window.__hdM += ms.length; }); window.__hdMo.observe(box, { childList: true, subtree: true, attributes: true, characterData: true }); });
  await sleep(3200);
  const mut = await ad.ev(() => { window.__hdMo.disconnect(); return window.__hdM; });
  ok(mut === 0, 'no DOM change in the Home dashboard over ~3 s', mut);
  const s0 = sig(R);
  await home(ad); const R2 = await read(ad); await home(ad); const R3 = await read(ad);
  ok(sig(R2) === s0 && sig(R3) === s0, 'the same rows in the same order after two more Home draws', [R2.co, R3.co]);
  await ad.ev(() => window._gcSweepEverything(true)); await sleep(2500);
  const after = await ad.ev(async () => ({ crm: (window._crm.schedule || []).map(x => x.id), idb: ((await window.idbGet('schedule')) || []).map(x => x.id) }));
  ok(IDS.every(id => after.crm.includes(id) && after.idb.includes(id)), 'the duplicate sweep leaves the per-owner rows alone (nothing taken out of the screen\'s list / this phone)', after);
  await home(ad); const R4 = await read(ad);
  ok(sig(R4) === s0, 'after the sweep: the same 2 pre-bid rows (no back-and-forth)', R4.co);
  const cl = (H.cget('schedule') || []).map(x => x && x.id);
  ok(IDS.every(id => cl.includes(id)), 'nothing deleted in the cloud', cl);

  console.log('3. the Schedule page lists and the toast');
  const L = await ad.ev(() => { const la = window._gcSchedVisible(window._crm.schedule), P = window._gcPrebidSched; P._reset();
    const t = r => r.title, f = (U, who) => P.mix(la.filter(x => U !== 'company' || (x.scope !== 'personal' && x.scope !== 'tentative')), U, who, la).filter(r => /pre-?bid/i.test(r.title)).map(t);
    return { mineA: f('mine', 'Owner Alpha'), mineB: f('mine', 'Owner Beta'), company: f('company', 'Admin Delta'), all: f('all', 'Admin Delta'), extra: P.extra('company', 'Admin Delta', la, '') }; });
  ok(L.mineA.length === 2 && L.mineB.length === 2, 'each owner\'s 👤 My Schedule: their 2 pre-bid meetings', L);
  ok(L.company.length === 2 && L.all.length === 2 && L.all.includes('Pre-bid walk — Demo Armory') && !L.all.some(x => /^Pre-bid: Demo Armory/.test(x)), '🏢 Active Company / 👁 Everything: one row per meeting; the real Armory entry hides the derived one', L);
  ok(L.extra === -3, 'the 🏢 Active Company tab count drops the 3 folded copies (4 owner copies + the real entry → 2 rows)', L.extra);
  const toast = await ad.ev(() => { try { window._gcSys.css(); } catch (e) {} try { window._gcSys.toast('Test message'); } catch (e) { return null; }
    const t = [...document.querySelectorAll('.gcsys-toast')].pop(); if (!t) return null; const cs = getComputedStyle(t), r = t.getBoundingClientRect();
    const nav = document.getElementById('gc-fh-tabs'), nr = nav ? nav.getBoundingClientRect() : null;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { bg: cs.backgroundColor, color: cs.color, bottom: r.bottom, navTop: nr ? nr.top : null, visible: !!hit && (hit === t || t.contains(hit)) }; });
  ok(!!toast && toast.bg === 'rgb(255, 255, 255)' && toast.visible && (toast.navTop == null || toast.bottom <= toast.navTop + 1), 'the bid hub toast: white (no navy), shown above the bottom bar', toast);
  ok(ad.dialogs.length === 0, 'no alert / confirm / prompt', ad.dialogs);
  ok(ad.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e)).length === 0, 'no page errors', ad.errs);
  await ad.close();

  console.log('4. an owner\'s own Home: their copies on 👤 My schedule, not repeated below');
  world();
  const oa = await phone(OA, 'ALPHA');
  await home(oa);
  R = await read(oa);
  ok(!!R.mine && pb(R.mine.rows).length === 2 && pb(R.mine.rows).every(r => /^SCH_prebid_L[AE]_a$/.test(r.id)), '👤 My schedule: the owner\'s own 2 pre-bid rows', R.mine);
  ok(!!R.co && pb(R.co.rows).length === 0 && R.co.rows.some(r => /Demo crew day/.test(r.t)), '🏢 Company schedule: the same meetings are not listed again (the other owner\'s copies fold away)', R.co);
  if (SHOTS) await oa.page().screenshot({ path: path.join(SHOTS, 'after_phone_owner_home.png') });
  ok(oa.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e)).length === 0 && oa.dialogs.length === 0, 'no page errors, no dialogs', [oa.errs, oa.dialogs]);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
