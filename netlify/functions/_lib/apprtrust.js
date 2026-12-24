/* netlify/functions/_lib/apprtrust.js — patch APPRTRUST (owner 12/16): "I want less approvals as owners I want PMs to do their own
   approvals and if they click something it doesn't need an approval. Approvals are mainly for anything that is automatic they just approve
   that action for a while until we want to stop approving that action and automatic it because we trust it. Eventually I want all auto
   but we have to trust what it's doing so we're in testing mode all month."
   + the routing the owner approved 12/16 (change orders: "I just want to see over 10k"; "Apms get super and pm approvals"; "If we are pm
   and admin obviously we'll still get some of those approvals unless there is an apm or superintendent on the project").

   ONE file for the server (require) and the CRM page (apprtrust-core.js is a word-for-word copy → window._gcApprTrustCore). Pure: no
   network, no storage, no clock except what is passed. Gated by ROLE and the job assignment, never by a name.

   1. A PERSON'S OWN CLICK NEVER NEEDS APPROVAL. A card queued with clickBy (the signed-in person who pressed send / post / invite / assign /
      schedule / upload) is not left waiting: it runs at once, recorded on the item (byClick, the person, when) and in the job's history
      (✉️ Communications reads sent cards). Still a card even after a click — the owner's explicit list (keepReason):
        own_lead  a PM's "This is my own lead" claim (admin)          budget    budgets (admin)
        payroll   payroll / pay / a PM's own time / pay / expenses     money_out payments, refunds, payouts, credits
        security  staff access, roles, sign-ins                        legal     contracts, lien papers, legal notices
        price     price book / rate / price changes                    ads       ad spend
        golive    the welcome / portal invite until January 4 (data-entry mode: admin / office approval cards — product rule)
      and a change order / PO over the PM limit or over the job budget (limitCheck → an admin approves).
   2. AUTOMATIC CARDS GO TO THE JOB'S PEOPLE, not the owners (chainFor):
        super-level (field) cards:   Super → APM → PM   (no super: APM → PM; over the field $ limit: PM-level)
        PM-level cards:              APM → PM           (no APM: the PM — an admin who is the job's PM gets them like any PM)
        estimator (bids, estimates): the estimator → PM
        setter (RESBIDS P10 post):   whoever set it → PM
        office-level / no one on the job: the office first (step 'office'), the admins after 24 h
        admin-level: the admins.
      item.holder = who it waits on now; item.chain = everyone who may act ("For: Super → APM → PM"); the PM always may.
      ESCALATION (sweep, every 15 min with approval-escalate.js): a super card not handled by 6 PM that day → the next in the chain; an APM /
      estimator / setter card not handled in 1 business day → the PM; a PM card not handled in 1 business day → item.watch (the office /
      admin 👀 watch list — a bell in the CRM, never a text); an office card after 24 h → the admins.
   3. TRUST PER ACTION. For each automatic kind (Trust rows: CATALOG entries with auto: true): approvals vs edits vs declines in the last
      30 days (stats); mode Ask each time | Automatic (cfg.mode[kind] = { mode, at, by } — an admin only, portal.js op 'trust_set');
      Automatic = no card: the action runs and is logged (trustAuto), ↩ Undo while it has not gone out yet. Suggest flipping (💡, never by
      itself): ≥ 20 approvals, ≥ 95 % without changes, over ≥ 14 days.
   4. TESTING MODE: until the go-live end date (golive.js januaryEndDay) every automatic CUSTOMER-facing kind stays Ask each time, whatever
      the switch says; internal and sub kinds follow their switch. The AUTOAPPROVE 24 h rule (autoappr.js) applies only to what is left on
      Ask each time (a click or an Automatic kind never waits) and keeps its own start date and exclusions. What may be sent at all (pause.js,
      golive.js, quiet hours) is untouched: a direct run goes through the same send path as an approval.
   5. OWNER 12/16 (later): proposals / finished estimates / contracts → the estimator while bidding, else the PM (a person's own finish is a
      click — no card); an automatic invoice → the job's PM (never the office) until that PM turns on Automatic for it in HIS Trust; each PM
      sets Ask / Automatic per action for his own jobs and may let the office and / or the admins act on his cards without asking him (only
      admins change everyone's and the company defaults); marketing cards (posts, campaigns, review replies, ad changes / spend) → the
      Marketing Manager role, and after 3 days the admins too (send it back or do it) — no alarm wording.
   Settings: gc_kv "gc_appr_trust" = { route: { kind: level }, mode: { kind: { mode, at, by } }, limits: { co, po, field },
     pm: { email: { mode: { kind: { mode, at, by } }, office: bool, admin: bool, at, by } }, log: [] }. */
