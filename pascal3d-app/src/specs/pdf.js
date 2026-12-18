// patch P3DLAYERS: PDF plan sets → one sheet picture per page + the words of each page, in this browser, with pdf.js (Mozilla,
// Apache-2.0) bundled into the page — its worker is a file on our own site, never a CDN, and it never runs eval.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_SIDE = 3200;   // the longer side of a sheet picture, pixels

/** the page's words as lines, top to bottom (items on about the same baseline join with a space) */
export function linesOf(items) {
  const rows = [];
  (items || []).forEach((it) => {
    const t = String(it.str || ''); if (!t.trim()) return;
    const y = it.transform ? it.transform[5] : 0, x = it.transform ? it.transform[4] : 0, h = Math.abs(it.transform ? it.transform[3] : 10) || 10;
    let r = rows.find((q) => Math.abs(q.y - y) < Math.max(2, h * 0.45));
    if (!r) { r = { y, parts: [] }; rows.push(r); }
    r.parts.push({ x, t });
  });
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.t).join(' ').replace(/\s+/g, ' ').trim()).join('\n');
}

/** file (a PDF) → { pages: [{ page, blob, w, h, text }], total } — at most maxPages pages drawn */
export async function readPdf(file, opt) {
  opt = opt || {};
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: false, useSystemFonts: true, standardFontDataUrl: null, cMapUrl: null, enableXfa: false }).promise;
  const total = doc.numPages, n = Math.min(total, opt.maxPages || 60), pages = [];
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i);
    const v1 = page.getViewport({ scale: 1 });
    const scale = Math.min(4, MAX_SIDE / Math.max(v1.width, v1.height));
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
    let text = ''; try { text = linesOf((await page.getTextContent()).items); } catch (e) { text = ''; }
    pages.push({ page: i, blob, w: c.width, h: c.height, text });
    if (opt.onPage) opt.onPage(i, n);
    page.cleanup();
  }
  try { await doc.destroy(); } catch (e) { /* ignore */ }
  return { pages, total };
}

/** a picture file → its size in pixels */
export async function imageSize(blob) {
  try { const b = await createImageBitmap(blob); const out = { w: b.width, h: b.height }; b.close && b.close(); return out; }
  catch (e) { return { w: 0, h: 0 }; }
}
