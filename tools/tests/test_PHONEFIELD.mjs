// test_PHONEFIELD.mjs <build-dir> [shot-dir] — patch PHONEFIELD (owner 12/12). Offline harness, made-up people / jobs / schedule only
// (generic example.test accounts), iPhone size (390 wide, touch, iPhone user agent; shots at deviceScaleFactor 2) + a desktop pass:
//   0 · server: the 📋 Review bid row goes on the work day before the due day (Monday-due → Friday; a holiday Friday → Thursday);
//       the one-time re-date moves FUTURE review rows off a weekend, never a past / archived / other row, and a 2nd run changes nothing;
//   1 · a 📋 Review bid / pre-bid / bid-due row that arrives from the cloud: no "No job linked" box, no note, no page change;
//       a row the person makes by hand with no job, right after tapping Save: a small note at the bottom (no overlay, no navigation);
//   2 · the phone's bottom bar: Home, Approvals, Jobs, My Schedule, More, then 💎 Menu;
//   3 · the Field 💎 menu (admin): field tiles gated by role, Quick list, "🖥 All desktop tools ▸" collapsed (the desk's own panel
//       inside when opened), ✏️ Pick my buttons saves the person's choice + order, Reset = the role's; 📞 opens tel: / sms: links only;
//   4 · a superintendent's 💎: his field tiles (🦺 Safety, 🛠 Schedule work on his job — no 📅 New appointment);
//   5 · a Monday bid and its Friday review on My Schedule;
//   6 · the desktop 💎 menu is the old one; no page errors, no dialogs anywhere.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ── 0. server ── */
console.log('0. server: the review day');
{
  const IO = require(path.join(build, 'netlify/functions/_lib/planscope-io.js'));
  ok(IO.reviewDay('2026-12-21') === '2026-12-18', 'due Mon 12/21 → review Fri 12/18', IO.reviewDay('2026-12-21'));
  ok(IO.reviewDay('2026-12-23') === '2026-12-22', 'due Wed → review Tue', IO.reviewDay('2026-12-23'));
  ok(IO.reviewDay('2027-01-04') === '2026-12-31', 'due Mon 1/4/2027 → Thu 12/31 (Fri 1/1 is New Year’s Day)', IO.reviewDay('2027-01-04'));
  ok(IO.reviewDay('2026-12-28') === '2026-12-24', 'due Mon 12/28 → Thu 12/24 (Fri 12/25 is Christmas)', IO.reviewDay('2026-12-28'));
  const SRC = IO.SCHED_SRC, at = '2026-12-13T12:00:00.000Z', T = '2026-12-13';
  const L = [
    { id: 'R1', source: SRC, date: '2026-12-19', title: '📋 Review bid: Demo Armory — due 2026-12-21', assigneeEmail: 'owner-a@example.test' },   // Sat, future → Fri 12/18
    { id: 'R2', source: SRC, date: '2026-12-20', title: '📋 Review bid: Demo Plaza (no due in title)', assigneeEmail: 'owner-a@example.test' },  // Sun, future → Fri 12/18
    { id: 'R3', source: SRC, date: '2026-12-12', title: '📋 Review bid: Old — due 2026-12-14' },   // Sat, PAST → untouched
    { id: 'R4', source: SRC, date: '2026-12-26', title: '📋 Review bid: Gone — due 2026-12-28', archived: true, deleted: true },   // archived → untouched
    { id: 'R5', source: 'prebid', date: '2026-12-19', title: 'Pre-bid meeting — Demo Armory' },   // another source → untouched
    { id: 'R6', source: SRC, date: '2026-12-17', title: '📋 Review bid: Fine — due 2026-12-18' }];  // a weekday → untouched
  const before = JSON.parse(JSON.stringify(L));
  const n1 = IO.redateRows(L, T, at);
  ok(n1 === 2 && L[0].date === '2026-12-18' && L[1].date === '2026-12-18', 'the two future weekend rows move to Friday', { n1, d: L.map(x => x.date) });
  ok(L[0].redatedFrom === '2026-12-19' && JSON.parse(L[0].sig)[0] === '2026-12-18', 'the moved row keeps where it was (redatedFrom) and a new sig');
  ok(JSON.stringify(L.slice(2)) === JSON.stringify(before.slice(2)), 'past, archived, other-source and weekday rows: untouched');
  ok(L.length === 6, 'nothing removed');
  ok(IO.redateRows(L, T, at) === 0, 'a second run changes nothing (idempotent)');
}

