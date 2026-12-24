// tools/build_designprice_doc.mjs — writes the row list into docs/DESIGN-PRICING.md from designprice-rows.js (between the two ROWS marks). No prices.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), R = createRequire(import.meta.url)(root + '/designprice-rows.js'), f = root + '/docs/DESIGN-PRICING.md';
let md = `**${R.ROWS.length} rows** (${R.ROWS.filter(r => r.big).length} big-ticket, marked ★ and listed first), three levels each.\n`;
for (const [id, n] of R.ROOMS) { const l = R.ROWS.filter(r => r.room === id); md += `\n### ${n} (${l.length} rows)\n\n| | Row | Unit | Good | Better | Best | What's included | Id |\n|---|---|---|---|---|---|---|---|\n` + l.map(r => `| ${r.big ? '★' : ''} | ${r.n} | ${r.unit} | ${r.lv.g} | ${r.lv.b} | ${r.lv.x} | ${r.note} | \`${r.id}\` |`).join('\n') + '\n'; }
const t = fs.readFileSync(f, 'utf8'), a = '<!-- ROWS -->', b = '<!-- /ROWS -->', out = t.slice(0, t.indexOf(a) + a.length) + '\n' + md + t.slice(t.indexOf(b));
if (out !== t) fs.writeFileSync(f, out); console.log(R.ROOMS.map(([id, n]) => n + ' ' + R.ROWS.filter(r => r.room === id).length).join(', '), '=', R.ROWS.length);
