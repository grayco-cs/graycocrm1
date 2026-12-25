/* ============================================================================
   GrayCo CRM — OUR ESTIMATE AND THE ADJUSTER'S.   /xactcmp-ui.js   (patch XACTCMP)
   Two slots side by side on the claim's Estimate page; when both are there the comparison opens. Under it "What we can still add": what usually goes with the
   work on both estimates and is on neither, each with the line it comes from. A person ticks what was really done or is really needed; quantity and price come
   only from a file, the drying log or our own estimate, else the person fills them in. Ticked lines go into the supplement request (same approvals as before).
   Staff with claim access only; never in the portal. Nothing is sent from here.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcXactCmpUI) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function m$(v){ return '$' + num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function G(){ return W._gcClaims; }
function canMoney(){ try { return !!W._gcIns4.core.canMoney(); } catch (e) { return false; } }
function day(v){ var d = new Date(v); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); }
var FILES = '.pdf,.xlsx,.csv,.esx,application/pdf', EST = /\.(pdf|xlsx|csv|esx)$/i;
function css(){
  if (D.getElementById('gc-xcu-css')) return; var st = D.createElement('style'); st.id = 'gc-xcu-css';
  st.textContent = '.xcu-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}.xcu-slot{border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px;background:#fff;min-width:0}.xcu-slot.none{border:2px dashed #cfc9be;background:#faf8f4}.xcu-slot h4{margin:0;font-size:16px}.xcu-slot .v{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}.xcu-slot p{margin:0;font-size:14px;line-height:1.4;color:#57534e;overflow-wrap:anywhere}.xcu-slot .b{margin-top:auto;display:flex;gap:8px;flex-wrap:wrap}.xcu-slot .gcbb-btn{min-height:44px}.xcu-slot select{min-height:44px;max-width:100%}' +
    '.xcu-res{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px}.xcu-res b{flex:1;min-width:200px;font-size:17px}.xcu-res .gcbb-btn{min-height:44px}' +
    '.xcu-add{border-top:1px solid var(--line);padding:12px 0;display:grid;grid-template-columns:28px minmax(0,1fr);gap:4px 10px}.xcu-add input[type=checkbox]{width:22px;height:22px;margin:1px 0 0}.xcu-add label.t{font-weight:700;font-size:15px;cursor:pointer}.xcu-add p{margin:0;grid-column:2;font-size:14px;line-height:1.45;color:#57534e}.xcu-add .f{grid-column:2;display:grid;grid-template-columns:minmax(80px,120px) minmax(100px,150px) minmax(0,1fr);gap:8px;margin-top:6px}.xcu-add .f label{font-size:13px;font-weight:600;color:#57534e}.xcu-add .f input{width:100%;box-sizing:border-box;min-height:44px;font-size:16px}.xcu-add .need{color:#8a3b00;font-weight:700}.xcu-add .ph{grid-column:2}' +
    '@media(max-width:640px){.xcu-two{grid-template-columns:1fr}.xcu-add .f{grid-template-columns:1fr 1fr}.xcu-add .f .w{grid-column:1/-1}}';
  (D.head || D.documentElement).appendChild(st);
}

/* ══ 1. THE TWO SLOTS ═════════════════════════════════════════════════════════════════════════════ */
function jobFiles(c){ var P = W._crm || {}, seen = {}; arr(c.estimates).forEach(function(e){ if (e && !e.deleted && e.fileRef) seen[e.fileRef] = 1; }); return arr(c.docs).concat(arr(P.projectDocs).filter(function(d){ return d && s(d.pid || d.projectId) === s(c.projectId); })).filter(function(d){ var ok = d && !d.deleted && d.ref && !seen[d.ref] && EST.test(s(d.name)); if (ok) seen[d.ref] = 1; return ok; }).slice(0, 60); }
function slots(A, c){
  css(); var ch = G().compare.choices(c), $ = canMoney(), files = jobFiles(c), ce = ch.carrier[ch.carrier.length - 1], up = ch.grayco.filter(function(e){ return e.source !== 'builder'; }), ge = (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) || up[up.length - 1] || ch.grayco[0];
  function one(side, name, e, n){
    return '<section class="xcu-slot' + (e ? '' : ' none') + '" data-xside="' + side + '" aria-label="' + name + '"><h4>' + name + '</h4>' + (e ? ($ ? '<span class="v">' + m$(e.totals.rcv) + '</span>' : '') + '<p>' + (e.source === 'builder' ? 'From the Estimate Builder' : 'Version ' + e.version + ', ' + esc(day(e.importedAt))) + (n > 1 ? '. ' + (n - 1) + ' older kept.' : '') + '<br>' + esc(e.fileName || e.label) + '</p>' : '<p>Drop the PDF, Excel or ESX here.</p>') +
      '<div class="b"><label class="gcbb-btn' + (e ? '' : ' pri') + '">' + (e ? 'Add a newer one' : 'Choose the file') + '<input type="file" accept="' + FILES + '" data-a="xcufile" data-side="' + side + '" hidden></label>' + (files.length ? '<select class="gcbb-in" style="width:auto" data-a="xcujob" data-side="' + side + '" aria-label="' + name + ': use a file already on this job"><option value="">Use a file on this job</option>' + files.map(function(d){ return '<option value="' + esc(d.ref) + '">' + esc(s(d.name).slice(0, 70)) + '</option>'; }).join('') + '</select>' : '') + '</div></section>';
  }
  var R = ce && ge ? G().compare.run(c, ce.id, ge.id) : null, u = R ? R.under : 0;
  return (W._gcClaimWay && W._gcClaimWay.threeLines ? W._gcClaimWay.threeLines(c) : '') + '<div class="gcbb-panel xcu"><h3>Our estimate and the adjuster’s</h3><div class="xcu-two">' + one('grayco', 'Our estimate', ge, ch.grayco.length) + one('carrier', 'Adjuster’s estimate', ce, ch.carrier.length) + '</div>' +
    (R ? '<div class="xcu-res"><b>' + (!$ ? 'Both are here.' : u > 0.004 ? 'Theirs is ' + m$(u) + ' lower' : u < -0.004 ? 'Theirs is ' + m$(-u) + ' higher' : 'Both come to the same total') + '</b><button class="gcbb-btn pri" data-a="xcuopen" data-c="' + esc(ce.id) + '" data-g="' + esc(ge.id) + '">See what is different</button></div>' : '') +
    (ch.untagged.length ? '<div class="xcu-res"><b>Whose is it?</b></div>' + ch.untagged.map(function(e){ return '<div class="gcbb-bar" style="margin-top:6px"><span style="flex:1;min-width:160px">Version ' + e.version + ', ' + esc(e.fileName || e.label) + '</span><button class="gcbb-btn" data-a="setside" data-id="' + esc(e.id) + '" data-v="grayco">Ours</button><button class="gcbb-btn" data-a="setside" data-id="' + esc(e.id) + '" data-v="carrier">The adjuster’s</button></div>'; }).join('') : '') + '</div>';
}
/* after a file is in: both there → the comparison, with the newest pair */
function openIf(A, claimId, estId){
  var c = G().get(claimId); if (!c || !A || !A.S) return false; var e = arr(c.estimates).filter(function(x){ return x && x.id === estId && !x.deleted; })[0]; if (!e || !e.side) return false;
  var ch = G().compare.choices(c), up = ch.grayco.filter(function(x){ return x.source !== 'builder'; }), ce = e.side === 'carrier' ? e : ch.carrier[ch.carrier.length - 1], ge = e.side === 'grayco' ? e : (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) || up[up.length - 1] || ch.grayco[0]; if (!ce || !ge) return false;
  A.S.screen = 'compare'; A.S.claimId = claimId; A.S.cmpC = ce.id; A.S.cmpG = ge.id; A.S.err = ''; G().compare.update(claimId, ce.id, ge.id, ticks(c, ce.id, ge.id), true); return true;
}

