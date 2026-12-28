// The plan-set reader window: a PDF plan set (1 to 150+ sheets, every discipline in one file, or one upload per
// discipline added to the same job) is read page by page with progress — pass 1 every sheet's text (sheet list with
// small thumbnails, discipline, kind, level), pass 2 the drawings we use, in a Web Worker so the page never freezes,
// pages released as soon as they are read. Then a REVIEW: each sheet with what was found drawn over it, counts,
// confidence, quick fixes (delete a wrong wall, join gaps, set the scale by clicking a known dimension, line a sheet
// up by two points), the questions, and "what I couldn't read". Then Build: levels with heights, walls, doors,
// windows, rooms with names, schedules (plans trump the build standards), the discipline layers, the 3D.

import * as R from './planreader.js';
import { DISCIPLINES, DISC_NAME, DISC_COLOR, levelName } from './plansheets.js';
import { scaleBars, parseScaleText, scaleLabel } from './planscale.js';
import { alignByPoints, xf } from './vectorplan.js';
import { applyImport, findRooms } from './planimport.js';
import { addWall, addOpening, addRoom, swingDoorsIntoRooms, autoRoof, fromTemplate, newLevel, restack } from './model.js';
import { applyPlanSpec, matchProduct } from './planspec.js';
import { applyStandards } from './standards.js';
import { parseFtIn, fmtFtIn } from './geom.js';
import { LAYERS, LAYER_NAME, LAYER_COLOR, drawLayers2D, hasLayer } from './planlayers.js';
import { QCSS, questionCard, answerQuestion, notifyQuestions, openQuestions, savedAnswers, KIND_LABEL } from './planquestions.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND_NAME = { plan: 'Floor plan', rcp: 'Ceiling plan', elevation: 'Elevations', section: 'Sections', schedule: 'Schedules', detail: 'Details', cover: 'Cover / index', notes: 'Notes', foundation: 'Foundation plan', framing: 'Framing plan', site: 'Site plan', landscape: 'Landscape', roof: 'Roof plan', enlarged: 'Enlarged plan', mep: 'MEP plan', demo: 'Demolition plan', other: 'Other' };
const PHONE_MB = 60, PHONE_PAGES = 40;

const CSS = `
#modal.ps-open{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(3,6,14,.88)}
.ps{display:grid;grid-template-columns:300px 1fr 330px;gap:12px;min-height:70vh}
.ps h2{margin:0 0 4px}.ps .hint{margin:2px 0 8px}
.ps-list{overflow:auto;max-height:74vh;border-right:1px solid var(--line);padding-right:6px}
.ps-disc{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.ps-disc button{font-size:11px;padding:2px 7px;border-radius:10px;border:1px solid var(--line);background:none;color:var(--text);cursor:pointer}
.ps-disc button.on{background:var(--accent);color:var(--accent-ink,#001)}
.ps-row{display:flex;gap:8px;align-items:center;padding:4px;border-radius:8px;cursor:pointer;border:1px solid transparent}
.ps-row:hover{background:rgba(255,255,255,.04)}.ps-row.on{border-color:var(--accent);background:rgba(57,208,255,.08)}
.ps-row img,.ps-row .ph{width:64px;height:43px;object-fit:contain;background:#fff;border-radius:4px;flex:none}
.ps-row .t{flex:1;min-width:0;font-size:12px;line-height:1.25}.ps-row .t b{font-size:12.5px}.ps-row .t span{display:block;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ps-row .t span.ps-badge,.ps-badge{display:inline-block;font-size:10px;padding:0 5px;border-radius:6px;color:#111;margin-right:3px;font-weight:600}
.ps-view{position:relative;min-width:0}.ps-view canvas{width:100%;background:#fff;border-radius:8px;cursor:crosshair}
.ps-tools{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.ps-tools .btn.on{outline:2px solid var(--accent)}
.ps-side{overflow:auto;max-height:74vh}.ps-side h4{margin:10px 0 4px}
.ps-prog{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin:6px 0}.ps-prog i{display:block;height:100%;background:var(--accent);width:0}
.ps-lv{border:1px solid var(--line);border-radius:8px;padding:6px 8px;margin:4px 0;font-size:12.5px}
.ps-cant li{color:#ffb36b;font-size:12.5px}.ps-lay{display:flex;gap:6px;align-items:center;font-size:12.5px;margin:2px 0}
.ps-lay i{width:12px;height:12px;border-radius:3px;display:inline-block}
.pb-chips{position:fixed;right:330px;bottom:44px;display:flex;gap:8px;z-index:30}
.pb-chips button{border-radius:18px;padding:6px 12px;border:1px solid var(--line);background:var(--panel-solid,#16202e);color:var(--text);cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3)}
.pb-chips .q{background:#7a1f74;color:#fff;border-color:#ff3df2}
.pb-layers{position:fixed;right:330px;bottom:88px;z-index:31;background:var(--panel-solid,#16202e);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:250px;box-shadow:0 12px 30px rgba(0,0,0,.4)}
.pb-layers label{display:flex;gap:8px;align-items:center;margin:4px 0;font-size:13px}.pb-layers i{width:12px;height:12px;border-radius:3px;display:inline-block}
.ps-foot{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px}.ps-foot label.f{display:flex;gap:6px;align-items:center;margin:0}.ps-foot select{max-width:420px}
.unv-banner{border:1px solid #ff3df2;background:rgba(255,61,242,.08);border-radius:10px;padding:8px 10px;margin:8px 0}
.ps-foot{position:sticky;bottom:-20px;z-index:3;background:var(--panel-solid,#16202e);border-top:1px solid var(--line);padding:8px 0 12px}
.ps-foot .btn:disabled{opacity:.45;cursor:not-allowed}
.ps-msg{flex:1 1 100%;border:1px solid #ffb36b;background:rgba(255,179,107,.10);border-radius:10px;padding:8px 10px;font-size:13px;line-height:1.45;max-height:40vh;overflow:auto}
.ps-msg.ok{border-color:var(--accent);background:rgba(57,208,255,.08)}.ps-msg ul{margin:4px 0 4px 18px;padding:0}.ps-msg li{margin:3px 0}.ps-msg .btn{margin:2px 4px 2px 0}
.ps-ask{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;font-size:13px}.ps-ask input{width:110px}.ps-ask .bad{color:#ffb36b}
#modal.ps-open ~ #toast{top:14px;bottom:auto}
@media (max-width:900px){.ps{grid-template-columns:1fr;min-height:0}.ps-list{max-height:34vh;border-right:0;border-bottom:1px solid var(--line);padding:0 0 6px}.ps-side{max-height:none}.ps-foot select{max-width:100%}.ps-foot>.btn{flex:1 1 auto;min-height:40px}.ps-tools select{max-width:46%}}
` + QCSS;

