// test_SUBARLIC_fn.mjs <repo> — a sub imported from a sign-up PDF must not get GrayCo's own Arkansas license number in the notes (the notes are built here exactly as the page does).
import fs from 'node:fs';
const s = fs.readFileSync((process.argv[2] || '.') + '/index.html', 'utf8'), a = s.indexOf('notes:"DBA: "+(dba'), b = s.indexOf(',contact:ownerName', a);
const f = new Function('dba', 'fullAddr', 'cell', 'website', 'ownerName', 'ownerTitle', 'tnLic', 'msLic', 'trades', 'return ' + s.slice(a + 6, b));
const n = f('', '1 Test St', '', '', 'Tia Tile', 'Owner', 'TN-123', '', ['Tile']);
let bad = 0; const ok = (t, c) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t); if (!c) bad++; };
ok('the notes are built', /TN License: TN-123/.test(n) && /MS License: —/.test(n)); ok('no GrayCo license as the sub\'s', !/0486990627/.test(n));
console.log(bad ? 'FAILED ' + bad : 'SUBARLIC all ok'); process.exit(bad ? 1 : 0);
