/* liennotice-core.js — patch LIENNOTICE (owner 12/17): "Ranking of dates — anyone over 30 days [past due] does draft a lien notice for the
   PM to possibly use, because that's law. If MS or Arkansas have different lien notices, we have to follow the law. We want it to be
   approved though and not automatic … If not, we have to do the notice at the least in the portal and texted."

   ONE file for the CRM page (index.html loads /liennotice-core.js → window.GCLienCore) and the server (netlify/functions/_lib/liennotice.js).
   Pure: no network, no storage, no clock except the `today` it is given.

   1. PAST-DUE RANKING (rank): every unpaid customer invoice past its due date, ranked by days past due in four buckets (0–30, 31–60,
      61–90, 90+), with the job, its PM, the state (TN / MS / AR from the job) and the amount still open. Staff only: an admin and the
      office see every row, anyone else only the jobs where they are the PM (the caller passes who). Paid invoices drop off.
   2. WHEN A DRAFT IS DUE (draftDue): more than 30 days past due — day 31, never day 30. One draft per invoice.
   3. THE STATE TEMPLATE (templateFor): the admin's own template for the job's state (⚙ Admin → 📜 Lien templates), else the built-in
      DRAFT copied WORD FOR WORD from 📚 Company Documents "Notice of Intent to Lien — Tennessee / Mississippi / Arkansas"
      (tools/legal3_docs.py; only the merge fields became {{fields}}), else — a state with no template, or one an admin cleared — the
      placeholder "ATTORNEY REVIEW REQUIRED — template text needed for <State>" with the fill-in fields only. Nothing here writes legal
      wording, deadlines or statute citations of its own.
   4. FILL (fieldsFor / fill): {{fields}} from the job and the company settings; a field the record does not have stays a [[… needed]]
      blank, and a notice with any [[ ]] blank left cannot be approved (blanks()).
   5. DEADLINE WATCH (deadline): only when an admin entered the state's deadline in the template ("N days after the last day of work"):
      the date, the days left and "bell" 7 days before; no deadline → "deadline not set — confirm with attorney".
   NOT LEGAL ADVICE. Nothing here files, records or sends anything. */
