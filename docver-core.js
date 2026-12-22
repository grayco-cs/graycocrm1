/* docver-core.js — patch PORTALDOCS (owner 12/2): "when i post new documents into jobs the portals update with new ones correct, if the
   documents are already signed then leave them in portal and this will be a new one, if they arent signed then replace them with the
   new ones".

   ONE file for the CRM page (index.html loads /docver-core.js → window.GCDocVer) and the servers (netlify/functions/portal.js,
   portal-sign.js, portal-access.js, subportal.js, _lib/lien.js require it). Pure: no network, no storage, no clock except what is passed.

   THE MATCHING KEY (slot) — never a loose name:
     same job (the caller passes one job's list) + same audience (the caller passes one portal's list: what that portal would show)
     + the same document KIND + its QUALIFIER:
       · an explicit slot a person / the CRM set on the record (rec.docSlot; '' = "keep separate", never matched);
       · structured fields: a sub agreement → its sub (subId, else the sub's name) + trade; a change order id / number;
       · else the title, only when it STARTS with the kind word, with the qualifier the kind needs:
           Change order #N, Work order #N, Addendum #N, Lien waiver #N (the number is required — no number, no match);
           Contract / Proposal / Estimate / Plans: the rest of the title must be the same once version noise
           (v2, rev B, revised, updated, final, draft, copy, signed, dates, "(1)") is taken out —
           "Contract.pdf" ↔ "Contract (revised).pdf" match; "Contract — Roof" ↔ "Contract — Gutters" do not.
     Never: a signed copy the portal made (source 'portal-signature'), an estimate's own PDF (ESTPDF keeps its versions), an invoice.

   THE RULE (resolve): in each slot, oldest first, when a newer one is posted (on/after RULE_SINCE — older pairs stay as they were):
     · the earlier one is SIGNED or partly signed (customer, sub or GrayCo countersign) → it stays ("kept", "Signed <date>") and the
       newer one is added beside it ("— v2 (new)");
     · the earlier one is NOT signed → it is "replaced": archived (never deleted), off the portal, "Replaced by v2 on <date>";
       a signature request on it can no longer be signed and points to the newest version;
     · rec.replacedBy (set by a person / the CRM) always means replaced.
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCDocVer = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
var RULE_SINCE = '2026-12-02';
/* patch DOCSUPER (12/11): a record with docArchived (an older version archived on import, docsuper-core.js) is "replaced" here — hidden on
   every portal — unless it is signed (a paper the customer signed always stays on their portal). */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function day(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmt(v){ var d = day(v); if (!d) return ''; return MON[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4); }

/* ── when a paper was posted to the portal ── */
function postedAt(r){
  r = r || {};
  var t = s(r.portalLiveAt || r.postedAt || r.uploadedAt || r.createdAt || r.savedAt || r.at || r.uploaded || r.date);
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t : '';
}

/* ── the kind + qualifier ── */
var KIND_LABEL = { contract: 'Contract', proposal: 'Proposal', co: 'Change order', wo: 'Work order', add: 'Addendum', lien: 'Lien waiver', subagr: 'Sub agreement', plans: 'Plans' };
var NOISE = /\b(v(?:er(?:sion)?)?\s*\d+|rev(?:ision)?\s*[a-z0-9]{0,3}|revised|updated|update|new|latest|final|draft|copy|signed|executed|unsigned|fully|counter\s*signed|countersigned|for\s+signature|to\s+sign|the|grayco|\d{1,4}[\/.]\d{1,2}[\/.]\d{1,4}|\d{4}-\d{2}-\d{2}|\d{8})\b/g;
function words(t){
  return low(t).replace(/\.(pdf|docx?|jpe?g|png|heic|webp|xlsx?)$/i, '').replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, ' ').replace(/[_\-–—.,:;()\[\]{}'"!?]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function rest(t){ return words(t).replace(NOISE, ' ').replace(/\s+/g, ' ').trim(); }
var NUM = '\\s*(?:no\\.?|number|nbr|#)?\\s*#?\\s*(\\d{1,4})\\b';
var NAMED = [
  { k: 'co', re: new RegExp('^change\\s*orders?' + NUM) },
  { k: 'co', re: new RegExp('^c\\s*o' + '\\s*#\\s*(\\d{1,4})\\b') },
  { k: 'wo', re: new RegExp('^work\\s*orders?' + NUM) },
  { k: 'add', re: new RegExp('^addend(?:um|a)' + NUM) },
  { k: 'lien', re: new RegExp('^(?:(?:conditional|unconditional|partial|final)\\s+)?lien\\s*waivers?' + NUM) }
];
function slotOf(rec){
  var r = rec || {};
  if (r.deleted === true) return null;
  if (r.docSlot === '' || r.docSlot === false || r.docSlotOff === true) return null;   /* "keep separate" */
  if (s(r.source) === 'portal-signature' || s(r.signRequestId)) return null;          /* the signed copy the portal made */
  if (s(r.estimateId) || r.sentPdf === true) return null;                             /* ESTPDF keeps an estimate's own versions */
  if (typeof r.docSlot === 'string' && s(r.docSlot)) { var ex = low(r.docSlot).replace(/\s+/g, ' ').slice(0, 120); return { key: 'x:' + ex, kind: ex.split(':')[0], label: KIND_LABEL[ex.split(':')[0]] || s(r.docSlotLabel) || 'Document' }; }
  var ty = low(r.type || r.kind || r.docType);
  if (ty === 'sub_agreement' || ty === 'subagreement') {
    var who = s(r.subId) || low(r.sub || r.subName || r.company).replace(/\s+/g, ' ');
    if (!who) return null;
    return { key: 'subagr:' + who + (s(r.trade) ? ':' + low(r.trade) : ''), kind: 'subagr', label: 'Sub agreement' };
  }
  if (s(r.coId || r.changeOrderId)) return { key: 'co:id:' + s(r.coId || r.changeOrderId), kind: 'co', label: 'Change order' };
  if (s(r.coNum) && /^\d{1,4}$/.test(s(r.coNum))) return { key: 'co:' + (+s(r.coNum)), kind: 'co', label: 'Change order #' + (+s(r.coNum)) };
  var name = s(r.name || r.title || r.docName);
  if (!name) return null;
  if (/\binvoice\b|\breceipt\b|\bstatement\b/i.test(name)) return null;
  var w = words(name).replace(/^(signed|executed|unsigned|revised|updated|new|final|draft)\s+/, '');
  for (var i = 0; i < NAMED.length; i++) { var m = NAMED[i].re.exec(w); if (m) return { key: NAMED[i].k + ':' + (+m[1]), kind: NAMED[i].k, label: KIND_LABEL[NAMED[i].k] + ' #' + (+m[1]) }; }
  var mk = /^(contract|proposal|estimate)\b(.*)$/.exec(w);
  if (mk && !/^sub/.test(w)) { var kk = mk[1] === 'contract' ? 'contract' : 'proposal'; return { key: kk + ':' + rest(mk[2]), kind: kk, label: KIND_LABEL[kk] }; }
  if (/\b(plans?|drawings?|blue\s*prints?|plan\s*set)\b/.test(w) && !/\b(maintenance|care|payment|pay|warranty)\b/.test(w)) { var q = rest(w); if (q) return { key: 'plans:' + q, kind: 'plans', label: 'Plans' }; }
  return null;
}

/* ── signed? (any party: customer, sub, GrayCo countersign; partly signed counts as signed) ── */
var SIGNED_ST = /^(signed|executed|fully[\s_-]*signed|counter[\s_-]*signed|partially[\s_-]*signed|partly[\s_-]*signed|customer[\s_-]*signed|sub[\s_-]*signed|accepted|uploaded)$/;
function atOf(v){ if (!v) return ''; if (v === true) return 'yes'; if (typeof v === 'object') return s(v.at || v.signedAt || v.date) || 'yes'; return s(v); }
function signOf(rec, reqs){
  var r = rec || {}, parties = {};
  function mark(who, v){ var a = atOf(v); if (a && !parties[who]) parties[who] = a; }
  mark('any', r.signedAt); mark('any', r.signed); mark('any', r.executedAt);
  mark('customer', r.customerSignedAt); mark('customer', r.custSignedAt); mark('customer', r.clientSignedAt); mark('customer', r.customerSigned);
  mark('sub', r.subSignedAt); mark('sub', r.subSigned);
  mark('gc', r.gcSignedAt); mark('gc', r.countersignedAt); mark('gc', r.counterSignedAt); mark('gc', r.graycoSignedAt); mark('gc', r.gcSigned);
  var es = r.esign && typeof r.esign === 'object' ? r.esign : null;
  if (es) Object.keys(es).forEach(function(k){ mark(/gc|grayco|counter/i.test(k) ? 'gc' : /sub/i.test(k) ? 'sub' : 'customer', es[k] && (es[k].signedAt || es[k].at || (es[k] === true ? true : ''))); });
  if (SIGNED_ST.test(low(r.status))) mark('any', r.statusAt || r.updatedAt || true);
  var nm = low(r.name || r.title);
  if (/\b(signed|executed)\b/.test(nm) && !/\b(un-?\s*signed|to\s+sign|for\s+signature|not\s+signed|needs?\s+signature)\b/.test(nm)) mark('any', r.uploadedAt || r.savedAt || true);
  arr(reqs).forEach(function(q){
    if (q.status !== 'signed') return;
    if ((s(q.refId) && s(q.refId) === s(r.id)) || (s(r.ref) && s(q.docRef) === s(r.ref)) || (s(q.docId) && s(q.docId) === s(r.id))) mark('customer', (q.signed && q.signed.at) || q.updatedAt || true);
  });
  var keys = Object.keys(parties);
  if (!keys.length) return { signed: false, partial: false, at: '' };
  var first = keys.map(function(k){ return parties[k]; }).filter(function(a){ return a !== 'yes'; }).sort()[0] || '';
  /* partly signed (one side only: the customer / sub signed and GrayCo's countersign waits, or the other way round) — still signed */
  var partial = (!!(parties.customer || parties.sub) && !parties.gc && (r.needsCountersign === true || r.countersignPending === true || /partial|partly|customer[\s_-]*signed|sub[\s_-]*signed/.test(low(r.status))))
    || (!!parties.gc && !parties.customer && !parties.sub && !parties.any);
  return { signed: true, partial: partial, at: day(first) };
}

/* ── the rule over one job's list for one portal ── */
function resolve(list, opts){
  opts = opts || {};
  var since = s(opts.since) || RULE_SINCE, reqs = opts.reqs || [], slotFn = opts.slotOf || slotOf, signFn = opts.signOf || signOf;
  var groups = {}, byId = {};
  /* patch SIGNEDREP (12/16): "when I get signatures on documents in portal they always supersede non signed documents" — the paper a
     portal signature was asked on (signedFromRef on the signed copy, else the request's docRef) is replaced by that signed copy at once,
     on every portal, unless a person restored it (signedTwinKeep) or it is signed itself. patch ESTSIGNED (12/22): an estimate's own
     PDFs too — every unsigned one of the estimate the customer signed */
  var sigFrom = {}, sigEst = {};
  arr(list).forEach(function(r){
    if (r.deleted === true || !/^portal-signature/.test(s(r.source))) return;
    var fr = s(r.signedFromRef), q = s(r.signRequestId) ? arr(reqs).filter(function(x){ return s(x.id) === s(r.signRequestId); })[0] : null;
    if (!fr && q) fr = s(q.docRef);
    var se = s(r.signedEstId) || (q && low(q.kind) === 'estimate' ? s(q.refId) : ''); if (se && !sigEst[se]) sigEst[se] = r;
    if (fr && !sigFrom[fr]) sigFrom[fr] = r;
  });
  arr(list).forEach(function(r, i){
    if (r.deleted === true) return;
    var sgc = (s(r.ref) && sigFrom[s(r.ref)]) || (s(r.estimateId) && sigEst[s(r.estimateId)]);
    if (sgc && sgc !== r && r.signedTwinKeep !== true && !/^portal-signature/.test(s(r.source)) && !signFn(r, []).signed) {
      byId[s(r.id)] = { id: s(r.id), key: '', kind: '', label: 'Document', version: 1, total: 1, state: 'replaced', archived: r.docArchived === true, signedTwin: true, signed: { signed: false, partial: false, at: '' }, postedAt: postedAt(r), rec: r,
        replacedBy: s(sgc.id), replacedAt: day(sgc.signedAt || sgc.uploadedAt), replacedByVersion: 0, isNew: false, prevId: '', versioned: true };
      return;
    }
    /* patch SIGNEDREP: a paper replaced by its signed twin (signedReplacedBy) is off every portal even when a signing request names it */
    if (r.docArchived === true && (s(r.signedReplacedBy) || !signFn(r, reqs).signed)) {   /* patch DOCSUPER: an archived older version (🗄 Superseded) — off every portal, outside every chain; a signed paper never */
      byId[s(r.id)] = { id: s(r.id), key: '', kind: '', label: 'Document', version: 1, total: 1, state: 'replaced', archived: true, signed: { signed: false, partial: false, at: '' }, postedAt: postedAt(r), rec: r,
        replacedBy: s(r.supersededBy), replacedAt: day(r.archivedAt), replacedByVersion: 0, isNew: false, prevId: '', versioned: true };
      return;
    }
    var sl = slotFn(r); if (!sl) return;
    (groups[sl.key] = groups[sl.key] || []).push({ r: r, sl: sl, i: i, at: postedAt(r) });
  });
  Object.keys(groups).forEach(function(k){
    var g = groups[k].sort(function(a, b){ return a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i; });
    var infos = g.map(function(x, n){
      var sg = signFn(x.r, reqs);
      return { id: s(x.r.id), key: k, kind: x.sl.kind, label: x.sl.label, version: n + 1, total: g.length, state: 'live', signed: sg, postedAt: x.at, rec: x.r,
        replacedBy: '', replacedAt: '', replacedByVersion: 0, isNew: false, prevId: n ? s(g[n - 1].r.id) : '' };
    });
    infos.forEach(function(inf){
      var rb = s(inf.rec.replacedBy);
      if (rb) { var to = infos.filter(function(y){ return y.id === rb; })[0]; inf.state = 'replaced'; inf.replacedBy = rb; inf.replacedAt = day(inf.rec.replacedAt) || (to ? day(to.postedAt) : ''); inf.replacedByVersion = to ? to.version : 0; }
    });
    for (var n = 0; n < infos.length - 1; n++) {
      var a = infos[n];
      if (a.state === 'replaced') continue;
      var nx = null; for (var j = n + 1; j < infos.length; j++) { if (infos[j].postedAt >= since || infos[j].rec.docVerRule === true) { nx = infos[j]; break; } }
      if (!nx) continue;                                   /* posted before the rule: both stay as before */
      if (a.signed.signed) { a.state = 'kept'; continue; }
      a.state = 'replaced'; a.replacedBy = nx.id; a.replacedAt = day(nx.postedAt); a.replacedByVersion = nx.version;
    }
    var keptBefore = false;
    infos.forEach(function(inf){ if (inf.state === 'live' && keptBefore) inf.isNew = true; if (inf.state === 'kept') keptBefore = true; });
    var anyRule = infos.some(function(inf){ return inf.state !== 'live'; });
    infos.forEach(function(inf){ inf.versioned = anyRule || infos.length > 1 && infos.some(function(y){ return y.postedAt >= since; }); byId[inf.id] = inf; });
  });
  return { byId: byId, chains: groups, of: function(id){ return byId[s(id)] || null; } };
}
/* the newest live version in a replaced paper's chain */
function newestOf(res, id){
  var inf = res.of(id); if (!inf) return null;
  var seen = {}, cur = inf;
  while (cur && cur.state === 'replaced' && cur.replacedBy && !seen[cur.id]) { seen[cur.id] = 1; cur = res.of(cur.replacedBy) || null; }
  return cur && cur.state !== 'replaced' ? cur : null;
}
function hidden(res, id){ var inf = res.of(id); return !!(inf && inf.state === 'replaced'); }

/* ── words ── */
function portalTitle(base, inf){
  base = s(base) || 'Document';
  if (!inf) return base;
  var m = /^(.*?)(\.(?:pdf|docx?|jpe?g|png|heic|webp|xlsx?))$/i.exec(base), stem = m ? m[1] : base, ext = m ? m[2] : '';
  if (inf.state === 'kept') {
    var at = inf.signed && inf.signed.at ? fmt(inf.signed.at) : '';
    if (/\b(signed|executed)\b/i.test(stem)) return at ? stem + ' — ' + at + ext : base;   /* "Signed contract" — no second "Signed" */
    return stem + ' — Signed' + (at ? ' ' + at : '') + ext;
  }
  if (inf.state === 'live' && inf.version > 1 && inf.versioned) return stem + ' — v' + inf.version + (inf.isNew ? ' (new)' : '') + ext;
  return base;
}
/* staff: the chain line on the job's documents list */
function chainLine(inf){
  if (!inf || !inf.versioned) return '';
  if (inf.signedTwin || (inf.archived && s(inf.rec.signedReplacedBy))) return '🗄 Replaced by signed copy' + (inf.replacedAt ? ' on ' + fmt(inf.replacedAt) : '') + ' · off the portal';   /* patch SIGNEDREP */
  if (inf.archived) return '🗄 ' + (s(inf.rec.supersededByName) ? 'Superseded by ' + s(inf.rec.supersededByName) : 'Archived') + (inf.replacedAt ? ' · ' + fmt(inf.replacedAt) : '') + ' · off the portal';   /* patch DOCSUPER */
  var L = inf.label + ' v' + inf.version;
  if (inf.state === 'replaced') return L + ' · Replaced by v' + (inf.replacedByVersion || '?') + (inf.replacedAt ? ' on ' + fmt(inf.replacedAt) : '') + ' · archived, not on the portal';
  if (inf.state === 'kept') return L + ' · Signed' + (inf.signed.at ? ' ' + fmt(inf.signed.at) : '') + (inf.signed.partial ? ' (partly signed)' : '') + ' · kept on the portal';
  if (inf.isNew) return L + ' (new) · added beside the signed version';
  if (inf.version > 1) return L + ' · replaced the unsigned v' + (inf.version - 1);
  return L;
}
/* staff: the small note when a paper is posted (what the rule did / will do with it) */
function postNote(res, id){
  var inf = res.of(id); if (!inf || inf.version < 2) return '';
  var prev = res.of(inf.prevId); if (!prev) return '';
  if (prev.state === 'replaced' && prev.replacedBy === inf.id) return 'Replaces the unsigned ' + prev.label + ' v' + prev.version;
  if (prev.state === 'kept') return prev.label + ' v' + prev.version + ' is signed — this is added as v' + inf.version;
  return '';
}
/* what a not-yet-resolved post would do (CRM: before it is in the list) */
function preview(list, rec, opts){
  var probe = Object.assign({}, rec, { id: s(rec.id) || '__new__', docVerRule: true });
  var res = resolve(arr(list).filter(function(x){ return s(x.id) !== probe.id; }).concat([probe]), opts);
  return { note: postNote(res, probe.id), info: res.of(probe.id) };
}

/* ── signature requests (portal-sign gc_sign_requests) ── */
function reqSlot(q){
  q = q || {};
  if (q.kind === 'estimate') return null;                          /* each estimate is its own paper (ESTPDF) */
  if (typeof q.docSlot === 'string') return q.docSlot ? { key: 'x:' + low(q.docSlot), kind: low(q.docSlot).split(':')[0], label: KIND_LABEL[low(q.docSlot).split(':')[0]] || 'Document' } : null;
  if (q.kind === 'change_order' && s(q.refId)) return { key: 'co:id:' + s(q.refId), kind: 'co', label: 'Change order' };
  var sl = slotOf({ name: s(q.title) });
  if (!sl && q.kind === 'contract') sl = { key: 'contract:' + rest(q.title).replace(/^contract\s*/, ''), kind: 'contract', label: 'Contract' };
  return sl;
}
function reqSign(q){ return q.status === 'signed' ? { signed: true, partial: false, at: day(q.signed && q.signed.at) } : { signed: false, partial: false, at: '' }; }
function reqPosted(q){ return s(q.sentAt || q.createdAt); }
/* rq: the job's visible requests; docs: the doc resolution (portal.js) — returns id → { state:'replaced', to:{ id, title } | null } */
function resolveReqs(rq, docRes, opts){
  opts = opts || {};
  var live = arr(rq).filter(function(q){ return q.status === 'pending' || q.status === 'signed'; });
  var res = resolve(live.map(function(q){ return Object.assign({}, q, { postedAt: reqPosted(q), portalLiveAt: '', uploadedAt: '' }); }), { since: opts.since, slotOf: reqSlot, signOf: reqSign });
  var out = {};
  live.forEach(function(q){
    var inf = res.of(q.id), id = s(q.id);
    if (q.status === 'pending' && inf && inf.state === 'replaced') { var nw = newestOf(res, id); out[id] = { state: 'replaced', at: inf.replacedAt, to: nw ? { id: nw.id, title: s(nw.rec.title), version: nw.version } : null }; return; }
    if (q.status === 'pending' && docRes) {   /* its paper was replaced on the portal (the CRM posted a newer one) */
      var dId = '';
      Object.keys(docRes.byId).forEach(function(k){ var d = docRes.byId[k].rec; if ((s(q.refId) && s(q.refId) === s(d.id)) || (s(q.docRef) && s(q.docRef) === s(d.ref))) dId = k; });
      if (dId && hidden(docRes, dId)) {
        var nd = newestOf(docRes, dId), dInf = docRes.of(dId), tq = null;
        if (nd) tq = live.filter(function(x){ return x.status === 'pending' && x.id !== q.id && ((s(x.refId) && s(x.refId) === s(nd.rec.id)) || (s(x.docRef) && s(x.docRef) === s(nd.rec.ref))); })[0] || null;
        out[id] = { state: 'replaced', at: dInf.replacedAt, to: tq ? { id: s(tq.id), title: s(tq.title), version: nd.version } : nd ? { id: '', doc: true, title: s(nd.rec.name || nd.rec.title), version: nd.version } : null };
        return;
      }
    }
    if (inf && (inf.state === 'kept' || inf.isNew || (inf.version > 1 && inf.versioned))) out[id] = { state: inf.state, version: inf.version, isNew: inf.isNew, signedAt: inf.signed.at };
  });
  return out;
}

/* ── lien waivers (_lib/lien.js): one waiver per payment / final per sub; a new request for the same one ── */
function lienAgain(had, now){
  if (!had) return { action: 'new' };
  if (/^(signed|uploaded)$/.test(s(had.status))) return { action: 'beside', version: (+had.version || 1) + 1 };
  return { action: 'replace', version: (+had.version || 1) + 1, at: s(now) };
}

return { RULE_SINCE: RULE_SINCE, slotOf: slotOf, signOf: signOf, resolve: resolve, newestOf: newestOf, hidden: hidden, portalTitle: portalTitle,
  chainLine: chainLine, postNote: postNote, preview: preview, reqSlot: reqSlot, resolveReqs: resolveReqs, lienAgain: lienAgain, postedAt: postedAt, fmt: fmt, _rest: rest };
});
