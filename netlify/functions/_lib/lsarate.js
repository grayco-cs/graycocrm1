/* ============================================================================
   GrayCo — ⭐ RATE IT IN GOOGLE LSA (patch LSAMM).   netlify/functions/_lib/lsarate.js

   Owner 12/7: the Marketing Manager rates Google LSA leads in the Google LSA app — but only when nobody else did:
     1. at call time the Marketing Manager gets NOTHING;
     2. for the first 24 hours rating the lead in Google LSA is the job of the lead's PM and the office: an office To-Do
        "⭐ Rate it in Google LSA" (id LSARATE_<lead>) for the office role + the lead's PM (not when the PM is an admin);
        the GOOD-lead text says "rate it in Google LSA … reply RATED <code>"; the CRM's 📞 Google calls list has
        "⭐ Rated in Google ✓"; a text "RATED <code>" from any staff cell marks it. Admins never get this step;
     3. not rated after 24 hours → the Marketing Manager's turn (ONE message, daytime only, 7 days a week: a turn that
        lands at night waits for 7 AM Central. Owner 12/8: weekends included — leads sometimes must be rated on a weekend).
        Redacted: call time, service, city, the caller's LAST 4 digits (admin setting "full number" — default off),
        the code, the PM's verdict and comment (scrubbed: no customer name, e-mail, phone, house number). By text to the
        cell on his CRM record when "Marketing Manager gets LSA rating turns" is on, else by e-mail.
        No active Marketing Manager (gc_staff profile 'marketing' + mkt_active) → that turn goes to the admins instead.
     4. his replies: "RATED <code>" marks it rated; "<code> <name>" assigns the lead when it has no PM yet (the same path
        as an admin's assign, logged as by the Marketing Manager); BAD / junk / dispute → refused ("read-only").
   Rated = lsaRatedAt, or qualified in Google (lsaGoogleOkAt), or disputed in Google. Once rated nobody is nagged.
   Who is the Marketing Manager: by profile (mmmsg.managers), never a name.
   LSADUE (owner 12/8): Google's deadline = arrival + 48 h (smsalert LSA_DISPUTE_WINDOW_H). While a lead is NOT rated (isRated) and not
   closed, counted back from the deadline (the same 10-minute tick — no other timer):
     · 8, 6, 4 and 2 h before → the lead's PM ("rate it in Google LSA — due <time>", reply RATED <code>); not when there is no PM, the PM is
       an Owner (Owners have their own step) or not on the staff list (customer data never to subs);
     · 4 h before → the Owners (Owner tier, by role: lsaAdmins). This replaces LEADWATCH's 8-h-left owners' text (smsalert lsaAgeCheck now
       warns at 4 h and leaves an unrated lead's owners' text to this step; its office To-Do stays). A BAD lead whose dispute ladder already
       reached the Owners skips this step (and the ladder skips its owners' text once they had this one);
     · 1 h before → everyone: the PM, the office role, the Marketing Manager (if active), the Owners — one text per person.
     Any day incl. weekends; not emergencies. Owner 12/8 "no texts after 6 PM for employees, admins [Owners] up to 9 PM": an employee step
     that would land 6 PM–7 AM Central goes at 5:30 PM Central before it; an Owner step that would land 9 PM–7 AM at 8:30 PM (earlier, never
     later). Sent directly to the cell (so the staff quiet-hours hold never delays it), e-mail when there is no cell. Each audience (employees /
     Owners) keeps its last step on the lead (lsaDue, claimed by kvCas before sending): never repeated; a missed sweep sends only the latest due
     step, not a backlog. Redacted like the turn: the code, call time, the caller's last 4 — no customer name, e-mail or address.
   OWNWEEK (owner 12/9: "Office gets NO texts for now" · "LSA reminders … in-CRM only for the office. Owners get no text for them"):
     the Owners' 4 h / 1 h steps send nothing; the 1 h step texts the PM + the Marketing Manager only (not the office); with no Marketing
     Manager the 24 h turn is the office's LSARATE_ To-Do (raised to high), never an admin text. Not handled in 48 h → the Owners'
     once-a-day "N items stuck 48 h" text (ownweek.js stuckTick).
   PMLSA (owner 12/18: "Steven is getting too many texts from Lsa and he shouldn't get any leads to him unless they are assigned directly
     from admin or office … all Lsa need to have phone numbers or they need to automatically be marked not good lead"; _lib/pmlsa.js):
     · the PM's deadline text only when an admin / office person (by role) gave him the lead, or it is his own (pmlsa.verdict) — a PM set by
       automation (Auto · …, the 5 PM rule, a released hold, no record) gets none;
     · at most ONE deadline text per lead to the PM: the first due step (lsaDue.pmTx), never repeated — the later steps are in the CRM only
       (his ⭐ To-Do); rating is the Marketing Manager's job (the 24 h turn + the 1 h step, unchanged);
     · an LSA lead with no caller number is marked "📵 No phone number" (pmlsa.sweep, first in the tick) with a To-Do for the
       Marketing Manager role (else the office): no rating text to anyone (no 24 h turn, no deadline step) while it has no number.
   ========================================================================== */
