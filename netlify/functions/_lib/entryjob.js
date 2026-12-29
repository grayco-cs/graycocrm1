/* ============================================================================
   GrayCo — WHAT A PERSON PUT IN THE SYSTEM BRINGS THE ONE WELCOME (patch WELCOMEIN).   netlify/functions/_lib/entryjob.js

   Owner 12/23: "The welcome text should already be made if we put the lead and appointment in our system, PM, office, admin, whoever, but
   sometimes it falls through appointments."

   welcome.js asks this at the start of every sweep (cust-release, every 10 minutes; no browser needed):
     · a LEAD a person typed in (any staff member, any screen) · an APPOINTMENT set from a lead · an APPOINTMENT put straight on the
       schedule with the customer's name and phone / e-mail, no lead or job on it
   The welcome carries the portal link and the link needs a job. A CRM page used to make that job, and only while one was open on the
   right computer: 30 minutes without one and the customer never got the welcome. Now the server makes it (_lib/textjob.js ensureJob:
   Bidding, its own PO, linked to the lead; the same customer + address → that job; one an open page is making right now is left to it).
   ONLY what was put in after this rule started (gc_welcome .entryArm.at; everything in the CRM at that moment is "seen"), for 7 days.
   NEVER: a Google / website / Lead Inbox lead (an admin qualifies those first), a bid, a GC / commercial customer, RoofScout / permits /
   CompanyCam / QuickBooks / imports / data-entry records, a lead made from a PlanBuilder plan (until an appointment is set on it), a personal appointment, a lost lead, a customer we already had, or a list put in
   at once (4 leads or more by one person in one minute).
   Tests: tools/tests/test_WELCOMEIN_fn.mjs.
   ========================================================================== */
'use strict';
const DAY = 86400000, MIN = 60000;
const SETTLE = 10 * MIN, KEEP = 7 * DAY, MAX_JOBS = 6, CLAIMS = 'gc_lwjob_claims';
const VIA = 'staff entry';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function TJ(){ return require('./textjob.js'); }
function LW(){ return require('./lead-watch.js'); }
function phone10(v){ const d = s(v).replace(/\D/g, ''), x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }

/* when a record was put in: its own stamp, else only the day (noon). patch YEARBACK: a lead with an older day of its own is that old */
function madeAt(x){ const t = putIn(x), own = isFinite(t) ? Date.parse(s(x.leadDate || x.date).slice(0, 10) + 'T18:00:00Z') : NaN; return own < t - DAY ? own : t; }
function putIn(x){ for (const f of ['createdAt', 'addedAt', 'receivedAt']) { const v = x && x[f], t = typeof v === 'number' ? v : Date.parse(s(v)); if (isFinite(t)) return t; } const d = s(x && (x.created || x.date)).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && s(x && x.created) ? Date.parse(d + 'T18:00:00Z') : NaN; }
const AUTO_BY = /^(auto\b|crm\b|system|lead ?watch|lead inbox|server|website|roof ?scout|companycam|quickbooks|import|grayco( |$))/i;
const GONE = /^(lost|dead|deleted|declined|not\s*bidding|no\s*bid|pass(ed)?|archived|cancell?ed|dismissed|merged|spam|sales|blocked|duplicate)$/i;
function byOf(l){ return s(l.createdBy) || s(l.addedBy); }
/* a customer lead a person typed in (or '' + why not) */
function typedLead(l){
  if (!l || !s(l.id) || l.deleted || l._deleted || s(l.mergedInto)) return false;
  if (/^(LEADIN-|LEADMSG-|LI-|LEAD_RS_|LCC|QB_)/i.test(s(l.id)) || s(l.inboxId) || s(l.smsFrom)) return false;
  if (l.importedAt || l.importedHistory || l.dataEntry || l.historyOnly || l.noSend || s(l.qbId) || s(l.qbCustomerId) || s(l.ccamId) || s(l.fromProjectId) || l.websiteLead || s(l.campaignId) || s(l.maintPlanId) || s(l.renewalOf) || s(l.winbackId)) return false;
  if (low(l.createdVia) === 'planbuilder') return false;   /* patch PLANHASJOB: made for a drawing, nobody asked for a message. An appointment set on it brings the one welcome */
  const by = byOf(l); if (!by || AUTO_BY.test(by)) return false;
  let C; try { C = LW(); } catch (e) { return false; }
  if (/^bad$/i.test(s(l.lsaCheck)) || l.archived || l.dismissed || l.notBidding || l.noBid || [l.stage, l.status, l.inboxState].some(v => GONE.test(s(v)))) return false;   /* Won / converted is still our customer */
  try { return C.isCustomer(l) && !C.isLsa(l) && !/^(website)$/.test(C.kindOf(l)); } catch (e) { return false; }
}
/* patch LEADWELCOME (owner 12/10 + 12/21; found 12/24): the Lead Inbox writes bidStatus 'Reviewing' on EVERY lead it brings in, and that one word
   made each website / Google / phone homeowner lead "a bid lead": staff booked the visit and no welcome followed. What makes a lead a bid, never
   the word in bidStatus. '' = a homeowner's lead, else the sign that says no:
     a GC on it · a bid role (prime / sub) · kind or type commercial / government / bid / GC job · a bid due date, due-to company, bid number,
     pre-bid or a bid page · found on a bid board / plan room / by the bid watcher / a public body · plans to bid (a homeowner's own plans on a
     website lead are not that) · bid-role.js says prime or sub · a sub / supplier looking for work, RoofScout, a permit, a job copy, a soft lead ·
     where it came from is not known and nothing says it is a home · marked bad, lost, dead, spam, dismissed, archived, merged, not bidding */
