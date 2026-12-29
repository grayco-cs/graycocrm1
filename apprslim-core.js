/* netlify/functions/_lib/apprslim.js — patch APPRSLIM (owner 12/21): "I have 162 approvals myself. I feel like I have way too many and
   some things can be auto approved or they are someone else's responsibility." + "show admin their approvals that they have to do
   strictly them as the first section and the second section is when approvals are shared, and I want sections for each type of
   approval too so I don't have approvals of every kind just back to back to back."

   ONE file for the server (require) and the CRM page (apprslim-core.js is a word-for-word copy → window._gcApprSlimCore). Pure: no
   network, no storage, no clock except what is passed. Gated by ROLE and the job assignment, never by a person's name.

   1. EVERY KIND HAS A CLASS (classOf):
        'owner'  (C) stays with the admins: payroll / pay / tax, money out, sign-ins / access, prices, budgets, ad spend, contracts and
                 legal papers, own-lead claims, sub awards and licenses, deletions, setup clicks, the welcome / portal-invite cards of
                 data-entry mode (admins AND the office), change orders / POs over the limit, checks to sign.
        'route'  (B) someone else's job by ROLE: the job's PM (sub bills, expenses, invoice sign-off, customer e-mails of his job, field
                 items), the office (records, papers, COI / W-9, photo links, lead assigning), the estimator (bids), the Marketing
                 Manager (posts). The owner sees a routed card only once it sits unanswered OVERDUE_BD business days — and then as ONE
                 "overdue with others" line, never card by card.
        A kind may also be on PROPOSED_AUTO: safe, reversible, internal — the owner may turn its auto-approve switch on (⚙ Admin →
        auto-approve rules, gc_appr_rules, every switch OFF by default; nothing here turns one on).
   2. DUPLICATES COLLAPSE (dedupe): the same kind for the same job / lead / sub with the same title → one card (the newest stays; the
      others are marked dupOf and archived, never deleted).
   3. DONE THINGS CLEAR THEMSELVES (doneWhy): a card whose job is closed / archived / deleted, whose invoice is paid / void, whose lead is
      assigned or archived, or whose own record is no longer waiting → archived with the reason (never deleted).
   4. THE OWNER'S LIST (slim): Section 1 "Only you" (only this person / only his role can decide), Section 2 "Shared" (others may decide
      it too; the overdue routed cards are here under their one line); inside each section the cards are grouped by TYPE (groupByType),
      newest first, empty groups hidden. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root._gcApprSlimCore = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var TZ = 'America/Chicago';
var OVERDUE_BD = 3;
/* a new lead with nobody on it is the office's to give out; one business day later the owner sees it too (it never waits three) */
function newLead(c){ return /^(td:)?hot1:asg:/.test(low(c && c.key)); }

/* ── the types (sections inside each section), in this order ── */
var TYPES = [
  ['bills', 'Bills to pay'], ['invoices', 'Invoices'], ['payroll', 'Payroll'], ['money', 'Payments & money'], ['contracts', 'Contracts & change orders'], ['customer', 'Customer messages'], ['leads', 'Leads'],
  ['subs', 'Subs & papers'], ['bids', 'Bids & awards'], ['schedule', 'Schedule & field'], ['prices', 'Store prices'],
  ['marketing', 'Marketing'], ['documents', 'Documents'], ['time', 'Time'], ['setup', 'Setup & records'], ['notices', 'Notices'], ['other', 'Other']];
