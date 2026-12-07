#!/usr/bin/env python3
"""Idempotent patch APPRLAG (owner 12/7, iPhone: the phone "My Approvals" screen "lags a lot here").

Measured on the offline harness (admin on an iPhone, made-up office-size data: 450 jobs, 160 subs, 1,200 invoices,
700 sub-approval rows with 48 waiting, 25 ZIP imports), Chrome's CPU profile + long-animation-frame entries:

 1. FIELDSIMPLE's page watcher (a MutationObserver on the whole page) redraws the admin's Field Home "🚗 Drive mode" box
    on every change anywhere on the page, also while My Approvals covers it. Its "☑ To-dos N due now" number asked
    window._gcTD2.state(), which FORCES a full To-Do rebuild (every job's costs, the QuickBooks fact checks, the
    approval set …): 200-750 ms per redraw, several a second while My Approvals draws, decorates and repaints.
    -> the number is read from _gcTD2.counts() (the To-Do's own cached state: rebuilt when its data changes, at most
       every 8 s while nothing shows the To-Do). The ☑ To-dos sheet itself still asks for the fresh list.
 2. (more steps below, each marked /* APPRLAG */)

Every edit is made in index.html AND in its source copy under tools/ (word for word), each anchor asserted once.
Usage: python3 tools/patch_APPRLAG.py [index.html]
"""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
HERE = os.path.dirname(os.path.abspath(__file__))
MARK = '/* APPRLAG */'

src = open(path, encoding='utf-8').read()
if 'APPRLAG: the To-Do number from its cached state' in src:
    print('already patched'); sys.exit(0)

FILES = {}
def tool(name):
    p = os.path.join(HERE, name)
    if p not in FILES: FILES[p] = open(p, encoding='utf-8').read()
    return p

def once(old, new, label, copy=None):
    """replace old by new exactly once in index.html (and in the tools/ copy when given)"""
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1 in index.html', label, n)
    src = src.replace(old, new)
    if copy:
        p = tool(copy); m = FILES[p].count(old)
        assert m == 1, ('anchor count != 1 in ' + copy, label, m)
        FILES[p] = FILES[p].replace(old, new)

# ── 1. FIELDSIMPLE: the Drive-mode box reads the To-Do's cached counts (no forced rebuild per page change) ──
once("  var st = tdState(), tdn = st && st.counts ? (st.counts.over || 0) + (st.counts.today || 0) : 0, ldn = leadsOf().length;\n",
     "  var tc = tdCounts(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0, ldn = leadsOf().length;   " + MARK + "\n",
     'fieldsimple driveHtml', 'fieldsimple.js')
once("function tdState(){ var T = W._gcTD2; if (!T || typeof T.state !== 'function') return null; try { return T.state(); } catch (e) { warn(e); return null; } }\n",
     "function tdState(){ var T = W._gcTD2; if (!T || typeof T.state !== 'function') return null; try { return T.state(); } catch (e) { warn(e); return null; } }\n"
     "/* APPRLAG: the To-Do number from its cached state — tdState() rebuilds the whole To-Do (200-750 ms on a phone) and the Drive-mode box\n"
     "   is drawn again on every change on the page (My Approvals open over it: several times a second) */\n"
     "function tdCounts(){ var T = W._gcTD2; if (!T) return null; if (typeof T.counts !== 'function') { var st = tdState(); return st && st.counts; } try { return T.counts(); } catch (e) { warn(e); return null; } }\n",
     'fieldsimple tdCounts', 'fieldsimple.js')

