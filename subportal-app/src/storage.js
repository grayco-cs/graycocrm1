/**
 * ============================================================
 *  GrayCo Portal — records and files
 * ============================================================
 *
 *  Same sget / sset / sdel shape the app was written against, but every call
 *  goes to the portal's server function (netlify/functions/subportal.js), which
 *  decides what this person may read and write.
 *
 *  Lists ('users', 'jobs', 'bids', 'estimates', 'activity', 'messages',
 *  'invites', 'links'): the app hands over the whole list; only what changed
 *  since the last load or save is sent (new / changed records, and records the
 *  app removed). So two people working at once never wipe out each other's
 *  new records.
 *
 *  Single records: 'plans:{jobId}', 'subdocs:{userId}',
 *  'takeoff:{userId}:{jobId}:{planName}', 'bid-draft:{jobId}:{userId}'.
 *
 *  Files: any record with a `dataUrl` that holds a picked file ("data:…") is
 *  uploaded to the private bucket first and saved as a `fileRef`. When records
 *  come back, the server puts a short-lived signed link in `dataUrl`, so the
 *  app's existing "open / download" code keeps working.
 * ============================================================
 */

import { api, authToken } from './auth.js';
import { SB_ANON } from './config.js';
import { decodeStored, saveBlob, fixName, typeFor, fileRefOf, signedExpired, fileJob, MISSING as PDL_MISSING, EXPIRED as PDL_EXPIRED } from './plandl.js';   // patch PLANDL
import { downloadFailed, retryOnce, isDriveLink } from './dlfail.js';   // patch DLFIX: one quiet retry, then the named "message the estimator / PM" bar

export const COLLECTIONS = ['users', 'jobs', 'bids', 'estimates', 'activity', 'messages', 'invites', 'links', 'questions', 'acks', 'mquotes'];   // patch SUPPLIER: mquotes = a supplier's material quote   // patch SYS2: acks = "I acknowledge addendum #n"

const baselines = new Map();   // list key → Map(id → JSON of the saved form)
const lastSingle = new Map();  // single-record key → JSON last saved / loaded
const queues = new Map();      // key → promise of the save in progress (saves to one key run in order)
const uploaded = new Map();    // "data:…" string → fileRef (a file is uploaded once)
let saveGen = 0;
let pending = 0;

// ---- saved form -----------------------------------------------------------

// Without the signed link and the server's extra fields: what the database holds.
function savedForm(v) {
  if (Array.isArray(v)) return v.map(savedForm);
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    if (k === 'dataUrl' && v.fileRef && typeof x === 'string' && !x.startsWith('data:')) continue;
    if (k === '_rank' || k === '_total' || k === '_amounts' || k === '_po' || k === 'seniorEstimator' || k === 'quotable' || k === 'everOnPortal') continue;   // + patch BIDEST / SUPPLIER: the server's marks, never saved   // _po: patch BIDPO — the server's CRM-link info for an admin, never saved
    out[k] = (x && typeof x === 'object') ? savedForm(x) : x;
  }
  return out;
}

