#!/usr/bin/env python3
r"""Idempotent patch STAYIN (owner 12/9): "Keep employees signed in always field and app … Make sure when employees that log in
and out by their CRM that if they close computer to leave that day after 5 unless they are still active it will count as
logging out so they don't have to click logout everyday it will do it for them".

A. STAY SIGNED IN (the company sign-in block, every staff device: desktop, Field, the home-screen app):
   1. The idle sign-out is gone: no "Signed out after 8 hours without use" — not by the 60-second check, not when the CRM
      opens after a night closed (gc_idle_hours is no longer read). The Marketing Manager's 30-day rule (MMSTAY) is moot.
   2. A renewal the sign-in service REFUSED used to sign the person out at once. Now only a refusal that means the sign-in
      really ended (banned / sessions revoked / user gone / the service's own time-box) signs out — TERMINATE, 🔒 Lock and
      "Sign out everywhere" keep working. Any other refusal (a token another tab or the phone's wake-up already used, an odd
      answer from a hotel / phone network) is tried again (3 s, 15 s, 45 s, 2 min, adopting a newer sign-in another tab
      saved), working from this device's copy meanwhile; only then signed out.
   3. Back to the front (phone woke, laptop opened, a page restored from the back-forward cache) with the sign-in about to
      run out or out: renewed at once (it waited for the next request).
   Kept: the Sign out buttons, "Signed out in another window", not on the staff list, the password-change screen.
B. AUTO CLOCK-OUT (server: netlify/functions/_lib/autoclockout.js in x10-scheduled.js — nothing new runs in the browser):
   4. 🕐 Timesheets: an auto clock-out shows "⏱ auto clock-out (left after 5 PM)" by its OUT time (the last CRM activity
      and the idle minutes in its tooltip; "· edited" once the office changed it). Edit works as for any entry.
   5. 💵 Payroll → Settings: "Auto clock-out: minutes idle after 5 PM" (payrollSettings.autoOutIdleMin, default 30).
   6. ⚡ Automations: "auto_clockout" — Auto clock-out after 5 PM (record change, server, default ON — owner 12/9), in
      netlify/functions/_lib/automations.js and its word-for-word copy in the page.
Usage: python3 tools/patch_STAYIN.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
reg_path = os.path.join(os.path.dirname(os.path.abspath(path)), 'netlify', 'functions', '_lib', 'automations.js')
if not os.path.exists(reg_path):
    reg_path = os.path.join(here, '..', 'netlify', 'functions', '_lib', 'automations.js')
MARK = '__GC_PATCH_STAYIN__'   # inside a block comment: no comment delimiters of its own

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('STAYIN anchor count != 1', what, n, old[:160])
    return s.replace(old, new)

REG = [
("""  ['x10_code_wipe', 'rec', 'C', 0, 0, 'server', 'Access-code wipe', 'Deletes the stored door / gate codes of closed jobs.'],""",
 """  ['x10_code_wipe', 'rec', 'C', 0, 0, 'server', 'Access-code wipe', 'Deletes the stored door / gate codes of closed jobs.'],
  ['auto_clockout', 'rec', 'C', 0, 1, 'server', 'Auto clock-out after 5 PM', 'An hourly person still clocked in after 5 PM Central with no CRM activity for 30 minutes (Payroll → Settings) is clocked out at their last activity, marked "auto clock-out (left after 5 PM)"; a To-Do of their own the next morning. Never texts or e-mails.'],   /* STAYIN (owner 12/9) */"""),
]

PAGE = [
# ── A. the sign-in block ──
("""   4. Idle for 8 hours (gc_idle_hours to change) → signed out — but NEVER while
      words typed and not saved are on screen (the screen-hold rule).""",
 """   4. """ + MARK + """ STAYIN (owner 12/9: "Keep employees signed in always field and app"): no idle
      sign-out. A person is signed out only by Sign out, by an admin (Lock / TERMINATE / Sign out
      everywhere / off the staff list) or when the sign-in service says the sign-in really ended."""),
("""var refreshing = null, refreshTimer = null;""",
 """var refreshing = null, refreshTimer = null, refuseN = 0;   /* STAYIN: refusals in a row (tried again before signing out) */"""),
("""        S = fromAuth(r.json, S); store(S); pushTokenToClients(); scheduleRefresh();
        if (needsChange())""",
 """        S = fromAuth(r.json, S); store(S); pushTokenToClients(); scheduleRefresh(); refuseN = 0;   /* STAYIN */
        if (needsChange())"""),
("""      /* the sign-in was refused (revoked, banned, password changed) */
      lock('Your sign-in has ended. Please sign in again.');
      return false;""",
 """      /* the sign-in was refused. STAYIN: only a refusal that means it really ended (banned, every session revoked —
         TERMINATE / Lock / Sign out everywhere —, the user gone, the service's own time-box) signs out at once. Anything
         else (a token another tab or the phone's wake-up already used, an odd answer on the way) is tried again —
         another tab's newer sign-in is adopted at the top of refresh() — working from this device's copy meanwhile. */
      var why = low(r.json.error_code || '') + ' ' + low(r.json.code || '') + ' ' + low(r.json.error_description || r.json.msg || r.json.message || r.json.error || '');
      var ended = /banned|session_not_found|refresh_token_not_found|user_not_found|session_expired|not found|revoked|expired/.test(why);
      if (!ended && refuseN < 4) {
        refuseN++;
        if (mode === 'online') setMode('offline');
        refreshTimer = nST(function(){ refresh(); }, [3e3, 15e3, 45e3, 120e3][refuseN - 1]);
        return false;
      }
      refuseN = 0;
      lock('Your sign-in has ended. Please sign in again.');
      return false;"""),
("""function renewAgain(){ try { if (S && mode === 'offline' && !refreshing && navigator.onLine !== false && document.visibilityState !== 'hidden') {""",
 """/* STAYIN: also when the sign-in is about to run out (or did) while the device slept — renewed now, not at the next request */
function renewAgain(){ try { if (S && (mode === 'offline' || S.expires_at * 1000 - now() < 120e3) && !refreshing && navigator.onLine !== false && document.visibilityState !== 'hidden') {"""),
("""window.addEventListener('online', renewAgain);""",
 """window.addEventListener('online', renewAgain);
window.addEventListener('pageshow', renewAgain);   /* STAYIN: a page restored from the back-forward cache */"""),
("""/* ── 4. idle sign-out, never over unsaved words ────────────────────────── */""",
 """/* ── 4. use (touch) — STAYIN: kept for RoofScout and the record; it no longer signs anyone out ── */"""),
("""  if (now() - lastActive > idleMs() && !holdsScreen()) lock('Signed out after ' + Math.round(idleMs() / 3600e3 * 10) / 10 + ' hours without use. Sign in to carry on — nothing was lost.');""",
 """  /* STAYIN: no idle sign-out (was: "Signed out after 8 hours without use" — 30 days for the Marketing Manager) */"""),
("""  if (now() - lastActive > idleMs()) { lock('Signed out after ' + Math.round(idleMs() / 3600e3 * 10) / 10 + ' hours without use.'); return; }""",
 """  /* STAYIN: no idle sign-out when the CRM opens (was: "Signed out after 8 hours without use") */"""),
# ── B4. 🕐 Timesheets: the label ──
("""+'<td style="padding:6px 8px;">'+(r.clockOut||'—')+'</td>'""",
 """+'<td style="padding:6px 8px;">'+(r.clockOut||'—')+(r.autoOut?' <span data-ts-auto="1" title="'+('No CRM activity for '+(r.autoOutIdleMin||30)+' minutes after 5 PM'+(r.autoOutLast?' (last activity '+r.autoOutLast+')':'')+' — clocked out by the CRM. Edit to fix.').replace(/"/g,'&quot;')+'" style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:5px;padding:1px 5px;font-size:10px;font-weight:700;white-space:nowrap;">⏱ auto clock-out (left after 5 PM)'+(r.manual?' · edited':'')+'</span>':'')+'</td>'   /* patch STAYIN */"""),
# ── B5. 💵 Payroll → Settings ──
("""      +row('ein','EIN',s.ein,'Shown on pay stubs')""",
 """      +row('ein','EIN',s.ein,'Shown on pay stubs')
      +row('autoOutIdleMin','Auto clock-out: minutes idle after 5 PM',(s.autoOutIdleMin>0?s.autoOutIdleMin:30),'Hourly staff still clocked in after 5 PM Central with no CRM activity this many minutes are clocked out at their last activity (marked auto clock-out; 10–240, default 30)')   /* patch STAYIN */"""),
]

reg = open(reg_path, encoding='utf-8').read()
if "['auto_clockout'," not in reg:
    for o, n in REG:
        reg = once(reg, o, n, 'automations.js')
    open(reg_path, 'w', encoding='utf-8').write(reg)
    print('STAYIN: automations.js updated')

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('STAYIN: already patched'); sys.exit(0)
for o, n in REG + PAGE:
    src = once(src, o, n, 'index.html')
b = src.index('/* AUTOREG-BEGIN */\n') + len('/* AUTOREG-BEGIN */\n'); e = src.index('/* AUTOREG-END */')
assert src[b:e] == reg, 'STAYIN: the page copy of _lib/automations.js is not word for word'
open(path, 'w', encoding='utf-8').write(src)
print('STAYIN: patched (%d edits)' % len(REG + PAGE))
