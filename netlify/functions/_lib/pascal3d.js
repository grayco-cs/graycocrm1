// netlify/functions/_lib/pascal3d.js — patch PASCAL3D: the 🧊 3D model of a lead or job (the Pascal editor at /pascal3d/).
//
// One saved model per lead / job, in the PRIVATE Supabase Storage bucket "crm-3d" (docs/pascal3d.sql), read and written only
// here with the service key — never through gc_kv: the CRM page pulls every changed gc_kv row, and a model is too big for that.
//   jobs/<id>/current.json       { v: 1, id, name, rev, at, by, editedAt, scene: "<the editor's scene JSON>", history: [...] }
//   jobs/<id>/v/<rev>-<time>.json   the copy a save replaced (the last 10 are kept; the current one is never purged)
// Newest wins, one record per job: a save names the rev it started from (baseRev). If somebody else saved since, the save is
// still taken when it was edited later (the other copy goes to the archive, nothing is lost); an older edit is refused (409) and
// the page loads the newer copy. Never a whole-list write.
//
// Who: signed-in GrayCo staff whose work is plans — a PM, an APM, an estimator (or "Can estimate"), the office, an admin / owner.
// Field crews, the Marketing Manager, subs and customers are refused (subs and customers are not on the staff list at all).
// Prices: none. A scene that carries a price-looking field is still saved as it is (the editor has none), and nothing here adds one.
'use strict';
const crypto = require('crypto');

const BUCKET = 'crm-3d';
const KEEP = 10;                      // archived versions kept per job (the current one is extra, never purged)
const MAX_SCENE = 20 * 1024 * 1024;   // 20 MB of scene JSON per save

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* a lead / job id as a storage folder name: letters, digits, - _ . only (ids in the CRM are like P1, 1712345678901, L-…) */
function safeId(id){ const v = s(id); return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v) && v.indexOf('..') < 0 ? v : ''; }
function curPath(id){ return 'jobs/' + id + '/current.json'; }
function verPath(id, rev, at){ return 'jobs/' + id + '/v/' + String(rev).padStart(6, '0') + '-' + s(at).replace(/[^0-9TZ]/g, '') + '.json'; }

/* the role rule: data, never a name. who = the staff check's answer (bid-inbox staffAuth); user = the CRM people record */
function allowed(who, user){
  if (!who || who.ok === false) return false;
  const SR = require('./staff-role.js'), PR = require('./pickroles.js');
  if (user && (user.active === false || user.departed === true)) return false;
  if (SR.isAdmin(who)) return true;
  if (SR.isOfficeOrAdmin(who)) return true;
  if (user && /^office/i.test(s(user.role))) return true;
  return PR.canEstimate(PR.person(user || null, { email: who.email, role: who.role, profile: who.profile }));
}

function rec(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }

/* load: the current model (or none yet) — what the 3D page needs, no history bodies */
async function load(D, id){
  const cur = rec(await D.get(curPath(id)));
  if (!cur) return { ok: true, id, scene: null, rev: 0 };
  return { ok: true, id, name: s(cur.name), rev: +cur.rev || 0, at: s(cur.at), by: s(cur.by), editedAt: s(cur.editedAt), scene: typeof cur.scene === 'string' ? cur.scene : null,
    versions: arr(cur.history).map(function(h){ return { rev: h.rev, at: h.at, by: h.by }; }) };
}

