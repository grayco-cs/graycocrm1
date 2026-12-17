// test_SETTERCYCLE_fn.mjs <build-dir> — patch SETTERCYCLE: persist-on-write and patch ONLYYOU both wrap window._setProjects;
//   when persist-on-write is in first, ONLYYOU's wrapper was handed back to it as `orig` and the two called each other
//   until "Maximum call stack size exceeded" (a 🎤 voice note post failed). Made-up data only:
//   · the real persist-on-write script from index.html, then an ONLYYOU-style wrapper (read, wrap, assign back)
//   · one write reaches React's setter exactly once, both guards run, nothing overflows; either install order works
//   · React handing out its setter again still works; the patch is idempotent
// Usage: node test_SETTERCYCLE_fn.mjs <dir with index.html>
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import os from 'os';
const build = process.argv[2];
if (!build) { console.error('usage: node test_SETTERCYCLE_fn.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const m = /<script>\s*\/\* ===== Persist-on-write for projects[\s\S]*?<\/script>/.exec(html);
ok(!!m, 'the persist-on-write script is in index.html');
ok(m && m[0].includes('__GC_PATCH_SETTERCYCLE__'), 'it carries patch SETTERCYCLE');
const code = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');

function world(order){
  const log = [];
  const raw = function(v){ log.push('react'); return 'r'; };
  const win = { console: { log(){} }, _crm: { projects: [] }, __GC_RAW_SETTERS__: { _setProjects: raw }, _setProjects: raw };
  win.window = win;
  const timers = [];
  const ctx = { window: win, console: win.console, setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout(){}, setInterval: () => 1, clearInterval(){} };
  vm.createContext(ctx);
  const onlyyou = () => {   // what patch ONLYYOU's __GC_WAIT callback does
    const orig = win._setProjects; if (orig.__onlyyou) return;
    const wrapped = function(){ log.push('onlyyou'); return orig.apply(this, arguments); };
    wrapped.__onlyyou = true; win._setProjects = wrapped;
  };
  if (order === 'onlyyou-first') onlyyou();
  vm.runInContext(code, ctx);
  if (order === 'persist-first') onlyyou();
  return { win, log, raw };
}
for (const order of ['persist-first', 'onlyyou-first']) {
  console.log(order);
  const { win, log } = world(order);
  let err = null, res;
  try { res = win._setProjects([{ id: 'PX', name: 'Sample job' }]); } catch (e) { err = String(e && e.message || e); }
  ok(!err, 'a write does not overflow the stack', err);
  ok(log.filter(x => x === 'react').length === 1, "React's setter is reached exactly once", log.slice(0, 12));
  ok(log.includes('onlyyou'), 'the ONLYYOU guard is still in the chain', log.slice(0, 12));
  ok(res === 'r', "React's result comes back");
  const log2 = []; win._setProjects = function(){ log2.push('react2'); return 'r2'; };   // React hands out its setter again
  log.length = 0; err = null;
  try { win._setProjects(function(p){ return p; }); } catch (e) { err = String(e && e.message || e); }
  ok(!err && (log2.length + log.filter(x => x === 'react').length) === 1, 'after React re-publishes its setter one write still lands once', { err, log, log2 });
}
console.log('idempotent');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-'));
fs.writeFileSync(path.join(tmp, 'index.html'), html);
const out = execFileSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'patch_SETTERCYCLE.py'), tmp], { encoding: 'utf8' });
ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'running the patch again changes nothing', out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
