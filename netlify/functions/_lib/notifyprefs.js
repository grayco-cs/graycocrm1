/* ============================================================================
   GrayCo — 🔔 NOTIFICATIONS & APPROVALS PER EMPLOYEE (patch NOTIFYPROF).   netlify/functions/_lib/notifyprefs.js

   Owner 12/1: "when we give a lead to steven on crm or grayco text send it to his phone number too, send to the pm it goes to,
   steven gets emails from commercial leads he shouldnt get those, we should be able to edit on each employees profiles what
   notifications approvals etc that they have to do".

   ONE place per person: the row in gc_lead_inbox_kv "gc_sms_alerts".people[email] (the same row the 📱 Text alerts card has —
   one source, never a second copy):
     · the text switches the card always had (on, phone, cust, newAll, newMine, emerg, missed, subs, approvals, system, quiet hours)
       + bids / resi / lsa (text)
     · mail: { <kind>: bool } — the e-mail switches
     · appr: { <duty>: bool } — the approval queues they handle (admins only change these)
     · set:  ['t:newMine', 'm:bids', 'a:cust', …] — the switches a person / admin CHOSE; anything else follows the role default
     · _fe:  when a person last saved this row (a save from an older copy never overwrites a newer row)
   Role defaults (by role / title / profile — never by name):
     owner / admin  text: as before (the never-saved starting rows: emergencies + every new lead); e-mail: everything (the lists decide)
     office         text: as before (nothing unless switched on); e-mail: everything (the lists decide)
     Project Manager text + e-mail: new leads assigned to me only (+ approvals waiting, as today)
     Estimator      text: assigned to me; e-mail: NO lead / bid-invitation e-mails (owner 12/1: "they go in his CRM and notify him there, we
                    don't want to double it") — only approvals waiting; the prime-bid TEXT stays the owners' (LEADWATCH owner decision);
                    every switch can be turned on on his profile
     anyone else    text: nothing; e-mail: as before (the lists decide)
   Approval duties default to exactly today's role rule (admins: the admin step, payroll, the CRM-only approvals; the office: customer
   e-mails & texts and job costs after 24 h; a job's PM: the PM step on their jobs). A ✓ adds a queue to someone, a ✗ takes it off.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }

/* the kinds, in the order the profile lists them. text: the row field of the text switch ('' = no text of this kind);
   mail: false = no e-mail of this kind exists (the profile shows "—"); admin: admins only */
const KINDS = [
  { id: 'assigned', label: 'New leads assigned to me', text: 'newMine', mail: true },
  { id: 'newAll', label: 'All new leads', text: 'newAll', mail: true },
  { id: 'bids', label: 'Commercial leads / bid invitations', text: 'bids', mail: true },
  { id: 'resi', label: 'Residential leads', text: 'resi', mail: true },
  { id: 'lsa', label: 'Google LSA leads (marking good / bad)', text: 'lsa', mail: true },
  { id: 'emerg', label: 'Emergencies', text: 'emerg', mail: true },
  { id: 'cust', label: 'Customer texts', text: 'cust', choice: true, mail: false },
  { id: 'subs', label: 'Sub texts', text: 'subs', mail: false },
  { id: 'missed', label: 'Missed calls', text: 'missed', mail: true },
  { id: 'approvals', label: 'Approvals waiting', text: 'approvals', mail: true },
  { id: 'routed', label: 'Messages sent to me (➡ Send to… in 💬 Messages)', text: '', mail: true },   /* patch MSGROUTE: the text / push follow the job-message rules (📱 Text alerts row, quiet hours) */
  { id: 'system', label: 'System alerts (admins only)', text: 'system', mail: false, admin: true }
];
const TEXT_BOOL = KINDS.filter(k => k.text && !k.choice).map(k => k.text);
const MAIL_KINDS = KINDS.filter(k => k.mail).map(k => k.id);
/* the approval queues (auto-digest.js collect / apprping.js — the 7 AM digest, the 5-minute pings, the 12 PM reminder) */
const DUTIES = [
  { id: 'cust', label: 'Customer e-mails & texts, invoices, portal, proposals (office kinds)', role: 'office' },
  { id: 'admin', label: 'Admin-step approvals (price changes, change orders, staff / money decisions)', role: 'admin' },
  { id: 'pm', label: 'The PM step on jobs they manage', role: 'pmjob' },
  { id: 'costs', label: 'Job costs after 24 h or with no PM (sub invoices, job expenses)', role: 'office' },
  { id: 'payroll', label: 'Payroll runs', role: 'admin' },
  { id: 'feed', label: 'CRM approvals (time off, sub sign-ups, checks, lead assignments, contract overrides …)', role: 'admin' }
];

