// 🧱 Rough model (patch PBSHELL): 3D from ONE floor plan — a PDF page, a scan, a sketch or a phone photo of a plan — for small
// jobs and water / fire rebuilds. The same readers as the plan set: a PDF page goes through the plan reader (autotakeoff-run
// with that one page, read as a floor plan); a picture goes through the wall finder (planimport.detectWallsInImage). A detail
// level trims what is built. Always labelled "Rough model": nothing here is priced and nothing is guessed — a picture with no
// width typed is scaled from its wall thickness and says so.
import { runAutoTakeoff } from './autotakeoff-run.js';
import { projectFromSet } from './automodel.js';
import { detectWallsInImage, planFromImage, normalizePlan, applyImport, markRead } from './planimport.js';
import { addWall, addOpening, addRoom, swingDoorsIntoRooms, autoRoof, fromTemplate } from './model.js';
import { DEFAULT_CATALOG } from './catalog.js';
import { DETAIL_LEVELS, trimToDetail } from './pbshell-core.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function parseFeet(t) { const s = String(t || '').trim(); if (!s) return null; const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:-?\s*(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i); if (!m) return null; const v = +m[1] + (m[2] ? +m[2] / 12 : 0); return v > 0 ? v : null; }

/** a PDF page → { project, record, flags } */
export async function roughFromPdf({ lib, data, page = 1, detail = 'standard', name = 'Rough model' }) {
  const r = await runAutoTakeoff({ lib, data, pages: [page], forceKind: 'plan', meta: { jobId: 'rough', planFiles: ['rough'] } });
  if (!r || !r.set || !r.set.levels.length) return { project: null, record: null, flags: ['No walls could be read on that page — try a cleaner page, or a photo with the walls dark.'] };
  const { project, model3d } = projectFromSet(r.set, r.record, { jobId: 'rough', name });
  if (!project) return { project: null, record: null, flags: model3d.flags || [] };
  trimToDetail(project, detail);
  return { project, record: r.record, flags: model3d.flags || [] };
}

/** a picture (RGBA ImageData-like) → { project, record: { trades: {} }, flags } (widthFt: the plan's overall width, optional) */
export function roughFromImage(img, { widthFt = null, detail = 'standard', name = 'Rough model' } = {}) {
  const det = detectWallsInImage(img); const flags = [];
  if (!det.segs.length) return { project: null, record: null, flags: ['No walls were found in the picture — a straighter, brighter photo helps.'] };
  const xs = det.segs.flatMap(s => [s.a.x, s.b.x]), wpx = Math.max(...xs) - Math.min(...xs);
  let k = widthFt && wpx > 0 ? widthFt / wpx : null;
  if (!k) { k = 0.5 / Math.max(2, det.minThick); flags.push('Scale guessed from the wall thickness — type the overall width to make it right.'); }
  const plan = normalizePlan(planFromImage(det, k, {}));
  const P = fromTemplate('blank', DEFAULT_CATALOG); P.name = name; const L = P.levels[0]; L.walls = []; L.openings = []; L.rooms = []; L.items = [];
  const find = id => DEFAULT_CATALOG.find(p => p.id === id) || null;
  applyImport(L, plan, P.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, { door: find('dr-int-6p'), extDoor: find('dr-ext-steel'), window: find('wn-sh-3050'), garage: find('dr-garage-16'), cased: find('op-cased') || find('dr-int-6p') }, { height: 0 });
  markRead(L, 'the picture', plan, { guess: flags.length ? 'the size is only a guess from the wall thickness: type the overall width' : '' });
  P.roofs = []; if (detail !== 'basic') { try { autoRoof(P, L, { style: 'gable', pitch: 6, overhang: 1 }); flags.push('Roof drawn as a placeholder (6/12) — a photo does not show the pitch.'); } catch (e) { /* no roof */ } }
  trimToDetail(P, detail);
  return { project: P, record: { trades: {} }, flags };
}