var TYPE_L = {}; TYPES.forEach(function(t){ TYPE_L[t[0]] = t[1]; });
var MKT = /^(mkt_(?!payout|feature)|social_post|soc_|review_reply|gbp_reply)/;
/* a card's words: its kind, its key (source prefix) and its title */
function words(c){ return { k: low(c && c.kind), key: low(c && (c.key || c.id)), t: low(c && c.title) }; }
/* owner 12/29: Bills to pay, Invoices, Payroll, Contracts and change orders … each its own section (the same grouping, finer) */
function typeOf(c){
  if (!c) return 'other';
  if (c.type && TYPE_L[c.type]) return c.type;
  var a = typeOf0(c), w = words(c), k = w.k, t = w.t;
  if (/dup_review|record_fix|contact_update/.test(k)) return 'setup';
  if (/clock_?out|time_?off|timesheet|clock_review/.test(k) || /^(td:)?to:/.test(w.key) || /time off/.test(t)) return 'time';
  if (a === 'money') return /payroll|pay_?run|f941|^td:pay|profit_share/.test(k + ' ' + w.key) || /^pay:/.test(w.key) || /payroll|form 941/.test(t) ? 'payroll'
    : /^co$|change_order|co_contract|co_price/.test(k) || (/change order/.test(t) && !/invoice/.test(k + t)) ? 'contracts' : /invoice|pay_app|retainage|draw/.test(k) || /^inv:/.test(w.key) || /invoice/.test(t) ? 'invoices' : 'money';
  if (a !== 'marketing' && /^contract|sign_contract|contract_|co_price|work_auth|sub_agreement/.test(k)) return 'contracts';
  if (/^(portal_publish|portal_docs|document|doc|jobdocs|customer_paper|cert_completion|submittal|sds_needed)/.test(k)) return /contract|change order/.test(t) && /sign/.test(t) ? 'contracts' : 'documents';
  return a;
}
function typeOf0(c){
  var w = words(c), k = w.k, key = w.key, t = w.t;
  if (/notice|notif|alert|fyi|heads_?up|jobmsg/.test(k) || /^(td:)?(nt|ntf|notif|notice|alert)[:_]/.test(key) || /new job messages?/.test(t)) return 'notices';
  if (MKT.test(k) || /^mkt|marketing|social|post_?retry|review_reply/.test(k)) return 'marketing';
  if (/store_?price|price|rate_?book|pricebook|rate_change/.test(k) || /price change|store price/.test(t)) return 'prices';
  if (/setup|golive_?click|drive_public|record_fix|dup_merge|contact_update|portal_signup|duplicate|merge/.test(k) || /^(td:)?setup:/.test(key) || /one-time|set ?up /.test(t)) return 'setup';
  if (/^(sub|exp|mat|money):/.test(key) || /sub_(invoice|bill)|expense|receipt|bill|supplier_(po|order)|material|purchase/.test(k) || /receipt|expense|sub invoice|sub bill|materials? order/.test(t)) return 'bills';
  if (/^(pay|f941|inv):/.test(key) || /^(td:)?(pay|f941):/.test(key) || /payroll|pay_?run|f941|invoice|pay_app|payment|refund|payout|credit|deposit|retainage|budget|^co$|change_order|gcp_co_contract|ads?_spend|mkt_spend/.test(k) || /check\(?s?\)? to (sign|write)|payroll|invoice|change order|refund|payment/.test(t)) return 'money';
  if (/^(hold|cc):/.test(key) || /^(td:)?hot1:asg/.test(key) || /lead|own_?lead|missed_call|winback|estgive|lead_give/.test(k) || /assign this lead|lead/.test(t)) return 'leads';
  if (/bid|^bp_|^p10$|proposal|estimate|contract|award|takeoff/.test(k) || /^(td:)?bp:/.test(key) || /bid|proposal|award/.test(t)) return 'bids';
  if (/^sub_|coi|w9|lien|waiver|license|sub_signup|bidsite/.test(k) || /\bcoi\b|w-9|license|lien|sub sign-?up/.test(t)) return 'subs';
  if (/sched|appt|inspection|daily_log|crew_checkin|no_show|delivery|field_|punch|safety|time_?off/.test(k) || /^(td:)?to:/.test(key) || /schedule|inspection|time off|daily log/.test(t)) return 'schedule';
  if (/welcome|portal|customer|next_steps|closeout|checkup|progress|weekly_update|thank_you|review_request|followup|kickoff|reminder|statement|warranty|anniversary|maint|first_contact|good_text|mail_followup|brain_email|document|selection|walkthrough|gcp_link|msg_reply|preq_|pchoice/.test(k) || /^eq:/.test(key)) return 'customer';
  return 'other';
}

