/* ============================================================================
   GrayCo — 📢 READY TO POST.   netlify/functions/_lib/ppready.js   (patch PPLOGIN)

   Owner (12/8): once a bid lead's plans are in (📐 plan pickup), the bid portal job is prepared — "no duplicates".
   One draft per lead (gc_lead_inbox_kv gc_portal_ready, service-only): the bid portal form filled in the CRM's own way
   (_lib/bsfill.js fill: title, address, our bid due and the subs' due one business day before, the plan-room link,
   scope, project type, owner / GC, site walk, questions due, estimator / PM) and the lead's pulled plans, specs and
   addenda — never a bid form or anything staff only (those stay in the CRM, 🔒).
   It shows on ✅ Approvals as "📢 Ready to post: <lead> — N plans, M specs" for the Owners and the bid's estimator (the
   Owners + the office when nobody is assigned or the bid is held), told the normal way once (_lib/ppalert.js, quiet hours).
     📢 Post            → bid-hub's own postjob (the same save as 📢 Put on bid portal; private: invited subs only)
     ✏️ Review          → the 📢 Put on bid portal form, filled in (the CRM page)
     ✕ Not for portal  → dismissed and logged; it stays dismissed (later pulls never bring it back)
   Never a second job: a bid job already linked to the lead, with the same plan-room project link, or bsfill dupOf (the same
   CRM link, or title + street address) → only the NEW plans / addenda, as an addendum (bid-hub op 'addendum'); never posted
   again. Re-runs update the open draft.

   Interface: refresh(item, ctx) · list(ctx) · post(itemId, who, ctx) · dismiss(itemId, who, ctx) · view(draft)
   ctx = { get(), cas(fn), files(itemId), jobs(), users(), notify(ev), postjob(who, body), addendum(who, body), copy(file), now() }
   ========================================================================== */
'use strict';
const KEY = 'gc_portal_ready';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function BSF(){ return require('./bsfill.js'); }
function PPL(){ return require('./planpick.js'); }
const GONE = /^(deleted|archived)$/i;

