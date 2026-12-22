/* ============================================================================
   GrayCo — 📞 LSA LEAD CALLED → RATE IT IN GOOGLE LSA (patch LSACALLRATE).   netlify/functions/_lib/lsacall.js

   Owner 12/18: "After our PM clicks an LSA lead and calls them they have to enter appointment in the system and since it's an LSA lead
   they need to immediately be asked to fill in that it was a good lead on LSA. If they click on the lead and then don't add an appointment
   then the job is considered a bad lead and they will be asked to put that on LSA and also get a text if it was a good or bad lead and to
   text back good or bad for it." + "make them file the link from that text … they need to file these leads we give them" + "we have 48 hours
   to file … will call back tomorrow … always have 2 days of calling the LSA lead".

   THE CALL: the PM's lead page (#sp=, _lib/sendpm.js) — the 📞 Call tap (POST texts ?lsacall op 'tap') and the saved call outcome
   (sendpm.log kind 'call' → onTrail). An appointment saved there (sendpm.log kind 'appt' → onTrail) is the appointment.
   LSA = smsalert isLsaLead (Google LSA / Local Services source, or an LSA check pending). Everything lives on the lead inbox item
   (gc_kv gc_lead_inbox) as x.lsaRateCall; "rated in Google" is the existing lsaRatedAt (lsarate.markRated — the other LSA reminders stop).
   1. APPOINTMENT on an LSA lead → the rating is recorded good (lsaRateCall.verdict { v:'good', by, email, at, src:'appt' }, lsaCheck 'good'
      when it was still pending), the page shows "This was an LSA lead — mark it GOOD in Google LSA", and ONE text with the LSA link:
      "GrayCo: Rate <first> (LSA) in Google now: <link> · Reply GOOD or BAD when done. CRM: <link>".
   2. NO APPOINTMENT: called, no appointment and no "📞 Will call back tomorrow" by BAD_HOUR (7 PM Central) that day → "Bad lead (no
      appointment)" (x.lsaBadNoAppt) + the same ONE rating text. "Call back tomorrow" (once per lead; the button or a TOMORROW text) →
      a To-Do + one text at CB_HOUR (9 AM) the next day, at least FINAL_LEFT_H (4 h) before Google's deadline (the earlier time); bad then
      only at 7 PM on the callback day or 4 h before the deadline, whichever comes first. Never later than the deadline.
   3. DEADLINE: RATE_WINDOW_H (48 h) after the lead arrived (Google's window). 8 AM reminder each later morning while unrated (one a day,
      at most REMIND_MAX, never past the deadline; then Admin); at 44 h "rate now — 4 h left" + an Admin (Owners, by role) To-Do.
   4. REPLIES: a bare GOOD / BAD / TOMORROW (trimmed, any case) from the cell this module texted for a lead that is still unrated → the
      oldest such lead (the reply says which). Anything else, or another person → null (the normal inbound paths go on).
   5. THE LINK: every LSA link we text / show is crm.grayco-cs.com/lsa/<token> (lsago.js): the open is logged (who, when) and it goes on
      to the lead in Google LSA. Rated after opening it → method 'lsa_link'; else 'text' / 'crm'.
   Texts: staff only (the person who called), never a customer. Quiet hours: employees 6 PM–7 AM, Owners 9 PM–7 AM (Central; weekends
   count for LSA — owner 12/8) — a text that lands inside them is held to 7 AM; a deadline step (the callback, the 44 h warning) moves
   EARLIER instead (lsarate.sendAtOf). No double text: the existing PM deadline text (lsaDue.pmTx) and this rating text are one.
   Runs from the 10-minute scheduled run (bid-alerts remind → tick). No browser timers.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const H = 3600e3;
const RATE_WINDOW_H = 48, BAD_HOUR = 19, CB_HOUR = 9, REMIND_HOUR = 8, FINAL_LEFT_H = 4, REMIND_MAX = 3, KEEP_DAYS = 7;
const BAD_LABEL = 'Bad lead (no appointment)';
const QUIET = { emp: { from: 18, to: 7 }, owner: { from: 21, to: 7 } };
const LSA_LEADS_URL = 'https://ads.google.com/localservices/leads';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : ''; }
function iso(t){ return new Date(t).toISOString(); }
function ms(v){ const t = typeof v === 'number' ? v : Date.parse(s(v)); return isFinite(t) ? t : 0; }
function SA(){ return require('./smsalert.js'); }
function LR(){ return require('./lsarate.js'); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }

/* tests swap these */
const _D = {
  now: () => Date.now(),
  all: async () => SA()._D.inboxAll(),
  cas: async f => { let w = false; await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v); const r = f(l); w = !!r; return r ? l : undefined; }); return w; },
  staff: async () => { const pp = await SA()._D.people(); try { await SA().loadOwners(pp); } catch (e) {} return { list: SA()._r.staffList(pp), owners: SA().lsaAdmins() }; },
  send: (ph, text) => SA()._D.send(ph, text, s(process.env.TWILIO_FROM_ALERTS) || s(process.env.TWILIO_FROM), 'staff'),
  optouts: async () => SA()._D.optouts(),
  team: async email => { try { const pp = await SA()._D.people(); try { await SA().loadOwners(pp); } catch (e) {} return require('./pmtextonly.js').isTeam(pp, SA().ownerEmails(), email); } catch (e) { return false; } },   /* PMTEXTSTRICT */
  bell: async (email, o) => require('./stafftext.js').bell([email], o),
  textLog: r => SA()._D.textLog(r),
  todo: o => SA()._D.officeTask(o),
  done: (ids, why) => SA()._D.tasksDone(ids, why),
  markRated: (id, by) => LR().markRated(id, by),
  trail: () => require('./sendpm.js').events()
};

