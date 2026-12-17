/* patch SCOPEACC — how sure the 📐 Plans → Scopes finder is about each trade, WHY, and the estimator's one-tap review (owner 12/16:
   "That automatic scope finder from plans and estimator tool for me to review needs to be top notch. I need to make sure it's still
   finding correct scopes and it has an accurate percentage").
   Shared by the server (_lib/planscope.js mergeDrafts → draft.conf / tier / evidence), the CRM review window (scopeacc-ui.js,
   window.GCScopeAcc) and the labelled benchmark (tools/tests/test_SCOPEACC.mjs). Pure: no DOM, no network, no prices, no quantities.

   A. tradeKey(name) — one key per kind of work, so "TPO roofing" and "Roofing" are the same scope when scoring.
   B. ocrClean(text) — the usual OCR slips on a scanned sheet ("GYPSUM B0ARD", "SHlNGLES", "W00D") put back before the rules read it.
   C. THE CONFIDENCE % — honest and explainable: every trade lands in ONE evidence tier (the strongest kind of evidence the documents
      give it) and the tier's % is simply how often that tier was RIGHT on the labelled benchmark:
            % = (right + 1) / (found + 2), never above 97 %   (Laplace's rule — a small sample stays modest)
      The counts behind each % sit in TIERS below (re-measured by test_SCOPEACC.mjs, which fails when a % drifts from the bench).
      Reviewer corrections (labels only) give the same table from real jobs later: reliability(labels).
   D. evidenceText(draft) — "found: '60 MIL TPO MEMBRANE' on sheet A-501 · spec 07 54 23" (each item with its file + page to jump to).
   E. The review: order (lowest % first), decide (✅ Keep / ✖ Not in scope / ✏️ Rename), acceptAll (≥ 90 % AND evidence only),
      labelOf (what is stored for the nightly accuracy: the trade KEY, tier, %, decision — no job, no customer, no words from the plans).
*/
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCScopeAcc = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }

