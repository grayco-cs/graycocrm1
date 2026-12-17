// test_SCHEDSYNC.mjs [build-dir] [shot-dir] — patch SCHEDSYNC (owner 12/03: "If I'm entering schedules, key dates etc. … it should be editing
// schedules in the real CRM schedule area, and in customer portals and sub portals. When they change dates or say they won't be there etc., it
// goes to the PM to approve the change in schedule. They get a notification as soon as there's a scheduling issue with a sub" + schedule PDFs,
// key dates in the portals, sub dates only when the PM shows them, Strict / Relaxed, 2 weeks out, colour per job).
// Offline: the REAL portal-access.js / portal.js / doc-post.js on an in-memory Supabase; the sub portal (portal.html + portal-app.js) and the
// CRM (index.html, harness_N) in Chromium. Made-up data only.
//
//  A. server: the customer's 2-week "Your job schedule" (key dates yes, a sub's work dates only after 👁 Show and never with the sub's name, a
//     sub's own entries never, Tentative only on a Relaxed job, one Estimated completion, a portal-editor key date once); the combined 2-week
//     schedule for a customer with several jobs (colour + job chip per entry, legend); the sub's "Your schedule on <job>" (own days + the job's
//     key dates, never another sub); 📅 propose → pending + PM To-Do + nothing moved; ✅ approve → the row moves (all three follow) + history +
//     the sub's thread + "Tell the customer" draft only for a customer-visible row; ✖ decline → unchanged; 🚫 can't be there on a Strict job →
//     an urgent flag at once; a double-booked sub → one To-Do per issue; a confirmed day with no check-in by noon → one To-Do; a customer's
//     date request → pending, never an edit.
//  P. schedule papers: docpost classifies + extractSchedule (rows, durations, milestones, trades / subs, "needs a date", no guessing);
//     doc-post.js read carries read.schedule.
//  B. the sub portal: the card, the 📌 Strict banner, the job milestone, 🚫 Can't be there inline → "Waiting for your PM", no dialogs.
//  C. the CRM: a portal-editor key date lands in the CRM schedule; _gcSchedFromDoc: a tentative paper on a job not active → Tentative rows
//     (sub rows hidden from the customer, key rows shown) + ↩ Undo; never twice; the job goes active → firm + ONE PM notice; a changed second
//     paper → "N new, N changed, N removed" → ✅ Apply on a tap, a hand-edited row kept; the job card's ⚠ flag → ✅ Approve moves the row.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const NM = process.env.NODE_PATH ? process.env.NODE_PATH.split(':')[0] : '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(250); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.VAPID_PUBLIC_KEY;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
const day = n => addDays(TODAY, n);
let D1 = day(3); while (wd(D1) === 0 || wd(D1) === 6) D1 = addDays(D1, 1);          /* the sub's day: a weekday 3+ days out */
let D2 = addDays(D1, 2); while (wd(D2) === 0 || wd(D2) === 6) D2 = addDays(D2, 1);  /* the day they propose */
const MD = d => { const x = new Date(d + 'T12:00:00Z'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); };

/* ═════ the made-up CRM ═════ */
const H = await import(pathToFileURL(HARNESS).href);
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const ADMIN = acct('Nick Gray'), PMM = acct('Demo PM');
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: 'zed@zedd.test', isSub: true, trade: 'Drywall', lang: 'en' };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', email: 'dee@demopaint.test', isSub: true, trade: 'Paint' };
const USERS = [{ id: 'u1', name: 'Nick Gray', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PMM, phone: '901-555-0100', role: 'Project Manager', active: true }];
const JB = { id: 'PBRK1', name: 'Brinkley Kitchen', address: '12 Demo Ln, Memphis, TN 38117', client: 'Pat Brinkley', clientEmail: 'pat@brinkley.test', pm: 'Demo PM', status: 'Active', autoPO: 'T601',
  subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r2', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded' }],
  portalMilestones: [{ id: 'm1', name: 'Cabinets installed', date: day(6) }], createdAt: now(), updatedAt: now() };
