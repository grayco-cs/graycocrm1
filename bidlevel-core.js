/* bidlevel-core.js — patch BIDLEVEL: SUB BID LEVELING (one job + one trade / bid package, every sub's bid side by side against the
   scope checklist). Shared by the CRM page (index.html loads /bidlevel-core.js → window._gcBidLevelCore) and the server
   (netlify/functions/_lib/bidlevel.js require('../../../bidlevel-core.js')). Pure: no network, no storage, no clock unless given.

   STAFF ONLY. Nothing here is ever sent to a sub or a customer: the only door is bid-hub.js (?level= / op 'level'), which answers
   GrayCo staff only (staffAuth), and the saved leveling lives in sp_rows collection 'bidlevels' (server-only table, never served by
   subportal.js / portal-access.js).

   The scope list (items): the staff's saved list once there is one; until then the bid package — the trade's scope sent with the bid
   job (tradeScopes) — + the plans reading (planscope draft: checklist + inclusions) + the takeoff's item names (never a quantity or a
   price). Staff add / rename / remove (archived, never purged) items.
   Each cell (bid × item): 'inc' Included · 'exc' Excluded · 'nm' Not mentioned · 'allow' Allowance · 'alt' Alternate. A first guess is
   read from the sub's own words (scope / exclusions / the bid PDF read) — marked "auto"; a person's pick always wins.
   MISSING SCOPE = Excluded / Not mentioned / Alternate (not in the base price). An Allowance is covered but flagged to check.
   LEVELED TOTAL = the base bid + the staff's PLUG for every missing item (the cell's own plug, else the row's plug). A plug is typed by
   staff — never invented: blank until entered, and a leveled total with a blank plug is "incomplete" (never the low bid).
   Low leveled bid = the lowest COMPLETE leveled total · spread % = (high − low) / low over complete totals · outliers (3+ complete):
   below the median by more than lowPct % (default 25) / above by more than highPct % (default 40) — the plans-to-bid alert's settings. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function hash(t){ var h = 5381; t = String(t); for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }

var ST = { inc: 'Included', exc: 'Excluded', nm: 'Not mentioned', allow: 'Allowance', alt: 'Alternate' };
var ST_KEYS = ['inc', 'exc', 'nm', 'allow', 'alt'];
var MISSING = { exc: 1, nm: 1, alt: 1 };
var DEF = { lowPct: 25, highPct: 40 };

/* ── a money value a person typed ("$1,250", "1250.50") → a number ≥ 0, or null (blank / not a number) ── */
function money(v){
  if (v == null) return null; if (typeof v === 'number') return isFinite(v) && v >= 0 && v < 1e9 ? Math.round(v * 100) / 100 : null;
  var t = s(v).replace(/[$,\s]/g, ''); if (!t) return null; if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  var n = parseFloat(t); return isFinite(n) && n < 1e9 ? Math.round(n * 100) / 100 : null;
}

/* ── the trade: the same trade said two ways ("Drywall" / "drywall & tape") ── */
function tradeKey(t){ return norm(t) || '~none'; }
function tmatch(a, b){ var x = norm(a), y = norm(b); if (!x || !y) return false; return x === y || x.indexOf(y) > -1 || y.indexOf(x) > -1; }

/* ── words ── */
var STOP = { the: 1, and: 1, for: 1, with: 1, all: 1, any: 1, per: 1, our: 1, your: 1, their: 1, from: 1, into: 1, onto: 1, this: 1, that: 1, these: 1, those: 1, are: 1, will: 1, shall: 1, must: 1,
  be: 1, is: 1, of: 1, to: 1, in: 1, on: 1, at: 1, by: 1, as: 1, or: 1, an: 1, a: 1, we: 1, us: 1, it: 1, its: 1, not: 1, no: 1, yes: 1, include: 1, includes: 1, included: 1, including: 1, inclusion: 1, inclusions: 1,
  exclude: 1, excludes: 1, excluded: 1, excluding: 1, exclusion: 1, exclusions: 1, provide: 1, provided: 1, install: 1, installed: 1, installation: 1, furnish: 1, furnished: 1, complete: 1, work: 1, scope: 1, bid: 1, price: 1,
  item: 1, items: 1, new: 1, existing: 1, required: 1, needed: 1, per: 1, each: 1, other: 1, others: 1, owner: 1, gc: 1, sub: 1, contractor: 1, subcontractor: 1, project: 1, job: 1, site: 1, area: 1, areas: 1, as: 1, also: 1,
  allowance: 1, allowances: 1, alternate: 1, alternates: 1, alt: 1, option: 1, optional: 1, add: 1, deduct: 1, plans: 1, plan: 1, specs: 1, spec: 1, specifications: 1, drawings: 1, sheet: 1, sheets: 1, building: 1, buildings: 1,
  only: 1, after: 1, before: 1, during: 1, prior: 1, where: 1, when: 1, off: 1, away: 1, up: 1, out: 1, labor: 1, material: 1, materials: 1, f: 1, i: 1, fi: 1, nic: 1 };
