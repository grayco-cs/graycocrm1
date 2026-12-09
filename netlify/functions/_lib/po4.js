/* po4.js (patch CLIENTFIX, owner 12/9: "let's do PO as letter and 4 numbers now") — the CRM's PO rule, one place.
   NEW POs: a letter + 4 digits (1000–9999, e.g. Q4821); unique against every PO in use. The 4-digit part never starts with 0, so a new PO
   can never read as an old one (Q0032 would look like Q032 to anything that compares numbers).
   OLD POs (a letter + 3 digits, e.g. Q032; a rare 2-letter fallback) are never renumbered: they are printed on papers already.
   isPO / RX accept both; a PO is compared as its exact upper-case text (no number parsing, no padding, no sorting by length).
   The page has the same rule as window._gcPO4 (tools/po4_early.js, inlined by patch CLIENTFIX). */
'use strict';
const RX = /^[A-Z]{1,2}\d{3,4}$/;
const FIND = /\b[A-Z]-?\d{3,4}\b/g;
function key(v){ return v == null ? '' : String(v).trim().toUpperCase(); }
function isPO(v){ return RX.test(key(v)); }
function digits(rnd){ rnd = typeof rnd === 'function' ? rnd : Math.random; return String(1000 + Math.floor(rnd() * 9000)); }
function mint(used, rnd){
  rnd = typeof rnd === 'function' ? rnd : Math.random;
  const U = {}; (Array.isArray(used) ? used : Object.keys(used || {})).forEach(function(x){ if (x) U[key(x)] = 1; });
  if (used && !Array.isArray(used) && typeof used.has === 'function') used.forEach(function(x){ U[key(x)] = 1; });
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let n = 0; n < 20000; n++) { const po = A[Math.floor(rnd() * 26)] + digits(rnd); if (!U[po]) return po; }
  for (let n = 0; n < 20000; n++) { const po = A[Math.floor(rnd() * 26)] + A[Math.floor(rnd() * 26)] + digits(rnd); if (!U[po]) return po; }
  return 'X' + String(Date.now()).slice(-4);
}
module.exports = { RX, FIND, key, isPO, digits, mint };
