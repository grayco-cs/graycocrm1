#!/usr/bin/env python3
"""patch CAREADER (owner 12/4, the Projects list's Contract column full of "❓ check contract amount — open the file": "shouldnt this be
reading my documents and putting the contract values in"; later: "the most recent contract / proposal etc and signed is the executed
contract … otherwise it's blue and estimating" and "if I estimate 20k it'll say 20k in blue, not count in data; once I enter a signed
contract OR move the job to active, then the contract value is in green").

  python3 tools/patch_CAREADER.py [index.html]

Changes the CONTRACTAMT script (<script id="gc-patch-contractamt">) in place:
  · the paper's words come from the server (doc-post action 'text': the PDF's fonts decoded, a scan / photo read by the existing reader
    there when it is set up); the page's own PDF reader only when the server cannot be reached. The page's reader could not decode
    the fonts most PDF writers use, so real contracts came out as symbols and "no labelled total in the file".
  · the reader knows more wording (subcontract sum, stipulated sum, fixed price, total compensation, total project investment, total
    quote, base bid, amounts written in words with the figure in brackets, a totals block whose labels and amounts come out in two
    columns) and stays strict: different totals of the same rank → not sure; a revised / adjusted sum or a sum "to date" (change
    orders in it) only when there is no original one; an amount "per day" / "each" is never the total; words and figures that differ
    → not sure; a file whose words are symbols → not sure.
  · our own proposal made from an estimate (source 'estin', the same file the estimate made) takes that estimate's total.
  · RV: a paper an older reader was not sure of is read again once (contractDocReads v < RV).
  · a job a person moves to active / approved (by hand, from this release on) with no contract and no signed paper takes its latest
    estimate / proposal total as the contract (logged in contractLog: 'activated'; an admin can ↩ Undo it; a typed contract or an
    admin's override is never changed; a signed paper always decides over it).
  · the Projects list: an estimate shows in blue ("Est. $X", not counted); "❓ check contract amount" opens on a tap to say why.
Every anchor must occur exactly once. A re-run prints "already patched".
"""
import hashlib, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '<script id="gc-patch-contractamt">'
assert src.count(MARK) == 1, ('CONTRACTAMT script', src.count(MARK))
a0 = src.index(MARK); b0 = src.index('\n</script>', a0)
head, body, tail = src[:a0], src[a0:b0], src[b0:]
if '/*CAREADER*/' in body:
    print('already patched'); sys.exit(0)


def rep(old, new):
    global body
    n = body.count(old)
    assert n == 1, (n, old[:140])
    body = body.replace(old, new)


def block(start, end, sha, new):
    """the text from `start` up to (not incl.) `end` — must be the expected version (sha256 prefix)"""
    global body
    assert body.count(start) == 1 and body.count(end) == 1, ('block anchors', start[:60], end[:60])
    i = body.index(start); j = body.index(end, i)
    got = hashlib.sha256(body[i:j].encode('utf-8')).hexdigest()[:16]
    assert got == sha, ('block changed', start[:60], got)
    body = body[:i] + new + body[j:]