/* ── IMPORTANT or ROUTINE (owner 12/29: "important to-dos get shown, routines don't, they are a different little section") ──
   One rule, by KIND. Important: money going out or in, contracts, change orders, signatures, awards, bid posting, ads that cost money,
   anything dated today or tomorrow, anything a customer or a sub is stuck waiting on. Routine: records, photo links, data fixes, documents,
   daily logs, contact updates, ordinary posts, and messages nobody waits for. A kind this list does not know = Important.
   A card's age never counts. */
var ROUTINE_RE = /^(dup_review|dup_merge|duplicate|record_fix|contact_update|job_contact|sub_contact|drive_public|cc_link|photo_link|field_photo|finish_photos|photos?|receipt_unsure|daily_log|crew_checkin|gcp_checkin|clock_?out_review|delivery|sched_day|inspection_sched|w9_reply|sub_doc_request|gcp_coi|coi_request|sub_coi_expired|sds_needed|safety_ack|qb_history\w*|qb_home|jobdocs\w*|customer_paper|portal_docs|portal_post|portal_publish|document|bid_samesub|lsa_check|thank_you|review_request|anniversary|checkup|winback|weekly_update|progress_update|next_steps|kickoff|maint_outreach|estimate_followup|mail_followup|store_?price\w*|price_change|social_post|soc_\w+|review_reply|gbp_reply|mkt_\w+)$/;
var ROUTINE_TITLE = /possible duplicate|duplicate (record|contact|document|photo)|photo (project|link)|drive link|daily log|contact (update|detail|change)|record fix|data fix|fix the record|link (the )?photos/;
var MUST_RE = /spend|budget|campaign|boost|\bads?\b|_ad(s|draft)?$|payout|contract|change_order|invoice|payroll|refund|payment|award|(^|_)sign/;
var MUST_TITLE = /to sign|signature|contract|change order|invoice|payroll|refund|payment|\baward|ad (budget|spend)|\$\s?\d[\d,.]* (a|per) (day|week|month)/;
function dayNo(v){ if (v == null || v === '') return null; var x = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s(v)); if (x) return s(v); var t = typeof v === 'number' ? v : Date.parse(v); if (!(t > 1420070400000)) return null; try { DF = DF || new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); return DF.format(new Date(t)); } catch (e) { return null; } }
var DF = null, LIM = { m: -1, v: null };   /* one formatter, and tomorrow's date worked out once a minute, not once per card (400 cards) */
function tomorrow(now){ var m = Math.floor(now / 6e4); if (LIM.m !== m) LIM = { m: m, v: dayNo(now + 864e5) }; return LIM.v; }
var DATES = ['due', 'dueAt', 'dueDate', 'bidDue', 'bidDueAt', 'slaAt', 'apptAt', 'visitAt', 'neededBy'];
/* c: { key, kind, title, meta?, due? } → true = Important */
function important(c, now){
  if (!c) return true;
  var w = words(c), k = w.k, t = w.t, m = c.meta || {}, bare = w.key.replace(/^td:/, '');
  if (m.urgent === true || c.urgent === true || low(m.urgency) === 'asap') return true;
  if (/^(sub|exp|inv|eq|pay|f941|mat|coi|hot1)[:_]/.test(bare)) return true;   /* a bill, an expense, an invoice, payroll, a sub's paper, a lead with nobody on it */
  var post = /^(social_post|soc_\w+|mkt_\w+)$/.test(k), rec = /^(dup_review|dup_merge|record_fix)$/.test(k);
  if (!post && !rec) { var lim = tomorrow(+now || Date.now()), hit = DATES.some(function(f){ var d = dayNo(c[f]) || dayNo(m[f]); return !!d && d <= lim; }); if (hit) return true; }
  if (rec) return false;
  if (MUST_RE.test(k)) return true;
  if (ROUTINE_RE.test(k)) return post ? !!(m.spend || m.budget || m.costs === true) : /^(document|portal_\w+|customer_paper|jobdocs\w*)$/.test(k) ? MUST_TITLE.test(t) || m.sign === true || m.needsSign === true : false;
  if (MUST_TITLE.test(t)) return true;
  return !ROUTINE_TITLE.test(t);
}