(function(root, factory){ var m = factory(root); if (typeof module === 'object' && module.exports) module.exports = m; else root._gcApprTrustCore = m; })(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
var KEY = 'gc_appr_trust';
var TZ = 'America/Chicago';
var LIMITS = { co: 10000, po: 10000, field: 500 };   /* owner 12/16: change orders over $10,000 → admin; POs the same default (own setting); field $500 */
var LEVELS = ['super', 'pm', 'estimator', 'setter', 'marketing', 'office', 'admin'];
var LEVEL_L = { super: 'Super → APM → PM', pm: 'APM → PM', estimator: 'Estimator → PM', setter: 'Who set it → PM', marketing: 'Marketing Manager → admins (3 days)', office: 'Office → admins', admin: 'Admins' };
var ROLE_L = { super: 'Super', apm: 'APM', pm: 'PM', estimator: 'Estimator', setter: 'Set by', marketing: 'Marketing Manager', office: 'Office', admin: 'Admins' };

/* kind → [label, audience (customer | sub | internal), default level, automatic? (a Trust row)] */
var CATALOG = {
  /* customer messages on the job (PM) */
  customer_welcome: ['Welcome text / portal invite', 'customer', 'pm', 1], welcome: ['Welcome e-mail', 'customer', 'pm', 1], portal_link: ['Portal link', 'customer', 'pm', 1],
  next_steps: ['What happens next', 'customer', 'pm', 1], appt_confirm: ['Appointment notice', 'customer', 'pm', 1], appt_reminder: ['Appointment reminder', 'customer', 'pm', 1],
  closeout: ['Closeout papers', 'customer', 'pm', 1], checkup: ['One-year checkup', 'customer', 'pm', 1], progress_update: ['Progress update', 'customer', 'pm', 1],
  weekly_update: ['Weekly update', 'customer', 'pm', 1], thank_you: ['Thank-you + review request', 'customer', 'pm', 1], review_request: ['Review request', 'customer', 'pm', 1],
  estimate_followup: ['Estimate follow-up (day 3 / 7)', 'customer', 'estimator', 1], kickoff: ['Signed-estimate kickoff', 'customer', 'pm', 1],
  invoice: ['Invoice e-mail', 'customer', 'pm', 1], final_invoice: ['Final invoice e-mail', 'customer', 'pm', 1], final_reminder: ['Invoice reminder', 'customer', 'pm', 1],
  payment_reminder: ['Past-due reminder', 'customer', 'pm', 1], invoice_statement: ['Statement', 'customer', 'pm', 1], pay_app: ['Pay application', 'customer', 'pm', 1],
  cneeds_remind: ['Portal "we need" reminder', 'customer', 'pm', 1], sign_co_nudge: ['Signing reminder', 'customer', 'pm', 1], gcp_co_nudge: ['GC change-order reminder', 'customer', 'pm', 1],
  portal_docs: ['New papers notice', 'customer', 'pm', 1], portal_publish: ['Put in portal', 'customer', 'pm', 1], portal_post: ['Portal post', 'customer', 'pm', 1],
  warranty_check: ['Warranty check-in', 'customer', 'pm', 1], anniversary: ['Anniversary note', 'customer', 'pm', 1], maint_reminder: ['Maintenance visit reminder', 'customer', 'pm', 1],
  lead_first_contact: ['First e-mail to a new lead', 'customer', 'pm', 1], lead_good_text: ['"A PM will reach out" text', 'customer', 'pm', 1], missed_call: ['Missed-call follow-up', 'customer', 'pm', 1],
  winback: ['Win-back e-mail', 'customer', 'pm', 1], mail_followup: ['Mail follow-up', 'customer', 'pm', 1], brain_email: ['Drafted e-mail', 'customer', 'pm', 1],
  document: ['Paper from the library', 'customer', 'pm', 0], selection_sign: ['Selections to sign', 'customer', 'pm', 0], walkthrough_sign: ['Walk-through to sign', 'customer', 'pm', 0],
  gcp_link: ['GC portal link', 'customer', 'pm', 0], msg_reply: ['Reply from Messages', 'customer', 'pm', 0], preq_reply: ['Portal request reply', 'customer', 'pm', 0],
  preq_decline: ['Portal request "not possible"', 'customer', 'pm', 0], preq_change: ['Customer portal request', 'customer', 'pm', 1], preq_project: ['Customer project request', 'customer', 'pm', 1],
  pchoice_submit: ['Customer submitted choices', 'customer', 'pm', 1], announcement: ['Staff announcement', 'internal', 'pm', 0],
  /* subs on the job */
  bid_invite: ['Bid invite', 'sub', 'estimator', 1], sub_autoinvite: ['Sub invite', 'sub', 'estimator', 1], bp_notice: ['Plans / addenda posted', 'sub', 'estimator', 1],
  sub_coi_expired: ['COI reminder', 'sub', 'pm', 1], sub_sched_change: ['Sub schedule change request', 'sub', 'pm', 1], sub_contact: ['Sub contact (what to share)', 'sub', 'pm', 1],
  sub_lien_request: ['Sub lien-waiver request', 'sub', 'pm', 1], p10: ['P10 bid posting', 'sub', 'setter', 1], sched_revision: ['Schedule revision', 'internal', 'pm', 1],
  /* money on the job (PM, with limits) */
  supplier_po: ['Supplier PO', 'sub', 'pm', 0], co: ['Change order', 'customer', 'pm', 0], change_order: ['Change order', 'customer', 'pm', 0], sign_change_order: ['Change order to sign', 'customer', 'pm', 0],
  gcp_co_contract: ['GC change order', 'customer', 'pm', 0], sub_invoice: ['Sub bill (check against contract / PO)', 'internal', 'pm', 0], sub_bill: ['Sub bill (check against contract / PO)', 'internal', 'pm', 0],
  material_request: ['Material request', 'internal', 'super', 0], supplier_order: ['Supplier order', 'internal', 'pm', 0],
  /* field (super) */
  daily_log: ['Daily log sign-off', 'internal', 'super', 1], crew_checkin: ['Crew / sub check-in', 'internal', 'super', 1], no_show: ['Crew / sub no-show', 'internal', 'super', 1],
  delivery: ['Delivery', 'internal', 'super', 1], field_photo: ['Field photos', 'internal', 'super', 1], punch_item: ['Punch item', 'internal', 'super', 1],
  sched_day: ['Schedule-day confirmation', 'internal', 'super', 1], inspection_sched: ['Inspection scheduled', 'internal', 'super', 1], safety_item: ['Safety checklist item', 'internal', 'super', 1],
  field_note: ['Field change note', 'internal', 'super', 0],
  /* the office */
  drive_public: ['Drive link to make public', 'internal', 'office', 1], lead_unassigned: ['Unassigned lead (after the ladder)', 'internal', 'office', 1],
  sub_doc_request: ['COI / W-9 request', 'sub', 'office', 1], gcp_coi: ['GC COI request', 'sub', 'office', 1], w9_reply: ['W-9 reply', 'sub', 'office', 1],
  contact_update: ['Contact update', 'internal', 'office', 1], dup_merge: ['Duplicate merge', 'internal', 'office', 1], record_fix: ['Record fix', 'internal', 'office', 1],
  lead_assign: ['Assign a lead', 'internal', 'office', 0], portal_signup: ['Portal sign-up', 'customer', 'office', 0],
  /* proposals / estimates / contracts (owner 12/16: the estimator while bidding, else the PM; a person's own finish = a click) */
  proposal_send: ['Proposal to the customer (portal + send)', 'customer', 'estimator', 1], estimate_send: ['Finished estimate to the portal', 'customer', 'estimator', 1],
  contract: ['Contract for signature', 'customer', 'estimator', 1], sign_contract: ['Contract to sign', 'customer', 'estimator', 1],
  /* marketing (owner 12/16: the Marketing Manager; the admins after 3 days) */
  social_post: ['Social post', 'customer', 'marketing', 1], soc_week: ['The week of posts', 'customer', 'marketing', 1], mkt_campaign: ['Marketing campaign', 'customer', 'marketing', 1],
  mkt_neighbor: ['Neighbor mailer', 'customer', 'marketing', 1], mkt_outreach: ['HOA / PM outreach', 'customer', 'marketing', 1], mkt_page: ['Website page text', 'customer', 'marketing', 1],
  mkt_event: ['Roof event notice', 'customer', 'marketing', 1], mkt_giveaway: ['Giveaway winner e-mail', 'customer', 'marketing', 1], review_reply: ['Review reply', 'customer', 'marketing', 1],
  mkt_ad: ['Ad change', 'internal', 'marketing', 0], mkt_addraft: ['Paid-ad draft', 'internal', 'marketing', 0], mkt_spend: ['Ad spend suggestion', 'internal', 'marketing', 0],
  mkt_experiment: ['Marketing experiment', 'internal', 'marketing', 0], mkt_postretry: ['Post retry', 'internal', 'marketing', 0]
};
var MKT_RE = /^(mkt_(?!payout|feature)|social_post|soc_|review_reply|gbp_reply)/;
function isMkt(k){ return MKT_RE.test(low(k)); }
var NOKEEP = { draw_draft: 1, sub_invoice: 1, sub_bill: 1, dup_merge: 1, contact_update: 1, record_fix: 1, supplier_po: 1, material_request: 1, supplier_order: 1, sub_lien_request: 1, sub_coi_expired: 1, sub_doc_request: 1, proposal_send: 1, estimate_send: 1, contract: 1, sign_contract: 1 };   /* the owner's split: these are the PM's / office's even though the risk map calls them money / merge */
function def(kind){ var d = CATALOG[low(kind)]; return d ? { kind: low(kind), label: d[0], aud: d[1], level: d[2], auto: !!d[3] } : null; }
function deps(){
  var R = null, OR = null;
  try { if (typeof require === 'function') { R = require('./apprrisk.js'); OR = require('./ownrules.js'); } } catch (e) {}
  if (!R && root) R = root._gcApprRisk || null;
  if (!OR && root) OR = root._gcOwnRulesCore || null;
  return { R: R, OR: OR };
}
function audOf(x){ var d = def(x && x.kind); if (d) return d.aud; try { var a = deps().R.audience(x); return a === 'outside' ? 'sub' : a; } catch (e) { return 'customer'; } }

/* ── settings ── */
function cfgOf(raw){
  var c = obj(raw), out = { route: {}, mode: {}, limits: { co: LIMITS.co, po: LIMITS.po, field: LIMITS.field }, log: arr(c.log).slice(0, 200) };
  Object.keys(obj(c.route)).forEach(function(k){ var v = low(c.route[k]); if (LEVELS.indexOf(v) >= 0 && /^[a-z0-9_]{1,60}$/.test(k)) out.route[k] = v; });
  Object.keys(obj(c.mode)).forEach(function(k){ var m = obj(c.mode[k]); if (/^[a-z0-9_]{1,60}$/.test(k) && (m.mode === 'auto' || m.mode === 'ask')) out.mode[k] = { mode: m.mode, at: s(m.at), by: s(m.by) }; });
  var L = obj(c.limits); ['co', 'po', 'field'].forEach(function(k){ var n = num(L[k]); if (n > 0 && n < 1e7) out.limits[k] = Math.round(n); });
  out.pm = {};
  Object.keys(obj(c.pm)).forEach(function(e){ var r = obj(c.pm[e]), em = low(e); if (!/^[^@\s]+@[^@\s]+$/.test(em)) return; var o = { mode: {}, office: r.office === true, admin: r.admin === true, at: s(r.at), by: s(r.by) };
    Object.keys(obj(r.mode)).forEach(function(k){ var m = obj(r.mode[k]); if (/^[a-z0-9_]{1,60}$/.test(k) && (m.mode === 'auto' || m.mode === 'ask')) o.mode[k] = { mode: m.mode, at: s(m.at), by: s(m.by) }; });
    out.pm[em] = o; });
  return out;
}
/* an admin's change → the new settings, each change logged (who / when / what); never a customer kind to Automatic in testing mode */
function cleanSet(body, was, who, nowMs, janEndMs, opt){
  var c = cfgOf(was), b = obj(body), at = new Date(nowMs).toISOString(), by = s(who && (who.name || who.email)) || 'admin', changes = [];
  opt = opt || { admin: true };
  /* a PM's own settings (his jobs): Ask / Automatic per action, and may the office / the admins act on his cards without asking him */
  if (b.pm && typeof b.pm === 'object') {
    var em = low(b.pm.email) || low(who && who.email), errs0 = [];
    if (!opt.admin && em !== low(who && who.email)) return { cfg: c, changes: [], errors: ['You can change only your own settings (an admin changes everyone’s).'] };
    if (!/^[^@\s]+@[^@\s]+$/.test(em)) return { cfg: c, changes: [], errors: ['Whose settings?'] };
    var me = c.pm[em] || { mode: {}, office: false, admin: false };
    Object.keys(obj(b.pm.mode)).forEach(function(k){
      var m = low(b.pm.mode[k]); if ((m !== 'auto' && m !== 'ask') || !def(k)) return;
      if (m === 'auto' && testingLocked(k, nowMs, janEndMs)) { errs0.push(def(k).label + ' talks to customers — it stays "Ask each time" in testing mode (until ' + dayOf(janEndMs) + ').'); return; }
      if (m === 'auto' && keepReason({ kind: k })) { errs0.push(def(k).label + ' always needs an approval.'); return; }
      var cur = me.mode[k] ? me.mode[k].mode : ''; if (cur === m) return;
      me.mode[k] = { mode: m, at: at, by: by }; changes.push({ at: at, by: by, what: 'pm mode', pm: em, kind: k, from: cur || 'company', to: m });
    });
    ['office', 'admin'].forEach(function(f){ if (typeof b.pm[f] === 'boolean' && b.pm[f] !== me[f]) { changes.push({ at: at, by: by, what: 'pm lets ' + f, pm: em, from: me[f], to: b.pm[f] }); me[f] = b.pm[f]; } });
    me.at = at; me.by = by; c.pm[em] = me; c.log = changes.concat(c.log).slice(0, 200);
    return { cfg: c, changes: changes, errors: errs0 };
  }
  if (!opt.admin) return { cfg: c, changes: [], errors: ['Only an admin can change the company’s 🤝 Trust.'] };
  Object.keys(obj(b.mode)).forEach(function(k){
    var m = low(b.mode[k]); if ((m !== 'auto' && m !== 'ask') || !def(k)) return;
    if (m === 'auto' && testingLocked(k, nowMs, janEndMs)) { changes.push({ error: def(k).label + ' talks to customers — it stays "Ask each time" in testing mode (until ' + dayOf(janEndMs) + ').' }); return; }
    var cur = c.mode[k] ? c.mode[k].mode : 'ask'; if (cur === m) return;
    c.mode[k] = { mode: m, at: at, by: by }; changes.push({ at: at, by: by, what: 'mode', kind: k, from: cur, to: m });
  });
  Object.keys(obj(b.route)).forEach(function(k){
    var v = low(b.route[k]); if (LEVELS.indexOf(v) < 0 || !def(k)) return;
    var cur = c.route[k] || def(k).level; if (cur === v) return;
    if (v === def(k).level) delete c.route[k]; else c.route[k] = v; changes.push({ at: at, by: by, what: 'route', kind: k, from: cur, to: v });
  });
  Object.keys(obj(b.limits)).forEach(function(k){
    if (!(k in LIMITS)) return; var n = Math.round(num(b.limits[k])); if (!(n > 0 && n < 1e7)) { changes.push({ error: 'A limit must be a dollar amount above 0.' }); return; }
    if (c.limits[k] === n) return; changes.push({ at: at, by: by, what: 'limit', kind: k, from: c.limits[k], to: n }); c.limits[k] = n;
  });
  var errs = changes.filter(function(x){ return x.error; }), ok = changes.filter(function(x){ return !x.error; });
  c.log = ok.concat(c.log).slice(0, 200);
  return { cfg: c, changes: ok, errors: errs.map(function(x){ return x.error; }) };
}
function dayOf(ms){ try { return new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; } }

/* ── what stays a card no matter who clicked (the owner's explicit list) ── */
function keepReason(x){
  x = x && typeof x === 'object' ? x : { kind: x };
  var k = low(x.kind), m = x.meta || {};
  if (m.welcomeAppr === true) return 'golive';
  if (/own_?lead|lead_?claim|my_?own/.test(k) || m.ownLead === true || m.ownLeadClaim === true) return 'own_lead';
  if (NOKEEP[k]) return '';
  if (isCo(k) || isPo(k)) return '';   /* change orders / POs: the $ limit and the job budget decide (limitCheck) */
  if (/(^|_)budgets?($|_)/.test(k) && !/ads?_?budget|lsa/.test(k) && !isMkt(k)) return 'budget';
  if (/lien|waiver/.test(k)) return 'legal';
  /* owner 12/16 correction: any ad change that spends money (budget up, a new paid campaign, a spend) is an admin ✅, never the
     Marketing Manager's and never automatic. He still proposes and picks; posts / plan picks (no money) stay his. */
  if ((isMkt(k) || /ads?_?|lsa|campaign/.test(k)) && (m.spend === true || m.paid === true || m.budgetUp === true || m.newCampaign === true || Number(m.budgetDelta) > 0)) return 'ads';
  var D = deps(), r = null; try { r = D.R ? D.R.riskOf(x) : null; } catch (e) { r = null; }
  if (r && r.level === 'high') {
    var w = r.why;
    if (/payroll|pay/.test(w)) return 'payroll'; if (/money/.test(w)) return 'money_out';
    if (/ad spend/.test(w)) return 'ads';
    if (/contract/.test(w) || /legal/.test(w)) return 'legal'; if (/price/.test(w)) return 'price'; if (/security|access/.test(w)) return 'security';
    return 'admin_only';
  }
  return '';
}
var KEEP_L = { own_lead: 'a PM’s own-lead claim (admin)', budget: 'budgets (admin)', payroll: 'payroll / pay (admin)', money_out: 'money out (admin)', security: 'staff access / security (admin)',
  legal: 'legal papers (admin)', price: 'price changes (admin)', ads: 'ad spend (admin)', admin_only: 'an owner decision (admin)', golive: 'until January 4 the admins / office approve welcomes and portal invites' };

/* ── money limits ── */
function isCo(k){ var D = deps(); try { if (D.OR) return D.OR.isCoKind(k); } catch (e) {} return /(^|_)(change_?order|co)(_|$)/.test(low(k)); }
function isPo(k){ return /^(supplier_po|po_|purchase_order|supplier_order)/.test(low(k)); }
function amountOf(x){ var m = (x && x.meta) || {}; return num(m.amount != null ? m.amount : m.total != null ? m.total : m.amt != null ? m.amt : x && x.amount); }
function budgetOf(job, x){ var m = (x && x.meta) || {}; return num(m.budget || (job && (job.budget || job.costBudget || job.jobBudget))); }
function overBudget(x, job){
  var m = (x && x.meta) || {}; if (m.overBudget === true) return true;
  var b = budgetOf(job, x); if (!(b > 0)) return false;
  return num(m.committed != null ? m.committed : job && job.committed) + amountOf(x) > b;
}
/* '' | 'over_limit' | 'over_budget' | 'field_over' (a super-level card over the field limit → PM-level) */
function limitCheck(x, job, cfg){
  var c = cfgOf(cfg), k = low(x && x.kind), a = amountOf(x);
  if (isCo(k) || isPo(k)) { if (overBudget(x, job)) return 'over_budget'; if (a > (isCo(k) ? c.limits.co : c.limits.po)) return 'over_limit'; return ''; }
  if (levelOf(x, c) === 'super' && a > c.limits.field) return 'field_over';
  if (levelOf(x, c) === 'super' && /material|delivery|order/.test(k) && overBudget(x, job)) return 'over_budget';
  return '';
}
var LIMIT_L = { over_limit: 'over the PM limit → an admin approves', over_budget: 'over the job budget → an admin approves', field_over: 'over the field limit → APM / PM' };

/* ── who it goes to ── */
/* patch INVRULE (owner 12/24: APMs see no money): an invoice card is the job's PM's, never an APM's or a super's — not in the chain, the count or the
   notice; no PM on the job → the office. A card made before this rule reads the same way (moneyFix, the 15-minute sweep). */
var INV_KIND = /^(invoice|final_invoice|final_reminder|payment_reminder|invoice_statement|maint_invoice|pay_app|draw_draft)$/;
function noField(x){ return INV_KIND.test(low(x && x.kind)); }
function moneyFix(x, nowIso){
  if (!x || x.status !== 'waiting' || x.step !== 'pm' || !noField(x)) return false;
  var ch = arr(x.chain), ok = ch.filter(function(p){ return !/^(apm|super)$/.test(p.role); });
  if (ok.length === ch.length && !(x.holder && /^(apm|super)$/.test(x.holder.role))) return false;
  if (ok.length) { x.chain = ok; x.holder = Object.assign({}, ok[0]); x.holderSince = nowIso; x.chainSay = chainSay(ok); }
  else if (s(x.pmEmail) || s(x.pm)) { x.chain = [{ role: 'pm', name: s(x.pm), email: low(x.pmEmail) }]; x.holder = Object.assign({}, x.chain[0]); x.holderSince = nowIso; x.chainSay = chainSay(x.chain); }
  else { delete x.chain; delete x.holder; x.step = 'office'; x.steps = ['office']; x.officeSince = nowIso; x.chainSay = 'For: Office → admins (no PM on the job)'; }
  delete x.watch; x.log = arr(x.log).concat([{ at: nowIso, by: 'GrayCo', what: 'An invoice is the PM’s or the office’s (not the APM’s)' }]).slice(-30);
  return true;
}
function levelOf(x, cfg){ var c = cfgOf(cfg), k = low(x && x.kind), m = (x && x.meta) || {}; if (c.route[k]) return c.route[k]; var d = def(k); if (d) return d.level; if (m.kickoff) return 'pm'; return 'pm'; }
function namesOf(v){ if (v == null) return []; if (Array.isArray(v)) return v.reduce(function(a, x){ return a.concat(namesOf(x)); }, []); if (typeof v === 'object') return namesOf(v.email || v.name); return s(v).split(/\s*[,;]\s*/).filter(Boolean); }
function findUser(users, key){ var k = low(key), n = norm(key); if (!k) return null; return arr(users).find(function(u){ return low(u.email) === k || (n && norm(u.name) === n) || s(u.id) === s(key); }) || null; }
function activeU(u){ return !!u && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true; }
function person(users, key, role){
  var name = s(key && typeof key === 'object' ? (key.name || key.email) : key); if (!name) return null;
  var u = findUser(users, key && typeof key === 'object' ? (key.email || key.name) : key);
  if (u && !activeU(u)) return null;
  return { role: role, name: s(u ? u.name : (key && key.name) || name), email: low(u ? u.email : (key && key.email) || (/@/.test(name) ? name : '')) };
}
/* the chain for a level on a job (lead: its pm / estimator) → [{ role, name, email }] first = who it waits on */
function chainFor(level, x, ctx){
  ctx = ctx || {}; var job = ctx.job || {}, lead = ctx.lead || {}, users = ctx.users || [], m = (x && x.meta) || {};
  var pmKey = (x && x.pm && typeof x.pm === 'object') ? x.pm : (x && (x.pmEmail || x.pm)) || job.pm || job.projectManager || lead.pm;
  var pm = person(users, pmKey, 'pm');
  var apm = person(users, namesOf(job.apm || job.apms || job.assistantPm)[0], 'apm');
  var sup = person(users, namesOf(job.superintendent || job.superName || job.super)[0], 'super');
  var est = person(users, s(job.estimatorEmail || job.estimator || lead.estimatorEmail || lead.estimator), 'estimator');
  var setter = person(users, m.setBy && typeof m.setBy === 'object' ? m.setBy : s(m.setBy || m.setByEmail), 'setter');
  if (level === 'marketing') return arr(users).filter(function(u){ return activeU(u) && /marketing/i.test(s(u.role)); }).slice(0, 3).map(function(u){ return { role: 'marketing', name: s(u.name), email: low(u.email) }; });
  if (noField(x)) sup = apm = null;
  var l = level === 'super' ? [sup, apm, pm] : level === 'pm' ? [apm, pm] : level === 'estimator' ? [est, pm] : level === 'setter' ? [setter, pm] : [];
  var seen = {}, out = [];
  l.forEach(function(p){ if (!p) return; var key = p.email || norm(p.name); if (!key || seen[key]) return; seen[key] = 1; out.push(p); });
  return out;
}
function chainSay(chain){ return chain.length ? 'For: ' + chain.map(function(p){ return ROLE_L[p.role] || p.role; }).join(' → ') : ''; }
function inChain(x, who){
  if (!x || !who) return false; var e = low(who.email), n = norm(who.name);
  return arr(x.chain).some(function(p){ if (noField(x) && /^(apm|super)$/.test(p.role)) return false; return (e && low(p.email) === e) || (n && norm(p.name) === n); });
}
function holderIs(x, who){ var h = x && x.holder; if (!h || !who || (noField(x) && /^(apm|super)$/.test(h.role))) return false; var e = low(who.email), n = norm(who.name); return !!((e && low(h.email) === e) || (n && h.name && norm(h.name) === n)); }

/* ── the mode of an automatic kind ── */
function testingLocked(kind, nowMs, janEndMs){ var d = def(kind); return !!d && d.aud === 'customer' && isFinite(janEndMs) && nowMs < janEndMs; }
var ALONE = { invoice: 1, maint_invoice: 1, draw_draft: 1 };   /* patch INVRULE: from the one date on, one the CRM made goes by itself unless somebody chose "Ask each time" */
function SEND(){ var m = null; try { if (typeof require === 'function') m = require('../../../acctans-core.js'); } catch (e) {} if (!m && root) m = root.GCAcctAns; return m && m.send; }
function chosen(kind, cfg, pmEmail){ var c = cfgOf(cfg), p = pmEmail ? c.pm[low(pmEmail)] : null, m = (p && p.mode[low(kind)]) || c.mode[low(kind)]; return m ? m.mode : ''; }
/* the CRM made it (meta.goesAlone), the date has come, and neither the job's PM nor an admin chose "Ask each time" for invoices */
function alone(o, cfg, nowMs, pmEmail){ return !!(ALONE[low(o && o.kind)] && o.meta && o.meta.goesAlone === true && SEND() && SEND().on(nowMs) && chosen('invoice', cfg, pmEmail) !== 'ask' && chosen(o.kind, cfg, pmEmail) !== 'ask' && !keepReason(o)); }
function modeOf(kind, cfg, nowMs, janEndMs, pmEmail){
  var d = def(kind); if (!d || !d.auto) return 'ask';
  if (keepReason({ kind: kind })) return 'ask';
  if (testingLocked(kind, nowMs, janEndMs)) return 'ask';
  var c = cfgOf(cfg), p = pmEmail ? c.pm[low(pmEmail)] : null, pm = p && p.mode[low(kind)];
  if (pm) return pm.mode === 'auto' ? 'auto' : 'ask';   /* the job's PM decides for his own jobs */
  var m = c.mode[low(kind)]; if (m) return m.mode === 'auto' ? 'auto' : 'ask';
  return ALONE[low(kind)] && SEND() && SEND().on(nowMs) ? 'auto' : 'ask';
}

/* owner 12/17: "things a PM puts into the system don't need approval by the same person that entered the info". Who entered a card:
   the click (clickBy), or the person the caller recorded as entering it (enteredBy, meta.enteredBy / enteredByEmail / createdByEmail).
   Never meta.by: a page automation flushed from someone's browser carries his e-mail there without his having entered anything. An
   automatic card (a rule, a schedule) is entered by no one. → { email, name, admin } | null */
function creatorOf(o, ctx){
  if (!o) return null;
  var m = obj(o.meta), cb = obj(o.clickBy);
  var em = low(cb.email) || low(obj(o.enteredBy).email || (typeof o.enteredBy === 'string' ? o.enteredBy : '')) || low(obj(m.enteredBy).email || (typeof m.enteredBy === 'string' ? m.enteredBy : ''))
    || low(m.enteredByEmail) || low(m.createdByEmail);
  if (!/^[^@\s]+@[^@\s]+$/.test(em)) return null;
  var u = findUser((ctx && ctx.users) || [], em);
  return { email: em, name: s(cb.name) || s(u && u.name) || em, admin: !!(u && activeU(u) && /^(admin|owner)\b/i.test(s(u.role))) };
}
/* ── the plan for one new card ── o: the queueApproval input (+ clickBy); ctx: { job, lead, users, cfg, nowMs, janEndMs } */
function officeBasicK(o){ try { var S = typeof module === 'object' && module.exports ? require('./apprslim.js') : window._gcApprSlimCore; return !!(S && S.officeBasic(o)); } catch (e) { return false; } }
function plan(o, ctx){
  ctx = ctx || {}; var cfg = cfgOf(ctx.cfg), job = ctx.job || null, k = low(o && o.kind);
  var out = { kind: k, keep: keepReason(o), limit: '', direct: '', level: '', steps: null, chain: [], holder: null, say: '', why: '' };
  var cr = creatorOf(o, ctx); if (cr) out.creator = cr.email;
  /* owner 12/17: "if I manually send any document it doesn't have to be approved" — tapping Send IS the approval, legal papers too
     (lien notice, waivers, contracts). Still a card after a click: own-lead claims, budgets, pay, money out, access, price, ad money, go-live. */
  if (out.keep === 'legal' && o && o.clickBy && (s(o.clickBy.email) || s(o.clickBy.name))) out.keep = '';
  if (out.keep) {
    out.why = KEEP_L[out.keep] || out.keep;
    if (cr) { var pk = chainFor('pm', o, ctx).filter(function(x){ return x.role === 'pm'; })[0]; if (pk && pk.email === cr.email) out.skipPm = true; }   /* owner 12/17: the PM entered it → not at his step */
    return out;
  }
  out.limit = limitCheck(o, job, cfg);
  if (out.limit === 'over_limit' || out.limit === 'over_budget') {
    out.level = 'admin'; out.steps = ['admin']; out.why = LIMIT_L[out.limit];
    if (cr && cr.admin) { out.direct = 'click'; out.clickBy = { name: cr.name, email: cr.email }; out.why = 'entered by an admin — no approval needed'; }   /* owner 12/17 */
    return out;
  }
  var level = levelOf(o, cfg); if (out.limit === 'field_over') level = 'pm';
  /* patch OFFICEOWN (owner 12/21 "possible duplicates, that's office" · 12/22 "have office approve" the day-31 payment message): never parked on the
     job's PM, where the office was refused and nobody who could act was told */
  if (o && ((o.meta && o.meta.officeOwn === true) || officeBasicK(o))) level = 'office';
  /* an estimate / proposal / contract: the estimator while bidding, the PM once the job is sold */
  if (level === 'estimator' && job && /^(proposal_send|estimate_send|contract|sign_contract)$/.test(k) && /active|progress|scheduled|signed|sold|production|complete/i.test(s(job.status)) && !/bid|lead|estimat|pipeline/i.test(s(job.status))) level = 'pm';
  out.level = level;
  var pmP = chainFor('pm', o, ctx).filter(function(x){ return x.role === 'pm'; })[0] || null, pmEm = pmP ? pmP.email : '';
  out.pmEmail = pmEm;
  if (o && o.clickBy && (s(o.clickBy.email) || s(o.clickBy.name))) { out.direct = 'click'; out.why = 'their own click — no approval needed'; }
  else if (alone(o, cfg, ctx.nowMs || Date.now(), pmEm) || ((!ALONE[k] || chosen(k, cfg, pmEm) === 'auto') && modeOf(k, cfg, ctx.nowMs || Date.now(), ctx.janEndMs, level === 'marketing' || level === 'office' || level === 'admin' ? '' : pmEm) === 'auto')) { out.direct = 'auto'; out.why = 'Automatic (trusted)'; }
  var pmSet = pmEm ? cfg.pm[pmEm] : null;
  out.officeMay = !!(pmSet && pmSet.office); out.adminMay = !!(pmSet && pmSet.admin);
  if (level === 'admin') { out.steps = ['admin']; return out; }
  if (level === 'marketing') { out.chain = chainFor('marketing', o, ctx); out.steps = ['admin']; out.mmOk = out.chain.length > 0; out.holder = out.chain[0] || null; out.say = out.chain.length ? 'For: Marketing Manager → admins (after 3 days)' : 'For: Admins'; return out; }
  /* a marketing-stage card the caller marked (officeOk / mmOk: the office or the Marketing Manager may approve it at the admin step) */
  var stageOk = o && (o.officeOk === true || o.mmOk === true);
  if (level === 'office') { if (stageOk) { out.steps = ['admin']; if (o.mmOk === true) out.mmOk = true; out.say = 'For: Office → admins'; return out; } out.steps = ['office']; out.say = 'For: Office → admins'; return out; }
  out.chain = chainFor(level, o, ctx);
  /* owner 12/17: the person who entered it is never its approver — he and anyone below him in the chain drop out; if no one is left,
     it is his own click (no card) */
  if (cr && !out.direct) {
    var ci = -1; out.chain.forEach(function(p, i){ if (p.email && p.email === cr.email) ci = i; });
    if (ci >= 0) {
      out.chain = out.chain.slice(ci + 1);
      if (!out.chain.length) { out.direct = 'click'; out.clickBy = { name: cr.name, email: cr.email }; out.why = 'entered by ' + cr.name + ' — no approval by the same person'; out.steps = ['pm']; out.say = ''; return out; }
    }
  }
  if (!out.chain.length) { if (stageOk) { out.steps = ['admin']; if (o.mmOk === true) out.mmOk = true; out.say = 'For: Office / Marketing Manager → admins'; return out; } out.steps = ['office']; out.say = 'For: Office → admins (no one on the job)'; return out; }
  out.steps = ['pm']; out.holder = out.chain[0]; out.say = chainSay(out.chain);
  return out;
}
/* put a plan on a queue item (portal.js queueApproval) */
function apply(item, p, nowIso){
  if (!item || !p) return item;
  item.trust = { level: p.level, keep: p.keep, limit: p.limit, direct: p.direct, why: p.why };
  if (p.creator) item.enteredBy = p.creator;   /* owner 12/17: never this person's approval */
  if (p.keep === 'ads') { delete item.mmOk; item.steps = ['admin']; item.step = 'admin'; if (!item.adminSince) item.adminSince = nowIso; }   /* ad money: admins only */
  if (p.keep && p.skipPm && Array.isArray(item.steps) && item.steps.indexOf('pm') >= 0) { var rest = item.steps.filter(function(x){ return x !== 'pm'; }); item.steps = rest.length ? rest : ['admin']; item.step = item.steps[0]; if (item.step === 'admin' && !item.adminSince) item.adminSince = nowIso; }
  if (p.keep || !p.steps) return item;
  item.steps = p.steps.slice(); item.step = item.steps[0];
  if (p.officeMay) item.officeMay = true; else delete item.officeMay;
  if (p.adminMay) item.adminMay = true; else delete item.adminMay;
  if (p.mmOk) item.mmOk = true;
  if (item.step === 'admin') item.adminSince = nowIso; else delete item.adminSince;
  if (item.step === 'office') item.officeSince = nowIso;
  if (p.chain.length) { item.chain = p.chain.map(function(x){ return { role: x.role, name: x.name, email: x.email }; }); item.holder = Object.assign({}, item.chain[0]); item.holderSince = nowIso; }
  item.chainSay = p.say;
  return item;
}

/* ── escalation (every 15 min) ── */
function partsC(ms){ var o = {}; try { new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); } catch (e) {} return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, wd: o.weekday }; }
function atCentral(y, mo, d, h, mi){ var guess = Date.UTC(y, mo - 1, d, h, mi || 0); for (var i = 0; i < 3; i++) { var p = partsC(guess), have = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); guess += Date.UTC(y, mo - 1, d, h, mi || 0) - have; } return guess; }
function endOfDay(ms){ var p = partsC(ms), e = atCentral(p.y, p.mo, p.d, 18, 0); return e > ms ? e : e + 864e5; }
function businessDayAfter(ms){ var t = ms + 864e5; for (var i = 0; i < 4; i++) { var w = partsC(t).wd; if (w === 'Sat' || w === 'Sun') t += 864e5; else break; } return t; }
function dueOf(x){
  if (!x || x.status !== 'waiting') return 0;
  if (x.step === 'office') { var o = Date.parse(s(x.officeSince || x.createdAt)); return isFinite(o) ? o + 24 * 3600e3 : 0; }
  if (x.holder && x.holder.role === 'marketing' && x.step === 'admin' && !x.mmEsc) { var ms = Date.parse(s(x.holderSince || x.createdAt)); return isFinite(ms) ? ms + 3 * 864e5 : 0; }
  if (x.step !== 'pm' || !x.holder || x.watch) return 0;
  var since = Date.parse(s(x.holderSince || x.createdAt)); if (!isFinite(since)) return 0;
  return x.holder.role === 'super' ? endOfDay(since) : businessDayAfter(since);
}
/* one item due now → the change (mutates): { what, from, to } | null */
function escalate(x, nowMs){
  var d = dueOf(x); if (!d || nowMs < d) return null;
  var at = new Date(nowMs).toISOString();
  if (x.step === 'office') { x.step = 'admin'; x.steps = ['admin']; x.adminSince = at; x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: '⏫ The office did not handle it in 24 h — now for the admins' }]).slice(-30); return { what: 'office_admin', from: 'office', to: 'admin' }; }
  if (x.holder && x.holder.role === 'marketing') { x.mmEsc = { at: at }; x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: 'Waiting 3 days on the Marketing Manager — the admins can do it now too, or send it back to him' }]).slice(-30); return { what: 'marketing_admin', from: 'marketing', to: 'admin' }; }
  var ch = arr(x.chain), i = ch.findIndex(function(p){ return (p.email && low(p.email) === low(x.holder.email)) || norm(p.name) === norm(x.holder.name); });
  var from = x.holder.role;
  if (i >= 0 && i < ch.length - 1) {
    x.holder = Object.assign({}, ch[i + 1]); x.holderSince = at;
    x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: '⏫ Not handled ' + (from === 'super' ? 'by the end of the day' : 'in 1 business day') + ' by the ' + (ROLE_L[from] || from) + ' — now for the ' + (ROLE_L[x.holder.role] || x.holder.role) + ' (' + x.holder.name + ')' }]).slice(-30);
    return { what: 'next', from: from, to: x.holder.role };
  }
  x.watch = { at: at, why: 'Not handled by the PM in 1 business day' };
  x.log = arr(x.log).concat([{ at: at, by: 'GrayCo', what: '👀 Not handled by the PM in 1 business day — on the office / admin watch list (no text)' }]).slice(-30);
  return { what: 'watch', from: from, to: 'watch' };
}
function sweep(list, nowMs){ var out = [], iso = new Date(nowMs).toISOString(); arr(list).forEach(function(x){ if (moneyFix(x, iso)) { out.push({ id: s(x.id), kind: s(x.kind), what: 'money', from: 'apm', to: x.step === 'office' ? 'office' : 'pm' }); return; } var c = escalate(x, nowMs); if (c) out.push(Object.assign({ id: s(x.id), kind: s(x.kind) }, c)); }); return out; }

