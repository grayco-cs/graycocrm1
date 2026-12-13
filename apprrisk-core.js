/* netlify/functions/_lib/apprrisk.js — patch APPRINBOX: the ONE risk map for every approval (owner 12/13: "Everything automated;
   people only review and approve").

   Pure, no I/O. The SAME file runs on the server (require) and in the CRM page (tools/patch_APPRINBOX.py copies it to
   /apprrisk-core.js, loaded by index.html; tools/tests/test_APPRINBOX.mjs checks the two are identical).

   riskOf(item) → { level: 'low' | 'medium' | 'high', why }
     HIGH   money out (sub invoices, expenses, checks, payments, refunds, payouts), payroll, prices and price changes, contracts
            and proposals / estimates with prices, change-order pricing / contract overrides / cost reviews, legal, staff access /
            security / sign-ups, ad spend (Google LSA / Meta budgets — the marketing owner-only kinds), and every owner-only kind
            (office-kinds.js isAdminOnly). Always opened one at a time; never batch-approved; never auto-approved.
     LOW    reminders, confirmations and nudges, waiver / paperwork requests, "link this photo project", internal bookings marked
            certain (meta.certain), the lead "a PM will call" text and the new-customer welcome (owner 12/13). The only kinds
            "Approve all low-risk" takes.
     MEDIUM everything else (first-time customer messages, POs, COs to send, invoices, pay apps, lead holds, money-intake rows …).
     A card may ask for a HIGHER level (meta.risk / card.risk) — never a lower one.
   audience(item) → 'customer' (customer, GC, adjuster, public / marketing) | 'outside' (subs, suppliers) | 'internal'
   autoBlock(item, cfg) → why the Feb 1 "auto-approve after 24 h" rule must NOT take it ('' = it may):
     OWNER DECISION 12/13: keep the rule for internal items, NEVER for anything that goes to a customer — except the explicit
     per-kind allowlist AUTO_OK_CUSTOMER (owner 12/13: lead_good_text only). Subs / suppliers ('outside') also wait unless an
     admin turns cfg.exclude.outside off. High risk never goes by itself. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }

/* the explicit allowlist: customer-facing kinds the owner said MAY go after 24 h with no answer (12/13) */
var AUTO_OK_CUSTOMER = ['lead_good_text'];
/* customer kinds that are pre-selected in "Approve all low-risk" (owner 12/13: the welcome "done to everyone", one tap) */
var PRESELECT = ['customer_welcome'];

var HIGH = [
  [/payroll|pay_?run|pay_?stub|paycheck|pay_?week|pay_?change|pay_?rate|raise|wage|offer_letter/, 'payroll / pay'],
  [/(^|_)ads?($|_)|ad_?spend|addraft|mkt_ad|lsa|budget|boost|spend|mkt_payout|mkt_experiment/, 'ad spend'],
  [/refund|payout|^payment$|payment_(out|send|match)|^pay$|^pay_(out|ment)|charge|refcredit|refgift|credit|^draw|bank|cash|owner_?draw/, 'money out'],
  [/sub_?inv|supplier_?bill|vendor_?bill|bill_?pay|^expense|check_?sign|sign_?check|^checks?($|_(sign|write|run|print))|money_out|^bill$/, 'money out'],
  [/price|pricechg|cost_?review|override|contract_override/, 'prices'],
  [/^contract$|sign_contract|proposal|^estimate_send|gcp_co_contract|^contract_/, 'contract / prices'],
  [/legal|attorney|lawyer|lawsuit|subpoena|demand_letter|dispute|lien_notice|notice_of_lien|lien_file/, 'legal'],
  [/security|access|password|login|(^|_)sign_?in($|_)|permission|staff|(^|_)roles?($|_)|portal_signup|token|2fa|mfa|delete|merge/, 'access / security']
];
var LOW = /remind|_nudge|nudge_|appt_confirm|confirm$|^confirm|lien_waiver|sub_lien_request|sub_doc_request|^cc_review|cc_link|customer_welcome|lead_good_text|^welcome_/;

