#!/usr/bin/env node
/* tools/build_split.mjs — patch LOADSPLIT (owner: "19 s desktop / 13 s phone load … that can't happen").
   The CRM page (index.html, ~33 MB, ~1,200 inline <script> blocks) is the SOURCE: every tools/patch_*.py keeps editing it and the
   tests keep reading it. At deploy time (netlify.toml [build] command) this script rewrites the PUBLISHED copy only:
     • each run of inline scripts that sit next to each other (only white space between them) leaves the page for a file
       /gcb/<content hash>.js (~150 KB – 1 MB each; ~160 files). The file hands that exact markup back to the HTML parser
       (document.write from a parser-blocking script, at the same place), so the scripts are parsed and run exactly as when they
       sat in the page: same order, parser-inserted, each its own classic script with its own microtask checkpoint, its own
       error, its id, its .text (SYNCCPU's owner(), the tax planner read them), document.currentScript = its own element;
     • the page itself shrinks from ~33 MB to ~0.25 MB (~0.1 MB on the wire). The files are named by their content: the page
       names the exact files it was built with, so a release can never mix old and new code, and a file that did not change
       keeps its name — it stays in the phone's / computer's cache (and the service worker's) across releases, so a warm open
       downloads ~0.1 MB instead of ~14 MB;
     • what stays in the page: everything that is not a plain inline script (HTML, CSS, external scripts, data blocks such as
       BOOTWATCH's text/plain one), the early guards (BOOTWATCH, LSGUARD/LSFULL, FIELDWATCH, BOOTSAFE, the boot cover, DEVMODE,
       FIELDBOOT, PHONEPERF early, the stale gate) and every script that names the build (var BUILD_ID … — FASTOPEN and the
       release check read it from the page; index.html BUILD_ID must equal version.txt or this stops the deploy);
     • /gcb/build-<BUILD>.json lists the files of this build (FASTOPEN keeps them with a newly saved page: patch_LOADSPLIT.py).
   A file that cannot be loaded: window.__gcbFail reloads once from the network (?nosw=1); otherwise BOOTSAFE says so.
   First the build's start-up changes are made (patch LOADLEAN, tools/build_lean.mjs; GC_LEAN=0 skips them): the builder screen and
   SheetJS are set up on first use, the in-page React copy becomes a /gcb/ file loaded only when the CDN copy is missing.
   Deterministic: the same index.html gives the same page and files. A page that is already split: "already split".
   Usage:  node tools/build_split.mjs --deploy        rewrite ./index.html in place, write ./gcb/   (the Netlify build only)
           node tools/build_split.mjs --out <dir>     write <dir>/index.html + <dir>/gcb/ and link every other repo file into
                                                      <dir> (to test the published copy with the offline harness)  */
import fs from 'fs'; import crypto from 'crypto'; import path from 'path'; import { fileURLToPath } from 'url'; import { lean, fileFor } from './build_lean.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outIx = args.indexOf('--out');
if (outIx < 0 && args.indexOf('--deploy') < 0) { console.error('usage: node tools/build_split.mjs --out <dir>   (or --deploy: rewrite ./index.html in place — the Netlify build only)'); process.exit(2); }
const OUT = outIx >= 0 ? path.resolve(args[outIx + 1]) : ROOT;
const SRC = path.join(ROOT, 'index.html');
const MIN = 150e3, MAX = 1e6;   /* a file is cut at a stable script boundary once it holds MIN chars; always by MAX */

/* early guards that must stay in the page (they watch the start-up and must run even when a file cannot be loaded) */
const KEEP_ID = /^gc-(patch-)?(phoneperf-early|lsguard|lsfull|bootwatch|bw-|bootsafe|boot-cover|devmode-early|fieldboot|fieldwatch|regfix-stalegate|gcb-loader|late-gate)/;

