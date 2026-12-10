#!/usr/bin/env python3
"""Idempotent patch PORTALSTAGE — two lead stages, starting an estimate from the lead, and who gets the lead.

Owner 12/10: "if i put these on portal the stage should be on portal"; "also have estimating the lead if there is an active estimate
being built for it anywhere in crm"; "for estimator to start estimating he has to click from the lead in crm"; "if we start a lead and
someone clicks on it makes an estimate then we're estimating and it's that person's lead"; "leads get assigned 48 hours or if that
falls on weekend then the end of the next work day, office can see the lead to give to someone with admin approval immediately".

The lead stages become: New Lead · Contacted · Site Visit · 📢 On Portal · 📐 Estimating · 📤 Estimate Sent · Negotiating · Won · Lost
(Estimate Sent's icon 📐 → 📤, so 📐 is Estimating's alone). The Leads page (filter, board — 9 columns —, move menu, lead panel,
sort, table cell) and the classic lead form use the list.

  📢 On Portal — a lead whose bid job a PERSON put on the bid portal (bid-hub ?jobs=1: not a draft / the old automatic opening /
     archived / deleted; linked by the lead's bidPortalJob / subPortal, the job's crmLeadId, its Lead Inbox item, or the lead's CRM job).
     From New Lead / Contacted / Site Visit.
  📐 Estimating — (a) 📐 Start estimate on the lead (panel + the list row's 📐; estimators, PMs, APMs, the office, admins — by role):
     opens the Estimate Builder linked to the lead (EST3 newEst(pid, { leadId }) — the saved estimate carries leadId and createdBy; a
     phone gets ⚡ Quick estimate with the leadId) and moves the lead at once: "→ Estimating (started by <user>)". A lead with an
     active estimate shows "📐 Open estimate" and opens it. (b) the automatic scan: an ACTIVE (not sent) estimate being built for the
     lead anywhere in the CRM (every estimate store, PlanBuilder's plans, the old takeoffs; by leadId, the lead's CRM job, its bid-portal
     job). From New Lead / Contacted / Site Visit / On Portal. Once sent, the CRM's own Estimate Sent moves take over (now also from On
     Portal / Estimating).
  Both stages: only forward; once per lead (portalStageAt / estStageAt); a person who moves a lead off the stage is never overruled.
  Who gets the lead (never over someone already on it):
     • whoever starts the estimate (the button, or the scan: the estimate's maker — createdBy / by / the builder's Estimator) becomes
       the estimator; no notice to themselves (assignedBy = them, so the 10-minute "assigned" sweep stays quiet too).
     • 👤 Invite estimator… (admins, the lead estimator): a 🔔 notice + a work-hours text (bid-inbox ?estinvite=1 → _lib/jobassign.js
       leadInvite: the job_assigned route, staffquiet's work hours, never held); the person sees ✅ Accept on the lead → the estimator.
     • 👤 Give to… an estimator / PM / APM: admins / owners at once; the office → an ✅ Approvals card for the admins ("Office wants to
       give <lead> to <person>", ✅ Approve / ✕ Deny); approved → the estimator at once + the usual "assigned to you" (bid-inbox
       ?notify=1: 🔔 + text). The office's Assign ▾ on the lead asks the same way.
     • 🙋 Pick up this lead: nobody on it 48 hours after it came in (a Saturday / Sunday mark → Monday 5 PM, America/Chicago; the lead
       shows "Open to pick up Mon 5:00 PM"); anyone with an estimator / PM / APM role; the admins get a 🔔 notice (bid-inbox ?estpickup=1
       → jobassign leadPickup). Leads filter chip "🙋 Open to pick up".
     Everything is a line in the lead's history.
  window._gcPortalStage = { run, soon, plan, jobFor, estFor, eligible, estEligible, state, start, active, openAt, invite, accept, pick,
     give, decide, rows, can }
  Reports: the 🧭 send-to-PM page + server (sendpm.js) and the 📊 Lead scoreboard (leadscore.js, its page copy word for word)
  name both stages.

Every find-string must occur exactly once (the Estimate Sent rule: three times). Re-run → "already patched".
Usage: python3 tools/patch_PORTALSTAGE.py [index.html]  (also brings netlify/functions/_lib/leadscore.js / sendpm.js / jobassign.js and
netlify/functions/bid-inbox.js up to date)
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch PORTALSTAGE'

def once(t, a, b, what, n=1):
    c = t.count(a)
    assert c == n, 'PORTALSTAGE: anchor %s found %d times (want %d): %r' % (what, c, n, a[:100])
    return t.replace(a, b)

# ── the server copies (leadscore.js is also in the page word for word; sendpm.js only on the server) ──
LS_A = "if (/estimate|quote|proposal|submit|sent/.test(st)) return 'est';"
LS_B = LS_A + " if (/estimating/.test(st)) return 'estg'; if (/portal/.test(st)) return 'portal';"
LS_C = "visit: 'Site visit', est: 'Estimate sent'"
LS_D = "visit: 'Site visit', portal: 'On portal', estg: 'Estimating', est: 'Estimate sent'"
SP_A = "if (/site|visit|appoint/i.test(st)) return 'Site Visit'; if (/contact/i.test(st)) return 'Contacted'; return 'New Lead'; }"
SP_B = "if (/estimating/i.test(st)) return 'Estimating'; if (/portal/i.test(st)) return 'On Portal'; " + SP_A

def lib(rel, pairs):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if all(b in t for a, b in pairs): return False
    for a, b in pairs: t = once(t, a, b, rel)
    open(p, 'w', encoding='utf-8').write(t); return True

c1 = lib('netlify/functions/_lib/leadscore.js', [(LS_A, LS_B), (LS_C, LS_D)])
c2 = lib('netlify/functions/_lib/sendpm.js', [(SP_A, SP_B)])
if c1 or c2: print('PORTALSTAGE: server files updated (leadscore.js %s, sendpm.js %s)' % (c1, c2))

# ── the server: _lib/jobassign.js (the invite and pick-up notices) and bid-inbox.js (their two routes) ──
JA_A = "const list = SA().staffList(pp), ix = { byEmail: {}, byId: {}, byName: {}, byUid: {}, uid: {} };"
JA_B = "const list = SA().staffList(pp), ix = { byEmail: {}, byId: {}, byName: {}, byUid: {}, uid: {}, role: {}, admin: {} };   /* PORTALSTAGE: + role, admin */"
JA_C = "list.forEach(x => { const e = low(x.email); if (!e) return; ix.byEmail[e] = { email: e, name: s(x.name) || e.split('@')[0] };"
JA_D = JA_C + " ix.role[e] = s(x.role) + ' ' + arr(pp.users).filter(u => u && low(u.email) === e).map(u => [u.role, u.profile, u.title].map(s).join(' ')).join(' '); ix.admin[e] = !!x.admin;"
JA_E = "\nmodule.exports = { KEY, ROLE,"
JA_G = "threadOf, staffId, _D };"
JA_H = "threadOf, staffId, leadInvite, leadPickup, EST_ROLE, _D };   /* PORTALSTAGE: + leadInvite, leadPickup */"
JA_F = """
/* ── patch PORTALSTAGE (owner 12/10): a lead's 👤 estimator invite and 🙋 self pick-up ──
   leadInvite(lead, email, actor): the invited person (active GrayCo staff with an estimator / PM / APM role, or an admin) gets a 🔔 For you
     notice "… invites you to estimate the lead …, tap ✅ Accept" and a text ONLY in work hours (the job_assigned route: "In the CRM only" =
     no text; staffquiet.js; nothing is held). Once per lead and person (the ledger). Never to the person who sent it.
   leadPickup(lead, actor): "🙋 <person> picked up the lead … as its estimator" — a 🔔 notice to the admins (not the person, if an admin);
     no text. Once per lead and person. */