/* the person's role key, from their CRM record / gc_staff row / Owner 1-2 */
function roleOf(u, staffRole, isOwner){
  u = obj(u); const t = [u.role, u.title, u.profile, staffRole].map(s).join(' ');
  if (isOwner || low(u.payType) === 'owner') return 'owner';
  if (/^admin$/i.test(s(u.role)) || /^admin$/i.test(s(staffRole))) return 'admin';
  if (/estimat/i.test(t)) return 'estimator';
  /* OWNWEEK (owner 12/9): the Superintendent, the Mitigation Manager and the Marketing Manager get their position's defaults, not "every
     e-mail list" (they were 'other') */
  if (/superintendent|(^|\s)super(\s|$)/i.test(t)) return 'super';
  if (/mitigation/i.test(t)) return 'mitigation';
  if (/marketing/i.test(t)) return 'marketing';
  if (/office|admin\s*assist|reception/i.test(t)) return 'office';
  if (/project\s*manager|\bpm\b|\bapm\b/i.test(t)) return 'pm';
  return 'other';
}
const ROLE_LABEL = { owner: 'Owner / admin', admin: 'Admin', office: 'Office', pm: 'Project Manager', estimator: 'Estimator', super: 'Superintendent', mitigation: 'Mitigation Manager', marketing: 'Marketing Manager', other: 'Other' };
/* defaults(role, neverSaved) → { text: {}, mail: {} } */
function defaults(role, neverSaved){
  const allMail = {}; MAIL_KINDS.forEach(k => { allMail[k] = true; });
  if (role === 'pm') return { text: { on: true, newMine: true }, mail: { assigned: true, approvals: true, routed: true } };
  if (role === 'estimator') return { text: { on: true, newMine: true }, mail: { approvals: true, routed: true } };   /* owner 12/1: "stop giving the notifications to [the estimator's] emails for leads — they go in his CRM and notify him there, we don't want to double it": lead / bid-invitation e-mails OFF (the CRM lead list / To-Dos / alerts carry them); his profile can turn any back on */   /* bid invitations by E-MAIL; the PRIME BID text stays the owners' (LEADWATCH owner decision 11/19) unless the estimator / an admin turns it on */
  if (role === 'super') return { text: { on: true, newMine: true }, mail: { assigned: true, approvals: true, routed: true } };   /* OWNWEEK */
  if (role === 'mitigation') return { text: { on: true, newMine: true, emerg: true }, mail: { assigned: true, emerg: true, approvals: true, routed: true } };   /* OWNWEEK: emergencies are his */
  if (role === 'marketing') return { text: {}, mail: { approvals: true, routed: true } };   /* OWNWEEK: MKTNOTEXT — the CRM; no lead e-mails */
  /* OWNWEEK (owner 12/9): the Owners keep every new-lead text; the emergency default is gone (in the CRM for them — reached only at the end
     of the on-call escalation) */
  if (role === 'owner') return { text: neverSaved ? { on: true, newAll: true } : {}, mail: allMail };
  return { text: {}, mail: allMail };   /* admin, office, other: as before — the lists decide */
}
function chosen(row, key){ return !!(row && Array.isArray(row.set) && row.set.indexOf(key) >= 0); }
/* the effective row: a CHOSEN switch is the person's / admin's; any other switch is the saved value or the role default */
function effective(row, role, neverSaved, posD){
  row = obj(row); const d = posD && posD.text && posD.mail ? posD : defaults(role, neverSaved),   /* POSTEAM: an Owner-edited position's alert table */ out = Object.assign({}, row), mail = obj(row.mail), m2 = {};
  /* the master switch: a saved value stays (an old card row "off" keeps every other alert off, as before); onAssigned — a lead given to
     them — follows the role default unless a person / an admin chose "off" */
  out.on = chosen(row, 't:on') ? !!row.on : (('on' in row) && row.v !== 2 ? !!row.on : !!(row.on || d.text.on));   /* a row this patch wrote (v 2) follows the role until "on" is chosen */
  out.onAssigned = chosen(row, 't:on') ? !!row.on : !!(row.on || d.text.on);
  TEXT_BOOL.forEach(f => { out[f] = chosen(row, 't:' + f) ? !!row[f] : !!(row[f] || d.text[f]); });
  out.cust = /^(off|mine|all)$/.test(s(row.cust)) ? s(row.cust) : 'off';
  MAIL_KINDS.forEach(k => { m2[k] = chosen(row, 'm:' + k) ? !!mail[k] : !!(mail[k] || d.mail[k]); });
  out.mail = m2; out.role = role;
  return out;
}
/* was this switch chosen OFF (a person / admin turned it off)? */
function chosenOff(row, key, val){ return chosen(row, key) && !val; }