# ── the reader ──
READER = r'''/* ── patch CAREADER (owner 12/4: "shouldnt this be reading my documents and putting the contract values in"). The papers the
   reader was "not sure" of were real contracts (the general contractor's, signed copies) and our own proposals: the page's own PDF
   reader could not decode the fonts most PDF writers use, so their words came out as symbols ("no labelled total in the file"), and
   some had no words at all (pictures of the pages). Now the words come from the server (doc-post 'text': fonts decoded, a scan read by
   the existing reader there when it is set up) and the reader knows more wording — still never a guess. RV: a paper an older reader
   was not sure of is read again once. ── */
/*CAREADER*/ var RV = 2;
function needRead(r){ return !r || (!!r.u && r.via !== 'post' && (+r.v || 1) < RV); }
var LABELS = [
  /* 1 · the contract's own sum */
  /\b(?:original\s+|adjusted\s+|revised\s+)?(?:sub-?\s?)?contract\s+(?:sum|price|amount|total|value)\b|\btotal\s+(?:sub-?\s?)?(?:contract|agreement)(?:\s+(?:sum|price|amount|value))?\b|\bamount\s+of\s+(?:the\s+|this\s+)?(?:sub-?\s?)?(?:contract|agreement)\b|\bguaranteed\s+maximum\s+price\b|\bGMP\b|\blump\s+sum(?:\s+(?:price|amount|of))?\b|\bstipulated\s+sum\b|\b(?:firm\s+)?fixed\s+(?:price|sum)\b|\bagreed\s+(?:upon\s+)?(?:price|sum|amount)\b|\btotal\s+compensation\b|\bcompensation\s+(?:of|not\s+to\s+exceed|shall\s+not\s+exceed)\b|\b(?:the\s+)?(?:total\s+)?sum\s+of\b/i,
  /* 2 · a proposal's / quote's / estimate's total */
  /\b(?:proposal|estimate|bid|quote|quotation|project|job|award)\s+(?:total|amount|price|sum)\b|\bamount\s+of\s+(?:the\s+)?award\b|\btotal\s+(?:proposal|estimated?(?:\s+[a-z]+)?\s+cost|estimate|base\s+bid|bid|quote|quotation|price|project(?:\s+(?:cost|price|investment|amount))?|investment|amount|cost|due\s+at\s+signing|po|purchase\s+order|job)(?:\s+(?:amount|value|total|price))?\b|\bproject\s+investment\b|\bbase\s+bid\b|\bgrand\s+total\b|\bpurchase\s+order\s+(?:total|amount|value)\b|\bpo\s+(?:total|amount|value)\b|\bnot\s+to\s+exceed\b/i,
  /* 3 · "Total" on a totals block */
  /^\s*total\b|\btotal\s*:|\btotal\s*\$/i
];
/* a revised / adjusted sum or a sum "to date" has the change orders in it: only when the paper gives no original one */
var WEAK = /\b(?:revised|adjusted)\b|\bto\s+date\b/i;
/* "not this number": whole words only (the old reader matched "rate" inside separate / corporate, "limit" inside limited) */
var BAD = /\b(?:insurance|limits?|occurrences?|aggregate|liquidated|per\s+day|per\s+diem|retainage|deductibles?|bonds?|penalty|unit\s+(?:prices?|costs?)|allowances?|deposits?|down\s*payment|sub-?\s*totals?|tax(?:es)?|balance|paid|change\s+orders?|net\s+change|remaining|hourly|rates?|per\s+(?:sf|sq|lf|ea|hour|hr|unit|each)|optional|alternates?|credits?|contractor'?s\s+fee|fee)\b/i;
/* an amount followed by "per day" / "each" / "/hr" / "%" is a rate, never the total */
var AFTER_BAD = /^[\s)\].,:;-]{0,3}(?:\/|per\b|each\b|ea\b|for\s+each\b|a\s+day\b|daily\b|an?\s+hour\b|hourly\b|hr\b|sf\b|lf\b|%)/i;
var MONEY = /\$\s?\d[\d,]*(?:\.\d{1,2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{2})?\b|\b\d{3,9}\.\d{2}\b/g;
function moneyAt(t){ var m, out = []; MONEY.lastIndex = 0; while ((m = MONEY.exec(t))) { var end = m.index + m[0].length, v = num(m[0]); out.push({ v: r2(v), i: m.index, end: end, skip: AFTER_BAD.test(t.slice(end, end + 16)) || !(v >= 100 && v < 1e9) }); } return out; }
function moneyIn(t){ return moneyAt(t).filter(function(x){ return !x.skip; }).map(function(x){ return x.v; }); }
/* an amount written in words: "One Hundred Twenty-Three Thousand Four Hundred Fifty-Six and 50/100 Dollars" → 123456.5 (null: none) */
var NW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
var NM = { thousand: 1e3, million: 1e6 };
function isNumWord(x){ return Object.prototype.hasOwnProperty.call(NW, x) || x === 'hundred' || Object.prototype.hasOwnProperty.call(NM, x); }
function wordsNum(t){
  var i = String(t || '').search(/\bdollars?\b/i); if (i < 0) return null;
  var pre = t.slice(Math.max(0, i - 300), i), cents = 0;
  var cm = /\s+and\s+(\d{1,2}|no|zero)\s*\/\s*100\s*(?:ths)?\s*$/i.exec(pre); if (cm) { cents = /^\d/.test(cm[1]) ? +cm[1] : 0; pre = pre.slice(0, cm.index); }
  var toks = pre.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(Boolean), k = toks.length;
  while (k > 0 && (isNumWord(toks[k - 1]) || toks[k - 1] === 'and')) k--;
  var w = toks.slice(k); while (w.length && w[0] === 'and') w.shift();
  if (!w.some(function(x){ return Object.prototype.hasOwnProperty.call(NW, x); })) return null;
  var total = 0, cur = 0;
  w.forEach(function(x){ if (Object.prototype.hasOwnProperty.call(NW, x)) cur += NW[x]; else if (x === 'hundred') cur = (cur || 1) * 100; else if (NM[x]) { total += (cur || 1) * NM[x]; cur = 0; } });
  return r2(total + cur + cents / 100);
}
/* a totals block that came out as two columns: "Subtotal / Tax / Total" then "$40,000.00 / $3,000.00 / $43,000.00" */
function labelOnly(l){ return l.length <= 60 && !moneyAt(l).length && /[a-z]/i.test(l); }
function moneyOnly(l){ return /^\(?\s*\$?\s?\d[\d,]*(?:\.\d{1,2})?\s*\)?$/.test(l) && moneyAt(l).length === 1; }
function colPair(lines, i){
  if (!labelOnly(lines[i])) return null;
  var a = i, b = i; while (a > 0 && labelOnly(lines[a - 1])) a--; while (b + 1 < lines.length && labelOnly(lines[b + 1])) b++;
  var c = b; while (c + 1 < lines.length && moneyOnly(lines[c + 1])) c++;
  var k = b - a + 1, n = c - b;
  if (!n || k < 2) return null;   /* one label alone: its amount is on the next line (the flow) */
  if (n > k) return { skip: true };
  var first = b - n + 1;   /* the amounts belong to the last labels of the block; the lines above them must be headings, not totals */
  for (var x = a; x < first; x++) if (LABELS.some(function(L){ return L.test(lines[x]); }) || BAD.test(lines[x])) return { skip: true };
  if (i < first) return { skip: true };
  return { line: lines[b + 1 + (i - first)] };
}
/* the words came out as symbols (a font the reader could not decode) */
function garbled(t){ if (t.length < 300) return false; var w = t.match(/\b(?:the|and|of|to|for|this|shall|be|in|by|with|or|is|on|all|any|total|contract|amount|price|work|date)\b/gi) || []; return w.length < 3; }
var SIG_RX = /\/s\/\s*\S|\b(?:[Ss]igned|[Aa]ccepted|[Aa]pproved)\s+(?:[Aa]nd\s+[Aa]greed\s+)?[Bb]y\s*:?\s*(?:\/s\/\s*)?[A-Z][a-z]|\b(?:digitally|electronically)\s+signed\b|\bsigned\s+in\s+the\s+customer\s+portal\b/;
var SENT = /(?:[a-z]{2}|\d)[.;]\s+(?=[A-Z§(])/;
function readText(text){
  var t = String(text || ''), sig = SIG_RX.test(t);
  var lines = t.split(/\n+/).map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  if (!lines.length || !/[a-z]{3}/i.test(t)) return { unsure: true, why: 'no text in the file (a scan?)', sig: false };
  if (garbled(t)) return { unsure: true, why: 'the words in the file could not be read', sig: false };
  var tiers = [[], [], []], odd = 0, amb = 0;
  lines.forEach(function(l, i){
    for (var k = 0; k < LABELS.length; k++) {
      var rx = new RegExp(LABELS[k].source, 'gi'), m, got = false, guard = 0;
      while ((m = rx.exec(l)) && guard++ < 50) {   /* every label on the line (a PDF can come out as one long line) */
        if (!m[0]) { rx.lastIndex++; continue; }
        var pre = l.slice(0, m.index), cut = Math.max(pre.lastIndexOf('§'), pre.lastIndexOf('. '), pre.lastIndexOf('; '), m.index - 80, 0);   /* the clause the label is in */
        var head = l.slice(cut, m.index + m[0].length);
        if (BAD.test(head)) continue;
        var cp = colPair(lines, i), tail;
        if (cp && cp.skip) { amb++; continue; }
        if (cp) tail = cp.line;
        else {
          /* the words after the label: the rest of the line and, when a PDF wrapped the sentence, the next lines — up to the next "§",
             never into a line about insurance / alternates / allowances … (a table: the amount in the next cell / line) */
          var flow = l.slice(m.index + m[0].length);
          /* a heading / a table cell (the label ends a short line): only an amount that starts the next line is its own ("PROJECT
             INVESTMENT" over "Labor $8,000.00" is a heading, not that amount) */
          var cell = !/[a-z0-9]/i.test(flow) && l.length <= 48, nx0 = s(lines[i + 1]);
          if (!cell || /^\(?\s*\$/.test(nx0) || isNumWord(low(nx0).split(/[\s-]+/)[0]))
            for (var j = i + 1; j < lines.length && flow.length < 320; j++) {
              var nx = lines[j], nm = moneyAt(nx)[0];
              if (BAD.test(nm ? nx.slice(0, nm.i) : nx) || LABELS[0].test(lines[j]) && j > i + 1) break;   /* the words before its amount ("… ($42,500.00), subject to … Change Order" is fine) */
              flow += ' ' + nx;
            }
          var sec = flow.indexOf('§'); if (sec >= 0) flow = flow.slice(0, sec);
          var fm = moneyAt(flow)[0], se = SENT.exec(flow);
          if (se && !/\b(?:inc|co|corp|ltd|llc|no|approx|jr|sr)$/i.test(flow.slice(0, se.index + 2)) && (!fm || se.index < fm.i)) flow = flow.slice(0, se.index + 2);   /* the sentence ends before any amount: not this label's */
          var lim = /\b(?:hundred|thousand|million)\b/i.test(flow.slice(0, 200)) ? 320 : 180;   /* an amount in words is long */
          var t1 = lim; while (t1 < flow.length && /[\d,.$ ]/.test(flow.charAt(t1))) t1++;   /* never cut an amount in two */
          tail = flow.slice(0, t1);
        }
        var ms = moneyAt(tail);
        if (ms.length && ms[0].skip) continue;   /* "$500 per day" — a rate, not this total */
        var good = ms.filter(function(x){ return !x.skip; }), v = null;
        var wv = good.length ? wordsNum(tail.slice(0, good[0].i)) : wordsNum(tail);
        if (good.length && wv == null && /^\s*\(/.test(tail.slice(good[0].end))) wv = wordsNum(tail.slice(good[0].end, good[0].end + 300));   /* "$12,300.00 (Twelve Thousand Three Hundred Dollars)" */
        if (good.length) { v = good[0].v; if (wv != null && Math.abs(wv - v) > 0.5) { odd++; continue; } }
        else if (wv != null && wv >= 100) v = wv;
        else continue;
        tiers[k].push({ v: v, label: m[0].replace(/\s+/g, ' ').trim(), weak: k === 0 && WEAK.test(m[0] + l.slice(m.index + m[0].length, m.index + m[0].length + 14)) }); got = true;
      }
      if (got) return;
    }
  });
  if (odd) return { unsure: true, why: 'the amount in words and in figures differ', sig: sig };
  for (var k = 0; k < tiers.length; k++) {
    var L = tiers[k]; if (!L.length) continue;
    if (L.some(function(x){ return !x.weak; })) L = L.filter(function(x){ return !x.weak; });   /* the original sum, not the one with the change orders in it */
    var dist = {}; L.forEach(function(x){ if (!dist[x.v.toFixed(2)]) dist[x.v.toFixed(2)] = x; });
    var keys = Object.keys(dist);
    if (keys.length === 1) return { amount: dist[keys[0]].v, label: dist[keys[0]].label, conf: 3 - k, sig: sig };
    return { unsure: true, why: keys.length + ' different amounts for "' + L[0].label + '"', sig: sig };
  }
  if (amb) return { unsure: true, why: 'the totals could not be matched to their amounts', sig: sig };   /* a totals block in two columns that does not line up: never a guess */
  /* no label: the largest amount in the paper when it stands on one of its last lines (a total at the foot of a table / the page) */
  var all = [], foot = [];
  lines.forEach(function(l, i){ if (BAD.test(l) || /\bcoverage\b/i.test(l)) return; var v = moneyIn(l); all = all.concat(v); if (i >= lines.length - 5 && l.length <= 48) foot = foot.concat(v); });   /* a short line (a total cell), never a sentence */
  if (foot.length) {
    var mx = Math.max.apply(null, all), fmx = Math.max.apply(null, foot);
    if (fmx === mx) return { amount: mx, label: 'the amount on the last lines', conf: 1, sig: sig };
  }
  return { unsure: true, why: 'no labelled total in the file', sig: sig };
}
'''
block('var LABELS = [', 'async function fetchText(d){', 'e91b70396c1a6048', READER)