/* ── the class of a card (C owner / B route) and who it routes to ── */
/* what only an owner / admin decides — never routed, never auto */
var OWNER_RE = /payroll|pay_?run|f941|tax|money_out|refund|payout|credit_?memo|security|access|sign_?in|role|password|price|rate_change|budget|ads?_spend|mkt_spend|lien|waiver|legal|own_?lead|lead_?claim|award|license|delete|purge|archive_req|setup|golive|welcome_?appr|check_?sign/;
var OWNER_TITLE = /check\(?s?\)? to (sign|write)|waiting on owner signature|payroll|form 941|contract override|over the (limit|budget)|price change|store price|time off|sign-?in|access|license|award/;
/* kinds the office owns (records, papers, photo links, money intake rows, assigning leads) */
var OFFICE_RE = /drive_public|lead_unassigned|lead_assign|sub_doc_request|gcp_coi|w9|coi|contact_update|dup_merge|record_fix|portal_signup|cc_link|photo_link|money_intake|receipt_unsure/;
var OFFICE_TITLE = /assign this lead|cost review|w-9|\bcoi\b|photo project|record|duplicate|contact|receipt|drive link|money record/;
/* proposed to the owner for an auto-approve switch (OFF until he says yes): internal, reversible, no money, no customer message */
var PROPOSED_AUTO = [
  ['drive_public', 'Make a Drive link open (owner rule: links open for anyone)'], ['cc_link', 'Link a CompanyCam photo project to its job'],
  ['field_photo', 'Field photos onto the job'], ['daily_log', 'Daily log sign-off'], ['crew_checkin', 'Crew / sub check-in'],
  ['delivery', 'Delivery logged'], ['sched_day', 'Schedule-day confirmation'], ['inspection_sched', 'Inspection put on the calendar'],
  ['contact_update', 'Contact detail update (staff side)'], ['sub_coi_expired', 'COI-expired reminder to the sub'],
  ['sub_doc_request', 'COI / W-9 request to a sub'], ['bp_notice', 'Plans / addenda posted to invited subs']];
var PROPOSED = {}; PROPOSED_AUTO.forEach(function(p){ PROPOSED[p[0]] = p[1]; });
/* never an auto-approve, whatever a switch says (owner rules) */
var NEVER_AUTO = /payroll|pay|tax|f941|money|refund|payout|credit|invoice|security|access|sign_?in|role|customer|welcome|portal|golive|delete|purge|archive|award|license|price|budget|spend|contract|lien|legal/;
function autoAllowed(kind, rules){
  var k = low(kind); if (!PROPOSED[k] || NEVER_AUTO.test(k)) return false;
  var r = rules && rules.rules && rules.rules[k];
  return !!(r && r.on === true && !r.paused && !(rules && rules.paused));
}
/* owner 12/21: "admin definitely doesn't approve basic office type things like possible duplicates, that's office": the office's own inside
   work leaves an admin's list, on the ✅ queue too. Not here: customer messages and portal papers (the owner has not said), money, contracts,
   change orders, payroll, access. Nobody in the office role → they stay with the admin. */