var SYN = { haul: 'debris', hauling: 'debris', dumpster: 'debris', dumpsters: 'debris', disposal: 'debris', trash: 'debris', cleanup: 'clean', cleaning: 'clean', cleaned: 'clean',
  permits: 'permit', permitting: 'permit', patching: 'patch', patches: 'patch', painting: 'paint', painted: 'paint', taping: 'tape', taped: 'tape', finishing: 'finish', finished: 'finish',
  insulating: 'insulation', insulate: 'insulation', demolition: 'demo', demolish: 'demo', scaffolding: 'scaffold', lifts: 'lift', firestopping: 'firestop', firecaulk: 'firestop', caulking: 'caulk',
  fixtures: 'fixture', doors: 'door', windows: 'window', framing: 'frame', framed: 'frame', studs: 'stud', ceilings: 'ceiling', walls: 'wall', floors: 'floor', flooring: 'floor', trims: 'trim', boards: 'board',
  gypsum: 'drywall', sheetrock: 'drywall', gyp: 'drywall', wiring: 'wire', wires: 'wire', outlets: 'outlet', receptacles: 'outlet', receptacle: 'outlet', bonds: 'bond', bonding: 'bond', taxes: 'tax', warranties: 'warranty' };
function words(t){
  var o = {}; norm(t).split(' ').forEach(function(w){
    if (!w || STOP[w] || /^\d+$/.test(w)) return;
    w = SYN[w] || w; if (w.length > 4 && /ies$/.test(w)) w = w.replace(/ies$/, 'y'); else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1); w = SYN[w] || w;
    if (w.length < 3 && w !== 'hv') return; o[w] = 1; });
  return o;
}
/* how well a line of the bid speaks to a scope item: 0 = not at all; ≥ 1 = a match (more = better) */
/* common: words that are in half or more of the trade's items ("drywall", "finish") — never a match on their own */
function overlap(itemW, line, common){
  var lw = words(line), k = Object.keys(itemW), hits = k.filter(function(w){ return lw[w]; }), hit = hits.length;
  if (!k.length || !hit) return 0;
  var rare = hits.filter(function(w){ return !(common && common[w]); }).length;
  if (!rare) return 0;
  if (k.length >= 4 && hit < 2) return 0;
  return hit / k.length + rare * 0.05;
}
function commonWords(items){
  var df = {}, n = 0; arr(items).forEach(function(it){ n++; Object.keys(words(it.text)).forEach(function(w){ df[w] = (df[w] || 0) + 1; }); });
  var o = {}; if (n >= 3) Object.keys(df).forEach(function(w){ if (df[w] * 2 >= n) o[w] = 1; }); return o;
}

