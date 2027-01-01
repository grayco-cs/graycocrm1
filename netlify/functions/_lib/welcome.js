/* ============================================================================
   GrayCo — 👋 CUSTOMER WELCOME + 📅 APPOINTMENT NOTICES (patch WELCOME).   netlify/functions/_lib/welcome.js

   Owner 12/4: a new customer gets ONE welcome (text + e-mail when we have their address): welcome to GrayCo, their portal
   link (https://portal.grayco-cs.com/#t=<token> — never a crm. address) and their PM's name, title, work phone and work
   e-mail. Approved automatic customer message: it still goes through the one send path (smsalert.sendC for texts, the
   Resend fetch for e-mail — both pass _lib/pause.js, so data-entry mode, 🔕 contact switches and STOP all apply).

   WHEN (owner 12/4, the narrowed list): the FIRST of
     1. an appointment set for the customer (any way it reaches the CRM schedule: the schedule, the lead window's 📅 Set
        appointment (texts.js ?sendpm&log nudges at once), lead-text codes, voice scheduling — every 10 minutes the sweep
        reads the schedule)                                                     → welcome + the appointment in ONE message
     2. (patch CUSTTEXT3, owner 12/17) the first photos ADDED to their job (gc_photos dated after the arm time) → welcome
     3. (patch CUSTTEXT3) their estimate / contract SIGNED (a signed portal paper, or contractSignedAt / signedAt after the arm time) → welcome
     4. (patch WELCOMEIN, owner 12/23: "the welcome text should already be made if we put the lead and appointment in our system, PM, office,
        admin, whoever, but sometimes it falls through appointments") a customer lead a PERSON typed in, 10 minutes later → welcome. The
        server makes the job the portal link needs (_lib/entryjob.js). ENTRY_WELCOME_OFF=1 = not for a lead alone (as before 12/23)
   NEVER on a lead that came in by itself (Google, website, e-mail: an admin qualifies it first), on importing, on a stage change (Estimating / Approved / Active …), a project in bidding,
   or a CompanyCam / photos import by itself (owner 12/17: "I don't want to put a lead in … and a weird text come to them because we
   added them"). These three go in data-entry mode too (custquiet meta mainFive — one of "the main 5"), never as an approval card;
   the new-job portal-link e-mail is gone (portal.js sendLink): this welcome is the ONE message with the portal link.
   A job / appointment whose customer has no mobile number and no e-mail waits (CompanyCam jobs arrive with no client): it is
   looked at again on every sweep and goes once a contact is added — only within 7 days of it being created.

   WHO IS NEW: a customer is new when nothing about them in the CRM predates the moment this feature first ran with data-entry
   mode off ("armed"). Customers we already work with never get a surprise welcome. Data-entry mode on → disarmed; when it goes
   off again everything already in the CRM counts as known (no backlog on Jan 1, ever).

   REPEAT CUSTOMERS (welcomed before, or known):
     · homeowner / insurance / mitigation customers: when a NEW job reaches estimating (or an appointment is set for it) →
       one short text "Your new project <job> is in your portal: <link>" — ⚙ admin setting, default ON (admins only change it);
     · GCs, property managers, commercial / business clients: never — the job just appears in their portal;
     · type unknown: nothing is sent; staff see "New-project text not sent — set customer type" with a Send button.
   APPOINTMENTS: every appointment set for a customer → a notice (date, time, address, who is coming: name, title, work phone);
     rescheduled → "updated time"; cancelled by staff → a cancellation notice; 1 hour before → a reminder text (sub-texts-scheduled
     every 15 minutes finds appointments 45–75 minutes out; each once). Reply C / confirm / yes / ok / 👍 → ✓ Confirmed, no
     PM text; anything else → the person coming (else the PM) is texted on their work number at once, and ⚠ Customer replied
     shows on the job's messages and the appointment. Never an automatic reply to the customer (STOP stays with missed-call.js).
   TIMING (patch CUST95, owner 12/23): automatic customer messages go 9 AM–5 PM Central only (custquiet.quiet), else they wait for 9 AM; Saturday / Sunday hold until Monday 9 AM unless the lead /
     job is marked an emergency. The 1-hour reminder and the PM's reply alert follow the appointment / the reply, not these rules.
     Held items wait in this store and go out on the existing scheduled runs (cust-release every 10 minutes) — no browser timers.
   WORDING BY KIND (patch CUSTWELCOME, owner 12/9): the welcome text + e-mail say what THIS customer's portal does for them —
     homeowner · insurance / mitigation / restoration · property manager / landlord / HOA / investor · GC / commercial / business
     (custKind(); unknown → the generic welcome). Only the words change: when, and to whom, is exactly as above.
   DATA-ENTRY MODE EXEMPTION (patch APPTWELCOME, owner 12/10: "once the lead gets made into an appointment from the lead it auto
     sends text to customer with portal link"): while ⏸ data-entry mode is on, ONLY the welcome for a new customer's FIRST
     appointment set from a lead (welcome + the appointment + the portal link in ONE message) goes. Everything else above stays
     held until data-entry mode ends (new-job / estimating welcomes, updated time / cancelled notices, the 1-hour reminder, the
     new-project text, staff "Send welcome"). No backlog: the first paused sweep stamps gc_welcome .apptArm.at and records every
     appointment already on the schedule; only an appointment ADDED after that stamp, still in the future, on a lead, for a
     customer with no other job / earlier lead / earlier appointment / welcome, may send. Imported / data-entry records
     (dataEntry, createdVia invoice-entry, importedHistory, history-only, no-send, QB_ ids) never send. It waits (re-checked each
     sweep) for a mobile / e-mail (7 days, as above) and for the lead's project (the portal link needs one; booking a first
     appointment makes the job, so this is a safety net: 30 minutes after booking with no job → not sent, the reason logged). Quiet hours, weekends, STOP, 🔕, the ⚡ ON/OFF switch and "one welcome per customer ever" all apply. The send is marked
     for _lib/pause.js (custquiet meta apptWelcome) so only that text / e-mail passes. APPT_WELCOME_OFF=1 on Netlify turns the
     exemption off (anything it queued is dropped, never sent later by it).
   GC / COMMERCIAL (patch GCNOTEXT, owner 12/10): never a text from here, and no separate welcome e-mail — every item for a GC /
     commercial customer is held (not sent); their portal link goes only to the company e-mail on file with our bid (send-email.js).
   STORE: gc_kv "gc_welcome" (compare-and-set). Done items older than 30 days and past appointments move to
     gc_kv "gc_welcome_archive_<year>" (archive, never purge).
   ========================================================================== */
'use strict';
const KEY = 'gc_welcome', ARCH = 'gc_welcome_archive_';
const APPT_PASS = { appt: 1, appt_update: 1, appt_cancel: 1 };   /* patch CUSTMSG (owner 12/17): appointment notices are released like the main five (the 1-hour reminder is not) */
const PORTAL = 'https://portal.grayco-cs.com';
const DAY = 86400000, HOUR = 3600000, MIN = 60000;
const PEND_DAYS = 7, KEEP_DONE_DAYS = 30, MISSING_MS = 9 * MIN;
const CONFIRM = /^\s*(c|confirm(ed)?|yes|y|yep|yeah|ok(ay)?|👍|👍🏻|👍🏼|👍🏽|👍🏾|👍🏿|sure|i('| a)?ll be there)\s*[.!]*\s*$/i;
const APPT_WORDS = /appoint|site\s*visit|estimate|inspection|walk\s*-?\s*through|consult|measure|meeting|assessment/i;
const HOME_T = /home|resid|insur|mitig|restor|water|fire|mold|storm|individual|person|private/i;
const BIZ_T = /(^|[^a-z])(gc|pm)([^a-z]|$)|propmgr|general\s*contract|contractor|property|manag|commercial|business|company|corporate|government|municipal|hoa|landlord|investor|builder|developer|church|school/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function tidy(v){ const d = phone10(v); return d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function iso(ms){ return new Date(ms).toISOString(); }
function stamp(v){ if (v == null || v === '') return NaN; if (typeof v === 'number') return v; const t = Date.parse(s(v)); return isFinite(t) ? t : NaN; }
function CQ(){ return require('./custquiet.js'); }
function CA(){ return require('./custall.js'); }
function PEOPLE(){ return require('./people.js'); }
function SA(){ return require('./smsalert.js'); }
function core(){ return require('../portal.js')._core; }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function SH(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }   /* store reads / writes: never a "send" */
async function kvRow(key){
  const e = sbEnv(); if (!e.key) throw new Error('no service key');
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: SH() });
  if (!r.ok) throw new Error('read ' + r.status);
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { v: row ? obj(row.value) : {}, at: row ? s(row.updated_at) : '' };
}
async function kvPut(key, value, at, nowMs){
  const e = sbEnv(), t = iso(nowMs);
  if (!at) {
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: SH({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key, value, updated_at: t }) });
    if (!r.ok) return false; const rows = await r.json().catch(() => null); return !Array.isArray(rows) || rows.length === 1;
  }
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: SH({ Prefer: 'return=representation' }), body: JSON.stringify({ value, updated_at: t }) });
  if (!r.ok) return false; const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1;
}
const _D = {
  now: () => Date.now(),
  read: () => kvRow(KEY),
  cas: (value, at) => kvPut(KEY, value, at, _D.now()),
  archive: async (year, list) => {   /* append (archive, never purge) */
    const k = ARCH + year;
    for (let i = 0; i < 6; i++) { const cur = await kvRow(k); const v = cur.v; v.items = arr(v.items).concat(list); if (await kvPut(k, v, cur.at, _D.now())) return true; }
    return false;
  },
  data: async () => core().kvRead(['projects', 'customers', 'leads', 'schedule', 'users', 'subs', 'vendors' /* who is never a customer (ownPeople) */, 'gc_deleted_projects', 'gc_team_settings', 'gc_photos', 'gc_sign_requests']),   /* CUSTTEXT3: + photos / signatures (welcome events) */
  pause: async () => {   /* real = the flag says on (an unreadable flag also blocks sends, but never disarms) */
    try { const P = require('./pause.js'); const p = await P.isPaused({ fresh: true }); return { paused: !!p, real: !!p && !/cannot be read|not a list|failing closed/i.test(s(P.why())) }; }
    catch (e) { return { paused: true, real: false }; }
  },
  optouts: async () => { try { return await SA()._D.optouts(); } catch (e) { return {}; } },
  consentNo: async ph => { try { return await SA()._D.consentNo(ph); } catch (e) { return false; } },
  /* 🔕 per-person switches (claude/ownerdec _lib/contactpref.js) — used when present on this build */
  contactOff: async (ph, em) => {
    let CP = null; try { CP = require('./contactpref.js'); } catch (e) { return { text: false, email: false }; }
    try { const idx = await CP.load(); return { text: !!(ph && idx && idx.phone && idx.phone[phone10(ph)]), email: !!(em && idx && idx.email && idx.email[low(em)]) }; } catch (e) { return { text: false, email: false }; }
  },
  sendText: async (ph, body, tag, ctx) => SA().sendC(ph, body, tag, ctx),
  /* QUIET6: inside that person's staff quiet hours (an employee from 6 PM, an Owner from 9 PM) it waits for 7 AM (smsalert.staffDirect) */
  staffText: async (ph, body, o) => { o = o || {}; if (!o.email) return SA()._D.send(phone10(ph), body, s(process.env.TWILIO_FROM), 'staff');
    return SA().staffDirect(phone10(ph), body, { email: o.email, text: o.text, link: o.link, from: s(process.env.TWILIO_FROM) || undefined, stKind: o.stKind || undefined }); },
  sendMail: async (msg, tag) => {
    const key = s(process.env.RESEND_API_KEY); if (!key) return { ok: false, why: 'e-mail is not set up' };
    if (/^(1|true)$/i.test(s(process.env.PORTAL_MAIL_OFF))) return { ok: false, why: 'customer e-mail is off (PORTAL_MAIL_OFF)' };
    try { const r = await CQ().run(tag || 'customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(msg) })); return Object.assign({ ok: !!r.ok, status: r.status, held: CQ().heldOf(r) || undefined }, r.ok ? null : { why: (require('./personwall.js').capped(r) || {}).error || undefined }); }
    catch (e) { return { ok: false, why: 'Resend unreachable' }; }
  },
  portalToken: async (pid, by) => core().createFor(pid, by || 'auto: welcome'),
  jobMsg: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); try { return await core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); } catch (e) { return { ok: false }; } },
  comms: async (pid, o) => { if (!pid) return; try { await require('./comms.js').addMessage(pid, o); } catch (e) {} },
  /* ⚡ Automations → "👋 Customer welcome + appointment notices" (default ON — owner-approved); OFF → held, nothing written */
  gate: async () => { try { return await require('./automations.js').gate('customer_welcome'); } catch (e) { return null; } },
  custMsg: (kind, job, data) => require('./custmsg.js').decide(kind, job, data),   /* patch CUSTMSG */
  commercial: async (ph, recs) => { try { return await require('./nocommtext.js').blocks(ph, recs); } catch (e) { return false; } },   /* patch NOCOMMTEXT */
  /* patch APPTREPLY: the schedule row (archive / move — never delete), the move-request list, the staff 🔔 */
  schedArchive: (id, patch) => schedPatch(id, patch),
  schedMove: (id, patch) => schedPatch(id, patch),
  asks: async fn => { const C = core(); if (!fn) { const l = await C.kvListRead('gc_appt_asks'); return l ? l.list : []; } const r = await C.kvListUpdate('gc_appt_asks', l => ({ list: fn(l) })); return r; },
  bell: async (emails, o) => { try { return await require('./stafftext.js').bell(emails, o); } catch (e) { return { added: [] }; } },
  officePhone: () => { try { return s(core().OFFICE_PHONE) || '901-585-0944'; } catch (e) { return '901-585-0944'; } },
  /* patch WELCOMEAUTO: is the customer portal answering? (one HEAD of the portal page, 6 s; a server error or no answer = not live) */
  portalUp: async () => {
    const ac = typeof AbortController === 'function' ? new AbortController() : null, tm = ac ? setTimeout(() => { try { ac.abort(); } catch (e) {} }, 6000) : null;
    try { const r = await rawFetch()(PORTAL + '/', { method: 'HEAD', redirect: 'follow', headers: { 'Cache-Control': 'no-cache' }, signal: ac ? ac.signal : undefined });
      return r && r.status < 500 ? { up: true, status: r.status } : { up: false, status: r && r.status, why: 'the portal answered ' + s(r && r.status) }; }
    catch (e) { return { up: false, why: 'the portal did not answer' }; }
    finally { if (tm) clearTimeout(tm); }
  },
  apprList: async () => { const r = await core().kvListRead(core().AQ_KEY); return r ? arr(r.list) : null; },
  apprUpdate: fn => core().kvListUpdate(core().AQ_KEY, fn)
};
function now(){ return _D.now(); }
async function schedPatch(id, patch){ try { return await core().kvListUpdate('schedule', l => { const i = l.findIndex(r => r && s(r.id) === s(id)); if (i < 0) return null; l[i] = Object.assign({}, l[i], patch, { updatedAt: patch.updatedAt || iso(now()) }); return { list: l, check: l2 => l2.some(r => r && s(r.id) === s(id) && Object.keys(patch).every(k => JSON.stringify(r[k]) === JSON.stringify(patch[k]))) }; }); } catch (e) { return { ok: false }; } }
async function cmAnyOn(){ try { const CM = require('./custmsg.js'); for (const k of ['welcome', 'appt_confirm', 'appt_update', 'appt_cancel', 'appt_reminder', 'newproj']) if (await CM.anyOn(k)) return true; } catch (e) {} return false; }

/* ── the store ── */
function load(v){
  v = obj(v);
  return { armedAt: s(v.armedAt), pausedAt: s(v.pausedAt), base: { jobs: obj(obj(v.base).jobs), appts: obj(obj(v.base).appts) }, pend: obj(v.pend), cust: obj(v.cust),
    appts: obj(v.appts), items: arr(v.items), hints: obj(v.hints), settings: Object.assign({ newProjText: true }, obj(v.settings)), seq: +v.seq || 0,
    apptArm: Object.assign({}, obj(v.apptArm), { at: s(obj(v.apptArm).at), seen: obj(obj(v.apptArm).seen) }),   /* patch APPTWELCOME */
    entryArm: Object.assign({}, obj(v.entryArm), { at: s(obj(v.entryArm).at), last: s(obj(v.entryArm).last), seen: obj(obj(v.entryArm).seen) }),   /* WELCOMEIN */
    leadArm: { at: s(obj(v.leadArm).at), seen: obj(obj(v.leadArm).seen) },   /* patch LEADWELCOME */
    jobArm: { at: s(obj(v.jobArm).at), seen: obj(obj(v.jobArm).seen) } };   /* patch WELCOMEAPPR: job welcomes as cards in data-entry mode */
}
async function readState(){ const r = await _D.read(); return { st: load(r.v), at: r.at }; }
async function change(fn){
  for (let i = 0; i < 8; i++) {
    const cur = await _D.read(), st = load(JSON.parse(JSON.stringify(cur.v || {})));
    const before = JSON.stringify(st), r = fn(st);
    if (r === false || r === undefined || JSON.stringify(st) === before) return { ok: true, unchanged: true, st };   /* nothing new → no write */
    if (await _D.cas(st, cur.at)) return { ok: true, st };
    await new Promise(res => setTimeout(res, 40 + Math.floor(Math.random() * 160)));
  }
  throw new Error('the welcome list was busy');
}
function newId(st, p){ st.seq = (st.seq || 0) + 1; return (p || 'w') + now().toString(36) + '_' + st.seq; }

/* ── Central time: quiet hours, weekends ── */
function parts(ms){ return CQ().parts(ms); }
function quiet(ms){ return CQ().quiet(ms); }   /* patch CUST95: every automatic customer text / e-mail 9 AM–5 PM (custquiet.quiet, the one rule) */
function dow(ms){ const p = parts(ms); return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); }   /* 0 Sun … 6 Sat (Central date) */
function ymdC(ms){ const p = parts(ms); return p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); }
function weekend(ms){ const d = dow(ms); return d === 0 || d === 6; }
function mondayAt9(ms){ const p = parts(ms), d = dow(ms), add = d === 6 ? 2 : d === 0 ? 1 : 0; const t = new Date(Date.UTC(p.y, p.mo - 1, p.d + add)); return CQ().atCentral(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), CQ().END_H); }
/* when an automatic notice may go: now, else 9 AM (outside 9–5), else Monday 9 AM (weekend, not an emergency) */
function sendAt(t, emergency){
  let r = t;
  if (quiet(r)) r = CQ().nextRelease(r);
  if (!emergency && weekend(r)) r = mondayAt9(r);
  return r;
}
/* patch CUSTMSG / CUST95: appointment notices follow the same 9 AM–5 PM window as every automatic customer text (sendAt) */
function apptSendAt(t, emergency){ return sendAt(t, emergency); }
function relAt(kind, t, emergency){ return sendAt(t, emergency); }
function whyHeld(t, at){ return at > t ? (weekend(t) || at - t > 24 * HOUR ? 'weekend — goes Monday from 9 AM' : 'customers get messages 9 AM–5 PM — goes from 9 AM') : ''; }
/* "Tue 12/8 at 10:00 AM" */
function whenLabel(date, time){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(date)); if (!m) return s(date);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  return wd + ' ' + (+m[2]) + '/' + (+m[3]) + (time ? ' at ' + timeLabel(time) : '');
}
function hm(time){
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?\s*m?\.?$/i.exec(s(time));
  if (!m || (!m[2] && !m[3])) return null;
  let h = +m[1]; const mi = m[2] ? +m[2] : 0, ap = low(m[3]);
  if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
  return h >= 0 && h < 24 && mi < 60 ? { h, mi } : null;
}
function timeLabel(time){ const x = hm(time); if (!x) return s(time); const h12 = x.h % 12 || 12; return h12 + ':' + String(x.mi).padStart(2, '0') + ' ' + (x.h < 12 ? 'AM' : 'PM'); }
function startOf(date, time){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(date)); if (!m) return NaN;
  const x = hm(time) || { h: 9, mi: 0 };
  return CQ().atCentral(+m[1], +m[2], +m[3], x.h) + x.mi * MIN;
}

