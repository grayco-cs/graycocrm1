// planbuilder/js/finishpick.js — patch AUTOTAKEOFF: 🎨 the finish picker on the 3D markup page (staff only).
//
// Tap a wall, floor, base or ceiling in 3D → pick what it is finished with. The picker opens on what the plans say when the
// finish schedule / legend names it (🔵 named by the schedule's finish key · 🟡 matched from the finish text only); a choice
// that differs is saved as chosen by staff (their name, from the staff list). Brand / model / color / where to find it carry
// into 🔎 Needs pricing (server: autotakeoff-core.js finishPricing). Never a price and never a quantity: the takeoff keeps its
// own measured SF / LF. Wall tile with no wainscot height stays "height not set" — never guessed.
// The pure parts (catalog, plan prefill, where a tap landed) are tested in Node; the panel is plain DOM, no alert / confirm / prompt.

export const FINISH_SURFACES = [['wall', 'Walls'], ['floor', 'Floor'], ['base', 'Base'], ['ceiling', 'Ceiling']];

/** id · label · color (the 3D swatch) · variants (one pick) · height (asks a wainscot / panel height in ft) */
export const FINISH_OPTIONS = {
  wall: [
    { id: 'paint', label: 'Paint', color: '#efe6d2', variants: ['flat', 'eggshell', 'satin', 'semi-gloss', 'epoxy'] },
    { id: 'wallcovering', label: 'Vinyl wallcovering', color: '#d8cdb8', variants: ['Type I', 'Type II'] },
    { id: 'wallpaper', label: 'Wallpaper', color: '#d9c7d6' },
    { id: 'tile-wall', label: 'Ceramic / porcelain tile', color: '#dfe7ea', variants: ['ceramic', 'porcelain'], height: true },
    { id: 'frp', label: 'FRP panels', color: '#f4f1e6', height: true },
    { id: 'panel', label: 'Wood / acoustic panels', color: '#b88a5e', variants: ['wood', 'acoustic'], height: true },
    { id: 'veneer', label: 'Stone / brick veneer', color: '#a58f7a', variants: ['stone', 'brick'], height: true },
    { id: 'glass', label: 'Glass / mirror', color: '#bfe3f0', variants: ['glass', 'mirror'] },
    { id: 'protection', label: 'Corner guards / wall protection', color: '#9aa3ab', variants: ['corner guards', 'crash rail', 'wall protection sheet'], height: true }
  ],
  floor: [
    { id: 'lvt', label: 'LVT', color: '#b99572' },
    { id: 'vct', label: 'VCT', color: '#cfc8bb' },
    { id: 'sheet-vinyl', label: 'Sheet vinyl', color: '#c9c3b5' },
    { id: 'carpet', label: 'Carpet', color: '#7d8796', variants: ['carpet tile', 'broadloom'] },
    { id: 'tile-floor', label: 'Porcelain / ceramic tile', color: '#d7d2c8', variants: ['porcelain', 'ceramic'] },
    { id: 'concrete', label: 'Concrete', color: '#b3b0a8', variants: ['sealed', 'polished'] },
    { id: 'epoxy', label: 'Epoxy', color: '#9fb2a6' },
    { id: 'rubber', label: 'Rubber', color: '#4c4f55' },
    { id: 'wood', label: 'Wood', color: '#a87a4f' },
    { id: 'terrazzo', label: 'Terrazzo', color: '#d8d3ca' }
  ],
  base: [
    { id: 'base-rubber', label: 'Rubber base', color: '#3e4146' },
    { id: 'base-tile', label: 'Tile base', color: '#d7d2c8' },
    { id: 'base-wood', label: 'Wood base', color: '#8c6a4f' }
  ],
  ceiling: [
    { id: 'act', label: 'ACT (lay-in)', color: '#f7f7f3', variants: ['2×2 square edge', '2×2 tegular', '2×4 square edge', '2×4 tegular'] },
    { id: 'gwb', label: 'GWB, painted', color: '#f3f2ee' },
    { id: 'exposed', label: 'Exposed structure', color: '#8d9399', variants: ['painted', 'unpainted'] },
    { id: 'specialty', label: 'Specialty ceiling', color: '#b08a62', variants: ['wood', 'metal'] }
  ]
};
export const optionOf = (surface, id) => (FINISH_OPTIONS[surface] || []).find(o => o.id === id) || null;