const EST_ROLE = /estimat|project manager|\\bpm\\b|\\bapm\\b|assistant (pm|project)/i;
function leadLink(id){ return site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id); }
async function onceFor(k, e){ let claim = false; await _D.kvCas(KEY, v => { const st = obj(v); st.told = obj(st.told); claim = false; if (st.told[k]) return undefined; st.told[k] = { e, at: new Date(_D.now()).toISOString() }; claim = true; return st; }); return claim; }
function msgId(p, k){ return p + require('crypto').createHash('sha256').update(k).digest('hex').slice(0, 14); }
async function leadInvite(lead, email, actor, opts){
  lead = obj(lead); actor = obj(actor); opts = opts || {}; const id = s(lead.id), out = { told: 0, texted: 0 };
  if (!id) return Object.assign(out, { why: 'no lead' });
  const ix = opts.ix || await index(), e = who(ix, email), by = who(ix, actor.email) || low(actor.email);
  if (!e) return Object.assign(out, { why: 'not active GrayCo staff' });
  if (!(ix.admin[e] || EST_ROLE.test(s(ix.role[e])))) return Object.assign(out, { why: 'not an estimator, PM or APM' });
  if (by && by === e) return Object.assign(out, { why: 'invited themselves' });
  let first = false; try { first = await onceFor('lead:' + id + '|invite|' + e, e); } catch (er) { return Object.assign(out, { why: 'the ledger could not be written' }); }
  if (!first) return Object.assign(out, { why: 'already invited' });
  const t = _D.now(), at = new Date(t).toISOString(), p = ix.byEmail[e], uid = s(ix.uid[e]), link = leadLink(id), title = clip(lead.name || lead.title || 'a lead', 120);
  const byName = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || '', 40), due = dueOf(lead.bidDue || lead.bidDueDate);
  const msg = { id: msgId('M_INV_', id + '|' + e + '|' + at), pid: id, authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 @' + p.name + ' — ' + (byName ? byName + ' invites you' : 'you are invited') + ' to estimate the lead “' + title + '” · ' + (due ? 'bid due ' + due : 'no bid due date yet') + '. Open the lead and tap ✅ Accept to be its estimator: ' + link,
    tags: [uid || e], mentions: [{ id: uid, e, n: p.name }], notify: [{ id: uid, e, n: p.name, why: 'mention' }], at, source: 'job-assign', link, role: ROLE.est };
  try { if (await _D.post(msg)) out.told = 1; } catch (er) {}
  let target = 'assignee'; try { target = (await _D.target()) || 'assignee'; } catch (er) {}
  if (target === 'crm') out.text = 'in the CRM only (⚙ 🔔 Who gets alerts)';
  else if (!(await _D.textsOn())) out.text = 'staff texts are off';
  else if (await _D.quiet(e, t)) out.text = 'outside work hours — the 🔔 notice only';
  else { const head = 'GrayCo: ' + (byName ? byName.split(/\\s+/)[0] + ' invites you' : 'you are invited') + ' to estimate ', tail = ' — accept on the lead: ' + bare(link);
    let r = null; try { r = await _D.text(e, head + clip(title, Math.max(20, Math.min(90, MAX - head.length - tail.length))) + tail, link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; }
    out.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) out.texted = 1; }
  return Object.assign(out, { email: e });
}
async function leadPickup(lead, actor, opts){
  lead = obj(lead); actor = obj(actor); opts = opts || {}; const id = s(lead.id), out = { told: 0 };
  if (!id) return Object.assign(out, { why: 'no lead' });
  const ix = opts.ix || await index(), by = who(ix, actor.email) || low(actor.email);
  const admins = Object.keys(ix.admin).filter(e => ix.admin[e] && e !== by);
  if (!admins.length) return Object.assign(out, { why: 'no admin to tell' });
  let first = false; try { first = await onceFor('lead:' + id + '|pickup|' + by, by); } catch (er) { return Object.assign(out, { why: 'the ledger could not be written' }); }
  if (!first) return Object.assign(out, { why: 'already told' });
  const at = new Date(_D.now()).toISOString(), link = leadLink(id), name = clip(s(actor.name) || (ix.byEmail[by] && ix.byEmail[by].name) || by || 'Someone', 40);
  const ppl = admins.map(e => ({ id: s(ix.uid[e]), e, n: ix.byEmail[e].name }));
  const msg = { id: msgId('M_PICK_', id + '|' + by + '|' + at), pid: id, authorId: 'job-assign', authorName: 'Job assignments',
    text: '🙋 ' + name + ' picked up the lead “' + clip(lead.name || lead.title || 'a lead', 120) + '” as its estimator (nobody was assigned in time). ' + ppl.map(x => '@' + x.n).join(' ') + ' · Open: ' + link,
    tags: ppl.map(x => x.id || x.e), mentions: ppl, notify: ppl.map(x => Object.assign({}, x, { why: 'mention' })), at, source: 'job-assign', link, role: ROLE.est };
  try { if (await _D.post(msg)) out.told = ppl.length; } catch (er) {}
  return Object.assign(out, { to: admins });
}

""" + JA_E.lstrip("\n")
BI_A = "  if (qs.act || qs.settings || qs.watch || qs.boards || qs.testread) {"
BI_B = """  /* patch PORTALSTAGE: 👤 an estimator invite (🔔 + a work-hours text) and 🙋 a lead picked up (🔔 to the admins) — _lib/jobassign.js */
  if (qs.estinvite || qs.estpickup) {
    const who = await staffAuth(event); if (!who.ok) return J(who.code, { error: who.error }, C);
    let b; try { b = JSON.parse(rawBody(event) || '{}'); } catch (e) { return J(400, { error: 'Not JSON.' }, C); }
    const lead = b && b.lead; if (!lead || !s(lead.id)) return J(400, { error: 'No lead.' }, C);
    const JA = require('./_lib/jobassign.js'), actor = { email: who.email, name: who.name };
    try { const r = qs.estinvite ? await JA.leadInvite(lead, s(b.email), actor) : await JA.leadPickup(lead, actor); return J(200, Object.assign({ ok: true }, r), C); } catch (e) { return J(503, { error: s(e && e.message) }, C); }
  }
