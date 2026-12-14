/* patch POSTFILESMODAL (owner 12/14, screenshot on Payroll → tax settings, desktop ~1900 px): "📄 Post job files — <Job>" showed at
   the BOTTOM of the page over the page content, its header see-through / dark and the ✕ box out of place — "shouldn't be down here".

   Cause: the panel (#gcpd-sheet, built by PORTALDOCS2's sheet()) had no positioning of its own — every bit of its layout came from
   one class stylesheet (#gcpd-css) added the first time it opened. Without that sheet in force the panel is just the last <div> of the
   page (= the bottom, under / over whatever is there); and even with it, the card had no height limit or fixed header, so a long list
   of files pushed the title and ✕ off the screen.

   Now, for every copy of the panel (whatever opened it — 💎 menu, a job, Field, the drop zone):
   · fixed full-screen dimmed backdrop, the white card centered, at most 90% of the screen high with its own scroll;
   · the title + ✕ stay at the top of the card (sticky, white);
   · ✕, Esc or a click on the dark backdrop closes it — but when something is still open (a file waiting for an answer, a file still
     being read, "let the customer know" not sent, words typed in a form) it asks first, in the panel: Keep working / Close anyway;
   · above the page and the data-entry badge (the in-page file viewer still opens above it);
   · phone width: a full-screen sheet.
   Positioning is ALSO written on the element itself (sheet() in index.html), so it cannot fall to the bottom of the page again.
   No timers, no cloud calls, no alert / confirm / prompt. Console: _gcPostFilesModal.state() */
