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
var ENT = /&(?:#0*(?:9|10|13|58|6[5-9]|[78]\d|90|9[7-9]|1[01]\d|12[0-2])(?!\d)|#x0*(?:9|a|d|3a|[46][1-9a-f]|[57][0-9a])(?![0-9a-f])|colon|tab|newline)/i;
function hid(v){ if (!ENT.test(v)) return false; return JS.test(v.replace(/&(?:#(x?)([0-9a-f]{1,8});?|(colon|tab|newline);)/gi, function(m, x, n, w){ var c = w ? (/colon/i.test(w) ? 58 : 10) : parseInt(n, x ? 16 : 10); return c < 32 ? '' : c < 128 ? String.fromCharCode(c) : ' '; })); }
/* where a quote ends the text and a command follows that also ends itself: the place of the quote, or -1 */
var QT = /'(?:\s|\\+[ntr])*(?:[)\]}][\s)\]}]*;|[)\]}]*[-+*\/|&?^%,:<>=]+\s*[\w$.\[\]]+\s*(?:\((?!e?s\))|`))/g, DO = /`|=|[\w$\])]\s*\(/g, END = /(?:^|[^:])\/\/|\/\*|<!--/g, ENDQ = /[)`;}\]]\s*"/g;
function lastAt(re, v){ var m, i = -1; re.lastIndex = 0; while ((m = re.exec(v))) i = re.lastIndex; return i; }
function brk(v, from){
  var m, w = null, till = -1, tillq = -1; QT.lastIndex = from || 0;
  while ((m = QT.exec(v))) {
    var i = m.index; QT.lastIndex = i + 1;
    if (w === null) { w = v.replace(/\b(?:url|format|local)\(\s*'[^'()`]*'\s*\)/gi, function(x){ return x.replace(/[^]/g, 'x'); }); var q = w.lastIndexOf("'"), t = /[(\[{,;+\-*\/=|&?:!~<>^%]\s*$/.test(w.slice(Math.max(0, q - 40), q)) ? q : -1; var go = lastAt(DO, w); till = Math.min(go, Math.max(lastAt(END, w), t)); tillq = Math.min(go, lastAt(ENDQ, w)); }
    if (i >= till && i >= tillq) return -1; if (w.charAt(i) === "'" && (i < till || /^'(?:\s|\\+[ntr])*[)\]}]/.test(m[0]))) return i;
  }
  return -1;
}
function soft(v, q){
  v = v.replace(/<(?=\/?(?:script|iframe|object|embed)\b)/gi, '\u2039').replace(ONG, '$1\uA78A').replace(JSG, '$1\uA789'); if (hid(v)) v = v.replace(/&/g, '\uFF06');
  if (q) for (var i = brk(v, 0), n = 0; i >= 0 && n < 500; i = brk(v, i + 1), n++) v = v.slice(0, i) + '\u2019' + v.slice(i + 1);
  return v;
}
/* ══ end of the shared rule ══ */
/* is there code in it? */
var TAG = /<\/?(?:script|iframe|object|embed)\b/i;
function active(v){ return ON.test(v) || TAG.test(v) || JS.test(v) || hid(v) || brk(v, 0) >= 0; }
var DOC = /html|template|css|svg|^(?:js|script|code|src)$|(?:Script|Code)$/, OUT = /^(name|title|company|contact\w*|customer\w*|client\w*|address|city|street|subject|from\w*|sender\w*|vendor\w*|by|message|msg|text|body|note|notes|scope|comment|comments|detail|details|summary|description|said|reason|trade|trades|role|phone|email)$/i;
var LONG = /^(body|message|msg|text|notes?|scope|comments?|details?|summary|description|content)$/i;
function page(v){ return /^\s*<(!doctype|html|head|style|div|table|section|article|body|h\d|p|span|br|b|strong|ul|ol|center|font|meta|main|header|footer|link|title)\b|^\s*<(?:!--|\?xml)/i.test(v); }
/* one text by its name: as it is, or with the code taken out. A page or an e-mail body keeps its tags; other words are plain words. */
function word(k, v){
  if (v.length < 6) return v; if (/^\s*[\[{]/.test(v)) { try { JSON.parse(v); return pass(v); } catch (e) {} }   /* a list kept as text */
  var known = OUT.test(k), pg = page(v); if (!known && (DOC.test(k) || (pg && v.length > 1500))) return v;
  return !active(v) ? v : pg ? soft(v, !(v.length > 1500 && LONG.test(k))) : clean(v);
}
/* an answer's text: only the few texts with something that looks like code are opened, and only such a text is written again, in its own place;
   every other letter of the answer stays as it came */
var ONE = new RegExp(ONW + '$', 'i'), LOOK = [['<', TAG], ['&', ENT], ['j', JS], ['J', JS], ["'", QT]].map(function(x){ return [x[0], new RegExp(x[1].source, 'iy')]; });
function quote(t, i, s){ for (;;) { i = s > 0 ? t.indexOf('"', i) : t.lastIndexOf('"', i); if (i < 0) return -1; var n = i; while (n > 0 && t.charCodeAt(n - 1) === 92) n--; if ((i - n) % 2 === 0) return i; i += s; } }
function pass(t){
  var at = {}, L = []; if (typeof t !== 'string') return t;
  var hit = function(e){ var b = quote(t, e, 1), a = quote(t, e, -1); if (a < 0 || b < 0) return t.length; if (!at[a]) { at[a] = 1; L.push([a, b]); } return b; };
  /* jump from sign to sign (an "=", a "<", a "j", a quote …): a big list is looked through in a few thousandths of a second */
  for (var i = t.indexOf('='); i >= 0; i = t.indexOf('=', i + 1)) { var e = i - 1, c; for (;;) { c = t.charCodeAt(e); if (c < 33) e--; else if ((c === 110 || c === 116 || c === 114 || c === 102) && t.charCodeAt(e - 1) === 92) { e--; while (t.charCodeAt(e) === 92) e--; } else break; } if ((c | 32) > 96 && (c | 32) < 123 && ONE.test(t.slice(Math.max(0, e - 30), e + 1) + '=')) i = hit(i); }
  LOOK.forEach(function(x){ var re = x[1]; for (var i = t.indexOf(x[0]); i >= 0; i = t.indexOf(x[0], i + 1)) { re.lastIndex = i; if (re.test(t)) i = hit(re.lastIndex - 1); } });
  if (!L.length) return t; L.sort(function(x, y){ return x[0] - y[0]; }); var out = [], p = 0;
  L.forEach(function(x){ if (/^\s*:/.test(t.slice(x[1] + 1, x[1] + 9))) return; var k = '', q = x[0] - 1, v; while (t.charCodeAt(q) === 32) q--; if (t.charAt(q) === ':') { while (t.charCodeAt(--q) === 32); k = t.slice(t.lastIndexOf('"', q - 1) + 1, q); }
    try { v = JSON.parse(t.slice(x[0], x[1] + 1)); } catch (e) { return; }
    var w = word(k, v); if (w !== v) { out.push(t.slice(p, x[0]), JSON.stringify(w)); p = x[1] + 1; } });
  if (!out.length) return t; out.push(t.slice(p)); return out.join('');
}
W._gcSafeIn = { clean: clean, pass: pass, active: active };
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