# ── the words from the server first; our own proposal made from an estimate: that estimate's total ──
rep("/* ── estimates (the estimate builder, PlanBuilder, our bids): only ever the ESTIMATE, unless signed ── */",
    r'''/* patch CAREADER: the paper's words from the server (fonts decoded; a scan / photo read there when that reader is set up) */
var FN_TEXT = '/.netlify/functions/doc-post';
async function srvText(d){
  if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(d.ref)) || typeof W.fetch !== 'function' || W.__GC_CAR_LOCAL__) return null;
  try {
    var r = await W.fetch(FN_TEXT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', items: [{ ref: s(d.ref), name: docName(d), mime: s(d.type) }] }) });
    if (!r || !r.ok) return null;
    var j = await r.json(), it = j && j.ok ? arr(j.items)[0] : null;
    if (!it || !it.ok) return null;
    return { t: s(it.text), via: s(it.via) === 'ai' ? 'scan' : 'srv' };
  } catch (e) { return null; }
}
async function fetchTextV(d){
  var sv = await srvText(d);
  if (sv && sv.t) return sv;
  if (/^(jpe?g|png|webp)$/.test(docExt(d))) return { t: '', via: sv ? sv.via : 'page' };   /* a photo: only the server can read it */
  return { t: await fetchText(d), via: 'page' };   /* the server could not be reached (or found no words): the page's own reader */
}
/* our own proposal made from an estimate (the same file that estimate made): that estimate's total, exactly */
function estRead(d){
  var id = s(d && d.estimateId); if (!id || s(d.source) !== 'estin') return null;
  var e = estList().filter(function(x){ return x && s(x.id) === id; })[0];
  var tot = e ? r2(num(e.totalCharge) || num(e.quoteTotal) || num(e.contract) || num(e.total) || num(e.priceVal)) : 0;
  if (!e || !e.estin || s(e.estin.ref) !== s(d.ref) || !(tot > 0)) return null;
  return { amount: tot, label: 'the estimate it was made from', conf: 3, sig: false };
}

/* ── estimates (the estimate builder, PlanBuilder, our bids): only ever the ESTIMATE, unless signed ── */''')