/* ── the server's view of everyone: needs smsalert (the row store, the people) ── */
function SA(){ return require('./smsalert.js'); }
async function world(){
  const A = SA(); let set = { people: {} }, pp = {}, pos = null;
  try { set = await A.load(); } catch (e) {}
  try { pp = await A._D.people(); } catch (e) { pp = {}; }
  try { const PS = require('./positions-store.js'), st = await PS.load(); pos = PS.byEmail(pp, st); } catch (e) { pos = null; }   /* POSTEAM */
  return build(set, pp, A.ownerEmails ? A.ownerEmails() : [], pos);
}
/* POSTEAM: pos = { email → effective position } (positions-store byEmail). Only a position an Owner EDITED (or a custom one)
   changes anything: its alert table gives the text / e-mail defaults, its approvals.* capabilities the approval queues.
   A built-in nobody edited keeps today's role defaults exactly. The person's own 🔔 switches (set) always win. */
function posOf(pos, e){ const p = pos && pos[low(e)]; return p && (p.custom || p.edited) ? p : null; }
function build(set, pp, owners, pos){
  const users = arr(pp && pp.users), staff = arr(pp && pp.staff), roleOfE = {}, byE = {};
  staff.forEach(r => { if (r && r.email) roleOfE[low(r.email)] = s(r.role); });
  const own = (owners || []).map(low);
  users.forEach(u => { const e = low(u && u.email); if (e && !byE[e]) byE[e] = u; });
  staff.forEach(r => { const e = low(r && r.email); if (e && !byE[e]) byE[e] = { email: e, name: s(r.name), role: s(r.role) }; });
  const neverSaved = !!(set && set.defaults);
  const W = { set, users, staff, owners: own, neverSaved,
    role: e => { e = low(e); const u = byE[e];
      /* POSTEAM: a person GIVEN a position (gc_staff.position_id) has that position's role, whatever the people list says */
      const p = pos && pos[e]; if (p && p.explicit && own.indexOf(e) < 0) { try { return require('./positions-team.js').npRoleOf(p.base); } catch (er) {} }
      return u ? roleOf(u, roleOfE[e], own.indexOf(e) >= 0) : (own.indexOf(e) >= 0 ? 'owner' : 'other'); },
    row: e => obj(set && set.people && set.people[low(e)]),
    eff: e => { const p = posOf(pos, e); let pd = null; if (p && p.alertsEdited) { try { pd = require('./positions-team.js').npDefaults(p); } catch (er) { pd = null; } }
      return effective(obj(set && set.people && set.people[low(e)]), W.role(e), neverSaved, pd); },
    /* POSTEAM: true / false = this person's (edited / custom) position says so for approval queue `id`; null = today's rule */
    posDuty: (e, id) => { const p = posOf(pos, e); if (!p || id === 'pm') return null; try { return !!require('./positions-team.js').dutiesFor(p)[id]; } catch (er) { return null; } },
    posPeople: () => Object.keys(pos || {}).filter(e => !!posOf(pos, e)) };
  let SC = null; W.scope = e => { if (!SC) { try { SC = require('./myscope.js').index({ users, staff }, own); } catch (er) { SC = {}; } } return SC[low(e)] || null; };   /* MYSCOPE */
  return W;
}
/* e-mail: keep an address for this kind? ctx = { assigned: [emails the lead is assigned to], always: [never filtered] }.
   Not a staff address (office@ is a mailbox, not a person; a GC; …) → kept as before. */