async function save(D, who, id, b){
  const scene = typeof b.scene === 'string' ? b.scene : '';
  if (!scene || scene.length > MAX_SCENE) return { ok: false, code: 400, error: scene ? 'The model is too big to save (over 20 MB).' : 'Nothing to save.' };
  try { const j = JSON.parse(scene); if (!j || typeof j !== 'object') throw new Error('x'); } catch (e) { return { ok: false, code: 400, error: 'The model could not be read.' }; }
  const now = new Date(D.now()).toISOString();
  const editedAt = /^\d{4}-\d\d-\d\dT/.test(s(b.editedAt)) ? s(b.editedAt) : now;
  const cur = rec(await D.get(curPath(id)));
  const curRev = cur ? (+cur.rev || 0) : 0, baseRev = +b.baseRev || 0;
  if (cur && baseRev !== curRev && s(cur.editedAt) > editedAt)
    return { ok: false, code: 409, conflict: true, error: 'A newer copy of this model was saved from another screen. It is opened instead.', rev: curRev, at: s(cur.at), by: s(cur.by) };
  let history = cur ? arr(cur.history).slice() : [];
  if (cur) {   /* keep the copy this save replaces */
    const p = verPath(id, curRev, s(cur.at) || now);
    const old = Object.assign({}, cur); delete old.history;
    await D.put(p, old);
    history.push({ rev: curRev, at: s(cur.at), by: s(cur.by), path: p });
  }
  const gone = history.length > KEEP ? history.slice(0, history.length - KEEP) : [];
  history = history.slice(-KEEP);
  const next = { v: 1, id, name: s(b.name).slice(0, 200) || (cur && cur.name) || '', rev: curRev + 1, at: now, by: low(who.email), editedAt, sha: crypto.createHash('sha256').update(scene).digest('hex').slice(0, 16), scene, history };
  await D.put(curPath(id), next);
  if (gone.length) { try { await D.del(gone.map(function(h){ return h.path; }).filter(Boolean)); } catch (e) { /* an old copy left behind is harmless */ } }
  return { ok: true, id, rev: next.rev, at: now, by: next.by, kept: history.length };
}

/* patch P3DELEC: handoff — only the ⚡ Electrical "Send to estimate" payload saved with the current model (quantities and
   units, never prices), for the CRM's "⚡ Electrical → estimate" button. An older model with no electrical gives null. */
async function handoff(D, id){
  const cur = rec(await D.get(curPath(id)));
  if (!cur || typeof cur.scene !== 'string') return { ok: true, id, handoff: null, rev: cur ? +cur.rev || 0 : 0 };
  let h = null;
  try { const j = JSON.parse(cur.scene); h = j && j.gcElectrical && j.gcElectrical.handoff; } catch (e) { h = null; }
  const lines = h && Array.isArray(h.lines) ? h.lines.filter(function(l){ return l && s(l.desc) && +l.qty > 0; }).map(function(l){
    return { key: s(l.key).slice(0, 200), desc: s(l.desc).slice(0, 200), qty: +l.qty, unit: s(l.unit).slice(0, 8) || 'EA', group: s(l.group).slice(0, 40), cat: 'Electrical' };
  }) : [];
  return { ok: true, id, rev: +cur.rev || 0, handoff: h ? { at: s(h.at), trade: 'Electrical', allowancePct: +h.allowancePct || 0, lines } : null };
}

/* patch P3DSPECS: specHandoff — only the 🎨 Specs "Send to estimate" payload saved with the current model (finish quantities and
   units; the 3D page has no prices and none is passed on) */
async function specHandoff(D, id){
  const cur = rec(await D.get(curPath(id)));
  if (!cur || typeof cur.scene !== 'string') return { ok: true, id, handoff: null, rev: cur ? +cur.rev || 0 : 0 };
  let h = null;
  try { const j = JSON.parse(cur.scene); h = j && j.gcSpecs && j.gcSpecs.handoff; } catch (e) { h = null; }
  const lines = h && Array.isArray(h.lines) ? h.lines.filter(function(l){ return l && s(l.desc) && +l.qty > 0; }).slice(0, 400).map(function(l){
    return { key: s(l.key).slice(0, 200), desc: s(l.desc).slice(0, 240), qty: +l.qty, unit: s(l.unit).slice(0, 8) || 'EA', group: s(l.group).slice(0, 40), trade: s(l.trade).slice(0, 40) || 'Finishes' };
  }) : [];
  return { ok: true, id, rev: +cur.rev || 0, handoff: h ? { at: s(h.at), kind: 'specs', lines } : null };
}