var OFFICE_BASIC = {}; ['dup_review', 'clockout_review', 'w9_reply', 'sub_doc_request', 'gcp_coi', 'portal_signup', 'lead_assign', 'assign_estimator', 'assign_pm'].forEach(function(k){ OFFICE_BASIC[k] = 1; });
function officeBasic(c){ var m = (c && c.meta) || {}; return !!(c && OFFICE_BASIC[low(c.kind)] && m.payroll !== true && m.adminOnly !== true && c.adminOnly !== true && m.welcomeAppr !== true); }
/* a "possible duplicate" that is one file (or photo) on two jobs: each job keeps its own */
function twoJobsDup(c){
  if (!c || low(c.kind) !== 'dup_review') return false;
  var d = (c.meta && c.meta.dup) || {};
  if (d.kind) return /^(document|photo)$/.test(d.kind) && Array.isArray(d.differs) && d.differs.indexOf('job') > -1;
  return /^possible duplicate (document|photo)\b.*differs in (.*, )?job\b/i.test(s(c.title));
}
function classOf(c){
  var w = words(c), k = w.k, key = w.key, t = w.t, m = (c && c.meta) || {};
  if (officeBasic(c)) return { cls: 'route', role: 'office', why: 'the office’s' };
  if (m.welcomeAppr === true || /golive|welcome_?appr|customer_welcome|portal_invite/.test(k)) return { cls: 'owner', also: ['office'], why: 'welcome / portal invite (data-entry mode: admins and the office)' };
  if (/^(td:)?(pay|f941):/.test(key) || OWNER_RE.test(k) || OWNER_TITLE.test(t) || m.overLimit === true || c.overLimit === true) return { cls: 'owner', also: [], why: 'owner-only' };
  if (/^(td:)?(hold|cc|money):/.test(key) || OFFICE_RE.test(k) || (/^td:/.test(key) && OFFICE_TITLE.test(t)) || /^td:hot1:asg/.test(key)) return { cls: 'route', role: 'office', why: 'the office’s' };
  if (/^(sub|exp|inv|eq|mat):/.test(key)) return { cls: 'route', role: 'pm', why: 'the job’s PM' };
  if (/^(social_post|soc_week)$/.test(k)) return { cls: 'owner', also: ['office', 'marketing'], why: 'a post for our pages: an admin, the office or the Marketing Manager, whoever is first' };   /* patch MKTEITHER */
  if (k === 'mkt_postretry') return { cls: 'owner', also: ['marketing'], why: 'a post that did not go out: an admin or the Marketing Manager' };   /* patch HOLPOST (owner 12/23): admins see the posts at once, not after 3 days with someone else */
  if (MKT.test(k)) return { cls: 'route', role: 'marketing', why: 'the Marketing Manager’s' };
  if (/bid_invite|sub_autoinvite|bp_notice|estimate_followup|proposal_send|estimate_send|^p10$/.test(k)) return { cls: 'route', role: 'estimator', why: 'the estimator’s' };
  if (/daily_log|crew_checkin|no_show|delivery|field_|punch|safety|sched_day|inspection|material_request|supplier_order|sub_coi_expired|sub_sched|sub_contact|sub_lien/.test(k)) return { cls: 'route', role: 'pm', why: 'the job’s PM' };
  return { cls: 'owner', also: /^td:/.test(key) ? ['office'] : [], why: 'kept' };
}

/* ── business days (Mon–Fri, Chicago) between two times ── */
var YMD = {};   /* one Intl call per hour of time, not per card */
function ymd(ms){ var h = Math.floor(ms / 36e5); if (YMD[h]) return YMD[h]; var v; try { v = new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ }); } catch (e) { v = new Date(ms).toISOString().slice(0, 10); } if (Object.keys(YMD).length > 2000) YMD = {}; YMD[h] = v; return v; }
var BDS = {}, BDN = 0;
function businessDays(fromMs, toMs){
  if (!(fromMs > 0) || !(toMs > fromMs)) return 0;
  var a = ymd(fromMs), b = ymd(toMs), k = a + b; if (BDS[k] !== undefined) return BDS[k];   /* patch OPENFAST: once per pair of days */
  var d = new Date(a + 'T12:00:00Z'), n = 0, guard = 0;
  while (guard++ < 400) { d.setUTCDate(d.getUTCDate() + 1); var x = d.toISOString().slice(0, 10); if (x > b) break; var wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) n++; }
  if (++BDN > 5000) { BDS = {}; BDN = 1; }
  return (BDS[k] = n);
}

/* ── who a routed card goes to (ctx: { users, projects, leads }) ── */
function activeUsers(ctx){ return arr(ctx && ctx.users).filter(function(u){ return u.active !== false && !u.archived; }); }
function roleIs(u, r){ var x = low(u && u.role); if (r === 'office') return /office/.test(x); if (r === 'pm') return /project manager|^pm$/.test(x) || x === 'admin'; if (r === 'estimator') return /estimat/.test(x); if (r === 'marketing') return /marketing/.test(x); if (r === 'admin') return x === 'admin' || low(u && u.payType) === 'owner'; return false; }
function job(ctx, pid){ pid = s(pid); if (!pid || !ctx) return null; var l = ctx.projects;
  if (!ctx.__ix || ctx.__ix.l !== l || ctx.__ix.n !== (l && l.length)) { var m = {}; arr(l).forEach(function(p){ m[s(p.id)] = p; }); ctx.__ix = { l: l, n: l && l.length, m: m }; }
  return ctx.__ix.m[pid] || null; }