(function(root, factory){
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.GCLienCore = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
var VERSION = '2026-12-17';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ var x = money(n); return (x < 0 ? '-' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymd(v){ var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); if (!t) return ''; var d = new Date(+v > 1e11 ? +v : t); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); }
function addDays(day, n){ var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
function niceDate(d){ d = ymd(d); if (!d) return ''; var m = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; return m[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4); }
function OS(){
  try { if (typeof window !== 'undefined' && window.GCOneSrc) return window.GCOneSrc; } catch (e) {}
  try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./onesource-core.js'); } catch (e) {}
  return null;
}

var STATES = { TN: 'Tennessee', MS: 'Mississippi', AR: 'Arkansas' };
var BUCKETS = [{ k: 'b0', l: '0–30 days', lo: 0, hi: 30 }, { k: 'b31', l: '31–60 days', lo: 31, hi: 60 }, { k: 'b61', l: '61–90 days', lo: 61, hi: 90 }, { k: 'b91', l: '90+ days', lo: 91, hi: Infinity }];
var DRAFT_AFTER = 30;   /* more than 30 days past due → the draft (day 31) */
var BELL_BEFORE = 7;    /* the deadline bell: 7 days before */
var NOT_SET = 'deadline not set — confirm with attorney';

/* ── the state: the lien tracker's own setting, the job's state, then its address (the same order as lien-deadlines.js) ── */
function stateOf(p){
  p = p || {};
  var lt = p.lienTrack && typeof p.lienTrack === 'object' ? p.lienTrack : {};
  var x = s(lt.state).toUpperCase(); if (STATES[x]) return x;
  x = s(p.state || p.jobState).toUpperCase(); if (STATES[x]) return x;
  var a = s(p.address || p.jobAddress || p.siteAddress), m = /\b(TN|AR|MS)\b\.?,?\s*\d{5}/i.exec(a) || /,\s*(TN|AR|MS)\b/i.exec(a);
  if (m) return m[1].toUpperCase();
  if (/tennessee/i.test(a)) return 'TN'; if (/arkansas/i.test(a)) return 'AR'; if (/mississippi/i.test(a)) return 'MS';
  var o = /,\s*([A-Z]{2})\b\.?,?\s*\d{5}/.exec(a); return o ? o[1] : '';   /* another state: shown, and it gets the placeholder */
}
function stateName(st){ return STATES[st] || (st ? st : 'this state'); }

/* ── invoices ── */
function qbCopy(r){ return /quickbooks|^qb/i.test(s(r.source)) || !!r.qbId || !!r.qbKey; }
function countable(r){
  var O = OS(); if (!r || !O) return false;
  if (!O.inv.isCustomer(r) || O.inv.isDead(r)) return false;
  if (r.importedHistory === true || r.historyOnly === true || r.recordOnly === true || qbCopy(r)) return false;
  if (/pending|ready_for_review/.test(low(r.status))) return false;
  return true;
}
function balanceOf(r){ var O = OS(); return O ? O.inv.balance(r) : 0; }
function numberOf(r){ var O = OS(); return O ? O.inv.number(r) : s(r.id); }
function dueOf(r){ return ymd(r.dueDate || r.due); }
function daysPast(r, today){ var d = dueOf(r); return d ? daysBetween(d, today) : null; }
function bucketOf(days){ if (!(days >= 0)) return null; for (var i = 0; i < BUCKETS.length; i++) if (days >= BUCKETS[i].lo && days <= BUCKETS[i].hi) return BUCKETS[i]; return null; }
function draftDue(days){ return typeof days === 'number' && days > DRAFT_AFTER; }
function listOf(data, keys){ var seen = {}, out = []; keys.forEach(function(k){ arr(data && data[k]).forEach(function(r){ var id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1; out.push(r); }); }); return out; }
function jobOf(data, r){
  var pid = pidOf(r), P = arr(data && data.projects);
  if (pid) return P.filter(function(p){ return s(p.id) === pid && p.deleted !== true; })[0] || null;
  var nm = low(r.projectName || r.project || r.jobName); return nm ? P.filter(function(p){ return low(p.name) === nm && p.deleted !== true; })[0] || null : null;
}
function pmName(p){ return s(p && (p.pm || p.projectManager || p.pmName)); }
function custName(p, r){ return s((p && (p.client || p.customer || p.clientName)) || (r && (r.client || r.customer))); }
function samePerson(a, b){ a = low(a); b = low(b); return !!a && !!b && (a === b || a.split(/\s+/)[0] === b.split(/\s+/)[0] && a.split(/\s+/).slice(-1)[0] === b.split(/\s+/).slice(-1)[0]); }
/* who: { kind: 'admin' | 'office' | 'pm' | '', name, email } — staff only; anyone but an admin / the office sees only their own jobs */
function mayRow(who, p){
  if (!who) return false;
  if (who.kind === 'admin' || who.kind === 'office') return true;
  if (!p) return false;
  return samePerson(pmName(p), who.name) || (!!s(who.email) && low(p.pmEmail) === low(who.email));
}
function historyJob(p){ return !!p && (p.importedHistory === true || p.noSend === true || p.historyOnly === true); }
/* the ranking: every row this person may see, the oldest first */
function rank(data, today, who){
  var rows = [];
  listOf(data, ['invs', 'invoices']).forEach(function(r){
    if (!countable(r)) return;
    var bal = balanceOf(r); if (!(bal > 0)) return;
    var days = daysPast(r, today); if (days == null || days < 1) return;   /* due today or later: not past due yet */
    var p = jobOf(data, r); if (!mayRow(who, p)) return;
    var b = bucketOf(days);
    rows.push({ invId: s(r.id), number: numberOf(r), pid: p ? s(p.id) : '', job: s(p && p.name) || s(r.projectName || r.jobName), pm: pmName(p), customer: custName(p, r),
      state: stateOf(p), amount: money(bal), due: dueOf(r), days: days, bucket: b.k, bucketL: b.l, draft: draftDue(days) });
  });
  rows.sort(function(a, b){ return (b.days - a.days) || (b.amount - a.amount); });
  var sums = BUCKETS.map(function(b){ var l = rows.filter(function(r){ return r.bucket === b.k; }); return { k: b.k, l: b.l, n: l.length, amount: money(l.reduce(function(t, r){ return t + r.amount; }, 0)) }; });
  return { rows: rows, buckets: sums, total: money(rows.reduce(function(t, r){ return t + r.amount; }, 0)) };
}

/* ── the templates ── */
var BUILTIN = /* copied from tools/legal3_docs.py (lien_notice_tn / _ms / _ar) — test_LIENNOTICE_fn checks it */ {
   "TN": {
    "title": "Notice of Intent to Lien — Tennessee",
    "body": "{{notice_date}}\n\n**VIA CERTIFIED MAIL, RETURN RECEIPT REQUESTED** [[and first-class mail / e-mail / hand delivery]]\n\n{{owner_name}}\n{{owner_mailing_address}}\n\nProject: {{job_name}}\nProperty address: {{property_address}}\nContract / PO #: {{po}}\nContract date: [[________]]\nLast day work was done / project completed: {{last_work_date}}\nAmount unpaid: {{amount_due}}\n\n**NOTICE OF INTENT TO FILE A LIEN**\n\nDear {{owner_name}}:\n\nGrayCo Construction Services, LLC (\"GrayCo\") performed labor and furnished materials and services to improve the property at the address above under our contract with you. GrayCo has sent you invoices and reminders. As of the date of this notice the amount stated above remains unpaid. A statement of the invoices is [[attached / enclosed]].\n\n**GrayCo demands payment of the unpaid amount within [[__]] days of the date of this notice.** If GrayCo does not receive payment, or contact you and GrayCo agree in writing on a payment plan, within that time, GrayCo intends to record a lien against the property under Tennessee's mechanics' and materialmen's lien law, Tenn. Code Ann. § 66-11-101 et seq., without further notice, and may also pursue its other remedies, including interest or a late charge of 1.5% per month (18% annual percentage rate) or the maximum rate allowed by law, whichever is less, and its attorneys' fees and costs as the contract allows.\n\nThe lien would be recorded in the Register of Deeds office for the county where the property is located, and a lien does not by itself transfer ownership of your property. A lien may later be enforced by a lawsuit, which could lead to a court-ordered sale of the property to pay the debt. You may be able to remove a recorded lien by paying the debt or by posting a bond as the law allows.\n\nTo pay: a check made out to GrayCo Construction Services, LLC, delivered to {{pm_name}} or mailed to us, or call {{company_phone}} for ACH instructions. Questions about the balance: {{billing_email}}. If you believe the amount is wrong, or you have already paid, send us the details or proof right away and we will review it promptly. This notice is not a threat to harm anyone; it tells you what GrayCo may do to protect its payment rights.\n\nSincerely,\n\n{{company_legal_name}}\n{{company_address}}\n{{company_licenses}}\n{{company_phone}} · {{billing_email}}",
    "note": "TN statutory timing — counsel to confirm before use: notice of lien must be recorded within the statutory period after the work ends (our understanding: 90 days); suit within one year of recording. Do not let this letter delay recording. Fill [[__]] days (counsel).",
    "flag": "TN: please confirm (1) the deadline to record a notice of lien (our understanding: within 90 days after completion or termination of the contract, Tenn. Code Ann. § 66-11-112), (2) the deadline to sue to enforce (our understanding: one year after the notice of lien is recorded, § 66-11-201), (3) whether the original contractor must send any owner notice before recording, and any special residential-owner notice, (4) the content a notice of lien must contain, and (5) the lien effect on the owner's title."
   },
   "MS": {
    "title": "Notice of Intent to Lien — Mississippi",
    "body": "{{notice_date}}\n\n**VIA CERTIFIED MAIL, RETURN RECEIPT REQUESTED** [[and first-class mail / e-mail / hand delivery]]\n\n{{owner_name}}\n{{owner_mailing_address}}\n\nProject: {{job_name}}\nProperty address: {{property_address}}\nContract / PO #: {{po}}\nContract date: [[________]]\nLast day work was done / project completed: {{last_work_date}}\nAmount unpaid: {{amount_due}}\n\n**NOTICE OF INTENT TO FILE A LIEN**\n\nDear {{owner_name}}:\n\nGrayCo Construction Services, LLC (\"GrayCo\") performed labor and furnished materials and services to improve the property at the address above under our contract with you. GrayCo has sent you invoices and reminders. As of the date of this notice the amount stated above remains unpaid. A statement of the invoices is [[attached / enclosed]].\n\n**GrayCo demands payment of the unpaid amount within [[__]] days of the date of this notice.** If GrayCo does not receive payment, or contact you and GrayCo agree in writing on a payment plan, within that time, GrayCo intends to record a lien against the property under Mississippi's construction lien statutes, Miss. Code Ann. § 85-7-401 et seq., without further notice, and may also pursue its other remedies, including interest or a late charge of 1.5% per month (18% annual percentage rate) or the maximum rate allowed by law, whichever is less, and its attorneys' fees and costs as the contract allows.\n\nThe lien would be filed with the Chancery Clerk of the county where the property is located, and it affects the property until it is paid, released, or discharged by law. A lien may be enforced by a lawsuit filed within the time the statute allows. [[Counsel: insert any required notice-to-owner text for Mississippi.]]\n\nTo pay: a check made out to GrayCo Construction Services, LLC, delivered to {{pm_name}} or mailed to us, or call {{company_phone}} for ACH instructions. Questions about the balance: {{billing_email}}. If you believe the amount is wrong, or you have already paid, send us the details or proof right away and we will review it promptly. This notice is not a threat to harm anyone; it tells you what GrayCo may do to protect its payment rights.\n\nSincerely,\n\n{{company_legal_name}}\n{{company_address}}\n{{company_licenses}}\n{{company_phone}} · {{billing_email}}",
    "note": "MS statutory timing — counsel to confirm before use: how long after the last work a lien must be filed and enforced, and any prior-notice rule. Fill [[__]] days (counsel).",
    "flag": "MS: please confirm (1) the deadline to file a lien (our understanding that the claim must be filed within a short statutory window after the last work, and a suit to enforce within the period the statute sets, Miss. Code Ann. §§ 85-7-405 to -409), (2) whether a prior written notice or \"stop notice\" to the owner is required of an original contractor, (3) what the filing must contain, and (4) residential-owner protections."
   },
   "AR": {
    "title": "Notice of Intent to Lien — Arkansas",
    "body": "{{notice_date}}\n\n**VIA CERTIFIED MAIL, RETURN RECEIPT REQUESTED** [[and first-class mail / e-mail / hand delivery]]\n\n{{owner_name}}\n{{owner_mailing_address}}\n\nProject: {{job_name}}\nProperty address: {{property_address}}\nContract / PO #: {{po}}\nContract date: [[________]]\nLast day work was done / project completed: {{last_work_date}}\nAmount unpaid: {{amount_due}}\n\n**NOTICE OF INTENT TO FILE A LIEN**\n\nDear {{owner_name}}:\n\nGrayCo Construction Services, LLC (\"GrayCo\") performed labor and furnished materials and services to improve the property at the address above under our contract with you. GrayCo has sent you invoices and reminders. As of the date of this notice the amount stated above remains unpaid. A statement of the invoices is [[attached / enclosed]].\n\n**GrayCo demands payment of the unpaid amount within [[__]] days of the date of this notice.** If GrayCo does not receive payment, or contact you and GrayCo agree in writing on a payment plan, within that time, GrayCo intends to record a lien against the property under Arkansas's lien statutes, Ark. Code Ann. § 18-44-101 et seq., without further notice, and may also pursue its other remedies, including interest or a late charge of 1.5% per month (18% annual percentage rate) or the maximum rate allowed by law, whichever is less, and its attorneys' fees and costs as the contract allows.\n\nArkansas law requires a written notice before a lien is filed on some projects. This letter is that notice, delivered at least [[10]] days before GrayCo files. The lien would be filed with the Circuit Clerk of the county where the property is located. [[Counsel: insert the exact Arkansas notice-of-intent wording and delivery method (certified mail, return receipt).]]\n\nTo pay: a check made out to GrayCo Construction Services, LLC, delivered to {{pm_name}} or mailed to us, or call {{company_phone}} for ACH instructions. Questions about the balance: {{billing_email}}. If you believe the amount is wrong, or you have already paid, send us the details or proof right away and we will review it promptly. This notice is not a threat to harm anyone; it tells you what GrayCo may do to protect its payment rights.\n\nSincerely,\n\n{{company_legal_name}}\n{{company_address}}\n{{company_licenses}}\n{{company_phone}} · {{billing_email}}",
    "note": "AR statutory timing — counsel to confirm before use: a prior notice of intent (days before filing, delivery method) and the filing deadline. Fill [[__]] days (counsel).",
    "flag": "AR: please confirm (1) the pre-lien notice of intent (our understanding: written notice by certified mail a set number of days, believed to be 10, before filing; Ark. Code Ann. § 18-44-115 / -117 area), (2) the deadline to file the lien (our understanding: 120 days after the last work for an original contractor) and to sue, (3) the content and form of the notice, and (4) the residential pre-construction notice already used in the CRM (§ 18-44-115)."
   }
  };
var FIELDS = [
  ['notice_date', 'Date of this notice'], ['owner_name', 'Owner name as recorded on the job'], ['owner_mailing_address', 'Owner mailing address'], ['property_address', 'Property address'],
  ['company_legal_name', 'GrayCo legal name (company settings)'], ['company_address', 'GrayCo address (company settings)'], ['company_phone', 'GrayCo phone'], ['company_licenses', 'GrayCo licenses'],
  ['billing_email', 'Billing e-mail'], ['invoice_number', 'Invoice number'], ['invoice_date', 'Invoice date'], ['due_date', 'Invoice due date'], ['days_past_due', 'Days past due'],
  ['amount_due', 'Amount unpaid on this invoice'], ['total_unpaid', 'Everything unpaid on the job'], ['contract_amount', 'Contract amount'], ['first_work_date', 'First day of work'],
  ['last_work_date', 'Last day of work'], ['job_name', 'Job name'], ['po', 'Job PO #'], ['pm_name', 'Project manager'], ['state_name', 'State']];
function placeholder(st){
  var nm = stateName(st);
  return { state: s(st), title: 'Lien notice — ' + nm, source: 'placeholder', attorneyApproved: false, mail: true, record: false, deadlineDays: null, deadlineWhat: '',
    body: 'ATTORNEY REVIEW REQUIRED — template text needed for ' + nm + '\n\n' +
      '[[Your attorney provides the ' + nm + ' notice wording. An admin pastes it in ⚙ Admin → 📜 Lien templates.]]\n\n' +
      'Date: {{notice_date}}\nOwner (as recorded): {{owner_name}}\nOwner mailing address: {{owner_mailing_address}}\nProperty address: {{property_address}}\n' +
      'Claimant: {{company_legal_name}}, {{company_address}} · {{company_phone}} · {{company_licenses}}\n' +
      'Job: {{job_name}} · PO {{po}} · PM {{pm_name}}\nInvoice #{{invoice_number}} dated {{invoice_date}}, due {{due_date}} ({{days_past_due}} days past due)\n' +
      'Amount unpaid: {{amount_due}} (everything unpaid on the job: {{total_unpaid}})\nContract amount: {{contract_amount}}\nWork dates: {{first_work_date}} to {{last_work_date}}' };
}
function builtin(st){
  var b = BUILTIN[st]; if (!b) return null;
  return { state: st, title: b.title, source: 'builtin', body: b.body, counselNote: b.note, counselFlag: b.flag, attorneyApproved: false, mail: true, record: false, deadlineDays: null, deadlineWhat: '' };
}
function cleanTpl(t, st){
  t = t && typeof t === 'object' ? t : {};
  var d = parseInt(t.deadlineDays, 10);
  return { state: s(st || t.state).toUpperCase().slice(0, 2), title: s(t.title).slice(0, 120), body: String(t.body == null ? '' : t.body).replace(/\r\n?/g, '\n').slice(0, 20000), cleared: t.cleared === true,
    attorneyApproved: t.attorneyApproved === true, approvedBy: s(t.approvedBy).slice(0, 120), mail: t.mail !== false, record: t.record === true,
    deadlineDays: isFinite(d) && d > 0 && d < 1000 ? d : null, deadlineWhat: s(t.deadlineWhat).slice(0, 200), updatedBy: s(t.updatedBy).slice(0, 120), updatedAt: s(t.updatedAt).slice(0, 40) };
}
/* saved: the admin's list [{ state, body, … }] (gc_kv gc_lien_templates). An admin's own body wins; cleared → the placeholder;
   the built-in draft keeps the admin's settings (mail / record / deadline / approved) */
function templateFor(st, saved){
  st = s(st).toUpperCase();
  var mine = arr(saved).filter(function(t){ return s(t.state).toUpperCase() === st; })[0];
  var base = builtin(st) || placeholder(st);
  if (!mine) return base;
  var c = cleanTpl(mine, st);
  if (c.cleared && !c.body) return Object.assign(placeholder(st), { mail: c.mail, record: c.record, deadlineDays: c.deadlineDays, deadlineWhat: c.deadlineWhat, updatedBy: c.updatedBy, updatedAt: c.updatedAt });
  return Object.assign({}, base, { title: c.title || base.title, body: c.body || base.body, source: c.body ? 'admin' : base.source, attorneyApproved: c.attorneyApproved, approvedBy: c.approvedBy,
    mail: c.mail, record: c.record, deadlineDays: c.deadlineDays, deadlineWhat: c.deadlineWhat, updatedBy: c.updatedBy, updatedAt: c.updatedAt });
}
function allTemplates(saved){ return ['TN', 'MS', 'AR'].map(function(st){ return templateFor(st, saved); }); }

/* ── the fields from the job ── */
/* the last day of work: the lien tracker's entry, else the earliest past completion / complete / scheduled-end date (lien-deadlines.js) */
function workDates(p, today){
  p = p || {}; var lt = p.lienTrack && typeof p.lienTrack === 'object' ? p.lienTrack : {};
  var first = ymd(lt.start) || ymd(p.startDate) || ymd(p.constructionStart) || ymd(p.actualStart);
  var last = ymd(lt.lastWork) || ymd(p.lastWorkDate), how = last ? 'entered on the job' : '';
  if (!last) {
    var c = [['completionDate', 'the completion date'], ['completedAt', 'the day the job was marked complete'], ['endDate', 'the scheduled end date']]
      .map(function(k){ return { d: ymd(p[k[0]]), how: k[1] }; }).filter(function(x){ return x.d && x.d <= today; }).sort(function(a, b){ return a.d < b.d ? -1 : 1; })[0];
    if (c) { last = c.d; how = c.how; }
  }
  return { first: first, last: last, lastHow: how };
}
/* company: { legalName, address, phone, licenses, billingEmail } (the server's brand.js / the page's GC_BRAND) */
function fieldsFor(data, p, r, company, today){
  p = p || {}; r = r || {}; company = company || {};
  var cu = arr(data && data.customers).filter(function(c){ var n = low(custName(p, r)); return n && (low(c.name) === n || low(c.company) === n); })[0] || {};
  var unpaid = listOf(data, ['invs', 'invoices']).filter(function(x){ var j = jobOf(data, x); return j && s(j.id) === s(p.id) && countable(x) && balanceOf(x) > 0; });
  var w = workDates(p, today), contract = num(p.contractAmount || p.contract || p.contractValue || p.value);
  var owner = s(p.ownerName || p.propertyOwner || p.ownerOfRecord) || custName(p, r);
  var mail = s(p.ownerMailingAddress || p.mailingAddress || cu.mailingAddress || cu.billingAddress || cu.address);
  var f = {
    notice_date: niceDate(today), owner_name: owner, owner_mailing_address: mail, property_address: s(p.address || p.jobAddress),
    company_legal_name: s(company.legalName), company_address: s(company.address), company_phone: s(company.phone), company_licenses: s(company.licenses), billing_email: s(company.billingEmail),
    invoice_number: numberOf(r), invoice_date: niceDate(r.date || r.invoiceDate || r.invDate), due_date: niceDate(dueOf(r)), days_past_due: String(daysPast(r, today) == null ? '' : daysPast(r, today)),
    amount_due: r.id ? usd(balanceOf(r)) : '', total_unpaid: unpaid.length ? usd(unpaid.reduce(function(t, x){ return t + balanceOf(x); }, 0)) : '',
    contract_amount: contract > 0 ? usd(contract) : '', first_work_date: niceDate(w.first), last_work_date: niceDate(w.last), job_name: s(p.name), po: s(p.autoPO || p.po),
    pm_name: pmName(p), state_name: STATES[stateOf(p)] || stateOf(p) };
  return f;
}
function labelOf(k){ var x = FIELDS.filter(function(f){ return f[0] === k; })[0]; return x ? x[1] : k.replace(/_/g, ' '); }
/* {{field}} → its value; an empty or unknown field → a [[… needed]] blank (it must be filled before approving) */
function fill(body, f){
  f = f || {};
  return String(body || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, function(m, k){ var v = s(f[low(k)]); return v || '[[' + labelOf(low(k)) + ' needed]]'; });
}
function blanks(text){ var out = [], re = /\[\[([^\]]*)\]\]/g, m; while ((m = re.exec(String(text || ''))) && out.length < 40) out.push(s(m[1]) || 'blank'); return out; }

/* ── the deadline watch ── */
function deadline(tpl, p, today){
  var w = workDates(p, today), d = tpl && tpl.deadlineDays;
  if (!d) return { set: false, say: NOT_SET };
  if (!w.last) return { set: true, days: d, say: 'deadline: ' + d + ' days after the last day of work — enter the last day of work on the job', noLast: true };
  var at = addDays(w.last, d), left = daysBetween(today, at);
  return { set: true, days: d, at: at, left: left, bell: left <= BELL_BEFORE, passed: left < 0, what: s(tpl.deadlineWhat), lastWork: w.last, lastHow: w.lastHow,
    say: (left < 0 ? 'deadline passed ' + (-left) + ' day' + (left === -1 ? '' : 's') + ' ago (' + niceDate(at) + ')' : left === 0 ? 'deadline TODAY (' + niceDate(at) + ')' : left + ' day' + (left === 1 ? '' : 's') + ' left — by ' + niceDate(at)) + (s(tpl.deadlineWhat) ? ' · ' + s(tpl.deadlineWhat) : '') };
}

/* ── the commercial / bid rule: a commercial job, a GC job or a company customer is never texted ── */
function commercialJob(p){
  p = p || {};
  return p.isCommercial === true || p.commercial === true || p.gcJob === true || p.hiredByGc === true ||
    /commercial|industrial|tenant|\bti\b|government|municipal|new construction/i.test(s(p.type) + ' ' + s(p.jobType)) ||
    /general\s*contract|\bgc\b|commercial/i.test(s(p.customerType) + ' ' + s(p.clientType) + ' ' + s(p.hiredBy));
}
function textBody(amount, link){ return 'GrayCo: a notice about your past-due balance of ' + usd(amount) + ' is in your portal: ' + s(link); }

return { VERSION: VERSION, STATES: STATES, BUCKETS: BUCKETS, DRAFT_AFTER: DRAFT_AFTER, BELL_BEFORE: BELL_BEFORE, NOT_SET: NOT_SET, FIELDS: FIELDS, BUILTIN: BUILTIN,
  stateOf: stateOf, stateName: stateName, countable: countable, balanceOf: balanceOf, numberOf: numberOf, dueOf: dueOf, daysPast: daysPast, bucketOf: bucketOf, draftDue: draftDue,
  jobOf: jobOf, listOf: listOf, pmName: pmName, custName: custName, samePerson: samePerson, mayRow: mayRow, historyJob: historyJob, rank: rank,
  placeholder: placeholder, builtin: builtin, cleanTpl: cleanTpl, templateFor: templateFor, allTemplates: allTemplates, workDates: workDates, fieldsFor: fieldsFor, fill: fill, blanks: blanks,
  deadline: deadline, commercialJob: commercialJob, textBody: textBody, usd: usd, niceDate: niceDate, addDays: addDays, daysBetween: daysBetween, ymd: ymd };
});