function bidWhy(l){
  if (!l || !s(l.id)) return 'nothing to read'; const x = obj(l.leadExtra), any = k => s(l[k]) || s(x[k]);
  if (l.deleted || l._deleted || s(l.mergedInto) || l.archived || l.dismissed || l.notBidding || l.noBid || l.stub) return 'closed'; if (/bad$/i.test(any('lsaCheck'))) return 'a Google lead marked bad';
  if ([l.stage, l.status, l.inboxState, l.bidStatus].some(v => GONE.test(s(v)))) return 'lost / dismissed / not a lead';
  if (s(l.gc) || l.gcJob === true || /^gc$/i.test(any('hiredBy'))) return 'a GC';
  if (/^(prime|sub)$/i.test(any('bidRole'))) return 'a bid role'; if (/commercial|government|\bgov\b|\bbid\b/i.test([l.leadKind, l.type, x.leadKind].map(s).join(' '))) return 'a commercial / public bid';
  if (['bidDue', 'dueToCompany', 'bidNumber', 'bidPortalJob'].some(any) || s(l.preBid) || s(l.dueUnknown) || l.fromBidBoard) return 'bid dates / bid papers';
  const site = !!(l.websiteLead || x.websiteLead); if (!site && Array.isArray(l.plansLinks) && l.plansLinks.length) return 'plans to bid';
  let C; try { C = LW(); if (/^(prime|sub)$/.test(s(require('./bid-role.js').role(l)))) return 'a bid (' + s(require('./bid-role.js').role(l)) + ')'; } catch (e) { return 'the rules could not be read'; }
  let k = ''; try { k = C.kindOf(l); } catch (e) { return 'the rules could not be read'; }
  if (/^(lsa|website|phone|referral|source)$/.test(k)) return ''; return k === 'other' && /resid|home|insur/i.test(s(l.leadKind) + ' ' + s(l.type)) ? '' : 'not a homeowner lead (' + k + ')';
}
/* a customer's appointment put straight on the schedule: { name, phone, email } from the row's own boxes, else the one phone number in its title */
const WORDS = /appoint|site\s*visit|estimate|inspection|walk\s*-?\s*through|consult|measure|meeting|assessment/i;
function rowContact(r){
  if (!r) return { name: '', phone: '', email: '' };
  const title = s(r.title), found = (title.match(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g) || []).map(phone10).filter(Boolean), one = Array.from(new Set(found)).length === 1 ? found[0] : '';
  let name = s(r.customer) || s(r.client) || s(r.customerName) || s(r.contactName);
  const phone = phone10(r.phone) || phone10(r.customerPhone) || phone10(r.clientPhone) || one, email = [r.email, r.customerEmail, r.clientEmail].map(low).filter(okEmail)[0] || '';
  if (!name && phone && one) name = title.replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, ' ').replace(/[^\p{L}\p{N}&'. -]+/gu, ' ').replace(/\b(new|appointment|appt|site\s*visit|estimate|inspection|walk\s*-?\s*through|consult(ation)?|measure|meeting|assessment|with|for|at)\b/gi, ' ').replace(/^[\s\-–—:.]+|[\s\-–—:.]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { name, phone, email };
}
function entryRow(r){
  if (!r || !s(r.id) || s(r.leadId) || s(r.pid) || r.deleted || r._deleted || r.internal === true || r.private === true || /^(mine|private|personal)$/i.test(s(r.scope))) return false;
  if (s(r.vendor) || s(r.subId) || s(r.sub) || s(r.bidKind) || s(r.source) === 'Bid dates' || s(r.textId)) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s(r.date)) || /cancel/i.test(s(r.status)) || r.cancelled === true || r.canceled === true) return false;
  if (!(s(r.apptKind) || r.appointment === true || WORDS.test(s(r.type) + ' ' + s(r.title)))) return false;
  const c = rowContact(r); return !!(c.name && (c.phone || c.email));
}
/* is this job here because a person put its lead / appointment in after the rule started? → { at } or null (welcome.js eventOf) */
function entryOf(data, p, st){
  const arm = Date.parse(s(obj(st && st.entryArm).at)), seen = obj(obj(st && st.entryArm).seen); if (!isFinite(arm) || !p || s(process.env.ENTRY_WELCOME_OFF) === '1') return null;
  const pid = s(p.id), lid = s(p.leadId || p.fromLeadId);
  const l = arr(data.leads).find(x => (lid && s(x.id) === lid) || [x.pid, x.projectId, x.convertedTo].map(s).indexOf(pid) >= 0);
  if (!l || seen['l:' + s(l.id)] || !typedLead(l)) return null;
  const at = madeAt(l); return isFinite(at) && at >= arm && !crowd(data, l, at) ? { at, lead: l } : null;
}
function crowd(data, l, at){ const by = low(byOf(l)); return arr(data.leads).filter(x => low(byOf(x)) === by && Math.abs(madeAt(x) - at) < MIN).length >= 4; }