# ── 2. patch J's sync collapse of the invoice list: the twin search looked at every kept invoice for every invoice (O(n²):
#       1,200 invoices → 2-3 s frozen after each approve / deny while the merged list came back). A twin always has the same
#       amount (sameInvoice: within 1 cent, and the same id is excluded), so only the kept invoices with that amount ±1 cent
#       are looked at, in the same order — the same twin is found. ──
once("  var rows=list.filter(function(r){ return r && typeof r==='object'; });\n  rows.forEach(function(r){\n    if(r.id && folded(kl, String(kl==='gcAcctRegister'?(r._id||r.id):r.id))){ dropped.push({r:r, keep:null, why:'folded'}); return; }\n",
     "  var rows=list.filter(function(r){ return r && typeof r==='object'; });\n"
     "  /* APPRLAG: the kept invoices by amount in cents (index in out) — a twin is within 1 cent (sameInvoice), so only those are looked at */\n"
     "  var apB={}, apAdd=function(i){ var c=cents(amtOf(out[i])); (apB[c]||(apB[c]=[])).push(i); }, apDel=function(i, x){ var l=apB[cents(amtOf(x))], j=l?l.indexOf(i):-1; if(j>=0) l.splice(j, 1); };\n"
     "  var apFind=function(r, f){ var c=cents(amtOf(r)), ix=[].concat(apB[c-1]||[], apB[c]||[], apB[c+1]||[]).sort(function(a, b){ return a-b; }); for(var k=0;k<ix.length;k++){ if(f(out[ix[k]])) return out[ix[k]]; } return undefined; };\n"
     "  rows.forEach(function(r){\n    if(r.id && folded(kl, String(kl==='gcAcctRegister'?(r._id||r.id):r.id))){ dropped.push({r:r, keep:null, why:'folded'}); return; }\n",
     'collapse index')
once("      if((isClientLike(r)||isSubInv(r)) && !deadAS(r)) twin=out.find(function(x){ return x.id!==r.id && !deadAS(x) && (isClientLike(x)||isSubInv(x)) && sameInvoice(x, r) && (invNo(x)&&invNo(r) ? true : (s(x.desc)===s(r.desc))); });\n",
     "      if((isClientLike(r)||isSubInv(r)) && !deadAS(r)) twin=apFind(r, function(x){ return x.id!==r.id && !deadAS(x) && (isClientLike(x)||isSubInv(x)) && sameInvoice(x, r) && (invNo(x)&&invNo(r) ? true : (s(x.desc)===s(r.desc))); });   " + MARK + "\n",
     'collapse twin')
once("    if(!twin){ out.push(r); return; }\n    var keep=oldest(twin, r), gone=keep===twin?r:twin;\n    absorb(keep, gone);\n    if(keep!==twin){ out[out.indexOf(twin)]=keep; }\n",
     "    if(!twin){ out.push(r); if(kl==='invs') apAdd(out.length-1); return; }   " + MARK + "\n    var keep=oldest(twin, r), gone=keep===twin?r:twin;\n    absorb(keep, gone);\n"
     "    if(keep!==twin){ var ti=out.indexOf(twin); if(kl==='invs') apDel(ti, twin); out[ti]=keep; if(kl==='invs') apAdd(ti); }   " + MARK + "\n",
     'collapse keep')

# ── 3. ZIPIMPORT: the "📦 Files from a ZIP need a job" approvals were found by parsing the whole import log (every import, every
#       file) on every count of the approval set (the badge, the summary line, My Approvals' 1-second look): read again only
#       when the stored log changes. openPlace and the rest still read their own fresh copy. ──
once("function items(){ if (!officeOrAdmin()) return []; return pendingBatches().map(function(b){ return { id: 'zipimp_' + b.id, b: b }; }); }\n",
     "var ITM = { raw: null, l: [] };   /* APPRLAG: the waiting imports, worked out again only when the stored log changes */\n"
     "function items(){ if (!officeOrAdmin()) return []; var raw = null; try { raw = localStorage.getItem(LS); } catch (e) {} if (raw === null || raw !== ITM.raw) ITM = { raw: raw, l: pendingBatches().map(function(b){ return { id: 'zipimp_' + b.id, b: b }; }) }; return ITM.l.slice(); }\n",
     'zipimport items', 'zipimport_tail.js')

# ── 4. ENVDOCS / compliance: "which jobs are environmental" built the whole rules context (a deep copy of the rules) once PER JOB —
#       450 jobs → ~0.8 s each sweep; now once per list. ──
once("function envJobs(all){ return projects().filter(function(p){ return p && p.id && (all ? !p.deleted : activeJob(p)) && isOn(p); }); }\n",
     "function envJobs(all){ var c0 = null; return projects().filter(function(p){ if (!(p && p.id && (all ? !p.deleted : activeJob(p)))) return false; try { return !p.deleted && CORE.isOn(p, c0 || (c0 = ctx())); } catch (e) { return false; } }); }   " + MARK + "\n",
     'envJobs ctx once')