function kindOf(f){ const k = low(f && (f.kind || f.category)); return k === 'specs' ? 'specs' : k === 'addenda' ? 'addenda' : k === 'bidform' ? 'bidform' : 'plans'; }
/* what may go on the portal: stored in the CRM, not a link, never staff only (bid forms) */
function postable(files){ return arr(files).filter(f => f && !f.linkOnly && /^sb:crm-files\//.test(s(f.ref)) && !PPL().isStaffOnly(f) && kindOf(f) !== 'bidform'); }
function countsOf(files){ const c = { plans: 0, specs: 0, addenda: 0 }; arr(files).forEach(f => { c[kindOf(f)] = (c[kindOf(f)] || 0) + 1; }); return c; }
function projKey(url){ try { const u = new URL(url), m = /\/projects\/(\d+)(\/|$)/.exec(u.pathname); return m ? low(u.hostname).replace(/^www\./, '') + '#' + m[1] : ''; } catch (e) { return ''; } }

/* the open bid job this lead already has (or would duplicate) */
function jobFor(it, jobs){
  const live = arr(jobs).filter(j => j && s(j.id) && !j.deleted && !GONE.test(s(j.status)));
  const lid = s(it.leadId), pks = arr(it.plansLinks).map(l => projKey(s(l && l.url))).filter(Boolean);
  const hit = live.find(j => (lid && s(j.crmLeadId) === lid) || (s(j.leadInbox && j.leadInbox.id) === s(it.id)))
    || live.find(j => pks.length && arr(j.plansLinks).some(l => pks.indexOf(projKey(s(l && (l.url || l)))) >= 0));
  if (hit) return { job: hit, why: 'linked' };
  const d = BSF().dupOf({ title: s(it.title), address: addressOf(it), crmLeadId: lid }, live);
  return d ? { job: live.find(j => s(j.id) === d.id), why: d.why } : null;
}
function addressOf(it){ return BSF().addrJoin({ address: s(it.address), city: s(it.city), state: s(it.state) }); }

/* the bid portal form, filled in the CRM's way (bsfill fill on the lead) */
function bodyOf(it, users){
  const rec = Object.assign({}, it, { name: s(it.title), address: s(it.address) });
  let F = {}; try { F = BSF().fill({ kind: 'lead', id: s(it.id), rec }, { users: arr(users), leads: [rec], projects: [], estimates: [] }); } catch (e) { F = {}; }
  const links = arr(it.plansLinks).filter(l => /^https:\/\//.test(s(l && l.url))).slice(0, 6).map(l => ({ url: s(l.url), label: s(l.label) || 'Plan room' }));
  const pm = obj(F.pm), est = obj(F.estimator);
  const details = {}; if (F.projectType) details.projectType = F.projectType; if (F.ownerGc) details.ownerGc = F.ownerGc; if (F.siteWalk) details.siteWalk = F.siteWalk; if (F.questionsDue) details.questionsDue = F.questionsDue;
  return { title: s(F.title || it.title).slice(0, 200), address: s(F.address || addressOf(it)).slice(0, 240), due: s(F.bidDueDate), dueTime: s(F.bidDueTime), ourDue: s(F.ourDue), ourDueTime: s(F.ourDueTime),
    scope: s(F.scope || it.scope).slice(0, 20000), trades: arr(F.tradesSuggested).slice(0, 20), visibility: 'private', links, leadId: s(it.leadId),
    pmName: s(pm.name), pmEmail: low(pm.email), estimator: s(est.name), estimatorEmail: low(est.email || it.estimatorEmail), details };
}

/* after a pickup / a change: make or update the lead's one draft → { state, mode, alerted } */
async function refresh(it, ctx){
  if (!it || !s(it.id)) return { state: 'none' };
  const id = s(it.id), files = postable(await ctx.files(id));
  if (!files.length) return { state: 'none', why: 'no plans to post yet' };
  const jobs = await ctx.jobs(); if (jobs === null) return { state: 'none', why: 'the bid portal could not be read' };
  const users = await ctx.users();
  const m = jobFor(it, jobs), job = m && m.job;
  const posted = job && job.draft !== true && low(job.status) !== 'draft';
  let out = null, ev = null;
  await ctx.cas(v => {
    v = obj(v); v.drafts = obj(v.drafts); const was = v.drafts[id] ? Object.assign({}, v.drafts[id]) : null, at = new Date(ctx.now()).toISOString();
    if (was && was.state === 'dismissed') { out = { state: 'dismissed' }; return undefined; }
    const sent = {}; arr(job && job.crmFileRefs).concat(arr(was && was.postedRefs)).forEach(r => { sent[s(r)] = 1; });
    const mode = posted ? 'addendum' : 'post', want = mode === 'addendum' ? files.filter(f => !sent[s(f.ref)]) : files;
    if (!want.length) { if (was && was.state === 'open') { v.drafts[id] = Object.assign(was, { state: 'posted', jobId: s(job && job.id) || was.jobId, updatedAt: at, note: 'already on the bid portal' }); out = { state: 'posted' }; return v; } out = { state: was ? was.state : 'none', why: 'nothing new for the bid portal' }; return undefined; }
    if (was && was.state === 'posted' && mode === 'post') { out = { state: 'posted', why: 'posted before — never posted again' }; return undefined; }   /* the job was taken off since: a person puts it back */
    const d = Object.assign({}, was || { id, itemId: id, createdAt: at, log: [] }, {
      state: 'open', mode, jobId: s(job && job.id), jobTitle: s(job && job.title), dupWhy: s(m && m.why), leadTitle: s(it.title).slice(0, 200), leadId: s(it.leadId),
      estimatorEmail: low(it.estimatorEmail), held: !!(it.hold && it.hold.state === 'held'), bidDue: s(it.bidDue),
      body: bodyOf(it, users), files: want.map(f => ({ ref: s(f.ref), name: s(f.name).slice(0, 160), type: s(f.type), size: +f.size || 0, kind: kindOf(f), addendum: +f.addendum || 0 })),
      counts: countsOf(want), updatedAt: at });
    const fresh = !was || was.state !== 'open' || was.mode !== mode;
    if (fresh) d.log = arr(d.log).concat([{ at, what: mode === 'addendum' ? 'new plans for the posted bid job' : 'prepared' }]).slice(-30);
    v.drafts[id] = d;
    const ks = Object.keys(v.drafts).sort((a, b) => s(v.drafts[b].updatedAt).localeCompare(s(v.drafts[a].updatedAt))); ks.slice(600).forEach(k => { if (v.drafts[k].state !== 'dismissed') delete v.drafts[k]; });
    out = { state: 'open', mode, files: want.length, fresh };
    ev = { kind: 'ready', mode, item: { id, leadId: s(it.leadId), title: s(it.title), estimatorEmail: s(it.estimatorEmail), hold: it.hold }, counts: d.counts, refs: want.map(f => s(f.ref)) };
    return v;
  });
  if (ev) { try { out.alert = await ctx.notify(ev); } catch (e) { out.alertError = s(e && e.message); } }   /* once per draft (ppalert's key), quiet hours there */
  return out;
}

/* who sees / acts on a draft: Owners / executives all; the bid's estimator; the office when nobody is assigned or it is held */
/* patch SUBAUTO (owner 12/9: "Owners, office, and the estimator on the bid" take a ready draft from there): the office and the bid's estimator
   (by e-mail, whatever their role says) see, post and edit every draft too. Who is TOLD about a draft is unchanged (_lib/ppalert.js). */
function bidEst(d, R){ return !!s(R.email) && low(R.email) === low(d.estimatorEmail); }
function canSee(d, R){ R = obj(R); if (d && d.group === 'bid') return !!(R.owner || R.adm || R.exec || bidEst(d, R) || (s(R.email) && low(R.email) === low(d.askedBy)));   /* patch BPREADY: the admins' card — its estimator and whoever sent it see it too */
  if (d && d.kind === 'p10') return !!(R.owner || R.exec || P10C().mine(d, R)); if (R.owner || R.exec || R.office) return true; return bidEst(d, R); }   /* patch RESBIDS: a ⭐ P10 card — the person it is for + the Owners */
function canPost(d, R){ R = obj(R); if (d && d.group === 'bid') return !!R.adm;   /* patch BPREADY (owner 12/28: "9 needs approval for portal to admin"): the Owner / Admin ROLE only */
  if (d && d.kind === 'p10') return canSee(d, R); return !!(R.owner || R.exec || R.office || bidEst(d, R)); }
function P10C(){ return require('./p10card.js'); }
function view1(d, R){ return { kind: s(d.kind) || 'ready', urgent: !!d.urgent, invite: d.kind === 'p10' ? arr(d.invite) : undefined, forWhy: d.kind === 'p10' ? s(d.forWhy) : undefined,   /* patch RESBIDS: ⭐ P10 card */
  id: d.id, state: d.state, mode: d.mode, title: (d.kind === 'p10' ? '⭐ Priority 10 — post it?' : '📢 ' + (d.mode === 'addendum' ? 'New for the bid portal' : 'Ready to post')) + ': ' + s(d.leadTitle) + ' — ' + label(d.counts), leadTitle: d.leadTitle, leadId: d.leadId, jobId: d.jobId, jobTitle: d.jobTitle,
  bidDue: d.bidDue, counts: d.counts, files: arr(d.files).map(f => ({ name: f.name, kind: f.kind, addendum: f.addendum })), body: d.body, updatedAt: d.updatedAt, createdAt: d.createdAt, canPost: canPost(d, R), estimatorEmail: d.estimatorEmail }; }
/* patch BPREADY: the admins' card, with what is missing (the plan room's address: the Admin role only) */
function viewBid(d, R){ const v = view1(d, R), BR = require('./bidready.js'), day = BR.ct(Date.now()).day, n = BR.needs(d, day); return Object.assign(v, { group: 'bid', prio: +d.prio || 0, title: s(d.leadTitle), needs: n, complete: !n.some(x => x.must), plans: { state: s(obj(d.plans).state) || 'none', why: s(obj(d.plans).why) },
  files: arr(d.files).map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, kind: f.kind })), held: arr(d.held).map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size })), links: arr(d.links).map(x => R && R.adm ? x : { label: s(x.label) || 'Plans link' }), room: d.room ? (R && R.adm ? d.room : { name: s(d.room.name), askAdmin: true }) : null, waiting: !v.canPost, off: undefined }); }