/* patch P3DLAYERS: PLAN LAYERS — the plan sets and pictures a person lays under the model. The files live in this same private
   bucket under the job, never on Pascal's hosted upload:
     jobs/<id>/plans/<uploadId>/<safe name>.pdf|png|jpg|webp   the file as uploaded (a PDF up to 50 MB — the bucket's own limit in docs/pascal3d.sql, a picture up to 25 MB)
     jobs/<id>/plans/<uploadId>/<sheet>.jpg|png               each PDF page drawn as a sheet picture (up to 15 MB each)
     jobs/<id>/plans/<uploadId>/text.json                     the words of each page (for the sheet labels and the spec reading)
   The page uploads straight to the bucket through a one-time signed upload address made here (after the role check, the size cap
   and the safe name), then "planCommit" checks the stored size. It reads the pictures back through signed links that last 10
   minutes. A file over its cap is refused and never used; nothing here deletes a plan file (archive, never purge). */
const PLAN_TYPES = { 'application/pdf': { ext: 'pdf', max: 50 * 1048576 }, 'image/png': { ext: 'png', max: 25 * 1048576 }, 'image/jpeg': { ext: 'jpg', max: 25 * 1048576 }, 'image/webp': { ext: 'webp', max: 25 * 1048576 } };
const SHEET_MAX = 15 * 1048576, TEXT_MAX = 3 * 1048576, SIGN_SECS = 600, URLS_MAX = 120;
function safeUpload(v){ v = s(v); return /^up[a-z0-9]{6,30}$/.test(v) ? v : ''; }
/** a file name that is safe in a storage path: letters, digits, - _ . only, at most 80, the right extension */
function safeName(name, ext){
  let b = s(name).replace(/\.[A-Za-z0-9]{1,5}$/, '').normalize('NFKD').replace(/[^A-Za-z0-9_.-]+/g, '-').replace(/\.+/g, '.').replace(/^[-.]+|[-.]+$/g, '').slice(0, 72);
  if (!b) b = 'plan';
  return b + '.' + ext;
}
function planDir(id, up){ return 'jobs/' + id + '/plans/' + up + '/'; }
/* a path the page names must be one of this job's plan files (no climbing out, no other job) */
function planPathOk(id, p){ p = s(p); const pre = 'jobs/' + id + '/plans/'; return p.indexOf(pre) === 0 && /^[A-Za-z0-9_.\/-]+$/.test(p) && p.indexOf('..') < 0 && p.split('/').length === 5 && /^up[a-z0-9]{6,30}$/.test(p.split('/')[3]) ? p : ''; }
function capOf(p, role){ const ext = (/\.([a-z0-9]+)$/i.exec(p) || [])[1] || ''; if (role === 'sheet') return SHEET_MAX; if (ext === 'json') return TEXT_MAX; const t = Object.keys(PLAN_TYPES).find(function(k){ return PLAN_TYPES[k].ext === low(ext); }); return t ? PLAN_TYPES[t].max : 0; }
async function planUpload(D, id, b){
  const up = safeUpload(b.uploadId); if (!up) return { ok: false, code: 400, error: 'Which upload?' };
  const type = low(b.type), T = PLAN_TYPES[type];
  if (!T) return { ok: false, code: 415, error: 'Plans can be a PDF or a picture (PNG, JPG, WebP).' };
  const role = b.role === 'sheet' ? 'sheet' : 'source';
  if (role === 'sheet' && T.ext === 'pdf') return { ok: false, code: 415, error: 'A sheet is a picture.' };
  const size = +b.size || 0, max = role === 'sheet' ? SHEET_MAX : T.max;
  if (!(size > 0)) return { ok: false, code: 400, error: 'The file is empty.' };
  if (size > max) return { ok: false, code: 413, error: 'Too big: ' + (role === 'sheet' ? 'a sheet picture' : T.ext === 'pdf' ? 'a plan PDF' : 'a picture') + ' can be up to ' + Math.round(max / 1048576) + ' MB.' };
  const path = planDir(id, up) + safeName(b.name, T.ext);
  const url = await D.signUpload(path);
  if (!url) return { ok: false, code: 502, error: 'The plan store did not give an upload address.' };
  return { ok: true, id, uploadId: up, path, url, max };
}
async function planCommit(D, id, b){
  const p = planPathOk(id, b.path); if (!p) return { ok: false, code: 400, error: 'Not a plan file of this job.' };
  const inf = await D.info(p); if (!inf) return { ok: false, code: 404, error: 'The upload did not arrive.' };
  const cap = capOf(p, b.role === 'sheet' ? 'sheet' : 'source');
  if (!cap || +inf.size > cap) return { ok: false, code: 413, error: 'Too big — not used.', size: +inf.size };
  return { ok: true, id, path: p, size: +inf.size };
}
async function planText(D, id, b){
  const up = safeUpload(b.uploadId); if (!up) return { ok: false, code: 400, error: 'Which upload?' };
  const pages = arr(b.pages).slice(0, 400).map(function(pg, i){ return { page: +(pg && pg.page) || i + 1, text: s(pg && pg.text).slice(0, 40000) }; });
  const doc = { v: 1, uploadId: up, name: s(b.name).slice(0, 160), at: new Date(D.now()).toISOString(), pages };
  if (JSON.stringify(doc).length > TEXT_MAX) return { ok: false, code: 413, error: 'Too much text.' };
  const path = planDir(id, up) + 'text.json';
  await D.put(path, doc);
  return { ok: true, id, path, pages: pages.length };
}
async function planUrls(D, id, b){
  const paths = arr(b.paths).slice(0, URLS_MAX).map(function(p){ return planPathOk(id, p); });
  if (paths.some(function(p){ return !p; })) return { ok: false, code: 400, error: 'Not a plan file of this job.' };
  const urls = {};
  for (const p of paths) { const u = await D.sign(p, SIGN_SECS); if (u) urls[p] = u; }
  return { ok: true, id, urls, expiresIn: SIGN_SECS };
}

