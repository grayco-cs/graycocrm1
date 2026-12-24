/* ============================================================================
   GrayCo — TWO ESTIMATES SIDE BY SIDE.   /xactcmp-core.js   (patch XACTIN)
   Ours and the adjuster's: which lines are the same work, and what each difference is worth. No key, no network. Staff only.
   Runs in the CRM page and in the Netlify functions.

   GCXactCmp.compare(adjuster, ours, opt) → the CRM's comparison (same shape as before): items in sections
       missing (they took out) · qty · price · carrierOnly (they added) · adj (O&P, tax, depreciation) · same — each with both lines, pages, dollars.
     The dollars of all items add up to the exact difference of the two totals; what the lines cannot explain is its own line.
   A pair is SURE only when the words, the action (take out / install / both / reset), the size and the room agree. Everything else that could be
   the same work is `possible` with the reason in `ask` — a person taps "Same" or "Not the same" (opt.decisions, as before).
   One line against several (R&R against remove + install, one paint line against four rooms) is joined, never counted twice.
   ========================================================================== */
(function (root, make) { var M = make(); if (typeof module === 'object' && module.exports) module.exports = M; if (root) root.GCXactCmp = M; })(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ v = num(v); return Math.round((v + (v < 0 ? -1e-9 : 1e-9)) * 100) / 100; }
function money(v){ var n = Math.abs(r2(v)); return (r2(v) < 0 ? '-$' : '$') + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function qt(v){ v = Math.round(num(v) * 100) / 100; return String(v).replace(/\B(?=(\d{3})+(?!\d)(?!\d*\.))/g, function(m, g, i, str){ return str.indexOf('.') >= 0 && i > str.indexOf('.') ? '' : ','; }); }

/* ── units ── */
var UA = { SQS: 'SQ', SQUARE: 'SQ', SQUARES: 'SQ', SQFT: 'SF', 'SQ FT': 'SF', 'SQ. FT': 'SF', FT2: 'SF', 'S.F': 'SF', LIN: 'LF', 'LIN FT': 'LF', FT: 'LF', 'L.F': 'LF', EACH: 'EA', PC: 'EA', PCS: 'EA', HRS: 'HR', HOUR: 'HR', HOURS: 'HR', DAY: 'DA', DAYS: 'DA', DY: 'DA', YD: 'SY', 'SQ YD': 'SY' };
function U(u){ u = s(u).toUpperCase().replace(/\.+$/, '').replace(/\s+/g, ' '); return UA[u] || u; }
function base(u){ u = U(u); return u === 'SQ' ? { u: 'SF', f: 100 } : u === 'SY' ? { u: 'SF', f: 9 } : { u: u, f: 1 }; }
function conv(q, a, b){ var x = base(a), y = base(b); return x.u === y.u ? num(q) * x.f / y.f : null; }

/* ── words ── */
var SYN = {}; ('drywall:sheetrock gypsum gyp wallboard|shingle:shingles|laminate:laminated architectural dimensional arch|felt:underlayment paper|vinyl:lvp lvt|plank:planks|baseboard:baseboards basebd|quarterround:shoe|paint:painting repaint|prime:primer priming seal sealer|cabinet:cabinets cabinetry|countertop:countertops counter tops|insulation:insulate batt batts|toilet:commode wc|airmover:airmovers fan fans blower blowers|dehu:dehumidifier dehumidifiers dehumidification dehus|debris:dumpster haul hauling disposal dispose|carpet:carpeting|pad:cushion|window:windows|door:doors|gutter:gutters guttering|downspout:downspouts|wall:walls|ceiling:ceilings lid|floor:floors flooring|outlet:outlets receptacle receptacles|light:lights lighting fixture fixtures|faucet:faucets|sink:sinks lavatory|trim:casing casings|antimicrobial:germicide germicidal biocide fungicide plantgrowth|containment:barrier|scrubber:airscrubber hepa afd|content:contents|vent:vents|tile:tiles|cover:covers|switch:switches|hour:hours hr hrs|interior:int|exterior:ext|permit:permits|fascia:facia|supervisor:supervision superintendent|monitoring:monitor|extract:extraction|labor:labour|appliance:appliances|joint:joints|texture:texturing textured|joist:joists|stud:studs')
  .split('|').forEach(function(x){ var a = x.split(':'); SYN[a[0]] = a[0]; a[1].split(' ').forEach(function(w){ SYN[w] = a[0]; }); });
/* words that say little about which item it is */
var SOFT = {}; 'hung taped floated ready for the then and or of to with per in on at up a an w both only including incl complete type style mask coat coats two one 2 1 job labor material materials additional add charge charges cost costs unit system install installed installation new work item item(s) general avg average standard grade quality foil faced std clean finish finished surface area sf lf ea bid applied apply interior per period hour day 24 no from over'.split(' ').forEach(function(w){ SOFT[w] = 0.15; }); SOFT.labor = 0.6; SOFT.general = 0.5; SOFT.additional = 0.5; SOFT.charge = 0.5;
var RXA = [[/\br\s*&\s*r\b|\bremove\s*(?:&|and|\/)\s*(?:replace|install|re-?install)\b|\btear\s*(?:off|out)\s*(?:&|and)\s*(?:replace|install)\b|\breplace\s+and\s+remove\b/i, 'rr'], [/\bdetach\s*(?:&|and)\s*re-?set\b|\bd\s*&\s*r\b|\bremove\s*(?:&|and)\s*re-?set\b|\bre-?set\b/i, 'dr'], [/^\s*(?:content\s+)?(?:remove|tear\s*(?:off|out|down)|rip\s*out|demo(?:lish|lition)?|strip|take\s*(?:out|up|down))\b|\b(?:removal|tear-?\s?off|tear-?\s?out)\b|\s-\s*remove\b/i, 'rm'], [/^\s*(?:clean|wash|deodorize|wipe)\b|\bcleaning\b/i, 'cl']];
var ACT = { 'R&R': 'rr', '&': 'rr', REPLACE: 'rp', '+': 'rp', REMOVE: 'rm', '-': 'rm', 'DETACH & RESET': 'dr', DR: 'dr', I: 'rp', R: 'dr', 'D&R': 'dr' };
var SURF = [[/\bwalls?\s*(?:and|&|\/)\s*ceilings?\b|\bceilings?\s*(?:and|&|\/)\s*walls?\b/i, 'both'], [/\bceilings?\b|\blid\b/i, 'ceiling'], [/\bwalls?\b/i, 'wall'], [/\bfloors?\b/i, 'floor'], [/\broof\b/i, 'roof'], [/\bbase\s?boards?\b|\btrim\b|\bcasing\b/i, 'trim'], [/\bdoors?\b/i, 'door'], [/\bwindows?\b/i, 'window']];
function dims(t){
  var o = [], x = low(t).replace(/[”″]/g, '"').replace(/[’′]/g, "'").replace(/(\d)\s*-\s*(\d+\/\d+)/g, '$1 $2');
  x.replace(/(\d+)\s+(\d+)\/(\d+)\s*(?:"|in\b|inch)/g, function(_, a, b, c){ o.push(+a + b / c); return ' '; }); x = x.replace(/\d+\s+\d+\/\d+\s*(?:"|in\b|inch)/g, ' ');
  x.replace(/(\d+)\/(\d+)\s*(?:"|in\b|inch)?/g, function(_, b, c){ if (+c > 1 && +c <= 32 && +b < +c) o.push(b / c); return ' '; }); x = x.replace(/\d+\/\d+/g, ' ');
  x.replace(/(\d+(?:\.\d+)?)\s*(?:"|in\b|inch(?:es)?\b)/g, function(_, a){ o.push(+a); return ' '; }); return o.map(function(v){ return Math.round(v * 1000) / 1000; }).sort();
}
function tall(t){ var m = /\b(?:up to|to)?\s*(\d)\s*(?:'|’|ft\.?|foot|feet)\s*(?:tall|high|cut|flood)/i.exec(t) || /\bflood cut\s*(?:at|to)?\s*(\d)\b/i.exec(t); return m ? +m[1] : 0; }
function parse(l, i){
  var t = s(l.desc), a = ACT[s(l.act).toUpperCase()] || '', x = t; RXA.forEach(function(r){ if (!a && r[0].test(t)) a = r[1]; }); RXA.forEach(function(r){ if (r[1] !== 'cl') x = x.replace(r[0], ' '); });
  var paint = /\b(paint|prime|primer|seal|stain|painting)\b/i.test(t) && !/\bsand\b|refinish/i.test(t) && !/ready for paint|paint ready|paper/i.test(t) || /\bpaint\b.*\bready for paint/i.test(t);
  if (paint && a !== 'cl') a = 'pt'; if (!a) a = 'rp';
  x = low(x).replace(/drip\s*edge/g, 'dripedge').replace(/ridge\s*cap|hip\s*\/\s*ridge|hip\s*(?:and|&)\s*ridge/g, 'ridgecap').replace(/air\s*movers?/g, 'airmover').replace(/pipe\s*jacks?/g, 'pipejack').replace(/quarter\s*round/g, 'quarterround').replace(/plant[- ]based/g, '').replace(/anti-?\s?microbial/g, 'antimicrobial').replace(/negative air (?:fan|machine)|air filtration device/g, 'scrubber').replace(/base\s*board/g, 'baseboard').replace(/kitchen|bathroom/g, ' ').replace(/\bready for (?:paint|texture|wallpaper)\b/g, ' ')
    .replace(/\bcut\s*(?:\/|and)?\s*bag\b|\bbag for disposal\b|\bcleanup\b/g, ' ').replace(/\d+\s+\d+\/\d+\s*(?:"|in\b)?|\d+\/\d+\s*(?:"|in\b)?|\d+(?:\.\d+)?\s*(?:"|”|in\b|inch\b)/g, ' ').replace(/[^a-z0-9\- ]+/g, ' ').replace(/-/g, ' ');
  var W = {}; x.split(/\s+/).forEach(function(w){ if (!w) return; w = SYN[w] || w; if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y'; else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1); w = SYN[w] || w; if (/^\d+$/.test(w) && w.length < 2) return; W[w] = 1; });
  var su = ''; for (var k = 0; k < SURF.length && !su; k++) if (SURF[k][0].test(t)) su = SURF[k][1];
  var g = /\bhigh grade\b/i.test(t) ? 'high' : /\bpremium grade\b/i.test(t) ? 'premium' : /\beconomy|standard grade\b/i.test(t) ? 'standard' : '', m = /\bcat(?:egory)?\.?\s*([123])\b/i.exec(t), y = /\b(\d\d?)[ -]?(?:yr|year)s?\b/i.exec(t), rt = /\br\s?-?\s?(\d\d?)\b/i.exec(t.replace(/r\s*&\s*r/ig, ''));
  return { i: i, l: l, a: a, W: W, d: dims(t), tall: tall(t), su: su, g: g, cat: m ? m[1] : '', yr: y ? y[1] : '', r: rt ? rt[1] : '', min: /\bminimum\b/i.test(t), coats: /\b(?:two|2) coats?\b/i.test(t) ? 2 : /\b(?:one|1) coat\b/i.test(t) ? 1 : 0, u: base(l.unit), q: num(l.qty) * base(l.unit).f, rc: low(l.cat) && low(l.sel) ? low(l.cat) + ' ' + low(l.sel).replace(/[<>+]+$/, '') : '' };
}
/* a word that makes it another thing: carpet and carpet pad, shingle and starter */
var ACC = 'pad quarterround dripedge ridgecap starter vent flashing pipejack downspout shelf texture hardware stair step edge valley hinge handrail crown backsplash bathtub shower wallpaper insulation subfloor underlay chamber tax permit supervisor monitoring'.split(' ');
function head(p){ var k = Object.keys(p.W).filter(function(w){ return !SOFT[w] && !/^\d+$/.test(w); }); return k[0] || ''; }
function weights(P){ var df = {}, n = P.length; P.forEach(function(p){ Object.keys(p.W).forEach(function(w){ df[w] = (df[w] || 0) + 1; }); }); return function(w){ if (SOFT[w]) return SOFT[w]; if (/^\d+$/.test(w)) return 0.5; return 1 + 0.6 * Math.log(1 + n / (1 + (df[w] || 0))) / Math.log(1 + n); }; }
function sim(a, b, w){ var A = 0, B = 0, X = 0; Object.keys(a.W).forEach(function(k){ var v = w(k); A += v; if (b.W[k]) X += v; }); Object.keys(b.W).forEach(function(k){ B += w(k); }); if (!A || !B) return 0; var d = 2 * X / (A + B), c = X / Math.min(A, B); return Math.max(d, 0.55 * d + 0.45 * c - 0.04); }
function same(x, y){ return !x || !y || x === y; }
function sameD(a, b){ if (!a.length || !b.length) return true; return a.some(function(v){ return b.some(function(z){ return Math.abs(v - z) < 0.02; }); }); }

/* ── how much two lines are the same work: { k 0..1, why [] } or null when they cannot be ── */
var AOK = { 'rp|rr': 0.12, 'rm|rr': 0.2, 'dr|rr': 0.22, 'dr|rp': 0.22, 'dr|rm': 0.3 };
function like(c, g, w){
  if (c.min !== g.min) return null; var why = [], pen = 0, k = sim(c, g, w), code = c.rc && c.rc === g.rc; if (!code && !Object.keys(c.W).some(function(x){ return g.W[x] && !SOFT[x] && !/^\d+$/.test(x) && !/^(remove|detach|wall|ceiling|floor|monitoring|surface|unit)$/.test(x); }) && !(c.a === 'pt' && g.a === 'pt')) return null; if (code) k = Math.max(k, 0.97); if (k < 0.5 && head(c) && head(c) === head(g)) k = 0.5; if (k < 0.42) return null;
  if (c.a !== g.a) { var p = AOK[[c.a, g.a].sort().join('|')]; if (p == null) return null; pen += p; why.push('action'); }
  if (c.su && g.su && c.su !== g.su) { if (c.su === 'both' || g.su === 'both') { pen += 0.2; why.push('surface'); } else if (/^(ceiling|wall|floor|door|window|trim)$/.test(c.su) && /^(ceiling|wall|floor|door|window|trim)$/.test(g.su)) return null; else { pen += 0.15; why.push('surface'); } } else if (!!c.su !== !!g.su && c.a === 'pt') { pen += 0.12; why.push('surface'); }
  if (!code && ACC.some(function(x){ return !!c.W[x] !== !!g.W[x]; })) { pen += 0.2; why.push('kind'); }
  if (!sameD(c.d, g.d)) { pen += 0.18; why.push('size'); } if (!same(c.g, g.g)) { pen += 0.14; why.push('grade'); } if (!same(c.yr, g.yr)) { pen += 0.12; why.push('grade'); } if (!same(c.r, g.r)) { pen += 0.15; why.push('size'); }
  if (c.cat && g.cat && c.cat !== g.cat) { pen += 0.12; why.push('category'); } if (c.tall && g.tall && c.tall !== g.tall) { pen += 0.05; why.push('height'); } else if (!!c.tall !== !!g.tall) { pen += 0.1; why.push('height'); }
  if (c.u.u !== g.u.u) { pen += 0.2; why.push('unit'); }
  return { k: k - pen, s: k, why: why };
}

/* ── rooms: "Bath 1" and "Hall Bathroom" can be one room: by name, by the sketch's sizes, by what is done in it ── */
var RS = { bathroom: 'bath', bathrm: 'bath', restroom: 'bath', powder: 'bath', bedroom: 'bed', bedrm: 'bed', br: 'bed', bdrm: 'bed', bdr: 'bed', master: 'primary', mstr: 'primary', owners: 'primary', living: 'living', family: 'family', den: 'family', hallway: 'hall', hall: 'hall', corridor: 'hall', closet: 'closet', clst: 'closet', wic: 'closet', kit: 'kitchen', laundry: 'laundry', utility: 'laundry', entry: 'entry', foyer: 'entry', entryway: 'entry', dwelling: 'roof', dining: 'dining', garage: 'garage', exterior: 'exterior', outside: 'exterior', elevation: 'exterior', roof: 'roof', roof1: 'roof', main: '', level: '', room: '', rm: '', area: '', the: '', floor: '', general: 'whole', items: '', conditions: 'whole', house: 'whole', whole: 'whole', project: 'whole' };
function rtok(r){ var o = []; low(r).replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function(w){ if (!w) return; if (RS[w] !== undefined) w = RS[w]; else if (w.length > 4 && /s$/.test(w)) w = w.slice(0, -1); if (w && o.indexOf(w) < 0) o.push(w); }); return o; }
function rname(a, b){ var x = rtok(a), y = rtok(b); if (!x.length || !y.length) return low(a) === low(b) ? 1 : 0; if (low(a) === low(b)) return 1; var h = x.filter(function(w){ return y.indexOf(w) >= 0; }), kind = h.filter(function(w){ return !/^\d+$/.test(w); }).length; if (!kind) return 0; var n1 = x.filter(function(w){ return /^\d+$/.test(w); })[0], n2 = y.filter(function(w){ return /^\d+$/.test(w); })[0]; return h.length === x.length && h.length === y.length ? 0.95 : n1 && n2 && n1 !== n2 ? 0.15 : 0.55; }
function hung(n, m, cost){   /* least-cost pairing, n ≤ m */
  var INF = 1e9, u = [], v = [], p = [], way = [], i, j; for (i = 0; i <= n; i++) u[i] = 0; for (j = 0; j <= m; j++) { v[j] = 0; p[j] = 0; }
  for (i = 1; i <= n; i++) { p[0] = i; var j0 = 0, mv = [], us = []; for (j = 0; j <= m; j++) { mv[j] = INF; us[j] = false; } do { us[j0] = true; var i0 = p[j0], d = INF, j1 = 0; for (j = 1; j <= m; j++) if (!us[j]) { var c = cost(i0 - 1, j - 1) - u[i0] - v[j]; if (c < mv[j]) { mv[j] = c; way[j] = j0; } if (mv[j] < d) { d = mv[j]; j1 = j; } } for (j = 0; j <= m; j++) if (us[j]) { u[p[j]] += d; v[j] -= d; } else mv[j] -= d; j0 = j1; } while (p[j0] !== 0); do { var j2 = way[j0]; p[j0] = p[j2]; j0 = j2; } while (j0); }
  var out = []; for (j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1; return out;
}
function pairUp(n, m, score, min){ if (!n || !m) return []; var f = n > m, N = f ? m : n, Mx = f ? n : m, r = hung(N, Mx, function(a, b){ var k = f ? score(b, a) : score(a, b); return k == null || k < min ? 0 : -k; }), o = []; r.forEach(function(b, a){ var x = f ? b : a, y = f ? a : b, k = score(x, y); if (k != null && k >= min) o.push([x, y, k]); }); return o; }
function roomMap(PC, PG, ce, ge, w){
  var RC = {}, RG = {}; PC.forEach(function(p){ var k = s(p.l.room); (RC[k] = RC[k] || []).push(p); }); PG.forEach(function(p){ var k = s(p.l.room); (RG[k] = RG[k] || []).push(p); }); var a = Object.keys(RC), b = Object.keys(RG), sz = function(e, n){ return arr(e.rooms).filter(function(r){ return s(r.name) === n; })[0] || null; };
  var S = a.map(function(x){ return b.map(function(y){
    var n = rname(x, y), z1 = sz(ce, x), z2 = sz(ge, y), z = 0; if (z1 && z2 && num(z1.floorSF) && num(z2.floorSF)) { var q = Math.abs(z1.floorSF - z2.floorSF) / Math.max(z1.floorSF, z2.floorSF), q2 = num(z1.wallSF) && num(z2.wallSF) ? Math.abs(z1.wallSF - z2.wallSF) / Math.max(z1.wallSF, z2.wallSF) : 0; z = q < 0.01 && q2 < 0.01 ? 0.5 : q < 0.06 ? 0.25 : q > 0.3 ? -0.25 : 0; }
    var hit = 0, qh = 0; RC[x].forEach(function(c){ var bst = 0, bq = 0; RG[y].forEach(function(g){ var L = like(c, g, w); if (L && L.k > 0.62) { bst = Math.max(bst, L.k); if (c.u.u === g.u.u && c.q && Math.abs(c.q - g.q) / Math.max(c.q, g.q) < 0.03) bq = 1; } }); if (bst) hit++; qh += bq; });
    var ov = hit / Math.max(1, Math.min(RC[x].length, RG[y].length)), od = qh / Math.max(1, Math.min(RC[x].length, RG[y].length)); return n * 0.9 + z + Math.min(1, ov) * 0.12 + Math.min(1, od) * 0.42; }); });
  var out = {}; pairUp(a.length, b.length, function(i, j){ return S[i][j]; }, 0.42).forEach(function(p){ out[a[p[0]]] = b[p[1]]; }); return out;
}

/* ── the pairing ── */
function sum(L, k){ return r2(L.reduce(function(t, l){ return t + num(l[k]); }, 0)); }
/* several lines as one: the quantity of the kind that repeats, all the money */
function join(L, addQty){ if (L.length === 1) return L[0]; var a = L[0], q = addQty ? L.reduce(function(t, l){ var v = conv(l.qty, l.unit, a.unit); return t + (v == null ? 0 : v); }, 0) : Math.max.apply(null, L.map(function(l){ return num(l.qty); })), o = Object.assign({}, a, { id: L.map(function(l){ return l.id; }).join('+'), parts: L, qty: Math.round(q * 100) / 100, desc: L.map(function(l){ return s(l.desc); }).filter(function(d, i, x){ return x.indexOf(d) === i; }).join(' + '), room: L.map(function(l){ return s(l.room); }).filter(function(d, i, x){ return x.indexOf(d) === i; }).join(', ') }); ['tax', 'op', 'rcv', 'dep', 'acv'].forEach(function(k){ o[k] = sum(L, k); }); o.unitPrice = o.qty ? r2(L.reduce(function(t, l){ return t + num(l.qty) * num(l.unitPrice); }, 0) / o.qty) : num(a.unitPrice); o.recoverable = L.every(function(l){ return l.recoverable !== false; }); return o; }
function pk(C, G){ return 'c:' + C.map(function(l){ return s(l.id); }).join('+') + '|g:' + G.map(function(l){ return s(l.id); }).join('+'); }
function match(ce, ge, opt){
  opt = opt || {}; var dec = opt.decisions || {}, CL = arr(ce && ce.lines), GL = arr(ge && ge.lines), PC = CL.map(parse), PG = GL.map(parse), w = weights(PC.concat(PG)), pairs = [], uc = {}, ug = {};
  function off(c, g){ return dec[pk([c.l], [g.l])] === 'split'; }
  function take(C, G, how, conf, ask, add){ C.forEach(function(p){ uc[p.i] = 1; }); G.forEach(function(p){ ug[p.i] = 1; }); var key = pk(C.map(function(p){ return p.l; }), G.map(function(p){ return p.l; })); if (dec[key] === 'confirm') { conf = 1; ask = ''; } var o = { C: C, G: G, how: how, conf: conf, ask: ask || '', confirmed: dec[key] === 'confirm', key: key, addC: !!(add && add.c), addG: !!(add && add.g) }; pairs.push(o); return o; }
  function fc(){ return PC.filter(function(p){ return !uc[p.i]; }); } function fg(){ return PG.filter(function(p){ return !ug[p.i]; }); }
  var ids = function(P, id){ var x = s(id).split('+'); return P.filter(function(p){ return x.indexOf(s(p.l.id)) >= 0; }); };
  arr(opt.manual).forEach(function(m){ var a = ids(PC, m.c), b = ids(PG, m.g); if (a.length && b.length && !a.some(function(p){ return uc[p.i]; }) && !b.some(function(p){ return ug[p.i]; })) take(a, b, 'manual', 1, '', { c: a.length > 1, g: b.length > 1 }); });
  var RM = roomMap(PC, PG, ce || {}, ge || {}, w); function rr(c, g){ return RM[s(c.l.room)] === s(g.l.room); }
  function near(a, b, t){ return a.u.u === b.u.u && Math.abs(a.q - b.q) <= Math.max(0.011, t * Math.max(a.q, b.q)); }

  /* A. "R&R x" on one side, "Remove x" + "x" on the other, in the same room → one item */
  function rrSplit(one, many, flip){ one.filter(function(o){ return o.a === 'rr' && !(flip ? uc : ug)[o.i]; }).forEach(function(o){
    var pool = many.filter(function(m){ return !(flip ? ug : uc)[m.i] && (flip ? rr(o, m) : rr(m, o)) && m.u.u === o.u.u; }); if (pool.some(function(m){ return m.a === 'rr' && (like(o, m, w) || { k: 0 }).k > 0.7; })) return;
    var best = null; pool.filter(function(m){ return m.a === 'rm'; }).forEach(function(rm){ pool.filter(function(m){ return m.a === 'rp'; }).forEach(function(rp){ var ks = sim(o, rm, w), kp = sim(o, rp, w); if (ks < 0.6 || kp < 0.66 || !sameD(o.d, rp.d) || !near(rm, rp, 0.12)) return; var k = ks + kp - Math.abs(rp.q - o.q) / Math.max(rp.q, o.q, 1) * 0.3; if (!best || k > best.k) best = { k: k, rm: rm, rp: rp }; }); });
    if (best) { var L = [best.rp, best.rm]; if (flip) take([o], L, 'joined', 0.97, ''); else take(L, [o], 'joined', 0.97, ''); } }); }
  rrSplit(PG, PC, false); rrSplit(PC, PG, true);

  /* B. line against line: same room first in the score; the best pairing of all lines together, not the first that fits */
  function score(c, g){ if (off(c, g)) return null; var L = like(c, g, w); if (!L) return null; var R = rr(c, g), q = c.u.u === g.u.u && c.q && g.q ? Math.min(c.q, g.q) / Math.max(c.q, g.q) : 0.3; L.R = R; L.q = q; L.t = L.k + (R ? 0.2 : 0) + 0.12 * q + (q > 0.985 ? 0.05 : 0); return L; }
  function round(room, min){
    var a = fc(), b = fg(), memo = {}, f = function(i, j){ var k = i * b.length + j, x = memo[k]; if (x === undefined) { x = room && !rr(a[i], b[j]) ? null : score(a[i], b[j]); memo[k] = x; } return x; };
    /* small groups that can touch each other, so a 500-line file stays quick */
    var seenA = {}, seenB = {}, adjA = a.map(function(_, i){ var o = []; for (var j = 0; j < b.length; j++) { var x = f(i, j); if (x && x.t >= min) o.push(j); } return o; }), adjB = b.map(function(){ return []; }); adjA.forEach(function(o, i){ o.forEach(function(j){ adjB[j].push(i); }); });
    a.forEach(function(_, i0){ if (seenA[i0] || !adjA[i0].length) return; var A = [], B = [], st = [[0, i0]]; seenA[i0] = 1; while (st.length) { var x = st.pop(); if (!x[0]) { A.push(x[1]); adjA[x[1]].forEach(function(j){ if (!seenB[j]) { seenB[j] = 1; st.push([1, j]); } }); } else { B.push(x[1]); adjB[x[1]].forEach(function(i){ if (!seenA[i]) { seenA[i] = 1; st.push([0, i]); } }); } }
      pairUp(A.length, B.length, function(x, y){ var z = f(A[x], B[y]); return z && z.t >= min ? z.t : null; }, min).forEach(function(p){
        var i = A[p[0]], j = B[p[1]], L = f(i, j), c = a[i], g = b[j], ask = '';
        /* somebody else fits almost as well, and is not the same words */
        var riv = B.filter(function(y){ if (y === j) return false; var z = f(i, y); return z && z.t > L.t - 0.07 && sim(b[y], g, w) < 0.97; }).length + A.filter(function(x){ if (x === i) return false; var z = f(x, j); return z && z.t > L.t - 0.07 && sim(a[x], c, w) < 0.97; }).length;
        if (L.why.indexOf('unit') >= 0) ask = 'different units'; else if (L.why.indexOf('size') >= 0) ask = 'a different size'; else if (L.why.indexOf('kind') >= 0) ask = 'maybe another item'; else if (L.why.indexOf('surface') >= 0) ask = 'maybe a different surface'; else if (L.why.indexOf('category') >= 0 || L.why.indexOf('grade') >= 0) ask = 'a different grade'; else if (L.why.indexOf('action') >= 0 && !(L.s > 0.8 && [c.a, g.a].sort().join('|') === 'rp|rr')) ask = 'a different kind of work'; else if (L.s < 0.7) ask = 'different words'; else if (!L.R && !(L.s > 0.85 && near(c, g, 0.02))) ask = 'another room and another quantity'; else if (riv) ask = 'another line fits almost as well'; else if (L.why.indexOf('height') >= 0 && !(c.tall && g.tall)) ask = 'maybe a different height';
        take([c], [g], 'text', Math.max(0.3, Math.min(ask ? 0.74 : 0.99, L.k + (L.R ? 0.05 : 0))), ask); }); });
  }
  round(true, 0.9); round(false, 0.95);

  /* C. one line against several of the same kind: one paint line for four rooms, 208 SF against 104 + 104 */
  function kin(a, b){ var L = like(a, b, w); return L && L.s > 0.8 && !L.why.filter(function(x){ return x !== 'surface' || a.a !== 'pt'; }).length && a.u.u === b.u.u; }
  function tot(P){ return P.reduce(function(t, p){ return t + p.q; }, 0); }
  function gather(side){
    var U1 = side === 'c' ? uc : ug, F = (side === 'c' ? fc : fg)(); F.forEach(function(x){ if (U1[x.i]) return;
      /* a pair whose other side is bigger, by about this line's quantity */
      var best = null; pairs.forEach(function(p){ if (p.confirmed || p.how === 'manual' || p.how === 'joined') return; var mine = side === 'c' ? p.C : p.G, oth = side === 'c' ? p.G : p.C; if (!kin(mine[0], x) || sim(mine[0], x, w) < 0.95 && !kin(oth[0], x) || !like(oth[0], x, w)) return; var gap = tot(oth) - tot(mine); if (gap <= 0) return; var home = oth.some(function(o){ return side === 'c' ? rr(x, o) : rr(o, x); }), nw = Math.abs(gap - x.q) + (home ? 0 : gap * 0.4); if (nw < gap * 0.6 && (!best || nw < best.nw)) best = { p: p, nw: nw, gap: gap }; });
      if (best) { (side === 'c' ? best.p.C : best.p.G).push(x); U1[x.i] = 1; best.p[side === 'c' ? 'addC' : 'addG'] = true; best.p.how = 'joined'; best.p.grown = true; }
    });
  }
  /* one big line still alone against a set of small ones still alone or already paired apart */
  function lump(side){
    var F = (side === 'c' ? fc : fg)(); F.forEach(function(x){ if ((side === 'c' ? uc : ug)[x.i]) return; var o = (side === 'c' ? fg : fc)().filter(function(y){ return kin(x, y); }); if (o.length < 2) return; var t = tot(o); if (Math.abs(t - x.q) > 0.25 * Math.max(t, x.q)) return; var close = Math.abs(t - x.q) <= 0.03 * Math.max(t, x.q); if (side === 'c') take([x], o, 'joined', close ? 0.95 : 0.7, close ? '' : 'several lines against one', { g: true }); else take(o, [x], 'joined', close ? 0.95 : 0.7, close ? '' : 'several lines against one', { c: true }); });
  }
  lump('c'); lump('g'); gather('c'); gather('g');
  pairs.forEach(function(p){ if (!p.grown) return; var a = tot(p.C), b = tot(p.G), close = Math.abs(a - b) <= 0.03 * Math.max(a, b); p.key = pk(p.C.map(function(x){ return x.l; }), p.G.map(function(x){ return x.l; })); p.confirmed = dec[p.key] === 'confirm'; p.ask = p.confirmed ? '' : p.ask ? p.ask : close ? '' : 'several lines against one'; p.conf = p.confirmed ? 1 : p.ask ? 0.7 : 0.95; if (dec[p.key] === 'split') p.dead = true; });
  pairs.filter(function(p){ return p.dead || dec[p.key] === 'split'; }).forEach(function(p){ p.C.forEach(function(x){ uc[x.i] = 0; }); p.G.forEach(function(x){ ug[x.i] = 0; }); p.dead = true; }); pairs = pairs.filter(function(p){ return !p.dead; });

  /* D. what is left on both sides and could still be one thing: asked, never assumed */
  round(true, 0.62); round(false, 0.8);
  /* same room, same quantity, one telling word in common: worth a tap */
  fc().forEach(function(c){ var b = fg().filter(function(g){ if (off(c, g) || !rr(c, g) || !near(c, g, 0.01) || c.min !== g.min || (c.a !== g.a && AOK[[c.a, g.a].sort().join('|')] == null)) return false; return Object.keys(c.W).some(function(x){ return g.W[x] && !/^\d+$/.test(x) && (!SOFT[x] || SOFT[x] >= 0.5) && !/^(wall|ceiling|floor|surface|unit)$/.test(x); }); }); if (b.length) take([c], [b.sort(function(x, y){ return sim(c, y, w) - sim(c, x, w); })[0]], 'text', 0.5, 'different words, same room and quantity'); });
  arr(opt.ai).forEach(function(m){ var a = ids(PC, m.c), b = ids(PG, m.g); if (a.length === 1 && b.length === 1 && !uc[a[0].i] && !ug[b[0].i] && !off(a[0], b[0])) take(a, b, 'ai', Math.min(0.7, num(m.conf)), 'suggested'); });
  return { pairs: pairs, onlyC: fc().map(function(p){ return p.l; }), onlyG: fg().map(function(p){ return p.l; }), rooms: RM, P: { c: PC, g: PG } };
}

/* ── the comparison ── */
var SEC = ['missing', 'qty', 'price', 'carrierOnly', 'adj', 'same'];
function compare(ce, ge, opt){
  opt = opt || {}; ce = ce || {}; ge = ge || {}; var C = arr(ce.lines), G = arr(ge.lines), M = match(ce, ge, opt), items = [], T = typeof opt.tradeOf === 'function' ? opt.tradeOf : function(l){ return s(l.cat) || 'Other'; }, cT = ce.totals || {}, gT = ge.totals || {}, dedC = num(cT.deductible) || num(opt.deductible), dedG = num(gT.deductible) || num(opt.deductible) || dedC;
  function amt(l){ return l ? r2(l.rcv) : 0; }
  function item(sec, cl, gl, x){ var l = gl || cl; return Object.assign({ section: sec, room: s(l.room) || 'General', trade: T(cl && s(cl.cat) ? cl : l), desc: s(l.desc), c: cl || null, g: gl || null, pageC: cl ? num(cl.page) : 0, pageG: gl ? num(gl.page) : 0, delta: r2(amt(gl) - amt(cl)), dacv: r2(num(gl && gl.acv) - num(cl && cl.acv)) }, x || {}); }
  M.pairs.forEach(function(p){
    var cl = join(p.C.map(function(x){ return x.l; }), p.addC), gl = join(p.G.map(function(x){ return x.l; }), p.addG), x = { key: p.key, how: p.how, conf: Math.round(p.conf * 1000) / 1000, possible: !!p.ask && !p.confirmed, ask: p.confirmed ? '' : p.ask, confirmed: p.confirmed, notes: [] }, a = p.C[0], b = p.G[0];
    /* remove + install joined: the prices add up, the quantity does not */
    if (p.how === 'joined' && !p.addC && p.C.length > 1) { cl.unitPrice = r2(p.C.reduce(function(t, z){ return t + num(z.l.unitPrice); }, 0)); cl.qty = num(p.C[0].l.qty); } if (p.how === 'joined' && !p.addG && p.G.length > 1) { gl.unitPrice = r2(p.G.reduce(function(t, z){ return t + num(z.l.unitPrice); }, 0)); gl.qty = num(p.G[0].l.qty); }
    if (p.C.length > 1) x.notes.push('their ' + p.C.length + ' lines together'); if (p.G.length > 1) x.notes.push('our ' + p.G.length + ' lines together');
    if (a.tall && b.tall && a.tall !== b.tall) x.notes.push(a.tall + ' ft high instead of ' + b.tall + ' ft'); if (a.a !== b.a && p.how !== 'joined') x.notes.push({ rp: 'they pay for installing only', rm: 'they pay for taking out only', dr: 'they pay for taking off and putting back', rr: 'they pay for taking out and installing' }[a.a] || '');
    if (s(cl.room) !== s(gl.room) && M.rooms[s(cl.room)] !== s(gl.room) && p.C.length === 1 && p.G.length === 1) x.notes.push('they have it in ' + s(cl.room));
    var gq = conv(gl.qty, gl.unit, cl.unit), sec = 'same', d = r2(amt(gl) - amt(cl)); x.unitC = U(cl.unit);
    if (gq == null) { x.notes.push(qt(gl.qty) + ' ' + U(gl.unit) + ' ours, ' + qt(cl.qty) + ' ' + U(cl.unit) + ' theirs'); sec = Math.abs(d) > 0.004 ? 'price' : 'same'; }
    else {
      gq = Math.round(gq * 100) / 100; var dq = r2(gq - num(cl.qty)), gp = gq ? r2(num(gl.unitPrice) * num(gl.qty) / gq) : num(gl.unitPrice), dp = r2(gp - num(cl.unitPrice)); x.dqty = dq; x.gqty = gq; x.pct = num(cl.qty) ? Math.round(dq / num(cl.qty) * 1000) / 10 : 0;
      /* what of the dollars is quantity, what is price: the bigger part names it */
      var qp = r2(dq * num(cl.unitPrice)), pp = r2(dp * gq); x.byQty = qp; x.byPrice = pp;
      if (Math.abs(dq) > Math.max(0.01, 0.0005 * gq) && Math.abs(qp) >= Math.abs(pp)) sec = 'qty'; else if (Math.abs(dp) > 0.004) sec = 'price'; else if (Math.abs(dq) > 0.01) sec = 'qty'; else if (Math.abs(d) > 0.004 || Math.abs(num(gl.dep) - num(cl.dep)) > 0.004) sec = 'adj';
      if (x.notes.some(function(n){ return /ft high/.test(n); })) sec = 'qty'; 
      if (Math.abs(dq) > 0.01) x.notes.push(qt(gq) + ' ' + x.unitC + ' ours, ' + qt(cl.qty) + ' theirs'); if (Math.abs(dq) > 0.01 && /^(SQ|SF|SY)$/.test(x.unitC) && Math.abs(x.pct) >= 4.5 && Math.abs(x.pct) <= 20.5 && /shingle|felt|carpet|vinyl|tile|wood|laminate|roof/i.test(gl.desc)) x.notes.push('maybe the waste');
      if (Math.abs(dp) > 0.004) x.notes.push(money(gp) + ' ours, ' + money(cl.unitPrice) + ' theirs for each ' + x.unitC);
      if (sec === 'adj') { [['op', 'O&P'], ['tax', 'tax'], ['dep', 'depreciation']].forEach(function(z){ if (Math.abs(num(gl[z[0]]) - num(cl[z[0]])) > 0.004) x.notes.push(z[1] + ' ' + money(gl[z[0]]) + ' ours, ' + money(cl[z[0]]) + ' theirs'); }); }
    }
    if (cl.recoverable === false && num(cl.dep) > 0) x.notes.push('their depreciation of ' + money(cl.dep) + ' is not paid back'); x.notes = x.notes.filter(Boolean); items.push(item(sec, cl, gl, x));
  });
  M.onlyG.forEach(function(l){ items.push(item('missing', null, l, { key: 'g:' + l.id, notes: [] })); });
  M.onlyC.forEach(function(l){ items.push(item('carrierOnly', l, null, { key: 'c:' + l.id, notes: [] })); });
  /* the same thing twice on the adjuster's side only once on ours is "they added": said once */
  function adj(key, desc, d, note){ items.push({ section: 'adj', key: key, room: 'Whole estimate', trade: 'O&P and tax', desc: desc, c: null, g: null, delta: r2(d), dacv: r2(d), notes: note ? [note] : [], summary: true }); }
  var cO = r2(num(cT.op) - sum(C, 'op')), gO = r2(num(gT.op) - sum(G, 'op')), cX = r2(num(cT.tax) - sum(C, 'tax')), gX = r2(num(gT.tax) - sum(G, 'tax'));
  if (Math.abs(gO - cO) > 0.004) adj('sum:op', num(cT.op) < 0.005 && num(gT.op) > 0 ? 'They left out overhead and profit' : 'Overhead and profit', gO - cO, money(gT.op) + ' ours, ' + money(cT.op) + ' theirs');
  if (Math.abs(gX - cX) > 0.004) adj('sum:tax', 'Sales tax', gX - cX, money(gT.tax) + ' ours, ' + money(cT.tax) + ' theirs');
  var under = r2(num(gT.rcv) - num(cT.rcv)), told = r2(items.reduce(function(t, x){ return t + num(x.delta); }, 0)); if (Math.abs(under - told) > 0.004) adj('sum:rest', Math.abs(under - told) < 1 ? 'Rounding' : 'Not explained by the lines', under - told, 'the totals on the two summaries against the sum of their lines');
  if (num(cT.nonRecDep) > 0.004 && num(cT.nonRecDep) > num(gT.nonRecDep)) { var nr = C.filter(function(l){ return l.recoverable === false && num(l.dep) > 0; }); items.push({ section: 'adj', key: 'sum:nonrec', room: 'Whole estimate', trade: 'Depreciation', desc: 'Depreciation they do not pay back', c: null, g: null, delta: 0, dacv: -r2(num(cT.nonRecDep) - num(gT.nonRecDep)), notes: [money(cT.nonRecDep) + (nr.length ? ', on: ' + nr.map(function(l){ return l.desc; }).slice(0, 4).join('; ') : '')], summary: true }); }
  if (Math.abs(num(cT.dep) - num(gT.dep)) > 0.004) items.push({ section: 'adj', key: 'sum:dep', room: 'Whole estimate', trade: 'Depreciation', desc: 'Depreciation held back until the work is done', c: null, g: null, delta: 0, dacv: r2(num(cT.dep) - num(gT.dep)), notes: [money(gT.dep) + ' ours, ' + money(cT.dep) + ' theirs; it changes the first check, not the total'], summary: true });
  var K = ['lineItems', 'rcv', 'dep', 'recDep', 'nonRecDep', 'acv', 'op', 'tax'], tot = { carrier: {}, grayco: {}, delta: {} }; K.forEach(function(k){ tot.carrier[k] = r2(cT[k]); tot.grayco[k] = r2(gT[k]); tot.delta[k] = r2(num(gT[k]) - num(cT[k])); });
  tot.carrier.deductible = r2(dedC); tot.grayco.deductible = r2(dedG); tot.delta.deductible = r2(dedG - dedC); tot.carrier.net = r2(num(cT.acv) - dedC); tot.grayco.net = r2(num(gT.acv) - dedG); tot.delta.net = r2(tot.grayco.net - tot.carrier.net);
  var S = {}, n = {}, sums = {}; SEC.forEach(function(k){ S[k] = []; }); items.forEach(function(x){ S[x.section].push(x); }); SEC.forEach(function(k){ S[k].sort(function(a, b){ return Math.abs(b.delta) - Math.abs(a.delta) || Math.abs(b.dacv) - Math.abs(a.dacv); }); n[k] = S[k].length; sums[k] = r2(S[k].reduce(function(t, x){ return t + num(x.delta); }, 0)); });
  return { v: 2, totals: tot, under: under, sections: S, items: items, counts: n, sums: sums, possible: items.filter(function(x){ return x.possible; }).length, rooms: M.rooms, carrier: { id: ce.id, label: ce.label, version: ce.version }, grayco: { id: ge.id, label: ge.label, version: ge.version } };
}
/* ── WHAT WE CAN STILL ADD: things often left out that neither estimate has. Each one says why (a line, a room, a drying day) or is not listed.
   x = { drying: { days: {airmover, dehu, scrubber, negair, heater, desiccant}, monitoringDays }, category, asked: [keys already in a supplement] }
   → [{ key, what, why, room, qty, unit, qtyFrom, price, priceFrom }]; qty 0 = "Needs info", price 0 = "Price needed". A person ticks what was done or is needed. */
var K = {
  drywall: /\b(drywall|sheetrock|gypsum|plaster)\b/i, paint: /\b(paint|prime|primer|painting)\b/i, base: /\bbase\s?boards?\b/i, shoe: /\b(base shoe|quarter round)\b/i, floor: /\b(carpet(?! pad| cushion)|vinyl plank|lvp|laminate floor|oak floor|hardwood|wood floor|tile floor|vinyl floor|engineered wood)/i, pad: /\bcarpet (?:pad|cushion)\b/i,
  contents: /\bcontents?\b/i, protect: /\b(floor protection|mask|masking|plastic film|cover floor)\b/i, light: /\blight (?:fixture|bar)|ceiling fan\b/i, vanity: /\bvanity\b/i, lower: /\b(lower|base\)?) .*units|lower .*cabinets?|cabinet.*lower/i, top: /\bcounter\s?tops?\b/i, sink: /\b(sink|faucet)\b/i, toilet: /\b(toilet|commode)\b/i, outlet: /\b(outlet|switch|receptacle)\b/i,
  haul: /\b(haul|dumpster|debris|dispos)/i, clean: /\bfinal cleaning|cleaning - construction/i, shingle: /\bshingles?\b/i, felt: /\b(felt|underlayment)\b/i, drip: /\bdrip\s?edge|gutter apron/i, start: /\bstarter\b/i, ridge: /\bridge cap|hip\s*\/\s*ridge/i, vent: /\bridge vent|roof vent|turtle/i, boot: /\bpipe jack/i, valley: /\bvalley\b/i, insul: /\binsulation|batts?\b/i, anti: /\banti-?\s?microbial|germicid/i, ppe: /\b(personal protective|ppe|tyvek|respirator)\b/i, contain: /\bcontainment|barrier\b/i, monitor: /\bmonitoring|equipment (?:setup|check)/i, am: /\bair movers?|axial fan/i, dh: /\bdehu/i, sc: /\b(air scrubber|scrub\.|negative air|neg\. air|hepa)/i
};
function more(ce, ge, x){
  x = x || {}; var C = arr(ce && ce.lines), G = arr(ge && ge.lines), all = G.concat(C), PP = all.map(parse), out = [], asked = {}; arr(x.asked).forEach(function(k){ asked[k] = 1; });
  var RM = ce && ge ? match(ce, ge, {}).rooms : {}; function room(l){ return C.indexOf(l) >= 0 && RM[s(l.room)] ? RM[s(l.room)] : s(l.room) || 'General'; }
  var by = {}; all.forEach(function(l, i){ var r = room(l); (by[r] = by[r] || []).push({ l: l, p: PP[i], ours: i < G.length }); });
  function put(L){ return function(k, f){ return L.filter(function(z){ return K[k].test(z.l.desc) && !z.p.min && (!f || f(z)); }); }; }
  function repl(z){ return z.p.a === 'rr' || z.p.a === 'rp'; } function area(z){ return z.p.u.u === 'SF' && num(z.l.qty) > 0; }
  var whole = put(all.map(function(l, i){ return { l: l, p: PP[i] }; })), named = function(z){ return '"' + s(z.l.desc) + '" (' + (z.ours ? 'our line ' : 'their line ') + s(z.l.line) + (z.l.page ? ', page ' + z.l.page : '') + ')'; };
  /* a price only from our own estimate for the very same item in another room */
  function price(rx, unit){ var l = G.filter(function(q){ return rx.test(q.desc) && U(q.unit) === unit && num(q.unitPrice) > 0 && !/\bminimum\b/i.test(q.desc); })[0]; return l ? { price: r2(l.unitPrice), from: 'our own line ' + s(l.line) + ': ' + s(l.desc), desc: l.desc } : null; }
  function add(id, r, what, why, qty, unit, qf, rx, act){ var key = 'add:' + id + '|' + r; if (asked[key] || out.some(function(o){ return o.key === key; })) return; var pr = rx ? price(rx, unit) : null; out.push({ key: key, id: id, room: r, what: what, why: why, qty: r2(qty), unit: unit, qtyFrom: qty ? qf : '', price: pr ? pr.price : 0, priceFrom: pr ? pr.from : '', rec: act || '' }); }
  Object.keys(by).forEach(function(r){
    var h = put(by[r]), dw = h('drywall', function(z){ return repl(z) && !/tear out wet/i.test(z.l.desc); })[0], dc = h('drywall', function(z){ return repl(z) && z.p.su === 'ceiling'; })[0], dwall = h('drywall', function(z){ return repl(z) && z.p.su !== 'ceiling'; })[0], bs = h('base', repl)[0], fl = h('floor', repl)[0], wholePaint = /whole|general/i.test(r);
    if (/roof/i.test(r) || h('shingle', repl).length) return;
    var pt = function(su){ return h('paint', function(z){ return z.p.a === 'pt' && (!z.p.su || z.p.su === su || z.p.su === 'both'); }).length || whole('paint', function(z){ return z.p.a === 'pt' && (z.p.su === su || z.p.su === 'both') && /whole|general|main/i.test(z.l.room); }).length; };
    if (dc && !pt('ceiling')) add('paintc', r, 'Prime and paint the ceiling', named(dc) + ' puts up new drywall here and nothing paints it.', area(dc) ? dc.l.qty : 0, 'SF', 'the drywall line', /paint.*ceiling/i);
    if (dwall && !pt('wall')) add('paintw', r, 'Prime and paint the walls', named(dwall) + ' puts up new drywall here and nothing paints it.', area(dwall) ? dwall.l.qty : 0, 'SF', 'the drywall line', /paint.*walls?\b/i);
    if (bs && !h('paint', function(z){ return K.base.test(z.l.desc); }).length && !h('paint', function(z){ return /\btrim\b/i.test(z.l.desc); }).length) add('paintb', r, 'Paint the baseboard', named(bs) + ' puts in new baseboard and nothing paints it.', bs.p.u.u === 'LF' ? bs.l.qty : 0, 'LF', 'the baseboard line', /paint.*base\s?board/i);
    if (dwall && !h('base').length && fl) add('base', r, 'Baseboard', named(dwall) + ' and ' + named(fl) + ' are both replaced; the baseboard between them is in neither estimate.', 0, 'LF', '', /r&r base\s?board/i);
    if (bs && fl && /vinyl plank|lvp|laminate|oak|hardwood|wood/i.test(fl.l.desc) && !h('shoe').length) add('shoe', r, 'Base shoe or quarter round', named(fl) + ' is a hard floor and there is no shoe molding.', bs.p.u.u === 'LF' ? bs.l.qty : 0, 'LF', 'the baseboard line', /base shoe|quarter round/i);
    if (fl && /carpet/i.test(fl.l.desc) && !h('pad').length) add('pad', r, 'Carpet pad', named(fl) + ' has no pad under it.', fl.l.qty, U(fl.l.unit), 'the carpet line', /carpet (?:pad|cushion)/i);
    if (fl && !h('contents').length && /bed|living|family|dining|den|office/i.test(r)) add('contents', r, 'Move the contents out and back', named(fl) + ' replaces the floor under the furniture.', 1, 'EA', 'one room', /contents - move/i);
    if (dc && !h('light').length) add('light', r, 'Take down and put back the light', named(dc) + ' replaces the ceiling around it.', 0, 'EA', '', /light fixture.*(?:detach|reset)|(?:detach|reset).*light/i);
    if (h('lower', repl)[0] && !h('top').length) add('top', r, 'Countertop: take off and put back, or replace', named(h('lower', repl)[0]) + ' replaces the cabinets under it.', 0, 'SF', '');
    if ((h('lower', repl)[0] || h('vanity', repl)[0]) && !h('sink').length) add('sink', r, 'Sink and faucet: take off and put back', named(h('lower', repl)[0] || h('vanity', repl)[0]) + ' replaces the cabinet that holds it.', 1, 'EA', 'one', /sink.*(?:detach|reset)|(?:detach|reset).*sink/i);
    if (fl && /bath|powder|restroom/i.test(r) && !h('toilet').length) add('toilet', r, 'Toilet: take off and put back', named(fl) + ' replaces the floor under it.', 1, 'EA', 'one', /toilet.*(?:detach|reset)|(?:detach|reset).*toilet/i);
    if (dwall && !h('outlet').length && num(dwall.l.qty) >= 100) add('outlet', r, 'Outlet and switch covers: take off and put back', named(dwall) + ' replaces the wall around them.', 0, 'EA', '', /outlet.*(?:detach|reset)|cover plate/i);
    if ((dw || pt('wall') || pt('ceiling')) && !fl && !h('protect').length && !whole('protect').length && !wholePaint) { var y = dw || h('paint')[0]; if (y) add('protect', r, 'Cover the floor while the work is done', named(y) + ' is over a floor that stays.', 0, 'SF', '', /floor protection/i); }
  });
  var roof = whole('shingle', repl)[0], rl = roof && room(roof.l); if (roof) { roof.ours = G.indexOf(roof.l) >= 0; [['felt', 'Roofing felt or underlayment', 'SQ', 1], ['drip', 'Drip edge', 'LF'], ['start', 'Starter course', 'LF'], ['ridge', 'Hip and ridge cap', 'LF'], ['boot', 'Pipe jack flashings', 'EA'], ['vent', 'Ridge vent or roof vents', 'LF']].forEach(function(z){ if (!whole(z[0]).length) add(z[0], rl, z[1], named(roof) + ' replaces the shingles and this is in neither estimate.', z[3] ? roof.p.q / 100 : 0, z[2], 'the shingle line'); }); }
  var demo = PP.filter(function(p){ return p.a === 'rr' || p.a === 'rm'; }); if (demo.length >= 3 && !whole('haul').length) add('haul', 'Whole estimate', 'Haul the debris away', demo.length + ' lines tear something out and nothing hauls it away.', 0, 'EA', '', /haul|dumpster/i);
  if (demo.length >= 3 && !whole('clean').length && all.length >= 12) add('clean', 'Whole estimate', 'Final cleaning', 'The work covers ' + Object.keys(by).length + ' areas and there is no cleaning at the end.', 0, 'SF', '', /final cleaning/i);
  /* the drying log: days really on site against the days paid */
  var d = x.drying, day = d && d.days; if (day) { [['airmover', 'am', 'Air movers', 'airmover'], ['dehu', 'dh', 'Dehumidifiers', 'dehu'], ['scrubber', 'sc', 'Air scrubbers', 'scrubber']].forEach(function(z){ var have = num(day[z[0]]); if (!have) return; var paid = C.filter(function(l){ return K[z[1]].test(l.desc); }).reduce(function(t, l){ return t + num(l.qty); }, 0), our = G.filter(function(l){ return K[z[1]].test(l.desc); }).reduce(function(t, l){ return t + num(l.qty); }, 0); if (our >= have || paid >= have) return; add('eq-' + z[0], 'Drying', z[2] + ', the days not paid', 'The equipment log has ' + qt(have) + ' days on site; their estimate pays ' + qt(paid) + (our ? ', ours has ' + qt(our) : '') + '.', have - Math.max(paid, our), 'DA', 'the equipment log', K[z[1]]); });
    if (num(d.monitoringDays) && !whole('monitor').length) add('monitor', 'Drying', 'Daily check of the equipment and the readings', 'The drying log has readings on ' + qt(d.monitoringDays) + ' days and nobody pays for the checks.', 0, 'HR', '', /monitoring/i); }
  if (num(x.category) >= 2 && (day && (day.airmover || day.dehu) || whole('drywall').length)) { if (!whole('anti').length) add('anti', 'Drying', 'Anti-microbial agent on the wet surfaces', 'The water is category ' + num(x.category) + ' on this claim.', 0, 'SF', '', K.anti); if (num(x.category) === 3 && !whole('ppe').length) add('ppe', 'Drying', 'Protective gear for the crew', 'The water is category 3 on this claim.', 0, 'EA', ''); if (num(x.category) === 3 && !whole('contain').length) add('contain', 'Drying', 'Containment', 'The water is category 3 on this claim.', 0, 'SF', '', K.contain); }
  return out;
}
/* the same item twice in one room of one estimate: it must not be billed twice */
function twice(e){ var L = arr(e && e.lines), P = L.map(parse), w = weights(P), o = []; for (var i = 0; i < P.length; i++) for (var j = i + 1; j < P.length; j++) if (s(L[i].room) === s(L[j].room) && P[i].a === P[j].a && P[i].u.u === P[j].u.u && Math.abs(P[i].q - P[j].q) < 0.011 && P[i].min === P[j].min && sameD(P[i].d, P[j].d) && same(P[i].su, P[j].su) && sim(P[i], P[j], w) > 0.96) o.push([L[i], L[j]]); return o; }
return { compare: compare, match: match, more: more, twice: twice, _t: { parse: parse, like: like, sim: sim, weights: weights, rname: rname, dims: dims } };
});
