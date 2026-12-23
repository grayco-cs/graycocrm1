/* __GC_NOAUTOFILL__ — Microsoft Edge's own "Saved info" list stays off the CRM's boxes.   (patch NOAUTOFILL)
   Owner 12/23 (photo of Contract $ on a job): "That saved info shouldn't be on this contract pull down and it's not even the right job".
   Edge remembers what was typed into a form and offers it on the next one: another job's amount or e-mail. Edge does not honor
   autocomplete="off", so on Edge on a computer the ordinary boxes say one-time-code (nothing is saved or offered for that kind).
   Sign-in and password boxes, and boxes that name what they want filled in, are left alone. No timer, no watcher: it looks when the
   mouse comes over a box, and when a box gets the cursor. */
(function(){
'use strict';
var W = window, D = document; if (W.__GC_NOAUTOFILL__) return; W.__GC_NOAUTOFILL__ = true;
var ua = ''; try { ua = String(navigator.userAgent || ''); } catch (e) {}
if (!/\bEdg\//.test(ua) || /Mobile|Android|iPhone|iPad/i.test(ua)) return;
var KIND = /^(text|number|email|tel|search|url|)$/i, BOX = 'input,textarea';
function plain(x){ return (x.tagName === 'TEXTAREA' || KIND.test(x.getAttribute('type') || '')) && /^(|off|on|nope|none|new-password)$/i.test(String(x.getAttribute('autocomplete') || '').trim()); }
function look(ev){
  var t = ev.target; if (!t || !t.matches || !t.matches(BOX) || t.__gcNA || t.closest('#gc-auth-gate')) return;
  var home = t.closest('form,[role=dialog],[data-gc-keep],main') || D.body; if (home.querySelector('input[type=password]')) { t.__gcNA = 1; return; }
  var L = home.querySelectorAll(BOX);
  for (var i = 0; i < L.length && i < 600; i++) { var x = L[i]; if (x.__gcNA) continue; x.__gcNA = 1; if (plain(x)) x.setAttribute('autocomplete', 'one-time-code'); }
  if (!t.__gcNA) { t.__gcNA = 1; if (plain(t)) t.setAttribute('autocomplete', 'one-time-code'); }
}
['pointerover', 'pointerdown', 'focusin'].forEach(function(n){ D.addEventListener(n, function(ev){ try { look(ev); } catch (e) {} }, { capture: true, passive: true }); });
})();
