// patch BIGPLANS — open a stored BIG plan set (400 pages, up to 2 GB) from the CRM without downloading it.
//   planbuilder/?plan=<signed address>            (the CRM's 📐 Plan sets → "Open in PlanBuilder")
//   planbuilder/?plan=bp:<plan set id>             (a stored plan set: the address is asked from the CRM's server with this sign-in)
//   planbuilder/?planDrive=<Google Drive link>     (the plan set was moved to Google Drive: "Plans in Google Drive · open")
// pdf.js reads only the pieces it needs with HTTP range requests (disableAutoFetch + disableStream, 1 MB pieces), so a 2 GB file
// opens in seconds and each page is fetched when it is looked at; the page thumbnails are drawn one by one as they scroll into view.
// "Use this page" hands the page (as a picture) to Import a plan — the same as dropping a file on the plan.
// Self-contained (its own small window); the rest of PlanBuilder is not changed.
const q = new URLSearchParams(location.search);
const planArg = q.get('plan'), driveArg = q.get('planDrive'), bpId = q.get('bp') || (/^bp:/.test(planArg || '') ? planArg.slice(3) : '');
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function token() { try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
async function crm(body) {
  const r = await fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
}
function box(html) {
  const d = document.createElement('div'); d.id = 'gc-planset';
  d.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.92);color:#fff;font:14px system-ui,sans-serif;display:flex;flex-direction:column';
  d.innerHTML = html; document.body.appendChild(d); return d;
}
function banner(link) {
  const b = document.createElement('div'); b.id = 'gc-planset-drive';
  b.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9001;background:#0e7490;color:#fff;padding:8px 14px;border-radius:10px;font:600 13px system-ui,sans-serif;max-width:calc(100vw - 32px)';
  b.innerHTML = '📁 Plans in Google Drive · <a style="color:#bfdbfe" target="_blank" rel="noopener" href="' + esc(link) + '">open</a> <button style="margin-left:8px" aria-label="Close">×</button>';
  b.querySelector('button').onclick = () => b.remove(); document.body.appendChild(b);
}
async function open() {
  let url = planArg, name = q.get('name') || 'Plan set';
  if (/^bp:/.test(url || '')) {
    const r = await crm({ action: 'sign', id: bpId });
    if (!r.ok) { const m = box('<div style="margin:auto;max-width:520px;padding:20px;text-align:center"><b>This plan set could not be opened.</b><p>' + esc(r.error) + '</p><button data-x>Close</button></div>'); m.querySelector('[data-x]').onclick = () => m.remove(); return; }
    url = r.url; name = r.name || name;
  }
  if (!/^https:\/\//.test(url || '') && !/^\/|^http:\/\/(localhost|127\.|app\.local)/.test(url || '')) return;
  const lib = await import('../vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const m = box('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:8px 12px;background:#0f172a"><b data-n style="flex:1 1 140px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></b>'
    + '<span data-st>Opening…</span><button data-prev aria-label="Previous page">◀</button><input data-pg type="number" min="1" value="1" style="width:64px"><span data-of></span><button data-next aria-label="Next page">▶</button>'
    + '<button data-use style="background:#16a34a;color:#fff;border:0;border-radius:8px;padding:6px 10px">Use this page to build the model</button><button data-x aria-label="Close">✕</button></div>'
    + '<div style="flex:1;display:flex;min-height:0"><div data-th style="width:min(150px,30vw);flex:none;overflow:auto;background:#111827;padding:6px;box-sizing:border-box"></div><div data-main style="flex:1;min-width:0;overflow:auto;text-align:center;background:#334155"><canvas data-c style="background:#fff;max-width:100%;margin:10px auto"></canvas></div></div>');
  m.querySelector('[data-n]').textContent = name;
  m.querySelector('[data-x]').onclick = () => m.remove();
  const st = m.querySelector('[data-st]');
  let pdf, total = 0;
  /* only range requests, never one request for the whole file: the size from a 1-byte range, then each 1 MB piece pdf.js asks for */
  try {
    const first = await fetch(url, { headers: { Range: 'bytes=0-0' } });
    total = +(/\/(\d+)$/.exec(first.headers.get('content-range') || '') || [])[1] || 0;
    if (first.status === 206 && total > 0) {
      const head = new Uint8Array(await first.arrayBuffer());
      const T = new lib.PDFDataRangeTransport(total, head);
      T.requestDataRange = (begin, end) => {
        fetch(url, { headers: { Range: 'bytes=' + begin + '-' + (end - 1) } }).then(r => r.arrayBuffer()).then(b => T.onDataRange(begin, new Uint8Array(b))).catch(e => console.warn('[planset] range', e));
      };
      pdf = await lib.getDocument({ isEvalSupported: false, range: T, length: total, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1048576 }).promise;
    } else {   /* the server does not take range requests: pdf.js on its own (it streams) */
      pdf = await lib.getDocument({ isEvalSupported: false, url, disableAutoFetch: true, disableStream: false, rangeChunkSize: 1048576 }).promise;
    }
  }
  catch (e) { st.textContent = 'Could not open: ' + (e && e.message || e); return; }
  window.__gcPlanSet = { pages: pdf.numPages };
  st.textContent = ''; m.querySelector('[data-of]').textContent = 'of ' + pdf.numPages;
  if (bpId) crm({ action: 'pb-used', id: bpId }).catch(() => {});
  let cur = 1;
  async function show(n) {
    cur = Math.max(1, Math.min(pdf.numPages, n)); m.querySelector('[data-pg]').value = cur;
    const page = await pdf.getPage(cur), v0 = page.getViewport({ scale: 1 }), main = m.querySelector('[data-main]');
    const sc = Math.min(3, Math.max(0.5, (main.clientWidth - 30) / v0.width)), vp = page.getViewport({ scale: sc }), c = m.querySelector('[data-c]');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
  m.querySelector('[data-prev]').onclick = () => show(cur - 1);
  m.querySelector('[data-next]').onclick = () => show(cur + 1);
  m.querySelector('[data-pg]').onchange = e => show(+e.target.value || 1);
  const th = m.querySelector('[data-th]'), io = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting || e.target.dataset.done) return; e.target.dataset.done = '1'; io.unobserve(e.target);
    try { const p = await pdf.getPage(+e.target.dataset.p), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 130 / v.width }), c = e.target.querySelector('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height); await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; } catch (x) {}
  }), { root: th, rootMargin: '300px' });
  for (let i = 1; i <= pdf.numPages; i++) {
    const t = document.createElement('div'); t.dataset.p = i; t.style.cssText = 'cursor:pointer;margin:0 0 8px;text-align:center;color:#cbd5e1;font-size:11px';
    t.innerHTML = '<canvas width="130" height="90" style="background:#fff;width:100%;max-width:130px"></canvas><div>' + i + '</div>'; t.onclick = () => show(i); th.appendChild(t); io.observe(t);
  }
  m.querySelector('[data-use]').onclick = async () => {
    /* a set small enough to read whole (≤ 80 MB) goes to the plan-set reader: every sheet found, the scale read from the
       drawing, floor plans / MEP / details told apart. A bigger one: this page as a picture (the overall width is typed). */
    const SMALL = 80 * 1048576, pane0 = document.getElementById('plan-pane');
    if (pane0 && (!total || total <= SMALL)) {
      st.textContent = 'Reading the set…';
      let whole = null;
      try { const r = await fetch(url); if (r.ok) { const b = await r.blob(); if (b.size <= SMALL) whole = new File([b], /\.pdf$/i.test(name) ? name : name + '.pdf', { type: 'application/pdf' }); } } catch (e) { /* fall back to the page picture */ }
      if (whole) { m.remove(); const dt = new DataTransfer(); dt.items.add(whole); pane0.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return; }
      st.textContent = '';
    }
    const page = await pdf.getPage(cur), v0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(4, 2200 / Math.max(v0.width, v0.height)) });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: x, viewport: vp }).promise;
    const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], name.replace(/\.pdf$/i, '') + ' p' + cur + '.png', { type: 'image/png' });
    const pane = document.getElementById('plan-pane'); m.remove();
    if (pane) { const dt = new DataTransfer(); dt.items.add(file); pane.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }
  };
  await show(1);
}
if (driveArg && /^https:\/\/(drive|docs)\.google\.com\//.test(driveArg)) banner(driveArg);
if (planArg) open().catch(e => console.warn('[planset]', e));
