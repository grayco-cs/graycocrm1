#!/usr/bin/env python3
"""patch GBAR: the "Connect your Google account" bar shows on the Dashboard only, plain white. It was fixed over the bottom of every page and
covered the buttons under it (a new PM could not press "Next → Review" on Launch Job). Google stays one tap away in Settings
(Google Calendar and Drive). Its two browser pop-ups are in-page notes now. Idempotent."""
import os, sys
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch GBAR' in t: print('GBAR already patched'); sys.exit(0)
def ed(a, b):
    global t
    if t.count(a) != 1: sys.exit('GBAR: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
ed("  function showBanner(){\n    if(window._gcIsMM",
   """  function onDash(){ try{ return (localStorage.getItem('grayco_view')||'dashboard')==='dashboard'; }catch(e){ return false; } }   /* patch GBAR: the Dashboard only — it covered the buttons at the bottom of the other pages */
  document.addEventListener('click', function(){ if(document.getElementById('_gConnBar')) [350,1500].forEach(function(ms){ setTimeout(function(){ var b=document.getElementById('_gConnBar'); if(b && !onDash()) b.remove(); }, ms); }); }, true);
  function showBanner(){
    if(!onDash()){ var _nd=document.getElementById('_gConnBar'); if(_nd) _nd.remove(); return; }
    if(window._gcIsMM""")
ed("z-index:100085;background:#0f1d2f;color:#fff;padding:10px 14px;", "z-index:100085;background:#fff;color:#1e293b;border-top:1px solid #d5dbe5;padding:10px 14px;")
ed("""id="_gConnGmail" style="background:#7c3aed;color:#fff;border:none;""", """id="_gConnGmail" style="background:#fff;color:#1e293b;border:1px solid #cbd5e1;""")
ed("""id="_gConnLater" style="background:transparent;color:#9fb4cc;border:1px solid #33507a;""", """id="_gConnLater" style="background:#fff;color:#475569;border:1px solid #cbd5e1;""")
ed("      alert('\\u2713 Your invoices & emails will now open in your Gmail to review and send.');", "      if(window._gcFoNote) window._gcFoNote('\\u2713 Your invoices & emails will now open in your Gmail to review and send.');")
ed("        else { alert('Google connect isn\\u2019t available yet.'); }", "        else if(window._gcFoNote) window._gcFoNote('Google connect isn\\u2019t available yet.');")
ed("      }catch(e){ alert('Could not start Google connect: '+e); }\n    };\n    document.getElementById('_gConnLater')", "      }catch(e){ if(window._gcFoNote) window._gcFoNote('Could not start Google connect. Try again in Settings.'); }\n    };\n    document.getElementById('_gConnLater')")
open(P, 'w', encoding='utf-8', newline='').write(t); print('GBAR patched')