rep("function readable(d){ return /^(pdf|docx)$/.test(docExt(d)) && (/^sb:crm-files\\/[0-9a-f]{64}\\.[a-z0-9]{1,8}$/.test(s(d.ref)) || /^data:/i.test(s(d.data || d.url))); }",
    "function readable(d){ var x = docExt(d), sb = /^sb:crm-files\\/[0-9a-f]{64}\\.[a-z0-9]{1,8}$/.test(s(d.ref)); return (/^(pdf|docx)$/.test(x) && (sb || /^data:/i.test(s(d.data || d.url)))) || (/^(jpe?g|png|webp)$/.test(x) && sb); }   /* patch CAREADER: a photo of a signed paper is read on the server */")

# ── plan: papers an older reader was unsure of are read again once; a job moved to active / approved by hand ──
rep("readable(d) && !reads[s(d.id)] && fresh(p, docAt(d)); });",
    "readable(d) && needRead(reads[s(d.id)]) && fresh(p, docAt(d)); });   /* patch CAREADER: an older reader's \"not sure\" is read again once */")
rep("  if (counts(p) && !(cur > 0) && !ovr(p) && !withAmt.length && !sig.some(function(x){ return x.unsure; })) o.hint = 'add';   /* nothing signed read yet (a paper waiting to be read keeps the hint) */\n  return o;\n}",
    "  if (counts(p) && !(cur > 0) && !ovr(p) && !withAmt.length && !sig.some(function(x){ return x.unsure; })) o.hint = 'add';   /* nothing signed read yet (a paper waiting to be read keeps the hint) */\n"
    "  var ac = actOf(p, docs, reads, sig, cur, typed); if (ac) { o.act = 'activate'; o.act2 = ac; o.hint = ''; }   /* patch CAREADER */\n"
    "  return o;\n}\n"
    r'''/* patch CAREADER (owner 12/4: "once I enter a signed contract OR move the job to active, then the contract value is in green"): a job a
   person moved to active / approved (from this release on; not a move the CRM made itself) with no contract and no signed paper
   takes its latest estimate / proposal total as the contract. Logged ('activated'), an admin can ↩ Undo it (that estimate is then
   not used again by itself); a typed contract, an admin's override and any signed paper always decide over it. */
var ACT_SINCE = +W.__GC_CAR_SINCE__ || Date.parse('2026-12-04T22:30:00Z');
var ACT_ST = /^(active|approved)$/i;
function handMoved(p){
  if (!p || !ACT_ST.test(stOf(p))) return false;
  var t = ts(p.statusChangedAt); if (!t || t < ACT_SINCE) return false;
  function near(at){ return Math.abs(ts(at) - t) < 300000; }
  if (arr(p.statusLog).some(function(x){ return x && /^(auto|gate)$/.test(s(x.by)) && low(x.to) === stOf(p) && near(x.at); })) return false;   /* the CRM moved it (a signature, a signed paper) */
  if (arr(p.contractLog).some(function(x){ return x && x.now && low(x.now.status) === stOf(p) && near(x.at); })) return false;
  return true;
}
function latestEst(p, docs, reads){
  var b = null; try { b = typeof W._gcJobBid === 'function' ? W._gcJobBid(p) : null; } catch (e) {}
  var best = b && num(b.amount) > 0 ? { amount: r2(b.amount), file: b.num ? 'estimate #' + b.num : (s(b.name) || 'estimate'), estId: s(b.id), docId: '', at: s(b.at) } : null;
  arr(docs).forEach(function(d){
    if (docPid(d) !== s(p.id) || docKind(d) !== 'base') return;
    var rd = reads[s(d.id)]; if (!rd || rd.u || !(rd.a > 0)) return;
    if (!best || docAt(d) > s(best.at)) best = { amount: r2(rd.a), file: docName(d), docId: s(d.id), estId: '', at: docAt(d) };
  });
  if (!best && num(p.estValue) > 0) { var f = p.estimateFrom || {}; best = { amount: r2(p.estValue), file: s(f.file) || 'the estimate on the job', docId: s(f.docId), estId: s(f.estId), at: s(f.at) }; }
  return best;
}
function actOf(p, docs, reads, sig, cur, typed){
  if (!handMoved(p) || isDead(p) || ovr(p) || cur > 0 || typed || arr(sig).length) return null;
  var est = latestEst(p, docs, reads); if (!est) return null;
  var x = { kind: 'activated', file: est.file, docId: est.docId, estId: est.estId, amount: est.amount, at: est.at };
  return skipped(p, x) ? null : x;
}''')

