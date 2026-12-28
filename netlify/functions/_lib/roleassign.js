/* ============================================================================
   GrayCo — THE ONLY AUTOMATIC LEAD ASSIGNMENTS, BY ROLE (patch PMTEXTONLY, owner 12/18).   netlify/functions/_lib/roleassign.js

   Owner 12/18: "no one gets lead automatically anymore except if I choose them to like a lead estimator or lead insurance or
   mitigation manager … mitigation managers do receive those leads automatically as soon as we get them especially as emergency.
   Insurance claim and tpa leads go through process but after 2 hours they get assigned to lead insurance pm and then he can then
   assign that lead to another pm or keep himself … Lead estimator gets auto assigned after 48 hours to jobs admin didn't set
   estimator or pm for … If no lead estimator no one gets assigned."

   Three rules, each to the person holding a ROLE (never a name in code):
     A. 'mit' — a mitigation lead (water / fire / mold mitigation, an emergency) → the Mitigation Manager role (emergency.js
        mitigationMgrs: an active person whose role / title / profile says mitigation + manager) AT ONCE. Its text is an emergency
        text (no quiet-hours hold added). Leads older than 24 h are left alone (no backlog burst on the first run).
     B. 'ins' — an insurance claim / TPA / insurance program lead (lead-roles.js classify → 'insurance') nobody (a person) has
        2 hours after it came in → the Lead Insurance PM role (⚙ Team roles "Senior Insurance PM", lead-roles.js holder). He keeps
        it or gives it to another PM — his hand-off is a person's assignment (pmtextonly.assigner), the normal assignment text.
     C. 'est' — a COMMERCIAL lead (a bid invitation, or a commercial / industrial / government lead) still with no PM / estimator set
        by a person 48 hours after it came in → the Lead Estimator role (_lib/estimator.js: the one person with the Estimator role, else
        the Leads ⚙ "Senior Estimator" pick — never the admins). Owner 12/19: "Just commercial [for] 48 hours. Residential jobs go to
        unassigned where anyone can get it" — a residential lead is never given by C: it stays in 🙋 Unclaimed (leadqueue.js).
   A role nobody holds → nobody is assigned; the lead stays in 🙋 Unclaimed (a commercial mitigation / insurance lead then waits for C).
   Never: a closed / dismissed / not-good lead, a Google LSA lead with no phone number, a PM's own lead (LEADORIGIN), a sub /
   supplier looking for work, a soft lead, a lead a person already assigned (in the Lead Inbox or the CRM), a lead a rule already
   assigned once (item.roleRule). Leads older than 7 days are left alone (no backlog burst).
   Everybody else gets nothing automatically (the Senior Roofing PM / trade routing, the 5 PM default, the lead-role holds: NOAUTO2).
   Logged on the lead: assignedBy "<rule>" + a note; the CRM copies it (hold 'auto', LEADHOLD fromItem). The holder gets ONE text
   (smsalert.ruleText: the assignment-text format, the rule's own opening) and a 🔔. Runs in the 10-minute sweep (bid-inbox
   releaseHolds); a new website / partner lead is checked for rule A when it is filed (routeLead). No new timer.
   A VETTED emergency (emergladder.js canStartEmergency — TPA-flagged, staff-verified or LSA-screened) is neither A nor B: it has its own chain
   of command (_lib/emergladder.js, owner 12/18); bid-inbox roleRules leaves out every lead the chain has.
   → RULES, kindOf(l), eligible(it, crm, now, D), due(items, crmLeads, now, D), holder(rule, ctx), fields(x, rule, h, now)
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const H = 3600e3;
const RULES = {
  mit: { rule: 'mit', label: 'Mitigation Manager', after: 0, max: 24 * H, field: 'pm', by: 'Mitigation rule — the Mitigation Manager role', head: '🚨 Mitigation lead — it\'s yours', emergency: true },
  ins: { rule: 'ins', label: 'Lead Insurance PM', after: 2 * H, max: 7 * 24 * H, field: 'pm', by: '2-hour insurance rule — the Lead Insurance PM role', head: 'Insurance lead not assigned in 2 h — it\'s yours' },
  /* D. 'clm' (owner 12/24: a new claim from claims@ goes straight to the Insurance Project Manager, the admins are told) — the one exception to "a PM gets a
     lead only from an admin or the office". Never from the sweep below: only _lib/claim-lead.js gives it, for a claim that came to claims@. */
  clm: { rule: 'clm', label: 'Insurance Project Manager', after: Infinity, max: 0, field: 'pm', by: 'claims@ rule — the Insurance Project Manager position' },
  est: { rule: 'est', label: 'Lead Estimator', after: 48 * H, max: 7 * 24 * H, field: 'estimator', by: '48-hour rule (nobody assigned it)', head: 'Nobody assigned this lead in 48 h — it\'s yours' }
};
/* an assignedBy written by one of these rules (pmlsa.verdict: owner-chosen, so it counts) */
const RULE_BY = /^(Mitigation rule — the Mitigation Manager role|2-hour insurance rule — the Lead Insurance PM role|48-hour rule \(nobody assigned it\)|claims@ rule — the Insurance Project Manager position)$/;
const BAD_STATUS = /^(dismissed|merged|deleted|archived|closed|lost|won|converted|not ?a ?lead|not ?good|bad|spam|junk)$/i;
function LW(){ return require('./lead-watch.js'); }
function PL(){ return require('./pmlsa.js'); }
function merged(it){ return Object.assign({}, obj(it && it.leadExtra), it || {}); }

