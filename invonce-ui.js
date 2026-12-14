/* ============================================================================
   GrayCo — ✉️ Invite subs: ONE invite per sub + "Who to invite" (patch INVONCE, owner 12/14).   /invonce-ui.js
   Used by the CRM's ✉️ Invite subs picker (index.html block gc-patch-sys, through window._gcInvOnce):
   · a sub already invited on this job stays tickable when the picked trades add one: "Already invited (Framing) — Drywall will be added,
     no new message" (or "Invite waiting to send … added to that same message"); the server (bid-hub op invite) does the same, once.
   · before Send: a dry run of the same op (nothing written) → the notes in the inline "Send N?" box, incl. a hand-added e-mail of a
     pending / denied portal sub ("Sending this approves them in the portal" / "Previously denied — sending approves them").
   · "Who to invite": within X miles of the job (default 100; 25 / 50 / 100 / 150 / your own), in these states, or everyone matching the
     trade. Subs with no place on file → "📍 Location unknown", listed last, never ticked by Select all / Invite all. "N subs match".
     The last choice is remembered per signed-in person (this browser). Nothing is sent until a person presses Send.
   · "⚠ Contact may not belong to this company" on a contact whose e-mail domain is not the company's.
   · picking a company ticks its main contact only; tick other people one by one.
   ========================================================================== */