function view(d, R){ return d && d.group === 'bid' ? viewBid(d, R) : view1(d, R); }
function label(c){ c = obj(c); const n = (+c.plans || 0) + (+c.addenda || 0), sp = +c.specs || 0; return n + ' plan' + (n === 1 ? '' : 's') + ', ' + sp + ' spec' + (sp === 1 ? '' : 's'); }
async function list(R, ctx){ const v = obj(await ctx.get()), D = obj(v.drafts), open = Object.keys(D).map(k => D[k]).filter(d => d && d.state === 'open'), has = {}; open.forEach(d => { if (d.group === 'bid') { has[s(d.leadId)] = 1; has['LEADIN-' + s(d.leadId).replace(/^LI-/, '')] = 1; } });
  /* patch BPREADY: a lead with an admins' card shows that one card, not the plan pickup's draft of the same job too */
  return open.filter(d => canSee(d, R) && !(d.group !== 'bid' && d.mode === 'post' && (has[s(d.leadId)] || has['LEADIN-' + s(d.itemId).replace(/^LI-/, '')]))).sort((a, b) => ((b.group === 'bid') - (a.group === 'bid')) || (a.group === 'bid' ? s(a.bidDue || '9999').localeCompare(s(b.bidDue || '9999')) : s(b.updatedAt).localeCompare(s(a.updatedAt)))).slice(0, 200).map(d => view(d, R)); }

