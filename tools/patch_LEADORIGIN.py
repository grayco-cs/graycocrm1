#!/usr/bin/env python3
"""patch LEADORIGIN (owner 12/16): a lead is GrayCo's unless a PM marks it as his own and an admin approves; every lead says how it came in;
office → admin → assigned; a quiet trail and a quiet daily check.

  python3 tools/patch_LEADORIGIN.py [index.html]

Owner (12/16), on three leads assigned to a PM that all showed as his own (he says GrayCo gave him two): "make sure we can qualify the
default as GrayCo … go through the steps to get these leads in our system correctly whether this was google, website, phone call at office
… trace every lead and its activity … check it all silently and put things in correct places, all within the CRM." + "when the PM enters
the lead in he checks his lead and if it's a GrayCo lead for sure it's already marked GrayCo lead." + "office should put a lead into the
system from phone calls and then send to admin for approval or send to PM … give her permission to assign whatever."

Why it happened: stamp() (patch LEADHOLD / PMTRACK) and LEADSRC2 atCreate made a lead typed in by a PM-role person, with no earlier record,
"own lead — confirm" with the source "Self-generated (<PM>)" and the PM on it — a lead the office phoned to him has no earlier record.

What changes (index.html)
  · <script id="gc-patch-leadorigin">: netlify/functions/_lib/lead-origin.js word for word (window.GCLeadOrigin, between
    LEADORIGIN-CORE-BEGIN / -END) + tools/leadorigin_ui.js (window.GCLeadOriginUI).
  · stamp() and LEADSRC2 atCreate: a new LEAD goes through GCLeadOriginUI.onCreate — never PM-own by itself (the old own-lead fields are
    archived on the lead's originWas), the channel, who took it in, the trail; the form's "This is my own lead" → pending admin OK.
  · the GrayCo Photos → lead path: a CompanyCam lead is GrayCo's (the same rule).
  · the Leads table chip: the channel instead of "Manual"; "👤 PM's own ✓" only when approved.
A second run prints "already patched" (the block is refreshed when lead-origin.js / leadorigin_ui.js changed)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/*LEADORIGIN*/'
OPEN = '<script id="gc-patch-leadorigin">'
CLOSE = '</script><!-- /LEADORIGIN -->'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b):
    n = t.count(a)
    if n != 1: raise SystemExit('LEADORIGIN: anchor found %d times: %r' % (n, a[:90]))
    return t.replace(a, b)

src = open(path, encoding='utf-8').read()
core = rd('netlify/functions/_lib/lead-origin.js')
ui = rd('tools/leadorigin_ui.js')
for part in (core, ui):
    if '</script' in part.lower(): raise SystemExit('LEADORIGIN: a part holds </script>')
block = OPEN + '\n/* __GC_PATCH_LEADORIGIN__ (patch LEADORIGIN) — netlify/functions/_lib/lead-origin.js, inlined word for word: */\n' + core + '\n' + ui + '\n' + CLOSE

changed = False
if MARK not in src:
    # 1. stamp(): a new lead goes through the origin rule (after the PMTRACK / LEADHOLD fields, before the history line)
    src = once(src, """  try { if (W.GCPmTrackCore) o = W.GCPmTrackCore.withHistory(r, o, { auto: 'entered by hand (' + m.name + ')', why: s(o.leadSourceWhy) }, at); } catch (e) {}   /* patch PMTRACK */""",
"""  if (kind === 'lead' && W.GCLeadOriginUI) { try { o = W.GCLeadOriginUI.onCreate(o); } catch (e) {} }   /*LEADORIGIN*/ /* owner 12/16: a lead is GrayCo's unless a PM marks it as his own and an admin approves */
  try { if (W.GCPmTrackCore) o = W.GCPmTrackCore.withHistory(r, o, { auto: 'entered by hand (' + m.name + ')', why: s(o.leadSourceWhy) }, at); } catch (e) {}   /* patch PMTRACK */""")
    # 2. LEADSRC2 atCreate (📋 Paste, 🎤 Speak, 📅 New appointment → a new lead)
    src = once(src, """    o.createdBy = o.createdBy || m.name; o.leadSrcMade = s(via || kind) || 'made';""",
"""    if (kind === 'lead' && W.GCLeadOriginUI) { try { o = W.GCLeadOriginUI.onCreate(o); } catch (e) {} }   /*LEADORIGIN*/
    o.createdBy = o.createdBy || m.name; o.leadSrcMade = s(via || kind) || 'made';""")
    # 3. GrayCo Photos → lead: CompanyCam is a GrayCo channel
    src = once(src, """      lead.assignLog = PTk.diffEntries({}, lead, { auto: 'GrayCo Photos → lead', why: _lc.why }); } } catch (e) {}""",
"""      lead.assignLog = PTk.diffEntries({}, lead, { auto: 'GrayCo Photos → lead', why: _lc.why }); } } catch (e) {}
  try { if (window.GCLeadOrigin) { var _go = window.GCLeadOrigin.atCreate(lead, null, {}, {}).lead; Object.keys(_go).forEach(function(k){ lead[k] = _go[k]; }); } } catch (e) {}   /*LEADORIGIN*/ /* a CompanyCam lead is GrayCo's */""")
    # 4. the Leads table chip
    src = once(src, """function chanBadge(l, big){ var c = CHAN_BY[chanOf(l)] || CHAN_BY.unknown,""",
"""function chanBadge(l, big){ var _lo = ''; try { if (W.GCLeadOriginUI) _lo = W.GCLeadOriginUI.badge(l, big, chanOf(l)); } catch (e) {} if (_lo) return _lo; return chanBadge0(l, big) + (W.GCLeadOriginUI ? W.GCLeadOriginUI.ownChip(l) : ''); }   /*LEADORIGIN*/ /* the channel ("☎️ Office call") instead of "Manual"; "👤 PM's own ✓" only when approved */
function chanBadge0(l, big){ var c = CHAN_BY[chanOf(l)] || CHAN_BY.unknown,""")
    changed = True

# 5. the block (refreshed when its sources changed)
i = src.find(OPEN)
if i < 0:
    src = src.rstrip('\n') + '\n' + block + '\n'
    changed = True
else:
    j = src.find(CLOSE, i)
    if j < 0: raise SystemExit('LEADORIGIN: block end missing')
    cur = src[i:j + len(CLOSE)]
    if cur != block:
        src = src[:i] + block + src[j + len(CLOSE):]
        changed = True

# 6. tools/leadsrc2_tail.js is the LEADSRC2 block word for word: the same atCreate line
tail = os.path.join(ROOT, 'tools', 'leadsrc2_tail.js')
if os.path.exists(tail) and path == os.path.join(ROOT, 'index.html'):
    tt = open(tail, encoding='utf-8').read()
    if MARK not in tt:
        tt = once(tt, """    o.createdBy = o.createdBy || m.name; o.leadSrcMade = s(via || kind) || 'made';""",
"""    if (kind === 'lead' && W.GCLeadOriginUI) { try { o = W.GCLeadOriginUI.onCreate(o); } catch (e) {} }   /*LEADORIGIN*/
    o.createdBy = o.createdBy || m.name; o.leadSrcMade = s(via || kind) || 'made';""")
        open(tail, 'w', encoding='utf-8').write(tt)
        changed = True

if not changed:
    print('LEADORIGIN: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('LEADORIGIN: patched')
