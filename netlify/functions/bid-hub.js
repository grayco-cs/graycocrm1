/* ============================================================================
   GrayCo — the CRM's 🏗 BID PORTAL tab (patch SYS).   netlify/functions/bid-hub.js

   Owner (10/22): "sub bids can come from bids@ or from the bid portal or sub portal; all leads Glenn gets also go
   into our bid portal as PRIVATE until we switch it over to public; we can invite subs on public bids or invite
   all subs; the bid portal on the estimators' tabs and on admin and office."

   GrayCo staff only (a CRM sign-in on the gc_staff list). Subs, their names and their prices never reach a
   customer: nothing here answers anyone but staff.

     GET  ?jobs=1                 → every bid job: private / public / draft, invited, sub bids, due date, its lead
     GET  ?subbids=<jobId>        → ONE list of the job's sub bids from all three doors:
                                     ✉️ e-mailed to bids@ (gc_sub_bids_email), 🏗 the bid portal (sp_rows bids),
                                     🔨 the sub portal (a bid from a sub who came in through portal.grayco-cs.com)
          (&lead=<inbox id | crm:<lead id>> instead of a job id works too)
     GET  ?subs=1[&job=<id>]      → the invite picker: CRM subs + bid-site subs, ⭐ Preferred first, ⛔ Do not use hidden
     POST {op:'visibility', jobId, mode:'private'|'public'}   public: an admin or an estimator, and a bid due date
     POST {op:'invite', jobId, emails:[…] | all:true, trades:[…]}   one e-mail per sub (in Spanish when that is theirs)
     POST {op:'award', jobId, source, id, on}                  mark a sub bid awarded (or not)
     POST {op:'link', jobId, projectId, projectName}            the CRM project its awarded bids go into (patch BIDEST)
     GET  ?level=<jobId>&trade=<t>  → ⚖ Level bids: the trade's bids × the scope checklist, plugs, the saved leveling (patch BIDLEVEL)
     POST {op:'level', jobId, trade, ops:[…]}  the leveling's changes (patch BIDLEVEL, _lib/bidlevel.js)
     POST {op:'sweep'}            every estimator lead's draft bid job → PRIVATE (the backfill; never touches a public one)
   ========================================================================== */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const crypto = require('crypto');
const BI = require('./bid-inbox.js');
const BPX = require('./_lib/bid-portal.js');   /* patch BIDAUTO: personOpened / autoOpened / autoDraft */
const L = BI._lib, T = BI._test;
const SP = require('./subportal.js')._hub;
const SM = require('../../sub-match.js');
const IV = require('./_lib/invitable.js');   /* patch BIDINVITE2: who may be offered as a bid invitee (no permit office / dumpster vendor), whole-trade matching */   /* patch SUBSYNC: the one sub matcher (the CRM page loads the same file) */
const { s, low, arr, nowIso } = L;

const GONE = /^(deleted|archived)$/i;
function BRD(){ return require('./_lib/bidready.js'); }   /* patch BPREADY (owner 12/28): "9 needs approval for portal to admin" */
function PUB(){ return require('./_lib/planspub.js'); }   /* patch PLANSPUB (owner 12/28): "We can post it but it's only private. It can only be public if there are plans" */
function SBK(){ return require('./_lib/subblock.js'); }   /* patch SUBBLOCK: ⛔ Block this sub (forever) */
function hdr(e, k){ const h = (e && e.headers) || {}; return String(h[k] || h[k.toLowerCase()] || ''); }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function J(code, body, C){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, C || {}), body: JSON.stringify(body) }; }

/* who: staffAuth (bid-inbox) + the profile (estimator / office) from gc_staff */
async function whoIs(event){ return whoRoles(await T.staffAuth(event)); }
/* patch MAILOPEN: the same answer for a staff e-mail address (the personal button in a staff e-mail, _lib/mailopen.js): read fresh every time */
async function whoOf(email){ CRMC = null; return whoRoles(await L.staffOf(low(email))); }
async function whoRoles(who){
  if (!who.ok) return who;
  let prof = '';
  try { const r = await L.sb('gc_staff?select=profile,role,admin_tier&email=eq.' + encodeURIComponent(who.email)); if (r.ok) { const row = arr(await r.json())[0]; prof = low(row && (s(row.profile) + ' ' + s(row.role))); who.tier = low(row && row.admin_tier); } } catch (e) {}
  who.estimator = /estimat/.test(prof + ' ' + who.role);
  /* patch LEADBP (owner 11/12: "Glenn needs to [put leads on the bid portal] too"): the CRM's people list (Admin → Employees, role "Estimator")
     counts too — the gc_staff row of an estimator often says only "staff" */
  if (!who.estimator && !who.admin) { try { const d = await crmLists(); const u = arr(d.users).find(x => x && low(x.email) === who.email && x.active !== false); if (u && /estimat/i.test(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title))) who.estimator = true; } catch (e) {} }
  who.office = /office/.test(prof + ' ' + who.role) || who.email === 'office@grayco-cs.com';
  who.prof = prof;   /* patch ESTTYPES: the bid-item post reads the profile too */
  who.canInvite = who.admin || who.estimator || who.office;
  who.canPublic = who.admin || who.estimator;
  /* patch SUGGESTINV (owner 12/10): inviting subs (✉️ Invite subs, 📨 Suggested invites) and ⭐ starring a favorite sub — an admin, an
     Executive, the office, an estimator, a PM or an APM (by role, never a name; the bid site's staff invite the same) */
  who.canInviteSubs = !!(who.canInvite || who.exec || who.tier === 'executive');
  if (!who.canInviteSubs) { let t = prof + ' ' + low(who.role); try { const d = await crmLists(); const u = arr(d.users).find(x => x && low(x.email) === who.email && x.active !== false); if (u) t += ' ' + low(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title)); } catch (e) {} who.canInviteSubs = require('./_lib/suggestinv.js').mayRole(t); }
  who.canStar = who.canInviteSubs;
  who.canBlock = SBK().canBlock(who); who.canUnblock = SBK().canUnblock(who);   /* patch SUBBLOCK: Owners / Executives / the office block, Owners unblock (by role) */
  return who;
}

function amountOf(t){   /* "$12,500.00" / "12,500 total" in an e-mailed bid — best effort */
  const m = /\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{3,9}(?:\.\d{2})?)/.exec(s(t)) || /\b(?:total|bid|price|amount|lump sum)\b[^\d$]{0,20}(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{3,9}(?:\.\d{2})?)/i.exec(s(t));
  return m ? Math.round(parseFloat(m[1].replace(/,/g, '')) * 100) / 100 : null;
}
/* ── patch MAILQUOTE: an e-mailed bid (gc_sub_bids_email) read at load time — _lib/mailquote.js: the price typed in the body (items, total,
   basis "per building", trades), the attached file's read (_lib/emailbidread.js), GrayCo's corrections; GrayCo's own mail (isOwnRec) never;
   one row per trade when the items clearly belong to different trades ("<id>~<trade>"); an e-mail pricing several jobs → only THIS job's
   lines (by its PO# / name), and its row on another job named in it is "<id>~j-<job>". Nothing is written. */
function MQ(){ return require('./_lib/mailquote.js'); }
function MQS(){ return require('./_lib/subbids.js'); }
function jobKey(id){ return 'j-' + low(id).replace(/[^a-z0-9]+/g, '-').slice(0, 26); }
function emailRows(x, job){
  if (!x || MQS().isOwnRec(x)) return [];
  const jid = s(job && job.id), on = s(x.jobId) === jid;
  const v = MQ().view(x, job ? { id: jid, po: s(job.poNumber || job.po), title: s(job.title) } : null);
  if (!on && !(v.multiJob && v.multiJob.on)) return [];
  const y = MQS().fixRec(x), sub = y.sub || {}, bd = v.bidder || {}, PA = x.partAwards && typeof x.partAwards === 'object' ? x.partAwards : null, AP = x.appliedParts && typeof x.appliedParts === 'object' ? x.appliedParts : {};
  const rowsList = on ? v.rows : [{ key: jobKey(jid), trade: v.trade, amount: v.amount, items: v.multiJob.items, basis: v.basis }];
  return rowsList.map(r => {
    const key = s(r.key), awarded = key ? !!(PA && PA[key]) || (!!x.awarded && !PA) : !!x.awarded && (!PA || !!PA['']);
    return { id: key ? s(x.id) + '~' + key : s(x.id), part: key, x, v, sub: { name: s(bd.name) || s(sub.name), company: s(bd.company) || s(sub.company), email: low(sub.email), phone: s(bd.phone) || s(sub.phone) },
      trade: s(r.trade), amount: r.amount == null ? null : Number(r.amount), awarded, selected: !awarded && x.selected === true, applied: key ? AP[key] || null : x.appliedToJob, quote: MQ().crmView(v), rowItems: arr(r.items), split: rowsList.length > 1 || !on };
  });
}
/* patch MAILQUOTE: GrayCo's words on an e-mailed bid ("this is for cordova club apartments", "good deal, our best number") on the job's own
   log (staff only — subJobView drops job.log for subs) */
async function noteToJob(jobId, notes, rec){
  const job = await jobRow(jobId); if (!job) return false;
  const co = s(rec && rec.sub && (rec.sub.company || rec.sub.name)) || 'a sub';
  const seen = {}; arr(job.log).forEach(l => { seen[s(l && l.what)] = 1; });
  let n = 0;
  arr(notes).forEach(x => { const who = s(x.by && (x.by.name || x.by.email)) || 'GrayCo', what = ('📝 Note from ' + who + ' on ' + co + '\'s e-mailed bid: ' + s(x.text).replace(/\s+/g, ' ')).slice(0, 300); if (seen[what]) return; seen[what] = 1; logTo(job, { name: who }, what); n++; });
  if (n) await saveJob(job, { email: s(arr(notes)[0] && arr(notes)[0].by && arr(notes)[0].by.email) || 'bid-inbox' });
  return n > 0;
}
async function jobFor(jobId){ try { return await jobRow(jobId); } catch (e) { return null; } }
function tradeOf(u, crmByEmail, email){
  const t = arr(u && u.trades).map(s).filter(Boolean);
  if (t.length) return t[0];
  const c = crmByEmail[low(email)]; return c ? s(c.trade) : '';
}
async function users(){ try { return (await SP.listRows([SP.eq('collection', 'users')])).map(r => r.data || {}); } catch (e) { return []; } }
async function crmSubsRaw(){ try { return SP.crmSubList(await SP.crmData()); } catch (e) { return []; } }
async function crmRanked(){ try { return await SP.crmSubs(); } catch (e) { return []; } }
function langOf(spUser, crmRaw){ return low((spUser && spUser.lang) || (crmRaw && (crmRaw.lang || crmRaw.language || crmRaw.preferredLang))).slice(0, 2) === 'es' || /spanish|espa/i.test(s(crmRaw && (crmRaw.language || crmRaw.lang))) ? 'es' : 'en'; }

/* patch BPREADY: { why } when the job on the portal has no working plans: the last real look (every 10 minutes), else what its file names say */
function npOf(j, f, items){ if (!PUB().live(j) || !APOST().onPortal(j)) return undefined; const c = PUB().candidates(j, items), any = c.sure.length + c.pics.length + c.links.length; if (!any) return { why: items.length ? 'only a letter, a form or a scope, no plans' : 'no plans added yet' }; return f && f.state === 'none' ? { why: s(f.why) } : undefined; }
/* it went up 🔒 private without plans and they are here now → "make it public?" (a person decides) */
function plansHere(j, f, items){ return !!(s(j.noPlansAt) && PUB().live(j) && !PUB().isPub(j) && j.autoPublic !== true && f && f.state === 'ok' && !npOf(j, f, items)) || undefined; }
/* ── the bid jobs ── */
function arr2(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v : []; }
async function jobsList(){
  const [jobs, invites, bids, plans, qs, mq] = await Promise.all([
    SP.listRows([SP.eq('collection', 'jobs')]), SP.listRows([SP.eq('collection', 'invites')]).catch(() => []), SP.listRows([SP.eq('collection', 'bids')]).catch(() => []),
    SP.listRows([SP.eq('collection', 'plans')]).catch(() => []), SP.listRows([SP.eq('collection', 'questions')]).catch(() => []), SP.listRows([SP.eq('collection', 'mquotes')]).catch(() => [])]);
  const mail = arr(await L.kvGet(T.KV_SUBBIDS).catch(() => [])).filter(x => !MQS().isOwnRec(x));   /* patch MAILQUOTE: GrayCo's own mail is never a bid */
  const prAll = {}, mqN = {}; mq.forEach(r => { if (r && r.job_id) mqN[r.job_id] = (mqN[r.job_id] || 0) + 1; });   /* patch BIDAUTO: every plan / info request and material quote a sub ever sent */
  const reqN = {}, reqAt = {}; (await SP.listRows([SP.eq('collection', 'planreqs')]).catch(() => [])).forEach(r => { if (r && r.job_id) prAll[r.job_id] = (prAll[r.job_id] || 0) + 1; if (SP.prOpen && SP.prOpen(r.data)) { reqN[r.job_id] = (reqN[r.job_id] || 0) + 1; const a = s(r.data && r.data.at); if (a && (!reqAt[r.job_id] || a < reqAt[r.job_id])) reqAt[r.job_id] = a; } });   /* + the oldest open one (patch BPAPPR) */   /* patch PLANREQ: 📩 open plan / info requests */
  const askN = {}, addAsk = id => { if (id) askN[id] = (askN[id] || 0) + 1; };   /* BIDASK: every open question / request on a job, one count */
  qs.forEach(r => { if (r && r.data && !s(r.data.answer)) addAsk(s(r.job_id || r.data.jobId)); }); Object.keys(reqN).forEach(k => { askN[k] = (askN[k] || 0) + reqN[k]; });
  try { arr2((await SP.kvRead(['gc_office_tasks'])).gc_office_tasks).forEach(t => { if (t && !t.done && t.kind === 'bidask' && /^(message|matreq)$/.test(s(t.askKind))) addAsk(s(t.bidJobId)); }); } catch (e) {}
  const c = counts(invites, bids, mail, plans, qs);
  let NP = {}; try { NP = await BRD().flags(); } catch (e) { NP = {}; } const PIT = {}; plans.forEach(r => { PIT[s(r.job_id || r.id)] = arr(r.data && r.data.items); });   /* patch BPREADY: the red "No plans" mark */
  const AW = awardsByJob(bids, mail, await users());   /* patch AWARDSUB: each job's selected / awarded bids (staff only) */
  const ps = await SP.poSync(jobs.map(r => r.data || {}), { by: 'bidpo-sync' }).catch(() => ({ jobs: jobs.map(r => r.data || {}) }));   /* patch BIDPO: the CRM's PO on every bid job */
  return ps.jobs.filter(j => j.id && (!GONE.test(s(j.status)) || restorable(j))).map(j => {
    const k = c(j.id);
    /* patch BIDAUTO: opened by the old automatic way, never touched by a person or a sub → a draft (hidden from subs, not "on the bid portal") */
    const ao = !GONE.test(s(j.status)) && BPX.autoOpened(j), touch = { invites: k.invites, bids: k.bids, questions: k.questions, planreqs: prAll[s(j.id)] || 0, mquotes: mqN[s(j.id)] || 0 }, ad = ao && !BPX.subTouched(touch);
    return {
    autoDraft: ad, autoOpenedTouched: ao && !ad, subTouch: ao ? touch : undefined, personOpened: BPX.personOpened(j),
    deleted: GONE.test(s(j.status)), deletedAt: s(j.archivedAt), deletedBy: s(j.archivedBy),   /* patch SYS2: 🗑 Deleted (n), restorable for 30 days */
    archived: GONE.test(s(j.status)) && (/^(auto|taken off)$/.test(s(j.archivedReason)) || s(j.archivedReason) === DC_WHY /* patch DELCASCADE */), archivedReason: s(j.archivedReason),   /* patch BIDPOST: 🗄 Archived (auto-added, taken off) */
    id: s(j.id), title: s(j.title), address: s(j.address), po: s(j.poNumber), status: s(j.status), draft: j.draft === true || low(j.status) === 'draft' || ad,
    visibility: j.draft === true || low(j.status) === 'draft' || ad ? 'draft' : (s(j.visibility) || 'public'), due: validDay(j.bidDueDate), dueTime: s(j.bidDueTime), trades: tradesPicked(j) ? s(j.tradesSought) : '', tradesSuggested: tradesPicked(j) ? '' : s(j.tradesSought),   /* patch PLANREQ-H */
    invited: k.invites, bids: k.bids, plans: k.plans, openQ: k.openQ, openReq: reqN[s(j.id)] || 0, openAsk: askN[s(j.id)] || 0, reqSince: reqAt[s(j.id)] || '', leadId: s(j.leadInbox && j.leadInbox.id), source: s(j.leadInbox && j.leadInbox.source), autoPrivate: !!j.autoPrivate, updatedAt: s(j.updatedAt),
    pastDue: !!(SP.dueOver && SP.dueOver(j)), lateBids: k.late || 0,   /* patch LATEBID: past the sub due date (Central, the server's rule) → off the default Open list; ⏰ late bids */
    biddingClosed: !!j.biddingClosed, projectType: s(j.projectType), ourDue: validDay(j.ourDue), ourDueTime: s(j.ourDueTime), crmProjectId: s(j.crmProjectId), crmProjectName: s(j.crmProjectName),   /* patch BIDEST: the CRM project this job's awarded bids go into */
    crmLeadId: s(j.crmLeadId), crmEstId: s(j.crmEstId), postedBy: s(j.postedBy), postedByName: s(j.postedByName), postedAt: s(j.postedAt), pmEmail: s(j.pmEmail), pmName: s(j.pmName),   /* patch BIDPOST */
    nameSync: j.nameSync && j.nameSync.want ? { want: s(j.nameSync.want), project: s(j.nameSync.project) } : null, dueSetVia: s(j.dueSetVia),   /* patch BIDDUE: a bid-site rename for the CRM job */
    dueSetAt: s(j.dueSetAt), lastPostedAt: s(j.lastPostedAt), createdAt: s(j.createdAt), dueNotify: j.dueNotify ? { from: s(j.dueNotify.from), to: s(j.dueNotify.to) } : null,   /* patch BIDDUE: the CRM's bid date → this job (staff only) */
    auto: !GONE.test(s(j.status)) && autoAdded(j, k),
    noPlans: npOf(j, NP[s(j.id)], PIT[s(j.id)] || []), plansHere: plansHere(j, NP[s(j.id)], PIT[s(j.id)] || []), auto10: j.auto10 ? { missing: arr(j.auto10.missing), soon: j.autoPublic === true } : undefined,   /* patch BPREADY */
    awards: AW[s(j.id)] || []   /* patch AWARDSUB */
  }; }).sort((a, b) => (a.draft - b.draft) || (s(a.due) || '9999').localeCompare(s(b.due) || '9999') || a.title.localeCompare(b.title));
}
/* ── patch BIDPOST (owner 11/12): "so many not needed, not real leads or plans — make it where I have to put jobs into the bid portal,
   nothing goes automatic" ─────────────────────────────────────────────────────────────────────────────────────────────────────────
   A job a PERSON posted: 📢 Put on bid portal (postedAt), an admin's / estimator's Publish or Make private / public (publishedBy /
   openedBy that is a person), or one made on the bid site itself. AUTO-ADDED: made by the Lead Inbox / the CRM's old "every lead →
   a draft" sweep, never posted by a person, with no plans, bids, invites or questions. "🧹 Clean up auto-added jobs" (an admin's
   click) archives those (status archived, archivedReason auto — restorable any time from 🗄 Archived); nothing is deleted. */
/* patch PLANREQ-H (owner 11/12: "it auto selected a lot of these"): a bid job's trades are only what a PERSON picked (📢 Put on bid portal,
   ✏️ Trades). Trades copied from a bid-board / GC invite by the Lead Inbox are only SUGGESTED (shown as chips to tap), never selected. */
function tradesPicked(j){ if (!j) return false; if (j.tradesPicked === true) return true; return !(s(j.createdBy) === 'lead-inbox' || !!(j.leadInbox && s(j.leadInbox.id))); }
function tradeSplitTop(v, seps){ seps = seps || ',;\n'; var out = [], d = 0, cur = '', str = String(v == null ? '' : v); for (var i = 0; i < str.length; i++) { var c = str[i]; if (c === '(' || c === '[') d++; else if ((c === ')' || c === ']') && d > 0) d--; if (d === 0 && seps.indexOf(c) > -1) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out.filter(Boolean); }   /* patch TRADEEDIT: split a trade list on , ; and new lines, never inside ( ) — "Masonry (CMU, brick)" is one trade */
function tradeSplit(v){ const seen = {}; return tradeSplitTop(s(v), ',;').map(x => s(x)).filter(x => { const k = low(x); if (!x || seen[k]) return false; seen[k] = 1; return true; }); }
function validDay(v){ const d = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || s(v).length > 10 && !/^[T ]/.test(s(v).slice(10, 11))) return ''; const x = new Date(d + 'T12:00:00Z'); return !isNaN(x) && x.toISOString().slice(0, 10) === d ? d : ''; }
function counts(invites, bids, mail, plans, qs){
  const n = {}; const add = (id, k, v) => { if (!id) return; const o = n[id] || (n[id] = { invites: 0, bids: 0, plans: 0, leadPlans: 0, questions: 0, openQ: 0, late: 0 }); o[k] += v == null ? 1 : v; };
  invites.forEach(r => add(r.job_id, 'invites'));
  bids.forEach(r => { if (!(r.data && (r.data.fromEmailBid || r.data.withdrawn === true /* patch MANUALBID */))) { add(r.job_id, 'bids'); if (r.data && r.data.late) add(r.job_id, 'late'); } });   /* patch LATEBID: + ⏰ late bids */
  mail.forEach(x => { if (x && x.jobId) add(x.jobId, 'bids'); });
  plans.forEach(r => { const it = arr(r.data && r.data.items); add(r.job_id || r.id, 'plans', it.length); add(r.job_id || r.id, 'leadPlans', it.filter(leadFile).length); });   /* patch QAA: the bid-board files the Lead Inbox copied in */
  qs.forEach(r => { add(r.job_id, 'questions'); if (!s(r.data && r.data.answer)) add(r.job_id, 'openQ'); });
  return id => n[id] || { invites: 0, bids: 0, plans: 0, leadPlans: 0, questions: 0, openQ: 0, late: 0 };
}
function postedOnPurpose(j){
  const person = v => !!s(v) && s(v) !== 'auto' && s(v) !== 'lead-inbox';
  return !!(s(j.postedAt) || s(j.personOpenedAt) /* patch BIDAUTO */ || (s(j.publishedAt) && person(j.publishedBy)) || (s(j.openedPrivateAt) && !j.autoPrivate && person(j.openedBy)));
}
/* patch QAA (owner 11/12: "start fresh — bid portal empty"): a plan / spec file the Lead Inbox copied in from the bid-board e-mail
   (fromLead, or its staff/lead-inbox/ path) was put there by the old automatic sync, not by a person — it does not make an auto-added
   job "real". A file a person uploaded on the bid site (staff/<month>/…, staff/plans/…) still does. Archived, never deleted. */
function leadFile(f){ return BPX.leadFile(f); }   /* patch PORTALONLY: the one rule lives in _lib/bid-portal.js */
function autoAdded(j, k){
  const fromLead = s(j.createdBy) === 'lead-inbox' || !!(j.leadInbox && s(j.leadInbox.id));
  return fromLead && !postedOnPurpose(j) && !(k.plans - (k.leadPlans || 0)) && !k.bids && !k.invites && !k.questions && !arr(j.specDocs).filter(f => !leadFile(f)).length;
}
async function cleanup(who, b){
  if (!who.admin && !who.office) return { code: 403, error: 'Only an admin or the office cleans up the bid portal.' };   /* patch OWN1209: the one-time clean-up runs for the office too (archives, never deletes) */
  const [jobs, invites, bids, plans, qs] = await Promise.all([SP.listRows([SP.eq('collection', 'jobs')]), SP.listRows([SP.eq('collection', 'invites')]).catch(() => []),
    SP.listRows([SP.eq('collection', 'bids')]).catch(() => []), SP.listRows([SP.eq('collection', 'plans')]).catch(() => []), SP.listRows([SP.eq('collection', 'questions')]).catch(() => [])]);
  const c = counts(invites, bids, arr(await L.kvGet(T.KV_SUBBIDS).catch(() => [])), plans, qs);
  const todo = jobs.map(r => Object.assign({}, r.data || {})).filter(j => j.id && !GONE.test(s(j.status)) && autoAdded(j, c(j.id)));
  if (b.dry) return { ok: true, count: todo.length, sample: todo.slice(0, 25).map(j => s(j.title) || j.id) };
  const at = nowIso();
  todo.forEach(j => { j.archivedFrom = { status: s(j.status), visibility: s(j.visibility), draft: j.draft === true }; Object.assign(j, { status: 'archived', archivedAt: at, archivedBy: who.email, archivedReason: 'auto' });
    logTo(j, who, '🗄 Archived by "Clean up auto-added jobs" (auto-added, never posted, no plans / bids / invites)'); j.updatedAt = at; });
  if (todo.length) await SP.upsertRows(todo.map(j => SP.rowFor('jobs', j)), who.email);
  return { ok: true, archived: todo.length, ids: todo.map(j => j.id) };   /* patch OWN1209: the ids, for ↩ Undo (op restore) */
}
/* who may put a job on the bid portal: an admin, an estimator, or the PM of that job / lead (and whoever posted it, for changes) */
let CRMC = null;
async function crmLists(){ if (CRMC && Date.now() - CRMC.at < 30000) return CRMC.v; let v = {}; try { v = await SP.kvRead(['projects', 'leads', 'users']); } catch (e) { v = {}; } CRMC = { at: Date.now(), v }; return v; }
/* patch ESTTYPES (owner 12/9: "any PM can post line items / trades for any jobs on the portal as bid items"): posting BID ITEMS (selected
   scopes of a job, op postjob with bidItems) is open to Owners / executives (admin), the office, estimators and ANY project manager — by role
   (gc_staff profile / role, or the CRM people list's role / title), never a name, any job. Field roles (superintendent, foreman, crew) are not
   PMs here. Only this action: the whole-job post, awards and the rest keep posterRole. */
const PM_RX = /project\s*manager|\bpm\b|\bapm\b|senior\s*pm/i, FIELD_RX = /superintendent|\bsuper\b|foreman|field|crew|laborer|technician|\btech\b|helper/i;
async function bidItemRole(who){
  if (who.admin) return 'admin';
  if (who.estimator) return 'estimator';
  if (who.office) return 'office';
  let t = low(s(who.role) + ' ' + s(who.prof));
  try { const d = await crmLists(); const u = arr(d.users).find(x => x && low(x.email) === who.email && x.active !== false); if (u) t += ' ' + low(s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile)); } catch (e) {}
  if (PM_RX.test(t) && !(FIELD_RX.test(t) && !/project\s*manager/i.test(t))) return 'pm';
  return '';
}
function cleanBidItems(v){ return arr(v).filter(x => x && s(x.trade)).slice(0, 30).map(x => ({ trade: s(x.trade).slice(0, 60), scope: s(x.scope).slice(0, 6000), lines: Math.max(0, Math.round(Number(x.lines) || 0)) })); }
/* patch SUBREVIEW (owner 12/14, decision 8): who may 🏆 award a sub bid — an admin, an estimator, AND a PM on THEIR OWN job (by role + the
   job's PM assignment — the bid job's pmEmail or its CRM project's PM — never by a name; _lib/jobpm.js) */
async function canAward(who, job){
  if (who.admin || who.estimator) return true;
  if (!job) return false;
  try {
    const JP = require('./_lib/jobpm.js'), d = await crmLists(), users = arr(d.users);
    if (!JP.pmRole(who, users)) return false;
    if (JP.assigned(who, job, users)) return true;
    const pid = s(job.crmProjectId), p = pid && arr(d.projects).find(x => x && s(x.id) === pid);
    return !!(p && JP.assigned(who, p, users));
  } catch (e) { return false; }
}
/* patch SUBTKVIEW: who sees the subs' takeoffs on a bid job — by ROLE (Owners / admins, Executives, the office, estimators) or the job's own PM
   (role + the job's PM assignment, _lib/jobpm.js via canAward); never by a person's name */
