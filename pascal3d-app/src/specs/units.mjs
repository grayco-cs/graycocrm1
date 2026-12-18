// patch P3DLAYERS: feet and inches for the plan layers, specs and schedules (the 3D model stores metres).
export const FT = 0.3048;
export const IN = 0.0254;
export const SQFT = FT * FT;

/** "14'-6\"", "14' 6", "14 6", "14ft 6in", "14.5", "174\"", "9'" → metres (null when it is not a length) */
export function parseFtIn(v) {
  let t = String(v == null ? '' : v).trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/feet|foot|ft\.?/g, "'").replace(/inches|inch|in\.?(?![a-z])/g, '"');
  if (!t) return null;
  let m = /^(\d+(?:\.\d+)?)\s*'\s*-?\s*(?:(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*"?)?$/.exec(t);
  if (m) { const inch = (m[2] ? +m[2] : 0) + (m[3] && +m[4] ? +m[3] / +m[4] : 0); return (+m[1]) * FT + inch * IN; }
  m = /^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*"$/.exec(t);
  if (m) return ((+m[1]) + (m[2] && +m[3] ? +m[2] / +m[3] : 0)) * IN;
  m = /^(\d+)\s+(\d+(?:\.\d+)?)$/.exec(t);
  if (m) return (+m[1]) * FT + (+m[2]) * IN;
  m = /^\d+(?:\.\d+)?$/.exec(t);
  if (m) return (+t) * FT;
  return null;
}
/** metres → "14'-6\"" (to the nearest inch, or 1/8" with eighths) */
export function fmtFtIn(m, eighths) {
  if (m == null || !isFinite(m)) return '';
  const neg = m < 0; m = Math.abs(m);
  const step = eighths ? 8 : 1;
  let totalIn = Math.round((m / IN) * step) / step;
  let ft = Math.floor(totalIn / 12); let inch = Math.round((totalIn - ft * 12) * step) / step;
  if (inch >= 12) { ft += 1; inch -= 12; }
  let ins = String(Math.floor(inch)); const fr = inch - Math.floor(inch);
  if (fr > 0) { const n = Math.round(fr * 8); const g = n % 4 === 0 ? 4 : n % 2 === 0 ? 2 : 1; ins += ' ' + (n / g) + '/' + (8 / g); }
  return (neg ? '-' : '') + ft + "'-" + ins + '"';
}
export const toFt = (m) => (+m || 0) / FT;
export const toSqft = (m2) => (+m2 || 0) / SQFT;
export const round1 = (v) => Math.round((+v || 0) * 10) / 10;
