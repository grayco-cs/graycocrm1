/* ============================================================================
   GrayCo — ONE ROW PER PRE-BID ON THE COMPANY SCHEDULE (patch HOMEDUP).
   Owner (phone, Home → 🏢 Company schedule): "Lagging back and forth and duplicates" — the same pre-bid meeting twice (the server
   writes one schedule row per person who goes: _lib/prebid.js SCH_prebid_<bid|person>), and the list jumping between 2 and 4 rows.
   · the company views (Home 🏢 Company schedule, the field Home's "Today on the schedule", the Schedule page's 🏢 Active Company /
     👁 Everything / 📋 Tentative tabs, the Desk 📅 Company Schedule week) show ONE row per pre-bid meeting: the people on it merged
     into its line ("Demo PM, Owner 2 · ✓ going: Owner 2" — who said "✋ I'm going", patch PREBIDGO); a person's own 👤 My Schedule
     keeps their own copy;
   · a real schedule entry for the same lead / bid job and day wins over the automatic rows (the server's per-person rows and the
     PREBIDSCHED derived row fold into it);
   · the back-and-forth: the once-a-minute duplicate sweep (window._gcSweepEverything, "dated things: same wording, same day")
     treated the per-person rows as copies, took them out of the screen's list and the sync put them straight back — fixed in the
     sweep's own rule (index.html, marked HOMEDUP): two rows for two different people, or two server pre-bid rows, are not copies.
   View only: nothing is saved, deleted or merged in the data; no timer, no cloud call, no alert / confirm / prompt.
   Console: _gcHomeDup.fold(list)  _gcHomeDup.key(row)
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_HOMEDUP__) return; W.__GC_PATCH_HOMEDUP__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC HOMEDUP]', e && e.message || e); } catch (x) {} }
function leadKey(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function d10(x){ return s(x && (x.date || x.start || x.startDate)).slice(0, 10); }
var PB_T = /pre-?bid|site walk|job walk/i;

/* which kind of row: 'srv' the server's per-person pre-bid row, 'der' PREBIDSCHED's derived row, 'virt' a bid date (SCHEDFREEZE),
   'real' a person's own schedule entry */
