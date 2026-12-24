#!/usr/bin/env python3
"""patch MONEYFLASH (owner rule: superintendents, APMs, field people and marketing see no money, ever). While the page was still loading an APM
and a superintendent saw contract amounts: the screens are drawn long before patch PMPOSTALL, which takes the amounts out, has loaded.
  1. tools/moneyflash.js goes in word for word right after the company sign-in, before the first screen: the one place that decides
     (_gcSeesMoney.state()), and a cover for the numbers until the answer is known.
  2. The sign-in says who is signed in by the server's own row (__GC_AUTH__.who).
  3. PMPOSTALL asks that same place and tells it when it has looked at the page (index.html and tools/pmpostall.js).
Idempotent: a second run prints "already patched"."""
import os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def once(t, a, b, tag):
    if b in t: return t
    if t.count(a) != 1: sys.exit('MONEYFLASH: %s: %d places' % (tag, t.count(a)))
    return t.replace(a, b)
t0 = t = rd(P); blk = '<script id="gc-patch-moneyflash">\n' + rd(os.path.join(here, 'moneyflash.js')).rstrip('\n') + '\n</script>'
m = re.search(r'<script id="gc-patch-moneyflash">.*?</script>', t, re.S)
if m: t = t[:m.start()] + blk + t[m.end():]
else: t = once(t, '<script id="gc-patch-mm-early">', blk + '\n<script id="gc-patch-mm-early">', 'the place')
A = "  marketing: function(){ return !!(S && S.marketing === true); },"
t = once(t, A, "  who: function(){ return S ? { role: low(S.role), profile: low(S.profile), known: !!S.roleKnown, name: S.staffName || '' } : null; },   /* patch MONEYFLASH: the server's row for this sign-in */\n" + A, 'who')
t = once(t, "  var t = S && S.access_token;\n  S = null; store(null); closePw();", "  var t = S && S.access_token, was = S && S.email;\n  S = null; store(null); closePw();", 'who left')
t = once(t, "  if (t) authPost('logout', {}, t);\n  setMode('none');\n  pushTokenToClients();\n  showGate(msg || '');\n",
    "  if (t) authPost('logout', {}, t);\n  setMode('none');\n  pushTokenToClients();\n  try { window._gcSeesMoney.who.out(was); } catch (e) {}   /* patch MONEYFLASH: nobody reads the person who left */\n  showGate(msg || '');\n", 'the sign-out')
A = "    if (needsChange()) {   /* patch PWRESET: a starting / temporary password — choose your own first */\n"
t = once(t, A, "    try { window._gcSeesMoney.who.in(email, prevEmail); } catch (e) {}   /* patch MONEYFLASH */\n" + A, 'the sign-in')
# the CRM opens as the person whose sign-in it is: the link on the record (signInEmail) first, then the e-mail
t = once(t, "L.some(function(u){ return u && low(u.email) === email && u.active !== false; }); });\n    if (!here", "L.some(function(u){ return u && (low(u.email) === email || low(u.signInEmail) === email) && u.active !== false && (!S || !S.staffName || low(u.name) === low(S.staffName)); }); });   /* MONEYFLASH: another name than the sign-in list has: ask the cloud */\n    if (!here", 'here')
A = "  var hits = [];   /* audit B: every list, then the real person over the \"Office\" placeholder */\n"
t = once(t, A, "  /* patch MONEYFLASH: one rule for whose sign-in it is (_gcSeesMoney.pick), the cloud's list before this device's */\n"
    "  try { var G = window._gcSeesMoney, nm = S && S.staffName, adm = !!(S && low(S.role) === 'admin'); return (Array.isArray(cv) && G.opens(cv, email, nm, adm)) || G.opens([].concat.apply([], lists.filter(Array.isArray)), email, nm, adm); } catch (e) {}\n" + A, 'whose sign-in')
A = "    if (!match) return false;                       /* not a CRM user yet: the app's own screen stays */\n"
t = once(t, A, "    /* patch MONEYFLASH: another person was signed in here and this one is on no list yet: open as nobody known (no role), never as the one before */\n"
    "    if (!match && prevEmail && low(prevEmail) !== email) match = window._gcSeesMoney.nobody(email, S && S.staffName);\n" + A, 'nobody known')
