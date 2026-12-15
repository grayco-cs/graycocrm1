<script id="gc-patch-pbtrades">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch PBTRADES (owner 12/15): "In estimate builder make sure we can draft every single trade from a simple plan set floor
   plan drawing with even pencil."  PlanBuilder's "📤 Send to Estimate Builder — all trades" makes ONE DRAFT ESTIMATE PER
   TRADE here, through the same estimate records (patch PBMANUAL's newEstimate / addLines):
     _gcPBMANUAL.draftTrade({ planId, planName, pid, kind, jobName, client, trade, tradeName, lines, estId }) →
       { ok, id, name, added, archived, fresh }
   • The draft is "Draft — <trade> — <plan>", status Draft, on the job / lead when the plan is tied to one. It is NOT linked to
     the plan (no pbLinked): the plan's own estimate keeps going where it went; est.pbTrade / est.pbTradePlan say where it came
     from.
   • Sending again updates the same draft (not a new one): its earlier PlanBuilder lines for that trade are ARCHIVED on the
     estimate (est.pbTradeArchived — never deleted); lines a person typed stay as they are. A submitted / sent / won estimate
     is never changed: a new draft is made instead.
   • Lines come in as calculator lines (line.calc.key = "pbtrades:<trade>"): quantities only from the drawing and the setup
     answers; "Needs info" lines are $0; labor is one $0 "Sub needed" line; a price only from the Rate Book / Products, else
     "price needed" at $0.
   • Roles, not names: whoever may make estimates (patch PBMANUAL canEstimate). Prices and takeoff stay staff-only.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PBTRADES__) return; window.__GC_PBTRADES__ = true;
