/* schednewest-core.js — patch SCHEDNEWEST (owner 12/16): "When I'm posting schedule documents whether that's schedule on contracts or in
   zips with documents in them and I post them into CRM it should read what document it is and where it's supposed to go. If it's a schedule
   it should edit that job's schedule to match the document ... they should only be showing the most recent most accurate schedules for
   company to see and make sure everything matches in portals too." + (12/16) "Make sure key dates are marked key dates and yes if a schedule
   is on contract it stays but a newer revised schedule can be approved to supersede it but only approved. If there is a schedule not in
   contract but hand written it gets overturned by real documentation without approval as soon as document is in it overrides schedule to
   this document."

   ONE pure file for the CRM page (index.html loads /schednewest-core.js → window.GCSchedNewest). No network, no storage, no clock except
   what is passed. The schedule is the ONE schedule (gc_kv "schedule", patch SCHEDSYNC) — the portals read it, so they follow by themselves.

   A ROW'S SOURCE (rowMeta): "document" (row.schedSrc: file, the document's date, when it was applied, who; or an older import: fromFile)
   or "hand" (a person's change: the job's schedule change history, gc_sched_history, how manual / voice / sync / auto / approval; a move
   approved from a sub request; a row typed in the CRM). The newest of the two is the row's source. A CONTRACT row (schedSrc.contract) came
   from a contract schedule (a signed contract's schedule, a contract exhibit / appendix) or an approved revision of it.

   THE RULE (plan → apply / approve), per job, per row (task + site / center):
     · not a contract row: a schedule document posted AFTER the row's last hand edit overrides it at once — no approval; a hand edit made
       after the document was posted stays ("kept — your hand edit on <date> is newer") until the next document;
     · a contract row: a revision NEVER changes it by itself — the change waits for ✅ Approve (gated); only then the dates move (still a
       contract row);
     · a document dated before the one the row already follows never beats it ("kept — a newer schedule (<file>) is already applied");
     · new rows are added; rows missing from a newer FULL schedule (not a look-ahead) of the same job / site are marked "Not in the
       latest schedule (<file>)" — never removed; personal / appointment rows are never touched;
     · key dates (start, completion, inspections, deliveries, milestones, deadlines, a row the document marks key) get keyDate: true — a
       newer document or a hand edit never takes the mark off;
     · tentative documents are not merged here (patch TENTPOST asks).
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCSchedNewest = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function p2(n){ return (n < 10 ? '0' : '') + n; }
function day(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmt(v){ var d = day(v); if (!d) return ''; return MN[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4); }
function hash(t){ var h = 5381; t = String(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function base(n){ return s(n).split(/[\\/]/).pop(); }

/* ── dates ── */
var MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
var MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
var DATE = '(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[\\/.-]\\d{1,2}[\\/.-](?:\\d{4}|\\d{2})(?![\\d\\/])|' + MON + '\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})';
function ymd(t){
  t = low(t).replace(/(st|nd|rd|th),?/, ',');
  var m, y, mo, d;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})$/.exec(t))) { y = +(m[3].length === 2 ? '20' + m[3] : m[3]); mo = +m[1]; d = +m[2]; }
  else if ((m = /^([a-z]+)\.?\s+(\d{1,2}),*\s*,?\s*(\d{4})$/.exec(t.replace(/,+/g, ',')))) { mo = MONS[m[1].slice(0, 3)] || 0; d = +m[2]; y = +m[3]; }
  else return '';
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return y + '-' + p2(mo) + '-' + p2(d);
}
var STRONG = new RegExp('\\b(?:revised|revision\\s+date|rev(?:ision)?\\.?\\s*(?:date)?|updated|last\\s+updated|update|as\\s+of|data\\s+date|issued|issue\\s+date|effective)\\s*(?:on|:|-|—)?\\s*' + DATE, 'gi');
var WEAK = new RegExp('\\b(?:printed|print\\s+date|run\\s+date|dated|date)\\s*(?:on|:|-|—)?\\s*' + DATE, 'gi');
function found(rx, text){ var out = [], m; rx.lastIndex = 0; while ((m = rx.exec(text))) { var d = ymd(m[1]); if (d) out.push(d); } return out.sort(); }
/* the document's date: printed on it ("Revised 12/15/2026", "Updated", "as of") → a date in the file name → the upload day */
function docDate(text, name, uploadedAt){
  var t = s(text).slice(0, 6000), a = found(STRONG, t);
  if (a.length) return { date: a[a.length - 1], why: 'printed' };
  var nm = base(name).replace(/[_]+/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, ''), rx = new RegExp(DATE, 'gi'), m, nd = [];
  while ((m = rx.exec(nm))) { var d = ymd(m[1]); if (d) nd.push(d); }
  var cm = /\b(20\d{2})(0[1-9]|1[0-2])([0-2]\d|3[01])\b/.exec(nm); if (cm) nd.push(cm[1] + '-' + cm[2] + '-' + cm[3]);
  if (nd.length) return { date: nd.sort().pop(), why: 'name' };
  var w = found(WEAK, t);
  if (w.length) return { date: w[w.length - 1], why: 'printed' };
  return { date: day(uploadedAt), why: 'upload' };
}

