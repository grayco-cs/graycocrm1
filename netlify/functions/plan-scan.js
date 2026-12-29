// netlify/functions/plan-scan.js — patch PLANSCAN: 🏛 Planning pipeline (owner 12/9: "Can we scan city planning commissions every week for
// what jobs are being planned and going through the steps. I want to do anything within 150 miles of Memphis, Little Rock and Nashville.")
// The pieces: _lib/planscan.js (jurisdictions, extraction, the step history and merging), _lib/planscan-adapters.js (one reader per agenda
// platform), plan-scan-scheduled.js (Sunday early morning, netlify.toml) → plan-scan-background.js (the slow part, ≤ 13 min a pass; the
// week's queue continues on the next Sunday pass). This file: the run itself and the CRM's calls. It has no schedule (a scheduled
// function cannot be called by its URL in production).
//
// STAFF (CRM sign-in + gc_staff; admins, the office and estimators — by role, never a name), POST {action, …}:
//   list                               → { items, counts, status, canEdit }
//   coverage                           → { rows (every jurisdiction in the radius: platform, last scan, error), totals }
//   set-state {key, state: 'lead'|'archived'|'new', leadId?}
//   source-set {id, platform, url, client?, viewId?, off?}   (admins / office) an agenda address for a jurisdiction
//   run                                (admins / office) hands a pass to plan-scan-background
// Caps (env, optional): PLANSCAN_MAX_PLACES (per pass, 90), PLANSCAN_MAX_DOCS (per pass, 160), PLANSCAN_MAX_AI (AI reads per pass, 40),
// PLANSCAN_WEEK_AI (per week, 150), PLANSCAN_MAX_PDF_MB (8). PLANSCAN_OFF=1 stops the weekly run. The AI reads only with
// ANTHROPIC_API_KEY; without it the plain reader (_lib/planscan.js heuristic) still finds the projects in well-written agenda items.
// NEVER contacts anyone (no e-mail / text / call to an applicant, engineer or city). Reads only public pages: robots.txt is honoured,
// one request at a time per site with a pause, a generic client name, no personal details in any header.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
const crypto = require('crypto');
const PS = require('./_lib/planscan.js');
const AD = require('./_lib/planscan-adapters.js');
const ST = require('./_lib/planscan-state.js');   /* PLANSCAN2: the State Building Commission + STREAM */
const NP = require('./_lib/planscan-near.js');   /* NEARPLAN: city maps, Downtown Memphis, EDGE, the airport, state colleges in design */
const MS = require('./_lib/planscan-ms.js');   /* OXFORD: Mississippi state work near Oxford (IHL board books, Bureau of Building in-design lists) */
const { K, s, low, arr, obj, clip } = PS;
const UA = 'Mozilla/5.0 (compatible; agenda-reader/1.0; read-only)';
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function inbox(){ return require('./bid-inbox.js'); }
function core(){ return require('./portal.js')._core; }
/* everything that reaches outside goes through D (the tests swap it) */
const D = {
  fetch: (u, o) => fetch(u, o),
  kvGet: k => inbox()._lib.kvGet(k),
  kvCas: (k, f) => inbox()._lib.kvCas(k, f),
  staffAuth: e => inbox()._test.staffAuth(e),
  isEstimator: async e => { try { const r = await inbox()._lib.sb('gc_staff?select=profile,role,title&email=eq.' + encodeURIComponent(low(e))); if (!r.ok) return false; const row = arr(await r.json())[0]; return !!row && /estimat/i.test([row.profile, row.role, row.title].map(s).join(' ')); } catch (x) { return false; } },
  env: k => (process.env[k] == null ? '' : String(process.env[k]).trim()),
  now: () => Date.now(),
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  ai: opts => require('./_lib/ai.js').ask(opts),
  aiReady: () => require('./_lib/ai.js').ready(),
  pdfText: (buf, o) => require('./_lib/pdftext.js').text(buf, o),
  ocrRead: (buf, o) => require('./_lib/dbaocr.js').read(buf, o),   /* ARPLAN2: the DBA monthly report's scanned State Reviews table */
  ocrPages: (buf, o) => require('./_lib/dbaocr.js').readText(buf, o),   /* NEARPLAN: a small town's scanned agenda */
  users: async () => arr((await core().kvRead(['users'])).users),
  post: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); return core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); },
  routing: async () => require('./_lib/route.js').settings(),
  once: key => require('./_lib/route.js').once(key),
  autoOn: async () => { try { return await require('./_lib/automations.js').isOn('planning_scan'); } catch (e) { return true; } },
  kick: async why => kickBackground(why)
};
function nowIso(){ return new Date(D.now()).toISOString(); }
function day(ms){ return new Date(ms).toISOString().slice(0, 10); }
function capN(k, d){ const n = parseInt(D.env(k), 10); return isFinite(n) && n > 0 ? n : d; }