/* one look: makes the missing jobs. h = welcome.js helpers { customerOf, custKind, known, leadJob, isApptRow, importRec, startOf, link } */
async function step(data, st, t, h){
  const out = { made: [], waiting: 0 }, arm = Date.parse(s(obj(st.entryArm).at)), seen = obj(obj(st.entryArm).seen); if (!isFinite(arm)) return out;
  const leads = arr(data.leads), sched = arr(data.schedule), byId = {}; leads.forEach(l => { byId[s(l.id)] = l; });
  const want = [], fresh = ms => isFinite(ms) && ms >= arm && t - ms < KEEP;
  /* appointments first: the welcome says when we come */
  for (const r of sched) {
    const id = s(r.id); if (!id || s(r.pid) || seen['a:' + id] || h.importRec(r)) continue;
    const at = madeAt(r); if (!fresh(at) || t - at < 3 * MIN) continue;
    if (h.stale && s(r.leadId) && h.stale(data, byId[s(r.leadId)], r)) continue;   /* LEADWELCOME: booked before this rule came */
    if (!(h.startOf(r.date, r.time) > at - 60 * MIN)) continue;   /* a visit from the past written down later */
    if (s(r.leadId)) { const l = byId[s(r.leadId)]; if (!l || !h.isApptRow(r) || l.deleted || l._deleted || l.mergedInto || h.importRec(l) || /^(lost|dead|declined|dismissed|archived)/i.test(s(l.stage) || s(l.status))) continue; if (!want.some(w => w.lead === l)) want.push({ lead: l, row: r, at }); }
    else if (entryRow(r)) want.push({ row: r, at, contact: rowContact(r) });
  }
  if (s(process.env.ENTRY_WELCOME_OFF) !== '1') for (const l of leads) {   /* ENTRY_WELCOME_OFF=1: a lead alone brings nothing, an appointment still does */
    const id = s(l.id); if (seen['l:' + id] || want.some(w => w.lead === l) || !typedLead(l)) continue;
    const at = madeAt(l); if (!fresh(at) || t - at < SETTLE || crowd(data, l, at)) continue;
    want.push({ lead: l, at });
  }
  let claims = null;
  for (const w of want) {
    if (out.made.length >= MAX_JOBS) { out.waiting++; continue; }
    const l = w.lead, r = w.row || {}, k = w.contact || {};
    if (l && h.leadJob(data, l, w.row)) continue;   /* it has its job (the row gets it below in welcome.js) */
    const c = l ? h.customerOf(data, 'lead', l) : h.customerOf(data, 'job', { id: '', client: k.name, clientPhone: k.phone, clientEmail: k.email, address: s(r.address) });
    if (!c || !(c.phone || c.email) || (c.cust && h.importRec(c.cust))) continue;   /* the contact comes later: looked at again every run */
    if (h.custKind(c, null, l || r, data) === 'gc' || TJ().isCommercial([s(r.title), s(r.notes), l ? s(l.scope) : ''].join(' ')) || (l && TJ().isBid(l))) continue;
    if (h.known(data, st, c, l, null, r)) continue;   /* a customer we already had: no welcome, so no job from here */
    const key = l ? s(l.id) : 'SCHED-' + s(r.id);
    try {
      if (claims === null) { const row = (await TJ()._D.rows([CLAIMS]))[CLAIMS]; claims = obj(row && row.v); }
      const cl = obj(claims[key]), ca = Date.parse(s(cl.at)); if ((s(cl.pid) || s(cl.by)) && isFinite(ca) && t - ca < (s(cl.pid) ? 30 : 3) * MIN) { out.waiting++; continue; }   /* an open CRM page is making it */
      const by = l ? byOf(l) : s(r.createdBy) || s(r.by), u = h.user(data, l ? s(l.createdByEmail) || by : s(r.byEmail) || by) || {};
      const made = await TJ().ensureJob({ via: VIA, at: new Date(t).toISOString(), entryAt: new Date(w.at).toISOString(), noLead: !l, who: { name: by, email: low(u.email), pm: h.isPm(u) },
        lead: l ? Object.assign({}, l, { name: s(c.name), jobName: s(l.name), phone: c.phone, email: c.email, address: s(l.address || l.jobAddress || r.address), note: s(l.notes || l.scope) }) : { id: key, name: k.name, phone: c.phone, email: c.email, address: s(r.address), pm: h.isPm(h.user(data, s(r.assigneeEmail) || s(r.assignee))) ? s(r.assignee) : '', note: [s(r.title), s(r.date) + (s(r.time) ? ' ' + s(r.time) : ''), s(r.notes)].filter(Boolean).join(' · ') } });
      if (!made.ok) continue;
      out.made.push({ key, pid: made.pid, made: !!made.made });
      if (l && made.made) { claims[key] = { by: 'server', at: new Date(t).toISOString(), pid: made.pid }; await TJ()._D.write(CLAIMS, claims).catch(() => {}); }
      if (made.job && !arr(data.projects).some(p => s(p.id) === made.pid)) data.projects = arr(data.projects).concat([made.job]);
      if (w.row) { await h.link(s(r.id), { pid: made.pid }); r.pid = made.pid; }
    } catch (e) { out.error = s(e && e.message); }
  }
  return out;
}
/* the first run: everything in the CRM now is "seen" */
function armWith(data, t){ const seen = {}; arr(data.leads).forEach(l => { if (s(l.id)) seen['l:' + s(l.id)] = 1; }); arr(data.schedule).forEach(r => { if (s(r.id)) seen['a:' + s(r.id)] = 1; }); return { at: new Date(t).toISOString(), seen }; }
module.exports = { step, armWith, bidWhy, entryOf, entryRow, rowContact, typedLead, madeAt, VIA, KEEP, SETTLE };
