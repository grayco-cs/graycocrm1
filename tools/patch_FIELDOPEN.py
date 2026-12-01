# FIELDOPEN (owner 12/1, iPhone, GrayCo Field home: "Lags on here when you first open"; "The 'Get your approvals on this phone' keeps
# coming back and going away"; Turn on in a Safari tab showed a white box with only ⚠️).
# Measured (emulated iPhone, CPU x4, the owner as admin, made-up live-size data: 550 jobs, 222 leads, 700 KB gc_office_tasks, ~5 MB
# localStorage): after the Field home shows, the To-Do list was rebuilt 5-7 times in the first seconds only to put a number on the
# "Today's to-dos" tile (each 150-370 ms at x4: the list is marked dirty by every arriving sync); the missing-PM scan parsed the
# 700 KB gc_office_tasks / gc_admin_tasks once PER JOB without a PM (350-470 ms); the Field home redraw (el.innerHTML) wiped the
# 🔔 card, which came back 1.2 s later on the AWAY tick (the flicker).
#   1. To-Do (TD2) state(): with no To-Do on screen (only a badge / tile count asks), a list marked dirty is rebuilt at most every 8 s
#      (the number is at most 8 s old; a To-Do on screen, an explicit force, View as / company changes still rebuild at once)
#   2. missing-PM scan: each task list parsed once per scan, not once per job
#   3. the Field home redraw keeps what other patches put on it (the 🔔 card, the pills …) where it was — no wipe and re-add
#   4. AWAY 🔔 card: decided once the server state is known; never shown again on this page after a failed Turn on or once this phone
#      is on; iPhone Safari (not the Home Screen app): a one-line "Add to Home Screen" hint instead of Turn on (Later = 7 days);
#      server push keys missing: only admins see the card (tap: the reason); a browser that cannot do push: no card
#   5. Turn on: every failure says why in plain English (blocked, Home Screen needed, server keys, the helper did not start, no
#      internet, the phone's push service) — the message is never empty
# Usage: python3 tools/patch_FIELDOPEN.py   (from the repo root; each anchor must occur exactly once)
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_FIELDOPEN__' not in s, 'FIELDOPEN is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

def block(start, end, new):
    """replace from `start` (once) up to, not including, `end` (the first after it)"""
    global s
    assert s.count(start) == 1, (s.count(start), start[:80])
    i = s.index(start); j = s.index(end, i)
    s = s[:i] + new + s[j:]

# 1. To-Do: a dirty list is rebuilt at most every 8 s while nothing on screen shows it
once("  try { var ds = projects().length + ':' + invoices().length; if (ds !== dataSig) { dataSig = ds; force = true; } } catch (e) {}",
     "  var dsF = false; try { var ds = projects().length + ':' + invoices().length; if (ds !== dataSig) { dataSig = ds; dsF = true; } } catch (e) {}   /* patch FIELDOPEN: dsF, see below */")
once("  if (force || dirty || !STATE || Date.now() - STATE.at > (hosts().length ? 12000 : 60000)) { dirty = false; STATE = build(); }",
     "  /* __GC_PATCH_FIELDOPEN__ (owner 12/1, Field \"lags when you first open\"): with no To-Do on screen only a badge / tile number asks — a list\n"
     "     the arriving syncs mark dirty again and again is rebuilt at most every 8 s (each build 150-370 ms on a phone), not on every ask */\n"
     "  if (!force && (dsF || dirty) && STATE && !hosts().length && Date.now() - STATE.at < 8000) { dirty = true; return STATE; }\n"
     "  if (force || dsF || dirty || !STATE || Date.now() - STATE.at > (hosts().length ? 12000 : 60000)) { dirty = false; STATE = build(); }")

# 2. the missing-PM scan: each list parsed once per scan
once("      var list=JSON.parse(localStorage.getItem(store)||'[]');\n      // Dedup",
     "      var list=SCANC&&SCANC[store]?SCANC[store]:JSON.parse(localStorage.getItem(store)||'[]'); if(SCANC) SCANC[store]=list;   /* patch FIELDOPEN: once per scan, not once per job (gc_office_tasks is ~700 KB) */\n      // Dedup")
once("  function pushTask(store, label, note){",
     "  var SCANC=null;\n  function pushTask(store, label, note){")
once("  function scan(){\n    try{\n      var projects=((window._crm&&window._crm.projects)||[]).filter(Boolean);",
     "  function scan(){\n    SCANC={};\n    try{\n      var projects=((window._crm&&window._crm.projects)||[]).filter(Boolean);")
once("    }catch(e){ console.warn('no-pm scan', e); }\n  }",
     "    }catch(e){ console.warn('no-pm scan', e); }\n    SCANC=null;\n  }")

