// build_catalog_look.mjs — patch PORTAL3D: writes planbuilder/js/catalog-look.js from js/catalog.js: the names, colors and sizes the 3D view
// needs to draw a plan, WITHOUT price, labor, unit, vendor, sku or note. The customer's 3D page (design3d-model.html) loads it in place of
// catalog.js. Run after the catalog changes: node tools/build_catalog_look.mjs   (--check: only says whether it is in step; exit 1 = not)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.join(ROOT, 'planbuilder/js/catalog-look.js');
const { DEFAULT_CATALOG } = await import(pathToFileURL(path.join(ROOT, 'planbuilder/js/catalog.js')).href);
const KEEP = ['id', 'category', 'kind', 'name', 'color', 'color2', 'finish', 'colorName', 'material', 'pattern', 'objType', 'openingType', 'w', 'h', 'd', 'elev', 'sill', 'depth', 'pool', 'poolPart', 'round', 'flowers', 'border', 'ceiling', 'rk', 'v', 'tw', 'th', 'lay', 'gloss', 'vary', 'vein', 'rough', 'metal', 'wood', 'bevel', 'style', 'sinks', 'size', 'panel', 'on', 'grp', 'ok', 'ov'];
const rows = DEFAULT_CATALOG.filter(p => p.kind !== 'labor' && p.category !== 'labor').map(p => { const o = {}; KEEP.forEach(k => { if (p[k] !== undefined && p[k] !== '') o[k] = p[k]; }); return JSON.stringify(o); });
const txt = `// catalog-look.js — made by tools/build_catalog_look.mjs from catalog.js (do not edit). Looks only: no price, no labor, no vendor.
// The customer portal's 3D page uses this file where PlanBuilder uses catalog.js (design3d-model.html's import map).
export const DEFAULT_CATALOG = [
${rows.join(',\n')}
];
const BY = new Map(DEFAULT_CATALOG.map(p => [p.id, p]));
export function findProduct(catalog, id) { return id == null ? null : BY.get(id) || (/^own-/.test(id) && catalog ? catalog.find(p => p.id === id) || null : null); }
export function applyLayers() {}   // stands in for layers.js too: the customer's page has no layers (studs, pipes, wires)
`;
if (process.argv.includes('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === txt; console.log(ok ? 'catalog-look.js is in step' : 'catalog-look.js is NOT in step: run node tools/build_catalog_look.mjs'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(OUT, txt); console.log('catalog-look.js: ' + rows.length + ' products, ' + txt.length + ' bytes');