/* ── A. trade keys (order matters: the first match wins) ── */
var KEYS = [
  ['metal-building', 'Metal building', /metal\s+build|pre-?engineered|\bpemb\b/],
  ['eifs', 'EIFS / stucco', /\beifs\b|stucco/],
  ['septic', 'Septic', /septic/],
  ['abatement', 'Abatement', /abatement|asbestos|\blead\b|mold/],
  ['fire', 'Fire protection', /fire\s*(prot|sprink|suppress)|sprinkler/],
  ['paving', 'Paving', /pav|asphalt|parking/],
  ['sitework', 'Sitework', /site\s*work|sitework|earthwork|grading|excavat|civil|erosion/],
  ['landscaping', 'Landscaping', /landscap|irrigation/],
  ['gutters', 'Gutters', /gutter|downspout/],
  ['roofing', 'Roofing', /roof|\btpo\b|epdm|shingle/],
  ['siding', 'Siding', /siding|soffit|fascia/],
  ['insulation', 'Insulation', /insulat/],
  ['ceilings', 'Ceilings', /ceiling|acoustic/],
  ['drywall', 'Drywall', /drywall|gyp|sheetrock/],
  ['framing', 'Framing', /fram|stud|carpentry/],
  ['masonry', 'Masonry', /masonry|\bcmu\b|brick|block|stone/],
  ['concrete', 'Concrete', /concrete|slab|footing|foundation|flatwork/],
  ['openings', 'Doors & windows', /door|window|storefront|glaz|hardware/],
  ['cabinets', 'Cabinets', /cabinet|casework|millwork|countertop/],
  ['flooring', 'Flooring', /floor|carpet|\blvp\b|\blvt\b|\bvct\b|resilient/],
  ['tile', 'Tile', /\btil(e|ing)\b/],
  ['paint', 'Paint', /paint|coating/],
  ['plumbing', 'Plumbing', /plumb/],
  ['hvac', 'HVAC', /hvac|mechanical|heating|air\s+cond|duct/],
  ['electrical', 'Electrical', /electric|lighting|power/],
  ['demolition', 'Demolition', /demo/],
  ['specialties', 'Specialties', /specialt|toilet\s+acc/],
  ['cleaning', 'Cleaning', /clean/]
];
function tradeKey(name){ var n = low(name); if (!n) return ''; for (var i = 0; i < KEYS.length; i++) if (KEYS[i][2].test(n)) return KEYS[i][0]; return n.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function keyLabel(k){ for (var i = 0; i < KEYS.length; i++) if (KEYS[i][0] === k) return KEYS[i][1]; return k; }

/* ── B. OCR slips: a word with letters and a stray 0 / 1 / lower-case l ("B0ARD", "SHlNGLES") → letters. Never a sheet number
   ("A-1", "LP-2"), a size ("2X6", "16X7", "10X10"), a rating ("R-19"), a fraction or a plain number. ── */
function ocrWord(w){
  if (!/[A-Za-z]/.test(w)) return w;
  if (/^[A-Z]{1,3}-\d/.test(w) || /\d\s*[Xx]\s*\d/.test(w) || /^\d+[A-Za-z]{0,2}$/.test(w) || /^\d+(\/\d+)?["']?$/.test(w)) return w;
  var core = w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  if (/[2-9]/.test(core)) return w;
  var up = core.replace(/l/g, '').replace(/[^A-Za-z]/g, ''), isUp = up.length >= 1 && up === up.toUpperCase();
  if (!isUp) return w;
  return w.replace(/0/g, 'O').replace(/1/g, 'I').replace(/l/g, 'I');
}
function ocrClean(text){ return s(text).split('\n').map(function(line){ return line.split(/(\s+)/).map(function(t){ return /\s/.test(t) ? t : ocrWord(t); }).join(''); }).join('\n'); }

/* ── C. evidence tiers → the calibrated % ──
   kinds come from _lib/planscope.js ruleRead (per trade): schedule · spec (a section titled for it) · specnum (a section number that
   belongs to it) · callout (its words on a sheet) · scope (a SCOPE OF WORK line) · stated (a quantity printed on the plans) · title
   (a sheet title naming it) · template · prefix / division (weak: a sheet number / a spec division only); neg = the documents give it to
   others; ocr = every bit of evidence came from a scanned (OCR) page; job = on the bid job's own trade list. */
var TIERS = [
  /* id, label, the rule, bench counts { n: trades found in this tier, right: how many were really in scope } — measured by test_SCOPEACC.mjs
     (20 labelled SCOPEACC sets + 7 ESTBENCH sets, 2026-12-16). A tier with no data says 50 % — not measured, so no claim. */
  { id: 'multi', label: 'Several kinds of evidence', rule: 'a schedule or spec section AND words on a sheet, or 2+ kinds of evidence', n: 61, right: 61 },
  { id: 'doc', label: 'Schedule / spec section', rule: 'a schedule on the plans or a spec section for this work', n: 17, right: 17 },
  { id: 'words', label: 'Named on one sheet', rule: 'words on one sheet call for it (a note, a callout, a scope-of-work line, a stated quantity)', n: 42, right: 42 },
  { id: 'title', label: 'Sheet title only', rule: 'only a sheet title (e.g. "E-1 POWER PLAN") or a template names it', n: 3, right: 3 },
  { id: 'ocr', label: 'Read from a scan', rule: 'the evidence came from a scanned page (OCR) — re-check the words', n: 5, right: 5 },
  { id: 'ai', label: 'AI reader, sheet cited', rule: 'only the AI reader named it (with a sheet), the rules did not — not measured offline yet', n: 0, right: 0 },
  { id: 'job', label: 'Job trade list only', rule: 'on the bid job\'s trade list; the plans read did not name it', n: 0, right: 0 },
  { id: 'weak', label: 'Sheet number / division only', rule: 'only a sheet-number prefix or a spec division points to it', n: 0, right: 0 },
  { id: 'neg', label: 'Given to others', rule: 'the documents say by owner / by others / NIC / existing to remain / no work', n: 2, right: 0 }
];
var CAP = 97;
function pctOf(n, right){ return Math.min(CAP, Math.round((right + 1) / (n + 2) * 100)); }
function tierById(id){ for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i]; return null; }
var STRONG = ['schedule', 'spec', 'specnum', 'callout', 'scope', 'stated'];
function tierOf(info){
  info = info || {}; var K = info.kinds || {};
  if (info.neg) return 'neg';
  var strong = STRONG.filter(function(k){ return K[k]; }), docs = !!(K.schedule || K.spec || K.specnum), any = strong.length + (K.title ? 1 : 0) + (K.template ? 1 : 0);
  if (!strong.length && !K.title && !K.template) return K.ai ? 'ai' : info.job ? 'job' : 'weak';
  if (info.ocr) return 'ocr';
  if ((docs && (strong.length >= 2 || K.title)) || any >= 2 || info.pages >= 2) return 'multi';
  if (docs) return 'doc';
  if (strong.length) return 'words';
  return 'title';
}
function rate(info){ var id = tierOf(info), t = tierById(id); return { tier: id, pct: pctOf(t.n, t.right), label: t.label, rule: t.rule, basis: t.right + ' of ' + t.n + ' right on the benchmark' }; }

/* ── D. the evidence, in words ── ev: [{ kind, quote, sheet, file, page }] */
function evidenceText(ev, max){
  var out = [], seen = {};
  arr(ev).forEach(function(e){
    var t = e.kind === 'spec' || e.kind === 'specnum' ? 'spec ' + clip(e.quote, 60) : e.kind === 'schedule' || e.kind === 'template' ? clip(e.quote, 60) : e.kind === 'title' ? 'sheet ' + clip(e.quote, 60)
      : e.kind === 'prefix' || e.kind === 'division' ? 'only ' + clip(e.quote, 60) + ' (a sheet number / division)'
      : e.kind === 'neg' ? 'says “' + clip(e.quote, 70) + '”' + (e.sheet ? ' on ' + e.sheet : '') : 'found: “' + clip(e.quote, 60) + '”' + (e.sheet ? ' on sheet ' + e.sheet : e.page ? ' on page ' + e.page : '');
    if (!seen[t]) { seen[t] = 1; out.push(t); }
  });
  return out.slice(0, max || 3).join(' · ');
}

/* ── E. the review ── a draft: { id, trade, conf, tier, evidence, question, skip, review: { decision, to, at, by, was } } */
function confOf(d){ var c = d && d.conf; return typeof c === 'number' && isFinite(c) ? c : d && d.question ? 30 : 90; }
function order(drafts){ return arr(drafts).map(function(d, i){ return { d: d, i: i }; }).sort(function(a, b){ return confOf(a.d) - confOf(b.d) || a.i - b.i; }).map(function(x){ return x.d; }); }
function hasEvidence(d){ return arr(d && d.evidence).some(function(e){ return e && e.kind !== 'neg' && s(e.quote); }); }
function decide(d, decision, to, who, at){
  if (!d || !/^(keep|no|rename)$/.test(decision)) return d;
  var was = d.review && d.review.was ? d.review.was : { trade: s(d.trade), conf: confOf(d), tier: s(d.tier), question: !!d.question };
  d.review = { decision: decision, at: s(at) || new Date().toISOString(), by: clip(who, 80), was: was };
  if (decision === 'keep') { d.skip = false; d.question = false; }
  if (decision === 'no') { d.skip = true; }
  if (decision === 'rename') { var n = clip(to, 60); if (!n) return d; d.review.to = n; d.trade = n; d.skip = false; d.question = false; }
  return d;
}
function acceptAll(drafts, min, who, at){
  min = min == null ? 90 : +min; var n = 0;
  arr(drafts).forEach(function(d){ if (d && !d.review && !d.question && confOf(d) >= min && hasEvidence(d)) { decide(d, 'keep', '', who, at); n++; } });
  return n;
}
function pending(drafts){ return arr(drafts).filter(function(d){ return d && !d.review; }).length; }
/* what is stored for the nightly accuracy: labels only (no job id, no names, no words from the plans) */
function labelOf(d){
  if (!d || !d.review) return null; var w = d.review.was || {};
  return { k: tradeKey(w.trade || d.trade), tier: s(w.tier || d.tier) || 'unknown', pct: Math.round(+w.conf || confOf(d)), q: !!w.question, decision: d.review.decision, to: d.review.decision === 'rename' ? tradeKey(d.review.to) : '', right: d.review.decision === 'keep' || (d.review.decision === 'rename' && tradeKey(d.review.to) === tradeKey(w.trade)) };
}
function cleanLabel(x){
  x = x || {}; var dec = /^(keep|no|rename)$/.test(s(x.decision)) ? s(x.decision) : '';
  if (!dec) return null;
  var k = tradeKey(x.k).slice(0, 40), tier = /^[a-z]{2,10}$/.test(s(x.tier)) ? s(x.tier) : 'unknown', pct = Math.max(0, Math.min(100, Math.round(+x.pct || 0)));
  return k ? { k: k, tier: tier, pct: pct, q: !!x.q, decision: dec, to: dec === 'rename' ? tradeKey(x.to).slice(0, 40) : '', right: dec === 'keep' || (dec === 'rename' && tradeKey(x.to) === k) } : null;
}

/* ── scoring: precision / recall per trade, and the reliability table (stated % vs. how often right) ── */
function prf(results){
  /* results: [{ truth: [keys], kept: [keys] }] → { overall, byTrade: { key: { tp, fp, fn, p, r } } } */
  var T = {}, tp = 0, fp = 0, fn = 0;
  arr(results).forEach(function(r){
    var tr = {}, kp = {}; arr(r.truth).forEach(function(k){ tr[k] = 1; }); arr(r.kept).forEach(function(k){ kp[k] = 1; });
    Object.keys(kp).forEach(function(k){ var x = T[k] = T[k] || { tp: 0, fp: 0, fn: 0 }; if (tr[k]) { x.tp++; tp++; } else { x.fp++; fp++; } });
    Object.keys(tr).forEach(function(k){ if (!kp[k]) { var x = T[k] = T[k] || { tp: 0, fp: 0, fn: 0 }; x.fn++; fn++; } });
  });
  Object.keys(T).forEach(function(k){ var x = T[k]; x.p = x.tp + x.fp ? x.tp / (x.tp + x.fp) : null; x.r = x.tp + x.fn ? x.tp / (x.tp + x.fn) : null; });
  return { tp: tp, fp: fp, fn: fn, precision: tp + fp ? tp / (tp + fp) : 1, recall: tp + fn ? tp / (tp + fn) : 1, byTrade: T };
}
var BUCKETS = [[0, 50], [50, 70], [70, 80], [80, 90], [90, 101]];
function reliability(preds, buckets){
  /* preds: [{ pct, right }] → rows { lo, hi, n, stated (mean %), observed (% right), gap } + ece (the weighted mean gap) */
  var B = (buckets || BUCKETS).map(function(b){ return { lo: b[0], hi: b[1], n: 0, sum: 0, right: 0 }; }), N = 0;
  arr(preds).forEach(function(p){ var v = +p.pct; if (!isFinite(v)) return; var b = B.filter(function(x){ return v >= x.lo && v < x.hi; })[0]; if (!b) return; b.n++; b.sum += v; if (p.right) b.right++; N++; });
  var ece = 0;
  var rows = B.map(function(b){ var st = b.n ? b.sum / b.n : null, ob = b.n ? b.right / b.n * 100 : null, gap = b.n ? Math.abs(st - ob) : null; if (b.n) ece += gap * b.n / N; return { lo: b.lo, hi: Math.min(b.hi, 100), n: b.n, right: b.right, stated: st == null ? null : Math.round(st), observed: ob == null ? null : Math.round(ob), gap: gap == null ? null : Math.round(gap) }; });
  return { rows: rows, n: N, ece: Math.round(ece * 10) / 10 };
}
/* per tier: found / right → the % the formula gives (what the benchmark re-measures) */
function tierCounts(preds){
  var C = {}; arr(preds).forEach(function(p){ var c = C[p.tier] = C[p.tier] || { n: 0, right: 0 }; c.n++; if (p.right) c.right++; });
  Object.keys(C).forEach(function(k){ C[k].pct = pctOf(C[k].n, C[k].right); }); return C;
}

return { KEYS: KEYS, tradeKey: tradeKey, keyLabel: keyLabel, ocrClean: ocrClean, ocrWord: ocrWord, TIERS: TIERS, CAP: CAP, pctOf: pctOf, tierOf: tierOf, tierById: tierById, rate: rate,
  evidenceText: evidenceText, confOf: confOf, order: order, hasEvidence: hasEvidence, decide: decide, acceptAll: acceptAll, pending: pending, labelOf: labelOf, cleanLabel: cleanLabel,
  prf: prf, BUCKETS: BUCKETS, reliability: reliability, tierCounts: tierCounts };
});
