// PlanBuilder saving: projects and the company catalog live in this browser (localStorage)
// and can be exported / imported as files. A plan tied to a CRM job is also saved in the CRM's cloud
// (gc_kv "gc_pb_plans", through the CRM page: js/ebsync.js); this browser's copy is the offline copy.

import { DEFAULT_CATALOG } from './catalog.js';
import { normalize } from './model.js';
import { LOOK } from './look.js';   // patch PHONELIGHT: a look saves nothing

const K_INDEX = 'pb.projects.v1';
const K_PRJ = id => 'pb.project.v1.' + id;
const K_CAT = 'pb.catalog.v1';
const K_LAST = 'pb.last.v1';

// A plan is saved after the edits stop (SAVE_IDLE ms), not on every edit: each save writes the whole plan into localStorage
// (and, inside the CRM, every write is announced to the CRM page). Anything that reads the saved jobs, a page being closed or
// hidden, and a direct saveProject() write the waiting save first; deleting a job drops it.
export const SAVE_IDLE = 500;
let pend = null, pendT = 0;
export function saveProjectSoon(p, done) {
  if (pend && pend.p.id !== p.id) flushSave();
  pend = { p, done }; clearTimeout(pendT); pendT = setTimeout(flushSave, SAVE_IDLE);
}
export function flushSave() {
  clearTimeout(pendT); pendT = 0;
  const x = pend; pend = null; if (!x) return true;
  const ok = saveProject(x.p);
  if (x.done) { try { x.done(ok); } catch (e) { /* ignore */ } }
  return ok;
}
export function savePending() { return !!pend; }
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
}

function get(k, d) { if (pend && (k === K_INDEX || k === K_LAST || k === K_PRJ(pend.p.id))) flushSave(); try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function put(k, v) {
  if (LOOK) return true;
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch (e) { console.warn('Save failed', e); return false; }
}

// Archived jobs stay in this browser (nothing is purged): hidden from the list, restored with one tap.
export function listProjects(opts = {}) { return get(K_INDEX, []).filter(x => !!x.archived === !!opts.archived).sort((a, b) => String(b.updated).localeCompare(String(a.updated))); }
export function archiveProject(id, archived = true) {
  const idx = get(K_INDEX, []), e = idx.find(x => x.id === id); if (!e) return false;
  if (archived) { e.archived = true; e.archivedAt = new Date().toISOString(); } else { delete e.archived; delete e.archivedAt; }
  put(K_INDEX, idx);
  if (archived && get(K_LAST, null) === id) { try { localStorage.removeItem(K_LAST); } catch (x) { /* ignore */ } }
  return true;
}
export function loadProject(id) { const p = get(K_PRJ(id), null); return p ? normalize(p) : null; }
export function saveProject(p) {
  if (pend) { if (pend.p.id === p.id) { const x = pend; pend = null; clearTimeout(pendT); pendT = 0; const ok = saveProject(p); if (x.done) { try { x.done(ok); } catch (e) { /* ignore */ } } return ok; } flushSave(); }
  p.updated = new Date().toISOString();
  const ok = put(K_PRJ(p.id), p);
  if (!ok) return false;
  const idx = get(K_INDEX, []).filter(x => x.id !== p.id);
  const prev = get(K_INDEX, []).find(x => x.id === p.id) || {};
  idx.push({ id: p.id, name: p.name, type: p.type, client: p.client, address: p.address, claimNo: p.claimNo, updated: p.updated, opened: prev.opened || p.updated, savedAt: p.savedAt || '', version: p.version || 0, dirty: !!p.dirty, pid: (p.crmJob && p.crmJob.pid) || '', job: (p.crmJob && p.crmJob.name) || '' });
  put(K_INDEX, idx);
  put(K_LAST, p.id);
  return true;
}
/* patch PLANJOB: what the CRM answered about a plan that is not the open one any more: written on that plan, nothing else about it changes */
export function noteOn(id, x) { const p = get(K_PRJ(id), null); return p ? put(K_PRJ(id), Object.assign(p, x)) : false; }
export function deleteProject(id) {
  if (pend && pend.p.id === id) { pend = null; clearTimeout(pendT); pendT = 0; }
  try { localStorage.removeItem(K_PRJ(id)); } catch (e) { /* ignore */ }
  put(K_INDEX, get(K_INDEX, []).filter(x => x.id !== id));
}
export function lastProjectId() { return get(K_LAST, null); }

// The catalog: the defaults, with the company's own edits and additions saved over them.
export function loadCatalog() {
  const saved = get(K_CAT, null);
  if (!saved || !Array.isArray(saved) || !saved.length) return DEFAULT_CATALOG.map(p => ({ ...p }));
  // add any new default products that a newer version brought in (by id), keep every saved edit
  const ids = new Set(saved.map(p => p.id));
  return saved.concat(DEFAULT_CATALOG.filter(p => !ids.has(p.id) && !(get('pb.catalog.removed.v1', []) || []).includes(p.id)).map(p => ({ ...p })));
}
export function saveCatalog(cat) { return put(K_CAT, cat); }
export function markRemoved(id) { const r = get('pb.catalog.removed.v1', []); if (!r.includes(id)) { r.push(id); put('pb.catalog.removed.v1', r); } }
// The catalog as it was before a reset is archived here (the last 3), never thrown away.
export function archiveCatalog(cat) { const a = get('pb.catalog.archive.v1', []) || []; a.push({ at: new Date().toISOString(), catalog: cat }); return put('pb.catalog.archive.v1', a.slice(-3)); }
export function resetCatalog() { try { localStorage.removeItem(K_CAT); localStorage.removeItem('pb.catalog.removed.v1'); } catch (e) { /* ignore */ } return loadCatalog(); }

export function download(name, text, type = 'application/json') {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function pickFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.onchange = () => res(i.files && i.files[0] || null);
    i.click();
  });
}
export function readText(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(file); }); }
export function readDataURL(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); }); }

