#!/usr/bin/env python3
"""patch PROJCLEAN (owner 12/9, two screenshots of the desktop Projects list + three follow-ups):
  1. Contract cell: "dont say what its from here" — no "📄 from <file>" line under the amount. The paper stays in the amount's
     hover title and on the job page (Contract tile). ⚙ and ↩ Undo stay.
  2. Status column: "doubling up and whats the handshake dont like it" — no grey "Estimating" pill next to a status dropdown that
     already says ESTIMATING; no 🤝 (mark Negotiating) and no ↩ (undo a job made from an estimate) on the list. Negotiating is set on
     the job page (Bid stage tile); the ↩ Undo of a job made from an estimate stays in 💎 → 🧾 Jobs made from estimates.
  3. "these are still estimates in the pipeline only make contract value once its active and a signed contract":
     window._gcCountsAsContract(p) — real work (window._gcJobCounts) AND a signed contract (signed paper / portal signature /
     estimate marked signed / a contract a person typed / one recorded before the reader; an amount that only came from an
     estimate when the job was moved to active is not signed). An admin's override wins. _gcAcctCounts / _gcAcctContract /
     _gcAcctTotal follow it, and the totals that summed `contract` directly go through _gcAcctContract. Every other job shows
     "Est. $X" (preliminary — not counted). Display and counting only: nothing stored changes.
  4. "be able to click that blue estimate on there and it link that to the estimate in the system": the blue Est. $X opens the
     job's estimate in the Estimates tab (the estimate the job links, else the latest approved / sent one of the job); no estimate
     → plain text, title "No estimate linked"; an estimate the viewer may not open (MYSCOPE, tab rights) → plain text.
  5. "and contract": the black Contract amount opens the signed contract paper in the CRM's document viewer; a typed amount with
     no paper opens the job page (title "No contract file attached").

  python3 tools/patch_PROJCLEAN.py [index.html]

Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch PROJCLEAN */'
before = src


def rep(old, new):
    """each change once: already there → left as it is; else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# ═══ 3. the rule (CONTRACTAMT's accounting gate) ═══
OLD_ACCT = (
    "W._gcAcctCounts = function(p){ if (p != null && typeof p !== 'object') p = projById(p); var o = ovr(p); if (o) return o.state === 'signed' && !(p.deleted === true || DEAD.test(stOf(p))); return isNewJob(p) ? counts(p) : true; };\n"
    "/* the contract with its signed (approved) change orders, for P&L revenue */\n"
    "W._gcAcctTotal = function(p){ if (p != null && typeof p !== 'object') p = projById(p); if (p && !ovr(p) && !isNewJob(p)) return num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); if (!W._gcAcctCounts(p)) return 0; var t = W._gcAcctContract(p); cosOf(p.id).forEach(function(c){ t += num(c.amt != null ? c.amt : c.amount); }); return r2(t); };\n"
    "W._gcAcctContract = function(p){ if (p != null && typeof p !== 'object') p = projById(p); var v = num(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); if (p && !ovr(p) && !isNewJob(p)) return v; return W._gcAcctCounts(p) ? v : 0; };   /* a past job: what it counted before */\n")
