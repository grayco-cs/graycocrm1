#!/usr/bin/env python3
"""patch DOCTRUTH, part 1: signedrep-core.js (owner 12/28: "a signed document always takes away the unsigned and replaces it"). For papers that arrive after
SINCE (or when a person presses "Check these papers again"): every unsigned copy with exactly the same name (its .docx / .pdf doubles too) goes; another week,
number, revision or sub is another paper; signed by one side only takes nothing away; the signed file has to open first (o.opens). Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
F = os.path.join(R, 'signedrep-core.js'); t = t0 = open(F, encoding='utf-8', newline='').read()
def once(a, b, what):
    global n, t
    if b in t: return
    if t.count(a) != 1: sys.exit('DOCTRUTH_CORE: %s found %d times' % (what, t.count(a)))
    n += 1; t = t.replace(a, b)

once("""var NOT_SIGNED = /""", """/* ── patch DOCTRUTH: the exact name. Dates, weeks, numbers and revisions stay (another week is another paper); only the words that say "signed" / "unsigned",
   "by <who signed>", GrayCo, "(1)", copy / scan / draft / final and the extension come off ── */
var SINCE = '2026-12-29T11:00:00', LOOSE = { grayco: 1, signed: 1, executed: 1, countersigned: 1, unsigned: 1, unexecuted: 1, fully: 1, copy: 1, final: 1, draft: 1, scan: 1, scanned: 1, pdf: 1, docx: 1 };
var PERIOD = /\\b(?:we|week|weekly|payroll|wh ?347|pay ?app\\w*|application|invoice|inv|lien|waiver|period|no work|daily|report|time ?sheets?|statement|receipt)\\b/;
function p2(v){ v = String(+v); return v.length < 2 ? '0' + v : v; }
function ident(name){
  var ds = [], t = low(base(name)).replace(/\\.[a-z0-9]{2,5}$/i, '').replace(/\\(\\s*\\d+\\s*\\)/g, ' ').replace(/_/g, ' ');
  var day = function(y, m, d){ if (+y < 100) y = 2000 + +y; var k = 'd' + y + p2(m) + p2(d); ds.push(k); return ' ' + k + ' '; };
  t = t.replace(/\\b(20\\d{2})[-. \\/](\\d{1,2})[-. \\/](\\d{1,2})\\b/g, function(a, y, m, d){ return day(y, m, d); }).replace(/\\b(\\d{1,2})[-. \\/](\\d{1,2})[-. \\/](20\\d{2}|\\d{2})\\b/g, function(a, m, d, y){ return +m > 12 || +d > 31 ? a : day(y, m, d); })
    .replace(/\\b(20\\d{2})(0[1-9]|1[0-2])([0-2]\\d|3[01])\\b/g, function(a, y, m, d){ return day(y, m, d); })
    .replace(/[\\-–—.,;:()\\[\\]{}'"!?#&+]+/g, ' ').replace(/\\bgray\\s+co\\b/g, 'grayco').replace(/\\bcounter\\s+signed\\b/g, 'countersigned').replace(/\\b(un|not)\\s+signed\\b/g, 'unsigned').replace(/\\b(signed|executed)\\s+by\\b.*$/, '$1');
  var k = t.split(/\\s+/).filter(function(x){ return x && !LOOSE[x]; }).map(function(x){ return /^\\d+$/.test(x) ? String(+x) : x; }).join(' ');
  return { key: k, dates: ds.slice().sort().join(), period: PERIOD.test(k) };
}
/* two names that cannot be one paper: a paper of a week / a period / a number with another date */
function clash(a, b){ var x = ident(a), y = ident(b); return (x.period || y.period) && x.dates !== y.dates; }
function kindOf(d){ var k = low(d.docKind || (d.docRead && d.docRead.kind)); return /^(contract|proposal|estimate|purchase_order)$/.test(k) ? 'base' : /^(other|unsorted|no-file|scope|)$/.test(k) ? '' : k; }
function subOf(d){ return s(d.subId || d.subOnly); }
function twin(sg, d){ var a = ident(sg.name || sg.title), b = ident(d.name || d.title), k = kindOf(sg), q = kindOf(d); return !!a.key && a.key === b.key && !(k && q && k !== q) && !(subOf(sg) && subOf(d) && subOf(sg) !== subOf(d)); }
/* signed by one side only: the copy that is out for the other signature stays */
function oneSide(d){ return !!d && !isPortalSig(d) && (d.signedOneSide === true || /\\b(?:signed|executed)\\s+by\\s+(?:gray\\s?co|us)\\b|\\b(?:partly|partially|half|one side)\\s+signed\\b/i.test(base(d.name || d.title).replace(/_+/g, ' '))) && d.customerSigned !== true && d.signedCopy !== true; }
function payApp(d){ return low(d.docKind) === 'pay_app' || /\\bpay\\s*app|application\\s+(?:and certificate\\s+)?for\\s+payment/i.test(s(d.name).replace(/_+/g, ' ')); }
function isFresh(sg, o){ return (o && o.all === true) || s(sg.uploadedAt || sg.savedAt) >= s((o && o.since) || SINCE); }
var NOT_SIGNED = /""", 'exact name')
once("""function exempt(d){ return gone(d) || !!s(d.estimateId) || d.sentPdf === true || !!s(d.invId) ||""",
     """function exempt(d){ return gone(d) || !!s(d.estimateId) || d.sentPdf === true || (!!s(d.invId) && !payApp(d)) ||""", 'pay app')
once("""(estPdf(d) ? !estSigned(d) : !exempt(d) && !isSigned(d)) && d.signedTwinKeep !== true; }""",
     """(estPdf(d) ? !estSigned(d) : !exempt(d) && (!isSigned(d) || (oneSide(d) && !oneSide(sg)))) && d.signedTwinKeep !== true; }""", 'one side')
once("""    var pa = postedAt(d); return !at || !pa || pa <= at;                                /* a NEWER unsigned version stays */""",
     """    if (!estPdf(d) && clash(sg.name || sg.title, d.name || d.title)) return false;       /* patch DOCTRUTH: another week / date */
    var pa = postedAt(d); return !at || !pa || pa <= at || (isFresh(sg, opts) && twin(sg, d) && (sameLoad(sg, d) || !!ident(d.name).dates));   /* a NEWER unsigned version stays (not one of the same ZIP, or of the same week) */""", 'newer')
once("""/* → { action: 'replace' |""", """function sameLoad(a, b){ return (!!s(a.zipBatch) && s(a.zipBatch) === s(b.zipBatch)) || Math.abs((Date.parse(postedAt(a)) || 0) - (Date.parse(postedAt(b)) || 0)) < 6e5; }
/* → { action: 'replace' |""", 'same load')
once("""  var c = candidates(list, sg, opts);
  if (!c.list.length) return none;
""", """  if (oneSide(sg)) return none;
  var c = candidates(list, sg, opts), fr = isFresh(sg, opts);
  if (!c.list.length || (!fr && payApp(sg) && s(sg.invId))) return none;
  if (!c.linked && fr) {   /* patch DOCTRUTH: every copy with exactly this name; not certain = both stay */
    var ex = c.list.filter(function(d){ return twin(sg, d); });
    if (ex.length) return { action: 'replace', targets: ex, choices: [], linked: false, exact: true };
    if (kindOf(sg) && c.list.some(function(d){ return kindOf(d) && kindOf(d) !== kindOf(sg); })) return none;
    if (c.list.length > 1 && s(sg.source) === 'zip-import') return none;
  }
""", 'exact twins')
once("""      if (done(sg) || skip(sg)) return;
      var p = plan(list, sg, opts);
""", """      if (skip(sg) || (done(sg) && !isFresh(sg, opts))) return;
      if (opts.only && !opts.only(sg)) return;
      var p = plan(list, sg, opts); if (done(sg) && !p.exact) return;
      if (p.action === 'replace' && opts.opens && !opts.opens(sg)) { wait.push(sg); return; }   /* patch DOCTRUTH: the signed file must open first */
""", 'sweep')
once("""  var changed = {}, replaced = [], ask = [];
""", """  var changed = {}, replaced = [], ask = [], wait = [];
""", 'wait')
once("""  return { list: list, changed: changed, replaced: replaced, ask: ask };
""", """  return { list: list, changed: changed, replaced: replaced, ask: ask, wait: wait };
""", 'wait out')
once("""return { V: 1, norm: norm,""", """return { V: 2, SINCE: SINCE, ident: ident, oneSide: oneSide, norm: norm,""", 'exports')
once("""noSent(norm(d.name || d.title)) !== noSent(k) : norm(d.name || d.title) !== k)) return false;
""", """noSent(norm(d.name || d.title)) !== noSent(k) : norm(d.name || d.title) !== k && !(isFresh(sg, opts) && twin(sg, d)))) return false;
    if (subOf(d) && subOf(sg) && subOf(d) !== subOf(sg)) return false;   /* patch DOCTRUTH: another sub's paper */