/* versions: the archive list; version: one archived copy (to look at / restore by saving it again from the page) */
async function version(D, id, rev){
  const cur = rec(await D.get(curPath(id))); if (!cur) return { ok: false, code: 404, error: 'No model saved for this job yet.' };
  const h = arr(cur.history).find(function(x){ return +x.rev === +rev; }); if (!h) return { ok: false, code: 404, error: 'That version is no longer kept.' };
  const old = rec(await D.get(h.path)); if (!old) return { ok: false, code: 404, error: 'That version is no longer kept.' };
  return { ok: true, id, rev: +old.rev, at: s(old.at), by: s(old.by), scene: typeof old.scene === 'string' ? old.scene : null };
}

/* patch P3DSPECREAD: specRead — read the finish specs for review (nothing is applied or saved here): the words of this job's plan
   sets (the 🗂 Layers uploads' text.json), the bid job(s) linked to this lead / job (their plan / spec PDFs and trade scopes), and the
   3D model's rooms / doors sent by the page. _lib/specread.js: rules first, then the AI only when its key is set. Staff only (the
   role rule above); no prices come back. */
function cleanModel(m){
  m = rec(m) || {};
  const one = function(x){ x = rec(x) || {}; return { id: s(x.id).slice(0, 80), name: s(x.name).slice(0, 120), number: s(x.number).slice(0, 32), mark: s(x.mark).slice(0, 32) }; };
  return { rooms: arr(m.rooms).slice(0, 500).map(one).filter(function(x){ return x.id; }), doors: arr(m.doors).slice(0, 800).map(one).filter(function(x){ return x.id; }), windows: arr(m.windows).slice(0, 800).map(one).filter(function(x){ return x.id; }) };
}
async function specRead(D, id, b){
  const SR = require('./specread.js');
  const docs = [];
  for (const u of arr(b.uploads).slice(0, 40)) {
    const up = safeUpload(u); if (!up) continue;
    const t = rec(await D.get(planDir(id, up) + 'text.json').catch(function(){ return null; }));
    if (t && arr(t.pages).length) docs.push({ name: s(t.name) || 'Plan set', kind: 'plan', pages: arr(t.pages).map(function(pg){ return { page: +pg.page || null, text: s(pg.text) }; }) });
  }
  let jobs = [];
  try { jobs = D.bidJobs ? arr(await D.bidJobs(id)) : []; } catch (e) { jobs = []; }
  jobs.slice(0, 3).forEach(function(j){
    arr(j.files).slice(0, 6).forEach(function(f){ if (f && f.buf) { const pages = SR.pdfPages(f.buf); if (pages.length) docs.push({ name: s(f.name) || 'Spec book', kind: 'spec', pages }); } });
    SR.scopeDocs(j.tradeScopes).forEach(function(d){ docs.push(d); });
    const sm = arr(j.specMats).map(function(x){ return s(x && (x.text || x.line || x.spec)); }).filter(Boolean);
    if (sm.length) docs.push({ name: 'Specified materials', kind: 'scope', pages: [{ page: null, text: sm.join('\n').slice(0, 20000) }] });
  });
  const out = await SR.read(docs, cleanModel(b.model), { aiReady: D.aiReady, ask: D.ask });
  return Object.assign({ ok: true, id }, out);
}

