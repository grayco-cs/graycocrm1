#!/usr/bin/env python3
"""patch CLIENTFIX (owner 12/9: a job made from an estimate showed another job's name as its Client — "the client shouldn't be that
idk how it got that"; + "Shouldn't that be making a PO when we do the estimate? … So auto-fill everything." + "let's do PO as letter and
4 numbers now").

  python3 tools/patch_CLIENTFIX.py [index.html]

  · tools/po4_early.js → <script id="gc-patch-po4"> before the first script: window._gcPO4 (new POs: a letter + 4 digits, 1000–9999).
    Every PO minting site asks it for the digits; old letter + 3-digit POs are never renumbered (the start-up check that re-issued any
    PO not shaped A123 now accepts A123 and A1234); every PO reader accepts 3 or 4 digits.
  · tools/clientfix_core.js + tools/clientfix_tail.js → <script id="gc-patch-clientfix"> after the ESTPIPE script.
  · ESTPIPE: the new job's client from _gcClientFix.forGroup (blank + "Pick client ▾" when unsure), the lead's PO first, a started
    estimate (a draft too, after the release) makes / links its job, Bidding → Estimating, the estimate filled from its job.
  · AUT1: the same-address lead only for a real street address whose lead name fits the job; a foreign name and its phone / e-mail
    are dropped from the carry; its saves are a robot's (SYNC-A does not stamp them as a person's edit).
  · SYNC-A: a field a robot just wrote is not a person's edit; clientCheck is kept per field.
  · ESTPDF: a customer found only by phone / e-mail with another name is not this estimate's.
  · the Projects row: "Pick client ▾" next to the status of a job whose client is to be picked.
Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
before = src


def rd(n):
    return open(os.path.join(HERE, n), encoding='utf-8').read().rstrip('\n')


def rep(old, new):
    """each change once: already there → left as it is; else the anchor must occur exactly once"""
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:120])
    src = src.replace(old, new)


# ── the PO rule, before every other script ──
MARK_PO = '<script id="gc-patch-po4">'
po4 = rd('po4_early.js')
assert '</script' not in po4.lower()
assert src.count(MARK_PO) <= 1
if MARK_PO not in src:
    i = src.index('<script')
    src = src[:i] + MARK_PO + '\n' + po4 + '\n</script>\n' + src[i:]

# the digits of every new PO (the React app, Launch Job, the CompanyCam / QuickBooks / RoofScout / lead-inbox makers)
D3 = [r'String(Math.floor(100+Math.random()*900))', r'String(Math.floor(100 + Math.random() * 900))']
for d in D3:
    wrapped = '(window._gcPO4?window._gcPO4.d():' + d + ')'
    rest = src.replace(wrapped, '')
    for _ in range(rest.count(d)):
        i = 0
        while True:
            i = src.index(d, i)
            if src[max(0, i - len('(window._gcPO4?window._gcPO4.d():')):i] != '(window._gcPO4?window._gcPO4.d():':
                break
            i += len(d)
        src = src[:i] + wrapped + src[i + len(d):]
assert all(src.count(d) == src.count('(window._gcPO4?window._gcPO4.d():' + d + ')') for d in D3)
# window.nextPO (PO Guarantee): a letter + 4 digits
rep("      var n=('00'+(1+Math.floor(Math.random()*999))).slice(-3);      // 001-999\n",
    "      var n=(window._gcPO4?window._gcPO4.d():('00'+(1+Math.floor(Math.random()*999))).slice(-3));      // patch CLIENTFIX: 1000-9999 (old 3-digit POs kept)\n")
rep("var po2=String.fromCharCode(65+Math.floor(Math.random()*26))+String.fromCharCode(65+Math.floor(Math.random()*26))+('00'+(1+Math.floor(Math.random()*999))).slice(-3);",
    "var po2=String.fromCharCode(65+Math.floor(Math.random()*26))+String.fromCharCode(65+Math.floor(Math.random()*26))+(window._gcPO4?window._gcPO4.d():('00'+(1+Math.floor(Math.random()*999))).slice(-3));")
# the job intake's "first free PO" walk (A001, A002 …): a new PO the same way as everywhere
rep("        (function(){ for(var _li=0;_li<26;_li++){ var _L=String.fromCharCode(65+_li); for(var _ni=1;_ni<=999;_ni++){ var _cand=_L+('00'+_ni).slice(-3); if(!_usedPO[_cand]){ _newPO=_cand; return; } } } })();",
    "        (function(){ if(window._gcPO4){ _newPO=window._gcPO4.mint(_usedPO); return; } for(var _li=0;_li<26;_li++){ var _L=String.fromCharCode(65+_li); for(var _ni=1;_ni<=999;_ni++){ var _cand=_L+('00'+_ni).slice(-3); if(!_usedPO[_cand]){ _newPO=_cand; return; } } } })();   /* patch CLIENTFIX */")
# start-up: a PO not shaped A123 was RE-ISSUED — now A123, A1234 (and the 2-letter fallback) are kept as they are
rep('if(ze.autoPO&&/^[A-Z]{1}\\d{3}$/.test(ze.autoPO)){Y.add(ze.autoPO);return}', 'if(ze.autoPO&&/^[A-Z]{1,2}\\d{3,4}$/.test(ze.autoPO)){Y.add(ze.autoPO);return}')
# the readers: 3 or 4 digits
rep("      return /^[A-Z]\\d{3}$/.test(c.textContent.trim());", "      return /^[A-Z]\\d{3,4}$/.test(c.textContent.trim());")
rep("      var pm=line.match(/\\b([A-Z]\\d{3})\\b/);", "      var pm=line.match(/\\b([A-Z]\\d{3,4})\\b/);")
rep("else if(rawHay.indexOf(code)>=0 && /^[A-Z]\\d{3}$/.test(code)){", "else if(rawHay.indexOf(code)>=0 && /^[A-Z]\\d{3,4}$/.test(code)){")
rep("  var mPOs = (s(memo).toUpperCase().match(/\\b[A-Z]\\d{3}\\b/g) || []);", "  var mPOs = (s(memo).toUpperCase().match(/\\b[A-Z]\\d{3,4}\\b/g) || []);")
rep("  var ex = [], up = text.toUpperCase().match(/\\b[A-Z]-?\\d{3}\\b/g) || [];", "  var ex = [], up = text.toUpperCase().match(/\\b[A-Z]-?\\d{3,4}\\b/g) || [];")
rep("[:#-]?\\s*[A-Z]-?\\d{3}\\b/g) || []).forEach(function(x){ lab.push(poN(", "[:#-]?\\s*[A-Z]-?\\d{3,4}\\b/g) || []).forEach(function(x){ lab.push(poN(")

# ── the script, after the ESTPIPE script ──
MARK = '<script id="gc-patch-clientfix">'
tail = rd('clientfix_tail.js').replace('/*@@CORE@@*/', rd('clientfix_core.js'))
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert src.count(MARK) <= 1
if MARK not in src:
    open_tag = '<script id="gc-patch-estpipe">\n'
    assert src.count(open_tag) == 1
    a = src.index(open_tag); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# ── ESTPIPE ──
rep("  var po = ''; try { var used = projects().map(function(p){ return p.autoPO || p.po; }).filter(Boolean); if (typeof W.nextPO === 'function') po = s(W.nextPO(used)); } catch (x) {}",
    "  var po = W._gcClientFix ? W._gcClientFix.leadPO(g) : '';   /* patch CLIENTFIX: the lead's / bid's PO first */\n"
    "  if (!po) try { var used = projects().map(function(p){ return p.autoPO || p.po; }).filter(Boolean); if (typeof W.nextPO === 'function') po = s(W.nextPO(used)); } catch (x) {}")
rep("  try { j = W._gcSelfAddJob({ name: g.name || g.client, client: g.client, address: g.address, type: typeOf(g), notes: '', extra: extra }, 'estimate'); } catch (x) { warn(x); }",
    "  var cf = W._gcClientFix ? W._gcClientFix.forGroup(g) : { client: g.client };   /* patch CLIENTFIX: never another job's / lead's name; blank + Pick client when unsure */\n"
    "  if (cf.check) extra.clientCheck = Object.assign({ at: at, by: 'estpipe' }, cf.check);\n"
    "  if (cf.dropContact) extra.estPipe.dropContact = true;\n"
    "  try { j = W._gcSelfAddJob({ name: g.name || cf.client || g.client, client: cf.client, address: g.address, type: typeOf(g), notes: '', extra: extra }, 'estimate'); } catch (x) { warn(x); }")
rep("      if (!g.priced) return;",
    "      if (!g.priced && !(W._gcClientFix && W._gcClientFix.started(g, bf))) return;   /* patch CLIENTFIX: a started estimate has its job (and PO) from the start */")
rep("      var pl = plan(g, opt);", "      var pl = plan(g, g.priced ? opt : Object.assign({}, opt, { force: true }));")
rep("    var pl = plan(g, { force: !!opt.force });", "    var pl = plan(g, { force: !!opt.force || !!(W._gcClientFix && W._gcClientFix.started(g)) });")
rep("        if (!ours(pl.job, g)) return;   /* a job a person already linked its estimate to: CONTRACTAMT keeps its Est. $ — nothing written here */\n        var pt = linkPatch(pl.job, g);\n",
    "        var _te = W._gcClientFix ? W._gcClientFix.toEstimating(pl.job, g) : null;   /* patch CLIENTFIX: Bidding → Estimating, in the same write as the link */\n        if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); return; }   /* a job a person already linked its estimate to: CONTRACTAMT keeps its Est. $ — nothing written here */\n        var pt = linkPatch(pl.job, g); if (_te) pt = Object.assign({}, pt || {}, _te);\n")
rep("      if (!ours(pl.job, g)) return s(pl.job.id);\n      var pt = linkPatch(pl.job, g); if (pt) patchJob(",
    "      var _te = W._gcClientFix ? W._gcClientFix.toEstimating(pl.job, g) : null;   /* patch CLIENTFIX: Bidding → Estimating, in the same write as the link */\n      if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); return s(pl.job.id); }\n      var pt = linkPatch(pl.job, g); if (_te) pt = Object.assign({}, pt || {}, _te); if (pt) patchJob(")
rep("  var f = function(e){ return (e && ids[s(e.id)] && !pidOf(e)) ? Object.assign({}, e, { pid: pid, estPipeAt: at, updatedAt: at }) : e; };",
    "  var fill = {}; g.ests.forEach(function(e){ if (ids[s(e.id)] && W._gcClientFix) { var x = W._gcClientFix.estFill(e, pid, at); if (x) fill[s(e.id)] = x; } });   /* patch CLIENTFIX: the estimate takes its customer from its job */\n"
    "  var f = function(e){ return (e && ids[s(e.id)] && !pidOf(e)) ? Object.assign({}, e, fill[s(e.id)] || {}, { pid: pid, estPipeAt: at, updatedAt: at }) : e; };")
rep("    if (!kids.length) return null;\n    return e.jsx('span', { 'data-gc-ep': s(jt.id)",
    "    try { var cfp = W._gcClientFix && W._gcClientFix.pill(jt, e); if (cfp) kids.push(cfp); } catch (x) {}   /* patch CLIENTFIX: Pick client ▾ */\n"
    "    if (!kids.length) return null;\n    return e.jsx('span', { 'data-gc-ep': s(jt.id)")

# ── AUT1 ──
rep("  if (!l && s(p.address).length > 6) { var a = normAddr(p.address); l = ls.filter(function(x){ return x && normAddr(x.address) === a; })[0]; }",
    "  if (!l && s(p.address).length > 6) { var a = normAddr(p.address); l = ls.filter(function(x){ return x && normAddr(x.address) === a && (!W._gcClientFix || W._gcClientFix.leadByAddrOk(p, x)); })[0]; }   /* patch CLIENTFIX: never a lead matched by a town only */")
rep("  if (!Object.keys(add).length) return Promise.resolve(null);\n  log('carry'",
    "  try { if (W._gcClientFix) W._gcClientFix.carry(p, add, { est: est, lead: lead, c: c }); } catch (e) {}   /* patch CLIENTFIX: no foreign name, no phone / e-mail that came with it */\n"
    "  if (!Object.keys(add).length) return Promise.resolve(null);\n  log('carry'")
rep("  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('automations'); } catch (e) {}",
    "  try { if (W._gcRobotWrote) W._gcRobotWrote(pid, keys, saved); } catch (e) {}   /* patch CLIENTFIX: an automation's save is not a person's edit */\n"
    "  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('automations'); } catch (e) {}")

# ── SYNC-A ──
rep("      var own = r._fe && r._fe[f];\n",
    "      var own = r._fe && r._fe[f];\n      if(window._gcRobotField && window._gcRobotField(c.id, f, r[f])) return;   /* patch CLIENTFIX: a robot's write is not a person's edit */\n")
rep("        var v = c.r[f], own = c.r._fe && c.r._fe[f], Lf = FE[c.id] && FE[c.id][f];\n",
    "        var v = c.r[f], own = c.r._fe && c.r._fe[f], Lf = FE[c.id] && FE[c.id][f];\n        if(window._gcRobotField && window._gcRobotField(c.id, f, v)) return;   /* patch CLIENTFIX */\n")
rep("PF.push('bidStage', 'estPipe'); PFS.bidStage = PFS.estPipe = 1;",
    "PF.push('bidStage', 'estPipe'); PFS.bidStage = PFS.estPipe = 1;\nPF.push('clientCheck'); PFS.clientCheck = 1;   /* patch CLIENTFIX: 🔎 Client check, per field */\nPFS.customerId = PFS.leadId = 1;   /* patch CLIENTFIX: an unlink made in 🔎 Client check (an explicit patch) is kept like a person's edit; not stamped from screen changes */")

# ── ESTPDF ──
rep("  return m && m.by !== 'name only' ? m.c : null;   /* never on a name alone */",
    "  return m && m.by !== 'name only' && (!W._gcClientFix || W._gcClientFix.contactMatchOk(m, cand, p, l, e)) ? m.c : null;   /* never on a name alone; patch CLIENTFIX: never on a phone / e-mail of another name */")

# ── KEEPFIELDS: a contact a person cleared (stamped empty in _fe, newer than the other copy's stamp) stays cleared ──
rep("    if((inc==null || inc==='') && cur!=null && cur!==''){\n      incoming[f]=cur;",
    "    if((inc==null || inc==='') && cur!=null && cur!==''){\n      try{ var fn=incoming._fe&&incoming._fe[f], fo=existing._fe&&existing._fe[f]; if(fn&&typeof fn==='object'&&'v' in fn&&(fn.v==null||fn.v==='')&&fn.at&&(!fo||!fo.at||Date.parse(fn.at)>=Date.parse(fo.at))) continue; }catch(_c){}   /* patch CLIENTFIX: a person's clear stays (the CLEARSTICK rule) */\n      incoming[f]=cur;")

# ── SYNC-A: in the 4 s after a job patch, an OLD copy of that job (a value the patch replaced) is not stamped as the person's edit ──
rep("      if(!fw && L && (L.was || []).some(function(w){ return same(w, r[f]); }) && !(lastInput > ts(L.at) + 300 && n - lastInput < 30000)) return;\n",
    "      if(!fw && L && (L.was || []).some(function(w){ return same(w, r[f]); }) && !(lastInput > ts(L.at) + 300 && n - lastInput < 30000)) return;\n"
    "      if(fw && L && n - ts(L.at) < 6000 && (L.was || []).some(function(w){ return same(w, r[f]); }) && !(lastInput > ts(L.at) + 300)) return;   /* patch CLIENTFIX: an old copy landing right after a patch (the estimate link undid Bidding → Estimating) */\n")

if src == before:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