A = "    if (cur && low(cur.email) === email) {\n"
t = once(t, A, "    if (cur && ((low(cur.email) === email && (!cur.__gcUnlisted || match.__gcUnlisted)) || (cur.id && cur.id === match.id))) {\n", 'already open')
t = once(t, "=== null) { var t = S && S.access_token; S = null; store(null);", "=== null) { var t = S && S.access_token; try { window._gcSeesMoney.who.out(S && S.email); } catch (x) {} /* MONEYFLASH */ S = null; store(null);", "the app's own sign-out")
A = "  try {\n    var match = await findAppUser(email);\n"
t = once(t, A, "  try {\n    var stale = false; try { stale = window._gcSeesMoney.who.stale(); } catch (e) {}   /* patch MONEYFLASH: this page is still open as the person before */\n    var match = await findAppUser(email);\n", 'stale')
t = once(t, "      /* already open as this person */\n      return false;\n", "      /* already open as this person */\n      if (!stale) return false;\n", 'stale 2')
t = once(t, "      if (g && g === email) return false;           /* never loop */\n", "      if (g && g === email && !stale) return false;           /* never loop */\n", 'stale 3')
A = "    var prevEmail = (S && S.email) || (function(){"
t = once(t, A, "    var prevEmail = (S && S.email) || (function(){ try { return window._gcSeesMoney.who.before(); } catch (e) { return ''; } })() /* MONEYFLASH: who this page was open for */ || (function(){", 'before')
t = once(t, "  if (!d && S) { S = null; setMode('none');", "  if (!d && S) { try { window._gcSeesMoney.who.out(S.email); } catch (x) {} /* MONEYFLASH */ S = null; setMode('none');", 'the other window, out')
t = once(t, "    var wasOut = !S; S = d; pushTokenToClients(); scheduleRefresh();\n    if (wasOut) {",
    "    var wasOut = !S, was = S ? S.email : ''; try { was = was || window._gcSeesMoney.who.before(); } catch (x) {}\n    S = d; pushTokenToClients(); scheduleRefresh(); try { window._gcSeesMoney.who.in(d.email, was); } catch (x) {}\n"
    "    /* patch MONEYFLASH: another person signed in there: this window opens as them too, and shows nothing of the one before until then */\n"
    "    if (was && low(was) !== low(d.email) && !needsChange()) { setMode('online'); if (!wasOut) showGate('Opening the CRM…'); checkStaff().then(function(st){ if (st === 'not-staff') { lock('This account is no longer on the GrayCo staff list.'); return true; } return matchAppUser(low(d.email), was); }).then(function(y){ if (!y) hideGate(); }); return; }\n"
    "    if (wasOut) {", 'the other window, in')
A = "      sessionStorage.setItem('gc_auth_reloaded', email);\n"
t = once(t, A, "      sessionStorage.setItem('gc_auth_reloaded', match.__gcUnlisted ? '' : email);\n", 'the reload')
t = once(t, "    if (isPlaceholder(me) && me.email) {\n      var real = U.filter(function(u){ return u && !isPlaceholder(u) && u.active !== false && low(u.email) === low(me.email); });\n",
    "    if (me.__gcUnlisted && window._gcSeesMoney) target = window._gcSeesMoney.pick(U.filter(function(u){ return u && !isPlaceholder(u); }), low(me.email), me.name).u;   /* patch MONEYFLASH: on the list now */\n    if (isPlaceholder(me) && me.email) {\n      var real = U.filter(function(u){ return u && !isPlaceholder(u) && u.active !== false && low(u.email) === low(me.email); });\n", 'found later')
