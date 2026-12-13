// test_SCHEDREVIEW.mjs [build-dir] [shot-dir] — patch SCHEDREVIEW (owner 12/13: the scheduling review decisions 1–8). Offline: the REAL
// portal-access.js / _lib/subsched.js / _lib/schedreview.js on an in-memory Supabase, the sub portal (portal.html + portal-app.js) and a CRM
// harness for schedreview.js in Chromium. Made-up data only; no network (Open-Meteo is mocked).
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(250); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
['RESEND_API_KEY', 'VAPID_PUBLIC_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'TWILIO_FROM_SUBS'].forEach(k => delete process.env[k]);
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
let MON = addDays(TODAY, 3); while (wd(MON) !== 1) MON = addDays(MON, 1);
const TUE = addDays(MON, 1), WED = addDays(MON, 2), THU = addDays(MON, 3), TOMORROW = addDays(TODAY, 1);
const PM = 'pm1@grayco-cs.com', OWNER = 'owner1@grayco-cs.com';
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', isSub: true, trade: 'Drywall', lang: 'en' };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', isSub: true, trade: 'Paint' };
const USERS = [{ id: 'u1', name: 'Owner One', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Pat Manager', email: PM, phone: '901-555-0100', role: 'Project Manager', active: true }];
const JOB = { id: 'PZEDD1', name: 'Demo Kitchen Remodel', address: '123 Demo St, Memphis, TN 38117', client: 'Casey Demo', pm: 'Pat Manager', status: 'active', autoPO: 'T501', startDate: addDays(TODAY, -7), endDate: addDays(MON, 14),
  lat: 35.11, lng: -89.9, subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r2', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const ROWS = [
  { id: 'SCHtm', pid: JOB.id, title: 'Hang drywall — kitchen', date: TOMORROW, time: '07:30', subId: SUB.id, vendor: SUB.name, scope: 'company', createdAt: now(), updatedAt: now() },
  { id: 'SCHpaint', pid: JOB.id, title: 'Demo Paint Co — exterior paint', date: TUE, subId: SUB2.id, vendor: SUB2.name, scope: 'company', createdAt: now(), updatedAt: now() },
  { id: 'SCHroof', pid: JOB.id, title: 'Roof tear-off', date: TUE, scope: 'company', createdAt: now(), updatedAt: now() },
  { id: 'SCHdry2', pid: JOB.id, title: '🔨 Zedd Drywall LLC — Tape and mud', date: TUE, subId: SUB.id, vendor: SUB.name, scope: 'company', createdAt: now(), updatedAt: now() }];
let KV, KVAT, T;
function freshDb(){
  KV = { projects: [JOB], vendors: [SUB, SUB2], users: USERS, schedule: ROWS.slice(), gc_sub_portal_settings: {} }; KVAT = {};
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: OWNER, role: 'admin', active: true, name: 'Owner One' }, { email: PM, role: 'staff', active: true, name: 'Pat Manager' }] };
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
const SS = require(path.join(BUILD, 'netlify/functions/_lib/subsched.js'));
const SR = require(path.join(BUILD, 'netlify/functions/_lib/schedreview.js'));
const U = require(path.join(BUILD, 'netlify/functions/_lib/subtxt.js'));
let NET = 0;
const SESS = 'S'.repeat(43), SESS2 = 'Q'.repeat(43), LINK = 'L'.repeat(43), LINK2 = 'K'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() }, { token: LINK2, sub_id: SUB2.id, revoked: false, created_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false },
  { id: sha(SESS2), kind: 'partner', sub_id: SUB2.id, links: [LINK2], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
async function sub(action, body, sess){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': '10.4.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
async function staff(body, email){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + (email || PM) }, body: JSON.stringify(Object.assign({ action: 's-sched' }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const store = () => { const row = T.gc_lead_inbox_kv.find(x => x.key === 'gc_sub_sched'); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return (v && v.list) || {}; };
const cards = () => (Array.isArray(KV.gc_appr_cards) ? KV.gc_appr_cards : []);
const msgs = () => T.gc_portal_msg.map(m => String(m.body || m.text || m.message || ''));
const who = { ok: true, email: PM, name: 'Pat Manager', role: 'Project Manager' };

/* ─── A. sub picks / changes wait for the PM (decision 2) ─── */
let E1;
{
  let r = await sub('p-sched', { projectId: JOB.id, op: 'save', start: MON, end: WED, time: '07:30', task: 'Hang drywall — bath', crew: 2, lang: 'en' });
  E1 = r.d.entry;
  ok('A1 a sub pick is saved as PENDING (the sub sees appr "pending")', r.st === 200 && E1 && E1.appr === 'pending', r.d);
  let L = await staff({ op: 'list' });
  const e = L.d.entries.find(x => x.id === E1.id);
  ok('A2 the CRM list gives it status "pending" (the page files only "active" entries — NOT on the company schedule) and waiting', e && e.status === 'pending' && e.waiting === true, e);
  const c = cards().find(x => x.key === 'card:subsched:' + E1.id + ':1');
  ok('A3 ONE Approvals card for the job\'s PM (kind sub_sched_pick, handler schedreview.js)', c && c.kind === 'sub_sched_pick' && c.pmEmail === PM && c.handler === 'schedreview.js' && c.status === 'waiting' && /picked Hang drywall/.test(c.title), c);
  const td = (KV.gc_office_tasks || []).find(t => t.id === 'subsched_' + E1.id);
  ok('A4 the PM To-Do says it waits for approval', td && /waits for your approval/.test(td.label), td);
  r = await staff({ op: 'confirm', id: E1.id });
  ok('A5 ✅ Confirm before approval is refused (409)', r.st === 409, r);
  /* approve from the Approvals inbox (the card's handler) */
  const h = await SR.onInboxDecision(c, 'approved', who);
  L = await staff({ op: 'list' }); const e2 = L.d.entries.find(x => x.id === E1.id);
  ok('A6 Approve on the card → approved, status "active" (filed on the schedule), Mon–Wed', h && h.ok && e2.status === 'active' && e2.appr === 'approved' && e2.days.join() === [MON, TUE, WED].join(), { h, e2 });
  ok('A7 the sub is told in their portal thread', msgs().some(m => /GrayCo approved "Hang drywall — bath"/.test(m)), msgs());
  /* the sub changes an approved entry → waits; approved days stay */
  r = await sub('p-sched', { projectId: JOB.id, op: 'save', id: E1.id, start: TUE, end: THU, time: '07:30', task: 'Hang drywall — bath', crew: 2 });
  L = await staff({ op: 'list' }); const e3 = L.d.entries.find(x => x.id === E1.id);
  ok('A8 a change of an approved entry: the approved days STAY on the schedule (Mon–Wed, active) and the change waits (prop Tue–Thu)', r.st === 200 && r.d.entry.prop && r.d.entry.prop.start === TUE && e3.status === 'active' && e3.start === MON && e3.waiting === true, { r: r.d.entry, e3 });
  const c2 = cards().find(x => x.key === 'card:subsched:' + E1.id + ':3');
  ok('A9 a new card "asks to move" for the change', c2 && c2.status === 'waiting' && /asks to move/.test(c2.title), cards().map(x => [x.key, x.status, x.title]));
  /* PM declines in 📅 Sub schedules */
  r = await staff({ op: 'decline', id: E1.id, note: 'Tuesday the inspector is there' });
  L = await staff({ op: 'list' }); const e4 = L.d.entries.find(x => x.id === E1.id);
  ok('A10 ✖ Decline (with a note): the change is dropped, the approved Mon–Wed stays; the card is closed; the sub gets the note', r.st === 200 && e4.start === MON && !e4.prop && cards().find(x => x.key === c2.key).status === 'rejected' && msgs().some(m => /inspector is there/.test(m)), { e4, c: cards().find(x => x.key === c2.key) });
  /* a new pick, approved on OTHER days (Move) */
  r = await sub('p-sched', { projectId: JOB.id, op: 'save', start: MON, end: MON, task: 'Patch walls', lang: 'en' });
  const E2 = r.d.entry;
  r = await staff({ op: 'approve', id: E2.id, start: WED, end: THU });
  L = await staff({ op: 'list' }); const e5 = L.d.entries.find(x => x.id === E2.id);
  ok('A11 📅 Move = approve on the PM\'s days (Wed–Thu); the card closes as approved', r.st === 200 && e5.status === 'active' && e5.days.join() === [WED, THU].join() && cards().find(x => x.key === 'card:subsched:' + E2.id + ':1').status === 'approved', { r: r.d, e5 });
  /* a pending pick cancelled by the sub is simply gone (it never was on the schedule) */
  r = await sub('p-sched', { projectId: JOB.id, op: 'save', start: MON, end: MON, task: 'Extra day' }); const E3 = r.d.entry;
  r = await sub('p-sched', { projectId: JOB.id, op: 'cancel', id: E3.id });
  ok('A12 the sub cancels a still-pending pick → cancelled, its card closed', store()[E3.id].status === 'cancelled' && cards().find(x => x.key === 'card:subsched:' + E3.id + ':1').status === 'done', store()[E3.id]);
  /* sub change request (p-sched-req) → card */
  r = await sub('p-sched-req', { projectId: JOB.id, rowId: 'SCHdry2', kind: 'propose', date: THU, reason: 'Material is late', lang: 'en' });
  const cq = cards().find(x => /^card:schedreq:/.test(x.key));
  ok('A13 a sub\'s change request (Propose) is a card too (kind sub_sched_change); the schedule row does not move yet', r.st === 200 && cq && cq.kind === 'sub_sched_change' && cq.handler === 'schedreview.js' && KV.schedule.find(x => x.id === 'SCHdry2').date === TUE, { r: r.d, cq });
  const hq = await SR.onInboxDecision(cq, 'approved', who);
  ok('A14 Approve on that card moves the row (the same staff path) and tells the sub', hq && hq.ok && KV.schedule.find(x => x.id === 'SCHdry2').date === THU, hq);
}

/* ─── B. the sub portal: 📅 Tomorrow notice (decision 5) + 📱 text opt-in (decision 6) ─── */
{
  let r = await sub('p-home', {});
  ok('B1 p-home has "tomorrow": the sub\'s OWN rows for tomorrow (address, no other sub\'s work)', r.st === 200 && r.d.tomorrow && r.d.tomorrow.day === TOMORROW && r.d.tomorrow.items.length === 1 && r.d.tomorrow.items[0].title === 'Hang drywall — kitchen' && /123 Demo St/.test(r.d.tomorrow.items[0].address) && !JSON.stringify(r.d.tomorrow).includes('Paint'), r.d.tomorrow);
  ok('B2 p-home textOpt: off by default; texting not set up', r.d.textOpt && r.d.textOpt.on === false && r.d.textOpt.ready === false, r.d.textOpt);
  r = await sub('p-textopt', { on: true });
  const row = T.gc_lead_inbox_kv.find(x => x.key === U.SETTINGS_KEY); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v);
  ok('B3 the sub turns 📱 "Text me schedule reminders" on → saved as their own choice (gc_sub_texts self)', r.st === 200 && r.d.textOpt.on === true && v.subs[SUB.id].self === true, { r: r.d, v });
  /* the clock: no evening text; the morning check only for an opted-in sub */
  const set = U.settings(v), st = { rows: {} }, data = { projects: [JOB], vendors: [SUB, SUB2], schedule: ROWS };
  const eve = U.due(data, set, st, Date.parse(TODAY + 'T23:30:00Z'));
  ok('B4 no evening text any more (5–6 PM the evening before: nothing due)', !eve.some(d => d.kind === 'evening'), eve);
  const morn = U.due(data, set, st, Date.parse(TOMORROW + 'T12:45:00Z'));
  ok('B5 the morning check is due for the opted-in sub (no staff switch needed)', morn.some(d => d.kind === 'morning' && d.rec.subId === SUB.id), morn);
  const set2 = U.settings({ subs: { [SUB.id]: { on: true } } });
  ok('B6 a sub who did not opt in gets no text even with the old staff switch on', U.due(data, set2, st, Date.parse(TOMORROW + 'T12:45:00Z')).length === 0);
  const txt = fs.readFileSync(path.join(BUILD, 'netlify/functions/sub-texts.js'), 'utf8');
  ok('B7 sub-texts: sends only when Twilio is set up (MC().ready) and quiet hours / data-entry / STOP still apply', /texting \(Twilio\) is not set up/.test(txt) && /quietOk\(d\.kind/.test(txt) && /data-entry mode/.test(txt) && /optout\[d\.rec\.phone\]/.test(txt));
}

/* ─── C. forecast (decision 3) + the weather-day note (decision 4) ─── */
{
  let calls = 0; const mem = {};
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(TODAY, i));
  SR.D.fetch = async (u) => { calls++; ok('C0 the forecast is read from Open-Meteo (free, no key) server side', /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=35\.00/.test(u) && !/key=/i.test(u), u);
    return { ok: true, json: async () => ({ daily: { time: days, weather_code: [0, 95, 61, 0, 3, 71, 0], precipitation_probability_max: [5, 90, 80, 10, 20, 30, 0], precipitation_sum: [0, 1.2, 0.5, 0, 0, 0.1, 0], wind_gusts_10m_max: [10, 40, 20, 38, 12, 15, 10], temperature_2m_max: [60, 70, 65, 62, 58, 33, 55], temperature_2m_min: [40, 55, 50, 45, 39, 25, 38] } }) }; };
  SR.D.kvGet = async k => mem[k] || null; SR.D.kvSet = async (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); return true; };
  const f = await SR.forecast([{ lat: 35.11, lon: -89.9 }]);
  const d = f.points[0].days;
  ok('C1 each day is classed: storm (thunder) · rain (≥ 60 %) · wind (gusts ≥ 35) · snow', f.ok && d[1].kind === 'storm' && d[1].bad && d[2].kind === 'rain' && d[2].bad && d[3].kind === 'wind' && d[5].kind === 'snow' && d[0].bad === false, d.map(x => [x.day, x.kind, x.bad]));
  await SR.forecast([{ lat: 35.12, lon: -89.95 }]);
  ok('C2 cached: a second ask for the same area does not call the service again', calls === 1 && mem[SR.CACHE_KEY], calls);
  /* the note */
  const data = { projects: [JOB], vendors: [SUB, SUB2], users: USERS, schedule: ROWS };
  const b = SR.buildNotes(data, { day: TUE, jobs: [{ pid: JOB.id, moves: [{ id: 'SCHpaint', a: TUE, a2: WED }, { id: 'SCHroof', a: TUE, a2: WED }, { id: 'SCHdry2', a: TUE, a2: WED }] }] });
  const nz = b.notes.find(n => n.to === 'sub' && n.subId === SUB.id), np = b.notes.find(n => n.to === 'sub' && n.subId === SUB2.id), nc = b.notes.find(n => n.to === 'customer');
  ok('C3 ONE note per affected sub — each lists ONLY their own work (never another sub\'s name)', nz && np && /Tape and mud/.test(nz.text) && !/Paint|exterior/i.test(nz.text) && /exterior paint/.test(np.text) && !/Zedd|Tape/.test(np.text), b.notes);
  ok('C4 the customer note: only the work the customer may see, no sub / crew names, no prices', nc && /Roof tear-off moves to/.test(nc.text) && !/Zedd|Demo Paint|\$/.test(nc.text), nc);
  /* approve while data-entry mode is on: subs told, the customer copy HELD; released only once the mode is off and the day is ahead */
  const sent = [], held = { list: [] };
  SR.D.pa = () => ({ deps: async () => ({ data, sched: { msgInsert: async (pid, party, side, by, text) => { sent.push([party, text]); } }, pmOf: () => ({ email: PM }) }) });
  SR.D.kvListUpdate = async (k, fn) => { const r = fn(held.list.slice()); if (r && r.list) held.list = r.list; return { ok: true, list: held.list }; };
  SR.D.core = () => ({ kvListRead: async () => ({ list: held.list }) });
  SR.D.paused = async () => true;
  const card = { key: 'card:wxnote:x', meta: { what: 'wxnote', day: TUE, notes: b.notes } };
  const o = await SR.onInboxDecision(card, 'approved', who);
  ok('C5 PM approves → each sub gets their note; the customer copy is HELD while data-entry mode is on (until Jan 1)', o.subs === 2 && o.held === 1 && o.customers === 0 && !sent.some(x => x[0] === 'c') && held.list.length === 1, { o, sent });
  const o2 = await SR.onInboxDecision({ key: 'card:wxnote:y', meta: { what: 'wxnote', notes: b.notes } }, 'rejected', who);
  ok('C6 rejected → nothing is sent', o2.sent === 0 && sent.length === 2, o2);
  ok('C7 still in data-entry mode → the held copy stays held', (await SR.releaseHeld()).skipped === 'data-entry mode');
  SR.D.paused = async () => false;
  const rel = await SR.releaseHeld();
  ok('C8 data-entry mode off → the held customer copy goes to the customer portal thread once (its day is still ahead)', rel.sent === 1 && sent.some(x => x[0] === 'c' && /Roof tear-off/.test(x[1])) && held.list[0].status === 'sending', { rel, held });
  ok('C9 cust-release (the existing 10-minute clock) runs the release — no new timer', /schedreview\.js'\)\.releaseHeld\(\)/.test(fs.readFileSync(path.join(BUILD, 'netlify/functions/cust-release.js'), 'utf8')));
}

/* ─── D. appointment confirmations (decision 7), Google Calendar (decision 1), automations ─── */
{
  const SJ = require(path.join(BUILD, 'netlify/functions/_lib/srvjobs.js'));
  const isC = SJ._t.isCustomerItem;
  ok('D1 a sub\'s work row is never a customer appointment', isC({ id: 'a', pid: JOB.id, title: 'Zedd Drywall LLC install board', type: 'work', subId: SUB.id, date: TUE }, JOB) === false && isC({ id: 'b', pid: JOB.id, title: 'Estimate walkthrough', type: 'appointment', date: TUE }, JOB) === true);
  const html = SJ._t.apptHtml('appt_confirm', { title: 'Demo Paint Co walkthrough $4,500', date: TUE, type: 'appointment' }, JOB, { name: 'Pat Manager', phone: '901-555-0100' });
  ok('D2 the customer message never shows a price', !/\$\s?4,500/.test(html), html.slice(0, 300));
  const AU = require(path.join(BUILD, 'netlify/functions/_lib/automations.js'));
  ok('D3 ⚡ appt_confirmations: registered, server, OFF by default (the Jan 1 go-live turns it on)', AU.BY.appt_confirmations && AU.BY.appt_confirmations.where === 'server' && AU.BY.appt_confirmations.defaultOn === false && /OFF until data-entry mode ends Jan 1 2027/.test(AU.BY.appt_confirmations.desc) && /'appt_confirmations'/.test(fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/golive.js'), 'utf8')));
  const aq = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/auto-queue.js'), 'utf8');
  ok('D4 then automatic: the server job\'s confirmations send by themselves (customer quiet hours still hold them for 7 AM)', /body\.autoAppt === true && who && who\.server === true\) auto =/.test(aq) && /cqHold/.test(aq));
  ok('D5 ⚡ sub_schedule_texts describes the opt-in rule', AU.BY.sub_schedule_texts.defaultOn === true && /ONLY to a sub who turned/.test(AU.BY.sub_schedule_texts.desc));
  const IX = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok('D6 Google Calendar is one-way: the two-way button is gone, gcal-sync.js removed, the sign-in no longer reads calendars', !/Two-way sync \(enter in Google Calendar/.test(IX) && /data-gc-oneway/.test(IX) && !fs.existsSync(path.join(BUILD, 'netlify/functions/gcal-sync.js')) && !/calendar\.events/.test(fs.readFileSync(path.join(BUILD, 'netlify/functions/gcal-oauth.js'), 'utf8')));
  ok('D7 the page\'s ⚡ rows match the server\'s word for word', ['appt_confirmations', 'sub_schedule_texts'].every(k => { const l = fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/automations.js'), 'utf8').split('\n').find(x => x.startsWith("  ['" + k + "',")); return IX.includes(l); }));
}

/* ─── E. in the browser: the sub portal + the CRM page parts (schedreview.js) ─── */
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [];
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const VP = m => m ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
async function portalCtx(mobile){
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', bypassCSP: true }, VP(mobile)));
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host !== 'portal.test') return r.abort('blockedbyclient');
    const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
    if (fm) {
      if (fm[1] !== 'portal-access') return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
      const resp = await PA.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.5.' + (NET++ % 250) + '.1' }, rq.headers()), body: rq.postData() || '' });
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    if (u.pathname === '/' || u.pathname === '/portal.html') return r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(BUILD, 'portal.html'), 'utf8') });
    const f = path.join(BUILD, decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: '' });
  });
  return ctx;
}
/* a fresh pending pick for the portal + the CRM sheet */
const PEND = (await sub('p-sched', { projectId: JOB.id, op: 'save', start: THU, end: THU, time: '08:00', task: 'Sand and prime', lang: 'en' })).d.entry;
for (const mobile of [false, true]) {
  const C = await portalCtx(mobile), tag = mobile ? 'phone' : 'desktop';
  const P = await C.newPage(); P.on('pageerror', e => errs.push('portal: ' + String(e.message).slice(0, 200)));
  await P.goto('https://portal.test/');
  await P.evaluate(([s]) => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); }, [SESS]);
  await P.reload();
  const tm = await waitFor(() => P.evaluate(() => { const c = document.querySelector('[data-tomorrow]'); return c ? c.innerText : null; }), 30000);
  ok('E1 (' + tag + ') the portal home shows "📅 Tomorrow" with the sub\'s own work (instead of an evening text)', !!tm && /Hang drywall — kitchen/.test(tm) && !/Paint/.test(tm), tm || await P.evaluate(() => document.body.innerText.slice(0, 800)));
  await shot(P, 'schedreview_portal_tomorrow_' + tag);
  await P.click('button[data-tab=sched]');
  const opt = await waitFor(() => P.evaluate(() => { const c = document.getElementById('textOpt'), b = document.getElementById('toOn'); return c && b ? { t: c.innerText, on: b.checked } : null; }), 15000);
  ok('E2 (' + tag + ') the Schedule tab has "📱 Text me schedule reminders"' + (mobile ? ' (off — unticked on the computer just before)' : ' (on — saved earlier; it says texting is not set up yet)'), !!opt && /Text me schedule reminders/.test(opt.t) && (mobile ? opt.on === false : opt.on === true && /not set up yet/.test(opt.t)), opt);
  await P.evaluate(() => document.getElementById('textOpt').scrollIntoView());
  await shot(P, 'schedreview_portal_textopt_' + tag);
  if (!mobile) {
    await P.click('#toOn');
    await waitFor(() => { const row = T.gc_lead_inbox_kv.find(x => x.key === U.SETTINGS_KEY); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return v && v.subs[SUB.id].self === false; }, 8000);
    const row = T.gc_lead_inbox_kv.find(x => x.key === U.SETTINGS_KEY); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v);
    ok('E3 unticking it turns the texts off for this sub', v && v.subs[SUB.id].self !== true, v && v.subs[SUB.id]);
  }
  await P.goto('https://portal.test/#job=' + JOB.id); await P.reload();
  const st = await waitFor(() => P.evaluate(([id]) => { const c = document.getElementById('mySched'); if (!c) return null; const x = [...c.querySelectorAll('[data-ms-state]')].map(e => [e.getAttribute('data-ms-state'), e.textContent]); return x.length ? { x, t: c.innerText } : null; }, [PEND.id]), 30000);
  ok('E4 (' + tag + ') the sub sees their pick as "pending" (waits for the PM), the declined change shows nothing extra', !!st && st.x.some(e => e[0] === 'pending') && /Sand and prime/.test(st.t), st);
  await P.evaluate(() => { const c = document.getElementById('mySched'); if (c) c.scrollIntoView(); });
  await shot(P, 'schedreview_portal_pending_' + tag);
  await C.close();
}

