/* patch ESTKEEP (owner 12/23: "this is when we are editing it on the word doc … it shouldn't lose the image"): window._gcWordFile(html, name) —
   a Word file with its pictures INSIDE it (the web-archive form Word opens as a normal document). Word cannot show the page's own data: / SVG
   pictures, so each one is drawn as a PNG and packed in. The two QR cards become a small table (Word has no side-by-side boxes). */
(function(){
'use strict';
var W = window, D = document;
function b64(str){ var u = new TextEncoder().encode(str), o = ''; for (var i = 0; i < u.length; i += 32768) o += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(o); }
function wrap76(x){ return x.replace(/.{76}/g, '$&\r\n'); }
function png(src, w){ return new Promise(function(res){
  var im = new Image(), t = setTimeout(function(){ res(null); }, 6000); im.crossOrigin = 'anonymous';
  im.onerror = function(){ clearTimeout(t); res(null); };
  im.onload = function(){ clearTimeout(t); try { var nw = im.naturalWidth || w || 300, nh = im.naturalHeight || nw, k = Math.min(3, Math.max(1, 900 / nw)); if (nw * k > 1400) k = 1400 / nw; var c = D.createElement('canvas'); c.width = Math.round(nw * k); c.height = Math.round(nh * k); var x = c.getContext('2d'); x.imageSmoothingEnabled = !/^data:image\/svg/.test(src); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); res({ d: c.toDataURL('image/png').split(',')[1], w: nw, h: nh }); } catch (e) { res(null); } };
  im.src = src; }); }
function make(html){
  var d = new DOMParser().parseFromString(String(html || ''), 'text/html');
  Array.prototype.forEach.call(d.querySelectorAll('script, .gc-toolbar, #gc-pv-css'), function(x){ x.remove(); });
  Array.prototype.forEach.call(d.querySelectorAll('[data-pv-e]'), function(x){ x.removeAttribute('data-pv-e'); x.removeAttribute('contenteditable'); x.removeAttribute('data-pv-ph'); });
  Array.prototype.forEach.call(d.querySelectorAll('.gc-tplstrip'), function(st){
    var t = d.createElement('table'), tr = d.createElement('tr'); t.setAttribute('cellpadding', '4'); t.setAttribute('data-gc-word-qr', '1');
    Array.prototype.forEach.call(st.querySelectorAll('[data-gc-qr-cell]'), function(c){ var a = d.createElement('td'), b = d.createElement('td'), im = c.querySelector('img'); a.setAttribute('valign', 'middle'); b.setAttribute('valign', 'middle'); b.setAttribute('width', '200'); if (im) a.appendChild(im); while (c.firstChild) b.appendChild(c.firstChild); tr.appendChild(a); tr.appendChild(b); });
    t.appendChild(tr); st.replaceWith(t); });
  var ims = Array.prototype.slice.call(d.querySelectorAll('img')), parts = [], seen = {};
  return Promise.all(ims.map(function(im){ var src = im.getAttribute('src') || ''; if (!src) return null; var w = +im.getAttribute('width') || 0; return png(src, w).then(function(r){
    if (!r) return; var id = seen[src]; if (!id) { id = seen[src] = 'image' + (parts.length + 1) + '.png'; parts.push({ n: id, d: r.d }); }
    var hh = /height:\s*(\d+)px/.exec(im.getAttribute('style') || ''), h = +im.getAttribute('height') || (hh ? +hh[1] : 0) || (im.classList.contains('logo') ? 78 : Math.min(r.h, 78));
    im.setAttribute('height', String(h)); im.setAttribute('width', String(w || Math.round(h * r.w / r.h))); im.setAttribute('src', id); im.removeAttribute('style'); }); })).then(function(){
    var B = '----=_GrayCo_' + Date.now().toString(36), root = 'file:///C:/grayco/', h = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head>' + d.head.innerHTML + '</head><body>' + d.body.innerHTML + '</body></html>';
    return ['MIME-Version: 1.0', 'Content-Type: multipart/related; type="text/html"; boundary="' + B + '"', '', '--' + B, 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', 'Content-Location: ' + root + 'proposal.htm', '', wrap76(b64(h)), ''].concat(
      parts.map(function(p){ return ['--' + B, 'Content-Type: image/png', 'Content-Transfer-Encoding: base64', 'Content-Location: ' + root + p.n, '', wrap76(p.d), ''].join('\r\n'); })).join('\r\n') + '\r\n--' + B + '--\r\n'; });
}
W._gcWordFile = function(html, name){ return make(html).then(function(m){
  var u = URL.createObjectURL(new Blob([m], { type: 'application/msword' })), a = D.createElement('a'); a.href = u; a.download = name || 'GrayCo Proposal.doc'; D.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(u); a.remove(); }, 1500); return true; }); };
W._gcWordFile.make = make;
})();
