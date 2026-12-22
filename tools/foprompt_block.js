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
