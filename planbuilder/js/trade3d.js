// 🧊 Trade 3D (patch AUTOTAKEOFF, owner add-ons): the auto takeoff's PlanBuilder model shown BY TRADE — every discipline the
// plan set has, each its own layer, in groups: Site · Structure · Envelope · Interiors · MEP · Fire / Low voltage · Markups.
// On / off, "only this", presets, peel-away of the outer layers, a section cut by level, camera fly-to views, hover glow, and an
// info card for any element (trade, item, qty + unit, sheet / source, "Open sheet", confidence 🔵 / 🟡 / blank, flags,
// "Details for this"). 📐 Details: the set's detail callouts as pins where they sit on a floor plan (plandetails.js) and a
// list of every detail by sheet; a pin opens the detail's own drawing cropped from its sheet.
// Reuses PlanBuilder's engine: three.js (vendor), geom.js (wall pieces around openings, roof triangles), layers.js
// buildSystemLayers (the framing / foundation / MEP members Studio builds, instanced) and planlayers3d.js (the plan-set
// discipline layers: columns, footings, ducts, units, pipes, fixtures, lights, heads, paving, curbs, utilities, trees).
// Never invents: what the takeoff left blank (an item with no quantity, or an element a plan question is open on) is drawn
// HATCHED with a magenta outline; a discipline that is on the sheets but could not be read gets its layer row, marked
// "on the plans — not read", with nothing drawn for it.
// Dark by default (neutral charcoal — never a blue-tinted dark), light mode on a toggle (remembered on this device).
// Performance: one merged mesh per (trade, item, material) (few draw calls on big sets), framing instanced, render on
// demand only, shadows off on phones and low-power devices, pixel ratio capped.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wallLength, wallPieces, roofTriangles } from './geom.js';
import { buildSystemLayers } from './layers.js';
import { planLayers3D } from './planlayers3d.js';

// order = outside → inside (peel-away removes from the top of this list); g = panel group
export const LAYER_GROUPS = [['site', 'Site'], ['structure', 'Structure'], ['envelope', 'Envelope'], ['interiors', 'Interiors'], ['mep', 'MEP'], ['firelv', 'Fire / Low voltage'], ['markups', 'Markups']];
export const TRADE_LAYERS = [
  { id: 'roofing', name: 'Roofing', color: '#8a96a0', g: 'envelope' },
  { id: 'siding', name: 'Siding / stone / exterior', color: '#d9cdb6', g: 'envelope' },
  { id: 'windows', name: 'Windows', color: '#7fd0f0', g: 'envelope' },
  { id: 'doors', name: 'Doors', color: '#d08a4c', g: 'envelope' },
  { id: 'paint', name: 'Paint', color: '#efe2c8', g: 'interiors' },
  { id: 'drywall', name: 'Drywall', color: '#f1efe9', g: 'interiors' },
  { id: 'ceilings', name: 'ACT ceilings', color: '#f5f5f0', g: 'interiors' },
  { id: 'insulation', name: 'Insulation', color: '#ff9fb4', g: 'envelope' },
  { id: 'framing', name: 'Framing', color: '#e6b46a', g: 'structure' },
  { id: 'steel', name: 'Columns / beams', color: '#ff7a59', g: 'structure' },
  { id: 'hvac', name: 'HVAC', color: '#b9c6d0', g: 'mep' },
  { id: 'plumbing', name: 'Plumbing', color: '#4aa8ff', g: 'mep' },
  { id: 'electrical', name: 'Electrical', color: '#ffd23f', g: 'mep' },
  { id: 'fire', name: 'Fire sprinklers', color: '#ff4d57', g: 'firelv' },
  { id: 'firealarm', name: 'Fire alarm', color: '#ff8a3d', g: 'firelv' },
  { id: 'lowvolt', name: 'Low voltage / data', color: '#b78cff', g: 'firelv' },
  { id: 'casework', name: 'Casework / cabinets', color: '#a77b52', g: 'interiors' },
  { id: 'stairs', name: 'Stairs / railings', color: '#c9b79c', g: 'interiors' },
  { id: 'trim', name: 'Base & trim', color: '#9a7656', g: 'interiors' },
  { id: 'flooring', name: 'Flooring', color: '#c49662', g: 'interiors' },
  { id: 'concrete', name: 'Concrete / foundation', color: '#b4b0a6', g: 'structure' },
  { id: 'siteutil', name: 'Site utilities', color: '#33c3b0', g: 'site' },
  { id: 'landscape', name: 'Landscaping / trees', color: '#5fbf5a', g: 'site' },
  { id: 'site', name: 'Paving / curbs / site', color: '#9aa0a6', g: 'site' },
  { id: 'details', name: '📐 Details', color: '#f2c94c', g: 'markups' }
];
export const PRESETS = {
  all: TRADE_LAYERS.map(t => t.id),
  site: ['site', 'siteutil', 'landscape', 'concrete'],
  structure: ['concrete', 'framing', 'steel'],
  envelope: ['roofing', 'siding', 'windows', 'doors', 'insulation', 'concrete'],
  mep: ['hvac', 'plumbing', 'electrical', 'fire', 'firealarm', 'lowvolt'],
  finishes: ['paint', 'drywall', 'ceilings', 'flooring', 'trim', 'doors', 'casework', 'stairs', 'concrete']
};
const NAME = Object.fromEntries(TRADE_LAYERS.map(t => [t.id, t.name]));
const COLOR = Object.fromEntries(TRADE_LAYERS.map(t => [t.id, t.color]));
const SYS_TRADE = { found: 'concrete', rebar: 'concrete', frame: 'framing', intfr: 'framing', extfr: 'framing', deck: 'framing', hvac: 'hvac', plumb: 'plumbing', ugp: 'plumbing', elec: 'electrical', fire: 'fire', site: 'site' };
const DISC_LABEL = { S: 'structural', M: 'mechanical', P: 'plumbing', E: 'electrical', FP: 'fire protection', C: 'civil', L: 'landscape' };
const KIND_NAME = { column: 'Column', beam: 'Beam', footing: 'Footing', duct: 'Duct', unit: 'Unit', diffuser: 'Diffuser', pipe: 'Pipe', fixture: 'Fixture', panel: 'Panel', light: 'Light', head: 'Sprinkler head', paving: 'Paving', curb: 'Curb', utility: 'Utility line', tree: 'Tree', building: 'Building pad' };
function planTrade(d, kind, tag) {
  if (d === 'S') return kind === 'footing' ? 'concrete' : (kind === 'column' || kind === 'beam') ? 'steel' : 'concrete';
  if (d === 'M') return 'hvac'; if (d === 'P') return 'plumbing'; if (d === 'FP') return 'fire';
  if (d === 'E') return /\b(FA|FACP|SD|HS|PULL)\b/i.test(tag || '') ? 'firealarm' : /\b(DATA|TEL|TV|CATV|WAP|CCTV|AV)\b/i.test(tag || '') ? 'lowvolt' : 'electrical';
  if (d === 'L') return 'landscape';
  if (d === 'C') return kind === 'utility' ? 'siteutil' : 'site';
  return null;
}
// which layers a sheet speaks for (for "on the plans — not read")
function sheetTrades(sh) {
  const t = String(sh.title || '').toUpperCase(), d = sh.disc, out = [];
  if (/FIRE\s+ALARM/.test(t)) out.push('firealarm');
  if (/LOW\s+VOLTAGE|TECHNOLOGY|DATA|TELECOM|SECURITY|AUDIO|\bAV\b/.test(t) || /^T-?\d/.test(sh.number || '')) out.push('lowvolt');
  if (/STAIR|RAIL/.test(t)) out.push('stairs');
  if (/CASEWORK|CABINET|MILLWORK|KITCHEN/.test(t)) out.push('casework');
  if (out.length) return out;
  if (d === 'C') return /UTILIT|SEWER|WATER|STORM|DRAIN/.test(t) ? ['siteutil'] : ['site'];
  if (d === 'L') return ['landscape']; if (d === 'S') return ['concrete', 'steel']; if (d === 'M') return ['hvac']; if (d === 'P') return ['plumbing'];
  if (d === 'E') return ['electrical']; if (d === 'FP') return ['fire'];
  if (sh.kind === 'roof') return ['roofing'];
  return [];
}
const s = v => (v == null ? '' : String(v)).trim();
const low = v => s(v).toLowerCase();
const norm = v => low(v).replace(/\broom\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const esc = v => s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const THEME_KEY = 'gc_t3d_theme';
export function savedTheme() { try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } }

