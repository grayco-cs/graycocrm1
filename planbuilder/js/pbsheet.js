// The plan sheet pane (patch PBSHELL): one sheet of the job's plan set drawn with pdf.js, pan / pinch / wheel zoom, a pin at
// "the spot" a line or a 3D pick came from, a crosshair that follows the 3D view, and a tap on the sheet → that point in 3D.
// Sheet points are pdf.js viewport points at scale 1 (the same space the plan reader works in).

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class SheetView {
  /** host: element · opts: { loadPdf() → Promise<pdfDoc|null>, sheets: [{ i (page), number, title }], onPick(number, pt), onClose() } */
  constructor(host, opts = {}) {
    this.host = host; this.opts = opts; this.sheets = (opts.sheets || []).filter(s => s && s.i); this.z = 1; this.tx = 0; this.ty = 0; this.cur = null; this.seq = 0;
    host.classList.add('pbs-sheet');
    host.innerHTML = `<div class="pbs-sh-top"><select aria-label="Sheet">${this.sheets.map(s => `<option value="${s.i}">${esc((s.number || 'p' + s.i) + (s.title ? ' · ' + s.title : ''))}</option>`).join('')}</select>
      <span class="pbs-sh-st"></span><span class="sp"></span><button data-z="-" aria-label="Zoom out">−</button><button data-z="0">Fit</button><button data-z="+" aria-label="Zoom in">+</button>${opts.onClose ? '<button data-x aria-label="Close sheet">✕</button>' : ''}</div>
      <div class="pbs-sh-view"><div class="pbs-sh-pan"><canvas></canvas><div class="pbs-sh-pin" hidden></div><div class="pbs-sh-cross" hidden></div></div><div class="pbs-sh-msg">Pick a sheet.</div></div>`;
    this.sel = host.querySelector('select'); this.view = host.querySelector('.pbs-sh-view'); this.pan = host.querySelector('.pbs-sh-pan'); this.cv = host.querySelector('canvas');
    this.pin = host.querySelector('.pbs-sh-pin'); this.cross = host.querySelector('.pbs-sh-cross'); this.msg = host.querySelector('.pbs-sh-msg'); this.st = host.querySelector('.pbs-sh-st');
    this.sel.onchange = () => this.show(+this.sel.value);
    host.querySelector('.pbs-sh-top').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) { if (opts.onClose) opts.onClose(); return; } this.zoom(b.dataset.z === '+' ? 1.4 : b.dataset.z === '-' ? 1 / 1.4 : 0); });
    // pan / pinch / wheel; a tap (no drag) → onPick
    const pts = new Map(); let last = null, moved = 0, pinch0 = null;
    this.view.addEventListener('pointerdown', e => { this.view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.z }; } });
    this.view.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; this.zoom(Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0.d * pinch0.z / this.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); moved = 99; return; }
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; moved += Math.abs(dx) + Math.abs(dy); last = [e.clientX, e.clientY]; this.tx += dx; this.ty += dy; this._xf(); });
    const up = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; if (moved < 6 && this.cur && this.opts.onPick) { const p = this.toSheet(e.clientX, e.clientY); if (p) this.opts.onPick(this.cur.number, p); } };
    this.view.addEventListener('pointerup', up); this.view.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch0 = null; });
    this.view.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    this._ro = new ResizeObserver(() => { if (this.cur && !this._userZoom) this.fit(); }); this._ro.observe(this.view);
  }
  sheetBy(numOrPage) { return typeof numOrPage === 'number' ? this.sheets.find(s => s.i === numOrPage) : this.sheets.find(s => String(s.number).toUpperCase() === String(numOrPage || '').toUpperCase()); }
  /** show a sheet (number or page) — spot: a sheet point to pin and center on */
  async show(numOrPage, spot) {
    const sh = this.sheetBy(numOrPage); if (!sh) { this.msg.hidden = false; this.msg.textContent = 'Sheet ' + numOrPage + ' is not in this plan set.'; return false; }
    this.sel.value = String(sh.i);
    if (this.cur && this.cur.i === sh.i && this.cv.width) { this.mark(spot); return true; }
    const my = ++this.seq; this.msg.hidden = false; this.msg.textContent = 'Opening ' + (sh.number || 'the sheet') + '…'; this.pin.hidden = true; this.cross.hidden = true;
    let pdf = null; try { pdf = this.opts.loadPdf ? await this.opts.loadPdf() : null; } catch (e) { pdf = null; }
    if (my !== this.seq) return false;
    if (!pdf) { this.msg.textContent = 'The plan set is not available here (open the job’s 📐 Plan sets in the CRM).'; return false; }
    try {
      const page = await pdf.getPage(sh.i), vp1 = page.getViewport({ scale: 1 }), k = Math.min(2.4, 4600 / Math.max(vp1.width, vp1.height));
      const vp = page.getViewport({ scale: k }); this.cv.width = Math.round(vp.width); this.cv.height = Math.round(vp.height);
      this.cv.style.width = vp1.width + 'px'; this.cv.style.height = vp1.height + 'px'; this.W = vp1.width; this.H = vp1.height;
      const g = this.cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, this.cv.width, this.cv.height);
      await page.render({ canvasContext: g, viewport: vp }).promise; page.cleanup();
    } catch (e) { if (my === this.seq) this.msg.textContent = 'Could not draw this sheet.'; return false; }
    if (my !== this.seq) return false;
    this.cur = sh; this.msg.hidden = true; this.st.textContent = sh.title || ''; this._userZoom = false; this.fit(); this.mark(spot);
    return true;
  }
  fit() { const r = this.view.getBoundingClientRect(); if (!this.W || !r.width) return; this.z = Math.min(r.width / this.W, r.height / this.H) * 0.98; this.tx = (r.width - this.W * this.z) / 2; this.ty = (r.height - this.H * this.z) / 2; this._xf(); }
  zoom(f, cx, cy) {
    if (!f) { this._userZoom = false; this.fit(); return; }
    const r = this.view.getBoundingClientRect(); cx = cx == null ? r.left + r.width / 2 : cx; cy = cy == null ? r.top + r.height / 2 : cy;
    const nz = Math.max(0.05, Math.min(12, this.z * f)), k = nz / this.z; this.tx = (cx - r.left) - ((cx - r.left) - this.tx) * k; this.ty = (cy - r.top) - ((cy - r.top) - this.ty) * k; this.z = nz; this._userZoom = true; this._xf();
  }
  _xf() { this.pan.style.transform = `translate(${this.tx}px,${this.ty}px) scale(${this.z})`; this.pin.style.transform = `translate(-50%,-100%) scale(${1 / this.z})`; this.cross.style.transform = `translate(-50%,-50%) scale(${1 / this.z})`; }
  toSheet(x, y) { const r = this.view.getBoundingClientRect(); if (!this.W) return null; const p = { x: (x - r.left - this.tx) / this.z, y: (y - r.top - this.ty) / this.z }; return p.x >= 0 && p.y >= 0 && p.x <= this.W && p.y <= this.H ? p : null; }
  /** pin a sheet point and bring it to the middle (zoomed in a little) */
  mark(spot) {
    if (!spot || !this.W) { this.pin.hidden = true; return; }
    this.pin.hidden = false; this.pin.style.left = spot.x + 'px'; this.pin.style.top = spot.y + 'px';
    const r = this.view.getBoundingClientRect(); if (!this._userZoom) { this.z = Math.max(this.z, Math.min(r.width / this.W, r.height / this.H) * 2.2); this._userZoom = true; }
    this.tx = r.width / 2 - spot.x * this.z; this.ty = r.height / 2 - spot.y * this.z; this._xf();
  }
  /** the 3D view's center on this sheet (null hides it) */
  crosshair(pt) { if (!pt || !this.W || pt.x < 0 || pt.y < 0 || pt.x > this.W || pt.y > this.H) { this.cross.hidden = true; return; } this.cross.hidden = false; this.cross.style.left = pt.x + 'px'; this.cross.style.top = pt.y + 'px'; }
  dispose() { try { this._ro.disconnect(); } catch (e) { /* ignore */ } }
}