const JP = { id: 'PPHL2', name: 'Phillips Roof', address: '44 Demo Rd, Memphis, TN 38104', client: 'Pat Brinkley', pm: 'Demo PM', status: 'Approved', autoPO: 'T602',
  subs: [{ id: 'r3', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const row = (id, o) => Object.assign({ id, scope: 'company', type: 'work', by: 'Demo PM', updatedAt: now() }, o);
const SCHED0 = () => [
  row('K1', { pid: JB.id, title: 'Brinkley Kitchen — Project start', date: day(1) }),
  row('K2', { pid: JB.id, title: 'Framing inspection', type: 'inspection', date: day(5) }),
  row('K3', { pid: JB.id, title: 'Substantial completion', date: day(40) }),
  row('K4', { pid: JB.id, title: 'Final walkthrough', date: day(20) }),
  row('S1', { pid: JB.id, title: 'Zedd Drywall LLC — Hang drywall', subId: SUB.id, vendor: SUB.name, date: D1, time: '07:30' }),
  row('S2', { pid: JB.id, title: 'Demo Paint Co — Paint walls', subId: SUB2.id, vendor: SUB2.name, date: day(2) }),
  row('S3', { pid: JP.id, title: 'Roof tear-off', date: day(4), tentative: true, scope: 'tentative', source: 'sched-doc', tentShow: true }),
  row('S4', { pid: JP.id, title: 'Zedd Drywall LLC — Patch ceiling', subId: SUB.id, vendor: SUB.name, date: day(9) }),
  row('X1', { pid: JB.id, title: 'Board delivery (sub entered)', subEntryId: 'SSabc123', subId: SUB.id, date: day(4) }),
  row('pms_m1', { pid: JB.id, title: 'Brinkley Kitchen — Cabinets installed', date: day(6), endDate: day(6), type: 'milestone', milestone: true, portalMilestoneId: 'm1', customerVisible: true, portal: true, source: 'portal-editor' })];

let KV, KVAT, T;
function freshDb(){
  KV = { projects: [JB, JP], vendors: [SUB, SUB2], users: USERS, schedule: SCHED0(), gc_sub_portal_settings: {}, gc_office_tasks: [], gc_sched_history: [] }; KVAT = {};
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Nick Gray' }, { email: PMM, role: 'staff', active: true, name: 'Demo PM' }] };
}
freshDb();
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; KVAT[x.key] = x.updated_at || now(); }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: KVAT[x] || 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.key ? tb.findIndex(x => x.key === r.key) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return res(200, []);
  return res(404, {});
};
const FNDIR = path.join(BUILD, 'netlify/functions');
const PA = require(path.join(FNDIR, 'portal-access.js'));
const PS = require(path.join(FNDIR, 'portal.js'))._sched;
const PE = require(path.join(FNDIR, '_lib/portaled.js'));
const SY = require(path.join(FNDIR, '_lib/schedsync.js'));
const DP = require(path.join(FNDIR, '_lib/docpost.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} try { require(path.join(FNDIR, 'portal.js'))._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), SESS2 = 'Q'.repeat(43), LINK = 'L'.repeat(43), LINK2 = 'K'.repeat(43), CSESS = 'C'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() }, { token: LINK2, sub_id: SUB2.id, revoked: false, created_at: now() });
const exp = new Date(Date.now() + 30 * 864e5).toISOString();
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: exp, last_seen_at: now(), revoked: false },
  { id: sha(SESS2), kind: 'partner', sub_id: SUB2.id, links: [LINK2], created_at: now(), expires_at: exp, last_seen_at: now(), revoked: false },
  { id: sha(CSESS), kind: 'customer', links: ['A'.repeat(43), 'B'.repeat(43)], created_at: now(), expires_at: exp, last_seen_at: now(), revoked: false });
T.gc_portal.push({ token: 'A'.repeat(43), project_id: JB.id, revoked: false, created_at: now() }, { token: 'B'.repeat(43), project_id: JP.id, revoked: false, created_at: now() });
async function sub(action, body, sess){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': '10.6.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function cust(action, body){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': CSESS, 'x-nf-client-connection-ip': '10.7.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function staff(body, email){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: email === null ? '' : 'Bearer staff:' + (email || PMM) }, body: JSON.stringify(Object.assign({ action: 's-sched-req' }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const reqStore = () => { const row = T.gc_lead_inbox_kv.find(x => x.key === SY.KEY); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return (v && v.list) || {}; };
const todos = k => (Array.isArray(KV.gc_office_tasks) ? KV.gc_office_tasks : []).filter(t => t && (!k || t.kind === k));
const sRow = id => KV.schedule.find(r => r.id === id);
const custView = p => PS.custTimeline(p, KV.schedule, USERS, TODAY);
const custNames = p => { const v = { job: { steps: custView(p).steps, estDone: custView(p).estDone } }; PE.attach(v, p); return v.job; };

/* ─── A. server ─── */
{
  /* the customer's 📅 Your job schedule */
  let cj = custNames(KV.projects[0]);
  const nm = cj.steps.map(x => x.name);
  ok('A1 customer: the key dates in the next 2 weeks (start, inspection, the portal-editor key date "Cabinets installed" once, without the job name)', nm.includes('Project start') && nm.includes('Framing inspection') && nm.filter(x => x === 'Cabinets installed').length === 1, cj.steps);
  ok('A1 customer: a sub\'s work dates are hidden by default (no "Hang drywall", no "Paint walls"), a sub\'s own entry never, nothing past 14 days ("Final walkthrough" day 20)', !nm.some(x => /drywall|paint|board/i.test(x)) && !nm.includes('Final walkthrough'), nm);
  ok('A1 customer: one "Estimated completion" = the completion key date beyond the window', cj.estDone === day(40), cj.estDone);
  ok('A1 customer: never a sub\'s name anywhere in the payload', !/Zedd|Demo Paint/.test(JSON.stringify(cj)), cj);
  /* PM 👁 Show → visible without the sub's name */
  sRow('S1').customerVisible = true;
  cj = custNames(KV.projects[0]);
  ok('A2 PM 👁 Show on the sub row → the customer sees "Hang drywall" with its date, never "Zedd Drywall LLC"', cj.steps.some(x => x.name === 'Hang drywall' && x.date === D1) && !/Zedd/.test(JSON.stringify(cj)), cj.steps);
  sRow('S1').customerVisible = undefined;
  /* tentative only on a Relaxed job */
  const pj = custNames(KV.projects[1]);
  ok('A3 Relaxed job: the GrayCo tentative paper row shows tagged "Tentative"', pj.steps.some(x => x.name === 'Roof tear-off' && x.tent === true), pj.steps);
  const pj2 = PS.custTimeline(Object.assign({}, JP, { schedMode: 'strict' }), KV.schedule, USERS, TODAY);
  ok('A3 the same job set 📌 Strict → no "Tentative" tag', pj2.steps.some(x => x.name === 'Roof tear-off' && !x.tent), pj2.steps);
  /* several jobs: one combined 2-week schedule, colour per job */
  resetPA();
  const cjs = await cust('c-jobs');
  const S2 = cjs.d.sched2w || {};
  ok('A4 several jobs → one "next 2 weeks" list: both jobs\' entries, by date, each with its job name + colour; a legend; one estimated completion per job', cjs.st === 200 && S2.items && S2.items.some(x => x.pid === JB.id) && S2.items.some(x => x.pid === JP.id)
    && S2.items.every((x, i, a) => !i || a[i - 1].date <= x.date) && S2.items.every(x => x.job && /^#[0-9a-f]{6}$/.test(x.color)) && S2.jobs.length === 2 && S2.est.some(x => x.pid === JB.id && x.date === day(40)), S2);
  ok('A4 the job colours are stable (from the id) and differ here; each job row in c-jobs carries its colour', SY.jobColor(JB.id) === SY.jobColor(JB.id) && SY.jobColor(JB.id) !== SY.jobColor(JP.id) && cjs.d.jobs.every(j => j.color === SY.jobColor(j.id)), cjs.d.jobs);
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const navy = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return b > 90 && r < 60 && g < 60; };
  ok('A4 the palette is readable on white (contrast ≥ 4.5) and has no navy', SY.PALETTE.every(h => 1.05 / (lum(h) + 0.05) >= 4.5 && !navy(h)), SY.PALETTE.map(h => [h, (1.05 / (lum(h) + 0.05)).toFixed(2)]));
  ok('A4 the combined list never names a sub', !/Zedd|Demo Paint/.test(JSON.stringify(S2)), S2);

  /* the sub's 📅 Your schedule on <job> */
  let r = await sub('p-job', { projectId: JB.id });
  const V = r.d.ssched || {};
  ok('A5 sub: one timeline — their own day (Hang drywall, with actions) + the job\'s key dates as job milestones; 📌 Strict on an active job; the job colour', r.st === 200 && V.mode === 'strict' && V.color === SY.jobColor(JB.id)
    && V.rows.some(x => x.id === 'S1' && x.mine && x.canAct) && V.rows.some(x => x.id === 'K2' && x.key && !x.mine) && V.rows.some(x => x.id === 'K3' && x.key) && V.rows.some(x => x.id === 'pms_m1' && x.key), V);
  ok('A5 sub: never another sub\'s work row or name (no Paint walls, no "Demo Paint Co"); their own sub-portal entries are on "My schedule" instead', !V.rows.some(x => x.id === 'S2' || x.id === 'X1') && !/Demo Paint/.test(JSON.stringify(V)), V.rows);
  const r2 = await sub('p-job', { projectId: JP.id });
  ok('A5 the other job (Approved, not active) is 〰 Relaxed for the sub', r2.d.ssched && r2.d.ssched.mode === 'relaxed', r2.d.ssched);

  /* 📅 propose → pending, PM To-Do, nothing moved */
  r = await sub('p-sched-req', { projectId: JB.id, rowId: 'S1', kind: 'propose', date: D2, reason: 'Board delivery slipped' });
  const q1 = Object.values(reqStore()).find(q => q.kind === 'propose');
  let td = todos('sched_req');
  ok('A6 📅 Propose → a pending request; the schedule is NOT changed', r.st === 200 && q1 && q1.status === 'pending' && sRow('S1').date === D1, { r, q1 });
  ok('A6 the PM gets a To-Do at once: "⚠ Zedd Drywall LLC proposes … instead of …" (assigned to the job\'s PM)', td.length === 1 && td[0].label.startsWith('⚠ Zedd Drywall LLC proposes ' + MD(D2) + ' instead of ' + MD(D1)) && td[0].assignees[0] === PMM && td[0].pid === JB.id, td);
  ok('A6 the sub sees "waiting for your PM" on that day', r.d.view && r.d.view.rows.find(x => x.id === 'S1').req.status === 'pending', r.d.view);
  const dup = await sub('p-sched-req', { projectId: JB.id, rowId: 'S1', kind: 'cant', reason: 'again' });
  ok('A6 a second change on the same day while one waits → 409 (the PM has it)', dup.st === 409, dup);
  const not = await sub('p-sched-req', { projectId: JB.id, rowId: 'S2', kind: 'propose', date: D2, reason: 'not mine' });
  ok('A6 a sub can never ask to move another sub\'s day', not.st === 403, not);
  /* ✖ decline → unchanged */
  let st = await staff({ op: 'list', pid: JB.id });
  ok('A7 staff list: the pending request with its flag', st.st === 200 && st.d.reqs.some(q => q.id === q1.id && /^⚠ /.test(q.flag)), st.d);
  const bad = await staff({ op: 'decline', id: q1.id, note: '' });
  st = await staff({ op: 'decline', id: q1.id, note: 'We need you on the original day — the inspection is next.' });
  ok('A7 ✖ Decline needs a note; with it → declined, the schedule unchanged, the To-Do closed, the sub told in their thread', bad.st === 400 && st.st === 200 && sRow('S1').date === D1 && reqStore()[q1.id].status === 'declined' && todos('sched_req')[0].done === true
    && T.gc_portal_msg.some(m => m.party === 's:' + SUB.id && m.side === 'gc' && /did not approve/.test(m.text) && /inspection is next/.test(m.text)), { st, msgs: T.gc_portal_msg.map(m => m.text) });

  /* 🚫 can't be there on a Strict job → urgent flag; ✅ approve → the row moves, everywhere */
  r = await sub('p-sched-req', { projectId: JB.id, rowId: 'S1', kind: 'cant', date: D2, reason: 'Crew is out sick' });
  const q2 = Object.values(reqStore()).find(q => q.kind === 'cant');
  td = todos('sched_req').filter(t => t.id === 'schedreq_' + q2.id);
  ok('A8 🚫 Can\'t be there on a 📌 Strict job → the PM\'s flag at once, urgent: "⚠ Zedd Drywall LLC can\'t make ' + MD(D1) + ' — proposes ' + MD(D2) + '"', r.st === 200 && td.length === 1 && td[0].label.startsWith('⚠ Zedd Drywall LLC can\'t make ' + MD(D1) + ' — proposes ' + MD(D2)) && td[0].urgency === 'urgent' && sRow('S1').date === D1, td);
  st = await staff({ op: 'approve', id: q2.id });
  ok('A8 ✅ Approve → the CRM schedule row moves to the new day (the only copy)', st.st === 200 && sRow('S1').date === D2 && sRow('S1').movedBy === 'Demo PM', { st: st.d, row: sRow('S1') });
  const h = (KV.gc_sched_history || []).find(x => x.reqId === q2.id);
  ok('A8 the schedule history: who, when, old → new, why', h && h.by === 'Demo PM' && h.at && h.changes[0].from === D1 && h.changes[0].to === D2 && /can't make it: Crew is out sick/.test(h.why), h);
  resetPA();
  r = await sub('p-job', { projectId: JB.id });
  ok('A8 the sub portal follows on its next load (the day is ' + D2 + ', "approved")', r.d.ssched.rows.some(x => x.id === 'S1' && x.date === D2 && x.req && x.req.status === 'approved'), r.d.ssched.rows.find(x => x.id === 'S1'));
  ok('A8 a sub work date the customer does not see → no "Tell the customer" draft; still hidden from the customer after the move', !st.d.custDraft && !custNames(KV.projects[0]).steps.some(x => /drywall/i.test(x.name)), st.d);
  ok('A8 the sub is told in their thread ("GrayCo approved … is now …")', T.gc_portal_msg.some(m => m.party === 's:' + SUB.id && /GrayCo approved/.test(m.text) && m.text.includes(MD(D2))), T.gc_portal_msg.map(m => m.text));
  /* a customer-visible row: approve → the customer sees the new date + a draft for the PM (never sent) */
  sRow('S1').customerVisible = true;
  r = await sub('p-sched-req', { projectId: JB.id, rowId: 'S1', kind: 'propose', date: addDays(D2, 1), reason: 'Ceiling needs a day to dry' });
  const q3 = Object.values(reqStore()).find(q => q.status === 'pending');
  const nMsgC = T.gc_portal_msg.filter(m => m.party === 'c').length;
  st = await staff({ op: 'pick', id: q3.id, date: addDays(D2, 2) });
  cj = custNames(KV.projects[0]);
  ok('A9 📅 Pick another date → the row is on the PM\'s date; the customer (shown entry) sees the new date; stays shown after the move', st.st === 200 && sRow('S1').date === addDays(D2, 2) && sRow('S1').customerVisible === true && cj.steps.some(x => x.name === 'Hang drywall' && x.date === addDays(D2, 2)), cj.steps);
  ok('A9 a "Tell the customer" draft is offered to the PM — nothing sent to the customer by itself', /Hang drywall is now/.test(st.d.custDraft) && !/Zedd/.test(st.d.custDraft) && T.gc_portal_msg.filter(m => m.party === 'c').length === nMsgC, st.d.custDraft);
  /* ✓ Confirm */
  r = await sub('p-sched-req', { projectId: JB.id, rowId: 'S1', kind: 'confirm' });
  ok('A10 ✓ Confirm → recorded (no PM approval needed), the day shows confirmed', r.st === 200 && r.d.view.rows.find(x => x.id === 'S1').confirmed === true, r.d);
  /* double-booking: one To-Do per issue */
  sRow('S4').date = sRow('S1').date;
  KV.schedule = KV.schedule.slice(); resetPA();
  r = await staff({ op: 'issues' });
  const r3 = await staff({ op: 'issues' });
  const dbl = todos('sched_issue').filter(t => /double-booked/.test(t.label));
  ok('A11 a sub on two jobs the same day → "⚠ Zedd Drywall LLC is double-booked …" To-Do for the PM — once, not on every check', r.st === 200 && r.d.issues.some(x => x.kind === 'double') && dbl.length === 1 && r3.d.made.length === 0, { r: r.d, dbl });
  /* a dependency slipped */
  KV.schedule.push(row('DEP1', { pid: JB.id, title: 'Tape and finish', subId: SUB2.id, vendor: SUB2.name, date: sRow('S1').date, dependsOn: 'S1' }));
  r = await staff({ op: 'issues' });
  ok('A11 a dependency that slipped (Hang drywall now ends on the day "Tape and finish" starts) → its own To-Do', todos('sched_issue').some(t => /Tape and finish/.test(t.label)), todos('sched_issue').map(t => t.label));
  KV.schedule = KV.schedule.filter(x => x.id !== 'DEP1');
  /* missed a confirmed day: no check-in by noon */
  sRow('S1').date = TODAY;
  const deps = { crmData: async () => KV, kv: PA._lib ? PA._lib : require(path.join(FNDIR, 'bid-inbox.js'))._lib, wall: () => ({ day: TODAY, hour: 13 }), dbGet: async () => [], pmOf: () => ({ email: PMM }),
    core: () => require(path.join(FNDIR, 'portal.js'))._core };
  const conf0 = Object.values(reqStore()).find(q => q.kind === 'confirm');
  const mr = await SY.missedRun(deps), mr2 = await SY.missedRun(deps);
  const early = await SY.missedRun(Object.assign({}, deps, { wall: () => ({ day: TODAY, hour: 9 }) }));
  ok('A12 a confirmed day with no check-in / daily log by noon → one To-Do (not again on the next clock run; nothing before noon)', !!conf0 && mr.n === 1 && mr.made.length === 1 && mr2.made.length === 0 && early.skipped && todos('sched_issue').some(t => /not checked in/.test(t.label)), { mr, mr2, early });
  sRow('S1').date = D2;
  /* the customer asks to move a date → a request, never an edit */
  r = await cust('c-sched-req', { projectId: JB.id, rowId: 'K2', date: day(8), reason: 'We are out of town that day' });
  ok('A13 the customer asks to move a date → pending for the PM, the schedule unchanged', r.st === 200 && r.d.req.status === 'pending' && sRow('K2').date === day(5) && todos('sched_req').some(t => /\(customer\) asks to move/.test(t.label)), r.d);
  const rs = await cust('c-sched-req', { projectId: JB.id, rowId: 'S2', date: day(8), reason: 'x x x' });
  ok('A13 … only for a date they can see (a hidden sub row → 404)', rs.st === 404, rs);
  /* the customer's PREVIEW and a stranger */
  const nope = await staff({ op: 'list' }, 'stranger@example.test');
  ok('A14 staff actions are staff-only (403 for someone not on the staff list)', nope.st === 403, nope);
}

/* ─── P. schedule papers ─── */
const PAPER = ['GrayCo Construction Services', 'Tentative Schedule — Brinkley Kitchen', 'Task Start Finish', 'Project start 12/14/2026', 'Demolition 12/14/2026 12/16/2026',
  'Framing (Ridge Framing LLC) 12/17/2026 5 days', 'Rough plumbing inspection 01/05/2027', 'Cabinet delivery Jan 12, 2027', 'Drywall TBD', 'Paint 12/9', 'Substantial completion 02/26/2027'].join('\n');
{
  const P = DP.parse(PAPER, 'GrayCo_Tentative_Schedule_Brinkley.pdf');
  const X = DP.extractSchedule(PAPER, 'GrayCo_Tentative_Schedule_Brinkley.pdf');
  ok('P1 "GrayCo_Tentative_Schedule_Brinkley.pdf" is a Schedule; tentative; GrayCo\'s own paper', P.kind === 'schedule' && X.tentative && X.grayco, { kind: P.kind, X });
  const by = n => X.rows.find(r => r.name === n) || {};
  ok('P1 the rows: start / end, a duration in work days (5 days from Thu 12/17 → Wed 12/23), the trade and the sub named on the line', by('Demolition').start === '2026-12-14' && by('Demolition').end === '2026-12-16' && by('Framing').end === '2026-12-23' && by('Framing').sub === 'Ridge Framing LLC' && by('Framing').trade === 'framing', X.rows);
  ok('P1 milestones: start, inspection, delivery, completion', ['Project start', 'Rough plumbing inspection', 'Cabinet delivery', 'Substantial completion'].every(n => by(n).milestone === true) && !by('Demolition').milestone, X.rows);
  ok('P1 never a guess: "Drywall TBD" and "Paint 12/9" (no year) are "needs a date", not rows', !X.rows.some(r => /drywall|paint/i.test(r.name)) && X.needsDate.some(x => x.name === 'Drywall') && X.needsDate.some(x => x.name === 'Paint'), X.needsDate);
  ok('P1 a contract that mentions the project schedule stays a contract; a schedule of values / payment schedule is not a schedule', DP.parse('Contract\nThe project schedule is attached. Contract sum $5,000.00', 'Smith contract.pdf').kind === 'contract' && DP.parse('Schedule of values\nTotal $1', 'SOV.pdf').kind !== 'schedule' && DP.parse('Payment schedule', 'pay.pdf').kind !== 'schedule');
  const DPOST = require(path.join(FNDIR, 'doc-post.js'));
  const lines = PAPER.split('\n'); const stream = 'BT /F1 10 Tf 72 760 Td 14 TL ' + lines.map(l => '(' + l.replace(/[()\\]/g, ' ').replace(/[—]/g, '-') + ') Tj T*').join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n', offs = []; objs.forEach((o, i) => { offs.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xr = pdf.length; pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF';
  const one = await DPOST._t.readOne({ ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', name: 'GrayCo_Tentative_Schedule_Brinkley.pdf', mime: 'application/pdf' }, { pid: JB.id }, { projects: [JB, JP], users: USERS }, async () => ({ buf: Buffer.from(pdf, 'latin1'), ext: 'pdf' }));
  ok('P2 doc-post.js read: a schedule paper carries read.schedule (the rows the CRM puts on the job)', one.ok && one.read.kind === 'schedule' && one.read.schedule && one.read.schedule.rows.length >= 4 && one.read.schedule.tentative === true, one.read || one);
}

/* ─── B. the sub portal ─── */
const { chromium } = require(path.join(NM, 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [], dialogs = [];
{
  const ctx = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host !== 'portal.test') return r.abort('blockedbyclient');
    const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
    if (fm) {
      if (fm[1] === 'portal') { const PF = require(path.join(FNDIR, 'portal.js')); const resp = await PF.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.9.' + (NET++ % 250) + '.1' }, rq.headers()), body: rq.postData() || '', queryStringParameters: Object.fromEntries(u.searchParams.entries()) }); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); }
      if (fm[1] !== 'portal-access') return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
      const resp = await PA.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.8.' + (NET++ % 250) + '.1' }, rq.headers()), body: rq.postData() || '' });
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    if (u.pathname === '/' || u.pathname === '/portal.html') return r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(BUILD, 'portal.html'), 'utf8') });
    const f = path.join(BUILD, decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: '' });
  });
  KV.schedule = SCHED0(); resetPA();
  const P = await ctx.newPage(); P.on('pageerror', e => errs.push('portal: ' + String(e.message).slice(0, 200))); P.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  await P.goto('https://portal.test/');
  await P.evaluate(([s]) => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); }, [SESS]);
  await P.goto('https://portal.test/#job=' + JB.id); await P.reload();
  const card = await waitFor(() => P.evaluate(() => { const c = document.getElementById('ssched'); return c ? c.innerText : null; }), 30000);
  ok('B1 the sub\'s job page: "📅 Your schedule on 12 Demo Ln · Kitchen" (address · scope, never the customer — patch SUBNOCUST) with the job chip, "📌 Strict dates — hold these days", their day and the job milestones', !!card && /Your schedule on 12 Demo Ln · Kitchen/.test(card) && !/Brinkley/.test(card) && /Strict dates — hold these days/.test(card) && /Hang drywall/.test(card) && /Framing inspection/.test(card) && /Job milestone/.test(card) && !/Paint walls|Demo Paint/.test(card), card);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'schedsync_b1_sub.png'), fullPage: true });
  await P.click('[data-ss-row="S1"] [data-ss-act="cant"]');
  await P.fill('[data-ss-row="S1"] [data-ss-f="reason"]', 'Truck broke down');
  await P.fill('[data-ss-row="S1"] [data-ss-f="date"]', D2);
  await P.click('[data-ss-row="S1"] [data-ss-act="send"]');
  const pend = await waitFor(() => P.evaluate(() => { const s = document.querySelector('[data-ss-row="S1"] [data-ss-state="pending"]'); return s ? s.textContent : null; }), 10000);
  ok('B2 🚫 Can\'t be there (inline form, no pop-up) → "⏳ Waiting for your PM" on that day; the request is on the server; the schedule unchanged', !!pend && Object.values(reqStore()).some(q => q.kind === 'cant' && q.reason === 'Truck broke down' && q.status === 'pending') && sRow('S1').date === D1, pend);
  /* the customer: one combined 2-week schedule */
  const C = await ctx.newPage(); C.on('pageerror', e => errs.push('cust: ' + String(e.message).slice(0, 200))); C.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  await C.goto('https://portal.test/'); await C.evaluate(([s]) => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); localStorage.removeItem('gc_portal_t'); }, [CSESS]); await C.reload();
  const c2w = await waitFor(() => C.evaluate(() => { const c = document.getElementById('gcSched2w'); return c ? { t: c.innerText, chips: [...c.querySelectorAll('[data-ss-chip]')].map(x => x.textContent), colors: [...c.querySelectorAll('#ss2w li > span:nth-child(2)')].map(x => x.style.color) } : null; }), 20000);
  ok('B3 the customer with 2 jobs: "📅 Your schedule — next 2 weeks", a legend + a job chip on each entry, colour per job, the estimated completion line', !!c2w && /next 2 weeks/.test(c2w.t) && c2w.chips.includes('Brinkley Kitchen') && c2w.chips.includes('Phillips Roof') && new Set(c2w.colors).size === 2 && /Estimated completion/.test(c2w.t) && /Tentative/.test(c2w.t) && !/Zedd|Demo Paint/.test(c2w.t), c2w);
  if (SHOTS) await C.screenshot({ path: path.join(SHOTS, 'schedsync_b3_cust.png'), fullPage: true });
  await C.evaluate(id => { const b = document.querySelector('[data-job="' + id + '"]'); if (b) b.click(); }, JB.id);
  const one = await waitFor(() => C.evaluate(() => { const c = document.getElementById('gcSched'); return c ? c.innerText : null; }), 20000);
  ok('B3 the job page: "📅 Your job schedule" (2 weeks), Estimated completion, no sub', !!one && /Your job schedule/.test(one) && /Framing inspection/.test(one) && /Estimated completion/.test(one) && !/Zedd|drywall/i.test(one), one);
  await ctx.close();
}