function dataUrlToBlob(dataUrl) {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const type = m[1] || 'application/octet-stream';
  if (!m[2]) return new Blob([decodeURIComponent(m[3])], { type });
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/**
 * Upload one file (a File/Blob) to the private bucket. Returns its fileRef.
 */
/* patch BIGUPLOAD: GrayCo staff — a file over 45 MB goes straight to the bucket in 6 MB pieces (/bigupload.js: resumable, a progress bar,
   pause / resume, two at a time, any size); the same fileRef comes back. Subs keep the one-step upload (50 MB, checked by the server). */
function bigUp() { try { return window.__gcBidStaff === true && window.GCBigUpload && typeof window.GCBigUpload.bid === 'function' ? window.GCBigUpload : null; } catch (e) { return null; } }
let bigTok = false;
export function bigReady(size) { const B = bigUp(); if (!B) return false; if (!bigTok && B.configure) { B.configure({ token: authToken }); bigTok = true; } return size == null || size > B.MIN.bid; }
/** Start the big files of a pick now (two at a time); a later uploadBlob of the same File gets the same upload. */
export function bigPrefetch(files) { if (bigReady()) window.GCBigUpload.prefetch(files, 'bid'); }
export function bigOk() { return bigReady(); }
/* patch PLANSPLIT (owner 12/14, binding): staff — a PDF over 40 MB is split here into parts under 40 MB (whole sheets, in order,
   "<name> (part 1 of N, sheets 1–18).pdf"), a ZIP over 45 MB is unpacked; every part then goes up the normal way (/plansplit.js). */
export async function expandBig(files, say) {
  const list = Array.from(files || []);
  try { if (window.__gcBidStaff === true && window.GCPlanSplit) return await window.GCPlanSplit.expand(list, say); } catch (e) { /* as picked */ }
  return list;
}
export function planTag(f) { try { return window.GCPlanSplit ? window.GCPlanSplit.tagOf(f) : null; } catch (e) { return null; } }
export async function uploadBlob(blob, name) {
  if (bigReady(blob && blob.size) && (!name || name === blob.name)) return (await window.GCBigUpload.bid(blob)).fileRef;
  const type = (blob.type && blob.type !== 'application/octet-stream' ? blob.type : '') || typeFor(name) || 'application/octet-stream';   // patch PLANDL: a DWG / ZIP the browser gives no type gets its real one
  const up = await api('upload', { name: name || 'file', type, size: blob.size });
  let r;
  try {
    r = await fetch(up.url, { method: 'PUT', headers: { apikey: SB_ANON, 'Content-Type': type, 'x-upsert': 'false' }, body: blob });
  } catch (e) {
    throw new Error('The file could not be uploaded. Check the internet connection.');
  }
  if (!r.ok) throw new Error('The file could not be uploaded (' + r.status + ').');
  return up.path;
}

/**
 * Upload a picked file given as a "data:" URL (what the app reads files into). Once per file.
 */
export async function uploadDataUrl(dataUrl, name) {
  if (uploaded.has(dataUrl)) return uploaded.get(dataUrl);
  const blob = dataUrlToBlob(dataUrl);
  if (!blob) throw new Error('That file could not be read.');
  const ref = await uploadBlob(blob, name);
  uploaded.set(dataUrl, ref);
  return ref;
}

// Upload every picked file inside `v`, and return the saved form with fileRefs in their place.
async function prepare(v) {
  if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await prepare(x)); return out; }
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined) continue;
    out[k] = (x && typeof x === 'object') ? await prepare(x) : x;
  }
  if (typeof v.dataUrl === 'string' && v.dataUrl.startsWith('data:')) {
    out.fileRef = await uploadDataUrl(v.dataUrl, v.name || v.fileName || v.label || 'file');
    delete out.dataUrl;
  }
  return savedForm(out);
}

// ---- reading ----------------------------------------------------------------

function remember(key, value) {
  if (COLLECTIONS.includes(key)) {
    const m = new Map();
    (value || []).forEach(x => { if (x && x.id) m.set(x.id, JSON.stringify(savedForm(x))); });
    baselines.set(key, m);
  } else if (!key.endsWith(':*')) {
    lastSingle.set(key, JSON.stringify(savedForm(value == null ? null : value)));
  }
}

/**
 * Load several keys in one trip. Returns { key: value }.
 */
export async function sloadMany(keys) {
  const { data } = await api('load', { keys });
  for (const k of keys) remember(k, data[k]);
  return data;
}

export async function sget(key) {
  try {
    const data = await sloadMany([key]);
    return data[key];
  } catch (e) {
    console.warn('sget failed for', key, e.message || e);
    return null;
  }
}

/** A number that changes whenever a save starts — a refresh that overlapped a save is thrown away. */
export function saveGeneration() { return saveGen; }
export function savesPending() { return pending > 0; }

// ---- writing ----------------------------------------------------------------

function enqueue(key, job) {
  saveGen++;
  pending++;
  const prev = queues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(job).finally(() => { pending--; });
  queues.set(key, next);
  return next;
}

/* patch BIDINBOX: 💬 Messages saves one record through the server's own door (action bid-inbox) — in line with the saves of that list, and the
   list's next save knows it: the page's older copy of that record is never sent over it, nor taken for a removed one. */
const before = new Map();   // 'key/id' → the record as the page had it before (null = it is new)
export function direct(key, call) {
  return enqueue(key, async () => {
    let r, err; try { r = await call(); } catch (e) { err = e; r = e && e.data; }
    const rec = r && r.record, base = baselines.get(key);
    if (rec && rec.id && base) { const k = key + '/' + rec.id; if (!before.has(k) || base.has(rec.id)) before.set(k, base.has(rec.id) ? base.get(rec.id) : null); base.set(rec.id, JSON.stringify(savedForm(rec))); }
    if (err) throw err;
    return r;
  });
}

