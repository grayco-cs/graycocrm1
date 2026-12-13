// test_HOMEDUP.mjs <build-dir> [shot-dir] — patch HOMEDUP (owner 12/11). Offline harness, made-up people / jobs / schedule only (generic
// example.test accounts), iPhone 13 size (390x664, touch, iPhone user agent) + a desktop pass:
//   v1 · the server's per-owner pre-bid rows never show twice; the duplicate sweep leaves them alone (the back-and-forth); nothing
//        deleted; the bid hub toast is white and above the phone's bottom bar;
//   v2 · an admin's Home opens on 👤 My schedule (their own appointment), 🏢 Company = the jobs' work only (no pre-bids, meetings,
//        appointments), "👤 Me ▾" shows another admin's pre-bids, a PM's key dates (start, inspection — not the crew days), a super's
//        full working days, 👥 Everyone; the Schedule page lists follow the same rules; the Desk card opens on 📅 My Schedule with
//        🏢 Company schedule ›, the Schedule page's View As has 👥 Everyone;
//      · a PM (not admin): his Home "📅 Today" as before (no card, no picker);
//      · a superintendent: Home leads with today's work on his job + "＋ Add to schedule"; he can add / move entries on his job, not on a
//        job he is not assigned to (and not the job info); 🗄 Archive asks in the page; no page errors, no dialogs;
//      · desktop 🏠 Dashboard 📅 card: 👤 My schedule first, 🏢 Company = the jobs' work only.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const OA = 'owner-a@example.test', OB = 'owner-b@example.test', AD = 'admin-d@example.test', PM = 'pm-c@example.test', SU = 'super-e@example.test';
H.ACCOUNTS[OA] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[OB] = { id: 'u-ownb', name: 'Owner Beta', role: 'admin' };
H.ACCOUNTS[AD] = { id: 'u-admd', name: 'Admin Delta', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmc', name: 'Demo PM', role: 'staff' };
H.ACCOUNTS[SU] = { id: 'u-supe', name: 'Demo Super', role: 'staff' };
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = new Date(Date.now() - 864e5).toISOString(), T = ymd(0), T1 = ymd(1), AT = T + 'T10:00';
// harness only: the old-deployment banner (the harness is not the real host) is taken out of the shots; every draw of the Dashboard
// 📅 card is recorded from the first one (window.__dsLog)
const INIT = `addEventListener('DOMContentLoaded',()=>{window.__dsLog=[];new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}const c=document.getElementById('gc-dsched');if(c){const t=c.innerText.replace(/\\s+/g,' ').slice(0,300);const L=window.__dsLog;if(L[L.length-1]!==t)L.push(t);}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const OWN = SHOTS ? path.join(SHOTS, 'owner') : '';
if (OWN) try { fs.mkdirSync(OWN, { recursive: true }); } catch (e) {}
const OSHOT = async (c, n) => { if (OWN) await c.page().screenshot({ path: path.join(OWN, n) }); };
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OA, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Owner Beta', email: OB, role: 'Admin', payType: 'owner', active: true },
    { id: 'u4', name: 'Admin Delta', email: AD, role: 'Office Manager', active: true },
    { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true },
    { id: 'u5', name: 'Demo Super', email: SU, role: 'Superintendent', payType: 'hourly', active: true }]);
  H.cset('projects', [
    { id: 'P1', name: 'Demo Kitchen Job', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', super: 'Demo Super', status: 'Active', contractSigned: true, contract: 30000, updatedAt: ago },
    { id: 'P2', name: 'Demo Roof Job', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Roofing', pm: 'Other PM', status: 'Active', contractSigned: true, contract: 20000, updatedAt: ago }]);
  const go = { by: 'Owner Beta', email: OB, at: ago, going: true, for: AT };
  H.cset('leads', [
    { id: 'LA', name: 'Demo Armory', stage: 'New Lead', leadKind: 'Commercial', priority: 10, preBid: AT, preBidLocation: 'the project site 1600 W Demo', createdAt: ago, updatedAt: ago, preBidGoing: Object.assign({ answers: { [OB]: go } }, go) },
    { id: 'LE', name: 'Demo Commons Office', stage: 'New Lead', leadKind: 'Commercial', priority: 10, preBid: AT, preBidLocation: '600 Commons Demo Drive', createdAt: ago, updatedAt: ago }]);
  const srv = (lid, nm, who, em, where) => ({ id: 'SCH_prebid_' + lid + '_' + (em === OA ? 'a' : 'b'), source: 'prebid', prebidKey: 'lead:' + lid, leadId: lid, title: 'Pre-bid meeting — ' + nm, date: T, time: '10:00', endTime: '11:00',
    type: 'meeting', scope: 'company', by: 'Pre-bid meetings', createdBy: 'Pre-bid meetings', acceptedBy: 'Pre-bid meetings', assignee: who, assigneeEmail: em, schedFor: who, address: where, pid: '', internal: true, staffOnly: true, prebidFor: ['owner2'], preBidAt: AT, updatedAt: ago });
  const job = (id, o) => Object.assign({ id, scope: 'company', type: 'work', updatedAt: ago }, o);
  H.cset('schedule', [
    srv('LA', 'Demo Armory', 'Owner Alpha', OA, 'the project site 1600 W Demo'), srv('LE', 'Demo Commons Office', 'Owner Alpha', OA, '600 Commons Demo Drive'),
    srv('LA', 'Demo Armory', 'Owner Beta', OB, 'the project site 1600 W Demo'), srv('LE', 'Demo Commons Office', 'Owner Beta', OB, '600 Commons Demo Drive'),
    { id: 'S_REALPB', title: 'Pre-bid walk — Demo Armory', leadId: 'LA', date: T, time: '10:00', type: 'meeting', scope: 'company', by: 'Office Helper', address: 'the project site 1600 W Demo', updatedAt: ago },
    { id: 'S_DELTA', title: 'Estimate — Sample Homeowner C', date: T, time: '15:00', type: 'appointment', scope: 'company', assignee: 'Admin Delta', by: 'Admin Delta', address: '303 Demo Ln', updatedAt: ago },
    job('S_CREW', { title: 'Demo crew day', date: T, time: '13:00', vendor: 'Sample Electric' }),
    job('S_P1START', { pid: 'P1', title: 'Demo Kitchen Job — Project Start', date: T, time: '07:00', _autoBookend: 'start' }),
    job('S_P1DRY', { pid: 'P1', title: 'Hang drywall', date: T, time: '09:00', vendor: 'Sample Drywall', assignee: 'Sample Drywall' }),
    job('S_P1INS', { pid: 'P1', title: 'Framing inspection', date: T1, time: '10:00', type: 'inspection' }),
    job('S_P2WORK', { pid: 'P2', title: 'Tear-off', date: T, time: '08:00', vendor: 'Sample Roofing', assignee: 'Sample Roofing' })]);
  ['invoices', 'projectDocs', 'punch', 'timesheets'].forEach(k => H.cset(k, []));
}
const IDS = ['SCH_prebid_LA_a', 'SCH_prebid_LE_a', 'SCH_prebid_LA_b', 'SCH_prebid_LE_b', 'S_REALPB', 'S_DELTA', 'S_CREW', 'S_P1START', 'S_P1DRY', 'S_P1INS', 'S_P2WORK'];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` + INIT }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && (window._crm && window._crm.schedule || []).length >= 11 && !!window._gcHomeDup, null, 90000);
  await sleep(2500);
  return c;
}
const home = async c => { await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,._gcSheetOv,#_gcJobDash,.gcji-page').forEach(o => o.remove()); window._gcJobPicker(); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 10000); await sleep(800); };
const card = c => c.ev(() => {
  const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (!b) return null;
  const more = b.querySelector('[data-pmf-a="twall"]'); if (more) more.click();
  const b2 = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]');
  return { view: b2.getAttribute('data-hd-view'), title: b2.querySelector('.fh-sec > span').textContent, toggles: [...b2.querySelectorAll('[data-hd-v]')].map(x => x.getAttribute('data-hd-v') + (x.classList.contains('on') ? '*' : '')),
    pick: [...b2.querySelectorAll('select[data-hd-pick] option')].map(o => o.value), add: [...b2.querySelectorAll('[data-hd-add]')].map(x => x.getAttribute('data-hd-add')),
    rows: [...b2.querySelectorAll('.gc-pmf-it')].map(r => ({ id: r.getAttribute('data-id'), t: (r.querySelector('.tx b') || {}).textContent || '', sub: (r.querySelector('.tx small') || {}).textContent || '', ed: /Edit schedule/.test(r.textContent) })) };
});
const ids = K => (K && K.rows || []).map(r => r.id);
const pb = K => (K && K.rows || []).filter(r => /pre-?bid/i.test(r.t));
const tapV = (c, v) => c.ev(v => { const b = document.querySelector('#_gcJobPick [data-hd-v="' + v + '"]'); if (b) b.click(); return !!b; }, v);
const pick = (c, v) => c.ev(v => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value === v; }, v);
const noErr = c => c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));