/** the plans' finish type (commercial.js TYPES id) → this picker's option + variant. Pure. */
const TYPE_MAP = {
  'fin-carpet-tile': ['floor', 'carpet', 'carpet tile'], 'fin-carpet': ['floor', 'carpet', 'broadloom'], 'fin-lvt': ['floor', 'lvt'], 'fin-vct': ['floor', 'vct'], 'fin-sheetvinyl': ['floor', 'sheet-vinyl'],
  'fin-tile-floor': ['floor', 'tile-floor'], 'fin-polished': ['floor', 'concrete', 'polished'], 'fin-sealed': ['floor', 'concrete', 'sealed'], 'fin-epoxy': ['floor', 'epoxy'], 'fin-rubber-floor': ['floor', 'rubber'],
  'fin-wood-floor': ['floor', 'wood'], 'fin-rubber-base': ['base', 'base-rubber'], 'fin-tile-base': ['base', 'base-tile'], 'fin-wood-base': ['base', 'base-wood'], 'fin-paint': ['wall', 'paint'],
  'fin-wallcovering': ['wall', 'wallcovering'], 'fin-frp': ['wall', 'frp'], 'fin-tile-wall': ['wall', 'tile-wall'], 'fin-veneer': ['wall', 'veneer'], 'fin-accent': ['wall', 'panel', 'acoustic'],
  'fin-corner': ['wall', 'protection', 'corner guards'], 'fin-act': ['ceiling', 'act'], 'fin-gwb-ceiling': ['ceiling', 'gwb'], 'fin-exposed': ['ceiling', 'exposed']
};
const VARIANT_RE = [[/SEMI[\s-]*GLOSS/i, 'semi-gloss'], [/EGGSHELL/i, 'eggshell'], [/SATIN/i, 'satin'], [/\bFLAT\b/i, 'flat'], [/EPOXY/i, 'epoxy'], [/TYPE\s*II\b/i, 'Type II'], [/TYPE\s*I\b/i, 'Type I'],
  [/PORCELAIN/i, 'porcelain'], [/CERAMIC/i, 'ceramic'], [/\bBRICK/i, 'brick'], [/STONE/i, 'stone'], [/MIRROR/i, 'mirror'], [/TEGULAR/i, null], [/WOOD/i, 'wood'], [/METAL/i, 'metal']];
const TEXT_RE = { floor: [[/CARPET\s*TILE/i, 'carpet', 'carpet tile'], [/CARPET|BROADLOOM/i, 'carpet', 'broadloom'], [/\bLVT\b|LUXURY\s*VINYL|\bLVP\b/i, 'lvt'], [/\bVCT\b|VINYL\s*COMP/i, 'vct'], [/SHEET\s*VINYL/i, 'sheet-vinyl'], [/TERRAZZO/i, 'terrazzo'], [/EPOXY|RESINOUS/i, 'epoxy'], [/POLISH/i, 'concrete', 'polished'], [/SEALED|CONCRETE/i, 'concrete', 'sealed'], [/RUBBER/i, 'rubber'], [/WOOD/i, 'wood'], [/PORCELAIN|CERAMIC|\bTILE\b/i, 'tile-floor']],
  base: [[/RUBBER|VINYL|COVE/i, 'base-rubber'], [/TILE/i, 'base-tile'], [/WOOD|MDF/i, 'base-wood']],
  wall: [[/WALL\s*COVER|VINYL\s*WALL/i, 'wallcovering'], [/WALLPAPER/i, 'wallpaper'], [/\bFRP\b/i, 'frp'], [/TILE|PORCELAIN|CERAMIC/i, 'tile-wall'], [/STONE|BRICK/i, 'veneer'], [/ACOUSTIC|WOOD\s*PANEL|SLAT/i, 'panel'], [/MIRROR|GLASS/i, 'glass'], [/CORNER\s*GUARD|CRASH|PROTECTION/i, 'protection'], [/PAINT|EGGSHELL|SATIN|GLOSS|\bFLAT\b/i, 'paint']],
  ceiling: [[/\bACT\b|ACOUSTIC|LAY[\s-]*IN/i, 'act'], [/\bGYP|\bGWB\b|DRYWALL/i, 'gwb'], [/EXPOSED|\bEXP\b/i, 'exposed'], [/WOOD|METAL/i, 'specialty']] };