/* ── the lead ── */
function inboxId(id){ id = s(id); return /^LEADIN-/.test(id) ? 'LI-' + id.slice(7) : id; }
function crmId(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function isLsa(x){ try { return SA()._r.isLsaLead(x, x); } catch (e) { const ex = obj(x && x.leadExtra); return /google\s*lsa|local\s*services/i.test([x && x.source, x && x.leadSource, ex.leadSource].map(s).join(' ')); } }
function arrived(x){ try { return SA()._r.arrivedOf(x); } catch (e) { const ex = obj(x.leadExtra); for (const v of [ex.receivedAt, x.receivedAt, x.createdAt]) { const t = ms(v); if (t) return t; } return 0; } }
function lsaLink(x){ try { return SA().lsaLinkOf(x); } catch (e) { const u = s(obj(obj(x).leadExtra).lsaLink || obj(x).lsaLink); return /^https:\/\//.test(u) ? u : LSA_LEADS_URL; } }
function closed(x){ try { return LR().closedLead(x); } catch (e) { return !!(x.stub || s(x.mergedInto) || /dismiss|merged/.test(low(x.status))); } }
function noPhone(x){ try { return require('./pmlsa.js').noPhone(x); } catch (e) { return false; } }
function lcOf(x){ return obj(obj(x).lsaRateCall); }
function rated(x){ let r = false; try { r = LR().isRated(x); } catch (e) { r = !!s(obj(x).lsaRatedAt); } return r || !!s(lcOf(x).rated && lcOf(x).rated.at); }
function deadlineOf(x){ const a = arrived(x); return a ? a + RATE_WINDOW_H * H : 0; }
function firstOf(x){ x = obj(x); const n = s(obj(x.contact).name || x.contactName || obj(x.leadExtra).contactName).split(/\s+/)[0] || '';
  return n && !/^(google|lsa|caller|unknown|customer|\(?\d)/i.test(n) ? n.slice(0, 20) : 'the caller'; }
function badOn(lc){ return !!(lc.bad && !lc.bad.cleared); }
function pendingCheck(x){ const c = low(x.lsaCheck || obj(x.leadExtra).lsaCheck); return !c || c === 'pending' || c === 'no_answer'; }
function ownerOf(x){ const lc = lcOf(x); return low(lc.callByEmail) || low(x.pmEmail); }

/* ── Central time ── */
function ctParts(t){ try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)), g = k => Number((p.find(y => y.type === k) || {}).value || 0);
  return { y: g('year'), mo: g('month'), d: g('day'), h: g('hour') % 24, mi: g('minute') }; } catch (e) { const d = new Date(t - 6 * H); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; } }
/* <hh:mm> Central on the day of t (+ addDays) */
function ctAt(t, addDays, hh, mm){ const p = ctParts(t), want = Date.UTC(p.y, p.mo - 1, p.d + (addDays || 0), hh, mm || 0); let g = want + 6 * H;
  for (let i = 0; i < 3; i++) { const q = ctParts(g), diff = Date.UTC(q.y, q.mo - 1, q.d, q.h, q.mi) - want; if (!diff) break; g -= diff; } return g; }
function dayOf(t){ const p = ctParts(t); return p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); }
function when(t){ try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return iso(t); } }
function quietAt(t, tier){ const q = QUIET[tier === 'owner' ? 'owner' : 'emp'], h = ctParts(t).h; return h >= q.from || h < q.to; }
/* a text that lands in quiet hours waits for the morning */
function holdUntil(t, tier){ if (!quietAt(t, tier)) return t; return ctParts(t).h >= 7 ? ctAt(t, 1, 7) : ctAt(t, 0, 7); }
/* a deadline step that lands in quiet hours moves EARLIER (lsarate's rule: 5:30 PM / 8:30 PM before) */
function earlier(t, tier){ try { const L = LR(); return L.sendAtOf(t, L.DUE_QUIET[tier === 'owner' ? 'own' : 'emp']); } catch (e) { return t; } }

