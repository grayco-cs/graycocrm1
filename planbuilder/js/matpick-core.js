// matpick-core.js — patch MATPICK (owner 12/24: "new takeoffs only do the material list and takeoff for material and we can fill out the material unless it's in
// the notes ... if it has no price we have to fill that in"). One rule and one wording for the plan builder and the automatic takeoff: the measured amount stays, the
// material is blank until a person picks it or the plans name it (with the sheet), a price nobody has is blank, never 0. No imports: the browser and the server use it.
const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/[$,\s]/g, '')) : +v; return Number.isFinite(n) ? n : 0; };
const list = w => (Array.isArray(w) ? w : [w]).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
/** "280 SF", "1,204.5 LF": the measured amount as it is, two decimals at most */
export const amount = (qty, unit) => num(qty).toLocaleString('en-US', { maximumFractionDigits: 2 }) + (unit ? ' ' + unit : '');
/** "Bedroom, Hall": more than four = the first four and how many more */
export function places(where) { const a = [...new Set(list(where))]; return a.length > 4 ? a.slice(0, 4).join(', ') + ` and ${a.length - 4} more` : a.join(', '); }
const head = o => { const p = places(o.where); return String(o.part || 'Material').trim() + (p ? ', ' + p : '') + ': ' + amount(o.qty, o.unit); };
/** "Floor, Bedroom: 280 SF. Pick the material" */
export const say = o => head(o) + '. Pick the material';
const row = (o, x) => ({ part: String(o.part || 'Material').trim(), where: list(o.where), qty: num(o.qty), unit: o.unit || '', material: '', price: null, status: 'pick-material', say: say(o), src: o.src || '', ...x });
/** the line for a material nobody picked: no waste, no rolls or boxes, no price */
export const blank = o => row(o);
/** the notes or a schedule name it: filled in, with the sheet. No sheet or no name = blank */
export function named(o) { const m = String(o.material || '').trim(), sh = String(o.sheet || '').trim(); return m && sh ? row(o, { material: m, sheet: sh, price: price(o.price), status: 'named', say: `${head(o)}. ${m}, from sheet ${sh}` }) : row(o); }
/** sheets that disagree, or a note that is not clearly for this place: what each says, and a person picks */
export function two(o) { const seen = (o.seen || []).filter(s => s && s.material && s.sheet).map(s => ({ material: String(s.material).trim(), sheet: String(s.sheet).trim() }));
  return seen.length ? row(o, { seen, say: `${head(o)}. ${seen.map(s => `${s.sheet} says ${s.material}`).join(', ')}. ${seen.length > 1 ? 'Pick one' : 'Pick the material'}` }) : row(o); }
/** a price, or null when there is none: an empty box, never 0 */
export function price(v) { const n = num(v); return n > 0 ? n : null; }
/** the sum of what has both, and how many lines are still open. Each line: { qty, price, material | status } */
export function total(lines) { let t = 0, missing = 0; (lines || []).forEach(l => { const p = price(l && l.price); if (!l) return; if (p == null || l.status === 'pick-material' || l.material === '') missing++; else t += num(l.qty) * p; }); return { total: Math.round(t * 100) / 100, missing }; }
export const missingSay = n => n > 0 ? `${n} price${n > 1 ? 's' : ''} missing` : '';
