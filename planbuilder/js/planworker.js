// Web Worker: reads one sheet's drawing (planreader.sheetGeometry) off the page's thread, so a 150-sheet set never
// freezes the window. In: { id, sheet, fnArray, argsArray, OPS, vt }. Out: { id, out: the sheet's new fields }.
import { sheetGeometry } from './planreader.js';

self.onmessage = e => {
  const { id, sheet, fnArray, argsArray, OPS, vt } = e.data;
  try {
    sheetGeometry(sheet, fnArray, argsArray, OPS, vt);
    if (sheet.plan) delete sheet.plan.outside;   // a function: rebuilt on the page
    const out = {}; ['scan', 'scale', 'grid', 'plan', 'ceil', 'box', 'layer'].forEach(k => { if (sheet[k] !== undefined) out[k] = sheet[k]; });
    self.postMessage({ id, out });
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
