/* patch PLANMEASURE (owner 12/14: "Make sure they can measure on my bid portal with scales etc." · "up to 1/8 of 1 foot")
   📐 Open & measure — the plan viewer + takeoff tools for subs and bidders (bids.grayco-cs.com, the portal's plan view through the
   bid site's measure link, and GrayCo staff read-only on a sub's bid). A plain script, no build: window.GCPlanMeasure.open(opts).
     · PDF sheets with pdf.js (PlanBuilder's own copy, /planbuilder/vendor/pdfjs, 4.10.38; cdnjs 4.10.38 only if that fails) or a picture.
       Sheet list with thumbnails, zoom / pan (mouse wheel, drag, pinch on a phone or tablet), rotate.
     · Scale per sheet, kept in the person's own saved takeoff: the architectural set (1/16"=1' … 3"=1'), engineering 1"=10' … 1"=100',
       custom, the scale note read from the sheet's title block (suggested — the person confirms), or two clicks on a known dimension.
     · Tools: Linear (polyline) · Wall (length × height) · Perimeter · Area (polygon, cut-outs / deducts) · Roof (area × pitch factor) ·
       Count · Note. Running totals per tool, feet-inches to 1/8", sq ft and squares, labels on the sheet, undo / redo, delete,
       a color, a name and notes on each one. Export CSV and a PDF summary.
     · Saved through opts.save (the bid site: subportal.js action 'takeoffs' — per person + job + plan file; another sub never sees it).
       Saves 0.8 s after a change; a failed save waits for the next change or a tap on "retry" (no timers calling the server).
   No popups (alert / confirm / prompt): everything is typed into the side panel.
   patch PREVIEWFIX: opts.mode 'view' — the plain plan viewer 📄 Open uses on a phone (no PDF viewer in Android Chrome): no tools, no
   panel; ✕ Close · sheets · ‹ n/N › · ⟳ · ⬇ Download (opts.onDownload) · 📐 Measure (opts.onMeasure). On a phone (or ≤ 4 GB memory) only
   the sheet on screen is drawn, at most ~5 megapixels until they zoom in; a big PDF is read by ranges (no whole-file fetch).
   patch PLANTAKEOFF (owner 12/15: "measurement and keeps notes for their own takeoffs … download their plans with their takeoff notes or
   without" · "subs can edit measure and keep their own takeoffs of their materials … make a material list / notes" · "download their own
   notes separately too"):
     · 🖍 Highlight (two taps → a marked box with a note) · drag a selected measurement's point (or the whole thing) to move it
     · 📋 My material list: rows of item / qty / unit / waste % / notes, "Add to my material list" on a measurement (length → LF, area →
       SF, count → EA), free job notes — the sub's own numbers, saved with their takeoff (server: collection matlists, theirs only)
     · ✏️ Mark up (patch PLANMARK, owner 12/23: "people on bid portal should be able to edit, measure download from portal and bid site"):
       pen · highlighter · text · arrow · box · cloud · erase, six colors, undo / redo — drawn on top, the plan file itself never changes.
       One finger (or the mouse) draws, two fingers move and zoom. Saved in the same takeoff, so only that sub and GrayCo see them.
     · ⬇ Downloads: the clean plans · the plans with my notes (pdf-lib, our /vendor copy: every markup and measurement drawn onto the
       sheets + the summary and the material list at the back) · my notes only (PDF / CSV, no sheets) · my material list (PDF / CSV). */
