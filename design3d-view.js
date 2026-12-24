/* design3d-view.js — patch PORTAL3D: one full-screen window that shows a 3D design, used by the customer portal and by the CRM ("See it").
     patch ROOMDESIGN: load may also give { choose, review }: the page then lets the customer pick (roompick.js) and asks for a save or a send with
     act(op, data) → Promise<{ ok, … }>; a rejected promise = no signal.
     GCDesign3D.open({ kind: 'html'|'image'|'pdf'|'model', title, lang, load: function → Promise<{ html | blob | url | model }> })
   An attached .html is somebody else's code: it runs only in /design3d-frame.html, in an iframe with sandbox="allow-scripts allow-pointer-lock"
   and never allow-same-origin — it cannot read a sign-in, a cookie, storage or the page around it, and what it "says" to this page is dropped.
   A plan builder model is ours and is drawn by /design3d-model.html. */
(function(){
'use strict';
var W = window, D = document, CUR = null;
var T = { en: { open: 'Opening the 3D design…', close: 'Close', bad: 'The 3D design could not be opened just now. Please check your signal and try again.', no3d: 'This phone or browser cannot show the 3D model. Please try another one.', again: 'Try again', pdf: 'Open the PDF' },
  es: { open: 'Abriendo el diseño 3D…', close: 'Cerrar', bad: 'No se pudo abrir el diseño 3D. Revise su señal e intente otra vez.', no3d: 'Este teléfono o navegador no puede mostrar el modelo 3D. Intente con otro.', again: 'Intentar otra vez', pdf: 'Abrir el PDF' } };
function el(tag, css, text){ var e = D.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
/* the page's bytes as text, in the page's own encoding */
function textOf(blob){ return blob.arrayBuffer().then(function(ab){
  var u = new Uint8Array(ab), enc = 'utf-8';
  if (u[0] === 0xFF && u[1] === 0xFE) enc = 'utf-16le'; else if (u[0] === 0xFE && u[1] === 0xFF) enc = 'utf-16be';
  else { var head = ''; for (var i = 0; i < Math.min(u.length, 2048); i++) head += String.fromCharCode(u[i]); var m = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head); if (m) enc = m[1]; }
  try { return new TextDecoder(enc).decode(u); } catch (e) { return new TextDecoder('utf-8').decode(u); } }); }
function htmlOf(r){ if (typeof r.html === 'string') return Promise.resolve(r.html); if (r.blob) return textOf(r.blob);
  return fetch(r.url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function(x){ if (!x.ok) throw new Error('HTTP ' + x.status); return x.blob(); }).then(textOf); }
function close(){ if (!CUR) return; var c = CUR; CUR = null; W.removeEventListener('message', c.hear, true); D.removeEventListener('keydown', c.key, true); c.urls.forEach(function(u){ try { URL.revokeObjectURL(u); } catch (e) {} }); D.documentElement.style.overflow = c.over; c.ov.remove(); try { if (c.from && c.from.isConnected) c.from.focus(); } catch (e) {} }
function open(o){
  close(); o = o || {}; var t = T[o.lang === 'es' ? 'es' : 'en'], title = String(o.title || '3D design');
  var ov = el('div', 'position:fixed;inset:0;z-index:2147483200;background:#f4f4f2;display:flex;flex-direction:column;font:16px Inter,system-ui,-apple-system,Arial,sans-serif;color:#1d1d1f');
  ov.id = 'gc-d3-view'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title); ov.setAttribute('data-gc-keep', '1');
  var top = el('div', 'display:flex;align-items:center;gap:10px;padding:calc(6px + env(safe-area-inset-top,0px)) 8px 6px 14px;background:#fff;border-bottom:1px solid #e2e0da;flex:none');
  var b = el('b', 'flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px', '🧊 ' + title);
  var x = el('button', 'min-width:48px;min-height:44px;border:0;border-radius:22px;background:#ecebe7;color:#1d1d1f;font:700 15px Inter,system-ui,sans-serif;cursor:pointer;padding:0 16px', '✕ ' + t.close); x.type = 'button'; x.setAttribute('data-d3-close', '1'); x.onclick = close;
  var body = el('div', 'flex:1 1 auto;position:relative;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch');
  var msg = el('div', 'position:absolute;inset:0;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;text-align:center;padding:24px;background:#f4f4f2;z-index:2;line-height:1.5', t.open); msg.setAttribute('role', 'status');
  top.appendChild(b); top.appendChild(x); body.appendChild(msg); ov.appendChild(top); ov.appendChild(body);
  var me = CUR = { ov: ov, urls: [], frame: null, send: null, from: D.activeElement, over: D.documentElement.style.overflow, shown: false, timer: 0 };
  function fail(w){ if (CUR !== me || me.shown) return; me.send = null; if (me.frame) { me.frame.remove(); me.frame = null; } msg.textContent = w || t.bad; msg.hidden = false; msg.style.display = 'flex';
    var a = el('button', 'min-height:48px;padding:0 20px;border:0;border-radius:12px;background:#1d1d1f;color:#fff;font:700 16px Inter,system-ui,sans-serif;cursor:pointer', t.again); a.type = 'button'; a.onclick = function(){ open(o); }; msg.appendChild(a); }
  function done(){ me.shown = true; msg.hidden = true; msg.style.display = 'none'; ov.setAttribute('data-shown', '1'); }
  me.fail = fail;
  /* first in line (capture): a message from the design's closed box is ours to read or to drop — no other listener on this page sees it */
  me.hear = function(e){
    var mine = me.frame && e.source === me.frame.contentWindow, d = e.data;
    if (e.origin === 'null' || mine) e.stopImmediatePropagation();
    if (!mine || !d || typeof d !== 'object' || typeof d.gc3d !== 'string') return;
    if (d.gc3d === 'ready' && me.send) { var f = me.send; me.send = null; f(me.frame.contentWindow); }
    else if (d.gc3d === 'act' && o.act && !me.sandboxed && +d.n > 0) { var wn = me.frame.contentWindow, back = function(r){ if (CUR === me) wn.postMessage({ gc3dDid: +d.n, r: r || { ok: false } }, location.origin); }; Promise.resolve().then(function(){ return o.act(String(d.op), d.data || {}); }).then(back, function(){ back({ ok: false, offline: true }); }); }
    else if (d.gc3d === 'shown') done(); else if (d.gc3d === 'failed' && !me.sandboxed) fail(t.no3d);
  };
  me.key = function(e){ if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  W.addEventListener('message', me.hear, true); D.addEventListener('keydown', me.key, true);
  D.documentElement.style.overflow = 'hidden'; D.body.appendChild(ov); try { x.focus({ preventScroll: true }); } catch (e) {}
  function frame(src, box, send){
    var fr = D.createElement('iframe'); fr.title = title; me.frame = fr; me.sandboxed = !!box; me.send = send;
    if (box) { fr.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); fr.setAttribute('allow', 'fullscreen'); }
    fr.setAttribute('referrerpolicy', 'no-referrer'); fr.setAttribute('data-d3-frame', box ? 'html' : 'model');
    fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff'; fr.src = src; body.insertBefore(fr, msg);
  }
  Promise.resolve().then(function(){ return o.load(); }).then(function(r){
    if (CUR !== me) return; if (!r) throw new Error('nothing');
    if (o.kind === 'model') { if (!r.model) throw new Error('no model'); frame('/design3d-model.html?look=1', false, function(w){ w.postMessage({ gc3dModel: r.model, lang: o.lang || 'en', choose: r.choose || null, review: r.review || null, id: o.id || '' }, location.origin); }); return; }
    if (o.kind === 'html') return htmlOf(r).then(function(h){ if (CUR !== me) return; frame('/design3d-frame.html', true, function(w){ w.postMessage({ gc3dHtml: h }, '*'); }); });   /* '*': a closed box has no address to name; the frame is our own page */
    var u = r.url; if (r.blob) { u = URL.createObjectURL(r.blob); me.urls.push(u); }
    if (o.kind === 'pdf') { var a = el('a', 'min-height:48px;display:inline-flex;align-items:center;padding:0 20px;border-radius:12px;background:#1d1d1f;color:#fff;font-weight:700;text-decoration:none', '📄 ' + t.pdf); a.href = u; a.target = '_blank'; a.rel = 'noopener'; msg.textContent = ''; msg.appendChild(a); me.shown = true; ov.setAttribute('data-shown', '1');
      var fr = D.createElement('iframe'); if (r.blob && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) { fr.title = title; fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff'; fr.src = u; body.insertBefore(fr, msg); msg.style.display = 'none'; } return; }
    var im = D.createElement('img'); im.alt = title; im.referrerPolicy = 'no-referrer'; im.style.cssText = 'display:block;max-width:100%;max-height:100%;margin:auto;position:absolute;inset:0'; im.onload = done; im.onerror = function(){ fail(); };
    im.onclick = function(){ var big = im.style.maxWidth !== 'none'; im.style.cssText = big ? 'display:block;max-width:none' : 'display:block;max-width:100%;max-height:100%;margin:auto;position:absolute;inset:0'; };   /* a tap: full size, and back */
    im.src = u; body.insertBefore(im, msg);
  }).catch(function(e){ try { console.warn('[3D design]', e && e.message || e); } catch (x) {} fail(e && e.plain); });
  return ov;
}
W.GCDesign3D = { open: open, close: close };
})();
