#!/usr/bin/env python3
"""patch APPRSAFE: ✅ Approvals on the page, for somebody who sees no money (a superintendent, an Assistant PM, the field, marketing; by role): the cards come from the
  server's own door (portal.js approval / list: their own cards, no amounts; netlify/functions/_lib/apprsee.js), not from the stored list. At most one question in two
  minutes (the look every 20 seconds stays on the page), at once when Approvals is opened and after a decision. A card the server says is not theirs to decide shows no
  buttons and does not count as waiting on them. Admins, the office, PMs and estimators: nothing changes.
Idempotent: each anchor once; "already patched" on a re-run.   Usage: python3 tools/patch_APPRSAFE.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch APPRSAFE: their own cards, from the server */'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count', src.count(MARK))
    print('already patched'); sys.exit(0)
def sub(a, b):
    global src
    assert src.count(a) == 1, (a[:70], src.count(a)); src = src.replace(a, b)
sub("""function load(){
  if(loading) return loading;
  var c = creds(); if(!c.u || !c.k) return Promise.resolve(list);
  loading = window.fetch(c.u + '/rest/v1/gc_kv?key=in.(' + K + ',gc_apx_decided_approvals,gc_inv_seen)""", MARK + """
var doorAt = 0, viaDoor = false, DOOR_MS = 120000;
function ownDoor(){
  if(isAdmin() || officeMe()) return false;
  try{ var u = myUser(); if(!u && !((window._crm||{}).users || []).length) return false; if(u && s(u.role) && !s(window._gcRP && window._gcRP.role && window._gcRP.role())) return false; return !!window._gcJobUpdates.noMoney(); }catch(e){ return false; }
}
function askDoor(){
  if(viaDoor && Date.now() - doorAt < DOOR_MS) return Promise.resolve(false);
  if(!viaDoor){ viaDoor = true; list = []; } doorAt = Date.now();
  var c = creds(), at = doorAt;   /* what was decided on this person's other devices stays shared (patch APPRSYNC) */
  try{ window.fetch(c.u + '/rest/v1/gc_kv?key=eq.gc_apx_decided_approvals&select=key,value', { headers:{ apikey:c.k, Authorization:'Bearer ' + c.k }, cache:'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(l){ if(Array.isArray(l) && l[0] && window._gcApprShared) window._gcApprShared.take(l[0].value); }).catch(function(){}); }catch(e){}
  return window.fetch(FN, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ action:'approval', op:'list' }) }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(j){ var v = j && j.ok ? norm(j.items) : null; if(v){ list = v; loadedAt = Date.now(); } else if(doorAt === at) doorAt = at - DOOR_MS + 20000; });   /* no answer: again in 20 seconds */
}
function load(){
  if(loading) return loading;
  var c = creds(); if(!c.u || !c.k) return Promise.resolve(list);
  if(ownDoor()){ loading = askDoor().then(function(){ paint(); try{ obReplay(); }catch(e){} return list; }).catch(function(){ return list; }).then(function(v){ loading = null; return v; }); return loading; }
  viaDoor = false;
  loading = window.fetch(c.u + '/rest/v1/gc_kv?key=in.(' + K + ',gc_apx_decided_approvals,gc_inv_seen)""")
sub("""function waitingOnMe(x){
  if(x.status !== 'waiting') return false;""", """function waitingOnMe(x){
  if(x.status !== 'waiting' || x.fieldOk === false) return false;   /* APPRSAFE */""")
sub("function canAct(x){ return x.status === 'waiting' && (", "function canAct(x){ return x.status === 'waiting' && x.fieldOk !== false /* APPRSAFE */ && (")
sub("      paint(); load();\n      return j;", "      doorAt = 0; paint(); load();   /* APPRSAFE */\n      return j;")
sub("  render(ov); load();", "  if(Date.now() - doorAt > 15000) doorAt = 0; render(ov); load();   /* APPRSAFE */")
open(path, 'w', encoding='utf-8').write(src)
print('patched: somebody who sees no money reads their own approval cards from the server')