(function(){
'use strict';
var W = window;
if (W._gcInvOnce) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var STATES = ['TN', 'MS', 'AR', 'AL', 'KY', 'MO', 'GA', 'LA', 'TX'], MILES = [25, 50, 100, 150];
var NOTES = { jobId: '', list: [] };
function me(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return 'me'; }
function key(){ return 'gc_inv_reach_v1:' + me(); }
function clean(r){ r = r && typeof r === 'object' ? r : {}; var m = /^(miles|states|all)$/.test(s(r.mode)) ? s(r.mode) : 'miles', mi = parseInt(r.miles, 10); if (!(mi > 0)) mi = 100;
  return { mode: m, miles: Math.min(mi, 1000), states: arr(r.states).map(function(x){ return s(x).toUpperCase(); }).filter(function(x){ return STATES.indexOf(x) > -1; }) }; }
function load(){ try { var v = W.localStorage.getItem(key()); return clean(v ? JSON.parse(v) : null); } catch (e) { return clean(null); } }
function save(r){ try { W.localStorage.setItem(key(), JSON.stringify(r)); } catch (e) {} }
function init(INV){ if (!INV.reach) INV.reach = load(); return INV.reach; }
function tradesOf(x){ var seen = {}; return arr(x && x.trades).concat(s(x && x.trade).split(/\s*[,;\/]\s*/)).map(s).filter(function(t){ return t && !seen[low(t)] && (seen[low(t)] = 1); }); }
function title(t){ return s(t).replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); }); }
/* the picked trades, as words ("framing" → "Framing", the way a sub on file spells it) */
function tradeNames(INV){
  var spell = {}; arr(INV.subs).forEach(function(x){ tradesOf(x).forEach(function(t){ if (!spell[low(t)]) spell[low(t)] = t; }); });
  return Object.keys(INV.trades || {}).map(function(k){ return spell[k] || title(k); });
}
function hit(sub, t){ t = low(t); return tradesOf(sub).some(function(m){ m = low(m); return m === t || m.indexOf(t) > -1 || t.indexOf(m) > -1; }); }
/* the trades this send adds for an invited sub */
function adds(x, INV){
  var want = tradeNames(INV); if (!want.length) return [];
  var mine = want.filter(function(t){ return hit(x, t); }); if (!mine.length) mine = INV.pick && INV.pick[x.email] ? want : [];
  var had = arr(x.invTrades).map(low);
  return mine.filter(function(t){ return had.indexOf(low(t)) < 0; });
}
function canAdd(x, INV){ return !!(x && x.invited && adds(x, INV).length); }
function pill(txt, kind){
  var st = kind === 'warn' ? 'background:#FEF3C7;color:#92400E;border:1px solid #FCD34D' : kind === 'unk' ? 'background:#F1F5F9;color:#475569;border:1px solid #CBD5E1' : 'background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0';
  return '<span class="pill" data-inv1-note style="' + st + ';white-space:normal">' + esc(txt) + '</span>';
}
function rowNote(x, INV){
  var out = '';
  if (x.foreign) out += pill('⚠ Contact may not belong to this company', 'warn');
  if (x._unk) out += pill('📍 Location unknown', 'unk');
  if (x.invited) {
    var a = adds(x, INV), had = arr(x.invTrades), hs = had.length ? ' (' + had.join(', ') + ')' : '';
    if (a.length) out += pill(x.invHeld ? 'Invite waiting to send' + hs + ' — ' + a.join(', ') + ' will be added to that same message' : 'Already invited' + hs + ' — ' + a.join(', ') + ' will be added, no new message');
    else if (had.length) out += pill('Already invited' + hs, 'unk');
  }
  return out;
}
/* miles between two [lat, lng] */
function miles(a, b){ var R = 3958.8, r = function(x){ return x * Math.PI / 180; }, dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]); var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.pow(Math.sin(dLng / 2), 2); return 2 * R * Math.asin(Math.sqrt(h)); }
function reachOf(x, INV){
  var R = init(INV);
  if (R.mode === 'all') return 'in';
  if (R.mode === 'states') { var st = arr(x.states); if (!st.length) return 'unknown'; return st.some(function(v){ return R.states.indexOf(s(v).toUpperCase()) > -1; }) ? 'in' : 'out'; }
  var jl = INV.jobReach && INV.jobReach.ll; if (!Array.isArray(jl) || !Array.isArray(x.ll)) return 'unknown';
  return miles(jl, x.ll) <= R.miles ? 'in' : 'out';
}
/* the picker's list → the subs in reach, then "Location unknown" (flagged, never ticked by Select all / Invite all) */
function keep(list, INV){
  var inn = [], unk = [];
  arr(list).forEach(function(x){ var r = reachOf(x, INV); x._unk = r === 'unknown' || undefined; if (r === 'in') inn.push(x); else if (r === 'unknown') unk.push(x); });
  /* a company's contacts stay with their company (the "in" ones first) */
  return inn.concat(unk);
}
function count(INV, list){ return arr(list).filter(function(x){ return !x._unk && (!x.invited || canAdd(x, INV)); }).length; }
function btn(on, a, label, extra){ return '<button type="button" class="b' + (on ? ' on' : '') + '" data-sys="' + a + '"' + (extra || '') + ' aria-pressed="' + (on ? 'true' : 'false') + '"' + (on ? ' style="background:#E0E7FF;border-color:#6366F1;color:#1E1B4B;font-weight:700"' : '') + '>' + label + '</button>'; }
function bar(INV, list){
  var R = init(INV), n = count(INV, list), unk = arr(list).filter(function(x){ return x._unk; }).length;
  var h = '<div data-inv1-reach style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:0 0 8px;background:#f8fafc">'
    + '<div style="font-weight:700;margin-bottom:4px">Who to invite</div><div class="chips" style="display:flex;flex-wrap:wrap;gap:6px">'
    + btn(R.mode === 'miles', 'inv1mode', 'Within ' + R.miles + ' miles', ' data-m="miles"') + btn(R.mode === 'states', 'inv1mode', 'In these states', ' data-m="states"') + btn(R.mode === 'all', 'inv1mode', 'Everyone in the trade', ' data-m="all"') + '</div>';
  if (R.mode === 'miles') h += '<div class="chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center">' + MILES.map(function(m){ return btn(R.miles === m, 'inv1mi', m + ' mi', ' data-mi="' + m + '"'); }).join('')
    + '<input type="number" min="1" max="1000" data-inv1-mi placeholder="Custom" value="' + (MILES.indexOf(R.miles) < 0 ? R.miles : '') + '" style="width:80px;padding:5px 6px;border:1px solid #cbd5e1;border-radius:8px;font:inherit">' + btn(false, 'inv1misave', 'Set') + '</div>'
    + (INV.jobReach && !INV.jobReach.ll ? '<div class="mut" style="margin-top:4px">This job has no place on file yet — every sub shows as "Location unknown". Pick a state or Everyone.</div>' : '');
  if (R.mode === 'states') h += '<div class="chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + STATES.map(function(x){ return btn(R.states.indexOf(x) > -1, 'inv1st', x, ' data-st="' + x + '"'); }).join('') + '</div>';
  h += '<div data-inv1-count style="margin-top:6px;font-weight:700">' + n + ' sub' + (n === 1 ? '' : 's') + ' match' + (n === 1 ? 'es' : '') + (unk ? ' <span class="mut" style="font-weight:400">· ' + unk + ' with location unknown (listed last, not ticked)</span>' : '') + '</div></div>';
  return h;
}
function click(a, t, INV){
  var R = init(INV);
  if (a === 'inv1mode') R.mode = t.getAttribute('data-m');
  else if (a === 'inv1mi') { R.miles = parseInt(t.getAttribute('data-mi'), 10) || 100; R.mode = 'miles'; }
  else if (a === 'inv1misave') { var i = t.parentNode && t.parentNode.querySelector('[data-inv1-mi]'), v = parseInt(i && i.value, 10); if (v > 0) R.miles = Math.min(v, 1000); }
  else if (a === 'inv1st') { var st = t.getAttribute('data-st'), k = R.states.indexOf(st); if (k > -1) R.states.splice(k, 1); else R.states.push(st); }
  INV.reach = clean(R); save(INV.reach);
  Object.keys(INV.pick || {}).forEach(function(e){ var x = arr(INV.subs).filter(function(y){ return y.email === e; })[0]; if (x && reachOf(x, INV) !== 'in' && !x._manual) delete INV.pick[e]; });   /* out of reach → not ticked */
}
/* a company tick → its main contact only (the rest one by one); a second tick clears them all */
function pickCo(INV, keys){ var any = keys.some(function(e){ return INV.pick[e]; }); if (any) keys.forEach(function(e){ delete INV.pick[e]; }); else if (keys[0]) INV.pick[keys[0]] = true; }
/* before Send: the same op, dry (nothing written) → the notes; then the usual inline "Send N?" */
function preflight(fn, INV, body, q, ask){
  NOTES = { jobId: INV.jobId, list: [] };
  return fn('bid-hub', Object.assign({ op: 'invite', jobId: INV.jobId, dry: true }, body)).then(function(r){
    NOTES = { jobId: INV.jobId, list: arr(r && r.notes), refused: arr(r && r.refused), count: r && r.count };
    var n = +(r && r.count) || 0;
    ask(n ? q.replace(/^Send \d+/, 'Send ' + n) : (NOTES.list.length ? 'No new message to send — the trades below are added to their invites.' : q), body);
  }, function(){ ask(q, body); });
}
function askNotes(){
  var l = NOTES.list || [], rf = NOTES.refused || [];
  if (!l.length && !rf.length) return '';
  return '<ul data-inv1-asknotes style="margin:6px 0 0;padding-left:18px;font-weight:400;flex-basis:100%">' + l.map(function(x){ return '<li><b>' + esc(x.email) + '</b> — ' + esc(x.note) + '</li>'; }).join('')
    + rf.map(function(x){ return '<li><b>' + esc(x.email) + '</b> — not approved in the portal (' + esc(x.status) + ') — not invited from the list. Type their e-mail by hand to invite them anyway.</li>'; }).join('') + '</ul>';
}
function resultMsg(r){ return [s(r && r.onceMsg), arr(r && r.manualNotes).map(function(x){ return x.email + ': ' + x.note; }).join('; ')].filter(Boolean).join(' · '); }
W._gcInvOnce = { init: init, tradeNames: tradeNames, adds: adds, canAdd: canAdd, rowNote: rowNote, keep: keep, bar: bar, click: click, pickCo: pickCo, preflight: preflight, askNotes: askNotes, resultMsg: resultMsg, reachOf: reachOf, miles: miles, count: count, _clean: clean };
})();
