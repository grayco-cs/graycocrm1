// netlify/functions/_lib/bigplans.js — patch BIGPLANS (owner 12/1): BIG PLAN SETS in the CRM, the CLOSED-JOB ARCHIVE, LOST JOBS, and
// "model built → move the plan set to Google Drive".
//
// Where things are:
//   · a big plan set (300 MB – 2 GB, 400 pages) is uploaded by the browser straight into the private bucket "crm-plans" (TUS,
//     resumable; docs/bigplans.sql) at jobs/<job>/<file id>/<name>; the job's record of it is a row in gc_kv "gc_bigplans"
//     { id, pid, job, po, name, size, type, bucket, path, md5 (of the whole file, worked out while uploading), uploadedAt, by,
//       state: 'stored' | 'moving' | 'archived' | 'moved' | 'deleted', keep (a person marked it "keep for records"),
//       lostDeleteAt (the job is Lost: the plans go then), pbUsedAt (opened in PlanBuilder), stub { where, link, at, size, why } }
//     and an archive is a row { kind: 'archive', id: 'arc_…', pid, state: 'uploading' | 'built' | 'verified' | 'verify-failed', where:
//     'drive' | 'download', md5, size, link, files: [the big files it holds] }.
//   · EVERY archive / move / delete / schedule is a line in gc_kv "gc_bigplans_log" { at, who, act, pid, job, fileId, name, size, where,
//     link, why } — never pruned (kept forever; the nightly backup copies gc_kv too).
//   · settings: gc_kv "gc_bigplans_settings" [{ id: 'settings', autoMoveDays: 0 }] (0 = off: a plan set moves only when a person asks).
//
// The rules (bigplans-core.js policy, the same file the CRM page uses):
//   · NOTHING is deleted before a VERIFIED copy exists: Google Drive's own md5Checksum + size of the uploaded file must equal what was
//     sent (and, for a plan set, the MD5 taken when it was uploaded); for a download, the person re-selects the saved file and its MD5
//     must equal the one taken while the archive was built. Only then are the BIG files removed from CRM storage, each leaving a stub.
//     Records, documents, photos, notes and money stay in the CRM. A file marked "keep for records" is never removed.
//   · LOST: the plan sets of a job marked Lost are removed 30 days later (the job record, notes, bids, e-mails, small documents and
//     anything kept for records stay); reopening the job or "Keep plans" cancels. Run by the nightly gc-backup (an existing daily
//     scheduled function — no new timer).
//   · MODEL BUILT: a plan set whose job has a PlanBuilder plan (gc_pb_plans) saved after it was opened there may MOVE to Google Drive
//     ("GrayCo Plans/<PO> <job>/") — never while the bid portal serves the job's plans to subs for an open bid.
//   · Admins and the office archive / move / un-keep; any staff uploads, opens and marks "keep"; PMs see the status. Roles, never names.
'use strict';
const crypto = require('crypto');
const C = require('../../../bigplans-core.js');
const P = C.policy;
const FILES = 'gc_bigplans', LOG = 'gc_bigplans_log', SETTINGS = 'gc_bigplans_settings';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function iso(ms){ return new Date(ms).toISOString(); }
function rid(p){ return p + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }
function role(){ return require('./staff-role.js'); }
function canArchive(who){ return role().isOfficeOrAdmin(who); }
function jobName(p){ return s(p && (p.name || p.title || p.client)) || 'Job'; }
function poOf(p){ return s(p && (p.po || p.autoPO || p.poNumber)); }
function folderName(p){ return C.safeName([poOf(p), jobName(p)].filter(Boolean).join(' '), 120); }