NEW_ACCT = (
    "/* patch PROJCLEAN (owner 12/9: \"these are still estimates in the pipeline only make contract value once its active and a signed\n"
    "   contract\"): a job's amount is a CONTRACT — shown black, counted in contract totals, backlog, revenue, the P&L, the scorecard —\n"
    "   only when the job is real work (window._gcJobCounts) AND it has a signed contract. The same rule on the server:\n"
    "   netlify/functions/_lib/contract-rule.js. Display and counting only — nothing stored changes. */\n"
    "function hasSigned(p){\n"
    "  if (!p) return false;\n"
    "  if (p.contractSigned && num(p.contractSigned.amount) > 0) return true;\n"
    "  if (s(p.contractSignedAt) || /^(signed|executed)$/.test(low(p.contractStatus))) return true;\n"
    "  if (p.estSigned && num(p.estSigned.amount) > 0) return true;\n"
    "  var f = p.contractFrom && typeof p.contractFrom === 'object' ? p.contractFrom : null;\n"
    "  var live = !!f && !f.cleared && !f.undoneAt && !!(s(f.file) || s(f.kind) || num(f.amount) > 0);\n"
    "  var typed = ts(p.contractTypedAt);\n"
    "  if (typed && (!live || typed >= ts(f.at))) return true;   /* a person typed the contract */\n"
    "  if (live) return low(f.kind) === 'activated' ? !!s(f.signedAt) : true;   /* moved to active with the estimate's total: not signed */\n"
    "  return curContract(p) > 0;   /* recorded before the contract reader: what a person typed */\n"
    "}\n"
    "W._gcCountsAsContract = function(p){\n"
    "  if (p != null && typeof p !== 'object') p = projById(p); if (!p) return false;\n"
    "  var o = ovr(p); if (o) return o.state === 'signed' && !(p.deleted === true || DEAD.test(stOf(p)));\n"
    "  return counts(p) && hasSigned(p);\n"
    "};\n"
    "W._gcAcctCounts = function(p){ return W._gcCountsAsContract(p); };   /* patch PROJCLEAN */\n"
    "/* the contract with its signed (approved) change orders, for P&L revenue */\n"
    "W._gcAcctTotal = function(p){ if (p != null && typeof p !== 'object') p = projById(p); if (!W._gcCountsAsContract(p)) return 0; if (!ovr(p) && !isNewJob(p)) return num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); var t = W._gcAcctContract(p); cosOf(p.id).forEach(function(c){ t += num(c.amt != null ? c.amt : c.amount); }); return r2(t); };\n"
    "W._gcAcctContract = function(p){ if (p != null && typeof p !== 'object') p = projById(p); var v = num(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); return W._gcCountsAsContract(p) ? v : 0; };   /* patch PROJCLEAN */\n")
rep(OLD_ACCT, NEW_ACCT)

# ═══ 1 + 3 + 4 + 5. the Projects list's Contract cell ═══
OLD_CELL_HEAD = (
    "  var p = projById(jt.id) || jt, o = cachedPlan(p), kids = [], grey = (u && u.tx2) || '#64748b', small = { fontSize: 9, color: grey, lineHeight: '13px' };\n"
    "  var c = num(at && at.contract);\n"
    "  if (c > 0) {\n"
    "    kids.push(e.jsx('span', { 'data-gc-ca-v': '1', children: ue(c) }));\n"
    "    if (at.cos) kids.push(e.jsx('div', { style: small, title: 'Original contract ' + ue(at.base) + ' + approved change orders ' + ue(at.cos), children: 'incl. ' + ue(at.cos) + ' in change orders' }));\n"
    "    var f = p.contractFrom || (p.contractSetFrom ? { file: 'signed in the customer portal' } : null);\n"
    "    if (f && s(f.file) && !o.typed) kids.push(e.jsx('div', { 'data-gc-ca-from': '1', style: small, title: breakdown(p), children: '📄 from ' + s(f.file) }));\n"
    "  } else if (isPipe(p)) {\n"
    "    var est = num(p.estValue) || (o.est && o.est.amount) || 0;   /* patch CAREADER: the estimate in blue — not counted in any total */\n"
    "    if (est > 0) kids.push(e.jsx('span', { 'data-gc-ca-v': '0', 'data-gc-ca-est': '1', style: { color: '#2563eb', fontWeight: 700 }, title: 'Estimate — not a contract until it is signed (or the job is moved to active); not counted in any total' + (p.estimateFrom && p.estimateFrom.file ? ' (' + p.estimateFrom.file + ')' : ''), children: 'Est. ' + ue(est) }));\n"
    "    else kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));\n"
    "    kids.push(e.jsx('div', { 'data-gc-ca-pre': '1', style: small, children: est > 0 ? 'preliminary — not counted' : 'preliminary' }));\n"
    "    if (est > 0 && isStaffMoney()) kids.push(btn(e, '✍️ Signed', 'The customer signed this estimate — make it the contract (the job turns green)', function(){ markSigned(p.id); }, { 'data-gc-ca-mark': '1' }));\n"
    "  } else if (isDead(p)) {\n"
    "    kids.push(e.jsx('span', { style: { color: grey }, children: '—' }));\n"
    "  } else {\n"
    "    kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));\n"
    "  }\n")