'use strict';
const TURN_MS = 24 * 3600e3, LATE_MS = 120 * 3600e3, KEY = 'gc_lsa_rate', TODO = 'LSARATE_';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function SA(){ return require('./smsalert.js'); }
function PL(){ return require('./pmlsa.js'); }   /* patch PMLSA */
/* PMLSA: an LSA lead with no caller number gets no rating text (the Marketing Manager's 📞 To-Do covers it) */
function noNumber(x){ try { return PL().noPhone(x); } catch (e) { return false; } }
function R(){ return SA()._r; }

/* tests swap these */
const _D = {
  now: () => SA()._D.now(),
  mail: async (to, subject, html) => require('./mktfeat.js').sendMail(to, subject, html),
  todo: o => SA()._D.officeTask(o),
  done: (ids, why) => SA()._D.tasksDone(ids, why),
  core: () => require('../portal.js')._core
};

/* ── who / settings ── */
async function managers(pp){ try { if (!pp) pp = await SA()._D.people(); return require('./mmmsg.js').managers(pp); } catch (e) { return []; } }
function cfgOf(set){ const m = obj(obj(set).mm); return { turns: m.turns !== false, fullPhone: m.fullPhone === true }; }
async function cfg(){ try { return cfgOf(await SA().load()); } catch (e) { return cfgOf(null); } }
function isRated(x){ x = obj(x); const ex = obj(x.leadExtra); return !!s(x.lsaRatedAt || ex.lsaRatedAt || x.lsaGoogleOkAt || ex.lsaGoogleOkAt || x.lsaDisputedAt || ex.lsaDisputedAt); }
function closedLead(x){ x = obj(x); return !!(x.stub || s(x.mergedInto) || /dismiss|merged/.test(low(x.status))); }
async function isAdminEmail(e){ e = low(e); if (!e) return false; try { await SA().loadOwners(); if (SA().lsaAdmins().indexOf(e) >= 0) return true; const pp = await SA()._D.people(); return SA()._r.staffList(pp).some(x => x.email === e && x.admin); } catch (er) { return false; } }

/* ── what the Marketing Manager may see ── */
function cityOf(x){ x = obj(x); const ex = obj(x.leadExtra); const c = s(x.city || ex.city || obj(ex.said).city || obj(x.contact).city); if (c) return clip(c, 30);
  const a = s(x.address || ex.address).split(','); return a.length > 1 ? clip(s(a[1]).replace(/\b[A-Z]{2}\b\s*\d*.*$/, '').trim(), 30) : ''; }
