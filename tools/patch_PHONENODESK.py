#!/usr/bin/env python3
"""patch PHONENODESK — a phone never shows the Desk (owner 12/9, iPhone screenshot of the full desk sidebar + Company Dashboard
squeezed onto the phone under the phone bar: "this was on my phone view it shouldn't ever be on there that's an app").
  python3 tools/patch_PHONENODESK.py [repo-dir]
Root cause: GrayCo Field on a phone still offered a way out to the Desk — ☰ More → "🖥 Desk view — The full CRM on this phone",
⚙ Settings → "Use desk view on this phone", the floating 🖥 Desk / old field-app Desk buttons — and patch FIELDDESK's
choose('desk') honoured it on a phone (only crews were held in Field). The Desk on a 390 px phone is the computer layout: its
old phone CSS (the Safari mobile fix) hides the left menu by [class*="sidebar"], but the menu is a bare <aside> now, so the
200 px dark sidebar (☰, logo, Search tabs…, Dashboard, To-Do, …) and the computer Company Dashboard showed with the old
Home / Jobs / Leads / Schedule / More bar and the "📱 Field" pill on top.
What this changes (by the DEVICE only — patch DEVMODE's _gcDevice.phone(): an iPhone / Android phone, also the installed
Home Screen app and "Request Desktop Website"; tablets and computers are unchanged):
  • FIELDDESK choose('desk') on a phone keeps GrayCo Field (a short note: the full desk opens on a computer);
  • the Desk entries are not offered on a phone (☰ More's Desk view, ⚙ Settings' "Use desk view", 🖥 Desk buttons);
  • _gcSetFieldMode(false) on a phone is refused (the old field app's Desk buttons, any other caller);
  • last guard: on a phone the desk's left menu (<aside>) is never drawn.
Kill switch (this device): localStorage gc_phonenodesk_off = "1".
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_PHONENODESK__'
P = os.path.join(ROOT, 'index.html')
t = open(P, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)

# 1. FIELDDESK: which device is a phone (tablets / computers are not)
t = rep(t, """function crewApp(){ try { return !!(W._gcRA && W._gcRA.app() === 'crew'); } catch (e) { return false; } }
""", """function crewApp(){ try { return !!(W._gcRA && W._gcRA.app() === 'crew'); } catch (e) { return false; } }
/* patch PHONENODESK: a PHONE (not a tablet, not a computer) never gets the Desk — "that's an app" (owner 12/9) */
function phoneOnly(){
  if (lsGet('gc_phonenodesk_off') === '1') return false;
  try { if (W._gcDevice && W._gcDevice.phone) return !!W._gcDevice.phone(); } catch (e) {}
  if (uaMobile()) return true;
  var sc = W.screen || {}, sw = Math.min(+sc.width || 9999, +sc.height || 9999);
  return sw > 0 && sw <= 500 && !computerOS() && !deskPointer();
}
var PH = phoneOnly();
if (PH) html().classList.add('gc-phone-nodesk');
""", 'fielddesk crewApp')

# 2. choose('desk') on a phone: stay in GrayCo Field
t = rep(t, """  if (v === 'desk' && crewApp() && phone()) { toast('Crews use GrayCo Field.'); return 'crew'; }""",
"""  if (v === 'desk' && crewApp() && phone()) { toast('Crews use GrayCo Field.'); return 'crew'; }
  if (v === 'desk' && phoneOnly()) {   /* patch PHONENODESK */
    set(''); if (!inField()) { try { toField(); } catch (e) { warn(e); } }
    toast('On a phone GrayCo is the app. The full desk opens on a computer.'); paint(); return 'phone';
  }""", 'fielddesk choose')

# 3. ☰ More: no "Desk view" on a phone
t = rep(t, """function moreItem(){ return '<button type="button" data-gc-view="desk">""",
"""function moreItem(){ if (phoneOnly()) return ''; /* patch PHONENODESK */ return '<button type="button" data-gc-view="desk">""",
    'fielddesk moreItem')

# 4. CSS: on a phone no Desk buttons, and the desk's left menu is never drawn
t = rep(t, """    'html.gc-ra-field #_fmToggle,html.gc-ra-field [data-gc-view]{display:none!important}' +
""", """    'html.gc-ra-field #_fmToggle,html.gc-ra-field [data-gc-view]{display:none!important}' +
    /* patch PHONENODESK */
    'html.gc-phone-nodesk #_fmToggle,html.gc-phone-nodesk [data-gc-view="desk"],html.gc-phone-nodesk #_jpDesk,html.gc-phone-nodesk #_fhDesk,html.gc-phone-nodesk #_gcDeskBtn,' +
    'html.gc-phone-nodesk ._mi[data-a="desk"],html.gc-phone-nodesk .gc-fh-sheet [data-s="desk"],html.gc-phone-nodesk #root aside{display:none!important}' +
""", 'fielddesk css')

# 5. the phone class stays put if something rewrites <html class>
t = rep(t, """function paint(){
  var f = inField(), b = D.getElementById('_fmToggle');
""", """function paint(){
  if (PH && !html().classList.contains('gc-phone-nodesk')) html().classList.add('gc-phone-nodesk');   /* patch PHONENODESK */
  var f = inField(), b = D.getElementById('_fmToggle');
""", 'fielddesk paint')

# 6. API
t = rep(t, """W._gcView = { phone: phone, pref: pref, set: set, choose: choose, headBtn: headBtn, moreItem: moreItem,
""", """W._gcView = { phone: phone, phoneOnly: phoneOnly, pref: pref, set: set, choose: choose, headBtn: headBtn, moreItem: moreItem,
""", 'fielddesk api')

# 7. last script: _gcSetFieldMode(false) (the old field app's Desk buttons, any other caller) is refused on a phone
assert t.endswith('</script>\n'), 'index.html tail'
t += """<script id="gc-patch-phonenodesk">
/* __GC_PATCH_PHONENODESK__ — a phone never shows the Desk: it is the app (owner 12/9).   (patch PHONENODESK, tools/patch_PHONENODESK.py)
   patch FIELDDESK keeps GrayCo Field on choose('desk') and hides the Desk entries on a phone; here the old field app's switch
   (window._gcSetFieldMode) is held too: "off" on a phone does nothing. By the device only (patch DEVMODE's _gcDevice.phone()).
   Kill switch (this device): localStorage gc_phonenodesk_off = "1". */
(function(W){
'use strict';
if (W.__GC_PATCH_PHONENODESK__) return; W.__GC_PATCH_PHONENODESK__ = true;
try {
  var V = W._gcView, f = W._gcSetFieldMode;
  if (!V || typeof V.phoneOnly !== 'function' || typeof f !== 'function' || f.__gcPnd) return;
  var g = function(on){ if (!on && V.phoneOnly()) return; return f.apply(this, arguments); };
  g.__gcPnd = true; W._gcSetFieldMode = g;
} catch (e) { try { console.warn('[GC PHONENODESK]', e && e.message || e); } catch (x) {} }
})(window);
</script>
"""
assert t.count('<script id="gc-patch-phonenodesk">') == 1
open(P, 'w', encoding='utf-8').write(t)
print('patched PHONENODESK')
