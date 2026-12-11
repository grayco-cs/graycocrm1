/* ============================================================================
   GrayCo — SUB GROUPS: the rules (pure, no I/O).   netlify/functions/_lib/subgroups-core.js   (patch SUBGROUPS2)

   Owner 12/11: "I do want to eventually be auto inviting subs to jobs from the portal, but for now let's make sure we have the right subs
   and make the right groups for it". Then: "build auto-invite now but DEFAULT OFF, with a switch staff (Admin only) can turn on".

   ONE sub = a CRM Subs record and/or a bid-site account, joined by the existing link logic (sub-match.js — the caller does the join).
   Each sub is described by:
     trades     master trade ids (/trades-core.js canon) — what the sub typed is never rewritten; staff-confirmed fixes ride on top
     kinds      residential · multifamily · commercial · industrial · insurance  ([] = not on file → it still matches, flagged)
     area       { states, areaIds, zip, any }  (serviceAreas / typed service area / home state / home ZIP)
     status     approved · pending · dnu · archived
     papers     { w9, coi, coiExp, licMissing:[trade ids] }
     prefCom / prefRes   ⭐ Commercial preferred / 🏠 Residential preferred (_lib/subfav.js)
   A GROUP is a saved filter (auto-maintained: its members are worked out every time from the rule, never a frozen list):
     rule = { trade, kinds[], states[], areas[], radiusMi?, center?, preferredOnly?, papersOk?, excludeDoNotUse: true }
   matchSub(rule, sub)  → { ok, why[] }      who is IN a group (approved, the trade, a kind, the area, ⭐/🏠, papers; ⛔ never)
   jobFits(rule, job)   → { ok, why[] }      does a group fit a bid job (its trades, its kind — insurance counts as residential —, its place)
   autoPlan(...)        → who an auto-invite WOULD invite (only when the Admin switch is on; nothing here sends anything)
   ========================================================================== */
'use strict';
const TC = require('../../../trades-core.js');
const SM = require('../../../sub-match.js');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function uniq(a){ return a.filter(function(x, i){ return x !== '' && x != null && a.indexOf(x) === i; }); }

/* ── kinds of work ── */
const KINDS = ['residential', 'multifamily', 'commercial', 'industrial', 'insurance'];
const KIND_LABEL = { residential: 'Residential', multifamily: 'Multi-family', commercial: 'Commercial', industrial: 'Industrial', insurance: 'Insurance / restoration' };
/* the kinds a bid job IS (bidkinds.js: insurance jobs are residential bids) */
function jobKinds(job){
  const t = low(job && job.projectType).replace(/[^a-z]/g, '');
  if (t === 'insurance' || t === 'restoration') return ['insurance', 'residential'];
  if (t === 'residential') return ['residential'];
  if (t === 'multifamily') return ['multifamily'];
  if (t === 'industrial') return ['industrial'];
  return ['commercial'];
}
function isResidentialJob(job){ return jobKinds(job).indexOf('residential') > -1; }
/* the kinds a sub does: the profile's work types, the "Insurance claims" / Residential / Commercial / Multifamily service tags,
   staff-confirmed fixes; typed words on a CRM record (tags, category) as a fallback */
function subKinds(prof, rec, fix){
  const out = [];
  const add = function(k){ if (KINDS.indexOf(k) > -1 && out.indexOf(k) < 0) out.push(k); };
  if (fix && Array.isArray(fix.kinds)) { fix.kinds.forEach(add); return KINDS.filter(function(k){ return out.indexOf(k) > -1; }); }
  arr(prof && prof.workTypes).map(low).forEach(function(k){ add(k === 'government' ? 'commercial' : k); });
  const words = arr(prof && prof.services).concat(arr(rec && rec.tags), arr(rec && rec.services), [s(rec && rec.workTypes)], arr(rec && rec.workTypes),
    arr(rec && rec.trades), [s(rec && rec.trade)], arr(prof && prof.trades)).filter(function(x){ return typeof x === 'string'; }).map(low).join(' | ');   /* "Painting, insurance claims" typed as a trade = insurance work */
  if (/insurance|restoration|storm|claims?\b/.test(words)) add('insurance');
  if (/\bresidential\b/.test(words)) add('residential');
  if (/multi-?\s?family|apartments?/.test(words)) add('multifamily');
  if (/\bcommercial\b/.test(words)) add('commercial');
  if (/\bindustrial\b/.test(words)) add('industrial');
  return KINDS.filter(function(k){ return out.indexOf(k) > -1; });
}
/* a rule kind ↔ a sub's kinds: 'insurance' work is open to a residential sub too (insurance jobs are residential bids) */
function kindHit(ruleKinds, subK){
  if (!ruleKinds.length) return true;
  if (!subK.length) return true;   /* not on file: still a member (the cleanup list asks for it) */
  return ruleKinds.some(function(k){ return subK.indexOf(k) > -1 || (k === 'insurance' && subK.indexOf('residential') > -1) || (k === 'residential' && subK.indexOf('insurance') > -1); });
}