function userByName(ctx, n){ var k = norm(n); if (!k || !ctx) return null; var l = ctx.users;
  if (!ctx.__ux || ctx.__ux.l !== l || ctx.__ux.n !== (l && l.length)) { var m = {}; activeUsers(ctx).forEach(function(u){ var x = norm(u.name); if (x && !m[x]) m[x] = u; }); ctx.__ux = { l: l, n: l && l.length, m: m }; }
  return ctx.__ux.m[k] || null; }
function routeFor(c, ctx){
  var k = classOf(c); if (k.cls !== 'route') return null;
  if (k.role === 'pm') { var p = job(ctx, c.pid), n = s(c.pm) || s(p && (p.pm || p.projectManager)), u = userByName(ctx, n); return u ? { role: 'pm', name: s(u.name), email: low(u.email) } : null; }
  if (k.role === 'estimator') { var p2 = job(ctx, c.pid), u2 = userByName(ctx, s(c.estimator) || s(p2 && p2.estimator)) || activeUsers(ctx).filter(function(x){ return roleIs(x, 'estimator'); })[0]; return u2 ? { role: 'estimator', name: s(u2.name), email: low(u2.email) } : null; }
  var u3 = activeUsers(ctx).filter(function(x){ return roleIs(x, k.role); })[0];
  return u3 ? { role: k.role, name: '', email: '' } : null;   /* a role, not one person: everyone in it sees it */
}
function isMe(v, who){ if (!v || !who) return false; return !!((v.email && who.email && low(v.email) === low(who.email)) || (v.name && who.name && norm(v.name) === norm(who.name))); }

/* ── 2. duplicates collapse ── */
function sigOf(c){ return [low(c.kind) || low(s(c.key || c.id).split(':')[0]), s(c.pid || c.jobId || c.leadId), norm(c.sub), norm(c.title).slice(0, 80), norm(c.to)].join('|'); }
function dedupe(cards){
  var keep = {}, out = [], dups = [];
  arr(cards).forEach(function(c){ var g = sigOf(c); if (!keep[g]) { keep[g] = c; return; } var a = keep[g], newer = (+c.since || 0) > (+a.since || 0) ? c : a, older = newer === c ? a : c; keep[g] = newer; dups.push(Object.assign({}, older, { dupOf: s(newer.key || newer.id), archived: true, archivedWhy: 'same as another card' })); });
  arr(cards).forEach(function(c){ var g = sigOf(c); if (keep[g] === c) out.push(c); });
  return { cards: out, dups: dups };
}

/* ── 3. done things clear themselves ── */
var CLOSED = /^(closed|complete|completed|lost|cancel+ed|archived|void|dead)$/;
function doneWhy(c, ctx){
  if (!c) return '';
  if (twoJobsDup(c)) return 'the same file on two jobs is not a duplicate';
  if (c.status && !/^(waiting|pending|pending_pm|escalated|draft|pm_review|sending|open|)$/.test(low(c.status))) return 'already ' + low(c.status);
  /* patch MKTEITHER: a post about a finished job is still a post that waits for a yes — the job being Completed does not clear it */
  if (/^(social_post|soc_week|mkt_postretry)$/.test(low(c.kind))) return '';
  var p = job(ctx, c.pid);
  if (p && (p.deleted || p.archived || p.archivedAt || CLOSED.test(low(p.status)))) return 'the job is ' + (p.deleted ? 'deleted' : p.archived || p.archivedAt ? 'archived' : low(p.status));
  if (c.invoice && /^(paid|void|sent|voided)$/.test(low(c.invoice.status))) return 'the invoice is ' + low(c.invoice.status);
  if (c.lead && (c.lead.archived || c.lead.deleted || (/assign/.test(low(c.title)) && (c.lead.pm || c.lead.estimator) && c.lead.assignConfirmed))) return c.lead.archived || c.lead.deleted ? 'the lead is archived' : 'the lead is assigned';
  return '';
}