NEW_CELL_HEAD = (
    "  var p = projById(jt.id) || jt, o = cachedPlan(p), kids = [], grey = (u && u.tx2) || '#64748b', small = { fontSize: 9, color: grey, lineHeight: '13px' };\n"
    "  var c = W._gcCountsAsContract(p) ? num(at && at.contract) : 0;   " + MARK + "   // a contract only on real work with a signed contract\n"
    "  if (c > 0) {\n"
    "    /* patch PROJCLEAN: no \"📄 from <file>\" line (owner 12/9: \"dont say what its from here\") — the paper is in the title and on the\n"
    "       job page; the amount opens the signed paper (or the job page when it was typed and has no file) */\n"
    "    var cdoc = pcContractDoc(p);\n"
    "    kids.push(e.jsx('button', { type: 'button', 'data-gc-ca-v': '1', 'data-gc-ca-open': cdoc ? 'doc' : 'job', title: cdoc ? 'Open the signed contract — ' + breakdown(p) : 'No contract file attached', onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} pcOpenContract(p.id); }, style: PC_LINK, children: ue(c) }));\n"
    "    if (at.cos) kids.push(e.jsx('div', { style: small, title: 'Original contract ' + ue(at.base) + ' + approved change orders ' + ue(at.cos), children: 'incl. ' + ue(at.cos) + ' in change orders' }));\n"
    "  } else {\n"
    "    var est = isDead(p) && !(num(p.estValue) > 0) && !(curContract(p) > 0) ? 0 : (num(p.estValue) || (o.est && o.est.amount) || curContract(p) || 0);   /* patch CAREADER + PROJCLEAN: the estimate in blue — not counted in any total */\n"
    "    if (est > 0) {\n"
    "      var lk = pcEstLink(p), etl = 'Estimate — not a contract until the job is active with a signed contract; not counted in any total';\n"
    "      kids.push(lk.est ? e.jsx('button', { type: 'button', 'data-gc-ca-v': '0', 'data-gc-ca-est': '1', 'data-gc-ca-estlink': s(lk.est.id), title: 'Open estimate ' + s(lk.est.name || lk.est.num || lk.est.id) + ' — ' + etl, onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} pcOpenEstimate(p.id); }, style: Object.assign({}, PC_LINK, { color: '#2563eb', fontWeight: 700 }), children: 'Est. ' + ue(est) })\n"
    "        : e.jsx('span', { 'data-gc-ca-v': '0', 'data-gc-ca-est': '1', 'data-gc-ca-estlink': '', style: { color: '#2563eb', fontWeight: 700 }, title: lk.why + ' — ' + etl, children: 'Est. ' + ue(est) }));\n"
    "    } else kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));\n"
    "    if (est > 0 || isPipe(p)) kids.push(e.jsx('div', { 'data-gc-ca-pre': '1', style: small, children: est > 0 ? 'preliminary — not counted' : 'preliminary' }));\n"
    "    if (est > 0 && !isDead(p) && isStaffMoney()) kids.push(btn(e, '✍️ Signed', 'The customer signed this estimate — make it the contract (the job turns green)', function(){ markSigned(p.id); }, { 'data-gc-ca-mark': '1' }));\n"
    "  }\n")
rep(OLD_CELL_HEAD, NEW_CELL_HEAD)