# ── 5. patch J's duplicate check (the automatic fold, 25 s after opening and every 3 minutes; the Accounting extras): each list was
#       grouped by comparing every row with every later row (O(n²): ~5.7 s frozen on 1,200 invoices). Each rule only ever matches
#       rows that share something exact (the amount in cents ±1 or the id, the QuickBooks number, the job, the source line), so
#       only those rows are compared — in the same order, giving the same groups. ──
once("function groupBy(rows, same){\n  var groups=[], used={};\n  for(var i=0;i<rows.length;i++){\n    if(used[i]) continue; var g=[rows[i]];\n    for(var j=i+1;j<rows.length;j++){ if(used[j]) continue; if(g.some(function(x){ return same(x, rows[j]); })){ g.push(rows[j]); used[j]=1; } }\n    if(g.length>1) groups.push(g);\n  }\n  return groups;\n}\n",
     "function groupBy(rows, same, kf){\n  if(typeof kf==='function') return groupByK(rows, same, kf);   " + MARK + "\n  var groups=[], used={};\n  for(var i=0;i<rows.length;i++){\n    if(used[i]) continue; var g=[rows[i]];\n    for(var j=i+1;j<rows.length;j++){ if(used[j]) continue; if(g.some(function(x){ return same(x, rows[j]); })){ g.push(rows[j]); used[j]=1; } }\n    if(g.length>1) groups.push(g);\n  }\n  return groups;\n}\n"
     "/* APPRLAG: the same grouping, comparing only the rows a rule can match. kf(r) = { idx: the keys r is filed under, probe: the keys\n"
     "   where every row r can match is filed }. The later rows are taken in their order, as above (a row passed over is not looked at\n"
     "   again), so the groups and their order are the same. */\n"
     "function groupByK(rows, same, kf){\n"
     "  var B=new Map(), K=rows.map(function(r, i){ var k=kf(r); k.idx.forEach(function(x){ var l=B.get(x); if(l) l.push(i); else B.set(x, [i]); }); return k; });\n"
     "  var groups=[], used={};\n"
     "  for(var i=0;i<rows.length;i++){\n"
     "    if(used[i]) continue; var g=[rows[i]], pend=[], seen={}, ptr=i; seen[i]=1;\n"
     "    var probe=function(m){ K[m].probe.forEach(function(x){ var l=B.get(x); if(!l) return; for(var q=0;q<l.length;q++){ var j=l[q]; if(j>ptr && !seen[j]){ seen[j]=1; pend.push(j); } } }); pend.sort(function(a, b){ return a-b; }); };\n"
     "    probe(i);\n"
     "    while(pend.length){ var j=pend.shift(); ptr=j; if(used[j]) continue; if(g.some(function(x){ return same(x, rows[j]); })){ g.push(rows[j]); used[j]=1; probe(j); } }\n"
     "    if(g.length>1) groups.push(g);\n"
     "  }\n"
     "  return groups;\n"
     "}\n"
     "var GK={\n"
     "  inv:function(r){ var c=cents(amtOf(r)), id='id:'+s(r.id); return { idx:['c:'+c, id], probe:['c:'+(c-1), 'c:'+c, 'c:'+(c+1), id] }; },   /* sameInvoice: the same id, or amounts within 1 cent */\n"
     "  num:function(r){ var k='n:'+invNo(r); return { idx:[k], probe:[k] }; },\n"
     "  pid:function(r){ var k='p:'+s(r.pid); return { idx:[k], probe:[k] }; },\n"
     "  amt:function(r){ var k='c:'+cents(amtOf(r)); return { idx:[k], probe:[k] }; },\n"
     "  cost:function(r){ var ia=s(r.id||r._id), c='c:'+cents(amtOf(r)), p=[c, 'id:'+ia, 'id:EXP-MIG-'+ia]; if(ia.indexOf('EXP-MIG-')===0) p.push('id:'+ia.slice(8)); return { idx:[c, 'id:'+ia], probe:p }; },   /* sameCost: the id (or its EXP-MIG- copy), or the same cents */\n"
     "  src:function(r){ var k='s:'+s(r.srcInvId); return { idx:[k], probe:[k] }; }\n"
     "};\n",
     'groupBy keyed')
