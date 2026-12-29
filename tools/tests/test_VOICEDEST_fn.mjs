// test_VOICEDEST_fn.mjs <repo> — the 🎤 Voice note offers each position only the places the server takes from them (no "Customer portal post" that ends in a refusal).
import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const R = process.argv[2], rq = createRequire(import.meta.url), NM = rq(R + '/netlify/functions/_lib/nomoney.js'), src = fs.readFileSync(R + '/index.html', 'utf8');
let p = 0, f = 0; const ok = (c, m, x) => { c ? p++ : f++; console.log((c ? '  ok ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const a = src.indexOf("var DEST = [\n  ['note', '📝 Job notes']"), b = src.indexOf('var CAPS = null;', a), chips = /id="_gcMicDest">' \+ (.{1,30})\.map\(/.exec(src)[1], opts = /function destOpts\(cur\)\{.*\}/.exec(src)[0], act = /arr\(r\.actions\)\.map\((function\(a, i\)\{.*?ai: a \}; \})\)/.exec(src)[1];
for (const [role, apm] of [['Superintendent'], ['Field Supervisor'], ['Assistant Project Manager', 1], ['Assistant PM', 1], ['Project Manager'], ['Admin'], ['Office Manager'], ['Estimator'], ['Insurance'], ['Field Technician'], ['Marketing Manager']]) {
  const W = { _gcRP: { role: () => role }, _gcIAmApm: () => !!apm }, x = { W, s: v => String(v == null ? '' : v), esc: v => v };
  vm.runInNewContext(src.slice(a, b) + ';' + opts + '; OUT = { chips: ' + chips + '.map(function(d){ return d[0]; }), opts: destOpts("note"), ai: ["customer_update", "announcement", "todo"].map(function(t, i){ return (' + act + ')({ type: t, text: "x" }, i).dest; }) };', x);
  const no = NM.noMoney({ ok: true, email: 'a@b.c', role: 'staff' }, { users: [{ email: 'a@b.c', role }] }), o = x.OUT, has = k => o.chips.includes(k) || o.opts.includes('value="' + k + '"') || o.ai.includes(k);
  ok(has('portal') === !no && has('announce') === !no, role + ': portal post and announcement ' + (no ? 'not offered (the server refuses them)' : 'offered as before'), o.chips);
  ok(o.chips.includes('note') && o.chips.includes('log') && o.chips.includes('todo') && o.ai[2] === 'todo', role + ': job note, daily log and to-do are there');
}
console.log(p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