function noNames(text, x){
  x = obj(x); let out = String(text || '');
  [obj(x.contact).name, x.contactName, obj(x.leadExtra).contactName, x.name].map(s).join(' ').split(/[^A-Za-z'-]+/).filter(w => w.length >= 3 && !/^(google|lsa|caller|the|and|roof|water|fire|storm|lead|unknown|customer)$/i.test(w))
    .forEach(w => { out = out.replace(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), 'the customer'); });
  try { out = require('./mm.js').scrubText(out); } catch (e) {}
  return out.replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[e-mail hidden]').replace(/\(?\b\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\b/g, '[phone hidden]');
}
function leadBits(x, c){
  x = obj(x); const ex = obj(x.leadExtra), r = R(), ph = d10(obj(x.contact).phone || x.phone);
  const at = r.arrivedOf(x), job = clip(s(ex.lsaJob) || s(ex.service) || s(x.service), 40), city = cityOf(x);
  const caller = ph.length === 10 ? (c && c.fullPhone ? r.tidy(ph) : '…' + ph.slice(-4)) : 'number not known';
  return { code: r.lsaCode(x.id), when: at ? r.mdhOf(at) : '', job, city, caller };
}
function verdictOf(x){
  x = obj(x); const ex = obj(x.leadExtra), c = low(x.lsaCheck || ex.lsaCheck), pm = s(x.pm).split(/\s+/)[0];
  const v = c === 'good' || c === 'pm_good' ? 'Good' : c === 'bad' || c === 'pm_bad' ? 'Bad' + (s(x.lsaReason) ? ' (' + clip(noNames(x.lsaReason, x), 60) + ')' : '') : c === 'no_answer' ? 'No answer yet' : 'Not marked yet';
  const note = c === 'bad' ? '' : clip(noNames(R().lastNote(x), x), 140);
  return { verdict: v, pm: pm || '', note };
}
function turnText(x, c, who){
  const b = leadBits(x, c), v = verdictOf(x), unassigned = !s(x.pm) && !s(x.estimator);
  return 'GrayCo: ⭐ ' + (who === 'admins' ? 'Rate' : 'Your turn: rate') + ' Google LSA lead ' + b.code + ' in the Google LSA app (not rated in 24 h). '
    + [b.when ? 'Call ' + b.when : '', b.job, b.city, 'caller ' + b.caller].filter(Boolean).join(' · ') + '. '
    + 'Verdict: ' + v.verdict + (v.pm ? ' (PM ' + v.pm + ')' : unassigned ? ' — no PM yet' : '') + (v.note ? ': "' + v.note + '"' : '') + '. '
    + 'Rate it in Google LSA — reply RATED ' + b.code + ' when done.' + (unassigned && who !== 'admins' ? ' The office or an admin assigns it.' : '');   /* PMLSA (owner 12/18): only the office / an admin gives a PM a lead */
}

/* ── the To-Do: the office + the lead's PM (never an admin) ── */
async function todo(leadId, x){
  leadId = s(leadId); x = obj(x); if (!leadId) return null;
  const pmE = low(x.pmEmail), as = ['office'];
  if (pmE && !(await isAdminEmail(pmE))) as.push(pmE);
  const code = R().lsaCode(leadId), label = '⭐ Rate it in Google LSA: lead ' + code + ' — then tap ⭐ Rated in Google ✓ (or text RATED ' + code + ')';
  const note = 'Open the Google LSA app → Leads → find this call → rate it (or mark it booked / dispute it). Then tap ⭐ Rated in Google ✓ on the lead in 📞 Google calls, or text RATED ' + code + ' to the GrayCo number. Not rated in 24 hours → it goes to the Marketing Manager.';
  let r = null; try { r = await _D.todo({ id: TODO + leadId, kind: 'lsa_rate', leadId, code, assignees: as, prio: 'med', personal: false, label, note }); } catch (e) { r = null; }
  if (as.length > 1) { try { await _D.core().kvListUpdate('gc_office_tasks', l => { const t = l.find(y => y && y.id === TODO + leadId && !y.done); if (!t) return null; const a = Array.isArray(t.assignees) ? t.assignees : []; if (as.every(e => a.indexOf(e) >= 0)) return null;
    t.assignees = a.concat(as.filter(e => a.indexOf(e) < 0)); t.updatedAt = new Date(_D.now()).toISOString(); return { list: l, check: l2 => l2.some(y => y && y.id === TODO + leadId && as.every(e => (y.assignees || []).indexOf(e) >= 0)) }; }); } catch (e) {} }
  return r;
}

/* ── mark rated (anyone allowed: staff by text / the CRM button, the Marketing Manager) ── */
async function markRated(leadId, by, o){
  leadId = s(leadId).replace(/^LEADIN-/, 'LI-'); by = obj(by); const at = new Date(_D.now()).toISOString(), who = s(by.name) || s(by.email) || 'Staff';
  let found = false, already = '', item = null;
  await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v), x = l.find(y => y && s(y.id) === leadId); found = !!x; if (!x) return undefined; item = Object.assign({}, x);
    if (isRated(x)) { already = s(x.lsaRatedBy || x.lsaGoogleOkBy || x.lsaDisputedBy) || 'someone'; return undefined; }
    if (o && o.as === 'bad') x.lsaRatedAs = 'bad';   /* patch MKTPHONE: a bad lead, rated in Google: nothing is left to do there */
    x.lsaRatedAt = at; x.lsaRatedBy = who; x.lsaRatedByEmail = low(by.email); x.rev = (x.rev || 1) + 1; x.updatedAt = at; item = Object.assign({}, x); return l; }).catch(() => {});
  if (!found) return { ok: false, code: 404, error: 'Lead not found.' };
  try { await _D.done([TODO + leadId], 'rated in Google by ' + who); } catch (e) {}
  try { await SA().escClose(leadId, 'good'); } catch (e) {}   /* the "mark it qualified in Google" reminders stop */
  if (o && o.as === 'bad') { try { await SA().escClose(leadId, 'bad'); } catch (e) {} try { await _D.done(['LSADISPUTE_', 'LSABADMKT_', 'LSAMKT_', 'LSA25_'].map(k => k + leadId), 'rated in Google by ' + who); } catch (e) {} }   /* patch MKTPHONE */
  return { ok: true, leadId, code: R().lsaCode(leadId), already: !!already, by: already || who, item };
}
async function byCode(code){ code = s(code).toUpperCase(); if (!/^[A-Z0-9]{4}$/.test(code)) return null; const t = _D.now();
  return (await SA()._D.inboxAll()).filter(x => x && !x.stub && R().isLsaLead(x, x) && t - (R().arrivedOf(x) || t) < 90 * 864e5).find(x => R().lsaCode(x.id) === code) || null; }