export function installPlanSet(app) {
  if (!document.getElementById('ps-css')) { const st = document.createElement('style'); st.id = 'ps-css'; st.textContent = CSS; document.head.append(st); }
  let mod3d = null; import('./planlayers3d.js').then(m => { mod3d = m; }).catch(() => {});
  app.drawPlanLayers = view => { try { drawLayers2D(view, app.project, view.level); } catch (e) { console.warn(e); } };
  app.planLayers3D = () => { try { return mod3d && (app.project.planLayers || (app.project.planQuestions || []).length) ? mod3d.planLayers3D(app.project) : null; } catch (e) { console.warn(e); return null; } };
  // chips: ❓ Questions (N) and ▤ Plan layers, whenever the job has them
  const chips = document.createElement('div'); chips.className = 'pb-chips'; document.body.append(chips);
  const paintChips = () => {
    const P = app.project; if (!P) return;
    const n = openQuestions(P).length, all = (P.planQuestions || []).length, lay = P.planLayers && LAYERS.some(d => d === 'A' || hasLayer(P, d));
    chips.innerHTML = (all ? `<button class="${n ? 'q' : ''}" id="pb-q-btn">❓ Questions (${n})</button>` : '') + (lay ? '<button id="pb-lay-btn">▤ Plan layers</button>' : '');
    const qb = $('#pb-q-btn'), lb = $('#pb-lay-btn');
    if (qb) qb.onclick = () => app.showPlanQuestions();
    if (lb) lb.onclick = () => toggleLayers();
  };
  const refresh0 = app.refresh.bind(app);
  app.refresh = function (...a) { const r = refresh0(...a); try { paintChips(); } catch (e) { /* ignore */ } return r; };
  paintChips();
  function toggleLayers() {
    let el = $('#pb-layers'); if (el) { el.remove(); return; }
    const P = app.project, PL = P.planLayers; if (!PL) return;
    PL.on = PL.on || {};
    el = document.createElement('div'); el.id = 'pb-layers'; el.className = 'pb-layers';
    el.innerHTML = '<b>Plan layers</b>' + LAYERS.filter(d => d === 'A' || hasLayer(P, d)).map(d => `<label><input type="checkbox" data-d="${d}" ${PL.on[d] === false ? '' : 'checked'}><i style="background:${LAYER_COLOR[d]}"></i>${esc(LAYER_NAME[d])} <small style="color:var(--muted)">${d === 'A' ? '' : (PL[d].items || []).length + ' items'}</small></label>`).join('') + `<div class="hint" style="font-size:11px">On / off in 2D, 3D and Studio.${PL.sheets ? ` ${PL.sheets.length} sheets · ${(PL.uploads || []).length} upload${(PL.uploads || []).length === 1 ? '' : 's'}` : ''}${(PL.archive || []).length ? ` · ${PL.archive.length} older revision${PL.archive.length > 1 ? 's' : ''} kept` : ''}</div>`;
    document.body.append(el);
    el.querySelectorAll('input').forEach(c => c.onchange = () => {
      PL.on[c.dataset.d] = c.checked;
      if (c.dataset.d === 'A') P.levels.forEach(L => { L.hiddenArch = !c.checked; });
      app.commit((c.checked ? 'Showing ' : 'Hiding ') + LAYER_NAME[c.dataset.d]);
      app.plan.draw();   // the 3D (when it shows) is rebuilt once by the commit; a hidden 3D is rebuilt when it opens
    });
  }
  app.togglePlanLayers = toggleLayers;
  // the questions panel
  app.showPlanQuestions = () => {
    const P = app.project, body = document.createElement('div');
    const paint = () => {
      const qs = P.planQuestions || [], open = qs.filter(q => q.answer == null);
      body.innerHTML = `<h2>❓ Questions on the plans (${open.length} open)</h2><p class="hint">PlanBuilder does not guess. These are the things the plans did not say clearly. Everything they touch is marked <span class="unv-tag">unverified</span> in the plan, the 3D and the estimate until it is answered. ${P.planLayers && P.planLayers.notified ? `The job's estimator and PM were notified ${new Date(P.planLayers.notified.at).toLocaleString()}.` : ''}</p><div id="pq-list"></div>`;
      const list = $('#pq-list', body);
      open.concat(qs.filter(q => q.answer != null)).forEach(q => list.append(questionCard(q, (qq, v) => { answerQuestion(app, qq, v); paint(); app.plan.draw(); if (app.view3d && app.view3d.visible) app.view3d.rebuild(); })));
    };
    paint(); app.modal(body); $('#modal .modal-card').classList.add('wide');
  };
  // the estimate: unanswered questions on top, unverified lines tagged
  const eb0 = app.ebPanel;
  app.ebPanel = function (t) {
    const box = document.createElement('div'), P = app.project, open = openQuestions(P);
    if (open.length) {
      const un = unverifiedSets(P);
      box.innerHTML = `<div class="unv-banner"><b>❓ ${open.length} question${open.length > 1 ? 's' : ''} on the plans not answered</b> — ${un.count} item${un.count === 1 ? '' : 's'} in this estimate ${un.count === 1 ? 'is' : 'are'} <span class="unv-tag">unverified</span> until then. <button class="btn small" id="unv-open">Answer them</button></div>`;
      setTimeout(() => { const b = document.getElementById('unv-open'); if (b) b.onclick = () => app.showPlanQuestions(); });
    }
    const std = standardList(P);
    if (std.length) { const d = document.createElement('div'); d.className = 'hint'; d.innerHTML = `<b>Standard (not on plans):</b> ${std.map(esc).join(' · ')}`; box.append(d); }
    if (eb0) { const e = eb0.call(app, t); if (e) box.append(e); }
    return box;
  };
  const tags0 = app.lineTags;
  app.lineTags = function (l) {
    const prev = tags0 ? tags0.call(app, l) : null, un = unverifiedSets(app.project);
    const hit = (l.sources || []).some(s => un.rooms.has(s) || [...un.rooms].some(r => String(s).includes(r))) || (l.productId && un.products.has(l.productId));
    if (!hit && !prev) return null;
    const span = document.createElement('span'); if (prev) span.append(prev);
    if (hit) { const t = document.createElement('span'); t.className = 'unv-tag'; t.textContent = 'unverified'; t.title = 'From a plan question not answered yet'; span.append(t); }
    return span;
  };
  app.planSetOpen = (file, lib) => { if (app._pdfAsPicture) { app._pdfAsPicture = false; return Promise.resolve(false); } return openSet(app, file, lib); };}
function unverifiedSets(P) {
  const open = new Set(openQuestions(P).map(q => q.id)), rooms = new Set(), products = new Set(); let count = 0;
  const un = o => (o.unverified || []).some(id => open.has(id));
  P.levels.forEach(L => { L.rooms.filter(un).forEach(r => { rooms.add(r.name); count++; }); L.openings.filter(un).forEach(o => { products.add(o.productId); count++; }); L.walls.filter(un).forEach(() => count++); });
  return { rooms, products, count };
}
function standardList(P) {
  const out = [];
  P.levels.forEach(L => { if (L.heightSrc && /standard/.test(L.heightSrc)) out.push(`${L.name} height ${fmtFtIn(L.height)}`); if (!P.planLayers) return; L.rooms.forEach(r => { const miss = ['floor', 'wall', 'ceiling'].filter(f => !(r.plan && r.plan[f])); if (miss.length === 3) out.push(`${r.name} finishes`); }); });
  return out.slice(0, 30);
}

// ---------------------------------------------------------------- opening a set
async function openDoc(lib, file) {
  // ranges straight from the file: a 150 MB set is never copied into memory at once
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, 65536)).arrayBuffer());
  if (lib.PDFDataRangeTransport && file.size > 4e6) {
    const T = new lib.PDFDataRangeTransport(file.size, head);
    T.requestDataRange = (begin, end) => { file.slice(begin, end).arrayBuffer().then(b => T.onDataRange(begin, new Uint8Array(b))); };
    return lib.getDocument({ isEvalSupported: false, range: T, length: file.size, rangeChunkSize: 1 << 20, disableAutoFetch: true, disableStream: true, verbosity: 0 }).promise;
  }
  return lib.getDocument({ isEvalSupported: false, data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 }).promise;
}
// a plan SET (or a scaled vector plan) goes to the reader; a 1–3 page PDF with no scale anywhere goes to the picture reader
async function isSet(doc) {
  if (doc.numPages >= 4) return true;
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
    const texts = (await import('./pdfvector.js')).textRuns(tc.items, vp.transform);
    pg.cleanup();
    if (texts.some(t => parseScaleText(t.text).length) || scaleBars(texts).length) return true;
  }
  return false;
}
const phone = () => (navigator.deviceMemory && navigator.deviceMemory <= 2) || /Mobi|Android|iPhone/i.test(navigator.userAgent || '');

async function openSet(app, file, lib) {
  const doc = await openDoc(lib, file);
  if (!(await isSet(doc))) { doc.destroy(); return false; }
  const S = { app, lib, doc, file, name: file.name || 'Plan set', sheets: [], answers: {}, sel: null, disc: '', tool: '', clicks: [], cancelled: false };
  S.maxPages = doc.numPages;
  if (phone() && (file.size > PHONE_MB * 1e6 || doc.numPages > PHONE_PAGES)) S.phoneCap = true;
  ui(S);
  if (S.phoneCap) {
    $('#ps-status').innerHTML = `<b>This set is big for a phone</b> (${doc.numPages} sheets, ${Math.round(file.size / 1e6)} MB). A phone can read about ${PHONE_PAGES} sheets at a time without running out of memory. Read it on a computer, or split it by discipline (A, S, M …) and add each part to the job. <button class="btn small" id="ps-cap">Read the first ${PHONE_PAGES} sheets</button>`;
    await new Promise(res => { $('#ps-cap').onclick = res; });
    S.maxPages = PHONE_PAGES;
  }
  await read(S);
  return true;
}