/* patch INSEND: the draft of the supplement. What is on ours and not on theirs, and where their quantity is short, is ticked once, before a person ticked anything.
   A line that may be the same item is never ticked: it is told. Prices only from our own estimate. */
function leftOut(c, R){ var o = { n: 0, short: 0, ask: 0, keys: [] }; if (!R) return o; R.items.forEach(function(x){ if (x.possible) { o.ask++; return; } if (!(num(x.delta) > 0.004) || x.summary) return; if (x.section === 'missing') { o.n++; o.keys.push(x.key); } else if (x.section === 'qty') { o.short++; o.keys.push(x.key); } }); return o; }
function ticks(c, cId, gId){
  var R = G().compare.run(c, cId, gId), l = leftOut(c, R).keys; if (!l.length || supOn(c)) return null;
  return function(rec){ if (rec.drafted || Object.keys(rec.marks || {}).length) return; rec.drafted = new Date().toISOString(); l.forEach(function(k){ rec.marks[k] = { mark: 'request', auto: true, by: 'CRM', at: rec.drafted }; }); };
}
function supOn(c){ return arr(c.supplements).some(function(x){ return x && x.deleted !== true; }); }
function words(o){ return [o.n ? 'left out ' + o.n + (o.n === 1 ? ' item' : ' items') : '', o.short ? (o.n ? 'has ' : 'has too little on ') + o.short + (o.n ? ' with too little' : '') : ''].filter(Boolean).join(' and '); }
function leftText(c){
  try { var ch = G().compare.choices(c), up = ch.grayco.filter(function(e){ return e.source !== 'builder'; }), ce = ch.carrier[ch.carrier.length - 1], ge = (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) || up[up.length - 1] || ch.grayco[0]; if (!ce || !ge) return '';
    var k = [c.id, ce.id, ge.id, c.updatedAt].join('|'); if (LT.k !== k) { var o = leftOut(c, G().compare.run(c, ce.id, ge.id)); LT = { k: k, t: words(o) ? 'The adjuster ' + words(o) + '.' : '' }; } return LT.t; } catch (e) { return ''; }
}
var LT = { k: '', t: '' };
function draftHtml(c, R){
  css(); var o = leftOut(c, R), rec = R.rec || {}, w = words(o); if (!w && !o.ask) return '';
  return '<div class="gcbb-panel xcu xcu-left" role="status"><h3>' + (w ? 'The adjuster ' + w : 'Nothing is missing for sure') + '</h3><p class="gcbb-csub">' + (w && rec.drafted && !supOn(c) ? 'The CRM ticked ' + (o.n + o.short === 1 ? 'it' : 'them') + ' for the supplement. Take off what we did not do or do not need, then build the supplement. Nothing goes out without your OK. ' : '') + (o.ask ? o.ask + (o.ask === 1 ? ' line is' : ' lines are') + ' not clear: say below if it is the same item.' : '') + '</p></div>';
}
/* the comparison is open: tick the draft once */
function prep(A, c){ c = c && G().get(c.id); var k = c && pair(A); if (!c || !k[0] || !k[1]) return; var f = ticks(c, k[0], k[1]), rec = arr(c.compares).filter(function(x){ return x && x.carrierId === k[0] && x.graycoId === k[1]; })[0]; if (!f || (rec && (rec.drafted || Object.keys(rec.marks || {}).length))) return; return G().compare.update(c.id, k[0], k[1], f, true).then(function(){ A.render(true); }); }

