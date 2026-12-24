// build_choices.mjs — patch ROOMDESIGN: writes netlify/functions/_lib/design-ids.json from the catalog: which ids a customer may choose for which part
// of a kitchen or a bath, the styles, the metals … The portal server accepts nothing else. Run after the catalog or the styles change:
//   node tools/build_choices.mjs     (--check: only says whether it is in step; exit 1 = not)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.join(ROOT, 'netlify/functions/_lib/design-ids.json'), imp = f => import(pathToFileURL(path.join(ROOT, 'planbuilder/js', f)).href);
const C = await imp('roomchoices.js'), { DEFAULT_CATALOG } = await imp('catalog.js'), { THEMES } = await imp('roomthemes.js'), { DOOR_STYLES } = await imp('roomlib.js');
const o = { groups: C.GROUPS.map(g => g[0]), themes: {}, slots: {}, own: C.OWN_SLOTS, doors: DOOR_STYLES };
for (const sp of ['kitchen', 'bath']) { o.themes[sp] = THEMES.filter(t => t.space === sp).map(t => t.id); o.slots[sp] = {}; C.SLOTS[sp].forEach(s => { o.slots[sp][s.k] = { g: s.g, n: s.n, ids: C.optionsOf(s, DEFAULT_CATALOG).map(p => s.list ? p.id : C.idFor(s, p)).concat(s.slab ? ['slab'] : []) }; }); }
const txt = JSON.stringify(o, null, 0).replace(/"(kitchen|bath|slots|themes|own|doors)":/g, '\n"$1":').replace(/\{"g":/g, '\n {"g":') + '\n';
if (process.argv.includes('--check')) { const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === txt; console.log(ok ? 'design-ids.json is in step' : 'design-ids.json is NOT in step: run node tools/build_choices.mjs'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(OUT, txt); console.log('design-ids.json: ' + txt.length + ' bytes; ' + ['kitchen', 'bath'].map(s => s + ' ' + Object.entries(o.slots[s]).map(([k, v]) => k + ' ' + v.ids.length).join(', ')).join(' · '));
