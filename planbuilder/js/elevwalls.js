// + PBSWEEP round 3: exterior elevations read from their drawing — the stone / masonry veneer areas. Stone is drawn as a field of
// small irregular stones: many short diagonal edges packed together, which neither board-and-batten / lap siding (long straight
// lines), windows (square frames) nor garage-door X braces (long diagonals) make. Those short diagonals are binned on a 1-ft
// grid at the view's own scale; dense cells closed into areas are the veneer. Pure: the tests run it in Node.
//   readElevationVeneer(geom, texts, W, H) → { views: [{ title, ftPerPt, stoneSF }], stoneSF } | null

import { scaleNotes } from './planscale.js';

const hyp = Math.hypot;

export function readElevationVeneer(geom, texts, W, H) {
  const T = texts || [];
  const notes = scaleNotes(T); if (!notes.length) return null;
  // the view titles ("DECK ELEVATION", "SIDE ELEVAITON" …) and the scale note under each
  const titles = T.filter(t => /ELEV\w*/i.test(t.text) && !/^EXTERIOR\s+ELEVATIONS?$/i.test(t.text.trim()) && t.text.length < 40 && t.x < W * 0.9)
    .map(t => ({ t, note: notes.slice().sort((a, b) => hyp(a.x - t.x, a.y - t.y) - hyp(b.x - t.x, b.y - t.y))[0] }))
    .filter(v => v.note && hyp(v.note.x - v.t.x, v.note.y - v.t.y) < 200 && v.note.ftPerPt > 0);
  const views = titles.length ? titles : [{ t: { text: '', x: W / 2, y: H / 2 }, note: notes[0] }];
  const ks = [...new Set(views.map(v => v.note.ftPerPt))];
  const out = views.map(v => ({ title: (v.t.text || '').trim(), ftPerPt: v.note.ftPerPt, stoneSF: 0, x: v.t.x, y: v.t.y }));
  ks.forEach(k => {
    const c = 1 / k, nx = Math.ceil(W / c) + 1, ny = Math.ceil(H / c) + 1, m = new Uint16Array(nx * ny);
    (geom.segs || []).forEach(s => {
      if (s.d || Math.max(s.x1, s.x2) > W * 0.9) return;
      const dx = Math.abs(s.x2 - s.x1), dy = Math.abs(s.y2 - s.y1), L = hyp(dx, dy) * k;
      if (L < 0.1 || L > 1.5 || dx < 0.3 || dy < 0.3) return;
      const cx = Math.floor((s.x1 + s.x2) / 2 / c), cy = Math.floor((s.y1 + s.y2) / 2 / c); m[cy * nx + cx]++;
    });
    let b = new Uint8Array(nx * ny); for (let i = 0; i < b.length; i++) b[i] = m[i] >= 2 ? 1 : 0;
    b = erode(dilate(b, nx, ny), nx, ny); fillHoles(b, nx, ny);
    // components ≥ 10 SF and ≥ 2.8 short diagonals per SF, each to the view whose title sits below it nearest
    const seen = new Uint8Array(nx * ny);
    for (let i = 0; i < b.length; i++) {
      if (!b[i] || seen[i]) continue;
      const st = [i]; seen[i] = 1; let n = 0, sx = 0, sy = 0, hits = 0;
      while (st.length) { const j = st.pop(), x = j % nx, y = (j - x) / nx; n++; sx += x; sy += y; hits += m[j]; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ox, oy]) => { const X = x + ox, Y = y + oy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) return; const q = Y * nx + X; if (b[q] && !seen[q]) { seen[q] = 1; st.push(q); } }); }
      if (n < 10 || hits / n < 2.8) continue;   // windows' glass marks and deck furniture are sparser / smaller than a stone field
      const px = (sx / n + 0.5) * c, py = (sy / n + 0.5) * c;
      const cand = out.filter(v => v.ftPerPt === k);
      const below = cand.filter(v => v.y > py), pool = below.length ? below : cand;
      const v = pool.slice().sort((a, b2) => (Math.abs(a.y - py) + Math.abs(a.x - px) * 0.3) - (Math.abs(b2.y - py) + Math.abs(b2.x - px) * 0.3))[0];
      if (v) v.stoneSF += n;
    }
  });
  const stoneSF = out.reduce((a, v) => a + v.stoneSF, 0);
  return { views: out.map(({ title, ftPerPt, stoneSF }) => ({ title, ftPerPt, stoneSF })), stoneSF };
}

function dilate(b, nx, ny) { const o = new Uint8Array(b.length); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { if (!b[y * nx + x]) continue; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const X = x + ox, Y = y + oy; if (X >= 0 && Y >= 0 && X < nx && Y < ny) o[Y * nx + X] = 1; } } return o; }
function erode(b, nx, ny) { const o = new Uint8Array(b.length); for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { let all = 1; for (let oy = -1; oy <= 1 && all; oy++) for (let ox = -1; ox <= 1; ox++) if (!b[(y + oy) * nx + x + ox]) { all = 0; break; } o[y * nx + x] = all; } return o; }
function fillHoles(b, nx, ny) {
  const out = new Uint8Array(b.length), st = [];
  for (let x = 0; x < nx; x++) { st.push(x, (ny - 1) * nx + x); } for (let y = 0; y < ny; y++) { st.push(y * nx, y * nx + nx - 1); }
  while (st.length) { const j = st.pop(); if (b[j] || out[j]) continue; out[j] = 1; const x = j % nx, y = (j - x) / nx; if (x > 0) st.push(j - 1); if (x < nx - 1) st.push(j + 1); if (y > 0) st.push(j - nx); if (y < ny - 1) st.push(j + nx); }
  for (let i = 0; i < b.length; i++) if (!out[i]) b[i] = 1;
}