/* 'mit' | 'ins' | '' — the lead's own rule (every lead also has C at 48 h) */
function kindOf(l){
  l = merged(l); let mit = false;
  try { if (require('./emergladder.js').canStartEmergency(l, {})) return 'eins'; } catch (e) {}   /* a VERIFIED emergency: the emergency chain (emergladder.js) — not A / B (a TPA / LSA-screened one: bid-inbox roleRules skips leads the chain has) */
  try { mit = require('./emergency.js').isMitigation(l); } catch (e) { mit = false; }
  if (!mit && [l.type, l.leadKind, l.jobType, l.service].some(f => /\bmitigation\b/i.test(s(f)) || /^(water|fire|mold|mould)( damage| mitigation| remediation)?$/i.test(s(f)))) mit = true;
  if (mit) return 'mit';
  let k = ''; try { k = require('./lead-roles.js').classify(l, () => false); } catch (e) { k = ''; }
  return k === 'insurance' ? 'ins' : '';
}
/* a PM / estimator a PERSON set (automation's marks do not count — pmlsa.autoMarks) */
function personHas(l){ l = obj(l); if (!LW().assignee(l)) return false; try { if (PL().byPosition(l)) return true; } catch (e) {} /* CLAIMSTRAIGHT */ let a = []; try { a = PL().autoMarks(l); } catch (e) { a = []; } return !a.length; }
function ownLead(l){ try { const LO = require('./lead-origin.js'); return /^(approved|pending)$/.test(LO.ownState(l)) || LO.legacyOwn(l) || !!s(l.createdByPm); } catch (e) { return !!s(l && l.createdByPm); } }
/* → '' when the rules may look at it, else why not */
function skipWhy(it, c){
  if (!it || !it.id || it.stub) return 'not a lead';
  if (obj(it.roleRule).rule) return 'a rule assigned it already';
  const l = merged(it);
  if (BAD_STATUS.test(s(it.status)) || LW().closed(l)) return 'closed / dismissed / not good';
  const k = LW().kindOf(l); if (!(k === 'bid' || LW().isCustomer(l))) return 'not a lead (' + k + ')';
  let np = false; try { np = PL().noPhone(l); } catch (e) { np = false; } if (np) return 'Google LSA lead with no phone number';
  if (ownLead(l)) return 'a PM\'s own lead';
  if (personHas(it)) return 'a person assigned it';
  if (c) { const cl = merged(c); if (c.deleted || c._deleted || LW().closed(cl) || BAD_STATUS.test(s(c.status))) return 'closed in the CRM'; if (personHas(c) || ownLead(cl)) return 'a person has it in the CRM'; if (obj(c.roleRule).rule) return 'a rule assigned it already'; }
  /* the office's 👤 Give to… is waiting for an admin: the lead is seen, not lost in the weeds — no rule takes it while that waits */
  if ((c && s(obj(c.estGive).name)) || s(obj(it.estGive).name)) return 'an office pick is waiting for an admin';
  return '';
}
/* rule C is commercial only (owner 12/19): a bid invitation, a prime / sub bid, or a commercial / industrial / government lead —
   never one marked residential */