/* ── trades ── */
const FAMILY = { 'plumbing-new': 'plumbing' };
function fam(id){ return FAMILY[id] || id; }
/* typed trades → { ids, labels, unknown, messy:[typed values holding several trades / a review alias], typed } */
const GENERIC = /^(sub|subs|subcontractor|subcontractors|vendor|vendors|other|contractor|trade|trades|n a|na|none)$/;
function normTrades(typed, vocab){
  /* a bare category word ("Sub", "Subcontractor", "Vendor") is not a trade answer at all — ignored, never "messy" */
  const list = TC.split(typed).filter(function(v){ return !GENERIC.test(TC.norm(v)); });
  const c = TC.canon(list, vocab);
  const messy = [];
  arr(typed).concat(typeof typed === 'string' ? [typed] : []).forEach(function(v){
    if (typeof v !== 'string' || GENERIC.test(TC.norm(v))) return;
    const parts = TC.split(v).filter(function(x){ return !GENERIC.test(TC.norm(x)); });
    if (parts.length > 1 || (/\band\b|&/.test(low(v)) && TC.canon([v], vocab).ids.length > 1)) messy.push(s(v));   /* "Masonry, Concrete" — several trades in one box */
  });
  c.items.forEach(function(it){ if (it.review && it.ids.length && messy.indexOf(it.typed) < 0) messy.push(it.typed); });   /* an alias the owner asked to check ("Roofing" → which roofing?) */
  const unknown = c.items.filter(function(it){ return !it.ids.length && (it.status === 'unknown' || it.review) && !arr(it.services).length; }).map(function(it){ return it.typed; });
  const ids = uniq(c.ids.map(fam));
  return { ids: ids, labels: ids.map(function(id){ return TC.label(id, 'en', vocab) || id; }), unknown: uniq(unknown), messy: messy, typed: list, services: c.services };
}
function tradeLabel(id, vocab){ return TC.label(fam(id), 'en', vocab) || TC.label(id, 'en', vocab) || s(id); }
/* a job's trades → master ids */
function jobTradeIds(job, vocab){
  const ts = job && (job.tradesSought || job.trades);
  const raw = Array.isArray(ts) ? ts.map(function(x){ return x && typeof x === 'object' ? s(x.trade || x.name) : s(x); }) : TC.split(s(ts));
  return uniq(TC.canon(raw, vocab).ids.map(fam));
}

/* ── places ── */
const STATES = { tn: 'Tennessee', ms: 'Mississippi', ar: 'Arkansas' };
function stateOf(v){ const t = low(v).replace(/[^a-z]/g, ''); return { tn: 'tn', tennessee: 'tn', ms: 'ms', mississippi: 'ms', ar: 'ar', arkansas: 'ar' }[t] || (t.length === 2 ? t : ''); }
function zipOf(){ for (let i = 0; i < arguments.length; i++) { const m = /\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/.exec(s(arguments[i])); if (m) return m[1]; } return ''; }
/* approximate ZIP-prefix centres (3-digit) for TN / MS / AR — enough for "within N miles of the job" at county scale */
const ZIP3 = { '370': [36.0, -86.8], '371': [36.3, -87.3], '372': [36.16, -86.78], '373': [35.4, -85.2], '374': [35.05, -85.3], '375': [35.15, -89.9], '376': [36.35, -82.4], '377': [36.1, -83.6], '378': [35.8, -83.9],
  '379': [35.96, -83.92], '380': [35.3, -89.6], '381': [35.12, -89.95], '382': [36.1, -88.6], '383': [35.6, -88.8], '384': [35.6, -87.0], '385': [36.15, -85.5],
  '386': [34.75, -89.85], '387': [33.4, -91.0], '388': [34.26, -88.7], '389': [33.77, -89.8], '390': [32.5, -90.1], '391': [32.3, -90.3], '392': [32.3, -90.18], '393': [32.36, -88.7],
  '394': [31.3, -89.3], '395': [30.4, -89.0], '396': [31.24, -90.45], '397': [33.5, -88.4],
  '716': [34.2, -92.0], '717': [33.6, -92.8], '718': [33.4, -94.0], '719': [34.5, -93.05], '720': [34.8, -92.2], '721': [35.1, -92.4], '722': [34.75, -92.3], '723': [35.15, -90.2],
  '724': [35.84, -90.7], '725': [35.77, -91.64], '726': [36.23, -93.1], '727': [36.06, -94.16], '728': [35.28, -93.13], '729': [35.39, -94.4] };