/* ── what the document is ── */
var NOT_SCHED = /schedule\s+of\s+values|\bsov\b|pay\s*app|invoice|\bpay(ment)?\s+schedule|draw\s+schedule|fee\s+schedule|rate\s+schedule|insurance\s+schedule/i;
function nameWords(n){ return base(n).replace(/[_]+/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, ''); }
function isSchedName(n){ var w = nameWords(n); return !NOT_SCHED.test(w) && /schedul|look\s*-?\s*ahead|timeline|gantt|baseline|milestones/i.test(w); }
var LOOKAHEAD = /look\s*-?\s*ahead|\b\d{1,2}\s*-?\s*(week|wk)s?\b|weekly|this\s+week|next\s+week/i;
function isFull(n){ return !LOOKAHEAD.test(nameWords(n)); }
var CT_WORD = /\b(contract|agreement|subcontract)\b/i, EXH = /\b(exhibit|appendix|attachment|schedule\s+[a-z]\b)/i;
function signedDoc(d){
  d = d || {};
  if (d.signedCopy === true) return true; if (d.signedCopy === false) return false;
  if (/^portal-signature/.test(s(d.source)) || s(d.signedAt) || s(d.customerSignedAt) || s(d.executedAt) || s(d.bsSigned) === 'signed') return true;
  var n = nameWords(d.name); return /\b(signed|executed|countersigned)\b/i.test(n) && !/\b(un-?signed|to\s+be\s+signed|for\s+signature)\b/i.test(n);
}
/* a contract schedule: in a signed contract, or attached as a contract exhibit / appendix (never a sub's paper) */
function isContractDoc(d){
  d = d || {}; var n = nameWords(d.name);
  if (d.schedContract === true || d.contract === true) return true;
  if (d.schedContract === false) return false;
  if (/\bsub\b|subcontract|sub-?contractor|schedule\s+of\s+values/i.test(n)) return false;
  if (EXH.test(n) && (CT_WORD.test(n) || isSchedName(n) || low(d.cat) === 'contracts')) return true;
  return (CT_WORD.test(n) || low(d.cat) === 'contracts') && signedDoc(d);
}
/* the schedule exhibit / appendix inside a contract's text ('' = none) */
var SEC = /^.{0,40}\b(?:(?:exhibit|appendix|attachment|schedule)\s+[a-z0-9]{1,3}\b.{0,40})?(?:tentative\s+|preliminary\s+|proposed\s+|project\s+|construction\s+|baseline\s+|work\s+)+schedule\b.*$/im;
function schedSection(text){
  var t = s(text); if (!t) return '';
  var lines = t.split(/\n/), dated = new RegExp(DATE, 'i');
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim();
    if (!SEC.test(l) || /schedule\s+of\s+values|payment|shall\s+(keep|submit|provide)/i.test(l) || l.length > 140) continue;
    var rest = lines.slice(i + 1, i + 60).filter(function(x){ return dated.test(x); });
    if (rest.length >= 2) return lines.slice(i).join('\n');
  }
  return '';
}

