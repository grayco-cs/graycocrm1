/* ============================================================================
   GrayCo — STAFF TEXT LEADS, APPOINTMENTS AND SCHEDULE IN (patch STAFFLEAD).   netlify/functions/_lib/stafflead.js

   Owner 12/21 (he texted the GrayCo number "Add this phone number and name as a lead <name> <phone>. Attic build out …" and got
   "your text was not sent to anyone"): "I need to be able to add leads into the system as admin to our lead system so our office can
   see it right away." · "We don't have to say office can see it in leads, just put it in the leads." · "We can reply back with
   appointment and it goes into schedule as appointment, or type appointment in the first text with new lead, or say new appointment
   xxx and that is a lead from that text … make my leads and appointments and schedule jobs from this GrayCo text … by PO, address,
   job name." · "appointment at 230 with mr brown" → my personal schedule. · "If I say 8 that is am … if I say 7pm then it's pm but
   assume 7 is am unless I specify." · "For emergencies … make sure I verify am or pm."

   Called by missed-call.js (the Twilio webhook) BEFORE the other staff text paths (TEXTIN files, clock-out, alert replies), so these
   texts are never relayed to a customer and never answered "not sent to anyone". Anything else → null (goes on as before).

   WHO (by role, never a name): the sender's phone is on exactly ONE active GrayCo staff record (@grayco-cs.com; users list or the
     🔔 "📱 Cell for texts") whose role / profile / title is admin / owner, office, PM, APM, estimator or marketing. Subs, customers,
     supers / crew, shared or unknown numbers → null (their texts go on exactly as before).
   1. A LEAD — "add … as a lead", "new lead", "add (a) lead", "create (a) lead", "lead: …"; or "new appointment <name> <phone> …":
      the phone (normalized), the name (words before the phone, else right after it, else "name is …"), an address (textlead.js
      extract), the rest = the note / scope, a photo / file on the text saved on the lead. Nothing invented: missing = blank. Filed in
      the Lead Inbox (gc_lead_inbox — the CRM's Leads shows it at the top as 📥 New, with the Leads badge / "New lead" toast) by
      website-intake fileLead, source "Text from <role>", created by the sender. No lead text / e-mail / push; nothing EVER goes to
      the lead. The same phone already on an open lead → the note is added there; on a customer / job → the job's 💬 timeline (no
      job → one office To-Do). With "appointment <day> <time>" in the same text → the appointment too (below).
   2. AN APPOINTMENT — "appt / appointment …" ("emergency …" with a time too): on the SENDER's own schedule (gc_kv "gc_text_appts",
      the APPTTEXT store: the sender's CRM adds it as a personal, internal schedule item — never a customer notice). Linked to: the
      new lead; else the ONE live job its PO / street address / job name / customer's full name points to (several → "which job?" with
      up to 3 job names / POs); else, with no name, the lead this person texted in during the last 60 minutes (reply-to-add: just
      "appointment Tue 2pm" or "Tue 2pm"); else "with <name>" → linked only when exactly ONE open lead or live job has that name,
      otherwise a personal appointment titled with the name (no lead made).
   3. SCHEDULE WORK — "schedule <PO / address / job name> <work> Mon–Wed": a work row on that job's company schedule (gc_kv "schedule",
      the CRM's "Schedule work" shape, 8:00–5:00 unless a time is given). Exactly one job or it asks which.
   WHEN: Central time. today / tonight / tomorrow / Mon…Sun / 12/28 (/27); ranges "Mon–Wed", "12/28-12/30", "Mon to Wed". Times
     2pm · 2:30 pm · 14:00 · noon · "at 230" / "at 9" · a bare number right after the day ("tomorrow 10"). No am/pm → 7–11 AM,
     12 noon, 1–6 PM; "am" / "pm" typed always wins. An EMERGENCY (the word emergency, or water / fire / flood … with ASAP / urgent)
     with no am/pm → nothing is assumed: "GrayCo: Emergency — 7 AM or 7 PM? Reply AM or PM." and it waits 30 minutes for "AM" /
     "PM" / "7pm". No day → today; that time already passed today → tomorrow (the answer says the date). No time, or only "morning"
     / "afternoon" → nothing is guessed: "Not added — what day and time?".
   ANSWER (to the sender only — an immediate reply to their own text; never after STOP):
     "GrayCo: Lead added — <name>, <last 4>." · "GrayCo: Already a lead — note added to <name>." · "GrayCo: Not added — I need a
     name and phone." · "GrayCo: Appointment set — <name or job>, Tue 12/22 2:00 PM." · "GrayCo: Scheduled — <job>, <work>, Mon
     12/28–Wed 12/30." · "GrayCo: Not added — …" when unsure.
   Tests: tools/tests/test_STAFFLEAD.mjs.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = phone10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 24); }
function pad(n){ return String(n).padStart(2, '0'); }
function core(){ return require('../portal.js')._core; }
function L(){ return require('../bid-inbox.js')._lib; }
function MC(){ return require('../missed-call.js')._test; }
function TI(){ return require('./textin.js'); }
function TJ(){ return require('./textjob.js'); }   /* patch TEXTJOB: a texted lead / appointment is a job */
function WI(){ return require('../website-intake.js')._lib; }

const SEEN = 'gc_stafflead_seen', CTX = 'gc_stafflead_ctx', CTX_MS = 60 * 60e3, HOLD_MS = 30 * 60e3;
/* ── dependencies (tests may swap these) ── */
const _D = {
  now: () => Date.now(),
  people: async () => obj(await core().kvRead(['users'])),
  alertCells: async () => TI()._D.alertCells(),
  data: async () => obj(await core().kvRead(['leads', 'projects', 'customers', 'gc_deleted_projects'])),
  inbox: async () => arr(await L().kvGet(L().KV)),
  inboxCas: f => L().kvCas(L().KV, f),
  kvCas: (k, f) => L().kvCas(k, f),
  kvGet: k => L().kvGet(k),
  media: url => TI()._D.media(url),
  store: (buf, type, name) => L().storeFile(buf, type, name),
  fileLead: (f, extra) => WI().fileLead(f, extra),
  findCustomer: f => WI().findCustomer(f),
  leadlog: (leadId, entry) => require('./leadlog.js').add(require('./leadlog.js').tok(leadId), entry),
  comms: (pid, o) => require('./comms.js').addMessage(pid, o),
  officeTodo: (id, label, note, extra) => core().officeTodo(id, label, note, extra),
  textAppt: async row => { const w = await core().kvListUpdate('gc_text_appts', l => l.some(x => x && x.id === row.id) ? null : { list: l.concat([row]).slice(-1000), check: l2 => l2.some(x => x && x.id === row.id) }); return !!(w && w.ok); },
  schedAdd: async row => { const w = await core().kvListUpdate('schedule', l => l.some(x => x && x.id === row.id) ? null : { list: l.concat([row]), check: l2 => l2.some(x => x && x.id === row.id) }); return !!(w && w.ok); },
  optedOut: async ph => { try { return !!(await MC().stateGet()).optout[phone10(ph)]; } catch (e) { return false; } },
  sms: (ph, body, from) => require('./custquiet.js').run('staff', () => MC().sendSms(ph, body, from))
};