for old, key in [
    ("  groupBy(clients, function(a,b){ return sameInvoice(a,b); }).forEach(", 'inv'),
    ("  groupBy(clients.filter(function(r){ return invNo(r); }), function(a,b){ return invNo(a)===invNo(b) && sameParty(party(a),party(b)) && !sameInvoice(a,b); }).forEach(", 'num'),
    ("  groupBy(clients.filter(function(r){ return !invNo(r) && low(r.type)!=='client-review'; }), function(a,b){ return !sameInvoice(a,b) && sameParty(party(a),party(b)) && Math.abs(cents(amtOf(a))-cents(amtOf(b)))<=100 && s(a.pid)===s(b.pid) && Math.abs((new Date(invDay(a)||0))-(new Date(invDay(b)||0)))<=40*864e5; }).forEach(", 'pid'),
    ("  groupBy(subsI, function(a,b){ return sameInvoice(a,b); }).forEach(", 'inv'),
    ("  groupBy(costs, sameCost).forEach(", 'cost'),
    ("  groupBy(costs.filter(function(r){ return !handEntered(r); }), function(a,b){ return !sameCost(a,b) && a.pid===b.pid && a.pid && cents(amtOf(a))===cents(amtOf(b)) && ymd(a.date)===ymd(b.date) && !partyOk(party(a),party(b)); }).forEach(", 'amt'),
    ("  groupBy(pays, function(a,b){ return cents(amtOf(a))===cents(amtOf(b)) && s(a.pid)===s(b.pid) && ymd(a.date)===ymd(b.date) && partyOk(party(a),party(b)); }).forEach(", 'amt'),
    ("  groupBy(reg.filter(function(r){ return r.srcInvId && !r._dupOf; }), function(a,b){ return s(a.srcInvId)===s(b.srcInvId) && cents(amtOf(a))===cents(amtOf(b)) && !!a.isIncome===!!b.isIncome; }).forEach(", 'src')]:
    assert old.endswith(').forEach(')
    once(old, old[:-len(').forEach(')] + ', GK.' + key + ').forEach(', 'groupBy call ' + key)

# ── 6. patch J's "each client invoice once" (window._gcCountInvs): the To-Do's job costs ask it once PER JOB with the whole invoice
#       list (450 jobs × 1,200 invoices, ~1.5-2.5 s of every To-Do rebuild). Within one run of code (until the next microtask) the
#       same list gives the same answer: it is worked out once and handed out as a copy. ──
once("window._gcCountInvs = function(list){\n  var out=[], seen={};\n",
     "var CIM=null;   " + MARK + "\n"
     "window._gcCountInvs = function(list){\n"
     "  /* APPRLAG: the same list (same array, same length, same fold list) in the same run of code → the answer already worked out */\n"
     "  var fl=foldCache?foldCache.length:-1;\n"
     "  if(CIM && list && CIM.l===list && CIM.n===list.length && CIM.f===foldCache && CIM.fl===fl) return CIM.out.slice();\n"
     "  var res=countInvs(list);\n"
     "  if(Array.isArray(list)){ if(!CIM) Promise.resolve().then(function(){ CIM=null; }); CIM={ l:list, n:list.length, f:foldCache, fl:fl, out:res }; }\n"
     "  return res.slice();\n"
     "};\n"
     "function countInvs(list){\n  var out=[], seen={};\n",
     'countInvs memo')
once("    var k=invKey(r); if(seen[k]) return; seen[k]=1; out.push(r);\n  });\n  return out;\n};\nwindow._gcInvIdKey = invKey;\n",
     "    var k=invKey(r); if(seen[k]) return; seen[k]=1; out.push(r);\n  });\n  return out;\n}\nwindow._gcInvIdKey = invKey;\n",
     'countInvs end')

