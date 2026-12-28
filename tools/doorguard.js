<script id="gc-patch-doorguard">
/* __GC_PATCH_DOORGUARD__ — words that come from outside GrayCo (a website form, an e-mail, a text, a sub's sign-up) are only ever words in the CRM.
   First in the page, so every answer from the cloud passes here before a screen draws it:
     • an answer that carries an active tag, an "on…=" or a "javascript:" in a name, a message, a note … gets the shared clean() rule (the same lines
       as netlify/functions/_lib/doorguard.js, word for word) in those fields. Saved pages and e-mail bodies (html fields) are not changed. Any other
       answer is handed over as it is (one quick look at its text).
     • _gcEsc(v): text for a screen.  _gcPlain(html): the words of an e-mail, read without opening its pictures or scripts.
     • the PDF reader never builds code from a PDF's own fonts. */
(function(W){
if (W._gcSafeIn) return;
/* ══ the shared rule: _lib/doorguard.js has these lines word for word ══ */
function clean(v){
  return String(v).replace(/<(?=[a-z!\/?])(?![a-z0-9._%+-]+@[a-z0-9.-]+>)/gi, '\u2039').replace(/\b(on[a-z]{3,20})(\s*)=/gi, '$1$2\uA78A').replace(/\b(java|vb)script(\s*):/gi, '$1script$2\uA789').replace(/'(\s*\)\s*[;,+])/g, '\u2019$1');
}
/* ══ end of the shared rule ══ */
var ACT = /\bon(?:error|load\w*|click|dblclick|mouse\w+|focus\w*|blur|pointer\w+|touch\w+|animation\w+|transition\w+|toggle|begin|end|repeat|key\w+|input|change|wheel|scroll\w*|auxclick|contextmenu|cut|copy|paste|drag\w*|drop|play\w*|canplay\w*|resize|submit|reset|select|search|invalid|before\w+|after\w+|hashchange|pageshow|message)\s*=|<(?:script|iframe)|\b(?:java|vb)script\s*:|'\s*\)\s*;/i;
var DOC = /html|template|css|script|svg|source|code/i, OUT = /^(name|title|company|contact\w*|customer\w*|client\w*|address|city|street|subject|from\w*|sender\w*|vendor\w*|by|message|msg|text|body|note|notes|scope|comment|comments|detail|details|summary|description|said|reason|trade|trades|role|phone|email)$/i;
function doc(v){ return v.length > 1500 && /^\s*<(!doctype|html|head|style|div|table|section|article|body|h\d|p)\b/i.test(v); }
function walk(o, d){
  if (!o || typeof o !== 'object' || d > 14) return o;
  Object.keys(o).forEach(function(k){ var v = o[k];
    if (typeof v === 'string') { if (!v || !ACT.test(v)) return;
      if (/^\s*[\[{]/.test(v) && v.length > 1) { try { var j = JSON.parse(v); if (j && typeof j === 'object') { o[k] = JSON.stringify(walk(j, d + 1)); return; } } catch (e) {} }   /* a list kept as text */
      if (DOC.test(k) || (!OUT.test(k) && doc(v))) return; o[k] = clean(v); }
    else if (v && typeof v === 'object') walk(v, d + 1); });
  return o;
}
function safe(txt){ return ACT.test(txt); }
W._gcSafeIn = { clean: clean, walk: walk, active: safe };
W._gcEsc = function(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
W._gcPlain = function(h){ h = String(h == null ? '' : h).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''); try { return new DOMParser().parseFromString(h, 'text/html').body.textContent || ''; } catch (e) { return h.replace(/<[^>]*>/g, ' '); } };
var RP = W.Response && W.Response.prototype; if (RP && RP.json && RP.text) {
  var text0 = RP.text, json0 = RP.json;
  RP.json = function(){ var r = this, u = ''; try { u = String(r.url || ''); } catch (e) {}
    if (u && !/\/rest\/v1\/|\/\.netlify\/functions\/|^blob:|^data:/.test(u)) return json0.call(r);
    return text0.call(r).then(function(t){ var j = JSON.parse(t); return safe(t) ? walk({ x: j }, 0).x : j; }); };
  RP.text = function(){ var r = this, u = '', ct = ''; try { u = String(r.url || ''); ct = r.headers && r.headers.get('content-type') || ''; } catch (e) {}
    var p = text0.call(r); if (!/\/rest\/v1\/|\/\.netlify\/functions\//.test(u) || !/json/i.test(ct)) return p;
    return p.then(function(t){ if (!safe(t)) return t; try { return JSON.stringify(walk({ x: JSON.parse(t) }, 0).x); } catch (e) { return t; } }); };
}
/* a change that comes by itself while the page is open (the live line to the cloud) passes the same rule */
try { var MP = W.MessageEvent && W.MessageEvent.prototype, MD = MP && Object.getOwnPropertyDescriptor(MP, 'data'), LE = null, LV = null; if (MD && MD.get && MD.configurable) Object.defineProperty(MP, 'data', { configurable: true, enumerable: MD.enumerable, get: function(){
  var d = MD.get.call(this); if (typeof d !== 'string' || d.length < 40 || d.indexOf('postgres_changes') < 0) return d; if (LE === this) return LV;
  var v = d; if (safe(d)) { try { v = JSON.stringify(walk({ x: JSON.parse(d) }, 0).x); } catch (e) {} } LE = this; LV = v; return v; } }); } catch (e) {}
/* the PDF reader */
function reader(L){ if (!L || L.__gcNoEval || typeof L.getDocument !== 'function') return L; var g = L.getDocument;
  try { return Object.create(L, { __gcNoEval: { value: true }, getDocument: { enumerable: true, writable: true, configurable: true, value: function(src){
    var o = typeof src === 'string' || (W.URL && src instanceof URL) ? { url: src } : (src instanceof ArrayBuffer || ArrayBuffer.isView(src)) ? { data: src } : src;
    if (o && typeof o === 'object' && typeof o.getDocument === 'undefined') { try { o = Object.assign({}, o, { isEvalSupported: false }); } catch (e) {} } return g.call(L, o); } } }); } catch (e) { return L; } }
var PDF = W.pdfjsLib ? reader(W.pdfjsLib) : undefined;
try { Object.defineProperty(W, 'pdfjsLib', { configurable: true, enumerable: true, get: function(){ return PDF; }, set: function(v){ PDF = reader(v); } }); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
</script>
