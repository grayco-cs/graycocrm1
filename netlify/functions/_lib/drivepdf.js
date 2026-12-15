/* netlify/functions/_lib/drivepdf.js — patch PLANTAKEOFF (owner 12/15: "Google Drive links should be pdfs in this portal though we should
   make sure we make them into PDFs for download measurement and keeps notes for their own takeoffs in the portal").

   Every Google Drive / Docs link a sub may see on a bid job (_lib/subvis.js visible(l, 'link') — never a staff-only 🔒 link, a plan room or a
   bid board) gets a PDF COPY in the bid site's own file store, put on the job's plan list (plans:<job>) exactly like an uploaded plan:
   subs open it in the plan viewer, measure on it, keep notes and download it. The Drive link stays on the job as the fallback.
     · a PDF on Drive            → files.get alt=media
     · a Google Doc / Sheet / Slides / Drawing → files.export application/pdf
     · a folder                  → each PDF / Google Doc in it (and in its sub-folders one level down), at most FOLDER_CAP files
     · no Google access (not shared with GrayCo's service account, Workspace refuses) → the public "anyone with the link" download
       (drive.google.com/uc?export=download, through Google's "can't scan this file for viruses" page for a big file; Docs → /export?format=pdf).
   Each copy is marked with its source link and Drive's modifiedTime (public copies: the file's SHA-256) — a newer version on Drive is copied
   again under the same name (the sub's takeoff stays on it); the older copy is archived in the job's drivepdf row, never deleted.
   A link taken off the job (or hidden from subs) → its copies leave the plan list for the archive (subs stop seeing them at once: subPlans).
   Google refusing → the link stays as it is; the reason is kept in the job's drivepdf row (staff only) and once in the job's staff history.
   Runs: bid-hub post / 🔗 plan link added → the background function drivepdf-background (signed with the server's own key); a sub loading
   their jobs / a job's plans when a copy is missing or old → the same hand-off (or, without it, a few seconds inline; it finishes later).
   Rows: sp_rows collection 'drivepdf' id <job> { links: { <driveId>: { url, label, state, why, at, checkedAt, files: [ids], via } },
         archive: [ { item, at, why } ], log: [ { at, what } ], lease } — staff only (no load key reads it). */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function DO(){ return require('./driveopen.js'); }
function SV(){ return require('./subvis.js'); }
const API = 'https://www.googleapis.com/drive/v3/';
const MAX_BYTES = 300 * 1024 * 1024, FOLDER_CAP = 25, LINK_CAP = 8, RECHECK_MS = 6 * 3600e3, PUBLIC_RECHECK_MS = 12 * 3600e3, RETRY_MS = 30 * 60e3;
const GDOC = { 'application/vnd.google-apps.document': 1, 'application/vnd.google-apps.spreadsheet': 1, 'application/vnd.google-apps.presentation': 1, 'application/vnd.google-apps.drawing': 1 };
const FOLDER = 'application/vnd.google-apps.folder';