async function act(D, who, body){
  body = body && typeof body === 'object' ? body : {};
  const id = safeId(body.id);
  if (!id) return { ok: false, code: 400, error: 'Which lead or job?' };
  const user = await D.user(who.email);
  if (!allowed(who, user)) return { ok: false, code: 403, error: 'The 3D model is for PMs, APMs, estimators, the office and admins.' };
  const op = s(body.op);
  if (op === 'load') return load(D, id);
  if (op === 'save') return save(D, who, id, body);
  if (op === 'version') return version(D, id, body.rev);
  if (op === 'handoff') return handoff(D, id);
  if (op === 'specHandoff') return specHandoff(D, id);   /* patch P3DSPECS */
  if (op === 'specRead') return specRead(D, id, body);   /* patch P3DSPECREAD */
  if (op === 'planUpload') return planUpload(D, id, body);   /* patch P3DLAYERS */
  if (op === 'planCommit') return planCommit(D, id, body);
  if (op === 'planText') return planText(D, id, body);
  if (op === 'planUrls') return planUrls(D, id, body);
  return { ok: false, code: 400, error: 'Unknown request.' };
}

/* the real connections (tests pass their own D) */
function realDeps(){
  function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
  function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
  function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
  function enc(p){ return String(p).split('/').map(encodeURIComponent).join('/'); }
  return {
    now: function(){ return Date.now(); },
    get: async function(p){
      const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + enc(p), { headers: SH() });
      if (r.status === 404 || r.status === 400) return null;
      if (!r.ok) throw new Error('the model store answered ' + r.status);
      try { return JSON.parse(await r.text()); } catch (e) { return null; }
    },
    put: async function(p, value){
      const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET + '/' + enc(p), { method: 'POST', headers: SH({ 'Content-Type': 'application/json', 'x-upsert': 'true', 'Cache-Control': 'no-store' }), body: JSON.stringify(value) });
      if (!r.ok) throw new Error('could not save the model (' + r.status + ') — run docs/pascal3d.sql first');
      return true;
    },
    del: async function(paths){
      if (!paths.length) return 0;
      const r = await fetch(sbUrl() + '/storage/v1/object/' + BUCKET, { method: 'DELETE', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) });
      return r.ok ? paths.length : 0;
    },
    /* patch P3DLAYERS: a one-time signed upload address (the page PUTs the file to it), a 10-minute read link, the stored size */
    signUpload: async function(p){
      const r = await fetch(sbUrl() + '/storage/v1/object/upload/sign/' + BUCKET + '/' + enc(p), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: '{}' });
      if (!r.ok) return '';
      const j = await r.json().catch(function(){ return {}; }); const u = s(j && (j.url || j.signedURL || j.signedUrl));
      return u ? (/^https:\/\//.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u) : '';
    },
    sign: async function(p, secs){
      const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + BUCKET + '/' + enc(p), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: secs || 600 }) });
      if (!r.ok) return '';
      const j = await r.json().catch(function(){ return {}; }); const u = s(j && (j.signedURL || j.signedUrl || j.url));
      return u ? (/^https:\/\//.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u) : '';
    },
    /* patch P3DSPECREAD: the bid job(s) linked to this lead / job (sp_rows jobs: crmProjectId / crmLeadId) — their spec / plan PDFs
       (≤ 4 files, ≤ 30 MB each, spec books first) and trade scopes; the AI reader (only with its key) */
    bidJobs: async function(pid){
      const IO = require('./planscope-io.js'), X = IO._D;
      let rows = [];
      for (const col of ['data->>crmProjectId', 'data->>crmLeadId']) { try { rows = rows.concat(await X.listRows([X.eq('collection', 'jobs'), X.eq(col, pid)])); } catch (e) { /* none */ } }
      const seen = {}; const jobs = rows.map(function(r){ return r && r.data ? r.data : null; }).filter(function(j){ if (!j || !s(j.id) || seen[j.id]) return false; seen[j.id] = 1; return !/archived|deleted/i.test(s(j.status)); }).slice(0, 2);
      const out = [];
      for (const j of jobs) {
        let items = []; try { items = IO.planFiles(await X.plansOf(j.id)); } catch (e) { items = []; }
        items.sort(function(a, b2){ return (/spec|finish|project manual/i.test(s(b2.name) + ' ' + s(b2.category)) - /spec|finish|project manual/i.test(s(a.name) + ' ' + s(a.category))); });
        const files = [];
        for (const f of items.slice(0, 4)) { if (+f.size > 30 * 1048576) continue; const buf = await X.fileBytes(f.fileRef).catch(function(){ return null; }); if (Buffer.isBuffer(buf)) files.push({ name: s(f.name), buf }); }
        out.push({ id: s(j.id), title: s(j.title), files, tradeScopes: arr(j.tradeScopes), specMats: [] });
      }
      return out;
    },
    aiReady: function(){ return require('./ai.js').ready(); },
    ask: function(o){ return require('./ai.js').ask(o); },
    info: async function(p){
      const u = sbUrl() + '/storage/v1/object/' + BUCKET + '/' + enc(p);
      let r = await fetch(u, { method: 'HEAD', headers: SH() }).catch(function(){ return null; });
      let n = r && r.ok ? +(r.headers.get('content-length') || 0) : 0;
      if (!n) { r = await fetch(u, { headers: SH({ Range: 'bytes=0-0' }) }).catch(function(){ return null; }); if (!r || !(r.ok || r.status === 206)) return null;
        const cr = s(r.headers.get('content-range')); n = +((/\/(\d+)$/.exec(cr) || [])[1] || r.headers.get('content-length') || 0); try { await r.arrayBuffer(); } catch (e) {} }
      return { size: n };
    },
    /* the CRM people record (gc_kv "users"), for the role */
    user: async function(email){
      try {
        const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.users', { headers: SH() });
        if (!r.ok) return null;
        const a = await r.json(); let v = a && a[0] && a[0].value;
        if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } }
        return arr(v).find(function(u){ return u && low(u.email) === low(email); }) || null;
      } catch (e) { return null; }
    }
  };
}

module.exports = { BUCKET, KEEP, safeId, allowed, act, load, save, version, handoff, specHandoff, realDeps, PLAN_TYPES, safeName, planPathOk, _t: { curPath, verPath } };
