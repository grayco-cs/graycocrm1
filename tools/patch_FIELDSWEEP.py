#!/usr/bin/env python3
"""Idempotent patch FIELDSWEEP — GrayCo Field fixes found by the weekly test sweep (r134).

  python3 tools/patch_FIELDSWEEP.py [index.html]

1. "All jobs" opened right after switching to Field was replaced by the Field Home a moment later (FIELDDESK: the job list's
   Desk button was gone on a computer). The old field app's 1-second watch puts the Home up 250 ms after it sees Field turn on;
   when something is already on the screen by then (the Home itself, the job list, a job page) it now leaves it alone.

2. PHONEUI: the GrayCo Field header kept its padding under the phone's status bar only when the safe-area look happened to run
   while the Home was there (it runs for 3 s after a screen is added). The Home is now drawn sooner (FIELDSIMPLE2), so it often came
   after that look and its header text sat under the status bar. A new / redrawn Field Home header now asks for that look itself.
3. ESTFLOW / PROPFIX job papers on a phone: 🖨 Print printed through a hidden frame, so on a phone nothing showed (FIELDALL: DEAD) and
   an installed iPhone app gives no print sheet that way. On a phone (or in GrayCo Field) 🖨 Print opens the paper in the CRM's own
   viewer, whose 🖨 Print / 📤 Share are a tap away. A computer prints as before.
5. SUP1099: a 1099 contractor's 💎 menu still showed the "Pay & Commissions" heading over the pay items it hides. A 💎 heading
   whose words are about pay is hidden with them when every item under it is hidden (shown again for anyone else).
4. tools/fieldsimple.js copied in again (FIELDSWEEP: the admin's phone sheets stop above the bottom bar).
6. Job Messages: two people sending at the same moment both read the cloud before either wrote, so the later write left the
   other's message out (SAVES "both at once", before r132 too). After a send the cloud copy is read again a moment later; a
   message of mine that is missing is merged back and sent (up to 3 times).
7. SAVES_fail "outage + reload": an estimate refused during an outage was marked "reached the cloud" right after the reload, so
   the desk stopped saying it was not saved. Start-up (STUCKFIX) holds writes of the estimate lists until they are loaded and
   answers them 201 itself (x-gc-held, nothing sent); the sync took that answer as delivered. While such a list is held, the
   answer no longer clears "not saved"; the real upload after the load does.
8. NOTIFYPROF: the 🔔 section read the profile's e-mail from its box's whole text; when the ✉️ e-mail button (_gcMailIco) was
   put in the box first, the address became "…com✉️" and the section said "Not an active staff member" until the profile was
   drawn again (a race; it lost more often since r133). Only the address is read now (tools/notifyprof_block.js too).
9. SUP1099: the only item left under "Pay & Commissions" for a 1099 contractor was 📄 1099 Reports — the company's report of what
   each sub was paid (a non-PM opens the full list). It is hidden for him with the other pay items, so the heading goes too.
10. PHONEUI (after 2): asking for the 3 s look still left the header under the status bar in most runs (on r132 too): the Home is
   drawn while the status bar still reads 0 (it is measured again only after 5 s), so the look found nothing to do. The Home's own
   sticky header (.fh-top) is now padded at once; a status bar that reads 0 is measured again right then (and the header looked
   at once more after 5.2 s).

Idempotent: a re-run prints "already patched". Every anchor is asserted to occur exactly once.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t0 = open(path, encoding='utf-8').read()
t = t0

def rep(t, a, b, mark, name):
    if mark in t:
        return t
    assert t.count(a) == 1, '%s: anchor found %d times' % (name, t.count(a))
    print(name)
    return t.replace(a, b)

# 1. FIELDDESK: the old field app's "Field just turned on → Home" does not cover a screen that is already up
M1 = '/* __GC_PATCH_FIELDSWEEP__ 1 */'
A1 = "  setInterval(function(){ var f=isField(); if(f&&!_was){ injectCSS(); buildTabs(); setTimeout(window._gcFieldHome,250); } _was=f; }, 1000);\n"
B1 = ("  setInterval(function(){ var f=isField(); if(f&&!_was){ injectCSS(); buildTabs(); setTimeout(function(){ if(!isField()||document.querySelector('#_gcJobPick,#_gcJobDash')) return; window._gcFieldHome(); },250); } _was=f; }, 1000);"
      "   " + M1 + " /* patch FIELDSWEEP: not over the Home / job list / job page already on the screen (an \"All jobs\" tapped right after Field turned on stayed) */\n")
t = rep(t, A1, B1, M1, 'FIELDDESK: the Field Home no longer covers a screen already up')

# 2. PHONEUI: a new / redrawn Field Home header asks for the safe-area look (index.html and tools/phoneui_block.html)
M2 = '/* __GC_PATCH_FIELDSWEEP__ 2 */'
A2 = "    if (home && !home.__puMo) { try { home.__puMo = new MO(function(){ try { homeCard(); head(); } catch (e) {} }); home.__puMo.observe(home, { childList: true }); } catch (e) {} }\n"
B2 = A2 + ("    if (home) { var tp0 = home.querySelector(':scope > .fh-top'); if (tp0 && !tp0.hasAttribute('data-gc-sa') && !tp0.__puSafe) { tp0.__puSafe = 1; safeUntil = Date.now() + 3000; soon(); } }   " + M2 +
           " /* patch FIELDSWEEP: a Field Home header drawn after the 3 s look (the Home comes sooner now) still gets below the status bar */\n")

# 3. ESTFLOW job papers: 🖨 Print on a phone opens the CRM's viewer (index.html and tools/estflow.js)
M3 = '/* __GC_PATCH_FIELDSWEEP__ 3 */'
A3 = "  if (a === 'dl' || a === 'pr') { b.disabled = true; make(pid, id)"
B3 = ("  if (a === 'pr' && d && (D.documentElement.classList.contains('_fieldmode') || (W.innerWidth || 9999) <= 600)) { b.disabled = true; openDoc(pid, k, d).then(function(ok){ b.disabled = false; if (!ok) flash(h, (d.name || 'That paper') + ' could not be opened here — reload and try again.'); }); return; }   " + M3 +
      " /* patch FIELDSWEEP: on a phone 🖨 Print opens the paper in the CRM's viewer (its 🖨 Print / 📤 Share a tap away) — a hidden print frame showed nothing */\n" + A3)

t = rep(t, A2, B2, M2, 'PHONEUI: the Field Home header asks for the safe-area look')
t = rep(t, A3, B3, M3, 'ESTFLOW: 🖨 Print on a phone opens the viewer')

# 5. SUP1099: a pay heading in the 💎 menu goes with its hidden items (index.html and tools/sup1099_tail.js)
M5 = '/* __GC_PATCH_FIELDSWEEP__ 5 */'
A5 = '  /* a "PENDING PAY" figure on the desk dashboard (the tile around the label) — every 4th tick (a phone\'s lighter) */\n'
B5 = ("  /* patch FIELDSWEEP: a 💎 menu heading about pay (Pay & Commissions) goes too when every item under it is hidden */   " + M5 + "\n"
      "  Array.prototype.forEach.call(D.querySelectorAll('.gc-hub-sec'), function(h){\n"
      "    if (h.hasAttribute('data-gc1099-hid') || !PAY_RX.test(s(h.textContent))) return;\n"
      "    for (var n = h.nextElementSibling; n && !n.classList.contains('gc-hub-sec'); n = n.nextElementSibling) if (n.style.display !== 'none') return;\n"
      "    h.setAttribute('data-gc1099-hid', h.style.display || '-'); h.style.display = 'none';\n"
      "  });\n" + A5)
t = rep(t, A5, B5, M5, 'SUP1099: the pay heading of the 💎 menu goes with its items')

# 6. Job Messages: two people sending at the same moment — the later write dropped the other's message (SAVES "both at once")
M6 = '/* __GC_PATCH_FIELDSWEEP__ 6 */'
A6a = "        .then(function(r){ if(!r || !r.ok) _failed('HTTP '+(r && r.status)); }, function(e){ _failed(String(e && e.message || e)); });\n"
B6a = ("        .then(function(r){ if(!r || !r.ok) _failed('HTTP '+(r && r.status)); else if(_jmVer>0){ _jmVer--; setTimeout(function(){ pullMsgs(); }, 1200+Math.floor(Math.random()*1800)); } }, function(e){ _failed(String(e && e.message || e)); });   " + M6 +
       " /* patch FIELDSWEEP: a sent message is looked for in the cloud a moment later — another person's send at the same moment (read before mine was there) wrote over it; the read puts it back (up to 3 times) */\n")
A6b = "    }; _afterPull.__pushes=true;   /* FIELDFIX3: this pull is followed by its own push */\n"
B6b = "    }; _afterPull.__pushes=true;   /* FIELDFIX3: this pull is followed by its own push */\n    _jmVer=3;   /* patch FIELDSWEEP: and checked after it (see pushMsgs) */\n"
A6c = "          if(_unsent && !(cb && cb.__pushes)) pushMsgs();\n"
B6c = "          if(_unsent && !(cb && cb.__pushes)) pushMsgs(); else if(!_unsent && !(cb && cb.__pushes)) _jmVer=0;   /* patch FIELDSWEEP: all of mine are there — no more checks */\n"
A6d = "  function pushMsgs(){\n    var payload=JSON.stringify(getMsgs());\n"
B6d = "  var _jmVer=0;   /* patch FIELDSWEEP: checks left after my send */\n" + A6d
if M6 not in t:
    for a, b, nm in ((A6a, B6a, 'a'), (A6b, B6b, 'b'), (A6c, B6c, 'c'), (A6d, B6d, 'd')):
        assert t.count(a) == 1, 'job messages %s: anchor found %d times' % (nm, t.count(a))
        t = t.replace(a, b)
    print('Job Messages: a message written over by a send at the same moment is put back')

# 7. SAVES: a save held back by STUCKFIX at start-up (answered 201 by the page itself, x-gc-held) is not "reached the cloud"
M7 = '/* __GC_PATCH_FIELDSWEEP__ 7 */'
A7 = "function _gcsvOk(k){ if(_skSent[k]){ delete _skSent[k]; _skSave(); }"
B7 = ("function _gcsvOk(k){ try{ var _hv = window._gcHeavy; if(_hv && !_hv.loaded() && _hv.state().held.some(function(x){ return String(x[2]).replace(/__(chunk\\d+|manifest)$/, '') === k; })) return; }catch(_he){}   " + M7 +
      " /* patch FIELDSWEEP: held back at start-up (STUCKFIX's own 201) — not sent, so still \"not saved\" until it really goes up */\n"
      "  if(_skSent[k]){ delete _skSent[k]; _skSave(); }")
t = rep(t, A7, B7, M7, 'SAVES: a save held at start-up is not taken as sent')

# 8. NOTIFYPROF: the profile's e-mail is read without the ✉️ e-mail button another patch adds inside the same box
M8 = '/* __GC_PATCH_FIELDSWEEP__ 8 */'
A8 = "  var sp = boxEl.querySelectorAll('span'); for (var i = 0; i < sp.length; i++) { if (s(sp[i].textContent) === 'Email') { var v = sp[i].nextElementSibling; var t = s(v && v.textContent); if (/@/.test(t)) return t.toLowerCase(); } }\n"
B8 = ("  var sp = boxEl.querySelectorAll('span'); for (var i = 0; i < sp.length; i++) { if (s(sp[i].textContent) === 'Email') { var v = sp[i].nextElementSibling; var t = s(v && v.textContent).match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}/); if (t) return t[0].toLowerCase(); } }   " + M8 +
      " /* patch FIELDSWEEP: the address only — the ✉️ e-mail button (_gcMailIco) put in the same box made it \"…com✉️\" (\"Not an active staff member\") */\n")
t = rep(t, A8, B8, M8, 'NOTIFYPROF: the profile e-mail without the ✉️ button')

# 9. SUP1099: the company's 📄 1099 Reports (what every sub was paid) is not on a 1099 contractor's 💎 menu either
M9 = '/* __GC_PATCH_FIELDSWEEP__ 9 */'
A9 = "  /* patch FIELDSWEEP: a 💎 menu heading about pay (Pay & Commissions) goes too when every item under it is hidden */   " + M5 + "\n"
B9 = ("  /* patch FIELDSWEEP: 📄 1099 Reports (the company's — what each sub we pay was paid) is pay information too */   " + M9 + "\n"
      "  Array.prototype.forEach.call(D.querySelectorAll('.gc-hub-item,#_gc1099Btn'), function(el){\n"
      "    if (el.hasAttribute('data-gc1099-hid') || !/\\b1099 reports?\\b/i.test(s(el.textContent))) return;\n"
      "    el.setAttribute('data-gc1099-hid', el.style.display || '-'); el.style.display = 'none';\n"
      "  });\n" + A9)
t = rep(t, A9, B9, M9, 'SUP1099: no company 1099 Reports on a contractor\'s 💎 menu')

# 10. PHONEUI: the new Field Home header gets its status-bar padding at once (item 2 only asked for the 3 s look, which could miss it)
M10 = '/* __GC_PATCH_FIELDSWEEP__ 10 */'
A10 = "    if (home) { var tp0 = home.querySelector(':scope > .fh-top'); if (tp0 && !tp0.hasAttribute('data-gc-sa') && !tp0.__puSafe) { tp0.__puSafe = 1; safeUntil = Date.now() + 3000; soon(); } }   " + M2
B10 = ("    if (home) { var tp0 = home.querySelector(':scope > .fh-top'); if (tp0 && !tp0.hasAttribute('data-gc-sa')) { if (sat() >= 4 || (satAt = 0, sat()) >= 4) { if (cs(tp0).position === 'sticky') padTop(tp0); } else if (!tp0.__puSafe) { tp0.__puSafe = 1; ST.call(W, function(){ if (tp0.isConnected) homeCard(); }, 5200); } } }   " + M10 +
       " /* patch FIELDSWEEP: the Home's own sticky header is padded below the status bar as soon as it is drawn; while the status bar"
       " reads 0 it is measured again now (not 5 s later — it can come after the first layout), and once more after 5.2 s */   " + M2)
t = rep(t, A10, B10, M10, 'PHONEUI: the Field Home header padded as soon as it is drawn')

# 4. tools/fieldsimple.js, word for word (as patch_FIELDSIMPLE2.py does)
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
st = '<script id="gc-patch-fieldsimple">\n'
assert t.count(st) == 1, 'gc-patch-fieldsimple: script found %d times' % t.count(st)
fs_new = open(os.path.join(ROOT, 'tools', 'fieldsimple.js'), encoding='utf-8').read()
i = t.index(st) + len(st); j = t.index('</script>', i)
if t[i:j] != fs_new:
    assert t[i:j].split('\n', 1)[0] == fs_new.split('\n', 1)[0] and '</script' not in fs_new, 'fieldsimple.js: not the same block'
    t = t[:i] + fs_new + t[j:]; print('fieldsimple.js: copied in')

# the source files keep the same text
for rel, a, b, m in (('tools/phoneui_block.html', A2, B2, M2), ('tools/estflow.js', A3, B3, M3), ('tools/sup1099_tail.js', A5, B5, M5), ('tools/notifyprof_block.js', A8, B8, M8), ('tools/sup1099_tail.js', A9, B9, M9), ('tools/phoneui_block.html', A10, B10, M10)):
    fp = os.path.join(ROOT, rel)
    if not os.path.exists(fp): continue
    src = open(fp, encoding='utf-8').read()
    if m in src: continue
    assert src.count(a) == 1, '%s: anchor found %d times' % (rel, src.count(a))
    open(fp, 'w', encoding='utf-8').write(src.replace(a, b)); print(rel + ': updated')

if t == t0:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(t)
    print('patched ' + path)
