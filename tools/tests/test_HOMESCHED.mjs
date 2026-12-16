// test_HOMESCHED.mjs <build-dir> [shot-dir] — patch HOMESCHED (owner 12/14). Offline harness, made-up people / jobs / schedule only
// (generic example.test accounts), iPhone size (390x664, touch, iPhone user agent):
//   · the admin's Home 🏢 Company: every actual WORK item of the day, whoever made it (another PM's crew day, a several-day sub entry
//     that started earlier — "day 3 of 5"), labelled by person + PM; never anyone's appointment / meeting / pre-bid / personal item
//     (another PM's, another admin's, nor his own — his stay in 👤 Mine); 🏗 Jobs going on today ("<PM> · day N of M");
//   · 👤 Mine: his own item + 📌 Dates to watch (▶ Starts, 🏁 Ends, ⚠ past end date, ⏰ Bid due, 🔍 Inspection);
//   · the "👤 Me" select: the active admins, PMs, APMs and estimators (not the super, not the office); a pick shows that person's
//     schedule — their work + their appointments (patch APPTSCHED, owner 12/16: "if I look at the PM's personal schedule I should see
//     it") + their dates, remembered on this device (after a reload); 👤 Mine returns to the pick;
//   · a PM's own Home: "📅 Today" as before (no card, no select); no page errors, no dialogs.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const OA = 'owner-a@example.test', PA = 'pm-a@example.test';
H.ACCOUNTS[OA] = { id: 'u-owna', name: 'Owner Alpha', role: 'admin' };
H.ACCOUNTS[PA] = { id: 'u-pma', name: 'Demo PM One', role: 'staff' };
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = new Date(Date.now() - 864e5).toISOString(), T = ymd(0), T1 = ymd(1);
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OA, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Admin Two', email: 'admin-2@example.test', role: 'Admin', active: true },
    { id: 'u3', name: 'Demo PM One', email: PA, role: 'Project Manager', payType: 'salary_commission', active: true },
    { id: 'u4', name: 'Demo PM Two', email: 'pm-b@example.test', role: 'Project Manager', active: true },
    { id: 'u5', name: 'Demo APM Three', email: 'apm-c@example.test', role: 'APM', active: true },
    { id: 'u6', name: 'Demo Estimator Four', email: 'est-d@example.test', role: 'Estimator', active: true },
    { id: 'u7', name: 'Demo Super Five', email: 'super-e@example.test', role: 'Superintendent', payType: 'hourly', active: true },
    { id: 'u8', name: 'Demo Office Six', email: 'office-f@example.test', role: 'Office Manager', active: true },
    { id: 'u9', name: 'Gone PM Seven', email: 'pm-g@example.test', role: 'Project Manager', active: false }]);
  const job = (id, name, pm, sd, ed, o) => Object.assign({ id, name, client: 'Sample Homeowner ' + id, address: id + ' Demo St', type: 'Residential Reno', pm, status: 'Active', contractSigned: true, contract: 20000, startDate: sd, endDate: ed, updatedAt: ago }, o || {});
  H.cset('projects', [
    job('P1', 'Demo Kitchen Job', 'Demo PM One', ymd(-5), ymd(10), { apm: 'Demo APM Three' }),
    job('P2', 'Demo Roof Job', 'Demo PM Two', ymd(-2), ymd(3)),
    job('P3', 'Demo Bath Job', 'Owner Alpha', ymd(4), ymd(20)),
    job('P4', 'Demo Deck Job', 'Owner Alpha', ymd(-30), ymd(-3)),
    job('P5', 'Demo Basement Job', 'Demo PM One', ymd(-1), ymd(30)),
    job('P6', 'Demo Done Job', 'Demo PM Two', ymd(-20), ymd(5), { status: 'Complete' })]);
  H.cset('leads', [
    { id: 'L1', name: 'Demo Clinic Bid', stage: 'New Lead', leadKind: 'Commercial', priority: 10, pm: 'Owner Alpha', bidDue: ymd(5) + 'T14:00', createdAt: ago, updatedAt: ago }]);
  const it = (id, o) => Object.assign({ id, scope: 'company', type: 'work', updatedAt: ago }, o);
  H.cset('schedule', [
    it('S_OWN', { title: 'Meeting — bank', date: T, time: '11:00', type: 'meeting', assignee: 'Owner Alpha', by: 'Owner Alpha' }),
    it('S_PM1', { title: 'Estimate — Sample Homeowner Q', date: T, time: '09:00', type: 'appointment', assignee: 'Demo PM One', by: 'Demo PM One', address: '9 Demo Ct' }),
    it('S_P2SUB', { pid: 'P2', title: 'Tear-off', date: T, time: '08:00', vendor: 'Sample Roofing', assignee: 'Sample Roofing' }),
    it('S_EST4', { title: 'Estimate — Sample Homeowner R', date: T, time: '13:00', type: 'appointment', assignee: 'Demo Estimator Four', by: 'Demo Estimator Four' }),
    it('S_P1CREW', { pid: 'P1', title: 'Hang drywall', date: T1, time: '07:30', vendor: 'Sample Drywall', assignee: 'Sample Drywall' }),
    it('S_PERS2', { title: 'Dentist', date: T, time: '15:00', scope: 'personal', personal: true, assignee: 'Demo PM Two', by: 'Demo PM Two' }),
    it('S_P2SPAN', { pid: 'P2', title: 'Shingle install', date: ymd(-2), endDateSch: ymd(2), time: '07:00', vendor: 'Sample Roofing Two', assignee: 'Sample Roofing Two', by: 'Demo PM Two' }),
    it('S_P5WORK', { pid: 'P5', title: 'Framing', date: T, time: '10:00', crew: 'Demo Crew A', assignee: 'Demo Crew A', by: 'Demo PM One' }),
    it('S_ADM2', { title: 'Walkthrough — Sample Homeowner S', date: T, time: '14:00', type: 'appointment', apptKind: 'Walkthrough', assignee: 'Admin Two', by: 'Admin Two' }),
    it('S_PB2', { title: 'Pre-bid site walk — Demo School', leadId: 'L9', date: T1, time: '09:00', type: 'meeting', assignee: 'Admin Two', by: 'Admin Two' }),
    it('S_P3INS', { pid: 'P3', title: 'Rough plumbing inspection', date: ymd(6), time: '10:00', type: 'inspection' })]);
  ['invoices', 'projectDocs', 'punch', 'timesheets'].forEach(k => H.cset(k, []));
}
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const OPEN = [];
const ready = () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && (window._crm && window._crm.schedule || []).length >= 11 && (window._crm.users || []).length >= 9 && !!window._gcHomeDup;
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` + INIT }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, ready, null, 90000);
  await sleep(2500);
  return c;
}
const home = async c => { await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,._gcSheetOv,#_gcJobDash,.gcji-page').forEach(o => o.remove()); window._gcJobPicker(); }); await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf'), null, 10000); await sleep(800); };
const card = c => c.ev(() => {
  const b0 = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (!b0) return null;
  const more = b0.querySelector('[data-pmf-a="twall"]'); if (more) more.click();
  const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]');
  const row = r => ({ id: r.getAttribute('data-id'), pid: r.getAttribute('data-pid') || '', t: (r.querySelector('.tx b') || {}).textContent || '', sub: (r.querySelector('.tx small') || {}).textContent || '', tm: (r.querySelector('.tm') || {}).textContent || '' });
  const sel = b.querySelector('select[data-hd-pick]');
  return { view: b.getAttribute('data-hd-view'), title: b.querySelector('.fh-sec > span').textContent,
    toggles: [...b.querySelectorAll('[data-hd-v]')].map(x => x.getAttribute('data-hd-v') + (x.classList.contains('on') ? '*' : '')),
    pick: sel ? [...sel.options].map(o => o.value) : [], picked: sel ? sel.value : '',
    rows: [...b.querySelectorAll('.gc-pmf-today .gc-pmf-it')].map(row),
    jobs: [...b.querySelectorAll('[data-hs-list="j"] .gc-pmf-it')].map(row), jobsHead: ((b.querySelector('[data-hs-sec="jobs"] .gc-hs-dh') || {}).textContent || ''),
    watch: [...b.querySelectorAll('[data-hs-list="w"] .gc-pmf-it')].map(row), watchHead: ((b.querySelector('[data-hs-sec="watch"] .gc-hs-dh') || {}).textContent || '') };
});
const ids = L => (L || []).map(r => r.id);
const tapV = (c, v) => c.ev(v => { const b = document.querySelector('#_gcJobPick [data-hd-v="' + v + '"]'); if (b) b.click(); return !!b; }, v);
const pick = (c, v) => c.ev(v => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value === v; }, v);
const toCard = c => c.ev(() => { const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (b) b.scrollIntoView({ block: 'start' }); });
const noErr = c => c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));

try {
  world();
  console.log('1. the admin on his iPhone: 👤 Mine = his items + the dates to watch');
  const ad = await phone(OA, 'OWNER');
  await home(ad);
  let K = await card(ad);
  ok(!!K && K.view === 'me' && /👤 My schedule/.test(K.title) && K.toggles.join() === 'mine*,co' && K.picked === 'me', 'opens on 👤 Mine for "👤 Me"', K && [K.view, K.title, K.toggles, K.picked]);
  ok(!!K && ids(K.rows).includes('S_OWN') && !['S_PM1', 'S_EST4', 'S_ADM2', 'S_P2SPAN'].some(i => ids(K.rows).includes(i)), 'Mine: his own meeting (my appointment shows in Mine), not the PMs\' / estimator\'s / other admin\'s', K && K.rows);
  const W = K ? K.watch.map(r => r.t + ' | ' + r.tm) : [];
  ok(K.watch.some(r => /▶ Starts/.test(r.t) && /Demo Bath Job/.test(r.t)), '📌 ▶ Starts — Demo Bath Job (his job, in 4 days)', W);
  ok(K.watch.some(r => /⚠ past end date/.test(r.t) && /Demo Deck Job/.test(r.t) && /3 days ago/.test(r.sub)), '📌 ⚠ past end date — Demo Deck Job (open, ended 3 days ago)', K.watch);
  ok(K.watch.some(r => /⏰ Bid due/.test(r.t) && /Demo Clinic Bid/.test(r.t)), '📌 ⏰ Bid due — his lead\'s bid date', W);
  ok(K.watch.filter(r => /Bid due/.test(r.t)).length === 1, '📌 the bid due date once (not again from the owners\' pre-bid list)', W);
  ok(K.watch.some(r => /🔍 Inspection/.test(r.t) && /Rough plumbing/.test(r.t)), '📌 🔍 Inspection on his job', W);
  ok(!K.watch.some(r => /Kitchen|Roof|Basement|Done/.test(r.t)), '📌 none of the other PMs\' jobs, nothing from a completed job', W);
  ok(/⚠/.test((K.watch[0] || {}).t || ''), '📌 the overdue end date first', W);
  await toCard(ad); await sleep(200); await SHOT(ad, '1_phone_admin_mine.png');
  await ad.ev(() => { const s = document.querySelector('[data-hs-sec="watch"]'); if (s) s.scrollIntoView({ block: 'start' }); }); await sleep(200); await SHOT(ad, '2_phone_admin_mine_dates_to_watch.png');

  console.log('2. 🏢 Company: everyone\'s day + the jobs going on today');
  await tapV(ad, 'co'); await sleep(400); K = await card(ad);
  ok(K.view === 'co' && /🏢 Company schedule/.test(K.title) && K.toggles.join() === 'mine,co*', '🏢 Company selected', [K.view, K.title, K.toggles]);
  ok(['S_P2SUB', 'S_P1CREW', 'S_P5WORK'].every(i => ids(K.rows).includes(i)), 'every actual work item today + tomorrow — including the one another PM (Demo PM One) scheduled', ids(K.rows));
  const sub = id => (K.rows.find(r => r.id === id) || {}).sub || '';
  ok(ids(K.rows).includes('S_P2SPAN') && /day 3 of 5/.test(sub('S_P2SPAN')), 'a several-day sub entry that started 2 days ago shows today: "day 3 of 5"', K.rows.map(r => r.id + ': ' + r.sub));
  ok(!['S_PM1', 'S_EST4', 'S_ADM2', 'S_PB2'].some(i => ids(K.rows).includes(i)), 'no other PM\'s / estimator\'s / admin\'s appointment, walkthrough or pre-bid', ids(K.rows));
  ok(!ids(K.rows).includes('S_OWN'), 'not even his own meeting (that stays in 👤 Mine)', ids(K.rows));
  ok(!ids(K.rows).includes('S_PERS2'), 'never someone\'s personal item', ids(K.rows));
  ok(/Demo Crew A/.test(sub('S_P5WORK')) && /PM Demo PM One/.test(sub('S_P5WORK')) && /Sample Roofing/.test(sub('S_P2SUB')) && /PM Demo PM Two/.test(sub('S_P2SUB')), 'each row labelled with the person (+ the job\'s PM)', K.rows.map(r => r.id + ': ' + r.sub));
  const J = K.jobs.map(r => r.t + ' | ' + r.sub);
  ok(/Jobs going on today \(3\)/.test(K.jobsHead) && ['P1', 'P2', 'P5'].every(p => K.jobs.some(r => r.pid === p)) && !K.jobs.some(r => /P3|P4|P6/.test(r.pid)), '🏗 Jobs going on today: the 3 open jobs whose dates cover today (not one starting later, past its end, or complete)', [K.jobsHead, J]);
  ok(K.jobs.some(r => /Demo Kitchen Job/.test(r.t) && /Demo PM One · day 6 of 16/.test(r.sub)) && K.jobs.some(r => /Demo Basement Job/.test(r.t) && /day 2 of 32/.test(r.sub)), '"<job> · <PM> · day N of M" (the basement job has no schedule entry)', J);
  ok(K.pick[0] === 'co' && K.picked === 'co', 'the select reads 👥 Everyone on Company', [K.pick, K.picked]);
  await toCard(ad); await sleep(200); await SHOT(ad, '3_phone_admin_company.png');
  await ad.ev(() => { const s = document.querySelector('[data-hs-sec="jobs"]'); if (s) s.scrollIntoView({ block: 'start' }); }); await sleep(200); await SHOT(ad, '4_phone_admin_company_jobs_today.png');

  console.log('3. the "👤 Me" select: admins, PMs, APMs, estimators — a pick = that person\'s Mine view, remembered');
  const P = K.pick.filter(v => /^p:/.test(v));
  ok(['p:Admin Two', 'p:Demo PM One', 'p:Demo PM Two', 'p:Demo APM Three', 'p:Demo Estimator Four'].every(v => P.includes(v)) && P.length === 5, 'lists the other active admin, the PMs, the APM and the estimator', P);
  ok(!P.some(v => /Super Five|Office Six|Gone PM|Owner Alpha/.test(v)), 'not the super, the office, an inactive person or himself', P);
  ok(P.indexOf('p:Admin Two') < P.indexOf('p:Demo PM One') && P.indexOf('p:Demo PM Two') < P.indexOf('p:Demo APM Three') && P.indexOf('p:Demo APM Three') < P.indexOf('p:Demo Estimator Four'), 'in role order: admins, PMs, APMs, estimators', P);
  await toCard(ad);
  await ad.ev(() => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (!s) return; s.size = Math.min(8, s.options.length); s.style.maxWidth = 'none'; s.style.width = '100%'; s.style.borderRadius = '12px'; });
  await sleep(300); await SHOT(ad, '5_phone_person_select_open.png');
  await ad.ev(() => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (s) { s.size = 0; s.removeAttribute('style'); } });
  await pick(ad, 'p:Demo PM One'); await sleep(400); K = await card(ad);
  ok(K.view === 'p:Demo PM One' && /Demo PM One’s schedule/.test(K.title) && K.toggles.join() === 'mine*,co' && K.picked === 'p:Demo PM One', 'picked Demo PM One: his 👤 Mine view', [K.view, K.title, K.toggles, K.picked]);
  ok(['S_P1CREW', 'S_P5WORK', 'S_PM1'].every(i => ids(K.rows).includes(i)) && !['S_OWN', 'S_EST4', 'S_P2SUB', 'S_P2SPAN'].some(i => ids(K.rows).includes(i)), 'his schedule: the crew days on his jobs + his estimate appointment (APPTSCHED) — not the owner\'s, not another PM\'s job', ids(K.rows));
  ok(K.watch.some(r => /🏁 Ends/.test(r.t) && /Demo Kitchen Job/.test(r.t)) && !K.watch.some(r => /Bath|Deck|Clinic/.test(r.t)), 'his 📌 dates: 🏁 Ends — Demo Kitchen Job; none of the owner\'s', K.watch.map(r => r.t));
  const ls = await ad.ev(() => { try { return localStorage.getItem('gc_homesched_pick'); } catch (e) { return 'ERR'; } });
  ok(ls === 'p:Demo PM One', 'the pick is kept on this device', ls);
  await toCard(ad); await sleep(200); await SHOT(ad, '6_phone_picked_pm.png');
  await tapV(ad, 'co'); await sleep(300); await tapV(ad, 'mine'); await sleep(300); K = await card(ad);
  ok(K.view === 'p:Demo PM One', '👤 Mine after 🏢 Company goes back to the person picked', K.view);
  await pick(ad, 'p:Demo Estimator Four'); await sleep(400); K = await card(ad);
  ok(ids(K.rows).includes('S_EST4') && !ids(K.rows).includes('S_PM1'), 'picked the estimator: his own appointment (APPTSCHED), not the PM\'s', ids(K.rows));
  await pick(ad, 'p:Demo PM One'); await sleep(300);
  await ad.page().reload(); await H.waitFor(ad, ready, null, 90000); await sleep(2500); await home(ad);
  K = await card(ad);
  ok(!!K && K.view === 'p:Demo PM One' && K.picked === 'p:Demo PM One', 'after a reload: still Demo PM One (remembered on this device)', K && [K.view, K.picked]);
  await pick(ad, 'me'); await sleep(400); K = await card(ad);
  ok(K.view === 'me' && ids(K.rows).includes('S_OWN'), 'back to "👤 Me": his own schedule', [K.view, ids(K.rows)]);
  // a 🏗 job row opens the job
  await tapV(ad, 'co'); await sleep(300);
  const opened = await ad.ev(() => { const b = document.querySelector('#_gcJobPick [data-hs-list="j"] [data-pid="P5"]'); if (!b) return 'none'; b.click(); return 'ok'; }); await sleep(1500);
  const onJob = await ad.ev(() => { const t = document.body.innerText; return /Demo Basement Job/.test(t) && !document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); });
  ok(opened === 'ok' && onJob, 'tapping 🏗 Demo Basement Job opens the job', [opened, onJob]);
  ok(ad.dialogs.length === 0 && noErr(ad).length === 0, 'no page errors, no dialogs (admin)', [ad.dialogs, noErr(ad)]);
  await ad.close();

  console.log('4. a PM\'s own Home: as before');
  world();
  const pm = await phone(PA, 'PM');
  await home(pm);
  const ph = await pm.ev(() => ({ secs: [...document.querySelectorAll('#_gcJobPick .fh-sec > span')].map(x => x.textContent), card: !!document.querySelector('#_gcJobPick [data-hd-v],#_gcJobPick [data-hd-pick],#_gcJobPick [data-hs-sec]'),
    today: [...document.querySelectorAll('#_gcJobPick .gc-pmf-today .gc-pmf-it')].map(b => b.getAttribute('data-id')) }));
  ok(/📅 Today/.test(ph.secs[0] || '') && !ph.card, 'the PM\'s Home: "📅 Today" first, no admin card / select', ph);
  ok(ph.today.includes('S_PM1') && ph.today.includes('S_P5WORK') && !ph.today.includes('S_P2SUB') && !ph.today.includes('S_EST4') && !ph.today.includes('S_OWN'), 'his 📅 Today: his own items and his jobs\' work, as before', ph.today);
  await SHOT(pm, '7_phone_pm_home.png');
  ok(pm.dialogs.length === 0 && noErr(pm).length === 0, 'no page errors, no dialogs (PM)', [pm.dialogs, noErr(pm)]);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
