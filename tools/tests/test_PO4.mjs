// test_PO4.mjs <build-dir> — patch CLIENTFIX (owner 12/9: "let's do PO as letter and 4 numbers now"), node only. Made-up data only.
//   new POs: a letter + 4 digits (1000–9999), unique against every PO in use; old letter + 3-digit POs are read as before, never renumbered.
//   the server rule (_lib/po4.js, _lib/bidpo.js nextPO), the page rule (tools/po4_early.js) and the inlined copy in index.html agree.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const P = require(path.join(BUILD, 'netlify/functions/_lib/po4.js'));
const B = require(path.join(BUILD, 'netlify/functions/_lib/bidpo.js'));
const NEW = /^[A-Z][1-9]\d{3}$/;

/* a seeded random, so a failure repeats */
const seq = s => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };

// 1. minting
const used = new Set(['Q032', 'A100', 'B417', 'K1234']);
const a = []; const rnd = seq(7);
for (let i = 0; i < 3000; i++) { const po = P.mint(used, rnd); a.push(po); used.add(po); }
ok(a.every(p => NEW.test(p)), 'every new PO is a letter + 4 digits (1000–9999)', a.filter(p => !NEW.test(p)).slice(0, 5));
ok(new Set(a).size === a.length, '3000 new POs, no two the same');
ok(!a.some(p => ['Q032', 'A100', 'B417', 'K1234'].includes(p)), 'never a PO already in use (old or new)');
ok(!a.some(p => /^[A-Z]0/.test(p)), 'the digits never start with 0 (Q0032 can never read as the old Q032)');
const full = {}; 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(L => { for (let n = 1000; n <= 9999; n++) full[L + n] = 1; });
const two = P.mint(full, seq(3));
ok(/^[A-Z]{2}[1-9]\d{3}$/.test(two) && !full[two], 'all single-letter POs taken → a 2-letter one, still unique', two);
ok(P.mint(['a1000'], () => 0) !== 'A1000', 'a PO in use is matched as upper-case text', P.mint(['a1000'], () => 0));

// 2. reading both forms
['Q032', 'A100', 'Z999', 'K1234', 'B9999', 'AB123', 'AB1234', ' q032 ', 'k1234'].forEach(x => ok(P.isPO(x), 'reads ' + JSON.stringify(x) + ' as a PO'));
['Q32', 'Q12345', '1234', 'ABC123', 'Q-0x1', ''].forEach(x => ok(!P.isPO(x), 'not a PO: ' + JSON.stringify(x)));
const txt = 'PO Q032 and K-1234, invoice 55512, B4170 too';
ok(JSON.stringify(txt.match(P.FIND)) === JSON.stringify(['Q032', 'K-1234', 'B4170']), 'finds old and new POs in text', txt.match(P.FIND));
ok(P.key('Q032') !== P.key('Q0032') && P.key(' q032') === 'Q032', 'old and new POs are distinct keys (no padding, no number parsing)');

// 3. the bid site's numbering (bidpo nextPO)
const data = { projects: [{ id: 'P1', autoPO: 'Q032' }, { id: 'P2', autoPO: 'K1234' }], leads: [{ id: 'L1', autoPO: 'M2468' }] };
const n1 = B.nextPO(data, [{ poNumber: 'R3579' }]);
ok(NEW.test(n1) && !['Q032', 'K1234', 'M2468', 'R3579'].includes(n1), 'bidpo nextPO: a new letter + 4-digit PO, unique across jobs, leads and bid jobs', n1);
ok(B.nextPO(data, [], () => 0) === 'A1000', 'bidpo nextPO with the lowest draw: A1000', B.nextPO(data, [], () => 0));
ok(B.nextPO({ projects: [{ id: 'P', autoPO: 'A1000' }] }, [], (() => { const s = [0, 0, 0.5, 0.5]; let i = 0; return () => s[i++ % s.length]; })()) === 'N5500', 'bidpo nextPO skips one in use', null);

// 4. the page's rule (tools/po4_early.js) and its copy in index.html
const src = fs.readFileSync(path.join(BUILD, 'tools/po4_early.js'), 'utf8');
const win = {}; vm.runInNewContext(src, { window: win, Math, String, Date, Object });
const G = win._gcPO4;
ok(!!G && NEW.test(G.mint(new Set(['Q032']))) && /^[1-9]\d{3}$/.test(G.d()), 'the page mints a letter + 4 digits');
ok(G.isPO('Q032') && G.isPO('K1234') && !G.isPO('Q32'), 'the page reads both forms');
const um = {}; for (let i = 0; i < 500; i++) { const p = G.mint(um); um[p] = 1; } ok(Object.keys(um).length === 500, 'the page: 500 new POs from a used-map, no repeats');
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok(html.includes('id="gc-patch-po4"') && html.includes(src.trim().split('\n')[0]), 'index.html carries the page rule');
ok(!/String\(Math\.floor\(100 ?\+ ?Math\.random\(\) ?\* ?900\)\)\)/.test(html.replace(/\(window\._gcPO4\?window\._gcPO4\.d\(\):String\(Math\.floor\(100 ?\+ ?Math\.random\(\) ?\* ?900\)\)\)/g, '')), 'no 3-digit PO minting left un-wrapped in index.html');
ok(html.includes('/^[A-Z]{1,2}\\d{3,4}$/.test(ze.autoPO)'), 'the start-up check keeps 4-digit POs (never re-issued)');

const pass = R.filter(Boolean).length;
console.log('\nPO4: ' + pass + ' passed, ' + (R.length - pass) + ' failed');
process.exit(R.length === pass ? 0 : 1);
