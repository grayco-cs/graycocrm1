/* __GC_PATCH_CARDMATCH__ — 💳 Charges with no receipt (and 🧾 receipts with no charge).   (patch CARDMATCH, tools/patch_CARDMATCH.py)
   Owner 12/19: "Match expenses from credit cards and bank etc with amounts not receipts in accounts and on cards".
   Every company-card charge and bank-account line the CRM has (💳 Import card statement → source "creditcard"; 🏦 Import bank statement →
   source "bank-statement") is matched to a receipt / expense the field or the office posted (a receipt photo, a read receipt, an e-mailed
   receipt …):
     • amount: the same to the cent, or the charge a little more than the receipt (tax / tip: up to 30 % more, the same vendor);
     • date: within 3 days;
     • vendor: the same store however it is written (window._gcSameBuy.vendorKey), else shared words.
   A charge with no receipt is listed so someone gets the receipt; a receipt with no charge (in the dates the statements cover; not cash,
   not a store charge account) is listed the other way round. Nothing is booked, texted or sent: a charge stays the one cost it already is.
   WHERE: Accounting (the money area) → "💳 Charges with no receipt (N)" next to 💳 Import card statement / 🏦 Import bank statement.
   WHO: the money people only (admins, the office, the owner; never while viewing as someone else) — by role, never by name.
   ON EACH CHARGE: card or account (and who holds the card, from 💳 Company cards), date, vendor, amount, "Match to receipt" (a list of
   the receipts with no charge, closest first) and "📷 Add receipt" (the picture is made small, saved to the job's Documents and put on
   the charge). Pure part: window._gcCardMatch.match(charges, receipts) (no I/O). No alert / confirm / prompt. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_CARDMATCH__) return; W.__GC_PATCH_CARDMATCH__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var RI = W.__GC_REAL_SETINTERVAL__ || W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ var v = Math.round(num(n) * 100) / 100; return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymd(v){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function days(a, b){ var x = Date.parse(ymd(a)), y = Date.parse(ymd(b)); return isFinite(x) && isFinite(y) ? Math.abs(Math.round((y - x) / 864e5)) : NaN; }
function warn(e){ try { console.warn('[GC CARDMATCH]', e && e.message || e); } catch (x) {} }

/* ── 1. what is a charge, what is a receipt ── */
var DATE_DAYS = 3, TIP_MAX = 0.30;
function amt(e){ return num(e.amt != null ? e.amt : e.amount); }
function live(e){ return !!e && e.deleted !== true && e.archived !== true && !/^(denied|rejected|void)$/i.test(s(e.status)); }
function isCharge(e){ return live(e) && (low(e.source) === 'creditcard' || low(e.source) === 'bank-statement' || /^CARD:/.test(s(e.id))) && amt(e) > 0 && low(e.type) !== 'refund' && low(e.type) !== 'cardpayment'; }
function isReceipt(e){
  if (!live(e) || isCharge(e) || !(amt(e) > 0)) return false;
  if (e.subInvId || /^(payment|mpo|cardpayment|refund|payroll|income)$/i.test(s(e.type)) || e.isIncome === true) return false;
  return e.receipt === true || !!s(e.receiptRef) || !!s(e.receiptDocId) || !!s(e.mailId) || e.aiRead === true || /receipt|field|e-?mail|mail|photo|drop/i.test(s(e.source));
}
function hasOwnReceipt(c){ return !!(s(c.receiptRef) || s(c.receiptDocId) || s(c.receiptMatchId)); }
function vkey(v){ try { if (W._gcSameBuy && typeof W._gcSameBuy.vendorKey === 'function') return W._gcSameBuy.vendorKey(v); } catch (e) {} return low(v).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 3 && !/^\d+$/.test(w); }).slice(0, 2).join(' '); }
var STOPW = /^(the|inc|llc|co|corp|store|stores|pos|purchase|debit|credit|card|sq|tst|paypal|www|com|and|of|pro|usa|online|payment|recurring)$/;
function words(v){ return low(v).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 3 && !/^\d+$/.test(w) && !STOPW.test(w); }); }
function vendorOf(e){ return s(e.vendor || e.payee || e.desc || e.from); }
/* 0 (different) · 1 (a word shared) · 2 (the same store) */
function vendorSim(a, b){
  var ka = vkey(a), kb = vkey(b);
  if (ka && kb && ka === kb) return 2;
  var wa = words(a), wb = words(b); if (!wa.length || !wb.length) return 0;
  var shared = wa.filter(function(w){ return wb.indexOf(w) >= 0 || wb.some(function(x){ return x.length >= 5 && w.length >= 5 && (x.indexOf(w) === 0 || w.indexOf(x) === 0); }); }).length;
  if (shared >= Math.min(2, Math.min(wa.length, wb.length))) return 2;
  return shared ? 1 : 0;
}
/* one charge ↔ one receipt: null, or { kind: 'exact' | 'tip', days, vendor, score } */
function pairScore(c, r){
  var ca = Math.round(amt(c) * 100), ra = Math.round(amt(r) * 100);
  var d = days(c.date, r.date); if (!(d <= DATE_DAYS)) return null;
  var v = vendorSim(vendorOf(c), vendorOf(r)), kind = '';
  if (Math.abs(ca - ra) <= 1) kind = 'exact';
  else if (ca > ra && ca <= Math.round(ra * (1 + TIP_MAX)) + 1 && v >= 2) kind = 'tip';
  else return null;
  var sc = (kind === 'exact' ? 60 : 30) + (DATE_DAYS - d) * 5 + v * 12;
  return { kind: kind, days: d, vendor: v, score: sc };
}
/* charges + receipts → { matched: [{ charge, receipt, kind, days, vendor, score, by }], noReceipt: [charge], noCharge: [receipt] } */
function match(charges, receipts, opt){
  opt = opt || {};
  var C = arr(charges).filter(isCharge), R = arr(receipts).filter(isReceipt);
  var cUsed = {}, rUsed = {}, out = { matched: [], noReceipt: [], noCharge: [] };
  var rById = {}; R.forEach(function(r){ rById[s(r.id)] = r; });
  /* links a person made (Match to receipt) come first */
  C.forEach(function(c){
    var rid = s(c.receiptMatchId);
    if (rid && rById[rid] && !rUsed[rid]) { cUsed[s(c.id)] = 1; rUsed[rid] = 1; out.matched.push({ charge: c, receipt: rById[rid], kind: 'linked', days: days(c.date, rById[rid].date), vendor: vendorSim(vendorOf(c), vendorOf(rById[rid])), score: 999, by: 'person' }); }
    else if (hasOwnReceipt(c)) { cUsed[s(c.id)] = 1; out.matched.push({ charge: c, receipt: null, kind: 'attached', days: 0, vendor: 2, score: 999, by: 'person' }); }
  });
  R.forEach(function(r){ var cid = s(r.chargeMatchId); if (cid && !rUsed[s(r.id)] && C.some(function(c){ return s(c.id) === cid && cUsed[cid]; })) rUsed[s(r.id)] = 1; });
  var pairs = [];
  C.forEach(function(c){ if (cUsed[s(c.id)]) return; R.forEach(function(r){ if (rUsed[s(r.id)]) return; var p = pairScore(c, r); if (p) pairs.push({ c: c, r: r, p: p }); }); });
  pairs.sort(function(a, b){ return b.p.score - a.p.score || a.p.days - b.p.days; });
  pairs.forEach(function(x){
    var ci = s(x.c.id), ri = s(x.r.id); if (cUsed[ci] || rUsed[ri]) return;
    cUsed[ci] = 1; rUsed[ri] = 1;
    out.matched.push({ charge: x.c, receipt: x.r, kind: x.p.kind, days: x.p.days, vendor: x.p.vendor, score: x.p.score, by: 'auto' });
  });
  out.noReceipt = C.filter(function(c){ return !cUsed[s(c.id)]; }).sort(function(a, b){ return ymd(b.date) < ymd(a.date) ? -1 : 1; });
  /* receipts with no charge: only in the dates the statements cover (± 3 days), not paid cash / on a store charge account */
  var ds = C.map(function(c){ return ymd(c.date); }).filter(Boolean).sort(), lo = ds[0], hi = ds[ds.length - 1];
  out.noCharge = R.filter(function(r){
    if (rUsed[s(r.id)]) return false;
    if (/^(cash|charge|check|account|house)$/i.test(s(r.paidWith))) return false;
    if (opt.allDates) return true;
    if (!lo) return false;
    var dn = Date.parse(ymd(r.date)); return isFinite(dn) && dn >= Date.parse(lo) - DATE_DAYS * 864e5 && dn <= Date.parse(hi) + DATE_DAYS * 864e5;
  }).sort(function(a, b){ return ymd(b.date) < ymd(a.date) ? -1 : 1; });
  return out;
}
/* the receipts to offer for one charge in "Match to receipt": closest first */
function candidates(c, receipts){
  return arr(receipts).filter(isReceipt).map(function(r){
    var d = days(c.date, r.date), diff = Math.abs(amt(c) - amt(r)) / Math.max(1, amt(c));
    return { r: r, k: (isFinite(d) ? d : 99) + diff * 40 - vendorSim(vendorOf(c), vendorOf(r)) * 3 };
  }).sort(function(a, b){ return a.k - b.k; }).slice(0, 40).map(function(x){ return x.r; });
}

