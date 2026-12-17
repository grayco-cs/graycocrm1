// test_SUBSCHED_fn.mjs [build-dir] — patch SUBSCHED2 (owner 12/17: "Let subs schedule when they are going to do jobs on the portal so we all have a
// good idea what's going on at the job. If they aren't on a job, let them write the address in and then schedule themselves, and it automatically
// puts them on the job."). Server only: the REAL portal-access.js on an in-memory Supabase. Made-up data only.
//  1 a sub on the job schedules → 🔔 PM / APM / super (no text), ⚠ same-day trade, Approvals card, the CRM list, approve → confirmed
//  2 ➕ job not listed: an exact address match (number + street + ZIP, "Lane" = "Ln") attaches the sub — address-only view, no customer / sub / price
//  3 no match / two matches / a completed job → "sent": an Approvals card with the candidates, nothing attached until the PM places it
//  4 blocked / not-approved subs refused  5 10 addresses a day per sub  6 the PM ✖ removes → off the job and the schedule (archived)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(250); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.VAPID_PUBLIC_KEY;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
let MON = addDays(TODAY, 3); while (wd(MON) !== 1) MON = addDays(MON, 1);          /* the next Monday at least 3 days out */
const TUE = addDays(MON, 1), WED = addDays(MON, 2), THU = addDays(MON, 3), FRI = addDays(MON, 4);