""" + BI_A
c3 = lib('netlify/functions/_lib/jobassign.js', [(JA_A, JA_B), (JA_C, JA_D), (JA_E, JA_F), (JA_G, JA_H)])
c4 = lib('netlify/functions/bid-inbox.js', [(BI_A, BI_B)])
if c3 or c4: print('PORTALSTAGE: server files updated (jobassign.js %s, bid-inbox.js %s)' % (c3, c4))

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('PORTALSTAGE: already patched'); sys.exit(0)

# 1. the Leads page's stages
src = once(src, """var STAGES = ['New Lead', 'Contacted', 'Site Visit', 'Estimate Sent', 'Negotiating', 'Won', 'Lost'];
var STAGE_IC = { 'New Lead': '🆕', 'Contacted': '📞', 'Site Visit': '📍', 'Estimate Sent': '📐', 'Negotiating': '🤝', 'Won': '🏆', 'Lost': '✖' };
function stageOf(l){ var st = s(l.stage); if (STAGES.indexOf(st) >= 0) return st; if (/^(new|lead|)$/i.test(st)) return 'New Lead'; if (/won/i.test(st)) return 'Won'; if (/lost|dead|no ?bid|declin/i.test(st)) return 'Lost'; """,
"""var STAGES = ['New Lead', 'Contacted', 'Site Visit', 'On Portal', 'Estimating', 'Estimate Sent', 'Negotiating', 'Won', 'Lost'];   """ + MARK + """: + On Portal, Estimating */
var STAGE_IC = { 'New Lead': '🆕', 'Contacted': '📞', 'Site Visit': '📍', 'On Portal': '📢', 'Estimating': '📐', 'Estimate Sent': '📤', 'Negotiating': '🤝', 'Won': '🏆', 'Lost': '✖' };
function stageOf(l){ var st = s(l.stage); if (STAGES.indexOf(st) >= 0) return st; if (/^(new|lead|)$/i.test(st)) return 'New Lead'; if (/won/i.test(st)) return 'Won'; if (/lost|dead|no ?bid|declin/i.test(st)) return 'Lost'; if (/estimating/i.test(st)) return 'Estimating'; if (/portal/i.test(st)) return 'On Portal'; """, 'stages')

# 2. the board: two columns more
src = once(src, "'.gcl-board{display:grid;grid-template-columns:repeat(7,minmax(210px,1fr));", "'.gcl-board{display:grid;grid-template-columns:repeat(9,minmax(210px,1fr));", 'board css')
src = once(src, ".gcl-board{grid-template-columns:repeat(7,82vw)}", ".gcl-board{grid-template-columns:repeat(9,82vw)}", 'board css phone')

# 3. the lead panel's timeline: a stage move shows its reason
src = once(src, "arr(l.stageHistory).forEach(function(h){ tl.push({ at: h.at, t: '➡️ ' + s(h.from) + ' → ' + s(h.to), by: h.by }); });",
           "arr(l.stageHistory).forEach(function(h){ tl.push({ at: h.at, t: '➡️ ' + s(h.from) + ' → ' + s(h.to) + (s(h.why) ? ' (' + s(h.why) + ')' : ''), by: h.by }); });   " + MARK + ": + why */", 'timeline')

# 4. the rules (next to the old Bid Board migration, the same pattern) and their tick
PS = r"""/* ── patch PORTALSTAGE (owner 12/10): "if i put these on portal the stage should be on portal"; "also have estimating the lead if
   there is an active estimate being built for it anywhere in crm"; "if we start a lead and someone clicks on it makes an estimate then
   we're estimating and it's that person's lead". A lead whose bid job a person put ON the bid portal → On Portal; a lead with an active
   (not sent) estimate being built → Estimating, and the estimate's maker becomes its estimator when nobody is on it. Only forward, once
   per lead (portalStageAt / estStageAt): a person's later move wins. Planned on the screen's list, re-planned inside the synced setter on
   the live list. Admins / office: every lead; anyone else: the leads they may post (by role). */
var PS_STAGE = 'On Portal', PS_FROM = { 'New Lead': 1, 'Contacted': 1, 'Site Visit': 1 };
var ES_STAGE = 'Estimating', ES_FROM = { 'New Lead': 1, 'Contacted': 1, 'Site Visit': 1, 'On Portal': 1 };
var ES_SENT = /^(sent|submitted|estimate sent|approved|accepted|signed|won|final|awarded|contract|lost|declined)/i;   /* ESTPDF's "sent" */
var ES_GONE = /archiv|void|cancel|delet|template|supersed|merged|duplicate/i;
var PS = { at: 0, busy: false, n: 0, ne: 0, last: null };
function psJobOn(j){ return !!j && !!s(j.id) && !j.deleted && !j.archived && !j.draft && !j.autoDraft && low(j.visibility) !== 'draft'; }
/* the lead's CRM jobs (its own pid / projectId / convertedTo, a job made from it) */
function psPids(l, projs){
  var pids = {}, lid = s(l.id);
  [l.pid, l.projectId, l.convertedTo].forEach(function(x){ if (s(x)) pids[s(x)] = 1; });
  arr(projs).forEach(function(p){ if (p && s(p.id) && !p.deleted && lid && (s(p.leadId) === lid || s(p.fromLeadId) === lid)) pids[s(p.id)] = 1; });
  return pids;
}
/* the bid-portal jobs linked to a lead (on = only the ones a person put on the portal) */
function psJobsOf(l, jobs, projs, on){
  var jid = {}, pids = psPids(l, projs), lid = s(l.id), ib = s(l.inboxId);
  [l.bidPortalJob, l.subPortal && l.subPortal.jobId].forEach(function(x){ if (s(x)) jid[s(x)] = 1; });
  arr(projs).forEach(function(p){ if (p && pids[s(p.id)] && s(p.bidJobId)) jid[s(p.bidJobId)] = 1; });
  return arr(jobs).filter(function(j){ return j && s(j.id) && (on ? psJobOn(j) : !j.deleted) && (jid[s(j.id)] || (lid && s(j.crmLeadId) === lid) || (ib && s(j.leadId) === ib) || (s(j.crmProjectId) && pids[s(j.crmProjectId)])); });
}
function psJobFor(l, jobs, projs){ return l ? psJobsOf(l, jobs, projs, true)[0] || null : null; }
function psEligible(l){
  if (!l || dead(l) || l.mergedInto || l.archived || l.noBid || l.dismissed || closed(l)) return false;
  if (!PS_FROM[stageOf(l)]) return false;   /* only forward: never from Estimating, Estimate Sent, Negotiating, Won, Lost */
  if (s(l.portalStageAt)) return false;   /* once: taken off the portal (or moved back by a person) it stays */
  if (arr(l.stageHistory).some(function(h){ return h && s(h.from) === PS_STAGE; })) return false;   /* a person moved it off On Portal */
  return true;
}
function esEligible(l){
  if (!l || dead(l) || l.mergedInto || l.archived || l.noBid || l.dismissed || closed(l)) return false;
  if (!ES_FROM[stageOf(l)]) return false;   /* only forward */
  if (s(l.estStageAt) || s(l.estimateSentAt) || s(l.proposalSentAt)) return false;   /* once; an estimate already went out */
  if (arr(l.stageHistory).some(function(h){ return h && s(h.from) === ES_STAGE; })) return false;   /* a person moved it off Estimating */
  return true;
}
/* every estimate store, the newest copy of each estimate: the app's list, the Estimate Builder's own, this device's copy */
function esStamp(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt); return a > b ? a : b; }
function esAll(){
  var by = {}, bl = []; try { bl = typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) {}
  [arr(ESTS), arr(crm().estimates), arr(W._gcEstimatesState), bl].forEach(function(L){ L.forEach(function(e){ if (!e || !s(e.id)) return; var o = by[s(e.id)]; if (!o || esStamp(e) >= esStamp(o)) by[s(e.id)] = e; }); });
  return Object.keys(by).map(function(k){ return by[k]; });
}
function esDeadIds(){ var d = {}; try { if (W._gcxDeadIds) { var m = W._gcxDeadIds('estimates') || {}; for (var k in m) d[k] = 1; } } catch (e) {} return d; }
function esGone(e, dd){ return !e || !!dd[s(e.id)] || e.deleted || e._deleted || e.archived || s(e.archivedAt) || e.void || e.isTemplate || e.template === true || !!(e._promotedTo || e._supersededBy)
  || ES_GONE.test(s(e.status)) || (typeof W._gcIsTombstoned === 'function' && (function(){ try { return !!W._gcIsTombstoned('estimates', e.id); } catch (x) { return false; } })()); }
function esSent(e){ return ES_SENT.test(s(e.status)) || e.winning === true || !!s(e.sentDate) || !!s(e.sentAt) || /^(waiting|needs-email|sent)$/.test(s(e.estin && e.estin.state)); }
function esActive(e, dd){ return !esGone(e, dd) && !esSent(e); }
function esName(e){ var n = s(e && (e.name || e.title || e.jobName)), no = s(e && (e.num || e.number || e.estNum)); return (n || (no ? '#' + no : s(e && e.id))).slice(0, 80) + (n && no ? ' #' + no : ''); }
/* the stores read once per run: estimates (by id), PlanBuilder's plans, the old takeoff items */
function esCtx(plans){
  var list = esAll(), by = {}; list.forEach(function(e){ by[s(e.id)] = e; });
  var tk = []; try { tk = arr(JSON.parse(localStorage.getItem('gc_takeoff_items') || '[]')); } catch (e) {}
  return { list: list, by: by, dead: esDeadIds(), plans: arr(plans).filter(function(p){ return p && !p.archived && !p.deleted; }), takeoffs: tk.filter(function(t){ return t && /^(draft|review)$/.test(low(t.status)); }) };
}
/* an active estimate being built for a lead (or its CRM job / bid-portal job) → { id, name, via } */
function esFor(l, ctx, jobs, projs){
  if (!l || !ctx) return null;
  var lid = s(l.id), pids = psPids(l, projs), eids = {};
  if (s(l.estimateId)) eids[s(l.estimateId)] = 1;
  arr(projs).forEach(function(p){ if (p && pids[s(p.id)]) { if (s(p.estimateId)) eids[s(p.estimateId)] = 1; if (s(p._lastEstId)) eids[s(p._lastEstId)] = 1; } });
  psJobsOf(l, jobs, projs, false).forEach(function(j){ if (s(j.crmEstId)) eids[s(j.crmEstId)] = 1; });   /* bid items posted for sub prices */
  var hit = ctx.list.filter(function(e){ return esActive(e, ctx.dead) && (eids[s(e.id)] || [e.leadId, e.gdocLeadId, e.estinLeadId].some(function(x){ return s(x) && s(x) === lid; })
    || [e.pid, e.projectId].some(function(x){ return s(x) && (s(x) === lid || pids[s(x)]); })); })
    .sort(function(a, b){ return esStamp(b).localeCompare(esStamp(a)); })[0];
  if (hit) { var hu = seCreator(hit); return { id: s(hit.id), name: esName(hit), via: 'estimate', by: hu ? s(hu.name) : '', byEmail: hu ? low(hu.email) : '' }; }
  var pl = ctx.plans.filter(function(p){ var pid = s(p.pid || (p.crmJob && p.crmJob.pid)); if (!pid || !(pid === lid || pids[pid])) return false;
    var e = ctx.by[s(p._estId) || 'est_pb_' + s(p.id)]; return e ? esActive(e, ctx.dead) : !ctx.dead[s(p._estId) || 'est_pb_' + s(p.id)]; })[0];   /* a plan whose estimate is not made yet */
  if (pl) { var pu = seWho(pl.createdBy) || seWho(pl.by) || seWho(pl.owner); return { id: s(pl._estId) || 'est_pb_' + s(pl.id), name: ('PlanBuilder: ' + s(pl.name || pl.jobName || pl.id)).slice(0, 80), via: 'plan', by: pu ? s(pu.name) : '', byEmail: pu ? low(pu.email) : '' }; }
  var tk = ctx.takeoffs.filter(function(t){ return s(t.pid) && (s(t.pid) === lid || pids[s(t.pid)]); })[0];
  if (tk) { var tu = seWho(tk.createdBy) || seWho(tk.by); return { id: s(tk.id), name: ('takeoff: ' + s(tk.name || tk.trade || 'takeoff')).slice(0, 80), via: 'takeoff', by: tu ? s(tu.name) : '', byEmail: tu ? low(tu.email) : '' }; }
  return null;
}
function psPlan(list, jobs, projs, may, ctx){
  var out = [];
  arr(list).forEach(function(l){
    if (!l || (may && (psEligible(l) || esEligible(l)) && !may(l))) return;
    var e = esEligible(l) ? esFor(l, ctx, jobs, projs) : null;
    if (e) { out.push({ id: s(l.id), kind: 'est', from: stageOf(l), estId: e.id, name: e.name, via: e.via, by: e.by, byEmail: e.byEmail }); return; }
    if (!psEligible(l)) return; var j = psJobFor(l, jobs, projs);
    if (j) out.push({ id: s(l.id), kind: 'portal', from: stageOf(l), jobId: s(j.id), title: s(j.title) });
  });
  return out;
}
function psApply(l, p, at){
  var from = stageOf(l), est = p.kind === 'est', to = est ? ES_STAGE : PS_STAGE;
  l.stage = to; l.stageChangedAt = at; l.updatedAt = at;
  if (est) { l.estStageAt = at; l.estStageEst = p.estId; } else { l.portalStageAt = at; l.portalStageJob = p.jobId; }
  l.stageHistory = arr(l.stageHistory).concat([est ? { from: from, to: to, at: at, by: 'Auto: estimate being built', estId: p.estId, why: 'estimate ' + p.name }
    : { from: from, to: to, at: at, by: 'Auto: on the bid portal', jobId: p.jobId, why: 'on the bid portal' + (p.title ? ': ' + p.title.slice(0, 80) : '') }]).slice(-60);
  if (est && s(p.by) && !assignee(l)) { seSet(l, { name: p.by, email: p.byEmail }, at, p.by, 'made the estimate ' + p.name); l.estStageBy = p.by; }   /* whoever started the estimate: the lead's estimator, if nobody is */
}
function psMay(){
  var all = false; try { all = myScope().kind === 'all'; } catch (e) {}
  if (all) return null;
  var BP = W._gcBidPost; if (!BP || typeof BP.canPost !== 'function') return function(){ return false; };
  return function(l){ try { return !!BP.canPost({ leadId: s(l.id) }); } catch (e) { return false; } };
}
function psTimed(p, ms){ return new Promise(function(res){ var done = false, fin = function(v){ if (!done) { done = true; res(arr(v)); } }; later(function(){ fin([]); }, ms); Promise.resolve(p).then(fin, function(){ fin([]); }); }); }   /* a store that does not answer never holds the run */
function psPlans(){ try { if (typeof W.idbGet === 'function') return psTimed(W.idbGet('gc_pb_plans'), 5000); } catch (e) {} return Promise.resolve([]); }   /* PlanBuilder's plans: this device's synced copy */
function psRun(force){
  if (PS.busy || D.hidden || (!force && Date.now() - PS.at < 30000)) return Promise.resolve(0);
  if (typeof W._setLeads !== 'function' || (!LEADS_NOW && !arr(crm().leads).length)) return Promise.resolve(0);
  PS.at = Date.now();
  var may = psMay(); if (!rawLeads0().some(function(l){ return (psEligible(l) || esEligible(l)) && (!may || may(l)); })) return Promise.resolve(0);   /* nothing that could move: nothing asked for */
  var BP = W._gcBidPost; PS.busy = true;
  return Promise.all([BP && typeof BP.jobs === 'function' ? psTimed(BP.jobs(false), 20000) : [], psPlans()]).then(function(r){
    var jobs = arr(r[0]), projs = arr(crm().projects), ctx = esCtx(r[1]);
    var plan = psPlan(rawLeads0(), jobs, projs, may, ctx);
    PS.last = { at: nowIso(), jobs: jobs.length, on: jobs.filter(psJobOn).length, estimates: ctx.list.length, plan: plan.length };
    if (!plan.length) { PS.busy = false; return 0; }
    var want = {}; plan.forEach(function(p){ want[p.id] = 1; });
    var at = nowIso(), moved = 0, me = 0;
    return setLeads(function(list){
      var p2 = psPlan(list, jobs, projs, may, ctx).filter(function(p){ return want[p.id]; }); if (!p2.length) return null;
      var by = {}; p2.forEach(function(p){ by[p.id] = p; });
      moved = 0; me = 0; list = list.map(function(l){ var p = l && by[s(l.id)]; if (!p) return l; var x = Object.assign({}, l); psApply(x, p, at); moved++; if (p.kind === 'est') me++; return x; });
      LEADS_NOW = list; LEADS_SIG = ''; return list;
    }).then(function(ok){ PS.busy = false; if (ok && moved) { PS.n += moved - me; PS.ne += me; PS.last.moved = moved; LD_C.ref = null; redraw(); } return ok ? moved : 0; });
  }, function(e){ PS.busy = false; warn(e); return 0; });
}
W._gcPortalStage = { STAGE: PS_STAGE, EST_STAGE: ES_STAGE, run: function(){ return psRun(true); }, soon: function(){ later(function(){ try { psRun(true); } catch (e) { warn(e); } }, 400); },
  plan: function(list, jobs, plans){ return psPlan(list || rawLeads0(), arr(jobs), arr(crm().projects), null, esCtx(plans)); }, jobFor: psJobFor, jobOn: psJobOn,
  estFor: function(l, jobs, plans){ return esFor(l, esCtx(plans), arr(jobs), arr(crm().projects)); }, eligible: psEligible, estEligible: esEligible,
  state: function(){ return Object.assign({ moved: PS.n, movedEst: PS.ne, busy: PS.busy, se: Object.assign({}, SE.n) }, PS.last || {}); },
  start: seStart, active: seActive, openAt: seOpenAt, when: seWhen, pickable: sePickable, invite: seInvite, accept: seAccept, pick: sePick, give: seGive, decide: seDecide, rows: seRows, creator: seCreator,
  can: function(){ return { start: seCanStart(), invite: seCanInvite(), give: seCanGive(), needsOk: seNeedsOk(), pick: seCanPick(), role: seMyRole() }; } };
/* ── patch PORTALSTAGE (owner 12/10): "for estimator to start estimating he has to click from the lead in crm"; "if we start a lead and
   someone clicks on it makes an estimate then we're estimating and it's that person's lead"; "leads get assigned 48 hours or if that falls
   on weekend then the end of the next work day, office can see the lead to give to someone with admin approval immediately".
   📐 Start estimate / Open estimate (estimators, PMs, APMs, the office, admins — by role): opens the Estimate Builder (a phone: ⚡ Quick
   estimate) linked to the lead (leadId), moves the lead to Estimating at once ("→ Estimating (started by <user>)") and, on a lead
   nobody is assigned to, makes the person its estimator. 👤 Invite estimator… (admins, the lead estimator): a 🔔 notice + a work-hours
   text (bid-inbox ?estinvite=1 → _lib/jobassign.js leadInvite); the invited person sees ✅ Accept on the lead. 👤 Give to… : admins /
   owners give it directly (the usual "assigned to you" notice); the office asks — an ✅ Approvals card for the admins ("Office wants to
   give <lead> to <person>", Approve / Deny); approved → the estimator at once + the usual notice and text. 🙋 Pick up this lead: a lead
   nobody is assigned to, 48 hours after it came in (a Saturday / Sunday mark → Monday 5 PM Central), anyone with an estimator / PM /
   APM role takes it; the admins get a 🔔 notice (bid-inbox ?estpickup=1). Leads filter "🙋 Open to pick up". All in the lead's history. */
var SE = { id: '', ui: '', memo: {}, n: { start: 0, give: 0, ok: 0, no: 0, inv: 0, acc: 0, pick: 0 } };
var SE_ROLE = /estimat|project manager|\bpm\b|\bapm\b|assistant (pm|project)/i;
var SE_LEAD = /(lead|senior|sr\.?|chief|head) estimat|estimating (lead|manager|director)/i;
function seMemo(k, f){ var m = SE.memo[k]; if (m && Date.now() - m.at < 2000) return m.v; var v = f(); SE.memo[k] = { at: Date.now(), v: v }; return v; }
function seRoleTxt(u){ u = u || {}; return [u.role, u.profile, u.title, u.position].map(s).join(' '); }
function seMyRole(){ return seMemo('role', function(){ var r = ''; try { var m = W._gcMeNow; if (m && typeof W._gcRoleOf === 'function') r = s(W._gcRoleOf(m)); } catch (e) {}
  try { if (W._gcRP && typeof W._gcRP.role === 'function') r += ' ' + s(W._gcRP.role()); } catch (e) {} return r + ' ' + seRoleTxt(meUser()); }); }
function seOffice(){ return seMemo('off', function(){ return !isAdmin() && (officeAsg() || /\boffice\b/i.test(seMyRole())); }); }
function seCanStart(){ return seMemo('start', function(){ if (isAdmin() || seOffice()) return true; var all = false; try { all = myScope().kind === 'all'; } catch (e) {} return all || SE_ROLE.test(seMyRole()); }); }
function seCanInvite(){ return isAdmin() || SE_LEAD.test(seMyRole()); }
function seCanGive(){ return isAdmin() || seOffice(); }
function seCanPick(){ return SE_ROLE.test(seMyRole()); }
function seWho(v){ v = low(v); if (!v) return null; return users().filter(function(u){ return u && u.active !== false && s(u.name) && (low(u.name) === v || low(u.email) === v); })[0] || null; }
function sePeople(){ var seen = {}; return users().filter(function(u){ if (!u || u.active === false || !s(u.name) || seen[low(u.name)] || !SE_ROLE.test(seRoleTxt(u))) return false; seen[low(u.name)] = 1; return true; })
  .sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }); }
