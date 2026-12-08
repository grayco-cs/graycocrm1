/* patch SPAM2 (owner 12/8: "We shouldn't see these leads ever, you should be screening these leads so we don't see them") — after each
   Lead Inbox load (pull → importItems), ONCE per load, on an admin / office desk only (the people who import the Lead Inbox), never on a
   stale copy: a CRM lead whose Lead Inbox item the Sales & spam filter took (the server's screen, the new-lead alert or the 12/8 backfill
   "screened later (12/8)") is moved to 🧹 Sales & spam here too — the same fields "✕ Not a lead" writes (_gcLeadWatchCore.notLeadFields:
   archived with the reason, stamped in _fe so an older copy on another computer never brings it back, never deleted) + sgKind 'sales' and
   spamMove { at, why, inboxId, was }. Archived, it is off the Leads list, its counts, the scoreboard and the To-Dos. When the office picks
   "Actually a lead" (the item is back in the Lead Inbox with notSpam), the lead is put back as it was (spamMove.was). Saved through the
   Leads hub's patchLead (the sync rules). Nothing is sent to anyone. */
var SPAM2_BY = 'Sales & spam filter', SPAM2 = { last: null, busy: false };
function spam2Desk(){
  try { if (isAdmin()) return true; } catch (e) {}
  try { return !!(window._gcIsOfficeFull && window._gcIsOfficeFull()); } catch (e) { return false; }
}
function spam2Plan(){
  var gone = {}, back = {};
  arr(S && S.screened).forEach(function(x){ if (x && x.id) gone[s(x.id)] = s(x.why) || 'screened by the Sales & spam filter'; });
  arr(S && S.items).forEach(function(it){
    if (!it || !it.id || it.stub) return; var ex = it.leadExtra || {};
    if (it.status === 'dismissed' && it.dismissedBy === SPAM2_BY && !/^subs?$/i.test(s(ex.sgKind)) && !/^sub \/ supplier/i.test(s(it.dismissReason))) { if (!gone[it.id]) gone[it.id] = s(it.dismissReason) || 'screened by the Sales & spam filter'; }
    else if ((it.status === 'new' || it.status === 'imported') && ex.notSpam === true) back[it.id] = 1;
  });
  var move = [], undo = [];
  arr(window._crm && window._crm.leads).forEach(function(l){
    if (!l || !l.id || l.deleted || l._deleted) return;
    var ex = l.leadExtra || {}, iid = s(l.inboxId) || s(l.inboxLinked) || (/^LEADIN-/.test(s(l.id)) ? 'LI-' + s(l.id).slice(7) : '');
    if (!iid) return;
    if (gone[iid] && !back[iid] && !l.archived && !l.converted && !s(l.pid) && l.notSpam !== true && ex.notSpam !== true && !/^(won|lost)$/i.test(s(l.stage)) && !(l.spamMove && l.spamMove.restoredAt))
      move.push({ id: s(l.id), iid: iid, why: gone[iid] });
    else if (back[iid] && l.archived && l.spamMove && s(l.archivedBy) === SPAM2_BY && !l.spamMove.restoredAt) undo.push({ id: s(l.id), iid: iid });
  });
  return { move: move, undo: undo };
}
function spam2Sync(){
  if (SPAM2.busy || !spam2Desk()) return Promise.resolve(null);
  try { if (window._gcStaleGate && window._gcStaleGate.holdSweeps()) return Promise.resolve(null); } catch (e) {}
  var H = window._gcLeadsHub, C = window._gcLeadWatchCore;
  if (!H || typeof H.patchLead !== 'function' || !C || typeof C.notLeadFields !== 'function') return Promise.resolve(null);
  var P = spam2Plan(); if (!P.move.length && !P.undo.length) return Promise.resolve(SPAM2.last = { moved: [], restored: [] });
  SPAM2.busy = true;
  var out = { moved: [], restored: [] }, me = ''; try { me = s(window.__GC_AUTH__ && window.__GC_AUTH__.email && window.__GC_AUTH__.email()); } catch (e) {}
  var one = function(i){
    if (i >= P.move.length + P.undo.length) return Promise.resolve();
    var m = P.move[i], u = m ? null : P.undo[i - P.move.length], at = new Date().toISOString();
    var fn = m ? function(l){
      var why = 'moved to 🧹 Sales & spam (' + m.why.slice(0, 200) + ')';
      var was = { stage: s(l.stage), pm: s(l.pm), pmEmail: s(l.pmEmail), estimator: s(l.estimator), estimatorEmail: s(l.estimatorEmail), apm: s(l.apm), inboxState: s(l.inboxState) };
      Object.assign(l, C.notLeadFields(l, why, { name: SPAM2_BY, email: me }, Date.now()), { sgKind: 'sales', spamMove: { at: at, by: SPAM2_BY, why: m.why.slice(0, 300), inboxId: m.iid, was: was } });
      l.activity = arr(l.activity).concat([{ id: 'SPAM2_' + l.id, at: at, by: SPAM2_BY, type: 'system', text: '🧹 Moved to Leads → 🧹 Sales & spam: ' + m.why.slice(0, 200) + '. Not a customer lead — no PM, no reminders, no texts. Archived, not deleted. If it is a real customer: 🧹 Sales & spam → "Actually a lead".' }]).slice(-200);
    } : function(l){
      var w = (l.spamMove && l.spamMove.was) || {}, f = Object.assign({}, l._fe || {});
      f.lwNot = { v: null, at: at, by: me || 'office' };
      Object.assign(l, { archived: false, archivedAt: '', archivedBy: '', archivedWhy: '', lwNot: null, sgKind: '', notSpam: true, _fe: f,
        stage: w.stage || l.stage, pm: w.pm || l.pm, pmEmail: w.pmEmail || l.pmEmail, spamMove: Object.assign({}, l.spamMove, { restoredAt: at }) });
      l.leadExtra = Object.assign({}, l.leadExtra || {}, { notSpam: true });
      l.activity = arr(l.activity).concat([{ id: 'SPAM2B_' + l.id, at: at, by: SPAM2_BY, type: 'system', text: '✅ Actually a lead — back from 🧹 Sales & spam.' }]).slice(-200);
    };
    return Promise.resolve(H.patchLead(m ? m.id : u.id, fn)).then(function(ok){ if (ok !== false) (m ? out.moved : out.restored).push(m ? m.id : u.id); }, function(){}).then(function(){ return one(i + 1); });
  };
  return one(0).then(function(){
    SPAM2.busy = false; SPAM2.last = out;
    if (out.moved.length || out.restored.length) { try { console.log('[GC] 🧹 SPAM2: ' + out.moved.length + ' lead(s) moved to Sales & spam, ' + out.restored.length + ' put back.'); } catch (e) {} }
    return out;
  }, function(){ SPAM2.busy = false; return null; });
}
window._gcSpam2 = { sync: spam2Sync, plan: spam2Plan, state: function(){ return SPAM2; } };
