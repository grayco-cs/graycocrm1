// netlify/functions/subportal.js
// GrayCo — THE SUBCONTRACTOR PORTAL's server (portal.grayco-cs.com, and the 🔨 Sub Portal tab in the CRM).
//
// The portal page (subportal/) never talks to the database itself. Every read and write comes
// here with the signed-in person's Supabase token, and this function decides what they may see:
//
//   GrayCo staff (on gc_staff)  → the portal's admins: every job, bid, subcontractor and document.
//   A subcontractor             → ONLY their own profile, their own bids, documents, drafts and
//                                 message threads, the jobs they may bid on (public, invited, or
//                                 already bid on), and the GrayCo contacts on those jobs.
//                                 Never another sub's name, bid amount or paper.
//
// PUBLIC (no sign-in; rate limited per address):
//   POST {action:'register', email, password, profile, invite, job, force} → a new sub sign-in
//   POST {action:'register', email, check: true} → 409 code 'exists' when the e-mail has an account, else { exists: false } (patch SUBREORDER)
//   POST {action:'invite-info', invite, job}                                → the invited email + job title
// SIGNED IN:
//   POST {action:'me'}                              → who am I (profile, role)
//   POST {action:'load', keys:[…]}                  → the records for those keys, already filtered
//   POST {action:'save', key, upsert:[…], del:[…]}  → change records in a list (users, jobs, bids …)
//   POST {action:'save', key, value}                → replace one record (plans:<job>, subdocs:<user> …)
//   POST {action:'upload', name, type, size}        → a one-time upload link into the private bucket
//   POST {action:'my-work'}                         → (sub) jobs, pay and 1099 / insurance info from the CRM
//   POST {action:'doc-expiry'}                      → (sub / supplier) patch SUBAUTO: their papers running out / expired (the banner)
//   POST {action:'crm-subs'}                        → (staff) the CRM's subcontractor list, for linking
//   POST {action:'invite-groups', op, …}            → (staff) patch INVGROUPS: saved invite groups (get / save / archive)
//   POST {action:'po-link', jobId, projectId}       → (staff) patch BIDPO: link the bid job to a CRM job (its PO); '__none' = own PO, '' = match again
//   POST {action:'po-cands', jobId, q}              → (staff) the CRM jobs to pick from
//   POST {action:'ai-plans', fileRef}               → (staff) read a plan PDF with Claude → title / scope …
//
// Data: table sp_rows (docs/subportal-setup.sql: RLS on, no rules — only this function, with the
// service key, can read it) and the private bucket subportal-files. Files leave only as signed
// links that run out after 1 hour (patch SUBSEC), and only inside records the person may see.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_KEY (already set), RESEND_API_KEY (already set; e-mail),
//      ANTHROPIC_API_KEY (already set; plan reading), optional SUBPORTAL_NOTIFY (who hears about
//      new sign-ups, default office@grayco-cs.com), SUBPORTAL_AI_MODEL, PORTAL_MAIL_OFF=1.

require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
/* the PUBLIC anon key (it is already in index.html — not a secret) */
const GC_SB_DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
/* 33.151: the bid site is bids.grayco-cs.com (BIDS_URL); the working portal (scopes, messages, pay) is
   portal.grayco-cs.com (PORTAL_BASE_URL, netlify/functions/portal-access.js). Both may call this function. */
const PORTAL_ORIGIN = (function(){ const v = String(process.env.BIDS_URL || '').trim().replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; })();
const CUSTOMER_PORTAL_ORIGIN = (function(){ const v = String(process.env.PORTAL_BASE_URL || '').trim().replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://portal.grayco-cs.com'; })();
function gcHeader(event, name){
  const h = (event && event.headers) || {};
  const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; });
  return k ? String(h[k] == null ? '' : h[k]) : '';
}
/* CORS: the CRM's own addresses (SITE_ORIGIN) and the portal's address. */
function gcCors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').concat([PORTAL_ORIGIN, CUSTOMER_PORTAL_ORIGIN])
    .map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = gcHeader(event, 'origin').replace(/\/$/, '');
  return {
    'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0],
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };
}

const crypto = require('crypto');

const BUCKET = 'subportal-files';
const MAX_FILE = 50 * 1024 * 1024;
/* patch SUBSEC: never stored for anyone to open from a signed link — web pages, scripts, programs (by name and by the type the browser says) */
const BAD_UPLOAD = /\.(html?|xhtml|shtml|svgz?|xml|xsl|js|mjs|cjs|jsx|ts|php\d?|phtml|asp|aspx|jsp|cgi|pl|py|rb|sh|bash|bat|cmd|com|exe|msi|dll|scr|ps1|psm1|vbs|vbe|wsf|wsh|hta|jar|apk|app|dmg|lnk|reg|swf)$/i;
const BAD_TYPE = /^(text\/html|application\/xhtml|image\/svg|text\/javascript|application\/(x-)?javascript|application\/x-(msdownload|sh|bat|php)|application\/java-archive)/i;
const SIGN_SECS = 3600;   /* patch SUBSEC: a file link handed out runs out in 1 hour (was 8) — the page reloads them every minute, so a removed account's old links die soon; its API calls stop at once */
const MAX_ROW = 900 * 1024;
const OFFICE = 'office@grayco-cs.com';
const OFFICE_PHONE = '901-585-0944';
const COLLECTIONS = ['users', 'jobs', 'bids', 'estimates', 'activity', 'messages', 'invites', 'links', 'questions', 'acks', 'mquotes'];   /* patch SUPPLIER: mquotes = a supplier's material quote */   /* patch SYS2: acks = a sub's "I acknowledge addendum #n" */
const KEYED = ['plans', 'subdocs', 'takeoff', 'bid-draft'];
const CLOSED = ['closed', 'won', 'lost'];
/* patch LD2: the Lead Inbox writes DRAFT bid jobs here (netlify/functions/_lib/bid-portal.js: status "draft",
   visibility "private", draft:true). A draft is for GrayCo staff only — never shown to a sub, invited or not,
   until an admin publishes it (CRM Lead Inbox "Publish to bid portal", or the same button on the job here). */
function isDraft(j){ return !!j && (j.draft === true || low(j.status) === 'draft'); }
/* patch BIDAUTO: a job the old automatic way opened (autoPrivate / openedBy 'auto') that no person put on the bid portal reads as a draft for
   every sub — unless the sub was invited to it or already bid / quoted on it (a sub who touched it keeps it) */
function autoOpened(j){ try { return require('./_lib/bid-portal.js').autoOpened(j); } catch (e) { return false; } }
function APOST(){ return require('./_lib/adminpost.js'); }   /* patch ADMINPOST */
function BKD(){ return require('./_lib/bidkinds.js'); }   /* patch BIDKINDS: commercial / residential bids, a sub's types of work */
/* patch SYS2: deleted from the CRM's 🏗 Bid portal tab (a soft delete, restorable for 30 days) — no sub sees it any more */
function isGone(j){ return !!j && (low(j.status) === 'archived' || !!j.archivedAt); }
/* patch SYS2: what a sub sees of a bid job — trade scopes of their own trades only (all of them when they gave no trade),
   published addenda without GrayCo's sending details, never the CRM's posting log */
function subJobView(j, trades, planItems){
  const v = Object.assign({}, j);
  delete v.log; delete v.tradeScopesRemoved; delete v.archivedFrom;   /* patch TRADEEDIT: removed trades' scopes are staff history */
  delete v.noPlansAt; delete v.noPlansBy; delete v.auto10; delete v.autoPublic;   /* patch PLANSPUB + BPREADY: staff only */
  delete v.scopeAsks; delete v.scopeReview;   /* patch SUBSIMPLE: staff only (who was asked about what) */
  delete v.psOffers; delete v.psOffer;   /* patch PSOFFER: an offer never rides on the job — only PSO().attach() adds THIS sub's own */
  delete v._po; delete v.poHistory; delete v.poNoMatch; delete v.poNoMatchBy; delete v.poNoMatchAt; delete v.crmProjectAuto; delete v.crmProjectAt; delete v.crmProjectBy; delete v.poAssignedAt;   /* patch BIDPO: staff only */
  delete v.nameSync; delete v.titleSetBy; delete v.titleSetVia;   /* patch BIDDUE: staff only */
  delete v.crmProjectName; delete v.crmProjectId; delete v.crmLeadId; delete v.crmEstId;   /* patch BIDNOCUST: the CRM job's own name (LEADNAME: often the customer's) and its links are staff only */
  delete v.dueNotify; delete v.dueSetBy; delete v.dueSetVia; delete v.dueAutoAt;   /* patch BIDDUE: staff only (who moved the date, the 🔔 notify mark) */
  delete v.internalNotes; delete v.crmFileRefs; delete v.ourDue; delete v.ourDueTime;   /* patch PLANREQ-F: subs see only the sub due date */ if (!v.showOwnerGc) delete v.ownerGc;   /* patch PLANREQ-E: internal notes never; the owner / GC only when GrayCo ticks "show it" */
  if (v.siteWalk && typeof v.siteWalk === 'object') v.siteWalk = pick(v.siteWalk, ['date', 'time', 'location', 'mandatory']);   /* never the RSVP list */
  /* patch BIDCONTACT (owner 12/9: "While these jobs are in bidding I don't want them calling PMs … PMs on bid jobs don't win, they're just
     assigned"): while a job is being bid, a sub gets the ESTIMATOR as the contact — never the PM's name / phone / e-mail; no estimator →
     GrayCo's office (contactOffice). Once the job is won the PM shows as before. */
  if (!pmShown(j)) {
    delete v.pmId; delete v.pmEmail; delete v.pmName; delete v.pmPending; delete v._pmName;
    if (v.contacts && typeof v.contacts === 'object') v.contacts = pick(v.contacts, ['estName', 'estPhone', 'estEmail']);
    if (!s(v.estimatorId) && !s(v.contacts && v.contacts.estName)) v.contactOffice = true;
  }
  /* patch BIDCONTACT ("changed it, still says the old one"): the contacts saved when it was posted are not the current people — a saved
     PM / estimator that is no longer the job's is dropped (the job's current PM name / e-mail stands in); read-time only, nothing rewritten */
  if (v.contacts && typeof v.contacts === 'object') {
    const c = Object.assign({}, v.contacts);
    if (s(c.pmName) && (s(j.pmName) || s(j.pmEmail)) && low(c.pmName) !== low(j.pmName) && (!s(c.pmEmail) || low(c.pmEmail) !== low(j.pmEmail))) {
      if (v.pmId !== undefined || v.pmName !== undefined) { c.pmName = s(j.pmName); c.pmEmail = low(j.pmEmail); c.pmPhone = ''; } else { delete c.pmName; delete c.pmEmail; delete c.pmPhone; } }
    if (okEmail(low(c.estEmail)) && s(j.estimatorId) && /^st_/.test(s(j.estimatorId)) && staffId(low(c.estEmail)) !== s(j.estimatorId)) { delete c.estName; delete c.estEmail; delete c.estPhone; }
    v.contacts = c;
  }
  const mine = (Array.isArray(trades) ? trades : []).map(function(x){ return low(x); }).filter(Boolean);   /* arr() keeps objects only */
  /* patch PLANDLHOT (a Septic sub on the Belltower job: "I can not get septic to load"): the job's trade names ("Septic") and the sub's master-list
     trade ("Civil & underground utilities") rarely share a word, so the filter left the sub with NO scope and its files refused (404). Only their
     trades' scopes when one matches; none matches → every trade's scope (GrayCo's own scope text, never another sub's data). */
  if (Array.isArray(v.tradeScopes) && mine.length) { const tsMine = v.tradeScopes.filter(function(ts){ const t = low(ts && ts.trade); return !t || mine.some(function(m){ return t.indexOf(m) > -1 || m.indexOf(t) > -1; }); });
    if (tsMine.some(function(ts){ return s(ts && ts.trade) && (s(ts.scope) || (Array.isArray(ts.files) && ts.files.length)); })) v.tradeScopes = tsMine; }
  if (Array.isArray(v.tradeScopes)) v.tradeScopes = v.tradeScopes.map(function(ts){ return pick(ts, ['id', 'trade', 'scope', 'files', 'closed']); })   /* patch TRADEEDIT: + closed ("Closed for new bids") · patch PLANREQ-C: + the trade's scope files */
    .filter(function(ts){ return s(ts.scope) || (Array.isArray(ts.files) && ts.files.length); });   /* patch QAA: a trade with no scope written yet is not an empty box on the sub's page (the trades are listed under "We are bidding") */
  if (Array.isArray(v.addenda)) v.addenda = v.addenda.filter(function(a){ return a && a.publishedAt; }).map(function(a){ return pick(a, ['num', 'date', 'title', 'text', 'files', 'dueFrom', 'dueTo', 'publishedAt', 'updatedAt']); });   /* patch ADDEDIT: + updatedAt ("Updated <date>"; never its history) */
  /* patch BIDVIS (owner 11/19: "just the plans, addendums and scopes"): no invitation to bid / solicitation / bid form, no bid board's page,
     unless an admin ticked "Visible to subs" (_lib/subvis.js); the Lead Inbox's source link and its notes lines with those links go too */
  const V = SV(), hidLinks = arr(v.plansLinks).filter(function(l){ return !V.visible(l, 'link'); });
  if (Array.isArray(v.plansLinks)) v.plansLinks = V.list(v.plansLinks, 'link');
  if (Array.isArray(v.plans)) v.plans = V.list(v.plans, 'plan');
  /* patch BIDFORM: the job's plan list is a copy by name — a file the plan list (plans:<job>) keeps from subs (🔒 vis / category there) goes too */
  if (Array.isArray(v.plans) && Array.isArray(planItems)) { const okN = {}, all = {}; planItems.forEach(function(f){ if (f) all[s(f.name)] = 1; }); subPlans(planItems, j).forEach(function(f){ okN[s(f.name)] = 1; });
    v.plans = v.plans.filter(function(m){ return !all[s(m && m.name)] || okN[s(m && m.name)]; }); }
  if (Array.isArray(v.specDocs)) v.specDocs = V.list(v.specDocs, 'spec');
  if (Array.isArray(v.scopeDocs)) v.scopeDocs = V.list(v.scopeDocs, 'scope');
  if (Array.isArray(v.tradeScopes)) v.tradeScopes = v.tradeScopes.map(function(ts){ return Array.isArray(ts.files) ? Object.assign({}, ts, { files: V.list(ts.files, 'scope') }) : ts; });
  if (Array.isArray(v.addenda)) v.addenda = v.addenda.map(function(a){ return Array.isArray(a.files) ? Object.assign({}, a, { files: V.list(a.files, 'addendum') }) : a; });
  if (v.notes) v.notes = V.notesFor(v.notes, hidLinks.concat(s(j.sourceLink) && !arr(v.plansLinks).some(function(l){ return s(l.url) === s(j.sourceLink); }) ? [{ url: j.sourceLink }] : []));
  delete v.sourceLink; delete v.leadInbox; delete v._estAuto;
  delete v.planRoom; delete v.planRoomSet;   /* patch BIDFORM: the 📐 plan room read (its document list — bid forms among them — and snippets) is staff only */
  try { require('./_lib/specmats.js').forSub(v, j, mine); } catch (e) { delete v.specMats; delete v.specMaterials; }   /* patch SPECMATS: the materials the plans specify, for their trades (in the scope's place when none is written) */
  /* patch BIDSITE3 (owner 11/20: "never show GrayCo pricing to subs/suppliers"): no GrayCo price / cost / margin field on a job ever leaves */
  GC_PRICE_FIELDS.forEach(function(k){ delete v[k]; }); delete v.resultMailed; delete v.dueReminderAt;
  if (v.materialList) v.materialList = noPrices(v.materialList);
  try { require('./_lib/notakeoff.js').forSub(v, j); } catch (e) {} delete v.bidItemsPosted; delete v.scopeFromBidItems;   /* patch NOTAKEOFF: a scope the CRM made never shows GrayCo's takeoff quantities to a sub */
  return noGcTakeoff(v);
}
/* patch PLANTAKEOFF (owner 12/15: "All takeoff data from our plan builder or auto estimate builder is internal"): GrayCo's own takeoff /
   auto-takeoff / estimate fields never ride on a job a sub or supplier gets (the posted scope text, files and materials list stay) */
const GC_TAKEOFF_FIELDS = ['autotakeoff', 'autoTakeoff', '_autotakeoff', 'internalMaterials', 'takeoffMaterials', 'takeoff', 'takeoffs', 'gcTakeoff', 'aiTakeoff',
  'autoEstimate', 'estimateLines', 'estimateItems', 'estLines', 'estimate', 'estimateId', 'planBuilder', 'pbPlan', 'pbPlanId', 'pbModel', 'model3d', 'quantities'];
function noGcTakeoff(v){
  if (!v || typeof v !== 'object') return v;
  GC_TAKEOFF_FIELDS.forEach(function(k){ delete v[k]; });
  if (Array.isArray(v.tradeScopes)) v.tradeScopes = v.tradeScopes.map(function(ts){ if (!ts || typeof ts !== 'object') return ts; const o = Object.assign({}, ts); GC_TAKEOFF_FIELDS.forEach(function(k){ delete o[k]; }); return o; });
  return v;
}
/* patch BIDSITE3: GrayCo's own pricing fields (an estimate's value, a budget, our bid …) — never on what a sub / supplier gets */
const GC_PRICE_FIELDS = ['estValue', 'estimatedValue', 'estimateValue', 'estimateTotal', 'budget', 'projectValue', 'contractValue', 'contractAmount', 'contract', 'ourBid', 'ourPrice', 'gcPrice', 'gcBid', 'gcBidAmount', 'totalCharge', 'totalCost', 'margin', 'markup', 'gp', 'sellPrice', 'ourTotal', 'bidTotal'];
/* a dollar amount typed into a list a sub / supplier sees ("4 RTUs @ $9,000") is taken out */
function noPrices(t){ return s(t).replace(/(@\s*)?\$\s?\d[\d,]*(\.\d+)?(\s*(ea|each|\/\s*\w+))?/gi, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '').slice(0, 20000); }
function SV(){ return require('./_lib/subvis.js'); }
function DPF(){ return require('./_lib/drivepdf.js'); }   /* patch PLANTAKEOFF: Google Drive links → PDF copies on the plan list */
function PSO(){ return require('./_lib/psoffer.js'); }   /* patch PSOFFER: GrayCo's offer to one sub for one trade */
/* patch BIDCONTACT: the job is won (the PM is the subs' contact from then on); while bidding / estimating it is not */
function pmShown(j){ const st = low(j && j.status); return st === 'won' || st === 'awarded' || st === 'active' || st === 'in progress' || !!(j && (j.wonAt || j.awardedAt)); }
/* patch BIDVIS: a job's plan files a sub may open — the admin's toggle is kept on the job's plan list (job.plans, by name) */
function subPlans(items, job){
  const meta = arr(job && job.plans);
  return arr(items).filter(function(f){
    if (f && f.drive && !DPF().srcVisible(f, job)) return false;   /* patch PLANTAKEOFF: a Drive copy only while its link is on the job and a sub's (_lib/subvis.js) */
    const m = meta.find(function(x){ return s(x.name) === s(f.name); });
    const flag = m && typeof m.subsVisible === 'boolean' ? m.subsVisible : f.subsVisible;
    return SV().visible(Object.assign({}, f, { subsVisible: flag, category: s(f.category) || s(m && m.category), vis: s(f.vis) || s(m && m.vis) }), 'plan');   /* patch BIDFORM: + 🔒 staff only (a bid form) */
  });
}
/* patch BIDFORM (owner 12/8: "only admin and estimators can see [bid forms], and PMs can see when assigned"): GrayCo staff on the bid site —
   Owners / executives / the office / estimators (gc_staff role or the CRM people list's role, never a name) see every file; anyone else
   (a PM, a superintendent …) sees a job's staff-only files only when they are on that job (its PM / estimator / poster / contact). */
function BFL(){ return require('./_lib/bidform.js'); }
async function planItemsFor(ids){ const out = {}; if (!ids.length) return out; try { (await listRows([eq('collection', 'plans'), inList('id', ids)])).forEach(function(r){ out[s(r.id)] = arr(r.data && r.data.items); }); } catch (e) {} return out; }
async function staffRolesOf(who, ctx){
  if (ctx && ctx.bfRoles) return ctx.bfRoles;
  const u = (await crmUsers().catch(function(){ return []; })).find(function(x){ return x && low(x.email) === low(who.email); }) || null;
  const r = BFL().rolesOf(s(who.staff && who.staff.role), u);
  if (ctx) ctx.bfRoles = r;
  return r;
}
function onJob(job, email){
  const e = low(email), c = (job && job.contacts) || {};
  return !!e && [job && job.pmEmail, job && job.postedBy, job && job.estimatorEmail, job && job.createdBy, c.pmEmail, c.estEmail, job && job.pmPending && job.pmPending.email].some(function(x){ return low(x) === e; });
}
async function staffSeesForms(who, job, ctx){
  if (!who || !who.isAdmin) return false;
  const r = await staffRolesOf(who, ctx);
  return BFL().staffMaySee(Object.assign({}, r, { assigned: onJob(job, who.email) }));
}
/* a job's files without the staff-only ones (what a sub — or staff not on that job — gets) */
function noStaffFiles(j){
  const B = BFL(), v = Object.assign({}, j);
  if (Array.isArray(v.plans)) v.plans = v.plans.filter(function(f){ return !B.staffOnly(f, 'plan'); });
  if (Array.isArray(v.specDocs)) v.specDocs = v.specDocs.filter(function(f){ return !B.staffOnly(f, 'spec'); });
  if (Array.isArray(v.scopeDocs)) v.scopeDocs = v.scopeDocs.filter(function(f){ return !B.staffOnly(f, 'scope'); });
  if (Array.isArray(v.tradeScopes)) v.tradeScopes = v.tradeScopes.map(function(ts){ return ts && Array.isArray(ts.files) ? Object.assign({}, ts, { files: ts.files.filter(function(f){ return !B.staffOnly(f, 'scope'); }) }) : ts; });
  if (Array.isArray(v.addenda)) v.addenda = v.addenda.map(function(a){ return a && Array.isArray(a.files) ? Object.assign({}, a, { files: a.files.filter(function(f){ return !B.staffOnly(f, 'addendum'); }) }) : a; });
  if (Array.isArray(v.plansLinks)) v.plansLinks = v.plansLinks.filter(function(l){ return !B.staffOnly(l, 'link'); });
  return v;
}
/* patch BIDFORM: a save by someone who was given the list without its staff-only files puts those files back (archive, never purge) */
function keepStaffItems(list, old, kind, job){
  const B = BFL(), meta = arr(job && job.plans), have = {}; arr(list).forEach(function(f){ if (f) have[s(f.fileRef) || 'n:' + s(f.name)] = 1; });
  const back = arr(old).filter(function(f){ if (!f || have[s(f.fileRef) || 'n:' + s(f.name)]) return false; const m = meta.find(function(x){ return s(x.name) === s(f.name); }) || {};
    return B.staffOnly(Object.assign({}, f, { category: s(f.category) || s(m.category), vis: s(f.vis) || s(m.vis) }), kind); });
  return arr(list).concat(back);
}
function keepStaffJobFiles(rec, old){
  if (Array.isArray(old.plans)) rec.plans = keepStaffItems(rec.plans, old.plans, 'plan', old);
  if (Array.isArray(old.specDocs) && Array.isArray(rec.specDocs)) rec.specDocs = keepStaffItems(rec.specDocs, old.specDocs, 'spec', null);
  if (Array.isArray(old.scopeDocs) && Array.isArray(rec.scopeDocs)) rec.scopeDocs = keepStaffItems(rec.scopeDocs, old.scopeDocs, 'scope', null);
  arr(old.tradeScopes).forEach(function(ots){ const ts = arr(rec.tradeScopes).find(function(x){ return x && s(x.id) === s(ots.id); }); if (ts) ts.files = keepStaffItems(ts.files, ots.files, 'scope', null); });
  arr(old.addenda).forEach(function(oa){ const a = arr(rec.addenda).find(function(x){ return x && Number(x.num) === Number(oa.num); }); if (a) a.files = keepStaffItems(a.files, oa.files, 'addendum', null); });
  if (Array.isArray(old.plansLinks) && Array.isArray(rec.plansLinks)) rec.plansLinks = keepStaffItems(rec.plansLinks, old.plansLinks, 'link', null);
}
function planItemsNoStaff(items, job){ const meta = arr(job && job.plans); return arr(items).filter(function(f){ const m = meta.find(function(x){ return s(x.name) === s(f && f.name); }); return f && !BFL().staffOnly(Object.assign({}, f, { category: s(f.category) || s(m && m.category), vis: s(f.vis) || s(m && m.vis) }), 'plan'); }); }
/* patch BIDFORM: a direct "give me this file's link" — only a file the person may open; anything else (a bid form to a sub) is 404 */
/* patch AUTOTAKEOFF: what GrayCo chose to share from a job's auto takeoff — each answer is BUILT from an allow-list in
   _lib/autotakeoff.js / autotakeoff-core.js (never an internal object with fields taken out):
     shared-takeoff  (supplier) → an APPROVED material list GrayCo shared, quantities / items / units / sheet refs + the notice
     shared-model3d  (sub)      → the view-only 3D model, when "Show 3D model to subs" lets this sub see it (invited / bidding) */
async function atShared(who, body, action, t){   /* t: tests only — { scope, deps } */
  const AT = require('./_lib/autotakeoff.js'), jobId = s(body && body.jobId), td = (t && t.deps) || null;
  const no = function(code, msg){ const e = new Error(msg); e.status = code; return e; };
  if (who.isAdmin || !who.isSub || !okId(jobId)) throw no(403, 'Not shared with you.');
  const sc = t && t.scope ? t.scope : await subScope(who), row = sc.jobs[jobId];
  if (!row) throw no(404, 'Not shared with you.');
  const job = row.data || {}, crm = s(job.crmLeadId) || s(job.crmProjectId);
  if (!crm) throw no(404, 'Not shared with you.');
  if (action === 'shared-takeoff') {
    if (!who.isSupplier) throw no(403, 'Takeoffs are shared with suppliers only.');
    const r = await AT.supplierTakeoff(td, who, crm, body.ack === true);
    if (!r.ok) throw no(r.code || 404, r.error || 'Not shared.');
    return r;
  }
  if (who.isSupplier) throw no(403, 'Not shared with you.');
  const invited = arr(sc.invites).some(function(r){ return r.job_id === jobId; }) || arr(sc.myBids).some(function(r){ return r.job_id === jobId; });
  const r = await AT.subModel(td, who, crm, invited);
  if (!r.ok) throw no(r.code || 403, r.error || 'Not shared with you.');
  if (body && body.probe === true) return { ok: true, shared: true };   /* patch AUTOTAKEOFF: the bid app's "🧊 3D model" button asks first, without the model */
  return r;
}

/* patch PLANTAKEOFF (owner 12/15: "Subs can also download any scope we have made"): every scope GrayCo made that THIS sub may see on a job —
   the job scope, each trade's scope (their trades — subJobView's rule; suppliers: supplierJobView), the scope documents — as PDFs (all in one +
   one per trade, made here from GrayCo's own scope text with any $ amount taken out) and the original scope files (each opened through
   file-url, which checks it again). Built from what the sub's own job view already holds: never a bid form, a staff-only file, a price or
   another sub's anything. Owner 12/15: "All takeoff data from our plan builder or auto estimate builder is internal" — the scope TEXT and the
   scope FILES GrayCo posted only: GrayCo's takeoff / auto-takeoff / estimate fields are stripped first, a takeoff / PlanBuilder / material-list
   file is never in it, and a quantity with a takeoff unit typed into the text ("1,250 SF", "Qty: 12") is taken out like a price. */
function noQty(t){ return s(t).replace(/\b(qty|quantity)\s*[:=]?\s*\d[\d,]*(\.\d+)?/gi, '').replace(/\b\d[\d,]*(\.\d+)?\s*(sq\.?\s*ft|square\s+feet|sf|lin\.?\s*ft|linear\s+feet|lf|sy|cy|squares?|sq|ea|each|pcs?)\b\.?/gi, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, ''); }
const TAKEOFFISH = /takeoff|take-off|plan\s*builder|auto.?estimate|auto.?takeoff|material\s*list|quantit(y|ies)\s*(sheet|report)|estimate\s*(lines|detail|breakdown)/i;
async function scopePack(who, body, ctx){
  const jobId = s(body.jobId); if (!okId(jobId)) throw Fail(404, 'No such job.');
  let v;
  const ATS = function(j){ try { return require('../../autotakeoff-core.js').stripInternal(j); } catch (e) { return j; } };   /* GrayCo's takeoff data never */
  if (who.isAdmin) { const jr = await getRow('jobs', jobId); if (!jr) throw Fail(404, 'No such job.'); v = subJobView(ATS(noStaffFiles(jr.data)), []); }
  else {
    needSub(who, true);
    const sc = ctx.scope || (ctx.scope = await subScope(who)); if (!sc.jobs[jobId]) throw Fail(404, 'No such job.');
    const j = sc.jobs[jobId].data, tr = who.profile && Array.isArray(who.profile.trades) ? who.profile.trades : [];
    const myTr = arr(sc.invites).filter(function(r){ return s(r.job_id) === jobId && r.data && !r.data.archivedAt; }).reduce(function(a, r){ return a.concat(Array.isArray(r.data.trades) ? r.data.trades.map(s) : []); }, []);
    v = who.isSupplier ? supplierJobView(ATS(j)) : subJobView(ATS(j), tr.concat(myTr));
  }
  const V = SV(), B = BFL(), okF = function(f){ return f && s(f.fileRef) && V.visible(f, 'scope') && !B.staffOnly(f, 'scope') && !TAKEOFFISH.test(s(f.name) + ' ' + s(f.category) + ' ' + s(f.kind)); };
  const fileOf = function(f){ return { name: s(f.name).slice(0, 200), fileRef: s(f.fileRef), size: Number(f.size) || 0 }; };
  const title = s(v.title || v.name || v.jobName) || 'Bid job';
  const trades = arr(v.tradeScopes).filter(function(ts){ return s(ts.scope) || arr(ts.files).some(okF); }).map(function(ts){ return { trade: s(ts.trade) || 'Scope', text: noQty(noPrices(ts.scope)), files: arr(ts.files).filter(okF).map(fileOf) }; });
  const jobScope = noQty(noPrices(v.scope)), docs = arr(v.scopeDocs).filter(okF).map(fileOf);
  let SMP = { forTrade: function(){ return []; }, extra: [] }; try { SMP = require('./_lib/specmats.js').packOf(v); } catch (e) {}   /* patch SPECMATS: their trade's specified materials (in the scope's place when none is written) */
  SMP.extra.forEach(function(x){ trades.push(x); });
  const PM = require('../../planmeasure-core.js'), day = new Date().toISOString().slice(0, 10);
  const lines = function(list, withJob){ const L = [['B', 'Scope of work — ' + title], ['', 'From GrayCo Construction Services · ' + day]];
    if (withJob && jobScope) { L.push(['', '']); L.push(['B', 'Job scope']); jobScope.split('\n').forEach(function(x){ L.push(['', x]); }); }
    list.forEach(function(ts){ L.push(['', '']); L.push(['B', ts.trade]); if (!ts.mats) (ts.text || '(see the attached scope file)').split('\n').forEach(function(x){ L.push(['', x]); }); (ts.mats || SMP.forTrade(ts.trade)).forEach(function(x){ L.push(x); }); if (ts.files.length) L.push(['', 'Files: ' + ts.files.map(function(f){ return f.name; }).join(', ')]); });
    if (withJob && docs.length) { L.push(['', '']); L.push(['B', 'Scope documents']); docs.forEach(function(f){ L.push(['', f.name]); }); }
    return L; };
  const b64 = function(t){ return Buffer.from(t, 'latin1').toString('base64'); }, safeN = function(t){ return s(t).replace(/[^\w .-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'scope'; };
  const pdfs = [];
  if (jobScope || trades.length) pdfs.push({ name: 'Scopes - ' + safeN(title) + '.pdf', label: 'all', pdf: b64(PM.makePdf(lines(trades, true))) });
  if (trades.length > 1) trades.forEach(function(ts){ pdfs.push({ name: 'Scope - ' + safeN(ts.trade) + ' - ' + safeN(title) + '.pdf', label: ts.trade, pdf: b64(PM.makePdf(lines([ts], false))) }); });
  return { ok: true, jobId: jobId, title: title, jobScope: jobScope, trades: trades.map(function(ts){ return { trade: ts.trade, text: ts.text, files: ts.files, materials: (ts.mats || SMP.forTrade(ts.trade)).filter(function(x){ return !x[0]; }).map(function(x){ return x[1]; }) }; }), docs: docs, pdfs: pdfs };
}
/* patch STAFFDL (owner 12/21: "I am the admin, admin, PM and estimators can open their stuff"): a file attached to a ROW on the job — a
   supplier's material quote, a sub's bid, a message, a question, a request — or a sub's paper. fileUrl's list only knew the job's own files,
   so staff tapping "📎 <file>" under a quote got 404. Staff (by role — every GrayCo account the bid site shows these rows to) open any of them
   on the job; a sub / supplier only its OWN rows on that job (their bid, quote, thread, question …), the answered public Q&A files every
   bidder sees (bid forms kept back) and its own papers — never another sub's file, never a staff-only file. */
const STAFF_MISSING = 'This file is missing from storage — re-upload it on this job.';
const RF_STAFF = ['bids', 'mquotes', 'messages', 'questions', 'acks', 'planreqs', 'matreqs', 'intents', 'estimates', 'activity'];
const RF_SUB = ['bids', 'mquotes', 'messages', 'questions', 'acks', 'matreqs'];
async function rowFile(who, jobId, ref){
  const find = function(rows){ let hit = null; arr(rows).forEach(function(r){ if (!hit && r) walkFiles(r.data, function(o){ if (!hit && s(o.fileRef) === ref) hit = o; }); }); return hit; };
  const owner = (/^u\/([A-Za-z0-9_.:-]+)\//.exec(ref) || [])[1] || '';
  const paper = async function(uid){ const d = uid ? await getRow('subdocs', uid).catch(function(){ return null; }) : null; return find(d ? [d] : []); };
  if (who.isAdmin) return find(await listRows([inList('collection', RF_STAFF), eq('job_id', jobId)])) || (owner ? await paper(owner) : null);
  const me = s(who.profile && who.profile.id); if (!me) return null;
  const hit = find((await listRows([inList('collection', RF_SUB), eq('job_id', jobId), eq('user_id', me)])).map(function(r){   /* their own question: a bid form on GrayCo's answer stays GrayCo's */
    return r.collection === 'questions' && r.data ? { data: { attachments: r.data.attachments, answerAttachments: BFL().forSubs(arr(r.data.answerAttachments), '') } } : r; }));
  if (hit) return hit;
  const pub = (await listRows([eq('collection', 'questions'), eq('job_id', jobId)])).filter(function(r){ return r.data && r.data.visibility === 'public' && s(r.data.answer); })
    .map(function(r){ return { data: BFL().forSubs(arr(r.data.answerAttachments), '') }; });
  return find(pub) || (owner === me ? await paper(me) : null);
}
async function fileUrl(who, body, ctx){
  const jobId = s(body.jobId), ref = s(body.fileRef);
  if (!okId(jobId) || !ref || /\.\./.test(ref)) throw Fail(404, 'No such file.');
  let job = null, items = [];
  if (who.isAdmin) { const jr = await getRow('jobs', jobId); if (!jr) throw Fail(404, 'No such file.'); job = jr.data; items = await plansOf(jobId); }
  else {
    needSub(who, true);
    const sc = ctx.scope || (ctx.scope = await subScope(who));
    if (!sc.jobs[jobId]) throw Fail(404, 'No such file.');
    job = sc.jobs[jobId].data;
  }
  let list;
  if (who.isAdmin) list = (await staffSeesForms(who, job, ctx)) ? BFL().filesOf(job, items).map(function(x){ return x.f; }) : BFL().filesOf(noStaffFiles(job), planItemsNoStaff(items, job)).filter(function(x){ return !BFL().staffOnly(x.f, x.kind); }).map(function(x){ return x.f; });
  else { const tr = who.profile && Array.isArray(who.profile.trades) ? who.profile.trades : []; const v = who.isSupplier ? supplierJobView(job) : subJobView(job, tr);
    list = subPlans(await plansOf(jobId), job).concat(BFL().filesOf(Object.assign({}, v, { plans: [] }), []).map(function(x){ return x.f; })); }
  const f = list.find(function(x){ return x && s(x.fileRef) === ref; }) || await rowFile(who, jobId, ref);   /* patch STAFFDL */
  if (!f) throw Fail(404, 'No such file.');
  /* patch PLANDL: is the file really in the store, what is it? (first 16 bytes: its size, stored type and real kind) → the download
     name always ends in the real extension, the type is a real MIME type, and a missing / empty file says so (410) instead of
     handing out a link that downloads an error page under the plan's name. A fresh link on every click (the bid app asks each time). */
  let pr = await probeFile(ref);
  if (pr.missing) pr = await planBack(f, ref, items, jobId);   /* patch PLANHEAL: look for the same file where we keep it, put it back, open it */
  if (pr.missing) throw Fail(410, who.isAdmin ? STAFF_MISSING : PDL().MISSING);   /* patch STAFFDL: staff are told to re-upload */
  const one = { name: s(f.name) || s(f.fileName), type: s(f.type), fileRef: ref };
  await signAll(one);
  if (!/^https:\/\//.test(s(one.dataUrl))) throw Fail(404, 'No such file.');
  const ext = PDL().extOf(one.name) && PDL().TYPES[PDL().extOf(one.name)] ? '' : (PDL().refExt(ref) || PDL().extFromType(one.type) || pr.sniff || PDL().extFromType(pr.type));
  const name = PDL().fixName(one.name, ext ? 'x.' + ext : ref, one.type), type = PDL().fixType(pr.sniff ? PDL().TYPES[pr.sniff] : one.type, name, ref);
  const dl = one.dataUrl + (/\?/.test(one.dataUrl) ? '&' : '?') + 'download=' + encodeURIComponent(name);
  /* the file store serves the type it was saved with — when that is not the real type, "Open" also gets the attachment link (a browser
     would otherwise save it under the store's name with no extension) */
  const inlineOk = !!pr.type && PDL().validMime(pr.type) && s(pr.type).split(';')[0].toLowerCase() === type;
  /* patch PDFOPEN: url opens (the file store shows a PDF inline); downloadUrl is the same signed link served as an attachment */
  return { ok: true, file: { name: name, type: type, size: pr.size || Number(f.size) || 0, url: inlineOk ? one.dataUrl : dl, downloadUrl: dl, inline: inlineOk, expiresIn: SIGN_SECS } };
}
/* patch DLFIX-DRIVE (owner 12/16): a Drive plan link a sub tapped — { open } when anyone-with-the-link can open it (marked public ✓ by the
   office / an admin, or a live check without a Google sign-in finds it open — then it is marked and its 🔗 card closes); else { open: false }
   and the bid site's own PDF copy of it when there is one (_lib/drivepdf.js), so the sub never meets Google's sign-in wall. Only a link on
   the sub's own view of a job they may open; GrayCo staff: always { open } (they sign in to Google). */
async function linkState(who, body, ctx){
  const jobId = s(body.jobId), url = s(body.url);
  if (!okId(jobId) || !/^https:\/\//.test(url)) throw Fail(404, 'No such link.');
  const DPUB = require('./_lib/drivepublic.js');
  if (!DPUB.isDrive(url)) return { ok: true, open: true };
  if (who.isAdmin) return { ok: true, open: true };
  needSub(who, true);
  const sc = ctx.scope || (ctx.scope = await subScope(who)); if (!sc.jobs[jobId]) throw Fail(404, 'No such link.');
  const job = sc.jobs[jobId].data, tr = who.profile && Array.isArray(who.profile.trades) ? who.profile.trades : [];
  const v = who.isSupplier ? supplierJobView(job) : subJobView(job, tr);
  if (!arr(v.plansLinks).some(function(l){ return s(l && l.url) === url; })) throw Fail(404, 'No such link.');
  if (await DPUB.isPublic(url).catch(function(){ return false; })) return { ok: true, open: true };
  const fid = require('./_lib/driveopen.js').fileIdOf(url);
  let copy = null;
  try { const it = subPlans(await plansOf(jobId), job).find(function(f){ return f && f.drive && s(f.drive.srcId) === s(fid) && s(f.fileRef); }); if (it) copy = { name: s(it.name).slice(0, 200), fileRef: s(it.fileRef) }; } catch (e) { copy = null; }
  const ck = await Promise.race([DPUB.check(url), new Promise(function(r){ setTimeout(function(){ r({ open: null, why: 'slow' }); }, 4000); })]);
  if (ck.open === true) {
    try { await DPUB.D.ledgerPut({ key: DPUB.keyOf(url), url: url, state: 'public', at: new Date().toISOString(), by: 'link check' }); await DPUB.D.resolve(DPUB.keyOf(url), 'opens for anyone with the link (checked)', 'GrayCo'); } catch (e) {}
    return { ok: true, open: true };
  }
  if (ck.open === null && !copy) return { ok: true, open: true, unsure: true };   /* could not tell (Google slow): let them try the link itself */
  return { ok: true, open: false, shared: false, copy: copy };
}
function PDL(){ return require('./_lib/plandl.js'); }
/* patch PLANHEAL (owner 12/23: "files shouldn't be missing"): asked once more (a slow store is not a lost file), then _lib/planheal.js */
async function planBack(f, ref, items, jobId){
  let pr = await probeFile(ref); if (!pr.missing) return pr;
  const list = items && items.length ? items : await plansOf(jobId).catch(function(){ return []; }), it = list.find(function(x){ return x && s(x.fileRef) === ref; }) || f;
  const get = async function(b, path){ const r = await fetch(sbUrl() + '/storage/v1/object/' + b + '/' + s(path).split('/').map(encodeURIComponent).join('/'), { headers: H() }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; };
  let h = null;
  try { h = await require('./_lib/planheal.js').heal(Object.assign({}, it, { fileRef: ref }), { BUCKET: BUCKET, items: list, get: get, unzip: unzip,
    put: function(path, buf, type){ return storagePut(path, buf, type); }, has: async function(path){ return !(await probeFile(path)).missing; },
    plans: async function(){ return (await listRows([eq('collection', 'plans')])).map(function(r){ return r.data; }); },
    list: async function(b, prefix, search){ const r = await fetch(sbUrl() + '/storage/v1/object/list/' + b, { method: 'POST', headers: H(), body: JSON.stringify({ prefix: prefix, search: search, limit: 50, offset: 0 }) }); return r.ok ? arr(await r.json()).map(function(x){ return s(x && x.name); }) : []; } }); } catch (e) { h = null; }
  try { console.log('[plan file] ' + (h && h.ok ? 'was not in the store, put back from ' + h.from + (h.also ? ' (+' + h.also + ' more)' : '') : 'not in the store and no other copy') + ' job ' + s(jobId).slice(0, 40)); } catch (e) {}
  return h && h.ok ? await probeFile(ref) : pr;
}
/* patch PLANDL: the first bytes of a stored file (bucket subportal-files) — { missing, size, type, sniff } */
async function probeFile(ref){
  let r = null;
  try { r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + s(ref).split('/').map(encodeURIComponent).join('/'), { headers: H({ Range: 'bytes=0-15' }) }); } catch (e) { return { missing: false, size: 0, type: '', sniff: '' }; }   /* the store unreachable: not "missing" */
  if (r.status === 404) return { missing: true };
  if (r.status === 400) { let j = null; try { j = await r.json(); } catch (e) { j = null; } return /404|not.?found/i.test(s(j && (j.statusCode + ' ' + j.error + ' ' + j.message))) ? { missing: true } : { missing: false, size: 0, type: '', sniff: '' }; }   /* the file store answers a missing object 400 { statusCode: '404' } */
  if (!r.ok) return { missing: false, size: 0, type: '', sniff: '' };
  let b = null; try { b = Buffer.from(await r.arrayBuffer()); } catch (e) { b = Buffer.alloc(0); }
  const cr = /\/(\d+)\s*$/.exec(s(r.headers.get('content-range'))), size = cr ? Number(cr[1]) : Number(r.headers.get('content-length')) || b.length;
  if (!size || !b.length) return { missing: true };
  return { missing: false, size: size, type: s(r.headers.get('content-type')), sniff: PDL().sniffExt(b) };
}
/* patch SCHEDPLUS (owner 12/11: "if we turn it on but default it off on their profiles on bid portal"): the sub's own "Text me schedule
   reminders" switch is copied to the sub-text settings (gc_sub_texts subs[<CRM sub id>].self) for the linked CRM sub record; the clock
   (_lib/subtxt.js due) texts only when the staff switch AND this one are on. Nothing is sent from here. */
async function stSelfMirror(x){
  if (!x || !s(x.crm)) return false;
  try {
    const U = require('./_lib/subtxt.js');
    await require('./bid-inbox.js')._lib.kvCas(U.SETTINGS_KEY, function(v){ const set = U.settings(v), cur = set.subs[x.crm] || { on: false, phone: '' }; const nx = Object.assign({}, cur, { selfAt: x.at }); if (x.on === true) nx.self = true; else delete nx.self; set.subs[x.crm] = nx; return set; });
    return true;
  } catch (e) { return false; }
}
// What a subcontractor may change on their own profile. Never role, approval, e-mail or the CRM link.
const SUB_PROFILE_FIELDS = ['name', 'phone', 'contactTitle', 'company', 'dbaName', 'businessAddress', 'businessCity',
  'businessState', 'businessZip', 'website', 'yearsInBusiness', 'numEmployees', 'unionAffiliation', 'serviceArea',
  'licenseNumbers', 'einLast4', 'trades', 'suggestPasswordChange', 'lang',
  'description', 'prices', 'deliveryFee', 'minOrder', 'spBannerOffAt',
  'serviceAreas', 'travelMiles', 'travelFrom', 'services', 'workTypes', 'schedTextsOn'];   /* patch SCHEDPLUS: + schedTextsOn — "Text me schedule reminders" (default off) */   /* patch BIDKINDS: + workTypes (cleaned on save) */   /* patch SUBTRADES: the service-area picker + the services tags (cleaned by stApply) */   /* patch SUBPRICE: what they do + their prices (checked by _lib/subprice.js before saving) */
/* patch SUBPRICE: the parts of a profile only the sub writes; staff saves keep them, and only staff by role (Owners / executives / office /
   estimators / PMs) get the prices */
const SP_FIELDS = ['description', 'prices', 'pricesUpdatedAt', 'deliveryFee', 'minOrder', 'spBannerOffAt'];
const SP_PRICE_FIELDS = ['prices', 'pricesUpdatedAt', 'deliveryFee', 'minOrder'];
function SP(){ return require('./_lib/subprice.js'); }
async function spMay(who, ctx){
  if (!who || !who.isAdmin) return false;
  if (ctx && ctx.spMay !== undefined) return ctx.spMay;
  let ok = false;
  try {
    ok = SP().mayFromRoles(await staffRolesOf(who, ctx));
    if (!ok) { const u = (await crmUsers().catch(function(){ return []; })).find(function(x){ return x && low(x.email) === low(who.email); }) || {};
      const p = require('./_lib/myscope.js').person(u, { email: low(who.email), role: s(who.staff && who.staff.role) }, (process.env.OWNER_EMAILS || '').split(','));
      ok = SP().mayFromRoles({ preset: s(p && p.preset) }); }
  } catch (e) { ok = false; }
  if (ctx) ctx.spMay = ok;
  return ok;
}
function spStrip(u){ if (!u || (u.role !== 'sub' && u.role !== 'supplier')) return u; const o = Object.assign({}, u); SP_PRICE_FIELDS.forEach(function(k){ delete o[k]; }); return o; }
/* an old price (changed / removed) → sp_rows "subprice-hist" (the profile's id): archived, never purged */
async function spArchive(id, items, by){
  if (!items || !items.length) return;
  const old = await getRow('subprice-hist', id);
  const list = arr(old && old.data && old.data.items).concat(items);
  await upsertRows([{ collection: 'subprice-hist', id: id, user_id: id, data: { items: list } }], by || 'subprice');
}
// What a sub sees of a pre-bid question (never another sub's name or company).
const QUESTION_FIELDS = ['id', 'jobId', 'body', 'attachments', 'at', 'answer', 'answerAttachments', 'answeredAt', 'visibility', 'num'];
// What a subcontractor sees of a GrayCo person (the PM / estimator on a job).
const STAFF_PUBLIC_FIELDS = ['id', 'name', 'email', 'phone', 'title', 'role', 'company'];
// Phone and title for the shared office mailbox (a role mailbox, the company office line). Every person (owners, PMs,
// APMs, supers) gets theirs from the CRM's people list (knownStaff) — patch PMG / NONAMES: no person is listed here, so a
// person who leaves (deactivated in the people list) is never shown to a sub again.
const KNOWN_STAFF = {
  'office@grayco-cs.com': { name: 'GrayCo Office', phone: '901-585-0944', title: 'Office' }
};

/* ── small helpers ─────────────────────────────────────────────────────────── */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = parseFloat(String(v).replace(/[$,\s]/g, ''));
  return isFinite(n) ? n : 0;
}
function arr(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } }
  return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : [];
}
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200; }
function okId(v){ return typeof v === 'string' && v.length >= 1 && v.length <= 120 && !/[\/\s]/.test(v); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
function pick(o, fields){ const out = {}; fields.forEach(function(f){ if (o && o[f] !== undefined) out[f] = o[f]; }); return out; }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function anonKey(){ return process.env.SUPABASE_ANON_KEY || GC_SB_DEFAULT_ANON; }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(extra){ const k = svcKey(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function Fail(status, message){ const e = new Error(message); e.status = status; return e; }
/* patch BPREADY + PLANSPUB (owner 12/28: "9 needs approval for portal to admin" · "It can only be public if there are plans"): the bid site's own save.
   A job going ON the portal for a lead we are bidding, by somebody who is not an Owner / Admin → the filled-in card for the admins; a new job is kept
   as a hidden draft with its plans. 🌐 public without working plans → refused; a new job (or one back from archived) stays 🔒 private instead. */
/* what is refused is only the step onto the portal / to the public: whatever else the person changed, on this job and on the others in the same
   save, is saved, and then they are told why (→ the error the save answers with). */
const PORTAL_STATE = ['status', 'visibility', 'draft', 'publishedAt', 'publishedBy', 'postedAt', 'postedBy', 'adminPost', 'adminPostAt', 'openedPrivateAt', 'openedBy', 'personOpenedAt', 'personOpenedBy', 'madePublicAt', 'archivedAt', 'archivedBy', 'archivedReason', 'autoPrivate', 'priority', 'log'];
async function bidGate(who, rows, existing, notes){
  let say = null; const drop = [], hush = function(id, all){ for (let i = notes.length - 1; i >= 0; i--) { const n = notes[i], j = s(n.jobId || (n.job && n.job.id)); if (j === s(id) && (all || /^(admin-post|auto-invite|job-assigned)$/.test(n.kind))) notes.splice(i, 1); } };   /* it did not go on: nobody is told it did */
  const BR = require('./_lib/bidready.js'), PP = require('./_lib/planspub.js'), pn = { email: who.email, name: s(who.profile && who.profile.name) || who.email };
  for (const row of rows) {
    const rec = row.data, old = rec && existing[rec.id] && existing[rec.id].data; if (!rec) continue; const knew = !!s(rec.noPlansAt);   /* this page has already seen that it has no plans */
    ['noPlansAt', 'noPlansBy', 'auto10', 'autoPublic'].forEach(function(k){ if (old && old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });   /* the server's own marks */
    if (old && s(old.visibility) !== s(rec.visibility)) delete rec.autoPublic;   /* a person decided */
    if (!APOST().onPortal(rec)) continue;
    if (!APOST().onPortal(old) && !(old && isGone(old) && BR.wasPut(old))) {   /* taken off after a person had put it on → back is fine; never put on by a person → an admin's approval */
      const g = await BR.mayOpen(pn, old, { leadId: s(rec.crmLeadId), pid: s(rec.crmProjectId), inboxItem: s(rec.leadInbox && rec.leadInbox.id) }, BR.jobValues(rec), { before: async function(lead){ if (old) return;
        const d = Object.assign({}, rec, { status: 'draft', visibility: 'private', draft: true, crmLeadId: s(rec.crmLeadId) || lead }); ['publishedAt', 'publishedBy', 'postedAt', 'postedBy', 'adminPost', 'adminPostAt', 'openedPrivateAt', 'openedBy', 'personOpenedAt', 'personOpenedBy'].forEach(function(k){ delete d[k]; });
        await upsertRows([rowFor('jobs', d)], who.email); } });
      if (g) { const e = Fail(g.code, g.error); e.extra = Object.assign({}, g.toAdmin ? { toAdmin: g.toAdmin } : {}, g.prio10 ? { prio10: g.prio10 } : {}); say = say || e; hush(rec.id, !old);
        if (!old) { drop.push(row); continue; } PORTAL_STATE.forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; }); continue; }
    }
    if (!PP.isPub(rec) || PP.isPub(old)) continue;
    const r = await PP.check(rec); if (r.state === 'ok') { PP.unmark(rec); continue; }
    if (old && !isGone(old) && (knew || !s(old.noPlansAt))) { const n = PP.no(r, null), e = Fail(n.code, n.error); e.extra = n.noPlans ? { noPlans: n.noPlans } : { plansUnsure: true }; say = say || e; rec.visibility = 'private'; if (old.madePublicAt === undefined) delete rec.madePublicAt; if (r.state === 'none') PP.mark(rec, who, new Date().toISOString()); continue; }
    rec.visibility = 'private'; delete rec.madePublicAt; if (r.state === 'none') PP.mark(rec, who, new Date().toISOString());
    rec.log = arr(rec.log).concat([{ at: new Date().toISOString(), by: who.email, what: '🔒 Kept private: ' + (r.state === 'none' ? 'no working plans on it (' + r.why + ')' : 'the plans could not be checked just now') }]).slice(-200);
  }
  drop.forEach(function(x){ rows.splice(rows.indexOf(x), 1); });
  return say;
}
function mailOff(){ return process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true'; }

/* ── sp_rows ───────────────────────────────────────────────────────────────── */
// filters: PostgREST query parts, e.g. ['collection=eq.bids', 'user_id=eq.u_1']
let LOAD_MEMO = null;   /* patch LOAD504: within one bid-site load the same list is read from the database once (any write clears it) */
async function listRows(filters){
  if (!LOAD_MEMO) return listRows0(filters);
  const k = filters.join('&');
  if (!LOAD_MEMO.has(k)) LOAD_MEMO.set(k, listRows0(filters).catch(function(e){ if (LOAD_MEMO) LOAD_MEMO.delete(k); throw e; }));
  return structuredClone(await LOAD_MEMO.get(k));
}
async function listRows0(filters){
  const out = [];
  const q = sbUrl() + '/rest/v1/sp_rows?select=key,collection,id,job_id,user_id,email,data&order=key.asc&' + filters.join('&');
  for (let from = 0; from < 100000; from += 1000) {
    const r = await fetch(q, { headers: H({ Range: from + '-' + (from + 999), 'Range-Unit': 'items' }) });
    if (r.status === 404) throw Fail(503, 'The portal is not set up in the database yet (run docs/subportal-setup.sql).');
    if (!r.ok && r.status !== 206) {
      const t = await r.text();
      if (/sp_rows/.test(t) && /does not exist|schema cache/.test(t)) throw Fail(503, 'The portal is not set up in the database yet (run docs/subportal-setup.sql).');
      throw Fail(502, 'Database read failed (' + r.status + ').');
    }
    const rows = await r.json();
    out.push.apply(out, Array.isArray(rows) ? rows : []);
    if (!Array.isArray(rows) || rows.length < 1000) break;
  }
  return out;
}
function PSUBS(){ return require('./_lib/portalsubs.js'); }   /* patch PORTALSUBS: mark() never throws */
function eq(col, v){ return col + '=eq.' + encodeURIComponent(v); }
function inList(col, vals){ return col + '=in.(' + vals.map(function(v){ return '"' + String(v).replace(/"/g, '') + '"'; }).join(',') + ')'; }
/* the papers a sub must have on file to bid: W-9, general liability, workers' comp — on file and not expired → '' or the reason */
const REQUIRED_PAPERS = [['w9', 'W-9'], ['insurance_general', 'general liability insurance certificate'], ['insurance_workers_comp', "workers' comp insurance certificate"]];
/* patch PAPERS1 (owner 11/20: "papers from portal for insurance etc go directly into crm too"): the CRM sub record is the single source of truth.
   The bid site's My Documents shows (and the bid check counts) each W-9 / GL / WC / license the CRM has on file when it is newer than the
   bid site's own copy — sent from portal.grayco-cs.com, dropped in by the office, or one from here already filed. Read-only here ("On file
   with GrayCo"); never saved back into subdocs. */
const CRM_PAPER = [['w9', 'w9', 'w9', ''], ['insurance_general', 'coi', 'coi', 'insExp'], ['insurance_workers_comp', 'wc', 'wc', 'wcExp'], ['license', 'license', 'license', 'licenseExp']];
/* patch BIDBLOCK (owner 12/4): for the bid's papers check only (wide), the CRM sub is also found by the bid-site account the CRM merged
   into it (bidPortalUserId — live: 38 records carry one, none verified, so their papers were never counted), the same e-mail, or the one
   CRM sub with the same company name. A wide match counts the papers but never shows their files (no link) — My Documents stays on
   crmSubOf's verified links. */
function coName(v){ return s(v).toLowerCase().replace(/&/g, ' and ').replace(/\b(llc|inc|co|corp|company|corporation|ltd|l\.l\.c)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function crmSubWide(PA, data, prof){
  const sub = PA.crmSubOf(data, prof); if (sub) return { sub: sub, by: 'link' };
  if (!prof || prof.role !== 'sub') return null;
  let list = []; try { list = arr(PA.crmSubs(data)); } catch (e) { list = []; }
  const e = s(prof.email).toLowerCase();
  let r = s(prof.id) ? list.find(function(x){ return s(x.bidPortalUserId) === s(prof.id); }) : null; if (r) return { sub: r, by: 'account link' };
  r = e && e.indexOf('@') > 0 ? list.find(function(x){ return s(x.email).toLowerCase() === e || arr(x.emails).some(function(y){ return s(y).toLowerCase() === e; }); }) : null; if (r) return { sub: r, by: 'e-mail' };
  const c = coName(prof.company); if (c.length < 3) return null;
  const hits = list.filter(function(x){ return x.isSub !== false && (coName(x.company) === c || coName(x.name) === c); });
  return hits.length === 1 ? { sub: hits[0], by: 'company name' } : null;
}
async function crmPapersOf(profile, wide){
  let sub = null, by = 'link';
  try { const PA = require('./portal-access.js')._acct, data = await PA.crmData();
    if (wide) { const w = crmSubWide(PA, data, profile); sub = w && w.sub; by = w ? w.by : ''; } else sub = PA.crmSubOf(data, profile); } catch (e) { return []; }
  if (!sub) return [];
  const out = [], files = arr(sub.files).filter(function(f){ return f && typeof f === 'object' && !f.rejected && /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,5}$/.test(s(f.ref)); });
  CRM_PAPER.forEach(function(k){
    const exp = k[3] ? s(sub[k[3]] || (k[3] === 'insExp' ? sub.coiExp || sub.insuranceExp || sub.coiExpiration || sub.coiExpiry || sub.glExp : '')).slice(0, 10) : '';
    const hasFile = files.some(function(x){ return s(x.kind) === k[2] || (k[2] === 'w9' && /^w-?9$/i.test(s(x.cat))); });   /* patch BIDBLOCK: a filed paper with no tick counts */
    const on = hasFile || (k[1] === 'license' ? !!s(sub.license) || !!exp : k[1] === 'wc' ? sub.wc === true || sub.wcExempt === true || !!exp : sub[k[1]] === true || !!exp || (k[1] === 'coi' && sub.insurance === true));
    if (!on) return;
    const f = files.filter(function(x){ return s(x.kind) === k[2]; }).sort(function(a, b){ return s(b.exp || b.date).localeCompare(s(a.exp || a.date)); })[0];
    out.push({ id: 'crm_' + k[1], type: k[0], label: 'On file with GrayCo', fileName: f ? clip(f.name, 160) : 'On file with GrayCo', fileType: f ? s(f.type) : '', crmRef: f ? s(f.ref).replace(/^sb:crm-files\//, '') : '',
      expirationDate: exp || null, wcExempt: k[1] === 'wc' && sub.wcExempt === true ? true : undefined, uploadedAt: f ? s(f.date || f.at) : '', fromCrm: true });
  });
  if (wide) out.forEach(function(d){ d.crmMatch = by; if (by !== 'link') delete d.crmRef; });
  if (wide) out.wcRequired = sub.wcRequired === true;   /* patch BIDBLOCK: the CRM marks WC required for this sub */
  return out;
}
function clip(v, n){ return s(v).slice(0, n); }
function mergeCrm(items, crm){
  const add = crm.filter(function(c){
    const mine = items.filter(function(d){ return d && d.type === c.type && !d.rejected; });
    if (!mine.length) return true;
    if (!c.expirationDate) return false;
    return !mine.some(function(d){ return !s(d.expirationDate) || s(d.expirationDate).slice(0, 10) >= c.expirationDate; });
  });
  return add.concat(items);
}
/* patch SUBMERGE (owner 12/4: "subs files on crm and on portal should be the same"): My Documents and the CRM sub record show ONE list
   (sub-match.js papersOf — the same rule the CRM page uses): besides the W-9 / COI / WC / license above, every other paper GrayCo has
   on the sub's record (added in the CRM, sent from portal.grayco-cs.com, from a merged duplicate) shows here read-only — except ones
   marked staff only / internal and denied ones; the CRM's copy of a paper the sub uploaded here is not shown twice. Only the sub's own
   record (crmSubOf: the link GrayCo made / confirmed, or the same e-mail). Listed after their own papers (the bid check reads the first). */
async function crmSharedOf(profile, items, shown){
  let sub = null;
  try { const PA = require('./portal-access.js')._acct; sub = PA.crmSubOf(await PA.crmData(), profile); } catch (e) { return []; }
  if (!sub) return [];
  const have = new Set(shown.filter(function(d){ return d && d.fromCrm && d.crmRef; }).map(function(d){ return 'sb:crm-files/' + d.crmRef; }));
  let L = []; try { L = require('../../sub-match.js').papersOf(sub, items, { forSub: true }); } catch (e) { return []; }
  return L.filter(function(p){ return p.src === 'crm' && !(p.crmRef && have.has(p.crmRef)); }).slice(0, 60).map(function(p, i){
    const ok = /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,5}$/.test(s(p.crmRef));
    return { id: 'crmf_' + (s(p.crmFileId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || String(i)), type: p.type || 'other', label: clip(p.label || p.name || 'Paper on file with GrayCo', 160), fileName: clip(p.name || 'File', 160), fileType: '',
      crmRef: ok ? s(p.crmRef).replace(/^sb:crm-files\//, '') : '', expirationDate: p.exp || null, uploadedAt: s(p.at), fromCrm: true, shared: true };
  });
}
async function withCrmPapers(profile, items){
  const crm = await crmPapersOf(profile).catch(function(){ return []; });
  const list0 = mergeCrm(items, crm), list = list0.concat(await crmSharedOf(profile, items, list0).catch(function(){ return []; })), refs = list.filter(function(d){ return d.fromCrm && d.crmRef; }).map(function(d){ return d.crmRef; });
  if (refs.length) {
    try { const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: refs }) });
      const m = {}; (r.ok ? await r.json() : []).forEach(function(x){ if (x && x.path && x.signedURL && !x.error) m[x.path] = sbUrl() + '/storage/v1' + x.signedURL; });
      list.forEach(function(d){ if (d.fromCrm && m[d.crmRef]) d.dataUrl = m[d.crmRef]; delete d.crmRef; }); } catch (e) {}
  }
  list.forEach(function(d){ if (d.fromCrm) delete d.crmRef; });
  return list;
}
/* patch DENYNOTE: what _lib/paperwait.js needs from here */
/* patch BIDBLOCK: the check counts the bid site's papers AND every CRM paper (was mergeCrm, which hid a CRM paper with no date behind an
   expired bid-site copy), the CRM sub found wide; wcRequired from that CRM record */
function pwDeps(me, p){ let crm = null; const crmOf = async function(){ if (!crm) crm = await crmPapersOf(p, true).catch(function(){ return []; }); return crm; };
  return { items: async function(){ let it = []; try { const r = await getRow('subdocs', me); it = arr(r && r.data && r.data.items); } catch (e) { it = []; } return it.concat(await crmOf()); },
  wcRequired: async function(){ return (await crmOf()).wcRequired === true; },
  getRow: getRow, listRows: listRows, eq: eq, upsertRows: upsertRows, sendMail: sendMail, mailHtml: mailHtml, bidsUrl: PORTAL_ORIGIN }; }
/* patch PLANDLHOT: what still stops GrayCo approving this sub's bid on this job ([] = nothing; a supplier / staff / unknown user → []) */
async function apprHold(userId, jobId){
  if (!s(userId)) return [];
  let p = null; try { const r = await getRow('users', s(userId)); p = r && r.data; } catch (e) { p = null; }
  if (!p || p.role !== 'sub') return [];
  const notAppr = p.approved !== true ? ['GrayCo approval of this sub\'s sign-up (✅ Approvals → Approve first)'] : [];   /* patch PORTALOPEN: they may bid before approval; award waits for it */
  let job = null; try { const jr = jobId ? await getRow('jobs', s(jobId)) : null; job = jr && jr.data; } catch (e) { job = null; }
  try { return notAppr.concat((await require('./_lib/paperwait.js').approvalHold(job || {}, pwDeps(s(userId), p), { profileMissing: stMustFinish(p) ? stMissing(p) : [] })).list); } catch (e) { return notAppr; }
}
async function papersMissing(userId, profile){
  let items = []; try { const r = await getRow('subdocs', userId); items = arr(r && r.data && r.data.items); } catch (e) { items = []; }
  if (profile) items = mergeCrm(items, await crmPapersOf(profile).catch(function(){ return []; }));   /* patch PAPERS1 */
  const today = require('./_lib/memday.js').day(), bad = [];
  REQUIRED_PAPERS.forEach(function(p){
    const have = items.filter(function(d){ return d && d.type === p[0] && !d.rejected; });   /* patch SUBDOCDENY: a paper GrayCo denied is not on file */
    if (!have.length) bad.push(p[1] + ' is missing');
    else if (!have.some(function(d){ return !s(d.expirationDate) || s(d.expirationDate).slice(0, 10) >= today; })) bad.push(p[1] + ' has expired');
  });
  return bad.length ? 'Before you can bid: your ' + bad.join(', your ') + '. Upload it in My Documents, then send your bid.' : '';
}
async function getRow(collection, id){
  const rows = await listRows([eq('key', collection + '/' + id)]);
  return rows[0] || null;
}
async function upsertRows(rows, who){
  if (!rows.length) return;
  if (LOAD_MEMO) LOAD_MEMO = new Map();   /* patch LOAD504 */
  const now = new Date().toISOString();
  /* patch SUBBLOCK: the one door every invite is saved through — an invite to a ⛔ blocked sub's e-mail (or their company's domain) is
     never live: saved archived ("⛔ blocked sub"), so no link, no job view, no reminder (the callers refuse it with a message first) */
  if (rows.some(function(x){ return x && x.collection === 'invites' && x.data && !x.data.archivedAt; })) {
    let bl = null; try { bl = await SBK().matcher(); } catch (e) { bl = null; }
    if (bl) rows = rows.map(function(x){ if (!x || x.collection !== 'invites' || !x.data || x.data.archivedAt || !bl(low(x.data.email))) return x;
      return rowFor('invites', Object.assign({}, x.data, { archivedAt: now, archivedBy: s(who) || 'subblock', archivedWhy: '⛔ blocked sub', blockedSub: true })); });
  }
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200).map(function(x){
      return { key: x.collection + '/' + x.id, collection: x.collection, id: x.id, job_id: x.job_id || null,
               user_id: x.user_id || null, email: x.email || null, data: x.data, updated_at: now, updated_by: who };
    });
    const r = await fetch(sbUrl() + '/rest/v1/sp_rows?on_conflict=key', {
      method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(part) });
    if (!r.ok) {
      const t = (await r.text()).slice(0, 200);
      if (/sp_rows_one_profile_per_email/.test(t)) throw Fail(409, 'That e-mail already has a portal account.');
      throw Fail(502, 'Database write failed (' + r.status + ').');
    }
  }
}
async function deleteKeys(keys){
  for (let i = 0; i < keys.length; i += 100) {
    const part = keys.slice(i, i + 100);
    if (LOAD_MEMO) LOAD_MEMO = new Map();   /* patch LOAD504 */
    const r = await fetch(sbUrl() + '/rest/v1/sp_rows?' + inList('key', part), { method: 'DELETE', headers: H({ Prefer: 'return=minimal' }) });
    if (!r.ok) throw Fail(502, 'Database delete failed (' + r.status + ').');
  }
}
// The scoping columns are always worked out here from the record itself, never taken from the browser.
function rowFor(collection, rec){
  const r = { collection: collection, id: s(rec.id), data: rec };
  if (collection === 'users') { r.user_id = r.id; r.email = low(rec.email); }
  else if (collection === 'jobs') r.job_id = r.id;
  else if (collection === 'bids' || collection === 'activity') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); }
  else if (collection === 'estimates') r.job_id = s(rec.jobId);
  else if (collection === 'messages') { r.job_id = s(rec.jobId); r.user_id = threadOf(rec); }
  else if (collection === 'invites') { r.job_id = s(rec.jobId); r.email = low(rec.email);
    /* patch BIDINVITE2: a removed (archived) invite keeps its record but leaves the job's / the e-mail's columns — every read by job or by
       e-mail (the sub's job list, the sign-up link, the reminders, "already invited") stops seeing it; never purged */
    if (rec.archivedAt) { r.job_id = 'archived:' + s(rec.jobId); r.email = 'archived:' + low(rec.email); } }
  else if (collection === 'questions') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); }
  else if (collection === 'acks' || collection === 'mquotes') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); }   /* patch SUPPLIER: + mquotes */
  else if (collection === 'planreqs') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); r.email = low(rec.email); }   /* patch PLANREQ */
  else if (collection === 'intents' || collection === 'duenotes') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); r.email = low(rec.userEmail || rec.email); }   /* patch BIDREMIND2 */
  else if (collection === 'matreqs') { r.job_id = s(rec.jobId); r.user_id = s(rec.userId); r.email = low(rec.userEmail); }   /* patch BIDSITE3: a sub's "Request more materials" */
  return r;
}
function threadOf(m){ return s(m.senderRole === 'sub' ? m.senderId : m.recipientSubId); }

/* ── files ─────────────────────────────────────────────────────────────────── */
function walkFiles(v, fn){
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { v.forEach(function(x){ walkFiles(x, fn); }); return; }
  if (typeof v.fileRef === 'string' && v.fileRef) fn(v);
  Object.keys(v).forEach(function(k){ if (v[k] && typeof v[k] === 'object') walkFiles(v[k], fn); });
}
function refsIn(v){ const out = []; walkFiles(v, function(o){ out.push(o.fileRef); }); return out; }
// Before saving: a file is kept as its reference only (the signed link is not stored), and a
// big inline file that was never uploaded is refused instead of bloating the database.
function cleanFiles(v){
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { v.forEach(cleanFiles); return; }
  if (typeof v.dataUrl === 'string') {
    if (v.fileRef || /^https:\/\//.test(v.dataUrl)) delete v.dataUrl;
    else if (v.dataUrl.length > 300000) throw Fail(413, 'A file was not uploaded. Try attaching it again.');
  }
  Object.keys(v).forEach(function(k){ if (v[k] && typeof v[k] === 'object') cleanFiles(v[k]); });
}
async function signAll(value){
  const objs = [];
  walkFiles(value, function(o){ objs.push(o); });
  if (!objs.length) return value;
  const paths = Array.from(new Set(objs.map(function(o){ return o.fileRef; })));
  const map = {};
  for (let i = 0; i < paths.length; i += 200) {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + BUCKET, {
      method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: paths.slice(i, i + 200) }) });
    if (!r.ok) continue;
    const list = await r.json();
    (Array.isArray(list) ? list : []).forEach(function(x){
      if (x && x.path && x.signedURL && !x.error) map[x.path] = sbUrl() + '/storage/v1' + x.signedURL;
    });
  }
  objs.forEach(function(o){ if (map[o.fileRef]) o.dataUrl = map[o.fileRef]; else delete o.dataUrl; });
  return value;
}
function safeName(n){ return s(n).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-80) || 'file'; }

/* ── who is asking ────────────────────────────────────────────────────────── */
let staffCache = null;
async function staffList(){
  if (staffCache && Date.now() - staffCache.at < 30e3) return staffCache.list;
  const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=email,name,role,active', { headers: H() });
  if (!r.ok) throw Fail(503, 'The GrayCo staff list (gc_staff) could not be read.');
  const list = (await r.json()).filter(function(x){ return x && x.active !== false; })
    .map(function(x){ return { email: low(x.email), name: s(x.name), role: low(x.role) || 'staff' }; });
  staffCache = { at: Date.now(), list: list };
  return list;
}
/* patch PMG: a GrayCo person's phone / title from the CRM's people list (gc_kv "users") */
async function crmUsers(){ try { const d = await kvRead(['users']); return arr(d.users); } catch (e) { return []; } }
function crmPhone(u){ return require('./_lib/staffphone.js').raw(u); }   /* STAFFPHONE: the one effective staff phone (phone → cell → mobile → …) */
function fromCrm(list, email){ const u = list.find(function(x){ return low(x.email) === low(email); }); return u ? { name: s(u.name), phone: crmPhone(u), title: s(u.title || u.role) } : {}; }
async function knownStaff(email){ return KNOWN_STAFF[email] || fromCrm(await crmUsers(), email); }
/* patch CONTACTPHONE (owner 12/10: "phone numbers should be here"): a GrayCo person's bid-site profile keeps the phone it had when it was
   made — a work phone / title added later on the CRM's people list is filled in at read time (nothing rewritten). Only the public staff
   fields (name / title / work phone / work e-mail); never anything else from the people list. */
async function staffFill(list){
  if (!list.some(function(u){ return u && u.role === 'admin' && (!s(u.phone) || !s(u.title)); })) return list;
  const crm = await crmUsers();
  return list.map(function(u){
    if (!u || u.role !== 'admin' || (s(u.phone) && s(u.title))) return u;
    const k = KNOWN_STAFF[low(u.email)] || fromCrm(crm, u.email);
    if (!k.phone && !k.title) return u;
    return Object.assign({}, u, { phone: s(u.phone) || s(k.phone), title: s(u.title) || s(k.title) });
  });
}
/* patch CONTACTPHONE2 (owner 12/10: "i dont want a bunch of subs calling me all the time … at least dont call admin, they can call other
   PMs and estimators"): a sub never gets the phone of a GrayCo person whose role is admin / owner / executive — not on the staff list, not
   in a job's saved contacts, not in a bid-contact line. By ROLE (gc_staff role, the CRM people list's role / title / pay type, the Owner
   e-mails), never by name. The sub sees "💬 Message us on the portal" for them instead (msgOnly). PMs and estimators keep their work
   phone; the office line (KNOWN_STAFF) is the office's, never hidden. GrayCo staff on the bid site still see everything.
   → ctx-cached fn(email) — true: that person's phone stays off a sub's screen. */
async function phoneHidden(ctx){
  if (ctx && ctx.phoneHidden) return ctx.phoneHidden;
  const [st, crm] = await Promise.all([staffList().catch(function(){ return []; }), crmUsers()]);
  const owners = (process.env.OWNER_EMAILS || '').split(',').map(low).filter(Boolean), memo = {};
  const fn = function(email){
    const e = low(email);
    if (!e || KNOWN_STAFF[e]) return false;
    if (e in memo) return memo[e];
    const g = st.find(function(x){ return x && x.email === e; }) || null, u = crm.find(function(x){ return x && low(x.email) === e; }) || null;
    let hide = owners.indexOf(e) > -1;
    if (!hide && (g || u)) {
      let np = 'other'; try { np = require('./_lib/notifyprefs.js').roleOf(u || {}, s(g && g.role), false); } catch (er) {}
      let r = {}; try { r = BFL().rolesOf(s(g && g.role), u || {}); } catch (er) {}
      hide = np === 'owner' || np === 'admin' || !!r.admin || !!r.exec;
    }
    return (memo[e] = hide);
  };
  if (ctx) ctx.phoneHidden = fn;
  return fn;
}
/* a sub's staff list: an admin's phone off, msgOnly on */
function phoneGateUsers(list, hidden){
  return arr(list).map(function(u){
    if (!u || u.role !== 'admin' || !hidden(u.email)) return u;
    const o = Object.assign({}, u, { msgOnly: true }); delete o.phone; delete o.cell; delete o.mobile; return o;
  });
}
/* a sub's job views: the PM / estimator phone saved on the job is dropped when that person is an admin (by the saved e-mail, the job's
   PM / estimator e-mail, or the staff profile its id names) */
async function phoneGateJobs(list, ctx){
  const hidden = await phoneHidden(ctx);
  if (!ctx.staffIdEmail) { const m = {}; (await listRows([eq('collection', 'users')]).catch(function(){ return []; })).forEach(function(r){ if (r && r.data && r.data.role === 'admin') m[s(r.data.id || r.id)] = low(r.data.email); });
    (await pickPeople(await staffList().catch(function(){ return []; }))).all.forEach(function(x){ if (!m[staffId(x.email)]) m[staffId(x.email)] = x.email; }); ctx.staffIdEmail = m; }   /* patch PICKROLES: + pick-only people */
  const ids = ctx.staffIdEmail;
  return arr(list).map(function(v){
    const c = v && v.contacts;
    if (!c || typeof c !== 'object' || (!s(c.pmPhone) && !s(c.estPhone))) return v;
    const o = Object.assign({}, c);
    if (s(o.pmPhone) && [o.pmEmail, v.pmEmail, ids[s(v.pmId)]].some(hidden)) delete o.pmPhone;
    if (s(o.estPhone) && [o.estEmail, v.estimatorEmail, ids[s(v.estimatorId)]].some(hidden)) delete o.estPhone;
    return Object.assign({}, v, { contacts: o });
  }).reduce(function(p, v){ return p.then(function(out){ return subPlanGate(v, ctx).then(function(g){ out.push(g); return out; }); }); }, Promise.resolve([]))   /* patch SUBPLANS */
    .then(async function(out){ if (!(ctx && ctx.viewer)) return out; const pr = await viewerPrefs(ctx.viewer, ctx);
      return out.map(function(v){ return pr[BKD().kindOf(v)] ? v : favStripJob(v); }); });   /* patch FAVPHONE · BIDKINDS: not preferred in THIS job's group (commercial job → ⭐ Commercial, residential → 🏠 Residential) → no staff phone */
}
/* patch FAVPHONE (owner 12/11: "only favorited subs can see the phone numbers of the estimator or PM; other subs just see the e-mails"):
   a sub's / supplier's view keeps GrayCo people's phone numbers only when that company is ⭐ Preferred — the CRM's ⭐ Preferred flag as the
   bid site's "Pick several — ⭐ Preferred" chip reads it (the CRM vendor / sub record's subFlag, newest of it and the ⭐ star in
   _lib/subfav.js; ⛔ Do not use never). Everyone else: no PM / estimator / staff phone anywhere in the view — e-mails always shown. The
   office's main line is the office's, not a person's: kept. GrayCo staff see everything (never gated). Any read error → not preferred. */
function viewerOf(who){
  const p = (who && who.profile) || {};
  return { crmId: s(p.crmId || p.crmSubId || p.vendorId), emails: [who && who.email, p.email, p.contactEmail].map(low).filter(okEmail) };
}
/* patch BIDKINDS: { commercial, residential } — preferred in each group (⛔ Do not use → neither); group = one of them, or (none) either */
async function viewerPrefs(v, ctx){
  if (!v) return { commercial: false, residential: false };
  if (ctx && ctx.viewerPrefs) return ctx.viewerPrefs;
  const out = { commercial: false, residential: false };
  try {
    const FV = require('./_lib/subfav.js'), data = await crmData();
    const ems = (Array.isArray(v.emails) ? v.emails : []).map(low).filter(Boolean), id = s(v.crmId);   /* arr() keeps objects only */
    const recs = arr(data.vendors).concat(arr(data.subs)).filter(function(r){ return r && typeof r === 'object' && ((id && s(r.id) === id) || ems.indexOf(low(r.email)) > -1 || ems.indexOf(low(r.contactEmail)) > -1); });
    if (v.rec && typeof v.rec === 'object') recs.push(v.rec);
    for (const g of ['commercial', 'residential']) {
      const fv = await FV.flagger(g);
      const flags = (recs.length ? recs.map(function(r){ return fv(r.subFlag, { id: r.id, email: r.email, contactEmail: r.contactEmail, subFlagAt: r.subFlagAt }); }) : []).concat(ems.length ? [fv('', { emails: ems })] : []);
      out[g] = flags.indexOf('dnu') < 0 && flags.indexOf('preferred') > -1;
    }
  } catch (e) { console.log('[favphone] ' + (e && e.message)); out.commercial = false; out.residential = false; }
  if (ctx) ctx.viewerPrefs = out;
  return out;
}
async function viewerPreferred(v, ctx, group){
  const p = await viewerPrefs(v, ctx);
  return group ? !!p[BKD().kindOf({ projectType: group })] : (p.commercial || p.residential);   /* patch BIDKINDS: no group (the staff list outside a job) → either */
}
const FP_PHONE_RX = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const FP_JOB_KEYS = /^(pm|est|estimator|contact|gc|grayco|staff|poster|postedBy)\w*(phone|cell|mobile)$/i;
function favStripJob(v){
  if (!v || typeof v !== 'object') return v;
  const o = Object.assign({}, v);
  Object.keys(o).forEach(function(k){ if (FP_JOB_KEYS.test(k)) delete o[k]; });
  if (o.contacts && typeof o.contacts === 'object') { const c = {}; Object.keys(o.contacts).forEach(function(k){ if (/phone|cell|mobile/i.test(k)) return; const x = o.contacts[k]; c[k] = typeof x === 'string' ? x.replace(FP_PHONE_RX, '').replace(/\s*[·|,-]\s*$/, '').trim() : x; }); o.contacts = c; }
  if (o.planContact && typeof o.planContact === 'object' && o.planContact.role !== 'office') { o.planContact = Object.assign({}, o.planContact); delete o.planContact.phone; }
  o.phonesHidden = true;
  return o;
}
function favStripUsers(list, me){
  return arr(list).map(function(u){
    if (!u || (me && s(u.id) === s(me)) || u.role !== 'admin') return u;
    const o = Object.assign({}, u); delete o.phone; delete o.cell; delete o.mobile; delete o.workPhone; delete o.officePhone; return o;
  });
}
async function staffByEmail(email){
  const list = await staffList();
  return list.find(function(x){ return x.email === email; }) || null;
}
function staffId(email){ return 'st_' + email.split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40); }

async function tokenUser(event){
  const m = /^Bearer\s+(\S+)$/i.exec(gcHeader(event, 'authorization').trim());
  if (!m) throw Fail(401, 'Please sign in.');
  let user = null;
  try {
    const r = await fetch(sbUrl() + '/auth/v1/user', { headers: { apikey: anonKey(), Authorization: 'Bearer ' + m[1] } });
    if (r.ok) user = await r.json();
    /* patch SUBSESS: only Supabase saying the token is bad (401/403) means "signed out" — a 5xx / 429 / odd answer from the
       sign-in service is a hiccup (503: the bid site keeps the sign-in and tries again), not an expired sign-in */
    else if (r.status !== 401 && r.status !== 403) throw Fail(503, 'Could not reach the sign-in service. Try again.');
  } catch (e) { if (e && e.status === 503) throw e; throw Fail(503, 'Could not reach the sign-in service. Try again.'); }
  const email = low(user && user.email);
  if (!email) throw Fail(401, 'Your sign-in has expired. Please sign in again.');
  return { email: email, uid: s(user.id), at: signedInAt(m[1]) };
}
/* patch SUBACCT: when this sign-in was made (the token's amr time — kept through token renewals; Supabase checked the token above).
   Admin → 🔐 Sub portal accounts → 🚪 Sign out everywhere / a temporary password refuse sign-ins made before profile.signedOutAt. */
function signedInAt(tok){
  try { const p = JSON.parse(Buffer.from(String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    const ts = (Array.isArray(p.amr) ? p.amr : []).map(function(x){ return Number(x && x.timestamp) || 0; }).filter(Boolean);
    const t = ts.length ? Math.min.apply(null, ts) : Number(p.iat) || 0; return t ? t * 1000 : 0; } catch (e) { return 0; }
}
/* patch PORTALOPEN (owner 12/14, binding: "Make sure everyone can get on the portal tonight"): a sub who signed up and is NOT approved yet
   still sees the jobs they were invited to (and open public jobs of their trade), opens / downloads / measures the plans and sends a bid
   — the same as an approved sub. GrayCo's approval (and the papers) gate only awarding / accepting the bid (apprHold, both sites).
   Kept out: a ⛔ blocked, denied / revoked, turned-off or previously removed account, and a sign-up whose e-mail is not confirmed.
   Messages / questions to GrayCo still wait for approval (patch SUBSEC). */
function pendingBidder(p){
  return !!p && p.role === 'sub' && p.approved !== true && p.bidsRevoked !== true && !p.blockedSub && p.signinDisabled !== true && !p.prevRemoved && !svUnconfirmed(p) && okEmail(low(p.email));
}
function subAcctCheck(profile, t){
  if (profile.signinDisabled === true) throw Fail(401, 'This account is turned off. Please call GrayCo ' + OFFICE_PHONE + '.');
  const out = Date.parse(s(profile.signedOutAt));
  if (out && t.at && t.at < out - 2000) throw Fail(401, 'Please sign in again.');
}

// → { email, uid, staff: {…}|null, profile: {…}|null, isAdmin, isSub, approved }
async function whoAmI(event){
  const t = await tokenUser(event);
  const staff = await staffByEmail(t.email);
  let row = (await listRows([eq('collection', 'users'), eq('email', t.email)]))[0] || null;
  let profile = row ? row.data : null;
  if (staff) {
    // GrayCo staff: make sure their portal profile exists and says admin.
    const known = profile ? {} : await knownStaff(t.email);
    const base = profile || { id: staffId(t.email), email: t.email, company: 'GrayCo Construction Services',
      name: staff.name || known.name || t.email, phone: known.phone || '', title: known.title || '',
      trades: [], createdAt: new Date().toISOString() };
    if (!profile || profile.role !== 'admin' || profile.approved !== true || profile.authUserId !== t.uid) {
      profile = Object.assign({}, base, { role: 'admin', approved: true, authUserId: t.uid });
      await upsertRows([rowFor('users', profile)], t.email);
    }
    return { email: t.email, uid: t.uid, staff: staff, profile: profile, isAdmin: true, isSub: false, approved: true };
  }
  await sbkRefuse([t.email, profile && profile.email]);   /* patch SUBBLOCK: a ⛔ blocked sub — refused on every request (open sessions end at once) */
  await goneRefuse({ profileId: profile && profile.id, authUserId: t.uid, email: t.email, createdAt: profile && profile.createdAt });   /* patch SUBSEC: a removed account — refused on every request */
  { const tw = await teamWho(t, profile); if (tw) { await sbkRefuse([tw.profile && tw.profile.email]); await goneRefuse({ profileId: tw.profile && tw.profile.id, email: tw.profile && tw.profile.email, createdAt: tw.profile && tw.profile.createdAt }); return tw; } }   /* patch PORTALTEAM: a team member signs in as their company */
  if (!profile || (profile.role !== 'sub' && profile.role !== 'supplier')) return { email: t.email, uid: t.uid, staff: null, profile: null, isAdmin: false, isSub: false, approved: false };
  if (svUnconfirmed(profile)) throw Fail(403, SV_MSG);   /* SIGNUPVERIFY: nothing until the e-mail is confirmed */
  subAcctCheck(profile, t);   /* patch SUBACCT: turned off / signed out everywhere by an owner */
  await crmGoneRefuse(profile);   /* patch SUBSEC: their CRM Subs record archived / marked removed → out of the bid site too */
  if (profile.authUserId !== t.uid) {
    profile = Object.assign({}, profile, { authUserId: t.uid });
    await upsertRows([rowFor('users', profile)], t.email);
  }
  /* patch SUPPLIER: a supplier signs in the same way (isSub: the same account paths); isSupplier keeps the sub-only parts (labor bids,
     COI papers) away from them and gives them material quotes + their POs / bills */
  return { email: t.email, uid: t.uid, staff: null, profile: profile, isAdmin: false, isSub: true, isSupplier: profile.role === 'supplier', approved: profile.approved === true, mayBid: profile.approved === true || pendingBidder(profile) };   /* patch PORTALOPEN */
}
/* patch PORTALTEAM (owner 11/23: "let their sign up be for everyone in their companies"): an ACTIVE team member of a bid-site company
   (_lib/portalteam.js, company 'sp:<profile id>') is that company here — its jobs, bids, papers, messages — with their own sign-in
   (updated_by = their e-mail). The company's own off / signed-out-everywhere switches apply to them too. A removed member is refused;
   a primary contact a teammate (or staff) removed is refused on their own e-mail. Never writes the company's profile. */
function TEAM(){ return require('./_lib/portalteam.js'); }
async function teamWho(t, own){
  const TM = TEAM();
  let rows = [];
  try { rows = await TM.find({ kind: 'email', value: t.email }); } catch (e) { if (own) return null; throw e; }
  rows = rows.filter(function(m){ return /^sp:/.test(s(m.company)); });
  const pri = own ? rows.find(function(m){ return m.primary === true && m.company === TM.keySub(own.id); }) : null;
  if (pri && pri.status === 'removed') throw Fail(401, 'You were taken off your company\'s GrayCo portal team. Ask a coworker to add you back, or call GrayCo ' + OFFICE_PHONE + '.');
  const m = rows.filter(function(x){ return x.primary !== true && TM.active(x); }).sort(function(a, b){ return s(a.addedAt).localeCompare(s(b.addedAt)); })[0];
  if (!m) {
    if (!own && rows.some(function(x){ return x.primary !== true && x.status === 'verify'; })) throw Fail(403, TEAM_VERIFY_MSG);   /* SECURITY: not confirmed = no access */
    if (!own && rows.some(function(x){ return x.primary !== true && x.status === 'removed'; })) throw Fail(401, 'You were taken off your company\'s GrayCo portal team. Ask a coworker to add you back, or call GrayCo ' + OFFICE_PHONE + '.');
    return null;
  }
  const row = await getRow('users', s(m.company).slice(3)), comp = row && row.data;
  if (!comp || (comp.role !== 'sub' && comp.role !== 'supplier')) return null;
  if (comp.signinDisabled === true) throw Fail(401, 'This account is turned off. Please call GrayCo ' + OFFICE_PHONE + '.');
  const out = Date.parse(s(m.signedOutAt)); if (out && t.at && t.at < out - 2000) throw Fail(401, 'Please sign in again.');
  return { email: t.email, uid: t.uid, staff: null, profile: comp, isAdmin: false, isSub: true, isSupplier: comp.role === 'supplier', approved: comp.approved === true, mayBid: comp.approved === true || pendingBidder(comp),   /* patch PORTALOPEN */
    member: { id: s(m.id), name: s(m.name), email: low(m.email), company: s(m.company) } };
}
/* ── patch SUBSEC (owner 12/10: "if I take someone out of the portal they are out for good") — _lib/subgone.js ── */
function GONE(){ return require('./_lib/subgone.js'); }
/* patch SUBSEC: the CRM Subs record this account is linked to (crmSubId) was archived or marked removed → refused like a removed account
   (the CRM data is cached 15 s by portal-access; a read failure lets the request through — the other checks still run) */
async function crmGoneRefuse(p){ const id = String((p && p.crmSubId) || '').trim(); if (!id) return; let sub = null;
  try { const PAx = require('./portal-access.js'); sub = PAx._acct.subById(await PAx._acct.crmData(), id); if (!sub || !PAx._crmGone(sub)) return; } catch (e) { return; }
  throw Fail(401, GONE().MSG); }
async function goneRefuse(o){ let h = null; try { h = await GONE().hit(o); } catch (e) { h = null; } if (h) throw Fail(401, GONE().MSG); }
/* a deleted / denied account → out of both sites at once (sessions, links, invites, the removed list); the sign-in is deleted by the caller */
async function goneCut(old, who, why, on){
  try { return await GONE().cut(old, { email: who.email, name: s(who.profile && who.profile.name) }, { why: why, on: on }); }
  catch (e) { console.warn('[subportal] remove', e.message); return null; }
}
/* the actions an account GrayCo has NOT approved yet (or a sign-up waiting on its e-mail confirm, team or not) may use: its own profile,
   papers and the "waiting" page. Everything else — jobs, plans, bids, messages, questions, requests, takeoffs, files — is 403 until
   GrayCo approves it (the load answers empty lists, as before). Staff are never limited here. */
const PENDING_OK = ['me', 'load', 'save', 'upload', 'signup-resubmit', 'subprice-hist', 'doc-expiry', 'paper-notes', 'paper-typed', 'translate', 'my-bidstate', 'notes-read', 'bid-note', 'bid-intent', 'my-work'];
const PENDING_SAVE = /^(users|subdocs:[A-Za-z0-9_.:-]+)$/;
function pendingGate(who, action, body){
  if (who.isAdmin || !who.isSub || who.approved || who.mayBid) return;   /* patch PORTALOPEN: a not-yet-approved sub may bid (award waits) */
  const no = Fail(403, 'Your account is waiting for GrayCo to approve it.');
  if (PENDING_OK.indexOf(action) < 0) throw no;
  if (action === 'save' && !PENDING_SAVE.test(s(body && body.key))) throw no;
}
/* ── patch SUBBLOCK (owner 12/10: "remove him from everything forever") — _lib/subblock.js ── */
function SBK(){ return require('./_lib/subblock.js'); }
async function sbkRefuse(list, es){ let h = null; try { h = await SBK().anyHit(list); } catch (e) { h = null; } if (h) throw Fail(401, SBK().say(h, es)); }
/* who may block on the bid site (staff only): an Owner, an Executive or the office — by role (gc_staff / office rules), never a name */
async function sbkWho(who){
  if (!who || !who.isAdmin) return { ok: false };
  let row = null; try { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=*&email=eq.' + encodeURIComponent(who.email), { headers: H() }); if (r.ok) row = arr(await r.json())[0] || null; } catch (e) { row = null; }
  if (!row || row.active === false) return { ok: false };
  const role = low(row.role || 'staff'), admin = require('./_lib/staff-role.js').isAdmin({ role: role, email: who.email }, s(process.env.LEAD_ADMINS));
  let office = false; if (!admin) { try { office = await require('./_lib/office-access.js').isOffice(who.email, { row: row }); } catch (e) { office = false; } }
  return { ok: true, email: who.email, name: s(row.name) || s(who.profile && who.profile.name) || who.email, role: role, profile: s(row.profile), admin: admin, office: office, exec: low(row.admin_tier) === 'executive' };
}
/* a block's effect on the bid site (bid-hub.js op subblock calls this; never deletes anything):
   · every live invite to that e-mail / domain on an OPEN bid job (and every 📨 sign-up link) is archived "⛔ blocked sub" — its link stops;
   · their bid-site accounts: signedOutAt now (every open session ends) + blockedSub, and the sign-in itself is banned at Supabase;
   · their phone numbers (accounts + the CRM sub records) → returned, so texts to them are refused too.
   Past bids, quotes, papers, messages, jobs: untouched (records stay on past jobs). */
function sbkMatch(entry){ const e = low(entry.email), d = low(entry.domain); return function(x){ x = low(x).replace(/^archived:/, ''); return !!x && (x === e || (!!d && x.slice(x.lastIndexOf('@') + 1) === d)); }; }
async function sbkBan(uid, on){
  if (!/^[0-9a-f-]{20,60}$/i.test(s(uid))) return false;
  try { const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(s(uid)), { method: 'PUT', headers: H(), body: JSON.stringify({ ban_duration: on ? '876000h' : 'none' }) }); return r.ok; } catch (e) { return false; }
}
async function subBlockApply(entry, by){
  const m = sbkMatch(entry), at = new Date().toISOString();
  const [invs, jobs, users] = await Promise.all([listRows([eq('collection', 'invites')]), listRows([eq('collection', 'jobs')]), listRows([eq('collection', 'users')])]);
  const open = {}; jobs.forEach(function(r){ const j = r.data || {}; if (!isGone(j) && CLOSED.indexOf(low(j.status)) < 0 && low(j.status) !== 'awarded') open[s(r.id || j.id)] = 1; });
  const rows = [], jobSet = {};
  invs.forEach(function(r){ const d = r.data || {}; if (d.archivedAt || !m(d.email)) return; const jid = s(d.jobId || r.job_id);
    if (jid !== 'signup' && !open[jid]) return;   /* a closed / past job's invite is history — left as it was (the link is refused anyway) */
    if (jid !== 'signup') jobSet[jid] = 1;
    rows.push(rowFor('invites', Object.assign({}, d, { archivedAt: at, archivedBy: s(by) || 'subblock', archivedWhy: '⛔ blocked sub', blockedSub: true }))); });
  const phones = [], accts = []; let banned = 0;
  for (const r of users) { const u = r.data || {}; if ((u.role !== 'sub' && u.role !== 'supplier') || !m(u.email) || /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(low(u.email))) continue;
    accts.push(s(u.id)); if (s(u.phone)) phones.push(s(u.phone)); if (s(u.cell)) phones.push(s(u.cell));
    rows.push(rowFor('users', Object.assign({}, u, { signedOutAt: at, blockedSub: { id: s(entry.id), at: at, by: s(by) } })));
    if (u.authUserId && await sbkBan(u.authUserId, true)) banned++; }
  try { crmSubList(await crmData()).forEach(function(r){ const em = [r.email, r.contactEmail, r.repEmail].concat(arr(r.contacts).map(function(c){ return c && c.email; })).concat(Array.isArray(r.altEmails) ? r.altEmails : []);
    if (s(entry.crmSubId) && s(r.id) === s(entry.crmSubId) || em.some(m)) { [r.phone, r.cell, r.mobile, r.repPhone].concat(arr(r.contacts).map(function(c){ return c && c.phone; })).forEach(function(p){ if (s(p)) phones.push(s(p)); }); } }); } catch (e) {}
  if (rows.length) await upsertRows(rows, s(by) || 'subblock');
  return { invites: rows.filter(function(x){ return x.collection === 'invites'; }).length, jobs: Object.keys(jobSet).length, accounts: accts.length, banned: banned, phones: Array.from(new Set(phones)) };
}
/* ✅ Unblock (Owners): the accounts may sign in again (the archived invites stay archived — invite them again if wanted) */
async function subBlockUndo(entry, by){
  const m = sbkMatch(entry), at = new Date().toISOString(), rows = []; let unbanned = 0;
  for (const r of await listRows([eq('collection', 'users')])) { const u = r.data || {}; if ((u.role !== 'sub' && u.role !== 'supplier') || !m(u.email)) continue;
    const nu = Object.assign({}, u, { unblockedAt: at, unblockedBy: s(by) }); delete nu.blockedSub; rows.push(rowFor('users', nu));
    if (u.authUserId && await sbkBan(u.authUserId, false)) unbanned++; }
  if (rows.length) await upsertRows(rows, s(by) || 'subblock');
  return { accounts: rows.length, unbanned: unbanned };
}
/* the bid site's staff side: the blocked list + ⛔ Block / ✅ Unblock (the same rules as the CRM) */
async function subBlockAct(who, body){
  const w = await sbkWho(who);
  if (!w.ok) throw Fail(403, 'GrayCo staff only.');
  const op = s(body.op) || 'list', K = SBK();
  if (op === 'list') return { ok: true, blocks: (await K.list()).filter(function(b){ return b.active || body.all === true; }), canBlock: K.canBlock(w), canUnblock: K.canUnblock(w) };
  if (op === 'block') {
    const r = await K.block({ email: body.email, domain: body.domain, reason: body.reason, name: body.name, company: body.company, crmSubId: body.crmSubId }, w);
    if (!r.ok) throw Fail(r.code || 400, r.error);
    let ap = null; try { ap = await subBlockApply(r.block, w.email); await K.noteApplied(r.id, { invites: ap.invites, jobs: ap.jobs, accounts: ap.accounts, banned: ap.banned }, ap.phones); } catch (e) { ap = { error: s(e && e.message).slice(0, 160) }; }
    return { ok: true, block: K.view(r.block), already: r.already, applied: ap && { invites: ap.invites, jobs: ap.jobs, accounts: ap.accounts, error: ap.error } };
  }
  if (op === 'unblock') {
    const r = await K.unblock(body.id, w, body.why); if (!r.ok) throw Fail(r.code || 400, r.error);
    let un = null; try { un = await subBlockUndo(r.block, w.email); } catch (e) { un = { error: s(e && e.message).slice(0, 160) }; }
    return { ok: true, block: K.view(r.block), undone: un };
  }
  throw Fail(400, 'Block, unblock or list?');
}
function needSub(who, approvedOnly){
  if (who.isAdmin) return;
  if (!who.isSub) throw Fail(403, 'This sign-in has no subcontractor portal account. Register first, or call GrayCo ' + OFFICE_PHONE + '.');
  if (approvedOnly && !who.approved && !who.mayBid) throw Fail(403, 'Your account is waiting for GrayCo to approve it.');
}

/* patch TRADEVIS (owner 11/23: "On the sub and bid portal only show jobs that have their trade requested or their trade in it … If there
   is no electrical for a GC job then don't show to electrical companies etc. Anything they do on their profile show to them"):
   a PUBLIC job shows to a sub only when one of the trades on their profile is among the job's trades (Trades we are bidding /
   tradesSought + the trade scopes). Always shown: a job they were invited to, one they bid on, a job with no trades listed yet, and
   every job to a sub whose profile has no trades yet. */
const TRADE_SYN = [/\b(stairs?|stair ?stringers?|stringers?|handrails?)\b/, /\belectric/, /\b(hvac|mechanical|heating|air condition|a\/c)\b/, /\bplumb/, /\b(drywall|sheetrock|gypsum|metal stud)/, /\bpaint/, /\broof/, /\b(concrete|flatwork|foundation)/, /\b(masonry|brick|block|stone)/, /\b(fire (sprinkler|protection)|sprinkler)/, /\b(low voltage|data cabling|security|alarm)/, /\b(demo|demolition)/, /\binsulation/, /\b(glass|glazing|storefront)/, /\b(doors?|hardware)\b/, /\b(cabinet|millwork|casework)/, /\btile/, /\b(carpet|flooring|vinyl|lvt|lvp)/, /\b(framing|carpentry|framer)/, /\b(site ?work|excavat|grading|earthwork)/, /\b(landscap|irrigation)/, /\b(paving|asphalt)/, /\b(steel|welding|structural)/, /\bgutter/, /\bsiding/, /\b(ceiling|acoustic)/, /\b(abatement|asbestos|mold remediation)/, /\b(janitorial|final clean)/, /\belevator/, /\bfenc/, /\bsignage/];
function tradeSplitTop(v, seps){ seps = seps || ',;\n'; var out = [], d = 0, cur = '', str = String(v == null ? '' : v); for (var i = 0; i < str.length; i++) { var c = str[i]; if (c === '(' || c === '[') d++; else if ((c === ')' || c === ']') && d > 0) d--; if (d === 0 && seps.indexOf(c) > -1) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out.filter(Boolean); }   /* patch TRADEEDIT: split a trade list on , ; and new lines, never inside ( ) — "Masonry (CMU, brick)" is one trade */
function tvList(v){ return (Array.isArray(v) ? v.map(function(x){ return x && typeof x === 'object' ? s(x.trade || x.name) : s(x); }) : tradeSplitTop(s(v))).map(function(x){ return low(x).replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
function jobTrades(j){ return tvList(j && j.tradesSought).concat(tvList((Array.isArray(j && j.tradeScopes) ? j.tradeScopes : []).filter(function(t){ return !(t && t.closed === true); }).map(function(t){ return t && t.trade; }))); }   /* patch TRADEEDIT: a trade closed for new bids does not show the job to new subs of it */
function tradeOne(a, b){ if (a === b || (a.length > 3 && b.indexOf(a) > -1) || (b.length > 3 && a.indexOf(b) > -1)) return true; return TRADE_SYN.some(function(rx){ return rx.test(a) && rx.test(b); }); }
function tradeFit(j, profile){
  const want = jobTrades(j); if (!want.length) return true;
  const mine = tvList((Array.isArray(profile && profile.trades) ? profile.trades : []).concat([s(profile && profile.trade)]).filter(Boolean)); if (!mine.length) return true;
  if (want.some(function(w){ return mine.some(function(m){ return tradeOne(w, m); }); })) return true;
  try { return TRC().same(jobTrades(j), mine, TRV()._vc ? TRV()._vc() : {}); } catch (e) { return false; }   /* patch SUBTRADES: the same master trade ("Cmu" = "Masonry (CMU / brick)") */
}
/* ── what a subcontractor may see ─────────────────────────────────────────── */
async function subScope(who){
  if (who.isSupplier) return supplierScope(who);   /* patch SUPPLIER */
  const me = who.profile.id;
  const [jobs, invites, myBids] = await Promise.all([
    listRows([eq('collection', 'jobs')]),
    listRows([eq('collection', 'invites'), inList('email', Array.from(new Set([low(who.email), low(who.profile.email)].filter(Boolean))))]),   /* patch SUBFLOW: a team member sees the jobs their COMPANY was invited to (was: only invites to their own e-mail) */
    listRows([eq('collection', 'bids'), eq('user_id', me)]).then(function(rs){ return rs.filter(function(r){ return !bmGone(r.data); }); })   /* patch MANUALBID: a withdrawn manual bid is not theirs to see */
  ]);
  /* patch SUBCO: an Owner-combined company (CRM 🏢 Combine → gc_kv gc_sub_cos): each person signs in with their own login and sees the
     COMPANY's invites and bids — a coworker's bid read-only (saveCollection keeps its user_id check) */
  let co = null; try { co = await require('./_lib/subco.js').siblings(who, { kvRead: kvRead, listRows: listRows, eq: eq, inList: inList }); } catch (e) { co = null; }
  if (co) {
    const [ci, cb] = await Promise.all([co.emails.length ? listRows([eq('collection', 'invites'), inList('email', co.emails)]).catch(function(){ return []; }) : [],
      co.userIds.length ? listRows([eq('collection', 'bids'), inList('user_id', co.userIds)]).then(function(rs){ return rs.filter(function(r){ return !bmGone(r.data); }); }).catch(function(){ return []; }) : []]);
    ci.forEach(function(r){ if (!invites.some(function(x){ return x.key === r.key; })) invites.push(r); });
    cb.forEach(function(r){ if (!myBids.some(function(x){ return x.key === r.key; })) { r._coworker = true; myBids.push(r); } });
  }
  const invited = new Set(invites.map(function(r){ return r.job_id; }));
  try { (await require('./_lib/bidnote.js').emailJobsOf(who)).forEach(function(id){ invited.add(id); }); } catch (e) {}   /* patch BIDNOTE: a job their e-mailed bid is on is theirs to see (one login: bid site + sub portal) */
  const bidOn = new Set(myBids.map(function(r){ return r.job_id; }));
  const visible = {}, biddable = {}, late = {}, lateCand = [];
  if (who.approved || who.mayBid) {   /* patch PORTALOPEN */
    jobs.forEach(function(r){
      const j = r.data || {};
      if (isDraft(j) || isGone(j)) return;   /* patch SYS2: a deleted bid job is gone for every sub, even one who bid on it */
      if (autoOpened(j) && !invited.has(r.id) && !bidOn.has(r.id)) return;   /* patch BIDAUTO */
      const canSee = (j.visibility || 'public') === 'public' || invited.has(r.id);   /* patch ALLPUBLIC (owner 12/22: "all subs can see all jobs public … some subs have the sign up wrong"): every public job, whatever trades are on their profile (was TRADEVIS). Who gets an invite / e-mail is unchanged */
      const open = CLOSED.indexOf(low(j.status)) < 0, past = dueOver(j);
      /* patch LATEALL (owner 12/1: "make it where everyone can send in late bids still"): a past-due job stays on the list of every sub who
         could see it (public + their trade, or invited) and takes a ⏰ late bid — the LATEBID / LATECODE "only if it was on their list" rule is
         off. ⏸ Close bidding and a closed / awarded job still stop new bids. (lateCand / onTheirList are kept for that old rule, unused.) */
      if (bidOn.has(r.id) || (canSee && open)) visible[r.id] = r;
      if (canSee && open && !j.biddingClosed) { biddable[r.id] = true; if (past) late[r.id] = true; }   /* patch PLANREQ-E: ⏸ Close bidding — still visible, no new bids · patch LATEBID: past due → a ⏰ late bid */
    });
    if (lateCand.length) {
      const on = await onTheirList(me, lateCand);
      lateCand.forEach(function(r){ if (!on.has(r.id)) return; visible[r.id] = r; if (!(r.data || {}).biddingClosed) { biddable[r.id] = true; late[r.id] = true; } });
    }
  }
  return { me: me, jobs: visible, biddable: biddable, late: late, invites: invites, myBids: myBids, company: co ? { name: co.name, people: co.emails.length + 1 } : undefined };
}
/* patch LATEBID (owner 11/23: "when jobs are past due they come off our bid list, subs can still send us a bid if they have it on their bid
   list in their portal from invite or they put it on their list to keep up with then they can send a late bid in but if they missed it
   completely it should never show to them"): a past-due job is on a sub's list when they were invited or bid on it (checked by the caller),
   tapped ✋ I'm bidding, asked for plans / info (📩), or opened it / downloaded a plan BEFORE the due date (activity 'view' / 'download' rows:
   the server stamps their time, the browser never sends it). Never anyone else's rows.
   patch LATECODE (owner 11/24: "late bids can come in after due date but not for people that didn't save or start working on the bid
   already"): only a sub who SAVED the job or STARTED WORKING on a bid keeps it after the due date —
     · ✋ I'm bidding (the bid site's / sub portal's "save it to my list": intents 'yes'),
     · a bid already sent (checked by the caller), a bid draft with something typed in (bid-draft, first saved before the due date),
     · a 📩 plan / info request, a question on the job (Q&A), a message to GrayCo on the job, a 📐 takeoff on its plans.
   A mere view / plan download, 🚫 Not bidding, or an invite they never acted on no longer counts — they get the same "not found" as anyone.
   Every row but the draft can only be written while the job is open to the sub (scope-checked on the server), so its time is not checked;
   the draft is saved by key, so its server-stamped first time must be at or before the due moment (an older draft without one counts). */
function draftHasWork(v){ v = v || {}; return !!(s(v.amount) || s(v.scope) || s(v.notes)); }
async function onTheirList(me, rows){
  const ids = rows.map(function(r){ return r.id; }), due = {}, out = new Set();
  rows.forEach(function(r){ due[r.id] = dueAt(r.data || {}); });
  const mine = function(c){ return listRows([eq('collection', c), eq('user_id', me), inList('job_id', ids)]).catch(function(){ return []; }); };
  const [ints, reqs, qs, msgs, drafts, tks, acts] = await Promise.all(['intents', 'planreqs', 'questions', 'messages', 'bid-draft', 'takeoffs', 'activity'].map(mine));
  const job = function(r){ return s(r.job_id || (r.data && r.data.jobId)); };
  ints.forEach(function(r){ const d = r.data || {}; if (d.intent === 'yes' && s(d.userId) === me) out.add(job(r)); });
  reqs.forEach(function(r){ const d = r.data || {}; if (s(d.userId) === me) out.add(job(r)); });
  qs.forEach(function(r){ const d = r.data || {}; if (s(d.userId) === me && s(d.body)) out.add(job(r)); });
  msgs.forEach(function(r){ const d = r.data || {}; if (d.senderRole === 'sub' && s(d.senderId) === me) out.add(job(r)); });
  drafts.forEach(function(r){ const d = r.data || {}, id = s(r.job_id), at = Date.parse(s(d.firstAt));
    if (s(r.user_id) === me && draftHasWork(d.value) && (!s(d.firstAt) || (at && due[id] && at <= due[id]))) out.add(id); });
  tks.forEach(function(r){ if (s(r.user_id) === me) out.add(job(r)); });
  /* patch LATEDL (owner 11/25: "yes if they download they can send late bid"): a plan downloaded (one file or ⬇ All plans) on or before the
     due moment keeps the job — the server stamps the activity row's time, the browser never sends it */
  acts.forEach(function(r){ const d = r.data || {}, id = s(r.job_id || d.jobId), at = Date.parse(s(d.at)); if (s(r.user_id) === me && d.kind === 'download' && at && due[id] && at <= due[id]) out.add(id); });
  out.delete('');
  return out;
}

/* ── patch SUPPLIER (owner 11/19: "Vendors, not subs, should also be able to have a portal and see these jobs for bid and their own jobs
   too. Basically a sub portal but for suppliers.") ── a supplier account (users row role 'supplier', signed up / approved like a sub):
   · sees only the jobs an admin opened for MATERIAL quotes (job.suppliersCanQuote, public or invited, open, not a draft) and the jobs
     they already quoted — the plans / specs / addenda subs see (_lib/subvis.js), the job's material list, never the trades' labor scopes,
     the bid form lines or anyone else's quote;
   · sends material quotes (mquotes: line items, lead time, valid until, notes, files) — never a labor bid; no COI needed (a W-9 helps);
   · sees their own POs (gc_kv gc_supplier_pos, sent ones) and supplier bills (invs type 'supplier') from the CRM, read-only, once GrayCo
     linked the account to the CRM vendor (crmVendorId; Suppliers → CRM record, a likely match by e-mail or tax ID offered). */
async function supplierScope(who){
  const me = who.profile.id;
  const [jobs, invites, mine] = await Promise.all([
    listRows([eq('collection', 'jobs')]),
    listRows([eq('collection', 'invites'), inList('email', Array.from(new Set([low(who.email), low(who.profile.email)].filter(Boolean))))]),   /* patch SUBFLOW: a team member sees the jobs their COMPANY was invited to (was: only invites to their own e-mail) */
    listRows([eq('collection', 'mquotes'), eq('user_id', me)])
  ]);
  const invited = new Set(invites.map(function(r){ return r.job_id; }));
  const quoted = new Set(mine.map(function(r){ return r.job_id; }));
  const visible = {}, quotable = {};
  if (who.approved) {
    jobs.forEach(function(r){
      const j = r.data || {};
      if (isDraft(j) || isGone(j)) return;   /* owner 11/24: "no not unpublished jobs — just the ones on the portal" */
      if (autoOpened(j) && !quoted.has(r.id)) return;   /* patch BIDAUTO: the Lead Inbox opened it, no person put it on the portal → not on the portal */
      /* patch SUPALL (owner 11/24: "all suppliers should see everything … every job … just the ones on the portal"): an approved supplier sees
         every job ON THE PORTAL — public or private, the 🧱 box ticked or not, open or closed (a closed one can't be quoted). Never a draft,
         a job no person put on the portal, or a deleted one. Still never the labor scopes, bid lines or anyone's bids (supplierJobView). */
      const canSee = true;
      const open = CLOSED.indexOf(low(j.status)) < 0;
      visible[r.id] = r;
      if (canSee && open && !j.quotesClosed) quotable[r.id] = true;
    });
  }
  return { me: me, jobs: visible, biddable: {}, quotable: quotable, invites: invites, myBids: [], myQuotes: mine, supplier: true };
}
/* what a supplier sees of a job: the sub view without the trades' labor scopes / bid form, plus the material list */
function supplierJobView(j, planItems){
  const v = subJobView(j, [], planItems);
  delete v.bidForm; delete v.bidLines; delete v.bidResultsSharing;   /* patch SUPSCOPE (owner 11/24, ABC's Tom: "unable to download … the scope of work attachments" — "all suppliers should see everything"): the trades' scopes of work and their files stay, so a supplier can quote the materials; never the bid form lines, anyone's bid or a price */
  v.materialList = noPrices(j.materialList);   /* patch BIDSITE3: never a price */
  return v;
}
const MQ_STATUS = ['submitted', 'accepted', 'declined'];   /* patch BIDMANUAL: + 'partial' (set only by bid-parts, never by a save) */
function mqLines(v){
  return arr(v).slice(0, 200).map(function(l, i){
    const qty = num(l.qty), price = num(l.unitPrice);
    return { id: s(l.id).slice(0, 40) || 'l' + (i + 1), desc: s(l.desc).slice(0, 300), spec: s(l.spec).slice(0, 300), qty: qty, unit: s(l.unit).slice(0, 20), unitPrice: money(price), total: money(qty * price) };   /* patch BIDSITE3: + spec (model / size / brand) */
  }).filter(function(l){ return l.desc; });
}
async function supplierWork(profile){
  const data = await crmData();
  const gone = deletedTest(data);
  const vendors = arr(data.vendors).filter(function(v){ return v && s(v.id) && !gone('vendors', v.id); });
  const v = profile.crmVendorId ? vendors.find(function(x){ return s(x.id) === s(profile.crmVendorId); }) : null;
  if (!v) return { linked: false, supplier: true };
  const names = new Set([norm(v.name), norm(v.company)].filter(Boolean));
  const isMine = function(name, id){ return (id && s(id) === s(v.id)) || (name && names.has(norm(name))); };
  const projects = arr(data.projects).filter(function(p){ return !gone('projects', p.id); });
  const projById = {}; projects.forEach(function(p){ projById[s(p.id)] = p; });
  let pos = []; try { pos = arr((await kvRead(['gc_supplier_pos'])).gc_supplier_pos); } catch (e) { pos = []; }
  const DRAFT = /^(waiting|needs-supplier|draft|cancel+ed|void|deleted)$/i;
  const poOut = pos.filter(function(po){ return po && isMine(po.supplier, po.vendorId) && !DRAFT.test(s(po.status)); }).map(function(po){
    const p = projById[s(po.pid)] || {};
    return { id: s(po.id), poNo: s(po.poNo), job: s(p.name), address: s(p.address || p.jobAddress), status: s(po.status), sentAt: ymd(po.sentAt || po.updatedAt || po.createdAt),
      items: arr(po.items).slice(0, 200).map(function(i){ return { desc: s(i.desc).slice(0, 300), qty: num(i.qty), unit: s(i.unit).slice(0, 20) }; }) };   /* no GrayCo cost */
  }).sort(function(a, b){ return b.sentAt.localeCompare(a.sentAt); });
  const seen = {};
  const bills = arr(data.invs).concat(arr(data.invoices)).filter(function(iv){
    if (!iv || low(iv.type) !== 'supplier' || gone('invs', iv.id) || seen[s(iv.id)]) return false; seen[s(iv.id)] = 1;
    return isMine(iv.supplier || iv.vendor || iv.company, iv.vendorId);
  }).map(function(iv){
    const paid = low(iv.status) === 'paid' || iv.paid === true, p = projById[s(iv.pid)] || {};
    return { id: s(iv.id), number: s(iv.invNum || iv.ref), job: s(p.name), po: s(iv.po || p.autoPO), amount: money(iv.amt), billDate: ymd(iv.billDate || iv.date), due: ymd(iv.dueDate || iv.due),
      state: paid ? 'paid' : low(iv.status) === 'void' ? 'void' : 'open', paidDate: paid ? ymd(iv.paidDate) : '', checkNo: paid ? s(iv.checkNo) : '' };
  }).filter(function(b){ return b.state !== 'void'; }).sort(function(a, b){ return (b.paidDate || b.billDate).localeCompare(a.paidDate || a.billDate); });
  const jobIds = {}; poOut.forEach(function(x){ if (x.job) jobIds[x.job] = 1; }); bills.forEach(function(x){ if (x.job) jobIds[x.job] = 1; });
  const sum = function(f){ return money(bills.filter(f).reduce(function(t, x){ return t + x.amount; }, 0)); };
  return { linked: true, supplier: true, crm: { name: s(v.name || v.company), email: low(v.email), phone: s(v.phone) },
    pos: poOut, bills: bills, jobs: Object.keys(jobIds).sort(), totals: { open: sum(function(x){ return x.state === 'open'; }), paidThisYear: sum(function(x){ return x.state === 'paid' && x.paidDate.slice(0, 4) === String(ctYear()); }) } };
}
/* the CRM's vendors (not subs) for linking a supplier account — staff only; tax ID last 4 for the "likely match" */
async function crmVendors(){
  const data = await crmData(), gone = deletedTest(data);
  return arr(data.vendors).filter(function(v){ return v && s(v.id) && v.isSub !== true && !gone('vendors', v.id); }).map(function(v){
    const tax = s(v.taxId || v.ein || v.tin).replace(/\D/g, '');
    return { id: s(v.id), name: s(v.name || v.company), email: low(v.email), phone: s(v.phone), cat: s(v.cat || v.category || v.trade), taxLast4: tax ? tax.slice(-4) : '' };
  }).sort(function(a, b){ return a.name.localeCompare(b.name); });
}

/* patch NOUNKNOWN: who each bid-site message thread is with, for staff — from every account row (confirmed or not), the archived copy of
   a deleted one, then the CRM's people (only when an account has no name); read-only */
function twAnnotate(all){
  return require('./_lib/threadwho.js').annotate(all, {
    users: async function(){ return (await listRows([eq('collection', 'users')])).map(function(r){ return r.data; }); },
    arch: async function(){ return (await listRows([eq('collection', 'acctarch')])).map(function(r){ return r.data; }); },
    crm: async function(){ return kvRead(['subs', 'vendors', 'customers', 'users', 'leads']); }
  }).catch(function(e){ console.warn('[subportal] threadwho', e.message); return all; });
}
async function staffUsers(){
  const [rows, staff] = await Promise.all([listRows([eq('collection', 'users')]), staffList()]);
  // Everyone on the staff list gets a profile, so they can be picked as PM / estimator.
  const have = new Set(rows.map(function(r){ return low(r.email); }));
  const crmPeople = staff.some(function(x){ return !have.has(x.email) && !KNOWN_STAFF[x.email]; }) ? await crmUsers() : [];
  const add = staff.filter(function(x){ return !have.has(x.email); }).map(function(x){
    const known = KNOWN_STAFF[x.email] || fromCrm(crmPeople, x.email);
    return { id: staffId(x.email), email: x.email, role: 'admin', approved: true, name: x.name || known.name || x.email,
      phone: known.phone || '', title: known.title || '', company: 'GrayCo Construction Services', trades: [],
      createdAt: new Date().toISOString() };
  });
  if (add.length) { await upsertRows(add.map(function(u){ return rowFor('users', u); }), 'subportal'); }
  const active = new Set(staff.map(function(x){ return x.email; }));
  return pickMark(await staffFill(rows.map(function(r){ return r.data; }).filter(function(u){ return !svUnconfirmed(u); }).concat(add).map(function(u){   /* SIGNUPVERIFY: an unconfirmed sign-up is no one's card yet */
    // someone taken off the staff list stops showing as a GrayCo contact
    if (u.role === 'admin' && !active.has(low(u.email))) return Object.assign({}, u, { role: 'former' });
    return u;
  })), staff);   /* patch CONTACTPHONE */   /* patch PICKROLES: pick.est / pick.pm */
}
/* patch PICKROLES (owner 12/10: "I added a new APM and superintendent that also can estimate. All APMs can estimate, so can PMs. If
   you're just an estimator you can only estimate."): the bid site's PM / Estimator pickers follow the CRM's roles (_lib/pickroles.js —
   the same rule as the CRM's pickers), never every sign-in on the staff list. Each GrayCo person on the list is marked
   pick: { est, pm } from their CRM people record (role, second role "Also works as", "Can estimate") and their gc_staff row (admin
   tier / profile). A person the CRM's people list can pick who has no GrayCo profile here (no sign-in on the staff list yet, or their
   e-mail is a sub's bid-site account — a 1099 superintendent's) is listed for the pickers too (pickOnly: nothing is written, it gives
   no access; the job keeps their st_ id, resolved through pickPeople). By role or the flag, never a name. */
function PR(){ return require('./_lib/pickroles.js'); }
async function pickPeople(staff){
  let crm = []; try { crm = await crmUsers(); } catch (e) { crm = []; }
  const st = arr(staff), on = {}; st.forEach(function(x){ if (x && x.email) on[low(x.email)] = x; });
  const extra = crm.filter(function(u){ const e = low(u && u.email); return u && okEmail(e) && !on[e] && u.active !== false && (PR().canEstimate(u) || PR().canPm(u)); })
    .map(function(u){ return { email: low(u.email), name: s(u.name), role: 'crm', active: true }; });
  return { crm: crm, all: st.concat(extra), extra: extra };
}
async function pickMark(list, staff){
  const pp = await pickPeople(staff), byE = {}; pp.crm.forEach(function(u){ const e = low(u && u.email); if (e && !byE[e]) byE[e] = u; });
  const stE = {}; arr(staff).forEach(function(x){ if (x && x.email) stE[low(x.email)] = x; });
  const mark = function(email, extra){ const p = PR().person(byE[email] || null, stE[email] || extra || null); return { est: PR().canEstimate(p), pm: PR().canPm(p) }; };
  const out = arr(list).map(function(u){ return u && u.role === 'admin' ? Object.assign({}, u, { pick: mark(low(u.email)) }) : u; });
  const have = {}; out.forEach(function(u){ if (u && u.role === 'admin') have[low(u.email)] = 1; });
  pp.all.forEach(function(x){
    const e = low(x.email); if (have[e] || !okEmail(e) || KNOWN_STAFF[e]) return;
    const c = byE[e] || {}, pick = mark(e); if (!pick.est && !pick.pm) return;
    have[e] = 1;
    const at = out.findIndex(function(u){ return u && s(u.id) === staffId(e); });   /* their old profile (taken off the sign-in list) */
    if (at > -1) { out[at] = Object.assign({}, out[at], { role: 'admin', approved: true, pickOnly: true, pick: pick }); return; }
    out.push({ id: staffId(e), email: e, role: 'admin', approved: true, pickOnly: true, name: s(c.name) || s(x.name) || e, phone: crmPhone(c) || '', title: s(c.title || c.role),
      company: 'GrayCo Construction Services', trades: [], pick: pick });
  });
  return out;
}
/* a save that changes a bid job's estimator / PM (or the PM waiting for an Owner): a GrayCo person the rule does not allow there is refused
   (an id that is no GrayCo person here — an old pick — is left as it is) */
function pickWants(rec, old){
  const ch = function(k){ return !!(rec && s(rec[k]) && s(rec[k]) !== s(old && old[k])); };
  const pend = rec && rec.pmPending && typeof rec.pmPending === 'object' && s(rec.pmPending.id) && !(old && old.pmPending && s(old.pmPending.id) === s(rec.pmPending.id)) ? s(rec.pmPending.id) : '';
  return { est: ch('estimatorId'), pm: ch('pmId'), pend: pend, any: ch('estimatorId') || ch('pmId') || !!pend };
}
/* the people index, read once per save (before the save's own loop) */
async function pickLoad(ctx){ if (!ctx.pickIdx) { const m = {}; (await staffUsers()).forEach(function(u){ if (u && u.role === 'admin' && u.pick) m[s(u.id)] = u; }); ctx.pickIdx = m; } return ctx.pickIdx; }
function pickCheck(rec, old, ctx){
  const w = pickWants(rec, old); if (!w.any || !ctx || !ctx.pickIdx) return;
  const ch = function(k){ return k === 'estimatorId' ? w.est : w.pm; }, pend = w.pend;
  const idx = ctx.pickIdx, no = function(id, kind){ const u = idx[s(id)]; return u && !u.pick[kind] ? u : null; };
  let u = ch('estimatorId') && no(rec.estimatorId, 'est');
  if (u) throw Fail(400, s(u.name) + ' cannot be the estimator: estimators, Project Managers, APMs, Owners and people marked "Can estimate" are.');
  u = (ch('pmId') && no(rec.pmId, 'pm')) || (pend && no(pend, 'pm'));
  if (u) throw Fail(400, s(u.name) + ' cannot be the PM: Project Managers, APMs and Owners are (an estimator only estimates).');
}

/* patch BIDEST (owner 11/19: "Estimator on bid portal should always default to [the Senior Estimator] when they are commercial bids, so his number is next
   to the PM number"): a commercial bid job (project type commercial or not set) with no estimator — or one no longer on GrayCo's staff —
   shows the Senior Estimator (the CRM's setting: Admin → 🧮 Senior Estimator / the one person with the Estimator role, _lib/estimator.js),
   never a name in the code. Only the view: _estAuto marks it, and a save keeps the job's own (empty) estimator until an admin picks one
   on ✎ Edit Job Details. */
function commercialJob(j){ const t = low(j && j.projectType); return !t || t === 'commercial'; }
async function seniorEst(ctx){
  if (ctx && ctx.senior !== undefined) return ctx.senior;
  let out = null;
  try {
    const email = low(await defaultEstimatorEmail(true));
    const staff = await staffList();
    const rows = (await listRows([eq('collection', 'users')])).filter(function(r){ return r.data && r.data.role === 'admin' && staff.some(function(x){ return x.email === low(r.email); }); });
    const hit = rows.find(function(r){ return low(r.email) === email; });
    out = { id: okEmail(email) && hit ? s(hit.id) : '', email: email, adminIds: rows.map(function(r){ return s(r.id); }) };
  } catch (e) { out = { id: '', email: '', adminIds: [] }; }
  if (ctx) ctx.senior = out;
  return out;
}
async function estFill(list, ctx){
  if (list) return list;   /* patch NOAUTO2 (owner 12/17: "He only gets commercial leads we assign him"): no estimator is shown by default — only the one a person picked */
  if (!arr(list).some(commercialJob)) return list;
  const se = await seniorEst(ctx);
  if (!se.id) return list;
  return list.map(function(j){
    if (!j || !commercialJob(j)) return j;
    const id = s(j.estimatorId);
    if (id && se.adminIds.indexOf(id) > -1) return j;
    return Object.assign({}, j, { estimatorId: se.id, _estAuto: true });
  });
}

/* ── patch BIDSITE3 (owner 11/20) E: "Subs can see supplier quotes' materials/specs/quantities (no supplier pricing, no our pricing) once
   we win the job, or during bidding if an admin per-job toggle 'Show supplier materials to subs while bidding' is on." ──
   v.supplierMaterials = [{ lines: [{ desc, spec, qty, unit }], leadTime }] — the accepted quotes when there are any, else every quote not
   declined; no supplier name, no price, no total. */
function materialsShown(j){ return !!j && (low(j.status) === 'won' || j.showSupplierMaterials === true); }
async function withSupplierMaterials(list){
  const ids = list.filter(materialsShown).map(function(j){ return j.id; });
  if (!ids.length) return list;
  const rows = await listRows([eq('collection', 'mquotes'), inList('job_id', ids)]);
  return list.map(function(j){
    if (!materialsShown(j)) return j;
    const qs = rows.filter(function(r){ return r.job_id === j.id; }).map(function(r){ return r.data || {}; }).filter(function(q){ return q.status !== 'declined'; });
    const acc = qs.filter(function(q){ return q.status === 'accepted' || q.status === 'partial'; }), use = acc.length ? acc : qs;   /* patch BIDMANUAL: + partly accepted (its accepted lines only) */
    const out = use.map(function(q){ const ok = q.status === 'partial' ? BPT().acceptedParts(q, 'mquotes').map(function(p){ return p.key; }) : null; return { lines: arr(q.lines).filter(function(l, i){ return !ok || ok.indexOf('l:' + (s(l.id) || String(i + 1))) > -1; }).map(function(l){ return { desc: s(l.desc), spec: s(l.spec), qty: num(l.qty), unit: s(l.unit) }; }).filter(function(l){ return l.desc; }), leadTime: s(q.leadTime) }; }).filter(function(q){ return q.lines.length; });
    return out.length ? Object.assign({}, j, { supplierMaterials: out }) : j;
  });
}
/* patch BIDINBOX: 💬 Messages of the staff bid site (every bid job in one list) and the project next to a message — _lib/bidinbox.js; the saving is saveCollection / planReqAct as before */
function bidInboxDeps(who, ctx){
  return { getRow: getRow, listRows: listRows, eq: eq, inList: inList, upsertRows: upsertRows, now: function(){ return Date.now(); }, onJob: onJob, contacts: planReqContacts, crmData: poData, subOf: crmSubFor, sign: signAll,
    saveCollection: function(key, l){ return saveCollection(who, key, l, [], ctx); }, planReqAct: planReqAct, plansOf: function(id){ return loadKey(who, 'plans:' + id, ctx); },
    everyJob: async function(){ if (ctx.biAll === undefined) ctx.biAll = (await deskOf(who, ctx)).office === true || (await sgRole(who)).edit === true; return ctx.biAll; },
    same: function(a, b){ return require('./_lib/trades.js').same(a, b); },
    sheetsOf: async function(id){ const r = await getRow('planscope', id); return arr(r && r.data && r.data.sheets); },
    putNew: async function(row){ return bidInboxPut('?on_conflict=key', 'POST', 'resolution=ignore-duplicates,', [{ key: row.collection + '/' + row.id, collection: row.collection, id: row.id, data: row.data, updated_at: new Date().toISOString(), updated_by: who.email }]); },
    putOver: async function(col, id, token, data){ return bidInboxPut('?' + eq('key', col + '/' + id) + '&' + eq('data->>token', token), 'PATCH', '', { data: data, updated_at: new Date().toISOString(), updated_by: who.email }); },
    gcReplies: async function(pids){ const r = await fetch(sbUrl() + '/rest/v1/gc_portal_msg?select=project_id,party,author,text,created_at&side=eq.gc&project_id=in.(' + pids.slice(0, 80).map(function(x){ return '"' + s(x).replace(/"/g, '') + '"'; }).join(',') + ')&order=created_at.desc&limit=400', { headers: H() });
      return r.ok ? arr(await r.json()) : []; } };
}
async function bidInboxPut(q, method, prefer, b){   /* true = this call wrote the row */
  const r = await fetch(sbUrl() + '/rest/v1/sp_rows' + q, { method: method, headers: H({ Prefer: prefer + 'return=representation' }), body: JSON.stringify(b) });
  if (!r.ok) throw Fail(502, 'Database write failed (' + r.status + ').'); const l = await r.json().catch(function(){ return []; }); return Array.isArray(l) && l.length === 1;
}
async function loadKey(who, key, ctx){
  const parts = key.split(':');
  const head = parts[0];
  if (key === 'bidinbox') return who.isAdmin && (await deskOf(who, ctx)).sub ? require('./_lib/bidinbox.js').view(bidInboxDeps(who, ctx), who).catch(function(e){ console.warn('[subportal] bidinbox', e.message); return { err: true }; }) : null;   /* patch BIDINBOX */
  if (key === 'planreqs') {   /* plans requests: GrayCo sees all, a sub only their own */
    if (who.isAdmin) return (await listRows([eq('collection', 'planreqs')])).map(function(r){ return r.data; });
    if (!who.profile) return [];
    if (!who.approved && !who.mayBid) return [];   /* patch PORTALOPEN */
    return (await listRows([eq('collection', 'planreqs'), eq('user_id', who.profile.id)])).map(function(r){ return subReqView(r.data); });   /* patch PLANREQ: their own, never anyone else's */
  }
  if (key === 'intents') {   /* patch INVONCE: the subs' "Are you bidding?" answers — GrayCo staff only; a sub gets their own through my-bidstate, never anyone else's */
    if (!who.isAdmin) return [];
    return require('./_lib/bidintent.js').staffView((await listRows([eq('collection', 'intents')])).map(function(r){ return r.data; }));
  }
  if (COLLECTIONS.indexOf(key) > -1) {
    if (who.isAdmin) {
      if (key === 'users') { const us = await staffUsers(), se = await seniorEst(ctx);   /* patch BIDEST: who the Senior Estimator is (the edit form's default) */
        const may = await spMay(who, ctx);   /* patch SUBPRICE: a sub's prices only for Owners / executives / office / estimators / PMs */
        return us.map(function(u){ return se.id && u && u.id === se.id && u.role === 'admin' ? Object.assign({}, u, { seniorEstimator: true }) : u; }).map(function(u){ return may ? u : spStrip(u); }); }
      if (key === 'jobs') {   /* patch BIDPO: the CRM's PO on every job (+ what an admin needs to link one) */
        const list = (await listRows([eq('collection', 'jobs')])).map(function(r){ return r.data; });
        const ps = await poSync(list, { by: who.email });
        const vw = [];   /* patch BIDFORM: staff not on a job (a PM …) get it without its staff-only files */
        for (const j of ps.jobs) { const pv = poView(j, j && ps.info[j.id], ps.data); vw.push(j && !(await staffSeesForms(who, j, ctx)) ? noStaffFiles(pv) : pv); }
        /* patch BIDSHOW: the same bid posted twice (same lead / exact PO) — each job names its twins; the page lists the bids of all of them */
        try { const tw = require('./_lib/bidshow.js').twins(list); vw.forEach(function(j){ if (j && tw[j.id]) j.sameBid = tw[j.id].map(function(id){ const o = list.find(function(x){ return x && x.id === id; }) || {}; return { id: id, title: s(o.title), status: s(o.status) }; }); }); } catch (e) {}
        /* patch PORTALONLY (owner 12/11: "ONLY PORTAL JOBS SHOW HERE"): each job says whether it was EVER on the bid portal (a person
           put it up, made it on the bid site after 11/12, or a sub / person did something on it) — read time only, nothing stored
           changes; the staff list hides the rest. One list read per collection. A failed read leaves the field off (= shown). */
        try {
          const rd = function(c){ return listRows([eq('collection', c)]).catch(function(){ return null; }); };
          const got = await Promise.all(['invites', 'bids', 'questions', 'planreqs', 'mquotes', 'plans'].map(rd));
          if (got.every(function(x){ return Array.isArray(x); })) {
            const PO = require('./_lib/portalonly.js'), c = PO.activity({ invites: got[0], bids: got[1], questions: got[2], planreqs: got[3], mquotes: got[4], plans: got[5] });
            const byId = {}; list.forEach(function(j){ if (j && j.id) byId[j.id] = j; });
            vw.forEach(function(j){ if (j && j.id) j.everOnPortal = PO.everOnPortal(byId[j.id] || j, c(j.id)); });
          }
        } catch (e) {}
        return estFill(vw, ctx);   /* patch BIDEST */
      }
      const all = (await listRows([eq('collection', key)])).map(function(r){ return r.data; }).filter(function(d){ return !((key === 'bids' || key === 'mquotes') && bmGone(d)); });   /* patch MANUALBID: a withdrawn manual bid is kept (archived), listed only under Withdrawn */
      if (key === 'invites') {   /* patch INVONCE: an invite to a bid-site account that is pending / denied / archived (not a staff hand-add) → notApproved: the list folds it under "Not approved (N)", no Copy Link */
        const st = {}; (await listRows([eq('collection', 'users')])).forEach(function(r){ const d = r.data || {}; if (/^(sub|supplier)$/.test(s(d.role))) st[low(d.email)] = require('./_lib/invonce.js').statusOf(d, null); });
        return all.map(function(d){ const x = d && st[low(d.email)]; return x && !d.manual ? Object.assign({}, d, { notApproved: x }) : d; });
      }
      if (key === 'messages') return twAnnotate(all);   /* patch NOUNKNOWN: each thread's name (never "Unknown") — _lib/threadwho.js */
      return key === 'bids' ? embMerge(all) : all;   /* patch BIDSITEOK: + the bids e-mailed to bids@ (staff only) */
    }
    const sc = ctx.scope || (ctx.scope = await subScope(who));
    if (key === 'users') {
      const all = await listRows([eq('collection', 'users')]);
      const staff = new Set((await staffList()).map(function(x){ return x.email; }));
      if (!ctx.viewer) ctx.viewer = viewerOf(who);   /* patch FAVPHONE */
      const fpOk = await viewerPreferred(ctx.viewer, ctx);
      return (function(l){ return fpOk ? l : favStripUsers(l, sc.me); })(phoneGateUsers(await staffFill(all.filter(function(r){ return r.id === sc.me || (r.data.role === 'admin' && staff.has(low(r.email))); })
        .map(function(r){ return r.id === sc.me ? require('./_lib/signupdeny.js').subView(r.data) /* patch DENYREASON */ : pick(r.data, STAFF_PUBLIC_FIELDS); })), await phoneHidden(ctx)));   /* patch CONTACTPHONE2: no admin's phone */   /* patch CONTACTPHONE: a staff member's work phone / title from the CRM people list */
    }
    if (key === 'mquotes') return sc.supplier ? sc.myQuotes.filter(function(r){ return !bmGone(r.data); }).map(function(r){ return quietPick(BPT().subView(r.data, 'mquotes')); }) : [];   /* patch AWARDWON */   /* patch BIDMANUAL: which lines were accepted, no GrayCo names */   /* patch SUPPLIER: their own quotes only */
    if (key === 'jobs' && !ctx.viewer) ctx.viewer = viewerOf(who);   /* patch FAVPHONE: phoneGateJobs strips staff phones unless ⭐ Preferred */
    if (key === 'jobs' && sc.supplier) {   /* patch SUPPLIER */
      const ps = await poSync(Object.keys(sc.jobs).map(function(id){ return sc.jobs[id].data; }), { noAssign: true, by: 'bidpo-sync' });
      const pi = await planItemsFor(Object.keys(sc.jobs));   /* patch BIDFORM */
      return phoneGateJobs((await estFill(ps.jobs, ctx)).map(function(j){ const v = supplierJobView(j, pi[j.id]); v.quotable = !!sc.quotable[j.id]; return v; }), ctx);   /* patch CONTACTPHONE2 */
    }
    if (key === 'bids' && sc.supplier) return [];
    if (key === 'jobs') { const tr = who.profile && Array.isArray(who.profile.trades) ? who.profile.trades : [];   /* patch SYS2 */
      const ps = await poSync(Object.keys(sc.jobs).map(function(id){ return sc.jobs[id].data; }), { noAssign: true, by: 'bidpo-sync' });   /* patch BIDPO: the CRM's PO (never a new one from a sub's load) */
      const pi = await planItemsFor(Object.keys(sc.jobs));   /* patch BIDFORM: the plan list's own 🔒 marks */
      try { const jl = Object.keys(sc.jobs).map(function(id){ return sc.jobs[id].data; }); await Promise.all([require('./_lib/driveopen.js').sweep(jl, 4000), DPF().lazy(jl, 3000).catch(function(){ return []; })]); } catch (e) {}   /* patch PLANTAKEOFF: + their jobs' Drive links copied to PDFs (handed off; the page waits ≤ 3 s) */   /* patch DRIVEOPEN2: their jobs' Drive links open for anyone with the link */
      let psoBy = {}; try { psoBy = PSO().forSub(await PSO()._D.ofSub(sc.me), sc.me); } catch (e) { psoBy = {}; }   /* patch PSOFFER: GrayCo's 💲 offers to THIS sub (allow-listed; their own trade only) */
      return phoneGateJobs(await withSupplierMaterials((await estFill(ps.jobs, ctx)).map(function(j){   /* patch CONTACTPHONE2: no admin's phone */   /* patch BIDEST: the Senior Estimator next to the PM · patch BIDSITE3: + supplier materials */
        const myTr = require('./_lib/invonce.js').uniq([].concat.apply([], sc.invites.filter(function(r){ return s(r.job_id) === s(j.id) && r.data && !r.data.archivedAt; }).map(function(r){ return (Array.isArray(r.data.trades) ? r.data.trades : []).map(s); })));   /* patch INVONCE: every trade their company was invited for on this job */
        const v = PSO().attach(subJobView(j, myTr.length ? tr.concat(myTr) : tr, pi[j.id]), psoBy[j.id]);   /* patch PSOFFER */
        if (myTr.length) v.myTrades = myTr;
        try { const af = TRC().areaFit(j, who.profile, TRV()._vc()); if (af !== 'unknown') v.areaFit = af; } catch (e) {}   /* patch SUBTRADES: 📍 in / outside their service area (ranked, never hidden) */
        if (dueOver(j)) { v.pastDue = true; if (sc.late && sc.late[j.id]) v.lateBid = true; else v.biddingClosed = true; }   /* patch SUBFLOW · LATEBID: past due → a ⏰ late bid when it is on their list, else "Bidding is closed" (the server refuses it too) */
        if (ps.data && !(v.siteWalk && v.siteWalk.date)) { try { const w = BPO().crmSiteWalk(j, ps.data); if (w) v.siteWalk = { date: w.date, time: w.time, location: w.location, mandatory: w.mandatory }; } catch (e) {} }   /* the CRM's site walk when the bid site has none */
        return v;
      })), ctx); }
    if (key === 'acks') return (await listRows([eq('collection', 'acks'), eq('user_id', sc.me)])).map(function(r){ return r.data; });
    if (key === 'bids') return require('./_lib/bidnote.js').forSub(who, sc, await bidsWithResults(sc));   /* patch BIDNOTE: GrayCo's notes as the sub sees them + their own e-mailed bids */
    if (key === 'messages') {
      if (!who.approved) return [];
      const own = (await listRows([eq('collection', 'messages'), eq('user_id', sc.me)])).map(function(r){ return r.data; });
      return own.concat(await crmReplies(who, sc).catch(function(){ return []; }));   /* patch SUBMSG: GrayCo's replies in the CRM job's messages */
    }
    if (key === 'invites') return sc.invites.map(function(r){ return pick(r.data, ['id', 'jobId', 'email', 'usedAt', 'usedBy', 'trades']); });   /* patch INVONCE: + the trades THEY were invited for */
    if (key === 'questions') {
      /* 33.151 pre-bid Q&A: their own questions, and every ANSWERED question GrayCo shared with all bidders —
         someone else's never with a name, company or private part */
      if (!who.approved) return [];
      const ids = Object.keys(sc.jobs); if (!ids.length) return [];
      return (await listRows([eq('collection', 'questions'), inList('job_id', ids)])).map(function(r){ return r.data; })
        .filter(function(q){ return q.userId === sc.me || (q.visibility === 'public' && s(q.answer)); })
        .map(function(q){ return q.userId === sc.me ? pick(q, QUESTION_FIELDS.concat(['userId'])) : Object.assign(pick(q, QUESTION_FIELDS), { userId: '', mine: false, attachments: [] }); })   /* the asker's own files could show who they are */
        .map(function(q){ return Array.isArray(q.answerAttachments) ? Object.assign(q, { answerAttachments: BFL().forSubs(q.answerAttachments, '') }) : q; });   /* patch BIDFORM: a bid form attached to an answer stays GrayCo's */
    }
    return [];   // estimates, activity, links: GrayCo only
  }
  if (head === 'plans' && parts.length === 2) {
    if (!who.isAdmin) { const sc = ctx.scope || (ctx.scope = await subScope(who)); if (!sc.jobs[parts[1]]) return [];
      try { await DPF().lazy([sc.jobs[parts[1]].data], 3000); } catch (e) {}   /* patch PLANTAKEOFF: a missing / old Drive PDF copy → made now (≤ 3 s; the rest on a later load) */
      const r0 = await getRow('plans', parts[1]); return r0 ? subPlans(r0.data.items, sc.jobs[parts[1]].data) : []; }   /* patch BIDVIS */
    const r = await getRow('plans', parts[1]);
    if (r) { const jr = await getRow('jobs', parts[1]).catch(function(){ return null; }); if (jr && !(await staffSeesForms(who, jr.data, ctx))) return planItemsNoStaff(r.data.items, jr.data); }   /* patch BIDFORM */
    return r ? arr(r.data.items) : [];
  }
  if (head === 'subdocs' && parts.length === 2) {
    if (parts[1] === '*') {
      if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
      const out = {};
      (await listRows([eq('collection', 'subdocs')])).forEach(function(r){ out[r.id] = arr(r.data.items); });
      return out;
    }
    if (!who.isAdmin && parts[1] !== who.profile.id) throw Fail(403, 'Not your documents.');
    const r = await getRow('subdocs', parts[1]);
    const items = r ? arr(r.data.items) : [];
    if (who.isAdmin || !who.profile || who.isSupplier) return items;
    return withCrmPapers(who.profile, items);   /* patch PAPERS1: the CRM sub record is the truth — a newer paper on file there shows (and counts) here */
  }
  if (head === 'takeoff' && parts.length >= 4) {
    if (!who.isAdmin && parts[1] !== who.profile.id) throw Fail(403, 'Not your takeoff.');
    const r = await getRow('takeoff', parts.slice(1).join(':'));
    return r ? r.data.value : null;
  }
  if (head === 'bid-draft' && parts.length === 3) {
    if (!who.isAdmin && parts[2] !== who.profile.id) throw Fail(403, 'Not your draft.');
    const r = await getRow('bid-draft', parts[1] + ':' + parts[2]);
    return r ? r.data.value : null;
  }
  throw Fail(400, 'Unknown record: ' + key);
}

// A sub's own bids, plus — only where GrayCo turned on results sharing for that job — their
// place among the bids (and, for "full", the amounts with no names). Nothing else of anyone else.
async function bidsWithResults(sc){
  const mine = sc.myBids.map(function(r){ const b = quietPick(BRV().subView(BPT().subView(clone(r.data), 'bids')));   /* patch AWARDWON */   /* patch BIDPDF2: "Under review" / "Included" / "Not included" only */ if (r._coworker || s(r.user_id) !== s(sc.me)) { b.coworker = s(r.data && (r.data.userName || r.data.userEmail)) || 'a coworker'; b.readOnly = true; require('./_lib/bidalts.js').coworkerView(b); } return b; });   /* patch BIDALTS: a coworker's copy — no alternates, no files */   /* patch BIDMANUAL: which parts were accepted, no GrayCo names · patch SUBCO: a coworker's bid (same company) — read-only */
  const shareJobs = mine.map(function(b){ return sc.jobs[b.jobId] && sc.jobs[b.jobId].data; })
    .filter(function(j){ return j && j.bidResultsSharing && j.bidResultsSharing !== 'private'; })
    .map(function(j){ return j.id; });
  if (!shareJobs.length) return mine;
  const all = await listRows([eq('collection', 'bids'), inList('job_id', Array.from(new Set(shareJobs)))]);
  mine.forEach(function(b){
    const job = sc.jobs[b.jobId] && sc.jobs[b.jobId].data;
    if (!job || !job.bidResultsSharing || job.bidResultsSharing === 'private') return;
    const sorted = all.filter(function(r){ return r.job_id === b.jobId && !bmGone(r.data) && (!BRV().held(r.data) || r.data.id === b.id); })   /* patch BIDPDF2: a bid waiting on the estimator (or not included) is not counted */.map(function(r){ return r.data; })   /* patch MANUALBID */
      .sort(function(x, y){ const px = BRV().priced(x), py = BRV().priced(y); return (py - px) || num(x.amount) - num(y.amount); });   /* patch BIDPDF3: "no amount yet" (a PDF bid) after the priced bids */
    b._rank = sorted.findIndex(function(x){ return x.id === b.id; }) + 1;
    b._total = sorted.length;
    if (job.bidResultsSharing === 'full') {
      b._amounts = sorted.map(function(x){ return { amount: BRV().priced(x) && !x.amountStaff ? num(x.amount) : null, accepted: !!x.accepted, mine: x.id === b.id }; });
    }
  });
  return mine;
}

/* ── saving ───────────────────────────────────────────────────────────────── */
async function saveCollection(who, key, upsert, del, ctx){
  upsert = Array.isArray(upsert) ? upsert.filter(function(x){ return x && typeof x === 'object' && okId(x.id); }) : [];
  del = Array.isArray(del) ? del.filter(okId) : [];
  if (key === 'bids' && !who.isAdmin && who.profile) upsert = await require('./_lib/bidnote.js').emRevise(who, upsert);   /* patch BIDNOTE: their own e-mailed bid updated on the site → a new bid-site bid (the e-mail kept) */
  if (key === 'bids') { upsert = upsert.filter(function(x){ return !/^em_/.test(s(x.id)); }); del = del.filter(function(id){ return !/^em_/.test(s(id)); }); }   /* patch BIDSITEOK: an e-mailed bid lives on its e-mail (Accept / Decline: bid-parts) */
  upsert.forEach(cleanFiles);
  upsert.forEach(function(x){ if (JSON.stringify(x).length > MAX_ROW) throw Fail(413, 'That record is too big to save.'); });
  const existing = {};
  const ids = upsert.map(function(x){ return x.id; }).concat(del);
  if (ids.length) {
    for (let i = 0; i < ids.length; i += 100) {
      (await listRows([inList('key', ids.slice(i, i + 100).map(function(id){ return key + '/' + id; }))]))
        .forEach(function(r){ existing[r.id] = r; });
    }
  }
  const notes = [];   // e-mails to send after the save
  const apprLog = [];   /* patch APPRDONE: sign-up decisions made here → 📜 approvals history, after the save */
  const removedNow = [];   /* patch SUBSEC: accounts denied / deleted here → out of both sites, after the save */
  let goneW = null;   /* patch SUBSEC: is this GrayCo person an admin by role (a previously removed sign-up needs one to approve it)? */
  let rows = [], dropKeys = [], refused = null;
  const bfHide = {};   /* patch BIDFORM: the jobs this staff member was given without their staff-only files */
  if (who.isAdmin) await deskSave(who, key, upsert, del, existing, ctx || {});   /* patch DOORGUARD */
  if (who.isAdmin && key === 'jobs') { for (const id of Object.keys(existing)) { try { if (!(await staffSeesForms(who, existing[id].data, ctx))) bfHide[id] = true; } catch (e) {} } }

  if (who.isAdmin) {
    if (key === 'users') {
      const staff = new Set((await staffList()).map(function(x){ return x.email; }));
      for (const rec0 of upsert) {
        const rec = Object.assign({}, rec0);
        delete rec.password;
        const old = existing[rec.id] && existing[rec.id].data;
        rec.email = old ? low(old.email) : low(rec.email);
        if (!okEmail(rec.email)) continue;
        if (!old && (rec.role === 'admin' || staff.has(rec.email))) continue;   // GrayCo people come from Team access in the CRM
        rec.role = staff.has(rec.email) ? 'admin' : (old && old.role === 'admin' ? 'former' : ((old ? old.role : rec.role) === 'supplier' ? 'supplier' : 'sub'));   /* patch SUPPLIER: a supplier stays one */
        /* patch MOVESUP (owner 11/23: "be able to move people to a supplier if I click their profile"): an admin's explicit move between
           sub and supplier (rec._moveTo) — the only way the role changes; who / when kept in roleHistory (never cleared) */
        const mv = s(rec0._moveTo); delete rec._moveTo;
        if (old && (mv === 'supplier' || mv === 'sub') && (old.role === 'sub' || old.role === 'supplier') && old.role !== mv) {
          rec.role = mv;
          rec.roleHistory = arr(old.roleHistory).concat([{ from: old.role, to: mv, at: new Date().toISOString(), by: who.email }]).slice(-50);
          if (mv === 'supplier' && old.approved === true) rec.approved = true;
        } else if (old) rec.roleHistory = old.roleHistory;
        if (old) { rec.authUserId = old.authUserId; rec.createdAt = old.createdAt || rec.createdAt; }
        if (rec.workTypes !== undefined) rec.workTypes = BKD().cleanWorkTypes(rec.workTypes);   /* patch BIDKINDS */
        if (old) SP_FIELDS.forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });   /* patch SUBPRICE: only the sub writes their description / prices */
        ['schedTextsOn', 'schedTextsAt'].forEach(function(k){ if (old && old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });   /* patch SCHEDPLUS: only the sub turns their reminder texts on / off */
        if (old) ['signinDisabled', 'signinDisabledAt', 'signinDisabledBy', 'signedOutAt', 'signedOutBy', 'tempPasswordAt', 'tempPasswordBy'].forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });   /* patch SUBACCT: only Admin → 🔐 Sub portal accounts sets these */
        if ((rec.role === 'sub' || rec.role === 'supplier') && rec.approved === true && old && old.approved !== true && old.prevRemoved) {   /* patch SUBSEC */
          if (!goneW) goneW = await sbkWho(who);
          if (!GONE().canRestore(goneW)) throw Fail(403, 'This sign-up was removed before (' + GONE().flagLine(old.prevRemoved) + '). Only an admin can approve it.');
          rec.prevRemoved = Object.assign({}, old.prevRemoved, { approvedBy: who.email, approvedAt: new Date().toISOString() });
          if (/^rm_/.test(s(old.prevRemoved.id))) { try { await GONE().release(old.prevRemoved.id, { email: who.email, name: goneW.name }, 'new sign-up approved', s(old.company)); } catch (e) {} }
        } else if (old && old.prevRemoved) rec.prevRemoved = old.prevRemoved;
        if ((rec.role === 'sub' || rec.role === 'supplier') && rec.approved === true && old && old.approved !== true) { notes.push({ kind: 'approved', user: rec }); rec.mustFinish = true; rec.mustFinishAt = new Date().toISOString(); }   /* patch SUBTRADES: approved from now on → "Finish your profile" when the description / service area is missing */
        else if (old && old.mustFinish !== undefined) { rec.mustFinish = old.mustFinish; rec.mustFinishAt = old.mustFinishAt; }
        /* patch APPRDONE: approved / revoked on the bid site's own Pending Approvals / Approved Subs → stamped (who / where / when), so the CRM's
           ✅ Approvals card closes on every computer and 📜 history shows it; a revoked sub is DENIED (bidsRevoked), never a "new sign-up" card again */
        if ((rec.role === 'sub' || rec.role === 'supplier') && old && (old.approved === true) !== (rec.approved === true)) {
          const nowA = new Date().toISOString(), byA = s(who.profile && who.profile.name) || who.email, okA = rec.approved === true;
          if (okA) Object.assign(rec, { bidsRevoked: false, bidsApprovedAt: nowA, bidsApprovedBy: byA, vetPending: false, vettedAt: nowA, vettedBy: byA });
          else Object.assign(rec, { bidsRevoked: true, bidsRevokedAt: nowA, bidsRevokedBy: byA });
          Object.assign(rec, require('./_lib/apprdone.js').stamp({}, okA, 'the bid site', byA, nowA));
          apprLog.push.apply(apprLog, [{ key: 'bp:su:' + s(rec.id), src: 'bp', kind: rec.role === 'supplier' ? 'Supplier sign-up' : 'Sub sign-up', title: (okA ? 'Sign-up approved: ' : 'Access revoked: ') + (s(rec.company) || s(rec.name) || 'a sub'), decision: okA ? 'approved' : 'denied', by: byA, email: low(who.email), role: 'admin', note: 'on the bid site' }]);
        }
        rows.push(rowFor('users', rec));
      }
      for (const id of del) {
        const old = existing[id] && existing[id].data;
        if (!old || old.role === 'admin') continue;
        /* patch APPRDONE: Deny / delete on the bid site — a copy of the account is kept for good (collection 'acctarch', as the 🔁 new-account
           archive), and the decision goes in 📜 approvals history (the CRM's ✅ Approvals card closes: the sign-up is gone from the list) */
        if (old.role === 'sub' || old.role === 'supplier') {
          const nowD = new Date().toISOString(), byD = s(who.profile && who.profile.name) || who.email;
          rows.push(rowFor('acctarch', Object.assign({}, old, { id: s(old.id) + '.' + Date.now().toString(36), profileId: s(old.id), archivedAt: nowD, archivedBy: low(who.email), archivedOn: 'the bid site', archivedWhy: old.approved === true ? 'deleted on the bid site' : 'sign-up denied on the bid site' })));
          if (old.approved !== true) apprLog.push.apply(apprLog, [{ key: 'bp:su:' + s(old.id), src: 'bp', kind: old.role === 'supplier' ? 'Supplier sign-up' : 'Sub sign-up', title: 'Sign-up denied: ' + (s(old.company) || s(old.name) || 'a sub'), decision: 'denied', by: byD, email: low(who.email), role: 'admin', note: 'on the bid site (account removed — a copy is archived)' }]);
        }
        dropKeys.push('users/' + id, 'subdocs/' + id);
        if (old.authUserId && !staff.has(low(old.email))) await deleteAuthUser(old.authUserId);
        if (old.role === 'sub' || old.role === 'supplier') removedNow.push(old);   /* patch SUBSEC */
      }
    } else {
      let poD = null, poAll = [];   /* patch BIDPO: the CRM's lists for the PO of the jobs being saved */
      if (key === 'jobs' && upsert.length) { try { poD = await poData(); poAll = (await listRows([eq('collection', 'jobs')])).map(function(r){ return r.data || {}; }); } catch (e) { poD = null; } }
      const bsf = key === 'jobs' && upsert.length ? await bsfPrep(who, upsert, existing, poAll, ctx) : { links: {}, pmRule: {} };
      /* patch ADMINPOST (owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to estimator"): is the GrayCo person
         saving an Owner / admin / executive by ROLE (every GrayCo person is "admin" on the bid site — that is not it)? Asked only when a job
         here could be going on the portal now (_lib/adminpost.js) */
      let apPoster = null;
      if (key === 'jobs' && upsert.some(function(r){ return r && !APOST().onPortal(existing[r.id] && existing[r.id].data); })) { try { apPoster = await APOST().posterOf({ email: who.email, name: s(who.profile && who.profile.name) }); } catch (e) { apPoster = null; } }   /* patch BSFILL: no second job; "Use this" links the CRM record */
      if (key === 'jobs' && upsert.some(function(r){ return r && pickWants(r, existing[r.id] && existing[r.id].data).any; })) await pickLoad(ctx);   /* patch PICKROLES */
      if (key === 'questions') {
        const jobNums = {};
        for (const rec0 of upsert) {
          const old = existing[rec0.id] && existing[rec0.id].data;
          const rec = Object.assign({}, old || {}, rec0);
          if (old) ['userId', 'userName', 'userCompany', 'at', 'body', 'attachments'].forEach(function(k){ rec[k] = old[k]; });   /* what the sub asked stays as asked */
          rec.visibility = rec.visibility === 'public' ? 'public' : 'private';
          if (s(rec.answer) && (!old || s(old.answer) !== s(rec.answer))) { rec.answeredAt = new Date().toISOString(); rec.answeredBy = who.profile && who.profile.name || who.email; notes.push({ kind: 'sf-done', what: 'question', id: rec.id, by: who.email }); }   /* patch SUBFLOW: its To-Do is done */
          if (rec.visibility === 'public' && s(rec.answer) && !rec.num) {
            if (!(rec.jobId in jobNums)) jobNums[rec.jobId] = Math.max(0, ...(await listRows([eq('collection', 'questions'), eq('job_id', rec.jobId)])).map(function(r){ return Number(r.data.num) || 0; }));
            rec.num = ++jobNums[rec.jobId];
          }
          /* an answer to all bidders e-mails every invited / bidding sub — only after a person approves it (owner rule) */
          if (rec.visibility === 'public' && s(rec.answer) && !rec.noticeStatus) rec.noticeStatus = process.env.PORTAL_AUTO_EMAIL === '1' ? 'approve' : 'waiting';
          if (rec.noticeStatus === 'approve' && (!old || old.noticeStatus !== 'sent')) { notes.push({ kind: 'answer-to-bidders', q: rec }); rec.noticeStatus = 'sent'; rec.noticeSentAt = new Date().toISOString(); rec.noticeBy = who.email; }
          if (rec.visibility === 'private' && rec.noticeStatus === 'waiting') delete rec.noticeStatus;
          rows.push(rowFor('questions', rec));
        }
      } else if (key === 'mquotes') {   /* patch SUPPLIER: GrayCo marks a material quote accepted / declined (with a note); the supplier's lines stay as sent */
        for (const rec0 of upsert) {
          const old = existing[rec0.id] && existing[rec0.id].data; if (!old) continue;
          const st = MQ_STATUS.indexOf(s(rec0.status)) > -1 ? s(rec0.status) : old.status;
          const rec = Object.assign({}, old, { status: st, gcNote: s(rec0.gcNote).slice(0, 2000) });
          if (st !== old.status) { rec.decidedAt = new Date().toISOString(); rec.decidedBy = who.email;
            BPT().setAll(rec, 'mquotes', st === 'accepted' ? 'accepted' : st === 'declined' ? 'declined' : 'open', { email: who.email, name: s(who.profile && who.profile.name) }, rec.decidedAt, 'the whole quote (one button)'); }   /* patch BIDMANUAL: every line follows; kept in acceptLog */
          if (st === 'accepted' && old.status !== 'accepted' && !old.acceptMailedAt && okEmail(low(old.userEmail))) { if (!(await awardWon(old.jobId))) rec.awardHeld = { at: new Date().toISOString(), by: who.email }; /* patch AWARDWON */ else rec.acceptMailedAt = new Date().toISOString(), notes.push({ kind: 'accepted-mail', email: low(old.userEmail), jobId: s(old.jobId), quote: true }); }   /* patch BIDSITE3 C */
          rows.push(rowFor('mquotes', rec));
        }
      } else { const phHold = {}, wonHold = {}; if (key === 'bids') for (const r of upsert) if (r && r.accepted === true && !((existing[r.id] || {}).data || {}).accepted) wonHold[r.id] = await awardWon(r.jobId);   /* patch AWARDWON */   /* patch PLANDLHOT: a bid accepted here → is the sub's paperwork / profile complete? (worked out before the save) */
        if (key === 'bids') { for (const r of upsert) { const o = r && existing[r.id] && existing[r.id].data; if (o && r.accepted === true && o.accepted !== true) phHold[r.id] = await apprHold(s(o.userId), s(o.jobId)); } }
        upsert.forEach(function(rec){
        if (key === 'jobs') {   /* patch LD2: a draft stays a draft until "Publish to bid portal" */
          const old = existing[rec.id] && existing[rec.id].data;
          if (old && bfHide[rec.id]) keepStaffJobFiles(rec, old);   /* patch BIDFORM: staff who were not shown a job's bid forms never save them away */
          if (old && old.specMats !== undefined) rec.specMats = old.specMats; else delete rec.specMats;   /* patch SPECMATS: the server's (the plan read + staff edits in the CRM) — never from a page */
          const publish = rec._publish === true; delete rec._publish;
          const resPub = rec._resPublic === true; delete rec._resPublic;   /* patch BIDKINDS: staff picked 🌐 Public for a new residential job */
          if (old) ['leadInbox', 'specDocs', 'sourceLink', 'createdBy', 'createdByName', 'createdAt', 'resultMailed', 'dueReminderAt', 'dueSetAt', 'dueSetBy', 'dueSetVia', 'dueNotify', 'dueAutoAt'].forEach(function(k){ if (rec[k] === undefined && old[k] !== undefined) rec[k] = old[k]; });   /* + patch BIDSITE3: the e-mail stamps */
          /* patch BIDDUE: the page saves the WHOLE job it loaded (up to a minute old). Its due date is the one it loaded (_baseDue) but the job's
             date moved since (the CRM lead's bid date, 📂 Manage, an addendum) → the page did not change the date: the newer one stays (a
             stale page put 12/2 back over the CRM's 12/4, stamped as a person's change and told the subs) */
          const bd = typeof rec._baseDue === 'string' ? rec._baseDue : null; delete rec._baseDue;
          const dk = function(x){ return s(x && x.bidDueDate).slice(0, 10) + '|' + s(x && x.bidDueTime); };
          const bt = typeof rec._baseTitle === 'string' ? rec._baseTitle : null; delete rec._baseTitle;   /* the same for the title (the CRM job's name comes over) */
          if (old && bt !== null && s(rec.title) === bt && s(old.title) !== bt) ['title', 'titleSetAt', 'titleSetBy', 'titleSetVia', 'nameSync'].forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });
          else if (old && s(old.title) !== s(rec.title)) { rec.titleSetAt = new Date().toISOString(); rec.titleSetBy = who.email; delete rec.titleSetVia; }   /* a person renamed it here: the CRM job follows (bidpo.js nameSync) */
          if (old) ['nameSync', 'titleSetAt', 'titleSetBy'].forEach(function(k){ if (rec[k] === undefined && old[k] !== undefined) rec[k] = old[k]; });
          if (old && bd !== null && dk(rec) === bd && dk(old) !== bd) ['bidDueDate', 'bidDueTime', 'ourDue', 'ourDueTime', 'dueSetAt', 'dueSetBy', 'dueSetVia', 'dueNotify', 'dueAutoAt'].forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });
          if (rec.showSupplierMaterials !== undefined) rec.showSupplierMaterials = rec.showSupplierMaterials === true;
          /* patch BIDSITE3 C: marked WON / LOST → the result e-mails (each once per job; their switches decide) */
          if (old && !isDraft(old) && low(rec.status) !== low(old.status) && /^(won|lost)$/i.test(s(rec.status))) {
            const kind = low(rec.status), rm = Object.assign({}, rec.resultMailed || {});
            if (!rm[kind]) { rm[kind] = new Date().toISOString(); rec.resultMailed = rm; notes.push({ kind: 'job-result', result: kind, job: rec }); }
          }
          /* patch BIDSITE3 C: an addendum published on the bid site → "Addendum #n posted" (when switched on) */
          if (old && !isDraft(old)) arr(rec.addenda).forEach(function(a){ if (a && a.publishedAt && !arr(old.addenda).some(function(o){ return o && o.publishedAt && Number(o.num) === Number(a.num); })) notes.push({ kind: 'addendum-mail', job: rec, add: a }); });
          /* patch BIDPO: nobody types a PO on the bid site — it and the CRM link are the server's (🔗 Link to CRM job is its own action) */
          if (rec._estAuto === true) rec.estimatorId = old ? s(old.estimatorId) : '';   /* patch BIDEST: the shown default is not saved as a pick */
          delete rec._estAuto;
          delete rec.everOnPortal;   /* patch PORTALONLY: a read-time mark, never stored */
          delete rec._po; const detailsSave = rec._detailsSave === true || typeof rec._detailsSave === 'number'; delete rec._detailsSave;
          PO_FIELDS.forEach(function(k){ if (old && old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });
          /* patch BSFILL: "Use this" on the new-job form → this bid job IS that CRM lead / job / estimate (bidpo.js gives it that PO) */
          const bl = bsf.links[rec.id]; if (bl) { if (bl.pid) Object.assign(rec, { crmProjectId: bl.pid, crmProjectAuto: 'bid-site', crmProjectAt: new Date().toISOString(), crmProjectBy: who.email }); if (bl.leadId) rec.crmLeadId = bl.leadId; if (bl.estId) rec.crmEstId = bl.estId; if (!bl.pid && bl.po && !s(rec.poNumber)) { rec.poNumber = bl.po; rec.poSource = 'crm'; } rec.crmLinkedVia = 'bid-site'; }
          if (old) { rec._pmSaw = !!(rec.pmDecided && old.pmDecided && s(rec.pmDecided.at) === s(old.pmDecided.at));   /* patch BSPMAPPR: did this page load the job after the PM was decided? */
            ['pmDecided', 'pmDeclined'].forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; }); }   /* … they are the server's own (a page never writes them) */
          bsfPm(rec, old, bsf.pmRule[rec.id], who); delete rec._pmName; delete rec._pmSaw;
          pickCheck(rec, old, ctx);   /* patch PICKROLES */
          if (poD && arr(poD.projects).length && !isGone(rec)) { const pr = BPO().apply(rec, poD, { jobs: poAll.concat(rows.map(function(x){ return x.data; })), by: who.email }); Object.keys(rec).forEach(function(k){ if (!(k in pr.job)) delete rec[k]; }); Object.assign(rec, pr.job); }
          /* the site walk / questions deadline set on ✎ Edit Job Details: kept clean; subs who can see the job hear through the same
             automatic update as 📂 Manage → Details (on the bid site at once, the e-mail waits on ✅ Approvals) */
          if (rec.siteWalk && typeof rec.siteWalk === 'object') { const w = rec.siteWalk; rec.siteWalk = { date: day10(w.date), time: /^\d{2}:\d{2}$/.test(s(w.time)) ? s(w.time) : '', location: s(w.location).slice(0, 240), mandatory: w.mandatory === true, rsvp: arr(w.rsvp).length ? arr(w.rsvp) : arr(old && old.siteWalk && old.siteWalk.rsvp) }; if (!rec.siteWalk.rsvp.length) delete rec.siteWalk.rsvp; }
          if (rec.questionsDue !== undefined) rec.questionsDue = day10(rec.questionsDue);
          if (detailsSave && old && !isDraft(old) && !isGone(old)) {
            const pubW = function(x){ x = x || {}; return JSON.stringify([day10(x.date), s(x.time), s(x.location), x.mandatory === true]); }, lines = [];
            if (pubW(old.siteWalk) !== pubW(rec.siteWalk)) { const w = rec.siteWalk || {}; lines.push(day10(w.date) ? 'Site walk / pre-bid meeting: ' + day10(w.date) + (w.time ? ' ' + w.time : '') + (w.location ? ' at ' + w.location : '') + (w.mandatory ? ' (mandatory)' : '') : 'The site walk was taken off'); }
            if (day10(old.questionsDue) !== day10(rec.questionsDue)) lines.push('Questions due by ' + (day10(rec.questionsDue) || '— (no deadline)'));
            if (lines.length) notes.push({ kind: 'details-changed', jobId: rec.id, lines: lines, who: { email: who.email, name: s(who.profile && who.profile.name) || who.email } });
          }
          /* patch BIDPO (decision 6): ✎ Edit Job Details on a job linked to a CRM job → its ONE "Site walk / pre-bid" schedule item */
          if (detailsSave && (s(rec.crmProjectId) || (old && old.siteWalk && day10(old.siteWalk.date)))) notes.push({ kind: 'crm-sitewalk', jobId: rec.id, by: s(who.profile && who.profile.name) || who.email });
          if (publish && (isDraft(old) || isDraft(rec))) {
            Object.assign(rec, { status: 'open', visibility: BKD().isResidential(rec) ? 'private' : 'public', draft: false, publishedAt: new Date().toISOString(), publishedBy: who.email });   /* patch BIDKINDS: a residential job goes up 🔒 private */
          } else if (isDraft(old) || (!old && isDraft(rec))) {
            Object.assign(rec, { status: isGone(rec) ? 'archived' : 'draft', visibility: 'private', draft: true });   /* an archived draft stays archived when the staff page saves its list */
          }
          /* patch BIDKINDS: a NEW residential job starts 🔒 private — public only when staff picked 🌐 Public on the form (resPub) */
          if (!old && !isDraft(rec) && BKD().isResidential(rec) && rec.visibility === 'public' && !resPub) rec.visibility = 'private';
          if (old && arr(rec.plansLinks).filter(function(l){ return SV().visible(l, 'link'); }).length > arr(old.plansLinks).filter(function(l){ return SV().visible(l, 'link'); }).length) notes.push({ kind: 'plans-added', jobId: rec.id });   /* patch NOLINKS: a GrayCo-only link is no notice to subs */
          if (old && (s(old.bidDueDate).slice(0, 10) !== s(rec.bidDueDate).slice(0, 10) || s(old.bidDueTime) !== s(rec.bidDueTime))) { rec.dueSetAt = new Date().toISOString(); rec.dueSetBy = who.email; }   /* patch BIDREMIND2: a person set it — the Lead Inbox re-sync keeps it (_lib/bid-portal.js) */
          if (old && (s(old.bidDueDate).slice(0, 10) !== s(rec.bidDueDate).slice(0, 10) || s(old.bidDueTime) !== s(rec.bidDueTime))) { delete rec.dueSetVia; if (!isDraft(old)) delete rec.dueNotify; }   /* patch BIDDUE: a person's own change here (the subs are told just below) */
          if (old && !isDraft(old) && (s(old.bidDueDate).slice(0, 10) !== s(rec.bidDueDate).slice(0, 10) || s(old.bidDueTime) !== s(rec.bidDueTime)))   /* patch PLANREQ-D: the bid due date changed on the bid site */
            notes.push({ kind: 'due-changed', jobId: rec.id, from: s(old.bidDueDate).slice(0, 10) ? s(old.bidDueDate).slice(0, 10) + (s(old.bidDueTime) ? ' ' + s(old.bidDueTime) : '') : 'no due date', who: { email: who.email, name: s(who.profile && who.profile.name) || who.email } });   /* patch PLANREQ: a 🔗 plan link added on the bid site → whoever asked hears */
          /* patch ADMINPOST: put on the portal now (new live / ▶ Publish / back from archived) by an Owner / admin → priority 10 + the estimator's notice
             (one notice with the assignment below when this save also named them) */
          APOST().keep(old, rec);
          const apAt = apPoster ? APOST().stamp(old, rec, apPoster, new Date().toISOString()) : '';
          if (!APOST().onPortal(old) && APOST().onPortal(rec)) notes.push({ kind: 'auto-invite', job: rec, who: { email: who.email, name: s(who.profile && who.profile.name) || who.email } });   /* patch SUBGROUPS2: auto-invite (default OFF) */
          if (apAt) notes.push({ kind: 'admin-post', old: old ? Object.assign({}, old, { contacts: Object.assign({}, old.contacts || {}) }) : null, job: rec, poster: apPoster, who: { email: who.email, name: s(who.profile && who.profile.name) || who.email } });
          /* patch ASSIGNNOTE (owner 12/10): the PM / estimator picked here → that person's 🔔 notice (+ a text in work hours), once — _lib/jobassign.js */
          if (!apAt && !isDraft(rec) && !isGone(rec) && (!old || s(old.pmId) !== s(rec.pmId) || low(old.pmEmail) !== low(rec.pmEmail) || s(old.estimatorId) !== s(rec.estimatorId) || JSON.stringify(old.contacts || null) !== JSON.stringify(rec.contacts || null)))
            notes.push({ kind: 'job-assigned', old: old ? Object.assign({}, old, { contacts: Object.assign({}, old.contacts || {}) }) : null, job: rec, who: { email: who.email, name: s(who.profile && who.profile.name) || who.email } });
        }
        if (key === 'messages') delete rec.threadWho;   /* patch NOUNKNOWN: the thread's name is worked out on each load, never stored */
        if (key === 'messages' && !existing[rec.id] && rec.senderRole !== 'sub' && rec.recipientSubId) { notes.push({ kind: 'message-to-sub', msg: rec }); if (!rec.postId && s(rec.jobId)) notes.push({ kind: 'ask-replied', sub: s(rec.recipientSubId), job: s(rec.jobId), by: who.email }); }   /* BIDASK: their waiting message is answered */
        if (key === 'invites') { const old = existing[rec.id] && existing[rec.id].data;   /* patch BIDINVITE2: a stale page never un-archives a removed invite */
          if (old && old.archivedAt) ['archivedAt', 'archivedBy', 'archivedWhy', 'token'].forEach(function(k){ rec[k] = old[k]; });
          if (old) ['sendsAt', 'mailQueuedAt', 'mailCancelled', 'mailedHow', 'mailedAt', 'textedAt'].forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; }); }   /* patch INVITEHOLD: the 7 AM hold is the server's */
        if (key === 'bids') {   /* patch BIDSITE3 C: an admin accepts a sub's bid on the bid site → "Your bid was accepted" (once; the CRM's 🏆 Award stamps the same) */
          const old = existing[rec.id] && existing[rec.id].data;
          if (old && old.awardMailedAt && !rec.awardMailedAt) rec.awardMailedAt = old.awardMailedAt;
          /* patch BIDMANUAL: which parts were accepted is the server's (Accept → bid-parts); the old one-button yes / no makes every part follow */
          if (old) { ['partState', 'acceptLog', 'accept', 'acceptedAmount', 'crmAwardedAt', 'crmAwardedBy', 'autoAward', 'appliedToJob', 'awardHeld', /* patch AWARDSUB: GrayCo's award / the CRM job link are the server's */ 'partial', 'fileAmounts', 'source', 'manual', 'enteredBy', 'enteredAt', 'invite', 'inviteLog', 'acceptMails', 'linkedAt', 'linkedVia', 'pdfReview', 'pdfReviewLog', 'amountStaff', 'amountLog', 'archivedAt', 'archivedBy', 'archivedWhy' /* patch BIDPDF2: the estimator's decision is the server's */].concat(MB_KEEP).forEach(function(k){ if (old[k] !== undefined) rec[k] = old[k]; else delete rec[k]; });
            const yes = rec.accepted === true, no = rec.rejected === true;
            if (yes && !(old.accepted === true)) { const ph = phHold[rec.id] || []; if (ph.length) throw Fail(409, '⚠ Paperwork missing: ' + ph.join(', ') + '. This bid cannot be approved until it is on file — tap 📨 Request papers.', { paperHold: ph }); }   /* patch PLANDLHOT */
            if (yes && !(old.accepted === true)) { const qb = require('./_lib/bidprice.js').awardBlock(old); if (qb) throw Fail(409, qb); }   /* patch BIDPATH BIDPRICE: several quotes — sorted in the CRM first */
            if (yes && !(old.accepted === true) && BRV().held(old)) throw Fail(409, BRV().pending(old) ? 'This bid has no PDF — it needs the estimator\'s OK (✅ Approvals) before it can be accepted.' : 'This bid was not included (no PDF).');   /* patch BIDPDF2 */
            if (yes !== (old.accepted === true) || no !== (old.rejected === true)) { const keep = { acceptedAt: rec.acceptedAt, acceptedBy: rec.acceptedBy, rejectedAt: rec.rejectedAt, rejectedBy: rec.rejectedBy };
              BPT().setAll(rec, 'bids', yes ? 'accepted' : no ? 'declined' : 'open', { email: who.email, name: s(who.profile && who.profile.name) }, new Date().toISOString(), 'the whole bid (one button)'); Object.assign(rec, keep); } }
          if (rec.accepted === true && !(old && old.accepted === true) && !rec.awardMailedAt && !(old && old.manual) /* patch MANUALBID: a bid GrayCo entered by hand never e-mails the sub by itself */ && okEmail(low(rec.userEmail || (old && old.userEmail)))) { if (!wonHold[rec.id]) rec.awardHeld = { at: new Date().toISOString(), by: who.email }; /* patch AWARDWON: picked, not won yet → quiet */ else rec.awardMailedAt = new Date().toISOString(), notes.push({ kind: 'accepted-mail', email: low(rec.userEmail || old.userEmail), jobId: s(rec.jobId || (old && old.jobId)), quote: false }); }
        }
        rows.push(rowFor(key, rec));
      }); }   /* patch PLANDLHOT: the phHold block */
      if (key === 'jobs') refused = await bidGate(who, rows, existing, notes);   /* patch BPREADY + PLANSPUB */
      dropKeys = del.filter(function(id){ return existing[id] && !((key === 'bids' || key === 'mquotes') && existing[id].data && existing[id].data.manual) && !(key === 'bids' && BRV().held(existing[id].data)); }).map(function(id){ return key + '/' + id; });   /* patch MANUALBID: a manual bid is withdrawn (archived), never deleted */
      if (key === 'invites') {   /* patch BIDINVITE2: an invite is archived, never purged */
        dropKeys.forEach(function(k){ const d = existing[k.slice('invites/'.length)] && existing[k.slice('invites/'.length)].data; if (d && !d.archivedAt) rows.push(rowFor('invites', Object.assign({}, d, { archivedAt: new Date().toISOString(), archivedBy: who.email, archivedWhy: 'removed on the bid site' }))); });
        dropKeys = [];
      }
    }
  } else {
    needSub(who, key !== 'users');
    const p = who.profile, me = p.id;
    const sc = key === 'users' ? null : (ctx.scope || (ctx.scope = await subScope(who)));
    if (key === 'users') {
      for (const x of upsert.filter(function(x){ return x.id === me; })) {
        const now = new Date().toISOString(), mine = pick(x, SUB_PROFILE_FIELDS);
        if (mine.workTypes !== undefined) mine.workTypes = BKD().cleanWorkTypes(mine.workTypes);   /* patch BIDKINDS */
        /* patch SUBPRICE: the description / prices are checked here (plain text, limits, dollars ≥ 0); an old price is archived */
        const c = SP().cleanProfile(mine, p, { now: now, by: who.email });
        if (c.errors.length) throw Fail(400, c.errors.join(' '));
        ['description', 'prices', 'deliveryFee', 'minOrder'].forEach(function(k){ delete mine[k]; });
        if (mine.spBannerOffAt !== undefined) mine.spBannerOffAt = s(mine.spBannerOffAt).slice(0, 30) || (p.spBannerOffAt || undefined);
        if (mine.schedTextsOn !== undefined) { mine.schedTextsOn = mine.schedTextsOn === true; if (mine.schedTextsOn !== (p.schedTextsOn === true)) { mine.schedTextsAt = now; ctx.stSelf = { crm: s(p.crmSubId), on: mine.schedTextsOn, at: now }; } }   /* patch SCHEDPLUS */
        await spArchive(me, c.archived, who.email);
        const nx = stApply(Object.assign({}, p, mine, c.patch, { updatedAt: now }), p, who.email);   /* patch SUBTRADES: areas / services cleaned, the old typed trades archived */
        { const V = await tlVocab(); if (TRC().licNeed(sa(nx.trades), V).length) { const sd = await getRow('subdocs', me); TL().profileAdd(nx, p, arr(sd && sd.data && sd.data.items), p.lang, V); } }   /* patch TRADELIC: adding Electrical / HVAC / new-construction Plumbing needs the license on file */
        if (stMustFinish(p) && !stMissing(nx).length) { nx.finishedAt = now; }
        rows.push(rowFor('users', nx));
        ctx.stQueue = nx;
      }
    } else if (key === 'bids' && who.isSupplier) {
      if (upsert.length) throw Fail(403, 'Suppliers send material quotes, not labor bids.');   /* patch SUPPLIER */
    } else if (key === 'mquotes') {   /* patch SUPPLIER: a supplier's material quote — only on a job open for material quotes */
      if (!who.isSupplier) { if (upsert.length) throw Fail(403, 'Material quotes are for supplier accounts.'); }
      else for (const x of upsert) {
        const old = existing[x.id];
        if (old && old.user_id !== me) continue;
        const prev = old ? old.data : null;
        const jobId = prev ? prev.jobId : s(x.jobId);
        if (prev && prev.status && prev.status !== 'submitted') throw Fail(409, 'GrayCo has already decided on this quote; it can no longer be changed.');
        if (prev && prev.manual) throw Fail(409, 'GrayCo entered this quote from the one you sent them — send a new quote here, or message GrayCo to change it.');   /* patch BIDMANUAL */
        if (prev && prev.partState && Object.keys(prev.partState).some(function(k){ return prev.partState[k] && prev.partState[k].state !== 'open'; })) throw Fail(409, 'GrayCo has already decided on part of this quote; it can no longer be changed.');
        if (!sc.quotable[jobId]) throw Fail(403, 'This job is not open for material quotes.');
        checkRefs(x, prev, me);
        const lines = mqLines(x.lines);
        if (!lines.length) throw Fail(400, 'Add at least one line to the quote.');
        const q = Object.assign({}, prev || {}, {
          id: x.id, jobId: jobId, userId: me, userName: p.name, userCompany: p.company, userEmail: p.email, userPhone: p.phone || '',
          lines: lines, subtotal: money(lines.reduce(function(t, l){ return t + l.total; }, 0)), tax: money(x.tax), freight: money(x.freight),
          leadTime: s(x.leadTime).slice(0, 120), validUntil: day10(x.validUntil), notes: s(x.notes).slice(0, 4000), docs: arr(x.docs).slice(0, 10),
          status: 'submitted', submittedAt: prev ? prev.submittedAt : new Date().toISOString(), updatedAt: new Date().toISOString()
        });
        q.total = money(q.subtotal + q.tax + q.freight);
        if (!prev) notes.push({ kind: 'new-mquote', q: q, job: sc.jobs[jobId] && sc.jobs[jobId].data });
        rows.push(rowFor('mquotes', q));
      }
      del.forEach(function(id){ const old = existing[id]; if (who.isSupplier && old && old.user_id === me && s(old.data.status || 'submitted') === 'submitted') dropKeys.push('mquotes/' + id); });
    } else if (key === 'bids') {
      /* PAPERS (owner 11/11: "have to have valid credentials in the portal before a bid is accepted"): the server checks too, not only the page */
      const pwNotes = upsert.length ? (await require('./_lib/paperwait.js').gate(who, p, upsert, sc, Object.assign(pwDeps(me, p), { soft: true }))) || {} : {};   /* patch DENYNOTE: a valid W-9 / COI / WC for this job (not expired, not running out before it is due, not denied) — else the words, the draft kept, the sub told once a day, ⏳ on GrayCo's Activity card (was: papersMissing) */
      for (const x of upsert) {
        const old = existing[x.id];
        if (old && old.user_id !== me) continue;
        const prev = old ? old.data : null;
        const jobId = prev ? prev.jobId : s(x.jobId);
        if (prev && (prev.accepted || prev.rejected)) throw Fail(409, 'This bid has already been decided by GrayCo and can no longer be changed.');
        if (prev && prev.manual) throw Fail(409, 'GrayCo entered this bid from the one you sent them — send a new bid here, or message GrayCo to change it.');   /* patch BIDMANUAL */
        if (prev && BRV().excluded(prev)) throw Fail(409, 'GrayCo did not include this bid. Message GrayCo if you want to send a new one.');   /* patch BIDPDF2: "Not included" is decided (kept, archived) */
        if (!sc.biddable[jobId]) throw Fail(403, 'This job is not open for bids.');
        /* patch BIDPDF3 (owner 12/10: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only required if
           no PDF."): no PDF → Bid Amount, Scope Included and Exclusions are required (the words come back to the form); a PDF → all optional.
           After the papers / open-for-bids checks, so those are said first. */
        { const m = BRV().needs(Object.assign({}, prev || {}, { amount: BRV().subAmount(prev, x).amount, scope: s(x.scope), docs: arr(x.docs) }, x.exclusions !== undefined ? { exclusions: s(x.exclusions) } : {}));
          if (m.length) throw Fail(400, BRV().needSay(m)); }
        checkRefs(x, prev, me);
        const b = Object.assign({}, prev || {}, {
          id: x.id, jobId: jobId, userId: me, userName: p.name, userCompany: p.company, userEmail: p.email, userPhone: p.phone || '',
          amount: BRV().subAmount(prev, x).amount, scope: s(x.scope).slice(0, 20000), notes: s(x.notes).slice(0, 20000),   /* patch BIDPDF3: blank with a PDF → null ("📎 See PDF"), never 0 */
          docs: arr(x.docs), submittedAt: x.submittedAt || new Date().toISOString(), updatedAt: new Date().toISOString()
        });
        if (!BRV().subAmount(prev, x).staff) { delete b.amountStaff; if (prev && prev.amountStaff) { delete b.subOriginal; delete b.altsStaff; } }   /* patch BIDPDF3: their own number replaces GrayCo's ✎ Enter amount (the log stays) · patch BIDPATH: GrayCo's edit too (staffRevisions keep it) */
        if (pwNotes[jobId] && pwNotes[jobId].length) b.papersCheck = pwNotes[jobId].slice(0, 6); else delete b.papersCheck;   /* patch BIDBLOCK: let through — for GrayCo to check */
        if (x.wcExempt === true) b.wcExempt = true;
        if (Array.isArray(x.alternates)) { const al = require('./_lib/bidalts.js').clean(x.alternates); if (al.length) b.alternates = al; else delete b.alternates; }   /* patch BIDALTS: base bid + alternates [{ name, sign, amount, note }] — none sent (an old page) keeps them; [] clears */
        ['trade', 'inclusions', 'exclusions', 'notesOwn'].forEach(function(k){ if (x[k] !== undefined) b[k] = s(x[k]).slice(0, k === 'trade' ? 80 : 4000); });   /* patch BIDMULTI: the sub portal's bid form (the bid site's own page leaves them as they are) */
        if (!s(b.trade)) { const jt = (function(j){ return (Array.isArray(j.tradesSought) ? j.tradesSought.map(function(z){ return s(z && typeof z === 'object' ? z.trade : z); }) : tradeSplitTop(s(j.tradesSought))).concat((Array.isArray(j.tradeScopes) ? j.tradeScopes : []).map(function(z){ return s(z && z.trade); })).filter(Boolean); })((sc.jobs[jobId] && sc.jobs[jobId].data) || {});
          const hit = jt.filter(function(z, i){ return jt.indexOf(z) === i && tradeFit({ tradesSought: z }, p); }); if (hit.length === 1) b.trade = hit[0].slice(0, 80); }   /* patch SUBFLOW: a bid-site bid (no trade box) gets the job's trade that is theirs, when there is exactly one — so 🏆 Award marks the other bids of that trade Not selected and 📨 Bids compares it by trade */
        if (Array.isArray(x.lines)) b.lines = bidLines(x.lines, sc.jobs[jobId] && sc.jobs[jobId].data);
        if (Array.isArray(x.tradeAmounts)) {   /* patch INVONCE: a price per trade they were invited for (their own bid; GrayCo staff see it, no other sub ever) */
          const mt = require('./_lib/invonce.js').uniq([].concat.apply([], sc.invites.filter(function(r){ return s(r.job_id) === s(jobId) && r.data && !r.data.archivedAt; }).map(function(r){ return Array.isArray(r.data.trades) ? r.data.trades : []; }))).map(low);
          const ta = x.tradeAmounts.filter(function(z){ return z && mt.indexOf(low(z.trade)) > -1; }).slice(0, 20).map(function(z){ const n = z.amount === '' || z.amount == null ? null : num(z.amount); return { trade: s(z.trade).slice(0, 60), amount: n != null && isFinite(n) && n >= 0 ? n : null }; });
          if (ta.length) b.tradeAmounts = ta; else delete b.tradeAmounts;
        }
        if (x.attachTakeoff === true) {   /* patch MEASURE: 📐 Attach my takeoff — the totals of their own saved takeoffs on this job (made here, never typed in) */
          const tr = (await listRows([eq('collection', 'takeoffs'), eq('user_id', me), eq('job_id', jobId)])).map(function(r){ return r.data || {}; });
          const tt = TK().totals(tr).slice(0, 80); if (tt.length) { b.takeoff = tt; b.takeoffAt = new Date().toISOString(); }
        } else if (x.attachTakeoff === false) { delete b.takeoff; delete b.takeoffAt; }   /* patch PLANREQ-E: the bid form's line items, filled in by the sub */
        ['_rank', '_total', '_amounts'].forEach(function(k){ delete b[k]; });
        require('./_lib/bidnote.js').revise(prev, b, x);   /* patch BIDNOTE: "Update my bid" keeps what it was (history) */
        if (prev && prev.read && JSON.stringify(arr(prev.docs)) !== JSON.stringify(arr(b.docs))) delete b.read;   /* patch SUBSIMPLE: a new PDF → GrayCo reads it again ("Not read yet") */
        if (!prev && x.via === 'portal') b.via = 'portal';   /* patch SUBFLOW: sent from the sub portal's 📋 Jobs to bid */
        /* patch LATEBID: sent or changed after the due date → ⏰ Late bid (the server's clock, never the browser's); a change after the due date
           to an on-time bid is told like a new one (the PM + estimator may have compared it already) */
        let lateEdit = false;
        if (sc.late && sc.late[jobId]) {
          const lat = new Date().toISOString();
          if (!prev) { b.late = true; b.lateAt = lat; }
          else if (num(prev.amount) !== num(b.amount) || JSON.stringify(arr(prev.docs)) !== JSON.stringify(arr(b.docs)) || JSON.stringify(prev.lines || null) !== JSON.stringify(b.lines || null)) {
            b.late = true; b.lateAt = s(prev.lateAt) || lat; b.lateChangedAt = lat; if (!prev.late) b.lateEdit = true; lateEdit = true; }
        }
        /* patch BIDPDF2 (owner 12/10): no PDF → "Needs estimator OK" (not counted until the estimator decides); a PDF added later → a normal bid */
        const brv = BRV().onSave(prev, b, new Date().toISOString());
        if (!prev || lateEdit) notes.push({ kind: 'new-bid', bid: b, job: sc.jobs[jobId] && sc.jobs[jobId].data, lateEdit: lateEdit });
        if (brv.queue) notes.push({ kind: 'bid-review', bid: b, job: sc.jobs[jobId] && sc.jobs[jobId].data });
        if (brv.close) notes.push({ kind: 'bid-review-pdf', bid: Object.assign({}, b, { pdfReview: brv.prevReview }), by: p.company || p.name });
        rows.push(rowFor('bids', b));
      }
      del.forEach(function(id){
        const old = existing[id];
        if (old && old.user_id === me && !old.data.accepted && !BRV().excluded(old.data)) { dropKeys.push('bids/' + id); if (BRV().pending(old.data)) notes.push({ kind: 'bid-review-gone', bid: old.data, by: p.company || p.name }); }   /* patch BIDPDF2: a "Not included" bid is kept (archived), never purged */
      });
    } else if (key === 'messages') {
      if (!who.approved) throw Fail(403, 'Your account is waiting for GrayCo to approve it.');   /* patch SUBSEC: no message to GrayCo before approval */
      const crmRead = upsert.filter(function(x){ return /^crm_M/.test(s(x.id)) && Array.isArray(x.readBy) && x.readBy.indexOf(me) > -1; }).map(function(x){ return s(x.id).slice(4); });
      if (crmRead.length) await crmMarkRead(who, crmRead).catch(function(){});   /* patch SUBMSG: a CRM reply they opened → read in the CRM */
      for (const x of upsert) {
        if (/^crm_/.test(s(x.id))) continue;
        const old = existing[x.id];
        if (old) {
          if (old.user_id !== me) continue;
          // only "I have read this" may change on an existing message
          const readBy = arr([]).concat(Array.isArray(old.data.readBy) ? old.data.readBy : []);
          if (readBy.indexOf(me) < 0) readBy.push(me);
          rows.push(rowFor('messages', Object.assign({}, old.data, { readBy: readBy })));
          continue;
        }
        const jobId = s(x.jobId);
        if (!sc.jobs[jobId]) continue;
        checkRefs(x, null, me);
        const m = { id: x.id, jobId: jobId, senderId: me, senderName: p.name, senderCompany: p.company, senderRole: 'sub',
          recipientSubId: null, body: s(x.body).slice(0, 5000), at: new Date().toISOString(), readBy: [me],
          graycoRecipients: arr(x.graycoRecipients).slice(0, 5).map(function(g){ return pick(g, ['id', 'name', 'role']); }) };
        if (Array.isArray(x.attachments)) m.attachments = arr(x.attachments).slice(0, 10);
        notes.push({ kind: 'message-from-sub', msg: m, job: sc.jobs[jobId].data, prof: p });
        rows.push(rowFor('messages', m));
      }
    } else if (key === 'questions') {
      if (!who.approved) throw Fail(403, 'Your account is waiting for GrayCo to approve it.');
      for (const x of upsert) {
        if (existing[x.id]) continue;                          /* a question is not changed once asked */
        const jobId = s(x.jobId);
        if (!sc.jobs[jobId]) continue;
        checkRefs(x, null, me);
        const body = s(x.body).slice(0, 4000); if (!body) continue;
        const q = { id: x.id, jobId: jobId, userId: me, userName: p.name, userCompany: p.company, body: body, attachments: arr(x.attachments).slice(0, 5),
          at: new Date().toISOString(), answer: '', visibility: 'private', lang: p.lang === 'es' ? 'es' : 'en' };
        if (x.via === 'portal') q.via = 'portal';   /* patch SUBFLOW: asked from the sub portal's 📋 Jobs to bid */
        notes.push({ kind: 'new-question', q: q, job: sc.jobs[jobId].data });
        rows.push(rowFor('questions', q));
      }
    } else if (key === 'acks') {   /* patch SYS2: "I acknowledge addendum #n" — only for a published addendum of a job they may see */
      if (!who.approved && !who.mayBid) throw Fail(403, 'Your account is waiting for GrayCo to approve it.');
      for (const x of upsert) {
        const jobId = s(x.jobId), n = parseInt(x.num, 10);
        const jr = sc.jobs[jobId]; if (!jr || !(n > 0)) continue;
        const ad = arr(jr.data.addenda).find(function(a){ return a && a.publishedAt && Number(a.num) === n; }); if (!ad) continue;
        const id = jobId + '__a' + n + '__' + me, prevAck = existing[id] && existing[id].data;
        if (prevAck && !(s(ad.updatedAt) && s(prevAck.at) < s(ad.updatedAt))) continue;   /* patch ADDEDIT: acknowledged before an edit → acknowledged again */
        rows.push(rowFor('acks', Object.assign({ id: id, jobId: jobId, num: n, userId: me, userName: p.name, userCompany: p.company, userEmail: p.email, at: new Date().toISOString() }, prevAck ? { firstAt: s(prevAck.firstAt || prevAck.at) } : {})));
      }
    } else if (key === 'activity') {
      upsert.filter(function(x){ return !existing[x.id] && sc.jobs[s(x.jobId)]; }).slice(0, 50).forEach(function(x){
        rows.push(rowFor('activity', { id: x.id, jobId: s(x.jobId), userId: me, userName: p.name, userCompany: p.company,
          kind: x.kind === 'download' ? 'download' : 'view', planName: x.planName ? s(x.planName).slice(0, 200) : undefined,
          at: new Date().toISOString() }));
      });
    }
    // jobs, estimates, invites, links: GrayCo only — anything sent is ignored.
  }
  /* patch DOORGUARD: what is taken off a list is kept as a copy (collection 'delarch'), never gone for good */
  let nKept = 0;
  if (dropKeys.length && key !== 'users' && key !== 'activity' && key !== 'acks') { const atD = new Date().toISOString(); dropKeys.forEach(function(k){ const o = existing[k.slice(k.indexOf('/') + 1)], d = o && k === key + '/' + o.id && o.data; if (d) nKept = rows.push(rowFor('delarch', { id: s(d.id) + '.' + Date.now().toString(36), from: key, archivedAt: atD, archivedBy: low(who.email), record: d })) && nKept + 1; }); }
  await upsertRows(rows, who.email);
  if (dropKeys.length) await deleteKeys(dropKeys);
  if (key === 'users' && (rows.length || dropKeys.length)) await PSUBS().mark('profile');   /* patch PORTALSUBS: the CRM's Subs list catches it within seconds */
  for (const a of apprLog) { try { await require('./_lib/apprping.js').audit(a); } catch (e) { console.warn('[subportal] appr log', e.message); } }   /* patch APPRDONE */
  const removed = [];   /* patch SUBSEC: denied / deleted → out of the bid site AND the GrayCo Portal, for good (an admin can ↩ Restore) */
  for (const old of removedNow) { const c = await goneCut(old, who, old.approved === true ? 'deleted on the bid site' : 'sign-up denied on the bid site', 'the bid site'); removed.push({ id: s(old.id), company: s(old.company), out: !!c }); }
  for (const n of notes) { try { await notify(n); } catch (e) { console.warn('[subportal] mail', e.message); } }
  if (refused) throw refused;   /* patch BPREADY + PLANSPUB: the rest is saved; now say what was not */
  return Object.assign({ saved: rows.length - nKept, removed: dropKeys.length }, removed.length ? { gone: removed, goneLine: GONE().REMOVED_LINE } : {});
}
/* patch PLANREQ-E: a sub's answers to the job's bid form (only its own line ids; a price per line, a note) */
function bidLines(v, job){
  const ids = {}; arr(job && job.bidForm).forEach(function(x){ if (x && x.id) ids[x.id] = x; });
  return arr(v).filter(function(l){ return ids[s(l.id)]; }).slice(0, 80).map(function(l){ const f = ids[s(l.id)]; return { id: s(l.id), trade: s(f.trade), item: s(f.item), unit: s(f.unit), amount: l.amount === '' || l.amount == null ? null : num(l.amount), note: s(l.note).slice(0, 300) }; });
}
// A subcontractor may only point at files they uploaded themselves (or that were already on the record).
function checkRefs(rec, prev, me){
  const allowed = new Set(prev ? refsIn(prev) : []);
  refsIn(rec).forEach(function(ref){
    if (ref.indexOf('u/' + me + '/') !== 0 && !allowed.has(ref)) throw Fail(403, 'A file on this record does not belong to you.');
  });
}

async function saveKeyed(who, key, value, ctx){
  const parts = key.split(':');
  const head = parts[0];
  if (value != null) { cleanFiles(value); if (JSON.stringify(value).length > MAX_ROW) throw Fail(413, 'That record is too big to save.'); }
  let row = null;
  if (head === 'plans' && parts.length === 2 && okId(parts[1])) {
    if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
    let items = arr(value);
    try { const jr = await getRow('jobs', parts[1]); if (jr && !(await staffSeesForms(who, jr.data, ctx))) items = keepStaffItems(items, arr(((await getRow('plans', parts[1])) || { data: {} }).data.items), 'plan', jr.data); } catch (e) {}   /* patch BIDFORM: never dropped by someone who could not see them */
    try { const oldI = arr(((await getRow('plans', parts[1])) || { data: {} }).data.items), have = {}; items.forEach(function(f){ if (f && f.drive) have[s(f.drive.id)] = 1; });
      const back = oldI.filter(function(f){ return f && f.drive && !have[s(f.drive.id)]; }); if (back.length) { items = items.concat(back); if (value == null) value = items; } } catch (e) {}   /* patch PLANTAKEOFF: a Drive copy made while this list was open is never dropped by its save (bid-hub 📂 Manage 🗑 archives one) */
    try { await require('./_lib/oneplan.js').listChanged(parts[1], arr(((await getRow('plans', parts[1])) || { data: {} }).data.items), items, who.email); } catch (e) {}   /* patch ONEPLAN: a plan taken off here never comes back by itself */
    row = { collection: 'plans', id: parts[1], job_id: parts[1], data: { items: items } };
    ctx.afterSave = function(){ return notifyPlanRequests(parts[1]); };   /* plans saved in the bid site: whoever asked hears */
  } else if (head === 'subdocs' && parts.length === 2 && okId(parts[1])) {
    if (!who.isAdmin) { needSub(who, false); if (parts[1] !== who.profile.id) throw Fail(403, 'Not your documents.'); }
    const old = await getRow('subdocs', parts[1]);
    value = arr(value).filter(function(d){ return d && !d.fromCrm; });   /* patch PAPERS1: what the CRM has on file is shown, never saved back here */
    value.forEach(function(d){ TL().cleanPaper(d); });   /* patch TRADELIC: a license's trades / number cleaned */
    if (!who.isAdmin) checkRefs({ items: arr(value) }, old && old.data, who.profile.id);
    { const CR = require('./_lib/coiread.js'), had0 = {}; arr(old && old.data && old.data.items).forEach(function(d){ if (d && d.id) had0[s(d.id)] = d; });   /* patch COIREAD: a paper's read kept with its seal checked here ("read automatically" vs "typed by sub"); an old paper keeps what it had */
      value.forEach(function(d){ if (!d || typeof d !== 'object') return; const o = had0[s(d.id)]; if (o && o.docRead) { d.docRead = o.docRead; if (o.expFrom) d.expFrom = o.expFrom; if (s(d.expirationDate).slice(0, 10) !== s(o.expirationDate).slice(0, 10)) { d.docRead = Object.assign({}, o.docRead, { typed: arr(o.docRead.typed).concat(['exp']) }); d.expFrom = d.expirationDate ? 'typed' : ''; } return; } if (!o && (d.docRead || d.expUnknown || d.atSignup)) CR.stamp(d); if (d.expUnknown === true && d.expirationDate) delete d.expUnknown; }); }
    row = { collection: 'subdocs', id: parts[1], user_id: parts[1], data: { items: arr(value) } };
    if (!who.isAdmin) {   /* patch PAPERS1: a new paper → the CRM sub record (the same road as the sub portal's Papers → ✅ Approvals Read & confirm) */
      const had = new Set(arr(old && old.data && old.data.items).map(function(d){ return s(d && d.id); }));
      const added = value.filter(function(d){ return d && d.fileRef && !had.has(s(d.id)) && /^(w9|insurance_general|insurance_workers_comp|license)$/.test(s(d.type)); }).map(function(d){ return s(d.id); });
      if (added.length) { const prof = who.profile; ctx.afterSave = function(){ return require('./portal-access.js')._papers.bidPapersToCrm(prof, added); }; }
    }
  } else if (head === 'takeoff' && parts.length >= 4 && okId(parts[1]) && okId(parts[2])) {
    if (!who.isAdmin) { needSub(who, true); if (parts[1] !== who.profile.id) throw Fail(403, 'Not your takeoff.'); }
    row = { collection: 'takeoff', id: parts.slice(1).join(':').slice(0, 360), user_id: parts[1], job_id: parts[2], data: { value: value } };
  } else if (head === 'bid-draft' && parts.length === 3 && okId(parts[1]) && okId(parts[2])) {
    if (!who.isAdmin) { needSub(who, true); if (parts[2] !== who.profile.id) throw Fail(403, 'Not your draft.'); }
    row = { collection: 'bid-draft', id: parts[1] + ':' + parts[2], user_id: parts[2], job_id: parts[1], data: { value: value } };
    if (value != null) {   /* patch LATECODE: the server's time of the first draft with something in it (a late bid needs work started before the due date) */
      const old = await getRow('bid-draft', row.id), had = old && old.data && s(old.data.firstAt);
      const at = new Date().toISOString();
      const legacy = old && old.data && !had && draftHasWork(old.data.value);   /* a draft from before this stamp keeps counting as it did */
      row.data.at = at; if (had) row.data.firstAt = had; else if (!legacy && draftHasWork(value)) row.data.firstAt = at;
    }
  } else throw Fail(400, 'Unknown record: ' + key);
  if (value == null) await deleteKeys([row.collection + '/' + row.id]);
  else await upsertRows([row], who.email);
  if (head === 'subdocs') await PSUBS().mark('docs');   /* patch PORTALSUBS */
  return { saved: 1 };
}

/* ── sign-ups ─────────────────────────────────────────────────────────────── */
async function findInvite(token, jobId){
  if (!/^[a-f0-9]{16,64}$/.test(s(token)) || !okId(s(jobId))) return null;
  const rows = await listRows([eq('collection', 'invites'), eq('job_id', jobId)]);
  const hit = rows.find(function(r){ return r.data && r.data.token && crypto.timingSafeEqual(
    crypto.createHash('sha256').update(String(r.data.token)).digest(), crypto.createHash('sha256').update(String(token)).digest()); });
  return hit || null;
}
function norm(v){ return low(v).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim(); }
function sameCompany(a, b){
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  return x === y || (x.length >= 5 && y.length >= 5 && (x.indexOf(y) > -1 || y.indexOf(x) > -1));
}
async function register(body){
  const email = low(body.email), pw = String(body.password || '');
  const p = (body.profile && typeof body.profile === 'object') ? body.profile : {};
  if (!okEmail(email)) throw Fail(400, 'Please enter a valid e-mail address.');
  /* patch SUBREORDER (owner): an e-mail that already has an account gets "already has an account" → [Reset password] [Request a new
     account] FIRST — before the password, the name / company, the service area or any other check on the form */
  const users = await listRows([eq('collection', 'users')]);
  { const ux = users.find(function(r){ return low(r.email) === email; });
    if (ux && svUnconfirmed(ux.data)) { if (body.check === true) return { ok: true, exists: false }; return svResend(email, { text: true }); }   /* SIGNUPVERIFY: not confirmed yet → a fresh link to that mailbox (same answer) */
    if (ux) { const ex = Fail(409, 'This e-mail already has an account.'); ex.extra = { code: 'exists' }; throw ex; } }   /* patch SUBREACCT: the bid site offers [Reset password] [Request a new account] */
  if (body.check === true) return { ok: true, exists: false };   /* patch SUBREORDER: the bid-site form asks this first (no account made, nothing sent) */
  if (pw.length < 8) throw Fail(400, 'The password must be at least 8 characters.');
  if (!s(p.name) || !s(p.company)) throw Fail(400, 'Please fill all required fields (marked with *).');
  /* patch SUBPRICE (owner 12/9): what the company does (required on the sign-up form — spForm) and their prices (optional), checked before
     anything is made. A caller without the form's flag (an old open page) may leave the description out; the banner asks them for it. */
  const spNow = new Date().toISOString();
  /* patch SUBTRADES (owner 12/9: "required means required"): the description AND a service area on EVERY sign-up path — an old page
     without those boxes gets this message inline (its error line), never a silent failure */
  { const miss = stMissing({ description: p.description, serviceArea: p.serviceArea, serviceAreas: p.serviceAreas, travelMiles: p.travelMiles });
    if (miss.length) { const e = Fail(400, (p.lang === 'es' ? 'Escriba ' + miss.map(function(x){ return x === 'description' ? '"Qué hace su compañía"' : 'su área de servicio (dónde trabaja)'; }).join(' y ') + ' — son obligatorios. Luego toque Crear cuenta otra vez.'
      : 'Please fill in ' + miss.map(function(x){ return x === 'description' ? '"What your company does"' : 'your service area (where you work)'; }).join(' and ') + ' — they are required. Then tap Create account again.'));
      e.extra = { code: 'profile_required', missing: miss }; throw e; } }
  const spC = SP().cleanProfile({ description: p.description, prices: p.prices, deliveryFee: p.deliveryFee, minOrder: p.minOrder }, {}, { now: spNow, needDesc: true, by: email });
  if (spC.errors.length) throw Fail(400, spC.errors.join(' '));
  const tlLics = await TL().signup(p, tlDeps(), await tlVocab());   /* patch TRADELIC: Electrical / HVAC / new-construction Plumbing → the license (number + file, not expired) or no account */
  if (DG().staffDomain(email) && !(await staffByEmail(email))) throw Fail(409, 'That is a GrayCo e-mail address. An admin adds GrayCo people in the CRM; this sign-up is for subs and suppliers.');   /* patch DOORGUARD */
  if (await staffByEmail(email)) throw Fail(409, 'That is a GrayCo staff e-mail. Sign in with your CRM password instead.');
  /* patch PORTALTEAM: a business e-mail on an approved company's domain joins that company at once (its access, its jobs); a free-mail
     sign-up naming an approved company asks to join it (the office decides in 🔐 Sub portal accounts) and keeps its own sign-up meanwhile */
  let teamRows = []; try { teamRows = await TEAM().all(); } catch (e) { teamRows = []; }
  { const vr = teamRows.find(function(m){ return low(m.email) === email && m.primary !== true && m.status === 'verify'; });   /* SECURITY: signed up on the domain, not confirmed yet → a fresh 24-hour link to that mailbox */
    if (vr) { const nv = await TEAM().reVerify(vr, email); await teamConfirmMail(nv.member, nv.token); return { ok: true, approved: false, verify: true, joined: s(vr.companyName), message: TEAM_VERIFY_MSG }; } }
  if (teamRows.some(function(m){ return low(m.email) === email && m.primary !== true && (m.status === 'active' || m.status === 'requested'); })) throw Fail(409, 'That e-mail is already on a company\'s portal team. Sign in, or use "Forgot password".');
  let prevGone = null; try { prevGone = await GONE().flagFor({ email: email, phone: p.phone, company: p.company, dbaName: p.dbaName }); } catch (e) { prevGone = null; }   /* patch SUBSEC: removed before? */
  const roleWanted = p.acctType === 'supplier' ? 'supplier' : 'sub';
  /* a sign-up GrayCo invited (link or an open invite to this e-mail) keeps its own invited account, as before */
  const invitedFirst = !!body.invite || (await listRows([eq('collection', 'invites'), eq('email', email)])).some(function(r){ return !(r.data || {}).usedAt; });
  const tmatch = invitedFirst ? {} : TEAM().signupMatch(email, p.company, users.map(function(r){ return r.data || {}; }).filter(function(u){ return u.role === roleWanted; }), sameCompany, teamRows);
  if (tmatch.join && !prevGone) return teamJoin(email, pw, p, tmatch.join);   /* patch SUBSEC: a previously removed person never joins a company by its domain */
  if (!body.force) {
    // Possible duplicates: only the company name and why it matched go back — no contact details.
    const digits = function(v){ return s(v).replace(/\D/g, ''); };
    const dupes = users.filter(function(r){ return r.data.role === (p.acctType === 'supplier' ? 'supplier' : 'sub'); }).map(function(r){
      const u = r.data, why = [];
      if (sameCompany(p.company, u.company) || (p.dbaName && sameCompany(p.dbaName, u.company)) || (u.dbaName && sameCompany(p.company, u.dbaName))) why.push('company name');
      if (p.businessAddress && u.businessAddress && norm(p.businessAddress) === norm(u.businessAddress)) why.push('address');
      if (digits(p.phone).length >= 7 && digits(p.phone) === digits(u.phone)) why.push('phone');
      if (p.einLast4 && u.einLast4 && s(p.einLast4) === s(u.einLast4) && why.length) why.push('EIN');
      return why.length ? { company: u.company, dbaName: u.dbaName || '', reasons: why } : null;
    }).filter(Boolean).slice(0, 5);
    if (dupes.length) return { duplicates: dupes };
  }
  let inv = body.invite ? await findInvite(body.invite, body.job) : null;
  let invited = !!(inv && (!inv.data.email || low(inv.data.email) === email || /^sms:/.test(low(inv.data.email))));   /* patch BIDINVITE: a texted sign-up link ("sms:<cell>") */
  /* patch BIDSITE3 (owner 11/20) A: a sub we INVITED is approved on sign-up — by the invite link, or by an invite to the same e-mail
     (the newest open invite); a self sign-up still waits for an admin; a SUPPLIER sign-up is approved at once */
  if (!invited) {
    const byMail = (await listRows([eq('collection', 'invites'), eq('email', email)])).filter(function(r){ const j = r.data || {}; return !j.usedAt; })
      .sort(function(a, b){ return s(b.data && b.data.createdAt).localeCompare(s(a.data && a.data.createdAt)); });
    if (byMail[0]) { inv = byMail[0]; invited = true; }
  }
  const supplierAcct = p.acctType === 'supplier';
  const invOver = invited && inv && inv.data ? inv.data : null;   /* patch INVONCE: a hand-add by staff who may not approve → the sign-up still waits for approval */
  if (invOver && invOver.approveOnSignup === false) invited = false;
  if (prevGone) invited = false;   /* patch SUBSEC: no invite / supplier auto-approval for someone removed before — a new request for an admin */

  const cr = await fetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: H(),
    body: JSON.stringify({ email: email, password: pw, email_confirm: true, user_metadata: { name: s(p.name).slice(0, 80), portal: 'sub' } }) });
  if (!cr.ok) {
    const t = await cr.text();
    if (/already|registered|exists/i.test(t)) throw Fail(409, 'That e-mail already has a sign-in. Sign in, or use "Forgot password".');
    if (/password/i.test(t)) throw Fail(400, 'That password is too weak. Use at least 8 characters with letters and numbers.');
    throw Fail(502, 'The sign-in could not be created (' + cr.status + '). Call GrayCo ' + OFFICE_PHONE + '.');
  }
  const authUser = await cr.json();
  const clip = function(v, n){ return s(v).slice(0, n || 200); };
  const profile = {
    id: 'u_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
    authUserId: s(authUser.id || (authUser.user && authUser.user.id)),
    username: email, email: email, role: p.acctType === 'supplier' ? 'supplier' : 'sub', approved: !prevGone && (invited || supplierAcct),   /* patch SUBSEC */   /* patch SUPPLIER: a supplier account · patch BIDSITE3: approved at once */
    approvedAuto: prevGone ? undefined : supplierAcct ? 'supplier' : invited ? (inv.job_id === 'signup' ? 'signup-link' : 'invited') : undefined,   /* patch BIDINVITE: + a 📨 sign-up link */
    name: clip(p.name, 80), phone: clip(p.phone, 40), contactTitle: clip(p.contactTitle, 80),
    company: clip(p.company, 120), dbaName: clip(p.dbaName, 120),
    businessAddress: clip(p.businessAddress), businessCity: clip(p.businessCity, 80),
    businessState: clip(p.businessState, 2).toUpperCase(), businessZip: clip(p.businessZip, 10),
    website: clip(p.website), yearsInBusiness: p.yearsInBusiness ? parseInt(p.yearsInBusiness, 10) || null : null,
    numEmployees: p.numEmployees ? parseInt(p.numEmployees, 10) || null : null,
    unionAffiliation: clip(p.unionAffiliation, 20), serviceArea: clip(p.serviceArea), licenseNumbers: clip(p.licenseNumbers, 400),
    einLast4: s(p.einLast4).replace(/\D/g, '').slice(0, 4),
    trades: (Array.isArray(p.trades) ? p.trades : []).map(function(x){ return clip(x, 60); }).filter(Boolean).slice(0, 30),
    invitedJobId: invited && inv.job_id !== 'signup' ? inv.job_id : undefined,   /* patch BIDINVITE: a sign-up link has no job */
    vetPending: invited && !supplierAcct ? true : undefined,   /* SUBSIGNUP: (owner 11/16) an invited sub sees that job at once, but GrayCo still checks them: a card in ✅ Approvals */
    lang: s(p.lang) === 'es' ? 'es' : 'en',   /* patch SIGNUPPAPERS: their language, and the papers they SAY they have (not papers on file) */
    papersClaimed: (function(c){ c = c && typeof c === 'object' ? c : {}; return { w9: c.w9 === true, gl: c.gl === true, wc: c.wc === true, wcExempt: c.wcExempt === true, at: new Date().toISOString() }; })(p.papersClaimed),
    createdAt: new Date().toISOString()
  };
  ['serviceAreas', 'travelMiles', 'travelFrom', 'services'].forEach(function(k){ if (p[k] !== undefined) profile[k] = p[k]; });   /* patch SUBTRADES */
  { const wt = BKD().cleanWorkTypes(p.workTypes); if (wt.length) profile.workTypes = wt; }   /* patch BIDKINDS: optional */
  stApply(profile, null, email);
  if (profile.approved === true && invOver && invOver.approveOnSignup === true && s(invOver.approvedBy)) Object.assign(profile, require('./_lib/invonce.js').approvalStamp(invOver.approvedBy, invOver.approvedByName, inv.job_id));   /* patch INVONCE: "approved by <staff> via manual bid invite" */
  if (profile.approved === true) { profile.mustFinish = true; profile.mustFinishAt = profile.createdAt; }   /* patch SUBTRADES: approved from this release on */
  ['description', 'prices', 'pricesUpdatedAt'].concat(p.acctType === 'supplier' ? ['deliveryFee', 'minOrder'] : []).forEach(function(k){ if (spC.patch[k] !== undefined && spC.patch[k] !== null && spC.patch[k] !== '' && !(Array.isArray(spC.patch[k]) && !spC.patch[k].length)) profile[k] = spC.patch[k]; });   /* patch SUBPRICE */
  if (prevGone) profile.prevRemoved = { id: s(prevGone.id), at: s(prevGone.at), why: s(prevGone.why), on: s(prevGone.on), match: prevGone.match, flaggedAt: profile.createdAt };   /* patch SUBSEC: "previously removed — <date>" on the request */
  if (tmatch.ask) profile.wantsJoin = { companyId: s(tmatch.ask.id), company: clip(tmatch.ask.company, 120), at: profile.createdAt };   /* patch PORTALTEAM */
  /* SIGNUPVERIFY (owner 11/23: "Yes subs should confirm their email"): only the invite link e-mailed to THIS address proves the mailbox;
     every other sign-up is held — no approval, no invited job, no papers token, no office card — until the confirm link is used */
  const svProven = !!(body.invite && invited && inv && low(inv.data && inv.data.email) === email);
  const svTok = svProven ? '' : svHold(profile, invited ? inv : null);
  if (svTok && body.invite && invited) profile.onConfirm.byLink = true;   /* patch DOORGUARD: they hold the invite's own link */
  const svCode = svTok ? svCodeIssue(profile) : '';   /* patch LATECODE: a 6-digit code for their cell (only when it can be texted) */
  if (svProven) { profile.emailVerifiedAt = profile.createdAt; profile.emailVerifiedVia = 'invite-link'; }
  try { await upsertRows([rowFor('users', profile)], email); }
  catch (e) { if (profile.authUserId) await deleteAuthUser(profile.authUserId); throw e; }
  if (tlLics.length) { try { await TL().saveSignup(profile, tlLics, tlDeps()); } catch (e) { console.warn('[subportal] license papers', e.message); } }   /* patch TRADELIC: the license(s) → My Documents */
  await PSUBS().mark('signup');   /* patch PORTALSUBS: a new sign-up → the CRM's Subs list within seconds */
  await TRV().queueFrom(profile);   /* patch SUBTRADES: a typed trade / area nobody knows → ✅ Approvals (the office) */
  if (svTok) { require('./_lib/personwall.js').together([profile.email, profile.phone]); const sent = await svMail(profile, svTok); await svText(profile, svCode); return { ok: true, approved: false, verify: true, sent: !!sent, message: SV_MSG }; }   /* SIGNUPVERIFY · LATECODE: + the code by GrayCo text */
  if (tmatch.ask) { try { await TEAM().add(TEAM().keySub(tmatch.ask.id), { name: p.name, email: email, phone: p.phone }, { email: email, name: s(p.name), role: 'signup' }, { kind: 'sub', companyName: tmatch.ask.company, status: 'requested', via: 'request', primary: { email: tmatch.ask.email, phone: tmatch.ask.phone } }); } catch (e) { console.warn('[subportal] join request', e.message); } }
  if (invited) await upsertRows([rowFor('invites', Object.assign({}, inv.data, { usedAt: new Date().toISOString(), usedBy: profile.id }))], email);
  try { await bmLinkSignup(profile, invited ? inv.data : null); } catch (e) { console.warn('[subportal] manual bids', e.message); }   /* patch BIDMANUAL: the bids GrayCo entered for them */
  try { await notify({ kind: 'registered', user: profile }); } catch (e) { console.warn('[subportal] mail', e.message); }
  return { ok: true, approved: profile.approved, paperToken: paperToken(profile.id) };   /* patch SIGNUPPAPERS: upload the papers right after signing up */
}
/* ═══ SIGNUPVERIFY — a self sign-up confirms its mailbox (one-time link, only its SHA-256 kept, 24 h, POST to confirm) ═══
   Grandfathered at read time: only a profile made by register() after this change carries emailUnverified; every older account
   has no flag and is confirmed. Until confirmed the account gets nothing (bid site, portal, pending page, papers, office card). */
const SV_MSG = 'Check your e-mail to confirm it — tap the link we sent (it works for 24 hours). No e-mail? Tap "Resend link", or sign up again with the same e-mail.';
function svUnconfirmed(u){ return !!u && u.emailUnverified === true && !s(u.emailVerifiedAt); }
function svHold(profile, inv){
  profile.onConfirm = { approved: profile.approved === true, approvedAuto: profile.approvedAuto, invitedJobId: profile.invitedJobId, vetPending: profile.vetPending, inviteId: inv ? s(inv.id) : '' };
  profile.approved = false; delete profile.approvedAuto; delete profile.invitedJobId; delete profile.vetPending;
  const v = TEAM().verifyToken(); profile.emailUnverified = true; profile.emailVerify = { hash: v.hash, exp: v.exp };
  return v.token;
}
function svUrl(token){ return PORTAL_ORIGIN + '/.netlify/functions/subportal?signup-confirm=' + encodeURIComponent(token); }
async function svMail(prof, token){   /* tagged 'trade': a sub's own sign-up mail — data-entry mode lets it go */
  const es = prof.lang === 'es';
  const html = mailHtml(es ? 'Confirme su correo' : 'Confirm your e-mail', es
    ? ['Hola ' + esc(s(prof.name).split(' ')[0]) + ',', 'Usted creó una cuenta de GrayCo con ' + esc(prof.email) + '. Toque el botón para confirmar que es su correo.', 'El enlace sirve una vez, por 24 horas. Si usted no se registró, ignore este correo.', 'Su correo y contraseña sirven en los dos sitios de GrayCo: el Portal (portal.grayco-cs.com) y el sitio de licitaciones (<a href="https://bids.grayco-cs.com">bids.grayco-cs.com</a>) — la misma cuenta.']   /* patch BIDSSAME */
    : ['Hi ' + esc(s(prof.name).split(' ')[0] || 'there') + ',', 'You signed up for GrayCo with ' + esc(prof.email) + '. Tap the button to confirm it is your e-mail.', 'The link works once, for 24 hours. If you did not sign up, ignore this e-mail — nothing happens.', 'Your e-mail and password work on both GrayCo sites: the Portal (portal.grayco-cs.com) and the bid site (<a href="https://bids.grayco-cs.com">bids.grayco-cs.com</a>) — one sign-in for both.'],   /* patch BIDSSAME */
    { href: svUrl(token), label: es ? 'Confirmar mi correo' : 'Confirm my e-mail' });
  try { return await SNm('signup_confirm', low(prof.email), null, es ? 'Confirme su correo para GrayCo' : 'Confirm your e-mail for GrayCo', html); }   /* patch SUBQUIET: transactional — always sent */ catch (e) { return false; }
}
const SV_SEEN = new Map();
async function svResend(email, opt){   /* patch LATECODE: opt.text — the person asked (sign-up again / Resend); staff's resend never texts */
  email = low(email); const same = { ok: true, approved: false, verify: true, message: SV_MSG };
  if (!okEmail(email)) return same;
  const last = SV_SEEN.get(email) || 0; if (Date.now() - last < 60e3) return same;   /* one link a minute per address */
  SV_SEEN.set(email, Date.now()); if (SV_SEEN.size > 2000) SV_SEEN.clear();
  const row = (await listRows([eq('collection', 'users'), eq('email', email)]))[0], prof = row && row.data;
  if (!svUnconfirmed(prof)) return same;
  if (opt && opt.text && !(await require('./_lib/personwall.js').codeTake([email, prof.phone])).ok) return Object.assign({}, same, { sent: false, message: SV_HELD });   /* patch PERSONWALL: 3 an hour, 5 a day; asked first, so the link and the code they already have keep working */
  const v = TEAM().verifyToken(), ov = prof.emailVerify || {}, next = Object.assign({}, prof, { emailVerify: { hash: v.hash, exp: v.exp } });
  if (ov.codeHash) Object.assign(next.emailVerify, { codeHash: ov.codeHash, codeExp: ov.codeExp, codeTries: ov.codeTries || 0 });   /* patch LATECODE: a code already texted keeps working */
  const code = opt && opt.text ? svCodeIssue(next) : '';   /* patch LATECODE: a fresh text code with the fresh link (an older code stays until it runs out) */
  await upsertRows([rowFor('users', next)], email);
  /* patch SVRESEND: the link they asked for goes outside the automatic per-address cap (mailguard.asked) and passes data-entry mode
     (svMail is tagged 'trade'); a send that was skipped or held anyway is never answered as "sent" */
  let tr = null; try { tr = await require('./_lib/pause.js').trackSkips(function(){ return require('./_lib/mailguard.js').asked(function(){ return svMail(next, v.token); }); }); } catch (e) { tr = { result: false, skipped: [] }; }
  const texted = await svText(next, code);
  if (!(tr && tr.result) || (tr && tr.skipped && tr.skipped.length)) {
    try { console.log('[signup] resend link not sent (' + ((tr && tr.skipped || []).join(', ') || 'mail failed') + ')' + (texted ? ' — the text code went' : '')); } catch (e) {}
    return Object.assign({}, same, { sent: false, texted: !!texted, message: texted ? SV_HELD_TEXT : SV_HELD });
  }
  return same;   /* sent: the same answer as for any address (no way to tell which e-mails have an account) */
}
const SV_HELD = 'We could not send another link just now. Use the link we sent before, try again later, or call GrayCo at 901-585-0944.';
const SV_HELD_TEXT = 'We could not send another e-mail just now, but we texted you a code — type it here. Or call GrayCo at 901-585-0944.';
/* ── patch LATECODE (owner 11/24: "i liked earlier the code was sent from grayco text for confirmation also thats how ch plumbing signed
   up"): a sign-up with a cell number also gets a 6-digit code by GrayCo text and may confirm by typing it (the e-mail link keeps working).
   Only the cell THEY typed on the sign-up; only on the sign-up / its Resend (one a minute); the code lives 10 minutes, 5 wrong tries end
   it; only its keyed hash is kept; a wrong / used / run-out code, or an e-mail that is not waiting, all get the same answer. Twilio not
   set up → no code (the e-mail link only, as before). ── */
const SV_CODE_MIN = 10, SV_CODE_TRIES = 5;
const SV_CODE_BAD = 'That code is not right or has run out. Check the text from GrayCo, tap "Resend" for a new one, or use the link in the e-mail.';
function svCodeHash(id, code){ return crypto.createHmac('sha256', s(process.env.SUPABASE_SERVICE_KEY) || 'gc-signup-code').update('svcode:' + s(id) + ':' + s(code)).digest('hex'); }
function svCodeIssue(prof){
  const CT = require('./_lib/codetext.js');
  if (!prof || !prof.emailVerify || prof.reacctId || !CT.ready() || !CT.cell(prof.phone)) {   /* patch SUBREACCT: a new account an owner approved confirms by the e-mailed link only (the phone on a request is whatever was typed) */ if (prof && prof.emailVerify) { delete prof.emailVerify.codeHash; delete prof.emailVerify.codeExp; delete prof.emailVerify.codeTries; } return ''; }
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  Object.assign(prof.emailVerify, { codeHash: svCodeHash(prof.id, code), codeExp: new Date(Date.now() + SV_CODE_MIN * 60e3).toISOString(), codeTries: 0 });
  return code;
}
async function svText(prof, code){
  if (!code) return false;
  try { return (await require('./_lib/codetext.js').sendCode(prof.phone, code, { lang: prof.lang, what: 'signup', min: SV_CODE_MIN })).ok; } catch (e) { return false; }
}
async function svConfirmCode(email, code){
  const t0 = Date.now(), pad = async function(){ const w = 400 + Math.floor(Math.random() * 100) - (Date.now() - t0); if (w > 0) await new Promise(function(r){ setTimeout(r, w); }); };
  email = low(email); code = s(code).replace(/\s+/g, '');
  const bad = async function(){ await pad(); return Fail(400, SV_CODE_BAD); };
  if (!okEmail(email) || !/^\d{6}$/.test(code)) throw await bad();
  const row = (await listRows([eq('collection', 'users'), eq('email', email)]))[0], u = row && row.data, v = u && u.emailVerify;
  if (!svUnconfirmed(u) || !v || s(v.codeHash).length !== 64 || !(Date.parse(s(v.codeExp)) > Date.now()) || (Number(v.codeTries) || 0) >= SV_CODE_TRIES) throw await bad();
  /* patch DOORGUARD: the try is counted by the database in one step BEFORE the code is looked at (each code has its own count) */
  if ((await require('./_lib/mailguard.js').D.hit('svcode:' + s(v.codeHash).slice(0, 24), 86400)) > SV_CODE_TRIES + 1) throw await bad();
  const h = svCodeHash(u.id, code);
  if (!crypto.timingSafeEqual(Buffer.from(s(v.codeHash)), Buffer.from(h))) {
    await upsertRows([rowFor('users', Object.assign({}, u, { emailVerify: Object.assign({}, v, { codeTries: (Number(v.codeTries) || 0) + 1 }) }))], email);
    throw await bad();
  }
  const prof = await svConfirmRow(u, 'text-code', await phoneOnFile(u));   /* patch DOORGUARD: a code by text shows whose phone it is, not whose mailbox */
  await pad();
  return prof;
}
async function svConfirm(token, pw){
  token = s(token); if (!/^[A-Za-z0-9_-]{30,80}$/.test(token)) throw Fail(400, 'That confirm link is not right. Tap "Resend link" to get a new one.');
  const h = crypto.createHash('sha256').update(token).digest('hex');
  const row = (await listRows([eq('collection', 'users')])).find(function(r){ const v = r.data && r.data.emailVerify; return v && s(v.hash).length === 64 && crypto.timingSafeEqual(Buffer.from(s(v.hash)), Buffer.from(h)); });
  if (!row || !svUnconfirmed(row.data)) throw Fail(400, 'That confirm link was already used or is not right. Sign in, or tap "Resend link".');
  const u = row.data;
  if (Date.parse(s(u.emailVerify.exp)) < Date.now()) throw Fail(410, 'That confirm link has run out (24 hours). Tap "Resend link" to get a new one.');
  const own = await mailboxPassword(u.authUserId, u.email, pw);   /* patch DOORGUARD: before anything opens */
  const prof = await svConfirmRow(u, 'link'); prof.__own = own; return prof;
}
/* patch DOORGUARD: the cell on the sign-up is one GrayCo already has for this e-mail (the CRM's subs, or the invite) */
async function phoneOnFile(u){
  const d = function(v){ return s(v).replace(/\D/g, '').slice(-10); }, ph = d(u && u.phone), em = low(u && u.email); if (ph.length !== 10 || !em) return false;
  try { if (crmSubList(await crmData()).some(function(r){ return r && [r.email, r.contactEmail].some(function(x){ return low(x) === em; }) && [r.phone, r.cell, r.mobile, r.contactPhone].some(function(x){ return d(x) === ph; }); })) return true; } catch (e) {}
  try { return (await listRows([eq('collection', 'invites'), eq('email', em)])).some(function(r){ const x = r.data || {}; return !x.archivedAt && [x.phone, x.cell].some(function(y){ return d(y) === ph; }); }); } catch (e) { return false; }
}
async function authByEmail(email){
  for (let p = 1; p < 21; p++) { const r = await fetch(sbUrl() + '/auth/v1/admin/users?page=' + p + '&per_page=200', { headers: H() }); if (!r.ok) throw Fail(502, 'That did not go through. Try again in a minute.');
    const j = await r.json(), l = arr(Array.isArray(j) ? j : j.users), u = l.find(function(x){ return low(x.email) === email; }); if (u) return u; if (l.length < 200) return null; }
  return null;
}
async function svConfirmRow(u, via, phoneOk){   /* via 'text-code' without a phone GrayCo has on file: the account opens as any new one (the office approves it), and nothing GrayCo keeps under that e-mail is joined to it */
  const byMail = via !== 'text-code' || phoneOk === true || !!(u.onConfirm && u.onConfirm.byLink === true);   /* patch LATECODE: the confirm itself — the link or the texted code */
  await sbkRefuse([u && u.email], u && u.lang === 'es');   /* patch SUBBLOCK: a confirm link of a ⛔ blocked sub opens nothing */
  const oc = u.onConfirm || {}, now = new Date().toISOString();
  const prof = Object.assign({}, u, { emailVerifiedAt: now, emailVerifiedVia: via });
  delete prof.emailVerify; delete prof.onConfirm;
  if (oc.approved === true && !prof.prevRemoved && byMail) { prof.approved = true; ['approvedAuto', 'invitedJobId', 'vetPending'].forEach(function(k){ if (oc[k] !== undefined) prof[k] = oc[k]; }); }
  await upsertRows([rowFor('users', prof)], low(prof.email));
  await PSUBS().mark('confirm');   /* patch PORTALSUBS */
  let bmInv = null;
  if (oc.inviteId) { try { const ir0 = await getRow('invites', oc.inviteId), ir = ir0 && ir0.data && ir0.data.archivedAt ? null : ir0; bmInv = ir && ir.data;   /* patch BIDINVITE2: a removed invite is no link */ if (ir && ir.data && !ir.data.usedAt) await upsertRows([rowFor('invites', Object.assign({}, ir.data, { usedAt: now, usedBy: prof.id }))], low(prof.email)); } catch (e) {} }
  if (byMail) try { await bmLinkSignup(prof, bmInv); } catch (e) {}   /* patch BIDMANUAL: the confirmed e-mail → the bids GrayCo entered for it */
  if (prof.wantsJoin && prof.wantsJoin.companyId) { try { const c = await getRow('users', prof.wantsJoin.companyId); if (c && c.data) await TEAM().add(TEAM().keySub(c.data.id), { name: prof.name, email: prof.email, phone: prof.phone }, { email: prof.email, name: s(prof.name), role: 'signup' }, { kind: 'sub', companyName: c.data.company, status: 'requested', via: 'request', primary: { email: c.data.email, phone: c.data.phone } }); } catch (e) {} }
  if (!prof.reacctId) { try { await notify({ kind: 'registered', user: prof }); } catch (e) { console.warn('[subportal] mail', e.message); } }   /* the office's card / e-mail only now · patch SUBREACCT: not for a new account an owner already approved */
  return prof;
}
/* patch PORTALTAPS: the confirm pages' link was written with bare \" inside the page script's "…" string — a syntax error, so
   "Confirm my e-mail" (and the team invite's confirm) did nothing; now \\" in the source (\" in the page). */
/* patch DOORGUARD: the page's code goes into its script safely, and the person who opened the e-mail sets the password: whoever typed the sign-up has not
   shown yet that the mailbox is theirs */
function DG(){ return require('./_lib/doorguard.js'); }
const PW_BOX = '<label for="pw" style="display:block;font-weight:700;margin-top:12px">Your GrayCo password</label><input id="pw" type="password" autocomplete="new-password" minlength="8" maxlength="72" style="width:100%;box-sizing:border-box;min-height:48px;margin-top:6px;padding:0 12px;border:1px solid #b8b2a4;border-radius:10px;font-size:17px"><p style="margin:6px 0 0;font-size:14px;color:#4b5563">Type the password you picked, or a new one. 8 letters and numbers or more.</p><p id="er" role="alert" style="margin:6px 0 0;color:#b91c1c;font-weight:700"></p>';
const PW_JS = 'var pw=document.getElementById("pw"),er=document.getElementById("er");er.textContent="";if(pw.value.length<8){er.textContent="Type a password with 8 letters and numbers or more.";pw.focus();return;}';
async function mailboxPassword(uid, email, pw){
  if (!s(uid)) return false; const own = typeof pw === 'string' && pw.length > 7 && pw.length < 73;
  const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(s(uid)), { method: 'PUT', headers: H(), body: JSON.stringify({ password: own ? pw : crypto.randomBytes(24).toString('base64url') + 'aA1!' }) }).catch(function(){ return null; });
  if (!r || !r.ok) { const t = r ? await r.text().catch(function(){ return ''; }) : ''; throw Fail(r && r.status < 500 && /password/i.test(t) ? 400 : 502, /password/i.test(t) ? 'That password is too weak. Use at least 8 characters with letters and numbers.' : 'That did not go through. Try again in a minute.'); }
  return own;
}
function svPage(token){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>GrayCo — confirm your e-mail</title>'
    + '<style>body{margin:0;background:#F6F3EC;font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;color:#14202E}main{max-width:520px;margin:0 auto;padding:28px 16px}.c{background:#fff;border-radius:14px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.06)}'
    + 'button{margin-top:14px;width:100%;min-height:50px;border:none;border-radius:10px;background:#D4A017;color:#14202E;font:700 17px inherit;cursor:pointer}a{color:#14202E}</style></head><body><main><div class="c" id="c"><h1 style="font-size:22px;margin:0 0 10px">Confirm your e-mail</h1>'
    + '<p>Tap the button to confirm your e-mail and finish your GrayCo sign-up.</p>' + PW_BOX + '<button id="b" type="button">Confirm my e-mail</button></div></main>'
    + '<script>(function(){var b=document.getElementById("b");b.onclick=function(){' + PW_JS + 'b.disabled=true;b.textContent="Confirming…";fetch(location.pathname,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"signup-confirm",password:pw.value,token:' + DG().inScript(token) + '})}).then(function(r){return r.json();}).then(function(j){document.getElementById("c").innerHTML=j.ok?"<h1>✅ Confirmed</h1><p>"+(j.approved?"You can sign in now":"GrayCo reviews new accounts (usually the same day) and e-mails you when you are approved. Then sign in")+" at <a href=\\"' + CUSTOMER_PORTAL_ORIGIN + '/\\">' + CUSTOMER_PORTAL_ORIGIN.replace(/^https:\/\//, '') + '</a> or ' + PORTAL_ORIGIN.replace(/^https:\/\//, '') + '.</p>":"<h1>Hmm</h1><p>"+String(j.error||"That did not work.").replace(/[<>&]/g,"")+"</p>";},function(){b.disabled=false;b.textContent="Try again";});};})();</script></body></html>';
}
/* ═══ end SIGNUPVERIFY ═══ */
/* ── patch SIGNUPPAPERS (owner 11/12: "for expedited approval to our bid portal see if they can enter COI and workman's comp and
   licenses when they sign up") ─ the sub portal's sign-up (portal-app.js) has no bid-site sign-in yet, so register hands back a
   2-hour token for THIS new profile only: signup-upload (a signed upload into u/<id>/, the same 50 MB limit as every portal
   upload) and signup-papers (saved as the profile's subdocs — w9, insurance_general, insurance_workers_comp, license — the same
   record My Documents and the bid-papers check use). The bid site's own sign-up signs in and saves them the normal way. */
/* patch PORTALTEAM: the sign-up joins company `comp` (same business e-mail domain): its own Supabase sign-in + an active team row — no
   profile of its own (the company's approval, papers and jobs are theirs at once) */
async function teamJoin(email, pw, p, comp){
  const cr = await fetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: H(),
    body: JSON.stringify({ email: email, password: pw, email_confirm: true, user_metadata: { name: s(p.name).slice(0, 80), portal: 'team' } }) });
  if (!cr.ok) {
    const t = await cr.text();
    if (/already|registered|exists/i.test(t)) throw Fail(409, 'That e-mail already has a sign-in. Sign in, or use "Forgot password".');
    if (/password/i.test(t)) throw Fail(400, 'That password is too weak. Use at least 8 characters with letters and numbers.');
    throw Fail(502, 'The sign-in could not be created (' + cr.status + '). Call GrayCo ' + OFFICE_PHONE + '.');
  }
  const au = await cr.json().catch(function(){ return {}; });
  let m;
  /* SECURITY: status 'verify' — no access until the one-time link e-mailed to THIS address is used (24 h). Anyone can type
     bob@<company domain>; only the owner of that mailbox can finish joining. */
  try { m = await TEAM().add(TEAM().keySub(comp.id), { name: p.name, email: email, phone: p.phone }, { email: email, name: s(p.name), role: 'signup' }, { kind: 'sub', companyName: comp.company, via: 'domain', status: 'verify', primary: { email: comp.email, phone: comp.phone } }); }
  catch (e) { const id = s(au.id || (au.user && au.user.id)); if (id) await deleteAuthUser(id); throw e; }
  const sent = await teamConfirmMail(m, m.verifyToken);
  /* patch OFFICEMAIL: an office To-Do (was an e-mail to the office mailbox) */
  try { await officeTodo('teamjoin_' + s(m && m.id || email), '👥 ' + s(p.name) + ' is joining ' + s(comp.company) + ' on the portal',
    s(p.name) + ' (' + email + ') signed up with the same company e-mail domain as ' + s(comp.company) + '. They join that company\'s portal team once they tap the confirm link sent to that address (24 hours). See or remove them: Admin → 🔐 Sub portal accounts → ' + s(comp.company) + ' → 👥 Team.'); } catch (e) {}
  return { ok: true, approved: false, verify: true, sent: !!sent, joined: s(comp.company), memberId: s(m && m.id), message: TEAM_VERIFY_MSG };
}
const TEAM_VERIFY_MSG = 'Check your e-mail: tap the confirm link we sent to finish joining your company on the GrayCo portal (the link works for 24 hours).';
function teamConfirmUrl(token){ return PORTAL_ORIGIN + '/.netlify/functions/subportal?team-confirm=' + encodeURIComponent(token); }
/* the confirm e-mail — tagged 'trade' (a sub sign-up's own mail: data-entry mode lets it go, like the other sub invites) */
async function teamConfirmMail(m, token){
  if (!m || !token || !okEmail(low(m.email))) return false;
  const html = mailHtml('Confirm your e-mail', ['Hi ' + esc(s(m.name).split(' ')[0] || 'there') + ',', 'You signed up for the GrayCo portal with ' + esc(m.email) + '. Tap the button to confirm it is your e-mail and join <b>' + esc(m.companyName) + '</b>\'s team.',
    'The link works once, for 24 hours. If you did not sign up, ignore this e-mail — nothing happens.'], { href: teamConfirmUrl(token), label: 'Confirm my e-mail' });
  try { return await SNm('team_join', low(m.email), null, 'Confirm your e-mail to join ' + s(m.companyName) + ' on GrayCo', html); }   /* patch SUBQUIET: transactional */ catch (e) { return false; }
}
/* the link's page: one button that POSTs the code (a mail scanner opening the link confirms nothing) */
function teamConfirmPage(token){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>GrayCo — confirm your e-mail</title>'
    + '<style>body{margin:0;background:#F6F3EC;font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;color:#14202E}main{max-width:520px;margin:0 auto;padding:28px 16px}.c{background:#fff;border-radius:14px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.06)}'
    + 'button{margin-top:14px;width:100%;min-height:50px;border:none;border-radius:10px;background:#D4A017;color:#14202E;font:700 17px inherit;cursor:pointer}a{color:#14202E}</style></head><body><main><div class="c" id="c"><h1 style="font-size:22px;margin:0 0 10px">Confirm your e-mail</h1>'
    + '<p>Tap the button to finish joining your company\'s team on the GrayCo portal.</p>' + PW_BOX + '<button id="b" type="button">Confirm my e-mail</button></div></main>'
    + '<script>(function(){var b=document.getElementById("b");b.onclick=function(){' + PW_JS + 'b.disabled=true;b.textContent="Confirming…";fetch(location.pathname,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"team-confirm",password:pw.value,token:' + DG().inScript(token) + '})}).then(function(r){return r.json();}).then(function(j){document.getElementById("c").innerHTML=j.ok?"<h1>✅ Confirmed</h1><p>You are on "+String(j.company||"your company").replace(/[<>&]/g,"")+"\'s team. Sign in at <a href=\\"' + CUSTOMER_PORTAL_ORIGIN + '/\\">' + CUSTOMER_PORTAL_ORIGIN.replace(/^https:\/\//, '') + '</a> or ' + PORTAL_ORIGIN.replace(/^https:\/\//, '') + ' with your e-mail and password.</p>":"<h1>Hmm</h1><p>"+String(j.error||"That did not work.").replace(/[<>&]/g,"")+"</p>";},function(){b.disabled=false;b.textContent="Try again";});};})();</script></body></html>';
}
const BASE_TRADES = ['Drywall', 'Paint', 'Framing', 'Flooring', 'Tile', 'Roofing', 'TPO Roofing', 'EPDM Roofing', 'Metal Roofing', 'Siding', 'Gutters', 'Electrical', 'Plumbing', 'HVAC', 'Concrete', 'Masonry', 'Insulation', 'Ceilings', 'Cabinets', 'Windows & Doors', 'Demolition', 'Landscaping', 'Cleaning', 'Mitigation', 'Abatement', 'Metal stairs'];   /* patch METALSTAIRS */
let tradeCache = null;
/* patch TRADESPELL */
const TRADE_TYPOS = [[/\bcocnrete\b/gi, 'concrete'], [/\bconcret\b/gi, 'concrete'], [/\bconrete\b/gi, 'concrete'], [/\bmasonary\b/gi, 'masonry'], [/\bmasonery\b/gi, 'masonry'], [/\bdrywal\b/gi, 'drywall'], [/\broffing\b/gi, 'roofing'], [/\bplumming\b/gi, 'plumbing'], [/\belectical\b/gi, 'electrical'], [/\bcarpentary\b/gi, 'carpentry'], [/\bpaintng\b/gi, 'painting'], [/\bflooing\b/gi, 'flooring']];
function tradeSpell(x){ let v = String(x == null ? '' : x); TRADE_TYPOS.forEach(function(p){ v = v.replace(p[0], function(m){ return m[0] === m[0].toUpperCase() ? p[1][0].toUpperCase() + p[1].slice(1) : p[1]; }); }); return v; }
/* ── patch SUBTRADES (owner 12/9): ONE master trade list (/trades-core.js) — grouped, English + Spanish. A trade a sub types ("Other")
   stays on the sub but is NOT a button for everyone: it waits in ✅ Approvals (_lib/tradereview.js: Map / Add / Ignore). TRADEGROW
   (every typed trade became a button) is replaced by that. */
function TRC(){ return require('./_lib/trades.js'); }
function TRV(){ return require('./_lib/tradereview.js'); }
/* patch TRADELIC: Electrical / HVAC / new-construction Plumbing need the license on file (_lib/tradelic.js; the rule in /trades-core.js) */
function TL(){ return require('./_lib/tradelic.js'); }
function tlDeps(){ return { sbUrl: sbUrl, H: H, anonKey: anonKey, BUCKET: BUCKET, MAX_FILE: MAX_FILE, safeName: safeName, getRow: getRow, upsertRows: upsertRows }; }
async function tlVocab(){ try { return await TRV().vocab(); } catch (e) { return {}; } }
async function tradeList(kind){
  const V = await TRV().vocab().catch(function(){ return {}; });
  /* the vocab without who decided (the page only needs the words) */
  const slim = { added: arr(V.added).map(function(x){ return { id: s(x.id), en: s(x.en), es: s(x.es), group: s(x.group) }; }), aliases: {}, ignored: {}, services: sa(V.services).map(s), serviceAliases: V.serviceAliases || {},
    areas: arr(V.areas).filter(function(x){ return x && typeof x === 'object'; }).map(function(x){ return { id: s(x.id), en: s(x.en), es: s(x.es), state: s(x.state), places: s(x.places) }; }), areaAliases: V.areaAliases || {} };
  Object.keys(V.aliases || {}).forEach(function(k){ const a = V.aliases[k]; slim.aliases[k] = { ids: arr(a && a.ids || a).map(s) }; });
  Object.keys(V.ignored || {}).forEach(function(k){ slim.ignored[k] = true; });
  return { trades: TRC().chips(V, kind), groups: TRC().groups(V, kind), areas: TRC().areaGroups(V), vocab: slim };
}
/* the profile's service-area picker / services tags / old typed trades, cleaned — and what a non-trade typed as a trade means
   ("Insurance claims" → the services tag; "Maintenance Nashville" → + Nashville metro) */
function sa(v){ return Array.isArray(v) ? v : []; }   /* patch SUBTRADES: a plain list (arr() keeps only objects) */
function stApply(nx, old, by){
  const T = TRC(), V = (function(){ try { return TRV()._vc ? TRV()._vc() : {}; } catch (e) { return {}; } })();
  if (nx.serviceAreas !== undefined) nx.serviceAreas = sa(nx.serviceAreas).map(s).filter(function(x, i, a){ return (x === '*' || T.areaById(x, V)) && a.indexOf(x) === i; }).slice(0, 40);
  if (nx.travelMiles !== undefined) { const m = parseInt(nx.travelMiles, 10); if (m > 0) nx.travelMiles = Math.min(2000, m); else delete nx.travelMiles; }
  if (nx.travelFrom !== undefined) nx.travelFrom = clip(nx.travelFrom, 60);
  if (nx.services !== undefined) nx.services = sa(nx.services).map(function(x){ return clip(x, 60); }).filter(Boolean).slice(0, 20);
  nx.serviceArea = clip(nx.serviceArea, 400);
  const c = T.canon(sa(nx.trades), V);
  if (c.services.length) nx.services = sa(nx.services).concat(c.services.filter(function(x){ return sa(nx.services).indexOf(x) < 0; }));
  c.areas.forEach(function(a){ const ac = T.areaCanon(a, V); ac.ids.forEach(function(id){ nx.serviceAreas = sa(nx.serviceAreas); if (nx.serviceAreas.indexOf(id) < 0) nx.serviceAreas.push(id); }); });
  if (!s(nx.serviceArea) && sa(nx.serviceAreas).length) nx.serviceArea = stAreaText(nx);
  /* the old typed trades are kept (archived, never purged) when a save drops them */
  if (old && Array.isArray(old.trades)) { const now = new Date().toISOString(), keep = sa(nx.trades).map(low);
    const gone = old.trades.filter(function(x){ return typeof x === 'string' && s(x) && keep.indexOf(low(x)) < 0; });
    if (gone.length) nx.tradesArchive = sa(old.tradesArchive).concat(gone.map(function(x){ return { v: clip(x, 80), at: now, by: low(by) }; })); else if (old.tradesArchive) nx.tradesArchive = old.tradesArchive; }
  return nx;
}
function stAreaText(p){ const T = TRC(); return sa(p.serviceAreas).map(function(id){ return T.areaLabel(id, 'en'); }).filter(Boolean).concat(p.travelMiles ? ['within ' + p.travelMiles + ' miles of ' + (s(p.travelFrom) || s(p.businessCity) || 'our city')] : []).join(', ').slice(0, 400); }
function stMissing(p){ const out = []; if (!s(p && p.description)) out.push('description'); if (!TRC().hasArea(p || {})) out.push('serviceArea'); return out; }
/* only a sub approved from this release on (mustFinish set at approval) is held; already-approved subs keep the dismissible banner */
function stMustFinish(p){ return !!p && p.mustFinish === true && p.approved === true && (p.role === 'sub' || p.role === 'supplier'); }
function stGate(who){
  if (!who || who.isAdmin || !who.profile || !stMustFinish(who.profile)) return;
  const miss = stMissing(who.profile); if (!miss.length) return;
  const e = Fail(428, 'Finish your profile first: ' + miss.map(function(x){ return x === 'description' ? 'what your company does' : 'your service area'; }).join(' and ') + '. Open My Profile → Finish your profile.');
  e.extra = { code: 'finish_profile', missing: miss }; throw e;
}
const PAPER_TYPES = ['w9', 'insurance_general', 'insurance_workers_comp', 'license', 'other'];
function paperSig(id, exp){ return crypto.createHmac('sha256', 'signup-papers|' + (svcKey() || 'dev')).update(id + '.' + exp).digest('hex').slice(0, 32); }
function paperToken(id){ const exp = Date.now() + 2 * 3600e3; return id + '.' + exp + '.' + paperSig(id, exp); }
function paperUser(tok){
  const m = /^(u_[A-Za-z0-9]{4,40})\.(\d{10,16})\.([0-9a-f]{32})$/.exec(s(tok)); if (!m) throw Fail(401, 'The sign-up link has expired. Sign in and add your papers in My Documents.');
  if (Number(m[2]) < Date.now()) throw Fail(401, 'The sign-up link has expired. Sign in and add your papers in My Documents.');
  const a = Buffer.from(paperSig(m[1], m[2])), b = Buffer.from(m[3]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw Fail(401, 'The sign-up link is not valid.');
  return m[1];
}
function day10(v){ const d = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
function cleanPaper(x, id){
  const type = PAPER_TYPES.indexOf(s(x && x.type)) > -1 ? s(x.type) : '';
  const ref = s(x && x.fileRef); if (!type || ref.indexOf('u/' + id + '/') !== 0 || /\.\./.test(ref)) return null;
  const exempt = type === 'insurance_workers_comp' && x.wcExempt === true;
  const exp = day10(x.expirationDate);
  if ((type === 'insurance_general' || (type === 'insurance_workers_comp' && !exempt)) && !exp && x.expUnknown !== true) return null;   /* insurance needs its expiration date — patch COIREAD: or "not found on the paper" (GrayCo checks it; the file is never dropped) */
  const o = { id: 'd' + crypto.randomBytes(5).toString('hex'), type: type, label: s(x.label).slice(0, 120), fileName: s(x.fileName).slice(0, 160) || 'file', fileSize: Number(x.fileSize) || 0, fileType: s(x.fileType).slice(0, 80),
    fileRef: ref, expirationDate: exp || null, uploadedAt: new Date().toISOString(), atSignup: true };
  if (exempt) { o.wcExempt = true; o.label = o.label || 'Workers\' comp exemption (sole proprietor)'; }
  if (!exp && x.expUnknown === true && /^insurance_/.test(type)) o.expUnknown = true;   /* patch COIREAD */
  if (x.docRead && typeof x.docRead === 'object') { o.docRead = x.docRead; if (Array.isArray(x.docRead.typed)) o.docRead.typed = x.docRead.typed; }
  require('./_lib/coiread.js').stamp(o);
  if (type === 'license') { o.licState = s(x.licState).toUpperCase().slice(0, 2); o.licType = s(x.licType).slice(0, 80); o.licNumber = s(x.licNumber).slice(0, 60); o.label = o.label || ['License', o.licState, o.licType, o.licNumber].filter(Boolean).join(' '); }
  return o;
}
async function signupUpload(body){
  const id = paperUser(body.paperToken), size = Number(body.size) || 0;
  if (size <= 0 || size > MAX_FILE) throw Fail(413, 'Files can be up to 50 MB.');
  const path = 'u/' + id + '/' + crypto.randomBytes(8).toString('hex') + '-' + safeName(body.name);
  const r = await fetch(sbUrl() + '/storage/v1/object/upload/sign/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: H(), body: '{}' });
  if (!r.ok) throw Fail(502, 'Could not prepare the upload (' + r.status + ').');
  const j = await r.json();
  return { path: path, url: sbUrl() + '/storage/v1' + j.url, apikey: anonKey() };
}
async function signupPapers(body){
  const id = paperUser(body.paperToken);
  const u = await getRow('users', id); if (!u || u.data.role !== 'sub') throw Fail(404, 'That account is gone.');
  const add = arr(body.items).slice(0, 20).map(function(x){ return cleanPaper(x, id); }).filter(Boolean);
  if (!add.length) return { ok: true, saved: 0 };
  const old = await getRow('subdocs', id), have = arr(old && old.data && old.data.items);
  const one = { w9: 1, insurance_general: 1, insurance_workers_comp: 1 };
  const keep = have.filter(function(d){ return !(d && one[d.type] && add.some(function(a){ return a.type === d.type; })); });
  await upsertRows([{ collection: 'subdocs', id: id, user_id: id, data: { items: keep.concat(add) } }], s(u.data.email) || 'signup');
  await PSUBS().mark('docs');   /* patch PORTALSUBS */
  return { ok: true, saved: add.length };
}
async function deleteAuthUser(id){
  try { await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'DELETE', headers: H() }); } catch (e) {}
}

/* ── e-mail ───────────────────────────────────────────────────────────────── */
function portalLink(){ return PORTAL_ORIGIN + '/'; }
/* patch A2HS: the home-screen tip for the bid-site invite / sign-up / approval e-mails (one small line under the button) */
function appTip(es){ return es ? 'Consejo: agréguelo a la pantalla de inicio de su teléfono y funciona como una app — iPhone: Compartir → Agregar a inicio; Android: ⋮ → Instalar app.' : "Tip: add it to your phone's home screen and it works like an app — iPhone: Share → Add to Home Screen; Android: ⋮ → Install app."; }
function mailHtml(title, lines, button, tip){
  return '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0F172A">' +
    /* patch MAILHEAD (owner 11/23: "I don't want it to say GrayCo Bids, I want that to be more white and navy and look better, not faded"):
       a white header with the full-color logo (its own white box — phones' dark mode can't wash it out) and a solid navy bar under it */
    '<div style="background:#ffffff;padding:16px 20px 12px;text-align:center;border-bottom:6px solid #0F1D2F"><img src="' + esc((String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/grayco-logo-wide.jpg') + '" alt="GrayCo Construction Services" width="200" style="display:block;margin:0 auto;border:0;max-width:200px;height:auto"></div>' +
    '<div style="padding:20px;border:1px solid #EDE9E0;border-top:0"><h2 style="margin:0 0 12px;font-size:18px">' + esc(title) + '</h2>' +
    lines.map(function(l){ return '<p style="margin:0 0 10px;line-height:1.5">' + l + '</p>'; }).join('') +
    (button ? '<p style="margin:18px 0 0"><a href="' + esc(button.href) + '" style="background:#D4A017;color:#140665;padding:11px 18px;border-radius:999px;text-decoration:none;font-weight:700">' + esc(button.label) + '</a></p>' : '') +
    (tip ? '<p style="margin:16px 0 0;font-size:14px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px">📲 ' + esc(tip) + '</p>' : '') +
    '<p style="margin:18px 0 0;font-size:12px;color:#64748B">GrayCo Construction Services, LLC · ' + require('./_lib/brand.js').companyAddress() + ' · ' + OFFICE_PHONE + '</p></div></div>';
}
/* patch SUBQUIET: a notice to a sub / supplier goes through the sub-notice gate (_lib/subnotify.js): the portal always, the e-mail only when
   urgent. SNm → true when an e-mail went out now; SNh → true when it is handled (sent, waiting for the morning, or kept in the portal) */
function SNm(kind, to, o, subject, html){ return require('./_lib/subnotify.js').mail(kind, to, subject, html, Object.assign({ send: function(t2, sj, h){ return require('./_lib/custquiet.js').run('trade', function(){ return sendMail(t2, sj, h); }); } }, o || {})); }
/* the same, with the whole answer: sent, queued (when) or on the bid site only */
function SNr(kind, to, o, subject, html){ return require('./_lib/subnotify.js').send(Object.assign({ send: function(t2, sj, h){ return require('./_lib/custquiet.js').run('trade', function(){ return sendMail(t2, sj, h); }); } }, o || {}, { kind: kind, to: to, subject: subject, html: html })); }
async function SNh(kind, to, o, subject, html){ const SN = require('./_lib/subnotify.js'); return SN.handled(await SN.send(Object.assign({ kind: kind, to: to, subject: subject, html: html, send: function(t2, sj, h){ return require('./_lib/custquiet.js').run('trade', function(){ return sendMail(t2, sj, h); }); } }, o || {}))); }
/* patch SUBREPLY (owner: "the bids come from bids and … their portals come from portal. All replies … go to CRM"): opts = { kind: 'bids' |
   'portal', pid + subId (a CRM job + sub) | bidJob + bidUser (a bid-site job + account) } — else the sub-notice gate's context, else the
   subject. From GrayCo Bids <bids@> / GrayCo Portal <portal@>; Reply-To sub+<token>@in.grayco-cs.com (that job's thread) or
   subs@in.grayco-cs.com — never a person's mailbox or replies@ (staff-only alerts keep the old Reply-To). _lib/subreply.js */
async function sendMail(to, subject, html, opts){
  const key = s(process.env.RESEND_API_KEY);
  to = (Array.isArray(to) ? to : [to]).map(low).filter(okEmail);
  to = Array.from(new Set(to));
  if (!key || mailOff() || !to.length) return false;
  const SR = require('./_lib/subreply.js'), so = SR.opts(opts, subject);
  const r = await fetch('https://api.resend.com/emails', { method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: SR.fromFor(so.kind) /* MAILHEAD · SUBREPLY */, reply_to: await SR.replyTo(so, to), to: to, subject: require('./_lib/mailtag.js').tag(subject, to, 'subs bids'), html: html }) });
  return r.ok;
}
/* patch MAILOPEN (owner 12/28: "This should open into it directly not a sign in page"): a staff e-mail about one question / message / bid / quote. Each person
   gets their own copy with their own button (the page netlify/functions/mail-open.js opens right on it); no personal link → today's button. */
function MO(){ return require('./_lib/mailopen.js'); }
async function sendOwn(kind, id, jobId, to, subject, title, lines, label, otherwise){
  let ok = false;
  for (const e of Array.from(new Set((Array.isArray(to) ? to : [to]).map(low).filter(okEmail)))) {
    let href = ''; try { const own = await MO().readerOf(e); href = own ? MO().url(kind, id, own, jobId) : ''; } catch (x) { href = ''; }
    try { if (await sendMail([e], subject, mailHtml(title, lines, { href: href || otherwise || portalLink(), label: label }))) ok = true; } catch (x) { console.warn('[subportal] staff e-mail', x.message); }
  }
  return ok;
}
/* everyone bidding on a job: the invited and the ones who sent a bid (what 'answer-to-bidders' e-mails and the page counts) */
async function biddersOf(jobId){
  const emails = new Set();
  (await listRows([eq('collection', 'invites'), eq('job_id', jobId)])).forEach(function(r){ if (okEmail(low(r.email))) emails.add(low(r.email)); });
  (await listRows([eq('collection', 'bids'), eq('job_id', jobId)])).forEach(function(r){ if (r.data.manual || bmGone(r.data)) return; const e = low(r.data.userEmail); if (okEmail(e)) emails.add(e); });   /* patch MANUALBID: a bid GrayCo entered by hand puts no one on a mailing */
  return Array.from(emails);
}
/* patch RESETMAIL (owner 11/13: "the link didn't send to one guy for forgot password … fix this right now"): the bid site's
   "Forgot password?" no longer depends on Supabase's own mailer (it only e-mails a few addresses an hour, and only addresses
   allowed on the Supabase project). The server makes the one-time Supabase reset link (admin generate_link, type recovery)
   and e-mails it from portal@grayco-cs.com through Resend — tagged as a reply the person asked for, so ⏸ data-entry mode
   lets it go. Same answer whether or not the address has an account (no account lookup by strangers). */
const RESET_SEEN = new Map();
function resetBack(v){
  try { const u = new URL(s(v)); const ok = [new URL(PORTAL_ORIGIN).host, 'bids.grayco-cs.com', 'crm.grayco-cs.com', 'graycocrm1.netlify.app'];
    if (u.protocol === 'https:' && ok.indexOf(u.host) > -1) return u.origin + u.pathname; } catch (e) {}
  return PORTAL_ORIGIN + '/';
}
/* patch BIDPATH PWTEXT: the real dependencies of _lib/pwtext.js */
let PWT = null;
function pwTextLib(){
  if (PWT) return PWT;
  const PT = require('./_lib/pwtext.js'), MG = require('./_lib/mailguard.js');
  Object.assign(PT._D, {
    user: async function(email){ const r = (await listRows([eq('collection', 'users'), eq('email', low(email))]).catch(function(){ return []; }))[0]; return r && r.data ? r.data : null; },
    save: async function(prof){ await upsertRows([rowFor('users', prof)], low(prof.email)); return true; },
    crmPhone: async function(prof){ try { const PA = require('./portal-access.js')._acct; const sub = PA.crmSubOf(await PA.crmData(), prof); return s(sub && (sub.cell || sub.mobile || sub.phone)); } catch (e) { return ''; } },
    text: function(phone, code, o){ return MG.subSend(function(){ return require('./_lib/codetext.js').sendCode(phone, code, o); }); },
    mailCode: function(email, code, o){
      const es = o && o.lang === 'es';
      const html = mailHtml(es ? 'Su código de GrayCo' : 'Your GrayCo code', es ? ['Su código para cambiar la contraseña en bids.grayco-cs.com: <b style="font-size:22px;letter-spacing:3px">' + code + '</b>', 'Sirve ' + PT.CODE_MIN + ' minutos. Si no lo pidió, ignore este correo.']
        : ['Your code to reset your password on bids.grayco-cs.com: <b style="font-size:22px;letter-spacing:3px">' + code + '</b>', 'It works for ' + PT.CODE_MIN + ' minutes. If you did not ask, ignore this e-mail.']);
      return MG.subSend(function(){ return MG.codeSend(function(){ return require('./_lib/custquiet.js').run('reply', function(){ return sendMail(email, es ? 'Su código de GrayCo' : 'Your GrayCo code', html, { kind: 'portal' }); }); }); });
    },
    setPassword: async function(uid, pw){
      try { const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(s(uid)), { method: 'PUT', headers: H(), body: JSON.stringify({ password: pw }) });
        if (r.ok) return { ok: true }; let j = {}; try { j = await r.json(); } catch (e) {} return { ok: false, error: /weak|short|characters/i.test(s(j.msg || j.message)) ? 'That password is too weak — use at least 8 characters with a number.' : '' }; } catch (e) { return { ok: false }; }
    },
    signIn: async function(email, pw){
      try { const r = await fetch(sbUrl() + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: anonKey(), 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, password: pw }) }); return r.ok ? await r.json() : null; } catch (e) { return null; }
    },
    pair: function(l){ require('./_lib/personwall.js').together(l); },
    bell: function(key, title, sub){ return MG.staffBell(key, title, sub); },
    hit: function(key, win){ return MG.D.hit(key, win); }
  });
  PWT = PT; return PT;
}
async function resetPassword(body){
  const email = low(body.email);
  if (!okEmail(email)) throw Fail(400, 'Enter the e-mail you signed up with.');
  const now = Date.now(), last = RESET_SEEN.get(email) || 0;
  if (now - last < 45e3) return { ok: true, sent: true };   /* one e-mail per address every 45 s (a double tap) */
  RESET_SEEN.set(email, now); if (RESET_SEEN.size > 2000) RESET_SEEN.clear();
  { const ur = (await listRows([eq('collection', 'users'), eq('email', email)]).catch(function(){ return []; }))[0];   /* patch SUBSEC: a removed account gets no reset link (the same answer) */
    if (await GONE().hit({ email: email, createdAt: ur && ur.data ? s(ur.data.createdAt) || '0' : '' }).catch(function(){ return null; })) return { ok: true, sent: true }; }
  if (!(await require('./_lib/personwall.js').codeTake([email])).ok) return { ok: true, sent: true };   /* patch PERSONWALL: 3 an hour, 5 a day; the last link keeps working, the answer is the same as for an e-mail nobody knows */
  const back = resetBack(body.back);
  let link = '';
  try {
    const r = await fetch(sbUrl() + '/auth/v1/admin/generate_link', { method: 'POST', headers: H(), body: JSON.stringify({ type: 'recovery', email: email, redirect_to: back }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    link = s(j.action_link || (j.properties && j.properties.action_link));
    if (!r.ok || !link) { try { console.log('[reset] no link for an address (' + r.status + ')'); } catch (e) {} return { ok: true, sent: true }; }
  } catch (e) { throw Fail(503, 'The sign-in service did not answer. Try again in a minute.'); }
  let es = false;
  try { const rows = await fetch(sbUrl() + '/rest/v1/sp_rows?select=data&collection=eq.users&email=eq.' + encodeURIComponent(email) + '&limit=1', { headers: H() }).then(function(x){ return x.ok ? x.json() : []; }); es = !!(rows[0] && rows[0].data && rows[0].data.lang === 'es'); } catch (e) {}
  const subj = es ? 'Cambie su contraseña de GrayCo' : 'Reset your GrayCo password';   /* MAILHEAD */
  const html = mailHtml(es ? 'Cambiar la contraseña' : 'Reset your password', es
    ? ['Alguien (esperamos que usted) pidió cambiar la contraseña de ' + esc(email) + ' en bids.grayco-cs.com.', 'Toque el botón para elegir una contraseña nueva. El enlace sirve una sola vez.', 'Si no lo pidió, ignore este correo.']
    : ['Someone (hopefully you) asked to reset the password for ' + esc(email) + ' on bids.grayco-cs.com.', 'Tap the button to choose a new password. The link works once.', 'If you did not ask, you can ignore this e-mail.'],
    { href: link, label: es ? 'Elegir una contraseña nueva' : 'Choose a new password' });
  const ok = await require('./_lib/subnotify.js').mail('password_reset', email, subj, html, { send: function(t2, sj, h){ return require('./_lib/custquiet.js').run('reply', function(){ return sendMail(t2, sj, h); }); } });   /* patch SUBQUIET: transactional */
  if (!ok) throw Fail(502, 'The e-mail could not be sent. Call GrayCo ' + OFFICE_PHONE + '.');
  return { ok: true, sent: true };
}
/* patch OFFICEMAIL (owner 11/23: "I don't want all these bids to clog up my office email … they go to CRM already"): the office mailbox
   (office@ / SUBPORTAL_NOTIFY) gets no e-mail about bid-site / sub-portal events any more — sign-ups (✅ Approvals), new / late bids,
   material quotes, messages, questions, plan requests (🔔 For you + To-Do + push for the PM / estimator), team joins (an office To-Do).
   The owners' e-mail stays as it is. Kept: a SUPPLIER sign-up (approved automatically — no ✅ Approvals card, nothing else in the CRM). */
function officeBox(e){ e = low(e); return !!e && (e === OFFICE || e === low(process.env.SUBPORTAL_NOTIFY)); }
function notOffice(list){ return (Array.isArray(list) ? list : [list]).map(low).filter(function(e){ return e && !officeBox(e); }); }
/* someone who no longer works here (the CRM's people list or the staff list says so) gets no bid news: their mail goes to the Senior PM, else to
   the admins. An address nobody knows stays as it was; when the lists cannot be read, nothing changes. */
async function stillHere(emails){
  const list = Array.from(new Set((emails || []).map(low).filter(Boolean))); if (!list.length) return list;
  const P = require('./_lib/people.js'); let d = {}, st = [];
  try { d = await kvRead(['users', P.SENIOR_KEY]); } catch (e) { d = {}; } try { st = await staffList(); } catch (e) { st = []; }
  const us = arr(d.users), rec = function(e){ return us.filter(function(u){ return low(u && u.email) === e; }); };
  const left = list.filter(function(e){ const r = rec(e); return r.length > 0 && !r.some(P.isActive); }); if (!left.length) return list;
  const h = P.seniorPm(us, d[P.SENIOR_KEY]), ok = function(e){ return okEmail(e) && left.indexOf(e) < 0 && !(rec(e).length && !rec(e).some(P.isActive)); };
  const inst = h && ok(low(h.email)) ? [low(h.email)] : st.filter(function(x){ return x.role === 'admin'; }).map(function(x){ return x.email; }).concat(us.filter(function(u){ return P.isActive(u) && /^admin$/i.test(s(u.role)); }).map(function(u){ return low(u.email); })).filter(ok);
  return Array.from(new Set(list.filter(function(e){ return left.indexOf(e) < 0; }).concat(inst)));
}
async function staffEmailsFor(job){
  const out = [];   /* patch OFFICEMAIL: was [SUBPORTAL_NOTIFY || office@] first */
  if (job) [job.postedBy, job.pmEmail].forEach(function(e){ if (okEmail(low(e))) out.push(low(e)); });   /* patch BIDPOST: the person who posted it and its PM hear too */
  if (job) {
    const ids = [job.pmId, job.estimatorId].filter(Boolean);
    if (ids.length) {
      (await listRows([eq('collection', 'users'), inList('id', ids)])).forEach(function(r){ if (r.data.role === 'admin') out.push(r.email); });
    }
  }
  return out;
}
/* ── PLANS: ZIP / PDF upload, "Request plans", "Plans are ready" (owner request, 21 Oct 2026) ──────────────
   • An admin uploads a ZIP or a PDF (CRM Subs tab → Plans requested, or the bid job here). A ZIP is unpacked
     HERE, on the server: one file per drawing, the folder names kept as the category, PDF / image / DWG only,
     size limits below. Every file goes to the subportal-files bucket and onto the job's plans list (the same
     plans/<jobId> row the bid site and the Lead Inbox (patch LD2, _lib/bid-portal.js) use).
   • A sub on a job with no plans taps "Request plans — I'm interested in bidding": recorded (who, when, note,
     trade) in planreqs/<jobId>__<userId>; Owner 1, Owner 2 and the job's estimator (the Senior Estimator — the Estimator role — when none
     is set) get an e-mail, a phone push when push is set up, and one CRM to-do per job.
   • As soon as the job has plans (uploaded here, saved in the bid site, or copied by the Lead Inbox), every
     sub who asked gets "Plans are ready for <job>" once, in their language. It is a transactional notice
     (no approval step).
   • Subs see plans only of jobs they may see (approved, and the job public or they are invited; never a draft). */
const zlib = require('zlib');
/* patch PLANREQ-B: every common file type (was PDF / pictures / DWG only) — the ZIP itself is unpacked, not stored */
const PLAN_EXT = (function(){ const T = require('./_lib/tradeguess.js').TYPES, o = {}; Object.keys(T).forEach(function(k){ if (k !== 'zip') o[k] = T[k]; }); return o; })();
const ZIP_LIMITS = { files: 300, total: 250 * 1024 * 1024, each: MAX_FILE };
/* patch SUBFLOW: "Addendum 2.pdf", "ADD-01 Revised doors.pdf", "Addendum #3", "Addenda No. 4" → its number (0 = an addendum with no number); null = not an addendum */
function addendumNum(n){
  const w = s(n).replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[_]+/g, ' ');
  let m = /\baddend(?:um|a)\b\s*(?:no\.?|number|#)?\s*0*(\d{1,2})\b/i.exec(w) || /(?:^|[^A-Za-z])add\s*[-#.]?\s*0*(\d{1,2})(?:\b|[^0-9])/i.exec(w);
  if (m) return parseInt(m[1], 10);
  return /\baddend(?:um|a)\b/i.test(w) ? 0 : null;
}
function extOf(n){ const m = /\.([A-Za-z0-9]{2,5})$/.exec(s(n)); return m ? m[1].toLowerCase() : ''; }
/* a small ZIP reader (stored + deflate; no encryption, no ZIP64) — every size is checked before anything is unpacked */
function unzip(buf){
  const out = [], skipped = [];
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw Fail(400, 'That is not a ZIP file (or it is damaged).');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16), total = 0;
  if (n > 2000) throw Fail(413, 'That ZIP has too many files.');
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw Fail(400, 'That ZIP file is damaged.');
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString(flags & 0x800 ? 'utf8' : 'latin1').replace(/\\/g, '/');
    p += 46 + nl + xl + cl;
    const base = name.split('/').pop();
    if (!base || name.endsWith('/')) continue;                                         /* a folder */
    if (/(^|\/)(__MACOSX|\.)/.test(name) || /^\./.test(base) || /^thumbs\.db$/i.test(base)) continue;   /* Mac / Windows extras */
    const ext = extOf(base);
    if (!PLAN_EXT[ext]) { skipped.push({ name: name, why: 'not a file type a bid job takes' }); continue; }
    if (flags & 1) { skipped.push({ name: name, why: 'password-protected' }); continue; }
    if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF) { skipped.push({ name: name, why: 'too big' }); continue; }
    if (usize > ZIP_LIMITS.each) { skipped.push({ name: name, why: 'over 50 MB' }); continue; }
    if (out.length >= ZIP_LIMITS.files) { skipped.push({ name: name, why: 'more than ' + ZIP_LIMITS.files + ' files in one ZIP' }); continue; }
    if (total + usize > ZIP_LIMITS.total) { skipped.push({ name: name, why: 'the ZIP is over 250 MB unpacked' }); continue; }
    if (off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) { skipped.push({ name: name, why: 'damaged' }); continue; }
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.slice(start, start + csize);
    let data;
    try { data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, usize) }) : null; } catch (e) { data = null; }
    if (!data || data.length !== usize) { skipped.push({ name: name, why: 'could not be unpacked' }); continue; }
    total += usize;
    const dirs = name.split('/').slice(0, -1).filter(Boolean);
    out.push({ name: base, folder: dirs.join(' / '), ext: ext, data: data });
  }
  return { files: out, skipped: skipped };
}
async function storageGet(path){
  const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { headers: H() });
  if (!r.ok) throw Fail(404, 'The uploaded file was not found — upload it again.');
  return Buffer.from(await r.arrayBuffer());
}
async function storagePut(path, buf, type){
  const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), {
    method: 'POST', headers: H({ 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'true' }), body: buf });
  if (!r.ok && r.status !== 409) throw Fail(502, 'Could not store ' + path.split('/').pop() + ' (' + r.status + ').');
}
async function plansOf(jobId){ const r = await getRow('plans', jobId); return r ? arr(r.data.items) : []; }
/* patch PLANREQ-B/C (owner 11/12: "make sure I can add all types of files … if I add scopes and plans and specs put them in scopes by trade"):
   every common file type goes on a bid job (PDF, pictures incl. HEIC / TIFF, Word, Excel / CSV, PowerPoint, TXT / RTF, DWG / DXF, ZIP — 50 MB
   each; bigger → a 🔗 link), and each file is sorted (_lib/tradeguess.js — the name, and the start of a PDF / Word / Excel file's text):
     plans  → the job's plans (category Plans or the ZIP folder), linked to the trades a sheet number names (E-101 → Electrical);
     specs  → the plans list, category Specs, linked to their trades (Div 09 → Drywall, Paint, Flooring, Tile, Ceilings);
     scope  → that trade's scope on the job (tradeScopes[].files — a sub sees the scopes of their own trades only); no trade → category Scope.
   The person's choice wins: body.sort { "<ZIP path or file name>": { kind, trades } } (CRM 📂 Manage shows the guesses with a ▾ to change),
   or body.kind / body.trades for one file (a trade's own 📎 Add files). */
function TG(){ return require('./_lib/tradeguess.js'); }
function sortOf(body, key, name, buf){
  const pick = body && body.sort && typeof body.sort === 'object' ? (body.sort[key] || body.sort[name]) : null;
  const want = pick || (body && (body.kind || body.trades) && !body.sort ? { kind: body.kind, trades: body.trades } : null);
  const g = TG().guess(key || name, buf && buf.length <= 20 * 1024 * 1024 ? TG().text(buf, extOf(name)) : '');
  const kind = want && TG().KINDS.indexOf(s(want.kind)) > -1 ? s(want.kind) : g.kind;
  const trades = want && Array.isArray(want.trades) ? want.trades.map(function(x){ return s(x).slice(0, 60); }).filter(Boolean).slice(0, 8) : g.trades;
  return { kind: kind, trades: trades, why: want ? 'picked' : g.why };
}
async function plansGuess(who, body){   /* staff: what each file (or each file inside a ZIP) looks like, before it is saved */
  const ref = s(body.fileRef), name = s(body.name) || ref.split('/').pop(), ext = extOf(name);
  if (!/^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(ref) || ref.indexOf('..') > -1) throw Fail(400, 'Upload the file first.');
  const bigZip = ext === 'zip' && Number(body.size) > MAX_FILE;   /* patch BIGUPLOAD: a ZIP over 50 MB stays one file (a function cannot unpack it) */
  if (ext === 'zip' && !bigZip) {
    const z = unzip(await storageGet(ref));
    return { ok: true, zip: true, files: z.files.map(function(f){ const key = (f.folder ? f.folder + '/' : '') + f.name, g = sortOf({}, key, f.name, f.data); return { key: key, name: f.name, folder: f.folder, size: f.data.length, kind: g.kind, trades: g.trades, why: g.why }; }), skipped: z.skipped };
  }
  if (!PLAN_EXT[ext] && !bigZip) throw Fail(400, 'That kind of file can not go on a bid job: ' + name);
  let buf = null; if ((Number(body.size) || 0) <= 20 * 1024 * 1024 && /^(pdf|docx|xlsx|xlsm|pptx|txt|csv|rtf)$/.test(ext)) { try { buf = await storageGet(ref); } catch (e) { buf = null; } }
  const g = sortOf({}, name, name, buf);
  return { ok: true, zip: false, files: [{ key: name, name: name, folder: '', size: Number(body.size) || 0, kind: g.kind, trades: g.trades, why: g.why }] };
}
/* the files (already in the store) go on the job: its plans, its record, a scope on its trade; whoever asked for plans hears (as before) */
async function planItemsAdd(who, jobId, added, toScope){
  const jr = await getRow('jobs', jobId); if (!jr) throw Fail(404, 'That bid job is not in the bid site.');
  const have = await plansOf(jobId), jd = Object.assign({}, jr.data); jd.tradeScopes = arr(jd.tradeScopes).map(function(x){ return Object.assign({}, x, { files: arr(x.files).slice() }); });
  if (added.length) {
    /* the same name twice (A1.pdf in two folders): the folder goes in front, so each one is its own download */
    const names = {}; have.forEach(function(x){ names[low(x.name)] = 1; });
    added.forEach(function(x){ if (names[low(x.name)] && x.category && x.category !== 'Plans') x.name = x.category.split(' / ').pop() + ' — ' + x.name; names[low(x.name)] = 1; });
    await upsertRows([{ collection: 'plans', id: jobId, job_id: jobId, data: { items: have.concat(added) } }], who.email);
    /* the job record lists the plans too (name / size / type / category / trades — what the bid site shows) */
    jd.plans = arr(jd.plans).concat(added.map(function(x){ return Object.assign({ name: x.name, size: x.size, type: x.type, category: x.category, trades: x.trades || [] }, x.planSet ? { planSet: x.planSet } : {}); }));   /* patch PLANSPLIT: + the plan-set tag */
  }
  toScope.forEach(function(x){   /* a scope file → each trade it is for (a new trade box when the job has none yet) */
    x.trades.forEach(function(tr){
      let ts = jd.tradeScopes.find(function(y){ return low(y.trade) === low(tr); });
      if (!ts) { ts = { id: 'ts_' + crypto.randomBytes(4).toString('hex'), trade: tr, scope: '', mode: 'manual', files: [] }; jd.tradeScopes.push(ts); }
      if (!ts.files.some(function(f){ return f.fileRef === x.fileRef || (x.sha && f.sha === x.sha && low(f.name) === low(x.name)); })) ts.files.push(Object.assign({ name: x.name, size: x.size, type: x.type, fileRef: x.fileRef, at: x.at, by: x.by }, x.sha ? { sha: x.sha, folder: x.category || '' } : {}));
    });
  });
  if (added.length || toScope.length) {
    if (toScope.length) { const want = arr([]).concat(tradeSplitTop(s(jd.tradesSought), ',')); jd.tradeScopes.forEach(function(ts){ if (s(ts.trade) && !want.some(function(w){ return low(w) === low(ts.trade); })) want.push(s(ts.trade)); }); jd.tradesSought = want.join(', '); }
    jd.updatedAt = new Date().toISOString();
    await upsertRows([{ collection: 'jobs', id: jobId, job_id: jobId, data: jd }], who.email);
  }
  return added.length ? await notifyPlanRequests(jobId) : 0;
}
async function plansImport(who, body){
  const jobId = s(body.jobId), ref = s(body.fileRef);
  if (!okId(jobId)) throw Fail(400, 'Pick a bid job first.');
  const job = await getRow('jobs', jobId); if (!job) throw Fail(404, 'That bid job is not in the bid site.');
  if (!/^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(ref) || ref.indexOf('..') > -1) throw Fail(400, 'Upload the file first.');
  const name = s(body.name) || ref.split('/').pop(), ext = extOf(name);
  /* patch SUBFLOW (owner 11/23: "when I put an addendum it should put it under Addendums on the bid portal"): a file named as an addendum
     is never filed with the plans — it is posted as that addendum (subportal 'addendum-post'); the page asks first */
  if (ext !== 'zip' && addendumNum(name) !== null && body.asPlan !== true) return { ok: true, added: [], scoped: [], skipped: [], total: (await plansOf(jobId)).length, notified: 0,
    addenda: [{ name: name, fileRef: ref, size: Number(body.size) || 0, type: PLAN_EXT[ext] || 'application/octet-stream', num: addendumNum(name) }] };
  const have = await plansOf(jobId), known = {}; have.forEach(function(x){ if (x && x.sha) known[x.sha] = 1; });
  const OP = require('./_lib/oneplan.js'), onJob = OP.onJobTest(job.data, have);   /* patch ONEPLAN: the same file (its fingerprint) is never on a job twice, whichever way it came */
  const added = [], skipped = [], toScope = [];
  const place = function(item, srt){
    item.kind = srt.kind; item.trades = srt.trades;
    if (srt.kind === 'scope' && srt.trades.length) { toScope.push(item); return; }
    if (srt.kind === 'specs' && (!item.category || item.category === 'Plans')) item.category = 'Specs';
    if (srt.kind === 'scope') item.category = 'Scope — all subs';   /* patch PLANREQ-I: a scope for every sub, with the plans */
    added.push(item);
  };
  const bigZip = ext === 'zip' && Number(body.size) > MAX_FILE;   /* patch BIGUPLOAD: a ZIP over 50 MB (uploaded in pieces) is kept as ONE plan file — a function cannot unpack it */
  if (ext === 'zip' && !bigZip) {
    const z = unzip(await storageGet(ref));
    skipped.push.apply(skipped, z.skipped);
    for (const f of z.files) {
      const sha = crypto.createHash('sha256').update(f.data).digest('hex'), key = (f.folder ? f.folder + '/' : '') + f.name;
      if (known[sha] || onJob(sha)) { skipped.push({ name: key, why: 'already on the job' }); continue; }
      const path = 'staff/plans/' + jobId + '/' + sha.slice(0, 16) + '-' + safeName(f.name);
      await storagePut(path, f.data, PLAN_EXT[f.ext]);
      known[sha] = 1;
      place({ name: f.name, size: f.data.length, type: PLAN_EXT[f.ext], fileRef: path, category: f.folder || 'Plans', sha: sha, from: name, at: new Date().toISOString(), by: who.email }, sortOf(body, key, f.name, f.data));
    }
  } else if (PLAN_EXT[ext] || bigZip) {
    let all = null, buf = null; if ((Number(body.size) || 0) <= MAX_FILE) { try { all = await storageGet(ref); } catch (e) { all = null; } }   /* patch ONEPLAN: read once for its fingerprint */
    if (all && (Number(body.size) || 0) <= 20 * 1024 * 1024 && !body.sort && !body.kind && /^(pdf|docx|xlsx|xlsm|pptx|txt|csv|rtf)$/.test(ext)) buf = all;
    const sha1 = all && all.length ? crypto.createHash('sha256').update(all).digest('hex') : '';
    const dup = sha1 && s(body.kind) !== 'scope' ? onJob(sha1) : null;   /* the same file again (its name, or put there from the project / lead); a scope still goes on its trade */
    if (dup && (dup.src || low(dup.name) === low(name))) { skipped.push({ name: name, why: 'already on the job' }); return { ok: true, added: [], scoped: [], skipped: skipped, total: have.length, notified: 0 }; }
    const ps = body.planSet && typeof body.planSet === 'object' && /^ps_[a-z0-9]{4,30}$/.test(s(body.planSet.id)) ? { id: s(body.planSet.id), name: s(body.planSet.name).slice(0, 160), part: Math.max(1, Number(body.planSet.part) || 1), of: Math.max(1, Number(body.planSet.of) || 1), sheets: arr(body.planSet.sheets).slice(0, 2).map(Number) } : null;   /* patch PLANSPLIT: a part of a split plan set (kept together, in order) */
    place(Object.assign({ name: name, size: Number(body.size) || 0, type: PLAN_EXT[ext] || 'application/zip', fileRef: ref, category: s(body.folder || body.category).slice(0, 160) || 'Plans', at: new Date().toISOString(), by: who.email }, sha1 ? { sha: sha1 } : {}, ps ? { planSet: ps } : {}), sortOf(body, name, name, buf));
  } else throw Fail(400, 'That kind of file can not go on a bid job (' + (ext || 'no extension') + '). PDF, pictures, Word, Excel, PowerPoint, text, DWG / DXF or a ZIP.');
  const told = await planItemsAdd(who, jobId, added, toScope);
  try { await OP.clearOff(jobId, added.concat(toScope)); } catch (e) {}   /* patch ONEPLAN: a person put it on again → it is not "taken off" any more */
  const out = function(x){ return { name: x.name, category: x.category, size: x.size, type: x.type, kind: x.kind, trades: x.trades || [] }; };
  return { ok: true, added: added.map(out), scoped: toScope.map(out), skipped: skipped, total: have.length + added.length, notified: told };
}
async function estimatorEmail(job){
  const id = s(job && job.estimatorId);
  if (id) {
    const st = (await pickPeople(await staffList())).all; const hit = st.find(function(x){ return staffId(x.email) === id; }); if (hit) return hit.email;   /* patch PICKROLES */
    const r = await getRow('users', id); if (r && r.email) return low(r.email);
  }
  return defaultEstimatorEmail();   /* patch EST4: the Senior Estimator (the Estimator role / Leads ⚙), never a name */
}
async function defaultEstimatorEmail(noOwner){
  let settings = null;
  for (const table of ['gc_lead_inbox_kv', 'gc_kv']) {
    try { const r = await fetch(sbUrl() + '/rest/v1/' + table + '?select=value&key=eq.gc_lead_inbox_settings', { headers: H() }); if (r.ok) { const v = ((await r.json())[0] || {}).value; if (v) { settings = typeof v === 'string' ? JSON.parse(v) : v; break; } } } catch (e) {}
  }
  const sbf = function(path){ return fetch(sbUrl() + '/rest/v1/' + path, { headers: H() }); };
  const r = await require('./_lib/estimator.js').resolve({ sb: sbf, settings: settings || {} });
  return r.email || (noOwner ? '' : (await ownerEmails())[0] || '');   /* patch PLANREQ: noOwner — the request falls back to office@ instead */
}
async function ownerEmails(){ return (await require('./_lib/owners.js').emails()).map(low).filter(okEmail); }   /* NONAMES: OWNER_EMAILS, else Owner 1 / Owner 2 by role, else office@ */
function loadWebPush(){ try { return require('web-push'); } catch (e) { try { return require('./_lib/staffpush.js').compat(); } catch (x) { return null; } } }   /* AWAY: web-push is not installed — Node's own crypto */
async function pushTo(emails, title, text){
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY, wp = pub && priv ? loadWebPush() : null;
  if (!wp) return 0;
  try { wp.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:office@grayco-cs.com', pub, priv); } catch (e) { return 0; }
  let sent = 0;
  for (const email of emails) {
    let subs = [];
    try { const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent('gc_push_subs__' + email), { headers: H() }); const rows = r.ok ? await r.json() : []; let v = rows && rows[0] ? rows[0].value : []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } subs = arr(v).filter(function(x){ return x && x.endpoint && x.keys; }); } catch (e) {}
    for (const sb of subs) { try { await wp.sendNotification({ endpoint: sb.endpoint, keys: sb.keys }, JSON.stringify({ title: title, body: text, link: '/#subs', tag: 'plans-request' }), { TTL: 86400 }); sent++; } catch (e) {} }
  }
  return sent;
}
/* a shared list in gc_kv (gc_office_tasks, gc_job_messages — JSON text, the CRM's format) changed without losing anybody's save:
   the server's one writer, _lib/kvlist.js (the same as portal.js kvListUpdate) */
const KVL = require('./_lib/kvlist.js').make({ url: function(){ return sbUrl(); }, headers: function(x){ return H(x); } });
async function kvListUpd(key, mutate, opts){ return KVL.update(key, mutate, opts); }
/* the CRM's office to-do list (gc_kv gc_office_tasks, JSON text) — added once per id */
async function officeTodo(id, label, note){
  const has = function(l){ return l.some(function(t){ return t && s(t.id) === id; }); }, now = new Date().toISOString();
  const r = await kvListUpd('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([{ id: id, label: label, note: note, addedBy: 'Bid site', addedAt: now, updatedAt: now, done: false }]), check: has }; });
  return !!r.ok;
}
/* ── patch PLANREQ (owner 11/12: "on bid portal if I don't have plans have where sub can request plans or more info and it emails and
   messages the PM or estimator") ─────────────────────────────────────────────────────────────────────────────────────────────────
   A sub (approved, and the job open to them for bids — the same rule as bidding) taps "📩 Request plans / more info" on the bid site's
   job page or the sub portal's 📋 Jobs to bid sheet: what they need (Plans · Specs · Site walk / access · Other) + a note; their company,
   name, phone and e-mail come from their profile. ONE open request per sub per job (planreqs/<jobId>__<userId>; a new one only after the
   last was answered or plans were posted).
   Who hears: the job's PM AND its estimator, whoever is set (the bid job's pmEmail / pmId / estimatorId, else the CRM project's PM and the
   CRM lead's PM / estimator); neither → the person who posted it → the Senior Estimator (Owner setup "Set the default estimator") →
   office@. Each of them gets
     • an e-mail (staff only — it goes in ⏸ data-entry mode too, the same sendMail as the ❓ question e-mail),
     • a 💬 Job Messages post on the job's thread (the CRM project, else the lead, else the bid job) naming them → 🔔 For you,
     • a To-Do "📩 <Sub> asked for plans — <job>" (gc_office_tasks, assignees = them), done when plans / a plan link are added to the job
       or someone taps ✅ Mark sent / ↩ Reply (CRM 🏗 Bid portal → 📂 Manage → 💬 Q&A, bid-hub op planreq).
   Plans added later (a file or a 🔗 link, from the bid site, the CRM drawer, 📢 Put on bid portal or the Lead Inbox): every sub who asked
   gets "Plans are now posted for <job>" on the bid site / sub portal at once, and by e-mail — that e-mail goes to a sub, so ⏸ data-entry
   mode HOLDS it (sent on a later look once the pause is off). Never a price; never another sub's name. */
const PR_NEEDS = { plans: 'Plans', specs: 'Specs', sitewalk: 'Site walk / access', other: 'Other' };
const PR_NEEDS_ES = { plans: 'Planos', specs: 'Especificaciones', sitewalk: 'Visita al sitio / acceso', other: 'Otro' };
function prNeeds(v){ return Array.from(new Set((Array.isArray(v) ? v : []).map(low).filter(function(k){ return PR_NEEDS[k]; }))); }
function prOpen(q){ return !!q && s(q.status) !== 'closed' && !s(q.closedAt) && !s(q.notifiedAt); }
function prWhat(q, es){ const n = prNeeds(q && q.needs); return (n.length ? n : ['plans']).map(function(k){ return (es ? PR_NEEDS_ES : PR_NEEDS)[k]; }).join(', '); }
function prAsk(q){ const n = prNeeds(q && q.needs); return !n.length || n.indexOf('plans') > -1 ? 'plans' : 'more info'; }
function plansCount(job, items){ const V = SV(); return subPlans(items, job).length +   /* patch BIDFORM: a bid form alone is not "plans posted" */ arr(job && job.plansLinks).filter(function(l){ return /^https?:\/\//i.test(s(l && l.url)) && V.visible(l, 'link'); }).length; }   /* patch NOLINKS: only a link a sub can open is "plans posted" */
function BRV(){ return require('./_lib/bidreview.js'); }   /* patch BIDPDF2 */
function crmUrl(){ const v = s(process.env.CRM_URL).replace(/\/$/, ''); return (/^https:\/\//.test(v) ? v : 'https://crm.grayco-cs.com') + '/'; }
/* what a sub sees of their own request (never who else asked) */
function subReqView(q){ return q ? { jobId: s(q.jobId), at: s(q.at), needs: prNeeds(q.needs).length ? prNeeds(q.needs) : ['plans'], note: s(q.note), status: prOpen(q) ? 'open' : 'closed',
  notifiedAt: s(q.notifiedAt), closedAt: s(q.closedAt), closedHow: s(q.closedHow) || (s(q.notifiedAt) ? 'plans' : ''), reply: s(q.reply), repliedAt: s(q.repliedAt), sentNote: s(q.sentNote) } : null; }
/* the GrayCo people a request goes to: [{ email, name, roles, crmId }] */
async function planReqContacts(job){
  const out = [], seen = {};
  const add = function(email, name, role){ email = low(email); if (!okEmail(email)) return; if (seen[email]) { if (seen[email].roles.indexOf(role) < 0) seen[email].roles.push(role); return; } seen[email] = { email: email, name: s(name), roles: [role], crmId: '' }; out.push(seen[email]); };
  let crm = {}; try { crm = await kvRead(['users', 'projects', 'leads']); } catch (e) { crm = {}; }
  let staff = []; try { staff = (await pickPeople(await staffList())).all; } catch (e) { staff = []; }   /* patch PICKROLES: + pick-only people */
  const users = arr(crm.users).filter(function(u){ return u && u.active !== false; });
  const byName = function(n){ n = low(n); return n ? users.find(function(u){ return low(u.name) === n; }) || null : null; };
  const byStaffId = function(id){ id = s(id); return id ? staff.find(function(x){ return staffId(x.email) === id; }) || null : null; };
  const proj = s(job.crmProjectId) ? arr(crm.projects).find(function(p){ return p && s(p.id) === s(job.crmProjectId); }) : null;
  const lead = s(job.crmLeadId) ? arr(crm.leads).find(function(l){ return l && s(l.id) === s(job.crmLeadId); }) : null;
  /* the PM */
  let pmE = low(job.pmEmail), pmN = s(job.pmName);
  if (!okEmail(pmE)) { const st = byStaffId(job.pmId); if (st) { pmE = st.email; pmN = pmN || st.name; } }
  if (!okEmail(pmE)) { const u = byName(s(proj && proj.pm) || s(lead && lead.pm)); if (u) { pmE = low(u.email); pmN = s(u.name); } else if (okEmail(low(proj && proj.pmEmail))) pmE = low(proj.pmEmail); }
  add(pmE, pmN, 'PM');
  /* the estimator */
  let esE = '', esN = '';
  const est = byStaffId(job.estimatorId);
  if (est) { esE = est.email; esN = est.name; }
  else if (s(job.estimatorId)) { try { const r = await getRow('users', s(job.estimatorId)); if (r && r.data && r.data.role === 'admin') { esE = low(r.email || r.data.email); esN = s(r.data.name); } } catch (e) {} }
  if (!okEmail(esE)) { const u = byName(s(lead && lead.estimator) || s(proj && proj.estimator)); if (u) { esE = low(u.email); esN = s(u.name); } else if (okEmail(low(lead && lead.estimatorEmail))) esE = low(lead.estimatorEmail); }
  add(esE, esN, 'Estimator');
  /* patch BIDPATH MSGWHO (owner 12/16): an ACTIVE job (a CRM project) — its APM hears too (PM, APM and estimator) */
  if (proj) { let apE = low(proj.apmEmail || proj.apm_email), apN = s(proj.apm || proj.assistantPm);
    if (!okEmail(apE)) { const u = byName(apN); if (u) { apE = low(u.email); apN = s(u.name); } }
    add(apE, apN, 'APM'); }
  /* nobody set: the poster → the office. patch MYSCOPE (owner 12/8): no longer the Senior Estimator seat — a bid job nobody is
     assigned to is for the owners / office to assign; the Senior Estimator hears only about bids assigned to him */
  if (!out.length && !/^(auto|lead-inbox)$/.test(s(job.postedBy))) add(job.postedBy, job.postedByName, 'Posted it');
  if (!out.length) add(process.env.SUBPORTAL_NOTIFY || OFFICE, 'Office', 'Office');
  out.forEach(function(c){
    const u = users.find(function(x){ return low(x.email) === c.email; }) || byName(c.name);
    if (!c.name) c.name = s(u && u.name) || s((staff.find(function(x){ return x.email === c.email; }) || {}).name) || (KNOWN_STAFF[c.email] || {}).name || c.email.split('@')[0];
    c.name = c.name.replace(/\s+/g, ' ').trim(); c.crmId = s(u && u.id);
  });
  return out;
}
async function planAskContacts(job){
  /* patch SUBPLANS (owner 12/10): a plans request goes to the job's ESTIMATOR only (else the bid's / CRM lead's estimator) — never the PM,
     never the poster, never a person whose role is Owner / Admin / Executive; nobody → the office (its To-Do + 🔔 post; no e-mail) */
  const c = await subPlanContact(job, {});
  const em = c.role === 'office' ? low(process.env.SUBPORTAL_NOTIFY) || OFFICE : low(c.email);
  if (!okEmail(em)) return [];
  let users = []; try { users = arr((await kvRead(['users'])).users).filter(function(u){ return u && u.active !== false; }); } catch (e) { users = []; }
  const u = users.find(function(x){ return low(x.email) === em; }) || null;
  return [{ email: em, name: (s(c.role === 'office' ? 'Office' : c.name) || s(u && u.name) || em.split('@')[0]).replace(/\s+/g, ' ').trim(), roles: [c.role === 'office' ? 'Office' : 'Estimator'], crmId: s(u && u.id) }];
}
/* BIDASK (owner 12/28): what a sub asks on a bid goes to its ESTIMATOR (else every Estimator, else the admins) — _lib/bidask.js */
let _BA = null;
function BA(){ return _BA || (_BA = require('./_lib/bidask.js').make({ subPlanContact: function(j){ return subPlanContact(j, {}); }, listRows: function(f){ return listRows(f); }, eq: eq, kvRead: function(k){ return kvRead(k); }, kvListUpd: function(k, f){ return kvListUpd(k, f); }, prOpen: prOpen,
  crmUsers: function(){ return crmUsers(); }, officeEmail: function(){ return low(process.env.SUBPORTAL_NOTIFY) || OFFICE; },
  people: async function(){ const r = await require('./_lib/estimator.js').resolve({ sb: function(path){ return fetch(sbUrl() + '/rest/v1/' + path, { headers: H() }); }, settings: {} }); return { ests: r.candidates, admins: r.admins }; } })); }
/* the CRM side of a new request: a 💬 Job Messages post naming them (→ 🔔 For you) and their To-Do */
async function planReqCrm(job, rec, contacts){
  const pid = s(job.crmProjectId) || s(job.crmLeadId) || ('bidjob:' + s(job.id));
  const contact = [rec.name, rec.phone, rec.email].filter(Boolean).join(' · ');
  const text = '📩 ' + contacts.map(function(c){ return '@' + c.name; }).join(' ') + ' — ' + rec.company + (contact ? ' (' + contact + ')' : '') + ' asked for ' + prWhat(rec).toLowerCase() +
    ' on the bid portal job "' + s(job.title) + '"' + (rec.note ? ': “' + rec.note + '”' : '.') + ' Answer in 🏗 Bid portal → 📂 Manage → 💬 Q&A (↩ Reply / ✅ Mark sent), or add the plans there — everyone who asked is told.';
  const mid = 'M_PR_' + crypto.createHash('sha256').update(rec.id + '|' + rec.at).digest('hex').slice(0, 14);
  const notify = contacts.map(function(c){ return { id: c.crmId, e: c.email, n: c.name, why: 'mention' }; });
  const msg = { id: mid, pid: pid, authorId: 'bidsite:' + rec.userId, authorName: rec.company + ' (bid site)', text: text, tags: contacts.map(function(c){ return c.crmId || c.email; }),
    mentions: notify.map(function(x){ return { id: x.id, e: x.e, n: x.n }; }), notify: notify, at: rec.at, source: 'bidsite', bidJobId: s(job.id), planReqId: rec.id,
    sf: { kind: 'planreq', id: rec.id, userId: rec.userId, company: rec.company, jobTitle: s(job.title) } };   /* patch SUBFLOW: ↩ Reply in the thread */
  const hasM = function(l){ return l.some(function(m){ return m && s(m.id) === mid; }); };
  let r1 = { ok: false }; try { r1 = await kvListUpd('gc_job_messages', function(l){ return hasM(l) ? null : { list: l.concat([msg]), check: hasM }; }); } catch (e) {}
  const tid = 'planreq_' + rec.id;
  const task = require('./_lib/bidask.js').task({ kind: 'planreq', id: rec.id, job: job, company: rec.company, userId: rec.userId, data: rec, contacts: contacts, at: rec.at, pid: pid, msgId: mid });   /* BIDASK */
  const hasT = function(l){ return l.some(function(t){ return t && s(t.id) === tid && !t.done; }); };   /* BIDASK: asked again after it was answered → the row opens again */
  let r2 = { ok: false }; try { r2 = await kvListUpd('gc_office_tasks', function(l){ return hasT(l) ? null : { list: l.filter(function(t){ return !t || s(t.id) !== tid; }).concat([task]), check: hasT }; }); } catch (e) {}
  return { msgId: r1.ok ? mid : '', todoId: r2.ok ? tid : '', pid: pid };
}
/* close requests (plans posted / answered / sent): the record, and each one's To-Do is done */
async function planReqClose(rows, how, by, extra){
  if (!rows.length) return [];
  const at = new Date().toISOString();
  const out = rows.map(function(r){ return { collection: 'planreqs', id: r.id, job_id: r.job_id, user_id: r.user_id, email: r.email,
    data: Object.assign({}, r.data, { status: 'closed', closedAt: at, closedHow: how, closedBy: s(by) }, extra || {}) }; });
  await upsertRows(out, s(by) || 'plans');
  const ids = {}; rows.forEach(function(r){ ids['planreq_' + r.id] = 1; if (how === 'plans') ids['planreq_' + r.job_id] = 1; });   /* + the older one-per-job to-do */
  const why = how === 'plans' ? 'plans posted' : how === 'answered' ? 'answered' : 'marked sent';
  try { await kvListUpd('gc_office_tasks', function(l){ let ch = false; l.forEach(function(t){ if (t && ids[s(t.id)] && !t.done) { t.done = true; t.doneAt = at; t.doneBy = s(by) || 'Bid site'; t.doneWhy = why; t.updatedAt = at; ch = true; } });
    return ch ? { list: l, check: function(l2){ return l2.every(function(t){ return !t || !ids[s(t.id)] || t.done; }); } } : null; }); } catch (e) {}
  return out;
}
/* a notice on the bid site (the job's "Updates from GrayCo" + Messages) for the sub who asked — never an e-mail from here */
function prNotice(q, job, body){
  return rowFor('messages', { id: 'prn_' + crypto.randomBytes(5).toString('hex'), jobId: s(q.jobId), recipientSubId: s(q.userId), senderId: 'st_grayco', senderName: 'GrayCo',
    senderCompany: 'GrayCo Construction Services', senderRole: 'admin', body: body, at: new Date().toISOString(), readBy: [], kind: 'update', postId: 'planreq_' + q.id });
}
async function mailPaused(){ try { return await require('./_lib/pause').isPaused({ fresh: true }); } catch (e) { return true; } }
async function requestPlans(who, body, ctx){
  if (who.isAdmin) throw Fail(403, 'This button is for subcontractors — GrayCo answers requests in the CRM (🏗 Bid portal → 📂 Manage → 💬 Q&A).');
  needSub(who, true);
  const jobId = s(body.jobId); if (!okId(jobId)) throw Fail(400, 'Pick a job.');
  const sc = ctx.scope || (ctx.scope = await subScope(who));
  if (!sc.jobs[jobId]) throw Fail(404, 'That job is not open to you.');
  if (!sc.biddable[jobId]) throw Fail(403, 'Bids are closed on this job.');
  const job = sc.jobs[jobId].data, p = who.profile, id = jobId + '__' + p.id;
  const old = await getRow('planreqs', id);
  if (old && prOpen(old.data)) return { ok: true, already: true, request: subReqView(old.data) };   /* one open request per sub per job */
  const needs = prNeeds(body.needs); if (!needs.length) needs.push('plans');   /* the older button sent only a note: plans */
  const note = s(body.note).slice(0, 1000);
  if (needs.length === 1 && needs[0] === 'other' && !note) throw Fail(400, 'Write what you need.');
  const at = new Date().toISOString();
  const rec = { id: id, jobId: jobId, userId: p.id, email: low(p.email || who.email), name: s(p.name), company: s(p.company) || s(p.name), phone: s(p.phone),
    trade: s(body.trade).slice(0, 80) || arr([]).concat(Array.isArray(p.trades) ? p.trades : []).join(', ').slice(0, 80), needs: needs, note: note, lang: p.lang === 'es' ? 'es' : 'en',
    at: at, notifiedAt: '', status: 'open', plansAtAsk: plansCount(job, await plansOf(jobId)), via: body.via === 'portal' ? 'portal' : 'bidsite',
    history: old ? arr(old.data.history).concat([pick(old.data, ['at', 'needs', 'note', 'closedAt', 'closedHow', 'reply'])]).slice(-5) : [] };
  const contacts = await BA().contacts(job);   /* patch SUBPLANS: the estimator only (was the PM + estimator); BIDASK: nobody assigned → every Estimator, else the admins */
  rec.to = contacts.map(function(c){ return { email: c.email, name: c.name, roles: c.roles }; });
  await upsertRows([{ collection: 'planreqs', id: id, job_id: jobId, user_id: p.id, email: rec.email, data: rec }], who.email);
  const title = '📩 ' + rec.company + ' asked for ' + prAsk(rec) + ' — ' + s(job.title);
  const lines = ['<b>' + esc(rec.company) + '</b> asked for <b>' + esc(prWhat(rec)) + '</b> on the bid job <b>' + esc(job.title) + '</b>' + (s(job.address) ? ' (' + esc(job.address) + ')' : '') + '.',
    rec.note ? '“' + esc(rec.note).replace(/\n/g, '<br>') + '”' : '',
    'Contact: ' + esc([rec.name, rec.phone, rec.email].filter(Boolean).join(' · ')) + (rec.trade ? ' · ' + esc(rec.trade) : ''),
    'Sent to ' + esc(contacts.map(function(c){ return c.name + ' (' + c.roles.join(', ') + ')'; }).join(', ')) + '.',
    'Answer it in the CRM: 🏗 Bid portal → 📂 Manage → 💬 Q&A (↩ Reply or ✅ Mark sent) — or add the plans / a plan link there; everyone who asked is told when they are posted.'];
  try { const to = notOffice(contacts.filter(function(c){ return c.roles.indexOf('Estimator') > -1; }).map(function(c){ return c.email; }));   /* patch OFFICEMAIL: the office has the To-Do + 🔔 post */
    rec.mailed = to.length ? !!(await sendMail(to, title, mailHtml(title.replace(/^📩 /, ''), lines.filter(Boolean), { href: MO().crmJob(jobId, 'qa'), label: 'Open the request' }))) : false; } catch (e) { rec.mailed = false; }
  const crm = await planReqCrm(job, rec, contacts).catch(function(){ return {}; });
  /* patch SUBFLOW: the push + staff text go through the job-message rules (🌙 staff quiet hours, 🏖 Away) — was a raw push at any hour */
  if (!contacts.some(function(c){ return c.roles.indexOf('Office') > -1; })) try { rec.ping = !!(await sfPing(s(crm.pid) || sfPid(job), s(crm.msgId) || ('planreq_' + rec.id), contacts, rec.company + ' (' + (rec.via === 'portal' ? 'sub portal' : 'bid site') + ') on ' + s(job.title), '📩 ' + rec.company + ' asked for ' + prWhat(rec).toLowerCase() + (rec.note ? ': ' + rec.note : ''))).ok; } catch (e) {}
  Object.assign(rec, { msgId: s(crm.msgId), todoId: s(crm.todoId), threadPid: s(crm.pid) });
  await upsertRows([{ collection: 'planreqs', id: id, job_id: jobId, user_id: p.id, email: rec.email, data: rec }], who.email);
  return { ok: true, request: subReqView(rec), to: (pmShown(job) ? contacts : contacts.filter(function(c){ return !(c.roles.length === 1 && c.roles[0] === 'PM'); })).map(function(c){ return { name: c.name, roles: pmShown(job) ? c.roles : c.roles.filter(function(r){ return r !== 'PM'; }) }; }) };   /* patch BIDCONTACT */
}
/* ── patch SUBPLANS: 📄 Request plans on an AWARDED job in the sub portal (portal.grayco-cs.com → the job → Plans & documents, when GrayCo
   shared none). o = { subId, company, name, phone, email, pid, job, crmLeadId, estimator, lang }. ONE open request per sub per job
   (planreqs/crm_<pid>__<subId>; open until the job has plans for them, or its To-Do is done). Who hears: the estimator only (the job's, else
   the bid's / lead's; never an Owner / Admin / Executive by role) — else the office. What they get: a 💬 Job Messages post naming them
   (→ 🔔 For you), a To-Do, and a phone push (staffpush: 🌙 staff quiet hours by tier — employees 6 PM, Owners 9 PM, to 7 AM).
   No text and no e-mail to anyone; nothing to a customer. */
function jobReqId(pid, subId){ return 'crm_' + s(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '__' + s(subId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }
async function jobPlanReqState(subId, pid, hasDocs){
  const id = jobReqId(pid, subId); let r = null; try { r = await getRow('planreqs', id); } catch (e) { r = null; }
  if (!r || !r.data) return null;
  let q = r.data;
  if (prOpen(q)) {
    let done = false; try { const l = arr((await kvRead(['gc_office_tasks'])).gc_office_tasks); const t = l.find(function(x){ return x && s(x.id) === 'planreq_' + id; }); done = !!(t && t.done); } catch (e) {}
    if (hasDocs || done) { try { const out = await planReqClose([r], hasDocs ? 'plans' : 'sent', 'sub portal', hasDocs ? { notifiedAt: new Date().toISOString() } : {}); q = (out[0] && out[0].data) || q; } catch (e) {} }   /* read-time: plans shared → closed (its To-Do done) */
  }
  return subReqView(q);
}
async function requestJobPlans(o){
  o = o || {};
  const pid = s(o.pid), subId = s(o.subId); if (!pid || !subId) throw Fail(400, 'Pick a job.');
  const id = jobReqId(pid, subId), old = await getRow('planreqs', id);
  if (old && prOpen(old.data)) { const st = await jobPlanReqState(subId, pid, false); if (st && st.status === 'open') return { ok: true, already: true, request: st }; }   /* one open request per sub per job */
  const job = { id: 'crm:' + pid, crmProjectId: pid, crmLeadId: s(o.crmLeadId), title: s(o.job), contacts: {} };
  const contacts = await planAskContacts(job);
  const at = new Date().toISOString();
  const rec = { id: id, jobId: 'crm:' + pid, pid: pid, userId: 'sub:' + subId, email: low(o.email), name: s(o.name), company: s(o.company) || s(o.name) || 'A sub', phone: s(o.phone),
    needs: ['plans'], note: '', lang: o.lang === 'es' ? 'es' : 'en', at: at, notifiedAt: '', status: 'open', via: 'portal-job', to: contacts.map(function(c){ return { email: c.email, name: c.name, roles: c.roles }; }),
    history: old ? arr(old.data.history).concat([pick(old.data, ['at', 'needs', 'closedAt', 'closedHow'])]).slice(-5) : [] };
  await upsertRows([{ collection: 'planreqs', id: id, job_id: rec.jobId, user_id: rec.userId, email: rec.email, data: rec }], 'sub portal');
  const contact = [rec.name, rec.phone, rec.email].filter(Boolean).join(' · ');
  const mid = 'M_SP_' + crypto.createHash('sha256').update(id + '|' + at).digest('hex').slice(0, 14);
  const notify = contacts.map(function(c){ return { id: c.crmId, e: c.email, n: c.name, why: 'mention' }; });
  const msg = { id: mid, pid: pid, authorId: 'sub:' + subId, authorName: '🧰 ' + rec.company + ' (sub portal)', at: at, source: 'subportal', planReqId: id,
    text: '📄 ' + contacts.map(function(c){ return '@' + c.name; }).join(' ') + ' — ' + rec.company + (contact ? ' (' + contact + ')' : '') + ' asked for the plans on "' + s(o.job) + '". Share them with the subs on this job (📎 Files → share with subs) — the request clears itself.',
    tags: contacts.map(function(c){ return c.crmId || c.email; }), mentions: notify.map(function(x){ return { id: x.id, e: x.e, n: x.n }; }), notify: notify };
  const hasM = function(l){ return l.some(function(m){ return m && s(m.id) === mid; }); };
  let r1 = { ok: false }; try { r1 = await kvListUpd('gc_job_messages', function(l){ return hasM(l) ? null : { list: l.concat([msg]), check: hasM }; }); } catch (e) {}
  const tid = 'planreq_' + id;
  const task = { id: tid, kind: 'planreq', label: '📄 ' + rec.company + ' asked for plans — ' + s(o.job).slice(0, 90), note: 'From the sub portal' + (contact ? ' · ' + contact : '') + ' · Share the plans with the subs on this job (it clears itself), or tick this done.',
    pid: pid, planReqId: id, assignees: contacts.map(function(c){ return c.email; }), assignee: contacts.map(function(c){ return c.name; }).join(', '), personal: contacts.length === 1, shared: contacts.length > 1,
    prio: 'high', due: at.slice(0, 10), addedBy: 'Sub portal', addedAt: at, updatedAt: at, done: false };
  const hasT = function(l){ return l.some(function(t){ return t && s(t.id) === tid; }); };
  let r2 = { ok: false }; try { r2 = await kvListUpd('gc_office_tasks', function(l){ return hasT(l) ? null : { list: l.concat([task]), check: hasT }; }); } catch (e) {}
  let pushed = false;
  const pushTo = contacts.filter(function(c){ return c.roles.indexOf('Office') < 0; }).map(function(c){ return c.email; });
  if (pushTo.length) { try { const pr = await require('./_lib/staffpush.js').send(pushTo, { title: '📄 ' + rec.company + ' asked for plans', body: s(o.job).slice(0, 120), url: crmUrl() + '?jobmsg=' + encodeURIComponent(pid), tag: tid }); pushed = !!(pr && (pr.sent || (pr.held && pr.held.length))); } catch (e) {} }   /* staff push only — staffpush holds it inside the 🌙 quiet hours */
  Object.assign(rec, { msgId: r1.ok ? mid : '', todoId: r2.ok ? tid : '', pushed: pushed });
  await upsertRows([{ collection: 'planreqs', id: id, job_id: rec.jobId, user_id: rec.userId, email: rec.email, data: rec }], 'sub portal');
  return { ok: true, request: subReqView(rec), to: contacts.map(function(c){ return { role: c.roles[0] === 'Office' ? 'office' : 'estimator' }; }) };
}
/* GrayCo answers a request (CRM 📂 Manage → 💬 Q&A; bid-hub op planreq checks who may): ↩ reply / ✅ mark sent */
async function planReqAct(who, body){
  const r = await getRow('planreqs', s(body.id)); if (!r) throw Fail(404, 'No such request.');
  const q = r.data, act = s(body.act), text = s(body.text).slice(0, 4000), by = low(who.email), byName = s(who.name) || by;
  const jr = await getRow('jobs', s(q.jobId)), job = jr ? jr.data : { id: q.jobId, title: '' }, es = q.lang === 'es';
  if (act === 'reply') {
    if (!text) throw Fail(400, 'Write the reply.');
    const row = (await planReqClose([r], 'answered', by, { reply: text, repliedAt: new Date().toISOString(), repliedBy: by, repliedByName: byName }))[0];
    await upsertRows([prNotice(q, job, (es ? 'GrayCo contestó su pedido (' : 'GrayCo answered your request (') + prWhat(q, es) + '): ' + text)], by);
    let mail = 'off';
    if (await mailPaused()) mail = 'held';   /* it goes to a sub: ⏸ data-entry mode holds it (they see it on the bid site) */
    else { try { mail = (await SNm('qa_answer', q.email, { portalDone: true, jobId: s(job.id) }, (es ? 'Respuesta de GrayCo — ' : 'GrayCo answered your request — ') + s(job.title), mailHtml(es ? 'Respuesta a su pedido' : 'Answer to your request',
      [(es ? 'Hola ' : 'Hi ') + esc(q.name) + ',', (es ? 'Usted pidió <b>' : 'You asked for <b>') + esc(prWhat(q, es)) + '</b> ' + (es ? 'en ' : 'on ') + '<b>' + esc(job.title) + '</b>.', esc(text).replace(/\n/g, '<br>')],
      { href: PORTAL_ORIGIN + '/', label: es ? 'Abrir el sitio de licitaciones' : 'Open the bid site' }))) ? 'sent' : 'off'; } catch (e) { mail = 'off'; } }
    row.data.replyMail = mail; await upsertRows([row], by);
    return { ok: true, request: row.data, mail: mail };
  }
  if (act === 'sent') {
    const row = (await planReqClose([r], 'sent', by, { sentNote: text, sentAt: new Date().toISOString(), sentBy: by, sentByName: byName }))[0];
    await upsertRows([prNotice(q, job, (es ? 'GrayCo le envió lo que pidió (' : 'GrayCo sent what you asked for (') + prWhat(q, es) + ')' + (text ? ': ' + text : '.'))], by);
    return { ok: true, request: row.data };
  }
  throw Fail(400, 'Reply or Mark sent?');
}
async function planReqsFor(jobId){ return (await listRows([eq('collection', 'planreqs'), eq('job_id', s(jobId))])).map(function(r){ return r.data || {}; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }); }
/* plans (a file or a link) are on the job: every sub who asked since hears — on the bid site at once, by e-mail when not paused */
async function notifyPlanRequests(jobId){
  const all = await listRows([eq('collection', 'planreqs'), eq('job_id', jobId)]);
  if (!all.length) return 0;
  const jr = await getRow('jobs', jobId), jd = jr ? jr.data : {};
  const count = plansCount(jd, await plansOf(jobId));
  if (!count) return 0;
  const title = s(jd.title) || 'a GrayCo job';
  const fresh = all.filter(function(r){ return prOpen(r.data) && count > (Number(r.data.plansAtAsk) || 0); });
  if (fresh.length) {
    const closed = await planReqClose(fresh, 'plans', 'plans posted', { plansPostedAt: new Date().toISOString() });
    await upsertRows(fresh.map(function(r){ const es = r.data.lang === 'es'; return prNotice(r.data, jd, es ? 'Los planos ya están publicados para ' + title + '. Abra el trabajo para verlos.' : 'Plans are now posted for ' + title + '. Open the job to see them.'); }), 'plans posted');
    closed.forEach(function(c){ const i = all.findIndex(function(r){ return r.id === c.id; }); if (i > -1) all[i] = Object.assign({}, all[i], { data: c.data }); });
  }
  const due = all.filter(function(r){ return s(r.data.closedHow) === 'plans' && !s(r.data.notifiedAt); });
  if (!due.length) return 0;
  if (await mailPaused()) {   /* ⏸ data-entry mode: the e-mail to a sub waits; a later look sends it */
    const mark = due.filter(function(r){ return !r.data.mailHeld; }).map(function(r){ return { collection: 'planreqs', id: r.id, job_id: r.job_id, user_id: r.user_id, email: r.email, data: Object.assign({}, r.data, { mailHeld: true }) }; });
    if (mark.length) await upsertRows(mark, 'plans posted');
    return 0;
  }
  let n = 0;
  for (const r of due) {
    const q = r.data, es = q.lang === 'es', link = PORTAL_ORIGIN + '/';
    const ok = await SNh('plans_posted', q.email, { jobId: s(jobId), userId: s(r.user_id), lang: q.lang, ref: 'plans|' + s(r.id) }, (es ? 'Los planos están publicados — ' : 'Plans are now posted for ') + title,
      mailHtml(es ? 'Los planos están publicados' : 'Plans are now posted',
        es ? ['Hola ' + esc(q.name || '') + ',', 'Los planos de <b>' + esc(title) + '</b> ya están en el sitio de licitaciones de GrayCo.', 'Entre en ' + esc(link.replace(/^https:\/\//, '').replace(/\/$/, '')) + ' (o en su Portal GrayCo → 📋 Trabajos para licitar) para verlos y enviar su oferta.']
           : ['Hi ' + esc(q.name || '') + ',', 'The plans for <b>' + esc(title) + '</b> are now posted on the GrayCo bid site.', 'Sign in at ' + esc(link.replace(/^https:\/\//, '').replace(/\/$/, '')) + ' (or your GrayCo Portal → 📋 Jobs to bid) to see them and send your bid.'],
        { href: link, label: es ? 'Ver los planos' : 'See the plans' })).catch(function(){ return false; });
    if (ok) { await upsertRows([{ collection: 'planreqs', id: r.id, job_id: jobId, user_id: r.user_id, email: r.email, data: Object.assign({}, q, { notifiedAt: new Date().toISOString(), mailHeld: false }) }], 'plans-ready'); n++; }
  }
  return n;
}
/* plans that arrived some other way (the Lead Inbox, the bid site's own Save): a quick look on every load */
let SWEEP_AT = 0;   /* patch LOAD504 (owner 12/16: portal 504s): the safety-net sweep runs at most every 5 min per server, within ~1 s —
   a sub's load no longer waits on every open plan request (plans saved / posted still notify straight away) */
async function sweepPlanRequests(){
  if (Date.now() - SWEEP_AT < 300e3) return;
  SWEEP_AT = Date.now(); const t0 = Date.now();
  try {
    const open = (await listRows([eq('collection', 'planreqs')])).filter(function(r){ return prOpen(r.data) || (s(r.data.closedHow) === 'plans' && !s(r.data.notifiedAt)); });   /* patch PLANREQ */
    const jobs = Array.from(new Set(open.map(function(r){ return r.job_id; }).filter(function(j){ return !/^crm:/.test(s(j)); })));   /* patch SUBPLANS: an awarded job's request closes on the sub's own view */
    for (const j of jobs.slice(0, 20)) { if (Date.now() - t0 > 800) break; await notifyPlanRequests(j); }
  } catch (e) { console.warn('[subportal] plans sweep', e.message); }
}

/* ── patch SUBFLOW (owner 11/23: "Make sure my sub portal is correctly taking bids … bid portal should take bids, make sure they can download
   plans, request plans; when a sub requests anything or messages on bid or sub portal directed towards PM or estimator they should get
   notification and be able to answer on their app or CRM") ───────────────────────────────────────────────────────────────────────────
   ONE way every sub → GrayCo item from the bid site or the sub portal's 📋 Jobs to bid reaches the job's PM AND estimator (planReqContacts:
   the bid job's PM / estimator, else the CRM job's / lead's; nobody → the poster → the Senior Estimator → the office):
     · a 💬 Job Messages post on the job's thread (the CRM job, else the lead, else "bidjob:<id>") naming them → 🔔 For you on the desk and in
       GrayCo Field. It carries what it answers (m.sf = { kind, id, … }) so the thread shows "↩ Reply to <sub>" (bid-hub op subreply): the
       answer goes back to the sub on the bid site AND the sub portal;
     · a phone push + staff text alert through _lib/jobmsgnotify.js — the job-message rules: 🌙 staff quiet hours (_lib/staffquiet.js; held for
       the morning, 🚨 = emergency), 🏖 Away cover, one per person per thread per 5 minutes (was: a raw push that ignored the quiet hours);
     · a question gets a To-Do too ("❓ <Sub> asked a question — <job>", done when it is answered), as a 📩 plan request always had.
   Kinds: question · message · bid · matreq · mquote (planreq keeps its own post + To-Do above and pings through sfPing).
   Never a price in the post or the text; never another sub's name. */
function sfPid(job){ return s(job && job.crmProjectId) || s(job && job.crmLeadId) || ('bidjob:' + s(job && job.id)); }
function JMN(){ return require('./_lib/jobmsgnotify.js'); }
async function sfPing(pid, msgId, contacts, head, text){
  try { return await JMN().run({ email: 'bidsite@portal.invalid', name: head }, { pid: pid, msgId: msgId, text: s(text).slice(0, 1900), tags: contacts.map(function(c){ return c.email; }), head: s(head).slice(0, 140) }); }
  catch (e) { console.warn('[subportal] SUBFLOW ping', e.message); return { ok: false }; }
}
const SF_ICON = { question: '❓', message: '💬', bid: '📨', matreq: '🧱', mquote: '🧱', planreq: '📩', doc: '📎' };   /* patch BIDPDF: + doc */
async function sfTell(job, o){
  /* o = { kind, id, userId, company, name, via ('bid site' | 'sub portal'), what ("asked a question"), body (their words), todo, contacts } */
  if (!job) return {};
  const contacts = o.contacts || await planReqContacts(job).catch(function(){ return []; });
  if (!contacts.length) return {};
  const pid = sfPid(job), at = new Date().toISOString(), via = o.via || 'bid site';
  const mid = 'M_SF_' + crypto.createHash('sha256').update(o.kind + '|' + s(o.id) + '|' + s(o.stamp || at)).digest('hex').slice(0, 14);
  const words = s(o.body).replace(/\s+/g, ' ').slice(0, 600);
  const text = (SF_ICON[o.kind] || '🔔') + ' ' + contacts.map(function(c){ return '@' + c.name; }).join(' ') + ' — ' + s(o.company) + (s(o.name) && s(o.name) !== s(o.company) ? ' (' + s(o.name) + ')' : '') + ' ' + o.what +
    ' on the bid job "' + s(job.title) + '"' + (words ? ': “' + words + '”' : '.') + (o.hint ? ' ' + o.hint : '');
  const notify = contacts.map(function(c){ return { id: c.crmId, e: c.email, n: c.name, why: 'mention' }; });
  const msg = { id: mid, pid: pid, authorId: 'bidsite:' + s(o.userId), authorName: s(o.company) + ' (' + via + ')', text: text, tags: contacts.map(function(c){ return c.crmId || c.email; }),
    mentions: notify.map(function(x){ return { id: x.id, e: x.e, n: x.n }; }), notify: notify, at: at, source: 'bidsite', bidJobId: s(job.id),
    sf: { kind: o.kind, id: s(o.id), userId: s(o.userId), company: s(o.company), jobTitle: s(job.title), ask: o.ask ? 1 : undefined } };
  const hasM = function(l){ return l.some(function(m){ return m && s(m.id) === mid; }); };
  let posted = false; try { posted = !!(await kvListUpd('gc_job_messages', function(l){ return hasM(l) ? null : { list: l.concat([msg]), check: hasM }; })).ok; } catch (e) {}
  let todoId = '';
  if (o.todo && o.ask) todoId = await BA().add({ kind: o.kind, id: o.id, job: job, company: o.company, userId: o.userId, data: o.ask, contacts: contacts, at: at, pid: pid, msgId: mid });   /* BIDASK: "Question from <sub> - <bid>" */
  else if (o.todo) {
    const tid = 'sf_' + o.kind + '_' + s(o.id);
    const task = { id: tid, kind: 'subflow', sfKind: o.kind, sfId: s(o.id), label: (SF_ICON[o.kind] || '🔔') + ' ' + s(o.company) + ' ' + o.what + ' — ' + s(job.title).slice(0, 90),
      note: (words ? '“' + words.slice(0, 300) + '” · ' : '') + 'Answer: tap ↩ Reply in the job\'s 💬 Messages (desk or GrayCo Field), or 🏗 Bid portal → 📂 Manage → 💬 Q&A. It clears itself when answered.',
      pid: s(job.crmProjectId), msgPid: pid, bidJobId: s(job.id), assignees: contacts.map(function(c){ return c.email; }), assignee: contacts.map(function(c){ return c.name; }).join(', '),
      personal: contacts.length === 1, shared: contacts.length > 1, prio: 'high', due: at.slice(0, 10), addedBy: 'Bid site', addedAt: at, updatedAt: at, done: false };
    const hasT = function(l){ return l.some(function(t){ return t && s(t.id) === tid; }); };
    try { if ((await kvListUpd('gc_office_tasks', function(l){ return hasT(l) ? null : { list: l.concat([task]), check: hasT }; })).ok) todoId = tid; } catch (e) {}
  }
  const ping = await sfPing(pid, mid, contacts, s(o.company) + ' (' + via + ') on ' + s(job.title), text);
  return { msgId: posted ? mid : '', pid: pid, todoId: todoId, to: contacts.map(function(c){ return c.email; }), ping: ping };
}
/* a question / request answered → its To-Do is done */
async function sfDone(kind, id, by){
  const tid = 'sf_' + kind + '_' + s(id), at = new Date().toISOString();
  try { await kvListUpd('gc_office_tasks', function(l){ let ch = false; l.forEach(function(t){ if (t && s(t.id) === tid && !t.done) { t.done = true; t.doneAt = at; t.doneBy = s(by) || 'Bid site'; t.doneWhy = 'answered'; t.updatedAt = at; ch = true; } });
    return ch ? { list: l, check: function(l2){ return l2.every(function(t){ return !t || s(t.id) !== tid || t.done; }); } } : null; }); } catch (e) {}
}
/* the e-mail list for a sub → GrayCo item: the old list (office, poster, PM) + the job's PM and estimator */
async function sfEmails(job, contacts){ const base = await staffEmailsFor(job); return notOffice(await stillHere(base.concat((contacts || []).map(function(c){ return c.email; })))); }   /* patch OFFICEMAIL: never the office mailbox (nobody else → the 🔔 post / To-Do / push only) */
/* patch SUBFLOW: a job is past its sub due date (the bid due date + time, Central; no time = the end of that day) → no new bids or changes */
function chiOff(d){ try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'shortOffset' }).formatToParts(new Date(d + 'T18:00:00Z')).find(function(x){ return x.type === 'timeZoneName'; }); const m = /GMT([+-])(\d{1,2})/.exec(p ? p.value : ''); return m ? m[1] + ('0' + m[2]).slice(-2) + ':00' : '-06:00'; } catch (e) { return '-06:00'; } }
function dueAt(j){   /* patch LATEBID: the due moment (ms), 0 = no due date */
  const d = s(j && j.bidDueDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  const tm = /^\d{2}:\d{2}$/.test(s(j.bidDueTime)) ? s(j.bidDueTime) + ':00' : '23:59:59';
  return Date.parse(d + 'T' + tm + chiOff(d)) || 0;
}
function dueOver(j, nowMs){ const t = dueAt(j); return !!t && (nowMs || Date.now()) > t; }
/* patch SUBFLOW: "⬇ All plans (ZIP)" — every plan file the sub may open on the job, in one ZIP (a phone opened only the first of several
   files). Built once per set of files (kept in the bucket under zips/), a signed 8-hour link back. Stored (no compression: plans are PDFs). */
const ZIP_MAX = 150 * 1024 * 1024;
const ZIP_FN_MAX = 20 * 1024 * 1024, ZIP_BROWSER_MAX = 1200 * 1024 * 1024;   /* patch PLANDLHOT: over 20 MB the page builds the ZIP (see plansZip) */
function crc32(buf){ let c, r = 0xFFFFFFFF; if (!crc32.T) { crc32.T = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc32.T[n] = c >>> 0; } } for (let i = 0; i < buf.length; i++) r = crc32.T[(r ^ buf[i]) & 0xFF] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
function zipBuild(files){
  const parts = [], central = []; let off = 0; const seen = {};
  files.forEach(function(f){
    let nm = s(f.name).replace(/[\\/:*?"<>|]+/g, '_') || 'plan'; const k = nm.toLowerCase(); if (seen[k]) { const m = /^(.*?)(\.[^.]*)?$/.exec(nm); nm = m[1] + ' (' + (++seen[k]) + ')' + (m[2] || ''); } else seen[k] = 1;
    const name = Buffer.from((s(f.folder) ? s(f.folder).replace(/[\\/:*?"<>|]+/g, '_') + '/' : '') + nm, 'utf8'), data = f.buf, c = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt32LE(c, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0x21, 12);   /* patch PLANDL: a valid date (1980-01-01) — some unzip tools refuse day 0 */
   
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt32LE(c, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42); ch.writeUInt16LE(0x21, 14);
    parts.push(lh, name, data); central.push(ch, name); off += 30 + name.length + data.length;
  });
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat(parts.concat([cd, e]));
}
async function plansZip(who, body, ctx){
  const jobId = s(body.jobId); if (!okId(jobId)) throw Fail(400, 'Pick a job.');
  let job = null, items = [];
  if (who.isAdmin) { const jr = await getRow('jobs', jobId); if (!jr) throw Fail(404, 'No such bid job.'); job = jr.data; items = await plansOf(jobId); if (!(await staffSeesForms(who, job, ctx))) items = planItemsNoStaff(items, job); }   /* patch BIDFORM */
  else {
    needSub(who, true);
    const sc = ctx.scope || (ctx.scope = await subScope(who));
    if (!sc.jobs[jobId]) throw Fail(404, 'That job is not open to you.');
    job = sc.jobs[jobId].data; items = subPlans(await plansOf(jobId), job);
  }
  items = items.filter(function(f){ return f && s(f.fileRef); }).slice(0, 300);
  if (!items.length) throw Fail(404, 'No plan files on this job yet.');
  const total = items.reduce(function(t, f){ return t + (Number(f.size) || 0); }, 0);
  /* patch PLANDLHOT: a big plan set is NOT zipped in this function — fetching + re-uploading 60–150 MB does not fit the function's ~10 s / the
     file store's 50 MB upload limit (the sub saw "Could not make the ZIP" / a timeout). Over ZIP_FN_MAX (or asked by a page that can) the answer
     is the list of fresh signed links and the page builds the ZIP itself, straight from the file store. */
  if (total > ZIP_FN_MAX || body.list === true || items.some(function(f){ return !(Number(f.size) > 0); })) {   /* a size not known (a plan copied from the CRM is saved with size 0) → the page builds it */
    if (total > ZIP_BROWSER_MAX) throw Fail(413, 'The plan set is too big for one ZIP (' + Math.round(total / 1048576) + ' MB) — download the files one by one.');
    const L = items.map(function(f){ const ext = PDL().extOf(f.name) && PDL().TYPES[PDL().extOf(f.name)] ? '' : (PDL().refExt(f.fileRef) || PDL().extFromType(f.type));
      return { name: PDL().fixName(f.name, ext ? 'x.' + ext : f.fileRef, f.type), folder: s(f.category) && !/^plans?$/i.test(s(f.category)) ? s(f.category) : '', size: Number(f.size) || 0, fileRef: s(f.fileRef) }; });
    await signAll(L);
    const nameZ = (s(job.title) || 'GrayCo plans').replace(/[^A-Za-z0-9 ._-]+/g, '').trim().slice(0, 80) + ' - plans.zip';
    if (!who.isAdmin) { try { await upsertRows([rowFor('activity', { id: 'a_zip_' + crypto.randomBytes(5).toString('hex'), jobId: jobId, userId: who.profile.id, userName: s(who.profile.name), userCompany: s(who.profile.company), kind: 'download', planName: 'All plans (ZIP)', at: new Date().toISOString() })], who.email); } catch (e) {} }
    return { ok: true, name: nameZ, files: L.length, size: total, list: L.map(function(f){ return { name: f.name, folder: f.folder, size: f.size, url: /^https:\/\//.test(s(f.dataUrl)) ? f.dataUrl : '' }; }) };
  }
  if (total > ZIP_MAX) throw Fail(413, 'The plan set is too big for one ZIP (' + Math.round(total / 1048576) + ' MB) — download the files one by one.');
  /* patch PLANDL: every entry is named with its real extension (a plan copied from the CRM kept a name like "Architectural Drawings");
     the key carries the names too, so a ZIP built before with extension-less entries is not handed out again */
  items = items.map(function(f){ return Object.assign({}, f, { name: PDL().fixName(f.name, PDL().extOf(f.name) && PDL().TYPES[PDL().extOf(f.name)] ? '' : (PDL().refExt(f.fileRef) ? f.fileRef : 'x.' + (PDL().extFromType(f.type) || '')), f.type) }); });
  const key = crypto.createHash('sha256').update('plandl2|' + items.map(function(f){ return s(f.fileRef) + '>' + s(f.name); }).join('|')).digest('hex').slice(0, 24);
  const path = 'zips/' + jobId + '-' + key + '.zip', name = (s(job.title) || 'GrayCo plans').replace(/[^A-Za-z0-9 ._-]+/g, '').trim().slice(0, 80) + ' - plans.zip';
  const sign = async function(){ const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + BUCKET, { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: [path] }) }); const l = r.ok ? await r.json() : []; const x = Array.isArray(l) ? l[0] : null; return x && x.signedURL && !x.error ? sbUrl() + '/storage/v1' + x.signedURL + (/\?/.test(x.signedURL) ? '&' : '?') + 'download=' + encodeURIComponent(name) : ''; };
  let have = false; try { const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'HEAD', headers: H() }); have = r.ok; } catch (e) { have = false; }
  if (!have) {
    const files = [];
    const missing = [];
    for (const f of items) { let b = null; try { b = await storageGet(f.fileRef); } catch (e) { b = null; }
      /* patch PLANDL: a file not in the store (or empty) is listed in the ZIP's "MISSING FILES" note, never put in as an error page */
      if (!b || !b.length || PDL().looksLikeError(b.slice(0, 64), '') && !PDL().sniffExt(b)) { missing.push(s(f.name)); continue; }
      if (!PDL().extOf(f.name) || !PDL().TYPES[PDL().extOf(f.name)]) { const e = PDL().sniffExt(b); if (e) f.name = f.name + '.' + e; }
      files.push({ name: f.name, folder: s(f.category) && !/^plans?$/i.test(s(f.category)) ? f.category : '', buf: b }); }
    if (!files.length) throw Fail(410, PDL().MISSING);
    if (missing.length) files.push({ name: 'MISSING FILES - ask GrayCo.txt', folder: '', buf: Buffer.from('These plan files are listed on the job but are missing from GrayCo\'s file storage. Ask GrayCo to post them again:\r\n\r\n' + missing.map(function(n){ return ' - ' + n; }).join('\r\n') + '\r\n', 'utf8') });
    await storagePut(path, zipBuild(files), 'application/zip');
  }
  const url = await sign(); if (!url) throw Fail(502, 'Could not make the download link — try again.');
  if (!who.isAdmin) { try { await upsertRows([rowFor('activity', { id: 'a_zip_' + crypto.randomBytes(5).toString('hex'), jobId: jobId, userId: who.profile.id, userName: s(who.profile.name), userCompany: s(who.profile.company), kind: 'download', planName: 'All plans (ZIP)', at: new Date().toISOString() })], who.email); } catch (e) {} }
  return { ok: true, url: url, name: name, files: items.length, size: total };
}
function notifyApproved(n){ return notify(Object.assign({}, n, { kind: '__approved_inner' })); }   /* patch SIGNUPNOTE */
/* patch NOTIFYROUTE (owner 12/9: one alert → ONE right person; _lib/route.js holds the table). A job's alert → the job's PM / estimator
   (never the poster or the Owners as such); nobody on the job → the office. sfC = planReqContacts(job). */
function nrJob(sfC){ return (Array.isArray(sfC) ? sfC : []).filter(function(c){ return c && Array.isArray(c.roles) && c.roles.some(function(r){ return r === 'PM' || r === 'APM' || r === 'Estimator'; }); }).map(function(c){ return low(c.email); }); }   /* + BIDPATH MSGWHO: the APM */
async function nrRoute(kind, sfC, extra){ return require('./_lib/route.js').routeNow(kind, Object.assign({ job: nrJob(sfC), office: [process.env.SUBPORTAL_NOTIFY || OFFICE] }, extra || {})); }
/* the contacts the 🔔 post / push go to: the routed people (the office as a contact when it is the office) */
function nrContacts(sfC, r){ const l = (Array.isArray(sfC) ? sfC : []).filter(function(c){ return c && r.to.indexOf(low(c.email)) >= 0; }); r.to.forEach(function(e){ if (!l.some(function(c){ return low(c.email) === e; })) l.push({ email: e, name: officeBox(e) ? 'Office' : e.split('@')[0], roles: [officeBox(e) ? 'Office' : 'Routed'], crmId: '' }); }); return l; }
/* BIDASK: the e-mail about a sub's question goes only to the bid's ASSIGNED estimator (his own 🔔 switch counts, as before); when nobody is
   assigned the estimators have the notice and the To-Do, no e-mail */
async function askMail(kind, sfC, ask){
  if (ask && !sfC.some(function(c){ return c.roles.indexOf('Estimator') > -1; })) return { to: [] };
  const r = await nrRoute(kind, sfC); if (!ask) return r;
  const mine = sfC.map(function(c){ return low(c.email); });
  try { const B = require('./_lib/bidnotify.js'), bk = B.book(await require('./_lib/route.js')._D.center()); mine.slice().forEach(function(e){ mine.push(low(B.canon(e, bk))); }); } catch (e) {}   /* a sign-in address that is another name for the mailbox */
  return { to: r.to.filter(function(e){ return mine.indexOf(low(e)) > -1; }) };
}
async function notify(n){
  if (n.kind === 'job-result') return require('./_lib/bidmail.js').result(n.job, n.result);   /* patch BIDSITE3 */
  if (n.kind === 'addendum-mail') return require('./_lib/bidmail.js').addendum(n.job, n.add);
  if (n.kind === 'accepted-mail') { const r = await getRow('jobs', n.jobId); return require('./_lib/bidmail.js').accepted(r ? r.data : { id: n.jobId, title: '' }, n.email, n.quote); }
  if (n.kind === 'plans-added') return notifyPlanRequests(n.jobId);   /* patch PLANREQ */
  if (n.kind === 'bid-review') return BRV().queue(n.bid, n.job || {});   /* patch BIDPDF2: ✅ Approvals card + To-Do for the estimator (else the office) */
  if (n.kind === 'bid-review-pdf') return BRV().pdfAdded(n.bid, n.by);
  if (n.kind === 'bid-review-gone') return BRV().closeOut(n.bid, '🗑 The sub took the bid back', s(n.by), {}, 'rejected');
  if (n.kind === 'ask-replied') return BA().replied(n.sub, n.job, n.by);   /* BIDASK */
  if (n.kind === 'sf-done') return sfDone(n.what, n.id, n.by);   /* patch SUBFLOW */
  if (n.kind === 'crm-sitewalk') return crmSiteWalkPush(n.jobId, n.by);
  if (n.kind === 'job-assigned') return require('./_lib/jobassign.js').bidJob(n.old, n.job, n.who, { rowEmail: async function(id){ const r = await getRow('users', id); return r ? low(r.email || (r.data && r.data.email)) : ''; } });   /* patch ASSIGNNOTE */
  if (n.kind === 'auto-invite') return require('./_lib/subgroups.js').onPosted(n.job, n.who);   /* patch SUBGROUPS2: nothing unless an Admin switched auto-invite on */
  if (n.kind === 'admin-post') {   /* patch ADMINPOST: priority 10 + the estimator's notice, then the assignment notices (never twice for one person) */
    const o = { rowEmail: async function(id){ const r = await getRow('users', id); return r ? low(r.email || (r.data && r.data.email)) : ''; } };
    let ar = null; try { ar = await APOST().after(n.old, n.job, n.poster, o); } catch (e) { ar = null; }
    return require('./_lib/jobassign.js').bidJob(n.old, n.job, n.who, Object.assign({}, o, ar && ar.skip ? { skip: ar.skip } : {}));
  }
  if (n.kind === 'details-changed') {   /* patch BIDPO: ✎ Edit Job Details changed the site walk / questions deadline → the same update as 📂 Manage → Details */
    const r = await getRow('jobs', n.jobId); if (!r) return;
    const H = require('./bid-hub.js')._test, job = Object.assign({}, r.data);
    job.log = arr(job.log).concat([{ at: new Date().toISOString(), by: s(n.who.name || n.who.email), what: '📝 Details changed on the bid site: ' + n.lines.join(' · ') }]).slice(-300);
    const notice = await H.subNotice(n.who, job, 'GrayCo updated this bid job:\n• ' + n.lines.join('\n• '));
    job.updatedAt = new Date().toISOString(); await upsertRows([rowFor('jobs', job)], n.who.email);
    return notice;
  }
  if (n.kind === 'due-changed') {   /* patch PLANREQ-D: 🗂 Activity + the automatic "Bid due date changed" update (bid-hub.js, the same as 📂 Manage) */
    const r = await getRow('jobs', n.jobId); if (!r) return;
    const job = Object.assign({}, r.data);
    const notice = await require('./bid-hub.js')._test.dueChanged(n.who, job, n.from);
    if (notice) { job.updatedAt = new Date().toISOString(); await upsertRows([rowFor('jobs', job)], n.who.email); }
    return notice;
  }
  if (n.kind === 'registered') {
    const u = n.user;
    /* patch NOTIFYROUTE (owner 12/9, decision 1): a new sub / supplier sign-up → the OFFICE only (e-mail + push; the ✅ Approvals card stays) —
       no Owner e-mail / push. One sign-up = one notice (ledger gc_notify_told: the same account signing up by two routes is told once). */
    const R = require('./_lib/route.js'), kind = u.role === 'supplier' ? 'supplier_signup' : 'sub_signup';
    if (!(await R.once('signup:' + (s(u.id) || low(u.email))))) return false;
    const rt = await R.routeNow(kind, { office: [process.env.SUBPORTAL_NOTIFY || OFFICE] });
    if (!rt.to.length) return false;
    try { await pushTo(rt.push, u.role === 'supplier' ? '🧱 New supplier signed up (approved automatically)' : u.approved ? '🔨 New sub signed up (job invite) — please check' : '🔨 New sub waiting for approval', s(u.company) + (u.trades && u.trades.length ? ' — ' + u.trades.slice(0, 3).join(', ') : '') + ' · open ✅ Approvals'); } catch (e) {}   /* SUBSIGNUP: an invited one too */
    return sendMail(rt.to, (u.role === 'supplier' ? '🧱 New supplier — ' : u.approved ? '🔨 Check new sub (job invite) — ' : '🔨 Approve new sub — ') + u.company,
      mailHtml(u.role === 'supplier' ? 'New supplier sign-up' : 'New subcontractor sign-up', [
        '<b>' + esc(u.company) + '</b>' + (u.dbaName ? ' (DBA ' + esc(u.dbaName) + ')' : ''),
        esc(u.name) + ' · ' + esc(u.email) + (u.phone ? ' · ' + esc(u.phone) : ''),
        u.trades && u.trades.length ? 'Trades: ' + esc(u.trades.join(', ')) : '',
        u.prevRemoved ? '⚠ <b>' + esc(GONE().flagLine(u.prevRemoved)) + '</b> — this is a new request, not approved. Only an admin can approve it.' : '',   /* patch SUBSEC */
        u.role === 'supplier' && u.prevRemoved ? '' : u.role === 'supplier' ? 'A <b>supplier</b> (materials) account — approved automatically (supplier sign-ups need no approval). Link it to the CRM vendor under <b>Suppliers</b> on the bid site (bids.grayco-cs.com).' : u.approved ? 'They came from a job invite, so they already see that job. Please check them: <b>✅ Approvals → 🏗 Bid portal</b> (✅ Approve, or ✕ Deny to take their access away).' : 'They are signed in and waiting for your approval — they see no jobs until you approve them. In the CRM: <b>✅ Approvals → 🏗 Bid portal</b> (⚡ Approve, or 📋 Review first).'
      ].filter(Boolean), u.role === 'supplier' ? { href: crmUrl() + '?bidportal=1', label: 'Open the bid portal' } : { href: crmUrl() + '?approvals=1', label: 'Open ✅ Approvals' }));
  }
  if (n.kind === 'resubmitted') {   /* patch DENYREASON: a sign-up GrayCo sent back to fix is back → the office (the same route as a new sign-up; once per resubmit) */
    const u = n.user, R = require('./_lib/route.js');
    if (!(await R.once('resubmit:' + s(u.id) + ':' + s(u.resubmittedAt)))) return false;
    const rt = await R.routeNow('sub_signup', { office: [process.env.SUBPORTAL_NOTIFY || OFFICE] });
    if (!rt.to.length) return false;
    const why = (Array.isArray(u.resubmitAfter && u.resubmitAfter.reasonLabels) ? u.resubmitAfter.reasonLabels : []).map(s).filter(Boolean).join(', ');
    try { await pushTo(rt.push, '🔨 Sub sign-up resubmitted', s(u.company) + (why ? ' — after: ' + why : '') + ' · open ✅ Approvals'); } catch (e) {}
    return sendMail(rt.to, '🔨 Resubmitted — approve new sub — ' + s(u.company), mailHtml('Sub sign-up resubmitted', [
      '<b>' + esc(u.company) + '</b>', esc(u.name) + ' · ' + esc(u.email) + (u.phone ? ' · ' + esc(u.phone) : ''),
      why ? 'Resubmitted after: ' + esc(why) : '', 'It is back on <b>✅ Approvals → 🏗 Bid portal</b>.'
    ].filter(Boolean), { href: crmUrl() + '?approvals=1', label: 'Open ✅ Approvals' }));
  }
  if (n.kind === 'approved') {
    /* patch SIGNUPNOTE: the 'you are approved' e-mail answers their own sign-up — it goes in ⏸ data-entry mode too */
    return require('./_lib/custquiet.js').run('reply', function(){ return notifyApproved(n); });
  }
  if (n.kind === '__approved_inner') {
    /* 33.151: in the sub's language; the address is the bid site */
    const sendMail = function(to, sj, h){ return SNm('account_approved', to, null, sj, h); };   /* patch SUBQUIET: "you are approved" answers their own sign-up — transactional */
    if (n.user.lang === 'es') return sendMail(n.user.email, 'Ya puede entrar en bids.grayco-cs.com',
      mailHtml('Bienvenido, ' + s(n.user.name).split(' ')[0], [
        'GrayCo Construction Services aprobó a <b>' + esc(n.user.company) + '</b> para el sitio de licitaciones de GrayCo.',
        'Entre en bids.grayco-cs.com con su correo y su contraseña para ver los trabajos abiertos, los planos y licitar.'
      ], { href: portalLink(), label: 'Abrir bids.grayco-cs.com' }, appTip(true)));
    return sendMail(n.user.email, 'You can now sign in at bids.grayco-cs.com',
      mailHtml('Welcome, ' + s(n.user.name).split(' ')[0], [
        'GrayCo Construction Services approved <b>' + esc(n.user.company) + '</b> for the GrayCo bid site.',
        'Sign in at bids.grayco-cs.com with your e-mail and password to see open jobs and plans, and to bid.'
      ], { href: portalLink(), label: 'Open bids.grayco-cs.com' }, appTip(false)));
  }
  if (n.kind === 'new-mquote' && n.job) {   /* patch SUPPLIER */
    const q = n.q;
    const sfC = await planReqContacts(n.job).catch(function(){ return []; });   /* patch SUBFLOW: the PM + estimator hear (🔔 + push / text) */
    try { await sfTell(n.job, { kind: 'mquote', id: q.id, userId: q.userId, company: q.userCompany, name: q.userName, what: 'sent a material quote (' + q.lines.length + ' line' + (q.lines.length === 1 ? '' : 's') + ')', body: q.leadTime ? 'Lead time: ' + q.leadTime : '', hint: 'See it on the bid site (Suppliers → quotes).', contacts: nrContacts(sfC, await nrRoute('sub_bid', sfC, { noPrefs: true })) }); } catch (e) {}
    const rtQ = await nrRoute('sub_bid', sfC);   /* NOTIFYROUTE: the job's PM / estimator, else the office */
    return sendOwn('k', q.id, n.job.id, rtQ.to, 'New material quote — ' + s(n.job.title) + ' — ' + q.userCompany,
      'New material quote on ' + s(n.job.title), [
        '<b>' + esc(q.userCompany) + '</b> (' + esc(q.userName) + ') quoted <b>$' + num(q.total).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</b> for ' + q.lines.length + ' line(s).',
        q.leadTime ? 'Lead time: ' + esc(q.leadTime) : ''
      ].filter(Boolean), 'Review the quote');
  }
  if (n.kind === 'new-bid' && n.job) {
    const b = n.bid;
    const sfC = await planReqContacts(n.job).catch(function(){ return []; });   /* patch SUBFLOW: the PM + estimator hear (🔔 + push / text) — never the price in the post */
    /* patch LATEBID: a late bid (or a change after the due date) is told the same way, marked ⏰ Late bid */
    const lt = b.late ? (n.lateEdit ? '⏰ Late bid — changed their bid after the due date' : '⏰ Late bid — sent after the due date') : '';
    try { await sfTell(n.job, { kind: 'bid', id: b.id, userId: b.userId, company: b.userCompany, name: b.userName, via: b.via === 'portal' ? 'sub portal' : 'bid site', what: (lt ? (n.lateEdit ? 'changed their bid' : 'sent a ⏰ Late bid') : 'sent a bid') + (s(b.trade) ? ' for ' + s(b.trade) : '') + (lt ? ' after the due date' + (n.lateEdit ? ' (⏰ Late bid)' : '') : ''), body: '', hint: 'Compare it in 🏗 Bid portal → 📨 Bids.', stamp: n.lateEdit ? s(b.lateChangedAt) : '', contacts: nrContacts(sfC, await nrRoute('sub_bid', sfC, { noPrefs: true })) }); } catch (e) {}
    /* OWNWEEK (owner 12/9: "Estimators KEEP e-mail only for … sub bids received on their bid — batched"): the bid's Estimator gets it in his
       batched e-mail (_lib/estmail.js (c)); the PM / poster keep their e-mail as before. No price in the batch line. */
    let estQ = ''; for (const c of sfC) { if (c.roles.indexOf('Estimator') < 0) continue; try { const q = await require('./_lib/estmail.js').add({ id: 'sub:' + s(b.id) + ':' + s(b.lateChangedAt || b.lateAt || ''), kind: 'subbid', est: c.email, bid: s(n.job.crmLeadId) || s(n.job.id), title: s(n.job.title), line: (lt ? lt + ' — ' : 'Bid in') + (s(b.trade) ? ' for ' + s(b.trade) : ''), who: s(b.userCompany), due: s(n.job.bidDueDate).slice(0, 10), job: s(n.job.id), ref: s(b.id) }); if (q && q.est) estQ = c.email; } catch (e) {} }
    const rtB = await nrRoute('sub_bid', sfC);   /* NOTIFYROUTE: the job's PM / estimator, else the office (never the poster / Owners as such) */
    return sendOwn('b', b.id, n.job.id, rtB.to.filter(function(e){ return !estQ || low(e) !== estQ; }), (lt ? '⏰ Late bid — ' : 'New bid — ') + s(n.job.title) + ' — ' + b.userCompany,
      (lt ? '⏰ Late bid on ' : 'New bid on ') + s(n.job.title), [
        lt ? '<b>' + esc(lt) + '</b> (due ' + esc(s(n.job.bidDueDate) + (s(n.job.bidDueTime) ? ' ' + s(n.job.bidDueTime) : '')) + ').' : '',
        '<b>' + esc(b.userCompany) + '</b> (' + esc(b.userName) + ') bid ' + (BRV().priced(b) ? '<b>$' + num(b.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</b>.' : '— <b>the amount is in their PDF</b> (📎 See PDF).'),   /* patch BIDPDF3 */
        b.scope ? 'Scope: ' + esc(b.scope.slice(0, 600)) : ''
      ].filter(Boolean), 'Review the bid');
  }
  if (n.kind === 'message-from-sub' && n.job) {
    const m = n.msg;
    /* BIDASK: a sub who was not awarded the job is asking about the bid → its estimator. An awarded sub's message stays with the job's PM / APM / estimator (owner 12/16) */
    const ask = !(await BA().awarded(m.senderId, n.job.id));
    const sfC = await (ask ? BA().contacts(n.job) : planReqContacts(n.job)).catch(function(){ return []; });
    let inCrm = false; try { inCrm = await toCrmThread(n.prof, n.job, m, sfC); } catch (e) { console.warn('[subportal] crm message', e.message); }   /* patch SUBMSG */
    /* patch SUBFLOW: the PM + estimator hear; in the CRM job's sub thread already (SUBMSG) → that post names them, only the push / text here */
    const sfR = ask ? sfC : nrContacts(sfC, await nrRoute('sub_message', sfC, { noPrefs: true }));   /* NOTIFYROUTE: the job's PM / estimator, else the office */
    try { if (inCrm) { await sfPing(s(n.job.crmProjectId), 'SPM_' + s(inCrm), sfR, m.senderCompany + ' (bid site) on ' + s(n.job.title), '💬 ' + m.senderCompany + ': ' + m.body);
        if (ask) await BA().add({ kind: 'message', id: m.id, job: n.job, company: m.senderCompany, userId: m.senderId, data: m, contacts: sfR, at: m.at, pid: s(n.job.crmProjectId) }); }
      else await sfTell(n.job, { kind: 'message', id: m.id, userId: m.senderId, company: m.senderCompany, name: m.senderName, what: 'sent a message', body: m.body, contacts: sfR, todo: ask, ask: ask ? m : null }); } catch (e) {}
    const rtM = await askMail('sub_message', sfC, ask); if (ask && !rtM.to.length) return true;   /* NOTIFYROUTE */
    return sendOwn('m', m.id, n.job.id, rtM.to, 'Message from ' + m.senderCompany + ' — ' + s(n.job.title),
      'New message on ' + s(n.job.title), ['<b>' + esc(m.senderCompany) + '</b> (' + esc(m.senderName) + ') wrote:', esc(m.body.slice(0, 1500)).replace(/\n/g, '<br>')],
        'Read and reply');
  }
  if (n.kind === 'new-question' && n.job) {
    const q = n.q;
    const sfC = await BA().contacts(n.job).catch(function(){ return []; });   /* patch SUBFLOW: 🔔 + push / text + a To-Do · BIDASK: for the bid's estimator (not the PM, not the office) */
    try { await sfTell(n.job, { kind: 'question', id: q.id, userId: q.userId, company: q.userCompany, name: q.userName, via: q.via === 'portal' ? 'sub portal' : 'bid site', what: 'asked a question', body: q.body, todo: true, ask: q, contacts: sfC }); } catch (e) {}
    const rtQ2 = await askMail('sub_question', sfC, true); if (!rtQ2.to.length) return true;
    return sendOwn('q', q.id, n.job.id, rtQ2.to,
      'Bid question — ' + s(n.job.title) + ' — ' + q.userCompany,
      'New question on ' + s(n.job.title), ['<b>' + esc(q.userCompany) + '</b> (' + esc(q.userName) + ') asked:', esc(q.body.slice(0, 1500)).replace(/\n/g, '<br>'),
        'The button opens the question: answer them, or everyone bidding.'], 'Answer the question');
  }
  if (n.kind === 'answer-to-bidders') {
    const q = n.q;
    const job = await getRow('jobs', q.jobId); const title = job ? s(job.data.title) : 'a GrayCo job';
    const emails = await biddersOf(s(q.jobId));
    const users = await listRows([eq('collection', 'users')]);
    let n2 = 0, later = 0, laterAt = '';
    for (const e of emails) {
      const u = users.find(function(r){ return low(r.email) === e; }); const es = u && u.data.lang === 'es';
      const res = await SNr('qa_answer', e, { jobId: s(q.jobId), lang: es ? 'es' : 'en', ref: 'qa|' + s(q.id) }, (es ? 'Aclaración de licitación Q' : 'Bid clarification Q') + (q.num || '') + ' — ' + title,
        mailHtml((es ? 'Pregunta y respuesta Q' : 'Question and answer Q') + (q.num || '') + ' — ' + title, [
          '<b>' + (es ? 'Pregunta' : 'Question') + ':</b> ' + esc(s(q.body).slice(0, 1500)).replace(/\n/g, '<br>'),
          '<b>' + (es ? 'Respuesta de GrayCo' : "GrayCo's answer") + ':</b> ' + esc(s(q.answer).slice(0, 3000)).replace(/\n/g, '<br>'),
          es ? 'Esta aclaración es para todos los licitantes de este trabajo.' : 'This clarification goes to every bidder on this job.'
        ], { href: portalLink(), label: es ? 'Ver el trabajo' : 'See the job' }));
      if (res && res.mail === 'sent') n2++; else if (res && res.mail === 'queued') { later++; laterAt = laterAt || s(res.sendsAt); }
    }
    /* patch MAILOPEN: what really went out, for staff (the page behind the e-mail's button says it) */
    try { const asker = users.find(function(r){ return s(r.id) === s(q.userId); }), all = new Set(emails); if (asker && low(asker.email)) all.add(low(asker.email));
      await upsertRows([{ collection: 'mailopen', id: 'told_' + s(q.id), job_id: s(q.jobId), user_id: null, data: { id: 'told_' + s(q.id), n: all.size, mail: n2, later: later, laterAt: laterAt, at: new Date().toISOString() } }], s(q.noticeBy)); } catch (e) {}
    return n2;
  }
  if (n.kind === 'message-to-sub') {
    const sub = await getRow('users', s(n.msg.recipientSubId));
    if (!sub || sub.data.role !== 'sub') return false;
    const teamCc = await TEAM().notifyList(TEAM().keySub(sub.id));   /* patch PORTALTEAM: + the coworkers who turned "Notify me" on */
    return SNm('message', [sub.email].concat(teamCc), { portalDone: true, jobId: s(n.msg.jobId), ref: 'msg|' + s(n.msg.id) }, 'New message from GrayCo', mailHtml('You have a new message from GrayCo',
      [esc(s(n.msg.senderName)) + ' wrote:', esc(s(n.msg.body).slice(0, 1500)).replace(/\n/g, '<br>')], { href: portalLink(), label: 'Read and reply' }));
  }
  return false;
}

/* ── reading plans with Claude (GrayCo staff only) ───────────────────────── */
async function aiPlans(fileRef){
  const key = s(process.env.ANTHROPIC_API_KEY);
  if (!key) throw Fail(503, 'Plan reading is not set up (ANTHROPIC_API_KEY on Netlify).');
  if (!/^(staff|u)\/[A-Za-z0-9._\/-]+$/.test(s(fileRef))) throw Fail(400, 'Upload the plan first.');
  const f = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + fileRef.split('/').map(encodeURIComponent).join('/'), { headers: H() });
  if (!f.ok) throw Fail(404, 'The plan file was not found.');
  const buf = Buffer.from(await f.arrayBuffer());
  if (buf.length > 30 * 1024 * 1024) throw Fail(413, 'That PDF is too large to read automatically (30 MB at most).');
  const prompt = 'You are reading construction plans for a subcontractor bid portal. Return ONLY a JSON object (no markdown, no code fences) with these keys:\n' +
    '- "title": a short project name (e.g. "Tractor Supply - Jackson TN")\n' +
    '- "address": the full project address as written on the plans\n' +
    '- "scope": a bulleted summary of the major work scopes shown (drywall, framing, paint, flooring, ACT, insulation, specialty items — whatever is visible). Use \\n for line breaks.\n' +
    '- "specifications": key technical specifications (wall types, ceiling heights, finishes, materials, GWB types, insulation R-values …)\n' +
    '- "notes": special conditions, deadlines, addenda, RFI references, or anything a subcontractor should know when bidding.\n' +
    'Use an empty string for anything the plans do not show. Do not make anything up.';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.SUBPORTAL_AI_MODEL || 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } },
        { type: 'text', text: prompt }
      ] }]
    })
  });
  const j = await r.json().catch(function(){ return {}; });
  if (!r.ok) throw Fail(502, 'Plan reading failed: ' + s(j.error && j.error.message).slice(0, 200));
  if (j.stop_reason === 'refusal') throw Fail(422, 'The plans could not be read automatically. Fill the fields in by hand.');
  const text = arr(j.content).filter(function(c){ return c.type === 'text'; }).map(function(c){ return c.text; }).join('\n');
  const m = text.replace(/```json|```/g, '').match(/\{[\s\S]*\}/);
  let parsed = null; try { parsed = m ? JSON.parse(m[0]) : null; } catch (e) {}
  if (!parsed) throw Fail(422, 'The plans could not be read automatically. Fill the fields in by hand.');
  const out = {};
  ['title', 'address', 'scope', 'specifications', 'notes'].forEach(function(k){ out[k] = s(parsed[k]).slice(0, 8000); });
  return out;
}

/* ── the CRM's records (gc_kv), read with the service key ──────────────────── */
/* A big list may be stored in pieces (<key>__manifest + <key>__chunkN); the newer of the single
   row and the pieces wins, exactly as the CRM itself reads it (same as portal.js). Cached 30 s. */
const CRM_KEYS = ['vendors', 'subs', 'projects', 'invs', 'invoices', 'scopes', 'users',
                  'gc_tombstones', 'gc_deleted_subs', 'gc_deleted_vendors', 'gc_deleted_projects', 'gc_deleted_invs', 'payrollSettings', 'gc_checkrun_settings'];   /* + the payroll calendar (the sub pay rule) */
let kvCache = null;
function ATC(){ return require('../../autotakeoff-core.js'); }
async function kvRead(keys){
  keys = keys.filter(function(k){ return !ATC().isInternalKey(k); });   /* patch AUTOTAKEOFF: auto takeoffs / internal material lists are never read here */
  const want = [];
  keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')', { headers: H() });
  if (!r.ok) throw Fail(502, 'The CRM records could not be read (' + r.status + ').');
  const rows = await r.json();
  const byKey = {};
  (Array.isArray(rows) ? rows : []).forEach(function(x){ if (x && x.key) byKey[x.key] = x; });
  const out = {};
  for (const k of keys) {
    let val = byKey[k] ? byKey[k].value : null;
    const man = byKey[k + '__manifest'];
    let mv = man && man.value; if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!byKey[k] || s(man.updated_at) >= s(byKey[k].updated_at))) {
      try {
        const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
        const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
        if (rr.ok) {
          const parts = await rr.json(); const by = {};
          (Array.isArray(parts) ? parts : []).forEach(function(x){ by[x.key] = x.value; });
          let all = [];
          for (let i = 0; i < mv.count; i++) all = all.concat(arr(by[k + '__chunk' + i]));
          if (all.length) val = all;
        }
      } catch (e) {}
    }
    out[k] = (typeof val === 'string') ? (function(){ try { return JSON.parse(val); } catch (e) { return val; } })() : val;
    out[k] = ATC().stripInternal(out[k]);   /* patch AUTOTAKEOFF: internal-only fields never leave the CRM */
    if (k === 'schedule') out[k] = require('./_lib/schedvis.js').visible(out[k]);   /* patch SCHEDPICK: template suggestions are not the schedule (no sub sees them) */
  }
  return out;
}
async function crmData(){
  if (kvCache && Date.now() - kvCache.at < 30e3) return kvCache.data;
  const data = await kvRead(CRM_KEYS);
  kvCache = { at: Date.now(), data: data };
  return data;
}
/* ── patch BIDPO (owner 11/19: "Should auto-fill in POs, match or use the job's PO. Always have the same PO throughout, but shouldn't
   have to enter one here."): the bid job's PO is the CRM's — rules in _lib/bidpo.js. Read when jobs are loaded or saved (so a PO changed
   in the CRM follows), matched / assigned on the server, never typed on the bid site; 🔗 Link to CRM job (admins) when it is not sure. */
const BIDPO_KEYS = ['projects', 'leads', 'schedule', 'gc_tombstones', 'gc_deleted_projects'];
let poCache = null;
async function poData(){
  if (poCache && Date.now() - poCache.at < 30e3) return poCache.data;
  const data = await kvRead(BIDPO_KEYS);
  poCache = { at: Date.now(), data: data };
  return data;
}
function BPO(){ return require('./_lib/bidpo.js'); }
const PO_FIELDS = ['poNumber', 'poSource', 'poHistory', 'poAssignedAt', 'poNoMatch', 'poNoMatchBy', 'poNoMatchAt', 'crmProjectId', 'crmProjectName', 'crmProjectAuto', 'crmProjectAt', 'crmProjectBy'];
/* jobs (their data) → the same jobs with the CRM's PO; changed ones are saved. opts.noAssign: a sub's load never hands out a new PO.
   A CRM that cannot be read changes nothing. → { jobs, info: { id: info } } */
async function poSync(list, opts){
  opts = opts || {};
  let data; try { data = await poData(); } catch (e) { return { jobs: list, info: {}, data: null }; }
  if (!arr(data.projects).length) return { jobs: list, info: {}, data: null };   /* the CRM's job list did not come back — never assign against nothing */
  const all = opts.allJobs || list, info = {}, save = [];
  const out = list.map(function(j){
    if (!j || !j.id || isGone(j)) return j;
    const r = BPO().apply(j, data, { jobs: all, noAssign: !!opts.noAssign, by: opts.by });
    info[j.id] = r.info;
    if (r.changed) { save.push(r.job); return r.job; }
    return j;
  });
  if (save.length && !opts.dry) { try { await upsertRows(save.map(function(j){ return rowFor('jobs', j); }), opts.by || 'bidpo-sync'); } catch (e) { console.warn('[subportal] PO sync', e.message); } }
  return { jobs: out, info: info, data: data };
}
/* what an admin's page gets with each job (never stored: storage.js leaves _po out of saves) */
function poView(job, info, data){
  if (!info) return job;
  let walk = null; try { walk = data ? BPO().crmSiteWalk(job, data) : null; } catch (e) {}
  return Object.assign({}, job, { _po: Object.assign({}, info, { crmSiteWalk: walk }) });
}
async function poLink(who, body){   /* 🔗 Link to CRM job / Change link — an admin's pick */
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const r = await getRow('jobs', s(body.jobId)); if (!r) throw Fail(404, 'No such bid job.');
  let job = Object.assign({}, r.data);
  const data = await poData(), pid = s(body.projectId), at = new Date().toISOString();
  if (pid === '__none') {   /* none of those CRM jobs: its own PO (a PO that was another CRM job's is not kept) */
    if (s(job.poSource) === 'crm' && s(job.poNumber)) { job.poHistory = arr(job.poHistory).concat([{ from: s(job.poNumber), to: '', at: at, why: 'not that CRM job (' + (who.email) + ')' }]).slice(-20); job.poNumber = ''; }
    ['crmProjectId', 'crmProjectName', 'crmProjectAuto', 'crmProjectAt', 'crmProjectBy'].forEach(function(k){ delete job[k]; });
    job.poNoMatch = true; job.poNoMatchBy = who.email; job.poNoMatchAt = at;
  } else if (pid) {
    const p = arr(data.projects).find(function(x){ return x && s(x.id) === pid; });
    if (!p || !BPO().resolve({ id: job.id, crmProjectId: pid }, data).project) throw Fail(404, 'That CRM job is not there any more.');
    Object.assign(job, { crmProjectId: pid, crmProjectAuto: 'admin', crmProjectAt: at, crmProjectBy: who.email }); delete job.poNoMatch;
  } else { ['crmProjectId', 'crmProjectName', 'crmProjectAuto', 'crmProjectAt', 'crmProjectBy', 'poNoMatch'].forEach(function(k){ delete job[k]; }); }   /* "match again" */
  const jobs = (await listRows([eq('collection', 'jobs')])).map(function(x){ return x.data || {}; });
  const out = BPO().apply(job, data, { jobs: jobs, by: who.email });
  job = out.job;
  job.log = arr(job.log).concat([{ at: at, by: s(who.profile && who.profile.name) || who.email, what: (pid === '__none' ? '🧾 Not a CRM job — its own PO ' : pid ? '🔗 Linked to the CRM job ' + s(job.crmProjectName) + ' — PO ' : '🔗 CRM link matched again — PO ') + (s(job.poNumber) || '(none yet)') }]).slice(-300);
  job.updatedAt = at;
  await upsertRows([rowFor('jobs', job)], who.email);
  return { ok: true, job: poView(job, out.info, data) };
}
/* patch BIDPO (decision 6): the site walk → the linked CRM job's schedule (gc_kv "schedule", the CRM's own list; written as the
   list it is, re-read before and after like every server write to a CRM list). Nothing is sent to anyone from here. */
async function schedKvUpd(mutate){
  const read = async function(){
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.("schedule","schedule__manifest")', { headers: H() });
    if (!r.ok) return null; const rows = await r.json().catch(function(){ return null; }); if (!Array.isArray(rows)) return null;
    const one = rows.find(function(x){ return x && x.key === 'schedule'; }), man = rows.find(function(x){ return x && x.key === 'schedule__manifest'; });
    let mv = man && man.value; if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!one || s(man.updated_at) >= s(one.updated_at))) return { chunked: true };   /* the pieces are the newer copy: never write over them */
    let v = one ? one.value : []; if (v == null || v === '') v = []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
    return Array.isArray(v) ? { list: v, at: s(one && one.updated_at) } : null;
  };
  for (let tries = 0; tries < 5; tries++) {
    const cur = await read(); if (!cur) return { ok: false, why: 'unreadable' }; if (cur.chunked) return { ok: false, why: 'chunked' };
    const m = mutate(clone(cur.list)); if (!m || !m.list) return { ok: true, unchanged: true };
    const again = await read(); if (!again || again.chunked || again.at !== cur.at || JSON.stringify(again.list) !== JSON.stringify(cur.list)) { await new Promise(function(r){ setTimeout(r, 150 + 200 * tries); }); continue; }
    const w = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: 'schedule', value: m.list, updated_at: new Date().toISOString() }) });
    if (!w.ok) return { ok: false, why: 'write ' + w.status };
    const after = await read(); if (after && after.list && (!m.check || m.check(after.list))) return { ok: true };
  }
  return { ok: false, why: 'busy' };
}
async function crmSiteWalkPush(jobId, by){
  const r = await getRow('jobs', jobId); if (!r) return { ok: false, why: 'no job' };
  const job = r.data || {}; poCache = null;
  const data = await poData(); if (!arr(data.projects).length) return { ok: false, why: 'no CRM jobs' };
  const res = BPO().resolve(job, data), p = res.state === 'linked' ? res.project : null;
  const out = await schedKvUpd(function(list){ return BPO().schedMutate(list, job, p, { by: by ? by + ' (bid site)' : 'Bid site' }); });
  if (!out.ok) console.warn('[subportal] site walk → CRM schedule', out.why);
  return out;
}
async function poCands(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const r = await getRow('jobs', s(body.jobId)); if (!r) throw Fail(404, 'No such bid job.');
  const data = await poData(), jobs = (await listRows([eq('collection', 'jobs')])).map(function(x){ return x.data || {}; });
  return { ok: true, cands: BPO().search(r.data, data, s(body.q).slice(0, 80), { jobs: jobs }) };
}
/* ── patch BSFILL (owner 12/8, on the bid site's new-job form: "I assume all info will be automatically put into here soon … make sure no
   duplicate info"): _lib/bsfill.js has the rules. GrayCo staff only.
     crm-match  { title, address }  → the CRM's open leads / CRM jobs / estimates that fit what is typed (each with the form's fields from
                the CRM, its files, its link and its bid job if it is already on the portal) + bid jobs already on the bid site
     crm-files  { jobId, refs }     → the linked CRM record's files copied to the bid site (once each); a bid form stays staff only
     the jobs save: a NEW job that is the same as an open bid job (the same CRM link, or the same title + street address) is refused with
                that job's id (409, existingId); a job saved with _crmLink { pid, leadId, estId } (the form's "Use this") is linked to that
                CRM record — its PO is that CRM job's / lead's (bidpo.js), never a new CRM job; on a CRM-linked job a PM picked by anyone
                who is not an Owner waits as pmPending (the PORTFORM rule), never the PM until an Owner picks it ── */
function BSF(){ return require('./_lib/bsfill.js'); }
const BSF_KEYS = ['projects', 'leads', 'estimates', 'projectDocs', 'users', 'gc_tombstones', 'gc_deleted_projects'];
let bsfCache = null;
async function bsfData(){ if (bsfCache && Date.now() - bsfCache.at < 30e3) return bsfCache.data; const data = await kvRead(BSF_KEYS); bsfCache = { at: Date.now(), data: data }; return data; }
async function bsfOwner(who, ctx){ try { return !!(await staffRolesOf(who, ctx)).admin; } catch (e) { return false; } }
async function crmMatch(who, body, ctx){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const q = { title: s(body.title).slice(0, 200), address: s(body.address).slice(0, 240) };
  if (q.title.length < 4 && q.address.length < 4) return { ok: true, crm: [], portal: [] };
  const [data, rows] = await Promise.all([bsfData(), listRows([eq('collection', 'jobs')])]);
  const jobs = rows.map(function(r){ return r.data || {}; }), m = BSF().match(q, data, jobs);
  let dup = null;   /* body.check: the save's own test (the same rule the save refuses with) */
  if (body.check) { const lk = body.link && typeof body.link === 'object' ? body.link : null, c = lk ? BSF().recordOf(lk, data) : null, L = c ? BSF().linkOf(c, data) : {};
    dup = BSF().dupOf({ title: q.title, address: q.address, crmProjectId: L.pid, crmLeadId: L.leadId, crmEstId: L.estId }, jobs); }
  return { ok: true, crm: m.crm, portal: m.portal, dup: dup, me: { owner: await bsfOwner(who, ctx) } };
}
async function crmFiles(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const r = await getRow('jobs', s(body.jobId)); if (!r) throw Fail(404, 'No such bid job.');
  const job = Object.assign({}, r.data), data = await bsfData();
  const c = BSF().recordOf({ pid: job.crmProjectId, leadId: job.crmLeadId, estId: job.crmEstId }, data);
  if (!c) throw Fail(409, 'This bid job is not linked to a CRM lead or job.');
  const allowed = {}; BSF().filesOf(c, data).forEach(function(f){ allowed[f.ref] = f; });
  const strs = function(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : []; };   /* arr() here keeps objects only */
  const had = {}; strs(job.crmFileRefs).forEach(function(x){ had[x] = 1; });
  const want = strs(body.refs).map(s).filter(function(x){ return allowed[x] && !had[x]; }).slice(0, 30), copied = [], failed = [], at = new Date().toISOString();
  for (const ref of want) {
    const f = allowed[ref]; let cp = null;
    try { cp = await require('./bid-inbox.js')._lib.portalApi()._copyFile({ ref: ref, name: f.name, type: f.type, size: f.size, kind: 'plans' }); } catch (e) { cp = { why: s(e && e.message) }; }
    if (cp && cp.fileRef) { had[ref] = 1; copied.push(Object.assign({ name: cp.name, size: cp.size, type: cp.type, fileRef: cp.fileRef, category: f.category === 'bidform' ? 'bidform' : (s(f.category).slice(0, 60) || 'Plans'), at: at, by: who.email }, f.vis ? { vis: f.vis } : {}, f.category === 'bidform' && !f.vis ? { vis: 'staff' } : {})); }
    else failed.push({ name: f.name, why: s(cp && cp.why) || 'not copied' });
  }
  if (!copied.length) return { ok: true, files: 0, notCopied: failed };
  const items = (await plansOf(job.id).catch(function(){ return []; })).concat(copied);
  job.plans = arr(job.plans).concat(copied.map(function(x){ return { name: x.name, size: x.size || 0, type: s(x.type), category: s(x.category), vis: s(x.vis) || undefined }; }));
  job.crmFileRefs = Object.keys(had).slice(0, 200);
  job.log = arr(job.log).concat([{ at: at, by: s(who.profile && who.profile.name) || who.email, what: '📎 ' + copied.length + ' file(s) from the CRM' + (copied.some(function(x){ return x.category === 'bidform'; }) ? ' (bid forms 🔒 staff only)' : '') }]).slice(-300);
  job.updatedAt = at;
  await upsertRows([rowFor('jobs', job), { collection: 'plans', id: job.id, job_id: job.id, data: { items: items } }], who.email);
  try { await notifyPlanRequests(job.id); } catch (e) {}
  return { ok: true, files: copied.length, notCopied: failed };
}
/* patch BIDPDF: documents e-mailed to bids@ (plans / specs / a bid form / an addendum) put on a bid job — copied into the bid site's files,
   🔒 GrayCo only until staff share them (the plan list's 👁 toggle), "📎 from bids@ <date> by <sender>" on the job's log; each file once
   (job.crmFileRefs); the job's PM / estimator get the usual in-CRM notice (NOTIFYROUTE: else the office). Nothing goes to the sender.
   meta = { id, sender, at, via } */
async function bdAttach(jobId, files, meta){
  meta = meta || {};
  const r = await getRow('jobs', s(jobId)); if (!r || !r.data) throw Fail(404, 'No such bid job.');
  const job = Object.assign({}, r.data), at = new Date().toISOString(), day = s(meta.at || at).slice(0, 10), sender = s(meta.sender) || 'someone';
  const txt = /^📱/.test(s(meta.via));   /* patch TEXTIN: texted in to the GrayCo number (meta.via '📱 text') */
  const strs = function(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : []; };
  const had = {}; strs(job.crmFileRefs).forEach(function(x){ had[x] = 1; });
  const copied = [], failed = [], already = [];
  for (const f of arr(files)) {
    const ref = s(f.ref); if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(ref)) { failed.push({ name: s(f.name), why: s(f.why) || 'not kept' }); continue; }
    if (had[ref]) { already.push(s(f.name)); continue; }
    let cp = null;
    try { cp = await require('./bid-inbox.js')._lib.portalApi()._copyFile({ ref: ref, name: s(f.name) || 'file.pdf', type: s(f.type), size: Number(f.size) || 0, kind: 'plans' }); } catch (e) { cp = { why: s(e && e.message) }; }
    if (cp && cp.fileRef) { had[ref] = 1; copied.push({ name: cp.name, size: cp.size, type: cp.type, fileRef: cp.fileRef, category: require('./_lib/biddocs.js').category(f.name), vis: 'staff', date: day, at: at, by: (txt ? '📱 text' : 'bids@') + ' (' + sender + ')', fromEmail: { via: s(meta.via) || 'bids@', at: s(meta.at) || at, by: sender, id: s(meta.id) } }); }
    else failed.push({ name: s(f.name), why: s(cp && cp.why) || 'not copied' });
  }
  if (!copied.length) return { ok: true, files: 0, already: already, notCopied: failed };
  const items = (await plansOf(job.id).catch(function(){ return []; })).concat(copied);
  job.plans = arr(job.plans).concat(copied.map(function(x){ return { name: x.name, size: x.size || 0, type: s(x.type), category: s(x.category), date: x.date, vis: 'staff' }; }));
  job.crmFileRefs = Object.keys(had).slice(0, 200);
  job.log = arr(job.log).concat([{ at: at, by: txt ? '📱 text' : 'bids@', what: (txt ? '📱 texted in ' + day + ' by ' + sender + ': ' + copied.length + ' file(s)' : '📎 ' + copied.length + ' file(s) from bids@ ' + day + ' by ' + sender) + ' (🔒 GrayCo only until shared): ' + copied.map(function(x){ return x.name; }).join(', ').slice(0, 400) }]).slice(-300);
  job.updatedAt = at;
  await upsertRows([rowFor('jobs', job), { collection: 'plans', id: job.id, job_id: job.id, data: { items: items } }], txt ? '📱 text' : 'bids@');
  try { const sfC = await planReqContacts(job).catch(function(){ return []; });
    await sfTell(job, { kind: 'doc', id: s(meta.id) || at, company: sender, what: (txt ? 'texted in ' + copied.length + ' file' + (copied.length === 1 ? '' : 's') + ' (' + copied.map(function(x){ return x.name; }).join(', ').slice(0, 200) + ')' : 'e-mailed ' + copied.length + ' document' + (copied.length === 1 ? '' : 's') + ' to bids@ (' + copied.map(function(x){ return x.name; }).join(', ').slice(0, 200) + ')'), hint: 'They are on the bid job (bid site → the job → Plans & Documents), 🔒 GrayCo only until you share them.', contacts: nrContacts(sfC, await nrRoute('sub_bid', sfC, { noPrefs: true })) }); } catch (e) {}
  return { ok: true, files: copied.length, already: already, notCopied: failed, jobTitle: s(job.title) };
}
/* the jobs save: what BSFILL needs before the records are written (async) → { links, pm } ; a duplicate new job throws 409 */
async function bsfPrep(who, upsert, existing, all, ctx){
  const out = { links: {}, pmRule: {} };
  const fresh = upsert.filter(function(x){ return !existing[x.id]; });
  const linked = upsert.filter(function(x){ const o = existing[x.id] && existing[x.id].data; return (x._crmLink && typeof x._crmLink === 'object') || (o && s(o.crmLinkedVia) === 'bid-site'); });
  if (!fresh.length && !linked.length) return out;
  const jobs = all && all.length ? all : (await listRows([eq('collection', 'jobs')])).map(function(r){ return r.data || {}; });
  const data = linked.length ? await bsfData() : null;
  const owner = linked.length ? await bsfOwner(who, ctx) : true;
  for (const rec of upsert) {
    const old = existing[rec.id] && existing[rec.id].data, lk = rec._crmLink && typeof rec._crmLink === 'object' ? rec._crmLink : null;
    delete rec._crmLink;
    let L = null;
    if (lk && data) { const c = BSF().recordOf({ pid: s(lk.pid), leadId: s(lk.leadId), estId: s(lk.estId) }, data);
      if (!c) throw Fail(404, 'That CRM lead / job is not there any more — pick it again.');
      if (!old || !(s(old.crmProjectId) || s(old.crmLeadId) || s(old.crmEstId))) { L = BSF().linkOf(c, data); out.links[rec.id] = Object.assign({ po: L.pid ? '' : s(BSF().fill(c, data).po) }, L); } }   /* a lead's own PO (no CRM job yet) stays its PO */
    if (!old) {   /* never a second bid job for the same thing */
      const probe = Object.assign({}, rec, L ? { crmProjectId: L.pid, crmLeadId: L.leadId, crmEstId: L.estId } : {});
      const d = BSF().dupOf(probe, jobs.filter(function(j){ return s(j.id) !== s(rec.id); }));
      if (d) { const e = Fail(409, 'Already on the bid portal: “' + d.title + '” — open it instead of posting it again.'); e.extra = { duplicate: true, existingId: d.id, existingTitle: d.title }; throw e; }
    }
    /* the PM on a CRM-linked job: an Owner's pick stands; anyone else's waits for an Owner (pmPending) */
    const isLinked = !!(L || (old && s(old.crmLinkedVia) === 'bid-site'));   /* the jobs made through "Use this" (others work as before) */
    if (isLinked && data) {
      let crmPm = null; try { const c = BSF().recordOf(L || { pid: s(old && old.crmProjectId), leadId: s(rec.crmLeadId || (old && old.crmLeadId)), estId: s(rec.crmEstId || (old && old.crmEstId)) }, data); crmPm = c ? BSF().fill(c, data).pm || null : null; } catch (e) {}
      out.pmRule[rec.id] = { owner: owner, crmPmId: crmPm && okEmail(low(crmPm.email)) ? staffId(low(crmPm.email)) : '', crmPm: crmPm };
    }
  }
  return out;
}
function BSPM(){ return require('./_lib/bspmappr.js'); }   /* patch BSPMAPPR */
function bsfPm(rec, old, rule, who){
  if (!rule) return;
  const had = old ? s(old.pmId) : rule.crmPmId, pend = old && old.pmPending && s(old.pmPending.id) ? old.pmPending : null;
  const asked = !old && rec.pmPending && typeof rec.pmPending === 'object' ? s(rec.pmPending.id) : '';   /* the page's own "waiting" (a new job) */
  let want = s(rec.pmId); if (asked && (!want || want === had)) want = asked;
  delete rec.pmPending;
  if (old && !rec._pmSaw && BSPM().staleSame(old, want)) { rec.pmId = had; if (pend) rec.pmPending = pend; return; }   /* patch BSPMAPPR: a page loaded before the PM was decided saves the PM it had — not a new pick */
  if (rule.owner) { if (want && want !== had) { if (pend) BSPM().ownerPick(rec, old, want, who); rec.pmId = want; return; } rec.pmId = want || had; if (pend) rec.pmPending = pend; return; }   /* an Owner's pick is the PM (picking the one waiting approves it) · patch BSPMAPPR: the decision is kept (pmDecided) — the CRM's ✅ Approvals card closes */
  rec.pmId = had;
  if (!want || want === had) { if (pend) rec.pmPending = pend; return; }
  if (pend && want === s(pend.id)) { rec.pmPending = pend; return; }
  rec.pmPending = { id: want, name: s(rec._pmName).slice(0, 120), by: who.email, byName: s(who.profile && who.profile.name), at: new Date().toISOString(), via: 'bid-site' };
  rec.log = arr(rec.log).concat([{ at: rec.pmPending.at, by: s(who.profile && who.profile.name) || who.email, what: '👷 PM picked' + (rec.pmPending.name ? ': ' + rec.pmPending.name : '') + ' — waiting for Owner approval' }]).slice(-300);
}
// Deleted in the CRM: the tombstone map ("<list>:<id>") or the older gc_deleted_<list> lists.
function deletedTest(data){
  const tomb = (data.gc_tombstones && typeof data.gc_tombstones === 'object' && !Array.isArray(data.gc_tombstones)) ? data.gc_tombstones : {};
  const lists = {};
  ['subs', 'vendors', 'projects', 'invs'].forEach(function(k){
    lists[k] = new Set((Array.isArray(data['gc_deleted_' + k]) ? data['gc_deleted_' + k] : []).map(String));
  });
  return function(list, id){ id = s(id); return !!id && (!!tomb[list + ':' + id] || (lists[list] && lists[list].has(id))); };
}
// The CRM keeps subs and vendors in one list (keys "vendors" and "subs"); a sub is isSub:true,
// or a row from "subs" with no isSub at all.
function crmSubList(data){
  const gone = deletedTest(data);
  const seen = {}, out = [];
  function add(r, fromSubs){
    if (!r || typeof r !== 'object') return;
    const isSub = r.isSub === true || (fromSubs && r.isSub === undefined);
    if (!isSub) return;
    const id = s(r.id);
    if (id && (gone('subs', id) || gone('vendors', id))) return;
    if (r.archived === true && s(r.mergedInto)) return;   /* patch SUBMERGE2: a duplicate merged into another record (archived, kept in gc_sub_merges) is never its own sub */
    const k = id ? 'id:' + id : 'nm:' + norm(r.name || r.company);
    if (seen[k]) return;
    seen[k] = 1;
    out.push(r);
  }
  arr(data.vendors).forEach(function(r){ add(r, false); });
  arr(data.subs).forEach(function(r){ add(r, true); });
  return out;
}
/* patch SUBAPPR (owner 12/9: "The Lawn Medic … was never approved"): a CRM Subs record made from a bid-site sign-up carries the account's
   approval (portal.status: pending / denied / archived …) — it is not a sub GrayCo approved until that reads 'approved'. A record the office
   added by hand (no portal status) is GrayCo's own. Only approved subs are offered in any invite picker / suggestion / search. */
function crmSubApproved(r){ const st = low(r && r.portal && r.portal.status); return !st || st === 'approved'; }
/* patch BIDCONTACT: who a sub calls / e-mails about a job while it is bid — its estimator (the job's contacts, else the estimator's staff
   profile + CRM people list phone), else GrayCo's office; never the PM. null once the job is won (the PM is the contact then). */
async function bidContactFor(job, ctx){
  if (!job || pmShown(job)) return null;
  return subPlanContact(job, ctx || {});   /* patch SUBPLANS: the whole person by ROLE (was the phone only) — an Owner / Admin estimator → the office line */
}
/* ── patch SUBPLANS (owner 12/10: "I just had a sub call me about plans. I don't want that to happen as the admin even if I'm PM. He should
   call the estimator, or he can request plans if there are no plans.") — _lib/subplans.js. What a sub sees as the contact for plans / bid /
   scope: the job's estimator, else the bid's (the CRM lead's) estimator; never a person whose ROLE is Owner / Admin / Executive (as the
   estimator, as the PM — even when that admin IS the job's PM — or as the poster); nobody left → the office's main line. */
function SPL(){ return require('./_lib/subplans.js'); }
const SP_OFFICE = { role: 'office', name: 'GrayCo office', phone: OFFICE_PHONE, email: OFFICE };
async function spCtx(ctx){
  ctx = ctx || {};
  if (ctx.sp) return ctx.sp;
  const [st, crm] = await Promise.all([staffList().catch(function(){ return []; }), kvRead(['users', 'leads', 'projects']).catch(function(){ return {}; })]);
  let hid = function(){ return false; }; try { hid = await phoneHidden(ctx); } catch (e) {}
  const users = arr(crm.users), offi = Object.keys(KNOWN_STAFF).concat([OFFICE, low(process.env.SUBPORTAL_NOTIFY)]).filter(Boolean);
  const bt = SPL().bossTest({ staff: st, users: users, owners: (process.env.OWNER_EMAILS || '').split(','), officeEmails: offi });
  if (!ctx.spIds && ctx.staffIdEmail) ctx.spIds = ctx.staffIdEmail;
  if (!ctx.spIds) { const m = {}; try { (await listRows([eq('collection', 'users')])).forEach(function(r){ if (r && r.data && r.data.role === 'admin') m[s(r.data.id || r.id)] = low(r.data.email || r.email); }); } catch (e) {}
    (await pickPeople(st)).all.forEach(function(x){ if (!m[staffId(x.email)]) m[staffId(x.email)] = x.email; }); ctx.spIds = m; }   /* patch PICKROLES */
  const ids = ctx.spIds;
  ctx.sp = { users: users, leads: arr(crm.leads), projects: arr(crm.projects), officeEmails: offi, idEmail: function(id){ return s(ids[s(id)]); },
    isBoss: function(p){ p = p && typeof p === 'object' ? p : { email: p }; return bt(p) || (!!low(p.email) && hid(low(p.email))); } };
  return ctx.sp;
}
async function subPlanContact(job, ctx){
  job = job || {};
  const sp = await spCtx(ctx);
  const lead = s(job.crmLeadId) ? sp.leads.find(function(l){ return l && s(l.id) === s(job.crmLeadId); }) || null : null;
  const project = s(job.crmProjectId) ? sp.projects.find(function(p){ return p && s(p.id) === s(job.crmProjectId); }) || null : null;
  return SPL().pick(SPL().estimatorCands({ job: job, lead: lead, project: project, idEmail: sp.idEmail }), { users: sp.users, isBoss: sp.isBoss, phoneOf: crmPhone, officeEmails: sp.officeEmails, office: SP_OFFICE });
}
/* a sub's view of a job's PM / estimator: an Owner / Admin / Executive (by role) is taken off entirely — name, e-mail, phone, id — and the
   view gets planContact (who to ask about plans / bid / scope); the office line → contactOffice */
async function subPlanGate(v, ctx){
  if (!v || typeof v !== 'object') return v;
  const sp = await spCtx(ctx), o = Object.assign({}, v), c = (o.contacts && typeof o.contacts === 'object') ? Object.assign({}, o.contacts) : null;
  const pmB = [o.pmEmail, c && c.pmEmail, sp.idEmail(o.pmId)].some(function(e){ return okEmail(low(e)) && sp.isBoss({ email: low(e) }); }) || [o.pmName, c && c.pmName].some(function(n){ return !!s(n) && sp.isBoss({ name: s(n) }); });
  const plan = await subPlanContact(v, ctx);
  if (pmB) { delete o.pmId; delete o.pmEmail; delete o.pmName; delete o.pmPending; delete o._pmName; if (c) { delete c.pmName; delete c.pmEmail; delete c.pmPhone; } }
  const esB = [o.estimatorEmail, c && c.estEmail, sp.idEmail(o.estimatorId)].some(function(e){ return okEmail(low(e)) && sp.isBoss({ email: low(e) }); }) || (!!c && !!s(c.estName) && sp.isBoss({ name: s(c.estName) }));
  if (esB) { delete o.estimatorId; delete o.estimatorEmail; delete o.estimatorName; delete o._estAuto; if (c) { delete c.estName; delete c.estEmail; delete c.estPhone; } }
  [['postedBy', 'postedByName'], ['createdBy', 'createdByName'], ['publishedBy', ''], ['openedBy', ''], ['personOpenedBy', ''], ['madePublicBy', '']].forEach(function(k){   /* who posted it: not an Owner / Admin either */
    if ((okEmail(low(o[k[0]])) && sp.isBoss({ email: low(o[k[0]]) })) || (k[1] && s(o[k[1]]) && sp.isBoss({ name: s(o[k[1]]) }))) { delete o[k[0]]; if (k[1]) delete o[k[1]]; } });
  if (c) o.contacts = c;
  o.planContact = plan;
  if (plan.role === 'office') o.contactOffice = true;
  return o;
}
/* patch FAVPHONE: an invitation's "Questions while you bid?" line — the estimator's phone only to a ⭐ Preferred sub (the office line stays) */
async function fpContact(c, email, job){ if (!c || c.role === 'office' || !c.phone) return c; return (await viewerPreferred({ emails: [low(email)] }, {}, job ? BKD().kindOf(job) : undefined)) ? c : Object.assign({}, c, { phone: '' }); }   /* patch BIDKINDS: the job's group */
function bidContactLine(c, es){
  if (!c) return '';
  const bits = [c.phone, c.email].filter(Boolean).map(esc).join(' · ');
  return c.role === 'office' ? (es ? '¿Preguntas mientras oferta? Llame o escriba a la oficina de GrayCo: ' : 'Questions while you bid? Call or e-mail the GrayCo office: ') + bits + '.'
    : (es ? '¿Preguntas mientras oferta? Llame o escriba al estimador, <b>' : 'Questions while you bid? Call or e-mail the estimator, <b>') + esc(c.name) + '</b>' + (bits ? ': ' + bits : '') + '.';
}
async function crmSubs(){
  const data = await crmData();
  let sbk = null; try { sbk = await SBK().matcher(); } catch (e) { sbk = null; }   /* patch SUBBLOCK: a ⛔ blocked sub reads as ⛔ Do not use (never offered) */
  /* patch AUTO7: each sub's scorecard (0–100 + a letter) — the best first when picking who gets the bid package */
  let more = {}; try { more = await kvRead(['schedule', 'punch', 'gc_warranty_tickets', 'gc_sub_ratings']); } catch (e) {}
  let fv = null; try { fv = await require('./_lib/subfav.js').flagger(); } catch (e) { fv = null; }   /* patch SUGGESTINV: ⭐ favorites (the ⭐ Preferred flag) starred on the bid site / a suggested row count at once */
  let fvR = null; try { fvR = await require('./_lib/subfav.js').flagger('residential'); } catch (e) { fvR = null; }   /* patch BIDKINDS: 🏠 Residential preferred (flagRes) */
  const FA = require('./_lib/fa-core.js');
  return crmSubList(data).filter(function(r){ return s(r.id); }).map(function(r){
    let sc = null; try { sc = FA.subScore(r, { schedule: more.schedule, punch: more.punch, tickets: more.gc_warranty_tickets, ratings: more.gc_sub_ratings }); } catch (e) {}
    return { id: s(r.id), name: s(r.name || r.company), company: s(r.company), email: low(r.email), phone: s(r.phone), trade: s(r.trade || r.cat), score: sc ? sc.score : null, grade: sc ? sc.letter : '', flag: sbk && [r.email, r.contactEmail].some(function(x){ return !!sbk(x); }) ? 'dnu' : (fv ? fv(r.subFlag, { id: r.id, email: r.email, contactEmail: r.contactEmail, subFlagAt: r.subFlagAt }) : /^(preferred|dnu)$/.test(low(r.subFlag)) ? low(r.subFlag) : ''), favAt: s(r.subFlagAt) || undefined, flagRes: fvR && !(sbk && [r.email, r.contactEmail].some(function(x){ return !!sbk(x); })) && fvR(r.subFlag, { id: r.id, email: r.email, contactEmail: r.contactEmail }) === 'preferred' ? 'preferred' : undefined, subBlocked: sbk && [r.email, r.contactEmail].some(function(x){ return !!sbk(x); }) ? true : undefined, pending: crmSubApproved(r) ? undefined : (low(r.portal && r.portal.status) || 'pending') };   /* patch SUBAPPR */
  }).sort(function(a, b){ const fw = function(x){ return x.flag === 'preferred' ? 1 : x.flag === 'dnu' ? -1 : 0; };   /* patch DEPTH1: ⭐ Preferred first, ⛔ Do not use last */
    return fw(b) - fw(a) || (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || a.name.localeCompare(b.name); });
}
function ymd(v){
  if (!v) return '';
  const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const d = new Date(t); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}
function money(n){ return Math.round(num(n) * 100) / 100; }
function daysUntil(d){ const t = ymd(d); if (!t) return null; return Math.ceil((new Date(t + 'T12:00:00Z') - Date.now()) / 864e5); }

// Everything a subcontractor may see of their own work with GrayCo, from the CRM.
// Only once GrayCo has linked the portal account to the CRM record (Approved Subs → "CRM record"):
// sign-up e-mails are not verified, so a matching name or e-mail alone never opens anyone's pay.
function DOCVER(){ return require('../../docver-core.js'); }   /* patch PORTALDOCS */
async function myWork(profile){
  const data = await crmData();
  const subs = crmSubList(data);
  const crm = profile.crmSubId ? (subs.find(function(r){ return s(r.id) === s(profile.crmSubId); }) || null) : null;
  const how = 'linked';
  if (!crm) return { linked: false };

  const gone = deletedTest(data);
  const names = new Set([norm(crm.name), norm(crm.company)].filter(Boolean));
  const isMine = function(name, subId, email){ return (subId && s(subId) === s(crm.id)) || (name && names.has(norm(name))) || (!subId && !!email && okEmail(low(email)) && low(email) === low(crm.email)); };   /* patch SUBJOB: + a row with no id typed with the record's e-mail */
  const projects = arr(data.projects).filter(function(p){ return !gone('projects', p.id); });
  const projById = {}; projects.forEach(function(p){ projById[s(p.id)] = p; });
  const crmUsers = arr(data.users);
  let spc = null; try { spc = await spCtx({}); } catch (e) { spc = null; }   /* patch SUBPLANS */
  const pmOf = function(p){
    const n = s(p.pm || p.projectManager);
    const u = crmUsers.find(function(x){ return n && low(x.name) === low(n); }) || {};
    if (n && (!spc || spc.isBoss({ email: low(u.email), name: n }))) return Object.assign({}, SP_OFFICE);   /* patch SUBPLANS: an Owner / Admin PM (by role) → the office line */
    return { name: n, phone: crmPhone(u), email: low(u.email) };   /* STAFFPHONE */
  };

  // Jobs: the CRM job's subcontractor list (project.subs[]), plus scopes of work sent to this sub.
  const jobs = [];
  projects.forEach(function(p){
    arr(p.subs).filter(function(x){ return isMine(x.name, x.vendorId || x.subId, x.email) && !/^removed/i.test(s(x.status)) && !s(x.removedAt); }).forEach(function(x){   /* patch SUBJOBS: a Removed row leaves the list */
      jobs.push({ id: s(p.id) + ':' + s(x.id), pid: s(p.id), job: s(p.name),   /* patch SUBSCHED: pid → 📅 My schedule for this job (the portal) */
        address: s(p.address || p.jobAddress), po: s(p.autoPO || p.po),
        trade: s(x.trade), status: s(x.status) || 'Bidding', scope: s(x.scope).slice(0, 4000), amount: money(x.bidAmt),
        start: ymd(x.startDate), end: ymd(x.endDate), pm: pmOf(p), jobStatus: s(p.status || p.stage) });
      if (x.photoShare && typeof x.photoShare === 'object' && !s(x.photoShare.revokedAt)) jobs[jobs.length - 1]._ps = x.photoShare;   /* patch PHOTOSHARE */
    });
  });
  /* patch PHOTOSHARE (owner 12/17): a job awarded from 📷 Photos ("🏗 Award to a sub") carries the photos + notes GrayCo picked — the photos
     through the sub view's own rule + signer (sub-photos.js: not "Hidden from subs", signed links that run out in 1 hour), the notes cleaned
     again here (_lib/photoshare.js: never a price, an e-mail, the customer's name or the carrier). ↩ Take back archives the row → gone. */
  if (jobs.some(function(j){ return j._ps; })) {
    try {
      const PS = require('./_lib/photoshare.js'), SPH = require('./sub-photos.js')._core;
      const pk = await kvRead(['gc_photos']), recs = arr(pk.gc_photos), byId = {}; recs.forEach(function(r){ if (r && r.id) byId[s(r.id)] = r; });
      for (const j of jobs) {
        const ps = j._ps; delete j._ps; if (!ps) continue;
        const p = projById[j.pid]; if (!p) continue;
        const want = {}; (Array.isArray(ps.photoIds) ? ps.photoIds : []).forEach(function(id, i){ want[s(id)] = i + 1; });
        let list = []; try { list = await SPH.jobPhotos(Object.assign({}, data, { gc_photos: recs }), p, 'sub', null); } catch (e) { list = []; }
        const photos = list.filter(function(x){ return want[s(x.id)] && (/^cc_/.test(s(x.id)) || PS.photoOk(byId[s(x.id)], p.id)); })
          .sort(function(a, b){ return want[s(a.id)] - want[s(b.id)]; }).map(function(x){ return { t: x.t, f: x.f, at: s(x.at), tag: s(x.tag) }; });
        const notes = arr(ps.notes).map(function(n){ const t = PS.safeNote(n && n.text, p); return t ? { label: s(n.label).slice(0, 40), text: t } : null; }).filter(Boolean);
        j.shared = { via: 'photos', at: ymd(ps.at), place: PS.place(p), photos: photos, notes: notes };
        j.job = PS.title(p);   /* patch SUBNOCUST rule: the job by its address + scope, never the customer's name */
      }
    } catch (e) { jobs.forEach(function(j){ delete j._ps; }); }
  }
  try {   /* patch INSPECT2: each job's inspections that touch this sub's trade (all when no trade) — date, time, type, status only */
    const IN2 = require('./_lib/inspect2.js'), ist = (await kvRead([IN2.KEY]))[IN2.KEY], tday = new Date(Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    jobs.forEach(function(j){ const p = projById[j.pid]; j.inspections = p ? IN2.subView(ist, p, j.trade || s(crm.trade || crm.cat), tday) : []; });
  } catch (e) {}
  const scopes = arr(data.scopes).filter(function(sc){ return s(sc.subId) && s(sc.subId) === s(crm.id); }).map(function(sc){
    const p = projById[s(sc.pid)] || {};
    return { id: s(sc.id), job: s(sc.projectName || p.name), status: s(sc.status), sent: ymd(sc.sentDate), body: s(sc.body).slice(0, 6000) };
  });
  const agreements = [];
  projects.forEach(function(p){
    /* patch PORTALDOCS (owner 12/2): only THIS sub's agreements on the job (as before), then the rule (/docver-core.js): a newer one replaces
       an unsigned one (archived on the CRM job, not shown here); a signed one (the sub or GrayCo signed) stays and the new one is "v2 (new)" */
    const mineA = arr(p.subAgreements).filter(function(a){ return isMine(a.sub); });
    let dres = null; try { dres = DOCVER().resolve(mineA.map(function(a){ return Object.assign({}, a, { type: 'sub_agreement', subId: s(crm.id), uploadedAt: a.sentAt || a.createdAt }); })); } catch (e) { dres = null; }
    mineA.forEach(function(a){
      const inf = dres && dres.of(a.id);
      if (inf && inf.state === 'replaced') return;
      const sg = DOCVER().signOf(a);
      agreements.push({ id: s(a.id), job: s(p.name), amount: money(a.amount), scope: s(a.scope).slice(0, 3000),
        terms: s(a.terms).slice(0, 2000), date: ymd(a.createdAt),
        version: inf && inf.versioned ? inf.version : undefined, isNew: inf && inf.isNew ? true : undefined,
        signed: sg.signed ? (sg.at || true) : undefined,
        label: inf && inf.versioned ? DOCVER().portalTitle('Sub agreement', inf).replace(/^Sub agreement — /, '') : (sg.signed ? 'Signed' + (sg.at ? ' ' + DOCVER().fmt(sg.at) : '') : '') });
    });
  });

  // Pay: the sub invoices / bills GrayCo has on file for this sub.
  const seenInv = {}, payCal = require('./_lib/subinv.js').calOf(data), today = require('./_lib/memday.js').day();
  const invoices = arr(data.invs).concat(arr(data.invoices)).filter(function(iv){
    if (s(iv.type) !== 'sub' || gone('invs', iv.id)) return false;
    if (seenInv[s(iv.id)]) return false; seenInv[s(iv.id)] = 1;
    return isMine(iv.sub || iv.vendor || iv.company, iv.subId);
  }).map(function(iv){
    const st = low(iv.status) || 'received';
    const paid = st === 'paid' || iv.paid === true;
    const p = projById[s(iv.pid)] || {};
    let state, label;
    if (paid) { state = 'paid'; label = 'Paid'; }
    else if (['rejected', 'denied'].indexOf(st) > -1) { state = 'declined'; label = 'Not approved — call the office'; }
    else if (st === 'void') { state = 'void'; label = 'Voided'; }
    else if (st === 'approved' || st === 'ready' || iv.approved === true) { state = 'approved'; label = 'Approved — scheduled to pay'; }
    else { state = 'received'; label = 'Received — waiting for approval'; }
    return { id: s(iv.id), number: s(iv.invNum), job: s(p.name), po: s(iv.po || p.autoPO), desc: s(iv.desc).slice(0, 300),
      amount: money(iv.amt), received: ymd(iv.recvDate || iv.date), approved: ymd(iv.approvedDate || iv.approvedAt),
      payDate: state === 'approved' || state === 'received' ? require('./_lib/subinv.js').expectDate(iv, payCal, today, state === 'approved') : '', paidDate: paid ? ymd(iv.paidDate || iv.date) : '',
      checkNo: paid ? s(iv.checkNo) : '', state: state, label: label };
  }).filter(function(iv){ return iv.state !== 'void'; })
    .sort(function(a, b){ return (b.paidDate || b.received).localeCompare(a.paidDate || a.received); });

  const yr = ctYear();   /* patch YEARROLL: the Central year (the server clock is UTC — 6 PM Dec 31 is already next year there) */
  const sum = function(f){ return money(invoices.filter(f).reduce(function(t, x){ return t + x.amount; }, 0)); };
  const byYear = {};
  invoices.filter(function(x){ return x.state === 'paid' && x.paidDate; }).forEach(function(x){
    const y = x.paidDate.slice(0, 4); byYear[y] = money((byYear[y] || 0) + x.amount);
  });

  const ins = daysUntil(crm.insExp || crm.insuranceExp || crm.coiExpiration);
  const wc = daysUntil(crm.wcExp);
  const hasW9 = crm.w9 === true || !!s(crm.taxId || crm.ein);
  const taxId = s(crm.taxId || crm.ein).replace(/\D/g, '');
  return {
    linked: true, how: how,
    crm: { name: s(crm.name || crm.company), trade: s(crm.trade || crm.cat), email: low(crm.email), phone: s(crm.phone) },
    jobs: jobs, scopes: scopes, agreements: agreements, invoices: invoices,
    totals: {
      waitingApproval: sum(function(x){ return x.state === 'received'; }),
      approvedUnpaid: sum(function(x){ return x.state === 'approved'; }),
      paidThisYear: sum(function(x){ return x.state === 'paid' && x.paidDate.slice(0, 4) === String(yr); }),
      paidAllTime: sum(function(x){ return x.state === 'paid'; })
    },
    tax: { year: yr, paidByYear: byYear, threshold: 600, w9OnFile: hasW9, taxIdLast4: taxId ? taxId.slice(-4) : '' },
    compliance: {
      glExp: ymd(crm.insExp || crm.insuranceExp || crm.coiExpiration), glCarrier: s(crm.insCarrier), glDays: ins,
      wcExp: ymd(crm.wcExp), wcCarrier: s(crm.wcCarrier), wcExempt: !!crm.wcExempt, wcDays: wc,
      autoExp: ymd(crm.autoInsExp), autoCarrier: s(crm.autoInsCarrier),
      w9: hasW9, coi: !!crm.coi, subAgreement: !!crm.subAgreement, lienWaiver: !!crm.lien,
      // the same test the CRM uses before it pays: GL current, WC current (or exempt), W-9 on file
      okToPay: ins != null && ins > 0 && (!!crm.wcExempt || (wc != null && wc > 0)) && hasW9
    }
  };
}

/* ── a simple per-address rate limit for the public actions (per warm instance) ─ */
const hits = new Map();
function ipOf(event){ return s(gcHeader(event, 'x-nf-client-connection-ip') || gcHeader(event, 'x-forwarded-for').split(',')[0] || 'unknown'); }
function limited(ip, max){
  const now = Date.now(); let h = hits.get(ip);
  if (!h || now - h.at > 10 * 60e3) { h = { at: now, n: 0 }; hits.set(ip, h); }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n > max;
}

/* ═══ patch BIDSITE3 (owner 11/20) ═══════════════════════════════════════════════════════════════════════════════════
   B. 📧 Invite (a sub or a supplier) on a bid job → the invite e-mail goes out AT ONCE (no approval queue): "GrayCo invited you to bid:
      <project>" with their sign-in link (an account already) or their sign-up link (the invite token: approved on sign-up, linked to
      the job; ?as=supplier opens the supplier sign-up). Its switch: Admin → 📧 Bid site e-mails → Invite e-mail (on). */
/* patch INVONCE: who may approve through a manual invite on the bid site — the CRM's own rule (bid-hub canAward: an admin, an estimator, a PM
   on their own job), by role from gc_staff / the CRM people list, never a name */
async function invCanApprove(who, job){
  try {
    const r = await staffRolesOf(who, null), role = s(who.staff && who.staff.role);
    const admin = !!r.admin || require('./_lib/staff-role.js').isAdmin({ role: role, email: who.email }, s(process.env.LEAD_ADMINS));
    return !!(await require('./bid-hub.js')._test.canAward({ email: low(who.email), name: s(who.staff && who.staff.name), role: role, admin: admin, estimator: !!r.estimator }, job));
  } catch (e) { return false; }
}
async function inviteSend(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const jobId = s(body.jobId), jr = okId(jobId) ? await getRow('jobs', jobId) : null;
  if (!jr || isGone(jr.data)) throw Fail(404, 'No such bid job.');
  const emails = Array.from(new Set(arr([]).concat(Array.isArray(body.emails) ? body.emails : [body.email]).map(low).filter(okEmail))).slice(0, 100);
  if (!emails.length) throw Fail(400, 'Enter an e-mail address.');
  /* patch SUBBLOCK: a ⛔ blocked sub is never invited — refused with a message (a bulk invite skips them and says so) */
  if (isDraft(jr.data) || autoOpened(jr.data)) {   /* patch BPREADY: an invite would put this draft ON the portal → an admin's approval */
    const BR = require('./_lib/bidready.js'), g = await BR.mayOpen({ email: who.email, name: s(who.profile && who.profile.name) || who.email }, jr.data, { leadId: s(jr.data.crmLeadId), pid: s(jr.data.crmProjectId), inboxItem: s(jr.data.leadInbox && jr.data.leadInbox.id) }, BR.jobValues(jr.data));
    if (g) { const e = Fail(g.code, g.error); e.extra = g.toAdmin ? { toAdmin: g.toAdmin } : {}; throw e; } }
  let subBlocked = [];
  { const bl = await SBK().matcher(); subBlocked = emails.filter(function(e){ return !!bl(e); }).map(function(e){ return { email: e, hit: bl(e) }; });
    if (subBlocked.length) { const keep = emails.filter(function(e){ return !bl(e); }); if (!keep.length) { const ex = Fail(409, SBK().sayStaff(subBlocked)); ex.extra = { code: 'sub_blocked', blocked: subBlocked.map(function(x){ return x.email; }) }; throw ex; }
      emails.length = 0; keep.forEach(function(e){ emails.push(e); }); } }
  let skippedDnu = 0, skippedBlocked = 0;
  if (body.skipDnu) {   /* patch INVGROUPS: a bulk invite never reaches a ⛔ Do-not-use sub (a saved group could still hold one) */
    let dnu = {}; try { (await crmSubs()).forEach(function(c){ if (c.flag === 'dnu' && c.email) dnu[c.email] = 1; }); } catch (e) { dnu = {}; }
    const keep = emails.filter(function(e){ return !dnu[e]; }); skippedDnu = emails.length - keep.length; emails.length = 0; keep.forEach(function(e){ emails.push(e); });
    /* patch BIDINVITE2: a bulk / saved-group invite never reaches a permit office or a rental / service vendor (_lib/invitable.js) */
    const bl = await ivBlockedMap(); const keep2 = emails.filter(function(e){ return !bl(e); }); skippedBlocked = emails.length - keep2.length; emails.length = 0; keep2.forEach(function(e){ emails.push(e); });
    if (!emails.length) return { ok: true, invites: [], mailed: 0, skippedDnu: skippedDnu, skippedBlocked: skippedBlocked, mailOff: false };
  }
  /* patch TRADELIC: a sub with Electrical / HVAC / new-construction Plumbing and no license on file — a bulk / saved-group invite skips them
     for this job's licensed trades; one picked by hand is invited with a warning (nothing is sent to anyone about it) */
  let licSkipped = [], licWarn = [];
  try {
    const want = jobTrades(jr.data), HB = require('./bid-hub.js')._test, pool = await HB.subsList(jobId), by = {};
    pool.forEach(function(x){ if (x && x.email && !by[x.email]) by[x.email] = x; });
    const hit = function(x, list){ return !want.length || IV().tradeHit(list, want); };
    const keep = [];
    emails.forEach(function(e){ const x = by[e]; const need = x ? (Array.isArray(x.licNeeded) ? x.licNeeded : []) : [];
      if (!need.length || !hit(x, need.map(function(id){ return TRC().label(id, 'en'); }))) { keep.push(e); return; }
      const row = { email: e, company: s(x.company), trades: s(x.licNeededText) };
      if (body.skipDnu && want.length && !IV().tradeHit(HB.licFree(x).trades, want)) licSkipped.push(row); else { licWarn.push(row); keep.push(e); } });
    emails.length = 0; keep.forEach(function(e){ emails.push(e); });
    if (!emails.length) return { ok: true, invites: [], mailed: 0, skippedDnu: skippedDnu, skippedBlocked: skippedBlocked, mailOff: false, licSkipped: licSkipped, licSkippedMsg: '⚠ Not invited — no license on file: ' + licSkipped.map(function(x){ return (x.company || x.email) + ' (' + x.trades + ')'; }).join('; ') };
  } catch (e) { console.warn('[subportal] license check', e.message); }
  const asSup = s(body.as) === 'supplier';
  const coName = emails.length === 1 ? s(body.company).slice(0, 120) : '';   /* patch INVCO: the company name typed / picked on Invite subs */
  const BM = require('./_lib/bidmail.js'), sw = await BM.cfg();
  const have = {}; (await listRows([eq('collection', 'invites'), eq('job_id', jobId)])).forEach(function(r){ have[low(r.email)] = r.data; });
  const accts = {}; (await listRows([eq('collection', 'users')])).forEach(function(r){ const d = r.data || {}; if (d.role === 'sub' || d.role === 'supplier') accts[low(r.email)] = d; });
  const at = new Date().toISOString(), rows = [], out = [];
  let mailed = 0, queued = 0, sendsAt = '';
  /* patch INVONCE: approved only — a bulk / group invite never reaches a bid-site account that is pending / denied / archived; one typed by hand goes
     (marked manual; it does not approve them here) · one invite per sub per job: already sent → the trade is added, no second e-mail */
  const INO = require('./_lib/invonce.js'), onceTr = (Array.isArray(body.trades) ? body.trades : []).map(function(x){ return s(x).slice(0, 60); }).filter(Boolean).slice(0, 20);
  const notApproved = [], addedOnly = [], approveNow = []; let canApprove = null;
  for (let i = emails.length - 1; i >= 0; i--) { const st = INO.statusOf(accts[emails[i]] || null, null); if (st && body.skipDnu) { notApproved.push({ email: emails[i], status: st }); emails.splice(i, 1); } }
  for (const e of emails) {
    const acct = accts[e], sup = acct ? acct.role === 'supplier' : asSup;
    if (have[e] && !have[e].archivedAt && INO.sent(have[e]) && !body.resend) {   /* patch INVONCE */
      const inv0 = Object.assign({}, have[e]), all = INO.uniq(INO.invTrades(inv0).concat(onceTr)); if (all.length) inv0.trades = all;
      rows.push(rowFor('invites', inv0)); addedOnly.push({ email: e, trades: all }); out.push(pick(inv0, ['id', 'jobId', 'email', 'company', 'token', 'createdAt', 'createdBy', 'as', 'mailedAt', 'usedAt', 'usedBy', 'sendsAt', 'trades'])); continue;
    }
    const inv = Object.assign({}, have[e] || { id: 'i_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'), jobId: jobId, email: e, token: crypto.randomBytes(16).toString('hex'), createdAt: at, createdBy: who.email, via: 'bidsite' }, { as: sup ? 'supplier' : 'sub' }, coName ? { company: coName } : {});
    { const all = INO.uniq(INO.invTrades(inv).concat(onceTr)); if (all.length) inv.trades = all; if (!body.skipDnu) { inv.manual = true; inv.manualBy = who.email; } }   /* patch INVONCE */
    if (!body.skipDnu) {   /* patch INVONCE (owner: a manual invite is his approval override): an approver's hand-add approves — now (a pending / denied / archived account) or on sign-up (someone new); anyone else's stays pending */
      const st = acct ? INO.statusOf(acct, null) : '';
      if (canApprove === null) canApprove = await invCanApprove(who, jr.data);
      if (acct && st) { if (canApprove) approveNow.push({ acct: acct, was: st }); else inv.approveOnSignup = false; }
      else if (!acct) { if (canApprove) Object.assign(inv, { approveOnSignup: true, approvedBy: who.email, approvedByName: s(who.staff && who.staff.name) || s(who.profile && who.profile.name) || who.email }); else inv.approveOnSignup = false; }
      if (acct && st && canApprove) Object.assign(inv, { manualApproved: true, approvedBy: who.email });
    }
    if (sw.invite) {
      const link = acct ? PORTAL_ORIGIN + '/' : PORTAL_ORIGIN + '/?invite=' + inv.token + '&job=' + encodeURIComponent(jobId) + (sup ? '&as=supplier' : '');
      const m = BM.inviteMail(jr.data, link, !!(acct && acct.lang === 'es'), sup, !!acct, bidContactLine(await fpContact(await bidContactFor(jr.data), e, jr.data), !!(acct && acct.lang === 'es')));   /* patch BIDCONTACT · FAVPHONE: the phone only to a ⭐ Preferred sub */
      if (inv.trades && inv.trades.length) { const tl = INO.tradeLine(inv.trades, !!(acct && acct.lang === 'es')); m.html = m.html.replace(/(<\/p>)/, '$1<p><b>' + esc(tl) + '</b></p>'); }   /* patch INVONCE: their trades */
      let ok = false; try { ok = !!(await require('./_lib/bidinvite.js').sendMail(e, m, { jobId: jobId, lang: acct && acct.lang === 'es' ? 'es' : 'en', inv: inv, link: link, merge: INO.held(have[e]) })); } catch (x) { ok = false; }   /* patch SUBQUIET: a sub we picked → urgent (the gate) · patch INVITEHOLD: 6 PM – 7 AM → inv.sendsAt (goes 7:00 AM) */
      if (ok) { mailed++; inv.mailedAt = at; inv.mailedBy = who.email; } else if (inv.sendsAt) { queued++; sendsAt = inv.sendsAt; }
    }
    rows.push(rowFor('invites', inv)); out.push(pick(inv, ['id', 'jobId', 'email', 'company', 'token', 'createdAt', 'createdBy', 'as', 'mailedAt', 'usedAt', 'usedBy', 'sendsAt']));
  }
  if (isDraft(jr.data) || autoOpened(jr.data)) {   /* an invite opens a draft as PRIVATE (the CRM's invite does the same): only invited accounts see it (patch BIDAUTO: + a job the old automatic way opened — a person puts it on now) */
    await upsertRows([rowFor('jobs', Object.assign({}, jr.data, { draft: false, visibility: 'private', status: isDraft(jr.data) ? 'open' : jr.data.status, openedPrivateAt: jr.data.openedPrivateAt || at, openedBy: who.email, autoPrivate: false, personOpenedAt: jr.data.personOpenedAt || at, personOpenedBy: who.email, updatedAt: at }))], who.email);
  }
  await upsertRows(rows, who.email);
  /* patch INVONCE: the approver's hand-adds approved — "approved by <staff> via manual bid invite" on the account (+ its history) and the job's log */
  const approved = [];
  for (const x of approveNow) {
    const nm = s(who.staff && who.staff.name) || s(who.profile && who.profile.name) || who.email, stp = INO.approvalStamp(who.email, nm, jobId);
    const nx = Object.assign({}, x.acct, stp, { approvedHistory: arr(x.acct.approvedHistory).concat([{ at: stp.approvedAt, by: who.email, via: stp.approvedVia, was: x.was, jobId: jobId }]).slice(-20) });
    delete nx.archivedAt; delete nx.removedAt; if (nx.active === false) nx.active = true;
    try { await upsertRows([rowFor('users', nx)], who.email); approved.push(low(x.acct.email)); } catch (e) { console.warn('[subportal] manual approve', e.message); }
  }
  if (approved.length) { try { const j2 = (await getRow('jobs', jobId)) || jr; const lg = arr(j2.data.log).concat(approved.map(function(e){ return { at: new Date().toISOString(), by: who.email, what: '✅ ' + e + ' approved by ' + (s(who.staff && who.staff.name) || who.email) + ' via manual bid invite' }; })).slice(-200);
    await upsertRows([rowFor('jobs', Object.assign({}, j2.data, { log: lg }))], who.email); await PSUBS().mark('profile'); } catch (e) {} }
  return { ok: true, invites: out, mailed: mailed, queued: queued, sendsAt: sendsAt, mailOff: !sw.invite, approved: approved.length ? approved : undefined, addedOnly: addedOnly.length ? addedOnly : undefined, notApproved: notApproved.length ? notApproved : undefined,   /* patch INVONCE */ skippedDnu: skippedDnu, skippedBlocked: skippedBlocked, subBlocked: subBlocked.map(function(x){ return x.email; }), subBlockedMsg: SBK().sayStaff(subBlocked) || undefined,
    licSkipped: licSkipped.length ? licSkipped : undefined, licSkippedMsg: licSkipped.length ? '⚠ Not invited — no license on file: ' + licSkipped.map(function(x){ return (x.company || x.email) + ' (' + x.trades + ')'; }).join('; ') : undefined,
    licWarn: licWarn.length ? licWarn : undefined, licWarnMsg: licWarn.length ? require('./bid-hub.js')._test.licWarnText(licWarn) : undefined };   /* patch TRADELIC */
}
/* ═══ patch BIDINVITE2 (owner 12/4: a town permit office, two dumpster-rental companies and a drywall sub were invited to an HVAC / plumbing
   job — "none of these should be here"):
   · ivBlockedMap() → e-mail → '' | 'gov' | 'rental' from the CRM record (its type / category first), the bid-site account, else the e-mail
   · invite-archive {id}: ✕ on the job's invite list — the invite is ARCHIVED (archivedAt / archivedBy / archivedWhy; rowFor moves it off the
     job's and the e-mail's columns, so the link, the sub's view of a private job and the reminders stop) — the record is kept, never purged
   · invite-clean {jobId, dry}: 🧹 "Remove invites that don't match this job's trades" — a permit office / rental vendor, a ⛔ Do-not-use sub,
     or a sub whose trades on file are none of the job's trades (whole trades, _lib/invitable.js). Kept: anyone who bid / quoted on the job,
     anyone with no trade on file (it says how many). dry → the list only; otherwise each is archived and the job's log says so. */
function IV(){ return require('./_lib/invitable.js'); }
async function ivPeople(){
  const data = await crmData(), raw = {}; crmSubList(data).forEach(function(r){ if (s(r.id)) raw[s(r.id)] = r; });
  const by = {};
  (await crmSubs()).forEach(function(c){ if (!okEmail(c.email)) return; const r = raw[c.id] || {}; const o = by[c.email] || (by[c.email] = { email: c.email, recs: [], trades: [], flag: '', name: '' });
    o.recs.push(Object.assign({}, r, { email: c.email, name: c.name, company: c.company, trade: c.trade })); o.name = o.name || c.company || c.name; if (c.flag === 'dnu' || (c.flag && !o.flag)) o.flag = c.flag;
    (Array.isArray(r.trades) ? r.trades : []).concat(s(c.trade).split(/\s*[,;\/]\s*/)).map(s).filter(Boolean).forEach(function(t){ o.trades.push(t); }); });
  (await listRows([eq('collection', 'users')])).forEach(function(x){ const d = x.data || {}; const e = low(d.email); if (!okEmail(e) || !(d.role === 'sub' || d.role === 'supplier')) return;
    const o = by[e] || (by[e] = { email: e, recs: [], trades: [], flag: '', name: '' }); o.recs.push({ email: e, name: d.name, company: d.company, dbaName: d.dbaName, trades: arr(d.trades) }); o.name = o.name || s(d.company || d.name);
    arr(d.trades).map(s).filter(Boolean).forEach(function(t){ o.trades.push(t); }); });
  return by;
}
async function ivBlockedMap(){
  let by = {}; try { by = await ivPeople(); } catch (e) { by = {}; }
  return function(e){ e = low(e); const o = by[e]; let why = ''; (o ? o.recs : []).some(function(r){ why = IV().blocked(r); return !!why; }); return why || IV().blocked({ email: e }); };
}
async function inviteArchive(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const id = s(body.id), r = okId(id) ? await getRow('invites', id) : null;
  if (!r || !r.data) throw Fail(404, 'No such invite.');
  const inv = Object.assign({}, r.data);
  if (!inv.archivedAt) { Object.assign(inv, { archivedAt: new Date().toISOString(), archivedBy: who.email, archivedWhy: s(body.why).slice(0, 120) || 'removed' }); await upsertRows([rowFor('invites', inv)], who.email); }
  return { ok: true, invite: pick(inv, ['id', 'jobId', 'email', 'company', 'createdAt', 'as', 'mailedAt', 'usedAt', 'archivedAt', 'archivedBy', 'archivedWhy']) };
}
/* patch INVONCE: ✅ Approve on the bid site's "Not approved (N)" invite group — the sub's bid-site account approved (who / when / how logged),
   the invite's link works again. GrayCo staff (the bid site's admins — the people who approve sign-ups there). */
async function inviteApprove(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const id = s(body.id), r = okId(id) ? await getRow('invites', id) : null;
  if (!r || !r.data || r.data.archivedAt) throw Fail(404, 'No such invite.');
  const ar = (await listRows([eq('collection', 'users'), eq('email', low(r.data.email))]))[0];
  if (!ar || !ar.data) throw Fail(404, 'That e-mail has no bid-site account yet — the invite link makes one.');
  const was = require('./_lib/invonce.js').statusOf(ar.data, null);
  if (!was) return { ok: true, already: true };
  const stp = require('./_lib/invonce.js').approvalStamp(who.email, s(who.profile && who.profile.name), r.data.jobId);
  stp.approvedVia = 'bid invite list'; stp.approvedNote = 'approved by ' + (s(who.profile && who.profile.name) || who.email) + ' from the bid invite list';
  const nx = Object.assign({}, ar.data, stp, { approvedHistory: arr(ar.data.approvedHistory).concat([{ at: stp.approvedAt, by: who.email, via: stp.approvedVia, was: was, jobId: s(r.data.jobId) }]).slice(-20) });
  delete nx.archivedAt; delete nx.removedAt; if (nx.active === false) nx.active = true;
  await upsertRows([rowFor('users', nx)], who.email);
  try { await PSUBS().mark('profile'); } catch (e) {}
  return { ok: true, approved: low(r.data.email), was: was };
}
/* patch INVITEHOLD: ⏰ "Send now" on an invite waiting for 7:00 AM (6 PM – 7 AM Central the invite e-mail waits — _lib/subnotify.js) */
async function inviteSendNow(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const id = s(body.id), r = okId(id) ? await getRow('invites', id) : null;
  if (!r || !r.data || r.data.archivedAt) throw Fail(404, 'No such invite.');
  const x = await require('./_lib/subnotify.js').sendNow({ inviteId: id });
  if (!x.ok && !x.none) throw Fail(409, x.error || 'It did not go out.');
  const now = await getRow('invites', id), inv = (now && now.data) || r.data;
  return { ok: true, sent: !!(x.mailed || x.texted), already: !!x.none, invite: pick(inv, ['id', 'jobId', 'email', 'company', 'createdAt', 'as', 'mailedAt', 'usedAt', 'sendsAt', 'sendsWhy', 'mailCancelled']) };
}
async function inviteClean(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const jr = okId(s(body.jobId)) ? await getRow('jobs', s(body.jobId)) : null;
  if (!jr || !jr.data) throw Fail(404, 'No such bid job.');
  const job = Object.assign({}, jr.data), want = jobTrades(job);
  const [invs, bids, mqs, by] = await Promise.all([listRows([eq('collection', 'invites'), eq('job_id', s(job.id))]), listRows([eq('collection', 'bids'), eq('job_id', s(job.id))]).catch(function(){ return []; }),
    listRows([eq('collection', 'mquotes'), eq('job_id', s(job.id))]).catch(function(){ return []; }), ivPeople()]);
  const bidBy = {}; bids.concat(mqs).forEach(function(x){ const d = x.data || {}; [d.userEmail, d.contactEmail, d.email].forEach(function(e){ if (okEmail(low(e))) bidBy[low(e)] = 1; }); });
  const drop = [], noTrade = [];
  invs.forEach(function(x){ const d = x.data || {}, e = low(d.email); if (!e || d.archivedAt || bidBy[e]) return;
    const o = by[e]; let why = ''; (o ? o.recs : []).some(function(r){ why = IV().blocked(r); return !!why; }); why = why || IV().blocked({ email: e, company: d.company });
    if (!why && o && o.flag === 'dnu') why = 'dnu';
    if (!why && want.length) { if (!o || !o.trades.length) { noTrade.push(e); return; } if (!IV().tradeHit(o.trades, want)) why = 'trade'; }
    if (why) drop.push({ id: s(d.id), email: e, company: s(d.company) || s(o && o.name), why: why, trades: o ? Array.from(new Set(o.trades)).slice(0, 6) : [] }); });
  const say = { gov: 'permit / government office', rental: 'rental / service vendor', dnu: '⛔ Do not use', trade: 'not this job\'s trades' };
  if (body.dry || !drop.length) return { ok: true, dry: !!body.dry, jobTrades: want, remove: drop.map(function(x){ return Object.assign({}, x, { whyText: say[x.why] }); }), removed: 0, keptNoTrade: noTrade.length };
  const at = new Date().toISOString(), byId = {}; invs.forEach(function(x){ byId[s(x.data && x.data.id)] = x.data; });
  const rows = drop.map(function(x){ return rowFor('invites', Object.assign({}, byId[x.id], { archivedAt: at, archivedBy: who.email, archivedWhy: 'cleanup: ' + say[x.why] })); });
  job.log = arr(job.log).concat([{ at: at, by: s(who.profile && who.profile.name) || who.email, what: ('🧹 Removed ' + drop.length + ' invite' + (drop.length === 1 ? '' : 's') + ' that did not match this job\'s trades (' + (want.join(', ') || 'none set') + '): ' + drop.map(function(x){ return (x.company || x.email) + ' — ' + say[x.why]; }).join('; ')).slice(0, 300) }]).slice(-300);
  job.updatedAt = at; rows.push(rowFor('jobs', job));
  await upsertRows(rows, who.email);
  return { ok: true, dry: false, jobTrades: want, remove: drop.map(function(x){ return Object.assign({}, x, { whyText: say[x.why] }); }), removed: drop.length, keptNoTrade: noTrade.length };
}
/* ═══ patch SUGGESTINV: 📨 Suggested invites on the bid site's staff job page — the CRM's own list (bid-hub suggestFor: the invite picker's
   rows, trade + service area + license + not invited, ranked by past bids / awards). Who: bid-site staff whose role invites subs — an admin /
   Owner, an Executive, the office, an estimator, a PM or an APM (by role, never a name), or this job's PM. Read only: nothing is sent here. */
async function sgMay(who, job){
  if (!who || !who.isAdmin) return false;
  const pr = await bmRole(who, job); if (pr.can) return true;
  let txt = low(who.staff && who.staff.role);
  try { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=profile,role,admin_tier&email=eq.' + encodeURIComponent(who.email), { headers: H() });
    if (r.ok) arr(await r.json()).forEach(function(row){ txt += ' ' + low(row.profile) + ' ' + low(row.role) + ' ' + low(row.admin_tier); }); } catch (e) {}
  try { const u = (await crmUsers()).find(function(x){ return x && low(x.email) === who.email && x.active !== false; }); if (u) txt += ' ' + low(u.role) + ' ' + low(u.profile) + ' ' + low(u.title); } catch (e) {}
  return require('./_lib/suggestinv.js').mayRole(txt);
}
/* patch SUBGROUPS2: 👥 Sub groups (the bid site's staff side) — an Admin / Owner, an estimator or the office (by ROLE: gc_staff + the CRM people
   list, never a name); the auto-invite switches: an Admin / Owner. Everything else is _lib/subgroups.js. */
async function sgRole(who){
  if (!who || !who.isAdmin) return { edit: false, admin: false };
  let txt = low(who.staff && who.staff.role);
  try { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=profile,role,admin_tier&email=eq.' + encodeURIComponent(who.email), { headers: H() });
    if (r.ok) arr(await r.json()).forEach(function(row){ txt += ' ' + low(row.profile) + ' ' + low(row.role) + ' ' + low(row.admin_tier); }); } catch (e) {}
  try { const u = (await crmUsers()).find(function(x){ return x && low(x.email) === who.email && x.active !== false; }); if (u) txt += ' ' + low(u.role) + ' ' + low(u.profile) + ' ' + low(u.title); } catch (e) {}
  return require('./_lib/subgroups.js').roleOf(txt);
}
async function subGroupsAct(who, body){
  if (!who || !who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const r = await sgRole(who);
  const out = await require('./_lib/subgroups.js').act({ email: low(who.email), name: s(who.profile && who.profile.name), edit: r.edit, admin: r.admin }, body || {});
  if (out && out.code) throw Fail(out.code, out.error);
  return out;
}
/* ⭐ star / unstar a favorite sub (the CRM's ⭐ Preferred flag) — same roles as the suggestions; bid-hub subStar does it (and logs who / when) */
async function subStar(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  if (!(await sgMay(who, null))) throw Fail(403, 'Only an admin, an Executive, the office, an estimator, a PM or an APM stars a favorite sub.');
  const r = await require('./bid-hub.js')._test.subStar({ email: low(who.email), name: s(who.profile && who.profile.name) }, { group: BKD().kindOf({ projectType: body.group }), crmId: s(body.crmId), email: low(body.email), company: s(body.company), on: body.on !== false });
  if (r.code) throw Fail(r.code, r.error);
  return r;
}
/* the ⭐ list for the bid site's approved subs (e-mail / CRM id → on) */
async function subFavs(who){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const FV = require('./_lib/subfav.js'); const canStar = await sgMay(who, null);
  let all = []; try { all = await crmSubs(); } catch (e) {}
  const crm = all.filter(function(c){ return c.flag === 'preferred'; }).map(function(c){ return { crmId: c.id, email: c.email }; });
  const crmR = all.filter(function(c){ return c.flagRes === 'preferred'; }).map(function(c){ return { crmId: c.id, email: c.email }; });   /* patch BIDKINDS: 🏠 Residential preferred */
  const own = function(l){ return l.filter(function(f){ return f.on && !f.crmId; }).map(function(f){ return { crmId: '', email: f.email }; }); };
  return { ok: true, canStar: canStar, favs: crm.concat(own(await FV.list())), favsRes: crmR.concat(own(await FV.list('residential'))) };
}
async function inviteSuggest(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const job = await bmJob(body.jobId);
  if (!(await sgMay(who, job))) throw Fail(403, 'Only an admin, an Executive, the office, an estimator, a PM or an APM sees the suggested invites.');
  const r = await require('./bid-hub.js')._test.suggestFor(s(job.id));
  if (r.code) throw Fail(r.code, r.error);
  return r;
}
/* ═══ patch INVITEPICK (owner 12/3 "invite subs i should be able to type companies here or names of companies pms sub names etc"): the bid
   site's ✉ Invite subs search — the same CRM Subs list as MANUALBID's "sub not listed" picker (crmSubs: ⭐ first, ⛔ Do-not-use dropped here),
   plus each sub's people (the main contact, the rep, contacts[] — a company's PM / estimator / office) with their e-mail, and the e-mails
   already on this job (a bid in). Staff who may work the job only: an admin, an estimator, the office or this job's PM (bmRole, by role,
   never a name). Read only — nothing is sent or saved here; invites still go one by one through invite-send on a person's tap. */
function ipPeople(r){
  const out = [], seen = {};
  const add = function(name, email, role){ const e = low(email); name = s(name).slice(0, 80); if (!okEmail(e)) { if (name && !out.some(function(x){ return !x.email && low(x.name) === low(name); })) out.push({ name: name, email: '', role: s(role).slice(0, 40) }); return; }
    if (seen[e]) { const o = out.find(function(x){ return x.email === e; }); if (o && !o.name && name) o.name = name; return; } seen[e] = 1; out.push({ name: name, email: e, role: s(role).slice(0, 40) }); };
  add(r.contact || r.contactName, r.email, r.contactTitle);
  add(r.contactName && r.contact !== r.contactName ? r.contactName : '', r.contactEmail, '');
  add(r.rep, r.repEmail, r.rep || r.repEmail ? 'rep' : '');
  arr(r.contacts).forEach(function(c){ if (c && typeof c === 'object') add(c.name, c.email, c.role || c.title); });
  /* a name-only row is kept only when nobody at the company has an e-mail (it is "📵 no e-mail — add one") */
  const withMail = out.filter(function(x){ return x.email; });
  return (withMail.length ? withMail.concat(out.filter(function(x){ return !x.email && x.name && !withMail.some(function(y){ return low(y.name) === low(x.name); }); })) : out).slice(0, 25);
}
function SMx(){ return require('../../sub-match.js'); }
/* patch INVONCE: who may never be offered in an invite list — an e-mail of a bid-site account that is not approved (pending / denied /
   archived), a supplier's account under a sub, a GrayCo employee (the staff list or a grayco-cs.com address); other = account e-mail → its CRM sub id */
async function ivApproved(){
  const bad = {}, other = {};
  try { (await listRows([eq('collection', 'users')])).forEach(function(r){ const d = r.data || {}, e = low(d.email); if (!okEmail(e)) return;
    if (d.role === 'admin') { bad[e] = 'staff'; return; }
    if (/^(sub|supplier)$/.test(s(d.role))) { const st = require('./_lib/invonce.js').statusOf(d, null); if (st) bad[e] = st; if (s(d.crmSubId)) other[e] = s(d.crmSubId); } }); } catch (e) {}
  try { (await staffList()).forEach(function(x){ if (okEmail(low(x.email))) bad[low(x.email)] = 'staff'; }); } catch (e) {}
  return { bad: function(e){ e = low(e); return !!e && (!!bad[e] || /@grayco-cs\.com$/.test(e)); }, other: other };
}
async function invitePickDir(who, body){
  const job = await bmJob(body.jobId), pr = await bmRole(who, job);
  if (!pr.can) throw Fail(403, 'Only an admin, an estimator, the office or this job\'s PM can search the sub list — type the e-mail instead.');
  const data = await crmData(), raw = {}; crmSubList(data).forEach(function(r){ if (s(r.id)) raw[s(r.id)] = r; });
  const ivx = await ivApproved();   /* patch INVONCE: pending / denied / archived sign-ups and GrayCo staff never offered */
  const subs = (await crmSubs()).filter(function(c){ return !ivx.bad(c.email) && c.flag !== 'dnu' && !c.pending && !IV().blocked(Object.assign({}, raw[c.id] || {}, { email: c.email, name: c.name, company: c.company, trade: c.trade })); }).map(function(c){   /* patch BIDINVITE2: no permit office / rental vendor */
    const r = raw[c.id] || {}, tr = (Array.isArray(r.trades) ? r.trades : []).map(s).filter(Boolean);
    const pa = r.portal && typeof r.portal === 'object' ? r.portal : {};   /* patch SUBTRADES: 📍 their service area vs where the job is (rank / flag — nobody is dropped) */
    let area = 'unknown'; try { area = TRC().areaFit(job, { serviceArea: s(r.serviceArea || r.area || pa.serviceArea), serviceAreas: sa(pa.serviceAreas) }, TRV()._vc()); } catch (e) {}
    const ppl = ipPeople(r).filter(function(p){ return !p.email || (!ivx.bad(p.email) && !(ivx.other[p.email] && ivx.other[p.email] !== s(c.id))); }).map(function(p){ return p.email && SMx().contactForeign && SMx().contactForeign(r, p.email) ? Object.assign({}, p, { foreign: true }) : p; });   /* patch INVONCE: only this company's own approved people; "Contact may not belong to this company" */
    return { id: c.id, name: c.name, company: c.company, trade: c.trade, trades: tr.length ? tr.slice(0, 12) : c.trade ? [c.trade] : [], flag: c.flag, flagRes: c.flagRes, email: c.email, contacts: ppl, area: area };   /* patch BIDKINDS: + flagRes */
  }).filter(function(x){ return !ivx.bad(x.email) || x.contacts.some(function(p){ return p.email; }); }).sort(function(a, b){ const o = { 'in': 0, unknown: 1, out: 2 }; return o[a.area] - o[b.area]; });
  const onJob = {};
  (await listRows([eq('collection', 'bids'), eq('job_id', s(job.id))])).forEach(function(x){ const d = x.data || {}; if (bmGone(d)) return; [d.userEmail, d.contactEmail].forEach(function(e){ if (okEmail(low(e))) onJob[low(e)] = 1; }); });
  return { ok: true, subs: subs, onJob: Object.keys(onJob), role: pr.role };
}
/* C. Admin → 📧 Bid site e-mails: the switches */
async function bidmailCfg(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const BM = require('./_lib/bidmail.js');
  if (s(body.op) === 'set') return { ok: true, switches: await BM.save(body.switches, who.email), list: BM.LIST };
  return { ok: true, switches: await BM.cfg(), list: BM.LIST };
}
/* ═══ patch INVGROUPS (owner 11/23 "invite all subs, or recent invitees too, or if I have a special group of who I usually invite let them be
   group 1"): the admin's saved invite groups on the bid site's ✉️ Invite Subs — one settings row (sp_rows "settings/invite_groups", like
   settings/bidmail) so every admin and device sees the same groups. Members by e-mail (+ name / company). Deleting ARCHIVES a group (kept
   with archivedAt/archivedBy, never purged). Nothing is sent from here: the invites still go only through invite-send on the admin's click. */
const IG_ROW = 'invite_groups', IG_MAX = 60, IG_MAX_MEMBERS = 600;
function igMember(m){ m = m || {}; const e = low(m.email); if (!okEmail(e)) return null; return { email: e, name: s(m.name).slice(0, 120), company: s(m.company).slice(0, 120) }; }
function igView(g){ return pick(g, ['id', 'name', 'members', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'archivedAt', 'archivedBy']); }
async function igRead(){ const r = await getRow('settings', IG_ROW); const d = (r && r.data) || {}; return Array.isArray(d.groups) ? d.groups.filter(function(g){ return g && s(g.id); }) : []; }
async function inviteGroups(who, body){
  if (!who.isAdmin) throw Fail(403, 'GrayCo staff only.');
  const op = s(body.op) || 'get';
  let groups = await igRead();
  const out = function(){ return { ok: true, groups: groups.filter(function(g){ return !g.archivedAt; }).map(igView), archived: groups.filter(function(g){ return g.archivedAt; }).length }; };
  if (op === 'get') return out();
  const at = new Date().toISOString();
  if (op === 'save') {
    const g = body.group || {}, id = s(g.id);
    const seen = {}, members = (Array.isArray(g.members) ? g.members : []).map(igMember).filter(function(m){ return m && !seen[m.email] && (seen[m.email] = 1); }).slice(0, IG_MAX_MEMBERS);
    const name = s(g.name).replace(/\s+/g, ' ').slice(0, 60);
    if (!name) throw Fail(400, 'Give the group a name.');
    const old = id ? groups.filter(function(x){ return x.id === id && !x.archivedAt; })[0] : null;
    if (id && !old) throw Fail(404, 'That group was deleted.');
    if (!old && groups.filter(function(x){ return !x.archivedAt; }).length >= IG_MAX) throw Fail(400, 'Too many groups — delete one first.');
    const rec = old ? Object.assign({}, old, { name: name, members: members, updatedAt: at, updatedBy: who.email })
      : { id: 'g_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), name: name, members: members, createdAt: at, createdBy: who.email, updatedAt: at, updatedBy: who.email };
    groups = old ? groups.map(function(x){ return x.id === old.id ? rec : x; }) : groups.concat([rec]);
  } else if (op === 'archive') {
    const id = s(body.id); if (!groups.some(function(x){ return x.id === id && !x.archivedAt; })) throw Fail(404, 'No such group.');
    groups = groups.map(function(x){ return x.id === id ? Object.assign({}, x, { archivedAt: at, archivedBy: who.email }) : x; });
  } else throw Fail(400, 'Unknown op.');
  await upsertRows([{ collection: 'settings', id: IG_ROW, data: { id: IG_ROW, groups: groups, updatedAt: at, updatedBy: who.email } }], who.email);
  return out();
}
/* F. "Request more materials" (a sub on a job they bid on / may bid on, or an awarded job): item, quantity, reason → an approval card for
   the job's PM in the CRM (✅ Approvals, bid-hub ?matreqs). Approve → a line on the job's supplier PO draft (gc_supplier_pos, never sent
   by itself); Decline with a note → the sub sees the answer here. Never a price; no customer contact. */
const MR_MAX_OPEN = 30;
function mrView(d){ return pick(d, ['id', 'jobId', 'item', 'qty', 'unit', 'reason', 'status', 'answer', 'at', 'decidedAt', 'poNo']); }
async function matReq(who, body, ctx){
  const op = s(body.op) || 'list';
  if (who.isAdmin) {
    const f = [eq('collection', 'matreqs')]; if (okId(s(body.jobId))) f.push(eq('job_id', s(body.jobId)));
    return { ok: true, requests: (await listRows(f)).map(function(r){ return r.data; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }) };
  }
  needSub(who, true);
  if (who.isSupplier) throw Fail(403, 'Material requests are for subcontractors.');
  const me = who.profile.id;
  if (op === 'list') return { ok: true, requests: (await listRows([eq('collection', 'matreqs'), eq('user_id', me)])).map(function(r){ return mrView(r.data || {}); }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }) };
  if (op !== 'add') throw Fail(400, 'Unknown request.');
  const sc = ctx.scope || (ctx.scope = await subScope(who));
  const jobId = s(body.jobId), jr = sc.jobs[jobId];
  if (!jr) throw Fail(403, 'This job is not open to you.');
  const item = s(body.item).slice(0, 200), qty = num(body.qty), reason = s(body.reason).slice(0, 1000);
  if (!item) throw Fail(400, 'What material do you need?');
  if (!(qty > 0)) throw Fail(400, 'How many? Enter a quantity.');
  if (!reason) throw Fail(400, 'Tell GrayCo why it is needed.');
  const mine = await listRows([eq('collection', 'matreqs'), eq('user_id', me), eq('job_id', jobId)]);
  if (mine.filter(function(r){ return r.data && r.data.status === 'pending'; }).length >= MR_MAX_OPEN) throw Fail(429, 'You have many requests waiting on this job — wait for GrayCo to answer them.');
  const p = who.profile, job = jr.data || {};
  const rec = { id: 'mr_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), jobId: jobId, jobTitle: s(job.title), item: item, qty: qty, unit: s(body.unit).slice(0, 20), reason: reason,
    userId: me, userName: s(p.name), userCompany: s(p.company), userEmail: low(p.email), status: 'pending', at: new Date().toISOString(),
    awarded: arr(sc.myBids).some(function(r){ return r.job_id === jobId && r.data && r.data.accepted === true; }) };
  await upsertRows([rowFor('matreqs', rec)], who.email);
  /* patch SUBFLOW: the job's PM (+ estimator) hear through the job-message rules — a bid job with no PM e-mail of its own uses the CRM job's PM
     (was: a raw push to the bid job's PM e-mail only, so most requests told nobody) */
  try { await sfTell(job, { kind: 'matreq', id: rec.id, userId: me, company: rec.userCompany, name: rec.userName, what: 'asked for material: ' + qty + ' ' + (rec.unit ? rec.unit + ' ' : '') + item, body: reason, hint: rec.awarded ? 'Approve or decline it in ✅ Approvals.' : 'Answer it in 🏗 Bid portal → 📂 Manage → 💬 Q&A.', todo: !rec.awarded, ask: rec.awarded ? null : rec, contacts: rec.awarded ? undefined : await BA().contacts(job) });   /* BIDASK */ } catch (e) {}
  return { ok: true, request: mrView(rec) };
}
/* the job's PM (the bid job's PM e-mail, else its PM profile's) */
async function jobPmEmail(job){
  if (okEmail(low(job && job.pmEmail))) return low(job.pmEmail);
  if (job && okId(s(job.pmId))) { const r = await getRow('users', s(job.pmId)); if (r && okEmail(low(r.email))) return low(r.email); }
  /* patch SUBFLOW: no PM on the bid job itself → the CRM job's / lead's PM (the same person the 🔔 post names) — was nobody, so only an admin could answer */
  if (job && (s(job.crmProjectId) || s(job.crmLeadId))) { try { const c = (await planReqContacts(job)).find(function(x){ return x.roles.indexOf('PM') > -1; }); if (c) return c.email; } catch (e) {} }
  return '';
}
/* the CRM's ✅ Approvals (bid-hub.js): the waiting requests with their PM, and the decision */
async function matReqsOpen(){
  const rows = (await listRows([eq('collection', 'matreqs')])).map(function(r){ return r.data || {}; }).filter(function(d){ return d.status === 'pending'; });
  const jobs = {}; for (const id of Array.from(new Set(rows.map(function(d){ return s(d.jobId); })))) { const jr = await getRow('jobs', id); if (jr) jobs[id] = jr.data; }
  const out = [];
  for (const d of rows) { const j = jobs[s(d.jobId)] || {}; out.push(Object.assign({}, d, { jobTitle: s(j.title) || s(d.jobTitle), pmEmail: await jobPmEmail(j), crmProjectId: s(j.crmProjectId), poNumber: s(j.poNumber) })); }
  return out.sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); });
}
async function matReqDecide(by, b){
  const r = await getRow('matreqs', s(b.id)); if (!r) throw Fail(404, 'No such material request.');
  const d = Object.assign({}, r.data), jr = await getRow('jobs', s(d.jobId)), job = jr ? jr.data : {};
  const mayAsk = !d.awarded && (by.estimator || (await BA().contacts(job)).some(function(c){ return c.email === low(by.email); }));   /* BIDASK: a bidder's request is the estimator's */
  if (!by.admin && !mayAsk && low(by.email) !== await jobPmEmail(job)) throw Fail(403, 'Only the job\'s PM or an admin answers a material request.');
  if (d.status !== 'pending') return { ok: true, already: d.status, request: d };
  const at = new Date().toISOString();
  if (s(b.act) === 'decline') {
    const note = s(b.note).slice(0, 1000); if (!note) throw Fail(400, 'Add a note for the sub (why not).');
    Object.assign(d, { status: 'declined', answer: note, decidedAt: at, decidedBy: low(by.email), decidedByName: s(by.name) });
    await upsertRows([rowFor('matreqs', d)], low(by.email)); await sfDone('matreq', d.id, by.email);
    return { ok: true, request: d };
  }
  if (s(b.act) !== 'approve') throw Fail(400, 'Approve or decline?');
  const po = await mrToPo(d, job);
  Object.assign(d, { status: 'approved', answer: s(b.note).slice(0, 1000) || 'Approved — GrayCo is ordering it.', decidedAt: at, decidedBy: low(by.email), decidedByName: s(by.name), poId: po.id || '', poNo: po.poNo || '' });
  await upsertRows([rowFor('matreqs', d)], low(by.email)); await sfDone('matreq', d.id, by.email);   /* BIDASK */
  if (!po.id) { try { await officeTodo('matreq_' + d.id, '🧱 Order material for ' + (s(job.title) || 'a bid job'), d.userCompany + ' asked for ' + d.qty + ' ' + (d.unit ? d.unit + ' ' : '') + d.item + ' (approved by ' + (s(by.name) || by.email) + '). The bid job is not linked to a CRM job — add it to a supplier PO by hand.'); } catch (e) {} }
  return { ok: true, request: d, po: po };
}
/* the approved line on the job's DRAFT supplier PO (gc_kv gc_supplier_pos; the 📨 Proposals → POs list): one bid-site PO draft per CRM job,
   status 'draft' (never sent by itself); the supplier of an accepted material quote when there is one, else picked in the CRM */
async function mrToPo(d, job){
  const pid = s(job && job.crmProjectId); if (!pid) return { id: '', why: 'no CRM job linked' };
  let proj = {}; try { proj = arr((await crmData()).projects).find(function(x){ return s(x.id) === pid; }) || {}; } catch (e) {}
  let sup = { name: '', id: '' };
  try { const q = (await listRows([eq('collection', 'mquotes'), eq('job_id', s(job.id))])).map(function(r){ return r.data || {}; }).find(function(x){ return x.status === 'accepted' || x.status === 'partial'; });   /* patch BIDMANUAL: + partly accepted */
    if (q) { const u = await getRow('users', s(q.userId)); sup = { name: s(q.userCompany), id: s(u && u.data && u.data.crmVendorId) }; } } catch (e) {}
  const at = new Date().toISOString(), item = { desc: d.item, qty: num(d.qty) || 1, unit: s(d.unit), cost: 0, note: 'Requested by ' + s(d.userCompany) + ': ' + s(d.reason).slice(0, 300), matreqId: d.id };
  let made = null;
  const res = await kvListUpd('gc_supplier_pos', function(list){
    if (list.some(function(po){ return po && arr(po.items).some(function(i){ return i && i.matreqId === d.id; }); })) return null;   /* already on a PO */
    const base = 'PO_mr_' + pid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
    let po = list.find(function(x){ return x && s(x.id).indexOf(base) === 0 && s(x.status) === 'draft'; });
    if (po) { po.items = arr(po.items).concat([item]); po.updatedAt = at; }
    else {
      const n = list.filter(function(x){ return x && s(x.id).indexOf(base) === 0; }).length;
      po = { id: base + (n ? '_' + (n + 1) : ''), pid: pid, poNo: (s(proj.autoPO) || s(job.poNumber) || 'PO') + '-M' + (n + 1), supplier: sup.name, vendorId: sup.id, items: [item], cost: 0, status: 'draft',
        createdAt: at, updatedAt: at, by: 'Bid site material request' };
      list.push(po);
    }
    made = { id: po.id, poNo: po.poNo };
    return { list: list, check: function(l){ return l.some(function(x){ return x && arr(x.items).some(function(i){ return i && i.matreqId === d.id; }); }); } };
  });
  if (!res.ok) throw Fail(502, 'The purchase order list could not be saved — try again.');
  return made || { id: '', why: 'already on a PO' };
}

/* patch MEASURE: the plan measure tool's saved takeoffs (_lib/takeoffs.js) — per person + job + plan file, every page inside.
   A sub: their own only, on a job they may see and a plan file they may open. GrayCo staff: owner 'gc' (saved to the job).
   A measure ticket (portal.grayco-cs.com → a CRM job's plan): that sub + that CRM job + that one file, nothing else. */
function TK(){ return require('./_lib/takeoffs.js'); }
async function takeoffsAct(who, body){
  const op = s(body.op), T = TK();
  let owner, job, file, tk = null;
  if (body.mt) {
    tk = T.read(body.mt); if (!tk) throw Fail(403, 'This measure link has expired. Open the plan again from your portal.');
    owner = 'crm.' + tk.s; job = 'crm.' + tk.p; file = { name: tk.n, type: tk.t };
    if (tk.b) {   /* patch PLANMARK: a bid job's plan opened from the portal — the sub's own takeoff on the bid site; the plan must still be on the job and theirs to see */
      if (!okId(tk.b) || !okId(tk.u) || /^(gc|crm\.)/.test(tk.u)) throw Fail(403, 'This measure link has expired. Open the plan again from your portal.');
      owner = tk.u; job = tk.b; const jr = await getRow('jobs', job);
      if (!jr || !subPlans(await plansOf(job), jr.data).some(function(f){ return s(f.fileRef) === tk.r; })) throw Fail(403, 'That plan file is not open to you any more. Open the job again from your portal.');
      if (op === 'open') { const one = { name: tk.n, type: tk.t, fileRef: tk.r }; await signAll(one); if (!/^https:\/\//.test(s(one.dataUrl))) throw Fail(404, 'The plan file could not be opened. Try again from your portal.');
        return { ok: true, file: { name: file.name, type: file.type, url: one.dataUrl }, job: s(tk.j) }; }
    }
  } else {
    needSub(who, true);
    if (who.isSupplier) throw Fail(403, 'Subcontractors only.');
    const jobId = s(body.jobId); if (!okId(jobId)) throw Fail(400, 'Pick a job.');
    owner = who.isAdmin ? 'gc' : who.profile.id; job = jobId;
    /* patch PLANMEASURE: GrayCo staff look at one sub's takeoff on the bid — read-only (get / job), never saved over */
    if (who.isAdmin && body.sub != null) { if (!okId(s(body.sub)) || /^(gc|crm\.)/.test(s(body.sub))) throw Fail(400, 'Pick a sub.'); if (op !== 'get' && op !== 'job') throw Fail(403, 'A sub\'s takeoff is read-only for GrayCo.'); owner = s(body.sub); }
    if (!who.isAdmin) { const sc = await subScope(who); if (!sc.jobs[jobId]) throw Fail(403, 'That job is not open to you.'); body._job = sc.jobs[jobId].data; }
    if (op !== 'job') {
      file = { name: s(body.file && body.file.name).slice(0, 200), type: s(body.file && body.file.type).slice(0, 60) };
      if (!file.name) throw Fail(400, 'Pick a plan file.');
      if (!who.isAdmin) { const r0 = await getRow('plans', jobId); const ok = r0 && subPlans(r0.data.items, body._job).some(function(f){ return s(f.name) === file.name; });
        if (!ok) throw Fail(403, 'That plan file is not open to you.'); }
    }
  }
  if (op === 'open') {
    if (!tk) throw Fail(400, 'Bad request');
    let url = '';
    try { const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: [tk.r] }) });
      const l = r.ok ? await r.json() : []; const x = Array.isArray(l) ? l[0] : null; if (x && x.signedURL && !x.error) url = sbUrl() + '/storage/v1' + x.signedURL; } catch (e) {}
    if (!url) throw Fail(404, 'The plan file could not be opened. Try again from your portal.');
    return { ok: true, file: { name: file.name, type: file.type, url: url }, job: s(tk.j) };
  }
  if (op === 'job') {
    const rows = (await listRows([eq('collection', 'takeoffs'), eq('user_id', owner), eq('job_id', job)])).map(function(r){ return r.data || {}; });
    return { ok: true, plans: rows.map(function(d){ return { file: d.file, totals: T.totals([d]), updatedAt: d.updatedAt }; }), totals: T.totals(rows) };
  }
  const id = T.rowId(owner, job, T.fileKey(file.name));
  if (op === 'get') { const r = await getRow('takeoffs', id);
    /* patch PLANTAKEOFF: the person's OWN material list + job notes (matlists) and their other plan files' notes / measurements (for "my notes
       only") ride along on their own takeoff — not on the bid site's staff look at a sub's takeoff (body.sub); staff see the list in the CRM (bid-hub ?subtakeoffs=, patch SUBTKVIEW) */
    if (!(who && who.isAdmin && body.sub != null)) {
      const got = await Promise.all([getRow('matlists', T.listId(owner, job)).catch(function(){ return null; }), listRows([eq('collection', 'takeoffs'), eq('user_id', owner), eq('job_id', job)]).catch(function(){ return []; })]);
      const doc = Object.assign({ v: 3, file: file, pages: {}, items: [] }, r ? r.data : {}), fk = T.fileKey(file.name);
      doc.matList = got[0] && got[0].data ? got[0].data : { v: 1, rows: [], notes: '' };
      doc.jobDocs = got[1].map(function(x){ return x.data || {}; }).filter(function(d){ return d.file && T.fileKey(d.file.name) !== fk && Array.isArray(d.items) && d.items.length; }).slice(0, 60)
        .map(function(d){ return { file: { name: s(d.file.name), type: s(d.file.type) }, pages: d.pages || {}, items: d.items }; });
      return { ok: true, doc: r || (got[0] && got[0].data) || doc.jobDocs.length ? doc : null };   /* nothing of theirs yet → null (as before) */
    }
    return { ok: true, doc: r ? r.data : null }; }
  if (op === 'put') {
    const d = T.clean(body.doc, file);
    d.updatedAt = new Date().toISOString(); d.by = tk ? 'portal' : who.email;
    if (JSON.stringify(d).length > MAX_ROW) throw Fail(413, 'This takeoff is too big to save. Split it over another plan file.');
    await upsertRows([{ collection: 'takeoffs', id: id, user_id: owner, job_id: job, data: d }], tk ? 'portal:' + tk.s : who.email);
    const ml = body.doc && body.doc.matList;   /* patch PLANTAKEOFF: their material list / job notes, saved only when they changed it here */
    if (ml && typeof ml === 'object' && ml.dirty === true) { const L = T.cleanList(ml); L.updatedAt = d.updatedAt; L.by = d.by;
      if (JSON.stringify(L).length > MAX_ROW) throw Fail(413, 'This material list is too big to save.');
      await upsertRows([{ collection: 'matlists', id: T.listId(owner, job), user_id: owner, job_id: job, data: L }], tk ? 'portal:' + tk.s : who.email); }
    return { ok: true, saved: d.items.length, updatedAt: d.updatedAt, totals: T.totals([d]) };
  }
  throw Fail(400, 'Unknown takeoff step.');
}

/* patch SUBTKVIEW (owner 12/15): GrayCo staff see each sub's own takeoff work on a bid job in the CRM (bid-hub ?subtakeoffs=, gated there
   by role: owners / admins / executives, the office, estimators, the job's PM). READ ONLY: nothing here writes, logs or stamps anything,
   so viewing leaves no trace the sub can see. Only sub accounts' rows (never GrayCo's own 'gc' / 'crm.*' takeoffs); no prices exist here. */
async function tkStaffView(jobId, subId){
  jobId = s(jobId); subId = s(subId); const T = TK();
  if (!okId(jobId)) throw Fail(400, 'Which bid job?');
  const isSubId = function(u){ return okId(u) && !/^(gc|crm\.)/.test(u); };
  /* patch PLANMARK: + what the same subs marked on the linked CRM job's plans from portal.grayco-cs.com (rows crm.<sub> on crm.<project>) */
  const jr0 = await getRow('jobs', jobId).catch(function(){ return null; }), cpid = s(jr0 && jr0.data && jr0.data.crmProjectId), cjob = cpid ? 'crm.' + cpid : '';
  const isPortalId = function(u){ return !!cjob && /^crm\.[^:]+$/.test(u) && u.length < 160; };
  const portalSub = async function(u){ let x = null; try { const A = PAX()._acct, d = await A.crmData(); x = A.subById(d, u.slice(4)); } catch (e) {} return { id: u, name: s(x && (x.contact || x.contactName)), company: s(x && (x.company || x.name)), email: s(x && x.email), trades: [], portal: true }; };
  const who1 = async function(u){ const r = await getRow('users', u).catch(function(){ return null; }); const d = (r && r.data) || {};
    return { id: u, name: s(d.name), company: s(d.company), email: s(d.email), trades: Array.isArray(d.trades) ? d.trades.map(s).slice(0, 12) : [] }; };
  if (!subId) {
    const rows = await Promise.all([listRows([eq('collection', 'takeoffs'), eq('job_id', jobId)]), listRows([eq('collection', 'matlists'), eq('job_id', jobId)])]);
    const by = {};
    rows[0].forEach(function(r){ const u = s(r.user_id); if (!isSubId(u)) return; const d = r.data || {}; const b = by[u] = by[u] || { files: 0, items: 0, rows: 0, notes: false, updatedAt: '' };
      b.files++; b.items += Array.isArray(d.items) ? d.items.length : 0; if (s(d.updatedAt) > b.updatedAt) b.updatedAt = s(d.updatedAt); });
    rows[1].forEach(function(r){ const u = s(r.user_id); if (!isSubId(u)) return; const d = r.data || {}; const b = by[u] = by[u] || { files: 0, items: 0, rows: 0, notes: false, updatedAt: '' };
      b.rows = Array.isArray(d.rows) ? d.rows.length : 0; b.notes = !!s(d.notes); if (s(d.updatedAt) > b.updatedAt) b.updatedAt = s(d.updatedAt); });
    const ids = Object.keys(by).filter(function(u){ const b = by[u]; return b.items || b.rows || b.notes; }).slice(0, 200);
    const subs = await Promise.all(ids.map(async function(u){ return Object.assign(await who1(u), by[u]); }));
    if (cjob) { const pr = (await listRows([eq('collection', 'takeoffs'), eq('job_id', cjob)]).catch(function(){ return []; })).filter(function(r){ return isPortalId(s(r.user_id)) && arr(r.data && r.data.items).length; }), pb = {};
      pr.forEach(function(r){ const u = s(r.user_id), b = pb[u] = pb[u] || { files: 0, items: 0, rows: 0, notes: false, updatedAt: '' }; b.files++; b.items += r.data.items.length; if (s(r.data.updatedAt) > b.updatedAt) b.updatedAt = s(r.data.updatedAt); });
      for (const u of Object.keys(pb).slice(0, 60)) subs.push(Object.assign(await portalSub(u), pb[u])); }
    return { ok: true, jobId: jobId, subs: subs.sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); }) };
  }
  const pt = isPortalId(subId), tjob = pt ? cjob : jobId; if (!isSubId(subId) && !pt) throw Fail(400, 'Pick a sub.');
  const got = await Promise.all([listRows([eq('collection', 'takeoffs'), eq('user_id', subId), eq('job_id', tjob)]), getRow('matlists', T.listId(subId, tjob)).catch(function(){ return null; }), pt ? portalSub(subId) : who1(subId)]);
  const docs = got[0].map(function(r){ return r.data || {}; }).filter(function(d){ return d.file && Array.isArray(d.items); })
    .map(function(d){ return { file: { name: s(d.file.name), type: s(d.file.type) }, pages: d.pages || {}, items: d.items, updatedAt: s(d.updatedAt) }; })
    .sort(function(a, b){ return a.file.name.localeCompare(b.file.name); });
  /* patch PLANMARK: the plan itself, to look at their marks on it (a short-lived link; read only) */
  try { const pl = pt ? await require('./portal-access.js')._planRefs(cpid, subId.slice(4)) : (await plansOf(jobId)).map(function(f){ return { name: s(f.name), ref: s(f.fileRef), f: f }; });
    for (const d of docs) { const hit = pl.find(function(f){ return low(f.name) === low(d.file.name); }); if (!hit) continue;
      if (hit.f) { const one = { name: hit.name, type: s(hit.f.type), fileRef: hit.ref }; await signAll(one); if (/^https:\/\//.test(s(one.dataUrl))) { d.url = one.dataUrl; if (!d.file.type) d.file.type = s(hit.f.type); } }
      else if (hit.url) d.url = hit.url; } } catch (e) {}
  const L = got[1] && got[1].data ? got[1].data : { v: 1, rows: [], notes: '' };
  return { ok: true, jobId: jobId, sub: got[2], docs: docs, matList: { rows: Array.isArray(L.rows) ? L.rows : [], notes: s(L.notes), updatedAt: s(L.updatedAt) }, readOnly: true };
}

/* patch SUBMSG (owner 11/20): the bid site's Messages and the CRM job's messages are one conversation.
   A sub's message on a bid job that is linked to a CRM job (crmProjectId, 🔗 PO link) goes into that CRM job's sub thread
   (gc_portal_msg, party s:<CRM sub id>; the job's 💬 Messages via _lib/subthread.js) — the same thread as portal.grayco-cs.com.
   GrayCo's replies there come back to the bid site as messages to that sub (id crm_<id>, read-only; opening them marks them read).
   Only the sub's own thread on jobs they may see; never another sub's. */
function PAX(){ return require('./portal-access.js'); }
async function crmSubFor(prof){ try { const A = PAX()._acct; return A.crmSubOf(await A.crmData(), prof) || null; } catch (e) { return null; } }
async function toCrmThread(prof, job, m, contacts){
  const pid = s(job && job.crmProjectId); if (!pid || !prof) return false;
  const sub = await crmSubFor(prof); if (!sub) return false;
  const files = arr(m.attachments).length ? '\n📎 ' + arr(m.attachments).length + ' file(s) on bids.grayco-cs.com' : '';
  /* patch SUBFLOW: the job's 💬 Messages post names the PM + estimator (→ 🔔 For you); the id is kept for the push / text */
  const tell = arr(contacts).map(function(c){ return { id: c.crmId, e: c.email, n: c.name, why: 'mention' }; });
  const id = await PAX()._core.msgInsert(pid, 's:' + s(sub.id), 'them', s(prof.name || prof.company).slice(0, 80), s(m.body).slice(0, 3900) + files, [], tell.length ? { tell: tell } : undefined);
  return id || true;
}
/* patch SUBREPLY: a bidder's e-mail reply (to sub+b<job>.<account>@in.grayco-cs.com) → their message on that bid job, exactly as if they
   typed it on the bid site (the CRM job thread when the bid job has one, the PM / estimator by the same rules). The account must be an
   approved one (the bid site's own rule for messages); else { ok: false } and bid-inbox keeps it in the CRM 📥 Unsorted messages. */
async function subReplyIn(jobId, userId, o){
  o = o || {};
  const jr = await getRow('jobs', s(jobId)); if (!jr || !jr.data) return { ok: false, why: 'the bid job is gone' };
  const ur = await getRow('users', s(userId)), p = ur && ur.data; if (!p) return { ok: false, why: 'no bid-site account' };
  if (p.approved !== true || p.bidsRevoked === true) return { ok: false, why: 'the account is not approved' };
  const id = 'eml_' + s(o.id).replace(/[^a-z0-9]/gi, '').slice(-24);
  if (await getRow('messages', id)) return { ok: true, already: true };
  const flag = low(o.from) && low(o.from) !== low(p.email) ? '⚠️ Sender not on file (' + low(o.from) + ') — not this account\'s e-mail.\n' : '';
  const files = arr(o.files).map(function(f){ return s(f && f.name); }).filter(Boolean);
  const m = { id: id, jobId: s(jobId), senderId: s(p.id || userId), senderName: s(p.name), senderCompany: s(p.company), senderRole: 'sub', recipientSubId: null,
    body: (flag + '✉️ ' + s(o.text) + (files.length ? '\n📎 ' + files.join(', ') + ' (e-mailed — kept in the CRM files)' : '')).slice(0, 5000), at: new Date().toISOString(), readBy: [s(p.id || userId)], graycoRecipients: [], via: 'email' };
  await upsertRows([rowFor('messages', m)], 'e-mail reply');
  try { await notify({ kind: 'message-from-sub', msg: m, job: jr.data, prof: p }); } catch (e) {}
  return { ok: true, id: id, flagged: !!flag, crm: !!s(jr.data.crmProjectId) };
}
async function crmReplies(who, sc){
  const map = {}; Object.keys(sc.jobs).forEach(function(id){ const j = sc.jobs[id].data || {}; if (s(j.crmProjectId)) map[s(j.crmProjectId)] = id; });
  const pids = Object.keys(map); if (!pids.length) return [];
  const sub = await crmSubFor(who.profile); if (!sub) return [];
  const r = await fetch(sbUrl() + '/rest/v1/gc_portal_msg?select=id,project_id,side,author,text,created_at,read_at&party=eq.' + encodeURIComponent('s:' + s(sub.id)) +
    '&side=eq.gc&project_id=in.(' + pids.map(function(x){ return '"' + x.replace(/"/g, '') + '"'; }).join(',') + ')&order=created_at.asc&limit=500', { headers: H() });
  if (!r.ok) return [];
  const me = sc.me;
  return (await r.json()).map(function(m){ return { id: 'crm_' + s(m.id), jobId: map[s(m.project_id)], senderId: 'gc', senderName: s(m.author) || 'GrayCo', senderCompany: 'GrayCo', senderRole: 'admin',
    recipientSubId: me, body: s(m.text), at: m.created_at, readBy: m.read_at ? [me] : [], fromCrm: true }; });
}
async function crmMarkRead(who, ids){
  const sub = await crmSubFor(who.profile); if (!sub) return;
  ids = ids.filter(function(x){ return /^M[A-Za-z0-9_-]{3,60}$/.test(x); }).slice(0, 100); if (!ids.length) return;
  await fetch(sbUrl() + '/rest/v1/gc_portal_msg?party=eq.' + encodeURIComponent('s:' + s(sub.id)) + '&side=eq.gc&read_at=is.null&id=in.(' + ids.map(function(x){ return '"' + x + '"'; }).join(',') + ')',
    { method: 'PATCH', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ read_at: new Date().toISOString() }) });
}
/* ═══ patch BIDMANUAL (owner 12/1) — part of a bid / quote accepted; bids we got off the portal; invite them to the portal ═══
   "if they send in multiple quotes be able to accept some part of the quote and not all when we accept, also be able to manually add
   bids here we got off portal so we can have them in the same place like we got a plumbing and hvac bid not in portal i want to post who
   it is the pdf price etc and if they aren't in the portal then send invite to email to sign up in portal"
   · bid-parts   (Accept on the bid site's sub bids / material quotes): accept the picked parts (lines, or the attached files with the
                 amount of each), decline the rest with a reason, or leave it open — rules in _lib/bidparts.js. Who / when / which parts in
                 acceptLog (never purged). The sub / supplier's "accepted" e-mail lists ONLY the accepted parts and the accepted amount; a
                 material quote's accepted lines go on a DRAFT supplier PO on the linked CRM job (never sent by itself).
   · bid-manual  (＋ Add a bid we got outside the portal): stored as a bid / material quote like a portal one (source 'manual', enteredBy),
                 so it shows, compares, accepts (in part too) and feeds the estimate the same way — tagged "entered by GrayCo".
   · bid-acct    is that company / e-mail on the GrayCo portal? (by e-mail, then company name / phone — the one sub matcher, sub-match.js)
   · bid-invite  📨 Invite to sign up (a person's click; ticked by default when saving a manual bid): the bid-site invite e-mail with a
                 sign-up link for THIS job; when they sign up the manual bid is put on their new account. Like every bid-site invite it
                 goes out in ⏸ data-entry mode (owner 11/20); e-mail off → held, said so. Never to a customer's e-mail.
   · who:        an admin, an estimator or the office — and the job's PM on their own job (gc_staff / the CRM's people list roles,
                 never names). */
function BPT(){ return require('./_lib/bidparts.js'); }
async function bmRole(who, job){
  if (!who || !who.isAdmin) return { can: false, role: '', why: 'GrayCo staff only.' };
  let txt = low(who.staff && who.staff.role);
  try { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=profile,role&email=eq.' + encodeURIComponent(who.email), { headers: H() });
    if (r.ok) { const row = arr(await r.json()).find(function(x){ return !x.email || low(x.email) === who.email; }); if (row) txt += ' ' + low(row.profile) + ' ' + low(row.role); } } catch (e) {}
  try { const u = (await crmUsers()).find(function(x){ return x && low(x.email) === who.email && x.active !== false; }); if (u) txt += ' ' + low(require('./_lib/roles.js').gateText(u.role)) + ' ' + low(u.profile) + ' ' + low(u.title); } catch (e) {}   /* + patch ROLEADMIN */
  const role = /\b(admin|owner)\b/.test(txt) ? 'admin' : /estimat/.test(txt) ? 'estimator' : /office/.test(txt) ? 'office' : /\bpm\b|project manager/.test(require('./_lib/apmrole.js').gateText(txt)) ? 'pm' : 'staff';   /* APMROLE */
  if (role === 'admin' || role === 'estimator' || role === 'office') return { can: true, role: role };
  const me = s(who.profile && who.profile.id);
  if (job && me && (s(job.pmId) === me || low(job.pmEmail) === who.email)) return { can: true, role: 'pm' };
  return { can: false, role: role, why: 'Only an admin, an estimator, the office or this job\'s PM accepts or adds bids.' };
}
const BM_KINDS = { bids: 1, mquotes: 1 };
async function bmJob(jobId){ const jr = okId(s(jobId)) ? await getRow('jobs', s(jobId)) : null; if (!jr || isGone(jr.data)) throw Fail(404, 'No such bid job.'); return jr.data; }
/* the portal account of a company / e-mail: e-mail first, then the company name / phone (sub-match.js) */
async function bmAccount(x){
  const users = (await listRows([eq('collection', 'users')])).map(function(r){ return r.data || {}; }).filter(function(u){ return (u.role === 'sub' || u.role === 'supplier') && u.id; });
  const email = low(x && x.email);
  const view = function(u, why){ return { onPortal: true, userId: s(u.id), company: s(u.company), name: s(u.name), email: low(u.email), role: u.role, approved: u.approved === true, why: why }; };
  if (okEmail(email)) { const u = users.find(function(y){ return low(y.email) === email; }); if (u) return view(u, 'e-mail'); }
  let m = { kind: 'none' };
  try { m = require('../../sub-match.js').match({ company: s(x && x.company), phone: s(x && x.phone) }, users.map(function(u){ return { id: u.id, company: u.company, dba: u.dbaName, phone: u.phone, name: u.company }; })); } catch (e) {}
  if (m.kind === 'strong' && m.rec) { const u = users.find(function(y){ return y.id === m.rec.id; }); if (u) return view(u, m.why); }
  if (m.kind === 'weak' && m.cands && m.cands.length) { const u = users.find(function(y){ return y.id === m.cands[0].rec.id; }); if (u) return { onPortal: false, maybe: { company: s(u.company), name: s(u.name), why: m.cands[0].why } }; }
  return { onPortal: false };
}
/* never invite a customer: the e-mail of a CRM job / lead / customer that is not also a CRM sub / vendor */
async function bmCustomer(email){
  let d = {}; try { d = await kvRead(['projects', 'leads', 'customers', 'subs', 'vendors']); } catch (e) { return false; }
  const trade = {}; arr(d.subs).concat(arr(d.vendors)).forEach(function(v){ [v.email, v.repEmail, v.billingEmail, v.contactEmail].forEach(function(e){ if (okEmail(low(e))) trade[low(e)] = 1; }); });
  if (trade[email]) return false;
  return arr(d.projects).concat(arr(d.leads), arr(d.customers)).some(function(p){ return [p.email, p.clientEmail, p.customerEmail, p.homeownerEmail, p.email2].some(function(e){ return low(e) === email; }); });
}
async function bmSave(kind, rec, by){ await upsertRows([rowFor(kind, rec)], by); }
/* a material quote's accepted lines → ONE draft supplier PO on the linked CRM job (gc_kv gc_supplier_pos, PO_mq_<quote id>); never sent by
   itself; nothing accepted any more → that draft is cancelled (kept); a PO already sent is not touched (the CRM changes it) */
async function bmQuotePo(q, job, who){
  const pid = s(job && job.crmProjectId); if (!pid) return { id: '', why: 'the bid job is not linked to a CRM job — make the PO in the CRM' };
  let proj = {}; try { proj = arr((await crmData()).projects).find(function(x){ return s(x.id) === pid; }) || {}; } catch (e) {}
  let vendorId = ''; try { const u = s(q.userId) ? await getRow('users', s(q.userId)) : null; vendorId = s(u && u.data && u.data.crmVendorId); } catch (e) {}
  const parts = BPT().acceptedParts(q, 'mquotes'), sm = BPT().summary(q, 'mquotes'), at = new Date().toISOString(), id = 'PO_mq_' + s(q.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  const items = parts.map(function(p){ return { desc: p.label, qty: p.qty == null ? 1 : p.qty, unit: p.unit, cost: p.price == null ? p.amount : p.price, mquoteId: s(q.id), partKey: p.key }; });
  let out = { id: id };
  const res = await kvListUpd('gc_supplier_pos', function(list){
    const i = list.findIndex(function(x){ return x && s(x.id) === id; }), po = i > -1 ? list[i] : null;
    if (po && !/^(draft|cancel+ed)$/i.test(s(po.status))) { out = { id: id, poNo: s(po.poNo), locked: true, why: 'the PO was already sent — change it in the CRM' }; return null; }
    if (!items.length) { if (!po || /^cancel/i.test(s(po.status))) { out = { id: '', why: 'nothing accepted' }; return null; } list[i] = Object.assign({}, po, { status: 'cancelled', cancelledAt: at, cancelledBy: who.email, cancelledWhy: 'nothing on the quote is accepted now', updatedAt: at }); out = { id: id, cancelled: true }; return { list: list }; }
    const n = list.filter(function(x){ return x && s(x.pid) === pid && /^PO_mq_/.test(s(x.id)); }).length;
    const row = Object.assign({}, po || { id: id, pid: pid, poNo: (s(proj.autoPO) || s(job.poNumber) || 'PO') + '-Q' + (n + 1), createdAt: at, by: 'Bid site material quote' },
      { supplier: s(q.userCompany), vendorId: vendorId || s(po && po.vendorId), items: items, cost: sm.amount, status: 'draft', mquoteId: s(q.id), quoteTotal: sm.total, quoteLabel: sm.label, updatedAt: at, updatedBy: who.email });
    delete row.cancelledAt; delete row.cancelledBy; delete row.cancelledWhy;
    if (i > -1) list[i] = row; else list.push(row);
    out = { id: id, poNo: row.poNo, items: items.length, cost: sm.amount };
    return { list: list, check: function(l){ return l.some(function(x){ return x && s(x.id) === id && arr(x.items).length === items.length; }); } };
  });
  if (!res.ok) return Object.assign(out, { error: 'The purchase order list could not be saved.' });
  return out;
}
async function awardWon(jobId){ try { const j = await getRow('jobs', s(jobId)); return !!j && await require('./_lib/jobwon.js').wonNow(j.data); } catch (e) { return false; } }   /* patch AWARDWON */
/* patch AWARDWON: what the bidder / supplier sees — a bid picked for our number is still just "sent" to them until it is really awarded (or they were already told) */
function notToldYet(o){ return !!(o && o.awardHeld && !o.crmAwardedAt && !o.awardMailedAt && !o.acceptMailedAt); }
function quietPick(o){ if (!o) return o; if (notToldYet(o)) { ['accepted', 'acceptedAt', 'acceptedBy', 'acceptedAmount', 'acceptedTotal', 'partial', 'partState', 'accept', 'awardPm', 'awardExclusions'].forEach(function(k){ delete o[k]; }); if (/^(accepted|partial)$/.test(s(o.status))) o.status = 'submitted'; } delete o.awardHeld; return o; }
async function bidParts(who, b){
  const kind = s(b.kind); if (!BM_KINDS[kind]) throw Fail(400, 'Bid or material quote?');
  if (kind === 'bids' && /^em_/.test(s(b.id))) return embBidParts(who, b);   /* patch BIDSITEOK: an e-mailed bid */
  const id = s(b.id), row = okId(id) ? await getRow(kind, id) : null; if (!row) throw Fail(404, 'No such ' + (kind === 'mquotes' ? 'quote.' : 'bid.'));
  const job = await bmJob(row.data.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  if (b.preview) return { ok: true, parts: BPT().view(row.data, kind), summary: BPT().summary(row.data, kind) };   /* the picker */
  if (kind === 'bids' && b.accept && BRV().held(row.data)) throw Fail(409, BRV().pending(row.data) ? 'This bid has no PDF — it needs the estimator\'s OK (✅ Approvals) before it can be accepted.' : 'This bid was not included (no PDF).');   /* patch BIDPDF2 */
  if (kind === 'bids' && b.accept) { const qb = require('./_lib/bidprice.js').awardBlock(row.data); if (qb) throw Fail(409, qb); }   /* patch BIDPATH BIDPRICE */
  if (kind === 'bids' && b.accept) { const ph = await apprHold(s(row.data.userId), s(row.data.jobId)); if (ph.length) throw Fail(409, '⚠ Paperwork missing: ' + ph.join(', ') + '. This bid cannot be approved until it is on file — tap 📨 Request papers.', { paperHold: ph }); }   /* patch PLANDLHOT (owner 12/14) */
  const by = { email: who.email, name: s(who.profile && who.profile.name) || who.email };
  const r = BPT().decide(row.data, kind, { accept: b.accept, decline: b.decline, reopen: b.reopen, amounts: b.amounts, reason: b.reason }, by);
  if (!r.ok) throw Fail(400, r.error);
  const rec = r.rec, out = { ok: true, summary: r.sm, mail: { sent: false } };
  /* the "accepted" e-mail: only when parts were newly accepted; it lists the accepted parts only */
  const to = low(rec.userEmail || rec.contactEmail);
  if (r.newly.length && okEmail(to) && !rec.manual) {   /* patch MANUALBID: a bid GrayCo entered by hand never e-mails the sub by itself (🏆 Award in the CRM has its own tick) */
    try { const parts = BPT().acceptedParts(rec, kind); if (!(await awardWon(rec.jobId))) rec.awardHeld = rec.awardHeld || { at: new Date().toISOString(), by: who.email };   /* patch AWARDWON */ out.mail = await require('./_lib/bidmail.js').accepted(job, to, kind === 'mquotes', { parts: parts, summary: r.sm }); } catch (e) { out.mail = { sent: false, error: s(e && e.message) }; }
    if (out.mail && out.mail.sent) { rec[kind === 'mquotes' ? 'acceptMailedAt' : 'awardMailedAt'] = new Date().toISOString(); rec.acceptMails = arr(rec.acceptMails).concat([{ at: new Date().toISOString(), to: to, parts: BPT().acceptedParts(rec, kind).map(function(p){ return p.key; }), amount: r.sm.amount }]); }
  } else if (r.newly.length && rec.manual && !rec.userId) out.mail = { sent: false, skipped: 'entered by GrayCo — they are not on the portal (📨 Invite them to sign up)' };
  else if (r.newly.length && rec.manual) out.mail = { sent: false, skipped: 'entered by GrayCo — no automatic e-mail to the sub (tell them yourself, or tick ✉️ in the CRM\'s 🏆 Award)' };
  await bmSave(kind, rec, who.email);
  if (kind === 'mquotes') { try { out.po = await bmQuotePo(rec, job, who); } catch (e) { out.po = { error: s(e && e.message) }; } }
  out.record = (await signAll({ r: rec })).r;
  return out;
}
async function bidManual(who, b){
  const kind = s(b.kind); if (!BM_KINDS[kind]) throw Fail(400, 'Bid or material quote?');
  const job = await bmJob(b.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  const by = { email: who.email, name: s(who.profile && who.profile.name) || who.email };
  /* patch MANUALBID: ＋ Enter bid on a sub's Activity card → that portal account exactly (no matching); a CRM sub picked from the list → its id */
  let picked = null;
  if (s(b.userId)) {
    const ur = okId(s(b.userId)) ? await getRow('users', s(b.userId)) : null, u = ur && ur.data;
    if (!u || u.role !== (kind === 'mquotes' ? 'supplier' : 'sub')) throw Fail(400, kind === 'mquotes' ? 'That account is not a supplier.' : 'That account is not a subcontractor.');
    picked = u; b = Object.assign({}, b, { company: s(u.company) || s(u.name) || s(b.company), contact: s(b.contact) || s(u.name), email: low(u.email) });   /* the account's own name, whatever was typed */
  }
  const m = BPT().manualRecord(kind, Object.assign({}, b, { jobId: job.id }), by, { id: (kind === 'mquotes' ? 'mqm_' : 'bm_') + Date.now().toString(36) + crypto.randomBytes(3).toString('hex') });
  if (m.error) throw Fail(400, m.error);
  const rec = m.rec; cleanFiles(rec);
  if (s(b.crmSubId)) { rec.crmSubId = s(b.crmSubId).replace(/[^\w.:-]/g, '').slice(0, 80); rec.pickedFrom = 'crm'; }
  if (JSON.stringify(rec).length > MAX_ROW) throw Fail(413, 'That record is too big to save.');
  const acct = picked ? { onPortal: true, userId: s(picked.id), company: s(picked.company), name: s(picked.name), email: low(picked.email), role: picked.role, approved: picked.approved === true, why: 'picked on the Activity card' }
    : await bmAccount({ email: rec.contactEmail, company: rec.userCompany, phone: rec.contactPhone });
  if (acct.onPortal) Object.assign(rec, { userId: acct.userId, userEmail: acct.email || rec.userEmail, linkedVia: (picked ? '' : 'match: ') + acct.why, linkedAt: rec.enteredAt });
  rec.log = [{ at: rec.enteredAt, by: by.email, what: '✍ Entered by GrayCo (received by ' + rec.receivedVia + ' on ' + rec.receivedAt + ')' }];
  await bmSave(kind, rec, who.email);
  const out = { ok: true, account: acct, invite: null };
  if (!acct.onPortal && b.invite !== false && okEmail(rec.contactEmail)) out.invite = await bmInviteSend(who, kind, rec, job);
  out.record = (await signAll({ r: (await getRow(kind, rec.id)).data })).r;
  return out;
}
async function bmInviteSend(who, kind, rec, job){
  const email = low(rec.contactEmail || rec.userEmail), at = new Date().toISOString(), supplier = kind === 'mquotes';
  const done = async function(st){ rec.invite = Object.assign({ at: at, by: who.email }, st); rec.inviteLog = arr(rec.inviteLog).concat([rec.invite]); await bmSave(kind, rec, who.email); return rec.invite; };
  if (s(rec.userId)) return { state: 'on-portal', why: 'They are on the GrayCo portal already.' };
  if (!okEmail(email)) return done({ state: 'no-email', why: 'No e-mail on this bid — add one to invite them.' });
  if (await bmCustomer(email)) return done({ state: 'refused', why: 'That e-mail belongs to a customer — GrayCo never sends a bid-site invite to a customer.' });
  if (await SBK().isBlocked(email)) return done({ state: 'refused', why: '⛔ Blocked sub — GrayCo never invites them (the bid is kept).' });   /* patch SUBBLOCK */
  const acct = await bmAccount({ email: email, company: rec.userCompany, phone: rec.contactPhone });
  if (acct.onPortal) { Object.assign(rec, { userId: acct.userId, userEmail: acct.email || email, linkedVia: 'match: ' + acct.why, linkedAt: at }); return done({ state: 'on-portal', why: 'Already on the portal (' + acct.company + ') — the bid is on their account.' }); }
  const BI = require('./_lib/bidinvite.js');
  const have = (await listRows([eq('collection', 'invites'), eq('job_id', s(job.id))])).find(function(r){ return low(r.email) === email && !(r.data && r.data.usedAt); });
  const inv = Object.assign({}, have ? have.data : BI.newInvite(s(job.id), email, who.email, 'manual-bid'), { as: supplier ? 'supplier' : 'sub', company: s(rec.userCompany).slice(0, 120), name: s(rec.contactName).slice(0, 120) });
  inv.manual = arr(inv.manual).filter(function(x){ return !(x.kind === kind && x.id === rec.id); }).concat([{ kind: kind, id: s(rec.id) }]);
  /* the owner's 11/20 rule (patch BIDINVITE): a bid-site invite to a sub / supplier is not a customer send — it goes out in ⏸ data-entry
     mode too (tagged 'trade'); e-mail switched off (PORTAL_MAIL_OFF) → held, said so */
  if (mailOff()) {
    inv.heldAt = at; await upsertRows([rowFor('invites', inv)], who.email);
    return done({ state: 'held', inviteId: inv.id, why: '✉️ Bid-site e-mail is off (PORTAL_MAIL_OFF) — the invite is held (nothing was sent). Press 📨 Invite again once e-mail is on.' });
  }
  const BMl = require('./_lib/bidmail.js'); let sw = {}; try { sw = await BMl.cfg(); } catch (e) { sw = { invite: true }; }
  let sent = false, why = '';
  if (sw.invite === false) why = 'switched off (Admin → 📧 Bid site e-mails → Invitation to bid)';
  else { const m = BMl.inviteMail(job, BI.link(inv, false, supplier), false, supplier, false, bidContactLine(await fpContact(await bidContactFor(job), email, job), false));   /* patch FAVPHONE */ try { sent = !!(await BI.sendMail(email, m, { jobId: s(job.id), inv: inv, link: BI.link(inv, false, supplier) })); } catch (e) { sent = false; } if (!sent && !inv.sendsAt) why = 'the e-mail could not be sent'; }
  if (sent) { inv.mailedAt = at; inv.mailedBy = who.email; delete inv.heldAt; }
  inv.sends = arr(inv.sends).concat([{ at: at, by: who.email, email: sent, sendsAt: !sent && inv.sendsAt ? inv.sendsAt : undefined }]).slice(-20);
  await upsertRows([rowFor('invites', inv)], who.email);
  if (!sent && inv.sendsAt) return done({ state: 'queued', inviteId: inv.id, to: email, sendsAt: inv.sendsAt, why: BI.sendsWord(inv.sendsAt) + ' (after 6 PM — invites go 7 AM – 6 PM Central)' });   /* patch INVITEHOLD */
  return done(sent ? { state: 'sent', inviteId: inv.id, to: email } : { state: 'not-sent', inviteId: inv.id, why: why });
}
async function bidInvite(who, b){
  const kind = s(b.kind); if (!BM_KINDS[kind]) throw Fail(400, 'Bid or material quote?');
  const row = okId(s(b.id)) ? await getRow(kind, s(b.id)) : null; if (!row) throw Fail(404, 'No such bid.');
  const job = await bmJob(row.data.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  const rec = Object.assign({}, row.data);
  if (okEmail(low(b.email)) && !s(rec.userId)) { rec.contactEmail = low(b.email); rec.userEmail = low(b.email); }
  const invite = await bmInviteSend(who, kind, rec, job);
  return { ok: true, invite: invite, record: (await signAll({ r: (await getRow(kind, rec.id)).data })).r };
}
/* ═══ patch BIDSITEOK (owner 12/3: "if nick or me forward a bid from someone from our email to bids@ will that bid go directly into the bid
   portal if there is a job that matches, it needs to") — a bid e-mailed to bids@ (by the sub, or forwarded by GrayCo staff: bid-inbox.js
   reads the ORIGINAL sender, never the staff forwarder) that is matched to a bid job (or put on one with the CRM's job picker) is on that
   job's bid site for GrayCo STAFF: the sub's Activity card ("✓ Bid $X · ✉ e-mailed" / "✉ forwarded by …"), "subs engaged", Bids received with
   its files, rank / Accept / Decline like a portal bid. ONE record: the e-mail itself (gc_sub_bids_email) — read here at load time (nothing is
   copied, so bids already e-mailed show the day this ships); its id on the bid site is "em_<e-mail id>". The CRM award's portal copy
   (b_em_<id>, fromEmailBid) is the sub's own view and is not listed twice. Accept / Decline here is kept on the e-mail record (siteState)
   and shows as Selected in the CRM's 📨 Bids. Nothing here e-mails or texts the sub, and a sub never loads these (staff only). */
const EMB_STATE = ['partState', 'acceptLog', 'accept', 'accepted', 'rejected', 'partial', 'acceptedAmount', 'acceptedAt', 'acceptedBy', 'rejectedAt', 'rejectedBy', 'decidedAt', 'decidedBy', 'fileAmounts'];
function embLib(){ const BI = require('./bid-inbox.js'); return { kvGet: BI._lib.kvGet, kvCas: BI._lib.kvCas, KEY: BI._test.KV_SUBBIDS }; }
async function embItems(){ try { const L = embLib(), SBX = require('./_lib/subbids.js');
  let raw = arr(await L.kvGet(L.KEY)).filter(function(x){ return x && s(x.id) && x.kind !== 'unsorted' && !SBX.isOwnRec(x); });
  /* patch BIDSHOW: an e-mailed bid with no job that names ONE bid job exactly (its id, PO, full name, street address) is on it — read at load time, nothing written */
  if (raw.length) { let jobs = []; try { jobs = (await listRows([eq('collection', 'jobs')])).map(function(r){ return r.data || {}; }); } catch (e) { jobs = []; } if (jobs.length) raw = require('./_lib/bidshow.js').placeAll(raw, jobs); }   /* patch MAILQUOTE2: + a scored guess the e-mail does not back is off its job (Needs a job) */
  return raw.filter(function(x){ return s(x.jobId); }); } catch (e) { return []; } }   /* patch MAILQUOTE: GrayCo's own mail is never a bid */
/* patch MAILQUOTE: the e-mailed bid read at load time (_lib/mailquote.js) for ONE job — its own job, or another job one of its lines names
   (an e-mail pricing several jobs: "<id>~j-<job>") */
function embMQ(){ return require('./_lib/mailquote.js'); }
function embJobKey(id){ return 'j-' + low(id).replace(/[^a-z0-9]+/g, '-').slice(0, 26); }
async function embExpand(items, jobsOpt){
  const out = [];
  let jobs = jobsOpt || null;
  for (const x of items) {
    out.push({ x: x, jobId: s(x.jobId), part: '' });
    let v0 = null; try { v0 = embMQ().view(x); } catch (e) { v0 = null; }
    if (!v0 || !embMQ().forJob(v0, { po: '\u0000', title: '' }).multi) continue;
    if (!jobs) { try { jobs = (await listRows([eq('collection', 'jobs')])).map(function(r){ return r.data || {}; }).filter(function(j){ return j && j.id && !j.deleted && !j.deletedAt; }); } catch (e) { jobs = []; } }
    jobs.forEach(function(j){ if (s(j.id) === s(x.jobId)) return; const f = embMQ().forJob(v0, { po: s(j.poNumber || j.po), title: s(j.title) }); if (f.on) out.push({ x: x, jobId: s(j.id), part: embJobKey(j.id) }); });
  }
  return out;
}
function embAmount(x){ try { const v = embMQ().view(x); return v.amount == null ? null : v.amount; } catch (e) { return null; } }
function embSa(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string' && x; }) : []; }   /* patch MAILQUOTE: lists of words (arr() keeps objects only) */
async function embRecords(items, opt){
  opt = opt || {};
  if (!items.length) return [];
  const users = opt.users || (await listRows([eq('collection', 'users')])).map(function(r){ return r.data || {}; });
  const subsU = users.filter(function(u){ return u && u.id && u.role === 'sub'; });
  let crm = []; try { crm = crmSubList(await crmData()); } catch (e) { crm = []; }
  const SBX = require('./_lib/subbids.js'), MQ = embMQ();
  const jobCache = {};
  const out = [];
  for (const it of items) {
    const ent = it && it.x ? it : { x: it, jobId: s(it && it.jobId), part: '' }, x = ent.x;
    if (!jobCache[ent.jobId]) { try { const jr = await getRow('jobs', ent.jobId); jobCache[ent.jobId] = jr && jr.data ? jr.data : { id: ent.jobId }; } catch (e) { jobCache[ent.jobId] = { id: ent.jobId }; } }
    const jb = jobCache[ent.jobId];
    const v = MQ.view(x, { id: ent.jobId, po: s(jb.poNumber || jb.po), title: s(jb.title) });
    if (v.own) continue;
    const y = SBX.fixRec(x), sub = y.sub || {}, bd = v.bidder || {};
    /* the bidder: by the ORIGINAL sender's address (never a GrayCo address), then the exact company name — never a loose match */
    const email0 = low(sub.email), email = okEmail(email0) && !SBX.isStaffEmail(email0) ? email0 : '';
    const company = s(bd.company) || s(sub.company);
    let u = email ? subsU.find(function(z){ return low(z.email) === email; }) : null;
    if (!u && company) u = subsU.find(function(z){ return norm(z.company) && (norm(z.company) === norm(company) || norm(z.dbaName) === norm(company)); }) || null;
    const c = (email ? crm.find(function(r){ return [r.email, r.repEmail, r.contactEmail, r.billingEmail].some(function(e){ return low(e) === email; }); }) : null)
      || (company ? crm.find(function(r){ return norm(r.name || r.company) && norm(r.name || r.company) === norm(company); }) : null);
    const amt = v.amount;
    const docs = arr(x.files).map(function(f, i){ const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(f && f.ref)); return { id: 'emf' + i, name: s(f && f.name) || 'file', type: s(f && f.type), size: Number(f && f.size) || 0, crmRef: m ? m[1] : '', fromEmail: true }; });
    const fw = y.fwdBy && okEmail(low(y.fwdBy.email)) ? { email: low(y.fwdBy.email), name: s(y.fwdBy.name) } : null;
    const q = MQ.crmView(v), mine = v.multiJob ? embSa(v.multiJob.items) : null;
    const its = arr(q.items).filter(function(i2){ return !i2.otherJob && (!mine || mine.indexOf(i2.id) >= 0); });
    const rid = 'em_' + s(x.id) + (ent.part ? '~' + ent.part : '');
    const rec = { id: rid, jobId: ent.jobId, source: 'email', viaEmail: true, emailBidId: s(x.id), receivedVia: 'email', fwdBy: fw || undefined,
      userId: u ? s(u.id) : '', userName: s(bd.name) || s(sub.name) || (u ? s(u.name) : ''), userCompany: (u && s(u.company)) || company || (c && s(c.name || c.company)) || s(bd.name) || s(sub.name) || email,
      userEmail: email, contactName: s(bd.name) || s(sub.name), contactEmail: email, contactPhone: s(bd.phone), crmSubId: c ? s(c.id) : '', onPortal: !!u,
      trade: s(v.trade) || (u && arr(u.trades)[0] ? s(u.trades[0]) : '') || (c ? s(c.trade) : ''), tradeText: embSa(v.trades).length > 1 ? embSa(v.trades).join(' + ') : '',
      amount: amt == null ? 0 : amt, amountUnread: amt == null, basis: s(v.basis), check: !!v.check, checkWhy: s(v.checkWhy), quote: q,
      staffNotes: arr(q.staffNotes), lines: its.length >= 2 ? its.map(function(i2){ return { id: i2.id, desc: i2.label, amount: i2.amount, trade: i2.trade, spec: embSa(i2.scope).slice(0, 4).join(' · ').slice(0, 200) }; }) : undefined,
      scope: s(v.scopeText).slice(0, 3000), emailText: s(x.text).slice(0, 3000), inclusions: embSa(v.inclusions).concat(v.file ? embSa(v.file.inclusions) : []).join('; ').slice(0, 1500), exclusions: embSa(v.exclusions).concat(v.file ? embSa(v.file.exclusions) : []).join('; ').slice(0, 1500),
      notes: 'E-mailed to bids@' + (fw ? ' — forwarded by ' + (fw.name || fw.email) : '') + (s(y.subject) ? ' · subject: ' + s(y.subject).slice(0, 200) : ''),
      docs: docs, submittedAt: s(x.at), receivedAt: s(x.at).slice(0, 10), accepted: false, rejected: false, match: ent.part ? 'its line names this job' : s(x.match) };
    const st0 = ent.part ? (x.siteStateBy && x.siteStateBy[ent.part]) : x.siteState;
    const st = st0 && typeof st0 === 'object' ? st0 : null;
    if (st) EMB_STATE.forEach(function(k){ if (st[k] !== undefined) rec[k] = clone(st[k]); });
    const PA = x.partAwards && typeof x.partAwards === 'object' ? x.partAwards : null;
    const awarded = PA ? Object.keys(PA).some(function(k){ return k === ent.part || (!ent.part && !/^j-/.test(k)); }) : x.awarded === true && !ent.part;
    if (awarded) { rec.accepted = true; rec.crmAwardedAt = s(x.crmAwardedAt || x.awardedAt); if (!rec.acceptedBy) { rec.acceptedBy = 'GrayCo (🏆 awarded in the CRM)'; rec.acceptedAt = s(x.awardedAt); } }
    out.push(rec);
  }
  /* the files: signed links from the CRM's file store (staff only) */
  const refs = Array.from(new Set(out.reduce(function(a, r){ return a.concat(r.docs.map(function(d){ return d.crmRef; }).filter(Boolean)); }, [])));
  if (refs.length) {
    try { const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files', { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: SIGN_SECS, paths: refs }) });
      const m = {}; (r.ok ? await r.json() : []).forEach(function(z){ if (z && z.path && z.signedURL && !z.error) m[z.path] = sbUrl() + '/storage/v1' + z.signedURL; });
      out.forEach(function(rec){ rec.docs.forEach(function(d){ if (m[d.crmRef]) d.dataUrl = m[d.crmRef]; }); }); } catch (e) {}
  }
  out.forEach(function(rec){ rec.docs.forEach(function(d){ delete d.crmRef; }); });
  return out;
}
/* the staff 'bids' load: the rows + the e-mailed bids (each once) */
async function embMerge(rows){
  const list = rows.filter(function(d){ return !(d && d.fromEmailBid); });
  const items = await embItems();
  try { const L = embLib(), BI = require('./bid-inbox.js'); await require('./_lib/emailbidread.js').queue(items, { kvCas: L.kvCas, KEY: L.KEY, handOff: BI._lib.handOffJson }); } catch (e) {}   /* patch MAILQUOTE: files with no price in the body → read once */
  const em = await embRecords(await embExpand(items)).catch(function(){ return []; });
  const have = {}; list.forEach(function(d){ if (d && d.id) have[d.id] = 1; });
  return list.concat(em.filter(function(r){ return !have[r.id]; }));
}
async function embBidParts(who, b){
  const raw = s(b.id).replace(/^em_/, ''), sp = embMQ().splitId(raw), id = sp.id, L = embLib();
  const x = (await embItems()).find(function(y){ return s(y.id) === id; }); if (!x) throw Fail(404, 'No such bid.');
  const ent = sp.part ? (await embExpand([x])).find(function(e){ return e.part === sp.part; }) : { x: x, jobId: s(x.jobId), part: '' };
  if (!ent) throw Fail(404, 'No such bid.');
  const job = await bmJob(ent.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  const rec0 = (await embRecords([ent]))[0]; if (!rec0) throw Fail(404, 'No such bid.');
  if (b.preview) return { ok: true, parts: BPT().view(rec0, 'bids'), summary: BPT().summary(rec0, 'bids') };
  const by = { email: who.email, name: s(who.profile && who.profile.name) || who.email };
  const r = BPT().decide(rec0, 'bids', { accept: b.accept, decline: b.decline, reopen: b.reopen, amounts: b.amounts, reason: b.reason }, by);
  if (!r.ok) throw Fail(400, r.error);
  const st = {}; EMB_STATE.forEach(function(k){ if (r.rec[k] !== undefined) st[k] = clone(r.rec[k]); });
  let hit = false;
  await L.kvCas(L.KEY, function(v){ const l = arr(v); const y = l.find(function(z){ return z && s(z.id) === id; }); if (!y) return undefined;
    if (sp.part) { y.siteStateBy = Object.assign({}, y.siteStateBy || {}); y.siteStateBy[sp.part] = st; } else { y.siteState = st; if (!y.awarded) y.selected = !!r.rec.accepted; }
    y.siteBy = who.email; y.siteAt = new Date().toISOString(); hit = true; return l; });
  if (!hit) throw Fail(404, 'No such bid.');
  const x2 = (await embItems()).find(function(y){ return s(y.id) === id; }) || x;
  return { ok: true, summary: r.sm, mail: { sent: false, skipped: 'an e-mailed bid — GrayCo never e-mails the sub by itself (tell them yourself, or 🏆 Award in the CRM)' }, record: (await embRecords([Object.assign({}, ent, { x: x2 })]))[0] };
}
/* patch MAILQUOTE: ✎ GrayCo corrects an e-mailed bid's amount / basis / trade on the bid site (staff with the bid role; logged who / when) */
async function embQuoteEdit(who, b){
  const sp = embMQ().splitId(s(b.id).replace(/^em_/, '')), L = embLib();
  const x = (await embItems()).find(function(y){ return s(y.id) === sp.id; }); if (!x) throw Fail(404, 'No such bid.');
  const job = await bmJob(x.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  let res = null;
  await L.kvCas(L.KEY, function(v){ const l = arr(v); const y = l.find(function(z){ return z && s(z.id) === sp.id; }); if (!y) return undefined;
    res = embMQ().edit(y, { amount: b.amount, basis: b.basis, trade: b.trade }, { email: who.email, name: s(who.profile && who.profile.name) || who.email });
    return res.ok && !res.same ? l : undefined; });
  if (!res || !res.ok) throw Fail(400, (res && res.error) || 'Could not save.');
  const x2 = (await embItems()).find(function(y){ return s(y.id) === sp.id; }) || x;
  const ent = sp.part ? ((await embExpand([x2])).find(function(e){ return e.part === sp.part; }) || { x: x2, jobId: s(x2.jobId), part: '' }) : { x: x2, jobId: s(x2.jobId), part: '' };
  return { ok: true, changes: res.changes, record: (await embRecords([ent]))[0] };
}
/* patch MAILQUOTE2 (owner 12/10: "this is for belltower not this job"): ↔ Move an e-mailed bid to another bid job (or back to "Needs a job",
   jobId '') — staff who manage bids on the job it is on (bmRole: admin / estimator / office / that job's PM; by role, never by name); the move
   is kept on the record (x.jobLog, _lib/bidmove.js) — nothing is deleted. The whole e-mail moves (all its trade rows). */
async function embMove(who, b){
  const sp = embMQ().splitId(s(b.id).replace(/^em_/, '')), L = embLib();
  const x = (await embItems()).find(function(y){ return s(y.id) === sp.id; }); if (!x) throw Fail(404, 'No such bid.');
  const job = await bmJob(x.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  const to = s(b.jobId).slice(0, 80); let toJob = null;
  if (to) { const r = await getRow('jobs', to).catch(function(){ return null; }); toJob = r && r.data; if (!toJob || toJob.deleted || toJob.deletedAt || /^(deleted|archived)$/i.test(s(toJob.status))) throw Fail(404, 'That bid job was not found.'); }
  let res = null;
  await L.kvCas(L.KEY, function(v){ const l = arr(v); const y = l.find(function(z){ return z && s(z.id) === sp.id; }); if (!y) return undefined;
    if (!s(y.jobId) && s(x.jobId)) { y.jobId = s(x.jobId); y.jobTitle = s(x.jobTitle); y.match = s(x.match); }   /* it was on this job at load time (exact placement): the move starts from there */
    res = require('./_lib/bidmove.js').apply(y, { jobId: to, jobTitle: toJob ? s(toJob.title) : '' }, { email: who.email, name: s(who.profile && who.profile.name) || who.email }, b.why);
    return res.ok && !res.same ? l : undefined; });
  if (!res || !res.ok) throw Fail(400, (res && res.error) || 'Not moved.');
  return { ok: true, same: !!res.same, id: s(b.id), from: s(x.jobId), to: to, toTitle: toJob ? s(toJob.title) : '' };
}

/* ═══ patch BIDSITEOK: client error reporting — "some subs say it doesnt work". The bid site POSTs its own uncaught errors and its failed calls
   (status ≥ 400 other than the expected 401 / 409) to 'client-error'; they are kept in gc_kv gc_bidsite_errlog (the newest 300, the same
   error counted, not repeated): the message, the action, the status, the build, the browser family, the time and a hash of who (never an
   e-mail, a phone number or an amount — they are blanked). Written here with the service key; rate-limited per sub and per address.
   Read: 'client-errors', GrayCo staff only. No timers anywhere — only when something actually failed. */
const CE_KEY = 'gc_bidsite_errlog', CE_MAX = 300;
function ceClean(v, n){
  return s(v).replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '[e-mail]').replace(/eyJ[\w-]{8,}\.[\w-]+\.[\w-]+/g, '[token]')
    .replace(/(https?:\/\/[^\s?#'"]+)[?#][^\s'"]*/g, '$1').replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, '$[n]').replace(/\+?\d[\d ().-]{6,}\d/g, '[n]').replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, '[n]')
    .replace(/\s+/g, ' ').slice(0, n);
}
function ceUa(ua){
  ua = s(ua);
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /SamsungBrowser/.test(ua) ? 'Samsung' : /Edg\//.test(ua) ? 'Edge' : /CriOS/.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return dev + ' ' + br;
}
function ceWho(id){ return id ? crypto.createHash('sha256').update('gc-bidsite-errlog|' + s(id)).digest('hex').slice(0, 12) : ''; }
async function ceRead(key){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + (key || CE_KEY), { headers: H() });
  if (!r.ok) return null;
  const rows = await r.json().catch(function(){ return null; }); if (!Array.isArray(rows)) return null;
  let v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return { rows: arr(v && v.rows), value: v, at: s(rows[0] && rows[0].updated_at), exists: !!rows[0] };
}
/* patch ERRDIGEST: read → change → write only if nobody wrote in between (updated_at), 4 tries — for the log and the digest alike */
async function ceCas(key, change){
  for (let i = 0; i < 4; i++) {
    const cur = await ceRead(key); if (!cur) return { ok: false };
    const next = change(cur); if (next === undefined) return { ok: true };
    const now = new Date().toISOString();
    const w = cur.exists
      ? await fetch(sbUrl() + '/rest/v1/gc_kv?key=eq.' + key + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: next, updated_at: now }) })
      : await fetch(sbUrl() + '/rest/v1/gc_kv', { method: 'POST', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ key: key, value: next, updated_at: now }) });
    if (w.ok) { const back = await w.json().catch(function(){ return []; }); if (!cur.exists || (Array.isArray(back) && back.length)) return { ok: true }; }
  }
  return { ok: false };
}
async function ceLog(row){
  const sig = [row.kind, row.msg, row.call, row.status, row.build, row.where].join('|');
  const r = await ceCas(CE_KEY, function(cur){
    const list = cur.rows.slice(), have = list.find(function(x){ return x && [x.kind, x.msg, x.call, x.status, x.build, x.where].join('|') === sig; });
    if (have) { have.n = (Number(have.n) || 1) + 1; have.last = row.at; if (row.who && have.who !== row.who) have.others = Math.min(999, (Number(have.others) || 0) + 1); }
    else list.push(row);
    return { v: 1, rows: list.slice(-CE_MAX) };
  });
  /* patch ERRDIGEST: the PII-free digest (gc_kv gc_bidsite_errdigest, class 'staff' — read like 'projects' / 'leads'; see _lib/errdigest.js).
     Only kind / call / status / route name / a re-scrubbed message go in — never who, the browser, the build or the full where. */
  if (r.ok) { try { const ED = require('./_lib/errdigest.js'); await ceCas(ED.KEY, function(cur){ return ED.fold(cur.value, { kind: row.kind, call: row.call, status: row.status, where: row.where, msg: row.msg }); }); } catch (e) {} }
  return r;
}
async function clientError(body, event, whoId){
  const row = { who: ceWho(whoId), kind: s(body.kind) === 'call' ? 'call' : s(body.kind) === 'download' ? 'download' : 'error',   /* patch DLFIX: a failed file download */ msg: ceClean(body.message, 300), where: ceClean(body.where, 160), call: s(body.call).replace(/[^\w:-]/g, '').slice(0, 40),
    status: Math.max(0, Math.min(999, parseInt(body.status, 10) || 0)), build: s(body.build).replace(/[^\w.-]/g, '').slice(0, 60), ua: ceUa(gcHeader(event, 'user-agent')), at: new Date().toISOString(), n: 1 };
  if (!row.msg && !row.call) return { ok: true, skipped: true };
  return ceLog(row);
}
/* patch ERRDIGEST: a SERVER-side failure of the bid site's main actions (subportal.js / bid-hub.js: a 5xx answer or a throw) → the same
   log + digest, kind 'server': the action name, the status and the error's class + short message (scrubbed like the digest). Called by the
   top-level handler wrappers only after the answer is made — the answer never changes; a failure here is swallowed (2.5 s at most). */
const SE_SKIP = /^(client-error|client-errors)$/;
async function serverError(where, action, status, err){
  try {
    action = s(action).replace(/[^\w:-]/g, '').slice(0, 40); if (SE_SKIP.test(action)) return { ok: true, skipped: true };
    const ED = require('./_lib/errdigest.js');
    const cls = err && err.name ? s(err.name).replace(/[^\w]/g, '').slice(0, 40) : '';
    const msg = ED.scrub(ceClean((cls ? cls + ': ' : '') + s(err && err.message ? err.message : err || ('HTTP ' + status)), 300), 300);
    const row = { who: '', kind: 'server', msg: msg, where: ED.whereOf(where), call: action, status: Math.max(0, Math.min(999, parseInt(status, 10) || 0)), build: 'server', ua: 'server', at: new Date().toISOString(), n: 1 };
    let to = null;
    const r = await Promise.race([ceLog(row), new Promise(function(res){ to = setTimeout(function(){ res({ ok: false, timeout: true }); }, 2500); })]);
    if (to) clearTimeout(to);
    return r;
  } catch (e) { return { ok: false }; }
}

/* ═══ patch MANUALBID (owner 12/3) — "needed to be able to add manual bids here so i can estimate better, make sure it works together"
   The bid site's ACTIVITY card per sub: ＋ Enter bid (a bid that came by e-mail / phone / PDF), or ＋ a sub not listed (a CRM sub, or a new
   name + trade). Stored exactly like the BIDMANUAL "outside the portal" bid (bids / mquotes rows, source 'manual', manual: true, enteredBy),
   so it compares, accepts, goes into the estimate, 🏆 awards and adds the sub to the job like a portal bid.
   · bid-manual-edit     change it — every change kept in history[] (who / when / from → to) and the log; refused once accepted or awarded
   · bid-manual-withdraw withdraw (archived: withdrawn: true, kept for good, never deleted) or ↩ restore; refused once accepted or awarded
   · bid-manual-gone     the job's withdrawn manual bids (staff), for the Withdrawn list
   Nothing here e-mails or texts the sub (they did not submit on the portal); a withdrawn bid leaves every list (bid site, the sub's own
   account, the CRM's 📨 Bids, awards, counts, rank sharing). Who: bmRole (admin / estimator / office / the job's PM — roles, never names). */
const MB_KEEP = ['log', 'history', 'withdrawn', 'withdrawnAt', 'withdrawnBy', 'withdrawnWhy', 'restoredAt', 'restoredBy', 'crmSubId', 'pickedFrom', 'editedAt', 'editedBy'];
MB_KEEP.push('comments', 'notesSeenAt', 'notesSentAt', 'notesSubSeenAt', 'bnToken', 'revisions', 'revisesEmail', 'revisedBy');   /* patch BIDNOTE: the bid's notes thread is the server's (bid-note) — a page's save never changes it */
function bmGone(d){ return !!(d && d.withdrawn === true); }
function bmLocked(d, kind){
  const ap = d && d.appliedToJob;
  if (s(d && d.crmAwardedAt) || (ap && typeof ap === 'object' && s(ap.pid) && !ap.revertedAt && !ap.cancelledAt)) return 'It is awarded — take the award off first (CRM → 📨 Bids → Undo award).';
  if (d.accepted === true || /^(accepted|partial)$/.test(s(d.status))) return 'It is accepted — undo the accept first.';
  try { if (BPT().summary(d, kind).accepted > 0) return 'Part of it is accepted — undo the accept first.'; } catch (e) {}
  return '';
}
async function bmManualRow(who, b){
  const kind = s(b.kind); if (!BM_KINDS[kind]) throw Fail(400, 'Bid or material quote?');
  const row = okId(s(b.id)) ? await getRow(kind, s(b.id)) : null; if (!row) throw Fail(404, 'No such bid.');
  const d = Object.assign({}, row.data || {});
  if (!d.manual) throw Fail(409, 'Only a bid GrayCo entered by hand is changed here — a portal bid is the sub\'s own.');
  const job = await bmJob(d.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  return { kind: kind, d: d, job: job, by: { email: who.email, name: s(who.profile && who.profile.name) || who.email } };
}
const MB_FIELDS = ['userCompany', 'userName', 'userEmail', 'userPhone', 'contactName', 'contactEmail', 'contactPhone', 'trade', 'amount', 'lines', 'inclusions', 'exclusions', 'scope', 'validUntil', 'leadTime', 'receivedAt', 'receivedVia', 'notes', 'docs', 'subtotal', 'tax', 'freight', 'total', 'submittedAt'];
function mbShow(k, v){ if (v == null || v === '') return null; if (k === 'docs') return arr(v).map(function(f){ return s(f && (f.name || f.fileName)); }); if (k === 'lines') return arr(v).map(function(l){ return s(l && l.desc) + ' ' + (l && l.qty) + ' × ' + (l && l.unitPrice); }); return typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; }
async function bidManualEdit(who, b){
  const x = await bmManualRow(who, b), kind = x.kind, d = x.d;
  if (bmGone(d)) throw Fail(409, 'It is withdrawn — ↩ Restore it first.');
  const lk = bmLocked(d, kind); if (lk) throw Fail(409, lk);
  const linked = !!s(d.userId);
  const inp = { company: d.userCompany, contact: d.contactName, email: d.contactEmail, phone: d.contactPhone, trade: d.trade, amount: d.amount, inclusions: d.inclusions, exclusions: d.exclusions,
    validUntil: d.validUntil, leadTime: d.leadTime, receivedAt: d.receivedAt, via: d.receivedVia, notes: d.notes, docs: d.docs, lines: d.lines, tax: d.tax, freight: d.freight };
  ['company', 'contact', 'email', 'phone', 'trade', 'amount', 'inclusions', 'exclusions', 'validUntil', 'leadTime', 'receivedAt', 'via', 'notes', 'docs', 'lines', 'tax', 'freight'].forEach(function(k){ if (b[k] !== undefined) inp[k] = b[k]; });
  if (kind === 'mquotes' && b.amount !== undefined && b.lines === undefined) inp.lines = [];   /* a new total on a quote with no itemized lines → one line */
  if (kind === 'bids' && b.lines !== undefined && !arr(b.lines).length && b.amount === undefined) inp.amount = d.amount;
  if (linked) { inp.company = d.userCompany; inp.email = d.contactEmail || d.userEmail; }   /* on a portal account — the account's name / e-mail stay */
  const m = BPT().manualRecord(kind, Object.assign(inp, { jobId: d.jobId }), x.by, { id: d.id });
  if (m.error) throw Fail(400, m.error);
  const n = m.rec; cleanFiles(n);
  if (!day10(b.receivedAt) && b.receivedAt === undefined) n.submittedAt = d.submittedAt;
  const changes = {};
  MB_FIELDS.forEach(function(k){
    if (linked && /^user/.test(k)) return;
    const a = d[k] === undefined || d[k] === '' ? null : d[k], c = n[k] === undefined || n[k] === '' ? null : n[k];
    if (JSON.stringify(a) === JSON.stringify(c)) return;
    if (k !== 'submittedAt' && k !== 'scope' && k !== 'subtotal' && !(linked && /^contactEmail$/.test(k))) changes[k] = { from: mbShow(k, a), to: mbShow(k, c) };
    if (c == null) delete d[k]; else d[k] = n[k];
  });
  if (!Object.keys(changes).length) return { ok: true, unchanged: true, record: (await signAll({ r: (await getRow(kind, d.id)).data })).r };
  if (changes.docs && d.read) delete d.read;   /* a new PDF → GrayCo reads it again */
  const at = new Date().toISOString();
  d.history = arr(d.history).concat([{ at: at, by: x.by.email, name: x.by.name, changes: changes }]).slice(-200);
  const say = Object.keys(changes).map(function(k){ const c = changes[k]; return k === 'amount' || k === 'total' ? k + ' ' + BPT().usd(c.from || 0) + ' → ' + BPT().usd(c.to || 0) : k; }).join(', ');
  d.log = arr(d.log).concat([{ at: at, by: x.by.email, what: '✎ Edited — ' + say }]).slice(-300);
  Object.assign(d, { updatedAt: at, editedAt: at, editedBy: x.by.email });
  if (JSON.stringify(d).length > MAX_ROW) throw Fail(413, 'That record is too big to save.');
  await bmSave(kind, d, who.email);
  return { ok: true, changed: Object.keys(changes), record: (await signAll({ r: d })).r };
}
async function bidManualWithdraw(who, b){
  const x = await bmManualRow(who, b), kind = x.kind, d = x.d, at = new Date().toISOString();
  if (b.undo === true) {
    if (!bmGone(d)) return { ok: true, record: (await signAll({ r: d })).r };
    d.withdrawn = false; d.restoredAt = at; d.restoredBy = x.by.email;
    d.history = arr(d.history).concat([{ at: at, by: x.by.email, name: x.by.name, changes: { withdrawn: { from: true, to: false } } }]).slice(-200);
    d.log = arr(d.log).concat([{ at: at, by: x.by.email, what: '↩ Restored (was withdrawn ' + s(d.withdrawnAt).slice(0, 10) + ')' }]).slice(-300);
  } else {
    if (bmGone(d)) return { ok: true, record: (await signAll({ r: d })).r };
    const lk = bmLocked(d, kind); if (lk) throw Fail(409, lk);
    const why = s(b.reason).slice(0, 300);
    Object.assign(d, { withdrawn: true, withdrawnAt: at, withdrawnBy: x.by.email, withdrawnWhy: why });
    d.history = arr(d.history).concat([{ at: at, by: x.by.email, name: x.by.name, changes: { withdrawn: { from: false, to: true } }, why: why }]).slice(-200);
    d.log = arr(d.log).concat([{ at: at, by: x.by.email, what: '🗄 Withdrawn — kept, never deleted' + (why ? ': ' + why : '') }]).slice(-300);
  }
  d.updatedAt = at;
  await bmSave(kind, d, who.email);
  return { ok: true, withdrawn: bmGone(d), record: (await signAll({ r: d })).r };
}
async function bidManualGone(who, b){
  const job = await bmJob(b.jobId), perm = await bmRole(who, job); if (!perm.can) throw Fail(403, perm.why);
  const out = {};
  for (const kind of ['bids', 'mquotes']) {
    const rows = (await listRows([eq('collection', kind), eq('job_id', s(job.id))]).catch(function(){ return []; })).map(function(r){ return r.data || {}; }).filter(bmGone);
    out[kind] = rows.length ? Object.values(await signAll(Object.assign({}, rows))) : [];
  }
  return { ok: true, bids: out.bids, mquotes: out.mquotes };
}
/* a new account (invite link, or a sign-up with the same e-mail once it is confirmed) → the manual bids / quotes GrayCo entered for it */
async function bmLinkSignup(profile, inviteData){
  if (!profile || !profile.id) return 0;
  const email = low(profile.email), want = {}; arr(inviteData && inviteData.manual).forEach(function(x){ want[s(x.kind) + '/' + s(x.id)] = 1; });
  const rows = [], at = new Date().toISOString();
  for (const kind of ['bids', 'mquotes']) {
    (await listRows([eq('collection', kind)]).catch(function(){ return []; })).filter(function(r){ return !r.user_id; })
      .forEach(function(r){ const d = r.data || {}; if (!d.manual || s(d.userId) || rows.some(function(x){ return x.collection === kind && x.id === d.id; })) return;
        if (!(want[kind + '/' + s(d.id)] || (okEmail(email) && low(d.contactEmail) === email))) return;
        rows.push(rowFor(kind, Object.assign({}, d, { userId: profile.id, userEmail: email, userName: s(d.contactName) || s(profile.name), linkedAt: at, linkedVia: want[kind + '/' + s(d.id)] ? 'invite sign-up' : 'sign-up (same e-mail)',
          log: arr(d.log).concat([{ at: at, by: 'sign-up', what: '🔗 ' + (s(profile.company) || email) + ' signed up — the bid is on their account now' }]) }))); });
  }
  if (rows.length) await upsertRows(rows, email);
  return rows.length;
}

/* patch DOORGUARD: every GrayCo person is "admin" to this code; what each may really see and do here is by their ROLE in the CRM. Admins, the office, estimators:
   everything. PMs, superintendents and Assistant PMs: the bids and papers of the subs; a bid is decided, and a job closed, by the rule of the CRM (bmRole). Anybody
   else (field crew, marketing, a role nobody knows): the bid jobs and their plans, nothing of the subs, and nothing is changed. */
const ONLY_LOOK = /^(me|bid-perm|load|translate|plans-zip|scope-pack|link-state|file-url|takeoffs|my-work|bid-intent|my-bidstate|notes-read)$/, LOOK_KEYS = /^(users|jobs|questions|activity|acks|plans:.+)$/;
const PPL = { at: 0, l: null };
async function deskOf(who, ctx){
  if (ctx.desk) return ctx.desk;
  const w = await sbkWho(who); if (!w.ok) throw Fail(503, 'Could not check your sign-in just now. Try again.');
  let users = PPL.at > Date.now() - 20000 ? PPL.l : null; try { if (!users) { users = arr((await kvRead(['users'])).users); PPL.l = users; PPL.at = Date.now(); } } catch (e) { if (!w.admin && !w.office) throw Fail(503, 'Could not check your sign-in just now. Try again.'); users = []; }
  const row = (await staffList()).find(function(x){ return x.email === who.email; }) || {};
  ctx.desk = DG().may({ ok: true, email: who.email, role: w.role, profile: w.profile || row.profile, admin: w.admin || w.exec, office: w.office }, { users: users });
  /* no role written down anywhere yet: the person a bid job names as its PM / estimator works like one */
  if (!ctx.desk.sub && !ctx.desk.off && !s(w.profile || row.profile) && !users.some(function(u){ return u && low(u.email) === who.email && s(u.role || u.title); })
    && (await listRows([eq('collection', 'jobs')])).some(function(r){ const j = r.data || {}, me = s(who.profile && who.profile.id); return onJob(j, who.email) || (!!me && [j.pmId, j.estimatorId].map(s).indexOf(me) > -1); })) ctx.desk = Object.assign({}, ctx.desk, { sub: true });
  return ctx.desk;
}
async function deskGate(who, action, body, ctx){
  if (!who || !who.isAdmin) return;
  const d = await deskOf(who, ctx); if (d.sub) return;
  if (!ONLY_LOOK.test(action)) throw Fail(403, DG().REFUSE);
  if (action === 'load') ctx.lookOnly = true;
}
/* deciding or taking away a sub's bid, closing a bid job, letting a sub in or out: checked again here, whatever the page showed */
async function deskSave(who, key, upsert, del, existing, ctx){
  const d = await deskOf(who, ctx); if (d.office) return;
  if (key === 'users') {
    const no = 'Only an admin or the office approves or removes a sub\'s account.';
    if (del.some(function(id){ const o = existing[id] && existing[id].data; return o && (o.role === 'sub' || o.role === 'supplier'); })) throw Fail(403, no);
    for (const x of upsert) { const o = existing[x.id] && existing[x.id].data; if ((o ? o.role : x.role) === 'admin') { if (x.id !== s(who.profile && who.profile.id) && o && JSON.stringify(Object.assign({}, o, x)) !== JSON.stringify(o)) throw Fail(403, 'Only an admin or the office changes another person\'s profile.'); continue; }
      if (o ? (o.approved === true) !== (x.approved === true) || (o.bidsRevoked === true) !== (x.bidsRevoked === true) : x.approved === true) throw Fail(403, no); }
    return;
  }
  if (key !== 'bids' && key !== 'mquotes' && key !== 'jobs') return;
  const memo = {}, can = async function(jobId, job){ jobId = s(jobId); if (!memo[jobId]) { if (!job) { const r = okId(jobId) ? await getRow('jobs', jobId) : null; job = r && r.data; } memo[jobId] = await bmRole(who, job); } if (!memo[jobId].can) throw Fail(403, memo[jobId].why); };
  if (key === 'jobs') {
    for (const id of del) if (existing[id]) await can(id, existing[id].data);
    for (const x of upsert) { const o = existing[x.id] && existing[x.id].data; if (o && low(o.status) !== low(x.status) && /^(won|lost|closed|archived)$/.test(low(x.status))) await can(x.id, o); }
    return;
  }
  const amt = function(b){ return JSON.stringify([b.amount, b.total, b.lines, b.alternates, b.fileAmounts].map(function(v){ return v === undefined ? null : v; })); };
  for (const id of del) if (existing[id]) await can(existing[id].data.jobId);
  for (const x of upsert) { const o = (existing[x.id] && existing[x.id].data) || {};
    if ((x.accepted === true) !== (o.accepted === true) || (x.rejected === true) !== (o.rejected === true) || (s(x.status) !== s(o.status) && /accept|award|declin|reject|withdraw/i.test(s(x.status) + ' ' + s(o.status))) || (existing[x.id] && amt(Object.assign({}, o, x)) !== amt(o))) await can(o.jobId || x.jobId); }
}

async function spHandler(event) {
  const headers = gcCors(event);
  const J = function(code, body){ const r = { statusCode: code, headers: headers, body: JSON.stringify(body) }; if (code < 300 && !event.__gcNcStaff) r._gcNc = true; return r; };   /* patch BIDNOCUST: anyone but GrayCo staff → the customer's name scrubbed (exports.handler) */
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  { const sc = event.httpMethod === 'GET' && event.queryStringParameters ? s(event.queryStringParameters['signup-confirm']) : '';   /* SIGNUPVERIFY: the confirm link's page */
    if (sc) return DG().code(sc) ? DG().page(svPage(DG().code(sc))) : DG().deadPage(); }   /* patch DOORGUARD */
  { const tc = event.httpMethod === 'GET' && event.queryStringParameters ? s(event.queryStringParameters['team-confirm']) : '';   /* patch PORTALTEAM: the confirm link's page */
    if (tc) return DG().code(tc) ? DG().page(teamConfirmPage(DG().code(tc))) : DG().deadPage(); }   /* patch DOORGUARD */
  if (event.httpMethod !== 'POST') return J(405, { error: 'Method not allowed' });
  if (!svcKey()) return J(500, { error: 'SUPABASE_SERVICE_KEY is not set on Netlify.' });
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { error: 'Invalid JSON' }); }
  if (!body || typeof body !== 'object') return J(400, { error: 'Invalid request' });
  const action = s(body.action);
  try {
    /* patch SUBBLOCK: sign-up / resend / reset / new-account requests for a ⛔ blocked sub's e-mail (or company domain) are refused */
    if (/^(register|signup-resend|signup-confirm-code|reset-password|reacct-request)$/.test(action) && okEmail(low(body.email))) await sbkRefuse([low(body.email)], body.lang === 'es' || (body.profile && body.profile.lang === 'es'));
    if (action === 'register') {
      if (limited(ipOf(event), 24)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });   /* SUBREORDER: the form's e-mail check is a 2nd call per tap (was 12) */
      return J(200, await register(body));
    }
    if (action === 'signup-confirm') {   /* SIGNUPVERIFY */
      if (limited(ipOf(event), 20)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      const pf = await svConfirm(body.token, body.password);
      return J(200, Object.assign({ ok: true, approved: pf.approved === true }, pf.__own ? {} : { needPassword: true, message: 'Confirmed. Tap "Forgot password" on the sign-in page to pick your password.' }));
    }
    if (action === 'signup-confirm-code') {   /* patch LATECODE: the 6-digit code from the GrayCo text */
      if (limited(ipOf(event), 10)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      const pf = await svConfirmCode(body.email, body.code);
      return J(200, { ok: true, approved: pf.approved === true });
    }
    if (action === 'signup-resend') {   /* SIGNUPVERIFY: "Resend link" (the same answer whether or not the address is waiting) */
      if (limited(ipOf(event), 8)) return J(429, { error: 'Please wait a minute before asking for another e-mail.' });
      return J(200, await require('./_lib/evenpace.js').even(function(){ return svResend(body.email, { text: true }); }));   /* patch EVENTIME */   /* patch LATECODE: + a fresh text code to the cell on the sign-up */
    }
    if (action === 'team-confirm') {   /* patch PORTALTEAM (security): the domain sign-up's e-mail confirm → access */
      if (limited(ipOf(event), 20)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      const m = await TEAM().confirm(body.token, async function(m0){ const u0 = await authByEmail(low(m0.email)); if (!u0) return; await mailboxPassword(u0.id, m0.email, body.password); });   /* patch DOORGUARD */
      return J(200, { ok: true, company: s(m.companyName) });
    }
    if (action === 'pw-text-start' || action === 'pw-text-verify') {   /* patch BIDPATH PWTEXT: "📱 Text me a code to reset" (owner 12/16) — never a lockout */
      if (okEmail(low(body.email))) await sbkRefuse([low(body.email)], body.lang === 'es');
      if (limited('pwtext|' + ipOf(event), 120)) { await new Promise(function(r){ setTimeout(r, 1500); }); }   /* a robot is slowed, never refused */
      const PT = pwTextLib();
      return J(200, action === 'pw-text-start' ? await PT.start(body.email, ipOf(event)) : await PT.verify(body.email, body.code, body.password));
    }
    if (action === 'reset-password') {   /* patch RESETMAIL */
      if (limited(ipOf(event), 20)) return J(429, { error: 'Please wait a minute before asking for another e-mail.' });
      return J(200, await require('./_lib/evenpace.js').even(function(){ return resetPassword(body); }));   /* patch EVENTIME */
    }
    if (action === 'reacct-request' || action === 'reacct-status') {   /* patch SUBREACCT: "Request a new account" (an owner approves) and its answer */
      if (limited(ipOf(event), action === 'reacct-request' ? 8 : 60)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      const RA = require('./_lib/subreacct.js');
      return J(200, action === 'reacct-request' ? await RA.request(body) : await RA.status(body));
    }
    if (action === 'trade-list') {   /* patch SIGNUPPAPERS: the sign-up's trade buttons — GrayCo's list + the trades of the CRM's subs */
      if (limited(ipOf(event), 60)) return J(429, { error: 'Too many tries.' });
      return J(200, await tradeList(s(body.kind) === 'supplier' ? 'supplier' : s(body.kind) === 'sub' ? 'sub' : ''));   /* patch SUBTRADES: the master list (grouped) + the service areas */
    }
    if (action === 'signup-doc-read') {   /* patch COIREAD: a COI / workers' comp exemption picked on the sign-up is read at once (nothing kept; about that file only) */
      if (limited('docread|' + ipOf(event), 30)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      return J(200, await require('./_lib/coiread.js').readUpload(body));
    }
    if (action === 'signup-lic-upload') {   /* patch TRADELIC: the sign-up's license file goes up before the account exists (pre/lic/…, a ticket for register) */
      if (limited('licup|' + ipOf(event), 20)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      return J(200, await TL().preUpload(body, tlDeps()));
    }
    if (action === 'signup-upload' || action === 'signup-papers') {   /* patch SIGNUPPAPERS */
      if (limited(ipOf(event), 60)) return J(429, { error: 'Too many tries. Wait a few minutes and try again.' });
      return J(200, action === 'signup-upload' ? await signupUpload(body) : await signupPapers(body));
    }
    if (action === 'invite-info') {
      if (limited(ipOf(event), 40)) return J(429, { error: 'Too many tries. Wait a few minutes.' });
      const inv = await findInvite(body.invite, body.job);
      if (!inv) return J(200, { ok: false });
      if (await SBK().isBlocked(low(inv.data && inv.data.email))) return J(200, { ok: false });   /* patch SUBBLOCK: a blocked sub's link is no link */
      if (!(inv.data && inv.data.manual)) { try { const ar = (await listRows([eq('collection', 'users'), eq('email', low(inv.data && inv.data.email))]))[0]; if (ar && require('./_lib/invonce.js').statusOf(ar.data, null)) return J(200, { ok: false, held: true }); } catch (e) {} }   /* patch INVONCE: a link to a sub not approved in the portal is off until GrayCo approves them */
      if (inv.job_id === 'signup') return J(200, { ok: true, email: /^sms:/.test(s(inv.data.email)) ? '' : s(inv.data.email), jobTitle: 'the GrayCo bid site — every public bid job' });   /* patch BIDINVITE: a 📨 sign-up link */
      const job = await getRow('jobs', inv.job_id);
      return J(200, { ok: true, email: s(inv.data.email), jobTitle: job && !isDraft(job.data) ? s(job.data.title) : '', trades: job && !isDraft(job.data) ? (Array.isArray(inv.data.trades) ? inv.data.trades : []).map(s).filter(Boolean).slice(0, 20) : [] });   /* patch INVONCE: the trades THIS invite is for */
    }

    if (action === 'takeoffs' && body.mt) {   /* patch MEASURE: a measure ticket from portal.grayco-cs.com (no bid-site sign-in) */
      if (limited(ipOf(event), 120)) return J(429, { error: 'Too many tries. Wait a minute.' });
      return J(200, await takeoffsAct(null, body));
    }
    if (action === 'client-error') {   /* patch BIDSITEOK: the bid site's own errors (signed in or not) — rate-limited per address and per sub */
      if (limited('ce:' + ipOf(event), 30)) return J(200, { ok: true, limited: true });
      let id = ''; try { const t = await tokenUser(event); id = s(t.uid) || low(t.email); } catch (e) { id = ''; }
      if (id && limited('ces:' + id, 20)) return J(200, { ok: true, limited: true });
      return J(200, await clientError(body, event, id));
    }
    const who = await whoAmI(event);
    if (who && who.isAdmin) event.__gcNcStaff = true; else event.__gcNcWho = who && who.profile ? { name: s(who.profile.name), company: s(who.profile.company), contact: s(who.profile.contactName || who.profile.contact) } : null;   /* patch BIDNOCUST */
    const ctx = {};
    await deskGate(who, action, body, ctx);   /* patch DOORGUARD */
    if (action === 'client-errors') {   /* patch BIDSITEOK: read the log — GrayCo staff only */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      const cur = await ceRead(); if (!cur) return J(503, { error: 'The error log could not be read.' });
      return J(200, { ok: true, rows: cur.rows.slice().reverse() });
    }
    if (action === 'me') {
      if (!who.profile) return J(200, { user: null, error: 'This sign-in has no subcontractor portal account. Register first, or call GrayCo ' + OFFICE_PHONE + '.' });
      const fin = !who.isAdmin && stMustFinish(who.profile) ? stMissing(who.profile) : [];   /* patch SUBTRADES: the "Finish your profile" step */
      /* patch BIDUPD (owner: "don't show 'a new bid site is ready' for anyone but me"): owner: true only for GrayCo staff in the Owner
         tier (_lib/exec.js — gc_staff role admin, not an Executive; by role, never a name). Subs / suppliers are never Owners. */
      let bidOwner = false;
      if (who.isAdmin) { try { bidOwner = !!(await require('./_lib/exec.js').isOwner(who)); } catch (e) { bidOwner = false; } }
      return J(200, { user: who.isAdmin ? who.profile : Object.assign({}, require('./_lib/signupdeny.js').subView(who.profile) /* patch DENYREASON: no staff names */, { mayBid: !!who.mayBid }) /* patch PORTALOPEN */, role: who.isAdmin ? 'admin' : (who.isSupplier ? 'supplier' : 'sub'), owner: bidOwner, team: who.member ? { member: who.member.name, email: who.member.email } : undefined, finish: fin.length ? { missing: fin } : undefined });   /* patch PORTALTEAM · SUBTRADES · BIDUPD */
    }
    needSub(who, false);
    pendingGate(who, action, body);   /* patch SUBSEC: not approved yet → only its own profile / papers / waiting page */
    if (action === 'signup-resubmit') {   /* patch DENYREASON: "Send it back to GrayCo" after a "wrong / missing info" denial — the sub's own sign-up only */
      if (who.isAdmin || !who.profile) return J(403, { error: 'Subcontractors only.' });
      const cur = await getRow('users', s(who.profile.id)); if (!cur || !cur.data) return J(404, { error: 'Your account was not found. Call GrayCo ' + OFFICE_PHONE + '.' });
      const nx = require('./_lib/signupdeny.js').resubmit(cur.data);
      await upsertRows([rowFor('users', nx)], low(who.email));
      try { await PSUBS().mark('profile'); } catch (e) {}
      try { await notify({ kind: 'resubmitted', user: nx }); } catch (e) { console.warn('[subportal] resubmit notice', e.message); }
      return J(200, { ok: true, user: require('./_lib/signupdeny.js').subView(nx) });
    }
    if (action === 'subprice-hist') {   /* patch SUBPRICE: the archived (changed / removed) prices — the sub's own; staff by role (Owners / executives / office / estimators / PMs) */
      const id = who.isAdmin ? s(body.id) : s(who.profile && who.profile.id);
      if (who.isAdmin && !(await spMay(who, ctx))) return J(403, { error: 'Sub prices are for Owners, executives, the office, estimators and PMs.' });
      if (!okId(id)) return J(400, { error: 'Which sub?' });
      const h = await getRow('subprice-hist', id);
      return J(200, { ok: true, items: arr(h && h.data && h.data.items).slice(-300) });
    }
    if (action === 'bid-note') return J(200, await require('./_lib/bidnote.js').act(who, body));
    if (action === 'submittals') {   /* patch SUBMITTALS: a sub's own submittals only (list / submit / file) — _lib/submittals.js; staff use the CRM */
      const SM = require('./_lib/submittals.js'), r = await SM.subAct(SM.realDeps(), who, body), code = r.code || 200; delete r.code;
      return J(code, r);
    }
    if (action === 'ps-offer') {   /* patch PSOFFER: the sub answers GrayCo's offer for their trade — Accept / Counter / Decline (their answer = their bid) */
      if (who.isAdmin || who.isSupplier || !who.profile) return J(403, { error: 'Subcontractors only.' });
      const r = await PSO().respond(who.profile, body); return J(r.code || 200, r.code ? { error: r.error } : r);
    }
    if (action === 'translate') return J(200, await require('./_lib/bides.js').translate(body, { who: who, jobsFor: function(ids){ return bidesJobs(who, ids, ctx); },   /* patch BIDES: the bid site in Spanish — staff-typed words, once per text, cached */
      questions: function(){ return loadKey(who, 'questions', ctx); }, messages: function(){ return loadKey(who, 'messages', ctx); }, listRows: listRows, eq: eq, inList: inList, upsertRows: upsertRows }));   /* patch BIDNOTE: 💬 comment / ask the sub on a bid, the sub's reply */
    if (action === 'load') {
      const keys = Array.isArray(body.keys) ? body.keys.map(s).filter(Boolean).slice(0, 40) : [];
      /* patch SUBTRADES: no job list / bids until the profile is finished — only job keys asked → 428 finish_profile; mixed with the
         profile keys → those keys come back empty with the same code (the profile still loads, so the step can show) */
      const stJob = function(k){ return /^(jobs|bids|mquotes|invites|questions|estimates|messages|activity|acks|links)$/.test(k); };
      /* patch PLANDLHOT (owner 12/14: "Let everyone download the plans"): an unfinished profile never holds the job list back any more —
         the step is a dismissible banner ("me" still says finish) */
      const stHeld = null;
      const data = {};
      const one = async function(k){   /* patch LOAD504: the keys load side by side (6 at a time), not one after another */
        if (stHeld && stJob(k)) { data[k] = []; return; }
        if (!who.isAdmin && !who.approved && !who.mayBid && !/^subdocs:|^users$/.test(k)) { data[k] = COLLECTIONS.indexOf(k) > -1 ? [] : null; return; }
        if (ctx.lookOnly && !LOOK_KEYS.test(k)) { data[k] = COLLECTIONS.indexOf(k) > -1 || /^(planreqs|intents)$/.test(k) ? [] : null; return; }   /* patch DOORGUARD */
        data[k] = await loadKey(who, k, ctx);
        if (ctx.lookOnly && k === 'users') data[k] = arr(data[k]).filter(function(u){ return u && u.role === 'admin'; }).map(function(u){ return u.id === s(who.profile && who.profile.id) ? u : pick(u, STAFF_PUBLIC_FIELDS); });
      };
      LOAD_MEMO = new Map();
      try { for (let i = 0; i < keys.length; i += 6) await Promise.all(keys.slice(i, i + 6).map(one)); } finally { LOAD_MEMO = null; }
      if (keys.indexOf('jobs') > -1 && !stHeld) await sweepPlanRequests();
      return J(200, Object.assign({ data: await signAll(data) }, stHeld || {}));
    }
    if (action === 'save') {
      const key = s(body.key);
      /* patch PLANDLHOT: bids / quotes / questions / acknowledgements go in with an unfinished profile (GrayCo's approval checks it) */
      if (COLLECTIONS.indexOf(key) > -1) { const out = await saveCollection(who, key, body.upsert, body.del, ctx); if (ctx.stQueue) await TRV().queueFrom(ctx.stQueue); if (ctx.stSelf) await stSelfMirror(ctx.stSelf); return J(200, out); }
      if (KEYED.indexOf(key.split(':')[0]) > -1) { const out = await saveKeyed(who, key, body.value === undefined ? null : body.value, ctx); if (ctx.afterSave) { try { await ctx.afterSave(); } catch (e) { console.warn('[subportal] plans ready', e.message); } } return J(200, out); }
      return J(400, { error: 'Unknown record: ' + key });
    }
    if (action === 'upload') {
      const size = Number(body.size) || 0;
      if (size <= 0 || size > MAX_FILE) return J(413, { error: 'Files can be up to 50 MB.' });
      if (BAD_UPLOAD.test(s(body.name)) || BAD_TYPE.test(s(body.type))) return J(415, { error: 'That kind of file cannot be uploaded. Send a PDF, a photo, a drawing or an Office file.' });   /* patch SUBSEC: no web pages / scripts / programs in the bucket */
      const path = (who.isAdmin ? 'staff/' + new Date().toISOString().slice(0, 7) : 'u/' + who.profile.id) + '/' +
        crypto.randomBytes(8).toString('hex') + '-' + safeName(body.name);
      const r = await fetch(sbUrl() + '/storage/v1/object/upload/sign/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: H(), body: '{}' });
      if (!r.ok) {
        const t = await r.text();
        if (/bucket/i.test(t) && /not.?found/i.test(t)) return J(503, { error: 'File storage is not set up yet (run docs/subportal-setup.sql).' });
        return J(502, { error: 'Could not prepare the upload (' + r.status + ').' });
      }
      const j = await r.json();
      return J(200, { path: path, url: sbUrl() + '/storage/v1' + j.url });
    }
    if (action === 'plans-import') {
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      return J(200, await plansImport(who, body));
    }
    /* patch PLANDLHOT: plans, plan requests, ZIPs, bid intent / notes are never held for an unfinished profile (was stGate → 428) */
    if (action === 'request-plans') return J(200, await requestPlans(who, body, ctx));
    /* patch BIDREMIND2: ✋ I'm bidding / 🚫 Not bidding, and the sub's own bid-due reminders (🔔) */
    if (action === 'bid-intent' || action === 'my-bidstate' || action === 'notes-read') {
      if (who.isAdmin) return J(200, { ok: true, notes: [], intents: {} });
      if (!who.profile || (!who.approved && !who.mayBid)) return J(403, { error: 'Your account is waiting for GrayCo to approve it.' });   /* patch PORTALOPEN */
      const BI = require('./_lib/bidintent.js');
      if (action === 'notes-read') return J(200, await BI.markRead(who.profile.id, body.ids, low(who.profile.email || who.email)));   /* patch SUBQUIET: + notices kept by e-mail */
      const sc = await subScope(who);
      if (action === 'bid-intent') { try { return J(200, await BI.setIntent(who, sc, s(body.jobId), body.intent, 'bidsite', { reason: body.reason, reasonText: body.reasonText, expectedBy: body.expectedBy })); } catch (e) { return J(e.status || 500, { error: e.message }); } }
      return J(200, Object.assign({ ok: true }, await BI.stateOf(who.profile.id, Object.keys(sc.jobs), low(who.profile.email || who.email))));
    }
    if (action === 'plans-zip') return J(200, await plansZip(who, body, ctx));
    if (action === 'scope-pack') return J(200, await scopePack(who, body, ctx));   /* patch PLANTAKEOFF: ⬇ Scopes */
    if (action === 'link-state') return J(200, await linkState(who, body, ctx));   /* patch DLFIX-DRIVE: may a sub open this Drive link yet? */
    if (action === 'file-url') return J(200, await fileUrl(who, body, ctx));   /* patch BIDFORM: one file's link — 404 for a file the person may not open */   /* patch SUBFLOW: ⬇ All plans (ZIP) */
    if (action === 'addendum-post') {   /* patch SUBFLOW: 📎 Post addendum on the bid site — the CRM's own rule and code (bid-hub op addendum: who may, the number, the e-mail on ✅ Approvals / held in ⏸) */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      const BH = require('./bid-hub.js')._test, bw = await BH.whoIs(event);
      if (!bw.ok) return J(bw.code || 401, { error: bw.error });
      const r = await BH.addendum(bw, body);
      return r.code ? J(r.code, { error: r.error }) : J(200, r);
    }
    if (action === 'addendum-edit') {   /* patch ADDEDIT: ✎ Edit a posted addendum on the bid site — the CRM's own rule and code (bid-hub op addendumedit) */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      const BH = require('./bid-hub.js')._test, bw = await BH.whoIs(event);
      if (!bw.ok) return J(bw.code || 401, { error: bw.error });
      const r = await BH.addendumEdit(bw, body);
      return r.code ? J(r.code, { error: r.error }) : J(200, r);
    }
    if (action === 'plans-guess') {   /* patch PLANREQ-C: the trade / kind of each file before it is saved */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      return J(200, await plansGuess(who, body));
    }
    if (action === 'my-work') {
      if (who.isAdmin && !body.userId) return J(400, { error: 'Pick a subcontractor.' });
      const target = who.isAdmin ? (await getRow('users', s(body.userId)) || {}).data : who.profile;
      if (!target || (target.role !== 'sub' && target.role !== 'supplier')) return J(404, { error: 'No such subcontractor.' });
      if (!who.isAdmin && !who.approved && !who.mayBid) return J(403, { error: 'Your account is waiting for GrayCo to approve it.' });
      if (target.role === 'supplier') return J(200, await supplierWork(target));   /* patch SUPPLIER: their POs + supplier bills */
      return J(200, await myWork(target));
    }
    if (action === 'paperwait-send') { if (who.isAdmin || !who.isSub || who.isSupplier) return J(403, { error: 'Subcontractors only.' }); needSub(who, true);   /* patch DENYNOTE: 📨 Send my bid (the kept draft, the same save + papers check) */
      return J(200, await require('./_lib/paperwait.js').send(who, who.profile, s(body.jobId), Object.assign(pwDeps(who.profile.id, who.profile), { save: function(up){ return saveCollection(who, 'bids', up, [], ctx); } }))); }
    if (action === 'doc-expiry') {   /* patch SUBAUTO (owner 12/9): "Your insurance expires on <date> — upload the new one" — the signed-in sub's / supplier's own papers */
      const PA = require('./portal-access.js')._acct, SA = require('./_lib/subauto.js');
      return J(200, await SA.forBidSite(who, { crmData: function(){ return PA.crmData(); }, crmSubOf: PA.crmSubOf, getRow: getRow,
        pending: async function(ids){ const r = await fetch(sbUrl() + '/rest/v1/gc_sub_event?select=sub_id,data&kind=eq.paper&applied_at=is.null&sub_id=in.(' + ids.map(function(x){ return '"' + String(x).replace(/"/g, '') + '"'; }).join(',') + ')', { headers: H() });
          const o = {}; if (!r.ok) return o; (await r.json() || []).forEach(function(e){ const k = s(e && e.data && e.data.paper); if (k) { o[s(e.sub_id)] = o[s(e.sub_id)] || {}; o[s(e.sub_id)][k] = s(e.data.exp).slice(0, 10) || 'yes'; } }); return o; } }));
    }
    if (action === 'paper-notes' || action === 'paper-typed') return J(200, await require('./_lib/denynote.js').bidSite(who, body, action, Object.assign({ getRow: getRow }, who.profile && !who.isAdmin ? pwDeps(who.profile.id, who.profile) : {})));   /* patch DENYNOTE: ⚠ a COI / W-9 GrayCo denied + ✍ Enter it by hand (the signed-in sub's own company only) */
    if (action === 'takeoffs') return J(200, await takeoffsAct(who, body));   /* patch MEASURE */
    /* patch NIGHTPORTAL: the bid app's 🧊 3D probe runs on every job a sub opens — "not shared" (most jobs: no CRM link / no 3D) is an
       answer (shared: false), not a 404 that portal watch reported to the CRM as a sub failure each time */
    if (action === 'shared-model3d' && body && body.probe === true && who.isSub && !who.isAdmin && !who.isSupplier) { try { return J(200, await atShared(who, body, action)); } catch (e) { if (e && (e.status === 403 || e.status === 404)) return J(200, { ok: true, shared: false }); throw e; } }
    if (action === 'shared-takeoff' || action === 'shared-model3d') return J(200, await atShared(who, body, action));   /* patch AUTOTAKEOFF: supplier takeoff / sub 3D (allow-listed) */
    if (action === 'invite-send') return J(200, await inviteSend(who, body));
    if (action === 'invite-suggest') return J(200, await inviteSuggest(who, body));
    if (action === 'sub-star') return J(200, await subStar(who, body));   /* patch SUGGESTINV: ⭐ favorite */
    if (action === 'sub-groups') return J(200, await subGroupsAct(who, body));   /* patch SUBGROUPS2: 👥 Sub groups (staff; by role) */
    if (action === 'sub-favs') return J(200, await subFavs(who));   /* patch SUGGESTINV: 📨 Suggested invites (read only — the send is invite-send on a person's click) */
    if (action === 'invite-archive') return J(200, await inviteArchive(who, body));
    if (action === 'sub-block') return J(200, await subBlockAct(who, body));   /* patch SUBBLOCK: ⛔ Block this sub (forever) · ✅ Unblock · the list (staff; by role) */
    if (action === 'invite-approve') return J(200, await inviteApprove(who, body));   /* patch INVONCE: ✅ Approve on a "Not approved" invite row */
    if (action === 'invite-sendnow') return J(200, await inviteSendNow(who, body));   /* patch INVITEHOLD: ⏰ Send now on a held invite (admin) */   /* patch BIDINVITE2: ✕ on an invite row — archived, the link stops working */
    if (action === 'invite-clean') return J(200, await inviteClean(who, body));       /* patch BIDINVITE2: 🧹 remove the invites that don't fit the job's trades */
    /* patch PLANDLHOT: the staff bid view — whose paperwork / profile still stops approval on this job, and 📨 Request papers (the existing
       "your bid needs your papers" notice through the sub-notice gate: quiet hours, opt-outs, once per sub per job per day) */
    /* patch PLANDLHOT: 🙏 Resend invites — apology (Admins / Owners by role; nothing goes until Send is pressed) — _lib/apology.js */
    if (action === 'apology-invites') { if (!who.isAdmin || !(await sgRole(who)).admin) return J(403, { error: 'Admins only.' });
      const AP = require('./_lib/apology.js');
      const d = { listRows: listRows, eq: eq, getRow: getRow, upsertRows: upsertRows, now: function(){ return Date.now(); },
        staffEmails: async function(){ return new Set((await staffList()).map(function(x){ return low(x.email); })); },
        isCustomer: async function(e){ try { return !!(await bmCustomer(low(e))); } catch (er) { return false; } },
        jobOpen: function(j){ return !isDraft(j) && !isGone(j) && !dueOver(j); },
        link: function(inv){ return inv && s(inv.token) && !inv.usedAt ? PORTAL_ORIGIN + '/?invite=' + s(inv.token) + '&job=' + encodeURIComponent(s(inv.jobId)) + (s(inv.as) === 'supplier' ? '&as=supplier' : '') : PORTAL_ORIGIN + '/'; },
        send: function(n){ return require('./_lib/subnotify.js').send(n); },
        optedOut: async function(ph){ try { const st = await require('./missed-call.js')._test.stateGet(); return !!((st && st.optout) || {})[ph]; } catch (er) { return true; } } };
      if (body.op === 'delete' || body.op === 'undo') return J(200, await AP.notice(d, who, body.op === 'delete'));   /* patch BIDINBOX: ✕ Delete this notice · Undo */
      if (body.op === 'send' || body.op === 'retry') return J(200, await AP.sendAll(d, who.email, body.op === 'retry'));
      return J(200, AP.view(await AP.list(d))); }
    if (action === 'bid-inbox') { if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });   /* patch BIDINBOX */
      const r = await require('./_lib/bidinbox.js').act(bidInboxDeps(who, ctx), who, body), code = r.code || 200; delete r.code; return J(code, r.ok ? await signAll(r) : r); }
    if (action === 'bid-paperhold') { if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' }); const jobId = s(body.jobId); if (!okId(jobId)) return J(400, { error: 'Pick a job.' });
      const out = {}; for (const r of (await listRows([eq('collection', 'bids'), eq('job_id', jobId)])).slice(0, 80)) { const d = r.data || {}; if (d.accepted || d.rejected || d.withdrawn) continue; const ph = await apprHold(s(d.userId), jobId); if (ph.length) out[s(d.id || r.id)] = ph; }
      return J(200, { ok: true, holds: out }); }
    if (action === 'bid-papers-ask') { if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' }); const row = okId(s(body.bidId)) ? await getRow('bids', s(body.bidId)) : null; if (!row) return J(404, { error: 'No such bid.' });
      const d = row.data || {}, ur = await getRow('users', s(d.userId)), p = ur && ur.data; if (!p || p.role !== 'sub') return J(404, { error: 'This bid has no sub account to ask.' });
      const jr = await getRow('jobs', s(d.jobId)), job = (jr && jr.data) || { id: s(d.jobId) }, PW = require('./_lib/paperwait.js');
      const h = await PW.approvalHold(job, pwDeps(s(p.id), p), { profileMissing: stMustFinish(p) ? stMissing(p) : [] });
      if (!h.list.length) return J(200, { ok: true, nothing: true });
      const day = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10), askId = s(p.id) + '--' + s(d.jobId) + '--' + day;   /* once per sub per job per day */
      if (await getRow('paperask', askId)) return J(200, { ok: true, asked: h.list, already: true, mailed: false, texted: false });
      await upsertRows([{ collection: 'paperask', id: askId, user_id: s(p.id), job_id: s(d.jobId), data: { id: askId, by: who.email, at: new Date().toISOString(), what: h.list } }], who.email);
      const r = h.papers.length ? await PW.notify(p, job, h.papers, pwDeps(s(p.id), p), { ask: true }) : { mailed: false, texted: false };
      return J(200, { ok: true, asked: h.list, mailed: !!r.mailed, texted: !!r.texted, gate: s(r.gate) }); }
    if (action === 'bid-perm' || action === 'bid-parts' || action === 'bid-manual' || action === 'bid-invite' || action === 'bid-acct' || action === 'bid-manual-edit' || action === 'bid-manual-withdraw' || action === 'bid-manual-gone' || action === 'email-bid-quote' || action === 'email-bid-move') {   /* patch BIDMANUAL */   /* patch MAILQUOTE2: + email-bid-move */   /* patch MAILQUOTE: + email-bid-quote */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      if (action === 'bid-perm') { const pr = await bmRole(who, await bmJob(body.jobId)); return J(200, { ok: true, can: pr.can, role: pr.role, why: pr.why || '', trades: BPT().TRADES, via: BPT().VIA }); }
      if (action === 'bid-acct') return J(200, Object.assign({ ok: true }, await bmAccount({ email: body.email, company: body.company, phone: body.phone }), okEmail(low(body.email)) && await bmCustomer(low(body.email)) ? { customer: true } : {}));
      if (action === 'bid-parts') return J(200, await bidParts(who, body));
      if (action === 'email-bid-quote') return J(200, await embQuoteEdit(who, body));   /* patch MAILQUOTE */
      if (action === 'email-bid-move') return J(200, await embMove(who, body));   /* patch MAILQUOTE2: ↔ Move to another job */
      if (action === 'bid-manual') return J(200, await bidManual(who, body));
      if (action === 'bid-manual-edit') return J(200, await bidManualEdit(who, body));   /* patch MANUALBID */
      if (action === 'bid-manual-withdraw') return J(200, await bidManualWithdraw(who, body));
      if (action === 'bid-manual-gone') return J(200, await bidManualGone(who, body));
      return J(200, await bidInvite(who, body));
    }   /* patch BIDSITE3 B: Invite → the e-mail at once */
    if (action === 'bidmail-cfg') return J(200, await bidmailCfg(who, body));   /* patch BIDSITE3 C: Admin → 📧 Bid site e-mails */
    if (action === 'invite-groups') return J(200, await inviteGroups(who, body));   /* patch INVGROUPS: saved invite groups (admin) */
    if (action === 'matreq') return J(200, await matReq(who, body, ctx));       /* patch BIDSITE3 F: "Request more materials" */
    if (action === 'po-link') return J(200, await poLink(who, body));   /* patch BIDPO: 🔗 Link to CRM job / Change link */
    if (action === 'po-cands') return J(200, await poCands(who, body));
    if (action === 'crm-match') return J(200, await crmMatch(who, body, ctx));   /* patch BSFILL: the new-job form's "Matches in the CRM" */
    if (action === 'crm-files') return J(200, await crmFiles(who, body));   /* patch BSFILL: the linked CRM record's files → this bid job */
    if (action === 'crm-vendors') {   /* patch SUPPLIER: the CRM's vendors, for linking a supplier account */
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      return J(200, { vendors: await crmVendors() });
    }
    if (action === 'crm-subs') {
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      if (body.contacts) return J(200, await invitePickDir(who, body));   /* patch INVITEPICK: + each sub's contacts, for one job's ✉ Invite subs */
      const raw0 = {}; crmSubList(await crmData()).forEach(function(r){ if (s(r.id)) raw0[s(r.id)] = r; });   /* patch BIDINVITE2: noInvite — the invite pickers leave them out */
      /* patch TRADELIC: "⚠ License needed" — Electrical / HVAC / new-construction Plumbing with no license file (the CRM record's, the bid-site account's papers) */
      const tlV = await tlVocab(), tlU = {}, tlD = {};
      try { (await listRows([eq('collection', 'users')])).forEach(function(r){ const d = r.data || {}; if (d.role === 'sub' && okEmail(low(d.email))) tlU[low(d.email)] = d; });
        (await listRows([eq('collection', 'subdocs')])).forEach(function(r){ tlD[s(r.id)] = r.data && Array.isArray(r.data.items) ? r.data.items : []; }); } catch (e) {}
      const tlOf = function(c){ try { const r = raw0[c.id] || {}, u = tlU[c.email] || null;
        const tr = TRC().split(sa(r.trades).concat([c.trade]).concat(u ? sa(u.trades) : []));
        const miss = TRC().licMissing(tr, { files: arr(r.files), license: r.license, licenseNumbers: r.licenseNumbers, licenseExp: r.licenseExp, papersCrm: arr(u && u.papersCrm), items: u ? tlD[s(u.id)] || [] : [] }, undefined, tlV);
        return miss.length ? { licNeeded: miss, licNeededText: TRC().licLabel(miss, 'en', tlV) } : null; } catch (e) { return null; } };
      return J(200, { subs: (await crmSubs()).filter(function(c){ return !c.pending || body.withPending === true; }).map(function(c){ const why = IV().blocked(Object.assign({}, raw0[c.id] || {}, { email: c.email, name: c.name, company: c.company, trade: c.trade })); const lic = tlOf(c); const o = lic ? Object.assign({}, c, lic) : c; return why ? Object.assign({}, o, { noInvite: why }) : o; }) });
    }
    if (action === 'ai-plans') {
      if (!who.isAdmin) return J(403, { error: 'GrayCo staff only.' });
      return J(200, await aiPlans(s(body.fileRef)));
    }
    return J(400, { error: 'Unknown action.' });
  } catch (e) {
    if (e.status) return J(e.status, Object.assign({ error: e.message }, e.extra && typeof e.extra === 'object' ? e.extra : {}));   /* patch BSFILL: + existingId on a duplicate */
    console.error('[subportal]', action, e);
    try { if (event && typeof event === 'object') event.__gcSrvErr = e; } catch (x) {}   /* patch ERRDIGEST: for the wrapper's log only */
    return J(500, { error: 'Something went wrong. Try again, or call GrayCo ' + OFFICE_PHONE + '.' });
  }
}
/* patch ERRDIGEST: the top-level wrapper — a 5xx or a throw is logged (serverError, kind 'server'); the answer is passed on unchanged */
/* patch BIDNOCUST (owner 12/17, after LEADNAME — a job can be named "James Joyner"): a sub / supplier / stranger never gets the customer's name
   from the bid site — every answer to anyone but GrayCo staff, and every e-mail / text this file sends to anyone but staff and the customer,
   has the CRM customers' names replaced by the job's street, city (_lib/bidnocust.js on top of SUBNOCUST's _lib/subnocust.js) */
function BNC(){ return require('./_lib/bidnocust.js'); }
let bncCache = null;
function bncD10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
async function bncData(){
  if (bncCache && Date.now() - bncCache.at < 30e3) return bncCache;
  const d = await crmData();
  let leads = [], customers = [], jobs = [];
  try { const x = await kvRead(['leads', 'customers']); leads = arr(x.leads); customers = arr(x.customers); } catch (e) {}
  try { jobs = (await listRows([eq('collection', 'jobs')])).map(function(r){ return r && r.data; }).filter(Boolean); } catch (e) {}
  const custEmails = new Set(), custPhones = new Set(), staffPhones = new Set();
  arr(d.projects).concat(leads, customers).forEach(function(p){
    [p.email, p.clientEmail, p.customerEmail, p.homeownerEmail, p.email2].forEach(function(e){ e = low(e); if (e) custEmails.add(e); });
    [p.phone, p.clientPhone, p.customerPhone, p.phone2, p.mobile, p.cell].forEach(function(v){ v = bncD10(v); if (v.length === 10) custPhones.add(v); }); });
  arr(d.users).forEach(function(u){ [u.phone, u.cell, u.mobile, u.workPhone].forEach(function(v){ v = bncD10(v); if (v.length === 10) staffPhones.add(v); }); });
  bncCache = { at: Date.now(), ents: BNC().entries({ projects: arr(d.projects), leads: leads, customers: customers, jobs: jobs }),
    staff: arr(d.users).map(function(u){ return s(u && u.name); }).filter(Boolean), custEmails: custEmails, custPhones: custPhones, staffPhones: staffPhones };
  return bncCache;
}
async function bncList(keep){ const c = await bncData(); return BNC().build(c.ents, c.staff.concat(arr(keep).length ? keep : [])); }
async function bncGuard(){ const c = await bncData(); return { L: BNC().build(c.ents, c.staff), custEmails: c.custEmails, custPhones: c.custPhones, staffPhones: c.staffPhones }; }
async function bncAnswer(res, event){
  if (!res || !res._gcNc) return res;
  delete res._gcNc;
  if (event && event.__gcNcStaff) return res;
  try {
    const w = event && event.__gcNcWho, L = await bncList(w ? [w.name, w.company, w.contact].filter(Boolean) : []);
    if (L && typeof res.body === 'string' && res.body.length) { const o = JSON.parse(res.body); res.body = JSON.stringify(BNC().scrub(o, L)); }
  } catch (e) {}
  return res;
}
exports._bidnocust = { run: function(fn){ return BNC().run(fn, bncGuard); }, fresh: function(){ bncCache = null; kvCache = null; }, list: bncList };
exports.handler = async function (event) {
  let res;
  try { res = await BNC().run(function(){ return spHandler(event); }, bncGuard); res = await bncAnswer(res, event); }
  catch (e) { let a = ''; try { a = s(JSON.parse((event && event.body) || '{}').action); } catch (x) {} await serverError('subportal', a, 500, e); throw e; }
  if (res && res.statusCode >= 500) {
    let a = ''; try { a = s(JSON.parse((event && event.body) || '{}').action); } catch (x) {}
    await serverError('subportal', a, res.statusCode, (event && event.__gcSrvErr) || (function(){ try { return { message: s(JSON.parse(res.body).error) }; } catch (x) { return null; } })());
  }
  return res;
};
/* patch SYS: the CRM's 🏗 Bid portal tab (bid-hub.js) works on the same rows with the same helpers — one copy of each */
exports._errlog = { serverError, clientError, ceLog };   /* patch ERRDIGEST: bid-hub.js logs its own 5xx through the same path */
exports._plandl = { fileUrl: fileUrl, plansZip: plansZip, zipBuild: zipBuild, probeFile: probeFile };   /* patch PLANDL: tests */
exports._docver = { myWork: function(pr){ return myWork(pr); } };   /* patch PORTALDOCS: tests */
exports._photoshare = { fresh: function(){ kvCache = null; } };   /* patch PHOTOSHARE: tests (the CRM records are re-read on the next call) */
exports._pwtext = pwTextLib;   /* patch BIDPATH PWTEXT (tests) */
exports._msgwho = { planReqContacts: function(j){ return planReqContacts(j); }, nrJob: function(c){ return nrJob(c); }, route: function(k, c){ return nrRoute(k, c, { noPrefs: true }); } };   /* patch BIDPATH MSGWHO (tests) */
exports._sv = { svUnconfirmed, svConfirm, svResend, SV_MSG, svConfirmCode, svUrl };   /* patch SUBREACCT: + svUrl */   /* + patch LATECODE */   /* SIGNUPVERIFY: portal-access / sub-accounts / tests */
exports._subprice = { spMay, spStrip, SP_FIELDS };   /* patch SUBPRICE: tests */
exports._papers = { paperToken, paperUser, cleanPaper, signupPapers, signupUpload, PAPER_TYPES };   /* patch SIGNUPPAPERS: tests */
/* patch BIDES: the jobs a translation may read — the person's own (a sub's / supplier's list; any job for staff), each as a SUB sees it
   (subJobView / supplierJobView); never a draft or a removed job */
async function bidesJobs(who, ids, ctx){
  ids = (Array.isArray(ids) ? ids : []).map(s).filter(Boolean).slice(0, 60); if (!ids.length) return [];
  let rows;
  if (who.isAdmin) rows = await listRows([eq('collection', 'jobs'), inList('id', ids)]);
  else { if (!who.approved && !who.mayBid) return []; const sc = ctx.scope || (ctx.scope = await subScope(who)); rows = ids.filter(function(id){ return sc.jobs[id]; }).map(function(id){ return sc.jobs[id]; }); }
  rows = rows.filter(function(r){ return r && r.data && !isDraft(r.data) && !isGone(r.data); });
  const pi = await planItemsFor(rows.map(function(r){ return s(r.id || r.data.id); }));
  const tr = !who.isAdmin && who.profile && Array.isArray(who.profile.trades) ? who.profile.trades : [];
  return rows.map(function(r){ const id = s(r.id || r.data.id); return { id: id, full: r.data, view: who.isSupplier ? supplierJobView(r.data, pi[id]) : subJobView(r.data, tr, pi[id]) }; });
}
exports._hub = { storagePut: function(){ return storagePut.apply(null, arguments); }, storageGet: function(){ return storageGet.apply(null, arguments); },   /* patch BIDPATH BIDPRICE */ phoneGateJobs: phoneGateJobs, viewerPreferred: viewerPreferred, favStripJob: favStripJob, favStripUsers: favStripUsers, viewerOf: viewerOf,   /* patch FAVPHONE */   /* patch CONTACTPHONE2: portal-access gates its sub job views the same way */
  appTip: appTip, autoOpened: autoOpened, crmPapersOf: function(){ return crmPapersOf.apply(null, arguments); }, mergeCrm: mergeCrm, kvListUpd, matReqsOpen, matReqDecide, inviteSend, withSupplierMaterials, noPrices, crmSiteWalkPush, poSync, poData, poView, poLink, poCands, poCacheClear: function(){ poCache = null; kvCache = null; }, kvRead, listRows, eq, inList, getRow, upsertRows, rowFor, crmSubs, crmData, crmSubList, sendMail, mailHtml, esc, okEmail, PORTAL_ORIGIN, saveCollection, isGone, subJobView, subPlans, plansOf, planItemsAdd: planItemsAdd, unzip: unzip, subScope, signAll, isDraft, papersMissing, plansImport, plansGuess, bidLines,
  requestPlans, planReqAct, planReqsFor, notifyPlanRequests, subReqView, planReqContacts, planAskContacts, subPlanContact, subPlanGate, requestJobPlans, jobPlanReqState, subBoss: async function(ctx){ return (await spCtx(ctx || {})).isBoss; }, SP_OFFICE, prOpen, plansCount, pmShown };   /* patch PLANREQ */   /* patch SYS2: + the Q&A save, the sub view, plans · patch SUBBIDS: + subScope / signAll / isDraft (the sub portal's 📋 Jobs to bid) */
exports._hub.bidmanual = { bmRole, bmAccount, bmCustomer, bidParts, bidManual, bidInvite, bmInviteSend, bmLinkSignup, bmQuotePo, bidManualEdit, bidManualWithdraw, bidManualGone, bmGone };   /* patch BIDMANUAL */
exports._hub.tkStaffView = tkStaffView;   /* patch SUBTKVIEW */
exports._hub.clientError = function(body, event, whoId){ return clientError(body, event, whoId); };
exports._hub.linkState = function(who, body, ctx){ return linkState(who, body, ctx); };   /* patch DLFIX-DRIVE: the GrayCo portal's Drive links */   /* patch DLFIX: the GrayCo portal's failed downloads → the same error log + digest (kind 'download') */
exports._hub.whoAmI = whoAmI;   /* patch SUBREVIEW: the portal's "open signed in" from the bid site checks the same sign-in rules */
exports._hub.bidask = BA;   /* BIDASK */
exports._hub.subReplyIn = subReplyIn;   /* patch SUBREPLY */
exports._hub.pendingBidder = pendingBidder;   /* patch PORTALOPEN */
exports._hub.tradeFit = tradeFit; exports._hub.jobTrades = jobTrades;   /* patch TRADEVIS */
Object.assign(exports._hub, { sfEmails, embRecords, embItems });   /* patch BIDNOTE */
Object.assign(exports._hub, { fileUrl, noStaffFiles, staffSeesForms, planItemsNoStaff, apprHold });   /* + patch PLANDLHOT */   /* patch BIDFORM */
Object.assign(exports._hub, { addendumNum, sfTell, sfDone, sfPing, sfPid, dueOver, dueAt, onTheirList, plansZip, zipBuild, planReqAct, toCrmThread, crmSubFor });   /* patch SUBFLOW */
/* patch LOGOALL (owner 10/23: "should have our logo on it"): every customer / sub / GC e-mail this file sends
   straight to Resend gets the GrayCo shell (centered logo, office line, licenses). Internal @grayco-cs.com mail is untouched. */
try { require('./_lib/brand.js').installResend(); } catch (e) {}
Object.assign(exports._hub, { crmMatch, crmFiles, bsfPrep, bsfCacheClear: function(){ bsfCache = null; } });   /* patch BSFILL */
Object.assign(exports._hub, { staffList, staffId, crmUsers, crmSubApproved, bidContactFor, bidContactLine, pmShown });   /* patch SUBAPPR */   /* patch BSPMAPPR: bid-hub's PM picks (who a bid-site staff id is) */
function ctYear(ms){ try { return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric' }).format(new Date(ms == null ? Date.now() : ms)); } catch (e) { return new Date(ms == null ? Date.now() : ms).getUTCFullYear(); } }   /* patch YEARROLL */
exports._notifyroute = { notify: function(n){ return notify(n); }, nrJob: nrJob, nrContacts: nrContacts };   /* patch NOTIFYROUTE: tests */
Object.assign(exports._hub, { bdAttach });   /* patch BIDPDF */
Object.assign(exports._hub, { schedKvUpd });   /* patch PREBID: the pre-bid meeting on the people's schedules (_lib/prebid.js) writes the CRM schedule the same way */
Object.assign(exports._hub, { sendOwn, biddersOf, crmUrl, sfPid });   /* patch MAILOPEN */
Object.assign(exports._hub, { signAll });   /* patch BIDPDF3: 📊 All bids opens a bid-site bid PDF (a signed link, staff only) */
Object.assign(exports._hub, { subBlockApply, subBlockUndo, subBlockAct, sbkWho });   /* patch SUBBLOCK */
exports._pick = { pickPeople, pickMark, pickCheck, pickLoad, pickWants, staffUsers };   /* patch PICKROLES (tests) */
exports._atGate = { kvRead: kvRead, atShared: atShared };
exports._pm = { takeoffsAct: takeoffsAct, scopePack: scopePack };   /* patch PLANMEASURE: tests (who may read / save which takeoff) */   /* patch AUTOTAKEOFF: tests (the internal-only gate) */
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('subportal', exports.handler, { preset: 'portal' });
