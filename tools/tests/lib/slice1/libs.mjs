// tools/tests/lib/slice1/libs.mjs — shared helpers for tests that used to read files from an old session folder.
//   libDir()      → a folder with node_modules/<pkg> for the pinned browser libraries the CRM loads from cdnjs
//                   (html2pdf.js 0.10.1, pdfjs-dist 3.11.174, mammoth 1.6.0, jspdf, jsdom, jsqr, jszip, pdf-lib).
//                   Uses GC_LIBS_DIR, else /opt/node22/lib/node_modules when it has them, else installs them once into
//                   <os.tmpdir()>/gc-test-libs from the npm registry (same bytes as the cdnjs files).
//   lib(rel)      → the absolute path of a file inside one of those packages, e.g. lib('html2pdf.js/dist/html2pdf.bundle.min.js').
//   oldLibs()     → a folder laid out like the old "scratchpad/libs" (<pkg>-<ver>/package/...) built from symlinks, for tests
//                   that join names onto it.
//   shotDir(name) → an output folder under os.tmpdir() for screenshots.
//   writeMirror(obj) → writes made-up seed data to a temp mirror.json and returns its path (never live data).
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';

export const PKGS = { 'html2pdf.js': '0.10.1', 'pdfjs-dist': '3.11.174', 'mammoth': '1.6.0', 'jspdf': '2.5.1', 'jsdom': '24.1.3', 'jsqr': '1.4.0', 'jszip': '3.10.1', 'pdf-lib': '1.17.1' };
const has = (dir, names) => names.every(n => fs.existsSync(path.join(dir, 'node_modules', n, 'package.json')) || fs.existsSync(path.join(dir, n, 'package.json')));

let _dir = null;
export function libDir(need = Object.keys(PKGS)) {
  if (_dir && has(_dir, need)) return _dir;
  if (process.env.GC_LIBS_DIR && has(process.env.GC_LIBS_DIR, need)) return (_dir = process.env.GC_LIBS_DIR);
  const tmp = path.join(os.tmpdir(), 'gc-test-libs');
  if (!has(tmp, need)) {
    fs.mkdirSync(tmp, { recursive: true });
    if (!fs.existsSync(path.join(tmp, 'package.json'))) fs.writeFileSync(path.join(tmp, 'package.json'), '{"name":"gc-test-libs","private":true}');
    execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', ...Object.entries(PKGS).map(([k, v]) => k + '@' + v)], { cwd: tmp, stdio: 'ignore', timeout: 300000 });
  }
  return (_dir = tmp);
}
export function lib(rel) {
  const name = rel.startsWith('@') ? rel.split('/').slice(0, 2).join('/') : rel.split('/')[0];
  const d = libDir([name]);
  const p = path.join(d, 'node_modules', rel);
  return fs.existsSync(p) ? p : path.join(d, rel);
}
/* old layout: <dir>/html2pdf.js-0.10.1/package/dist/…, pdfjs-dist-3.11.174/package/build/…, mammoth-1.6.0/package/…, jsz/package/… */
export function oldLibs() {
  const d = libDir(), out = path.join(os.tmpdir(), 'gc-test-libs-old');
  fs.mkdirSync(out, { recursive: true });
  const link = (name, pkg) => { const dst = path.join(out, name); fs.mkdirSync(dst, { recursive: true }); const l = path.join(dst, 'package'); if (!fs.existsSync(l)) { try { fs.symlinkSync(path.join(d, 'node_modules', pkg), l); } catch (e) { if (e.code !== 'EEXIST') throw e; } } };
  for (const [k, v] of Object.entries(PKGS)) link(k + '-' + v, k);
  link('jsz', 'jszip'); link('jspdf', 'jspdf'); link('m', 'mammoth'); link('p', 'pdfjs-dist'); link('qr', 'jsqr');
  return out;
}
export function shotDir(name) { const d = path.join(os.tmpdir(), 'gc-shots', name); fs.mkdirSync(d, { recursive: true }); return d; }
export function writeMirror(obj, name = 'mirror') { const p = path.join(os.tmpdir(), 'gc-seed-' + name + '-' + process.pid + '.json'); fs.writeFileSync(p, JSON.stringify(obj)); return p; }
