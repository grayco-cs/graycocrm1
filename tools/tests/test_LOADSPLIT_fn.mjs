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
import fs from 'fs'; import os from 'os'; import path from 'path'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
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
  fs.rmSync(o2, { recursive: true, force: true });   /* each extra build goes as soon as it is checked (disk) */
  /* put the markup back */
  let back = page.replace(/<script id="gc-gcb-loader">[\s\S]*?<\/script>\n/, '').replace(/<script id="gc-late-gate">[\s\S]*?<\/script>\n/, '');
  let bad = 0, srcUrls = 0;
  back = back.replace(/<script src="\/gcb\/([0-9a-f]{20})\.js" onerror="__gcbFail\(this\)"><\/script>/g, (m0, h) => {
    const body = fs.readFileSync(path.join(o1, 'gcb', h + '.js'), 'utf8'); const mm = /^document\.write\(([\s\S]*)\);\n$/.exec(body); if (!mm) { bad++; return ''; } const mk = JSON.parse(mm[1]); srcUrls += (mk.match(/\n\/\/# sourceURL=\/index\.html\?gcbL=x[0-9a-f]{8}<\/script/g) || []).length; return mk.replace(/\n\/\/# sourceURL=\/index\.html\?gcbL=x[0-9a-f]{8}(?=<\/script)/g, '');
  });
  /* patch OWNFILES: the page's own .js files, named by their content; each is the file itself with its own name on the last line */
  let own = 0, ownBad = [];
  back = back.replace(/\/gcb\/([0-9a-f]{20})\.js#([A-Za-z0-9_.\/-]+\.js)"/g, (m0, h, n) => { own++; const b = fs.readFileSync(path.join(o1, 'gcb', h + '.js'), 'utf8'), f = fs.readFileSync(path.join(repo, n), 'utf8');
    if (!(b.startsWith(f.replace(/\n\/\/# source(Mapping)?URL=[^\n]*\s*$/, '')) && /\n\/\/# sourceURL=/.test(b) && b.length < f.length + 200)) ownBad.push(n); return (src.includes('src="/' + n + '"') ? '/' : '') + n + '"'; });
  const left = [...page.matchAll(/<script\b[^>]*\bsrc="(\/?[A-Za-z0-9_.\/-]+\.js)"/g)].map(x => x[1].replace(/^\//, '')).filter(x => !/^gcb\//.test(x) && fs.existsSync(path.join(repo, x)) && !/currentScript/.test(fs.readFileSync(path.join(repo, x), 'utf8')));
  ok(own > 100 && !ownBad.length && !left.length, 'OWNFILES: ' + own + ' own files are kept by content (nothing left to ask the server about at every opening)', { ownBad, left });
  /* patch LOADLEAN: the build first makes its start-up changes (tools/build_lean.mjs); put back, the page is the source with exactly those */
  const LN = (await import(pathToFileURL(path.join(repo, 'tools/build_lean.mjs')).href)).lean(src);
  ok(!bad && back === LN.html, 'each file\'s markup put back in place of its <script src> gives exactly the source index.html (with the LOADLEAN changes: ' + LN.done.join(', ') + ')', bad ? { bad } : (back === LN.html ? undefined : { at: [...back].findIndex((c, i) => c !== LN.html[i]) }));
  ok(srcUrls > 1000 && (() => { /* FWSPLIT: each moved script names the index.html line it starts on */ const lines = src.split('\n'), L = JSON.parse((/W\.__gcbL=(\{[^}]*\})/.exec(page) || [])[1] || '{}'); let n = 0, wrong = 0;
      for (const f of files) { const mm = /^document\.write\(([\s\S]*)\);\n$/.exec(fs.readFileSync(path.join(o1, 'gcb', f), 'utf8')); if (!mm) continue; const rx2 = /<script\b[^>]*>((?:(?!<\/script)[\s\S])*?)\n\/\/# sourceURL=\/index\.html\?gcbL=(x[0-9a-f]{8})<\/script/g; let r;
        while ((r = rx2.exec(JSON.parse(mm[1])))) { n++; if ((lines[+L[r[2]] - 1] || '').indexOf(r[1].split('\n')[0]) < 0) wrong++; } }
      return n === srcUrls && !wrong; })(), 'FWSPLIT: ' + srcUrls + ' moved scripts end with "//# sourceURL=/index.html?gcbL=x<hash>", and the page says on which index.html line each starts');
  /* patch FRESH6 (owner 12/23: "not reloading stuff that's already been loaded just new stuff"): a small change renames only the file it is in */
  { const o3 = fs.mkdtempSync(path.join(os.tmpdir(), 'gcb3-')), o4 = path.join(o3, 'out'); fs.mkdirSync(path.join(o3, 'tools')); for (const f of fs.readdirSync(path.join(repo, 'tools')).filter(f => /^(build_split|build_lean|lateboot)/.test(f))) fs.copyFileSync(path.join(repo, 'tools', f), path.join(o3, 'tools', f));
    fs.copyFileSync(path.join(repo, 'version.txt'), path.join(o3, 'version.txt')); const at = src.indexOf('<script id="gc-patch-', Math.floor(src.length * 0.3)), nl = src.indexOf('\n', src.indexOf('>', at)) + 1; fs.writeFileSync(path.join(o3, 'index.html'), src.slice(0, nl) + '/* a line more */\n\n\n' + src.slice(nl));
    execFileSync(process.execPath, [path.join(o3, 'tools/build_split.mjs'), '--out', o4]); const had = new Set(files), now = fs.readdirSync(path.join(o4, 'gcb')).filter(f => /^[0-9a-f]{20}\.js$/.test(f)), nu = now.filter(f => !had.has(f));
    ok(nu.length >= 1 && nu.length <= 2, 'three lines added in one script: ' + nu.length + ' of ' + now.length + ' files get a new name (was: every file after it)', nu.length); fs.rmSync(o3, { recursive: true, force: true }); }
  ok(LN.done.length === 3 && !LN.skipped.length, 'LOADLEAN: all three changes found exactly once (estHTML, sheetjs, reactfb)', LN);
  ok(LN.html.indexOf("var _estHTML=decodeURIComponent(escape(atob('") < 0 && LN.html.indexOf('_estHTML=decodeURIComponent(escape(atob(_estB64))') > 0, 'LOADLEAN: the builder screen is decoded on first use');
  ok(/var _p=\/\\\(###\\\) ###\\\\\?-####\/,__gcXL=null;function __gcXLload\(\)\{/.test(LN.html) && LN.html.indexOf('const Zc=()=>Promise.resolve().then(__gcXLload)') > 0, 'LOADLEAN: SheetJS is set up on its first ask; _p stays outside');
  { /* the moved SheetJS set-up runs on its own (an empty sandbox: it reads nothing else of the app) and reads back what it writes */
    const xa = LN.html.indexOf('var _p=/\\(###\\) ###'), xz = LN.html.indexOf(';return __gcXL=R5}') + ';return __gcXL=R5}'.length; let X = null, rows = null;
    try { const load = vm.runInContext('"use strict";' + LN.html.slice(xa, xz) + ';__gcXLload', vm.createContext({ Uint8Array, ArrayBuffer, Int32Array, Uint16Array, DataView, TextEncoder, TextDecoder, console, Date, Math, JSON, String, Number, Array, Object, RegExp, Error, Symbol, Map, parseInt, parseFloat, isNaN, isFinite }));
      X = load(); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet([{ Date: '2026-12-01', Title: 'Demo row' }]), 'Schedule');
      rows = X.utils.sheet_to_json(X.read(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })), { type: 'array' }).Sheets.Schedule, { header: 1 }); if (load() !== X) rows = 'second ask gave another copy'; } catch (e) { rows = String(e); }
    ok(JSON.stringify(rows) === '[["Date","Title"],["2026-12-01","Demo row"]]', 'LOADLEAN: SheetJS set up on first ask writes and reads an .xlsx (same copy on the next ask)', rows);
  }
  ok(LN.extra.length === 1 && files.includes(path.basename(LN.extra[0].name)) && LN.html.indexOf('if(!window.React||!window.ReactDOM)document.write(\'<script src="/' + LN.extra[0].name + '">') > 0 && LN.extra[0].body.indexOf('if(!window.React){ try{') > 0, 'LOADLEAN: the in-page React copy is a /gcb/ file, written only when the CDN copy is missing');
  ok(page.length < 500e3, 'the published page is small: ' + (page.length / 1e3).toFixed(0) + ' K chars (source ' + (src.length / 1e6).toFixed(1) + ' M)');
  ok(page.indexOf('var BUILD_ID = "' + ver + '"') >= 0 && (page.match(new RegExp(ver.replace(/\./g, '\\.'), 'g')) || []).length >= 3, 'the page itself names the build (= version.txt) in its 3 places');
  for (const id of ['gc-patch-bootwatch', 'gc-patch-lsguard', 'gc-patch-bootsafe', 'gc-patch-boot-cover', 'gc-patch-regfix-stalegate', 'gc-bw-late'])
    if (src.indexOf('id="' + id + '"') >= 0) ok(page.indexOf('id="' + id + '"') >= 0, 'the early guard ' + id + ' stays in the page itself');
  ok(page.indexOf('<script id="gc-gcb-loader">') < page.search(/<script src="\/gcb\/[0-9a-f]{20}\.js"/) && (() => { const g = /<script id="(gc-(patch-)?[a-z0-9-]+)">/.exec(page); return !!g && g[1] !== 'gc-gcb-loader' && /^gc-(patch-)?(phoneperf-early|fieldwatch|lsguard|bootwatch|fieldboot)/.test(g[1]); })(), 'the loader comes after the first early guard (the first script in the page) and before the first file');
  /* patch LATEBOOT ("run after first paint", OFF by default): the gate sits in the page at the start-up boundary, the hold in the loader */
  const gi0 = page.indexOf('<script id="gc-late-gate">'), loaderTxt = (/<script id="gc-gcb-loader">[\s\S]*?<\/script>\n/.exec(page) || [''])[0];
  ok(gi0 > 0 && page.indexOf('<script id="gc-late-gate">', gi0 + 1) < 0 && page.indexOf(fs.readFileSync(path.join(repo, 'tools/lateboot_gate.js'), 'utf8')) === gi0 + '<script id="gc-late-gate">\n'.length, 'LATEBOOT: the gate is in the page itself, once (tools/lateboot_gate.js as is)');
  { const after = page.slice(gi0).replace(/^<script id="gc-late-gate">[\s\S]*?<\/script>\n/, ''); const before = page.slice(0, gi0); const lastSrc = (before.match(/<script src="\/gcb\/([0-9a-f]{20})\.js"[^>]*><\/script>/g) || []).pop() || '';
    const prevMarkup = lastSrc ? JSON.parse(/^document\.write\(([\s\S]*)\);\n$/.exec(fs.readFileSync(path.join(o1, 'gcb', /([0-9a-f]{20})\.js/.exec(lastSrc)[1] + '.js'), 'utf8'))[1]) : '';
    const lastScript = prevMarkup.slice(prevMarkup.lastIndexOf('<script'));
    ok(/^<script src="\/gcb\//.test(after) && /^<script[^>]*>\s*\(function\(\)\{\s*const React = window\.__GC_CDN_REACT__ \|\| window\.React;/.test(lastScript) && before.trimEnd().endsWith(lastSrc), 'LATEBOOT: the boundary is right after the CDN-React app block, and no file spans it', { after: after.slice(0, 80), lastScript: lastScript.slice(0, 120) });
    ok(['gc-patch-bootwatch', 'gc-patch-lsguard', 'gc-patch-bootsafe', 'gc-patch-boot-cover', 'gc-patch-regfix-stalegate', 'gc-gcb-loader'].every(id => page.indexOf('id="' + id + '"') < 0 || page.indexOf('id="' + id + '"') < gi0) && page.indexOf('var BUILD_ID = "') < gi0, 'LATEBOOT: every early guard and the build id run before the boundary'); }
  ok(loaderTxt.indexOf('var W = window, on = false;') > 0 && loaderTxt.indexOf('__GC_LATE_DEFAULT__') < 0, 'LATEBOOT: OFF by default (the hold in the loader starts with on = false)');
  { const o3 = path.join(tmp, 'o3'), o4 = path.join(tmp, 'o4');
    const bo = (o, env) => { try { execFileSync('node', [path.join(repo, 'tools/build_split.mjs'), '--out', o], { cwd: repo, encoding: 'utf8', env: Object.assign({}, process.env, env), stdio: ['ignore', 'pipe', 'pipe'] }); return fs.readFileSync(path.join(o, 'index.html'), 'utf8'); } catch (e) { return ''; } finally { fs.rmSync(o, { recursive: true, force: true }); } };
    const p3 = bo(o3, { GC_LATE_DEFAULT: '1' }), p4 = bo(o4, { GC_LATE: '0' });   /* one at a time, each removed once read (disk) */
    ok(p3.indexOf('var W = window, on = true;') > 0 && p3.replace('var W = window, on = true;', 'var W = window, on = false;') === page, 'LATEBOOT: GC_LATE_DEFAULT=1 turns it on by default and changes nothing else');
    ok(p4 && p4.indexOf('gc-late-gate') < 0 && p4.indexOf('__gcLate') < 0, 'LATEBOOT: GC_LATE=0 builds without it'); }
  { /* the hold (in a bare window): OFF passes everything; ON holds the cloud and the functions, in order, until release; the page's own files and sign-in pass */
    const HOLDSRC = fs.readFileSync(path.join(repo, 'tools/lateboot_hold.js'), 'utf8');
    const mk = (def, ls) => { const sent = []; const W = { location: { origin: 'https://crm.test', href: 'https://crm.test/', search: '' }, localStorage: { getItem: k => (ls || {})[k] || null }, setTimeout: (f) => 0,
        fetch(u){ sent.push(String(typeof u === 'object' ? u.url : u)); return Promise.resolve({ ok: true, u }); } };
      W.window = W; vm.runInContext(HOLDSRC.replace('__GC_LATE_DEFAULT__', def), vm.createContext({ window: W, URL, Promise })); return { W, sent }; };
    const off = mk('false'); await off.W.fetch('https://x.supabase.co/rest/v1/gc_kv'); await off.W.fetch('/.netlify/functions/a');
    ok(off.W.__gcLate.on === false && off.W.__gcLate.ready === true && off.sent.length === 2, 'LATEBOOT hold OFF: requests go straight out');
    const on = mk('false', { gc_late: '1' }); const got = [];
    const ps = ['https://x.supabase.co/rest/v1/gc_kv?k=1', '/gcb/0123456789abcdef0123.js', '/.netlify/functions/upload', 'https://x.supabase.co/auth/v1/token', 'https://x.supabase.co/storage/v1/object/a'].map(u => on.W.fetch(u).then(() => got.push(u)));
    await new Promise(r => setImmediate(r));
    const early = on.sent.slice();
    on.W.__gcLate.release(); await Promise.all(ps);
    ok(on.W.__gcLate.on === true && JSON.stringify(early) === JSON.stringify(['/gcb/0123456789abcdef0123.js', 'https://x.supabase.co/auth/v1/token']) && JSON.stringify(on.sent.slice(2)) === JSON.stringify(['https://x.supabase.co/rest/v1/gc_kv?k=1', '/.netlify/functions/upload', 'https://x.supabase.co/storage/v1/object/a']) && on.W.__gcLate.held === 3,
      'LATEBOOT hold ON (gc_late = 1): own files and sign-in pass; the cloud, uploads and functions wait in memory and go once, in order, on release', { early, sent: on.sent });
    await on.W.fetch('/.netlify/functions/b'); ok(on.sent[on.sent.length - 1] === '/.netlify/functions/b', 'LATEBOOT hold: after release nothing waits');
    ok(!/setInterval|setTimeout\(/.test(HOLDSRC) && !/setInterval/.test(fs.readFileSync(path.join(repo, 'tools/lateboot_gate.js'), 'utf8')), 'LATEBOOT: no new timers (no setInterval; the only timeout is the 250 ms first-paint fallback)'); }
  const man = JSON.parse(fs.readFileSync(path.join(o1, 'gcb', 'build-' + ver + '.json'), 'utf8'));
  ok(man.build === ver && man.files.length === files.length && man.files.every(f => files.includes(path.basename(f))), 'gcb/build-<BUILD>.json lists this build\'s files');
  /* a split page is not split again; a wrong build id stops the build; no in-place write without --deploy */
  const w = path.join(tmp, 'w'); fs.mkdirSync(path.join(w, 'tools'), { recursive: true }); fs.copyFileSync(path.join(repo, 'tools/build_split.mjs'), path.join(w, 'tools/build_split.mjs')); for (const f of ['build_lean.mjs', 'lateboot_gate.js', 'lateboot_hold.js']) fs.copyFileSync(path.join(repo, 'tools', f), path.join(w, 'tools', f));
  for (const e of fs.readdirSync(repo)) if (/\.js$/.test(e) || e === 'vendor') fs.symlinkSync(path.join(repo, e), path.join(w, e));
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
  ok((src.match(/__GC_PATCH_LOADSPLIT__/g) || []).length === 1 && /W\.__gcbKept \? W\.__gcbKept\(live\)/.test(src), 'index.html: the LOADSPLIT page script once, FASTOPEN keeps a new build\'s files with its page');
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