# ── 7. LUMPSUM pay terms: the vendor / sub of a bill was found by normalizing the name of every vendor and sub, for every bill, twice
#       (terms + pay date): ~2 s of the To-Do / sub-terms stamping on 700 sub bills. The names are normalized once (again when
#       either list changes, or after 2 s) — the first vendor, then sub, with that name, as before. ──
once("function vendorRec(name){\n  var k = L() ? L().normParty(name) : low(name); if (!k) return null;\n  var pool = arr(crm().vendors).concat(arr(crm().subs));\n",
     "var VRX = { m: null };   " + MARK + "\n"
     "function vendorRec(name){\n  var k = L() ? L().normParty(name) : low(name); if (!k) return null;\n"
     "  var C0 = crm(), LL = L(), cv = C0.vendors, cs = C0.subs;\n"
     "  if (LL) {   /* APPRLAG: one index of the normalized names */\n"
     "    if (!VRX.m || VRX.v !== cv || VRX.s !== cs || VRX.vn !== (cv ? cv.length : -1) || VRX.sn !== (cs ? cs.length : -1) || VRX.L !== LL || Date.now() - VRX.at > 2000) {\n"
     "      var m = new Map(); arr(cv).concat(arr(cs)).forEach(function(v){ var n = LL.normParty(v.name || v.company); if (!m.has(n)) m.set(n, v); });\n"
     "      VRX = { m: m, v: cv, s: cs, vn: cv ? cv.length : -1, sn: cs ? cs.length : -1, L: LL, at: Date.now() };\n"
     "    }\n"
     "    return VRX.m.get(k) || null;\n"
     "  }\n"
     "  var pool = arr(crm().vendors).concat(arr(crm().subs));\n",
     'vendorRec index')

# ── 8. ROLEAPPS: the Field Home's top (the PM / admin dashboard: tiles, counts, money, approvals rows — 200-600 ms on a phone) is
#       built again 0.9 s after every tap (a tap counts as "something may have changed"), also while a full-screen page (My
#       Approvals, Job info …) covers it: each ✓ Approve / ✕ Deny or scroll tap on My Approvals froze the phone right after.
#       While a page covers the Home it is left as it is; it is built again once the page is closed (its key has changed). ──
once("    var _fk = flKey(a, el); if (top && _fk === FLK.k && Date.now() - FLK.at < 10000) { FLK.skip++; return; }   /* FIELDSIMPLE2: nothing changed */\n",
     "    var _fk = flKey(a, el); if (top && _fk === FLK.k && Date.now() - FLK.at < 10000) { FLK.skip++; return; }   /* FIELDSIMPLE2: nothing changed */\n"
     "    if (top && flCovered()) { FLK.skip++; return; }   " + MARK + " /* a full-screen page is over the Home: not built under it */\n",
     'fieldInject covered')
once("function flKey(a, el){",
     "/* APPRLAG: a phone app page (PHONEUI's full-screen white page: My Approvals, Job info …) is shown over the Field Home */\n"
     "function flCovered(){ try { var L = D.querySelectorAll('body > .gc-pu-page'); for (var i = 0; i < L.length; i++) { if (L[i].style.display !== 'none' && W.getComputedStyle(L[i]).display !== 'none') return true; } } catch (e) {} return false; }   /* the style only: no layout is forced */\n"
     "function flKey(a, el){",
     'flCovered')

# ── 9. QBFACT's To-Do filter: each To-Do item looked its record up by a walk through every invoice and expense, and its payee by
#       normalizing every vendor and sub name (≈0.8 s of a To-Do rebuild). Within one run of code the lists are indexed once
#       (first record with that id / every record with that name, in list order, as before). ──
once("function invById(id){ id = s(id); if (!id) return null; var l = invs(); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === id) return l[i]; return null; }\n"
     "function expById(id){ id = s(id); if (!id) return null; var l = exps(); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === id) return l[i]; return null; }\n",
     "/* APPRLAG: the lists indexed once per run of code (until the next microtask) — the same list → the same first match */\n"
     "var QX = null;\n"
     "function qx(){ if (!QX) { QX = {}; Promise.resolve().then(function(){ QX = null; }); } return QX; }\n"
     "function byId(l, k){ var X = qx(), c = X[k]; if (!c || c.l !== l || c.n !== l.length) { var m = new Map(); for (var i = 0; i < l.length; i++) { var x = l[i], d = x && s(x.id); if (d && !m.has(d)) m.set(d, x); } c = X[k] = { l: l, n: l.length, m: m }; } return c.m; }\n"
     "function invById(id){ id = s(id); if (!id) return null; return byId(invs(), 'inv').get(id) || null; }\n"
     "function expById(id){ id = s(id); if (!id) return null; return byId(exps(), 'exp').get(id) || null; }\n",
     'qbfact byId', 'qbfact_tail.js')