const RATED = /^\s*rated\b[\s:.,!-]*([A-Za-z0-9]{4})?\b/i;
/* a staff cell texted "RATED <code>" (smsalert staffInbound) */
async function staffText(ph, body, who){
  const m = RATED.exec(s(body)); if (!m) return null;
  const x = m[1] ? await byCode(m[1]) : null;
  if (!x) { try { await R().sendStaff(ph, 'GrayCo: which lead? Reply RATED <code> (the 4-letter code). Nothing saved.'); } catch (e) {} return { handled: true, staff: low(who.email), rated: 'which' }; }
  const r = await markRated(x.id, { name: s(who.name) || s(who.email), email: who.email });
  try { await R().sendStaff(ph, 'GrayCo: ' + r.code + (r.already ? ' was already rated in Google (' + r.by + ').' : ' marked ⭐ rated in Google — nobody else is reminded.')); } catch (e) {}
  return { handled: true, staff: low(who.email), lsa: x.id, rated: true, already: r.already };
}

/* ── the 24-hour turn (bid-alerts remind, every 10 minutes) ── */
async function openNow(t){   /* LSAWKND (owner 12/8): every day incl. weekends, 7 AM–6 PM Central — never at night */
  let h; try { h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t))); } catch (e) { h = new Date(t - 6 * 3600e3).getUTCHours(); }
  return h >= 7 && h < 18;
}
async function state(fn){ let out = null; await SA()._D.kvCas(KEY, v => { const st = obj(v); st.turns = obj(st.turns); const t = _D.now();
  Object.keys(st.turns).forEach(k => { if (t - Date.parse(s(st.turns[k].at) || 0) > 30 * 864e5) delete st.turns[k]; }); const r = fn(st); out = st; return r === undefined ? undefined : st; }).catch(() => {}); return out || { turns: {} }; }