const ZIP3_STATE = function(z){ const n = parseInt(s(z).slice(0, 3), 10); if (n >= 370 && n <= 385) return 'tn'; if (n >= 386 && n <= 397) return 'ms'; if (n >= 716 && n <= 729) return 'ar'; return ''; };
function zipLL(z){ return ZIP3[s(z).slice(0, 3)] || null; }
function miles(a, b){
  const p = zipLL(a), q = zipLL(b); if (!p || !q) return null;
  const R = 3959, r = Math.PI / 180, dLa = (q[0] - p[0]) * r, dLo = (q[1] - p[1]) * r;
  const h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
const MEMPHIS_ZIP = '38103';
/* a sub's area: the service-area picker ids, the typed service area, a staff fix, the home state + ZIP */
function subArea(prof, rec, fix, vocab){
  const p = Object.assign({}, prof || {});
  if (!s(p.serviceArea) && s(rec && rec.serviceArea)) p.serviceArea = s(rec.serviceArea);
  const A = TC.profileAreas(p, vocab);
  let ids = A.ids.slice();
  if (fix && Array.isArray(fix.areas)) ids = uniq(ids.concat(fix.areas.map(s)));
  const any = ids.indexOf('*') > -1;
  const states = [];
  ids.forEach(function(id){ const a = TC.areaById(id, vocab); if (a && STATES[a.state] && states.indexOf(a.state) < 0) states.push(a.state); });
  if (fix && Array.isArray(fix.states)) fix.states.map(stateOf).forEach(function(x){ if (x && states.indexOf(x) < 0) states.push(x); });
  const zip = zipOf(p.businessZip, rec && rec.zip, rec && rec.address, p.businessAddress);
  const home = stateOf(p.businessState) || stateOf(rec && rec.state) || ZIP3_STATE(zip);
  if (home && STATES[home] && states.indexOf(home) < 0) states.push(home);
  const miles0 = parseInt(p.travelMiles, 10) || (A.travel && A.travel.miles) || 0;
  return { states: states, areaIds: ids.filter(function(x){ return x !== '*'; }), any: any, zip: zip, home: home, travelMiles: miles0, typed: A.typed, onFile: !!(ids.length || A.travel || A.typed.length || (fix && arr(fix.states).length)) };
}
/* does an area id (a rule's "Memphis metro" / "North MS") cover where the sub works? */
function areaCovers(ruleArea, area, vocab){
  if (area.any) return true;
  const ra = TC.areaById(ruleArea, vocab); if (!ra) return false;
  if (area.areaIds.indexOf(ruleArea) > -1) return true;
  const pl = {}; ra.places.forEach(function(x){ pl[x] = 1; });
  for (const id of area.areaIds) {
    const a = TC.areaById(id, vocab); if (!a) continue;
    if (a.places.some(function(x){ return x === 'state:' + ra.state; })) return true;   /* statewide covers it */
    if (a.places.some(function(x){ return pl[x]; })) return true;                       /* a county / city inside it */
  }
  return false;
}
/* the job's place → { state, zip, text } */
function jobPlace(job){ const J = TC.jobPlace(job || {}); const zip = zipOf(job && job.zip, job && job.address, job && job.location); return { state: J.state || ZIP3_STATE(zip), zip: zip, text: J.text }; }

/* ── papers ── */
function today10(now){ const d = new Date(now || Date.now()); return d.toISOString().slice(0, 10); }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); if (m) return m[0]; const d = Date.parse(s(v)); return isFinite(d) ? new Date(d).toISOString().slice(0, 10) : ''; }
function papersExpired(p, today){ const t = today || today10(); return !!(p && p.coiExp && ymd(p.coiExp) && ymd(p.coiExp) < t); }
/* papers OK for a trade (+ the rule's states): W-9 on file, a COI on file and not expired, a license on file for a licensed trade
   (Electrical / HVAC / new-construction Plumbing — trades-core licMissing; a license stamped for another state does not count) */