// ---------------------------------------------------------------- the worker
let WK = null, WKN = 0; const WKP = new Map();
function worker() {
  if (WK !== null) return WK;
  try {
    WK = new Worker(new URL('./planworker.js', import.meta.url), { type: 'module' });
    WK.onmessage = e => { const p = WKP.get(e.data.id); if (p) { WKP.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.out); } };
    WK.onerror = () => { WK = false; WKP.forEach(p => p.rej(new Error('worker'))); WKP.clear(); };
  } catch (e) { WK = false; }
  return WK;
}
function inWorker(s, ol, vt, OPS) {
  const w = worker(); if (!w) return Promise.reject(new Error('no worker'));
  const id = ++WKN, sheet = { i: s.i, W: s.W, H: s.H, texts: s.texts, disc: s.disc, kind: s.kind, number: s.number, title: s.title, level: s.level, scaleOverride: s.scaleOverride };
  return new Promise((res, rej) => { WKP.set(id, { res, rej }); w.postMessage({ id, sheet, fnArray: ol.fnArray, argsArray: ol.argsArray, OPS, vt }); });
}

// ---------------------------------------------------------------- reading
async function read(S) {
  const { doc, lib } = S, t0 = performance.now();
  // time-sliced: give the page a turn about every 30 ms of work (not after every page: each turn may repaint)
  let lastYield = performance.now();
  const pause = () => { if (performance.now() - lastYield < 30) return null; return new Promise(r => setTimeout(() => { lastYield = performance.now(); r(); }, 0)); };
  let maxGap = 0, last = performance.now(); const beat = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; }, 50);
  const prog = (txt, f) => { $('#ps-status').textContent = txt; $('#ps-prog i').style.width = Math.round(f * 100) + '%'; };
  const analyze = async (s, ol, vt) => {
    try { Object.assign(s, await inWorker(s, ol, vt, lib.OPS)); }
    catch (e) { R.sheetGeometry(s, ol.fnArray, ol.argsArray, lib.OPS, vt); if (s.plan) delete s.plan.outside; }
    s.geomRead = true;
  };
  let res;
  try {
    res = await R.readPdfSet(doc, lib.OPS, {
      maxPages: S.maxPages, upload: S.name,
      thumb: async (page, s) => { s.thumb = await thumbOf(page); },
      analyze, pause, cancelled: () => S.cancelled || S.closed,
      first: s => (s.disc === 'A' && (s.kind === 'plan' || s.kind === 'demo') ? 1 : 0),   // floor plans first: Build pressed mid-read still has walls
      onPage: (s, phase, i, n) => {
        if (S.closed) return;
        if (phase === 2 && i === 1 && !S.t1) S.t1 = performance.now() - t0;
        if (phase === 1) { S.sheets.push(s); prog(`Reading the sheet list: ${i} of ${n}…`, i / n * 0.5); if (i % 12 === 0 || i === n) paintList(S); }
        else prog(`Reading the drawings: ${i} of ${n} (${s.number || 'page ' + s.i})…`, 0.5 + i / n * 0.5);
      },
    });
  } catch (e) {
    // a page that cannot be read (or the window closed under it): keep what was read, say so, Build still works
    if (S.closed) { clearInterval(beat); return; }
    console.warn(e);
    res = { sheets: S.sheets.slice(), cancelled: true, error: e };
  }
  if (S.closed) { clearInterval(beat); return; }
  for (const s of S.sheets.filter(x => x.regeom)) { delete s.plan; delete s.layer; delete s.ceil; delete s.box; delete s.regeom; if (R.needsGeometry(s)) { try { await reread(S, s); } catch (e) { console.warn(e); } } }   // changed by hand while reading
  S.t2 = performance.now() - t0;
  S.sheets = res.sheets;
  S.stats = { ms: Math.round(performance.now() - t0), maxGap: Math.round(maxGap), pages: S.sheets.length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
  S.fp = R.hashText(S.sheets.map(s => s.hash).join(','));
  S.answers = savedAnswers(S.fp);
  const P = S.app.project;
  if (P.planLayers && P.planLayers.frame && $('#ps-target') && $('#ps-target').value === 'add') S.frame = P.planLayers.frame;
  rebuild(S);
  await crops(S);
  clearInterval(beat);
  S.stats.pass1Ms = Math.round(S.t1 || 0); S.stats.pass2Ms = Math.round(S.t2 - (S.t1 || 0)); S.stats.cropMs = Math.round(performance.now() - t0 - S.t2); S.stats.maxGap = Math.round(maxGap); S.stats.ms = Math.round(performance.now() - t0);
  if (S.closed) return;
  prog(res.error ? `Reading stopped on a page that could not be read (${res.error.message || res.error}). What was read so far is below.` : res.cancelled ? 'Stopped. What was read so far is below.' : `Read ${S.sheets.length} sheets in ${(S.stats.ms / 1000).toFixed(1)} s.`, 1);
  S.done = true; S.stopped = !!res.cancelled;
  window.__pbPlanSet = S;   // for the tests: stats and the set
  paintAll(S);
  if (S.buildQueued) onBuild(S);   // Build was pressed while reading
}
function rebuild(S) {
  S.set = R.buildSet(S.sheets, S.answers, { frame: S.frame });
  // keep crops made before
  (S.set.questions || []).forEach(q => { const old = (S.cropMap || {})[q.id]; if (old) q.crop = old; });
}
async function thumbOf(page) {
  const v0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 132 / Math.max(v0.width, v0.height) });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  try { await page.render({ canvasContext: x, viewport: vp }).promise; } catch (e) { /* a broken page still gets its row */ }
  const url = c.toDataURL('image/jpeg', 0.7); c.width = c.height = 0; return url;
}
// a cropped picture of the spot for every question (one render per sheet)
async function crops(S) {
  S.cropMap = S.cropMap || {};
  const by = new Map();
  S.set.questions.forEach(q => { if (q.crop) return; const s = S.sheets.find(x => x.i === q.page) || S.sheets.find(x => x.number && String(q.sheet).split(' / ')[0] === x.number); if (!s) return; (by.get(s) || by.set(s, []).get(s)).push(q); });
  for (const [s, qs] of by) {
    try {
      const page = await S.doc.getPage(s.i), k = Math.min(2, 1400 / Math.max(s.W, s.H)), vp = page.getViewport({ scale: k });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: x, viewport: vp }).promise; page.cleanup();
      qs.forEach(q => {
        const o = document.createElement('canvas'); o.width = 300; o.height = 208; const ox = o.getContext('2d');
        let cx, cy, w = 300 / k * 0.9;
        if (q.where) { cx = q.where.x; cy = q.where.y; w = Math.max(60, Math.min(s.W, 40 / (s.scale && s.scale.ftPerPt || 0.05))); } else { cx = s.W / 2; cy = s.H / 2; w = s.W; }
        const h = w * 208 / 300; ox.fillStyle = '#fff'; ox.fillRect(0, 0, 300, 208);
        ox.drawImage(c, (cx - w / 2) * k, (cy - h / 2) * k, w * k, h * k, 0, 0, 300, 208);
        if (q.where) { ox.strokeStyle = '#ff00e0'; ox.lineWidth = 3; ox.beginPath(); ox.arc(150, 104, 26, 0, Math.PI * 2); ox.stroke(); }
        q.crop = S.cropMap[q.id] = o.toDataURL('image/jpeg', 0.72);
      });
      c.width = c.height = 0;
    } catch (e) { console.warn(e); }
  }
}