function adminOnly(x){
  try {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return !!require('./office-kinds.js').isAdminOnly(x);
  } catch (e) {}
  try { if (root && root._gcApAdminOnlyKind) return !!root._gcApAdminOnlyKind(x); } catch (e) {}
  return false;
}
var RANK = { low: 0, medium: 1, high: 2 };
function riskOf(x){
  x = x && typeof x === 'object' ? x : { kind: x };
  var k = low(x.kind), m = x.meta || {}, t = s(x.title);
  var ask = low(x.risk || m.risk);
  var hi = function(why){ return { level: 'high', why: why }; };
  if (m.payroll === true || m.adminOnly === true || x.adminOnly === true) return hi('owner-only');
  if (m.priceChange === true || /^💲/.test(t)) return hi('prices');
  if (m.paidAds === true || m.adSpend === true || m.spends === true) return hi('ad spend');
  if (m.payment === true || m.refund === true || m.moneyOut === true) return hi('money out');
  if (m.legal === true || m.security === true) return hi(m.legal === true ? 'legal' : 'access / security');
  for (var i = 0; i < HIGH.length; i++) if (HIGH[i][0].test(k)) return hi(HIGH[i][1]);
  if (adminOnly(x)) return hi('owner-only');
  var r;
  if (LOW.test(k) || (m.certain === true && audience(x) === 'internal')) r = { level: 'low', why: 'routine' };
  else r = { level: 'medium', why: audience(x) === 'customer' ? 'goes to a customer' : 'needs a look' };
  if (RANK[ask] > RANK[r.level]) r = { level: ask, why: 'marked ' + ask };
  return r;
}
function batchable(x){ return riskOf(x).level === 'low'; }

/* who it goes to */
var CUSTOMER = /^(portal_|gcp_|invoice|final_|payment_reminder|maint_|pay_app|proposal|sign_|contract|estimate|selection|walkthrough|document|thank_?you|review|lead_first_contact|lead_good_text|lead_qualify|customer_|welcome|next_steps|appt_|closeout|checkup|progress|anniversary|warranty|cneeds|winback|mail_followup|brain_email|maintenance|applicant_reply|preq_|weekly_update|mkt|newsletter|social|soc_|news|jan_|autoemail|bid_result|co_send|change_order)|adjust|claim|carrier|insur|(^|_)gc(_|$)|website|public/;
var OUTSIDE = /^(sub_|lien_waiver|bp_notice|w9_reply|supplier|po_|vendor|bid_invite|sub$)/;
var NOT_CUSTOMER = /^(sub_contact|portal_signup)$/;   /* a choice inside the CRM / letting someone in — not a message out */
function staffAddr(a){ return /@(in\.)?grayco-cs\.com$/i.test(s(a)); }
function audience(x){
  x = x && typeof x === 'object' ? x : { kind: x };
  var k = low(x.kind), m = x.meta || {};
  if (m.audience) return low(m.audience) === 'customer' || low(m.audience) === 'outside' ? low(m.audience) : 'internal';
  if (NOT_CUSTOMER.test(k)) return 'internal';
  if (OUTSIDE.test(k)) return 'outside';
  if (CUSTOMER.test(k)) return 'customer';
  if (s(x.channel) === 'portal') return 'customer';
  var to = [].concat(x.to || []).join(',').split(/[,;]\s*/).map(s).filter(Boolean);
  if ((s(x.channel) === 'sms' || s(x.channel) === 'email') && to.length && to.some(function(a){ return !staffAddr(a); })) return 'customer';   /* an unknown outside address counts as a customer (fail closed) */
  return 'internal';
}
function autoOkCustomer(x){ return AUTO_OK_CUSTOMER.indexOf(low(x && typeof x === 'object' ? x.kind : x)) >= 0; }
function preselect(x){ var k = low(x && typeof x === 'object' ? x.kind : x); return PRESELECT.indexOf(k) >= 0 || !!(x && x.meta && x.meta.preselect === true); }
function autoBlock(x, cfg){
  var ex = (cfg && cfg.exclude) || {};
  if (riskOf(x).level === 'high') return 'high';
  var a = audience(x);
  if (a === 'customer' && !autoOkCustomer(x)) return 'customer';
  if (a === 'outside' && ex.outside !== false) return 'outside';
  return '';
}
var LABEL = { low: 'Low', medium: 'Medium', high: 'High' };
var API = { AUTO_OK_CUSTOMER: AUTO_OK_CUSTOMER, PRESELECT: PRESELECT, LABEL: LABEL, riskOf: riskOf, batchable: batchable, audience: audience, autoBlock: autoBlock, autoOkCustomer: autoOkCustomer, preselect: preselect };
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
else if (root) root._gcApprRisk = API;
})(typeof window !== 'undefined' ? window : this);