const html0 = fs.readFileSync(SRC, 'utf8');
if (/<script[^>]*\bsrc="\/gcb\//.test(html0)) { console.log('already split: ' + SRC); process.exit(0); }
const VER = fs.readFileSync(path.join(ROOT, 'version.txt'), 'utf8').trim();
const BUILD = (/var BUILD_ID = "([^"]{1,60})"/.exec(html0) || [])[1] || '';
if (!BUILD) { console.error('build_split: no var BUILD_ID in index.html'); process.exit(1); }
if (BUILD !== VER) { console.error('build_split: index.html BUILD_ID ' + BUILD + ' is not version.txt ' + VER); process.exit(1); }
/* 0 · patch LOADLEAN (tools/build_lean.mjs): start-up work the published page no longer does on every open */
const LEAN = process.env.GC_LEAN === '0' ? { html: html0, extra: [], done: [], skipped: ['all (GC_LEAN=0)'] } : lean(html0, fileFor);
const html = LEAN.html;

function attrs(s){
  const o = {}; const rx = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
  while ((m = rx.exec(s))) { const v = m[2] != null ? m[2] : m[3] != null ? m[3] : m[4] != null ? m[4] : ''; o[m[1].toLowerCase()] = v; }
  return o;
}
const isJs = a => !('src' in a) && (!('type' in a) || a.type.trim() === '' || /^(text|application)\/(x-)?(java|ecma)script$/i.test(a.type.trim()));
function fnv(s){ let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

/* 1 · the scripts, in page order (the browser's tokenizing: a script ends at the first </script>) */
const rx = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi; const blocks = []; let m;
while ((m = rx.exec(html))) {
  const a = attrs(m[1]); const text = m[2];
  const keep = !isJs(a) || KEEP_ID.test(a.id || '') || text.indexOf(BUILD) >= 0 || /BUILD_ID\s*=\s*"/.test(text) || !text.trim();
  blocks.push({ start: m.index, end: m.index + m[0].length, a, text, move: !keep });
}

/* 1b · patch LATEBOOT ("run after first paint", OFF unless a device turns it on — tools/lateboot_*.js): the start-up boundary is
   right after the CDN-React app block; everything after it can run after the first screen is drawn. Only when nothing that
   must stay in the page (the early guards, the build id) comes after it. GC_LATE=0 builds without it. */
const LATE_AT = (() => {
  if (process.env.GC_LATE === '0') return -1;
  const i = blocks.findIndex(b => b.move && /^\s*\(function\(\)\{\s*const React = window\.__GC_CDN_REACT__ \|\| window\.React;/.test(b.text));
  if (i < 0 || i + 1 >= blocks.length) return -1;
  if (blocks.slice(i + 1).some(b => !b.move && isJs(b.a) && b.text.trim())) return -1;
  return i + 1;
})();
const GATE = LATE_AT < 0 ? '' : '<script id="gc-late-gate">\n' + fs.readFileSync(path.join(ROOT, 'tools/lateboot_gate.js'), 'utf8') + '</script>\n';
const HOLD = LATE_AT < 0 ? '' : fs.readFileSync(path.join(ROOT, 'tools/lateboot_hold.js'), 'utf8').replace('__GC_LATE_DEFAULT__', process.env.GC_LATE_DEFAULT === '1' ? 'true' : 'false');

/* 2 · runs of movable scripts with only white space between them, cut into files at stable boundaries */
const pieces = []; let cur = null;
const close = () => { if (cur && cur.list.length) pieces.push(cur); cur = null; };
for (let bi = 0; bi < blocks.length; bi++) {
  const b = blocks[bi];
  if (bi === LATE_AT) close();   /* a file never spans the boundary */
  if (!b.move) { close(); continue; }
  if (cur && html.slice(cur.end, b.start).trim()) close();
  if (!cur) cur = { start: b.start, end: b.end, list: [], size: 0 };
  cur.list.push(b); cur.end = b.end; cur.size += b.text.length;
  if (cur.size >= MAX || (cur.size >= MIN && fnv((b.a.id || '') + b.text.slice(0, 256)) % 4 === 0)) close();
}
close();

/* 2b · patch FWSPLIT: code written in from a /gcb file has no file name in an error's stack ("<anonymous>:20:55"). Each moved
   script ends with a sourceURL naming the script by its content: "/index.html?gcbL=x<hash>"; the page's window.__gcbL says on which
   line of index.html (the source) that script starts — FIELDWATCH (fieldwatch.js) reads it back as index.html:<line + that line − 1>.
   patch FRESH6 (12/23): the line itself used to stand in the file. One line added near the top of index.html moved every number after it, so
   every release gave 156–179 of the 180 files a new name and every phone and computer downloaded the whole CRM again (9 MB on the wire). Found by its opening tag + first 300 chars in the source,
   in order; a script the LOADLEAN step rewrote (not in the source as is) gets none. */
{
  let cur0 = 0, line0 = 1, cnt = 0;
  for (const b of blocks) {
    if (!b.move) continue;
    const el = html.slice(b.start, b.end), ts = b.start + el.indexOf('>') + 1, te = b.start + el.lastIndexOf('</script');
    const p0 = html0.indexOf(html.slice(b.start, Math.min(te, ts + 300)), cur0);
    if (p0 < 0) continue;
    const tAt = p0 + (ts - b.start);
    for (let i = cur0; i < tAt; i++) if (html0.charCodeAt(i) === 10) line0++;
    cur0 = tAt; b.srcLine = line0; b.textEnd = te; cnt++;
  }
  blocks.srcUrls = cnt;
}
const SRCID = b => 'x' + ('0000000' + fnv(b.text + '|' + b.text.length).toString(16)).slice(-8), LINES = {};
for (const b of blocks) if (b.srcLine) { const i = SRCID(b); if (!(i in LINES)) LINES[i] = b.srcLine; }   /* the same script twice: its first line */
const SRCURL = b => '\n//# sourceURL=/index.html?gcbL=' + SRCID(b);
function markupOf(pc){ let o = '', at = pc.start; for (const b of pc.list) if (b.srcLine) { o += html.slice(at, b.textEnd) + SRCURL(b); at = b.textEnd; } return o + html.slice(at, pc.end); }

/* 3 · the files and the page */
const files = []; let out = '', at = 0;
const gateAt = LATE_AT < 0 ? -1 : blocks[LATE_AT].start; let gated = false;
for (const pc of pieces) {
  if (!gated && gateAt >= at && gateAt <= pc.start) { out += html.slice(at, gateAt) + GATE; at = gateAt; gated = true; }
  const { name, body } = fileFor(markupOf(pc));
  files.push({ name, body, n: pc.list.length });
  out += html.slice(at, pc.start) + '<script src="/' + name + '" onerror="__gcbFail(this)"></script>';
  at = pc.end;
}
if (!gated && gateAt >= at) { out += html.slice(at, gateAt) + GATE; at = gateAt; gated = true; }
out += html.slice(at);
for (const f of LEAN.extra) files.push({ name: f.name, body: f.body, n: 0 });   /* loaded only when needed; kept with the others */
/* 3b · patch OWNFILES (owner 12/29: "Needs to open faster than 9 seconds"): the page's own .js files beside it (~125 of them) carry no version, so the browser asked
   the server about every one at every opening (about a second, more on a phone). The published page names each by its content in /gcb/ like the rest: kept a
   year, kept by the service worker, fetched again only when changed. The file runs as it is (no document.write); "#name.js" keeps its own name readable and the
   last line names it in an error. Not: a file that is not there, one that asks for its own address, one with a query. GC_OWN=0 builds without it. */
let ownN = 0;
const firstAt = out.indexOf('<script src="/gcb/');   /* the loader stands before the first moved script, not before an own file */
if (firstAt >= 0) out = out.slice(0, firstAt) + '<!--gcb-loader-->' + out.slice(firstAt);
if (process.env.GC_OWN !== '0') out = out.replace(/(<script\b[^>]*?\bsrc=")(\/?[A-Za-z0-9_.\/-]+\.js)(")/g, (all, a, src, z) => {
  const rel = src.replace(/^\//, ''); if (/^gcb\//.test(rel) || rel.includes('..') || !fs.existsSync(path.join(ROOT, rel))) return all;
  let js = fs.readFileSync(path.join(ROOT, rel), 'utf8'); if (/currentScript/.test(js) || /^\s*</.test(js)) return all;
  if (!/\n\/\/# sourceURL=/.test(js)) js = js.replace(/\n\/\/# sourceMappingURL=[^\n]*\s*$/, '\n') + '\n//# sourceURL=/' + rel + '\n';
  const name = 'gcb/' + crypto.createHash('sha256').update(js).digest('hex').slice(0, 20) + '.js';
  if (!files.some(f => f.name === name)) files.push({ name, body: js, n: 0 }); ownN++;
  return a + '/' + name + '#' + rel + z;
});
const LOADER = '<script id="gc-gcb-loader">\n/* patch LOADSPLIT (tools/build_split.mjs): the page\'s inline scripts come from /gcb/<hash>.js files, which hand the same\n' +
  '   markup back to the parser in place. A file that cannot be loaded: one reload from the network, then BOOTSAFE. */\n' +
  '(function(){var W=window;W.__gcbBuild=' + JSON.stringify(BUILD) + ';W.__gcbFiles=' + JSON.stringify(files.map(f => '/' + f.name)) + ';W.__gcbL=' + JSON.stringify(LINES) + ';\n' +
  'W.__gcbFail=function(el){var u=(el&&el.src)||"";(W.__gcbFailed=W.__gcbFailed||[]).push(u);try{if(W.navigator.onLine!==false&&!W.sessionStorage.getItem("gc_gcb_retry")){W.sessionStorage.setItem("gc_gcb_retry",String(Date.now()));W.location.replace("/?nosw=1&gcb="+Date.now());}}catch(e){}};\n' +
  'W.addEventListener("load",function(){try{setTimeout(function(){try{W.sessionStorage.removeItem("gc_gcb_retry");}catch(e){}},30000);}catch(e){}});})();\n' + HOLD + '</script>\n';
if (firstAt >= 0) out = out.replace('<!--gcb-loader-->', () => LOADER);

/* 4 · write */
fs.mkdirSync(path.join(OUT, 'gcb'), { recursive: true });
if (OUT !== ROOT) {
  for (const e of fs.readdirSync(ROOT)) {
    if (e === 'index.html' || e === 'gcb' || e === '.git') continue;
    const dst = path.join(OUT, e); if (!fs.existsSync(dst)) fs.symlinkSync(path.join(ROOT, e), dst);
  }
}
const keepNames = new Set(files.map(f => path.basename(f.name)));
for (const f of files) { const p = path.join(OUT, f.name); if (!fs.existsSync(p)) fs.writeFileSync(p, f.body); }
fs.writeFileSync(path.join(OUT, 'gcb', 'build-' + BUILD + '.json'), JSON.stringify({ build: BUILD, files: files.map(f => '/' + f.name) }) + '\n');
for (const e of fs.readdirSync(path.join(OUT, 'gcb'))) if (/^[0-9a-f]{20}\.js$/.test(e) && !keepNames.has(e)) fs.unlinkSync(path.join(OUT, 'gcb', e));
fs.writeFileSync(path.join(OUT, 'index.html'), out);
const moved = pieces.reduce((a, p) => a + p.list.length, 0);
console.log('build_split: own files kept by content: ' + ownN);
console.log('build_split: lean ' + (LEAN.done.join(', ') || '-') + (LEAN.skipped.length ? '; skipped ' + LEAN.skipped.join(', ') : ''));
console.log('build_split: ' + BUILD + ': ' + moved + ' of ' + blocks.length + ' scripts moved into ' + files.length + ' files (' + blocks.srcUrls + ' with their index.html line); page ' + (html0.length / 1e6).toFixed(1) + ' → ' + (out.length / 1e6).toFixed(2) + ' MB');