async function tick(){
  const t = _D.now(), out = { checked: 0, due: 0, sent: [] };
  if (s(process.env.SMS_ALERTS_OFF) === '1') return Object.assign(out, { off: true });
  const items = (await SA()._D.inboxAll()).filter(x => x && !x.stub && R().isLsaLead(x, x));
  out.checked = items.length;
  try { out.noPhone = await PL().sweep(items); } catch (e) { out.noPhone = { error: s(e && e.message) }; }   /* PMLSA: before any rating step */
  try { out.day = await require('./lsaopen.js').tick24(await SA()._D.inboxAll()); } catch (e) { out.day = { error: s(e && e.message) }; }   /* LSASENDNOPH: nobody took it in 24 hours → the admins' card */
  await turnTick(t, items, out);
  try { out.deadline = await dueTick(t, items); } catch (e) { out.deadline = { error: s(e && e.message) }; }   /* LSADUE */
  return out;
}
async function turnTick(t, items, out){
  const due = items.filter(x => { const a = R().arrivedOf(x); return a && t - a >= TURN_MS && t - a < LATE_MS && !isRated(x) && !closedLead(x) && !obj(x.lsaRateTurn).at && !noNumber(x); });   /* PMLSA: no number → no turn text */
  out.due = due.length; if (!due.length) return out;
  if (!(await openNow(t))) return Object.assign(out, { waits: 'daytime hours (night → 7 AM Central, weekends included)' });
  const pp = await SA()._D.people(), mgrs = await managers(pp), c = await cfg(), to = mgrs.length ? 'mm' : 'admins';
  const want = {}; due.forEach(x => { want[s(x.id)] = 1; }); const mine = [];
  await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v); mine.length = 0; l.forEach(x => { if (!x || !want[s(x.id)] || obj(x.lsaRateTurn).at || isRated(x)) return; x.lsaRateTurn = { at: new Date(t).toISOString(), to }; mine.push(Object.assign({}, x)); }); return mine.length ? l : undefined; }).catch(() => {});
  for (const x of mine) {
    const r = { id: s(x.id), code: R().lsaCode(x.id), to };
    if (to === 'admins') {   /* no Marketing Manager: OWNWEEK (owner 12/9: "Office gets NO texts … Owners get no text for them") — no text to
                                the admins any more; the office's "⭐ Rate it in Google LSA" To-Do (LSARATE_<lead>) stays open and goes up to "high";
                                not handled in 48 h → the Owners' once-a-day stuck text (ownweek.js) */
      r.res = { sent: 0, to: [], crmOnly: true };
      try { await _D.core().kvListUpdate('gc_office_tasks', l => { const tk = l.find(y => y && y.id === TODO + s(x.id) && !y.done); if (!tk || tk.prio === 'high') return null; tk.prio = 'high'; tk.ownRoute = true; tk.updatedAt = new Date(t).toISOString(); return { list: l, check: l2 => l2.some(y => y && y.id === TODO + s(x.id) && y.prio === 'high') }; }); } catch (e) {}
    } else {
      const text = turnText(x, c, 'mm');
      r.mm = [];
      for (const m of mgrs) { r.mm.push(await deliver(m, text, x, c)); }
      await state(st => { mgrs.forEach(m => { if (m.cell) st.turns[s(x.id)] = { at: new Date(t).toISOString(), code: r.code, ph: m.cell, email: m.email }; }); if (!mgrs.some(m => m.cell)) st.turns[s(x.id)] = { at: new Date(t).toISOString(), code: r.code, email: mgrs[0].email }; return true; });
    }
    out.sent.push(r);
  }
  return out;
}
async function deliver(m, text, x, c){
  if (!c.turns) return { via: '', ok: false, skipped: 'off (Admin → 📱 Text alerts: "Marketing Manager gets LSA rating turns")' };
  return sendTo({ email: m.email, phone: m.cell }, text, x, 'Marketing Manager', 'lsa_rate', '⭐ Rate Google LSA lead ' + R().lsaCode(x.id) + ' in the Google LSA app');
}
/* one person: a text to their cell (not opted out), else an e-mail */
async function sendTo(p, text, x, who, type, subject){
  const r = { via: '', ok: false }, ph = d10(p.phone);
  let opt = {}; try { opt = obj(await SA()._D.optouts()); } catch (e) {}
  if (ph.length === 10 && !opt[ph]) {
    let a = null; try { a = await SA()._D.send(ph, text, s(process.env.TWILIO_FROM_ALERTS) || s(process.env.TWILIO_FROM), 'staff'); } catch (e) { a = { ok: false }; }
    try { await SA()._D.textLog({ id: 'TR' + _D.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date(_D.now()).toISOString(), dir: 'out', phone: ph, text, kind: 'staff', who, leadId: s(x.id), code: R().lsaCode(x.id), type }); } catch (e) {}
    if (a && a.ok !== false && !a.error) return Object.assign(r, { via: 'text', ok: true });
  }
  if (!low(p.email)) return Object.assign(r, { skipped: 'no cell, no e-mail' });
  const html = '<p>' + text.replace(/^GrayCo: /, '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])) + '</p><p>Mark it rated in the CRM (📞 Google calls → ⭐ Rated in Google ✓) or reply to a GrayCo text with RATED ' + R().lsaCode(x.id) + '.</p>';
  let mr = null; try { mr = await _D.mail([low(p.email)], subject, html); } catch (e) { mr = { ok: false }; }
  return Object.assign(r, { via: 'email', ok: !!(mr && mr.ok) });
}

/* ── LSADUE (owner 12/8): the deadline reminders (see the header) ── */
const H = 3600e3;
const DUE_STEPS = { emp: [['h8', 8], ['h6', 6], ['h4', 4], ['h2', 2], ['h1', 1]], own: [['h4', 4], ['h1', 1]] };
/* owner 12/8: employees get no texts 6 PM–7 AM (→ 5:30 PM before), the Owners none 9 PM–7 AM (→ 8:30 PM before) — Central time */
const DUE_QUIET = { emp: { from: 18 * 60, to: 7 * 60, at: 17 * 60 + 30 }, own: { from: 21 * 60, to: 7 * 60, at: 20 * 60 + 30 } };
function ctMin(t){ try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)), g = k => Number((p.find(x => x.type === k) || {}).value || 0); return g('hour') * 60 + g('minute'); }
  catch (e) { const d = new Date(t - 6 * H); return d.getUTCHours() * 60 + d.getUTCMinutes(); } }
function sendAtOf(t0, q){
  const m = ctMin(t0); if (m >= q.to && m < q.from) return t0;
  const c = t0 - ((m - q.at + 1440) % 1440) * 60e3;   /* the last <q.at> at or before t0 */
  return c - ((((ctMin(c) - q.at) % 1440) + 2160) % 1440 - 720) * 60e3;   /* a DST change in between: land on q.at all the same */
}
function dueOf(x){ const a = R().arrivedOf(x); return a ? a + SA().LSA_DISPUTE_WINDOW_H * H : 0; }
/* the latest step of this audience whose send time has come (null: none yet, or the deadline passed) */
function duePick(x, aud, t){ const due = dueOf(x); if (!due || t >= due) return null; let p = null;
  DUE_STEPS[aud].forEach((st, i) => { const at = sendAtOf(due - st[1] * H, DUE_QUIET[aud]); if (at <= t) p = { i, id: st[0], left: st[1], due, at }; }); return p; }
function dueSentIdx(x, aud){ const v = obj(obj(obj(x).lsaDue)[aud]); return DUE_STEPS[aud].findIndex(st => st[0] === s(v.step)); }
function dueNeed(x, t){ if (isRated(x) || closedLead(x) || noNumber(x)) return null; const o = {};   /* PMLSA: no number → no deadline text to anyone */
  ['emp', 'own'].forEach(aud => { const p = duePick(x, aud, t); if (p && p.i > dueSentIdx(x, aud)) o[aud] = p; }); return Object.keys(o).length ? o : null; }