// ---------------------------------------------------------------- the window
function ui(S) {
  const app = S.app, body = document.createElement('div'), hasSet = !!(app.project.planLayers && app.project.planLayers.frame);
  body.innerHTML = `<h2>Plan set: ${esc(S.name)} <small style="color:var(--muted);font-weight:400">${S.doc.numPages} sheet${S.doc.numPages > 1 ? 's' : ''}</small></h2>
    <div class="ps-prog" id="ps-prog"><i></i></div><div class="hint" id="ps-status">Opening…</div>
    <div class="ps">
      <div class="ps-list"><div class="ps-disc" id="ps-disc"></div><div id="ps-rows"></div></div>
      <div class="ps-view"><div class="ps-tools" id="ps-tools"></div><div class="ps-ask" id="ps-ask" hidden></div><canvas id="ps-canvas" width="1200" height="800"></canvas><div class="hint" id="ps-vinfo"></div></div>
      <div class="ps-side" id="ps-side"></div>
    </div>
    <div class="ps-foot"><div class="ps-msg" id="ps-msg" role="status" aria-live="polite" hidden></div><label class="f"><span>Put it</span><select id="ps-target"><option value="new">${esc(app.newPlanLabel ? app.newPlanLabel() : 'In a new job')}</option>${hasSet ? '<option value="add">Add to this job’s plan set (replaces those disciplines’ sheets; the older revision is kept)</option>' : ''}<option value="level">In this job (replaces its levels)</option></select></label>
      <label class="chk"><input type="checkbox" id="ps-3d" checked> Build the 3D when done</label>
      <button class="btn" id="ps-cancel">Stop reading</button><button class="btn" id="ps-picture">Read a sheet as a picture</button><button class="btn primary" id="ps-build">Build</button></div>`;
  app.modal(body); $('#modal .modal-card').classList.add('wide'); $('#modal .modal-card').style.width = 'min(1500px, 98vw)'; $('#modal').classList.add('ps-open');
  $('#ps-cancel').onclick = () => { if (S.done) return; S.cancelled = true; $('#ps-cancel').disabled = true; $('#ps-status').textContent = 'Stopping after the page in hand…'; };
  $('#ps-build').onclick = () => onBuild(S);
  // scans: the picture reader (overall width), on the sheet that is open here
  $('#ps-picture').onclick = () => { const pg = S.sel && S.sel.i; app.closeModal(); app._pdfAsPicture = true; app._pdfPicturePage = pg || 0; app.showImport([S.file]); };
  $('#ps-target').onchange = () => { const P = app.project; S.frame = $('#ps-target').value === 'add' && P.planLayers ? P.planLayers.frame : null; if (S.done) { rebuild(S); paintAll(S); } };   // only once the set is read
  const cv = $('#ps-canvas'); cv.addEventListener('click', e => onCanvasClick(S, e));
  // close the document with the window
  const x0 = app.closeModal.bind(app);
  app.closeModal = function () { app.closeModal = x0; $('#modal').classList.remove('ps-open'); const ms = $('#modal .modal-card'); if (ms) ms.style.width = ''; try { S.doc.destroy(); } catch (e) { /* closed */ } S.closed = true; return x0(); };
}
function paintAll(S) {
  paintList(S); paintSide(S); if (!S.sel) S.sel = (S.set.levels[0] && S.sheets.find(s => s.number === S.set.levels[0].sheet)) || S.sheets[0]; showSheet(S, S.sel);
  const c = $('#ps-cancel'); if (c && S.done) c.hidden = true;   // nothing left to stop
  if (S.msgKind === 'why') say(S, buildable(S) ? readyText(S) : whyNot(S), buildable(S) ? 'ok' : '', 'why');   // a fix made in the review: the message follows it
}