const variantIn = (opt, text) => { if (!opt || !opt.variants) return ''; for (const [re, v] of VARIANT_RE) if (v && re.test(text) && opt.variants.includes(v)) return v; if (opt.id === 'act') { const g = /2\s*[X×']\s*4/i.test(text) ? '2×4' : /2\s*[X×']\s*2/i.test(text) ? '2×2' : ''; if (g) return g + (/TEGULAR/i.test(text) ? ' tegular' : ' square edge'); } return ''; };
export function optionFromType(typeId, text = '') {
  const m = TYPE_MAP[typeId]; if (!m) return null; const opt = optionOf(m[0], m[1]);
  return { surface: m[0], option: m[1], variant: m[2] || variantIn(opt, text) };
}
export function optionFromText(surface, text = '') {
  for (const [re, id, v] of TEXT_RE[surface] || []) if (re.test(text)) { const opt = optionOf(surface, id); return { surface, option: id, variant: v || variantIn(opt, text) }; }
  return null;
}

const TRADES_OF = { wall: ['paint', 'flooring'], floor: ['flooring'], base: ['trim'], ceiling: ['ceilings', 'drywall', 'paint'] };
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/**
 * What the plans say for one room surface → { option, variant, label, conf: 'blue' | 'yellow', from } or null.
 * 🔵 when the finish key names a known type (record.finishLegend: code → type); 🟡 when only the finish words match. Pure.
 */
export function prefillFor(record, surface, roomName) {
  if (!record || !roomName) return null; const rn = norm(roomName), legend = record.finishLegend || [];
  for (const trade of TRADES_OF[surface] || []) {
    const items = ((record.trades || {})[trade] || {}).items || [];
    for (const it of items) {
      if (!(it.rooms || []).some(r => norm(r) === rn)) continue;
      if (surface === 'wall' && trade === 'flooring' && !/\bwall/i.test(it.item)) continue;   /* a floor tile line is not the walls' finish */
      const lg = (it.finishCodes || []).map(c => legend.find(f => f.code === c)).filter(Boolean);
      for (const f of lg) { const o = optionFromType(f.type, [f.label, f.desc, f.product].join(' ')); if (o && o.surface === surface) return { option: o.option, variant: o.variant, label: f.label || f.code, conf: 'blue', from: 'finish key ' + f.code + (f.sheet ? ' (' + f.sheet + ')' : ''), brand: f.mfr || '', model: f.product || '' }; }
      if (it.type) { const o = optionFromType(it.type, [it.finishLabel, it.item].join(' ')); if (o && o.surface === surface) return { option: o.option, variant: o.variant, label: it.finishLabel || it.item, conf: 'blue', from: 'finish schedule' + (it.ref ? ' (' + it.ref + ')' : ''), brand: it.brand || '', model: '' }; }
      if (trade === 'paint' && surface === 'wall' && /paint/i.test(it.item)) { const o = optionFromText('wall', it.finishLabel || it.item); if (o) return { option: o.option, variant: o.variant, label: it.finishLabel || it.item, conf: 'yellow', from: 'the finish words on the plans' + (it.ref ? ' (' + it.ref + ')' : '') }; }
      const o = optionFromText(surface, [it.finishLabel, it.finish, it.item.replace(/^.*? — /, '')].join(' '));
      if (o && trade !== 'paint') return { option: o.option, variant: o.variant, label: it.finishLabel || it.item, conf: 'yellow', from: 'the finish words on the plans' + (it.ref ? ' (' + it.ref + ')' : '') };
    }
  }
  return null;
}

