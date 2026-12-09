/* ============================================================================
   patch BSFILL — the bid site's ＋ New job form fills from the CRM, and never makes a second job.   netlify/functions/_lib/bsfill.js

   Owner (12/8, on the bid site's new-job form): "Manually entering this but I assume all info will be automatically put into here soon,
   idk if it's ready yet, make sure no duplicate info."

   Pure rules (no I/O). subportal.js (action crm-match / crm-files / the jobs save), bid-hub.js (op postjob) and _lib/bid-portal.js (the
   Lead Inbox's bid-portal copy) call them with the CRM's lists (gc_kv projects, leads, estimates, projectDocs, users, tombstones) and the
   bid jobs.
     match(q, data, jobs)   → { crm: [cand], portal: [cand] }   q: { title, address } (either ≥ 4 characters)
                              crm:    open CRM leads, open CRM jobs, estimates — scored by the plan room project # (bid #), the street
                                      address (bidpo.sameStreet: Ct = Court …) and the title's words; each with fill (the form's fields),
                                      files (the CRM's own files for it), link ({ pid, leadId, estId }) and onPortal (its bid job, if any)
                              portal: bid jobs already on the bid site (posted or a draft) with the same title / address / project #
     dupOf(rec, jobs)       → the open bid job this new one would duplicate (same CRM link, or same title + street address), or null
     recordOf(link, data)   → the CRM record a link points at (to check one the page sent)
   Only what the CRM has is filled — nothing is made up. Never a customer's phone / e-mail. A bid form stays a bid form (category
   'bidform': staff only, _lib/bidform.js decides who sees it).
   ========================================================================== */