(function () {
  'use strict';
  if (window.GCPlanMeasure) return;
  var C = function () { return window.GCPMCore; };
  var LOWMEM = (function () { try { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4); } catch (e) { return false; } })();
  var PDFJS_VER = '4.10.38', PDFJS_BASE = '/planbuilder/vendor/pdfjs/', PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/';
  var COLORS = ['#2563EB', '#059669', '#DC2626', '#7C3AED', '#D97706', '#0891B2', '#DB2777', '#4B5563', '#FACC15'];
  var DEFCOL = { line: '#2563EB', wall: '#7C3AED', perimeter: '#0891B2', area: '#059669', rect: '#059669', count: '#DC2626', note: '#A16207', highlight: '#FACC15' };
  var TOOLS = [['pan', '✋'], ['line', '📏'], ['wall', '🧱'], ['perimeter', '⭕'], ['area', '⬡'], ['roof', '🏠'], ['count', '⊕'], ['note', '📝'], ['highlight', '🖍'], ['scale', '📐']];
  /* patch PLANMARK: the marking tools (their own row; 📐 Measure / ✏️ Mark up switches the row) */
  var MARKS = [['pan', '✋'], ['pen', '✏️'], ['marker', '🖍'], ['text', '🔤'], ['arrow', '↗'], ['box', '▭'], ['cloud', '☁'], ['erase', '🧽']];
  var MARKCOL = ['#DC2626', '#2563EB', '#059669', '#EA580C', '#111827', '#FACC15'];
  /* patch PLANMARK: a tool tapped right after a line was drawn — some phones drop the click then, so the finger lifting counts as the tap (once) */
  var tapAt0 = 0;
  function press(fn) { return { pointerup: function (e) { if (e.pointerType !== 'touch') return; tapAt0 = Date.now(); fn(); }, click: function () { if (Date.now() - tapAt0 < 700) { tapAt0 = 0; return; } fn(); } }; }
  var isMarkTool = function (k) { return /^(pen|marker|text|arrow|box|cloud|erase)$/.test(k); };
  var UNITS = ['LF', 'SF', 'SY', 'SQ', 'CY', 'EA', 'BOX', 'ROLL', 'GAL', 'BAG', 'SHEET', 'PC', 'LB', 'TON', 'HR', 'LS'];
  var PDFLIB = ['/vendor/pdf-lib-1.17.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'], pdfLibP = null;
  function loadPdfLib() {   /* patch PLANTAKEOFF: our own copy first (the same one plansplit.js uses) */
    if (window.PDFLib && window.PDFLib.PDFDocument) return Promise.resolve(window.PDFLib);
    if (pdfLibP) return pdfLibP;
    var one = function (src) { return new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = src; sc.onload = function () { window.PDFLib && window.PDFLib.PDFDocument ? res(window.PDFLib) : rej(new Error('pdf-lib')); }; sc.onerror = function () { rej(new Error('load ' + src)); }; document.head.appendChild(sc); }); };
    pdfLibP = one(PDFLIB[0]).catch(function () { return one(PDFLIB[1]); }); pdfLibP.catch(function () { pdfLibP = null; });
    return pdfLibP;
  }
  var L = {
    en: { close: 'Close', pan: 'Pan', line: 'Linear', wall: 'Wall', perimeter: 'Perimeter', area: 'Area', roof: 'Roof', count: 'Count', note: 'Note', scale: 'Scale',
      sheets: 'Sheets', sheet: 'Sheet', totals: 'Totals', noScale: '⚠ Set scale', scaleOf: 'Scale', loading: 'Loading plan…', loadErr: 'This plan could not be opened.',
      saved: 'Saved ✓', saving: 'Saving…', saveErr: 'Not saved — tap to retry', readOnly: 'Read-only',
      found: 'Scale found on this sheet:', use: '✓ Use it', other: 'Choose another', pickScale: 'Pick the sheet scale', arch: 'Architectural', eng: 'Engineering', custom: 'Custom',
      customHint: 'Paper inches = real feet', setIt: 'Set scale', calib: 'Measure a known length', calibHint: 'Click both ends of a dimension you know (a wall with a number on it).',
      calib2: 'Now click the other end.', realLen: 'Real length (e.g. 100\' or 12\' 4 3/8")', allSheets: 'Also use on sheets with no scale yet', current: 'This sheet:',
      tapLine: 'Click each point; ✓ Finish (or double-click / Enter).', tapArea: 'Click each corner; click the first point or ✓ Finish to close.', tapCount: 'Click each item to count it.',
      tapNote: 'Click where the note goes.', tapDeduct: 'Draw the cut-out inside the area, then ✓ Finish.', finish: '✓ Finish', back: '↶ Point', cancel: '✕ Cancel', doneCount: '✓ Done counting',
      name: 'Name (groups the totals)', notes: 'Notes', color: 'Color', height: 'Height (ft) — enter value', pitch: 'Roof pitch (e.g. 6/12) — enter value', factor: 'Pitch factor',
      deduct: '− Add cut-out / deduct', deducts: 'Cut-outs', gross: 'Gross', net: 'Net', del: '🗑 Delete', done: 'Done', none: 'Nothing measured yet. Pick a tool below.',
      csv: '⬇ CSV', pdf: '⬇ PDF summary', byTool: 'Running totals', byName: 'By name', items: 'Every measurement', ortho: '⊾ 90°', undo: 'Undo', redo: 'Redo',
      dl: '⬇ Download', measure: '📐 Measure', rotate: 'Rotate', fit: 'Fit', squares: 'squares', setFirst: 'Set this sheet\'s scale first (📐 Scale).', ea: 'EA', wallSf: 'wall', sloped: 'sloped', plan: 'plan',
      highlight: 'Highlight', tapHighlight: 'Tap one corner, then the opposite corner.', text: 'Text', list: 'My material list', listBtn: '📋 List',
      item: 'Item / material', qty: 'Qty', unit: 'Unit', waste: 'Waste %', withWaste: 'with waste', addRow: '+ Add a row', jobNotes: 'My notes for this job', toList: '📋 Add to my material list', onList: '📋 Update on my material list',
      added: 'Added to your material list', from: 'from', noRows: 'Nothing on your list yet. Add a row, or open a measurement and tap "Add to my material list".',
      dls: 'Downloads', dlBtn: '⬇', dlPlans: '⬇ Plans (no marks)', dlMarked: '⬇ Download with my marks (PDF)', dlNotes: '⬇ My notes only (PDF)', dlNotesCsv: '⬇ My notes only (CSV)', dlList: '⬇ My material list (PDF)', dlListCsv: '⬇ My material list (CSV)',
      making: 'Making your PDF…', madeErr: 'The PDF could not be made on this device. Try a computer, or download the plans and your notes separately.', moveHint: 'Drag a point (or the shape) to move it.',
      fromSheet: 'from the sheet', calibrated: 'calibrated', picked: 'picked', okScale: '✓ OK', severalScales: 'This sheet shows several scales — tap the one for the drawing you measure:',
      nts: '⚠ This sheet says NOT TO SCALE. Measure a known dimension first.', noneFound: '⚠ No scale found on this sheet. Pick its scale or measure a known dimension first.',
      resized: 'is not a standard plan sheet size — the PDF may have been resized, so the printed scale may be off. Check it against a known dimension.', check: '📏 Check with a known dimension', usedScale: 'Measured at',
      modeMeasure: '📐 Measure', modeMark: '✏️ Mark up', movePlan: 'Move', pen: 'Pen', marker: 'Highlighter', arrow: 'Arrow', box: 'Box', cloud: 'Cloud', erase: 'Erase',
      tapDraw: 'Draw on the plan. Two fingers move and zoom.', tapDrag: 'Press and drag to draw it.', tapText: 'Tap where the words go.', tapErase: 'Tap a mark, or rub over it, to take it off.', dragIt: 'Press and drag, do not just tap.',
      smaller: 'A−', bigger: 'A+', dlTheirs: '⬇ Download with these marks (PDF)', pngMade: 'The PDF could not be marked, so this sheet was saved as a picture with your marks.' },
    es: { close: 'Cerrar', pan: 'Mover', line: 'Lineal', wall: 'Muro', perimeter: 'Perímetro', area: 'Área', roof: 'Techo', count: 'Contar', note: 'Nota', scale: 'Escala',
      sheets: 'Hojas', sheet: 'Hoja', totals: 'Totales', noScale: '⚠ Ponga escala', scaleOf: 'Escala', loading: 'Cargando plano…', loadErr: 'No se pudo abrir este plano.',
      saved: 'Guardado ✓', saving: 'Guardando…', saveErr: 'No guardado — toque para reintentar', readOnly: 'Solo lectura',
      found: 'Escala encontrada en la hoja:', use: '✓ Usarla', other: 'Escoger otra', pickScale: 'Escoja la escala de la hoja', arch: 'Arquitectónica', eng: 'Ingeniería', custom: 'Otra',
      customHint: 'Pulgadas en papel = pies reales', setIt: 'Poner escala', calib: 'Medir un largo conocido', calibHint: 'Haga clic en los dos extremos de una medida que conoce.',
      calib2: 'Ahora el otro extremo.', realLen: 'Largo real (ej. 100\' o 12\' 4 3/8")', allSheets: 'Usar también en hojas sin escala', current: 'Esta hoja:',
      tapLine: 'Clic en cada punto; ✓ Terminar (o doble clic / Enter).', tapArea: 'Clic en cada esquina; clic en el primer punto o ✓ Terminar.', tapCount: 'Clic en cada pieza para contarla.',
      tapNote: 'Clic donde va la nota.', tapDeduct: 'Dibuje el recorte dentro del área y ✓ Terminar.', finish: '✓ Terminar', back: '↶ Punto', cancel: '✕ Cancelar', doneCount: '✓ Terminar conteo',
      name: 'Nombre (agrupa los totales)', notes: 'Notas', color: 'Color', height: 'Altura (pies) — ponga el valor', pitch: 'Pendiente (ej. 6/12) — ponga el valor', factor: 'Factor de pendiente',
      deduct: '− Agregar recorte', deducts: 'Recortes', gross: 'Bruto', net: 'Neto', del: '🗑 Borrar', done: 'Listo', none: 'Nada medido todavía. Escoja una herramienta abajo.',
      csv: '⬇ CSV', pdf: '⬇ Resumen PDF', byTool: 'Totales', byName: 'Por nombre', items: 'Todas las mediciones', ortho: '⊾ 90°', undo: 'Deshacer', redo: 'Rehacer',
      dl: '⬇ Descargar', measure: '📐 Medir', rotate: 'Girar', fit: 'Ajustar', squares: 'cuadros', setFirst: 'Ponga primero la escala de esta hoja (📐 Escala).', ea: 'EA', wallSf: 'muro', sloped: 'inclinado', plan: 'plano',
      highlight: 'Resaltar', tapHighlight: 'Toque una esquina y luego la esquina opuesta.', text: 'Texto', list: 'Mi lista de materiales', listBtn: '📋 Lista',
      item: 'Artículo / material', qty: 'Cant.', unit: 'Unidad', waste: 'Desperdicio %', withWaste: 'con desperdicio', addRow: '+ Agregar fila', jobNotes: 'Mis notas de este trabajo', toList: '📋 Agregar a mi lista de materiales', onList: '📋 Actualizar en mi lista',
      added: 'Agregado a su lista de materiales', from: 'de', noRows: 'Su lista está vacía. Agregue una fila, o abra una medición y toque "Agregar a mi lista de materiales".',
      dls: 'Descargas', dlBtn: '⬇', dlPlans: '⬇ Planos (sin marcas)', dlMarked: '⬇ Descargar con mis marcas (PDF)', dlNotes: '⬇ Solo mis notas (PDF)', dlNotesCsv: '⬇ Solo mis notas (CSV)', dlList: '⬇ Mi lista de materiales (PDF)', dlListCsv: '⬇ Mi lista de materiales (CSV)',
      making: 'Haciendo su PDF…', madeErr: 'No se pudo hacer el PDF en este equipo. Intente en una computadora, o descargue los planos y sus notas por separado.', moveHint: 'Arrastre un punto (o la figura) para moverlo.',
      fromSheet: 'de la hoja', calibrated: 'calibrada', picked: 'escogida', okScale: '✓ OK', severalScales: 'Esta hoja tiene varias escalas — toque la del dibujo que va a medir:',
      nts: '⚠ Esta hoja dice SIN ESCALA (NTS). Mida primero una medida conocida.', noneFound: '⚠ No se encontró escala en esta hoja. Escoja la escala o mida una medida conocida primero.',
      resized: 'no es un tamaño de hoja estándar — el PDF pudo ser reducido o ampliado y la escala impresa puede no ser exacta. Revísela con una medida conocida.', check: '📏 Revisar con una medida conocida', usedScale: 'Medido a',
      modeMeasure: '📐 Medir', modeMark: '✏️ Marcar', movePlan: 'Mover', pen: 'Lápiz', marker: 'Marcador', arrow: 'Flecha', box: 'Cuadro', cloud: 'Nube', erase: 'Borrador',
      tapDraw: 'Dibuje sobre el plano. Con dos dedos se mueve y se acerca.', tapDrag: 'Presione y arrastre para dibujar.', tapText: 'Toque donde va el texto.', tapErase: 'Toque una marca, o pase el dedo, para quitarla.', dragIt: 'Presione y arrastre; no solo toque.',
      smaller: 'A−', bigger: 'A+', dlTheirs: '⬇ Descargar con estas marcas (PDF)', pngMade: 'No se pudo marcar el PDF; esta hoja se guardó como imagen con sus marcas.' }
  };
  var CSS = '' +
    '.gcpm{position:fixed;inset:0;z-index:3000;background:#fff;display:flex;flex-direction:column;font:14px Inter,system-ui,-apple-system,sans-serif;color:#0F172A;-webkit-text-size-adjust:100%}' +
    '.gcpm *{box-sizing:border-box}.gcpm button{font:inherit;cursor:pointer;touch-action:manipulation}' +
    '.gcpm-top{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid #E2E8F0;flex-wrap:wrap;background:#fff}' +
    '.gcpm-b{border:1px solid #CBD5E1;background:#fff;color:#0F172A;border-radius:8px;padding:6px 10px;min-height:38px;font-weight:600;white-space:nowrap}' +
    '.gcpm-b:disabled{opacity:.4;cursor:default}.gcpm-b.on{background:#0F172A;color:#fff;border-color:#0F172A}.gcpm-b.gold{background:#FFF7E0;border-color:#D4A017}' +
    '.gcpm-b.pri{background:#D4A017;border-color:#D4A017;color:#0F172A}.gcpm-b.red{color:#B91C1C}' +
    '.gcpm-ttl{flex:1;min-width:120px;overflow:hidden}.gcpm-ttl b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gcpm-ttl span{font-size:12px;color:#64748B}' +
    '.gcpm-mid{flex:1;display:flex;min-height:0;position:relative}' +
    '.gcpm-side{width:170px;border-right:1px solid #E2E8F0;overflow:auto;background:#F8FAFC;flex:none}.gcpm-side.hide{display:none}' +
    '.gcpm-th{display:block;width:100%;border:0;border-bottom:1px solid #E2E8F0;background:none;padding:8px;text-align:left}.gcpm-th.on{background:#FEF3C7}' +
    '.gcpm-th canvas{display:block;width:100%;background:#fff;border:1px solid #E2E8F0;margin-bottom:4px}.gcpm-th small{color:#64748B;display:block}' +
    '.gcpm-vp{flex:1;position:relative;overflow:hidden;background:#E2E8F0;touch-action:none;user-select:none;-webkit-user-select:none}' +
    '.gcpm-stage{position:absolute;left:0;top:0;transform-origin:0 0;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18)}.gcpm-stage canvas{display:block;width:100%;height:100%}' +
    '.gcpm-svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}' +
    '.gcpm-hint{position:absolute;left:8px;top:8px;right:8px;background:rgba(255,255,255,.96);border:1px solid #CBD5E1;border-radius:8px;padding:6px 10px;font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap}' +
    '.gcpm-sug{position:absolute;left:8px;bottom:8px;right:8px;background:#FFF7E0;border:2px solid #D4A017;border-radius:10px;padding:8px 10px;font-weight:600;display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
    '.gcpm-panel{width:330px;border-left:1px solid #E2E8F0;overflow:auto;padding:10px;flex:none;background:#fff}' +
    '.gcpm-panel h4{margin:10px 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.03em;color:#475569}.gcpm-panel h4:first-child{margin-top:0}' +
    '.gcpm-in{width:100%;border:1px solid #CBD5E1;border-radius:8px;padding:9px 10px;font-size:16px;background:#fff;color:#0F172A;margin:3px 0}' +
    '.gcpm-row{display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid #F1F5F9}.gcpm-row .g{flex:1;min-width:0}' +
    '.gcpm-big{font-size:18px;font-weight:800;margin:4px 0 8px}.gcpm-sw{width:28px;height:28px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #CBD5E1;padding:0}.gcpm-sw.on{box-shadow:0 0 0 3px #0F172A}' +
    '.gcpm-tot{display:grid;grid-template-columns:1fr 1fr;gap:6px}.gcpm-tot div{border:1px solid #E2E8F0;border-radius:8px;padding:6px 8px;background:#F8FAFC}.gcpm-tot b{display:block;font-size:15px}' +
    '.gcpm-tools{display:flex;gap:6px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));border-top:1px solid #E2E8F0;overflow-x:auto;background:#fff}' +
    '.gcpm-chips{display:flex;gap:6px;flex-wrap:wrap}.gcpm-zoom{position:absolute;right:8px;top:52px;display:flex;flex-direction:column;gap:6px}' +
    '.gcpm-zoom .gcpm-b{width:42px;padding:0}.gcpm-mute{color:#64748B;font-size:12px}.gcpm-err{padding:30px;text-align:center;color:#B91C1C;font-weight:700}' +
    '@media (max-width:820px){.gcpm-side{position:absolute;left:0;top:0;bottom:0;z-index:5;box-shadow:2px 0 10px rgba(0,0,0,.15)}' +
    '.gcpm-mid{flex-direction:column}.gcpm-panel{width:auto;max-height:42vh;border-left:0;border-top:1px solid #E2E8F0}.gcpm-panel.min{display:none}.gcpm-top .gcpm-hm{display:none}.gcpm-tools .gcpm-b{min-height:46px;padding:6px 12px}' +
    '.gcpm-tools[data-pm-row="mark"]{flex-wrap:wrap;overflow:visible}.gcpm-tools[data-pm-row="mark"] .gcpm-seg{flex:1 1 100%}.gcpm-tools[data-pm-row="mark"] .gcpm-seg .gcpm-b{flex:1}.gcpm-tools[data-pm-row="mark"]>.gcpm-b{flex:1 1 22%;padding:5px 2px;font-size:12.5px;overflow:hidden}}' +
    '.gcpm-seg{display:flex;flex:none;border:1px solid #CBD5E1;border-radius:10px;overflow:hidden}.gcpm-seg .gcpm-b{border:0;border-radius:0}' +
    '.gcpm-mk{width:40px;height:40px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px #CBD5E1;padding:0;flex:none}.gcpm-mk.on{box-shadow:0 0 0 3px #0F172A}' +
    '.gcpm-vp.draw{cursor:crosshair}.gcpm-staff .gcpm-b.on{background:#262626;border-color:#262626}.gcpm-staff{color:#262626}';

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k === 'on') Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); });
      else if (k === 'style') e.style.cssText = v; else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = !!v; else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var uid = function () { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  function isPdf(f) { return /pdf/i.test(f.type || '') || /\.pdf($|\?)/i.test(f.name || ''); }
  var pdfjsP = null;
  function loadPdfJs(base) {
    if (pdfjsP) return pdfjsP;
    var b = base || PDFJS_BASE;
    function ld(p) { return import(p + 'pdf.min.mjs').then(function (m) { var lib = m && m.getDocument ? m : (m && m.default) || window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = p + 'pdf.worker.min.mjs'; return lib; }); }
    pdfjsP = ld(b).catch(function () { return ld(PDFJS_CDN); });
    pdfjsP.catch(function () { pdfjsP = null; });
    return pdfjsP;
  }
  function download(name, data, type) {
    var url = URL.createObjectURL(new Blob([data], { type: type }));
    var a = h('a', { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function bytes(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }

  function open(opts) {
    opts = opts || {};
    if (!C()) throw new Error('planmeasure-core.js is not loaded');
    if (!document.getElementById('gcpm-css')) document.head.appendChild(h('style', { id: 'gcpm-css', text: CSS }));
    var VIEW = opts.mode === 'view', t = L[opts.lang === 'es' ? 'es' : 'en'], file = opts.file || {}, RO = !!opts.readOnly || VIEW, pdfMode = isPdf(file);
    var S = { doc: { v: 3, pages: {}, items: [] }, pg: 1, n: 1, view: { z: 1, x: 0, y: 0 }, tool: 'pan', pend: [], hover: null, sel: null, countId: null, deductFor: null,
      undo: [], redo: [], save: '', dirty: false, list: null, listDirty: false, jobDocs: [], nts: {}, sizeOk: {}, loaded: false, size: null, sizes: {}, texts: {}, sug: {}, ortho: false, panel: '', mode: opts.start === 'mark' && !RO ? 'mark' : 'measure', markCol: '#DC2626', hiCol: '#FACC15', live: null, sideOpen: window.innerWidth > 820, calibPts: null };
    var pdf = null, img = null, renderTask = null, renderScale = 0, saveT = null, hiT = null, closed = false;

    /* ── the frame ── */
    var root = h('div', { class: 'gcpm', 'data-planmeasure': '1', 'data-ro': RO ? '1' : '0', 'data-pm-mode': VIEW ? 'view' : 'measure' });
    var top = h('div', { class: 'gcpm-top' }), mid = h('div', { class: 'gcpm-mid' }), side = h('div', { class: 'gcpm-side' + (S.sideOpen ? '' : ' hide'), 'data-pm-sheets': '1' });
    var vp = h('div', { class: 'gcpm-vp', 'data-pm-viewport': '1' }), stage = h('div', { class: 'gcpm-stage' }), canvas = h('canvas'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'gcpm-svg'); stage.appendChild(canvas); vp.appendChild(stage); vp.appendChild(svg);
    var liveSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); liveSvg.setAttribute('class', 'gcpm-svg'); vp.appendChild(liveSvg);   /* patch PLANMARK: the line being drawn right now */
    var hint = h('div', { class: 'gcpm-hint', 'data-pm-hint': '1', style: 'display:none' }), sug = h('div', { class: 'gcpm-sug', 'data-pm-sug': '1', style: 'display:none' });
    var zoomBox = h('div', { class: 'gcpm-zoom' }, [
      h('button', { type: 'button', class: 'gcpm-b', 'aria-label': 'zoom in', 'data-pm-zoomin': '1', text: '+', on: { click: function () { zoomBy(1.4); } } }),
      h('button', { type: 'button', class: 'gcpm-b', 'aria-label': 'zoom out', 'data-pm-zoomout': '1', text: '−', on: { click: function () { zoomBy(1 / 1.4); } } }),
      h('button', { type: 'button', class: 'gcpm-b', 'data-pm-fit': '1', style: 'font-size:11px', text: t.fit, on: { click: fit } })]);
    var msg = h('div', { class: 'gcpm-mute', style: 'padding:30px;text-align:center;position:absolute;inset:0', text: t.loading });
    vp.appendChild(msg); vp.appendChild(hint); vp.appendChild(sug); vp.appendChild(zoomBox);
    var panel = h('div', { class: 'gcpm-panel', 'data-pm-panel': '1' }), tools = h('div', { class: 'gcpm-tools', 'data-pm-tools': '1' });
    mid.appendChild(side); mid.appendChild(vp); if (!VIEW) mid.appendChild(panel);
    root.appendChild(top); root.appendChild(mid); if (!RO) root.appendChild(tools);
    (opts.mount || document.body).appendChild(root);
    var narrow = function () { return window.innerWidth <= 820; };

    /* ── the doc, undo / redo, saving ── */
    function snap() { return JSON.stringify({ pages: S.doc.pages, items: S.doc.items }); }
    function change(fn, noUndo, quiet) {
      if (RO) return;
      if (!noUndo) { S.undo.push(snap()); if (S.undo.length > 200) S.undo.shift(); S.redo = []; }
      fn(S.doc); S.dirty = true; queueSave(); draw(); if (sug.getAttribute('data-pm-sugkind') === 'sheet') showSug();
      if (quiet) { var q = panel.querySelector('[data-pm-qty]'), m = itemById(S.sel); if (q && m) fillQty(q, m); var u = top.querySelector('[data-pm-undo]'); if (u) u.disabled = !S.undo.length; return; }
      renderPanel(); renderTop();
    }
    function restore(js) { var o = JSON.parse(js); S.doc.pages = o.pages; S.doc.items = o.items; if (S.sel && !itemById(S.sel)) S.sel = null; S.dirty = true; queueSave(); draw(); renderPanel(); renderTop(); }
    function undo() { if (!S.undo.length || RO) return; if (S.pend.length) { S.pend = []; draw(); return; } S.redo.push(snap()); restore(S.undo.pop()); }
    function redo() { if (!S.redo.length || RO) return; S.undo.push(snap()); restore(S.redo.pop()); }
    function queueSave() {
      if (RO || !opts.save) return; S.save = 'saving'; window.__gcBidDirty = true; renderSave();
      clearTimeout(saveT); saveT = setTimeout(doSave, 800);
    }
    function doSave() {
      clearTimeout(saveT); saveT = null; if (!S.dirty || !opts.save) return Promise.resolve();
      S.dirty = false; var body = { v: 3, file: { name: file.name, type: file.type || '' }, pages: S.doc.pages, items: S.doc.items };
      var sentList = S.listDirty && S.list; if (sentList) { body.matList = Object.assign({}, S.list, { dirty: true }); S.listDirty = false; }   /* patch PLANTAKEOFF: their list, only when changed here */
      return Promise.resolve().then(function () { return opts.save(JSON.parse(JSON.stringify(body))); }).then(function (r) {
        if (!S.dirty) { S.save = 'saved'; window.__gcBidDirty = false; } renderSave(); if (opts.onSaved) try { opts.onSaved(r, body); } catch (e) {}
      }, function () { S.dirty = true; if (sentList) S.listDirty = true; S.save = 'err'; renderSave(); });
    }
    function listChange(fn, rerender) { if (RO || !S.list) return; fn(S.list); S.listDirty = true; S.dirty = true; queueSave(); if (rerender) renderPanel(); }
    function itemById(id) { for (var i = 0; i < S.doc.items.length; i++) if (S.doc.items[i].id === id) return S.doc.items[i]; return null; }
    function pageInfo(n) { return S.doc.pages[n || S.pg] || {}; }
    function ppf(n) { return +pageInfo(n).ppf || 0; }
    function rot(n) { return ((+pageInfo(n).rot || 0) % 360 + 360) % 360; }

    /* ── coordinates: page units (unrotated) ↔ the screen ── */
    function R(p) { var Z = S.size || { w: 0, h: 0 }, W = Z.w, H = Z.h, r = rot(); return r === 90 ? [H - p[1], p[0]] : r === 180 ? [W - p[0], H - p[1]] : r === 270 ? [p[1], W - p[0]] : [p[0], p[1]]; }
    function Rinv(q) { var Z = S.size || { w: 0, h: 0 }, W = Z.w, H = Z.h, r = rot(); return r === 90 ? [q[1], H - q[0]] : r === 180 ? [W - q[0], H - q[1]] : r === 270 ? [W - q[1], q[0]] : [q[0], q[1]]; }
    function rsize() { var r = rot(), Z = S.size || { w: 0, h: 0 }; return r === 90 || r === 270 ? { w: Z.h, h: Z.w } : Z; }   /* FWR296: no page error while a page is still loading (S.size null) */
    function toScreen(p) { var q = R(p); return [S.view.x + q[0] * S.view.z, S.view.y + q[1] * S.view.z]; }
    function toPage(cx, cy) { var b = vp.getBoundingClientRect(); return Rinv([(cx - b.left - S.view.x) / S.view.z, (cy - b.top - S.view.y) / S.view.z]); }
    function toClient(p) { var b = vp.getBoundingClientRect(), s = toScreen(p); return [b.left + s[0], b.top + s[1]]; }
    function applyView() {
      if (!S.size) return; var W = S.size.w, H = S.size.h, r = rot(), m = r === 90 ? [0, 1, -1, 0, H, 0] : r === 180 ? [-1, 0, 0, -1, W, H] : r === 270 ? [0, -1, 1, 0, 0, W] : [1, 0, 0, 1, 0, 0];
      stage.style.width = W + 'px'; stage.style.height = H + 'px';
      stage.style.transform = 'translate(' + S.view.x + 'px,' + S.view.y + 'px) scale(' + S.view.z + ') matrix(' + m.join(',') + ')';
      draw(); hiRes();
    }
    function fit() { if (!S.size) return; var b = vp.getBoundingClientRect(), rs = rsize(), z = Math.min(b.width / rs.w, b.height / rs.h) * 0.96; S.view = { z: z, x: (b.width - rs.w * z) / 2, y: (b.height - rs.h * z) / 2 }; applyView(); }
    function zoomAt(z, sx, sy) { z = Math.min(40, Math.max(0.03, z)); var px = (sx - S.view.x) / S.view.z, py = (sy - S.view.y) / S.view.z; S.view = { z: z, x: sx - px * z, y: sy - py * z }; applyView(); }
    function zoomBy(f) { var b = vp.getBoundingClientRect(); zoomAt(S.view.z * f, b.width / 2, b.height / 2); }

    /* ── loading the plan ── */
    function loadPlan() {
      if (!file.url) { fail(); return; }
      if (!pdfMode) {
        img = new Image(); img.onload = function () { S.n = 1; S.sizes[1] = { w: img.naturalWidth, h: img.naturalHeight }; buildSheets(); showPage(1); }; img.onerror = fail; img.src = file.url; return;
      }
      loadPdfJs(opts.pdfjsBase).then(function (lib) { var o = { url: file.url, isEvalSupported: false }; if (LOWMEM || VIEW) { o.disableAutoFetch = true; o.disableStream = true; } return lib.getDocument(o).promise; }).then(function (d) {
        if (closed) return; pdf = d; S.n = d.numPages; buildSheets(); showPage(Math.min(S.pg, S.n));
      }).catch(fail);
    }
    function fail() { msg.className = 'gcpm-err'; msg.textContent = t.loadErr; msg.style.display = ''; }
    function pageText(n) {
      if (S.texts[n] != null || !pdf) return Promise.resolve(S.texts[n] || '');
      return pdf.getPage(n).then(function (p) { return p.getTextContent(); }).then(function (tc) {
        S.texts[n] = tc.items.map(function (i) { return i.str; }).join(' '); return S.texts[n];
      }).catch(function () { S.texts[n] = ''; return ''; });
    }
    function sheetName(n) { var p = S.doc.pages[n]; return (p && p.sheet) || (S.texts[n] ? C().sheetNumber(S.texts[n]) : '') || (t.sheet + ' ' + n); }
    function showPage(n) {
      S.pg = n; S.pend = []; S.sel = null; S.countId = null; S.deductFor = null; S.size = null; msg.style.display = ''; msg.className = 'gcpm-mute'; msg.textContent = t.loading;
      if (renderTask) try { renderTask.cancel(); } catch (e) {}
      var go = pdf ? pdf.getPage(n).then(function (page) {
        var v1 = page.getViewport({ scale: 1 }); S.sizes[n] = S.size = { w: v1.width, h: v1.height }; if (S.page && S.page !== page) try { S.page.cleanup(); } catch (e) {} S.page = page; renderScale = 0;
        return renderAt(Math.min(3, Math.max(LOWMEM ? 0.5 : 1, (LOWMEM ? 1400 : 2400) / Math.max(v1.width, v1.height))) * Math.min(2, window.devicePixelRatio || 1));
      }) : Promise.resolve().then(function () {
        S.size = S.sizes[1]; canvas.width = S.size.w; canvas.height = S.size.h; canvas.getContext('2d').drawImage(img, 0, 0);
      });
      go.then(function () { if (closed || S.pg !== n) return; msg.style.display = 'none'; fit(); renderTop(); renderPanel(); markSheet(); detect(n); if (!pdf) showSug(); },
        function (e) { if (e && e.name === 'RenderingCancelledException') return; fail(); });
    }
    function renderAt(rs) {
      var page = S.page; if (!page) return Promise.resolve();
      var v1 = page.getViewport({ scale: 1 }), cap = Math.min((LOWMEM ? 3072 : 4096) / Math.max(v1.width, v1.height), Math.sqrt((LOWMEM ? 5e6 : 16e6) / (v1.width * v1.height)));   /* patch PREVIEWFIX: a phone keeps one ~5 MP sheet */
      rs = Math.min(rs, cap); if (Math.abs(rs - renderScale) < 0.05) return Promise.resolve();
      var vpo = page.getViewport({ scale: rs }), c2 = document.createElement('canvas');
      c2.width = Math.round(vpo.width); c2.height = Math.round(vpo.height);
      if (renderTask) try { renderTask.cancel(); } catch (e) {}
      renderTask = page.render({ canvasContext: c2.getContext('2d'), viewport: vpo });
      var me = renderTask;
      return me.promise.then(function () { if (me !== renderTask) return; renderScale = rs; canvas.width = c2.width; canvas.height = c2.height; canvas.getContext('2d').drawImage(c2, 0, 0); c2.width = c2.height = 0; }, function (e) { c2.width = c2.height = 0; throw e; });
    }
    function hiRes() {   /* a sharper picture once zooming stops (this computer only; nothing is fetched) */
      if (!pdf || !S.page) return; clearTimeout(hiT);
      hiT = setTimeout(function () { var want = S.view.z * Math.min(2, window.devicePixelRatio || 1); if (want > renderScale * 1.25) renderAt(want).catch(function () {}); }, 300);
    }
    function detect(n) {
      if (!pdf || RO) return;
      pageText(n).then(function (txt) {
        if (S.doc.pages[n] && !S.doc.pages[n].sheet) { var sn = C().sheetNumber(txt); if (sn) S.doc.pages[n].sheet = sn; }
        var d = C().detectScale(txt); S.sug[n] = d; S.nts[n] = !d && C().isNts(txt);
        /* patch PLANTAKEOFF ("their scales always match the scales from the plans"): the sheet's own scale is used at once (kept with
           the takeoff on the first measurement; the person can still change it); NTS / none found → they calibrate first */
        if (d && !(S.doc.pages[n] && S.doc.pages[n].ppf)) S.doc.pages[n] = Object.assign({}, S.doc.pages[n] || {}, { ppf: d.ppf, label: d.label, src: 'sheet' });
        updSheet(n); if (n === S.pg) { showSug(); renderTop(); }
      });
    }
    function showSug() {
      var d = S.sug[S.pg], pi = pageInfo(), hide = function () { sug.style.display = 'none'; sug.removeAttribute('data-pm-sugkind'); };
      sug.innerHTML = '';
      if (RO || !S.size || S.mode === 'mark' || S.tool === 'scale' && S.calibPts) return hide();
      var calBtn = function () { return h('button', { type: 'button', class: 'gcpm-b', 'data-pm-sugcal': '1', text: t.check, on: { click: function () { pickTool('scale'); S.calibPts = []; renderHint(); renderPanel(); showSug(); if (narrow()) panel.classList.add('min'); } } }); };
      var show = function (kind) { sug.style.display = ''; sug.setAttribute('data-pm-sugkind', kind); };
      if (!ppf()) {   /* NTS, or no scale found: calibrate first */
        show(S.nts[S.pg] ? 'nts' : 'none'); sug.appendChild(h('span', { style: 'flex:1;min-width:160px', text: S.nts[S.pg] ? t.nts : t.noneFound })); sug.appendChild(calBtn());
        sug.appendChild(h('button', { type: 'button', class: 'gcpm-b', text: '📐 ' + t.scale, on: { click: function () { pickTool('scale'); } } })); return;
      }
      var many = d && d.all && d.all.length > 1, onPage = S.doc.items.some(function (m) { return m.page === S.pg; });
      if (pi.src === 'sheet' && (many || !pi.ok && !onPage)) {
        show(many ? 'many' : 'sheet');
        sug.appendChild(h('span', { style: 'flex:1;min-width:160px', text: many ? t.severalScales : '📐 ' + t.scaleOf + ' ' + pi.label + ' — ' + t.fromSheet }));
        if (many) d.all.slice(0, 6).forEach(function (x) { sug.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (Math.abs(x.ppf - ppf()) < 1e-6 ? ' on' : ''), 'data-pm-sugpick': x.label, text: x.label, on: { click: function () { setScale(x.ppf, x.label, 'sheet', true); } } })); });
        if (!pi.ok) sug.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-sugok': '1', text: t.okScale, on: { click: function () { setScale(ppf(), pi.label, 'sheet'); } } }));
        sug.appendChild(h('button', { type: 'button', class: 'gcpm-b', text: t.other, on: { click: function () { pickTool('scale'); } } }));
        return;
      }
      var sz = C().sheetSize(S.size.w, S.size.h);
      if (pi.src === 'sheet' && pdfMode && !sz.std && !S.sizeOk[S.pg]) {
        show('resized'); sug.appendChild(h('span', { style: 'flex:1;min-width:160px', text: '⚠ ' + sz.label + ' ' + t.resized })); sug.appendChild(calBtn());
        sug.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'aria-label': 'dismiss', text: '✕', on: { click: function () { S.sizeOk[S.pg] = 1; showSug(); } } })); return;
      }
      hide();
    }

    /* ── the sheet list with thumbnails (drawn when they scroll into view) ── */
    var thumbs = {};
    function buildSheets() {
      side.innerHTML = '';
      side.appendChild(h('div', { style: 'padding:8px;font-weight:800;border-bottom:1px solid #E2E8F0', text: '📄 ' + t.sheets + ' (' + S.n + ')' }));
      var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); thumb(+e.target.getAttribute('data-pm-sheet')); } }); }, { root: side }) : null;
      for (var i = 1; i <= S.n; i++) {
        (function (n) {
          var cv = h('canvas', { width: 140, height: 100 }), lb = h('div', { style: 'font-weight:700' }), sm = h('small');
          var b = h('button', { type: 'button', class: 'gcpm-th', 'data-pm-sheet': n, on: { click: function () { if (n !== S.pg) showPage(n); if (narrow()) toggleSide(false); } } }, [cv, lb, sm]);
          thumbs[n] = { b: b, cv: cv, lb: lb, sm: sm, done: false }; side.appendChild(b); updSheet(n);
          if (io) io.observe(b); else if (n <= 30) thumb(n);
        })(i);
      }
    }
    function thumb(n) {
      var th = thumbs[n]; if (!th || th.done) return; th.done = true;
      if (!pdf) { var c0 = th.cv; c0.width = 140; c0.height = Math.round(140 * img.naturalHeight / img.naturalWidth); c0.getContext('2d').drawImage(img, 0, 0, c0.width, c0.height); return; }
      pdf.getPage(n).then(function (p) { var v = p.getViewport({ scale: 1 }), s = 140 / v.width, vv = p.getViewport({ scale: s }); th.cv.width = Math.round(vv.width); th.cv.height = Math.round(vv.height);
        return p.render({ canvasContext: th.cv.getContext('2d'), viewport: vv }).promise; }).then(function () { return pageText(n); }).then(function () { updSheet(n); }).catch(function () {});
    }
    function updSheet(n) { var th = thumbs[n]; if (!th) return; th.lb.textContent = sheetName(n); th.sm.textContent = ppf(n) ? t.scaleOf + ' ' + pageInfo(n).label : (S.sug[n] ? '📐 ' + S.sug[n].label + ' ?' : t.noScale); }
    function markSheet() { Object.keys(thumbs).forEach(function (k) { thumbs[k].b.classList.toggle('on', +k === S.pg); }); var th = thumbs[S.pg]; if (th && th.b.scrollIntoView && S.sideOpen) try { th.b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    function toggleSide(v) { S.sideOpen = v == null ? !S.sideOpen : v; side.classList.toggle('hide', !S.sideOpen); if (!narrow() && S.size) setTimeout(fit, 0); }

    /* ── the top bar ── */
    var saveEl = h('span', { 'data-pm-save': '' });
    function renderSave() {
      saveEl.setAttribute('data-pm-save', S.save || '');
      saveEl.textContent = RO ? '🔒 ' + t.readOnly + (opts.ownerLabel ? ' — ' + opts.ownerLabel : '') : S.save === 'saved' ? t.saved : S.save === 'saving' ? t.saving : S.save === 'err' ? t.saveErr : (opts.staff ? (opts.staffNote || '') : '');
      saveEl.style.cursor = S.save === 'err' ? 'pointer' : ''; saveEl.style.color = S.save === 'err' ? '#B91C1C' : '';
    }
    saveEl.addEventListener('click', function () { if (S.save === 'err') { S.dirty = true; doSave(); } });
    function renderTop() {
      top.innerHTML = '';
      var pi = pageInfo();
      top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-close': '1', text: '✕ ' + t.close, on: { click: close } }));
      top.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.sideOpen ? ' on' : ''), 'data-pm-sidebtn': '1', title: t.sheets, text: '📄', on: { click: function () { toggleSide(); renderTop(); } } }));
      top.appendChild(h('div', { class: 'gcpm-ttl' }, [h('b', { text: (VIEW ? '📄 ' : '📐 ') + (file.name || '') + (S.n > 1 ? ' · ' + sheetName(S.pg) : '') }), VIEW ? null : saveEl]));
      if (!VIEW) renderSave();
      if (S.n > 1) {
        top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'aria-label': 'previous sheet', disabled: S.pg <= 1, text: '‹', on: { click: function () { showPage(S.pg - 1); } } }));
        top.appendChild(h('span', { 'data-pm-page': S.pg, style: 'font-weight:700', text: S.pg + '/' + S.n }));
        top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'aria-label': 'next sheet', disabled: S.pg >= S.n, text: '›', on: { click: function () { showPage(S.pg + 1); } } }));
      }
      if (VIEW) {   /* patch PREVIEWFIX: the plain viewer's buttons */
        top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-rot': '1', title: t.rotate, text: '⟳', on: { click: function () { rotate(90); } } }));
        if (opts.onDownload) top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-dl': '1', text: t.dl, on: { click: function () { opts.onDownload(); } } }));
        if (opts.onMeasure) top.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-measure': '1', text: t.measure, on: { click: function () { opts.onMeasure(); } } }));
        if (opts.onMark) top.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-mark': '1', text: t.modeMark, on: { click: function () { opts.onMark(); } } }));
        return;
      }
      if (S.mode !== 'mark') top.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (ppf() ? '' : ' gold'), 'data-pm-scalechip': ppf() ? pi.label : '', disabled: RO && !ppf(), text: ppf() ? t.scaleOf + ': ' + pi.label + (pi.src === 'sheet' ? ' — ' + t.fromSheet : pi.src === 'calibrated' ? '' : '') : t.noScale, on: { click: function () { if (!RO) pickTool('scale'); } } }));
      top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-rot': '1', title: t.rotate, text: '⟳', on: { click: function () { rotate(90); } } }));
      if (!RO) {
        top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-undo': '1', title: t.undo, disabled: !S.undo.length, text: '↶', on: press(undo) }));
        top.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-redo': '1', title: t.redo, disabled: !S.redo.length, text: '↷', on: press(redo) }));
      }
      if (!RO && S.list && S.mode !== 'mark') top.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.panel === 'list' ? ' on' : ''), 'data-pm-listbtn': '1', text: t.listBtn, on: { click: function () { S.panel = S.panel === 'list' ? '' : 'list'; S.sel = null; renderPanel(); renderTop(); draw(); } } }));
      top.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.panel === 'dl' ? ' on' : ''), 'data-pm-dlbtn': '1', title: t.dls, text: S.mode === 'mark' || RO ? t.dl : t.dlBtn, on: { click: function () { S.panel = S.panel === 'dl' ? '' : 'dl'; S.sel = null; renderPanel(); renderTop(); draw(); } } }));
      if (narrow() && S.mode !== 'mark') top.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.panel === 'totals' ? ' on' : ''), 'data-pm-totbtn': '1', text: '☰ ' + t.totals, on: { click: function () { S.panel = S.panel === 'totals' ? '' : 'totals'; renderPanel(); renderTop(); if (!S.pend.length) fit(); } } }));
    }
    function rotate(d) {   /* the view turns; the saved points do not (they stay in the sheet's own units) */
      var r = (rot() + d) % 360;
      if (RO) { S.doc.pages[S.pg] = Object.assign({}, pageInfo(), { rot: r }); fit(); return; }
      change(function (doc) { doc.pages[S.pg] = Object.assign({}, doc.pages[S.pg] || {}, { rot: r }); }, true); fit();
    }

    /* ── the tools ── */
    function renderTools() {
      var sl = tools.scrollLeft; tools.innerHTML = ''; vp.classList.toggle('draw', isMarkTool(S.tool));
      var mk = S.mode === 'mark'; if (tools.setAttribute) tools.setAttribute('data-pm-row', S.mode);
      var seg = function (k, txt) { return h('button', { type: 'button', class: 'gcpm-b' + (S.mode === k ? ' on' : ''), 'data-pm-modebtn': k, 'aria-pressed': S.mode === k ? 'true' : 'false', text: txt, on: press(function () { setMode(k); }) }); };
      tools.appendChild(h('div', { class: 'gcpm-seg' }, [seg('measure', t.modeMeasure), seg('mark', t.modeMark)]));
      if (mk) { MARKS.forEach(function (x) { tools.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.tool === x[0] ? ' on' : ''), 'data-pm-tool': x[0], text: x[1] + ' ' + (x[0] === 'pan' ? t.movePlan : t[x[0]]), on: press(function () { pickTool(x[0]); }) })); }); return; }
      TOOLS.forEach(function (x) { tools.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.tool === x[0] ? ' on' : ''), 'data-pm-tool': x[0], text: x[1] + ' ' + t[x[0]], on: { click: function () { pickTool(x[0]); } } })); });
      tools.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.ortho ? ' on' : ''), 'data-pm-ortho': '1', title: 'Shift', text: t.ortho, on: { click: function () { S.ortho = !S.ortho; renderTools(); } } }));
      tools.scrollLeft = sl;   /* patch PLANMARK: the row stays where they slid it */
    }
    /* patch PLANMARK: 📐 Measure ↔ ✏️ Mark up (one row of buttons at a time) */
    function setMode(k) { if (RO || S.mode === k) return; S.mode = k; S.panel = ''; S.sel = null; pickTool(k === 'mark' ? 'pen' : 'pan'); renderTop(); tools.scrollLeft = 0; if (narrow() && S.size) fit(); }
    function markColor(k) { return k === 'marker' ? S.hiCol : S.markCol; }
    function pickTool(k) {
      if (RO && k !== 'pan') return;
      S.tool = k; S.pend = []; S.countId = null; S.deductFor = null; S.calibPts = null;
      if (k === 'scale') { S.panel = 'scale'; S.sel = null; } else if (S.panel === 'scale') S.panel = '';
      if (k !== 'pan') S.sel = null;
      renderTools(); renderHint(); renderPanel(); draw(); showSug();
    }
    function renderHint() {
      hint.innerHTML = ''; var k = S.tool, txt = '';
      if (k === 'line' || k === 'wall') txt = t.tapLine; else if (k === 'area' || k === 'roof' || k === 'perimeter') txt = t.tapArea; else if (k === 'count') txt = t.tapCount;
      else if (k === 'note') txt = t.tapNote; else if (k === 'highlight') txt = t.tapHighlight; else if (k === 'deduct') txt = t.tapDeduct; else if (k === 'scale' && S.calibPts) txt = S.calibPts.length ? t.calib2 : t.calibHint;
      if (isMarkTool(k)) {   /* patch PLANMARK: one line of help + the colors */
        hint.style.display = ''; hint.appendChild(h('span', { style: 'flex:1;min-width:140px', text: k === 'erase' ? t.tapErase : k === 'text' ? t.tapText : k === 'pen' || k === 'marker' ? t.tapDraw : t.tapDrag }));
        if (k !== 'erase') hint.appendChild(h('div', { class: 'gcpm-chips', 'data-pm-markcolors': '1' }, MARKCOL.map(function (c) { return h('button', { type: 'button', class: 'gcpm-mk' + (markColor(k) === c ? ' on' : ''), 'data-pm-markcolor': c, 'aria-label': t.color + ' ' + c, style: 'background:' + c, on: press(function () { if (k === 'marker') S.hiCol = c; else S.markCol = c; renderHint(); }) }); })));
        return;
      }
      if (!txt) { hint.style.display = 'none'; return; }
      hint.style.display = ''; hint.appendChild(h('span', { style: 'flex:1;min-width:140px', text: txt }));
      if (k !== 'pan' && k !== 'count' && k !== 'note' && k !== 'highlight' && k !== 'scale' && S.pend.length) {
        var need = k === 'line' || k === 'wall' ? 2 : 3;
        hint.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-finish': '1', disabled: S.pend.length < need, text: t.finish, on: { click: finish } }));
        hint.appendChild(h('button', { type: 'button', class: 'gcpm-b', text: t.back, on: { click: function () { S.pend.pop(); renderHint(); draw(); } } }));
        hint.appendChild(h('button', { type: 'button', class: 'gcpm-b', text: t.cancel, on: { click: function () { S.pend = []; if (S.tool === 'deduct') pickTool('pan'); renderHint(); draw(); } } }));
      }
      if (k === 'highlight' && S.pend.length) hint.appendChild(h('button', { type: 'button', class: 'gcpm-b', text: t.cancel, on: { click: function () { S.pend = []; renderHint(); draw(); } } }));
      if (k === 'count' && S.countId) hint.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-countdone': '1', text: t.doneCount, on: { click: function () { var id = S.countId; pickTool('pan'); S.sel = id; renderPanel(); draw(); } } }));
    }
    function lastOf(type, key) { for (var i = S.doc.items.length - 1; i >= 0; i--) { var m = S.doc.items[i]; if (m.type === type && m[key]) return m[key]; } return ''; }
    function commit(type, pts, extra) {
      var used = !C().isMark({ type: type }) && type !== 'count' && ppf() ? { ppf: ppf(), scale: pageInfo().label } : {};   /* patch PLANTAKEOFF: measured at this scale */
      var m = Object.assign(used, { id: uid(), page: S.pg, type: type, pts: pts, name: C().isMark({ type: type }) ? '' : lastOf(type, 'name'), note: '', color: isMarkTool(type) ? markColor(type) : lastOf(type, 'color') || DEFCOL[type], at: new Date().toISOString() }, extra || {});
      change(function (doc) { doc.items.push(m); }); return m;
    }
    function dedupe(p) { var tol = 3 / S.view.z, out = []; p.forEach(function (q) { if (!out.length || C().dist(out[out.length - 1], q) > tol) out.push(q); }); return out; }
    function finish() {
      var k = S.tool, p = dedupe(S.pend);
      if ((k === 'line' || k === 'wall') && p.length >= 2) { var m = commit(k, p, k === 'wall' ? { height: lastOf('wall', 'height') || undefined } : null); S.pend = []; select(m.id, k === 'wall' ? 'height' : ''); }
      else if ((k === 'area' || k === 'perimeter') && p.length >= 3) { var m2 = commit(k, p); S.pend = []; select(m2.id); }
      else if (k === 'roof' && p.length >= 3) { var m3 = commit('area', p, { pitch: lastOf('area', 'pitch') || '', color: lastOf('area', 'color') || '#D97706', name: lastOf('area', 'name') || 'Roof' }); S.pend = []; select(m3.id, 'pitch'); }
      else if (k === 'deduct' && p.length >= 3) { var id = S.deductFor; change(function (doc) { var it = doc.items.filter(function (x) { return x.id === id; })[0]; if (it) it.deducts = (it.deducts || []).concat([p]); }); S.pend = []; S.tool = 'pan'; renderTools(); select(id); }
      renderHint(); draw();
    }
    function select(id, focus) { S.sel = id; S.panel = ''; renderPanel(focus); draw(); }

    /* ── tapping on the plan ── */
    function tap(p, shift) {
      if (!S.size) return;
      var k = S.tool, last = S.pend[S.pend.length - 1];
      if ((shift || S.ortho) && last) p = C().ortho(last, p);
      if (k === 'pan') { S.sel = hit(p); S.panel = ''; renderPanel(); draw(); return; }
      if (k === 'text') { var tid = S.sel = uid(), tx = commit('text', [p], { id: tid, text: '', size: Math.max(0.5, 18 / S.view.z) }); S.tool = 'pan'; renderTools(); renderHint(); select(tx.id, 'text');   /* patch PLANMARK */
        var vb = vp.getBoundingClientRect(), sy = toScreen(p); if (sy[1] > vb.height - 60) { S.view = { z: S.view.z, x: S.view.x, y: S.view.y - (sy[1] - vb.height / 2) }; applyView(); }   /* the phone's panel came up over it */
        return; }
      if (k === 'arrow' || k === 'box' || k === 'cloud') { toast(t.dragIt); return; }
      if (k === 'scale') { if (!S.calibPts) return; S.calibPts.push(p); if (S.calibPts.length >= 2) { S.calibPts = S.calibPts.slice(0, 2); renderPanel('known'); } renderHint(); draw(); return; }
      if (k === 'highlight') {   /* patch PLANTAKEOFF: two taps → a marked box */
        if (!S.pend.length) { S.pend = [p]; renderHint(); draw(); return; }
        var hl = commit('highlight', [S.pend[0], p], { text: '' }); S.pend = []; S.tool = 'pan'; renderTools(); renderHint(); select(hl.id, 'text'); return;
      }
      if (k !== 'count' && k !== 'note' && !ppf()) { toast(t.setFirst); if (k !== 'deduct') { pickTool('scale'); return; } }   /* patch PLANTAKEOFF: no measuring before the sheet has a scale */
      if (k === 'note') { var n = commit('note', [p], { text: '' }); S.tool = 'pan'; renderTools(); renderHint(); select(n.id, 'text'); return; }
      if (k === 'count') {
        var cur = itemById(S.countId);
        if (cur && cur.page === S.pg) change(function () { cur.pts = cur.pts.concat([p]); }); else { var c = commit('count', [p]); S.countId = c.id; }
        S.sel = S.countId; renderHint(); renderPanel(); draw(); return;
      }
      /* closing a shape by clicking its first point */
      if ((k === 'area' || k === 'roof' || k === 'perimeter' || k === 'deduct') && S.pend.length >= 3 && C().dist(toScreen(S.pend[0]), toScreen(p)) < 14) { finish(); return; }
      S.pend.push(p); renderHint(); draw();
    }
    function inPoly(p, poly) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
    function segD(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
    /* patch PLANMARK: the box the words take on the sheet (upright on the screen), as page points */
    function textBox(m) {
      var sz = (+m.size || 18) * S.view.z, ls = String(m.text || ' ').split('\n'), w = Math.max.apply(null, ls.map(function (l) { return l.length; })) * sz * 0.56 + 4, hh = ls.length * sz * 1.25, a = toScreen(m.pts[0]), b = vp.getBoundingClientRect();
      return [[0, 0], [w, 0], [w, hh], [0, hh]].map(function (d) { return toPage(b.left + a[0] + d[0], b.top + a[1] + d[1]); });
    }
    /* patch PLANMARK: drawing with one finger / the mouse: pen, highlighter, arrow, box, cloud; 🧽 erase rubs marks out (never a measurement) */
    function penW(k) { return (k === 'marker' ? 16 : 3.5) / S.view.z; }
    function liveDraw() {
      var L = S.live; if (!L || !L.item) { liveSvg.innerHTML = ''; return; }
      liveSvg.innerHTML = markSvg(L.item, false);
    }
    function markStart(cx, cy) {
      var k = S.tool, p = toPage(cx, cy);
      if (k === 'erase') { S.live = { erase: true, snap: snap(), hit: false }; eraseAt(p); return; }
      S.live = { item: { type: k, page: S.pg, pts: [p], color: markColor(k), w: penW(k) }, last: [cx, cy] }; liveDraw();
    }
    function markMove(cx, cy) {
      var L = S.live, p = toPage(cx, cy); if (!L) return;
      if (L.erase) { eraseAt(p); return; }
      if (L.item.type === 'pen' || L.item.type === 'marker') { if (Math.hypot(cx - L.last[0], cy - L.last[1]) < 1.5) return; L.last = [cx, cy]; L.item.pts.push(p); }
      else L.item.pts = [L.item.pts[0], p];
      liveDraw();
    }
    function markEnd(cancel) {
      var L = S.live; S.live = null; liveSvg.innerHTML = ''; if (!L || cancel && !L.erase) return;
      if (L.erase) { if (L.hit) { S.undo.push(L.snap); if (S.undo.length > 200) S.undo.shift(); S.redo = []; S.dirty = true; queueSave(); renderPanel(); renderTop(); } return; }
      var m = L.item, a = toScreen(m.pts[0]), z = m.pts[m.pts.length - 1], b = toScreen(z), free = m.type === 'pen' || m.type === 'marker';
      if (!free && Math.hypot(a[0] - b[0], a[1] - b[1]) < 10) { toast(t.dragIt); return; }
      var pts2 = free ? C().thin(m.pts, 0.7 / S.view.z, 380) : m.pts;
      commit(m.type, pts2.map(function (q) { return [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]; }), { color: m.color, w: Math.round(m.w * 100) / 100 || 0.1 });
    }
    function eraseAt(p) {
      var id = hit(p, true); if (!id) return; S.live.hit = true;
      S.doc.items = S.doc.items.filter(function (m) { return m.id !== id; }); if (S.sel === id) S.sel = null; draw();
    }
    function hit(p, marksOnly) {
      var tol = 12 / S.view.z, best = null, bd = tol, areas = [];
      S.doc.items.filter(function (m) { return m.page === S.pg && (!marksOnly || C().isMark(m)); }).forEach(function (m) {
        var pts = C().ring(m), closed2 = /^(area|rect|perimeter|highlight|box|cloud|text)$/.test(m.type);
        if (m.type === 'text') pts = textBox(m);
        pts.forEach(function (q, i) { var d = C().dist(p, q); if (d < bd) { bd = d; best = m; } if (i && m.type !== 'count') { var s = segD(p, pts[i - 1], q); if (s < bd) { bd = s; best = m; } } });
        if (closed2 && pts.length > 2) { var s2 = segD(p, pts[pts.length - 1], pts[0]); if (s2 < bd) { bd = s2; best = m; } if (m.type !== 'box' && m.type !== 'cloud' && inPoly(p, pts)) areas.push(m); }
      });
      return best ? best.id : areas.length ? areas[areas.length - 1].id : null;
    }

    /* ── gestures: drag moves the plan, two fingers pinch, the wheel zooms; a tap (no movement) uses the tool ── */
    var ptrs = {}, gest = null;
    function pts() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
    vp.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.gcpm-hint,.gcpm-sug,.gcpm-zoom')) return;
      if (document.activeElement && document.activeElement !== document.body && panel.contains(document.activeElement)) try { document.activeElement.blur(); } catch (x) {}
      try { vp.setPointerCapture(e.pointerId); } catch (x) {}
      ptrs[e.pointerId] = [e.clientX, e.clientY]; var P = pts();
      if (P.length === 2 && S.live) markEnd(true);   /* patch PLANMARK: a second finger = move / zoom, not a mark */
      if (P.length === 2) gest = { pinch: true, d0: C().dist(P[0], P[1]), mid0: [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], v0: Object.assign({}, S.view), moved: true };
      else if (P.length === 1) gest = { start: [e.clientX, e.clientY], v0: Object.assign({}, S.view), moved: false, pan: e.button === 1 || S.tool === 'pan' && e.pointerType === 'mouse', edit: editTarget(e.clientX, e.clientY) };
      if (P.length === 1 && !RO && S.size && e.button !== 1 && isMarkTool(S.tool) && S.tool !== 'text') { gest.draw = true; markStart(e.clientX, e.clientY); }
    });
    vp.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) { if (S.size && (S.pend.length || S.calibPts && S.calibPts.length)) { var p = toPage(e.clientX, e.clientY), last = S.pend[S.pend.length - 1]; S.hover = (e.shiftKey || S.ortho) && last ? C().ortho(last, p) : p; draw(); } return; }
      ptrs[e.pointerId] = [e.clientX, e.clientY]; var g = gest, P = pts(), b = vp.getBoundingClientRect(); if (!g) return;
      if (g.pinch && P.length >= 2) {
        var d = C().dist(P[0], P[1]), mid = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], z = Math.min(40, Math.max(0.03, g.v0.z * d / (g.d0 || 1)));
        var px = (g.mid0[0] - b.left - g.v0.x) / g.v0.z, py = (g.mid0[1] - b.top - g.v0.y) / g.v0.z;
        S.view = { z: z, x: mid[0] - b.left - px * z, y: mid[1] - b.top - py * z }; applyView();
      } else if (!g.pinch) {
        var dx = e.clientX - g.start[0], dy = e.clientY - g.start[1];
        if (!g.moved && Math.hypot(dx, dy) > (g.edit ? 4 : 7)) g.moved = true;
        if (g.draw) { var cs = e.getCoalescedEvents && S.live && !S.live.erase ? e.getCoalescedEvents() : []; if (cs.length > 1) cs.forEach(function (c) { markMove(c.clientX, c.clientY); }); else markMove(e.clientX, e.clientY); return; }
        if (g.moved && g.edit) { dragEdit(g.edit, e.clientX, e.clientY); return; }   /* patch PLANTAKEOFF: move a point / the whole measurement */
        if (g.moved) { S.view = { z: g.v0.z, x: g.v0.x + dx, y: g.v0.y + dy }; applyView(); }
      }
    });
    function up(e) {
      var g = gest; delete ptrs[e.pointerId];
      if (g && g.draw) { gest = null; markEnd(e.type !== 'pointerup'); return; }
      if (!pts().length) { gest = null; if (g && g.edit && g.edit.snap) { S.dirty = true; queueSave(); renderPanel(); renderTop(); draw(); return; } if (g && !g.moved && !g.pinch && e.type === 'pointerup' && S.size) tap(toPage(e.clientX, e.clientY), e.shiftKey); }
      else if (g && g.pinch) gest = { pinch: true, moved: true, v0: Object.assign({}, S.view), d0: 1, mid0: [0, 0] };
    }
    /* patch PLANTAKEOFF: a selected measurement (✋ tool): drag one of its points, or drag it to move the whole thing */
    function editTarget(cx, cy) {
      if (RO || S.tool !== 'pan' || !S.sel || !S.size) return null; var m = itemById(S.sel); if (!m || m.page !== S.pg) return null;
      var b = vp.getBoundingClientRect(), sp = [cx - b.left, cy - b.top], p0 = toPage(cx, cy), cp = JSON.parse(JSON.stringify({ pts: m.pts, ded: m.deducts || null }));
      if (m.type !== 'count' && m.type !== 'pen' && m.type !== 'marker' && m.type !== 'text') for (var i = 0; i < m.pts.length; i++) if (C().dist(toScreen(m.pts[i]), sp) < 18) return { id: m.id, idx: i, p0: p0, o: cp };
      var tol = 14 / S.view.z, rg = m.type === 'text' ? textBox(m) : C().ring(m), cl = /^(area|rect|perimeter|highlight|box|cloud|text)$/.test(m.type), near2 = false;
      for (var j = 1; j < rg.length; j++) if (segD(p0, rg[j - 1], rg[j]) < tol) near2 = true;
      if (cl && rg.length > 2 && (segD(p0, rg[rg.length - 1], rg[0]) < tol || inPoly(p0, rg))) near2 = true;
      if (near2 || hit(p0) === m.id) return { id: m.id, idx: -1, p0: p0, o: cp };
      return null;
    }
    function dragEdit(ed, cx, cy) {
      var m = itemById(ed.id); if (!m) return;
      if (!ed.snap) { S.undo.push(snap()); if (S.undo.length > 200) S.undo.shift(); S.redo = []; ed.snap = 1; }
      var p = toPage(cx, cy), dx = p[0] - ed.p0[0], dy = p[1] - ed.p0[1], mv = function (q) { return [Math.round((q[0] + dx) * 100) / 100, Math.round((q[1] + dy) * 100) / 100]; };
      if (ed.idx >= 0) m.pts[ed.idx] = mv(ed.o.pts[ed.idx]);
      else { m.pts = ed.o.pts.map(mv); if (ed.o.ded) m.deducts = ed.o.ded.map(function (d) { return d.map(mv); }); }
      draw(); var q = panel.querySelector('[data-pm-qty]'); if (q) fillQty(q, m);
    }
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('dblclick', function (e) { if (S.pend.length) { e.preventDefault(); finish(); } });
    vp.addEventListener('wheel', function (e) { e.preventDefault(); var b = vp.getBoundingClientRect(), f = Math.exp(-Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode === 1 ? 16 : 1))) / 300); zoomAt(S.view.z * f, e.clientX - b.left, e.clientY - b.top); }, { passive: false });
    function key(e) {
      if (closed) return; var tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
      if (e.key === 'Escape') { if (S.pend.length || S.calibPts) { S.pend = []; S.calibPts = S.tool === 'scale' ? [] : null; } else if (S.sel) S.sel = null; else if (S.tool !== 'pan') return pickTool('pan'); renderHint(); renderPanel(); draw(); return; }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && /^z$/i.test(e.key)) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && /^y$/i.test(e.key)) { e.preventDefault(); redo(); return; }
      if (e.key === 'Enter' && S.pend.length) { e.preventDefault(); finish(); return; }
      if (e.key === 'Backspace' && S.pend.length) { e.preventDefault(); S.pend.pop(); renderHint(); draw(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel && !RO) { e.preventDefault(); del(S.sel); }
    }
    document.addEventListener('keydown', key);
    function onResize() { if (S.size) { renderTop(); fit(); } }
    window.addEventListener('resize', onResize);

    /* ── drawing the measurements (an SVG in screen units: lines and labels stay the same size at any zoom) ── */
    /* patch PLANMARK: one mark, in screen units */
    function markSvg(m, on) {
      var z = S.view.z, w = (+m.w || 2) * z, col = m.color || '#DC2626', sc = function (p) { var s = toScreen(p); return s[0].toFixed(1) + ',' + s[1].toFixed(1); }, out = '';
      if (m.type === 'text') {
        var a = toScreen(m.pts[0]), sz = (+m.size || 18) * z, ls = String(m.text || (on ? '…' : '')).split('\n');
        if (on) { var bx = textBox(m).map(sc).join(' '); out += '<polygon points="' + bx + '" fill="#fff" fill-opacity=".6" stroke="#0F172A" stroke-width="1.5" stroke-dasharray="5 4"/>'; }
        ls.forEach(function (l, i) { out += '<text x="' + (a[0] + 2).toFixed(1) + '" y="' + (a[1] + sz * (0.95 + i * 1.25)).toFixed(1) + '" font-family="Helvetica,Arial,sans-serif" font-size="' + sz.toFixed(1) + '" font-weight="700" fill="' + col + '" stroke="#fff" stroke-width="' + Math.max(1, sz / 7).toFixed(1) + '" paint-order="stroke">' + esc(l) + '</text>'; });
        return out;
      }
      C().markLines(m).forEach(function (l) {
        out += (l.closed ? '<polygon' : '<polyline') + ' points="' + l.pts.map(sc).join(' ') + '" fill="' + (l.fill ? col : 'none') + '" stroke="' + col + '" stroke-width="' + Math.max(0.6, w).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"' + (m.type === 'marker' ? ' stroke-opacity=".4"' : '') + '/>';
        if (on && !l.fill) out += (l.closed ? '<polygon' : '<polyline') + ' points="' + l.pts.map(sc).join(' ') + '" fill="none" stroke="#0F172A" stroke-width="1.5" stroke-dasharray="5 4"/>';
      });
      return out;
    }
    function draw() { svg.innerHTML = S.size ? svgOut() : ''; }
    function svgOut() {
      var out = '', sc = function (p) { var s = toScreen(p); return s[0].toFixed(1) + ',' + s[1].toFixed(1); };
      var label = function (p, txt, col) { var s = toScreen(p); return '<text x="' + s[0].toFixed(1) + '" y="' + s[1].toFixed(1) + '" font-size="13" font-weight="700" fill="#0F172A" stroke="#fff" stroke-width="4" paint-order="stroke" text-anchor="middle" dominant-baseline="middle">' + esc(txt) + '</text>'; };
      var P = ppf();
      S.doc.items.forEach(function (m) {
        if (m.page !== S.pg) return;
        var col = m.color || DEFCOL[m.type], on = m.id === S.sel, w = on ? 4 : 2.5, nm = m.name ? m.name + ': ' : '';
        out += '<g data-pm-item="' + esc(m.id) + '">';
        if (C().isDrawn(m)) out += markSvg(m, on);   /* patch PLANMARK */
        else if (m.type === 'note') { var s = toScreen(m.pts[0]); out += '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="10" fill="' + (on ? '#0F172A' : '#FDE68A') + '" stroke="#0F172A" stroke-width="1.5"/><text x="' + s[0] + '" y="' + (s[1] + 1) + '" font-size="12" text-anchor="middle" dominant-baseline="middle">📝</text>'; if (m.text) out += '<text x="' + s[0] + '" y="' + (s[1] - 20) + '" font-size="12" font-weight="700" fill="#0F172A" stroke="#fff" stroke-width="4" paint-order="stroke" text-anchor="middle">' + esc(String(m.text).slice(0, 40)) + '</text>'; }
        else if (m.type === 'highlight') { var rh = C().ring(m); out += '<polygon points="' + rh.map(sc).join(' ') + '" fill="' + col + '" fill-opacity=".35" stroke="' + col + '" stroke-width="' + (on ? 3 : 1.5) + '"/>';
          if (m.text) { var sh = toScreen(rh[0]); out += '<text x="' + sh[0].toFixed(1) + '" y="' + (sh[1] - 8).toFixed(1) + '" font-size="12" font-weight="700" fill="#0F172A" stroke="#fff" stroke-width="4" paint-order="stroke">' + esc(String(m.text).slice(0, 50)) + '</text>'; } }
        else if (m.type === 'count') { m.pts.forEach(function (p, i) { var s2 = toScreen(p); out += '<circle cx="' + s2[0] + '" cy="' + s2[1] + '" r="' + (on ? 10 : 8) + '" fill="' + col + '" fill-opacity=".9" stroke="#fff" stroke-width="2"/><text x="' + s2[0] + '" y="' + (s2[1] + .5) + '" font-size="10" font-weight="800" fill="#fff" text-anchor="middle" dominant-baseline="middle">' + (i + 1) + '</text>'; }); var s3 = toScreen(m.pts[0]); out += '<text x="' + s3[0] + '" y="' + (s3[1] - 16) + '" font-size="13" font-weight="700" fill="#0F172A" stroke="#fff" stroke-width="4" paint-order="stroke" text-anchor="middle">' + esc(nm + m.pts.length + ' EA') + '</text>'; }
        else if (m.type === 'line' || m.type === 'wall') { out += '<polyline points="' + m.pts.map(sc).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linejoin="round"' + (m.type === 'wall' ? ' stroke-dasharray="10 3"' : '') + '/>'; m.pts.forEach(function (p) { var s4 = toScreen(p); out += '<circle cx="' + s4[0] + '" cy="' + s4[1] + '" r="3.5" fill="' + col + '"/>'; });
          var a = m.pts[Math.floor((m.pts.length - 1) / 2)], b = m.pts[Math.floor((m.pts.length - 1) / 2) + 1] || a; out += label([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nm + C().mainText(m, P), col); }
        else { var r = C().ring(m); out += '<polygon points="' + r.map(sc).join(' ') + '" fill="' + (m.type === 'perimeter' ? 'none' : col) + '" fill-opacity=".16" stroke="' + col + '" stroke-width="' + w + '"/>';
          (m.deducts || []).forEach(function (d) { out += '<polygon points="' + d.map(sc).join(' ') + '" fill="#fff" fill-opacity=".75" stroke="#B91C1C" stroke-width="2" stroke-dasharray="6 4"/>'; });
          out += label(m.type === 'perimeter' ? [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2] : C().centroid(r), nm + C().mainText(m, P), col); }   /* a perimeter's label sits on its first side, clear of an area's */
        if (on && !RO && S.tool === 'pan' && !/^(count|pen|marker|text)$/.test(m.type)) (m.pts || []).forEach(function (p) { var sv = toScreen(p); out += '<rect data-pm-handle="1" x="' + (sv[0] - 6).toFixed(1) + '" y="' + (sv[1] - 6).toFixed(1) + '" width="12" height="12" fill="#fff" stroke="#0F172A" stroke-width="2"/>'; });
        out += '</g>';
      });
      var pend = S.tool === 'scale' ? (S.calibPts || []) : S.pend;
      if (pend.length && S.tool === 'highlight') { var a0 = pend[0], b0 = S.hover || a0; out += '<polygon points="' + [[a0[0], a0[1]], [b0[0], a0[1]], [b0[0], b0[1]], [a0[0], b0[1]]].map(sc).join(' ') + '" fill="#FACC15" fill-opacity=".3" stroke="#0F172A" stroke-width="1.5" stroke-dasharray="6 4"/>'; pend = []; }
      if (pend.length) {
        var pc = S.tool === 'scale' ? '#DC2626' : S.tool === 'deduct' ? '#B91C1C' : '#0F172A', all = pend.concat(S.hover && (S.tool !== 'scale' || pend.length < 2) ? [S.hover] : []);
        out += '<polyline points="' + all.map(sc).join(' ') + '" fill="none" stroke="' + pc + '" stroke-width="2.5" stroke-dasharray="7 4"/>';
        pend.forEach(function (p, i) { var s5 = toScreen(p); out += '<circle cx="' + s5[0] + '" cy="' + s5[1] + '" r="' + (i === 0 && pend.length >= 3 ? 8 : 5) + '" fill="' + pc + '" fill-opacity=".85"/>'; });
        if (P && S.tool !== 'scale' && all.length >= 2) { var len = C().pathLen(all) / P; out += label(all[all.length - 1], C().fmtFtIn(len), pc); }
      }
      return out;
    }

    /* ── scale ── */
    function setScale(v, label, src, pickOnly) {
      if (!(v > 0) || RO) return;
      var all = root.querySelector('[data-pm-allsheets]'), every = all ? all.checked : false;
      change(function (doc) {
        var list = [S.pg]; if (every) for (var i = 1; i <= S.n; i++) if (i !== S.pg && !(doc.pages[i] && doc.pages[i].ppf)) list.push(i);
        list.forEach(function (n) {
          var old = +(doc.pages[n] && doc.pages[n].ppf) || 0;
          /* patch PLANTAKEOFF: a corrected scale → the measurements made with the old one are worked out again with the new one
             (picking another of the sheet's own scales for a detail does not change what was measured before) */
          if (!pickOnly) doc.items.forEach(function (m) { if (m.page === n && m.ppf && old && Math.abs(m.ppf - old) < 1e-9) { m.ppf = v; m.scale = label; } });
          doc.pages[n] = Object.assign({}, doc.pages[n] || {}, { ppf: v, label: label, src: src || 'list', ok: true });
        });
      });
      Object.keys(thumbs).forEach(function (k) { updSheet(+k); });
      S.calibPts = null; S.tool = 'pan'; S.panel = ''; renderTools(); renderHint(); renderPanel(); renderTop(); showSug(); draw();
    }

    /* ── the side panel: scale · the open measurement · the totals ── */
    function field(label, input) { return h('label', { style: 'display:block;margin-top:6px' }, [h('span', { class: 'gcpm-mute', text: label }), input]); }
    function renderPanel(focus) {
      if (!RO && S.doc.items.some(function (m) { return m.type === 'text' && m.id !== S.sel && !String(m.text || '').trim(); })) { S.doc.items = S.doc.items.filter(function (m) { return m.type !== 'text' || m.id === S.sel || String(m.text || '').trim(); }); S.dirty = true; queueSave(); draw(); }   /* patch PLANMARK: words never typed → no empty box left */
      panel.innerHTML = '';
      var mode = S.panel === 'scale' || S.tool === 'scale' ? 'scale' : S.panel === 'list' && S.list ? 'list' : S.panel === 'dl' ? 'dl' : S.sel && itemById(S.sel) && S.panel !== 'totals' ? 'item' : 'totals';
      panel.setAttribute('data-pm-mode', mode);
      panel.classList.toggle('min', narrow() && mode === 'totals' && S.panel !== 'totals');
      if (mode === 'scale') return scalePanel(focus);
      if (mode === 'item') return itemPanel(itemById(S.sel), focus);
      if (mode === 'list') return listPanel();
      if (mode === 'dl') return dlPanel();
      totalsPanel();
    }
    function scalePanel(focus) {
      var pi = pageInfo(), d = S.sug[S.pg];
      panel.appendChild(h('h4', { text: '📐 ' + t.pickScale }));
      panel.appendChild(h('div', { class: 'gcpm-mute', text: t.current + ' ' + sheetName(S.pg) + ' — ' + (ppf() ? pi.label : t.noScale) }));
      if (d) panel.appendChild(h('div', { style: 'margin:8px 0;padding:8px;border:2px solid #D4A017;border-radius:8px;background:#FFF7E0' }, [h('div', { text: t.found + ' ' + d.label }),
        h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-sugok2': '1', style: 'margin-top:6px', text: t.use, on: { click: function () { setScale(d.ppf, d.label, 'sheet'); } } })]));
      if (pdfMode) {
        [['arch', t.arch], ['eng', t.eng]].forEach(function (g) {
          panel.appendChild(h('h4', { text: g[1] }));
          panel.appendChild(h('div', { class: 'gcpm-chips' }, C().SCALES.filter(function (s) { return s.kind === g[0]; }).map(function (s) {
            return h('button', { type: 'button', class: 'gcpm-b' + (pi.label === s.label ? ' on' : ''), 'data-pm-preset': s.label, text: s.label, on: { click: function () { setScale(s.ppf, s.label, 'list'); } } });
          })));
        });
        panel.appendChild(h('h4', { text: t.custom }));
        var pin = h('input', { class: 'gcpm-in', inputmode: 'decimal', placeholder: '1/8"', 'data-pm-cpaper': '1', style: 'width:42%' }), pft = h('input', { class: 'gcpm-in', inputmode: 'decimal', placeholder: "1'", 'data-pm-cfeet': '1', style: 'width:42%' });
        panel.appendChild(h('div', { class: 'gcpm-mute', text: t.customHint }));
        panel.appendChild(h('div', { style: 'display:flex;gap:6px;align-items:center' }, [pin, h('b', { text: '=' }), pft]));
        panel.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-cset': '1', text: t.setIt, on: { click: function () {
          var paper = C().parseFraction(String(pin.value).replace(/["\s]+$/g, '').replace(/"/g, '')), ft = C().parseLen(pft.value);
          if (paper > 0 && ft > 0) setScale(paper * 72 / ft, String(pin.value).replace(/"?$/, '"') + '=' + C().fmtFtIn(ft).replace(/ 0"$/, ''), 'custom');
        } } }));
      }
      panel.appendChild(h('h4', { text: t.calib }));
      if (!S.calibPts || S.calibPts.length < 2) {
        panel.appendChild(h('div', { class: 'gcpm-mute', text: t.calibHint }));
        panel.appendChild(h('button', { type: 'button', class: 'gcpm-b' + (S.calibPts ? ' on' : ''), 'data-pm-calib': '1', text: '📏 ' + t.calib, on: { click: function () { S.calibPts = []; renderHint(); renderPanel(); showSug(); if (narrow()) panel.classList.add('min'); } } }));
      } else {
        var px = C().dist(S.calibPts[0], S.calibPts[1]), inp = h('input', { class: 'gcpm-in', 'data-pm-known': '1', placeholder: t.realLen });
        var go = function () { var ft = C().parseLen(inp.value); if (ft > 0 && px > 0) var v = px / ft, near = C().SCALES.filter(function (x) { return Math.abs(x.ppf - v) / x.ppf < 0.01; })[0]; setScale(v, near ? near.label + ' (calibrated)' : (72 / v).toFixed(2) + ' ft per inch (calibrated)', 'calibrated'); };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        panel.appendChild(h('div', { class: 'gcpm-mute', text: '✓ ' + (px / 72).toFixed(3) + '" on paper' }));
        panel.appendChild(inp);
        panel.appendChild(h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-knownset': '1', text: t.setIt, on: { click: go } }));
        if (focus === 'known') setTimeout(function () { try { inp.focus(); } catch (e) {} }, 0);
      }
      if (S.n > 1) panel.appendChild(h('label', { style: 'display:flex;gap:6px;align-items:center;margin-top:10px' }, [h('input', { type: 'checkbox', 'data-pm-allsheets': '1' }), t.allSheets]));
      panel.appendChild(h('div', { style: 'margin-top:10px' }, [h('button', { type: 'button', class: 'gcpm-b', text: t.cancel, on: { click: function () { pickTool('pan'); } } })]));
    }
    function fillQty(el, m) {
      var P = +m.ppf || ppf(m.page), x = C().measure(m, P), F = C(), parts = [];
      if (m.type === 'count') parts.push(x.ea + ' EA');
      else if (m.type === 'highlight') parts.push('🖍 ' + t.highlight);
      else if (C().isDrawn(m)) { if (m.note) parts.push(m.note); }
      else if (m.type !== 'note' && !P) parts.push(t.noScale);
      else if (m.type === 'line' || m.type === 'perimeter' || m.type === 'wall') { parts.push(F.fmtFtIn(x.lf) + ' (' + F.num(x.lf) + ' LF)'); if (x.wallSf) parts.push(F.fmtSf(x.wallSf) + ' ' + t.wallSf); }
      else if (m.type !== 'note') { if (x.slopedSf != null) parts.push(F.fmtSf(x.slopedSf) + ' ' + t.sloped + ' · ' + F.fmtSq(x.slopedSf)); else parts.push(F.fmtSf(x.sf) + ' · ' + F.fmtSq(x.sf));
        if (x.deductSf) parts.push(t.gross + ' ' + F.fmtSf(x.grossSf) + ' − ' + F.fmtSf(x.deductSf)); if (x.slopedSf != null) parts.push(t.plan + ' ' + F.fmtSf(x.sf) + ' × ' + x.pitchFactor.toFixed(4));
        parts.push(F.fmtFtIn(x.lf) + ' ' + t.perimeter.toLowerCase()); }
      el.innerHTML = ''; parts.forEach(function (p, i) { el.appendChild(h('div', { style: i ? 'font-size:14px;font-weight:600;color:#334155' : '', text: p })); });
      var fe = panel.querySelector('[data-pm-factor]'); if (fe) { var ok = m.pitch && F.parsePitch(m.pitch); fe.setAttribute('data-pm-factor', ok ? F.pitchFactor(m.pitch).toFixed(4) : ''); fe.textContent = ok ? t.factor + ': ' + F.pitchFactor(m.pitch).toFixed(4) : ''; }
    }
    function itemPanel(m, focus) {
      var P = ppf(m.page), F = C();
      panel.appendChild(h('h4', { text: ('pitch' in m ? t.roof : t[m.type === 'rect' ? 'area' : m.type]) + (m.page !== S.pg ? ' · ' + sheetName(m.page) : '') }));
      var qel = h('div', { class: 'gcpm-big', 'data-pm-qty': '1' }); panel.appendChild(qel); fillQty(qel, m);
      if (m.scale) panel.appendChild(h('div', { class: 'gcpm-mute', 'data-pm-usedscale': m.scale, text: '📐 ' + t.usedScale + ' ' + m.scale }));
      var ro = RO, set = function (k) { return function (e) { var v = e.target.value; change(function () { m[k] = v; }, true, true); }; };
      var undoOnce = function () { S.undo.push(snap()); S.redo = []; };
      function inp(k, ph, attrs) { var el = h('input', Object.assign({ class: 'gcpm-in', placeholder: ph, value: m[k] == null ? '' : m[k], disabled: ro, 'data-pm-f': k }, attrs || {})); el.addEventListener('focus', undoOnce); el.addEventListener('input', set(k)); return el; }
      if (C().isDrawn(m)) {   /* patch PLANMARK: words, color, letter size */
        if (m.type === 'text') { var tat = h('textarea', { class: 'gcpm-in', rows: 2, 'data-pm-f': 'text', disabled: ro }); tat.value = m.text || ''; tat.addEventListener('focus', undoOnce); tat.addEventListener('input', set('text')); panel.appendChild(field(t.text, tat));
          if (focus === 'text') setTimeout(function () { tat.focus(); }, 0); }
        if (!ro) { var szB = function (k, f) { return h('button', { type: 'button', class: 'gcpm-b', 'data-pm-size': k, text: t[k], on: { click: function () { change(function () { m.size = Math.round(Math.max(0.5, (+m.size || 18) * f) * 10) / 10; }); } } }); };
          panel.appendChild(h('div', { class: 'gcpm-chips', style: 'margin:8px 0' }, MARKCOL.map(function (c) { return h('button', { type: 'button', class: 'gcpm-mk' + ((m.color || '') === c ? ' on' : ''), 'data-pm-color': c, style: 'background:' + c, 'aria-label': t.color + ' ' + c, on: { click: function () { change(function () { m.color = c; }); } } }); }).concat(m.type === 'text' ? [szB('smaller', 1 / 1.25), szB('bigger', 1.25)] : []))); }
      }
      else if (m.type === 'highlight') { var tah = h('textarea', { class: 'gcpm-in', rows: 3, 'data-pm-f': 'text', disabled: ro }); tah.value = m.text || ''; tah.addEventListener('focus', undoOnce); tah.addEventListener('input', set('text')); panel.appendChild(field(t.text, tah)); if (focus === 'text') setTimeout(function () { tah.focus(); }, 0);
        if (!ro) panel.appendChild(field(t.color, h('div', { class: 'gcpm-chips', style: 'margin-top:4px' }, COLORS.map(function (c) { return h('button', { type: 'button', class: 'gcpm-sw' + ((m.color || DEFCOL[m.type]) === c ? ' on' : ''), 'data-pm-color': c, style: 'background:' + c, 'aria-label': c, on: { click: function () { change(function () { m.color = c; }); } } }); })))); }
      else if (m.type === 'note') { var ta = h('textarea', { class: 'gcpm-in', rows: 3, 'data-pm-f': 'text', disabled: ro }); ta.value = m.text || ''; ta.addEventListener('focus', undoOnce); ta.addEventListener('input', set('text')); panel.appendChild(field(t.note, ta)); if (focus === 'text') setTimeout(function () { ta.focus(); }, 0); }
      else {
        var names = []; S.doc.items.forEach(function (i) { if (i.name && names.indexOf(i.name) < 0) names.push(i.name); });
        var dl = h('datalist', { id: 'gcpm-names' }, names.map(function (n) { return h('option', { value: n }); }));
        panel.appendChild(field(t.name, inp('name', t.name, { list: 'gcpm-names' }))); panel.appendChild(dl);
        if (m.type === 'line' || m.type === 'wall' || m.type === 'perimeter') { var hi = inp('height', t.height, { inputmode: 'decimal' }); hi.addEventListener('input', function () { var v = parseFloat(hi.value); change(function () { if (v > 0) m.height = v; else delete m.height; }, true, true); }); panel.appendChild(field(t.height, hi)); if (focus === 'height') setTimeout(function () { hi.focus(); }, 0); }
        if (m.type === 'area' || m.type === 'rect') {
          var pi2 = inp('pitch', t.pitch, { inputmode: 'text' }); panel.appendChild(field(t.pitch, pi2));
          var pp = m.pitch && F.parsePitch(m.pitch); panel.appendChild(h('div', { class: 'gcpm-mute', 'data-pm-factor': pp ? F.pitchFactor(m.pitch).toFixed(4) : '', text: pp ? t.factor + ': ' + F.pitchFactor(m.pitch).toFixed(4) : '' }));
          if (focus === 'pitch') setTimeout(function () { pi2.focus(); }, 0);
          if (!ro) panel.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-deduct': '1', style: 'margin-top:6px', text: t.deduct, on: { click: function () { var id = m.id; S.tool = 'deduct'; S.pend = []; S.deductFor = id; renderTools(); renderHint(); draw(); if (narrow()) panel.classList.add('min'); } } }));
          (m.deducts || []).forEach(function (d, i) { panel.appendChild(h('div', { class: 'gcpm-row' }, [h('span', { class: 'g', text: t.deducts + ' ' + (i + 1) + ': ' + (P ? F.fmtSf(F.shoelace(d) / (P * P)) : '') }),
            ro ? null : h('button', { type: 'button', class: 'gcpm-b red', text: '🗑', on: { click: function () { change(function () { m.deducts.splice(i, 1); }); } } })])); });
        }
        if (!ro) panel.appendChild(field(t.color, h('div', { class: 'gcpm-chips', style: 'margin-top:4px' }, COLORS.map(function (c) { return h('button', { type: 'button', class: 'gcpm-sw' + ((m.color || DEFCOL[m.type]) === c ? ' on' : ''), 'data-pm-color': c, style: 'background:' + c, 'aria-label': c, on: { click: function () { change(function () { m.color = c; }); } } }); }))));
        var nt = h('textarea', { class: 'gcpm-in', rows: 2, 'data-pm-f': 'note', disabled: ro }); nt.value = m.note || ''; nt.addEventListener('focus', undoOnce); nt.addEventListener('input', set('note')); panel.appendChild(field(t.notes, nt));
      }
      if (!ro && S.list && !C().isMark(m)) {   /* patch PLANTAKEOFF: one tap → their material list */
        var onL = S.list.rows.filter(function (r) { return r.src && r.src.mid === m.id && r.src.file === file.name; })[0];
        panel.appendChild(h('button', { type: 'button', class: 'gcpm-b gold', 'data-pm-tolist': '1', style: 'margin-top:8px;width:100%', disabled: !C().toRow(m, P, file.name, sheetName(m.page)) || (m.type !== 'count' && !P), text: onL ? t.onList : t.toList, on: { click: function () { addToList(m); } } }));
      }
      if (!ro && m.type !== 'count') panel.appendChild(h('div', { class: 'gcpm-mute', style: 'margin-top:6px', text: '✥ ' + t.moveHint }));
      panel.appendChild(h('div', { style: 'display:flex;gap:6px;margin-top:8px' }, [
        h('button', { type: 'button', class: 'gcpm-b pri', 'data-pm-done': '1', style: 'flex:1', text: t.done, on: { click: function () { S.sel = null; renderPanel(); draw(); } } }),
        ro ? null : h('button', { type: 'button', class: 'gcpm-b red', 'data-pm-del': '1', text: t.del, on: { click: function () { del(m.id); } } })]));
    }
    function del(id) { change(function (doc) { doc.items = doc.items.filter(function (m) { return m.id !== id; }); }); if (S.sel === id) S.sel = null; if (S.countId === id) S.countId = null; renderPanel(); draw(); }
    function totalsPanel() {
      var F = C(), bt = F.byTool(S.doc), cards = [];
      if (narrow()) panel.appendChild(h('div', { style: 'text-align:right' }, [h('button', { type: 'button', class: 'gcpm-b', text: '✕', on: { click: function () { S.panel = ''; renderPanel(); renderTop(); if (!S.pend.length) fit(); } } })]));
      panel.appendChild(h('h4', { text: t.byTool }));
      [['line', t.line, bt.line ? F.fmtFtIn(bt.line) : '', bt.line ? F.num(bt.line) + ' LF' : ''], ['perimeter', t.perimeter, bt.perimeter ? F.fmtFtIn(bt.perimeter) : '', bt.perimeter ? F.num(bt.perimeter) + ' LF' : ''],
        ['area', t.area, bt.area ? F.fmtSf(bt.area) : '', bt.area ? F.fmtSq(bt.area) : ''], ['roof', t.roof, bt.roof ? F.fmtSf(bt.roof) : '', bt.roof ? F.fmtSq(bt.roof) : ''],
        ['wall', t.wall, bt.wall ? F.fmtSf(bt.wall) : '', bt.wallLf ? F.num(bt.wallLf) + ' LF' : ''], ['count', t.count, bt.count ? bt.count + ' EA' : '', '']].forEach(function (r) {
        if (r[2]) cards.push(h('div', { 'data-pm-tot': r[0] }, [h('span', { class: 'gcpm-mute', text: r[1] }), h('b', { text: r[2] }), r[3] ? h('span', { class: 'gcpm-mute', text: r[3] }) : null]));
      });
      if (cards.length) panel.appendChild(h('div', { class: 'gcpm-tot' }, cards)); else panel.appendChild(h('div', { class: 'gcpm-mute', text: RO ? '—' : t.none }));
      var tn = F.totals([S.doc]);
      if (tn.length) { panel.appendChild(h('h4', { text: t.byName })); tn.forEach(function (r) { panel.appendChild(h('div', { class: 'gcpm-row', 'data-pm-total': r.name + '|' + r.unit }, [h('span', { class: 'g', text: r.name }), h('b', { text: F.num(r.qty) + ' ' + r.unit })])); }); }
      panel.appendChild(h('div', { style: 'display:flex;gap:6px;margin:10px 0' }, [
        h('button', { type: 'button', class: 'gcpm-b', 'data-pm-csv': '1', disabled: !S.doc.items.length, text: t.csv, on: { click: exportCsv } }),
        h('button', { type: 'button', class: 'gcpm-b', 'data-pm-pdf': '1', disabled: !S.doc.items.length, text: t.pdf, on: { click: exportPdf } })]));
      if (S.doc.items.length) {
        panel.appendChild(h('h4', { text: t.items }));
        S.doc.items.filter(C().listed).forEach(function (m) {
          panel.appendChild(h('div', { class: 'gcpm-row', 'data-pm-row': m.id }, [h('span', { style: 'width:10px;height:10px;border-radius:3px;flex:none;background:' + (m.color || DEFCOL[m.type]) }),
            h('button', { type: 'button', class: 'g', style: 'text-align:left;background:none;border:0;padding:0;color:#0F172A', on: { click: function () { S.panel = ''; S.tool = 'pan'; renderTools(); renderHint(); if (m.page !== S.pg) { showPage(m.page); setTimeout(function () { select(m.id); }, 400); } else select(m.id); } } },
              [h('b', { text: m.type === 'text' ? '🔤 ' + String(m.text || '').slice(0, 50) : m.type === 'note' ? '📝 ' + String(m.text || '').slice(0, 50) : m.type === 'highlight' ? '🖍 ' + String(m.text || t.highlight).slice(0, 50) : (m.name || C().TOOL_NAMES[m.type]) }), h('span', { text: C().isMark(m) ? '' : ' · ' + C().mainText(m, ppf(m.page)) }), h('span', { class: 'gcpm-mute', text: ' · ' + sheetName(m.page) }),
                m.note ? h('div', { class: 'gcpm-mute', text: m.note }) : null]),
            RO ? null : h('button', { type: 'button', class: 'gcpm-b red', 'aria-label': 'delete', text: '🗑', on: { click: function () { del(m.id); } } })]));
        });
      }
    }
    function docOut() { var d = JSON.parse(JSON.stringify(S.doc)); Object.keys(d.pages).forEach(function (k) { d.pages[k].sheet = sheetName(+k); }); for (var i = 1; i <= S.n; i++) if (!d.pages[i]) d.pages[i] = { sheet: sheetName(i) }; return d; }
    var base = function () { return 'takeoff-' + String(file.name || 'plan').replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.-]+/g, '_'); };
    function exportCsv() { download(base() + '.csv', C().csv(docOut(), file.name), 'text/csv'); }
    function exportPdf() { download(base() + '.pdf', bytes(C().pdfSummary(docOut(), { fileName: file.name, who: opts.ownerLabel || '' })), 'application/pdf'); }
    /* ── patch PLANTAKEOFF: the material list, the downloads ── */
    function rid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function addToList(m) {
      var r = C().toRow(m, ppf(m.page), file.name, sheetName(m.page)); if (!r) return;
      listChange(function (L) {
        var old = L.rows.filter(function (x) { return x.src && x.src.mid === m.id && x.src.file === file.name; })[0];
        if (old) { old.qty = r.qty; old.unit = r.unit; old.src = r.src; if (!old.item) old.item = r.item; } else L.rows.push(Object.assign({ id: rid() }, r));
      }, true);
      toast(t.added);
    }
    function listPanel() {
      var L = S.list, F = C();
      if (narrow()) panel.appendChild(h('div', { style: 'text-align:right' }, [h('button', { type: 'button', class: 'gcpm-b', text: '✕', on: { click: function () { S.panel = ''; renderPanel(); renderTop(); } } })]));
      panel.appendChild(h('h4', { text: '📋 ' + t.list }));
      if (!L.rows.length) panel.appendChild(h('div', { class: 'gcpm-mute', 'data-pm-listempty': '1', text: t.noRows }));
      L.rows.forEach(function (r, i) {
        var tot = h('span', { class: 'gcpm-mute', 'data-pm-lwaste': r.id });
        var upd = function () { tot.textContent = +r.waste ? '= ' + F.num(F.withWaste(r)) + ' ' + (r.unit || '') + ' ' + t.withWaste : ''; };
        var inp = function (k, ph, attrs, num) { var el = h('input', Object.assign({ class: 'gcpm-in', placeholder: ph, value: r[k] == null ? '' : r[k], 'data-pm-l': k }, attrs || {}));
          el.addEventListener('input', function () { var v = el.value; listChange(function () { r[k] = num ? (parseFloat(v) || 0) : v; }); upd(); }); return el; };
        var unit = h('select', { class: 'gcpm-in', 'data-pm-l': 'unit', style: 'width:auto;flex:none' }, (UNITS.indexOf(r.unit) < 0 && r.unit ? [r.unit] : []).concat(UNITS).map(function (u) { var o = h('option', { value: u, text: u }); if (u === r.unit) o.selected = true; return o; }));
        unit.addEventListener('change', function () { var v = unit.value; listChange(function () { r.unit = v; }); upd(); });
        var card = h('div', { 'data-pm-lrow': r.id, style: 'border:1px solid #E2E8F0;border-radius:10px;padding:6px 8px;margin:6px 0;background:#F8FAFC' }, [
          inp('item', t.item),
          h('div', { style: 'display:flex;gap:6px;align-items:center' }, [inp('qty', t.qty, { inputmode: 'decimal', style: 'flex:1;min-width:0' }, true), unit,
            inp('waste', t.waste, { inputmode: 'decimal', style: 'width:84px;flex:none', title: t.waste }, true), h('span', { class: 'gcpm-mute', text: '%' })]),
          tot, inp('notes', t.notes),
          h('div', { style: 'display:flex;gap:6px;align-items:center;margin-top:4px' }, [
            r.src && r.src.file ? h('button', { type: 'button', class: 'g', 'data-pm-lsrc': r.id, style: 'flex:1;text-align:left;background:none;border:0;padding:0;color:#2563EB;font-size:12px', text: '📍 ' + t.from + ' ' + (r.src.file === file.name ? '' : r.src.file + ' · ') + (r.src.label || ('p. ' + r.src.page)),
              on: { click: function () { if (r.src.file !== file.name) return; S.panel = ''; if (r.src.page !== S.pg) { showPage(r.src.page); setTimeout(function () { if (itemById(r.src.mid)) select(r.src.mid); }, 400); } else if (itemById(r.src.mid)) select(r.src.mid); else renderPanel(); } } }) : h('span', { style: 'flex:1' }),
            h('button', { type: 'button', class: 'gcpm-b red', 'data-pm-ldel': r.id, 'aria-label': 'delete', text: '🗑', on: { click: function () { listChange(function (x) { x.rows.splice(i, 1); }, true); } } })])]);
        upd(); panel.appendChild(card);
      });
      panel.appendChild(h('button', { type: 'button', class: 'gcpm-b', 'data-pm-ladd': '1', text: t.addRow, on: { click: function () { listChange(function (x) { x.rows.push({ id: rid(), item: '', qty: 0, unit: 'EA', waste: 0, notes: '' }); }, true); var f = panel.querySelectorAll('[data-pm-l="item"]'); if (f.length) try { f[f.length - 1].focus(); } catch (e) {} } } }));
      var jn = h('textarea', { class: 'gcpm-in', rows: 4, 'data-pm-jobnotes': '1' }); jn.value = L.notes || '';
      jn.addEventListener('input', function () { var v = jn.value; listChange(function (x) { x.notes = v; }); });
      panel.appendChild(field('📝 ' + t.jobNotes, jn));
      panel.appendChild(h('div', { style: 'display:flex;gap:6px;margin:10px 0;flex-wrap:wrap' }, [
        h('button', { type: 'button', class: 'gcpm-b', 'data-pm-listcsv': '1', text: t.dlListCsv, on: { click: dlListCsv } }),
        h('button', { type: 'button', class: 'gcpm-b', 'data-pm-listpdf': '1', text: t.dlList, on: { click: dlListPdf } })]));
    }
    function dlPanel() {
      if (narrow()) panel.appendChild(h('div', { style: 'text-align:right' }, [h('button', { type: 'button', class: 'gcpm-b', text: '✕', on: { click: function () { S.panel = ''; renderPanel(); renderTop(); } } })]));
      panel.appendChild(h('h4', { text: '⬇ ' + t.dls }));
      var b = function (k, txt, fn, dis) { return h('button', { type: 'button', class: 'gcpm-b', 'data-pm-dlx': k, disabled: !!dis, style: 'display:block;width:100%;text-align:left;margin:6px 0', text: txt, on: { click: fn } }); };
      panel.appendChild(b('marked', RO ? t.dlTheirs : t.dlMarked, dlMarked));   /* patch PLANMARK: with the marks first */
      panel.appendChild(b('plans', t.dlPlans, dlClean));
      panel.appendChild(b('notes', t.dlNotes, dlNotes));
      panel.appendChild(b('notescsv', t.dlNotesCsv, dlNotesCsv));
      if (S.list) { panel.appendChild(b('list', t.dlList, dlListPdf)); panel.appendChild(b('listcsv', t.dlListCsv, dlListCsv)); }
    }
    function jobName() { return opts.jobName || ''; }
    function allDocs() { var cur = docOut(); cur.file = { name: file.name, type: file.type || '' }; return [cur].concat((S.jobDocs || []).map(function (d) { var p2 = JSON.parse(JSON.stringify(d.pages || {})); return { file: d.file, pages: p2, items: d.items || [] }; })); }
    function dlListCsv() { download('material-list-' + base().replace(/^takeoff-/, '') + '.csv', C().listCsv(S.list || { rows: [] }), 'text/csv'); }
    function dlListPdf() { download('material-list-' + base().replace(/^takeoff-/, '') + '.pdf', bytes(C().listPdf(S.list || { rows: [] }, { who: opts.ownerLabel || '', job: jobName() })), 'application/pdf'); }
    function dlNotes() { download('my-notes-' + base().replace(/^takeoff-/, '') + '.pdf', bytes(C().notesPdf(allDocs(), S.list, { who: opts.ownerLabel || '', job: jobName() })), 'application/pdf'); }
    function dlNotesCsv() { download('my-notes-' + base().replace(/^takeoff-/, '') + '.csv', C().notesCsv(allDocs()), 'text/csv'); }
    function dlClean() {
      if (opts.onDownload) { try { opts.onDownload(); } catch (e) {} return; }
      var u = String(file.url || ''); if (!u) return;
      if (/\/storage\/v1\/object\/sign\//.test(u)) { var a = h('a', { href: u + (u.indexOf('?') > -1 ? '&' : '?') + 'download=' + encodeURIComponent(file.name || 'plans.pdf'), download: file.name || '' }); document.body.appendChild(a); a.click(); a.remove(); return; }
      planBytes().then(function (b2) { download(file.name || 'plans.pdf', b2, pdfMode ? 'application/pdf' : 'image/png'); }).catch(function () { toast(t.loadErr); });
    }
    /* the plan's bytes from what is already open (pdf.js reads the rest of a range-loaded PDF itself; a picture → PNG) — no fetch here */
    function planBytes() {
      if (pdfMode) return pdf ? pdf.getData() : Promise.reject(new Error('not loaded'));
      return new Promise(function (res, rej) { if (!img) return rej(new Error('not loaded')); var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
        c.toBlob(function (bl) { if (!bl) return rej(new Error('png')); bl.arrayBuffer().then(function (ab) { c.width = c.height = 0; res(new Uint8Array(ab)); }, rej); }, 'image/png'); });
    }
    function wa(x) { return String(x == null ? '' : x).replace(/[—–]/g, '-').replace(/[‘’′]/g, "'").replace(/[“”″]/g, '"').replace(/[^\x20-\x7e\xa0-\xff]/g, '?'); }
    function hexRgb(P, c) { var m = /^#?([0-9a-f]{6})$/i.exec(c || '') || [0, '2563EB'], n = parseInt(m[1], 16); return P.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }
    /* every markup / measurement drawn onto a copy of the plan (+ the summary and the material list at the back) */
    function dlMarked() {
      var btn = panel.querySelector('[data-pm-dlx="marked"]'); if (btn) btn.disabled = true;
      toast(t.making);
      var P = null, out = null;
      return loadPdfLib().then(function (lib) { P = lib; return planBytes(); }).then(function (buf) {
        if (pdfMode) return P.PDFDocument.load(buf, { ignoreEncryption: true });
        return P.PDFDocument.create().then(function (d) {
          return d.embedPng(buf).then(function (im) { var pg = d.addPage([S.sizes[1].w, S.sizes[1].h]); pg.drawImage(im, { x: 0, y: 0, width: S.sizes[1].w, height: S.sizes[1].h }); return d; }); });
      }).then(function (d) { out = d; return Promise.all([out.embedFont(P.StandardFonts.Helvetica), out.embedFont(P.StandardFonts.HelveticaBold)]); }).then(function (fonts) {
        var pages = out.getPages(), byPage = {};
        S.doc.items.forEach(function (m) { (byPage[m.page] = byPage[m.page] || []).push(m); });
        return Object.keys(byPage).reduce(function (chain, k) {
          return chain.then(function () {
            var n = +k, pg = pages[n - 1]; if (!pg) return;
            var mapP = !pdfMode || !pdf ? Promise.resolve(function (p) { return [p[0], S.sizes[1].h - p[1]]; }) : pdf.getPage(n).then(function (pp) {
              var tr = pp.getViewport({ scale: 1 }).transform, a = tr[0], b = tr[1], c = tr[2], d = tr[3], e = tr[4], f = tr[5], det = a * d - b * c;
              return function (p) { var x = p[0] - e, y = p[1] - f; return [(d * x - c * y) / det, (-b * x + a * y) / det]; }; });
            return mapP.then(function (map) { drawOnPage(P, pg, byPage[k], map, ppf(n), fonts); });
          });
        }, Promise.resolve());
      }).then(function () {
        var extra = S.doc.items.some(C().listed) ? [C().pdfSummary(docOut(), { fileName: file.name, who: opts.ownerLabel || '' })] : [];   /* patch PLANMARK: only drawings → no empty summary page */
        if (S.list && (S.list.rows.length || S.list.notes)) extra.push(C().listPdf(S.list, { who: opts.ownerLabel || '', job: jobName() }));
        return extra.reduce(function (ch, x) { return ch.then(function () { return P.PDFDocument.load(bytes(x)).then(function (sd) { return out.copyPages(sd, sd.getPageIndices()).then(function (cp) { cp.forEach(function (pp) { out.addPage(pp); }); }); }); }); }, Promise.resolve());
      }).then(function () { return out.save(); }).then(function (u8) {
        download(String(file.name || 'plans').replace(/\.[a-z0-9]+$/i, '') + ' - with ' + (RO ? 'marks' : 'my marks') + '.pdf', u8, 'application/pdf'); if (btn) btn.disabled = false; if (toastEl) toastEl.style.display = 'none';
        try { window.__gcpmLastMarked = u8; } catch (e) {}
      }).catch(function (e) { try { console.warn('[planmeasure] marked pdf', e); } catch (x) {}
        return dlPng().then(function () { if (btn) btn.disabled = false; toast(t.pngMade); }, function () { if (btn) btn.disabled = false; toast(t.madeErr); }); });
    }
    /* patch PLANMARK: a PDF that cannot be written on (locked, damaged) → the sheet on screen as a picture, with the marks */
    function dlPng() {
      return new Promise(function (res, rej) {
        if (!S.size || !canvas.width) return rej(new Error('no sheet'));
        var W = canvas.width, H = canvas.height, v0 = S.view, r0 = S.doc.pages[S.pg], sel0 = S.sel, pend0 = S.pend, body;
        try { S.view = { z: W / S.size.w, x: 0, y: 0 }; S.doc.pages[S.pg] = Object.assign({}, r0 || {}, { rot: 0 }); S.sel = null; S.pend = []; body = svgOut(); }
        finally { S.view = v0; if (r0) S.doc.pages[S.pg] = r0; else delete S.doc.pages[S.pg]; S.sel = sel0; S.pend = pend0; }
        var im = new Image(), u = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '">' + body + '</svg>'], { type: 'image/svg+xml' }));
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('svg')); };
        im.onload = function () { var c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d'); x.drawImage(canvas, 0, 0); x.drawImage(im, 0, 0); URL.revokeObjectURL(u);
          c.toBlob(function (bl) { c.width = c.height = 0; if (!bl) return rej(new Error('png')); download(String(file.name || 'plans').replace(/\.[a-z0-9]+$/i, '') + ' - ' + sheetName(S.pg).replace(/[\\/:*?"<>|]+/g, ' ') + ' - with ' + (RO ? 'marks' : 'my marks') + '.png', bl, 'image/png'); res(); }, 'image/png'); };
        im.src = u;
      });
    }
    function drawOnPage(P, pg, items, map, P2, fonts) {
      var sz = pg.getSize(), fs = Math.max(8, Math.min(18, Math.min(sz.width, sz.height) / 110)), rotA = (pg.getRotation().angle || 0) % 360;
      var label = function (pt, txt, bold) { txt = wa(txt); if (!txt) return; var f = bold ? fonts[1] : fonts[0], w = f.widthOfTextAtSize(txt, fs), q = map(pt);
        if (!rotA) { pg.drawRectangle({ x: q[0] - w / 2 - 2, y: q[1] - fs * 0.35, width: w + 4, height: fs * 1.25, color: P.rgb(1, 1, 1), opacity: 0.85 }); pg.drawText(txt, { x: q[0] - w / 2, y: q[1], size: fs, font: f, color: P.rgb(0.06, 0.09, 0.16) }); }
        else pg.drawText(txt, { x: q[0], y: q[1], size: fs, font: f, color: P.rgb(0.06, 0.09, 0.16), rotate: P.degrees(rotA) }); };
      var poly = function (pts, col, fillOp, closedP, dash) { var q = pts.map(map); if (q.length < 2) return;
        var path = q.map(function (p, i) { return (i ? 'L ' : 'M ') + p[0].toFixed(2) + ' ' + (-p[1]).toFixed(2); }).join(' ') + (closedP ? ' Z' : '');
        var o = { x: 0, y: 0, borderColor: col, borderWidth: Math.max(1, fs / 6), borderOpacity: 0.95 }; if (closedP && fillOp) { o.color = col; o.opacity = fillOp; } if (dash) o.borderDashArray = [fs / 2, fs / 4];
        pg.drawSvgPath(path, o); };
      var js = P.pushGraphicsState && P.setLineJoin; if (js) pg.pushOperators(P.pushGraphicsState(), P.setLineJoin(1));   /* patch PLANMARK: round corners, as on the screen */
      items.forEach(function (m) {
        var col = hexRgb(P, m.color || DEFCOL[m.type]), nm = m.name ? m.name + ': ' : '';
        try {
          if (C().isDrawn(m)) {   /* patch PLANMARK: the same lines as on the screen */
            if (m.type === 'text') { var ts = +m.size || 18, ca = Math.cos(rotA * Math.PI / 180), sa = Math.sin(rotA * Math.PI / 180), o0 = map(m.pts[0]);
              String(m.text || '').split('\n').forEach(function (l, i) { var dy = -ts * (0.95 + i * 1.25), x1 = o0[0] - sa * dy, y1 = o0[1] + ca * dy, tw = wa(l); if (!tw) return;
                pg.drawText(tw, { x: x1, y: y1, size: ts, font: fonts[1], color: col, rotate: P.degrees(rotA) }); }); return; }
            C().markLines(m).forEach(function (l) { var q0 = l.pts.map(map); if (q0.length < 2) return;
              var o1 = { x: 0, y: 0, borderColor: col, borderWidth: +m.w || 2, borderOpacity: m.type === 'marker' ? 0.4 : 1, borderLineCap: P.LineCapStyle ? P.LineCapStyle.Round : 1 }; if (l.fill) o1.color = col;
              pg.drawSvgPath(q0.map(function (p, i) { return (i ? 'L ' : 'M ') + p[0].toFixed(2) + ' ' + (-p[1]).toFixed(2); }).join(' ') + (l.closed ? ' Z' : ''), o1); });
            return;
          }
          if (m.type === 'note') { var q = map(m.pts[0]); pg.drawCircle({ x: q[0], y: q[1], size: fs * 0.7, color: P.rgb(0.99, 0.9, 0.54), borderColor: P.rgb(0.06, 0.09, 0.16), borderWidth: 1 });
            var lines = wa(m.text || '').split('\n').slice(0, 8); lines.forEach(function (l, i) { label([m.pts[0][0], m.pts[0][1] - (fs * 1.6) - (lines.length - 1 - i) * fs * 1.3], l.slice(0, 80), i === 0); }); }
          else if (m.type === 'highlight') { poly(C().ring(m), col, 0.35, true); if (m.text) { var r0 = C().ring(m); label([(r0[0][0] + r0[1][0]) / 2, Math.min(r0[0][1], r0[2][1]) - fs], String(m.text).split('\n')[0].slice(0, 80), true); } }
          else if (m.type === 'count') { m.pts.forEach(function (p, i) { var q2 = map(p); pg.drawCircle({ x: q2[0], y: q2[1], size: fs * 0.6, color: col }); var tx = String(i + 1), w = fonts[1].widthOfTextAtSize(tx, fs * 0.7); pg.drawText(tx, { x: q2[0] - w / 2, y: q2[1] - fs * 0.25, size: fs * 0.7, font: fonts[1], color: P.rgb(1, 1, 1) }); });
            label([m.pts[0][0], m.pts[0][1] - fs * 1.6], nm + m.pts.length + ' EA', true); }
          else if (m.type === 'line' || m.type === 'wall') { poly(m.pts, col, 0, false, m.type === 'wall'); var a = m.pts[Math.floor((m.pts.length - 1) / 2)], b = m.pts[Math.floor((m.pts.length - 1) / 2) + 1] || a; label([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nm + C().mainText(m, P2), true); }
          else { var r = C().ring(m); poly(r, col, m.type === 'perimeter' ? 0 : 0.16, true); (m.deducts || []).forEach(function (d) { poly(d, P.rgb(0.73, 0.11, 0.11), 0, true, true); });
            label(m.type === 'perimeter' ? [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2] : C().centroid(r), nm + C().mainText(m, P2), true); }
          if (m.note && !C().isMark(m)) { var c0 = m.pts[0]; label([c0[0], c0[1] + fs * 1.6], String(m.note).split('\n')[0].slice(0, 80), false); }
        } catch (e) {}
      });
      if (js) pg.pushOperators(P.popGraphicsState());
    }
    var toastEl = null;
    function toast(s) { if (!toastEl) { toastEl = h('div', { 'data-pm-toast': '1', style: 'position:absolute;left:50%;transform:translateX(-50%);bottom:70px;background:#0F172A;color:#fff;padding:8px 14px;border-radius:8px;font-weight:600;z-index:9;max-width:90%' }); vp.appendChild(toastEl); } toastEl.textContent = s; toastEl.style.display = ''; clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2600); }

    /* ── open / close ── */
    function close() {
      if (closed) return; var fin = S.dirty ? doSave() : Promise.resolve();
      closed = true; document.removeEventListener('keydown', key); window.removeEventListener('resize', onResize); clearTimeout(hiT);
      root.remove(); if (pdf) try { pdf.destroy(); } catch (e) {}
      fin.then(function () { window.__gcBidDirty = false; }, function () {});
      if (opts.onClose) try { opts.onClose(); } catch (e) {}
    }
    if (S.mode === 'mark') S.tool = 'pen';
    renderTop(); renderTools(); renderHint(); renderPanel();
    Promise.resolve(opts.doc || (opts.load ? opts.load() : null)).then(function (d) {
      if (d && typeof d === 'object') { S.doc.pages = d.pages || {}; S.doc.items = Array.isArray(d.items) ? d.items : [];
        if (d.matList && typeof d.matList === 'object') S.list = { rows: Array.isArray(d.matList.rows) ? d.matList.rows : [], notes: String(d.matList.notes || '') };   /* patch PLANTAKEOFF: their own list (the bid site sends it) */
        if (Array.isArray(d.jobDocs)) S.jobDocs = d.jobDocs; }
    }, function () {}).then(function () { if (!S.list && !RO && opts.list !== false && opts.save) S.list = { rows: [], notes: '' }; S.loaded = true; renderTop(); renderPanel(); loadPlan(); });
    var handle = { close: close, state: function () { return S; }, toClient: toClient, toPage: toPage, save: doSave, root: root, showPage: showPage };
    window.GCPlanMeasure._last = handle;
    return handle;
  }

  /* load this viewer (and its math) from anywhere: GCPlanMeasure is ready → resolves */
  window.GCPlanMeasure = { open: open, version: 2, pdfjsVersion: PDFJS_VER, _last: null };
})();
