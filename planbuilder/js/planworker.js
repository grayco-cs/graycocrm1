// Web Worker: reads one sheet's drawing (planreader.sheetGeometry) off the page's thread, so a 150-sheet set never
// freezes the window. In: { id, sheet, fnArray, argsArray, OPS, vt }. Out: { id, out: the sheet's new fields }.
import { sheetGeometry } from './planreader.js';
import { setLayerNames } from './pdfvector.js';

self.onmessage = e => {
  const { id, sheet, fnArray, argsArray, OPS, vt, layerNames } = e.data;
  try {
    setLayerNames(layerNames || null);   /* + AUTOTAKEOFF: the PDF's layer names */
    sheetGeometry(sheet, fnArray, argsArray, OPS, vt);
    if (sheet.plan) delete sheet.plan.outside;   // a function: rebuilt on the page
    const out = {}; ['scan', 'scale', 'grid', 'plan', 'ceil', 'box', 'layer', 'pdfLayers', 'ocWalls', 'layerPlan', 'bgLines', 'casework', 'decks', 'stairs', 'roofPlan', 'veneer', 'fixtures', 'posts'].forEach(k => { if (sheet[k] !== undefined) out[k] = sheet[k]; });
    self.postMessage({ id, out });
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
