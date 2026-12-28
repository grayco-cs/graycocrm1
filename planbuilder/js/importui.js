// "Import a plan" window: drop a picture, PDF, AutoCAD DXF, IFC (Revit, ArchiCAD …) or a 3D model (SketchUp
// export, .glb / .obj / .dae / .fbx), check what was found, and the walls, doors, windows and rooms are drawn for
// you (then the 3D builds). What the plans say about materials (schedules, notes) wins over the build standards.

import { detectWallsInImage, planFromImage, parseDXF, dxfScale, DXF_UNIT_NAMES, planFromDXF, normalizePlan, applyImport, markRead, dxfDimensionUnits, findRooms, nameRooms, joinCorners } from './planimport.js';
import { addWall, addOpening, addRoom, addItem, swingDoorsIntoRooms, autoRoof, fromTemplate, newLevel, restack, uid } from './model.js';
import { parseFtIn, fmtFtIn } from './geom.js';
import { readPlanText, applyPlanSpec } from './planspec.js';
import { applyStandards } from './standards.js';
import { MODEL_EXT, UNIT_NAMES, formatOf, guessUnits, modelInfo, putFiles } from './refmodel.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAXPX = 1800;
const ACCEPT = 'image/*,.pdf,application/pdf,.dxf,.dwg,.ifc,.glb,.gltf,.obj,.mtl,.dae,.fbx,.skp,.bin,.png,.jpg,.jpeg';
export const IMPORT_EXT = /\.(pdf|dxf|dwg|ifc|glb|gltf|obj|dae|fbx|skp|png|jpe?g|webp|gif|bmp)$/i;