/* ── the CRM's records ── */
function deletedSet(data){ const o = {}; (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(x => { o[s(x && typeof x === 'object' ? x.id : x)] = 1; }); return o; }
function projects(data){ const del = deletedSet(data); return arr(data.projects).filter(p => p && s(p.id) && !p.deleted && !p._deleted && !del[s(p.id)]); }
function stageOf(p){ return low(p.status || p.stage).replace(/[\s-]+/g, '_'); }
function isEstimating(p){ return stageOf(p) === 'estimating'; }
function isGreen(p){ const st = stageOf(p); return /^(approved|approved_sold|sold|active|in_progress|contract_signed.*|signed|won)$/.test(st) || !!(s(p.contractSignedAt) || s(p.signedAt) || p.contractSigned === true); }
function isBidding(p){ return /^(bidding|bid|bid_submitted|lead|new_lead|contacted)$/.test(stageOf(p)); }
/* PHOTOBID (owner 12/23: "Anytime the lead gets put in as photos or appointment it gets a welcome text auto if not already done"): a job still in
   Bidding brings nothing — except the one the phone's 📷 GrayCo Photos button made in the last 48 hours for a customer (never a GC / commercial
   bid). Every older Bidding job, whoever made it, stays skipped. */
const PHOTO_FROM = 'GrayCo Photos (phone Home)', BID_MS = 48 * HOUR;
function photoBid(p, t){ const made = stamp(p && p.createdAt); return s(p && p.createdFrom) === PHOTO_FROM && isFinite(made) && made <= t + 5 * 60e3 && t - made <= BID_MS; }
/* TEXTJOB (owner 12/23: "if I type in a new lead or appointment in my Grayco text … making the job on our system and that should send that
   auto welcome text with portal"): a job _lib/textjob.js made from a staff member's text, in its first 48 hours. The welcome waits 10
   minutes for an appointment texted right after it; with an appointment ahead the appointment brings it (one message). */
const TEXT_WAIT = 10 * MIN;
function textBid(p, t){ const x = stamp(obj(p && p.textJob).at), made = stamp(p && p.createdAt); return s(p && p.createdVia) === 'staff text' && isFinite(x) && isFinite(made) && made <= t + 5 * 60e3 && t - made <= BID_MS; }
function textWaits(data, p, ev, t){ return /^(texted|entered)$/.test(ev.kind) && (t - (ev.kind === 'entered' ? Math.max(ev.at, stamp(p.createdAt) || 0) : ev.at) < TEXT_WAIT || arr(data.schedule).some(r => isApptRow(r) && !rowCancelled(r) && (s(r.pid) === s(p.id) || (!s(r.pid) && s(r.leadId) === s(p.leadId))) && startOf(r.date, r.time) > t)); }
function bidOut(p, t){ return isBidding(p) && !photoBid(p, t) && !textBid(p, t); }
/* WELCOMEIN (owner 12/23: "the welcome text should already be made if we put the lead and appointment in our system, PM, office, admin,
   whoever, but sometimes it falls through appointments"): a lead or an appointment a person puts in brings the ONE welcome — _lib/entryjob.js
   says which records count and makes the job the portal link needs, so no CRM page has to be open. An appointment that is over by the time
   the contact, the signal or 9 AM arrives still brings the welcome, just without the appointment in it. */
function EJ(){ return require('./entryjob.js'); }
function isOld(st, x){ const arm = Date.parse(st.entryArm.at || ''), m = EJ().madeAt(x); return !isFinite(arm) || !isFinite(m) || m < arm || importRec(x); }   /* in the CRM before the rule, or keyed in from old records */
function has(c){ return !!(c && (c.phone || c.email)); }
/* the customer with a way to reach them: the job's, the lead's, else what is typed on the appointment */
function reach(data, job, lead, row){
  const a = job ? customerOf(data, 'job', job) : null; if (has(a)) return a;
  const b = lead && s(lead.id) && !lead.fromTextJob ? customerOf(data, 'lead', lead) : null; if (has(b)) return b;
  if (row) { const k = EJ().rowContact(row); if (k.phone || k.email) { const d = customerOf(data, 'job', Object.assign({}, job || { id: '' }, { client: s(job && job.client) || k.name, clientPhone: k.phone, clientEmail: k.email })); if (has(d)) return d; } }
  return a || b;
}
async function entryStep(t){
  let data; try { data = await _D.data(); } catch (e) { return { data: null }; }
  data = data || {}; if (!(arr(data.projects).length || arr(data.customers).length)) return { data };
  data.projects = projects(data); data.leads = arr(data.leads); data.schedule = SV().keep(data.schedule, arr(data.schedule));
  const st = (await readState()).st, last = Date.parse(st.entryArm.last || '');
  if (!st.entryArm.at || !(t - last < DAY)) { await change(x => { x.entryArm = Object.assign(EJ().armWith(data, t), { last: iso(t) }); x.leadArm = armLeads(data, t); return true; }); return { data, armed: true }; }   /* the first run, or it was switched off for a day: what is there now is known (never a backlog) */
  if (t - last > 6 * HOUR) await change(x => { x.entryArm.last = iso(t); return true; });
  if (!st.leadArm.at) { const c = await change(x => { if (x.leadArm.at) return undefined; x.leadArm = armLeads(data, t); return true; }); st.leadArm = c.st.leadArm; }   /* LEADWELCOME: the first run */
  lateOf(data, st);
  const r = await EJ().step(data, st, t, { stale, customerOf, custKind, importRec, isApptRow, startOf, user: userBy, isPm: u => !!u && PEOPLE().isPm(u), link: schedPatch,
    leadJob: (d, l, row) => leadJob(d, l, row || {}), known: (d, x, c, l, job, row) => !!apptNotNew(d, x, c, l || { id: '' }, job, row || {}) });
  return { data, made: r.made, waiting: r.waiting, error: r.error };
}
/* patch CUSTTEXT3 (owner 12/17: "only once we make an appointment or add photos … automatic only when something happens"): the job
   events that may bring the ONE welcome — the first photos added to the job, or the customer's estimate / contract signed — on / after
   sinceMs. Entering, importing or moving a job to a stage (Estimating, Approved, Active …) is NOT an event. → { kind, at } or null */
function eventOf(data, p, sinceMs, st){
  const pid = s(p && p.id); if (!pid) return null;
  let best = null; const take = (kind, ms) => { if (isFinite(ms) && ms >= sinceMs && (!best || ms < best.at)) best = { kind, at: ms }; };
  arr(data.gc_sign_requests).forEach(q => { if (s(q.pid) !== pid || low(q.status) !== 'signed' || !/estimate|contract|proposal/.test(low(q.kind))) return; take('signed', stamp(obj(q.signed).at || q.signedAt)); });
  take('signed', stamp(p.contractSignedAt)); take('signed', stamp(p.signedAt));
  if (st) { const en = EJ().entryOf(data, p, st); if (en) take('entered', en.at); }   /* WELCOMEIN */
  if (s(p.createdVia) === 'staff text') take('texted', stamp(obj(p.textJob).at));   /* TEXTJOB */
  arr(data.gc_photos).forEach(ph => { if (s(ph.jobId || ph.pid) !== pid || s(ph.source) === 'ccflag' || s(ph.source) === 'marketing' /* patch MKTADDPHOTO: no text because of a marketing picture */ || (ph.shared === false && s(p.createdFrom) !== PHOTO_FROM) || ph.deleted || ph.imported || ph.importedHistory) return; take('photos', stamp(ph.at || ph.createdAt || ph.uploadedAt)); });
  return best;
}
const EV_SAY = { entered: 'new lead put in by staff', texted: 'lead texted in by staff', signed: 'estimate / contract signed', photos: 'first photos on the job' };
function isDead(p){ return /lost|dead|cancel|declin|void|archiv/.test(stageOf(p)); }
function emergencyOf(x){
  x = obj(x); const ex = obj(x.leadExtra);
  return x.emergency === true || x.isEmergency === true || ex.emergency === true || /^emergency$/i.test(s(x.urgency || ex.urgency)) || /emergenc/i.test(s(x.priority)) || /emergenc/i.test(s(x.emergencyType || x.jobFlag));
}
function SV(){ return require('./schedvis.js'); }
/* patch SCHEDHOLD: the appointment is on hold with its job. Nobody is told anything about it (no confirmation, no "cancelled"); what waits goes when it is back */
function heldRow(data, id){ const r = SV().heldIn(data && data.schedule)[s(id)]; return r && !rowCancelled(r) ? r : null; }
function isApptRow(r){
  if (SV().isHeld(r)) return false;
  if (!r || !s(r.id) || r.deleted === true || r._deleted === true || r.internal === true || r.private === true || r.personal === true || /^(mine|private|personal)$/i.test(s(r.scope))) return false;   /* somebody's private appointment is no customer visit, also when it stands on a lead or a job */
  if ((s(r.vendor) || s(r.subId) || s(r.sub)) && !s(r.leadId)) return false;   /* a sub's / crew's day, not a customer appointment */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s(r.date))) return false;
  if (!(s(r.leadId) || s(r.pid))) return false;
  return !!(s(r.apptKind) || r.source === 'sendpm' || r.appointment === true || APPT_WORDS.test(s(r.type) + ' ' + s(r.title) + ' ' + s(r.kind)));
}
function rowCancelled(r){ return r.cancelled === true || r.canceled === true || /cancel/i.test(s(r.status)) || r.deleted === true || r._deleted === true; }
function apptKey(r){ return [s(r.date), s(r.time), low(r.address)].join('|'); }

/* who the customer is on a job / lead (custall's own rules): { id, name, phone, email, cust, cand } */
/* ── patch LEADWELCOME: a homeowner's lead out of the Lead Inbox (entryjob.js bidWhy) is a customer once an appointment is booked on it AFTER this
   rule came (gc_welcome .leadArm: the time of the first run and every appointment there was). No list from before: not when an old one is opened,
   moved or saved again. Until the stamp is written nothing changes. ── */
function armLeads(data, t){ const seen = {}; arr(data.schedule).forEach(r => { if (r && s(r.id) && s(r.leadId)) seen[s(r.id)] = 1; }); return { at: iso(t), seen }; }
function lateOf(data, st){
  const at = Date.parse(st && st.leadArm && st.leadArm.at || ''); if (!isFinite(at)) { delete data.__la; return data; }
  const fresh = r => { const m = EJ().madeAt(r); return !!r && !st.leadArm.seen[s(r.id)] && isFinite(m) && m >= at; };
  const booked = {}; arr(data.schedule).forEach(r => { if (r && s(r.leadId) && isApptRow(r) && !rowCancelled(r) && fresh(r)) booked[s(r.leadId)] = 1; });
  Object.defineProperty(data, '__la', { configurable: true, enumerable: false, value: { fresh, open: l => !!booked[s(l && l.id)] && !importRec(l) && !EJ().bidWhy(l) } }); return data;
}
/* an appointment from before the rule on a lead only this rule makes a customer: nothing goes for it */
function stale(data, lead, row){ return !!(lead && s(lead.id) && s(lead.bidStatus) && row && data.__la && !data.__la.fresh(row) && data.__la.open(lead) && !(CA().from.lead(lead, CA().ctxOf({ users: data.users, projects: data.projects, subs: data.subs, vendors: data.vendors })) || {}).cand); }
/* our own subs, suppliers and staff, by every number and e-mail they have: never a customer welcome */
const OURS = new WeakMap();
function ownPeople(data){ let o = OURS.get(data); if (o && o.n === data.users && o.s === data.subs) return o.set; const P = require('./personwall.js'), set = new Set(); [data.users, data.subs, data.vendors].forEach(l => arr(l).forEach(x => { if (x) P.contactsOf(x).forEach(a => set.add(a)); })); OURS.set(data, { n: data.users, s: data.subs, set }); return set; }
function isOurs(data, l){ const o = ownPeople(data), P = require('./personwall.js'); return l.some(a => a && o.has(P.clean(a))); }
/* a claim's lead can carry the ADJUSTER's number or e-mail where the customer's should be (claim-lead.js writes "Adjuster: name · phone · e-mail" in the notes) */
function adjusterOf(data, rec){
  const l = [rec], id = s(rec && (rec.leadId || rec.fromLeadId)); if (id) { const x = arr(data.leads).find(y => y && s(y.id) === id); if (x) l.push(x); } const o = { ph: [], em: [] };
  l.forEach(x => { const a = obj(x && x.adjuster), t = [s(x.adjusterPhone), s(x.adjusterEmail), s(a.phone), s(a.email)].concat(s(x.notes).split('\n').filter(y => /^\s*adjuster\s*:/i.test(y))).join(' · ');
    (t.match(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g) || []).forEach(y => o.ph.push(phone10(y))); (t.match(/[^\s@·,;<>]+@[^\s@·,;<>]+\.[a-z]{2,}/gi) || []).forEach(y => o.em.push(low(y))); }); return o;
}
/* a lead that is lost, bad, a duplicate, merged, archived, dismissed … (again right before the message goes) */
const LEAD_GONE = /^(lost|dead|deleted|declined|not\s*bidding|no\s*bid|pass(ed)?|archived|cancell?ed|dismissed|merged|spam|sales|blocked|duplicate|bad)$/i;
function leadGone(l){ return !!l && !!(l.deleted || l._deleted || s(l.mergedInto) || l.archived || l.dismissed || l.notBidding || l.noBid || l.spam || /bad$/i.test(s(l.lsaCheck) || s(obj(l.leadExtra).lsaCheck)) || [l.stage, l.status, l.inboxState].some(v => LEAD_GONE.test(s(v)))); }
function customerOf(data, kind, rec){
  const C = CA(), ctx = C.ctxOf({ users: data.users, projects: data.projects, subs: data.subs, vendors: data.vendors });
  let r = (C.from[kind] || (() => ({ skip: 'unknown' })))(rec, ctx);
  if (kind === 'lead' && !r.cand && s(rec && rec.bidStatus) && data.__la && data.__la.open(rec)) r = C.from.lead(Object.assign({}, rec, { bidStatus: '' }), ctx);   /* LEADWELCOME */
  if (!r.cand || r.skip) return null;   /* staff / a sub / a bid lead / junk: not a customer */
  const cand = r.cand, list = arr(data.customers);
  const m = C.match(list, cand);
  const cust = m && m.by !== 'name only' ? m.c : null;
  const adj = adjusterOf(data, rec);
  const phones = [cand.phone, cust && cust.phone, cust && cust.mobile, cust && cust.cell].map(phone10).filter(x => x && adj.ph.indexOf(x) < 0);
  const emails = [cand.email, cust && cust.email].map(low).filter(x => okEmail(x) && adj.em.indexOf(x) < 0);
  if (isOurs(data, phones.concat(emails))) return null;
  return { id: cust ? s(cust.id) : C.idFor(cand), name: s((cust && (cust.name || cust.company)) || cand.name), first: s((cust && cust.firstName) || cand.name || (cust && cust.name)).split(/\s+/)[0],
    phone: phones[0] || '', email: emails[0] || '', phones: Array.from(new Set(phones)), emails: Array.from(new Set(emails)), cust, cand, skip: r.skip || '' };
}
/* homeowner-like ('home'), business ('biz') or '' (unknown) */
function custType(c, job, lead){
  const ty = low(c && c.cust && (c.cust.type || c.cust.customerType || c.cust.clientType || c.cust.category));
  if (ty) { if (BIZ_T.test(ty)) return 'biz'; if (HOME_T.test(ty)) return 'home'; }
  for (const x of [job, lead]) {
    if (!x) continue;
    const ps = low(x.portalStyle); if (ps === 'gc') return 'biz'; if (ps === 'home' || ps === 'homeowner') return 'home';
    if (x.gcJob === true || low(x.hiredBy) === 'gc') return 'biz';
    const jt = low([x.jobType, x.type, x.leadKind, x.category].map(s).join(' '));
    if (x.isInsurance === true || /insur|mitig|restor|water|fire|mold|storm/.test(jt)) return 'home';
    if (/commercial|\bgc\b|general contract|property manag|government|tenant/.test(jt)) return 'biz';
    if (/resid|home/.test(jt)) return 'home';
  }
  return '';
}
/* patch CUSTWELCOME (owner 12/9): the four kinds of customer the welcome is worded for — 'homeowner', 'insurance'
   (insurance / mitigation / restoration), 'pm' (property manager / landlord / HOA / investor), 'gc' (GC / commercial /
   business), or '' (unknown → the generic welcome). It only ever REFINES custType(): homeowner + insurance are 'home',
   pm + gc are 'biz', '' stays '' — so who gets what, and when (the repeat-customer rule included), never changes. */
/* patch PORTALKIND: insurance = claimhelp.js's rule (insuranceType: a person's mark, an insurance-type job, a claim number /
   carrier, a claim record, the mitigation company) — never a word guess (storm / hail / water …). A customer record whose own
   type is insurance / restoration / mitigation (claimhelp's INS_TYPE) also counts. */
