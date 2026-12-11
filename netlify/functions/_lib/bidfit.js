/* ============================================================================
   GrayCo — 🎯 BID FIT SCORE + BID FIT PROFILE.   netlify/functions/_lib/bidfit.js   (patch BIDFULL)

   Owner (12/11): "How would you know it's a good job for us though?" — a 0–100 fit score on every bid lead (all
   sources) with plain ✓ / ✗ lines, from data the CRM already has and the owner's 🎯 Bid fit profile (⚙ Admin settings,
   Admins only; ONE gc_kv key "gc_bid_fit_profile", class adminwrite — docs/bidfit.sql).

   Two profiles (tabs in the editor):
     sub   — "As a sub (to a GC)": a GC on the invite, or BuildingConnected / PlanHub / another GC platform.
     prime — "As prime (direct to owner / public bids)": an agency / owner solicitation (city, county, school, state
             portals, Bonfire, Ion Wave, OpenGov, Central Bidding …).
     Can't tell → sub, marked "role unsure". The score says which one: "Scored as sub".

   A factor the CRM cannot know (no value in the invite, no address, no history …) is UNKNOWN: left out of the score,
   shown as "? … unknown" — never a guess, never a ✗. Neutral things (a job type on neither list) are left out too.
   Factors (base weight × Low 0.5 / Normal 1 / High 2): size 20 · trades 15 · distance 15 · GC history 10 ·
   win history 10 · time to bid 10 · requirements 10 · job type 10.  Score = the weighted share of the known
   factors that pass (partly passing counts partly). A GC on the avoid list → 0 ("on avoid list"); a job type on
   the profile's avoid list → at most 25 (e.g. Head Start as a sub: "Head Start — we take these as prime, not sub").

   BuildingConnected rule (owner 12/11, "No 80k"): a BC invite under the sub profile's BuildingConnected minimum
   ($80,000) → archived "Not a fit" (no alert, one tap restores it); unknown size → shown, "size unknown — check".
   The score never hides a bid. Every source is sorted by score, then due date.

   ONE copy for the server (module.exports) and the CRM page (tools/patch_BIDFULL.py pastes it → window._gcBidFitCore).
     DEFAULTS · clean(doc) · roleOf(bid) · score(bid, ctx) · route(bid, ctx) · typesOf(text, prof) · bizDays(ms, due)
   bid: { source, url, value, valueText, trades:[], csi:[], state, miles, due (Central wall), gc, owner, text, title,
          bidRole, bidBondPct, ppBond, prevailingWage }
   ctx: { now, profile (the gc_kv doc), history: [{ gc, status: Won|Lost|Submitted, kind, text, trades }],
          invoices: [{ customer, dueDate, paidDate }], licenses: [{ state }] }
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : NaN; const t = s(v).replace(/[$,\s]/g, ''); return /^\d+(\.\d+)?$/.test(t) ? +t : NaN; }
function money(n){ n = +n; if (!isFinite(n)) return ''; if (n >= 1e6) return '$' + (Math.round(n / 1e5) / 10) + 'M'; if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'k'; return '$' + Math.round(n); }
function normCo(v){ return low(v).replace(/&/g, ' and ').replace(/\b(inc|llc|l\.l\.c|co|corp|corporation|company|ltd|lp|pllc|the|group|contractors?|construction|constructors?|builders?|general)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }

/* ── job types: the keyword detection (invite text, scope, agency name) ── */
const TYPES = [
  ['Head Start', /\bhead ?start\b|\bearly head ?start\b/i],
  ['Schools', /\b(schools?|elementary|middle school|high school|academy|campus|universit(y|ies)|college|k-?12|school district|isd)\b/i],
  ['Athletics / sports', /\b(athletics?|sports?|gym(nasium)?s?|field ?house|stadium|ball ?fields?|baseball|softball|football|soccer|locker rooms?|courts?|tennis|natatorium|rec(reation)? (center|centre)|press ?box|bleachers?|concession stand)\b/i],
  ['Hunting / outdoor', /\b(hunting|hunt(ing)? lodge|lodges?|wildlife management areas?|\bwma\b|outfitters?|shooting (range|sports)|gun range|archery|duck (camp|club|blind)|deer camp|wildlife (and|&) fisheries|game (and|&) fish|twra|mdwfp|agfc|ldwf|fish hatchery|wildlife)\b/i],
  ['Parks / recreation', /\b(parks?( and| &) rec(reation)?|parks? department|park pavilions?|pavilions?|playgrounds?|trails?|greenway|boat ramps?|campgrounds?|state parks?|splash pad|picnic)\b|\bpark\b(?! (ave|avenue|rd|road|st|street|dr|drive|place|pl|blvd|way|ln|lane)\b)/i],
  ['Government / public', /\b(city of|town of|village of|county|parish|state of|department of|public works|municipal|federal|government|authority|agency|fire station|police|library|courthouse|city hall|housing authority)\b/i],
  ['Restoration / abatement', /\b(restoration|abatement|asbestos|lead[- ]based paint|mold|remediation|hazardous materials?|fire damage|water damage|storm damage|insurance claim)\b/i],
  ['Commercial / retail / office', /\b(commercial|retail|store|shopping|office|bank|credit union|restaurant|hotel|tenant (finish|improvement)|medical office|clinic|dealership)\b/i],
  ['Medical', /\b(medical|hospital|health ?care|surgery center|dental|veterinary)\b/i], ['Church', /\b(church|chapel|ministr(y|ies)|worship)\b/i],
  ['Multi-family', /\b(apartments?|multi-?family|condo(minium)?s?|town ?homes?|town ?houses?|duplex(es)?|quadplex(es)?|fourplex(es)?|quads|senior living|senior housing|student housing|lihtc|low[- ]income housing( tax credit)?|affordable housing|housing authority|mha|\d+[- ]units?|dwelling units?)\b/i], ['Industrial', /\b(warehouse|industrial|plant|manufacturing|distribution center|hangar)\b/i]
];
const TYPE_NAMES = TYPES.map(t => t[0]);
function typeRe(name, prof){
  const b = TYPES.find(t => low(t[0]) === low(name)); if (b) return b[1];
  const c = arr(prof && prof.typeWords && prof.typeWords[name]).concat(low(name).split(/[^a-z0-9]+/).filter(w => w.length > 3));
  const w = c.map(x => low(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean); return w.length ? new RegExp('\\b(' + w.join('|') + ')\\b', 'i') : null;
}
function typesOf(text, prof){ const t = s(text); const names = TYPE_NAMES.concat(arr(prof && prof.preferTypes), arr(prof && prof.avoidTypes)); const out = [];
  names.forEach(n => { if (out.indexOf(n) >= 0) return; const re = typeRe(n, prof); if (re && re.test(t)) out.push(n); });
  if (out.indexOf('Head Start') >= 0) { const i = out.indexOf('Schools'); if (i >= 0 && !/\b(elementary|middle|high) school\b|school district/i.test(t)) out.splice(i, 1); }   /* a Head Start center is not "Schools" */
  return out; }

/* ── the profile ── */
const OUR_TRADES = ['Roofing', 'Restoration', 'Asbestos abatement', 'Lead paint abatement', 'Mold remediation', 'Demolition', 'General construction / renovation'];
const W0 = { size: 'normal', trades: 'normal', distance: 'normal', gc: 'normal', wins: 'normal', time: 'normal', reqs: 'normal', type: 'normal' };
const DEFAULTS = {
  sub: { maxMiles: 100, states: ['TN', 'MS', 'AR'], bondCapacity: 2000000, preferTypes: ['Commercial / retail / office', 'Restoration / abatement', 'Athletics / sports', 'Hunting / outdoor', 'Parks / recreation', 'Multi-family'],
    avoidTypes: ['Head Start'], ourTrades: OUR_TRADES.slice(), bcMin: 80000, sizeTarget: 80000, minDays: 5, preferGcs: [], avoidGcs: [], weights: Object.assign({}, W0), typeWords: {} },
  prime: { maxMiles: 150, states: ['TN', 'MS', 'AR'], bondCapacity: 2000000, preferTypes: ['Schools', 'Head Start', 'Government / public', 'Commercial / retail / office', 'Restoration / abatement', 'Athletics / sports', 'Hunting / outdoor', 'Parks / recreation', 'Multi-family'],
    avoidTypes: [], ourTrades: OUR_TRADES.slice(), bcMin: 0, sizeTarget: 150000, minDays: 5, preferGcs: [], avoidGcs: [], weights: Object.assign({}, W0), typeWords: {} }
};
const LEVEL = { low: 0.5, normal: 1, high: 2 };
function strs(v, n){ const seen = {}; return arr(v).map(x => s(x).slice(0, 80)).filter(x => { const k = low(x); if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, n || 60); }
function cleanOne(p, d){
  p = p && typeof p === 'object' ? p : {}; const o = {};
  const n = (k, lo, hi) => { const v = num(p[k]); o[k] = isFinite(v) && v >= lo && v <= hi ? v : d[k]; };
  n('maxMiles', 1, 3000); n('bondCapacity', 0, 1e10); n('bcMin', 0, 1e9); n('sizeTarget', 0, 1e9); n('minDays', 0, 60); o.minDays = Math.round(o.minDays);
  o.states = Array.isArray(p.states) ? strs(p.states, 60).map(x => x.toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x)) : d.states.slice();
  ['preferTypes', 'avoidTypes', 'ourTrades', 'preferGcs', 'avoidGcs'].forEach(k => { o[k] = Array.isArray(p[k]) ? strs(p[k]) : d[k].slice(); });
  o.weights = {}; Object.keys(W0).forEach(k => { const w = low(p.weights && p.weights[k]); o.weights[k] = LEVEL[w] ? w : 'normal'; });
  o.typeWords = {}; if (p.typeWords && typeof p.typeWords === 'object') Object.keys(p.typeWords).slice(0, 40).forEach(k => { o.typeWords[s(k).slice(0, 80)] = strs(p.typeWords[k], 20); });
  return o;
}
function clean(doc){ doc = doc && typeof doc === 'object' ? doc : {}; return { v: 1, sub: cleanOne(doc.sub, DEFAULTS.sub), prime: cleanOne(doc.prime, DEFAULTS.prime), updatedAt: s(doc.updatedAt), by: s(doc.by) }; }

/* ── which profile scores a bid ── */
const GC_PLATFORM = /buildingconnected|planhub|constructconnect|isqft|smartbid|procore|pipelinesuite|bidmail|plan ?room/i;
const AGENCY_PORTAL = /bonfire|ion ?wave|ionwave|opengov|central ?bidding|centralbidding|demandstar|bidnet|periscope|bidsync|vendorregistry|govspend|sam\.gov|public ?purchase|negometrix|jaggaer|government/i;
function roleOf(bid){
  bid = bid || {}; const src = [bid.source, bid.url, bid.platform].join(' ');
  if (GC_PLATFORM.test(src)) return { as: 'sub', why: 'GC platform (' + (s(bid.source) || 'link') + ')' };
  if (AGENCY_PORTAL.test(src)) return { as: 'prime', why: 'agency / owner solicitation (' + (s(bid.source) || 'portal') + ')' };
  if (/^(sub|prime)$/.test(low(bid.bidRole))) return { as: low(bid.bidRole), why: 'the lead says ' + low(bid.bidRole) };
  if (s(bid.gc)) return { as: 'sub', why: 'a GC on the invite (' + s(bid.gc).slice(0, 60) + ')' };
  if (/\b(city|county|parish|state|school|district|authority|department|agency|university|college|board of)\b/i.test(s(bid.owner))) return { as: 'prime', why: 'agency / owner solicitation (' + s(bid.owner).slice(0, 60) + ')' };
  return { as: 'sub', unsure: true, why: 'role unsure' };
}

function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
/* whole work days (Mon–Fri) between today and the due day, neither counted */
function bizDays(fromMs, due){
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(due)); if (!d) return null;
  const a = centralDay(fromMs).split('-').map(Number), A = Date.UTC(a[0], a[1] - 1, a[2]), B = Date.UTC(+d[1], +d[2] - 1, +d[3]);
  let n = 0; for (let t = A + 864e5; t < B; t += 864e5) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
const CSI = { '02': 'demolition', '03': 'concrete', '04': 'masonry', '05': 'metals steel', '06': 'wood carpentry framing millwork', '07': 'roofing roof waterproofing insulation sheet metal siding membrane flashing',
  '08': 'doors windows storefront glazing', '09': 'finishes drywall paint flooring ceilings tile', '10': 'specialties', '11': 'equipment', '12': 'furnishings', '13': 'special construction', '21': 'fire suppression sprinkler',
  '22': 'plumbing', '23': 'hvac mechanical', '26': 'electrical', '27': 'communications', '28': 'security', '31': 'earthwork sitework', '32': 'paving landscaping site', '33': 'utilities' };
const STEM = w => w.replace(/(ing|ers|er|s)$/, '');
const SKIP = /^(division|section|package|work|scope|thermal|moisture|protection|and|the|with|trade|general|construction|renovation|other|sheet|metal)$/;
function tradeWords(list){
  const out = {};
  arr(list).forEach(t => { t = low(t); const d = /\b(?:div(?:ision)?\.?\s*)?(\d{2})(?:\s?\d{2}\s?\d{2})?\b/.exec(t); if (d && CSI[d[1]]) CSI[d[1]].split(' ').forEach(w => { if (!SKIP.test(w)) out[STEM(w)] = 1; });
    t.replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(w => w.length > 3 && !SKIP.test(w)).forEach(w => { out[STEM(w)] = 1; }); });
  return out;
}
function R(k, w, v, text, extra){ return Object.assign({ k, w, v: v == null ? null : Math.max(0, Math.min(1, v)), ok: v == null ? null : v >= 0.5, text }, extra || {}); }

function score(bid, ctx){
  bid = bid || {}; ctx = ctx || {};
  const doc = clean(ctx.profile), role = roleOf(bid), P = doc[role.as], now = ctx.now != null ? +ctx.now : Date.now(), out = [];
  const wt = (k, base) => base * (LEVEL[P.weights[k]] || 1);
  const hist = arr(ctx.history).filter(h => h && /^(won|lost|submitted)$/i.test(s(h.status)));
  const won = hist.filter(h => /^won$/i.test(h.status)), decided = hist.filter(h => /^(won|lost)$/i.test(h.status));
  /* 1 size */
  const val = num(bid.value), tgt = role.as === 'sub' ? (P.bcMin || P.sizeTarget) : P.sizeTarget;
  if (!(isFinite(val) && val > 0)) out.push(R('size', wt('size', 20), null, 'Size unknown — check (no value in the invite)'));
  else if (!tgt || val >= tgt) out.push(R('size', wt('size', 20), 1, 'Size ' + money(val) + (tgt ? ' ≥ ' + money(tgt) : '')));
  else out.push(R('size', wt('size', 20), role.as === 'prime' ? Math.max(0.3, val / tgt) : 0, 'Size ' + money(val) + ' < ' + money(tgt) + (role.as === 'prime' ? ' target (we will still bid it)' : '')));
  /* 2 trades */
  const asked = arr(bid.trades).concat(arr(bid.csi)).filter((x, i, a) => x && a.findIndex(y => low(y) === low(x)) === i), ours = P.ourTrades;
  if (!asked.length) out.push(R('trades', wt('trades', 15), null, 'Trades unknown — the invite names none'));
  else if (!ours.length) out.push(R('trades', wt('trades', 15), null, 'Our trades unknown — none in the profile'));
  else { const Wd = tradeWords(ours), hit = asked.filter(t => Object.keys(tradeWords([t])).some(w => Wd[w]));
    out.push(R('trades', wt('trades', 15), hit.length ? 1 : 0, hit.length ? 'Trades match: ' + hit.slice(0, 4).join(', ') : 'Trades we do not do: ' + asked.slice(0, 4).join(', '))); }
  /* 3 distance */
  const st = s(bid.state).toUpperCase(), mi = num(bid.miles), inSt = /^[A-Z]{2}$/.test(st) ? P.states.indexOf(st) >= 0 : null;
  if (inSt === false) out.push(R('distance', wt('distance', 15), 0, 'Outside ' + P.states.join('/') + ': ' + st));
  else if (isFinite(mi)) out.push(R('distance', wt('distance', 15), mi <= P.maxMiles ? 1 : 0, Math.round(mi) + ' mi from the office' + (mi <= P.maxMiles ? ' (within ' : ' (past ') + P.maxMiles + ' mi)'));
  else if (inSt) out.push(R('distance', wt('distance', 15), 1, 'In ' + st + ' (miles unknown — address not found)'));
  else out.push(R('distance', wt('distance', 15), null, 'Distance unknown — no job-site address / state'));
  /* 4 GC history (+ paid on time) */
  const gk = normCo(bid.gc); let avoidGc = false;
  if (!gk) out.push(R('gc', wt('gc', 10), null, role.as === 'prime' ? 'No GC (bidding to the owner)' : 'GC unknown'));
  else if (P.avoidGcs.some(g => normCo(g) === gk)) { avoidGc = true; out.push(R('gc', wt('gc', 10), 0, s(bid.gc) + ' — on avoid list')); }
  else {
    const pref = P.preferGcs.some(g => normCo(g) === gk);
    const mine = hist.filter(h => normCo(h.gc) === gk), w = mine.filter(h => /^won$/i.test(h.status)).length, l = mine.filter(h => /^lost$/i.test(h.status)).length;
    const inv = arr(ctx.invoices).filter(x => x && normCo(x.customer) === gk && s(x.dueDate));
    const late = inv.filter(x => { const pd = s(x.paidDate) || centralDay(now); return pd.slice(0, 10) > s(x.dueDate).slice(0, 10); }).length;
    const parts = []; let v = null;
    if (pref) { v = 1; parts.push('preferred GC'); }
    if (w || l) { v = v == null ? (w ? 1 : 0) : (v + (w ? 1 : 0)) / 2; parts.push(w + ' won, ' + l + ' lost with ' + s(bid.gc)); }
    else if (mine.length) parts.push(mine.length + ' bid(s) with ' + s(bid.gc) + ', no result yet');
    if (inv.length) { const pv = late ? 0 : 1; v = v == null ? pv : (v + pv) / 2; parts.push(late ? 'paid late ' + late + ' of ' + inv.length + ' invoices' : 'paid on time (' + inv.length + ' invoices)'); }
    out.push(R('gc', wt('gc', 10), v, parts.length ? parts.join(' · ') : 'GC history unknown — first bid with ' + s(bid.gc)));
  }
  /* 5 win history */
  const tys = typesOf([bid.title, bid.owner, bid.text].join(' '), P), ty = tys[0] || '';
  const sameT = ty ? decided.filter(h => typesOf([h.kind, h.text].join(' '), P).indexOf(ty) >= 0) : [];
  const wr = (list, lbl) => { const r = list.filter(h => /^won$/i.test(h.status)).length / list.length; return R('wins', wt('wins', 10), r >= 0.25 ? 1 : r / 0.25, lbl + Math.round(r * 100) + '% of ' + list.length); };
  if (sameT.length >= 3) out.push(wr(sameT, 'Win rate on ' + ty + ' bids: '));
  else if (decided.length >= 3) out.push(wr(decided, 'Overall win rate: '));
  else out.push(R('wins', wt('wins', 10), null, 'Win history unknown — fewer than 3 decided bids on record'));
  /* 6 time to bid */
  const bd = bizDays(now, bid.due);
  out.push(bd == null ? R('time', wt('time', 10), null, 'Time to bid unknown — no due date') : R('time', wt('time', 10), bd >= P.minDays ? 1 : 0, bd + ' business day' + (bd === 1 ? '' : 's') + ' to bid' + (bd >= P.minDays ? ' (≥ ' : ' (< ') + P.minDays + ')'));
  /* 7 requirements we can meet */
  const sub = [], subT = [];
  const lic = arr(ctx.licenses).map(x => s(x && x.state).toUpperCase()).filter(Boolean);
  if (/^[A-Z]{2}$/.test(st) && lic.length) { const ok = lic.indexOf(st) >= 0; sub.push(ok ? 1 : 0); subT.push((ok ? '✓ License held for ' : '✗ No license on file for ') + st); }
  else subT.push('? License for ' + (st || 'the job state') + ' unknown');
  if (isFinite(num(bid.bidBondPct)) || bid.ppBond) {
    if (!(P.bondCapacity > 0)) subT.push('? Bond required — check bonding (no capacity in the profile)');
    else if (!isFinite(val)) subT.push('? Bond required — check bonding (job value unknown)');
    else if (val > P.bondCapacity) { sub.push(0); subT.push('✗ needs bond over capacity (' + money(P.bondCapacity) + ')'); }
    else { sub.push(1); subT.push('✓ Bond within capacity (' + money(P.bondCapacity) + ')'); }
  }
  if (bid.prevailingWage) subT.push('? Prevailing wage / Davis-Bacon — certified payroll needed');
  out.push(R('reqs', wt('reqs', 10), sub.length ? sub.reduce((a, b) => a + b, 0) / sub.length : null, subT.join(' · ')));
  /* 8 job type */
  let avoidType = '';
  const av = tys.filter(t => P.avoidTypes.some(x => low(x) === low(t))), pf = tys.filter(t => P.preferTypes.some(x => low(x) === low(t)));
  const doneB = ty ? won.filter(h => typesOf([h.kind, h.text].join(' '), P).indexOf(ty) >= 0).length : 0;
  if (av.length) { avoidType = av[0]; const other = doc[role.as === 'sub' ? 'prime' : 'sub'];
    const asPrime = role.as === 'sub' && other.preferTypes.some(x => low(x) === low(av[0]));
    out.push(R('type', wt('type', 10), 0, av[0] + (asPrime ? ' — we take these as prime, not sub' : ' — on the avoid-as-' + role.as + ' list'))); }
  else if (pf.length) out.push(R('type', wt('type', 10), 1, 'Preferred type: ' + pf.join(', ') + (doneB ? ' · won ' + doneB + ' before' : '')));
  else if (tys.length) out.push(R('type', wt('type', 10), null, tys.join(', ') + ' — neutral', { neutral: true }));
  else out.push(R('type', wt('type', 10), null, 'Job type unknown'));
  const known = out.filter(r => r.v != null), wsum = known.reduce((a, r) => a + r.w, 0);
  let sc = wsum ? Math.round(100 * known.reduce((a, r) => a + r.w * r.v, 0) / wsum) : null;
  if (avoidGc) sc = 0; else if (avoidType && sc != null) sc = Math.min(sc, 25);
  return { score: sc, as: role.as, roleUnsure: !!role.unsure, roleWhy: role.why, label: 'Scored as ' + role.as + (role.unsure ? ' (role unsure)' : ''),
    reasons: out, unknown: out.filter(r => r.v == null && !r.neutral).map(r => r.k), avoidGc, avoidType, types: tys, at: new Date(now).toISOString() };
}

/* the CRM's own records → ctx (the SAME mapping on the server and the page, so both scores match) */
const ST_NAMES = { tennessee: 'TN', mississippi: 'MS', arkansas: 'AR', alabama: 'AL', kentucky: 'KY', missouri: 'MO', louisiana: 'LA', georgia: 'GA', texas: 'TX' };
function stOf(t){ t = s(t); const m = /\b(TN|MS|AR|AL|KY|MO|LA|GA|TX|OK|FL|NC|SC|VA|IL|IN|OH)\b/.exec(t); if (m) return m[1]; const n = Object.keys(ST_NAMES).find(k => low(t).indexOf(k) >= 0); return n ? ST_NAMES[n] : ''; }
function bidStatus(l){ const b = s(l.bidStatus); if (/^won$/i.test(b) || /^won$/i.test(s(l.stage))) return 'Won'; if (/^lost$/i.test(b) || /^lost$/i.test(s(l.stage))) return 'Lost'; if (/^submitted$/i.test(b) || s(l.submittedAt)) return 'Submitted'; return ''; }
function ctxFrom(o){
  o = o || {};
  const history = arr(o.leads).filter(l => l && !l.deleted && bidStatus(l)).map(l => ({ gc: s(l.dueToCompany || l.gc), status: bidStatus(l), kind: [l.leadKind, l.type].map(s).join(' '), text: [l.name, l.title, l.scope, l.owner].map(s).join(' '), trades: arr(l.trades) }));
  const invoices = arr(o.invoices).filter(x => x && !x.deleted && !x.void).map(x => ({ customer: s(x.client || x.customer || x.customerName || x.clientName || x.billTo), dueDate: s(x.dueDate || x.due).slice(0, 10), paidDate: s(x.paidDate || x.paidAt || x.datePaid).slice(0, 10) })).filter(x => x.customer && /^\d{4}-\d{2}-\d{2}$/.test(x.dueDate));
  const comp = o.compliance && typeof o.compliance === 'object' ? arr(o.compliance.items) : arr(o.compliance);
  const licenses = comp.filter(x => x && !x.deleted && /license/i.test(s(x.type)) && !/business/i.test(s(x.type))).map(x => ({ state: stOf([x.number, x.issuer, x.note].join(' ')), expires: s(x.expires) }))
    .filter(x => x.state && !(x.expires && x.expires < centralDay(o.now != null ? o.now : Date.now())));
  return { now: o.now, profile: o.profile, history, invoices, licenses };
}
function isBC(bid){ return /buildingconnected/i.test(s(bid && bid.source)) || /buildingconnected\.com/i.test(s(bid && bid.url)); }
function route(bid, ctx){
  const P = clean(ctx && ctx.profile).sub, val = num(bid && bid.value);
  if (!isBC(bid)) return { show: true, why: '' };
  if (!isFinite(val) || val <= 0) return { show: true, sizeUnknown: true, why: 'size unknown — check' };
  if (P.bcMin > 0 && val < P.bcMin) return { show: false, why: 'Not a fit (BuildingConnected under ' + money(P.bcMin) + ': ' + money(val) + ')' };
  return { show: true, why: '' };
}

const API = { ctxFrom, bidStatus, DEFAULTS, TYPE_NAMES, OUR_TRADES, LEVEL, KEY: 'gc_bid_fit_profile', clean, roleOf, score, route, typesOf, bizDays, tradeWords, normCo, money, isBC };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root._gcBidFitCore = API;
})(typeof window !== 'undefined' ? window : this);
