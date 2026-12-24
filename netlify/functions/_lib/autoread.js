/* ============================================================================
   GrayCo — THE SERVER READS THE PLANS (patch SERVERREAD).   netlify/functions/_lib/autoread.js

   Owner 12/23: auto takeoffs "should be ready within 4 hours after posting plans into our CRM as soon as we get the lead".
   Until now a queued plan set was read only in a signed-in person's open CRM page. Now the server reads it, at any hour, with the very
   same reader (planbuilder/js/autotakeoff-run.js → autotakeoff.js → automodel.js) and saves it through the same door (autotakeoff.js act).

   · bid-alerts.js (every 10 minutes) queues the plans of open Priority 8–10 leads and calls watch(): something waits → kick() starts
     autotakeoff-background.js (a background function, up to 15 minutes), which calls run().
   · One set after another while the time lasts. A set the server cannot read (too big, too slow, not a stored PDF) is marked needPage:
     the open CRM page of a signed-in person reads it, as before. After 45 minutes unread the page may take any set.
   · Prices: only the Rate Book and Products, as SUGGESTIONS with their source and date (a person approves them). Never labor.
   · Not ready 4 hours after the plans came → ONE ✅ To-Do for the office (no text, no e-mail); it closes by itself once the takeoff is ready.
   Tests: tools/tests/test_SERVERREAD_fn.mjs
   ========================================================================== */