/* ─── C. the CRM ─── */
H.resetCloud();
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const JN = { id: 'PNEW3', name: 'Carter Bath', address: '9 Demo Ct', client: 'Cal Carter', pm: 'Demo PM', status: 'Approved', contractSigned: true, updatedAt: ago(1), portalMilestones: [{ id: 'mk1', name: 'Tile delivered', date: day(7) }] };
KV.projects.push(JN); H.cset('users', USERS); H.cset('projects', [Object.assign({}, JB, { updatedAt: ago(1) }), Object.assign({}, JP, { updatedAt: ago(1) }), JN]); H.cset('vendors', [SUB, SUB2]); H.cset('schedule', SCHED0());
H.cset('leads', []); H.cset('invoices', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []);
H.onFn('portal-access', async ({ body }) => {
  resetPA(); const resp = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + ADMIN }, body: JSON.stringify(body || {}) });
  return { status: resp.statusCode, body: resp.body };
});
const A = await H.computer('admin', { build: BUILD });
await H.signIn(A, ADMIN, 15000);
await H.waitFor(A, () => !!(window._gcSchedFromDoc && window._crm && (window._crm.projects || []).length >= 3 && window._setSchedule), null, 60000);
await sleep(2500);
const crmRows = pid => A.ev(p => (window._crm.schedule || []).filter(r => r && String(r.pid) === p).map(r => ({ id: r.id, title: r.title, date: r.date, end: r.endDateSch, tent: !!r.tentative, scope: r.scope, cv: r.customerVisible, src: r.source, del: !!r.deleted, file: r.fromFile, ver: r.docVer })), pid);
/* the portal editor's key date → the CRM schedule (the same row the portals read) */
/* r82 (PORTALJOB) put a field in the editor, so while it is open the CRM's screen-hold keeps the page's own copy still (busy());
   the row is written when the editor opens and the CRM Schedule catches up when it closes — as for a person */
