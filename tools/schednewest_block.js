/* __GC_PATCH_SCHEDNEWEST__ ═══════════════════════════════════════════════════
   patch SCHEDNEWEST (owner 12/16): "When I'm posting schedule documents whether that's schedule on contracts or in zips with documents in
   them and I post them into CRM it should read what document it is and where it's supposed to go. If it's a schedule it should edit that
   job's schedule to match the document ... they should only be showing the most recent most accurate schedules for company to see and make
   sure everything matches in portals too." + (12/16) "Make sure key dates are marked key dates and yes if a schedule is on contract it stays
   but a newer revised schedule can be approved to supersede it but only approved. If there is a schedule not in contract but hand written
   it gets overturned by real documentation without approval as soon as document is in it overrides schedule to this document."
   The rule is /schednewest-core.js (window.GCSchedNewest).
   · EVERY WAY A SCHEDULE COMES IN goes through one step (post): the 📦 ZIP import and 📥 Place (ZIPSCHED), the documents already on a job
     (DOCSCHED), and — new — any file that lands on a job (📎 upload, 📄 Post files, an e-mailed attachment, the portals): a file whose
     name says schedule / look-ahead / timeline is read with ZIPSCHED's reader; a contract / agreement / exhibit / appendix (PDF, Word) is
     read for a schedule exhibit inside it ("Tentative Construction Schedule", "Appendix B … Schedule"). Rows: task, start, end, center.
   · NOT A CONTRACT SCHEDULE: applied at once (no approval) — the job's rows follow the document; 🔔 the job's PM; the job's card
     "📅 Schedule from <file> (dated …): N changes, M kept (hand edit newer), K new." with ↩ Undo and ✖ Not a schedule. A hand edit made
     after the document stays until the next document.
   · A CONTRACT SCHEDULE (a signed contract's schedule, a contract exhibit / appendix): its rows are the schedule of record. A newer
     revision NEVER changes them by itself: "📅 Revised schedule <file> would change N contract dates" (old → new) — ✅ Approve / ✖ Decline
     on the job and in ✅ Approvals (admins + the job's PM). The revision stays off the portals until approved; on ✅ Approve the dates move,
     the revision is the current schedule and the contract stays on the portals as the signed record ("Superseded by approved revision
     <file> on <date>").
   · Key dates marked (keyDate — SCHEDSYNC); rows missing from a newer full schedule: "Not in the latest schedule (<file>)" — 🗄 Remove /
     Keep; never purged. Older unsigned schedule documents of the job / site: archived (restorable, off the portals).
   · 🧹 Tidy schedule documents (admins / PMs): the newest schedule document per job + center stays on the portals, the older unsigned
     ones are archived — the job and its sibling jobs ("Demo Agency - Center A / B …"); ↩ Undo tidy.
   · Every change: gc_sched_history (old → new, the file, who). Nothing is sent to customers or subs. No new timer: the 📦 import
     script's 3-second local watch calls tick(). No alert / confirm / prompt.
   Console: _gcSchedNewest.state(), .post(pid, doc, items), .tidyPlan(pid) */
(function(){
'use strict';
if (window.__GC_PATCH_SCHEDNEWEST__) return; window.__GC_PATCH_SCHEDNEWEST__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC schedule documents]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function C(){ return W.GCSchedNewest || null; }
var SINCE = s(W.__GC_SN_SINCE__) || '2026-12-16T00:00:00.000Z';   /* files that came in from this patch on are read here; older ones by DOCSCHED / 🧹 Tidy */

/* ── who (by role) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function roleIs(rx){
  if (!myEmail()) return false;
  var st = null; try { st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) {}
  if (st && st.admin && st.viewAs) return rx.test(s(st.viewAs));
  var r = role(), u = meU();
  if (r) return rx.test(r);
  if (realAdmin()) return true;
  return !!(u && (rx.test(s(u.role)) || low(u.payType) === 'owner'));
}
var PMRX = /^admin|project manager|^pm$|^apm$|assistant\s*(pm|project)/i;
function canSee(){ return roleIs(PMRX); }                                   /* the 📅 card, ✅ Approve, 🧹 Tidy: admins, PMs, APMs */
function canRead(){ return roleIs(/^(office|admin)|project manager|^pm$|^apm$|assistant\s*(pm|project)/i); }   /* reading + applying: + the office */
function isAdminNow(){ return roleIs(/^admin/i); }
function samePerson(a, b){ return !!s(a) && low(a).replace(/\s+/g, ' ') === low(b).replace(/\s+/g, ' '); }

/* ── jobs ── */
function projects(){ return arr(crm().projects).filter(function(p){ return p.id != null && p.deleted !== true && p._deleted !== true && !/^deleted$/i.test(s(p.status)); }); }
function proj(pid){ return projects().filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function pmOf(pid){ var p = proj(pid); return s(p && (p.pm || p.projectManager)); }
function openPid(){ var j = W._gcOpenProject; return j && j.id != null ? String(j.id) : ''; }

/* ── the schedule (the ONE schedule; written like the Schedule screen / ZIPSCHED) ── */
function personWrote(keys){ try { var fg = W.__gcFG; if (fg && fg.dirty) keys.forEach(function(k){ fg.dirty[k] = Date.now(); }); } catch (e) {} }
function schedNow(){
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('schedule') : null).catch(function(){ return null; }).then(function(cur){
    return mergeRows(arr(crm().schedule), Array.isArray(cur) ? cur : []);
  });
}
/* the page's copy and the disk copy: per row the newer one (the page's on a tie) */
function stampOf(r){ return s(r && (r.updatedAt || r.savedAt || r.createdAt)); }
function mergeRows(a, b){ var out = [], at = {}; arr(a).forEach(function(r){ if (r.id == null) { out.push(r); return; } at[r.id] = out.length; out.push(r); }); arr(b).forEach(function(r){ if (r.id == null) return; if (at[r.id] == null) { at[r.id] = out.length; out.push(r); } else if (stampOf(r) > stampOf(out[at[r.id]])) out[at[r.id]] = r; }); return out; }
function writeRows(fn){
  return schedNow().then(function(cur){
    var out = null, ran = false, disk = null;
    var put = function(base){ out = fn(arr(base)); if (!out) return base;
      var was = {}; arr(base).forEach(function(r){ if (r.id != null) was[r.id] = r; }); arr(out).forEach(function(r){ if (r.id != null && was[r.id] !== r) MINER[r.id] = { row: r, stamp: stampOf(r), at: Date.now() }; });   /* SCHEDNEWESTFIX */ try { if (W.idbSet) disk = W.idbSet('schedule', out); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e) {} return out; };
    personWrote(['schedule']);
    if (typeof W._setSchedule === 'function') { W._setSchedule(function(prev){ if (ran) return out || prev; ran = true; return put(mergeRows(prev, cur)); }); if (!ran) { ran = true; put(cur); } }
    else put(cur);
    try { if (out && W._crm) W._crm.schedule = out; } catch (e) {}
    /* SCHEDNEWESTFIX: the rows are on disk before the paper says "applied" / "approved" */
    return Promise.race([Promise.resolve(disk).catch(function(){}), new Promise(function(r){ setTimeout(r, 4000); })]).then(function(){ return out; });
  });
}
/* ── the job's documents (projectDocs) ── */
function docsLocal(){ return arr(crm().projectDocs || W._gcProjectDocs); }
function docsNow(){
  return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){
    var loc = docsLocal(); if (!Array.isArray(all)) return loc;
    var have = {}; all.forEach(function(d){ if (d && d.id) have[d.id] = 1; });
    var m = {}; loc.forEach(function(d){ if (d && d.id) m[d.id] = d; });
    var out = all.map(function(d){ var l = d && m[d.id]; return l && s(l.updatedAt) > s(d.updatedAt) ? stick(l, d) : stick(d, l); }).concat(loc.filter(function(d){ return d && d.id && !have[d.id]; }));
    return withMine(out);
  });
}
/* SCHEDNEWESTFIX: the schedule step's own record on a paper (schedNew) is never lost to another copy of the paper.
   Other writers (the upload finishing, SIGNEDREP, a cloud pull) save copies of the same paper made before the schedule step wrote
   schedNew, with a NEWER updatedAt. Picking a copy by updatedAt alone dropped schedNew (pending gone), and Approve / Decline found
   nothing pending. The schedNew with the latest change stamp now wins, whichever copy carries it. */