function mailKeep(W, email, kind, ctx){
  email = low(email); ctx = ctx || {};
  if (!staffEmail(email) || /^office@/.test(email)) return true;
  if ((ctx.always || []).map(low).indexOf(email) >= 0) return true;
  /* MYSCOPE (owner 12/8): an Estimator / PM / field person gets a lead / bid e-mail only about what is theirs (the caller named them:
     ctx.theirs / assigned / co) — never because they are on the lead-alert address list; their own approvals / messages as before */
  try { if (W.scope && !require('./myscope.js').mailOk(W.scope(email), email, kind, ctx)) return false; } catch (er) {}
  const e = W.eff(email), m = e.mail || {};
  if ((ctx.assigned || []).map(low).indexOf(email) >= 0) return !!m.assigned;
  if (kind === 'assigned') return !!m.assigned;
  if (/^(bids|resi|lsa|missed)$/.test(kind)) return !!(m[kind] || m.newAll);
  return !!m[kind];
}
async function filterMail(list, kind, ctx){
  const l = (list || []).map(low).filter(Boolean); if (!l.length) return { keep: l, dropped: [] };
  let W = null; try { W = await world(); } catch (e) { return { keep: l, dropped: [] }; }
  const keep = [], dropped = []; l.forEach(e => { (mailKeep(W, e, kind, ctx) ? keep : dropped).push(e); });
  return { keep, dropped };
}
/* MYSCOPE: only the scope rule (no 🔔 switch) — for a lead / bid e-mail sent without a kind. ctx.theirs = the people the caller named */
async function filterScope(list, ctx, kind){
  const l = (list || []).map(low).filter(Boolean); if (!l.length) return { keep: l, dropped: [] };
  let W = null; try { W = await world(); } catch (e) { return { keep: l, dropped: [] }; }
  const MS = require('./myscope.js'), keep = [], dropped = [];
  l.forEach(e => { (!staffEmail(e) || MS.mailOk(W.scope(e), e, s(kind), ctx || {}) ? keep : dropped).push(e); });
  return { keep, dropped };
}
/* approval duties: who handles queue `id`, from today's default list. Explicit ✓ adds, explicit ✗ removes. */
function dutyList(W, id, base){
  const pd = (e) => (W.posDuty ? W.posDuty(e, id) : null);
  const out = (base || []).map(low).filter(Boolean).filter(e => { const r = W.row(e); if (chosen(r, 'a:' + id)) return !!obj(r.appr)[id]; return pd(e) !== false; });
  /* POSTEAM: an edited / custom position whose approvals.* capability gives this queue */
  (W.posPeople ? W.posPeople() : []).forEach(e => { const r = W.row(e); if (!chosen(r, 'a:' + id) && pd(e) === true && out.indexOf(e) < 0 && staffEmail(e)) out.push(e); });
  Object.keys(obj(W.set && W.set.people)).forEach(e => { const r = W.row(e); if (chosen(r, 'a:' + id) && obj(r.appr)[id] && out.indexOf(e) < 0 && staffEmail(e)) out.push(e); });
  return out;
}
/* the PM step: true = this PM still takes the PM step on their jobs (default) */
function pmDuty(W, email){ const r = W.row(email); return !(chosen(r, 'a:pm') && !obj(r.appr).pm); }
async function duties(){ try { return await world(); } catch (e) { return null; } }
/* what the profile shows for a duty by default (today's rule) */
function dutyDefault(role, id){
  const d = DUTIES.find(x => x.id === id); if (!d) return false;
  if (d.role === 'admin') return role === 'owner' || role === 'admin';
  if (d.role === 'office') return role === 'office';
  if (d.role === 'pmjob') return true;   /* anyone who is the PM on a job */
  return false;
}
function dutiesOf(W, email){ const r = W.row(email), role = W.role(email), out = {}; DUTIES.forEach(d => { const pd = W.posDuty ? W.posDuty(email, d.id) : null; out[d.id] = chosen(r, 'a:' + d.id) ? !!obj(r.appr)[d.id] : pd != null ? pd : dutyDefault(role, d.id); }); return out; }