/* the person an estimate records as its maker (createdBy / by / uploadedBy / the ESTIN sender / the quick estimate's / the builder's Estimator) */
function seCreator(e){ if (!e) return null; var c = [e.createdBy, e.by, e.uploadedBy, e.estinBy, e.quick && e.quick.by, e.estimator, e.owner]; for (var i = 0; i < c.length; i++) { var u = seWho(c[i]); if (u) return u; } return null; }
/* the lead's estimator: set on a copy (x), with its own history line; never over someone already on the lead */
function seSet(x, u, at, by, why){
  x.estimator = s(u.name); if (s(u.email)) x.estimatorEmail = low(u.email); x.assignedAt = at; x.assignedBy = s(by); x.estAssignedVia = s(why).slice(0, 120);
  var a = arr(x.activity).slice(); a.push({ type: 'assign', text: ('📐 Estimator: ' + s(u.name) + ' — ' + s(why)).slice(0, 500), at: at, by: s(by) }); x.activity = a.slice(-200);
}
function seNote(x, text, by){ var a = arr(x.activity).slice(); a.push({ type: 'assign', text: s(text).slice(0, 500), at: nowIso(), by: s(by) || myName() }); x.activity = a.slice(-200); }
function seLead(id){ return rawLeads0().filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function seNotify(id){ var l = leads().filter(function(x){ return x && x.id === id; })[0] || seLead(id); if (!l) return; fn('bid-inbox?notify=1', { body: { lead: l, manual: true } }).then(function(r){ try { if (W._gcNoCellNote) W._gcNoCellNote(r, s(l.estimator)); } catch (e) {} }).catch(function(){}); }
function seRefreshAppr(){ try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} }
/* the lead's active estimate (not deleted / archived / void / lost): by leadId (or the lead's estimateId), the newest */
function seIndex(){
  var bl = []; try { bl = typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) {}
  var refs = [ESTS, crm().estimates, W._gcEstimatesState, bl], C = SE.ix;
  if (C && Date.now() - C.at < 3000 && refs.every(function(r, i){ return r === C.k[i]; })) return C;
  loadEsts();
  var dd = esDeadIds(), lead = {}, ids = {};
  esAll().forEach(function(e){ if (esGone(e, dd) || /^(lost|declined)/i.test(s(e.status))) return; ids[s(e.id)] = e;
    [e.leadId, e.gdocLeadId, e.estinLeadId].forEach(function(x){ x = s(x); if (!x) return; var o = lead[x]; if (!o || esStamp(e) > esStamp(o)) lead[x] = e; }); });
  SE.ix = { at: Date.now(), k: refs, lead: lead, id: ids }; return SE.ix;
}
function seActive(l){ if (!l) return null; var ix = seIndex(), e = ix.lead[s(l.id)] || null, x = s(l.estimateId) && ix.id[s(l.estimateId)]; if (x && (!e || esStamp(x) > esStamp(e))) e = x; return e; }
/* the pick-up clock: 48 hours after the lead came in; a Saturday / Sunday mark → the end of the next work day (Monday 5 PM, Central) */
function seChi(ms){ var o = {}; try { new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); } catch (e) {}
  return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour || 0) % 24, mi: +o.minute || 0, wd: s(o.weekday) }; }