# ── reading one paper ──
rep("    try { var r = readText(await fetchText(d)); got[s(d.id)] = r.unsure ? { u: 1, w: s(r.why).slice(0, 80), sig: r.sig ? 1 : 0, at: nowIso() } : { a: r.amount, l: s(r.label).slice(0, 40), c: r.conf, sig: r.sig ? 1 : 0, at: nowIso() }; n++; }\n"
    "    catch (e) { warn(e); got[s(d.id)] = { u: 1, w: 'could not be fetched', at: nowIso(), retry: 1 }; n++; }",
    "    try { var ev = estRead(d), ft = ev ? null : await fetchTextV(d), r = ev || readText(ft.t), via = ev ? 'est' : ft.via;   /* patch CAREADER */\n"
    "      got[s(d.id)] = r.unsure ? { u: 1, w: s(r.why).slice(0, 80), sig: r.sig ? 1 : 0, at: nowIso(), v: RV, via: via } : { a: r.amount, l: s(r.label).slice(0, 40), c: r.conf, sig: r.sig ? 1 : 0, at: nowIso(), v: RV, via: via }; n++; }\n"
    "    catch (e) { warn(e); got[s(d.id)] = { u: 1, w: 'could not be fetched', at: nowIso(), retry: 1, v: RV }; n++; }")

