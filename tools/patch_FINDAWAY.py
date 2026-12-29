#!/usr/bin/env python3
"""patch FINDAWAY (owner 12/29: typed "away" in the top search, only leads came up; the 💎 menu had it last, or not at all).
1. The top search knows Away, phone notifications, Connect Google and My email, with everyday words. 2. Away sits first under Shortcuts in
the 💎 menu on a computer, also when the server has not answered yet. 3. The Away window asks the server a second time and has a
"Try again" button. The search block and tools/featsearch_block.js change together. A second run says already patched."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
blk = os.path.join(HERE, 'featsearch_block.js')
SEARCH = [
("""var SYN = [
""", """var SYN = [
  [/^away\\b/, 'away vacation out of office out of town auto reply auto replies autoreply auto-reply automatic reply holiday time off cover covering gmail google notifications'],   /* patch FINDAWAY */
  [/^phone notifications/, 'push notifications notification alerts phone bell'],
  [/^connect google/, 'google gmail connect reconnect link email e-mail account calendar drive sign in'],
  [/^my email/, 'email e-mail emails mail gmail inbox'],
"""),
("""function all(){
  var out = [], seen = {};
  [hubEntries,""", """/* patch FINDAWAY: 5. windows that open from a small button somewhere: found by their own name and opened directly */
function actEntries(){
  var out = [], adm = false; try { adm = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  if (W._gcAway && W._gcAway.open) out.push({ kind: 'act', act: 'away', ic: adm ? '🏖' : '🔔', t: adm ? 'Away & phone notifications' : 'Phone notifications', d: adm ? 'Out of office: who covers, the Gmail auto-reply, notifications' : 'Notifications on this phone', where: '💎 menu' });
  if (adm && W._gcConnectGoogleCal) out.push({ kind: 'act', act: 'google', ic: '🔗', t: 'Connect Google (Gmail)', d: 'Link your own Gmail to the CRM', where: '🏖 Away' });
  if (W._gcMyEmail && W._gcMyEmail.open) { var can = true; try { can = typeof W._gcMyEmail.can !== 'function' || !!W._gcMyEmail.can(); } catch (e) { can = false; } if (can) out.push({ kind: 'act', act: 'mail', ic: '✉', t: 'My email', d: 'Your Gmail in the CRM', where: '💎 menu' }); }
  return out;
}
var ACT = { away: function(){ W._gcAway.open(); }, google: function(){ W._gcConnectGoogleCal('away'); }, mail: function(){ W._gcMyEmail.open(); } };
function all(){
  var out = [], seen = {};
  [actEntries, hubEntries,"""),
("""    if (x.kind === 'page') {""", """    if (x.kind === 'act') { try { ACT[x.act](); } catch (e) { note('Could not open ' + x.t + ' right now.'); } return; }   /* FINDAWAY */
    if (x.kind === 'page') {"""),
("""    sc += { sec: 6,""", """    sc += { act: 8, sec: 6,"""),
]
PAGE = [
("""  if (!panel || panel.querySelector('#gc-away-hub') || !signedIn() || !live()) return;
""", """  if (!panel || panel.querySelector('#gc-away-hub') || !signedIn() || (!live() && !isAdmin())) return;   /* patch FINDAWAY: there also when the server is slow */
"""),
("""  it.onclick = function(){ open(); };
  panel.appendChild(it);
}""", """  it.onclick = function(){ open(); };
  var sc = isAdmin() && Array.prototype.filter.call(panel.querySelectorAll('.gc-hub-sec'), function(x){ return /^\\s*shortcuts/i.test(x.textContent); })[0];
  if (sc && sc.parentNode) sc.parentNode.insertBefore(it, sc.nextSibling); else panel.appendChild(it);   /* FINDAWAY: first under Shortcuts */
}"""),
("""  refresh(true).then(function(st){ draw(box, st, low(forEmail) || myEmail()); });
  return m;""", """  var ask = function(n){ box.textContent = 'Loading…'; refresh(true).then(function(st){   /* patch FINDAWAY: no answer → once more, then a button */
    if (!(st && st.ok) && n < 1) { later(function(){ if (box.isConnected) ask(n + 1); }, 1500); return; }
    draw(box, st, low(forEmail) || myEmail());
    if (!(st && st.ok)) { var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-gcaway-again', '1'); b.style.cssText = BTN + 'background:#2563eb;color:#fff;margin-top:10px'; b.textContent = 'Try again'; b.onclick = function(){ ask(0); }; box.appendChild(b); }
  }); };
  ask(0);
  return m;"""),
]
src = open(path, encoding='utf-8').read(); b = open(blk, encoding='utf-8').read()
if 'function actEntries(){' in src and 'function actEntries(){' in b and 'data-gcaway-again' in src: print('already patched'); sys.exit(0)
def rep(t, o, n, what):
    if n in t: return t
    if t.count(o) != 1: sys.exit('FINDAWAY: %s found %d times' % (what, t.count(o)))
    return t.replace(o, n)
new, nb = src, b
for i, (o, n) in enumerate(SEARCH): new = rep(new, o, n, 'search %d' % i); nb = rep(nb, o, n, 'block %d' % i)
for i, (o, n) in enumerate(PAGE): new = rep(new, o, n, 'away %d' % i)
if new == src and nb == b: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(new); open(blk, 'w', encoding='utf-8').write(nb); print('patched FINDAWAY')