function seChiUtc(y, mo, d, h, mi){ var want = Date.UTC(y, mo - 1, d, h, mi), g = want; for (var i = 0; i < 3; i++) { var p = seChi(g); g -= Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - want; } return g; }
function seOpenAt(l){
  var b = born(l); if (!b) return 0;
  var t = b + 48 * 3600000, p = seChi(t); if (p.wd !== 'Sat' && p.wd !== 'Sun') return t;
  var dt = new Date(Date.UTC(p.y, p.mo - 1, p.d + (p.wd === 'Sat' ? 2 : 1))); return seChiUtc(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), 17, 0);
}
function seWhen(ms){ var p = seChi(ms), far = Math.abs(ms - Date.now()) > 6 * 864e5; return p.wd + (far ? ' ' + p.mo + '/' + p.d : '') + ' ' + ((p.h % 12) || 12) + ':' + ('0' + p.mi).slice(-2) + ' ' + (p.h < 12 ? 'AM' : 'PM'); }
function seOpenLead(l){ return !!l && !dead(l) && !closed(l) && !l.archived && !l.mergedInto && !l.dismissed && !l.noBid; }
function sePickable(l, now){ if (!seOpenLead(l) || assignee(l)) return false; var oa = seOpenAt(l); return !!oa && (now || Date.now()) >= oa; }
function seMyInvite(l){ var me = low(myName()), em = myEmail(); return arr(l && l.estInvites).filter(function(i){ return i && i.state === 'open' && ((em && low(i.email) === em) || (me && low(i.name) === me)); })[0] || null; }

