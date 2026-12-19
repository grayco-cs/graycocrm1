/* __GC_PATCH_RECEIPTREAD__ — crumpled, tilted, dim and torn receipts are read too.   (patch PHONEFILE2, tools/patch_PHONEFILE2.py)
   Owner 12/19: "And be able to read crinkled up receipts too".
   • Before a receipt goes to the reader (window._gcAUTAI.readReceipt — 📷 Add Photo/File → 🧾 Receipt, 🧾 Log Expense, …) the picture is
     turned upright by its EXIF orientation, made at most 2000 px, turned grey and its contrast stretched (the darkest 1 % → black,
     the lightest 1 % → white; a dim photo is brightened) — what a crumpled receipt in a truck cab needs. The receipt KEPT on the job
     is the normal picture; only the copy that is read is boosted.
   • The reader is asked for its best reading of the vendor, date, total, tax and items WITH how sure it is of each (high / medium /
     low), and never to invent a total (null when the TOTAL line cannot be read; the items are not added up).
   • window._gcPhoneFile.confOf(answer) → { vendor, date, total, tax: 'high' | 'medium' | 'low' | 'missing' } for the receipt form:
     low → the box is filled in and shown in yellow "Check this"; missing → left empty "type it in". A total that does not add up
     (subtotal + tax ≠ total) is "low". No alert / confirm / prompt. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_RECEIPTREAD__) return; W.__GC_PATCH_RECEIPTREAD__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : NaN; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; }

/* grey + contrast stretch (1 % / 99 %) + a lift for a dim photo — on the canvas the picture was drawn on */
function enhance(x, w, h){
  var img = x.getImageData(0, 0, w, h), d = img.data, n = w * h, hist = new Uint32Array(256), i, sum = 0;
  for (i = 0; i < d.length; i += 4) { var l = (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8; d[i] = l; hist[l]++; sum += l; }
  var lo = 0, hi = 255, acc = 0, cut = n * 0.01;
  for (lo = 0; lo < 255; lo++) { acc += hist[lo]; if (acc > cut) break; }
  for (acc = 0, hi = 255; hi > 0; hi--) { acc += hist[hi]; if (acc > cut) break; }
  if (hi - lo < 24) { lo = Math.max(0, lo - 12); hi = Math.min(255, hi + 12); }
  var mean = sum / n, gamma = mean < 90 ? 0.6 : mean < 130 ? 0.8 : 1, lut = new Uint8ClampedArray(256);
  for (i = 0; i < 256; i++) { var t = Math.min(1, Math.max(0, (i - lo) / Math.max(1, hi - lo))); lut[i] = Math.round(255 * Math.pow(t, gamma)); }
  for (i = 0; i < d.length; i += 4) { var v = lut[d[i]]; d[i] = d[i + 1] = d[i + 2] = v; }
  x.putImageData(img, 0, 0);
}
var PREP = { max: 2000, q: 0.85, enhance: enhance, force: true };
/* a receipt picture → the copy the reader gets (a PDF, or anything that is not a picture, goes as it is) */
function prep(file){
  var P = W._gcPhoneFile;
  if (!file || file.__gcPrepped || !P || typeof P.shrink !== 'function') return Promise.resolve(file);
  if (!(/^image\//.test(s(file.type)) || /\.(jpe?g|png|heic|heif|webp)$/i.test(s(file.name)))) return Promise.resolve(file);
  return P.shrink(file, PREP).then(function(out){ try { out.__gcPrepped = true; } catch (e) {} return out; }, function(){ return file; });
}
/* how sure the reader is of each box */
function level(v){
  if (v == null || v === '') return '';
  if (typeof v === 'number') return v < 0.5 ? 'low' : v < 0.8 ? 'medium' : 'high';
  v = s(v).toLowerCase(); return /low|unsure|guess|poor/.test(v) ? 'low' : /med|fair|some/.test(v) ? 'medium' : /high|sure|clear|good/.test(v) ? 'high' : '';
}
function confOf(o){
  o = o || {}; var c = o.confidence && typeof o.confidence === 'object' ? o.confidence : {}, out = {};
  ['vendor', 'date', 'total', 'tax'].forEach(function(k){
    var v = o[k], miss = v == null || v === '' || (k === 'total' && !(num(v) > 0)) || (k === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(s(v)));
    if (miss) { if (k !== 'tax') out[k] = 'missing'; return; }
    var l = level(c[k]); if (l) out[k] = l;
  });
  var st = num(o.subtotal), tx = num(o.tax), tt = num(o.total);
  if (tt > 0 && st > 0 && isFinite(tx) && Math.abs(st + tx - tt) > 0.05) out.total = 'low';   /* it does not add up */
  return out;
}
if (W._gcPhoneFile) W._gcPhoneFile.confOf = confOf;
W._gcReceiptPrep = prep;
W._gcReceiptRead = { prep: prep, confOf: confOf, enhance: enhance };
try { console.log('[GC] 🧾 RECEIPTREAD: crumpled / tilted / dim receipts are made upright and clear before they are read (confidence per box)'); } catch (e) {}
})();