/* ── a block of text → its lines (bullets, numbers, semicolons; a long paragraph → sentences) ── */
var SECTION_RX = /^(includes?|inclusions?|included|scope(\s+of\s+work)?|scope\s+included(\s+in\s+bid)?|work\s+includes|excluded(\s*\/\s*by\s+others)?|exclusions?|excludes|by\s+others|not\s+included|references?|notes?|clarifications?|qualifications?|counts\s+stated\s+on\s+the\s+plans.*|what\s+the\s+bid\s+must\s+cover|bid\s+checklist)$/i;
var EXC_HEAD_RX = /exclu|by\s+others|not\s+included|by\s+owner|n\.?\s?i\.?\s?c/i;
var EXC_RX = /\b(exclud\w*|not\s+includ\w*|not\s+incl\b|n\.\s?i\.\s?c\b|nic\b|by\s+others|others\s+to\s+(provide|furnish)|owner\s+to\s+(provide|furnish|supply|pay)|by\s+(the\s+)?(gc|g\.\s?c\.?|general\s+contractor|owner)\b|does\s+not\s+include|do\s+not\s+include|is\s+not\s+included|no\s+[a-z][a-z\-\s]{1,30}\s+(is\s+)?included)/i;
var ALLOW_RX = /\ballowances?\b/i;
var ALT_RX = /\balternates?\b|\balt\.?\s*#?\s*\d|\badd\s+alternate\b|\boption(al)?\s+(price|add)\b/i;
var PRICE_RX = /[$€£]\s?-?\d|\b\d[\d,]*(\.\d+)?\s*(dollars|usd)\b|\b(unit\s*(price|cost)s?|markup|margin|overhead|profit|labor\s*(rates?|hours?|costs?)|man[- ]?hours?|crew[- ]?hours?|hourly|per\s*hour|\/\s?hr\b|wages?)\b/i;
var JUNK_RX = /^(hi|hello|hey|dear|good\s+(morning|afternoon|evening)|thanks?\b|thank\s+you|regards|best\b|sincerely|cheers|sent\s+from|please\s+(find|see|let|call)|attached|let\s+me\s+know|call\s+(me|us)|from:|to:|subject:|date:|cc:|-{2,})/i;
/* split(), where the first group stays with the piece before it (older iPhones cannot read a look-behind) */
function cutAt(t, re){ var o = [], i = 0, m; re.lastIndex = 0; while ((m = re.exec(t))) { o.push(t.slice(i, m.index + (m[1] || '').length)); i = m.index + m[0].length; } o.push(t.slice(i)); return o; }
function lines(text){
  var out = [];
  s(text).replace(/\r/g, '').split(/\n|(?:^|\s)[•▪◦●]\s*|\s+-\s+(?=[A-Z])|;\s*/).forEach(function(x){
    x = s(x).replace(/^([-*•▪◦●]|\(?\d{1,2}[.)]|[a-z][.)])\s+/i, '').trim(); if (!x) return;
    cutAt(x, /([a-z0-9)][.!?])\s+(?=[A-Z0-9#])|,\s*(?=(?:but\s+|and\s+)?(?:exclud|not\s+includ|no\s|by\s+others|allowance|alternate))/gi).forEach(function(y){ y = s(y).replace(/[.]+$/, ''); if (y) out.push(y); });
  });
  return out;
}

/* ── the scope list ── */
function itemId(text){ return 'i_' + hash(norm(text)); }
function cleanItemText(t){ t = s(t).replace(/^([-*•▪◦●]|\(?\d{1,3}[.)])\s+/, '').replace(/\s+/g, ' ').replace(/[.;,:]+$/, '').trim(); return clip(t, 160); }
/* a trade's scope text sent with the bid job → checklist lines (the "EXCLUDED / BY OTHERS" section and any priced line are left out) */
function packageLines(text){
  var out = [], skip = false;
  s(text).replace(/\r/g, '').split('\n').forEach(function(raw){
    var x = s(raw); if (!x) return;
    var m = /^([A-Za-z][A-Za-z /&()\-]{1,70}):\s*(.*)$/.exec(x);
    if (m && SECTION_RX.test(m[1].trim())) { skip = EXC_HEAD_RX.test(m[1]) || /^(references?|notes?|clarifications?|qualifications?)$/i.test(m[1].trim()); x = m[2]; if (!x || skip) return; }
    if (skip) return;
    lines(x).forEach(function(l){ l = cleanItemText(l); if (l.length < 3 || PRICE_RX.test(l) || JUNK_RX.test(l) || EXC_RX.test(l)) return; out.push(l); });
  });
  return out;
}
/* candidates: { items: [{ id, text, src }], from: ['package' | 'plans' | 'takeoff'] } — job: the bid job; draft: the plans reading's
   draft for the trade (planscope); takeoff: the takeoff row (item names only) */
function candidates(trade, job, plans, takeoff){
  var out = [], seen = {}, from = [];
  function add(t, src){ t = cleanItemText(t); if (!t || t.length < 3 || PRICE_RX.test(t)) return; var k = norm(t); if (!k || seen[k]) return; seen[k] = 1; out.push({ id: itemId(t), text: t, src: src }); if (from.indexOf(src) < 0) from.push(src); }
  arr(job && job.tradeScopes).forEach(function(ts){ if (ts && !ts.closedRemoved && tmatch(ts.trade, trade)) packageLines(ts.scope).forEach(function(l){ add(l, 'package'); }); });
  arr(plans && plans.drafts).forEach(function(d){ if (!d || !tmatch(d.trade, trade)) return;
    arr(d.inclusions).forEach(function(x){ add(typeof x === 'string' ? x : x && x.text, 'plans'); });
    arr(d.checklist).forEach(function(x){ add(typeof x === 'string' ? x : x && x.text, 'plans'); }); });
  var T = obj(takeoff), tl = arr(T.trades).length ? arr(T.trades) : [];
  tl.forEach(function(t){ if (t && tmatch(t.trade || t.name, trade)) arr(t.items).forEach(function(i){ add(typeof i === 'string' ? i : i && (i.name || i.item || i.label || i.desc), 'takeoff'); }); });
  arr(T.items).forEach(function(i){ if (i && tmatch(i.trade, trade)) add(i.name || i.item || i.label || i.desc, 'takeoff'); });
  return { items: out.slice(0, 80), from: from };
}

/* ── what one bid says (the sub's own words, as written) ── */
function bidText(b){
  b = obj(b); var rd = obj(b.read), src = s(b.source), inc = [], exc = [], free = [], alt = [], qual = [];
  if (src === 'email') free.push(s(b.scope)); else if (src === 'subportal') { inc.push(s(b.scope)); free.push(s(b.notes)); } else { inc.push(s(b.scope)); exc.push(s(b.notes)); }
  inc = inc.concat(arr(rd.inclusions), arr(rd.scopeItems)); exc = exc.concat(arr(rd.exclusions), s(b.exclusions) ? [s(b.exclusions)] : []);
  alt = alt.concat(arr(rd.alternates)); qual = qual.concat(arr(rd.clarifications));
  arr(b.rowItems).forEach(function(x){ var t = typeof x === 'string' ? x : x && (x.text || x.desc || x.item || x.name); if (s(t)) inc.push(s(t)); });
  return { inc: inc.filter(Boolean), exc: exc.filter(Boolean), free: free.filter(Boolean), alt: alt.filter(Boolean), qual: qual.filter(Boolean),
    validity: s(rd.validity), schedule: s(rd.schedule) };
}
/* each line of the bid with what it says: inc / exc / allow / alt */
function bidLines(b){
  var T = bidText(b), out = [];
  function push(text, base){ lines(text).forEach(function(l){ if (JUNK_RX.test(l) || l.length < 3) return;
    var k = ALLOW_RX.test(l) ? 'allow' : ALT_RX.test(l) ? 'alt' : EXC_RX.test(l) ? 'exc' : base; if (k) out.push({ kind: k, text: clip(l, 240) }); }); }
  T.inc.forEach(function(t){ push(t, 'inc'); }); T.free.forEach(function(t){ push(t, 'inc'); }); T.exc.forEach(function(t){ push(t, 'exc'); }); T.alt.forEach(function(t){ push(t, 'alt'); });
  return out;
}
/* the qualifications / exclusions as the sub wrote them (shown, never rewritten) */
function qualOf(b){
  var T = bidText(b), L = [];
  T.exc.forEach(function(t){ lines(t).forEach(function(l){ L.push(l); }); });
  T.free.forEach(function(t){ lines(t).forEach(function(l){ if (EXC_RX.test(l) || ALLOW_RX.test(l) || ALT_RX.test(l)) L.push(l); }); });
  T.inc.forEach(function(t){ lines(t).forEach(function(l){ if (EXC_RX.test(l)) L.push(l); }); });
  T.alt.forEach(function(t){ L.push('Alternate: ' + t); }); T.qual.forEach(function(t){ L.push(t); });
  if (T.validity) L.push('Price good for: ' + T.validity); if (T.schedule) L.push('Schedule: ' + T.schedule);
  var seen = {}; return L.map(function(x){ return clip(x, 300); }).filter(function(x){ var k = norm(x); if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 40);
}
function inclOf(b){ var T = bidText(b), L = []; T.inc.concat(T.free).forEach(function(t){ lines(t).forEach(function(l){ if (!EXC_RX.test(l) && !ALLOW_RX.test(l) && !ALT_RX.test(l) && !JUNK_RX.test(l)) L.push(clip(l, 300)); }); }); var seen = {}; return L.filter(function(x){ var k = norm(x); if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 40); }

/* the first guess for one bid × every item: { [itemId]: { st, auto: true, why } } — exclusion wins a tie */
var PRIO = { exc: 4, alt: 3, allow: 2, inc: 1 };
function suggest(b, items){
  var L = bidLines(b), out = {}, common = commonWords(items);
  arr(items).forEach(function(it){
    var iw = words(it.text), best = null;
    L.forEach(function(l){ var sc = overlap(iw, l.text, common); if (!sc) return; if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) < 1e-9 && PRIO[l.kind] > PRIO[best.kind])) best = { sc: sc, kind: l.kind, text: l.text }; });
    out[it.id] = best ? { st: best.kind, auto: true, why: best.text } : { st: 'nm', auto: true, why: '' };
  });
  return out;
}