# ── doing it ──
rep("  if (o.act === 'estimate') {\n    var e3 = entry(p, 'estimate', o.est, { estValue: o.est.amount }, by);",
    "  if (o.act === 'activate') {   /* patch CAREADER: moved to active / approved by hand → the latest estimate / proposal is the contract */\n"
    "    var a4 = o.act2, e4 = entry(p, 'activated', a4, { contract: a4.amount, status: s(p.status) }, by);\n"
    "    e4.why = 'moved to ' + s(p.status) + ' by hand' + (s(p.statusChangedAt) ? ' (' + s(p.statusChangedAt).slice(0, 16).replace('T', ' ') + ')' : '') + ': the latest estimate / proposal is the contract';\n"
    "    return (await patchJob(pid, { contract: a4.amount, contractFrom: { kind: 'activated', file: a4.file, docId: s(a4.docId), estId: s(a4.estId), amount: a4.amount, at: e4.at, by: e4.by, movedAt: s(p.statusChangedAt), via: 'contractamt' }, contractLog: logOf(p).concat([e4]) }, 'Contract ' + money(a4.amount) + ' from ' + a4.file + ' (job moved to ' + s(p.status) + ')')) ? e4 : null;\n"
    "  }\n"
    "  if (o.act === 'estimate') {\n    var e3 = entry(p, 'estimate', o.est, { estValue: o.est.amount }, by);")