/* ── sites (Head Start: one job per center, or one job with several centers) ── */
/* sibling jobs: one client's jobs whose names share a common part on either side of " - " —
   "Head Start - Brinkley" / "Head Start - Des Arc" (site last) or "Brinkley - CDI" / "Des Arc - CDI" (site first).
   No shared part: the client's jobs whose names hold a site the schedule names (hint). → [{ p, site }] */
function nameParts(n){ return s(n).split(/\s+[-\u2013\u2014]\s+/).map(function(x){ return x.trim(); }).filter(Boolean); }
function nameSplits(n){ var P = nameParts(n), out = []; for (var i = 1; i < P.length; i++) out.push({ left: P.slice(0, i).join(' - '), right: P.slice(i).join(' - ') }); return out; }
function group(job, projects, hint){
  if (!job) return [];
  var peers = arr(projects).filter(function(p){ return p && low(p.client) === low(job.client); });
  if (!peers.some(function(p){ return s(p.id) === s(job.id); })) peers.push(job);
  var best = null;
  nameSplits(job.name).forEach(function(sp){
    ['last', 'first'].forEach(function(o){
      var base = low(o === 'last' ? sp.left : sp.right), mem = [];
      peers.forEach(function(p){ var hit = nameSplits(p.name).filter(function(q){ return low(o === 'last' ? q.left : q.right) === base; })[0]; if (hit) mem.push({ p: p, site: o === 'last' ? hit.right : hit.left }); });
      if (mem.length >= 2 && (!best || mem.length > best.length)) best = mem;
    });
  });
  if (best) return best;
  var names = []; (Array.isArray(hint) ? hint : []).forEach(function(h){ h = s(h).trim(); if (h && names.indexOf(h) < 0) names.push(h); });
  if (names.length && low(job.client)) {
    var mem2 = []; peers.forEach(function(p){ var st = findSite(s(p.name), names); if (st) mem2.push({ p: p, site: st }); });
    if (mem2.length >= 2 && mem2.some(function(m){ return s(m.p.id) === s(job.id); })) return mem2;
  }
  return [{ p: job, site: '' }];
}
function siblings(job, projects, hint){ return group(job, projects, hint).map(function(m){ return m.p; }); }
function siteOfJob(job, projects, hint){ var g = group(job, projects, hint); if (g.length < 2) return ''; var m = g.filter(function(x){ return s(x.p.id) === s(job.id); })[0]; return m ? m.site : ''; }
function sitesFor(job, projects, hint){ var out = []; group(job, projects, hint).forEach(function(m){ if (m.site && out.indexOf(m.site) < 0) out.push(m.site); }); return out.length > 1 ? out : []; }
function siteHint(items){ var out = []; arr(items).forEach(function(it){ [it && it.site, it && it.sec].forEach(function(v){ v = s(v).trim(); if (v && v.length <= 60 && out.indexOf(v) < 0) out.push(v); }); }); return out; }
function sw(t){ return ' ' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function findSite(t, sites){ var w = sw(t), best = ''; arr(sites.map(function(x){ return { x: x }; })).forEach(function(o){ var k = sw(o.x); if (k.trim() && w.indexOf(k) >= 0 && k.length > best.length) best = o.x; }); return best; }
function siteOf(it, sites){ sites = sites || []; return findSite(s(it.site), sites) || findSite(s(it.sec), sites) || findSite(s(it.t || it.title), sites) || ''; }
/* the items of a file posted on a job → per job (a row naming a sibling job's site goes to that job) */
function route(items, job, projects){
  var hint = siteHint(items), g = group(job, projects, hint), sites = sitesFor(job, projects, hint), out = {}, bySite = {};
  if (g.length > 1) g.forEach(function(m){ if (m.site) bySite[low(m.site)] = String(m.p.id); });
  out[String(job.id)] = [];
  arr(items).forEach(function(it){ var st = siteOf(it, sites), pid = st && bySite[low(st)] ? bySite[low(st)] : String(job.id); (out[pid] = out[pid] || []).push(Object.assign({}, it, { site: st || s(it.site) })); });
  return out;
}

/* ── titles + key dates ── */
function norm(t){ return low(t).replace(/^[\s\-–•*]*(?:[a-z]{0,3}[\-.]?\d+(?:[.\-]\d+)*[\s.)\-:]+)?/, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
var KEY_T = /\b(project start|job start|start date|start of (work|construction)|kick.?off|notice to proceed|mobiliz\w*|substantial(ly)? complet\w*|final complet\w*|completion|complete by|project (end|finish|complete)|finish date|end date|final walk.?through|walk.?through|move.?in|turn.?over|hand.?over|close.?out|inspection|inspect\w*|deliver(y|ies|ed)?|milestone|permit|deadline|key date|due date|owner occupancy|certificate of occupancy)\b/i;
function isKeyItem(it){ return !!it && (it.key === true || KEY_T.test(s(it.t || it.title)) || /\b(milestone|key|deadline)\b/i.test(s(it.trade || it.type))); }

/* ── a row's source ── */
var DOC_HOW = /^(document|document-undo|approval-doc)$/;
function isDocRow(r){ return !!(r && (r.schedSrc && r.schedSrc.kind === 'document' || /^(zip-import|job-doc)$/.test(s(r.source)) || s(r.fromFile))); }
function rowMeta(r, hist){
  r = r || {};
  var sc = r.schedSrc && r.schedSrc.kind === 'document' ? r.schedSrc : null, docRow = isDocRow(r);
  var dAt = sc ? s(sc.appliedAt) : (docRow ? s(r.createdAt) : ''), dDate = sc ? s(sc.docDate) : (docRow ? day(r.createdAt) : '');
  var handAt = '', handBy = '';
  var take = function(at, by){ at = s(at); if (at && at > handAt) { handAt = at; handBy = s(by); } };
  arr(hist).forEach(function(h){
    if (!Array.isArray(h.rowIds) || h.rowIds.indexOf(s(r.id)) < 0 || DOC_HOW.test(s(h.how))) return;
    if (h.kind === 'changed' || h.kind === 'removed' || (h.kind === 'added' && !docRow)) take(h.at, h.by);
  });
  if (s(r.movedAt) && !/^follows/.test(s(r.movedBy))) take(r.movedAt, r.movedBy);
  if (s(r.handAt)) take(r.handAt, r.handBy);
  if (!docRow) take(r.createdAt || r.updatedAt || '0000', r.createdBy || r.by);
  var src = handAt && (!dAt || handAt > dAt) ? 'hand' : (docRow ? 'document' : 'hand');
  return { src: src, contract: !!(sc && sc.contract), handAt: handAt === '0000' ? '' : handAt, handBy: handBy, docAt: dAt, docDate: dDate, file: sc ? s(sc.file) : s(r.fromFile), docId: sc ? s(sc.docId) : s(r.fromDocId), key: r.keyDate === true };
}
function isMissing(r){ return !!(r && r.schedMissing && r.schedMissing.file && !r.schedMissing.cleared); }   /* "Not in the latest schedule" (a cleared mark stays as { cleared }) */
function startOf(r){ return day(r.date || r.start); }
function endOf(r){ var e = day(r.endDateSch || r.endDate || r.end); return e && e > startOf(r) ? e : ''; }
function live(r){ return !!r && r.deleted !== true && r.archived !== true && r._deleted !== true && !/^(personal|private)$/i.test(s(r.scope)) && r.private !== true && !s(r.apptId) && !/^(appointment|meeting|personal)$/i.test(s(r.type)); }

/* ── the plan for ONE job ── */
function plan(rows, items, doc, opt){
  opt = opt || {}; doc = doc || {};
  var pid = s(opt.pid || doc.pid), hist = arr(opt.hist), sites = opt.sites || [], postedAt = s(doc.uploadedAt || doc.savedAt || doc.createdAt || opt.at), dDate = s(doc.docDate) || day(postedAt);
  var docContract = isContractDoc(doc);
  var mine = arr(rows).filter(function(r){ return s(r.pid) === pid && live(r) && !(r.tentative === true || s(r.scope) === 'tentative'); });
  var rSite = function(r){ return s(r.site) || findSite(r.title, sites) || s(opt.jobSite); };
  var out = { pid: pid, file: s(doc.name), docId: s(doc.id), docDate: dDate, contract: docContract, changes: [], gated: [], adds: [], kept: [], missing: [], keys: [], same: 0, matched: {} };
  var used = {};
  arr(items).forEach(function(it){
    var t = s(it.t || it.title), nt = norm(t), st = s(it.site) || s(opt.jobSite), key = isKeyItem(it);
    if (!nt || !day(it.s || it.date)) return;
    var to = { s: day(it.s || it.date), e: day(it.e || it.endDateSch) && day(it.e || it.endDateSch) > day(it.s || it.date) ? day(it.e || it.endDateSch) : '' };
    if (key && out.keys.indexOf(t) < 0) out.keys.push(t);
    var cand = mine.filter(function(r){ return !used[r.id] && norm(r.title) === nt; });
    var hit = cand.filter(function(r){ return low(rSite(r)) === low(st); })[0] || (cand.length === 1 && (!st || !rSite(cand[0])) ? cand[0] : null);
    if (!hit) { out.adds.push({ t: t, s: to.s, e: to.e, site: st, key: key, who: s(it.who || it.assignee), trade: s(it.trade), du: +it.du || 0, rec: it.rec || null }); return; }
    used[hit.id] = 1; out.matched[hit.id] = 1;
    var m = rowMeta(hit, hist), from = { s: startOf(hit), e: endOf(hit) };
    var c = { id: s(hit.id), title: s(hit.title), site: st, from: from, to: to, key: key || m.key, contract: m.contract, wasSrc: m.src };
    if (from.s === to.s && from.e === to.e) { out.same++; if (key && hit.keyDate !== true) out.changes.push(Object.assign(c, { keyOnly: true })); return; }
    if (m.src === 'hand' && m.handAt && postedAt && m.handAt > postedAt) { out.kept.push(Object.assign(c, { why: 'kept — your hand edit on ' + fmt(m.handAt) + ' is newer' + (m.handBy ? ' (' + m.handBy + ')' : '') })); return; }
    if (m.src === 'document' && m.docDate && dDate && m.docDate > dDate && !(m.docId && m.docId === s(doc.id))) { out.kept.push(Object.assign(c, { why: 'kept — a newer schedule (' + m.file + ', ' + fmt(m.docDate) + ') is already applied' })); return; }
    if (m.contract) { out.gated.push(c); return; }
    out.changes.push(c);
  });
  if (isFull(doc.name) && arr(items).length >= 3) {
    var cov = {}; arr(items).forEach(function(it){ cov[low(s(it.site) || s(opt.jobSite))] = 1; });
    mine.forEach(function(r){ if (out.matched[r.id] || r.schedMissingKeep === true) return; var k = low(rSite(r)); if (cov[k] || (cov[''] && Object.keys(cov).length === 1)) out.missing.push({ id: s(r.id), title: s(r.title), site: rSite(r), date: startOf(r) }); });
  }
  return out;
}

/* ── apply / approve / undo ── */
var SNAPF = ['date', 'endDateSch', 'endDate', 'days', 'schedSrc', 'keyDate', 'schedMissing', 'archived', 'archivedWhy', 'archivedAt', 'archivedBy'];
function snapOf(r){ var o = {}; SNAPF.forEach(function(f){ o[f] = r[f] === undefined ? null : JSON.parse(JSON.stringify(r[f])); }); return o; }
function setDates(r, to){
  var n = Object.assign({}, r, { date: to.s });
  if (to.e || r.endDateSch != null) n.endDateSch = to.e || '';
  if (r.endDate != null) n.endDate = to.e || to.s;
  if (r.days != null) n.days = Math.round((Date.parse((to.e || to.s) + 'T12:00:00Z') - Date.parse(to.s + 'T12:00:00Z')) / 864e5) + 1;
  return n;
}
function histOf(kind, how, pid, r, ch, ctx, doc, why){
  var changes = [];
  if (ch) { changes.push({ f: 'date', from: ch.from.s, to: ch.to.s }); if (ch.from.e !== ch.to.e) changes.push({ f: 'endDate', from: ch.from.e, to: ch.to.e }); }
  var t = s(r.title), file = s(doc && doc.name);
  var text;
  if (how === 'document-undo') text = '↩ Undone (' + file + '): “' + t + '”';
  else if (kind === 'added') text = 'Added “' + t + '” · ' + fmt(r.date) + ' (from ' + file + ')';
  else if (kind === 'decision' || !ch) text = why || t;
  else text = '“' + t + '”: ' + fmt(ch.from.s) + (ch.from.e ? '–' + fmt(ch.from.e) : '') + ' → ' + fmt(ch.to.s) + (ch.to.e ? '–' + fmt(ch.to.e) : '') + ' (from ' + file + ')';
  return { id: 'SHD' + hash([pid, kind, how, s(r.id), ctx.at, file].join('|')), pid: pid, at: ctx.at, kind: kind, how: how, by: ctx.by, byEmail: s(ctx.email), title: t, rowIds: [s(r.id)], changes: changes, text: text, file: file, docId: s(doc && doc.id), why: why || '' };
}
function srcOf(doc, ctx, contract, extra){ return Object.assign({ kind: 'document', file: s(doc.name), docId: s(doc.id), docDate: s(doc.docDate) || day(doc.uploadedAt) || day(ctx.at), postedAt: s(doc.uploadedAt), appliedAt: ctx.at, by: ctx.by, contract: !!contract }, extra || {}); }
function newId(pid, doc, i, t){ return 'SCH' + hash([pid, s(doc.id || doc.name), t, i].join('|')) + hash(String(i) + t).slice(0, 3) + '_' + i; }
function apply(rows, pl, doc, ctx){
  ctx = ctx || {}; doc = doc || {};
  var list = arr(rows).slice(), idx = {}, undo = [], hist = [], pid = s(pl.pid);
  list.forEach(function(r, i){ idx[s(r.id)] = i; });
  pl.changes.forEach(function(c){
    var i = idx[c.id]; if (i == null) return; var r = list[i];
    undo.push({ id: c.id, before: snapOf(r) });
    var n = c.keyOnly ? Object.assign({}, r) : setDates(r, c.to);
    n.schedSrc = srcOf(doc, ctx, c.contract || pl.contract); if (c.key || r.keyDate === true) n.keyDate = true;
    if (isMissing(n)) n.schedMissing = { cleared: true, at: ctx.at }; n.updatedAt = ctx.at; list[i] = n;
    undo[undo.length - 1].after = { date: s(n.date), end: s(n.endDateSch) };
    if (!c.keyOnly) hist.push(histOf('changed', 'document', pid, r, c, ctx, doc));
  });
  pl.adds.forEach(function(a, k){
    var base = a.rec ? Object.assign({}, a.rec) : {};
    var n = Object.assign({ id: newId(pid, doc, k, a.t), pid: pid, title: a.t, date: a.s, endDateSch: a.e || '', time: '08:00', endTime: '17:00', assignee: a.who || '', vendor: '', type: 'work',
      address: s(ctx.address), notes: [a.e ? 'End: ' + a.e : '', a.trade ? 'Trade: ' + a.trade : '', 'From ' + s(doc.name)].filter(Boolean).join(' | '), scope: 'company', tentative: false, by: ctx.by, createdBy: ctx.by,
      source: 'job-doc', fromFile: s(doc.name), fromDocId: s(doc.id), createdAt: ctx.at }, base);
    n.title = a.t; n.date = a.s; n.endDateSch = a.e || ''; n.pid = pid;
    if (a.site) n.site = a.site;
    if (a.key) n.keyDate = true;
    n.schedSrc = srcOf(doc, ctx, pl.contract, { added: true });
    list.push(n); idx[s(n.id)] = list.length - 1;
    undo.push({ id: s(n.id), added: true });
    hist.push(histOf('added', 'document', pid, n, null, ctx, doc));
  });
  pl.missing.forEach(function(m){
    var i = idx[m.id]; if (i == null) return; var r = list[i];
    undo.push({ id: m.id, before: snapOf(r) });
    list[i] = Object.assign({}, r, { schedMissing: { file: s(doc.name), docId: s(doc.id), at: ctx.at }, updatedAt: ctx.at });
  });
  return { rows: list, undo: undo, hist: hist };
}
function approve(rows, gated, doc, ctx){
  ctx = ctx || {};
  var pl = { pid: s(ctx.pid || doc.pid), contract: true, changes: arr(gated).map(function(g){ return Object.assign({}, g, { contract: true }); }), adds: [], missing: [] };
  var r = apply(rows, pl, doc, ctx);
  r.rows = r.rows.map(function(x){ return pl.changes.some(function(c){ return c.id === s(x.id); }) ? Object.assign({}, x, { schedSrc: Object.assign({}, x.schedSrc, { approvedBy: ctx.by, approvedAt: ctx.at, revision: true }) }) : x; });
  var why = 'Approved revised schedule ' + s(doc.name) + ' (' + ctx.by + ')';
  r.hist = r.hist.map(function(h){ return Object.assign(h, { how: 'approval', why: why, id: h.id + 'a' }); });
  return r;
}
function undo(rows, und, ctx){
  ctx = ctx || {};
  var list = arr(rows).slice(), idx = {}, hist = [], kept = [];
  list.forEach(function(r, i){ idx[s(r.id)] = i; });
  arr(und).slice().reverse().forEach(function(u){
    var i = idx[s(u.id)]; if (i == null) return; var r = list[i], n;
    if (u.added) n = Object.assign({}, r, { archived: true, archivedWhy: 'schedule document undone', archivedAt: ctx.at, archivedBy: ctx.by, schedSrc: Object.assign({}, r.schedSrc, { undoneAt: ctx.at, appliedAt: ctx.at }) });
    else if (u.after && (s(r.date) !== u.after.date || s(r.endDateSch) !== u.after.end)) { kept.push({ id: s(r.id), title: s(r.title) }); return; }   /* changed by hand since: that stays */
    else {   /* a field that was not there comes back as null / '' (a later merge of the old copy never brings the value back) */
      n = Object.assign({}, r); Object.keys(u.before || {}).forEach(function(f){ var v = u.before[f]; if (v !== null) n[f] = v; else if (f === 'schedMissing') n[f] = { cleared: true, at: ctx.at }; else if (f === 'keyDate') n[f] = false; else if (f === 'endDateSch') { if (n[f] != null) n[f] = ''; } else if (f !== 'schedSrc') delete n[f]; });
      if (u.before && u.before.schedSrc === null) n.schedSrc = { kind: 'hand', appliedAt: ctx.at, undone: s(r.schedSrc && r.schedSrc.file) };
    }
    n.updatedAt = ctx.at; list[i] = n;
    if (u.added || (u.before && (s(u.before.date) !== s(r.date) || s(u.before.endDateSch) !== s(r.endDateSch)))) hist.push(histOf('changed', 'document-undo', s(r.pid), r, null, ctx, ctx.doc || { name: s(r.schedSrc && r.schedSrc.file) }));
  });
  return { rows: list, hist: hist, kept: kept };
}

/* ── schedule documents: newest per job + site on the portals (the older unsigned ones archived) ── */
function isSchedDoc(d){ return !!d && d.deleted !== true && ((d.schedNew && +d.schedNew.n > 0) || isSchedName(d.name)) && !(d.schedNew && /^(notsched|pending|declined|undone|none)$/.test(s(d.schedNew.state))); }   /* a revision waiting / declined / undone is not the current schedule */
function docSites(d, sites){ var L = d.schedNew && Array.isArray(d.schedNew.sites) ? d.schedNew.sites.filter(Boolean) : []; if (!L.length) { var st = findSite(nameWords(d.name), sites || []); if (st) L = [st]; } return L; }
function dateOfDoc(d){ return s(d.schedNew && d.schedNew.docDate) || docDate('', d.name, d.uploadedAt || d.savedAt).date; }
function keeps(d){ return signedDoc(d) || isContractDoc(d) || !!(d.schedNew && d.schedNew.contract) || d.signedTwinKeep === true || d.schedKeep === true; }
/* newer: the newest schedule document; older: the job's other schedule documents → the unsigned / non-contract ones covering no other site */
function supersede(docs, newer, opt){
  opt = opt || {}; var sites = opt.sites || [], ns = docSites(newer, sites), nd = dateOfDoc(newer), out = [];
  arr(docs).forEach(function(d){
    if (d.id === newer.id || s(d.pid) !== s(newer.pid) || d.docArchived === true || !isSchedDoc(d) || keeps(d) || !isFull(d.name) && isFull(newer.name) === false) return;
    if (!isFull(newer.name) && isFull(d.name)) return;   /* a look-ahead never retires the full schedule */
    var ds = docSites(d, sites); if (ns.length && ds.length && ds.some(function(x){ return ns.indexOf(x) < 0; })) return;
    if (ns.length && !ds.length && sites.length > 1) return;
    if (dateOfDoc(d) > nd) return;
    out.push({ id: s(d.id), name: s(d.name), to: s(newer.id), toName: s(newer.name) });
  });
  return out;
}
function tidy(docs, opt){
  opt = opt || {};
  var pids = (opt.pids || []).map(String), projects = opt.projects || [], groups = {}, out = { archive: [], keep: [] };
  arr(docs).forEach(function(d){
    if (pids.indexOf(s(d.pid)) < 0 || d.docArchived === true || !isSchedDoc(d)) return;
    var job = arr(projects).filter(function(p){ return s(p.id) === s(d.pid); })[0], sites = job ? sitesFor(job, projects, opt.hint) : [];
    var ds = docSites(d, sites), k = s(d.pid) + '|' + (ds.length ? ds.slice().sort().join(',') : (job ? siteOfJob(job, projects, opt.hint) : '')) + '|' + (isFull(d.name) ? 'full' : 'la');
    (groups[k] = groups[k] || []).push(d);
  });
  Object.keys(groups).forEach(function(k){
    var g = groups[k].slice().sort(function(a, b){ var x = dateOfDoc(a), y = dateOfDoc(b); return x < y ? 1 : x > y ? -1 : s(b.uploadedAt).localeCompare(s(a.uploadedAt)); });
    var win = g.filter(function(d){ return !keeps(d) || true; })[0];
    g.forEach(function(d){ if (d === win || keeps(d)) out.keep.push(s(d.id)); else out.archive.push({ id: s(d.id), name: s(d.name), to: s(win.id), toName: s(win.name) }); });
  });
  return out;
}
function archiveDocs(docs, list, o){
  o = o || {}; var m = {}; arr(list).forEach(function(x){ m[x.id] = x; });
  return arr(docs).map(function(d){
    var x = m[s(d.id)]; if (!x || d.docArchived === true) return d;
    var n = Object.assign({}, d, { docArchived: true, archivedAt: s(o.at), archivedBy: s(o.by), archivedWhy: 'an older schedule', archivedHow: 'schedule ' + s(o.how), supersededBy: x.to, supersededByName: x.toName, updatedAt: s(o.at) || d.updatedAt });
    if (o.run) n.schedTidyRun = o.run;
    return n;
  });
}

return { docDate: docDate, isFull: isFull, isSchedName: isSchedName, isContractDoc: isContractDoc, signedDoc: signedDoc, schedSection: schedSection, siblings: siblings, group: group, siteHint: siteHint, siteOfJob: siteOfJob, sitesFor: sitesFor,
  siteOf: siteOf, findSite: findSite, route: route, norm: norm, isKeyItem: isKeyItem, rowMeta: rowMeta, isDocRow: isDocRow, live: live, plan: plan, apply: apply, approve: approve, undo: undo, isSchedDoc: isSchedDoc,
  docSites: docSites, dateOfDoc: dateOfDoc, supersede: supersede, tidy: tidy, archiveDocs: archiveDocs, fmt: fmt, startOf: startOf, endOf: endOf, isMissing: isMissing };
});
