/* patch SUPPLIERBILLS — who shows on 🏗 Supplier bills → Accounts (owner, live: "these aren't all suppliers, only a couple are").

   The Accounts grid used to list every record on the shared Subs / Vendors list (subs, crews, people, marketing vendors …).
   Now it shows only:
     · companies typed Supplier — signed up on the sub portal as a supplier (portal role "supplier"), or entered in the CRM as a
       Supplier (type / vendorType / cat "Supplier", isSupplier, payeeKind "supplier");
     · any company that already has a supplier bill (open or paid), so nothing disappears.
   Subs are never suppliers (they stay in sub pay); employees never appear. No name guessing.
   "Show all companies" lists the other non-sub companies; Admin / office can "Mark as supplier" / "Not a supplier" (saved on
   the company record) and "＋ Add supplier account" (saved as a Supplier company record).
   No timers, no network calls of its own, no browser dialogs.  API: window._gcSB */
(function(W){
'use strict';
if (W._gcSB) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase().replace(/&amp;/g, '&').replace(/\s+/g, ' '); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function toast(m, bad){ try { if (typeof W._gcToast === 'function') return W._gcToast(m, bad); } catch (e) {} try { console.log('[GC SUPPLIERBILLS] ' + m); } catch (e) {} }
function canEdit(){
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; }
}
function gone(r){
  if (!r || typeof r !== 'object' || r.deleted === true || r.archived === true || r._deleted) return true;
  try { if (r.id && typeof W._gcIsTombstoned === 'function' && (W._gcIsTombstoned('vendors', r.id) || W._gcIsTombstoned('subs', r.id))) return true; } catch (e) {}
  return false;
}
function nameOf(r){ return s(r && (r.company || r.name)).replace(/&amp;/g, '&'); }
/* the Subs / Vendors list is one list in the CRM (keys "vendors" and "subs") */
function companies(){
  var seen = {}, out = [];
  arr(crm().vendors).concat(arr(crm().subs)).forEach(function(r){
    if (gone(r)) return; var k = s(r.id) || ('n:' + low(nameOf(r))); if (!nameOf(r) || seen[k]) return; seen[k] = 1; out.push(r);
  });
  return out;
}
function employeeNames(){
  var o = {};
  arr(crm().users).forEach(function(u){ if (u && u.name) o[low(u.name)] = 1; });
  try { arr(W._gcPayrollProfiles).forEach(function(p){ if (p && (p.name || p.emp)) o[low(p.name || p.emp)] = 1; }); } catch (e) {}
  return o;
}
var SUPRX = /^suppliers?$/i;
/* 'employee' | 'sub' | 'supplier' | 'other' — from what is saved on the record, never from the name */
function kindOf(r, emps){
  if (!r) return 'other';
  var n = low(nameOf(r));
  if (r.isEmployee === true || r.isStaff === true || /^(employee|staff)$/i.test(s(r.type || r.kind)) || (emps && emps[n])) return 'employee';
  if (r.supplierNo === true || low(r.payeeKind) === 'notsupplier') return r.isSub === true || low(r.payeeKind) === 'sub' ? 'sub' : 'other';
  if (r.isSub === true || low(r.payeeKind) === 'sub') return 'sub';
  var P = r.portal || {};
  if (low(r.payeeKind) === 'supplier' || r.isSupplier === true || r.supplier === true || SUPRX.test(s(r.type)) || SUPRX.test(s(r.vendorType))
      || SUPRX.test(s(r.cat)) || SUPRX.test(s(r.kind)) || low(P.role) === 'supplier' || low(P.acctType) === 'supplier' || low(r.portalRole) === 'supplier'
      || low(r.acctType) === 'supplier') return 'supplier';
  if (r.isSub === undefined && (s(r.trade) || /^sub/i.test(s(r.cat)) || /^sub/i.test(s(r.type)))) return 'sub';
  return 'other';
}
function recByName(name){ var k = low(name); if (!k) return null; return companies().filter(function(r){ return low(nameOf(r)) === k || low(r.name) === k || low(r.company) === k; })[0] || null; }

async function invs(){ try { var v = await W.idbGet('invs'); return arr(v); } catch (e) { return []; } }
function view(){ try { return sessionStorage.getItem('gc_sb_showall') === '1'; } catch (e) { return false; } }

/* accts: what _gcSupplierAccounts gave (names from the list + bills, with what is owed) → the cards to show */
async function prepare(accts){
  var emps = employeeNames(), billed = {}, L = await invs();
  L.forEach(function(iv){ if (iv && low(iv.type) === 'supplier' && low(iv.status) !== 'void') { var k = low(iv.supplier || iv.vendor || iv.sub); if (k) billed[k] = 1; } });
  var by = {}; arr(accts).forEach(function(a){ if (a && a.name) by[low(a.name)] = a; });
  /* suppliers on the list that _gcSupplierAccounts did not carry */
  companies().forEach(function(r){ var k = low(nameOf(r)); if (!by[k] && kindOf(r, emps) === 'supplier') by[k] = { name: nameOf(r), account: s(r.account || r.acct || r.accountNo), terms: s(r.terms), owed: 0, overdue: 0, bills: 0, nextDue: '' }; });
  var all = !!view(), shown = [], hidden = 0, nSup = 0;
  Object.keys(by).forEach(function(k){
    var a = by[k], r = recByName(a.name), kind = r ? kindOf(r, emps) : (emps[k] ? 'employee' : 'other');
    a.kind = kind; a.hasBills = !!billed[k]; a.recId = r ? s(r.id) : '';
    if (kind === 'employee' && !a.hasBills) return;
    if (kind === 'sub' && !a.hasBills) return;
    if (kind === 'supplier') nSup++;
    if (kind === 'supplier' || a.hasBills) { shown.push(a); return; }
    hidden++; if (all) { a.dim = true; shown.push(a); }
  });
  shown.sort(function(x, y){ return (y.owed - x.owed) || ((x.dim ? 1 : 0) - (y.dim ? 1 : 0)) || x.name.localeCompare(y.name); });
  return { list: shown, hidden: hidden, showAll: all, nSup: nSup, edit: canEdit() };
}

function money(v){ var x = parseFloat(v); if (isNaN(x)) x = 0; return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
var BTN = 'border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:7px;padding:5px 10px;font-weight:700;font-size:11.5px;cursor:pointer';
function html(V){
  if (!V) return '';
  var h = '<div data-sb-accts style="padding:12px 20px 6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
    + '<div style="font-size:13.5px;font-weight:800">Accounts</div>'
    + '<label style="font-size:12px;color:#475569;display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" data-sb-act="showall"' + (V.showAll ? ' checked' : '') + '> Show all companies' + (V.hidden ? ' (' + V.hidden + ' not suppliers)' : '') + '</label>'
    + (V.edit ? '<button type="button" data-sb-act="addacct" style="margin-left:auto;' + BTN + '">＋ Add supplier account</button>' : '')
    + '</div>';
  if (!V.list.length) {
    h += '<div data-sb-empty style="padding:2px 20px 10px;font-size:12.5px;color:#64748b">No company is marked Supplier yet.'
      + (V.edit ? ' Use ＋ Add supplier account, or tick Show all companies and use ⋯ → Mark as supplier.' : ' Admin or the office can mark suppliers.') + '</div>';
    return h;
  }
  h += '<div style="padding:0 20px 8px;display:flex;gap:8px;flex-wrap:wrap">' + V.list.map(function(a){
    var tag = a.kind === 'supplier' ? '' : a.dim ? '<div style="font-size:10.5px;color:#64748b">not a supplier</div>'
      : '<div style="font-size:10.5px;color:#b45309">has supplier bills · not marked supplier</div>';
    return '<div data-sb-card="' + esc(a.name) + '" data-sb-kind="' + esc(a.kind) + '" style="position:relative;border:1px solid #e2e8f0;border-radius:9px;padding:8px 12px;min-width:150px' + (a.dim ? ';background:#f8fafc;opacity:.8' : '') + '">'
      + (V.edit && a.kind !== 'sub' && a.kind !== 'employee' ? '<button type="button" data-sb-act="menu" aria-label="More" style="position:absolute;top:4px;right:4px;border:none;background:none;cursor:pointer;font-size:15px;color:#64748b;padding:0 4px">⋯</button>' : '')
      + '<div style="font-weight:800;font-size:12.5px;padding-right:16px">' + esc(a.name) + '</div>'
      + (a.account ? '<div style="font-size:10.5px;color:#64748b">acct ' + esc(a.account) + '</div>' : '')
      + tag
      + '<div style="font-size:13px;font-weight:800;margin-top:3px' + (a.overdue ? ';color:#b91c1c' : '') + '">' + money(a.owed) + '</div>'
      + '<div style="font-size:10.5px;color:#64748b">' + (a.bills || 0) + ' open' + (a.nextDue ? ' · next ' + esc(a.nextDue) : '') + '</div>'
      + '</div>';
  }).join('') + '</div>';
  return h;
}

/* ── saving the type on the company record ── */
function patchRec(id, name, fn){
  var k = low(name), at = nowIso(), hit = false;
  var map = function(prev){ return arr(prev).map(function(r){ if (r && ((id && s(r.id) === s(id)) || (!id && (low(r.name) === k || low(r.company) === k)))) { hit = true; var q = Object.assign({}, r); fn(q); q.updatedAt = at; q.savedAt = at; return q; } return r; }); };
  try { if (Array.isArray(crm().vendors)) W._crm.vendors = map(crm().vendors); } catch (e) {}
  try { if (Array.isArray(crm().subs) && crm().subs !== crm().vendors) W._crm.subs = map(crm().subs); } catch (e) {}
  try { if (typeof W._setVendors === 'function') W._setVendors(function(prev){ return map(Array.isArray(prev) ? prev : crm().vendors); }); } catch (e) {}
  return hit;
}
function setSupplier(name, yes){
  if (!canEdit()) { toast('Only Admin or the office can change this.', true); return false; }
  var r = recByName(name), who = r ? (W._gcMeNow && W._gcMeNow.name) || '' : '';
  if (r && r.isSub === true && yes) { toast('“' + name + '” is a sub — subs are paid in sub pay, not as suppliers.', true); return false; }
  if (!r) {
    if (!yes) return true;
    return addAccount({ name: name });
  }
  patchRec(r.id, name, function(q){
    if (yes) { q.isSupplier = true; q.vendorType = 'Supplier'; q.payeeKind = 'supplier'; delete q.supplierNo; if (q.isSub === undefined) q.isSub = false; }
    else {
      q.isSupplier = false; q.supplierNo = true; if (low(q.payeeKind) === 'supplier') q.payeeKind = 'notsupplier';
      if (SUPRX.test(s(q.vendorType))) q.vendorType = ''; if (SUPRX.test(s(q.type))) q.type = ''; if (SUPRX.test(s(q.cat))) q.cat = '';
    }
    q.supplierSetBy = who; q.supplierSetAt = nowIso();
  });
  return true;
}
function addAccount(o){
  if (!canEdit()) { toast('Only Admin or the office can add a supplier account.', true); return false; }
  var name = s(o && o.name); if (!name) return false;
  var r = recByName(name);
  if (r) {
    if (r.isSub === true) { toast('“' + name + '” is a sub — subs are paid in sub pay, not as suppliers.', true); return false; }
    patchRec(r.id, name, function(q){
      q.isSupplier = true; q.vendorType = 'Supplier'; q.payeeKind = 'supplier'; delete q.supplierNo; if (q.isSub === undefined) q.isSub = false;
      if (s(o.account) && !s(q.account)) q.account = s(o.account); if (s(o.terms) && !s(q.terms)) q.terms = s(o.terms);
      if (s(o.contact) && !s(q.contact)) q.contact = s(o.contact); if (s(o.email) && !s(q.email)) q.email = s(o.email); if (s(o.phone) && !s(q.phone)) q.phone = s(o.phone);
    });
    return true;
  }
  var at = nowIso();
  var rec = { id: 'VSUP' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: name, company: name,
    account: s(o.account), terms: s(o.terms), contact: s(o.contact), email: s(o.email), phone: s(o.phone),
    type: 'Supplier', vendorType: 'Supplier', cat: 'Supplier', isSupplier: true, isSub: false, payeeKind: 'supplier', active: true,
    createdAt: at, updatedAt: at, savedAt: at, addedBy: (W._gcMeNow && W._gcMeNow.name) || '', source: 'Supplier bills' };
  try { if (Array.isArray(crm().vendors)) W._crm.vendors = crm().vendors.concat([rec]); } catch (e) {}
  try { if (typeof W._setVendors === 'function') W._setVendors(function(prev){ var p = Array.isArray(prev) ? prev : []; return p.some(function(x){ return x && x.id === rec.id; }) ? p : p.concat([rec]); }); } catch (e) {}
  return true;
}

/* ── small in-page modals (never alert / confirm / prompt) ── */
function modal(inner, z){
  var ov = D.createElement('div'); ov.setAttribute('data-sb-modal', '1');
  ov.style.cssText = 'position:fixed;inset:0;z-index:' + (z || 2147483545) + ';background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Arial,sans-serif';
  ov.innerHTML = '<div style="background:#fff;color:#0f172a;border-radius:12px;width:min(440px,96vw);max-height:92vh;overflow:auto;padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.3)">' + inner + '</div>';
  D.body.appendChild(ov); return ov;
}
var IN = 'width:100%;box-sizing:border-box;padding:9px;border:1px solid #cbd5e1;border-radius:7px;font-size:13px';
function ask(label, def){
  return new Promise(function(res){
    var ov = modal('<div style="font-weight:800;font-size:15px;margin-bottom:8px">' + esc(label) + '</div>'
      + '<input data-sb-in style="' + IN + '" value="' + esc(def || '') + '">'
      + '<div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end"><button type="button" data-sb-no style="' + BTN + ';padding:9px 14px">Cancel</button>'
      + '<button type="button" data-sb-yes style="border:none;background:#166534;color:#fff;border-radius:7px;padding:9px 16px;font-weight:800;cursor:pointer">OK</button></div>');
    var i = ov.querySelector('[data-sb-in]'); try { i.focus(); } catch (e) {}
    function done(v){ ov.remove(); res(v); }
    ov.querySelector('[data-sb-no]').onclick = function(){ done(null); };
    ov.querySelector('[data-sb-yes]').onclick = function(){ done(i.value); };
    i.addEventListener('keydown', function(e){ if (e.key === 'Enter') done(i.value); if (e.key === 'Escape') done(null); });
  });
}
function sure(label, yes){
  return new Promise(function(res){
    var ov = modal('<div style="font-weight:800;font-size:15px;margin-bottom:12px">' + esc(label) + '</div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-sb-no style="' + BTN + ';padding:9px 14px">Cancel</button>'
      + '<button type="button" data-sb-yes style="border:none;background:#b91c1c;color:#fff;border-radius:7px;padding:9px 16px;font-weight:800;cursor:pointer">' + esc(yes || 'Yes') + '</button></div>');
    ov.querySelector('[data-sb-no]').onclick = function(){ ov.remove(); res(false); };
    ov.querySelector('[data-sb-yes]').onclick = function(){ ov.remove(); res(true); };
  });
}
function addForm(){
  var f = function(l, k, ph){ return '<label style="display:block;font-size:11px;font-weight:700;margin:8px 0 3px">' + l + '</label><input data-sb-f="' + k + '" placeholder="' + esc(ph || '') + '" style="' + IN + '">'; };
  var ov = modal('<div style="font-weight:800;font-size:16px">＋ Add supplier account</div>'
    + '<div style="font-size:12px;color:#64748b;margin-top:2px">Saved as a Supplier company on the Vendors list.</div>'
    + f('Company name', 'name', '') + f('Account #', 'account', 'optional') + f('Terms', 'terms', 'e.g. Net 30') + f('Contact', 'contact', 'optional')
    + '<div data-sb-msg style="color:#b91c1c;font-size:12px;font-weight:700;min-height:16px;margin-top:6px"></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-sb-no style="' + BTN + ';padding:9px 14px">Cancel</button>'
    + '<button type="button" data-sb-yes style="border:none;background:#166534;color:#fff;border-radius:7px;padding:9px 16px;font-weight:800;cursor:pointer">Save supplier</button></div>');
  var g = function(k){ var el = ov.querySelector('[data-sb-f="' + k + '"]'); return el ? s(el.value) : ''; };
  ov.querySelector('[data-sb-no]').onclick = function(){ ov.remove(); };
  ov.querySelector('[data-sb-yes]').onclick = function(){
    if (!g('name')) { ov.querySelector('[data-sb-msg]').textContent = 'Type the supplier\'s name.'; return; }
    if (addAccount({ name: g('name'), account: g('account'), terms: g('terms'), contact: g('contact') })) { ov.remove(); toast('✅ ' + g('name') + ' added as a supplier.'); reopen(); }
  };
  try { ov.querySelector('[data-sb-f="name"]').focus(); } catch (e) {}
  return ov;
}
function reopen(){ try { var o = D.getElementById('_sbOv'); if (o) o.remove(); } catch (e) {} if (typeof W._gcOpenSupplierBills === 'function') W._gcOpenSupplierBills(); }

function wire(ov){
  if (!ov || ov.__sbWired) return; ov.__sbWired = true;
  ov.addEventListener('change', function(e){
    var t = e.target; if (!t || !t.getAttribute || t.getAttribute('data-sb-act') !== 'showall') return;
    try { sessionStorage.setItem('gc_sb_showall', t.checked ? '1' : ''); } catch (x) {} reopen();
  });
  ov.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('[data-sb-act]') : null; if (!t) return;
    var act = t.getAttribute('data-sb-act');
    if (act === 'addacct') { e.stopPropagation(); addForm(); return; }
    if (act === 'menu') {
      e.stopPropagation();
      var card = t.closest('[data-sb-card]'), old = ov.querySelector('[data-sb-menu]'); if (old) { var same = old.parentNode === card; old.remove(); if (same) return; }
      var isSup = card.getAttribute('data-sb-kind') === 'supplier', m = D.createElement('div'); m.setAttribute('data-sb-menu', '1');
      m.style.cssText = 'position:absolute;top:24px;right:4px;z-index:3;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.15);padding:4px';
      m.innerHTML = '<button type="button" data-sb-act="' + (isSup ? 'notsup' : 'mksup') + '" style="display:block;white-space:nowrap;border:none;background:none;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;color:#0f172a">' + (isSup ? 'Not a supplier' : 'Mark as supplier') + '</button>';
      card.appendChild(m); return;
    }
    if (act === 'mksup' || act === 'notsup') {
      e.stopPropagation();
      var nm = t.closest('[data-sb-card]').getAttribute('data-sb-card');
      if (setSupplier(nm, act === 'mksup')) { toast(act === 'mksup' ? '✅ ' + nm + ' is marked as a supplier.' : nm + ' is no longer marked as a supplier.'); reopen(); }
    }
  });
}

/* names for the Add a bill company picker: suppliers + anyone already billed (all names when nothing is typed yet) */
function pickNames(names, billed){
  var emps = employeeNames(), keep = {};
  companies().forEach(function(r){ if (kindOf(r, emps) === 'supplier') keep[nameOf(r)] = 1; });
  return Object.keys(keep).concat(Object.keys(names || {}).filter(function(n){ var r = recByName(n); return !r || (billed && billed[n]) || kindOf(r, emps) === 'supplier'; }))
    .filter(function(v, i, a){ return a.indexOf(v) === i; }).sort();
}

W._gcSB = { kindOf: kindOf, companies: companies, prepare: prepare, html: html, wire: wire, setSupplier: setSupplier, addAccount: addAccount,
  ask: ask, sure: sure, pickNames: pickNames, canEdit: canEdit };
})(window);