// ---------------------------------------------------------------- materials
function hatchTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#f1e8ef'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#e040c8'; g.lineWidth = 3.5;
  for (let i = -64; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function gridTexture(base) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(120,120,120,.55)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function noiseTexture(base, spread, lines) {   // asphalt / grass: a fine grain (+ parking stripes)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) { const v = (rnd() - 0.5) * spread; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5); }
  if (lines) { g.strokeStyle = 'rgba(245,245,240,.85)'; g.lineWidth = 2; for (let x = 4; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, 60); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* finishes as distinct materials (commercial.js TYPES look keys): tile grid, carpet grain, LVT planks, VCT checker,
   wallpaper pattern, FRP pebble sheen, sealed concrete, epoxy gloss, plastic laminate, solid surface */
const LOOKS = {
  carpet: { c: '#7d7871', r: 1, tex: 'carpet' }, tile: { c: '#e2ddd3', r: 0.35, tex: 'tile' }, lvt: { c: '#b98e5f', r: 0.5, tex: 'plank' }, vct: { c: '#d9d3c6', r: 0.45, tex: 'checker' },
  concretefloor: { c: '#b8b5ad', r: 0.7, tex: 'grain' }, epoxy: { c: '#9aa3a6', r: 0.12, tex: '' }, rubber: { c: '#3f4246', r: 0.9, tex: 'grain' }, wood: { c: '#a8774a', r: 0.5, tex: 'plank' },
  wallpaper: { c: '#d8cdb8', r: 0.8, tex: 'paper' }, frp: { c: '#f1efe8', r: 0.25, tex: 'pebble' }, plam: { c: '#8a5a3c', r: 0.4, tex: '' }, solidsurface: { c: '#f2f1ec', r: 0.2, tex: '' },
  paint: { c: '#f2e6cf', r: 0.85, tex: '' }, act: { c: '#ffffff', r: 0.95, tex: 'tile' }, rubberbase: { c: '#4a4d52', r: 0.8, tex: '' },
  storefront: { c: '#b9bec4', r: 0.3, m: 0.75, tex: '' }, hmdoor: { c: '#7d858c', r: 0.38, m: 0.55, tex: '' }, wooddoor: { c: '#c9a274', r: 0.55, tex: 'veneer' }, coiling: { c: '#9aa1a8', r: 0.35, m: 0.6, tex: 'ribs' }, sectional: { c: '#e7e6e2', r: 0.5, tex: 'panels' }, glassdoor: { c: '#a9dcf2', r: 0.05, tex: '' }
};
function finishTexture(kind, base) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grain = (n, a) => { for (let i = 0; i < n; i++) { const v = (rnd() - 0.5) * a; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * 128, rnd() * 128, 1.2, 1.2); } };
  if (kind === 'carpet') grain(5000, 0.35);
  if (kind === 'grain') grain(1600, 0.18);
  if (kind === 'tile') { g.strokeStyle = 'rgba(110,105,98,.55)'; g.lineWidth = 2; for (let x = 0; x <= 128; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.moveTo(0, x); g.lineTo(128, x); g.stroke(); } grain(600, 0.08); }
  if (kind === 'plank' || kind === 'veneer') { for (let y = 0; y < 128; y += 16) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.04 + rnd() * 0.08})`; g.fillRect(0, y, 128, 16); g.strokeStyle = 'rgba(60,40,25,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); if (kind === 'plank') { const x = rnd() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } } for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(80,50,30,.12)'; g.beginPath(); const y = rnd() * 128; g.moveTo(0, y); g.bezierCurveTo(40, y + 3, 80, y - 3, 128, y + 1); g.stroke(); } }
  if (kind === 'checker') { g.fillStyle = 'rgba(0,0,0,.07)'; for (let x = 0; x < 128; x += 32) for (let y = 0; y < 128; y += 32) if (((x + y) / 32) % 2) g.fillRect(x, y, 32, 32); grain(800, 0.1); }
  if (kind === 'paper') { g.strokeStyle = 'rgba(120,100,70,.22)'; g.lineWidth = 3; for (let x = 0; x < 128; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } grain(900, 0.1); }
  if (kind === 'pebble') { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.3})`; g.beginPath(); g.arc(rnd() * 128, rnd() * 128, 0.9 + rnd(), 0, 7); g.fill(); } }
  if (kind === 'ribs') { for (let y = 0; y < 128; y += 8) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y, 128, 2); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y + 2, 128, 1); } }
  if (kind === 'panels') { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; for (let y = 0; y <= 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } g.strokeStyle = 'rgba(0,0,0,.1)'; for (let x = 0; x < 128; x += 32) for (let y = 0; y < 128; y += 32) g.strokeRect(x + 5, y + 6, 22, 20); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(kind === 'tile' ? 0.5 : kind === 'carpet' ? 0.25 : 0.33, kind === 'tile' ? 0.5 : kind === 'carpet' ? 0.25 : 0.33); return t;
}
export function lookColor(look) { return (LOOKS[look] || {}).c || ''; }
function glowTexture(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  if (dark) { r.addColorStop(0, 'rgba(70,74,78,1)'); r.addColorStop(0.55, 'rgba(36,38,42,1)'); r.addColorStop(1, 'rgba(22,23,26,0)'); }
  else { r.addColorStop(0, 'rgba(236,238,240,1)'); r.addColorStop(0.6, 'rgba(226,229,232,1)'); r.addColorStop(1, 'rgba(226,229,232,0)'); }
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
  g.fillStyle = fg; g.font = '700 ' + (text.length > 4 ? 30 : 40) + 'px Inter,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FLOOR_COLORS = [[/carpet/i, '#8f8a83'], [/porcelain|ceramic|tile/i, '#d7d2c8'], [/lvp|lvt|vinyl|plank|wood|laminate/i, '#b88b5a'], [/vct/i, '#cfc9bd'], [/concrete|sealed/i, '#b5b2aa']];
const UTIL_COLOR = [[/\b(SS|SAN)\b/i, '#8d6e4f'], [/\b(SD|STORM)\b/i, '#2fb7a3'], [/\b(W|WATER|FS|FIRE)\b/i, '#3d8fe0'], [/\b(G|GAS)\b/i, '#f2c94c'], [/\b(E|ELEC)\b/i, '#ff7a59']];
let SITE_MATS = null;
function siteLook(o, trade, kind, tag) {   // the site reads as a site: asphalt with stripes, concrete curbs, coloured utility runs, trees
  if (!SITE_MATS) SITE_MATS = {
    asphalt: new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.96, map: noiseTexture('#4a4d52', 0.18, false) }),
    parking: new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.96, map: noiseTexture('#4a4d52', 0.18, true) }),
    walk: new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.92, map: noiseTexture('#c9c6bd', 0.08, false) }),
    curb: new THREE.LineBasicMaterial({ color: '#e9e6dc' }), tree: new THREE.MeshStandardMaterial({ color: '#4f9a4a', roughness: 0.9 })
  };
  if (kind === 'paving' && o.isMesh) { const t = String(tag || ''); o.material = /PARKING/i.test(t) ? SITE_MATS.parking : /WALK|SIDEWALK|CONCRETE/i.test(t) ? SITE_MATS.walk : SITE_MATS.asphalt; if (o.material.map) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; o.material.map.repeat.set(Math.max(1, (b.max.x - b.min.x) / 18), Math.max(1, (b.max.y - b.min.y) / 18)); } o.receiveShadow = true; }
  else if (kind === 'curb' && o.isLine) o.material = SITE_MATS.curb;
  else if (kind === 'utility' && o.isLine) { const c = (UTIL_COLOR.find(([re]) => re.test(tag || '')) || [0, COLOR.siteutil])[1]; o.material = new THREE.LineBasicMaterial({ color: c }); }
  else if (kind === 'tree' && o.isMesh) o.material = SITE_MATS.tree;
}

// ---------------------------------------------------------------- what an element is in the takeoff
function itemIndex(record) {
  const by = {}; Object.entries((record && record.trades) || {}).forEach(([k, tr]) => { by[k] = tr.items || []; });
  const find = (trade, pred) => (by[trade] || []).find(pred) || null;
  return {
    flags: k => ((record && record.trades && record.trades[k] && record.trades[k].flags) || []),
    wall: ext => find('framing', i => i.item === (ext ? 'Exterior wall' : 'Interior wall')),
    board: () => find('drywall', i => /^wall board/i.test(i.item)),
    insul: () => find('insulation', () => true),
    opening: (trade, mark) => (mark ? find(trade, i => i.mark === mark) : null) || find(trade, i => /no tag/i.test(i.item)) || find(trade, i => i.total),
    room: (trade, name) => find(trade, i => (i.rooms || []).some(r => norm(r) === norm(name))) || find(trade, i => /rooms with no|no .*finish/i.test(i.item) && (i.rooms || []).some(r => norm(r) === norm(name))) || null,
    roomBlank: (trade, name) => find(trade, i => i.qty == null && (i.rooms || []).some(r => norm(r) === norm(name))),
    slab: () => find('concrete', i => /slab/i.test(i.item)),
    tagged: (trade, tag) => (tag ? find(trade, i => low(i.item).includes(low(tag).replace(/-?\d+$/, ''))) : null),
    any: trade => find(trade, () => true)
  };
}
// which trades a detail is about (from its title) — "Details for this" on an element card
const DETAIL_TRADE = [[/STAIR|RAIL|GUARD|LANDING/, ['stairs']], [/KITCHEN|CABINET|VANITY|CASEWORK|MILLWORK|BAR\b|ISLAND/, ['casework']], [/ROOF|EAVE|RAKE|FASCIA|RIDGE|GUTTER/, ['roofing']],
  [/WALL\s+SECTION|BUILDING\s+SECTION/, ['framing', 'siding', 'insulation', 'drywall', 'concrete', 'roofing']], [/FOOTING|FOUNDATION|SLAB|PIER/, ['concrete']], [/WINDOW|SILL|HEAD|JAMB/, ['windows']], [/DOOR/, ['doors']],
  [/ELEVATION/, ['siding', 'windows', 'doors']], [/SHOWER|BATH|TOILET|LAUNDRY/, ['plumbing', 'paint', 'flooring']], [/FIREPLACE|HEARTH|CHIMNEY/, ['siding', 'framing']], [/DECK|PORCH/, ['framing']]];
function detailTrades(title) { const t = String(title || '').toUpperCase(); const out = new Set(); DETAIL_TRADE.forEach(([re, L]) => { if (re.test(t)) L.forEach(x => out.add(x)); }); return out; }

