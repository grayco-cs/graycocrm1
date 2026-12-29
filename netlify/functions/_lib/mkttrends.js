/* netlify/functions/_lib/mkttrends.js — patch MKTTRENDS: 📣 Marketing → 📈 Trends & timing (owner 12/13).

   1. TRENDS (Owner / Admin + the Marketing Manager): from the CRM's own leads, jobs, estimates and invoices — the SAME marketing
      leads the 📊 Dashboard counts (_lib/mktmath.js compute(): no bids, tests, merged, imported copies, LSA BAD / unmarked) — leads,
      booked estimates (a site visit / an estimate / won), won jobs and revenue by source × day of week × hour (Memphis time), by
      month, season and job type. Cost per lead / per won job only where spend exists (Marketing → Dashboard → Ad spend lines,
      advertising charges in Expenses, and Google Ads / Meta numbers when those are connected). Nothing is invented: a cell with
      no data is blank, a figure that cannot be worked out is null with the reason.
   2. SPEND SUGGESTIONS — the owner decides. Every Monday (mkt-trends-scheduled.js) at most a few suggestions, each only when the
      channel has enough data (settings: min leads / won jobs, and per window), each with its evidence, each ONE card on
      ✅ Approvals (kind mkt_spend — Owner 1 / Owner 2 only: never the office, the Marketing Manager or AUTOAPPROVE).
      The card shows exactly what changes (old → new, which days / hours). Approve:
        · Google Ads connected → the change is APPLIED through the Google Ads API on the Local Services campaign — only the two
          things the API lets us change there: the campaign budget (campaign_budget.amount_micros) and the ad schedule
          (AD_SCHEDULE campaign criteria: day + start / end hour). No bids, no job types, no service areas.
          Safety: the change may not move the budget by more than the max % (setting, default 20 %); a budget the owner's
          weekly cap does not allow (daily × 7 > cap, or no cap set) is BLOCKED; the values Google has must still be the ones
          the card showed; data-entry mode refuses (the pause would only pretend). Every change is logged (who approved, before,
          after); ↩ Undo puts the previous values back through the API (and is logged too).
        · not connected → nothing is called: the decision is recorded and the card / Trends screen show the exact steps to make
          the change by hand in Google Local Services ("Connect Google Ads to apply automatically").
      Dismiss = the card's ✕ — recorded. History of every suggestion and its outcome is kept.
   3. TIMED POSTS: the best posting times from the trends (cfg.main.trendTimes) feed the Week plan (Mon / Wed / Fri hours) and the
      Autopilot. Such posts are marked trendTimed: they ALWAYS wait on ✅ Approvals for an Owner or the Marketing Manager (never
      stage-3 autopilot, never AUTOAPPROVE, never the office alone). Approved, they post by themselves at their time (mkt-scheduled.js
      → _lib/social.js: Facebook Page, Instagram Business, Google Business Profile, TikTok) — not connected → the Ready-to-post pack.
      A post that FAILED comes back on ✅ Approvals (kind mkt_postretry): Approve = try again, ✕ = give up. A video of a customer's
      property needs that job's "customer OK'd marketing use" tick before it can be approved.
   Never messages a customer. No browser timer: the weekly job is a Netlify scheduled function. */
'use strict';
const KEY = 'gc_mkt_trends';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const DEFAULTS = { maxPct: 20, stepPct: 15, weeklyCap: 200 /* owner 12/13: $200 / week for LSA until changed in 🛡 Safety */, minLeads: 40, minWon: 8, minWindowLeads: 10, minWindowWon: 4, minWeakLeads: 12, lookbackDays: 365, minPostLeads: 60, trendTimesOn: true };   /* lookbackDays 365 = the Dashboard's 12 months, so the spend matches the leads exactly */
const JOB_TYPES = [['mitigation', 'Mitigation (water / fire / mold)', /mitigat|water|flood|fire|smoke|mold|dry ?out|restoration|emergency|sewage|leak/i],
  ['insurance', 'Insurance / storm claim', /insur|claim|adjust|storm|hail|wind|tree (fell|damage)|deductible/i],
  ['roof', 'Roofing', /roof|shingle|gutter|metal roof|tpo|flat roof/i],
  ['remodel', 'Remodel / repair', /remodel|kitchen|bath|addition|renovat|siding|window|deck|paint|floor|drywall|repair|interior|exterior/i],
  ['commercial', 'Commercial', /commerc|industr|church|office|retail|warehouse/i]];
