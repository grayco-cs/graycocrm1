/* patch RATEKEEP — the company price list (the builder's Rate Book, "gc_rates_v3") keeps every price a person enters (owner 12/22: "keep my database
   pricing everytime I enter a new product or labor"). One join for every place two copies of the list meet (a pull, an upload, a save):
     • the same row (id): the copy changed last wins — by the time of the change, not only the day; a tie keeps the first list given;
     • the same item (name + unit + type) in two rows: a built-in starting price gives way to ours; two built-in ones → one;
     • a row a person deleted stays deleted (the CRM's own tombstones, list "rates").
   mark(): every save stamps the rows that changed since the last one, whatever screen changed them. Nothing here calls the cloud or starts a timer. */
(function(){
'use strict';
var W = window; if (W._gcRates) return;
function s(v){ return v == null ? '' : String(v); }
function list(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function key(r){ return (s(r.desc) + '|' + s(r.unit).replace(/^per\s+/i, '') + '|' + (s(r.type) || 'material')).toLowerCase().replace(/\s+/g, ' ').trim(); }
function stamp(r){ return ['updatedAt', 'date', 'savedAt', 'lastSeen'].map(function(k){ return s(r[k]); }).sort().pop() || ''; }
var GONE = {};   /* deleted on this page: known at once (the tombstone is written a moment later) */
function dead(id){ if (GONE[id]) return true; try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('rates', id)); } catch (e) { return false; } }
var SD = null;
function seeds(){ if (!SD) { try { if (typeof SEED !== 'undefined' && Array.isArray(SEED)) { SD = {}; SEED.forEach(function(r){ SD[key(r)] = +r.cost || 0; }); } } catch (e) {} } return SD || {}; }
function builtin(r){ if (r.updatedAt || r.priceBy) return false; if (r.seed) return true; var c = seeds()[key(r)]; return c != null && Math.abs(c - (+r.cost || 0)) < 1e-9; }
function join(a, b){
  var by = {}, ids = [];
  list(a).concat(list(b)).forEach(function(r){ if (!r || typeof r !== 'object') return; var id = s(r.id) || 'k:' + key(r); if (dead(id) || (builtin(r) && dead('k:' + key(r)))) return; if (!by[id]) { by[id] = r; ids.push(id); } else if (stamp(r) > stamp(by[id])) by[id] = r; });
  var g = {}; ids.forEach(function(id){ var k = key(by[id]); (g[k] = g[k] || []).push(id); });
  Object.keys(g).forEach(function(k){ var x = g[k]; if (x.length < 2) return; var own = x.filter(function(id){ return !builtin(by[id]); }), keep = own.length ? own : [x.slice().sort()[0]]; x.forEach(function(id){ if (keep.indexOf(id) < 0) delete by[id]; }); });
  return ids.filter(function(id){ return by[id]; }).map(function(id){ return by[id]; });
}
var LAST = null;
function sig(r){ return [r.desc, r.unit, r.type, +r.cost || 0, r.cat, r.notes, r.supplier, r.packSize].map(s).join('¦'); }
function snap(rows){ LAST = {}; list(rows).forEach(function(r){ if (r && r.id) LAST[r.id] = sig(r); }); return rows; }
function mark(rows, fresh){   /* fresh: the builder is only starting up (its own fix-ups are not a person's change) */
  if (LAST && !fresh) { var at = new Date().toISOString(); list(rows).forEach(function(r){ if (r && r.id && LAST[r.id] !== sig(r)) { r.updatedAt = at; if (LAST[r.id]) delete r.seed; } }); }
  return snap(rows);
}
function del(rows){ try { list(rows).forEach(function(r){ if (!r) return; [r.id, 'k:' + key(r)].forEach(function(id){ if (!id) return; GONE[id] = 1; if (W._gcTombstone) W._gcTombstone('rates', id); }); }); } catch (e) {} }   /* by name too: the builder's start must not put a built-in one back (a row a person enters again is not built-in) */
function gone(r){ return dead('k:' + key(r)); }
/* the built-in price sheet, run at every start of the builder: never over a price a person entered on or after its day (labor has no
   material log to compare with: every start put the built-in labor price back) */
function mine(r, day){ return !!(r && (r.updatedAt || r.priceBy) && stamp(r).slice(0, 10) >= s(day).slice(0, 10)); }
function same(a, b){ function c(v){ return JSON.stringify(list(v).filter(Boolean).map(function(r){ var o = {}; Object.keys(r).sort().forEach(function(k){ o[k] = r[k]; }); return JSON.stringify(o); }).sort()); } return c(a) === c(b); }   /* the order of the rows does not count: two computers must not send the same list back and forth */
W._gcRates = { same: same, gone: gone, mine: mine, join: join, list: list, mark: mark, snap: snap, del: del, builtin: builtin, stamp: stamp, KEY: '__est__gc_rates_v3' };
})();