(function(W, D){
'use strict';
if (W._gcPostFilesModal) return;
var Z = 100070, ST = { opens: 0, closes: 0, asks: 0 };

function css(){
  if (D.getElementById('gcpfm-css')) return;
  var st = D.createElement('style'); st.id = 'gcpfm-css';
  st.textContent =
    '#gcpd-sheet.gcpd-ov{position:fixed!important;inset:0!important;top:0!important;right:0!important;bottom:0!important;left:0!important;width:auto!important;height:auto!important;margin:0!important;' +
      'z-index:' + Z + '!important;background:rgba(6,12,20,.55)!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:hidden!important;padding:24px!important;box-sizing:border-box!important;transform:none!important}' +
    '#gcpd-sheet>.gcpd-in{position:relative!important;background:#fff!important;color:#14202E!important;width:100%!important;max-width:680px!important;max-height:90vh!important;max-height:90dvh!important;overflow-y:auto!important;overflow-x:hidden!important;' +
      'overscroll-behavior:contain;border-radius:14px!important;padding:0 16px 18px!important;margin:auto!important;box-shadow:0 20px 60px rgba(0,0,0,.35)!important;box-sizing:border-box!important;font:14px/1.45 Inter,-apple-system,"Segoe UI",sans-serif}' +
    '#gcpd-sheet>.gcpd-in>.gcpd-hd{position:sticky!important;top:0!important;z-index:5!important;background:#fff!important;color:#14202E!important;display:flex!important;flex-wrap:wrap;align-items:center!important;gap:8px!important;' +
      'margin:0 -16px 10px!important;padding:12px 16px 10px!important;border-bottom:1px solid #E2DCCD!important;box-sizing:border-box}' +
    '#gcpd-sheet .gcpd-hd>b{flex:1 1 0!important;min-width:0;font-size:17px;line-height:1.3;overflow-wrap:anywhere;color:#14202E}' +
    '#gcpd-sheet .gcpd-hd>.gcpd-x{position:static!important;flex:0 0 44px!important;width:44px!important;min-width:44px!important;height:44px!important;min-height:44px!important;margin:0!important;padding:0!important;' +
      'display:inline-flex!important;align-items:center!important;justify-content:center!important;background:#fff!important;color:#14202E!important;border:1px solid #C9C2B2!important;border-radius:10px!important;font:600 18px/1 Inter,-apple-system,sans-serif!important;cursor:pointer}' +
    '#gcpd-sheet .gcpd-hd>.gcpd-x:hover{background:#F6F2E8!important}' +
    '#gcpd-sheet .gcpfm-ask{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;padding:8px 10px;font-size:13px;color:#14202E}' +
    '#gcpd-sheet .gcpfm-ask span{flex:1 1 220px}#gcpd-sheet .gcpfm-ask button{min-height:40px;border-radius:10px;padding:0 12px;font:600 13px Inter,-apple-system,sans-serif;cursor:pointer;border:1px solid #C9C2B2;background:#fff;color:#14202E}' +
    '#gcpd-sheet .gcpfm-ask button[data-gcpfm-go]{background:#B91C1C;border-color:#B91C1C;color:#fff}' +
    '@media (max-width:600px){#gcpd-sheet.gcpd-ov{padding:0!important;align-items:stretch!important}' +
      '#gcpd-sheet>.gcpd-in{max-width:100%!important;width:100%!important;height:100%!important;max-height:100%!important;border-radius:0!important;padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))!important}' +
      '#gcpd-sheet>.gcpd-in>.gcpd-hd{padding-top:calc(10px + env(safe-area-inset-top,0px))!important}}' +
    'html.gcpfm-lock,html.gcpfm-lock body{overflow:hidden!important}';
  (D.head || D.documentElement).appendChild(st);
}
function sheetEl(){ return D.getElementById('gcpd-sheet'); }
/* the element's own positioning — kept even if every stylesheet were gone */
function pin(ov){
  if (!ov || ov.__gcpfm) return; ov.__gcpfm = 1; ST.opens++;
  var set = function(el, k, v){ try { el.style.setProperty(k, v, 'important'); } catch (e) {} };
  set(ov, 'position', 'fixed'); set(ov, 'inset', '0'); set(ov, 'z-index', String(Z)); set(ov, 'display', 'flex'); set(ov, 'background', 'rgba(6,12,20,.55)');
  var inn = ov.querySelector('.gcpd-in'); if (inn) { set(inn, 'background', '#fff'); inn.setAttribute('aria-modal', 'true'); }
  ov.addEventListener('mousedown', function(e){ ov.__down = e.target === ov; });
  ov.addEventListener('click', function(e){ if (e.target === ov && ov.__down !== false) tryClose(ov, 'backdrop'); ov.__down = null; });
  D.documentElement.classList.add('gcpfm-lock');
}
function unlock(){ if (!sheetEl()) D.documentElement.classList.remove('gcpfm-lock'); }
/* something not finished in the panel? (never lose a choice without asking) */
function pending(ov){
  if (!ov) return '';
  if (ov.querySelector('.gcpd-card.q, [data-gcpd-q]')) return 'A file is still waiting for your answer.';
  var reading = Array.prototype.some.call(ov.querySelectorAll('[data-gcpd-card] [data-st]'), function(x){ return /Reading|Saving|Filing|Uploading|Sending/i.test(x.textContent || ''); });
  if (reading) return 'A file is still being read / saved.';
  if (ov.querySelector('[data-gcsh-tell] [data-gcsh-send]:not([disabled])')) return '"Let the customer know" is not sent yet.';
  var typed = Array.prototype.some.call(ov.querySelectorAll('textarea, input[type=text], input[type=number], input[type=date]'), function(i){ return !i.closest('[data-gcdu-chooser]') && !i.disabled && s(i.value) !== s(i.defaultValue); });
  if (typed) return 'You typed something that is not saved yet.';
  return '';
}
function s(v){ return v == null ? '' : String(v).trim(); }
function close(ov){ if (!ov) return; ST.closes++; try { ov.remove(); } catch (e) {} unlock(); }
function tryClose(ov, why){
  var p = pending(ov); if (!p) { close(ov); return true; }
  ST.asks++;
  var hd = ov.querySelector('.gcpd-hd'); if (!hd) { close(ov); return true; }
  var old = hd.querySelector('.gcpfm-ask'); if (old) { old.querySelector('[data-gcpfm-go]').focus(); return false; }
  var a = D.createElement('div'); a.className = 'gcpfm-ask'; a.setAttribute('data-gcpfm-ask', why || '');
  a.innerHTML = '<span></span><button type="button" data-gcpfm-keep>Keep working</button><button type="button" data-gcpfm-go>Close anyway</button>';
  a.querySelector('span').textContent = p + ' Close the panel?';
  a.querySelector('[data-gcpfm-keep]').onclick = function(){ a.remove(); };
  a.querySelector('[data-gcpfm-go]').onclick = function(){ close(ov); };
  hd.appendChild(a); a.querySelector('[data-gcpfm-keep]').focus();
  return false;
}
/* the topmost full-screen layer is this panel (the in-page viewer etc. open above it handle their own Esc) */
function onTop(ov){
  var r = ov.getBoundingClientRect(), x = Math.max(1, Math.min(W.innerWidth - 2, r.left + 4)), y = Math.max(1, Math.min(W.innerHeight - 2, r.top + 4));
  var hit = D.elementFromPoint(x, y); return !hit || hit === ov || ov.contains(hit);
}
/* ✕: the panel's own button — ask first when something is unfinished */
D.addEventListener('click', function(e){
  var x = e.target && e.target.closest ? e.target.closest('#gcpd-sheet .gcpd-hd > [data-x]') : null; if (!x) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  tryClose(sheetEl(), 'x');
}, true);
D.addEventListener('keydown', function(e){
  if (e.key !== 'Escape' && e.key !== 'Esc') return;
  var ov = sheetEl(); if (!ov || !onTop(ov)) return;
  var ask = ov.querySelector('.gcpfm-ask'); if (ask) { ask.remove(); e.preventDefault(); return; }   /* Esc on the question = Keep working */
  e.preventDefault(); e.stopPropagation(); tryClose(ov, 'esc');
}, true);
/* watch only the page's top level for the panel coming and going (no timers) */
function scan(){ var ov = sheetEl(); if (ov) { css(); pin(ov); } else unlock(); }
try { new MutationObserver(scan).observe(D.body, { childList: true }); } catch (e) {}
css(); scan();
W._gcPostFilesModal = { close: function(){ return tryClose(sheetEl(), 'api'); }, pending: function(){ return pending(sheetEl()); },
  state: function(){ var ov = sheetEl(); return { open: !!ov, position: ov ? getComputedStyle(ov).position : '', z: ov ? getComputedStyle(ov).zIndex : '', opens: ST.opens, closes: ST.closes, asks: ST.asks }; } };
try { console.log('[GC] 📄 Post job files is a real pop-up (patch POSTFILESMODAL) — _gcPostFilesModal.state()'); } catch (e) {}
})(window, document);
