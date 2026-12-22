"""patch ESTPAGE (owner 12/22: "the estimate builder: I don't like the look that makes it feel like a pop up with the navy up top.
Make it look more like it's the right page" — the manual estimate builder, not the plan builder):
 - the dark bar on top is gone: the estimate's name is the page's heading, on the page's own background, with the same white
   buttons and purple main button as the Estimates list it opens from
 - no frame, no shadow, no gold/navy; the tabs and the main buttons use the CRM's purple
 - the "Bidding to" line and the Estimate type box have their spacing back (the builder's own reset was taking it away)
 - on a phone: the name is no longer under the top strip, and "← All estimates" is there (Back only went Home)
No field, price or save changes."""
import sys
P = 'index.html'; src = open(P, encoding='utf-8').read()
if '/*ESTPAGE' in src: print('already patched'); sys.exit(0)
def rep(a, b, n=1):
    global src
    c = src.count(a); assert c == n, (a[:90], c); src = src.replace(a, b)

# the skin: the CRM's purple instead of navy, the page's own background
rep("#gc-est-overlay{--text:#0F1D2F;--text2:#5B6778;--bg2:#F4F6FA;--bg3:#E9EDF3;--bdr:rgba(15,29,47,.10);--bdr2:rgba(15,29,47,.20);--gold:#D4A017;--navy:#0F1D2F;background:#E9EDF3 !important}",
    "#gc-est-overlay{--text:#111827;--text2:#4b5563;--bg2:#f8fafc;--bg3:#f1f5f9;--bdr:#e2e8f0;--bdr2:#cbd5e1;--gold:#241968;--navy:#241968;background:#f8fafc !important}")
rep("#gc-est-bar{background:#0F1D2F !important;border-bottom:3px solid #D4A017 !important}",
"""/*ESTPAGE — a page of the CRM, not a pop-up (owner 12/22) */
#gc-est-overlay #gc-est-bar{background:#f8fafc !important;border-bottom:1px solid #e2e8f0 !important;padding:12px 14px;gap:8px 12px;flex-wrap:wrap}
#gc-est-overlay #gc-est-bar>button:first-child{background:#fff !important;border:1px solid #cbd5e1 !important;color:#0f172a !important;border-radius:8px !important;padding:8px 12px !important;font:700 13px Inter,Arial,sans-serif !important}
#gc-est-overlay #gc-est-bar>button:first-child+span{color:#0f172a !important;font:800 22px/1.25 Inter,'Segoe UI',Arial,sans-serif !important;overflow-wrap:anywhere;min-width:0}
#gc-est-overlay #gc-est-bar>button:first-child+span+span{color:#4b5563 !important;font-size:13px !important;margin-left:0 !important}
#gc-est-overlay #gc-est-bar #gc-est3-acts{flex-basis:auto}
#gc-est-overlay #gcbs-est-strip{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 14px;background:#fff;color:#111827;font:13px Inter,Arial,sans-serif;border-bottom:1px solid #e2e8f0;flex-shrink:0}
#gc-est-overlay #gcbs-est-strip button{padding:6px 11px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;font:700 12px Inter,Arial,sans-serif;cursor:pointer}
html.gc-pu-app.gc-pu-head #gc-est-overlay.gc-rp-tab.gc-pu-page{padding-top:var(--gc-pu-hh,56px)!important}
html.gc-pu-app.gc-pu-head #gc-est-overlay.gc-rp-tab>.gc-pu-bar{display:none!important}
html.gc-pu-app #gc-est-overlay.gc-rp-tab.gc-pu-page #gc-est-bar>button.gc-pu-hide:first-child{display:inline-block!important}
#gc-est-overlay .etc-strip{margin:0 0 .875rem;padding:12px 16px;border:1px solid #e2e8f0;border-left:4px solid #241968;border-radius:12px}
#gc-est-overlay .etc-strip .etc-sl,#gc-est-overlay .etc-strip .etc-chips{margin-bottom:8px}
#gc-est-overlay .etc-chip{padding:6px 14px}
#gc-est-overlay .etc-chip.on{background:#241968;border-color:#241968}
#gc-est-overlay .etc-b{padding:5px 11px}
#gc-est-overlay .etc-r{margin:6px 0}
#gc-est-overlay .etc-r select{padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#111827}
@media (max-width:700px){#gc-est-overlay #gc-est-bar{padding:8px 10px}#gc-est-overlay #gc-est-bar>button:first-child+span{font-size:16.5px !important}}""")
rep("#gc-est-overlay .tab.active{background:var(--navy);color:#fff;box-shadow:inset 0 -2px 0 var(--gold)}", "#gc-est-overlay .tab.active{background:var(--navy);color:#fff}")
rep("#gc-est-overlay .btn.pri:hover{opacity:1;background:#1B2D45;box-shadow:0 0 0 2px rgba(212,160,23,.35)}", "#gc-est-overlay .btn.pri:hover{opacity:1;background:#35278a}")
rep(".li:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(212,160,23,.18)}", ".li:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(36,25,104,.14)}")

# the builder sits in the page: no rounded frame, no shadow
rep("z-index:45!important;display:flex!important;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,.18)}'", "z-index:45!important;display:flex!important;overflow:hidden}'")
rep("sans-serif;color:#86efac;white-space:nowrap}#gc-rp-saved small{display:block;font-weight:500;color:#9ca3af}'", "sans-serif;color:#166534;white-space:nowrap}#gc-rp-saved small{display:block;font-weight:500;color:#4b5563}'")
rep("'#gc-rp-saved.wait{color:#fcd34d}'", "'#gc-rp-saved.wait{color:#92400e}'")

# the buttons: white, like the Estimates list; the main one purple; Delete red words
rep("'#gc-est3-acts button,.gc-est3-b{border:1px solid #475569;background:#1f2937;color:#e5e7eb;border-radius:8px;padding:6px 11px;", "'#gc-est-overlay #gc-est3-acts button,.gc-est3-b{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:8px 12px;")
rep("'#gc-est3-acts button.pri{background:#d4a017;border-color:#d4a017;color:#111}#gc-est3-acts button.send{background:#16a34a;border-color:#16a34a;color:#fff}#gc-est3-acts button.del{color:#fca5a5}'",
    "'#gc-est-overlay #gc-est3-acts button:hover{border-color:#94a3b8}#gc-est-overlay #gc-est3-acts button.pri{color:#241968;border-color:#c4b5fd}#gc-est-overlay #gc-est3-acts button.send{background:#241968;border-color:#241968;color:#fff}#gc-est-overlay #gc-est3-acts button.del{color:#b91c1c}'")
rep("'#gc-est3-pw{font:700 12px Inter,Arial,sans-serif;color:#fde68a}'", "'#gc-est3-pw{font:700 12px Inter,Arial,sans-serif;color:#166534}'")
rep("border-radius:7px;background:#451a03;color:#fde68a;font:600 12px", "border-radius:7px;background:#fffbeb;border:1px solid #fcd34d;color:#78350f;font:600 12px")

# "Bidding to": a line of the page
rep("padding:6px 10px;background:#111827;color:#e5e7eb;font:12px Inter,Arial,sans-serif;border-bottom:1px solid #374151}#gcbs-est-strip button{border:1px solid #475569;background:#1f2937;color:#e5e7eb;",
    "padding:8px 14px;background:#fff;color:#111827;font:13px Inter,Arial,sans-serif;border-bottom:1px solid #e2e8f0}#gcbs-est-strip button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;")
open(P, 'w', encoding='utf-8').write(src); print('patched')
