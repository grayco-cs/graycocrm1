// patch P3DLAYERS: the plan layers of the open job (saved inside the scene as "gcLayers") and what they do to Pascal's scene: each
// sheet is a Pascal guide node (an image underlay) on a level, its picture handed to the editor as asset://<sheet id> from this
// browser's own store (idb-keyval, the store Pascal reads asset:// from). Uploads go to GrayCo's private bucket (api.js → pascal3d).
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { useScene, GuideNode } from '@pascal-app/core';
import { api } from '../api.js';
import { makeStore } from './mkstore.js';
import * as L from './layers.mjs';
import { readPdf, imageSize } from './pdf.js';

export const layers = makeStore(L.normalizeLayers, { open: false, tab: 'layers', disc: 'All', sel: null, busy: '', msg: '', align: null, scale: null, showArchived: false });
const KEY = (id) => 'asset_data:' + id;
const who = () => { try { const j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null'); return (j && j.email) || ''; } catch (e) { return ''; } };
const say = (msg) => layers.setUi({ msg });

export const nodes = () => useScene.getState().nodes || {};
export const levelsNow = () => Object.values(nodes()).filter((n) => n && n.type === 'level').sort((a, b) => (+a.level || 0) - (+b.level || 0));
export const guideOf = (sheet) => (sheet && sheet.nodeId ? nodes()[sheet.nodeId] || null : null);

/* ------------------------------------------------------------------ pictures: this browser's copy, else a 10-minute link */
/** before the editor opens: every sheet's picture is in this browser's store (fetched once through a signed link) */
export async function prefetch(model, jobId) {
  const want = [];
  for (const s of model.sheets) { if (s.archived || !s.path) continue; let have = null; try { have = await idbGet(KEY(s.id)); } catch (e) { have = null; } if (!have) want.push(s); }
  if (!want.length) return { fetched: 0, missing: 0 };
  const r = await api('planUrls', { id: jobId, paths: want.map((s) => s.path) });
  let fetched = 0, missing = 0;
  for (const s of want) {
    const u = r && r.ok && r.urls ? r.urls[s.path] : '';
    if (!u) { missing++; continue; }
    try { const res = await fetch(u); if (!res.ok) throw new Error(String(res.status)); const b = await res.blob(); await idbSet(KEY(s.id), b); fetched++; } catch (e) { missing++; }
  }
  return { fetched, missing };
}
export async function pictureUrl(sheet) {
  try { const b = await idbGet(KEY(sheet.id)); return b ? URL.createObjectURL(b) : ''; } catch (e) { return ''; }
}

/* ------------------------------------------------------------------ upload: PDF pages or one picture → sheets */
async function putFile(jobId, uploadId, blob, name, type, role) {
  const r = await api('planUpload', { id: jobId, uploadId, name, type, size: blob.size, role });
  if (!r.ok) throw new Error(r.error || 'The upload was refused.');
  const res = await fetch(r.url, { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'false' }, body: blob });
  if (!res.ok) throw new Error('The plan store refused the file (' + res.status + ').');
  const c = await api('planCommit', { id: jobId, path: r.path, role });
  if (!c.ok) throw new Error(c.error || 'The upload could not be checked.');
  return r.path;
}
function addGuide(sheet, levelId) {
  const g = GuideNode.parse({ name: sheet.name, url: 'asset://' + sheet.id, position: [0, L.lift(sheet.order), 0], rotation: [0, 0, 0], scale: 1, opacity: sheet.opacity, scaleReference: null, visible: sheet.visible !== false });
  useScene.getState().createNode(g, levelId);
  return g.id;
}
/** a picked file → its sheets on the chosen level. Returns the new sheet ids. */
export async function uploadPlan(file, jobId, levelId) {
  const type = String(file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '')).toLowerCase();
  const isPdf = type === 'application/pdf';
  if (!isPdf && !/^image\/(png|jpeg|webp)$/.test(type)) throw new Error('Pick a PDF plan set or a picture (PNG, JPG, WebP).');
  const cap = isPdf ? L.LIMITS.pdfBytes : L.LIMITS.imageBytes;
  if (file.size > cap) throw new Error('Too big: up to ' + Math.round(cap / 1048576) + ' MB.');
  const uploadId = L.newUploadId();
  layers.setUi({ busy: 'Uploading ' + file.name + '…', msg: '' });
  const src = await putFile(jobId, uploadId, file, file.name, type, 'source');
  const made = [];
  let order = Math.max(-1, ...layers.get().sheets.map((s) => +s.order || 0)) + 1;
  if (isPdf) {
    layers.setUi({ busy: 'Reading the pages…' });
    const doc = await readPdf(file, { maxPages: L.SHEET_MAX_PAGES, onPage: (i, n) => layers.setUi({ busy: 'Drawing page ' + i + ' of ' + n + '…' }) });
    try { await api('planText', { id: jobId, uploadId, name: file.name, pages: doc.pages.map((p) => ({ page: p.page, text: p.text })) }); } catch (e) { /* the labels still work from this screen */ }
    for (const p of doc.pages) {
      const id = L.newSheetId(); const lbl = L.sheetLabel(p.text);
      layers.setUi({ busy: 'Saving sheet ' + p.page + ' of ' + doc.pages.length + '…' });
      const path = await putFile(jobId, uploadId, p.blob, id + '.jpg', 'image/jpeg', 'sheet');
      await idbSet(KEY(id), p.blob);
      made.push({ id, uploadId, page: p.page, path, w: p.w, h: p.h, no: lbl.no, title: lbl.title, name: L.sheetName(lbl, file.name.replace(/\.pdf$/i, '') + ' — p' + p.page), disc: lbl.no ? L.guessDisc(lbl.no) : 'Other', levelId, visible: true, opacity: 60, locked: false, order: order++, archived: false, at: new Date().toISOString(), by: who() });
    }
    layers.edit((m) => { m.uploads.push({ id: uploadId, name: file.name, kind: 'pdf', path: src, size: file.size, pages: doc.total, drawn: doc.pages.length, at: new Date().toISOString(), by: who() }); });
    if (doc.total > doc.pages.length) say('This PDF has ' + doc.total + ' pages; the first ' + doc.pages.length + ' became sheets.');
  } else {
    const id = L.newSheetId(); const sz = await imageSize(file);
    await idbSet(KEY(id), file);
    made.push({ id, uploadId, page: 1, path: src, w: sz.w, h: sz.h, no: '', title: '', name: file.name.replace(/\.[a-z0-9]+$/i, ''), disc: 'Other', levelId, visible: true, opacity: 60, locked: false, order: order++, archived: false, at: new Date().toISOString(), by: who() });
    layers.edit((m) => { m.uploads.push({ id: uploadId, name: file.name, kind: 'image', path: src, size: file.size, pages: 1, drawn: 1, at: new Date().toISOString(), by: who() }); });
  }
  made.forEach((s) => { s.nodeId = addGuide(s, levelId); });
  layers.edit((m) => { made.forEach((s) => m.sheets.push(s)); });
  layers.setUi({ busy: '', msg: made.length + ' sheet' + (made.length === 1 ? '' : 's') + ' added. Set each sheet\'s scale (two points + the real length) before tracing on it.' });
  return made.map((s) => s.id);
}