# the openers (before the cell)
OLD_CELL_FN = "function cell(jt, at, e, u, ue){\n  kick();\n"
NEW_CELL_FN = (
    "/* patch PROJCLEAN: the amounts open what they came from — the signed paper in the CRM's document viewer, the estimate in the\n"
    "   Estimates tab. No pop-up of its own. */\n"
    "var PC_LINK = { background: 'none', border: 0, padding: 0, margin: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: 2 };\n"
    "function pcOpenable(d){ return !!d && (!!s(d.ref) || /^data:/i.test(s(d.data)) || /^(data:|https?:)/i.test(s(d.url))); }\n"
    "/* one index per pass (the list draws a row per job): papers and estimates by id and by job */\n"
    "function pcIdx(){\n"
    "  var m = jbm(); if (m.pcI) return m.pcI;\n"
    "  var I = { dId: {}, dPid: {}, eId: {}, ePid: {} };\n"
    "  var seenD = {};   /* every copy of the papers on this page: the CRM's list, the reader's own and the store's — a paper just filed may be in one only */\n"
    "  [arr(crm().projectDocs), arr(W._gcProjectDocs), arr(S.docs)].forEach(function(L){ L.forEach(function(d){ if (!d) return; var k = s(d.id); if (k) { if (seenD[k]) return; seenD[k] = 1; I.dId[k] = d; } var q = docPid(d); if (q) (I.dPid[q] = I.dPid[q] || []).push(d); }); });\n"
    "  estList().forEach(function(e){ if (!e || e.deleted === true) return; var k = s(e.id); if (k && !I.eId[k]) I.eId[k] = e; var seen = {}; [e.pid, e.projectId, e.jobId].forEach(function(v){ v = s(v); if (v && !seen[v]) { seen[v] = 1; (I.ePid[v] = I.ePid[v] || []).push(e); } }); });\n"
    "  m.pcI = I; return I;\n"
    "}\n"
    "function pcContractDoc(p){\n"
    "  var I = pcIdx(), pid = s(p && p.id), f = (p && p.contractFrom) || {};\n"
    "  if (s(f.docId) && !f.cleared) { var d0 = I.dId[s(f.docId)]; if (pcOpenable(d0) && d0.deleted !== true) return d0; }\n"
    "  var L = (I.dPid[pid] || []).filter(function(d){ return pcOpenable(d) && docKind(d) === 'base' && docSignedMark(d); });\n"
    "  L.sort(function(a, b){ return docAt(b).localeCompare(docAt(a)); });\n"
    "  return L[0] || null;\n"
    "}\n"
    "function pcOpenContract(pid){\n"
    "  var p = projById(pid); if (!p) return false;\n"
    "  var d = pcContractDoc(p);\n"
    "  if (d && W._gcViewer && typeof W._gcViewer.open === 'function' && (s(d.ref) || /^data:/i.test(s(d.data)))) { W._gcViewer.open(s(d.ref) ? { ref: s(d.ref), name: docName(d), type: s(d.type || d.mime) } : { data: s(d.data), name: docName(d), type: s(d.type || d.mime) }); return 'doc'; }\n"
    "  if (d && s(d.url)) { try { W.open(s(d.url), '_blank', 'noopener'); } catch (x) {} return 'doc'; }\n"
    "  if (typeof W._navToJob === 'function') { try { W._navToJob(p.id); } catch (x) { warn(x); } return 'job'; }\n"
    "  return false;\n"
    "}\n"
    "function pcEstRank(e){ return /approv|accept|sign|won|award/i.test(s(e.status)) || s(e.signedAt) || s(e.contractSignedAt) ? 2 : (/sent|submit|pending/i.test(s(e.status)) || s(e.sentDate) || s(e.sentAt)) ? 1 : 0; }\n"
    "function pcEstAt(e){ return ts(e && (e.savedAt || e._draftSavedAt || e.updatedAt || e.date || e.createdAt)); }\n"
    "function pcEstFor(p){\n"
    "  if (!p) return null;\n"
    "  var I = pcIdx(), pid = s(p.id), byId = function(id){ id = s(id && typeof id === 'object' ? id.v || id.id : id); return id ? I.eId[id] || null : null; };\n"
    "  var f = p.contractFrom || {}, ef = p.estimateFrom || {}, ep = p.estPipe || {};\n"
    "  var ids = [p.estId, f.estId, ef.estId, p.estSigned && p.estSigned.estId, p.estPick, p.estimateId];   /* the estimate the amount came from / the chosen one */\n"
    "  for (var i = 0; i < ids.length; i++) { var x = byId(ids[i]); if (x) return x; }\n"
    "  var more = arr(p.estimateIds).concat([p.bidEstId, ep.made && ep.made.estId]).map(function(id){ return s(id); }).filter(Boolean);\n"
    "  var m = (I.ePid[pid] || []).slice(); more.forEach(function(id){ var x = I.eId[id]; if (x && m.indexOf(x) < 0) m.push(x); });\n"
    "  m = m.filter(function(e){ return e.isTemplate !== true; });\n"
    "  m.sort(function(a, b){ return (pcEstRank(b) - pcEstRank(a)) || ((a._isDraft === true) - (b._isDraft === true)) || (pcEstAt(b) - pcEstAt(a)); });\n"
    "  return m[0] || null;\n"
    "}\n"
    "/* the estimate behind the blue amount, and whether this person may open it (MYSCOPE: an estimator's own bids; the tab's rights) */\n"
    "function pcEstLink(p){\n"
    "  var e = pcEstFor(p); if (!e) return { est: null, why: 'No estimate linked' };\n"
    "  try { if (typeof W._gcViewAllowed === 'function' && !W._gcViewAllowed('estimates')) return { est: null, why: 'Estimate (your role does not open estimates)' }; } catch (x) {}\n"
    "  try { if (W._gcMyScope && W._gcMyScope.on() && !W._gcMyScope.estMine(e)) return { est: null, why: 'Estimate (not one of your bids)' }; } catch (x) {}\n"
    "  if (typeof W._gcOpenEstimateObj !== 'function' && typeof W._gcOpenEstimateInBuilder !== 'function') return { est: null, why: 'Estimate' };\n"
    "  return { est: e, why: '' };\n"
    "}\n"
    "function pcOpenEstimate(pid){\n"
    "  var p = projById(pid), lk = pcEstLink(p); if (!lk.est) return false;\n"
    "  if (typeof W._gcOpenEstimateObj === 'function') { W._gcOpenEstimateObj(lk.est); return s(lk.est.id); }\n"
    "  W._gcOpenEstimateInBuilder(lk.est.id); return s(lk.est.id);\n"
    "}\n"
    "function cell(jt, at, e, u, ue){\n  kick();\n")
