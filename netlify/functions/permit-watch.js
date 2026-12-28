// netlify/functions/permit-watch.js — patch PERMITS: 🏗️ Permitted jobs (owner 11/12: "Can we go through building permits filed in Arkansas,
// TN, Mississippi in the leads scan …" — then: "permitted jobs don't alert a lead to anyone in the CRM — just have another tab 'Permitted
// jobs' and we can go through the jobs, companies that pulled them, phone numbers etc.").
//
// Once a day (permit-watch-scheduled.js, netlify.toml, early morning Central) and on "↻ Run now" this reads new building permits and
// keeps the ones that look like work for GrayCo (_lib/permits.js: the kinds of permit, the value, the damage words, the company hint):
//   · Nashville / Davidson Co. — Metro's public ArcGIS feed "Building Permits Issued" (free, no key; the contractor's NAME only);
//   · Shovels (api.shovels.ai; free key = 500 credits per rolling 30 days, ONE CREDIT PER RECORD RETURNED) — Memphis / Shelby Co.,
//     DeSoto Co. MS, Little Rock / North Little Rock, Jonesboro … by ZIP code, with what to pull set in the CRM (⚙ Filters → "What to
//     pull from Shovels": ZIP codes from a built-in county list, tags, a keyword, a minimum job value, the first window). Connected once
//     Netlify has SHOVELS_API_KEY; pulls are MANUAL ("Pull from Shovels now", after a free estimate) unless the daily pull is turned on.
//     Every pull stops at the per-pull cap (default 25) and at the credit budget (default 500 per 30 days, our own count + Shovels'
//     /usage); each ZIP only from the day after the last day pulled; everything returned is kept, so browsing never spends credits.
//     The contractor's phone / e-mail / website / license (GET /contractors, 1 credit) only when a person presses "Get phone / e-mail";
//     kept for good in gc_permit_contractors. It stops at once on 401 / 402 / 403 / 429. (Little Rock's own open data site is retired.)
// patch PERMITS3 (owner-approved items 2–6, 11/19) — three more FREE public feeds, read with the Nashville one (no key, read-only):
//   · Memphis / Shelby Co. — Develop 901's "DPD Building Permits" ArcGIS feed on the City of Memphis Open Data Hub (daily; the
//     weekly Develop 901 download To-Do now only comes when this feed fails or goes stale — _lib/permit-records.js);
//   · Little Rock — the city's permit CSV on littlerock.gov (only a new file is read, and only its newest ~2.5 MB);
//   · Collierville — the town's Development Activity layer (site plans / planned developments: planning leads before the permit).
//   Every stored permit also gets a score 0–100 + a short "why" (_lib/permits.js score(): value, company fit, permit type, who
//   pulled it, distance from GrayCo and from the nearest active job, how recent) and its kinds (new / addition / build-out / fire …),
//   so the Leads page's 🏗 Permits tab can sort the best first. list {sort:'score'} sorts the same way here.
// Matches are kept in the service-only lead-inbox table (gc_lead_inbox_kv, never synced to a browser):
//   gc_permit_settings  the filters (⚙ Filters, admins / office)   gc_permit_status  per source: last run, read, matched, error
//   gc_permit_leads     matched permits, newest first, one per source + permit id, the last 1500 (state new / lead / dismissed)
//   gc_permit_contractors  the Shovels contractor details by contractor id
// NO ALERTS of any kind: no e-mail, no push, no text, no To-Do, no Approvals, nothing into the Lead Inbox (gc_lead_inbox). The
// permits only show in the CRM's 🏗️ Permitted jobs tab; a person presses "➕ Make it a lead" there and the CRM makes the lead.
//
// STAFF (CRM sign-in + gc_staff, the same check as x10.js), POST {action, …}:
//   list                                 → { items, status, settings, active }
//   run                                  → Nashville now (+ Shovels only when its daily pull is on and has not run today)
//   shovels-preview                      → free estimate: the ZIPs and dates the next pull asks for, the most credits it can use
//   shovels-pull {confirm:true}          → pulls from Shovels now (admins / office), within the cap and the budget
//   contractor-lookup {contractorId}     → the contractor's phone / e-mail … (1 credit the first time, cached after)
//   zip-search {q, confirm:true}         → Shovels' ZIP search (uses credits; only when asked)
//   import {source:'shelby'|'mscce'|'other', sourceName?, all?, rows:[{number,type,desc,address,city,zip,contractor,phone,email,value,date}]}
//                                        → a permit list a person downloaded (Develop 901 / Accela, an MSCCE reply); one per source +
//                                          permit #; kept even when it does not fit the filters ("Not matching"); all:true shows every row
//   mscce-get / mscce-preview / mscce-set {cfg} / mscce-send {confirm:true}   → the MSCCE monthly records request (_lib/permit-records.js)
// list re-checks everything stored with today's filters (owner 11/12: "$1 million+ GC jobs … no residential"): what no longer fits
// is marked "filtered" and shows only under "Not matching the filters"; a permit made a lead and an "import everything" list stay.
//   settings-get / settings-set {settings}  (set: admins and the office)
//   areas-set {custom:[[name, [ZIPs], on]], on:{<group name>: true|false}}  (patch PERMITS3: Owner setup → 🏗️ Permit areas — an
//                                        admin's own counties / ZIPs; ticking a group puts its ZIPs on the Shovels pull list)
//   set-state {id, state:'lead'|'dismissed'|'new', leadId?}
// PERMITS_OFF=1 stops the daily run.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first (this file only reads) */
const P = require('./_lib/permits.js');
const NB = require('./_lib/permits-near.js');   /* NEARPERMIT: Fayette, Tipton, Shelby, DeSoto, Germantown */
function inbox(){ return require('./bid-inbox.js'); }
const K = { SETTINGS: 'gc_permit_settings', LEADS: 'gc_permit_leads', STATUS: 'gc_permit_status', CONTRACTORS: 'gc_permit_contractors' };
const KEEP = 1500, LIST_MAX = 1500;
const SHOVELS = 'https://api.shovels.ai/v2';
const UA = 'PublicPermitReader/1.0 (reads public permit lists once a day; read-only)';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
/* everything that reaches outside goes through D (the tests swap it) */
const D = {
  paused: async function(){ try { return await require('./_lib/pause').isPaused(); } catch (e) { return true; } },   /* NEARPERMIT */
  fetch: function(u, o){ return fetch(u, o); },
  kvGet: function(k){ return inbox()._lib.kvGet(k); },
  kvCas: function(k, f){ return inbox()._lib.kvCas(k, f); },
  staffAuth: function(e){ return inbox()._test.staffAuth(e); },
  env: function(k){ return process.env[k] == null ? '' : String(process.env[k]).trim(); },
  now: function(){ return Date.now(); },
  jobs: async function(){ return (await require('./portal.js')._core.kvRead(['projects'])).projects; }   /* patch PERMITS3: the active jobs' map points (read only) */
};
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function nowIso(){ return new Date(D.now()).toISOString(); }
function centralDay(ms){ try { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(function(x){ return x.trim().replace(/\/$/, ''); }).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
async function getJson(url, opts, ms){
  let ctl = null, timer = null;
  try { if (typeof AbortController === 'function') { ctl = new AbortController(); timer = setTimeout(function(){ try { ctl.abort(); } catch (e) {} }, ms || 12000); } } catch (e) {}
  try {
    const r = await D.fetch(url, Object.assign({ headers: { Accept: 'application/json', 'User-Agent': UA } }, opts || {}, ctl ? { signal: ctl.signal } : {}));
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, ok: !!r.ok, json: j };
  } finally { if (timer) clearTimeout(timer); }
}
/* patch PERMITS3: a text page / a file — at most maxBytes are read (a range read of a big CSV; the body is cut off there either way) */
async function getText(url, opts, ms, maxBytes){
  let ctl = null, timer = null;
  try { if (typeof AbortController === 'function') { ctl = new AbortController(); timer = setTimeout(function(){ try { ctl.abort(); } catch (e) {} }, ms || 12000); } } catch (e) {}
  try {
    const r = await D.fetch(url, Object.assign({ headers: { 'User-Agent': UA } }, opts || {}, ctl ? { signal: ctl.signal } : {}));
    let text = '';
    if (r.body && typeof r.body.getReader === 'function' && maxBytes) {
      const rd = r.body.getReader(), parts = []; let n = 0;
      while (n < maxBytes) { const x = await rd.read(); if (x.done) break; parts.push(Buffer.from(x.value)); n += x.value.length; }
      try { await rd.cancel(); } catch (e) {}
      text = Buffer.concat(parts).slice(0, maxBytes).toString('utf8');
    } else { text = typeof r.text === 'function' ? await r.text() : ''; if (maxBytes && text.length > maxBytes) text = text.slice(0, maxBytes); }
    return { status: r.status, ok: !!r.ok, text: text };
  } finally { if (timer) clearTimeout(timer); }
}
async function settings(){ return P.clean(await D.kvGet(K.SETTINGS)); }
function shovelsKey(){ return D.env('SHOVELS_API_KEY'); }
function tag(p, c, ctx){
  Object.assign(p, { reasons: c.reasons, hint: c.hint, bucket: c.bucket, cos: c.cos || [c.hint], category: c.category || '', envWords: c.envWords || [] });   /* patch LEADBOTH: + cos / ☢️ category */
  return scored(p, c, ctx);
}
/* patch PERMITS3: the kinds, the lead / asbestos flags and the score on the stored permit (the Leads page's 🏗 Permits tab reads them) */
const SCORE_F = ['score', 'scoreWhy', 'scoreParts', 'miles', 'milesAbout', 'jobMiles', 'pulledBy', 'kinds', 'leadRisk', 'asbestosRisk'];
function scored(p, c, ctx){
  ctx = ctx || {};
  p.kinds = arr0(c.kinds); p.leadRisk = !!c.leadRisk; p.asbestosRisk = !!c.asbestosRisk;
  const sc = P.score(p, c, { nowMs: ctx.nowMs || D.now(), jobs: ctx.jobs || [] });
  Object.assign(p, sc); p.scoredAt = centralDay(ctx.nowMs || D.now());
  return p;
}
function arr0(v){ return Array.isArray(v) ? v.slice() : []; }
async function scoreCtx(){ let jobs = []; try { jobs = P.jobPoints(await D.jobs()); } catch (e) { jobs = []; } return { nowMs: D.now(), jobs: jobs }; }

/* ── Nashville (free) ── */
/* the ArcGIS where clause: the date, and — when nothing small is ticked — the minimum value and "commercial or multifamily" right at
   the source (owner 11/12: "$1 million+ GC jobs … no residential"); _lib/permits.js classify() still checks every permit */
const ENV_Q = '(' + ['ASBESTOS', 'ABATEMENT', 'MOLD', 'MOULD', 'LEAD BASED', 'LEAD-BASED', 'LEAD PAINT', 'HAZMAT', 'HAZARDOUS', 'MICROBIAL', 'REMEDIATION'].map(w => "UPPER(Purpose) LIKE '%" + w + "%'").join(' OR ') + " OR UPPER(Permit_Subtype_Description) LIKE '%ABATEMENT%')";   /* patch LEADBOTH */
const DMG_Q = '(' + ['FIRE DAMAGE', 'FIRE REPAIR', 'DAMAGED BY FIRE', 'SMOKE DAMAGE', 'WATER DAMAGE', 'FLOOD', 'STORM', 'HAIL', 'TORNADO', 'TREE FELL', 'FALLEN TREE', 'TREE DAMAGE', 'WIND DAMAGE'].map(w => "UPPER(Purpose) LIKE '%" + w + "%'").join(' OR ') + " OR UPPER(Permit_Type_Description) LIKE '%FIRE DAMAGE%')";   /* patch PERMITS3 */
function nashWhere(S, since){
  const inc = S.include, parts = ["Date_Issued >= TIMESTAMP '" + since + " 00:00:00'"];
  const small = inc.repair || inc.roofing || inc.demolition;
  const big = [];
  if (!small && S.minValue > 0) big.push('Const_Cost >= ' + Math.round(S.minValue));
  if (!small && !inc.residentialRehab && !inc.residentialNew)
    big.push("(Permit_Type_Description LIKE '%Commercial%'" + (inc.multifamily ? " OR Permit_Subtype_Description LIKE '%Multifamily%' OR Permit_Subtype_Description LIKE '%Apartment%' OR Permit_Subtype_Description LIKE '%Condominium%'" : '') + ')');
  /* patch LEADBOTH: ☢️ asbestos / lead / mold permits at any value and any kind (the big-job rule OR the words)
     patch PERMITS3: Mitigation's fire / water / storm damage repairs the same way (any value) */
  const ors = (inc.environmental ? [ENV_Q] : []).concat(inc.mitigation ? [DMG_Q] : []);
  if (big.length && ors.length) parts.push('((' + big.join(' AND ') + ') OR ' + ors.join(' OR ') + ')'); else Array.prototype.push.apply(parts, big);
  return parts.join(' AND ');
}
async function runNashville(S, found, t0, ctx){
  const st = { on: true, ok: false, lastRun: nowIso(), read: 0, matched: 0, error: '' };
  const since = centralDay(D.now() - S.maxAgeDays * 864e5);
  const now = D.now();
  try {
    for (let off = 0, page = 0; page < 6; page++) {
      const q = { where: nashWhere(S, since), outFields: P.NASH_FIELDS.join(','), orderByFields: 'Date_Issued DESC', resultOffset: String(off), resultRecordCount: '1000', returnGeometry: 'false', f: 'json' };
      const r = await getJson(P.NASH_URL + '?' + new URLSearchParams(q).toString(), {}, 15000);
      if (!r.ok || !r.json) throw new Error('Nashville answered ' + r.status);
      if (r.json.error) throw new Error('Nashville: ' + clip(r.json.error.message || JSON.stringify(r.json.error), 120));
      const feats = arr(r.json.features);
      feats.forEach(function(f){ const p = P.fromNashville(f); if (!p) return; st.read++; const c = P.classify(p, S, now); if (c.match) { st.matched++; found.push(tag(p, c, ctx)); } });
      if (feats.length < 1000 && !r.json.exceededTransferLimit) break;
      off += feats.length;
    }
    st.ok = true;
  } catch (e) { st.error = clip(e && e.message || e, 200); }
  st.ms = D.now() - t0; st.window = since + ' → today';
  return st;
}

/* ── patch PERMITS3: Memphis / Shelby Co. (Develop 901's public ArcGIS feed — free; read with its own window: it is updated ~weekly) ── */
function feedS(S, f){ return Object.assign({}, S, { maxAgeDays: Math.max(S.maxAgeDays, (S[f] && S[f].windowDays) || S.maxAgeDays) }); }
async function runMemphis(S, found, t0, ctx){
  const st = { on: true, ok: false, lastRun: nowIso(), read: 0, matched: 0, error: '', newest: '' };
  const S2 = feedS(S, 'memphis'), since = centralDay(D.now() - S2.maxAgeDays * 864e5), now = D.now();
  try {
    for (let off = 0, page = 0; page < 5; page++) {
      const q = { where: "Issued_Date >= TIMESTAMP '" + since + " 00:00:00' AND Sub_Type <> 'CER'", outFields: P.MEM_FIELDS.join(','), orderByFields: 'Issued_Date DESC', resultOffset: String(off), resultRecordCount: '1000', returnGeometry: 'false', f: 'json' };
      const r = await getJson(P.MEM_URL + '?' + new URLSearchParams(q).toString(), {}, 15000);
      if (!r.ok || !r.json) throw new Error('Memphis answered ' + r.status);
      if (r.json.error) throw new Error('Memphis: ' + clip(r.json.error.message || JSON.stringify(r.json.error), 120));
      const feats = arr(r.json.features);
      feats.forEach(function(f){ const p = P.fromMemphis(f); if (!p) return; st.read++; if (p.issued > st.newest) st.newest = p.issued; const c = P.classify(p, S2, now); if (c.match) { st.matched++; found.push(tag(p, c, ctx)); } });
      if (feats.length < 1000 && !r.json.exceededTransferLimit) break;
      off += feats.length;
    }
    st.ok = true;
    if (!st.newest) st.note = 'No permits in the last ' + S2.maxAgeDays + ' days — the feed may be stale.';
  } catch (e) { st.error = clip(e && e.message || e, 200); }
  st.ms = D.now() - t0; st.window = since + ' → today';
  if (st.ok) st.lastOk = st.lastRun;
  return st;
}
/* ── patch PERMITS3: Little Rock (the city's permit CSV — only a NEW file, only its newest ~2.5 MB) ── */
async function runLittleRock(S, found, t0, ctx, prev){
  prev = obj(prev);
  const st = { on: true, ok: false, lastRun: nowIso(), read: 0, matched: 0, error: '', file: prev.file || '', fileRead: prev.fileRead || '', newest: prev.newest || '', lastOk: prev.lastOk || '' };
  const S2 = feedS(S, 'littlerock'), now = D.now();
  try {
    const pg = await getText(P.LR_PAGE, {}, 10000, 600000);
    if (!pg.ok) throw new Error('littlerock.gov answered ' + pg.status);
    const url = P.lrLatest(pg.text);
    if (!url) throw new Error('No permit file linked on the City of LR Data page.');
    st.file = url;
    if (prev.fileRead === url && prev.ok) { st.ok = true; st.lastOk = st.lastRun; st.skipped = true; st.note = 'No newer file from the city (' + (/(\d{8})\.csv$/i.exec(url) || ['', '?'])[1] + ').'; st.ms = D.now() - t0; return st; }
    const r = await getText(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-' + (P.LR_BYTES - 1) } }, 15000, P.LR_BYTES);
    if (!r.ok) throw new Error('Little Rock file answered ' + r.status);
    P.fromLittleRockCsv(r.text, url).forEach(function(p){ st.read++; const d = p.issued || p.filed; if (d > st.newest) st.newest = d; const c = P.classify(p, S2, now); if (c.match) { st.matched++; found.push(tag(p, c, ctx)); } });
    if (!st.read) throw new Error('The Little Rock file had no permit rows.');
    st.ok = true; st.fileRead = url; st.lastOk = st.lastRun;
  } catch (e) { st.error = clip(e && e.message || e, 200); }
  st.ms = D.now() - t0;
  return st;
}
/* ── patch PERMITS3: Collierville (the town's Development Activity layer — planning applications before the permit) ── */
async function runCollierville(S, found, t0, ctx){
  const st = { on: true, ok: false, lastRun: nowIso(), read: 0, matched: 0, error: '' };
  const S2 = feedS(S, 'collierville'), since = centralDay(D.now() - S2.maxAgeDays * 864e5), now = D.now();
  try {
    const q = { where: "PermitDate >= TIMESTAMP '" + since + " 00:00:00'", outFields: P.COLL_FIELDS.join(','), orderByFields: 'PermitDate DESC', resultRecordCount: '1000', returnGeometry: 'false', f: 'json' };
    const r = await getJson(P.COLL_URL + '?' + new URLSearchParams(q).toString(), {}, 12000);
    if (!r.ok || !r.json) throw new Error('Collierville answered ' + r.status);
    if (r.json.error) throw new Error('Collierville: ' + clip(r.json.error.message || JSON.stringify(r.json.error), 120));
    arr(r.json.features).forEach(function(f){ const p = P.fromCollierville(f); if (!p) return; st.read++; const c = P.classify(p, S2, now); if (c.match) { st.matched++; found.push(tag(p, c, ctx)); } });
    st.ok = true; st.lastOk = st.lastRun;
  } catch (e) { st.error = clip(e && e.message || e, 200); }
  st.ms = D.now() - t0; st.window = since + ' → today';
  return st;
}

/* ── Shovels (paid; by ZIP) ── */
const STOP = { 401: 'Shovels did not accept the API key (401). Check SHOVELS_API_KEY in Netlify, then Trigger deploy.',
  403: 'Shovels refused the key (403) — the plan may not include API access.',
  402: 'Shovels says the credits are used up (402). Raise the plan, or wait for the 30-day window to free credits.',
  429: 'Shovels: too many requests (429). Try again later.' };
/* Shovels charges ONE CREDIT PER RECORD RETURNED (its API docs: "one credit is one record returned"; the free key has 500 credits on a
   rolling 30-day window). So: every pull is capped by the CRM's own budget (gc_permit_status.shovels.spent — credits by day, our own
   count of the records returned) and by Shovels' own /usage when it answers; the page size is never more than what is left; each ZIP is
   pulled only from the day after the last day already pulled (an unfinished window resumes with its cursor); a ZIP already pulled
   through today is not asked at all; everything that comes back is kept (matching or not), so browsing the tab never spends credits.
   Contractor phone / e-mail costs a credit per contractor, so it is looked up only when a person presses "Get phone / e-mail", and kept. */
function addDays(day, n){ const t = Date.parse(day + 'T12:00:00Z') + n * 864e5; return new Date(t).toISOString().slice(0, 10); }
function spent30(ledger){ const since = centralDay(D.now() - 29 * 864e5); let n = 0; Object.keys(obj(ledger)).forEach(function(d){ if (d >= since) n += +ledger[d] || 0; }); return n; }
function trimLedger(ledger){ const since = centralDay(D.now() - 60 * 864e5), o = {}; Object.keys(obj(ledger)).forEach(function(d){ if (d >= since) o[d] = +ledger[d] || 0; }); return o; }
function budgetLeft(S, sh){
  sh = obj(sh);
  const ours = Math.max(0, S.shovels.budget - spent30(sh.spent));
  const u = sh.usage; let theirs = null;
  if (u && u.limit != null && u.used != null && Date.parse(u.at) > D.now() - 864e5) theirs = Math.max(0, u.limit - u.used);
  return theirs == null ? ours : Math.min(ours, theirs);
}
/* the ZIPs the next pull asks for (and the window of each) — no calls, so the preview is free */
function plan(S, sh){
  sh = obj(sh); const zs = obj(sh.zips), zips = S.shovels.zips, today = centralDay(D.now()), out = [];
  const start = zips.length ? Math.max(0, +sh.nextZip || 0) % zips.length : 0;
  for (let i = 0; i < zips.length; i++) {
    const z = zips[(start + i) % zips.length], x = obj(zs[z]);
    if (x.cursor && x.from && x.to) { out.push({ zip: z, area: P.areaOfZip(z), from: x.from, to: x.to, resume: true }); continue; }
    const from = x.through ? addDays(x.through, 1) : centralDay(D.now() - S.shovels.windowDays * 864e5);
    out.push({ zip: z, area: P.areaOfZip(z), from: from, to: today, upToDate: from > today });
  }
  return out;
}
function searchQuery(S, zip, from, to, size, cursor){
  const q = new URLSearchParams({ geo_id: zip, permit_from: from, permit_to: to, size: String(size) });
  S.shovels.tags.forEach(function(t){ q.append('permit_tags', t); });
  if (S.shovels.q) q.set('permit_q', S.shovels.q);
  if (S.shovels.minJobValue > 0) q.set('permit_min_job_value', String(Math.round(S.shovels.minJobValue * 100)));   /* cents */
  if (cursor) q.set('cursor', cursor);
  return q.toString();
}
function shovelsHeaders(){ return { 'X-API-Key': shovelsKey(), Accept: 'application/json', 'User-Agent': UA }; }
async function usage(st){
  try {
    const u = await getJson(SHOVELS + '/usage', { headers: shovelsHeaders() }, 8000);
    if (STOP[u.status]) return u.status;
    if (u.ok && u.json) st.usage = { used: u.json.credits_used == null ? null : +u.json.credits_used, limit: u.json.credit_limit == null ? null : +u.json.credit_limit, over: !!u.json.is_over_limit, availableAt: s(u.json.available_at), at: nowIso() };
  } catch (e) {}
  return 0;
}
async function runShovels(S, found, prev, deadline, t0, opts, ctx){
  opts = opts || {}; prev = obj(prev);
  const keep = { spent: trimLedger(prev.spent), zips: obj(prev.zips), nextZip: +prev.nextZip || 0, usage: prev.usage, lastPull: prev.lastPull, lastOk: prev.lastOk };
  const base = Object.assign(keep, { zipsTotal: S.shovels.zips.length, perRun: S.shovels.perRun, budget: S.shovels.budget, auto: S.shovels.auto });
  base.spent30 = spent30(base.spent);
  if (!S.shovels.on) return Object.assign(base, { active: false, configured: !!shovelsKey(), off: true, note: 'Off · for later (⚙ Admin settings → Integrations → 🏗️ Shovels).' });
  if (!shovelsKey()) return Object.assign(base, { active: false, configured: false, note: 'Switched on, but not connected — add SHOVELS_API_KEY in Netlify, then Trigger deploy.' });
  if (!S.shovels.on) return Object.assign(base, { active: false, configured: true, off: true, note: 'Turned off (⚙ Admin settings → Integrations → 🏗️ Shovels).' });
  const today = centralDay(D.now());
  if (!opts.manual) {
    if (!S.shovels.auto) return Object.assign(base, prev.lastRun ? { lastRun: prev.lastRun, read: prev.read, matched: prev.matched, added: prev.added, error: prev.error, code: prev.code } : {}, { active: true, configured: true, manualOnly: true, note: 'Pulls are manual: “Pull from Shovels now” (Integrations → 🏗️ Shovels); the daily pull is off.' });
    if (prev.autoDay === today) return Object.assign(base, { lastRun: prev.lastRun, read: prev.read, matched: prev.matched, added: prev.added, active: true, configured: true, autoDay: today, skipped: true, note: 'The daily pull already ran today.' });
  }
  const st = Object.assign(base, { active: true, configured: true, ok: false, lastRun: nowIso(), lastPull: nowIso(), by: opts.manual ? 'manual' : 'daily', read: 0, matched: 0, spentRun: 0, error: '', code: 0, zipErrors: [] });
  if (!opts.manual) st.autoDay = today;
  if (!S.shovels.zips.length) { st.ok = true; st.note = 'No ZIP codes picked (Integrations → 🏗️ Shovels).'; return st; }
  const code = await usage(st);
  if (code) { st.code = code; st.error = STOP[code]; return st; }
  if (st.usage && st.usage.over) { st.error = 'Shovels credits are used up' + (st.usage.availableAt ? ' until ' + st.usage.availableAt : '') + ' — nothing pulled.'; return st; }
  let left = Math.min(S.shovels.perRun, budgetLeft(S, st));
  st.capRun = left;
  if (left <= 0) { st.ok = true; st.note = 'The credit budget is used up (' + st.spent30 + ' of ' + S.shovels.budget + ' in the last 30 days) — nothing pulled. Raise it in Integrations → 🏗️ Shovels.'; return st; }
  const zips = S.shovels.zips, now = D.now(), spend = function(n){ st.spent[today] = (st.spent[today] || 0) + n; st.spentRun += n; left -= n; };
  let idx = Math.max(0, st.nextZip) % zips.length, stopped = false, asked = 0;
  try {
    for (let i = 0; i < zips.length && left > 0 && D.now() < deadline && !stopped; i++) {
      const z = zips[idx], x = obj(st.zips[z]);
      let from, to, cursor = '';
      if (x.cursor && x.from && x.to) { from = x.from; to = x.to; cursor = x.cursor; }
      else { from = x.through ? addDays(x.through, 1) : centralDay(now - S.shovels.windowDays * 864e5); to = today; }
      if (from > to) { idx = (idx + 1) % zips.length; continue; }   /* pulled through today already: not asked again */
      let done = false, retried = false;
      while (left > 0 && D.now() < deadline) {
        const size = Math.max(1, Math.min(100, left));
        const r = await getJson(SHOVELS + '/permits/search?' + searchQuery(S, z, from, to, size, cursor), { headers: shovelsHeaders() }, 12000);
        asked++;
        if (STOP[r.status]) { st.code = r.status; st.error = STOP[r.status]; stopped = true; break; }
        if ((r.status === 400 || r.status === 422) && cursor && !retried) { cursor = ''; retried = true; continue; }   /* an old cursor: the window again */
        if (r.status === 400 || r.status === 404 || r.status === 422) { st.zipErrors.push(z + ': ' + r.status); done = true; break; }
        if (!r.ok || !r.json) throw new Error('Shovels answered ' + r.status + ' (ZIP ' + z + ')');
        const items = arr(r.json.items);
        spend(items.length); st.read += items.length;
        items.forEach(function(it){
          const p = P.fromShovels(it, z); if (!p) return;
          const c = P.classify(p, S, now);
          if (c.match) { st.matched++; found.push(tag(p, c, ctx)); }
          else found.push(scored(Object.assign(p, { reasons: [], hint: 'construction', bucket: c.bucket, nomatch: true, why: c.why }), c, ctx));   /* paid for: kept, shown under "Pulled, not matching" */
        });
        cursor = items.length ? s(r.json.next_cursor) : '';
        if (!cursor) { done = true; break; }
      }
      if (stopped) break;
      if (done) { st.zips[z] = { through: to, at: nowIso() }; idx = (idx + 1) % zips.length; }
      else { st.zips[z] = { through: x.through || '', from: from, to: to, cursor: cursor, at: nowIso() }; break; }   /* the cap or the clock: this ZIP resumes next time */
    }
    st.ok = !stopped;
  } catch (e) { st.error = clip(e && e.message || e, 200); }
  st.nextZip = idx; st.asked = asked;
  st.spent30 = spent30(st.spent); st.left = budgetLeft(S, st);
  if (st.ok) st.lastOk = st.lastRun;
  if (!st.zipErrors.length) delete st.zipErrors; else st.zipErrors = st.zipErrors.slice(0, 20);
  /* contractors already looked up (on demand earlier) go on the new permits for free */
  try { const cache = obj(await D.kvGet(K.CONTRACTORS)); found.forEach(function(p){ if (p.src === 'shovels' && p.contractorId && cache[p.contractorId]) applyContractor(p, cache[p.contractorId]); }); } catch (e) {}
  st.ms = D.now() - t0;
  return st;
}

/* ── the contractors (Shovels GET /contractors?id=…; ONE credit each) — only when a person asks, kept for good in gc_permit_contractors ── */
function phoneOf(v){ return clip(String(v == null ? '' : v).split(/[,;|]/)[0], 40); }
function contractorRow(c){
  const a = c.address || {};
  return { name: clip(c.business_name || c.name || c.dba, 160), person: c.business_name && c.name && c.name !== c.business_name ? clip(c.name, 120) : '',
    phone: phoneOf(c.primary_phone || c.phone), phones: clip(c.phone, 120), email: clip(String(c.primary_email || c.email || '').split(/[,;\s]+/)[0], 120), website: clip(c.website, 200),
    license: clip(c.license, 60), classification: clip(c.classification || arr(c.classification_derived).join(', '), 120),
    address: clip([s(a.street_no), s(a.street), s(a.city), [s(a.state), s(a.zip_code)].filter(Boolean).join(' ')].filter(Boolean).join(' ').replace(/\s+/g, ' '), 200),
    permitCount: c.permit_count == null ? null : +c.permit_count, at: nowIso() };
}
function applyContractor(p, c){
  if (!c) return;
  if (c.name) p.contractor = c.name;
  ['phone', 'email', 'website', 'license', 'address'].forEach(function(f){ if (c[f]) p['contractor' + f[0].toUpperCase() + f.slice(1)] = c[f]; });
  p.contractorLooked = true;
}
async function contractorLookup(id, who){
  id = s(id); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(id)) return { ok: false, code: 400, error: 'Bad contractor id.' };
  const cache = obj(await D.kvGet(K.CONTRACTORS));
  let c = cache[id], spentNow = 0;
  if (!c) {
    if (!shovelsKey()) return { ok: false, code: 400, error: 'Shovels is not connected (SHOVELS_API_KEY).' };
    const S = await settings(), st0 = obj(obj(await D.kvGet(K.STATUS)).shovels);
    if (budgetLeft(S, st0) < 1) return { ok: false, code: 402, error: 'The Shovels credit budget is used up — raise it in Integrations → 🏗️ Shovels.' };
    const r = await getJson(SHOVELS + '/contractors?id=' + encodeURIComponent(id), { headers: shovelsHeaders() }, 8000);
    if (STOP[r.status]) return { ok: false, code: r.status, error: STOP[r.status] };
    if (!r.ok || !r.json) return { ok: false, code: 502, error: 'Shovels answered ' + r.status + '.' };
    const items = arr(r.json.items); spentNow = items.length;
    const row = items.filter(function(x){ return s(x.id) === id; })[0] || items[0];
    const today = centralDay(D.now());
    await D.kvCas(K.STATUS, function(v){ v = obj(v); const sh = obj(v.shovels); sh.spent = trimLedger(sh.spent); sh.spent[today] = (sh.spent[today] || 0) + spentNow; sh.spent30 = spent30(sh.spent); v.shovels = sh; return v; });
    c = row ? contractorRow(row) : { name: '', none: true, at: nowIso() };
    c.by = clip(who, 80);
    await D.kvCas(K.CONTRACTORS, function(v){ v = obj(v); v[id] = c; return v; });
  }
  let n = 0;
  await D.kvCas(K.LEADS, function(cur){
    const list = arr(cur); let ch = false;
    list.forEach(function(p){ if (p.src === 'shovels' && p.contractorId === id) { applyContractor(p, c); n++; ch = true; } });
    return ch ? list : undefined;
  });
  return { ok: true, contractor: c, permits: n, spent: spentNow, cached: !spentNow };
}
async function zipSearch(q){
  q = clip(q, 40); if (!q) return { ok: false, code: 400, error: 'Type a city or ZIP.' };
  if (!shovelsKey()) return { ok: false, code: 400, error: 'Shovels is not connected (SHOVELS_API_KEY).' };
  const S = await settings(), st0 = obj(obj(await D.kvGet(K.STATUS)).shovels), size = Math.min(5, budgetLeft(S, st0));
  if (size < 1) return { ok: false, code: 402, error: 'The Shovels credit budget is used up.' };
  const r = await getJson(SHOVELS + '/zipcodes/search?' + new URLSearchParams({ q: q, size: String(size) }).toString(), { headers: shovelsHeaders() }, 8000);
  if (STOP[r.status]) return { ok: false, code: r.status, error: STOP[r.status] };
  if (!r.ok || !r.json) return { ok: false, code: 502, error: 'Shovels answered ' + r.status + '.' };
  const items = arr(r.json.items), today = centralDay(D.now());
  await D.kvCas(K.STATUS, function(v){ v = obj(v); const sh = obj(v.shovels); sh.spent = trimLedger(sh.spent); sh.spent[today] = (sh.spent[today] || 0) + items.length; sh.spent30 = spent30(sh.spent); v.shovels = sh; return v; });
  return { ok: true, items: items.map(function(z){ return { id: s(z.geo_id || z.id), zip: s(z.zip_code || z.name || z.geo_id), name: s(z.name || z.city), state: s(z.state) }; }), spent: items.length };
}

/* ── storing: one per source + permit id, newest first, the last 1500; what a person did is kept ── */
const SAME = ['type', 'subtype', 'desc', 'value', 'issued', 'filed', 'address', 'city', 'usState', 'zip', 'contractor', 'contractorPhone', 'contractorEmail', 'contractorWebsite', 'contractorLicense', 'contractorAddress', 'owner', 'yearBuilt', 'hint', 'bucket', 'nomatch'];
function sortKey(x){ return s(x.issued || x.filed || '').slice(0, 10) + '|' + s(x.firstSeen); }
/* ── NEARPERMIT: the state and city lists for Fayette, Tipton, Shelby, DeSoto and Germantown (_lib/permits-near.js), side by side, each at
   most once a day; one that fails never stops the others ── */
async function runNear(S, found, t0, ctx, prev, deadline){
  prev = obj(prev); const was = obj(prev.parts), now = D.now(), S2 = feedS(S, 'near'), parts = {};
  const st = { on: true, ok: false, lastRun: nowIso(), read: 0, matched: 0, error: '', lastOk: prev.lastOk || '', parts: parts };
  const io = { text: getText, json: getJson, UA: UA, paused: D.paused }, o = { since: centralDay(now - S2.maxAgeDays * 864e5), today: centralDay(now) };
  await Promise.all(NB.PARTS.map(async function(p){
    const w = obj(was[p.id]), r = parts[p.id] = { name: p.name, ok: false, at: nowIso(), read: 0, matched: 0, error: '' };
    if (w.ok && now - Date.parse(w.at) < 20 * 36e5) { parts[p.id] = Object.assign({}, w, { skipped: true }); return; }
    let timer = null;
    try {
      const rows = await Promise.race([NB.readPart(p, io, o), new Promise(function(a, b){ timer = setTimeout(function(){ b(new Error('took too long')); }, Math.max(1000, Math.min(20000, deadline - D.now() - 2000))); })]);
      rows.filter(Boolean).forEach(function(x){ r.read++; const c = P.classify(x, S2, now); if (c.match) { r.matched++; found.push(tag(x, c, ctx)); } }); r.ok = true;
    } catch (e) { r.error = clip(e && e.message || e, 120); if (e && e.wait) r.wait = true; }
    if (timer) clearTimeout(timer);
  }));
  const l = Object.keys(parts).map(function(k){ return parts[k]; }); l.forEach(function(x){ st.read += +x.read || 0; st.matched += +x.matched || 0; });
  st.ok = l.some(function(x){ return x.ok; }); if (st.ok) st.lastOk = st.lastRun; const bad = l.filter(function(x){ return !x.ok; });
  st.note = bad.map(function(x){ return x.name + ': ' + x.error; }).join(' · '); if (!st.ok) { st.error = clip(st.note, 300); st.note = ''; }
  st.ms = D.now() - t0; return st;
}

async function store(found){
  const added = { nashville: 0, shovels: 0, memphis: 0, littlerock: 0, collierville: 0, near: 0 };
  if (!found.length) return added;
  const at = nowIso();
  await D.kvCas(K.LEADS, function(cur){
    const list = arr(cur); const by = {}; list.forEach(function(x){ if (x.key) by[x.key] = x; });
    let changed = false; Object.keys(added).forEach(function(k){ added[k] = 0; });
    found.forEach(function(p){
      const k = P.keyOf(p), ex = by[k];
      if (ex) {
        const diff = SAME.some(function(f){ return JSON.stringify(ex[f]) !== JSON.stringify(p[f] == null ? ex[f] : p[f]); }) || JSON.stringify(ex.reasons) !== JSON.stringify(p.reasons);
        if (!diff) {   /* patch PERMITS3: a new score (it moves as a permit gets older) is kept without "updated" */
          if (SCORE_F.some(function(f){ return p[f] !== undefined && JSON.stringify(ex[f]) !== JSON.stringify(p[f]); })) { SCORE_F.forEach(function(f){ if (p[f] !== undefined) ex[f] = p[f]; }); ex.scoredAt = p.scoredAt; changed = true; }
          return;
        }
        Object.keys(p).forEach(function(f){ if (p[f] != null && p[f] !== '' && f !== 'state' && f !== 'firstSeen') ex[f] = p[f]; });
        if (!p.nomatch) { delete ex.nomatch; delete ex.why; }
        ex.updatedAt = at; changed = true; return;
      }
      const n = Object.assign({}, p, { key: k, state: 'new', firstSeen: at });
      list.push(n); by[k] = n; added[p.src] = (added[p.src] || 0) + 1; changed = true;
    });
    if (!changed) return undefined;
    list.sort(function(a, b){ const x = sortKey(a), y = sortKey(b); return x < y ? 1 : x > y ? -1 : 0; });
    return list.slice(0, KEEP);
  });
  return added;
}

/* ── 📥 importing a permit list (the browser reads the file and maps the columns; this stores it) ── */
const IMPORT_SOURCES = { shelby: 'Shelby County (Develop 901)', mscce: 'MSCCE records' };
function isoDate(v){
  const t = s(v); if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(t);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0'); }
  if (/^\d{5}(\.\d+)?$/.test(t) && +t > 30000 && +t < 70000) return new Date(Date.UTC(1899, 11, 30) + Math.round(+t) * 864e5).toISOString().slice(0, 10);   /* an Excel day number */
  const d = Date.parse(t); return isFinite(d) ? new Date(d).toISOString().slice(0, 10) : '';
}
function slug(v){ return s(v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'list'; }
function hashKey(t){ return require('crypto').createHash('sha1').update(String(t)).digest('hex').slice(0, 16); }
async function importRows(body, who){
  const kind = IMPORT_SOURCES[s(body.source)] ? s(body.source) : 'other';
  const label = kind === 'other' ? clip(body.sourceName, 60) || 'Imported list' : IMPORT_SOURCES[kind];
  const src = 'import:' + (kind === 'other' ? slug(label) : kind);
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
  if (!rows.length) return { ok: false, error: 'No rows to import.' };
  const S = await settings(), S2 = Object.assign({}, S, { maxAgeDays: 3650 });   /* a list can be weeks old: no age limit on imports */
  const now = D.now(), found = [], out = { ok: true, read: 0, matched: 0, skipped: 0, source: label }, ctx = await scoreCtx();
  rows.forEach(function(r){
    r = r && typeof r === 'object' ? r : {};
    const number = clip(r.number, 60), address = clip(r.address, 160);
    if (!number && !address) { out.skipped++; return; }
    const issued = isoDate(r.date), value = (function(){ const n = parseFloat(String(r.value == null ? '' : r.value).replace(/[$,\s]/g, '')); return isFinite(n) && n > 0 ? Math.round(n) : null; })();
    const p = { src: src, area: clip(r.city, 40) || (kind === 'other' ? label : 'Shelby County'), areaLong: label, id: number || 'h' + hashKey([address, issued, r.type].join('|')), number: number,
      type: clip(r.type, 120), subtype: '', desc: clip(r.desc, 900), value: value, issued: issued, filed: '', address: address, city: clip(r.city, 60), usState: clip(r.state, 2).toUpperCase() || 'TN',
      zip: s(r.zip).slice(0, 5), contractor: clip(r.contractor, 160), contractorPhone: clip(r.phone, 40), contractorEmail: /@/.test(s(r.email)) ? clip(r.email, 120) : '', owner: clip(r.owner, 160),
      status: clip(r.status, 40), imported: { at: nowIso(), by: clip(who.name || who.email, 80) }, link: '' };
    p.pulledBy = P.pulledByOf(p.contractor, p.owner);   /* patch PERMITS3 */
    if (body.all === true) p.keepAll = true;   /* "Import everything": the filters never hide these */
    out.read++;
    const c = P.classify(p, S2, now);
    if (c.match) { out.matched++; found.push(tag(p, c, ctx)); }
    else found.push(scored(Object.assign(p, { reasons: [], hint: 'construction', bucket: c.bucket, nomatch: true, why: c.why }), c, ctx));   /* the office chose this list: kept, under "Not matching the filters" */
  });
  const added = await store(found);
  out.added = (added[src] || 0); out.updated = out.read - out.added;
  try { await D.kvCas(K.STATUS, function(v){ v = obj(v); const im = obj(v.imports); im[src] = { label: label, at: nowIso(), by: clip(who.name || who.email, 80), read: out.read, matched: out.matched, added: out.added }; v.imports = im; return v; }); } catch (e) {}
  return out;
}

/* ── one run ── */
async function run(opts){
  opts = opts || {};
  const t0 = D.now(), deadline = t0 + (opts.budgetMs || 22000);
  /* one run at a time (the morning run and a "Run now" never both spend Shovels credits) */
  let mine = false, prevStatus = {};
  await D.kvCas(K.STATUS, function(v){
    v = obj(v); prevStatus = JSON.parse(JSON.stringify(v));
    if (v.running && D.now() - Date.parse(v.running.at) < 120000) return undefined;
    v.running = { at: nowIso(), by: s(opts.by) || 'schedule' }; mine = true; return v;
  });
  if (!mine) return { ok: false, busy: true, error: 'A permit scan is running right now — try again in a minute.', status: prevStatus };
  const S = await settings();
  const found = [];
  const out = {};
  const ctx = await scoreCtx();   /* patch PERMITS3: the active jobs, for the score */
  try {
    if (opts.shovelsOnly !== true) {   /* patch PERMITS3: the free feeds side by side */
      const off = { on: false, note: 'Turned off in ⚙ Filters.' };
      const got = await Promise.all([
        S.nashville.on ? runNashville(S, found, t0, ctx) : off,
        S.memphis.on ? runMemphis(S, found, t0, ctx) : off,
        S.littlerock.on ? runLittleRock(S, found, t0, ctx, prevStatus.littlerock) : off,
        S.collierville.on ? runCollierville(S, found, t0, ctx) : off,
        S.near.on ? runNear(S, found, t0, ctx, prevStatus.near, deadline) : off]);
      out.nashville = got[0]; out.memphis = got[1]; out.littlerock = got[2]; out.collierville = got[3]; out.near = got[4];
    }
    if (opts.nashvilleOnly !== true) out.shovels = await runShovels(S, found, prevStatus.shovels, deadline, t0, { manual: opts.manualShovels === true }, ctx);
  } catch (e) { out.error = clip(e && e.message || e, 200); }
  let added = { nashville: 0, shovels: 0, memphis: 0, littlerock: 0, collierville: 0, near: 0 };
  try { added = await store(found); } catch (e) { out.error = 'Could not save the permits (' + clip(e && e.message || e, 100) + ')'; }
  if (out.nashville && out.nashville.on !== false) out.nashville.added = added.nashville || 0;
  ['memphis', 'littlerock', 'collierville', 'near'].forEach(function(k){ if (out[k] && out[k].on !== false) out[k].added = added[k] || 0; });   /* patch PERMITS3 */
  if (out.shovels && out.shovels.lastPull && !out.shovels.skipped && !out.shovels.manualOnly) out.shovels.added = added.shovels || 0;
  let status = null;
  await D.kvCas(K.STATUS, function(v){
    v = obj(v);
    if (out.nashville) v.nashville = out.nashville;
    ['memphis', 'littlerock', 'collierville', 'near'].forEach(function(k){ if (out[k]) v[k] = out[k]; });   /* patch PERMITS3 */
    if (out.shovels) { const cur = obj(v.shovels); out.shovels.spent = Object.assign({}, obj(cur.spent), out.shovels.spent); out.shovels.spent30 = spent30(out.shovels.spent); v.shovels = out.shovels; }   /* a contractor look-up during the pull keeps its credits */
    v.lastRun = nowIso(); v.lastBy = s(opts.by) || 'schedule'; if (out.error) v.error = out.error; else delete v.error;
    delete v.running; status = v; return v;
  });
  return { ok: !out.error, status: status, added: added, found: found.length, error: out.error || '' };
}

/* patch PERMITS3: the sources, for the screens */
const SOURCES = { nashville: 'Nashville / Davidson Co. (Metro open data)', memphis: 'Memphis / Shelby Co. (Develop 901 open data)', littlerock: 'Little Rock (city permit file)', collierville: 'Collierville (development applications)', near: 'Fayette, Tipton, Shelby, DeSoto, Germantown (state and city land and plan-review lists)', shovels: 'Shovels (paid)' };
/* ── the CRM's calls ── */
async function staffAction(body, who, headers){
  const action = s(body.action);
  const admin = who.admin === true || who.office === true;
  if (action === 'list') {
    const [items, st, S] = await Promise.all([D.kvGet(K.LEADS), D.kvGet(K.STATUS), settings()]);
    const all = arr(items), n = { new: 0, lead: 0, dismissed: 0, filtered: 0 };
    /* the filters of today on everything stored: what no longer fits is marked "filtered" (shown only under "Not matching");
       a list imported with "import everything" and a permit a person made a lead stay as they are */
    const Sx = Object.assign({}, S, { maxAgeDays: 3650 }), nowMs = D.now(), ctx = await scoreCtx();
    all.forEach(function(x){
      let c = null;
      if (!x.keepAll && x.state !== 'lead') { c = P.classify(x, Sx, nowMs); if (c.match) { x.reasons = c.reasons; x.hint = c.hint; x.bucket = c.bucket; x.cos = c.cos || [c.hint]; x.category = c.category || ''; x.envWords = c.envWords || []; delete x.nomatch; delete x.filtered; } else { x.filtered = c.why; } }
      else if (!x.nomatch) { c = P.classify(x, Sx, nowMs); c.match = true; }   /* a lead / an "import everything" row: scored as a match */
      if (c) scored(x, x.filtered || x.nomatch ? Object.assign({}, c, { match: false }) : c, ctx);   /* patch PERMITS3: today's score (it moves with the age) */
      if (x.filtered || x.nomatch) n.filtered++; else n[x.state] = (n[x.state] || 0) + 1;
    });
    if (s(body.sort) === 'score') all.sort(function(a, b){ return ((+b.score || 0) - (+a.score || 0)) || (sortKey(a) < sortKey(b) ? 1 : sortKey(a) > sortKey(b) ? -1 : 0); });   /* patch PERMITS3: the best first */
    const stO = obj(st); if (stO.shovels) { stO.shovels = Object.assign({}, stO.shovels, { spent30: spent30(stO.shovels.spent), left: budgetLeft(S, stO.shovels) }); delete stO.shovels.zips; }
    return reply(200, headers, { ok: true, items: all.slice(0, Math.min(LIST_MAX, +body.limit || LIST_MAX)), total: all.length, counts: n, status: stO, settings: S,
      active: { nashville: S.nashville.on, memphis: S.memphis.on, littlerock: S.littlerock.on, collierville: S.collierville.on, near: S.near.on, shovels: !!shovelsKey() && S.shovels.on }, shovelsConfigured: !!shovelsKey(), admin: admin,
      kinds: P.KIND_LABEL, sources: SOURCES });
  }
  if (action === 'run') {   /* ↻ Run now: Nashville (free); Shovels only when its daily pull is on and has not run today */
    const r = await run({ by: s(who.email) || 'staff', budgetMs: 8500 });
    return reply(r.busy ? 409 : 200, headers, r);
  }
  if (action === 'shovels-preview') {   /* free: no call to Shovels */
    const [S, st] = await Promise.all([settings(), D.kvGet(K.STATUS)]); const sh = obj(obj(st).shovels), left = budgetLeft(S, sh), pl = plan(S, sh);
    const ask = pl.filter(function(z){ return !z.upToDate; });
    return reply(200, headers, { ok: true, configured: !!shovelsKey(), maxCredits: Math.min(S.shovels.perRun, left), perRun: S.shovels.perRun, budget: S.shovels.budget, spent30: spent30(sh.spent), left: left, usage: sh.usage || null,
      zips: ask.slice(0, 60), upToDate: pl.length - ask.length, search: { tags: S.shovels.tags, q: S.shovels.q, minJobValue: S.shovels.minJobValue, windowDays: S.shovels.windowDays } });
  }
  if (action === 'shovels-pull') {   /* "Pull from Shovels now" — never more than the per-pull cap or what is left of the budget */
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can pull from Shovels (it uses credits).' });
    if (body.confirm !== true) return reply(400, headers, { ok: false, error: 'Look at the estimate first (it uses credits).' });
    const r = await run({ by: s(who.email) || 'staff', budgetMs: 8500, shovelsOnly: true, manualShovels: true });
    return reply(r.busy ? 409 : 200, headers, r);
  }
  if (action === 'contractor-lookup') {   /* "Get phone / e-mail": 1 credit the first time, free after that */
    const r = await contractorLookup(body.contractorId, who.name || who.email);
    return reply(r.ok ? 200 : (r.code || 400), headers, r);
  }
  if (action === 'zip-search') {   /* only when a person asks: uses a credit per ZIP found */
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can search Shovels (it uses credits).' });
    if (body.confirm !== true) return reply(400, headers, { ok: false, error: 'This uses Shovels credits — confirm first.' });
    const r = await zipSearch(body.q);
    return reply(r.ok ? 200 : (r.code || 400), headers, r);
  }
  if (action === 'settings-get') { const S0 = await settings(); return reply(200, headers, { ok: true, settings: S0, defaults: P.defaults(), include: P.INCLUDE, uses: P.USES.map(function(u){ return [u[0], u[1]]; }), zipGroups: P.allGroups(S0), builtInGroups: P.ZIP_GROUPS.length, tags: P.SHOVELS_TAGS, admin: admin, shovelsConfigured: !!shovelsKey(), dodgeConfigured: !!D.env('DODGE_API_KEY'), kinds: P.KIND_LABEL, sources: SOURCES }); }
  if (action === 'areas-set') {   /* patch PERMITS3: Owner setup → 🏗️ Permit areas (an admin's own counties / ZIPs; a ticked group's ZIPs go on the Shovels list) */
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can change the permit areas.' });
    const cur = await settings(), custom = body.custom === undefined ? cur.customGroups : P.groupsClean(body.custom), on = body.on && typeof body.on === 'object' ? body.on : {};
    let zips = cur.shovels.zips.slice();
    P.allGroups({ customGroups: custom }).forEach(function(g){
      const v = on[g[0]];
      if (v === true) g[1].forEach(function(z){ if (zips.indexOf(z) < 0) zips.push(z); });
      else if (v === false) zips = zips.filter(function(z){ return g[1].indexOf(z) < 0; });
    });
    custom.forEach(function(g){ if (typeof on[g[0]] === 'boolean') g[2] = on[g[0]]; });
    const S = P.clean(Object.assign({}, cur, { customGroups: custom, shovels: Object.assign({}, cur.shovels, { zips: zips }) }));
    S.updatedAt = nowIso(); S.updatedBy = clip(who.name || who.email, 80);
    await D.kvCas(K.SETTINGS, function(){ return S; });
    return reply(200, headers, { ok: true, settings: S, zipGroups: P.allGroups(S) });
  }
  if (action === 'import') {   /* 📥 a permit list a person downloaded (Develop 901 / Accela, an MSCCE records reply …) */
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can import permits.' });
    const r = await importRows(body, who);
    return reply(r.ok ? 200 : 400, headers, r);
  }
  if (/^mscce-/.test(action)) {   /* the MSCCE monthly public-records request (Owner setup) */
    const R = require('./_lib/permit-records.js');
    if (action === 'mscce-get' || action === 'mscce-preview') { const c = await R.cfg(), m = R.letter(c); return reply(200, headers, { ok: true, cfg: c, preview: { subject: m.subject, text: m.text, month: m.month }, phone: R.MSCCE_PHONE, replyInbox: R.REPLY_INBOX, mailReady: !!D.env('RESEND_API_KEY') }); }
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can change the MSCCE request.' });
    if (action === 'mscce-set') {
      let out = null;
      await D.kvCas(R.KEY, function(v){ const cur = R.clean(v), nv = body.cfg && typeof body.cfg === 'object' ? body.cfg : {};
        out = R.clean(Object.assign({}, cur, { on: nv.on === true, to: nv.to == null ? cur.to : nv.to, from: nv.from == null ? cur.from : nv.from, replyTo: nv.replyTo == null ? cur.replyTo : nv.replyTo, sent: cur.sent, replies: cur.replies, updatedAt: nowIso(), updatedBy: clip(who.name || who.email, 80) }));
        if (out.on && !out.to) out.on = false;   /* never on without an address */
        return out; });
      return reply(200, headers, { ok: true, cfg: out });
    }
    if (action === 'mscce-send') {
      if (body.confirm !== true) return reply(400, headers, { ok: false, error: 'Look at the preview first.' });
      const r = await R.send({ manual: true, by: who.name || who.email });
      return reply(r.ok ? 200 : 400, headers, r);
    }
  }
  if (action === 'settings-set') {
    if (!admin) return reply(403, headers, { ok: false, error: 'Only an owner, an admin or the office can change the permit filters.' });
    const cur = await settings(), nv = body.settings && typeof body.settings === 'object' ? body.settings : {};
    const S = P.clean(Object.assign({}, cur, nv, { nashville: Object.assign({}, cur.nashville, nv.nashville || {}), memphis: Object.assign({}, cur.memphis, nv.memphis || {}), littlerock: Object.assign({}, cur.littlerock, nv.littlerock || {}), collierville: Object.assign({}, cur.collierville, nv.collierville || {}), near: Object.assign({}, cur.near, nv.near || {}), shovels: Object.assign({}, cur.shovels, nv.shovels || {}) }));   /* ⚙ Filters and Integrations → Shovels each send their own part (PERMITS3: + the new feeds) */
    S.updatedAt = nowIso(); S.updatedBy = clip(who.name || who.email, 80);
    await D.kvCas(K.SETTINGS, function(){ return S; });
    return reply(200, headers, { ok: true, settings: S });
  }
  if (action === 'set-state') {
    const id = s(body.id), state = s(body.state);
    if (!id || ['lead', 'dismissed', 'new'].indexOf(state) < 0) return reply(400, headers, { ok: false, error: 'Bad request' });
    let item = null;
    await D.kvCas(K.LEADS, function(cur){
      const list = arr(cur), x = list.find(function(y){ return y.key === id; }); if (!x) return undefined;
      x.state = state; x.stateBy = clip(who.name || who.email, 80); x.stateAt = nowIso();
      if (state === 'lead' && s(body.leadId)) x.leadId = clip(body.leadId, 80);
      if (state === 'new') delete x.leadId;
      item = x; return list;
    });
    if (!item) return reply(404, headers, { ok: false, error: 'That permit is not on the list any more.' });
    return reply(200, headers, { ok: true, item: item });
  }
  return reply(400, headers, { ok: false, error: 'Bad request' });
}

exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  const q = event.queryStringParameters || {};
  try {
    if (event.httpMethod === 'GET' && q.ping === '1') return reply(200, headers, { ok: true, service: 'GrayCo permit watch' });
    if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
    if (String(event.body || '').length > 4000000) return reply(413, headers, { ok: false, error: 'Too big — import the list in smaller parts.' });
    let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
    const who = await D.staffAuth(event); if (!who || !who.ok) return reply((who && who.code) || 401, headers, { ok: false, error: (who && who.error) || 'Sign in first.' });
    return await staffAction(body, who, headers);
  } catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong: ' + clip(e && e.message || e, 120) }); }
};
exports.run = run;
exports._test = { runMemphis: runMemphis, runLittleRock: runLittleRock, runCollierville: runCollierville, runNear: runNear, NB: NB, getText: getText, SOURCES: SOURCES, nashWhere: nashWhere, importRows: importRows, D: D, K: K, run: run, store: store, runNashville: runNashville, runShovels: runShovels, plan: plan, budgetLeft: budgetLeft, spent30: spent30, contractorLookup: contractorLookup, centralDay: centralDay, STOP: STOP, KEEP: KEEP };