// Price lists (Xactimate exports, supplier lists): [{ id, name, kind, imported, count, hasMaterial, items }]
const K_BOOKS = 'pb.pricebooks.v1';
export function listBooks() { return get(K_BOOKS, []); }
export function saveBooks(b) { return put(K_BOOKS, b); }
export function getBook(id) { return listBooks().find(b => b.id === id) || null; }

// ---- Saving jobs to the computer instead of keeping them in the browser ----
// Save a file with the browser's Save dialog where it has one (Chrome / Edge: pick the folder and name),
// otherwise as a download. Resolves true when saved, false when the person cancelled.
export async function saveFile(name, text) {
  if (window.showSaveFilePicker) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PlanBuilder job', accept: { 'application/json': ['.json'] } }] });
      const w = await h.createWritable(); await w.write(text); await w.close();
      return true;
    } catch (e) { if (e && e.name === 'AbortError') return false; /* not allowed here: fall back to a download */ }
  }
  download(name, text);
  return true;
}
// How much this program keeps in the browser, in bytes (jobs vs everything else).
export function storageUse() {
  let jobs = 0, other = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k || !k.startsWith('pb.')) continue;
      const n = (k.length + (localStorage.getItem(k) || '').length) * 2;
      if (k.startsWith('pb.project.') || k === 'pb.projects.v1') jobs += n; else other += n;
    }
  } catch (e) { /* storage blocked */ }
  return { jobs, other };
}
// Take every job out of this browser (keeps the catalog, price lists and price memory).
// Only jobs that are saved to the computer and unchanged since (a copy exists there): nothing is lost. Returns { out, kept }.
export function clearAllJobs() {
  flushSave();
  let out = 0, kept = 0;
  get(K_INDEX, []).forEach(p => { if (p.savedAt && !p.dirty) { deleteProject(p.id); out++; } else kept++; });
  if (!get(K_INDEX, []).length) { try { localStorage.removeItem('pb.last.v1'); } catch (e) { /* ignore */ } }
  return { out, kept };
}

export function markOpened(id) { const idx = get(K_INDEX, []); const e = idx.find(x => x.id === id); if (e) { e.opened = new Date().toISOString(); put(K_INDEX, idx); } }
// Jobs that look finished. old: not opened for `days`; auto: old AND saved to the computer AND unchanged since.
export function staleJobs(days = 90, savedDays = 14) {
  const now = Date.now(), DAY = 86400000;
  return listProjects().map(x => {
    const opened = Date.parse(x.opened || x.updated) || now, saved = Date.parse(x.savedAt || '') || 0;
    const old = now - opened > days * DAY, safe = !!saved && !x.dirty;
    return { ...x, old, safe, auto: old && safe, ask: (old && !safe) || (safe && now - saved > savedDays * DAY && now - opened > savedDays * DAY) };
  });
}
export function pref(k, d) { return get('pb.pref.' + k, d); }
export function setPref(k, v) { put('pb.pref.' + k, v); }