rep(OLD_CELL_FN, NEW_CELL_FN)
rep("W._gcCAmt.camt2 = { view: unsureView,",
    "W._gcCAmt.projclean = { estFor: pcEstFor, estLink: pcEstLink, openEstimate: pcOpenEstimate, contractDoc: pcContractDoc, openContract: pcOpenContract, hasSigned: hasSigned };   " + MARK + "\n"
    "W._gcCAmt.camt2 = { view: unsureView,")

# ═══ 2. the status column (ESTPIPE's pill) ═══
OLD_CHIP = (
    "    if (neg) kids.push(e.jsx(may ? 'button' : 'span', { key: 'n', type: may ? 'button' : undefined, 'data-gc-ep-neg': '1', title: may ? 'Negotiating — tap to clear' : 'Negotiating', onClick: may ? function(ev){ stop(ev); setNeg(jt.id, false); } : undefined,\n"
    "      style: Object.assign({}, PILL, { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', cursor: may ? 'pointer' : 'default', fontFamily: 'inherit' }), children: '🤝 Negotiating' }));\n"
    "    else if (sent) kids.push(")
NEW_CHIP = (
    "    /* patch PROJCLEAN (owner 12/9: \"doubling up and whats the handshake dont like it\"): the list shows only what the status\n"
    "       dropdown does not say — 📤 Bid sent, or Estimating next to a status that is not already Estimating. 🤝 Negotiating is set on\n"
    "       the job page (Bid stage tile); ↩ Undo of a job made from an estimate is in 💎 → 🧾 Jobs made from estimates. */\n"
    "    void neg; void may;\n"
    "    if (sent) kids.push(")
rep(OLD_CHIP, NEW_CHIP)
rep("    else if (epOf(jt).made || epOf(jt).ids) kids.push(e.jsx('span', { key: 'd', 'data-gc-ep-est': '1',",
    "    else if ((epOf(jt).made || epOf(jt).ids) && stOf(jt) !== 'estimating') kids.push(e.jsx('span', { key: 'd', 'data-gc-ep-est': '1',")