/* ── which links ── */
function kindOf(url){
  let p = ''; try { p = new URL(s(url)).pathname; } catch (e) { return ''; }
  const m = p.match(/\/(document|spreadsheets|presentation|drawings)\/d\//); if (m) return m[1];
  if (/\/drive\/(?:u\/\d+\/)?folders\//.test(p)) return 'folder';
  return 'file';
}
function targets(job){
  const seen = {}, out = [];
  arr(job && job.plansLinks).forEach(l => { const fid = DO().fileIdOf(l.url); if (!fid || seen[fid] || !SV().visible(l, 'link')) return; seen[fid] = 1; out.push({ fid, url: s(l.url), label: s(l.label) || 'Plans', by: s(l.by), kind: kindOf(l.url) }); });
  return out.slice(0, LINK_CAP);
}
/* a copy is shown to subs only while its source link is on the job and visible to subs (read time — subportal.js subPlans) */
function srcVisible(item, job){
  const d = item && item.drive; if (!d) return true;
  return targets(job).some(t => t.fid === s(d.srcId) || t.url === s(d.src));
}
function needs(st, t, now){
  const L = st && st.links && st.links[t.fid]; if (!L) return true;
  if (L.state === 'copied') return now - (Date.parse(L.checkedAt) || 0) > (L.via === 'public' ? PUBLIC_RECHECK_MS : RECHECK_MS);
  if (L.state === 'partial') return true;
  return now - (Date.parse(L.checkedAt) || 0) > RETRY_MS;
}
/* does this job want work now? (cheap: the drivepdf row + the job only) */
function due(job, st, now){
  const tg = targets(job); now = now || Date.now();
  if (st && +st.lease > now) return false;
  return tg.some(t => needs(st, t, now));
}

/* ── Google ── */
async function tokens(hints){
  const out = [], D = DO();
  const d = D.driveSa(); if (d) out.push({ via: 'drive', get: () => D.saToken(d.email, d.key, '') });
  const w = D.wsSa(); if (w) Array.from(new Set(arr([]).concat((hints || []).map(x => s(x).toLowerCase())).filter(e => /@grayco-cs\.com$/i.test(e)))).slice(0, 3)
    .forEach(e => out.push({ via: 'workspace', get: () => D.saToken(w.email, w.key, e) }));
  return out;
}
async function gjson(t, path){
  const r = await fetch(API + path, { headers: { Authorization: 'Bearer ' + t } });
  let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
  return { ok: r.ok, status: r.status, j };
}
async function gbytes(t, path){
  const r = await fetch(API + path, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return { ok: false, status: r.status };
  const len = +(r.headers && r.headers.get && r.headers.get('content-length')) || 0;
  if (len > MAX_BYTES) return { ok: false, status: 413 };
  return { ok: true, buf: Buffer.from(await r.arrayBuffer()) };
}
const META = 'fields=id,name,mimeType,modifiedTime,size,trashed&supportsAllDrives=true';
/* the files behind a link, with the token that can read them → { via, tok, files: [{ id, name, mimeType, modifiedTime, size }] } | null */
async function listVia(t, fid){
  const m = await gjson(t, 'files/' + fid + '?' + META);
  if (!m.ok || m.j.trashed) return null;
  if (m.j.mimeType !== FOLDER) return [m.j];
  const files = [], sub = [];
  const ls = async function(id){
    const q = encodeURIComponent("'" + id + "' in parents and trashed = false");
    const r = await gjson(t, 'files?q=' + q + '&fields=files(id,name,mimeType,modifiedTime,size)&pageSize=200&orderBy=name&supportsAllDrives=true&includeItemsFromAllDrives=true');
    return r.ok ? arr(r.j.files) : [];
  };
  (await ls(fid)).forEach(f => { if (f.mimeType === FOLDER) sub.push(f); else files.push(f); });
  for (const f of sub.slice(0, 10)) { if (files.length >= FOLDER_CAP * 2) break; (await ls(f.id)).forEach(x => { if (x.mimeType !== FOLDER) files.push(Object.assign({}, x, { folder: s(f.name) })); }); }
  const seen = {}; return files.filter(f => (f.mimeType === 'application/pdf' || GDOC[f.mimeType]) && !seen[f.id] && (seen[f.id] = 1)).slice(0, FOLDER_CAP);
}
async function filesOf(t0, hints){
  for (const k of await tokens(hints)) {
    let t = ''; try { t = await k.get(); } catch (e) { t = ''; } if (!t) continue;
    let list = null; try { list = await listVia(t, t0.fid); } catch (e) { list = null; }
    if (list) return { via: k.via, tok: t, files: list };
  }
  return null;
}
async function download(tok, f){
  if (f.mimeType === 'application/pdf') { if (+f.size > MAX_BYTES) return { ok: false, why: 'too big' }; return gbytes(tok, 'files/' + f.id + '?alt=media&supportsAllDrives=true'); }
  return gbytes(tok, 'files/' + f.id + '/export?mimeType=application%2Fpdf');
}
/* ── no Google access: the public "anyone with the link" download (no credentials) ── */
function attr(tag, name){ const m = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"', 'i').exec(tag) || new RegExp('\\b' + name + "\\s*=\\s*'([^']*)'", 'i').exec(tag); return m ? m[1].replace(/&amp;/g, '&') : ''; }
/* Google's "can't scan this file for viruses" page → the real download address (the form, or the older confirm= link) */
function confirmUrl(html, id){
  const fm = /<form[^>]*id="download-form"[^>]*>([\s\S]*?)<\/form>/i.exec(html) || /<form[^>]*action="[^"]*(?:usercontent|uc\?)[^"]*"[^>]*>([\s\S]*?)<\/form>/i.exec(html);
  if (fm) {
    const action = attr(fm[0].slice(0, fm[0].indexOf('>') + 1), 'action'); if (!/^https:\/\/(drive\.usercontent\.google\.com|drive\.google\.com)\//.test(action)) return '';
    const q = new URLSearchParams(); (fm[1].match(/<input[^>]*>/gi) || []).forEach(i => { const n = attr(i, 'name'); if (n && /hidden/i.test(attr(i, 'type'))) q.set(n, attr(i, 'value')); });
    if (!q.get('id')) q.set('id', id);
    return action + (action.indexOf('?') > -1 ? '&' : '?') + q.toString();
  }
  const m = /href="(\/uc\?export=download[^"]*confirm=[^"]+)"/i.exec(html);
  return m ? 'https://drive.google.com' + m[1].replace(/&amp;/g, '&') : '';
}
function nameFromCd(cd){
  const a = /filename\*=UTF-8''([^;]+)/i.exec(s(cd)); if (a) { try { return decodeURIComponent(a[1]); } catch (e) {} }
  const b = /filename="([^"]+)"/i.exec(s(cd)); return b ? b[1] : '';
}
async function fetchPdf(url){
  const r = await fetch(url, { redirect: 'follow' });
  const ct = s(r.headers && r.headers.get && r.headers.get('content-type'));
  if (!r.ok) return { ok: false, status: r.status };
  const len = +(r.headers && r.headers.get && r.headers.get('content-length')) || 0; if (len > MAX_BYTES) return { ok: false, why: 'too big' };
  const buf = Buffer.from(await r.arrayBuffer());
  return { ok: true, buf, html: /text\/html/i.test(ct) || (!isPdf(buf) && /^\s*</.test(buf.slice(0, 200).toString('latin1'))), name: nameFromCd(r.headers && r.headers.get && r.headers.get('content-disposition')) };
}
async function publicCopy(t){
  if (t.kind === 'folder') return { ok: false, why: 'folder needs Google access (share it with GrayCo\'s Drive)' };
  const id = t.fid;
  let url = t.kind === 'file' ? 'https://drive.google.com/uc?export=download&id=' + id
    : t.kind === 'drawings' ? 'https://docs.google.com/drawings/d/' + id + '/export/pdf' : 'https://docs.google.com/' + t.kind + '/d/' + id + '/export?format=pdf';
  let r = await fetchPdf(url);
  if (r.ok && r.html && t.kind === 'file') { const c = confirmUrl(r.buf.toString('utf8'), id); if (c) r = await fetchPdf(c); else return { ok: false, why: /ServiceLogin|accounts\.google\.com|Request access|You need access/i.test(r.buf.toString('utf8')) ? 'restricted' : 'not a PDF' }; }
  if (!r.ok) return { ok: false, why: r.why || (r.status === 403 || r.status === 401 ? 'restricted' : r.status === 404 ? 'not found' : 'status ' + r.status) };
  if (r.html) return { ok: false, why: 'restricted' };
  if (!isPdf(r.buf)) return { ok: false, why: 'not a PDF' };
  return { ok: true, buf: r.buf, name: r.name };
}

/* ── the copy ── */
function isPdf(buf){ return !!buf && buf.length > 4 && buf.slice(0, 1024).toString('latin1').indexOf('%PDF-') > -1; }
function sha(buf){ return crypto.createHash('sha256').update(buf).digest('hex'); }
function pdfName(n){ n = s(n).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'Plans'; return /\.pdf$/i.test(n) ? n : n.replace(/\.(docx?|xlsx?|pptx?|gdoc|gsheet|gslides)$/i, '') + '.pdf'; }
function safe(n){ return s(n).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-70) || 'plans.pdf'; }
function ver(f){ return s(f.modifiedTime) || ''; }
function itemOf(t, f, buf, via, jobId, path, at){
  return { name: pdfName(f.name), size: buf.length, type: 'application/pdf', fileRef: path, category: f.folder ? 'Plans / ' + s(f.folder).slice(0, 60) : 'Plans', sha: sha(buf),
    at, by: 'Google Drive', kind: 'plans', trades: [],
    drive: { src: t.url, srcId: t.fid, id: s(f.id), modifiedTime: ver(f), v: ver(f) || sha(buf).slice(0, 16), via, label: t.label } };
}