function papersOk(sub, trade, states, today){
  const p = (sub && sub.papers) || {};
  if (!p.w9 || !p.coi || papersExpired(p, today)) return false;
  const need = arr(p.licMissing).map(fam);
  if (trade && need.indexOf(fam(trade)) > -1) return false;
  const ls = arr(p.licStates).map(stateOf).filter(Boolean);
  if (trade && TC.LIC_TRADES.map(fam).indexOf(fam(trade)) > -1 && ls.length && arr(states).length && !arr(states).some(function(x){ return ls.indexOf(stateOf(x)) > -1; })) return false;
  return true;
}
function papersWhy(sub, trade, today){
  const p = (sub && sub.papers) || {}, out = [];
  if (!p.w9) out.push('no W-9'); if (!p.coi) out.push('no COI'); else if (papersExpired(p, today)) out.push('COI expired ' + ymd(p.coiExp));
  if (trade && arr(p.licMissing).map(fam).indexOf(fam(trade)) > -1) out.push('no license');
  return out;
}

/* ── the rule ── */
function cleanRule(r, vocab){
  r = r && typeof r === 'object' ? r : {};
  let trade = s(r.trade);
  if (trade && !TC.byId(trade, vocab)) { const c = TC.canon([trade], vocab).ids; trade = c.length ? c[0] : trade; }
  const kinds = uniq(arr(r.kinds).map(low).filter(function(k){ return KINDS.indexOf(k) > -1; }));
  const states = uniq(arr(r.states).map(stateOf).filter(function(x){ return !!STATES[x]; }));
  const areas = uniq(arr(r.areas).map(s).filter(function(x){ return !!TC.areaById(x, vocab); }));
  const rad = parseInt(r.radiusMi, 10);
  const pref = r.preferredOnly === true ? true : (low(r.preferredOnly) === 'commercial' || low(r.preferredOnly) === 'residential') ? low(r.preferredOnly) : false;
  const out = { trade: fam(trade), kinds: kinds, states: states, areas: areas, preferredOnly: pref, papersOk: r.papersOk === true, excludeDoNotUse: true };
  if (rad > 0) { out.radiusMi = Math.min(500, rad); out.center = /^\d{5}$/.test(s(r.center)) ? s(r.center) : ''; }
  return out;
}
function prefOf(sub, which){ return which === 'residential' ? !!sub.prefRes : !!sub.prefCom; }
/* who is in a group. ctx: { today, center (a job's ZIP for the radius) } */
function matchSub(rule0, sub, ctx){
  ctx = ctx || {};
  const rule = rule0 && rule0.excludeDoNotUse === true && Array.isArray(rule0.kinds) ? rule0 : cleanRule(rule0, ctx.vocab), why = [];
  if (!sub) return { ok: false, why: ['no sub'] };
  if (sub.status === 'dnu') return { ok: false, why: ['⛔ do not use'] };
  if (sub.status === 'archived') return { ok: false, why: ['archived'] };
  if (sub.status !== 'approved') return { ok: false, why: ['not approved'] };
  if (sub.noInvite) return { ok: false, why: ['not a sub (' + sub.noInvite + ')'] };
  if (rule.trade && arr(sub.trades).map(fam).indexOf(rule.trade) < 0) return { ok: false, why: ['not ' + rule.trade] };
  if (!kindHit(rule.kinds, arr(sub.kinds))) return { ok: false, why: ['other kinds of work'] };
  if (!arr(sub.kinds).length && rule.kinds.length) why.push('kind not on file');
  const area = sub.area || { states: [], areaIds: [], any: false };
  if (rule.states.length && !(area.any || rule.states.some(function(x){ return area.states.indexOf(x) > -1; }))) return { ok: false, why: ['outside ' + rule.states.join('/').toUpperCase()] };
  if (rule.areas.length && !rule.areas.some(function(a){ return areaCovers(a, area, ctx.vocab); })) return { ok: false, why: ['outside the area'] };
  if (rule.radiusMi) {
    const c = s(ctx.center) || rule.center || MEMPHIS_ZIP, d = miles(area.zip, c);
    if (d == null) return { ok: false, why: ['no home ZIP for the distance'] };
    if (d > rule.radiusMi) return { ok: false, why: [d + ' mi away'] };
    why.push(d + ' mi');
  }
  if (rule.preferredOnly) {
    const w = rule.preferredOnly === true ? (rule.kinds.length && rule.kinds.every(function(k){ return k === 'residential' || k === 'insurance'; }) ? 'residential' : 'commercial') : rule.preferredOnly;
    if (!prefOf(sub, w)) return { ok: false, why: ['not ' + (w === 'residential' ? '🏠' : '⭐') + ' preferred'] };
  }
  if (rule.papersOk && !papersOk(sub, rule.trade, rule.states, ctx.today)) return { ok: false, why: papersWhy(sub, rule.trade, ctx.today) };
  return { ok: true, why: why };
}
function members(rule, subs, ctx){ return arr(subs).filter(function(x){ return matchSub(rule, x, ctx).ok; }); }
/* does a group fit a bid job? its trade among the job's trades; a kind of the job (insurance → residential too); the job's place */
function jobFits(rule0, job, vocab){
  const rule = cleanRule(rule0, vocab), why = [];
  const jt = jobTradeIds(job, vocab);
  if (!rule.trade || jt.indexOf(rule.trade) < 0) return { ok: false, why: ['the job is not ' + (rule.trade || 'this trade')] };
  const jk = jobKinds(job);
  if (rule.kinds.length && !rule.kinds.some(function(k){ return jk.indexOf(k) > -1; })) return { ok: false, why: ['the job is ' + jk[0]] };
  const P = jobPlace(job);
  if (rule.states.length) { if (!P.state) return { ok: false, why: ['the job has no state'] }; if (rule.states.indexOf(P.state) < 0) return { ok: false, why: ['the job is in ' + P.state.toUpperCase()] }; }
  if (rule.areas.length) {
    const t = ' ' + P.text + ' ';
    const hit = rule.areas.some(function(id){ const a = TC.areaById(id, vocab); return a && a.places.some(function(pl){ return /^state:/.test(pl) ? P.state === pl.slice(6) : t.indexOf(' ' + pl + ' ') > -1; }); });
    if (!hit) return { ok: false, why: ['the job is outside the area'] };
  }
  if (rule.radiusMi && rule.center) { const d = miles(P.zip, rule.center); if (d == null || d > rule.radiusMi) return { ok: false, why: ['the job is outside ' + rule.radiusMi + ' mi'] }; }
  return { ok: true, why: why };
}