const COMM = /commerc|industr|government|municipal|federal|public works/i;
function commercial(l){
  l = merged(l); const ty = [l.leadKind, l.type, l.projectType, l.jobType, l.kind].map(s).join(' ');
  if (/residential|homeowner/i.test(ty)) return false;
  if (l.isCommercial === true || l.commercial === true || COMM.test(ty) || /^(prime|sub)$/i.test(s(l.bidRole))) return true;
  let k = ''; try { k = LW().kindOf(l); } catch (e) { k = ''; } return k === 'bid';
}
/* the rules due now for this item, in order (the first whose role is held wins; an empty role → the next, e.g. C at 48 h) */
function rulesFor(it, c, now){
  if (skipWhy(it, c)) return [];
  const born = LW().bornAt(merged(it)); if (!isFinite(born)) return [];
  const age = now - born, k = kindOf(Object.assign({}, obj(c), it)), out = [];
  if (k !== 'ins' /* PMTEXTSTRICT (owner 12/22: "PMs get leads only from admin or office"): rule B is off — an insurance lead waits for the office / an admin */ && RULES[k] && age >= RULES[k].after && age <= RULES[k].max) out.push(k);
  let g = false; try { g = !!require('./smsalert.js')._r.isLsaLead(it, it); } catch (e) { g = false; }   /* LSASENDNOPH: a Google LSA lead is never given to an estimator (owner 12/17) — a person sends it */
  if (!g && age >= RULES.est.after && age <= RULES.est.max && commercial(Object.assign({}, obj(c), it))) out.push('est');   /* owner 12/19: commercial only */
  return out;
}
/* [{ it, rules }] for the Lead Inbox items (crmLeads: the CRM's leads, read only) */
function due(items, crmLeads, now){
  const t = typeof now === 'number' ? now : Date.now(), byInbox = {};
  arr(crmLeads).forEach(l => { if (l && l.inboxId) byInbox[s(l.inboxId)] = l; });
  const out = []; arr(items).forEach(it => { const r = it ? rulesFor(it, byInbox[s(it.id)], t) : []; if (r.length) out.push({ it, rules: r, crm: byInbox[s(it.id)] || null }); });
  return out;
}
/* the role holder: ctx = { users, team, est (estimator.js resolve) } → { name, email, label } | null */
function active(u){ return !!u && u.active !== false && u.departed !== true && u.deleted !== true && !/^(terminated|inactive|former|departed|fired|disabled)$/i.test(s(u.status)); }
function holder(rule, ctx){
  ctx = obj(ctx); const users = arr(ctx.users);
  if (rule === 'mit') {
    let ems = []; try { ems = require('./emergency.js').mitigationMgrs(users); } catch (e) { ems = []; }
    const l = ems.map(low).filter((e, i, a) => e && a.indexOf(e) === i).sort();   /* several → the same one every time */
    const u = l.length ? users.find(x => x && low(x.email) === l[0]) : null;
    return u && active(u) ? { name: s(u.name) || l[0], email: l[0], label: RULES.mit.label } : null;
  }
  if (rule === 'ins') { let h = null; try { h = require('./lead-roles.js').holder('insurance', ctx.team, users); } catch (e) { h = null; } return h && /@/.test(s(h.email)) ? { name: s(h.name) || h.email, email: low(h.email), label: RULES.ins.label } : null; }
  if (rule === 'foreman') {   /* the emergency chain's Foreman (owner 12/18): the saved seat (gc_team_settings.leadRoles.foreman), else the active people whose ROLE / title says Foreman — several → the same one every time */
    let t = ctx.team; if (typeof t === 'string') { try { t = JSON.parse(t); } catch (e) { t = null; } }
    const seat = obj(obj(obj(t).leadRoles).foreman), se = low(seat.email);
    if (se) { const u = users.find(x => x && low(x.email) === se); return u && active(u) ? { name: s(u.name) || se, email: se, label: 'Foreman' } : null; }
    const l = users.filter(u => u && /@/.test(s(u.email)) && active(u) && /\bforem[ae]n\b/i.test([u.role, u.title, u.position, u.profile, u.roleName, u.roleLabel].map(s).join(' '))).map(u => low(u.email)).sort();
    const u = l.length ? users.find(x => x && low(x.email) === l[0]) : null;
    return u ? { name: s(u.name) || l[0], email: l[0], label: 'Foreman' } : null;
  }
  if (rule === 'est') {
    const e = obj(ctx.est);
    if (!(e.found || e.source === 'setting') || e.ambiguous || e.none || e.source === 'admins' || !/@/.test(s(e.email))) return null;
    return { name: s(e.name) || low(e.email), email: low(e.email), label: RULES.est.label };
  }
  return null;
}
/* the fields that give item x to h by this rule (the CRM copies them: hold 'auto', LEADHOLD fromItem) */
function fields(x, rule, h, now){
  const R = RULES[rule], at = new Date(typeof now === 'number' ? now : Date.now()).toISOString(), f = R.field, o = {};
  o[f] = h.name; o[f + 'Email'] = h.email; if (f === 'estimator') { o.pm = ''; o.pmEmail = ''; } else if (!s(x.estimator)) { o.estimator = ''; o.estimatorEmail = ''; }
  Object.assign(o, { assignedBy: R.by, assignedAt: at, roleRule: { rule, at, to: h.email, name: h.name, label: R.label },
    pmAssign: { email: h.email, name: h.name, by: R.by, byEmail: '', role: 'rule', at } });
  o.hold = Object.assign({}, obj(x.hold), { state: 'auto', name: h.name, email: h.email, field: f, label: R.label, k: 'rule:' + rule, until: at, at: s(obj(x.hold).at) || at, doneAt: at, doneBy: R.by });
  o.notes = arr(x.notes).concat(['👤 ' + R.by + ' → ' + h.name + ' (' + R.label + ')']).slice(-8);
  if (s(x.status) === 'new') o.status = 'imported';
  return o;
}
module.exports = { RULES, RULE_BY, kindOf, commercial, skipWhy, rulesFor, due, holder, fields, personHas };