rep("if (pl.act === 'fill' || pl.act === 'green' || pl.act === 'estimate') {",
    "if (pl.act === 'fill' || pl.act === 'green' || pl.act === 'estimate' || pl.act === 'activate') {   /* + patch CAREADER */")
rep("while (i >= 0 && (L[i].undone || !/^(signed|signed-no-amount|used|estimate|backfill)$/.test(L[i].how))) i--;",
    "while (i >= 0 && (L[i].undone || !/^(signed|signed-no-amount|used|estimate|backfill|activated)$/.test(L[i].how))) i--;   /* + patch CAREADER */")
rep("if (!L[i].undone && /^(signed|signed-no-amount|used|estimate|backfill)$/.test(L[i].how)) return L[i]; } return null; }",
    "if (!L[i].undone && /^(signed|signed-no-amount|used|estimate|backfill|activated)$/.test(L[i].how)) return L[i]; } return null; }   /* + patch CAREADER */")

# ── the Projects list: the estimate in blue (not counted); "❓ check contract amount" says why on a tap ──
rep("""    kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));
    kids.push(e.jsx('div', { 'data-gc-ca-pre': '1', style: small, children: 'preliminary' }));
    var est = num(p.estValue) || (o.est && o.est.amount) || 0;
    if (est > 0) kids.push(e.jsx('div', { 'data-gc-ca-est': '1', style: { fontSize: 10, color: '#94a3b8' }, title: 'Estimate — not a contract until it is signed' + (p.estimateFrom && p.estimateFrom.file ? ' (' + p.estimateFrom.file + ')' : ''), children: 'Est. ' + ue(est) }));""",
    """    var est = num(p.estValue) || (o.est && o.est.amount) || 0;   /* patch CAREADER: the estimate in blue — not counted in any total */
    if (est > 0) kids.push(e.jsx('span', { 'data-gc-ca-v': '0', 'data-gc-ca-est': '1', style: { color: '#2563eb', fontWeight: 700 }, title: 'Estimate — not a contract until it is signed (or the job is moved to active); not counted in any total' + (p.estimateFrom && p.estimateFrom.file ? ' (' + p.estimateFrom.file + ')' : ''), children: 'Est. ' + ue(est) }));
    else kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));
    kids.push(e.jsx('div', { 'data-gc-ca-pre': '1', style: small, children: est > 0 ? 'preliminary — not counted' : 'preliminary' }));""")