/* one person's row, changed by a person (never the whole list): patch = { on, phone, cust, qOff, qFrom, qTo, text: {}, mail: {}, appr: {} }.
   canAppr: an admin; canSystem: the person is an admin. Returns the new row. */
function applyPatch(cur, patch, o){
  o = o || {}; cur = obj(cur); patch = obj(patch);
  const row = JSON.parse(JSON.stringify(cur)), set = Array.isArray(row.set) ? row.set.slice() : [];
  const mark = k => { if (set.indexOf(k) < 0) set.push(k); };
  if ('on' in patch) { row.on = !!patch.on; mark('t:on'); }
  if ('phone' in patch) row.phone = s(patch.phone).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
  if ('cust' in patch && /^(off|mine|all)$/.test(s(patch.cust))) { row.cust = s(patch.cust); mark('t:cust'); }
  ['qOff', 'qFrom', 'qTo'].forEach(k => { if (k in patch) row[k] = k === 'qOff' ? !!patch[k] : +patch[k]; });
  Object.keys(obj(patch.text)).forEach(k => { if (TEXT_BOOL.indexOf(k) < 0) return; if (k === 'system' && !o.canSystem) return; row[k] = !!patch.text[k]; mark('t:' + k); });
  if (Object.keys(obj(patch.text)).some(k => patch.text[k] === true) && !('on' in patch) && set.indexOf('t:on') < 0) { row.on = true; mark('t:on'); }   /* turning a text on turns their texts on */
  const mail = obj(row.mail); Object.keys(obj(patch.mail)).forEach(k => { if (MAIL_KINDS.indexOf(k) < 0) return; mail[k] = !!patch.mail[k]; mark('m:' + k); }); row.mail = mail;
  if (o.canAppr) { const ap = obj(row.appr); Object.keys(obj(patch.appr)).forEach(k => { if (!DUTIES.some(d => d.id === k)) return; ap[k] = !!patch.appr[k]; mark('a:' + k); }); row.appr = ap; }
  if (s(patch.name)) row.name = s(patch.name).slice(0, 60);
  row.set = set; row.v = 2; row._fe = s(o.at) || new Date().toISOString(); if (o.by) row._by = low(o.by);
  return row;
}
module.exports = { KINDS, DUTIES, TEXT_BOOL, MAIL_KINDS, ROLE_LABEL, roleOf, defaults, effective, chosen, chosenOff, world, build, mailKeep, filterMail, filterScope, dutyList, pmDuty, duties, dutyDefault, dutiesOf, applyPatch, staffEmail };
