# POSTFILESMODAL (owner 12/14: "📄 Post job files — <Job>" showed stuck at the bottom of the Payroll / tax settings page, over the page,
# header see-through, ✕ out of place — "shouldn't be down here"). The panel's layout came only from a class stylesheet; now sheet()
# also writes its own fixed positioning, and postfilesmodal.js makes it a real pop-up everywhere (centered card, 90% high with its own
# scroll, sticky title + ✕, Esc / backdrop close that asks first when something is unfinished, full-screen sheet on a phone).
import os, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
p = os.path.join(root, 'index.html'); s = open(p, encoding='utf-8').read()
if 'patch POSTFILESMODAL' in s:
    print('POSTFILESMODAL already patched'); sys.exit(0)
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)
sub("""  var ov = D.createElement('div'); ov.className = 'gcpd-ov'; ov.id = 'gcpd-sheet'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1');
""", """  var ov = D.createElement('div'); ov.className = 'gcpd-ov'; ov.id = 'gcpd-sheet'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100070;display:flex;align-items:center;justify-content:center;background:rgba(6,12,20,.55)';   /* patch POSTFILESMODAL: never the bottom of the page */
""")
sub("""<script src="filedl.js" defer></script>""",
    """<script src="filedl.js" defer></script>
<script src="postfilesmodal.js" defer></script>   <!-- patch POSTFILESMODAL: 📄 Post job files is a real centered pop-up (Esc / backdrop / ✕) -->""")
open(p, 'w', encoding='utf-8').write(s); print('POSTFILESMODAL applied')
