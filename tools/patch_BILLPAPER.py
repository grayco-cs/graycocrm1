#!/usr/bin/env python3
"""patch BILLPAPER (12/28): somebody hangs a paper on a bill while somebody else records a payment on it: the newer whole copy won and the paper's link was gone from the bill for good.
Now both copies' papers stay (onesource-core.js join, used by every page and the server). A paper taken off again ("Undo") carries a mark and never comes back.
A cost (expense) edited by two people at once is joined field by field like a lead is: a receipt added here, the category changed there: both stay (index.html, the SWAPBACK join).
onesource-core.js, index.html, tools/docunify_block.html. Idempotent. usage: python3 tools/patch_BILLPAPER.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch BILLPAPER' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_BILLPAPER: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched BILLPAPER')
go('onesource-core.js', [
 ("function joinInv(win, other){\n", """/* patch BILLPAPER: the papers hung on a bill (files): both copies' stay; one that was taken off (filesOff, or an undone docLinks line) does not come back from an older copy */
function paperKey(f){ return typeof f === 'string' ? f : s(f && (f.ref || f.id || f.sha || f.hash || f.url || f.name)); }
function papersOff(r){ var o = {}; arr(r.filesOff).forEach(function(x){ var k = s(x && x.ref), a = s(x && x.at); if (k && a > s(o[k])) o[k] = a; }); arr(r.docLinks).forEach(function(x){ var k = s(x && x.ref), a = s(x && x.undoneAt); if (k && a > s(o[k])) o[k] = a; }); return o; }
function joinPapers(win, other){
  var oF = arr(other.files), oX = arr(other.filesOff); if (!oF.length && !oX.length) return win;
  var a = papersOff(win), b = papersOff(other), at = function(k){ return s(a[k]) > s(b[k]) ? s(a[k]) : s(b[k]); }, wF = arr(win.files), have = {}, wX = arr(win.filesOff), hx = {}; wF.forEach(function(f){ have[paperKey(f)] = 1; }); wX.forEach(function(x){ hx[s(x.ref)] = 1; });
  var keep = wF.filter(function(f){ var k = paperKey(f), t = b[k]; return !t || s(a[k]) >= t || s(f && f.at) > t; });   /* taken off in the other copy, and this one does not know it */
  var add = oF.filter(function(f){ var k = paperKey(f), t = at(k); return k && !have[k] && (!t || s(b[k]) === t || s(f && f.at) > t); }), x = oX.filter(function(z){ return z && !hx[s(z.ref)]; });
  if (!add.length && !x.length && keep.length === wF.length) return win;
  var o = Object.assign({}, win, { files: keep.concat(add) }); if (x.length) o.filesOff = wX.concat(x);
  if (add.length && !s(win.fileData) && s(other.fileData) && !at(s(other.fileData))) { o.fileData = other.fileData; o.fileName = other.fileName; }
  var t = stampAfter(stampOf(win), stampOf(other)); if (t) o.updatedAt = t; return o;
}
function joinInv(win, other){
"""),
 ("  win = joinHist(win, other);   /* patch PAYKEEP */\n", "  win = joinPapers(joinHist(win, other), other);   /* patch PAYKEEP, BILLPAPER */\n"),
 ("  lostPay: lostPay,", "  papers: joinPapers, lostPay: lostPay,")])
UN = ("    if (!S.linkHad) n.files = arr(n.files).filter(function(f){ return !f.fromDoc || !host.__ref || s(f.ref) !== host.__ref; });", "    if (!S.linkHad) { n.files = arr(n.files).filter(function(f){ return !f.fromDoc || !host.__ref || s(f.ref) !== host.__ref; }); if (host.__ref) n.filesOff = arr(n.filesOff).concat([{ ref: host.__ref, at: at }]); }   /* patch BILLPAPER */\n   ")
go('tools/docunify_block.html', [UN])
go('index.html', [UN,
 ("if (r.prevFiles != null) ch.files = arr(x.files).slice(0, r.prevFiles);", "if (r.prevFiles != null) { ch.files = arr(x.files).slice(0, r.prevFiles); ch.filesOff = arr(x.filesOff).concat(arr(x.files).slice(r.prevFiles).map(function(f){ return { ref: s(f && f.ref), at: new Date().toISOString() }; }));   /* patch BILLPAPER */ }"),
 ("var _gcsvBase = {}, _gcsv3Keys = { leads: 1, customers: 1, schedule: 1, subs: 1, vendors: 1 };", "var _gcsvBase = {}, _gcsv3Keys = { leads: 1, customers: 1, schedule: 1, subs: 1, vendors: 1, expenses: 1 /* patch BILLPAPER: a receipt added here, the category changed there */ };")])