A = "      if (Array.isArray(cv)) lists.push(cv);\n"
t = once(t, A, A + "      try { if (cv && window._gcSeesMoney) window._gcSeesMoney.heard(cv); } catch (e) {}   /* patch MONEYFLASH: the server's own list says the role */\n", 'the sign-in')
A = "          try{ if(window._gcCloudSeen) window._gcCloudSeen(key, val); }catch(_cs){}   /* patch CUSTSYNC */\n"
t = once(t, A, A + "          try{ if(key === 'users' && window._gcSeesMoney) window._gcSeesMoney.heard(val); }catch(_ms){}   /* patch MONEYFLASH */\n", 'the short pull')
A = "      try{ if(window._gcCloudSeen) window._gcCloudSeen(row.key, _val); }catch(_cs){}   /* patch CUSTSYNC */\n"
t = once(t, A, A + "      try{ if(row.key === 'users' && window._gcSeesMoney) window._gcSeesMoney.heard(row.value); }catch(_ms){}   /* patch MONEYFLASH: as the cloud has it, before any merge */\n", 'the pull')
# one sign-in, one person: whoever gets the link takes it off everybody else (a reused address)
A = "  var cur = arr(W._crm && W._crm.users), hit = cur.filter(function(u){ return u && (p.recId"
t = once(t, A, "  function own(l, id){ var e = low(p.email); return l.map(function(u){ return u && low(u.signInEmail) === e && low(u.email) !== e && s(u.id) !== s(id) ? Object.assign({}, u, { signInEmail: '', updatedAt: new Date().toISOString() }) : u; }); }   /* patch MONEYFLASH: the sign-in link is on this person only */\n" + A, 'one link')
t = once(t, "if (W._crm) W._crm.users = a; return a; }); else if (W._crm) W._crm.users = next; } catch (e) {}\n  try { if (W._gcApplySync) W._gcApplySync('users', (W._crm && W._crm.users) || next)", "a = own(a, hit && hit.id); if (W._crm) W._crm.users = a; return a; }); else if (W._crm) W._crm.users = own(next, hit && hit.id); } catch (e) {}\n  try { if (W._gcApplySync) W._gcApplySync('users', (W._crm && W._crm.users) || next)", 'one link 2')
# the list came too late at the sign-in: the CRM's own later way in follows the same rule (it took the first record with that contact e-mail)
t = once(t, "    var hit = list.find(function(u){ return u && low(u.email) === em && u.active !== false; }); if (!hit) return;\n",
    "    var A9 = window.__GC_AUTH__, w9 = (A9 && A9.who && A9.who()) || {}, hit = window._gcSeesMoney ? window._gcSeesMoney.opens(list, em, w9.name, !!(A9 && A9.isAdmin && A9.isAdmin())) : list.find(function(u){ return u && low(u.email) === em && u.active !== false; }); if (!hit) return;   /* patch MONEYFLASH: whose sign-in it is */\n", 'the late way in')
t = once(t, "    hit = em && U.filter(function(u){ return u && low(u.email) === em && u.active !== false; });\n    if (hit && hit.length) return bestFor(hit);\n    return me || null;",
    "    if (em && window._gcSeesMoney) { var x9 = window._gcSeesMoney.pick(U, em); return x9.u && !x9.two ? bestFor([x9.u]) : me || null; }   /* patch MONEYFLASH: whose sign-in it is */\n    hit = em && U.filter(function(u){ return u && low(u.email) === em && u.active !== false; });\n    if (hit && hit.length) return bestFor(hit);\n    return me || null;", 'me')
A = "  window._gcCanSeeProject = canSee;\n"
t = once(t, A, "  /* patch MONEYFLASH: a job without a PM is not a PM's job, from the first moment (PMPOSTALL said so only at the end of the page). An APM: every job */\n"
    "  window._gcCanSeeProject = function(u, proj){\n"
    "    var r = String((u && u.role) || ''); if (proj && !proj.pm && !isPrivileged(u) && /project\\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(r) && !/assistant|super/i.test(r)) return !!(window._gcProjVisible && window._gcProjVisible(proj, u));\n"
    "    return canSee(u, proj);\n  };\n", 'a job without a PM')