/* ------------------------------------------------------------------ the layer list's buttons */
const upd = (id, data) => { try { useScene.getState().updateNode(id, data); } catch (e) { /* the node is gone */ } };
export function patchSheet(id, patch) {
  const s = layers.get().sheets.find((x) => x.id === id); if (!s) return;
  if (s.locked && !('locked' in patch) && !('visible' in patch) && !('opacity' in patch) && !('disc' in patch)) { say('"' + s.name + '" is locked — unlock it first.'); return; }
  layers.edit((m) => { const t = m.sheets.find((x) => x.id === id); Object.assign(t, patch); });
  const g = guideOf(s); if (!g) return;
  const d = {};
  if ('visible' in patch) d.visible = !!patch.visible;
  if ('opacity' in patch) d.opacity = Math.max(0, Math.min(100, +patch.opacity || 0));
  if ('name' in patch) d.name = String(patch.name || '').slice(0, 120);
  if (Object.keys(d).length) upd(g.id, d);
}
export function move(id, dir) {
  const s = layers.get().sheets.find((x) => x.id === id); if (!s) return;
  layers.edit((m) => L.reorder(m, id, dir));
  layers.get().sheets.forEach((x) => { const g = guideOf(x); if (g) upd(g.id, { position: [g.position[0], L.lift(x.order), g.position[2]] }); });
}
/** archive (never purge): the sheet leaves the stack and its underlay is hidden; its files stay in the bucket */
export function archive(id) {
  const s = layers.get().sheets.find((x) => x.id === id); if (!s) return;
  if (s.locked) { say('"' + s.name + '" is locked — unlock it first.'); return; }
  layers.edit((m) => { const t = m.sheets.find((x) => x.id === id); t.archived = true; t.archivedAt = new Date().toISOString(); t.archivedBy = who(); });
  const g = guideOf(s); if (g) upd(g.id, { visible: false });
  say('"' + s.name + '" archived (its file is kept). Show archived sheets to bring it back.');
}
export function restore(id) {
  const s = layers.get().sheets.find((x) => x.id === id); if (!s) return;
  layers.edit((m) => { const t = m.sheets.find((x) => x.id === id); t.archived = false; t.restoredAt = new Date().toISOString(); });
  const g = guideOf(s); if (g) upd(g.id, { visible: s.visible !== false });
}
/** put a sheet on another level: the underlay moves to that level with the same place, size and turn */
export function toLevel(id, levelId) {
  const s = layers.get().sheets.find((x) => x.id === id); if (!s || s.levelId === levelId) return;
  if (s.locked) { say('"' + s.name + '" is locked — unlock it first.'); return; }
  const g = guideOf(s);
  const fresh = GuideNode.parse({ name: s.name, url: 'asset://' + s.id, position: g ? g.position : [0, L.lift(s.order), 0], rotation: g ? g.rotation : [0, 0, 0], scale: g ? g.scale : 1, opacity: g ? g.opacity : s.opacity, scaleReference: g ? g.scaleReference || null : null, visible: s.visible !== false });
  try { if (g) useScene.getState().deleteNode(g.id); } catch (e) { /* gone */ }
  useScene.getState().createNode(fresh, levelId);
  layers.edit((m) => { const t = m.sheets.find((x) => x.id === id); t.levelId = levelId; t.nodeId = fresh.id; });
}
/** apply a confirmed alignment / scale to the sheet's underlay */
export function place(id, tr, extra) {
  const s = layers.get().sheets.find((x) => x.id === id); const g = guideOf(s); if (!s || !g || !tr) return false;
  if (s.locked) { say('"' + s.name + '" is locked — unlock it first.'); return false; }
  const d = { position: [tr.position[0], L.lift(s.order), tr.position[2]], rotation: [0, tr.rotation[1], 0], scale: tr.scale };
  if (extra && extra.scaleReference) d.scaleReference = extra.scaleReference;
  upd(g.id, d);
  if (extra && extra.record) layers.edit((m) => { const t = m.sheets.find((x) => x.id === id); Object.assign(t, extra.record); });
  return true;
}
