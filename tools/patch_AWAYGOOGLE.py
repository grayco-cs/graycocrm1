#!/usr/bin/env python3
"""patch AWAYGOOGLE (owner 12/29: "that reconnect google button didn't work"). The Connect Google card opened BEHIND the Away window, so the tap
looked dead. 1. the card is always in front of the window it was opened from; 2. Away shows "Connect Google" beside the auto-reply before Away is on.
3. when Google comes back connected, the auto-reply of the Away already saved is switched on by itself (server). Idempotent: a second run says "already patched". Usage: python3 tools/patch_AWAYGOOGLE.py [index.html]"""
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
S1 = ("async function act(body, who){\n", '''/* patch AWAYGOOGLE: Google was just connected → the auto-reply of the Away this person already saved goes on; no Away, nothing happens */
async function afterGoogle(email){
  email = low(email); const now = Date.now(), rec = AW().upcoming(await AW().load(true), now).filter(function(r){ return low(r.email) === email && !(r.vacation && r.vacation.ok); }).sort(function(a, b){ return s(b.setAt).localeCompare(s(a.setAt)); })[0];
  if (!rec) return null;
  const vac = await VAC().set(rec, otherFor(rec, await people()), true), v = { ok: !!vac.ok, needReconnect: !!vac.needReconnect, error: s(vac.error), at: new Date(now).toISOString() };
  await AW().update(function(l){ const x = l.filter(function(y){ return y && y.id === rec.id && !y.endedAt; })[0]; if (!x) return null; x.vacation = v; return { list: l, check: function(l2){ return l2.some(function(y){ return y && y.id === rec.id; }); }, result: x }; });
  return v;
}
exports.afterGoogle = afterGoogle;
async function act(body, who){
''')
S2 = ("    if (st.want.length) return home(st, !saved ?", "    if (saved && st.want.indexOf('away') >= 0 && GP().granted(tokens, 'away')) { try { await require('./appr-away.js').afterGoogle(st.email); } catch (e) {} }   /* patch AWAYGOOGLE */\n    if (st.want.length) return home(st, !saved ?")
e = fix(os.path.join(R, 'netlify/functions/appr-away.js'), [S1]); f = fix(os.path.join(R, 'netlify/functions/gcal-oauth.js'), [S2])
c = fix(os.path.join(R, 'tools', 'mktconn_connect.js'), [Z])
d = fix(P, [Z, (A, B)])
print('AWAYGOOGLE ok' if c or d or e or f else 'already patched')
