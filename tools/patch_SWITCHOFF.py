#!/usr/bin/env python3
"""patch SWITCHOFF (owner 12/28: "make sure when i hire new people all this is updated and when i fire people etc"): Disable (and the trash can) on the
Employees list ends the sign-in in the same press, with one question first; Enable says that a new sign-in is needed. The code is in tools/leftperson.js
(window._gcSwitchOff), word for word in index.html. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): open(os.path.join(R, f), 'w', encoding='utf-8', newline='').write(t)
t = rd('index.html'); l = rd('tools/leftperson.js')
if 'patch SWITCHOFF' in t and 'patch SWITCHOFF' in l: print('SWITCHOFF: already patched'); sys.exit(0)
A = "W._gcLeftCheck = { flags: flags, pull: pullList,"
NEW = r'''/* patch SWITCHOFF: Disable or the trash can on the Employees list. ask → flip() changes the record → the sign-in ends as soon as the record is off.
   A server that does not answer leaves the To-Do for the admins (endSign). */
W._gcSwitchOff = function(u, flip, del){
  var n = s(u && u.name) || 'This person', off = del || W._gcPeople.isActive(u), me = W._gcMeNow || {}, say2 = function(x){   /* its own line: the page's notice is gone after 3 seconds */
    var o = D.getElementById('gc-so-note'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-so-note'; o.setAttribute('role', 'status');
    o.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,calc(100vw - 24px));box-sizing:border-box;background:#fff;color:#111827;border:1px solid ' + (/NOT ended/.test(x) ? '#b45309' : '#166534') + ';border-radius:10px;padding:10px 12px;font:600 14px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);display:flex;gap:10px;align-items:flex-start';
    o.innerHTML = '<span style="flex:1">' + esc(x) + '</span><button type="button" aria-label="Close" style="border:0;background:none;font-size:16px;cursor:pointer;min-width:32px;min-height:32px">✕</button>';
    o.lastChild.onclick = function(){ o.remove(); }; D.body.appendChild(o); setTimeout(function(){ o.remove(); }, 15000);
  };
  if (!off) { flip(); say2(n + ' is on again. They need a new sign-in: More → 👥 Team access → Add.'); return Promise.resolve({ on: true }); }
  if ((s(me.id) && s(me.id) === s(u.id)) || (mail(u) && mail(u) === low(me.signInEmail || me.email))) { say2('You cannot switch yourself off.'); return Promise.resolve({ self: true }); }
  var gone = function(){ var r = people().filter(function(x){ return s(x.id) === s(u.id); })[0]; return !r || !W._gcPeople.isActive(r); };
  var wait = function(k){ return gone() || k < 1 ? Promise.resolve() : new Promise(function(r){ setTimeout(r, 150); }).then(function(){ return wait(k - 1); }); };
  var ask = typeof W._gcFoAsk === 'function' ? W._gcFoAsk((del ? 'Delete ' : 'Disable ') + n + '? Their sign-in ends right away on every phone and computer. Their jobs, pay and history stay.', del ? '🗑 Delete' : 'Disable') : Promise.resolve(true);
  return ask.then(function(yes){
    if (!yes) return { no: true }; flip();
    var word = n + (del ? ' is deleted.' : ' is switched off.');
    say2(word + ' Ending their sign-in…'); return wait(40).then(function(){ return endSign(u); }).then(function(r){
      say2(r.ok ? word + ' Their sign-in has ended.' : r.none ? word + ' No sign-in was found under their e-mail; look in More → 👥 Team access if they use another one.' : word + ' The sign-in is NOT ended yet: ' + r.error + ' More → 👥 Team access.'); return r;
    });
  });
};
'''
FL = "()=>Ya(J=>J.map(Ne=>Ne.id===ye.id?{...Ne,active:!Ne.active,...((window._gcPeopleStamp&&window._gcPeopleStamp(Ne,{active:!Ne.active}))||{}),updatedAt:new Date().toISOString()}:Ne))"
DL = '''window._gcFoAsk(`Permanently delete ${ye.name}?`,"🗑 Delete").then(_y=>{_y&&((window._gcxDel&&window._gcxDel("users",ye.id),Ya(Te=>Te.filter(J=>J.id!==ye.id))),se(ye.name+" deleted"))})'''
rep = [(A, NEW + A), (FL + ',children:ye.active?"Disable":"Enable"', "()=>{const _f=" + FL + ";window._gcSwitchOff?window._gcSwitchOff(ye,_f):_f()/* SWITCHOFF */},children:ye.active?\"Disable\":\"Enable\""),
       (DL, "window._gcSwitchOff?window._gcSwitchOff(ye,()=>{window._gcxDel&&window._gcxDel(\"users\",ye.id);Ya(Te=>Te.filter(J=>J.id!==ye.id))},true):" + DL)]
bad = ['%d of: %s' % (t.count(a), a[:110]) for a, b in rep if t.count(a) != 1] + (['leftperson.js'] if l.count(A) != 1 else [])
if bad: sys.exit('SWITCHOFF:\n' + '\n'.join(bad))
for a, b in rep: t = t.replace(a, b)
wr('index.html', t); wr('tools/leftperson.js', l.replace(A, NEW + A)); print('SWITCHOFF: patched')
