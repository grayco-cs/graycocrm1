// patch PASCAL3D: GrayCo's own small icons for the 3D editor's tools (used at build time by vite.config.js). Pascal's icon pictures
// are not licensed for reuse, so every fixed icon path in its code becomes one of these drawings: a soft tile with a symbol.
const GLYPH = {
  wall: '🧱', door: '🚪', window: '🪟', stairs: '🪜', roof: '🏠', fence: '🚧', column: '🏛', beam: '➖', elevator: '🛗',
  floor: '⬜', ceiling: '⬛', zone: '🔲', 'spawn-point': '📍', shelf: '🗄', duct: '💨', 'duct-fitting': '🔩', registers: '🌀',
  HVAC: '❄', 'dwv-pipes': '🚰', lineset: '〰', room: '🛏', 'polygon-room': '⬠', 'divide-room': '✂', kitchen: '🍳', bathroom: '🛁',
  appliance: '🧺', couch: '🛋', item: '📦', cube: '🧊', box: '📦', building: '🏢', level: '📚', site: '🗺', 'site-flag': '🚩',
  settings: '⚙', paint: '🎨', measure: '📏', blueprint: '📐', floorplan: '📐', topview: '🔭', mesh: '🕸', select: '👆',
  pan: '✋', rotate: '🔄', resize: '↔', plugins: '🧩', signs: '🪧', tree: '🌳', terrain: '⛰', 'terrain-raise': '⛰',
  'terrain-lower': '🕳', 'terrain-smooth': '〰', 'terrain-flatten': '➖', mezzanine: '🪜', skylight: '☀', 'solar-panel': '🔆',
  chimney: '🏭', cupola: '🕌', dormer: '🏘', gutter: '🌧', downspout: '⬇', 'ridge-vent': '🔺', 'box-vent': '◻',
  'turbine-vent': '🌀', 'eyebrow-vent': '◠', 'lean-to-extension': '📐', 'structural-grid': '#',
};

export function iconDataUri(name) {
  const g = GLYPH[name] || String(name || '?').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || '?';
  const big = g.length <= 2 && /[^\x00-\x7f]/.test(g);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="4" width="56" height="56" rx="14" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2"/><text x="32" y="${big ? 43 : 41}" font-size="${big ? 30 : 24}" font-family="system-ui,sans-serif" font-weight="700" text-anchor="middle" fill="#44403c">${g.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27');
}

export const CURSOR_URI = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><path d="M3 2l12 7-5 1.5L8 16z" fill="#1c1917" stroke="#fff" stroke-width="1.2"/></svg>');