/** which surface a tap hit: the face normal (world, y up), the height above the level's floor, and the layer it hit. Pure. */
export function surfaceOfHit(n, above, trade, H = 9) {
  if (trade === 'flooring' && n.y > 0.5) return 'floor';
  if (trade === 'ceilings') return 'ceiling';
  if (trade === 'trim') return 'base';
  if (n.y > 0.7) return above < H * 0.5 ? 'floor' : 'ceiling';
  if (n.y < -0.7) return 'ceiling';
  return above < 0.45 ? 'base' : 'wall';
}
const pip = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
/**
 * Where a tap landed: { level, room, wall } on the 3D project (world x = plan x, y up, z = plan y). The room is looked up a
 * little in front of the face (so a wall tap finds the room it faces); the wall is the nearest wall line within its thickness. Pure.
 */
export function locate(P, p, n = { x: 0, y: 1, z: 0 }) {
  const Ls = (P && P.levels) || []; if (!Ls.length) return null;
  const level = Ls.slice().sort((a, b) => (b.elevation || 0) - (a.elevation || 0)).find(L => (L.elevation || 0) <= p.y + 0.3) || Ls[0];
  const horiz = Math.abs(n.y) < 0.5, q = horiz ? { x: p.x + n.x * 0.8, y: p.z + n.z * 0.8 } : { x: p.x, y: p.z };
  const room = (level.rooms || []).find(r => r.points && r.points.length > 2 && pip(q, r.points)) || null;
  let wall = null, best = 1e9;
  if (horiz) (level.walls || []).forEach(w => {
    const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L2 = dx * dx + dy * dy; if (L2 < 0.01) return;
    const t = ((p.x - w.a.x) * dx + (p.z - w.a.y) * dy) / L2; if (t < -0.02 || t > 1.02) return;
    const d = Math.abs((p.x - w.a.x) * dy - (p.z - w.a.y) * dx) / Math.sqrt(L2); if (d <= (w.thickness || 0.4) / 2 + 0.4 && d < best) { best = d; wall = w; }
  });
  return { level, room, wall };
}

/** a finish mark's one-line label: "Walls: Ceramic / porcelain tile — porcelain (4 ft high)". Pure. */
export function finishText(f) {
  if (!f) return ''; const o = optionOf(f.surface, f.option), name = (FINISH_SURFACES.find(s => s[0] === f.surface) || [0, ''])[1];
  return name + ': ' + (f.label || (o && o.label) || f.option) + (f.variant ? ' — ' + f.variant : '') + (f.height ? ' (' + f.height + ' ft high)' : (o && o.id === 'tile-wall' ? ' (height not set)' : ''));
}
export const finishColor = f => { const o = f && optionOf(f.surface, f.option); return (o && o.color) || '#cccccc'; };

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const FINISH_CSS = `
.fp-tabs{display:flex;gap:4px;margin:4px 0 8px}.fp-tabs button{flex:1;min-height:38px;border:0;border-radius:9px;background:rgba(255,255,255,.08);color:inherit;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}
.fp-tabs button.on{background:#d9a036;color:#16171a}
.fp-opts{display:grid;grid-template-columns:1fr 1fr;gap:5px}.fp-opts button{min-height:40px;border:1px solid rgba(255,255,255,.12);border-radius:9px;background:rgba(255,255,255,.05);color:inherit;font:12px Inter,system-ui,sans-serif;text-align:left;padding:5px 8px;cursor:pointer;display:flex;gap:7px;align-items:center}
.fp-opts button.on{outline:2px solid #d9a036;background:rgba(217,160,54,.14)}.fp-opts i{width:14px;height:14px;border-radius:4px;flex:none;border:1px solid rgba(0,0,0,.25)}
.fp-src{font-size:12px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.06);margin:6px 0}.fp-src.b{border-left:3px solid #4a90d9}.fp-src.y{border-left:3px solid #d9a036}.fp-src.m{border-left:3px solid #8bc34a}
.fp-np{font-size:12px;opacity:.75;margin-top:8px}
.t3d-light .fp-tabs button,.t3d-light .fp-opts button,.t3d-light .fp-src{background:rgba(0,0,0,.05)}
`;
/**
 * The panel body for one surface: tabs, options, the plans' source line, variant / height / brand / where-to-find. Returns HTML.
 * state: { surface, option, variant, height, brand, model, color, where[], note, prefill, roomName, wallOnly, wallAvail, byName }
 */
