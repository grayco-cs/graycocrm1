// test_LOADSPLIT_fn.mjs [repo] — patch LOADSPLIT, node only (no browser): the deploy-time split of index.html and the worker's file cache.
//   A. tools/build_split.mjs --out: the published page + /gcb files, run twice → the same names and bytes (deterministic);
//      put each file's markup back in place of its <script src="/gcb/…"> and drop the loader → EXACTLY the source index.html;
//      the page keeps var BUILD_ID (= version.txt) and the early guards in itself; small (< 0.5 MB); a split page → "already split";
//      a page whose BUILD_ID is not version.txt stops the build; --deploy is needed to write in place.
//   B. tools/patch_LOADSPLIT.py: a second run says "already patched" and changes nothing; netlify.toml runs the split at deploy,
//      _headers keeps /gcb/* a year, .gitignore leaves /gcb/ out of the repo.
//   C. crm-push-sw.js in a sandbox: /gcb/<hash>.js comes from the network once, then from the worker's cache; the page still
//      answers navigations only as before; gcbPrefetch fetches a list, gcbKeep drops what is not listed; other files untouched.
// Usage: node tools/tests/test_LOADSPLIT_fn.mjs [repo]
import fs from 'fs'; import os from 'os'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process';
const repo = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const run = (args, cwd) => { try { return { out: execFileSync('node', args, { cwd: cwd || repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), code: 0 }; } catch (e) { return { out: String(e.stdout || '') + String(e.stderr || ''), code: e.status }; } };
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'lsfn-'));
try {
  console.log('A. build_split');
  const src = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
  const ver = fs.readFileSync(path.join(repo, 'version.txt'), 'utf8').trim();
  const o1 = path.join(tmp, 'o1'), o2 = path.join(tmp, 'o2');
  const r1 = run([path.join(repo, 'tools/build_split.mjs'), '--out', o1]); const r2 = run([path.join(repo, 'tools/build_split.mjs'), '--out', o2]);
  ok(r1.code === 0 && r2.code === 0, 'the split runs', r1.out.slice(-300));
  const page = fs.readFileSync(path.join(o1, 'index.html'), 'utf8');
  const files = fs.readdirSync(path.join(o1, 'gcb')).filter(f => /\.js$/.test(f)).sort();
  ok(page === fs.readFileSync(path.join(o2, 'index.html'), 'utf8') && JSON.stringify(files) === JSON.stringify(fs.readdirSync(path.join(o2, 'gcb')).filter(f => /\.js$/.test(f)).sort()), 'deterministic: two runs give the same page and the same file names (' + files.length + ' files)');
  ok(files.every(f => fs.readFileSync(path.join(o1, 'gcb', f), 'utf8') === fs.readFileSync(path.join(o2, 'gcb', f), 'utf8')), 'the same bytes in every file');
  /* put the markup back */
  let back = page.replace(/<script id="gc-gcb-loader">[\s\S]*?<\/script>\n/, '');
  let bad = 0;
  back = back.replace(/<script src="\/gcb\/([0-9a-f]{20})\.js" onerror="__gcbFail\(this\)"><\/script>/g, (m0, h) => {
    const body = fs.readFileSync(path.join(o1, 'gcb', h + '.js'), 'utf8'); const mm = /^document\.write\(([\s\S]*)\);\n$/.exec(body); if (!mm) { bad++; return ''; } return JSON.parse(mm[1]);
  });
  ok(!bad && back === src, 'each file\'s markup put back in place of its <script src> gives exactly the source index.html', bad ? { bad } : (back === src ? undefined : { at: [...back].findIndex((c, i) => c !== src[i]) }));
  ok(page.length < 500e3, 'the published page is small: ' + (page.length / 1e3).toFixed(0) + ' K chars (source ' + (src.length / 1e6).toFixed(1) + ' M)');
  ok(page.indexOf('var BUILD_ID = "' + ver + '"') >= 0 && (page.match(new RegExp(ver.replace(/\./g, '\\.'), 'g')) || []).length >= 3, 'the page itself names the build (= version.txt) in its 3 places');
  for (const id of ['gc-patch-bootwatch', 'gc-patch-lsguard', 'gc-patch-bootsafe', 'gc-patch-boot-cover', 'gc-patch-regfix-stalegate', 'gc-bw-late'])
    if (src.indexOf('id="' + id + '"') >= 0) ok(page.indexOf('id="' + id + '"') >= 0, 'the early guard ' + id + ' stays in the page itself');
  ok(page.indexOf('<script id="gc-gcb-loader">') < page.indexOf('<script src="/gcb/') && page.indexOf('id="gc-patch-phoneperf-early"') < page.indexOf('<script id="gc-gcb-loader">'), 'the loader comes after the first early guard and before the first file');
  const man = JSON.parse(fs.readFileSync(path.join(o1, 'gcb', 'build-' + ver + '.json'), 'utf8'));
  ok(man.build === ver && man.files.length === files.length && man.files.every(f => files.includes(path.basename(f))), 'gcb/build-<BUILD>.json lists this build\'s files');
  /* a split page is not split again; a wrong build id stops the build; no in-place write without --deploy */
  const w = path.join(tmp, 'w'); fs.mkdirSync(path.join(w, 'tools'), { recursive: true }); fs.copyFileSync(path.join(repo, 'tools/build_split.mjs'), path.join(w, 'tools/build_split.mjs'));
  fs.writeFileSync(path.join(w, 'index.html'), page); fs.writeFileSync(path.join(w, 'version.txt'), ver + '\n');
  ok(/already split/.test(run([path.join(w, 'tools/build_split.mjs'), '--deploy'], w).out) && fs.readFileSync(path.join(w, 'index.html'), 'utf8') === page, 'a split page: "already split", nothing changes');
  fs.writeFileSync(path.join(w, 'index.html'), src); fs.writeFileSync(path.join(w, 'version.txt'), 'x-other\n');
  const rv = run([path.join(w, 'tools/build_split.mjs'), '--deploy'], w);
  ok(rv.code !== 0 && /is not version\.txt/.test(rv.out) && fs.readFileSync(path.join(w, 'index.html'), 'utf8') === src, 'index.html BUILD_ID ≠ version.txt stops the build (nothing written)');
  fs.writeFileSync(path.join(w, 'version.txt'), ver + '\n');
  ok(run([path.join(w, 'tools/build_split.mjs')], w).code === 2 && fs.readFileSync(path.join(w, 'index.html'), 'utf8') === src, 'without --deploy / --out it writes nothing');
  const rd = run([path.join(w, 'tools/build_split.mjs'), '--deploy'], w);
  ok(rd.code === 0 && fs.readFileSync(path.join(w, 'index.html'), 'utf8') === page && fs.readdirSync(path.join(w, 'gcb')).filter(f => /\.js$/.test(f)).length === files.length, '--deploy rewrites index.html in place exactly like --out');

  console.log('B. patch_LOADSPLIT.py and the site files');
  const c = path.join(tmp, 'c.html'); fs.writeFileSync(c, src);
  let out = ''; try { out = execFileSync('python3', ['-B', path.join(repo, 'tools/patch_LOADSPLIT.py'), c], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || e); }
  ok(/already patched/.test(out) && fs.readFileSync(c, 'utf8') === src, 'a second run says "already patched" and changes nothing', out.slice(0, 200));
  ok((src.match(/__GC_PATCH_LOADSPLIT__/g) || []).length === 1 && /W\.__gcbKept\) W\.__gcbKept\(live\)/.test(src), 'index.html: the LOADSPLIT page script once, FASTOPEN keeps a new build\'s files with its page');
  const toml = fs.readFileSync(path.join(repo, 'netlify.toml'), 'utf8'), hdr = fs.readFileSync(path.join(repo, '_headers'), 'utf8'), gi = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8');
  ok(/\[build\][^[]*command = "node tools\/build_split\.mjs --deploy"/.test(toml), 'netlify.toml: the deploy runs the split');
  ok(/\/gcb\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(hdr), '_headers: /gcb/* immutable for a year');
  ok(gi.split('\n').includes('/gcb/'), '.gitignore: /gcb/ is never committed');

  console.log('C. the worker (sandbox)');
  const swSrc = fs.readFileSync(path.join(repo, 'crm-push-sw.js'), 'utf8');
  ok(/req\.method !== 'GET' \|\| req\.mode !== 'navigate'\) return;/.test(swSrc), 'the page handler still answers only GET navigations');
  const store = new Map(); const net = [];
  const mkRes = (body, status) => ({ ok: status === 200, status: status || 200, body, clone(){ return mkRes(body, status); }, headers: { get(){ return ''; } } });
  const cache = { match: async p => store.get(typeof p === 'string' ? p : new URL(p.url).pathname) || undefined, put: async (p, r) => { store.set(p, r); }, keys: async () => [...store.keys()].map(p => ({ url: 'https://crm.test' + p })), delete: async k => store.delete(new URL(k.url).pathname) };
  const L = {}; const self = { location: { origin: 'https://crm.test' }, addEventListener: (t, f) => { (L[t] = L[t] || []).push(f); }, skipWaiting(){}, clients: { claim: async () => {}, matchAll: async () => [] }, registration: {}, navigator: { userAgent: 'node' } };
  const sb = { self, caches: { open: async () => cache, delete: async () => true }, fetch: async u => { const p = typeof u === 'string' ? u : u.url; net.push(p); return mkRes('net:' + p, /deadbeef/.test(p) ? 404 : 200); }, URL, Response: function(b){ return mkRes(b); }, Promise, setTimeout, clearTimeout, console, JSON, Date, Object };
  vm.createContext(sb); vm.runInContext(swSrc, sb);
  const fire = async (url, mode) => { let resp = null; const ev = { request: { url, method: 'GET', mode: mode || 'no-cors' }, resultingClientId: '', respondWith: p => { resp = p; } }; for (const f of L.fetch || []) { f(ev); if (resp) break; } return resp ? await resp : null; };
  const F1 = 'https://crm.test/gcb/0123456789abcdef0123.js';
  const a1 = await fire(F1), a2 = await fire(F1);
  ok(a1 && a1.body === 'net:/gcb/0123456789abcdef0123.js' && a2 && a2.body === a1.body && net.filter(x => /0123456789abcdef0123/.test(x)).length === 1, 'a /gcb file: from the network once, then from the worker\'s cache', { net });
  ok((await fire('https://crm.test/gcb/deadbeefdeadbeefdead.js')) !== null && !store.has('/gcb/deadbeefdeadbeefdead.js'), 'a file the network does not have is not kept');
  ok((await fire('https://crm.test/portal-app.js')) === null && (await fire('https://crm.test/gcb/0123456789abcdef0123.js?x=1')) === null && (await fire('https://other.test/gcb/0123456789abcdef0123.js')) === null, 'other files, a /gcb address with a query and other sites are not touched');
  const msg = async d => { let w = null; for (const f of L.message || []) f({ data: d, source: null, waitUntil: p => { w = p; } }); if (w) await w; };
  await msg({ gcbPrefetch: ['/gcb/aaaaaaaaaaaaaaaaaaaa.js', '/gcb/bbbbbbbbbbbbbbbbbbbb.js', '/not-a-gcb.js'] });
  ok(store.has('/gcb/aaaaaaaaaaaaaaaaaaaa.js') && store.has('/gcb/bbbbbbbbbbbbbbbbbbbb.js') && !store.has('/not-a-gcb.js'), 'gcbPrefetch fetches and keeps the listed /gcb files only');
  await msg({ gcbKeep: ['/gcb/aaaaaaaaaaaaaaaaaaaa.js'] });
  ok(store.has('/gcb/aaaaaaaaaaaaaaaaaaaa.js') && !store.has('/gcb/bbbbbbbbbbbbbbbbbbbb.js') && !store.has('/gcb/0123456789abcdef0123.js'), 'gcbKeep drops every file that is not listed');
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