/* 📐 Start estimate: move to Estimating (forward only), the estimator if nobody is on the lead, then the builder linked to the lead */
function seOpenEst(e){ try { closeDrawer(); } catch (x) {} if (typeof W._gcOpenEstimate === 'function') { try { W._gcOpenEstimate(e.id); return; } catch (x) {} } if (W._gcEST3 && typeof W._gcEST3.open === 'function') { W._gcEST3.open(e.id); return; } goView('estimates'); }
function seOpenNew(l){
  var me = myName(), ctx = { leadId: s(l.id), by: me, name: s(l.name || l.title), client: s(l.client || l.contact || l.contactName), address: [l.address, l.city, l.state, l.zip].map(s).filter(Boolean).join(', ') };
  try { closeDrawer(); } catch (x) {}
  var E = W._gcEST3; if (E && typeof E.newEst === 'function') { try { E.newEst('', ctx); return true; } catch (x) { warn(x); } }
  if (W._gcQuickEst && typeof W._gcQuickEst.open === 'function') { W._gcQuickEst.open({ leadId: ctx.leadId }); return true; }
  goView('estimates'); return false;
}
function seStart(id){
  var l = seLead(id); if (!l) return Promise.resolve(false);
  if (!seCanStart()) { toast('Estimators, PMs, APMs, the office and admins start estimates.'); return Promise.resolve(false); }
  var e = seActive(l); if (e) { seOpenEst(e); return Promise.resolve('open'); }
  var me = myName() || myEmail() || 'someone', u = seWho(myEmail()) || seWho(me) || { name: me, email: myEmail() }, at = nowIso(), moved = false, mine = false;
  var p = patchLead(l.id, function(x){
    var from = stageOf(x), go = ES_FROM[from] && seOpenLead(x), take = !assignee(x) && seOpenLead(x);
    if (!go && !take) return false;
    if (go) { x.stage = ES_STAGE; x.stageChangedAt = at; x.estStageAt = at; x.estStartedBy = me; x.stageHistory = arr(x.stageHistory).concat([{ from: from, to: ES_STAGE, at: at, by: me, why: 'started by ' + me }]).slice(-60); moved = true; }
    if (take) { seSet(x, u, at, me, 'started the estimate from the lead'); mine = true; }
    x.updatedAt = at;
  });
  seOpenNew(l); SE.n.start++;
  return p.then(function(ok){ if (ok) toast('📐 Estimating — started by ' + me + (mine ? ' · you are the estimator' : '')); redraw(); return ok ? (moved ? 'moved' : 'assigned') : 'opened'; });
}
/* 👤 Invite estimator… (admins, the lead estimator) */
function seInvite(id, name){
  var u = seWho(name); if (!u || !seCanInvite()) return Promise.resolve(false);
  var me = myName(), at = nowIso();
  return patchLead(id, function(x){ var inv = arr(x.estInvites).filter(function(i){ return !(i && i.state === 'open' && low(i.email || i.name) === low(u.email || u.name)); });
    inv.push({ name: s(u.name), email: low(u.email), by: me, at: at, state: 'open' }); x.estInvites = inv.slice(-20); seNote(x, '👤 Invited ' + s(u.name) + ' to estimate (by ' + me + ')', me); })
    .then(function(ok){ if (!ok) { toast('Could not save — try again'); return false; } SE.n.inv++;
      var l = leads().filter(function(x){ return x && x.id === id; })[0] || seLead(id);
      fn('bid-inbox?estinvite=1', { body: { lead: l, email: low(u.email), name: s(u.name) } }).catch(function(){});
      toast('👤 ' + s(u.name) + ' is invited — 🔔 in the CRM, a text in work hours'); redraw(); return true; });
}
function seAccept(id){
  var me = myName(), u = seWho(myEmail()) || seWho(me) || { name: me, email: myEmail() }, at = nowIso(), taken = '';
  return patchLead(id, function(x){ var mi = seMyInvite(x); if (!mi) return false;
    if (s(x.estimator) && low(x.estimator) !== low(me)) { taken = s(x.estimator); return false; }
    x.estInvites = arr(x.estInvites).map(function(i){ return i === mi ? Object.assign({}, i, { state: 'accepted', doneAt: at }) : (i && i.state === 'open' ? Object.assign({}, i, { state: 'closed', doneAt: at }) : i); });
    seSet(x, u, at, me, 'accepted the invite from ' + s(mi.by)); })
    .then(function(ok){ toast(ok ? '✅ You are the estimator' : taken ? 'Already taken — ' + taken + ' is the estimator' : 'Could not save — try again'); if (ok) SE.n.acc++; redraw(); return ok; });
}
/* 🙋 Pick up this lead */
function sePick(id){
  if (!seCanPick()) { toast('Estimators, PMs and APMs pick up leads.'); return Promise.resolve(false); }
  var me = myName(), u = seWho(myEmail()) || seWho(me) || { name: me, email: myEmail() }, at = nowIso();
  return patchLead(id, function(x){ if (!sePickable(x)) return false; x.pickedUpAt = at; x.pickedUpBy = me; seSet(x, u, at, me, '🙋 picked it up (nobody was assigned by ' + seWhen(seOpenAt(x)) + ')'); })
    .then(function(ok){ if (!ok) { toast('Someone has it already'); redraw(); return false; } SE.n.pick++;
      var l = leads().filter(function(x){ return x && x.id === id; })[0] || seLead(id);
      fn('bid-inbox?estpickup=1', { body: { lead: l } }).catch(function(){});
      toast('🙋 It is yours — the admins are told'); redraw(); return true; });
}
/* 👤 Give to… : admins / owners at once; the office asks the admins (✅ Approvals) */
function seNeedsOk(){ return seOffice() && !isAdmin(); }
function seGive(id, name){
  var u = seWho(name); if (!u) return Promise.resolve(false);
  var me = myName(), at = nowIso();
  if (seNeedsOk()) return patchLead(id, function(x){ x.estGive = { name: s(u.name), email: low(u.email), by: me, byEmail: myEmail(), at: at }; seNote(x, '👤 Office asked to give it to ' + s(u.name) + ' — waiting for admin approval', me); })
    .then(function(ok){ toast(ok ? '⏳ Sent to the admins for approval — ' + s(u.name) + ' gets it when they approve' : 'Could not save — try again'); if (ok) SE.n.give++; seRefreshAppr(); redraw(); return ok ? 'asked' : false; });
  if (!isAdmin()) return Promise.resolve(false);
  return patchLead(id, function(x){ delete x.estGive; seSet(x, u, at, me, 'given by ' + me); })
    .then(function(ok){ toast(ok ? '👤 ' + s(u.name) + ' is the estimator' : 'Could not save — try again'); if (ok) { SE.n.give++; seNotify(id); } redraw(); return ok ? 'given' : false; });
}
function seDecide(id, yes){
  if (!isAdmin()) { toast('Only an admin approves the office’s pick.'); return Promise.resolve(false); }
  var me = myName(), at = nowIso(), g0 = null;
  return patchLead(id, function(x){ var g = x.estGive; if (!g) return false; g0 = g; delete x.estGive;
    x.estGiveLog = arr(x.estGiveLog).concat([Object.assign({}, g, { state: yes ? 'approved' : 'denied', decidedBy: me, decidedAt: at })]).slice(-20);
    if (yes) { var u = seWho(g.email) || seWho(g.name) || { name: g.name, email: g.email }; seSet(x, u, at, me, 'the office (' + s(g.by) + ') asked, approved by ' + me); }
    else seNote(x, '✕ The office’s pick (' + s(g.name) + ', asked by ' + s(g.by) + ') was denied by ' + me, me); })
    .then(function(ok){ if (!ok) { seRefreshAppr(); return false; } if (yes) { SE.n.ok++; seNotify(id); } else { SE.n.no++;
        try { if (W._gcNotify && g0 && (g0.byEmail || g0.by)) W._gcNotify(g0.byEmail || g0.by, { kind: 'info', quiet: true, title: 'Lead pick denied', body: 'An admin did not approve ' + s(g0.name) + ' for this lead.', link: '#leads' }); } catch (e) {} }
      toast(yes ? '✅ ' + s(g0 && g0.name) + ' is the estimator — told in the CRM, a text in work hours' : '✕ Denied — the office sees it on the lead'); seRefreshAppr(); redraw(); return true; });
}
/* ✅ Approvals: the office's picks, for the admins */
function seGives(){ return rawLeads0().filter(function(l){ return l && l.estGive && s(l.estGive.name) && !dead(l); }); }
function seRows(sc){
  if (!isAdmin() || (sc && sc.kind && sc.kind !== 'admin')) return [];
  return seGives().map(function(l){ var g = l.estGive, nm = s(l.name || l.title) || 'a lead', id = s(l.id);
    return { key: 'estgive:' + id, id: id, src: 'bp', group: 'other', kind: 'lead_give', kindL: 'Lead assignment', icon: '👤',
      title: 'Office wants to give ' + nm + ' to ' + s(g.name), by: s(g.by), pid: '', job: nm, pm: '', step: 'admin', waits: 'an admin', since: Date.parse(g.at) || 0, clock: '', amount: 0, mine: true, escalated: false,
      chain: 'Asked by ' + s(g.by) + ' · ' + s(g.name) + ' becomes the estimator and gets the 🔔 notice and a work-hours text when you approve',
      approve: { l: '✅ Approve', f: function(){ return seDecide(id, true); } }, coiDeny: { l: '✕ Deny', f: function(){ return seDecide(id, false); } },
      open: { l: '📋 Open lead', f: function(){ goView('leads'); later(function(){ try { openDrawer(id); } catch (e) { warn(e); } }, 400); } }, doc: null };
  });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(seRows);
function seSetAdd(r){
  try { if (!r || !r.groups || !isAdmin()) return r; var L = seGives(); if (!L.length) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    L.forEach(function(l){ var id = 'estgive_' + s(l.id); if (have[id]) return; have[id] = 1; n++;
      g.push({ id: id, title: '👤 Office wants to give ' + s(l.name || l.title) + ' to ' + s(l.estGive.name), sub: '✅ Approve or ✕ Deny in ✅ Approvals', act: { l: '✅ Approve', f: function(){ return seDecide(l.id, true); } } }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' lead pick' + (n === 1 ? '' : 's') + ' from the office'; }
  } catch (e) { warn(e); }
  return r;
}
function seWrapSet(){ var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcPS) return; var w = function(){ return seSetAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {} w.__gcPS = true; W._gcApprovalSet = w; seRefreshAppr(); }
seWrapSet(); (W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, seWrapSet, 3000);
/* the lead panel's box (Status) and the list row's 📐 */
function seBox(l){
  if (!l || dead(l)) return '';
  var b = [], n = [], now = Date.now(), open = seOpenLead(l), un = !assignee(l);
  if (open && seCanStart()) { var e = seActive(l); b.push('<button type="button" class="b pri" data-d="startest" data-gcl-startest="' + (e ? 'open' : 'start') + '" title="' + (e ? 'Open ' + esc(esName(e)) : 'Opens the Estimate Builder linked to this lead and moves it to 📐 Estimating' + (un ? ' — you become its estimator' : '')) + '">' + (e ? '📐 Open estimate' : '📐 Start estimate') + '</button>'); }
  if (open && seCanInvite()) b.push('<button type="button" class="b" data-d="seinv">👤 Invite estimator…</button>');
  if (open && seCanGive()) b.push('<button type="button" class="b" data-d="segive" title="' + (seNeedsOk() ? 'An admin approves it first' : 'Admins give it directly') + '">👤 Give to…</button>');
  var mi = open ? seMyInvite(l) : null;
  if (mi) { if (s(l.estimator) && low(l.estimator) !== low(myName())) n.push('<span class="note">👤 You were invited — ' + esc(l.estimator) + ' took it.</span>'); else b.push('<button type="button" class="b gold" data-d="seacc" title="Invited by ' + esc(mi.by) + '">✅ Accept — be the estimator</button>'); }
  if (open && un) { var oa = seOpenAt(l);
    if (oa && now >= oa && seCanPick()) b.push('<button type="button" class="b gold" data-d="sepick">🙋 Pick up this lead</button>');
    else if (oa && (seCanPick() || seCanGive())) n.push('<span class="note" data-gcl-pickat="' + oa + '">🙋 ' + (now >= oa ? 'Open to pick up now' : 'Open to pick up ' + esc(seWhen(oa))) + '</span>'); }
  if (l.estGive && s(l.estGive.name)) n.push('<span class="note" data-gcl-give-wait>⏳ Waiting for admin approval: give to <b>' + esc(l.estGive.name) + '</b> (asked by ' + esc(l.estGive.by) + ')</span>');
  var pick = '';
  if (SE.id === s(l.id) && (SE.ui === 'invite' || SE.ui === 'give')) {
    var inv = SE.ui === 'invite', pp = sePeople();
    pick = '<div class="row gcl-se-pick" data-gcl-se-pick="' + SE.ui + '"><select data-d="sewho" aria-label="' + (inv ? 'Invite who' : 'Give to who') + '"><option value="">' + (inv ? '👤 Invite who?' : '👤 Give to who?') + '</option>'
      + pp.map(function(u){ var ld = loadOf(u.name); return '<option value="' + esc(u.email || u.name) + '">' + esc(u.name) + ' — ' + esc(s(u.role) || s(u.profile)) + ' · ' + ld.leads + ' leads</option>'; }).join('') + '</select>'
      + '<button type="button" class="b pri" data-d="sesend">' + (inv ? '🔔 Send invite' : seNeedsOk() ? '⏳ Ask an admin' : '👤 Give') + '</button><button type="button" class="b" data-d="sex">Cancel</button></div>';
  }
  if (!b.length && !n.length && !pick) return '';
  return '<div class="gcl-se" data-gcl-se>' + (b.length ? '<div class="row">' + b.join('') + '</div>' : '') + (n.length ? '<div class="row">' + n.join(' ') + '</div>' : '') + pick + '</div>';
}
function seClick(k, l, t){
  if (k === 'startest') return seStart(l.id);
  if (k === 'seinv' || k === 'segive') { SE.id = s(l.id); SE.ui = k === 'seinv' ? 'invite' : 'give'; return openDrawer(l.id); }
  if (k === 'sex') { SE.id = ''; SE.ui = ''; return openDrawer(l.id); }
  if (k === 'sesend') { var sel = D.querySelector('#gcl-drawer [data-d="sewho"]'), v = s(sel && sel.value); if (!v) { toast('Pick a person first'); return; }
    var ui = SE.ui; SE.id = ''; SE.ui = ''; return (ui === 'invite' ? seInvite(l.id, v) : seGive(l.id, v)).then(function(){ if (UI.open === l.id) openDrawer(l.id); }); }
  if (k === 'seacc') return seAccept(l.id).then(function(){ if (UI.open === l.id) openDrawer(l.id); });
  if (k === 'sepick') return sePick(l.id).then(function(){ if (UI.open === l.id) openDrawer(l.id); });
}
function seRowBtn(l){ try { if (!seOpenLead(l) || !seCanStart()) return ''; var e = seActive(l), t = e ? '📐 Open estimate' : '📐 Start estimate'; return '<button type="button" class="gclu-nb" data-gcl-se-row="' + esc(l.id) + '" title="' + t + '" aria-label="' + t + '">📐</button>'; } catch (x) { return ''; } }
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-gcl-se-row]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); seStart(b.getAttribute('data-gcl-se-row')); }, true);
"""
src = once(src, "W._gcBidBoardMigrate = { run:", PS + "W._gcBidBoardMigrate = { run:", 'bid board migrate')
src = once(src, "  try { bbMigrate(); } catch (e) { warn(e); }\n}", "  try { bbMigrate(); } catch (e) { warn(e); }\n  try { psRun(); } catch (e) { warn(e); }   " + MARK + " */\n}", 'luTick')

# 5. the bid-portal job list fetched again (after every post, BSFILL adoption shows there too) → the rules run at once
src = once(src, "JOBS.busy = fn('bid-hub?jobs=1').then(function(r){ JOBS.list = arr(r && r.jobs); JOBS.at = Date.now(); JOBS.busy = null; QA.at = 0; return JOBS.list; }",
           "JOBS.busy = fn('bid-hub?jobs=1').then(function(r){ JOBS.list = arr(r && r.jobs); JOBS.at = Date.now(); JOBS.busy = null; QA.at = 0; try { if (W._gcPortalStage) W._gcPortalStage.soon(); } catch (e) {} " + MARK + " */ return JOBS.list; }", 'bidpost jobs')

# 6. the classic lead form's stage list
src = once(src, 'H5=["New Lead","Contacted","Site Visit","Estimate Sent","Negotiating","Won","Lost"]', 'H5=["New Lead","Contacted","Site Visit","On Portal","Estimating","Estimate Sent","Negotiating","Won","Lost"]' + MARK + ' */', 'classic form')

# 7. the CRM's own "estimate sent → Estimate Sent" moves (send from the CRM, upload, Google Docs) also move On Portal / Estimating
src = once(src, "/^(new lead|new|lead|contacted|site visit|)$/i", "/^(new lead|new|lead|contacted|site visit|on portal|estimating|)$/i", 'estimate sent moves', 3)

# 8. the 🧭 send-to-PM page's stage names (the server's sendpm.js says the same)
src = once(src, SP_A, SP_B + '   ' + MARK + ' */', 'sendpm page')

# 9. the 📊 Lead scoreboard's page copy of leadscore.js (word for word)
src = once(src, LS_A, LS_B, 'leadscore copy')
src = once(src, LS_C, LS_D, 'leadscore copy label')

# 10. the Estimate Builder (EST3): a new estimate started from a lead carries the lead (leadId) and its maker (createdBy)
src = once(src, "function newEst(pid){\n  if (W._gcQuickEst && W._gcQuickEst.want()) { W._gcQuickEst.open({ pid: s(pid) }); return; }",
           "function newEst(pid, ctx){   " + MARK + ": + ctx { leadId, by, name, client, address } — 📐 Start estimate on a lead */\n  ctx = ctx || {}; var lid = s(ctx.leadId);\n  if (W._gcQuickEst && W._gcQuickEst.want()) { W._gcQuickEst.open(lid ? { pid: s(pid), leadId: lid } : { pid: s(pid) }); return; }", 'est3 newEst')
src = once(src, "\n    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}",
           "\n    if (lid) { if (!M.sess) newSess(''); M.sess.leadId = lid; M.sess.by = s(ctx.by); var fill = function(){ try { [['ej-name', ctx.name], ['ej-gc', ctx.client], ['ej-address', ctx.address]].forEach(function(f){ var el = D.getElementById(f[0]); if (el && !el.value && s(f[1])) el.value = s(f[1]); }); } catch (e) {} }; fill(); later(fill, 400); later(fill, 1200); }   " + MARK + " */"
           "\n    try { var n2 = D.getElementById('ej-name'); if (n2) n2.focus(); } catch (e) {}", 'est3 newEst lead')
src = once(src, "  if (rec) { if (!rec._pricedAt) rec._pricedAt = rec.firstSavedAt || nowIso(); if (sess.pid && !rec.pid) { rec.pid = sess.pid; } }\n",
           "  if (rec) { if (!rec._pricedAt) rec._pricedAt = rec.firstSavedAt || nowIso(); if (sess.pid && !rec.pid) { rec.pid = sess.pid; } }\n  leadStamp(rec, sess);   " + MARK + " */\n", 'est3 save stamp')
src = once(src, "function autosaveTick(){\n",
           "function leadStamp(rec, sess){ try { if (!rec || !sess || !sess.leadId) return; var ch = false; if (!s(rec.leadId)) { rec.leadId = sess.leadId; ch = true; } if (!s(rec.createdBy) && s(sess.by)) { rec.createdBy = sess.by; ch = true; } if (ch) setCrm(rec); } catch (e) { warn(e); } }   " + MARK + ": the lead it was started from */\n"
           "function autosaveTick(){\n  if (M.sess && M.sess.leadId) leadStamp(curRec(), M.sess);   " + MARK + ": the builder's own Save box too */\n", 'est3 tick')
src = once(src, "session: M.sess ? { id: M.sess.id, pid: M.sess.pid }", "session: M.sess ? { id: M.sess.id, pid: M.sess.pid, leadId: s(M.sess.leadId) }", 'est3 status')

# 11. the lead panel: the box under the stage (Start / Open estimate, Invite, Give to…, Accept, Pick up); its clicks; the office's Assign ▾ asks
src = once(src, "(!contacted(l) && !closed(l) ? '<button type=\"button\" class=\"b\" data-d=\"contacted\">✅ Contacted</button>' : '') + '</div>'\n    + '<div class=\"row gcl-prio-row\">",
           "(!contacted(l) && !closed(l) ? '<button type=\"button\" class=\"b\" data-d=\"contacted\">✅ Contacted</button>' : '') + '</div>'\n    + seBox(l)   " + MARK + " */\n    + '<div class=\"row gcl-prio-row\">", 'drawer box')
src = once(src, "  var k = t.getAttribute('data-d'), l = cur(); if (!l) return;\n  if (k === 'x') return closeDrawer();",
           "  var k = t.getAttribute('data-d'), l = cur(); if (!l) return;\n  if (k === 'x') return closeDrawer();\n  if (/^(startest|seinv|segive|sex|sesend|seacc|sepick)$/.test(k)) { seClick(k, l, t); return; }   " + MARK + " */", 'drawer click')
src = once(src, "  if (k === 'assign' && t.value) assign(l.id, t.value).then(function(){ openDrawer(l.id); });",
           "  if (k === 'assign' && t.value) { if (seNeedsOk()) seGive(l.id, t.value).then(function(){ openDrawer(l.id); }); else assign(l.id, t.value).then(function(){ openDrawer(l.id); }); }   " + MARK + ": the office asks an admin */", 'drawer assign')

# 12. the list row's 📐
src = once(src, "    + (function(){ try { return W._gcBidPost && W._gcBidPost.canPost({ leadId: l.id }) ? '<button type=\"button\" class=\"gclu-nb\" data-gclu-bp=\"' + id + '\"",
           "    + seRowBtn(l)   " + MARK + " */\n    + (function(){ try { return W._gcBidPost && W._gcBidPost.canPost({ leadId: l.id }) ? '<button type=\"button\" class=\"gclu-nb\" data-gclu-bp=\"' + id + '\"", 'row button')

# 13. the Leads filter chip "🙋 Open to pick up"
src = once(src, "  if (UI.un && assignee(l)) return false;\n  if (UI.wk)", "  if (UI.un && assignee(l)) return false;\n  if (UI.pk && !sePickable(l, now)) return false;   " + MARK + " */\n  if (UI.wk)", 'chip pass')
src = once(src, "['un', 'wk', 'd7', 'nc', 'exp', 'closed', 'imp', 'arch'].forEach(function(k){ UI[k] = false; })", "['un', 'pk', 'wk', 'd7', 'nc', 'exp', 'closed', 'imp', 'arch'].forEach(function(k){ UI[k] = false; })", 'clear filters')
src = once(src, "function anyFilter(){ return !!(UI.k || UI.un || ", "function anyFilter(){ return !!(UI.k || UI.un || UI.pk || ", 'any filter')
src = once(src, "JSON.stringify([UI.k, UI.un, UI.wk,", "JSON.stringify([UI.k, UI.un, UI.pk, UI.wk,", 'model key')
src = once(src, "      + chipB('un', '👤 Unassigned', UI.un)", "      + chipB('un', '👤 Unassigned', UI.un)\n      + chipB('pk', '🙋 Open to pick up', UI.pk, 'Nobody assigned 48 hours after it came in (a weekend mark: Monday 5 PM) — anyone estimating may pick it up')   " + MARK + " */", 'chip')
src = once(src, "else if (k === 'un' || k === 'wk') UI[k] = !UI[k];", "else if (k === 'un' || k === 'wk' || k === 'pk') UI[k] = !UI[k];", 'chip click')

open(path, 'w', encoding='utf-8').write(src)
print('PORTALSTAGE: patched')