/* ══ 2. WHAT WE CAN STILL ADD ═════════════════════════════════════════════════════════════════════ */
function facts(c){ var T = {}; try { T = G().p2.equipTotals(c); } catch (e) {} var cat = num((/\d/.exec(s(c.waterCategory || c.category || (c.water || {}).category)) || [])[0]); return { drying: arr(c.equipment).length || arr(c.moisture).length ? { days: T.days, monitoringDays: T.monitoringDays } : null, category: cat }; }
function list(c, R){ return W.GCXactCmp ? W.GCXactCmp.more(R.ce, R.ge, facts(c)) : []; }
/* the ticked ones → supplement lines; what still misses a quantity or a price is told, never guessed */
function chosen(c, R){
  var on = (R.rec || {}).adds || {}, out = [], need = [];
  Object.keys(on).forEach(function(k){ var a = on[k]; if (!a || !a.on) return; var q = num(a.qty), p = num(a.price); if (!q || !p) { need.push(a.what); return; } out.push({ key: k, section: 'add', what: 'Not on either estimate', room: a.room, desc: a.what, qty: r2(q), unit: a.unit, price: r2(p), amount: r2(q * p), reason: s(a.note), photos: arr(a.photos).map(function(x){ return s(x.name || x.ref); }), notes: [a.why] }); });
  return { items: out, need: need };
}
function panel(A, c, R){
  css(); var l = list(c, R), on = (R.rec || {}).adds || {}, dup = W.GCXactCmp ? W.GCXactCmp.twice(R.ge) : [], keys = {}; l.forEach(function(x){ keys[x.key] = 1; });
  Object.keys(on).forEach(function(k){ if (on[k].on && !keys[k]) l.push(Object.assign({ key: k }, on[k])); });
  if (!l.length && !dup.length) return '';
  return (dup.length ? '<div class="gcbb-panel"><h3>Twice on our estimate?</h3>' + dup.map(function(p){ return '<p class="gcbb-csub">' + esc(p[0].room) + ': lines ' + esc(p[0].line) + ' and ' + esc(p[1].line) + ' are the same, ' + esc(p[0].desc) + '. Take one out before you send it.</p>'; }).join('') + '</div>' : '') +
    (l.length ? '<div class="gcbb-panel xcu" data-sec="add"><h3>What we can still add <span class="gcbb-tag">' + l.length + '</span></h3><p class="gcbb-csub">Usually part of this work and on neither estimate. Tick only what we did or really need.</p>' + l.map(function(x, i){
      var a = on[x.key] || {}, tick = !!a.on, q = a.qty != null ? a.qty : x.qty || '', p = a.price != null ? a.price : x.price || '', id = 'xcu' + i, k = esc(x.key), ph = A.S.xcuPhoto === x.key;
      return '<div class="xcu-add" data-key="' + k + '"><input type="checkbox" id="' + id + '" data-a="xcutick" data-v="' + k + '"' + (tick ? ' checked' : '') + '><label class="t" for="' + id + '">' + esc(x.what) + ', ' + esc(x.room) + '</label><p>' + esc(x.why) + '</p>' +
        (!tick ? '<p>' + (x.qty ? esc(x.qty + ' ' + x.unit) + ' from ' + esc(x.qtyFrom) : 'Quantity needed') + (canMoney() ? '. ' + (x.price ? m$(x.price) + ' from ' + esc(x.priceFrom) : 'Price needed') : '') + '.</p>' :
          '<div class="f"><label>How much (' + esc(x.unit) + ')<input class="gcbb-in" inputmode="decimal" data-xcu="qty" data-v="' + k + '" value="' + esc(q) + '"></label><label>Price each<input class="gcbb-in" inputmode="decimal" data-xcu="price" data-v="' + k + '" value="' + esc(p) + '"></label><label class="w">What we did or saw<input class="gcbb-in" data-xcu="note" data-v="' + k + '" value="' + esc(a.note) + '"></label></div>' +
          '<p>' + (!num(q) || !num(p) ? '<span class="need">' + (!num(q) && !num(p) ? 'Quantity and price needed' : !num(q) ? 'Quantity needed' : 'Price needed') + '</span> before it can go into the supplement.' : m$(num(q) * num(p)) + (x.priceFrom && num(p) === num(x.price) ? ', price from ' + esc(x.priceFrom) : '')) + '</p>' +
          '<div class="ph">' + arr(a.photos).map(function(z){ return '<span class="gcbb-tag info">' + esc(z.name || 'photo') + '</span> '; }).join('') + '<label class="gcbb-btn sm">Add a photo<input type="file" accept="image/*" data-a="xcuphoto" data-v="' + k + '" data-key="' + k + '" hidden></label></div>') + '</div>';
    }).join('') + '</div>' : '');
}
function pair(A){ return [A.S.cmpC, A.S.cmpG]; }
function setAdd(A, c, key, patch, quiet){
  var k = pair(A), R = G().compare.run(c, k[0], k[1]), x = list(c, R).filter(function(z){ return z.key === key; })[0] || ((R.rec || {}).adds || {})[key]; if (!x) return Promise.resolve();
  return G().compare.update(c.id, k[0], k[1], function(r){ r.adds = r.adds || {}; var a = r.adds[key] || { what: x.what, room: x.room, why: x.why, unit: x.unit, qty: x.qty || '', price: x.price || '', qtyFrom: x.qtyFrom, priceFrom: x.priceFrom }; r.adds[key] = Object.assign({}, a, typeof patch === 'function' ? patch(a) : patch, { at: new Date().toISOString() }); }).then(function(){ if (!quiet) A.render(true); });
}
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X || X.xcuopen) return !!X;
  X.xcufile = function(A, v, t, ev, c){ var f = Array.prototype.slice.call(t.files || []); if (c && f.length) return W._gcXactIn.take(f, { A: A, claimId: c.id, side: t.getAttribute('data-side') }); };
  X.xcujob = function(A, v, t, ev, c){ if (!c || !v) return; var d = jobFiles(c).filter(function(x){ return s(x.ref) === v; })[0]; if (!d) return; A.busy('Opening ' + d.name + '…'); return W._gcXactIn.bytes(d.ref).then(function(b){ A.busy(''); return W._gcXactIn.take([new File([b], d.name, { type: d.type || b.type })], { A: A, claimId: c.id, side: t.getAttribute('data-side') }); }, function(){ A.fail(new Error('The file could not be opened just now. Try again in a minute.')); }); };
  X.xcuopen = function(A, v, t, ev, c){ if (!c) return; A.S.screen = 'compare'; A.S.cmpC = t.getAttribute('data-c'); A.S.cmpG = t.getAttribute('data-g'); A.S.err = ''; A.render(true); return prep(A, c); };
  var co = X.cmpopen; if (co) X.cmpopen = function(A, v, t, ev, c){ var r = co(A, v, t, ev, c); return Promise.resolve(r).then(function(){ return prep(A, c); }); };
  X.xcutick = function(A, v, t, ev, c){ var on = t.checked; return setAdd(A, c, t.getAttribute('data-v'), { on: on }); };
  X.xcuphoto = function(A, v, t, ev, c){ var f = t.files && t.files[0], key = t.getAttribute('data-key'); if (!f || !c) return; A.busy('Saving the photo…'); return W._gcStoreFile(f, { kind: 'photo', pid: c.projectId, name: f.name }).then(function(m){ A.busy(''); return setAdd(A, c, key, function(a){ return { photos: arr(a.photos).concat([{ ref: (m && m.ref) || '', name: f.name }]) }; }); }, function(){ A.busy(''); A.fail(new Error('The photo could not be saved. Try again.')); }); };
  return true;
}
/* quantity, price and note keep themselves when the person leaves the box */
D.addEventListener('change', function(e){
  var t = e.target, f = t && t.getAttribute && t.getAttribute('data-xcu'); if (!f || !G()) return; var root = t.closest('[data-gcbb]'), A = G()._test.apps().filter(function(a){ return a && a.root === root && !a.dead; })[0], c = A && A.cur(); if (!c) return;
  var o = {}; o[f] = f === 'note' ? s(t.value) : s(t.value) === '' ? '' : num(t.value); setAdd(A, c, t.getAttribute('data-v'), o).catch(A.fail);
}, true);
if (!wire()) D.addEventListener('DOMContentLoaded', wire);
W._gcXactCmpUI = { slots: slots, panel: panel, chosen: chosen, openIf: openIf, leftText: leftText, leftOut: leftOut, draftHtml: draftHtml, wire: wire, jobFiles: jobFiles };
})(window, document);