/* real connections (tests pass their own, or stub fetch under these) */
function realDeps(){
  const SP = () => require('../subportal.js')._hub;
  return {
    now: () => Date.now(),
    getState: async id => { const r = await SP().getRow('drivepdf', id); return r ? r.data : null; },
    putState: (id, st) => SP().upsertRows([{ collection: 'drivepdf', id, job_id: id, data: st }], 'drivepdf'),
    getItems: id => SP().plansOf(id),
    putItems: (id, items) => SP().upsertRows([{ collection: 'plans', id, job_id: id, data: { items } }], 'Google Drive copy'),
    storagePut: (path, buf) => SP().storagePut(path, buf, 'application/pdf'),
    staffLog: async (id, what) => { const r = await SP().getRow('jobs', id); if (!r || !r.data) return; const j = Object.assign({}, r.data);
      j.log = arr(j.log).concat([{ at: new Date().toISOString(), by: 'Google Drive copy', what: s(what).slice(0, 300) }]).slice(-300); await SP().upsertRows([SP().rowFor('jobs', j)], 'drivepdf'); }
  };
}

/* do the work for one job: → { ok, copied, kept, refused: [{ label, why }], archived, busy, more } */
async function ensure(job, opt){
  opt = opt || {}; const D = opt.deps || realDeps(), now = D.now(), deadline = now + (opt.budgetMs || 8000);
  if (!job || !s(job.id)) return { ok: false, why: 'no job' };
  const tg = targets(job);
  const st = Object.assign({ links: {}, archive: [], log: [] }, (await D.getState(job.id)) || {});
  if (+st.lease > now && !opt.force) return { ok: true, busy: true };
  let items = arr(await D.getItems(job.id));
  const gone = items.filter(i => i.drive && !srcVisible(i, job));
  const todo = tg.filter(t => opt.force || needs(st, t, now));
  if (!todo.length && !gone.length) return { ok: true, copied: 0, nothing: true };
  st.lease = now + (opt.leaseMs || 3 * 60e3); await D.putState(job.id, st);
  const at = new Date(now).toISOString(), added = [], refused = [], logs = [];
  let more = false;
  const hints = [job.postedBy, job.lastPostedBy, job.pmEmail, job.estimatorEmail, 'office@grayco-cs.com'];
  for (const t of todo) {
    if (D.now() > deadline) { more = true; break; }
    const prev = st.links[t.fid] || {}, L = { url: t.url, label: t.label, at: prev.at || at, checkedAt: at, files: [] };
    let res = null; try { res = await filesOf(t, hints.concat([t.by])); } catch (e) { res = null; }
    if (res) {
      L.via = res.via; let partial = false;
      for (const f of res.files) {
        const have = items.find(i => i.drive && s(i.drive.id) === s(f.id));
        if (have && ver(f) && s(have.drive.modifiedTime) === ver(f)) { L.files.push(s(f.id)); if (have.drive.src !== t.url) { /* same file, another link */ } continue; }
        if (ver(f) && dismissed(st, { drive: { id: f.id, v: ver(f) } })) continue;   /* staff took this version off */
        if (D.now() > deadline) { partial = true; more = true; break; }
        let dl = null; try { dl = await download(res.tok, f); } catch (e) { dl = { ok: false }; }
        if (!dl || !dl.ok || !isPdf(dl.buf)) { const why = (dl && (dl.why || (dl.status === 413 ? 'too big' : dl.status ? 'status ' + dl.status : ''))) || 'not a PDF'; logs.push('⚠ Drive file not copied (' + why + '): ' + s(f.name)); continue; }
        const path = 'staff/drive/' + safe(job.id) + '/' + s(f.id).slice(0, 60) + '-' + sha(dl.buf).slice(0, 10) + '-' + safe(pdfName(f.name));
        try { await D.storagePut(path, dl.buf); } catch (e) { logs.push('⚠ Drive file not stored (' + s(e && e.message).slice(0, 80) + '): ' + s(f.name)); continue; }
        added.push(itemOf(t, f, dl.buf, res.via, job.id, path, at)); L.files.push(s(f.id));
      }
      L.state = partial ? 'partial' : 'copied'; L.why = '';
    } else {
      let p = null; try { p = await publicCopy(t); } catch (e) { p = { ok: false, why: 'error' }; }
      if (p && p.ok) {
        const v = sha(p.buf).slice(0, 16), have = items.find(i => i.drive && s(i.drive.id) === t.fid);
        if (!have || s(have.drive.v) !== v) {
          const f = { id: t.fid, name: s(p.name) || (have ? have.name : t.label), modifiedTime: '' };
          const path = 'staff/drive/' + safe(job.id) + '/' + t.fid.slice(0, 60) + '-' + v.slice(0, 10) + '-' + safe(pdfName(f.name));
          try { await D.storagePut(path, p.buf); added.push(itemOf(t, f, p.buf, 'public', job.id, path, at)); } catch (e) { logs.push('⚠ Drive file not stored: ' + t.label); }
        }
        L.state = 'copied'; L.via = 'public'; L.why = ''; L.files = [t.fid];
      } else {
        L.state = 'refused'; L.why = s(p && p.why) || 'no access';
        refused.push({ label: t.label, url: t.url, why: L.why });
        if (prev.state !== 'refused' || prev.why !== L.why) logs.push('⚠ Drive link not copied to a PDF (' + L.why + '): ' + t.label + ' — subs still get the link. Share → Anyone with the link → Viewer, or share it with GrayCo\'s Drive.');
      }
    }
    if (L.state === 'copied' && prev.state !== 'copied') logs.push('📄 Drive link copied to PDF for subs: ' + t.label + (L.files.length > 1 ? ' (' + L.files.length + ' files)' : ''));
    st.links[t.fid] = L;
  }
  /* merge onto the freshest plan list (a staff save may have landed meanwhile) */
  const fresh = arr(await D.getItems(job.id)), archived = [];
  let list = fresh.filter(i => { if (i.drive && !srcVisible(i, job)) { archived.push({ item: i, at, why: 'link taken off / hidden' }); return false; } return true; });
  added.forEach(a => {
    const old = list.find(i => i.drive && s(i.drive.id) === s(a.drive.id));
    if ((old && s(old.drive.v) === s(a.drive.v)) || dismissed(st, a)) return;
    if (old) { archived.push({ item: old, at, why: 'newer version on Drive' }); a.name = old.name; list = list.map(i => i === old ? a : i); return; }
    const names = {}; list.forEach(i => { names[s(i.name).toLowerCase()] = 1; });
    if (names[a.name.toLowerCase()]) a.name = 'Drive — ' + a.name;
    list.push(a);
  });
  if (added.length || archived.length) await D.putItems(job.id, list);
  st.archive = arr(st.archive).concat(archived);
  st.log = arr(st.log).concat(logs.map(w => ({ at, what: w }))).slice(-500);
  st.lease = 0; st.at = at;
  await D.putState(job.id, st);
  for (const w of logs.filter(x => /^⚠ Drive link/.test(x)).slice(0, 3)) { try { await D.staffLog(job.id, w); } catch (e) {} }
  return { ok: true, copied: added.length, archived: archived.length, refused, more };
}