/* ── the short link through the CRM (lsago.js logs the open) ── */
function secret(){ return 'lsacall|' + (s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) || 'dev'); }
function b64u(b){ return Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function eh(email){ return crypto.createHash('sha256').update(low(email)).digest('hex').slice(0, 6); }
function sig(p){ return b64u(crypto.createHmac('sha256', secret()).update(p).digest()).slice(0, 10); }
function tokenFor(id, email){ const p = b64u(inboxId(id) + '~' + eh(email)); return p + '.' + sig(p); }
function linkFor(id, email){ return site() + '/lsa/' + tokenFor(id, email); }
function crmLink(id){ return site() + '/#leads&lead=' + encodeURIComponent(crmId(id)); }

/* ── texts ── */
function rateText(x, email){ return 'GrayCo: Rate ' + firstOf(x) + ' (LSA) in Google now: ' + linkFor(x.id, email) + ' · Reply GOOD or BAD when done. CRM: ' + crmLink(x.id); }
function cbText(x, email){ const ph = tidy(obj(x.contact).phone || x.phone);
  return 'GrayCo: 📞 Call back ' + firstOf(x) + ' (LSA) today' + (ph ? ' ' + ph : '') + ' — qualify it today: appointment, GOOD or BAD (Google deadline ' + when(deadlineOf(x)) + '). CRM: ' + crmLink(x.id) + ' · Rate in Google: ' + linkFor(x.id, email) + ' · Reply GOOD or BAD when done.'; }
function remindText(x, email){ return 'GrayCo: ⭐ Reminder: rate ' + firstOf(x) + ' (LSA) in Google — due ' + when(deadlineOf(x)) + ': ' + linkFor(x.id, email) + ' · Reply GOOD or BAD when done.'; }
function finalText(x, email){ return 'GrayCo: ⏰ Rate ' + firstOf(x) + ' (LSA) now — 4 h left (due ' + when(deadlineOf(x)) + '): ' + linkFor(x.id, email) + ' · Reply GOOD or BAD when done.'; }

async function who2(email){ let st = { list: [], owners: [] }; try { st = await _D.staff(); } catch (e) {} const p = arr(st.list).find(y => low(y.email) === low(email)) || null;
  return { p, tier: arr2(st.owners).map(low).indexOf(low(email)) >= 0 ? 'owner' : 'emp', st }; }
/* one text to a staff member's cell (never a customer); logged */
async function sendStaff(email, text, x, type){
  const w = await who2(email), ph = d10(w.p && w.p.phone);
  if (!w.p) return { ok: false, skipped: 'not on the staff list' };
  /* PMTEXTSTRICT (owner 12/22): these rating steps started when a PM CALLED his lead and skipped the 12/18 rule — up to six texts a lead.
     A PM / APM / estimator (by position): one 🔔 per lead in the CRM (his ⭐ To-Do is there), no text */
  if (await _D.team(low(email))) { try { await _D.bell(low(email), { kind: 'a_lead', key: 'lsacall:' + s(x.id), title: s(text).replace(/^GrayCo:\s*/, '').replace(/ · Reply GOOD or BAD when done\.?/, ''), link: crmLink(x.id) }); } catch (e) {} return { ok: true, bell: true, ph: '' }; }
  if (ph.length !== 10) return { ok: false, skipped: 'no cell on their CRM record' };
  let opt = {}; try { opt = obj(await _D.optouts()); } catch (e) {}
  if (opt[ph]) return { ok: false, skipped: 'texted STOP' };
  let a = null; try { a = await _D.send(ph, text); } catch (e) { a = { ok: false, error: s(e && e.message) }; }
  try { await _D.textLog({ id: 'TR' + _D.now().toString(36) + Math.random().toString(36).slice(2, 6), at: iso(_D.now()), dir: 'out', phone: ph, text, kind: 'staff', who: s(w.p.name), leadId: s(x.id), type }); } catch (e) {}
  return { ok: !!(a && a.ok !== false && !a.error), ph };
}
/* stamp what was texted (the reply match: this cell, this lead) */
function stampTx(lc, ph, email, t){ if (ph) lc.ph = ph; lc.to = low(email); if (!lc.firstTxAt) lc.firstTxAt = iso(t); lc.lastTxDay = dayOf(t); lc.lastTxAt = iso(t); }

/* ── the times ── */
function badAtOf(x){
  const lc = lcOf(x), c = ms(lc.callAt), dl = deadlineOf(x); if (!c || !dl) return 0;
  const cap = dl - FINAL_LEFT_H * H;
  let b;
  if (lc.cb && ms(lc.cb.cbAt)) b = Math.min(ctAt(ms(lc.cb.cbAt), 0, BAD_HOUR), cap);
  else { let e = ctAt(c, 0, BAD_HOUR); if (c >= e) e = ctAt(c, 1, BAD_HOUR); b = Math.max(Math.min(e, cap), c + 30 * 60e3); }
  return Math.min(b, dl);
}
function cbAtOf(x, t, tier){ const dl = deadlineOf(x); let c = Math.min(ctAt(t, 1, CB_HOUR), dl - FINAL_LEFT_H * H); if (quietAt(c, tier)) c = earlier(c, tier); return c; }
/* the 8 AM reminder for this morning: null (none) | { stop: true } (3 sent → Admin) | { day } */
function remindPlan(x, t){
  const lc = lcOf(x), c = ms(lc.callAt), dl = deadlineOf(x); if (!c || !dl) return null;
  if ((+obj(lc.rem).n || 0) >= REMIND_MAX) return { stop: true };
  if (t >= dl || t < ctAt(t, 0, REMIND_HOUR) || ctParts(t).h >= QUIET.emp.from) return null;
  const day = dayOf(t); if (day <= dayOf(c) || s(obj(lc.rem).day) === day || s(lc.lastTxDay) === day) return null;
  if (lc.cb && dayOf(ms(lc.cb.cbAt)) === day) return null;   /* the 9 AM callback text is that day's text */
  return { day };
}

/* ── a call / an appointment on the trail (sendpm.log) ── */
async function onTrail(ev){
  ev = obj(ev); const kind = s(ev.kind); if (kind !== 'call' && kind !== 'appt') return null;
  const id = inboxId(ev.inboxId || ev.leadId), email = low(ev.byEmail), by = s(ev.by) || email, t = _D.now(), at = iso(t);
  let out = null, send = null;
  await _D.cas(l => { const x = l.find(y => y && (s(y.id) === id || crmId(y.id) === crmId(ev.leadId))); if (!x || x.stub || !isLsa(x)) return undefined;
    const lc = Object.assign({}, lcOf(x)); x.lsaRateCall = lc;
    if (!lc.callAt) { lc.callAt = at; lc.callBy = by; lc.callByEmail = email; }
    lc.calls = (+lc.calls || 0) + (kind === 'call' ? 1 : 0);
    out = { lsa: true, leadId: s(x.id), name: firstOf(x), link: linkFor(x.id, email || ownerOf(x)) };
    if (kind === 'appt') {
      if (!lc.apptAt) lc.apptAt = at;
      if (!lc.verdict) lc.verdict = { v: 'good', by, email, at, src: 'appt' };
      if (pendingCheck(x)) { x.lsaCheck = 'good'; x.leadExtra = Object.assign({}, obj(x.leadExtra), { lsaCheck: 'good' }); x.lsaDecidedBy = by; x.lsaDecidedAt = at; }
      if (badOn(lc)) { lc.bad = Object.assign({}, lc.bad, { cleared: at, why: 'appointment' }); delete x.lsaBadNoAppt; }
      if (rated(x)) out.rated = true; else out.prompt = 'good';
      if (!rated(x) && !lc.tx && email) send = { email };
    }
    x.updatedAt = at; return l; }).catch(() => {});
  if (send) await queueRate(id, send.email, t, true);
  return out;
}
/* the ONE rating text (appointment → now; bad → now or held to 7 AM) */
async function queueRate(id, email, t, now){
  const w = await who2(email), due = holdUntil(t, w.tier); let go = null;
  await _D.cas(l => { const x = l.find(y => y && s(y.id) === id); if (!x) return undefined; const lc = Object.assign({}, lcOf(x)); x.lsaRateCall = lc;
    if (lc.tx) return undefined;
    const pt = obj(obj(x.lsaDue).pmTx);
    if (s(pt.at) && (!s(pt.email) || low(pt.email) === low(email))) { lc.tx = { skipped: 'the existing LSA reminder already reached them', at: iso(t), email: low(email) }; return l; }
    lc.tx = { kind: 'rate', email: low(email), due, at: iso(t) };
    x.lsaDue = Object.assign({}, obj(x.lsaDue), { pmTx: { step: 'lsacall', at: iso(t), email: low(email) } });   /* the existing PM deadline text: already had it */
    if (now && due <= t) { lc.tx.sent = iso(t); go = Object.assign({}, x); }
    return l; }).catch(() => {});
  if (go) await deliver(go, email, rateText(go, email), 'lsa_call_rate', t);
}
async function deliver(x, email, text, type, t){
  const r = await sendStaff(email, text, x, type);
  await _D.cas(l => { const y = l.find(z => z && s(z.id) === s(x.id)); if (!y) return undefined; const lc = Object.assign({}, lcOf(y)); y.lsaRateCall = lc;
    if (r.ok) stampTx(lc, r.ph, email, t); else lc.txErr = { at: iso(t), type, why: s(r.skipped || 'send failed') }; return l; }).catch(() => {});
  return r;
}

/* ── the 📞 Call tap on the PM's lead page ── */
async function tap(leadId, who){
  who = obj(who); const id = inboxId(leadId), at = iso(_D.now()); let okk = false;
  await _D.cas(l => { const x = l.find(y => y && s(y.id) === id); if (!x || x.stub || !isLsa(x)) return undefined; const lc = Object.assign({}, lcOf(x)); x.lsaRateCall = lc;
    if (!lc.callAt) { lc.callAt = at; lc.callBy = s(who.name) || low(who.email); lc.callByEmail = low(who.email); }
    lc.taps = (+lc.taps || 0) + 1; okk = true; return l; }).catch(() => {});
  return okk ? { ok: true } : { ok: false, error: 'Not a Google LSA lead.' };
}

/* ── "📞 Will call back tomorrow" (once per lead) ── */
async function tomorrow(leadId, who, via, sid){
  who = obj(who); const id = inboxId(leadId), t = _D.now(), at = iso(t), email = low(who.email), w = await who2(email);
  let res = null, x0 = null;
  await _D.cas(l => { const x = l.find(y => y && s(y.id) === id); if (!x || x.stub || !isLsa(x)) { res = { ok: false, code: 404, error: 'Not a Google LSA lead.' }; return undefined; }
    const lc = Object.assign({}, lcOf(x));
    if (rated(x)) { res = { ok: false, error: 'Already rated in Google LSA.' }; return undefined; }
    if (lc.cb) { res = { ok: false, error: '"Call back tomorrow" can be used only once per lead — set the appointment or rate it GOOD / BAD today.' }; return undefined; }
    const cbAt = cbAtOf(x, t, w.tier);
    if (cbAt <= t + 30 * 60e3) { res = { ok: false, error: 'Not enough time before Google\'s 48-hour deadline (' + when(deadlineOf(x)) + ') — rate it now.' }; return undefined; }
    x.lsaRateCall = lc;
    if (!lc.callAt) { lc.callAt = at; lc.callBy = s(who.name) || email; lc.callByEmail = email; }
    lc.cb = { at, by: s(who.name) || email, email, via: s(via) || 'crm', cbAt: iso(cbAt) };
    if (sid) lc.sids = arr2(lc.sids).concat([s(sid)]).slice(-10);
    if (badOn(lc)) { lc.bad = Object.assign({}, lc.bad, { cleared: at, why: 'call back tomorrow' }); delete x.lsaBadNoAppt; }
    x.updatedAt = at; x0 = Object.assign({}, x); res = { ok: true, leadId: id, cbAt, cbLabel: when(cbAt), name: firstOf(x), deadline: deadlineOf(x) }; return l; }).catch(() => {});
  if (res && res.ok && x0) {
    try { await _D.todo({ id: 'LSACB_' + id, kind: 'lsa_callback', leadId: id, assignees: [email], prio: 'high', personal: false, addedBy: 'Google LSA', due: dayOf(res.cbAt), dueAt: iso(res.cbAt),
      label: '📞 Call back ' + firstOf(x0) + ' (LSA) — ' + when(res.cbAt) + ' · qualify it that day: appointment, GOOD or BAD',
      note: 'Google\'s deadline to rate it: ' + when(deadlineOf(x0)) + '. Call, then set the appointment, or rate it GOOD / BAD in Google LSA (' + linkFor(id, email) + ').' }); } catch (e) {}
  }
  return res || { ok: false, error: 'Lead not found.' };
}
function arr2(v){ return Array.isArray(v) ? v : []; }

/* ── rated (the GOOD / BAD reply, the CRM button, "I marked it in LSA") ── */
async function rate(leadId, v, who, method, sid){
  who = obj(who); v = low(v); if (v !== 'good' && v !== 'bad') return { ok: false, code: 400, error: 'good or bad?' };
  const id = inboxId(leadId), t = _D.now(), at = iso(t), email = low(who.email), by = s(who.name) || email; let res = null;
  await _D.cas(l => { const x = l.find(y => y && s(y.id) === id); if (!x || x.stub || !isLsa(x)) { res = { ok: false, code: 404, error: 'Not a Google LSA lead.' }; return undefined; }
    const lc = Object.assign({}, lcOf(x)); x.lsaRateCall = lc;
    let m = s(method) || 'crm'; if (m === 'crm' && arr2(lc.opens).some(o => !email || low(o.email) === email)) m = 'lsa_link';
    const rec = { v, by, email, at, method: m };
    lc.log = arr2(lc.log).concat([rec]).slice(-20);
    const already = !!(lc.rated && lc.rated.at);
    if (!already) lc.rated = rec;
    if (!lc.verdict) lc.verdict = { v, by, email, at, src: m };
    if (sid) lc.sids = arr2(lc.sids).concat([s(sid)]).slice(-10);
    if (v === 'good') { if (badOn(lc)) lc.bad = Object.assign({}, lc.bad, { cleared: at, why: 'rated good' }); delete x.lsaBadNoAppt;
      if (pendingCheck(x)) { x.lsaCheck = 'good'; x.leadExtra = Object.assign({}, obj(x.leadExtra), { lsaCheck: 'good' }); x.lsaDecidedBy = by; x.lsaDecidedAt = at; } }
    x.updatedAt = at; res = { ok: true, leadId: id, v, method: m, already, name: firstOf(x), link: linkFor(id, email || ownerOf(x)) }; return l; }).catch(() => {});
  if (res && res.ok) {
    try { await _D.markRated(id, { name: by, email }); } catch (e) {}
    try { await _D.done(['LSACB_' + id, 'LSAOWED_' + id], 'rated ' + v + ' in Google LSA by ' + by); } catch (e) {}
  }
  return res || { ok: false, error: 'Lead not found.' };
}

/* ── a staff text in: a bare GOOD / BAD / TOMORROW for a lead this module texted to that cell (smsalert staffInbound, first) ── */
const REPLY = /^\s*(good|bad|tomorrow)\s*$/i;
async function reply(ph, body, sid){
  const m = REPLY.exec(s(body)); if (!m) return null;
  ph = d10(ph); if (ph.length !== 10) return null;
  const all = await _D.all();
  if (sid && all.some(x => arr2(lcOf(x).sids).indexOf(s(sid)) >= 0)) return { handled: true, skipped: 'already handled' };
  const st = (await who2('')).st, me = arr(st.list).find(p => d10(p.phone) === ph);
  if (!me) return null;
  const pend = all.filter(x => x && !x.stub && isLsa(x) && !closed(x) && !rated(x) && lcOf(x).ph === ph && low(lcOf(x).to) === low(me.email)).sort((a, b) => ms(lcOf(a).firstTxAt) - ms(lcOf(b).firstTxAt));
  if (!pend.length) return null;
  const x = pend[0], word = low(m[1]), who = { name: s(me.name), email: low(me.email) }, more = pend.length - 1, t = _D.now();
  const tail = more ? ' (That was ' + firstOf(x) + '. ' + more + ' more LSA lead' + (more > 1 ? 's' : '') + ' waiting for GOOD / BAD.)' : '';
  let text, r;
  if (word === 'tomorrow') {
    r = await tomorrow(x.id, who, 'text', sid);
    text = r.ok ? 'GrayCo: OK — call back ' + firstOf(x) + ' (LSA) ' + r.cbLabel + '. It is on your To-Do; that day it needs an appointment, GOOD or BAD (Google deadline ' + when(r.deadline) + ').' + (more ? ' ' + more + ' more LSA lead' + (more > 1 ? 's' : '') + ' waiting.' : '')
      : 'GrayCo: ' + firstOf(x) + ' (LSA): ' + r.error;
  } else {
    r = await rate(x.id, word, who, 'text', sid);
    text = r.ok ? 'GrayCo: Thanks — please also mark it ' + word + ' in LSA: ' + linkFor(x.id, who.email) + tail : 'GrayCo: could not save that (' + s(r.error) + ').';
  }
  try { await _D.send(ph, text); } catch (e) {}
  /* the text in is logged by smsalert staffInbound (TEXTLOG: lsa + good) */
  return { handled: true, staff: who.email, staffName: who.name, lsa: s(x.id), lsaCall: word, ok: !!(r && r.ok), good: word === 'good' ? true : word === 'bad' ? false : undefined };
}

/* ── every 10 minutes (bid-alerts remind) ── */
async function tick(){
  const t = _D.now(), out = { checked: 0, bad: [], sent: [], admin: [] };
  if (s(process.env.SMS_ALERTS_OFF) === '1') return Object.assign(out, { off: true });
  let items = (await _D.all()).filter(x => x && !x.stub && isLsa(x) && lcOf(x).callAt && !closed(x) && !noPhone(x));
  out.checked = items.length; if (!items.length) return out;
  /* a saved appointment the hook missed (the trail) counts too */
  let trail = []; try { trail = arr(await _D.trail()); } catch (e) {}
  const apptOn = {}; trail.forEach(e => { if (e && e.kind === 'appt') { apptOn[inboxId(e.inboxId || e.leadId)] = s(e.at); apptOn[crmId(e.leadId)] = s(e.at); } });
  let st = { list: [], owners: [] }; try { st = await _D.staff(); } catch (e) {}
  const tierOf = e => arr2(st.owners).map(low).indexOf(low(e)) >= 0 ? 'owner' : 'emp';
  const jobs = [];
  await _D.cas(l => { let ch = false; jobs.length = 0;
    l.forEach(x => { if (!x || x.stub || !isLsa(x) || closed(x) || noPhone(x)) return; const lc0 = lcOf(x); if (!lc0.callAt) return;
      const lc = Object.assign({}, lc0), dl = deadlineOf(x), em = ownerOf(x), at = iso(t); let touched = false;
      const ap = apptOn[s(x.id)] || apptOn[crmId(x.id)];
      if (ap && !lc.apptAt) { lc.apptAt = ap; if (!lc.verdict) lc.verdict = { v: 'good', by: s(lc.callBy), email: s(lc.callByEmail), at: ap, src: 'appt' }; touched = true; }
      if (!rated(x)) {
        /* bad: called, no appointment / verdict, past the bad time */
        if (!lc.apptAt && !lc.verdict && pendingCheck(x) && !badOn(lc) && t >= badAtOf(x)) {
          lc.bad = { at, label: BAD_LABEL, by: 'auto' }; x.lsaBadNoAppt = { at, label: BAD_LABEL }; touched = true; jobs.push({ kind: 'bad', id: s(x.id), email: em });
        }
        /* the held rating text */
        if (lc.tx && lc.tx.kind === 'rate' && !lc.tx.sent && !lc.tx.dropped) {
          if (t >= dl) { lc.tx = Object.assign({}, lc.tx, { dropped: at }); touched = true; }
          else if (t >= +lc.tx.due) { lc.tx = Object.assign({}, lc.tx, { sent: at }); touched = true; jobs.push({ kind: 'rate', id: s(x.id), email: lc.tx.email }); }
        }
        /* staff quiet hours: nothing below goes out now (the deadline steps were already moved earlier, out of the window) */
        const hush = quietAt(t, tierOf(em)), sentNow = jobs.some(j => j.id === s(x.id)), finAt = dl ? earlier(dl - FINAL_LEFT_H * H, tierOf(em)) : 0;
        /* the existing PM deadline text already reached them for this lead → no reminder / final text from here (Admin is still told) */
        const quietLead = !!(lc.tx && lc.tx.skipped);
        /* the 9 AM callback (asked for by the PM himself) */
        if (!hush && lc.cb && !lc.cb.txAt && t >= ms(lc.cb.cbAt) && t < dl) { lc.cb = Object.assign({}, lc.cb, { txAt: at }); touched = true; jobs.push({ kind: 'cb', id: s(x.id), email: low(lc.cb.email) || em }); }
        /* the 44 h final warning + Admin (no text when one just went for this lead — one text at a time) */
        let finNow = false;
        if (!hush && !lc.fin && dl && t < dl && t >= finAt) {
          const recent = sentNow || t - ms(lc.lastTxAt) < H || quietLead;
          lc.fin = { at, text: !recent }; touched = true; finNow = true; jobs.push({ kind: recent ? 'admin' : 'fin', id: s(x.id), email: em });
        }
        /* the 8 AM reminder */
        const rp = remindPlan(Object.assign({}, x, { lsaRateCall: lc }), t);
        if (rp && rp.stop && !lc.adminFlag) { lc.adminFlag = { at, why: REMIND_MAX + ' reminders, still not rated' }; touched = true; jobs.push({ kind: 'admin', id: s(x.id), email: em }); }
        else if (rp && rp.day && !hush && !finNow && !quietLead && !jobs.some(j => j.id === s(x.id)) && !(!lc.fin && finAt - t < 3 * H) && !(lc.cb && !lc.cb.txAt && t >= ms(lc.cb.cbAt))) { lc.rem = { n: (+obj(lc.rem).n || 0) + 1, day: rp.day, at }; touched = true; jobs.push({ kind: 'rem', id: s(x.id), email: em }); }
      }
      if (touched) { x.lsaRateCall = lc; ch = true; }
    });
    return ch ? l : undefined; }).catch(() => {});
  const fresh = await _D.all(), byId = {}; fresh.forEach(x => { if (x) byId[s(x.id)] = x; });
  for (const j of jobs) {
    const x = byId[j.id]; if (!x) continue;
    if (j.kind === 'bad') { out.bad.push(j.id); await queueRate(j.id, j.email, t, true); continue; }
    if (j.kind === 'rate') { out.sent.push({ id: j.id, kind: 'rate', r: await deliver(x, j.email, rateText(x, j.email), 'lsa_call_rate', t) }); continue; }
    if (j.kind === 'cb') { out.sent.push({ id: j.id, kind: 'cb', r: await deliver(x, j.email, cbText(x, j.email), 'lsa_call_back', t) }); continue; }
    if (j.kind === 'rem') { out.sent.push({ id: j.id, kind: 'rem', r: await deliver(x, j.email, remindText(x, j.email), 'lsa_call_remind', t) }); continue; }
    if (j.kind === 'fin' || j.kind === 'admin') {
      if (j.kind === 'fin') out.sent.push({ id: j.id, kind: 'fin', r: await deliver(x, j.email, finalText(x, j.email), 'lsa_call_final', t) });
      const pmN = s((arr(st.list).find(p => low(p.email) === low(j.email)) || {}).name) || s(x.pm) || j.email;
      try { await _D.todo({ id: 'LSAOWED_' + j.id, kind: 'lsa_owed', leadId: j.id, assignees: arr2(st.owners).map(low), prio: 'high', personal: false, addedBy: 'Google LSA', ownRoute: true,
        label: '⏰ LSA rating owed: ' + firstOf(x) + ' (PM ' + pmN + ') — Google deadline ' + when(deadlineOf(x)),
        note: (j.kind === 'fin' ? '4 hours left' : REMIND_MAX + ' reminders sent') + ' and it is still not rated in Google LSA. Ask ' + pmN + ' to rate it, or rate it in Google LSA yourself.' }); out.admin.push(j.id); } catch (e) {}
    }
  }
  return out;
}

/* ── the CRM: my leads owed a rating; Admin: who owes what ── */
function owedItems(all, t){
  return arr(all).filter(x => x && !x.stub && isLsa(x) && !closed(x) && !noPhone(x) && !rated(x) && ownerOf(x) && t - arrived(x) < KEEP_DAYS * 864e5);
}
function rowOf(x, email, t){
  const lc = lcOf(x), dl = deadlineOf(x), v = lc.verdict ? s(lc.verdict.v) : badOn(lc) ? 'bad' : '';
  return { leadId: s(x.id), crmId: crmId(x.id), name: s(obj(x.contact).name) || s(x.title) || 'Google LSA caller', first: firstOf(x), arrivedAt: arrived(x), deadline: dl, leftH: Math.max(0, Math.round((dl - t) / H)),
    late: t >= dl, verdict: v, src: lc.verdict ? s(lc.verdict.src) : badOn(lc) ? 'noappt' : '', badLabel: badOn(lc) ? BAD_LABEL : '', link: linkFor(x.id, email), cbUsed: !!lc.cb, cbAt: lc.cb ? ms(lc.cb.cbAt) : 0, called: !!lc.callAt };
}
async function mine(email){ email = low(email); const t = _D.now(); return owedItems(await _D.all(), t).filter(x => ownerOf(x) === email || low(x.pmEmail) === email).sort((a, b) => arrived(a) - arrived(b)).map(x => rowOf(x, email, t)); }
async function owed(){
  const t = _D.now(), per = {}; let st = { list: [] }; try { st = await _D.staff(); } catch (e) {}
  owedItems(await _D.all(), t).forEach(x => { const e = ownerOf(x), p = per[e] = per[e] || { email: e, name: s((arr(st.list).find(y => low(y.email) === e) || {}).name) || s(x.pm) || e, n: 0, oldest: null };
    p.n++; if (!p.oldest || arrived(x) < p.oldest.arrivedAt) p.oldest = { leadId: s(x.id), name: s(obj(x.contact).name) || firstOf(x), arrivedAt: arrived(x), leftH: Math.max(0, Math.round((deadlineOf(x) - t) / H)) }; });
  return Object.keys(per).map(k => per[k]).sort((a, b) => b.n - a.n || a.oldest.arrivedAt - b.oldest.arrivedAt);
}
/* texts.js ?lsacall — who = { email, name, admin, office } */
async function api(m, qs, b, who){
  who = obj(who); qs = obj(qs); b = obj(b); const me = low(who.email);
  if (m === 'GET') {
    if (qs.owed && !who.admin) return { code: 403, body: { ok: false, error: 'Admins only.' } };
    const body = { ok: true, items: await mine(me) }; if (qs.owed) body.owed = await owed();
    return { code: 200, body };
  }
  const id = inboxId(b.leadId); if (!id) return { code: 400, body: { ok: false, error: 'Which lead?' } };
  const x = (await _D.all()).find(y => y && s(y.id) === id);
  if (!x) return { code: 404, body: { ok: false, error: 'Lead not found.' } };
  const mineL = ownerOf(x) === me || low(x.pmEmail) === me;
  if (b.op === 'tap') return { code: 200, body: await tap(id, who) };
  if (!(mineL || who.admin || who.office)) return { code: 403, body: { ok: false, error: 'Only the lead\'s PM, the office or an admin.' } };
  if (b.op === 'rate') { const r = await rate(id, b.v, who, b.method === 'lsa_link' ? 'lsa_link' : 'crm'); return { code: r.ok ? 200 : (r.code || 400), body: r }; }
  if (b.op === 'tomorrow') { const r = await tomorrow(id, who, 'crm'); return { code: r.ok ? 200 : (r.code || 400), body: r }; }
  return { code: 400, body: { ok: false, error: 'rate, tomorrow or tap?' } };
}

/* ── /lsa/<token> (lsago.js): log the open, then on to the lead in Google LSA ── */
async function open(tok, ua){
  tok = s(tok).split(/[/?#]/)[0]; const k = tok.lastIndexOf('.'), p = k > 0 ? tok.slice(0, k) : '', sg = k > 0 ? tok.slice(k + 1) : '';
  if (!p || sg !== sig(p)) return { to: LSA_LEADS_URL, logged: false };
  let dec = ''; try { dec = Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch (e) { dec = ''; }
  const i = dec.lastIndexOf('~'), id = i > 0 ? dec.slice(0, i) : '', h = i > 0 ? dec.slice(i + 1) : '';
  if (!id) return { to: LSA_LEADS_URL, logged: false };
  let st = { list: [] }; try { st = await _D.staff(); } catch (e) {}
  const who = arr(st.list).find(y => eh(y.email) === h) || null, t = _D.now(); let to = LSA_LEADS_URL, logged = false;
  await _D.cas(l => { const x = l.find(y => y && s(y.id) === id); if (!x) return undefined; to = lsaLink(x); const lc = Object.assign({}, lcOf(x)); x.lsaRateCall = lc;
    lc.opens = arr2(lc.opens).concat([{ at: iso(t), email: who ? low(who.email) : '', by: who ? s(who.name) : '', ua: s(ua).slice(0, 80) }]).slice(-30);
    if (!lc.linkOpenedAt) lc.linkOpenedAt = iso(t); logged = true; return l; }).catch(() => {});
  if (!logged) { try { const x = (await _D.all()).find(y => y && s(y.id) === id); if (x) to = lsaLink(x); } catch (e) {} }
  return { to, logged };
}

module.exports = { RATE_WINDOW_H, BAD_HOUR, CB_HOUR, REMIND_HOUR, FINAL_LEFT_H, REMIND_MAX, BAD_LABEL, _D, onTrail, tap, tomorrow, rate, reply, tick, mine, owed, api, open,
  tokenFor, linkFor, badAtOf, cbAtOf, remindPlan, deadlineOf, holdUntil, ctAt, rateText };