/* 📢 Post: postjob (a new job) or the new files as an addendum (a posted job) — never a second job */
async function post(id, R, ctx, o){
  const v = obj(await ctx.get()), d = obj(obj(v.drafts)[s(id)]);
  if (!d.id) return { code: 404, error: 'That draft is gone.' };
  if (d.state !== 'open') return { code: 409, error: d.state === 'dismissed' ? 'Marked “not for portal”.' : 'Already on the bid portal.' };
  if (!canPost(d, R)) return { code: 403, error: d.group === 'bid' ? 'Waiting for an admin: only an Owner or Admin puts it on the bid portal.' : 'An Owner, the office or the bid’s estimator posts it.' };
  if (d.group === 'bid') return postBid(d, R, ctx, o);   /* patch BPREADY */
  const who = { ok: true, email: low(R.email), name: s(R.name), admin: !!(R.owner || R.exec), estimator: !!R.estimator || bidEst(d, R), office: !!R.office, canInvite: true };   /* patch SUBAUTO: the bid's estimator posts as its estimator */
  let r, refs = arr(d.files).map(f => f.ref);
  if (d.mode === 'addendum') {
    if (!s(d.jobId)) return { code: 409, error: 'The bid job is not there any more.' };
    const files = [], left = [];
    for (const f of arr(d.files)) { let c = null; try { c = await ctx.copy(f); } catch (e) { c = null; } if (c && c.fileRef) files.push({ name: c.name || f.name, size: c.size || f.size, type: c.type || f.type, fileRef: c.fileRef }); else left.push(f.name); }
    const nums = arr(d.files).map(f => +f.addendum || 0).filter(Boolean);
    r = await ctx.addendum(who, { jobId: d.jobId, num: nums.length ? Math.max.apply(null, nums) : undefined, title: nums.length ? 'Addendum ' + Math.max.apply(null, nums) : 'New plans from the plan room', text: 'New from the plan room: ' + arr(d.files).map(f => f.name).slice(0, 20).join(', ') + '.', files });
    if (r && r.code) return r;
    r = Object.assign({ jobId: d.jobId, addendum: r && r.num, notCopied: left }, r || {});
  } else {
    const b = Object.assign({}, obj(d.body), { jobId: s(d.jobId), inboxItem: d.kind === 'p10' ? '' : s(d.itemId || d.id) /* patch PRIO10: the gate finds the lead by its inbox item too */, via: d.kind === 'p10' ? 'p10card' : 'ready' /* patch RESBIDS: a residential lead is never posted from the automation's draft (bid-hub refuses it); a ⭐ P10 card is a person's review */, files: arr(d.files).map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, category: f.kind === 'specs' ? 'Specs' : 'Plans' })) });
    r = await ctx.postjob(who, b);
    if (r && r.code) return r;
    /* patch RESBIDS: a ⭐ P10 card — the subs ticked on it are invited now, exactly as a normal 📢 post does (bid-hub op invite: its ✅ Approvals
       e-mail gate, data-entry pause, quiet hours); nothing before ✅ Post it */
    const ivE = d.kind === 'p10' ? arr(d.invite).filter(x => x && x.selected !== false && s(x.email)).map(x => low(x.email)) : [];
    if (ivE.length && r && r.jobId && ctx.invite) { try { const iv = await ctx.invite(who, { jobId: r.jobId, emails: ivE }); r = Object.assign({}, r, { invited: iv && !iv.code ? (+iv.invited || 0) : 0, inviteError: iv && iv.code ? s(iv.error) : undefined }); } catch (e) { r = Object.assign({}, r, { inviteError: s(e && e.message) }); } }
  }
  const at = new Date(ctx.now()).toISOString();
  await ctx.cas(v2 => { v2 = obj(v2); v2.drafts = obj(v2.drafts); const x = v2.drafts[s(id)]; if (!x) return undefined;
    Object.assign(x, { state: 'posted', jobId: s(r && r.jobId) || x.jobId, postedAt: at, postedBy: s(R.title) || 'staff', postedRefs: arr(x.postedRefs).concat(refs).slice(-400), updatedAt: at });
    x.log = arr(x.log).concat([{ at, what: x.mode === 'addendum' ? '📎 added to the bid job as an addendum' : '📢 posted', by: s(R.title) || 'staff' }]).slice(-30); return v2; });
  return { ok: true, mode: d.mode, invited: r && r.invited, inviteError: r && r.inviteError, jobId: s(r && r.jobId) || d.jobId, created: !!(r && r.created), files: r && (r.files || arr(r.files).length), addendum: r && r.addendum };
}
/* patch BPREADY: ✅ an admin posts the filled-in card. o.vis 'public' | 'private' (bid-hub refuses public without working plans); the ticked subs are
   invited by the normal invite, never without plans */
