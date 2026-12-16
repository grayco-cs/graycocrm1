// test_APPTSCHED.mjs <build-dir> [shot-dir] — patch APPTSCHED (owner 12/16): "A PM said he made the initial appointment on the
// CRM. Make sure appointments scheduled for jobs are marked in the CRM schedule too for me to see … if I look at the PM's personal
// schedule I should see it, and if I look at the job's record of scheduling (job page → Schedule tab) it should show '<the PM> marked
// appointment' etc." His screenshot: the job's Schedule tab said "Schedule (0) … No scheduled items" and "Schedule change history (0)".
// Offline harness, made-up people / leads / jobs (example.test accounts):
//   1. the PM on his phone books the FIRST appointment from his lead (GrayCo Field 📅 New appointment, "With: the lead") — the lead
//      already has its job; and a second lead's appointment from the lead window (📤 SENDPM) before its job exists (the job comes later)
//   2. the admin, desk: the job → Schedule tab → "📅 Appointments (1)": the date / time, "First appointment · Estimate", booked by
//      Demo PM, going: Demo PM (read only); "🕘 Schedule change history" says "Demo PM booked the first appointment for <day time>";
//      the "Schedule (N)" counter keeps its meaning (the job's own schedule items); the second job too
//   3. the admin, phone: Home "👤 Me ▾" → Demo PM → his appointments are there; 🏢 Company stays as it was (no appointments)
//   4. no page errors, no dialogs
// Usage: node tools/tests/test_APPTSCHED.mjs <dir with index.html> [shot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const OA = byId('u-wesley'), PA = byId('u-pm');   /* the harness's made-up admin and PM logins */
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = new Date(Date.now() - 3 * 864e5).toISOString(), T = ymd(0), T1 = ymd(1);
const INIT = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
const OPEN = [];
const lead = (id, name, o) => Object.assign({ id, name, client: name, contactName: name, phone: '901-555-01' + id.slice(-2), email: id.toLowerCase() + '@example.test',
  address: id.slice(-1) + '00 Sample St, Bartlett, TN 38133', type: 'Kitchen', leadKind: 'Homeowner', customerType: 'Homeowner', stage: 'Contacted', status: 'new', pm: 'Demo PM', assignedTo: 'Demo PM',
  source: 'Phone', createdAt: ago, updatedAt: ago }, o || {});
const job = (id, name, lid) => ({ id, name, client: name.replace(/ Job$/, ''), address: '100 Sample St, Bartlett, TN 38133', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', leadId: lid, contract: 20000, createdAt: ago, updatedAt: ago });
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Owner Alpha', email: OA, role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Demo PM', email: PA, role: 'Project Manager', payType: 'salary_commission', active: true },
    { id: 'u4', name: 'Demo PM Two', email: 'pm-b@example.test', role: 'Project Manager', active: true }]);
  H.cset('leads', [lead('LDA01', 'Sample Homeowner A'), lead('LDB02', 'Sample Homeowner B')]);
  H.cset('projects', [job('PJA1', 'Sample Homeowner A Job', 'LDA01'), Object.assign(job('PJZ9', 'Other Demo Job', ''), { pm: 'Demo PM Two', startDate: ymd(-3), endDate: ymd(9) })]);
  H.cset('schedule', [{ id: 'S_WORK', pid: 'PJZ9', title: 'Tear-off', date: T, time: '08:00', vendor: 'Sample Roofing', assignee: 'Sample Roofing', scope: 'company', type: 'work', updatedAt: ago }]);
  ['invoices', 'projectDocs', 'punch', 'timesheets', 'customers'].forEach(k => H.cset(k, []));
}
const cloudArr = k => { let v = H.cget(k); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; };
const noErr = c => c.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));