'use strict';
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const C = require('../../../autotakeoff-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
const HOUR = 3600e3, LATE = 4 * HOUR, MAX_BYTES = 90 * 1024 * 1024, BY = 'auto@server';
const WHO = { ok: true, staff: true, admin: true, role: 'Admin', email: BY, name: 'Automatic' };
function A(){ return require('./autotakeoff.js'); }

/* the reader is browser code (pdf.js 5): the few built-ins an older Node does not have yet */
function fill(){
  if (typeof Promise.withResolvers !== 'function') Promise.withResolvers = function(){ let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
  if (typeof Promise.try !== 'function') Promise.try = function(f, ...a){ return new this(r => r(f(...a))); };
  const U = Uint8Array;
  if (typeof U.prototype.toHex !== 'function') Object.defineProperty(U.prototype, 'toHex', { configurable: true, writable: true, value: function(){ return Buffer.from(this.buffer, this.byteOffset, this.byteLength).toString('hex'); } });
  if (typeof U.prototype.toBase64 !== 'function') Object.defineProperty(U.prototype, 'toBase64', { configurable: true, writable: true, value: function(){ return Buffer.from(this.buffer, this.byteOffset, this.byteLength).toString('base64'); } });
  if (typeof U.fromBase64 !== 'function') Object.defineProperty(U, 'fromBase64', { configurable: true, writable: true, value: t => new Uint8Array(Buffer.from(String(t), 'base64')) });
}
function root(){
  for (const r of [process.env.LAMBDA_TASK_ROOT, path.join(__dirname, '..', '..', '..'), path.join(__dirname, '..', '..'), process.cwd()]) { if (r && fs.existsSync(path.join(r, 'planbuilder/js/autotakeoff-run.js'))) return r; }
  return '';
}
let MODS = null;
function mods(){
  if (MODS) return MODS;
  fill(); const r = root(); if (!r) return Promise.reject(new Error('the plan reader is not in this deploy'));
  const url = f => require('url').pathToFileURL(path.join(r, 'planbuilder', f)).href, imp = new Function('u', 'return import(u)');   /* the real import(): the bundler must not touch it */
  MODS = Promise.all(['js/autotakeoff-run.js', 'js/automodel.js', 'js/plandetails.js', 'js/autotakeoff.js', 'vendor/pdfjs/pdf.min.mjs'].map(f => imp(url(f)))).then(m => { m[4].GlobalWorkerOptions.workerSrc = url('vendor/pdfjs/pdf.worker.min.mjs'); return { run: m[0], model: m[1], det: m[2], at: m[3], lib: m[4] }; });
  MODS.catch(() => { MODS = null; }); return MODS;
}

function env(k){ return s(process.env[k]); }
function svc(){ return env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'); }
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
async function stored(bucket, p){
  const k = svc(), H = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + p.split('/').map(encodeURIComponent).join('/'), { headers: H });
  if (!r.ok) throw new Error('The plan file is not in the file storage (' + r.status + ').');
  const n = +r.headers.get('content-length') || 0; if (n > MAX_BYTES) { const e = new Error('The plan set is too big for the server.'); e.page = true; throw e; }
  return new Uint8Array(await r.arrayBuffer());
}
const _D = {
  now: () => Date.now(),
  deps: () => A().realDeps(),
  tasks: async () => arr((await require('../subportal.js')._hub.kvRead(['gc_office_tasks'])).gc_office_tasks),
  upd: m => require('../subportal.js')._hub.kvListUpd('gc_office_tasks', m),
  file: stored,
  read: null   /* tests: a stand-in for the reader */
};
/* where the queued set is stored: the lead's own file, or the job's newest 📐 plan set */
async function bytesOf(deps, it){
  const m = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/.exec(s(it.file && it.file.ref)); if (m) return { bytes: await _D.file('crm-files', m[1]), id: it.file.ref.slice(0, 80), name: it.file.name };
  const L = arr(await deps.kvList('gc_bigplans')).filter(f => f && C.cleanId(f.pid) === it.jobId && f.state === 'stored' && s(f.path) && /\.pdf$/i.test(s(f.name))).sort((a, b) => s(b.uploadedAt).localeCompare(s(a.uploadedAt))), f = L[0];
  if (f) { if (+f.size > MAX_BYTES) { const e = new Error('The plan set is too big for the server.'); e.page = true; throw e; } return { bytes: await _D.file(s(f.bucket) || 'crm-plans', s(f.path)), id: s(f.id), name: s(f.name) }; }
  const e = new Error('No stored plan PDF — only a link.'); e.page = true; throw e;
}
async function prices(deps){
  const get = async k => { try { const r = await deps.kvGet(k); let v = r && r.value; if (typeof v === 'string') v = JSON.parse(v); return arr(v); } catch (e) { return []; } };
  const rates = await get('__est__gc_rates_v3'), prod = await deps.kvList('products').catch(() => []);
  let dead = {}; try { const t = await deps.kvGet('gc_tombstones'), l = obj(obj(t && t.value).rates); dead = l; } catch (e) {}
  return { rateBook: rates.filter(r => r && !r.deleted && !r.archived && !dead[s(r.id)]).map(r => ({ type: /labor/i.test(s(r.type || r.kind)) ? 'labor' : 'material', desc: s(r.desc || r.name || r.item), cost: +(r.cost != null ? r.cost : r.price != null ? r.price : r.rate), unit: s(r.unit), cat: s(r.cat || r.category), hoursPer: +r.hoursPer || 0, date: s(r.updatedAt || r.date || r.savedAt).slice(0, 10) })).filter(r => r.desc && r.cost > 0),
    products: arr(prod).filter(p => p && !p.deleted && !p.archived).map(p => ({ name: s(p.name || p.desc), cost: +(p.cost != null ? p.cost : p.price), unit: s(p.unit), store: s(p.store || p.vendor || p.supplier), date: s(p.priceDate || p.updatedAt || p.date || p.at).slice(0, 10) })).filter(p => p.name && p.cost > 0) };
}
/* one queued set → the takeoff, the scope lines, the material list and the 3D model, saved like a page's run */
async function readOne(deps, it, end){
  const f = await bytesOf(deps, it), jobId = it.jobId;
  if (String.fromCharCode.apply(null, f.bytes.slice(0, 5)) !== '%PDF-') throw new Error('That is not a PDF plan set.');
  const act = b => A().act(deps, WHO, b), M = await mods(), rg = await act({ action: 'rules-get' }), gl = await act({ action: 'gaps-list' });
  const lead = await A().leadOf(deps, jobId), role = s(lead && lead.bidRole).toLowerCase(), t0 = _D.now(), pr = await prices(deps), name = s(lead && (lead.name || lead.title));
  const out = await M.run.runAutoTakeoff({ lib: M.lib, data: f.bytes, worker: false, rules: M.at.mergeRules(M.at.DEFAULT_RULES, obj(rg.rules)), prices: pr, cancelled: () => _D.now() > end,
    meta: { jobId, planFiles: [f.id || f.name], by: BY, types: arr(gl.types), role: role === 'prime' || role === 'sub' ? role : '' } });
  if (out.cancelled) { const e = new Error('The plan set takes longer than the server may work.'); e.page = true; throw e; }
  const pm = M.model.projectFromSet(out.set, out.record, { jobId, name: name || 'Auto takeoff', jobName: name }), det = M.det.detailsOf(out.set, pm.project);
  if (pm.project) pm.project.autoDetails = { callouts: det.callouts.filter(c => c.detail).slice(0, 1500), details: det.details.slice(0, 800) };
  const scans = out.set.sheets.filter(x => x.scan).map(x => s(x.number) || 'page ' + x.i);
  out.record.source = Object.assign({}, out.record.source, { ms: _D.now() - t0, scanned: scans.length });
  if (scans.length) out.record.flags = arr(out.record.flags).concat([{ kind: 'scan', text: scans.length + ' scanned page' + (scans.length > 1 ? 's' : '') + ' — couldn\'t read lines: ' + scans.slice(0, 20).join(', ') + (scans.length > 20 ? ' …' : '') + ' (no quantities are taken from a picture).' }]);
  /* patch WALLSTOP2: the lists are made with the amounts people typed or confirmed (as the page does) */
  let r = { stale: true };
  for (let i = 0; i < 3 && r.stale; i++) {
    const g = await act({ action: 'get', jobId }); if (!g || !g.ok) throw new Error('Could not read the saved takeoff.');
    r = await act({ action: 'save', jobId, record: JSON.parse(JSON.stringify(M.at.keepLists(g.record, out.record, pr))), source: 'server', lists: 1 });
  }
   if (!r.ok) throw new Error(r.error || 'Could not save the takeoff.');
  if (arr(out.record.gaps).length) await act({ action: 'gaps-merge', jobId, gaps: out.record.gaps, where: name || jobId }).catch(() => null);
  if (pm.project) await act({ action: 'model-save', jobId, project: JSON.parse(JSON.stringify(pm.project)), model3d: pm.model3d });
  return { trades: Object.keys(obj(out.record.trades)).length };
}
async function run(opts){
  opts = opts || {}; const deps = opts.deps || _D.deps(), end = _D.now() + (opts.budgetMs || 12 * 60e3), out = { read: 0, failed: 0, toPage: 0 };
  for (let i = 0; i < 10 && _D.now() < end - 90e3; i++) {
    const c = await A().act(deps, WHO, { action: 'queue-claim', from: 'server' }), it = c && c.item; if (!it) break;
    await A().act(deps, WHO, { action: 'status', jobId: it.jobId, state: 'reading', why: s(it.file && it.file.name) }).catch(() => null);
    let x; try { x = { ok: true, v: await (_D.read || readOne)(deps, it, end) }; } catch (e) { x = { ok: false, page: !!(e && e.page), why: s(e && e.message).slice(0, 200) }; }
    if (x.ok) { await A().act(deps, WHO, { action: 'queue-done', id: it.id }); out.read++; continue; }
    await A().act(deps, WHO, { action: 'queue-done', id: it.id, failed: !x.page, needPage: x.page, why: x.why });
    await A().act(deps, WHO, { action: 'status', jobId: it.jobId, state: x.page ? 'queued' : 'failed', why: x.why }).catch(() => null);
    if (x.page) out.toPage++; else out.failed++;
  }
  return out;
}

/* ── the hand-off (bid-alerts → the background function), signed ── */
function sig(ts){ return crypto.createHmac('sha256', 'autoread-handoff:' + svc()).update(String(ts), 'utf8').digest('hex'); }
function handoffOk(h){
  h = obj(h); const g = n => { const k = Object.keys(h).find(x => x.toLowerCase() === n); return k ? s(h[k]) : ''; }, ts = g('x-ar-ts'), a = g('x-ar-sig');
  if (!svc() || !/^\d{10,16}$/.test(ts) || Math.abs(Date.now() - +ts) > 10 * 60e3 || !/^[0-9a-f]{64}$/.test(a)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(sig(ts), 'hex'));
}
async function kick(){
  const base = (env('URL') || env('DEPLOY_PRIME_URL') || env('DEPLOY_URL')).replace(/\/$/, ''); if (!base || !svc()) return false;
  const ts = String(Date.now());
  try { const r = await fetch(base + '/.netlify/functions/autotakeoff-background', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ar-ts': ts, 'x-ar-sig': sig(ts) }, body: '{}' }); return r.status === 202 || r.ok; } catch (e) { return false; }
}
async function handler(event){
  if (!event || event.httpMethod !== 'POST' || !handoffOk(event.headers)) return { statusCode: 401, body: JSON.stringify({ error: 'Not allowed.' }) };
  const r = await run().catch(e => ({ error: s(e && e.message) })); try { console.log('[autoread] ' + JSON.stringify(r)); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify({ ok: !r.error }) };
}

/* every 10 minutes: start the reader when a set waits; one office To-Do for a set that is 4 hours old and still not ready */
async function watch(opts){
  opts = opts || {}; const deps = opts.deps || _D.deps(), now = _D.now(), out = { waiting: 0, late: 0 };
  const q = await deps.kvGet(C.QUEUE_KEY).catch(() => null), L = arr(q && q.value && q.value.list);
  out.waiting = L.filter(x => C.serverMay(x, now)).length; if (out.waiting) out.kicked = await (opts.kick || kick)();
  const last = {}; L.forEach(x => { if (!last[x.jobId] || s(x.at) > s(last[x.jobId].at)) last[x.jobId] = x; });
  const late = Object.values(last).filter(x => x.state !== 'done' && now - Date.parse(x.at) >= LATE && now - Date.parse(x.at) < 14 * 24 * HOUR); out.late = late.length;
  if (opts.staffOn === false) return out;
  const tasks = await _D.tasks(), open = tasks.filter(t => t && t.kind === 'autolate' && !t.done), have = {}; tasks.forEach(t => { if (t && t.kind === 'autolate') have[s(t.id)] = 1; });
  const at = new Date(now).toISOString(), idOf = x => 'autolate_' + s(x.id), add = [], leads = arr(opts.leads);
  late.forEach(x => { if (have[idOf(x)]) return; const l = leads.find(y => y && C.cleanId(y.id) === x.jobId); if (leads.length && !l) return;
    add.push({ id: idOf(x), kind: 'autolate', label: '⚡ Plans could not be read — ' + (s(l && (l.name || l.title)).slice(0, 70) || 'a bid'), note: (s(x.why) || 'The auto takeoff is not ready 4 hours after the plans came.') + ' Open the lead and add the plan set as a PDF, or run it again.', leadId: x.jobId, assignee: 'Office', shared: true, prio: 'normal', addedBy: 'Auto takeoff', addedAt: at, updatedAt: at, done: false }); });
  const shut = {}; open.forEach(t => { const x = last[s(t.leadId)]; if (!x || x.state === 'done') shut[s(t.id)] = 1; });
  if (add.length || Object.keys(shut).length) await _D.upd(l => { let ch = 0; const T = arr(l).map(t => { if (!t || t.done || !shut[s(t.id)]) return t; ch++; return Object.assign({}, t, { done: true, doneAt: at, doneBy: 'system', doneWhy: 'the takeoff is ready', updatedAt: at }); });
    add.forEach(t => { if (!T.some(y => y && s(y.id) === t.id)) { T.push(t); ch++; } }); return ch ? { list: T, check: ll => add.every(t => ll.some(y => y && s(y.id) === t.id)) } : null; });
  out.added = add.length; out.closed = Object.keys(shut).length; return out;
}
module.exports = { run, watch, kick, handler, handoffOk, sig, mods, fill, prices, readOne, WHO, _D };