OLD_BTNS = (
    "    if (!neg && may) kids.push(e.jsx('button', { key: 'b', type: 'button', 'data-gc-ep-negbtn': '1', title: 'Mark this bid 🤝 Negotiating', onClick: function(ev){ stop(ev); setNeg(jt.id, true); },\n"
    "      style: Object.assign({}, PILL, { background: '#fff', color: '#92400e', border: '1px dashed #fcd34d', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }), children: '🤝' }));\n"
    "    var ep = epOf(jt);\n"
    "    if (ep.made && !ep.undone && canUndo()) kids.push(e.jsx('button', { key: 'u', type: 'button', 'data-gc-ep-undo': '1', title: 'Made from estimate ' + s(ep.made.estName) + ' by ' + s(ep.made.by) + ' ' + s(ep.made.at).slice(0, 10) + ' — ↩ Undo archives it (never deleted)', onClick: function(ev){ stop(ev); undo(jt.id); },\n"
    "      style: Object.assign({}, PILL, { background: '#fff', color: '#64748b', border: '1px solid #e2e8f0', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }), children: '↩' }));\n")
NEW_BTNS = "    " + MARK + "   // no 🤝 / ↩ buttons on the list\n"
rep(OLD_BTNS, NEW_BTNS)

# the job page: Bid stage tile (Negotiating, one tap, no pop-up) next to the job's money tiles
OLD_API = "W._gcEstPipe = { run: function(o){ EMEMO.sig = ''; return run(o); },"
NEW_API = (
    "/* patch PROJCLEAN: 🤝 Negotiating lives on the job page — a \"Bid stage\" tile among the job's money tiles (Pipeline jobs only) */\n"
    "function stageTile(j){\n"
    "  if (!j || !W.React || j.archived === true || j.deleted === true || !PIPE.test(stOf(j))) return null;\n"
    "  var p = projects().filter(function(x){ return s(x.id) === s(j.id); })[0] || j, R = W.React, neg = low(p.bidStage) === 'negotiating', may = canNeg(p);\n"
    "  var by = neg && s(p.bidStageBy) ? 'Set by ' + s(p.bidStageBy) + ' ' + s(p.bidStageAt).slice(0, 10) : '';\n"
    "  var st = { fontSize: 12, fontWeight: 700, borderRadius: 999, padding: '2px 10px', fontFamily: 'inherit', cursor: may ? 'pointer' : 'default', background: neg ? '#fef3c7' : '#fff', color: neg ? '#92400e' : '#475569', border: neg ? '1px solid #fcd34d' : '1px solid #cbd5e1' };\n"
    "  var v = may ? R.createElement('button', { type: 'button', 'data-gc-ep-stage': neg ? 'negotiating' : '', title: neg ? 'Negotiating' + (by ? ' — ' + by : '') + '. Tap to clear.' : 'Tap when the price is being negotiated', style: st, onClick: function(ev){ try { ev.stopPropagation(); } catch (x) {} setNeg(p.id, !neg); } }, neg ? 'Negotiating' : 'Mark negotiating')\n"
    "    : R.createElement('span', { 'data-gc-ep-stage': neg ? 'negotiating' : '', title: by || undefined, style: st }, neg ? 'Negotiating' : 'Not negotiating');\n"
    "  return { l: 'Bid stage', v: v };\n"
    "}\n"
    "function wrapTiles(){\n"
    "  if (W.__GC_PROJCLEAN_TILES__) return true;\n"
    "  var f = W._gcJobMoneyTiles; if (typeof f !== 'function') return false;\n"
    "  var w = function(j){ var t = f.apply(this, arguments); try { var x = stageTile(j); if (x && Array.isArray(t)) t.push(x); } catch (e) { warn(e); } return t; };\n"
    "  if (f.__acctfix2) w.__acctfix2 = true;   /* ACCTFIX2's wrapper is already inside: it must not wrap twice */\n"
    "  W._gcJobMoneyTiles = w; W.__GC_PROJCLEAN_TILES__ = true; return true;\n"
    "}\n"
    "(function tw(n){ if (!wrapTiles() && n < 60) later(function(){ tw(n + 1); }, 500); })(0);\n"
    "W._gcEstPipe = { run: function(o){ EMEMO.sig = ''; return run(o); },")
rep(OLD_API, NEW_API)
rep("setNeg: setNeg, chip: chip, log: log,", "setNeg: setNeg, chip: chip, stageTile: stageTile, log: log,")