// ---------------------------------------------------------------- Build: it always answers
// While reading: Build is queued (it runs when reading ends); pressed again it stops the reading and builds from what is read
// (the floor plans are read first). Nothing buildable: an inline message names each floor-plan sheet and why, with a next
// step. Plans are never guessed: no scale, no walls. MEP / details / schedules are never used for walls (a note says so).
const buildable = S => !!(S.set && (S.set.levels.length || Object.keys(S.set.layers).length));
const sheetName = s => esc(s.number || 'page ' + s.i);
const isFloorPlan = s => s.disc === 'A' && (s.kind === 'plan' || s.kind === 'demo');
function say(S, html, cls, kind) {
  const m = $('#ps-msg'); if (!m) return;
  S.msgKind = html ? kind || '' : '';
  m.className = 'ps-msg' + (cls ? ' ' + cls : ''); m.innerHTML = html || ''; m.hidden = !html;
  if (!html) return;
  m.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openSheet(S, +b.dataset.open));
  const pic = m.querySelector('[data-picture]'); if (pic) pic.onclick = () => $('#ps-picture').click();
}
function openSheet(S, i) {
  const s = S.sheets.find(x => x.i === i); if (!s) return;
  S.sel = s; S.tool = ''; S.clicks = []; S.disc = ''; paintList(S); showSheet(S, s);
  const cv = $('#ps-canvas'); if (cv && cv.scrollIntoView) cv.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function notForWalls(S) {
  const other = S.sheets.filter(s => !isFloorPlan(s));
  if (!other.length) return '';
  const list = other.slice(0, 8).map(s => `${sheetName(s)} (${esc(KIND_NAME[s.kind] || s.kind)})`).join(', ');
  return `Not used for walls: ${list}${other.length > 8 ? ` and ${other.length - 8} more` : ''}${S.set && S.set.levels.length && Object.keys(S.set.layers).length ? ' (the MEP / structural sheets go on as layers over the plan).' : '.'}`;
}
function planReason(S, s) {
  if (!s.geomRead) return `its drawing was not read — the reading was stopped first. Open the plan set again and let it finish.`;
  if (s.scan) return `it is a scanned picture, not drawn lines. Press <button class="btn small" data-picture>Read a sheet as a picture</button> on it and type the building’s overall width.`;
  if (!s.scale || !s.scale.ftPerPt) return `no scale could be read (no scale note, scale bar or dimensions). Open it, press <b>📏 Set the scale</b> and click both ends of a dimension you know — or answer its scale question on the right.`;
  if (!s.plan || !s.plan.walls.length) return `no walls were found at ${esc(s.scale.label || 'its scale')}. Check that it is the floor plan (not a ceiling, MEP or site plan) — or read it as a picture.`;
  if (s.levelN != null && s.levelN < 0) return 'it is set as not a floor (its “which floor” question).';
  return 'it was not used.';
}
function whyNot(S) {
  const plans = S.sheets.filter(isFloorPlan), n = S.sheets.length;
  let h = `<b>Nothing to build yet — no floor plan in this set could be read to scale.</b> Walls are built only from the architectural floor plans, and a scale is never guessed.`;
  if (plans.length) h += `<ul>${plans.map(s => `<li><b>${sheetName(s)}${s.title ? ' ' + esc(s.title) : ''}</b>: ${planReason(S, s)} <button class="btn small" data-open="${s.i}">Open ${sheetName(s)}</button></li>`).join('')}</ul>`;
  else h += `<br>No architectural floor plan was found among the ${n} sheet${n === 1 ? '' : 's'}${S.stopped ? ' read before the reading was stopped' : ''}.`;
  const nw = notForWalls(S); if (nw) h += `<div>${nw}</div>`;
  if (!plans.length) {
    const cand = S.sheets.filter(s => !isFloorPlan(s) && s.geomRead && R.needsGeometry(s)).slice(0, 4);
    h += `<div><b>Next step:</b> if one of these sheets is the floor plan, open it and set <b>What it is</b> to <b>Floor plan</b>${cand.length ? ' (' + cand.map(s => `<button class="btn small" data-open="${s.i}">Open ${sheetName(s)}</button>`).join('') + ')' : ''}. Otherwise add the architectural floor plans (A sheets) — or press <button class="btn small" data-picture>Read a sheet as a picture</button> and type the overall width.</div>`;
  }
  return h;
}
function readyText(S) {
  const st = S.set;
  return `<b>Ready to build:</b> ${st.levels.length ? st.levels.map(L => `${esc(L.name)} from ${esc(L.sheet)} (${L.plan.walls.length} walls)`).join(', ') : 'the layers'}. Press <b>Build</b>.${notForWalls(S) ? ' ' + notForWalls(S) : ''}`;
}
async function onBuild(S) {
  const btn = $('#ps-build'); if (S.closed || S.building || !btn) return;
  if (!S.done) {
    if (S.buildQueued) {   // pressed again: stop and build from what is read so far
      S.cancelled = true; btn.disabled = true; btn.textContent = 'Stopping…';
      say(S, '<b>Stopping the reading</b> — the build starts from the sheets read so far as soon as the page in hand is done.', 'ok');
      return;
    }
    S.buildQueued = true; btn.textContent = 'Build now';
    say(S, '<b>Build is queued:</b> it starts by itself as soon as the reading finishes. Press <b>Build now</b> to stop reading and build from what is read so far (the floor plans are read first).', 'ok');
    return;
  }
  S.buildQueued = false; btn.disabled = false; btn.textContent = 'Build';
  if (!buildable(S)) { say(S, whyNot(S), '', 'why'); return; }
  S.building = true; btn.disabled = true; btn.textContent = 'Building…';
  say(S, '<b>Building…</b>', 'ok');
  try { await build(S); }
  catch (e) {
    console.error(e);
    if (!S.closed) say(S, `<b>The build stopped on an error:</b> ${esc(e.message || e)}. Press Build to try again; if it stops again, read the floor plan with <button class="btn small" data-picture>Read a sheet as a picture</button>.`);
    else S.app.toast('The build stopped on an error: ' + (e.message || e) + '. ↶ Undo puts the job back.', 9000);
  } finally {
    S.building = false;
    const b = $('#ps-build'); if (b && !S.closed) { b.disabled = false; b.textContent = 'Build'; }
  }
}
function paintList(S) {
  const counts = {}; S.sheets.forEach(s => { counts[s.disc] = (counts[s.disc] || 0) + 1; });
  $('#ps-disc').innerHTML = `<button data-d="" class="${S.disc ? '' : 'on'}">All ${S.sheets.length}</button>` + DISCIPLINES.filter(d => counts[d[0]]).map(d => `<button data-d="${d[0]}" class="${S.disc === d[0] ? 'on' : ''}" title="${esc(d[1])}"><span class="ps-badge" style="background:${d[2]}">${d[0]}</span>${counts[d[0]]}</button>`).join('');
  $('#ps-disc').querySelectorAll('button').forEach(b => b.onclick = () => { S.disc = b.dataset.d; paintList(S); });
  const lvSheets = new Set(((S.set && S.set.levels) || []).map(l => l.sheet));
  const qBy = {}; ((S.set && S.set.questions) || []).forEach(q => { if (q.answer == null) String(q.sheet || '').split(' / ').forEach(n => { qBy[n] = (qBy[n] || 0) + 1; }); });
  $('#ps-rows').innerHTML = S.sheets.filter(s => !S.disc || s.disc === S.disc).map(s => `<div class="ps-row${S.sel === s ? ' on' : ''}" data-i="${s.i}">${s.thumb ? `<img src="${s.thumb}" alt="">` : '<span class="ph"></span>'}<div class="t"><b>${esc(s.number || 'p.' + s.i)}</b> <span class="ps-badge" style="background:${DISC_COLOR[s.disc] || '#999'}" title="${esc(DISC_NAME[s.disc] || '')}">${esc(s.disc)}</span>${lvSheets.has(s.number) ? '<span class="ps-badge" style="background:#3ddc97">level</span>' : ''}${qBy[s.number] ? `<span class="ps-badge" style="background:#ff3df2;color:#fff">❓${qBy[s.number]}</span>` : ''}<span>${esc(s.title || '(no title)')}</span><span>${esc(KIND_NAME[s.kind] || s.kind)}${s.level != null ? ' · ' + esc(levelName(s.level)) : ''}${s.scale && s.scale.ftPerPt ? ' · ' + esc(s.scale.label) : ''}</span></div></div>`).join('');
  $('#ps-rows').querySelectorAll('.ps-row').forEach(r => r.onclick = () => { S.sel = S.sheets.find(s => s.i === +r.dataset.i); S.tool = ''; S.clicks = []; paintList(S); showSheet(S, S.sel); });
}
function paintSide(S) {
  const st = S.set, el = $('#ps-side');
  const lv = st.levels.map(L => { const P = L.plan; return `<div class="ps-lv"><b>${esc(L.name)}</b> ← ${esc(L.sheet)} · ${Math.round(L.confidence * 100)}% sure<br>${P.walls.length} walls · ${P.openings.filter(o => o.type === 'door' && !o.cased).length} doors · ${P.openings.filter(o => o.type === 'window').length} windows · ${P.openings.filter(o => o.cased).length} openings · ${P.rooms.length} rooms (${Math.round(P.rooms.reduce((a, r) => a + r.area, 0)).toLocaleString()} SF)<br><span class="hint">Height ${fmtFtIn(L.height)} — ${esc(L.heightSrc)} · scale ${esc(L.scale.label)}${L.scale.dims && L.scale.dims.n ? ` (${L.scale.dims.agree}/${L.scale.dims.n} dimensions agree)` : ''} · lined up by ${esc(L.alignBy)}</span>${L.wallsRead && !L.wallsRead.sure ? `<div class="warn">⚠ <b>Walls not sure on ${esc(L.sheet)}.</b> ${esc(L.wallsRead.why.join('; '))}. Delete what is not a wall, or measure them. No wall amounts are given until then.</div>` : ''}</div>`; }).join('');
  const lay = Object.values(st.layers).map(L => `<div class="ps-lay"><i style="background:${DISC_COLOR[L.disc]}"></i><b>${esc(DISC_NAME[L.disc])}</b> ${L.items.length} items${L.grid ? ` · grid ${L.grid.xs.map(g => g.label).join('')} / ${L.grid.ys.map(g => g.label).join('')}` : ''} <small>${L.sheets.map(s => esc(s.number) + (s.aligned ? '' : ' ✗')).join(' ')}</small></div>`).join('');
  const sp = st.spec, nsp = sp.rooms.length + sp.doors.length + sp.windows.length;
  const open = st.questions.filter(q => q.answer == null);
  el.innerHTML = `<h4>Levels</h4>${lv || '<div class="hint">No floor plan read yet.</div>'}
    ${lay ? `<h4>Layers</h4>${lay}` : ''}
    <h4>Schedules</h4><div class="hint">${nsp ? `${sp.rooms.length} room finish rows · ${sp.doors.length} doors · ${sp.windows.length} windows (from ${[...new Set([...sp.rooms, ...sp.doors, ...sp.windows].map(r => r.sheet))].join(', ')}) — they win over the build standards.` : 'No schedules found: the build standards are used, labelled “standard (not on plans)”.'}</div>
    <h4>What I couldn't read</h4><ul class="ps-cant">${st.cantRead.map(c => `<li>${esc(c)}</li>`).join('') || '<li style="color:var(--ok)">Nothing left out.</li>'}</ul>
    <h4 id="ps-qh">❓ Questions (${open.length})</h4><div id="ps-q"></div>
    ${S.stats ? `<div class="hint">Read ${S.stats.pages} sheets in ${(S.stats.ms / 1000).toFixed(1)} s${S.stats.mem ? ` · ${S.stats.mem} MB in use` : ''}.</div>` : ''}`;
  const qb = $('#ps-q');
  st.questions.forEach(q => { if (!q.crop && S.cropMap && S.cropMap[q.id]) q.crop = S.cropMap[q.id]; });
  open.concat(st.questions.filter(q => q.answer != null)).forEach(q => qb.append(questionCard(q, (qq, v) => { S.answers[qq.id] = v; qq.answer = v; qq.by = (S.app.who && S.app.who()) || 'this computer'; qq.at = new Date().toISOString(); try { const all = JSON.parse(localStorage.getItem('pb_plan_answers_v1') || '{}'); all[S.fp] = all[S.fp] || {}; all[S.fp][qq.id] = { value: v, by: qq.by, at: qq.at }; localStorage.setItem('pb_plan_answers_v1', JSON.stringify(all)); } catch (e) { /* ignore */ } if (qq.kind === 'scale') applyScaleAnswer(S, qq, v).then(() => { rebuild(S); paintAll(S); }); else { rebuild(S); paintAll(S); } })));
}
// the discipline / kind changed by hand: read its drawing again for what it now is
async function regeom(S, s) {
  if (!S.done) { s.regeom = true; paintList(S); showSheet(S, s); return; }   // done when the reading ends
  delete s.plan; delete s.layer; delete s.ceil; delete s.box; delete s.regeom;
  if (R.needsGeometry(s)) { try { await reread(S, s); } catch (e) { if (!S.closed) console.warn(e); } }
  if (S.closed) return;
  rebuild(S); paintAll(S);
}
async function applyScaleAnswer(S, q, v) {
  const s = S.sheets.find(x => x.number === q.sheet), sc = parseScaleText(String(v))[0]; if (!s || !sc) return;
  s.scaleOverride = sc.ftPerPt; await reread(S, s);
}
async function reread(S, s) {
  const page = await S.doc.getPage(s.i), vp = page.getViewport({ scale: 1 }), ol = await page.getOperatorList();
  try { Object.assign(s, await inWorker(s, ol, vp.transform, S.lib.OPS)); } catch (e) { R.sheetGeometry(s, ol.fnArray, ol.argsArray, S.lib.OPS, vp.transform); }
  page.cleanup(); s.geomRead = true;
}

// ---------------------------------------------------------------- the review canvas
function showSheet(S, s) { return drawSheet(S, s).catch(e => { if (!S.closed) console.warn(e); }); }   // a render cut short when the window closes is fine
async function drawSheet(S, s) {
  if (!s || S.closed) return;
  const cv = $('#ps-canvas'); if (!cv) return;
  const k = Math.min(3, 3600 / Math.max(s.W, s.H));
  if (!S.img || S.img.i !== s.i) {
    const page = await S.doc.getPage(s.i), vp = page.getViewport({ scale: k });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise; page.cleanup();
    if (S.closed) return;
    if (S.img && S.img.c) { S.img.c.width = S.img.c.height = 0; }
    S.img = { i: s.i, c, k };
  }
  const ft = s.scale && s.scale.ftPerPt;
  // the view: the drawing (walls / items / grid) with a margin, else the whole sheet
  let bx = null;
  const add = (x0, y0) => { bx = bx ? { x0: Math.min(bx.x0, x0), y0: Math.min(bx.y0, y0), x1: Math.max(bx.x1, x0), y1: Math.max(bx.y1, y0) } : { x0, y0, x1: x0, y1: y0 }; };
  if (s.plan && ft) s.plan.walls.forEach(w => { add(w.a.x / ft, w.a.y / ft); add(w.b.x / ft, w.b.y / ft); });
  else if (s.layer) s.layer.items.forEach(it => { if (it.x != null) add(it.x, it.y); if (it.a) { add(it.a.x, it.a.y); add(it.b.x, it.b.y); } if (it.pts) it.pts.forEach(p => add(p[0], p[1])); });
  (s.grid && s.grid.xs || []).forEach(g => bx && add(g.x, bx.y0)); (s.grid && s.grid.ys || []).forEach(g => bx && add(bx.x0, g.y));
  if (bx) { const m = Math.max(40, (bx.x1 - bx.x0) * 0.12); bx = { x0: Math.max(0, bx.x0 - m), y0: Math.max(0, bx.y0 - m), x1: Math.min(s.W, bx.x1 + m), y1: Math.min(s.H, bx.y1 + m) }; const r = (bx.x1 - bx.x0) / (bx.y1 - bx.y0), want = 1.5; if (r < want) { const w = (bx.y1 - bx.y0) * want, c = (bx.x0 + bx.x1) / 2; bx.x0 = c - w / 2; bx.x1 = c + w / 2; } else { const h = (bx.x1 - bx.x0) / want, c = (bx.y0 + bx.y1) / 2; bx.y0 = c - h / 2; bx.y1 = c + h / 2; } }
  else bx = { x0: 0, y0: 0, x1: s.W, y1: s.H };
  S.view = bx;
  const Z = 1500 / (bx.x1 - bx.x0);
  cv.width = 1500; cv.height = Math.round((bx.y1 - bx.y0) * Z);
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  x.drawImage(S.img.c, bx.x0 * S.img.k, bx.y0 * S.img.k, (bx.x1 - bx.x0) * S.img.k, (bx.y1 - bx.y0) * S.img.k, 0, 0, cv.width, cv.height);
  x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 0, cv.width, cv.height);
  x.save(); x.translate(-bx.x0 * Z, -bx.y0 * Z);
  const K = Z, P = pt => [pt.x * K, pt.y * K];
  if (s.plan && ft) {
    const F = p => [p.x / ft * K, p.y / ft * K];
    s.plan.rooms.forEach((r, i) => { x.fillStyle = `hsla(${(i * 57) % 360},70%,55%,.18)`; x.beginPath(); r.points.forEach((p, j) => { const q = F(p); j ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.fill(); const c = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 }); const q = F(c); x.fillStyle = r.named ? '#0b3d91' : '#c000b0'; x.font = '600 13px Inter, sans-serif'; x.textAlign = 'center'; x.fillText((r.named ? r.name : '? ' + r.name) + ' · ' + Math.round(r.area) + ' SF', q[0], q[1] + 22); });
    s.plan.walls.forEach(w => { x.strokeStyle = w.conf < 0.7 ? '#ff00e0' : 'rgba(255,120,0,.85)'; x.lineWidth = Math.max(3, w.t / ft * K); x.beginPath(); x.moveTo(...F(w.a)); x.lineTo(...F(w.b)); x.stroke(); });
    s.plan.openings.forEach(o => { const w = s.plan.walls[o.wall]; if (!w) return; const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }; const a = { x: w.a.x + u.x * (o.c - o.width / 2), y: w.a.y + u.y * (o.c - o.width / 2) }, b = { x: w.a.x + u.x * (o.c + o.width / 2), y: w.a.y + u.y * (o.c + o.width / 2) }; x.strokeStyle = o.cased ? '#ff00e0' : o.type === 'window' ? '#008cff' : '#00b26b'; x.lineWidth = Math.max(4, w.t / ft * K + 2); x.beginPath(); x.moveTo(...F(a)); x.lineTo(...F(b)); x.stroke(); });
  }
  if (s.layer) { x.fillStyle = x.strokeStyle = DISC_COLOR[s.disc] || '#f0f'; x.lineWidth = 2.5; s.layer.items.forEach(it => { if (it.a) { x.beginPath(); x.moveTo(...P(it.a)); x.lineTo(...P(it.b)); x.stroke(); } else if (it.pts) { x.beginPath(); it.pts.forEach((p, j) => j ? x.lineTo(p[0] * K, p[1] * K) : x.moveTo(p[0] * K, p[1] * K)); x.closePath(); x.stroke(); } else if (it.x != null) { x.beginPath(); x.arc(it.x * K, it.y * K, 6, 0, Math.PI * 2); x.fill(); } }); }
  if (s.grid) { x.strokeStyle = '#d81b60'; x.lineWidth = 2; (s.grid.xs || []).forEach(g => { x.beginPath(); x.moveTo(g.x * K, 0); x.lineTo(g.x * K, cv.height); x.stroke(); }); (s.grid.ys || []).forEach(g => { x.beginPath(); x.moveTo(0, g.y * K); x.lineTo(cv.width, g.y * K); x.stroke(); }); }
  if (s.ceil) { x.fillStyle = '#7a00ff'; s.ceil.forEach(c => { x.beginPath(); x.arc(c.x * K, c.y * K, 7, 0, Math.PI * 2); x.fill(); }); }
  S.clicks.forEach(p => { x.strokeStyle = '#ff00e0'; x.lineWidth = 3; x.beginPath(); x.arc(p.x * K, p.y * K, 9, 0, Math.PI * 2); x.stroke(); });
  x.restore();
  // tools
  const LV = (S.set && S.set.levels) || [], isPlan = !!s.plan, lv = LV.find(l => l.sheet === s.number);   // a sheet opened while reading: no set yet
  $('#ps-tools').innerHTML = (isPlan ? `<button class="btn small${S.tool === 'del' ? ' on' : ''}" data-t="del">✂ Delete a wall (click it)</button><button class="btn small" data-t="join">⟷ Join gaps up to 18″</button>` : '') + `<button class="btn small${S.tool === 'scale' ? ' on' : ''}" data-t="scale">📏 Set the scale (click both ends of a dimension)</button>` + (LV.length && !(lv && lv.n === LV[0].n) ? `<button class="btn small${S.tool === 'align' ? ' on' : ''}" data-t="align">⊕ Line it up by two points</button>` : '') + `<span class="ps-badge" style="background:${DISC_COLOR[s.disc]}">${esc(DISC_NAME[s.disc])}</span><select id="ps-disc-set" title="Discipline">${DISCIPLINES.map(d => `<option value="${d[0]}"${d[0] === s.disc ? ' selected' : ''}>${esc(d[1])}</option>`).join('')}</select><select id="ps-kind-set" title="What it is (a floor plan is what the walls are built from)" aria-label="What it is">${Object.entries(KIND_NAME).map(([k, n]) => `<option value="${k}"${k === s.kind ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  $('#ps-tools').querySelectorAll('[data-t]').forEach(b => b.onclick = () => tool(S, b.dataset.t));
  $('#ps-disc-set').onchange = async e => { s.disc = e.target.value; s.idSure = true; await regeom(S, s); };
  // what the sheet is: the person says so (a floor plan named oddly, an MEP sheet read as a plan) — never guessed for them
  $('#ps-kind-set').onchange = async e => { s.kind = e.target.value; if (s.kind === 'plan' || s.kind === 'rcp') s.disc = 'A'; s.idSure = true; await regeom(S, s); };
  const sc = s.scale;
  $('#ps-vinfo').innerHTML = `${esc(s.number)} ${esc(s.title)} · ${esc(KIND_NAME[s.kind] || s.kind)} · ${sc ? (sc.ftPerPt ? `scale ${esc(sc.label)} (${sc.source === 'note' ? 'scale note' : sc.source === 'bar' ? 'scale bar' : sc.source === 'dims' ? 'measured from dimensions' : sc.source})${sc.dims && sc.dims.n ? ` · ${sc.dims.agree} of ${sc.dims.n} dimensions agree` : ''}${sc.mismatch ? ' · <b style="color:#ff00e0">dimensions disagree</b>' : ''}` : '<b style="color:#ff00e0">no scale</b>') : 'not a drawing we build from'}${s.alignBy ? ` · lined up by ${esc(s.alignBy)}` : ''}${S.tool ? ' · <b>' + esc({ del: 'click a wall to delete it', scale: 'click both ends of a known dimension', align: S.clicks.length < 2 ? `click two points on this sheet (${S.clicks.length}/2)` : 'now click the same two points on the first floor plan' }[S.tool] || '') + '</b>' : ''}`;
}
function tool(S, t) {
  const s = S.sel;
  if (t === 'join') { joinGaps(s, 1.5); rebuild(S); paintAll(S); return; }
  S.tool = S.tool === t ? '' : t; S.clicks = []; showSheet(S, s);
}
function joinGaps(s, gap) {
  const P = s.plan; if (!P) return;
  P.walls.forEach(w => ['a', 'b'].forEach(end => {
    const p = w[end], o = end === 'a' ? w.b : w.a, L = Math.hypot(p.x - o.x, p.y - o.y), u = { x: (p.x - o.x) / L, y: (p.y - o.y) / L };
    let best = null, bd = gap;
    P.walls.forEach(v => { if (v === w) return; const den = u.x * (v.b.y - v.a.y) - u.y * (v.b.x - v.a.x); if (Math.abs(den) < 1e-6) return; const t = ((v.a.x - p.x) * (v.b.y - v.a.y) - (v.a.y - p.y) * (v.b.x - v.a.x)) / den, s2 = ((v.a.x - p.x) * u.y - (v.a.y - p.y) * u.x) / den; if (t > 0.01 && t < bd && s2 >= -0.05 && s2 <= 1.05) { bd = t; best = { x: p.x + u.x * t, y: p.y + u.y * t }; } });
    if (best) w[end] = best;
  }));
  const fr = findRooms(P.walls); const old = P.rooms; P.rooms = fr.rooms.map(r => { const m = old.find(o => o.named && inside(o.labelAt || centroid(o.points), r.points)); return m ? { ...r, name: m.name, named: true, no: m.no, labelAt: m.labelAt } : { ...r, name: 'Room', named: false }; });
}
const centroid = pts => pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
function inside(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }
async function onCanvasClick(S, e) {
  const s = S.sel; if (!s || !S.tool || !S.img) return;
  const cv = e.currentTarget, r = cv.getBoundingClientRect(), V = S.view, Z = cv.width / (V.x1 - V.x0);
  const pt = { x: V.x0 + (e.clientX - r.left) * cv.width / r.width / Z, y: V.y0 + (e.clientY - r.top) * cv.height / r.height / Z };
  if (S.tool === 'del' && s.plan) {
    const ft = s.scale.ftPerPt, p = { x: pt.x * ft, y: pt.y * ft };
    let bi = -1, bd = 1.2; s.plan.walls.forEach((w, i) => { const d = segDist(p, w); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) { s.plan.walls.splice(bi, 1); s.plan.openings = s.plan.openings.filter(o => o.wall !== bi).map(o => ({ ...o, wall: o.wall > bi ? o.wall - 1 : o.wall })); const fr = findRooms(s.plan.walls); const old = s.plan.rooms; s.plan.rooms = fr.rooms.map(r => { const m = old.find(o => o.named && inside(o.labelAt || centroid(o.points), r.points)); return m ? { ...r, name: m.name, named: true, no: m.no, labelAt: m.labelAt } : { ...r, name: 'Room', named: false }; }); rebuild(S); paintAll(S); }
    return;
  }
  if (S.tool === 'scale') {
    S.clicks.push(pt); if (S.clicks.length < 2) return showSheet(S, s);
    const [a, b] = S.clicks, d = Math.hypot(b.x - a.x, b.y - a.y); S.clicks = []; S.tool = '';
    showSheet(S, s); askLength(S, s, d);   // asked right here, not in a pop-up
    return;
  }
  if (S.tool === 'align') {
    S.clicks.push(pt);
    if (S.clicks.length === 2) { S.alignFrom = { s, pts: S.clicks.slice() }; const base = S.sheets.find(x => x.number === S.set.levels[0].sheet); S.sel = base; S.clicks = []; paintList(S); await showSheet(S, base); $('#ps-vinfo').innerHTML += ' · <b>now click the same two points here</b>'; return; }
    if (S.alignFrom && S.alignFrom.s !== s && S.clicks.length === 2) {
      const [p1, p2] = S.alignFrom.pts, base = s, q1 = xf(base.m, S.clicks[0].x, S.clicks[0].y), q2 = xf(base.m, S.clicks[1].x, S.clicks[1].y);
      const a = alignByPoints(p1, q1, p2, q2); if (a) S.alignFrom.s.mAnswer = a.m;
      S.sel = S.alignFrom.s; S.alignFrom = null; S.tool = ''; S.clicks = []; rebuild(S); paintAll(S); return;
    }
    showSheet(S, s);
  }
}
function askLength(S, s, d) {
  const box = $('#ps-ask'); if (!box) return;
  box.hidden = false;
  box.innerHTML = `<label for="ps-len">How long is the dimension you clicked on ${sheetName(s)}?</label><input id="ps-len" placeholder="12'-6&quot;" autocomplete="off"><button class="btn small primary" id="ps-len-ok">Set the scale</button><button class="btn small" id="ps-len-no">Cancel</button><span class="bad" id="ps-len-bad"></span>`;
  const inp = $('#ps-len'), close = () => { box.hidden = true; box.innerHTML = ''; };
  const go = async () => {
    const f = parseFtIn(inp.value || '');
    if (!(f > 0)) { $('#ps-len-bad').textContent = 'Type a length like 12\'-6" or 24.'; inp.focus(); return; }
    if (!(d > 2)) { $('#ps-len-bad').textContent = 'The two clicks were on the same spot — press 📏 Set the scale and click both ends again.'; return; }
    close(); s.scaleOverride = f / d; await reread(S, s); if (S.closed) return; rebuild(S); paintAll(S);
  };
  $('#ps-len-ok').onclick = go; $('#ps-len-no').onclick = close;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
}
function segDist(p, w) { const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p.x - w.a.x) * dx + (p.y - w.a.y) * dy) / L2)); return Math.hypot(p.x - w.a.x - dx * t, p.y - w.a.y - dy * t); }