export class Trade3D {
  /** el: container · P: PlanBuilder project · record: the auto takeoff record ·
   *  opts: { onOpenSheet(info), low, catalog, capture, sheets (planreader sheets: which disciplines are on the plans),
   *          details ({callouts, details} from plandetails.detailsOf), renderDetail(detail) → Promise<HTMLCanvasElement|string>,
   *          theme 'dark'|'light', subView (view-only, no confidence / flags / methods) } */
  constructor(el, P, record, opts = {}) {
    this.el = el; this.P = P; this.record = record || { trades: {} }; this.opts = opts;
    const phone = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
    this.phone = phone; this.quality = opts.low || phone ? 'low' : 'high';
    this.theme = opts.theme || savedTheme();
    el.classList.add('t3d'); el.classList.toggle('t3d-light', this.theme === 'light');
    this.on = Object.fromEntries(TRADE_LAYERS.map(t => [t.id, true]));
    this.peel = 0; this.cut = null; this.groups = {}; this.ix = itemIndex(this.record);
    this.details = opts.details || { callouts: [], details: [] };
    this._build();
  }
  _mat(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.74, metalness: 0.02 }, o)); }
  _build() {
    const el = this.el, W = el.clientWidth || 800, H = el.clientHeight || 600, low = this.quality === 'low';
    const R = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!this.opts.capture, powerPreference: low ? 'low-power' : 'high-performance' });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H); R.outputColorSpace = THREE.SRGBColorSpace; R.setClearColor(0x000000, 0);
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = !low; R.shadowMap.type = THREE.PCFSoftShadowMap; R.localClippingEnabled = true;
    el.append(R.domElement); R.domElement.style.touchAction = 'none'; R.domElement.className = 't3d-canvas';
    const S = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.hemi = new THREE.HemisphereLight('#ffffff', '#b9b3a8', 0.55); S.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff1dc', 1.9); sun.castShadow = !low; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.radius = 4; S.add(sun, sun.target);
    this.rim = new THREE.DirectionalLight('#f4f4f2', 0.9); S.add(this.rim, this.rim.target);
    this.hatch = hatchTexture();
    this.root = new THREE.Group(); S.add(this.root);
    this._model();
    this._detailPins();
    // + AUTOTAKEOFF round 3: plan lines no other sheet backs (doubtful) — faint dashed outlines at floor level, never counted, not pickable
    if (!this.opts.subView) this.P.levels.forEach(L => { if (!L.doubtfulWalls || !L.doubtfulWalls.length) return; const E = (L.elevation || 0) + 0.05, pts = [];
      L.doubtfulWalls.forEach(w => { pts.push(new THREE.Vector3(w.a.x, E, w.a.y), new THREE.Vector3(w.b.x, E, w.b.y)); });
      const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#e05a5a', transparent: true, opacity: 0.45, dashSize: 0.8, gapSize: 0.6 }));
      ls.computeLineDistances(); ls.raycast = () => {}; ls.userData.edge = true; ls.userData.doubtful = true; this._add('doubtful', ls); });
    // frame the BUILDING (not the site) — the camera fits what was built
    const box = new THREE.Box3(); for (const g of this.root.children) if (!['site', 'siteutil', 'landscape', 'details', 'doubtful'].includes(g.name)) box.expandByObject(g);
    if (box.isEmpty()) box.setFromObject(this.root); if (box.isEmpty()) box.set(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 10, 10));
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), r = Math.max(size.x, size.z, size.y * 1.5, 20);
    const all = new THREE.Box3().setFromObject(this.root), gr = Math.max(r * 2.2, all.isEmpty() ? 0 : all.getSize(new THREE.Vector3()).length() * 0.7);
    this.shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(gr, 64), new THREE.ShadowMaterial({ opacity: 0.22 })); this.shadowCatcher.rotation.x = -Math.PI / 2; this.shadowCatcher.position.set(c.x, box.min.y - 0.9, c.z); this.shadowCatcher.receiveShadow = true; S.add(this.shadowCatcher);
    this.pad = new THREE.Mesh(new THREE.CircleGeometry(gr, 64), new THREE.MeshBasicMaterial({ map: glowTexture(true), transparent: true, depthWrite: false })); this.pad.rotation.x = -Math.PI / 2; this.pad.position.set(c.x, box.min.y - 0.95, c.z); this.pad.renderOrder = -2; S.add(this.pad);
    this.gridH = new THREE.GridHelper(gr * 1.6, Math.round(gr * 1.6 / 10), 0x3a3d42, 0x2a2c30); this.gridH.position.set(c.x, box.min.y - 0.97, c.z); this.gridH.material.transparent = true; this.gridH.material.opacity = 0.55; this.gridH.material.depthWrite = false; S.add(this.gridH);
    sun.position.set(c.x + r * 0.9, c.y + r * 1.4, c.z + r * 0.6); sun.target.position.copy(c);
    this.rim.position.set(c.x - r * 1.2, c.y + r * 0.7, c.z - r * 1.1); this.rim.target.position.copy(c);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -r * 1.1; sc.right = sc.top = r * 1.1; sc.near = 1; sc.far = r * 5; sc.updateProjectionMatrix();
    const cam = this.camera = new THREE.PerspectiveCamera(38, W / H, 0.5, r * 30); cam.position.copy(this._iso(c, r));
    const ctl = this.controls = new OrbitControls(cam, R.domElement); ctl.target.copy(c); ctl.enableDamping = true; ctl.dampingFactor = 0.09; ctl.maxPolarAngle = Math.PI * 0.495; ctl.update();
    this.center = c; this.radius = r; this.box = box;
    ctl.addEventListener('change', () => this.render());
    ctl.addEventListener('start', () => { this._fly = null; });
    // picking (a tap that is not a drag) + hover glow (mouse only)
    let down = null; R.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    R.domElement.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) this.pick(e.clientX, e.clientY); down = null; });
    let ht = 0; R.domElement.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons) return; const n = performance.now(); if (n - ht < 70) return; ht = n; this.hover(e.clientX, e.clientY); });
    R.domElement.addEventListener('pointerleave', () => this.hover(null));
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(el);
    this.setTheme(this.theme, true);
    this.apply(); this.render(); setTimeout(() => this.render(), 50);
  }
  _iso(c, r) { return new THREE.Vector3(c.x + r * 0.95, c.y + r * 0.72, c.z + r * 1.12); }
  setTheme(t, quiet) {
    this.theme = t === 'light' ? 'light' : 'dark'; const dark = this.theme === 'dark';
    this.el.classList.toggle('t3d-light', !dark);
    if (!quiet) { try { localStorage.setItem(THEME_KEY, this.theme); } catch (e) { /* private window */ } }
    if (this.pad) { this.pad.material.map = glowTexture(dark); this.pad.material.needsUpdate = true; }
    if (this.gridH) { this.gridH.visible = dark; }
    if (this.shadowCatcher) this.shadowCatcher.material.opacity = dark ? 0.35 : 0.18;
    this.hemi.intensity = dark ? 0.42 : 0.6; this.rim.intensity = dark ? 1.1 : 0.35; this.renderer.toneMappingExposure = dark ? 1.1 : 1.02;
    if (this._edgeMat) { this._edgeMat.color.set(dark ? '#1b1c1f' : '#5b5650'); this._edgeMat.opacity = dark ? 0.45 : 0.28; }
    this.render();
  }
  resize() { const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return; this.renderer.setSize(W, H); this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.render(); }
  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0; let more = false;
      if (this._fly) { const f = this._fly, k = Math.min(1, (performance.now() - f.t0) / f.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        this.camera.position.lerpVectors(f.p0, f.p1, e); this.controls.target.lerpVectors(f.c0, f.c1, e); if (k >= 1) this._fly = null; more = true; }
      const moving = this.controls.update(); this.renderer.render(this.scene, this.camera); if (this.onFrame) this.onFrame(); if (moving || more) this.render();
    });
  }
  renderNow() { if (this._fly) { this.camera.position.copy(this._fly.p1); this.controls.target.copy(this._fly.c1); this._fly = null; } this.controls.update(); this.renderer.render(this.scene, this.camera); if (this.onFrame) this.onFrame(); }
  flyTo(pos, target, ms = 650) { this._fly = { p0: this.camera.position.clone(), p1: pos.clone(), c0: this.controls.target.clone(), c1: target.clone(), t0: performance.now(), ms }; this.render(); }
  dispose() { try { this._ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); } catch (e) { /* ignore */ } }

  // ---------------------------------------------------------------- the model, by trade
  _model() {
    const P = this.P, ix = this.ix, low = this.quality === 'low';
    const bins = new Map();   // trade|item|material → { geos, mat, info }
    const subV = !!this.opts.subView; const put = (trade, info, mat, geo) => { const blank = !subV && (!info || info.blank); const key = trade + '|' + (info && info.id || info && info.item || '') + '|' + (blank ? 'hatch' : mat.uuid); let b = bins.get(key); if (!b) { b = { trade, info, mat: blank ? this._hatchMat(mat) : mat, geos: [], blank }; bins.set(key, b); } b.geos.push(geo); };
    const infoOf = (trade, it, extra) => ({ trade, id: it && it.id, item: it ? it.item : (extra && extra.item) || NAME[trade], qty: it ? it.qty : null, unit: it ? it.unit : '', ref: it ? it.ref : (extra && extra.ref) || '', method: it ? it.method : (extra && extra.method) || 'not in the takeoff', confidence: it ? it.confidence : null, blank: !!(extra && extra.blank) || (it ? it.qty == null : !!(extra && extra.blankIfNone)), level: extra && extra.level, where: extra && extra.where, sheet: extra && extra.sheet, alt: it && it.alt });
    const openQ = new Set((P.planQuestions || []).filter(q => q.answer == null).map(q => q.id)), un = o => (o.unverified || []).some(id => openQ.has(id));
    const M = {
      siding: this._mat('#e6dcc8', { roughness: 0.88 }), drywall: this._mat('#f3f2ee', { roughness: 0.95 }), paint: this._mat('#f2e6cf', { roughness: 0.85 }), insul: this._mat('#f3a9b7', { roughness: 1 }),
      door: this._mat('#a8754a', { roughness: 0.6 }), frame: this._mat('#6b6f73', { metalness: 0.4, roughness: 0.45 }), glass: new THREE.MeshPhysicalMaterial({ color: '#a9dcf2', roughness: 0.04, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, transparent: true, opacity: 0.36, depthWrite: false }),
      trim: this._mat('#8c6a4f'), act: this._mat('#ffffff', { map: gridTexture('#f7f7f3'), roughness: 0.95 }), slab: this._mat('#b3b0a8', { roughness: 0.95 }), roof: this._mat('#6f7a83', { roughness: 0.7, side: THREE.DoubleSide })
    };
    const lookMat = {}; const lm = look => { const L = LOOKS[look]; if (!L) return null; return lookMat[look] || (lookMat[look] = look === 'glassdoor' ? M.glass : this._mat(L.c, Object.assign({ roughness: L.r, metalness: L.m || 0.02 }, L.tex ? { map: finishTexture(L.tex, L.c) } : {}))); };
    this._finishMeshes = [];
    const floorMat = {}; const fm = t => { const c = (FLOOR_COLORS.find(([re]) => re.test(t)) || [0, '#c6bba9'])[1]; return floorMat[c] || (floorMat[c] = this._mat(c, { roughness: /carpet/i.test(t) ? 1 : 0.6 })); };
    const boxAlong = (a, b, u0, u1, z0, z1, off, th) => {   // a box on a wall line: u along a→b, off across (+ = left normal), thickness th
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -d.y, y: d.x };
      const g = new THREE.BoxGeometry(u1 - u0, z1 - z0, th); g.rotateY(-Math.atan2(d.y, d.x));
      const cu = (u0 + u1) / 2; g.translate(a.x + d.x * cu + n.x * off, (z0 + z1) / 2, a.y + d.y * cu + n.y * off); return g;
    };
    const firstLevel = P.levels[0];
    P.levels.forEach(L => {
      const E = L.elevation || 0, H = L.height || 9;
      // walls: siding (outside skin), insulation (exterior core), drywall (inside skins), paint (a film on painted rooms' faces)
      const inside = (w, side) => { const L2 = wallLength(w) || 1, n = { x: -(w.b.y - w.a.y) / L2, y: (w.b.x - w.a.x) / L2 }, m = { x: (w.a.x + w.b.x) / 2 + n.x * side * ((w.thickness || 0.4) / 2 + 0.7), y: (w.a.y + w.b.y) / 2 + n.y * side * ((w.thickness || 0.4) / 2 + 0.7) }; return L.rooms.find(r => pip(m, r.points)); };
      L.walls.forEach(w => {
        const t = w.thickness || (w.exterior ? 0.5 : 0.375), pcs = wallPieces(w, L.openings, H), wInfoBlank = un(w);
        const roomL = inside(w, 1), roomR = inside(w, -1), outSide = w.exterior ? (roomL ? -1 : 1) : 0;
        pcs.forEach(p => {
          if (w.exterior) {
            put('siding', infoOf('siding', null, { item: 'Exterior wall finish (siding / cladding)', method: 'shown from the drawing — no siding quantity in the takeoff', level: L.name }), M.siding, boxAlong(w.a, w.b, p.u0, p.u1, E + p.z0, E + p.z1, outSide * (t / 2 - 0.04), 0.08));
            put('insulation', infoOf('insulation', ix.insul(), { level: L.name, blank: wInfoBlank }), M.insul, boxAlong(w.a, w.b, p.u0, p.u1, E + p.z0 + 0.02, E + p.z1 - 0.02, 0, t * 0.55));
          }
          [1, -1].forEach(side => {
            if (w.exterior && side === outSide) return;
            const room = side === 1 ? roomL : roomR;
            put('drywall', infoOf('drywall', ix.board(), { level: L.name, blank: wInfoBlank }), M.drywall, boxAlong(w.a, w.b, p.u0, p.u1, E + p.z0, E + p.z1, side * (t / 2 - 0.03), 0.06));
            if (room) { const it = ix.room('paint', room.name); put('paint', infoOf('paint', it, { level: L.name, item: 'Wall paint — ' + (room.name || 'room'), blankIfNone: true, blank: un(room) || (it && it.qty == null) }), M.paint, boxAlong(w.a, w.b, p.u0, p.u1, E + p.z0 + 0.25, E + p.z1, side * (t / 2 + 0.005), 0.012)); }
          });
        });
      });
      // doors and windows
      L.openings.forEach(o => {
        const w = L.walls.find(x => x.id === o.wallId); if (!w) return;
        const Lw = wallLength(w), c = o.t * Lw, u0 = c - o.width / 2, u1 = c + o.width / 2, sill = o.type === 'window' ? (o.sill || 3) : 0, top = Math.min(H, sill + (o.height || (o.type === 'window' ? 4 : 6.67))), t = w.thickness || 0.4;
        const typed = o.type !== 'window' && o.planMark ? ((this.record.trades.doors && this.record.trades.doors.items) || []).find(i => (i.marks || []).includes(o.planMark)) : null;   /* the opening schedule's typed group (HM / wood / storefront / coiling …) */
        const trade = o.type === 'window' ? 'windows' : 'doors', it = typed || ix.opening(trade, o.planMark), blank = un(o) || !it || it.qty == null;
        const info = infoOf(trade, it, { level: L.name, blank, item: o.planMark ? (trade === 'doors' ? 'Door ' : 'Window ') + o.planMark : undefined, where: { level: L.id, kind: 'opening', id: o.id } });
        if (o.type === 'window') { put(trade, info, M.glass, boxAlong(w.a, w.b, u0 + 0.12, u1 - 0.12, E + sill + 0.12, E + top - 0.12, 0, 0.06)); put(trade, info, M.frame, boxAlong(w.a, w.b, u0, u1, E + sill, E + sill + 0.12, 0, t * 0.7)); put(trade, info, M.frame, boxAlong(w.a, w.b, u0, u1, E + top - 0.12, E + top, 0, t * 0.7)); }
        else if (!o.cased || un(o)) {
          if (typed) { info.typeId = typed.type; info.fire = typed.fire; info.size = typed.size; info.item = 'Door ' + o.planMark + ' — ' + typed.item; }
          const dl = typed && lm(typed.look);
          if (typed && typed.look === 'storefront') { put(trade, info, M.glass, boxAlong(w.a, w.b, u0 + 0.18, u1 - 0.18, E + 0.3, E + top - 0.2, 0, 0.05)); put(trade, info, dl, boxAlong(w.a, w.b, u0, u1, E + top - 0.2, E + top, 0, 0.3)); put(trade, info, dl, boxAlong(w.a, w.b, u0, u0 + 0.18, E, E + top, 0, 0.3)); put(trade, info, dl, boxAlong(w.a, w.b, u1 - 0.18, u1, E, E + top, 0, 0.3)); put(trade, info, dl, boxAlong(w.a, w.b, u0, u1, E, E + 0.3, 0, 0.3)); }
          else { put(trade, info, dl || M.door, boxAlong(w.a, w.b, u0 + 0.05, u1 - 0.05, E, E + top, 0, 0.15)); if (typed && /hm|wood/.test(typed.look)) put(trade, info, M.frame, boxAlong(w.a, w.b, u0 - 0.12, u0 + 0.05, E, E + top + 0.1, 0, t + 0.06)), put(trade, info, M.frame, boxAlong(w.a, w.b, u1 - 0.05, u1 + 0.12, E, E + top + 0.1, 0, t + 0.06)), put(trade, info, M.frame, boxAlong(w.a, w.b, u0 - 0.12, u1 + 0.12, E + top, E + top + 0.12, 0, t + 0.06)); }
        }
      });
      // rooms: floor finish, base, ceilings
      L.rooms.forEach(r => {
        if (!r.points || r.points.length < 3) return;
        const shape = new THREE.Shape(r.points.map(p => new THREE.Vector2(p.x, -p.y)));
        const fl = ix.room('flooring', r.name), flBlank = un(r) || !fl || fl.qty == null;
        const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, E + 0.005, 0);
        { const inf = infoOf('flooring', fl, { level: L.name, item: 'Floor — ' + (r.name || 'room'), blank: flBlank, blankIfNone: true, where: { level: L.id, kind: 'room', id: r.id } }); if (fl && fl.finishCodes) { inf.finishCodes = fl.finishCodes; inf.finishLabel = fl.finishLabel; inf.typeId = fl.type; inf.brand = fl.brand; } put('flooring', inf, (fl && lm(fl.look)) || fm(fl ? fl.finish || fl.item : ''), g); }
        const bs = ix.room('trim', r.name), bsBlank = un(r) || !bs || bs.qty == null;
        r.points.forEach((p, i) => { const q = r.points[(i + 1) % r.points.length]; const Lr = Math.hypot(q.x - p.x, q.y - p.y); if (Lr < 0.3) return; put('trim', infoOf('trim', bs, { level: L.name, item: 'Base — ' + (r.name || 'room'), blank: bsBlank, blankIfNone: true }), M.trim, boxAlong(p, q, 0, Lr, E + 0.05, E + 0.35, (pipSide(p, q, r.points)) * 0.24, 0.05)); });
        const act = ix.room('ceilings', r.name), dwc = (this.record.trades.drywall && this.record.trades.drywall.items || []).find(i => /^ceiling/i.test(i.item) && (i.rooms || []).some(x => norm(x) === norm(r.name)));
        const ch = r.height || H, cg = new THREE.ShapeGeometry(shape); cg.rotateX(-Math.PI / 2); cg.translate(0, E + ch - 0.02, 0);
        if (act) { const uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 4); put('ceilings', infoOf('ceilings', act, { level: L.name, where: { level: L.id, kind: 'room', id: r.id } }), M.act, cg); }
        else put('drywall', infoOf('drywall', dwc || null, { level: L.name, item: 'Ceiling board — ' + (r.name || 'room'), blankIfNone: true, blank: !dwc || dwc.qty == null, where: { level: L.id, kind: 'room', id: r.id } }), M.drywall, cg);
      });
      // slab on grade under the first floor
      if (L === firstLevel) L.rooms.forEach(r => { if (!r.points || r.points.length < 3) return; const g = new THREE.ExtrudeGeometry(new THREE.Shape(r.points.map(p => new THREE.Vector2(p.x, -p.y))), { depth: 0.42, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, E - 0.42, 0); put('concrete', infoOf('concrete', ix.slab(), { level: L.name, item: 'Slab on grade', blankIfNone: false, method: ix.slab() ? undefined : 'shown under the first floor — no slab quantity in the takeoff' }), M.slab, g); });
    });
    // roofs
    (P.roofs || []).forEach(sec => {
      const lv = P.levels.find(l => l.id === sec.levelId) || P.levels[P.levels.length - 1], base = (lv.elevation || 0) + (lv.height || 9) + 0.45;   // over the trusses / joists
      let geo;
      if (sec.style === 'flat') { geo = new THREE.BoxGeometry(sec.w + 2 * (sec.overhang || 0), 0.6, sec.d + 2 * (sec.overhang || 0)); geo.translate(sec.x + sec.w / 2, base + 0.3, sec.y + sec.d / 2); }
      else { const { faces, gables } = roofTriangles(sec, base); const pos = []; faces.concat(gables).forEach(tri => tri.forEach(p => pos.push(p.x, p.z, p.y))); geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); }
      put('roofing', infoOf('roofing', null, sec.pitchFrom ? { item: 'Roof — pitch ' + sec.pitch + ':12 (printed: “' + sec.pitchFrom.text + '”)', ref: sec.pitchFrom.sheet, method: 'pitch read from the plans; the roof outline is drawn from the footprint — no roofing quantity in the takeoff yet' } : { item: 'Roof (estimated shape — pitch not printed on the plans)', method: 'no slope ratio is printed — the roof is a placeholder (a question asks for the pitch); no roofing quantity in the takeoff yet', blankIfNone: !!sec.pitchUnknown }), M.roof, geo);
    });
    // merge the bins: one mesh per (trade, item, material)
    for (const b of bins.values()) {
      const geos = b.geos.map(g => (g.index ? g.toNonIndexed() : g)); geos.forEach(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); });
      const merged = mergeGeometries(geos.map(g => { const k = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach(a => k.setAttribute(a, g.attributes[a])); return k; }), false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, b.mat); mesh.castShadow = !low && b.trade !== 'paint' && b.trade !== 'windows'; mesh.receiveShadow = !low;
      mesh.userData.trade = b.trade; mesh.userData.info = b.info; if (b.info && b.info.finishCodes) this._finishMeshes.push(mesh);
      this._add(b.trade, mesh);
      if (!b.blank && !low && ['siding', 'drywall', 'doors', 'roofing', 'concrete', 'trim'].includes(b.trade) && merged.attributes.position.count < 400000) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(merged, 35), this._edgeMat || (this._edgeMat = new THREE.LineBasicMaterial({ color: '#5b5650', transparent: true, opacity: 0.28 }))); e.userData.trade = b.trade; e.userData.edge = true; e.raycast = () => {}; this._add(b.trade, e); }
      if (b.blank) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(merged, 30), new THREE.LineBasicMaterial({ color: '#d63fc4' })); e.userData.trade = b.trade; e.raycast = () => {}; this._add(b.trade, e); }
    }
    // framing / foundation members (Studio's own, instanced) — PlanBuilder's layers.js
    try {
      const shim = { app: { catalog: this.opts.catalog || [] }, quality: this.quality, mat: (c, o) => this._mat(c, o) };
      const g = buildSystemLayers(shim, P);
      const hasPlanMep = P.planLayers && ['M', 'P', 'E', 'FP'].some(d => P.planLayers[d] && (P.planLayers[d].items || []).length);
      if (g) [...g.children].forEach(o => {
        const sys = o.userData.member && o.userData.member.sys, trade = SYS_TRADE[sys]; if (!trade) return;
        if (hasPlanMep && ['hvac', 'plumbing', 'electrical', 'fire'].includes(trade)) return;   // the plans' own MEP below wins
        delete o.raycast;
        const it = trade === 'framing' ? ix.wall(sys === 'extfr') || ix.any('framing') : ix.any(trade);
        o.userData.trade = trade; o.userData.info = infoOf(trade, it, { item: (o.userData.member.label || NAME[trade]), method: it ? it.method : 'figured by PlanBuilder from the drawing — estimated, not from plans' });
        this._add(trade, o);
      });
    } catch (e) { /* a plan with nothing to frame */ }
    // the plan-set discipline layers (columns, footings, ducts, units, pipes, fixtures, lights, heads, paving) — planlayers3d.js
    try {
      const g = planLayers3D(P);
      if (g) [...g.children].forEach(o => {
        if (o.userData.unverified) return;   // the "?" markers: blanks are hatched here instead
        const d = o.userData.layer, kind = o.userData.kind, trade = planTrade(d, kind, o.userData.tag); if (!trade) return;
        const it = ix.tagged(trade, o.userData.tag) || ix.any(trade);
        const what = KIND_NAME[kind] ? KIND_NAME[kind] + (o.userData.tag ? ' ' + o.userData.tag : '') : NAME[trade];
        o.userData.trade = trade; o.userData.info = infoOf(trade, it, { item: what + ' (from the ' + (DISC_LABEL[d] || d) + ' sheets)', method: it ? it.method : 'placed from the plan sheets — no quantity for it in the takeoff', blankIfNone: true });
        if (o.isMesh) { o.castShadow = !low && trade !== 'site'; o.receiveShadow = !low; }
        siteLook(o, trade, kind, o.userData.tag);
        this._add(trade, o);
      });
    } catch (e) { /* no layers */ }
    /* + AUTOTAKEOFF round 4: decks / porches, their railings and the stairs off them, where the plans draw them */
    try {
      const A = P.autoSite; if (A && (A.decks || []).length) {
        const deckM = new THREE.MeshStandardMaterial({ color: '#8d7259', roughness: 0.85 }), railM = new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.5, metalness: 0.4 }), stairM = new THREE.MeshStandardMaterial({ color: '#c9b79c', roughness: 0.8 });
        const mk = (geo, mat, x, y, z, info, rotY) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (rotY) o.rotation.y = rotY; o.castShadow = !low; o.receiveShadow = !low; o.userData.trade = 'stairs'; o.userData.info = info; this._add('stairs', o); return o; };
        A.decks.forEach(d => {
          const L = P.levels[d.li]; if (!L) return; const E = L.elevation || 0;
          const xs = d.pts.map(q => q.x), zs = d.pts.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
          const info = { trade: 'stairs', item: 'Deck / porch surface — ' + d.label, qty: d.sf, unit: 'SF', ref: d.sheet, method: 'measured: the plank lines drawn × their length, at the plan’s scale' };
          mk(new THREE.BoxGeometry(x1 - x0, 0.15, z1 - z0), deckM, (x0 + x1) / 2, E - 0.075, (z0 + z1) / 2, info);
          const rinfo = { trade: 'stairs', item: 'Deck railing', qty: d.railLF, unit: 'LF', ref: d.sheet, method: 'measured: the railing lines drawn along the decking' };
          (d.rails || []).forEach(([a, b]) => {
            const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 0.5) return; const ang = -Math.atan2(b.y - a.y, b.x - a.x), cx = (a.x + b.x) / 2, cz = (a.y + b.y) / 2;
            mk(new THREE.BoxGeometry(len, 0.12, 0.25), railM, cx, E + 3.5, cz, rinfo, ang);
            [1, 1.75, 2.5].forEach(h => mk(new THREE.BoxGeometry(len, 0.03, 0.03), railM, cx, E + h, cz, rinfo, ang));   // cables / rails between posts, as drawn on the elevations
            const n = Math.max(1, Math.ceil(len / 6)); for (let i = 0; i <= n; i++) { const t = i / n; mk(new THREE.BoxGeometry(0.3, 3.5, 0.3), railM, a.x + (b.x - a.x) * t, E + 1.75, a.y + (b.y - a.y) * t, rinfo); }
          });
        });
        // a stair counted on a deck's level, with one end at the deck: steps down from the deck to the floor below
        (A.stairs || []).forEach(s => {
          const L = P.levels[s.li], below = P.levels[s.li - 1]; if (!L || !below) return;
          const deck = A.decks.find(d => d.li === s.li); if (!deck) return;
          const xs = s.pts.map(q => q.x), zs = s.pts.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), alongX = x1 - x0 > z1 - z0;
          const dxs = deck.pts.map(q => q.x), dzs = deck.pts.map(q => q.y), dbox = [Math.min(...dxs), Math.min(...dzs), Math.max(...dxs), Math.max(...dzs)];
          const dist = (x, z) => Math.hypot(Math.max(dbox[0] - x, 0, x - dbox[2]), Math.max(dbox[1] - z, 0, z - dbox[3]));
          const ends = alongX ? [[x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2]] : [[(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1]];
          const dTop = ends.map(e => dist(e[0], e[1])); if (Math.min(...dTop) > 3) return;
          const topAtStart = dTop[0] <= dTop[1], E = L.elevation || 0, Eb = below.elevation || 0, rise = E - Eb; if (rise <= 0) return;
          const n = s.treads, rh = rise / s.risers, run = alongX ? x1 - x0 : z1 - z0, td = run / Math.max(1, n), w = alongX ? z1 - z0 : x1 - x0;
          const info = { trade: 'stairs', item: 'Stair — ' + s.risers + ' risers, ' + s.widthFt + '\' wide', qty: s.risers, unit: 'EA', ref: s.sheet, method: 'counted: tread lines drawn in plan; the rise is the floor-to-floor' };
          for (let i = 0; i < n; i++) {
            const top = E - (i + 1) * rh, h = Math.max(0.1, top - Eb), along = (topAtStart ? (alongX ? x0 : z0) + (i + 0.5) * td : (alongX ? x1 : z1) - (i + 0.5) * td);
            if (alongX) mk(new THREE.BoxGeometry(td, h, w), stairM, along, Eb + h / 2, (z0 + z1) / 2, info); else mk(new THREE.BoxGeometry(w, h, td), stairM, (x0 + x1) / 2, Eb + h / 2, along, info);
          }
        });
      }
    } catch (e) { /* none drawn */ }
  }
  _hatchMat(m) { const k = m.clone(); k.map = this.hatch; k.color = new THREE.Color('#ffffff'); k.transparent = false; k.opacity = 1; k.depthWrite = true; if (k.transmission != null) k.transmission = 0; return k; }
  _add(trade, o) { let g = this.groups[trade]; if (!g) { g = this.groups[trade] = new THREE.Group(); g.name = trade; this.root.add(g); } g.add(o); }
  /** the layer rows: what was drawn, + every discipline that is on the sheets but has nothing drawn ("on the plans — not read") */
  trades() {
    const onSheets = {}; (this.opts.sheets || []).forEach(sh => sheetTrades(sh).forEach(t => { (onSheets[t] = onSheets[t] || new Set()).add(s(sh.number)); }));
    return TRADE_LAYERS.filter(t => this.groups[t.id] || onSheets[t.id]).map(t => {
      const g = this.groups[t.id];
      return { ...t, count: g ? g.children.filter(c => !c.userData.edge).length : 0, blank: !this.opts.subView && (g ? g.children.some(c => c.userData.info && c.userData.info.blank) : false),
        notRead: !g, sheets: onSheets[t.id] ? [...onSheets[t.id]].filter(Boolean) : [] };
    });
  }

  // ---------------------------------------------------------------- showing
  set(trade, on) { this.on[trade] = !!on; this.apply(); }
  only(trade) { TRADE_LAYERS.forEach(t => { this.on[t.id] = t.id === trade; }); this.apply(); }
  /** Finish legend: show / hide every surface carrying a finish code */
  toggleFinish(code, on) { (this.finishOff = this.finishOff || new Set())[on ? 'delete' : 'add'](code); (this._finishMeshes || []).forEach(m => { m.visible = !(m.userData.info.finishCodes || []).some(c => this.finishOff.has(c)); }); this.render && this.render(); }
  preset(name) { const L = PRESETS[name] || PRESETS.all; TRADE_LAYERS.forEach(t => { this.on[t.id] = L.includes(t.id) || (t.id === 'details' && name === 'all'); }); this.apply(); }
  setPeel(n) { this.peel = Math.max(0, n | 0); this.apply(); }
  setCut(levelIndex) {   // null: whole building · i: cut just above that level's ceiling (the levels above are cut away)
    const L = levelIndex == null ? null : this.P.levels[levelIndex];
    this.cut = L ? new THREE.Plane(new THREE.Vector3(0, -1, 0), (L.elevation || 0) + (L.height || 9) - 0.6) : null;
    this.renderer.clippingPlanes = this.cut ? [this.cut] : []; this.render();
  }
  apply() {
    const visible = TRADE_LAYERS.filter(t => this.groups[t.id] && this.on[t.id] && t.g !== 'markups').map(t => t.id);
    const peeled = new Set(visible.slice(0, this.peel));   // the outermost visible layers fade
    Object.entries(this.groups).forEach(([k, g]) => {
      g.visible = !!this.on[k];
      g.traverse(o => {
        if (!o.material || o.isLineSegments || o.isSprite) return;
        if (!o.userData.mat0) o.userData.mat0 = o.material;
        if (peeled.has(k)) { if (!o.userData.matPeel) { const m = o.userData.mat0.clone(); m.transparent = true; m.opacity = 0.1; m.depthWrite = false; o.userData.matPeel = m; } o.material = o.userData.matPeel; o.castShadow = false; }
        else o.material = o.userData.mat0;
      });
    });
    this.render();
  }
  view(name) {   // camera presets, flown to
    const c = this.center, r = this.radius;
    const p = name === 'top' ? new THREE.Vector3(c.x, c.y + r * 2.4, c.z + 0.01) : name === 'front' ? new THREE.Vector3(c.x, c.y + r * 0.35, c.z + r * 1.9) : name === 'side' ? new THREE.Vector3(c.x + r * 1.9, c.y + r * 0.35, c.z) : this._iso(c, r);   /* + PBSHELL: side */
    const k = Math.max(1, 1.3 / (this.camera.aspect || 1.3)); if (k > 1) p.sub(c).multiplyScalar(k).add(c);   /* + PBSHELL: a tall (phone) screen stands further back */
    this.flyTo(p, c);
  }
  focus(pt, dist) {   // frame a point from OUTSIDE the building: from above, at least half the building's size away
    const d = Math.max(dist || 0, this.radius * 0.6, 30), dir = this.camera.position.clone().sub(this.controls.target); dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(1, 0, 1); dir.normalize(); dir.y = 0.85; dir.normalize();
    this.flyTo(pt.clone().add(dir.multiplyScalar(d)), pt);
  }

  // ---------------------------------------------------------------- hover glow + picking → info card
  _hits(x, y) {
    const rect = this.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.params.Line.threshold = 0.4; rc.setFromCamera(v, this.camera);
    return rc.intersectObjects(Object.values(this.groups).filter(g => g.visible), true).filter(h => {
      let o = h.object; while (o && !o.userData.trade) o = o.parent; if (!o || !o.visible || o.userData.edge || o.material && o.material.opacity < 0.2) return false;
      if (this.cut && this.cut.distanceToPoint(h.point) < 0) return false; return true;
    });
  }
  hover(x, y) {
    const hit = x == null ? null : this._hits(x, y)[0], o = hit && hit.object && hit.object.isMesh && !hit.object.isInstancedMesh ? hit.object : null;
    if (o === this._hov) return; this._hov = o;
    if (this._glow) { this._glow.parent && this._glow.parent.remove(this._glow); this._glow = null; }
    this.renderer.domElement.style.cursor = o ? 'pointer' : '';
    if (o && o.geometry && o.geometry.attributes.position.count < 250000) {
      if (!o.userData._edges) o.userData._edges = new THREE.EdgesGeometry(o.geometry, 25);
      this._glow = new THREE.LineSegments(o.userData._edges, new THREE.LineBasicMaterial({ color: '#3ee0a4', transparent: true, opacity: 0.95, depthTest: false })); this._glow.renderOrder = 10; this._glow.raycast = () => {};
      o.add(this._glow);
    }
    this.render();
  }
  pick(x, y) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const hits = this._hits(x, y);
    if (!hits.length) { this.card(null); return null; }
    let o = hits[0].object; while (o && !o.userData.info && !o.userData.callout) o = o.parent;
    if (o && o.userData.callout) { this.openDetail(o.userData.callout); return o.userData.callout; }
    const info = o && o.userData.info; if (info) info.point = hits[0].point.clone(); this.card(info, x - rect.left, y - rect.top); return info;
  }
  detailsFor(info) {   // callouts that sit near the element (same level, ≤ 12 ft) or whose detail is about its trade
    if (!info) return [];
    const T = this.details.callouts.filter(c => c.detail), out = [], seen = new Set();
    const lvl = info.where && info.where.level, pt = info.point;
    T.forEach(c => {
      const near = c.placed && pt && (!lvl || c.placed.levelId === lvl) && Math.hypot(c.placed.x - pt.x, c.placed.y - pt.z) < 12;
      const about = detailTrades(c.detail.title).has(info.trade);
      const k = c.target + '/' + c.num; if ((near || about) && !seen.has(k)) { seen.add(k); out.push(c); }
    });
    return out.slice(0, 6);
  }
  card(info, x, y) {
    let c = this.el.querySelector('.t3d-card'); if (!info) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.className = 't3d-card t3d-glass'; this.el.append(c); }
    const sub = !!this.opts.subView;
    const conf = info.confidence === 'blue' ? '<span class="cf b">🔵 read from the plans</span>' : info.confidence === 'yellow' ? '<span class="cf y">🟡 measured from the drawing</span>' : info.confidence === 'manual' ? '<span class="cf m">✎ entered by hand</span>' : '<span class="cf n">blank — not known</span>';
    const flags = sub ? [] : this.ix.flags(info.trade).filter(f => f.kind !== 'price').slice(0, 3);
    const dets = this.detailsFor(info);
    c.innerHTML = `<button class="x" aria-label="Close">✕</button><div class="tr" style="--c:${COLOR[info.trade] || '#999'}">${esc(NAME[info.trade] || info.trade)}</div>
      <b class="it">${esc(info.item)}</b>
      ${sub ? '' : `<div class="q">${info.qty == null ? '<span class="blank">— blank</span>' : esc(Number(info.qty).toLocaleString('en-US')) + ' <small>' + esc(info.unit) + '</small>'}</div>${conf}<div class="m">${esc(info.method || '')}</div>`}
      ${!sub && info.alt ? `<div class="alt">${info.alt.map(a => esc((a.method || a.room || '') + ': ' + (a.qty == null ? '?' : a.qty))).join('<br>')}</div>` : ''}
      ${flags.length ? `<ul class="fl">${flags.map(f => `<li>⚑ ${esc(f.text)}</li>`).join('')}</ul>` : ''}
      <div class="ref">📄 ${esc(info.ref || 'no sheet reference')}${info.level ? ' · ' + esc(info.level) : ''}</div>
      ${!sub && (info.finishLabel || info.typeId) ? `<div class="alt">${info.finishLabel ? '🎨 ' + esc(info.finishLabel) : ''}${info.typeId ? '<br>Type: ' + esc(info.typeId.replace(/^(fin|door|win|sp|mep|hw)-/, '').replace(/-/g, ' ')) : ''}${info.fire ? ' · ' + esc(info.fire) + ' min rated' : ''}${info.size ? ' · ' + esc(info.size) : ''}${info.brand ? '<br>' + esc(info.brand) : ''}</div>` : ''}
      ${dets.length ? `<div class="dets"><div class="dh">📐 Details for this</div>${dets.map(d => `<button class="det" data-cl="${esc(d.id)}">${esc(d.num + ' / ' + d.target)} <span>${esc(d.detail.title)}</span></button>`).join('')}</div>` : ''}
      ${info.ref && this.opts.onOpenSheet ? '<button class="open">Open sheet</button>' : ''}`;
    const W = this.el.clientWidth, H = this.el.clientHeight, cw = Math.min(310, W - 24);
    c.style.width = cw + 'px'; c.style.left = Math.max(12, Math.min(W - cw - 12, (x || W / 2) + 14)) + 'px'; c.style.top = Math.max(12, Math.min(H - 300, (y || H / 3) - 20)) + 'px';
    c.querySelector('.x').onclick = () => c.remove();
    c.querySelectorAll('.det').forEach(b => { b.onclick = () => { const cl = this.details.callouts.find(q => q.id === b.dataset.cl); if (cl) this.openDetail(cl); }; });
    const ob = c.querySelector('.open'); if (ob) ob.onclick = () => { if (this.opts.onOpenSheet) this.opts.onOpenSheet(info); };
  }

  // ---------------------------------------------------------------- 📐 detail pins + the detail panel
  _detailPins() {
    const placed = (this.details.callouts || []).filter(c => c.placed && c.detail); if (!placed.length) return;
    const seen = new Set(), tex = {};
    placed.forEach(c => {
      const L = this.P.levels.find(l => l.id === c.placed.levelId) || this.P.levels[c.placed.levelIndex]; if (!L) return;
      const k = c.num + '/' + c.target + '@' + Math.round(c.placed.x) + ',' + Math.round(c.placed.y); if (seen.has(k)) return; seen.add(k);
      const E = (L.elevation || 0), Hh = Math.min(L.height || 9, 9);
      const label = c.num + '/' + c.target.replace(/^([A-Z]+)-?/, '$1');
      const t = tex[label] || (tex[label] = labelTexture(c.num, c.kind === 'section' ? '#e0a526' : c.kind === 'elevation' ? '#3ab0a0' : '#d9a036', '#16171a'));
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(2.2, 2.2, 1); sp.position.set(c.placed.x, E + Hh + 1.6, c.placed.y); sp.renderOrder = 12;
      sp.userData.callout = c; sp.userData.trade = 'details';
      const pole = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(c.placed.x, E + 0.1, c.placed.y), new THREE.Vector3(c.placed.x, E + Hh + 0.6, c.placed.y)]), new THREE.LineBasicMaterial({ color: '#f2c94c', transparent: true, opacity: 0.7 }));
      pole.raycast = () => {}; pole.userData.edge = true;
      this._add('details', sp); this._add('details', pole);
      c._pin = sp;
    });
  }
  openDetail(c) {
    let p = this.el.querySelector('.t3d-detail'); if (!p) { p = document.createElement('div'); p.className = 't3d-detail t3d-glass'; this.el.append(p); }
    const d = c.detail || (c.box ? c : null);
    p.innerHTML = `<button class="x" aria-label="Close">✕</button><div class="tr" style="--c:#f2c94c">📐 ${esc(c.kind || 'detail')}</div>
      <b class="it">${esc(d ? d.title : 'Detail ' + c.num)}</b><div class="ref">${esc((d ? d.num : c.num) + ' / ' + (d ? d.sheet : c.target))}${c.sheet ? ' · called out on ' + esc(c.sheet) : ''}${c.placed ? ' · ' + esc(c.placed.level) : ' · not placed'}</div>
      <div class="img"><div class="wait">${d ? 'Loading the detail…' : esc(c.why || 'This detail was not found on its sheet.')}</div></div>
      <div class="zm"><button data-z="-">−</button><button data-z="0">Fit</button><button data-z="+">+</button>${this.opts.onOpenSheet ? '<button class="open">Open full sheet</button>' : ''}</div>`;
    p.querySelector('.x').onclick = () => p.remove();
    const box = p.querySelector('.img'); let z = 1, el = null;
    const zoom = v => { z = v === 0 ? 1 : Math.max(1, Math.min(6, z * v)); if (el) { el.style.width = (100 * z) + '%'; } };
    p.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => zoom(b.dataset.z === '+' ? 1.4 : b.dataset.z === '-' ? 1 / 1.4 : 0); });
    box.addEventListener('wheel', e => { if (!el) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    const ob = p.querySelector('.open'); if (ob) ob.onclick = () => this.opts.onOpenSheet({ ref: d ? d.sheet : c.target, page: d ? d.page : null, box: d ? d.box : null, detail: d });
    if (d && this.opts.renderDetail) Promise.resolve(this.opts.renderDetail(d)).then(img => {
      if (!img) { box.innerHTML = '<div class="wait">The sheet is not available here — use Open full sheet.</div>'; return; }
      el = typeof img === 'string' ? Object.assign(document.createElement('img'), { src: img, alt: d.title }) : img; el.className = 'dimg'; box.innerHTML = ''; box.append(el);
    }).catch(() => { box.innerHTML = '<div class="wait">Could not draw this detail — use Open full sheet.</div>'; });
    else if (d) box.innerHTML = '<div class="wait">The sheet is not loaded here — use Open full sheet.</div>';
    if (c._pin && c.placed) this.focus(c._pin.position.clone().setY(c._pin.position.y - 1.6));
    return p;
  }
}
function pip(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }
function pipSide(p, q, pts) { const L = Math.hypot(q.x - p.x, q.y - p.y) || 1, n = { x: -(q.y - p.y) / L, y: (q.x - p.x) / L }, m = { x: (p.x + q.x) / 2 + n.x * 0.3, y: (p.y + q.y) / 2 + n.y * 0.3 }; return pip(m, pts) ? 1 : -1; }

