<script id="gc-patch-pbtrades">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch PBTRADES (owner 12/15): "In estimate builder make sure we can draft every single trade from a simple plan set floor
   plan drawing with even pencil."  PlanBuilder's "📤 Send to Estimate Builder — all trades" makes ONE DRAFT ESTIMATE with a
   SECTION PER TRADE (owner 12/15 "one draft, a section per trade"), through the same estimate records (patch PBMANUAL's
   newEstimate / addLines):
     _gcPBMANUAL.draftAll({ planId, planName, pid, kind, jobName, client, sections: [{ trade, tradeName, lines }], estId }) →
       { ok, id, name, added, archived, fresh, sections: [{ trade, tradeName, added }] }
   • A section is the Estimate Builder's own grouping: the line's category (line.cat = the trade's name — the builder's
     category badge, its "By category" totals and the proposal's one-line-per-trade roll-up). The sections come in the
     order PlanBuilder sends them (the 14 trades' order; empty trades are not sent); each section's "Needs info" lines and
     its "Sub needed" labor line stay inside it. Lines a person typed with a trade's category join that section; other
     typed lines stay after the sections, in their order.
   • The draft is "Draft — All trades — <plan>" (est.pbTradesAll, est.pbTradeSections). Sending again updates that same
     draft: the earlier PlanBuilder lines of the trades sent are ARCHIVED on it (est.pbTradeArchived — never deleted).
     A submitted / sent / won estimate is never changed: a new draft is made instead.
   The older one-draft-per-trade call stays for an older PlanBuilder page:
     _gcPBMANUAL.draftTrade({ planId, planName, pid, kind, jobName, client, trade, tradeName, lines, estId }) →
       { ok, id, name, added, archived, fresh }
   • A draft is "Draft — <trade> — <plan>" (draftTrade) or "Draft — All trades — <plan>" (draftAll), status Draft, on the job / lead when the plan is tied to one. It is NOT linked to
     the plan (no pbLinked): the plan's own estimate keeps going where it went; est.pbTrade / est.pbTradePlan say where it came
     from.
   • Sending again updates the same draft (not a new one): its earlier PlanBuilder lines for the trade(s) sent are ARCHIVED on the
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
function okDraft(e, planId, trade){ return !!e && (trade === '*' ? e.pbTradesAll === true : e.pbTrade === trade && e.pbTradesAll !== true) && e.pbTradePlan === planId && !e.archived && !LOCKED.test(s(e.status)); }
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
/* one section per trade: PlanBuilder's lines by the order of the sections sent, a typed line with a section's category joins it,
   other lines after the sections (a stable sort — nothing is lost) */
function sectionOrder(lines, secs){
  var at = {}, byCat = {};
  secs.forEach(function(x, i){ at['pbtrades:' + x.trade] = i; byCat[s(x.tradeName).toLowerCase()] = i; });
  var known = {}; arr(lines).forEach(function(l){ var k = l.calc && s(l.calc.key); if (k && /^pbtrades:/.test(k) && !(k in at)) known[k] = 1; });
  var n = secs.length, extra = Object.keys(known); extra.forEach(function(k, j){ at[k] = n + j; });
  return arr(lines).map(function(l, i){
    var k = l.calc && s(l.calc.key), r = (k && k in at) ? at[k] : (s(l.cat).toLowerCase() in byCat ? byCat[s(l.cat).toLowerCase()] : n + extra.length);
    return { l: l, r: r, i: i };
  }).sort(function(a, b){ return (a.r - b.r) || (a.i - b.i); }).map(function(x){ return x.l; });
}
W.__gcPbtradesInstall = function(){
  var m = M(); if (!m || (m.draftTrade && m.draftAll) || typeof m.newEstimate !== 'function' || typeof m.addLines !== 'function') return !!(m && m.draftAll);
  if (!m.draftAll) m.draftAll = function(o){
    o = o || {};
    if (m.canEstimate && !m.canEstimate()) return Promise.resolve({ ok: false, why: 'Estimates are for admins, the office, estimators and project managers.' });
    var secs = arr(o.sections).map(function(x){ return { trade: s(x.trade), tradeName: s(x.tradeName) || s(x.trade), lines: arr(x.lines).filter(function(l){ return s(l.desc); }) }; }).filter(function(x){ return x.trade && x.lines.length; });
    if (!s(o.planId)) return Promise.resolve({ ok: false, why: 'no plan' });
    if (!secs.length) return Promise.resolve({ ok: false, why: 'nothing to send' });
    var P = PB(); if (!P || typeof P._newestEst !== 'function' || typeof P._writeEst !== 'function') return Promise.resolve({ ok: false, why: 'the Estimate Builder is not ready yet' });
    var archived = 0, fresh = false, stop = null, sent = {}, at = new Date().toISOString(), info = { trade: '*', tradeName: 'All trades', planId: o.planId, planName: o.planName };
    secs.forEach(function(x){ sent['pbtrades:' + x.trade] = 1; });
    var mark = function(est){ tag(est, info); est.pbTrade = ''; est.pbTradesAll = true; est.pbTradeSections = secs.map(function(x){ return { trade: x.trade, name: x.tradeName, lines: x.lines.length }; }); };
    /* patch ONEEST: no all-trades draft yet → the estimate the plan already has; a person's changes are never overwritten without asking (mode 'update' / 'keep') */
    var mineEst = function(){ return Promise.resolve(m.estIdFor ? m.estIdFor({ id: s(o.planId) }) : '').catch(function(){ return ''; }).then(function(own){ own = own || 'est_pb_' + s(o.planId); try { if (W._gcIsTombstoned && W._gcIsTombstoned('estimates', own)) return ''; } catch (e) {} return Promise.resolve(P._newestEst(own)).then(function(e){ return e && !e.archived && !LOCKED.test(s(e.status)) ? own : ''; }, function(){ return ''; }); }); };
    return findDraft(s(o.planId), '*', s(o.estId)).then(function(id){ return id || mineEst(); }).then(function(id){
      if (id) return P._newestEst(id).then(function(est){
        if (!est) return '';
        if (P.touched && o.mode !== 'update' && (est.pbTradesAll !== true || est.pbSent) && P.touched(est, s(o.planId))) { stop = { ok: false, id: id, name: s(est.name), ask: true, kept: o.mode === 'keep', why: 'Somebody changed this estimate since the last send.' }; throw stop; }
        var keep = [], old = [];
        arr(est.lines).forEach(function(l){ if ((l.calc && sent[s(l.calc.key)] && s(l.calc.planId) === s(o.planId)) || (l.pb && l.pb.planId === s(o.planId))) old.push(l); else keep.push(l); });
        if (est.pbTradesAll !== true) { est.pbWritten = {}; est.pbDeleted = []; }
        archived = old.length;
        if (old.length) est.pbTradeArchived = arr(est.pbTradeArchived).concat(old.map(function(l){ return Object.assign({}, l, { archivedAt: at, archivedWhy: 'replaced by a newer send from PlanBuilder' }); }));
        est.lines = keep; mark(est);
        return P._writeEst(stamp(est)).then(function(){ return id; });
      });
      return '';
    }).then(function(id){
      if (id) return id;
      fresh = true;
      return m.newEstimate({ name: 'Draft — All trades — ' + (s(o.planName) || 'plan'), pid: s(o.pid), kind: s(o.kind), jobName: s(o.jobName), client: s(o.client) }).then(function(r){
        if (!r || !r.ok) throw new Error((r && r.why) || 'the draft could not be made');
        return P._newestEst(r.id).then(function(est){ if (!est) return r.id; mark(est); est.notes = 'Draft from PlanBuilder, a section per trade: quantities from the drawing and the setup answers. Needs info lines are open questions; labor is "Sub needed"; prices only from the Rate Book / Products.'; return P._writeEst(stamp(est)).then(function(){ return r.id; }); });
      });
    }).then(function(id){
      var done = [], last = null;
      var step = secs.reduce(function(pr, x){
        return pr.then(function(){
          return m.addLines(id, x.lines, { key: 'pbtrades:' + x.trade, label: 'PlanBuilder — ' + x.tradeName, planId: s(o.planId), room: '' }).then(function(r){
            if (!r || !r.ok) throw new Error(x.tradeName + ': ' + ((r && r.why) || 'not added'));
            last = r; done.push({ trade: x.trade, tradeName: x.tradeName, added: x.lines.length });
          });
        });
      }, Promise.resolve());
      return step.then(function(){
        return P._newestEst(id).then(function(est){
          if (!est) return null;
          est.lines = sectionOrder(est.lines, secs); mark(est); if (P.sentOf) est.pbSent = P.sentOf(est.lines, s(o.planId));
          return P._writeEst(stamp(est)).then(function(){ return est; });
        });
      }).then(function(est){
        return { ok: true, id: id, name: (est && est.name) || (last && last.name), added: done.reduce(function(a, x){ return a + x.added; }, 0), archived: archived, fresh: fresh, sections: done, total: est ? Math.round((+est.totalCharge || 0) * 100) / 100 : (last && last.total) };
      }, function(e){ return { ok: false, id: id, why: s(e && e.message || e), sections: done }; });
    }).catch(function(e){ if (stop && e === stop) return stop; return { ok: false, why: s(e && e.message || e) }; });
  };
  if (m.draftTrade) return true;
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
try { console.log('[GC] PlanBuilder → one draft estimate, a section per trade (patch PBTRADES) — _gcPBMANUAL.draftAll'); } catch (e) {}
})();
</script>
