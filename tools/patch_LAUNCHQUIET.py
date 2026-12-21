# LAUNCHQUIET (owner 12/21, iPhone: "the app is too jumbled … phone notifications I already turned on keep popping up … no
# notifications right when I open the app … notifications go into Approvals, approvals are my notifications on the app";
# "Frozen in this page" with a "Not saved yet — will retry" pill and a navy "🔔 New lead" banner over the tiles).
#  1. 🔔 phone notifications: the Home "Turn on" card is gone for every role. Permission already allowed on this device
#     → the subscription is made / re-saved silently in the background (the server had lost it, so it asked again).
#     Not allowed → nothing on Home; ☰ More → ⚙ Settings → 🔔 Phone notifications as before. Off in Settings / "No" is kept.
#  2. Nothing covers the screen on open: the "📋 New To-Do from", "📣 Message from Admin", "👑 Owner 1 / Owner 2" cards and the
#     "🔔 New lead" toasts are kept out of sight and listed as ✅ Approvals cards of type "Notices" (counted in the badge).
#  3. The "⚠ Not saved yet — will retry" pill: small, at the top, never takes a tap (saves retry by themselves).
# Idempotent: a second run says "already patched".
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
if '__GC_PATCH_LAUNCHQUIET__' in s:
    print('LAUNCHQUIET already patched'); sys.exit(0)

def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:90])
    s = s.replace(old, new)

# 1a. the Home 🔔 card: never drawn; a silent re-subscribe when this device already allows notifications
rep("""  var want = !!home && signedIn() && live() && !!mode && !PC.onSeen && !PC.fail && (adm ? lsGet('gc_away_push_no') !== '1' : !(Date.now() - (+lsGet(sk) || 0) < sms));""",
"""  var want = false;   /* patch LAUNCHQUIET (owner 12/21): no 🔔 card on Home for any role — allowed already: saved silently; else ⚙ Settings */
  try { quietSync(); } catch (x) { warn(x); }""")
rep("""function live(){ return !!(STATE && STATE.me && STATE.push); }   /* the real server answered (nothing is painted before) */""",
"""function live(){ return !!(STATE && STATE.me && STATE.push); }   /* the real server answered (nothing is painted before) */
/* patch LAUNCHQUIET: this device already allows notifications but the server has no subscription for it (iPhone renews the
   push address; a reinstall; an old save that failed) → subscribe / save again in the background, once per page, no prompt, no toast.
   Not after Turn off here, or an admin's No on this phone. */
function quietSync(){
  if (PC.sync || !signedIn() || !live() || pushIsOn() || !pushSupported() || needsHomeScreen()) return;
  if (!(W.Notification && W.Notification.permission === 'granted')) return;
  if (lsGet('gc_away_push_off') === '1' || lsGet('gc_away_push_no') === '1') return;
  if (!STATE.push.ready || !s(STATE.push.key)) return;
  PC.sync = Date.now();
  swReg().then(function(reg){ return reg.pushManager.getSubscription().then(function(x){ return x || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(STATE.push.key) }); }); })
    .then(function(sub){ var j = sub && sub.toJSON ? sub.toJSON() : sub; if (!j || !j.endpoint) return null; return call({ op: 'subscribe', sub: { endpoint: j.endpoint, keys: j.keys }, device: device(), ua: s(navigator.userAgent).slice(0, 120) }); })
    .then(function(r){ if (r && r.ok) return refresh(true); }, function(e){ warn(e); });
}""")
# 1b. Turn on / Turn off here are remembered (Off = no silent re-subscribe)
rep("""function pushOn(){
  if (needsHomeScreen()) { howTo(); return Promise.resolve(false); }""",
"""function pushOn(){
  try { localStorage.removeItem('gc_away_push_off'); localStorage.removeItem('gc_away_push_no'); } catch (e) {}   /* patch LAUNCHQUIET */
  if (needsHomeScreen()) { howTo(); return Promise.resolve(false); }""")
rep("""function pushOff(){
  if (!pushSupported()) return Promise.resolve(false);""",
"""function pushOff(){
  try { localStorage.setItem('gc_away_push_off', '1'); } catch (e) {}   /* patch LAUNCHQUIET: no silent re-subscribe after Turn off */
  if (!pushSupported()) return Promise.resolve(false);""")
# 1c. the How-to text no longer points at the green card
rep("""'<li>Tap <b>Turn on</b> on the green 🔔 card (or ☰ More → ⚙ Settings → <b>🔔 Phone notifications</b>) → <b>Allow</b>.</li></ol>'""",
"""'<li>Open ☰ More → ⚙ Settings → <b>🔔 Phone notifications</b> → <b>Turn on</b> → <b>Allow</b>.</li></ol>'""")

# 2 + 3. the block
block = open(__file__.replace('patch_LAUNCHQUIET.py', 'launchquiet.js'), encoding='utf-8').read()
assert '__GC_PATCH_LAUNCHQUIET__' in block
s = s.rstrip('\n') + '\n' + block.rstrip('\n') + '\n'   # the page ends with its last script (no closing body tag)
open(p, 'w', encoding='utf-8').write(s)
print('LAUNCHQUIET applied')