once("  var l = arr(crm().vendors).concat(arr(crm().subs)).filter(function(v){ return v && nk(v.name || v.company) === n; });\n",
     "  var X = qx(), cv = crm().vendors, cs = crm().subs, P = X.party;   " + MARK + "\n"
     "  if (!P || P.v !== cv || P.s !== cs || P.vn !== arr(cv).length || P.sn !== arr(cs).length) { var m = new Map(); arr(cv).concat(arr(cs)).forEach(function(v){ if (!v) return; var k = nk(v.name || v.company), a = m.get(k); if (a) a.push(v); else m.set(k, [v]); }); P = X.party = { v: cv, s: cs, vn: arr(cv).length, sn: arr(cs).length, m: m }; }\n"
     "  var l = P.m.get(n) || [];\n",
     'qbfact party', 'qbfact_tail.js')

# ── 10. FIELDSIMPLE: the admin's Home extras (🚗 Drive mode, ☰ More groups) are not redrawn while a full-screen page covers the
#        Home (My Approvals …): the Drive-mode box asks the To-Do for its count, which can mean a whole To-Do rebuild. ──
once("function adminHome(){\n  var wrap = D.querySelector('#_gcJobPick.gc-fh .fh-wrap'); if (!wrap) return;\n",
     "function adminHome(){\n  var wrap = D.querySelector('#_gcJobPick.gc-fh .fh-wrap'); if (!wrap) return;\n"
     "  if (wrap.querySelector(':scope > .gc-fs-drive') && covered()) return;   /* APPRLAG: a full-screen page is over the Home — drawn again when it closes */\n",
     'fieldsimple adminHome covered', 'fieldsimple.js')
once("function tdCounts(){",
     "function covered(){ try { var L = D.querySelectorAll('body > .gc-pu-page'); for (var i = 0; i < L.length; i++) { if (L[i].style.display !== 'none' && W.getComputedStyle(L[i]).display !== 'none') return true; } } catch (e) {} return false; }   /* the style only: no layout is forced */\n"
     "function tdCounts(){",
     'fieldsimple covered()', 'fieldsimple.js')

# ── 11. FIELDSIMPLE: "is this a phone" read the window's width each time (several times per redraw, after every change on the page):
#        reading it right after a change makes the browser lay the whole page out there and then (≈300 ms with My Approvals
#        open). The width is read once and again after a resize / turn (as PHONEUI does). ──
PM_ROLE = "function pmRole(){ var r = role(); return /project\\s*manager|\\bapm\\b|assistant\\s*p/i.test(r) && !/admin|owner|office/i.test(r); }\n"
once(PM_ROLE + "function phone(){ var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }\n",
     PM_ROLE + "var VWC = 0;   /* APPRLAG: the window's width, read once and again after a resize / turn (reading it after a change lays the page out) */\n"
     "W.addEventListener('resize', function(){ VWC = 0; }); W.addEventListener('orientationchange', function(){ VWC = 0; });\n"
     "function phone(){ if (!VWC) VWC = W.innerWidth || 0; var w = Math.min(VWC || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }\n",
     'fieldsimple phone width', 'fieldsimple.js')