/* ── the hand-off to drivepdf-background (signed with the server's own key; nothing else can start it) ── */
function svc(){ return s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); }
function sign(ids, ts){ return crypto.createHmac('sha256', 'gc-drivepdf|' + svc()).update(ids.join(',') + '|' + ts).digest('hex'); }
function signOk(ids, ts, sig){ if (!svc() || !Array.isArray(ids) || !(Math.abs(Date.now() - (+ts || 0)) < 15 * 60e3)) return false; const a = Buffer.from(sign(ids, ts)), b = Buffer.from(s(sig)); return a.length === b.length && crypto.timingSafeEqual(a, b); }
const KICKED = {}, QUIET = {};   /* this server: handed off lately · read lately and nothing due */
async function kick(ids, why){
  ids = Array.from(new Set((ids || []).map(s).filter(x => /^[A-Za-z0-9_-]{1,120}$/.test(x)))).slice(0, 20);
  const base = s(process.env.URL || process.env.DEPLOY_PRIME_URL).replace(/\/$/, '');
  if (!ids.length || !base || !svc() || process.env.DRIVEPDF_INLINE === '1') return false;
  const ts = String(Date.now()), ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, 2500);
  try {
    const r = await fetch(base + '/.netlify/functions/drivepdf-background', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, ts, sig: sign(ids, ts), why: s(why).slice(0, 40) }), signal: ctl ? ctl.signal : undefined });
    return r.status === 202 || r.ok;
  } catch (e) { return false; } finally { clearTimeout(tm); }
}
/* staff posted / added a link: hand it off; no hand-off → a few seconds inline (the rest on a later load) */
async function onPosted(job, opt){
  try { if (!targets(job).length) return { ok: true, nothing: true }; if (await kick([job.id], 'posted')) return { ok: true, queued: true };
    return await Promise.race([ensure(job, Object.assign({ budgetMs: 6000, force: true }, opt || {})), new Promise(res => setTimeout(() => res({ ok: true, slow: true }), 7000))]); } catch (e) { return { ok: false, why: s(e && e.message) }; }
}
/* a sub loads jobs / a job's plans: the jobs whose copy is missing or old → handed off (at most once per 10 minutes per job on this server);
   no hand-off → inline, the page waits at most `ms` */