/* ── 2. the list (Accounting → 💳 Charges with no receipt) ── */
function crm(){ return W._crm || {}; }
function me(){ try { var u = typeof W._gcMe === 'function' ? W._gcMe() : null; if (u) return u; } catch (e) {} return W._gcMeNow || crm().currentUser || crm().user || {}; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function roleOf(u){ try { if (typeof W._gcRoleOf === 'function') { var r = W._gcRoleOf(u); if (r) return s(r); } } catch (e) {} return s(u.role); }
function moneyPerson(){ var u = me() || {}; if (viewingAs()) return false; return /^(admin|office|owner)/i.test(roleOf(u)) || /office/i.test(s(u.profile)) || low(u.payType) === 'owner'; }
function exps(){ var l = []; try { l = typeof W.__GC_LIVE === 'function' ? W.__GC_LIVE('expenses', crm().expenses || []) : crm().expenses; } catch (e) { l = crm().expenses; } return arr(l); }
function proj(id){ id = s(id); return arr(crm().projects).filter(function(p){ return s(p.id) === id; })[0] || null; }
var CARDS = [];
function loadCards(){
  var P = W._gcPayback;
  try {
    var l = P && typeof P.cards === 'function' ? P.cards() : null;
    if (l) { CARDS = arr(l); return Promise.resolve(CARDS); }
    if (P && typeof P.load === 'function') return Promise.resolve(P.load()).then(function(){ CARDS = arr(P.cards()); return CARDS; }, function(){ return CARDS; });
  } catch (e) { warn(e); }
  return Promise.resolve(CARDS);
}
function cardOf(c){
  var id = s(c.cardId), l4 = (s(c.cardLast4 || c.last4) || (s(c.card).match(/(\d{4})\D*$/) || [])[1] || '');
  var k = CARDS.filter(function(x){ return (id && s(x.id) === id) || (l4 && s(x.last4) === l4); })[0];
  var name = low(c.source) === 'bank-statement' ? ('🏦 ' + (s(c.bankAcct) || 'Bank account')) : ('💳 ' + (s(c.card) || (k ? (s(k.nickname || k.name) || s(k.type)) + (k.last4 ? ' ····' + k.last4 : '') : 'Company card')));
  return { name: name, holder: k ? s(k.holder) : '' };
}
function model(){ var l = exps(); return match(l, l); }
var CSS = '#gc-cm-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px;font:14px Inter,-apple-system,sans-serif;color:#0f172a}' +
  '#gc-cm-ov .cm-card{background:#fff;border-radius:14px;width:min(1040px,100%);padding:16px;box-sizing:border-box;margin-top:8px}#gc-cm-ov h3{margin:0;font:800 18px Inter,-apple-system,sans-serif}#gc-cm-ov h4{margin:16px 0 6px;font:800 15px Inter,-apple-system,sans-serif}' +
  '#gc-cm-ov .cm-sub{color:#64748b;font-size:12.5px;margin:2px 0 8px}#gc-cm-ov .cm-row{display:grid;grid-template-columns:1.3fr .8fr 1.4fr .8fr 2fr;gap:8px;align-items:center;padding:9px 0;border-top:1px solid #e2e8f0}' +
  '#gc-cm-ov .cm-row.r{grid-template-columns:.8fr 1.6fr .8fr 1.4fr 1.2fr}#gc-cm-ov .cm-amt{font-weight:800;text-align:right}#gc-cm-ov .cm-who{display:block;color:#64748b;font-size:12px}' +
  '#gc-cm-ov select,#gc-cm-ov .cm-btn{min-height:38px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#0f172a;font:600 13px Inter,-apple-system,sans-serif;padding:6px 8px;max-width:100%}#gc-cm-ov .cm-btn{cursor:pointer;font-weight:700}' +
  '#gc-cm-ov .cm-acts{display:flex;gap:6px;flex-wrap:wrap}#gc-cm-ov .cm-x{border:1px solid #cbd5e1;background:#fff;border-radius:9px;min-width:40px;min-height:40px;font-size:17px;cursor:pointer}#gc-cm-ov .cm-ok{color:#166534;font-size:12.5px}' +
  '#gc-cm-ov .cm-none{color:#64748b;padding:10px 0}#gc-cm-ov details{margin-top:12px}#gc-cm-ov summary{cursor:pointer;font-weight:700;color:#334155}' +
  '@media (max-width:700px){#gc-cm-ov{padding:0}#gc-cm-ov .cm-card{border-radius:0;margin:0;min-height:100%}#gc-cm-ov .cm-row,#gc-cm-ov .cm-row.r{grid-template-columns:1fr auto;gap:4px 8px}#gc-cm-ov .cm-row>.cm-acts,#gc-cm-ov .cm-row>.cm-wide{grid-column:1/-1}}';
function css(){ if (D.getElementById('gc-cm-css')) return; var st = D.createElement('style'); st.id = 'gc-cm-css'; st.textContent = CSS; D.head.appendChild(st); }
function label(r){ var p = proj(r.pid); return ymd(r.date) + ' · ' + vendorOf(r).slice(0, 30) + ' · ' + money(amt(r)) + (p ? ' · ' + s(p.name).slice(0, 24) : ''); }
function open(){
  if (!moneyPerson()) return null;
  css();
  var old = D.getElementById('gc-cm-ov'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gc-cm-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-pu-own', '1');
  D.body.appendChild(ov);
  draw(ov);
  loadCards().then(function(){ if (ov.isConnected && CARDS.length) draw(ov); });
  ov.addEventListener('click', function(e){
    if (e.target === ov) { ov.remove(); return; }
    var b = e.target.closest && e.target.closest('[data-cm]'); if (!b) return;
    var a = b.getAttribute('data-cm');
    if (a === 'x') ov.remove();
    else if (a === 'add') addReceipt(b.getAttribute('data-id'), ov);
  });
  ov.addEventListener('change', function(e){
    var t = e.target; if (!t || !t.getAttribute || t.getAttribute('data-cm') !== 'link' || !t.value) return;
    link(t.getAttribute('data-id'), t.value).then(function(){ draw(ov); });
  });
  return ov;
}
function draw(ov){ LASTN.at = 0;
  var all = exps(), m = match(all, all), recs = all.filter(isReceipt), freeR = m.noCharge.concat(recs.filter(function(r){ return !m.matched.some(function(x){ return x.receipt && s(x.receipt.id) === s(r.id); }) && m.noCharge.indexOf(r) < 0; }));
  var h = '<div class="cm-card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3>💳 Charges with no receipt</h3><div class="cm-sub">Card and bank charges matched to the receipts in the CRM by amount (or tax / tip), date (± 3 days) and store. Get a receipt for each one left here.</div></div><button type="button" class="cm-x" data-cm="x" aria-label="Close">✕</button></div>';
  h += '<h4 data-cm-sec="noreceipt">💳 Charges with no receipt (' + m.noReceipt.length + ')</h4>';
  if (!m.noReceipt.length) h += '<div class="cm-none">Every card and bank charge has a receipt ✓</div>';
  m.noReceipt.forEach(function(c){
    var cd = cardOf(c), p = proj(c.pid), cands = candidates(c, freeR);
    h += '<div class="cm-row" data-cm-charge="' + esc(c.id) + '"><div>' + esc(cd.name) + (cd.holder ? '<span class="cm-who">held by ' + esc(cd.holder) + '</span>' : '') + '</div><div>' + esc(ymd(c.date)) + '</div><div>' + esc(vendorOf(c)) + (p ? '<span class="cm-who">' + esc(p.name) + '</span>' : '') + '</div><div class="cm-amt">' + money(amt(c)) + '</div>' +
      '<div class="cm-acts"><select data-cm="link" data-id="' + esc(c.id) + '" aria-label="Match to receipt"><option value="">Match to receipt…</option>' + cands.map(function(r){ return '<option value="' + esc(r.id) + '">' + esc(label(r)) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="cm-btn" data-cm="add" data-id="' + esc(c.id) + '">📷 Add receipt</button></div></div>';
  });
  h += '<h4 data-cm-sec="nocharge">🧾 Receipts with no charge (' + m.noCharge.length + ')</h4><div class="cm-sub">Receipts in the dates the statements cover with no card or bank charge for them (paid cash or on a store account are left out).</div>';
  if (!m.noCharge.length) h += '<div class="cm-none">None ✓</div>';
  m.noCharge.forEach(function(r){ var p = proj(r.pid); h += '<div class="cm-row r" data-cm-receipt="' + esc(r.id) + '"><div>' + esc(ymd(r.date)) + '</div><div>' + esc(vendorOf(r)) + '</div><div class="cm-amt">' + money(amt(r)) + '</div><div>' + esc(p ? p.name : 'No job') + '</div><div class="cm-who">' + esc(s(r.by || r.enteredBy) || '') + (s(r.paidWith) ? ' · ' + esc(r.paidWith) : '') + '</div></div>'; });
  h += '<details><summary>✓ Matched (' + m.matched.length + ')</summary>' + m.matched.map(function(x){ var why = x.kind === 'exact' ? 'same amount' : x.kind === 'tip' ? 'tax / tip' : x.kind === 'linked' ? 'matched by hand' : 'receipt added'; return '<div class="cm-row r" data-cm-matched="' + esc(x.charge.id) + '" data-kind="' + x.kind + '"><div>' + esc(ymd(x.charge.date)) + '</div><div>' + esc(vendorOf(x.charge)) + '</div><div class="cm-amt">' + money(amt(x.charge)) + '</div><div>' + (x.receipt ? esc(label(x.receipt)) : '') + '</div><div class="cm-ok">✓ ' + esc(why) + (x.days ? ' · ' + x.days + ' day' + (x.days === 1 ? '' : 's') + ' apart' : '') + '</div></div>'; }).join('') + '</details></div>';
  ov.innerHTML = h;
}
function saveExps(fn){
  return Promise.resolve(W.idbGet ? W.idbGet('expenses') : null).then(null, function(){ return null; }).then(function(list){
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { list = null; } }
    if (!Array.isArray(list) || !list.length) list = exps().slice();
    list = list.map(function(e){ var n = e && fn(e); return n || e; });
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
    return Promise.resolve(W.idbSet ? W.idbSet('expenses', list) : null).then(null, function(){}).then(function(){
      try { if (W._gcHerOwnNow) W._gcHerOwnNow(); if (W._setExpenses) W._setExpenses(list); } catch (e) {}
      try { if (W._crm) W._crm.expenses = list; } catch (e) {}
      try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
      later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
      return list;
    });
  });
}
function link(cid, rid){
  var t = new Date().toISOString(), who = s((me() || {}).name);
  var r0 = exps().filter(function(e){ return s(e.id) === s(rid); })[0] || {};
  return saveExps(function(e){
    if (s(e.id) === s(cid)) return Object.assign({}, e, { receiptMatchId: s(rid), receiptMatchBy: who, receiptMatchAt: t, receiptRef: s(e.receiptRef) || s(r0.receiptRef), updatedAt: t });
    if (s(e.id) === s(rid)) return Object.assign({}, e, { chargeMatchId: s(cid), updatedAt: t });
    return null;
  });
}
function addReceipt(cid, ov){
  var c = exps().filter(function(e){ return s(e.id) === s(cid); })[0]; if (!c) return;
  var i = D.createElement('input'); i.type = 'file'; i.accept = 'image/*,.heic,.heif,application/pdf,.pdf'; i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('data-bp-pick', '1'); i.setAttribute('data-cm-file', cid);
  i.onchange = function(){
    var f = i.files && i.files[0]; try { i.remove(); } catch (e) {} if (!f) return;
    var row = ov && ov.querySelector('[data-cm-charge="' + (W.CSS && W.CSS.escape ? W.CSS.escape(cid) : cid) + '"] .cm-acts'); if (row) row.innerHTML = '<span class="cm-ok">Saving the receipt…</span>';
    var shrink = W._gcPhoneFile && W._gcPhoneFile.shrink ? W._gcPhoneFile.shrink(f) : Promise.resolve(f);
    Promise.resolve(shrink).then(null, function(){ return f; }).then(function(sm){
      if (typeof W._gcStoreFile !== 'function') throw new Error('file storage is not ready yet');
      return W._gcStoreFile(sm, { kind: 'doc', pid: s(c.pid), name: s(sm.name) || 'receipt' }).then(function(m){
        if (!m || !m.ref) throw new Error('no file reference');
        var t = new Date().toISOString(), doc = null;
        if (c.pid && W._gcFP && typeof W._gcFP.addJobDoc === 'function') { doc = { id: 'fdoc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: s(c.pid), projectId: s(c.pid), name: s(sm.name) || 'Receipt', fileName: s(sm.name), cat: 'receipt', tag: 'receipt', kind: 'receipt', type: s(m.type || sm.type), size: m.size || sm.size || 0, ref: m.ref, hash: s(m.hash), uploadedAt: t, by: s((me() || {}).name), source: 'card match', savedAt: t, updatedAt: t }; try { W._gcFP.addJobDoc(doc); } catch (e) { warn(e); } }
        return saveExps(function(e){ return s(e.id) === s(cid) ? Object.assign({}, e, { receipt: true, receiptRef: m.ref, receiptDocId: doc ? doc.id : '', receiptAddedBy: s((me() || {}).name), receiptAddedAt: t, updatedAt: t }) : null; });
      });
    }).then(function(){ if (ov && ov.isConnected) draw(ov); }, function(e){ if (row) row.innerHTML = '<span style="color:#b91c1c">Not saved: ' + esc(e && e.message || e) + '</span>'; });
  };
  D.body.appendChild(i); i.click();
}

/* ── 3. the button, in the money area (Accounting's tool row, next to the statement imports) ── */
function view(){ try { return low(localStorage.getItem('grayco_view')); } catch (e) { return ''; } }
var LASTN = { n: 0, at: 0 };
function paint(){
  var tools = D.querySelector('#gck-root .gck-tools'), b = D.getElementById('gc-cm-btn');
  if (!tools || !moneyPerson() || view() !== 'taxcenter') { if (b) b.remove(); return; }
  var n = LASTN.n; if (Date.now() - LASTN.at > 2500 || !b) { LASTN.at = Date.now(); try { n = LASTN.n = model().noReceipt.length; } catch (e) { warn(e); } }   /* counted at most every 2.5 s */
  if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gc-cm-btn'; b.className = 'gck-btn'; b.setAttribute('data-gc-keep', '1'); b.setAttribute('data-gc-linked', '1'); b.onclick = function(){ open(); }; }
  var t = '💳 Charges with no receipt' + (n ? ' (' + n + ')' : ' ✓');
  if (b.textContent !== t) b.textContent = t;
  var host = D.getElementById('gc-money-acct');
  if (host && host.parentElement === tools) { if (b.parentElement !== host) host.appendChild(b); }
  else if (b.parentElement !== tools) tools.appendChild(b);
}
RI.call(W, function(){ try { if (!D.hidden) paint(); } catch (e) { warn(e); } }, 2500);
/* the Accounting page is drawn on demand: paint when it appears (some timer guards hold back new repeating timers) */
var moT = null;
try { new MutationObserver(function(){ if (moT) return; moT = later(function(){ moT = null; try { if (!D.hidden) paint(); } catch (e) { warn(e); } }, 400); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) { warn(e); }

W._gcCardMatch = { match: match, pairScore: pairScore, vendorSim: vendorSim, isCharge: isCharge, isReceipt: isReceipt, candidates: candidates, open: open, paint: paint, model: model, link: link };
try { console.log('[GC] 💳 CARDMATCH: Accounting → 💳 Charges with no receipt (window._gcCardMatch)'); } catch (e) {}
})();