var W = window;
function s(v){ return (v == null ? '' : String(v)).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var LOCKED = /submitted|won|lost|sent|signed|accepted|approved|awarded/i;
function M(){ return W._gcPBMANUAL; }
function PB(){ return W._gcPBEST; }
function stGet(k){ try { return Promise.resolve(W.storage && W.storage.get ? W.storage.get(k, true) : null).then(function(r){ return r && r.value != null ? arr(r.value) : []; }, function(){ return []; }); } catch (e) { return Promise.resolve([]); } }
function idbList(){ try { return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('estimates') : null).then(arr, function(){ return []; }); } catch (e) { return Promise.resolve([]); } }
function live(){ try { return PB() && PB().ebReady && PB().ebReady() && typeof estimates !== 'undefined' ? estimates : null; } catch (e) { return null; } }
/* the draft for this plan + trade still open for changes (the one PlanBuilder last sent to, when it is still that draft) */
function okDraft(e, planId, trade){ return !!e && e.pbTrade === trade && e.pbTradePlan === planId && !e.archived && !LOCKED.test(s(e.status)); }
function findDraft(planId, trade, hint){
  if (hint) return Promise.resolve(PB()._newestEst(hint)).then(function(e){ return okDraft(e, planId, trade) ? hint : findDraft(planId, trade, ''); }, function(){ return findDraft(planId, trade, ''); });
  var l = live();
  return Promise.all([l ? Promise.resolve(l) : stGet('gc_ests_v2'), idbList()]).then(function(r){
    var c = arr(r[0]).concat(arr(r[1])).filter(function(e){ return okDraft(e, planId, trade); });
    c = c.filter(function(e){ var t = false; try { t = typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('estimates', e.id); } catch (x) {} return !t; });
    c.sort(function(a, b){ return s(b.savedAt || b.updatedAt).localeCompare(s(a.savedAt || a.updatedAt)); });
    return c.length ? c[0].id : '';
  });
}
function stamp(est){
  var st = {}; try { st = Object.assign({}, settings); } catch (e) {}
  try { Object.assign(est, PB().totalsOf(arr(est.lines), st)); } catch (e) {}
  var t = Math.max(Date.now(), (Date.parse(s(est.updatedAt || est.savedAt)) || 0) + 1), at = new Date(t).toISOString();
  est.pbRev = (+est.pbRev || 0) + 1; est.savedAt = est.updatedAt = at;
  return est;
}
function tag(est, o){
  est.pbTrade = s(o.trade); est.pbTradeName = s(o.tradeName); est.pbTradePlan = s(o.planId); est.pbTradePlanName = s(o.planName);
  est.pbTradeAt = new Date().toISOString();
}
W.__gcPbtradesInstall = function(){
  var m = M(); if (!m || m.draftTrade || typeof m.newEstimate !== 'function' || typeof m.addLines !== 'function') return !!(m && m.draftTrade);
  m.draftTrade = function(o){
    o = o || {};
    if (m.canEstimate && !m.canEstimate()) return Promise.resolve({ ok: false, why: 'Estimates are for admins, the office, estimators and project managers.' });
    var trade = s(o.trade), key = 'pbtrades:' + trade, lines = arr(o.lines).filter(function(l){ return s(l.desc); });
    if (!trade || !s(o.planId)) return Promise.resolve({ ok: false, why: 'no trade or plan' });
    if (!lines.length) return Promise.resolve({ ok: false, why: 'nothing to send' });
    var P = PB(); if (!P || typeof P._newestEst !== 'function' || typeof P._writeEst !== 'function') return Promise.resolve({ ok: false, why: 'the Estimate Builder is not ready yet' });
    var archived = 0, fresh = false;
    return findDraft(s(o.planId), trade, s(o.estId)).then(function(id){
      if (id) return P._newestEst(id).then(function(est){
        if (!est) return '';
        var keep = [], old = [];
        arr(est.lines).forEach(function(l){ if (l.calc && l.calc.key === key && s(l.calc.planId) === s(o.planId)) old.push(l); else keep.push(l); });
        archived = old.length;
        if (old.length) est.pbTradeArchived = arr(est.pbTradeArchived).concat(old.map(function(l){ return Object.assign({}, l, { archivedAt: new Date().toISOString(), archivedWhy: 'replaced by a newer send from PlanBuilder' }); }));
        est.lines = keep; tag(est, o);
        return P._writeEst(stamp(est)).then(function(){ return id; });
      });
      return '';
    }).then(function(id){
      if (id) return id;
      fresh = true;
      return m.newEstimate({ name: 'Draft — ' + (s(o.tradeName) || trade) + ' — ' + (s(o.planName) || 'plan'), pid: s(o.pid), kind: s(o.kind), jobName: s(o.jobName), client: s(o.client) }).then(function(r){
        if (!r || !r.ok) throw new Error((r && r.why) || 'the draft could not be made');
        return P._newestEst(r.id).then(function(est){ if (!est) return r.id; tag(est, o); est.notes = 'Draft from PlanBuilder: quantities from the drawing and the setup answers. Needs info lines are open questions; labor is "Sub needed"; prices only from the Rate Book / Products.'; return P._writeEst(stamp(est)).then(function(){ return r.id; }); });
      });
    }).then(function(id){
      return m.addLines(id, lines, { key: key, label: 'PlanBuilder — ' + (s(o.tradeName) || trade), planId: s(o.planId), room: '' }).then(function(r){
        if (!r || !r.ok) return { ok: false, id: id, why: (r && r.why) || 'not added' };
        return { ok: true, id: id, name: r.name, added: lines.length, archived: archived, fresh: fresh, total: r.total };
      });
    }).catch(function(e){ return { ok: false, why: s(e && e.message || e) }; });
  };
  return true;
};
W.__gcPbtradesInstall();   /* PlanBuilder calls it again before a send when the Estimate Builder bridge came later (no timers) */
try { console.log('[GC] PlanBuilder → one draft estimate per trade (patch PBTRADES) — _gcPBMANUAL.draftTrade'); } catch (e) {}
})();
</script>
