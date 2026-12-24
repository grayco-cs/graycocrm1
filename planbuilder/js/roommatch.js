// roommatch.js — patch ROOMDESIGN (owner 12/24: "because we are matching colors also do different wall colors"). Five wall colors and five backsplashes that
// go with the cabinets and the counter, by a plain color rule: how light the cabinets are, how warm the cabinets and the stone are, and what color
// sits across from them. It only ever puts forward what is in the list already. Everything else stays one tap away.
import { findProduct } from './catalog.js';

/* a color as the eye sees it: L light to dark, a green to red, b blue to yellow */
export function lab(hex) {
  const n = parseInt(String(hex || '#cccccc').slice(1), 16), f = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }, r = f(n >> 16), g = f(n >> 8 & 255), b = f(n & 255), q = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = q((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = q(0.2126 * r + 0.7152 * g + 0.0722 * b), z = q((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return { L: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}
const far = (p, q) => Math.hypot(p.L - q.L, (p.a - q.a) * 1.6, (p.b - q.b) * 1.6), chroma = c => Math.hypot(c.a, c.b);
/* what the cabinets are */
export function kindOf(c) { return chroma(c) > 13 && c.a > 1 && c.b > 10 && c.L > 22 ? 'wood' : c.L < 42 && chroma(c) < 9 ? 'dark' : chroma(c) < 9 ? 'plain' : c.b < -4 ? 'blue' : c.a < -3 ? 'green' : 'plain'; }
const SOFT = { wood: { L: 74, a: -6, b: 6 }, plain: { L: 81, a: -4, b: -2 }, dark: { L: 78, a: 3, b: 13 }, blue: { L: 82, a: 3, b: 14 }, green: { L: 80, a: 6, b: 12 } };
const DEEP = { wood: { L: 30, a: -12, b: 4 }, plain: { L: 33, a: -1, b: -14 }, dark: { L: 69, a: 13, b: 17 }, blue: { L: 34, a: 1, b: 5 }, green: { L: 34, a: 2, b: 5 } };
/* N: what is chosen now { cab, counter }. what: 'paint' or 'tile'. of: which products may be put forward. → [{ id, why }] */
export function suggest(N, what, cat, of) {
  const cp = findProduct(cat, (N.cab || '') + '-base') || findProduct(cat, N.cab || ''), kp = findProduct(cat, N.counter || ''); if (!cp && !kp) return [];
  const c = lab((cp || kp).color), k = lab((kp || cp).color), kind = kindOf(c), warm = kind === 'wood' || (k.b + Math.min(c.b, 12)) / 2 > 4.5, l = cat.filter(p => !p.archived && !p.own && (of ? of(p) : what === 'paint' ? p.kind === 'wall' && p.category === 'paint' : /^tile-w-/.test(p.id)) && !/^(wc-|pnt-ceiling|pnt-ext)/.test(p.id) && /^#/.test(p.color || '')).map(p => ({ p, c: lab(p.color) }));
  const busy = !!(kp && /swirl|bold|granite|calacatta|heavy/i.test((kp.vein || '') + ' ' + kp.name)), used = [], out = [], take = (why, t, ok, twist) => { const q = l.filter(x => !used.includes(x) && (!ok || ok(x.p, x.c)) && used.every(u => far(u.c, x.c) > (what === 'paint' ? 3.5 : 1.5) || (what !== 'paint' && u.p.lay !== x.p.lay))).map(x => ({ x, d: far(x.c, t) + (twist ? twist(x.p) : 0) })).sort((m, n) => m.d - n.d || (m.x.p.id < n.x.p.id ? -1 : 1))[0]; if (q) { used.push(q.x); out.push({ id: q.x.p.id, why }); } };
  if (what === 'paint') {
    const step = c.L > 60 && c.L < 78 ? 58 : 70; take('Soft white', { L: 94.5, a: 0, b: warm ? 5 : 1.5 }); take('Quiet neutral', { L: warm ? 85 : 83, a: 0.5, b: warm ? 7 : 2 }); take('A step darker', { L: step, a: 1, b: warm ? 9 : 2 }, (p, q) => Math.abs(q.L - c.L) > 5); take('A soft color', SOFT[kind], (p, q) => chroma(q) > 5); take('Deep, for one wall', DEEP[kind], (p, q) => chroma(q) > 3 || kind !== 'wood');
  } else {
    const plain = p => /subway|brick/i.test(p.name) ? 0 : 6, simple = p => busy && /mosaic|pattern|marble|picket|penny|arabesque/i.test(p.name) ? 14 : 0;
    take('Plain and light', { L: 95, a: 0, b: warm ? 4 : 1 }, p => p.lay === 'brick' || /subway/i.test(p.name), plain); take('Same tone as the counter', k, p => !/ and (black|white|blue)|pattern/i.test(p.name), simple); take('Handmade look', { L: 88, a: 1, b: warm ? 9 : 2 }, p => /zellige|handmade|hand-?made|hammered|glazed/i.test(p.name)); take('A soft color', SOFT[kind], (p, q) => chroma(q) > 5, simple); take('Stands out', c.L > 55 ? { L: 30, a: 0, b: 2 } : { L: 93, a: 0, b: 2 }, (p, q) => Math.abs(q.L - c.L) > 25 && Math.abs(q.L - k.L) > 12, p => /herringbone|picket|hex|marble/i.test(p.name) ? 0 : 5);
  }
  return out;
}