/* ── the saved leveling (staff) ── */
function emptyState(jobId, trade){ return { jobId: s(jobId), trade: s(trade), tradeKey: tradeKey(trade), items: null, cells: {}, notes: {}, log: [] }; }
function activeItems(st){ return arr(st && st.items).filter(function(i){ return i && !i.removed; }); }
function bidKey(b){ return s(b && b.source || 'portal') + ':' + s(b && b.id); }

/* the changes a person made → the state (pure: returns { ok, state } or { ok: false, error }) */
function applyOps(state, ops, who, at, rnd){
  var S = JSON.parse(JSON.stringify(state || {})); S.cells = obj(S.cells); S.notes = obj(S.notes); S.log = arr(S.log);
  var by = s(who) || 'staff', when = s(at) || new Date().toISOString(), n = 0;
  rnd = rnd || function(){ return Math.random().toString(36).slice(2, 8); };
  function item(id){ return arr(S.items).filter(function(i){ return i && i.id === s(id); })[0] || null; }
  function log(what){ S.log.push({ at: when, by: by, what: clip(what, 200) }); }
  var list = arr(ops).slice(0, 200);
  for (var i = 0; i < list.length; i++) {
    var o = obj(list[i]), k = s(o.op);
    if (k === 'items.seed') {
      if (!Array.isArray(S.items)) S.items = [];
      arr(o.items).slice(0, 80).forEach(function(x){ var t = cleanItemText(x && x.text); if (!t || PRICE_RX.test(t)) return; var id = s(x.id) || itemId(t); if (!/^[is]_[a-z0-9]{1,16}$/.test(id) || item(id)) return; S.items.push({ id: id, text: t, src: /^(package|plans|takeoff)$/.test(s(x.src)) ? s(x.src) : 'staff', addedAt: when, addedBy: by }); n++; });
      log('scope list set from the bid package'); continue;
    }
    if (k === 'item.add') {
      var t = cleanItemText(o.text); if (!t) return { ok: false, error: 'Type the scope item first.' };
      if (PRICE_RX.test(t)) return { ok: false, error: 'A scope item is a description — put prices in the plug column.' };
      if (!Array.isArray(S.items)) S.items = [];
      var nid = 's_' + rnd(); S.items.push({ id: nid, text: t, src: 'staff', addedAt: when, addedBy: by }); log('added scope item "' + t + '"'); n++; continue;
    }
    var it = item(o.id);
    if (k === 'item.edit') { var t2 = cleanItemText(o.text); if (!it) return { ok: false, error: 'That scope item is gone — reload.' }; if (!t2) return { ok: false, error: 'Type the scope item first.' };
      if (PRICE_RX.test(t2)) return { ok: false, error: 'A scope item is a description — put prices in the plug column.' };
      log('renamed "' + it.text + '" → "' + t2 + '"'); it.text = t2; it.editedAt = when; it.editedBy = by; n++; continue; }
    if (k === 'item.remove' || k === 'item.restore') { if (!it) return { ok: false, error: 'That scope item is gone — reload.' };
      if (k === 'item.remove') { it.removed = true; it.removedAt = when; it.removedBy = by; log('removed "' + it.text + '" (kept in the history)'); } else { delete it.removed; it.restoredAt = when; log('put back "' + it.text + '"'); } n++; continue; }
    if (k === 'item.plug') { if (!it) return { ok: false, error: 'That scope item is gone — reload.' };
      if (o.value == null || s(o.value) === '') { delete it.plug; log('cleared the plug on "' + it.text + '"'); }
      else { var pv = money(o.value); if (pv == null) return { ok: false, error: 'Plug: type an amount like 1250 or 1,250.00.' }; it.plug = pv; log('plug on "' + it.text + '" = ' + pv); }
      it.plugBy = by; it.plugAt = when; n++; continue; }
    if (k === 'cell') {
      var bk = s(o.bid); if (!it || !/^[a-z]+:.{1,200}$/.test(bk)) return { ok: false, error: 'That cell is gone — reload.' };
      var row = obj(S.cells[bk]); var c = Object.assign({}, obj(row[it.id]));
      if ('st' in o) { if (s(o.st) === '') delete c.st; else if (ST_KEYS.indexOf(s(o.st)) < 0) return { ok: false, error: 'Unknown choice.' }; else c.st = s(o.st); }
      if ('plug' in o) { if (o.plug == null || s(o.plug) === '') delete c.plug; else { var cv = money(o.plug); if (cv == null) return { ok: false, error: 'Plug: type an amount like 1250 or 1,250.00.' }; c.plug = cv; } }
      if (c.st == null && c.plug == null) delete row[it.id]; else { c.by = by; c.at = when; row[it.id] = c; }
      S.cells[bk] = row; log('cell ' + bk + ' × "' + it.text + '"' + ('st' in o ? ' → ' + (ST[s(o.st)] || 'auto') : '') + ('plug' in o ? ' plug ' + (s(o.plug) || 'cleared') : '')); n++; continue;
    }
    if (k === 'note') { var bk2 = s(o.bid); if (!/^[a-z]+:.{1,200}$/.test(bk2)) return { ok: false, error: 'Which bid?' }; var nt = s(o.text).slice(0, 2000); if (nt) S.notes[bk2] = { text: nt, by: by, at: when }; else delete S.notes[bk2]; log('note on ' + bk2); n++; continue; }
    return { ok: false, error: 'Unknown change.' };
  }
  S.log = S.log.slice(-300); S.updatedAt = when; S.updatedBy = by;
  return { ok: true, state: S, changed: n };
}

