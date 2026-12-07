#!/usr/bin/env python3
"""JOBBTNS: dead taps and a page error on the phone's Job page (weekly role sweep, estimator), and desk lag.

1. ✏️ Job info (_gcOpenJobProfile) and 📈 Update Progress (_gcOpenFieldProgress) are built with fixed element ids and
   wired with document.getElementById. The phone's Home / ‹ Back leaves an earlier copy of the same screen in the page
   (hidden under the Home), so a second open wired its buttons to the OLD copy's elements: 💬 Post Update read the old
   (empty) box, 📲 Text Address got no handler, the % quick-set buttons moved the hidden copy's number. Now a new open
   takes the earlier copy of the same screen off the page first (one copy, its ids unique).
   💬 Post Update with nothing typed says so in the page (and puts the cursor in the box) instead of doing nothing;
   📲 Text Address / 📞 Call open the Messages / phone link through a real link tap (as the job page's Call / Text do).
2. ✨ New change order: the change-order form looked its box up in the page, but the ‹ Back helper takes the whole form
   off the page when it closes it, so the next open threw (innerHTML of null). It now uses its own box (put back on the
   page first).
"""
import sys
M = '/* JOBBTNS */'

R = [
  # 1a. Job info: one copy
  ("    var cemail=job.clientEmail||job.customerEmail||job.email||'';\n\n    var ov=document.createElement('div');\n",
   "    var cemail=job.clientEmail||job.customerEmail||job.email||'';\n\n"
   "    /* JOBBTNS */ Array.prototype.forEach.call(document.querySelectorAll('[data-gc-jprof]'), function(o){ try{ o.remove(); }catch(_e){} });   /* an earlier copy left under the Home: its ids would take this one's buttons */\n"
   "    var ov=document.createElement('div'); ov.setAttribute('data-gc-jprof','1');\n"),
  # 1b. Update Progress: one copy
  ("    ov.appendChild(card); document.body.appendChild(ov);\n    ov.onclick=function(e){ if(e.target===ov) ov.remove(); };\n\n    var selectedId = preselectId || null;",
   "    /* JOBBTNS */ Array.prototype.forEach.call(document.querySelectorAll('[data-gc-fprog]'), function(o){ try{ o.remove(); }catch(_e){} });   /* an earlier copy left under the Home: its ids would take this one's buttons */\n"
   "    ov.setAttribute('data-gc-fprog','1');\n"
   "    ov.appendChild(card); document.body.appendChild(ov);\n    ov.onclick=function(e){ if(e.target===ov) ov.remove(); };\n\n    var selectedId = preselectId || null;"),
  # 1c. Call: a real link tap
  ("    if(callBtn) callBtn.onclick=function(){ window.location.href='tel:'+cphone.replace(/[^0-9+]/g,''); };",
   "    function _jbLink(u){ /* JOBBTNS: a real link tap (the installed app hands tel: / sms: to the phone) */ var a=document.createElement('a'); a.href=u; a.style.display='none'; document.body.appendChild(a); try{ a.click(); }finally{ a.remove(); } }\n"
   "    if(callBtn) callBtn.onclick=function(){ _jbLink('tel:'+cphone.replace(/[^0-9+]/g,'')); };"),
  # 1d. Post Update with nothing typed
  ("        if(!t){ return; }\n        var me=''; try{ me=localStorage.getItem('grayco_user')||''; }catch(e){}\n        var u={text:t, by:me, at:new Date().toISOString()};",
   "        if(!t){ /* JOBBTNS: say so, in the page */ var bx=document.getElementById('_jpUpdateText'); if(bx){ bx.style.borderColor='#f59e0b'; bx.placeholder='Type the update here first, then tap Post Update.'; try{ bx.focus(); }catch(_e){} } var hn=document.getElementById('_jpUpdateHint'); if(!hn){ hn=document.createElement('div'); hn.id='_jpUpdateHint'; hn.setAttribute('role','status'); hn.style.cssText='color:#fbbf24;font-size:12px;margin-top:6px;'; ub.parentNode.insertBefore(hn, ub.nextSibling); } hn.textContent='Type the update first.'; return; }\n"
   "        var me=''; try{ me=localStorage.getItem('grayco_user')||''; }catch(e){}\n        var u={text:t, by:me, at:new Date().toISOString()};"),
  # 1e. Text Address: a real link tap
  ("      window.location.href='sms:'+(/(iPhone|iPad|Macintosh)/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg);",
   "      _jbLink('sms:'+(/(iPhone|iPad|Macintosh)/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg));   /* JOBBTNS */"),
  # 2. New change order: its own box
  ("  var box = document.getElementById('gc-addco-box');\n",
   "  /* JOBBTNS: its own box — the ‹ Back helper may have taken the form off the page (the page lookup then gave null) */\n"
   "  var box = overlay.querySelector('#gc-addco-box');\n"
   "  if(!box){ overlay.innerHTML = '<div id=\"gc-addco-box\"></div>'; box = overlay.firstChild; }\n"
   "  if(!overlay.isConnected) document.body.appendChild(overlay);\n"),
]


GROUPS = [('/* JOBBTNS */', R)]


def fix(path):
    t = open(path, encoding='utf-8').read()
    done = 0
    for mark, reps in GROUPS:
        # each group is applied once: its first new text (with its marker) shows it is in
        if reps[0][1] in t:
            print(path, mark, 'already patched'); continue
        for a, b in reps:
            n = t.count(a)
            assert n == 1, (path, a[:60], n)
        for a, b in reps:
            t = t.replace(a, b)
        done += 1; print(path, mark, 'patched')
    if done:
        open(path, 'w', encoding='utf-8').write(t)


if __name__ == '__main__':
    fix(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
