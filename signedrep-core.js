/* signedrep-core.js — patch SIGNEDREP (owner 12/16): "When I send in documents that are now signed that replaces the ones that aren't in
   portals and our documents and deleted the ones that are not signed because there is a signed to take its place. Don't delete the
   unsigned documents that don't have a signed replacement." + (12/16) "So when I get signatures on documents in portal they always
   supersede non signed documents keep unsigned paperwork in portals and in system. Delete unsigned paperwork if returned a different way
   and doubled up the document but it has a signed twin keep that one".

   ONE file for the CRM page (index.html loads /signedrep-core.js → window.GCSignedRep); pure: no network, no storage, no clock except
   what is passed. The portals hide a replaced paper through docver-core.js (docArchived + signedReplacedBy, and the original of a portal
   signature) — the same rule on the customer portal (portal.js) and the sub portal (portal-access.js).

   "DELETE" = ARCHIVE: the unsigned twin is kept on the job (🗄 Show archived, "Replaced by signed copy on <date>"), off every portal,
   never deleted; ↩ Restore makes it a current paper again for good (signedTwinKeep).

   THE SIGNED COPY: the ✍ "This is the signed copy" box on upload (signedCopy true / false — the box wins), a portal signature (source
   portal-signature / portal-signature-sub), a signed date on the record, "signed" / "executed" / "countersigned" in the name.
   ITS UNSIGNED TWIN (same job only):
     · a portal signature → the paper it was asked on (signedFromRef on the copy, else the request's docRef) — the names may differ;
     · else the same NORMALIZED NAME: the leading number ("05_"), GrayCo, signed / executed / countersigned / unsigned, "(1)", v2 / rev B /
       final / copy / draft, dates and the extension come off, underscores → spaces, any case — every other word stays, so a site / center
       qualifier keeps two papers apart ("… Des Arc" ≠ "… Brinkley", "Contract Phillips" ≠ "Contract Clarendon");
     · only an UNSIGNED paper posted no later than the signed copy (a newer unsigned version is a new paper to sign — it stays);
     · never a signed paper, an invoice PDF, a schedule paper, a photo, one a person restored.
   AN ESTIMATE'S OWN PDFs (patch ESTSIGNED, owner 12/22: "when customer signs in portal or we put document in that was signed then it should
     replace"): every unsigned PDF of that estimate (v1, v2, the saved one) is replaced by its signed copy — found by the signing request's
     estimate, the estimate id on the signed copy, or the name; the signed copy carries signedEstId.
   ONE twin → replaced. TWO OR MORE different files → ask "Which unsigned copy does this replace?" (a pick, or None) — never a guess;
   the same stored file twice counts as one. No twin → nothing changes.
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCSignedRep = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmt(v){ var d = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''; return MON[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4); }
function pidOf(d){ return s(d && (d.pid || d.projectId)); }
function base(n){ return s(n).split(/[\\/]/).pop(); }

/* ── the normalized name ── */
var NOISE = { grayco: 1, signed: 1, executed: 1, countersigned: 1, unsigned: 1, unexecuted: 1, fully: 1, copy: 1, final: 1, draft: 1, revised: 1, updated: 1, scan: 1, scanned: 1, pdf: 1, version: 1, ver: 1, rev: 1, revision: 1 };
function norm(name){
  var t = low(base(name)).replace(/\.[a-z0-9]{2,5}$/i, '');
  t = t.replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\b\d{4}[-_.]\d{1,2}[-_.]\d{1,2}\b/g, ' ').replace(/\b\d{1,2}[-_.\/]\d{1,2}[-_.\/]\d{2,4}\b/g, ' ').replace(/\b20\d{2}(?:0[1-9]|1[0-2])(?:[0-2]\d|3[01])\b/g, ' ')
    .replace(/[_\-–—.,;:()\[\]{}'"!?#&+]+/g, ' ')
    .replace(/\bgray\s+co\b/g, 'grayco').replace(/\bcounter\s+signed\b/g, 'countersigned').replace(/\bun\s+signed\b/g, 'unsigned')
    .replace(/\bv\s*\d+\b|\bver(?:sion)?\s*\d+\b|\brev(?:ision)?\s+[a-z0-9]\b|\brev\d+\b/g, ' ');
  var tk = t.split(/\s+/).filter(Boolean);
  while (tk.length > 1 && /^\d{1,3}$/.test(tk[0])) tk.shift();   /* "05_", "12 " */
  return tk.filter(function(x){ return !NOISE[x]; }).join(' ');
}
/* ── patch DOCTRUTH: the exact name. Dates, weeks, numbers and revisions stay (another week is another paper); only the words that say "signed" / "unsigned",
   "by <who signed>", GrayCo, "(1)", copy / scan / draft / final and the extension come off ── */
var SINCE = '2026-12-29T11:00:00', LOOSE = { grayco: 1, signed: 1, executed: 1, countersigned: 1, unsigned: 1, unexecuted: 1, fully: 1, copy: 1, final: 1, draft: 1, scan: 1, scanned: 1, pdf: 1, docx: 1 };
var PERIOD = /\b(?:we|week|weekly|payroll|wh ?347|pay ?app\w*|application|invoice|inv|lien|waiver|period|no work|daily|report|time ?sheets?|statement|receipt)\b/;
function p2(v){ v = String(+v); return v.length < 2 ? '0' + v : v; }
function ident(name){
  var ds = [], t = low(base(name)).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\(\s*\d+\s*\)/g, ' ').replace(/_/g, ' ');
  var day = function(y, m, d){ if (+y < 100) y = 2000 + +y; var k = 'd' + y + p2(m) + p2(d); ds.push(k); return ' ' + k + ' '; };
  t = t.replace(/\b(20\d{2})[-. \/](\d{1,2})[-. \/](\d{1,2})\b/g, function(a, y, m, d){ return day(y, m, d); }).replace(/\b(\d{1,2})[-. \/](\d{1,2})[-. \/](20\d{2}|\d{2})\b/g, function(a, m, d, y){ return +m > 12 || +d > 31 ? a : day(y, m, d); })
    .replace(/\b(20\d{2})(0[1-9]|1[0-2])([0-2]\d|3[01])\b/g, function(a, y, m, d){ return day(y, m, d); })
    .replace(/[\-–—.,;:()\[\]{}'"!?#&+]+/g, ' ').replace(/\bgray\s+co\b/g, 'grayco').replace(/\bcounter\s+signed\b/g, 'countersigned').replace(/\b(un|not)\s+signed\b/g, 'unsigned').replace(/\b(signed|executed)\s+by\b.*$/, '$1');
  var k = t.split(/\s+/).filter(function(x){ return x && !LOOSE[x]; }).map(function(x){ return /^\d+$/.test(x) ? String(+x) : x; }).join(' ');
  return { key: k, dates: ds.slice().sort().join(), period: PERIOD.test(k) };
}
/* two names that cannot be one paper: a paper of a week / a period / a number with another date */
function clash(a, b){ var x = ident(a), y = ident(b); return (x.period || y.period) && x.dates !== y.dates; }
function kindOf(d){ var k = low(d.docKind || (d.docRead && d.docRead.kind)); return /^(contract|proposal|estimate|purchase_order)$/.test(k) ? 'base' : /^(other|unsorted|no-file|scope|)$/.test(k) ? '' : k; }
function subOf(d){ return s(d.subId || d.subOnly); }
function twin(sg, d){ var a = ident(sg.name || sg.title), b = ident(d.name || d.title), k = kindOf(sg), q = kindOf(d); return !!a.key && a.key === b.key && !(k && q && k !== q) && !(subOf(sg) && subOf(d) && subOf(sg) !== subOf(d)); }
/* signed by one side only: the copy that is out for the other signature stays */
function oneSide(d){ return !!d && !isPortalSig(d) && (d.signedOneSide === true || /\b(?:signed|executed)\s+by\s+(?:gray\s?co|us)\b|\b(?:partly|partially|half|one side)\s+signed\b/i.test(base(d.name || d.title).replace(/_+/g, ' '))) && d.customerSigned !== true && d.signedCopy !== true; }
function payApp(d){ return low(d.docKind) === 'pay_app' || /\bpay\s*app|application\s+(?:and certificate\s+)?for\s+payment/i.test(s(d.name).replace(/_+/g, ' ')); }
function isFresh(sg, o){ return (o && o.all === true) || s(sg.uploadedAt || sg.savedAt) >= s((o && o.since) || SINCE); }
var NOT_SIGNED = /\b(?:un-?\s*signed|unexecuted|to\s+be\s+signed|to\s+sign|for\s+signatures?|not\s+signed|needs?\s+(?:a\s+)?signatures?|signature\s+required|sign\s+here)\b/i;
function looksSigned(name){ var n = base(name).replace(/[_]+/g, ' '); return /\b(?:signed|executed|counter\s*-?\s*signed|countersigned)\b/i.test(n) && !NOT_SIGNED.test(n); }
function isPortalSig(d){ return /^portal-signature/.test(s(d && d.source)); }
function isSigned(d){
  d = d || {};
  if (d.signedCopy === true) return true;
  if (d.signedCopy === false) return false;                     /* the ✍ box unticked: a person said it is not the signed copy */
  if (isPortalSig(d)) return true;
  if (s(d.signedAt) || s(d.customerSignedAt) || s(d.countersignedAt) || s(d.gcSignedAt) || s(d.executedAt) || s(d.subSignedAt)) return true;
  if (d.customerSigned === true || d.signed === true || d.executed === true || s(d.bsSigned) === 'signed') return true;
  return looksSigned(d.name || d.title);
}
function isPhoto(d){ return /^image\//.test(s(d.type)) || /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i.test(s(d.name)); }
function gone(d){ return !d || d.deleted === true || d.docArchived === true || d.archived === true; }
/* never touched: an estimate's own PDF, an invoice PDF, a schedule paper, a photo */
function exempt(d){ return gone(d) || !!s(d.estimateId) || d.sentPdf === true || (!!s(d.invId) && !payApp(d)) || !!s(d.schedDoc) || isPhoto(d); }
/* an estimate's own PDF: never the signed copy by its name alone, but its signed copy replaces it (patch ESTSIGNED) */
function estPdf(d){ return !gone(d) && (!!s(d.estimateId) || d.sentPdf === true) && !s(d.invId) && !s(d.schedDoc) && !isPhoto(d); }
function estSigned(d){ return estPdf(d) && d.signedCopy !== false && (d.signedCopy === true || isPortalSig(d) || !!s(d.signedAt) || d.signed === true || d.customerSigned === true || s(d.source) === 'estin-signed'); }
function skip(sg){ return exempt(sg) ? !estSigned(sg) : !isSigned(sg); }   /* not a signed copy this rule works with */
/* the estimate a signed copy belongs to: on the copy, else the estimate its signing request was made for */
function estOf(sg, reqs, list, fr){
  if (s(sg.signedEstId || sg.estimateId)) return s(sg.signedEstId || sg.estimateId);
  var q = s(sg.signRequestId) ? arr(reqs).filter(function(x){ return s(x.id) === s(sg.signRequestId); })[0] : null;
  if (q && low(q.kind) === 'estimate' && s(q.refId)) return s(q.refId);
  var d = fr ? list.filter(function(x){ return s(x.ref) === fr && s(x.estimateId) && pidOf(x) === pidOf(sg); })[0] : null;
  return d ? s(d.estimateId) : '';
}
function postedAt(d){ var t = s(d && (d.uploadedAt || d.portalLiveAt || d.savedAt || d.createdAt || d.uploaded || d.date)); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t : ''; }
function fileKey(d){ return s(d.hash) || s(d.ref); }

/* the paper a portal signature was asked on: signedFromRef on the copy, else the request's docRef */
function fromRef(sg, reqs){
  if (s(sg.signedFromRef)) return s(sg.signedFromRef);
  if (!s(sg.signRequestId)) return '';
  var q = arr(reqs).filter(function(x){ return s(x.id) === s(sg.signRequestId); })[0];
  return q ? s(q.docRef) : '';
}
function twinOk(d, sg){ return d.id !== sg.id && pidOf(d) === pidOf(sg) && (estPdf(d) ? !estSigned(d) : !exempt(d) && (!isSigned(d) || (oneSide(d) && !oneSide(sg)))) && d.signedTwinKeep !== true; }
function candidates(list, sg, opts){
  opts = opts || {}; list = arr(list);
  var fr = fromRef(sg, opts.reqs), eid = estOf(sg, opts.reqs, list, fr);
  var ofEst = function(id){ return { linked: true, estId: id, list: list.filter(function(d){ return (s(d.estimateId) === id || (fr && s(d.ref) === fr)) && twinOk(d, sg); }) }; };
  if (eid) return ofEst(eid);
  if (fr) {   /* a portal signature: the very paper it was asked on */
    return { linked: true, list: list.filter(function(d){ return s(d.ref) === fr && d.id !== sg.id && pidOf(d) === pidOf(sg) && !gone(d); }).filter(function(d){ return twinOk(d, sg); }) };
  }
  var k = norm(sg.name || sg.title); if (!k) return { linked: false, list: [] };
  var at = postedAt(sg), noSent = function(x){ return (' ' + x + ' ').replace(/ sent /g, ' ').trim(); };   /* "Estimate — X — sent <day>" */
  var L = list.filter(function(d){
    if (!twinOk(d, sg) || (estPdf(d) ? noSent(norm(d.name || d.title)) !== noSent(k) : norm(d.name || d.title) !== k && !(isFresh(sg, opts) && twin(sg, d)))) return false;
    if (subOf(d) && subOf(sg) && subOf(d) !== subOf(sg)) return false;   /* patch DOCTRUTH: another sub's paper */
    if (fileKey(d) && fileKey(d) === fileKey(sg) && !isPortalSig(sg)) return false;   /* the same stored file: not a twin */
    if (!estPdf(d) && clash(sg.name || sg.title, d.name || d.title)) return false;       /* patch DOCTRUTH: another week / date */
    var pa = postedAt(d); return !at || !pa || pa <= at || (isFresh(sg, opts) && twin(sg, d) && (sameLoad(sg, d) || !!ident(d.name).dates));   /* a NEWER unsigned version stays (not one of the same ZIP, or of the same week) */
  });
  var one = L.length && estPdf(L[0]) ? s(L[0].estimateId) : '';
  if (one && L.every(function(d){ return s(d.estimateId) === one; })) return ofEst(one);   /* the versions of ONE estimate */
  return { linked: false, list: L };
}
function sameLoad(a, b){ return (!!s(a.zipBatch) && s(a.zipBatch) === s(b.zipBatch)) || Math.abs((Date.parse(postedAt(a)) || 0) - (Date.parse(postedAt(b)) || 0)) < 6e5; }
/* → { action: 'replace' | 'ask' | 'none', targets: [docs], choices: [docs], linked } */
function plan(list, sg, opts){
  var none = { action: 'none', targets: [], choices: [], linked: false };
  if (!sg || skip(sg) || pickOf(sg) === 'none') return none;
  list = arr(list);
  if (pickOf(sg)) {
    var pk = list.filter(function(d){ return s(d.id) === pickOf(sg); })[0];
    return pk && twinOk(pk, sg) ? { action: 'replace', targets: [pk], choices: [], linked: false } : none;
  }
  if (oneSide(sg)) return none;
  var c = candidates(list, sg, opts), fr = isFresh(sg, opts);
  if (!c.list.length || (!fr && payApp(sg) && s(sg.invId))) return none;
  if (!c.linked && fr) {   /* patch DOCTRUTH: every copy with exactly this name; not certain = both stay */
    var ex = c.list.filter(function(d){ return twin(sg, d); });
    if (ex.length) return { action: 'replace', targets: ex, choices: [], linked: false, exact: true };
    if (kindOf(sg) && c.list.some(function(d){ return kindOf(d) && kindOf(d) !== kindOf(sg); })) return none;
    if (c.list.length > 1 && s(sg.source) === 'zip-import') return none;
  }
  if (c.linked || c.list.length === 1) return { action: 'replace', targets: c.list, choices: [], linked: c.linked };
  var keys = {}; c.list.forEach(function(d){ keys[fileKey(d) || ('#' + d.id)] = 1; });
  if (Object.keys(keys).length === 1) return { action: 'replace', targets: c.list, choices: [], linked: false };   /* the same file twice */
  return { action: 'ask', targets: [], choices: c.list, linked: false };
}

/* ── the records ── */
var SHARE = ['portalShare', 'portalLive', 'shareSubs'];
/* a key is never deleted (a merge with an older copy would bring it back): an explicit blank instead */
var BLANK = { portalShare: false, portalLive: false, shareSubs: false, subOnly: '', portalLiveAt: '', portalLiveBy: '' };
function replace(list, sgId, ids, o){
  o = o || {}; var at = s(o.at), by = s(o.by), want = {}; (ids || []).forEach(function(id){ want[s(id)] = 1; });
  list = arr(list).slice();
  var sg = list.filter(function(d){ return s(d.id) === s(sgId); })[0]; if (!sg) return { list: list, changed: {}, targets: [] };
  var changed = {}, targets = [], inherit = Object.assign({}, sg.signedRepInherit || {}), sgN = Object.assign({}, sg);
  list = list.map(function(d){
    if (!want[s(d.id)] || d.docArchived === true || d.deleted === true) return d;
    var n = Object.assign({}, d, { docArchived: true, archivedAt: at, archivedBy: by, archivedWhy: 'replaced by signed copy', supersededBy: s(sg.id), supersededByName: s(sg.name),
      signedReplacedBy: s(sg.id), signedReplacedAt: at, updatedAt: at || d.updatedAt });
    n.signedTwinKeep = false;
    SHARE.forEach(function(k){ if (d[k] === true && sgN[k] !== true) { inherit[k] = sgN[k] === undefined ? null : sgN[k]; sgN[k] = true; } });   /* the signed copy takes over the sharing */
    if (s(d.subOnly) && !s(sgN.subOnly) && d.shareSubs === true) { inherit.subOnly = sgN.subOnly === undefined ? null : sgN.subOnly; sgN.subOnly = s(d.subOnly); }
    changed[n.id] = 1; targets.push(n); return n;
  });
  if (!targets.length) return { list: list, changed: {}, targets: [] };
  sgN.signedRepAt = at; sgN.signedRepBy = by; sgN.signedRepTargets = (Array.isArray(sg.signedRepTargets) ? sg.signedRepTargets : []).concat(targets.map(function(t){ return t.id; })).filter(function(x, i, a){ return a.indexOf(x) === i; });
  var oe = s(targets[0].estimateId); if (oe && !s(sgN.signedEstId) && targets.every(function(t){ return !s(t.estimateId) || s(t.estimateId) === oe; })) sgN.signedEstId = oe;   /* patch ESTSIGNED */
  if (Object.keys(inherit).length) sgN.signedRepInherit = inherit;
  if (sgN.portalShare === true && sg.portalShare !== true) { if (!s(sgN.portalLiveAt)) { inherit.portalLiveAt = null; sgN.portalLiveAt = at; } if (!s(sgN.portalLiveBy)) { inherit.portalLiveBy = null; sgN.portalLiveBy = by; } if (Object.keys(inherit).length) sgN.signedRepInherit = inherit; }
  sgN.updatedAt = at || sg.updatedAt;
  list = list.map(function(d){ return d === sg ? sgN : d; }); changed[sgN.id] = 1;
  return { list: list, changed: changed, targets: targets, signed: sgN };
}
/* the signed copy gives back the sharing it took over, once none of its replaced papers is archived any more */
function giveBack(list, sgId, at, changed){
  return list.map(function(d){
    if (s(d.id) !== s(sgId) || !d.signedRepInherit) return d;
    var still = list.some(function(x){ return x.docArchived === true && s(x.signedReplacedBy) === s(sgId); }); if (still) return d;
    var n = Object.assign({}, d); Object.keys(d.signedRepInherit).forEach(function(k){ var v = d.signedRepInherit[k]; n[k] = v === null ? BLANK[k] : v; });
    n.signedRepInherit = null; n.updatedAt = at || d.updatedAt; changed[n.id] = 1; return n;
  });
}
/* ↩ Restore: a current paper again, for good (the sweep never archives it again) */
function restore(list, id, o){
  o = o || {}; var at = s(o.at), changed = {}, sgId = '';
  list = arr(list).map(function(d){
    if (s(d.id) !== s(id) || d.docArchived !== true) return d;
    sgId = s(d.signedReplacedBy); changed[d.id] = 1;
    return Object.assign({}, d, { docArchived: false, restoredAt: at, restoredBy: s(o.by), signedTwinKeep: o.keep !== false, updatedAt: at || d.updatedAt });
  });
  if (sgId) list = giveBack(list, sgId, at, changed);
  return { list: list, changed: changed };
}
/* the ✍ box unticked afterwards: not the signed copy — what it replaced is back (and may be replaced again if it is ticked again) */
function unmark(list, sgId, o){
  o = o || {}; var at = s(o.at), changed = {};
  list = arr(list);
  var back = list.filter(function(d){ return d.docArchived === true && s(d.signedReplacedBy) === s(sgId); });
  back.forEach(function(d){ var r = restore(list, d.id, { at: at, by: o.by, keep: false }); list = r.list; Object.assign(changed, r.changed); });
  list = list.map(function(d){
    if (s(d.id) !== s(sgId)) return d;
    var n = Object.assign({}, d, { signedCopy: false, signedCopyAt: at, signedCopyBy: s(o.by), updatedAt: at || d.updatedAt });
    n.signedRepAt = ''; n.signedRepPick = ''; if (n.signedEstId) n.signedEstId = ''; changed[n.id] = 1; return n;
  });
  return { list: list, changed: changed };
}
/* the ✍ box ticked: the signed copy (then the sweep / plan replaces its twin) */
function mark(list, sgId, o){
  o = o || {}; var at = s(o.at), changed = {};
  list = arr(list).map(function(d){ if (s(d.id) !== s(sgId) || d.signedCopy === true) return d; changed[d.id] = 1; var n = Object.assign({}, d, { signedCopy: true, signedCopyAt: at, signedCopyBy: s(o.by), updatedAt: at || d.updatedAt, signedRepAt: '', signedRepPick: '' }); return n; });
  return { list: list, changed: changed };
}
/* a person's answer to "Which unsigned copy does this replace?" (an id, or 'none') */
function pick(list, sgId, choice, o){
  o = o || {}; var at = s(o.at), changed = {};
  list = arr(list).map(function(d){ if (s(d.id) !== s(sgId)) return d; changed[d.id] = 1; return Object.assign({}, d, { signedRepPick: s(choice) || 'none', signedRepPickBy: s(o.by), signedRepPickAt: at, signedRepAt: s(choice) === 'none' || !s(choice) ? at : d.signedRepAt, updatedAt: at || d.updatedAt }); });
  if (s(choice) && s(choice) !== 'none') {
    var sg = list.filter(function(d){ return s(d.id) === s(sgId); })[0], p = plan(list, sg, o);
    if (p.action === 'replace') { var r = replace(list, sgId, p.targets.map(function(t){ return t.id; }), o); list = r.list; Object.assign(changed, r.changed); }
  }
  return { list: list, changed: changed };
}
/* every signed copy not handled yet (opts: { reqs, at, by, pid }) → { list, changed, replaced: [{ signed, targets }], ask: [{ signed, choices }] } */
function sweep(list, opts){
  opts = opts || {}; list = arr(list);
  var byPid = {}; list.forEach(function(d){ var p = pidOf(d); if (p) (byPid[p] = byPid[p] || []).push(d); });
  var changed = {}, replaced = [], ask = [], wait = [];
  Object.keys(byPid).forEach(function(pid){
    if (opts.pid && s(opts.pid) !== pid) return;
    byPid[pid].forEach(function(sg0){
      var sg = list.filter(function(d){ return d.id === sg0.id; })[0] || sg0;
      if (skip(sg) || (done(sg) && !isFresh(sg, opts))) return;
      if (opts.only && !opts.only(sg)) return;
      var p = plan(list, sg, opts); if (done(sg) && !p.exact) return;
      if (p.action === 'replace' && opts.opens && !opts.opens(sg)) { wait.push(sg); return; }   /* patch DOCTRUTH: the signed file must open first */
      if (p.action === 'replace') { var r = replace(list, sg.id, p.targets.map(function(t){ return t.id; }), opts); list = r.list; Object.assign(changed, r.changed); if (r.targets.length) replaced.push({ signed: r.signed, targets: r.targets, linked: p.linked }); }
      else if (p.action === 'ask') ask.push({ signed: sg, choices: p.choices });
    });
  });
  return { list: list, changed: changed, replaced: replaced, ask: ask, wait: wait };
}
/* handled: replaced / answered after the ✍ box was last ticked (a re-tick makes it new again — never a key that must be deleted) */
function done(sg){ var r = s(sg.signedRepAt); return !!r && !(s(sg.signedCopyAt) > r); }
function pickOf(sg){ var p = s(sg.signedRepPick); return p && !(s(sg.signedCopyAt) > s(sg.signedRepPickAt)) ? p : ''; }
function line(d){ return d && d.docArchived === true && s(d.signedReplacedBy) ? 'Replaced by signed copy' + (fmt(d.signedReplacedAt || d.archivedAt) ? ' on ' + fmt(d.signedReplacedAt || d.archivedAt) : '') : ''; }

return { V: 2, SINCE: SINCE, ident: ident, oneSide: oneSide, norm: norm, looksSigned: looksSigned, isSigned: isSigned, exempt: exempt, estSigned: estSigned, estOf: estOf, candidates: candidates, plan: plan, replace: replace, restore: restore,
  unmark: unmark, mark: mark, pick: pick, sweep: sweep, line: line, done: done, fmt: fmt, fromRef: fromRef, postedAt: postedAt };
});