""", 'name or exact name')
if t != t0: open(F, 'w', encoding='utf-8', newline='').write(t); print('DOCTRUTH_CORE: %d changes' % n)
else: print('DOCTRUTH_CORE: already patched')
# docsuper-core.js: "older version" never means another week / date of a paper that comes every week or month (certified payroll, pay app, invoice, waiver, report)
F2 = os.path.join(R, 'docsuper-core.js'); u = u0 = open(F2, encoding='utf-8', newline='').read()
A = """/* items: [{ id, pid, name, path, mtime, order, signed, existing }]"""
B = """/* patch DOCTRUTH (owner 12/28: every week's payroll is its own paper): a paper of a week, a period or a day is another paper than the one with another date */
var PERIOD = /\\b(?:we|week|weekly|payroll|wh ?347|pay ?app\\w*|application|invoice|inv|lien|waiver|period|no work|daily|time ?sheets?|statement|receipt)\\b/;
function otherPeriod(a, b){ var x = low(stem(a)).replace(/[_\\-]+/g, ' '), y = low(stem(b)).replace(/[_\\-]+/g, ' '); return (PERIOD.test(x) || PERIOD.test(y)) && !supInfo(a).sup && !supInfo(b).sup && nameDate(a) !== nameDate(b); }
""" + A
C1 = "if (L[i].pid === L[j].pid && ("; C2 = "if (L[i].pid === L[j].pid && !otherPeriod(L[i].x.name, L[j].x.name) && ("
if 'function otherPeriod' not in u:
    assert u.count(A) == 1 and u.count(C1) == 1
    u = u.replace(A, B).replace(C1, C2)
    assert u.count('plan: plan') == 1; u = u.replace('plan: plan', 'plan: plan, otherPeriod: otherPeriod')
if u != u0: open(F2, 'w', encoding='utf-8', newline='').write(u); print('DOCTRUTH_CORE docsuper: patched')
else: print('DOCTRUTH_CORE docsuper: already patched')