rep("  if (o.unsure) kids.push(e.jsx('div', { 'data-gc-ca-unsure': '1', style: { fontSize: 10, color: '#b45309' }, title: s(o.unsure.file) + ': ' + s(o.unsure.why), children: '❓ check contract amount — open the file' }));",
    "  if (o.unsure) kids.push(e.jsxs('details', { 'data-gc-ca-unsure': '1', onClick: function(ev){ try { ev.stopPropagation(); } catch (x) {} }, style: { fontSize: 10, color: '#b45309' }, children: [   /* patch CAREADER: a tap says why (not only a hover title) */\n"
    "    e.jsx('summary', { style: { cursor: 'pointer' }, title: s(o.unsure.file) + ': ' + s(o.unsure.why), children: '❓ check contract amount — open the file' }),\n"
    "    e.jsx('div', { 'data-gc-ca-why': '1', style: { color: '#475569', fontSize: 10, lineHeight: '13px', whiteSpace: 'normal', maxWidth: 240, marginTop: 2 }, children: whyLine(o.unsure) }) ] }));")
rep("/* \"Contract $X (📄 signed Proposal.pdf) + CO#1 $Y + CO#2 $Z = $Total\" */",
    r'''/* patch CAREADER: why the amount could not be read, in the office's words */
var WHY = { 'no labelled total in the file': 'no total with a label (Contract Sum, Total …) was found in it',
  'no text in the file (a scan?)': 'it is a picture of the pages (a scan) and could not be read',
  'the words in the file could not be read': 'its words could not be read',
  'could not be fetched': 'the file could not be opened' };
function whyLine(u){ var w = s(u && u.why); return (s(u && u.file) || 'The signed paper') + ' — ' + (WHY[w] || w || 'its amount is not clear') + '. Open the file and type the contract amount on the job.'; }
/* "Contract $X (📄 signed Proposal.pdf) + CO#1 $Y + CO#2 $Z = $Total" */''')
rep("W._gcCAmt = { run: run,", "W._gcCAmt = { RV: RV, needRead: needRead, words: wordsNum, why: whyLine, run: run,   /* + patch CAREADER */")

assert '/*CAREADER*/' in body
open(path, 'w', encoding='utf-8').write(head + body + tail)
print('CAREADER ok')