# ── 12. My Approvals: ✓ Approve / ✕ Deny on a sub invoice ran the whole decision (the pay check, the invoice, the queue, the cloud
#        hand-off, ~300 ms on a phone) and the redraw in the tap itself, so nothing on screen moved until all of it was done (and
#        whatever else was waiting ran first). Now the card answers at once (dimmed, not tappable twice), the decision and the
#        redraw follow right after that frame is drawn, and the ✅ badge / summary are told at once (gc-approvals-changed). The
#        same decision, the same note prompts, the same redraw. ──
once("  window._gcOpenPmApprovals = function(){\n",
     "  /* APPRLAG: the tapped card answers at once; the decision runs right after that frame is on screen */\n"
     "  function apAct(row, f){\n"
     "    try{ row.style.opacity='0.45'; row.style.pointerEvents='none'; row.setAttribute('aria-busy','true'); }catch(e){}\n"
     "    var NST=window.__GC_NATIVE_SETTIMEOUT__||setTimeout, done=false;\n"
     "    var go=function(){ if(done) return; done=true; try{ f(); } finally { try{ if(window._gcApprovalSetFresh) window._gcApprovalSetFresh(); }catch(e){} try{ window.dispatchEvent(new Event('gc-approvals-changed')); }catch(e){} try{ if(window._gcRA&&window._gcRA.paintBadge) window._gcRA.paintBadge(); }catch(e){} } };\n"
     "    try{ requestAnimationFrame(function(){ NST.call(window, go, 0); }); }catch(e){}\n"
     "    NST.call(window, go, 120);   /* an animation frame can be held back: at the latest after 120 ms */\n"
     "  }\n"
     "  window._gcOpenPmApprovals = function(){\n",
     'apAct helper')
once("        row.querySelector('._pcSubY').onclick=function(){ var _an=prompt('Add a note for the PM (optional) — leave blank to just approve:'); window._gcPmDecideSub(id,true,_an||''); render(); };\n"
     "        row.querySelector('._pcSubN').onclick=function(){ var _rsn=prompt('Why are you denying this? (this note goes back to the PM)'); if(_rsn!==null){ window._gcPmDecideSub(id,false,_rsn); alert(isAdminLike()?'Denied and sent back to the PM to review.':'Denied.'); render(); } };\n",
     "        row.querySelector('._pcSubY').onclick=function(){ var _an=prompt('Add a note for the PM (optional) — leave blank to just approve:'); apAct(row, function(){ window._gcPmDecideSub(id,true,_an||''); render(); }); };   " + MARK + "\n"
     "        row.querySelector('._pcSubN').onclick=function(){ var _rsn=prompt('Why are you denying this? (this note goes back to the PM)'); if(_rsn!==null){ apAct(row, function(){ window._gcPmDecideSub(id,false,_rsn); alert(isAdminLike()?'Denied and sent back to the PM to review.':'Denied.'); render(); }); } };   " + MARK + "\n",
     'sub approve/deny handlers')

# 13. ENVCOMP wantedTasks (the To-Do sweep, at 40 s and every 5 min): evaluate() / isOn() built the whole context (rules, certs,
#     users, schedule …) again for every job — 400 ms in one go. One context for the whole sweep (the same values: nothing
#     changes while it runs).
once("function ctx(){ return { levelsAck:",
     "var CTXC = null;   /* APPRLAG: one context while wantedTasks() runs */\nfunction ctx(){ if (CTXC) return CTXC; return { levelsAck:",
     'envcomp ctx cache')
once("function wantedTasks(){\n  var want = {};\n",
     "function wantedTasks(){ CTXC = null; CTXC = ctx(); try { return wantedTasks0(); } finally { CTXC = null; } }   " + MARK + "\nfunction wantedTasks0(){\n  var want = {};\n",
     'envcomp wantedTasks one ctx')

# 14. ROLEAPPS: the ✅ badge on the Field bar is painted by sync() 250 ms after 'gc-approvals-changed' — a timer the busy page
#     held back 1.5–2.5 s. The Approve / Deny on My Approvals paints it at once (paintBadge, the same number as sync() paints).
once("  run: run, open: deskOpen, hide: deskHide, sync: sync, more: moreSheet, label:",
     "  run: run, open: deskOpen, hide: deskHide, sync: sync, paintBadge: paintBadge, more: moreSheet, label:",
     'roleapps paintBadge')

open(path, 'w', encoding='utf-8').write(src)
for p, t in FILES.items(): open(p, 'w', encoding='utf-8').write(t)
print('patched APPRLAG')