'use strict';
const BPO = require('./bidpo.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function day(v){ v = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
function hm(v){ const m = /T(\d{2}:\d{2})/.exec(s(v)); return m ? m[1] : (/^\d{2}:\d{2}$/.test(s(v)) ? s(v) : ''); }

/* ── words ── */
const STOP = { the: 1, and: 1, of: 1, at: 1, a: 1, an: 1, for: 1, to: 1, in: 1, on: 1, project: 1, job: 1, bid: 1, bids: 1, rfp: 1, rfq: 1, itb: 1, new: 1, re: 1, fw: 1, fwd: 1, invitation: 1, invite: 1 };
function words(v){ const seen = {}; return BPO.normTitle(v).split(' ').filter(function(w){ if (!w || STOP[w] === 1 || seen[w] || (w.length < 2 && !/\d/.test(w))) return false; seen[w] = 1; return true; }); }
function noKey(v){ const k = s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); return k.length >= 3 && /\d/.test(k) ? k : ''; }
function addrJoin(o){   /* the CRM's own join (index.html window._gcAddrJoin): city / state only when not in it already */
  o = o || {}; const a = s(o.address || o.jobAddress), out = a ? [a] : [];
  const has = function(v){ const t = low(out.join(', ')), w = low(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return !!w && new RegExp('(^|[^a-z0-9])' + w + '([^a-z0-9]|$)').test(t); };
  [s(o.city), s(o.state)].forEach(function(v){ if (v && !has(v)) out.push(v); });
  return out.join(', ');
}

/* ── the CRM's lists ── */
const GONE_LEAD = /^(lost|won|converted|archived|dismissed|dead|closed|declined|merged|spam|junk|deleted|void|no bid|not bidding)\b/i;
function tombs(data){ const t = data && data.gc_tombstones; return t && typeof t === 'object' && !Array.isArray(t) ? t : {}; }
function leadsOf(data){ const T = tombs(data); return arr(data && data.leads).filter(function(l){ return l && s(l.id) && l.deleted !== true && !l._deleted && !l.archived && !T['leads:' + s(l.id)] && !GONE_LEAD.test(s(l.status)); }); }
function projectsOf(data){ return arr(data && data.projects).filter(function(p){ return p && s(p.id) && p.deleted !== true && !p._deleted && !tombs(data)['projects:' + s(p.id)] && arr(data && data.gc_deleted_projects).map(String).indexOf(s(p.id)) < 0 && BPO.isOpen(p); }); }
function estimatesOf(data){ return arr(data && data.estimates).filter(function(e){ return e && s(e.id) && e.deleted !== true && !e._deleted && !e.archived && !/^(lost|declined|void|archived|deleted)$/i.test(s(e.status)); }); }
function jobGone(j){ return !j || /^(archived|deleted)$/i.test(s(j.status)) || !!s(j.archivedAt); }
function prOf(l){ return (l && l.leadExtra && l.leadExtra.planRoom) || (l && l.planRoom) || null; }
function prF(l){ const p = prOf(l); return (p && p.fields) || {}; }
function leadById(data, id){ id = s(id); return id ? arr(data && data.leads).find(function(l){ return l && s(l.id) === id; }) || null : null; }
function projById(data, id){ id = s(id); return id ? arr(data && data.projects).find(function(p){ return p && s(p.id) === id; }) || null : null; }
function estById(data, id){ id = s(id); return id ? arr(data && data.estimates).find(function(e){ return e && s(e.id) === id; }) || null : null; }

/* one CRM record as the matcher sees it */
function view(kind, r){
  if (kind === 'lead') return { kind: kind, id: s(r.id), title: s(r.name || r.title), address: addrJoin(r), no: noKey(r.bidNumber || r.projectNumber || prF(r).bidNumber), rec: r };
  if (kind === 'project') return { kind: kind, id: s(r.id), title: s(r.name || r.client), address: addrJoin(r), no: noKey(r.bidNumber || r.projectNumber), po: BPO.poOf(r), rec: r };
  if (kind === 'estimate') return { kind: kind, id: s(r.id), title: s(r.name || r.title || r.projectName), address: s(r.address || r.jobAddress), no: noKey(r.bidNumber), rec: r };
  return { kind: 'portal', id: s(r.id), title: s(r.title), address: s(r.address), no: noKey((r.leadInbox && r.leadInbox.bidNumber) || r.bidNumber), po: s(r.poNumber), rec: r };
}
/* how well q (what is typed) fits c → { score, why } (0 = not a match) */
function score(q, c){
  const qt = s(q.title), qa = s(q.address), why = [];
  let sc = 0;
  const qNo = [noKey(q.no)].concat(qt.split(/[\s,#:]+/).map(noKey)).filter(function(k){ return k && k.length >= 4; });
  if (c.no && qNo.indexOf(c.no) > -1) { sc = Math.max(sc, 100); why.push('same project #'); }
  if (qa.length >= 4 && c.address) {
    if (BPO.sameStreet(qa, c.address)) { sc = Math.max(sc, 80); why.push('same address'); }
    else { const a = words(qa), b = words(c.address); const hit = a.filter(function(w){ return b.indexOf(w) > -1; }); if (a.length >= 2 && hit.length >= 2 && hit.length / a.length >= 0.6 && hit.some(function(w){ return /\d/.test(w); })) { sc = Math.max(sc, 50); why.push('address'); } }
  }
  if (qt.length >= 4 && c.title) {
    const nq = BPO.normTitle(qt), nc = BPO.normTitle(c.title);
    if (nq && nq === nc) { sc = Math.max(sc, 70) + (sc >= 70 ? 15 : 0); why.push('same title'); }
    else {
      const a = words(qt), b = words(c.title), hit = a.filter(function(w){ return b.indexOf(w) > -1; });
      const r = a.length ? hit.length / Math.max(a.length, Math.min(b.length, a.length + 2)) : 0;
      const strong = hit.some(function(w){ return w.length >= 4; });
      if (hit.length && strong && (r >= 0.6 || (hit.length >= 2 && r >= 0.5))) { const v = Math.round(30 + 35 * r); if (sc >= 50) sc += 10; sc = Math.max(sc, v); why.push('title words'); }
    }
  }
  return { score: sc, why: why.join(' · ') };
}

/* the bid job already made for a CRM record (posted or a draft), if any */
function portalFor(c, jobs, data){
  const r = c.rec || {}, open = arr(jobs).filter(function(j){ return j && s(j.id) && !jobGone(j); });
  const L = linkOf(c, data);
  return open.find(function(j){
    if (L.pid && s(j.crmProjectId) === L.pid) return true;
    if (L.leadId && s(j.crmLeadId) === L.leadId) return true;
    if (L.estId && s(j.crmEstId) === L.estId) return true;
    if (c.kind === 'lead' && (s(r.subPortal && r.subPortal.jobId) === s(j.id) || s(r.bidPortalJob) === s(j.id) || (s(r.inboxId) && s(j.leadInbox && j.leadInbox.id) === s(r.inboxId)))) return true;
    if (c.kind === 'project' && s(r.bidJobId) === s(j.id)) return true;
    return false;
  }) || null;
}
/* the CRM link a record gives a bid job: a CRM job (pid), its lead, its estimate — the same three the 📢 Put on bid portal sheet sends */
function linkOf(c, data){
  const r = c.rec || {};
  if (c.kind === 'project') return { pid: s(r.id), leadId: s(r.leadId || r.fromLeadId), estId: '' };
  if (c.kind === 'estimate') { const pid = s(r.pid || r.projectId); return { pid: projById(data, pid) ? pid : '', leadId: s(r.leadId), estId: s(r.id) }; }
  if (c.kind === 'lead') return { pid: '', leadId: s(r.id), estId: '' };
  return { pid: s(r.crmProjectId), leadId: s(r.crmLeadId), estId: s(r.crmEstId) };
}

/* ── what the form gets (only what the CRM has) ── */
function subDue(d){ d = day(d); if (!d) return ''; const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); }
function ourDueOf(o){ const v = s(o && (o.bidDue || o.dueDate || o.bidDueDate)); const d = day(v); if (!d) return { date: '', time: '' }; return { date: d, time: hm(v) || (/^\d{2}:\d{2}$/.test(s(o && o.bidDueTime)) ? s(o.bidDueTime) : '') }; }
function ptype(t){ t = low(t); return /multi/.test(t) ? 'multifamily' : /insur|claim|storm/.test(t) ? 'insurance' : /resid|home/.test(t) ? 'residential' : /commerc|industr|gov|retail|office|\bti\b/.test(t) ? 'commercial' : ''; }
function person(data, n){   /* a staff name / e-mail → { name, email } from the CRM people list (never a customer) */
  n = s(n); if (!n) return null;
  const u = arr(data && data.users).find(function(x){ return x && (low(x.name) === low(n) || low(x.email) === low(n)); });
  return u ? { name: s(u.name), email: low(u.email) } : (/@/.test(n) ? { name: '', email: low(n) } : { name: n, email: '' });
}
function holdName(l, f){ const h = l && l.hold; return h && s(h.name) && (s(h.field) === f || (!s(h.field) && f === 'estimator')) && !/released|cancel|done/i.test(s(h.state)) ? s(h.name) : ''; }
function scopeOf(e, l, p){
  const sc = (e && e.scope) || {}, parts = [];
  if (e) { if (typeof sc === 'string') parts.push(s(sc)); else { if (s(sc.text)) parts.push(s(sc.text)); if (s(sc.inc)) parts.push('Includes:\n' + s(sc.inc)); if (s(sc.exc)) parts.push('Excludes:\n' + s(sc.exc)); } }
  if (!parts.length && l) parts.push(s(l.scope || l.description || l.desc) || s(prF(l).scope));
  if (!parts.length && p) parts.push(s(p.scope || p.description || p.desc));
  return parts.filter(Boolean).join('\n\n').slice(0, 8000);
}
function walkOf(l, p){
  const F = prF(l), pb = F.preBid || {};
  const src = [l, p].filter(function(x){ return x && day(x.preBid || x.walkthroughDate || x.siteWalkDate || x.prebidDate); })[0];
  if (src) { const v = s(src.preBid || src.walkthroughDate || src.siteWalkDate || src.prebidDate);
    const where = s(src.preBidLocation) || (s(src.walkthrough) && !/^(yes|no|true|false|mandatory|optional)$/i.test(s(src.walkthrough)) ? s(src.walkthrough) : '');
    return { date: day(v), time: hm(v), location: where.slice(0, 240), mandatory: src.preBidMandatory === true || /mandatory/i.test(s(src.walkthrough) + ' ' + s(src.walkthroughType)) }; }
  if (day(pb.date)) return { date: day(pb.date), time: /^\d{2}:\d{2}$/.test(s(pb.time)) ? s(pb.time) : '', location: s(pb.place).slice(0, 240), mandatory: pb.mandatory === true };
  return null;
}
function yes(v){ return v === true || /^(yes|required|true)\b/i.test(s(v)); }
/* the CRM's files for the record: the lead's own files (Lead Inbox attachments, files dropped on the lead), the CRM job's documents
   (projectDocs) — references to crm-files only (copied to the bid site on save), never an e-mail; a bid form keeps category 'bidform' */
function filesOf(c, data){
  const out = [], seen = {}, L = linkOf(c, data), l = c.kind === 'lead' ? c.rec : leadById(data, L.leadId);
  const add = function(f, from){ const ref = s(f && (f.ref || (/^sb:crm-files\//.test(s(f.data)) ? f.data : ''))); if (!/^sb:crm-files\//.test(ref) || seen[ref] || low(f.kind) === 'email' || f.deleted) return; seen[ref] = 1;
    const cat = low(f.category) === 'bidform' || low(f.cat) === 'bidform' ? 'bidform' : s(f.cat || f.category);
    out.push({ ref: ref, name: s(f.name || f.label).slice(0, 160) || 'File', type: s(f.type), size: Number(f.size) || 0, category: cat, vis: /^(staff|subs)$/.test(s(f.vis)) ? s(f.vis) : undefined, from: from }); };
  arr(l && l.files).concat(arr(l && l.docs)).forEach(function(f){ add(f, 'lead'); });
  if (L.pid) arr(data && data.projectDocs).forEach(function(d){ if (d && s(d.pid) === L.pid) add(d, 'job'); });
  return out.slice(0, 60);
}
function linksOf(c, data){
  const L = linkOf(c, data), l = c.kind === 'lead' ? c.rec : leadById(data, L.leadId), out = [], seen = {};
  const add = function(u, label){ u = s(u); if (!/^https?:\/\/\S+$/i.test(u) || seen[u]) return; seen[u] = 1; out.push({ url: u.slice(0, 1000), label: s(label).slice(0, 120) || 'Plans' }); };
  arr(l && l.plansLinks).forEach(function(x){ add(x && x.url, x && (x.label || x.board)); });
  if (l && s(l.plansLink)) add(l.plansLink, 'Plans');
  const pr = prOf(l); if (pr && s(pr.url)) add(pr.url, 'Plan room');
  if (L.pid) arr(data && data.projectDocs).forEach(function(d){ if (d && s(d.pid) === L.pid && !d.deleted && (s(d.type) === 'link' || /^https?:/.test(s(d.link)))) add(s(d.link) || s(d.data), s(d.name || d.label) || 'Link'); });
  return out.slice(0, 20);
}
function fill(c, data){
  const L = linkOf(c, data), r = c.rec || {};
  const p = c.kind === 'project' ? r : projById(data, L.pid), l = c.kind === 'lead' ? r : leadById(data, L.leadId), e = c.kind === 'estimate' ? r : null;
  const F = prF(l), f = {};
  const set = function(k, v){ if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return; f[k] = v; };
  set('title', s(e && (e.name || e.projectName)) || s(p && p.name) || s(l && (l.name || l.title)));
  set('address', addrJoin(p && s(p.address || p.jobAddress) ? p : (l || {})) || s(e && e.address));
  const our = ourDueOf(l || p || {}); if (!our.date && day(F.bidDue)) { our.date = day(F.bidDue); our.time = hm(F.bidDue); }
  if (our.date && our.date < new Date(Date.now() - 864e5).toISOString().slice(0, 10)) { our.date = ''; our.time = ''; }   /* patch BIDPLANS: a bid date that has passed is an old one (e.g. a lead's date from months ago) — never our bid due / the sub due date */
  if (our.date) { set('ourDue', our.date); set('ourDueTime', our.time); set('bidDueDate', subDue(our.date)); set('bidDueTime', our.time); }   /* the CRM's rule: subs due 1 business day before ours */
  const est = s(e && (e.estimator || e.estimatorName)) || s(l && l.estimator) || holdName(l, 'estimator') || s(p && p.estimator);
  set('estimator', person(data, est));
  const pm = s(p && (p.pm || p.projectManager)) || s(l && l.pm) || holdName(l, 'pm');
  set('pm', person(data, pm));
  const pend = (l && l.pmPending) || (p && p.pmPending); if (pend && s(pend.name)) set('pmPending', { name: s(pend.name), by: s(pend.by) });   /* waiting for an Owner — never filled in as the PM */
  const vis = low((l && l.subPortal && l.subPortal.visibility) || (l && l.bidVisibility)); if (vis === 'public' || vis === 'private') set('visibility', vis);
  const role = low(l && l.grayCoRole); set('grayCoRole', role === 'gc' || role === 'sub' ? role : (l && s(l.gc) ? 'sub' : ''));   /* the Lead Inbox's rule: a GC's invite → GrayCo bids as a sub */
  set('ownerGc', s(l && (l.gc || l.owner)) || s(F.owner) || s(p && (p.gc || p.generalContractor)));
  set('projectType', ptype(s(l && (l.type || l.leadKind)) || s(p && p.type)));
  set('scope', scopeOf(e, l, p));
  set('specifications', s(l && l.specs) || s(p && p.specs));
  const tr = [];   /* patch SUBTRADES: suggested on the master trade list ("Painting" → "Paint"); a trade not on it stays as typed */
  arr(l && l.trades).concat(arr(F.trades)).map(s).filter(Boolean).forEach(function(x){ let c = null; try { c = require('./trades.js').canon([x]); } catch (e) {} if (c && c.labels.length && !c.unknown.length) c.labels.forEach(function(y){ tr.push(y); }); else tr.push(x); }); set('tradesSuggested', tr.filter(function(t, i){ return tr.map(low).indexOf(low(t)) === i; }).slice(0, 20));
  set('siteWalk', walkOf(l, p));
  set('questionsDue', day(l && l.questionsDue) || day(F.questionsDue));
  set('startDate', day((l && l.startDate) || (p && p.startDate))); set('duration', s((l && l.duration) || (p && p.duration)).slice(0, 120));
  const rq = {}; if (yes(l && l.bondRequired) || yes(F.bidBond)) rq.bond = true; if (yes(l && l.prevailingWage) || yes(F.prevailingWage)) rq.prevailingWage = true; if (yes(l && l.certifiedPayroll) || yes(F.certifiedPayroll)) rq.certifiedPayroll = true;
  if (Object.keys(rq).length) set('requirements', rq);
  set('plansLinks', linksOf(c, data));
  set('bidNumber', s((l && l.bidNumber) || F.bidNumber).slice(0, 80));
  set('po', BPO.poOf(p) || s(l && (l.autoPO || l.jobPO || l.po)));
  return f;
}

/* ── the matcher ── */
function match(q, data, jobs, opts){
  q = q || {}; opts = opts || {};
  const qt = s(q.title), qa = s(q.address);
  if (qt.length < 4 && qa.length < 4) return { crm: [], portal: [] };
  const lim = opts.limit || 6, out = [];
  const ps = projectsOf(data), ls = leadsOf(data), es = estimatesOf(data);
  const madeInto = {}; ps.forEach(function(p){ [p.leadId, p.fromLeadId, p.fromLead].forEach(function(v){ if (s(v)) madeInto[s(v)] = 1; }); });
  ls.forEach(function(l){ if (madeInto[s(l.id)] || [l.pid, l.convertedPid, l.wonPid].some(function(v){ return s(v) && ps.some(function(p){ return s(p.id) === s(v); }); })) return; out.push(view('lead', l)); });   /* a lead that became a CRM job is that job */
  ps.forEach(function(p){ out.push(view('project', p)); });
  es.forEach(function(e){ out.push(view('estimate', e)); });
  const crm = out.map(function(c){ const m = score(q, c); return Object.assign(c, m); }).filter(function(c){ return c.score >= 40; })
    .sort(function(a, b){ return (b.score - a.score) || ({ project: 0, lead: 1, estimate: 2 }[a.kind] - { project: 0, lead: 1, estimate: 2 }[b.kind]); }).slice(0, lim)
    .map(function(c){ const pj = portalFor(c, jobs, data); return { kind: c.kind, id: c.id, title: c.title, address: c.address, po: c.po || '', score: c.score, why: c.why,
      link: linkOf(c, data), fill: fill(c, data), files: filesOf(c, data), onPortal: pj ? { id: s(pj.id), title: s(pj.title), draft: pj.draft === true || low(pj.status) === 'draft' } : null }; });
  const portal = arr(jobs).filter(function(j){ return j && s(j.id) && !jobGone(j); }).map(function(j){ const c = view('portal', j); return Object.assign(c, score(q, c)); })
    .filter(function(c){ return c.score >= 50; }).sort(function(a, b){ return b.score - a.score; }).slice(0, 4)
    .map(function(c){ const j = c.rec; return { id: c.id, title: c.title, address: c.address, po: c.po, score: c.score, why: c.why, draft: j.draft === true || low(j.status) === 'draft', visibility: s(j.visibility) || 'public', due: day(j.bidDueDate) }; });
  return { crm: crm, portal: portal };
}

/* ── duplicates ── */
/* the open bid job a NEW one (rec: { id, title, address, crmProjectId, crmLeadId, crmEstId }) would duplicate: the same CRM link, or the
   same title AND the same street address (or, with no street number on either, the same title and the same full address) */
function dupOf(rec, jobs){
  rec = rec || {}; const id = s(rec.id), t = BPO.normTitle(rec.title), a = s(rec.address);
  const same = function(j){
    if (s(rec.crmProjectId) && s(j.crmProjectId) === s(rec.crmProjectId)) return 'link';
    if (s(rec.crmLeadId) && s(j.crmLeadId) === s(rec.crmLeadId)) return 'link';
    if (s(rec.crmEstId) && s(j.crmEstId) === s(rec.crmEstId)) return 'link';
    if (!t || BPO.normTitle(j.title) !== t) return '';
    if (a && s(j.address) && BPO.sameStreet(a, j.address)) return 'title+address';
    if (a && s(j.address) && !BPO.street(a) && !BPO.street(j.address) && BPO.normTitle(a) === BPO.normTitle(j.address)) return 'title+address';
    if (!a && !s(j.address)) return 'title';
    return '';
  };
  let best = null;
  arr(jobs).forEach(function(j){ if (!j || !s(j.id) || s(j.id) === id || jobGone(j)) return; const w = same(j); if (!w) return;
    if (!best || (w === 'link' && best.why !== 'link')) best = { job: j, why: w }; });
  return best ? { id: s(best.job.id), title: s(best.job.title), why: best.why, draft: best.job.draft === true || low(best.job.status) === 'draft', crmProjectId: s(best.job.crmProjectId), crmLeadId: s(best.job.crmLeadId), crmEstId: s(best.job.crmEstId) } : null;
}
/* the record a link the page sent points at (it must exist in the CRM) → a cand-like { kind, rec } or null */
function recordOf(link, data){
  link = link || {};
  const e = estById(data, link.estId); if (s(link.estId) && e) return { kind: 'estimate', id: s(e.id), rec: e };
  const p = projById(data, link.pid); if (s(link.pid) && p) return { kind: 'project', id: s(p.id), rec: p };
  const l = leadById(data, link.leadId); if (s(link.leadId) && l) return { kind: 'lead', id: s(l.id), rec: l };
  return null;
}
module.exports = { match, score, fill, filesOf, linksOf, linkOf, portalFor, dupOf, recordOf, words, noKey, subDue, addrJoin, view };