/* ── 4. the list for one person: { only, shared, overdue, routedAway, archived } ── */
/* cards: [{ key, kind, title, pid, pm, since (ms), status, mine, step, meta, ... }]   who: { name, email, role: admin|office|pm|... } */
function slim(cards, who, ctx, now, opt){
  opt = opt || {}; who = who || {};
  var bd = opt.overdueBd || OVERDUE_BD, admin = who.role === 'admin', out = { only: [], shared: [], overdue: [], routedAway: [], archived: [], kept: [] };
  var live = [];
  if (opt.noTidy) live = arr(cards);   /* already tidied (the tab reads the tidied set) */
  else arr(cards).forEach(function(c){ var w = doneWhy(c, ctx); if (w) out.archived.push(Object.assign({}, c, { archived: true, archivedWhy: w })); else live.push(c); });
  var d = opt.noTidy ? { cards: live, dups: [] } : dedupe(live); out.archived = out.archived.concat(d.dups);
  d.cards.forEach(function(c){
    var k = classOf(c), to = routeFor(c, ctx);
    var routed = admin && (!c.noRoute || officeBasic(c)) && k.cls === 'route' && to && !(to.name && isMe(to, who)) && !(to.role === 'admin');
    if (routed) { var age = businessDays(+c.since || 0, now), r = Object.assign({}, c, { routedTo: to, ageBd: age }); if (age >= (newLead(c) ? 1 : bd) && low(c.kind) !== 'dup_review' && important(c, now)) out.overdue.push(r); else out.routedAway.push(r); return; }
    out.kept.push(c);
    var also = k.cls === 'owner' ? (k.also || []) : (to ? [to.role] : []);
    var shared = c.shared === true || also.filter(function(r){ return r !== who.role; }).length > 0 || (!admin && k.cls === 'owner' && who.role !== 'admin' && !/office/.test(who.role));
    if (who.role === 'office' && k.cls === 'route' && to && to.role === 'office') shared = c.shared === true;
    (shared ? out.shared : out.only).push(c);
  });
  return out;
}
/* the cards of one section grouped by type: [{ type, label, rows }] in TYPES order, newest first, empty groups left out */
function groupByType(list){
  var by = {}; arr(list).forEach(function(c){ var t = typeOf(c); (by[t] = by[t] || []).push(c); });
  return TYPES.filter(function(t){ return by[t[0]] && by[t[0]].length; }).map(function(t){ return { type: t[0], label: t[1], rows: by[t[0]].slice().sort(function(a, b){ return (+b.since || 0) - (+a.since || 0); }) }; });
}
function overdueLine(list){
  var n = arr(list).length; if (!n) return '';
  var by = {}; arr(list).forEach(function(c){ var r = c.routedTo && c.routedTo.role || 'other'; by[r] = (by[r] || 0) + 1; });
  var L = { pm: 'PMs', office: 'the office', estimator: 'estimators', marketing: 'the Marketing Manager' };
  var ld = arr(list).filter(newLead).length;
  return n + ' approval' + (n === 1 ? '' : 's') + ' overdue with others (' + (ld ? ld + ' new lead' + (ld === 1 ? '' : 's') + ' with nobody on ' + (ld === 1 ? 'it' : 'them') : OVERDUE_BD + '+ business days') + '): ' + Object.keys(by).map(function(r){ return (L[r] || r) + ' ' + by[r]; }).join(' · ');
}
return { TYPES: TYPES, TYPE_L: TYPE_L, OVERDUE_BD: OVERDUE_BD, PROPOSED_AUTO: PROPOSED_AUTO, typeOf: typeOf, important: important, classOf: classOf, officeBasic: officeBasic, twoJobsDup: twoJobsDup, routeFor: routeFor, businessDays: businessDays,
  dedupe: dedupe, sigOf: sigOf, doneWhy: doneWhy, slim: slim, groupByType: groupByType, overdueLine: overdueLine, autoAllowed: autoAllowed };
});