async function lazy(jobs, ms, opt){
  opt = opt || {}; const D = opt.deps || realDeps(), now = Date.now();
  const cand = arr(jobs).filter(j => s(j.id) && targets(j).length && !(KICKED[j.id] > now) && !(QUIET[j.id] > now)).slice(0, 12);
  if (!cand.length) return [];
  const want = [];
  await Promise.race([Promise.all(cand.map(async j => { let st = null; try { st = await D.getState(j.id); } catch (e) { st = null; } if (due(j, st, now)) want.push(j); else QUIET[j.id] = now + 5 * 60e3; })), new Promise(res => setTimeout(res, Math.min(ms || 3000, 1500)))]);
  if (!want.length) return [];
  want.forEach(j => { KICKED[j.id] = now + 10 * 60e3; });
  if (!opt.inline && await kick(want.map(j => j.id), 'sub load')) return want.map(j => ({ id: j.id, queued: true }));
  const run = Promise.all(want.slice(0, 3).map(j => ensure(j, { deps: D, budgetMs: Math.max(1000, (ms || 3000) - 300) }).then(r => Object.assign({ id: j.id }, r), () => ({ id: j.id, ok: false }))));
  return Promise.race([run, new Promise(res => setTimeout(() => res([]), ms || 3000))]);
}
/* staff took a copy off the plan list by hand → kept in the archive; the same version is not copied back (a newer one is) */
function dismissed(st, item){ return arr(st && st.archive).some(a => a.dismissed && a.item && a.item.drive && item.drive && s(a.item.drive.id) === s(item.drive.id) && s(a.item.drive.v) === s(item.drive.v)); }

module.exports = { targets, srcVisible, due, needs, ensure, kick, onPosted, lazy, signOk, sign, realDeps, confirmUrl, publicCopy, kindOf, pdfName, isPdf, dismissed, _kicked: KICKED, _quiet: QUIET, MAX_BYTES, FOLDER_CAP };