await A.ev(pid => { try { window._gcPortalEd.open(pid); } catch (e) {} }, JN.id);
await waitFor(async () => A.ev(pid => { const p = (window._crm.projects || []).find(x => String(x.id) === pid); return p && !Object.keys(window._gcPortalEd.msPlan(p, window._crm.schedule, 'x')).length || !!window.__GC_MANUAL_AT__; }, JN.id), 5000);
await sleep(1800);
await A.ev(() => { try { window._gcPortalEd.close(); } catch (e) {} });
const ms = await waitFor(async () => (await crmRows(JN.id)).find(r => r.id === 'pms_mk1'), 30000);
ok('C1 a key date entered in the portal editor ("Tile delivered") is a row in the CRM schedule (pms_…, customer-visible) — the row both portals read', !!ms && ms.date === day(7) && ms.cv === true, ms);
{ const tl = PS.custTimeline(JN, [Object.assign({ pid: JN.id }, { id: ms && ms.id, title: ms && ms.title, date: ms && ms.date, type: 'milestone', portalMilestoneId: 'mk1', customerVisible: true })], USERS, TODAY);
  ok('C1 … and the customer sees it as "Tile delivered"', tl.steps.some(x => x.name === 'Tile delivered' && x.date === day(7)), tl); }
/* a tentative GrayCo paper on a job that is not active, empty schedule → Tentative rows + ↩ Undo */
const US = d => d.slice(5, 7) + '/' + d.slice(8) + '/' + d.slice(0, 4);
const PAPER2 = ['GrayCo Construction Services', 'Tentative Schedule — Carter Bath', 'Task Start Finish', 'Project start ' + US(day(1)), 'Demolition ' + US(day(2)) + ' ' + US(day(4)),
  'Framing (Ridge Framing LLC) ' + US(day(5)) + ' 3 days', 'Rough plumbing inspection ' + US(day(8)), 'Cabinet delivery ' + US(day(10)), 'Drywall TBD', 'Paint 12/9', 'Substantial completion ' + US(day(30))].join('\n');