function dueText(x, p, aud, one){   /* one: the PM's one text ({ by: who gave him the lead }) */
  const asgBy = one ? s(one.by) : '';
  const b = leadBits(x, { fullPhone: false }), pm = s(x.pm).split(/\s+/)[0];
  return 'GrayCo: ⏰ ' + (p.id === 'h1' ? 'LAST REMINDER — ' : '') + 'Google LSA lead ' + b.code + ' is not rated yet (' + [b.when ? 'call ' + b.when : '', 'caller ' + b.caller].filter(Boolean).join(' · ')
    + (aud === 'own' ? (pm ? ' · PM ' + pm : ' · no PM yet') : '') + (asgBy ? ' · assigned to you by ' + clip(asgBy, 24) : '') + '): ⭐ rate it in Google LSA — due ' + R().mdhOf(p.due) + '. Reply RATED ' + b.code + ' when done.'
    + (one ? ' (The only text for this lead — the rest is in the CRM.)' : '');   /* PMLSA: the PM's one text says who gave him the lead */
}
async function dueTick(t, items){
  const out = { sent: [] };
  const want = {}; items.forEach(x => { if (dueNeed(x, t)) want[s(x.id)] = 1; });
  if (!Object.keys(want).length) return out;
  const mine = [];
  const pp = await SA()._D.people(); try { await SA().loadOwners(pp); } catch (e) {}
  let pc = null; try { pc = await PL().ctx(pp); } catch (e) { pc = null; }
  /* PMLSA: may the lead's PM get his ONE deadline text? (given to him by an admin / the office, or his own; not had it yet) */
  const pmMay = x => { const e = low(x.pmEmail); if (!e || s(obj(obj(x.lsaDue).pmTx).at)) return null;
    /* PMTEXTONLY (owner 12/18: "He should only be getting texts if we assign them to him only"): a PM / APM / estimator (by position) gets NO
       deadline text — not even PMLSA's one; his ⭐ To-Do is in the CRM. The rating job is the Marketing Manager's (the turn + the 1 h step). */
    try { if (require('./pmtextonly.js').isTeam(pp, SA().ownerEmails(), e)) return { ok: false, why: 'a PM / estimator gets no LSA rating text — his ⭐ To-Do is in the CRM (owner 12/18)' }; } catch (er) {}
    const v = pc ? PL().verdict(x, e, pc) : { ok: false, why: 'people not read' }; return v; };
  await SA()._D.kvCas('gc_lead_inbox', v => { const l = arr(v); mine.length = 0; const at = new Date(t).toISOString();
    l.forEach(x => { if (!x || !want[s(x.id)]) return; const n = dueNeed(x, t); if (!n) return; x.lsaDue = Object.assign({}, obj(x.lsaDue));
      Object.keys(n).forEach(aud => { x.lsaDue[aud] = { step: n[aud].id, at }; });
      if (n.emp) { const pv = pmMay(x); n.pmV = pv; if (pv && pv.ok) { x.lsaDue.pmTx = { step: n.emp.id, at, email: low(x.pmEmail) }; n.pmGo = true; } }
      mine.push({ x: Object.assign({}, x), n }); });
    return mine.length ? l : undefined; }).catch(() => {});
  if (!mine.length) return out;
  const owners = SA().lsaAdmins().map(low), sl = {}; R().staffList(pp).forEach(p => { sl[p.email] = p; });
  const mgrs = await managers(pp);
  for (const { x, n } of mine) {
    for (const aud of Object.keys(n).filter(k => k === 'emp' || k === 'own')) {
      const p = n[aud], r = { id: s(x.id), code: R().lsaCode(x.id), aud, step: p.id, to: [] }, ppl = [], seenE = {}, seenP = {};
      const add = (e, phone, role) => { e = low(e); const ph = d10(phone); if (e && seenE[e]) return; if (aud === 'emp' && e && owners.indexOf(e) >= 0) return;   /* an Owner gets the Owners' step (their own hours) */
        if (ph.length === 10 && seenP[ph]) return;
        if (e) seenE[e] = 1; if (ph.length === 10) seenP[ph] = 1; ppl.push({ email: e, phone: ph, role }); };
      if (aud === 'emp') {
        const pmE = low(x.pmEmail);
        if (pmE && sl[pmE] && n.pmGo) add(pmE, sl[pmE].phone, 'pm');   /* staff only: customer data never to a sub; PMLSA: his one text */
        else if (pmE) r.pmSkipped = n.pmV ? (n.pmV.ok ? '' : 'not texted: ' + n.pmV.why) : 'his one deadline text was already sent — the rest is in the CRM (his ⭐ To-Do)';
        if (p.id === 'h1') { mgrs.forEach(m => add(m.email, m.cell, 'marketing')); }   /* OWNWEEK (owner 12/9): the office gets no text — it has the LSARATE_ To-Do */
      } else {
        /* an Owner's own work still reaches them: the lead's PM is an Owner → that Owner only (the Owners' hours) */
        const pmO = low(x.pmEmail); if (pmO && owners.indexOf(pmO) >= 0) add(pmO, (sl[pmO] || {}).phone, 'pm');
        else r.skipped = 'the Owners get no LSA reminder text (OWNWEEK 12/9) — the office To-Do; the 48 h stuck text if nobody handles it';
      }
      if (!ppl.length && !r.skipped) r.nobody = true;
      const text = dueText(x, p, aud), pmBy = n.pmV && n.pmV.ok && n.pmV.by && n.pmV.role !== 'self' && n.pmV.role !== 'own' ? s(n.pmV.by).split(/\s+/)[0] : '';
      for (const q of ppl) { const tx = q.role === 'pm' ? dueText(x, p, aud, { by: pmBy }) : text;
        r.to.push(Object.assign({ role: q.role, email: q.email }, await sendTo(q, tx, x, q.role === 'pm' ? 'PM' : q.role, 'lsa_due', '⏰ Rate Google LSA lead ' + r.code + ' — due ' + R().mdhOf(p.due)))); }
      out.sent.push(r);
    }
  }
  return out;
}

