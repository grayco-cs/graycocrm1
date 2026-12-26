#!/usr/bin/env python3
# patch SCHEDHOLD (code check 12/26, fault 32): a job set to on hold (also bidding, estimating, lost …) lost all its coming schedule
# items with no message, and Active did not bring them back. Now the coming items are HELD (tentative + heldByStatus): off every
# calendar, portal, text and reminder, still on 📋 Tentative, one line says how many, and Active puts them back as they were.
#   window._gcSchedBack(pid) puts a job's held items back. Same rule on the server: netlify/functions/_lib/schedvis.js.
# SCHEDHOLD2 (second look): a held item whose day passed meanwhile does not come back (it would read as a visit that took place): it
# stays held on 📋 Tentative and one line says so; "Post as the schedule" never posts held items. A job made active somewhere else
# (server, another person): netlify/functions/_lib/srvjobs.js puts the coming ones back. An untouched page gets both parts.
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'SCHEDHOLD2' in s: print('SCHEDHOLD: already patched'); sys.exit(0)
STEP, HAD = 'patch SCHEDHOLD', {}   # HAD: a copy in tools/ that already has this step is left alone
def rep(a, b, extra=None):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
    if extra:   # the block's own copy in tools/, word for word
        f = os.path.join(HERE, extra); c = open(f, encoding='utf-8').read()
        if HAD.setdefault((extra, STEP), STEP in c): return
        assert c.count(a) == 1, (extra, c.count(a)); open(f, 'w', encoding='utf-8').write(c.replace(a, b))