function CH(){ try { return require('./claimhelp.js'); } catch (e) { return null; } }
function insRec(x, data){ const H = CH(); try { return !!(H && x && H.insuranceType(x, data || {})); } catch (e) { return false; } }
const PM_T = /propmgr|propert|prop\s*mgmt|landlord|realt|hoa\b|owners?['’]?\s*assoc|investor|rental|apartment|(?<!construction\s)manag/;
function custKind(c, job, lead, data){
  const base = custType(c, job, lead);
  if (!base) return '';
  const cu = (c && c.cust) || {}, ty = low(cu.type || cu.customerType || cu.clientType || cu.category);
  const recs = [job, lead].filter(Boolean);
  const words = [ty, low(c && c.name)].concat(recs.map(x => low([x.customerType, x.clientType, x.hiredBy, x.portalStyle, x.jobType, x.type, x.leadKind, x.category].map(s).join(' ')))).join(' | ');
  if (base === 'biz') return !/general\s*contract|contractor|builder|(^|[^a-z])gc([^a-z]|$)/.test(ty) && (PM_T.test(words) || /(^|[^a-z])pm([^a-z]|$)/.test(ty)) ? 'pm' : 'gc';
  const H = CH();
  if ((H && H.INS_TYPE && H.INS_TYPE.test(ty)) || recs.some(x => insRec(x, data))) return 'insurance';
  return 'homeowner';
}
/* nothing about this customer predates the arming moment → new */
function knownBefore(data, c, armedMs, exceptIds){
  if (!c) return true;
  const ex = exceptIds || {}, armDay = ymdC(armedMs);
  if (c.cust) {
    const t = stamp(c.cust.createdAt || c.cust.savedAtFirst);
    if (isFinite(t)) { if (t < armedMs) return true; }
    else { const d = s(c.cust.created || c.cust.addedDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < armDay) return true; }
  }
  const ids = {}; ids[s(c.id)] = 1; const ph = {}, em = {}; c.phones.forEach(x => { ph[x] = 1; }); c.emails.forEach(x => { em[x] = 1; });
  const mine = r => (s(r.customerId || r.custId) && ids[s(r.customerId || r.custId)]) || [r.clientPhone, r.customerPhone, r.phone, r.contact && r.contact.phone].map(phone10).some(x => x && ph[x]) || [r.clientEmail, r.customerEmail, r.email, r.contact && r.contact.email].map(low).some(x => x && em[x]);
  const old = r => { const t = stamp(r.createdAt || r.created || r.addedAt); return !isFinite(t) || t < armedMs; };
  if (projects(data).some(p => !ex[s(p.id)] && mine(p) && old(p))) return true;
  if (arr(data.leads).some(l => !ex[s(l.id)] && !l.deleted && mine(l) && old(l))) return true;
  return false;
}

/* ── the people on the message (by role and user record, never a name in code) ── */
function cardOf(u, why){
  if (!u) return null;
  const role = s(u.title || u.jobTitle || u.position) || (PEOPLE().isPm(u) ? 'Project Manager' : /estimat/i.test(s(u.role) + ' ' + s(u.profile)) ? 'Estimator' : /office/i.test(s(u.role)) ? 'Office' : s(u.role));
  return { name: s(u.name), title: role, phone: tidy(u.phone || u.workPhone || u.officePhone), email: low(u.workEmail || u.email), userEmail: low(u.email), why: why || '' };
}
function userBy(data, key){ const k = s(key); if (!k) return null; const u = PEOPLE().findUser(data.users, k); return u && PEOPLE().isActive(u) ? u : null; }
function pmOrEst(u){ return !!u && (PEOPLE().isPm(u) || /estimat/i.test([u.role, u.profile, u.title].map(s).join(' '))); }
function officeCard(data){
  const offs = arr(data.users).filter(u => PEOPLE().isActive(u) && /^office/i.test(s(u.role || u.profile)) && !/admin/i.test(s(u.role)));
  const u = offs.find(x => phone10(x.phone || x.workPhone)) || offs[0];
  const c = u ? cardOf(u, 'office') : null;
  return Object.assign({ name: 'GrayCo Office', title: 'Office', phone: tidy(_D.officePhone()), email: 'office@grayco-cs.com', why: 'office' }, c || {}, c && !c.phone ? { phone: tidy(_D.officePhone()) } : {});
}
/* the job's / lead's PM → the person who logged it (PM or estimator) → Office */
function pmCard(data, o){
  o = o || {};
  const job = o.job, lead = o.lead, row = o.row;
  const cands = [];
  if (job) cands.push(s(job.pmEmail), s(job.pm || job.projectManager || job.pmName));
  if (lead) cands.push(s(lead.pmEmail), s(lead.pm), s(obj(lead.sentToPm).toEmail || obj(lead.sentToPm).to), s(lead.assigneeEmail || lead.assignedToEmail), s(lead.assignedTo));
  for (const k of cands) { const u = userBy(data, k); if (u) return cardOf(u, 'pm'); }
  if (job) { try { const senior = PEOPLE().seniorPm(data.users, data.gc_senior_pm); const named = s(job.pm || job.projectManager); if (named && senior && !userBy(data, named)) return cardOf(senior, 'pm'); } catch (e) {} }
  for (const k of [o.byEmail, row && row.assigneeEmail, row && row.byEmail, row && row.by, job && (job.createdByEmail || job.createdBy || job.by), lead && (lead.createdByEmail || lead.createdBy || lead.by)]) {
    const u = userBy(data, k); if (u && pmOrEst(u)) return cardOf(u, 'logged it');
  }
  return officeCard(data);
}
function comingCard(data, row, fallback){
  for (const k of [row && row.assigneeEmail, row && row.assignee, row && row.with]) { const u = userBy(data, k); if (u) return cardOf(u, 'coming'); }
  return fallback;
}

/* ── the words ── */
function samePerson(a, b){ if (!a || !b) return false; if (a === b) return true; const ph = phone10(a.phone); return (!!s(a.name) && low(a.name) === low(b.name)) || (!!low(a.email) && low(a.email) === low(b.email)) || (!!ph && ph === phone10(b.phone)); }
function nameNum(c){ if (!c) return 'GrayCo'; const d = phone10(c.phone), ph = d ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : s(c.phone); return s(c.name) + (ph ? ' (' + ph + ')' : ''); }   /* owner 12/17: "Steven (901-555-0100)" */
function personLine(c, withEmail){ return c.name + (c.title ? ' (' + c.title + ')' : '') + (c.phone ? ', ' + c.phone : '') + (withEmail && c.email ? ', ' + c.email : ''); }
function linkOf(token){ return token ? PORTAL + '/#t=' + token : ''; }
function apptLine(a){ return whenLabel(a.date, a.time) + (a.address ? ' at ' + a.address : ''); }
/* patch CUSTWELCOME: what each kind of customer's portal does for them (the welcome text's one line, the e-mail's list).
   No prices or amounts, ever. */
const WORDS = {
  homeowner: {
    sms: (link, ap) => 'Your project is set up in your GrayCo portal: ' + link + ' — see ' + ap + 'updates, your schedule and photos, sign your estimate and change orders, and pay invoices there.',
    subject: 'your project portal is ready',
    lead: 'Thank you for choosing GrayCo. Your project is set up in your <b>GrayCo portal</b> — one place for everything about your job, on your phone or computer.',
    listT: 'What your portal does for you',
    list: [['📋', 'Project updates and your schedule', 'See where your project stands and when we are coming.'], ['📸', 'Photos', 'Progress photos from the job, as the work goes.'],
      ['✍️', 'Your estimate and contract', 'Read and sign online — no printing, no scanning.'], ['🔁', 'Change orders', 'If something changes, you review and approve or sign it before we do it.'],
      ['💳', 'Invoices', 'See each invoice and pay online.'], ['💬', 'Messages', 'Message your project manager right from the portal.'], ['🗂️', 'Your signed documents', 'Every signed paper stays in one place for you.']]
  },
  insurance: {
    sms: (link, ap) => 'Your project is set up in your GrayCo portal: ' + link + ' — see ' + ap + 'updates, photos, drying reports and claim documents, and sign and pay there. We work with your insurance adjuster.',
    subject: 'your restoration project portal is ready',
    lead: 'We are sorry you are dealing with this — and glad you called GrayCo. Your project is set up in your <b>GrayCo portal</b>, so you can follow the work and your claim paperwork in one place.',
    listT: 'What your portal does for you',
    list: [['📋', 'Project updates and your schedule', 'See where the work stands and when we are coming.'], ['💧', 'Drying and mitigation reports', 'Moisture readings, drying logs and photos as we go.'],
      ['📸', 'Photos', 'Before, during and after photos — the ones your adjuster needs too.'], ['📑', 'Scope and claim documents', 'The scope of work and the papers for your claim, kept together.'],
      ['✍️', 'Estimates, contract and change orders', 'Read, approve and sign online.'], ['💳', 'Invoices', 'See each invoice and pay online.'],
      ['💬', 'Messages', 'Message your project manager right from the portal.'], ['🏁', 'Certificate of completion', 'When the work is done, your certificate of completion is there for you and your insurance company.']],
    boxT: '🤝 Working with your insurance company',
    box: 'We work directly with your insurance company and adjuster on the scope of the work. In general, your insurance pays for the covered, approved work, and you are responsible for your deductible and anything you choose to add that insurance does not cover. Your project manager will go over who pays what with you before the work starts — just ask any time.'
  },
  pm: {
    sms: (link, ap) => 'Your work with GrayCo is in your GrayCo portal: ' + link + ' — see ' + ap + 'status, approvals, invoices and documents for each property, all in one login.',
    subject: 'your property portal is ready',
    lead: 'Thank you for working with GrayCo. Your <b>GrayCo portal</b> keeps every property and every job we do for you in one login.',
    listT: 'What your portal does for you',
    list: [['🏢', 'All your properties, one login', 'Every property and job we do for you, side by side.'], ['🛠️', 'Work orders and status', 'Where each job stands, property by property, with photos.'],
      ['✅', 'Approvals', 'Review and approve estimates and change orders online.'], ['💳', 'Invoices', 'Each invoice by property — see it and pay online.'],
      ['📄', 'W-9 and certificate of insurance', 'Need our W-9 or a COI for your files? Ask your project manager any time.'],
      ['💬', 'Messages', 'Message your project manager right from the portal.']]
  },
  gc: {
    sms: (link, ap) => 'Your project is set up in your GrayCo portal: ' + link + ' — see ' + ap + 'schedule, documents, change orders, pay apps and invoices, lien waivers, and message our PM there.',
    subject: 'your project portal is ready',
    lead: 'Thank you for working with GrayCo. Your <b>GrayCo portal</b> keeps your active projects with us in one place for your team.',
    listT: 'What your portal does for you',
    list: [['🏗️', 'Your active projects', 'Every project we have with you, in one place.'], ['📅', 'Schedule', 'Our schedule and progress on each job.'],
      ['📑', 'Submittals and documents', 'Submittals, plans and project documents, kept together.'], ['🔁', 'Change orders', 'Review, approve and sign change orders online.'],
      ['💳', 'Pay applications and invoices', 'See each pay app and invoice and where it stands.'], ['✍️', 'Signed contracts', 'Your signed contracts and agreements stay there.'],
      ['🧾', 'Lien waivers and COIs', 'Lien waivers and certificates of insurance when you need them.'], ['💬', 'Messages', 'Message our project manager right from the portal.']]
  },
  '': {
    sms: (link, ap) => 'Your project is set up in your GrayCo portal: ' + link + ' — see ' + ap + 'updates, photos, documents to sign and invoices there.',
    subject: '',
    lead: 'Thank you for choosing GrayCo. Your project is set up in your <b>GrayCo portal</b> — one place for everything about your job.',
    listT: 'What your portal does for you',
    list: [['📋', 'Updates and schedule', 'See where your project stands.'], ['📸', 'Photos', 'Photos from the job as the work goes.'],
      ['✍️', 'Documents to sign', 'Estimates, contracts and change orders — sign online.'], ['💳', 'Invoices', 'See each invoice and pay online.'], ['💬', 'Messages', 'Message your project manager right from the portal.']]
  }
};
function compose(kind, o){
  const pm = o.pm, link = o.link, a = o.appt, who = a ? (a.who || pm) : null, job = clip(o.jobName, 50);
  const stop = ' Reply STOP to opt out.';
  if (kind === 'welcome') {
    /* owner 12/17: the person with their number right after the name; the PM named ONCE ("with Steven (901-555-0100), your project manager") */
    const same = !!(a && samePerson(who, pm));
    let t = 'Welcome to GrayCo! ';
    if (a) t += 'Your appointment: ' + apptLine(a) + ' with ' + nameNum(who) + (same ? ', your project manager' : '') + '. Reply C to confirm. ';
    const W = WORDS[o.kind] || WORDS[''];
    t += link ? W.sms(link, a ? 'your appointment, ' : '') + ' ' : 'Your GrayCo portal link comes as soon as your project is set up. ';
    if (!same) t += 'Your project manager is ' + nameNum(pm) + (pm && pm.email ? ', ' + pm.email : '') + '.';
    return t.replace(/\s+$/, '') + stop;
  }
  if (kind === 'appt') return 'GrayCo: your appointment is set for ' + apptLine(a) + '. ' + personLine(who, false) + ' is coming.' + (link && o.newProj ? ' Your new project ' + job + ' is in your portal: ' + link : '') + ' Reply C to confirm.' + stop;
  if (kind === 'appt_update') return 'GrayCo: updated time — your appointment is now ' + apptLine(a) + ' with ' + personLine(who, false) + '. Reply C to confirm.' + stop;
  if (kind === 'appt_cancel') return 'GrayCo: your appointment on ' + apptLine(a) + ' has been cancelled. Questions? Call ' + (who && who.phone ? who.name + ' at ' + who.phone : 'us at ' + tidy(_D.officePhone())) + '.' + stop;
  if (kind === 'newproj') return 'GrayCo: Your new project ' + job + ' is in your portal: ' + link;
  if (kind === 'reminder') return 'Reminder: your GrayCo appointment with ' + (who && who.name ? who.name : 'GrayCo') + ' is at ' + timeLabel(a.time) + ' today at ' + (a.address || 'your property') + '. Reply C to confirm or call ' + (who && who.phone ? who.phone : tidy(_D.officePhone())) + '.';
  return '';
}
function subjectOf(kind, o){
  if (kind === 'welcome') { const w = (WORDS[o.kind] || WORDS['']).subject; return 'Welcome to GrayCo' + (w ? ' — ' + w : '') + (o.jobName ? (w ? ' · ' : ' — ') + clip(o.jobName, 60) : ''); }
  if (kind === 'appt') return 'Your GrayCo appointment — ' + whenLabel(o.appt.date, o.appt.time);
  if (kind === 'appt_update') return 'Updated time: your GrayCo appointment — ' + whenLabel(o.appt.date, o.appt.time);
  if (kind === 'appt_cancel') return 'Cancelled: your GrayCo appointment — ' + whenLabel(o.appt.date, o.appt.time);
  return 'GrayCo';
}
/* the e-mail: the portal e-mails' GrayCo header (logo) and card; the same content as the text */
function logoUrl(){ const v = s(process.env.LOGO_BASE_URL).replace(/\/$/, ''); return (/^https:\/\//.test(v) && !/\/\/crm\./i.test(v) ? v : PORTAL) + '/portal-logo.png'; }
function companyAddr(){ try { return s(require('./brand.js').companyAddress()); } catch (e) { return ''; } }   /* the address of the day (gc-address) */
function mailHtml(kind, o){
  const pm = o.pm, a = o.appt, who = a ? (a.who || pm) : null, row = (k, v) => v ? '<tr><td style="padding:4px 10px 4px 0;color:#55626F;vertical-align:top">' + esc(k) + '</td><td style="padding:4px 0"><b>' + esc(v) + '</b></td></tr>' : '';
  const head = kind === 'welcome' ? 'Welcome to GrayCo!' : kind === 'appt_cancel' ? 'Your appointment has been cancelled' : kind === 'appt_update' ? 'Your appointment has a new time' : 'Your GrayCo appointment';
  let body = '<p style="font-size:15px">Hi ' + esc(o.first || 'there') + ',</p>';
  const W = WORDS[o.kind] || WORDS[''];
  if (kind === 'welcome') body += '<p style="font-size:15px;line-height:1.5">' + (o.link ? W.lead : 'Thank you for choosing GrayCo. Your GrayCo portal link comes as soon as your project is set up.') + '</p>';
  if (a) body += '<table style="font-size:14px;margin:8px 0 12px">' + row('When', whenLabel(a.date, a.time)) + row('Where', a.address) + row('Who is coming', who ? who.name + (who.title ? ' (' + who.title + ')' : '') : '') + row('Phone', who && who.phone) + '</table>' + (kind !== 'appt_cancel' ? '<p style="font-size:14px">Reply C to our text to confirm, or call ' + esc(who && who.phone || tidy(_D.officePhone())) + '.</p>' : '');
  if (o.link && kind !== 'appt_cancel') body += '<p style="text-align:center;margin:22px 0"><a href="' + esc(o.link) + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">Open my GrayCo portal</a></p>';
  if (kind === 'welcome') {   /* patch CUSTWELCOME: what the portal does for this kind of customer */
    body += '<h2 style="margin:18px 0 4px;font-size:17px;color:#14202E">' + esc(W.listT) + '</h2><p style="margin:0 0 4px;font-size:14px;color:#55626F">At <b>portal.grayco-cs.com</b>' + (o.link ? ' — the button above signs you in' : '') + ':</p>'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + W.list.map(x => '<tr><td style="width:30px;vertical-align:top;padding:7px 0;font-size:18px;line-height:22px">' + x[0] + '</td><td style="vertical-align:top;padding:7px 0;font-size:14px;line-height:1.45"><b>' + esc(x[1]) + '</b><br><span style="color:#55626F">' + esc(x[2]) + '</span></td></tr>').join('') + '</table>';
    if (W.box) body += '<div style="background:#FBF3DC;border-left:4px solid #D4A017;border-radius:8px;padding:12px 14px;margin:14px 0 4px"><b style="font-size:15px">' + esc(W.boxT) + '</b><p style="margin:4px 0 0;font-size:14px;line-height:1.5">' + esc(W.box) + '</p></div>';
    body += '<div style="background:#FBF3DC;border-left:4px solid #D4A017;border-radius:8px;padding:12px 14px;margin:14px 0 14px"><b style="font-size:15px">💬 How we reach you</b><p style="margin:4px 0 0;font-size:14px;line-height:1.5">Updates and papers to sign are posted in your portal, and your project manager is a call, text or e-mail away.</p></div>';
  }
  if (kind === 'welcome' && a && samePerson(who, pm)) body += '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">The person coming is your project manager' + (pm.email ? ' · <a href="mailto:' + esc(pm.email) + '">' + esc(pm.email) + '</a>' : '') + '</p>';   /* owner 12/17: named once */
  else if (kind === 'welcome') body += '<p style="font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">Your project manager: <b>' + esc(pm.name) + '</b>' + (pm.title ? ' (' + esc(pm.title) + ')' : '') + (pm.phone ? ' · ' + esc(pm.phone) : '') + (pm.email ? ' · <a href="mailto:' + esc(pm.email) + '">' + esc(pm.email) + '</a>' : '') + '</p>';
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#14202E">' +
    '<div style="background:#0F1D2F;color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;text-align:center">' +
    '<img src="' + esc(logoUrl()) + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto 6px">' +
    '<div style="font-size:18px;font-weight:bold">' + esc(head) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #E2DCCD;border-top:none;padding:20px;border-radius:0 0 12px 12px">' + body +
    '<p style="font-size:13px;color:#55626F">GrayCo Construction Services' + (kind === 'welcome' && companyAddr() ? ' · ' + esc(companyAddr()) : '') + ' · ' + esc(tidy(_D.officePhone())) + '</p></div></div>';
}
const SAY = { welcome: '👋 Welcome', appt: '📅 Appointment notice', appt_update: '📅 Updated-time notice', appt_cancel: '📅 Cancellation notice', newproj: '🆕 New-project text', reminder: '⏰ 1-hour reminder' };

/* ── building an item (its words are made when it goes, so a held one always carries the latest time / PM) ── */
async function linkFor(pid, by){ if (!s(pid)) return ''; try { return linkOf(await _D.portalToken(s(pid), by)); } catch (e) { return ''; } }
function latestJob(data, c, prefer){
  if (prefer) return prefer;
  const ids = {}; ids[s(c.id)] = 1; const ph = {}, em = {}; c.phones.forEach(x => { ph[x] = 1; }); c.emails.forEach(x => { em[x] = 1; });
  const mine = p => ids[s(p.customerId || p.custId)] || [p.clientPhone, p.customerPhone, p.phone].map(phone10).some(x => x && ph[x]) || [p.clientEmail, p.customerEmail, p.email].map(low).some(x => x && em[x]) || (c.name && low(p.client) === low(c.name));
  return projects(data).filter(p => !isDead(p) && mine(p)).sort((a, b) => s(b.createdAt || b.created).localeCompare(s(a.createdAt || a.created)))[0] || null;
}
function custEntry(st, c){
  const e = st.cust[c.id] || (st.cust[c.id] = { id: c.id, jobs: {}, log: [] });
  e.name = c.name || e.name; e.phones = Array.from(new Set(strs(e.phones).concat(c.phones))).slice(0, 6); e.emails = Array.from(new Set(strs(e.emails).concat(c.emails))).slice(0, 6);
  e.jobs = obj(e.jobs); e.log = Array.isArray(e.log) ? e.log : [];
  return e;
}
/* arr() keeps only objects: with it the phone / e-mail match never matched and one customer under two ids got two welcomes (WELCOMEIN) */
function strs(v){ return Array.isArray(v) ? v.map(s).filter(Boolean) : []; }
function custFind(st, o){
  o = o || {};
  if (s(o.custId) && st.cust[s(o.custId)]) return st.cust[s(o.custId)];
  const ph = phone10(o.phone), em = low(o.email);
  return Object.keys(st.cust).map(k => st.cust[k]).find(e => (ph && strs(e.phones).indexOf(ph) >= 0) || (em && strs(e.emails).indexOf(em) >= 0)) || null;
}
function logC(e, what, extra){ e.log = e.log.concat([Object.assign({ at: iso(now()), what }, extra || {})]).slice(-60); }
function queue(st, it){ st.items.push(Object.assign({ id: newId(st, 'wi'), status: 'held', createdAt: iso(now()) }, it)); return st.items[st.items.length - 1]; }

/* ── the sweep (cust-release every 10 minutes, and a nudge right after a 📅 appointment is logged) ── */
async function tick(opts){   /* patch WELCOMEAUTO: + the "Welcome texts" cards / records on ✅ Approvals after every sweep */
  const out = await tick0(opts);
  try { const c = await syncCards(); if (c && (c.added || c.updated || c.cleared)) out.cards = c; } catch (e) { out.cardsError = s(e && e.message); }
  return out;
}
async function tick0(opts){
  opts = opts || {};
  const t = now(), out = { ok: true, queued: [], sent: [] };
  { const h = await _D.gate(); if (h && !(await cmAnyOn())) return Object.assign({ ok: true }, h); }   /* CUSTMSG: a job / PM that turned a notice on keeps it going */
  const ps = await _D.pause();
  if (ps.paused) {
    if (ps.real) await change(st => { if (!st.armedAt && st.pausedAt) return undefined; st.armedAt = ''; st.pausedAt = iso(t); return true; }).catch(() => {});
    out.paused = true; out.why = ps.real ? 'data-entry mode — nothing is sent, nothing waits for later' : 'the data-entry flag cannot be read';
    const pass = ps.real && !apptWelcomeOff();   /* patch APPTWELCOME: the first-appointment welcome keeps going */
    if (ps.real) await skipHeld(apptWelcomeOff() ? 'data-entry mode (APPT_WELCOME_OFF)' : 'data-entry mode', pass).catch(() => {});
    let D0; if (pass) { try { const en = await entryStep(t); D0 = en.data || undefined; if (en.made && en.made.length) out.entryJobs = en.made; } catch (e) { out.entryError = s(e && e.message); } }   /* WELCOMEIN */
    else if (ps.real) await change(st => { if (!st.entryArm.at) return undefined; st.entryArm = { at: '', seen: {} }; return true; }).catch(() => {});
    if (pass) { try { out.jobWelcome = await jobWelcomePaused(t, D0); } catch (e) { out.jobWelcome = { ok: false, error: s(e && e.message) }; } }   /* patch CUSTTEXT3: first photos / signing → the ONE welcome, even in data-entry mode */
    if (pass) { try { out.apptWelcome = await apptWelcomePaused(t, D0); } catch (e) { out.apptWelcome = { ok: false, error: s(e && e.message) }; } }
    if (pass) { try { out.apptNotices = await apptNoticesPaused(t, D0); } catch (e) { out.apptNotices = { ok: false, error: s(e && e.message) }; } }   /* patch CUSTMSG: later / moved / cancelled appointment notices */
    else if (ps.real) {   /* APPT_WELCOME_OFF: what is set meanwhile is "seen" — it never goes later when the switch is removed (no backlog) */
      try { const sch = arr(((await _D.data()) || {}).schedule); await change(st => { if (!st.apptArm.at) return undefined; let n = 0; sch.forEach(r => { if (r && s(r.id) && isApptRow(r) && !st.apptArm.seen[s(r.id)] && !st.appts[s(r.id)]) { st.apptArm.seen[s(r.id)] = 'set while APPT_WELCOME_OFF'; n++; } }); return n ? true : undefined; }); } catch (e) {}
      out.apptWelcome = { off: true, why: 'APPT_WELCOME_OFF' };
    }
    return out;
  }
  let data, jobsWait = 0; try { const en = await entryStep(t); jobsWait = +en.waiting || 0; data = en.data || await _D.data(); if (en.made && en.made.length) out.entryJobs = en.made; } catch (e) { return { ok: false, error: 'the CRM could not be read' }; }   /* WELCOMEIN */
  data = data || {};
  const readable = arr(data.projects).length > 0 || arr(data.customers).length > 0;
  const sched = arr(data.schedule), projs = projects(data), today = ymdC(t);
  /* first run with data-entry off: everything already in the CRM is known — nothing from before goes out */
  const cur = await readState();
  if (!cur.st.armedAt) {
    if (!readable) return { ok: false, error: 'the CRM is empty or unreadable — not arming yet' };
    await change(st => {
      if (st.armedAt) return undefined;
      st.armedAt = iso(t);
      projs.forEach(p => { if (isEstimating(p) || isGreen(p)) st.base.jobs[s(p.id)] = 1; });
      sched.forEach(r => { if (isApptRow(r) && s(r.date) >= ymdC(t - DAY)) st.base.appts[s(r.id)] = 1; });
      st.pend = {};
      st.apptArm = { at: '', seen: {} };   /* patch APPTWELCOME: data-entry mode on again later → a fresh stamp (no backlog) */
      return true;
    });
    out.armed = true;
    return out;
  }
  const armedMs = Date.parse(cur.st.armedAt);
  const leadsById = {}; arr(data.leads).forEach(l => { leadsById[s(l.id)] = l; });
  const jobsById = {}; projs.forEach(p => { jobsById[s(p.id)] = p; });
  const schedById = {}; sched.forEach(r => { if (r && s(r.id)) schedById[s(r.id)] = r; });
  const events = [];
  const st0 = cur.st;
  /* 1. new appointments */
  sched.forEach(r => {
    if (!isApptRow(r) || rowCancelled(r)) return;
    const id = s(r.id); if (st0.base.appts[id] || st0.appts[id]) return;
    if (!jobsById[s(r.pid)] && stale(data, leadsById[s(r.leadId)], r)) return;   /* LEADWELCOME */
    const made = stamp(r.addedAt || r.createdAt || r.created); if (isFinite(made) && made < armedMs) return;
    { const l = !jobsById[s(r.pid)] && s(r.leadId) ? leadsById[s(r.leadId)] : null; if (l && !leadGone(l) && isFinite(made) && (t - made < 3 * MIN || (jobsWait && t - made < 2 * HOUR)) && !EJ().bidWhy(l)) return; }   /* its job is made in the next minutes: the welcome waits for it, the portal link needs one */
    const start = startOf(r.date, r.time), past = !(start > t); if (s(r.date) < today && !(isFinite(made) && start > made - HOUR && t - made < PEND_DAYS * DAY)) return;   /* WELCOMEIN: over by now, but ahead when it was put in */
    events.push({ kind: 'appt', past, key: 'a:' + id, row: r, job: jobsById[s(r.pid)] || null, lead: leadsById[s(r.leadId)] || null, made: isFinite(made) ? made : t });
  });
  /* 2 + 3 (patch CUSTTEXT3): the first photos added to a job, or its estimate / contract signed — after the arm time. A stage alone
     (Estimating, Approved, Active …) brings nothing. */
  projs.forEach(p => {
    const id = s(p.id); if (st0.base.jobs[id] || isDead(p) || importRec(p)) return;
    const ev = eventOf(data, p, armedMs, st0); if (bidOut(p, t) && !(ev && EJ().entryOf(data, p, st0))) return;   /* WELCOMEIN */
    if (!ev || textWaits(data, p, ev, t)) return; const e = ev.kind;
    const made = stamp(p.createdAt || p.created);
    events.push({ kind: e, key: 'j:' + id, job: p, lead: arr(data.leads).find(l => s(l.projectId || l.pid) === id || s(l.id) === s(p.leadId || p.fromLeadId)) || null, made: isFinite(made) ? made : t });
  });
  /* 4. tracked appointments: moved / cancelled */
  const changes = [];
  Object.keys(st0.appts).forEach(id => {
    const a = st0.appts[id]; if (a.status !== 'set' || a.startMs < t - HOUR) return;
    const r = schedById[id];
    if (heldRow(data, id)) { if (a.missingSince) changes.push({ id, kind: 'back' }); return; }   /* SCHEDHOLD */
    if (!r) { if (sched.length && readable) changes.push({ id, kind: 'missing' }); return; }
    if (rowCancelled(r)) { changes.push({ id, kind: 'cancel', row: r }); return; }
    if (a.missingSince) changes.push({ id, kind: 'back' });
    if (apptKey(r) !== a.key) changes.push({ id, kind: 'move', row: r });
  });

  /* decide (pure reads), then one write */
  const plan = [];
  for (const ev of events) {
    const kindRec = ev.lead && !ev.job ? 'lead' : 'job';
    const c = reach(data, ev.job, ev.lead, ev.row);
    const hasContact = !!(c && (c.phone || c.email));
    if (!hasContact) {
      const first = stamp((st0.pend[ev.key] || {}).at) || t, base = Math.min(ev.made || t, first);
      plan.push({ ev, pend: t - base < PEND_DAYS * DAY, first: iso(first), why: c ? 'no mobile or e-mail yet' : 'no customer on it yet' });
      continue;
    }
    if (st0.pend[ev.key]) {   /* it waited for a contact: only within 7 days of being created */
      const base = Math.min(ev.made || t, stamp(st0.pend[ev.key].at) || t);
      if (t - base >= PEND_DAYS * DAY) { plan.push({ ev, pend: false, first: st0.pend[ev.key].at, why: 'contact added after 7 days' }); continue; }
    }
    if (ev.kind !== 'appt' && ev.job && isBidding(ev.job) && custKind(c, ev.job, ev.lead, data) === 'gc') continue;   /* PHOTOBID: a customer's job only, never a commercial bid */
    const except = {}; if (ev.job) except[s(ev.job.id)] = 1; if (ev.lead) except[s(ev.lead.id)] = 1;
    const oldRec = r => { if (!r) return false; const m = stamp(r.createdAt || r.created || r.addedAt); return !isFinite(m) || m < armedMs; };
    const jobNew = !!ev.job && !oldRec(ev.job);
    const known = oldRec(ev.job) || oldRec(ev.lead) || knownBefore(data, c, armedMs, except);
    plan.push({ ev, c, known, jobNew, type: custType(c, ev.job, ev.lead), emergency: emergencyOf(ev.job) || emergencyOf(ev.lead), kindRec });
  }
  if (!plan.length && !changes.length) { await sendDue({ data }).then(r => { out.sent = r; }).catch(e => { out.sendError = s(e && e.message); }); return out; }

  await change(st => {
    if (!st.armedAt) return undefined;
    for (const x of plan) {
      const ev = x.ev, pid = ev.job ? s(ev.job.id) : '';
      if (ev.kind === 'appt' && (st.base.appts[s(ev.row.id)] || st.appts[s(ev.row.id)])) continue;
      if (ev.kind !== 'appt' && st.base.jobs[pid]) continue;
      if (!x.c) {
        if (x.pend) { st.pend[ev.key] = st.pend[ev.key] || { at: x.first, why: x.why, pid, leadId: ev.lead ? s(ev.lead.id) : '' }; }
        else { delete st.pend[ev.key]; if (ev.kind === 'appt') st.base.appts[s(ev.row.id)] = 'nocontact'; else st.base.jobs[pid] = 'nocontact'; }
        continue;
      }
      delete st.pend[ev.key];
      const e = custEntry(st, x.c), welcomed = !!(e.welcome && e.welcome.status !== 'skipped');
      const isNew = !welcomed && !x.known;
      const by = ev.row ? low(ev.row.assigneeEmail || ev.row.byEmail || ev.row.by) : '';
      const ctx = { custId: x.c.id, name: x.c.name, first: x.c.first, phone: x.c.phone, email: x.c.email, pid, leadId: ev.lead ? s(ev.lead.id) : '', jobName: ev.job ? s(ev.job.name || ev.job.address) : '', emergency: !!x.emergency, by };
      const at = sendAt(t, x.emergency);
      if (ev.kind === 'appt') {
        const r = ev.row, aid = s(r.id);
        if (ev.past) {   /* WELCOMEIN: the visit is over — a new customer still gets the one welcome, without it; nobody else gets anything */
          st.base.appts[aid] = 'over'; if (!isNew) continue;
          const it = queue(st, Object.assign({ kind: 'welcome', releaseAt: iso(at), auto: true, via: 'appointment' }, ctx));
          e.welcome = { status: 'held', itemId: it.id, at: iso(t), via: 'appointment', pid, leadId: ctx.leadId }; if (pid) e.jobs[pid] = { at: iso(t), how: 'welcome' };
          logC(e, '👋 Welcome queued (after the appointment of ' + whenLabel(r.date, r.time) + ')'); continue;
        }
        st.appts[aid] = { id: aid, custId: x.c.id, name: x.c.name, phone: x.c.phone, email: x.c.email, pid, leadId: ctx.leadId, date: s(r.date), time: s(r.time), address: s(r.address), key: apptKey(r),
          startMs: startOf(r.date, r.time), hasTime: !!hm(r.time), status: 'set', at: iso(t), emergency: !!x.emergency, assigneeEmail: low(r.assigneeEmail), assignee: s(r.assignee) };
        if (isNew) {
          const it = queue(st, Object.assign({ kind: 'welcome', apptId: aid, releaseAt: iso(at), auto: true }, ctx));
          e.welcome = { status: 'held', itemId: it.id, at: iso(t), via: 'appointment', pid, leadId: ctx.leadId, apptId: aid };
          if (pid) e.jobs[pid] = { at: iso(t), how: 'welcome' };
          logC(e, '👋 Welcome queued (appointment ' + whenLabel(r.date, r.time) + ')' + (at > t ? ' — ' + whyHeld(t, at) : ''));
        } else if (e.welcome && e.welcome.status === 'held' && st.items.some(i => i.id === e.welcome.itemId && i.status === 'held' && !i.apptId)) {
          const w = st.items.find(i => i.id === e.welcome.itemId); w.apptId = aid; if (!w.pid && pid) { w.pid = pid; w.jobName = ctx.jobName; }   /* one message: the waiting welcome carries the appointment */
          if (pid) e.jobs[pid] = e.jobs[pid] || { at: iso(t), how: 'welcome' };
          logC(e, '📅 Appointment ' + whenLabel(r.date, r.time) + ' added to the waiting welcome');
        } else {
          const newJob = pid && x.jobNew && !e.jobs[pid] && !st.base.jobs[pid];
          const announce = newJob && (x.type === 'home' && st.settings.newProjText !== false || e.welcome && e.welcome.noLink);
          if (newJob) { e.jobs[pid] = { at: iso(t), how: announce ? 'appt+newproj' : x.type === 'biz' ? 'portal only (business client)' : x.type ? 'portal only (setting off)' : 'hint' }; if (!x.type && !(e.welcome && e.welcome.noLink)) st.hints[x.c.id] = { pid, job: ctx.jobName, at: iso(t), why: 'set customer type' }; }
          queue(st, Object.assign({ kind: 'appt', apptId: aid, newProj: !!announce, releaseAt: iso(apptSendAt(t, x.emergency)), auto: true }, ctx));
          logC(e, '📅 Appointment notice queued (' + whenLabel(r.date, r.time) + ')' + (at > t ? ' — ' + whyHeld(t, at) : ''));
        }
        continue;
      }
      /* photos / signed (patch CUSTTEXT3) */
      st.base.jobs[pid] = ev.kind;
      if (isNew) {
        const it = queue(st, Object.assign({ kind: 'welcome', releaseAt: iso(at), auto: true, via: ev.kind }, ctx));
        e.welcome = { status: 'held', itemId: it.id, at: iso(t), via: EV_SAY[ev.kind] || ev.kind, pid, leadId: ctx.leadId };
        e.jobs[pid] = { at: iso(t), how: 'welcome' };
        logC(e, '👋 Welcome queued (' + e.welcome.via + ': ' + clip(ctx.jobName, 40) + ')' + (at > t ? ' — ' + whyHeld(t, at) : ''));
        continue;
      }
      if (e.jobs[pid]) continue;
      if (e.welcome && e.welcome.status === 'held') { e.jobs[pid] = { at: iso(t), how: 'welcome' }; continue; }   /* the waiting welcome carries this job's link */
      if (!x.jobNew) { e.jobs[pid] = { at: iso(t), how: 'existing job (no text)' }; continue; }
      if (!(e.welcome && e.welcome.noLink)) { e.jobs[pid] = { at: iso(t), how: ev.kind + ' (no text — welcomed before)' }; continue; }   /* CUSTTEXT3: photos / signing on a later job send nothing (one welcome per customer) */
      if (e.welcome && e.welcome.noLink) {   /* welcomed before they had a project: this one carries the link, whatever the type */
        queue(st, Object.assign({ kind: 'newproj', releaseAt: iso(at), auto: true }, ctx)); e.jobs[pid] = { at: iso(t), how: 'newproj (first link)' }; e.welcome.noLink = false; logC(e, '🆕 New-project text queued: ' + clip(ctx.jobName, 40)); continue;
      }
      if (x.type === 'home') {
        if (st.settings.newProjText === false) { e.jobs[pid] = { at: iso(t), how: 'portal only (setting off)' }; logC(e, '🆕 ' + clip(ctx.jobName, 40) + ' is in their portal (new-project text is off in settings)'); continue; }
        queue(st, Object.assign({ kind: 'newproj', releaseAt: iso(at), auto: true }, ctx)); e.jobs[pid] = { at: iso(t), how: 'newproj' }; logC(e, '🆕 New-project text queued: ' + clip(ctx.jobName, 40) + (at > t ? ' — ' + whyHeld(t, at) : ''));
      } else if (x.type === 'biz') { e.jobs[pid] = { at: iso(t), how: 'portal only (business client)' }; logC(e, '🆕 ' + clip(ctx.jobName, 40) + ' is in their portal (business client: no text)'); }
      else { e.jobs[pid] = { at: iso(t), how: 'hint' }; st.hints[x.c.id] = { pid, job: ctx.jobName, at: iso(t), why: 'set customer type' }; logC(e, '⚠ New-project text not sent — set customer type'); }
    }
    Object.keys(st.pend).forEach(k => { if (t - Date.parse(st.pend[k].at || 0) > (PEND_DAYS + 1) * DAY) delete st.pend[k]; });
    applyChanges(st, changes, t, {});
    return true;
  });
  try { out.sent = await sendDue({ data }); } catch (e) { out.sendError = s(e && e.message); }
  return out;
}

/* tracked appointments moved / cancelled by staff → the updated-time / cancellation notice (patch CUSTMSG: shared by the data-entry
   path, where extra = { pausePass: true } lets exactly these notices through — owner 12/17: they are released like the main five) */
function applyChanges(st, changes, t, extra){
  for (const ch of changes) {
    const a = st.appts[ch.id]; if (!a || a.status !== 'set') continue;
    const held = st.items.find(i => i.apptId === ch.id && i.status === 'held' && /^(welcome|appt|appt_update)$/.test(i.kind));
    const e = st.cust[a.custId] || { log: [] }; e.log = Array.isArray(e.log) ? e.log : [];
    if (ch.kind === 'back') { delete a.missingSince; continue; }
    if (ch.kind === 'missing') { if (!a.missingSince) { a.missingSince = iso(t); continue; } if (t - Date.parse(a.missingSince) < MISSING_MS) continue; }
    if (ch.kind === 'cancel' || ch.kind === 'missing') {
      a.status = 'cancelled'; a.cancelledAt = iso(t);
      if (held && held.kind !== 'welcome') { held.status = 'skipped'; held.doneAt = iso(t); held.result = { why: 'the appointment was cancelled before the notice went' }; }
      else if (!held || held.kind === 'welcome') {
        if (held) held.apptGone = true;   /* the welcome still goes, without the appointment */
        else if (a.notifiedAt) queue(st, Object.assign({ kind: 'appt_cancel', apptId: ch.id, custId: a.custId, name: a.name, phone: a.phone, email: a.email, pid: a.pid, leadId: a.leadId, releaseAt: iso(apptSendAt(t, a.emergency)), auto: true }, extra || {}));
      }
      if (e.id) logC(e, '📅 Appointment cancelled (' + whenLabel(a.date, a.time) + ')');
      continue;
    }
    if (ch.kind === 'move') {
      const r = ch.row; a.date = s(r.date); a.time = s(r.time); a.address = s(r.address); a.key = apptKey(r); a.startMs = startOf(r.date, r.time); a.hasTime = !!hm(r.time); delete a.reminderAt; delete a.confirmedAt; a.assigneeEmail = low(r.assigneeEmail) || a.assigneeEmail; a.assignee = s(r.assignee) || a.assignee;
      if (!held && a.notifiedAt) queue(st, Object.assign({ kind: 'appt_update', apptId: ch.id, custId: a.custId, name: a.name, phone: a.phone, email: a.email, pid: a.pid, leadId: a.leadId, releaseAt: iso(apptSendAt(t, a.emergency)), auto: true }, extra || {}));
      if (e.id) logC(e, '📅 Appointment moved to ' + whenLabel(a.date, a.time) + (held ? ' (the waiting notice carries the new time)' : ''));
    }
  }
}
/* ── patch CUSTMSG (owner 12/17: "appointment confirmations ON … released from the data-entry hold the same way as the main five"):
   in data-entry mode, besides the first-appointment welcome (apptWelcomePaused), these customer-requested, transactional notices go:
     · a LATER appointment (the customer already has their welcome, or is a known customer) → 📅 the appointment confirmation;
     · a tracked appointment moved by staff → 🔁 the updated time; cancelled by staff → ❌ the cancellation notice.
   The same guards as the welcome exemption: only appointments added after the exemption stamp, still in the future, never an imported /
   data-entry record, never a GC / commercial / bid contact, a mobile or e-mail on file. Customer hours (9 AM–5 PM), STOP,
   🔕, once per appointment (st.appts) all apply; the 1-hour reminder stays OFF. The job's / PM's switches decide in deliver(). */
const LATER_WHY = /already on the welcome list|not the first appointment|has another job with us|an earlier lead|a customer from before this lead/;
async function apptNoticesPaused(t, D0){
  const out = { ok: true, queued: 0 };
  const cur = await readState(), st0 = cur.st;
  if (!st0.apptArm.at) return out;
  const armMs = Date.parse(st0.apptArm.at); if (!isFinite(armMs)) return out;
  let data = D0; try { if (!data) data = await _D.data(); } catch (e) { return { ok: false, error: 'the CRM could not be read' }; }
  data = data || {};
  const sched = arr(data.schedule), readable = arr(data.projects).length > 0 || arr(data.customers).length > 0;
  const leadsById = {}; arr(data.leads).forEach(l => { if (l && s(l.id)) leadsById[s(l.id)] = l; });
  const schedById = {}; sched.forEach(r => { if (r && s(r.id)) schedById[s(r.id)] = r; });
  const plan = [];
  for (const r of sched) {
    if (!isApptRow(r) || rowCancelled(r)) continue;
    const aid = s(r.id); if (st0.appts[aid] || st0.base.appts[aid]) continue;
    if (!LATER_WHY.test(s(st0.apptArm.seen[aid]))) continue;
    const made = stamp(r.addedAt || r.createdAt || r.created); if (!isFinite(made) || made < armMs) continue;
    if (!(startOf(r.date, r.time) > t)) continue;
    const lead = s(r.leadId) ? leadsById[s(r.leadId)] || null : null; if (stale(data, lead, r)) continue;
    const job = projects(data).find(p => s(p.id) === s(r.pid) && !isDead(p)) || (lead ? leadJob(data, lead, r) : null);
    if ([r, lead, job].some(importRec)) continue;
    const c = (job ? customerOf(data, 'job', job) : null) || (lead ? customerOf(data, 'lead', lead) : null);
    if (!c || !(c.phone || c.email) || (c.cust && importRec(c.cust))) continue;
    if (custKind(c, job, lead, data) === 'gc') continue;
    plan.push({ r, aid, lead, job, c, emergency: emergencyOf(job) || emergencyOf(lead) || emergencyOf(r) });
  }
  const changes = [];
  Object.keys(st0.appts).forEach(id => {
    const a = st0.appts[id]; if (a.status !== 'set' || a.startMs < t - HOUR) return;
    const r = schedById[id];
    if (heldRow(data, id)) { if (a.missingSince) changes.push({ id, kind: 'back' }); return; }   /* SCHEDHOLD */
    if (!r) { if (sched.length && readable) changes.push({ id, kind: 'missing' }); return; }
    if (rowCancelled(r)) { changes.push({ id, kind: 'cancel', row: r }); return; }
    if (a.missingSince) changes.push({ id, kind: 'back' });
    if (apptKey(r) !== a.key) changes.push({ id, kind: 'move', row: r });
  });
  if (!plan.length && !changes.length) return out;
  await change(st => {
    if (!st.apptArm.at) return undefined;
    for (const x of plan) {
      if (st.appts[x.aid] || st.base.appts[x.aid]) continue;
      const c = x.c, r = x.r, aid = x.aid, pid = x.job ? s(x.job.id) : '';
      const e = custEntry(st, c), at = apptSendAt(t, x.emergency);
      st.appts[aid] = { id: aid, custId: c.id, name: c.name, phone: c.phone, email: c.email, pid, leadId: x.lead ? s(x.lead.id) : '', date: s(r.date), time: s(r.time), address: s(r.address), key: apptKey(r),
        startMs: startOf(r.date, r.time), hasTime: !!hm(r.time), status: 'set', at: iso(t), emergency: !!x.emergency, assigneeEmail: low(r.assigneeEmail), assignee: s(r.assignee), pausePass: true };
      queue(st, { kind: 'appt', apptId: aid, custId: c.id, name: c.name, first: c.first, phone: c.phone, email: c.email, pid, leadId: x.lead ? s(x.lead.id) : '', jobName: x.job ? s(x.job.name || x.job.address) : '',
        emergency: !!x.emergency, by: low(r.assigneeEmail || r.byEmail || r.by), releaseAt: iso(at), auto: true, pausePass: true });
      logC(e, '📅 Appointment confirmation queued (' + whenLabel(r.date, r.time) + ', data-entry mode — owner 12/17)' + (at > t ? ' — ' + whyHeld(t, at) : ''));
      out.queued++;
    }
    applyChanges(st, changes, t, { pausePass: true });
    return true;
  });
  try { out.sent = await sendDue({ data, passOnly: true }); } catch (e) { out.sendError = s(e && e.message); }
  return out;
}
/* ── patch APPTWELCOME (owner 12/10): in data-entry mode, ONLY the welcome for a new customer's first appointment set from a lead ── */
function apptWelcomeOff(){ return /^(1|true|yes|on)$/i.test(s(process.env.APPT_WELCOME_OFF)); }
/* imported / keyed-in-from-old-records: never a customer send */
function importRec(x){
  if (!x || typeof x !== 'object') return false;
  return (!!x.dataEntry && x.dataEntry !== 'false') || !!s(x.dataEnteredAt) || low(x.createdVia) === 'invoice-entry' || x.importedHistory === true || x.historyOnly === true || x.noSend === true || /^QB_/i.test(s(x.id));
}
function mineOf(c){
  const ids = {}; ids[s(c.id)] = 1; const ph = {}, em = {}; c.phones.forEach(x => { ph[x] = 1; }); c.emails.forEach(x => { em[x] = 1; });
  return r => !!((s(r.customerId || r.custId) && ids[s(r.customerId || r.custId)]) || [r.clientPhone, r.customerPhone, r.phone, r.contact && r.contact.phone].map(phone10).some(x => x && ph[x]) || [r.clientEmail, r.customerEmail, r.email, r.contact && r.contact.email].map(low).some(x => x && em[x]));
}
/* the lead's project (the portal link needs one): the row's job, the lead's link, or a job made from the lead */
function leadJob(data, lead, row){
  const ps = projects(data).filter(p => !isDead(p)), by = id => s(id) ? ps.find(p => s(p.id) === s(id)) || null : null;
  return by(row && row.pid) || by(lead.projectId) || by(lead.convertedTo) || by(lead.pid) || ps.find(p => s(p.leadId) === s(lead.id) || s(p.fromLeadId) === s(lead.id)) || null;
}
/* another job of theirs that is itself only a new bid / estimate put in after the rule started */
function newWork(st, p){ return !isOld(st, p) && (isBidding(p) || isEstimating(p)); }
/* '' = a NEW customer and this is their FIRST appointment; else why not */
function apptNotNew(data, st, c, lead, job, row){
  if (st.cust[s(c.id)] || c.phones.some(ph => custFind(st, { phone: ph })) || c.emails.some(em => custFind(st, { email: em }))) return 'already on the welcome list';
  if (Object.keys(st.appts).some(k => st.appts[k] && st.appts[k].custId === c.id)) return 'not the first appointment';
  const rowMs = stamp(row.addedAt || row.createdAt || row.created), leadMs = stamp(lead.createdAt || lead.created || lead.addedAt);
  const ref = isFinite(leadMs) ? Math.min(leadMs, rowMs) : rowMs;
  if (c.cust && s(c.cust.autoFrom) !== 'lead:' + s(lead.id)) {   /* a customer record older than this lead = a customer we already had */
    const ct = stamp(c.cust.createdAt || c.cust.savedAtFirst);
    if (!isOld(st, c.cust)) {}   /* WELCOMEIN: put in after the rule, never welcomed → still new */
    else if (isFinite(ct)) { if (ct < ref - DAY) return 'a customer from before this lead'; }
    else { const d = s(c.cust.created || c.cust.addedDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < ymdC(ref - DAY)) return 'a customer from before this lead'; }
  }
  const mine = mineOf(c), jid = job ? s(job.id) : '', lid = s(lead.id);
  if (projects(data).some(p => s(p.id) !== jid && (!lid || (s(p.leadId) !== lid && s(p.fromLeadId) !== lid)) && mine(p) && !newWork(st, p))) return 'has another job with us';
  if (arr(data.leads).some(l => s(l.id) !== lid && !l.deleted && !l._deleted && !l.mergedInto && mine(l) && !(stamp(l.createdAt || l.created || l.addedAt) >= ref) && isOld(st, l))) return 'an earlier lead';
  if (arr(data.schedule).some(x => x && s(x.id) !== s(row.id) && isApptRow(x) && isOld(st, x) && ((lid && s(x.leadId) === lid) || (jid && s(x.pid) === jid) || (s(x.customerId) && s(x.customerId) === s(c.id))) && !(stamp(x.addedAt || x.createdAt || x.created) > rowMs))) return 'not the first appointment';
  return '';
}
async function apptWelcomePaused(t, D0){
  const out = { ok: true, queued: 0 };
  let data = D0; try { if (!data) data = await _D.data(); } catch (e) { return { ok: false, error: 'the CRM could not be read' }; }
  data = data || {};
  const readable = arr(data.projects).length > 0 || arr(data.customers).length > 0;
  const sched = arr(data.schedule);
  const cur = await readState();
  /* the first paused run: stamp the arm time; everything already on the schedule (or waiting) is "seen" and stays held */
  if (!cur.st.apptArm.at) {
    if (!readable) return { ok: false, error: 'the CRM is empty or unreadable — not arming yet' };
    await change(st => {
      if (st.apptArm.at) return undefined;
      st.apptArm = { at: iso(t), seen: {} };
      sched.forEach(r => { if (r && s(r.id) && (isApptRow(r) || s(r.leadId))) st.apptArm.seen[s(r.id)] = 'on the schedule before'; });
      Object.keys(st.pend).forEach(k => { if (/^a:/.test(k)) st.apptArm.seen[k.slice(2)] = 'waiting before'; });
      return true;
    });
    return Object.assign(out, { armed: true });
  }
  const st0 = cur.st, armMs = Date.parse(st0.apptArm.at);
  if (!isFinite(armMs)) return { ok: false, error: 'the exemption stamp is unreadable' };
  const leadsById = {}; arr(data.leads).forEach(l => { if (l && s(l.id)) leadsById[s(l.id)] = l; });
  const decided = {}, plan = [];
  for (const r of sched) {
    if (!r || !s(r.id)) continue;
    const aid = s(r.id), key = 'a:' + aid, pend = st0.pend[key];
    if (st0.apptArm.seen[aid] || st0.base.appts[aid] || st0.appts[aid]) continue;
    if (pend && !pend.pausePass) continue;   /* waiting from before: stays held */
    if (!isApptRow(r)) continue;
    const skip = why => { decided[aid] = why; };
    if (rowCancelled(r)) { skip('cancelled'); continue; }
    const made = stamp(r.addedAt || r.createdAt || r.created);
    if (!isFinite(made) || made < armMs) { skip('set before the exemption started'); continue; }
    if (!s(r.leadId) && !s(r.pid)) { skip('not on a lead or a job'); continue; }   /* CUSTTEXT3: a first appointment on a job counts too */
    const past = !(startOf(r.date, r.time) > t); if (past && !(startOf(r.date, r.time) > made - HOUR && t - made < PEND_DAYS * DAY)) { skip('the appointment time has passed'); continue; }   /* WELCOMEIN: ahead when it was put in → the welcome still goes, without it */
    /* TEXTJOB: a lead texted in a moment ago is on its job before any CRM page has brought it into the leads list */
    const tj = s(r.leadId) && !leadsById[s(r.leadId)] ? projects(data).find(p => s(p.id) === s(r.pid) && s(p.leadId) === s(r.leadId) && s(p.createdVia) === 'staff text') || null : null;
    const lead = tj ? { id: s(r.leadId), createdAt: s(tj.createdAt), fromTextJob: true } : s(r.leadId) ? leadsById[s(r.leadId)] : { id: '' };
    if (!lead || lead.deleted || lead._deleted || lead.mergedInto) { skip('its lead is gone'); continue; }
    const job = s(lead.id) ? leadJob(data, lead, r) : (projects(data).find(p => s(p.id) === s(r.pid) && !isDead(p)) || null);
    if ([r, lead, job].some(importRec)) { skip('an imported / data-entry record'); continue; }
    if (!job && stale(data, lead, r)) { skip('booked before the Lead Inbox rule'); continue; }   /* LEADWELCOME */
    const c0 = s(lead.id) && !tj ? customerOf(data, 'lead', lead) : null, c = has(c0) ? c0 : reach(data, job, lead, r) || c0;
    if (c && c.cust && importRec(c.cust)) { skip('an imported / data-entry customer'); continue; }
    const nc = stamp(pend && pend.noContactSince), base = Math.min(made, isFinite(nc) ? nc : t);
    if (!(c && (c.phone || c.email))) {
      if (t - base < PEND_DAYS * DAY) plan.push({ pend: true, noContact: true, aid, key, lead, why: c ? 'no mobile or e-mail yet' : 'no customer on it yet' });
      else skip('no mobile or e-mail within 7 days');
      continue;
    }
    if (isFinite(nc) && t - base >= PEND_DAYS * DAY) { skip('contact added after 7 days'); continue; }
    const why = apptNotNew(data, st0, c, lead, job, r); if (why) { skip(why); continue; }
    if (custKind(c, job, lead, data) === 'gc') { skip('GC / commercial: never texted; the portal link goes only with our bid e-mail'); continue; }   /* patch GCNOTEXT */
    if (!job) {   /* owner 12/10: booking a first appointment makes the job. WELCOMEIN: the server makes it (entryStep) — no longer dropped after 30 minutes */
      if (t - made >= PEND_DAYS * DAY) { skip('no job within 7 days — not sent'); continue; }
      plan.push({ pend: true, aid, key, lead, why: 'waiting for the lead\'s project (the portal link needs one)' }); continue;
    }
    plan.push({ aid, key, r, lead, job, c, past, emergency: emergencyOf(job) || emergencyOf(lead) || emergencyOf(r) });
  }
  if (plan.length || Object.keys(decided).length) {
    await change(st => {
      if (!st.apptArm.at) return undefined;
      Object.keys(decided).forEach(aid => { if (!st.apptArm.seen[aid]) st.apptArm.seen[aid] = decided[aid]; const pk = st.pend['a:' + aid]; if (pk && pk.pausePass) delete st.pend['a:' + aid]; });
      for (const x of plan) {
        if (st.apptArm.seen[x.aid] || st.base.appts[x.aid] || st.appts[x.aid]) continue;
        if (st.pend[x.key] && !st.pend[x.key].pausePass) continue;
        if (x.pend) { const p0 = st.pend[x.key] || { at: iso(t), pausePass: true, leadId: s(x.lead.id) }; p0.why = x.why; if (x.noContact && !p0.noContactSince) p0.noContactSince = iso(t); st.pend[x.key] = p0; continue; }
        delete st.pend[x.key];
        const c = x.c, r = x.r, aid = x.aid, pid = s(x.job.id);
        if (apptNotNew(data, st, c, x.lead, x.job, r)) { st.apptArm.seen[aid] = 'already on the welcome list'; continue; }   /* one welcome per customer ever (two rows in one sweep too) */
        const e = custEntry(st, c);
        const ctx = { custId: c.id, name: c.name, first: c.first, phone: c.phone, email: c.email, pid, leadId: s(x.lead.id), jobName: s(x.job.name || x.job.address), emergency: !!x.emergency, by: low(r.assigneeEmail || r.byEmail || r.by) };
        const at = sendAt(t, x.emergency);
        if (!x.past) st.appts[aid] = { id: aid, custId: c.id, name: c.name, phone: c.phone, email: c.email, pid, leadId: ctx.leadId, date: s(r.date), time: s(r.time), address: s(r.address), key: apptKey(r),
          startMs: startOf(r.date, r.time), hasTime: !!hm(r.time), status: 'set', at: iso(t), emergency: !!x.emergency, assigneeEmail: low(r.assigneeEmail), assignee: s(r.assignee), pausePass: true };
        const it = queue(st, Object.assign({ kind: 'welcome', releaseAt: iso(at), auto: true, pausePass: true }, x.past ? { apptOver: true } : { apptId: aid }, ctx));
        e.welcome = { status: 'held', itemId: it.id, at: iso(t), via: 'first appointment from a lead (data-entry mode, owner 12/10)', pid, leadId: ctx.leadId, apptId: aid };
        e.jobs[pid] = { at: iso(t), how: 'welcome' };
        st.apptArm.seen[aid] = 'welcome queued';
        logC(e, '👋 Welcome queued (first appointment ' + whenLabel(r.date, r.time) + ', data-entry mode exemption)' + (at > t ? ' — ' + whyHeld(t, at) : ''));
      }
      return true;
    }).then(r => { out.queued = r && r.st ? r.st.items.filter(i => i.pausePass && i.status === 'held' && i.createdAt === iso(t)).length : 0; });
  }
  try { out.sent = await sendDue({ data, passOnly: true }); } catch (e) { out.sendError = s(e && e.message); }
  return out;
}

/* ── patch WELCOMEAPPR (owner 12/15, answer: "other welcome messages (job moved to estimating …) also become approval cards until Jan 1"):
   while ⏸ data-entry mode is on and before Jan 1, a NEW customer's job that reaches ESTIMATING (or turns green with no welcome yet) makes
   ONE "Welcome to GrayCo" — it goes through the normal send path, so golive turns it into a ✅ Approvals card (meta.welcomeAppr: an admin
   or the office approves; the approval passes data-entry mode once). Never for: a job made before this started (first paused run stamps
   gc_welcome .jobArm.at), an imported / keyed-in / QuickBooks record, a customer we already have (another job, an earlier lead, an older
   customer record, already on the welcome list), a GC / commercial customer, a job whose portal invite card already exists (one card per job). ── */
function waOn(){ try { return !!require('./golive.js').welcomeApprOn(); } catch (e) { return false; } }
function jobOldRec(p){ return importRec(p) || /complete|closed|paid|warranty|archiv|cancel|lost|dead|void/.test(low(p && p.status)); }
function jobNotNew(data, st, c, job){
  if (st.cust[s(c.id)] || c.phones.some(ph => custFind(st, { phone: ph })) || c.emails.some(em => custFind(st, { email: em }))) return 'already on the welcome list';
  const jMs = stamp(job.createdAt || job.created), jid = s(job.id), lid = s(job.leadId || job.fromLeadId);
  if (c.cust && !c.cust.autoAdded) {   /* a record CUSTALL made from this job / lead is not "older" */
    const ct = stamp(c.cust.createdAt || c.cust.savedAtFirst);
    if (isOld(st, c.cust) && (isFinite(ct) ? ct < jMs - DAY : true)) return 'a customer from before this job';
  }
  const mine = mineOf(c);
  if (projects(data).some(p => s(p.id) !== jid && mine(p) && !newWork(st, p))) return 'has another job with us';
  if (arr(data.leads).some(l => s(l.id) !== lid && s(l.projectId || l.pid || l.convertedTo) !== jid && !l.deleted && !l._deleted && !l.mergedInto && mine(l) && !(stamp(l.createdAt || l.created || l.addedAt) >= jMs - DAY) && isOld(st, l))) return 'an earlier lead';
  return '';
}
async function inviteCarded(pid){ try { const r = await core().kvListRead(core().AQ_KEY); return !!(r && arr(r.list).some(x => s(x.id) === 'appr_link_' + s(pid))); } catch (e) { return true; } }   /* unreadable → no card (fail closed) */
async function jobWelcomePaused(t, D0){
  const out = { ok: true, queued: 0 };
  let data = D0; try { if (!data) data = await _D.data(); } catch (e) { return { ok: false, error: 'the CRM could not be read' }; }
  data = data || {};
  const readable = arr(data.projects).length > 0 || arr(data.customers).length > 0;
  const cur = await readState();
  if (!cur.st.jobArm.at) {
    if (!readable) return { ok: false, error: 'the CRM is empty or unreadable — not arming yet' };
    await change(st => { if (st.jobArm.at) return undefined; st.jobArm = { at: iso(t), seen: {} }; projects(data).forEach(p => { st.jobArm.seen[s(p.id)] = 'in the CRM before'; }); return true; });
    return Object.assign(out, { armed: true });
  }
  const st0 = cur.st, armMs = Date.parse(st0.jobArm.at);
  if (!isFinite(armMs)) return { ok: false, error: 'the job-welcome stamp is unreadable' };
  const decided = {}, plan = [];
  for (const p of projects(data)) {
    const pid = s(p.id);
    if (st0.jobArm.seen[pid] || st0.base.jobs[pid]) continue;
    if (isDead(p)) continue;
    const evo = eventOf(data, p, armMs, st0); if (bidOut(p, t) && !(evo && EJ().entryOf(data, p, st0))) continue;   /* WELCOMEIN */
    if (!evo || textWaits(data, p, evo, t)) continue; const ev = evo.kind;   /* patch CUSTTEXT3: first photos / signing only — never a stage */
    const made = stamp(p.createdAt || p.created);
    if (!isFinite(made) || made < armMs) { decided[pid] = 'made before the welcome started'; continue; }
    if (jobOldRec(p)) { decided[pid] = 'an imported / data-entry / finished job'; continue; }
    const lead = arr(data.leads).find(l => s(l.projectId || l.pid || l.convertedTo) === pid || s(l.id) === s(p.leadId || p.fromLeadId)) || null;
    if (lead && importRec(lead)) { decided[pid] = 'an imported / data-entry lead'; continue; }
    const c = reach(data, p, lead, null);
    if (c && c.cust && importRec(c.cust)) { decided[pid] = 'an imported / data-entry customer'; continue; }
    if (!(c && (c.phone || c.email))) { if (t - made >= PEND_DAYS * DAY) decided[pid] = 'no mobile or e-mail within 7 days'; continue; }
    const why = jobNotNew(data, st0, c, p); if (why) { decided[pid] = why; continue; }
    if (custKind(c, p, lead, data) === 'gc') { decided[pid] = 'GC / commercial: the portal link goes only with our bid e-mail'; continue; }
    if (await inviteCarded(pid)) { decided[pid] = 'its portal invite card is already on ✅ Approvals'; continue; }
    plan.push({ pid, p, c, lead, ev, emergency: emergencyOf(p) || emergencyOf(lead) });
  }
  if (plan.length || Object.keys(decided).length) {
    await change(st => {
      if (!st.jobArm.at) return undefined;
      Object.keys(decided).forEach(pid => { if (!st.jobArm.seen[pid]) st.jobArm.seen[pid] = decided[pid]; });
      for (const x of plan) {
        if (st.jobArm.seen[x.pid] || st.base.jobs[x.pid]) continue;
        if (jobNotNew(data, st, x.c, x.p)) { st.jobArm.seen[x.pid] = 'already on the welcome list'; continue; }   /* one welcome per customer ever (two jobs in one sweep too) */
        const e = custEntry(st, x.c);
        const ctx = { custId: x.c.id, name: x.c.name, first: x.c.first, phone: x.c.phone, email: x.c.email, pid: x.pid, leadId: x.lead ? s(x.lead.id) : '', jobName: s(x.p.name || x.p.address), emergency: !!x.emergency, by: '' };
        const at = sendAt(t, x.emergency);
        const it = queue(st, Object.assign({ kind: 'welcome', releaseAt: iso(at), auto: true, via: x.ev, pausePass: true, waJob: true }, ctx));
        e.welcome = { status: 'held', itemId: it.id, at: iso(t), via: (EV_SAY[x.ev] || x.ev) + ' (owner 12/17: goes in data-entry mode too)', pid: x.pid, leadId: ctx.leadId };
        e.jobs[x.pid] = { at: iso(t), how: 'welcome' };
        st.jobArm.seen[x.pid] = 'welcome queued';
        out.queued++;
        logC(e, '👋 Welcome queued (' + (EV_SAY[x.ev] || x.ev) + ': ' + clip(ctx.jobName, 40) + ')' + (at > t ? ' — ' + whyHeld(t, at) : ''));
      }
      return true;
    });
  }
  try { out.sent = await sendDue({ data, passOnly: true }); } catch (e) { out.sendError = s(e && e.message); }
  return out;
}

/* patch NEWONLY: the start day — automatic ones still waiting from before never go. → the list for the office */
async function dropBefore(ms, why){
  const old = i => i.status === 'held' && !(Date.parse(i.createdAt || 0) >= ms), l0 = (await readState()).st.items.some(old); let l = []; if (!l0) return l;
  await change(st => { l = []; st.items.forEach(i => { if (!old(i)) return; const a = i.apptId && st.appts[i.apptId]; l.push({ at: i.createdAt, who: [s(i.name).slice(0, 50), phone10(i.phone) ? tidy(i.phone) : ''].filter(Boolean).join(' '), what: (SAY[i.kind] || i.kind) + (a && a.date ? ' · appointment ' + whenLabel(a.date, a.time) : '') }); i.status = 'skipped'; i.doneAt = iso(now()); i.result = { why }; const e = st.cust[i.custId]; if (e && e.welcome && e.welcome.itemId === i.id) e.welcome.status = 'skipped'; }); return l.length ? true : undefined; });
  return l;
}
/* data-entry mode: anything still waiting is dropped (never a backlog for later) */
async function skipHeld(why, keepPass){
  const wa = waOn();
  return change(st => { let n = 0; st.items.forEach(i => { if (i.status === 'held' && !(keepPass && i.pausePass)) { i.status = 'skipped'; i.doneAt = iso(now()); i.result = { why }; n++; const e = st.cust[i.custId]; if (e && e.welcome && e.welcome.itemId === i.id) e.welcome.status = 'skipped'; } }); return n ? true : undefined; });
}

/* ── sending what is due ── */
function whoIds(i){ const o = []; if (phone10(i.phone)) o.push('t:' + phone10(i.phone)); if (low(i.email)) o.push('e:' + low(i.email)); if (s(i.custId)) o.push('c:' + s(i.custId)); if (s(i.pid)) o.push('p:' + s(i.pid)); return o; }   /* custquiet's own names for a customer */
/* patch PERSONWALL: an appointment notice that cannot go today (one automatic message a day) → an office To-Do at once, once per notice */
async function callTodo(i, a, at, why){
  const who = clip(s(i.name) || 'the customer', 60), when = a ? whenLabel(a.date, a.time) : '';
  const what = i.kind === 'appt_cancel' ? 'the appointment' + (when ? ' on ' + when : '') + ' is cancelled' : i.kind === 'appt_update' ? 'the appointment changed to ' + (when || 'a new time') : 'they have an appointment' + (when ? ' on ' + when : '');
  try { return await core().officeTodo('appt_call_' + i.id, '📞 Call ' + who + ': ' + what + '. They did not get a message.', (at ? 'Customers get one automatic message a day, and today\'s already went. This one goes by itself ' + whenLabel(ymdC(at), hhmm(at)) + ', if it is still true then.' : 'It will not be sent by itself: ' + s(why) + '.') + (phone10(i.phone) ? ' Phone: ' + tidy(i.phone) + '.' : ''), { kind: 'appt_notice', pid: s(i.pid) }); } catch (e) { return false; }
}
/* the text / e-mail service did not take the welcome: nobody tries again by itself, the office gets ONE To-Do (closed when a welcome goes) */
async function welcomeTodo(i, r){
  try { return await core().officeTodo('welcome_failed_' + s(i.custId || i.id), '👋 The welcome text to ' + clip(s(i.name) || 'the customer', 60) + " didn't go out. Press Send welcome", 'Open the customer and press 👋 Send welcome. Why: ' + clip(s(r && r.why) || 'the text and e-mail service did not answer', 160) + '.' + (phone10(i.phone) ? ' Phone: ' + tidy(i.phone) + '.' : ''), { kind: 'welcome_failed', pid: s(i.pid) }); } catch (e) { return false; }
}
/* the notice went after all: its "call them" To-Do is done */
async function calledDone(id){ try { await core().kvListUpdate('gc_office_tasks', l => { const x = l.find(y => y && s(y.id) === id); if (!x || x.done) return null; x.done = true; x.doneAt = x.updatedAt = iso(now()); x.doneBy = 'GrayCo (automatic): the message went'; return { list: l, check: l2 => l2.some(y => y && s(y.id) === id && y.done) }; }); } catch (e) {} }
async function sendDue(o){
  o = o || {};
  const t = now(), claim = 'c' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  let claimed = [];
  /* patch CUST95 (owner 12/23: no mass texts, "I don't want to do it too many times"): ONE automatic welcome / notice per run, and only
     when the customer has room today (custquiet.slot — 1 a day, 3 a week over every automatic message, some minutes between two) */
  let pick = '', later = {}, callNow = '', waits = [];
  /* SCHEDHOLD: a notice about an appointment on hold with its job keeps waiting (never claimed, never in the way of another customer) */
  let D1 = o.data || null, held = {};
  try { if ((await readState()).st.items.some(i => i.status === 'held' && i.auto && i.apptId && Date.parse(i.releaseAt || 0) <= t)) { if (!D1) D1 = await _D.data(); held = SV().heldIn(D1 && D1.schedule); } } catch (e) {}
  const onHold = (i, st) => { const a = st.appts[i.apptId], r = i.auto && !/^(appt_cancel|reminder)$/.test(i.kind) && i.apptId ? held[s(i.apptId)] : null; return !!(r && a && a.startMs > t && !rowCancelled(r)); };
  if (!CQ().off()) { try {
    const st0 = (await readState()).st, startOfIt = i => { const a = i.apptId && st0.appts[i.apptId]; return a && a.startMs ? a.startMs : Infinity; };
    const cand = st0.items.filter(i => i.status === 'held' && i.auto && i.kind !== 'reminder' && !(o.passOnly && !i.pausePass) && !onHold(i, st0) && Date.parse(i.releaseAt || 0) <= t).sort((a, b) => startOfIt(a) - startOfIt(b) || s(a.createdAt).localeCompare(s(b.createdAt)));
    for (const i of cand) { const r = await CQ().slot({ peek: true, auto: true, key: i.kind + ':' + i.id, who: whoIds(i) }); if (r.ok) { pick = i.id; break; } if (r.why === 'gap' || r.why === 'hours') break;
      if (/^appt/.test(i.kind) && startOfIt(i) <= r.at) { pick = callNow = i.id; break; }   /* today's one message is used and the appointment comes first: the office calls instead */
      later[i.id] = iso(r.at); if (/^appt/.test(i.kind)) waits.push({ i, a: st0.appts[i.apptId] || null, at: r.at }); }
  } catch (e) { pick = ''; } } else pick = '*';
  for (const w of waits) await callTodo(w.i, w.a, w.at);   /* PERSONWALL: the office calls at once, not only when the notice is lost */
  await change(st => {
    let ch = false;
    st.items.forEach(i => {
      if (i.status === 'sending' && t - Date.parse(i.claimAt || 0) > 10 * MIN) { i.status = 'failed'; i.doneAt = iso(t); i.result = { why: 'stopped while sending — not sent again' }; ch = true; }
      if (i.status === 'held' && onHold(i, st)) return;   /* SCHEDHOLD */
      if (i.status === 'held' && o.passOnly && !i.pausePass) return;   /* patch APPTWELCOME: data-entry mode — only the exempt welcome */
      if (i.status === 'held' && (i.pausePass || APPT_PASS[i.kind]) && Date.parse(i.releaseAt || 0) <= t && relAt(i.kind, t, i.emergency) > t) { i.releaseAt = iso(relAt(i.kind, t, i.emergency)); ch = true; return; }   /* CUSTMSG: appointment notices 9 AM–5 PM */   /* a late sweep in quiet hours / a weekend: wait again */
      if (i.status === 'held' && i.auto && i.kind !== 'reminder' && pick !== '*' && i.id !== pick) { if (later[i.id] && Date.parse(i.releaseAt || 0) <= t) { i.releaseAt = later[i.id]; ch = true; } return; }   /* CUST95: its turn is later */
      if (i.status === 'held' && Date.parse(i.releaseAt || 0) <= t) { i.status = 'sending'; i.claim = claim; i.claimAt = iso(t); if (callNow === i.id) i.callNow = true; ch = true; }
    });
    claimed = st.items.filter(i => i.claim === claim).map(i => JSON.parse(JSON.stringify(i)));
    archiveOld(st, t, o);
    return ch || !!o._archived;
  });
  if (o._arch && o._arch.length) { const byYear = {}; o._arch.forEach(x => { const y = s(x.doneAt || x.at || iso(t)).slice(0, 4); (byYear[y] = byYear[y] || []).push(x); }); for (const y of Object.keys(byYear)) { try { await _D.archive(y, byYear[y]); } catch (e) {} } }
  if (!claimed.length) return [];
  const data = D1 || await _D.data().catch(() => ({})) || {};
  const res = [];
  let apS = {}; try { apS = (await readState()).st.appts || {}; } catch (e) { apS = {}; }
  let cardsL; const cardsLazy = async () => { if (cardsL === undefined) { try { cardsL = await _D.apprList(); } catch (e) { cardsL = null; } } return cardsL; };   /* WELCOMEAUTO: read once, only when needed */
  for (const it of claimed) {
    /* patch GOLIVE2 JANUARY: in January the text / e-mail becomes a ✅ Approvals card; an appointment notice and the 1-hour reminder
       carry the appointment time as their deadline (not approved by then → expired, never sent late) */
    const ap = it.apptId ? apS[it.apptId] : null, apMs = ap && ap.startMs ? +ap.startMs : NaN;
    const byHand = it.auto === false && !!s(it.by || it.byName), dl = () => byHand ? CQ().run(CQ().tag() || 'customer', () => deliver(it, data), { byHand: 1 }) : deliver(it, data);   /* patch NEWONLY: a person pressed Send → it goes to customers from before too */
    const jinfo = { hand: byHand ? s(it.byName || it.by) : undefined, pid: it.pid, jobName: it.jobName || it.name, sourceAt: it.createdAt, key: it.id,
      expiresAt: isFinite(apMs) && it.kind !== 'welcome' && it.kind !== 'newproj' ? apMs : undefined, expireWhy: isFinite(apMs) ? 'the appointment time passed' : '' };
    /* patch WELCOMEAUTO (owner 12/21): the automatic welcome with the portal link goes only while the customer portal answers (else it is
       held and tried again on the next run, a "Welcome texts" card meanwhile); a card someone already sent / dismissed wins */
    let r = null;
    if (it.kind === 'welcome' && it.auto) {
      const cs = it.cardId ? cardStatus(await cardsLazy(), it.cardId) : '';
      if (cs === 'rejected') r = { ok: false, skip: true, why: 'not sent — "Don\'t send" on ✅ Approvals (Welcome texts)' };
      else if (cs === 'done') r = { ok: false, skip: true, why: 'already sent from ✅ Approvals (Welcome texts)' };
      else { const pl = await portalLive(); if (!pl.up) r = { ok: false, hold: true, why: 'the customer portal is not answering (' + s(pl.why || 'no answer') + ') — held, tried again on the next run' }; }
    }
    if (!r) { try { r = await require('./golive.js').auto('welcome_' + it.kind, () => require('./golive.js').withSource(it.createdAt, dl, 'welcome item'), jinfo); } catch (e) { r = { ok: false, why: s(e && e.message) }; } }   /* patch GOLIVE2: an item queued before the go-live cutoff never goes */
    res.push({ id: it.id, kind: it.kind, ok: !!r.ok, text: r.text, email: r.email, january: r.january || undefined, held: r.hold || undefined });
    await finishItem(it, claim, r);
    if (r.ok || r.skip) await logJob(it, r).catch(() => {});
    if (it.kind === 'welcome') { if (r.ok) await calledDone('welcome_failed_' + s(it.custId || it.id)); else if (!r.skip && !r.hold) await welcomeTodo(it, r); }
    if (r.callThem) await callTodo(it, ap, 0, r.why); else if (r.ok && /^appt/.test(it.kind) && Date.parse(r.heldTo) - now() > 2 * 3600e3) await callTodo(it, ap, Date.parse(r.heldTo)); else if (r.ok && !r.january && /^appt/.test(it.kind)) await calledDone('appt_call_' + it.id);
  }
  return res;
}
/* the claimed item → its outcome (sent / skipped / failed; WELCOMEAUTO: held again when the portal is not answering) */
async function finishItem(it, claim, r, by){
    await change(st => {
      const y = st.items.find(z => z.id === it.id); if (!y || y.claim !== claim) return undefined;
      if (r.hold) { delete y.claim; delete y.claimAt; y.status = 'held'; if (!y.portalDown) { y.portalDown = iso(now()); const e0 = st.cust[y.custId]; if (e0) { e0.log = Array.isArray(e0.log) ? e0.log : []; logC(e0, SAY[y.kind] + ' held — ' + r.why); } } y.holdWhy = r.why; return true; }   /* WELCOMEAUTO */
      delete y.portalDown; delete y.holdWhy; if (by) y.sentBy = by;
      delete y.claim; y.doneAt = iso(now()); y.result = r; y.status = r.ok ? 'sent' : r.skip ? 'skipped' : 'failed'; if (r.ok && r.january) y.january = true;
      if (r.body) y.sms = r.body; if (r.subject) y.subject = r.subject;
      const e = st.cust[y.custId];
      if (e) {
        e.log = Array.isArray(e.log) ? e.log : [];
        if (y.kind === 'welcome' && e.welcome && e.welcome.itemId === y.id) { e.welcome.status = y.status; e.welcome.sentAt = r.ok ? y.doneAt : e.welcome.sentAt; e.welcome.how = r.how; e.welcome.noLink = r.ok && !r.link; if (r.link) e.welcome.link = true; }
        logC(e, (r.ok ? SAY[y.kind] + ' ' + (r.january ? 'waits on ✅ Approvals' : r.text === 'sent' && r.email === 'sent' ? 'text + e-mail sent' : r.text === 'sent' ? 'text sent' : 'e-mail sent') : SAY[y.kind] + ' not sent') + (r.why ? ' (' + r.why + ')' : ''), { by: y.by || (y.auto ? 'automatic' : '') });
      }
      if (y.apptId && st.appts[y.apptId] && r.ok) { y.sentKey = st.appts[y.apptId].key; st.appts[y.apptId].notifiedAt = y.doneAt; if (y.kind === 'reminder') st.appts[y.apptId].reminderAt = y.doneAt; }
      return true;
    }).catch(() => {});
}
function archiveOld(st, t, o){
  const old = st.items.filter(i => /^(sent|skipped|failed)$/.test(i.status) && t - Date.parse(i.doneAt || i.createdAt || 0) > KEEP_DONE_DAYS * DAY);
  const pastA = Object.keys(st.appts).filter(k => { const a = st.appts[k]; return (a.startMs || 0) < t - 3 * DAY; });
  if (!old.length && !pastA.length) return;
  o._arch = old.map(i => Object.assign({ type: 'item' }, i)).concat(pastA.map(k => Object.assign({ type: 'appt', doneAt: iso(st.appts[k].startMs || t) }, st.appts[k])));
  st.items = st.items.filter(i => old.indexOf(i) < 0); pastA.forEach(k => { delete st.appts[k]; }); o._archived = true;
}
/* one item → { ok, skip, text, email, why, body, link, how } */
async function deliver(it, data){
  /* patch GOLIVESCOPE (owner 12/16): after go-live only the welcome itself goes to customers by itself (a trial) — the automatic
     appointment notices, new-time / cancelled texts, the 1-hour reminder and the "new project" text stay held (portal / by hand).
     A staff member's own send (auto: false) is never blocked. */
  /* patch CUSTMSG (owner 12/17): an automatic item asks its job's switch, else the job PM's default, else the company default */
  let cmD = null;
  if (it.auto) {
    const cmKind = require('./custmsg.js').CORE.ITEM_KIND[it.kind];
    if (cmKind) { try { const job0 = it.pid ? projects(data).find(p => s(p.id) === s(it.pid)) || null : null; cmD = await _D.custMsg(cmKind, job0, data); } catch (e) { cmD = { on: false, say: 'the message switches could not be read' }; }
      if (cmD && !cmD.on) return { ok: false, skip: true, why: 'off for this job (' + s(cmD.say) + ')' }; }
  }
  if (it.auto && !(cmD && cmD.on && /^(job|pm)$/.test(cmD.level))) { let tb = false; try { tb = require('./golive.js').trialBlocks(it.kind); } catch (e) {} if (tb) return { ok: false, skip: true, why: require('./golive.js').TRIAL_SAY }; }   /* CUSTMSG: a PM / job that turned it on is not held by the trial */
  const pz = await _D.pause();
  /* patch APPTWELCOME: in data-entry mode only the exempt first-appointment welcome goes (flag really on, not unreadable; not killed) */
  const pass = pz.paused && !!it.pausePass && (it.kind === 'welcome' || APPT_PASS[it.kind]) && !!pz.real && !apptWelcomeOff();   /* + patch CUSTMSG: the appointment notices (owner 12/17) */   /* CUSTTEXT3: the job-event welcome too (no card) */   /* WELCOMEAPPR: a job welcome (→ an approval card) */
  if (pz.paused && !pass) return { ok: false, skip: true, why: it.waJob ? 'data-entry mode (the welcome card is off: WELCOME_APPR_OFF / ' + require('./startday.js').LABEL + ')' : apptWelcomeOff() && it.pausePass ? 'data-entry mode (APPT_WELCOME_OFF)' : 'data-entry mode' };
  const st = (await readState()).st;
  let a = it.apptId ? st.appts[it.apptId] : null; const rowHeld = it.apptId ? heldRow(data, it.apptId) : null;
  if (it.auto && rowHeld && it.kind !== 'appt_cancel') return { ok: false, skip: true, why: 'the appointment is on hold with its job' };   /* SCHEDHOLD */
  if (it.pausePass && !it.waJob && !it.apptOver && it.kind !== 'appt_cancel') {   /* (CUSTMSG: a cancellation notice is about a cancelled row) the appointment as it is NOW on the schedule: gone / cancelled / past → nothing (no notice-less welcome) */
    const live = a ? arr(data.schedule).find(r => s(r.id) === s(a.id)) || null : null;
    if (!a || !live || rowCancelled(live) || a.status !== 'set') return { ok: false, skip: true, why: 'the appointment was cancelled or removed before the welcome went' };
    if (!(startOf(live.date, live.time) > now()) && it.kind !== 'welcome') return { ok: false, skip: true, why: 'the appointment time passed before the notice went' };   /* WELCOMEIN: the welcome still goes, without it (booked at 5:30 PM for 8 AM: the customer got nothing, ever) */
    a = Object.assign({}, a, { date: s(live.date), time: s(live.time), address: s(live.address) || a.address, startMs: startOf(live.date, live.time), assigneeEmail: low(live.assigneeEmail) || a.assigneeEmail, assignee: s(live.assignee) || a.assignee });
  }
  if (it.auto && it.apptId && !it.pausePass && !it.via && it.kind === 'welcome') {   /* the same after data-entry mode: the visit that brought the welcome is gone → nothing */
    const rows = arr(data.schedule), live = rows.find(r => r && s(r.id) === s(it.apptId)); if (!rows.length) return { ok: false, hold: true, why: 'the schedule could not be read' };
    if (it.apptGone || !live || rowCancelled(live) || !isApptRow(live)) return { ok: false, skip: true, why: 'the appointment was cancelled or removed before the welcome went' };
  }
  if (it.auto && a && /^(appt|appt_update|appt_cancel|reminder)$/.test(it.kind) && isFinite(a.startMs) && a.startMs <= now()) return { ok: false, skip: true, callThem: true, why: 'the appointment time passed before the notice could go' };   /* CUST95: never a late notice */
  if (it.callNow) return { ok: false, skip: true, callThem: true, why: 'this customer already got today\'s automatic message and the appointment comes before the next one could go' };   /* CUST95 */
  if (it.kind === 'reminder' && !CQ().off()) {   /* CUST95: the 1-hour reminder (off by default) keeps the same hours and the same daily limit */
    let r1 = null; try { r1 = await CQ().slot({ auto: true, free: true, key: 'reminder:' + s(it.id), who: whoIds(it) }); } catch (e) { r1 = { ok: false }; }
    if (!r1.ok) return { ok: false, skip: true, why: 'the reminder was not sent (customers: 9 AM–5 PM, one automatic message a day)' };
  }
  if (it.auto && a && a.status === 'cancelled' && it.kind !== 'appt_cancel' && it.kind !== 'welcome') return { ok: false, skip: true, why: 'the appointment was cancelled' };
  const job = it.pid ? projects(data).find(p => s(p.id) === s(it.pid)) || null : null;
  const lead = it.leadId ? arr(data.leads).find(l => s(l.id) === s(it.leadId)) || null : null;
  const row = a ? arr(data.schedule).find(r => s(r.id) === s(a.id)) || null : null;
  if (it.auto && (leadGone(lead) || (job && isDead(job)))) return { ok: false, skip: true, why: 'the ' + (leadGone(lead) ? 'lead' : 'job') + ' was closed (lost, bad, a duplicate or archived) before it went' };
  if (it.auto && row && !isApptRow(row)) return { ok: false, skip: true, why: 'the appointment is private' };
  /* the newest contact (a phone / e-mail added since it was queued) */
  let c = job ? customerOf(data, 'job', job) : lead ? customerOf(data, 'lead', lead) : null;
  const ph = phone10((c && c.phone) || it.phone), em = low((c && c.email) || it.email);
  if (it.auto && isOurs(data, [ph, em])) return { ok: false, skip: true, why: 'this number or e-mail is on our own sub, supplier or staff list' };
  { const adj = adjusterOf(data, job || lead || {}); if (it.auto && (adj.ph.indexOf(ph) > -1 && ph || adj.em.indexOf(em) > -1 && em) && !(c && (c.phone || c.email))) return { ok: false, skip: true, why: 'the number on it is the adjuster\'s' }; }
  const pm = pmCard(data, { job, lead, row, byEmail: it.by });
  const apptOk = a && !rowHeld && a.status === 'set' && !it.apptGone && (a.startMs || 0) > now() - (it.kind === 'welcome' ? 0 : HOUR);
  const appt = a && (apptOk || /^appt_cancel$/.test(it.kind)) ? { date: a.date, time: a.time, address: a.address, who: comingCard(data, row || { assigneeEmail: a.assigneeEmail, assignee: a.assignee }, pm) } : null;
  const wantsLink = it.kind === 'welcome' || it.kind === 'newproj' || (it.kind === 'appt' && it.newProj);
  const linkJob = wantsLink ? (job || latestJob(data, c || { id: it.custId, phones: [ph].filter(Boolean), emails: [em].filter(Boolean), name: it.name })) : null;
  /* patch GCNOTEXT (owner 12/10: "we dont text gcs our portal we can email the company email on file with our bid and thats it"):
     a GC / commercial customer gets NOTHING from here — no text of any kind (welcome, appointment notices, the 1-hour reminder,
     the new-project text, the first-appointment exemption, a staff "Send"), and no separate welcome / portal e-mail: the portal
     link goes only to the company e-mail on file, inside our bid e-mail (send-email.js mode 'bid'). Held — not sent. */
  const kindNow = custKind(c, job || linkJob, lead, data);
  if (kindNow === 'gc') return { ok: false, skip: true, text: 'GC / commercial: never texted', email: 'held (the portal link goes only with our bid e-mail)', why: 'GC / commercial customer — never a text, and the portal link goes only to the company e-mail with our bid (owner 12/10): held, not sent', link: false };
  const link = linkJob ? await linkFor(linkJob.id, it.by || 'auto: welcome') : '';
  if (it.kind === 'newproj' && !link) return { ok: false, skip: false, why: 'the portal link could not be made' };
  if (it.pausePass && it.kind === 'welcome' && !link) return { ok: false, skip: false, why: 'the portal link could not be made — not sent' };   /* APPTWELCOME: always with the link */
  const passRun = fn => (it.kind === 'welcome' || APPT_PASS[it.kind]) && it.auto ? CQ().run('customer', fn, Object.assign({ mainFive: it.kind + ':' + s(it.id), cust: s(it.custId), pid: s(it.pid) }, pass && it.kind === 'welcome' ? { apptWelcome: s(it.id) } : {})) : pass ? CQ().run('customer', fn, { apptWelcome: s(it.id) }) : fn();   /* CUSTMSG: the appointment notices pass like the main five (no card, data-entry mode) */   /* CUSTTEXT3: the automatic welcome is one of the main 5 — never a card */   /* APPTWELCOME: marks ONLY this text / e-mail for pause.js */
  const o = { pm, link, appt, jobName: s((linkJob && (linkJob.name || linkJob.address)) || it.jobName), first: (c && c.first) || s(it.name).split(/\s+/)[0], newProj: !!it.newProj && !!link,
    kind: kindNow };   /* patch CUSTWELCOME: only the wording follows the customer's kind */
  const body = compose(it.kind, o);
  /* patch NEWONLY (owner 12/24): automatic ones only to customers who are new from January 8 on; until then only the welcome, for people added now.
     Somebody from before: an appointment stands on their portal page; with no job page the office gets the "call them" To-Do. */
  if (it.auto) {
    const no = await require('./newcust.js').mayAuto([ph, em], { hello: it.kind === 'welcome' }); if (/^wait: /.test(no)) return { ok: false, hold: true, why: no.slice(6) };
    if (no) { let posted = false; if (/^(appt|appt_update|appt_cancel|newproj)$/.test(it.kind)) { const pj = job || latestJob(data, c || { id: it.custId, phones: [ph].filter(Boolean), emails: [em].filter(Boolean), name: it.name });
        if (pj) { try { posted = !!(await require('./custreach.js').postPortal(s(pj.id), require('./newcust.js').plain(body).replace(/\s*Reply C to confirm\.?/i, ''), it.kind, it.id)).ok; } catch (e) {} } }
      return { ok: false, skip: true, callThem: (!posted && /^appt/.test(it.kind)) || undefined, why: no.replace(/^Not sent: /, '') + (posted ? ', it is on their portal page' : ''), body }; }
  }
  const textOnly = it.kind === 'newproj' || it.kind === 'reminder';
  /* the blocks: STOP, declined, 🔕 switches */
  let text = '', email = '', why = [];
  const opt = ph ? await _D.optouts() : {}, off = await _D.contactOff(ph, em);
  if (!ph) text = 'no mobile';
  else if (it.auto && await _D.commercial(ph, [job, lead, c && c.cust])) text = 'commercial / bid contact';   /* patch NOCOMMTEXT (owner 12/17) */
  else if (opt[ph]) text = 'STOP';
  else if (await _D.consentNo(ph)) text = 'declined texts';
  else if (off.text) text = '🔕 texts off';
  if (textOnly) email = 'text only';
  else if (!em) email = 'no e-mail';
  else if (off.email) email = '🔕 e-mail off';
  const tag = it.kind === 'reminder' ? 'override' : 'customer';
  const ctx = { kind: 'customer', pid: s(it.pid), leadId: s(it.leadId) };
  let heldTo = '';
  if (!text) { const r = await passRun(() => _D.sendText(ph, body, tag, ctx)); text = r && r.ok ? 'sent' : 'failed'; if (r && r.held) heldTo = s(r.held.releaseAt); if (!(r && r.ok)) why.push('text: ' + s((r && (r.why || r.status)) || 'not sent')); }
  let subject = '';
  if (!email) {
    subject = subjectOf(it.kind, o);
    const replyTo = /@grayco-cs\.com$/i.test(pm.email) && !/^office@/i.test(pm.email) ? pm.email : (s(process.env.REPLY_TO_ADMIN) || 'replies@grayco-cs.com');
    const r = await passRun(() => _D.sendMail({ from: 'GrayCo Construction Services <portal@grayco-cs.com>', reply_to: replyTo, to: [em], subject, html: mailHtml(it.kind, o), text: body }, tag));
    if (r && r.held && !heldTo) heldTo = s(r.held.releaseAt);
    email = r && r.ok ? 'sent' : 'failed'; if (!(r && r.ok)) why.push('e-mail: ' + s((r && (r.why || r.status)) || 'not sent'));
  }
  const okAny = text === 'sent' || email === 'sent';
  if (!okAny) { const blocks = [text, email].filter(x => x && x !== 'failed' && x !== 'text only'); return { ok: false, skip: !why.length, callThem: (/daily limit/.test(why.join()) && /^appt/.test(it.kind)) || undefined /* PERSONWALL: the office calls instead */, text, email, why: why.concat(blocks).join('; ') || 'nothing to send it to', body, link: !!link }; }
  return { ok: true, text, email, heldTo, why: [heldTo ? 'waits its turn (customers: 9 AM–5 PM, a few minutes apart)' : '', text !== 'sent' ? 'text: ' + text : '', email !== 'sent' && email !== 'text only' ? 'e-mail: ' + email : ''].filter(Boolean).join('; '), body, subject, link: !!link, how: [text === 'sent' ? 'text' : '', email === 'sent' ? 'e-mail' : ''].filter(Boolean).join(' + ') };
}
/* the job's Job Messages (staff) + its 💬 timeline: "👋 Welcome text sent" */
async function logJob(it, r){
  const words = r.ok ? (SAY[it.kind] + ' ' + (r.text === 'sent' ? 'text' : '') + (r.text === 'sent' && r.email === 'sent' ? ' + ' : '') + (r.email === 'sent' ? 'e-mail' : '') + ' sent') : SAY[it.kind] + ' not sent (' + s(r.why) + ')';
  const text = words + ' to ' + (s(it.name) || 'the customer') + (r.why && r.ok ? ' · ' + r.why : '');
  if (!s(it.pid) && !s(it.leadId)) return;
  await _D.jobMsg({ id: 'WELCOME_' + it.id, pid: s(it.pid), leadId: s(it.leadId) || undefined, authorId: 'gc:welcome', authorName: '👋 GrayCo (automatic)', text, at: iso(now()), source: 'welcome', channel: 'sms', dir: 'out', tags: [] });
  if (r.ok && r.body && s(it.pid)) await _D.comms(s(it.pid), { id: 'welcome_' + it.id, kind: 'text', dir: 'out', at: iso(now()), from: 'GrayCo', text: r.body });
}

/* ── patch WELCOMEAUTO (owner 12/21, a yes/no answer: "we can turn that on right now, welcome texts with portal goes out. As long as our
   portal is live it should go out" — "make sure it's in its own approval category"). Data-entry mode keeps pausing every other customer
   automation until the start (startday.js); the ONE automatic welcome with the portal link (the triggers above: first appointment from a lead, first
   photos, signing) goes by itself — through the same sender, wording, "one welcome per customer ever", STOP / 🔕 / consent and the customer
   hours (9 AM–5 PM; held for the morning) — and only while the customer portal answers (portalLive: one HEAD of the portal page,
   remembered 5 minutes; not answering / a server error → held, tried again on the next cust-release run, nothing in the browser).
   ✅ Approvals, its own type "👋 Welcome texts" (kind welcome_text, type welcome_texts; admins + the office decide):
     · sent by itself → a record "👋 Welcome text sent ✓ — <name>" (status sent, the time; no action) that leaves the list a day later
       (moved to gc_welcome_archive_<year> — archive, never purge);
     · held (portal not answering / customer quiet hours or the weekend / no mobile number and no e-mail went) → a waiting card with
       Send (cardSend: the same delivery, once — a card sent or "Don't send" is never sent again by the sweep; a STOP / GC / cancelled
       one closes its card by itself).
   Never a phone number in a card's words. Only welcomes queued from this change on get cards (older cards stay as they are). ── */
const CARD_KIND = 'welcome_text', CARD_TYPE = 'welcome_texts', CARD_GROUP = '👋 Welcome texts', CARD_FROM = Date.parse('2026-12-21T06:00:00Z'), PORTAL_CACHE_MS = 5 * MIN;
let portalSeen = { at: 0, up: false, why: '' };
async function portalLive(){
  const t = now(); if (portalSeen.at && t >= portalSeen.at && t - portalSeen.at < PORTAL_CACHE_MS) return portalSeen;
  let r; try { r = await _D.portalUp(); } catch (e) { r = { up: false, why: 'the portal did not answer' }; }
  portalSeen = { at: t, up: !!(r && r.up), why: s(r && r.why) };
  return portalSeen;
}
function cardId(it){ return 'appr_wel_' + s(it.id).replace(/[^A-Za-z0-9_.:-]/g, '_'); }
/* a card's state for the sweep: '' (none / waiting / its own record) · 'rejected' (Don't send) · 'done' (a person sent it) */
function cardStatus(list, id){
  const c = Array.isArray(list) ? list.find(x => x && s(x.id) === s(id)) : null; if (!c) return '';
  if (c.status === 'rejected' || c.status === 'dismissed') return (c.meta && c.meta.autoClosed) ? '' : 'rejected';
  if (c.status === 'waiting') return '';
  return c.meta && c.meta.autoSent ? '' : 'done';
}
function hhmm(ms){ const p = parts(ms); return String(p.h).padStart(2, '0') + ':' + String(p.mi || 0).padStart(2, '0'); }
/* what the card should show for this item now: { state: held | sent | closed | keep, why, say } or null */
function cardWant(it, t){
  if (it.kind !== 'welcome' || !it.auto || !(Date.parse(it.createdAt || 0) >= CARD_FROM)) return null;
  if (it.status === 'held') {
    if (it.portalDown) return { state: 'held', why: 'portal', short: 'portal not answering', say: 'the customer portal is not answering — it goes by itself when the portal is back' };
    const rel = Date.parse(it.releaseAt || 0);
    if (rel > t) { const wk = weekend(t), when = whenLabel(ymdC(rel), hhmm(rel)); return { state: 'held', why: 'quiet:' + it.releaseAt, short: (wk ? 'weekend' : 'after hours') + ', goes ' + when, say: (wk ? 'the weekend' : 'customers get messages 9 AM–5 PM') + ' — it goes by itself from ' + when }; }
    return null;
  }
  if (it.status === 'sent') return it.viaCard ? null : { state: 'sent', why: 'sent', say: s(it.result && it.result.why) };
  if (it.status === 'skipped' || it.status === 'failed') {
    const res = obj(it.result), noMob = /no mobile/.test(s(res.text)) && s(res.email) !== 'sent';
    if (noMob && !it.viaCard) return { state: 'held', why: 'nomobile', short: 'no mobile number', say: 'no mobile number on file (and no e-mail went) — add a mobile number on the customer, then Send' };
    return it.cardId ? { state: 'closed', why: 'closed', say: 'Not sent — ' + (s(res.why) || 'it could not go') } : null;
  }
  return null;
}
function cardBody(it, w, t, old){
  const at = iso(t), who = clip(s(it.name) || 'a new customer', 40), job = clip(s(it.jobName), 60), sent = w.state === 'sent';
  const title = (sent ? '👋 Welcome text sent ✓ — ' : '👋 Welcome text waiting — ') + who + (job ? ' · ' + job : '') + (sent ? '' : ' (' + w.short + ')');
  const text = sent ? 'Sent by itself (owner 12/21: the welcome text with the portal link goes automatically while the portal is live)' + (w.say ? ' · ' + w.say : '') + '. Nothing to do — this clears itself after a day.'
    : 'Held: ' + w.say + '. Send sends the welcome text (and e-mail) with their portal link now — outside 9 AM–5 PM it waits for 9 AM. Don\'t send keeps it from going.';
  const c = Object.assign({}, old || { id: cardId(it), createdAt: at, adminSince: at, approvals: [], attachments: [], log: [] }, {
    kind: CARD_KIND, type: CARD_TYPE, group: CARD_GROUP, typeLabel: CARD_GROUP, title, subject: '👋 Welcome text with the portal link', text, html: '<p>' + esc(text) + '</p>',
    jobId: s(it.pid), pid: s(it.pid), jobName: job, pm: '', pmEmail: '', channel: 'sms', to: '', steps: ['admin'], step: 'admin', officeOk: true, priority: 'normal', urgency: 'normal', updatedAt: at,
    meta: Object.assign({}, old && old.meta, { welcomeItem: s(it.id), welcomeAppr: true, audience: 'customer', risk: 'low', custId: s(it.custId), leadId: s(it.leadId) || undefined, heldWhy: sent ? undefined : w.why }) });
  if (sent) { c.status = 'sent'; c.sentAt = s(it.doneAt) || at; c.sentVia = s(it.result && it.result.how) || 'text'; c.meta.autoSent = true; c.log = arr(c.log).concat([{ at, by: 'Automatic', what: 'Sent by itself' }]).slice(-20); }
  else c.status = 'waiting';
  return c;
}
async function syncCards(){
  const t = now(), st = (await readState()).st, want = [];
  st.items.forEach(it => {
    const w = cardWant(it, t);
    if (w) { const key = w.state + ':' + w.why; if (s(it.cardSync) !== key) want.push({ it, w, key }); }
    if (/^sent/.test(s(it.cardSync)) && !it.cardCleared && t - Date.parse(it.doneAt || 0) >= DAY) want.push({ it, w: { state: 'clear' }, key: 'cleared' });
  });
  if (!want.length) return { ok: true };
  const out = { ok: true, added: 0, updated: 0, cleared: 0 }, done = {}, arch = [];
  const r = await _D.apprUpdate(l => {
    out.added = out.updated = out.cleared = 0; arch.length = 0; Object.keys(done).forEach(k => { delete done[k]; });
    const list = l.slice();
    for (const x of want) {
      const id = x.it.cardId || cardId(x.it), i = list.findIndex(c => c && s(c.id) === id), old = i >= 0 ? list[i] : null;
      if (x.w.state === 'clear') {
        if (old && old.status === 'sent' && old.meta && old.meta.autoSent) { arch.push(Object.assign({}, old, { type: 'card', cardType: old.type, clearedAt: iso(t) })); list.splice(i, 1); out.cleared++; }
        done[x.it.id] = { cardCleared: iso(t) }; continue;
      }
      if (old && old.status !== 'waiting' && !(old.status === 'sent' && old.meta && old.meta.autoSent)) { done[x.it.id] = { cardId: id, cardSync: x.key }; continue; }   /* a person decided it: leave it */
      if (x.w.state === 'closed') {
        if (old && old.status === 'waiting') { list[i] = Object.assign({}, old, { status: 'rejected', rejectedBy: 'Automatic', rejectedAt: iso(t), updatedAt: iso(t), reason: x.w.say, meta: Object.assign({}, old.meta, { autoClosed: true }) }); out.updated++; }
        done[x.it.id] = { cardId: id, cardSync: x.key }; continue;
      }
      const c = cardBody(x.it, x.w, t, old);
      if (old) { list[i] = c; out.updated++; } else { list.push(c); out.added++; }
      done[x.it.id] = { cardId: id, cardSync: x.key };
    }
    if (!out.added && !out.updated && !out.cleared) return null;
    return { list, check: l2 => Object.keys(done).every(k => { const d = done[k]; return d.cardCleared ? !l2.some(c => c && s(c.id) === s(st.items.find(y => y.id === k) && st.items.find(y => y.id === k).cardId) && c.meta && c.meta.autoSent && c.status === 'sent') : l2.some(c => c && s(c.id) === d.cardId) || !(out.added || out.updated); }) };
  });
  if (r && r.ok === false) return { ok: false, error: 'the approvals list could not be written' };
  if (arch.length) { try { await _D.archive(iso(t).slice(0, 4), arch); } catch (e) {} }
  await change(st2 => { let n = 0; st2.items.forEach(y => { const d = done[y.id]; if (!d) return; Object.keys(d).forEach(k => { if (y[k] !== d[k]) { y[k] = d[k]; n++; } }); }); return n ? true : undefined; }).catch(() => {});
  return out;
}
/* portal.js aqSend0: Send on a "Welcome texts" card (an admin / the office; the approval flow already checked who) → that welcome, once */
async function cardSend(card, by){
  const wid = s(card && card.meta && card.meta.welcomeItem);
  if (!wid) return { ok: false, error: 'This welcome card has no welcome behind it.' };
  const t = now(), claim = 'k' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  let it = null, why = '';
  await change(st => {
    const y = st.items.find(z => z.id === wid); if (!y) { why = 'gone'; return undefined; }
    if (y.status === 'sent') { why = 'sent'; return undefined; }
    if (y.status === 'sending' && t - Date.parse(y.claimAt || 0) < 10 * MIN) { why = 'sending'; return undefined; }
    y.status = 'sending'; y.claim = claim; y.claimAt = iso(t); y.viaCard = true; delete y.portalDown; it = JSON.parse(JSON.stringify(y)); return true;
  });
  if (why === 'sent') return { ok: true, already: true, via: 'text', note: 'The welcome had already gone.' };
  if (!it) return { ok: false, error: why === 'sending' ? 'The welcome is being sent right now.' : 'The welcome behind this card is no longer on the list (archived).' };
  let data = {}; try { data = (await _D.data()) || {}; } catch (e) { data = {}; }
  let r; try { r = await deliver(it, data); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
  if (!r.ok && !r.skip) r = Object.assign({}, r, { skip: true });   /* a failed card send is not retried by the sweep (the card says why) */
  await finishItem(it, claim, r, s(by) || 'Approvals');
  if (r.ok || r.skip) await logJob(it, r).catch(() => {});
  return r.ok ? { ok: true, via: r.how || 'text', heldTo: r.heldTo || undefined } : { ok: false, error: 'Not sent — ' + (s(r.why) || 'nothing to send it to') + '.' };
}

/* ── ⏰ the 1-hour reminder (sub-texts-scheduled every 15 minutes: 45–75 minutes out, each once) ── */
async function reminders(){
  const t = now(), out = { ok: true, sent: 0 };
  { const h = await _D.gate(); if (h && !(await cmAnyOn())) return Object.assign({ ok: true }, h); }   /* CUSTMSG: a job / PM that turned a notice on keeps it going */
  if ((await _D.pause()).paused) return { ok: true, paused: true };
  const claim = 'r' + t.toString(36);
  let due = [];
  /* patch CUSTMSG (owner 12/17): the 1-hour reminder stays OFF by company default — only a job / PM that turned it on gets it */
  const want = {};
  { let data0 = {}; try { data0 = await _D.data(); } catch (e) {} const st0 = (await readState()).st;
    for (const a of Object.keys(st0.appts).map(k => st0.appts[k])) { const job = a.pid ? projects(data0 || {}).find(p => s(p.id) === s(a.pid)) || null : null;
      let d = null; try { d = await _D.custMsg('appt_reminder', job, data0 || {}); } catch (e) { d = null; } if (d && d.on) want[a.id] = 1; } }
  if (!Object.keys(want).length) return Object.assign(out, { off: 'the 1-hour reminder is off (owner 12/17) — no job / PM turned it on' });
  await change(st => {
    due = Object.keys(st.appts).map(k => st.appts[k]).filter(a => want[a.id] && a.status === 'set' && a.hasTime && a.notifiedAt && !a.reminderAt && !a.reminderClaim && a.startMs - t >= 45 * MIN && a.startMs - t <= 75 * MIN);
    if (!due.length) return undefined;
    due.forEach(a => { a.reminderClaim = claim; queue(st, { kind: 'reminder', apptId: a.id, custId: a.custId, name: a.name, phone: a.phone, email: a.email, pid: a.pid, leadId: a.leadId, releaseAt: iso(t), auto: true }); });
    return true;
  });
  if (due.length) { const r = await sendDue({}); out.sent = r.filter(x => x.kind === 'reminder' && x.ok).length; out.items = r; }
  return out;
}

/* ── a customer's reply (missed-call.js inboundSms, after STOP / HELP / sub replies) ── */
async function handleReply(ph, body, at, hooks){
  ph = phone10(ph); if (!ph) return { handled: false };
  const t = now(); let st; try { st = (await readState()).st; } catch (e) { return { handled: false }; }
  const mine = Object.keys(st.appts).map(k => st.appts[k]).filter(a => a.status === 'set' && a.notifiedAt && phone10(a.phone) === ph && (a.startMs || 0) > t - 2 * HOUR).sort((a, b) => a.startMs - b.startMs);
  const a = mine.find(x => x.startMs >= t - 2 * HOUR); if (!a) return { handled: false };
  const words = clip(body, 600), when = whenLabel(a.date, a.time), atIso = s(at) || iso(t);
  if (CONFIRM.test(s(body))) {
    await change(s2 => { const x = s2.appts[a.id]; if (!x) return undefined; x.confirmedAt = atIso; delete x.reply; const e = s2.cust[x.custId]; if (e) { e.log = Array.isArray(e.log) ? e.log : []; logC(e, '✓ Confirmed the ' + when + ' appointment (replied "' + clip(body, 40) + '")'); } return true; });
    await _D.jobMsg({ id: 'WELREPLY_' + a.id + '_' + t.toString(36), pid: s(a.pid), leadId: s(a.leadId) || undefined, authorId: 'sms:' + ph, authorName: '📱 ' + (a.name || tidy(ph)) + ' (text)', text: '✓ Confirmed the ' + when + ' appointment: "' + words + '"', at: atIso, source: 'sms', channel: 'sms', dir: 'in', smsFrom: ph, tags: [] }).catch(() => {});
    if (a.pid) await _D.comms(s(a.pid), { id: 'welreply_' + a.id + '_' + t.toString(36), kind: 'text', dir: 'in', at: atIso, from: tidy(ph), fromName: a.name, text: s(body) });
    return { handled: true, confirmed: true, apptId: a.id };
  }
  /* patch APPTREPLY (owner 12/17, item 10): "cancel" → archived (cancelled-by-customer) + the PM's 🔔; "can we do Thursday at 2" → the
     schedule is NOT changed: the appointment's person (else the job PM, else the office) gets a 🔔 + 💬 entry with "✅ Move it to …"
     (only when a clear time was read) and "📅 Pick a new time". Anything unclear falls through to the PM as before — never a guessed cancel. */
  { const intent = replyIntent(body, a, t);
    if (intent && intent.kind === 'cancel') return custCancel(a, ph, body, atIso, t);
    if (intent && intent.kind === 'move') return custMoveAsk(a, ph, body, atIso, t, intent.to); }
  /* anything else: the person coming (else the PM, else the office) is texted on their work number, at once */
  let data = {}; try { data = await _D.data(); } catch (e) {}
  const job = a.pid ? projects(data).find(p => s(p.id) === s(a.pid)) : null, lead = a.leadId ? arr(data.leads).find(l => s(l.id) === s(a.leadId)) : null;
  const row = arr(data.schedule).find(r => s(r.id) === s(a.id)) || { assigneeEmail: a.assigneeEmail, assignee: a.assignee };
  const pm = pmCard(data, { job, lead, row }), who = comingCard(data, row, pm);
  const msg = (a.name || 'A customer') + ' replied about the ' + (a.hasTime ? timeLabel(a.time) + ' ' : '') + whenLabel(a.date, '') + ' appointment: \'' + clip(body, 300) + '\' — call them: ' + tidy(ph);
  let pmText = { ok: false, why: 'no work phone on file' };
  const to = phone10(who && who.phone) || phone10(pm && pm.phone);
  const toEm = phone10(who && who.phone) ? low(who && (who.userEmail || who.email)) : low(pm && (pm.userEmail || pm.email));   /* QUIET6: whose quiet hours */
  if (to) { try { const r = await _D.staffText(to, 'GrayCo: ' + msg, { email: toEm, text: msg, stKind: 'a_direct' });   /* TEXTDIET: a customer answering an appointment still texts */ pmText = { ok: !!(r && r.ok), to: tidy(to), name: who.name, held: !!(r && r.held) || undefined } ; } catch (e) { pmText = { ok: false, why: s(e && e.message) }; } }
  await change(s2 => { const x = s2.appts[a.id]; if (!x) return undefined; x.reply = { at: atIso, text: words, pmTexted: !!pmText.ok, to: s(who && who.name) }; const e = s2.cust[x.custId]; if (e) { e.log = Array.isArray(e.log) ? e.log : []; logC(e, '⚠ Customer replied about the ' + when + ' appointment: "' + clip(body, 120) + '"' + (pmText.ok ? ' — ' + who.name + ' texted' : '')); } return true; });
  await _D.jobMsg({ id: 'WELREPLY_' + a.id + '_' + t.toString(36), pid: s(a.pid), leadId: s(a.leadId) || undefined, authorId: 'sms:' + ph, authorName: '📱 ' + (a.name || tidy(ph)) + ' (text)', text: '⚠ Customer replied about the ' + when + ' appointment: "' + words + '"', at: atIso, source: 'sms', channel: 'sms', dir: 'in', smsFrom: ph, urgent: true, urgency: 'asap', tags: who && who.userEmail ? [who.userEmail] : [] }).catch(() => {});
  if (a.pid) await _D.comms(s(a.pid), { id: 'welreply_' + a.id + '_' + t.toString(36), kind: 'text', dir: 'in', at: atIso, from: tidy(ph), fromName: a.name, text: s(body) });
  return { handled: true, replied: true, apptId: a.id, pmText };
}

/* ── patch APPTREPLY (owner 12/17, item 10): the customer cancels or asks to move an appointment by text ── */
const CANCEL_W = /\bcancel(l?ed|l?ing|lation)?\b/i;
const NOT_CANCEL = /\b(don'?t|do\s+not|not|no\s+need\s+to|never|won'?t)\s+(need\s+to\s+|want\s+to\s+|have\s+to\s+)?cancel/i;
const MOVE_W = /\breschedul\w*|\bmove\s+(it|this|that|(the|my|our)\s+(appointment|appt|visit|time|meeting))\b|\bchange\s+(the\s+)?(time|day|date)\b|\bpush\s+(it\s+)?back\b|\b(another|different|other)\s+(day|time)\b|\binstead\b|\b(can|could)\s+(we|you)\s+(do|come|make\s+it)\b|\bhow\s+about\b|\bwould\s+.*\b(work|be\s+better)\b|\bworks?\s+better\b/i;
/* → { kind: 'cancel' } | { kind: 'move', to: { date, time } | null } | null (unclear: the PM reads it, nothing changes) */
function replyIntent(body, a, t){
  const b = s(body); if (!b) return null;
  const move = MOVE_W.test(b);
  if (CANCEL_W.test(b) && !NOT_CANCEL.test(b) && !move) return { kind: 'cancel' };
  if (!move) return null;
  let to = null;
  const tm = askTime(b), dt = askDate(b, t);
  if (tm) to = { date: dt || s(a.date), time: tm };   /* a time with no day = the same day */
  if (to && !(startOf(to.date, to.time) > t)) to = null;   /* a time already gone is not "clear" */
  return { kind: 'move', to };
}
/* a clear time in a customer's words: "2pm", "2:30 pm", "at 2" (1–6 → afternoon), "noon" — else '' (never a default) */
function askTime(b){
  let m = /\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?|a|p)(?![a-z])/i.exec(b);
  if (m && +m[1] >= 1 && +m[1] <= 12) { let h = +m[1] % 12; if (/^p/i.test(m[3])) h += 12; return String(h).padStart(2, '0') + ':' + (m[2] || '00'); }
  if (/\bnoon\b/i.test(b)) return '12:00';
  m = /\b(?:at|around|by)\s+(\d{1,2})(?::([0-5]\d))?\b(?!\s*(?:st|nd|rd|th)\b)(?!\/)/i.exec(b);
  if (m && +m[1] >= 1 && +m[1] <= 12) { let h = +m[1]; if (h <= 6) h += 12; if (h === 12) h = 12; return String(h).padStart(2, '0') + ':' + (m[2] || '00'); }
  return '';
}
/* a day: today / tomorrow / a weekday (the next one) / 12/24 — else '' */
function askDate(b, t){
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], p = parts(t), base = Date.UTC(p.y, p.mo - 1, p.d);
  const ymd = ms => { const d = new Date(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  if (/\btoday\b/i.test(b)) return ymd(base);
  if (/\b(tomorrow|tmrw|tmr)\b/i.test(b)) return ymd(base + DAY);
  let m = /\b(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(day|nesday|rsday|urday|sday)?\b/i.exec(b);
  if (m) { const want = DAYS.indexOf(m[1].slice(0, 3).toLowerCase()), now = new Date(base).getUTCDay(); let n = (want - now + 7) % 7; if (n === 0) n = 7; return ymd(base + n * DAY); }
  m = /\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(\d{2,4}))?\b/.exec(b);
  if (m) { let y = m[3] ? +m[3] : p.y; if (y < 100) y += 2000; let ms = Date.UTC(y, +m[1] - 1, +m[2]); if (!m[3] && ms < base) ms = Date.UTC(y + 1, +m[1] - 1, +m[2]); return ymd(ms); }
  return '';
}
/* who hears about it: the appointment's person, else the job PM, else the office — { emails, names, pm } */
function apptPeople(data, a){
  const job = a.pid ? projects(data).find(p => s(p.id) === s(a.pid)) || null : null, lead = a.leadId ? arr(data.leads).find(l => s(l.id) === s(a.leadId)) || null : null;
  const row = arr(data.schedule).find(r => s(r.id) === s(a.id)) || { assigneeEmail: a.assigneeEmail, assignee: a.assignee };
  const pm = pmCard(data, { job, lead, row }), who = comingCard(data, row, null);
  const pmE = low(pm && (pm.userEmail || pm.email)), whoE = low(who && (who.userEmail || who.email));
  let emails = [whoE, pmE].filter(x => x && !/^office@/.test(x));
  if (!emails.length) { emails = arr(data.users).filter(u => PEOPLE().isActive(u) && /^office/i.test(s(u.role || u.profile))).map(u => low(u.email)).filter(Boolean); if (!emails.length) emails = ['office@grayco-cs.com']; }
  return { emails: emails.filter((x, i) => emails.indexOf(x) === i), first: whoE || pmE || emails[0], pmEmails: [pmE || whoE || emails[0]].filter(Boolean), job, lead, row };
}
function crmLink(hash){ return s(process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/#' + hash; }
async function custCancel(a, ph, body, atIso, t){
  let data = {}; try { data = await _D.data(); } catch (e) {}
  const when = whenLabel(a.date, a.time), name = a.name || tidy(ph), pp = apptPeople(data, a);
  /* 1. archived on the schedule (never deleted): leaves every calendar, the portal, the feeds and the reminders */
  const ar = await _D.schedArchive(a.id, { status: 'cancelled-by-customer', cancelled: true, archived: true, archivedAt: atIso, archivedBy: 'customer (text reply)', cancelledBy: 'customer', cancelledAt: atIso, cancelNote: clip(body, 300) });
  /* 2. this store: cancelled by the customer → no cancellation notice, no reminder, nothing held for it goes */
  await change(s2 => { const x = s2.appts[a.id]; if (!x) return undefined; x.status = 'cancelled'; x.cancelledAt = atIso; x.cancelledBy = 'customer'; x.reply = { at: atIso, text: clip(body, 600), cancel: true };
    s2.items.forEach(i => { if (i.apptId === a.id && i.status === 'held' && i.kind !== 'welcome') { i.status = 'skipped'; i.doneAt = atIso; i.result = { why: 'the customer cancelled the appointment' }; } });
    const e = s2.cust[x.custId]; if (e) { e.log = Array.isArray(e.log) ? e.log : []; logC(e, '❌ Cancelled the ' + when + ' appointment by text ("' + clip(body, 40) + '")'); } return true; }).catch(() => {});
  const title = '❌ ' + clip(name, 40) + ' cancelled ' + when;
  const bell = await _D.bell(pp.emails, { kind: 'a_appt', key: 'apptcancel:' + a.id, title, body: '"' + clip(body, 200) + '" — archived (cancelled by the customer); it is off the schedule.', link: crmLink(a.pid ? 'jobmsg=' + encodeURIComponent(s(a.pid)) : 'schedule') });
  await _D.jobMsg({ id: 'WELCANCEL_' + a.id, pid: s(a.pid), leadId: s(a.leadId) || undefined, authorId: 'sms:' + ph, authorName: '📱 ' + name + ' (text)', text: title + ' by text: "' + clip(body, 600) + '" — archived (cancelled by the customer).', at: atIso, source: 'sms', channel: 'sms', dir: 'in', tags: ['appt_cancel_customer'] });
  if (a.pid) await _D.comms(s(a.pid), { id: 'welcancel_' + a.id, kind: 'text', dir: 'in', at: atIso, from: tidy(ph), fromName: a.name, text: s(body) });
  return { handled: true, cancelled: true, apptId: a.id, archived: !!(ar && ar.ok), belled: (bell && bell.added) || [] };
}
async function custMoveAsk(a, ph, body, atIso, t, to){
  let data = {}; try { data = await _D.data(); } catch (e) {}
  const when = whenLabel(a.date, a.time), name = a.name || tidy(ph), pp = apptPeople(data, a);
  const id = 'AA' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  const toLabel = to ? whenLabel(to.date, to.time) : '';
  const ask = { id, apptId: a.id, pid: s(a.pid), leadId: s(a.leadId), name, phone: ph, from: { date: a.date, time: a.time }, to: to || null, text: clip(body, 600), at: atIso, status: 'open', notify: pp.emails };
  await _D.asks(l => l.concat([ask]).slice(-500));
  const title = '📅 ' + clip(name, 40) + ' asked to move ' + when + (toLabel ? ' → ' + toLabel : '');
  const link = crmLink('apptask=' + id);
  const bell = await _D.bell(pp.emails.slice(0, 1).concat(pp.pmEmails).filter((x, i, l) => l.indexOf(x) === i), { kind: 'a_appt', key: 'apptmove:' + id, title,
    body: '"' + clip(body, 200) + '" — the schedule is unchanged. ' + (to ? '✅ Move it to ' + toLabel + ' · ' : '') + '📅 Pick a new time', link });
  await _D.jobMsg({ id: 'WELMOVE_' + id, pid: s(a.pid), leadId: s(a.leadId) || undefined, authorId: 'sms:' + ph, authorName: '📱 ' + name + ' (text)', text: title + ': "' + clip(body, 600) + '" — the schedule is unchanged. ' + (to ? '✅ Move it to ' + toLabel + ' or ' : '') + '📅 Pick a new time: ' + link,
    at: atIso, source: 'sms', channel: 'sms', dir: 'in', tags: ['appt_move_ask'], apptAsk: { id, to: to || null } });
  if (a.pid) await _D.comms(s(a.pid), { id: 'welmove_' + id, kind: 'text', dir: 'in', at: atIso, from: tidy(ph), fromName: a.name, text: s(body) });
  await change(s2 => { const x = s2.appts[a.id]; if (!x) return undefined; x.reply = { at: atIso, text: clip(body, 600), moveAsk: id, to: to || null }; const e = s2.cust[x.custId]; if (e) { e.log = Array.isArray(e.log) ? e.log : []; logC(e, '📅 Asked to move the ' + when + ' appointment' + (toLabel ? ' to ' + toLabel : '') + ' (by text)'); } return true; }).catch(() => {});
  return { handled: true, moveAsk: true, askId: id, to: to || null, apptId: a.id, belled: (bell && bell.added) || [], schedule: 'unchanged' };
}
/* the PM's own tap: "✅ Move it to …" (op move with the asked time) or "📅 Pick a new time" (op move with date / time). who = staff. */
async function askMove(b, who){
  b = obj(b); who = obj(who);
  const asks = await _D.asks(null), ask = arr(asks).find(x => s(x.id) === s(b.id));
  if (!ask) return { ok: false, code: 404, error: 'That request was not found.' };
  let data = {}; try { data = await _D.data(); } catch (e) { return { ok: false, code: 503, error: 'The CRM could not be read just now.' }; }
  const st = (await readState()).st, a = st.appts[ask.apptId] || { id: ask.apptId, pid: ask.pid, leadId: ask.leadId };
  const pp = apptPeople(data, a), me = low(who.email);
  const apm = pp.job ? low(pp.job.apmEmail || pp.job.apm_email) : '';
  if (!(who.admin || who.office || (me && (pp.emails.indexOf(me) >= 0 || pp.pmEmails.indexOf(me) >= 0 || me === apm)))) return { ok: false, code: 403, error: 'Only the appointment\u2019s person, the job\u2019s PM / APM, the office or an admin can move it.' };
  if (b.op === 'view') return { ok: true, ask, appt: { date: a.date || ask.from.date, time: a.time || ask.from.time, when: whenLabel(a.date || ask.from.date, a.time || ask.from.time), status: a.status || '' }, toLabel: ask.to ? whenLabel(ask.to.date, ask.to.time) : '' };
  const to = b.date && b.time ? { date: s(b.date).slice(0, 10), time: s(b.time).slice(0, 5) } : ask.to;
  if (!to || !/^\d{4}-\d{2}-\d{2}$/.test(to.date) || !/^\d{2}:\d{2}$/.test(to.time)) return { ok: false, code: 400, error: 'Pick a day and a time.' };
  if (!(startOf(to.date, to.time) > now())) return { ok: false, code: 400, error: 'That time has already passed.' };
  const by = s(who.name) || me, atIso = iso(now());
  const r = await _D.schedMove(ask.apptId, { date: to.date, time: to.time, movedBy: by, movedAt: atIso, movedVia: 'customer asked by text', updatedAt: atIso });
  if (!r || !r.ok) return { ok: false, code: 503, error: 'Could not save the schedule — try again.' };
  await _D.asks(l => l.map(x => s(x.id) === s(ask.id) ? Object.assign({}, x, { status: 'moved', movedTo: to, movedBy: by, movedAt: atIso }) : x));
  await _D.jobMsg({ id: 'WELMOVED_' + ask.id, pid: s(ask.pid), leadId: s(ask.leadId) || undefined, authorId: 'gc:welcome', authorName: '📅 ' + by, text: '📅 Moved to ' + whenLabel(to.date, to.time) + ' (asked by ' + s(ask.name) + ' by text) — the customer gets the updated-time text.', at: atIso, source: 'welcome', channel: 'sms', dir: 'out', tags: [] });
  return { ok: true, moved: true, to, when: whenLabel(to.date, to.time) };
}
/* ── staff: the customer's welcome state, a manual send, the admin setting ── */
function canSend(who){ who = obj(who); if (who.admin || who.office) return true; const r = require('./roles.js').gateText(who.role); return /project\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(require('./apmrole.js').gateText(r)) || /^office/i.test(r); }   /* + patch ROLEADMIN */   /* APMROLE */
async function status(q){
  q = obj(q); const st = (await readState()).st;
  const e = custFind(st, q);
  const keyMatch = e ? e.id : s(q.custId);
  const items = st.items.filter(i => i.custId === keyMatch).slice(-20).map(i => ({ id: i.id, kind: i.kind, label: SAY[i.kind], status: i.status, releaseAt: i.releaseAt, doneAt: i.doneAt || '', why: s(i.result && i.result.why), text: s(i.result && i.result.text), email: s(i.result && i.result.email) }));
  const appts = Object.keys(st.appts).map(k => st.appts[k]).filter(a => a.custId === keyMatch).map(a => ({ id: a.id, when: whenLabel(a.date, a.time), date: a.date, time: a.time, status: a.status, confirmedAt: a.confirmedAt || '', reply: a.reply || null, reminderAt: a.reminderAt || '', notifiedAt: a.notifiedAt || '' }));
  return { ok: true, armed: !!st.armedAt, custId: keyMatch, welcome: e && e.welcome ? { status: e.welcome.status, at: e.welcome.at, sentAt: e.welcome.sentAt || '', via: e.welcome.via || '', how: e.welcome.how || '', by: e.welcome.by || '' } : null,
    hint: st.hints[keyMatch] || null, log: e ? e.log.slice(-15) : [], items, appts, settings: { newProjText: st.settings.newProjText !== false } };
}
async function apptFlags(ids){ const st = (await readState()).st; const o = {}; (Array.isArray(ids) ? ids : Object.keys(st.appts)).forEach(id => { const a = st.appts[s(id)]; if (a) o[a.id] = { confirmed: !!a.confirmedAt, replied: !!a.reply, reply: a.reply ? a.reply.text : '', status: a.status }; }); return { ok: true, flags: o }; }
/* "Send welcome" / "Resend welcome" / "Send new-project text" by a person (admin, office, PM) — any customer type */
async function manual(b, who){
  b = obj(b); who = obj(who);
  if (!canSend(who)) return { ok: false, code: 403, error: 'Only an admin, the office or a PM sends the welcome.' };
  const kind = b.kind === 'newproj' ? 'newproj' : 'welcome';
  const pz0 = await _D.pause(), waMan = pz0.paused && pz0.real && kind === 'welcome' && waOn();   /* patch WELCOMEAPPR (owner 12/15): until Jan 1 a staff "Send welcome" becomes an approval card */
  if (pz0.paused && !waMan) return { ok: false, code: 409, paused: true, error: 'Data-entry mode is on — nothing goes to customers until it is off.' };
  let data = {}; try { data = await _D.data(); } catch (e) { return { ok: false, code: 503, error: 'The CRM could not be read just now.' }; }
  const custRec = arr(data.customers).find(x => s(x.id) === s(b.custId)) || null;
  let job = s(b.pid) ? projects(data).find(p => s(p.id) === s(b.pid)) || null : null;
  const lead = s(b.leadId) ? arr(data.leads).find(l => s(l.id) === s(b.leadId)) || null : null;
  let c = job ? customerOf(data, 'job', job) : lead ? customerOf(data, 'lead', lead) : null;
  if (!c && custRec) { const ph = phone10(custRec.phone), em = low(custRec.email); c = { id: s(custRec.id), name: s(custRec.name || custRec.company), first: s(custRec.firstName || custRec.name).split(/\s+/)[0], phone: ph, email: okEmail(em) ? em : '', phones: [ph].filter(Boolean), emails: [em].filter(okEmail), cust: custRec }; }
  if (c && custRec && c.id !== s(custRec.id)) c.id = s(custRec.id);
  if (!c || !(c.phone || c.email)) return { ok: false, code: 400, error: 'This customer has no mobile number or e-mail on file.' };
  if (!job) job = latestJob(data, c, null);
  if (kind === 'newproj' && !job) return { ok: false, code: 400, error: 'This customer has no job for a portal link yet.' };
  const ctx = { custId: c.id, name: c.name, first: c.first, phone: c.phone, email: c.email, pid: job ? s(job.id) : '', leadId: lead ? s(lead.id) : '', jobName: job ? s(job.name || job.address) : '', by: low(who.email), byName: s(who.name) };
  let item = null;
  await change(st => {
    const e = custEntry(st, c);
    const up = Object.keys(st.appts).map(k => st.appts[k]).filter(a => a.custId === c.id && a.status === 'set' && a.startMs > now()).sort((x, y) => x.startMs - y.startMs)[0];
    item = queue(st, Object.assign({ kind, releaseAt: iso(now()), auto: false, apptId: kind === 'welcome' && up && !waMan ? up.id : undefined }, waMan ? { pausePass: true, waJob: true } : {}, ctx));
    if (kind === 'welcome') { e.welcome = Object.assign({}, e.welcome || {}, { status: 'held', itemId: item.id, at: iso(now()), via: (e.welcome ? 'resent' : 'sent') + ' by ' + (s(who.name) || low(who.email)), by: s(who.name) || low(who.email), pid: ctx.pid }); }
    if (ctx.pid) e.jobs[ctx.pid] = e.jobs[ctx.pid] || { at: iso(now()), how: kind + ' (by hand)' };
    delete st.hints[c.id];
    logC(e, (kind === 'welcome' ? '👋 Welcome' : '🆕 New-project text') + ' sent by hand', { by: s(who.name) || low(who.email) });
    return true;
  });
  const r = await sendDue({ data, passOnly: waMan || undefined });
  const mine = r.find(x => x.id === item.id) || {};
  const st2 = (await readState()).st, y = st2.items.find(i => i.id === item.id) || {};
  if (mine.ok && mine.january) return { ok: true, sent: false, card: true, status: 'card', say: waMan ? 'Waiting on ✅ Approvals — until ' + require('./startday.js').LABEL + ' an admin or the office approves the welcome (data-entry mode).' : 'Waiting on ✅ Approvals — it goes once an admin or the office approves it.' };   /* WELCOMEAPPR — also after Jan 1: a card was answered "sent" though nothing had gone */
  if (waMan && !mine.ok) return { ok: false, code: 409, paused: true, error: 'Data-entry mode is on — the welcome could not be put on ✅ Approvals' + (y.result && y.result.why ? ' (' + y.result.why + ')' : '') + '.' };
  return { ok: !!mine.ok, sent: !!mine.ok, text: mine.text, email: mine.email, why: s(y.result && y.result.why), status: y.status, held: !!(y.result && y.result.heldTo), error: mine.ok ? '' : 'Not sent' + (y.result && y.result.why ? ' — ' + y.result.why : '') };
}
async function setting(b, who){
  who = obj(who); if (!who.admin) return { ok: false, code: 403, error: 'Only an admin changes this setting.' };
  const on = obj(b).newProjText !== false;
  await change(st => { st.settings = Object.assign({}, st.settings, { newProjText: on, by: s(who.name) || low(who.email), at: iso(now()) }); return true; });
  return { ok: true, settings: { newProjText: on } };
}
/* portal.js sendLink: a job the welcome already carried (its link went by text / e-mail) — no second portal e-mail */
async function covers(pid){ try { const st = (await readState()).st; return Object.keys(st.cust).some(k => { const e = st.cust[k]; const j = obj(e.jobs)[s(pid)]; return !!j && /welcome|newproj/.test(s(j.how)); }); } catch (e) { return false; } }

/* patch CUSTMSG: the appointments this file notifies (srvjobs' separate confirmation card stands down for them — one confirmation, never two) */
async function trackedAppts(){ try { const st = (await readState()).st; const o = {}; Object.keys(st.appts).forEach(k => { o[k] = 1; }); Object.keys(st.base.appts).forEach(k => { o[k] = 1; }); return o; } catch (e) { return null; } }
module.exports = { eventOf, dropBefore, cardSend, syncCards, CARD_KIND, CARD_TYPE, trackedAppts, askMove, replyIntent, KEY, PORTAL, tick, sendDue, reminders, handleReply, status, apptFlags, manual, setting, covers, canSend,
  compose, mailHtml, subjectOf, custKind, WORDS, sendAt, whenLabel, timeLabel, startOf, custType, pmCard, officeCard, isApptRow, isEstimating, isGreen, CONFIRM, linkOf, _D,
  _state: async () => (await readState()).st,   /* patch CUST95: custstale.js reads what a waiting notice is about */
  _t: { load, knownBefore, customerOf, weekend, mondayAt9, importRec, apptNotNew, apptWelcomeOff, jobNotNew, jobWelcomePaused, waOn, portalLive, portalReset: () => { portalSeen = { at: 0, up: false, why: '' }; }, cardWant } };