# ═══ 3. the totals that summed `contract` directly ═══
AC = "(window._gcAcctContract?window._gcAcctContract(%s):(%s))"
SUMS = [
    # Dashboard "contracted"
    ('N.status==="on_hold").reduce((N,Ee)=>N+(parseFloat(Ee.contract)||0),0),We=(function(){',
     'N.status==="on_hold").reduce((N,Ee)=>N+' + AC % ('Ee', 'parseFloat(Ee.contract)||0') + '/* patch PROJCLEAN */,0),We=(function(){'),
    # a customer's value (no payments yet)
    ('.reduce(function(s,q){return s+(parseFloat(q.contract)||0);},0);},Z={id:"",name:"",',
     '.reduce(function(s,q){return s+' + AC % ('q', 'parseFloat(q.contract)||0') + '/* patch PROJCLEAN */;},0);},Z={id:"",name:"",'),
    # PM dashboard contract
    ('_=te.reduce((le,Mt)=>le+(Mt.contract||0),0),Q=Ba.filter(',
     '_=te.reduce((le,Mt)=>le+' + AC % ('Mt', 'Mt.contract||0') + '/* patch PROJCLEAN */,0),Q=Ba.filter('),
    # PM reports "Total Contracts"
    ('Ve=ke.reduce((N,Ee)=>N+(parseFloat(Ee.contract)||0),0),xt=ke.reduce(',
     'Ve=ke.reduce((N,Ee)=>N+' + AC % ('Ee', 'parseFloat(Ee.contract)||0') + '/* patch PROJCLEAN */,0),xt=ke.reduce('),
    # pay settings: a PM's contract volume
    ('et=ze.reduce((ve,ye)=>ve+(parseFloat(ye.contract)||0),0);return e.jsxs(',
     'et=ze.reduce((ve,ye)=>ve+' + AC % ('ye', 'parseFloat(ye.contract)||0') + '/* patch PROJCLEAN */,0);return e.jsxs('),
    # accounting: total contract of the year
    ('var _tc=_ap.reduce(function(a,p){return a+(p.contract||0)},0);',
     'var _tc=_ap.reduce(function(a,p){return a+' + AC % ('p', 'p.contract||0') + '/* patch PROJCLEAN */},0);'),
    ('  var tc = apYear.reduce(function(a,p){return a+(parseFloat(p.contract)||0);},0);\n  var tcAll = ap.reduce(function(a,p){return a+(parseFloat(p.contract)||0);},0);',
     '  var tc = apYear.reduce(function(a,p){return a+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);   /* patch PROJCLEAN */\n  var tcAll = ap.reduce(function(a,p){return a+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);'),
    ('  var totalContract = activeYear.reduce(function(s,p){return s+(parseFloat(p.contract)||0);},0);\n  var totalContractAll = active.reduce(function(s,p){return s+(parseFloat(p.contract)||0);},0);',
     '  var totalContract = activeYear.reduce(function(s,p){return s+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);   /* patch PROJCLEAN */\n  var totalContractAll = active.reduce(function(s,p){return s+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);'),
    ('  var ap = activeProjects();\n  var totalContract = ap.reduce(function(s,p){return s+(parseFloat(p.contract)||0);},0);',
     '  var ap = activeProjects();\n  var totalContract = ap.reduce(function(s,p){return s+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);   /* patch PROJCLEAN */'),
    ('var aC=hubs.reduce(function(s,p){return s+(parseFloat(p.contract)||0);},0);',
     'var aC=hubs.reduce(function(s,p){return s+' + AC % ('p', 'parseFloat(p.contract)||0') + ';},0);   /* patch PROJCLEAN */'),
    ("      .reduce((s, p) => s + (parseFloat(p.contract) || 0), 0);",
     "      .reduce((s, p) => s + " + AC % ('p', 'parseFloat(p.contract) || 0') + ", 0);   /* patch PROJCLEAN */"),
    ('      var contract=parseFloat(p.contract||p.contractAmount)||0;\n      var jobInvoices=',
     '      var contract=' + AC % ('p', 'parseFloat(p.contract||p.contractAmount)||0') + ';   /* patch PROJCLEAN */\n      var jobInvoices='),
]
for a, b in SUMS:
    rep(a, b)

assert src.count(MARK) >= 4, 'PROJCLEAN marker'
if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
