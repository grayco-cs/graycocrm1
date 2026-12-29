/* BUTTONCODE: every button and field written out in the page (onclick="…", onchange="…") must be code that runs. Found by an
   estimator adding a new paint in the paint calculator: the field's own code had a misplaced quote.
   node --expose-internals tools/tests/test_BUTTONCODE_fn.mjs [index.html] */
import fs from 'fs'; import { createRequire } from 'module'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), me = fileURLToPath(import.meta.url);
if (!process.execArgv.includes('--expose-internals')) { const r = spawnSync(process.execPath, ['--expose-internals', me, ...process.argv.slice(2)], { stdio: 'inherit' }); process.exit(r.status); }
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const src = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const OFF = [/_gcListBackups\(&quot;schedule&quot;\)/];   /* a restore button that stays off on purpose */
const flat = x => { if (x.type === 'BinaryExpression' && x.operator === '+') return flat(x.left) + flat(x.right);
  if (x.type === 'Literal' && typeof x.value === 'string') return x.value;
  if (x.type === 'TemplateLiteral') return x.quasis.map((q, i) => q.value.cooked + (i < x.expressions.length ? flat(x.expressions[i]) : '')).join('');
  if (x.type === 'ConditionalExpression') return flat(x.consequent); return '7'; };
const dec = t => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
let total = 0; const bad = new Map();
const check = (t, line) => { const h = /\son(click|change|input|blur|focus|keyup|keydown|submit|mousedown|mouseover|mouseout|load|error|paste|drop|dragover)="([^"]*)"/g; let k;
  while ((k = h.exec(t))) { total++; if (OFF.some(r => r.test(k[2]))) continue; try { new Function('event', dec(k[2])); } catch (e) { bad.set(k[2].slice(0, 130), 'line ~' + line + ' on' + k[1] + ': ' + e.message); } } };
const re = /<script(\b[^>]*)>([\s\S]*?)<\/script>/g; let m;
while ((m = re.exec(src))) { if (/src=/.test(m[1]) || /type=["'](?!text\/javascript|module)/.test(m[1])) continue;
  const base = src.slice(0, m.index).split('\n').length; let ast; try { ast = acorn.parse(m[2], { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true }); } catch (e) { bad.set('script at ' + base, e.message); continue; }
  const st = [[ast, false]]; while (st.length) { const [x, inside] = st.pop(); const text = (x.type === 'BinaryExpression' && x.operator === '+') || x.type === 'TemplateLiteral' || (x.type === 'Literal' && typeof x.value === 'string');
    if (text && !inside) { const t = flat(x); if (/\son\w+="/.test(t)) check(t, base + x.loc.start.line - 1); }
    for (const k in x) { const v = x[k]; if (Array.isArray(v)) v.forEach(c => c && c.type && st.push([c, text])); else if (v && typeof v.type === 'string') st.push([v, text]); } } }
console.log((total > 500 ? 'PASS ' : 'FAIL ') + total + ' buttons and fields read');
for (const [k, v] of bad) console.log('FAIL ' + v + '  ' + k);
console.log((bad.size ? 'FAIL ' : 'PASS ') + 'every one of them is code that runs (' + bad.size + ' that cannot)');
process.exit(bad.size || total <= 500 ? 1 : 0);