try {
  world();
  console.log('1. an admin: Home opens on 👤 My schedule; 🏢 Company = job work only');
  const ad = await phone(AD, 'DELTA');
  await home(ad);
  let K = await card(ad);
  ok(!!K && K.view === 'me' && /👤 My schedule/.test(K.title) && K.toggles.join() === 'me*,co', 'opens on 👤 My schedule, with 👤 Mine / 🏢 Company', K && [K.view, K.title, K.toggles]);
  ok(!!K && ids(K).join() === 'S_DELTA', 'my schedule: my own appointment only (not the company\'s work, not other people\'s pre-bids)', K && K.rows);
  ok(!!K && K.pick[0] === 'me' && K.pick.includes('p:Owner Beta') && K.pick.includes('p:Demo PM') && K.pick.includes('p:Demo Super') && K.pick[K.pick.length - 1] === 'all' && !K.pick.includes('p:Admin Delta'), '"👤 Me ▾": Me, every other staff member, 👥 Everyone', K && K.pick);
  await SHOT(ad, 'v2_phone_admin_my_schedule.png'); await OSHOT(ad, '1_phone_admin_my_schedule.png');
  await tapV(ad, 'co'); await sleep(400); K = await card(ad);
  ok(K.view === 'co' && /🏢 Company schedule/.test(K.title) && ['S_CREW', 'S_P1START', 'S_P1DRY', 'S_P2WORK'].every(i => ids(K).includes(i)), '🏢 Company: the jobs\' work today (crew / sub days, the job start)', K.rows);
  ok(!pb(K).length && !ids(K).includes('S_DELTA') && !ids(K).includes('S_REALPB'), '🏢 Company: no pre-bids, meetings or appointments', K.rows);
  ok(ids(K).includes('S_P1INS'), '🏢 Company: a job inspection (tomorrow) is company work', ids(K));
  await SHOT(ad, 'v2_phone_admin_company.png'); await OSHOT(ad, '2_phone_admin_company.png');

  console.log('2. 👤 Me ▾: anyone\'s schedule');
  await pick(ad, 'p:Owner Beta'); await sleep(400); K = await card(ad);
  ok(/Owner Beta’s schedule/.test(K.title) && pb(K).length === 2 && pb(K).every(r => /^SCH_prebid_L[AE]_b$/.test(r.id)) && pb(K).every(r => r.ed), 'another admin: Owner Beta\'s 2 pre-bid meetings (his own rows, with the normal ✏️ button)', K.rows);
  await pick(ad, 'p:Demo PM'); await sleep(400); K = await card(ad);
  ok(ids(K).includes('S_P1START') && ids(K).includes('S_P1INS') && !ids(K).includes('S_P1DRY') && !ids(K).includes('S_P2WORK'), 'the PM: his job\'s KEY dates (start, inspection) — not the crew days in between, not another PM\'s job', ids(K));
  await SHOT(ad, 'v2_phone_picker_pm.png');
  if (OWN) {   // the person list drawn open for the owner's picture (a phone's own pop-up list is not in a screenshot)
    await ad.ev(() => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (!s) return; s.value = 'me'; s.size = Math.min(8, s.options.length); s.style.maxWidth = 'none'; s.style.width = '100%'; s.style.borderRadius = '12px'; s.scrollIntoView({ block: 'center' }); });
    await sleep(300); await OSHOT(ad, '3_phone_person_picker_open.png');
    await ad.ev(() => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (s) { s.size = 0; s.removeAttribute('style'); } });
    await pick(ad, 'p:Demo PM'); await sleep(400);
  }
  await pick(ad, 'p:Demo Super'); await sleep(400); K = await card(ad);
  ok(['S_P1START', 'S_P1DRY', 'S_P1INS'].every(i => ids(K).includes(i)) && !ids(K).includes('S_P2WORK'), 'the super: his job\'s full working schedule (start, drywall days, inspection)', ids(K));
  await pick(ad, 'p:Owner Alpha'); await sleep(400); K = await card(ad);
  ok(!ids(K).some(i => /^S_P/.test(i)) && pb(K).length === 2, 'someone not on the job (Owner Alpha): none of its dates, his own pre-bids', ids(K));
  await pick(ad, 'all'); await sleep(400); K = await card(ad);
  ok(/Everyone/.test(K.title) && pb(K).length === 2 && ids(K).includes('S_DELTA') && ids(K).includes('S_P1DRY'), '👥 Everyone: everything, one row per pre-bid meeting', ids(K));
  await tapV(ad, 'me'); await sleep(300);

  console.log('3. stable: no churn, the same rows after redraws and after the duplicate sweep');
  await home(ad);
  const s0 = JSON.stringify(await card(ad));
  await ad.ev(() => { window.__hdM = 0; const box = document.querySelector('#_gcJobPick .gc-pmf'); window.__hdMo = new MutationObserver(ms => { window.__hdM += ms.length; }); window.__hdMo.observe(box, { childList: true, subtree: true, attributes: true, characterData: true }); });
  await sleep(3200);
  const mut = await ad.ev(() => { window.__hdMo.disconnect(); return window.__hdM; });
  ok(mut === 0, 'no DOM change in the Home dashboard over ~3 s', mut);
  await home(ad); const s1 = JSON.stringify(await card(ad));
  ok(s1 === s0, 'the same card after another Home draw', [s0, s1]);
  await ad.ev(() => window._gcSweepEverything(true)); await sleep(2500);
  const after = await ad.ev(async () => ({ crm: (window._crm.schedule || []).map(x => x.id), idb: ((await window.idbGet('schedule')) || []).map(x => x.id) }));
  ok(IDS.every(id => after.crm.includes(id) && after.idb.includes(id)), 'the duplicate sweep leaves the per-owner rows alone', after);
  ok(IDS.every(id => (H.cget('schedule') || []).some(x => x && x.id === id)), 'nothing deleted in the cloud');

  console.log('4. the Schedule page lists, the toast');
  const L = await ad.ev(() => { const la = window._gcSchedVisible(window._crm.schedule), P = window._gcPrebidSched, PR = window._crm.projects; P._reset();
    const base = (U, who) => U === 'company' ? la.filter(x => x.scope !== 'personal' && x.scope !== 'tentative') : U === 'mine' ? la.filter(F => F.assignee === who || F.by === who || (F.pid && PR.some(p => p.id === F.pid && p.pm === who))) : la;
    const f = (U, who) => P.mix(base(U, who), U, who, la).map(r => r.id);
    return { mineA: f('mine', 'Owner Alpha'), company: f('company', 'Admin Delta'), all: f('all', 'Admin Delta'), pm: f('mine', 'Demo PM'), sup: f('mine', 'Demo Super') }; });
  ok(L.mineA.filter(i => /prebid|PBS_/.test(i)).length === 2, 'Owner Alpha\'s 👤 My Schedule: his 2 pre-bid meetings', L.mineA);
  ok(!L.company.some(i => /prebid|PBS_|S_REALPB|S_DELTA/.test(i)) && ['S_CREW', 'S_P1DRY', 'S_P1START', 'S_P1INS', 'S_P2WORK'].every(i => L.company.includes(i)), '🏢 Active Company: the jobs\' work only', L.company);
  ok(L.pm.includes('S_P1START') && L.pm.includes('S_P1INS') && !L.pm.includes('S_P1DRY'), 'the PM\'s 👤 My Schedule (admin viewing): key dates, not the drywall days', L.pm);
  ok(['S_P1START', 'S_P1DRY', 'S_P1INS'].every(i => L.sup.includes(i)), 'the super\'s 👤 My Schedule: the job\'s working days', L.sup);
  const toast = await ad.ev(() => { try { window._gcSys.css(); window._gcSys.toast('Test message'); } catch (e) { return null; }
    const t = [...document.querySelectorAll('.gcsys-toast')].pop(); if (!t) return null; const cs = getComputedStyle(t), r = t.getBoundingClientRect();
    const nav = document.getElementById('gc-fh-tabs'), nr = nav ? nav.getBoundingClientRect() : null; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { bg: cs.backgroundColor, bottom: r.bottom, navTop: nr ? nr.top : null, visible: !!hit && (hit === t || t.contains(hit)) }; });
  ok(!!toast && toast.bg === 'rgb(255, 255, 255)' && toast.visible && (toast.navTop == null || toast.bottom <= toast.navTop + 1), 'the bid hub toast: white, above the bottom bar', toast);
  ok(ad.dialogs.length === 0 && noErr(ad).length === 0, 'no page errors, no dialogs', [ad.dialogs, noErr(ad)]);
  await ad.close();

  console.log('5. desktop: the Desk card opens on 📅 My Schedule; the Schedule page');
  world();
  const dk = await H.computer('DESK', { build, viewport: { width: 1440, height: 1000 }, init: INIT }); OPEN.push(dk);
  await H.signIn(dk, AD, 15000);
  await H.waitFor(dk, () => typeof window._setView === 'function' && (window._crm && window._crm.schedule || []).length >= 11 && !!window._gcHomeDup, null, 120000);
  await sleep(3000);
  await dk.ev(() => window._setView('dashboard')); await sleep(2500);
  const desk = await dk.ev(() => { const b = [...document.querySelectorAll('b')].find(x => /📅 (My|Company) Schedule/.test(x.textContent)); const box = b && b.parentElement;
    return b ? { title: b.textContent, co: !!(box && box.querySelector('[data-gc-hd-desk="co"]')), text: box.innerText.slice(0, 600) } : null; });
  ok(!!desk && desk.title === '📅 My Schedule' && desk.co && /Estimate — Sample/.test(desk.text) && !/Hang drywall|Tear-off/.test(desk.text), 'the Desk card: 📅 My Schedule (my appointment, not the crews\' days) + 🏢 Company schedule ›', desk);
  const dsc = () => dk.ev(() => { const c = document.getElementById('gc-dsched'); return c ? { title: (c.querySelector('.gc-ds-hd b') || {}).textContent || '', tg: !!c.querySelector('[data-hd-dv="co"]'),
    rows: [...c.querySelectorAll('.gc-ds-row b')].map(b => b.textContent), vis: !!c.offsetParent, text: c.innerText.replace(/\s+/g, ' ').slice(0, 200), ready: !!(window._gcHomeDup && window._gcHomeDup.ready()) } : null; });
  await dk.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Skip — just a meeting$/.test(x.textContent.trim())); if (b) b.click(); }); await sleep(400);   // the no-job prompt for the made-up crew day (another patch), out of the shot
  await H.waitFor(dk, () => { const c = document.getElementById('gc-dsched'); return !!c && /Estimate — Sample/.test(c.innerText); }, null, 15000);
  const ds1 = await dsc();
  const draws = await dk.ev(() => (window.__dsLog || []).slice());
  ok(draws.length > 0 && draws.every(t => /Loading your schedule|^📅 My schedule/.test(t) && !/Pre-bid|Tear-off|Hang drywall/.test(t)),
    'every draw of the 📅 card, from the first: "Loading…" or my own schedule — never the owners\' pre-bids or the company\'s work', draws);
  ok(!!ds1 && ds1.vis && /My schedule/.test(ds1.title) && ds1.tg && ds1.rows.some(t => /Estimate — Sample/.test(t)) && !ds1.rows.some(t => /Hang drywall|Tear-off|Pre-bid/.test(t)),
    'the 🏠 Dashboard 📅 card opens on 📅 My schedule (my appointment; no crews\' days, no other admins\' pre-bids) with 🏢 Company', ds1);
  await SHOT(dk, 'v2_desktop_dashboard.png'); await dk.ev(() => { const c = document.getElementById('gc-dsched'); if (c) c.scrollIntoView({ block: 'center' }); }); await sleep(300); await OSHOT(dk, '5_desktop_dashboard_card.png');
  await dk.ev(() => { const b = document.querySelector('#gc-dsched [data-hd-dv="co"]'); if (b) b.click(); }); await sleep(800);
  // (while the people list is being re-read the card says "Loading…" — it shows nobody's items; read it once it has drawn)
  await H.waitFor(dk, () => { const c = document.getElementById('gc-dsched'); return !!c && !/Loading your schedule/.test(c.innerText); }, null, 8000);
  const ds2 = await dsc();
  ok(!!ds2 && /Company schedule/.test(ds2.title) && ds2.rows.some(t => /Hang drywall/.test(t)) && ds2.rows.some(t => /Tear-off/.test(t)) && !ds2.rows.some(t => /Pre-bid|Estimate/.test(t)),
    'its 🏢 Company: the jobs\' work only (no pre-bids / appointments)', ds2);
  await SHOT(dk, 'v2_desktop_dashboard_company.png');
  await dk.ev(() => { const b = document.querySelector('#gc-dsched [data-hd-dv="me"]'); if (b) b.click(); }); await sleep(500);
  await dk.ev(() => { const b = document.querySelector('[data-gc-hd-desk="co"]'); if (b) b.click(); }); await sleep(2500);
  const sp = await dk.ev(() => ({ rows: [...document.querySelectorAll('tbody tr')].filter(tr => tr.querySelectorAll('td').length >= 6).map(tr => tr.querySelectorAll('td')[3].innerText.trim().split('\n')[0]),
    everyone: !![...document.querySelectorAll('select option')].find(o => o.value === '__all') }));
  ok(sp.rows.length > 0 && sp.rows.some(t => /Hang drywall/.test(t)) && !sp.rows.some(t => /Pre-bid|Estimate/.test(t)), '🏢 Company schedule › opens the Schedule page on the jobs\' work (no pre-bids / appointments)', sp.rows);
  ok(sp.everyone, 'the Schedule page\'s 👁 View As has 👥 Everyone', sp);
  await SHOT(dk, 'v2_desktop_schedule_company.png');
  ok(dk.dialogs.length === 0 && noErr(dk).length === 0, 'desktop: no page errors, no dialogs', [dk.dialogs, noErr(dk)]);
  await dk.close();

  console.log('6. a PM (not admin): Home as before');
  world();
  const pm = await phone(PM, 'PM');
  await home(pm);
  const ph = await pm.ev(() => ({ secs: [...document.querySelectorAll('#_gcJobPick .fh-sec > span')].map(x => x.textContent), card: !!document.querySelector('#_gcJobPick [data-hd-v],#_gcJobPick [data-hd-pick]'),
    today: [...document.querySelectorAll('#_gcJobPick .gc-pmf-today .gc-pmf-it')].map(b => b.getAttribute('data-id')) }));
  ok(/📅 Today/.test(ph.secs[0] || '') && !ph.card, 'the PM\'s Home: "📅 Today" first, no admin card / picker', ph);
  ok(ph.today.includes('S_P1START') && ph.today.includes('S_P1DRY') && !ph.today.includes('S_P2WORK') && !ph.today.some(i => /prebid/.test(i)), 'his 📅 Today: his job\'s items as before', ph.today);
  ok(pm.dialogs.length === 0 && noErr(pm).length === 0, 'no page errors, no dialogs', [pm.dialogs, noErr(pm)]);
  await pm.close();

  console.log('7. a superintendent: Home leads with his job\'s work; he can add / move on his job only');
  world();
  const su = await phone(SU, 'SUPER');
  await home(su);
  await H.waitFor(su, () => !!document.querySelector('#_gcJobPick .gc-hd-crew'), null, 15000);
  const sh = await su.ev(() => { const box = document.querySelector('#_gcJobPick .gc-hd-crew'), wrap = document.querySelector('#_gcJobPick .fh-wrap'); return { today: [...document.querySelectorAll('#_gcJobPick .gc-hd-cr')].map(b => b.getAttribute('data-hd-sid')), add: [...document.querySelectorAll('#_gcJobPick .gc-hd-add [data-hd-add]')].map(b => b.getAttribute('data-hd-add')),
    first: !!box && !!wrap && (() => { const mj = [...wrap.querySelectorAll('.fh-sec')].find(x => /My jobs today/.test(x.textContent)), ms = wrap.querySelector('[data-to-a="mine"]'); const before = el => !el || !!(box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING); return before(mj) && before(ms); })() }; });
  ok(sh.first && sh.today[0] === 'S_P1START' && sh.today[1] === 'S_P1DRY' && !sh.today.includes('S_P2WORK'), 'Home: "🛠 Today on my jobs" leads — start 7:00, drywall 9:00, not the other job', sh);
  ok(sh.add.join() === 'P1', '"＋ Add to schedule · Demo Kitchen Job" on his Home', sh.add);
  await SHOT(su, 'v2_phone_super_home.png'); await OSHOT(su, '4_phone_super_home.png');
  const rights = await su.ev(() => { const S = window._crm.schedule, r = id => S.find(x => x.id === id), P = window._gcPmField;
    return { j1: window._gcJobInfo.canEdit('P1'), j2: window._gcJobInfo.canEdit('P2'), r1: !!P.canEditRec(r('S_P1DRY')), r2: !!P.canEditRec(r('S_P2WORK')) }; });
  ok(!rights.j1 && rights.r1, 'he may change his job\'s schedule rows (not the job info — that stays the office / PM)', rights);
  ok(!rights.j2 && !rights.r2, 'not a job he is not assigned to', rights);
  // move the drywall day to tomorrow through the job's 📅 Schedule page
  await su.ev(() => { document.querySelector('#_gcJobPick .gc-hd-add [data-hd-add="P1"]').click(); }); await sleep(1200);
  const add1 = await su.ev(() => !!document.querySelector('[data-ji-a="add"]'));
  ok(add1, 'his job\'s 📅 Schedule opens with ＋ Add to schedule');
  await su.ev(() => { const b = document.querySelector('[data-ji-sid="S_P1DRY"]'); if (b) b.click(); }); await sleep(800);
  const form = await su.ev(t1 => { const f = document.querySelector('.gcji-sf'); if (!f) return false; const d = f.querySelector('[data-f="date"]'); d.value = t1; f.querySelector('[data-ji-a="ssave"]').click(); return true; }, T1);
  ok(form, 'tapping the drywall day opens ✏️ Edit / move');
  await H.waitFor(su, t1 => ((window._crm.schedule || []).find(x => x.id === 'S_P1DRY') || {}).date === t1, T1, 15000); await sleep(2500);
  // (the offline harness never receives the schedule upload — an admin's save does not reach it either — so the screen's list and
  //  this phone's disk are checked)
  const moved = await su.ev(async () => ({ crm: ((window._crm.schedule || []).find(x => x.id === 'S_P1DRY') || {}).date, disk: (((await window.idbGet('schedule')) || []).find(x => x && x.id === 'S_P1DRY') || {}).date }));
  ok(moved.crm === T1 && moved.disk === T1, 'moved: the drywall day is tomorrow (the screen\'s list and this phone\'s disk)', moved);
  await su.ev(() => { const b = document.querySelector('[data-ji-a="add"]'); if (b) b.click(); }); await sleep(800);
  await su.ev(() => { const f = document.querySelector('.gcji-sf'); if (!f) return; f.querySelector('[data-f="title"]').value = 'Weather day — no work'; const seg = f.querySelector('[data-seg="who"] button[data-v="crew"]'); seg.click(); f.querySelector('[data-f="crew"]').value = 'Demo Super'; f.querySelector('[data-ji-a="ssave"]').click(); });
  await sleep(3500);
  const added = await su.ev(async () => ({ crm: (window._crm.schedule || []).some(x => x && x.pid === 'P1' && /Weather day/.test(x.title || '')), disk: ((await window.idbGet('schedule')) || []).some(x => x && x.pid === 'P1' && /Weather day/.test(x.title || '')) }));
  ok(added.crm && added.disk, 'added: "Weather day" on his job (the screen\'s list and this phone\'s disk)', added);
  // 🗄 Archive asks in the page (no browser confirm); ✕ leaves the row alone
  await su.ev(() => { const b = document.querySelector('[data-ji-sid="S_P1DRY"]'); if (b) b.click(); }); await sleep(800);
  const ar = await su.ev(() => { const b = document.querySelector('.gcji-sf [data-ji-a="sarch"]'); if (!b) return { btn: false }; b.click();
    const t = document.getElementById('gcji-toast'); return { btn: true, shown: !!t && t.style.display !== 'none', ask: !!(t && t.querySelector('[data-ji-t="go"]')), text: t ? t.innerText.slice(0, 120) : '' }; });
  await su.ev(() => { const x = document.querySelector('#gcji-toast [data-ji-t="x"]'); if (x) x.click(); }); await sleep(600);
  const still = await su.ev(() => (window._crm.schedule || []).some(x => x && x.id === 'S_P1DRY' && !x.deleted));
  ok(ar.btn && ar.shown && ar.ask && /^Archive/.test(ar.text) && still && su.dialogs.length === 0, '🗄 Archive asks in the page (no browser box); ✕ keeps the row', [ar, still, su.dialogs.length]);
  const p2 = await su.ev(() => { document.querySelectorAll('.gcji-page,.gc-ra-sheet,._gcSheetOv').forEach(o => o.remove()); const o = window._gcJobInfo.sched('P2'); if (!o) return { opened: false };
    const b = document.querySelector('[data-ji-sid="S_P2WORK"]'); if (b) b.click(); return { opened: true, add: !!document.querySelector('[data-ji-a="add"]'), form: !!document.querySelector('.gcji-sf') }; });
  await sleep(500);
  ok(!p2.opened || (!p2.add && !p2.form), 'the other job: no ＋ Add, no ✏️ Edit / move', p2);
  ok(su.dialogs.length === 0 && noErr(su).length === 0, 'no page errors, no dialogs', [su.dialogs, noErr(su)]);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