// ---------------------------------------------------------------- build
const meta = s => ({ number: s.number, title: s.title, disc: s.disc, kind: s.kind, level: s.level, page: s.i, hash: s.hash, upload: s.upload, scale: s.scale && s.scale.ftPerPt ? s.scale.label : '' });
async function build(S) {
  const app = S.app, set = S.set, target = $('#ps-target').value, make3d = $('#ps-3d').checked;
  const cat = app.catalog, find = id => cat.find(p => p.id === id), pick = (...ids) => ids.map(find).find(Boolean) || null;
  const prods = { door: pick('dr-int-6p'), extDoor: pick('dr-ext-steel'), window: pick('wn-sh-3050'), garage: pick('dr-garage-16'), cased: pick('op-cased', 'dr-int-6p') };
  const old = app.project.planLayers;
  const discs = [...new Set(S.sheets.map(s => s.disc))];
  const archArrives = set.levels.length > 0;
  // replacing this job's floors: no pop-up — the toast after the build has ↶ Undo (one step puts the old levels back)
  const replacing = target === 'level' && archArrives && app.project.levels.some(l => l.walls.length);
  const skipped = notForWalls(S).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  if (target === 'new') {
    const p = fromTemplate('blank', cat);
    p.name = S.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 60) || 'Plan set';
    const commercial = !!set.grid || S.sheets.some(s => ['M', 'E', 'P', 'FP', 'C'].includes(s.disc)) || set.levels.some(L => L.plan.rooms.some(r => /suite|lobby|tenant|office|conference|corridor|restroom|\bmen\b|women/i.test(r.name)));
    const resi = set.levels.some(L => L.plan.rooms.some(r => /bed|kitchen|living|family/i.test(r.name)));
    if (commercial && !resi) p.type = 'commercial-new';
    if (app.carryTie) app.carryTie(p);   // tied to the CRM job the open plan is tied to
    app.open(p, true);
  }
  const P = app.project;
  const PL = P.planLayers = target === 'add' && old ? old : { on: {}, levelMap: {}, sheets: [], uploads: [], archive: [] };
  PL.on = PL.on || {};
  // a revised upload: the disciplines it brings replace their older sheets (kept in the archive) and we say what changed
  let changes = null;
  if (target === 'add' && old) {
    const oldOf = d => (PL.sheets || []).filter(s => s.disc === d);
    changes = {};
    discs.forEach(d => {
      const o = oldOf(d); if (!o.length) return;
      changes[d] = R.diffSheets(o, S.sheets.filter(s => s.disc === d));
      PL.archive.push({ at: new Date().toISOString(), disc: d, upload: o[0].upload, sheets: o, layer: PL[d] ? JSON.parse(JSON.stringify(PL[d])) : null, replacedBy: S.name, changes: changes[d] });
      PL.sheets = PL.sheets.filter(s => s.disc !== d);
    });
  } else if (target !== 'add') PL.sheets = [];
  PL.sheets.push(...S.sheets.map(meta));
  PL.uploads.push({ name: S.name, at: new Date().toISOString(), sheets: S.sheets.length, disciplines: discs, fingerprint: S.fp, stats: S.stats });
  PL.fingerprint = S.fp;
  // ---- the architectural levels
  let res = { walls: 0, doors: 0, windows: 0, rooms: 0, area: 0 }, made = [];
  if (archArrives) {
    P.roofs = [];
    const levels = set.levels.map((Ls, n) => {
      const L = n === 0 ? P.levels[0] : newLevel(Ls.name, Ls.height, 0);
      if (n === 0) { P.levels = [L]; L.walls = []; L.openings = []; L.rooms = []; L.items = []; delete L.underlay; } else P.levels.push(L);
      L.name = Ls.name; L.height = Math.round(Ls.height * 12) / 12; L.heightSrc = Ls.heightSrc;
      L.planSrc = { sheet: Ls.sheet, ftPerPt: Ls.scale.ftPerPt, page: Ls.page };
      if (Ls.wallsRead) L.wallsRead = { sure: Ls.wallsRead.sure, sheet: Ls.sheet, why: Ls.wallsRead.why };   /* patch WALLSTOP */
      const plan = { ...Ls.plan, walls: Ls.plan.walls.filter(w => !w.deleted) };
      if (plan.walls.length !== Ls.plan.walls.length) { const map = new Map(); Ls.plan.walls.forEach((w, i) => { if (!w.deleted) map.set(i, map.size); }); plan.openings = Ls.plan.openings.filter(o => map.has(o.wall)).map(o => ({ ...o, wall: map.get(o.wall) })); }
      plan.openings = plan.openings.map(o => ({ ...o, type: o.type === 'window' ? 'window' : 'door' }));
      const r = applyImport(L, plan, P.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, prods, { height: 0 });
      Object.keys(res).forEach(k => { res[k] += r[k]; });
      // ceilings from the RCP, demising walls
      L.rooms.forEach((rm, i) => { const src = plan.rooms[i]; if (src && src.ceiling) { rm.height = Math.round(src.ceiling.height * 12) / 12; rm.plan = { ...(rm.plan || {}), height: rm.height }; const pr = /GYP|GWB|DRYWALL/.test(src.ceiling.type) ? null : matchProduct(src.ceiling.type, 'ceiling', cat); if (pr) rm.plan.ceiling = pr.id; else if (/GYP|GWB|DRYWALL/.test(src.ceiling.type)) rm.plan.gypCeiling = true; rm.ceilingSrc = src.ceiling.sheet; } if (src && src.no) rm.number = src.no; });
      L.walls.forEach((w, i) => { const src = plan.walls[i]; if (src && src.demising) { w.demising = true; w.note = 'Demising wall (from plans)'; } });
      if (Ls.heightSrc && /standard/.test(Ls.heightSrc)) { const q = set.questions.find(q => q.kind === 'height' && q.key === 'L' + Ls.n); if (q) L.planQ = { height: q.id }; }
      PL.levelMap[Ls.n] = L.id;
      return { L, Ls };
    });
    restack(P);
    // what the plans say (schedules, notes) over the build standards
    levels.forEach(({ L, Ls }) => {
      const sheet = S.sheets.find(s => s.number === Ls.sheet), m = Ls.m;
      const labels = sheet ? sheet.texts.map(t => ({ ...xf(m, t.cx ?? t.x, t.cy ?? t.y), text: t.text })) : [];
      const r = applyPlanSpec(P, L, set.spec, cat, labels); made.push(...r.made);
    });
    applyStandards(P, cat, app.standards ? app.standards() : null, { only: 'new', levels: P.levels, settings: target === 'new' });
    P.levels.forEach(L => L.rooms.forEach(r => { if (r.plan && r.plan.gypCeiling) { r.ceilingId = ''; if (r.std) delete r.std.ceiling; } }));   // the RCP says a drywall ceiling: no tile grid
    // finishes / doors from schedules that name no product: unverified until the spec question is answered
    const qFin = set.questions.find(q => q.kind === 'spec' && q.key === 'finish' && q.answer == null), qDoor = set.questions.find(q => q.kind === 'spec' && q.key === 'door' && q.answer == null), qWin = set.questions.find(q => q.kind === 'spec' && q.key === 'window' && q.answer == null);
    P.levels.forEach(L => {
      L.rooms.forEach(r => { if (qFin && r.plan && (r.plan.floor || r.plan.wall || r.plan.base)) r.unverified = [...new Set([...(r.unverified || []), qFin.id])]; });
      L.openings.forEach(o => { const q = o.type === 'window' ? qWin : qDoor; if (q && o.plan && o.plan.product) o.unverified = [...new Set([...(o.unverified || []), q.id])]; });
    });
    const top = P.levels[P.levels.length - 1];
    const rf = autoRoof(P, top, { ...app.roofDefaults(), ...(P.type && /^commercial/.test(P.type) ? { style: 'flat' } : {}) }); void rf; P.roofs.forEach(r => { r.fromWalls = true; });
    app.level = P.levels[0];
  }
  // ---- the layers
  // this upload's disciplines replace their layers; a layer it only touches (the grid on S) is merged, not wiped
  Object.entries(set.layers).forEach(([d, L]) => { if (discs.includes(d) || !PL[d] || !(PL[d].items || []).length) PL[d] = PL[d] && !discs.includes(d) ? { ...PL[d], grid: PL[d].grid || L.grid } : L; else if (L.grid && !PL[d].grid) PL[d].grid = L.grid; if (PL.on[d] == null) PL.on[d] = true; });
  if (PL.on.A == null) PL.on.A = true;
  if (set.grid) PL.frame = { grid: set.grid, baseBox: set.baseBox };
  else if (set.baseBox) PL.frame = { grid: null, baseBox: set.baseBox };
  // ---- the questions (answers kept)
  const keep = new Map((P.planQuestions || []).map(q => [q.id, q]));
  const fresh = new Set(set.questions.map(q => q.id));
  const kept = target === 'add' ? (P.planQuestions || []).filter(q => !fresh.has(q.id) && !(archArrives && q.sheet && S.sheets.some(s => s.number && String(q.sheet).includes(s.number)))) : [];
  P.planQuestions = kept.concat(set.questions.map(q => { const k = keep.get(q.id); const out = { ...q }; delete out.affects; if (k && k.answer != null && out.answer == null) Object.assign(out, { answer: k.answer, by: k.by, at: k.at }); if (out.answer != null && !out.by) { out.by = (app.who && app.who()) || 'this computer'; out.at = new Date().toISOString(); } return out; }));
  if (made.length && app.saveCat) app.saveCat();
  app.closeModal();
  app.commit(`Plan set read: ${set.levels.length} level${set.levels.length === 1 ? '' : 's'}, ${res.walls} walls, ${res.doors} doors, ${res.windows} windows, ${res.rooms} rooms`);
  app.plan.fit();
  const open = openQuestions(P).length;
  const ch = changes ? Object.entries(changes).map(([d, c]) => `${DISC_NAME[d]}: ${c.added.length} added, ${c.changed.length} changed, ${c.removed.length} removed${c.changed.length ? ' (' + c.changed.join(', ') + ')' : ''}`).join('; ') : '';
  app.lastPlanSetChanges = changes;
  const from = set.levels.length ? ` Walls from ${set.levels.map(L => L.sheet).join(', ')}.` : '';
  app.toast(`Plan set built: ${set.levels.length} level${set.levels.length === 1 ? '' : 's'}, ${res.rooms} rooms, ${Math.round(res.area).toLocaleString()} SF${Object.keys(set.layers).length ? ', layers ' + Object.keys(set.layers).join(' ') : ''}.${from}${skipped ? ' ' + skipped : ''}${ch ? ' Revision: ' + ch + '. The older sheets are kept.' : ''}${open ? ` ❓ ${open} question${open > 1 ? 's' : ''} to answer (❓ Questions) — a To-Do and a notice go to the job's estimator and PM.` : ''}${replacing ? ' This job’s old levels were replaced.' : ''}`, 12000, replacing ? { label: '↶ Undo', run: () => app.doUndo() } : undefined);
  if (open) notifyQuestions(app).catch(() => {});
  // the 3D after the plan has been fitted on screen (a new job fits on the next frame)
  if (make3d && archArrives) requestAnimationFrame(() => requestAnimationFrame(() => { app.plan.fit(); app.make3D(); }));
}
export { LAYER_NAME, KIND_LABEL };