/* ── the real connections (tests pass their own) ──────────────────────────────────────────────── */
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function SH(extra){ const k = svc(); return Object.assign(/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, extra || {}); }
function enc(path){ return String(path).split('/').map(encodeURIComponent).join('/'); }
function realDeps(){
  const core = () => require('../portal.js')._core;
  const G = () => require('../gdrive.js')._drive;
  return {
    now: () => Date.now(),
    kvList: async function(key){ const r = await core().kvListRead(key); if (!r) throw new Error('could not read ' + key); return r.list; },
    kvUpdate: function(key, mutate){ return core().kvListUpdate(key, mutate); },
    crm: async function(){
      const C0 = core(), d = await C0.crmData(true); let pb = [];
      try { pb = arr((await C0.kvRead(['gc_pb_plans'])).gc_pb_plans); } catch (e) {}
      return { projects: arr(d.projects).filter(p => p && p.id != null && C0.findProject(d, p.id)), leads: arr(d.leads), plans: pb };
    },
    storage: {
      del: async function(bucket, paths){
        const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket, { method: 'DELETE', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths }) });
        if (!r.ok) throw new Error('the file store answered ' + r.status);
        const j = await r.json().catch(() => []); return Array.isArray(j) ? j.length : 0;
      },
      sign: async function(bucket, path, secs, download){
        const r = await fetch(sbUrl() + '/storage/v1/object/sign/' + bucket + '/' + enc(path), { method: 'POST', headers: SH({ 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: secs || 21600 }) });
        const j = await r.json().catch(() => ({})); const u = s(j.signedURL || j.signedUrl);
        if (!r.ok || !u) throw new Error('could not sign the file (' + r.status + ')');
        return sbUrl() + '/storage/v1' + (u.charAt(0) === '/' ? u : '/' + u) + (download ? '&download=' + encodeURIComponent(download) : '');
      },
      size: async function(bucket, path){
        const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { method: 'HEAD', headers: SH() }).catch(() => null);
        if (!r || !r.ok) return null; const n = +(r.headers.get('content-length') || 'NaN'); return isFinite(n) ? n : null;
      },
      read: async function(bucket, path, start, end){
        const r = await fetch(sbUrl() + '/storage/v1/object/' + bucket + '/' + enc(path), { headers: SH({ Range: 'bytes=' + start + '-' + end }) });
        if (r.status !== 206 && r.status !== 200) throw new Error('the file store answered ' + r.status);
        const b = new Uint8Array(await r.arrayBuffer()); return r.status === 200 && start > 0 ? b.subarray(start, end + 1) : b.subarray(0, end - start + 1);
      }
    },
    drive: {
      configured: () => { try { return G().configured(); } catch (e) { return false; } },
      /* kind 'closed' → GrayCo Closed Jobs/<PO> <job>/ ; 'plans' → GrayCo Plans/<PO> <job>/ (GDRIVE_ARCHIVE_ID / GDRIVE_PLANS_ID may name those top folders) */
      folder: async function(kind, p){
        const g = G(), top = kind === 'closed' ? 'GrayCo Closed Jobs' : 'GrayCo Plans', env = s(kind === 'closed' ? process.env.GDRIVE_ARCHIVE_ID : process.env.GDRIVE_PLANS_ID).replace(/[^A-Za-z0-9_-]/g, '');
        async function child(parent, name, props){
          const q = encodeURIComponent("'" + parent + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false and " + (props ? "appProperties has { key='gcKey' and value='" + props + "' }" : "name = '" + name.replace(/'/g, "\\'") + "'"));
          const f = await g.api('files?q=' + q + '&fields=files(id,name,webViewLink)&pageSize=5&' + g.ALL);
          if (f.files && f.files.length) return f.files[0];
          return g.api('files?fields=id,name,webViewLink&supportsAllDrives=true', { method: 'POST', body: JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.folder', parents: [parent], appProperties: props ? { gcKey: props } : {} }) });
        }
        const root = env || (await child(g.root(), top)).id;
        const f = await child(root, folderName(p), kind + '_' + s(p.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60));
        return { id: f.id, url: f.webViewLink || ('https://drive.google.com/drive/folders/' + f.id) };
      },
      start: async function(folderId, name, type, size, origin){
        const g = G(), h = { Authorization: 'Bearer ' + await g.token(), 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type || 'application/octet-stream' };
        if (size) h['X-Upload-Content-Length'] = String(size); if (origin) h.Origin = origin;
        const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,size,md5Checksum,webViewLink', { method: 'POST', headers: h,
          body: JSON.stringify({ name: C.safeName(name, 180), parents: [folderId], description: 'GrayCo CRM archive' }) });
        const url = r.headers.get('location'); if (!r.ok || !url) throw new Error('Google Drive would not start the upload (' + r.status + ')');
        return url;
      },
      put: async function(url, chunk, start, total){
        const end = start + chunk.length - 1;
        const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': chunk.length ? 'bytes ' + start + '-' + end + '/' + (total == null ? '*' : total) : 'bytes */' + total }, body: chunk });
        if (r.status === 308) return { done: false };
        if (r.ok) return { done: true, file: await r.json().catch(() => ({})) };
        throw new Error('Google Drive answered ' + r.status);
      },
      meta: async function(id){ const g = G(); return g.api('files/' + encodeURIComponent(id) + '?fields=id,name,size,md5Checksum,webViewLink,trashed&supportsAllDrives=true'); }
    },
    /* the bid-portal jobs tied to this CRM job; null = the portal could not be read (then nothing moves) */
    bidJobs: async function(pid, leadIds){
      try { const SP = require('../subportal.js')._hub; const rows = await SP.listRows([SP.eq('collection', 'jobs')]);
        return rows.map(r => r.data || {}).filter(j => s(j.crmProjectId) === s(pid) || (s(j.crmLeadId) && leadIds.indexOf(s(j.crmLeadId)) > -1)); }
      catch (e) { return null; }
    },
    /* hand plan sets to the background mover (a Drive upload of 2 GB takes longer than an ordinary function may run) */
    kick: async function(ids, why){
      const ts = Date.now(), body = { ids: ids, ts: ts, sig: sign(ids, ts), why: why || '' };
      const base = s(process.env.URL || process.env.DEPLOY_URL || 'https://crm.grayco-cs.com').replace(/\/$/, '');
      const r = await fetch(base + '/.netlify/functions/bigplans-move-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
      return !!(r && (r.status === 202 || r.ok));
    }
  };
}
/* the background mover only takes work signed with the server's own key (never a key in the page) */
function sign(ids, ts){ return crypto.createHmac('sha256', 'gc-bigplans|' + svc()).update(arr2(ids).join(',') + '|' + ts).digest('hex'); }
function arr2(v){ return Array.isArray(v) ? v.map(s) : []; }
function signOk(ids, ts, sig){ if (!svc() || !(Math.abs(Date.now() - (+ts || 0)) < 15 * 60e3)) return false; const a = Buffer.from(sign(ids, ts)), b = Buffer.from(s(sig)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ── small helpers over the lists ─────────────────────────────────────────────────────────────── */
async function logAdd(D, entries){
  entries = arr(entries); if (!entries.length) return true;
  const now = iso(D.now());
  entries.forEach(e => { e.id = e.id || rid('bl_'); e.at = e.at || now; });
  const ids = entries.map(e => e.id);
  const r = await D.kvUpdate(LOG, function(l){ return { list: l.concat(entries), check: function(a){ return ids.every(id => a.some(x => x.id === id)); } }; });
  return !!(r && r.ok);
}
async function filesSet(D, change){   /* change(list) → { list, result } | null */
  return D.kvUpdate(FILES, function(l){ const m = change(l); return m ? { list: m.list, result: m.result } : null; });
}
async function patchFile(D, id, fields){
  return filesSet(D, function(l){ const i = l.findIndex(x => s(x.id) === s(id)); if (i < 0) return null; l[i] = Object.assign({}, l[i], fields, { updatedAt: iso(D.now()) }); return { list: l, result: l[i] }; });
}
async function settingsGet(D){ try { const l = await D.kvList(SETTINGS); return Object.assign({ autoMoveDays: 0 }, l.find(x => x.id === 'settings') || {}); } catch (e) { return { autoMoveDays: 0 }; } }
function findJob(crm, pid){ return arr(crm.projects).find(p => s(p.id) === s(pid)) || null; }
function whoOf(who){ return s(who && (who.email || who.name)) || 'system'; }
function view(f, crm, bidOpen){
  const o = Object.assign({}, f);
  if (f.kind !== 'archive') { const mb = P.modelBuilt(f, crm && crm.plans); o.model = mb; o.removable = P.removable(f); }
  return o;
}

/* ── removing a big file after a verified copy (or a due lost-job schedule) ─────────────────────── */
async function removeFiles(D, list, stubOf, logOf){
  const done = [], failed = [];
  for (const f of list) {
    if (!P.removable(f) && !(f.state === 'moving')) { failed.push({ id: f.id, why: f.keep ? 'kept for records' : 'not removable (' + f.state + ')' }); continue; }
    try { await D.storage.del(s(f.bucket) || P.BUCKET, [s(f.path)]); }
    catch (e) { failed.push({ id: f.id, why: s(e && e.message) }); continue; }
    const stub = stubOf(f);
    await patchFile(D, f.id, { state: stub.state, stub: stub.stub, lostDeleteAt: undefined, movingAt: undefined });
    done.push(f.id);
    await logAdd(D, [logOf(f, stub)]);
  }
  return { done, failed };
}

/* ── actions (the CRM asks bigplans.js; who = the staff check's answer) ─────────────────────────── */
async function list(D, who, b){
  const pid = s(b.pid), crm = await D.crm(), job = findJob(crm, pid);
  const all = await D.kvList(FILES), mine = all.filter(x => s(x.pid) === pid);
  const lg = (await D.kvList(LOG).catch(() => [])).filter(x => s(x.pid) === pid).slice(-200);
  const st = await settingsGet(D);
  let bid = undefined;
  if (mine.some(f => f.kind !== 'archive' && f.state === 'stored')) { const leads = arr(crm.leads).filter(l => s(l.projectId) === pid || s(l.convertedTo) === pid).map(l => s(l.id)); const bj = await D.bidJobs(pid, leads); bid = bj === null ? { unknown: true } : (P.bidOpen(bj, D.now()) ? { open: true, title: s(P.bidOpen(bj, D.now()).title), due: s(P.bidOpen(bj, D.now()).bidDueDate) } : { open: false }); }
  return { ok: true, pid: pid, status: s(job && job.status), lost: P.isLost(job && job.status), closed: P.isClosed(job && job.status),
    files: mine.map(f => view(f, crm)), log: lg, settings: st, drive: { configured: !!D.drive.configured() }, bid: bid,
    can: { archive: canArchive(who), admin: role().isAdmin(who), upload: true } };
}
async function register(D, who, b){
  const pid = s(b.pid), id = s(b.id), name = C.safeName(b.name, 200), size = Math.floor(+b.size || 0), md5 = low(b.md5);
  if (!pid || !/^bp[a-z0-9]{6,40}$/.test(id) || !size) return { ok: false, error: 'Missing job, file or size.' };
  if (!/^[0-9a-f]{32}$/.test(md5)) return { ok: false, error: 'Missing the file fingerprint.' };
  const path = s(b.path); if (path !== C.objectName(pid, id, b.name)) return { ok: false, error: 'That is not where this job\'s plans are stored.' };
  const crm = await D.crm(), job = findJob(crm, pid); if (!job) return { ok: false, error: 'No such job.' };
  const there = await D.storage.size(P.BUCKET, path);
  if (there != null && there !== size) return { ok: false, error: 'The stored file is ' + C.mb(there) + ', not ' + C.mb(size) + ' — upload it again.' };
  const now = D.now();
  const rec = { id: id, pid: pid, job: jobName(job), po: poOf(job), name: name, size: size, type: s(b.type).slice(0, 100) || 'application/pdf', bucket: P.BUCKET, path: path, md5: md5, kind: 'plan',
    state: 'stored', keep: false, uploadedAt: iso(now), by: whoOf(who), sizeChecked: there != null };
  const step = P.lostStep(rec, job.status, now); if (step.act === 'schedule') rec.lostDeleteAt = step.at;
  const r = await filesSet(D, function(l){ if (l.some(x => s(x.id) === id)) return null; return { list: l.concat([rec]), result: rec }; });
  if (!r || !r.ok) return { ok: false, error: 'Could not save the plan set on the job (try again).' };
  await logAdd(D, [{ who: whoOf(who), act: 'upload', pid: pid, job: rec.job, fileId: id, name: name, size: size, where: 'CRM storage' }].concat(rec.lostDeleteAt ? [{ who: 'system', act: 'lost-scheduled', pid: pid, job: rec.job, fileId: id, name: name, size: size, why: 'job is Lost — plans deleted ' + rec.lostDeleteAt.slice(0, 10) }] : []));
  return { ok: true, file: rec };
}
async function fileOf(D, id){ return (await D.kvList(FILES)).find(x => s(x.id) === s(id)) || null; }
async function signFile(D, who, b){
  const f = await fileOf(D, b.id); if (!f || f.state !== 'stored') return { ok: false, error: f ? 'This plan set is no longer in the CRM (' + s(f.stub && f.stub.where) + ').' : 'No such plan set.' };
  return { ok: true, url: await D.storage.sign(f.bucket || P.BUCKET, f.path, 6 * 3600, b.download ? f.name : ''), name: f.name, size: f.size };
}
async function pbUsed(D, who, b){
  const f = await fileOf(D, b.id); if (!f) return { ok: false, error: 'No such plan set.' };
  if (!f.pbUsedAt) { await patchFile(D, f.id, { pbUsedAt: iso(D.now()), pbUsedBy: whoOf(who) }); await logAdd(D, [{ who: whoOf(who), act: 'opened-in-planbuilder', pid: f.pid, job: f.job, fileId: f.id, name: f.name }]); }
  return { ok: true };
}
async function keep(D, who, b){
  const f = await fileOf(D, b.id); if (!f) return { ok: false, error: 'No such plan set.' };
  const on = b.keep !== false;
  if (!on && !canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office can take "keep for records" off.' };
  const fields = { keep: on, keepBy: whoOf(who), keepAt: iso(D.now()) };
  if (on && f.lostDeleteAt) fields.lostDeleteAt = undefined;
  await patchFile(D, f.id, fields);
  await logAdd(D, [{ who: whoOf(who), act: on ? 'keep' : 'unkeep', pid: f.pid, job: f.job, fileId: f.id, name: f.name, size: f.size, why: on ? (f.lostDeleteAt ? 'kept for records — the lost-job deletion is cancelled' : 'kept for records') : 'no longer kept for records' }]);
  return { ok: true };
}
/* the job's status now → the lost schedule (the CRM asks when it shows the job; the nightly run does it for every job) */
async function lostSync(D, who, pids){
  const crm = await D.crm(), now = D.now(), out = { scheduled: 0, cancelled: 0, deleted: 0, failed: 0 }, logs = [], dueDel = [];
  const want = pids ? pids.map(s) : null;
  const r = await filesSet(D, function(l){
    let n = 0;
    l.forEach(function(f, i){
      if (want && want.indexOf(s(f.pid)) < 0) return;
      const job = findJob(crm, f.pid); if (!job) return;   /* a job that is gone (deleted) is never acted on here */
      const st = P.lostStep(f, job.status, now);
      if (st.act === 'schedule') { l[i] = Object.assign({}, f, { lostDeleteAt: st.at, lostAt: iso(now) }); n++; out.scheduled++; logs.push({ who: whoOf(who), act: 'lost-scheduled', pid: f.pid, job: f.job, fileId: f.id, name: f.name, size: f.size, why: 'job marked Lost — plans deleted ' + st.at.slice(0, 10) + ' unless reopened or kept' }); }
      else if (st.act === 'cancel') { const o = Object.assign({}, f); delete o.lostDeleteAt; delete o.lostAt; l[i] = o; n++; out.cancelled++; logs.push({ who: whoOf(who), act: 'lost-cancelled', pid: f.pid, job: f.job, fileId: f.id, name: f.name, why: st.why }); }
      else if (st.act === 'delete') dueDel.push(f);
    });
    return n ? { list: l } : null;
  });
  if (r && r.ok === false) throw new Error('could not save the lost-job schedule');
  await logAdd(D, logs);
  if (dueDel.length) {
    const res = await removeFiles(D, dueDel, function(f){ return { state: 'deleted', stub: { where: 'deleted', why: 'job lost — plans deleted after 30 days', at: iso(now), size: f.size } }; },
      function(f){ return { who: 'system (nightly)', act: 'lost-deleted', pid: f.pid, job: f.job, fileId: f.id, name: f.name, size: f.size, where: 'CRM storage', why: 'job Lost since ' + s(f.lostAt).slice(0, 10) + '; 30 days passed' }; });
    out.deleted = res.done.length; out.failed = res.failed.length;
  }
  return out;
}

/* ── the closed-job archive ────────────────────────────────────────────────────────────────────── */
async function archiveStart(D, who, b, origin){
  if (!canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office archives a job.' };
  const crm = await D.crm(), job = findJob(crm, b.pid); if (!job) return { ok: false, error: 'No such job.' };
  const files = (await D.kvList(FILES)).filter(f => s(f.pid) === s(job.id) && f.kind !== 'archive');
  const ids = arr2(b.files).filter(id => files.some(f => s(f.id) === id));
  const name = C.safeName(b.name || (folderName(job) + ' — closed-job archive.zip'), 180);
  const rec = { id: rid('arc_'), kind: 'archive', pid: s(job.id), job: jobName(job), po: poOf(job), name: name, files: ids, startedBy: whoOf(who), startedAt: iso(D.now()), state: 'uploading', why: s(b.why) || 'closed job' };
  const out = { ok: true, archiveId: rec.id, name: name };
  if (D.drive.configured() && b.where !== 'download') {
    const fo = await D.drive.folder('closed', job);
    rec.where = 'drive'; rec.folderUrl = fo.url; rec.folderId = fo.id;
    out.uploadUrl = await D.drive.start(fo.id, name, 'application/zip', null, origin); out.where = 'drive'; out.folderUrl = fo.url;
  } else { rec.where = 'download'; rec.state = 'building'; out.where = 'download'; }
  await filesSet(D, l => ({ list: l.concat([rec]) }));
  await logAdd(D, [{ who: whoOf(who), act: 'archive-started', pid: rec.pid, job: rec.job, fileId: rec.id, name: name, where: rec.where === 'drive' ? 'Google Drive · ' + rec.folderUrl : 'download to this computer' }]);
  return out;
}
async function deleteAfterArchive(D, who, arc, where, link){
  const all = await D.kvList(FILES), now = iso(D.now());
  const list = all.filter(f => arc.files.indexOf(s(f.id)) > -1 && s(f.pid) === s(arc.pid) && P.removable(f));
  const kept = all.filter(f => arc.files.indexOf(s(f.id)) > -1 && f.keep === true).map(f => f.id);
  const res = await removeFiles(D, list, function(f){ return { state: 'archived', stub: { where: where, link: link || '', at: now, size: f.size, archiveId: arc.id, archiveName: arc.name, savedBy: whoOf(who) } }; },
    function(f){ return { who: whoOf(who), act: 'deleted-after-archive', pid: f.pid, job: f.job, fileId: f.id, name: f.name, size: f.size, where: where === 'drive' ? 'Google Drive · ' + link : 'download (' + arc.name + ', checked by ' + whoOf(who) + ')', link: link || '', why: 'in verified archive ' + arc.name }; });
  return { removed: res.done, failed: res.failed, kept: kept };
}
async function archiveVerify(D, who, b){
  if (!canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office archives a job.' };
  const arc = (await D.kvList(FILES)).find(x => x.kind === 'archive' && s(x.id) === s(b.archiveId)); if (!arc) return { ok: false, error: 'No such archive.' };
  if (arc.state === 'verified') return { ok: true, already: true, link: arc.link };
  const md5 = low(b.md5), size = Math.floor(+b.size || 0);
  let meta = null, why = '';
  if (arc.where === 'drive') {
    try { meta = await D.drive.meta(s(b.driveFileId)); } catch (e) { why = 'Google Drive could not be asked: ' + s(e && e.message); }
    if (meta && meta.trashed) why = 'the Drive file is in the trash';
    else if (meta && (low(meta.md5Checksum) !== md5 || +meta.size !== size)) why = 'Google Drive holds ' + C.mb(+meta.size) + ' (fingerprint ' + s(meta.md5Checksum).slice(0, 8) + '…) but ' + C.mb(size) + ' (' + md5.slice(0, 8) + '…) was sent';
  } else {   /* a download: the person re-selected the saved file; its fingerprint must equal the one taken while building */
    if (arc.state !== 'built') why = 'the archive was not finished';
    else if (low(arc.md5) !== md5 || +arc.size !== size) why = 'the file you picked is not the archive that was built (' + C.mb(size) + ' vs ' + C.mb(arc.size) + ')';
  }
  if (!/^[0-9a-f]{32}$/.test(md5)) why = why || 'no fingerprint was sent';
  if (why) {
    await patchFile(D, arc.id, { state: arc.where === 'drive' ? 'verify-failed' : arc.state, lastCheck: why });
    await logAdd(D, [{ who: whoOf(who), act: 'archive-verify-failed', pid: arc.pid, job: arc.job, fileId: arc.id, name: arc.name, why: why + ' — nothing was deleted' }]);
    return { ok: false, verified: false, error: 'Not verified: ' + why + '. Nothing was deleted.' };
  }
  const link = meta ? s(meta.webViewLink) || ('https://drive.google.com/file/d/' + s(meta.id) + '/view') : '';
  await patchFile(D, arc.id, { state: 'verified', verifiedAt: iso(D.now()), verifiedBy: whoOf(who), md5: md5, size: size, link: link, driveFileId: meta ? s(meta.id) : '' });
  await logAdd(D, [{ who: whoOf(who), act: 'archive-verified', pid: arc.pid, job: arc.job, fileId: arc.id, name: arc.name, size: size, where: arc.where === 'drive' ? 'Google Drive' : 'download', link: link, why: 'fingerprint ' + md5 }]);
  const del = await deleteAfterArchive(D, who, Object.assign({}, arc, { link: link }), arc.where, link);
  return { ok: true, verified: true, link: link, removed: del.removed, kept: del.kept, failed: del.failed };
}
async function downloadBuilt(D, who, b){
  if (!canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office archives a job.' };
  const md5 = low(b.md5), size = Math.floor(+b.size || 0); if (!/^[0-9a-f]{32}$/.test(md5) || !size) return { ok: false, error: 'Missing the archive fingerprint.' };
  const r = await filesSet(D, function(l){ const i = l.findIndex(x => x.kind === 'archive' && s(x.id) === s(b.archiveId) && x.where === 'download'); if (i < 0) return null; l[i] = Object.assign({}, l[i], { state: 'built', md5: md5, size: size, builtAt: iso(D.now()) }); return { list: l, result: l[i] }; });
  if (!r || !r.result) return { ok: false, error: 'No such archive.' };
  await logAdd(D, [{ who: whoOf(who), act: 'archive-built', pid: r.result.pid, job: r.result.job, fileId: r.result.id, name: r.result.name, size: size, where: 'download', why: 'waiting for the saved copy to be checked' }]);
  return { ok: true };
}

/* ── "model built" → move one plan set to Google Drive ─────────────────────────────────────────── */
async function moveGuard(D, f, crm){
  if (!f || f.kind === 'archive') return 'No such plan set.';
  if (f.state !== 'stored') return 'It is not in CRM storage any more.';
  if (f.keep === true) return 'It is marked "keep for records" — it stays in the CRM.';
  const mb = P.modelBuilt(f, crm.plans); if (!mb) return 'No PlanBuilder model has been built from it yet.';
  const leads = arr(crm.leads).filter(l => s(l.projectId) === s(f.pid) || s(l.convertedTo) === s(f.pid)).map(l => s(l.id));
  const bj = await D.bidJobs(f.pid, leads);
  if (bj === null) return 'The bid portal could not be checked just now — try again.';
  const open = P.bidOpen(bj, D.now());
  if (open) return 'The bid portal is serving these plans to subs for an open bid (' + (s(open.title) || 'bid job') + (open.bidDueDate ? ', due ' + s(open.bidDueDate) : '') + '). They can move once bidding closes.';
  return '';
}
async function moveStart(D, who, b){
  if (!canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office moves plan sets.' };
  const crm = await D.crm(), f = await fileOf(D, b.id), why = await moveGuard(D, f, crm);
  if (why) return { ok: false, error: why };
  if (D.drive.configured() && b.where !== 'download') {
    await patchFile(D, f.id, { state: 'moving', movingAt: iso(D.now()), movingBy: whoOf(who) });
    await logAdd(D, [{ who: whoOf(who), act: 'move-started', pid: f.pid, job: f.job, fileId: f.id, name: f.name, size: f.size, where: 'Google Drive (GrayCo Plans)', why: 'model built' }]);
    const k = await D.kick([f.id]);
    if (!k) { await patchFile(D, f.id, { state: 'stored', movingAt: undefined }); return { ok: false, error: 'The mover did not start — try again.' }; }
    return { ok: true, where: 'drive', queued: true };
  }
  return { ok: true, where: 'download', url: await D.storage.sign(f.bucket || P.BUCKET, f.path, 6 * 3600, f.name), md5: f.md5, size: f.size };
}
/* without Drive: the person saved the plan set and picked the saved copy again — same fingerprint as when it was uploaded */
async function moveVerifyLocal(D, who, b){
  if (!canArchive(who)) return { ok: false, code: 403, error: 'Only an admin or the office moves plan sets.' };
  const crm = await D.crm(), f = await fileOf(D, b.id), why = await moveGuard(D, f, crm);
  if (why) return { ok: false, error: why };
  if (!/^[0-9a-f]{32}$/.test(s(f.md5)) || low(b.md5) !== s(f.md5) || +b.size !== +f.size) {
    await logAdd(D, [{ who: whoOf(who), act: 'move-verify-failed', pid: f.pid, job: f.job, fileId: f.id, name: f.name, why: 'the saved copy does not match the plan set — nothing was deleted' }]);
    return { ok: false, error: 'The file you picked does not match the stored plan set. Nothing was deleted.' };
  }
  const res = await removeFiles(D, [f], g => ({ state: 'moved', stub: { where: 'download', at: iso(D.now()), size: g.size, savedBy: whoOf(who), why: 'model built — saved off the CRM' } }),
    g => ({ who: whoOf(who), act: 'moved-after-download', pid: g.pid, job: g.job, fileId: g.id, name: g.name, size: g.size, where: 'download (checked by ' + whoOf(who) + ')', why: 'model built; fingerprint ' + g.md5 }));
  return { ok: !!res.done.length, removed: res.done, failed: res.failed };
}
/* the background mover: CRM storage → Google Drive in 8 MB pieces, MD5 as it goes, checked against Drive and the upload fingerprint */
async function moveFiles(D, ids, opts){
  opts = opts || {};
  const crm = await D.crm(), out = [];
  for (const id of arr2(ids)) {
    const f = await fileOf(D, id);
    if (!f) { out.push({ id, ok: false, why: 'no such file' }); continue; }
    const g = Object.assign({}, f, { state: 'stored' });
    const why = f.state === 'moving' || f.state === 'stored' ? await moveGuard(D, g, crm) : 'not in CRM storage';
    if (why) { if (f.state === 'moving') await patchFile(D, f.id, { state: 'stored', movingAt: undefined }); await logAdd(D, [{ who: opts.by || 'system', act: 'move-skipped', pid: f.pid, job: f.job, fileId: f.id, name: f.name, why: why }]); out.push({ id, ok: false, why }); continue; }
    try {
      const job = findJob(crm, f.pid) || { id: f.pid, name: f.job, po: f.po };
      const fo = await D.drive.folder('plans', job), url = await D.drive.start(fo.id, f.name, f.type || 'application/pdf', f.size, '');
      const H = C.md5(), CH = 8 * 1048576; let file = null;
      for (let at = 0; at < f.size; at += CH) {
        const end = Math.min(f.size, at + CH) - 1, piece = await D.storage.read(f.bucket || P.BUCKET, f.path, at, end);
        if (piece.length !== end - at + 1) throw new Error('the file store sent ' + piece.length + ' bytes, not ' + (end - at + 1));
        H.update(piece);
        const r = await D.drive.put(url, piece, at, f.size); if (r.done) file = r.file;
      }
      const md5 = H.hex();
      if (s(f.md5) && md5 !== s(f.md5)) throw new Error('what was read from CRM storage does not match the upload fingerprint');
      const meta = await D.drive.meta(s(file && file.id));
      if (low(meta.md5Checksum) !== md5 || +meta.size !== +f.size) throw new Error('Google Drive holds ' + C.mb(+meta.size) + ' / ' + s(meta.md5Checksum).slice(0, 8) + '…, expected ' + C.mb(f.size) + ' / ' + md5.slice(0, 8) + '…');
      const link = s(meta.webViewLink) || ('https://drive.google.com/file/d/' + meta.id + '/view');
      const res = await removeFiles(D, [Object.assign({}, f, { state: 'stored' })], g2 => ({ state: 'moved', stub: { where: 'drive', link: link, folder: fo.url, at: iso(D.now()), size: g2.size, why: opts.auto ? 'model built — moved automatically' : 'model built' } }),
        g2 => ({ who: opts.by || s(f.movingBy) || 'system', act: 'moved-to-drive', pid: g2.pid, job: g2.job, fileId: g2.id, name: g2.name, size: g2.size, where: 'Google Drive · ' + link, link: link, why: (opts.auto ? 'automatic, ' : '') + 'model built; verified fingerprint ' + md5 }));
      out.push({ id, ok: !!res.done.length, link });
    } catch (e) {
      await patchFile(D, f.id, { state: 'stored', movingAt: undefined, lastMoveError: s(e && e.message).slice(0, 200) });
      await logAdd(D, [{ who: opts.by || 'system', act: 'move-failed', pid: f.pid, job: f.job, fileId: f.id, name: f.name, why: s(e && e.message).slice(0, 200) + ' — nothing was deleted' }]);
      out.push({ id, ok: false, why: s(e && e.message) });
    }
  }
  return out;
}

/* ── the nightly run (netlify/functions/gc-backup.js, after the backup) ──────────────────────────── */
async function sweep(D){
  D = D || realDeps();
  const out = { lost: null, moving: 0, autoMove: 0, reset: 0 };
  let all; try { all = await D.kvList(FILES); } catch (e) { return { error: 'gc_bigplans unreadable' }; }
  if (!all.length) return out;
  out.lost = await lostSync(D, { email: 'system (nightly)' }, null);
  const now = D.now();
  /* a move that never finished (the mover stopped): back to stored, so it can be tried again */
  const stale = all.filter(f => f.state === 'moving' && now - Date.parse(s(f.movingAt)) > 3 * 3600e3);
  for (const f of stale) { await patchFile(D, f.id, { state: 'stored', movingAt: undefined }); out.reset++; }
  const st = await settingsGet(D), days = Math.max(0, Math.floor(+st.autoMoveDays || 0));
  if (days && D.drive.configured()) {
    const crm = await D.crm(), due = [];
    for (const f of (await D.kvList(FILES))) {
      if (f.kind === 'archive' || f.state !== 'stored' || f.keep === true) continue;
      const mb = P.modelBuilt(f, crm.plans); if (!mb || Date.parse(mb.at) + days * 864e5 > now) continue;
      if (await moveGuard(D, f, crm)) continue;
      due.push(f.id);
    }
    for (const id of due) await patchFile(D, id, { state: 'moving', movingAt: iso(now), movingBy: 'automatic (' + days + ' days after the model)' });
    if (due.length) { await logAdd(D, due.map(id => ({ who: 'system (nightly)', act: 'auto-move-queued', fileId: id, pid: (all.find(x => x.id === id) || {}).pid, why: 'model built ' + days + '+ days ago' }))); if (await D.kick(due, 'auto')) out.autoMove = due.length; }
  }
  return out;
}
async function settingsSet(D, who, b){
  if (!role().isAdmin(who)) return { ok: false, code: 403, error: 'Only an admin changes this.' };
  const days = Math.max(0, Math.min(365, Math.floor(+b.autoMoveDays || 0)));
  await D.kvUpdate(SETTINGS, l => { const o = l.filter(x => x.id !== 'settings'); o.push({ id: 'settings', autoMoveDays: days, by: whoOf(who), at: iso(D.now()) }); return { list: o }; });
  await logAdd(D, [{ who: whoOf(who), act: 'settings', why: days ? 'plan sets move to Google Drive ' + days + ' days after the model is built' : 'automatic move off' }]);
  return { ok: true, autoMoveDays: days };
}

async function act(D, who, b, origin){
  const a = s(b.action);
  if (a === 'list') return list(D, who, b);
  if (a === 'register') {   /* patch AUTOTAKEOFF: a plan set landed → the automatic takeoff + 3D model, if the job is a prime bid or Priority 8+ */
    const r = await register(D, who, b);
    try { if (r && r.ok !== false && s(b.pid) && /\.pdf$/i.test(s(b.name || (r.file && r.file.name)))) await require('./autotakeoff.js').onPlansArrived(null, { jobId: s(b.pid), planFiles: [s((r.file && r.file.id) || b.id)], source: 'plan-set upload', by: who && who.email }); } catch (e) { /* never blocks the upload */ }
    return r;
  }
  if (a === 'sign') return signFile(D, who, b);
  if (a === 'pb-used') return pbUsed(D, who, b);
  if (a === 'keep') return keep(D, who, b);
  if (a === 'lost-sync') { const r = await lostSync(D, who, [s(b.pid)]); return Object.assign({ ok: true }, r); }
  if (a === 'archive-start') return archiveStart(D, who, b, origin);
  if (a === 'archive-built') return downloadBuilt(D, who, b);
  if (a === 'archive-verify') return archiveVerify(D, who, b);
  if (a === 'move') return moveStart(D, who, b);
  if (a === 'move-verify') return moveVerifyLocal(D, who, b);
  if (a === 'settings') return settingsSet(D, who, b);
  return { ok: false, error: 'Unknown action' };
}

module.exports = { act, sweep, moveFiles, lostSync, realDeps, signOk, sign, FILES, LOG, SETTINGS, _t: { removeFiles, moveGuard } };
