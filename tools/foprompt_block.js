/* patch NOPOPUPS: _gcFoPrompt(msg, start, okLabel) -> Promise<string|null>: one text box in the same sheet as _gcFoAsk (tools/foprompt_block.js) */
(function(){
  'use strict';
  var W = window, D = document; if (W._gcFoPrompt) return;
  W._gcFoPrompt = function(msg, start, okLabel){
    return new Promise(function(res){
      try {
        var old = D.getElementById('gc-fa-ask'); if (old) old.remove();
        var o = D.createElement('div'); o.id = 'gc-fa-ask'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', String(msg || ''));
        o.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
        var f = D.createElement('form'); f.style.cssText = 'background:#fff;color:#111827;width:100%;max-width:480px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))';
        var l = D.createElement('label'); l.style.cssText = 'display:block;font-size:15px;line-height:1.4;margin:0 0 12px'; l.textContent = String(msg == null ? '' : msg);
        var i = D.createElement('input'); i.type = 'text'; i.value = String(start == null ? '' : start); i.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:8px 0 0;padding:12px;border:1px solid #d1d5db;border-radius:10px;font:16px Inter,Arial,sans-serif;background:#fff;color:#111827'; l.appendChild(i); f.appendChild(l);
        var done = function(v){ o.remove(); res(v); };
        [['submit', okLabel || 'Save', 'border:0;background:#16a34a;color:#fff'], ['button', 'Cancel', 'border:1px solid #e5e7eb;background:#f9fafb;color:#374151']].forEach(function(x){
          var b = D.createElement('button'); b.type = x[0]; b.textContent = x[1]; b.style.cssText = 'display:block;width:100%;margin:0 0 8px;padding:13px;border-radius:12px;font:800 15px Inter,Arial,sans-serif;cursor:pointer;' + x[2];
          if (x[0] === 'button') b.addEventListener('click', function(e){ e.stopPropagation(); done(null); }); f.appendChild(b); });
        f.addEventListener('submit', function(e){ e.preventDefault(); e.stopPropagation(); done(i.value); });
        o.addEventListener('click', function(e){ if (e.target === o) done(null); }); o.addEventListener('keydown', function(e){ if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
        o.appendChild(f); D.body.appendChild(o); i.focus(); i.select();
      } catch (e) { res(null); }
    });
  };
})();
/* patch NOPOPUPS: the browser's own alert box froze the whole page (and an installed iPhone app can swallow it). Every alert() in the CRM is now a
   note on the page: short = the small dark note (_gcNbAlert, 6 s, tap to close), long or several lines = a sheet with OK. */
(function(){
  'use strict';
  var W = window, D = document; if (W.alert && W.alert.__gcNote) return;
  var native = W.alert;
  function sheet(m){
    var o = D.createElement('div'); o.className = 'gc-note-sheet'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483101;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
    var b = D.createElement('div'); b.style.cssText = 'background:#fff;color:#111827;width:100%;max-width:560px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto';
    var x = D.createElement('div'); x.style.cssText = 'white-space:pre-line;overflow-wrap:anywhere;font-size:15px;line-height:1.45;margin:0 0 14px'; x.textContent = m; b.appendChild(x);
    var k = D.createElement('button'); k.type = 'button'; k.textContent = 'OK'; k.style.cssText = 'display:block;width:100%;padding:13px;border:0;border-radius:12px;background:#16a34a;color:#fff;font:800 15px Inter,Arial,sans-serif;cursor:pointer';
    k.addEventListener('click', function(e){ e.stopPropagation(); o.remove(); }); o.addEventListener('click', function(e){ if (e.target === o) o.remove(); }); o.addEventListener('keydown', function(e){ if (e.key === 'Escape') o.remove(); });
    b.appendChild(k); o.appendChild(b); D.body.appendChild(o); k.focus();
  }
  var note = function(m){
    m = String(m == null ? '' : m).trim(); if (!m) return;
    if (!D.body) return native && native.call(W, m);
    try { if (m.length <= 140 && !/\n\s*\n|\n.*\n/.test(m) && W._gcNbAlert) W._gcNbAlert(m); else sheet(m); } catch (e) { if (native) native.call(W, m); }
  };
  note.__gcNote = 1; W.alert = note;
})();