/* ═════ the made-up CRM ═════ */
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: 'zed@zedddrywall.test', isSub: true, trade: 'Drywall', lang: 'en' };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', email: 'dee@demopaint.test', isSub: true, trade: 'Paint' };
const SUB3 = { id: 'SUBnova3', name: 'Nova Tile', company: 'Nova Tile', contact: 'Nia Nova', phone: '901-555-0143', email: 'nia@novatile.test', isSub: true, trade: 'Tile' };
const SUB4 = { id: 'SUBblok4', name: 'Blocko Roofing', company: 'Blocko Roofing', contact: 'Bo Blocko', email: 'bo@blocko.test', isSub: true, trade: 'Roofing', subBlocked: { at: '2026-12-01', by: 'Wesley Johnson' } };
const SUB5 = { id: 'SUBpend5', name: 'Pendy Floors', company: 'Pendy Floors', contact: 'Pat Pendy', email: 'pat@pendy.test', isSub: true, trade: 'Flooring', portalHold: true };
const SUB6 = { id: 'SUBrate6', name: 'Rapid Fence', company: 'Rapid Fence', contact: 'Ray Rapid', email: 'ray@rapid.test', isSub: true, trade: 'Fence' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Sam Biffle', email: 'sbiffle@grayco-cs.com', phone: '901-555-0100', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Ann Apm', email: 'aapm@grayco-cs.com', role: 'Assistant PM', active: true }, { id: 'u5', name: 'Sue Super', email: 'ssuper@grayco-cs.com', role: 'Superintendent', active: true }];
const JOB = { id: 'PZEDD1', name: 'Zedd Kitchen Remodel', address: '123 Demo St, Memphis, TN 38117', client: 'Pat Demo', pm: 'Sam Biffle', apm: 'Ann Apm', super: 'Sue Super', status: 'active', autoPO: 'T501', contract: 48250,
  subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r2', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const JOBX = { id: 'POAKS1', name: 'Oakley Family Bath', address: '77 Oak Ln, Memphis, TN 38111', client: 'Olive Oakley', clientPhone: '901-555-0199', clientEmail: 'olive@oakley.test', pm: 'Sam Biffle', apm: 'Ann Apm', status: 'active', autoPO: 'T777', contract: 91500,
  subs: [{ id: 'r9', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded', amount: 4100 }], createdAt: now(), updatedAt: now() };
const JOBE1 = { id: 'PELM17', name: 'Elmore Porch', address: '500 Elm St, Memphis, TN 38117', client: 'Ed Elmore', pm: 'Sam Biffle', status: 'active', autoPO: 'T801', subs: [], createdAt: now(), updatedAt: now() };
const JOBE2 = { id: 'PELM18', name: 'Elmwood Deck', address: '500 Elm Street, Memphis, TN 38118', client: 'Ella Elmwood', pm: 'Sam Biffle', status: 'In Progress', autoPO: 'T802', subs: [], createdAt: now(), updatedAt: now() };
const JOBD = { id: 'PDONE1', name: 'Doneby Roof', address: '12 Done Dr, Memphis, TN 38117', client: 'Dan Doneby', pm: 'Sam Biffle', status: 'Completed', autoPO: 'T901', subs: [], createdAt: now(), updatedAt: now() };
const JOBM = JOBX, JOB3 = JOBE1;
const OTHER = { id: 'SCHother1', pid: JOB.id, title: 'Paint prep', date: MON, time: '08:00', vendor: 'Demo Paint Co', subId: SUB2.id, scope: 'company', by: 'Sam Biffle', createdAt: now(), updatedAt: now() };

let KV, KVAT, T;
function freshDb(){
  KV = { projects: [JOB, JOBX, JOBE1, JOBE2, JOBD], vendors: [SUB, SUB2, SUB3, SUB4, SUB5, SUB6], users: USERS, schedule: [OTHER], gc_sub_portal_settings: {} }; KVAT = {};
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: 'wjohnson@grayco-cs.com', role: 'admin', active: true, name: 'Wesley Johnson' }, { email: 'sbiffle@grayco-cs.com', role: 'staff', active: true, name: 'Sam Biffle' }] };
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
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), SESS2 = 'Q'.repeat(43), LINK = 'L'.repeat(43), LINK2 = 'K'.repeat(43);
function sessions(){
  T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() }, { token: LINK2, sub_id: SUB2.id, revoked: false, created_at: now() });
  T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false },
    { id: sha(SESS2), kind: 'partner', sub_id: SUB2.id, links: [LINK2], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
}
sessions();
async function sub(action, body, sess, ip){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': ip || ('10.4.' + (NET++ % 250) + '.1') }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function staff(body, email){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: email === null ? '' : 'Bearer staff:' + (email || 'wjohnson@grayco-cs.com') }, body: JSON.stringify(Object.assign({ action: 's-sched' }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const store = () => { const row = T.gc_lead_inbox_kv.find(x => x.key === 'gc_sub_sched'); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return (v && v.list) || {}; };
const todos = () => (Array.isArray(KV.gc_office_tasks) ? KV.gc_office_tasks : []).filter(t => t && t.kind === 'sub_sched');
const S3 = 'N'.repeat(43), S4 = 'B'.repeat(43), S5 = 'P'.repeat(43), S6 = 'R'.repeat(43);
[[S3, SUB3], [S4, SUB4], [S5, SUB5], [S6, SUB6]].forEach(([k, sb], i) => { const lk = 'abcd'[i].repeat(43); T.gc_sub_link.push({ token: lk, sub_id: sb.id, revoked: false, created_at: now() }); T.gc_portal_session.push({ id: sha(k), kind: 'partner', sub_id: sb.id, links: [lk], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false }); });
const kvl = k => { const row = T.gc_lead_inbox_kv.find(x => x.key === k); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return v; };
const bells = () => (kvl('gc_staff_bell') || []);
const sjList = () => ((kvl('gc_sub_selfjob') || {}).list) || {};
const cards = () => { let v = KV.gc_appr_cards; if (typeof v === 'string') v = JSON.parse(v); return Array.isArray(v) ? v : (v && v.list) || []; };
const st = (b, e) => staff(b, e);
const leak = (o, words) => { const j = JSON.stringify(o); return words.filter(w => j.includes(w)); };
const SECRET = ['Olive Oakley', 'Oakley Family', '901-555-0199', 'olive@oakley.test', 'Demo Paint Co', '91500', '4100', 'Ed Elmore', 'Elmore Porch', 'Ella Elmwood', 'Elmwood Deck', 'Doneby'];

/* 1. a sub on the job schedules → the CRM (bell to PM / APM / super, ⚠ same day as another trade, Approvals card, staff list) */
{
  const r = await sub('p-sched', { projectId: JOB.id, op: 'save', start: MON, end: TUE, time: '07:30', task: 'Hang drywall', crew: 4, notes: 'Garage open please' });
  ok('1 the sub on the job saves "When I\'m working here" Mon–Tue, 4 workers → kept, waiting for the PM', r.st === 200 && r.d.entry && r.d.entry.days.length === 2 && r.d.entry.crew === 4 && r.d.entry.appr === 'pending', r);
  const b = bells().filter(x => /^📅 Sub scheduled — Zedd Drywall LLC/.test(x.title));
  ok('1 🔔 the job\'s PM, APM and super each get "📅 Sub scheduled — Zedd Drywall LLC" in the CRM bell (no text)', ['sbiffle@grayco-cs.com', 'aapm@grayco-cs.com', 'ssuper@grayco-cs.com'].every(e => b.some(x => x.to === e)) && b.length === 3, bells());
  ok('1 ⚠ the conflict is flagged: Demo Paint Co is on that job Monday (bell + Approvals card)', b.every(x => /Same day as Demo Paint Co/.test(x.body)) && cards().some(c => c.kind === 'sub_sched_pick' && /same day as Demo Paint Co/.test(c.sub)), cards().map(c => c.sub));
  const L = await st({ action: 's-sched', op: 'list' });
  const e = L.d.entries.find(x => x.id === r.d.entry.id);
  ok('1 the CRM\'s list has it as pending; ✅ approve → on the schedule (status active) and the sub sees "approved"', e && e.status === 'pending', e);
  const a = await st({ action: 's-sched', op: 'approve', id: r.d.entry.id });
  const mine = await sub('p-sched', { projectId: JOB.id, op: 'list' });
  ok('1 … approved: staff status active, the sub sees appr "approved" + confirmed (confirmed vs pending)', a.st === 200 && a.d.entry.status === 'active' && mine.d.entries[0].appr === 'approved' && !!mine.d.entries[0].confirmed, { a: a.d, m: mine.d.entries });
}

/* 2. "job not listed": an exact address match attaches the sub */
let REQ1;
{
  const r = await sub('p-selfjob', { op: 'add', address: '77 Oak Lane, Memphis, Tennessee 38111', start: WED, end: THU, time: '08:00', crew: 2, notes: 'Shower tile' }, S3);
  REQ1 = r.d.request;
  ok('2 Nova Tile types "77 Oak Lane … 38111" (Lane = Ln) → "added" to the job', r.st === 200 && r.d.result === 'added' && REQ1.state === 'added' && REQ1.pid === JOBX.id, r);
  ok('2 PRIVACY: the answer names no customer, no job name, no other sub, no price', leak(r.d, SECRET).length === 0, leak(r.d, SECRET));
  const rec = sjList()[REQ1.id];
  ok('2 kept as a self-added sub on that job with its schedule entry (waits for the PM like every sub pick)', rec && rec.status === 'attached' && rec.pid === JOBX.id && !!rec.entryId && store()[rec.entryId] && store()[rec.entryId].subId === SUB3.id && store()[rec.entryId].appr === 'pending', rec);
  const b = bells().filter(x => /^🧰 Nova Tile added themselves to Oakley Family Bath and scheduled /.test(x.title));
  ok('2 🔔 the PM and APM: "🧰 Nova Tile added themselves to Oakley Family Bath and scheduled Wed …"', b.some(x => x.to === 'sbiffle@grayco-cs.com') && b.some(x => x.to === 'aapm@grayco-cs.com'), bells().map(x => x.to + ' ' + x.title));
  resetPA();
  const h = await sub('p-home', {}, S3), j = await sub('p-job', { projectId: JOBX.id }, S3);
  const hj = (h.d.jobs || []).find(x => x.id === JOBX.id);
  ok('2 the sub now has the job — shown by its ADDRESS (no customer name / phone, no other subs, no money)', h.st === 200 && hj && hj.name === '77 Oak Ln · Tile' && j.st === 200 && j.d.job.customer === null && j.d.job.name === hj.name, { hj, cust: j.d.job && j.d.job.customer });
  ok('2 PRIVACY: home + job page carry none of the customer / other sub / price words', leak(h.d, SECRET).length === 0 && leak(j.d, SECRET).length === 0, { h: leak(h.d, SECRET), j: leak(j.d, SECRET) });
  const ev = T.gc_sub_event.filter(x => x.kind === 'selfjob');
  ok('2 a gc_sub_event "selfjob" for the CRM (attached)', ev.length === 1 && ev[0].project_id === JOBX.id && ev[0].data.op === 'attached', ev);
}

/* 3. no match / several matches → Approvals card, nothing attached */
let REQ0, REQM, REQD;
{
  const z = await sub('p-selfjob', { op: 'add', address: '999 Nowhere Rd, Memphis, TN 38117', start: WED }, S6);
  const m = await sub('p-selfjob', { op: 'add', address: '500 Elm St, Memphis, TN 38117', start: WED }, S6);
  const d = await sub('p-selfjob', { op: 'add', address: '12 Done Drive, Memphis TN 38117', start: WED }, S6);
  REQ0 = z.d.request; REQM = m.d.request; REQD = d.d.request;
  ok('3 no job / two jobs on "500 Elm St" / a completed job → all "sent" to GrayCo to confirm', [z, m, d].every(x => x.st === 200 && x.d.result === 'sent' && x.d.request.state === 'sent' && !x.d.request.pid), [z.d, m.d, d.d]);
  ok('3 PRIVACY: "added" and "sent" answers have the same fields; none names a job / customer', JSON.stringify(Object.keys(z.d).sort()) === JSON.stringify(['ok', 'request', 'result']) && JSON.stringify(Object.keys(z.d.request).sort()) === JSON.stringify(Object.keys(REQ1).sort()) && leak([z.d, m.d, d.d], SECRET).length === 0, [Object.keys(z.d.request), Object.keys(REQ1)]);
  resetPA();
  const h = await sub('p-home', {}, S6), pj = await sub('p-job', { projectId: JOBE1.id }, S6);
  ok('3 nothing attached: the sub has no jobs and cannot open either Elm job', h.st === 200 && (h.d.jobs || []).length === 0 && pj.st === 404 && sjList()[REQM.id].status === 'pending' && !Object.values(store()).some(e => e.subId === SUB6.id), { jobs: h.d.jobs, pj: pj.st });
  const cm = cards().find(c => c.key === 'card:selfjob:' + REQM.id), c0 = cards().find(c => c.key === 'card:selfjob:' + REQ0.id);
  ok('3 an Approvals card "🧰 Rapid Fence is working at 500 Elm St 38117 — pick the job" listing both candidate jobs (staff only)', cm && cm.kind === 'sub_selfjob_place' && /Elmore Porch/.test(cm.sub) && /Elmwood Deck/.test(cm.sub) && cm.status === 'waiting' && /Rapid Fence is working at 500 Elm St 38117/.test(cm.title), cm);
  ok('3 … and for no match: "No active job has that address"', c0 && /No active job has that address/.test(c0.sub), c0);
  const L = await st({ action: 's-selfjob', op: 'list' });
  const lm = L.d.requests.find(x => x.id === REQM.id);
  ok('3 staff s-selfjob list: pending with the candidates (job names for staff)', L.st === 200 && lm && lm.status === 'pending' && lm.cand.map(c => c.pid).sort().join() === [JOBE1.id, JOBE2.id].sort().join(), lm);
  const pl = await st({ action: 's-selfjob', op: 'place', id: REQM.id, pid: JOBE2.id }, 'sbiffle@grayco-cs.com');
  resetPA();
  const h2 = await sub('p-home', {}, S6);
  ok('3 the PM picks Elmwood Deck → placed: the sub has that job (address only) with their days; the card is closed', pl.st === 200 && pl.d.request.status === 'placed' && (h2.d.jobs || []).length === 1 && h2.d.jobs[0].id === JOBE2.id && h2.d.jobs[0].name === '500 Elm Street · Fence' && Object.values(store()).some(e => e.subId === SUB6.id && e.pid === JOBE2.id) && cards().find(c => c.key === 'card:selfjob:' + REQM.id).status === 'approved', { pl: pl.d, jobs: h2.d.jobs });
  const dc = await st({ action: 's-selfjob', op: 'decline', id: REQ0.id });
  ok('3 ✖ decline the no-match one → declined (archived), card rejected', dc.st === 200 && sjList()[REQ0.id].status === 'declined' && cards().find(c => c.key === 'card:selfjob:' + REQ0.id).status === 'rejected', dc.d);
  const bad = await st({ action: 's-selfjob', op: 'place', id: REQD.id, pid: JOBD.id });
  ok('3 placing on a completed job is refused', bad.st === 400, bad);
}

/* 4. blocked / unapproved subs are refused */
{
  const b = await sub('p-selfjob', { op: 'add', address: '77 Oak Ln, Memphis, TN 38111', start: WED }, S4);
  const p = await sub('p-selfjob', { op: 'add', address: '77 Oak Ln, Memphis, TN 38111', start: WED }, S5);
  ok('4 a ⛔ blocked sub and a not-approved (pending) sub are refused (403); nothing kept', b.st === 403 && p.st === 403 && !Object.values(sjList()).some(r => r.subId === SUB4.id || r.subId === SUB5.id), [b, p]);
  ok('4 PRIVACY: the refusal does not say whether the address is a job', leak([b.d, p.d], SECRET.concat(['Oak'])).length === 0 && !/job/i.test(b.d.error || ''), [b.d.error, p.d.error]);
  const bad = await sub('p-selfjob', { op: 'add', address: 'Oak Ln Memphis', start: WED }, S3);
  ok('4 an address without a house number / ZIP → 400 with how to type it', bad.st === 400 && /ZIP/.test(bad.d.error), bad);
}

/* 5. the daily limit (10 addresses a day per sub — a refused or unmatched try counts too) */
{
  let n = 0, first429 = -1;
  for (let i = 0; i < 12; i++) { const r = await sub('p-selfjob', { op: 'add', address: (1000 + i) + ' Probe Ave, Memphis, TN 38117', start: WED }, S3, '10.9.' + i + '.1'); if (r.st === 200) n++; if (r.st === 429 && first429 < 0) first429 = i; }
  ok('5 rate limit: Nova Tile already sent 1 today → 9 more go through, then 429 "try again tomorrow"', n === 9 && first429 === 9, { n, first429 });
}

/* 7. patch SUBNOCUST: the customer's name never reaches a sub — home, job page, schedule, papers (the sub ON the job, not self-added) */
{
  resetPA();
  const CUST = ['Pat Demo'];
  const h = await sub('p-home', {}), j = await sub('p-job', { projectId: JOB.id }), sc = await sub('p-sched', { projectId: JOB.id, op: 'list' });
  const hj = (h.d.jobs || []).find(x => x.id === JOB.id);
  ok('7 the job shows as "<address> · <scope>" ("123 Demo St · Zedd Kitchen Remodel"), not the customer\'s name', hj && hj.name === '123 Demo St · Zedd Kitchen Remodel' && j.d.job.name === hj.name, hj);
  ok('7 no customer name anywhere in the sub\'s home, job page (customer card has no name) or schedule', leak([h.d, j.d, sc.d], CUST).length === 0 && j.d.job.customer && j.d.job.customer.name === '', { h: leak(h.d, CUST), j: leak(j.d, CUST), s: leak(sc.d, CUST) });
  const N = require(path.join(BUILD, 'netlify/functions/_lib/subnocust.js'));
  const P = { name: 'Sample Customer — Roof & Kitchen', client: 'Sample Customer', address: '123 Sample St, Memphis, TN 38117' };
  const sc2 = N.scrub({ toSign: [{ title: 'Sub agreement — Sample Customer — Roof' }], url: 'https://x.test/Sample%20Customer.pdf' }, N.list([P]));
  ok('7 "Sample Customer — Roof & Kitchen" → "123 Sample St · Roof & Kitchen"; a paper title with the name baked in shows the address; file links untouched', N.title(P, P, {}, {}) === '123 Sample St · Roof & Kitchen' && sc2.toSign[0].title === 'Sub agreement — 123 Sample St — Roof' && /Sample%20Customer/.test(sc2.url), sc2);
}

/* 6. PM ✖ remove → off the job and off the schedule */
{
  const L = await st({ action: 's-selfjob', op: 'list' });
  const r1 = L.d.requests.find(x => x.id === REQ1.id);
  ok('6 staff list shows Nova Tile on Oakley Family Bath (self-added) with the schedule entry', r1 && r1.status === 'attached' && r1.job.name === 'Oakley Family Bath' && !!r1.entryId, r1);
  const no = await staff({ action: 's-selfjob', op: 'remove', id: REQ1.id }, null);
  const rm = await st({ action: 's-selfjob', op: 'remove', id: REQ1.id }, 'sbiffle@grayco-cs.com');
  resetPA();
  const j = await sub('p-job', { projectId: JOBX.id }, S3), h = await sub('p-home', {}, S3);
  ok('6 not signed in → 401; the PM ✖ removes → the sub no longer has the job', no.st === 401 && rm.st === 200 && j.st === 404 && !(h.d.jobs || []).some(x => x.id === JOBX.id), { no: no.st, rm: rm.d, j: j.st });
  const e = store()[r1.entryId];
  ok('6 … their schedule entry is cancelled (kept, archived — not deleted) and the request is "removed"', e && e.status === 'cancelled' && sjList()[REQ1.id].status === 'removed' && sjList()[REQ1.id].doneBy === 'Sam Biffle', { e, r: sjList()[REQ1.id] });
}
/* 8. patch SUBEST (owner 12/17): "Estimated start → Estimated finish" instead of day by day — same PM-approval rule, a span on the schedule */
{
  const FIN = addDays(MON, 11);
  const r = await sub('p-sched', { projectId: JOB.id, op: 'save', est: true, start: MON, end: FIN, task: 'Hang and finish drywall', crew: 3 });
  const e0 = r.d.entry || {};
  ok('8 a range (est. start → est. finish) is kept as est, every work day in between, waiting for the PM', r.st === 200 && e0.est === true && e0.start === MON && e0.end === FIN && e0.days.length === 10 && e0.appr === 'pending', r.d);
  const noEnd = await sub('p-sched', { projectId: JOB.id, op: 'save', est: true, start: MON, end: '', task: 'Drywall' });
  ok('8 a range needs the estimated finish', noEnd.st === 400 && /estimated finish/i.test(noEnd.d.error || ''), noEnd);
  const b = bells().filter(x => /^📅 Sub scheduled — Zedd Drywall LLC \(est\.\)/.test(x.title));
  ok('8 🔔 the PM / APM / super: "📅 Sub scheduled — Zedd Drywall LLC (est.)" with the dates (est. Mon → Fri), ⚠ same day as Demo Paint Co (the range covers Monday)',
    b.length === 3 && b.every(x => /est\. Mon \d+\/\d+ → Fri \d+\/\d+/.test(x.title) && /Same day as Demo Paint Co/.test(x.body)), bells().map(x => x.title + ' | ' + x.body).slice(-4));
  const a = await st({ action: 's-sched', op: 'approve', id: e0.id });
  const L = await st({ action: 's-sched', op: 'list' }), se = (L.d.entries || []).find(x => x.id === e0.id) || {};
  ok('8 PM ✅ approves → active on the company schedule list, still est, all 10 days (the CRM files them as one group: a span)', a.st === 200 && se.status === 'active' && se.est === true && se.days.length === 10, se);
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok('8 the CRM schedule item reads "📅 Sub scheduled — <company> (est.) — <task>" and the dates "est. … → …"', html.includes("'📅 Sub scheduled — ' + s(e.subName) + (e.est ? ' (est.)' : '') + ' — ' + s(e.task)") && html.includes("if (e.est) return 'est. ' + dShort(e.start) + ' → '"));
  const mv = await sub('p-sched', { projectId: JOB.id, op: 'save', id: e0.id, est: true, start: addDays(MON, 7), end: addDays(FIN, 7), task: 'Hang and finish drywall', crew: 3 });
  const me = (mv.d.entries || []).find(x => x.id === e0.id) || {};
  ok('8 the sub moves the dates → a NEW pending request (the approved range stays until the PM approves the move), the PM is belled again', mv.st === 200 && me.appr === 'approved' && me.start === MON && me.prop && me.prop.est === true && me.prop.start === addDays(MON, 7)
    && bells().filter(x => /\(est\.\)/.test(x.title)).length === 6, { me, n: bells().length });
}
/* 9. r267b (button crawler): a customer whose last name is inside the PM's e-mail — "Pat Sample" + pm.sample@… — the e-mail comes back
   whole (p-home and p-job), while the customer's name is still taken out of the job title */
{
  resetPA();
  const PMX = 'pm.sample@grayco-cs.com';
  KV.users = USERS.map(u => u.name === 'Sam Biffle' ? Object.assign({}, u, { email: PMX }) : u);
  KV.projects = KV.projects.map(p => p.id === JOB.id ? Object.assign({}, p, { client: 'Pat Sample', name: 'Sample Kitchen Remodel' }) : p);
  const h = await sub('p-home', {}), j = await sub('p-job', { projectId: JOB.id });
  const hj = (h.d.jobs || []).find(x => x.id === JOB.id) || {};
  const emails = JSON.stringify([h.d, j.d]).match(/[A-Za-z0-9._%+-]+@grayco-cs\.com/g) || [];
  const pmE = (j.d.pm && j.d.pm.email) || '', hHas = JSON.stringify(h.d).includes(PMX);
  ok('9 the PM e-mail with the customer\'s last name inside ("pm.sample@grayco-cs.com") comes back whole on p-job and p-home (and nowhere is it turned into an address)',
    pmE === PMX && hHas && !/pm\.\d/.test(JSON.stringify([h.d, j.d])) && emails.every(e => !/\s/.test(e)), { pm: j.d.pm, hHas, emails });
  ok('9 …and the customer\'s name is still hidden: the job title is "123 Demo St · Kitchen Remodel", no "Pat Sample" anywhere', hj.name === '123 Demo St · Kitchen Remodel' && j.d.job.name === hj.name && leak([h.d, j.d], ['Pat Sample']).length === 0
    && !/\bSample\b/.test(JSON.stringify([h.d, j.d]).replace(/pm\.sample@grayco-cs\.com/gi, '')), { title: hj.name, leak: leak([h.d, j.d], ['Pat Sample', 'Sample ']) });
  const N = require(path.join(BUILD, 'netlify/functions/_lib/subnocust.js'));
  const L9 = N.list([{ client: 'Pat Sample', address: '77 Sample Ave, Memphis, TN' }]);
  const o9 = N.scrub({ pm: { name: 'Demo PM', email: PMX, phone: '901-555-0100' }, note: 'mail ' + PMX + ' about Sample', mailto: 'mailto:' + PMX, link: 'tel:9015550100', title: 'Sample roof' }, L9);
  ok('9 scrub(): e-mail fields, e-mail addresses in text and mailto: / tel: values are never rewritten; the name in a title still is', o9.pm.email === PMX && o9.note === 'mail ' + PMX + ' about 77 Sample Ave' && o9.mailto === 'mailto:' + PMX && o9.link === 'tel:9015550100' && o9.title === '77 Sample Ave roof', o9);
}
const n = R.filter(Boolean).length;
console.log('\nSUBSCHED_fn ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
