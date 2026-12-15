#!/usr/bin/env python3
r"""Idempotent patch STAYSIGNEDIN (owner 12/15: "Make sure everyone that signs in once stays signed in"; for the CRM:
"For all non hourly employees of CRM let them stay signed in. Hourly this is how they sign in").

The company sign-in block of index.html (crm.grayco-cs.com). STAYIN (12/9) already took the idle sign-out away for everyone;
the Supabase sign-in itself has no end date unless the project's Auth settings set one. What still signed people out:
  * the browser erased its storage (iPhone Safari after 7 days of Safari use without opening the CRM, a phone short of space)
    → the sign-in screen although nobody signed them out;
  * a database / function call refused with 401 (the hour-long access token ran out while the laptop slept, the clock of the
    device off) was an error on the screen instead of a silent renewal.
For staff who are NOT hourly — the pay record decides on the server (netlify/functions/staykeep.js: payrollProfiles payType,
else the people list's payType, the auto clock-out's isHourly rule; never a name; no pay type → as before):
  1. after every sign-in and every renewal the page sends the new sign-in to /.netlify/functions/staykeep (keep), which keeps a
     sealed HttpOnly backup cookie and answers { long }; S.long remembers the answer (hourly / no pay type → false, and the
     server removes any old backup — a person moved from salaried to hourly loses it on their next renewal; hourly → salaried
     gets it on their next sign-in or renewal);
  2. the CRM opened with no sign-in in storage (and not signed out on purpose here) asks staykeep (restore) once — the server
     renews that backup with Supabase itself, re-checks staff + pay type, and hands back a fresh sign-in; anything else → the
     sign-in screen as before;
  3. a 401 from the database or a GrayCo function → renewed once silently and sent again (only a request that can be sent
     again: a URL and a plain body);
  4. the browser is asked to keep this site's storage (navigator.storage.persist) so it is not cleared to free space.
Hourly people (and anyone without a pay type) keep exactly today's sign-in: no backup, no restore, no 401 retry.
Sign out / Lock / not on the staff list / a sign-in that really ended: the backup is removed too (forget) and this device
marks itself signed out (gc_auth_out), so nothing brings it back.
Usage: python3 tools/patch_STAYSIGNEDIN.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_STAYSIGNEDIN__'

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('STAYSIGNEDIN anchor count != 1', what, n, old[:160])
    return s.replace(old, new)

PAGE = [
('header', """   This block runs before every other script, so nothing can talk to the
   database before it is in place.""",
 """   5. """ + MARK + """ STAYSIGNEDIN (owner 12/15): staff who are not hourly (the server's pay-record check, staykeep.js)
      also get a sealed backup of this device's sign-in (restored when the browser erased its storage) and a silent
      renewal + one resend on a 401. Hourly people: exactly as before.
   This block runs before every other script, so nothing can talk to the
   database before it is in place."""),
('fromAuth carries long', """    role: prev ? prev.role : '', roleKnown: prev ? !!prev.roleKnown : false, marketing: prev ? !!prev.marketing : false,   /* patch MM */
    validatedAt: now()""",
 """    role: prev ? prev.role : '', roleKnown: prev ? !!prev.roleKnown : false, marketing: prev ? !!prev.marketing : false,   /* patch MM */
    long: prev ? prev.long === true : false,   /* STAYSIGNEDIN: the server said "not hourly" (staykeep keep) */
    validatedAt: now()"""),
('keep after renewal', """        S = fromAuth(r.json, S); store(S); pushTokenToClients(); scheduleRefresh(); refuseN = 0;   /* STAYIN */""",
 """        S = fromAuth(r.json, S); store(S); pushTokenToClients(); scheduleRefresh(); refuseN = 0;   /* STAYIN */ keepNote();   /* STAYSIGNEDIN */"""),
('keep after sign-in', """    try { localStorage.setItem('gc_auth_last_email', email); } catch (e) {}
    touch(true);
    pushTokenToClients(); scheduleRefresh();
    setMode('online');""",
 """    try { localStorage.setItem('gc_auth_last_email', email); } catch (e) {}
    touch(true);
    pushTokenToClients(); scheduleRefresh();
    try { localStorage.removeItem(OUT); } catch (e) {} keepNote();   /* STAYSIGNEDIN */
    setMode('online');"""),
('lock forgets', """  S = null; store(null); closePw();   /* patch PWRESET */""",
 """  S = null; store(null); closePw();   /* patch PWRESET */
  keepForget();   /* STAYSIGNEDIN: the device's backup goes too, and this device stays signed out */"""),
('401 retry sb', """    return ensureFresh().then(function(){
      if (!S) return gcFetch(input, init);
      return spSend(input, init);   /* patch SYNCPERF */
    });""",
 """    return ensureFresh().then(function(){
      if (!S) return gcFetch(input, init);
      var used = S.access_token;   /* STAYSIGNEDIN */
      return spSend(input, init).then(function(res){ return again401(res, used, input, init, function(){ return spSend(input, init); }); });   /* patch SYNCPERF */
    });"""),
('401 retry fn', """    return ensureFresh().then(function(){ return S ? nativeFetch(input, withAuth(input, init, false)) : gcFetch(input, init); });   /* EVE1207 fn: signed out meanwhile -> the rule below */""",
 """    return ensureFresh().then(function(){ if (!S) return gcFetch(input, init); var used = S.access_token; return nativeFetch(input, withAuth(input, init, false)).then(function(res){ return again401(res, used, input, init, function(){ return nativeFetch(input, withAuth(input, init, false)); }); }); });   /* EVE1207 fn: signed out meanwhile -> the rule below */   /* STAYSIGNEDIN: 401 → renewed, sent once more */"""),
('helpers', """var RENEW_CAP = 6000;   /* EVE1208 cap: the sign-in renewal's hard limit per try */""",
 """var RENEW_CAP = 6000;   /* EVE1208 cap: the sign-in renewal's hard limit per try */
/* ── STAYSIGNEDIN (owner 12/15) ──────────────────────────────────────────────
   keepNote(): after a sign-in / renewal, the new sign-in goes to staykeep (keep) — the server decides by the pay record
   whether this person keeps a backup (S.long). keepForget(): Sign out & co. restore(): the CRM opened with nothing in
   storage → the backup, renewed and re-checked by the server. again401(): a 401 → renewed once and sent again (S.long only). */
var KEEP_FN = '/.netlify/functions/staykeep', OUT = 'gc_auth_out', keptRt = '', restoring = false;
function keepPost(body, token){
  var h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  return nativeFetch(KEEP_FN, { method: 'POST', headers: h, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' })
    .then(function(r){ return r.json().then(function(j){ return { status: r.status, json: j || {} }; }, function(){ return { status: r.status, json: {} }; }); });
}
function keepNote(){
  try {
    if (!S || !S.refresh_token || S.refresh_token === keptRt || !/^https?:$/.test(location.protocol)) return;
    var day = new Date().toISOString().slice(0, 10);
    try { if (S.long === false && localStorage.getItem('gc_auth_keepchk') === day) return; localStorage.setItem('gc_auth_keepchk', day); } catch (e) {}   /* hourly / no pay type: asked again once a day (a change of pay type), not at every renewal */
    var rt = S.refresh_token; keptRt = rt;
    keepPost({ action: 'keep', app: 'crm', refresh_token: rt }, S.access_token).then(function(r){
      if (!S || S.refresh_token !== rt) return;
      if (r.status === 200 && r.json && r.json.ok === true) {
        var was = S.long === true; S.long = r.json.long === true; store(S);
        if (S.long && !was) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function(){}); } catch (e) {} }
      } else if (r.status >= 500 || r.status === 0) keptRt = '';   /* not saved: the next renewal tries again */
    }, function(){ keptRt = ''; });
  } catch (e) {}
}
function keepForget(){
  keptRt = '';
  try { localStorage.setItem(OUT, '1'); } catch (e) {}
  try { if (/^https?:$/.test(location.protocol)) keepPost({ action: 'forget', app: 'crm' }).catch(function(){}); } catch (e) {}
}
function restore(){
  var out = ''; try { out = localStorage.getItem(OUT) || ''; } catch (e) {}
  if (out === '1' || !/^https?:$/.test(location.protocol) || !window.fetch || !/(?:^|;\\s*)gc_skeep_crm_on=1(?:;|$)/.test(document.cookie || '')) return Promise.resolve(false);   /* no backup on this device: no call */
  restoring = true;
  var cap = new Promise(function(res){ nST(function(){ res(null); }, 8000); });
  return Promise.race([keepPost({ action: 'restore', app: 'crm' }).catch(function(){ return null; }), cap]).then(function(r){
    restoring = false;
    var j = r && r.status === 200 && r.json, ss = j && j.ok === true && j.session;
    if (S || !ss || !ss.access_token || !ss.refresh_token || !ss.user || !ss.user.email) return false;
    S = fromAuth(ss, null); S.long = true; store(S); keptRt = S.refresh_token;
    return true;
  }, function(){ restoring = false; return false; });
}
function canResend(input, init){
  if (!(typeof input === 'string' || input instanceof URL)) return false;
  var b = init && init.body;
  return b == null || typeof b === 'string' || (typeof URLSearchParams === 'function' && b instanceof URLSearchParams) || (typeof Blob === 'function' && b instanceof Blob) || (typeof FormData === 'function' && b instanceof FormData) || (typeof ArrayBuffer === 'function' && (b instanceof ArrayBuffer || ArrayBuffer.isView(b)));
}
function again401(res, used, input, init, send){
  try {
    if (!res || res.status !== 401 || !S || S.long !== true || !canResend(input, init) || (init && init.signal && init.signal.aborted)) return res;
    var go = function(){ return S && S.access_token && S.access_token !== used ? send() : res; };
    if (S.access_token !== used) return go();   /* renewed meanwhile (another call did it): just send again */
    return refresh().then(go, function(){ return res; });
  } catch (e) { return res; }
}"""),
('boot restores', """  if (!S) { setMode('none'); showGate(''); return; }""",
 """  if (!S) {
    setMode('none');
    /* STAYSIGNEDIN: nothing in storage — the device's backup first (not after a Sign out here); else the sign-in screen as before */
    var outNow = ''; try { outNow = localStorage.getItem(OUT) || ''; } catch (e) {}
    if (outNow !== '1' && /^https?:$/.test(location.protocol)) {
      restore().then(function(ok){
        if (!ok || !S) { if (!S) showGate(''); return; }
        touch(true); pushTokenToClients(); scheduleRefresh(); setMode('online');
        checkStaff().then(function(st){ if (st === 'not-staff') lock('This account is no longer on the GrayCo staff list.'); else if (S) matchAppUser(S.email, ''); });
      });
      return;
    }
    showGate(''); return;
  }"""),
('no gate while restoring', """if (!S && mode === 'none') showGate(gateMsg ? gateMsg.textContent : ''); });""",
 """if (!S && mode === 'none' && !restoring) showGate(gateMsg ? gateMsg.textContent : ''); });   /* STAYSIGNEDIN: not while the backup is asked for */"""),
('keep on open', """  /* STAYIN: no idle sign-out when the CRM opens (was: "Signed out after 8 hours without use") */
  scheduleRefresh();""",
 """  /* STAYIN: no idle sign-out when the CRM opens (was: "Signed out after 8 hours without use") */
  scheduleRefresh();
  try { if (S.long === undefined || (S.long === true && !localStorage.getItem('gc_auth_kept_' + new Date().toISOString().slice(0, 7)))) { localStorage.setItem('gc_auth_kept_' + new Date().toISOString().slice(0, 7), '1'); nST(keepNote, 4000); } } catch (e) {}   /* STAYSIGNEDIN: a sign-in from before this (never sent), and the backup's cookie renewed once a month */"""),
]

def main():
    s = open(path, encoding='utf-8').read()
    if MARK in s:
        print('STAYSIGNEDIN: already patched'); return
    for what, old, new in PAGE:
        s = once(s, old, new, what)
    open(path, 'w', encoding='utf-8').write(s)
    print('STAYSIGNEDIN: patched', len(PAGE), 'places')

if __name__ == '__main__':
    main()
