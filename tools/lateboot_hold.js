/* patch LATEBOOT, part 1 (tools/lateboot_hold.js — inlined into the published page's loader by tools/build_split.mjs).
   "Run after first paint" — OFF unless this device has localStorage gc_late = '1' (or the address has ?late=1; ?late=0 turns it
   off for that open). When ON, the scripts after the start-up boundary run right after the first screen is drawn (part 2,
   tools/lateboot_gate.js) and, until they have all run, the page talks to nothing but its own files and sign-in:
   every other request (the cloud lists, uploads, the Netlify functions) is held here, in memory, in order, and sent the moment
   the page is ready. Nothing new is sent and no timer is added: held requests go out once, exactly as the page asked. */
(function(){
var W = window, on = __GC_LATE_DEFAULT__;
try { var q = /[?&]late=([01])/.exec(W.location.search || ''); if (q) on = q[1] === '1'; else { var v = W.localStorage.getItem('gc_late'); if (v === '1') on = true; else if (v === '0') on = false; } } catch (e) {}
var L = W.__gcLate = { on: on, done: !on, ready: !on, held: 0, q: [], t0: 0, dclAt: 0, doneAt: 0, st: W.setTimeout.bind(W) };
if (!on) return;
var ORIGIN = W.location.origin;
function pass(u){
  try { var x = new URL(String(u), W.location.href); if (x.origin === ORIGIN) return x.pathname.indexOf('/.netlify/') !== 0; return /^\/auth\/v1\//.test(x.pathname); }
  catch (e) { return true; }
}
var NF = W.fetch;
L.fetch = function(){ return NF.apply(W, arguments); };
W.fetch = function(input){
  if (L.done) return NF.apply(this, arguments);
  var u = input && typeof input === 'object' && 'url' in input ? input.url : input;
  if (pass(u)) return NF.apply(this, arguments);
  var self = this, args = arguments; L.held++;
  return new Promise(function(res, rej){ L.q.push(function(){ try { NF.apply(self, args).then(res, rej); } catch (e) { rej(e); } }); });
};
var XP = W.XMLHttpRequest && W.XMLHttpRequest.prototype;
if (XP) {
  var XO = XP.open, XS = XP.send;
  XP.open = function(m, u){ try { this.__gcLateU = u; } catch (e) {} return XO.apply(this, arguments); };
  XP.send = function(){
    if (L.done || pass(this.__gcLateU)) return XS.apply(this, arguments);
    var x = this, a = arguments; L.held++; L.q.push(function(){ try { XS.apply(x, a); } catch (e) {} });
  };
}
L.release = function(){ if (L.done) return; L.done = true; var q = L.q; L.q = []; for (var i = 0; i < q.length; i++) { try { q[i](); } catch (e) {} } };
})();