/* ── who: one active staff record with this phone, by role ── */
const FIELDS = ['phone', 'cell', 'mobile', 'cellPhone', 'smsPhone', 'notifyPhone', 'textPhone', 'workPhone', 'phoneNumber'];
const ROLE_OK = /admin|owner|office|project\s*manager|assistant\s*p(?:m|roject)|(^|[^a-z])a?pm([^a-z]|$)|estimat|marketing/;
const NOT_STAFF = /\b(sub|subcontractor|customer|client|vendor|supplier|homeowner|agency|portal)\b/i;
function phonesOf(u, cells){
  const out = FIELDS.map(f => phone10(u[f])), pr = obj(u.profile);
  ['phone', 'cell', 'mobile'].forEach(f => out.push(phone10(pr[f])));
  const c = phone10(obj(cells)[low(u.email)]); if (c) out.push(c);
  return out.filter(d => d.length === 10);
}
function activeStaff(u){
  if (!u || !staffEmail(u.email) || u.isSub || u.isCustomer) return false;
  let active = true; try { active = require('./people.js').isActive(u); } catch (e) { active = u.active !== false; }
  return active && !NOT_STAFF.test([u.role, u.profile, u.type, u.kind].map(x => typeof x === 'string' ? x : '').join(' '));
}
function roleOf(u){ return [u.role, typeof u.profile === 'string' ? u.profile : '', u.title, u.jobTitle, u.position].map(low).join(' | '); }
function senderOf(users, ph, cells){
  ph = phone10(ph); if (ph.length !== 10) return null;
  const hits = arr(users).filter(u => phonesOf(u, cells).indexOf(ph) >= 0);
  const emails = Array.from(new Set(hits.map(u => low(u.email))));
  if (emails.length !== 1 || !hits.every(activeStaff)) return null;   /* shared / ambiguous / not staff: not this path */
  const u = hits[0];
  if (!ROLE_OK.test(roleOf(u)) && low(u.payType) !== 'owner') return null;
  return { email: emails[0], name: s(u.name) || emails[0], role: s(u.role) || 'Staff', id: s(u.id), pm: roleWord(roleOf(u)) === 'PM' };
}
function roleWord(role){
  const r = low(role);
  if (/admin|owner/.test(r)) return 'Admin';
  if (/office/.test(r)) return 'Office';
  if (/assistant|(^|[^a-z])apm/.test(r)) return 'APM';
  if (/project\s*manager|(^|[^a-z])pm([^a-z]|$)/.test(r)) return 'PM';
  if (/estimat/.test(r)) return 'Estimator';
  if (/marketing/.test(r)) return 'Marketing';
  return s(role) || 'Staff';
}

/* ── when (Central) ── */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function central(ms){
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms));
  const g = k => (p.find(x => x.type === k) || {}).value;
  return { y: +g('year'), m: +g('month'), d: +g('day'), hm: (g('hour') === '24' ? '00' : g('hour')) + ':' + g('minute') };
}
function ymdAdd(ymd, n){ const [y, m, d] = ymd.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d) + n * 864e5); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); }
function wdOf(ymd){ const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
const DAYW = '(?:today|tonight|tomorrow|tmrw|tmr|(?:next\\s+)?(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|urday|sday)?\\.?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)';
const RANGE = new RegExp('\\b(' + DAYW + ')\\s*(?:-|–|—|to|thru|through|until)\\s*(' + DAYW + ')(?=$|[\\s,.;!])', 'i');
const ONEDAY = new RegExp('\\b(' + DAYW + ')(?=$|[\\s,.;!])', 'i');
const STREETW = '(?:st|street|rd|road|ave|avenue|dr|drive|ln|lane|cv|cove|ct|court|blvd|way|pl|place|cir|circle|pkwy|hwy)';
/* one day word → 'YYYY-MM-DD' (from = the earliest day it may be) */
function dayOf(w, today, from){
  w = low(w).replace(/\.$/, '');
  if (/^(today|tonight)$/.test(w)) return today;
  if (/^(tomorrow|tmrw|tmr)$/.test(w)) return ymdAdd(today, 1);
  const md = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(w);
  if (md) { const mo = +md[1], d = +md[2]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return ''; let y = md[3] ? +md[3] : +today.slice(0, 4); if (y < 100) y += 2000;
    let v = y + '-' + pad(mo) + '-' + pad(d); if (!md[3] && v < today) v = (y + 1) + '-' + pad(mo) + '-' + pad(d); return v; }
  const wm = /^(next\s+)?(sun|mon|tue|wed|thu|fri|sat)/.exec(w); if (!wm) return '';
  const base = from || today, n = (DAYS.indexOf(wm[2]) - wdOf(base) + 7) % 7;
  return ymdAdd(base, n + (wm[1] && !from && n === 0 ? 7 : 0));
}
/* owner 12/21: no am / pm → 7–11 AM, 12 noon, 1–6 PM; "am" / "pm" typed always wins */
function hourFix(h, ampm){ if (ampm) { h = h % 12; if (/p/i.test(ampm)) h += 12; return h; } if (h >= 13 || h === 0) return h; if (h === 12) return 12; if (h >= 1 && h <= 6) return h + 12; return h; }
/* → { date, end, time, dateSet, timeSet, ampm (typed), unclear, rest } — rest = the words with the day / time words taken out.
   force = 'am' | 'pm': the answer to "AM or PM?" (used when the text gave no am / pm) */
function when(text, nowMs, force){
  let t = ' ' + s(text).replace(/\s+/g, ' ') + ' ';
  const c = central(nowMs), today = c.y + '-' + pad(c.m) + '-' + pad(c.d);
  const out = { date: '', end: '', time: '', dateSet: false, timeSet: false, ampm: false, hour: 0, unclear: false, today, nowHm: c.hm };
  const cut = m => { t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); };
  let dayEnd = -1;   /* where the day words were (a bare number right after them is the time) */
  let m = RANGE.exec(t);
  if (m) { const a = dayOf(m[1], today), b = a ? dayOf(m[2], today, a) : ''; if (a && b && b >= a) { out.date = a; out.end = b; out.dateSet = true; dayEnd = m.index; cut(m); } }
  if (!out.dateSet) { m = ONEDAY.exec(t); if (m) { const a = dayOf(m[1], today); if (a) { out.date = a; out.dateSet = true; dayEnd = m.index; cut(m); } } }
  const setT = (h, mi, ap) => { if (h < 0 || h > 23 || mi < 0 || mi > 59) return false; out.hour = h; out.ampm = !!ap; const hh = hourFix(h, ap || force || ''); out.time = pad(hh) + ':' + pad(mi); out.timeSet = true; return true; };
  const bare = d => d.length <= 2 ? [+d, 0] : [+d.slice(0, d.length - 2), +d.slice(-2)];
  m = /\b(?:at\s+|@\s*)?(\d{1,2})(?::?(\d{2}))?\s*([ap])\.?\s?m?\.?(?=$|[\s,.;!])/i.exec(t);
  if (m && +m[1] >= 1 && +m[1] <= 12 && setT(+m[1], +(m[2] || 0), m[3])) cut(m);
  if (!out.timeSet) { m = /\b(\d{1,2}):(\d{2})\b/.exec(t); if (m && setT(+m[1], +m[2], '')) cut(m); }
  if (!out.timeSet) { m = /\bnoon\b/i.exec(t); if (m && setT(12, 0, 'p')) cut(m); }
  if (!out.timeSet) { m = new RegExp('(?:\\bat|@)\\s*(\\d{1,4})\\b(?!\\s*(?:st|nd|rd|th)\\b)(?!\\s+[A-Za-z]+\\s+' + STREETW + '\\b)', 'i').exec(t);
    if (m) { const [h, mi] = bare(m[1]); if (h >= 1 && h <= 23 && setT(h, mi, '')) cut(m); } }
  if (!out.timeSet && dayEnd >= 0) { const tail = t.slice(dayEnd); m = new RegExp('^\\s+(\\d{1,4})\\b(?!\\s*(?:st|nd|rd|th|\\/)\\b)(?!\\s+[A-Za-z]+\\s+' + STREETW + '\\b)').exec(tail);
    if (m) { const [h, mi] = bare(m[1]); if (h >= 1 && h <= 23 && setT(h, mi, '')) t = t.slice(0, dayEnd) + ' ' + tail.slice(m[0].length); } }
  if (!out.timeSet && /\b(morning|afternoon|evening|tonight|sometime|asap|later|after\s*lunch|lunch)\b/i.test(s(text))) out.unclear = true;
  out.rest = t.replace(/\s+/g, ' ').trim();
  return out;
}
/* an appointment's day: none given → today; already passed today → tomorrow */
function apptDay(w){ let d = w.date || w.today; if (!w.dateSet && w.timeSet && w.time <= w.nowHm) d = ymdAdd(w.today, 1); return d; }
function hm12(t){ const h = +t.slice(0, 2); return ((h % 12) || 12) + ':' + t.slice(3) + (h < 12 ? ' AM' : ' PM'); }
function dayWords(d, today){ const [, mo, dd] = d.split('-').map(Number), md = mo + '/' + dd; if (d === today) return 'today'; if (d === ymdAdd(today, 1)) return 'tomorrow ' + md; const w = DAYS[wdOf(d)]; return w[0].toUpperCase() + w.slice(1) + ' ' + md; }
function dayShort(d){ const [, mo, dd] = d.split('-').map(Number), w = DAYS[wdOf(d)]; return w[0].toUpperCase() + w.slice(1) + ' ' + mo + '/' + dd; }
const EMERG = /\bemerg(?:ency|encies|ent)?\b/i;
function isEmerg(text){ const t = s(text); return EMERG.test(t) || (/\b(water|fire|flood(?:ing|ed)?|burst|sewage|leak(?:ing)?)\b/i.test(t) && /\b(asap|urgent|right now|immediately)\b/i.test(t)); }