export const T3D_CSS = `
.t3d{--bg0:#0e0f12;--bg1:#17191e;--glass:rgba(24,25,29,.72);--line:rgba(255,255,255,.10);--tx:#eceded;--tx2:#a4a7ad;--tx3:#7d8187;--hov:rgba(255,255,255,.06);--chip:#23252a;--acc:#2fbf8a;--acc2:#1f9e70;--blank:#ff5fd8;
  position:relative;width:100%;height:100%;overflow:hidden;background:radial-gradient(120% 90% at 60% 35%,var(--bg1) 0%,var(--bg0) 70%);font:13px/1.35 Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:var(--tx)}
.t3d.t3d-light{--bg0:#e4e7ea;--bg1:#f4f5f6;--glass:rgba(255,255,255,.82);--line:rgba(0,0,0,.09);--tx:#1f2328;--tx2:#4b5563;--tx3:#6b7280;--hov:rgba(0,0,0,.04);--chip:#ffffff;--acc:#1f7a5a;--acc2:#1f7a5a;--blank:#b0279f}
.t3d-canvas{display:block;width:100%;height:100%}
.t3d-glass{background:var(--glass);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
.t3d-panel{position:absolute;top:12px;left:12px;width:250px;max-height:calc(100% - 24px);overflow:auto;padding:10px 10px 8px;scrollbar-width:thin}
.t3d-panel h3{margin:0 0 8px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:6px}
.t3d-panel .tabs{display:flex;gap:4px;margin:0 0 8px}.t3d-panel .tabs button{flex:1}
.t3d-panel button.ch,.t3d-panel .tabs button{border:1px solid var(--line);background:var(--chip);color:var(--tx);border-radius:999px;padding:4px 10px;font:inherit;font-size:12px;cursor:pointer}
.t3d-panel button.ch.on,.t3d-panel .tabs button.on{background:var(--acc);color:#fff;border-color:var(--acc)}
.t3d-panel .pre{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}
.t3d-panel .gh{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--tx3);margin:8px 2px 2px}
.t3d-panel .row{display:flex;align-items:center;gap:7px;padding:3px 2px;border-radius:8px}.t3d-panel .row:hover{background:var(--hov)}
.t3d-panel .row label{flex:1;display:flex;align-items:center;gap:7px;cursor:pointer;min-width:0}.t3d-panel .row i{width:11px;height:11px;border-radius:3px;flex:none;box-shadow:0 0 8px color-mix(in srgb,var(--c) 60%,transparent)}
.t3d-panel .row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t3d-panel .row .hb{font-size:10px;color:var(--blank);flex:none}
.t3d-panel .row.nr{opacity:.75}.t3d-panel .row.nr span small{color:var(--blank);font-size:10.5px}
.t3d-panel .row button{border:0;background:none;color:var(--tx3);font-size:11px;cursor:pointer;padding:2px 4px;border-radius:6px}.t3d-panel .row button:hover{background:var(--hov);color:var(--tx)}
.t3d-panel input[type=checkbox]{accent-color:var(--acc)}
.t3d-panel .ctl{margin-top:8px;border-top:1px solid var(--line);padding-top:8px;display:grid;gap:6px;font-size:12px;color:var(--tx2)}.t3d-panel .ctl select,.t3d-panel .ctl input[type=range]{width:100%;accent-color:var(--acc)}
.t3d-panel select{background:var(--chip);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:4px 6px;font:inherit}
.t3d-panel .views{display:flex;gap:4px;flex-wrap:wrap}
.t3d-legend{font-size:11px;color:var(--tx3);margin-top:4px;display:flex;align-items:center;gap:6px}.t3d-legend i{width:16px;height:11px;border-radius:2px;background:repeating-linear-gradient(-45deg,#fbe3f6 0 3px,#e040c8 3px 5px);outline:1px solid #e040c8}
.t3d-panel .dl .ds{font-size:10.5px;font-weight:700;letter-spacing:.06em;color:var(--tx3);margin:8px 2px 3px}.t3d-panel .dl button{display:flex;gap:8px;width:100%;text-align:left;border:0;background:none;color:var(--tx);padding:5px 4px;border-radius:8px;cursor:pointer;font:inherit;font-size:12px}
.t3d-panel .dl button:hover{background:var(--hov)}.t3d-panel .dl b{flex:none;min-width:34px;color:#f2c94c}.t3d-panel .dl em{font-style:normal;color:var(--tx3);font-size:11px;margin-left:auto;flex:none}
.t3d-card,.t3d-detail{position:absolute;padding:12px 14px;display:grid;gap:5px;color:var(--tx)}
.t3d-detail{right:12px;top:12px;width:min(440px,calc(100% - 24px));max-height:calc(100% - 24px);grid-template-rows:auto auto auto 1fr auto}
.t3d-card .x,.t3d-detail .x{position:absolute;top:6px;right:8px;border:0;background:none;font-size:14px;cursor:pointer;color:var(--tx3)}
.t3d-card .tr,.t3d-detail .tr{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--tx2);display:flex;align-items:center;gap:6px}.t3d-card .tr::before,.t3d-detail .tr::before{content:'';width:10px;height:10px;border-radius:3px;background:var(--c);box-shadow:0 0 10px var(--c)}
.t3d-card .it,.t3d-detail .it{font-size:14px;padding-right:16px}.t3d-card .q{font-size:22px;font-weight:800}.t3d-card .q small{font-size:12px;font-weight:600;color:var(--tx3)}.t3d-card .q .blank{color:var(--blank);font-size:16px}
.t3d-card .cf{font-size:12px;font-weight:600}.t3d-card .cf.b{color:#5aa9ff}.t3d-card .cf.y{color:#f0b429}.t3d-card .cf.n{color:var(--blank)}.t3d-card .cf.m{color:var(--acc)}
.t3d.t3d-light .t3d-card .cf.b{color:#1d6fd6}.t3d.t3d-light .t3d-card .cf.y{color:#9a6b00}
.t3d-card .m,.t3d-card .ref,.t3d-card .alt,.t3d-detail .ref{font-size:12px;color:var(--tx2)}.t3d-card .fl{margin:0;padding-left:0;list-style:none;font-size:11.5px;color:#f0a35e}
.t3d-card .dets{border-top:1px solid var(--line);padding-top:6px;display:grid;gap:2px}.t3d-card .dh{font-size:11px;font-weight:700;color:var(--tx2)}
.t3d-card .det{border:0;background:none;color:#f2c94c;text-align:left;font:inherit;font-size:12px;padding:3px 2px;cursor:pointer;border-radius:6px}.t3d-card .det span{color:var(--tx)}.t3d-card .det:hover{background:var(--hov)}
.t3d-card .open,.t3d-detail .open{justify-self:start;border:1px solid var(--acc);background:var(--acc);color:#fff;border-radius:8px;padding:5px 12px;font:inherit;font-weight:600;cursor:pointer}
.t3d-detail .img{overflow:auto;border-radius:10px;background:#fff;min-height:160px;max-height:62vh;touch-action:pan-x pan-y pinch-zoom}.t3d-detail .img .dimg{display:block;width:100%;height:auto}.t3d-detail .img .wait{color:#555;padding:20px;font-size:12px}
.t3d-detail .zm{display:flex;gap:6px;align-items:center}.t3d-detail .zm button{border:1px solid var(--line);background:var(--chip);color:var(--tx);border-radius:8px;padding:4px 10px;cursor:pointer;font:inherit}.t3d-detail .zm .open{margin-left:auto}
.t3d-note{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:7px 14px;font-size:12px;color:var(--tx2);white-space:nowrap}
@media (max-width:640px){.t3d-panel{width:auto;right:12px;max-height:42%;}.t3d-card{left:12px!important;right:12px;width:auto!important;top:auto!important;bottom:12px}.t3d-detail{left:12px;right:12px;width:auto;top:auto;bottom:12px;max-height:70%}}`;

