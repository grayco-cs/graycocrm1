/* APKIND-CORE — who can have accounts payable (owner 12/28: "there is no accounts payable for residential that is only commercial or multi family").
   The ONE rule for the staff pages: the job's property, its type, and the customer's kind.
     jobKind(job)              'com' | 'res' | '' (not known)
     custKind(customer, jobs)  'com' | 'res' | ''   one commercial / multi-family job, a company or a property manager = 'com'
     show(job, customer, jobs) false only when it is known to be residential; not known = shown
   It only says what a page shows. Who receives an invoice is netlify/functions/_lib/apmail.js and the page's own billTo(): not changed by this.
   This file is in index.html word for word (tools/patch_JOBFOLD.py). Tests: tools/tests/test_JOBFOLD_fn.mjs */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function has(v){ return Array.isArray(v) ? v.length > 0 : !!s(v); }
var COM = /commercial|industrial|government|municipal|tenant|\bti\b|multi-?\s?family|apartment|retail|warehouse|church|school|office|hoa\b|hotel|restaurant|hospital|institution|non-?profit/i;
var HOME = /resid|whole-?\s?home|\bhome|\bhouse|kitchen|bath/i;   /* fire, water, a claim, a roof with no property picked: could be a store — the customer's kind says it, else not known */
var CO = /\b(inc|llc|l\.l\.c|corp|corporation|company|companies|group|ltd|lp|llp|pllc|plc|partners|holdings|enterprises|services|solutions|construction|contractors?|contracting|builders?|properties|property|management|realty|development|developers?|investments?|associates|foundation|association|authority|district|county|city of|town of|state of|schools?|academy|university|college|church|ministries|center|centre|hospital|clinic|hotel|apartments?|condominiums?|flats|hoa|head start|agency|department|dept|council|institute|international|industries|systems|partnership|restaurant|cafe)\b/i;
var CKIND = /^(gc|general|commercial|business|company|pm\b|property|government|school|church|multi)/i;
function company(n){ return CO.test(s(n)); }
function jobKind(p){
  if (!p || typeof p !== 'object') return '';
  if (p.isCommercial === true || p.gcJob === true || p.acctJob === true || has(p.gc) || has(p.gcId) || has(p.payApps)) return 'com';
  var prop = low(p.sector), t = [p.type, p.projectType, p.jobType, p.customerType].map(s).join(' ');
  if (prop && !/^resid/.test(prop)) return 'com';
  if (COM.test(t)) return 'com';
  if (prop) return 'res';
  return HOME.test(t) ? 'res' : '';
}
function jobsOf(c, jobs){
  var id = s(c && c.id), n = [low(c && c.name), low(c && c.company)].filter(Boolean);
  return (Array.isArray(jobs) ? jobs : []).filter(function(p){ return p && typeof p === 'object' && p.deleted !== true && ((id && s(p.customerId) === id) || n.indexOf(low(p.client || p.customer || p.clientName)) >= 0); });
}
function custKind(c, jobs){
  if (!c || typeof c !== 'object') return '';
  if (CKIND.test(s(c.type || c.kind)) || company(c.name) || s(c.company) && low(c.company) !== low(c.name)) return 'com';
  var k = jobsOf(c, jobs).map(jobKind);
  if (k.indexOf('com') >= 0) return 'com';
  if (/^(home|resid)/i.test(s(c.type || c.kind))) return 'res';
  return k.length && k.every(function(x){ return x === 'res'; }) ? 'res' : '';
}
function show(p, c, jobs){
  var j = jobKind(p), k = custKind(c, jobs);
  if (j === 'com' || k === 'com' || company(p && (p.client || p.customer || p.clientName))) return true;
  return !(j === 'res' || k === 'res');
}
var API = { jobKind: jobKind, custKind: custKind, show: show, company: company, V: 1 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcApKind = API;
})(typeof window !== 'undefined' ? window : this);
/* APKIND-CORE-END */
