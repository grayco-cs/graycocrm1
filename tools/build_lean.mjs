/* tools/build_lean.mjs — patch LOADLEAN: start-up work the published page no longer does on every open (used by tools/build_split.mjs
   at deploy time; the source index.html is NOT changed — every tools/patch_*.py and test keeps its anchors).
   Each change is found by exact text that must be there exactly once; when it is not (a later patch changed that code) the change
   is skipped and named in the build log — the page then works exactly as before for that part. Deterministic.
     • estHTML  — the Estimate Builder's screen (625 KB of base64) was decoded (atob + UTF-8) on every open; now on the first
                  open of the builder (the one place that reads it), with the same result;
     • sheetjs  — SheetJS (the Excel reader / writer, ~435 KB inside the app bundle) was set up on every open; the app already
                  asks for it only through its loader (Zc() → a promise), which now sets it up on the first ask. The one name
                  the rest of the bundle reads from that code (_p, a phone-number pattern) stays defined outside, unchanged;
     • reactfb  — the copy of React / ReactDOM kept in the page for when the CDN copy does not arrive (142 KB, never run when
                  the CDN answers) moves to its own /gcb/ file, loaded only then (the service worker keeps it with the others).
   export lean(html, fileFor) → { html, extra: [{ name, body }], done: [...], skipped: [...] };  fileFor(markup) names a file. */
import crypto from 'crypto';

/* the /gcb/ file that hands `markup` back to the HTML parser in place (shared with build_split.mjs) */
export function fileFor(markup){
  const body = 'document.write(' + JSON.stringify(markup) + ');\n';
  return { name: 'gcb/' + crypto.createHash('sha256').update(body).digest('hex').slice(0, 20) + '.js', body };
}
const once = (h, s) => { const i = h.indexOf(s); return i >= 0 && h.indexOf(s, i + 1) < 0 ? i : -1; };

export function lean(html, ff = fileFor){
  const done = [], skipped = [], extra = [];
  /* estHTML */
  {
    const rx = /var _estHTML=decodeURIComponent\(escape\(atob\('([A-Za-z0-9+/=]+)'\)\)\);/g;
    const all = [...html.matchAll(rx)], USE = 'c.innerHTML=_estHTML;';
    if (all.length === 1 && once(html, USE) > all[0].index) {
      html = html.slice(0, all[0].index) + "var _estHTML=null,_estB64='" + all[0][1] + "';" + html.slice(all[0].index + all[0][0].length);
      html = html.replace(USE, 'c.innerHTML=(_estHTML||(_estHTML=decodeURIComponent(escape(atob(_estB64)))));');
      done.push('estHTML');
    } else skipped.push('estHTML');
  }
  /* sheetjs */
  {
    const A = '/*! xlsx.js (C) 2013-present SheetJS -- http://sheetjs.com */', Z = ',Zc=()=>Promise.resolve(R5)', R = 'const B5=vc.version,R5=Object.freeze(', P = '_p=/\\(###\\) ###\\\\?-####/';
    const a = once(html, A), z = once(html, Z), r = once(html, R), p = once(html, P);
    if (a > 0 && z > a && r > a && r < z && p > a && p < z && /[;}]$/.test(html.slice(a - 2, a)) && html.slice(a, z).indexOf('</script') < 0) {
      html = html.slice(0, a) + 'var _p=/\\(###\\) ###\\\\?-####/,__gcXL=null;function __gcXLload(){if(__gcXL)return __gcXL;' + html.slice(a, z) +
        ';return __gcXL=R5}const Zc=()=>Promise.resolve().then(__gcXLload)' + html.slice(z + Z.length);
      done.push('sheetjs');
    } else skipped.push('sheetjs');
  }
  /* reactfb */
  {
    const A = '<script>if(!window.React){ try{', B = '<script>if(!window.ReactDOM){ try{';
    const a = once(html, A), b = once(html, B), ea = a >= 0 ? html.indexOf('</script>', a) : -1, eb = b >= 0 ? html.indexOf('</script>', b) : -1;
    if (a >= 0 && b > a && ea > 0 && ea < b && !html.slice(ea + 9, b).trim() && eb > b) {
      const markup = html.slice(a, eb + 9), f = ff(markup);
      extra.push(f);
      html = html.slice(0, a) + '<script>/* patch LOADLEAN: React / ReactDOM from the page only when the CDN copy did not arrive */ if(!window.React||!window.ReactDOM)document.write(\'<script src="/' + f.name + '"><\\/script>\');</script>' + html.slice(eb + 9);
      done.push('reactfb');
    } else skipped.push('reactfb');
  }
  return { html, extra, done, skipped };
}