/** The layer panel around a Trade3D: grouped layer rows (on / off, "only"), presets, peel-away, section by level, fly-to views,
 *  a 📐 Details tab (every detail by sheet), the dark / light switch. */
export function tradePanel(v, host) {
  const box = document.createElement('div'); box.className = 't3d-panel t3d-glass';
  const T = v.trades(), drawn = T.filter(t => !t.notRead && t.g !== 'markups');
  const levels = v.P.levels.map((L, i) => `<option value="${i}">Cut above ${esc(L.name)}</option>`).join('');
  const row = t => t.notRead
    ? `<div class="row nr" title="On sheet${t.sheets.length > 1 ? 's' : ''} ${esc(t.sheets.join(', '))} — nothing could be read from the drawing to place (a question, not a guess)"><label><input type="checkbox" disabled><i style="--c:${t.color};background:${t.color}"></i><span>${esc(t.name)} <small>on the plans — not read</small></span></label><span class="hb">▨</span></div>`
    : `<div class="row"><label><input type="checkbox" data-t="${t.id}" ${v.on[t.id] ? 'checked' : ''}><i style="--c:${t.color};background:${t.color}"></i><span>${esc(t.name)}</span></label>${t.blank ? '<span class="hb" title="Has blank items (hatched)">▨</span>' : ''}<button data-only="${t.id}" title="Show only this layer">only</button></div>`;
  const groups = LAYER_GROUPS.map(([g, name]) => { const L = T.filter(t => t.g === g); return L.length ? `<div class="gh">${esc(name)}</div>${L.map(row).join('')}` : ''; }).join('');
  const D = v.details.details || [], C = v.details.callouts || [];
  const bySheet = {}; D.forEach(d => { (bySheet[d.sheet] = bySheet[d.sheet] || []).push(d); });
  const dl = Object.keys(bySheet).sort().map(sh => `<div class="ds">${esc(sh)}</div>${bySheet[sh].sort((a, b) => (parseInt(a.num) || 0) - (parseInt(b.num) || 0)).map(d => { const cl = C.find(c => c.target === d.sheet && c.num === d.num && c.placed); return `<button data-det="${esc(d.id)}"><b>${esc(d.num)}</b>${esc(d.title)}<em>${cl ? 'placed' : 'not placed'}</em></button>`; }).join('')}`).join('');
  const notFound = C.filter(c => !c.detail);
  const FL = (v.record && v.record.finishLegend) || [];
  const fl = FL.map(f => `<label class="row" style="display:flex;gap:8px;align-items:center;padding:4px 2px"><input type="checkbox" checked data-fin="${esc(f.code)}"><i style="width:14px;height:14px;border-radius:4px;flex:none;background:${lookColor(f.look) || 'repeating-linear-gradient(45deg,#e0b4d8 0 3px,#f1e8ef 3px 6px)'};border:1px solid var(--bd)"></i><span style="flex:1;min-width:0"><b>${esc(f.code)}</b> ${esc(f.desc)}<br><span style="color:var(--tx3);font-size:11px">${esc([f.mfr, f.product].filter(Boolean).join(' — ') || 'brand not specified')} · ${esc(f.sheet)}${f.type ? '' : ' · not a PlanBuilder type yet'}</span></span></label>`).join('');
  box.innerHTML = `<h3><span>Trade layers <span style="font-weight:500;color:var(--tx3);font-size:11px">${drawn.length}</span></span><button class="ch" data-theme title="Dark / light">${v.theme === 'dark' ? '☀ Light' : '☾ Dark'}</button></h3>
    <div class="tabs"><button class="on" data-tab="layers">Layers</button><button data-tab="details">📐 Details <span style="opacity:.7">${D.length}</span></button>${FL.length ? `<button data-tab="finishes">🎨 Finishes <span style="opacity:.7">${FL.length}</span></button>` : ''}</div>
    <div data-pane="layers">
      <div class="pre">${[['all', 'All'], ['site', 'Site'], ['structure', 'Structure'], ['envelope', 'Envelope'], ['mep', 'MEP'], ['finishes', 'Finishes']].map(([k, l]) => `<button class="ch ${k === 'all' ? 'on' : ''}" data-pre="${k}">${l}</button>`).join('')}</div>
      <div class="rows">${groups}</div>
      <div class="ctl"><label>Peel away outer layers <input type="range" min="0" max="${Math.max(0, drawn.length - 1)}" value="0" data-peel></label>
        <select data-cut><option value="">Whole building</option>${levels}</select>
        <div class="views"><button class="ch" data-view="iso">3D</button><button class="ch" data-view="top">Top</button><button class="ch" data-view="front">Front</button></div>
        ${v.opts.subView ? '' : '<div class="t3d-legend"><i></i> hatched = blank in the takeoff (a question)</div>'}</div>
    </div>
    <div data-pane="finishes" hidden><div class="dl">${fl}<div class="t3d-legend">From the finish key on the plans. Untick a code to hide those surfaces.</div></div></div>
    <div data-pane="details" hidden><div class="dl">${dl || '<div class="t3d-legend">No detail callouts were read on this set.</div>'}${notFound.length ? `<div class="ds">NOT FOUND (${notFound.length})</div>${notFound.slice(0, 30).map(c => `<button data-cl="${esc(c.id)}"><b>${esc(c.num)}</b>${esc(c.num + ' / ' + c.target)} on ${esc(c.sheet)}<em>not found</em></button>`).join('')}` : ''}</div></div>`;
  const sync = () => box.querySelectorAll('[data-t]').forEach(c => { c.checked = !!v.on[c.dataset.t]; });
  box.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.t) { v.set(t.dataset.t, t.checked); box.querySelectorAll('[data-pre]').forEach(b => b.classList.remove('on')); }
    if (t.dataset.cut !== undefined) v.setCut(t.value === '' ? null : +t.value);
    if (t.dataset.fin) v.toggleFinish(t.dataset.fin, t.checked);
  });
  box.addEventListener('input', e => { if (e.target.dataset.peel !== undefined) v.setPeel(+e.target.value); });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.only) { v.only(b.dataset.only); sync(); box.querySelectorAll('[data-pre]').forEach(x => x.classList.remove('on')); }
    if (b.dataset.pre) { v.preset(b.dataset.pre); sync(); box.querySelectorAll('[data-pre]').forEach(x => x.classList.toggle('on', x === b)); }
    if (b.dataset.view) v.view(b.dataset.view);
    if (b.dataset.theme !== undefined) { v.setTheme(v.theme === 'dark' ? 'light' : 'dark'); b.textContent = v.theme === 'dark' ? '☀ Light' : '☾ Dark'; }
    if (b.dataset.tab) { box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); box.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.tab; }); }
    if (b.dataset.det) { const d = D.find(x => x.id === b.dataset.det); const cl = C.find(c => c.target === d.sheet && c.num === d.num && c.placed) || C.find(c => c.target === d.sheet && c.num === d.num) || { num: d.num, target: d.sheet, detail: d, kind: 'detail' }; if (!cl.detail) cl.detail = d; v.openDetail(cl); }
    if (b.dataset.cl) { const cl = C.find(c => c.id === b.dataset.cl); if (cl) v.openDetail(cl); }
  });
  host.append(box);
  return box;
}