export function pickerHtml(st) {
  const opts = FINISH_OPTIONS[st.surface] || [], cur = optionOf(st.surface, st.option), pf = st.prefill;
  const same = pf && pf.option === st.option && (!pf.variant || pf.variant === st.variant);
  const src = !st.option ? (pf ? '' : '<div class="fp-src">The plans do not name this finish — pick one.</div>')
    : same ? `<div class="fp-src ${pf.conf === 'blue' ? 'b' : 'y'}">${pf.conf === 'blue' ? '🔵 named by the plans' : '🟡 matched from the finish words'}: ${esc(pf.label)} — ${esc(pf.from)}</div>`
    : `<div class="fp-src m">✎ chosen by staff${st.byName ? ' — ' + esc(st.byName) : ''}${pf ? ` · the plans say ${esc(pf.label)} (${pf.conf === 'blue' ? '🔵' : '🟡'})` : ''}</div>`;
  return `<div class="fp-tabs">${FINISH_SURFACES.map(([k, n]) => `<button data-fs="${k}" class="${k === st.surface ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="hint">${esc(st.roomName || 'Room not found here')}${st.wallAvail ? ` · <label style="display:inline-flex;gap:5px;align-items:center;margin:0"><input type="checkbox" data-fw style="width:auto;min-height:0"${st.wallOnly ? ' checked' : ''}> this wall only</label>` : ''}</div>
    ${src}
    <div class="fp-opts">${opts.map(o => `<button data-fo="${o.id}" class="${o.id === st.option ? 'on' : ''}"><i style="background:${o.color}"></i>${esc(o.label)}${pf && pf.option === o.id ? ' ' + (pf.conf === 'blue' ? '🔵' : '🟡') : ''}</button>`).join('')}</div>
    ${cur && cur.variants ? `<label>${cur.id === 'paint' ? 'Sheen' : cur.id === 'act' ? 'Grid / tile' : 'Kind'}</label><select data-fv><option value="">— pick —</option>${cur.variants.map(v => `<option${v === st.variant ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>` : ''}
    ${cur && cur.height ? `<label>Height ft (wainscot / panel — blank = not set; we never guess it)</label><input type="number" step="0.25" min="0.25" max="30" data-fh value="${st.height == null ? '' : esc(st.height)}">` : ''}
    <div class="row"><div><label>Brand</label><input data-fb value="${esc(st.brand)}" placeholder="e.g. Sherwin-Williams"></div><div><label>Model / product</label><input data-fm value="${esc(st.model)}"></div></div>
    <label>Color / pattern</label><input data-fc value="${esc(st.color)}">
    <label>Where to find it (supplier, rep, store — one per line)</label><textarea data-fwh rows="2">${esc((st.where || []).join('\n'))}</textarea>
    <label>Notes</label><textarea data-fn rows="2">${esc(st.note)}</textarea>
    <div class="fp-np">🔎 Saved finishes go to Needs pricing with the brand and where to find it — no price is set here.</div>`;
}