/* ── the words ── */
const ASK = /\b(?:add|create|make|put|enter|save)\b[^.!?\n]{0,80}?\bas\s+(?:a\s+|new\s+|a\s+new\s+)?lead\b|\bnew\s+lead\b|\b(?:add|create|make|enter|log)\s+(?:a\s+|new\s+|a\s+new\s+|this\s+)?lead\b(?!\s+[A-Z0-9]{4}\b)|^\s*lead\s*[:\-–—]/i;
const APPT_START = /^\s*(?:emerg(?:ency)?\s+)?(?:new\s+|(?:add|set(?:\s+up)?|schedule|book|make)\s+(?:an?\s+)?(?:new\s+)?)?(?:emerg(?:ency)?\s+)?(?:appt|appointment)s?\b[\s:,.\-–—]*/i;
/* TEXTJOB: "new job <name> <phone> …" is a new lead; "estimate / site visit / inspection <name> <phone> … Mon 2pm" is an appointment (with a phone number only — else as before) */
const JOB_START = /^\s*(?:please\s+)?(?:(?:add|create|make|start)\s+(?:an?\s+)?(?:new\s+)?|new\s+)job\b[\s:,.\-–—]*/i, VISIT_START = /^\s*(?:new\s+)?(?:estimate|site\s*visit|inspection|walk\s*-?\s*thr(?:ough|u))\b[\s:,.\-–—]*/i;
const EMERG_START = /^\s*emerg(?:ency)?\b[\s:,.\-–—]*/i;
const APPT_WORD = /\b(?:appt|appointment)s?\b/i;
const SCHED_START = /^\s*schedule\b(?!\s+(?:an?\s+)?(?:appt|appointment))[\s:,.\-–—]*/i;
const AMPM_ONLY = /^\s*(?:(\d{1,2})(?::(\d{2}))?\s*)?([ap])\.?\s?m\.?\s*[.!]*\s*$/i;
function isLeadAsk(text){ return ASK.test(s(text)); }
const PHONE = /(?:\+?1[\s.-]*)?\(?\b(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})\b/;
const FILL = /^(?:and|with|for|the|this|his|her|their|phone|number|name|cell|is|named|called|lead|of|to|at|please|pls|plz|customer|client|homeowner|on|new)$/i;
const HONOR = /^(mr|mrs|ms|miss|dr)\.?$/i;
function capWord(x){ return x ? x[0].toUpperCase() + x.slice(1) : ''; }
function nameIn(seg, loose){
  const w = s(seg).replace(/[,:;–—-]+$/g, '').replace(/^[,:;.\s–—-]+/, '').split(/\s+/).filter(Boolean);
  while (w.length && FILL.test(w[0].replace(/[^A-Za-z]/g, ''))) w.shift();
  while (w.length && FILL.test(w[w.length - 1].replace(/[^A-Za-z]/g, ''))) w.pop();
  if (!w.length || w.length > 4) return '';
  if (!w.every(x => /^[A-Za-z][A-Za-z'’.-]*$/.test(x))) return '';
  if (!loose && !/^[A-Z]/.test(w[0])) return '';
  return w.map(x => HONOR.test(x) ? capWord(low(x).replace('.', '')) : capWord(x)).join(' ');
}
/* a lead's words → { name, phone, note, address, city, state, zip, email } (blank when not in the words) */
function parse(text){
  const one = s(text).replace(/\r/g, '').replace(/\s+/g, ' ');
  let rest = one; const m = ASK.exec(one);
  if (m) rest = (one.slice(0, m.index).replace(/^\s*(?:please|pls|hey|can you|could you)\b[\s,]*/i, '') + ' ' + one.slice(m.index + m[0].length)).trim();
  rest = rest.replace(JOB_START, '').replace(VISIT_START, '').replace(APPT_START, '').replace(/^[\s:,.;–—-]+/, '');
  const o = { name: '', phone: '', note: '', address: '', city: '', state: '', zip: '', email: '' };
  const pm = PHONE.exec(rest);
  let before = rest, after = '';
  if (pm) { o.phone = pm[1] + pm[2] + pm[3]; before = rest.slice(0, pm.index); after = rest.slice(pm.index + pm[0].length); }
  const said = /\b(?:name\s+is|named|called)\s+([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){0,2})/.exec(rest);
  let nameSeg = '';
  if (said) { o.name = nameIn(said[1]); nameSeg = said[0]; }
  if (!o.name && pm) { const n = nameIn(before); if (n) { o.name = n; nameSeg = before; } }
  if (!o.name && pm) { const a = /^[\s,:;–—-]*([^,.;\n]{1,60})/.exec(after); let n = a ? nameIn(a[1]) : '';
    if (!n && a) { const w2 = /^\s*([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){0,2})(?=\s|$)/.exec(a[1]); if (w2) { n = nameIn(w2[1]); if (n) a[1] = w2[1]; } }
    if (n) { o.name = n; nameSeg = a[1]; } }
  if (!o.name && !pm) { const a = /^([^,.;\n]{1,60})/.exec(rest); const n = a ? nameIn(a[1]) : ''; if (n) { o.name = n; nameSeg = a[1]; } }
  let note = rest;
  if (pm) note = note.replace(pm[0], ' ');
  if (nameSeg && o.name) note = note.replace(nameSeg, ' ');
  note = note.replace(/^\s*(?:and|with)\b/i, ' ').replace(/\s+([.,;])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s:,.;–—-]+/, '').trim();
  o.note = clip(note, 1200);
  try { const ex = require('./textlead.js').extract(note); ['address', 'city', 'state', 'zip', 'email'].forEach(k => { if (ex[k]) o[k] = s(ex[k]); }); } catch (e) {}
  return o;
}

/* ── lookups ── */
function leadPhones(l){
  const c = obj(l.contact), ex = obj(l.leadExtra);
  return [c.phone, l.phone, l.contactPhone, l.clientPhone, l.customerPhone, l.cell, ex.smsFrom].map(phone10).filter(x => x.length === 10);
}
function openInbox(l){ return !!l && !l.stub && !l.deleted && !l.dismissed && !l.archived && !l.mergedInto && !/^(lost|dead|won|converted|deleted|dismissed|archived|not bidding)$/i.test(s(l.status || l.stage)); }
function openCrm(l){ let ok = x => !!x && !x.deleted; try { ok = require('./leadscore.js').openLead || ok; } catch (e) {} try { return ok(l); } catch (e) { return false; } }
function leadName(l){ const c = obj(l.contact); return s(c.name || l.name || l.client || l.customer || obj(l.leadExtra).contactName || l.title) || 'the lead'; }
function liveJobs(data){
  const dead = {}; (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).forEach(x => { dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  return arr(data.projects).filter(p => p && s(p.id) && !dead[s(p.id)] && p.deleted !== true && p._deleted !== true && !s(p.mergedInto) && !/^(lost|dead|cancell?ed|declined|deleted|void|merged|closed)/i.test(s(p.status)));
}
function poOf(p){ return s(p.autoPO || p.po || p.poNumber); }
function jobLabel(p){ const po = poOf(p); return clip((po ? po + ' ' : '') + (s(p.name) || s(p.client) || 'job'), 50); }
function normT(v){ return ' ' + low(v).replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/\bstreet\b/g, 'st').replace(/\broad\b/g, 'rd').replace(/\bavenue\b/g, 'ave').replace(/\bdrive\b/g, 'dr').replace(/\blane\b/g, 'ln').replace(/\bcove\b/g, 'cv').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
/* the one live job the words point to (PO → street address → job name → customer's full name); several → { many: [jobs] } */
function findJob(text, jobs){
  const raw = s(text), tx = normT(raw);
  const level = (list, by) => list.length === 1 ? { job: list[0], by } : list.length > 1 ? { many: list, by } : null;
  const toks = {}; (raw.match(/\b[A-Za-z]{1,2}-?\d{3,6}\b/g) || []).forEach(x => { toks[x.replace('-', '').toUpperCase()] = 1; });
  const pod = []; const re = /\bp\.?\s?o\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*([a-z]{0,2}-?\d{3,6})\b/gi; let m; while ((m = re.exec(raw))) pod.push(m[1].replace(/\D/g, ''));
  let r = level(jobs.filter(p => { const po = poOf(p).replace('-', '').toUpperCase(); return po && (toks[po] || pod.indexOf(po.replace(/\D/g, '')) >= 0); }), 'PO'); if (r) return r;
  const am = /(?:^|\s)(\d{1,6})\s+(?:(?:n|s|e|w|north|south|east|west)\s+)?([a-z][a-z0-9]+)/.exec(tx);
  if (am) { r = level(jobs.filter(p => { const a = normT(p.address || p.jobAddress || p.street); const k = /^\s*(\d{1,6})\s+(?:(?:n|s|e|w|north|south|east|west)\s+)?([a-z][a-z0-9]+)/.exec(a); return k && k[1] === am[1] && k[2] === am[2]; }), 'address'); if (r) return r; }
  const has = v => { const n = normT(v); return n.trim().length >= 4 && tx.indexOf(n) >= 0; };
  r = level(jobs.filter(p => has(p.name)), 'job name'); if (r) return r;
  r = level(jobs.filter(p => { const n = normT(p.client || p.customer || p.clientName).trim(); return n.split(' ').length >= 2 && has(n); }), 'customer'); if (r) return r;
  return null;
}
function evidenceOut(text, p, by){
  let t = ' ' + s(text) + ' ';
  if (by === 'PO') { const po = poOf(p), d = po.replace(/\D/g, '');
    t = t.replace(new RegExp('\\b(?:p\\.?\\s?o\\.?\\s*(?:#|no\\.?|number)?\\s*[:#]?\\s*)?#?' + po.replace(/[^A-Za-z0-9]/g, '').split('').join('-?') + '\\b', 'i'), ' ');
    if (d) t = t.replace(new RegExp('\\bp\\.?\\s?o\\.?\\s*(?:#|no\\.?|number)?\\s*[:#]?\\s*[a-z]{0,2}-?' + d + '\\b', 'i'), ' '); }
  if (by === 'address') t = t.replace(/\b\d{1,6}\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?[A-Za-z][A-Za-z0-9]*(?:\s+(?:st|street|rd|road|ave|avenue|dr|drive|ln|lane|cv|cove|ct|court|blvd|boulevard|way|pl|place|cir|circle|pkwy|parkway|hwy|highway|ter|terrace|trl|trail|loop|pike)\b\.?)?/i, ' ');
  if (by === 'job name' || by === 'customer') { const v = by === 'job name' ? s(p.name) : s(p.client || p.customer || p.clientName); const words = v.split(/\s+/).map(w => w.replace(/[^A-Za-z0-9]/g, '')).filter(Boolean); if (words.length) t = t.replace(new RegExp('\\b' + words.join('[^A-Za-z0-9]+') + '\\b', 'i'), ' '); }
  return t.replace(/\s+/g, ' ').replace(/^[\s:,.;–—-]+|[\s:,;–—-]+$/g, '').trim();
}
/* "with Mr Brown" / "for Smith" → the name (lower case is fine) */
function withName(rest){
  const m = /\b(?:with|w\/)\s+((?:(?:mr|mrs|ms|miss|dr)\.?\s+)?[A-Za-z][A-Za-z'’-]*(?:\s+[A-Za-z][A-Za-z'’-]*){0,2})/i.exec(rest);
  if (!m) return '';
  const keep = [];
  for (const x of m[1].split(/\s+/)) { if (/^(at|on|about|re|to|for|the|a|an|and|walkthrough|walk|estimate|meeting|inspection|job|site|visit|call|water|fire|leak|roof|flood|emergency)$/i.test(x)) break; keep.push(x); }
  return nameIn(keep.join(' '), true);
}
function nameMatches(name, full){
  const want = low(name).split(/\s+/).filter(x => x && !HONOR.test(x)), have = normT(full);
  return want.length > 0 && want.every(w => have.indexOf(' ' + w.replace(/[^a-z0-9]/g, '') + ' ') >= 0);
}

/* ── texting back (the sender only) ── */
async function answer(ph, text, to){
  try { if (await _D.optedOut(ph)) return { ok: false, skipped: 'texted STOP' }; } catch (e) {}
  const from = phone10(to); try { return await _D.sms(ph, text, from.length === 10 ? '+1' + from : ''); } catch (e) { return { ok: false, why: s(e && e.message) }; }
}
async function keepFiles(p, at){
  const n = Math.min(10, Math.max(0, parseInt(p.NumMedia, 10) || 0)), files = [];
  for (let i = 0; i < n; i++) {
    let type = low(s(p['MediaContentType' + i]).split(';')[0]); if (/smil|text\/plain/.test(type)) continue;
    let r = null; try { r = await _D.media(s(p['MediaUrl' + i])); } catch (e) { r = null; }
    if (!r || !r.ok || !r.buf || !r.buf.length) continue;
    if (!type || type === 'application/octet-stream') type = s(r.type) || 'application/octet-stream';
    if (type === 'image/jpg') type = 'image/jpeg';
    const ext = (type.split('/')[1] || 'bin').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
    const name = (/^image\//.test(type) ? 'Photo' : 'File') + ' texted ' + at.slice(0, 10) + (n > 1 ? ' ' + (files.length + 1) : '') + '.' + ext;
    let st = null; try { st = await _D.store(r.buf, type, name); } catch (e) { st = null; }
    if (st && st.stored && st.ref) files.push({ name, type, size: r.buf.length, ref: st.ref, hash: s(st.hash), via: '📱 text' });
  }
  return files;
}
/* per sender: the lead they texted in last (60 min) and an emergency waiting for AM / PM (30 min) */
async function ctxOf(email){ try { return obj(obj(await _D.kvGet(CTX))[low(email)]); } catch (e) { return {}; } }
async function ctxPut(email, f){ try { await _D.kvCas(CTX, v => { const st = obj(v), cut = _D.now() - 24 * 3600e3; Object.keys(st).forEach(k => { const x = obj(st[k]); if (!(Date.parse(x.at || x.lead && x.lead.at || x.hold && x.hold.at) > cut)) delete st[k]; }); const me = obj(st[low(email)]); f(me); me.at = new Date(_D.now()).toISOString(); st[low(email)] = me; return st; }); } catch (e) {} }
function freshLead(c){ const l = obj(c.lead); return l.leadId && _D.now() - Date.parse(l.at || 0) <= CTX_MS ? l : null; }
function freshHold(c){ const h = obj(c.hold); return h.body && _D.now() - Date.parse(h.at || 0) <= HOLD_MS ? h : null; }

/* ── 1. the lead ── */
async function makeLead(who, f, files, sid, at){
  const lp = phone10(f.phone), src = 'Text from ' + roleWord(who.role);
  const noteLine = '📱 ' + new Date(_D.now()).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '') + ' — texted in by ' + who.name + ': ' + (f.note || '(no note)');
  let inboxHit = null;
  try { inboxHit = (await _D.inbox()).find(l => openInbox(l) && leadPhones(l).indexOf(lp) >= 0) || null; } catch (e) { inboxHit = null; }
  if (inboxHit) {
    await _D.inboxCas(v => { const items = Array.isArray(v) ? v : []; const it = items.find(x => x && x.id === inboxHit.id); if (!it) return undefined;
      it.notes = (Array.isArray(it.notes) ? it.notes : []).concat([noteLine]);
      if (f.note) it.scope = clip((s(it.scope) ? s(it.scope) + '\n' : '') + f.note, 1200);
      if (files.length) it.files = (Array.isArray(it.files) ? it.files : []).concat(files);
      it.updatedAt = at; return items; });
    return { action: 'noted', leadId: s(inboxHit.id), name: leadName(inboxHit), phone: lp, rec: Object.assign({}, inboxHit, { name: leadName(inboxHit), phone: lp, leadKind: /commercial|bid/i.test(s(inboxHit.type)) ? 'Commercial' : '', type: '' }) };
  }
  let data = {}; try { data = await _D.data(); } catch (e) { data = {}; }
  const crmHit = arr(data.leads).find(l => openCrm(l) && leadPhones(l).indexOf(lp) >= 0);
  if (crmHit) {
    try { await TJ().note({ leadId: s(crmHit.id), who, sid, at, text: f.note || (files.length ? 'Texted ' + files.length + ' file' + (files.length === 1 ? '' : 's') : ''), files }); } catch (e) {}   /* TEXTJOB: in the lead's notes, the files with it */
    try { await _D.leadlog(s(crmHit.id), { id: 'stafflead_' + sid, kind: 'note', dir: 'in', via: '📱 text', at, from: { name: who.name, email: who.email }, to: [], cc: [], subject: '📱 Note texted in by ' + who.name, text: f.note || '(no note)', files: files.map(x => x.name) }); } catch (e) {}
    return { action: 'noted', leadId: s(crmHit.id), name: leadName(crmHit), phone: lp, rec: Object.assign({}, crmHit, { name: leadName(crmHit), phone: lp }) };
  }
  let cust = null; try { cust = await _D.findCustomer({ phone: lp, email: '', name: f.name, address: f.address, city: f.city, state: f.state, zip: f.zip, type: 'estimate', company: '' }); } catch (e) { cust = null; }
  if (cust) {
    const cname = s(cust.client) || f.name;
    if (cust.pid) { try { await TJ().note({ pid: s(cust.pid), who, sid, at, text: f.note }); await TJ().photos({ pid: s(cust.pid), who, sid, at, text: f.note, files }); } catch (e) {}   /* TEXTJOB: in the job's notes / photos */
      try { await _D.comms(cust.pid, { id: 'stafflead_' + sid, kind: 'note', dir: 'in', at, from: who.name, fromName: who.name, text: noteLine }); } catch (e) {} }
    else { try { await _D.officeTodo('stafflead_' + sid, '📱 Note on customer ' + clip(cname, 60) + ' (texted by ' + clip(who.name, 40) + ')', noteLine, { kind: 'stafflead', phone: tidy(lp) }); } catch (e) {} }
    return { action: 'customer', pid: s(cust.pid), name: cname, phone: lp, todo: !cust.pid };
  }
  const lf = { type: 'estimate', name: f.name, email: f.email, phone: lp, address: f.address, city: f.city, state: f.state, zip: f.zip, message: f.note, company: '', service: '', property: '', bestTime: '',
    damageDate: '', carrier: '', claimFiled: '', claimNumber: '', project: '', bidDue: '', plansLink: '', buildings: '', plan: '', urgency: '' };
  let r = null;
  try {
    r = await _D.fileLead(lf, { sid: hash('stafflead|' + sid), screened: true, customer: null, source: src, how: 'texted in by ' + who.name + ' (' + roleWord(who.role) + ')', formLabel: src, title: f.name, notes: [noteLine],
      leadExtra: { staffText: true, websiteLead: false, addedBy: who.name, addedByEmail: who.email, createdBy: who.email, createdByName: who.name, leadSource: src, noOutreach: true },
      patch: { websiteLead: false, origin: 'text', sourceKind: 'staff_text', createdBy: who.email, createdByName: who.name, addedBy: who.name, files } });
  } catch (e) { r = null; }
  if (!r || !r.id) return { action: 'failed' };
  return { action: r.action === 'merged' ? 'noted' : 'added', leadId: s(r.id), name: r.action === 'merged' ? leadName(r.rec || {}) : f.name, phone: lp, rec: { name: f.name, phone: lp, email: f.email, address: f.address, city: f.city, state: f.state, zip: f.zip, scope: f.note, source: src } };
}

/* ── 2. the appointment (the sender's own schedule) ── */
async function saveAppt(who, w, o, body, at, emerg){
  const d = apptDay(w), eh = Math.min(23, +w.time.slice(0, 2) + 1);
  const row = { id: 'TA_' + hash('stafflead|' + o.sid + '|' + d + w.time), kind: 'appointment', date: d, time: w.time, endTime: pad(eh) + ':' + w.time.slice(3),
    pid: s(o.pid), job: clip(o.job, 80), po: s(o.po), title: clip((emerg ? '🚨 Emergency' : 'Appointment') + ' — ' + (o.title || 'appointment'), 100), customer: clip(o.customer, 60), phone: phone10(o.phone),
    address: clip(o.address, 120), leadId: s(o.leadId), code: '', by: who.name, byEmail: low(who.email), text: clip(body, 400), at, via: 'stafflead', emergency: emerg || undefined };
  let ok = false; try { ok = await _D.textAppt(row); } catch (e) { ok = false; }
  return { ok, row, words: dayWords(d, w.today) + ' ' + hm12(w.time) };
}
/* an emergency with a time and no am / pm: ask, and keep the text 30 minutes */
async function holdAmPm(who, body, sid, w, link){
  await ctxPut(who.email, me => { me.hold = { body: clip(body, 1600), sid, at: new Date(_D.now()).toISOString(), link: link || null }; });
  const h = (w.hour % 12) || 12, mi = w.time.slice(3), t = h + (mi !== '00' ? ':' + mi : '');
  return 'GrayCo: Emergency — ' + t + ' AM or ' + t + ' PM? Reply AM or PM.';
}

/* ── the appointment from its words (w = when(...)); link = a lead already made / held ── */
async function apptFlow(who, body, sid, at, w, link, out, say){
  const emerg = isEmerg(body);
  if (!w.timeSet) { out.action = 'when'; return say('GrayCo: Not added — what day and time?'); }
  if (emerg && !w.ampm && !w.forced) { out.action = 'ampm'; return say(await holdAmPm(who, body, sid, w, link)); }
  let o = link ? Object.assign({ sid }, link) : null;
  let data = {}; try { data = await _D.data(); } catch (e) { data = {}; }
  const jobs = liveJobs(data), rest = w.rest.replace(EMERG, ' ').replace(/\s+/g, ' ').trim(), nm = o ? '' : withName(rest);
  if (!o && !nm) {
    const fj = findJob(rest, jobs);
    if (fj && fj.many) { out.action = 'which'; return say('GrayCo: Not added — which job? ' + fj.many.slice(0, 3).map(jobLabel).join(' / ') + '. Text again with the PO.'); }
    if (fj && fj.job) { const J = fj.job, what = evidenceOut(rest, J, fj.by).replace(/^(?:for|on|at|-)\s+/i, '');
      o = { sid, pid: s(J.id), job: s(J.name), po: poOf(J), title: jobLabel(J) + (what && what.length <= 40 ? ' — ' + what : ''), customer: s(J.client), address: s(J.address || J.jobAddress), shown: jobLabel(J) }; }
  }
  if (!o && !nm) { const l = freshLead(await ctxOf(who.email)); if (l) o = { sid, leadId: l.leadId, pid: s(l.pid), po: s(l.po), title: l.name, customer: l.name, phone: l.phone, address: l.address, shown: l.name }; }
  if (!o && nm) {
    let inbox = []; try { inbox = await _D.inbox(); } catch (e) { inbox = []; }
    const hits = inbox.filter(l => openInbox(l) && nameMatches(nm, leadName(l))).map(l => ({ kind: 'lead', id: s(l.id), leadKind: /commercial|bid/i.test(s(l.type)) ? 'Commercial' : '', phone: leadPhones(l)[0] || '', address: s(l.address) }))
      .concat(arr(data.leads).filter(l => openCrm(l) && nameMatches(nm, leadName(l))).map(l => ({ kind: 'lead', id: s(l.id), phone: leadPhones(l)[0] || '', address: s(l.address) })))
      .concat(jobs.filter(j => nameMatches(nm, s(j.client || j.customer || j.clientName))).map(j => ({ kind: 'job', id: s(j.id), job: s(j.name), po: poOf(j), address: s(j.address || j.jobAddress) })));
    /* TEXTJOB: a lead and the job made from it are one place */
    const jh = hits.filter(x => x.kind === 'job'), own = jh.length === 1 ? s((jobs.find(j => s(j.id) === jh[0].id) || {}).leadId) : '', one = jh.length === 1 && hits.every(x => x === jh[0] || TJ().crmLeadId(x.id) === own) ? jh[0] : null;
    const h = one || (hits.length === 1 ? hits[0] : null); if (one) { const lh = hits.find(x => x.kind === 'lead'); if (lh) { one.leadId = lh.id; one.phone = lh.phone; } }
    o = { sid, title: nm, customer: nm, shown: nm, leadId: h ? (h.kind === 'lead' ? h.id : s(h.leadId)) : '', pid: h && h.kind === 'job' ? h.id : '', job: h ? s(h.job) : '', po: h ? s(h.po) : '', phone: h ? s(h.phone) : '', address: h ? s(h.address) : '', leadKind: h ? s(h.leadKind) : '' };
    out.linked = h ? h.kind : '';
  }
  if (!o) { const what = rest.replace(/^(?:for|on|at|-)\s+/i, '').trim(); o = { sid, title: clip(what, 60) || 'Appointment', customer: '', shown: clip(what, 40) || 'appointment' }; }
  /* patch TEXTJOB (owner 12/23): a customer's appointment is on their JOB — a lead with no job yet gets its job now (a bid lead never) */
  let jobMade = '';
  if (!o.pid && o.leadId && phone10(o.phone).length === 10) { const J = await jobFor(who, { id: o.leadId, name: o.customer, phone: o.phone, address: o.address, leadKind: o.leadKind }, data, '', sid, at); if (J && J.ok) { o.pid = J.pid; o.po = J.po; o.job = J.name; if (!o.address) o.address = J.address; if (J.made) jobMade = ' Job ' + J.po + ' made.'; } }
  const a = await saveAppt(who, w, o, body, at, emerg);
  if (a.ok && o.pid) { try { a.sched = await TJ().addAppt({ who, appt: a.row, pid: o.pid, leadId: o.leadId, address: o.address, at }); } catch (e) { a.sched = { ok: false }; } out.sched = !!a.sched.ok; out.pid = o.pid; }
  if (!a.ok) { out.action = 'failed'; return say('GrayCo: Not added — the appointment could not be saved. Add it in the CRM.'); }
  out.action = out.action === 'added' || out.action === 'noted' || out.action === 'customer' ? out.action : 'appt'; out.appt = 'added'; out.apptRow = a.row;
  return say((out.head ? out.head + ' ' : 'GrayCo: ') + 'Appointment set — ' + clip(o.shown || o.title, 40) + ', ' + a.words + '.' + jobMade);
}
/* patch TEXTJOB: the ONE job of a lead (made when it has none). A lead that is a GC / commercial bid gets none from an appointment text. */
async function jobFor(who, lead, data, said, sid, at){
  const id = TJ().crmLeadId(lead.id), full = arr(data && data.leads).find(l => s(l.id) === id) || null;
  const L0 = Object.assign({}, full || {}, { id, name: s(lead.name) || (full ? leadName(full) : ''), phone: s(lead.phone) || (full ? leadPhones(full)[0] : ''), address: s(lead.address) || s(full && full.address) });
  ['email', 'city', 'state', 'zip', 'scope', 'source'].forEach(k => { if (s(lead[k])) L0[k] = lead[k]; });
  if (TJ().isBid(Object.assign({}, full || {}, lead.leadKind ? { leadKind: lead.leadKind } : {})) && !TJ().jobOf(data.projects, id, full, [])) return { ok: false, why: 'a bid lead' };
  if (lead.leadKind) L0.leadKind = lead.leadKind;
  try { return await TJ().ensureJob({ who, lead: L0, said, sid, at }); } catch (e) { return { ok: false, why: s(e && e.message) }; }
}

/* ── the webhook's call: null = not one of these texts (goes on as before) ── */
async function inbound(p){
  const ph = phone10(p && p.From), body = s(p && p.Body);
  if (ph.length !== 10 || !body) return null;
  const hasPh = PHONE.test(body), leadAsk = isLeadAsk(body) || (hasPh && JOB_START.test(body)), apptStart = APPT_START.test(body) || (!leadAsk && hasPh && VISIT_START.test(body) && when(body, Date.now()).timeSet), sched = SCHED_START.test(body), ampmOnly = AMPM_ONLY.test(body);
  const emergStart = !apptStart && EMERG_START.test(body) && when(body, Date.now()).timeSet;
  const bareWhen = !leadAsk && !apptStart && !sched && !emergStart && body.split(/\s+/).length <= 5 && /\d|today|tomorrow|tmrw|noon|\b(?:sun|mon|tue|wed|thu|fri|sat)/i.test(body);
  if (!leadAsk && !apptStart && !sched && !emergStart && !bareWhen && !ampmOnly) return null;
  let users = []; try { users = arr((await _D.people()).users); } catch (e) { return null; }
  let cells = {}; try { cells = obj(await _D.alertCells()); } catch (e) { cells = {}; }
  const who = senderOf(users, ph, cells); if (!who) return null;
  const nowMs = _D.now(), at = new Date(nowMs).toISOString(), sid = s(p.MessageSid || p.SmsSid) || hash(ph + '|' + body + '|' + at.slice(0, 16));
  /* what waits for this person: an emergency's AM / PM, the lead they just texted in */
  const c0 = await ctxOf(who.email), hold = freshHold(c0);
  let answerAmPm = null;
  if (hold && (ampmOnly || bareWhen)) { const m = AMPM_ONLY.exec(body); if (m) answerAmPm = m; }
  if (!answerAmPm && ampmOnly && !bareWhen) return null;
  if (!answerAmPm && bareWhen) { const w0 = when(body, nowMs); if (!freshLead(c0) || !w0.timeSet || w0.rest.replace(/[^A-Za-z]/g, '').length > 3) return null; }
  /* a Twilio retry is handled once */
  let fresh = false;
  try { await _D.kvCas(SEEN, v => { const st = obj(v); if (st[sid]) { fresh = false; return undefined; } const keys = Object.keys(st).sort((a, b) => s(st[a]).localeCompare(s(st[b]))); keys.slice(0, Math.max(0, keys.length - 300)).forEach(k => { delete st[k]; }); st[sid] = at; fresh = true; return st; }); } catch (e) { fresh = true; }
  if (!fresh) return { handled: true, staffLead: true, skipped: 'already handled' };
  const out = { handled: true, staffLead: true, by: who.email };
  const say = async t => { out.reply = t; out.sent = await answer(ph, t, p.To); return out; };

  /* the answer to "7 AM or 7 PM?" */
  if (answerAmPm) {
    await ctxPut(who.email, me => { delete me.hold; });
    const hb = hold.body, ap = low(answerAmPm[3]);
    const textFor = APPT_WORD.test(hb) && isLeadAsk(hb) ? hb.slice(APPT_WORD.exec(hb).index) : hb;
    const w = when(textFor.replace(APPT_START, ' ').replace(EMERG_START, ' '), nowMs, ap);
    if (answerAmPm[1]) { const h = +answerAmPm[1] % 12 + (ap === 'p' ? 12 : 0); w.time = pad(h) + ':' + (answerAmPm[2] || w.time.slice(3) || '00'); w.timeSet = true; }
    w.forced = true;
    return apptFlow(who, hb, s(hold.sid) || sid, at, w, hold.link, out, say);
  }

  const files = await keepFiles(p, at);
  /* 3. schedule work on a job */
  if (sched) {
    const w = when(body.replace(SCHED_START, ' '), nowMs);
    let data = {}; try { data = await _D.data(); } catch (e) { data = {}; }
    const fj = findJob(w.rest, liveJobs(data));
    if (!fj) { out.action = 'nojob'; return say('GrayCo: Not added — which job? Text the PO, street address or job name.'); }
    if (fj.many) { out.action = 'which'; return say('GrayCo: Not added — which job? ' + fj.many.slice(0, 3).map(jobLabel).join(' / ') + '. Text again with the PO.'); }
    if (!w.dateSet) { out.action = 'when'; return say('GrayCo: Not added — what day(s)?'); }
    const J = fj.job, work = clip(evidenceOut(w.rest, J, fj.by).replace(/^(?:for|on|at|-)\s+/i, ''), 80) || 'Work';
    const tm = w.timeSet ? w.time : '08:00', te = w.timeSet ? pad(Math.min(23, +w.time.slice(0, 2) + 1)) + ':' + w.time.slice(3) : '17:00';
    const row = { id: 'SCH_TX_' + hash('stafflead|' + sid), title: work, pid: s(J.id), date: w.date, time: tm, endTime: te, assignee: '', vendor: '', type: 'work', address: s(J.address || J.jobAddress), notes: '📱 Texted by ' + who.name + ': ' + clip(body, 300),
      scope: 'company', by: who.name, createdBy: who.name, endDateSch: w.end && w.end > w.date ? w.end : '', source: 'text', textId: 'stafflead_' + sid, addedAt: at, createdAt: at };
    let ok = false; try { ok = await _D.schedAdd(row); } catch (e) { ok = false; }
    if (!ok) { out.action = 'failed'; return say('GrayCo: Not added — the schedule could not be saved. Add it in the CRM.'); }
    out.action = 'scheduled'; out.pid = s(J.id); out.row = row;
    return say('GrayCo: Scheduled — ' + jobLabel(J) + ', ' + work + ', ' + dayShort(w.date) + (row.endDateSch ? '–' + dayShort(row.endDateSch) : '') + (w.timeSet ? ' ' + hm12(tm) : '') + '.');
  }

  const wantAppt = apptStart || emergStart || bareWhen || (leadAsk && APPT_WORD.test(body));
  let leadText = body, w = null;
  if (wantAppt) {
    const ai = leadAsk ? APPT_WORD.exec(body) : null;
    w = when(ai ? body.slice(ai.index) : body.replace(APPT_START, ' ').replace(EMERG_START, ' '), nowMs);
    leadText = ai ? (body.slice(0, ai.index) + ' ' + w.rest.replace(APPT_WORD, ' ')).replace(/\s+/g, ' ').replace(/[\s,;:–—-]+$/, '').trim() : w.rest;
  }
  /* 1. a new lead (and "new appointment <name> <phone> …") */
  const f = parse(leadText), hasPhone = phone10(f.phone).length === 10;
  if (leadAsk || (apptStart && hasPhone)) {
    if (!f.name || !hasPhone) { out.action = 'missing'; return say('GrayCo: Not added — I need a name and phone.'); }
    const L1 = await makeLead(who, f, files, sid, at);
    if (L1.action === 'failed') { out.action = 'failed'; return say('GrayCo: Not added — the lead could not be saved. Add it in the CRM (Leads → + New lead).'); }
    out.action = L1.action; out.leadId = L1.leadId; out.pid = L1.pid || '';
    out.head = L1.action === 'added' ? 'GrayCo: Lead added — ' + clip(f.name, 40) + ', ' + L1.phone.slice(-4) + '.'
      : L1.action === 'customer' ? 'GrayCo: Already a customer — note added to ' + clip(L1.name, 40) + (L1.todo ? ' (office To-Do)' : '') + '.'
      : 'GrayCo: Already a lead — note added to ' + clip(L1.name, 40) + '.';
    /* patch TEXTJOB: a new lead is a job right away; one that has a job gets the words there; a lead in the CRM with no job gets it with an appointment */
    let J = null;
    if (L1.leadId) {
      let data = {}; try { data = await _D.data(); } catch (e) { data = {}; }
      const crmL = arr(data.leads).find(l => s(l.id) === TJ().crmLeadId(L1.leadId)) || null, had = TJ().jobOf(liveJobs(data), L1.leadId, crmL, []);
      if (had) { J = { ok: true, pid: s(had.id), po: poOf(had), name: s(had.name), address: s(had.address), made: false };
        try { await TJ().note({ pid: J.pid, po: J.po, who, sid, at, text: f.note }); } catch (e) {} }
      else if (L1.action === 'added') J = await jobFor(who, Object.assign({}, L1.rec || {}, { id: L1.leadId }), data, f.note, sid, at);
      if (J && J.ok) { out.pid = J.pid; if (files.length) { try { out.photos = await TJ().photos({ pid: J.pid, who, sid, at, text: f.note, files }); } catch (e) {} } if (J.made) out.head += ' Job ' + J.po + ' made.'; }
    } else if (L1.pid) J = { ok: true, pid: L1.pid, name: L1.name };
    const jp = J && J.ok ? J.pid : '', jpo = J && J.ok ? s(J.po) : '';
    if (L1.leadId || jp) { try { await TI().ctxPlace(who.email, jp ? { kind: 'job', id: jp, title: s(J.name) || L1.name } : { kind: 'lead', id: TJ().crmLeadId(L1.leadId), title: L1.name }, sid); } catch (e) {} }   /* what they text in the next 10 minutes belongs to it */
    if (L1.leadId) await ctxPut(who.email, me => { me.lead = { leadId: L1.leadId, pid: jp, po: jpo, name: L1.name || f.name, phone: L1.phone, address: f.address, at }; });
    if (!wantAppt) return say(out.head);
    if (!w.timeSet) { out.appt = 'when'; return say(out.head + ' Appointment not added — what day and time?'); }
    const link = { title: L1.name || f.name, customer: L1.name || f.name, shown: L1.name || f.name, phone: L1.phone, address: f.address || s(J && J.address), leadId: L1.leadId, pid: jp || L1.pid || '', po: jpo, leadKind: s(L1.rec && L1.rec.leadKind) };
    if (isEmerg(body) && !w.ampm) { out.appt = 'ampm'; return say(out.head + ' ' + (await holdAmPm(who, body, sid, w, link)).replace(/^GrayCo: /, '')); }
    return apptFlow(who, body, sid, at, w, link, out, say);
  }
  /* 2. an appointment */
  return apptFlow(who, body, sid, at, w, null, out, say);
}

module.exports = { inbound, parse, when, findJob, withName, isLeadAsk, isEmerg, senderOf, roleWord, _D };