/* ── the default groups: trade × kind × area (only where someone is in it; the gaps are reported separately) ── */
const KIND_SETS = [{ key: 'com', kinds: ['commercial', 'multifamily', 'industrial'], label: 'Commercial' }, { key: 'res', kinds: ['residential', 'insurance'], label: 'Residential/Insurance' }];
/* the default area scheme is the three states (owner: "TN / MS / AR or Memphis metro / North MS"); Memphis metro / North MS are offered for
   groups a person makes (AREA_EXTRA) */
const AREA_SETS = [{ key: 'tn', states: ['tn'], areas: [], label: 'TN' }, { key: 'ms', states: ['ms'], areas: [], label: 'MS' }, { key: 'ar', states: ['ar'], areas: [], label: 'AR' }];
const AREA_EXTRA = [{ key: 'memphis', areas: ['memphis-metro'], states: [], label: 'Memphis metro' }, { key: 'northms', areas: ['north-ms'], states: [], label: 'North MS' }];
function autoId(trade, k, a){ return 'auto-' + s(trade).replace(/[^a-z0-9-]+/gi, '') + '-' + k + '-' + a; }
function defaultGroups(subs, vocab, today, min){
  min = min || 2;   /* a group of one is a gap, not a group (gaps() lists it) */
  const trades = {};
  arr(subs).forEach(function(x){ if (x.status === 'approved') arr(x.trades).forEach(function(t){ trades[fam(t)] = 1; }); });
  const out = [];
  Object.keys(trades).sort().forEach(function(t){
    KIND_SETS.forEach(function(K){ AREA_SETS.forEach(function(A){
      const rule = cleanRule({ trade: t, kinds: K.kinds, states: A.states, areas: A.areas }, vocab);
      const n = members(rule, subs, { vocab: vocab, today: today }).length;
      if (n < min) return;
      out.push({ id: autoId(t, K.key, A.key), name: tradeLabel(t, vocab) + ' — ' + K.label + ' — ' + A.label, rule: rule, auto: true, n: n });
    }); });
  });
  return out;
}
/* gaps: trade × kind × area with fewer than `min` eligible (approved, not ⛔, papers OK) subs */
function gaps(subs, vocab, today, min){
  min = min || 3; const out = [], trades = {};
  arr(subs).forEach(function(x){ arr(x.trades).forEach(function(t){ trades[fam(t)] = 1; }); });
  TC.TRADES.forEach(function(t){ if (!t.supply) trades[fam(t.id)] = trades[fam(t.id)] || 0; });
  Object.keys(trades).sort().forEach(function(t){
    KIND_SETS.forEach(function(K){ ['tn', 'ms', 'ar'].forEach(function(st){
      const rule = cleanRule({ trade: t, kinds: K.kinds, states: [st], papersOk: true }, vocab);
      const n = members(rule, subs, { vocab: vocab, today: today }).length;
      if (n < min) out.push({ trade: t, label: tradeLabel(t, vocab), kind: K.label, state: st.toUpperCase(), eligible: n, any: members(Object.assign({}, rule, { papersOk: false }), subs, { vocab: vocab, today: today }).length });
    }); });
  });
  return out;
}