function kind(x){
  if (!x) return '';
  if (x._gcDerived) return 'der';
  if (x.virtual) return 'virt';
  if (s(x.source) === 'prebid' && s(x.prebidKey)) return 'srv';
  return 'real';
}
/* the meeting a row is about: "pb:<lead:id | bid:id>|<day>" — '' for a row that is not a pre-bid / site walk */
function key(x){
  if (!x || typeof x !== 'object') return '';
  var k = kind(x), day = d10(x), g = '';
  if (!day) return '';
  if (k === 'srv') g = s(x.prebidKey);
  else if (k === 'der') { if (s(x._gcKind) !== 'prebid') return ''; g = s(x.key); }
  else {
    if (!PB_T.test(s(x.title) + ' ' + s(x.apptKind) + ' ' + s(x.kind))) return '';
    if (/bid due|bids? due/i.test(s(x.title))) return '';
    if (s(x.leadId) || s(x.bidLeadId)) g = 'lead:' + leadKey(s(x.leadId) || s(x.bidLeadId));
    else if (s(x.bidJobId)) g = 'bid:' + s(x.bidJobId);
  }
  if (/^lead:/.test(g)) g = 'lead:' + leadKey(g.slice(5));
  return g ? 'pb:' + g + '|' + day : '';
}
var RANK = { real: 0, srv: 1, der: 2, virt: 3 };
function names(x){
  if (kind(x) === 'der' || kind(x) === 'virt') return [];
  var out = [];
  [x.assignee, x.schedFor].forEach(function(v){ s(v).split(/\s*(?:,|\+|&|\band\b)\s*/i).forEach(function(n){ n = s(n); if (n) out.push(n); }); });
  return out;
}
function goingOf(x){
  var lid = s(x && x.leadId); if (!lid) { var m = /^pb:lead:([^|]+)\|/.exec(key(x)); lid = m ? m[1] : ''; }
  if (!lid) return [];
  try { var G = W._gcPrebidGo, st = G && G.status ? G.status(lid) : null; return st && st.kind === 'covered' ? arr(st.going).map(s).filter(Boolean) : []; } catch (e) { return []; }
}
/* one row per meeting, in the list's own order (the first copy's place); the kept row's line names everyone on it */
function fold(list, opt){
  list = arr(list); opt = opt || {};
  var groups = {}, order = [], out = [], any = false;
  list.forEach(function(x, i){
    var k = key(x);
    if (!k) { order.push({ x: x }); return; }
    if (groups[k]) { groups[k].rows.push(x); any = true; return; }
    groups[k] = { rows: [x] }; order.push({ g: k });
  });
  if (!any && !opt.decorate) return list;
  order.forEach(function(o){
    if (!o.g) { out.push(o.x); return; }
    var rows = groups[o.g].rows;
    if (rows.length === 1 && !opt.decorate) { out.push(rows[0]); return; }
    var keep = rows.slice().sort(function(a, b){ return (RANK[kind(a)] - RANK[kind(b)]) || (rows.indexOf(a) - rows.indexOf(b)); })[0];
    var who = [], seen = {};
    rows.forEach(function(r){ names(r).forEach(function(n){ var k = low(n); if (!seen[k]) { seen[k] = 1; who.push(n); } }); });
    if (rows.length === 1) { out.push(keep); return; }
    var go = goingOf(keep), line = who.join(', ') + (go.length ? (who.length ? ' · ' : '') + '✓ going: ' + go.join(', ') : '');
    var o2 = Object.assign({}, keep, { _gcFold: rows.length, _gcFoldIds: rows.map(function(r){ return s(r.id); }), _gcPeople: who, _gcGoing: go });
    if (kind(keep) !== 'der' && line) { o2.assignee = line; o2.schedFor = ''; }
    out.push(o2);
  });
  return out;
}
/* Home: the company list without the meetings already on my own list, one row per meeting */
function co(mine, list){
  var mk = {};
  arr(mine).forEach(function(x){ var k = key(x); if (k) mk[k] = 1; });
  return fold(arr(list).filter(function(x){ var k = key(x); return !(k && mk[k]); }));
}
/* the Schedule page: a derived row hides when a person's own entry exists for that lead and day */
function hideDerived(list){
  list = arr(list);
  var real = {}, any = false;
  list.forEach(function(x){ if (kind(x) === 'real') { var k = key(x); if (k) { real[k] = 1; any = true; } } });
  if (!any) return list;
  return list.filter(function(x){ return !(kind(x) === 'der' && real[key(x)]); });
}
/* how many rows fold() takes off a list (the 🏢 Active Company tab count) */
function folded(list){ var n = 0, seen = {}; arr(list).forEach(function(x){ var k = key(x); if (!k) return; if (seen[k]) n++; else seen[k] = 1; }); return n; }

/* ── the Schedule page (PREBIDSCHED's mix / extra, after PREBIDGO's own wrap) ── */
function hookSched(){
  var P = W._gcPrebidSched; if (!P || P.__gcHomeDup) return !!P;
  P.__gcHomeDup = true;
  var mix = P.mix, extra = P.extra;
  P.mix = function(list, U, who, sched){
    var out = mix.apply(this, arguments);
    try {
      out = hideDerived(out);
      if (U !== 'mine' && U !== 'personal') out = fold(out);
    } catch (e) { warn(e); }
    return out;
  };
  P.extra = function(U, who, sched, pidF){
    var n = extra.apply(this, arguments);
    try {
      if (U === 'company' && !pidF && !W._gcSchedJobFilter && !arr(W._gcSchedPersonFilter).length)
        n -= folded(arr(sched).filter(function(x){ return x && x.scope !== 'personal' && x.deleted !== true; }));
    } catch (e) { warn(e); }
    return n;
  };
  return true;
}
if (!hookSched()) { try { var n0 = 0, iv = (W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ if (hookSched() || ++n0 > 40) clearInterval(iv); }, 500); } catch (e) {} }

W._gcHomeDup = { key: key, kind: kind, fold: fold, co: co, hideDerived: hideDerived, folded: folded };
try { console.log('[GC] 🏢 One row per pre-bid meeting on the company schedule (patch HOMEDUP) — _gcHomeDup.fold(list)'); } catch (e) {}
})(window);