async function mayTakeoffs(who, job){
  if (who.admin || who.exec || who.tier === 'executive' || who.office || who.estimator) return true;
  return !!job && await canAward(who, job);
}
async function posterRole(who, ref, job){
  if (who.admin) return 'admin';
  if (who.estimator) return 'estimator';
  if (who.office) return 'office';   /* patch SUBAUTO (owner 12/9): the office posts / edits bid-portal jobs too (a ready draft, 📢 Put on bid portal, Manage) */
  if (job && (low(job.postedBy) === who.email || low(job.pmEmail) === who.email)) return 'poster';
  if (job && job.contacts && (low(job.contacts.pmEmail) === who.email || low(job.contacts.estEmail) === who.email)) return 'poster';   /* BIDAPMEDIT */
  const d = await crmLists(), me = arr(d.users).find(u => u && low(u.email) === who.email);
  const names = [low(me && me.name), low(who.name), who.email].filter(Boolean);
  const pid = s(ref.pid) || s(job && job.crmProjectId), leadId = s(ref.leadId) || s(job && job.crmLeadId);
  const p = pid && arr(d.projects).find(x => x && s(x.id) === pid);
  if (p && (names.indexOf(low(p.pm)) > -1 || low(p.pmEmail) === who.email)) return 'pm';
  if (p && (names.indexOf(low(p.apm)) > -1 || names.indexOf(low(p.assistantPm)) > -1 || low(p.apmEmail) === who.email)) return 'pm';   /* BIDAPMEDIT: the job's APM */
  const l = leadId && arr(d.leads).find(x => x && s(x.id) === leadId);
  if (l && (names.indexOf(low(l.pm)) > -1 || names.indexOf(low(l.estimator)) > -1 || low(l.pmEmail) === who.email || low(l.estimatorEmail) === who.email)) return 'pm';
  if (l && (names.indexOf(low(l.apm)) > -1 || names.indexOf(low(l.assistantPm)) > -1 || low(l.apmEmail) === who.email)) return 'pm';   /* BIDAPMEDIT: the lead's APM */   /* patch SUBAUTO: + the bid's estimator by e-mail */
  return '';
}
/* patch DRIVECHECK: does this Google Drive / Docs link open for anyone (no sign-in)? → { ok, open: true | false | null, why } */
async function linkCheck(b){
  let u = null; try { u = new URL(s(b && b.url)); } catch (e) { return { ok: false, open: null, why: 'not a link' }; }
  if (u.protocol !== 'https:' || !/^(drive|docs)\.google\.com$/i.test(u.hostname)) return { ok: true, open: null, why: 'not a Google Drive link' };
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 7000);
  try { const r = await fetch(u.toString(), { redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (GrayCo link check)' } });
    const loc = s(r.headers.get('location'));
    if (r.status >= 300 && r.status < 400) return { ok: true, open: !/accounts\.google\.com|ServiceLogin/i.test(loc), why: /accounts\.google\.com|ServiceLogin/i.test(loc) ? 'sign-in required' : 'redirect' };
    if (r.status === 401 || r.status === 403) return { ok: true, open: false, why: 'restricted' };
    if (r.status === 404) return { ok: true, open: false, why: 'not found' };
    let txt = ''; try { txt = (await r.text()).slice(0, 200000); } catch (e) {}
    if (/ServiceLogin|You need access|Request access|accounts\.google\.com\/v3\/signin/i.test(txt)) return { ok: true, open: false, why: 'restricted' };
    return { ok: true, open: r.status === 200, why: 'status ' + r.status };
  } catch (e) { return { ok: true, open: null, why: 'could not check' }; } finally { clearTimeout(t); }
}
/* patch DRIVEOPEN: the job's Drive links subs may see → "anyone with the link can view" (logged in the job's staff history) */
async function driveOpen(job, who){
  let res = []; try { res = await require('./_lib/driveopen.js').openJob(job, who); } catch (e) { res = []; }
  const did = res.filter(r => r.opened), bad = res.filter(r => !r.ok);
  if (did.length || bad.length) { try { did.forEach(r => logTo(job, who, '🔓 Drive link opened to anyone with the link (view only): ' + (r.label || 'Plans')));
    bad.forEach(r => logTo(job, who, '⚠ Drive link still restricted (' + r.why + '): ' + (r.label || 'Plans') + ' — Share → Anyone with the link → Viewer'));
    if (did.length || bad.length) await SP.upsertRows([SP.rowFor('jobs', job)], who.email); } catch (e) {} }
  return res.filter(r => r.opened || !r.ok).map(r => ({ label: r.label, opened: !!r.opened, why: r.ok ? '' : s(r.why) }));
}
/* patch DLFIX-DRIVE (owner 12/16): the job's Drive links subs may see that anyone-with-the-link can't open → ONE ✅ Approvals / 🔔 card per link
   for the admin + office roles (_lib/drivepublic.js; no text, no e-mail). At most 3.5 s here — the background copy run (drivepdf-background)
   asks again with time to spare, and the same link never makes a second card. */
async function drivePublicAsk(job, who){
  try { const V = require('./_lib/subvis.js'), links = arr(job && job.plansLinks).filter(l => l && V.visible(l, 'link'));
    if (!links.some(l => require('./_lib/drivepublic.js').isDrive(l.url))) return null;
    return await Promise.race([require('./_lib/drivepublic.js').queue(links, { where: s(job.title || job.name), jobId: s(job.id), by: s(who && who.email) }), new Promise(r => setTimeout(() => r(null), 3500))]);
  } catch (e) { return null; }
}
/* patch DLFIX-DRIVE: the CRM's 🔗 Drive links block — the waiting cards, and ✅ Done (checks the link again; still private → stays open). Admin / office only. */
async function drivePub(who, b){
  if (!who.admin && !who.office) return { code: 403, error: 'Only an admin or the office.' };
  const DP = require('./_lib/drivepublic.js');
  if (b.done) { const h = await DP.done(s(b.done), who); return { ok: true, public: !!h.public, still: !!h.stillPrivate, said: h.said || h.error || '', waiting: await DP.waiting() }; }
  return { ok: true, waiting: await DP.waiting(), steps: DP.STEPS };
}
function cleanLinks(v){ return arr(v).filter(x => x && /^https?:\/\/\S+$/i.test(s(x.url))).map(x => ({ url: s(x.url).slice(0, 1000), label: s(x.label).slice(0, 120) || 'Plans' })).slice(0, 20); }
/* patch BIDFORM (owner 12/8): bid forms are staff only. Who among staff sees them: Owners, executives, the office, estimators — and a PM (or
   anyone else) only when on that lead / job (posterRole 'pm' / 'poster'). By role, never a name. The 🔒 / 👁 toggle: Owners / estimators. */
function BFM(){ return require('./_lib/bidform.js'); }
async function seesForms(who, job, role){
  const r = BFM().rolesOf(s(who.role), null);
  if (BFM().staffMaySee({ admin: who.admin || r.admin, exec: r.exec, office: who.office || r.office, estimator: who.estimator || r.estimator })) return true;
  const pr = role !== undefined ? role : await posterRole(who, {}, job).catch(() => '');
  return pr === 'pm' || pr === 'poster';
}
function canVis(who){ return BFM().canToggle({ admin: who.admin, estimator: who.estimator }); }
/* a file's 🔒 / 👁 picked on the 📢 Put on bid portal form (only an Owner's / estimator's counts; the rule decides otherwise) */
function visPick(who, f, name, job){
  const v = low(f && f.vis); if ((v !== 'staff' && v !== 'subs') || (v === 'subs' && !canVis(who))) return {};   /* 🔒 from anyone (safer); 👁 only from an Owner / estimator */
  logTo(job, who, (v === 'staff' ? '🔒 Staff only: ' : '👁 Shown to subs: ') + s(name) + ' (on the bid portal form)');
  return { vis: v, visBy: who.email, visAt: nowIso() };
}
/* a file as staff see it: + its category and whether subs get it (the 🔒 badge) */
function fileTag(f, kind){ const st = BFM().state(f, kind); return Object.assign({}, f, { cat: st.cat, staffOnly: st.staff, unsure: st.unsure, visSet: st.set, why: st.why }); }
function tagJob(job, see){
  const one = (l, k) => arr(l).map(f => fileTag(f, k)).filter(f => see || !f.staffOnly);
  const j = Object.assign({}, job);
  if (Array.isArray(j.tradeScopes)) j.tradeScopes = j.tradeScopes.map(ts => ts && Array.isArray(ts.files) ? Object.assign({}, ts, { files: one(ts.files, 'scope') }) : ts);
  if (Array.isArray(j.addenda)) j.addenda = j.addenda.map(a => a && Array.isArray(a.files) ? Object.assign({}, a, { files: one(a.files, 'addendum') }) : a);
  if (Array.isArray(j.plansLinks)) j.plansLinks = one(j.plansLinks, 'link');
  return j;
}
function planMeta(job){ const m = {}; arr(job && job.plans).forEach(x => { if (x && s(x.name)) m[s(x.name)] = x; }); return m; }
function planWithMeta(p, meta){ const m = meta[s(p && p.name)] || {}; return Object.assign({}, p, { category: s(p.category) || s(m.category), vis: s(p.vis) || s(m.vis) }); }
/* 🔒 / 👁 on a file already on the bid job — Owners / estimators; logged on the job; archived never purged (only the mark changes) */
async function fileVis(who, b){
  if (!canVis(who)) return { code: 403, error: 'Only an Owner or an estimator changes who sees a file.' };
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const v = low(b.vis); if (v !== 'staff' && v !== 'subs' && v !== '') return { code: 400, error: 'Pick staff only or show to subs.' };
  const ref = s(b.fileRef), nm = s(b.name), hit = f => f && ((ref && s(f.fileRef) === ref) || (!ref && nm && s(f.name) === nm));
  const set = f => { if (v) { f.vis = v; f.visBy = who.email; f.visAt = nowIso(); } else { delete f.vis; f.visBy = who.email; f.visAt = nowIso(); } };
  let found = null, items = null;
  items = await SP.plansOf(job.id).catch(() => []);
  items.forEach(f => { if (hit(f)) { set(f); found = found || f; } });
  arr(job.plans).forEach(m => { if (m && found && s(m.name) === s(found.name)) { if (v) m.vis = v; else delete m.vis; } else if (m && !found && nm && s(m.name) === nm) { if (v) m.vis = v; else delete m.vis; found = m; } });
  arr(job.tradeScopes).forEach(ts => arr(ts && ts.files).forEach(f => { if (hit(f)) { set(f); found = found || f; } }));
  arr(job.addenda).forEach(a => arr(a && a.files).forEach(f => { if (hit(f)) { set(f); found = found || f; } }));
  ['specDocs', 'scopeDocs'].forEach(k => arr(job[k]).forEach(f => { if (hit(f)) { set(f); found = found || f; } }));
  if (!found) return { code: 404, error: 'That file is not on the job.' };
  logTo(job, who, (v === 'staff' ? '🔒 Staff only: ' : v === 'subs' ? '👁 Shown to subs: ' : '↺ Back to the bid-form rule: ') + s(found.name));
  await SP.upsertRows([SP.rowFor('jobs', Object.assign(job, { updatedAt: nowIso() }))].concat(items.length ? [{ collection: 'plans', id: job.id, job_id: job.id, data: { items } }] : []), who.email);
  return { ok: true, file: fileTag(Object.assign({}, found, { vis: v || undefined }), 'plan') };
}
/* 🔒 Portal check (read only): every job on the portal now with a file subs no longer get (a bid form), so the owner sees what changed */
async function portalCheck(){
  const rows = await SP.listRows([SP.eq('collection', 'jobs')]).catch(() => []);
  const plans = await SP.listRows([SP.eq('collection', 'plans')]).catch(() => []), pi = {}; plans.forEach(r => { pi[s(r.id)] = arr(r.data && r.data.items); });
  const out = [];
  rows.forEach(r => { const j = r.data || {}; if (!j.id || j.draft === true || low(j.status) === 'draft' || GONE.test(s(j.status)) || j.archivedAt) return;
    let auto = false; try { auto = BPX.autoOpened(j); } catch (e) {} if (auto) return;
    const hid = BFM().filesOf(j, pi[s(j.id)] || []).map(x => ({ x, st: BFM().state(x.f, x.kind) })).filter(y => y.st.staff)
      .map(y => ({ name: s(y.x.f.name || y.x.f.label), where: y.x.where, fileRef: s(y.x.f.fileRef), unsure: y.st.unsure, why: y.st.why || (y.st.set === 'staff' ? 'marked staff only' : '') }));
    if (hid.length) out.push({ id: s(j.id), title: s(j.title), visibility: s(j.visibility) || 'public', due: s(j.bidDueDate), files: hid }); });
  out.sort((a, b) => a.title.localeCompare(b.title));
  return { ok: true, at: nowIso(), jobs: out, files: out.reduce((n, j) => n + j.files.length, 0) };
}
async function postedView(who, jobId){
  const job = await jobRow(jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const pr0 = await posterRole(who, {}, job); if (!pr0) return { code: 403, error: 'Only an admin, an estimator or the job\'s PM sees this.' };
  const see = await seesForms(who, job, pr0), meta = planMeta(job);   /* patch BIDFORM */
  const pl = (await SP.plansOf(job.id).catch(() => [])).map(p => fileTag(planWithMeta(p, meta), 'plan')).filter(p => see || !p.staffOnly);
  return { ok: true, job: { id: job.id, title: s(job.title), address: s(job.address), due: validDay(job.bidDueDate), dueTime: s(job.bidDueTime), ourDue: validDay(job.ourDue), ourDueTime: s(job.ourDueTime), visibility: job.draft === true ? 'draft' : s(job.visibility) || 'public',
    trades: tradesPicked(job) ? tradeSplit(job.tradesSought) : [], tradesSuggested: tradesPicked(job) ? [] : tradeSplit(job.tradesSought), scope: s(job.scope), specs: s(job.specifications),   /* patch PLANREQ-H */ links: arr(job.plansLinks), files: pl.map(f => ({ name: s(f.name), fileRef: s(f.fileRef), cat: f.cat, staffOnly: f.staffOnly, unsure: f.unsure, visSet: f.visSet })), canVis: canVis(who), crmFileRefs: arr(job.crmFileRefs),
    archived: GONE.test(s(job.status)), postedBy: s(job.postedBy), postedAt: s(job.postedAt), crmProjectId: s(job.crmProjectId), crmLeadId: s(job.crmLeadId),
    /* patch PORTFORM: the same details 📂 Manage edits — the one "put on the portal" form shows and changes them too (staff only) */
    projectType: s(job.projectType), ownerGc: s(job.ownerGc), showOwnerGc: job.showOwnerGc === true, questionsDue: validDay(job.questionsDue), startDate: validDay(job.startDate), duration: s(job.duration),
    bidInstructions: s(job.bidInstructions), siteWalk: job.siteWalk || null, requirements: job.requirements || null, alternates: arr(job.alternates), unitPrices: arr(job.unitPrices), bidForm: arr(job.bidForm),
    contacts: job.contacts || null, internalNotes: s(job.internalNotes) } };
}
/* patch WONPOST (owner 12/11: "post on our bid portal when a job is won and we are taking bids"): a bid job the bid site marked WON
   (GrayCo won it) stayed closed on a re-post, so subs could not bid. A person's 📢 post for a WON CRM job (the CRM sends takeBids) opens it
   for sub bids again; the job stays known as won (wonAt: the PM is still the subs' contact, supplier materials stay shown). Closed (⏸),
   lost and awarded jobs are unchanged. */
function takesSubBids(job, b){ return !!job && !!b && b.takeBids === true && /^won$/i.test(s(job.status)); }
function postStatus(job, b){ return takesSubBids(job, b) ? 'open' : /^(closed|won|lost|awarded)$/i.test(s(job && job.status)) ? job.status : 'open'; }
/* patch PLANSPUB: the CRM lead of a bid job (where its plans are) */
async function leadOf(job, leadId){ try { const id = s(leadId) || s(job && job.crmLeadId); return id ? P10().findLead((await crmLists()).leads, id) : null; } catch (e) { return null; } }
/* patch BPREADY: a job that is not on the portal yet, about to go on → an admin's approval */
async function openGate(who, job){ if (!job || APOST().onPortal(job)) return null; return BRD().mayOpen(who, job, { leadId: s(job.crmLeadId), pid: s(job.crmProjectId), inboxItem: s(job.leadInbox && job.leadInbox.id) }, BRD().jobValues(job)); }
/* a job that comes back as 🌐 public (restored, put back): without working plans it comes back 🔒 private, and says so */
async function backPublic(job, who){
  if (!PUB().isPub(job)) return null; const r = await PUB().check(job); if (r.state === 'ok') return null;
  job.visibility = 'private'; if (r.state === 'none') PUB().mark(job, who, nowIso());
  logTo(job, who, r.state === 'none' ? '🔒 Back as private: no working plans (' + r.why + ')' : '🔒 Back as private: the plans could not be checked just now');
  return { why: r.why, state: r.state };
}
/* "Plans are here: make it public?" → 🔒 Keep private (the question is not asked again) */
async function plansKeep(who, b){
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  if (!(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, or the PM of this job decides this.' };
  delete job.autoPublic; PUB().unmark(job); logTo(job, who, '🔒 Plans are in, kept private'); await saveJob(job, who); return { ok: true, jobId: job.id };
}
async function postjob(who, b){
  const pid = s(b.pid).slice(0, 120), leadId = s(b.leadId).slice(0, 120), estId = s(b.estId).slice(0, 120);
  let job = s(b.jobId) ? await jobRow(b.jobId) : null;
  if (s(b.jobId) && !job) return { code: 404, error: 'No such bid job.' };
  let adopted = null;
  if (!job) {
    const all = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {});
    const hit = (pid || leadId) ? all.filter(j => (pid && s(j.crmProjectId) === pid) || (leadId && s(j.crmLeadId) === leadId))
      .sort((x, y) => (GONE.test(s(x.status)) - GONE.test(s(y.status))) || s(y.updatedAt).localeCompare(s(x.updatedAt)))[0] : null;
    if (hit) job = Object.assign({}, hit);
    /* patch BSFILL: never a second bid job for the same thing. An open bid job with the same title + street address (made on the bid site
       first, or posted before): a post FOR a CRM lead / job / estimate that it is not linked elsewhere → that job (linked now, no second
       CRM job or PO); otherwise refused with its id */
    else {
      const d = require('./_lib/bsfill.js').dupOf({ title: s(b.title), address: s(b.address) }, all);
      if (d) {
        const clash = (pid && d.crmProjectId && d.crmProjectId !== pid) || (leadId && d.crmLeadId && d.crmLeadId !== leadId) || (estId && d.crmEstId && d.crmEstId !== estId);
        if ((pid || leadId || estId) && !clash) { job = Object.assign({}, all.find(j => s(j.id) === d.id)); adopted = d; }
        else return { code: 409, error: 'Already on the bid portal: “' + d.title + '” — open it (🏗 Bid portal) instead of posting it again.', duplicate: true, existingId: d.id, existingTitle: d.title };
      }
    }
  }
  const bidItems = cleanBidItems(b.bidItems), isBI = bidItems.length > 0;   /* patch ESTTYPES */
  const role = (await posterRole(who, { pid, leadId }, job)) || (isBI ? await bidItemRole(who) : '');
  if (!role) return { code: 403, error: isBI ? 'Owners, executives, the office, estimators and project managers post bid items.' : 'Only an Owner, the office, an estimator, or the PM of this job puts it on the bid portal.' };
  const title = (isBI && job && s(job.title)) ? s(job.title) : s(b.title).slice(0, 200); if (!title) return { code: 400, error: 'Give the job a title.' };   /* ESTTYPES: bid items never rename a posted job */
  /* patch PRIO10 (owner 12/10: "only priority 10 jobs go on the portal"): a lead below priority 10 (or none) is not put ON the portal —
     an Owner / admin / executive may (ADMINPOST makes it 10); a job already on the portal stays and can be edited (_lib/prio10.js) */
  { const pg = await BRD().mayOpen(who, job, { leadId: leadId || s(job && job.crmLeadId), pid: pid || s(job && job.crmProjectId), inboxItem: s(b.inboxItem) }, isBI ? {} : b); if (pg) return pg; }   /* patch BPREADY: not an admin → the filled-in card goes to the admins */
  /* patch RESBIDS (owner 12/16: "I kinda don't want those residential ones' whole jobs going to bid. Maybe trade by trade"): a residential
     LEAD put ON the portal — never from 📢 Ready to post (an automation's draft), never a whole job unless a person chose 🏠 Whole job, and
     🔒 private unless the sheet's own residential public choice was made. Commercial leads, CRM jobs, bid items, a job already on the
     portal: unchanged (_lib/resbids.js) */
  let rbR = null;
  { const lid = leadId || s(job && job.crmLeadId) || s(b.inboxItem), onP = APOST().onPortal(job); let rl = null;
    if (lid && !pid && !onP) { try { rl = (await P10().leadNow(lid)).lead; } catch (e) { rl = null; } }
    rbR = RB().postCheck({ lead: rl, projectType: b.details && b.details.projectType, trades: arr(b.trades), wholeJob: b.wholeJob === true, via: s(b.via), onPortal: onP, isBI: cleanBidItems(b.bidItems).length > 0, pid: pid || s(job && job.crmProjectId), vis: s(b.visibility), resPublic: b.resPublic === true });
    if (rbR.refuse) return rbR.refuse; }
  const keep = (k, v) => b[k] === undefined && job ? v : undefined;   /* a field not sent keeps what the job has */
  let vis = (isBI && job && b.visibility === undefined) ? (s(job.visibility) === 'public' ? 'public' : 'private') : s(b.visibility) === 'public' ? 'public' : 'private', due = b.due === undefined && job ? validDay(job.bidDueDate) : validDay(b.due);
  if (s(b.due) && !due) return { code: 400, error: 'The bid due date is not a date.' };
  const bkV = require('./_lib/bidkinds.js').postVisibility(vis, job, b.details && b.details.projectType); vis = bkV.vis; if (rbR && rbR.forced) vis = 'private';   /* patch RESBIDS */   /* patch BIDKINDS: a residential job goes up 🔒 private (Make public is staff's own step) */
  /* patch DUEFIX (owner 12/10: "it keeps going back to this … i keep changing it"): the 📢 sheet sends the date it was drawn with (baseDue
     'YYYY-MM-DD|HH:MM'). A sheet opened before the date moved elsewhere (the bid site's ✎ Edit Job Details, 📂 Manage, an addendum), or a
     sheet draft restored from earlier, sends that old date back — when the sheet did not change the date, the job's newer date stays. */
  let dueKeep = false;
  if (job && typeof b.baseDue === 'string' && b.due !== undefined) { const bd = b.baseDue.split('|'), bday = validDay(bd[0]), btm = s(bd[1]);
    const curK = validDay(job.bidDueDate) + '|' + s(job.bidDueTime), baseK = bday + '|' + btm;
    if (due + '|' + s(b.dueTime) === baseK && curK !== baseK) dueKeep = true; }
  if (dueKeep) { due = validDay(job.bidDueDate); b = Object.assign({}, b, { dueTime: s(job.bidDueTime) }); }
  const dueFrom = job ? validDay(job.bidDueDate) + '|' + s(job.bidDueTime) : '';
  if (vis === 'public' && !due) return { code: 400, error: 'Add a bid due date — a public bid job needs one (or post it private, for invited subs only).' };
  /* patch PLANSPUB: put up as 🌐 public (or switched to it) → at least one plan that opens, looked at before anything is saved; for everybody */
  const goPub = vis === 'public' && !PUB().isPub(job), oldRefs = {}; arr(job && job.crmFileRefs).forEach(r => { oldRefs[s(r)] = 1; });
  if (goPub) {
    const pj = Object.assign({}, job || {}, { projectType: s(b.details && b.details.projectType) || s(job && job.projectType), resMode: rbR && rbR.res ? rbR.mode : s(job && job.resMode), scope: b.scope === undefined && job ? s(job.scope) : s(b.scope), plansLinks: b.links === undefined && job ? arr(job.plansLinks) : cleanLinks(b.links) });
    const pr = await PUB().check(pj, { open: who, files: arr(b.files).filter(f => f && /^sb:crm-files\//.test(s(f.ref)) && !oldRefs[s(f.ref)]).slice(0, 30) });
    if (pr.state !== 'ok') return PUB().no(pr, PUB().roomOf(pj, await leadOf(job, leadId), PUB().isAdminRole(who)));
  }
  let trades = Array.from(new Set(arr(b.trades).map(x => s(x).slice(0, 60)).filter(Boolean))).slice(0, 30);
  /* patch ESTTYPES: bid items — ONLY the selected scopes go up; a job already on the portal keeps the bid-item trades posted before (adds, never
     drops a scope subs are pricing) */
  if (isBI) { const had = job && job.bidItemsPosted ? tradeSplit(job.tradesSought) : []; bidItems.forEach(x => { if (!trades.some(t => low(t) === low(x.trade))) trades.push(x.trade); });
    had.forEach(t => { if (!trades.some(x => low(x) === low(t))) trades.push(t); }); trades = trades.slice(0, 30); }
  const at = nowIso(), isNew = !job;
  const asgBefore = job ? Object.assign({}, job, { contacts: Object.assign({}, job.contacts || {}) }) : null;   /* patch ASSIGNNOTE: who was on it before this post */
  if (!job) job = { id: 'j_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), createdBy: 'crm-post', createdByName: s(who.name) || who.email, createdAt: at,
    tradeScopes: [], scopeDocs: [], specDocs: [], bidResultsSharing: 'private', grayCoRole: 'gc', poNumber: s(b.po).slice(0, 40), pmId: '', estimatorId: '' };
  if (!isNew && s(job.title) !== title) { job.titleSetAt = at; job.titleSetBy = who.email; delete job.titleSetVia; }   /* patch BIDDUE: a person renamed it (the CRM job follows) */
  const reopenWon = takesSubBids(job, b);   /* patch WONPOST */
  const wasGone = GONE.test(s(job.status));
  if (wasGone) { delete job.archivedAt; delete job.archivedBy; delete job.archivedReason; delete job.archivedFrom; }
  const keepTs = {}; arr(job.tradeScopes).forEach(x => { if (x && s(x.trade)) keepTs[low(x.trade)] = x; });
  const addr0 = keep('address', job && job.address), scope0 = keep('scope', job && job.scope), specs0 = keep('specs', job && job.specifications), links0 = keep('links', job && job.plansLinks);
  Object.assign(job, { title, address: addr0 !== undefined ? s(addr0) : s(b.address).slice(0, 240), bidDueDate: due, bidDueTime: /^\d{2}:\d{2}$/.test(s(b.dueTime)) ? s(b.dueTime) : s(job.bidDueTime),
    scope: scope0 !== undefined ? s(scope0) : s(b.scope).slice(0, 20000), specifications: specs0 !== undefined ? s(specs0) : s(b.specs).slice(0, 20000),
    tradesSought: trades.join(', '), tradeScopes: trades.map(tr => keepTs[low(tr)] || { trade: tr, scope: '' }), visibility: vis, draft: false,
    status: postStatus(job, b), postedAt: job.postedAt || at, postedBy: job.postedBy || who.email, postedByName: job.postedByName || s(who.name) || who.email,
    lastPostedAt: at, lastPostedBy: who.email, crmProjectId: pid || s(job.crmProjectId), crmProjectName: s(b.projectName).slice(0, 200) || s(job.crmProjectName), crmLeadId: leadId || s(job.crmLeadId), crmEstId: estId || s(job.crmEstId),
    pmEmail: low(b.pmEmail).slice(0, 160) || s(job.pmEmail), pmName: s(b.pmName).slice(0, 120) || s(job.pmName), plansLinks: links0 !== undefined ? arr(links0) : cleanLinks(b.links), autoPrivate: false, updatedAt: at });
  if (reopenWon) { job.wonAt = job.wonAt || at; if (job.showSupplierMaterials === undefined) job.showSupplierMaterials = true; job.takingSubBidsAt = at; logTo(job, who, '📢 Won job — taking sub bids (put on the bid portal from the CRM)'); }   /* patch WONPOST */
  /* patch DUEFIX: a date a person picked on the 📢 sheet is a person's date (stamped — a Lead Inbox update or the CRM's older lead date never
     puts an older one back); a stale sheet's date was not taken (dueKeep) — logged */
  if (!isNew && dueFrom !== validDay(job.bidDueDate) + '|' + s(job.bidDueTime)) { job.dueSetAt = at; job.dueSetBy = who.email; delete job.dueSetVia; logTo(job, who, '⏰ Bid due ' + (dueFrom.replace('|', ' ').trim() || 'none') + ' → ' + (s(job.bidDueDate) + ' ' + s(job.bidDueTime)).trim() + ' (📢 bid portal sheet)'); }
  if (dueKeep) logTo(job, who, '⏰ Bid due kept ' + (s(job.bidDueDate) + ' ' + s(job.bidDueTime)).trim() + ' — the 📢 sheet still showed ' + s(b.baseDue).replace('|', ' ').trim() + ' (the date moved since it was opened)');
  /* patch PLANREQ-F (owner 11/12): OUR bid due (to the GC / owner — the lead's date, staff only) is kept apart from the SUB due date subs see */
  job.tradesPicked = true;   /* patch PLANREQ-H: a person picked them on the sheet */
  if (rbR && rbR.res) { job.resMode = rbR.mode; job.resModeAt = at; job.resModeBy = who.email; }   /* patch RESBIDS: trade by trade / 🏠 whole job (staff only) */
  if (isBI) {   /* patch ESTTYPES: each selected bid item's scope text on its trade; the record of what was posted (staff only) */
    bidItems.forEach(x => { const ts = arr(job.tradeScopes).find(y => low(y.trade) === low(x.trade)); if (ts && x.scope) ts.scope = x.scope; });
    const prev = arr(job.bidItemsPosted).filter(y => !bidItems.some(x => low(x.trade) === low(y.trade)));
    job.bidItemsPosted = prev.concat(bidItems.map(x => ({ trade: x.trade, lines: x.lines, estId, at, by: who.email, role }))).slice(-60);
    if (!s(job.scope) || job.scopeFromBidItems) { job.scope = 'Bid items: ' + trades.join(', ') + '. See each trade\'s scope.'; job.scopeFromBidItems = true; }
  }
  if (b.ourDue !== undefined) { job.ourDue = validDay(b.ourDue); job.ourDueTime = job.ourDue && /^\d{2}:\d{2}$/.test(s(b.ourDueTime)) ? s(b.ourDueTime) : ''; }
  /* patch QAA: the bid site lists the job's PM as its contact (job.pmId = their bid-site staff profile, as the bid site's own Add Job picks it);
     the card said "Send bids and questions to: the Project Manager listed on the job" with nobody listed */
  if (!s(job.pmId) && SP.okEmail(low(job.pmEmail))) job.pmId = 'st_' + low(job.pmEmail).split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40);
  if (vis === 'public') Object.assign(job, { publishedAt: job.publishedAt || at, publishedBy: who.email, madePublicAt: job.madePublicAt || at });
  else Object.assign(job, { openedPrivateAt: job.openedPrivateAt || at, openedBy: who.email });
  /* the job's files picked in the CRM (crm-files) → copied to the bid site's own bucket once each */
  const had = {}; arr(job.crmFileRefs).forEach(r => { had[r] = 1; });
  const want = arr(b.files).filter(f => f && /^sb:crm-files\//.test(s(f.ref)) && !had[s(f.ref)]).slice(0, 30), copied = [], failed = [];
  /* patch QAA: the job itself is saved BEFORE the files are copied — a big plan set that runs past the function's time limit
     still leaves the job posted (its files can then go up on the bid site, or as a 🔗 link); posting again copies the rest */
  if (want.length) await SP.upsertRows([SP.rowFor('jobs', Object.assign({}, job, { updatedAt: at }, goPub ? { visibility: 'private' } : {} /* patch PLANSPUB: public only once its plans are on it */))], who.email);
  const zips = [];   /* patch ONEPLAN: a ticked ZIP goes on as its plan files (below), not as one ZIP with whatever else is in it */
  for (const f of want) {
    if ((pid || leadId) && /\.zip$/i.test(s(f.name) || s(f.ref))) { let z = null; try { z = await OPL().unpack(f, Date.now() + 9000); } catch (e) {} if (z && arr(z.items).length) { zips.push(f); had[s(f.ref)] = 1; continue; } }
    let c = null; try { c = await L.portalApi()._copyFile({ ref: s(f.ref), name: s(f.name).slice(0, 160) || 'file', type: s(f.type), size: Number(f.size) || 0, kind: 'plans' }); } catch (e) { c = { name: s(f.name), why: s(e && e.message) }; }
    if (c && c.fileRef) { const g = require('./_lib/tradeguess.js').guess(c.name, '');   /* patch PLANREQ-C: sorted by trade from the name (a scope file also goes on its trade) */
      copied.push(Object.assign({ name: c.name, size: c.size, type: c.type, fileRef: c.fileRef, category: low(f.category) === 'bidform' ? 'bidform' : g.kind === 'specs' ? 'Specs' : g.kind === 'scope' ? 'Scope' : s(f.category).slice(0, 60) || 'Plans', trades: g.trades, kind: g.kind, at, by: who.email }, visPick(who, f, c.name, job))); had[s(f.ref)] = 1; } else failed.push({ name: s(f.name), why: s(c && c.why) || 'not copied' });
  }
  job.crmFileRefs = Object.keys(had).slice(0, 200);
  /* patch ONEPLAN: posted from a lead / project → every plan of it belongs on this job, except the files the person unticked on the sheet
     (an older page that does not say what it left out: only what is added from now on) */
  if ((pid || leadId) && (Array.isArray(b.filesLeft) || !arr(b.files).length || s(b.source) === 'new bid job')) { try { await OPL().fromSource(job.id, { pid, leadId, picked: arr(b.files) }, arr(b.filesLeft), who.email); } catch (e) {} }
  let pl0 = null; if (copied.length) { pl0 = await SP.plansOf(job.id).catch(() => []);   /* patch QAA: the job record lists its plans too (job.plans — what the bid site shows a sub; it said "No plans yet") */
    job.plans = pl0.concat(copied).map(x => ({ name: s(x.name), size: x.size || 0, type: s(x.type), category: s(x.category), version: s(x.version), date: s(x.date), current: !!x.current, trades: arr(x.trades).length ? x.trades : undefined, vis: s(x.vis) || undefined }));   /* patch BIDFORM: + vis */
    copied.filter(x => x.kind === 'scope' && arr(x.trades).length).forEach(x => x.trades.forEach(tr => {   /* patch PLANREQ-C */
      let ts = arr(job.tradeScopes).find(y => low(y.trade) === low(tr)); if (!ts) { ts = { id: 'ts_' + crypto.randomBytes(4).toString('hex'), trade: tr, scope: '', files: [] }; job.tradeScopes = arr(job.tradeScopes).concat([ts]); }
      ts.files = arr(ts.files); if (!ts.files.some(f => f.fileRef === x.fileRef)) ts.files.push(Object.assign({ name: x.name, size: x.size, type: x.type, fileRef: x.fileRef, at, by: who.email }, x.vis ? { vis: x.vis } : {}, x.category === 'bidform' ? { category: 'bidform' } : {})); })); }   /* patch BIDFORM: + its 🔒 */
  /* patch PLANSPUB: the plans that are ON the job now (a copy can fail; a ZIP is unpacked after this save) */
  let noP = null, pubLater = false;
  { const itemsNow = copied.length ? pl0.concat(copied) : isNew ? [] : await SP.plansOf(job.id).catch(() => null);
    const pr = PUB().live(job) && (goPub || vis === 'private') ? (itemsNow ? await PUB().check(job, { items: itemsNow }) : { state: 'unsure', why: '' }) : null;
    if (pr && goPub && pr.state !== 'ok') { vis = job.visibility = 'private'; if (isNew) { delete job.publishedAt; delete job.publishedBy; } delete job.madePublicAt; Object.assign(job, { openedPrivateAt: job.openedPrivateAt || at, openedBy: who.email }); if (zips.length) pubLater = true; else noP = pr; }
    else if (pr && pr.state === 'none' && vis === 'private' && !zips.length) noP = pr;
    if (noP && noP.state === 'none') PUB().mark(job, who, at); else if (vis === 'public') PUB().unmark(job); }
  if (adopted) logTo(job, who, '🔗 Linked to the CRM ' + (pid ? 'job' : estId && !leadId ? 'estimate' : 'lead') + ' — this bid job was already on the bid portal (no second job)');   /* patch BSFILL */
  logTo(job, who, (isNew ? '📢 Put on the bid portal' : wasGone ? '📢 Back on the bid portal' : '📢 Bid portal job changed') + ' (' + (vis === 'public' ? '🌐 public' : '🔒 private, invited subs only') + ')' + (trades.length ? ' · trades: ' + trades.join(', ') : '') + (rbR && rbR.res ? (rbR.mode === 'whole' ? ' · 🏠 residential, whole job' : ' · 🏠 residential, trade by trade') : '') + (copied.length ? ' · ' + copied.length + ' file(s)' : '') + (noP ? ' · no plans yet, private only' : ''));
  /* patch BIDPO: the bid job's PO is its CRM job's (matched / assigned the CRM's way when it has none) */
  try { const pd = await SP.poData(); if (arr(pd.projects).length) { const all = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {}).filter(x => x.id !== job.id);
    const pr = require('./_lib/bidpo.js').apply(job, pd, { jobs: all, by: who.email }); job = pr.job; } } catch (e) {}
  /* patch ADMINPOST (owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to estimator"): an Owner / admin /
     executive (by role) puts it ON the portal (first post, or back after it was taken off) → priority 10 + its estimator told (_lib/adminpost.js) */
  let apPoster = null; if (!APOST().onPortal(asgBefore) && APOST().onPortal(job)) { try { apPoster = await APOST().posterOf(who, { admin: who.admin === true, exec: who.exec === true }); } catch (e) { apPoster = null; } }
  else APOST().keep(asgBefore, job);
  const apAt = apPoster ? APOST().stamp(asgBefore, job, apPoster, at) : '';
  const rows = [SP.rowFor('jobs', job)];
  if (copied.length) rows.push({ collection: 'plans', id: job.id, job_id: job.id, data: { items: pl0.concat(copied) } });
  await SP.upsertRows(rows, who.email);
  let zipR = null; if (zips.length) { try {   /* patch ONEPLAN */
    const cl = await crmLists(), who1 = [arr(cl.projects).find(x => x && pid && s(x.id) === pid), arr(cl.leads).find(x => x && leadId && s(x.id) === leadId)].filter(Boolean);
    zipR = await OPL().planset({ pid, leadId, who, recs: who1, loaded: {}, jobs: [job], budget: 9000, docs: zips.map(f => ({ at: pid ? 'p' : 'l', ref: s(f.ref), name: s(f.name), size: Number(f.size) || 0, type: s(f.type), cat: 'Plans/Drawings', fromLead: 'x', day: at })) });
    const jn = await SP.getRow('jobs', job.id); if (jn && jn.data) job = jn.data; } catch (e) { zipR = null; }
    const pr = await PUB().check(job);   /* patch PLANSPUB: its plans came out of the ZIP */
    if (pr.state === 'ok' && pubLater) { vis = job.visibility = 'public'; Object.assign(job, { publishedAt: job.publishedAt || at, publishedBy: who.email, madePublicAt: at }); PUB().unmark(job); logTo(job, who, '🌐 Public: its plans are on it'); await saveJob(job, who); }
    else if (pr.state !== 'ok') { noP = pr; if (pr.state === 'none') { PUB().mark(job, who, at); await saveJob(job, who); } } }
  if (copied.length || arr(job.plansLinks).length) { try { await SP.notifyPlanRequests(job.id); } catch (e) {} }   /* patch PLANREQ */
  const drive = await driveOpen(job, who);   /* patch DRIVEOPEN */
  try { await require('./_lib/drivepdf.js').onPosted(job); } catch (e) {}   /* patch PLANTAKEOFF: its Drive links → PDF copies for subs (background) */
  await drivePublicAsk(job, who);   /* patch DLFIX-DRIVE: a Drive link subs can't open yet → 🔗 card for admin + office */
  let apR = null; if (apAt) { try { apR = await APOST().after(asgBefore, job, apPoster, s(b.via) === 'auto10' ? Object.assign({ group: (e, x) => BRD().later(e, Object.assign({ k: 'est' }, x)) }, JASG_OPTS) : JASG_OPTS); } catch (e) { apR = null; } }   /* patch ADMINPOST */
  if (s(b.via) !== 'auto10' /* patch BPREADY: a post that runs by itself never invites: the list waits for an Admin (_lib/inviteok.js) */ && !APOST().onPortal(asgBefore) && APOST().onPortal(job)) { try { await require('./_lib/subgroups.js').onPosted(job, who); } catch (e) {} }   /* patch SUBGROUPS2: auto-invite — nothing unless an Admin switched it on */
  try { await JASG().bidJob(asgBefore, job, who, Object.assign({}, JASG_OPTS, apR && apR.skip ? { skip: apR.skip } : {})); } catch (e) {}   /* patch ASSIGNNOTE: the PM / estimator put on it here → their 🔔 notice (+ a work-hours text), once (ADMINPOST: not twice) */
  /* patch PORTFORM: the details the one "put on the portal" form also takes (the same op 📂 Manage → 📝 Details saves) — only what changed */
  let det = null; if (b.details && typeof b.details === 'object') { const d = { jobId: job.id };
    PF_KEYS.forEach(k => { if (b.details[k] !== undefined) d[k] = b.details[k]; });
    if (Object.keys(d).length > 1) { try { det = await details(who, d); } catch (e) { det = { code: 500, error: s(e && e.message) }; } } }
  return Object.assign({ ok: true, jobId: job.id, created: isNew, linkedExisting: !!adopted, visibility: vis, noPlans: noP ? { why: s(noP.why), privateOnly: true, askedPublic: goPub || undefined } : undefined /* patch PLANSPUB */, residentialPrivate: bkV.forced || (rbR && rbR.forced) || undefined, resBids: rbR && rbR.res ? { mode: rbR.mode, forcedPrivate: !!rbR.forced } : undefined, files: copied.length + (zipR ? zipR.pushed : 0), waiting: zipR ? arr(zipR.files).filter(f => !f.bid.length && f.cls === 'unsure').length || undefined : undefined /* ONEPLAN: in the ZIP, for a person to say */, notCopied: failed, role, trades: isBI ? trades : undefined, drive: drive.length ? drive : undefined },
    apAt ? { adminPost: { priority: APOST().PRIO, at: apAt, leadId: s(job.crmLeadId), leadPrio: !!(apR && apR.lead && apR.lead.ok), told: apR ? apR.told : 0 } } : {}, det ? (det.code ? { detailsError: s(det.error) } : { details: arr(det.changed), notice: det.notice }) : {});
}
/* ── patch BSPMAPPR (owner 12/8: "show PM approvals from bid site in CRM approvals too"): a PM picked on the bid site by someone who is not
   an Owner (patch BSFILL: job.pmPending) is a card on the CRM's ✅ Approvals. Owners only (by role, 403 otherwise).
     GET  ?pmpicks=1                                     → { picks, decided }  (_lib/bspmappr.js list: who, for which job, picked by whom;
                                                           the decisions of the last 14 days so the CRM closes its own card for the same pick)
     POST { op:'pmpick', jobId, act:'approve'|'other'|'decline', pm:{ name, email }, pendingAt }
                                                         → the bid job: the PM set (or the pick cleared), pmDecided, its log; the answer
                                                           names the linked CRM lead / job — the CRM page then assigns it through the
                                                           Leads page's normal assign (the one ASGTEXT text, quiet hours) and logs it there */
function BSPM(){ return require('./_lib/bspmappr.js'); }
/* patch ASSIGNNOTE (owner 12/10: "when we get assigned to jobs we get notified in crm and text if during work hours") — _lib/jobassign.js */
function JASG(){ return require('./_lib/jobassign.js'); }
function APOST(){ return require('./_lib/adminpost.js'); }   /* patch ADMINPOST */
function P10(){ return require('./_lib/prio10.js'); }   /* patch PRIO10 */
function RB(){ return require('./_lib/resbids.js'); }   /* patch RESBIDS */
const JASG_OPTS = { rowEmail: async id => { const r = await SP.getRow('users', id); return r ? low(r.email || (r.data && r.data.email)) : ''; } };
async function pmPeople(){ let staff = [], users = []; try { staff = await SP.staffList(); } catch (e) {} try { users = arr((await crmLists()).users); } catch (e) {} return { staff, users }; }
/* patch PICKROLES (owner 12/10): the PM an Owner picks here is a Project Manager, an APM or an Owner (_lib/pickroles.js — the CRM's
   PM pickers' rule; a pure estimator only estimates). A person on neither list (typed by hand) is left to the Owner. → '' or their name */
function pickNoPm(pm, pp){
  pm = pm && typeof pm === 'object' ? pm : {}; const e = low(pm.email), n = low(pm.name);
  const u = arr(pp.users).find(x => x && ((e && low(x.email) === e) || (!e && n && low(x.name) === n))) || null;
  const st = arr(pp.staff).find(x => x && low(x.email) === (e || low(u && u.email))) || null;
  if (!u && !st) return '';
  const PR = require('./_lib/pickroles.js');
  return PR.canPm(PR.person(u, st)) ? '' : (s(pm.name) || s(u && u.name) || e);
}
async function pmPicks(who){
  if (!who.admin) return { code: 403, error: 'Only an Owner approves the PM.' };
  const rows = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {}), pp = await pmPeople();
  return Object.assign({ ok: true }, BSPM().list(rows, pp.staff, pp.users, Date.now()));
}
async function pmPick(who, b){
  if (!who.admin) return { code: 403, error: 'Only an Owner approves, changes or declines the PM.' };
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const act = s(b.act), pp = await pmPeople(), asgBefore = Object.assign({}, job, { contacts: Object.assign({}, job.contacts || {}) });   /* patch ASSIGNNOTE */
  if (act === 'other' && !(b.pm && (s(b.pm.email) || s(b.pm.name)))) return { code: 400, error: 'Pick the PM.' };
  if (act === 'other') { const no = pickNoPm(b.pm, pp); if (no) return { code: 400, error: no + ' cannot be the PM: Project Managers, APMs and Owners are (an estimator only estimates).' }; }   /* patch PICKROLES */
  const r = BSPM().decide(job, act, { who: { email: who.email, name: s(who.name) }, pm: b.pm && typeof b.pm === 'object' ? { name: s(b.pm.name).slice(0, 120), email: low(b.pm.email).slice(0, 160) } : null,
    pendingAt: s(b.pendingAt), staff: pp.staff, users: pp.users, at: nowIso(), via: 'crm' });
  if (r.code) return Object.assign({ code: r.code, error: r.error }, r.already ? { already: true } : {});
  await SP.upsertRows([SP.rowFor('jobs', r.job)], who.email);
  const j = r.job;
  try { await JASG().bidJob(asgBefore, j, who, JASG_OPTS); } catch (e) {}   /* patch ASSIGNNOTE: the PM an Owner approved / picked → their 🔔 notice (+ a work-hours text) */
  return { ok: true, act, jobId: s(j.id), job: { id: s(j.id), title: s(j.title), crmLeadId: s(j.crmLeadId), crmProjectId: s(j.crmProjectId), crmEstId: s(j.crmEstId) }, pm: r.pm, picker: r.picker, pending: { name: r.pending.pm.name, email: r.pending.pm.email, at: s(r.pending.at) }, decided: j.pmDecided };
}
const PF_KEYS = ['projectType', 'ownerGc', 'showOwnerGc', 'questionsDue', 'startDate', 'duration', 'bidInstructions', 'siteWalk', 'requirements', 'alternates', 'unitPrices', 'bidForm', 'contacts', 'internalNotes'];
async function unpost(who, b){
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  if (!(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, or the PM of this job takes it off the bid portal.' };
  if (GONE.test(s(job.status))) return { ok: true, jobId: job.id, already: true };
  job.archivedFrom = { status: s(job.status), visibility: s(job.visibility), draft: job.draft === true };
  Object.assign(job, { status: 'archived', archivedAt: nowIso(), archivedBy: who.email, archivedReason: 'taken off' });
  logTo(job, who, '📢 Taken off the bid portal (🗄 Archived — put it back any time)'); await saveJob(job, who);
  return { ok: true, jobId: job.id };
}

const KEEP_DAYS = 30;

/* ═══ patch DELCASCADE ════════════════════════════════════════════════════════════════════════════════════════════
   Owner 12/16 (Leads, 🗑 on a lead that is "On Portal"): "if I delete a job from here that's also on my portal, or from projects and
   it's on my portal, make sure it deletes from the whole system including the bid site and portals."
   POST {op:'delcascade', kind:'lead'|'job', id | ids:[…], leadId? | leadIds:{jobId: leadId}, how?:'deleted'|'archived', on?:false}
     on (default): every bid-site job posted for that CRM lead (crmLeadId / its Lead Inbox id, not one linked to a CRM job) or CRM job
       (crmProjectId; + the job's own lead's posting when it has no job link) is 🗄 ARCHIVED — never purged: status archived, archivedReason
       "deleted in CRM", archivedFrom (its status / visibility / draft) and cascade {kind, id, how, at, by}. Subs no longer see it (open bids,
       the sub portal's Jobs to bid); its invites, bids, Q&A and files stay. Its open plan requests — and, for a job, the sub portal's plan
       requests on that job (crm:<id>) — are closed (kept; closedHow "job deleted" / "job archived").
     on:false (the lead / job restored in the CRM): only what this took off comes back — archivedFrom put back, the marks removed.
       Plan requests stay closed (a sub can ask again).
   Who: per job, the same people who may 📢 take it off the bid portal (admin, estimator, office, the job's PM / poster).
   NOTHING is sent: no e-mail, no text, no bid-site message, nothing queued — the subs simply no longer see the job. */
const DC_WHY = 'deleted in CRM';
/* which CRM lead / job a bid-site job was posted for (ids: a Set; leads: CRM job id → its own lead id) → that id, else '' */
function dcOwner(j, kind, ids, leads){
  if (kind === 'lead') { if (s(j.crmProjectId)) return ''; const c = [s(j.crmLeadId), s(j.leadId), s(j.leadInbox && j.leadInbox.id)].find(x => x && ids.has(x)); return c || ''; }
  if (ids.has(s(j.crmProjectId))) return s(j.crmProjectId);
  if (!s(j.crmProjectId) && s(j.crmLeadId)) { const k = Object.keys(leads).find(pid => ids.has(pid) && leads[pid] === s(j.crmLeadId)); return k || ''; }
  return '';
}
async function delCascade(who, b){
  const kind = s(b.kind) === 'lead' ? 'lead' : s(b.kind) === 'job' ? 'job' : '';
  const list = Array.from(new Set(arr(b.ids).concat(b.id ? [b.id] : []).map(x => s(x).slice(0, 120)).filter(Boolean))).slice(0, 2000);
  if (!kind || !list.length) return { code: 400, error: 'Pick a lead or a job.' };
  const ids = new Set(list), leads = {};
  if (kind === 'job') { const lm = b.leadIds && typeof b.leadIds === 'object' ? b.leadIds : {}; list.forEach(pid => { const l = s(lm[pid] || (list.length === 1 ? b.leadId : '')).slice(0, 120); if (l) leads[pid] = l; }); }
  const on = b.on !== false, how = s(b.how) === 'archived' ? 'archived' : 'deleted', at = nowIso();
  const all = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => Object.assign({}, r.data || {}));
  const save = [], done = [], refused = [], hit = {}, madePrivate = [];
  for (const job of all) {
    if (!job || !s(job.id)) continue;
    const id = dcOwner(job, kind, ids, leads); if (!id) continue;
    const gone = GONE.test(s(job.status)), ours = gone && job.cascade && s(job.cascade.kind) === kind && s(job.cascade.id) === id;
    if (on ? gone : !ours) continue;
    if (!(await posterRole(who, { pid: kind === 'job' ? id : '', leadId: kind === 'lead' ? id : (leads[id] || '') }, job))) { refused.push(s(job.id)); continue; }
    if (on) {
      job.archivedFrom = { status: s(job.status), visibility: s(job.visibility), draft: job.draft === true };
      Object.assign(job, { status: 'archived', archivedAt: at, archivedBy: who.email, archivedReason: DC_WHY, cascade: { kind, id, how, at, by: who.email } });
      logTo(job, who, '🗑 Off the bid portal — the CRM ' + kind + ' was ' + how + ' (🗄 Archived; restoring the ' + kind + ' in the CRM puts it back)');
    } else {
      const f = job.archivedFrom || {};
      Object.assign(job, { status: s(f.status) && !GONE.test(s(f.status)) ? f.status : 'open', visibility: s(f.visibility) || 'private', draft: f.draft === true });
      ['archivedAt', 'archivedBy', 'archivedFrom', 'archivedReason', 'cascade'].forEach(k => { delete job[k]; });
      logTo(job, who, '↩ Back on the bid portal — the CRM ' + kind + ' was restored');
      const np = await backPublic(job, who); if (np) madePrivate.push(s(job.id));   /* patch PLANSPUB */
    }
    job.updatedAt = at; save.push(job); done.push(s(job.id)); hit[s(job.id)] = id;
  }
  if (save.length) await SP.upsertRows(save.map(j => SP.rowFor('jobs', j)), who.email);
  let closed = 0;
  if (on) {
    const jids = done.slice();
    if (kind === 'job') for (const pid of list.slice(0, 50)) { if (await posterRole(who, { pid }, null)) { jids.push('crm:' + pid); hit['crm:' + pid] = pid; } }
    const reqs = [].concat.apply([], await Promise.all(jids.map(j => SP.listRows([SP.eq('collection', 'planreqs'), SP.eq('job_id', j)]).catch(() => []))));
    const open = reqs.filter(r => r && r.data && s(r.data.status) !== 'closed' && !s(r.data.closedAt) && !s(r.data.notifiedAt));
    if (open.length) await SP.upsertRows(open.map(r => ({ collection: 'planreqs', id: r.id, job_id: r.job_id, user_id: r.user_id, email: r.email,
      data: Object.assign({}, r.data, { status: 'closed', closedAt: at, closedHow: 'job ' + how, closedBy: who.email, cascade: { kind, id: hit[s(r.job_id)] || '', at } }) })), who.email);
    closed = open.length;
  }
  return { ok: true, kind, ids: list.length > 50 ? list.length : list, on, jobs: done, planreqs: closed, refused, sent: 0, madePrivate: madePrivate.length ? madePrivate : undefined };
}
function restorable(j){ if (/^(auto|taken off)$/.test(s(j && j.archivedReason)) || s(j && j.archivedReason) === DC_WHY) return true;   /* patch DELCASCADE: + taken off because the CRM lead / job was deleted */   /* patch BIDPOST: archived, not deleted — always back */
  const t = Date.parse(s(j && j.archivedAt)); return !!t && Date.now() - t < KEEP_DAYS * 864e5; }

/* patch BIDEST: a sub bid's file — its name, and the stored ref / link when there is one (the CRM opens it) */
function fileOut(f){ const o = { name: s(f && (f.name || f.fileName)) || 'file' }; const ref = s(f && (f.ref || f.fileRef)); const url = s(f && (f.url || f.link)); if (/^sb:/.test(ref)) o.ref = ref; if (/^https?:\/\//i.test(url)) o.url = url; return o; }

/* ── patch SUBSIMPLE (owner 11/20): the bid PDF, read (_lib/bidread.js) — staff only; 📄 Read / read again; 📩 ask a sub to include /
   clarify a scope line (e-mail + text, tagged 'trade' so ⏸ data-entry mode lets it go); ✓ a scope line reviewed ── */
function BR(){ return require('./_lib/bidread.js'); }
function readOut(r){ if (!r || typeof r !== 'object') return null; const o = { status: s(r.status), at: s(r.at), why: s(r.why).slice(0, 200), total: r.total == null ? null : Number(r.total), typed: r.typed == null ? null : Number(r.typed), mismatch: !!r.mismatch, file: s(r.file).slice(0, 160), validity: s(r.validity).slice(0, 200), schedule: s(r.schedule).slice(0, 300) };
  BR().LISTS.forEach(k => { o[k] = arr(r[k]).map(x => s(x).slice(0, 300)).filter(Boolean).slice(0, 40); }); o.flag = BR().flagText(o); return o; }
async function bidFileBuf(d){
  const ref = s(d.ref || d.fileRef), m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(ref);
  const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), H = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  const base = (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const url = m ? base + '/storage/v1/object/crm-files/' + m[1] : ref && !/^sb:/.test(ref) && !/\.\./.test(ref) ? base + '/storage/v1/object/subportal-files/' + ref.split('/').map(encodeURIComponent).join('/') : '';
  if (!url) return null;
  const r = await fetch(url, { headers: H }).catch(() => null);
  return r && r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
async function bidRead(who, b){
  if (!who.canInvite && !who.canPublic) return { code: 403, error: 'Only an admin, an estimator or the office reads sub bids.' };
  if (s(b.source) === 'email') {   /* patch MAILQUOTE: an e-mailed bid's file → the bid inbox's background reader */
    const sp = MQ().splitId(b.id), x = arr(await L.kvGet(T.KV_SUBBIDS).catch(() => [])).find(y => y && y.id === sp.id); if (!x) return { code: 404, error: 'No such sub bid.' };
    if (!require('./_lib/emailbidread.js').fileOf(x)) return { code: 409, error: 'This e-mail has no file the reader can open.' };
    await L.kvCas(T.KV_SUBBIDS, v => { const l = arr(v); const y = l.find(z => z && z.id === sp.id); if (!y) return undefined; y.readQueuedAt = nowIso(); return l; });
    let ok = false; try { ok = await require('./bid-inbox.js')._lib.handOffJson({ type: 'subbid.read', ids: [sp.id], force: true, by: who.email }); } catch (e) {}
    return { ok: true, queued: !!ok, read: null };
  }
  const row = await SP.getRow('bids', s(b.id)); if (!row || !row.data) return { code: 404, error: 'No such sub bid.' };
  const d = Object.assign({}, row.data), pdf = arr(d.docs).filter(x => x && (/pdf/i.test(s(x.type)) || /\.pdf$/i.test(s(x.name || x.fileName)))).pop();
  if (!pdf) return { code: 409, error: 'This bid has no PDF to read.' };
  const buf = await bidFileBuf(pdf);
  d.read = buf ? await BR().read(buf, d.amount, { name: s(pdf.name || pdf.fileName), timeoutMs: 22000 }) : { status: 'failed', at: nowIso(), why: 'The PDF could not be opened.' };
  d.read.file = s(pdf.name || pdf.fileName).slice(0, 160); d.read.by = who.email;
  await SP.upsertRows([SP.rowFor('bids', d)], who.email);
  return { ok: true, read: readOut(d.read) };
}
async function scopeAsk(who, b){
  if (!who.canInvite && !who.canPublic) return { code: 403, error: 'Only an admin, an estimator or the office asks subs about their bids.' };
  const job = await jobRow(b.jobId).catch(() => null); if (!job) return { code: 404, error: 'No such bid job.' };
  const bid = (await subBids(s(job.id))).find(x => x.id === s(b.id) && x.source === s(b.source)); if (!bid) return { code: 404, error: 'No such sub bid.' };
  const item = s(b.item).slice(0, 200); if (!item) return { code: 400, error: 'Which scope line?' };
  const es = bid.lang === 'es', title = s(job.title).slice(0, 80);
  const text = s(b.text).slice(0, 1500) || (es ? 'GrayCo: en su oferta para ' + title + ' no vemos "' + item + '"' + (b.kind === 'exc' ? ' (la excluye)' : '') + '. ¿Lo incluye? Confirme o mande su oferta revisada (PDF) en bids.grayco-cs.com. Gracias.'
    : 'GrayCo: on your bid for ' + title + ' we do not see "' + item + '"' + (b.kind === 'exc' ? ' (your bid excludes it)' : '') + '. Is it included? Please confirm or send your revised bid (PDF) at bids.grayco-cs.com. Thank you.');
  const out = { ok: true, mail: false, text: false, message: text };
  if (SP.okEmail(low(bid.email))) out.mail = await sendOne(low(bid.email), { subject: (es ? 'Pregunta sobre su oferta — ' : 'Question on your bid — ') + title, html: SP.mailHtml(es ? 'Pregunta sobre su oferta' : 'Question on your bid', [text], { href: 'https://bids.grayco-cs.com/', label: es ? 'Abrir mi oferta' : 'Open my bid' }) }, 'bid_note', { jobId: s(job.id), lang: es ? 'es' : 'en', ref: 'scopeask|' + s(bid.id) + '|' + item });
  const ph = s(bid.phone).replace(/\D/g, '').slice(-10);
  /* patch SUBQUIET: a text only when the gate says the notice is urgent (a question on their bid is portal-only by default) */
  let textOk = false; try { textOk = (await require('./_lib/subnotify.js').settings()).kinds.bid_note === true && !require('./_lib/subnotify.js').quiet(Date.now(), await require('./_lib/subnotify.js').settings()); } catch (e) { textOk = false; }
  if (textOk && ph.length === 10 && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    try { const r = await require('./_lib/bidmail.js').trade(() => fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(process.env.TWILIO_ACCOUNT_SID) + '/Messages.json', { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(process.env.TWILIO_ACCOUNT_SID + ':' + process.env.TWILIO_AUTH_TOKEN).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: '+1' + ph, From: process.env.TWILIO_FROM, Body: text.slice(0, 600) }).toString() })); out.text = !!(r && r.ok); } catch (e) {}
  }
  job.scopeAsks = arr(job.scopeAsks).concat([{ at: nowIso(), by: who.email, bid: s(bid.id), source: s(bid.source), company: s(bid.company || bid.sub).slice(0, 120), trade: s(b.trade || bid.trade).slice(0, 80), item: item, mail: !!out.mail, text: !!out.text }]).slice(-300);
  logTo(job, who, '📩 Asked ' + (bid.company || bid.sub || 'a sub') + ' about "' + item + '"'); await saveJob(job, who);
  return out;
}
async function scopeReview(who, b){
  const job = await jobRow(b.jobId).catch(() => null); if (!job) return { code: 404, error: 'No such bid job.' };
  const k = (s(b.trade).toLowerCase() + '|' + s(b.key)).slice(0, 200); if (!s(b.key)) return { code: 400, error: 'Which scope line?' };
  const R = Object.assign({}, job.scopeReview || {}); if (b.on === false) delete R[k]; else R[k] = { at: nowIso(), by: who.email };
  job.scopeReview = R; await saveJob(job, who);
  return { ok: true, scopeReview: R };
}

/* ── ONE list of a job's sub bids, from bids@, the bid portal and the sub portal ── */
/* patch BIDPDF2: a bid with no PDF waits on the estimator (pending_review) or was not included (archived) — never in the leveling /
   comparison / award list; ?subbids lists those under `held` (each with review: { state, to, decidedBy, reason }) */
async function heldBids(jobId){
  const BRV = require('./_lib/bidreview.js');
  const rows = await SP.listRows([SP.eq('collection', 'bids'), SP.eq('job_id', jobId)]).catch(() => []);
  return rows.map(r => r.data || {}).filter(b => b.id && !b.fromEmailBid && b.withdrawn !== true && BRV.held(b)).map(b => ({ source: 'portal', id: s(b.id), sub: s(b.userName), company: s(b.userCompany), email: low(b.userEmail),
    trade: s(b.trade), amount: b.amount == null || b.amount === '' ? null : Number(b.amount), files: arr(b.docs).map(fileOut), at: s(b.submittedAt || b.updatedAt), scope: s(b.scope).slice(0, 3000), notes: s(b.notes).slice(0, 3000),
    inclusions: s(b.inclusions).slice(0, 2000), exclusions: s(b.exclusions).slice(0, 2000), review: BRV.staffView(b), hasPdf: false, alternates: require('./_lib/bidalts.js').staffOut(b) /* patch BIDALTS */ }))
    .sort((a, b) => (a.review.state === 'pending_review' ? 0 : 1) - (b.review.state === 'pending_review' ? 0 : 1) || s(b.at).localeCompare(s(a.at)));
}
async function bidReview(who, b){
  const BRV = require('./_lib/bidreview.js');
  if (!BRV.mayDecide(who)) return { code: 403, error: 'Only the estimator, the office or an admin decides on a bid with no PDF.' };
  const row = await SP.getRow('bids', s(b.id)).catch(() => null); if (!row || (s(b.jobId) && row.job_id !== s(b.jobId))) return { code: 404, error: 'No such sub bid.' };
  const r = await BRV.decide(s(b.id), b.include === true, { email: who.email, name: who.name }, s(b.reason), { via: 'bid hub' });
  return r.ok ? r : { code: r.code || 400, error: r.error };
}
/* patch BIDPATH BIDPRICE: ✏️ Edit price / ✅ OK (a price read from the PDF) / 🗂 Sort the quotes — an admin, an estimator or this job's PM
   (canAward, by role). The sub's own values stay (subOriginal); the sub never sees GrayCo's edits. _lib/bidprice.js */
async function bidPrice(who, b){
  const BP = require('./_lib/bidprice.js');
  const row = await SP.getRow('bids', s(b.id)).catch(() => null); if (!row || (s(b.jobId) && row.job_id !== s(b.jobId))) return { code: 404, error: 'No such sub bid.' };
  const found = await jobRow(row.job_id).catch(() => null);
  if (!(await canAward(who, found))) return { code: 403, error: 'Only an admin, an estimator or this job\'s PM can change a sub\'s bid price.' };
  const d = Object.assign({}, row.data || {}), by = { email: who.email, name: who.name }, act = s(b.do);
  const r = act === 'ok' ? BP.confirm(d, by, nowIso()) : act === 'sort' ? BP.sort(d, b.picks, by, nowIso()) : BP.edit(d, b, by, nowIso());
  if (!r.ok) return r;
  await SP.upsertRows([SP.rowFor('bids', d)], who.email);
  return Object.assign({ ok: true, id: s(d.id) }, r, BP.staffOut(d));
}
/* patch BIDPDF3: ✎ Enter amount — a bid PDF whose amount the sub left blank; the estimator / office / an admin types it from the PDF so it can
   be compared (never read or guessed from the PDF). Logged on the bid (amountLog: who / when / from / to). */
async function bidAmount(who, b){
  const BRV = require('./_lib/bidreview.js');
  if (!BRV.mayDecide(who)) return { code: 403, error: 'Only the estimator, the office or an admin enters a bid amount.' };
  const row = await SP.getRow('bids', s(b.id)).catch(() => null); if (!row || (s(b.jobId) && row.job_id !== s(b.jobId))) return { code: 404, error: 'No such sub bid.' };
  const d = Object.assign({}, row.data || {});
  if (BRV.held(d)) return { code: 409, error: 'This bid has no PDF — the estimator decides on it first.' };
  const r = BRV.staffAmount(d, b.amount, { email: who.email, name: who.name }, nowIso());
  if (!r.ok) return r;
  await SP.upsertRows([SP.rowFor('bids', d)], who.email);
  return { ok: true, id: s(d.id), amount: r.amount };
}
async function subBids(jobId){
  const [rows, us, raw] = await Promise.all([SP.listRows([SP.eq('collection', 'bids'), SP.eq('job_id', jobId)]).catch(() => []), users(), crmSubsRaw()]);
  const byId = {}, byEmail = {}; us.forEach(u => { if (u.id) byId[u.id] = u; if (u.email) byEmail[low(u.email)] = u; });
  const crmByEmail = {}; raw.forEach(r => { if (r && r.email) crmByEmail[low(r.email)] = r; });
  /* patch BIDPDF3: a bid-site bid's files (bucket paths u/<id>/…) get a short-lived signed link when the list loads, so 📎 See PDF / 📄 open in
     one tap (staff only — this list is the staff's; nothing stored) */
  try { const D = []; rows.forEach(r => arr(r.data && r.data.docs).forEach(d => { if (d && /^u\/[^.][^]*$/.test(s(d.fileRef)) && !/\.\./.test(s(d.fileRef))) D.push(d); }));
    if (D.length && SP.signAll) { const tmp = D.map(d => ({ fileRef: s(d.fileRef) })); await SP.signAll(tmp); tmp.forEach((x, i) => { if (/^https:\/\//.test(s(x.dataUrl))) D[i].url = x.dataUrl; }); } } catch (e) {}
  /* patch BIDPATH BIDPRICE: a PDF bid with no price (or new PDFs) is read here, staff side only — 4 bids a load at most, saved on the bid */
  try { const BP = require('./_lib/bidprice.js'); let n = 0;
    for (const r of rows) { const d0 = r && r.data; if (!d0 || n >= 4 || !BP.needsRead(d0) || d0.fromEmailBid || d0.withdrawn === true) continue; n++;
      const d = Object.assign({}, d0); await BP.analyze(d, { get: ref => SP.storageGet(ref) }, nowIso());
      d.docs = arr(d0.docs).map(x => { const y = Object.assign({}, x); delete y.url; return y; });   /* never store the signed links */
      try { await SP.upsertRows([SP.rowFor('bids', d)], 'pdf-read'); } catch (e) {}
      r.data = Object.assign(d, { docs: arr(d0.docs) }); } } catch (e) { console.warn('[bid-hub] price read', e.message); }
  const out = rows.map(r => r.data || {}).filter(b => b.id && !b.fromEmailBid && b.withdrawn !== true /* patch MANUALBID: a withdrawn manual bid is archived, not listed */ && !require('./_lib/bidreview.js').held(b) /* patch BIDPDF2 */).map(b => {   /* patch BIDSCOPE: an e-mailed bid's portal copy is listed once (as the e-mail) */
    const u = byId[s(b.userId)] || byEmail[low(b.userEmail)] || {};
    const viaPortal = s(b.via) === 'portal' || !!(u.crmSubId || u.bidsRequested);
    const BPS = require('./_lib/bidparts.js').summary(b, 'bids');   /* patch BIDMANUAL: part of it accepted → the accepted amount everywhere (compare, estimate, award) */
    return { source: b.manual ? 'manual' : viaPortal ? 'subportal' : 'portal', id: s(b.id), manual: !!b.manual, enteredBy: b.manual ? s(b.enteredBy && (b.enteredBy.name || b.enteredBy.email)) : undefined, receivedVia: b.manual ? s(b.receivedVia) : undefined,
      partial: BPS.state === 'partial', partLabel: BPS.state === 'partial' ? BPS.label : '', bidAmount: b.amount == null || b.amount === '' ? null : Number(b.amount), sub: s(b.userName || u.name), company: s(b.userCompany || u.company), email: low(b.userEmail || u.email),
      trade: s(b.trade) || tradeOf(u, crmByEmail, b.userEmail || u.email), amount: BPS.state === 'partial' ? BPS.amount : b.amount == null || b.amount === '' ? null : Number(b.amount),
      files: arr(b.docs).map(fileOut), at: s(b.submittedAt || b.updatedAt), awarded: awCrm(b), selected: awSel(b) && !awCrm(b), auto: !!b.autoAward, applied: awApplied(b.appliedToJob), crmSubId: s(u.crmSubId || b.crmSubId) /* patch MANUALBID: a bid entered for a CRM sub carries its id */, userId: s(b.userId || u.id), notSelected: !b.accepted && !!b.rejected,   /* patch AWARDSUB: Accept on the bid site = Selected; GrayCo's award (or the won job) = Awarded */ scope: s(b.scope).slice(0, 3000),
      notes: s(b.notes).slice(0, 3000), awardMailedAt: s(b.awardMailedAt), receivedAt: b.manual ? s(b.receivedAt) : undefined, edited: b.manual ? arr(b.history).filter(h => h && h.changes && !h.changes.withdrawn).length : undefined, /* patch MANUALBID */ lang: langOf(u, crmByEmail[low(b.userEmail || u.email)]),
      phone: s(b.userPhone || u.phone), late: !!b.late, lateAt: s(b.lateAt), lateChangedAt: s(b.lateChangedAt), read: readOut(b.read),   /* patch LATEBID: ⏰ Late bid */
      hasPdf: arr(b.docs).some(d => d && (/pdf/i.test(s(d.type)) || /\.pdf$/i.test(s(d.name || d.fileName)))),
      amountBy: b.amountStaff ? s(b.amountStaff.name || b.amountStaff.by) : undefined,
      alternates: require('./_lib/bidalts.js').staffOut(b.altsStaff ? Object.assign({}, b, { alternates: b.altsStaff }) : b), altsByStaff: !!b.altsStaff, subAlternates: b.altsStaff ? require('./_lib/bidalts.js').staffOut(b) : undefined, ...require('./_lib/bidprice.js').staffOut(b), inclusions: s(b.inclusions).slice(0, 2000), exclusions: s(b.exclusions).slice(0, 2000), submittedAt: s(b.submittedAt), updatedAt: s(b.updatedAt),
      revisions: arr(b.revisions).slice(-30).map(r => ({ at: s(r && r.at), replacedAt: s(r && r.replacedAt), amount: r && r.amount != null && isFinite(Number(r.amount)) ? Number(r.amount) : null, alts: r && Array.isArray(r.alternates) ? r.alternates.length : null })) };   /* patch BIDALTS: base bid stays `amount`; the alternates, files, notes, revisions for 🔍 Bid details (staff only) */   /* patch BIDPDF3: ✎ entered by GrayCo from the PDF */   /* patch SUBSIMPLE: what GrayCo's reader got from the bid PDF (staff only) */   /* patch BIDSCOPE: included (scope) / notes-exclusions, for the scope comparison */
  });
  const job0 = await jobFor(jobId) || { id: jobId };
  try { await require('./_lib/emailbidread.js').queue(arr(await L.kvGet(T.KV_SUBBIDS).catch(() => [])).filter(x => x && x.jobId === jobId), { kvCas: L.kvCas, KEY: T.KV_SUBBIDS, handOff: L.handOffJson }); } catch (e) {}   /* patch MAILQUOTE */
  let emAll = arr(await L.kvGet(T.KV_SUBBIDS).catch(() => []));
  if (emAll.some(x => x && typeof x === 'object')) { try { emAll = require('./_lib/bidshow.js').placeAll(emAll, (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {})); } catch (e) {} }   /* patch BIDSHOW: exact PO / name / address / bid id, read at load time */
  emAll.filter(x => x && x.kind !== 'unsorted' && s(x.jobId) && !MQS().isOwnRec(x)).forEach(x => {   /* patch MAILQUOTE: read at load time (mailquote.js) */
    emailRows(x, job0).forEach(r => { const sub = r.sub, q = r.quote;
      out.push({ source: 'email', id: r.id, part: r.part || undefined, emailId: s(x.id), sub: s(sub.name), company: s(sub.company), email: low(sub.email), trade: r.trade || tradeOf(byEmail[low(sub.email)], crmByEmail, sub.email),
        amount: r.amount, files: arr(x.files).map(fileOut), at: s(x.at), awarded: r.awarded, selected: r.selected, auto: !!x.autoAward, applied: awApplied(r.applied), phone: s(sub.phone),
        scope: (q.scopeText || s(x.text)).slice(0, 3000), emailText: s(x.text).slice(0, 3000), awardMailedAt: s(x.awardMailedAt), lang: langOf(byEmail[low(sub.email)], crmByEmail[low(sub.email)]),
        quote: q, rowItems: r.rowItems, split: r.split, basis: q.basis || '', check: !!q.check, fwdBy: x.fwdBy || undefined, staffNotes: q.staffNotes || [],
        read: q.file ? { status: 'read', total: q.file.total, file: q.file.file, scopeItems: q.file.scopeItems, inclusions: q.file.inclusions, exclusions: q.file.exclusions, alternates: q.file.alternates, clarifications: q.file.clarifications, validity: q.file.validity, schedule: q.file.schedule } : null });
    });
  });
  return out.sort((a, b) => s(a.trade).localeCompare(s(b.trade)) || (a.amount == null) - (b.amount == null) || (a.amount || 0) - (b.amount || 0));
}

/* patch BIDSCOPE: the scope GrayCo SENT for this job (each trade's scope, the job scope, the specifications, the scope / spec
   sheets — their text when the file has it, else only the name) — the CRM flags a sub's exclusion that hits it */
async function sentScope(jobId){
  try {
    const job = await jobRow(jobId); if (!job) return null;
    const docs = arr(job.scopeDocs).concat(arr(job.specDocs)).slice(0, 20).map(f => ({ name: s(f && (f.name || f.fileName)), text: s(f && (f.text || f.extractedText)).slice(0, 6000) }));
    return { scope: s(job.scope).slice(0, 8000), specifications: s(job.specifications).slice(0, 8000), tradeScopes: arr(job.tradeScopes).slice(0, 20).map(x => ({ trade: s(x && x.trade), scope: s(x && x.scope).slice(0, 6000) })), docs };
  } catch (e) { return null; }
}

/* ── the invite picker ── */
/* patch SUBSYNC (owner 11/12: "I approved 2 sub sign-ups on the bid portal — did the info go into our subs list?" / "and a sub list in the bid
   portal to invite to jobs"): one list for the invite picker, the 🏗 Bid portal tab's 👷 Subs list and the CRM's bid-site → Subs sync —
   + contact / phone / license, the papers on file (W-9 / COI / WC with their expiry: the CRM record's own, else the sign-up papers copied to the
   CRM), how many bid jobs each was invited to, and crmDeleted (the CRM sub this bid-site account is linked to was deleted there on purpose:
   the CRM never adds it back). The CRM lists are read ONCE (the tombstones row is ~20 MB; two parallel reads doubled it). */
function papersSum(raw, papers){
  const P = arr(papers), has = k => P.some(p => p && p.kind === k), expOf = k => s((P.filter(p => p && p.kind === k && p.exp).map(p => p.exp).sort().reverse()[0]) || '');
  const r = raw || {}, files = arr(r.files), fk = re => files.some(f => f && re.test(s(f.kind) + ' ' + s(f.sub) + ' ' + s(f.label) + ' ' + s(f.name)));
  return { w9: !!(r.w9 || fk(/w-?9/i) || has('w9')), coi: !!(r.coi || s(r.insExp || r.coiExp || r.glExp) || fk(/\bcoi\b|liabil/i) || has('coi')), coiExp: s(r.insExp || r.coiExp || r.glExp || r.insuranceExp) || expOf('coi'),
    wc: !!(r.wc || r.wcExempt || s(r.wcExp) || fk(/workers|\bwc\b/i) || has('wc')), wcExp: s(r.wcExp) || expOf('wc'), wcExempt: !!(r.wcExempt || P.some(p => p && p.kind === 'wc' && p.exempt)) };
}
/* patch SUBSORT: who sorts the subs = an Owner / Admin or the office, by the staff list's role */
async function sorter(who){ let a = false; try { a = await require('./_lib/bidready.js').isAdmin(who); } catch (e) { a = false; } return { email: who.email, name: who.name, sort: a || !!who.office }; }
function INO(){ return require('./_lib/invonce.js'); }   /* patch INVONCE */
async function geoCache(){ try { const v = await L.kvGet('gc_geo_places'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }   /* the Lead Inbox's free place cache (read only) */
/* patch INVONCE: the job's place for "Within X miles" */
async function jobReach(jobId){
  const j = await jobRow(jobId).catch(() => null); if (!j) return null;
  const cache = await geoCache(), ll = INO().llOf({ address: s(j.address || j.jobAddress || j.location), city: s(j.city), state: s(j.state), zip: s(j.zip), lat: j.lat, lng: j.lng }, cache);
  return { ll: ll ? ll.map(v => Math.round(v * 1000) / 1000) : null, state: INO().placeParts({ address: s(j.address || j.location), city: s(j.city), state: s(j.state), zip: s(j.zip) }).state || '' };
}
function uniqTrades(l){ const seen = {}; return arr(l).map(s).filter(t => t && !seen[low(t)] && (seen[low(t)] = 1)); }
async function subsList(jobId){
  let data = {}; try { data = await SP.crmData(); } catch (e) {}   /* the cache the next three read */
  const [ranked, raw, us, inv] = await Promise.all([crmRanked(), crmSubsRaw(), users(), SP.listRows([SP.eq('collection', 'invites')]).catch(() => [])]);
  const rawById = {}; raw.forEach(r => { if (r && r.id) rawById[s(r.id)] = r; });
  const tomb = (data && data.gc_tombstones && typeof data.gc_tombstones === 'object' && !Array.isArray(data.gc_tombstones)) ? data.gc_tombstones : {};
  const delL = {}; ['subs', 'vendors'].forEach(k => arr(data && data['gc_deleted_' + k]).forEach(id => { delL[s(id)] = 1; }));
  const deleted = id => !!s(id) && !!(tomb['vendors:' + s(id)] || tomb['subs:' + s(id)] || delL[s(id)]);
  const invited = {}, invN = {};
  inv.forEach(r => { const e = low(r.email || (r.data && r.data.email)); if (!e) return; invN[e] = (invN[e] || 0) + 1; if (jobId && s(r.job_id || (r.data && r.data.jobId)) === s(jobId)) invited[e] = 1; });
  const heldOf = {}; inv.forEach(r => { const d = r.data || {}, e = low(d.email); if (e && jobId && s(d.jobId) === s(jobId) && !d.archivedAt && invHeld(d)) heldOf[e] = { sendsAt: s(d.sendsAt), inviteId: s(d.id), sendsWhy: s(d.sendsWhy) }; });   /* patch INVITEHOLD */
  /* patch SUBSYNC (owner: "subs … we already have in the CRM — make sure we don't duplicate if they use the same phone number, name, email
     etc. — make it merge"): each approved bid-site account is matched to the CRM's Subs / Vendors with the shared matcher (sub-match.js:
     link → e-mail → phone → company name; a similar name or two candidates = "🔗 Same sub?" for an owner, never merged on its own) */
  let fvB = null; try { fvB = await require('./_lib/subfav.js').flagger(); } catch (e) { fvB = null; }   /* patch SUGGESTINV: ⭐ a bid-site account starred */
  let fvBR = null; try { fvBR = await require('./_lib/subfav.js').flagger('residential'); } catch (e) { fvBR = null; }   /* patch BIDKINDS: 🏠 Residential preferred */
  let dec = {}; try { dec = (await SP.kvRead(['gc_sub_same'])).gc_sub_same || {}; if (typeof dec === 'string') dec = JSON.parse(dec); } catch (e) { dec = {}; }
  const recs = [], recSeen = {};
  arr(data && data.vendors).concat(arr(data && data.subs)).forEach(r => { const id = r && s(r.id); if (!id || recSeen[id] || deleted(id)) return; recSeen[id] = 1; recs.push(r); });
  const bidUsers = us.filter(u => u.role === 'sub' && u.approved && SP.okEmail(low(u.email)));
  const mOf = {}, linkOf = {};
  bidUsers.forEach(u => {
    const m = SM.match({ email: u.email, phone: u.phone, company: u.company, dba: u.dbaName, name: u.name, city: u.businessCity, state: u.businessState, portalUserId: u.id, crmId: u.crmSubId }, recs, { decisions: dec });
    mOf[s(u.id)] = m; if (m.kind === 'strong' && !linkOf[s(m.rec.id)]) linkOf[s(m.rec.id)] = u;
  });
  const seen = {}, out = [];
  /* patch INVONCE: every e-mail of a sign-up / CRM record that is NOT approved (pending, denied, archived) — never offered under any company */
  const pendE = {}; try { arr((await crmLists()).users).forEach(x => { if (x && SP.okEmail(low(x.email))) pendE[low(x.email)] = 'staff'; }); } catch (e) {}   /* patch INVONCE: a GrayCo employee is never a sub row */
  us.forEach(u => { if (u.role === 'admin' && SP.okEmail(low(u.email))) pendE[low(u.email)] = 'staff'; });
  us.forEach(u => { if (/^(sub|supplier)$/.test(s(u.role)) && INO().statusOf(u) && SP.okEmail(low(u.email))) pendE[low(u.email)] = 1; });
  ranked.forEach(c => { if (c.pending && SP.okEmail(c.email) && !us.some(u => low(u.email) === c.email && u.approved === true)) pendE[c.email] = 1; });
  ranked.forEach(c => {
    if (!SP.okEmail(c.email) || seen[c.email]) return; seen[c.email] = 1;
    if (pendE[c.email]) { seen[c.email] = 0; return; }   /* patch INVONCE */
    if (c.flag === 'dnu') return;   /* ⛔ Do not use: never offered */
    const u = us.find(x => low(x.email) === c.email) || linkOf[s(c.id)], rr = rawById[c.id] || {};
    if ((c.pending && !(u && u.role === 'sub' && u.approved)) || INO().statusOf(u && /^(sub|supplier)$/.test(s(u.role)) ? u : null, u && /^(sub|supplier)$/.test(s(u.role)) ? null : rr)) { seen[c.email] = 0; return; }   /* patch INVONCE: + a bid-site account still pending / denied / archived (the CRM record looked fine) — approved only */   /* patch SUBAPPR: a sign-up GrayCo has not approved (pending / denied / archived) is never offered */
    const noInvite = IV.blocked(Object.assign({}, rr, { email: c.email, name: c.name, company: c.company || s(rr.company), trade: c.trade }));   /* patch BIDINVITE2: stays in the lists, never offered / bulk-invited */
    out.push({ noInvite: noInvite || undefined, email: c.email, name: c.name, company: c.company || (u && u.company) || '', trade: c.trade || (u && arr(u.trades)[0]) || '', trades: uniqTrades(arr(u && u.trades).concat(s(c.trade).split(/\s*[,;\/]\s*/))),
      flag: c.flag, flagRes: c.flagRes, grade: c.grade, score: c.score, lang: langOf(u, rr), onBidSite: !!(u && u.approved), invited: !!invited[c.email], invitedCount: invN[c.email] || 0, crmId: s(c.id), portalUserId: s(u && u.id), papers: arr(u && u.papersCrm).slice(0, 20),   /* patch SIGNUPPAPERS */
      contact: s(rr.contact) || s(u && u.name), phone: s(c.phone || rr.phone), license: s(rr.license || rr.licenseNumbers), pp: papersSum(rr, u && u.papersCrm),
      coId: s(c.id), person: s(rr.contact || rr.contactName) });
    /* patch SUBCO (Owner 12/9: "same company — 2 people … send to both; when I say a first name, send to that one"): each other person at this company
       with an e-mail is its own pickable row (coId = the company) — a company pick is all of them, a person pick is that one e-mail */
    SM.peopleOf(rr).forEach(p => {
      const pe = low(p.email);
      /* patch SUBMERGE2: the same person's other e-mail (two records merged: "Luis" + "Luis Cancino") is NOT its own row — it rides on the
         person's row (alsoEmails: an invite gives it the job's access too; the e-mail itself goes to the row's e-mail) */
      const also = arr(p.alsoEmails).map(low).filter(x => SP.okEmail(x) && !seen[x] && x !== pe && !pendE[x]);   /* patch INVONCE: + never a pending sign-up's e-mail */
      if (also.length && SP.okEmail(pe)) { const row = out.find(x => x.email === pe && x.coId === s(c.id)); if (row) { also.forEach(x => { seen[x] = 1; }); row.alsoEmails = arr(row.alsoEmails).concat(also); if (!row.onBidSite) row.onBidSite = also.some(x => us.some(u => low(u.email) === x && u.role === 'sub' && u.approved)); if (also.some(x => invited[x])) row.invited = true; return; } }
      if (!SP.okEmail(pe) || seen[pe]) return; seen[pe] = 1; also.forEach(x => { seen[x] = 1; });
      const pu = us.find(x => low(x.email) === pe), base = out[out.length - 1].email === c.email ? out[out.length - 1] : null;
      /* patch INVONCE (owner 12/14: "Caleb not approved, shouldn't be here"): a contact whose own bid-site account is pending / denied / archived,
         a supplier, or another company's account — or an e-mail of a pending sign-up / CRM record — is never a row under this company */
      if (pendE[pe] || (pu && (INO().statusOf(pu) || pu.role === 'supplier' || (s(pu.crmSubId) && s(pu.crmSubId) !== s(c.id))))) return;
      const foreign = SM.contactForeign ? SM.contactForeign(rr, pe) : false;
      out.push({ noInvite: noInvite || undefined, email: pe, name: p.name || s(pu && pu.name), company: c.company || c.name || '', trade: arr(p.trades)[0] || c.trade || '', trades: uniqTrades(arr(p.trades).length ? p.trades : (base ? base.trades : [])),
        flag: c.flag, flagRes: c.flagRes, grade: c.grade, score: c.score, lang: langOf(pu, rr), onBidSite: !!(pu && pu.approved), invited: !!invited[pe], invitedCount: invN[pe] || 0, crmId: s(c.id), portalUserId: s(pu && pu.id),
        contact: p.name, phone: s(p.phone), coId: s(c.id), person: p.name, role: s(p.role), entity: s(p.entity), contactOf: s(c.id), foreign: foreign || undefined, pp: base ? base.pp : papersSum(rr, null), alsoEmails: also.length ? also : undefined /* patch SUBMERGE2 */ });
    });
  });
  us.filter(u => u.role === 'sub' && u.approved && SP.okEmail(low(u.email)) && !seen[low(u.email)]).forEach(u => {
    const e = low(u.email); seen[e] = 1; const m = mOf[s(u.id)] || { kind: 'none', cands: [] };
    const c = (u.crmSubId && rawById[s(u.crmSubId)]) || (m.kind === 'strong' ? m.rec : null);
    if (c && low(c.subFlag) === 'dnu') return;
    const dupOf = c && out.some(x => x.crmId === s(c.id)) ? s(c.id) : '';   /* the CRM row above already stands for them (lists show one) */
    const noInvite = IV.blocked(Object.assign({}, c || {}, { email: e, name: s(u.name), company: s(u.company), dbaName: s(u.dbaName), trades: arr(u.trades) }));   /* patch BIDINVITE2 */
    out.push({ noInvite: noInvite || undefined, email: e, name: s(u.name), company: s(u.company), trade: arr(u.trades)[0] || '', trades: arr(u.trades), flag: fvB ? fvB('', { email: e }) : '', flagRes: fvBR && fvBR('', { email: e }) === 'preferred' ? 'preferred' : undefined, grade: '', score: null, lang: langOf(u, c), onBidSite: true, invited: !!invited[e], invitedCount: invN[e] || 0,
      notInCrm: !c, crmDeleted: !c && deleted(u.crmSubId), phone: s(u.phone), portalUserId: s(u.id), papers: arr(u.papersCrm).slice(0, 20), crmId: s(c && c.id), city: s(u.businessCity), state: s(u.businessState), address: s(u.businessAddress), zip: s(u.businessZip), licenses: s(u.licenseNumbers),
      contact: s(u.name), license: s(u.licenseNumbers), dba: s(u.dbaName), website: s(u.website), approvedAt: s(u.bidsApprovedAt), pp: papersSum(c, u.papersCrm),   /* BIDSUBS: what the CRM needs to add them */
      matchedBy: c ? (m.kind === 'strong' ? m.why : 'linked') : '', dupOf, sameSub: !c && m.kind === 'weak' ? m.cands.map(x => ({ id: s(x.rec.id), name: s(x.rec.name || x.rec.company), why: x.why })) : undefined });
  });
  /* patch INVONCE: "Who to invite" reach — each row's place (lat / lng from the record / account, else the CRM's free place cache; never a
     new lookup) and its state(s) (business address + service area) */
  try { const cache = await geoCache(); const uById = {}; us.forEach(u => { if (u && u.id) uById[s(u.id)] = u; });
    out.forEach(x => { const rr = rawById[s(x.crmId)] || {}, u = uById[s(x.portalUserId)] || {};
      const src = Object.assign({}, { address: s(rr.address), city: s(rr.city), state: s(rr.state), zip: s(rr.zip), lat: rr.lat, lng: rr.lng }, x.address || x.city ? { address: x.address, city: x.city, state: x.state, zip: x.zip } : {});
      let ll = INO().llOf(src, cache); if (!ll) ll = INO().llOf({ address: s(u.businessAddress), city: s(u.businessCity), state: s(u.businessState), zip: s(u.businessZip), lat: u.lat, lng: u.lng }, cache);
      const sts = INO().uniq([INO().placeParts(src).state, INO().stateOf(u.businessState)].concat(arr(u.serviceAreas).map(a => (/^(tn|ms|ar|al|ky|mo|ga|la|tx)\b/i.exec(s(a)) || [])[0] || '').map(INO().stateOf), (s(rr.serviceArea || u.serviceArea).match(/\b(TN|MS|AR|AL|KY|MO|GA|LA|TX)\b/g) || []))).filter(Boolean);
      if (ll) x.ll = ll.map(v => Math.round(v * 1000) / 1000); if (sts.length) x.states = sts; }); } catch (e) { console.warn('[bid-hub] reach', e.message); }
  /* patch INVONCE: what this sub was already invited for on this job (their own row only) → "Already invited (Framing) — Drywall will be added" */
  if (jobId) { const mineInv = inv.map(r => r.data || {}).filter(d => s(d.jobId) === s(jobId) && !d.archivedAt && !d.aliasOf);
    out.forEach(x => { const r = INO().findRow(x, mineInv); if (r) { x.invited = true; x.invTrades = INO().invTrades(r); x.invSent = INO().sent(r); x.invHeld = INO().held(r) || undefined; } }); }
  out.forEach(x => { const h = heldOf[x.email]; if (h) Object.assign(x, h); });   /* patch INVITEHOLD: ⏰ Sends 7:00 AM + Send now on the row */
  /* patch TRADELIC: Electrical / HVAC / new-construction Plumbing with no license on file (the CRM record's license file, the papers copied
     from the bid site, the bid site's own My Documents; an expired one = none) → "⚠ License needed" on the row, and Invite all skips them
     for those trades (a person may still invite them — with a warning). Read only: nothing is sent to the sub. */
  try {
    const TC = require('./_lib/trades.js'); let V = {}; try { V = await require('./_lib/tradereview.js').vocab(); } catch (e) { V = {}; }
    const docs = {}; (await SP.listRows([SP.eq('collection', 'subdocs')]).catch(() => [])).forEach(r => { if (r && r.id) docs[s(r.id)] = arr(r.data && r.data.items); });
    const uById = {}; us.forEach(u => { if (u && u.id) uById[s(u.id)] = u; });
    out.forEach(x => {
      const rr = rawById[s(x.crmId)] || {}, u = uById[s(x.portalUserId)] || null;
      const rec = { files: arr(rr.files), license: rr.license, licenseNumbers: rr.licenseNumbers, licenseExp: rr.licenseExp, licExpiration: rr.licExpiration, papersCrm: arr(u && u.papersCrm), items: u ? docs[s(u.id)] || [] : [] };
      const miss = TC.licMissing(TC.split(arr(x.trades).concat([x.trade])), rec, undefined, V);
      if (miss.length) { x.licNeeded = miss; x.licNeededText = TC.licLabel(miss, 'en', V); }
    });
  } catch (e) { console.warn('[bid-hub] license check', e.message); }
  /* patch SUBBLOCK: a ⛔ blocked sub (its e-mail or its company domain) is never in the picker, Invite all or trade matching (the CRM
     ones already read as ⛔ Do not use — SP.crmSubs; this catches a bid-site account or a person at a blocked domain) */
  let bl = null; try { bl = await SBK().matcher(); } catch (e) { bl = null; }
  const out2 = out.filter(x => !/@grayco-cs\.com$/i.test(s(x.email)) && !pendE[low(x.email)]);   /* patch INVONCE: never staff, never an unapproved e-mail (any row kind) */
  return bl ? out2.filter(x => !bl(x.email)) : out2;
}
/* patch SUGGESTINV (owner: "the CRM puts together the invite list and a person sends it with one click" — "dont auto email yet"): the
   📨 Suggested invites list for ONE bid job — read only (nothing is sent, saved or scheduled here). The rows are the invite picker's own
   (subsList: ⛔ Do not use / ⛔ blocked / unapproved / permit office / rental vendor already out), ranked by _lib/suggestinv.js. The send is
   the existing path on a person's click (op invite here; invite-send on the bid site) — INVITEHOLD, quiet hours, SUBBLOCK, the log. */
/* patch SUGGESTINV: ⭐ star / unstar a favorite sub (= the ⭐ Preferred flag) — _lib/subfav.js logs who and when. A ⛔ blocked / Do-not-use
   sub cannot be starred. b: { crmId, email, company, on } */
async function subStar(who, b){
  const email = low(b.email), crmId = s(b.crmId);
  if (!crmId && !SP.okEmail(email)) return { code: 400, error: 'Which sub? It needs a CRM record or an e-mail.' };
  if (b.on !== false) {
    try { if (SP.okEmail(email) && (await SBK().isBlocked(email))) return { code: 409, error: 'This sub is ⛔ blocked — it cannot be a favorite.' }; } catch (e) {}
    if (crmId) { try { const c = (await crmRanked()).find(x => s(x.id) === crmId); if (c && c.flag === 'dnu') return { code: 409, error: 'This sub is marked ⛔ Do not use — it cannot be a favorite.' }; } catch (e) {} }
  }
  let name = ''; try { const d = await crmLists(); const u = arr(d.users).find(x => x && low(x.email) === who.email); name = s(u && u.name); } catch (e) {}
  const r = await require('./_lib/subfav.js').star({ group: s(b.group), crmId: crmId, email: email, company: s(b.company), on: b.on !== false }, { email: who.email, name: name || s(who.name) });   /* patch BIDKINDS: + group */
  if (!r.ok) return { code: r.code || 400, error: r.error };
  try { SP.crmCacheReset && SP.crmCacheReset(); } catch (e) {}
  return { ok: true, fav: r.fav };
}
const SAY_INV = 'Only an admin, an Executive, the office, an estimator, a PM or an APM invites subs.';   /* patch SUGGESTINV */
async function suggestFor(jobId){
  const row = s(jobId) && await SP.getRow('jobs', s(jobId));
  if (!row || !row.data || GONE.test(s(row.data.status))) return { code: 404, error: 'No such bid job.' };
  const job = row.data, SG = require('./_lib/suggestinv.js');
  const [pool0, raw, us, bids, plans] = await Promise.all([subsList(s(jobId)), crmSubsRaw(), users(), SP.listRows([SP.eq('collection', 'bids')]).catch(() => []), SP.plansOf(s(jobId)).catch(() => [])]);
  const rawById = {}; raw.forEach(r => { if (r && r.id) rawById[s(r.id)] = r; });
  /* patch BIDKINDS: a residential job's ⭐ favorites are its 🏠 Residential preferred group (⛔ Do not use still wins) */
  const pool = require('./_lib/bidkinds.js').isResidential(job) ? pool0.map(x => Object.assign({}, x, { flag: x.flag === 'dnu' ? 'dnu' : (x.flagRes === 'preferred' ? 'preferred' : '') })) : pool0;
  const uById = {}; us.forEach(u => { if (u && u.id) uById[s(u.id)] = u; });
  let mail = []; try { mail = arr(await L.kvGet(T.KV_SUBBIDS)).filter(x => x && !MQS().isOwnRec(x)).map(x => { try { return MQS().fixRec(x); } catch (e) { return x; } }); } catch (e) { mail = []; }
  let V = {}; try { V = await require('./_lib/tradereview.js').vocab(); } catch (e) { V = {}; }
  let nPlans = 0; try { nPlans = SP.plansCount(job, plans); } catch (e) { nPlans = arr(plans).length; }
  let hold = null; try { const SN = require('./_lib/subnotify.js'), set = await SN.settings(), t = SN._D.now(); const held = (SN.quiet(t, set) || SN.wkend('bid_invite', t)) && s(process.env.SUB_BID_HOLD_OFF) !== '1'; hold = { held, sendsAt: held ? new Date(SN.nextFor('bid_invite', t, set)).toISOString() : '' };   /* INVITEMON: a weekend → Monday */ } catch (e) { hold = null; }
  let licRule = false; try { licRule = typeof require('./_lib/trades.js').licMissing === 'function'; } catch (e) { licRule = false; }   /* claude/tradelic: the picker rows carry licNeeded */
  const r = SG.build(job, pool, { recOf: x => rawById[s(x.crmId)] || null, userOf: x => uById[s(x.portalUserId)] || null, history: SG.history(bids, mail, awSel), licRule, plans: nPlans, hold, vocab: V });
  return Object.assign({ ok: true, jobId: s(jobId), title: s(job.title) }, r);
}
/* patch INVITEHOLD: an invite whose e-mail waits for 7:00 AM (stamped by _lib/bidinvite.js; cleared when it goes / is dropped; never shown hours late) */
function invHeld(d){ const t = Date.parse(s(d && d.sendsAt)); return isFinite(t) && t > Date.now() - 3 * 3600e3; }
/* patch INVITEHOLD: ⏰ "Send now" on a held invite (who may invite may send it now) — { jobId, email } | { inviteId } */
async function inviteNow(who, b){
  let id = s(b.inviteId);
  if (!id) { const r = (await SP.listRows([SP.eq('collection', 'invites'), SP.eq('job_id', s(b.jobId))]).catch(() => [])).find(x => low(x.email || (x.data && x.data.email)) === low(b.email) && !(x.data && x.data.archivedAt)); id = s(r && r.data && r.data.id); }
  if (!id) return { code: 404, error: 'No such invite.' };
  /* patch BIDPATH SUB3: a GROUPED invite (the sub's 3 e-mails a day) — Send now is for admins, and it still counts toward the 3 */
  try { const ir = await SP.getRow('invites', id); if (ir && ir.data && s(ir.data.sendsWhy) === 'grouped' && !who.admin) return { code: 403, error: 'Grouped by the 3-a-day limit — only an admin can send it now.' }; } catch (e) {}
  const r = await require('./_lib/subnotify.js').sendNow({ inviteId: id });
  if (r.full) return { code: 409, error: r.error, full: true };
  if (!r.ok && !r.none) return { code: 409, error: r.error || 'It did not go out.' };
  const job = await jobRow(s(b.jobId)).catch(() => null);
  if (job && r.ok) { logTo(job, who, '⏰ Invite sent now (was waiting for 7:00 AM): ' + low(b.email || id)); await saveJob(job, who).catch(() => {}); }
  return Object.assign({ ok: true, inviteId: id }, r, { already: !!r.none });
}

/* patch BIDINVITE2 (owner 12/4: an HVAC / plumbing job's "invite all" reached every sub, a permit office and dumpster vendors): no trades
   picked → NOBODY (was: everybody); a sub fits when one of its trades IS one of the job's — whole words, the CRM's canonical trades (_lib/invitable.js) */
function tradeHit(sub, trades){
  if (!trades.length) return false;
  return (IV.strictHit || IV.tradeHit)(arr(sub.trades).concat([sub.trade]), trades);   /* patch INVONCE: strict — the sub's listed trade IS the trade (never a loose word) */
}
/* patch TRADELIC: the sub's trades without the licensed ones it has no license for (Invite all matches on these) */
function licFree(sub){
  const need = arr(sub && sub.licNeeded); if (!need.length) return sub;
  const TC = require('./_lib/trades.js');
  const keep = TC.split(arr(sub.trades).concat([sub.trade])).filter(t => !TC.canonOne(t).ids.some(id => need.indexOf(id) > -1));
  return Object.assign({}, sub, { trades: keep, trade: '' });
}
function licWarnText(list){ return list.length ? '⚠ License needed — no license on file for ' + list.map(x => (x.company || x.email) + ' (' + x.trades + ')').join('; ') + '. Invited anyway; GrayCo should get their license before awarding.' : ''; }
function inviteMail(job, link, es, contactLine, subTrades){   /* patch INVONCE: + subTrades = THIS sub's trades on the job */   /* patch BIDCONTACT: + the estimator (never the PM) while bidding */
  const title = s(job.title) || 'GrayCo job', due = s(job.bidDueDate) ? (s(job.bidDueDate) + (s(job.bidDueTime) ? ' ' + s(job.bidDueTime) : '')) : '';
  const tag = [s(job.poNumber), s(job.address)].filter(Boolean).join(' · ');
  const subject = (es ? 'Invitación a licitar — ' : 'Invitation to bid — ') + title + (tag ? ' — ' + tag : '') + (due ? (es ? ' · vence ' : ' · due ') + due : '');
  const lines = es ? [
    'GrayCo Construction Services le invita a licitar <b>' + SP.esc(title) + '</b>' + (s(job.address) ? ' (' + SP.esc(job.address) + ')' : '') + '.',
    due ? 'Fecha límite de la oferta: <b>' + SP.esc(due) + '</b>.' : '', arr(subTrades).length ? '<b>' + SP.esc(INO().tradeLine(subTrades, true)) + '</b>' : s(job.tradesSought) ? 'Oficios: ' + SP.esc(job.tradesSought) : '',
    'Los planos, el alcance y el formulario de oferta están en el sitio de licitaciones de GrayCo. Si todavía no tiene cuenta, el enlace la crea ya ligada a este trabajo.', contactLine || ''
  ] : [
    'GrayCo Construction Services invites you to bid <b>' + SP.esc(title) + '</b>' + (s(job.address) ? ' (' + SP.esc(job.address) + ')' : '') + '.',
    due ? 'Bids are due <b>' + SP.esc(due) + '</b>.' : '', arr(subTrades).length ? '<b>' + SP.esc(INO().tradeLine(subTrades, false)) + '</b>' : s(job.tradesSought) ? 'Trades: ' + SP.esc(job.tradesSought) : '',
    'Plans, scope and the bid form are on the GrayCo bid site. No account yet? The link makes one already linked to this job.', contactLine || ''
  ];
  return { subject: subject.slice(0, 240), html: SP.mailHtml(es ? 'Invitación a licitar' : 'Invitation to bid', lines.filter(Boolean), { href: link, label: es ? 'Ver el trabajo y licitar' : 'See the job and bid' }, SP.appTip ? SP.appTip(es) : '') };   /* patch A2HS */
}

async function invite(who, b){
  const jobId = s(b.jobId); const row = jobId && await SP.getRow('jobs', jobId);
  if (!row || GONE.test(s(row.data.status))) return { code: 404, error: 'No such bid job.' };
  const job = Object.assign({}, row.data);
  const trades = arr(b.trades).map(low).map(x => x.trim()).filter(Boolean).slice(0, 20);
  if (b.all && !trades.length) return { code: 400, error: 'Pick the trades first — "Invite all" invites only the subs in the trades you pick.', needTrades: true };   /* patch BIDINVITE2 */
  const pool = await subsList(jobId);
  const bl = await SBK().matcher(); let preBlocked = [];   /* patch SUBBLOCK */
  let targets;
  let licSkipped = [], licWarn = [];   /* patch TRADELIC */
  if (b.all) {
    targets = pool.filter(x => !x.dupOf && !x.noInvite && tradeHit(licFree(x), trades));   /* patch BIDINVITE2: never a permit office / rental vendor */   /* patch SUBSYNC: a bid-site account linked to a CRM sub is that sub (one e-mail) */   /* patch TRADELIC: not for a licensed trade without the license */
    if (b.reach) { const jr = await jobReach(jobId).catch(() => null); targets = targets.filter(x => INO().reachOf(x, jr && jr.ll, b.reach) === 'in'); }   /* patch INVONCE: "Who to invite" — within X miles / these states / everyone; "Location unknown" never by Invite all */
    licSkipped = pool.filter(x => !x.dupOf && !x.noInvite && arr(x.licNeeded).length && !x.invited && tradeHit(x, trades) && !tradeHit(licFree(x), trades)).map(x => ({ email: x.email, company: x.company, trades: s(x.licNeededText) }));
  }
  else {
    const want = Array.from(new Set(arr(b.emails).map(low).filter(SP.okEmail)));
    preBlocked = want.filter(e => bl(e)).map(e => ({ email: e, hit: bl(e) }));   /* patch SUBBLOCK: said by name, before ⛔ Do not use drops them */
    const dnu = {}; (await crmRanked()).forEach(c => { if (c.flag === 'dnu' && c.email) dnu[c.email] = 1; });
    targets = want.filter(e => !dnu[e]).map(e => pool.find(x => x.email === e) || { email: e, name: '', company: '', lang: 'en', invited: false });
  }
  /* patch SUBBLOCK: a ⛔ blocked sub is never invited — every one picked blocked → refused with the message; some → the rest go, it says who not */
  const blocked = preBlocked.concat(targets.filter(x => bl(x.email) && !preBlocked.some(y => y.email === x.email)).map(x => ({ email: x.email, hit: bl(x.email) })));
  if (blocked.length) {
    targets = targets.filter(x => !bl(x.email));
  }
  if (blocked.length && !targets.length) return { code: 409, error: SBK().sayStaff(blocked), subBlocked: blocked.map(x => x.email) };
  targets = targets.slice(0, 300);
  /* patch INVONCE: approved only — a sub picked from the list / Invite all must be approved in the portal (the server checks again); one staff
     typed BY HAND (b.manual) is allowed: an approver (admin / estimator / this job's PM — canAward) sending it approves them; someone else's
     hand-add goes out and they stay in Pending Approvals */
  const manual = {}; arr(b.manual).map(low).filter(SP.okEmail).forEach(e => { manual[e] = 1; });
  const accts = {}; (await users()).forEach(u => { if (/^(sub|supplier)$/.test(s(u.role)) && SP.okEmail(low(u.email))) accts[low(u.email)] = u; });
  const crmPend = {}; (await crmRanked()).forEach(c => { if (c.pending && c.email) crmPend[c.email] = s(c.pending) === 'denied' ? 'denied' : 'pending'; });
  { const g = await openGate(who, job); if (g) return g; }   /* patch BPREADY: an invite would put a job that is not on the portal yet ON it */
  const canApprove = await canAward(who, job);
  const refused = [], approveNow = [], manualNotes = [];
  targets = targets.filter(x => {
    const e = low(x.email), st = INO().statusOf(accts[e] || null, null) || (accts[e] && accts[e].approved === true ? '' : crmPend[e] || '');
    if (!st) return true;
    if (!manual[e] || b.all) { refused.push({ email: e, status: st }); return false; }
    x.manualStatus = st; manualNotes.push({ email: e, note: INO().manualSay(st, canApprove) }); if (canApprove) approveNow.push(x);
    return true;
  });
  if (!b.all) targets.forEach(x => { if (manual[low(x.email)]) x.manual = true; });
  if (b.tradesBy && typeof b.tradesBy === 'object') targets.forEach(x => { const l = arr(b.tradesBy[low(x.email)]).map(t => s(t).slice(0, 60)).filter(Boolean).slice(0, 20); if (l.length) x.only = l; });   /* patch SUBSORT: each sub's own trades on this job */
  if (!targets.length) return { ok: true, invited: 0, mailed: 0, skipped: refused.length ? 'not approved in the portal yet — approve them first, or add their e-mail by hand' : 'everyone picked is already invited (or there was no one in those trades)', refused: refused.length ? refused : undefined, licSkipped: licSkipped.length ? licSkipped : undefined };
  if (!b.all) {   /* patch TRADELIC: a person picked them — allowed, with a warning when the job's trades hit the licensed trade they have no license for */
    const jt = trades.length ? trades : arr(job.tradesSought).map(x => s(x && typeof x === 'object' ? x.trade : x)).concat(typeof job.tradesSought === 'string' ? tradeSplitTop(job.tradesSought, ',') : []).filter(Boolean);
    const TC = require('./_lib/trades.js');
    licWarn = targets.filter(x => arr(x.licNeeded).length && (!jt.length || IV.tradeHit(x.licNeeded.map(id => TC.label(id, 'en')), jt))).map(x => ({ email: x.email, company: x.company, trades: s(x.licNeededText) }));
  }
  const have = await SP.listRows([SP.eq('collection', 'invites'), SP.eq('job_id', jobId)]).catch(() => []);
  const haveD = have.map(r => r.data || {}).filter(d => d && d.id);
  const byEmail = {}; haveD.forEach(d => { if (!d.archivedAt) byEmail[low(d.email)] = d; });
  /* patch INVONCE: one invite per sub — the picked trades ("Framing" today, "Drywall" tomorrow) go onto the ONE row; a sub already sent → added,
     no new message; a waiting one → the same message re-written; several trades at once → one message listing them */
  const tradeNames = arr(b.tradeNames).length ? arr(b.tradeNames).map(x => s(x).slice(0, 60)).filter(Boolean).slice(0, 20) : trades;
  const plan = INO().plan(targets, haveD, tradeNames, { byHand: b.all ? {} : targets.reduce((m, x) => { m[low(x.email)] = 1; return m; }, {}), resend: !!b.resend });
  if (b.dry) return { ok: true, dry: true, count: plan.filter(p => p.action === 'new' || p.action === 'resend').length, notes: plan.map(p => ({ email: p.email, action: p.action, note: INO().note(p) })).filter(x => x.note).concat(manualNotes.map(x => Object.assign({ action: 'manual' }, x))), refused: refused.length ? refused : undefined };   /* patch INVONCE: "before sending" — nothing written */
  if (job.draft === true || low(job.status) === 'draft' || BPX.autoOpened(job)) {   /* an invite opens a draft as PRIVATE: only invited subs see it (patch BIDAUTO: + a job the old automatic way opened — a person puts it on now) */
    Object.assign(job, { draft: false, visibility: 'private', status: /^(closed|won|lost|awarded)$/i.test(s(job.status)) ? job.status : 'open', openedPrivateAt: job.openedPrivateAt || nowIso(), openedBy: who.email, autoPrivate: false, personOpenedAt: job.personOpenedAt || nowIso(), personOpenedBy: who.email, updatedAt: nowIso() });
    await SP.upsertRows([SP.rowFor('jobs', job)], who.email);
  }
  const at = nowIso(), rows = [], sent = [], added = [], merged = [], same = [];
  const newId = () => 'i_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  for (const p of plan) {
    const t = p.t;
    if (p.action === 'dup') {   /* the same sub's other person: the job's access, no second message */
      if (!byEmail[p.email]) { const inv = { id: newId(), jobId, email: p.email, token: crypto.randomBytes(16).toString('hex'), createdAt: at, createdBy: who.email, createdByName: who.name || who.email, via: 'crm', aliasOf: p.dupOf }; byEmail[p.email] = inv; rows.push(SP.rowFor('invites', inv)); }
      continue;
    }
    const inv = p.inv ? Object.assign({}, p.inv) : { id: newId(), jobId, email: t.email, token: crypto.randomBytes(16).toString('hex'), createdAt: at, createdBy: who.email, createdByName: who.name || who.email, via: 'crm' };
    inv.subKey = p.key; if (s(t.crmId)) inv.crmId = s(t.crmId); if (s(t.company)) inv.company = s(t.company).slice(0, 120);
    if (p.all.length) inv.trades = p.all;
    if (p.add.length) inv.tradeLog = arr(inv.tradeLog).concat([{ at, by: who.email, add: p.add }]).slice(-30);
    if (t.manual) { inv.manual = true; inv.manualBy = who.email; }
    if (t.manual && t.manualStatus) { if (canApprove) Object.assign(inv, { approveOnSignup: true, manualApproved: true, approvedBy: who.email, approvedByName: who.name || who.email }); else inv.approveOnSignup = false; }
    else if (t.manual && !accts[low(t.email)]) { if (canApprove) Object.assign(inv, { approveOnSignup: true, approvedBy: who.email, approvedByName: who.name || who.email }); else if (!p.inv) inv.approveOnSignup = false; }   /* not in the portal: the invite is their portal invite */
    byEmail[low(inv.email)] = inv;
    if (p.action === 'same') { same.push({ email: p.email, trades: p.had }); if (JSON.stringify(inv) !== JSON.stringify(p.inv)) rows.push(SP.rowFor('invites', inv)); continue; }
    rows.push(SP.rowFor('invites', inv));
    if (p.action === 'add') { added.push({ email: p.email, add: p.add, trades: p.all }); continue; }
    if (p.action === 'merge') merged.push({ email: p.email, add: p.add, trades: p.all });
    sent.push({ t, inv, trades: p.all, merge: p.action === 'merge' });
  }
  /* patch SUBMERGE2: a merged sub's other e-mail(s) for the same person get the job's access too (they sign in to the bid site with either);
     the invite e-mail goes to the picked e-mail only (one recipient per send) */
  let alsoN = 0;
  for (const x of sent) for (const ae of arr(x.t.alsoEmails).map(low).filter(SP.okEmail)) {
    if (byEmail[ae] || ae === x.t.email) continue;
    const inv = { id: newId(), jobId, email: ae, token: crypto.randomBytes(16).toString('hex'), createdAt: at, createdBy: who.email, createdByName: who.name || who.email, via: 'crm', aliasOf: x.t.email };
    byEmail[ae] = inv; rows.push(SP.rowFor('invites', inv)); alsoN++;
  }
  if (rows.length) await SP.upsertRows(rows, who.email);
  /* patch INVONCE: an approver's hand-add of a pending / denied / archived portal sub approves them — logged who and how */
  for (const x of approveNow) {
    const a = accts[low(x.email)]; if (!a || !a.id) continue;
    const st = INO().approvalStamp(who.email, who.name, jobId), nx = Object.assign({}, a, st, { approvedHistory: arr(a.approvedHistory).concat([{ at: st.approvedAt, by: who.email, via: st.approvedVia, was: x.manualStatus, jobId }]).slice(-20) });
    delete nx.archivedAt; delete nx.removedAt; if (nx.active === false) nx.active = true;
    try { await SP.upsertRows([SP.rowFor('users', nx)], who.email); logTo(job, who, '✅ ' + low(x.email) + ' ' + st.approvedNote + ' (was ' + x.manualStatus + ')'); } catch (e) { console.warn('[bid-hub] approve', e.message); }
  }
  if (approveNow.length) await saveJob(job, who).catch(() => {});
  let mailed = 0, es = 0, queued = 0, sendsAt = '';
  const BM = require('./_lib/bidmail.js'), sw = await BM.cfg();   /* patch BIDSITE3: Admin → 📧 Bid site e-mails → Invite e-mail */
  for (const x of sent) {   /* one e-mail per sub: nobody sees who else was invited */
    if (!sw.invite) break;
    const isEs = x.t.lang === 'es'; if (isEs) es++;
    const link = SP.PORTAL_ORIGIN + '/?invite=' + x.inv.token + '&job=' + encodeURIComponent(jobId);
    let cl = ''; try { cl = SP.bidContactLine(await SP.bidContactFor(job), isEs); } catch (e) { cl = ''; }   /* patch BIDCONTACT */
    const m = inviteMail(job, link, isEs, cl, x.trades);   /* patch INVONCE: + their trades (theirs only) */
    m.subject = ((isEs ? 'GrayCo le invitó a ofertar: ' : 'GrayCo invited you to bid: ') + (s(job.title) || 'GrayCo project')).slice(0, 240);   /* patch BIDINVITE: the owner's subject */
    /* patch BIDINVITE: a sub e-mail, not a customer send — tagged 'trade', so ⏸ data-entry mode lets it go (and it is logged with every send) */
    try { if (await require('./_lib/bidinvite.js').sendMail(x.t.email, m, { jobId: jobId, lang: isEs ? 'es' : 'en', inv: x.inv, link, merge: x.merge })) { mailed++; x.inv.mailedAt = nowIso(); } else if (x.inv.sendsAt) { queued++; sendsAt = x.inv.sendsAt; } } catch (e) {}   /* patch INVITEHOLD: 6 PM – 7 AM → 7:00 AM */   /* patch SUBQUIET: a sub we picked → urgent */
  }
  try { const st = sent.filter(x => x.inv.mailedAt || x.inv.sendsAt).map(x => SP.rowFor('invites', x.inv)); if (st.length) await SP.upsertRows(st, who.email); } catch (e) {}
  const newN = sent.filter(x => !x.merge).length;
  const say = [added.length ? added.map(x => x.email + ': ' + x.add.join(', ') + ' added — no new message').join('; ') : '', merged.length ? merged.map(x => x.email + ': ' + x.add.join(', ') + ' added to the invite still waiting to send').join('; ') : '', refused.length ? refused.length + ' not invited — not approved in the portal yet' : ''].filter(Boolean).join(' · ');
  return { ok: true, invited: newN, added: added.length ? added : undefined, merged: merged.length ? merged : undefined, same: same.length ? same : undefined, refused: refused.length ? refused : undefined, manualNotes: manualNotes.length ? manualNotes : undefined, approved: approveNow.length ? approveNow.map(x => low(x.email)) : undefined, onceMsg: say || undefined,
    alsoAccess: alsoN || undefined, mailed, queued, sendsAt, spanish: es, to: sent.length, visibility: job.draft ? 'draft' : (job.visibility || 'public'), mailOff: !sw.invite, subBlocked: blocked.length ? blocked.map(x => x.email) : undefined, subBlockedMsg: SBK().sayStaff(blocked) || undefined,
    licSkipped: licSkipped.length ? licSkipped : undefined, licSkippedMsg: licSkipped.length ? '⚠ Not invited — no license on file: ' + licSkipped.map(x => (x.company || x.email) + ' (' + x.trades + ')').join('; ') + '. Invite them by hand if you must.' : undefined,
    licWarn: licWarn.length ? licWarn : undefined, licWarnMsg: licWarnText(licWarn) || undefined };   /* patch TRADELIC */
}

async function visibility(who, b){
  const mode = s(b.mode);
  if (!/^(private|public)$/.test(mode)) return { code: 400, error: 'Private or public?' };
  if (mode === 'public' && !who.canPublic) return { code: 403, error: 'Only an admin or an estimator can make a bid job public to all subs.' };
  if (!who.canInvite) return { code: 403, error: 'Only an admin, an estimator or the office can change a bid job.' };
  const row = await SP.getRow('jobs', s(b.jobId)); if (!row) return { code: 404, error: 'No such bid job.' };
  const job = Object.assign({}, row.data);
  { const g = await openGate(who, row.data); if (g) return g; }   /* patch BPREADY */
  if (mode === 'public') {
    if (!s(job.bidDueDate)) return { code: 400, error: 'Add a bid due date first — a public bid job needs one.' };
    Object.assign(job, { status: /^(closed|won|lost|awarded)$/i.test(s(job.status)) ? job.status : 'open', visibility: 'public', draft: false, publishedAt: job.publishedAt || nowIso(), publishedBy: who.email, madePublicAt: nowIso() });
  } else Object.assign(job, { autoPrivate: false, personOpenedAt: job.personOpenedAt || nowIso(), personOpenedBy: who.email }, { status: /^(closed|won|lost|awarded)$/i.test(s(job.status)) ? job.status : 'open', visibility: 'private', draft: false, openedPrivateAt: job.openedPrivateAt || nowIso(), openedBy: who.email });
  /* patch PLANSPUB: 🌐 only with working plans, for everybody (public already: stays as it is) */
  let noP = null;
  if (mode === 'public') { const g = await PUB().gate(row.data, job, who, { lead: await leadOf(job) }); if (g) return g; PUB().unmark(job); }
  else if (PUB().live(job)) { const r = await PUB().check(job); if (r.state === 'none') { noP = { why: r.why }; PUB().mark(job, who, nowIso()); } }
  delete job.autoPublic;   /* patch BPREADY: a person decided */
  job.updatedAt = nowIso();
  await SP.upsertRows([SP.rowFor('jobs', job)], who.email);
  return { ok: true, jobId: job.id, visibility: job.visibility, noPlans: noP || undefined };
}

/* patch BIDEST: remember which CRM project a bid job's awarded bids go into (the estimate's project) */
async function link(who, b){
  if (!who.canInvite) return { code: 403, error: 'Only an admin, an estimator or the office links a bid job to a project.' };
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const pid = s(b.projectId).slice(0, 120), name = s(b.projectName).slice(0, 200);
  if (s(job.crmProjectId) === pid && s(job.crmProjectName) === name) return { ok: true, jobId: job.id, projectId: pid, same: true };
  job.crmProjectId = pid; job.crmProjectName = name; job.crmProjectBy = who.email; job.crmProjectAt = nowIso();
  logTo(job, who, pid ? '📁 Linked to the CRM project ' + (name || pid) + ' (awarded bids go into its estimate)' : '📁 CRM project link taken off');
  await saveJob(job, who);
  if (pid) { try { await OPL().fromSource(job.id, { pid }, [], who.email); } catch (e) {} }   /* patch ONEPLAN: linked later → the project's plans belong on it too */
  return { ok: true, jobId: job.id, projectId: pid };
}

/* ── patch BIDSCOPE (owner: "award bid by email and portal entry") ──────────────────────────────────────────────────
   🏆 Award (the CRM's confirm sheet) → the awarded sub gets ONE e-mail (EN / ES): the job, the trade, their amount, the PM
   (name / phone / e-mail), next steps (sub agreement / scope to sign in their GrayCo Portal) and — when there are scope
   gaps — "Please confirm these before we finalize: …". awardMailedAt is kept on the bid: a repeat award sends nothing
   unless "Send again" (mailAgain). It goes in data-entry mode like a bid invite (owner 12/14 — a sub e-mail, tagged 'trade'; patch
   BIDSITE3); PORTAL_MAIL_OFF still stops it. An e-mailed bid from a
   sub who has a bid-site profile (same e-mail) gets a copy in the bids collection (fromEmailBid), so their portal shows
   🏆 Awarded. Owner 12/14 (decision 5): NO "not selected" note to the other bidders — ever (notifyOthers is ignored); their bid only
   shows "Not selected" on the bid list / their own portal. */
const SUB_PORTAL = (function(){ const v = s(process.env.PORTAL_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://portal.grayco-cs.com'; })();
function money2(n){ n = Number(n); return isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''; }
function pmOf(b, who){
  const p = b && b.pm && typeof b.pm === 'object' ? b.pm : {};
  const name = s(p.name).slice(0, 120) || s(who && who.name) || 'GrayCo office', email = low(p.email).slice(0, 160), phone = s(p.phone).replace(/[^\d+().\- ]/g, '').slice(0, 40);
  return { name, email: SP.okEmail(email) ? email : (SP.okEmail(low(who && who.email)) ? low(who.email) : ''), phone };
}
function cleanList(v){ return arr(v).map(x => s(x).replace(/\s+/g, ' ').slice(0, 200)).filter(Boolean).slice(0, 25); }
function awardMail(o, es){
  const title = s(o.job.title) || 'GrayCo job', trade = s(o.trade), amt = o.amount != null && o.amount !== '' ? money2(o.amount) : '';
  const subject = (es ? 'Adjudicada — ' : 'Awarded — ') + title + (trade ? ' — ' + trade : '');
  const pm = o.pm || {}, pmBits = [SP.esc(pm.name), pm.phone ? SP.esc(pm.phone) : '', pm.email ? '<a href="mailto:' + SP.esc(pm.email) + '">' + SP.esc(pm.email) + '</a>' : ''].filter(Boolean).join(' · ');
  const ex = cleanList(o.exclusions), exHtml = ex.map(x => '• ' + SP.esc(x)).join('<br>');
  const lines = es ? [
    '¡Felicidades! GrayCo Construction Services le adjudicó ' + (trade ? '<b>' + SP.esc(trade) + '</b> en ' : '') + '<b>' + SP.esc(title) + '</b>' + (s(o.job.address) ? ' (' + SP.esc(o.job.address) + ')' : '') + '.',
    amt ? 'Su oferta: <b>' + amt + '</b>' : '',
    s(o.po || o.job.poNumber) ? 'PO del trabajo: <b>' + SP.esc(s(o.po || o.job.poNumber)) + '</b> (póngalo en cada factura y recibo)' : '',   /* patch BIDPO */
    pmBits ? (pm.role === 'office' ? 'Su contacto en GrayCo: <b>' : 'Su gerente de proyecto en GrayCo: <b>') + pmBits + '</b>' : '',
    o.plan ? SP.esc(require('./_lib/subplans.js').line(o.plan, true)) : '',   /* patch SUBPLANS */
    'Próximos pasos: GrayCo le enviará su contrato de subcontratista / el alcance para firmar en su Portal GrayCo.',
    ex.length ? '<b>Por favor confirme esto antes de finalizar:</b><br>' + exHtml : ''
  ] : [
    'Congratulations! GrayCo Construction Services has awarded you ' + (trade ? '<b>' + SP.esc(trade) + '</b> on ' : '') + '<b>' + SP.esc(title) + '</b>' + (s(o.job.address) ? ' (' + SP.esc(o.job.address) + ')' : '') + '.',
    amt ? 'Your bid: <b>' + amt + '</b>' : '',
    s(o.po || o.job.poNumber) ? 'Job PO: <b>' + SP.esc(s(o.po || o.job.poNumber)) + '</b> (put it on every invoice and receipt)' : '',   /* patch BIDPO */
    pmBits ? (pm.role === 'office' ? 'Your GrayCo contact: <b>' : 'Your GrayCo project manager: <b>') + pmBits + '</b>' : '',
    o.plan ? SP.esc(require('./_lib/subplans.js').line(o.plan, false)) : '',   /* patch SUBPLANS */
    'Next steps: GrayCo will send your sub agreement / scope to sign in your GrayCo Portal.',
    ex.length ? '<b>Please confirm these before we finalize:</b><br>' + exHtml : ''
  ];
  return { subject: subject.slice(0, 240), html: SP.mailHtml(es ? '¡Su oferta fue adjudicada!' : 'Your bid was awarded', lines.filter(Boolean), { href: SUB_PORTAL + '/', label: es ? 'Abrir mi Portal GrayCo' : 'Open my GrayCo Portal' }) };
}
function notSelectedMail(o, es){
  const title = s(o.job.title) || 'GrayCo job', trade = s(o.trade);
  const subject = (es ? 'Actualización de su oferta — ' : 'Bid update — ') + title;
  const lines = es ? ['Gracias por licitar ' + (trade ? '<b>' + SP.esc(trade) + '</b> en ' : '') + '<b>' + SP.esc(title) + '</b>.', 'GrayCo seleccionó otra oferta para este oficio. Apreciamos su tiempo y esperamos trabajar con usted en el próximo proyecto.']
    : ['Thank you for bidding ' + (trade ? '<b>' + SP.esc(trade) + '</b> on ' : '') + '<b>' + SP.esc(title) + '</b>.', 'GrayCo has selected another bid for this trade. We appreciate your time and look forward to working with you on the next one.'];
  return { subject: subject.slice(0, 240), html: SP.mailHtml(es ? 'Gracias por su oferta' : 'Thank you for your bid', lines) };
}
async function mailGate(trade){
  if (process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true') return 'e-mail is off (PORTAL_MAIL_OFF)';
  if (trade) return '';   /* patch BIDSITE3 (owner 11/20): the award e-mail to the sub is not a customer send — data-entry mode does not hold it */
  try { if (await require('./_lib/pause').isPaused()) return 'data-entry mode is on — nothing goes out'; } catch (e) { return 'data-entry mode could not be checked — nothing goes out'; }
  return '';
}
/* patch NIGHTPORTAL: the same send, answering 'sent' | 'queued' (quiet hours: it goes in the morning) | 'portal' | 'failed' — the award says which */
async function sendOneState(to, m, kind, o){ const r = await sendOneRes(to, m, kind, o); return r.mail; }
/* patch BIDPATH (BIDSCOPE A2/A6): the whole answer — a queued e-mail says WHY it waits: quiet hours (6 PM – 7 AM Central) or the sub's one
   e-mail a day (📬 Urgent for subs) — a 3 PM award was labelled "quiet hours" */
async function sendOneRes(to, m, kind, o){ o = o || {}; try { const r = await require('./_lib/subnotify.js').send(Object.assign({ send: (t2, sj, h) => require('./_lib/bidmail.js').trade(() => SP.sendMail(t2, sj, h)) }, o, { kind: kind || 'bid_update', to: to, subject: m.subject, html: m.html })); return { mail: s(r && r.mail) || 'failed', held: s(r && r.held), sendsAt: s(r && r.sendsAt) }; } catch (e) { return { mail: 'failed', held: '', sendsAt: '' }; } }
function queuedWhy(r, what){
  let when = '7 AM'; try { if (r.sendsAt) { const d = new Date(r.sendsAt), f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' }); when = f.format(d); } } catch (e) {}
  return r.held === 'quiet' ? 'quiet hours (6 PM – 7 AM) — the ' + what + ' goes out ' + when + ' (it is queued, nothing to resend)'
    : r.held === 'grouped' ? '📦 grouped — this sub already had 2 GrayCo e-mails today (subs get at most 3 a day), the ' + what + ' goes in the grouped e-mail ' + when + ' (it is queued, nothing to resend)'   /* patch BIDPATH SUB3 */
    : r.held === 'cap' ? 'bundled — this sub already had an e-mail from GrayCo today (📬 Urgent for subs), the ' + what + ' goes out ' + when + ' (it is queued, nothing to resend)'
    : 'queued — the ' + what + ' goes out ' + when + ' (it is queued, nothing to resend)';
}
async function sendOne(to, m, kind, o){ o = o || {}; try { return !!(await require('./_lib/subnotify.js').mail(kind || 'bid_update', to, m.subject, m.html, Object.assign({ send: (t2, sj, h) => require('./_lib/bidmail.js').trade(() => SP.sendMail(t2, sj, h)) }, o))); } catch (e) { return false; } }   /* patch BIDSITE3: tagged 'trade' · patch SUBQUIET: through the sub-notice gate (portal always, e-mail only when urgent) */

/* ── patch AWARDSUB (owner 12/3: "add awarded subs to the job automatically"; "we can accept bids, but that doesn't mean award —
   when we win the job, it will automatically award the selected bid") ───────────────────────────────────────────────────────
   Selected = the bid site's Accept (accepted, or part of it accepted). Awarded = GrayCo's award: the CRM's 🏆 Award, or the CRM job
   won (op award auto:true) — crmAwardedAt; an award made before this patch carries awardPm. The CRM (a signed-in staff browser)
   puts the sub on the job (project.subs, its own save) and stamps the bid appliedToJob here (op applied) — this file never writes
   CRM projects. */
function awSel(d){ if (!d) return false; if (d.accepted === true) return true; try { return require('./_lib/bidparts.js').summary(d, 'bids').state === 'partial'; } catch (e) { return false; } }
function awCrm(d){ return awSel(d) && (!!s(d.crmAwardedAt) || (d.crmAwardedAt === undefined && d.awardPm !== undefined)); }
function awAmt(d){ try { const sm = require('./_lib/bidparts.js').summary(d, 'bids'); if (sm.state === 'partial') return sm.amount; } catch (e) {} return d.amount == null || d.amount === '' ? null : Number(d.amount); }
function awApplied(v){ return v && typeof v === 'object' ? { pid: s(v.pid), rowId: s(v.rowId), key: s(v.key), at: s(v.at), by: s(v.by), auto: v.auto === true, revertedAt: s(v.revertedAt), cancelledAt: s(v.cancelledAt) } : null; }
function awardsByJob(bidRows, mail, us){
  const byId = {}, byEmail = {}; arr(us).forEach(u => { if (u && u.id) byId[u.id] = u; if (u && u.email) byEmail[low(u.email)] = u; });
  const out = {}, add = (jid, x) => { if (jid) (out[jid] = out[jid] || []).push(x); };
  arr(bidRows).forEach(r => { const b = r && r.data || {}; if (!b.id || b.fromEmailBid || b.withdrawn === true /* patch MANUALBID */) return;
    const sel = awSel(b), aw = awCrm(b), ap = awApplied(b.appliedToJob); if (!sel && !aw && !ap) return;
    const u = byId[s(b.userId)] || byEmail[low(b.userEmail)] || {}, viaPortal = s(b.via) === 'portal' || !!(u.crmSubId || u.bidsRequested), email = low(b.userEmail || u.email);
    add(s(r.job_id || b.jobId), { source: b.manual ? 'manual' : viaPortal ? 'subportal' : 'portal', id: s(b.id), company: s(b.userCompany || u.company), name: s(b.userName || u.name), email, phone: s(b.userPhone || u.phone),
      trade: s(b.trade) || s(arr(u.trades)[0]), amount: awAmt(b), crmSubId: s(u.crmSubId || b.crmSubId) /* patch MANUALBID */, userId: s(b.userId || u.id), sbp: email ? 'SBP' + email.replace(/[^a-z0-9]+/g, '').slice(0, 24) : '',
      selected: sel && !aw, awarded: aw, auto: b.autoAward === true, selectedAt: s(b.acceptedAt), awardedAt: s(b.crmAwardedAt), applied: ap }); });
  arr(mail).forEach(x => { if (!x || !x.jobId) return; if (!x.awarded && x.selected !== true && !awApplied(x.appliedToJob) && !(x.appliedParts && Object.keys(x.appliedParts).length)) return;
    emailRows(x, { id: s(x.jobId) }).forEach(r => { const ap = awApplied(r.applied), sel = r.selected; if (!r.awarded && !sel && !ap) return; const sub = r.sub, email = low(sub.email);   /* patch MAILQUOTE: per trade row, its own amount */
      add(s(x.jobId), { source: 'email', id: r.id, company: s(sub.company), name: s(sub.name), email, phone: s(sub.phone), trade: r.trade || s(x.trade), amount: r.amount,
        crmSubId: '', userId: s((byEmail[email] || {}).id), sbp: email ? 'SBP' + email.replace(/[^a-z0-9]+/g, '').slice(0, 24) : '', selected: sel, awarded: r.awarded, auto: x.autoAward === true, selectedAt: '', awardedAt: s(x.awardedAt), applied: ap }); }); });
  return out;
}
/* op applied {jobId, source, id, state:'applied'|'reverted'|'cancelled', pid, rowId, auto}: the CRM put the sub on (or took them off) its job */
async function applied(who, b){
  if (!who.canPublic && !(await canAward(who, await jobRow(b.jobId).catch(() => null)))) return { code: 403, error: 'Only an admin, an estimator or the job\'s PM marks an award applied.' };   /* patch SUBREVIEW */
  const id = s(b.id), st = s(b.state) || 'applied', at = nowIso(); if (!id) return { code: 400, error: 'Which bid?' };
  if (!/^(applied|reverted|cancelled)$/.test(st)) return { code: 400, error: 'Unknown state.' };
  const next = cur => { const o = Object.assign({}, cur && typeof cur === 'object' ? cur : {});
    if (st === 'applied') return { pid: s(b.pid).slice(0, 120), rowId: s(b.rowId).slice(0, 80), key: s(b.source) + ':' + id, at, by: who.email, auto: b.auto === true };
    o[st + 'At'] = at; o[st + 'By'] = who.email; return o; };
  if (s(b.source) === 'email') {
    const sp = MQ().splitId(id);   /* patch MAILQUOTE: one trade row of an e-mailed bid */
    let hit = null; await L.kvCas(T.KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === sp.id); if (!x) return undefined;
      if (sp.part) { x.appliedParts = Object.assign({}, x.appliedParts || {}); x.appliedParts[sp.part] = next(x.appliedParts[sp.part]); } else x.appliedToJob = next(x.appliedToJob); hit = x; return l; });
    if (!hit) return { code: 404, error: 'No such sub bid.' };
    return { ok: true, applied: awApplied(sp.part ? hit.appliedParts[sp.part] : hit.appliedToJob) };
  }
  const row = await SP.getRow('bids', id); if (!row || (s(b.jobId) && row.job_id !== s(b.jobId))) return { code: 404, error: 'No such sub bid.' };
  const d = Object.assign({}, row.data || {}); d.appliedToJob = next(d.appliedToJob);
  await SP.upsertRows([SP.rowFor('bids', d)], who.email);
  return { ok: true, applied: awApplied(d.appliedToJob) };
}

/* patch LICAWARD (owner 12/15: "do not block people from accessing. Block them from awarding bid without license"): an Electrical / HVAC /
   new-construction Plumbing bid is never awarded to a sub with no license on file for that trade (the CRM record's license, the papers
   copied from the bid site, the bid site's My Documents; an expired one = none). → the names of the missing trades, or [] */
async function licHold(email, trade, us){
  email = low(email); if (!email || !s(trade)) return [];
  try {
    const TC = require('./_lib/trades.js'); let V = {}; try { V = await require('./_lib/tradereview.js').vocab(); } catch (e) { V = {}; }
    if (!TC.licNeed(TC.split([s(trade)]), V).length) return [];
    const u = arr(us).find(x => x && low(x.email) === email) || null;
    const rr = (await crmSubsRaw()).find(r => r && low(r.email) === email) || {};
    let items = []; if (u && u.id) { const d = await SP.getRow('subdocs', s(u.id)).catch(() => null); items = arr(d && d.data && d.data.items); }
    const rec = { files: arr(rr.files), license: rr.license, licenseNumbers: rr.licenseNumbers, licenseExp: rr.licenseExp, licExpiration: rr.licExpiration, papersCrm: arr(u && u.papersCrm), items: items };
    const miss = TC.licMissing(TC.split([s(trade)]), rec, undefined, V);
    return miss.length ? [TC.licLabel(miss, 'en', V)] : [];
  } catch (e) { console.warn('[bid-hub] award license check', e.message); return []; }
}
function licErr(m){ return { code: 409, error: '⚠ No license on file for ' + m.join(', ') + '. This bid cannot be awarded until the sub\'s state license (number + file) is on file — tap 📨 Request papers.', licHold: m }; }
async function award(who, b){
  const on = b.on !== false, id = s(b.id), at = nowIso(), src = s(b.source);
  const found = await jobRow(b.jobId).catch(() => null), job = found || { id: s(b.jobId), title: '' };
  if (!(await canAward(who, found))) return { code: 403, error: 'Only an admin, an estimator or this job\'s PM can award a sub bid.' };   /* patch SUBREVIEW: + the PM of this job */
  let pm = pmOf(b, who), planC = null; const exclusions = cleanList(b.exclusions);
  if (on && b.auto === true && src !== 'email') { const h0 = await SP.getRow('bids', id).catch(() => null), hd = h0 && h0.data && h0.data.awardHeld; if (hd) { if (hd.pm && s(hd.pm.name)) pm = hd.pm; if (!exclusions.length) exclusions.push.apply(exclusions, cleanList(hd.exclusions)); } }   /* patch AWARDWON: the PM + the questions written when the bid was picked */
  /* patch SUBPLANS: the award e-mail / the sub's 🏆 never names an Owner / Admin / Executive (by role) as the PM — even when they are the
     job's PM or the one awarding (the fallback) → the office line; + who to ask about plans / scope (the estimator, else the office) */
  if (on) { try { if (require('./_lib/subplans.js').subPm(pm, await SP.subBoss({})) === null) pm = Object.assign({}, SP.SP_OFFICE); } catch (e) { pm = Object.assign({}, SP.SP_OFFICE); }
    try { planC = await SP.subPlanContact(job, {}); } catch (e) { planC = null; } }
  let wantMail = on && b.mail !== false;
  const JW = require('./_lib/jobwon.js'), pick = on && !(await JW.wonNow(job));   /* patch AWARDWON: not won yet → the bid is only SELECTED: no e-mail, no text, the sub sees nothing new */
  const awardPo = on ? s(b.po) ? s(b.po).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30) : s(job.poNumber).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30) : '';   /* patch BIDMULTI: the job's PO for the awarded sub (the CRM sends its job's) · patch BIDPO: none sent → the bid job's PO (= the CRM job's) */
  const us = on ? await users() : [], uByEmail = {}; us.forEach(u => { if (u && u.email) uByEmail[low(u.email)] = u; });
  let crmByEmail = null; const langFor = async e => { if (!crmByEmail) { crmByEmail = {}; (await crmSubsRaw()).forEach(r => { if (r && r.email) crmByEmail[low(r.email)] = r; }); } return langOf(uByEmail[low(e)], crmByEmail[low(e)]); };
  const out = { ok: true, awarded: on, notSelected: 0, mail: { sent: false } };
  /* the award e-mail (before the bid is saved, so its stamp goes in the same write) */
  async function mailTo(email, trade, amount, mailedAt){
    if (!wantMail) return { sent: false, skipped: 'not asked' };
    if (mailedAt && !b.mailAgain) return { sent: false, skipped: 'already e-mailed ' + mailedAt.slice(0, 10) + ' (tick "Send again")', mailedAt };
    if (!SP.okEmail(low(email))) return { sent: false, skipped: 'no e-mail address on this bid' };
    if (!(await require('./_lib/bidmail.js').cfg()).accepted) return { sent: false, skipped: 'switched off (Admin → 📧 Bid site e-mails → Your bid / quote was accepted)' };   /* patch BIDSITE3 */
    const gate = await mailGate(true); if (gate) return { sent: false, skipped: gate };
    const es = (await langFor(email)) === 'es', m = awardMail({ job, trade, amount, pm, exclusions, po: awardPo, plan: planC }, es);
    const sr = await sendOneRes(low(email), m, 'award', { jobId: s(job.id), lang: es ? 'es' : 'en', ref: 'award|' + s(job.id) + '|' + low(trade), now: true });   /* patch SUBQUIET: urgent · patch BIDPATH: a staff member's own award click (now) */
    const st = sr.mail;
    if (st === 'queued') return { sent: false, queued: true, to: low(email), sendsAt: sr.sendsAt || undefined, skipped: queuedWhy(sr, 'award e-mail') };   /* patch NIGHTPORTAL: queued is not "could not be sent" · patch BIDPATH: the real reason */
    return st === 'sent' ? { sent: true, to: low(email), lang: es ? 'es' : 'en', mailedAt: at } : { sent: false, skipped: 'the e-mail could not be sent' };
  }
  let awardedTrade = '', awardedEmail = '';
  if (src === 'email') {
    const sp = MQ().splitId(id);   /* patch MAILQUOTE: a trade row ("<id>~<trade>") / another job's line ("<id>~j-<job>") */
    const cur = arr(await L.kvGet(T.KV_SUBBIDS).catch(() => [])).find(y => y && y.id === sp.id);
    if (!cur) return { code: 404, error: 'No such sub bid.' };
    if (MQS().isOwnRec(cur)) return { code: 409, error: 'This is GrayCo\'s own e-mail, not a sub\'s bid.' };
    const er = emailRows(cur, (await jobFor(s(b.jobId) || s(cur.jobId))) || { id: s(b.jobId) || s(cur.jobId) }).find(r => r.id === id) || emailRows(cur, { id: s(cur.jobId) })[0];
    const email = low(cur.sub && cur.sub.email) && !MQS().isStaffEmail(cur.sub.email) ? low(cur.sub.email) : low(er && er.sub.email), trade = s(er && er.trade) || s(cur.trade), amount = er ? er.amount : null;
    if (pick) { let hitS = null;   /* patch AWARDWON */
      await L.kvCas(T.KV_SUBBIDS, v => { const l = arr(v), x = l.find(y => y && y.id === sp.id); if (!x) return undefined; if (sp.part) x.partPicks = Object.assign({}, x.partPicks, { [sp.part]: { at, by: who.email, trade } }); x.selected = true; x.selectedAt = at; x.selectedBy = who.email; x.awardHeld = { at, by: who.email, pm, exclusions }; hitS = x; return l; });
      return hitS ? { ok: true, awarded: false, selected: true, notWon: true, notSelected: 0, mail: { sent: false, skipped: JW.WHY } } : { code: 404, error: 'No such sub bid.' }; }
    if (b.auto === true) wantMail = !!cur.awardHeld;   /* patch AWARDWON: the job was won → the award e-mail that waited (never one for an old pick) */
    if (on) { const lh = await licHold(email, trade, us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */
    awardedTrade = trade; awardedEmail = email;
    if (on) out.mail = await mailTo(email, trade, amount, s(cur.awardMailedAt));
    let hit = null;
    await L.kvCas(T.KV_SUBBIDS, v => { const l = arr(v); const x = l.find(y => y && y.id === sp.id); if (!x) return undefined;
      if (sp.part || (x.partAwards && typeof x.partAwards === 'object')) { const P = Object.assign({}, x.partAwards || {}); if (on) P[sp.part] = { at, by: who.email, amount, trade }; else delete P[sp.part]; x.partAwards = P; }   /* patch MAILQUOTE */
      const onx = x.partAwards && typeof x.partAwards === 'object' ? Object.keys(x.partAwards).length > 0 : on;
      x.awarded = onx; x.awardedAt = onx ? (on ? at : s(x.awardedAt)) : ''; x.awardedBy = who.email; if (!on && b.keepSelected !== true) { x.selected = false; delete x.awardHeld; }   /* patch AWARDWON: Undo of a picked bid */
      if (on) { x.crmAwardedAt = at; x.autoAward = b.auto === true; x.selected = false; } else if (b.keepSelected === true && x.autoAward) { x.selected = true; x.crmAwardedAt = ''; x.autoAward = false; }   /* patch AWARDSUB: won job → auto award; the job lost → back to Selected */
      if (on) { x.awardPm = pm; x.awardExclusions = exclusions; x.awardPo = awardPo; } if (out.mail.sent) x.awardMailedAt = at; hit = x; return l; });
    if (!hit) return { code: 404, error: 'No such sub bid.' };
    /* the sub's own bid-site profile (same e-mail): a copy of the bid in the bids collection, so their portal shows the award */
    try {
      const u = uByEmail[email] || (on ? null : (await users()).find(x => low(x.email) === email));
      if (u && u.id && s(u.role || 'sub') === 'sub') {
        const prev = await SP.getRow('bids', 'b_em_' + id).catch(() => null), pd = prev && prev.data;
        if (on || pd) {
          const copy = Object.assign({}, pd || { id: 'b_em_' + id, jobId: s(cur.jobId) || s(b.jobId), userId: s(u.id), userEmail: email, userName: s(u.name || (cur.sub && cur.sub.name)), userCompany: s(u.company || (cur.sub && cur.sub.company)),
            amount: amount, trade: trade, notes: 'Bid e-mailed to bids@grayco-cs.com', scope: '', docs: [], via: 'email', fromEmailBid: id, submittedAt: s(cur.at) || at },
            on ? { accepted: true, rejected: false, acceptedAt: at, acceptedBy: who.email, awardPm: pm, awardExclusions: exclusions, awardPo: awardPo } : { accepted: false, acceptedAt: '' }, { updatedAt: at });
          await SP.upsertRows([SP.rowFor('bids', copy)], who.email);
          out.portal = { copied: true, userId: s(u.id) };
        }
      }
    } catch (e) { out.portal = { copied: false, error: s(e && e.message) }; }
  } else {
    const row = await SP.getRow('bids', id); if (!row || (s(b.jobId) && row.job_id !== s(b.jobId))) return { code: 404, error: 'No such sub bid.' };
    const d = row.data || {}, email = low(d.userEmail) || low((us.find(u => s(u.id) === s(d.userId)) || {}).email);
    if (on && d.withdrawn === true) return { code: 409, error: 'That bid was withdrawn — restore it on the bid site first.' };   /* patch MANUALBID */
    if (on) { const ph = await SP.apprHold(s(d.userId), s(row.job_id)); if (ph.length) return { code: 409, error: '⚠ Paperwork missing: ' + ph.join(', ') + '. This bid cannot be awarded until it is on file — tap 📨 Request papers.', paperHold: ph }; }   /* patch PLANDLHOT (owner 12/14) */
    if (on && require('./_lib/bidreview.js').held(d)) return { code: 409, error: require('./_lib/bidreview.js').pending(d) ? 'This bid has no PDF — the estimator must ✅ Include it first.' : 'This bid was not included (no PDF).' };   /* patch BIDPDF2 */
    if (on) { const qb = require('./_lib/bidprice.js').awardBlock(d); if (qb) return { code: 409, error: qb, quotesToSort: true }; }   /* patch BIDPATH BIDPRICE: several quotes — sorted first */
    if (b.auto === true) wantMail = !!d.awardHeld && !d.manual;   /* patch AWARDWON */
    if (d.manual && b.mail !== true) wantMail = false;   /* patch MANUALBID: a bid GrayCo entered by hand → the award e-mail only when a person ticks it */
    if (pick) { const sel = Object.assign({}, d, { accepted: true, rejected: false, acceptedAt: at, acceptedBy: who.email, awardHeld: { at, by: who.email, pm, exclusions } });   /* patch AWARDWON: = the bid site's Accept: Selected, pending our win. The other bids stay open */
      try { const BPX3 = require('./_lib/bidparts.js'); if (BPX3.summary(d, 'bids').state === 'open') BPX3.setAll(sel, 'bids', 'accepted', { email: who.email, name: who.name }, at, '✅ selected in the CRM (job not won yet)'); } catch (e) {}
      await SP.upsertRows([SP.rowFor('bids', sel)], who.email); return { ok: true, awarded: false, selected: true, notWon: true, notSelected: 0, mail: { sent: false, skipped: JW.WHY } }; }
    if (on) { const lh = await licHold(email, s(d.trade) || s(b.trade), us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */
    awardedTrade = s(d.trade); awardedEmail = email;
    if (on) out.mail = await mailTo(email, s(d.trade) || s(b.trade), (function(){ try { const sm = require('./_lib/bidparts.js').summary(d, 'bids'); return sm.state === 'partial' ? sm.amount : d.amount; } catch (e) { return d.amount; } })(), s(d.awardMailedAt));   /* patch BIDMANUAL: the accepted amount */
    const keepSel = !on && b.keepSelected === true && d.autoAward === true;   /* patch AWARDSUB: an AUTO award taken off (the job was lost) → the bid is Selected again */
    const bid = keepSel ? Object.assign({}, d, { crmAwardedAt: '', autoAward: false, awardPo: '' }) : Object.assign({}, d, on ? { accepted: true, rejected: false, acceptedAt: at, acceptedBy: who.email, awardPm: pm, awardExclusions: exclusions, awardPo: awardPo } : { accepted: false, acceptedAt: '', awardPo: '', awardHeld: null /* patch AWARDWON */ }, out.mail.sent ? { awardMailedAt: at } : {});
    if (!keepSel) Object.assign(bid, on ? { crmAwardedAt: at, crmAwardedBy: who.email, autoAward: b.auto === true } : { crmAwardedAt: '' });   /* patch AWARDSUB: crmAwardedAt = GrayCo's award (the bid site's Accept alone = Selected) */
    if (keepSel) delete bid.awardPm;
    /* patch BIDMANUAL: 🏆 Award of a bid with no part picked = all of it; ↩ Undo → every part open again (kept in acceptLog) */
    try { const BPX2 = require('./_lib/bidparts.js'), sm0 = BPX2.summary(d, 'bids');
      if (keepSel) {}
      else if (!on && sm0.state !== 'open') { BPX2.setAll(bid, 'bids', 'open', { email: who.email, name: who.name }, at, '↩ award taken off in the CRM'); bid.accepted = false; }
      else if (on && sm0.state === 'open') BPX2.setAll(bid, 'bids', 'accepted', { email: who.email, name: who.name }, at, '🏆 awarded in the CRM'); } catch (e) {}
    /*AWARDFLOW: the other portal bids on this job in the same trade → Not selected (Undo puts them back) */
    const others = [];
    try {
      const tr = s(bid.trade).toLowerCase(), tag = 'award:' + id;
      (await SP.listRows([SP.eq('collection', 'bids'), SP.eq('job_id', row.job_id)])).forEach(function(r){ const o = r.data || {};
        if (!o.id || o.id === id || s(o.trade).toLowerCase() !== tr || o.withdrawn === true /* patch MANUALBID */ || require('./_lib/bidreview.js').held(o) /* patch BIDPDF2 */) return;
        if (on && !o.accepted && !o.rejected) others.push(Object.assign({}, o, { rejected: true, rejectedAt: at, rejectedBy: tag, notSelected: true }));
        if (!on && o.rejected && o.rejectedBy === tag) others.push(Object.assign({}, o, { rejected: false, rejectedAt: '', rejectedBy: '', notSelected: false }));
      });
    } catch (e) {}
    await SP.upsertRows([SP.rowFor('bids', bid)].concat(others.map(function(o){ return SP.rowFor('bids', o); })), who.email);
    out.notSelected = on ? others.length : 0;
  }
  /* patch SUBREVIEW (owner 12/14): no "not selected" e-mail to the other bidders — the old notifyOthers tick is ignored */
  if (on && b.notifyOthers) out.others = { mailed: 0, skipped: 'GrayCo does not send "not selected" notes (owner 12/14)' };
  if (false) {
    out.others = { mailed: 0, skipped: '' };
    const gate = await mailGate(true);   /* patch BIDSITE3: a sub e-mail */
    if (gate) out.others.skipped = gate;
    else {
      const trade = s(b.trade) || awardedTrade, tr = low(trade), list = (await subBids(s(b.jobId) || s(job.id)).catch(() => [])).filter(x => x && !(x.source === src && x.id === id) && low(x.trade) === tr && !x.awarded && x.source !== 'manual' /* patch MANUALBID: no automatic e-mail to a sub GrayCo entered by hand */);
      const seen = {}; if (awardedEmail) seen[awardedEmail] = 1;
      for (const x of list) {
        const e = low(x.email); if (!SP.okEmail(e) || seen[e]) continue; seen[e] = 1;
        if (await sendOne(e, notSelectedMail({ job, trade }, x.lang === 'es'), 'not_awarded', { jobId: s(job.id), lang: x.lang === 'es' ? 'es' : 'en', ref: 'notsel|' + s(job.id) + '|' + tr })) out.others.mailed++;
      }
    }
  }
  try { logTo(job, who, (on ? '🏆 Awarded ' : '↩ Award taken off ') + (src === 'email' ? 'e-mailed' : 'portal') + ' bid ' + id + (out.mail.sent ? ' — award e-mail sent to ' + out.mail.to : '') + (out.others && out.others.mailed ? ' — ' + out.others.mailed + ' not-selected e-mail(s)' : '')); if (found) await saveJob(job, who); } catch (e) {}
  return out;
}

/* the old backfill (every estimator lead's DRAFT bid job → PRIVATE, openedBy 'auto') — patch BIDAUTO (owner 11/23: "all these jobs shouldn't
   be on bid portal only if we put them on there"): gone for good; nothing goes on the bid portal by itself, whatever BID_PORTAL_AUTO says.
   The op answers so an old page that still calls it gets "nothing opened". */
async function sweep(who){
  return { ok: true, opened: 0, off: true, why: 'nothing goes on the bid portal by itself — a person puts a job on it' };
}

/* ═══ patch SYS2 ═══════════════════════════════════════════════════════════════════════════════════════════════
   🗑 Delete (a soft delete: the job leaves the bid site for every sub; restorable for 30 days; no sub is e-mailed),
   and 📂 Manage: plans & specs (version / date / current, plan-room links), scopes per trade (prices removed), numbered
   addenda (subs acknowledge them on the bid site), updates to all invited subs / one trade / one sub, the subs' Q&A,
   and the activity log. Everything is on the bid site only for the subs who may see that job (invited, or every
   approved sub when the job is public); an e-mail about it always waits on ✅ Approvals and is held in ⏸ Data-entry mode. */
const sinceIso = () => nowIso();
function logTo(job, who, what){ job.log = arr(job.log).concat([{ at: sinceIso(), by: s(who && (who.name || who.email)) || 'staff', what: s(what).slice(0, 300) }]).slice(-300); }
/* EVE1208 (owner's Leads, 2x POST bid-hub 404): ?lead=crm:<id> named the Lead Inbox-style id (jobIdFor), but a CRM lead put on the bid portal
   (op postjob) has its own id and crmLeadId — so the lead drawer's ✉️ Invite / 📂 Manage carried a job that does not exist. The lead's real job:
   crm:<id> → crmLeadId; an inbox id → leadId / leadInbox.id; open before archived, newest first. None → the page says "not a bid job yet". */
async function leadJob(lead){
  lead = s(lead); if (!lead) return null;
  const crm = /^crm:/.test(lead) ? lead.slice(4) : '';
  const all = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {});
  return all.filter(j => j && s(j.id) && (crm ? s(j.crmLeadId) === crm : (s(j.leadId) === lead || s(j.leadInbox && j.leadInbox.id) === lead)))
    .sort((x, y) => (GONE.test(s(x.status)) - GONE.test(s(y.status))) || s(y.updatedAt).localeCompare(s(x.updatedAt)))[0] || null;
}
async function jobRow(jobId){ const r = s(jobId) && await SP.getRow('jobs', s(jobId)); return r && r.data ? Object.assign({}, r.data) : null; }
async function saveJob(job, who){ job.updatedAt = nowIso(); await SP.upsertRows([SP.rowFor('jobs', job)], s(who && who.email) || 'bid-hub'); }

async function archive(who, b){
  const ids = Array.from(new Set(arr(b.jobIds).concat(b.jobId ? [b.jobId] : []).map(s).filter(Boolean))).slice(0, 200);
  if (!ids.length) return { code: 400, error: 'Pick a bid job.' };
  if (!who.canPublic) return { code: 403, error: 'Only an admin or an estimator deletes a bid job.' };
  if (ids.length > 1 && !who.admin) return { code: 403, error: 'Only an admin deletes several bid jobs at once.' };
  const at = nowIso(), done = [], leads = [], save = [];
  /* patch HOTDEL (owner 11/12: Delete on 184 selected jobs "didn't click" — one read + one write per job ran past the function's time
     limit): read the jobs 20 at a time in parallel, then write them all in ONE upsert */
  for (let i = 0; i < ids.length; i += 20) {
    const got = await Promise.all(ids.slice(i, i + 20).map(id => jobRow(id).catch(() => null)));
    got.forEach((job, k) => {
      if (!job || GONE.test(s(job.status))) return;
      job.archivedFrom = { status: s(job.status), visibility: s(job.visibility), draft: job.draft === true };
      Object.assign(job, { status: 'archived', archivedAt: at, archivedBy: who.email });
      logTo(job, who, '🗑 Deleted from the bid portal' + (b.markLead ? ' (lead marked not bidding)' : ''));
      job.updatedAt = at; save.push(job); done.push(ids[i + k]);
      if (job.leadInbox && s(job.leadInbox.id)) leads.push(s(job.leadInbox.id));
    });
  }
  if (save.length) await SP.upsertRows(save.map(j => SP.rowFor('jobs', j)), s(who && who.email) || 'bid-hub');
  /* the lead itself stays as it is — unless the person ticked "also mark the lead Lost / not bidding" */
  if (b.markLead && leads.length) {
    const inbox = leads.filter(x => !/^crm:/.test(x));
    if (inbox.length) { try { await L.kvCas(L.KV, v => { const l = arr(v); let ch = false; l.forEach(x => { if (x && inbox.indexOf(x.id) > -1 && x.status !== 'dismissed') { x.status = 'dismissed'; x.reason = 'Not bidding (bid job deleted)'; x.by = who.email; x.dismissedAt = at; ch = true; } }); return ch ? l : undefined; }); } catch (e) {} }
  }
  return { ok: true, deleted: done.length, ids: done, leads };
}
async function restore(who, b){
  if (!who.canPublic) return { code: 403, error: 'Only an admin or an estimator restores a bid job.' };
  const job = await jobRow(b.jobId); if (!job || !GONE.test(s(job.status))) return { code: 404, error: 'No deleted bid job by that name.' };
  if (!restorable(job)) return { code: 410, error: 'Deleted more than ' + KEEP_DAYS + ' days ago — it cannot be restored.' };
  const f = job.archivedFrom || {};
  if (f.draft !== true && !BRD().wasPut(job)) { const g = await openGate(who, job); if (g) return g; }   /* patch BPREADY: never put on by a person before → an admin's approval */
  Object.assign(job, { status: s(f.status) && !GONE.test(s(f.status)) ? f.status : 'open', visibility: s(f.visibility) || 'private', draft: f.draft === true });
  delete job.archivedAt; delete job.archivedBy; delete job.archivedFrom; delete job.autoPublic;
  logTo(job, who, '↩ Restored to the bid portal' + (s(b.why) ? ' — ' + s(b.why).slice(0, 120) : ''));   /* patch REOPENLEAD: why (a reopened lead) */
  const noP = await backPublic(job, who);   /* patch PLANSPUB */
  await saveJob(job, who);
  return { ok: true, jobId: job.id, visibility: job.draft ? 'draft' : job.visibility, noPlans: noP || undefined };
}

/* who may see a job's posts: invited e-mails + subs who bid; on a public job every approved sub too */
async function audience(job){
  const [inv, bids, us, raw] = await Promise.all([SP.listRows([SP.eq('collection', 'invites'), SP.eq('job_id', job.id)]).catch(() => []),
    SP.listRows([SP.eq('collection', 'bids'), SP.eq('job_id', job.id)]).catch(() => []), users(), crmSubsRaw()]);
  const byEmail = {}; us.forEach(u => { if (u && u.email) byEmail[low(u.email)] = u; });
  const crm = {}; raw.forEach(r => { if (r && r.email) crm[low(r.email)] = r; });
  const out = {}, add = (e, how) => { e = low(e); if (!SP.okEmail(e) || out[e]) return; const u = byEmail[e]; if (u && u.role !== 'sub') return; const c = crm[e];
    if (c && low(c.subFlag) === 'dnu') return;
    out[e] = { email: e, how, userId: u && u.approved ? s(u.id) : '', name: s((u && u.name) || (c && c.name)), company: s((u && u.company) || (c && (c.company || c.name))),
      trades: arr(u && u.trades).concat(c && (c.trade || c.cat) ? [s(c.trade || c.cat)] : []).map(s).filter(Boolean), lang: langOf(u, c) }; };
  require('./_lib/bidmail.js').onceList(inv).forEach(e => add(e, 'invited'));   /* patch INVONCE: one per sub per job — an alias / archived / second row of the same sub never a second e-mail */
  inv.forEach(r => { const d = r.data || {}, o = out[low(d.email)]; if (o && arr(d.trades).length) o.trades = INO().uniq(o.trades.concat(d.trades)); });   /* + the trades they were invited for (an addendum to one trade reaches them) */
  bids.forEach(r => { if (r.data && (r.data.manual || r.data.withdrawn === true)) return; add(r.data && r.data.userEmail, 'bid'); });   /* patch MANUALBID: a bid GrayCo entered by hand puts no one on the job's mailings */
  if (s(job.visibility) === 'public' && !(job.draft === true)) us.filter(u => u.role === 'sub' && u.approved).forEach(u => add(u.email, 'public'));
  return Object.keys(out).map(k => out[k]);
}
function inTrade(x, trade){ const t = low(trade); return !t || x.trades.some(m => { m = low(m); return m.indexOf(t) > -1 || t.indexOf(m) > -1; }); }

async function manageView(jobId, who){
  const job0 = await jobRow(jobId); if (!job0) return { code: 404, error: 'No such bid job.' };
  const see = who ? await seesForms(who, job0) : true, meta = planMeta(job0), job = tagJob(job0, see);   /* patch BIDFORM: 🔒 badges; staff not on the job don't get bid forms */
  const [plans, qs, acks, act, aud] = await Promise.all([SP.plansOf(job.id).catch(() => []),
    SP.listRows([SP.eq('collection', 'questions'), SP.eq('job_id', job.id)]).catch(() => []),
    SP.listRows([SP.eq('collection', 'acks'), SP.eq('job_id', job.id)]).catch(() => []),
    SP.listRows([SP.eq('collection', 'activity'), SP.eq('job_id', job.id)]).catch(() => []), audience(job)]);
  let paused = false; try { paused = await require('./_lib/pause').isPaused(); } catch (e) { paused = true; }
  let reqs = []; try { reqs = await SP.planReqsFor(job.id); } catch (e) { reqs = []; }   /* patch PLANREQ: 📩 the subs' plan / info requests (staff only) */
  let asks = []; try { asks = arr2((await SP.kvRead(['gc_office_tasks'])).gc_office_tasks).filter(t => t && !t.done && t.kind === 'bidask' && /^(message|matreq)$/.test(s(t.askKind)) && s(t.bidJobId) === s(job.id)).map(t => ({ kind: s(t.askKind), id: s(t.askId), company: s(t.company), text: s(t.text), note: s(t.note).split(' · Answer:')[0], at: s(t.updatedAt || t.addedAt), pid: s(t.msgPid), msgId: s(t.msgId), to: s(t.assignee) })); } catch (e) { asks = []; }   /* BIDASK: a bidder's message / material request waiting for an answer */
  let subPlans; try { subPlans = SP.plansCount(job0, plans); } catch (e) { subPlans = undefined; }   /* patch BIDPLANS: plan files + plan links a sub can see (0 → 📐 No plans uploaded yet) */
  return { ok: true, paused, asks, subPlans, resort: resortCount(plans), planreqs: reqs.map(q => ({ id: s(q.id), company: s(q.company), name: s(q.name), phone: s(q.phone), email: s(q.email), trade: s(q.trade), needs: arr(q.needs).length ? q.needs : ['plans'], note: s(q.note), at: s(q.at),
      open: SP.prOpen(q), closedHow: s(q.closedHow) || (s(q.notifiedAt) ? 'plans' : ''), closedAt: s(q.closedAt), closedBy: s(q.closedBy), reply: s(q.reply), repliedByName: s(q.repliedByName), sentNote: s(q.sentNote), notifiedAt: s(q.notifiedAt), mailHeld: !!q.mailHeld, replyMail: s(q.replyMail), to: arr(q.to).map(x => ({ name: s(x.name), roles: arr(x.roles) })) })),
    job: { id: job.id, title: s(job.title), address: s(job.address), po: s(job.poNumber), due: s(job.bidDueDate), dueTime: s(job.bidDueTime),
      visibility: job.draft === true ? 'draft' : s(job.visibility) || 'public', deleted: GONE.test(s(job.status)), trades: tradesPicked(job) ? s(job.tradesSought) : '', tradesSuggested: tradesPicked(job) ? '' : s(job.tradesSought),   /* patch PLANREQ-H */ scope: s(job.scope),
      tradeScopes: arr(job.tradeScopes), plansLinks: arr(job.plansLinks), addenda: arr(job.addenda), posts: arr(job.posts), log: arr(job.log).slice(-200), leadId: s(job.leadInbox && job.leadInbox.id),
      /* patch PLANREQ-E: 📝 Details */ ownerGc: s(job.ownerGc), showOwnerGc: !!job.showOwnerGc, projectType: s(job.projectType), siteWalk: job.siteWalk || null, questionsDue: s(job.questionsDue), startDate: s(job.startDate), duration: s(job.duration),
      bidInstructions: s(job.bidInstructions), requirements: job.requirements || {}, alternates: arr([]).concat(job.alternates || []), unitPrices: arr([]).concat(job.unitPrices || []), bidForm: arr(job.bidForm), contacts: job.contacts || {},
      internalNotes: s(job.internalNotes), ourDue: validDay(job.ourDue), ourDueTime: s(job.ourDueTime), crmLeadId: s(job.crmLeadId), crmProjectId: s(job.crmProjectId), crmProjectName: s(job.crmProjectName), biddingClosed: !!job.biddingClosed, pmName: s(job.pmName), pmEmail: s(job.pmEmail), status: s(job.status),
      planRoom: job.planRoom || null, sourceLink: s(job.sourceLink), dueNotify: job.dueNotify ? { from: s(job.dueNotify.from), to: s(job.dueNotify.to), at: s(job.dueNotify.at) } : null },   /* patch BIDDUE: 🔔 Notify bidders of new date */   /* patch PLANROOM: 📐 plan room details (staff only — this view is never a sub's) */
    plans: plans.map(p => fileTag(planWithMeta(p, meta), 'plan')).filter(p => see || !p.staffOnly).map(p => ({ name: s(p.name), size: p.size || 0, type: s(p.type), fileRef: s(p.fileRef), category: s(p.category), version: s(p.version), date: s(p.date), current: !!p.current, at: s(p.at), by: s(p.by), trades: arr(p.trades),
      cat: p.cat, staffOnly: p.staffOnly, unsure: p.unsure, visSet: p.visSet, why: p.why })), canVis: who ? canVis(who) : false,   /* patch BIDFORM */
    questions: qs.map(r => r.data || {}).sort((a, b) => s(b.at).localeCompare(s(a.at))),
    acks: acks.map(r => r.data || {}), activity: act.map(r => r.data || {}).sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 200),
    audience: aud.map(x => ({ email: x.email, name: x.name, company: x.company, trades: x.trades, how: x.how, account: !!x.userId, lang: x.lang })) };
}

/* patch ONEPLAN: the ONE set of plans of a project / lead and its bid jobs (_lib/oneplan.js) — any signed-in staff member reads it (bid
   forms as everywhere: only those who may see them); the tap buttons are for the people who post bid jobs / the job's PM. Reading it also
   puts the project's / lead's own new plans on the bid job, so a file is added once. docs = the page's own list of the files (newest first
   saved there); none sent → the CRM's saved lists. */
function OPL(){ return require('./_lib/oneplan.js'); }
async function planset(who, b){
  const O = OPL(), pid = s(b.pid).slice(0, 120), leadId = s(b.leadId).slice(0, 120); if (!pid && !leadId) return { code: 400, error: 'Which job or lead?' };
  const d = await crmLists(), p = pid && arr(d.projects).find(x => x && s(x.id) === pid) || null, l = leadId && arr(d.leads).find(x => x && s(x.id) === leadId) || null;
  const o = { pid, leadId, inboxId: s(b.inboxId) || s(l && l.inboxId), who, recs: [p, l].filter(Boolean), loaded: { p: b.loaded === true, l: !!leadId && Array.isArray(b.docs) }, see: j => seesForms(who, j) };
  if (Array.isArray(b.docs)) o.docs = b.docs.slice(0, 1500).filter(x => x && typeof x === 'object').map(x => Object.assign(O.slim(x, x.at === 'l' ? 'l' : 'p'), { day: s(x.day).slice(0, 40) }));
  else { const k = await SP.kvRead(['projectDocs']); o.docs = O.docsFor({ projectDocs: k.projectDocs }, pid, l); o.loaded = { p: true, l: true }; }
  const may = !!(who.admin || who.estimator || who.office || (await posterRole(who, { pid, leadId }, null)) || (await bidItemRole(who)));
  if (b.do) {
    if (['put', 'hide', 'show'].indexOf(s(b.do)) < 0) return { code: 400, error: 'Unknown action.' };
    if (!may) return { code: 403, error: 'Only an admin, an estimator, the office or a project manager does this.' };
    await O.act(o, b);
  }
  o.jobs = (await SP.listRows([SP.eq('collection', 'jobs')])).map(r => r.data || {});
  const out = await O.planset(o);
  if (!may) out.files = out.files.filter(f => f.bid.length || f.cls === 'plan');   /* a superintendent / crew: the plans only — never a contract or price paper that was in a ZIP */
  out.may = may; return out;
}

/* plans & specs: version / date / current on an uploaded file (uploads: subportal.js upload + plans-import), plan-room links */
async function plans(who, b){
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const ref = s(b.ref), at = nowIso();
  if (b.addLink) {
    const url = s(b.addLink.url); if (!/^https?:\/\/\S+$/i.test(url)) return { code: 400, error: 'Paste a full link (https://…).' };
    job.plansLinks = arr(job.plansLinks).concat([{ id: 'pl_' + crypto.randomBytes(4).toString('hex'), url: url.slice(0, 1000), label: s(b.addLink.label).slice(0, 120) || 'Plan room', version: s(b.addLink.version).slice(0, 40), date: s(b.addLink.date).slice(0, 10), at, by: who.email }]).slice(0, 40);
    logTo(job, who, '🔗 Plan link added: ' + (s(b.addLink.label) || url));
    await saveJob(job, who);
    let told = 0; try { told = await SP.notifyPlanRequests(job.id); } catch (e) {}   /* patch PLANREQ: whoever asked for plans hears */
    const drive = await driveOpen(job, who);   /* patch DRIVEOPEN */
    try { await require('./_lib/drivepdf.js').onPosted(job); } catch (e) {}   /* patch PLANTAKEOFF: the new Drive link → a PDF copy for subs */
    await drivePublicAsk(job, who);   /* patch DLFIX-DRIVE */
    return { ok: true, told, drive: drive.length ? drive : undefined };
  }
  const link = arr(job.plansLinks).find(x => x && x.id === ref);
  if (link) {
    if (b.remove) job.plansLinks = arr(job.plansLinks).filter(x => x !== link);
    else { if (b.version != null) link.version = s(b.version).slice(0, 40); if (b.date != null) link.date = s(b.date).slice(0, 10); }
    logTo(job, who, (b.remove ? '🗑 Plan link removed: ' : '✏️ Plan link changed: ') + (link.label || link.url));
    await saveJob(job, who); return { ok: true };
  }
  const items = await SP.plansOf(job.id); const it = items.find(x => x && x.fileRef === ref);
  if (!it) return { code: 404, error: 'That file is not on the job.' };
  let list = items;
  if (b.remove) list = items.filter(x => x !== it);
  else {
    if (b.version != null) it.version = s(b.version).slice(0, 40);
    if (b.date != null) it.date = s(b.date).slice(0, 10);
    if (b.current === true) { items.forEach(x => { if (x !== it && s(x.category) === s(it.category)) x.current = false; }); it.current = true; }
    if (b.current === false) it.current = false;
  }
  await SP.upsertRows([{ collection: 'plans', id: job.id, job_id: job.id, data: { items: list } }], who.email);
  if (b.remove && !it.drive) { try { await OPL().markOff(job.id, [it], who.email); } catch (e) {} }   /* patch ONEPLAN: taken off by a person → never back by itself (the stored file stays) */
  if (b.remove && it.drive) { try { const D = require('./_lib/drivepdf.js').realDeps(), st = Object.assign({ links: {}, archive: [], log: [] }, (await D.getState(job.id)) || {});
    st.archive = arr(st.archive).concat([{ item: it, at, why: 'taken off by ' + s(who.email), dismissed: true }]); await D.putState(job.id, st); } catch (e) {} }   /* patch PLANTAKEOFF: a Drive PDF copy taken off → archived; that version is not copied back */
  if (Array.isArray(b.trades) && !b.remove) { it.trades = b.trades.map(x => s(x).slice(0, 60)).filter(Boolean).slice(0, 8); if (b.kind === 'specs' || b.kind === 'plans') it.category = b.kind === 'specs' ? 'Specs' : (it.category === 'Specs' ? 'Plans' : it.category); }   /* patch PLANREQ-C: re-file a plan / spec by trade */
  job.plans = list.map(x => ({ name: x.name, size: x.size, type: x.type, category: x.category, version: x.version || '', date: x.date || '', current: !!x.current, trades: arr(x.trades).length ? x.trades : undefined, vis: s(x.vis) || undefined }));   /* what the bid site lists · patch BIDFORM: + vis */
  logTo(job, who, (b.remove ? '🗑 Plan removed: ' : b.current ? '⭐ Marked current: ' : '✏️ Plan changed: ') + s(it.name) + (it.version ? ' (' + it.version + ')' : ''));
  await saveJob(job, who);
  return { ok: true };
}

/* scopes per trade — from the estimate / Claude they are cleaned of every price here too; typed ones stay as typed */
async function scope(who, b){
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const BP = L.portalApi();
  job.tradeScopes = arr(b.tradeScopes).filter(x => x && (s(x.trade) || s(x.scope) || arr(x.files).length)).slice(0, 30).map(x => {
    const mode = /^(estimate|claude|xactimate)$/.test(s(x.mode)) ? s(x.mode) : 'manual';
    const old = arr(job.tradeScopes).find(y => y && s(y.id) && s(y.id) === s(x.id));
    /* patch PLANREQ-C: a trade's scope files stay (sent back as they are, or a removal) — only files already on the job / uploaded to the bid site's staff area */
    const files = (Array.isArray(x.files) ? arr(x.files) : arr(old && old.files)).filter(f => /^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(s(f.fileRef)) && s(f.fileRef).indexOf('..') < 0).slice(0, 40)
      .map(f => ({ name: s(f.name).slice(0, 200) || 'scope', size: Number(f.size) || 0, type: s(f.type).slice(0, 120), fileRef: s(f.fileRef), at: s(f.at) || nowIso(), by: s(f.by) || who.email }));
    return { id: s(x.id) || 'ts_' + crypto.randomBytes(4).toString('hex'), trade: s(x.trade).slice(0, 80), scope: (mode === 'manual' ? s(x.scope) : BP._noPrices(x.scope)).slice(0, 20000), mode, files, at: nowIso(), by: who.email };
  });
  logTo(job, who, '📝 Scopes saved: ' + (job.tradeScopes.map(x => x.trade || 'general').join(', ') || 'none'));
  await saveJob(job, who);
  return { ok: true, tradeScopes: job.tradeScopes };
}

/* the e-mail about an addendum / an update: queued on ✅ Approvals, never while paused */
function noticeMail(job, what, o, es){
  const title = s(job.title) || 'GrayCo bid job', link = SP.PORTAL_ORIGIN + '/';
  const tag = [s(job.poNumber), s(job.address)].filter(Boolean).join(' · ');
  if (what === 'addendum') {
    const due = o.dueTo ? (es ? 'Nueva fecha límite: <b>' : 'The bid due date changed to <b>') + SP.esc(o.dueTo) + '</b>' + (o.dueFrom ? (es ? ' (antes ' : ' (was ') + SP.esc(o.dueFrom) + ')' : '') + '.' : '';
    const upd = !!s(o.updatedAt);   /* patch ADDEDIT: an edited addendum says "updated" and asks for a new acknowledgement */
    const subject = (es ? 'Adenda #' : 'Addendum #') + o.num + (upd ? (es ? ' actualizada' : ' updated') : '') + ' — ' + title + (tag ? ' — ' + tag : '') + (o.dueTo ? (es ? ' · fecha límite cambiada' : ' · due date changed') : '');
    const lines = [(upd ? (es ? 'GrayCo actualizó la <b>adenda #' : 'GrayCo updated <b>addendum #') : (es ? 'GrayCo publicó la <b>adenda #' : 'GrayCo posted <b>addendum #')) + o.num + '</b> ' + (es ? 'para ' : 'for ') + '<b>' + SP.esc(title) + '</b>' + (o.title ? ': ' + SP.esc(o.title) : '') + '.',
      due, o.text ? SP.esc(s(o.text).slice(0, 1500)).replace(/\n/g, '<br>') : '', (o = Object.assign({}, o, { files: BFM().forSubs(arr(o.files), 'addendum') })) && arr(o.files).length ?   /* patch BIDFORM: never a bid form's name */ (es ? 'Archivos en el sitio de licitaciones: ' : 'Files on the bid site: ') + arr(o.files).map(f => SP.esc(f.name)).join(', ') : '',
      upd ? (es ? 'Entre al sitio y marque otra vez <b>Acuso recibo de la adenda</b>.' : 'Open the job on the bid site and tap <b>Acknowledge addendum #' + o.num + '</b> again.')
        : es ? 'Entre al sitio y marque <b>Acuso recibo de la adenda</b>.' : 'Open the job on the bid site and tap <b>Acknowledge addendum #' + o.num + '</b>.'];
    return { subject: subject.slice(0, 240), html: SP.mailHtml(es ? 'Adenda #' + o.num : 'Addendum #' + o.num, lines.filter(Boolean), { href: link, label: es ? 'Ver la adenda' : 'See the addendum' }) };
  }
  const subject = (es ? 'Novedad de GrayCo — ' : 'Update from GrayCo — ') + title + (tag ? ' — ' + tag : '');
  return { subject: subject.slice(0, 240), html: SP.mailHtml(es ? 'Novedad sobre ' + title : 'Update on ' + title, [SP.esc(s(o.body).slice(0, 3000)).replace(/\n/g, '<br>'), es ? 'También está en el sitio de licitaciones (Mensajes).' : 'It is on the bid site too (Messages).'], { href: link, label: es ? 'Abrir el sitio' : 'Open the bid site' }) };
}
async function queueNotice(who, job, what, ref, o, to){
  if (!to.length) return { status: 'nobody', n: 0 };
  let paused = true; try { paused = await require('./_lib/pause').isPaused({ fresh: true }); } catch (e) {}
  if (paused) return { status: 'held', why: 'data-entry mode', n: to.length, at: nowIso() };   /* nothing queued while ⏸ is on */
  const id = 'appr_bp_' + s(job.id).slice(-10) + '_' + (what === 'addendum' ? 'a' + ref : s(ref).slice(-8)) + '_' + Date.now().toString(36);
  const en = noticeMail(job, what, o, false), es = noticeMail(job, what, o, true);
  const core = (exports._core || require('./portal.js')._core);
  const ok = await core.queueApproval({ id, kind: 'bp_notice', title: (what === 'addendum' ? 'Addendum #' + ref : 'Update') + ' to ' + to.length + ' sub' + (to.length === 1 ? '' : 's') + ' — ' + s(job.title),
    pid: '', jobName: s(job.title), to: to.length + ' sub' + (to.length === 1 ? '' : 's') + ' (one e-mail each)', subject: en.subject, html: en.html,
    meta: { jobId: job.id, what, ref: String(ref), to: to.map(x => ({ email: x.email, lang: x.lang })), en, es, by: who.email, dueChanged: what === 'addendum' ? !!s(o.dueTo) : /bid due date|bidding is closed/i.test(s(o.body)) } });   /* patch SUBQUIET: for the sub-notice gate */
  return ok ? { status: 'waiting', apprId: id, n: to.length, at: nowIso() } : { status: 'error', why: 'could not reach ✅ Approvals', n: to.length };
}

async function addendum(who, b){
  if (!who.canInvite) return { code: 403, error: 'Only an admin, an estimator or the office posts addenda.' };
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  const text = s(b.text).slice(0, 8000), title = s(b.title).slice(0, 200);
  if (!text && !title && !arr(b.files).length) return { code: 400, error: 'Write what the addendum changes, or attach its files.' };
  const files = arr(b.files).filter(f => f && /^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(s(f.fileRef)) && s(f.fileRef).indexOf('..') < 0)
    .slice(0, 20).map(f => ({ name: s(f.name).slice(0, 200) || 'addendum.pdf', size: Number(f.size) || 0, type: s(f.type).slice(0, 80), fileRef: s(f.fileRef) }));
  const used = arr(job.addenda).map(a => Number(a && a.num) || 0), want = parseInt(b.num, 10);
  const num = want >= 1 && want <= 99 && used.indexOf(want) < 0 ? want : Math.max(0, ...used) + 1;   /* patch SUBFLOW: the number the file says (Addendum #2), else the next */
  const a = { num, date: s(b.date).slice(0, 10) || nowIso().slice(0, 10), title, text, files, publishedAt: nowIso(), by: who.email };
  const nd = s(b.newDue).slice(0, 10);
  if (nd && /^\d{4}-\d{2}-\d{2}$/.test(nd) && nd !== s(job.bidDueDate)) { a.dueFrom = s(job.bidDueDate) + (s(job.bidDueTime) ? ' ' + s(job.bidDueTime) : ''); job.bidDueDate = nd; job.dueSetAt = nowIso(); job.dueSetBy = who.email; delete job.dueSetVia; if (s(b.newDueTime)) job.bidDueTime = s(b.newDueTime).slice(0, 5); a.dueTo = nd + (s(job.bidDueTime) ? ' ' + s(job.bidDueTime) : ''); }
  const to = b.notify === false ? [] : await audience(job);
  a.notice = await queueNotice(who, job, 'addendum', num, a, to);
  if (a.dueTo && to.length) delete job.dueNotify;   /* patch BIDDUE: the addendum notice carries the new date */
  job.addenda = arr(job.addenda).concat([a]);
  logTo(job, who, '📎 Addendum #' + num + ' posted' + (a.dueTo ? ' — bid due changed to ' + a.dueTo : '') + ' · e-mail: ' + a.notice.status + (a.notice.n ? ' (' + a.notice.n + ')' : ''));
  await saveJob(job, who);
  return { ok: true, num, notice: a.notice, due: job.bidDueDate };
}

/* patch ADDEDIT (owner 11/23: "I need to be able to edit an addendum there too"): ✎ Edit a posted addendum — the bid site's Addenda card
   (admin) and the CRM's 📂 Manage → 📎 Addenda. The same people who post one (an admin, an estimator, the office). Title, date, what changed,
   files (add / take off) and the bid due date change. Every edit keeps the addendum as it was in its history (who, when, the old text and
   files) — archived, never purged: a file taken off stays in the history and in storage. A due-date change moves the job's bid due date.
   The addendum's updatedAt asks every sub who acknowledged it before to acknowledge it again ("Updated <date>"). The e-mail to the subs
   about the update is off unless ticked (notify: true) and then the posting rule: it waits on ✅ Approvals, held in ⏸ data-entry mode. */
const ADD_KEEP = ['num', 'date', 'title', 'text', 'files', 'dueFrom', 'dueTo', 'publishedAt', 'by', 'notice', 'updatedAt', 'updatedBy'];
async function addendumEdit(who, b){
  if (!who.canInvite) return { code: 403, error: 'Only an admin, an estimator or the office edits addenda.' };
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  const list = arr(job.addenda).slice(), i = list.findIndex(x => x && x.publishedAt && String(x.num) === String(b.num));
  if (i < 0) return { code: 404, error: 'No such addendum.' };
  const old = list[i], a = Object.assign({}, old), at = nowIso(), changed = [];
  if (b.title !== undefined) a.title = s(b.title).slice(0, 200);
  if (b.text !== undefined) a.text = s(b.text).slice(0, 8000);
  if (b.date !== undefined) a.date = validDay(b.date) || s(old.date);
  if (Array.isArray(b.files)) {
    const had = {}; arr(old.files).forEach(f => { if (f) had[s(f.fileRef) || 'n:' + s(f.name)] = f; });
    a.files = b.files.filter(Boolean).slice(0, 20).map(f => {
      const k = s(f.fileRef) || 'n:' + s(f.name); if (had[k]) return had[k];   /* a file it already had: kept as it was */
      return /^staff\/[A-Za-z0-9._\/-]{3,300}$/.test(s(f.fileRef)) && s(f.fileRef).indexOf('..') < 0 ? { name: s(f.name).slice(0, 200) || 'addendum.pdf', size: Number(f.size) || 0, type: s(f.type).slice(0, 80), fileRef: s(f.fileRef) } : null;
    }).filter(Boolean);
  }
  if (!s(a.text) && !s(a.title) && !arr(a.files).length) return { code: 400, error: 'Write what the addendum changes, or attach its files.' };
  if (s(a.title) !== s(old.title)) changed.push('title');
  if (s(a.date) !== s(old.date)) changed.push('date');
  if (s(a.text) !== s(old.text)) changed.push('what changed');
  const fk = l => arr(l).map(f => s(f && (f.fileRef || f.name))).join('|');
  if (fk(a.files) !== fk(old.files)) {
    const gone = arr(old.files).filter(f => !arr(a.files).some(x => x === f)), added = arr(a.files).filter(f => !arr(old.files).some(x => x === f));
    changed.push('files' + (added.length ? ' +' + added.map(f => s(f.name)).join(', +') : '') + (gone.length ? ' −' + gone.map(f => s(f.name)).join(', −') : ''));
  }
  const nd = validDay(b.newDue), ntm = /^\d{2}:\d{2}$/.test(s(b.newDueTime)) ? s(b.newDueTime) : '';
  if (s(b.newDue) && !nd) return { code: 400, error: 'The new bid due date is not a date.' };
  let dueMoved = false;
  if (nd) {
    const from = dueText(validDay(job.bidDueDate), s(job.bidDueTime)), tm = ntm || s(job.bidDueTime), to = dueText(nd, tm);
    if (to !== from || (s(a.dueTo) && s(a.dueTo) !== to)) {
      if (!s(a.dueTo)) a.dueFrom = from === 'no due date' ? '' : from;   /* the date before the addendum moved it (kept from the first change) */
      a.dueTo = to;
      if (to !== from) { job.bidDueDate = nd; job.bidDueTime = tm; job.dueSetAt = at; job.dueSetBy = who.email; delete job.dueSetVia; dueMoved = true; }
      changed.push('bid due → ' + to);
    }
  }
  if (!changed.length) return { ok: true, num: a.num, unchanged: true, due: job.bidDueDate };
  const snap = {}; ADD_KEEP.forEach(k => { if (old[k] !== undefined) snap[k] = old[k]; });
  a.history = arr(old.history).concat([Object.assign(snap, { replacedAt: at, replacedBy: who.email, replacedByName: s(who.name), changed })]).slice(-50);
  a.updatedAt = at; a.updatedBy = who.email; a.edits = (Number(old.edits) || 0) + 1;
  if (b.notify === true) a.notice = await queueNotice(who, job, 'addendum', a.num, a, await audience(job));
  list[i] = a; job.addenda = list;
  /* patch BIDREMIND2: a due date moved by the edit with "E-mail the subs" NOT ticked → the same automatic update as ✎ Edit Job Details and
     📂 Manage → 📝 Details ("Bid due date changed to …": on the bid site at once, its e-mail waits on ✅ Approvals, held in ⏸) — never silent */
  let dueNotice = null;
  if (dueMoved) delete job.dueNotify;   /* patch BIDDUE: told below (or by the addendum e-mail) */
  if (dueMoved && b.notify !== true) dueNotice = await subNotice(who, job, 'Bid due date changed to ' + dueText(job.bidDueDate, job.bidDueTime) + ' (addendum #' + a.num + ' was updated).');
  logTo(job, who, '✎ Addendum #' + a.num + ' edited: ' + changed.join(' · ') + (dueMoved ? ' — the job\'s bid due date is now ' + dueText(job.bidDueDate, job.bidDueTime) : '') + ' · e-mail: ' + (b.notify === true ? a.notice.status + (a.notice.n ? ' (' + a.notice.n + ')' : '') : 'not sent'));
  await saveJob(job, who);
  return { ok: true, num: a.num, changed, notice: b.notify === true ? a.notice : { status: 'not sent', n: 0 }, dueNotice, due: job.bidDueDate, dueTime: job.bidDueTime, updatedAt: at };
}

async function post(who, b){
  if (!who.canInvite) return { code: 403, error: 'Only an admin, an estimator or the office posts updates.' };
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  const body = s(b.body).slice(0, 5000); if (!body) return { code: 400, error: 'Write the update.' };
  const tg = b.target || {}, kind = /^(all|trade|sub)$/.test(s(tg.kind)) ? s(tg.kind) : 'all';
  let aud = await audience(job);
  if (kind === 'trade') aud = aud.filter(x => inTrade(x, tg.trade));
  if (kind === 'sub') aud = aud.filter(x => x.email === low(tg.email));
  if (!aud.length) return { code: 400, error: kind === 'sub' ? 'That sub is not invited to this job.' : 'No invited sub ' + (kind === 'trade' ? 'in ' + s(tg.trade) : 'on this job') + ' yet.' };
  const id = 'bpu_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), at = nowIso();
  const sender = { senderId: 'st_' + who.email.split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40), senderName: s(who.name) || 'GrayCo', senderCompany: 'GrayCo Construction Services', senderRole: 'admin' };
  const rows = aud.filter(x => x.userId).map((x, i) => SP.rowFor('messages', Object.assign({ id: id + '_' + i, jobId: job.id, recipientSubId: x.userId, body, at, readBy: [], kind: 'update', postId: id }, sender)));
  if (rows.length) await SP.upsertRows(rows, who.email);   /* on the bid site (Messages), no e-mail from here */
  const p = { id, at, by: who.email, body, target: { kind, trade: s(tg.trade), email: low(tg.email) }, n: aud.length, inPortal: rows.length };
  p.notice = b.email ? await queueNotice(who, job, 'post', id, p, aud) : { status: 'portal only', n: 0 };
  job.posts = arr(job.posts).concat([p]).slice(-200);
  logTo(job, who, '📣 Update to ' + (kind === 'all' ? 'all invited subs' : kind === 'trade' ? 'the ' + s(tg.trade) + ' subs' : low(tg.email)) + ' (' + aud.length + ') · e-mail: ' + p.notice.status);
  await saveJob(job, who);
  return { ok: true, id, n: aud.length, inPortal: rows.length, notice: p.notice };
}

/* patch PLANREQ-T / PLANREQ-D (owner 11/12: "need to put what trades we are bidding on some places"; "also need to edit when bid is due"):
   📂 Manage's ✏️ Trades and ✏️ Bid due (the bids-site admin page saves its due date through subportal.js, which calls dueChanged too).
     trades → tradesSought + one trade-scope box per trade (a box with a scope or files is kept even when its trade is taken off);
     due / dueTime → the bid due date ("" = No due date — only on a private job: a public one needs a date, the 📢 rule).
   A changed due date on a job subs can see: 🗂 Activity, and an automatic 📣 Update "Bid due date changed to …" — on the bid site at once
   (Messages / Updates from GrayCo), the e-mail queued on ✅ Approvals like any update (held while ⏸ data-entry mode is on).
   Who: an admin, an estimator, the office, or the job's poster / PM (the Put on bid portal rule). */
/* patch PLANREQ-E (owner 11/12: "need Manage and Actions to have more ways to edit and add info to the bid portal"): 📂 Manage → 📝 Details edits
   the whole bid job in place — title, site address, the owner / GC we bid to (shown to subs only when ticked), project type, bid due, site walk /
   pre-bid meeting (date, time, place, RSVP list — staff only), questions deadline, start date + duration, bid instructions, requirements (bond,
   prevailing wage / Davis-Bacon, certified payroll, COI limits GL / WC / auto, licenses, MBE / WBE), alternates, unit prices, the bid form's
   line items per trade (a sub fills them in when bidding), the PM / estimator contacts subs see, internal notes (never to a sub), trades, the
   CRM lead. Every change → 🗂 Activity; what matters to subs (due, walk, questions deadline, start, instructions, requirements, alternates,
   unit prices, bid form) on a job they can see → one automatic 📣 Update (bid site at once; e-mail on ✅ Approvals, held in ⏸).
   ⏸ Close bidding (op bidding): no new bids or changes, the job stays visible; 📋 Duplicate (op duplicate): a copy as a new 🔒 private job
   (details, trades, scopes, plans, links — no subs, invites, bids, questions). */
function dueText(d, tm){ return d ? d + (tm ? ' ' + tm : '') : 'no due date'; }
const PTYPES = ['commercial', 'multifamily', 'residential', 'insurance'];
const REQ_KEYS = ['bond', 'prevailingWage', 'certifiedPayroll', 'coi', 'licenses', 'mbeWbe'];
function cleanList(v, n, len){ return arr([]).concat(Array.isArray(v) ? v : s(v).split(/\n/)).map(x => s(typeof x === 'object' && x ? x.text || x.name : x).slice(0, len || 300)).filter(Boolean).slice(0, n || 30); }
function reqText(r){ r = r || {}; const l = [];
  if (r.bond) l.push('bond'); if (r.prevailingWage) l.push('prevailing wage / Davis-Bacon'); if (r.certifiedPayroll) l.push('certified payroll');
  if (r.coi) l.push('COI' + ([r.coiGl ? 'GL ' + r.coiGl : '', r.coiWc ? 'WC ' + r.coiWc : '', r.coiAuto ? 'auto ' + r.coiAuto : ''].filter(Boolean).length ? ' (' + [r.coiGl ? 'GL ' + r.coiGl : '', r.coiWc ? 'WC ' + r.coiWc : '', r.coiAuto ? 'auto ' + r.coiAuto : ''].filter(Boolean).join(', ') + ')' : ''));
  if (r.licenses) l.push('licenses' + (r.licensesText ? ': ' + r.licensesText : '')); if (r.mbeWbe) l.push('MBE / WBE' + (r.mbeWbeText ? ': ' + r.mbeWbeText : '')); return l.join(', '); }
/* an automatic update to the subs who can see the job (on the bid site at once; the e-mail waits on ✅ Approvals, held in ⏸) */
async function subNotice(who, job, body){
  if (job.draft === true || low(job.status) === 'draft' || GONE.test(s(job.status))) return { status: 'not posted' };
  const aud = await audience(job);
  if (!aud.length) return { status: 'nobody', n: 0 };
  const id = 'bpu_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), at = nowIso();
  const sender = { senderId: 'st_' + s(who.email).split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40), senderName: s(who.name) || 'GrayCo', senderCompany: 'GrayCo Construction Services', senderRole: 'admin' };
  const rows = aud.filter(x => x.userId).map((x, i) => SP.rowFor('messages', Object.assign({ id: id + '_' + i, jobId: job.id, recipientSubId: x.userId, body, at, readBy: [], kind: 'update', postId: id }, sender)));
  if (rows.length) await SP.upsertRows(rows, who.email);
  const p = { id, at, by: who.email, body, target: { kind: 'all', trade: '', email: '' }, n: aud.length, inPortal: rows.length, auto: 'details' };
  p.notice = await queueNotice(who, job, 'post', id, p, aud);
  job.posts = arr(job.posts).concat([p]).slice(-200);
  return p.notice;
}
/* patch BIDDUE (owner 12/2: "i changed bid date to 12/4 and on here its still 12/2"): the bid date a person set on the CRM lead reaches the
   bid site job (bidDueDate / bidDueTime — the list card, the job header and the late-bid cutoff all read it). The newest date wins, a person's
   date is never undone by an automatic one, the PLANREQ-F gap to our bid due is kept (_lib/bid-duesync.js). Subs are NOT told: the job gets
   dueNotify and 📂 Manage offers "🔔 Notify bidders of new date". b: { jobId, due: 'YYYY-MM-DD[THH:MM]', at (when it was changed in the CRM),
   leadId | inboxId (the job must be that lead's), auto (an automatic Lead Inbox date) } */
async function crmDue(who, b){
  const DS = require('./_lib/bid-duesync.js');
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM changes a bid job.' };
  const mine = (s(b.leadId) && s(job.crmLeadId) === s(b.leadId)) || (s(b.inboxId) && job.leadInbox && s(job.leadInbox.id) === s(b.inboxId));
  if (!mine) return { code: 409, error: 'That bid job is not this lead\'s.' };
  const p = DS.plan(job, { due: b.due, at: b.at, auto: b.auto === true });
  if (!p) return { ok: true, jobId: job.id, unchanged: true, due: s(job.bidDueDate), dueTime: s(job.bidDueTime) };
  DS.apply(job, p, { at: b.at, by: who.email, auto: b.auto === true, now: nowIso() });
  if (p.moved) logTo(job, who, '⏰ Bid due ' + p.from + ' → ' + p.to + ' (the CRM lead\'s bid date' + (b.auto === true ? ', from the Lead Inbox' : '') + ') · subs not told — 🔔 Notify bidders of new date');
  await saveJob(job, who);
  return { ok: true, jobId: job.id, moved: p.moved, due: s(job.bidDueDate), dueTime: s(job.bidDueTime), ourDue: s(job.ourDue), ourDueTime: s(job.ourDueTime), notify: !!job.dueNotify };
}
async function dueNotify(who, b){
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM tells the bidders.' };
  const n = job.dueNotify; if (!n) return { ok: true, jobId: job.id, already: true };
  const to = dueText(validDay(job.bidDueDate), s(job.bidDueTime));
  const notice = await subNotice(who, job, (validDay(job.bidDueDate) ? 'Bid due date changed to ' + to : 'The bid due date was taken off (no due date for now)') + (s(n.from) && s(n.from) !== to ? ' (was ' + s(n.from) + ').' : '.'));
  delete job.dueNotify;
  logTo(job, who, '🔔 Bidders told of the new bid due date ' + to + ' · ' + s(notice && notice.status));
  await saveJob(job, who);
  return { ok: true, jobId: job.id, notice };
}
async function dueChanged(who, job, from){   /* the bid site's own due-date save (subportal.js) */
  const to = dueText(validDay(job.bidDueDate), s(job.bidDueTime));
  if (to === from) return null;
  logTo(job, who, '⏰ Bid due changed: ' + from + ' → ' + to);
  return subNotice(who, job, (validDay(job.bidDueDate) ? 'Bid due date changed to ' + to : 'The bid due date was taken off (no due date for now)') + ' (was ' + from + ').');
}
async function details(who, b){
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  const asgBefore = Object.assign({}, job, { contacts: Object.assign({}, job.contacts || {}) });   /* patch ASSIGNNOTE */
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM changes a bid job.' };
  const out = { ok: true, jobId: job.id }, log = [], subs = [];
  const set = (k, v, label, forSubs, show) => { const was = JSON.stringify(job[k] === undefined ? '' : job[k]); if (was === JSON.stringify(v)) return; job[k] = v; log.push(label); if (forSubs) subs.push(show || label); };
  if (b.title !== undefined) { const t = s(b.title).slice(0, 200); if (!t) return { code: 400, error: 'Give the job a title.' }; if (s(job.title) !== t) { job.titleSetAt = nowIso(); job.titleSetBy = who.email; delete job.titleSetVia; } set('title', t, 'title'); }   /* patch BIDDUE: the CRM job follows */
  if (b.address !== undefined) set('address', s(b.address).slice(0, 240), 'site address', true, 'Site address: ' + s(b.address).slice(0, 240));
  if (b.ownerGc !== undefined) set('ownerGc', s(b.ownerGc).slice(0, 200), 'owner / GC');
  if (b.showOwnerGc !== undefined) set('showOwnerGc', b.showOwnerGc === true, 'owner / GC shown to subs: ' + (b.showOwnerGc === true ? 'yes' : 'no'));
  if (b.projectType !== undefined) set('projectType', PTYPES.indexOf(s(b.projectType)) > -1 ? s(b.projectType) : '', 'project type');
  if (b.siteWalk !== undefined) { const w = b.siteWalk || {}; const v = { date: validDay(w.date), time: /^\d{2}:\d{2}$/.test(s(w.time)) ? s(w.time) : '', location: s(w.location).slice(0, 240), rsvp: cleanList(w.rsvp, 60, 120), mandatory: w.mandatory === true };
    const pub = x => JSON.stringify([x && x.date, x && x.time, x && x.location, x && x.mandatory]);
    if (pub(job.siteWalk) !== pub(v)) subs.push(v.date ? 'Site walk / pre-bid meeting: ' + v.date + (v.time ? ' ' + v.time : '') + (v.location ? ' at ' + v.location : '') + (v.mandatory ? ' (mandatory)' : '') : 'The site walk was taken off');
    if (JSON.stringify(job.siteWalk || null) !== JSON.stringify(v)) { job.siteWalk = v; log.push('site walk'); } }
  if (b.questionsDue !== undefined) set('questionsDue', validDay(b.questionsDue), 'questions deadline', true, 'Questions due by ' + (validDay(b.questionsDue) || '— (no deadline)'));
  if (b.startDate !== undefined) set('startDate', validDay(b.startDate), 'start date', true, 'Expected start: ' + (validDay(b.startDate) || 'not set'));
  if (b.duration !== undefined) set('duration', s(b.duration).slice(0, 80), 'duration', true, 'Duration: ' + s(b.duration).slice(0, 80));
  if (b.bidInstructions !== undefined) set('bidInstructions', s(b.bidInstructions).slice(0, 8000), 'bid instructions', true, 'Bid instructions were updated');
  if (b.requirements !== undefined) { const r = b.requirements || {}, v = {}; REQ_KEYS.forEach(k => { v[k] = r[k] === true; });
    ['coiGl', 'coiWc', 'coiAuto', 'licensesText', 'mbeWbeText'].forEach(k => { v[k] = s(r[k]).slice(0, 120); }); set('requirements', v, 'requirements', true, 'Requirements: ' + (reqText(v) || 'none')); }
  if (b.alternates !== undefined) { const v = cleanList(b.alternates, 30, 300); set('alternates', v, 'alternates', true, 'Alternates: ' + (v.join('; ') || 'none')); }
  if (b.unitPrices !== undefined) { const v = cleanList(b.unitPrices, 40, 200); set('unitPrices', v, 'unit prices', true, 'Unit prices requested: ' + (v.join('; ') || 'none')); }
  if (b.bidForm !== undefined) { const v = arr(b.bidForm).filter(x => s(x.item)).slice(0, 80).map(x => ({ id: s(x.id) || 'bf_' + crypto.randomBytes(3).toString('hex'), trade: s(x.trade).slice(0, 60), item: s(x.item).slice(0, 200), unit: s(x.unit).slice(0, 30) }));
    set('bidForm', v, 'bid form', true, 'The bid form now has ' + v.length + ' line item' + (v.length === 1 ? '' : 's')); }
  if (b.contacts !== undefined) { const c = b.contacts || {}, v = {}; ['pmName', 'pmPhone', 'pmEmail', 'estName', 'estPhone', 'estEmail'].forEach(k => { v[k] = s(c[k]).slice(0, 120); }); set('contacts', v, 'contacts shown to subs'); }
  if (b.internalNotes !== undefined) set('internalNotes', s(b.internalNotes).slice(0, 8000), 'internal notes');
  if (b.crmLeadId !== undefined) set('crmLeadId', s(b.crmLeadId).slice(0, 120), 'CRM lead');
  if (b.ourDue !== undefined) { const od = validDay(b.ourDue); if (s(b.ourDue) && !od) return { code: 400, error: 'Our bid due date is not a date.' };   /* patch PLANREQ-F: staff only — never posted to subs */
    set('ourDue', od, 'our bid due ' + (od || 'none')); set('ourDueTime', od && /^\d{2}:\d{2}$/.test(s(b.ourDueTime)) ? s(b.ourDueTime) : '', 'our bid due time'); out.ourDue = job.ourDue; out.ourDueTime = job.ourDueTime; }
  if (Array.isArray(b.trades)) {
    const trades = Array.from(new Set(b.trades.map(x => s(x).slice(0, 60)).filter(Boolean))).slice(0, 30);
    const keep = arr(job.tradeScopes), byT = {}; keep.forEach(x => { if (x && s(x.trade)) byT[low(x.trade)] = x; });
    job.tradeScopes = trades.map(tr => byT[low(tr)] || { id: 'ts_' + crypto.randomBytes(4).toString('hex'), trade: tr, scope: '', files: [] })
      .concat(keep.filter(x => x && !trades.some(tr => low(tr) === low(x.trade)) && (s(x.scope) || arr(x.files).length || x.closed === true)));   /* patch TRADEEDIT: + a trade closed for new bids stays */
    if (s(job.tradesSought) !== trades.join(', ') || job.tradesPicked !== true) { job.tradesSought = trades.join(', '); job.tradesPicked = true; log.push('trades: ' + (job.tradesSought || 'none')); }   /* patch PLANREQ-H: picked by a person */
    out.trades = trades;
  }
  if (b.due !== undefined) {
    const d = validDay(b.due); if (s(b.due) && !d) return { code: 400, error: 'The bid due date is not a date.' };
    if (!d && s(job.visibility) === 'public' && !(job.draft === true)) return { code: 400, error: 'A public bid job needs a bid due date — make it private first to have no due date.' };
    const from = dueText(validDay(job.bidDueDate), s(job.bidDueTime));
    job.bidDueDate = d; job.bidDueTime = d ? (/^\d{2}:\d{2}$/.test(s(b.dueTime)) ? s(b.dueTime) : (b.dueTime === '' ? '' : s(job.bidDueTime))) : '';
    const to = dueText(job.bidDueDate, job.bidDueTime);
    if (to !== from) { job.dueSetAt = nowIso(); job.dueSetBy = who.email; delete job.dueSetVia;   /* patch BIDREMIND2: a person set it (the Lead Inbox re-sync keeps it) */
      delete job.dueNotify;   /* patch BIDDUE: this change tells the subs itself */
      log.push('⏰ bid due ' + from + ' → ' + to); subs.unshift(d ? 'Bid due date changed to ' + to + ' (was ' + from + ')' : 'The bid due date was taken off (was ' + from + ')'); }
    out.due = job.bidDueDate; out.dueTime = job.bidDueTime;
  }
  if (log.length) logTo(job, who, '📝 Details changed: ' + log.join(' · '));
  if (subs.length) out.notice = await subNotice(who, job, 'GrayCo updated this bid job:\n• ' + subs.join('\n• '));
  await saveJob(job, who);
  if (b.contacts !== undefined) { try { await JASG().bidJob(asgBefore, job, who, JASG_OPTS); } catch (e) {} }   /* patch ASSIGNNOTE: the PM / estimator named in the contacts */
  out.changed = log;
  return out;
}
/* patch PLANREQ-I (owner 11/12: "the all-subs scope should be here with the plans, and the separate by-trade scopes go to Scopes"): a scope
   file already saved with the plans that is for ONE trade (its name / kind says so: Hamlets_Scope_01_Sitework.docx → Sitework) moves to that
   trade's scope (the trade is added to the job when a person picked its trades; the box shows either way) and leaves the plans list; a scope
   for every sub stays with the plans as "Scope — all subs". Run once when 📂 Manage opens (op resort). */
function resortable(items){
  const G = require('./_lib/tradeguess.js');
  return arr(items).map(f => { const g = G.guess(s(f.name), ''), isScope = /^scope/i.test(s(f.category)) || f.kind === 'scope' || g.kind === 'scope';
    return { f, isScope, trades: isScope ? (arr(f.trades).length && f.kind === 'scope' ? f.trades : g.trades) : [] }; });
}
function resortCount(items){ return resortable(items).filter(x => x.isScope && (x.trades.length || s(x.f.category) !== 'Scope — all subs')).length; }
async function resort(who, b){
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM changes a bid job.' };
  const items = await SP.plansOf(job.id), keep = [], moved = [], relabeled = [];
  resortable(items).forEach(x => {
    if (x.isScope && x.trades.length) { moved.push(x); return; }
    if (x.isScope && s(x.f.category) !== 'Scope — all subs') { x.f.category = 'Scope — all subs'; x.f.kind = 'scope'; relabeled.push(x.f.name); }
    keep.push(x.f);
  });
  if (!moved.length && !relabeled.length) return { ok: true, moved: [], relabeled: [] };
  const picked = tradesPicked(job), sought = tradeSplit(job.tradesSought);
  job.tradeScopes = arr(job.tradeScopes);
  moved.forEach(x => x.trades.forEach(tr => {
    let ts = job.tradeScopes.find(y => low(y.trade) === low(tr)); if (!ts) { ts = { id: 'ts_' + crypto.randomBytes(4).toString('hex'), trade: tr, scope: '', files: [] }; job.tradeScopes.push(ts); }
    ts.files = arr(ts.files); if (!ts.files.some(f => f.fileRef === x.f.fileRef)) ts.files.push({ name: s(x.f.name), size: x.f.size || 0, type: s(x.f.type), fileRef: s(x.f.fileRef), at: s(x.f.at) || nowIso(), by: s(x.f.by) || who.email });
    if (picked && !sought.some(t => low(t) === low(tr))) sought.push(tr);
  }));
  if (picked) job.tradesSought = sought.join(', ');
  job.plans = keep.map(x => ({ name: x.name, size: x.size, type: x.type, category: x.category, version: x.version || '', date: x.date || '', current: !!x.current, trades: arr(x.trades).length ? x.trades : undefined, vis: s(x.vis) || undefined }));   /* patch BIDFORM: + vis */
  await SP.upsertRows([{ collection: 'plans', id: job.id, job_id: job.id, data: { items: keep } }], who.email);
  logTo(job, who, '📝 Sorted: ' + moved.map(x => s(x.f.name) + ' → ' + x.trades.join(', ') + ' scope').concat(relabeled.map(n => n + ' → Scope — all subs')).join(' · '));
  await saveJob(job, who);
  return { ok: true, moved: moved.map(x => ({ name: s(x.f.name), trades: x.trades })), relabeled };
}
async function bidding(who, b){   /* ⏸ Close bidding / ▶ Reopen: no new bids or changes; the job stays visible */
  const job = await jobRow(b.jobId); if (!job || GONE.test(s(job.status))) return { code: 404, error: 'No such bid job.' };
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM closes bidding.' };
  const close = b.close === true;
  if (!!job.biddingClosed === close) return { ok: true, biddingClosed: close, same: true };
  job.biddingClosed = close; job.biddingClosedAt = close ? nowIso() : ''; job.biddingClosedBy = close ? who.email : '';
  logTo(job, who, close ? '⏸ Bidding closed (no new bids; the job stays visible)' : '▶ Bidding reopened');
  const notice = await subNotice(who, job, close ? 'Bidding is closed on this job — GrayCo is no longer taking new bids or changes. Thank you to everyone who bid.' : 'Bidding is open again on this job.');
  await saveJob(job, who);
  return { ok: true, biddingClosed: close, notice };
}
async function duplicate(who, b){   /* 📋 a copy as a new private job: the details, trades, scopes, plans and links — never subs, invites, bids or questions */
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  if (!who.canInvite && !(await posterRole(who, {}, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM copies a bid job.' };
  { const g = await openGate(who, job); if (g) return g; }   /* patch BPREADY */
  const at = nowIso(), id = 'j_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const copy = JSON.parse(JSON.stringify(job));
  ['log', 'posts', 'addenda', 'archivedAt', 'archivedBy', 'archivedReason', 'archivedFrom', 'publishedAt', 'publishedBy', 'madePublicAt', 'biddingClosed', 'biddingClosedAt', 'biddingClosedBy', 'awardedAt', 'leadInbox', 'crmFileRefs'].forEach(k => { delete copy[k]; });
  Object.assign(copy, { id, title: s(b.title).slice(0, 200) || 'Copy of ' + s(job.title), status: 'open', visibility: 'private', draft: false, createdAt: at, createdBy: 'crm-copy', createdByName: s(who.name) || who.email,
    postedAt: at, postedBy: who.email, postedByName: s(who.name) || who.email, openedPrivateAt: at, openedBy: who.email, copiedFrom: job.id, updatedAt: at });
  logTo(copy, who, '📋 Copied from "' + s(job.title) + '" (🔒 private — no subs invited yet)');
  const rows = [SP.rowFor('jobs', copy)], pl = await SP.plansOf(job.id).catch(() => []);
  if (pl.length) rows.push({ collection: 'plans', id, job_id: id, data: { items: pl } });
  await SP.upsertRows(rows, who.email);
  const src = await jobRow(job.id); if (src) { logTo(src, who, '📋 Copied to a new job "' + copy.title + '"'); await saveJob(src, who); }
  return { ok: true, jobId: id, title: copy.title };
}

/* ── patch SUBFLOW (owner 11/23: "when a sub requests anything or messages on bid or sub portal directed towards PM or estimator they should
   get notification and be able to answer on their app or CRM"): ↩ Reply from the job's 💬 Messages (desk and GrayCo Field) — the post the
   bid site / sub portal wrote (m.sf, a plan request's m.planReqId, a sub portal thread's subId) answers the sub where they asked:
     question → the bid-site Q&A (privately, or to all bidders: its e-mail still waits on ✅ Approvals)   · planreq → ↩ Reply (op planreq)
     message  → the CRM job's sub thread when the sub is linked to a CRM sub and the job to a CRM job (both sites show it), else a bid-site
                message to that sub (the bid site, and the sub portal's 📋 Jobs to bid)
     portal   → that sub's thread on the CRM job (portal.grayco-cs.com; s-send)
   The team sees "↩ <name> answered <sub>: …" in the same thread (nobody is notified by it). Who may: an admin, an estimator, the office,
   the job's PM / poster, or a person the item was sent to (a sub portal thread: any GrayCo staff, as 🔨 Subs → 💬 Messages). */
async function canAnswer(who, job){
  if (who.canInvite || (await posterRole(who, {}, job || {}))) return true;
  if (!job) return false;
  try { return (await SP.planReqContacts(job)).some(c => c.email === low(who.email)); } catch (e) { return false; }
}
function PAXC(){ return require('./portal-access.js')._core; }
async function subReply(who, b, o){
  const kind = s(b.kind), id = s(b.id), text = s(b.text).slice(0, 4000), pid = s(b.pid).slice(0, 120);
  if (!text) return { code: 400, error: 'Write the answer.' };
  const me = s(who.name) || who.email;
  let r = null, sub = s(b.company), note = '';
  if (kind === 'question') {
    r = await answer(who, { id, answer: text, publish: b.publish === true }); if (r.code) return r;
    const q = r.question || {}; sub = s(q.userCompany) || sub; note = b.publish === true ? ' (to all bidders)' : ' (privately)';
  } else if (kind === 'planreq') {
    try { r = await planreq(who, { id, act: 'reply', text }); } catch (e) { return { code: e.status || 500, error: e.message }; }
    if (r.code) return r; sub = s(r.request && r.request.company) || sub;
  } else if (kind === 'message') {
    const mr = await SP.getRow('messages', id); if (!mr) return { code: 404, error: 'No such message.' };
    const m = mr.data || {}, job = await jobRow(m.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
    if (!(await canAnswer(who, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM answers a sub on a bid job.' };
    const ur = await SP.getRow('users', s(m.senderId)), prof = ur && ur.data; if (!prof) return { code: 404, error: 'That sub has no bid-site account any more.' };
    sub = s(m.senderCompany) || s(prof.company);
    const crmSub = s(job.crmProjectId) ? await SP.crmSubFor(prof) : null;
    if (crmSub) await PAXC().msgInsert(s(job.crmProjectId), 's:' + s(crmSub.id), 'gc', me, text, []);   /* both sites show the CRM sub thread */
    else await SP.saveCollection({ isAdmin: true, email: who.email, profile: { name: me } }, 'messages', [{ id: 'm_' + crypto.randomBytes(6).toString('hex'), jobId: s(m.jobId), recipientSubId: s(m.senderId),
      senderId: 'st_' + who.email.split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40), senderName: me, senderCompany: 'GrayCo Construction Services', senderRole: 'admin', body: text, at: nowIso(), readBy: [], replyTo: id }], [], who.desk ? { desk: who.desk } : {});
    try { await SP.bidask().replied(s(m.senderId), s(m.jobId), who.email); } catch (e) {}   /* BIDASK: its To-Do is done */
    r = { ok: true, via: crmSub ? 'crm-thread' : 'bid-site' };
    /* patch MAILOPEN: who answered this message, for the page behind the e-mail's button (o.rid = that page's own number for this tap) */
    try { const rid = s(o && o.rid) || 'mo_' + crypto.randomBytes(9).toString('hex'); await SP.upsertRows([{ collection: 'mailopen', id: rid, job_id: s(job.id), user_id: null, data: { id: rid, msgId: id, jobId: s(job.id), by: who.email, byName: me, text, at: nowIso() } }], who.email); } catch (e) {}
  } else if (kind === 'portal') {
    const subId = s(b.subId); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(subId) || !/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { code: 400, error: 'Bad request.' };
    await PAXC().msgInsert(pid, 's:' + subId, 'gc', me, text, []);
    r = { ok: true, via: 'portal' };
  } else return { code: 400, error: 'This one is answered in 🏗 Bid portal (📨 Bids) or ✅ Approvals.' };
  if (pid && /^[A-Za-z0-9_.:-]{1,120}$/.test(pid)) {   /* the team sees the answer in the same thread (nobody is told) */
    const id2 = 'M_SFR_' + crypto.randomBytes(6).toString('hex');
    let d = {}; try { d = await crmLists(); } catch (e) {}
    const u = arr(d.users).find(x => x && low(x.email) === low(who.email));
    const post = { id: id2, pid, authorId: s(u && u.id) || who.email, authorName: s(u && u.name) || me, authorEmail: low(who.email), text: '↩ Answered ' + (sub || 'the sub') + note + ': ' + text, tags: [], mentions: [], notify: [], at: nowIso(), source: 'bidsite-reply', sfReplyTo: s(b.msgId) };
    try { await SP.kvListUpd('gc_job_messages', l => l.some(x => x && x.id === id2) ? null : { list: l.concat([post]), check: l2 => l2.some(x => x && x.id === id2) }); } catch (e) {}
    r.posted = id2; r.post = post;
  }
  return r;
}
/* a sub's question: answer privately, or publish the answer to every bidder (its e-mail waits on approval, as before) */
async function answer(who, b, o){   /* patch MAILOPEN: o.approve = the person who sends it to every bidder may approve it, and their tap is the approval (one save, one e-mail to each) */
  const q = await SP.getRow('questions', s(b.id)); if (!q) return { code: 404, error: 'No such question.' };
  if (!(await canAnswer(who, await jobRow(q.data.jobId)))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM answers bid questions.' };   /* patch BIDPOST: + the poster / PM · patch SUBFLOW: + whoever it was sent to */
  const pub = b.publish === true;
  const r = await SP.saveCollection({ isAdmin: true, email: who.email, profile: { name: s(who.name) || who.email } }, 'questions',
    [Object.assign({ id: q.data.id, answer: s(b.answer).slice(0, 8000), visibility: pub ? 'public' : 'private' }, pub && o && o.approve === true && s(q.data.noticeStatus) !== 'sent' ? { noticeStatus: 'approve' } : {})], [], who.desk ? { desk: who.desk } : {});   /* who.desk: the office mailbox's link, already checked */
  const job = await jobRow(q.data.jobId);
  if (job) { logTo(job, who, '💬 Answered ' + s(q.data.userCompany) + '\'s question' + (pub ? ' — published to all bidders' : ' (private)')); await saveJob(job, who); }
  const now = await SP.getRow('questions', s(b.id));
  return { ok: true, saved: r.saved, question: now && now.data };
}
/* patch PLANREQ: a sub's 📩 plan / info request — ↩ Reply (to that sub: bid site + e-mail, held in ⏸) or ✅ Mark sent; either clears its To-Do */
async function planreq(who, b){
  const q = await SP.getRow('planreqs', s(b.id)); if (!q) return { code: 404, error: 'No such request.' };
  const job = await jobRow(q.data.jobId);
  if (!(await canAnswer(who, job))) return { code: 403, error: 'Only an admin, an estimator, the office or the job\'s PM answers plan requests.' };   /* patch SUBFLOW: + whoever it was sent to */
  const r = await SP.planReqAct(who, { id: s(b.id), act: s(b.act), text: s(b.text) });
  if (job) { logTo(job, who, (s(b.act) === 'reply' ? '↩ Replied to ' : '✅ Marked sent: ') + s(q.data.company) + '\'s request (' + arr(q.data.needs).join(', ') + ')'); await saveJob(job, who); }
  return r;
}
async function noticeAgain(who, b){   /* "Send now" after ⏸ ended: queue the held e-mail on Approvals */
  if (!who.canInvite) return { code: 403, error: 'Not allowed.' };
  const job = await jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const aud = await audience(job);
  if (s(b.what) === 'addendum') {
    const a = arr(job.addenda).find(x => x && String(x.num) === String(b.ref)); if (!a) return { code: 404, error: 'No such addendum.' };
    a.notice = await queueNotice(who, job, 'addendum', a.num, a, aud);
    logTo(job, who, '📎 Addendum #' + a.num + ' e-mail: ' + a.notice.status); await saveJob(job, who); return { ok: true, notice: a.notice };
  }
  const p = arr(job.posts).find(x => x && x.id === s(b.ref)); if (!p) return { code: 404, error: 'No such update.' };
  let to = aud; if (p.target.kind === 'trade') to = aud.filter(x => inTrade(x, p.target.trade)); if (p.target.kind === 'sub') to = aud.filter(x => x.email === p.target.email);
  p.notice = await queueNotice(who, job, 'post', p.id, p, to);
  logTo(job, who, '📣 Update e-mail: ' + p.notice.status); await saveJob(job, who); return { ok: true, notice: p.notice };
}

/* ── patch SUBBLOCK (owner 12/10: "remove him from everything forever") ──────────────────────────────────────────────────────────
   op subblock { email, domain (true = everyone @ that company's domain; never a public mail domain), reason, name, company, crmSubId, phones[] }
     → the block (_lib/subblock.js) + its effect (subportal.js subBlockApply): live invites on open bid jobs archived "⛔ blocked sub", the
       bid-site accounts signed out and their sign-in banned, their phones added so texts are refused too. Nothing is deleted.
   op subunblock { id, why } → Owners only; the accounts may sign in again (archived invites stay archived). */
async function subBlock(who, b){
  const K = SBK();
  if (!who.canBlock) return { code: 403, error: 'Only an Owner, an Executive or the office blocks a sub.' };
  const r = await K.block({ email: b.email, domain: b.domain, reason: b.reason, name: b.name, company: b.company, crmSubId: b.crmSubId, phones: b.phones }, who);
  if (!r.ok) return { code: r.code || 400, error: r.error };
  let ap = null;
  try { ap = await SP.subBlockApply(r.block, who.email); await K.noteApplied(r.id, { invites: ap.invites, jobs: ap.jobs, accounts: ap.accounts, banned: ap.banned }, ap.phones); }
  catch (e) { ap = { error: 'Blocked — but the bid site could not be cleaned up just now (' + s(e && e.message).slice(0, 120) + '). The block itself works; block again to retry the clean-up.' }; }
  return { ok: true, already: r.already, block: K.view(r.block), applied: ap && { invites: ap.invites || 0, jobs: ap.jobs || 0, accounts: ap.accounts || 0, error: ap.error } };
}
async function subUnblock(who, b){
  const K = SBK();
  if (!who.canUnblock) return { code: 403, error: 'Only an Owner unblocks a sub.' };
  const r = await K.unblock(b.id, who, b.why);
  if (!r.ok) return { code: r.code || 400, error: r.error };
  let un = null; try { un = await SP.subBlockUndo(r.block, who.email); } catch (e) { un = { error: s(e && e.message).slice(0, 120) }; }
  return { ok: true, block: K.view(r.block), undone: un };
}

async function bhHandler(event){
  event = event || {}; const C = cors(event); const q = event.queryStringParameters || {};
  if (event.httpMethod === 'OPTIONS') return J(200, {}, C);
  if (event.httpMethod === 'GET' && q.ping === '1') return J(200, { ok: true, service: 'GrayCo bid portal (CRM)' }, C);
  const who = await whoIs(event); if (!who.ok) return J(who.code || 401, { error: who.error }, C);
  try {
    if (event.httpMethod === 'GET') {
      if (q.autoopen) {   /* patch BIDAUTO: what the old automatic opening put on the bid portal (admins; read only, nothing changes) */
        if (!who.admin) return J(403, { error: 'Only an admin sees this.' }, C);
        const all = (await jobsList()).filter(j => !j.deleted && (j.autoDraft || j.autoOpenedTouched));
        return J(200, { ok: true, autoOpened: all.length, nowDrafts: all.filter(j => j.autoDraft).length, subTouched: all.filter(j => j.autoOpenedTouched).map(j => ({ id: j.id, title: j.title, po: j.po, visibility: j.visibility, touch: j.subTouch })) }, C);
      }
      if (q.jobs) { try { await SP.bidask().sync(); } catch (e) { console.warn('[bid-hub] asks', e.message); }   /* BIDASK: at most every 5 minutes; the open questions sit with the right person */
        const jl = await jobsList(); let aj = null; if (!who.canPublic) { aj = []; for (const j of jl) { if (await canAward(who, j)) aj.push(s(j.id)); } }   /* patch SUBREVIEW: the jobs a PM may award on (their own) */
        return J(200, { ok: true, jobs: jl, me: { email: who.email, admin: who.admin, estimator: who.estimator, office: who.office, canInvite: who.canInvite, canInviteSubs: who.canInviteSubs, canStar: who.canStar, canPublic: who.canPublic, canAwardJobs: aj, canBlock: who.canBlock, canUnblock: who.canUnblock } }, C); }
      if (q.subbids || q.lead) {
        let jobId = s(q.subbids) || L.portalApi().jobIdFor({ id: s(q.lead) });
        let jr = await jobRow(jobId).catch(() => null);
        if (!jr && !s(q.subbids)) { const hit = await leadJob(s(q.lead)).catch(() => null); if (hit) { jobId = s(hit.id); jr = hit; } }   /* EVE1208: the lead's REAL bid job */
        return J(200, { ok: true, jobId, job: !!jr, canAward: await canAward(who, jr) /* patch SUBREVIEW */, bids: await subBids(jobId), held: await heldBids(jobId) /* patch BIDPDF2 */, sent: await sentScope(jobId), scopeReview: (jr && jr.scopeReview) || {}, scopeAsks: arr(jr && jr.scopeAsks).slice(-100) }, C);   /* patch BIDSCOPE: + the scope GrayCo sent · patch SUBSIMPLE: + reviewed lines, asks · EVE1208: job = is it a bid job yet */
      }
      if (q.subtakeoffs) {   /* patch SUBTKVIEW (owner 12/15): 📐 a sub's own takeoff on this bid job — read only, staff by role (as for sub bids) */
        const jt = await jobRow(s(q.subtakeoffs)).catch(() => null); if (!jt) return J(404, { error: 'No such bid job.' }, C);
        if (!(await mayTakeoffs(who, jt))) return J(403, { error: 'Only an Owner / admin, an Executive, the office, an estimator or this job\'s PM sees the subs\' takeoffs.' }, C);
        return J(200, await SP.tkStaffView(s(jt.id), s(q.sub)), C);
      }
      if (q.level) { const r = await require('./_lib/bidlevel.js').view(who, s(q.level), s(q.trade), subBids); return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C); }   /* patch BIDLEVEL: ⚖ Level bids (staff only — this whole function answers staff only) */
      if (q.portalcheck) { if (!who.admin && !who.estimator) return J(403, { error: 'Only an Owner or an estimator sees this.' }, C); return J(200, await portalCheck(), C); }   /* patch BIDFORM: 🔒 Portal check (read only) */
      if (q.posted) { const r = await postedView(who, s(q.posted)); return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C); }   /* patch BIDPOST */
      if (q.manage) { if (!who.canInvite && !(await posterRole(who, {}, await jobRow(s(q.manage)))))  return J(403, { error: 'Only an admin, an estimator or the office manages a bid job.' }, C); const r = await manageView(s(q.manage), who); return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C); }   /* patch SYS2 */
      if (q.matreqs) {   /* patch BIDSITE3 F: the subs' "Request more materials" waiting — an admin sees every one, a PM those of their jobs */
        const all = await SP.matReqsOpen();
        return J(200, { ok: true, requests: all.filter(x => x.awarded === true && (who.admin || (x.pmEmail && x.pmEmail === low(who.email))))   /* BIDASK: a bidder who was not awarded the job is ASKING — the estimator's, in Manage → Q&A, never an approval */, me: { email: who.email, admin: !!who.admin } }, C);
      }
      if (q.pmpicks) { const r = await pmPicks(who); return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C); }   /* patch BSPMAPPR: PM picks waiting on an Owner (bid site) */
      if (q.subfavs) { const FV = require('./_lib/subfav.js'); return J(200, { ok: true, favs: await FV.list(), log: who.canStar ? await FV.log(100) : [], me: { canStar: !!who.canStar } }, C); }   /* patch SUGGESTINV: ⭐ favorites (the CRM keeps its ⭐ Preferred marks in step) */
      if (q.subblocks) {   /* patch SUBBLOCK: the blocked subs (any staff: the pickers hide them) + who may block / unblock; the quiet mail log for those who may block */
        const all = await SBK().list();
        return J(200, { ok: true, blocks: q.all ? all : all.filter(b => b.active), mail: who.canBlock && q.mail ? (await SBK().mailList()).slice(0, 50).map(x => ({ id: x.id, at: x.at, inbox: x.inbox, from: x.from, subject: x.subject, files: arr(x.files).length, blockId: x.blockId })) : undefined,
          me: { email: who.email, canBlock: who.canBlock, canUnblock: who.canUnblock } }, C);
      }
      if (q.suggest) { if (!who.canInviteSubs) return J(403, { error: SAY_INV }, C); const r = await suggestFor(s(q.suggest)); return r.code ? J(r.code, { error: r.error }, C) : J(200, r, C); }   /* patch SUGGESTINV: 📨 Suggested invites (read only) */
      if (q.subsort) { if (!who.canInviteSubs) return J(403, { error: SAY_INV }, C); return J(200, await require('./_lib/subsort.js').view(await sorter(who)), C); }   /* patch SUBSORT: the Subs page by trade + "Sort your subs" */
      if (q.subs) { if (!who.canInviteSubs) return J(403, { error: SAY_INV }, C); return J(200, { ok: true, subs: await subsList(s(q.job)), reach: q.job ? await jobReach(s(q.job)).catch(() => null) : null /* patch INVONCE */ }, C); }
      return J(400, { error: 'What do you want?' }, C);
    }
    if (event.httpMethod !== 'POST') return J(405, { error: 'Method not allowed' }, C);
    let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    let r;
    if (b.op === 'linkcheck') r = await linkCheck(b);   /* patch DRIVECHECK */
    else if (b.op === 'drivepub') r = await drivePub(who, b);   /* patch DLFIX-DRIVE */
    else if (b.op === 'invite') r = who.canInviteSubs ? await invite(who, b) : { code: 403, error: SAY_INV };
    else if (b.op === 'subsort.set') r = await require('./_lib/subsort.js').set(await sorter(who), b);   /* patch SUBSORT */
    else if (b.op === 'subsort.tidy') r = await require('./_lib/subsort.js').tidy(await sorter(who));
    else if (b.op === 'visibility') r = await visibility(who, b);
    else if (b.op === 'award') r = await award(who, b);
    else if (b.op === 'level') r = await require('./_lib/bidlevel.js').save(who, b);   /* patch BIDLEVEL: scope items / cell picks / plugs / notes (roles: canInviteSubs) */
    else if (b.op === 'applied') r = await applied(who, b);   /* patch AWARDSUB */
    else if (b.op === 'bidread') r = await bidRead(who, b);   /* patch SUBSIMPLE */
    else if (b.op === 'bidprice') r = await bidPrice(who, b);   /* patch BIDPATH BIDPRICE */
    else if (b.op === 'bidamount') r = await bidAmount(who, b);   /* patch BIDPDF3: ✎ Enter amount (from the bid PDF) */
    else if (b.op === 'bidreview') r = await bidReview(who, b);   /* patch BIDPDF2: ✅ Include / ✖ Don't include a bid with no PDF */
    else if (b.op === 'scopeask') r = await scopeAsk(who, b);
    else if (b.op === 'scopereview') r = await scopeReview(who, b);
    else if (b.op === 'matreq') { try { r = await SP.matReqDecide({ email: who.email, name: who.name, admin: !!who.admin, estimator: !!who.estimator }, b); } catch (e) { r = { code: e.status || 500, error: e.message }; } }   /* patch BIDSITE3 F: approve → the PO draft / decline with a note */
    else if (b.op === 'invitenow') r = who.canInviteSubs ? await inviteNow(who, b) : { code: 403, error: SAY_INV };   /* patch INVITEHOLD */
    else if (b.op === 'signuplink') r = who.canInvite ? await require('./_lib/bidinvite.js').signupLink(Object.assign({}, b, { by: who.email })) : { code: 403, error: 'Only an admin, an estimator or the office sends sign-up links.' };   /* patch BIDINVITE: 📨 Send sign-up link */
    else if (b.op === 'substar') r = who.canStar ? await subStar(who, b) : { code: 403, error: 'Only an admin, an Executive, the office, an estimator, a PM or an APM stars a favorite sub.' };   /* patch SUGGESTINV: ⭐ favorite */
    else if (b.op === 'subblock') r = await subBlock(who, b);   /* patch SUBBLOCK: ⛔ Block this sub (forever) */
    else if (b.op === 'subunblock') r = await subUnblock(who, b);   /* patch SUBBLOCK: ✅ Unblock (Owners) */
    else if (b.op === 'sweep') r = await sweep(who);
    else if (b.op === 'link') r = await link(who, b);   /* patch BIDEST */
    else if (b.op === 'postjob') r = await postjob(who, b);
    else if (b.op === 'pmpick') r = await pmPick(who, b);   /* patch BSPMAPPR: ✅ Approve / 👤 Pick another / ✕ Decline a bid-site PM pick (Owners) */
    else if (b.op === 'filevis') r = await fileVis(who, b);   /* patch BIDFORM: 🔒 staff only / 👁 show to subs on one file */   /* patch BIDPOST: 📢 Put on bid portal */
    else if (b.op === 'planskeep') r = await plansKeep(who, b);   /* patch PLANSPUB */
    else if (b.op === 'unpost') r = await unpost(who, b);
    else if (b.op === 'cleanup') r = await cleanup(who, b);
    else if (b.op === 'archive') r = await archive(who, b);   /* patch SYS2 */
    else if (b.op === 'restore') r = await restore(who, b);
    else if (b.op === 'delcascade') r = await delCascade(who, b);   /* patch DELCASCADE */
    else if (/^(plans|scope|addendum|post|notice)$/.test(s(b.op)) && !who.canInvite && !(await posterRole(who, {}, await jobRow(b.jobId)))) r = { code: 403, error: 'Only an admin, an estimator or the office changes a bid job.' };
    else if (b.op === 'plans') r = await plans(who, b);
    else if (b.op === 'planset') r = await planset(who, b);   /* patch ONEPLAN */
    else if (b.op === 'scope') r = await scope(who, b);
    else if (b.op === 'addendum') r = await addendum(who, b);
    else if (b.op === 'addendumedit') r = await addendumEdit(who, b);   /* patch ADDEDIT: ✎ Edit a posted addendum */
    else if (b.op === 'post') r = await post(who, b);
    else if (b.op === 'answer') r = await answer(who, b);
    else if (b.op === 'notice') r = await noticeAgain(who, b);
    else if (b.op === 'planreq') r = await planreq(who, b);   /* patch PLANREQ */
    else if (b.op === 'subreply') r = await subReply(who, b);   /* patch SUBFLOW: ↩ Reply from the job's 💬 Messages */
    else if (b.op === 'details') r = await details(who, b);
    else if (b.op === 'crmdue') r = await crmDue(who, b);   /* patch BIDDUE: the CRM lead's bid date → the bid site job */
    else if (b.op === 'duenotify') r = await dueNotify(who, b);   /* patch BIDDUE: 🔔 Notify bidders of new date (a person's click) */   /* patch PLANREQ-T/D: ✏️ trades, ✏️ bid due */
    else if (b.op === 'bidding') r = await bidding(who, b);
    else if (b.op === 'resort') r = await resort(who, b);   /* patch PLANREQ-I */   /* patch PLANREQ-E: ⏸ Close bidding / ▶ Reopen */
    else if (b.op === 'duplicate') r = await duplicate(who, b);   /* patch PLANREQ-E: 📋 Duplicate */
    else return J(400, { error: 'Unknown action.' }, C);
    if (!r.code && /^(postjob|plans|addendum|post)$/.test(s(b.op))) {   /* patch AUTOTAKEOFF: plans on a posted bid job → the automatic takeoff (prime bids first) */
      try { const jb = await jobRow(s(b.jobId) || s(r.jobId) || s(r.id) || s(r.job && r.job.id)); if (jb) await require('./_lib/autotakeoff.js').onBidJob(null, jb, b.op); } catch (e) { /* never blocks the bid site */ }
    }
    return r.code ? J(r.code, Object.assign({ error: r.error }, r.subBlocked ? { subBlocked: r.subBlocked } : {}, r.duplicate ? { duplicate: true, existingId: r.existingId, existingTitle: r.existingTitle } : {}, r.already ? { already: true } : {}, r.prio10 ? { prio10: r.prio10 } : {}, r.toAdmin ? { toAdmin: r.toAdmin } : {}, r.resbids ? { resbids: r.resbids } : {}, r.noPlans ? { noPlans: r.noPlans } : {}, r.plansUnsure ? { plansUnsure: true } : {}), C) : J(200, r, C);   /* patch RESBIDS: + why */   /* patch BSFILL: + the job it duplicates · patch BSPMAPPR: + already decided */
  } catch (e) {
    try { event.__gcSrvErr = e; } catch (x) {}   /* patch ERRDIGEST: for the wrapper's log only */
    return J(e.status || 502, { error: e.status ? e.message : 'The bid portal could not be reached: ' + s(e && e.message) }, C);
  }
}
/* patch ERRDIGEST: the top-level wrapper — a 5xx answer or a throw goes to the bid site's error log + PII-free digest (subportal.js
   serverError, kind 'server': the op / GET view name, the status, the error's class + scrubbed short message). The answer is unchanged. */
function bhAction(event){
  try {
    if (event && event.httpMethod === 'POST') return s(JSON.parse(event.body || '{}').op) || 'post';
    const q = (event && event.queryStringParameters) || {};
    return Object.keys(q).filter(k => /^[a-z]{2,20}$/.test(k) && !/^(all|mail|job|ping)$/.test(k))[0] || 'get';
  } catch (e) { return ''; }
}
exports.handler = async function(event){
  let res;
  try { res = await require('./subportal.js')._bidnocust.run(() => bhHandler(event)); }   /* patch BIDNOCUST: an invite / notice e-mail or text to a sub never carries the customer's name */
  catch (e) { try { await require('./subportal.js')._errlog.serverError('bid-hub', bhAction(event), 500, e); } catch (x) {} throw e; }
  if (res && res.statusCode >= 500) {
    try { await require('./subportal.js')._errlog.serverError('bid-hub', bhAction(event), res.statusCode, (event && event.__gcSrvErr) || (() => { try { return { message: s(JSON.parse(res.body).error) }; } catch (x) { return null; } })()); } catch (x) {}
  }
  return res;
};
exports._test = { jobReach, canAward, bidAmount, heldBids, bidReview, suggestFor, subStar, licFree, licWarnText, subBlock, subUnblock, bidItemRole, cleanBidItems, pmPicks, pmPick, fileVis, portalCheck, seesForms, visPick, tagJob, manageView, noticeMail, noteToJob, emailRows, awardsByJob, applied, awSel, awCrm, addendum, addendumEdit, subReply, canAnswer, bidRead, scopeAsk, scopeReview, readOut, papersSum, postjob, unpost, cleanup, postedView, posterRole, autoAdded, postedOnPurpose, validDay, jobsList, sentScope, awardMail, notSelectedMail, mailGate, pmOf, link, fileOut, amountOf, subBids, subsList, jobsList, invite, visibility, award, sweep, inviteMail, whoIs, archive, restore, manageView, audience, noticeMail, planreq, details, dueChanged, bidding, duplicate, subNotice, tradesPicked, resort, resortCount };
/* patch LOGOALL (owner 10/23: "should have our logo on it"): every customer / sub / GC e-mail this file sends
   straight to Resend gets the GrayCo shell (centered logo, office line, licenses). Internal @grayco-cs.com mail is untouched. */
try { require('./_lib/brand.js').installResend(); } catch (e) {}
exports._test.pickNoPm = pickNoPm;
exports._test.postStatus = postStatus; exports._test.takesSubBids = takesSubBids;   /* patch WONPOST (tests) */   /* patch PICKROLES (tests) */
exports._test.tradeSplit = tradeSplit;
exports._bidPrice = bidPrice; exports._test.award = exports._test.award || award;
exports._test.queuedWhy = queuedWhy; exports._test.sendOneRes = sendOneRes;   /* patch BIDPATH (tests) */
exports._test.queueNotice = queueNotice;   /* patch PSOFFER: "Notify them" about an offer — the same ✅ Approvals e-mail path, one sub */   /* patch TRADEEDIT (tests) */
exports._ops = { postjob, addendum, invite };   /* patch RESBIDS: a ⭐ P10 card's ✅ Post it invites its picked subs through the same op invite */   /* patch PPLOGIN: 📢 Ready to post (bid-inbox) posts through the same postjob / addendum */
exports._mail = { whoOf, canAnswer, mayTakeoffs, subReply, answer, jobRow,
  mayApprove: async (who, job) => !!(who.canInvite || await canAward(who, job)) };   /* patch MAILOPEN: _lib/mailopen.js answers through these */
exports._test.mayTakeoffs = mayTakeoffs;   /* patch SUBTKVIEW (tests) */
exports._test.linkCheck = linkCheck;   /* patch DRIVECHECK (tests) */
exports._test.delCascade = delCascade;   /* patch DELCASCADE (tests) */
exports._test.drivePublicAsk = drivePublicAsk; exports._test.drivePub = drivePub;   /* patch DLFIX-DRIVE (tests) */
/* patch NOMASS: what a signed-in staff member sends from here is their own click (12 people an hour with the same message; the rest wait on one card) */
exports.handler = require('./_lib/custquiet.js').personWrap(exports.handler);