/* ── duplicates: the same company name, phone or e-mail (the values stay with the caller — out: keys + which field) ── */
function dupes(subs){
  const by = { company: {}, phone: {}, email: {} }, parent = {};
  const find = function(k){ while (parent[k] && parent[k] !== k) k = parent[k]; return k; };
  const join = function(a, b){ a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  arr(subs).forEach(function(x){ if (!x || !x.key) return; parent[x.key] = parent[x.key] || x.key;
    const co = SM.normCo(x.company || x.name); if (co && co.length >= 3) (by.company[co] = by.company[co] || []).push(x.key);
    arr(x.phones).map(SM.phone10).filter(Boolean).forEach(function(p){ (by.phone[p] = by.phone[p] || []).push(x.key); });
    arr(x.emails).map(low).filter(Boolean).forEach(function(e){ (by.email[e] = by.email[e] || []).push(x.key); }); });
  const why = {};
  Object.keys(by).forEach(function(f){ Object.keys(by[f]).forEach(function(v){ const l = uniq(by[f][v]); if (l.length < 2) return; l.slice(1).forEach(function(k){ join(l[0], k); }); l.forEach(function(k){ (why[k] = why[k] || {})[f] = 1; }); }); });
  const groups = {};
  Object.keys(parent).forEach(function(k){ const r = find(k); (groups[r] = groups[r] || []).push(k); });
  return Object.keys(groups).map(function(r){ const keys = groups[r]; if (keys.length < 2) return null; const f = {}; keys.forEach(function(k){ Object.keys(why[k] || {}).forEach(function(x){ f[x] = 1; }); }); return { keys: keys, by: Object.keys(f).sort() }; }).filter(Boolean);
}

/* ── cleanup lists (each row: the sub's key + what is wrong + a suggestion; nothing is applied here) ── */
function cleanup(subs, o){
  o = o || {}; const today = o.today || today10(), vocab = o.vocab, guess = o.guess;
  const live = arr(subs).filter(function(x){ return x.status !== 'archived'; });
  const sug = function(x){ if (!guess) return []; const t = [x.company, x.name].concat(arr(x.tradesTyped)).join(' '); return uniq(arr(guess(t)).map(function(n){ const c = TC.canon([n], vocab).ids; return c.length ? fam(c[0]) : ''; })).slice(0, 3); };
  return {
    noTrade: live.filter(function(x){ return !arr(x.trades).length; }).map(function(x){ return { key: x.key, typed: arr(x.tradesTyped), suggest: sug(x) }; }),
    messyTrade: live.filter(function(x){ return arr(x.tradesMessy).length || arr(x.tradesUnknown).length; }).map(function(x){ return { key: x.key, messy: arr(x.tradesMessy), unknown: arr(x.tradesUnknown), now: arr(x.trades), suggest: uniq(arr(x.trades).concat(sug(x))).slice(0, 4) }; }),
    noKind: live.filter(function(x){ return !arr(x.kinds).length; }).map(function(x){ return { key: x.key }; }),
    noArea: live.filter(function(x){ return !(x.area && (x.area.onFile || x.area.states.length)); }).map(function(x){ return { key: x.key }; }),
    papers: live.filter(function(x){ return x.status !== 'dnu' && papersWhy(x, '', today).length; }).map(function(x){ return { key: x.key, why: papersWhy(x, '', today), expired: papersExpired(x.papers, today) }; }),
    dupes: dupes(live)
  };
}

/* ── auto-invite (owner 12/11: DEFAULT OFF; an Admin switches it on) ──
   settings { autoInvite: false, approval: true } · group.autoInvite (default off) · job.autoInvite 'on' | 'off' | '' (inherit)
   → { on:false, why } or { on:true, groups:[{id,name}], members:[sub], skipped:{ dnu, unapproved, papers, invited, notPreferred } }
   Eligible: approved, papers OK for the group's trade, not ⛔, not already invited. A private or residential job invites only the matching
   ⭐ Commercial / 🏠 Residential preferred subs of those groups. */
function autoPlan(o){
  o = o || {}; const set = o.settings || {}, job = o.job || {}, vocab = o.vocab, today = o.today || today10();
  if (set.autoInvite !== true) return { on: false, why: 'Auto-invite is off (company switch).' };
  const ov = low(job.autoInvite);
  if (ov === 'off') return { on: false, why: 'Auto-invite is off on this job.' };
  if (job.draft === true || /^(draft|archived|deleted|closed|won|lost|awarded)$/.test(low(job.status))) return { on: false, why: 'The job is not open on the bid site.' };
  const groups = arr(o.groups).filter(function(g){ return g && !g.archived && g.rule && (g.autoInvite === true || ov === 'on') && jobFits(g.rule, job, vocab).ok; });
  if (!groups.length) return { on: false, why: ov === 'on' ? 'No group fits this job.' : 'No group with auto-invite on fits this job.' };
  const priv = low(job.visibility) === 'private' || isResidentialJob(job), want = isResidentialJob(job) ? 'residential' : 'commercial';
  const invited = {}; arr(o.invited).forEach(function(e){ invited[low(e)] = 1; });
  const P = jobPlace(job), seen = {}, out = [], sk = { dnu: 0, unapproved: 0, papers: 0, invited: 0, notPreferred: 0 };
  groups.forEach(function(g){
    const rule = cleanRule(Object.assign({}, g.rule, { papersOk: false }), vocab);
    arr(o.subs).forEach(function(x){
      if (seen[x.key]) return;
      if (x.status === 'dnu') { if (cleanRule(rule).trade && arr(x.trades).indexOf(rule.trade) > -1) { seen[x.key] = 1; sk.dnu++; } return; }
      const m = matchSub(Object.assign({}, rule, { excludeDoNotUse: true }), Object.assign({}, x, { status: x.status === 'pending' ? 'approved' : x.status }), { vocab: vocab, today: today, center: P.zip });
      if (!m.ok) return;
      seen[x.key] = 1;
      if (x.status !== 'approved') { sk.unapproved++; return; }
      if (!papersOk(x, rule.trade, rule.states.length ? rule.states : (P.state ? [P.state] : []), today)) { sk.papers++; return; }
      if (priv && !prefOf(x, want)) { sk.notPreferred++; return; }
      if (!s(x.email) || invited[low(x.email)]) { sk.invited++; return; }
      out.push(Object.assign({ group: g.id }, x));
    });
  });
  return { on: true, private: priv, preferredGroup: priv ? want : '', groups: groups.map(function(g){ return { id: g.id, name: g.name }; }), members: out, skipped: sk };
}

module.exports = { KINDS, KIND_LABEL, STATES, ZIP3, MEMPHIS_ZIP, KIND_SETS, AREA_SETS, jobKinds, isResidentialJob, subKinds, kindHit, normTrades, tradeLabel, jobTradeIds, fam,
  stateOf, zipOf, zipLL, miles, subArea, areaCovers, jobPlace, papersOk, papersWhy, papersExpired, cleanRule, matchSub, members, jobFits, autoId, defaultGroups, gaps, dupes, cleanup, autoPlan, today10, ymd };
