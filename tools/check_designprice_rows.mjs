// tools/check_designprice_rows.mjs [planbuilder folder …] — every item of the design tools must have a row on the budget price sheet, or a plain name in
// MORE (designprice-rows.js) that stands next to the range. Lists what has neither, any row id that does not exist, and a name whose unit is not the product's. Run it after a design tool adds items. No prices.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url'; import { createRequire } from 'module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), C = req(root + '/designprice-core.js'), R = req(root + '/designprice-rows.js'), S = req(root + '/designprice-styles.js');
let bad = 0; const say = (t, l) => { if (l.length) { bad += l.length; console.log(t + ' (' + l.length + '): ' + l.slice(0, 60).join('  ')); } };
for (const d of process.argv.slice(2).length ? process.argv.slice(2) : [root + '/planbuilder']) {
  const { DEFAULT_CATALOG: K } = await import(pathToFileURL(path.resolve(d, 'js/catalog.js')).href), none = [], wrong = [], unit = [], named = new Set();
  for (const p of K) { const m = C.productRow(p.id); if (!m) none.push(p.id + ' [' + p.name + ']'); else if (m.row === 'no') { const M = R.get(m.more); named.add(p.id); if (M.unit && M.unit !== ({ SF: 'sq ft', LF: 'lin ft' }[p.unit] || 'each')) unit.push(p.id + ' ' + p.unit + ', "' + M.say + '" ' + M.unit); } else if (!/^(in|cab|tile|van|string)$/.test(m.row) && !R.get(m.row)) wrong.push(p.id + ' → ' + m.row); }
  console.log(path.resolve(d) + ': ' + K.length + ' items, ' + named.size + ' without a line, named next to the range'); say('  no row', none); say('  row does not exist', wrong); say('  named with another unit', unit);
}
/* the Design Studio: every choice that changes a price must change the list, and every line must have a row */
const used = new Set(), dead = [], wrong = new Set();
for (const sp of ['kitchen', 'bath', 'outdoor']) for (const st of S.LIST.filter(x => x[sp])) { const sel = C.selOf(S, sp, st.id), T = C.takeoff(sp, sel); if (!T) { wrong.add(sp + '/' + st.id + ' has no list'); continue; } T.forEach(l => { used.add(l.row); if (!R.get(l.row) || !R.get(l.row).lv[l.lv]) wrong.add(l.row + '/' + l.lv); if (l.q != null && !(l.q > 0)) wrong.add(l.row + ' q ' + l.q); });
  for (const [k, a] of Object.entries(S.OPTS[sp])) for (const [o] of a.o) { const c = C.split(sp + '.' + k + '.' + o); if (!c) { wrong.add('cannot read ' + sp + '.' + k + '.' + o); continue; } const t2 = C.takeoff(sp, C.withOpt(sel, c)); if (!t2) { wrong.add('no list for ' + k + '.' + o); continue; } t2.forEach(l => { if (!R.get(l.row)) wrong.add(l.row); }); if (c.kind === 'look' && JSON.stringify(t2) !== JSON.stringify(T)) wrong.add('"look" choice changes the list: ' + k); } }
say('Design Studio', [...wrong]); console.log(bad ? bad + ' to fix' : 'Every design item has a row. Studio styles use ' + used.size + ' rows.'); process.exit(bad ? 1 : 0);