async function postBid(d, R, ctx, o){
  o = obj(o); const BR = require('./bidready.js'), id = s(d.id), at0 = new Date(ctx.now()).toISOString();
  if (!(await BR.isAdmin({ email: R.email }))) return { code: 403, error: 'Waiting for an admin: only an Owner or Admin puts it on the bid portal.' };
  let mine = false; await ctx.cas(v => { v = obj(v); const x = obj(v.drafts)[id]; mine = false; if (!x || x.state !== 'open' || (x.postingAt && ctx.now() - Date.parse(x.postingAt) < 120e3)) return undefined; x.postingAt = at0; mine = true; return v; });   /* two taps, two people: one post */
  if (!mine) return { code: 409, error: 'It is being posted already.' };
  const free = () => ctx.cas(v => { v = obj(v); const x = obj(v.drafts)[id]; if (!x || !x.postingAt) return undefined; delete x.postingAt; return v; }).catch(() => {});
  const who = { ok: true, email: low(R.email), name: s(R.name), admin: true, estimator: !!R.estimator, office: !!R.office, canInvite: true, canPublic: true, canInviteSubs: true, role: 'admin' };
  let r; try { r = await ctx.postjob(who, BR.jobBody(d, o.vis === 'public' ? 'public' : 'private', { via: 'p10card' })); } catch (e) { await free(); throw e; }
  if (r && r.duplicate) { const j = (await BR._D.hub().getRow('jobs', s(r.existingId)).catch(() => null) || {}).data;   /* the same bid from two GCs: the job is there already → this card is done */
    if (j && require('./adminpost.js').onPortal(j)) { const at = new Date(ctx.now()).toISOString(); await ctx.cas(v => { v = obj(v); const x = obj(v.drafts)[id]; if (!x) return undefined; delete x.postingAt; Object.assign(x, { state: 'posted', jobId: s(r.existingId), updatedAt: at }); x.log = arr(x.log).concat([{ at, what: 'Already on the bid portal: not posted again', by: s(R.title) || 'admin' }]).slice(-30); return v; }); return { ok: true, already: true, jobId: s(r.existingId), visibility: s(j.visibility) || 'public' }; } }
  if (r && r.code) { await free(); return r; }
  await BR.contactNote(r.jobId, d);
  const iv = arr(d.invite).filter(x => x && x.selected !== false && s(x.email)).map(x => low(x.email)), out = { ok: true, mode: 'post', jobId: s(r.jobId), created: !!r.created, visibility: s(r.visibility), noPlans: r.noPlans, files: r.files };
  if (iv.length && !r.noPlans && ctx.invite) { try { const x = await ctx.invite(who, { jobId: r.jobId, emails: iv }); out.invited = x && !x.code ? +x.invited || 0 : 0; if (x && x.code) out.inviteError = s(x.error); } catch (e) { out.inviteError = s(e && e.message); } }
  const at = new Date(ctx.now()).toISOString();
  await ctx.cas(v => { v = obj(v); const x = obj(v.drafts)[id]; if (!x) return undefined; delete x.postingAt; Object.assign(x, { state: 'posted', jobId: out.jobId, postedAt: at, postedBy: s(R.title) || 'admin', postedRefs: arr(x.files).map(f => f.ref), updatedAt: at });
    x.log = arr(x.log).concat([{ at, what: '📢 approved and posted (' + out.visibility + ')', by: s(R.title) || 'admin' }]).slice(-30); return v; });
  return out;
}
/* ✕ Not for portal: dismissed for good, logged (who: their title) */
async function dismiss(id, R, ctx){
  let out = null;
  await ctx.cas(v => { v = obj(v); v.drafts = obj(v.drafts); const x = v.drafts[s(id)]; if (!x) { out = { code: 404, error: 'That draft is gone.' }; return undefined; }
    if (!(x.group === 'bid' ? canPost(x, R) : canSee(x, R))) { out = { code: 403, error: x.group === 'bid' ? 'Waiting for an admin.' : 'Not yours to decide.' }; return undefined; }
    const at = new Date(ctx.now()).toISOString();
    Object.assign(x, { state: 'dismissed', dismissedAt: at, dismissedBy: s(R.title) || 'staff', updatedAt: at }); if (x.kind === 'p10') Object.assign(x, { archived: true, archivedAt: at });   /* patch RESBIDS: ✖ Don't post — archived, kept */ x.log = arr(x.log).concat([{ at, what: '✕ not for portal', by: s(R.title) || 'staff' }]).slice(-30);
    out = { ok: true }; return v; });
  return out || { code: 500, error: 'Not saved.' };
}
/* ✏️ Review posted through the form → the draft is done */
async function done(id, jobId, R, ctx){
  let out = null;
  await ctx.cas(v => { v = obj(v); v.drafts = obj(v.drafts); const x = v.drafts[s(id)]; if (!x || x.state !== 'open') { out = { ok: true, unchanged: true }; return undefined; }
    if (!(x.group === 'bid' ? canPost(x, R) : canSee(x, R))) { out = { code: 403, error: x.group === 'bid' ? 'Waiting for an admin.' : 'Not yours to decide.' }; return undefined; }
    const at = new Date(ctx.now()).toISOString();
    Object.assign(x, { state: 'posted', jobId: s(jobId) || x.jobId, postedAt: at, postedBy: s(R.title) || 'staff', updatedAt: at });   /* the files the form carried are on the job (crmFileRefs); the rest come back as an addendum */
    x.log = arr(x.log).concat([{ at, what: '✏️ reviewed and posted', by: s(R.title) || 'staff' }]).slice(-30); out = { ok: true }; return v; });
  return out;
}
module.exports = { KEY, refresh, list, post, dismiss, done, view, canSee, canPost, postable, jobFor, bodyOf, countsOf };
