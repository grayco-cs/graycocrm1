#!/usr/bin/env python3
"""patch APPRTRUST (owner 12/16) — index.html changes, idempotent (a second run prints "already patched").

  python3 tools/patch_APPRTRUST.py [index.html]

PART 1 — MYDAY ("Make supers and APMs fill out their calendar for the past month too … let them edit past days … Keep those notes in a
daily notes tab in projects when it's a job with apm and supers"):
  · loads /myday-core.js (window.GCMyDay, the pure rules; tools/tests/test_MYDAY_fn.mjs runs the same file in node);
  · the Site Book (patch RP's SB) gets logPut(pid, day, fn): write one day's log, made or changed, through the Site Book's own merge + sync
    (the 📒 Daily log tile, the phone log and My day share one record per job per day);
  · the job page gets a "🗒 Daily notes" tab (window._gcMyDay.tabFor(job): jobs with an APM / superintendent or with logs; the job's team,
    the office and admins) whose body is drawn by window._gcMyDay.mountNotes;
  · <script id="gc-patch-myday"> (tools/myday_block.js, word for word) at the end of the page.
PART 2 — APPRTRUST (the approval chain + 🤝 Trust):
  · loads /apprtrust-core.js (window._gcApprTrustCore — word for word netlify/functions/_lib/apprtrust.js);
  · ✅ Approvals (AP2 / APX): anyone in a card's chain (Super → APM → PM, the estimator) sees it and may act; "waiting on me" = the holder
    (and the APM for a super's card); the office takes step 'office'; a PM's own job cards first; admins see PM cards only in a collapsed
    "👀 PM approvals (N)"; each card says "For: Super → APM → PM · now: …" (and ↩ Undo for a held automatic run);
  · ⚙ Admin → ⚡ Automations gets the 🤝 Trust panel (also in tools/autopanel_ui.js);
  · <script id="gc-patch-apprtrust"> (tools/apprtrust_block.js, word for word) at the end of the page.
Every anchor must occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src


def rep(text, old, new, what):
    assert text.count(old) == 1, (what, text.count(old))
    return text.replace(old, new)


def block(name, mark, end):
    part = open(os.path.join(HERE, name), encoding='utf-8').read().rstrip('\n')
    assert '</script' not in part.lower(), 'no </script> inside ' + name
    assert part.count(mark) >= 2, (name, mark)
    return part


# ─── PART 1: MYDAY ───
MARK1 = '__GC_PATCH_MYDAY__'
if MARK1 in src:
    # keep the page's block word for word the same as tools/myday_block.js
    a = src.index('<script id="gc-patch-myday">\n') + len('<script id="gc-patch-myday">\n')
    b = src.index('\n</script><!-- /MYDAY -->', a)
    part = block('myday_block.js', MARK1, '')
    if src[a:b] != part:
        src = src[:a] + part + src[b:]
        print('MYDAY: block refreshed from tools/myday_block.js')
    else:
        print('MYDAY: already patched')
else:
    CORE = '<script src="signedrep-core.js"></script>'
    src = rep(src, CORE, CORE + '\n<script src="myday-core.js"></script>   <!-- patch APPRTRUST / MYDAY: My day, past days, Daily notes (window.GCMyDay) -->', 'core')
    SBA = "/*FIELDSIMPLE*/ rec: function(pid){"
    src = rep(src, SBA, "/*MYDAY: one day's log, made or changed (history is kept by the caller — myday-core.js applyEdit) */ logPut: function(pid, d, fn){ var p = proj(pid) || { id: pid }, lg = logFor(p, rec(pid), d), n = fn(lg ? JSON.parse(JSON.stringify(lg)) : null); if (!n) return null; if (!lg) { n.date = d; addTo(pid, 'logs', n); } else setIn(pid, 'logs', lg.id, function(x){ Object.keys(n).forEach(function(k){ if (k !== 'id') x[k] = n[k]; }); }); var o = logFor(p, rec(pid), d); return o ? JSON.parse(JSON.stringify(o)) : null; }, " + SBA, 'site book logPut')
    TABS = '  {id:"payments",         l:"Payments"}\n];\n'
    src = rep(src, TABS, TABS + 'try{if(window._gcMyDay&&window._gcMyDay.tabFor(j))Ar.push({id:"dailynotes",l:"\U0001F5D2 Daily notes"});}catch(_eMd){}   /* patch APPRTRUST / MYDAY */\n', 'job tabs')
    BODY = 'H==="custnotes"&&e.jsxs("div",{children:[e.jsxs("div",{style:{marginBottom:10},children:[e.jsx("b",{style:{fontSize:14},children:"\U0001F4DD Customer Notes"})'
    src = rep(src, BODY, 'H==="dailynotes"&&e.jsx("div",{"data-gc-dn":j.id,ref:function(_el){try{if(_el&&window._gcMyDay)window._gcMyDay.mountNotes(_el,j);}catch(_eMd){}}}),' + BODY, 'job tab body')
    part = block('myday_block.js', MARK1, '')
    src = src.rstrip('\n') + '\n<script id="gc-patch-myday">\n' + part + '\n</script><!-- /MYDAY -->\n'
    print('MYDAY: patched')

# ─── PART 2: APPRTRUST (routing + 🤝 Trust on the page) ───
MARK2 = '__GC_PATCH_APPRTRUST__'
TR = 'window._gcApprTrust'
if MARK2 in src:
    a = src.index('<script id="gc-patch-apprtrust">\n') + len('<script id="gc-patch-apprtrust">\n')
    b = src.index('\n</script><!-- /APPRTRUST -->', a)
    part = block('apprtrust_block.js', MARK2, '')
    if src[a:b] != part:
        src = src[:a] + part + src[b:]
        print('APPRTRUST: block refreshed from tools/apprtrust_block.js')
    else:
        print('APPRTRUST: already patched')
else:
    MD = '<script src="myday-core.js"></script>'
    src = rep(src, MD, '<script src="apprtrust-core.js"></script>   <!-- patch APPRTRUST: the approval chain + 🤝 Trust rules (window._gcApprTrustCore, = netlify/functions/_lib/apprtrust.js) -->\n' + MD, 'trust core')
    # AP2: the chain counts as "the job's PM"; the holder is who it waits on; the office takes step 'office'
    PMI = "function pmIsMe(x){ var e = myEmail(), n = low(myName()); return !!((x.pmEmail && low(x.pmEmail) === e) || (x.pm && n && low(x.pm) === n)); }"
    src = rep(src, PMI, "function pmIsMe(x){ var e = myEmail(), n = low(myName()); return !!((x.pmEmail && low(x.pmEmail) === e) || (x.pm && n && low(x.pm) === n)) || !!(" + TR + " && " + TR + ".inChain(x)); }   /* patch APPRTRUST: Super / APM / estimator in the card's chain */", 'ap2 pmIsMe')
    WA = "  if(isAdmin()) return (x.step === 'admin' && !(window._gcOwnRulesCore && window._gcOwnRulesCore.isCoKind(x))) || pmIsMe(x);"
    src = rep(src, WA, "  if(isAdmin()) return (x.step === 'admin' && !(window._gcOwnRulesCore && window._gcOwnRulesCore.isCoKind(x))) || (x.holder && " + TR + " ? (x.step === 'pm' && " + TR + ".waitsOnMe(x)) : pmIsMe(x));   /* patch APPRTRUST: an admin who is the job's PM — unless an APM / super holds it */", 'ap2 waiting admin')
    WP = "  return (x.step === 'pm' && pmIsMe(x)) || officeTakes(x);"
    src = rep(src, WP, "  return (x.step === 'pm' && (x.holder && " + TR + " ? " + TR + ".waitsOnMe(x) : pmIsMe(x))) || (x.step === 'office' && officeMe()) || officeTakes(x);   /* patch APPRTRUST: the holder (Super → APM → PM); step office */", 'ap2 waiting')
    CA = "function canAct(x){ return x.status === 'waiting' && (isAdmin() || officeTakes(x) || (x.step === 'pm' && (pmIsMe(x) || (officeMe() && !adminOnlyKind(x))))); }"
    src = rep(src, CA, "function canAct(x){ return x.status === 'waiting' && (isAdmin() || officeTakes(x) || (x.step === 'office' && officeMe()) || (x.step === 'pm' && (pmIsMe(x) || (officeMe() && !adminOnlyKind(x))))); }   /* patch APPRTRUST: + step office */", 'ap2 canAct')
    # APX: a chain member sees the card; the chain line; his own jobs first; admins: PM cards collapsed
    VIS = "sc.kind === 'pm' ? (samePerson(x.pm, who) || (!sc.preview && x.pmEmail && low(x.pmEmail) === myEmail()) || samePerson(jobPm(x.jobId), who)) : false;"
    src = rep(src, VIS, "sc.kind === 'pm' ? (samePerson(x.pm, who) || (!sc.preview && x.pmEmail && low(x.pmEmail) === myEmail()) || samePerson(jobPm(x.jobId), who) || (!sc.preview && !!(W._gcApprTrust && W._gcApprTrust.inChain(x)))) : false;   /* patch APPRTRUST */", 'apx vis')
    RL = "    + apmLine(r)   /* patch APPRPM */"
    src = rep(src, RL, RL + "\n    + (W._gcApprTrust ? W._gcApprTrust.rowLine(r) : '')   /* patch APPRTRUST: For: Super → APM → PM · now: … · ↩ Undo */", 'apx rowLine')
    SR = "  return sortRows(l);\n}\nfunction opt(v, l, cur){"
    src = rep(src, SR, "  l = sortRows(l);\n  if (sc.kind === 'pm' && !sc.preview) { var mj = function(r){ var x = r.src === 'queue' ? queue().filter(function(y){ return s(y.id) === s(r.id); })[0] : null; return !!(r.mine || (x && W._gcApprTrust && W._gcApprTrust.holderMe(x)) || samePerson(r.pm, myName())); }; l = l.filter(mj).concat(l.filter(function(r){ return !mj(r); })); }   /* patch APPRTRUST: his own job / lead cards first */\n  return l;\n}\nfunction opt(v, l, cur){", 'apx own first')
    CW = "  if (B.coWait && B.coWait.length && W._gcCardSrc) h += W._gcCardSrc.coWaitGroup("
    src = rep(src, CW, "  if (sc.kind === 'admin' && !sc.preview && !UI.f) { var pmc = sortRows(rows.filter(function(r){ return r.step === 'pm' && !r.mine && !r.pmOpt && !PEND[r.key]; })); if (pmc.length) h += '<details class=\"apx-pmc\" data-apx-pmc=\"1\"><summary>👀 PM approvals (' + pmc.length + ') <span style=\"font-weight:400;font-size:12.5px\">— waiting on the job’s PM / APM / super; you may act on any</span></summary>' + pmc.slice(0, 40).map(function(r){ return rowHtml(r, now, 'tab'); }).join('') + '</details>'; }   /* patch APPRTRUST: owners see PM cards only here, collapsed */\n" + CW, 'apx pm collapsed')
    # ⚙ Admin → ⚡ Automations → 🤝 Trust (tools/autopanel_ui.js gets the same line)
    AP = "  html += '</div>';\n  box.innerHTML = html;\n  goLive(box.querySelector('[data-gcap-golive]'), adm, box);"
    src = rep(src, AP, "  html += '<div data-gc-trust-host=\"1\"></div></div>';   /* patch APPRTRUST: 🤝 Trust */\n  box.innerHTML = html;\n  try { if (W._gcApprTrust) W._gcApprTrust.panel(box.querySelector('[data-gc-trust-host]')); } catch (eTr) {}\n  goLive(box.querySelector('[data-gcap-golive]'), adm, box);", 'autopanel trust')
    part = block('apprtrust_block.js', MARK2, '')
    src = src.rstrip('\n') + '\n<script id="gc-patch-apprtrust">\n' + part + '\n</script><!-- /APPRTRUST -->\n'
    print('APPRTRUST: patched')

# ─── PART 3: owner 12/16 (later) — each PM's own Trust, the office only when that PM lets it, marketing → the Marketing Manager,
# the proposal maker + approval escalation ON (the page copy of the automations registry follows netlify/functions/_lib/automations.js) ───
def once(text, old, new, what, done):
    if done in text:
        return text, False
    return rep(text, old, new, what), True
P3 = 0
OT = "function officeTakes(x){ return !!(x && officeMe() && officeKind(x)); }"
src, c = once(src, OT, "function pmOwns(x){ return !!(x && x.step === 'pm' && x.chain && x.chain.length && x.officeMay !== true); }   /* patch APPRTRUST (owner 12/16): the job's people decide; the office only when that PM lets it */\nfunction officeTakes(x){ return !!(x && officeMe() && officeKind(x) && !pmOwns(x)); }", 'ap2 officeTakes', 'function pmOwns(x)'); P3 += c
CA2 = "(x.step === 'pm' && (pmIsMe(x) || (officeMe() && !adminOnlyKind(x))))); }   /* patch APPRTRUST: + step office */"
src, c = once(src, CA2, "(x.step === 'pm' && (pmIsMe(x) || (officeMe() && !adminOnlyKind(x) && !pmOwns(x))))); }   /* patch APPRTRUST: + step office; the office at a PM step only when that PM lets it */", 'ap2 canAct office', '&& !pmOwns(x))))); }'); P3 += c
WA2 = "  if(isAdmin()) return (x.step === 'admin' && !(window._gcOwnRulesCore && window._gcOwnRulesCore.isCoKind(x))) || (x.holder && "
src, c = once(src, WA2, "  if(isAdmin()) return (x.step === 'admin' && !(x.holder && x.holder.role === 'marketing' && !x.mmEsc) && !(window._gcOwnRulesCore && window._gcOwnRulesCore.isCoKind(x))) || (x.step === 'pm' && x.adminMay === true) || (x.holder && ", 'ap2 waiting admin mm', "x.holder.role === 'marketing' && !x.mmEsc"); P3 += c
AUTOS = [
  ("  ['proposal_maker', 'cust', 'C', 0, 0, 'page',", "  ['proposal_maker', 'cust', 'C', 0, 1, 'page',"),
  ("  ['approval_escalation', 'rec', 'C', 0, 0, 'server', 'Approval escalation', 'An admin-step approval waiting 24 h becomes approvable by the office.'],",
   "  ['approval_escalation', 'rec', 'C', 0, 1, 'server', 'Approval escalation', 'Cards that wait move up the ladder: a super\u2019s card at the end of the day \u2192 the APM / PM; an APM\u2019s after 1 business day \u2192 the PM; a PM\u2019s after 1 business day \u2192 \U0001F440 the admins\u2019 watch list (no text); an office card after 24 h \u2192 the admins; a Marketing Manager\u2019s after 3 days \u2192 the admins too. An admin-step approval waiting 24 h becomes approvable by the office.'],")]
for old, new in AUTOS:
    if new not in src:
        src = rep(src, old, new, 'automations page copy'); P3 += 1
print('APPRTRUST part 3: ' + ('patched (%d)' % P3 if P3 else 'already patched'))

# ─── PART 4: DOCBATCH (owner 12/16) — "If I put them on the correct job already, there is nothing to approve" ───
# 📄 Post job files: a person's own customer-portal post is live at once (the automatic intake — it.quiet — still goes through the gate,
# where the server makes ONE card per batch: netlify/functions/portal.js gateQueue / gateMerge)
PJ = "  if (rec && m.dest.customer) Object.assign(rec, { portalShare: true });   /* the customer portal: through the portal's own gate (⏳ ✅ Approvals) — never live by itself */\n"
PJN = PJ + "  if (rec && m.dest.customer && !it.quiet) Object.assign(rec, { portalLive: true, portalLiveAt: now, portalLiveBy: me() });   /* patch DOCBATCH (owner 12/16): a person's own post on the job they picked — no approval; the intake still asks */\n"
if PJN not in src:
    src = rep(src, PJ, PJN, 'post job files live')
    print('DOCBATCH: patched')
else:
    print('DOCBATCH: already patched')

# ─── PART 5: MANUALSEND (owner 12/17) — "if I manually send any document it doesn't have to be approved by me after I send it" ───
# A person's Send IS the approval: the estimate / contract Send and the insurance "🏠 Homeowner update" Send say manual: true (the server
# records it as their click — auto-queue.js); the 📤 Send… / 📚 library papers were already clicks (kind 'document').
P5 = 0
CS = "body: JSON.stringify({ action: 'approval', op: 'queue', kind: 'contract', projectId: pid, "
src, c = once(src, CS, "body: JSON.stringify({ action: 'approval', op: 'queue', manual: true /* MANUALSEND: his Send IS the approval */, kind: 'contract', projectId: pid, ", 'contract send manual', "op: 'queue', manual: true /* MANUALSEND: his Send IS the approval */, kind: 'contract'"); P5 += c
HU = "var body = { action: 'approval', op: 'queue', kind: 'progress_update', projectId: s(c.projectId), ref: 'ins4-' + today(),"
src, c = once(src, HU, "var body = { action: 'approval', op: 'queue', manual: true /* MANUALSEND */, kind: 'progress_update', projectId: s(c.projectId), ref: 'ins4-' + today(),", 'homeowner update manual', "op: 'queue', manual: true /* MANUALSEND */, kind: 'progress_update'"); P5 += c
I4 = 'data-i4go="1">Send for approval</button>'
i4 = src.find(I4)
while i4 >= 0:   # only the 🏠 Homeowner update modal (its Send calls queueHomeowner); the adjuster follow-up keeps its own wording
    if 'queueHomeowner(' in src[i4:i4 + 900]:
        src = src[:i4] + 'data-i4go="1">📤 Send</button>' + src[i4 + len(I4):]; P5 += 1
        break
    i4 = src.find(I4, i4 + 1)
print('MANUALSEND: patched' if P5 else 'MANUALSEND: already patched')

# ─── PART 6: SENDSAY (owner 12/17) — after a person's Send, say what really happened, not "waiting for approval" ───
# window._gcSendSay (tools/apprtrust_block.js) reads the server's answer (sent / scheduled / held / failed / card). The 📤 Send… sheet
# lives in tools/epahud_tail.js too: the same lines change there (kept word for word with the page).
SS = "(window._gcSendSay ? window._gcSendSay"
P6 = [
  ("return { ok: true, where: 'Customer portal post — waiting for approval' };",
   "return { ok: true, where: " + SS + ".say(j, 'The portal post') : 'Customer portal post — waiting for approval') };"),
  ("toast('📤 Sent for approval — it goes to the customer once approved (✅ Approvals).');",
   "toast(" + SS + ".say(j, 'The estimate') : '📤 Sent for approval — it goes to the customer once approved (✅ Approvals).'));"),
  ("toast('✓ \"' + r.t.name + '\" is waiting in ✅ Approvals — it goes to the customer when approved.');",
   "toast(" + SS + ".say(j, '“' + r.t.name + '”') : '✓ \"' + r.t.name + '\" is waiting in ✅ Approvals — it goes to the customer when approved.'));"),
  ("logOn(x, '🏠', 'Homeowner update sent to ✅ Approvals'); }).then(function(){ return j; });",
   "logOn(x, '🏠', j && j.sent ? 'Homeowner update sent' + (j.to ? ' to ' + j.to : '') : j && j.card ? 'Homeowner update waiting in ✅ Approvals' : 'Homeowner update — ' + " + SS + ".say(j, 'The update') : 'queued')); }).then(function(){ return j; });"),
  ("}).then(function(){ ov.remove(); toastA(A, '✓ In ✅ Approvals — the PM, then an admin'); }",
   "}).then(function(j){ ov.remove(); toastA(A, " + SS + ".say(j, 'The homeowner update') : '✓ Sent')); }"),
  ("done('✓ Sent for approval (' + esc(money(tot)) + ') — it shows in ' + esc(s(p && p.client) || 'the customer') + '\\'s portal once it is approved on ✅ Approvals.', 'ok', '✓ Sent for approval');",
   "var say = " + SS + ".say(r, 'The proposal (' + money(tot) + ')', s(p && p.client)) : '✓ Sent for approval'); done(esc(say), 'ok', r.card ? '✓ Sent for approval' : '✓ Sent');"),
]
EP = [
  ("log(pid, k, { act: 'sent', via: 'portal + e-mail — waiting in ✅ Approvals', to: recipient || 'customer', sentVia: 'portal + e-mail (approval)' }); toast('✓ Waiting in ✅ Approvals — it goes to the ' + (recipient || 'customer') + '\\'s portal / e-mail when approved.');",
   "log(pid, k, { act: 'sent', via: " + SS + ".via(j, 'portal + e-mail') : 'portal + e-mail — waiting in ✅ Approvals'), to: recipient || 'customer', sentVia: 'portal + e-mail' }); toast(" + SS + ".say(j, 'It', recipient === 'occupant' ? 'the occupant' : '') : '✓ Waiting in ✅ Approvals — it goes to the ' + (recipient || 'customer') + '\\'s portal / e-mail when approved.'));"),
  ("var via = ch === 'sms' ? 'text with the portal link (approval)' : 'e-mail (approval)'; log(pid, k, { act: 'sent', via: via + ' — waiting in ✅ Approvals', to: recipient || 'customer', sentVia: via }); toast('✓ ' + (ch === 'sms' ? 'Text' : 'E-mail') + ' waiting in ✅ Approvals — it goes when approved.');",
   "var via = ch === 'sms' ? 'text with the portal link' : 'e-mail'; log(pid, k, { act: 'sent', via: " + SS + ".via(j, via) : via + ' — waiting in ✅ Approvals'), to: recipient || 'customer', sentVia: via }); toast(" + SS + ".say(j, ch === 'sms' ? 'The text' : 'The e-mail', recipient === 'occupant' ? 'the occupant' : '') : '✓ ' + (ch === 'sms' ? 'Text' : 'E-mail') + ' waiting in ✅ Approvals — it goes when approved.'));"),
  ("h += opt('email', '✉️', 'E-mail', 'to ' + to + ' — waits in ✅ Approvals');", "h += opt('email', '✉️', 'E-mail', 'to ' + to + ' — goes when you tap it');"),
  ("h += opt('sms', '📱', 'Text a link', 'a secure link to the GrayCo portal — waits in ✅ Approvals');", "h += opt('sms', '📱', 'Text a link', 'a secure link to the GrayCo portal — goes when you tap it');"),
]
n6 = 0
for old, new in P6 + EP:
    if new in src: continue
    src = rep(src, old, new, 'sendsay ' + old[:40]); n6 += 1
epath = os.path.join(HERE, 'epahud_tail.js')
ep = open(epath, encoding='utf-8').read(); ep0 = ep
for old, new in EP:
    if new in ep: continue
    assert ep.count(old) == 1, ('epahud_tail', old[:40]); ep = ep.replace(old, new)
if ep != ep0:
    open(epath, 'w', encoding='utf-8').write(ep); print('epahud_tail.js: SENDSAY lines')
print('SENDSAY: patched' if n6 else 'SENDSAY: already patched')

# tools/autopanel_ui.js — the same 🤝 Trust host (kept in step with the page)
apath = os.path.join(HERE, 'autopanel_ui.js')
au = open(apath, encoding='utf-8').read()
AU = "  html += '</div>';\n  box.innerHTML = html;\n  box.onchange = function(ev){"
if 'data-gc-trust-host' not in au:
    assert au.count(AU) == 1, 'autopanel_ui anchor'
    au = au.replace(AU, "  html += '<div data-gc-trust-host=\"1\"></div></div>';   /* patch APPRTRUST: 🤝 Trust */\n  box.innerHTML = html;\n  try { if (W._gcApprTrust) W._gcApprTrust.panel(box.querySelector('[data-gc-trust-host]')); } catch (eTr) {}\n  box.onchange = function(ev){")
    open(apath, 'w', encoding='utf-8').write(au)
    print('autopanel_ui.js: Trust host added')

if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
