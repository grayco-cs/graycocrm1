#!/usr/bin/env python3
"""patch AWAYGOOGLE (owner 12/29: "that reconnect google button didn't work"). The Connect Google card opened BEHIND the Away window, so the tap
looked dead. 1. the card is always in front of the window it was opened from; 2. Away shows "Connect Google" beside the auto-reply before Away is on.
Idempotent: a second run says "already patched". Usage: python3 tools/patch_AWAYGOOGLE.py [index.html]"""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'index.html')
def fix(path, pairs):
    t = t0 = open(path, encoding='utf-8', newline='').read()
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (path, a[:60], t.count(a))
        t = t.replace(a, b)
    if t != t0: open(path, 'w', encoding='utf-8', newline='').write(t)
    return t != t0
Z = ('#gc-mkl-sheet{position:fixed;inset:0;z-index:2147482000;', '#gc-mkl-sheet{position:fixed;inset:0;z-index:2147483500;')
A = """esc((r && r.replyText) || st.defaultText || '') + '</textarea>' +
"""
B = A + """      (r && r.vacation && (r.vacation.ok || r.vacation.needReconnect) ? '' : '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:12.5px;color:#475569"><span style="flex:1;min-width:180px">The auto-reply needs your Google sign-in once.</span><button type="button" data-gcaway="google" style="' + BTN + 'background:#e2e8f0;color:#0f172a">Connect Google</button></div>') +   /* patch AWAYGOOGLE */
"""
c = fix(os.path.join(R, 'tools', 'mktconn_connect.js'), [Z])
d = fix(P, [Z, (A, B)])
print('AWAYGOOGLE ok' if c or d else 'already patched')
