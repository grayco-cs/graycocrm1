/* design3d-core.js — patch PORTAL3D (owner 12/23): "3d designs should be in portal if there is one made … If there isn't one don't show the
   button". ONE set of rules, read by the portal server (netlify/functions/portal.js), the portal page and the CRM (tools/portal3d_crm.js):
     · an ATTACHED design = a document of the job (projectDocs) with design3d { on, at, by } — an .html page, a PDF or a picture;
     · a PLAN BUILDER design = a saved plan (gc_kv gc_pb_plans) of the job or of the lead it came from;
     · which of them a customer sees, and the model with everything a customer must not get taken off (forCustomer: an allow-list — walls,
       rooms, doors, windows, fixtures, roofs and their finishes; never a price, quantity, note, name, reading, damage mark or takeoff).
   An automatic draft (the ⚡ auto takeoff's model, a plan no signed-in person saved) is never a design by itself (personMade). */
(function(root, make){ if (typeof module === 'object' && module.exports) module.exports = make(); else root.GCDesign3DCore = make(); })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
var MAX_MB = 40;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function ext(n){ var m = /\.([a-z0-9]{1,8})$/i.exec(s(n)); return m ? m[1].toLowerCase() : ''; }

/* ── attached files ── */
function kindOf(d){
  var t = s(d && (d.type || d.mime)).toLowerCase(), e = ext(d && d.ref) || ext(d && d.name), e2 = ext(d && d.name);
  if (/html/.test(t) || /^html?$/.test(e) || /^html?$/.test(e2)) return 'html';
  if (/pdf/.test(t) || e === 'pdf') return 'pdf';
  if (/^image\/(png|jpe?g|webp|gif)/.test(t) || /^(png|jpe?g|webp|gif)$/.test(e)) return 'image';
  return '';
}
function isDesign(d){ return !!(d && d.design3d && typeof d.design3d === 'object'); }
function docOn(d){ return isDesign(d) && d.design3d.on === true && d.deleted !== true && d.archived !== true && !!s(d.ref) && !!kindOf(d); }
function tooBig(bytes){ return +bytes > MAX_MB * 1048576 ? 'This file is ' + Math.round(+bytes / 1048576) + ' MB. The limit is ' + MAX_MB + ' MB. Save a smaller one from the design program and try again.' : ''; }
function title(d){ var n = s(d && d.design3d && d.design3d.title) || s(d && d.name).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_]+/g, ' ').trim(); return n.slice(0, 80) || '3D design'; }
/* patch ATTICPLAN: customer pages made by PlanBuilder (design3d.planId). One page per plan: the newest one counts */
function onePerPlan(docs){ var seen = {}; return arr(docs).slice().sort(function(a, b){ return s(a.design3d.at) < s(b.design3d.at) ? 1 : -1; }).filter(function(d){ var k = s(d.design3d.planId); if (!k) return true; if (seen[k]) return false; return seen[k] = true; }); }
function pagesOn(docs){ return arr(docs).filter(function(d){ return docOn(d) && s(d.design3d.planId); }).map(function(d){ return s(d.design3d.planId); }); }
/* a page that was saved with its files beside it (a texture, a script, a model) cannot show them here: which ones */
function missingParts(html){
  var out = [], seen = {}, re = /<(?:script|img|link|source|model-viewer|iframe)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi, m, t = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  while ((m = re.exec(t)) && out.length < 6) { var u = s(m[1]); if (!u || /^([a-z][a-z0-9+.-]*:|\/\/|#|\$|\{)/i.test(u) || seen[u] || u.length > 200) continue; seen[u] = 1; out.push(u.split(/[?#]/)[0].split('/').pop() || u); }
  return out;
}

/* ── plan builder plans ── */
/* drawn = there is something for staff to look at in the CRM */
function drawn(P){ return arr(P && P.levels).some(function(l){ return arr(l && l.walls).length >= 3 || arr(l && l.rooms).some(function(r){ return arr(r && r.points).length >= 3; }); }); }
/* real = there is a 3D for a customer (owner 12/24: "If there is no 3D rendering don't show it on the portal, show it if there is one"): a room or a yard with
   a size, or an outdoor building. A few walls without a room, an empty plan or one that was saved broken is none; staff still see it */
function roomSF(r){ var a = 0, p = arr(r && r.points), i; if (p.length < 3) return 0; for (i = 0; i < p.length; i++){ var q = p[(i + 1) % p.length]; if (!p[i] || !q || typeof p[i].x !== 'number' || typeof p[i].y !== 'number') return 0; a += p[i].x * q.y - q.x * p[i].y; } return isFinite(a) ? Math.abs(a) / 2 : 0; }
function real(x){ var P = x && x.data; return arr(P && P.levels).some(function(l){ return arr(l && l.rooms).some(function(r){ return roomSF(r) >= 4; }) || arr(l && l.items).some(function(i){ return i && i.od && +i.w > 0 && +i.d > 0; }); }); }
/* a floor read from a plan sheet that nobody has checked against the sheet yet (patch WALLSTOP2): it is still being read, so it does not go out by itself.
   A floor drawn by hand has no planSrc */
function reading(x){ return arr(x && x.data && x.data.levels).some(function(l){ var w = l && l.wallsRead; return !!(l && !(w && w.ok) && ((w && w.sure === false) || (l.planSrc && arr(l.walls).length))); }); }
function isAuto(x){ var P = x && x.data || {}; return /^auto[_-]/i.test(s(x && x.id)) || /^auto[_-]/i.test(s(P.id)) || !!P.autoTakeoff || !!(x && x.autoTakeoff); }
/* an attic plan (data.attic) is shown to a customer only as its customer page: the plain model has no sloped walls */
function usable(x){ return !!(x && s(x.id) && x.archived !== true && x.deleted !== true && drawn(x.data) && !x.data.attic); }
function personMade(x){ return usable(x) && !isAuto(x) && !!s(x.by) && !/^(system|auto|automatic|robot)\b/i.test(s(x.by)); }
function when(x){ return s(x && (x.updatedAt || x.savedAt)); }
function newest(l){ return l.slice().sort(function(a, b){ return when(a) < when(b) ? 1 : -1; })[0] || null; }
/* the job's plans: its own, and those of the lead(s) it came from (ids = [job id, lead ids…]) */
function plansOf(plans, ids){ var w = {}; arr(ids).forEach(function(i){ if (s(i)) w[s(i)] = 1; }); return arr(plans).filter(function(x){ return usable(x) && w[s(x.pid)]; }); }
/* job.design3dPlan: { mode: 'off' } = taken off the portal; { mode: 'on', id } = a person put this plan on the portal; nothing = automatic:
   the newest plan a person saved (never an automatic draft), except on a job where we are the sub (gc) — there a person puts it on */
function pick(job, plans, ids, o){
  var c = job && job.design3dPlan && typeof job.design3dPlan === 'object' ? job.design3dPlan : {}, L = plansOf(plans, ids);
  var own = L.filter(personMade), made = newest(own.filter(function(x){ return real(x) && !reading(x); })), any = made || newest(own) || newest(L);
  if (c.mode === 'off') return { plan: null, last: L.filter(function(x){ return s(x.id) === s(c.id); })[0] || any, why: 'off' };
  var page = {}; arr(o && o.pages).forEach(function(i){ page[s(i)] = 1; });   /* o.pages: plans whose customer page is on the portal — never the same plan twice */
  if (c.mode === 'on') { var hit = L.filter(function(x){ return s(x.id) === s(c.id); })[0]; if (hit && !real(hit)) return { plan: null, last: hit, why: 'none' }; if (hit && page[s(hit.id)]) return { plan: null, last: hit, why: 'page' }; if (hit) return { plan: hit, last: hit, why: 'on' }; }
  if (!any) return { plan: null, last: null, why: 'none' };
  var top = newest(own); if (top && page[s(top.id)]) return { plan: null, last: top, why: 'page' };   /* the newest plan has its own customer page: an older 3D never goes out beside it */
  if (!made) return { plan: null, last: any, why: own.length ? (real(any) ? 'read' : 'none') : 'draft' };
  if (page[s(made.id)]) return { plan: null, last: made, why: 'page' };
  if (o && o.gc) return { plan: null, last: made, why: 'gc' };
  return { plan: made, last: made, why: 'auto' };
}
/* patch ROOMDESIGN: "Let the customer choose" — job.design3dPlan.choose { on, planId, allow [groups], locked, at, by }. Off until staff turn it on; a design
   taken off the portal has no choosing either */
function chooseOf(job){ var c = job && job.design3dPlan; if (!c || typeof c !== 'object' || c.mode === 'off') return null; var k = c.choose; if (!k || typeof k !== 'object' || k.on !== true || !s(k.planId)) return null; return { planId: s(k.planId), allow: arr(k.allow).map(s).filter(Boolean), locked: k.locked === true, at: s(k.at) }; }
/* is it worth reading the (big) plans list for this job? A plan sent to the CRM always makes / keeps an estimate that names it, and a
   person's own pick names it too. A hint only: whose plan it is is decided by the plan's own job (plansOf). */
function mayHave(job, estimates, ids){
  var c = job && job.design3dPlan || {}; if (c.mode === 'off') return false; if (c.mode === 'on' || chooseOf(job)) return true;
  var w = {}; arr(ids).forEach(function(i){ if (s(i)) w[s(i)] = 1; });
  return arr(estimates).some(function(e){ return e && (s(e.fromPlan) || s(e.source) === 'planbuilder') && (w[s(e.pid)] || w[s(e.jobId)] || w[s(e.leadId)]); });
}

/* ── what a customer's screen gets of a plan ── */
var ID = /^[A-Za-z0-9_.:-]{1,80}$/;
function id(v){ v = s(v); return ID.test(v) ? v : ''; }
function num(v){ v = +v; return isFinite(v) ? Math.round(v * 1e4) / 1e4 : undefined; }
function pt(p){ return { x: num(p && p.x) || 0, y: num(p && p.y) || 0 }; }
var SHAPE = {
  walls: { id: ['id', 'finishIn', 'finishOut'], num: ['thickness', 'height'], flag: ['exterior'], pt: ['a', 'b'] },
  openings: { id: ['id', 'wallId', 'productId', 'type', 'hinge', 'mhdl', 'mhng'], num: ['t', 'width', 'height', 'sill'], flag: ['flip'] },
  rooms: { id: ['id', 'floorId', 'floorLay', 'wallFinishId', 'accentId', 'accentLay', 'accentGrout', 'themeId', 'ceilingId', 'borderId', 'copingId', 'poolTileId'], num: ['height', 'borderWidth', 'depth', 'accentWall'], flag: ['baseboard', 'outdoor'], pts: ['points'] },
  items: { id: ['id', 'productId', 'type'], num: ['x', 'y', 'w', 'd', 'h', 'rot', 'elev'], color: ['color'] },
  roofs: { id: ['id', 'levelId', 'materialId', 'style', 'ridge'], num: ['x', 'y', 'w', 'd', 'pitch', 'overhang', 'parapet', 'layers'] }
};
/* the only words of a placed piece's look that go out, and each may only be an id (letters, digits, - . : _) */
var LOOKS = /^(k|cab|counter|splash|fau|hw|metal|tile|lay|grout|pan|glass|door|head|niche|bench|sides|cut|cl|cr|v0|hinge|shade|fst|trim|fill|frame|edge|fall|pot|band|nich|sinks|bas|bs|bst|blay|in|at|hng|m(hng|hdl|shf|fau|fil|shd|mir|lit|pul|drn|twl|tph)|th|bandat|nichk|drain)$/;
/* patch ROOMDESIGN: the cabinet runs, only for a design the customer may choose colors on (the page works the cabinets out again) */
var RUN = { id: ['id', 'kind', 'wall', 'cin', 'ucin'], num: ['side', 'at', 'len', 'x', 'y', 'd', 'rot', 'seat'], flag: ['base', 'up'] }, PART = { id: ['id', 'k', 'product', 'type', 'in'], num: ['at', 'w'] };
function runOf(o){ var r = take(o, RUN); ['upH', 'splash', 'base', 'up'].forEach(function(k){ var v = o[k]; if (v === true || v === false) r[k] = v; else if (typeof v === 'number') r[k] = num(v); else if (v != null && id(v)) r[k] = id(v); }); r.parts = list(o.parts, PART, 200); r.extras = arr(o.extras).map(id).filter(Boolean).slice(0, 40); if (!r.look) r.look = {}; return r; }
var ODK = /^(k|v|roof|tie|sides|post|wood|base|brace|gab|ceil|vault|frame|truss|joint|cans|fan|pend|string|oh|knee|door|front|axis|pitch|as|roofing|shape|leg|face|cab|top|hood|back|parts|hearth|chim|cap|mantle|mwood|tv|fuel|rail|steps|free|on|fabric|felt|neon|word|spa|shelf|fall)$/;   /* patch OUTDOOR */
function take(o, S){
  var r = {};
  arr(S.id).forEach(function(k){ if (o[k] != null && o[k] !== '') { var v = id(o[k]); if (v) r[k] = v; } });
  arr(S.num).forEach(function(k){ if (o[k] != null && o[k] !== '') { var v = num(o[k]); if (v !== undefined) r[k] = v; } });
  arr(S.flag).forEach(function(k){ if (o[k] != null) r[k] = o[k] === true; });
  arr(S.color).forEach(function(k){ if (/^#[0-9a-f]{3,8}$/i.test(s(o[k]))) r[k] = s(o[k]); });
  arr(S.pt).forEach(function(k){ r[k] = pt(o[k]); });
  arr(S.pts).forEach(function(k){ r[k] = arr(o[k]).slice(0, 400).map(pt); });
  if (/^(new|existing|demo)$/.test(s(o.phase))) r.phase = s(o.phase);
  if (o.look && typeof o.look === 'object') { var K = {}, some = false; Object.keys(o.look).forEach(function(k){ if (LOOKS.test(k)) { var v = id(o.look[k]); if (v) { K[k] = v; some = true; } } }); if (some) r.look = K; }   /* patch ROOMDESIGN: which door, tile, metal, glass — known words only */
  if (o.od && typeof o.od === 'object') { var Q = {}, any = false; Object.keys(o.od).slice(0, 40).forEach(function(k){ if (ODK.test(k) && /^[A-Za-z0-9_.:-]{1,240}$/.test(s(o.od[k]))) { Q[k] = s(o.od[k]); any = true; } }); if (any) r.od = Q; }   /* patch OUTDOOR: roof shape, posts, stone, grill, pool shape: known words only */
  return r;
}
function list(l, S, max){ return arr(l).filter(function(x){ return x && typeof x === 'object'; }).slice(0, max || 4000).map(function(x){ return take(x, S); }); }
var DRESS_ID = /^(accentId|finId|canopyId|capId|curbId|drivewayId|walkId|bedId|lawnId|shrubId|treeId)$/, DRESS_FLAG = /^(site|canopy|fins|accent)$/;
function forCustomer(P, o){
  P = P || {}; var set = P.settings || {}, D = set.dress || {}, dress = {};
  Object.keys(D).forEach(function(k){ if (DRESS_ID.test(k) && id(D[k])) dress[k] = id(D[k]); else if (DRESS_FLAG.test(k)) dress[k] = D[k] === true; else if (k === 'parapet') dress[k] = num(D[k]) || 0; });
  dress.sign = false;   /* the sign's words come from the plan's own name: nothing typed on the plan goes out */
  return {
    schema: 1, type: id(P.type), name: '', client: '',
    levels: arr(P.levels).slice(0, 12).map(function(l){
      l = l || {}; var r = { id: id(l.id), name: '', elevation: num(l.elevation) || 0, height: num(l.height) || 9 };
      r.walls = list(l.walls, SHAPE.walls); r.openings = list(l.openings, SHAPE.openings); r.items = list(l.items, o && o.runs ? Object.assign({}, SHAPE.items, { id: SHAPE.items.id.concat(['run', 'of', 'part']) }) : SHAPE.items); if (o && o.runs) r.runs = arr(l.runs).filter(Boolean).slice(0, 200).map(runOf);
      r.rooms = arr(l.rooms).filter(Boolean).slice(0, 1000).map(function(x){ var y = take(x, SHAPE.rooms); y.name = /deck/i.test(s(x.name)) ? 'Deck' : /garage/i.test(s(x.name)) ? 'Garage' : ''; return y; });
      return r;
    }),
    roofs: list(P.roofs, SHAPE.roofs, 200),
    settings: { exteriorFinishId: id(set.exteriorFinishId), ceilingFinishId: id(set.ceilingFinishId), dress: dress }
  };
}
return { MAX_MB: MAX_MB, kindOf: kindOf, isDesign: isDesign, docOn: docOn, tooBig: tooBig, title: title, onePerPlan: onePerPlan, pagesOn: pagesOn, missingParts: missingParts, drawn: drawn, real: real, reading: reading, isAuto: isAuto, personMade: personMade,
  plansOf: plansOf, pick: pick, mayHave: mayHave, chooseOf: chooseOf, forCustomer: forCustomer };
});