# 3. the Field home redraw keeps the other patches' blocks (direct children with an id, data-gc-keep) where they were
once("  el.innerHTML = h;\n  try { var _fpW = el.querySelector('.fh-wrap');",
     "  var _foK = []; Array.prototype.forEach.call(el.children, function(c){ if (!c.id || !c.hasAttribute('data-gc-keep')) return; var pv = c.previousElementSibling; while (pv && pv.id && pv.hasAttribute('data-gc-keep')) pv = pv.previousElementSibling; _foK.push([c, pv && pv.classList.length ? pv.classList[0] : '']); });   /* patch FIELDOPEN */\n"
     "  el.innerHTML = h;\n"
     "  try { var _foAt = {}; _foK.forEach(function(x){ var c = x[0], k = x[1]; if (D.getElementById(c.id)) return; var an = _foAt[k] || (k ? el.querySelector(':scope > .' + k) : null);\n"
     "    if (an) an.insertAdjacentElement('afterend', c); else if (k) el.appendChild(c); else el.insertBefore(c, el.firstChild); _foAt[k] = c; }); } catch (e) {}   /* the 🔔 card etc. stay (no wipe, no flicker) */\n"
     "  try { var _fpW = el.querySelector('.fh-wrap');")

# 4 + 5. AWAY: the toast is never empty; Turn on says why it failed; the card is decided once and never loops
once("function toast(t){ try { var d = D.createElement('div'); d.setAttribute('data-gc-keep', '1'); d.className = 'gc-away-toast'; d.textContent = t;",
     "function toast(t){ t = s(t); if (!t || /^[⚠️\\s]*$/.test(t)) t = '⚠ Could not turn notifications on — try again.';   /* patch FIELDOPEN: never an empty box */\n"
     "  try { var d = D.createElement('div'); d.setAttribute('data-gc-keep', '1'); d.className = 'gc-away-toast'; d.textContent = t;")

block("function pushOn(){", "\nfunction pushOff(){", r"""/* patch FIELDOPEN: every failure in plain English (owner 12/1: an iPhone showed a white box with only ⚠️) */
var HOME_MSG = '📲 On iPhone, notifications only work from the GrayCo app on your Home Screen: tap Share → Add to Home Screen, open GrayCo from there, then tap Turn on.';
var BLOCK_MSG = '🔕 Notifications are blocked for GrayCo on this phone — iPhone: Settings → Notifications → GrayCo → Allow (Android: tap the lock by the address → Notifications → Allow).';
function keysMsg(){ return isAdmin() ? '⚠ Phone notifications aren\'t set up on the server yet — the owner needs to add the VAPID keys in Netlify. Texts / e-mails still come.' : '⚠ Phone notifications are not available yet. Approvals still come by text or e-mail.'; }
function failMsg(e, step){
  var n = s(e && e.name), m = s(e && e.message);
  if (needsHomeScreen()) return HOME_MSG;
  if (n === 'NotAllowedError' || (W.Notification && W.Notification.permission === 'denied')) return BLOCK_MSG;
  if (n === 'TypeError' && /fetch|network|load/i.test(m) || /no internet|offline|network/i.test(m) || navigator.onLine === false) return '⚠ No internet — try again when this phone has signal.';
  if (step === 'sw') return '⚠ The notification helper could not start on this phone' + (m ? ' (' + m.slice(0, 80) + ')' : '') + ' — close GrayCo, open it again and tap Turn on.';
  if (n === 'InvalidCharacterError' || n === 'InvalidAccessError' || /applicationServerKey|server key|p256/i.test(m)) return isAdmin() ? '⚠ The server\'s notification key is not valid — the owner needs to check the VAPID keys in Netlify.' : '⚠ Phone notifications are not available yet. Approvals still come by text or e-mail.';
  if (n === 'AbortError' || n === 'InvalidStateError' || step === 'sub') return '⚠ This phone\'s push service did not answer' + (m ? ' (' + m.slice(0, 80) + ')' : '') + ' — try again in a minute with Wi-Fi or cell data on.';
  return '⚠ Could not turn notifications on' + (m ? ': ' + m.slice(0, 120) : n ? ' (' + n + ')' : '') + ' — try again.';
}
function pushOn(){
  if (needsHomeScreen()) { howTo(); return Promise.resolve(false); }
  if (!pushSupported()) { toast('⚠ This browser cannot show notifications. Approvals still come by text or e-mail.'); return Promise.resolve(false); }
  var perm, step = 'perm';
  try { perm = Notification.requestPermission(); } catch (e) { perm = Promise.resolve(Notification.permission); }   /* first, straight from the tap (iPhone asks only then) */
  return Promise.resolve(perm).then(function(p){
    if (p !== 'granted') { toast(p === 'denied' ? BLOCK_MSG : '🔕 Notifications were not turned on — tap Turn on again and choose Allow.'); return false; }
    step = 'state';
    return refresh(true).then(function(st){
      if (!st) { toast('⚠ No internet — try again when this phone has signal.'); return false; }
      if (!st.ok) { toast('⚠ The GrayCo server did not answer' + (st.error ? ' (' + s(st.error).slice(0, 80) + ')' : '') + ' — try again.'); return false; }
      if (!st.push || !st.push.ready || !s(st.push.key)) { toast(keysMsg()); return false; }
      step = 'sw';
      return swReg().then(function(reg){ step = 'sub'; return reg.pushManager.getSubscription().then(function(x){ return x || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(st.push.key) }); }); })
        .then(function(sub){ step = 'save'; var j = sub.toJSON ? sub.toJSON() : sub; return call({ op: 'subscribe', sub: { endpoint: j.endpoint, keys: j.keys }, device: device(), ua: s(navigator.userAgent).slice(0, 120) }); })
        .then(function(r){
          if (r && r.ok) { toast('🔔 Notifications are on for this phone — a test is on its way.'); call({ op: 'test' }); }
          else toast(!r || r.__status === 0 || r.__status >= 500 || (!s(r.error) && r.__status !== 200) ? '⚠ No internet, or the GrayCo server did not answer — try again when this phone has signal.' : '⚠ Could not save this phone on the server' + (r.error ? ' (' + s(r.error).slice(0, 100) + ')' : '') + ' — try again.');
          return refresh(true).then(function(){ return !!(r && r.ok); });
        });
    });
  }).catch(function(e){ toast(failMsg(e, step)); return false; });
}""")