/* the CRM parts on a small harness page (the real schedreview.js; the CRM objects stubbed) */
const WXCALLS = [], NOTEPOSTS = [];
const crmRows = [
  { id: 'R1', pid: JOB.id, title: 'Roof tear-off', date: addDays(TODAY, 1) },
  { id: 'R2', pid: JOB.id, title: 'Hang drywall — kitchen', date: addDays(TODAY, 1) },
  { id: 'R3', pid: JOB.id, title: 'Exterior paint', date: addDays(TODAY, 2) }];
const HARNESS = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial;margin:0;background:#f6f7f9}main{padding:16px}table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #e5e7eb;padding:6px;text-align:left}</style></head><body><main><h1>Schedule</h1>' +
  '<table><thead><tr><th>DATE</th><th>TITLE</th><th>JOB</th></tr></thead><tbody>' + crmRows.map(r => '<tr><td>' + r.date + '</td><td>' + r.title + '</td><td>' + JOB.name + '</td></tr>').join('') + '</tbody></table>' +
  '<div id="gcss-sheet"><div class="gcsub-body"><div data-ss="' + PEND.id + '" style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:12px 0"><b>Zedd Drywall LLC — Sand and prime</b><div data-ss-state="new">New</div><div class="gcsub-cta"><button>✅ Confirm</button></div></div></div></div></main>' +
  '<script>window.__OW=null;window.__REF=0;window._crm={projects:' + JSON.stringify([JOB]) + ',schedule:' + JSON.stringify(crmRows) + '};window.__GC_AUTH__={email:function(){return window.__EMAIL||""}};window.__EMAIL="' + PM + '";' +
  'window._gcSchedPlus={canUse:function(){return true},outdoor:function(t){return /roof|exterior|paint/i.test(t)},openWeather:function(p,d){window.__OW=[p,d]}};' +
  'window._gcSubSched={state:function(){return {entries:[' + JSON.stringify({ id: PEND.id, waiting: true, subName: SUB.name, start: THU, end: THU }) + ']}},refresh:function(){window.__REF++}};</script>' +
  '<script src="/schedreview.js"></script></body></html>';