if 'patch SCHEDHOLD' not in s:
    # 1. the status change: hold instead of taking off; Active puts back
    rep('''        if(goLive){
          // Promote this job's tentative items to active/company schedule.
          out = live.map(function(s){
''', '''        if(goLive){
          // Promote this job's tentative items to active/company schedule.
          out = live.map(function(s){
            if(isHeld(s) && s.pid===pid) return /^complete/.test(st) ? s : unhold(s);   /* patch SCHEDHOLD */
''')
    rep('''          // Demoted / on hold: drop this job's FUTURE items (past stays as history).
          out = live.filter(function(s){
            if(s && s.pid===pid && isFuture(s)) return false;   // remove upcoming
            return true;
          });
        }
''', '''          // Demoted / on hold: HOLD this job's future items (patch SCHEDHOLD: they used to be taken off for good).
          var at = new Date().toISOString();
          out = live.map(function(s){ return canHold(s, pid) ? Object.assign({}, s, { heldByStatus: st, heldAt: at, heldWas: { scope: s.scope || '', tentative: s.tentative === true }, tentative: true, scope: 'tentative', updatedAt: at }) : s; });
        }
''')
    rep('''  // Called whenever a project's status changes. Operates ONLY on the live schedule (prev) -
''', '''  /* patch SCHEDHOLD: which rows are held, and a held row as it was before */
  function isHeld(s){ return !!(s && s.heldByStatus && s.tentative === true); }
  function canHold(s, pid){ return !!(s && s.pid===pid && isFuture(s) && !isHeld(s) && s.deleted !== true && s.archived !== true && s.scope !== 'personal'); }
  function unhold(s){
    var w = s.heldWas || {}, x = Object.assign({}, s, { scope: w.scope || 'company', tentative: w.tentative === true, heldByStatus: '', updatedAt: new Date().toISOString() });
    delete x.heldWas; delete x.heldAt; return x;
  }
  window._gcSchedBack = function(pid){
    var L = (window._crm && window._crm.schedule) || [], n = L.filter(function(s){ return isHeld(s) && s.pid===pid; }).length;
    if(!n || !window._setSchedule) return 0;
    var back = function(prev){ return (Array.isArray(prev) ? prev : []).map(function(s){ return isHeld(s) && s.pid===pid ? unhold(s) : s; }); };
    window._setSchedule(function(prev){
      var out = back(prev);
      try{ if(window.idbSet) window.idbSet('schedule', out); }catch(e){}
      try{ if(window._supaUpsert) window._supaUpsert('schedule', out); }catch(e){}
      return out;
    });
    try{ window._crm.schedule = back(window._crm.schedule); }catch(e){}
    try{ if(window._gcFoNote) window._gcFoNote('\\uD83D\\uDCC5 ' + n + ' schedule item' + (n===1?' is':'s are') + ' back on the schedule.', 'ok'); }catch(e){}
    return n;
  };

  // Called whenever a project's status changes. Operates ONLY on the live schedule (prev) -
''')
    rep('''      if(!goLive && !takeOff) return;   // neutral status - leave schedule as-is
''', '''      if(!goLive && !takeOff) return;   // neutral status - leave schedule as-is
      if(takeOff){ var nh = ((window._crm && window._crm.schedule) || []).filter(function(s){ return canHold(s, pid); }).length;   /* patch SCHEDHOLD */
        try{ if(nh && window._gcFoNote) window._gcFoNote('\\uD83D\\uDCC5 ' + nh + ' coming schedule item' + (nh===1?' is':'s are') + ' on hold with the job. ' + (nh===1?'It comes':'They come') + ' back when the job is active again.', 'info'); }catch(e){} }
''')
    # 2. what people see: held rows are not the schedule (page and server carry the same rule)
    rep('''    var r = list[i], hide = isDraft(r) || custGone(r);
''', '''    var r = list[i], hide = isDraft(r) || custGone(r) || !!(r && r.heldByStatus && r.tentative === true);   /* patch SCHEDHOLD: on hold with its job (posted by a person = no longer held) */
''', 'schedpick_core.js')
    # 3. "My schedule" on the computer does not list them (📋 Tentative does)
    rep('return U==="mine"?(F.assignee===xe||', 'return U==="mine"?!(F.heldByStatus&&F.tentative===!0)&&(F.assignee===xe||')
    # 4. Active: held items go back first; only a real tentative schedule is asked about
    rep('''      if (pid && GO.test(s(st)) && tentOf(pid).length) {
''', '''      if (pid && GO.test(s(st)) && W._gcSchedBack) W._gcSchedBack(pid);   /* patch SCHEDHOLD */
      if (pid && GO.test(s(st)) && tentOf(pid).length) {
''', 'tentpost.js')
    rep('''    ask(p.id, 'status');
''', '''    if (W._gcSchedBack) W._gcSchedBack(p.id);   /* patch SCHEDHOLD */
    ask(p.id, 'status');
''', 'tentpost.js')
STEP = 'SCHEDHOLD2'
# 5. only what is still to come goes back
rep('''            if(isHeld(s) && s.pid===pid) return /^complete/.test(st) ? s : unhold(s);   /* patch SCHEDHOLD */
''', '''            if(isHeld(s) && s.pid===pid) return /^complete/.test(st) || !isFuture(s) ? s : unhold(s);   /* patch SCHEDHOLD */
''')
rep('''  window._gcSchedBack = function(pid){
    var L = (window._crm && window._crm.schedule) || [], n = L.filter(function(s){ return isHeld(s) && s.pid===pid; }).length;
    if(!n || !window._setSchedule) return 0;
    var back = function(prev){ return (Array.isArray(prev) ? prev : []).map(function(s){ return isHeld(s) && s.pid===pid ? unhold(s) : s; }); };
''', '''  var passedAt = {};   /* SCHEDHOLD2: a held item whose day passed was no visit: it stays off the schedule, and one line says so */
  window._gcSchedBack = function(pid){
    var L = ((window._crm && window._crm.schedule) || []).filter(function(s){ return isHeld(s) && s.pid===pid && s.deleted !== true && s.archived !== true; }), n = L.filter(isFuture).length, m = L.length - n;
    if(m && !(Date.now() - passedAt[pid] < 600000)){ passedAt[pid] = Date.now();
      try{ if(window._gcFoNote) window._gcFoNote('\\uD83D\\uDCC5 ' + m + ' schedule item' + (m===1?' was':'s were') + ' on hold and the day has passed. Pick a new day on Schedule, Tentative.', 'info'); }catch(e){} }
    if(!n || !window._setSchedule) return 0;
    var back = function(prev){ return (Array.isArray(prev) ? prev : []).map(function(s){ return isHeld(s) && s.pid===pid && isFuture(s) ? unhold(s) : s; }); };
''')
# 6. "Post as the schedule" is about a tentative schedule, not about held items
rep('''function isTent(x){ return !!x && !x.deleted && (x.tentative === true || s(x.scope) === 'tentative'); }
''', '''function isTent(x){ return !!x && !x.deleted && !(x.heldByStatus && x.tentative === true) && (x.tentative === true || s(x.scope) === 'tentative'); }   /* SCHEDHOLD2: held with its job = not posted from here */
''', 'tentpost.js')
open(P, 'w', encoding='utf-8').write(s); print('SCHEDHOLD: patched')
