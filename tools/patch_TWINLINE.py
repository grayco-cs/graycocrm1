#!/usr/bin/env python3
"""Idempotent patch TWINLINE (12/25): one sub bill, one line that counts on the accounting register.
A computer that posts to accounting before its register has loaded adds SUB_<bill> beside the line <bill>. The two have different days (received / paid),
so the "same money" rule, which asks for the same day, left both counting: a $1,500 bill read $3,000. And with both there, a corrected check number was
refused as "a second row".
1. lines of the same bill (SUB_x / SUPPLIER_x / x), same amount and direction, count once whatever their days; nothing is deleted (_dupOf, as before);
2. a change to a bill's own line is a change, never a second row;
3. Payment details writes onto the line that counts (also when it is the SUB_ one).
Usage: python3 tools/patch_TWINLINE.py [repo dir]"""
import os, sys
root = sys.argv[1] if len(sys.argv) > 1 else '.'; did = 0
def fix(f, pairs):
    global did
    p = os.path.join(root, f); t = t0 = open(p, encoding='utf-8', newline='').read()
    for mark, a, b in pairs:
        if mark in t: continue
        assert t.count(a) == 1, (f, t.count(a), a[:90]); t = t.replace(a, b)
    if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t); did += 1
PD = [('/* patch TWINLINE: the line that counts */',
  "cur = R.filter(function(x){ return x && String(x.srcInvId) === k; })[0] || null; return !!cur; });",
  "cur = R.filter(function(x){ return x && String(x.srcInvId) === k && !x._dupOf; })[0] || null; return !!cur; });   /* patch TWINLINE: the line that counts */"),
 ('/* patch TWINLINE: onto it */',
  "if (r.pid) { if (full) reg(regRow(y, true, d, cl));",
  "if (r.pid) { if (full) reg(Object.assign(regRow(y, true, d, cl), cur && String(cur.srcInvId) === 'SUB_' + r.id ? { srcInvId: cur.srcInvId } : null));   /* patch TWINLINE: onto it */")]
fix('tools/paydetail_tail.js', PD)
fix('index.html', PD + [
 ('/* patch TWINLINE: the same bill */',
  "  for(var m=0;m<out.length;m++){\n    var r2=out[m]; if(!r2) continue;\n    if(dup[m]!==undefined){",
  """  /* patch TWINLINE: the same bill */ /* its lines (SUB_x and x) are one movement of money on whatever day each was written */
  var bills={};
  for(var q=0;q<out.length;q++){ var rq=out[q]; if(!rq||dup[q]!==undefined||!rq.srcInvId||!idOf(rq)||!amt(rq)) continue;
    var bk=[String(rq.srcInvId).replace(/^(SUB_|SUPPLIER_)/,''), amt(rq), inc(rq)?'in':'out'].join('|'); (bills[bk]=bills[bk]||[]).push(q); }
  Object.keys(bills).forEach(function(k){
    var c=bills[k]; if(c.length<2) return;
    var keep=c[0]; c.forEach(function(ci){ if(score(out[ci])>score(out[keep])) keep=ci; });
    c.forEach(function(ci){ if(ci===keep) return; dup[ci]=idOf(out[keep]); Object.keys(dup).forEach(function(o){ if(dup[o]===idOf(out[ci])) dup[o]=idOf(out[keep]); });
      reasons.push({id:idOf(out[ci]), amount:(amt(out[ci])/100).toFixed(2), date:date(out[ci]), desc:(out[ci].desc||'').slice(0,40), payee:out[ci].payee||out[ci].vendor||'', keptRow:idOf(out[keep]), keptDesc:(out[keep].desc||'').slice(0,40)}); });
  });
  for(var m=0;m<out.length;m++){
    var r2=out[m]; if(!r2) continue;
    if(dup[m]!==undefined){"""),
 ('/* patch TWINLINE: its own line */',
  "            if(_twin){\n              var _paidNow",
  "            if(_twin && !(low(exp.status)==='paid' && rows.some(function(r){ return r && r.srcInvId===exp.srcInvId && !r._dupOf; }))){   /* patch TWINLINE: its own line */\n              var _paidNow")])
print('patched' if did else 'already patched')