const SRF = require(path.join(BUILD, 'netlify/functions/sched-review.js'));
for (const mobile of [false, true]) {
  const tag = mobile ? 'phone' : 'desktop';
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, VP(mobile)));
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host !== 'crm.test') return r.abort('blockedbyclient');
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: HARNESS });
    if (u.pathname === '/schedreview.js') return r.fulfill({ path: path.join(BUILD, 'schedreview.js') });
    let b = {}; try { b = JSON.parse(rq.postData() || '{}'); } catch (e) {}
    if (u.pathname === '/.netlify/functions/sched-review') {
      if (b.op === 'weather') { WXCALLS.push(b); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(await SR.forecast(b.points, { force: b.force })) }); }
      if (b.op === 'wxnote') { NOTEPOSTS.push(b); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, card: 'card:wxnote:t', notes: [{ to: 'sub' }, { to: 'customer' }] }) }); }
    }
    if (u.pathname === '/.netlify/functions/portal-access') {
      const resp = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + PM }, body: rq.postData() || '{}' });
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    return r.fulfill({ status: 404, body: '' });
  });
  const P = await ctx.newPage(); P.on('pageerror', e => errs.push('crm: ' + String(e.message).slice(0, 200)));
  const n0 = WXCALLS.length;
  await P.goto('https://crm.test/');
  const card = await waitFor(() => P.evaluate(() => { const c = document.getElementById('gc-wx-card'); return c && c.querySelector('[data-wx-strip]') ? { t: c.innerText, bad: c.querySelectorAll('.d.bad').length, hits: [...c.querySelectorAll('[data-wx-hit]')].map(x => x.getAttribute('data-wx-hit')), sug: c.querySelectorAll('[data-wx-suggest]').length } : null; }), 15000);
  ok('E5 (' + tag + ') Schedule → 🌦 Forecast: 7 days, bad days marked; the roof (storm) is flagged with "Suggest weather day", indoor drywall is not', !!card && card.bad >= 2 && card.hits.includes('R1') && card.hits.includes('R3') && !card.hits.includes('R2') && card.sug >= 1, card);
  const chips = await P.evaluate(() => [...document.querySelectorAll('table .gc-wx-chip')].map(x => x.closest('tr').children[1].textContent));
  ok('E6 (' + tag + ') a weather chip on the outdoor rows in the Schedule list', chips.some(t => /Roof tear-off/.test(t)) && !chips.some(t => /drywall/i.test(t)), chips);
  await shot(P, 'schedreview_crm_forecast_' + tag);
  await sleep(3500);
  ok('E7 (' + tag + ') the forecast is asked ONCE when the Schedule opens — the 1.5 s page tick never calls the cloud', WXCALLS.length - n0 === 1, WXCALLS.length - n0);
  await P.click('[data-wx-suggest]');
  const ow = await P.evaluate(() => window.__OW);
  ok('E8 (' + tag + ') "Suggest weather day" opens the existing weather-day preview for that job and day (a person saves it)', ow && ow[0] === JOB.id && ow[1] === addDays(TODAY, 1), ow);
  if (!mobile) {
    await P.evaluate(([pid, a, a2]) => window.dispatchEvent(new CustomEvent('gc:weatherday', { detail: { day: a, jobs: [{ pid, moves: [{ id: 'R1', t: 'Roof tear-off', a, a2 }] }] } })), [JOB.id, addDays(TODAY, 1), addDays(TODAY, 3)]);
    const toast = await waitFor(() => P.evaluate(() => { const t = document.querySelector('.gc-sr-toast:last-of-type'); return t && /Approvals/.test(t.textContent) ? t.textContent : null; }), 8000);
    ok('E9 after a weather day is saved, ONE note is prepared as an Approvals card ("nothing is sent until the PM approves")', NOTEPOSTS.length === 1 && NOTEPOSTS[0].jobs[0].moves[0].id === 'R1' && /nothing is sent until the PM approves/.test(toast || ''), { NOTEPOSTS, toast });
    /* the remembered view */
    const IX = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
    const hdv = IX.split('\n').find(l => l.startsWith('var HDV = (function(surface'));
    const v = await P.evaluate(([line]) => {
      const first = new Function(line + '; return HDV.v;')();
      new Function(line + '; HDV.v = "all";')();
      const again = new Function(line + '; return HDV.v;')();
      window.__EMAIL = 'office2@grayco-cs.com';
      const other = new Function(line + '; return HDV.v;')();
      window.__EMAIL = '';
      const nobody = new Function(line + '; return HDV.v;')();
      window.__EMAIL = 'pm1@grayco-cs.com';
      return { first, again, other, nobody, raw: localStorage.getItem('gc_schedview_v1') };
    }, [hdv]);
    ok('E10 the schedule view is remembered per person: first time "My schedule", then their last choice; another person keeps their own', v.first === 'me' && v.again === 'all' && v.other === 'me' && v.nobody === 'me' && /pm1@grayco-cs\.com/.test(v.raw), v);
    /* the PM's sub-schedule sheet: Approve / Move / Decline on a waiting pick */
    const acts = await P.evaluate(() => { const b = document.querySelector('[data-sr-acts]'); return b ? [...b.querySelectorAll('button')].map(x => x.textContent) : null; });
    ok('E11 📅 Sub schedules: a waiting pick shows ✅ Approve · 📅 Move · ✖ Decline (instead of Confirm)', acts && acts.some(t => /Approve/.test(t)) && acts.some(t => /Move/.test(t)) && acts.some(t => /Decline/.test(t)) && !(await P.$('.gcsub-cta')), acts);
    await P.evaluate(() => document.getElementById('gcss-sheet').scrollIntoView());
    await shot(P, 'schedreview_crm_subsheet_desktop');
    await P.click('[data-sr=approve]');
    await waitFor(() => P.evaluate(() => window.__REF > 0), 8000);
    ok('E12 ✅ Approve → the pick is approved (goes on the company schedule) and the list refreshes', store()[PEND.id].appr === 'approved' && await P.evaluate(() => window.__REF) > 0, store()[PEND.id]);
  }
  await ctx.close();
}
ok('E13 no page errors (portal + CRM page)', errs.length === 0, errs.slice(0, 6));
await browser.close();
const n = R.filter(Boolean).length;
console.log('\nSCHEDREVIEW ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