let onError = (msg) => console.error(msg);
const lastErr = new Map();   // patch BIDSITEOK: key → the last save's error (a form says it where the person is looking)
/** Why the last save of this key did not go ('' when it went). */
export function lastSaveError(key) { return lastErr.get(key) || ''; }
/** The app shows save problems as a toast. */
export function setSaveErrorHandler(fn) { onError = fn; }

export function sset(key, value) {
  return enqueue(key, async () => {
    lastErr.delete(key);
    try {
      if (COLLECTIONS.includes(key)) {
        const base = baselines.get(key);
        if (!base) { if (key === 'bids' && (value || []).length) throw new Error('Your bids did not load, so this bid was NOT sent. Reload the page and tap Submit again.'); return true; }   // never loaded (signed out, or not this person's list) — patch BIDBLOCK: a bid is never "sent" when nothing was saved
        const prepared = await prepare(value || []);
        const now = new Map();
        const upsert = [];
        prepared.forEach(x => {
          if (!x || !x.id) return;
          const json = JSON.stringify(x), k = key + '/' + x.id;
          if (before.has(k)) { if (before.get(k) === json) { now.set(x.id, base.get(x.id)); return; } if (base.get(x.id) === json) before.delete(k); }   /* patch BIDINBOX */
          now.set(x.id, json);
          if (base.get(x.id) !== json) upsert.push(x);
        });
        for (const id of base.keys()) if (!now.has(id) && before.get(key + '/' + id) === null) now.set(id, base.get(id));   /* patch BIDINBOX */
        const del = [...base.keys()].filter(id => !now.has(id));
        if (!upsert.length && !del.length) return true;
        /* patch BIDDUE: a job is saved whole — say which due date this page loaded, so a date moved meanwhile elsewhere (the CRM) is not put back */
        const send = key === 'jobs' ? upsert.map(x => { let b = null; try { b = base.has(x.id) ? JSON.parse(base.get(x.id)) : null; } catch (e) { b = null; }
          return b ? { ...x, _baseDue: String(b.bidDueDate || '').slice(0, 10) + '|' + String(b.bidDueTime || '').trim(), _baseTitle: String(b.title || '').trim() } : x; }) : upsert;
        await api('save', { key, upsert: send, del });
        baselines.set(key, now);
        return true;
      }
      const prepared = await prepare(value == null ? null : value);
      const json = JSON.stringify(prepared);
      if (lastSingle.get(key) === json) return true;
      await api('save', { key, value: prepared });
      lastSingle.set(key, json);
      return true;
    } catch (e) {
      console.error('save failed for', key, e);
      lastErr.set(key, e.message || 'Could not save. Try again.');
      onError(e.message || 'Could not save. Try again.', key, e);
      return false;
    }
  });
}

export function sdel(key) {
  if (COLLECTIONS.includes(key)) return Promise.resolve(false);
  return sset(key, null);
}

// ---- opening files ----------------------------------------------------------

/* patch PDFOPEN (owner 12/10: "if its not too big of a file … we can have it were they can click to open too, or download"): a PDF on
   the bid site has 📄 Open (the signed link, shown inline by the browser's PDF viewer) and ⬇ Download (the same signed link with the
   file store's download= parameter — served as an attachment). Other file types keep their one button. */