/* ── THE LEVELING: bids × items → the grid + totals + the low / spread / outliers ──
   bids: the trade's bids (bid-hub ?subbids shape); state: the saved leveling; items: the scope list in use; opts: { lowPct, highPct } */
function median(l){ var a = l.slice().sort(function(x, y){ return x - y; }), m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
function level(bids, state, items, opts){
  opts = Object.assign({}, DEF, obj(opts)); var lowPct = +opts.lowPct || DEF.lowPct, highPct = +opts.highPct || DEF.highPct;
  items = arr(items).filter(function(i){ return i && !i.removed; });
  var cellsSaved = obj(state && state.cells), notes = obj(state && state.notes);
  var cols = arr(bids).map(function(b){
    var key = bidKey(b), guess = suggest(b, items), saved = obj(cellsSaved[key]), cells = {}, base = b.amount == null || b.amount === '' || !isFinite(+b.amount) ? null : Math.round(+b.amount * 100) / 100;
    var missing = 0, need = 0, plugSum = 0, allow = 0;
    items.forEach(function(it){
      var g = guess[it.id] || { st: 'nm', auto: true, why: '' }, sv = obj(saved[it.id]);
      var st = sv.st && ST[sv.st] ? sv.st : g.st, c = { st: st, auto: !(sv.st && ST[sv.st]), why: g.why, miss: !!MISSING[st], plug: null, plugFrom: '' };
      if (c.miss) { missing++; if (sv.plug != null && isFinite(sv.plug)) { c.plug = +sv.plug; c.plugFrom = 'cell'; } else if (it.plug != null && isFinite(it.plug)) { c.plug = +it.plug; c.plugFrom = 'row'; }
        if (c.plug == null) need++; else plugSum += c.plug; }
      else if (sv.plug != null) c.plugIgnored = +sv.plug;
      if (st === 'allow') allow++;
      cells[it.id] = c;
    });
    plugSum = Math.round(plugSum * 100) / 100;
    return { key: key, bid: b, company: s(b.company || b.sub) || 'Sub', base: base, cells: cells, missing: missing, plugsNeeded: need, plugSum: plugSum, allowances: allow,
      leveled: base == null ? null : Math.round((base + plugSum) * 100) / 100, complete: base != null && need === 0, note: obj(notes[key]).text || '',
      awarded: !!b.awarded, selected: !!b.selected, qual: qualOf(b), incl: inclOf(b) };
  });
  var done = cols.filter(function(c){ return c.complete; }), tot = done.map(function(c){ return c.leveled; });
  var lowV = tot.length ? Math.min.apply(null, tot) : null, highV = tot.length ? Math.max.apply(null, tot) : null, med = tot.length ? median(tot) : null;
  var lowKey = ''; if (lowV != null && done.length > 1) { var lc = done.filter(function(c){ return c.leveled === lowV; }); lowKey = lc.length === 1 ? lc[0].key : ''; if (lc.length > 1) lc.forEach(function(c){ c.tieLow = true; }); }
  cols.forEach(function(c){
    c.isLow = !!lowKey && c.key === lowKey;
    c.vsLow = c.complete && lowV ? Math.round((c.leveled - lowV) / lowV * 1000) / 10 : null;
    c.outlier = '';
    if (c.complete && done.length >= 3 && med) { if (c.leveled < med * (1 - lowPct / 100)) c.outlier = 'low'; else if (c.leveled > med * (1 + highPct / 100)) c.outlier = 'high'; c.vsMedian = Math.round((c.leveled - med) / med * 1000) / 10; }
    c.mayBeLower = !c.complete && c.leveled != null && lowV != null && c.leveled < lowV;   /* incomplete, and already below the low: enter its plugs */
  });
  var rows = items.map(function(it){
    var miss = cols.filter(function(c){ return c.cells[it.id] && c.cells[it.id].miss; });
    return { id: it.id, text: it.text, src: it.src || 'staff', plug: it.plug == null ? null : +it.plug, missingIn: miss.length, gap: miss.length > 0 && miss.length < cols.length, noneCover: cols.length > 0 && miss.length === cols.length };
  });
  return { items: rows, cols: cols, summary: { bids: cols.length, complete: done.length, low: lowV, high: highV, median: med, lowKey: lowKey,
    spreadPct: done.length > 1 && lowV ? Math.round((highV - lowV) / lowV * 1000) / 10 : null, plugsNeeded: cols.reduce(function(a, c){ return a + c.plugsNeeded; }, 0),
    noPrice: cols.filter(function(c){ return c.base == null; }).length, lowPct: lowPct, highPct: highPct } };
}

var API = { ST: ST, ST_KEYS: ST_KEYS, MISSING: MISSING, DEF: DEF, money: money, tradeKey: tradeKey, tmatch: tmatch, words: words, overlap: overlap, commonWords: commonWords, lines: lines, packageLines: packageLines,
  candidates: candidates, itemId: itemId, bidText: bidText, bidLines: bidLines, qualOf: qualOf, inclOf: inclOf, suggest: suggest, emptyState: emptyState, activeItems: activeItems,
  bidKey: bidKey, applyOps: applyOps, level: level, median: median, norm: norm, PRICE_RX: PRICE_RX };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root) root._gcBidLevelCore = API;
})(typeof window !== 'undefined' ? window : null);