/** the dialog (in the page, no browser dialogs): file, page, width, detail level → resolves { project, record, flags, name } or null */
export function roughDialog(host, { lib }) {
  return new Promise(resolve => {
    const d = document.createElement('div'); d.className = 'rough-dlg';
    d.innerHTML = `<div class="rough-card" role="dialog" aria-label="Rough model">
      <b class="rt">🧱 Rough model from one sheet</b>
      <p>A floor plan as a PDF page, a scan, a sketch or a photo → 3D. For small jobs and water / fire rebuilds. Labelled “rough model”: check it before using any number.</p>
      <label class="fl">Plan file <input type="file" accept=".pdf,image/*" data-f></label>
      <label class="pg" hidden>Page <input type="number" min="1" value="1" data-p> <small data-pn></small></label>
      <label class="wd" hidden>Overall width <input data-w placeholder="e.g. 42' 6&quot;" autocomplete="off"> <small>from the plan’s dimensions (optional)</small></label>
      <div class="lv">${DETAIL_LEVELS.map((l, i) => `<label><input type="radio" name="rough-lv" value="${l.id}" ${i === 1 ? 'checked' : ''}><b>${esc(l.name)}</b><span>${esc(l.what)}</span></label>`).join('')}</div>
      <div class="msg" data-m></div>
      <div class="bt"><button data-cancel>Cancel</button><button class="go" data-go disabled>Build rough model</button></div></div>`;
    host.append(d);
    const $ = s => d.querySelector(s); let file = null, pdf = null, bytes = null;
    $('[data-f]').onchange = async e => {
      file = e.target.files[0] || null; pdf = null; bytes = null; $('[data-m]').textContent = ''; $('.pg').hidden = true; $('.wd').hidden = true; $('[data-go]').disabled = !file; if (!file) return;
      if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) { bytes = new Uint8Array(await file.arrayBuffer()); try { pdf = await lib.getDocument({ isEvalSupported: false, data: bytes.slice(0), verbosity: 0 }).promise; $('.pg').hidden = false; $('[data-p]').max = String(pdf.numPages); $('[data-pn]').textContent = 'of ' + pdf.numPages; } catch (e2) { $('[data-m]').textContent = 'That PDF could not be opened.'; $('[data-go]').disabled = true; } }
      else $('.wd').hidden = false;
    };
    const done = v => { d.remove(); resolve(v); };
    $('[data-cancel]').onclick = () => done(null);
    $('[data-go]').onclick = async () => {
      const detail = (d.querySelector('input[name=rough-lv]:checked') || {}).value || 'standard', name = 'Rough model — ' + String(file.name).replace(/\.[^.]+$/, '').slice(0, 60);
      $('[data-go]').disabled = true; $('[data-m]').textContent = 'Reading the plan…';
      try {
        let out;
        if (pdf) { const page = Math.max(1, Math.min(pdf.numPages, +$('[data-p]').value || 1)); out = await roughFromPdf({ lib, data: bytes.slice(0), page, detail, name }); }
        else {
          const bmp = await createImageBitmap(file), sc = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
          const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
          out = roughFromImage(g.getImageData(0, 0, c.width, c.height), { widthFt: parseFeet($('[data-w]').value), detail, name });
        }
        if (!out.project) { $('[data-m]').textContent = (out.flags || [])[0] || 'Nothing could be built from that file.'; $('[data-go]').disabled = false; return; }
        done(Object.assign(out, { name, bytes: pdf ? bytes : null }));
      } catch (e) { $('[data-m]').textContent = 'Could not read that file.'; $('[data-go]').disabled = false; }
    };
  });
}
export const ROUGH_CSS = `.rough-dlg{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}
.rough-card{background:#15171a;color:#eef0f1;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:18px;width:min(460px,100%);display:grid;gap:10px;font:14px/1.4 Inter,system-ui,sans-serif}
.rough-card .rt{font-size:16px}.rough-card p{margin:0;color:#a3a8ae;font-size:13px}.rough-card label{display:grid;gap:4px;font-size:13px}.rough-card small{color:#71767d}
.rough-card input[type=number],.rough-card input[data-w]{background:#1d1f23;color:#eef0f1;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:7px 9px;font:inherit}
.rough-card .lv{display:grid;gap:6px}.rough-card .lv label{display:grid;grid-template-columns:auto auto 1fr;gap:8px;align-items:center;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px 10px;cursor:pointer}.rough-card .lv span{color:#a3a8ae;font-size:12px}
.rough-card .msg{color:#f0a35e;font-size:13px;min-height:1em}.rough-card .bt{display:flex;gap:8px;justify-content:flex-end}.rough-card button{border:1px solid rgba(255,255,255,.14);background:#1d1f23;color:#eef0f1;border-radius:10px;padding:8px 14px;font:inherit;cursor:pointer}
.rough-card .go{background:#2fbf8a;border-color:#2fbf8a;color:#07120d;font-weight:700}.rough-card .go:disabled{opacity:.5;cursor:default}`;
