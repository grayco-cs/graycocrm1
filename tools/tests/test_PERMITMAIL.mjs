// test_PERMITMAIL.mjs [build-dir] [shot-dir] — patch PERMITMAIL, the CRM side (owner: "permit and inspection e-mails from the
// county/city permit office should post themselves to the correct job's permits section").
// Offline, made-up data only: the CRM (index.html) in Chromium on the harness (harness_N: the in-memory cloud, stubbed functions).
// The notices are made by the REAL server code (_lib/permitmail.js fromEmail) against the harness cloud; the office's "Post to job…"
// goes through portal-extra's permit-assign, answered by the REAL _lib/permitmail.js assign() on the same cloud.
//   A. the job's PM (by assignment) opens the job: the failed notice is applied ONCE — the permit # saved on the job's 🏛 Permits (not on
//      the customer portal), the job's activity log has the line; 🏛 Permits shows "📬 From the permit office": permit #, type,
//      inspection, date, Failed, comments, "📧 Open the original e-mail" + the e-mail's text. The PM's To-Do has "Re-inspection needed …".
//   B. a PASSED notice ticks the job's scheduled 📋 Inspection of that kind (no new permit row — the # was already on the job).
//   C. the office: the To-Do "🏛 Permit notices to put on a job (2)" → "Post to job…" → the picker: pick the job → it goes on that
//      job (the failed one makes the To-Do — no PM on the job → the office's); "Not ours" sets the other aside; the picker empties.
//   D. a crew member gets neither the notices' To-Do nor the picker (by role); no pop-ups, no e-mail / text calls, no page errors.
import fs from 'fs'; import path from 'path';
import { createRequire } from 'module';
import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const PM = require(path.join(BUILD, 'netlify/functions/_lib/permitmail.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return v; };
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const mdy = n => { const d = new Date(); d.setDate(d.getDate() + n); return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); };
const PM_E = 'pm' + '@grayco-cs.com', OFFICE_E = 'office' + '@grayco-cs.com', CREW_E = 'crew' + '@grayco-cs.com';
H.ACCOUNTS[CREW_E] = { id: 'u-crew', name: 'Demo Crew', role: 'staff' };
const SEND_FN = /mail|sms|text|twilio|resend|comms|msg-route|job-notify|notify|send|welcome|cust-care/i;
const READ_ACT = /(^|-)(list|get|status|state|read|load|count|needs-list)$/i;   /* a POST that only reads (e.g. cust-care needs-list) is not a send */

/* ═════ the made-up company ═════ */
const now = () => new Date().toISOString();
const USERS = [{ id: 'u2', name: 'Demo PM', email: PM_E, role: 'Project Manager', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE_E, role: 'Office', active: true },
  { id: 'u7', name: 'Demo Crew', email: CREW_E, role: 'Crew', active: true }];
const J1 = { id: 'PPMN1', name: 'Demo Addition', client: 'Ria Demo', address: '10513 Ashlyn Valley Cv, Arlington, TN 38002', pm: 'Demo PM', status: 'Active', type: 'Residential Reno', autoPO: 'T611', createdAt: now(), updatedAt: now() };
const J2 = { id: 'PPMN2', name: 'Quail Hollow Remodel', client: 'Ian Demo', address: '4521 Quail Hollow Dr, Memphis, TN 38117', pm: 'Demo PM', status: 'Active', type: 'Residential Reno', autoPO: 'T612',
  permits: [{ id: 'PX1', kind: 'electrical', type: 'Electrical permit', number: 'BLD2026-04417', office: 'MSCCE', portal: true }], createdAt: now(), updatedAt: now() };
const J3 = { id: 'PPMN3', name: 'Demo Deck', client: 'Lou Demo', address: '6100 Demo Pkwy, Bartlett, TN 38134', pm: '', status: 'Active', type: 'Residential Reno', autoPO: 'T613', createdAt: now(), updatedAt: now() };
H.resetCloud();
H.cset('users', USERS); H.cset('projects', [J1, J2, J3]); H.cset('schedule', []); H.cset('punch', []); H.cset('gc_office_tasks', '[]');
H.cset('gc_job_inspections', { [J2.id]: [{ id: 'INSX1', v2: 1, type: 'electrical', label: 'Electrical inspection', date: day(-1), status: 'scheduled', history: [], createdAt: now() }] });
const cloudJson = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
const cloudJob = id => (cloudJson('projects') || []).find(p => p.id === id) || {};

/* the server's storage, on the harness cloud (lists kept as JSON text, as the CRM keeps gc_office_tasks) */
const DEPS = {
  crmData: async () => ({ projects: cloudJson('projects') || [], users: cloudJson('users') || [], gc_deleted_projects: [] }),
  kvListRead: async k => ({ list: [].concat(cloudJson(k) || []), at: '' }),
  kvListUpdate: async (k, mutate) => { const cur = [].concat(cloudJson(k) || []); const m = mutate(JSON.parse(JSON.stringify(cur))); if (!m || !m.list) return { ok: true, unchanged: true, list: cur }; H.cset(k, JSON.stringify(m.list)); return { ok: true, list: m.list }; }
};
const mailOf = (from, subject, text, mid) => ({ from: { email: (/<([^>]+)>/.exec(from) || [])[1] || from, name: (/^([^<]+)</.exec(from) || [])[1] || '' }, subject, text, messageId: mid, date: now() });
const r1 = await PM.fromEmail(mailOf('Auto_Sender <auto_sender@permits.example.test>', 'Important Notice: Inspection Status Update for Your Residential Addition Permit RES-ADD-26-000482',
  'Dear GrayCo Construction Services, LLC - Nicholas Thomas, We are informing you on an inspection status change on your Residential Addition Permit numbered RES-ADD-26-000482 for 10513 ASHLYN VALLEY Arlington 38002.\n\nInspection Result Information: Date: ' + mdy(0) + ' Type: 006 Building - Framing Result: Failed Comments: will need eng letter on footings. needs elec permit. pool will need to be finalled upon completion.', '<ex1@permits.example.test>'), DEPS);
const r2 = await PM.fromEmail(mailOf('DPD <noreply@accela.example.test>', 'Inspection Result - Record BLD2026-04417',
  'Record Number: BLD2026-04417\nRecord Type: Residential Remodel\nAddress: 4521 Quail Hollow Dr, Memphis, TN 38117\nInspection Type: 310 Electrical Rough-In\nInspection Date: ' + mdy(-1) + '\nResult: Approved\nInspector: J. Demo\nComments: OK to cover.', '<ex2@accela.example.test>'), DEPS);
const r3 = await PM.fromEmail(mailOf('Code Enforcement <inspect@bartlett.example.test>', 'Inspection Results for Permit BRT-2026-0077',
  'City of Bartlett Code Enforcement\nPermit Number: BRT-2026-0077\nPermit Type: Residential Deck\nAddress: 6100 Demo Parkway Bartlett 38135\nInspection Type: Footing\nInspection Date: ' + mdy(0) + '\nResult: Disapproved\nComments: Footings too shallow. Re-dig to 24 in.', '<ex3@bartlett.example.test>'), DEPS);
const r4 = await PM.fromEmail(mailOf('Codes <codes@germantown.example.test>', 'Permit Expiration Warning - Permit No. GTN-26-1188',
  'City of Germantown. Permit No. GTN-26-1188 at 77 Demo Oaks Ln, Germantown, TN 38138 will expire on 01/15/2027 unless an inspection is requested.', '<ex4@germantown.example.test>'), DEPS);
ok('0 the server made the notices: the Owner\'s (address → Demo Addition, To-Do for Demo PM), the Accela pass (permit # → Quail Hollow), two unmatched (the Bartlett ZIP differs; no job)',
  r1.pid === J1.id && r1.matchedBy === 'address' && r1.todo && r1.todo.assignees[0] === PM_E && r2.pid === J2.id && r2.matchedBy === 'permit' && !r3.pid && !r4.pid, [r1, r2, r3, r4]);

/* portal-extra's permit-assign → the REAL assign() on the harness cloud (by role, as the function checks it) */
const ASSIGN = [];
H.onFn('portal-extra', async ({ body, A }) => {
  if (!body || body.action !== 'permit-assign') return { ok: true };
  const who = H.ACCOUNTS[A.email] || {};
  ASSIGN.push({ by: A.email, body });
  const u = USERS.find(x => x.email === A.email) || {};
  if (!/admin|owner|office|project manager/i.test(u.role || who.role || '')) return { status: 403, body: { ok: false, error: 'Permit notices are for admins, the office and PMs.' } };
  const r = await PM.assign(body.id, body.pid, u.name || who.name, body.dismiss === true, DEPS);
  return r.ok ? { ok: true, pid: r.pid, todo: r.todo || null } : { status: r.code || 503, body: { ok: false, error: r.error } };
});

async function toJob(A, pid){
  for (let i = 0; i < 4; i++) { try { return await toJob1(A, pid); } catch (e) { await sleep(3000); } }
  return toJob1(A, pid);
}
async function toJob1(A, pid){
  await H.waitFor(A, () => typeof window._navToJob === 'function' && !!window._gcPermit2 && !!window._gcPermitMail && (window._crm && window._crm.projects || []).length >= 3, null, 30000);
  await A.ev(() => { ['gp2-panel', 'gp2-form', 'pmn-picker', '_gcOfficeToDoOv'].forEach(id => { const o = document.getElementById(id); if (o) o.remove(); }); try { window._setView('projects'); } catch (e) {} }); await sleep(900);
  await A.ev(id => window._navToJob(id), pid);
  return H.waitFor(A, id => { const b = document.querySelector('.gcx10-jobbar[data-pid="' + id + '"] [data-x10="permits"]'); return b && b.offsetParent !== null ? b.textContent.trim() : null; }, pid, 20000);
}
async function openPermits(A, pid){
  await toJob(A, pid);
  await A.page().click('.gcx10-jobbar[data-pid="' + pid + '"] [data-x10="permits"]');
  return H.waitFor(A, () => { const o = document.getElementById('gp2-panel'); return o && o.querySelector('[data-pmn-row]') ? o.innerText : null; }, null, 15000);
}

/* ═════ A + B. the PM ═════ */
const pm = await H.computer('PM', { build: BUILD }); pm.email = PM_E; const pp = pm.page();
const fn0 = () => pm.fn.length;
let f0 = 0;
try {
  await H.signIn(pm, PM_E, 12000); await sleep(3000); f0 = fn0();
  await H.waitFor(pm, () => !!window._gcPermitMail && window._gcPermitMail.state().ok, null, 30000);
  const pan = await openPermits(pm, J1.id);
  ok('A1 🏛 Permits on the job shows "📬 From the permit office (1)"', !!pan && /From the permit office \(1\)/.test(pan), pan);
  const row = await pm.ev(() => { const r = document.querySelector('#gp2-panel [data-pmn-row]'); if (!r) return null; const a = r.querySelector('[data-pmn-mail]'); const d = r.querySelector('details pre');
    return { t: r.innerText, num: (r.querySelector('[data-pmn-num]') || {}).textContent, res: (r.querySelector('[data-pmn-result]') || {}).textContent, insp: (r.querySelector('[data-pmn-insp]') || {}).textContent, com: (r.querySelector('[data-pmn-comments]') || {}).textContent,
      href: a && a.getAttribute('href'), tgt: a && a.getAttribute('target'), pre: d && d.textContent }; });
  ok('A2 … permit # RES-ADD-26-000482 · Residential Addition, "006 Building – Framing", the date, Failed', !!row && row.num === 'RES-ADD-26-000482' && /Residential Addition/.test(row.t) && /006 Building – Framing/.test(row.insp) && row.res === 'Failed', row);
  ok('A2 … the comments, how it matched (the job address)', !!row && /will need eng letter on footings; needs elec permit; pool/.test(row.com) && /matched by the job address/.test(row.t), row);
  ok('A3 … "📧 Open the original e-mail" (Gmail, by its Message-ID, new tab) and the e-mail\'s text', !!row && /^https:\/\/mail\.google\.com\/mail\/u\/0\/#search\/rfc822msgid%3Aex1%40permits\.example\.test$/.test(row.href) && row.tgt === '_blank' && /Dear GrayCo Construction Services/.test(row.pre), row);
  await shot(pp, 'permitmail_a_panel');
  const job = await until(() => { const p = cloudJob(J1.id); return (p.permits || []).some(x => x.number === 'RES-ADD-26-000482') && (p.activity || []).some(x => /^PMN_/.test(x.id)) ? p : null; }, 20000);
  const prow = job && job.permits.find(x => x.number === 'RES-ADD-26-000482'), act = job && job.activity.filter(x => /^PMN_/.test(x.id));
  ok('A4 the permit # is saved on the job\'s 🏛 Permits (building, Residential Addition permit) — NOT on the customer portal until ticked', !!prow && prow.kind === 'building' && prow.type === 'Residential Addition permit' && prow.portal === false && prow.createdBy === 'Permit office e-mail', prow || (job && job.permits));
  ok('A5 the job\'s activity log: "🏛 Permit office: 006 Building – Framing — Failed · permit #RES-ADD-26-000482 · <date> — will need eng letter …" (once)', !!act && act.length === 1 && /^🏛 Permit office: 006 Building – Framing — Failed · permit #RES-ADD-26-000482 · \d{4}-\d{2}-\d{2} — will need eng letter/.test(act[0].text), act);
  const gp = await pm.ev(() => { const o = document.getElementById('gp2-panel'); const r = o && [...o.querySelectorAll('[data-gp2-row]')].find(x => /RES-ADD-26-000482/.test(x.innerText)); return r ? r.innerText : null; });
  ok('A6 … and it is a row in the panel\'s permit list', !!gp && /Building permit|Residential Addition permit/.test(gp), gp);
  await pm.ev(() => window._gcPermitMail.apply()); await sleep(1500);
  ok('A7 applied once: opening it again adds no second permit row or activity line', (cloudJob(J1.id).permits || []).filter(x => x.number === 'RES-ADD-26-000482').length === 1 && (cloudJob(J1.id).activity || []).filter(x => /^PMN_/.test(x.id)).length === 1);
  const td = await H.waitFor(pm, () => { try { window._gcTD2.paint(); } catch (e) {} const l = window._gcTD2 ? window._gcTD2.find(/^Re-inspection needed/) : []; return l.length ? l.map(x => ({ t: x.title, prio: x.prio, pid: x.pid })) : null; }, null, 15000);
  ok('A8 the PM\'s To-Do: "Re-inspection needed: 006 Building – Framing failed — will need eng letter on footings; …", high priority, on the job', !!td && td.length === 1 && /^Re-inspection needed: 006 Building – Framing failed — will need eng letter on footings; needs elec permit/.test(td[0].t) && td[0].prio === 'high' && td[0].pid === J1.id, td);
  const um = await pm.ev(() => window._gcTD2.find(/Permit notices? to put on a job/).length);
  ok('A9 the PM does not get the office\'s "Permit notices to put on a job" To-Do', um === 0, um);
  /* B. the pass */
  const ins = await until(async () => { const r = await pm.ev(pid => (JSON.parse(localStorage.getItem('gc_job_inspections') || '{}')[pid] || []).find(x => x.id === 'INSX1') || null, J2.id); return r && r.status === 'passed' ? r : null; }, 25000);
  ok('B1 a PASSED notice ticks the job\'s scheduled electrical inspection (Passed, the note says it came from the permit office)', !!ins && ins.result === 'Passed' && /permit office/.test(ins.resultNote) && /BLD2026-04417/.test(ins.resultNote), ins);
  const j2 = await until(() => { const p = cloudJob(J2.id); return (p.activity || []).some(x => /^PMN_/.test(x.id)) ? p : null; }, 15000);
  ok('B2 … logged on that job; no second permit row (the # was already on it)', !!j2 && (j2.permits || []).filter(x => x.number === 'BLD2026-04417').length === 1 && j2.activity.some(x => /310 Electrical Rough-In — Passed/.test(x.text)), j2 && [j2.permits, j2.activity]);
  const sends = pm.fn.slice(f0).filter(x => x.method !== 'GET' && !READ_ACT.test(String(x.body && (x.body.action || x.body.op) || '')) && (SEND_FN.test(x.name) || /send|notify|text|mail/i.test(String(x.body && (x.body.action || x.body.op) || ''))));
  ok('D1 the PM\'s CRM asked for no e-mail / text / notice', sends.length === 0, sends.map(x => x.method + ' ' + x.name + ':' + (x.body && (x.body.action || x.body.op))));
  ok('D1 … no pop-ups; no page errors', pm.dialogs.length === 0 && pm.errs.length === 0, [pm.dialogs, pm.errs.slice(0, 5)]);
} catch (e) { ok('A/B crashed: ' + (e && e.stack || e), false); }
try { await pm.close(); } catch (e) {}

/* ═════ C. the office ═════ */
const of = await H.computer('OFFICE', { build: BUILD }); of.email = OFFICE_E; const op = of.page();
try {
  await H.signIn(of, OFFICE_E, 12000); await sleep(3000); f0 = of.fn.length;
  await H.waitFor(of, () => !!window._gcPermitMail && window._gcPermitMail.state().ok && !!window._gcTD2, null, 30000);
  const it = await H.waitFor(of, () => { try { window._gcTD2.paint(); } catch (e) {} const l = window._gcTD2.find(/Permit notices? to put on a job/); return l.length ? { t: l[0].title, a: l[0].act && l[0].act.l, sub: l[0].sub } : null; }, null, 20000);
  ok('C1 the office\'s To-Do: "🏛 Permit notices to put on a job (2)" with one button "Post to job…"', !!it && it.t === '🏛 Permit notices to put on a job (2)' && it.a === 'Post to job…' && /BRT-2026-0077/.test(it.sub), it);
  /* the one tap: the row's button on the To-Do screen when it is drawn, else its action */
  let tapped = false;
  try { await of.ev(() => { try { window._gcTD2.open(); } catch (e) {} }); await sleep(1500);
    tapped = await of.ev(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent !== null && x.textContent.trim() === 'Post to job…'); if (b) { b.click(); return true; } return false; }); } catch (e) {}
  if (!tapped) await of.ev(() => { const l = window._gcTD2.find(/Permit notices? to put on a job/); l[0].act.f(); });
  const pk = await H.waitFor(of, () => { const o = document.getElementById('pmn-picker'); return o ? { t: o.innerText, cards: o.querySelectorAll('[data-pmn-id]').length } : null; }, null, 10000);
  ok('C2 "Post to job…" opens the picker: both notices, each with a job list, "Post to job" and "Not ours"', !!pk && pk.cards === 2 && /Permit notices to put on a job \(2\)/.test(pk.t) && /BRT-2026-0077/.test(pk.t) && /GTN-26-1188/.test(pk.t), pk);
  await shot(op, 'permitmail_c_picker');
  const bid = r3.notice, gid = r4.notice;
  const opts = await of.ev(id => [...document.querySelectorAll('#pmn-picker [data-pmn-id="' + id + '"] option')].map(o => o.value).filter(Boolean), bid);
  ok('C3 the job list offers the active jobs (the one at the same house number first)', opts[0] === J3.id && opts.includes(J1.id) && opts.includes(J2.id), opts);
  await op.click('#pmn-picker [data-pmn-id="' + bid + '"] [data-pmn-post]');
  const err = await H.waitFor(of, id => { const e = document.querySelector('#pmn-picker [data-pmn-id="' + id + '"] [data-pmn-err]'); return e && e.textContent ? e.textContent : null; }, bid, 4000);
  ok('C4 "Post to job" with no job picked says so on the card (no pop-up)', err === 'Pick the job first.' && of.dialogs.length === 0, err);
  await op.selectOption('#pmn-picker [data-pmn-id="' + bid + '"] [data-pmn-sel]', J3.id);
  await op.click('#pmn-picker [data-pmn-id="' + bid + '"] [data-pmn-post]');
  const gone = await H.waitFor(of, id => !document.querySelector('#pmn-picker [data-pmn-id="' + id + '"]'), bid, 10000);
  const rec = (cloudJson(PM.KEY) || []).find(x => x.id === bid);
  ok('C5 posted: the notice is on Demo Deck (by the office), the card leaves the picker', !!gone && !!rec && rec.pid === J3.id && rec.matchedBy === 'office' && rec.assignedBy === 'Office Demo', rec);
  const t3 = (cloudJson('gc_office_tasks') || []).filter(x => x.kind === 'permit_fail' && x.pid === J3.id);
  ok('C6 … its failed inspection is now a To-Do — Demo Deck has no PM, so the office\'s; high priority', t3.length === 1 && !t3[0].assignees.length && t3[0].priority === 'high' && /^Re-inspection needed: Footing failed — Footings too shallow; Re-dig to 24 in/.test(t3[0].label), t3);
  const j3 = await until(() => { const p = cloudJob(J3.id); return (p.permits || []).some(x => x.number === 'BRT-2026-0077') && (p.activity || []).some(x => /^PMN_/.test(x.id)) ? p : null; }, 20000);
  ok('C7 … and on Demo Deck\'s 🏛 Permits (the permit #, "put on this job by Office Demo") and activity log', !!j3 && /put on this job by Office Demo/.test(j3.permits.find(x => x.number === 'BRT-2026-0077').notes), j3 && [j3.permits, j3.activity]);
  await op.click('#pmn-picker [data-pmn-id="' + gid + '"] [data-pmn-dis]');
  const empty = await H.waitFor(of, () => { const o = document.getElementById('pmn-picker'); return o && o.querySelector('[data-pmn-empty]') ? o.innerText : null; }, null, 10000);
  const g = (cloudJson(PM.KEY) || []).find(x => x.id === gid);
  ok('C8 "Not ours" sets the Germantown notice aside (kept, marked); the picker says "Nothing to match"', !!empty && /Nothing to match/.test(empty) && !!g && g.deleted === true && !g.pid, g);
  await op.click('#pmn-picker [data-pmn-close]').catch(() => {});
  await sleep(500);
  const left = await H.waitFor(of, () => { try { window._gcTD2.paint(); } catch (e) {} return window._gcTD2.find(/Permit notices? to put on a job/).length === 0; }, null, 10000);
  ok('C9 the office\'s "Permit notices to put on a job" To-Do is gone', !!left);
  const pan = await openPermits(of, J3.id);
  ok('C10 Demo Deck\'s 🏛 Permits shows the Bartlett notice (Footing — Failed)', !!pan && /From the permit office \(1\)/.test(pan) && /Footing — Failed/.test(pan) && /BRT-2026-0077/.test(pan), pan);
  await shot(op, 'permitmail_c_deck');
  const sends = of.fn.slice(f0).filter(x => x.method !== 'GET' && !READ_ACT.test(String(x.body && (x.body.action || x.body.op) || '')) && (SEND_FN.test(x.name) || /send|notify|text|mail/i.test(String(x.body && (x.body.action || x.body.op) || ''))));
  ok('D2 the office\'s CRM asked for no e-mail / text (only portal-extra permit-assign)', sends.length === 0 && ASSIGN.length === 2, [sends.map(x => x.name), ASSIGN.length]);
  ok('D2 … no pop-ups; no page errors', of.dialogs.length === 0 && of.errs.length === 0, [of.dialogs, of.errs.slice(0, 5)]);
} catch (e) { ok('C crashed: ' + (e && e.stack || e), false); }
try { await of.close(); } catch (e) {}

/* ═════ D. a crew member ═════ */
const crew = await H.computer('CREW', { build: BUILD }); crew.email = CREW_E;
try {
  await H.signIn(crew, CREW_E, 12000); await sleep(3000);
  /* one more unmatched notice so there is something to (not) see */
  await PM.fromEmail(mailOf('Codes <codes@collierville.example.test>', 'Your permit B26-00981 has been issued', 'Town of Collierville\nPermit #: B26-00981\nSite Address: 220 Demo Creek Cv, Collierville TN 38017', '<ex5@coll.example.test>'), DEPS);
  await H.waitFor(crew, () => !!window._gcPermitMail && !!window._gcTD2, null, 30000);
  await crew.ev(() => window._gcPermitMail.load(true)); await sleep(1500);
  const v = await crew.ev(() => { try { window._gcTD2.paint(); } catch (e) {} return { todo: window._gcTD2.find(/Permit notices? to put on a job/).length, picker: !!window._gcPermitMail.picker(), unmatched: window._gcPermitMail.state().unmatched }; });
  ok('D3 a crew member (by role): no "Permit notices to put on a job" To-Do and no picker', v.unmatched === 1 && v.todo === 0 && v.picker === false, v);
  ok('D3 … no pop-ups; no page errors', crew.dialogs.length === 0 && crew.errs.length === 0, [crew.dialogs, crew.errs.slice(0, 5)]);
} catch (e) { ok('D crashed: ' + (e && e.stack || e), false); }
try { await crew.close(); } catch (e) {} try { await crew.b.close(); } catch (e) {}

const n = R.filter(Boolean).length;
console.log('\nPERMITMAIL ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