export function isPdfFile(f) {
  if (!f) return false;
  return /pdf/i.test(String(f.type || f.fileType || '')) || /\.pdf$/i.test(String(f.name || f.fileName || '').trim());
}
/** The signed link that the file store serves as a download (Content-Disposition: attachment; filename=…). */
export function downloadUrl(url, name) {
  const u = String(url || '');
  if (!/^https:\/\//.test(u)) return u;
  if (/[?&]download=/.test(u)) return u;
  return u + (u.indexOf('?') > -1 ? '&' : '?') + 'download=' + encodeURIComponent(String(name || 'file').replace(/[\r\n"]+/g, ' ').trim() || 'file');
}

/**
 * Open or download a file the app holds: a picked / inline file is decoded and saved; a stored file opens / saves through a fresh
 * signed link (patch PLANDL). opt: { download, fileRef, jobId }.
 */
/* patch PREVIEWFIX (field 12/14, a sub on an Android phone: "It will not do the preview"): Android Chrome / Samsung Internet have no
   built-in PDF viewer — 📄 Open sent the phone to the signed PDF link (a download or a blank tab). On a phone (or any browser that says
   navigator.pdfViewerEnabled === false) 📄 Open of a PDF or a picture opens the app's own in-page viewer instead (set by the app with
   setPageViewer: src/inview.js → the 📐 plan viewer in view mode); never a blank tab. Desktop browsers keep their own PDF preview. */
let pageViewer = null, onInfo = () => {};
export function setPageViewer(fn) { pageViewer = fn; }
export function setInfoHandler(fn) { onInfo = fn || (() => {}); }
export function wantsPageViewer() {
  try { const n = navigator, ua = String(n.userAgent || ''); return n.pdfViewerEnabled === false || /Android|iPhone|iPod|Mobile|SamsungBrowser/i.test(ua); } catch (e) { return false; }
}
export const pageViewable = name => /\.(pdf|png|jpe?g|gif|webp)$/i.test(String(name || '').trim());

export function openFile(url, name, opt) {
  opt = opt || {};
  const u = String(url || '');
  if (!u && !opt.fileRef) return false;
  const inPage = !opt.download && !!pageViewer && wantsPageViewer() && pageViewable(fixName(name, typeFor(name)));   /* patch PREVIEWFIX */
  const view = (link, nm, dl) => { try { if (pageViewer(link, fixName(nm || name, typeFor(nm || name)), { dl, jobId: opt.jobId || fileJob() || '' })) return; } catch (e) { /* fall through */ } dl(); };
  /* patch PLANDL: a file kept in the record itself (data: link, bare base64, JSON-wrapped, double-encoded) → its real bytes, typed and named */
  if (u && !/^(https?|blob):/i.test(u)) {
    const b = decodeStored(u, name);
    if (!b) { dlFail(null, name, opt.jobId || fileJob(), { status: 410, message: 'stored file could not be read' }, () => openFile(url, name, opt)); return false; }   /* patch DLFIX */
    if (!opt.download && pageViewer && wantsPageViewer() && (inPage || /pdf|^image\/(png|jpe?g|gif|webp)/i.test(b.type || ''))) { view(URL.createObjectURL(b), fixName(name, b.type), () => saveBlob(b, name)); return true; }   /* patch PREVIEWFIX */
    saveBlob(b, name);
    return true;
  }
  if (inPage && u.startsWith('blob:')) { view(u, name, () => openFile(u, name, { ...opt, download: true })); return true; }
  if (u.startsWith('blob:')) { const a = document.createElement('a'); a.href = u; a.download = fixName(name, typeFor(name)); document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0); return true; }
  /* patch PLANDL: a bid-site stored file of the open job → a fresh link every click (server: the person may open it, it is there, its name) */
  const ref = opt.fileRef || fileRefOf(u), job = opt.jobId || fileJob();
  /* a DWG / ZIP / Office file cannot be shown in a browser tab — "open" saves it (no empty tab left behind on a phone) */
  if (!opt.download && !/\.(pdf|png|jpe?g|gif|webp|txt)$/i.test(String(name || '').trim()) && (ref || /download=/.test(u))) {
    opt = { ...opt, download: true };
    /* patch PREVIEWFIX: say why it saved instead of showing */
    const nm = String(name || '').trim();
    if (/\.[a-z0-9]{2,5}$/i.test(nm)) onInfo(curLangEs() ? '⬇ "' + nm + '" se descargó — se abre en AutoCAD o en una app de visor.' : '⬇ "' + nm + '" downloaded — opens in AutoCAD or a viewer app.');
  }
  const dlAgain = () => openFile(u, name, { ...opt, download: true });
  if (ref && job) {
    let w = null;
    if (!opt.download && !inPage) { try { w = window.open('', '_blank'); } catch (e) { w = null; } }   /* opened inside the tap, so a phone does not block it */
    /* patch DLFIX: one quiet retry of the fresh-link call (a dropped phone signal, a cold function), then the named message bar */
    const again = () => openFile(url, name, opt);
    retryOnce(() => api('file-url', { jobId: job, fileRef: ref })).then(r => {
      const f = (r && r.file) || {};
      if (inPage) { if (!f.url) { dlFail(w, name, job, { status: 410, message: 'no link' }, again); return; } view(f.url, f.name || name, dlAgain); return; }   /* patch PREVIEWFIX */
      const link = opt.download ? f.downloadUrl : f.url;
      if (!link) { dlFail(w, name, job, { status: 410, message: 'no link' }, again); return; }
      goLink(link + (opt.page > 1 && !opt.download ? '#page=' + opt.page : ''), f.name || name, opt.download, w);   /* patch BIDINBOX: page = the sheet in a big plan set */
    }, e => {
      const no = e && (e.status === 403 || e.status === 404 || e.status === 410);
      /* patch DLFIX: the link the page already holds is used only when the file store still answers it (a 1-byte check) — it used to be
         followed blindly, and a dead link saved an error page or nothing at all, with no message */
      if (no || !u || signedExpired(u)) { dlFail(w, name, job, e, again); return; }
      linkAlive(u).then(alive => {
        if (!alive) { dlFail(w, name, job, e, again); return; }
        if (inPage) { view(u, name, dlAgain); return; }
        goLink(opt.download ? downloadUrl(u, fixName(name, typeFor(name))) : u, name, opt.download, w);
      });
    });
    return true;
  }
  if (signedExpired(u)) { dlFail(null, name, job, { status: 0, message: 'link ran out' }, () => openFile(url, name, opt)); return false; }   /* patch DLFIX */
  if (inPage) { view(u, name, dlAgain); return true; }   /* patch PREVIEWFIX */
  goLink(opt.download ? downloadUrl(u, fixName(name, typeFor(name))) : u, name, opt.download, null);
  return true;
}
function curLangEs() { try { return localStorage.getItem('gc_lang') === 'es'; } catch (e) { return false; } }
/* patch DLFIX-DRIVE (owner 12/16): a Google Drive plan link on a bid job. Subs: the server says whether anyone-with-the-link can open it yet
   ('link-state'); not yet → the bid site's own PDF copy of it when there is one, else "This file is a Google Drive link that isn't shared yet —
   message <estimator> / <PM>" with 💬 Message them — never Google's sign-in wall. The window opens inside the tap (iOS Safari). */
export function openDriveLink(ev, url, label, jobId) {
  if (!isDriveLink(url) || !jobId) return false;
  if (ev) { try { ev.preventDefault(); ev.stopPropagation(); } catch (e) { /* ignore */ } }
  /* patch CRAWL: in the installed app (home-screen icon) a window opened with no address stays black on an iPhone — there the link opens
     in the app's own browser view instead (leaving the app's address opens it over the app, with Done to come back) */
  const app = inApp();
  let w = null; if (!app) { try { w = window.open('', '_blank'); } catch (e) { w = null; } }
  const again = () => openDriveLink(null, url, label, jobId);
  retryOnce(() => api('link-state', { jobId, url })).then(r => {
    if (r && r.open && app) { window.location.href = url; return; }
    if (r && r.open) { if (w) { try { w.location.href = url; return; } catch (e) { closeW(w); } } const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0); return; }
    closeW(w);
    if (r && r.copy && r.copy.fileRef) { openFile('', r.copy.name || label, { fileRef: r.copy.fileRef, jobId, download: true }); return; }
    downloadFailed({ name: String(label || '').trim() || 'Google Drive link', jobId, status: 0, reason: 'drive link not shared', call: 'link-state', drive: true, retry: again });
  }, e => {
    /* the check itself failed: open the link as before (it may well be shared) */
    if (app) { window.location.href = url; return; }
    if (w) { try { w.location.href = url; return; } catch (x) { closeW(w); } }
    void e;
  });
  return true;
}
/* patch DLFIX: does the file store still serve this signed link? (the first byte only; the store allows the bid site's origin) */
function linkAlive(u) {
  try { return fetch(u, { headers: { Range: 'bytes=0-0' }, cache: 'no-store' }).then(r => r.ok || r.status === 206, () => false); } catch (e) { return Promise.resolve(false); }
}
/* patch DLFIX: a download that failed → the app's bar (estimator / PM named, 💬 Message them, Try again) — the old toast only when no bar */
function dlFail(w, name, jobId, e, retry) {
  closeW(w);
  const st = (e && e.status) || 0;
  if (downloadFailed({ name: String(name || '').trim(), jobId: jobId || '', status: st, reason: (e && e.message) || '', retry })) return;
  onError(st === 410 ? PDL_MISSING : ((e && e.status && e.message) || PDL_EXPIRED));
}
function inApp() { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; } }
function closeW(w) { if (w) { try { w.close(); } catch (e) { /* gone */ } } }
function goLink(link, name, dl, w) {
  if (!link) { closeW(w); onError(PDL_MISSING); return; }
  if (w && !dl) { try { w.location.href = link; return; } catch (e) { closeW(w); } }
  const a = document.createElement('a');
  a.href = link; a.rel = 'noopener';
  /* patch PDFOPEN: "⬇ Download" — the file store answers this link with Content-Disposition: attachment (its download= parameter),
     so the file saves instead of opening; the page stays where it is */
  if (dl) a.download = fixName(name, typeFor(name)); else a.target = '_blank';
  document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0);
}

/** Record what a load returned as the starting point for later saves (used by the timed refresh). */
export function rememberLoaded(keys, data) {
  for (const k of keys) remember(k, data[k]);
}