function snStamp(sn){ if (!sn || typeof sn !== 'object') return ''; var t = s(sn.mod) || s(sn.at); Object.keys(sn.res || {}).forEach(function(k){ var r = sn.res[k] || {}; [r.at, r.approvedAt, r.declinedAt, r.undoneAt, r.seenAt].forEach(function(v){ if (s(v) > t) t = s(v); }); }); return t; }
function stick(a, b){
  if (!a || !b || !b.schedNew || a === b) return a; if (a.schedNew && snStamp(a.schedNew) >= snStamp(b.schedNew)) return a;
  /* the step's record travels whole: schedNew + its portal hold (+ the portal choice it put back when the hold was released) */
  var o = { schedNew: b.schedNew }; if (b.schedHold) o.schedHold = b.schedHold;
  if (b.schedHold && b.schedHold.released) ['portalShare', 'shareSubs', 'portalLive'].forEach(function(f){ if (b[f] !== undefined) o[f] = b[f]; });
  if (b.schedHold && !b.schedHold.released) { o.portalShare = false; o.shareSubs = false; }
  ['docArchived', 'archivedWhy', 'archivedHow', 'supersededBy', 'supersededByName', 'schedSupersededBy'].forEach(function(f){ if (b[f] !== undefined && a[f] === undefined) o[f] = b[f]; });
  return Object.assign({}, a, o);
}
function withMine(list){ var mine = {}; arr(ST.docs).forEach(function(d){ if (d && d.id && d.schedNew) mine[d.id] = d; }); return list.map(function(d){ return d && mine[d.id] ? stick(d, mine[d.id]) : d; }); }
function saveDocs(next, ids){
  if (!Object.keys(ids || {}).length) return Promise.resolve(0);
  var by = {}; next.forEach(function(d){ if (d && ids[d.id]) by[d.id] = d; });
  Object.keys(by).forEach(function(k){ MINE[k] = { doc: by[k], sn: !!by[k].schedNew, stamp: by[k].schedNew ? snStamp(by[k].schedNew) : s(by[k].updatedAt), at: Date.now() }; });   /* SCHEDNEWESTFIX: kept until it is seen saved */
  var swap = function(prev){ if (!Array.isArray(prev)) return next; var seen = {}; var out = prev.map(function(d){ if (d && by[d.id]) { seen[d.id] = 1; return by[d.id]; } return d; }); Object.keys(by).forEach(function(k){ if (!seen[k]) out.push(by[k]); }); return out; };   /* only the papers changed here: a newer copy of any other paper is never overwritten */
  var disk = Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(cur){ var full = swap(Array.isArray(cur) ? cur : next); return Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', full) : null).then(function(){ return full; }); }).catch(function(){ return null; });
  return Promise.race([disk, new Promise(function(r){ setTimeout(r, 3000); })]).then(function(full){
    try { if (W._setProjectDocs) W._setProjectDocs(swap); } catch (e) {}
    var loc = swap(mergeLocal(Array.isArray(full) ? full : next));
    try { if (W._crm) W._crm.projectDocs = loc; } catch (e) {}
    personWrote(['projectDocs']);
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', loc); } catch (e) {}
    return Object.keys(by).length;
  });
}
var Q = Promise.resolve();
function serial(fn){ var p = Q.then(fn, fn); Q = p.then(function(){}, function(){}); return p; }
/* change some documents: fn(list) → { id: newRecord } */
function docsChange(fn){ return docsNow().then(function(list){ var ch = fn(list) || {}, ids = {}; var next = list.map(function(d){ if (d && ch[d.id]) { ids[d.id] = 1; return ch[d.id]; } return d; }); ST.docs = next; return saveDocs(next, ids).then(function(){ return next; }); }); }

/* ── history ── */
function histAll(pid){ var L = []; try { if (W._gcSchedHist && W._gcSchedHist.list) L = arr(W._gcSchedHist.list(pid)); } catch (e) {} return L.concat(ST.hist.filter(function(h){ return !pid || s(h.pid) === s(pid); })); }
function histWrite(items){ if (!items.length) return; ST.hist = ST.hist.concat(items).slice(-400); try { if (W._gcSchedHist && W._gcSchedHist.write) W._gcSchedHist.write(items); } catch (e) { warn(e); } }

/* ── state ── */
var ST = { busy: false, reads: 0, posts: 0, last: [], hist: [], docs: null, mem: {}, sig: '', tidyRun: null, cardN: 0, log: [] };
function note(t){ ST.log.push(nowIso().slice(11, 19) + ' ' + t); ST.log = ST.log.slice(-40); }
function toast(m){ try { var t = D.createElement('div'); t.textContent = m; t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-sn-toast', ''); t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;color:#1f2937;border:1px solid #d6dbe3;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:10px 14px;border-radius:10px;font:600 13.5px Inter,Arial,sans-serif;z-index:100090;max-width:calc(100vw - 32px)'; D.body.appendChild(t); setTimeout(function(){ t.remove(); }, 5200); } catch (e) {} }
function bell(name, o){ try { if (name && typeof W._gcNotify === 'function') W._gcNotify(name, Object.assign({ kind: 'doc', link: '#projects', quiet: true }, o)); } catch (e) { warn(e); } }
function ctx(pid){ var p = proj(pid); return { at: nowIso(), by: myName(), email: myEmail(), pid: String(pid), address: s(p && p.address) }; }

/* ── POST: one schedule file → the job(s) ── */
function docInfo(doc, items){
  var it0 = arr(items)[0] || {}, Cx = C();
  var dd = it0.dd ? { date: s(it0.dd), why: s(it0.ddWhy) || 'printed' } : Cx.docDate(s(doc._text), doc.name, postedIso(doc));
  if (dd.why === 'upload' && /^\d{4}-\d{2}-\d{2}/.test(s(doc.signedAt))) dd = { date: s(doc.signedAt).slice(0, 10), why: 'signed' };   /* a signed paper: the day it was signed */
  if (!dd.date) dd = { date: nowIso().slice(0, 10), why: 'upload' };
  return Object.assign({}, doc, { uploadedAt: postedIso(doc), docDate: dd.date, docDateWhy: dd.why, contract: doc._contract === true || Cx.isContractDoc(doc) });
}
/* post(pid, doc, items) → the number of rows added + changed (the ZIP import's count) */
function post(pid, doc, items, o){
  o = o || {};
  var Cx = C(); if (!Cx || !arr(items).length) return Promise.resolve(0);
  return serial(function(){
    var job = proj(pid); if (!job) return 0;
    var cur = doc && doc.id ? (arr(ST.docs || docsLocal()).filter(function(d){ return d.id === doc.id; })[0] || doc) : doc;
    if (cur && cur.schedNew && /^(applied|pending|declined|notsched|undone)$/.test(s(cur.schedNew.state)) && !o.again) { note('already done ' + cur.name); return 0; }
    var dx = docInfo(cur || doc, items), all = projects(), routed = Cx.route(items, job, all), c0 = ctx(pid), total = 0, res = {}, allHist = [], sitesSeen = [];
    var pids = Object.keys(routed).filter(function(k){ return routed[k].length; });
    var step = Promise.resolve();
    pids.forEach(function(P){
      step = step.then(function(){
        var pj = proj(P) || job, hint = Cx.siteHint(items).concat(knownSites(pj)), sites = Cx.sitesFor(pj, all, hint), jobSite = Cx.siteOfJob(pj, all, hint), r = null;
        routed[P].forEach(function(it){ var st = s(it.site) || jobSite; if (st && sitesSeen.indexOf(st) < 0) sitesSeen.push(st); });
        return writeRows(function(base){
          var pl = Cx.plan(base, routed[P], Object.assign({}, dx, { pid: P }), { pid: P, hist: histAll(P), sites: sites, jobSite: jobSite, at: c0.at });
          var ap = Cx.apply(base, pl, Object.assign({}, dx, { pid: P }), Object.assign({}, c0, { pid: P, address: s(pj.address) }));
          r = { pl: pl, ap: ap };
          return pl.changes.length || pl.adds.length || pl.missing.length ? ap.rows : null;
        }).then(function(){
          if (!r) return;
          var pl = r.pl, n = pl.changes.filter(function(c){ return !c.keyOnly; }).length + pl.adds.length;
          total += n; allHist = allHist.concat(r.ap.hist);
          res[P] = { changes: pl.changes.filter(function(c){ return !c.keyOnly; }).map(function(c){ return { id: c.id, title: c.title, from: c.from, to: c.to, key: !!c.key }; }), adds: pl.adds.map(function(a){ return { t: a.t, s: a.s, e: a.e, key: !!a.key }; }),
            kept: pl.kept.map(function(k){ return { id: k.id, title: k.title, why: k.why, from: k.from, to: k.to }; }), missing: pl.missing, keys: pl.keys, same: pl.same,
            gated: pl.gated.map(function(g){ return { id: g.id, title: g.title, site: g.site, from: g.from, to: g.to, key: !!g.key }; }), undo: r.ap.undo, at: c0.at, by: c0.by, state: pl.gated.length ? 'pending' : 'applied' };
        });
      });
    });
    return step.then(function(){
      histWrite(allHist);
      var gated = Object.keys(res).filter(function(P){ return res[P].gated.length; });
      var rec = { v: 1, n: arr(items).length, docDate: dx.docDate, docDateWhy: dx.docDateWhy, contract: !!dx.contract, full: Cx.isFull(dx.name), sites: sitesSeen, state: gated.length ? 'pending' : 'applied', at: c0.at, by: c0.by, via: s(o.via), res: res };
      ST.posts++; ST.last.unshift({ pid: String(pid), file: s(dx.name), total: total, gated: gated.length, at: c0.at }); ST.last = ST.last.slice(0, 20);
      Object.keys(res).forEach(function(P){
        var x = res[P], ch = x.changes.length + x.adds.length;
        if (ch) bell(pmOf(P), { title: '📅 Schedule updated from ' + s(dx.name) + ': ' + x.changes.length + ' change' + (x.changes.length === 1 ? '' : 's') + ', ' + x.adds.length + ' new', body: s((proj(P) || {}).name) + ' — ↩ Undo is on the job' });
        if (x.gated.length) bell(pmOf(P), { kind: 'approval', link: '#todo', title: '📅 Revised schedule ' + s(dx.name) + ' would change ' + x.gated.length + ' contract date' + (x.gated.length === 1 ? '' : 's'), body: s((proj(P) || {}).name) + ' — ✅ Approve / ✖ Decline' });
      });
      if (!dx.id) { ST.mem[String(pid) + '|' + s(dx.name)] = Object.assign({ name: dx.name, pid: String(pid) }, { schedNew: rec }); return total; }
      return docsChange(function(list){
        var out = {}, d0 = list.filter(function(d){ return d.id === dx.id; })[0]; if (!d0) return out;
        var nd = Object.assign({}, d0, { schedNew: rec, updatedAt: c0.at });
        if (!s(nd.docKind) || nd.docKind === 'other') nd.docKind = 'schedule';
        if (gated.length) {   /* the revision waits for ✅ Approve: off the portals until then */
          nd.schedHold = { portalShare: d0.portalShare === true, shareSubs: d0.shareSubs === true, portalLive: d0.portalLive === true, at: c0.at };
          nd.portalShare = false; nd.shareSubs = false; nd.portalLive = false;
        }
        out[nd.id] = nd;
        if (!gated.length) supersedeInto(list, nd, out, c0);
        return out;
      }).then(function(){ return total; });
    });
  });
}
/* the older unsigned schedule documents of the job / site → archived (off the portals); the newest stays */
function supersedeInto(list, nd, out, c0){
  var Cx = C(), job = proj(nd.pid); if (!job) return;
  var arch = Cx.supersede(list, nd, { sites: Cx.sitesFor(job, projects(), knownSites(job, list)) });
  if (!arch.length) return;
  Cx.archiveDocs(list, arch, { at: c0.at, by: c0.by, how: 'post' }).forEach(function(d){ if (arch.some(function(a){ return a.id === d.id; })) out[d.id] = d; });
  nd.schedNew.archived = arch.map(function(a){ return a.id; });
}

/* ── the 📦 import / DOCSCHED / 📥 Place: ZIPSCHED's addSched(recs) comes here ── */
function viaAdd(recs, plain){
  var Cx = C(); if (!Cx) return plain(recs);
  var groups = {}, order = [];
  arr(recs).forEach(function(r){ var k = s(r.pid) + '|' + s(r.fromFile); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(r); });
  return docsNow().then(function(docs){
    var total = 0, step = Promise.resolve();
    order.forEach(function(k){
      var g = groups[k], r0 = g[0];
      step = step.then(function(){
        if (g.every(function(r){ return r.tentative === true || s(r.scope) === 'tentative'; })) return plain(g).then(function(n){ total += +n || 0; });   /* tentative: TENTPOST asks */
        var cands = docs.filter(function(d){ return d && d.deleted !== true && s(d.pid) === s(r0.pid) && (s(d.id) === s(r0.fromDocId) || low(d.name) === low(r0.fromFile)); });
        var doc = cands.filter(function(d){ return s(d.id) === s(r0.fromDocId); })[0] || cands.filter(function(d){ return r0.zipBatch && s(d.zipBatch) === s(r0.zipBatch); })[0] || cands.sort(function(a, b){ return s(b.uploadedAt).localeCompare(s(a.uploadedAt)); })[0] || { id: '', pid: s(r0.pid), name: s(r0.fromFile), uploadedAt: s(r0.createdAt) || nowIso() };
        var items = g.map(function(r){ return { t: r.title, s: r.date, e: r.endDateSch, who: r.assignee, site: r.site, sec: r.sec, key: r.keyHint === true, dd: r.docDate, rec: r }; });
        return post(s(r0.pid), doc, items, { via: s(r0.source) || 'import' }).then(function(n){ total += +n || 0; });
      });
    });
    return step.then(function(){ return total; });
  });
}

/* ── new files on a job: read here (one per tick) ── */
var TXT_OK = /\.(pdf|docx)$/i, SCH_OK = /\.(xlsx|xlsm|xls|csv|txt|pdf|docx)$/i;
var CT_NAME = /\b(contract|agreement|exhibit|appendix|attachment)\b/i, CT_NOT = /\bsub\b|subcontract|sub-?contractor|change\s*order|invoice|lien|waiver|insurance|\bcoi\b|\bw-?9\b|payroll|pay\s*app|schedule\s+of\s+values/i;
function posted(d){ return s(d.uploadedAt || d.savedAt || d.createdAt || d.uploaded || d.date); }
function postedIso(d){ var t = s(d.uploadedAt || d.savedAt || d.createdAt); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return t; var u = s(d.uploaded || d.date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(u)) return nowIso(); return u === nowIso().slice(0, 10) ? nowIso() : u + 'T12:00:00.000Z'; }   /* a job upload keeps only the day */
function isNew(d){ return posted(d).slice(0, 10) >= SINCE.slice(0, 10); }
function owns(d){ return !!d && (!!d.schedNew || isNew(d)); }
function kindOf(d){
  var Cx = C(), n = s(d.name).replace(/[_]+/g, ' ');
  if (Cx.isSchedName(n) && SCH_OK.test(n)) return 'sched';
  if (TXT_OK.test(n) && !CT_NOT.test(n) && (CT_NAME.test(n) || low(d.cat) === 'contracts')) return 'contract';
  return '';
}
/* a paper the 📅 schedule reader (SCHEDREAD: key dates → 📋 Tentative, its own versions) already read stays its own */
function readerIds(){ var h = {}; arr(crm().schedule).forEach(function(r){ if (r && r.source === 'schedread' && r.fromDocId) h[s(r.fromDocId)] = 1; }); return h; }
function candidates(list){
  var rd = readerIds();
  return arr(list).filter(function(d){
    if (rd[s(d.id)]) return false;
    if (!d.pid && !d.projectId || d.deleted === true || d.docArchived === true || d.schedNew || !isNew(d)) return false;
    if (!/^sb:crm-files\//.test(s(d.ref)) && !/^data:/i.test(s(d.data || d.url))) return false;
    var k = kindOf(d); if (!k) return false;
    if (k === 'sched' && s(d.source) === 'zip-import') return false;   /* the 📦 import read it (its own rows step) */
    return true;
  });
}
function blobOf(d){
  if (/^sb:crm-files\//.test(s(d.ref))) { if (typeof W._gcFileBlob !== 'function') return Promise.reject(new Error('the file store is not on this page')); return Promise.resolve(W._gcFileBlob(d.ref)); }
  return W.fetch(s(d.data || d.url)).then(function(r){ return r.blob(); });
}
function readOne(d){
  var Z = W._gcZipImport || {}, k = kindOf(d), nm = s(d.name);
  if (k === 'sched') {
    if (typeof Z.readSched !== 'function') return Promise.resolve(null);
    return Z.readSched({ name: nm, path: nm, size: +d.size || 0, get: function(){ return blobOf(d); } }).then(function(x){ return { items: arr(x && x.items), text: s(x && x.text), contract: false }; });
  }
  return blobOf(d).then(function(b){ return b.arrayBuffer(); }).then(function(buf){
    var u8 = new Uint8Array(buf);
    var f = /\.pdf$/i.test(nm) ? W._gcPdfText : W._gcDocxText; if (typeof f !== 'function') return null;
    return Promise.resolve(f(u8)).then(function(t){
      t = s(t); var sec = C().schedSection(t); if (!sec || typeof Z.schedFromText !== 'function') return { items: [], text: t.slice(0, 4000), contract: true, none: true };
      var items = arr(Z.schedFromText(sec)); var dd = C().docDate(t, nm, posted(d));
      items.forEach(function(it){ it.dd = dd.date; it.ddWhy = dd.why; });
      return { items: items, text: t.slice(0, 4000), contract: true, exhibit: true };
    });
  });
}
function readNext(){
  if (ST.busy || !C() || !canRead() || D.hidden) return Promise.resolve(null);
  var L = candidates(ST.docs ? mergeLocal(ST.docs) : docsLocal()); if (!L.length) return Promise.resolve(null);
  var d = L[0], pid = s(d.pid || d.projectId);
  ST.busy = true; ST.reads++; note('read ' + d.name);
  return readOne(d).then(function(x){
    var items = arr(x && x.items);
    if (readerIds()[s(d.id)]) { note('left to the schedule reader: ' + d.name); return null; }   /* read meanwhile by the 📅 schedule reader */
    if (items.length >= 2 && proj(pid)) {
      var doc = Object.assign({}, d, { _contract: C().isContractDoc(d), _text: x.text });   /* a signed contract's schedule / a contract exhibit: the schedule of record */
      return post(pid, doc, items, { via: 'job-file' });
    }
    return docsChange(function(list){ var o = {}; list.forEach(function(q){ if (q.id === d.id && !q.schedNew) o[q.id] = Object.assign({}, q, { schedNew: { v: 1, n: 0, state: 'none', at: nowIso(), by: myName(), why: x && x.none ? 'no schedule inside' : 'no dated rows' }, updatedAt: nowIso() }); }); return o; });
  }).catch(function(e){
    warn(e);
    return docsChange(function(list){ var o = {}; list.forEach(function(q){ if (q.id === d.id && !q.schedNew) { var t = (+(q.schedTries) || 0) + 1; o[q.id] = Object.assign({}, q, t >= 3 ? { schedNew: { v: 1, n: 0, state: 'unreadable', at: nowIso() } } : { schedTries: t }); } }); return o; });
  }).then(function(r){ ST.busy = false; return r; }, function(){ ST.busy = false; });
}
function mergeLocal(saved){ var m = {}, out = []; saved.forEach(function(d){ if (d && d.id) { m[d.id] = out.length; out.push(d); } }); docsLocal().forEach(function(d){ if (!d || !d.id) return; if (m[d.id] == null) out.push(d); else if (s(d.updatedAt) > s(out[m[d.id]].updatedAt)) out[m[d.id]] = stick(d, out[m[d.id]]); else out[m[d.id]] = stick(out[m[d.id]], d); }); return out; }

/* ── actions on the job (no confirm: each can be undone) ── */
function findDoc(list, id){ return arr(list).filter(function(d){ return d.id === id; })[0] || null; }
function resOf(d, pid){ return d && d.schedNew && d.schedNew.res ? d.schedNew.res[pid] : null; }
function setRes(d, pid, patch, top){ var sn = JSON.parse(JSON.stringify(d.schedNew)); sn.res[pid] = Object.assign({}, sn.res[pid], patch); if (top) Object.assign(sn, top); sn.mod = nowIso(); return Object.assign({}, d, { schedNew: sn, updatedAt: nowIso() }); }
/* the paper as the card shows it, when the saved list has lost its pending record */
function pendingDoc(list, docId, pid){
  var d = findDoc(list, docId), x = resOf(d, pid); if (x && x.state === 'pending') return d;
  var shown = findDoc(mergeLocal(arr(ST.docs)), docId), y = resOf(shown, pid);
  if (y && y.state === 'pending' && (!x || snStamp(shown.schedNew) > snStamp(d && d.schedNew))) return d ? Object.assign({}, d, { schedNew: shown.schedNew }, shown.schedHold && !d.schedHold ? { schedHold: shown.schedHold } : null) : shown;
  return null;
}
function whyNot(list, docId, pid, verb){
  var d = findDoc(list, docId) || findDoc(mergeLocal(arr(ST.docs)), docId), x = resOf(d, pid);
  if (!d) return 'Could not ' + verb + ': this schedule document is no longer on the job.';
  if (x && x.state === 'approved') return 'Already approved' + (x.approvedBy ? ' by ' + x.approvedBy : '') + ', nothing to ' + verb + '.';
  if (x && x.state === 'declined') return 'Already declined' + (x.declinedBy ? ' by ' + x.declinedBy : '') + ', nothing to ' + verb + '.';
  if (x && x.state === 'undone') return 'This schedule document was undone, nothing to ' + verb + '.';
  return 'Could not ' + verb + ': this revision is no longer waiting for approval. The card is refreshed.';
}
function failed(verb){ return function(e){ warn(e); toast('Could not ' + verb + ', nothing was changed. Please try again.'); return false; }; }
function approve(docId, pid){
  if (!canSee()) { toast('Only an admin or the job\u2019s PM can approve a revised schedule.'); return Promise.resolve(false); }
  return serial(function(){
    return docsNow().then(function(list){
      var d = pendingDoc(list, docId, pid), x = resOf(d, pid); if (!d) { toast(whyNot(list, docId, pid, 'approve')); return false; }
      var c0 = ctx(pid), dx = docInfo(Object.assign({}, d, { docDate: d.schedNew.docDate }), []), ap = null;
      dx.docDate = d.schedNew.docDate;
      return writeRows(function(base){ ap = C().approve(base, x.gated, dx, c0); return ap.rows; }).then(function(){
        histWrite(ap.hist.concat([{ id: 'SHD' + docId + pid + 'ok', pid: pid, at: c0.at, kind: 'decision', how: 'approval', by: c0.by, byEmail: c0.email, title: s(d.name), rowIds: x.gated.map(function(g){ return g.id; }), changes: [], file: s(d.name), docId: docId,
          text: '✅ ' + c0.by + ' approved the revised schedule ' + s(d.name) + ' (' + x.gated.length + ' contract date' + (x.gated.length === 1 ? '' : 's') + ')' }]));
        return docsChange(function(L2){
          var out = {}, d2 = pendingDoc(L2, docId, pid) || findDoc(L2, docId); if (!d2 || !d2.schedNew) return out;
          var allDone = Object.keys(d2.schedNew.res).every(function(P){ return P === pid || d2.schedNew.res[P].state !== 'pending'; });
          var nd = setRes(d2, pid, { state: 'approved', approvedBy: c0.by, approvedAt: c0.at, undoA: ap.undo }, allDone ? { state: 'applied' } : null);
          if (nd.schedHold && !nd.schedHold.released && allDone) { nd.portalShare = nd.schedHold.portalShare; nd.shareSubs = nd.schedHold.shareSubs; if (nd.schedHold.portalLive) nd.portalLive = true; nd.schedHold = Object.assign({}, nd.schedHold, { released: true, releasedAt: c0.at }); }
          out[nd.id] = nd;
          /* the contract schedule stays on the portals as the signed record */
          L2.forEach(function(q){ if (q.id === docId || s(q.pid) !== s(pid) || q.deleted === true) return; var isCt = (q.schedNew && q.schedNew.contract && +q.schedNew.n > 0); if (isCt) out[q.id] = Object.assign({}, q, { schedSupersededBy: { file: s(d.name), docId: docId, at: c0.at, by: c0.by }, updatedAt: c0.at }); });
          if (allDone) supersedeInto(L2, nd, out, c0);
          return out;
        }).then(function(){ toast('✅ Approved — the contract dates follow ' + s(d.name) + '.'); return true; });
      });
    });
  }).then(null, failed('approve')).then(function(r){ paint(true); return r; });
}
function decline(docId, pid){
  if (!canSee()) { toast('Only an admin or the job\u2019s PM can decline a revised schedule.'); return Promise.resolve(false); }
  return serial(function(){
    var c0 = ctx(pid), name = '', why = '';
    return docsChange(function(list){ var o = {}, d = pendingDoc(list, docId, pid); if (!d) { why = whyNot(list, docId, pid, 'decline'); return o; } name = s(d.name);
      var allDone = Object.keys(d.schedNew.res).every(function(P){ return P === pid || d.schedNew.res[P].state !== 'pending'; });
      o[d.id] = setRes(d, pid, { state: 'declined', declinedBy: c0.by, declinedAt: c0.at }, allDone ? { state: 'declined' } : null); return o; })
      .then(function(){ if (name) { histWrite([{ id: 'SHD' + docId + pid + 'no', pid: pid, at: c0.at, kind: 'decision', how: 'approval', by: c0.by, byEmail: c0.email, title: name, rowIds: [], changes: [], file: name, docId: docId, text: '✖ ' + c0.by + ' declined the revised schedule ' + name + ' — the contract dates stay' }]); toast('✖ Declined — the contract schedule stays.'); } else toast(why || 'Could not decline: this revision is no longer waiting for approval.'); return !!name; });
  }).then(null, failed('decline')).then(function(r){ paint(true); return r; });
}
function undoDoc(docId, pid, notSched){
  if (!canSee()) return Promise.resolve(false);
  return serial(function(){
    return docsNow().then(function(list){
      var d = findDoc(list, docId); if (!d || !d.schedNew) return false;
      var pids = notSched ? Object.keys(d.schedNew.res || {}) : [pid], c0 = ctx(pid), kept = [];
      var und = []; pids.forEach(function(P){ var x = resOf(d, P); if (x && x.state !== 'undone') und = und.concat(arr(x.undoA)).concat(arr(x.undo)); });
      return (und.length ? writeRows(function(base){ var u = C().undo(base, und, Object.assign({}, c0, { doc: d })); kept = u.kept; histWrite(u.hist); return u.rows; }) : Promise.resolve()).then(function(){
        return docsChange(function(L2){
          var out = {}, d2 = findDoc(L2, docId); if (!d2) return out;
          var sn = JSON.parse(JSON.stringify(d2.schedNew)); pids.forEach(function(P){ if (sn.res[P]) { sn.res[P].state = 'undone'; sn.res[P].undoneBy = c0.by; sn.res[P].undoneAt = c0.at; } });
          if (notSched) { sn.state = 'notsched'; sn.notSchedBy = c0.by; sn.notSchedAt = c0.at; } else if (Object.keys(sn.res).every(function(P){ return sn.res[P].state === 'undone'; })) sn.state = 'undone';
          var nd = Object.assign({}, d2, { schedNew: sn, updatedAt: c0.at });
          if (notSched && nd.docKind === 'schedule') nd.docKind = 'other';
          if (nd.schedHold && !nd.schedHold.released && (notSched || sn.state === 'undone')) { nd.portalShare = nd.schedHold.portalShare; nd.shareSubs = nd.schedHold.shareSubs; if (nd.schedHold.portalLive) nd.portalLive = true; nd.schedHold = Object.assign({}, nd.schedHold, { released: true, releasedAt: c0.at }); }
          out[nd.id] = nd;
          /* the documents this one had retired come back */
          arr(sn.archived).forEach(function(id){ var q = findDoc(L2, id); if (q && q.docArchived === true && q.supersededBy === docId) out[id] = W.GCDocSuper && W.GCDocSuper.restore ? W.GCDocSuper.restore(q, { at: c0.at, by: c0.by }) : Object.assign({}, q, { docArchived: false, restoredAt: c0.at, restoredBy: c0.by }); });
          return out;
        }).then(function(){ toast(notSched ? '✖ Not a schedule — the schedule is back as it was.' : '↩ Undone — the rows are back as they were' + (kept.length ? ' (' + kept.length + ' changed by hand since: kept)' : '') + '.'); return true; });
      });
    });
  }).then(function(r){ paint(true); return r; });
}
function missingAct(rowId, remove, file){
  if (!canSee()) return Promise.resolve(false);
  var c0 = ctx(openPid()), row = null;
  return serial(function(){ return writeRows(function(base){ return base.map(function(r){ if (s(r.id) !== s(rowId)) return r; row = r; var n = Object.assign({}, r, { updatedAt: c0.at, schedMissing: { cleared: true, at: c0.at, how: remove ? 'removed' : 'kept' } });
    if (remove) Object.assign(n, { archived: true, archivedWhy: 'not in the latest schedule (' + file + ')', archivedAt: c0.at, archivedBy: c0.by, schedSrc: Object.assign({}, r.schedSrc, { appliedAt: c0.at, kind: r.schedSrc ? r.schedSrc.kind : 'hand' }) }); else n.schedMissingKeep = true; return n; }); }); })
    .then(function(){ if (row && remove) histWrite([{ id: 'SHD' + rowId + 'rm' + c0.at, pid: s(row.pid), at: c0.at, kind: 'removed', how: 'document', by: c0.by, byEmail: c0.email, title: s(row.title), rowIds: [s(rowId)], changes: [{ f: 'date', from: s(row.date), to: '' }], file: file, text: '🗄 Removed “' + s(row.title) + '” — not in the latest schedule (' + file + ')' }]); paint(true); return !!row; });
}
function dismiss(docId, pid){ return serial(function(){ return docsChange(function(list){ var o = {}, d = findDoc(list, docId); if (resOf(d, pid)) o[d.id] = setRes(d, pid, { seenBy: myName(), seenAt: nowIso() }); return o; }); }).then(function(){ paint(true); }); }

/* ── 🧹 Tidy schedule documents (the job + its sibling jobs) ── */
/* the site names this client's schedule papers and rows already carry (a client's jobs named only after their sites) */
function knownSites(job, docs){
  var out = [], ids = {}; if (!job) return out;
  projects().forEach(function(p){ if (p && low(p.client) === low(job.client)) ids[String(p.id)] = 1; }); ids[String(job.id)] = 1;
  var add = function(v){ v = s(v).trim(); if (v && v.length <= 60 && out.indexOf(v) < 0) out.push(v); };
  arr(docs || (ST.docs ? mergeLocal(ST.docs) : docsLocal())).forEach(function(d){ if (d && ids[s(d.pid)] && d.schedNew && Array.isArray(d.schedNew.sites)) d.schedNew.sites.forEach(add); });
  arr(crm().schedule).forEach(function(r){ if (r && ids[s(r.pid)] && r.site) add(r.site); });
  return out;
}
function tidyPlan(pid){
  var job = proj(pid); if (!job) return { archive: [], keep: [], pids: [] };
  var L = ST.docs ? mergeLocal(ST.docs) : docsLocal(), hint = knownSites(job, L), pids = C().siblings(job, projects(), hint).map(function(p){ return String(p.id); });
  var t = C().tidy(L, { pids: pids, projects: projects(), hint: hint }); t.pids = pids; return t;
}
function tidyRun(pid){
  if (!canSee()) return Promise.resolve(null);
  var run = 'T' + Date.now().toString(36), c0 = ctx(pid), job = proj(pid);
  return serial(function(){
    return docsNow().then(function(list){
      var hint = knownSites(job, list), pids = C().siblings(job, projects(), hint).map(function(p){ return String(p.id); });
      var t = C().tidy(list, { pids: pids, projects: projects(), hint: hint }); if (!t.archive.length) return { n: 0, run: run, list: [] };
      var next = C().archiveDocs(list, t.archive, { at: c0.at, by: c0.by, how: 'tidy', run: run }), ids = {}; t.archive.forEach(function(a){ ids[a.id] = 1; });
      ST.docs = next;
      return saveDocs(next, ids).then(function(){ ST.tidyRun = { run: run, pid: pid, list: t.archive, at: c0.at }; return { n: t.archive.length, run: run, list: t.archive }; });
    });
  });
}
function tidyUndo(run){
  return serial(function(){ var c0 = ctx(openPid()); return docsChange(function(list){ var o = {}; list.forEach(function(d){ if (d.schedTidyRun === run && d.docArchived === true) { var n = W.GCDocSuper && W.GCDocSuper.restore ? W.GCDocSuper.restore(d, { at: c0.at, by: c0.by }) : Object.assign({}, d, { docArchived: false }); n.schedTidyUndone = n.schedTidyRun; n.updatedAt = c0.at; o[d.id] = n; } }); return o; }); });
}

/* ── ✅ Approvals: the revision waiting for an answer (admins + the job's PM) ── */
function apxRows(sc){
  if (!C()) return [];
  if (sc && sc.kind && !/^(admin|pm)$/.test(sc.kind)) return [];
  var out = [];
  mergeLocal(ST.docs || []).forEach(function(d){
    if (!d || !d.schedNew || d.schedNew.state !== 'pending' || d.deleted === true) return;
    Object.keys(d.schedNew.res || {}).forEach(function(P){
      var x = d.schedNew.res[P]; if (!x || x.state !== 'pending' || !arr(x.gated).length) return;
      var pm = pmOf(P); if (sc && sc.kind === 'pm' && pm && !samePerson(pm, sc.pm)) return;
      var job = proj(P), n = x.gated.length, id = 'schednew:' + d.id + ':' + P;
      out.push({ key: id, id: id, src: 'schednew', group: 'schednew', kind: 'sched_revision', kindL: 'Schedule revision', icon: '📅', title: '📅 Revised schedule ' + s(d.name) + ' would change ' + n + ' contract date' + (n === 1 ? '' : 's'),
        pid: P, job: s(job && job.name), pm: pm, step: 'pm', waits: 'Admins or the job’s PM', since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false,
        chain: x.gated.map(function(g){ return g.title + ': ' + C().fmt(g.from.s) + ' → ' + C().fmt(g.to.s); }).join(' · '),
        approve: { l: '✅ Approve', f: function(){ approve(d.id, P); } }, open: { l: '✖ Decline', f: function(){ decline(d.id, P); } }, doc: null,
        edit: { l: '📅 Open the job', f: function(){ try { W._navToJob(P); } catch (e) {} } }, drop: '' });
    });
  });
  return out;
}

/* ── the job's card ── */
function css(){
  if (D.getElementById('gcsn-css')) return;
  var cs = D.createElement('style'); cs.id = 'gcsn-css';
  cs.textContent = '#gcsn-card{margin:8px 0;display:flex;flex-direction:column;gap:8px;font:13.5px Inter,-apple-system,Arial,sans-serif;color:#1f2937;max-width:100%;box-sizing:border-box}' +
    '#gcsn-card .bx{background:#fff;border:1px solid #d6dbe3;border-radius:12px;padding:10px 12px;box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}#gcsn-card .bx.q{background:#fffbeb;border-color:#fcd34d}#gcsn-card .bx.ok{background:#f0fdf4;border-color:#86efac}' +
    '#gcsn-card .t{font-weight:800;margin-bottom:2px}#gcsn-card .mut{color:#64748b;font-size:12.5px}#gcsn-card ul{margin:4px 0 2px 18px;padding:0}#gcsn-card li{margin:2px 0}#gcsn-card details{margin-top:4px}#gcsn-card summary{cursor:pointer;font-weight:700;color:#334155;min-height:32px;display:flex;align-items:center}' +
    '.gcsn-b{border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:6px 12px;min-height:36px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;margin:6px 6px 0 0;max-width:100%}.gcsn-b.g{background:#16a34a;border-color:#15803d;color:#fff}.gcsn-b.r{background:#fff;border-color:#fca5a5;color:#b91c1c}' +
    '#gcsn-ov{position:fixed;inset:0;background:rgba(15,23,42,.35);z-index:100080;display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;box-sizing:border-box;overflow:auto}#gcsn-ov .m{background:#fff;border-radius:14px;max-width:620px;width:100%;padding:14px 16px;font:13.5px Inter,Arial,sans-serif;color:#1f2937;box-shadow:0 20px 50px rgba(15,23,42,.25);box-sizing:border-box;overflow-wrap:anywhere}';
  D.head.appendChild(cs);
}
function strip(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
function rng(o){ return o ? C().fmt(o.s) + (o.e ? ' – ' + C().fmt(o.e) : '') : ''; }
function plural(n, w){ return n + ' ' + w + (n === 1 ? '' : 's'); }
function cardHtml(pid){
  var docs = mergeLocal(ST.docs || []), weekAgo = new Date(Date.now() - 30 * 864e5).toISOString(), h = '', can = canSee();
  var mine = docs.filter(function(d){ var x = resOf(d, pid); return x && d.deleted !== true && d.schedNew.state !== 'notsched' && (x.state === 'pending' || (s(x.at) >= weekAgo && !x.seenBy && x.state !== 'undone')); })
    .sort(function(a, b){ return s(resOf(b, pid).at).localeCompare(s(resOf(a, pid).at)); }).slice(0, 4);
  mine.forEach(function(d){
    var x = resOf(d, pid), sn = d.schedNew, dated = C().fmt(sn.docDate), id = esc(d.id), P = esc(pid), jsite = proj(pid) ? C().siteOfJob(proj(pid), projects(), knownSites(proj(pid))) : '';
    if (x.state === 'pending') {
      h += '<div class="bx q" data-sn-doc="' + id + '"><div class="t">📅 Revised schedule ' + esc(d.name) + ' would change ' + plural(x.gated.length, 'contract date') + '</div><div class="mut">The contract schedule stays the schedule of record until someone approves. Dated ' + esc(dated) + '. Off the portals until approved.</div><ul>' +
        x.gated.map(function(g){ return '<li><b>' + esc(g.title) + '</b>' + (g.site && low(g.site) !== low(jsite) ? ' (' + esc(g.site) + ')' : '') + ': ' + esc(rng(g.from)) + ' → ' + esc(rng(g.to)) + (g.key ? ' · 🔑 key date' : '') + '</li>'; }).join('') + '</ul>' +
        (can ? '<button type="button" class="gcsn-b g" data-sn-ok="' + id + '" data-sn-pid="' + P + '">✅ Approve</button><button type="button" class="gcsn-b r" data-sn-no="' + id + '" data-sn-pid="' + P + '">✖ Decline</button>' : '') + '</div>';
      return;
    }
    var nk = x.kept.length, kh = x.kept.filter(function(k){ return /hand edit/.test(k.why); }).length;
    var line = '📅 Schedule from ' + esc(d.name) + ' (dated ' + esc(dated) + '): ' + plural(x.changes.length, 'change') + ', ' + kh + ' kept (hand edit newer), ' + x.adds.length + ' new.';
    var keys = Array.isArray(x.keys) && x.keys.length ? '<div class="mut">🔑 Key dates: ' + x.keys.map(esc).join(', ') + '</div>' : '';
    var st = x.state === 'approved' ? '<div class="mut">✅ Approved by ' + esc(x.approvedBy) + ' on ' + esc(C().fmt(x.approvedAt)) + ' — the contract schedule stays on the portals as the signed record.</div>' : x.state === 'declined' ? '<div class="mut">✖ Declined by ' + esc(x.declinedBy) + ' — the contract schedule stays.</div>' : '<div class="mut">Applied ' + esc(C().fmt(x.at)) + (x.by ? ' (' + esc(x.by) + ')' : '') + (sn.contract ? ' · contract schedule — its rows are the schedule of record' : ' · a hand edit made after this stays until the next schedule document') + '</div>';
    var det = '<details><summary>Show the rows</summary><ul>' +
      x.changes.map(function(c){ return '<li><b>' + esc(c.title) + '</b>: ' + esc(rng(c.from)) + ' → ' + esc(rng(c.to)) + (c.key ? ' · 🔑' : '') + '</li>'; }).join('') +
      x.adds.map(function(a){ return '<li>➕ <b>' + esc(a.t) + '</b>: ' + esc(rng(a)) + (a.key ? ' · 🔑' : '') + '</li>'; }).join('') +
      x.kept.map(function(k){ return '<li>✋ <b>' + esc(k.title) + '</b> — ' + esc(k.why) + '</li>'; }).join('') + '</ul></details>';
    var miss = arr(x.missing).filter(function(m){ var r = arr(crm().schedule).filter(function(q){ return s(q.id) === s(m.id); })[0]; return !r || (C().isMissing(r) && r.archived !== true); });
    var mh = miss.length ? '<div class="mut" style="margin-top:4px">Not in the latest schedule (' + esc(d.name) + '):</div>' + miss.map(function(m){ return '<div data-sn-miss="' + esc(m.id) + '">• <b>' + esc(m.title) + '</b>' + (m.date ? ' ' + esc(C().fmt(m.date)) : '') + (can ? ' <button type="button" class="gcsn-b r" data-sn-rm="' + esc(m.id) + '" data-sn-file="' + id + '">🗄 Remove</button><button type="button" class="gcsn-b" data-sn-keep="' + esc(m.id) + '" data-sn-file="' + id + '">Keep</button>' : '') + '</div>'; }).join('') : '';
    var dis = d.schedNew.state === 'declined' || x.state === 'declined';
    h += '<div class="bx ok" data-sn-doc="' + id + '"><div class="t" data-sn-line>' + line + '</div>' + keys + st + det + mh +
      (can ? (dis ? '' : '<button type="button" class="gcsn-b" data-sn-undo="' + id + '" data-sn-pid="' + P + '">↩ Undo</button>') + '<button type="button" class="gcsn-b" data-sn-not="' + id + '" data-sn-pid="' + P + '">✖ Not a schedule</button><button type="button" class="gcsn-b" data-sn-seen="' + id + '" data-sn-pid="' + P + '">✓ Got it</button>' : '') + '</div>';
  });
  if (can) {
    var t = tidyPlan(pid);
    if (t.archive.length) h += '<div class="bx" data-sn-tidybox><div class="t">🧹 ' + plural(t.archive.length, 'older schedule document') + ' still on the portals</div><div class="mut">' + (t.pids.length > 1 ? 'This job and its ' + (t.pids.length - 1) + ' sibling job' + (t.pids.length === 2 ? '' : 's') + '. ' : '') + 'Keep the newest per center on the portals; archive the older unsigned ones (restorable). A signed or contract schedule is never archived.</div><button type="button" class="gcsn-b" data-sn-tidy="' + esc(pid) + '">🧹 Tidy schedule documents</button></div>';
  }
  return h;
}
function paint(force){
  try {
    var host = D.getElementById('gcsn-card'), pid = openPid(), st = pid && C() ? strip() : null;
    if (!st || !canSee()) { if (host) host.remove(); return; }
    var h = cardHtml(pid);
    if (!h) { if (host) host.remove(); return; }
    if (host && !force && host.__h === h && host.parentElement) return;
    if (host && !force && host.parentElement && Date.now() - (ST.press || 0) < 2000) return;   /* SCHEDNEWESTFIX: never redraw under a finger */
    css();
    if (!host) { host = D.createElement('div'); host.id = 'gcsn-card'; host.setAttribute('data-gc-keep', '1'); host.addEventListener('pointerdown', function(){ ST.press = Date.now(); }, true); }
    if (host.nextElementSibling !== st) st.parentNode.insertBefore(host, st);
    host.__h = h; ST.cardN++; host.innerHTML = h;
    /* SCHEDNEWESTFIX: each button carries its own handler. The card redraws when a paper changes; a click that lands on a button
       just replaced used to bubble nowhere (detached from the card) and did nothing. Now it always acts on the revision it showed. */
    [].forEach.call(host.querySelectorAll('button'), function(b){ b.addEventListener('click', click); });
  } catch (e) { warn(e); }
}
function click(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return; var b;
  var dis = function(x){ x.disabled = true; };
  if ((b = t.closest('[data-sn-ok]'))) { dis(b); approve(b.getAttribute('data-sn-ok'), b.getAttribute('data-sn-pid')); return; }
  if ((b = t.closest('[data-sn-no]'))) { dis(b); decline(b.getAttribute('data-sn-no'), b.getAttribute('data-sn-pid')); return; }
  if ((b = t.closest('[data-sn-undo]'))) { dis(b); undoDoc(b.getAttribute('data-sn-undo'), b.getAttribute('data-sn-pid'), false); return; }
  if ((b = t.closest('[data-sn-not]'))) { dis(b); undoDoc(b.getAttribute('data-sn-not'), b.getAttribute('data-sn-pid'), true); return; }
  if ((b = t.closest('[data-sn-seen]'))) { dis(b); dismiss(b.getAttribute('data-sn-seen'), b.getAttribute('data-sn-pid')); return; }
  if ((b = t.closest('[data-sn-rm]'))) { dis(b); var d1 = findDoc(mergeLocal(ST.docs || []), b.getAttribute('data-sn-file')); missingAct(b.getAttribute('data-sn-rm'), true, s(d1 && d1.name)); return; }
  if ((b = t.closest('[data-sn-keep]'))) { dis(b); var d2 = findDoc(mergeLocal(ST.docs || []), b.getAttribute('data-sn-file')); missingAct(b.getAttribute('data-sn-keep'), false, s(d2 && d2.name)); return; }
  if ((b = t.closest('[data-sn-tidy]'))) { tidyOpen(b.getAttribute('data-sn-tidy')); return; }
}
function tidyOpen(pid){
  css(); var old = D.getElementById('gcsn-ov'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gcsn-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Tidy schedule documents');
  var t = tidyPlan(pid), byPid = {};
  t.archive.forEach(function(a){ var d = findDoc(mergeLocal(ST.docs || []), a.id); var P = s(d && d.pid); (byPid[P] = byPid[P] || []).push(a); });
  var body = '<div class="m"><div style="display:flex;gap:8px;align-items:center"><b style="flex:1;font-size:15px">🧹 Tidy schedule documents</b><button type="button" class="gcsn-b" data-sn-x aria-label="Close">×</button></div>' +
    '<div class="mut" style="color:#64748b">The newest schedule per job and center stays on the customer and sub portals. These older unsigned ones are archived — kept on the job (🗄 Show archived), off the portals, never deleted. A signed contract schedule always stays.</div>';
  Object.keys(byPid).forEach(function(P){ var j = proj(P); body += '<div style="margin-top:8px"><b>' + esc(j ? j.name : P) + '</b><ul style="margin:4px 0 0 18px;padding:0">' + byPid[P].map(function(a){ return '<li data-sn-arch="' + esc(a.id) + '">' + esc(a.name) + ' <span style="color:#64748b">→ superseded by ' + esc(a.toName) + '</span></li>'; }).join('') + '</ul></div>'; });
  body += '<div data-sn-tmsg style="margin-top:8px"></div><div><button type="button" class="gcsn-b g" data-sn-tgo>🧹 Archive ' + plural(t.archive.length, 'older schedule document') + '</button><button type="button" class="gcsn-b" data-sn-x>Cancel</button></div></div>';
  ov.innerHTML = body; D.body.appendChild(ov);
  ov.addEventListener('click', function(e){
    var tg = e.target; if (tg === ov || (tg.closest && tg.closest('[data-sn-x]'))) { ov.remove(); paint(true); return; }
    if (tg.closest && tg.closest('[data-sn-tgo]')) { tg.disabled = true; tidyRun(pid).then(function(r){ var m = ov.querySelector('[data-sn-tmsg]'); if (!r) return; m.innerHTML = '✅ ' + plural(r.n, 'older schedule document') + ' archived — off the portals. <button type="button" class="gcsn-b" data-sn-tundo="' + esc(r.run) + '">↩ Undo tidy</button>'; tg.style.display = 'none'; }); return; }
    var u = tg.closest && tg.closest('[data-sn-tundo]'); if (u) { u.disabled = true; tidyUndo(u.getAttribute('data-sn-tundo')).then(function(){ ov.querySelector('[data-sn-tmsg]').textContent = '↩ Undone — the documents are back on the portals as before.'; }); }
  });
}

/* ── the 3-second watch of the 📦 import script ── */
var lastLoad = 0;
/* SCHEDNEWESTFIX: a decision written here (✅ Approve / ✖ Decline / ↩ Undo / the step's own record) must stay saved. Another copy of
   the job's papers written to this computer's store a moment later (a cloud pull, another module saving its older list) used to put
   the pending record back: the card said "Declined" while the saved paper, the portals and the other computers still had it pending.
   For 2 minutes after a write, the 3-second check (no new timer) looks at the saved copy and saves this one again if it was lost. */
var MINE = {}, MINER = {}, REPAIRING = false;
function repairRows(){
  var ids = Object.keys(MINER).filter(function(k){ return Date.now() - MINER[k].at < 120000; });
  Object.keys(MINER).forEach(function(k){ if (ids.indexOf(k) < 0) delete MINER[k]; });
  if (!ids.length || typeof W.idbGet !== 'function') return Promise.resolve();
  return Promise.resolve(W.idbGet('schedule')).then(function(all){
    var lost = {}; ids.forEach(function(k){ var saved = arr(all).filter(function(r){ return String(r.id) === k; })[0]; if (!saved || stampOf(saved) < MINER[k].stamp) lost[k] = MINER[k].row; else delete MINER[k]; });
    if (!Object.keys(lost).length) return;
    note('rows saved again: ' + Object.keys(lost).join(','));
    return writeRows(function(base){ var seen = {}; var out = base.map(function(r){ if (r.id != null && lost[r.id] && stampOf(r) < stampOf(lost[r.id])) { seen[r.id] = 1; return lost[r.id]; } if (r.id != null && lost[r.id]) seen[r.id] = 1; return r; }); Object.keys(lost).forEach(function(k){ if (!seen[k]) out.push(lost[k]); }); return out; });
  });
}
function repair(){
  var ids = Object.keys(MINE).filter(function(k){ return Date.now() - MINE[k].at < 120000; });
  Object.keys(MINE).forEach(function(k){ if (ids.indexOf(k) < 0) delete MINE[k]; });
  if ((!ids.length && !Object.keys(MINER).length) || REPAIRING || typeof W.idbGet !== 'function') return;
  REPAIRING = true;
  repairRows().then(function(){ return W.idbGet('projectDocs'); }).then(function(all){
    var lost = {};
    ids.forEach(function(k){ var saved = findDoc(all, k), M = MINE[k]; var now = saved ? (M.sn ? snStamp(saved.schedNew) : s(saved.updatedAt)) : ''; if (!saved || now < M.stamp) lost[k] = 1; else delete MINE[k]; });
    if (!Object.keys(lost).length) return;
    note('saved again: ' + Object.keys(lost).join(','));
    var next = arr(all).map(function(d){ if (!d || !lost[d.id]) return d; var M = MINE[d.id]; return M.sn ? stick(d, M.doc) : Object.assign({}, d, M.doc); });
    return saveDocs(next, lost);
  }).then(function(){ REPAIRING = false; }, function(e){ REPAIRING = false; warn(e); });
}
function tick(){
  if (!C()) return;
  try {
    if (!ST.docs || Date.now() - lastLoad > 15000) { lastLoad = Date.now(); docsNow().then(function(l){ ST.docs = l; paint(false); }); }
    else { ST.docs = mergeLocal(ST.docs); }
    paint(false);
    repair();
    readNext();
  } catch (e) { warn(e); }
}
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(apxRows);   /* patch APXKEEP: the list of other modules' row FUNCTIONS is kept (this block's arr() keeps only objects) */
W._gcSchedNewest = { tick: tick, post: post, viaAdd: viaAdd, owns: owns, approve: approve, decline: decline, undo: function(d, p){ return undoDoc(d, p, false); }, notSchedule: function(d, p){ return undoDoc(d, p, true); },
  missing: missingAct, tidyPlan: tidyPlan, tidy: tidyRun, tidyUndo: tidyUndo, tidyOpen: tidyOpen, apxRows: apxRows, paint: function(){ paint(true); }, readNext: readNext,
  state: function(){ return { reads: ST.reads, posts: ST.posts, busy: ST.busy, last: ST.last.slice(), log: ST.log.slice(), hist: ST.hist.length, canSee: canSee(), canRead: canRead(), since: SINCE }; } };
try { console.log('[GC] 📅 schedule documents: newest wins, contract dates by approval (patch SCHEDNEWEST) — _gcSchedNewest'); } catch (e) {}
})();