try {
  world();
  console.log('1. the PM books the first appointments from his leads');
  const pm = await H.computer('PM', { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` + INIT }); OPEN.push(pm);
  await H.signIn(pm, PA, 9000);
  ok(!!(await H.waitFor(pm, () => !!(window._gcPmField && window._gcPmField.addAppt && window._gcSendPm && (window._crm && window._crm.leads || []).length >= 2 && (window._crm.projects || []).length >= 2), null, 90000)), 'the PM\'s phone is ready');
  await sleep(3000);
  const r1 = await pm.ev(d => window._gcPmField.addAppt({ with: 'l:LDA01', date: d, time: '10:00', ak: 'Estimate', notes: 'First visit' }), T);
  ok(r1 && r1.ok && r1.rec && r1.rec.leadId === 'LDA01', 'GrayCo Field: 📅 New appointment with his lead (whose job exists) → saved', r1);
  await sleep(8000);   /* a while later (the Field form's save has settled) */
  const r2 = await pm.ev(d => window._gcSendPm.appt('LDB02', { date: d, time: '14:30', kind: 'estimate' }), T1);
  ok(r2 && r2.appt && r2.schedule, 'the lead window: 📅 Set appointment on a lead with no job yet → saved', r2);
  /* the rows as the PM's phone saved them (its schedule list); the offline cloud does not take this phone's background upload, so
     they are carried to the cloud here, as the sync does */
  await sleep(4000);
  const mine = await pm.ev(() => { let L = null; try { window._setSchedule(pr => { L = pr; return pr; }); } catch (e) {} return JSON.parse(JSON.stringify((L || window._crm.schedule || []).filter(x => x && (x.leadId === 'LDA01' || x.leadId === 'LDB02')))); });
  ok(mine.length === 2, 'both appointments are on the PM\'s schedule', mine.map(x => [x.id, x.leadId, x.pid]));
  ok(mine.length === 2 && mine.every(x => !x.pid), 'the case: the appointment rows carry the lead, not the job (pid empty)', mine.map(x => [x.leadId, x.pid]));
  { const have = new Set(cloudArr('schedule').map(x => x.id)); H.cset('schedule', cloudArr('schedule').concat(mine.filter(x => !have.has(x.id)))); }
  ok(pm.dialogs.length === 0 && noErr(pm).length === 0, 'no page errors, no dialogs (PM)', [pm.dialogs, noErr(pm)]);
  await pm.close(); OPEN.length = 0;
  /* the second lead gets its job later (made-up, as the convert does: the job carries the lead id) */
  H.cset('projects', cloudArr('projects').concat([job('PJB2', 'Sample Homeowner B Job', 'LDB02')]));

  console.log('2. the admin on the desk: the job → Schedule tab');
  const ad = await H.computer('OWNER', { build, init: INIT }); OPEN.push(ad);
  await H.signIn(ad, OA, 9000);
  await H.waitFor(ad, () => (window._crm && window._crm.projects || []).length >= 3 && typeof window._openJobDetail === 'function' && typeof window._setSchedule === 'function' && ['LDA01', 'LDB02'].every(l => (window._crm.schedule || []).some(x => x && x.leadId === l)), null, 120000);
  await sleep(5000);
  async function jobSched(id){
    await ad.ev(() => window._setView('projects')); await sleep(1200);
    await ad.ev(id => { const j = window._crm.projects.find(x => x && x.id === id); window._openJobDetail(j); }, id); await sleep(2000);
    const btn = await ad.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Schedule \(\d+\)$/.test(x.textContent.trim())); if (b) b.click(); return b ? b.textContent.trim() : ''; });
    await sleep(3500);
    return btn;
  }
  const read = () => ad.ev(() => {
    const a = document.getElementById('_gcApptSched'), h = document.getElementById('_gcSchedHist');
    return { appt: a ? a.innerText : '', rows: a ? [...a.querySelectorAll('.gcas-row')].map(r => r.innerText) : [], hist: h ? h.innerText : '', hrows: h ? [...h.querySelectorAll('.gcsh-row')].map(r => r.innerText) : [],
      edit: a ? a.querySelectorAll('input,select,textarea,button:not([data-gcas-open])').length : -1 };
  });
  const b1 = await jobSched('PJA1');
  ok(/^Schedule \(0\)$/.test(b1), 'the tab button keeps its count of the job\'s own schedule items: ' + b1, b1);
  await H.waitFor(ad, () => { const a = document.getElementById('_gcApptSched'), h = document.getElementById('_gcSchedHist'); return !!a && !!h && /booked the first/.test(h.innerText); }, null, 20000);   /* the tab is drawn every 1.5 s */
  let V = await read();
  const dayA = await ad.ev(d => { const x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }, T);
  ok(/📅 Appointments \(1\)/.test(V.appt), 'the job\'s Schedule tab shows "📅 Appointments (1)"', V.appt.slice(0, 300) || await ad.ev(() => { let L = null; try { window._setSchedule(p => { L = p; return p; }); } catch (e) {} return { api: window._gcApptSched && window._gcApptSched.list('PJA1'), live: (L || []).map(x => [x.id, x.pid, x.leadId]), crm: (window._crm.schedule || []).map(x => [x.id, x.pid, x.leadId]), open: window._gcOpenProject && window._gcOpenProject.id, el: !!document.getElementById('_gcSchedHist') }; }));
  ok(V.rows.length === 1 && V.rows[0].indexOf(dayA) >= 0 && /10:00/.test(V.rows[0]) && /First appointment/.test(V.rows[0]) && /Estimate/.test(V.rows[0]), 'the row: ' + dayA + ' · 10:00 · First appointment · Estimate', V.rows);
  ok(V.rows.length === 1 && /booked by Demo PM/i.test(V.rows[0]) && /going: Demo PM/i.test(V.rows[0]), 'who booked it and who is going', V.rows);
  ok(V.edit === 0, 'read only (no inputs / edit buttons)', V.edit);
  ok(/Schedule change history \(1\)/.test(V.hist) && V.hrows.some(t => /Demo PM booked the first appointment for/.test(t) && t.indexOf(dayA) >= 0), 'the history: "Demo PM booked the first appointment for ' + dayA + ' …"', V.hist.slice(0, 400));
  await ad.ev(() => { const a = document.getElementById('_gcApptSched'); if (a) a.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await SHOT(ad, '1_desktop_job_schedule_tab.png');
  await ad.ev(() => { const a = document.getElementById('_gcSchedHist'); if (a) a.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await SHOT(ad, '2_desktop_job_schedule_history.png');
  const b2 = await jobSched('PJB2');
  await H.waitFor(ad, () => { const a = document.getElementById('_gcApptSched'), h = document.getElementById('_gcSchedHist'); return !!a && !!h && /Sample Homeowner B/.test(a.innerText) && /booked the first/.test(h.innerText); }, null, 20000);
  V = await read();
  const dayB = await ad.ev(d => { const x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }, T1);
  ok(/^Schedule \(0\)$/.test(b2) && V.rows.length === 1 && V.rows[0].indexOf(dayB) >= 0 && /2:30|14:30/.test(V.rows[0]) && /First appointment/.test(V.rows[0]), 'the job made after the appointment: its appointment (' + dayB + ' 2:30 PM) shows too', [b2, V.rows]);
  ok(V.hrows.some(t => /Demo PM booked the first appointment for/.test(t) && t.indexOf(dayB) >= 0), '…and its history line', V.hrows);
  const b3 = await jobSched('PJZ9'); V = await read();
  ok(/^Schedule \(\d+\)$/.test(b3) && !/Sample Homeowner/.test(V.appt) && V.rows.length === 0, 'a job with no appointments: no appointment rows (and its own schedule count unchanged)', [b3, V.appt]);
  ok(ad.dialogs.length === 0 && noErr(ad).length === 0, 'no page errors, no dialogs (admin desk)', [ad.dialogs, noErr(ad)]);
  await ad.ev(() => window._setView('projects')); await sleep(500);
  /* the phone width: the same job tab */
  await ad.page().setViewportSize({ width: 390, height: 844 }); await jobSched('PJA1');
  await ad.ev(() => { const a = document.getElementById('_gcApptSched'); if (a) a.scrollIntoView({ block: 'center' }); }); await sleep(400);
  await SHOT(ad, '3_phone_width_job_schedule_tab.png');
  await ad.close(); OPEN.length = 0;

  console.log('3. the admin on his phone: Home → "👤 Me ▾" → Demo PM; 🏢 Company unchanged');
  const ph = await H.computer('OWNERPHONE', { build, mobile: true, viewport: { width: 390, height: 664 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` + INIT }); OPEN.push(ph);
  await H.signIn(ph, OA, 9000);
  await H.waitFor(ph, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf') && ['LDA01', 'LDB02'].every(l => (window._crm && window._crm.schedule || []).some(x => x && x.leadId === l)) && !!window._gcHomeDup, null, 90000); await sleep(2500);
  await ph.ev(() => { document.querySelectorAll('.gc-ra-sheet,._gcSheetOv,#_gcJobDash,.gcji-page').forEach(o => o.remove()); window._gcJobPicker(); }); await sleep(1000);
  const card = () => ph.ev(() => { const b0 = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (!b0) return null; const more = b0.querySelector('[data-pmf-a="twall"]'); if (more) more.click();
    const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]');
    return { view: b.getAttribute('data-hd-view'), title: b.querySelector('.fh-sec > span').textContent, rows: [...b.querySelectorAll('.gc-pmf-today .gc-pmf-it')].map(r => ({ id: r.getAttribute('data-id'), t: r.innerText })) }; });
  const pick = v => ph.ev(v => { const s = document.querySelector('#_gcJobPick select[data-hd-pick]'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value === v; }, v);
  ok(await pick('p:Demo PM'), 'the "👤 Me ▾" select has Demo PM'); await sleep(500);
  let K = await card();
  const appts = (K && K.rows || []).filter(r => /Sample Homeowner [AB]/.test(r.t));
  ok(K && K.view === 'p:Demo PM' && appts.length === 2, 'Demo PM\'s schedule shows his 2 appointments (today, tomorrow)', K);
  ok(K && /Demo PM’s schedule/.test(K.title), 'titled "Demo PM’s schedule"', K && K.title);
  await ph.ev(() => { const b = document.querySelector('#_gcJobPick .gc-pmf-tw[data-tw="mine"]'); if (b) b.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await SHOT(ph, '4_phone_admin_home_pm_schedule.png');
  await ph.ev(() => { const b = document.querySelector('#_gcJobPick [data-hd-v="co"]'); if (b) b.click(); }); await sleep(500);
  K = await card();
  ok(K && K.view === 'co' && !K.rows.some(r => /Sample Homeowner [AB]/.test(r.t)) && K.rows.some(r => r.id === 'S_WORK'), '🏢 Company: the work as before, no appointments', K);
  await pick('me'); await sleep(500); K = await card();
  ok(K && !K.rows.some(r => /Sample Homeowner [AB]/.test(r.t)), '👤 Me (the admin): not the PM\'s appointments', K && K.rows);
  ok(ph.dialogs.length === 0 && noErr(ph).length === 0, 'no page errors, no dialogs (admin phone)', [ph.dialogs, noErr(ph)]);
} catch (e) { fail++; console.log('  ✗ FAIL exception ' + (e && e.stack || e)); }
finally { for (const c of OPEN) { try { await c.close(); } catch (e) {} } try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log(`\nAPPTSCHED ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