block("function fieldCard(){", "\nfunction live(){", r"""/* patch FIELDOPEN (owner 12/1: "keeps coming back and going away"): decided once the server state is known (live), never shown again on
   this page once this phone is on or a Turn on failed, and the Field home redraw no longer wipes it. iPhone Safari (not the Home Screen app):
   a one-line hint instead of Turn on (Later: 7 days). Server push keys missing: only admins see it. A browser without push: nothing. */
var PC = { onSeen: false, fail: 0 };
function cardMode(){
  if (needsHomeScreen()) return 'home';
  if (!pushSupported()) return '';
  if (STATE && STATE.push && !STATE.push.ready && !isAdmin()) return '';
  return 'push';
}
function fieldCard(){
  var home = fieldHome(), c = D.getElementById('gc-away-pushcard');
  if (pushIsOn()) PC.onSeen = true;
  var mode = live() ? cardMode() : '', sk = mode === 'home' ? 'gc_away_home_later' : 'gc_away_push_later', sms = mode === 'home' ? 7 * 864e5 : 3 * 864e5;
  var want = !!home && signedIn() && live() && !!mode && !PC.onSeen && !PC.fail && !(Date.now() - (+lsGet(sk) || 0) < sms);
  if (!want) { if (c) c.remove(); return; }
  if (c && home.contains(c) && c.getAttribute('data-mode') === mode) return;
  if (c) c.remove();
  c = D.createElement('div'); c.id = 'gc-away-pushcard'; c.setAttribute('data-gc-keep', '1'); c.setAttribute('data-mode', mode);
  if (mode === 'home') {
    c.style.cssText = 'background:#ecfdf5;border:1px solid #10b981;border-radius:12px;padding:8px 12px;margin:8px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:13px Inter,Arial,sans-serif;color:#064e3b';
    c.innerHTML = '<span style="flex:1;min-width:160px">📲 <b>Approvals on this phone:</b> Share → Add to Home Screen, then open GrayCo from there.</span>' +
      '<button type="button" data-gcaway-card="how" style="border:1px solid #10b981;background:#fff;color:#065f46;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">How</button><button type="button" data-gcaway-card="later" style="border:none;background:none;color:#065f46;cursor:pointer;font-size:12px">Later</button>';
  } else {
    c.style.cssText = 'background:#ecfdf5;border:1px solid #10b981;border-radius:12px;padding:10px 12px;margin:8px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font:13.5px Inter,Arial,sans-serif;color:#064e3b';
    c.innerHTML = '<span style="font-size:22px">🔔</span><span style="flex:1;min-width:160px"><b>Get your approvals on this phone</b><br><span style="font-size:12px">A notification for each new approval — tap it to open that one.</span></span>' +
      '<button type="button" data-gcaway-card="on" style="' + BTN + 'background:#16a34a;color:#fff">Turn on</button><button type="button" data-gcaway-card="later" style="border:none;background:none;color:#065f46;cursor:pointer;font-size:12px">Later</button>';
  }
  c.onclick = function(e){ var b = e.target.closest && e.target.closest('[data-gcaway-card]'); if (!b) return; e.stopPropagation(); var a = b.getAttribute('data-gcaway-card');
    if (a === 'later') { lsSet(sk, String(Date.now())); c.remove(); return; }
    if (a === 'how') { howTo(); return; }
    b.disabled = true; pushOn().then(function(ok){ if (!ok) { PC.fail = Date.now(); } b.disabled = false; try { fieldCard(); } catch (x) {} }, function(){ PC.fail = Date.now(); try { fieldCard(); } catch (x) {} }); };
  home.insertBefore(c, home.firstChild);
}""")

open(p, 'w', encoding='utf-8').write(s); print('FIELDOPEN applied')