/* ── a text from the Marketing Manager's cell (smsalert staffInbound, first) → null when it is not about an LSA lead ── */
const MM_ASSIGN = false;   /* PMLSA: the Marketing Manager's "<code> <name>" assign is retired (kept, off) */
const NOPE = /^\s*(bad|b|junk|spam|no|na|n\/a|no\s*answer|noanswer|vm|voice\s*mail|dispute[sd]?|delete|remove|dismiss|close|👎)\b/i;
async function mmInbound(ph, body, claim){
  ph = d10(ph); if (ph.length !== 10) return null;
  const mgrs = await managers(); const m = mgrs.find(x => x.cell === ph); if (!m) return null;
  const txt = s(body), st = await state(() => undefined), mine = Object.keys(st.turns).filter(k => st.turns[k].ph === ph || low(st.turns[k].email) === m.email).map(k => Object.assign({ leadId: k }, st.turns[k]));
  const codeIn = (/\b([A-Za-z0-9]{4})\b/.exec(txt.replace(/^\s*(rated|good|assign|send|bad|junk|g|b)\b[\s:.,!-]*/i, '')) || [])[1];
  const known = codeIn ? mine.find(x => x.code === codeIn.toUpperCase()) : null;
  const say = async t => { try { await R().sendStaff(ph, t); } catch (e) {} };
  const who = { name: 'Marketing Manager', email: m.email, marketing: true };
  const base = { handled: true, staff: m.email, marketing: true };
  const once = async () => (typeof claim === 'function' ? await claim() : true);   /* Twilio retries: one answer per message */
  if (RATED.test(txt)) {
    if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
    const mm = RATED.exec(txt), code = s(mm[1]).toUpperCase(), rec = code ? (mine.find(x => x.code === code) || (await byCode(code) ? { leadId: s((await byCode(code)).id), code } : null)) : (mine.length === 1 ? mine[0] : null);
    if (!rec) { await say('GrayCo: which lead? Reply RATED <code> (the 4-letter code). Nothing saved.'); return Object.assign(base, { rated: 'which' }); }
    const r = await markRated(rec.leadId, who);
    await say('GrayCo: ' + r.code + (r.already ? ' was already rated in Google.' : ' marked ⭐ rated in Google — thank you.'));
    return Object.assign(base, { lsa: rec.leadId, rated: true, already: !!r.already });
  }
  if (NOPE.test(txt)) {
    if (!known && !(mine.length && txt.split(/\s+/).length <= 4)) return null;   /* "no problem, see you then" to an admin's message is not about a lead */
    if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
    await say('GrayCo: read-only — nothing changed. The Marketing Manager can mark a lead RATED <code>; the office or an admin assigns leads; good / bad / disputes are for the PM, the office and the owners.');
    return Object.assign(base, { refused: true, readOnly: true });
  }
  if (!known) return null;   /* not about his LSA leads: the normal path goes on */
  if (!(await once())) return Object.assign(base, { skipped: 'already handled' });
  const rest = txt.replace(/^\s*(good|g|assign|send)\b[\s:.,!-]*/i, '').replace(new RegExp('\\b' + known.code + '\\b[\\s:.,!-]*', 'i'), '').trim().replace(/^(to\s+)/i, '');
  const x = obj(await SA()._D.inboxLead(known.leadId));
  if (s(x.pm) || s(x.estimator)) { await say('GrayCo: ' + known.code + ' already has a PM — nothing changed. Rate it in Google LSA, then reply RATED ' + known.code + '.'); return Object.assign(base, { lsa: known.leadId, refused: true, why: 'already assigned' }); }
  /* PMLSA (owner 12/18: "he shouldn't get any leads to him unless they are assigned directly from admin or office"): the Marketing Manager
     rates leads; he no longer assigns them (was LSAMM "<code> <name>") */
  if (!MM_ASSIGN) { await say('GrayCo: only the office or an admin gives a lead to a PM now — nothing changed. Rate ' + known.code + ' in Google LSA, then reply RATED ' + known.code + '.'); return Object.assign(base, { lsa: known.leadId, refused: true, why: 'only the office or an admin assigns (PMLSA)' }); }
  const w = rest.split(/\s+/).filter(Boolean); let pm = null, notes = '';
  for (let k = Math.min(3, w.length); k >= 1 && !pm; k--) { const hit = await R().pmByName(w.slice(0, k).join(' ').replace(/[,.;:!-]+$/, '')); if (hit) { pm = hit; notes = w.slice(k).join(' '); } }
  if (!pm) { await say('GrayCo: who should get ' + known.code + '? Reply ' + known.code + ' <first name>. Nothing changed.'); return Object.assign(base, { lsa: known.leadId, assign: 'no person found' }); }
  const r = await SA().lsaAssign({ leadId: known.leadId, pmEmail: pm.email, notes }, who);
  await say(r && r.ok ? 'GrayCo: ' + known.code + ' assigned to ' + pm.name.split(' ')[0] + ' (logged as assigned by the Marketing Manager). Rate it in Google LSA, then reply RATED ' + known.code + '.' : 'GrayCo: could not assign ' + known.code + ' (' + s(r && r.error) + '). Nothing changed.');
  return Object.assign(base, { lsa: known.leadId, assigned: !!(r && r.ok), pm: r && r.ok ? pm.name : '' });
}