const PAID = /Google LSA|Google Ads|Facebook\/Instagram Ads|Angi|Thumbtack|Nextdoor|Roof Ignite|TikTok|Porch|Modernize|Networx|Bark/;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function r2(x){ return Math.round(x * 100) / 100; }
function pct(a, b){ return b ? Math.round(a / b * 1000) / 10 : null; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
function money2(n){ return n == null ? '—' : '$' + (+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }   /* budgets: to the cent */
function hLabel(h){ h = ((h % 24) + 24) % 24; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
function dayRange(days){ if (!days.length) return ''; if (days.length === 7) return 'every day'; return days.length > 2 ? DAYS[days[0]] + '–' + DAYS[days[days.length - 1]] : days.map(function(d){ return DAYS[d]; }).join(' & '); }

/* ── injectable outside world (tests swap it) ── */
const D = {
  now: function(){ return Date.now(); },
  M: function(){ return require('./mkt.js'); },
  MM: function(){ return require('./mktmath.js'); },
  normSource: function(){ try { return require('./mkcalc.js').normSource; } catch (e) { return null; } },
  gads: function(){ return require('./mkt2.js')._g; },
  adsStatus: async function(){ try { return await require('./mkt2.js').adsStatus(); } catch (e) { return { google: {}, meta: {} }; } },
  keys: function(){ return require('./mktkeys.js'); },
  kvGet: function(k){ return require('../bid-inbox.js')._lib.kvGet(k); },
  kvCas: function(k, f){ return require('../bid-inbox.js')._lib.kvCas(k, f); },
  core: function(){ return require('../portal.js')._core; },
  isPaused: async function(){ try { return await require('./pause.js').isPaused({ fresh: true }); } catch (e) { return true; } },
  fetch: function(u, o){ return globalThis.fetch(u, o); },
  env: function(k){ return s(process.env[k]); }
};

/* ── time in Memphis ── */
let FMT = null;
function ctParts(ms){
  const f = FMT || (FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }));
  const o = {}; f.formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
  return { dow: DAYS.indexOf(o.weekday), hour: (+o.hour) % 24, day: o.year + '-' + o.month + '-' + o.day };
}
/* a timestamp WITH a time of day (a bare date has no hour → the hour stays blank) */
function stampOf(){
  for (let i = 0; i < arguments.length; i++) {
    const v = arguments[i];
    if (typeof v === 'number' && isFinite(v) && v > 1e11) return v;
    if (typeof v === 'string' && /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) { const t = Date.parse(v); if (isFinite(t)) return t; }
  }
  return null;
}
function jobTypeOf(x){
  const t = [x && x.projectType, x && x.leadKind, x && x.jobType, x && x.type, x && x.service, x && x.workType, x && x.category, x && x.lsaJobType, x && x.leadExtra && (x.leadExtra.jobType || x.leadExtra.service), x && x.trade, x && x.scope].map(s).join(' ');
  for (let i = 0; i < JOB_TYPES.length; i++) if (JOB_TYPES[i][2].test(t)) return JOB_TYPES[i][0];
  return t.trim() ? 'other' : 'notset';
}
function jobTypeLabel(k){ const j = JOB_TYPES.find(function(x){ return x[0] === k; }); return j ? j[1] : k === 'other' ? 'Other' : '(job type not set)'; }
function seasonOf(month){ const m = +s(month).slice(5, 7); return m === 12 || m <= 2 ? 'Winter' : m <= 5 ? 'Spring' : m <= 8 ? 'Summer' : 'Fall'; }
const BOOKED_STAGE = /site visit|inspection|appointment|estimate|proposal|negotiat|bid sent|submitted|won|sold/i;

/* ── 1. the trends ── input = { leads, projects, invs, expenses, estimates, users, spend, srcfix, now, months } */
function build(I, o){
  o = o || {};
  const MM = D.MM(), norm = I.normSource || D.normSource();
  const R = MM.compute({ leads: I.leads, projects: I.projects, invs: I.invs, expenses: I.expenses, spend: MM.withExpenseSpend(arr(I.spend), I.expenses, norm), srcfix: I.srcfix || {}, users: I.users, now: I.now, months: I.months || 12, normSource: norm });
  const leadById = {}, projById = {}, estBy = {};
  arr(I.leads).forEach(function(l){ if (l.id != null) leadById[s(l.id)] = l; });
  arr(I.projects).forEach(function(p){ if (p.id != null) projById[s(p.id)] = p; });
  arr(I.estimates).forEach(function(e){ if (e.deleted) return; [e.pid, e.projectId, e.leadId, e.jobId].forEach(function(k){ if (k) estBy[s(k)] = 1; }); });
  const rows = [];
  arr(R.marketing).forEach(function(m){
    if (!m.date || m.date < R.from) return;
    const isJob = m.kind === 'job', l = isJob ? null : leadById[m.id], p = isJob ? projById[m.id.slice(2)] : (m.jobId ? projById[m.jobId] : null);
    const x = l || p || {};
    const ts = isJob ? stampOf(p && p.createdAt, p && p.created) : stampOf(l && l.createdAt, l && l.receivedAt, l && l.inboxAt, l && l.leadExtra && l.leadExtra.receivedAt, l && l.created);
    const dow = new Date(m.date + 'T12:00:00Z').getUTCDay(), cp = ts ? ctParts(ts) : null;
    const booked = !!(m.won || (l && (BOOKED_STAGE.test(s(l.stage)) || l.estimateId || estBy[s(l.id)] || l.apptAt || l.appointmentAt || l.siteVisitAt || l.inspectionAt)) || (p && (p.estimateId || p._lastEstId || estBy[s(p.id)])));
    rows.push({ ch: m.channel, date: m.date, month: m.month, dow: cp && cp.day === m.date ? cp.dow : dow, hour: cp && cp.day === m.date ? cp.hour : null, booked: booked, won: !!m.won, rev: m.won ? +m.value || 0 : 0,
      type: jobTypeOf(Object.assign({}, p || {}, l || {})) });
  });
  return shape(rows, R, o);
}
function cell(){ return { l: 0, b: 0, w: 0, r: 0 }; }
function addTo(c, x){ c.l++; if (x.booked) c.b++; if (x.won) { c.w++; c.r += x.rev; } }
function shape(rows, R, o){
  const bySrc = {}, cube = {}, months = {}, seasons = {}, types = {}, typeSrc = {};
  let hourUnknown = 0;
  rows.forEach(function(x){
    [x.ch, 'All sources'].forEach(function(k){
      addTo(bySrc[k] = bySrc[k] || cell(), x);
      const C = cube[k] = cube[k] || { dow: DAYS.map(cell), hour: [], grid: {} };
      addTo(C.dow[x.dow], x);
      if (x.hour != null) { addTo(C.hour[x.hour] = C.hour[x.hour] || cell(), x); addTo(C.grid[x.dow + '_' + x.hour] = C.grid[x.dow + '_' + x.hour] || cell(), x); }
    });
    if (x.hour == null) hourUnknown++;
    addTo(months[x.month] = months[x.month] || cell(), x);
    addTo(seasons[seasonOf(x.month)] = seasons[seasonOf(x.month)] || cell(), x);
    addTo(types[x.type] = types[x.type] || cell(), x);
    const ts = typeSrc[x.type] = typeSrc[x.type] || {}; ts[x.ch] = (ts[x.ch] || 0) + 1;
  });
  const chRow = {}; arr(R.channels).forEach(function(c){ chRow[c.channel] = c; });
  const sources = Object.keys(bySrc).filter(function(k){ return k !== 'All sources'; }).sort(function(a, b){ return bySrc[b].l - bySrc[a].l; }).concat(['All sources']).map(function(k){
    const c = bySrc[k] || cell(), ch = k === 'All sources' ? R.totals : chRow[k] || {};
    const spend = ch.spend || 0;
    return { source: k, leads: c.l, booked: c.b, won: c.w, revenue: r2(c.r), spend: spend ? r2(spend) : null,
      cpl: spend && c.l ? r2(spend / c.l) : null, cpw: spend && c.w ? r2(spend / c.w) : null, why: spend ? (c.w ? '' : 'no won jobs yet') : 'no spend entered', paid: PAID.test(k) };
  });
  Object.keys(cube).forEach(function(k){ const C = cube[k]; C.dow.forEach(function(c){ c.r = r2(c.r); }); Object.keys(C.grid).forEach(function(g){ C.grid[g].r = r2(C.grid[g].r); }); });
  return { at: new Date(D.now()).toISOString(), from: R.from, now: R.now, n: rows.length, hourUnknown: hourUnknown, sources: sources, cube: cube,
    months: Object.keys(months).sort().map(function(m){ const c = months[m]; return { month: m, leads: c.l, booked: c.b, won: c.w, revenue: r2(c.r) }; }),
    seasons: ['Winter', 'Spring', 'Summer', 'Fall'].map(function(k){ const c = seasons[k] || cell(); return { season: k, leads: c.l, booked: c.b, won: c.w, revenue: r2(c.r) }; }),
    jobTypes: Object.keys(types).sort(function(a, b){ return types[b].l - types[a].l; }).map(function(k){ const c = types[k]; return { type: k, label: jobTypeLabel(k), leads: c.l, booked: c.b, won: c.w, revenue: r2(c.r), bySource: typeSrc[k] }; }),
    spendAny: !!(R.spend && R.spend.any), rows: o.keepRows ? rows : undefined };
}

/* ── schedule grid: 7 days × 24 hours (true = ads may show) ↔ Google ad_schedule entries ── */
function gridFrom(entries){
  const g = DAYS.map(function(){ return new Array(24).fill(false); });
  if (!entries || !entries.length) return DAYS.map(function(){ return new Array(24).fill(true); });   /* no schedule = always on */
  entries.forEach(function(e){ const d = GDAYS.indexOf(s(e.day)); if (d < 0) return; for (let h = +e.start || 0; h < (+e.end || 24); h++) g[d][h] = true; });
  return g;
}
function entriesFrom(g){
  const out = [];
  g.forEach(function(hours, d){ let h = 0; while (h < 24) { if (!hours[h]) { h++; continue; } const a = h; while (h < 24 && hours[h]) h++; out.push({ day: GDAYS[d], start: a, end: h }); } });
  return out;
}
function sameGrid(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
function schedLabel(entries){
  if (!entries || !entries.length) return 'all day, every day (no schedule)';
  const by = {}; entries.forEach(function(e){ const k = e.start + '-' + e.end; (by[k] = by[k] || []).push(GDAYS.indexOf(e.day)); });
  return Object.keys(by).map(function(k){ const p = k.split('-'), ds = by[k].sort(); return dayRange(ds) + ' ' + (p[0] === '0' && p[1] === '24' ? 'all day' : hLabel(+p[0]) + '–' + hLabel(+p[1])); }).join('; ');
}

/* ── 2. spend suggestions (pure) ── rows from build(…, {keepRows}); cur = { budgetMicros, schedule } when Google is connected */
function inLook(rows, set, nowDay){ const from = new Date(Date.parse(nowDay + 'T12:00:00Z') - set.lookbackDays * 864e5).toISOString().slice(0, 10); return rows.filter(function(x){ return x.date >= from; }); }
function suggest(rows, set, o){
  set = Object.assign({}, DEFAULTS, set || {}); o = o || {};
  const ch = o.channel || 'Google LSA', out = [], week = o.week || '';
  const R = inLook(rows || [], set, o.now || new Date(D.now()).toISOString().slice(0, 10)).filter(function(x){ return x.ch === ch && x.hour != null; });
  const L = R.length, W = R.filter(function(x){ return x.won; }).length;
  const base = { channel: ch, sample: { leads: L, won: W, days: set.lookbackDays } };
  if (L < set.minLeads || W < set.minWon) return { list: [], why: 'Not enough ' + ch + ' data yet: ' + L + ' leads with a time and ' + W + ' won jobs in the last ' + set.lookbackDays + ' days (needs ' + set.minLeads + ' leads and ' + set.minWon + ' won jobs).', sample: base.sample };
  const spend = o.spend != null ? +o.spend || 0 : null;   /* the channel's spend in the same period (LSA charges per lead → spend is split by lead count) */
  const cpw = function(nl, nw){ return spend && nw ? r2(spend * (nl / L) / nw) : null; };
  /* (a) the strongest window: contiguous days (2–5) × hours (3–5), enough leads and won jobs, won share well above lead share */
  let best = null;
  for (let d0 = 0; d0 <= 6; d0++) for (let dl = 2; dl <= 5; dl++) { if (d0 + dl - 1 > 6) continue; const ds = []; for (let i = 0; i < dl; i++) ds.push(d0 + i);
    for (let h0 = 6; h0 <= 18; h0++) for (let hl = 3; hl <= 5; hl++) { const h1 = h0 + hl; if (h1 > 22) continue;
      const inW = R.filter(function(x){ return ds.indexOf(x.dow) >= 0 && x.hour >= h0 && x.hour < h1; }), nl = inW.length, nw = inW.filter(function(x){ return x.won; }).length;
      if (nl < set.minWindowLeads || nw < set.minWindowWon) continue;
      const ls = nl / L, ws = nw / W, lift = ws / ls; if (lift < 1.25) continue;
      const score = ws - ls; if (!best || score > best.score + 1e-9) best = { ds: ds, h0: h0, h1: h1, nl: nl, nw: nw, ls: ls, ws: ws, lift: lift, score: score, rev: inW.reduce(function(a, x){ return a + x.rev; }, 0) }; } }
  if (best) {
    const step = Math.min(set.stepPct, set.maxPct), c0 = o.cur || null;
    const winTxt = dayRange(best.ds) + ', ' + hLabel(best.h0) + '–' + hLabel(best.h1);
    const sched = c0 ? (function(){ const g0 = gridFrom(c0.schedule), g1 = g0.map(function(r){ return r.slice(); }); best.ds.forEach(function(d){ for (let h = best.h0; h < best.h1; h++) g1[d][h] = true; }); return sameGrid(g0, g1) ? null : { from: c0.schedule || [], to: entriesFrom(g1) }; })() : null;
    const budget = c0 && c0.budgetMicros ? { fromMicros: c0.budgetMicros, toMicros: Math.round(c0.budgetMicros * (1 + step / 100) / 10000) * 10000, pct: step } : { fromMicros: null, toMicros: null, pct: step };
    const cw = cpw(best.nl, best.nw), co = cpw(L, W);
    out.push(Object.assign({}, base, { key: 'raise_' + best.ds.join('') + '_' + best.h0 + '_' + best.h1, kind: 'budget', week: week,
      title: 'Raise ' + (ch === 'Google LSA' ? 'LSA' : ch) + ' budget ' + step + '% and keep ads on ' + winTxt,
      line: winTxt + ' brings ' + Math.round(best.ws * 100) + '% of won ' + ch + ' jobs from ' + Math.round(best.ls * 100) + '% of the leads' + (cw != null && co != null && cw < co ? ' — the lowest cost per won job (' + money(cw) + ' vs ' + money(co) + ' overall)' : '') + '.',
      window: { days: best.ds, from: best.h0, to: best.h1 },
      evidence: { windowLeads: best.nl, windowWon: best.nw, leadShare: Math.round(best.ls * 1000) / 10, wonShare: Math.round(best.ws * 1000) / 10, lift: r2(best.lift), windowRevenue: r2(best.rev), costPerWonWindow: cw, costPerWonAll: co, spendBasis: spend ? 'LSA charges per lead, so the period\'s spend is split by lead count' : 'no spend entered — cost per job blank' },
      change: { budget: budget, schedule: sched } }));
  }
  /* (b) a weak block: many leads, not one won job (weekends, nights, early morning) → take it off the ad schedule */
  const BLOCKS = [{ k: 'nights', l: 'every night 8 PM–6 AM', has: function(x){ return x.hour >= 20 || x.hour < 6; }, cut: function(g){ g.forEach(function(r){ for (let h = 0; h < 24; h++) if (h >= 20 || h < 6) r[h] = false; }); } },
    { k: 'weekend', l: 'Saturday & Sunday', has: function(x){ return x.dow === 0 || x.dow === 6; }, cut: function(g){ g[0].fill(false); g[6].fill(false); } }];
  BLOCKS.forEach(function(b){
    const inB = R.filter(b.has), nl = inB.length, nw = inB.filter(function(x){ return x.won; }).length, mit = inB.filter(function(x){ return x.type === 'mitigation'; }).length;
    if (nl < set.minWeakLeads || nw > 0) return;
    if (mit > 0) return;   /* an emergency (mitigation) lead came in then — never suggest turning those hours off */
    const c0 = o.cur || null; let sched = null;
    if (c0) { const g0 = gridFrom(c0.schedule), g1 = g0.map(function(r){ return r.slice(); }); b.cut(g1); if (!g1.some(function(r){ return r.some(Boolean); }) || sameGrid(g0, g1)) return; sched = { from: c0.schedule || [], to: entriesFrom(g1) }; }
    out.push(Object.assign({}, base, { key: 'cut_' + b.k, kind: 'schedule', week: week, title: 'Turn ' + (ch === 'Google LSA' ? 'LSA' : ch) + ' ads off ' + b.l,
      line: b.l + ': ' + nl + ' leads (' + Math.round(nl / L * 100) + '% of them) and not one won job in ' + set.lookbackDays + ' days' + (spend ? ' — about ' + money(spend * nl / L) + ' of spend' : '') + '.',
      window: { block: b.k }, evidence: { windowLeads: nl, windowWon: 0, leadShare: Math.round(nl / L * 1000) / 10, wonShare: 0, mitigationLeads: 0, wastedSpend: spend ? r2(spend * nl / L) : null },
      change: { budget: null, schedule: sched, cut: b.k } }));
  });
  return { list: out, why: out.length ? '' : 'Enough data, but no window stands out clearly — no change suggested this week.', sample: base.sample };
}

/* the steps to do it by hand in Google Local Services (no API, or as a fallback) */
function manualSteps(sg){
  const st = ['Open ads.google.com/localservices (sign in with the GrayCo Google account) → choose the GrayCo profile.'];
  const b = sg.change && sg.change.budget, sc = sg.change && sg.change.schedule;
  if (b) st.push('Budget: tap “Budget” → change the weekly / daily budget ' + (b.fromMicros ? 'from ' + money2(b.fromMicros / 1e6) + ' to ' + money2(b.toMicros / 1e6) + ' a day' : 'up by ' + b.pct + '% (today\'s amount × ' + (1 + b.pct / 100).toFixed(2) + ')') + ' → Save.');
  if (sg.kind === 'budget' && sg.window && sg.window.days) st.push('Schedule: “Profile & budget” → “Business hours” / “Ad schedule” → make sure ads run ' + dayRange(sg.window.days) + ' ' + hLabel(sg.window.from) + '–' + hLabel(sg.window.to) + ' → Save.');
  if (sg.kind === 'schedule') st.push('Schedule: “Profile & budget” → “Ad schedule” → turn ads off ' + (sg.window.block === 'nights' ? 'from 8 PM to 6 AM on every day' : 'on Saturday and Sunday') + (sc ? ' (new schedule: ' + schedLabel(sc.to) + ')' : '') + ' → Save.');
  st.push('Back in the CRM: nothing else to do — this decision is already recorded.');
  return st;
}
function changeHtml(sg, ctx){
  ctx = ctx || {};
  const b = sg.change.budget, sc = sg.change.schedule, rows = [];
  if (b) rows.push('<tr><td><b>Daily budget</b></td><td>' + (b.fromMicros ? money2(b.fromMicros / 1e6) : '— (connect Google Ads to read it)') + '</td><td>→</td><td><b>' + (b.toMicros ? money2(b.toMicros / 1e6) : '+' + b.pct + '%') + '</b></td></tr>');
  if (sc) rows.push('<tr><td><b>Ad schedule</b></td><td>' + esc(schedLabel(sc.from)) + '</td><td>→</td><td><b>' + esc(schedLabel(sc.to)) + '</b></td></tr>');
  else if (sg.kind === 'schedule') rows.push('<tr><td><b>Ad schedule</b></td><td>— (connect Google Ads to read it)</td><td>→</td><td><b>off ' + esc(sg.window.block === 'nights' ? '8 PM–6 AM' : 'Sat & Sun') + '</b></td></tr>');
  else if (sg.window && sg.window.days) rows.push('<tr><td><b>Ad schedule</b></td><td colspan="3">already includes ' + esc(dayRange(sg.window.days) + ' ' + hLabel(sg.window.from) + '–' + hLabel(sg.window.to)) + ' — no change</td></tr>');
  const ev = sg.evidence || {};
  return '<p><b>' + esc(sg.title) + '</b></p><p>' + esc(sg.line) + '</p>' +
    '<table style="border-collapse:collapse;font-size:14px" cellpadding="4">' + rows.join('') + '</table>' +
    '<p style="color:#555;font-size:13px">Evidence: last ' + esc(sg.sample.days) + ' days, ' + esc(sg.sample.leads) + ' ' + esc(sg.channel) + ' leads with a time, ' + esc(sg.sample.won) + ' won jobs. In this window: ' + esc(ev.windowLeads) + ' leads, ' + esc(ev.windowWon) + ' won' + (ev.costPerWonWindow != null ? ', cost per won job ' + money(ev.costPerWonWindow) + ' (all hours ' + money(ev.costPerWonAll) + ')' : '') + '. ' + esc(ev.spendBasis || '') + '</p>' +
    (ctx.connected ? '<p><b>Approve = applied in Google Ads now</b> (Local Services campaign' + (ctx.campaign ? ' “' + esc(ctx.campaign) + '”' : '') + '). Max change ' + esc(ctx.maxPct) + '% · weekly cap ' + (ctx.cap ? money(ctx.cap) : 'not set — a budget raise is blocked until you set one') + ' · ↩ Undo in Marketing → 📈 Trends.</p>'
      : '<p><b>Connect Google Ads to apply automatically.</b> Until then Approve only records your decision; the steps:</p><ol>' + manualSteps(sg).map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>');
}

/* ── 3. best posting times (pure) ── */
function bestPostTimes(rows, set){
  set = Object.assign({}, DEFAULTS, set || {});
  const R = (rows || []).filter(function(x){ return x.hour != null; });
  if (R.length < set.minPostLeads) return { enough: false, why: 'Posting times stay as they are: ' + R.length + ' leads with a time (needs ' + set.minPostLeads + ').', n: R.length };
  const best = function(d){
    const day = R.filter(function(x){ return x.dow === d; }); if (day.length < 8) return null;
    let b = null; for (let h = 7; h <= 18; h++) { const n = day.filter(function(x){ return x.hour >= h && x.hour < h + 3; }).length; if (!b || n > b.n) b = { h: h, n: n }; }
    return b && b.n ? { h: b.h, n: b.n, of: day.length } : null;
  };
  const soc = {}, ev = [];
  [['mon', 1], ['wed', 3], ['fri', 5]].forEach(function(p){ const b = best(p[1]); if (b) { soc[p[0]] = ('0' + b.h).slice(-2) + ':00'; ev.push(DAYS[p[1]] + ' ' + hLabel(b.h) + '–' + hLabel(b.h + 3) + ': ' + Math.round(b.n / b.of * 100) + '% of that day\'s leads'); } });
  /* Autopilot: the three best day + hour slots, at least a day apart */
  const cand = []; for (let d = 0; d < 7; d++) { const b = best(d); if (b) cand.push({ d: d, h: b.h, n: b.n }); }
  cand.sort(function(a, b){ return b.n - a.n; });
  const times = []; cand.forEach(function(c){ if (times.length < 3 && !times.some(function(t){ return Math.abs(t.d - c.d) < 2 || Math.abs(t.d - c.d) > 5; })) times.push({ d: c.d, h: c.h, m: 0 }); });
  times.sort(function(a, b){ return a.d - b.d; });
  const days = {}; cand.forEach(function(c){ days[c.d] = c.h; });   /* patch POSTCAL: the best hour of every weekday, for the post calendar */
  return { enough: Object.keys(soc).length > 0, soc: soc, times: times.length >= 2 ? times : [], days: days, evidence: ev, n: R.length };
}

/* ── the store (gc_kv gc_mkt_trends) ── */
async function store(){ const v = await D.kvGet(KEY); return v && typeof v === 'object' ? v : {}; }
async function change(f){ return D.kvCas(KEY, function(v){ v = v && typeof v === 'object' ? v : {}; const r = f(v); return r === false ? undefined : v; }); }
function settingsOf(v){ return Object.assign({}, DEFAULTS, (v && v.settings) || {}); }
function cleanSettings(b){
  const o = {};
  if (b.maxPct != null) o.maxPct = Math.max(1, Math.min(50, Math.round(+b.maxPct || 0))) || DEFAULTS.maxPct;
  if (b.stepPct != null) o.stepPct = Math.max(1, Math.min(50, Math.round(+b.stepPct || 0))) || DEFAULTS.stepPct;
  if (b.weeklyCap !== undefined) o.weeklyCap = b.weeklyCap === '' || b.weeklyCap == null || !(+b.weeklyCap > 0) ? null : Math.round(+b.weeklyCap);
  ['minLeads', 'minWon', 'minWindowLeads', 'minWindowWon', 'minWeakLeads', 'lookbackDays', 'minPostLeads'].forEach(function(k){ if (b[k] != null && +b[k] > 0) o[k] = Math.round(+b[k]); });
  if (b.trendTimesOn != null) o.trendTimesOn = b.trendTimesOn === true;
  return o;
}

/* ── Google Ads: the Local Services campaign (budget + ad schedule only) ── */
async function gads(){
  try { await D.keys().loadEnv(); } catch (e) {}
  let G; try { G = D.gads(); } catch (e) { G = null; }
  if (!G || !G.configured()) return { ok: false, why: 'Google Ads is not set up yet (Marketing, Connect, Google LSA phone numbers).' };
  let t = {}; try { t = await G.tokens(); } catch (e) { t = {}; }
  if (!(t.google && t.google.refresh)) return { ok: false, why: 'Google Ads is not signed in yet.' };
  const cid = (D.env('GOOGLE_ADS_LSA_CUSTOMER_ID') || D.env('GOOGLE_ADS_CUSTOMER_ID')).split(',').map(function(x){ return x.replace(/\D/g, ''); }).filter(Boolean)[0] || s(((t.google.customers || []).filter(function(c){ return c && c.lsa; })[0] || (t.google.customers || [])[0] || {}).id).replace(/\D/g, '');
  if (!cid) return { ok: false, why: 'No Google Ads customer ID yet.' };
  let at; try { at = await G.access(); } catch (e) { return { ok: false, why: s(e && e.message).slice(0, 200) }; }
  return { ok: true, G: G, at: at, cid: cid };
}
async function readLsa(g){
  const rows = await g.G.query(g.at, g.cid, "SELECT campaign.id, campaign.name, campaign.status, campaign.resource_name, campaign_budget.resource_name, campaign_budget.amount_micros FROM campaign WHERE campaign.advertising_channel_type = 'LOCAL_SERVICES' AND campaign.status != 'REMOVED'");
  const c = rows.find(function(x){ return x.campaign && x.campaign.status === 'ENABLED'; }) || rows[0];
  if (!c) throw new Error('No Local Services campaign in this Google Ads account.');
  const id = s(c.campaign.id);
  const sr = await g.G.query(g.at, g.cid, "SELECT campaign_criterion.resource_name, campaign_criterion.ad_schedule.day_of_week, campaign_criterion.ad_schedule.start_hour, campaign_criterion.ad_schedule.end_hour FROM campaign_criterion WHERE campaign.id = " + id.replace(/\D/g, '') + " AND campaign_criterion.type = 'AD_SCHEDULE'");
  return { campaign: { id: id, name: s(c.campaign.name), resource: s(c.campaign.resourceName) || 'customers/' + g.cid + '/campaigns/' + id },
    budget: { resource: s(c.campaignBudget && c.campaignBudget.resourceName), micros: +(c.campaignBudget && c.campaignBudget.amountMicros) || 0 },
    schedule: sr.map(function(x){ const a = (x.campaignCriterion && x.campaignCriterion.adSchedule) || {}; return { resource: s(x.campaignCriterion.resourceName), day: s(a.dayOfWeek), start: +a.startHour || 0, end: a.endHour == null ? 24 : +a.endHour }; }) };
}
async function mutate(g, path, ops){
  const r = await D.fetch(g.G.base() + '/customers/' + g.cid + '/' + path + ':mutate', { method: 'POST', headers: g.G.headers(g.at, g.cid), body: JSON.stringify({ operations: ops }) });
  let j = null, t = ''; try { t = await r.text(); j = JSON.parse(t); } catch (e) { j = null; }
  if (!r.ok) { const e = j && (Array.isArray(j) ? j[0] && j[0].error : j.error); throw new Error('Google Ads refused: ' + s((e && e.message) || t || ('HTTP ' + r.status)).slice(0, 240)); }
  return j;
}
async function setBudget(g, cur, micros){ await mutate(g, 'campaignBudgets', [{ update: { resourceName: cur.budget.resource, amountMicros: String(micros) }, updateMask: 'amount_micros' }]); }
async function setSchedule(g, cur, entries){
  const ops = cur.schedule.map(function(e){ return { remove: e.resource }; }).filter(function(x){ return x.remove; })
    .concat(entries.map(function(e){ return { create: { campaign: cur.campaign.resource, adSchedule: { dayOfWeek: e.day, startHour: e.start, endHour: e.end, startMinute: 'ZERO', endMinute: 'ZERO' } } }; }));
  if (ops.length) await mutate(g, 'campaignCriteria', ops);
}
function plain(sched){ return arr(sched).map(function(e){ return { day: e.day, start: e.start, end: e.end }; }); }

/* the safety checks for one change → '' (ok) or why it is blocked */
function blockWhy(sg, cur, set){
  const b = sg.change.budget;
  if (b && b.toMicros) {
    if (!cur.budget.resource) return 'The campaign has no budget Google lets us change.';
    if (cur.budget.micros !== b.fromMicros) return 'The budget in Google is ' + money2(cur.budget.micros / 1e6) + ' now, not the ' + money2(b.fromMicros / 1e6) + ' this card showed — nothing was changed. Next Monday\'s suggestion uses the new amount.';
    const p = Math.abs(b.toMicros - b.fromMicros) / b.fromMicros * 100;
    if (p > set.maxPct + 0.01) return 'This would move the budget ' + Math.round(p) + '% — more than your max of ' + set.maxPct + '%.';
    if (!(set.weeklyCap > 0)) return 'Set a weekly spend cap first (Marketing → 📈 Trends → Safety) — a budget raise is blocked without one.';
    if (b.toMicros / 1e6 * 7 > set.weeklyCap) return 'The new budget (' + money2(b.toMicros / 1e6) + '/day ≈ ' + money(b.toMicros / 1e6 * 7) + '/week) is above your weekly cap of ' + money(set.weeklyCap) + '.';
  }
  if (sg.change.schedule && JSON.stringify(plain(cur.schedule)) !== JSON.stringify(plain(sg.change.schedule.from))) return 'The ad schedule in Google changed since this card was made — nothing was changed.';
  return '';
}

/* ── the weekly run: trends → snapshot, posting times → cfg.main.trendTimes, suggestions → ✅ Approvals ── */
function mondayOf(ms){ const p = ctParts(ms), d = Date.parse(p.day + 'T12:00:00Z'); return new Date(d - ((p.dow + 6) % 7) * 864e5).toISOString().slice(0, 10); }
async function loadInput(){
  const M = D.M();
  const [d, doc] = await Promise.all([M.crmData(['leads', 'projects', 'invs', 'invoices', 'expenses', 'estimates', 'users']), M.readDoc()]);
  const fix = {}; Object.keys(doc.srcfix || {}).forEach(function(k){ const r = doc.srcfix[k]; if (r && !r.del && r.key && r.channel) fix[r.key] = r.channel; });
  const seen = {}, invs = arr(d.invs).concat(arr(d.invoices)).filter(function(x){ if (!x.id || seen[x.id]) return false; seen[x.id] = 1; return true; });
  return { doc: doc, I: { leads: arr(d.leads), projects: arr(d.projects), invs: invs, expenses: arr(d.expenses), estimates: arr(d.estimates), users: arr(d.users),
    spend: Object.keys(doc.spend || {}).map(function(k){ return doc.spend[k]; }).filter(function(x){ return x && !x.del; }), srcfix: fix, now: D.MM().ctDay(D.now()), months: 12 } };
}
async function connections(){
  const st = await D.adsStatus(); let soc = {}; try { soc = await require('./soc.js').status(); } catch (e) { soc = {}; }
  return { googleAds: { configured: !!(st.google && st.google.configured), connected: !!(st.google && st.google.connected), lastSync: s(st.google && st.google.lastSync) },
    meta: { connected: !!(st.meta && st.meta.connected) }, social: { facebook: !!soc.facebook, instagram: !!soc.instagram, gbp: !!soc.gbp, tiktok: !!soc.tiktok } };
}
async function weekly(o){
  o = o || {};
  const nowMs = D.now(), week = mondayOf(nowMs);
  const v0 = await store(), set = settingsOf(v0);
  const inp = o.input || await loadInput();
  const T = build(inp.I, { keepRows: true }), rows = T.rows; delete T.rows;
  const conn = o.conn || await connections();
  const out = { week: week, n: T.n };
  /* posting times */
  const pt = bestPostTimes(rows, set);
  out.postTimes = pt;
  if (pt.enough) {
    try { await D.M().update(function(d){ const c = (d.cfg && d.cfg.main) || { id: 'main' }; c.id = 'main'; c.trendTimes = Object.assign({}, c.trendTimes || {}, { soc: pt.soc, times: pt.times, days: pt.days, evidence: pt.evidence, at: new Date(nowMs).toISOString(), n: pt.n, on: set.trendTimesOn !== false }); (d.cfg = d.cfg || {}).main = c; return [['cfg', 'main']]; }); } catch (e) { out.postTimesError = s(e && e.message); }
  }
  /* suggestions (once per week per key) */
  const lsaSpend = (T.sources.find(function(x){ return x.source === 'Google LSA'; }) || {}).spend;
  let g = null, cur = null; if (conn.googleAds.connected) { g = await gads(); if (g.ok) { try { cur = await readLsa(g); } catch (e) { out.gadsError = s(e && e.message); } } }
  const S = suggest(rows, set, { channel: 'Google LSA', week: week, spend: lsaSpend != null && set.lookbackDays === 365 ? lsaSpend : null, cur: cur ? { budgetMicros: cur.budget.micros, schedule: plain(cur.schedule) } : null });
  out.why = S.why;
  const paused = await D.isPaused();
  const fresh = S.list.filter(function(sg){ return !(v0.sugs || {})['sp_' + week + '_' + sg.key]; });
  const made = [];
  for (const sg of fresh) {
    const id = 'sp_' + week + '_' + sg.key, rec = Object.assign({ id: id, at: new Date(nowMs).toISOString(), status: paused ? 'held' : 'waiting', campaign: cur ? cur.campaign.name : '', connected: !!cur }, sg);
    rec.steps = manualSteps(rec);
    if (!paused) {
      const qid = 'appr_mkt_spend_' + id;
      const ok = await D.core().queueApproval({ id: qid, kind: 'mkt_spend', title: '💲 Ad spend suggestion — ' + sg.title, pid: '', jobName: '', pm: null, to: cur ? 'Google Ads (applied on Approve)' : 'Google LSA (by hand — not connected)',
        subject: sg.title, html: changeHtml(rec, { connected: !!cur, campaign: rec.campaign, maxPct: set.maxPct, cap: set.weeklyCap }), attachments: [], meta: { recId: id, coll: 'spendsugs', adSpend: true, adminOnly: true, neverAuto: true, paidAds: true }, priority: 'normal' });
      if (!ok) { rec.status = 'error'; rec.error = 'Could not reach the approvals list.'; } else rec.apprId = qid;
    }
    made.push(rec);
  }
  await change(function(v){ v.snap = T; v.snapAt = T.at; v.lastRun = { at: new Date(nowMs).toISOString(), week: week, why: S.why, sample: S.sample, made: made.length, paused: paused, postTimes: { enough: pt.enough, why: pt.why || '', soc: pt.soc || {}, evidence: pt.evidence || [] } }; v.sugs = v.sugs || {}; made.forEach(function(r){ v.sugs[r.id] = r; });
    const ids = Object.keys(v.sugs).sort(); if (ids.length > 300) ids.slice(0, ids.length - 300).forEach(function(k){ v.sugs[k].archived = true; });   /* archive, never purge */
  });
  out.made = made.map(function(r){ return { id: r.id, title: r.title, status: r.status }; }); out.paused = paused;
  return out;
}
/* a held week (data-entry mode): send its suggestions to ✅ Approvals once the mode is over */
async function releaseHeld(){
  if (await D.isPaused()) return { held: true };
  const v = await store(), set = settingsOf(v), wk = mondayOf(D.now());
  const list = Object.keys(v.sugs || {}).map(function(k){ return v.sugs[k]; }).filter(function(r){ return r.status === 'held' && r.week === wk; });
  for (const rec of list) { const qid = 'appr_mkt_spend_' + rec.id; const ok = await D.core().queueApproval({ id: qid, kind: 'mkt_spend', title: '💲 Ad spend suggestion — ' + rec.title, pid: '', jobName: '', pm: null, to: rec.connected ? 'Google Ads (applied on Approve)' : 'Google LSA (by hand)', subject: rec.title, html: changeHtml(rec, { connected: rec.connected, campaign: rec.campaign, maxPct: set.maxPct, cap: set.weeklyCap }), attachments: [], meta: { recId: rec.id, coll: 'spendsugs', adSpend: true, adminOnly: true, neverAuto: true, paidAds: true } });
    if (ok) await change(function(v2){ const r = v2.sugs && v2.sugs[rec.id]; if (!r || r.status !== 'held') return false; r.status = 'waiting'; r.apprId = qid; }); }
  return { released: list.length };
}

/* ── ✅ Approvals: Approve (portal.js → mkt.js onApproved) / ✕ ── */
async function onSpendApproved(item){
  const id = s(item.meta && item.meta.recId), last = (item.approvals || []).slice(-1)[0] || {};
  if (!/admin/.test(low(last.role))) return { ok: false, error: 'Only Owner 1 or Owner 2 can approve an ad spend change.' };
  const v = await store(), rec = v.sugs && v.sugs[id], set = settingsOf(v);
  if (!rec) return { ok: false, error: 'This suggestion is not in the records any more.' };
  if (/^(applied|approved_manual)$/.test(rec.status)) return { ok: true, already: rec.status };
  const who = { by: s(last.by), email: s(last.email), at: new Date(D.now()).toISOString() };
  const save = function(patch, logEntry){ return change(function(v2){ const r = v2.sugs && v2.sugs[id]; if (!r) return false; Object.assign(r, patch); if (logEntry) (v2.log = v2.log || []).push(logEntry); if (v2.log && v2.log.length > 500) v2.log = v2.log.slice(-500); }); };
  const g = rec.connected ? await gads() : { ok: false, why: 'made before Google Ads was connected' };   /* a card made without Google's numbers showed no exact old → new: it stays a by-hand change */
  if (!g.ok) {   /* not connected: record the decision, show the steps */
    await save({ status: 'approved_manual', decidedBy: who.by, decidedEmail: who.email, decidedAt: who.at, note: 'Connect Google Ads to apply automatically — do the steps by hand.', steps: manualSteps(rec) });
    return { ok: true, manual: true, note: 'Recorded. Google Ads is not connected — the steps are in Marketing → 📈 Trends.' };
  }
  if (await D.isPaused()) return { ok: false, error: 'Data-entry mode is on — Google Ads was NOT changed (the pause would only pretend). Approve again once data-entry mode is over.' };
  let cur; try { cur = await readLsa(g); } catch (e) { return { ok: false, error: 'Could not read the Local Services campaign: ' + s(e && e.message).slice(0, 200) }; }
  const why = blockWhy(rec, cur, set);
  if (why) { await save({ status: 'blocked', blockedWhy: why, decidedBy: who.by, decidedAt: who.at }); return { ok: false, error: 'Blocked by your safety rules: ' + why }; }
  const before = { budgetMicros: cur.budget.micros, schedule: plain(cur.schedule) }, after = { budgetMicros: cur.budget.micros, schedule: plain(cur.schedule) };
  try {
    if (rec.change.budget && rec.change.budget.toMicros) { await setBudget(g, cur, rec.change.budget.toMicros); after.budgetMicros = rec.change.budget.toMicros; }
    if (rec.change.schedule) { await setSchedule(g, cur, rec.change.schedule.to); after.schedule = plain(rec.change.schedule.to); }
  } catch (e) {
    const err = s(e && e.message).slice(0, 240);
    await save({ status: 'failed', error: err, decidedBy: who.by, decidedAt: who.at });
    return { ok: false, error: err + ' — tap Approve again to retry.' };
  }
  const logId = 'chg_' + D.now().toString(36);
  await save({ status: 'applied', decidedBy: who.by, decidedEmail: who.email, decidedAt: who.at, logId: logId, appliedAt: who.at },
    { id: logId, sugId: id, at: who.at, by: who.by, email: who.email, what: 'applied', campaign: cur.campaign.name, campaignId: cur.campaign.id, customer: g.cid, before: before, after: after });
  return { ok: true, applied: true };
}
async function onSpendRejected(item, me){
  const id = s(item.meta && item.meta.recId);
  await change(function(v){ const r = v.sugs && v.sugs[id]; if (!r || /^(applied|approved_manual|undone)$/.test(r.status)) return false; r.status = 'dismissed'; r.decidedBy = s(me && me.by); r.decidedAt = new Date(D.now()).toISOString(); r.reason = s(item.reason); });
}
/* ↩ Undo (Owner / Admin): the values from before the change, through the API */
async function undo(logId, who){
  const v = await store(), L = arr(v.log).find(function(x){ return x.id === logId; });
  if (!L || L.what !== 'applied') return { ok: false, error: 'That change is not in the log.' };
  if (L.undoneAt) return { ok: false, error: 'Already undone.' };
  if (await D.isPaused()) return { ok: false, error: 'Data-entry mode is on — nothing was changed.' };
  const g = await gads(); if (!g.ok) return { ok: false, error: g.why };
  let cur; try { cur = await readLsa(g); } catch (e) { return { ok: false, error: s(e && e.message) }; }
  try {
    if (L.before.budgetMicros && cur.budget.micros !== L.before.budgetMicros) await setBudget(g, cur, L.before.budgetMicros);
    if (JSON.stringify(plain(cur.schedule)) !== JSON.stringify(plain(L.before.schedule))) await setSchedule(g, cur, L.before.schedule);
  } catch (e) { return { ok: false, error: s(e && e.message).slice(0, 240) }; }
  const at = new Date(D.now()).toISOString();
  await change(function(v2){ const x = arr(v2.log).find(function(y){ return y.id === logId; }); if (x) { x.undoneAt = at; x.undoneBy = s(who && who.by); } const r = v2.sugs && v2.sugs[L.sugId]; if (r) { r.status = 'undone'; r.undoneAt = at; r.undoneBy = s(who && who.by); }
    v2.log.push({ id: 'chg_' + D.now().toString(36) + 'u', sugId: L.sugId, at: at, by: s(who && who.by), email: s(who && who.email), what: 'undo', of: logId, campaign: L.campaign, before: { budgetMicros: cur.budget.micros, schedule: plain(cur.schedule) }, after: L.before }); });
  return { ok: true };
}

/* ── posts: trend-timed rules, the video OK, failures back on ✅ Approvals ── */
function trendTimed(rec, posts){ return !!(rec && rec.trendTimed) || arr(posts).some(function(p){ return p.trendTimed; }); }
function askedNot(doc, projects, pid){ return require('./mktpost.js').askedNot(doc, arr(projects).find(function(x){ return s(x.id) === s(pid); }) || { id: pid }); }
/* patch MKTEITHER (owner 12/28): no customer OK is needed for a picture or a video of any job. Kept so older callers get "nothing in the way" */
function videoBlock(){ return ''; }
async function surfaceFailures(){
  const M = D.M(), doc = await M.readDoc(), core = D.core();
  const failed = M._recs(doc, 'posts').filter(function(p){ return p.status === 'failed' && !(p.retryAppr && /^appr_mkt_retry_/.test(p.retryAppr) && p.retryFor === p.claimAt); });
  let n = 0, prj = null; const pj = async function(){ if (!prj) prj = arr((await M.crmData(['projects'])).projects); return prj; };
  for (const p of failed.slice(0, 10)) {
    const qid = 'appr_mkt_retry_' + p.id + '_' + ((+p.retries || 0) + 1);
    const res = p.results || {}, nets = Object.keys(res).filter(function(k){ return res[k] && !res[k].ok && !res[k].manual; });
    let view = null; try { const d1 = M.numbersIn ? await M.numbersIn(await M.readDoc(), 'posts', p.id) : doc; view = await require('./mktpost.js').view([M._get(d1, 'posts', p.id) || p], d1, await pj(), []); } catch (e) {}   /* patch MKTEITHER */
    const uns = require('./mktpost.js').unsure(p.lastError);   /* no answer came back: nobody is told it did not go out */
    const ok = await core.queueApproval({ steps: ['admin'], noTodo: true, id: qid, kind: 'mkt_postretry', title: (uns ? '⚠️ Did this post go out? Look first — ' : '⚠️ Post did not go out — ') + s(p.title || 'social post') + ' (' + (nets.join(', ') || 'post') + ')', pid: s(p.jobId), jobName: s(p.jobName), pm: null, to: nets.join(' · '),
      subject: 'Retry: ' + s(p.title || 'social post'), html: '<p><b>' + esc(p.title || 'Social post') + '</b> ' + (uns ? 'was approved. No answer came back, so it may be out already. Look at our page before you send it again.</p>' : 'was approved but did not post.</p><p>Error: ' + esc(p.lastError || 'unknown') + '</p>') + '<p>Approve = try again now (only the platforms that failed). ✕ = give up (the Ready-to-post text stays in Marketing).</p><div>' + esc(p.caption).replace(/\n/g, '<br>') + '</div>',
      attachments: [], meta: { recId: p.id, coll: 'posts', retry: true, neverAuto: true, view: view, unsure: uns, why: uns ? require('./mktpost.js').UNSURE : s(p.lastError) }, mmOk: true });
    if (ok) { n++; await M.update(function(d){ const r = M._get(d, 'posts', p.id); if (!r || r.status !== 'failed') return null; r.retryAppr = qid; r.retryFor = r.claimAt; r.retries = (+r.retries || 0) + 1; r.apprId = qid; return [['posts', p.id]]; }); }
  }
  return { queued: n };
}

/* ── what the screen gets ── */
async function view(o){
  o = o || {};
  const v = await store(), set = settingsOf(v);
  let T = v.snap || null;
  if (o.fresh || !T) { try { const inp = await loadInput(); T = build(inp.I); } catch (e) { T = T || null; if (!T) return { ok: false, error: 'Could not read the CRM records: ' + s(e && e.message).slice(0, 160) }; } }
  let conn = { googleAds: {}, meta: {}, social: {} }; try { conn = await connections(); } catch (e) {}
  let doc = {}; try { doc = await D.M().readDoc(); } catch (e) {}
  const tt = ((doc.cfg && doc.cfg.main) || {}).trendTimes || null;
  const sugs = Object.keys(v.sugs || {}).map(function(k){ return v.sugs[k]; }).sort(function(a, b){ return a.at < b.at ? 1 : -1; }).slice(0, 80);
  return { ok: true, trends: T, settings: set, connections: conn, lastRun: v.lastRun || null, suggestions: sugs, log: arr(v.log).slice(-60).reverse(), trendTimes: tt,
    adsNote: conn.googleAds.connected ? '' : 'Connect Google Ads for automatic spend (and to apply approved LSA changes).' };
}

module.exports = { KEY: KEY, DEFAULTS: DEFAULTS, DAYS: DAYS, build: build, shape: shape, suggest: suggest, bestPostTimes: bestPostTimes, manualSteps: manualSteps, changeHtml: changeHtml, blockWhy: blockWhy,
  gridFrom: gridFrom, entriesFrom: entriesFrom, schedLabel: schedLabel, jobTypeOf: jobTypeOf, ctParts: ctParts, mondayOf: mondayOf,
  weekly: weekly, releaseHeld: releaseHeld, onSpendApproved: onSpendApproved, onSpendRejected: onSpendRejected, undo: undo, view: view, store: store, change: change, settingsOf: settingsOf, cleanSettings: cleanSettings,
  trendTimed: trendTimed, askedNot: askedNot, videoBlock: videoBlock, surfaceFailures: surfaceFailures, gads: gads, readLsa: readLsa, connections: connections, loadInput: loadInput, _D: D };   /* patch MKTPLAN: + loadInput */
