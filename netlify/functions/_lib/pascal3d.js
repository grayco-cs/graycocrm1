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

/* versions: the archive list; version: one archived copy (to look at / restore by saving it again from the page) */
async function version(D, id, rev){
  const cur = rec(await D.get(curPath(id))); if (!cur) return { ok: false, code: 404, error: 'No model saved for this job yet.' };
  const h = arr(cur.history).find(function(x){ return +x.rev === +rev; }); if (!h) return { ok: false, code: 404, error: 'That version is no longer kept.' };
  const old = rec(await D.get(h.path)); if (!old) return { ok: false, code: 404, error: 'That version is no longer kept.' };
  return { ok: true, id, rev: +old.rev, at: s(old.at), by: s(old.by), scene: typeof old.scene === 'string' ? old.scene : null };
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

module.exports = { BUCKET, KEEP, safeId, allowed, act, load, save, version, handoff, realDeps, _t: { curPath, verPath } };
