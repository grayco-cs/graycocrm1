/* __GC_PATCH_TAPAWAY__ — owner 12/23: "I don't want pop-ups coming up every time we open the app and definitely nothing making me manually
   close it before I can use the app. If anything does pop up I can click anywhere that's not the buttons it needs and that will close it, I
   don't have to only click the x, for pop-ups like that or notifications."   (tools/patch_TAPAWAY.py)
   1. A window over a dimmed page: a tap on the dimmed part closes it (a finger too: an iPhone sends no mouse press for a tap on an empty
      area, so the older mouse-only rule never worked there). The window's own handler goes first; this only finishes what is still open.
   2. A card, bar or notice that came up BY ITSELF (nobody had tapped just before) goes away with a tap anywhere else; that tap still does
      what it was for. Its own Later / Dismiss button is used, so it is not shown again right away.
   Never closed: a window somebody typed in or put a file in, sign-in, anything marked data-gc-keep (writing an e-mail, a recording), "not saved",
   Undo, a full white page of the phone app. No timers; nothing is sent. Kill switch: localStorage gc_tapaway_off = '1'. */
(function(){
'use strict';
var W = window, D = document; if (W.__GC_PATCH_TAPAWAY__) return; W.__GC_PATCH_TAPAWAY__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var X = /^(✕|✖|×|x|close|cancel|dismiss|got it!?|later|not now|no thanks|maybe later|ok|okay|hide)$/i, KEEPW = /not saved|recording|undo|clocked in|clock out|uploading|no signal/i;
var PROT = /^gc-(auth|fresh|epoch|sel|fh)|^_gcHold|^gc-hold|^root$|^_gcJobPick$|^_gcAppHead$|^_masterSearch$/i, BYSELF = { 'gc-in-pop': 1, '_gcHelpWelcome': 1 };   /* a notice that holds against the older clean-up, not against a tap */
var KNOWN = /^(gc-ls2-bar|gc-nn-owners|_gcBcastBanner|_gcAssignBanner|gc-est-contract-offer|gc-lb-offer|gc-nn-reassign)$/;   /* these always come by themselves, also when somebody happened to be tapping */
var auto = [], gest = 0, down = null, closed = [];
function off(){ try { return localStorage.getItem('gc_tapaway_off') === '1'; } catch (e) { return false; } }
function txt(e){ return String((e && e.textContent) || '').replace(/\s+/g, ' ').trim(); }
function vis(e){ if (!e || !e.isConnected) return false; var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; var c = W.getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity !== 0; }
function keep(e){ return PROT.test(e.id || '') || (!BYSELF[e.id] && e.closest('[data-gc-keep]')) || !!e.querySelector('[id^="gc-auth"],[id^="gc-fresh"]'); }
function typed(e){ if (e.__gcTyped) return true; var i = e.querySelectorAll('input[type=file]'); for (var k = 0; k < i.length; k++) if (i[k].files && i[k].files.length) return true; return false; }
function xBtn(e){ var b = e.querySelectorAll('button,[role=button],a'), f = null; for (var i = 0; i < b.length && i < 80; i++) if (X.test(txt(b[i])) && vis(b[i])) { f = b[i]; if (!/^(ok|okay)$/i.test(txt(f))) return f; } return f; }
function shut(e, why){ var b = xBtn(e); closed.push([why, e.id || String(e.className).slice(0, 30)]); if (closed.length > 20) closed.shift(); try { if (b) b.click(); } catch (x) {} ST.call(W, function(){ if (vis(e) && !typed(e) && e.parentNode === D.body && why === 'dim') e.remove(); else if (why === 'self' && vis(e) && e.parentNode) e.remove(); }, 60); }
/* the dimmed part of a window: a fixed element over the whole screen that can be seen through, with something in it */
function dimOf(t){
  if (!t || t.nodeType !== 1 || t === D.body || t === D.documentElement || !t.firstElementChild) return null;
  var c = W.getComputedStyle(t); if (c.position !== 'fixed') return null;
  var r = t.getBoundingClientRect(); if (r.width < W.innerWidth * 0.95 || r.height < W.innerHeight * 0.9) return null;
  var m = /rgba?\(([^)]+)\)/.exec(c.backgroundColor), a = m ? m[1].split(',') : [], al = a.length > 3 ? parseFloat(a[3]) : 1;
  if (!(al > 0.03 && al < 0.985)) return null;
  return keep(t) ? null : t;
}
function pick(){ return auto.filter(function(o){ return o.e.isConnected; }); }
D.addEventListener('pointerdown', function(ev){ if (!ev.isTrusted) return; gest = Date.now(); down = off() ? null : { x: ev.clientX, y: ev.clientY, t: ev.target, dim: dimOf(ev.target), self: pick().filter(function(o){ return Date.now() - o.at > 700 && !o.e.contains(ev.target); }) }; }, true);
D.addEventListener('keydown', function(ev){ if (ev.isTrusted) gest = Date.now(); }, true);
D.addEventListener('input', function(ev){ if (!ev.isTrusted) return; var e = ev.target; while (e && e.parentNode && e.parentNode !== D.body) e = e.parentNode; if (e && e.nodeType === 1 && e.id !== 'root') e.__gcTyped = 1; var o = ev.target.closest && ev.target.closest('[style*="fixed"]'); if (o) o.__gcTyped = 1; }, true);
D.addEventListener('pointerup', function(ev){
  var d = down; down = null; if (!d || !ev.isTrusted || Math.abs(ev.clientX - d.x) + Math.abs(ev.clientY - d.y) > 12) return;
  if (d.dim && ev.target === d.t) { var w = d.dim; ST.call(W, function(){ if (vis(w) && !typed(w)) shut(w, 'dim'); }, 420); }   /* its own handler had its turn */
  d.self.forEach(function(o){ if (vis(o.e) && !typed(o.e) && !keep(o.e) && !KEEPW.test(txt(o.e).slice(0, 400))) shut(o.e, 'self'); });
}, true);
/* what came up by itself: only things put straight on the page, small, with a way to put them away */
function saw(e){
  if (!e || e.nodeType !== 1 || /^(SCRIPT|STYLE|LINK|IFRAME)$/.test(e.tagName) || (Date.now() - gest < 1500 && !KNOWN.test(e.id))) return;
  ST.call(W, function(){
    if (!vis(e) || W.getComputedStyle(e).position !== 'fixed') return; var r = e.getBoundingClientRect();
    if (r.width * r.height > W.innerWidth * W.innerHeight * 0.6 || (!xBtn(e) && !/tap to|click to/i.test(txt(e)))) return;
    auto = pick(); if (!auto.some(function(o){ return o.e === e; })) auto.push({ e: e, at: Date.now() });
  }, 0);
}
/* the page's shared watcher waits until nobody is touching the page: too late to know who opened what, so this one listens directly */
function start(){ try { var M = W.MutationObserver, g = new M(function(){}), N = g._n && g._n.constructor; if (typeof N !== 'function') N = M; new N(function(ms){ for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) saw(ms[i].addedNodes[j]); }).observe(D.body, { childList: true }); } catch (e) {} }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcTapAway = { state: function(){ return { waiting: pick().map(function(o){ return o.e.id || String(o.e.className).slice(0, 30); }), closed: closed.slice() }; } };
})();
