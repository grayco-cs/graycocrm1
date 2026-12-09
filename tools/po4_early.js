/* __GC_PATCH_PO4__ (patch CLIENTFIX — owner 12/9: "let's do PO as letter and 4 numbers now"): NEW POs are a letter + 4 digits (1000–9999);
   old letter + 3-digit POs stay as they are (never renumbered) and are read everywhere as before. Same rule as netlify/functions/_lib/po4.js.
   window._gcPO4 = { d() the digits of a new PO, mint(used), isPO(v), RX, FIND } */
(function(W){
  if (W._gcPO4) return;
  var RX = /^[A-Z]{1,2}\d{3,4}$/;
  function key(v){ return v == null ? '' : String(v).trim().toUpperCase(); }
  function d(){ return String(1000 + Math.floor(Math.random() * 9000)); }
  function mint(used){
    var U = {}, A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', n, po;
    if (used && typeof used.forEach === 'function') used.forEach(function(x){ if (x) U[key(x)] = 1; }); else if (used) Object.keys(used).forEach(function(x){ U[key(x)] = 1; });
    for (n = 0; n < 20000; n++) { po = A[Math.floor(Math.random() * 26)] + d(); if (!U[po]) return po; }
    for (n = 0; n < 20000; n++) { po = A[Math.floor(Math.random() * 26)] + A[Math.floor(Math.random() * 26)] + d(); if (!U[po]) return po; }
    return 'X' + String(Date.now()).slice(-4);
  }
  W._gcPO4 = { d: d, mint: mint, isPO: function(v){ return RX.test(key(v)); }, key: key, RX: RX, FIND: /\b[A-Z]-?\d{3,4}\b/g };
})(window);