def pm(x):
    x = once(x, "function noCust(){\n  if (seesAll()) return false;", "function noCust(){\n  if (W._gcSeesMoney) return W._gcSeesMoney.no();   /* patch MONEYFLASH: one place decides (field people and marketing too) */\n  if (seesAll()) return false;", 'noCust')
    x = once(x, "    navHide();\n    var m = mainEl(); if (!m) return;\n    var v = ''; try { v = localStorage.getItem('grayco_view') || ''; } catch (e) {}\n",
        "    var m = mainEl(), v = ''; try { v = localStorage.getItem('grayco_view') || ''; } catch (e) {}\n"
        "    /* patch MONEYFLASH: marketing keeps the marketing tabs (what an ad costs is their work); a field person keeps their own pay on My Profile */\n"
        "    var mk = isMk(); if (ownView(v, mk)) return;\n"
        "    if (!mk) navHide();\n    if (!D.querySelector('main')) { windows(D.body); return; }   /* no screen of the CRM yet (its own sign-in screen): nothing of it is hidden */\n", 'paint')
    # the phone's job screen first and on its own: neither the screen behind it nor a fault there may leave it out
    i = x.find("    /* the phone job screen and its sheets (outside main) */\n")
    if i >= 0:
        e = x.index("\n", x.index("['_gcJobDash', '_gcFieldHomeOv'].forEach", i)) + 1; line = x[i:e].replace("    /* the phone job screen", "/* patch MONEYFLASH: first, and on its own: neither the screen behind it nor a fault there may leave it out. The phone job screen", 1).replace("(outside main) */\n    [", "(outside main) */\nfunction phone(){ [", 1)
        x = x[:i] + "    windows(m);\n" + x[e:]; x = once(x, "var BUSY = false;\n", line.rstrip("\n") + " }\nvar BUSY = false;\n", 'phone')
    x = once(x, "function hide(e, why){ if (!e || e.getAttribute('data-gc-nm')) return;", "function hide(e, why){ if (!e || (e.getAttribute('data-gc-nm') && e.style.display === 'none')) return;   /* MONEYFLASH: shown again by somebody else: hidden again */\n ", 'hide')
    x = once(x, "var BUSY = false;\nfunction paint(){\n", "var BUSY = false;\n"
        "/* patch MONEYFLASH */\nfunction isMk(){ return /marketing/i.test(W._gcSeesMoney ? W._gcSeesMoney.role() : ''); }\n"
        "function ownView(v, mk){ return mk ? /^(marketing|mmt_|myprofile|systems)/.test(v) : v === 'myprofile' && !apmNow() && !isSuperTxt(roleTxt()); }\n"
        "function allow(){ var v = ''; try { v = localStorage.getItem('grayco_view') || ''; } catch (e) {} if (ownView(v, isMk())) return true; var m = mainEl(); return m && deskJobPage(m) ? TAB_SUB.test(activeTab(m)) : /^(subs|vendors|subportal|bidportal)$/.test(v); }\n"
        "/* the windows over the page (search, notices, approvals, claims …): an amount reads a dash, except in a window about subs, bids from subs, receipts or the\n"
        "   person's own pay and time, going by the window's first words; text somebody is writing is never touched */\n"
        "var WIN_OK = /\\bsubs?\\b|subcontract|vendor|supplier|\\bbids?\\b|pay ?stub|my pay|time ?clock|timesheet|receipt/i;\n"
        "function windows(m){ [].forEach.call(D.body.children, function(o){\n"
        "  if (o === m || o.contains(m) || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|LINK|IFRAME)$/.test(o.tagName) || /^(_gcJobDash|_gcFieldHomeOv)$/.test(o.id) || !MONEY_RE.test(o.textContent || '')) return;\n"
        "  if (o.querySelector('main')) return; var h = s(o.innerText || o.textContent).slice(0, 90); if (WIN_OK.test(h) && !/^\\W*search|proposal|invoice|contract\\b/i.test(h) && !/^_?gc.?(univ|search)/i.test(o.id)) return; scrubText(o); }); }\n"
        "function paint(){\n", 'allow')
    x = once(x, "  } catch (e) { warn(e); } finally { BUSY = false; }\n}\nvar QUEUED", "  } catch (e) { bad = true; warn(e); } finally { BUSY = false; if (!bad && W._gcSeesMoney) W._gcSeesMoney.looked(); }   /* MONEYFLASH: what is left may be seen */\n}\nvar QUEUED", 'looked')
    x = once(x, "  hit.forEach(function(t){\n    var p = t.parentElement; if (!p ||", "  /* patch MONEYFLASH: an amount in two pieces, \"$\" and \"27,311\" */\n  halves(root, hit);\n  hit.forEach(function(t){\n    var p = t.parentElement; if (!p ||", 'halves')
    x = once(x, "function scrubText(root){\n", "function halves(root, hit){\n"
        "  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, d = null, m;\n"
        "  while ((n = tw.nextNode())) { var v = n.nodeValue || ''; if (!s(v)) continue;\n"
        "    if (d && (m = /^\\s*-?\\d[\\d,]*(\\.\\d+)?[kKmM]?/.exec(v)) && !hit.some(function(h){ return h === d || h === n; }) && near(d, n) && !d.parentElement.closest('[data-gc-nm-keep],textarea,select,script,style')) { d.nodeValue = d.nodeValue.replace(/-?\\$\\s?-?$/, ''); n.nodeValue = '—' + v.slice(m[0].length); }\n"
        "    d = /\\$\\s?-?$/.test(v) ? n : null; }\n"
        "}\n"
        "function near(a, b){ var p = a.parentElement; for (var i = 0; p && i < 3; i++, p = p.parentElement) if (p.contains(b)) return (p.textContent || '').length <= 60 || p === a.parentElement; return false; }\n"
        "function scrubText(root){\n", 'two pieces')
    x = once(x, "    if (TILE_HIDE.test(t)) {", "    /* patch MONEYFLASH: the field and its label; the box keeps its value, so saving the form changes nothing */\n"
        "    if (e.tagName === 'LABEL' && FIELD_HIDE.test(t) && e.parentElement !== root && e.parentElement.querySelector('input')) { hide(e.parentElement, 'field'); continue; }\n    if (TILE_HIDE.test(t)) {", 'field')
    x = once(x, "var CARD_HIDE = ", "var FIELD_HIDE = /^contract( amount| value)?\\s*(\\$|$)|^(deductible|retainage)/i;\nvar CARD_HIDE = ", 'fields')
    x = once(x, "  BUSY = true;\n  try {\n    var m = mainEl()", "  BUSY = true; var bad = false; try { phone(); } catch (e) { bad = true; warn(e); }   /* patch MONEYFLASH */\n  try {\n    var m = mainEl()", 'bad')
    x = once(x, "p.closest('[data-gc-nm-keep],input,textarea,select,script,style')) return;\n    t.nodeValue", "p.closest(p.tagName === 'OPTION' && p.hasAttribute('value') ? '[data-gc-nm-keep]' : '[data-gc-nm-keep],input,textarea,select,script,style') || p.isContentEditable) return;   /* the words of a list to pick from as well (a PM's total next to his name); what it picks stays */\n    t.nodeValue", 'editable')
    x = once(x, "function queue(){ if (QUEUED) return; QUEUED = true; Promise.resolve().then(function(){ QUEUED = false; paint(); }); }",
        "/* patch MONEYFLASH (first built as NOMONEYNOW): the page's own watchers wait until the mouse or the finger is still; this one is the browser's, and the\n"
        "   full rule runs at most 0.3 s after a change. Until then _gcSeesMoney keeps a new amount covered */\n"
        "var NOW = W.__GC_NATIVE_MO__ || W.MutationObserver, LATER = W._gcSeesMoney ? W._gcSeesMoney.soon : function(f){ Promise.resolve().then(f); };\n"
        "function queue(){ if (QUEUED) return; QUEUED = true; LATER(function(){ QUEUED = false; paint(); }); }", 'queue')
    x = once(x, "  try { new MutationObserver(function(){ if (!BUSY) queue(); })", "  try { new NOW(function(){ if (!BUSY && noCust()) queue(); })", 'watcher')
    x = once(x, "paint: paint, isApm: isApm,", "paint: paint, allow: allow, isApm: isApm,", 'api')
    return once(x, "if (VIEW_HIDE[v] && W._setView) { try { W._setView('projects')", "if (VIEW_HIDE[v] && W._setView) { try { scrubText(m); } catch (e) {} try { W._setView('projects')", 'views') if 'scrubText(m); } catch (e) {} try { W._setView' not in x else x
