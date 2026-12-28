<script id="gc-patch-doorguard">
/* __GC_PATCH_DOORGUARD__ — words that come from outside GrayCo (a website form, an e-mail, a text, a sub's sign-up) are only ever words in the CRM.
   First in the page, so every answer from the cloud passes here before a screen draws it:
     • a name, a message, a note … that carries an active tag, an "on…=", a "javascript:" or a button's command gets the shared clean() rule (the same
       lines as netlify/functions/_lib/doorguard.js, word for word). Only that one text is written again, in its place: every other letter of the answer,
       the other rows, measurements, quotes, saved pages and e-mail bodies stay as they came (tools/tests/test_DOORWORDS_fn.mjs).
     • _gcEsc(v): text for a screen.  _gcPlain(html): the words of an e-mail, read without opening its pictures or scripts.
     • the PDF reader never builds code from a PDF's own fonts. */
(function(W){
if (W._gcSafeIn) return;
/* ══ the shared rule: _lib/doorguard.js has these lines word for word ══ */
function clean(v){
  v = String(v).replace(/<(?=[a-z!\/?])(?![a-z0-9._%+-]+@[a-z0-9.-]+>)/gi, '\u2039'); return soft(v, 1);
}
/* the code only: an "on…=" in a tag, a "javascript:", and a quote that ends a button's text and goes on with a command. A measurement (12'); a quoted
   'word'); a style's url('a.png'); and words such as only, onsite, once stay letter for letter. */
var WS = '(?:\\s|\\\\+[ntrf])*', ONW = '(?:^|[^?&\\w-]|\\\\[ntrf])on(?!(?:ly|ce|to|es?|line|set|site|going|wards?|board|ions?|yx|shore|stage|us|sale|hand|call|demand|street|screen|top)\\b)[a-z]{3,24}' + WS + '=';
var ON = new RegExp(ONW, 'i'), ONG = new RegExp('(' + ONW.slice(0, -1) + ')=', 'gi'), JSW = 'javascript'.replace(/[a-z](?=[a-z])/g, '$&' + WS) + WS, JS = new RegExp(JSW + ':', 'i'), JSG = new RegExp('(' + JSW + '):', 'gi');
/* signs written as a code (&#39; &lpar;): a button's command reads them as the sign itself */
var SGN = { colon: ':', tab: '\t', newline: '\n', apos: "'", lpar: '(', rpar: ')', grave: '`', lsqb: '[', lbrack: '[', rsqb: ']', rbrack: ']', lcub: '{', lbrace: '{', rcub: '}', rbrace: '}', equals: '=', plus: '+', sol: '/', semi: ';', comma: ',', ast: '*', midast: '*', period: '.', excl: '!', verbar: '|', vert: '|', quest: '?', percnt: '%', lowbar: '_', dollar: '$' }, SN = Object.keys(SGN).join('|');
var ENT = new RegExp('&(?:#0*(?:9|10|13|39|4\\d|58|59|6[15-9]|[789]\\d|1[01]\\d|12[0-5])(?!\\d)|#x0*(?:9|a|d|2[789a-f]|3[abd]|[4-7][0-9a-f])(?![0-9a-f])|(?:' + SN + ');)', 'i'), ENTG = new RegExp('&(?:#(x?)([0-9a-f]{1,8});?|(' + SN + ');)', 'gi');
function read(v){ return v.replace(ENTG, function(m, x, n, w){ if (w) return /^(tab|newline)$/i.test(w) ? '' : SGN[w.toLowerCase()]; var c = parseInt(n, x ? 16 : 10); return c < 32 ? '' : c < 128 ? String.fromCharCode(c) : ' '; }); }
/* 0 = nothing hidden in such codes, 1 = an address that runs, 2 = the end of a button's text */
function hid(v){ if (!ENT.test(v)) return 0; var d = read(v); return JS.test(d) ? 1 : brk(d, 0) >= 0 && brk(d, 0) !== brk(v, 0) ? 2 : 0; }
/* where a quote ends the text and a command follows that also ends itself: the place of the quote, or -1 */
var QT = /'(?:\s|\\+[ntr])*(?:[)\]}][\s)\]}]*;|[)\]}]*(?:[-+*\/|&?^%,:<>=]+|in(?:stanceof)?\b)[\s(!~]*(?:[\w$.\[\],]+[\s)]*(?:\((?!e?s\))|`|=(?!=))|[\w$.]*(?:\[[^\[\]]{0,99}\])+[\s)]*\()|\/\*)/g, DO = /`|=|[\w$\])]\s*\(/g, END = /(?:^|[^:])\/\/|\/\*|<!--/g, ENDQ = /[)`;}\]]\s*"/g;
function lastAt(re, v){ var m, i = -1; re.lastIndex = 0; while ((m = re.exec(v))) i = re.lastIndex; return i; }
function brk(v, from){
  var m, w = null, till = -1, tillq = -1; QT.lastIndex = from || 0;
  while ((m = QT.exec(v))) {
    var i = m.index; QT.lastIndex = i + 1;
    if (w === null) { w = v.replace(/\b(?:url|format|local)\(\s*'[^'()`]*'\s*\)/gi, function(x){ return x.replace(/[^]/g, 'x'); }); var q = w.lastIndexOf("'"), t = /(?:[(\[{,;+\-*\/=|&?:!~<>^%]|\bin(?:stanceof)?)\s*$/.test(w.slice(Math.max(0, q - 40), q)) ? q : -1; var go = lastAt(DO, w); till = Math.min(go, Math.max(lastAt(END, w), t)); tillq = Math.min(go, lastAt(ENDQ, w)); }
    if (i >= till && i >= tillq) return -1; if (w.charAt(i) === "'" && (i < till || /^'(?:\s|\\+[ntr])*[)\]}]/.test(m[0]))) return i;
  }
  return -1;
}
/* q: 1 = quotes too, 2 = quotes, but not the ones written as a code (the words of an e-mail page), 0 = leave the quotes */
function soft(v, q){
  v = v.replace(/<(?=\/?(?:script|iframe|object|embed)\b)/gi, '\u2039').replace(ONG, '$1\uA78A').replace(JSG, '$1\uA789'); var h = hid(v);
  if (h > 1 && q === 1) { v = v.replace(/&(?:#0*39(?!\d);?|#x0*27(?![0-9a-f]);?|apos;)/gi, '\u2019'); h = hid(v); if (h > 1) v = v.replace(ENTG, function(m){ return '\uFF06' + m.slice(1); }); }
  if (h === 1) v = v.replace(/&/g, '\uFF06');
  if (q) for (var i = brk(v, 0), n = 0; i >= 0 && n < 500; i = brk(v, i + 1), n++) v = v.slice(0, i) + '\u2019' + v.slice(i + 1);
  return v;
}
/* ══ end of the shared rule ══ */
/* is there code in it? */
var TAG = /<\/?(?:script|iframe|object|embed|base|form|meta\b[^>]{0,200}refresh)\b/i;
function active(v){ return ON.test(v) || TAG.test(v) || JS.test(v) || hid(v) || brk(v, 0) >= 0; }
var DOC = /html|template|css|svg|^(?:js|script|code|src)$|(?:Script|Code)$/, OUT = /^(name|title|company|contact\w*|customer\w*|client\w*|address|city|street|subject|from\w*|sender\w*|vendor\w*|by|message|msg|text|body|note|notes|scope|comment|comments|detail|details|summary|description|said|reason|trade|trades|role|phone|email)$/i;
var LONG = /^(body|message|msg|text|notes?|scope|comments?|details?|summary|description|content)$/i;
function page(v){ return /^\s*<(!doctype|html|head|style|div|table|section|article|body|h\d|p|span|br|b|strong|ul|ol|center|font|meta|main|header|footer|link|title)\b|^\s*<(?:!--|\?xml)/i.test(v); }
/* one text by its name: as it is, or with the code taken out. A page or an e-mail body keeps its tags; other words are plain words. */
function word(k, v){
  if (v.length < 6) return v; if (/^\s*[\[{]/.test(v)) { try { JSON.parse(v); return pass(v); } catch (e) {} }   /* a list kept as text */
  var known = OUT.test(k), pg = page(v); if (!known && (DOC.test(k) || (pg && v.length > 1500))) return v;
  return !active(v) ? v : pg ? soft(v.replace(/<(?=base\b|meta\b[^>]{0,200}refresh)/gi, '\u2039'), !LONG.test(k) ? 1 : v.length > 1500 ? 0 : 2) : clean(v);
}
/* an apostrophe written as a code is in most e-mails (it&#39;s): worth a look only when a sign follows it, not a letter */
var WSR = WS.replace('[ntrf]', '(?:[ntrf]|u00[01][0-9a-f])'), AND = new RegExp('&(?:#0*39(?!\\d);?|#x0*27(?![0-9a-f]);?|apos;)' + WSR + '(?:[^\\w\\s\\\\]|in(?:stanceof)?\\b)|' + ENT.source.replace('|39|', '|').replace('2[789a-f]', '2[89a-f]').replace('apos|', ''), 'i');
/* an answer's text: only the few texts with something that looks like code are opened, and only such a text is written again, in its own place;
   every other letter of the answer stays as it came */
var ONE = new RegExp(ONW + '$', 'i'), LOOK = [['<', TAG], ['&', AND], ['j', JS], ['J', JS], ["'", QT]].map(function(x){ return [x[0], new RegExp(x[0] === "'" ? x[1].source.replace(/\[\\s((?:\\.|[^\]\\])+)\]\*/g, '(?:[\\s$1]|\\\\+(?:[ntrf]|u00[01][0-9a-f]))*').replace(/\(\?:\\s\|\\\\\+\[ntr\]\)\*|\\s\*/g, WSR) : x[1].source, 'iy')]; });   /* a line break is two letters in an answer */
/* a quote is only worth opening its text for when that text can also end what follows: a comment sign, a closing sign and a ", or a sign and a quote
   (what brk() asks for). A plain measurement note, north (10'); east (12'); is passed by without being opened. */
var NEED = /\/\/|\/\*|<!--|\\[u\/]|[)`;}\]](?:\s|\\+[ntrf])*\\*"|(?:[(\[{,;+\-*\/=|&?:!~<>^%]|\bin(?:stanceof)?)(?:\s|\\+[ntrf])*(?:'|&(?:#|apos))/;
function quote(t, i, s){ for (;;) { i = s > 0 ? t.indexOf('"', i) : t.lastIndexOf('"', i); if (i < 0) return -1; var n = i; while (n > 0 && t.charCodeAt(n - 1) === 92) n--; if ((i - n) % 2 === 0) return i; i += s; } }
function pass(t){
  var at = {}, L = []; if (typeof t !== 'string') return t;
  var hit = function(e){ var b = quote(t, e, 1), a = quote(t, e, -1); if (a < 0 || b < 0) return t.length; if (!at[a]) { at[a] = 1; L.push([a, b]); } return b; };
  /* jump from sign to sign (an "=", a "<", a "j", a quote …): a big list is looked through in a few thousandths of a second */
  for (var i = t.indexOf('='); i >= 0; i = t.indexOf('=', i + 1)) { var e = i - 1, c; for (;;) { c = t.charCodeAt(e); if (c < 33) e--; else if ((c === 110 || c === 116 || c === 114 || c === 102) && t.charCodeAt(e - 1) === 92) { e--; while (t.charCodeAt(e) === 92) e--; } else break; } if ((c | 32) > 96 && (c | 32) < 123 && ONE.test(t.slice(Math.max(0, e - 30), e + 1) + '=')) i = hit(i); }
  LOOK.forEach(function(x){ var re = x[1]; for (var i = t.indexOf(x[0]); i >= 0; i = t.indexOf(x[0], i + 1)) { if (x[0] === '&' && t.charCodeAt(i + 4) === 59 && t.charCodeAt(i + 2) === 51 && t.charCodeAt(i + 5) > 105 && t.charCodeAt(i + 5) < 123) continue;   /* it&#39;s */
    re.lastIndex = i; if (!re.test(t)) continue; var e = re.lastIndex - 1;
    if (x[0] === "'") { var b = quote(t, e, 1), a = quote(t, e, -1); if (a < 0 || b < 0) return; if (!NEED.test(t.slice(a + 1, b))) { i = b; continue; } } i = hit(e); } });
  if (!L.length) return t; L.sort(function(x, y){ return x[0] - y[0]; }); var out = [], p = 0;
  L.forEach(function(x){ if (/^\s*:/.test(t.slice(x[1] + 1, x[1] + 9))) return; var k = '', q = x[0] - 1, v; while (t.charCodeAt(q) === 32) q--; if (t.charAt(q) === ':') { while (t.charCodeAt(--q) === 32); k = t.slice(t.lastIndexOf('"', q - 1) + 1, q); }
    try { v = JSON.parse(t.slice(x[0], x[1] + 1)); } catch (e) { return; }
    var w = word(k, v); if (w !== v) { out.push(t.slice(p, x[0]), JSON.stringify(w)); p = x[1] + 1; } });
  if (!out.length) return t; out.push(t.slice(p)); return out.join('');
}
/* the lists this computer kept from before this rule was here do not come through an answer: they are looked through once, before anything else can read
   them (this script opens the browser's database first, so every other reader waits its turn), and only a list with such a text in it is written again.
   Once more on a later day, for a window that was still open with the page before. Nothing is removed and no time stamp is touched. */
var SKIP = /^data:(?:image\/(?!svg)|application\/pdf|audio|video)[^,]{0,80}base64,/;
function kept(v, k){   /* the same value back = nothing to change */
  if (typeof v === 'string') return v.length < 6 || !/[=<&':]/.test(v) || (SKIP.test(v.slice(0, 120)) && v.indexOf('<') < 0 && v.indexOf('"') < 0 && v.indexOf("'") < 0) ? v : word(k, v);
  if (!v || typeof v !== 'object') return v; var p = Object.getPrototypeOf(v), i, n, w;
  if (Array.isArray(v)) { for (i = 0; i < v.length; i++) { w = kept(v[i], ''); if (w !== v[i]) { if (!n) n = v.slice(); n[i] = w; } } return n || v; }
  if (p !== Object.prototype && p !== null) return v; for (i in v) { w = kept(v[i], i); if (w !== v[i]) { if (!n) n = Object.assign({}, v); n[i] = w; } } return n || v;
}
(function(){
  var KEY = 'gc_doorguard_kept', day = new Date().toISOString().slice(0, 10), was = '', LS; try { LS = W.localStorage; was = LS.getItem(KEY) || ''; } catch (e) { return; }
  if (/^2/.test(was) || was === '1 ' + day || !W.indexedDB || !W.IDBCursor) return; var up = W.IDBCursor.prototype.update, left = 3, fine = true;
  var end = function(good){ if (!good) fine = false; if (--left || !fine) return; try { LS.setItem(KEY, (was ? '2 ' : '1 ') + day); } catch (e) {} };
  /* the small storage and its overflow hold safety copies the CRM puts lists back from */
  try { Object.keys(LS).forEach(function(k){ var v = LS.getItem(k), w = v && v.length > 40 ? kept(v, k) : v; if (w !== v) LS.setItem(k, w); }); } catch (e) { fine = false; }
  [['grayco_crm', 'kv'], ['gc_lsside', 'kv'], ['gc_lsfull', 'held']].forEach(function(d){ var none = false, said = false, once = function(g){ if (!said) { said = true; end(g); } };
    try { var q = W.indexedDB.open(d[0]);
      q.onupgradeneeded = function(){ none = true; try { q.transaction.abort(); } catch (e) {} };   /* not there: nothing kept, and it is not ours to create */
      q.onerror = function(e){ try { e.preventDefault(); } catch (x) {} once(none); };
      q.onsuccess = function(){ var db = q.result, t; db.onversionchange = function(){ db.close(); };
        try { t = db.transaction(d[1], 'readwrite'); } catch (e) { db.close(); once(true); return; }
        t.oncomplete = function(){ db.close(); once(true); }; t.onabort = function(){ db.close(); once(false); };
        t.objectStore(d[1]).openCursor().onsuccess = function(e){ var c = e.target.result; if (!c) return; try { var w = kept(c.value, String(c.key)); if (w !== c.value) up.call(c, w); } catch (x) {} c.continue(); }; };
    } catch (e) { once(false); } });
})();
W._gcSafeIn = { clean: clean, pass: pass, active: active, kept: kept };
W._gcEsc = function(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
W._gcPlain = function(h){ h = String(h == null ? '' : h).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''); try { return new DOMParser().parseFromString(h, 'text/html').body.textContent || ''; } catch (e) { return h.replace(/<[^>]*>/g, ' '); } };
var RP = W.Response && W.Response.prototype; if (RP && RP.json && RP.text) {
  var text0 = RP.text, json0 = RP.json;
  RP.json = function(){ var r = this, u = ''; try { u = String(r.url || ''); } catch (e) {}
    if (u && !/\/rest\/v1\/|\/\.netlify\/functions\/|^blob:|^data:/.test(u)) return json0.call(r);
    return text0.call(r).then(function(t){ return JSON.parse(pass(t)); }); };
  RP.text = function(){ var r = this, u = '', ct = ''; try { u = String(r.url || ''); ct = r.headers && r.headers.get('content-type') || ''; } catch (e) {}
    var p = text0.call(r); if ((u && !/\/rest\/v1\/|\/\.netlify\/functions\//.test(u)) || !/json/i.test(ct)) return p;   /* no address: a copy kept on this device */
    return p.then(pass); };
}
/* a change that comes by itself while the page is open (the live line to the cloud) passes the same rule */
try { var MP = W.MessageEvent && W.MessageEvent.prototype, MD = MP && Object.getOwnPropertyDescriptor(MP, 'data'), LE = null, LV = null; if (MD && MD.get && MD.configurable) Object.defineProperty(MP, 'data', { configurable: true, enumerable: MD.enumerable, get: function(){
  var d = MD.get.call(this); if (typeof d !== 'string' || d.length < 40 || d.indexOf('postgres_changes') < 0) return d; if (LE === this) return LV;
  var v = pass(d); LE = this; LV = v; return v; } }); } catch (e) {}
/* the PDF reader */
function reader(L){ if (!L || L.__gcNoEval || typeof L.getDocument !== 'function') return L; var g = L.getDocument;
  try { return Object.create(L, { __gcNoEval: { value: true }, getDocument: { enumerable: true, writable: true, configurable: true, value: function(src){
    var o = typeof src === 'string' || (W.URL && src instanceof URL) ? { url: src } : (src instanceof ArrayBuffer || ArrayBuffer.isView(src)) ? { data: src } : src;
    if (o && typeof o === 'object' && typeof o.getDocument === 'undefined') { try { o = Object.assign({}, o, { isEvalSupported: false }); } catch (e) {} } return g.call(L, o); } } }); } catch (e) { return L; } }
var PDF = W.pdfjsLib ? reader(W.pdfjsLib) : undefined;
try { Object.defineProperty(W, 'pdfjsLib', { configurable: true, enumerable: true, get: function(){ return PDF; }, set: function(v){ PDF = reader(v); } }); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
</script>