const X1 = DP.extractSchedule(PAPER2, 'GrayCo_Tentative_Schedule_Carter.pdf');
const r1 = await A.ev(([pid, x]) => window._gcSchedFromDoc(pid, { id: 'DOC1', name: 'GrayCo_Tentative_Schedule_Carter.pdf', version: 1 }, { schedule: x }), [JN.id, X1]);
let rows = await waitFor(async () => { const l = (await crmRows(JN.id)).filter(r => r.src === 'sched-doc'); return l.length >= 5 ? l : null; }, 10000);
const rf = n => (rows || []).find(r => r.title === n) || {};
ok('C2 the empty schedule filled from the paper by itself (↩ Undo offered), every entry Tentative (the job is Approved, not active), with its file + version', r1 && r1.applied >= 5 && r1.undo && rows.every(r => r.tent && r.scope === 'tentative' && r.file === 'GrayCo_Tentative_Schedule_Carter.pdf' && r.ver === 1), { r1, rows });
ok('C2 the sub / trade rows are hidden from the customer, the key dates shown', rf('Framing').cv === false && rf('Demolition').cv === false && rf('Project start').cv === true && rf('Substantial completion').cv === true, rows);
const again = await A.ev(([pid, x]) => window._gcSchedFromDoc(pid, { id: 'DOC1', name: 'GrayCo_Tentative_Schedule_Carter.pdf', version: 1, schedRead: false }, { schedule: x }), [JN.id, X1]);
ok('C2 the same document again (both intake paths) → not applied twice', again && again.skipped === 'already read', again);
const nd = todos('sched_notice').find(t => /need a date/.test(t.label) && t.pid === JN.id);
ok('C2 the undated rows → one To-Do for the PM "… need a date" (listed, nothing guessed)', !!nd && /Drywall/.test(nd.note) && /Paint/.test(nd.note), todos('sched_notice'));
await A.ev(pid => window._gcSchedSync.open(pid), JN.id);
const undoBtn = await waitFor(() => A.ev(() => !!document.querySelector('#gcsy-dock [data-sy="undo"]')), 8000);
ok('C2 the card shows "↩ Undo" for 3 minutes', !!undoBtn);
if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'schedsync_c2_card.png') });
/* the job goes active → firm + one notice */
await A.ev(pid => { const p = window._crm.projects.find(x => x.id === pid); p.status = 'Active'; }, JN.id);
rows = await waitFor(async () => { const l = (await crmRows(JN.id)).filter(r => r.src === 'sched-doc' && !r.del); return l.length && l.every(r => !r.tent && r.scope === 'company') ? l : null; }, 15000);
await sleep(5000);
const firm = todos('sched_notice').filter(t => /schedule is now firm/.test(t.label) && t.pid === JN.id);
ok('C3 the job goes active → the Tentative entries are scheduled as the paper has them (firm), ONE PM notice "Carter Bath schedule is now firm — N entries from …"', !!rows && firm.length === 1 && /^Carter Bath schedule is now firm — \d+ entries from GrayCo_Tentative_Schedule_Carter\.pdf/.test(firm[0].label), { rows, firm });
ok('C3 … the sub view of a firm job is 📌 Strict', SY.modeOf({ status: 'Active' }) === 'strict' && SY.modeOf({ status: 'Approved' }) === 'relaxed' && SY.modeOf({ status: 'Active', schedMode: 'relaxed' }) === 'relaxed');
/* a hand edit + a newer paper → the diff, applied on a tap */
const demoId = rf('Demolition').id;
await A.ev(id => { window.__GC_MANUAL_SAVE__ = true; window._setSchedule(prev => prev.map(r => r && r.id === id ? Object.assign({}, r, { date: r.date.slice(0, 8) + '28', updatedAt: new Date().toISOString() }) : r)); }, demoId);
await waitFor(async () => ((await crmRows(JN.id)).find(r => r.id === demoId) || { date: '' }).date.slice(8) === '28', 25000);
const X2 = JSON.parse(JSON.stringify(X1));
X2.tentative = false; X2.rows = X2.rows.filter(r => r.name !== 'Cabinet delivery'); X2.rows.find(r => r.name === 'Rough plumbing inspection').start = day(9); X2.rows.find(r => r.name === 'Demolition').start = day(3);
X2.rows.push({ name: 'Final walkthrough', start: day(12), end: '', trade: '', sub: '', milestone: true }, { name: 'Countertops', start: day(11), end: '', trade: 'countertops', sub: '', milestone: false });
const before = JSON.stringify(await crmRows(JN.id));
const r2 = await A.ev(([pid, x]) => window._gcSchedFromDoc(pid, { id: 'DOC2', name: 'GrayCo_Schedule_Carter_v2.pdf', version: 2 }, { schedule: x }), [JN.id, X2]);
await sleep(800);
ok('C4 a newer paper for the job → nothing changes yet: a pending diff', r2 && r2.pending && r2.add === 2 && r2.change === 1 && r2.remove === 1 && r2.hand === 1 && JSON.stringify(await crmRows(JN.id)) === before, r2);
await A.ev(pid => window._gcSchedSync.open(pid), JN.id);
const cnt = await waitFor(() => A.ev(() => { const b = document.querySelector('#gcsy-dock [data-sy-count]'); return b ? b.textContent : null; }), 25000);
ok('C4 the card: "2 new, 1 changed, 1 removed" (+ the hand-edited one kept)', cnt === '2 new, 1 changed, 1 removed' && await A.ev(() => /edited by hand/.test(document.getElementById('gcsy-dock').innerText)), cnt);
await A.ev(() => { const c = document.querySelector('#gcsy-dock [data-sy-show]'), b = document.querySelector('#gcsy-dock [data-sy="apply"]'); if (c) c.checked = true; if (b) b.click(); });
rows = await waitFor(async () => { const l = await crmRows(JN.id); return l.some(r => r.title === 'Countertops') ? l : null; }, 10000);
const g = n => (rows || []).find(r => r.title === n && !r.del) || {};
ok('C4 ✅ Apply → the new rows in (Countertops shown to the customer by the bulk "Show"), the changed date moved, the removed row archived (kept, deleted:true), the hand-edited Demolition kept', g('Countertops').cv === true && g('Final walkthrough').date === day(12) && g('Rough plumbing inspection').date === day(9)
  && rows.some(r => r.title === 'Cabinet delivery' && r.del) && g('Demolition').date && g('Demolition').date.slice(8) === '28', rows);
