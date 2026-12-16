// tools/tests/lib/slice0/synchk.mjs — the index.html syntax check, in the repo (it replaces an old session's synchk.py):
// every inline classic <script> (no src, a JavaScript type) must parse. Usage: node synchk.mjs <index.html> → prints "scripts N bad M".
import fs from 'fs'; import vm from 'vm';
export function synchk(file){
  const html = fs.readFileSync(file, 'utf8'); const rx = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi; let m, n = 0; const bad = [];
  while ((m = rx.exec(html))) {
    const attrs = m[1] || ''; if (/\ssrc\s*=/i.test(attrs)) continue;
    const ty = (/\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || '';
    if (ty && !/^(text|application)\/(javascript|ecmascript)$/i.test(ty)) continue;   /* JSON, templates, modules, babel: not classic scripts */
    n++;
    try { new vm.Script(m[2], { filename: 'index.html@' + html.slice(0, m.index).split('\n').length }); }
    catch (e) { bad.push({ line: html.slice(0, m.index).split('\n').length, id: (/\sid\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || '', err: String(e.message).slice(0, 160) }); }
  }
  return { n, bad };
}
if (process.argv[1] && process.argv[1].endsWith('synchk.mjs')) {
  const r = synchk(process.argv[2] || 'index.html');
  r.bad.forEach(b => console.log('BAD line ' + b.line + (b.id ? ' #' + b.id : '') + ': ' + b.err));
  console.log('scripts ' + r.n + ' bad ' + r.bad.length); process.exit(r.bad.length ? 1 : 0);
}