def left(x):   # 🧮 Data check, admins
    return once(x, "function flags(){\n  if (!admin() || !LS.list) return []; var on = W._gcPeople.isActive, out = [];\n", "function flags(){\n  if (!admin()) return []; var on = W._gcPeople.isActive, out = [];\n"
        "  /* patch MONEYFLASH: an address given to somebody new while the record before still has it */\n"
        "  if (W._gcSeesMoney) W._gcSeesMoney.shared(people()).forEach(function(x){ out.push({ id: 'two_signin:' + x.email, key: 'two_' + x.email, sev: 'high', area: 'people', code: 'two_signin', what: 'Two people share one sign-in address: ' + x.names.join(' and ') + ' (' + x.email + '). Until it is on one of them only, it opens without amounts. Correct the e-mail on the Employees list.', where: { kind: 'sign-in' } }); });\n"
        "  if (!LS.list) return out;\n", 'two people, one address')
i = t.index('<script id="gc-patch-leftperson">'); e = t.index('</script>', i); t = t[:i] + left(t[i:e]) + t[e:]; lp = os.path.join(here, 'leftperson.js'); l0 = rd(lp); l1 = left(l0)
i = t.index('<script id="gc-patch-pmpostall">'); e = t.index('</script><!-- /PMPOSTALL -->', i); t = t[:i] + pm(t[i:e]) + t[e:]
js = os.path.join(here, 'pmpostall.js'); j0 = rd(js); j = pm(j0)
if t == t0 and j == j0 and l1 == l0: print('MONEYFLASH already patched'); sys.exit()
if t != t0: open(P, 'w', encoding='utf-8', newline='').write(t)
if l1 != l0: open(lp, 'w', encoding='utf-8', newline='').write(l1)
if j != j0: open(js, 'w', encoding='utf-8', newline='').write(j)
print('MONEYFLASH patched')
