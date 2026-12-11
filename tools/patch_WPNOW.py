#!/usr/bin/env python3
"""patch WPNOW (owner 12/11): "just send the text from the button, don't preview it" — 📱 Send welcome text (Employees row and the
👁 Profile card) sends at once and shows "✓ Sent to …" / "Not sent: …" in the small panel; no preview step. A second tap on the
open panel's button closes it (never a second text); ↻ Resend sends a new one. The server also sends a hand-sent welcome at
any hour (smsalert.welcome, owner: "welcome text can be after hours too"). index.html + tools/welcomeprofile_block.js;
a re-run prints "already patched".  python3 tools/patch_WPNOW.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
P_HTML = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
P_BLOCK = os.path.join(HERE, 'welcomeprofile_block.js')
MARK = '/*WPNOW*/'
A = "    D.addEventListener('pointerdown', off, true); }\n  ST.previews++;"
B = A + "\n  " + MARK + "{ pan.innerHTML = '<div class=\"gcwp-h\">📱 Welcome text</div><div class=\"gcwp-note\" data-gcwp-msg>Sending to ' + esc(p.u.name || 'them') + '…</div><div class=\"gcwp-row\"><button type=\"button\" class=\"gcwp-x\">Close</button></div>';\n" \
    "    pan.querySelector('.gcwp-x').onclick = function(){ pan.remove(); }; var m0 = pan.querySelector('[data-gcwp-msg]');\n" \
    "    post(target(p.u)).then(function(x){\n" \
    "      if (x && x.ok) { ST.sends++; SENT[s(p.u.id)] = true; m0.className = 'gcwp-ok'; m0.textContent = x.held ? '✓ Held — it goes to ' + s(x.to) + ' at 7 AM.' : '✓ Sent to ' + s(x.to) + '.';\n" \
    "        if (p.host) paintHost(p.host, Object.assign({}, p.u, { wpSentAt: p.u.wpSentAt || new Date().toISOString() }));\n" \
    "        else if (btn) { btn.textContent = '↻ Resend'; btn.setAttribute('data-gcwp-state', 'sent'); } }\n" \
    "      else { m0.className = 'gcwp-bad'; m0.textContent = 'Not sent: ' + s((x && (x.why || x.error)) || 'no answer'); }\n" \
    "    }); return; }"
def fix(path):
    t = open(path, encoding='utf-8').read()
    if MARK in t: print('WPNOW: already patched', os.path.basename(path)); return
    assert t.count(A) == 1, (path, t.count(A))
    open(path, 'w', encoding='utf-8').write(t.replace(A, B)); print('WPNOW: patched', os.path.basename(path))
fix(P_HTML); fix(P_BLOCK)