/* ── fetching, politely ── */
function newCtx(opts){
  const robots = {}, last = {}, delay = {}, stats = { requests: 0, bytes: 0, blocked: 0 };
  const robotsAllows = require('./bid-watch.js')._test.robotsAllows;
  async function raw(url, o){
    const host = new URL(url).host, wait = (last[host] || 0) + Math.max(opts.gapMs == null ? 1500 : opts.gapMs, delay[host] || 0) - D.now();
    if (wait > 0) await D.sleep(wait);
    last[host] = D.now(); stats.requests++;
    let ctl = null, timer = null; try { ctl = new AbortController(); timer = setTimeout(() => { try { ctl.abort(); } catch (e) {} }, o.ms || 20000); } catch (e) {}
    try {
      const r = await D.fetch(url, { headers: { 'User-Agent': UA, Accept: o.json ? 'application/json' : 'text/html,application/pdf,application/xml;q=0.9,*/*;q=0.5' }, redirect: 'follow', signal: ctl ? ctl.signal : undefined });
      const len = +((r.headers && r.headers.get && r.headers.get('content-length')) || 0), max = (o.maxMb || capN('PLANSCAN_MAX_PDF_MB', 8)) * 1048576;
      if (len > max) return { status: r.status, tooBig: true };
      const buf = Buffer.from(await r.arrayBuffer()); stats.bytes += buf.length;
      if (buf.length > max) return { status: r.status, tooBig: true };
      const out = { status: r.status, buf, ct: s(r.headers && r.headers.get && r.headers.get('content-type')) };
      if (o.json) { try { out.json = JSON.parse(buf.toString('utf8')); } catch (e) { out.json = null; } }
      else if (!o.bin) out.text = buf.toString('utf8');
      return out;
    } catch (e) { return { status: 0, why: e && e.name === 'AbortError' ? 'timed out' : 'unreachable' }; }
    finally { if (timer) clearTimeout(timer); }
  }
  async function get(url, o){
    o = o || {};
    let u; try { u = new URL(url); } catch (e) { return { status: 0, why: 'bad address' }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { status: 0, why: 'bad address' };
    if (!/(^|\.)api\.civicclerk\.com$|^webapi\.legistar\.com$/.test(u.host)) {   /* the two public APIs publish no robots.txt for their API hosts */
      if (robots[u.host] === undefined) { const r = await raw(u.origin + '/robots.txt', { ms: 10000 }); robots[u.host] = r.status === 200 && /user-agent/i.test(s(r.text)) ? s(r.text) : '';
        const cd = /^\s*crawl-delay\s*:\s*(\d+(?:\.\d+)?)/im.exec(robots[u.host]); if (cd) delay[u.host] = Math.min(30, +cd[1]) * 1000; }   /* ARPLAN2: a site's Crawl-delay (sas.arkansas.gov asks 10 s) */
      if (!robotsAllows(robots[u.host], u.pathname + u.search)) { stats.blocked++; return { status: 0, robots: true, why: 'robots.txt asks robots not to read it' }; }
    }
    return raw(url, o);
  }
  return { get, stats };
}

/* ── one document → projects ── */
function textOf(r){
  if (!r || !r.buf) return '';
  if (r.buf.slice(0, 5).toString('latin1') === '%PDF-') return D.pdfText(r.buf, { maxChars: 250000 }) || '';
  return AD.htmlText(r.buf.toString('utf8')).slice(0, 250000);
}
async function extract(items, meta, budget){
  const cand = items.filter(t => PS.candidate(t.text || t)).slice(0, 60);
  if (!cand.length) return { projects: [], ai: false };
  const texts = cand.map(t => clip(t.text || t, 2400));
  let projects = null, ai = false;
  if (budget.ai > 0 && D.aiReady()) {
    let chunk = [], size = 0; const chunks = [];
    texts.forEach((t, i) => { if (size + t.length > 22000 && chunk.length) { chunks.push(chunk); chunk = []; size = 0; } chunk.push(i); size += t.length; });
    if (chunk.length) chunks.push(chunk);
    projects = [];
    for (const ch of chunks) {
      if (budget.ai <= 0) { projects = null; break; }
      budget.ai--; budget.aiUsed++;
      const its = ch.map(i => texts[i]);
      const r = await D.ai({ system: PS.AI_SYSTEM, content: [{ type: 'text', text: PS.aiPrompt(meta, its) }], tool: PS.AI_TOOL, maxTokens: 6000, timeoutMs: 60000 });
      if (!r || !r.ok || !r.out) { projects = null; break; }
      ai = true;
      PS.fromAi(r.out, its, meta).forEach(p => { const k = ch[Math.max(0, (Math.round(+(arr(obj(r.out).projects).find(x => s(x.name) === p.name) || {}).item) || 1) - 1)]; p._i = k; projects.push(p); });
    }
  }
  if (!projects) { ai = false; projects = []; cand.forEach((t, i) => { const p = PS.heuristic(t.text || t, { kind: meta.kind, caseNo: t.caseNo }); if (p) { p._i = i; projects.push(p); } }); }
  projects.forEach(p => { const it = cand[p._i] || {}; p.url = s(it.url) || meta.url; if (!arr(p.caseNos).length && it.caseNo) p.caseNos = [it.caseNo]; delete p._i; });
  return { projects, ai };
}

/* ── one pass ── */
async function run(opts){
  opts = opts || {};
  const t0 = D.now(), deadline = t0 + (opts.budgetMs || 25000), week = PS.weekId(t0);
  let mine = false, st0 = {};
  await D.kvCas(K.STATUS, v => { v = obj(v); st0 = JSON.parse(JSON.stringify(v)); if (v.running && D.now() - Date.parse(v.running.at) < 20 * 60e3) return undefined; v.running = { at: nowIso(), by: s(opts.by) || 'schedule' }; mine = true; return v; });
  if (!mine) return { ok: false, busy: true, error: 'A planning scan is running right now.' };
  const overrides = obj(await D.kvGet(K.SOURCES));
  const cov = PS.coverage(overrides), byId = {}; cov.forEach(p => { byId[p.id] = p; });
  let queue = st0.week === week && Array.isArray(st0.queue) ? st0.queue.filter(id => byId[id] && byId[id].covered) : null;
  const prio = id => { const i = PS.PRIORITY.indexOf(id); return i < 0 ? 1e6 : i; };   /* PLANSCAN2: Mississippi / Arkansas next to Memphis first, every week */
  if (!queue || opts.fresh) queue = cov.filter(p => p.covered).sort((a, b) => (prio(a.id) - prio(b.id)) || (b.pop - a.pop)).map(p => p.id);
  if (opts.only) queue = arr(opts.only).filter(id => byId[id] && byId[id].covered);
  const prevPlaces = obj(st0.places), cache = obj(await D.kvGet(K.CACHE));
  const weekAiUsed = st0.week === week ? (+st0.weekAi || 0) : 0;
  const budget = { ai: Math.max(0, Math.min(capN('PLANSCAN_MAX_AI', 40), capN('PLANSCAN_WEEK_AI', 150) - weekAiUsed)), aiUsed: 0, docs: capN('PLANSCAN_MAX_DOCS', 160) };
  const ctx = newCtx({ gapMs: opts.gapMs });
  const found = [], placeOut = {}, cacheNew = {}, maxPlaces = capN('PLANSCAN_MAX_PLACES', 90);
  let n = 0, docsRead = 0, stateOut = null, ocrLeft = 6;
  if (!opts.only && (st0.stateWeek !== week || opts.fresh) || opts.state === true) {
    try { stateOut = await stateScan(ctx, cache, cacheNew, budget, found, { t0, first: !st0.stateWeek, deadline, reread: opts.reread === true }); docsRead += stateOut.read; }
    catch (e) { stateOut = { at: nowIso(), ok: false, error: clip(e && e.message || e, 160), docs: 0, read: 0, projects: 0 }; }
    /*OXFORD*/ try { const mo = await msNearOxford(ctx, cache, cacheNew, budget, found, { t0, deadline, reread: opts.reread === true }); docsRead += mo.read;
      if (stateOut) { stateOut.ms = { docs: mo.docs, read: mo.read, projects: mo.projects, error: mo.error, partial: !!mo.partial }; stateOut.projects = (+stateOut.projects || 0) + mo.projects; stateOut.sources = arr(stateOut.sources).concat(mo.sources); } }
    catch (e) { if (stateOut) stateOut.ms = { error: clip(e && e.message || e, 160) }; }
    /*NEARPLAN*/ try { const no = await NP.scan(ctx, cache, cacheNew, found, { t0, now: D.now, deadline, places: cov }); if (stateOut) { stateOut.near = { read: no.read, projects: no.projects, error: no.error, left: no.left }; stateOut.projects = (+stateOut.projects || 0) + no.projects; stateOut.sources = arr(stateOut.sources).concat(no.sources); } }
    catch (e) { if (stateOut) stateOut.near = { error: clip(e && e.message || e, 160) }; }
  }
  while (queue.length && n < maxPlaces && budget.docs > 0 && D.now() < deadline - 20000) {
    const id = queue.shift(), p = byId[id]; n++;
    const calm = !!p.src.rev && obj(prevPlaces[id]).rev !== p.src.rev, first = calm || !prevPlaces[id] || !prevPlaces[id].at;   /* NEARPLAN: a new page of a place: looks back further, comes in quietly */
    const win = { from: day(t0 - (calm ? 75 : first ? 35 : 21) * 864e5), to: day(t0 + 45 * 864e5) };
    const out = { at: nowIso(), platform: p.src.platform, docs: 0, read: 0, projects: 0, ok: true, error: '' }; if (p.src.rev) out.rev = p.src.rev;
    try {
      const all = await AD.list(p.src, p, Object.assign({ get: ctx.get, maxEvents: 10, year: day(t0).slice(0, 4) }, win)), docs = all.sort((a, b) => s(b.date || b.month).localeCompare(s(a.date || a.month))).slice(0, p.src.also.length || p.src.platform === 'archive' ? 14 : 8); if (all.warn) out.error = all.warn;
      out.docs = docs.length;
      for (const d of docs) {
        if (budget.docs <= 0 || D.now() > deadline - 15000) { out.partial = true; break; }
        const meta = { placeName: p.name, st: p.st, body: d.body, date: d.date, kind: d.kind, url: d.url };
        let items = [], h = '';
        if (Array.isArray(d.items) && !d.fetch) { h = PS.sha(s(d.hashBasis) || JSON.stringify(d.items)); items = d.items; }
        else {
          const ck = d.fetch, c0 = obj(cache[ck]);
          if (c0.h && c0.final && opts.reread !== true) continue;   /* a final document read before: never again */
          const r = await ctx.get(d.fetch, { bin: true, maxMb: p.src.platform === 'archive' ? 20 : 0, ms: p.src.platform === 'archive' ? 60000 : 20000 }); budget.docs--;
          if (r.robots) { out.error = 'robots.txt asks robots not to read ' + new URL(d.fetch).host; continue; }
          if (r.tooBig) { out.error = 'a document over the size cap was skipped'; continue; }
          if (r.status !== 200 || !r.buf) { out.error = 'a document answered ' + (r.status || r.why || 'nothing'); continue; }
          h = PS.sha(r.buf);
          if (c0.h === h && opts.reread !== true) { cacheNew[ck] = Object.assign({}, c0, { seen: nowIso() }); continue; }   /* unchanged since last read */
          let text = textOf(r);
          if (!text && p.src.ocr && ocrLeft > 0 && D.now() < deadline - 3 * 60e3) {   /* NEARPLAN: a scanned agenda: its first pages are read by OCR, a few papers a pass */
            ocrLeft--; const t = obj(await D.ocrPages(r.buf, { pages: 3, deadline: Math.min(deadline - 60e3, D.now() + 90e3) })); text = s(t.text); if (!text && t.error) out.error = out.error || 'a scanned paper: ' + clip(t.error, 100);
          } else if (!text && p.src.ocr) { out.error = out.error || 'a scanned paper waits for the next look'; out.partial = true; continue; }
          if (!d.date && text) { d.date = AD.dateIn(text.slice(0, 1500)); meta.date = d.date; }   /* the archive's list says only the month */
          if (!text) { cacheNew[ck] = { h, at: nowIso(), n: 0, why: 'no text (scanned?)', final: d.kind === 'minutes' }; out.error = out.error || 'a document had no text to read (a scanned PDF)'; continue; }
          items = PS.splitItems(text).map(t => ({ text: t }));
        }
        const ck = d.fetch || d.id;
        if (!d.fetch && obj(cache[ck]).h === h && opts.reread !== true) { cacheNew[ck] = Object.assign({}, obj(cache[ck]), { seen: nowIso() }); continue; }
        if (!d.fetch) budget.docs--;
        docsRead++; out.read++;
        const ex = await extract(items, meta, budget);
        ex.projects.forEach(x => { found.push(Object.assign(x, { place: p.id, placeName: p.name, county: p.kind === 'county' ? p.name : '', st: p.st, metro: p.metro, mi: p.mi, lat: p.lat, lon: p.lon, body: d.body, date: d.date, kind: d.kind, docTitle: d.title, url: x.url || d.url }, calm ? { calm: true } : {})); });
        out.projects += ex.projects.length;
        cacheNew[ck] = { h, at: nowIso(), n: ex.projects.length, ai: ex.ai, final: d.kind === 'minutes' };
      }
    } catch (e) { out.ok = false; out.error = clip(e && e.message || e, 160); }
    placeOut[id] = out;
  }
  /* save: the projects (merged), the cache, the status */
  let added = [], updated = [], calmed = [];
  try {
    await D.kvCas(K.PROJECTS, cur => { const m = PS.merge(cur, found, nowIso()); added = m.added; updated = m.updated; calmed = arr(m.calm); return (m.added.length || m.updated.length) ? m.list : undefined; });
  } catch (e) { return finish({ error: 'Could not save the projects (' + clip(e && e.message || e, 100) + ')' }); }
  try { await D.kvCas(K.CACHE, cur => { const c = Object.assign(obj(cur), cacheNew); const ks = Object.keys(c); if (ks.length > PS.CACHE_KEEP) ks.sort((a, b) => s(c[a].seen || c[a].at).localeCompare(s(c[b].seen || c[b].at))).slice(0, ks.length - PS.CACHE_KEEP).forEach(k => { delete c[k]; }); return c; }); } catch (e) {}
  return finish({});
  async function finish(extra){
    const done = queue.length === 0;
    let status = null, notice = null;
    await D.kvCas(K.STATUS, v => {
      v = obj(v);
      if (v.week !== week) { v.week = week; v.weekAi = 0; v.weekAdded = []; v.weekUpdated = 0; }
      v.queue = queue; v.places = Object.assign(obj(v.places), placeOut);
      if (stateOut) { v.state = stateOut; if (stateOut.ok !== false) v.stateWeek = week; }   /* PLANSCAN2 */ v.weekAi = (+v.weekAi || 0) + budget.aiUsed;
      v.weekAdded = arr(v.weekAdded).concat(added.filter(k => calmed.indexOf(k) < 0)).slice(-500); v.weekUpdated = (+v.weekUpdated || 0) + updated.length;
      const runRec = { at: nowIso(), by: s(opts.by) || 'schedule', places: Object.keys(placeOut).length, docs: docsRead, requests: ctx.stats.requests, mb: Math.round(ctx.stats.bytes / 1048576 * 10) / 10, ai: budget.aiUsed, added: added.length, updated: updated.length, errors: Object.keys(placeOut).filter(k => placeOut[k].error).length, left: queue.length, ms: D.now() - t0 };
      if (extra.error) runRec.error = extra.error;
      v.runs = arr(v.runs).concat([runRec]).slice(-12); v.lastRun = runRec.at; delete v.running; status = v; return v;
    });
    if (!extra.error && (done || opts.final)) { try { notice = await weeklyNotice(status, week); } catch (e) { notice = { error: clip(e && e.message, 100) }; } }
    if (notice && (notice.sent || notice.dup)) { try { await D.kvCas(K.STATUS, v => { v = obj(v); v.noticeWeek = week; return v; }); } catch (e) {} }
    return { ok: !extra.error, error: extra.error || '', places: Object.keys(placeOut).length, docs: docsRead, ai: budget.aiUsed, added: added.length, updated: updated.length, left: queue.length, notice, stats: ctx.stats };
  }
}

/* ── PLANSCAN2: the State Building Commission's agendas + minutes, and the STREAM bid list (one record per SBC number); MS PPRB; AR AHECB (ARPLAN);
   AR Legislative Council reports + the DBA monthly report's State Reviews by OCR (ARPLAN2) ── */
async function stateScan(ctx, cache, cacheNew, budget, found, o){
  const out = { at: nowIso(), ok: true, docs: 0, read: 0, projects: 0, error: '', sources: [] };
  const from = day(o.t0 - (o.first ? 120 : 45) * 864e5), docs = [];
  for (const [page, kind] of [[ST.AGENDA_PAGE, 'agenda'], [ST.MINUTES_PAGE, 'minutes']]) {
    const r = await ctx.get(page);
    if (r.status !== 200 || !r.text) { out.error = 'the State Architect\'s ' + kind + ' page answered ' + (r.status || r.why || 'nothing'); out.sources.push({ url: page, ok: false }); continue; }
    out.sources.push({ url: page, ok: true });
    ST.sbcDocs(r.text, page, kind).filter(d => d.date >= from).forEach(d => docs.push(d));
  }
  { const r = await ctx.get(ST.MS_PPRB_PAGE);   /* Mississippi: the PPRB agenda's Bureau of Building designer contracts */
    if (r.status !== 200 || !r.text) { out.sources.push({ url: ST.MS_PPRB_PAGE, ok: false }); out.error = out.error || 'the Mississippi PPRB agenda page answered ' + (r.status || r.why || 'nothing'); }
    else { out.sources.push({ url: ST.MS_PPRB_PAGE, ok: true }); ST.msDocs(r.text, ST.MS_PPRB_PAGE).filter(d => d.date >= from).slice(0, 3).forEach(d => { d.ms = true; docs.push(d); }); } }
  const arDocs = [];
  { const r = await ctx.get(ST.AR_AHECB_PAGE);   /* ARPLAN — Arkansas: the Higher Education Coordinating Board's quarterly agenda books + minutes */
    if (r.status !== 200 || !r.text) { out.sources.push({ url: ST.AR_AHECB_PAGE, ok: false }); out.error = out.error || 'the Arkansas Higher Education Coordinating Board page answered ' + (r.status || r.why || 'nothing'); }
    else { out.sources.push({ url: ST.AR_AHECB_PAGE, ok: true }); const arFirst = !Object.keys(obj(cache)).some(k => k.indexOf('https://adhe.edu/') === 0), fromAr = day(o.t0 - (arFirst ? 400 : 200) * 864e5);   /* it meets four times a year; the first pass looks back a year */
      ST.arDocs(r.text, ST.AR_AHECB_PAGE).filter(d => d.date >= fromAr).sort((a, b) => b.date.localeCompare(a.date)).slice(0, arFirst ? 12 : 4).forEach(d => { d.ar = true; arDocs.push(d); }); } }
  /* ARPLAN2 — Arkansas's other state agencies: the Legislative Council's meeting page (Review Subcommittee + PEER reports, the DBA
     monthly report) and the DBA's own Forms & Resources page (the newest monthly report, sometimes posted before the meeting) */
  const alcDocs = [];
  { const r = await ctx.get(ST.AR_ALC_PAGE);
    if (r.status !== 200 || !r.text) { out.sources.push({ url: ST.AR_ALC_PAGE, ok: false }); out.error = out.error || 'the Arkansas Legislative Council meetings page answered ' + (r.status || r.why || 'nothing'); }
    else { out.sources.push({ url: ST.AR_ALC_PAGE, ok: true }); const fromAl = day(o.t0 - 100 * 864e5);   /* monthly: the last three meetings (a report already read is skipped without a fetch; one left over by the OCR limit is read next pass) */
      ST.alcDocs(r.text, ST.AR_ALC_PAGE).filter(d => d.meeting >= fromAl).sort((a, b) => b.meeting.localeCompare(a.meeting)).slice(0, 9).forEach(d => alcDocs.push(d)); } }
  { const r = await ctx.get(ST.AR_DBA_PAGE);
    if (r.status !== 200 || !r.text) { out.sources.push({ url: ST.AR_DBA_PAGE, ok: false }); }
    else { out.sources.push({ url: ST.AR_DBA_PAGE, ok: true }); ST.dbaDocs(r.text, ST.AR_DBA_PAGE).slice(0, 1).forEach(d => { if (!alcDocs.some(x => x.src === 'dba' && x.month && x.month === d.month)) alcDocs.unshift(d); }); } }
  docs.sort((a, b) => b.date.localeCompare(a.date)); out.docs = docs.length + arDocs.length + alcDocs.length;
  let ocrLeft = 2;   /* OCR'd reports per pass (each one once: its words stay in the cache) */
  for (const d of alcDocs) {
    if (budget.docs <= 0 || D.now() > o.deadline - 20000) { out.partial = true; break; }
    const c0 = obj(cache[d.fetch]); if (c0.h && (!o.reread || (d.src === 'dba' && !c0.ocr))) continue;   /* a published report does not change; a scanned one is OCR'd once, even on a re-read */
    if (d.src === 'dba' && !(c0.ocr && o.reread) && (ocrLeft <= 0 || D.now() > o.deadline - 4 * 60e3)) { out.partial = true; continue; }
    let ocr = null, ps = [], h = c0.h || '';
    if (d.src === 'dba' && c0.ocr && o.reread) ocr = c0.ocr;   /* re-read: the words already read, never a second OCR */
    else {
      const r = await ctx.get(d.fetch, { bin: true, ms: 60000 }); budget.docs--;
      if (r.status !== 200 || !r.buf) { out.error = out.error || (d.src === 'dba' ? 'a DBA monthly report' : 'a Legislative Council report') + ' answered ' + (r.status || r.why || (r.tooBig ? 'a file too big' : 'nothing')); continue; }
      h = PS.sha(r.buf);
      if (c0.h === h && !o.reread) { cacheNew[d.fetch] = Object.assign({}, c0, { seen: nowIso() }); continue; }
      if (r.buf.slice(0, 5).toString('latin1') !== '%PDF-') { cacheNew[d.fetch] = { h, at: nowIso(), n: 0, why: 'not a PDF' }; continue; }
      if (d.src === 'dba') {
        ocrLeft--;
        const t1 = D.now(), res = obj(await D.ocrRead(r.buf, { deadline: Math.min(o.deadline - 60000, D.now() + 5 * 60e3) }));
        out.ocr = (out.ocr || []).concat([{ url: d.url, ms: +res.ms || (D.now() - t1), ok: !!res.ok, rows: arr(res.pages).reduce((n, pg) => n + arr(pg.rows).length, 0), error: s(res.error) }]);
        if (!res.ok) { out.error = out.error || 'DBA monthly report: ' + (s(res.error) || 'not read'); if (/not installed/.test(s(res.error))) ocrLeft = 0; else cacheNew[d.fetch] = { h, at: nowIso(), n: 0, why: clip(res.error, 120) }; continue; }
        ocr = { header: arr(res.header).map(x => clip(x, 60)), pages: arr(res.pages).map(pg => ({ page: pg.page, rows: arr(pg.rows).slice(0, 80).map(rw => arr(rw).map(c => clip(c, 200))) })) };
      } else {
        const text = D.pdfText(r.buf, { maxChars: 1500000 }) || ''; out.read++;
        if (!text) { cacheNew[d.fetch] = { h, at: nowIso(), n: 0, why: 'no text (scanned?)' }; continue; }
        ps = ST.alcProjects(ST.alcItems(text, d), d);
      }
    }
    if (ocr) { ps = ST.dbaProjects(ST.dbaItems(ocr), d); out.read++; }
    ps.forEach(p => found.push(p)); out.projects += ps.length;
    cacheNew[d.fetch] = Object.assign({ h, at: nowIso(), n: ps.length, final: true }, ocr ? { ocr } : {});
  }
  for (const d of docs.slice(0, 10).concat(arDocs)) {
    if (budget.docs <= 0 || D.now() > o.deadline - 20000) { out.partial = true; break; }
    const c0 = obj(cache[d.fetch]); if (c0.h && (c0.final || d.ms || d.ar) && !o.reread) continue;   /* a PPRB agenda PDF / an AHECB agenda book does not change */
    const r = await ctx.get(d.fetch, d.ar ? { bin: true, ms: 60000 } : { bin: true }); budget.docs--;
    if (r.status !== 200 || !r.buf) { out.error = (d.ar ? 'an AHECB PDF' : 'a State Building Commission PDF') + ' answered ' + (r.status || r.why || (r.tooBig ? 'a file too big' : 'nothing')); continue; }
    const h = PS.sha(r.buf);
    if (c0.h === h && !o.reread) { cacheNew[d.fetch] = Object.assign({}, c0, { seen: nowIso() }); continue; }
    const text = d.ar ? (r.buf.slice(0, 5).toString('latin1') === '%PDF-' ? D.pdfText(r.buf, { maxChars: 1500000 }) || '' : '') : textOf(r); out.read++;   /* an agenda book runs to 400,000+ characters */
    const ps = d.ar ? ST.arProjects(ST.arItems(text, d), d) : d.ms ? ST.msProjects(ST.msItems(text), d) : ST.sbcProjects(ST.sbcItems(text), d); ps.forEach(p => found.push(p)); out.projects += ps.length;
    cacheNew[d.fetch] = { h, at: nowIso(), n: ps.length, final: d.kind === 'minutes' };
  }
  /* the STREAM bid list: the same page bid-watch reads every day for the bid inbox; here only its SBC numbers' "out for bid" step */
  try {
    const r = await ctx.get(ST.STREAM_PAGE);
    if (r.status === 200 && r.text) { const bids = require('./bid-watch.js')._test.parseAccordion(r.text, ST.STREAM_PAGE, {}); const ps = ST.streamProjects(bids); ps.forEach(p => found.push(p)); out.projects += ps.length; out.stream = { bids: bids.length, kept: ps.length }; out.sources.push({ url: ST.STREAM_PAGE, ok: true }); }
    else { out.sources.push({ url: ST.STREAM_PAGE, ok: false }); out.error = out.error || 'the STREAM bid list answered ' + (r.status || r.why || 'nothing'); }
  } catch (e) { out.error = out.error || 'STREAM: ' + clip(e && e.message, 100); }
  return out;
}

/* ── OXFORD: Mississippi state work near Oxford (_lib/planscan-ms.js), with the weekly state pass ──
   · the IHL board book of each recent meeting (one PDF a month; a book never changes once read): Ole Miss capital projects
   · the Bureau of Building's current-projects list of each state institution near Oxford: a GS number newly in design, reported once */
async function msNearOxford(ctx, cache, cacheNew, budget, found, o){
  const out = { docs: 0, read: 0, projects: 0, error: '', sources: [] }, today = day(o.t0);
  const r = await ctx.get(MS.IHL_PAGE);
  if (r.status !== 200 || !r.text) { out.sources.push({ url: MS.IHL_PAGE, ok: false }); out.error = 'the IHL board meetings page answered ' + (r.status || r.why || 'nothing'); }
  else {
    out.sources.push({ url: MS.IHL_PAGE, ok: true });
    const first = !Object.keys(obj(cache)).some(k => k.indexOf('https://www.mississippi.edu/') === 0), from = day(o.t0 - (first ? 100 : 45) * 864e5);
    const docs = MS.ihlDocs(r.text, MS.IHL_PAGE).filter(d => d.date >= from && d.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, first ? 3 : 2);
    out.docs = docs.length;
    for (const d of docs) {
      if (budget.docs <= 0 || D.now() > o.deadline - 20000) { out.partial = true; break; }
      const c0 = obj(cache[d.fetch]); if (c0.h && !o.reread) continue;   /* a board book does not change */
      const g = await ctx.get(d.fetch, { bin: true, ms: 60000 }); budget.docs--;
      if (g.status !== 200 || !g.buf) { out.error = out.error || 'an IHL board book answered ' + (g.status || g.why || (g.tooBig ? 'a file too big' : 'nothing')); continue; }
      const text = g.buf.slice(0, 5).toString('latin1') === '%PDF-' ? (await D.pdfText(g.buf, { maxChars: 1500000 })) || '' : ''; out.read++;
      const ps = MS.ihlProjects(MS.ihlItems(text, d), d); ps.forEach(p => found.push(p)); out.projects += ps.length;
      cacheNew[d.fetch] = { h: PS.sha(g.buf), at: nowIso(), n: ps.length, final: true };
    }
  }
  const KEY = 'bob:near-oxford', prev = obj(obj(cache[KEY]).gs), now = Object.assign({}, prev);
  for (const n of MS.BOB_NEAR) {
    if (D.now() > o.deadline - 20000) { out.partial = true; break; }
    const url = MS.BOB_BASE + n.code, g = await ctx.get(url);
    if (g.status !== 200 || !g.text) { out.sources.push({ url, ok: false }); out.error = out.error || 'the Bureau of Building projects list answered ' + (g.status || g.why || 'nothing'); continue; }
    out.sources.push({ url, ok: true });
    const items = MS.bobDesign(g.text, n).filter(it => !prev[it.gs]); items.forEach(it => { now[it.gs] = today; });
    const ps = MS.bobProjects(items, { date: today, url, title: 'Bureau of Building current projects — ' + n.inst }); ps.forEach(p => found.push(p)); out.projects += ps.length;
  }
  cacheNew[KEY] = { h: 'gs-list', at: nowIso(), seen: nowIso(), gs: now };
  return out;
}

/* ── the one in-CRM notice per week (🔔 For you; never e-mail / text) ── */
async function weeklyNotice(status, week){
  const keys = arr(status.weekAdded);
  if (!(await D.once('planscan|' + week))) return { sent: false, dup: true };
  const users = arr(await D.users()).filter(u => u && u.active !== false && !u.terminated && /@/.test(s(u.email)));
  const SR = require('./_lib/staff-role.js');
  const estimators = users.filter(u => /estimat/i.test([u.role, u.profile, u.title].map(s).join(' '))).map(u => low(u.email));
  const admins = users.filter(u => SR.isAdminRole(u.role)).map(u => low(u.email));
  const office = users.filter(u => /\boffice\b/i.test([u.role, u.profile, u.title].map(s).join(' '))).map(u => low(u.email));
  const R = require('./_lib/route.js');
  let set = null; try { set = await D.routing(); } catch (e) {}
  const r = R.route('planning_scan', { settings: set, estimators, admins, office: office.length ? office : [R.OFFICE_BOX] });
  const to = arr(r.crm);
  if (!to.length) return { sent: false, why: 'nobody to tell (' + r.target + ')' };
  const projects = arr(await D.kvGet(K.PROJECTS)), mine = projects.filter(p => keys.indexOf(p.key) >= 0);
  const big = mine.slice().sort((a, b) => score(b) - score(a)).slice(0, 6);
  const by = {}; mine.forEach(p => { const m = { memphis: 'Memphis', littlerock: 'Little Rock', nashville: 'Nashville' }[p.metro] || p.metro; by[m] = (by[m] || 0) + 1; });
  const text = '🏛 Planning scan, week of ' + week + ': ' + mine.length + ' new project' + (mine.length === 1 ? '' : 's') + (Object.keys(by).length ? ' (' + Object.keys(by).map(k => k + ' ' + by[k]).join(', ') + ')' : '') + ', ' + (+status.weekUpdated || 0) + ' moved a step.'
    + (big.length ? ' Biggest: ' + big.map(p => clip(p.name, 60) + ' — ' + p.placeName + ', ' + p.st + (PS.sizeLine(p.size) ? ' (' + PS.sizeLine(p.size) + ')' : '')).join('; ') + '.' : '') + ' Leads → 🏛 Planning pipeline.';
  const byE = {}; users.forEach(u => { byE[low(u.email)] = u; });
  const notify = to.map(e => ({ id: s(byE[e] && byE[e].id), e, n: s(byE[e] && byE[e].name) || e.split('@')[0], why: 'mention' }));
  const msg = { id: 'M_PS_' + PS.sha('planscan|' + week).slice(0, 16), pid: 'planscan:weekly', authorId: 'planscan', authorName: '🏛 Planning scan', text: clip(text, 1500), tags: to.slice(), mentions: notify.map(x => ({ id: x.id, e: x.e, n: x.n })), notify, at: nowIso(), source: 'planscan', ps: { week, added: mine.length, updated: +status.weekUpdated || 0 } };
  const pr = await D.post(msg);
  return { sent: !!(pr && pr.ok !== false), to, via: r.via, text: msg.text };
}
function score(p){ const z = obj(p.size); return (+z.sqft || 0) / 1000 + (+z.units || 0) * 2 + (+z.acres || 0) * 3 + (p.type === 'commercial' || p.type === 'industrial' ? 20 : 0); }

/* ── the background hand-off (signed) ── */
function sig(ts){ return crypto.createHmac('sha256', 'planscan-handoff:' + (D.env('SUPABASE_SERVICE_KEY') || D.env('SUPABASE_SERVICE_ROLE_KEY'))).update(String(ts), 'utf8').digest('hex'); }
function handoffOk(headers){
  const h = {}; Object.keys(obj(headers)).forEach(k => { h[k.toLowerCase()] = s(headers[k]); });
  const ts = h['x-ps-ts'], sg = h['x-ps-sig'];
  if (!ts || !sg || !/^\d{10,16}$/.test(ts) || Math.abs(Date.now() - +ts) > 120000 || !(D.env('SUPABASE_SERVICE_KEY') || D.env('SUPABASE_SERVICE_ROLE_KEY'))) return false;
  const a = Buffer.from(sg), b = Buffer.from(sig(ts)); if (a.length !== b.length) return false;
  try { return crypto.timingSafeEqual(a, b); } catch (e) { return false; }
}
async function kickBackground(body){
  const base = (D.env('URL') || D.env('DEPLOY_PRIME_URL') || D.env('DEPLOY_URL')).replace(/\/$/, '');
  if (!base || !(D.env('SUPABASE_SERVICE_KEY') || D.env('SUPABASE_SERVICE_ROLE_KEY'))) return false;
  const ts = String(Date.now());
  try { const r = await fetch(base + '/.netlify/functions/plan-scan-background', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ps-ts': ts, 'x-ps-sig': sig(ts) }, body: JSON.stringify(obj(body)) }); return r.status === 202 || r.ok; } catch (e) { return false; }
}
async function backgroundHandler(event){
  if (!event || event.httpMethod !== 'POST' || !handoffOk(event.headers || {})) return { statusCode: 401, body: JSON.stringify({ error: 'Not from the planning scan.' }) };
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) {}
  const r = await run({ by: s(b.by) || 'schedule', budgetMs: 13 * 60e3, final: b.final === true, fresh: b.fresh === true, only: Array.isArray(b.only) ? b.only.slice(0, 20) : null });
  try { console.log('[plan-scan] ' + JSON.stringify({ ok: r.ok, places: r.places, docs: r.docs, ai: r.ai, added: r.added, updated: r.updated, left: r.left, error: r.error, notice: r.notice && { sent: r.notice.sent, via: r.notice.via } })); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify({ ok: r.ok }) };
}

/* ── the CRM's calls ── */
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
function reply(code, headers, o){ return { statusCode: code, headers, body: JSON.stringify(o) }; }
async function roleOf(who){
  if (who.admin === true) return 'admin';
  if (who.office === true || /\boffice\b/i.test(s(who.role))) return 'office';
  if (/estimat/i.test(s(who.role)) || await D.isEstimator(who.email)) return 'estimator';
  return '';
}
function coverageRows(st, overrides){
  const pl = obj(obj(st).places);
  return PS.coverage(overrides).map(p => { const x = obj(pl[p.id]); return { id: p.id, name: p.name, kind: p.kind, st: p.st, pop: p.pop, metro: p.metro, mi: p.mi,
    platform: p.src ? p.src.platform : '', url: p.src ? (p.src.url || '') : '', client: p.src ? p.src.client : '', manual: !!(p.src && p.src.manual), covered: p.covered, off: p.off,
    why: p.covered ? '' : p.src ? (PS.PLATFORMS[p.src.platform] || p.src.platform) + ' is not read yet (needs a browser)' : 'No online agenda found yet',
    at: s(x.at), ok: x.ok !== false, error: s(x.error), docs: +x.docs || 0, read: +x.read || 0, projects: +x.projects || 0 }; });
}
async function staffAction(body, who, headers){
  const action = s(body.action), role = await roleOf(who), canEdit = role === 'admin' || role === 'office';
  if (!role) return reply(403, headers, { ok: false, error: 'The planning pipeline is for the admins, the office and the estimators.' });
  if (action === 'list') {
    const [items, st] = await Promise.all([D.kvGet(K.PROJECTS), D.kvGet(K.STATUS)]);
    const all = arr(items), counts = { new: 0, lead: 0, archived: 0 }; all.forEach(x => { counts[x.state] = (counts[x.state] || 0) + 1; });
    const S = obj(st);
    return reply(200, headers, { ok: true, items: all, counts, canEdit, role, metros: PS.places().metros.map(m => ({ key: m.key, name: m.name })),
      status: { week: S.week, lastRun: S.lastRun, running: !!S.running, left: arr(S.queue).length, runs: arr(S.runs).slice(-6), weekAdded: arr(S.weekAdded).length, weekUpdated: +S.weekUpdated || 0, state: S.state || null }, aiReady: D.aiReady() });
  }
  if (action === 'coverage') {
    const [st, ov] = await Promise.all([D.kvGet(K.STATUS), D.kvGet(K.SOURCES)]);
    const rows = coverageRows(st, ov), t = { inRadius: rows.length, covered: 0, uncovered: 0, cities: 0, counties: 0, byPlatform: {}, scanned: 0, errors: 0 };
    rows.forEach(r => { if (r.covered) { t.covered++; t.byPlatform[r.platform] = (t.byPlatform[r.platform] || 0) + 1; } else t.uncovered++; t[r.kind === 'county' ? 'counties' : 'cities']++; if (r.at) t.scanned++; if (r.error) t.errors++; });
    return reply(200, headers, { ok: true, rows, totals: t, platforms: PS.PLATFORMS, canEdit });
  }
  if (action === 'set-state') {
    const key = s(body.key), state = s(body.state);
    if (!key || ['lead', 'archived', 'new'].indexOf(state) < 0) return reply(400, headers, { ok: false, error: 'Bad request' });
    let item = null;
    await D.kvCas(K.PROJECTS, cur => { const l = arr(cur), x = l.find(y => y && y.key === key); if (!x) return undefined;
      x.state = state; x.stateBy = clip(who.name || who.email, 80); x.stateAt = nowIso(); if (state === 'lead' && s(body.leadId)) x.leadId = clip(body.leadId, 80); if (state === 'new') delete x.leadId; item = x; return l; });
    if (!item) return reply(404, headers, { ok: false, error: 'That project is not on the list any more.' });
    return reply(200, headers, { ok: true, item });
  }
  if (action === 'source-set') {
    if (!canEdit) return reply(403, headers, { ok: false, error: 'Only an admin or the office can change the agenda sources.' });
    const id = s(body.id), p = PS.places().places.find(x => x.id === id); if (!p) return reply(400, headers, { ok: false, error: 'Unknown jurisdiction.' });
    const platform = s(body.platform), url = s(body.url), off = body.off === true;
    let rec;
    if (off) rec = { off: true };
    else if (!platform && !url) rec = null;   /* back to the built-in source */
    else {
      if (!PS.PLATFORMS[platform]) return reply(400, headers, { ok: false, error: 'Pick the agenda platform.' });
      let u = null; try { u = new URL(url); } catch (e) {}
      if (!u || u.protocol !== 'https:') return reply(400, headers, { ok: false, error: 'The agenda address must start with https://' });
      let client = clip(body.client, 60).toLowerCase().replace(/[^a-z0-9/-]/g, '');
      if (!client) { const m = /^([a-z0-9-]+)\.(legistar|primegov|municodemeetings|granicus)\.com$/i.exec(u.host) || /^([a-z0-9-]+)\.(?:portal|api)\.civicclerk\.com$/i.exec(u.host); if (m) client = low(m[1]); }
      const viewId = s(body.viewId) || (/view_id=(\d+)/.exec(url) || [])[1] || '';
      if (['legistar', 'civicclerk', 'primegov', 'municode', 'granicus'].indexOf(platform) >= 0 && !client) return reply(400, headers, { ok: false, error: 'That address does not name the ' + PS.PLATFORMS[platform] + ' site.' });
      rec = { platform, url: u.href, client, viewId, by: clip(who.name || who.email, 80), at: nowIso() };
    }
    await D.kvCas(K.SOURCES, cur => { const c = obj(cur); if (rec) c[id] = rec; else delete c[id]; return c; });
    return reply(200, headers, { ok: true, id, source: rec });
  }
  if (action === 'run') {
    if (!canEdit) return reply(403, headers, { ok: false, error: 'Only an admin or the office can start a scan.' });
    const ok = await D.kick({ by: s(who.email) || 'staff', only: Array.isArray(body.only) ? body.only.slice(0, 20) : null });
    return reply(ok ? 200 : 503, headers, ok ? { ok: true, started: true } : { ok: false, error: 'Could not start the scan (the server is missing its settings).' });
  }
  return reply(400, headers, { ok: false, error: 'Bad request' });
}
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  try {
    if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
    if (String(event.body || '').length > 200000) return reply(413, headers, { ok: false, error: 'Too big' });
    let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
    const who = await D.staffAuth(event); if (!who || !who.ok) return reply((who && who.code) || 401, headers, { ok: false, error: (who && who.error) || 'Sign in first.' });
    return await staffAction(body, who, headers);
  } catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong: ' + clip(e && e.message || e, 120) }); }
};
exports.run = run;
exports.backgroundHandler = backgroundHandler;
exports.kickBackground = kickBackground;
exports._test = { D, run, extract, weeklyNotice, handoffOk, sig, coverageRows, staffAction, newCtx, textOf, roleOf };