/* ── trust stats ── */
function decidedAt(x){ var ap = arr(x.approvals), last = ap[ap.length - 1]; return Date.parse(s(x.rejectedAt || (last && last.at) || x.sentAt || x.updatedAt)); }
/* 'approved' | 'edited' | 'declined' | null (automatic, a click, still open) */
function outcome(x){
  if (!x || x.byClick || x.trustAuto || x.autoApproved) return null;
  var ap = arr(x.approvals);
  if (ap.some(function(a){ return a.auto === true || low(a.role) === 'auto'; })) return null;
  if (x.status === 'rejected' || (arr(x.denials).length && x.status !== 'sent')) return 'declined';
  if (!/^(sent|recorded|scheduled)$/.test(s(x.status)) || !ap.length) return null;
  if (s(x.editedBy) || x.edited === true || ap.some(function(a){ return a.edited === true; }) || arr(x.edits).length) return 'edited';
  return 'approved';
}
function stats(list, nowMs, days){
  days = days || 30; var from = nowMs - days * 864e5, by = {};
  arr(list).forEach(function(x){
    var k = low(x.kind), o = outcome(x); if (!o) return; var t = decidedAt(x); if (!isFinite(t) || t < from || t > nowMs + 60e3) return;
    var b = by[k] || (by[k] = { kind: k, approved: 0, edited: 0, declined: 0, first: t, last: t });
    b[o]++; if (t < b.first) b.first = t; if (t > b.last) b.last = t;
  });
  Object.keys(by).forEach(function(k){ var b = by[k]; b.total = b.approved + b.edited + b.declined; b.yes = b.approved + b.edited; b.pct = b.yes ? Math.round(b.approved / b.yes * 100) : 0; b.spanDays = Math.floor((b.last - b.first) / 864e5); });
  return by;
}
/* 💡 suggest Automatic: ≥ 20 approvals, ≥ 95 % without changes, over ≥ 14 days (never flips by itself) */
function suggest(st){ if (!st || !st.total) return false; return st.approved >= 20 && st.approved / st.total >= 0.95 && st.spanDays >= 14; }
function statLine(st, days){ if (!st || !st.total) return 'No decisions in the last ' + (days || 30) + ' days'; return 'Approved ' + st.approved + ' of ' + st.total + ' without changes (' + Math.round(st.approved / st.total * 100) + '%) in the last ' + (days || 30) + ' days' + (st.edited ? ' · ' + st.edited + ' edited' : '') + (st.declined ? ' · ' + st.declined + ' declined' : ''); }
/* the Trust rows: every automatic kind with its stats, mode, lock and suggestion */
function rows(list, cfg, nowMs, janEndMs, pmEmail){
  var c = cfgOf(cfg), st = stats(pmEmail ? arr(list).filter(function(x){ return low(x.pmEmail) === low(pmEmail) || arr(x.chain).some(function(p){ return low(p.email) === low(pmEmail); }); }) : list, nowMs, 30), mine = pmEmail ? c.pm[low(pmEmail)] : null;
  return Object.keys(CATALOG).filter(function(k){ return CATALOG[k][3]; }).map(function(k){
    var d = def(k), m = (mine && mine.mode[k]) || c.mode[k] || null, lock = testingLocked(k, nowMs, janEndMs), mode = modeOf(k, c, nowMs, janEndMs, pmEmail), x = st[k] || null;
    return { kind: k, label: d.label, aud: d.aud, level: c.route[k] || d.level, levelDefault: d.level, mode: mode, set: m, mine: !!(mine && mine.mode[k]), locked: lock, kept: !!keepReason({ kind: k }), stats: x, line: statLine(x, 30), suggest: mode === 'ask' && !lock && suggest(x) };
  });
}

return { KEY: KEY, LIMITS: LIMITS, LEVELS: LEVELS, LEVEL_L: LEVEL_L, ROLE_L: ROLE_L, CATALOG: CATALOG, KEEP_L: KEEP_L, LIMIT_L: LIMIT_L, def: def, audOf: audOf, cfgOf: cfgOf, cleanSet: cleanSet,
  keepReason: keepReason, creatorOf: creatorOf, isCo: isCo, isPo: isPo, amountOf: amountOf, overBudget: overBudget, limitCheck: limitCheck, levelOf: levelOf, chainFor: chainFor, chainSay: chainSay, inChain: inChain, holderIs: holderIs, noField: noField, moneyFix: moneyFix,
  testingLocked: testingLocked, modeOf: modeOf, plan: plan, apply: apply, endOfDay: endOfDay, businessDayAfter: businessDayAfter, dueOf: dueOf, escalate: escalate, sweep: sweep,
  isMkt: isMkt, outcome: outcome, stats: stats, suggest: suggest, statLine: statLine, rows: rows, atCentral: atCentral };
});