const H = await import(pathToFileURL(HARNESS).href);
/* STOREPRICES (owner 12/15): the made-up company already connected every supplier account, so no SUPACCT_* To-Do card covers the page */
(await import('./lib/slice2/supacct.mjs')).supplierAccountsConnected(H.onFn, process.argv[2] || process.cwd());
const sleep = H.sleep;
const OA = 'owner-a@example.test', SU = 'super-e@example.test';
H.ACCOUNTS[OA] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[SU] = { id: 'u-supe', name: 'Demo Super', role: 'staff' };
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const dow = s => new Date(s + 'T12:00:00Z').getUTCDay();
const ago = new Date(Date.now() - 864e5).toISOString(), T = ymd(0);
/* the first Monday whose Friday review is still ahead */
let MON = null; for (let i = 4; i < 20; i++) { const d = ymd(i); if (dow(d) === 1) { MON = d; break; } }
const IO = require(path.join(build, 'netlify/functions/_lib/planscope-io.js'));
const FRI = IO.reviewDay(MON);
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OA, role: 'Admin', payType: 'owner', active: true },
    { id: 'u5', name: 'Demo Super', email: SU, role: 'Superintendent', payType: 'hourly', active: true }]);
  H.cset('projects', [
    { id: 'P1', name: 'Demo Kitchen Job', client: 'Sample Homeowner A', clientPhone: '555-0100', address: '101 Demo St', pm: 'Owner Alpha', super: 'Demo Super', status: 'Active', contractSigned: true, contract: 30000, updatedAt: ago },
    { id: 'P2', name: 'Demo Roof Job', client: 'Sample Homeowner B', address: '202 Demo Ave', pm: 'Owner Alpha', status: 'Active', contractSigned: true, contract: 20000, updatedAt: ago }]);
  H.cset('leads', []);
  H.cset('schedule', [
    { id: 'S_P1WORK', pid: 'P1', title: 'Hang drywall', date: T, time: '09:00', scope: 'company', type: 'work', vendor: 'Sample Drywall', updatedAt: ago },
    { id: 'SCH_bidreview_demo1', source: 'planscope-review', bidJobId: 'BJ1', link: 'https://example.test/#bidreview=BJ1', title: '📋 Review bid: Demo Armory — due ' + MON, date: FRI, time: '09:00', type: 'meeting',
      assignee: 'Owner Alpha', assigneeEmail: OA, schedFor: 'Owner Alpha', createdBy: 'Bid review', by: 'Bid review', pid: '', internal: true, staffOnly: true, updatedAt: ago },
    { id: 'S_BIDDUE', source: 'prebid', leadId: 'LX', title: 'Bid due: Demo Armory', date: MON, type: 'fyi', _gcFyi: true, assignee: 'Owner Alpha', assigneeEmail: OA, createdBy: 'Pre-bid meetings', updatedAt: ago }]);
  ['invoices', 'projectDocs', 'punch', 'timesheets', 'customers'].forEach(k => H.cset(k, []));
}
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` + INIT }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && (window._crm && window._crm.schedule || []).length >= 3 && !!window._gcPhoneField && !!document.getElementById('_gcFieldHubBtn'), null, 90000);
  await sleep(2500);
  try { const cdp = await c.page().context().newCDPSession(c.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 664, deviceScaleFactor: 2, mobile: true }); } catch (e) {}
  return c;
}
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
const tapHub = async c => { await c.page().click('#_gcFieldHubBtn'); await H.waitFor(c, () => !!document.getElementById('gc-pf'), null, 5000); await sleep(400); };
const noJobBox = c => c.ev(() => /No job linked/.test(document.body.innerText) || [...document.querySelectorAll('body > div')].some(d => { const r = d.getBoundingClientRect(), st = getComputedStyle(d); return st.position === 'fixed' && r.width >= innerWidth - 2 && r.height >= innerHeight - 2 && /without a project/.test(d.textContent || ''); }));

try {
  world();
  /* ── 1–3: the admin's phone ── */
  console.log('1. the "No job linked" box');
  const a = await phone(OA, 'admin-phone');
  await a.ev(() => { window.__pfAdd = rows => { window._setSchedule(prev => (prev || []).concat(rows)); try { window._crm.schedule = (window._crm.schedule || []).concat(rows); } catch (e) {} }; });   // a sync / a save: the screen's list + the CRM's in-memory list (as the CRM's own savers mirror it)
  const v0 = await a.ev(() => ({ hash: location.hash, home: !!document.querySelector('#_gcJobPick.gc-fh') }));
  ok(!(await noJobBox(a)), 'the server\'s 📋 Review bid row (no job) on the schedule at load: no box');
  /* rows that arrive from the cloud later (a sync): a review row, a pre-bid, a lead's visit — the old poller boxed each one */
  await a.ev(() => window.__pfAdd([
    { id: 'SCH_bidreview_demo2', source: 'planscope-review', bidJobId: 'BJ2', title: '📋 Review bid: Demo Plaza — due 2027-01-11', date: '2027-01-08', createdBy: 'Bid review', pid: '' },
    { id: 'SCH_prebid_x', source: 'prebid', prebidKey: 'lead:LZ', leadId: 'LZ', title: 'Pre-bid meeting — Demo Plaza', date: '2027-01-05', createdBy: 'Pre-bid meetings' },
    { id: 'S_SYNCED_MEET', title: 'Office meeting', date: '2027-01-06', createdBy: 'Someone Else' }]));
  await sleep(7000);
  const v1 = await a.ev(() => ({ hash: location.hash, home: !!document.querySelector('#_gcJobPick.gc-fh'), note: !!document.getElementById('gc-nojob-note') }));
  ok(!(await noJobBox(a)) && !v1.note, 'rows synced in later (review bid, pre-bid, someone else\'s meeting): no box, no note', v1);
  ok(v1.hash === v0.hash && v1.home === v0.home, 'the page did not change by itself', { v0, v1 });
  /* a person's own Save of a hand-made row with no job → the small note; a system row saved the same way → nothing */
  await a.ev(() => { const b = document.createElement('button'); b.id = 'pf-t-save'; b.textContent = 'Save'; b.style.cssText = 'position:fixed;top:60px;left:10px;z-index:100100';
    b.onclick = () => window.__pfAdd([{ id: 'S_MINE_' + Date.now(), title: 'Coffee with the supplier', date: '2027-01-07', time: '08:00', createdBy: 'Owner Alpha' }]); document.body.appendChild(b); });
  await a.page().click('#pf-t-save');
  await H.waitFor(a, () => !!document.getElementById('gc-nojob-note'), null, 6000);
  const nt = await a.ev(() => { const n = document.getElementById('gc-nojob-note'); if (!n) return null; const r = n.getBoundingClientRect(); return { h: r.height, w: r.width, t: n.innerText, fixedFull: r.height >= innerHeight - 2 }; });
  /* NOJOBFIX: the note now carries "No job linked" and three buttons (Create project / Link a job / Skip), so it is taller on a phone —
     still a card at the bottom of the page (under half the screen), never the old full-screen box */
  ok(nt && nt.h < 0.5 * (await a.ev(() => innerHeight)) && !nt.fixedFull && /no job linked/i.test(nt.t), 'my own Save of a no-job row: a small in-page note (not a page)', nt);
  ok(!(await a.ev(() => [...document.querySelectorAll('body > div')].some(d => { if (d.id === 'gc-nojob-note') return false; const r = d.getBoundingClientRect(), st = getComputedStyle(d); return st.position === 'fixed' && r.width >= innerWidth - 2 && r.height >= innerHeight - 2 && /without a project|No job linked/.test(d.textContent || ''); }))), '…and no full-screen box');
  await a.ev(() => { const n = document.getElementById('gc-nojob-note'); if (n) n.remove(); const b = document.getElementById('pf-t-save'); b.onclick = () => window.__pfAdd([{ id: 'SCH_bidreview_x' + Date.now(), source: 'planscope-review', bidJobId: 'BJ9', title: '📋 Review bid: Demo X — due 2027-01-11', date: '2027-01-08', createdBy: 'Bid review' }]); });
  await a.page().click('#pf-t-save'); await sleep(4500);
  ok(!(await a.ev(() => !!document.getElementById('gc-nojob-note'))), 'a system row (Review bid) right after a Save: no note');
  await a.ev(() => { const b = document.getElementById('pf-t-save'); if (b) b.remove(); });

  console.log('2. the bottom bar');
  const bar = await a.ev(() => { const t = document.getElementById('gc-fh-tabs'); return { k: [...t.querySelectorAll(':scope > button[data-t]')].map(b => b.getAttribute('data-t')), txt: t.innerText.replace(/\s+/g, ' ').trim(), hubLast: !!t.querySelector('#gc-pu-dock #_gcFieldHubBtn') }; });
  ok(JSON.stringify(bar.k) === JSON.stringify(['home', 'appr', 'jobs', 'ra-sched', 'more']), 'Home, Approvals, Jobs, My Schedule, More', bar);
  ok(bar.hubLast && /More Menu/.test(bar.txt), '…then 💎 Menu', bar.txt);
  await SHOT(a, 'bar.png');

  console.log('3. the Field 💎 menu (admin)');
  const before = await a.ev(() => { window._gcToggleHub(); const p = document.querySelector('.gc-hub-panel'); const n = p ? p.querySelectorAll('.gc-hub-item').length : -1; window._gcCloseHub(); return n; });
  await tapHub(a);
  const m = await a.ev(() => { const o = document.getElementById('gc-pf'); return { tiles: [...o.querySelectorAll('[data-pf]')].map(b => b.getAttribute('data-pf')), list: [...o.querySelectorAll('[data-pfl]')].map(b => b.getAttribute('data-pfl')),
    deskHidden: o.querySelector('.gc-pf-host').hidden, hubPanels: document.querySelectorAll('.gc-hub-panel').length, deskTxt: o.querySelector('[data-pf-desk]').innerText.replace(/\s+/g, ' ') }; });
  const ADM = ['upload', 'photo', 'docs', 'log', 'receipt', 'work', 'appt', 'punch', 'nav', 'call', 'mat', 'problem'];
  ok(JSON.stringify(m.tiles) === JSON.stringify(ADM), 'admin tiles (the admin role has no 🦺 Safety tool, so no Safety tile)', m.tiles);
  ok(JSON.stringify(m.list.filter(x => x !== 'mymail')) === JSON.stringify(['sched', 'msgs', 'todo']), 'Quick: My schedule, Messages, To-dos (and My email for a GrayCo sign-in, patch MYEMAIL)', m.list);
  ok(m.deskHidden && m.hubPanels === 0 && /All desktop tools ▸/.test(m.deskTxt), '🖥 All desktop tools ▸ is collapsed (no desk panel drawn)', m);
  console.log('    menu items: before ' + before + ' (the desk 💎 panel on the phone) → after ' + (m.tiles.length + m.list.length + 1) + ' (' + m.tiles.length + ' tiles + ' + m.list.length + ' quick + 1 collapsed row)');
  await SHOT(a, 'menu_admin.png');
  await a.page().click('[data-pf-desk]'); await sleep(1200);
  const dk = await a.ev(() => { const p = document.querySelector('#gc-pf .gc-pf-host .gc-hub-panel'); return p ? { n: p.querySelectorAll('.gc-hub-item').length, pos: getComputedStyle(p).position } : null; });
  ok(dk && dk.n >= 20 && dk.pos === 'static', 'opened: the desk\'s own 💎 panel inside the menu', dk);
  ok(before >= 50, 'the desk panel itself is unchanged (' + before + ' items)', before);
  await a.page().click('[data-pf-desk]'); await sleep(300);
  ok(await a.ev(() => !document.querySelector('.gc-hub-panel') && document.querySelector('#gc-pf .gc-pf-host').hidden), 'tapped again: collapsed, the panel closed');
  /* 📞 Call / text: links only */
  const fn0 = a.fn.length;
  await a.page().click('#gc-pf [data-pf="call"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pf-sub [data-pj]'), null, 4000);
  await a.page().click('#gc-pf-sub [data-pj="P1"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pf-sub [data-pf-tel]'), null, 4000);
  const cl = await a.ev(() => { const o = document.getElementById('gc-pf-sub'); return { tel: o.querySelector('[data-pf-tel]').getAttribute('href'), sms: o.querySelector('[data-pf-sms]').getAttribute('href'), menu: !!document.getElementById('gc-pf') }; });
  ok(cl.tel === 'tel:5550100' && cl.sms === 'sms:5550100', '📞 Call / text: tel: and sms: links (the phone\'s own apps)', cl);
  ok(!a.fn.slice(fn0).some(f => /sms|text|twilio|send|email/i.test(f.name)), 'nothing sent by the app', a.fn.slice(fn0).map(f => f.name));
  ok(!cl.menu, 'the 💎 menu closed when the tile was tapped');
  await a.ev(() => { const o = document.getElementById('gc-pf-sub'); if (o) o.remove(); });
  /* ✏️ Pick my buttons */
  await tapHub(a);
  await a.page().click('#gc-pf [data-pf-edit]'); await H.waitFor(a, () => !!document.querySelector('#gc-pf-sub .gc-pf-ed'), null, 4000);
  const ed = await a.ev(() => [...document.querySelectorAll('#gc-pf-sub .it')].map(x => x.getAttribute('data-id') + (x.querySelector('[data-tg]').classList.contains('on') ? '+' : '-')));
  ok(ed.length === ADM.length && ed.every(x => /\+$/.test(x)), 'the editor lists only the tiles this role may use, all on (the role\'s defaults)', ed);
  await a.page().click('#gc-pf-sub .it[data-id="appt"] [data-tg]'); await a.page().click('#gc-pf-sub .it[data-id="mat"] [data-tg]');
  for (let i = 0; i < 8; i++) await a.page().click('#gc-pf-sub .it[data-id="nav"] [data-up]');
  await a.ev(() => { const b = document.querySelector('#gc-pf-sub .bd'); if (b) b.scrollTop = 0; }); await sleep(200);
  await SHOT(a, 'pick_buttons.png');
  await a.page().click('#gc-pf-sub [data-pf-save]'); await sleep(500);
  const t2 = await a.ev(() => [...document.querySelectorAll('#gc-pf [data-pf]')].map(b => b.getAttribute('data-pf')));
  ok(t2[0] === 'nav' && t2.indexOf('appt') < 0 && t2.indexOf('mat') < 0 && t2.length === ADM.length - 2, 'saved: 🧭 first, 📅 and 📦 off', t2);
  await a.ev(() => window._gcPhoneField.close()); await tapHub(a);
  const t3 = await a.ev(() => [...document.querySelectorAll('#gc-pf [data-pf]')].map(b => b.getAttribute('data-pf')));
  ok(JSON.stringify(t3) === JSON.stringify(t2), 'kept for next time', t3);
  ok(await a.ev(() => { try { return JSON.parse(localStorage.getItem(window._gcPhoneField.prefKey())).on.length > 0 && /owner-a@example\.test$/.test(window._gcPhoneField.prefKey()); } catch (e) { return false; } }), 'kept per person (keyed by the signed-in person)');
  await a.page().click('#gc-pf [data-pf-edit]'); await H.waitFor(a, () => !!document.querySelector('#gc-pf-sub [data-pf-reset]'), null, 4000);
  await a.page().click('#gc-pf-sub [data-pf-reset]'); await sleep(400);
  const t4 = await a.ev(() => [...document.querySelectorAll('#gc-pf [data-pf]')].map(b => b.getAttribute('data-pf')));
  ok(JSON.stringify(t4) === JSON.stringify(ADM), 'Reset: back to the role\'s defaults', t4);
  /* a bar tab closes the menu */
  await a.page().click('#gc-fh-tabs [data-t="home"]'); await sleep(400);
  ok(await a.ev(() => !document.getElementById('gc-pf')), 'a bottom-bar tab closes the 💎 menu');

  console.log('5. a Monday bid and its Friday review (My Schedule)');
  /* a Friday that is a holiday (New Year's Day 2027): the review is on the workday before it */
  const hol = /-(01-01|07-04|12-24|12-25)$/.test(new Date(new Date(FRI + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10));
  ok((dow(FRI) === 5 || (dow(FRI) === 4 && hol)) && dow(MON) === 1, 'the review (' + FRI + ') is the Friday (or the workday before a holiday Friday) before the Monday due day (' + MON + ')');
  const thu = new Date(new Date(FRI + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
  await a.ev(d => window._gcPmField.open({ view: 'week', day: d }), thu); await sleep(900);
  const wk = await a.ev(([f, mo]) => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="sched"],.gc-ra-sheet.sched'); if (!o) return null; const F = o.querySelector('.gc-pmf-day[data-day="' + f + '"]'), M = o.querySelector('.gc-pmf-day[data-day="' + mo + '"]'); return { fri: F ? F.innerText.replace(/\s+/g, ' ') : '', mon: M ? M.innerText.replace(/\s+/g, ' ') : '' }; }, [FRI, MON]);
  ok(wk && /Review bid: Demo Armory/.test(wk.fri), 'Friday: 📋 Review bid: Demo Armory', wk);
  ok(wk && /Bid due: Demo Armory/.test(wk.mon) && !/Review bid/.test(wk.mon), 'Monday: the bid is due (the review is not on Monday)', wk);
  await a.ev(() => document.querySelectorAll('.gc-pf-toast').forEach(t => t.remove()));
  if (SHOTS) { await a.ev(f => { const d = document.querySelector('.gc-pmf-day[data-day="' + f + '"]'); if (d) d.scrollIntoView({ block: 'start' }); }, FRI); await sleep(300); }
  await SHOT(a, 'review_friday.png');
  ok(!(await noJobBox(a)), 'still no "No job linked" box');
  ok(a.errs.length === 0 && a.dialogs.length === 0, 'admin phone: no page errors, no dialogs', { e: a.errs, d: a.dialogs });
  await a.close(); OPEN.splice(OPEN.indexOf(a), 1);

  console.log('4. a superintendent\'s 💎');
  const su = await phone(SU, 'super-phone');
  await tapHub(su);
  const sm = await su.ev(() => ({ tiles: [...document.querySelectorAll('#gc-pf [data-pf]')].map(b => b.getAttribute('data-pf')), app: window._gcRA.app() }));
  ok(sm.tiles.indexOf('safety') >= 0 && sm.tiles.indexOf('mat') >= 0 && sm.tiles.indexOf('punch') >= 0, 'his tiles: 🦺 Safety, 📦 Materials, ☐ Punch', sm);
  ok(sm.tiles.indexOf('appt') < 0, 'no 📅 New appointment (not his action)', sm.tiles);
  ok(sm.tiles.indexOf('work') >= 0, '🛠 Schedule work — on the job he runs', sm.tiles);
  await SHOT(su, 'menu_super.png');
  await su.page().click('#gc-pf [data-pf="work"]'); await sleep(1200);
  const sw = await su.ev(() => ({ menu: !!document.getElementById('gc-pf'), txt: document.body.innerText.slice(0, 3000) }));
  ok(!sw.menu && /Demo Kitchen Job/.test(sw.txt), '🛠 opens his job\'s schedule (Demo Kitchen Job)', sw.menu);
  ok(su.errs.length === 0 && su.dialogs.length === 0, 'super phone: no page errors, no dialogs', { e: su.errs, d: su.dialogs });
  await su.close(); OPEN.splice(OPEN.indexOf(su), 1);

  console.log('6. desktop: the 💎 menu is the old one');
  const d = await H.computer('admin-desk', { build, viewport: { width: 1366, height: 860 }, init: INIT }); OPEN.push(d);
  await H.signIn(d, OA, 9000);
  await H.waitFor(d, () => !!document.getElementById('gc-hub-btn') && !!window._gcPhoneField && !!window._gcToggleHub, null, 60000); await sleep(2500);
  await d.ev(() => { const b = document.getElementById('gc-hub-btn'); const r = b.getBoundingClientRect(); if (r.width) b.click(); else window._gcToggleHub(); }); await sleep(800);
  const dd = await d.ev(() => ({ panel: !!document.querySelector('.gc-hub-panel'), n: document.querySelectorAll('.gc-hub-panel .gc-hub-item').length, field: !!document.getElementById('gc-pf') }));
  ok(dd.panel && dd.n >= 50 && !dd.field, 'desktop: the desk 💎 panel, no field menu', dd);
  ok(d.errs.length === 0 && d.dialogs.length === 0, 'desktop: no page errors, no dialogs', { e: d.errs, d: d.dialogs });
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) try { await c.close(); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