let pdfjs = null;
async function loadPdf() {
  if (pdfjs) return pdfjs;
  pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return pdfjs;
}
function imageFromURL(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened.')); i.src = src; }); }
function canvasOf(src, maxPx) {
  const s = Math.min(1, maxPx / Math.max(src.width, src.height)), c = document.createElement('canvas');
  c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const MSG = {
  dwg: `<b>DWG files can't be read in the browser.</b> No DWG reader can be shipped here (the free one, LibreDWG, is GPL; the others are paid). Two quick ways:<ol>
    <li>In <b>AutoCAD, BricsCAD or DraftSight</b>: type <code>SAVEAS</code>, pick <b>DXF</b> (any version), and import the .dxf here.</li>
    <li>No CAD program? The free <b>ODA File Converter</b> (opendesign.com → Guest files) turns DWG into DXF.</li></ol>Or print the plan sheet to PDF and import the PDF.`,
  skp: `<b>SketchUp files (.skp) can't be read in the browser.</b> In SketchUp: <b>File → Export → 3D model</b>, choose <b>COLLADA (.dae)</b> or <b>glTF (.glb)</b>, and import that file here. It shows in 3D as a reference model (not priced).`,
};

export function installImport(app) {
  const S = {};   // { kind: 'image'|'pdf'|'dxf'|'ifc'|'model', canvas, labels, dxf, det, plan, ftPerPx, pdf, page, name, spec, ... }

  app.showImport = function (files) {
    for (const k of Object.keys(S)) delete S[k];
    const body = document.createElement('div');
    body.className = 'imp';
    body.innerHTML = `
      <h2>Import a plan or a model</h2>
      <p class="hint">Drop in a plan you already have. PlanBuilder finds the walls, doors, windows and rooms, draws them, puts the build standards on them (what the plans say comes first), and builds the 3D.</p>
      <label class="imp-drop" id="imp-drop">
        <input type="file" id="imp-file" accept="${ACCEPT}" multiple hidden>
        <b>Drop a plan here or click to choose</b>
        <span>Picture or scan (JPG, PNG) · PDF · AutoCAD DXF · IFC (Revit, ArchiCAD, Vectorworks, Tekla) · 3D model: .glb / .gltf, .obj + .mtl, .dae, .fbx</span>
        <small>AutoCAD DWG: SAVEAS → DXF first. SketchUp: File → Export → 3D model → .dae or .glb. A .gltf or .obj with its .bin, .mtl or textures: choose them all together.</small>
      </label>
      <div class="imp-msg" id="imp-msg" hidden></div>
      <div class="imp-work" id="imp-work" hidden>
        <div class="imp-view"><canvas id="imp-canvas" width="720" height="520"></canvas><div class="imp-legend" id="imp-legend"><i class="w"></i>Walls <i class="d"></i>Doors <i class="n"></i>Windows <i class="r"></i>Rooms</div>
          <div class="imp-pages" id="imp-pages" hidden></div></div>
        <div class="imp-side">
          <div class="imp-found" id="imp-found"></div>
          <div class="imp-spec" id="imp-spec" hidden></div>
          <div id="imp-raster">
            <label class="f full"><span>Overall width of the building (left to right)</span><input id="imp-width" placeholder="40'"></label>
            <p class="hint" id="imp-wguess"></p>
            <label class="f full"><span>Line darkness <em id="imp-dark-v"></em></span><input type="range" id="imp-dark" min="40" max="220"></label>
            <label class="f full"><span>Thinnest wall (pixels) <em id="imp-thick-v"></em></span><input type="range" id="imp-thick" min="3" max="30"></label>
            <label class="f full" id="imp-page-wrap" hidden><span>PDF page with the floor plan</span><select id="imp-page"></select></label>
          </div>
          <div id="imp-cad" hidden>
            <label class="f full"><span>Drawing units</span><select id="imp-units"><option value="1">Inches</option><option value="2">Feet</option><option value="4">Millimeters</option><option value="5">Centimeters</option><option value="6">Meters</option></select></label>
            <p class="hint" id="imp-cadinfo"></p>
          </div>
          <div id="imp-ifc" hidden>
            <div class="f full"><span>Storeys to make into levels</span><div id="imp-storeys" class="imp-storeys"></div></div>
            <label class="f full"><span>Show on the preview</span><select id="imp-storey"></select></label>
            <label class="chk"><input type="checkbox" id="imp-ifcref" checked> Show the IFC model in 3D (reference, not priced)</label>
            <label class="chk"><input type="checkbox" id="imp-ifcplan" checked> Make PlanBuilder walls, doors, windows and rooms (priced)</label>
          </div>
          <div id="imp-model" hidden>
            <p class="ref-note">◧ <b>Reference model, not priced.</b> It shows in 3D to check against or present; draw (or import) the plan to price the job.</p>
            <label class="f full"><span>Model units</span><select id="imp-munits">${UNIT_NAMES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
            <p class="hint" id="imp-minfo"></p>
          </div>
          <div id="imp-plan-opts">
            <label class="f full"><span>Wall height</span><input id="imp-height" value="9'"></label>
            <label class="f full"><span>This plan is</span><select id="imp-phase"><option value="new">New work (priced)</option><option value="existing">The existing house (not priced)</option></select></label>
          </div>
          <label class="f full"><span>Put it</span><select id="imp-target"><option value="new">In a new job</option><option value="level">In this job</option></select></label>
          <div id="imp-plan-opts2">
            <label class="chk"><input type="checkbox" id="imp-roof" checked> Put a roof on it</label>
            <label class="chk" id="imp-keep-wrap"><input type="checkbox" id="imp-keep" checked> Keep the picture under the plan to check and trace</label>
          </div>
          <label class="chk"><input type="checkbox" id="imp-3d" checked> Build the 3D when done</label>
          <div class="row-btns"><button class="btn" id="imp-other">Other file</button><button class="btn primary" id="imp-go">Create the plan</button></div>
        </div>
      </div>`;
    app.modal(body);
    $('#modal .modal-card').classList.add('wide');
    const drop = $('#imp-drop'), input = $('#imp-file');
    input.addEventListener('change', () => input.files.length && load([...input.files]));
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); const f = [...(e.dataTransfer.files || [])]; if (f.length) load(f); });
    $('#imp-other').onclick = () => { $('#imp-work').hidden = true; $('#imp-msg').hidden = true; drop.hidden = false; input.value = ''; };
    $('#imp-height').value = fmtFtIn(app.level.height || 9);
    let t = null; const later = fn => { clearTimeout(t); t = setTimeout(fn, 180); };
    $('#imp-width').addEventListener('input', () => later(() => { S.widthTyped = true; build(); }));
    $('#imp-dark').addEventListener('input', e => { $('#imp-dark-v').textContent = e.target.value; later(() => { S.dark = +e.target.value; detect(); }); });
    $('#imp-thick').addEventListener('input', e => { $('#imp-thick-v').textContent = e.target.value; later(() => { S.thick = +e.target.value; detect(); }); });
    $('#imp-units').addEventListener('change', () => build());
    $('#imp-page').addEventListener('change', e => pickPage(+e.target.value));
    $('#imp-storey').addEventListener('change', () => build());
    $('#imp-munits').addEventListener('change', () => modelText());
    $('#imp-go').onclick = () => create().catch(e => { console.error(e); app.toast(e.message || 'That did not work.', 6000); });
    if (files) load(Array.isArray(files) ? files : [files]);
  };

  function show(kind) {
    const k = S.kind = kind;
    $('#imp-drop').hidden = true; $('#imp-msg').hidden = true; $('#imp-work').hidden = false;
    $('#imp-raster').hidden = !(k === 'image' || k === 'pdf'); $('#imp-cad').hidden = k !== 'dxf'; $('#imp-ifc').hidden = k !== 'ifc'; $('#imp-model').hidden = k !== 'model';
    $('#imp-plan-opts').hidden = k === 'model'; $('#imp-plan-opts2').hidden = k === 'model';
    $('#imp-keep-wrap').hidden = !(k === 'image' || k === 'pdf');
    $('#imp-legend').hidden = k === 'model';
    $('#imp-pages').hidden = !(k === 'pdf' && S.pdf && S.pdf.numPages > 1);
    $('#imp-go').textContent = k === 'model' ? 'Place the model' : 'Create the plan';
    $('#imp-target').options[0].textContent = app.newPlanLabel ? app.newPlanLabel() : 'In a new job';
    $('#imp-target').options[1].textContent = k === 'model' ? 'In this job' : (k === 'ifc' ? 'In this job (replaces its levels)' : 'On this level (replaces what is drawn)');
  }
  function message(html) { $('#imp-drop').hidden = true; $('#imp-work').hidden = true; const m = $('#imp-msg'); m.innerHTML = html + '<div class="row-btns"><button class="btn" id="imp-back">Choose another file</button></div>'; m.hidden = false; $('#imp-back').onclick = () => { m.hidden = true; $('#imp-drop').hidden = false; $('#imp-file').value = ''; }; }

  async function load(files) {
    const byPrio = f => { const n = (f.name || '').toLowerCase(); return /\.(dwg|skp)$/.test(n) ? 0 : /\.ifc$/.test(n) ? 1 : /\.(glb|gltf|obj|dae|fbx)$/.test(n) ? 2 : /\.dxf$/.test(n) ? 3 : /\.pdf$/.test(n) ? 4 : /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|bmp)$/.test(n) ? 5 : 9; };
    const file = files.slice().sort((a, b) => byPrio(a) - byPrio(b))[0];
    const name = (file.name || '').toLowerCase();
    S.name = file.name || 'Imported plan'; S.files = files;
    try {
      app.status('Reading ' + S.name + '…');
      if (/\.dwg$/.test(name)) { message(MSG.dwg); app.status(''); return; }
      if (/\.skp$/.test(name)) { message(MSG.skp); app.status(''); return; }
      if (/\.ifc$/.test(name)) {
        $('#imp-drop').querySelector('b').textContent = 'Reading the IFC model…';
        const { loadWebIfc, readIfc } = await import('./ifcimport.js');
        const { api, W } = await loadWebIfc();
        S.bytes = new Uint8Array(await file.arrayBuffer());
        S.ifc = readIfc(api, W, S.bytes);
        if (!S.ifc.storeys.length) throw new Error('No walls, rooms or floors found in that IFC file.');
        ifcPrepare(); show('ifc'); build(); app.status(''); return;
      }
      if (MODEL_EXT.test(name)) {
        const bundle = { main: file.name, files: {} };
        for (const f of files) bundle.files[f.name] = await f.arrayBuffer();
        const info = await modelInfo(bundle);
        if (!info.meshes) throw new Error('No shapes found in that model.');
        S.bundle = bundle; S.minfo = info; S.format = formatOf(file.name);
        $('#imp-munits').value = guessUnits(S.format, info.size);
        show('model'); modelText(); drawModel(); app.status(''); return;
      }
      if (/\.dxf$/.test(name) || /dxf/.test(file.type)) {
        S.dxf = parseDXF(await file.text());
        if (!S.dxf.segs.length) throw new Error('No lines found in that DXF. In AutoCAD, check that the plan is in model space and save as DXF again.');
        S.dim = dxfDimensionUnits(S.dxf, parseFtIn);
        // a file without units, or with units its dimensions disagree with: the dimensions win
        const u = DXF_UNIT_NAMES[S.dxf.units] ? S.dxf.units : 0;
        $('#imp-units').value = String(S.dim && S.dim.units && DXF_UNIT_NAMES[S.dim.units] && (!u || S.dim.agree > S.dim.total / 2) ? S.dim.units : (u || 1));
        const h = S.dxf.texts.map(x => x.h).filter(x => x > 0).sort((a, b) => a - b);
        S.spec = readPlanText(S.dxf.texts.map(x => ({ x: x.x, y: -x.y, text: x.text })), (h[h.length >> 1] || 6) * 0.7);
        show('dxf');
      } else if (/\.pdf$/.test(name) || file.type === 'application/pdf') {
        const lib = await loadPdf();
        if (app.planSetOpen && await app.planSetOpen(file, lib)) { app.status(''); return; }   // a plan set / scaled vector plan: planset.js
        S.pdf = await lib.getDocument({ isEvalSupported: false, data: new Uint8Array(await file.arrayBuffer()) }).promise;
        $('#imp-page').innerHTML = Array.from({ length: S.pdf.numPages }, (_, i) => `<option value="${i + 1}">Page ${i + 1}</option>`).join('');
        $('#imp-page-wrap').hidden = S.pdf.numPages < 2;
        S.page = 1;
        if (S.pdf.numPages > 1) await thumbs();
        const want = app._pdfPicturePage; app._pdfPicturePage = 0;   // "Read a sheet as a picture" from the plan-set window: the sheet that was open there
        if (want > 0 && want <= S.pdf.numPages) { S.page = want; $('#imp-page').value = String(want); document.querySelectorAll('.imp-thumb').forEach(b => b.classList.toggle('on', +b.dataset.page === want)); }
        await renderPdfPage();
        await pdfSpec();
        show('pdf');
      } else if (/^image\//.test(file.type) || /\.(png|jpe?g|gif|webp|bmp)$/.test(name)) {
        const src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
        S.canvas = canvasOf(await imageFromURL(src), MAXPX); S.labels = []; S.spec = null;
        show('image');
      } else throw new Error('Use a picture (JPG / PNG), a PDF, an AutoCAD DXF, an IFC, or a 3D model (.glb, .gltf, .obj, .dae, .fbx).');
      S.widthTyped = false; $('#imp-width').value = '';
      detect();
      app.status('');
    } catch (e) {
      console.warn(e); app.status('');
      $('#imp-drop').querySelector('b').textContent = 'Drop a plan here or click to choose';
      app.toast(e.message || 'That file could not be read.', 6000);
    }
  }

  // ---------- PDF: pick the floor-plan page from thumbnails ----------
  async function thumbs() {
    const box = $('#imp-pages'); box.innerHTML = '<div class="hint">Which page is the floor plan? Click it.</div>';
    const n = Math.min(S.pdf.numPages, 40);
    let best = 1, bestScore = -1;
    for (let i = 1; i <= n; i++) {
      const page = await S.pdf.getPage(i), v0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 150 / Math.max(v0.width, v0.height) });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: x, viewport: vp }).promise;
      // a good guess: the page with the most dark ink in long lines and room words
      const d = x.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let k = 0; k < d.length; k += 16) if (d[k] < 90) ink++;
      const tc = await page.getTextContent(), words = tc.items.filter(it => /bed|bath|kitchen|living|office|room|hall|closet|plan/i.test(it.str)).length;
      const has = re => tc.items.some(it => re.test(it.str));
      const score = ink / 50 + words * 3 + (has(/floor\s*plan/i) ? 10 : 0) - (has(/elevation/i) ? 20 : 0) - (has(/schedule/i) ? 25 : 0);
      if (score > bestScore) { bestScore = score; best = i; }
      const b = document.createElement('button'); b.className = 'imp-thumb'; b.dataset.page = String(i); b.title = 'Page ' + i;
      b.append(c, Object.assign(document.createElement('span'), { textContent: 'Page ' + i }));
      b.onclick = () => pickPage(i);
      box.append(b);
    }
    S.page = best; $('#imp-page').value = String(best);
    box.querySelectorAll('.imp-thumb').forEach(b => b.classList.toggle('on', +b.dataset.page === best));
  }
  async function pickPage(i) {
    S.page = i; $('#imp-page').value = String(i);
    document.querySelectorAll('.imp-thumb').forEach(b => b.classList.toggle('on', +b.dataset.page === i));
    await renderPdfPage(); S.dark = S.thick = undefined; S.guessOk = false; detect();
  }
  async function renderPdfPage() {
    const page = await S.pdf.getPage(S.page || 1), v0 = page.getViewport({ scale: 1 });
    const scale = Math.min(4, 2200 / Math.max(v0.width, v0.height)), vp = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    const tc = await page.getTextContent();
    S.canvas = canvasOf(c, MAXPX);
    const k = S.canvas.width / c.width;
    S.rawLabels = tc.items.filter(it => it.str && it.str.trim()).map(it => { const [px, py] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); return { x: px * k, y: py * k - 4, text: it.str.trim() }; });
    // join words written as separate pieces on one line ("MASTER" "BEDROOM")
    const L = S.rawLabels.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const out = []; L.forEach(l => { const p = out[out.length - 1]; if (p && Math.abs(p.y - l.y) < 4 && l.x - p.x2 < 14 && l.x > p.x) { p.text += ' ' + l.text; p.x2 = l.x + l.text.length * 6; } else out.push({ ...l, x2: l.x + l.text.length * 6 }); });
    S.labels = out;
  }
  // schedules and notes can be on any sheet: read every page's text (positions in page points, y down)
  async function pdfSpec() {
    const all = { rooms: [], doors: [], windows: [], notes: {} };
    for (let i = 1; i <= Math.min(S.pdf.numPages, 40); i++) {
      const page = await S.pdf.getPage(i), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const texts = tc.items.filter(it => it.str && it.str.trim()).map(it => { const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); return { x, y, text: it.str.trim() }; });
      const s = readPlanText(texts, 3);
      all.rooms.push(...s.rooms); all.doors.push(...s.doors); all.windows.push(...s.windows);
      Object.entries(s.notes).forEach(([k, v]) => { if (!all.notes[k]) all.notes[k] = v; });
    }
    S.spec = all;
  }
  function specText() {
    const sp = S.spec, el = $('#imp-spec');
    const n = sp ? Object.keys(sp.notes).length : 0;
    if (!sp || !(sp.rooms.length || sp.doors.length || sp.windows.length || n)) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<b>The plans say:</b> ${[sp.rooms.length ? `${sp.rooms.length} room finish${sp.rooms.length > 1 ? 'es' : ''}` : '', sp.doors.length ? `${sp.doors.length} door${sp.doors.length > 1 ? 's' : ''} in a schedule` : '', sp.windows.length ? `${sp.windows.length} window${sp.windows.length > 1 ? 's' : ''} in a schedule` : '', n ? `notes: ${Object.values(sp.notes).map(esc).join('; ')}` : ''].filter(Boolean).join(' · ')}<br><span>These win over the build standards.</span>`;
  }

  function detect() {
    if (S.kind === 'dxf' || S.kind === 'ifc') return build();
    const c = S.canvas, img = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
    S.det = detectWallsInImage(img, { dark: S.dark, minThick: S.thick });
    $('#imp-dark').value = S.det.dark; $('#imp-dark-v').textContent = S.det.dark;
    $('#imp-thick').value = S.det.minThick; $('#imp-thick-v').textContent = S.det.minThick;
    build();
  }
  function guessWidth() {
    const d = S.det; if (!d.segs.length) return 0;
    const xs = d.segs.flatMap(s => [s.a.x, s.b.x]), wpx = Math.max(...xs) - Math.min(...xs);
    const th = d.segs.map(s => s.t).sort((a, b) => b - a), thick = th[Math.floor(th.length * 0.2)] || th[0];
    return { wpx, ft: Math.max(8, Math.round(wpx / thick * 0.55)) };
  }

  // ---------- IFC: a plan per storey, all shifted the same way ----------
  function ifcPrepare() {
    const st = S.ifc.storeys;
    const pts = st.flatMap(s => s.walls.flatMap(w => [w.a, w.b]).concat(s.rooms.flatMap(r => r.points)));
    S.ifcShift = { x: Math.min(...pts.map(p => p.x)), y: Math.min(...pts.map(p => p.y)), z: st[0].elevation };
    const sh = p => ({ x: Math.round((p.x - S.ifcShift.x) * 1000) / 1000, y: Math.round((p.y - S.ifcShift.y) * 1000) / 1000 });
    S.ifcPlans = st.map(s => {
      const walls = s.walls.map(w => ({ ...w, a: sh(w.a), b: sh(w.b) }));
      joinCorners(walls);
      const fr = findRooms(walls);
      let rooms = s.rooms.map(r => ({ ...r, points: r.points.map(sh) }));
      if (!rooms.length) rooms = nameRooms(fr.rooms, []);
      return { walls, openings: s.openings.map(o => ({ ...o })), rooms, outside: fr.outside, shift: { x: 0, y: 0 }, storey: s };
    });
    $('#imp-storeys').innerHTML = st.map((s, i) => `<label class="chk"><input type="checkbox" data-i="${i}" checked> ${esc(s.name)} <span>(${s.walls.length} walls, ${s.openings.length} doors / windows, ${s.rooms.length} rooms)</span></label>`).join('');
    $('#imp-storey').innerHTML = st.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('');
    $('#imp-height').value = fmtFtIn(st[0].height);
    S.spec = { rooms: st.flatMap(s => s.rooms.filter(r => Object.values(r.finish || {}).some(Boolean)).map(r => ({ name: r.name, ...r.finish }))), doors: [], windows: [], notes: {} };
  }

  function build() {
    let plan;
    if (S.kind === 'ifc') {
      const i = +$('#imp-storey').value || 0, P = S.ifcPlans[i];
      S.plan = P;
      const c = S.ifc.counts, area = P.rooms.reduce((a, r) => a + r.area, 0);
      const slab = P.storey.slabs.filter(x => !x.roof).reduce((a, x) => a + x.area, 0);
      $('#imp-found').innerHTML = `<b>IFC ${esc(S.ifc.schema)}</b>: ${S.ifc.storeys.length} storeys · <b>${c.walls}</b> walls · <b>${c.doors}</b> doors · <b>${c.windows}</b> windows · <b>${c.spaces}</b> spaces · ${c.slabs} slabs · ${c.stairs} stairs<br><span>${esc(P.storey.name)}: ${P.walls.length} walls, ${Math.round(area).toLocaleString()} SF of rooms${P.rooms.some(r => r.areaFromIfc) ? ' (areas from the IFC)' : ''}${slab ? ` · slab ${Math.round(slab).toLocaleString()} SF` : ''}</span>`;
      specText(); draw(); return;
    }
    if (S.kind === 'dxf') {
      const units = +$('#imp-units').value, k = dxfScale(units);
      plan = planFromDXF(S.dxf, k);
      const dim = S.dim;
      const dimTxt = !dim ? '' : dim.agree ? ` The dimensions (${dim.agree} of ${dim.total}) agree with ${DXF_UNIT_NAMES[dim.units] || 'those units'}${dim.units === units ? ' ✓' : ` — not with ${DXF_UNIT_NAMES[units]}; check the units`}.` : ` ${dim.total} dimension${dim.total > 1 ? 's' : ''} found, but they match no unit: check the scale.`;
      $('#imp-cadinfo').textContent = `${S.dxf.segs.length} lines on ${S.dxf.layers.length} layer${S.dxf.layers.length === 1 ? '' : 's'}${S.dxf.texts.length ? `, ${S.dxf.texts.length} labels` : ''}. ` + (plan.mode === 'pairs' ? 'Double-line walls found.' : 'Single-line drawing: each line is a wall.') + (plan.swings ? ` ${plan.swings} door swing${plan.swings > 1 ? 's' : ''} read.` : '') + (plan.columns ? ` ${plan.columns} column${plan.columns > 1 ? 's' : ''} left out.` : '') + (S.dxf.units ? ` The file says ${DXF_UNIT_NAMES[S.dxf.units] || 'units ' + S.dxf.units}.` : ' The file does not say its units' + (dim && dim.agree ? '.' : '; inches assumed.')) + dimTxt;
      S.k = k;
    } else {
      const g = guessWidth();
      if (!g) { S.plan = null; draw(); $('#imp-found').innerHTML = '<b>No walls found.</b> Try moving <em>Line darkness</em> right, or <em>Thinnest wall</em> left.'; return; }
      let ft = S.widthTyped ? parseFtIn($('#imp-width').value) : g.ft;
      if (!(ft > 0)) ft = g.ft;
      if (!S.widthTyped) { $('#imp-width').value = fmtFtIn(ft); S.guessText = $('#imp-width').value; }
      $('#imp-wguess').textContent = S.widthTyped ? '' : 'Guessed from the wall thickness – type the real width from the plan’s dimensions.';
      S.ftPerPx = ft / g.wpx;
      plan = planFromImage(S.det, S.ftPerPx, { labels: S.labels || [] });
    }
    S.plan = normalizePlan(plan);
    const P = S.plan, area = P.rooms.reduce((a, r) => a + r.area, 0);
    const pts = P.walls.flatMap(w => [w.a, w.b]), W = pts.length ? Math.max(...pts.map(p => p.x)) : 0, H = pts.length ? Math.max(...pts.map(p => p.y)) : 0;
    $('#imp-found').innerHTML = `<b>${P.walls.length}</b> walls · <b>${P.openings.filter(o => o.type === 'door').length}</b> doors · <b>${P.openings.filter(o => o.type === 'window').length}</b> windows · <b>${P.rooms.length}</b> rooms<br><span>${esc(fmtFtIn(W))} × ${esc(fmtFtIn(H))} · ${Math.round(area).toLocaleString()} SF inside</span>`;
    specText();
    draw();
  }
  function draw() {
    const cv = $('#imp-canvas'); if (!cv) return;
    const x = cv.getContext('2d'), P = S.plan;
    x.clearRect(0, 0, cv.width, cv.height);
    let X0, Y0, X1, Y1;
    if ((S.kind === 'image' || S.kind === 'pdf') && S.canvas && S.ftPerPx) { const sh = P ? P.shift : { x: 0, y: 0 }; X0 = -sh.x; Y0 = -sh.y; X1 = X0 + S.canvas.width * S.ftPerPx; Y1 = Y0 + S.canvas.height * S.ftPerPx; }
    else if (P && P.walls.length) { const pts = P.walls.flatMap(w => [w.a, w.b]); X0 = Math.min(...pts.map(p => p.x)) - 3; Y0 = Math.min(...pts.map(p => p.y)) - 3; X1 = Math.max(...pts.map(p => p.x)) + 3; Y1 = Math.max(...pts.map(p => p.y)) + 3; }
    else { if (S.canvas) x.drawImage(S.canvas, 0, 0, cv.width, cv.width * S.canvas.height / S.canvas.width); return; }
    const s = Math.min(cv.width / (X1 - X0), cv.height / (Y1 - Y0)), ox = (cv.width - (X1 - X0) * s) / 2 - X0 * s, oy = (cv.height - (Y1 - Y0) * s) / 2 - Y0 * s;
    const T = p => [ox + p.x * s, oy + p.y * s];
    if ((S.kind === 'image' || S.kind === 'pdf') && S.canvas) { x.globalAlpha = 0.35; const [a, b] = T({ x: X0, y: Y0 }); x.drawImage(S.canvas, a, b, (X1 - X0) * s, (Y1 - Y0) * s); x.globalAlpha = 1; }
    if (S.kind === 'dxf') {
      x.strokeStyle = 'rgba(140,160,190,.45)'; x.lineWidth = 1; x.beginPath();
      const sh = P.shift || { x: 0, y: 0 }, F = p => T({ x: p.x * S.k - sh.x, y: -p.y * S.k - sh.y });
      S.dxf.segs.forEach(g => { x.moveTo(...F(g.a)); x.lineTo(...F(g.b)); });
      (S.dxf.arcs || []).forEach(a => { x.moveTo(...F(a.p0)); x.quadraticCurveTo(...F({ x: 2 * a.pm.x - (a.p0.x + a.p1.x) / 2, y: 2 * a.pm.y - (a.p0.y + a.p1.y) / 2 }), ...F(a.p1)); });
      x.stroke();
    }
    if (!P) return;
    P.rooms.forEach((r, i) => {
      x.fillStyle = `hsla(${(i * 57) % 360}, 70%, 60%, .18)`; x.beginPath(); r.points.forEach((p, j) => { const q = T(p); j ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.fill();
      const c = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 }), q = T(c);
      x.fillStyle = '#e8f1ff'; x.font = '600 12px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(r.name, q[0], q[1]); x.font = '11px Inter, sans-serif'; x.fillStyle = '#9fb3d1'; x.fillText(Math.round(r.area) + ' SF', q[0], q[1] + 14);
    });
    x.lineCap = 'square';
    P.walls.forEach(w => { x.strokeStyle = '#ff9f43'; x.lineWidth = Math.max(2, (w.t || 0.4) * s); x.beginPath(); x.moveTo(...T(w.a)); x.lineTo(...T(w.b)); x.stroke(); });
    P.openings.forEach(o => {
      const w = P.walls[o.wall]; if (!w) return;
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
      const a = { x: w.a.x + u.x * (o.c - o.width / 2), y: w.a.y + u.y * (o.c - o.width / 2) }, b = { x: w.a.x + u.x * (o.c + o.width / 2), y: w.a.y + u.y * (o.c + o.width / 2) };
      x.strokeStyle = o.type === 'window' ? '#4cc3ff' : '#3ddc97'; x.lineWidth = Math.max(3, (w.t || 0.4) * s + 1); x.beginPath(); x.moveTo(...T(a)); x.lineTo(...T(b)); x.stroke();
    });
  }

  // ---------- 3D models ----------
  function modelText() {
    const i = S.minfo; if (!i) return;
    const u = $('#imp-munits').value, k = { m: 3.28084, cm: 0.0328084, mm: 0.00328084, ft: 1, in: 1 / 12 }[u];
    $('#imp-found').innerHTML = `<b>${esc(S.name)}</b> (${esc(S.format.toUpperCase())}) · ${i.meshes} part${i.meshes > 1 ? 's' : ''} · ${i.tris.toLocaleString()} triangles<br><span>${fmtFtIn(i.size.x * k)} wide × ${fmtFtIn(i.size.z * k)} deep × ${fmtFtIn(i.size.y * k)} tall</span>`;
    $('#imp-minfo').textContent = `If that size looks wrong, pick other units. After placing it you can move, turn and scale it (nothing selected → Reference models).`;
  }
  function drawModel() {
    const cv = $('#imp-canvas'), x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
    // a quick top view of the model's triangles
    const pts = []; S.minfo.obj.updateMatrixWorld(true);
    S.minfo.obj.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; if (!p) return; const v = { x: 0, y: 0, z: 0 }; for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 4000))) { v.x = p.getX(i); v.y = p.getY(i); v.z = p.getZ(i); const e = o.matrixWorld.elements; pts.push([e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14]]); } });
    if (!pts.length) return;
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
    const s = Math.min((cv.width - 40) / (X1 - X0 || 1), (cv.height - 40) / (Z1 - Z0 || 1));
    x.fillStyle = '#ffd27a'; pts.forEach(p => x.fillRect(20 + (p[0] - X0) * s, 20 + (p[1] - Z0) * s, 2, 2));
    x.fillStyle = '#9fb3d1'; x.font = '12px Inter, sans-serif'; x.fillText('Top view · reference, not priced', 20, cv.height - 8);
  }

  // ---------- create ----------
  function newJob() {
    const p = fromTemplate('blank', app.catalog);
    p.name = S.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 60) || 'Imported plan';
    if (app.carryTie) app.carryTie(p);   // tied to the CRM job the open plan is tied to
    app.open(p, true);
    return p;
  }
  const products = () => {
    const find = id => app.catalog.find(p => p.id === id), pick = (...ids) => ids.map(find).find(Boolean) || null;
    return { door: pick('dr-int-6p'), extDoor: pick('dr-ext-steel'), window: pick('wn-sh-3050'), garage: pick('dr-garage-16'), cased: pick('op-cased', 'dr-int-6p') };
  };
  // plans first, then the standards for everything the plans don't say
  function finish(proj, levels, labelsFor, isNew) {
    const made = [], C = app.catalog;
    let fromPlans = 0;
    levels.forEach(L => { if (S.spec || L.openings.some(o => o.specText)) { const r = applyPlanSpec(proj, L, S.spec || { rooms: [], doors: [], windows: [], notes: {} }, C, labelsFor(L)); fromPlans += r.fields; made.push(...r.made); } });
    const cnt = applyStandards(proj, C, app.standards ? app.standards() : null, { only: 'new', levels, settings: isNew });
    if (made.length && app.saveCat) app.saveCat();
    const sum = { fromPlans: Math.max(cnt.plan, fromPlans), defaults: cnt.std, made: made.map(p => p.name) };
    app.lastImportSummary = sum;
    return sum;
  }
  const sumText = s => `From plans: ${s.fromPlans} item${s.fromPlans === 1 ? '' : 's'} · Defaults used: ${s.defaults} item${s.defaults === 1 ? '' : 's'}` + (s.made.length ? ` · ${s.made.length} new catalog item${s.made.length > 1 ? 's' : ''} from the plans need a price (${s.made.join(', ')})` : '');

  async function create() {
    if ((S.kind === 'image' || S.kind === 'pdf') && !S.widthTyped && S.guessText != null && $('#imp-width').value.trim() && $('#imp-width').value !== S.guessText) { S.widthTyped = true; build(); }   // typed a moment ago
    const target = $('#imp-target').value, make3d = $('#imp-3d').checked;
    if (S.kind === 'model') return createModel(target, make3d);
    if (S.kind === 'ifc') return createIfc(target, make3d);
    const P = S.plan;
    if (!P || !P.walls.length) {
      const raster = S.kind === 'image' || S.kind === 'pdf', w = $('#imp-width');
      app.toast(raster ? 'No walls yet — type the building’s overall width (left to right) so the picture can be measured, or pick the floor-plan page.' : 'No walls to make yet.', 7000);
      if (raster && w) w.focus();
      return;
    }
    // a picture's scale that is only a guess (from the wall thickness) is never used silently: every quantity and price
    // follows it. Say so once, with the guess; Create again uses it, typing the real width replaces it.
    if ((S.kind === 'image' || S.kind === 'pdf') && !S.widthTyped && !S.guessOk) {
      const w = $('#imp-width'); S.guessOk = true;
      app.toast(`The size is only a guess (${w.value} wide, from the wall thickness). Type the building's overall width from the plan's dimensions, or press Create again to use ${w.value}.`, 9000);
      $('#imp-wguess').textContent = '⚠ A guess: type the overall width from the plan’s dimensions (or press Create again to use it).';
      w.focus(); w.select && w.select();
      return;
    }
    const height = parseFtIn($('#imp-height').value), phase = $('#imp-phase').value;
    const keep = $('#imp-keep').checked, roof = $('#imp-roof').checked;
    const replacing = target === 'level' && (app.level.walls.length || app.level.rooms.length);   // no pop-up: ↶ Undo on the toast
    if (target === 'new') newJob();
    const L = app.level, proj = app.project;
    L.walls = []; L.openings = []; L.rooms = []; L.items = [];
    proj.roofs = proj.roofs.filter(r => r.levelId !== L.id);
    if (height > 0) L.height = height;
    const res = applyImport(L, P, proj.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, products(), { phase });
    markRead(L, S.name, P, { guess: S.kind !== 'dxf' && !S.widthTyped ? 'the size is only a guess from the wall thickness: type the overall width' : '' });
    if ((S.kind === 'image' || S.kind === 'pdf') && keep && S.canvas) {
      const src = S.canvas.toDataURL('image/jpeg', 0.82);
      L.underlay = { src, x: -P.shift.x, y: -P.shift.y, scale: S.ftPerPx, opacity: 0.35 };
    } else delete L.underlay;
    // the plan's own text in plan feet (door tags, room numbers)
    const labels = S.kind === 'dxf' ? S.dxf.texts.map(t => ({ x: t.x * S.k - P.shift.x, y: -t.y * S.k - P.shift.y, text: t.text })) : (S.rawLabels || []).map(l => ({ x: l.x * S.ftPerPx - P.shift.x, y: l.y * S.ftPerPx - P.shift.y, text: l.text }));
    const sum = finish(proj, [L], () => labels, target === 'new');
    if (roof) { const rf = autoRoof(proj, L, { ...app.roofDefaults(), phase }); if (rf) rf.fromWalls = true; if (rf && phase) rf.phase = phase; }
    app.closeModal();
    app.commit(`Imported plan: ${res.walls} walls, ${res.doors} doors, ${res.windows} windows, ${res.rooms} rooms`);
    app.plan.fit();
    app.toast(`Plan drawn: ${res.rooms} rooms, ${Math.round(res.area).toLocaleString()} SF. ${sumText(sum)}. Check the walls and room names, fix anything with the Select tool, then say in the estimate that you checked the walls: until then its amounts are not used.${replacing ? ' What was drawn on this level was replaced.' : ''}`, 9000, replacing ? { label: '↶ Undo', run: () => app.doUndo() } : undefined);
    if (make3d) app.make3D();
  }

  async function createIfc(target, make3d) {
    const wantRef = $('#imp-ifcref').checked, wantPlan = $('#imp-ifcplan').checked;
    const picked = [...document.querySelectorAll('#imp-storeys input')].filter(c => c.checked).map(c => +c.dataset.i);
    if (!wantRef && !wantPlan) { app.toast('Tick the 3D model, the plan, or both.'); return; }
    if (wantPlan && !picked.length) { app.toast('Tick at least one storey.'); return; }
    const replacing = target === 'level' && wantPlan && app.project.levels.some(l => l.walls.length);   // no pop-up: ↶ Undo on the toast
    if (target === 'new') newJob();
    const proj = app.project, phase = $('#imp-phase').value, roof = $('#imp-roof').checked;
    let res = { walls: 0, doors: 0, windows: 0, rooms: 0, area: 0 }, sum = null;
    if (wantPlan) {
      proj.roofs = [];
      const levels = picked.map((i, n) => {
        const P = S.ifcPlans[i], st = P.storey;
        const L = n === 0 ? proj.levels[0] : newLevel(st.name, st.height, 0);
        if (n === 0) { proj.levels = [L]; L.walls = []; L.openings = []; L.rooms = []; L.items = []; delete L.underlay; }
        else proj.levels.push(L);
        L.name = st.name; L.height = Math.round(st.height * 12) / 12;
        const r = applyImport(L, P, proj.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, products(), { phase });
        // IFC openings carry their material / type text for the plan-text matching
        const stair = app.catalog.find(p => p.id === 'obj-stairs');
        if (stair) st.stairs.forEach(s => { const it = addItem(L, stair, s.x - S.ifcShift.x, s.y - S.ifcShift.y); Object.assign(it, { w: Math.round(Math.min(s.w, s.d) * 12) / 12, d: Math.round(Math.max(s.w, s.d) * 12) / 12, rot: s.w > s.d ? 90 : 0, label: 'Stairs', phase }); });
        if (phase) L.items.forEach(it => { it.phase = phase; });
        Object.keys(res).forEach(k => { res[k] += r[k]; });
        return L;
      });
      restack(proj);
      if (S.ifcShift && picked.length) { const e0 = S.ifc.storeys[picked[0]].elevation; S.ifcShift.z = e0; }
      sum = finish(proj, levels, () => [], target === 'new');
      levels.forEach(L => L.openings.forEach(o => { delete o.specText; }));
      if (roof) { const top = levels[levels.length - 1]; const rf = autoRoof(proj, top, { ...app.roofDefaults(), phase }); if (rf && phase) rf.phase = phase; }
      app.level = proj.levels[0];
    }
    if (wantRef) {
      const id = uid('ref');
      await putFiles(id, { main: S.name, files: { [S.name]: S.bytes.buffer.slice(S.bytes.byteOffset, S.bytes.byteOffset + S.bytes.byteLength) } });
      proj.refModels = (proj.refModels || []).concat({ id, name: S.name, format: 'ifc', units: 'm', x: 0, y: 0, elev: 0, rot: 0, scale: 1, opacity: wantPlan ? 0.55 : 1, visible: true, hidden: [], storeys: S.ifc.allStoreys.map(s => ({ id: s.id, name: s.name })), shift: { ...S.ifcShift } });
    }
    app.closeModal();
    app.commit(wantPlan ? `Imported IFC: ${res.walls} walls, ${res.doors} doors, ${res.windows} windows, ${res.rooms} rooms on ${picked.length} level${picked.length > 1 ? 's' : ''}` : 'IFC reference model added');
    app.plan.fit();
    app.toast((wantPlan ? `IFC plan drawn: ${res.rooms} rooms, ${Math.round(res.area).toLocaleString()} SF on ${picked.length} level${picked.length > 1 ? 's' : ''}. ${sumText(sum)}.` : '') + (wantRef ? ' The IFC model shows in 3D as a reference (not priced).' : '') + (replacing ? ' The levels of this job were replaced.' : ''), 9000, replacing ? { label: '↶ Undo', run: () => app.doUndo() } : undefined);
    if (make3d || (wantRef && !wantPlan)) { if (wantPlan) app.make3D(); else { await app.setView('3d'); setTimeout(() => app.view3d && app.view3d.fitAll && app.view3d.fitAll(), 50); } }
  }

  async function createModel(target, make3d) {
    if (target === 'new') newJob();
    const proj = app.project, id = uid('ref'), units = $('#imp-munits').value;
    await putFiles(id, S.bundle);
    // put it beside what is drawn (or at the origin of an empty plan), standing on the ground
    const k = { m: 3.28084, cm: 0.0328084, mm: 0.00328084, ft: 1, in: 1 / 12 }[units];
    const pts = proj.levels[0].walls.flatMap(w => [w.a, w.b]), x0 = pts.length ? Math.max(...pts.map(p => p.x)) + 10 : 0, y0 = pts.length ? Math.min(...pts.map(p => p.y)) : 0;
    const m = S.minfo.min;
    proj.refModels = (proj.refModels || []).concat({ id, name: S.name, format: S.format, units, x: Math.round((x0 - m.x * k) * 10) / 10, y: Math.round((y0 - m.z * k) * 10) / 10, elev: Math.round(-m.y * k * 100) / 100, rot: 0, scale: 1, opacity: 1, visible: true, hidden: [], storeys: [] });
    app.closeModal();
    app.commit('Reference model added: ' + S.name);
    app.toast(`${S.name} is in 3D as a reference model (not priced). Move, turn or scale it with nothing selected → Reference models.`, 7000);
    if (make3d !== false) { await app.setView('3d'); setTimeout(() => app.view3d && app.view3d.fitAll && app.view3d.fitAll(), 50); }
  }
}
