/* GrayCo Field, phone, "＋ New project": what the form asks for must be in sight. A person types a name and a phone number and taps
   "Create project"; the form says "Pick the kind of work (job type)." but that box sits folded away under "＋ More details (optional)".
   No browser: the page's own decorateField() runs on a few stand-in elements. node tools/tests/test_FIELDNEWJOB_fn.mjs */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../..', 'index.html'), 'utf8'), cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found: ' + a); return html.slice(i, j); };
const save = cut("q('gc-cc2-save').onclick = function(){", 'var j = addJob('), asked = ['name', 'addr', 'phone', 'type'].filter(k => new RegExp(`gc-cc2-${k}[^\\n]*(Add|Pick)|if \\(!s\\(q\\('gc-cc2-${k}'\\)\\.value\\)\\)`).test(save));   // the boxes "Create project" insists on
const folded = [], label = id => ({ id, firstChild: null }), el = id => ({ id, closest: () => label(id) }), fold = { children: [], insertBefore: l => folded.push(l.id), appendChild: x => folded.push(x.id) };
const ov = { querySelector: q => q === '.gc-df-more' ? null : q === '[role="dialog"]' ? { insertBefore() {} } : el(q.slice(1)) }, D = { createElement: () => ({ setAttribute() {}, querySelector: () => fold }) };
new Function('D', 'css', 'moreHtml', 'wireMore', cut('function decorateField(ov){', 'function hookField(){') + '; return decorateField;')(D, () => {}, () => '', () => {})(ov);
const opens = /gc-df-morex|data-df-collapsed|moreb/.test(save), hidden = asked.map(k => 'gc-cc2-' + k).filter(id => folded.includes(id));   // fine too: the fold opens by itself when a box in it is asked for
const good = asked.includes('type') ? !hidden.length || opens : true;
console.log((good ? '  ok ' : '  FAIL ') + 'every box "Create project" insists on is in sight' + (good ? '' : ' — folded away: ' + hidden.join(', '))); console.log(`\nFIELDNEWJOB ${good ? 1 : 0}/1`); process.exit(good ? 0 : 1);
