/* gc-hp.js — patch MAILGUARD: the honeypot for GrayCo's public forms. Every <form> gets one hidden field ("gc_hp") that people never see
   or fill; form-filling robots do. When it is filled, a post to a GrayCo function carries the header x-gc-hp and the server's guard
   (netlify/functions/_lib/pubguard.js) blocks that device quietly. Nothing changes for real visitors (the header is only ever added for
   a robot, so normal cross-site posts stay exactly as they were). Safe to load on any page, once. */
(function(W, D){
'use strict';
if (W.__GC_HP__) return; W.__GC_HP__ = true;
function add(f){
  try { if (!f || f.querySelector('input[name="gc_hp"]')) return;
    var w = D.createElement('div'); w.setAttribute('aria-hidden', 'true'); w.style.cssText = 'position:absolute!important;left:-10000px!important;top:auto!important;width:1px!important;height:1px!important;overflow:hidden!important';
    var i = D.createElement('input'); i.type = 'text'; i.name = 'gc_hp'; i.tabIndex = -1; i.autocomplete = 'off'; i.setAttribute('data-gc-hp', '1');
    var l = D.createElement('label'); l.textContent = 'Leave this field empty'; l.appendChild(i); w.appendChild(l); f.appendChild(w); } catch (e) {}
}
function all(){ try { Array.prototype.forEach.call(D.querySelectorAll('form'), add); } catch (e) {} }
function filled(){ try { return Array.prototype.some.call(D.querySelectorAll('input[name="gc_hp"]'), function(i){ return !!String(i.value || '').trim(); }); } catch (e) { return false; } }
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', all); else all();
try { new MutationObserver(function(){ all(); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {}
var f0 = W.fetch;
if (typeof f0 === 'function') W.fetch = function(u, o){
  try { if (filled() && /\/\.netlify\/functions\//.test(String(u && u.url || u))) { o = Object.assign({}, o || {}); var h = new Headers(o.headers || {}); h.set('x-gc-hp', '1'); o.headers = h; } } catch (e) {}
  return f0.call(this, u, o);
};
W._gcHp = { filled: filled };
})(window, document);
