/* test_LATELAND_fn.mjs [build-dir] : patch LATELAND (12/28), no browser: a slow phone's upload was made at 10:00:00 and lands at 10:00:20, over what the office saved at 10:00:08. Every page that
   has the 10:00:08 copy must see "another copy" and read it; the copy it has already is never downloaded again (also a list kept in pieces, whose own time is the pieces'). */
import fs from 'fs'; import path from 'path';
const t = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), i = t.indexOf('function _gcHaveIt('); let n = 0, bad = 0; const ok = (g, m) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + m); };
const old = (seen, head, at) => !!(seen && seen >= at), have = i > 0 ? new Function(t.slice(i, t.indexOf('}', i) + 1) + '; return _gcHaveIt')() : old, T = s => '2026-12-28T10:00:' + String(s).padStart(2, '0') + '.000+00:00';
ok(!have(T(8), T(8), T(0)), 'a slow upload with an older time landed over the copy this page has: it is read'); ok(!have(T(8), T(8), T(9)), 'a newer copy is read'); ok(have(T(8), T(8), T(8)), 'the copy this page has is not downloaded again');
ok(have(T(9), T(8), T(8)) && have(T(9), T(8), T(9)), 'a list in pieces (its pieces are newer than its row): not downloaded again'); ok(!have(undefined, undefined, T(8)), 'never read: it is read'); ok(have(T(9), undefined, T(8)), 'kept from the last open: as before');
ok((t.match(/_gcHaveIt\(/g) || []).length === 3 && !/seen >= h\.updated_at|lastSeen >= row\.updated_at/.test(t), 'both places that ask "is there something new" use it');
console.log(`LATELAND_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