/* the PM's card: ⚠ flag → ✅ Approve */
KV.schedule = await A.ev(() => JSON.parse(JSON.stringify(window._crm.schedule)));
KV.projects = [Object.assign({}, JB), JP, Object.assign({}, JN, { status: 'Active' })];
KV.schedule.push(row('S9', { pid: JN.id, title: 'Zedd Drywall LLC — Hang board', subId: SUB.id, vendor: SUB.name, date: D1 }));
JN.subs = [{ id: 'r9', subId: SUB.id, name: SUB.name, status: 'Awarded' }]; KV.projects[2].subs = JN.subs;
await A.ev(row => { window.__GC_MANUAL_SAVE__ = true; window._setSchedule(prev => prev.concat([row])); }, KV.schedule.find(r => r.id === 'S9'));
resetPA();
const rq = await sub('p-sched-req', { projectId: JN.id, rowId: 'S9', kind: 'cant', date: D2, reason: 'Waiting on the board' });
ok('C5 the sub says they can\'t be there (Carter Bath) → pending', rq.st === 200 && rq.d.req.status === 'pending', rq);
await A.ev(pid => window._gcSchedSync.open(pid), JN.id);
const flag = await waitFor(() => A.ev(() => { const f = document.querySelector('#gcsy-dock [data-sy-req] .flag'); return f ? f.textContent : null; }), 10000);
ok('C5 the job card shows the flagged entry: "⚠ Zedd Drywall LLC can\'t make ' + MD(D1) + ' — proposes ' + MD(D2) + '"', flag === '⚠ Zedd Drywall LLC can\'t make ' + MD(D1) + ' — proposes ' + MD(D2), flag);
if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'schedsync_c5_flag.png') });
await A.ev(() => document.querySelector('#gcsy-dock [data-sy="approve"]').click());
const moved = await waitFor(async () => { const l = await crmRows(JN.id); const x = l.find(r => r.id === 'S9'); return x && x.date === D2 ? x : null; }, 10000);
ok('C5 ✅ Approve → the server moved it (the cloud schedule) and the CRM\'s own copy follows', !!moved && sRow('S9').date === D2, { moved, srv: sRow('S9') });
/* mode toggle (one tap) */
const modeBtn = await A.ev(() => { const b = document.querySelector('#gcsy-dock [data-sy="mode"][data-v="relaxed"]'); if (b) b.click(); return !!b; });
const md2 = await waitFor(() => A.ev(pid => { const p = window._crm.projects.find(x => x.id === pid); return p && p.schedMode; }, JN.id), 8000);
ok('C6 〰 Relaxed / 📌 Strict is one tap on the job card', modeBtn && md2 === 'relaxed', md2);
const derr = A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
ok('no page errors (sub portal, customer portal, CRM) and no blocking dialogs', errs.length === 0 && derr.length === 0 && dialogs.length === 0 && A.dialogs.length === 0, { errs, derr: derr.slice(0, 6), dialogs, ad: A.dialogs });
await browser.close(); try { await A.b.close(); } catch (e) {}
const n = R.filter(Boolean).length;
console.log('\nSCHEDSYNC ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