/* the 📞 Google calls list row for the Marketing Manager (texts.js ?lsaleads). patch MKTPHONE (owner 12/24: he sees customers' phones and e-mails;
   12/28: he qualifies these leads): name, phone, e-mail, service and city; the recording (owner 12/28: "recording needs to be available to hear too"); never the street
   address, the transcript or an amount.
   What people wrote (reason, the PM's note, the call's summary) is scrubbed. */
function plain(t, who, n){ let v = noNames(t, who); try { v = require('./mm.js').maskMoney(v); } catch (e) {} return clip(v, n); }
function redactRow(x, c){
  x = obj(x); const ph = d10(x.phone), i = obj(x.info), who = { contact: { name: x.name }, name: x.name };
  const out = { id: s(x.id), code: s(x.code), title: clip(noNames(x.title, who), 80), name: clip(s(x.name), 60), phone: ph.length === 10 ? ph : '', email: clip(s(x.email), 120), service: plain(x.service, who, 60), city: clip(s(x.city), 40), dueAt: s(x.dueAt), pmNote: plain(x.pmNote, who, 240), about: plain(obj(i.transcript).summary, who, 400), hasRec: arr(i.recs).length > 0 || !!i.google, last4: ph.length === 10 ? ph.slice(-4) : '', at: s(x.at), status: s(x.status), check: s(x.check),
    reason: clip(noNames(x.reason, who), 160), reasonBy: s(x.reasonBy), reasonAt: s(x.reasonAt), decidedBy: s(x.decidedBy), disputed: s(x.disputed), disputedBy: s(x.disputedBy), rated: s(x.rated), ratedBy: s(x.ratedBy), rateTurn: s(x.rateTurn),
    pm: s(x.pm), pmEmail: s(x.pmEmail), noPhone: x.noPhone || null, pmBy: s(x.pmBy), call: !!x.call, emergency: !!x.emergency, link: s(x.link), repeats: +x.repeats || 0, merged: s(x.merged), dismissed: !!x.dismissed, redacted: true,
    info: { id: s(i.id), lsa: !!i.lsa, callAt: s(i.callAt), callAtLabel: s(i.callAtLabel), durSec: +i.durSec || 0, dur: s(i.dur), job: s(i.job), leadType: s(i.leadType), status: s(i.status), outcome: s(i.outcome), recs: (Array.isArray(i.recs) ? i.recs : []).map(q => ({ id: s(q.id), kind: s(q.kind), dur: +q.dur || 0, durLabel: s(q.durLabel) })), texts: [], google: s(obj(i.google).url) ? { url: s(i.google.url) } : null, transcript: null },
    intake: x.intake ? { rating: s(obj(x.intake).rating), by: s(obj(x.intake).by), at: s(obj(x.intake).at), action: s(obj(x.intake).action), pm: s(obj(x.intake).pm) } : null };
  return out;
}
module.exports = { dueTick, dueText, sendAtOf, DUE_STEPS, DUE_QUIET, closedLead, redactRow, _isAdmin: isAdminEmail, _D, KEY, TURN_MS, managers, cfg, cfgOf, isRated, todo, markRated, staffText, tick, mmInbound, turnText, leadBits, noNames, cityOf };
