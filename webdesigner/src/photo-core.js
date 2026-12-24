/* Photo touch-up maths, shared by the page (and usable in a worker): grow an area from a tap, soften its edge, recolour it keeping the light and shadow. */
const PhotoCore = {
  // grow from (sx,sy) over pixels close in colour to the seed and to their neighbour; stops at edges. Returns a 0/1 mask.
  grow(d, w, h, sx, sy, tol) {
    const mask = new Uint8Array(w * h), st = new Int32Array(w * h), i0 = (sy * w + sx) * 4; let sr = 0, sg = 0, sb = 0, n = 0;
    for (let y = Math.max(0, sy - 2); y <= Math.min(h - 1, sy + 2); y++) for (let x = Math.max(0, sx - 2); x <= Math.min(w - 1, sx + 2); x++) { const i = (y * w + x) * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; } sr /= n; sg /= n; sb /= n;
    const sl = sr + sg + sb + 1, t2 = tol * tol, e2 = (tol * 0.5) * (tol * 0.5); let top = 0; st[top++] = sy * w + sx; mask[sy * w + sx] = 1; if (i0 < 0) return mask;
    while (top) { const p = st[--top], x = p % w, y = (p - x) / w, i = p * 4;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0 || mask[q]) continue; const j = q * 4, l = d[j] + d[j + 1] + d[j + 2] + 1, k = sl / l;
        // compare colour with the brightness taken out (so shadows on a wall stay in), and stop at sharp steps
        const dr = d[j] * k - sr, dg = d[j + 1] * k - sg, db = d[j + 2] * k - sb, er = d[j] - d[i], eg = d[j + 1] - d[i + 1], eb = d[j + 2] - d[i + 2], lum = (l - sl) / 3;
        if (dr * dr + dg * dg + db * db < t2 * 2.2 && er * er + eg * eg + eb * eb < e2 * 3 && lum * lum < t2 * 14) { mask[q] = 1; st[top++] = q; } } }
    return mask; },
  feather(mask, w, h, r) { const a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = mask[i]; for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / (2 * r + 1); } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / (2 * r + 1); } } } return a; },
  // paint the area with colour c, scaled by each pixel's own brightness against the area's typical brightness
  recolor(src, out, w, h, soft, c) { let sum = 0, n = 0; for (let i = 0; i < soft.length; i++) if (soft[i] > 0.6) { const j = i * 4; sum += src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11; n++; } const mean = n ? sum / n : 128;
    for (let i = 0; i < soft.length; i++) { const a = soft[i]; if (a <= 0.003) continue; const j = i * 4, l = (src[j] * 0.3 + src[j + 1] * 0.59 + src[j + 2] * 0.11) / mean, k = Math.min(2.2, Math.pow(l, 0.92)); for (let ch = 0; ch < 3; ch++) { const v = Math.min(255, c[ch] * k); out[j + ch] = out[j + ch] * (1 - a) + v * a; } } }
};
