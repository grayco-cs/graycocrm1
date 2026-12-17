/* ============================================================================
   GrayCo — 🏠 HOME RECORD & SELECTIONS, the staff side (patch HOMESEL, owner 12/17).   homesel-ui.js (loaded by index.html)
   • The job's Customer portal card gets "🏠 Home record & selections" (admin, the office, an estimator, the job's PM / APM —
     by role, never a name; supers and crew do not get it: they see no money).
   • The sheet: the house's record (every job at this address for this customer shares it), room by room, with prices;
     "👉 Please choose / please OK" requests — photos / screenshots of samples, products, colors — each option with a price that
     is STAFF-ONLY unless "Show price to customer" is ticked (off by default; the server strips it otherwise). A price typed on
     an option or an entry adds / refreshes that product in the 📚 Product library (price, unit, vendor, date, photo), so the
     product list grows; "Pick from the product list" pre-fills an option.
   • ⏳ "Price from <Mon YYYY> — verify or keep": any product whose price is over 6 months old — on the options, the entries,
     the sheet's "Prices to check" list and every row of the 📚 Product library — with ✅ Keep (stamps the date, records who)
     and ✏️ Update. Never on the customer side. Never a made-up price.
   • A customer's 💬 question arrives in 💬 Messages with a 🔔 (server); answer it here or in Messages. Nothing is e-mailed or
     texted by this screen. No timers: the record is read when the sheet opens.
   Everything goes through /.netlify/functions/homesel (staff sign-in).   Console: _gcHomeSelStaff.open(pid)  .status()
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_HOMESEL__) return; W.__GC_PATCH_HOMESEL__ = true;
var HS = W.GCHomeSel, CHX = W._gcCH, I = CHX && CHX._i;
if (!HS || !I) { try { console.warn('[GC] HOMESEL: homesel-core.js or patch CH is missing — off.'); } catch (e) {} return; }
var FN = '/.netlify/functions/homesel', GOLD = '#D4A017', INK = '#14202E', MUTE = '#55626F', GRAY = '#374151', GREEN = '#1D5E2C', AMBER = '#8A5A00';
var S = { opened: 0, saved: 0, kept: 0, updated: 0, err: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ n = Number(n); return isFinite(n) ? '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''; }
function toast(m, bg){ try { I.toast(m, bg); } catch (e) {} }
function crm(){ return W._crm || {}; }
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function meUser(){ var em = myEmail(); return arr(crm().users).filter(function(u){ return low(u.email) === em; })[0] || {}; }
function isOffice(){ try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function me(){ var u = meUser(); return { role: s(u.role), profile: s(u.profile), name: s(u.name), email: myEmail(), isAdmin: I.isAdmin(), isOffice: isOffice() }; }
function canSee(p){ return HS.canStaff(me(), p || {}); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function call(body){
  var hd = { 'Content-Type': 'application/json' }, t = token(); if (t) hd.Authorization = 'Bearer ' + t;
  return W.fetch(FN, { method: 'POST', headers: hd, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No connection — try again.' }; });
}
var BTN = 'min-height:44px;border-radius:10px;border:1px solid ' + GRAY + ';background:#fff;color:' + GRAY + ';font-weight:700;font-size:14px;cursor:pointer;padding:0 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:inherit';
var BTNG = BTN + ';background:' + GOLD + ';border-color:' + GOLD + ';color:#1F1A0E';
var BTNS = BTN + ';min-height:36px;font-size:13px;padding:0 10px';
(function css(){
  if (D.getElementById('gchs-staff-css')) return;
  var st = D.createElement('style'); st.id = 'gchs-staff-css';
  st.textContent = '.gchsx-ov{position:fixed;inset:0;z-index:100075;background:rgba(20,32,46,.55);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,sans-serif;box-sizing:border-box}'
    + '@media(min-width:760px){.gchsx-ov{align-items:center}.gchsx-box{border-radius:18px!important}}'
    + '.gchsx-box{background:#fff;color:' + INK + ';width:100%;max-width:760px;max-height:calc(100% - 10px);overflow-y:auto;-webkit-overflow-scrolling:touch;border-radius:18px 18px 0 0;padding:0 16px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box}'
    + '.gchsx-head{position:sticky;top:0;z-index:2;background:#fff;display:flex;align-items:center;gap:8px;padding:12px 0 8px;border-bottom:1px solid #EFEAE0;margin-bottom:6px}'
    + '.gchsx-title{flex:1;min-width:0;font-size:17px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.gchsx-x{min-width:44px;min-height:44px;border-radius:22px;border:1px solid #E2DCCD;background:#F7F4EC;font-size:18px;cursor:pointer;color:' + INK + '}'
    + '.gchsx-sec{border:1px solid #EFEAE0;border-radius:14px;padding:12px;margin:10px 0;display:flex;flex-direction:column;gap:8px;min-width:0}'
    + '.gchsx-sec h3{margin:0;font-size:15px}.gchsx-mute{font-size:13px;color:' + MUTE + '}'
    + '.gchsx-age{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;font-weight:700;color:' + AMBER + ';background:#FCF0CF;border:1px solid #F0D98C;border-radius:999px;padding:3px 4px 3px 10px}'
    + '.gchsx-age button{min-height:28px;border-radius:999px;border:1px solid #D9C27A;background:#fff;font:700 12px Inter,-apple-system,sans-serif;padding:0 8px;cursor:pointer;color:' + INK + '}'
    + '.gchsx-row{display:flex;gap:10px;align-items:flex-start;border-top:1px solid #F2EEE5;padding-top:8px;min-width:0}'
    + '.gchsx-th{width:56px;height:56px;flex:0 0 56px;border-radius:10px;object-fit:cover;background:#F1ECE1;display:flex;align-items:center;justify-content:center;font-size:22px}'
    + '.gchsx-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}'
    + '.gchsx-opt{border:2px solid #E2DCCD;border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:4px;min-width:0;font-size:13px}.gchsx-opt.on{border-color:' + GREEN + ';background:#EEF7EF}'
    + '.gchsx-opt img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:#F1ECE1}'
    + '.gchsx-tag{font-size:11px;font-weight:800;border-radius:999px;padding:2px 8px;background:#F1ECE1;color:#5A4A1E;white-space:nowrap}.gchsx-tag.pub{background:#E3F1E5;color:' + GREEN + '}'
    + '.gchsx-f{display:grid;grid-template-columns:1fr 1fr;gap:8px}.gchsx-f .full{grid-column:1/-1}@media(max-width:560px){.gchsx-f{grid-template-columns:1fr}}'
    + '.gchsx-f label{font-size:12px;font-weight:700;color:' + GRAY + ';display:flex;flex-direction:column;gap:3px;min-width:0}'
    + '.gchsx-ov input,.gchsx-ov select,.gchsx-ov textarea{font:inherit;font-size:16px;min-height:42px;border:1px solid #C9C2B2;border-radius:10px;padding:6px 10px;box-sizing:border-box;width:100%;background:#fff;color:' + INK + '}'
    + '.gchsx-ov textarea{min-height:64px}.gchsx-ov input[type=checkbox]{width:22px;min-height:22px}'
    + '.gchsx-optf{border:1px dashed #D9D2C3;border-radius:12px;padding:8px}.gchsx-pics{display:flex;gap:6px;flex-wrap:wrap}.gchsx-pics img{width:52px;height:52px;object-fit:cover;border-radius:8px}'
    + '.gchsx-msg{font-size:14px;font-weight:700;color:' + GREEN + '}.gchsx-msg.bad{color:#991b1b}'
    + '.gchsx-thread div{font-size:13px;background:#F6F2E8;border-radius:10px;padding:6px 8px;margin-top:4px;overflow-wrap:anywhere}';
  D.head.appendChild(st);
})();

/* ── the ⏳ chip (staff only): ✅ Keep / ✏️ Update ── */
function ageChip(label, libId){
  if (!label) return '';
  return '<span class="gchsx-age" data-age="' + esc(libId || '') + '">' + esc(label) + (libId ? ' <button type="button" data-keep="' + esc(libId) + '">✅ Keep</button><button type="button" data-upd="' + esc(libId) + '">✏️ Update</button>' : '') + '</span>';
}
function wireAge(root, after){
  Array.prototype.forEach.call(root.querySelectorAll('[data-keep]'), function(b){ if (b.__hs) return; b.__hs = 1; b.onclick = function(ev){ ev.stopPropagation(); ev.preventDefault(); keep(b.getAttribute('data-keep'), b, after); }; });
  Array.prototype.forEach.call(root.querySelectorAll('[data-upd]'), function(b){ if (b.__hs) return; b.__hs = 1; b.onclick = function(ev){ ev.stopPropagation(); ev.preventDefault(); updForm(b.getAttribute('data-upd'), b.closest('.gchsx-age'), after); }; });
}
function keep(id, btn, after){
  if (btn) btn.disabled = true;
  call({ action: 'price-keep', libId: id }).then(function(j){
    if (!j.ok) { if (btn) btn.disabled = false; toast(j.error || 'Could not keep it.', '#991b1b'); return; }
    S.kept++; toast('✅ Price kept — dated today.');
    var chip = btn && btn.closest('.gchsx-age'); if (chip) chip.outerHTML = '<span class="gchsx-tag pub">✅ Price kept today</span>';
    pullLib(); if (after) after();
  });
}
function updForm(id, chip, after){
  if (!chip) return;
  var rec = arr(I.LIB && I.LIB.list).filter(function(r){ return r.id === id; })[0] || {};
  chip.innerHTML = '<input type="text" inputmode="decimal" aria-label="New price" placeholder="New price" value="' + esc(rec.price != null ? rec.price : '') + '" style="width:110px;min-height:30px;font-size:14px">'
    + '<input type="text" aria-label="Unit" placeholder="unit" value="' + esc(rec.unit || '') + '" style="width:70px;min-height:30px;font-size:14px"><button type="button" data-go="1">Save</button>';
  var go = chip.querySelector('[data-go]'), ins = chip.querySelectorAll('input');
  go.onclick = function(ev){
    ev.stopPropagation(); ev.preventDefault();
    if (HS.num(ins[0].value) == null) { toast('Type the new price.', '#991b1b'); return; }
    go.disabled = true;
    call({ action: 'price-update', libId: id, price: ins[0].value, unit: ins[1].value }).then(function(j){
      if (!j.ok) { go.disabled = false; toast(j.error || 'Could not save it.', '#991b1b'); return; }
      S.updated++; toast('✏️ Price updated — the old one is kept in its history.');
      chip.outerHTML = '<span class="gchsx-tag pub">✏️ ' + esc(money(j.rec && j.rec.price)) + ' — today</span>';
      pullLib(); if (after) after();
    });
  };
}
function pullLib(){ try { if (I.LIB && I.LIB.pull) I.LIB.pull(true); } catch (e) {} }

/* ── the 📚 Product library rows get the ⏳ chip too (patch CH paints, then calls hooks.hydrate) ── */
var HOOKS = I.hooks || {}, prevHydrate = HOOKS.hydrate;
HOOKS.hydrate = function(root){
  try { if (prevHydrate) prevHydrate(root); } catch (e) {}
  try {
    if (!root || !root.querySelectorAll || !HS.canPrice(me())) return;
    var by = {}; arr(I.LIB && I.LIB.list).forEach(function(r){ by[r.id] = r; });
    Array.prototype.forEach.call(root.querySelectorAll('[data-id],[data-jump]'), function(el){
      var id = el.getAttribute('data-id') || el.getAttribute('data-jump'), r = by[id]; if (!r || r.removed) return;
      var row = el.hasAttribute('data-id') ? el : el.parentNode; if (!row || row.querySelector('.gchsx-age')) return;
      var a = HS.priceAge(r, Date.now()); if (!a) return;
      var w = D.createElement('div'); w.style.cssText = 'flex-basis:100%;margin-top:4px'; w.innerHTML = ageChip(a.label, r.id);
      row.style.flexWrap = 'wrap'; row.appendChild(w);
    });
    wireAge(root);
  } catch (e) {}
};

/* ── the sheet ── */
var ST = {};   /* pid → the server's staff view */
function sheet(title){
  var old = D.getElementById('gchs-staff'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gchs-staff'; ov.className = 'gchsx-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title);
  ov.innerHTML = '<div class="gchsx-box"><div class="gchsx-head"><div class="gchsx-title">' + esc(title) + '</div><button type="button" class="gchsx-x" aria-label="Close">✕</button></div><div class="gchsx-body"></div></div>';
  D.body.appendChild(ov);
  var close = function(){ ov.remove(); };
  ov.querySelector('.gchsx-x').onclick = close;
  ov.addEventListener('click', function(ev){ if (ev.target === ov) close(); });
  return { ov: ov, body: ov.querySelector('.gchsx-body'), close: close };
}
function open(pid){
  var p = I.proj(pid); if (!p) { toast('Open a job first.', '#991b1b'); return null; }
  if (!canSee(p)) { toast('The home record is kept by an admin, the office, an estimator or the job’s PM / APM.', '#991b1b'); return null; }
  S.opened++;
  var sh = sheet('🏠 Home record & selections — ' + (s(p.name) || 'job'));
  sh.pid = String(pid); sh.form = null; sh.reqForm = null; sh.msg = '';
  sh.body.innerHTML = '<div class="gchsx-mute" style="padding:14px 0">Loading the home record…</div>';
  load(sh);
  return sh;
}
function load(sh){
  return call({ action: 'staff-get', projectId: sh.pid }).then(function(j){
    if (!D.body.contains(sh.ov)) return;
    if (!j.ok) { S.err = s(j.error); sh.body.innerHTML = '<div class="gchsx-msg bad" style="padding:14px 0">' + esc(j.error || 'Could not open the home record.') + '</div>'; return; }
    ST[sh.pid] = j; paint(sh);
  });
}
function th(url, alt){ return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener"><img class="gchsx-th" src="' + esc(url) + '" alt="' + esc(alt || '') + '"></a>' : '<div class="gchsx-th" aria-hidden="true">🎨</div>'; }
function priceBits(x){
  if (x.price == null) return '';
  return '<b>' + esc(money(x.price)) + (x.unit ? ' / ' + esc(x.unit) : '') + '</b>' + (x.vendor ? ' · ' + esc(x.vendor) : '') + ' <span class="gchsx-tag' + (x.showPrice ? ' pub' : '') + '">' + (x.showPrice ? '👁 customer sees the price' : '🔒 staff only') + '</span>';
}
function paint(sh){
  var j = ST[sh.pid]; if (!j) return;
  var sg = j.signed || {}, jobs = j.jobs || {}, h = '';
  if (sh.msg) h += '<div class="gchsx-msg' + (sh.msgBad ? ' bad' : '') + '" role="status">' + esc(sh.msg) + '</div>';
  h += '<div class="gchsx-mute">📍 ' + esc(j.address || 'No site address on the job — the record is kept with this job until one is added.') + ' · Jobs at this house: ' + Object.keys(jobs).map(function(k){ return esc(jobs[k] || k); }).join(', ') + '</div>';
  /* ⏳ prices to check */
  var stale = arr(j.stale);
  if (stale.length) {
    h += '<details class="gchsx-sec" id="gchs-stale"><summary style="cursor:pointer;font-weight:800">⏳ ' + stale.length + ' product price' + (stale.length === 1 ? '' : 's') + ' over 6 months old — verify or keep</summary>';
    stale.slice(0, 60).forEach(function(x){ h += '<div class="gchsx-row"><div style="flex:1;min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">' + esc([x.brand, x.line, x.color].filter(Boolean).join(' · ') || x.cat) + '</div><div class="gchsx-mute">' + esc(x.cat) + ' · ' + esc(money(x.price)) + (x.unit ? ' / ' + esc(x.unit) : '') + (x.vendor ? ' · ' + esc(x.vendor) : '') + '</div>' + ageChip(x.label, x.id) + '</div></div>'; });
    h += '</details>';
  }
  /* 👉 please choose */
  var reqs = arr(j.requests).filter(function(r){ return !r.archived; });
  h += '<div class="gchsx-sec" id="gchs-reqs"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="flex:1">👉 Please choose / please OK</h3><button type="button" data-a="newreq" style="' + BTNG + '">➕ New request</button></div>'
    + '<div class="gchsx-mute">Post samples (photos or screenshots), products or colors; the customer taps ✅ OK this one or 💬 asks a question in their portal. Nothing is e-mailed or texted — tell them yourself if you like.</div>';
  if (sh.reqForm) h += reqFormHtml(sh);
  if (!reqs.length && !sh.reqForm) h += '<div class="gchsx-mute">No requests yet.</div>';
  reqs.forEach(function(r){
    var ans = r.answer && r.answer.optionId;
    h += '<div class="gchsx-sec" data-req="' + esc(r.id) + '" style="margin:4px 0"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b style="flex:1;overflow-wrap:anywhere">' + esc(r.title) + '</b>'
      + '<span class="gchsx-tag' + (r.state === 'answered' ? ' pub' : '') + '">' + (r.state === 'answered' ? '✅ OK’d by ' + esc(r.answer.by) + ' · ' + esc(new Date(r.answer.at).toLocaleDateString()) : '⏳ waiting on the customer') + '</span></div>'
      + (r.question ? '<div class="gchsx-mute">' + esc(r.question) + '</div>' : '') + (jobs[r.pid] ? '<div class="gchsx-mute">Job: ' + esc(jobs[r.pid]) + (r.due ? ' · choose by ' + esc(r.due) : '') + '</div>' : '')
      + '<div class="gchsx-opts">' + arr(r.options).map(function(o){
        var u = (o.photos || []).map(function(x){ return sg[x]; }).filter(Boolean);
        return '<div class="gchsx-opt' + (ans === o.id ? ' on' : '') + '">' + (u[0] ? '<a href="' + esc(u[0]) + '" target="_blank" rel="noopener"><img src="' + esc(u[0]) + '" alt=""></a>' : '<div class="gchsx-th" style="width:100%;height:auto;aspect-ratio:4/3">🎨</div>')
          + '<b style="overflow-wrap:anywhere">' + esc(o.label) + '</b><span class="gchsx-mute">' + esc([o.brand, o.product, o.color, o.code, o.finish].filter(Boolean).join(' · ')) + '</span>'
          + (o.price != null ? '<span>' + priceBits(o) + '</span>' : '<span class="gchsx-mute">No price</span>') + ageChip(o.priceAge, o.libId) + (ans === o.id ? '<b style="color:' + GREEN + '">✓ The customer’s choice</b>' : '') + '</div>';
      }).join('') + '</div>'
      + (arr(r.thread).length ? '<div class="gchsx-thread">' + arr(r.thread).map(function(m){ return '<div><b>' + esc(m.kind === 'customer' ? (m.by || 'Customer') : (m.by || 'GrayCo')) + ':</b> ' + esc(m.text) + '</div>'; }).join('') + '</div>' : '')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap"><input type="text" data-reply="' + esc(r.id) + '" placeholder="Answer in their portal (not texted / e-mailed)" aria-label="Answer" style="flex:1;min-width:180px"><button type="button" data-a="reply" data-id="' + esc(r.id) + '" style="' + BTNS + '">↩ Answer</button>'
      + '<button type="button" data-a="editreq" data-id="' + esc(r.id) + '" style="' + BTNS + '">Edit</button><button type="button" data-a="closereq" data-id="' + esc(r.id) + '" style="' + BTNS + '">🗄 Archive</button></div></div>';
  });
  h += '</div>';
  /* 🏠 the record */
  var ents = arr(j.entries).filter(function(e){ return !e.archived; });
  h += '<div class="gchsx-sec" id="gchs-ents"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="flex:1">🏠 The home record, room by room</h3><button type="button" data-a="newent" style="' + BTNG + '">➕ Add to the record</button></div>';
  if (sh.form) h += entFormHtml(sh);
  if (!ents.length && !sh.form) h += '<div class="gchsx-mute">Nothing yet. The customer can add what they have and what they may want in their portal; add yours here.</div>';
  ents.sort(function(a, b){ return HS.CATS.findIndex(function(x){ return x.key === a.cat; }) - HS.CATS.findIndex(function(x){ return x.key === b.cat; }); }).forEach(function(e){
    var u = (e.photos || []).map(function(x){ return sg[x]; }).filter(Boolean);
    h += '<div class="gchsx-row" data-ent="' + esc(e.id) + '">' + th(u[0], e.product) + '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><b style="overflow-wrap:anywhere">' + esc([e.product, e.color].filter(Boolean).join(' — ') || HS.catLabel(e.cat)) + '</b>'
      + '<span class="gchsx-mute">' + esc([HS.catLabel(e.cat), e.area, e.brand, e.code, e.finish].filter(Boolean).join(' · ')) + '</span>'
      + '<span><span class="gchsx-tag' + (e.status === 'approved' ? ' pub' : '') + '">' + esc(HS.statusLabel(e.status, 'en', jobs[e.jobId])) + '</span> <span class="gchsx-mute">' + (e.by && e.by.kind === 'customer' ? 'added by the customer' : 'added by ' + esc(e.by && e.by.name || 'staff')) + (e.approvedBy ? ' · approved by ' + esc(e.approvedBy) : '') + '</span></span>'
      + (e.price != null ? '<span>' + priceBits(e) + '</span>' : '') + ageChip(e.priceAge, e.libId) + (e.notes ? '<span class="gchsx-mute">' + esc(e.notes) + '</span>' : '') + (e.staffNote ? '<span class="gchsx-mute">🔒 ' + esc(e.staffNote) + '</span>' : '')
      + '<span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" data-a="editent" data-id="' + esc(e.id) + '" style="' + BTNS + '">Edit</button><button type="button" data-a="archent" data-id="' + esc(e.id) + '" style="' + BTNS + '">🗄 Archive</button></span></div></div>';
  });
  h += '</div>';
  sh.body.innerHTML = h;
  wire(sh);
}

/* ── forms ── */
function catOpts(sel){ return HS.CATS.map(function(c){ return '<option value="' + c.key + '"' + (c.key === sel ? ' selected' : '') + '>' + esc(c.en) + '</option>'; }).join(''); }
function libChoices(cat){
  var libCat = (HS.CATS.filter(function(c){ return c.key === cat; })[0] || {}).lib;
  var l = arr(I.live ? I.live() : []).filter(function(r){ return HS.catFromLib(r.cat) === cat || low(r.cat) === low(libCat); });
  return l.sort(function(a, b){ return low([a.brand, a.line, a.color].join(' ')) < low([b.brand, b.line, b.color].join(' ')) ? -1 : 1; }).slice(0, 400);
}
function libLabel(r){ return [r.brand, r.line, r.color].filter(Boolean).join(' · ') + (r.price != null ? ' — ' + money(r.price) + (r.unit ? '/' + r.unit : '') : ''); }
function optFormHtml(o, i, cat){
  var lc = libChoices(cat);
  return '<div class="gchsx-optf gchsx-f" data-opt="' + i + '"><div class="full" style="display:flex;gap:8px;align-items:center"><b style="flex:1">Option ' + (i + 1) + '</b><button type="button" data-a="delopt" data-i="' + i + '" style="' + BTNS + '">Remove</button></div>'
    + '<label class="full">Pick from the product list<select data-o="lib"><option value="">— type it in below —</option>' + lc.map(function(r){ return '<option value="' + esc(r.id) + '"' + (o.libId === r.id ? ' selected' : '') + '>' + esc(libLabel(r)) + '</option>'; }).join('') + '</select></label>'
    + ['label:Label (what the customer reads)', 'brand:Brand', 'product:Product', 'color:Color name', 'code:Color code', 'finish:Finish', 'price:Price (staff only unless ticked)', 'unit:Unit (sf, gal, ea…)', 'vendor:Vendor', 'link:Product link (https://…)'].map(function(x){ var k = x.split(':')[0]; return '<label' + (k === 'label' || k === 'link' ? ' class="full"' : '') + '>' + esc(x.split(':')[1]) + '<input type="text" data-o="' + k + '"' + (k === 'price' ? ' inputmode="decimal"' : '') + ' value="' + esc(o[k] != null ? o[k] : '') + '"></label>'; }).join('')
    + '<label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-o="showPrice"' + (o.showPrice ? ' checked' : '') + '> Show price to customer</label>'
    + '<label class="full">Note for the customer<input type="text" data-o="note" value="' + esc(o.note || '') + '"></label>'
    + '<div class="full" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="gchsx-pics">' + (o.photoUrls || []).map(function(u){ return '<img src="' + esc(u) + '" alt="">'; }).join('') + '</div>'
    + '<input type="file" accept="image/*" multiple data-o="file" style="display:none"><button type="button" data-a="pic" data-i="' + i + '" style="' + BTNS + '">📷 Add photos / screenshots</button></div></div>';
}
function reqFormHtml(sh){
  var f = sh.reqForm;
  return '<div class="gchsx-sec" id="gchs-reqform" style="background:#FFFDF7"><div class="gchsx-f"><label>Category<select data-r="cat">' + catOpts(f.cat) + '</select></label><label>Room or area<input type="text" data-r="area" value="' + esc(f.area || '') + '"></label>'
    + '<label class="full">Title<input type="text" data-r="title" placeholder="e.g. Kitchen backsplash — please choose one" value="' + esc(f.title || '') + '"></label>'
    + '<label class="full">Question / note to the customer<textarea data-r="question">' + esc(f.question || '') + '</textarea></label><label>Choose by (optional)<input type="date" data-r="due" value="' + esc(f.due || '') + '"></label></div>'
    + f.options.map(function(o, i){ return optFormHtml(o, i, f.cat); }).join('')
    + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-a="addopt" style="' + BTN + '">➕ Add an option</button><button type="button" data-a="savereq" style="' + BTNG + '">💾 Save — show it in their portal</button><button type="button" data-a="cancelreq" style="' + BTN + '">Cancel</button></div>'
    + '<div class="gchsx-mute">A price on an option adds it to the 📚 Product library (dated today). Prices stay staff-only unless you tick "Show price to customer".</div></div>';
}
function entFormHtml(sh){
  var f = sh.form, jobs = (ST[sh.pid] || {}).jobs || {};
  return '<div class="gchsx-sec gchsx-f" id="gchs-entform" style="background:#FFFDF7"><label>Category<select data-e="cat">' + catOpts(f.cat) + '</select></label>'
    + '<label>Status<select data-e="status">' + HS.STATUSES.map(function(k){ return '<option value="' + k + '"' + (f.status === k ? ' selected' : '') + '>' + esc(HS.statusLabel(k, 'en')) + '</option>'; }).join('') + '</select></label>'
    + '<label>Job (for Selected / Approved)<select data-e="jobId"><option value="">—</option>' + Object.keys(jobs).map(function(k){ return '<option value="' + esc(k) + '"' + (f.jobId === k ? ' selected' : '') + '>' + esc(jobs[k] || k) + '</option>'; }).join('') + '</select></label>'
    + '<label>Pick from the product list<select data-e="lib"><option value="">— type it in —</option>' + libChoices(f.cat).map(function(r){ return '<option value="' + esc(r.id) + '"' + (f.libId === r.id ? ' selected' : '') + '>' + esc(libLabel(r)) + '</option>'; }).join('') + '</select></label>'
    + ['area:Room or area', 'product:Product', 'brand:Brand', 'color:Color name', 'code:Color code', 'finish:Finish', 'price:Price (staff only)', 'unit:Unit', 'vendor:Vendor'].map(function(x){ var k = x.split(':')[0]; return '<label>' + esc(x.split(':')[1]) + '<input type="text" data-e="' + k + '"' + (k === 'price' ? ' inputmode="decimal"' : '') + ' value="' + esc(f[k] != null ? f[k] : '') + '"></label>'; }).join('')
    + '<label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-e="showPrice"' + (f.showPrice ? ' checked' : '') + '> Show price to customer</label>'
    + '<label class="full">Notes (the customer sees these)<input type="text" data-e="notes" value="' + esc(f.notes || '') + '"></label><label class="full">🔒 Staff note<input type="text" data-e="staffNote" value="' + esc(f.staffNote || '') + '"></label>'
    + '<div class="full" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="gchsx-pics">' + (f.photoUrls || []).map(function(u){ return '<img src="' + esc(u) + '" alt="">'; }).join('') + '</div><input type="file" accept="image/*" multiple data-e="file" style="display:none"><button type="button" data-a="entpic" style="' + BTNS + '">📷 Add photos</button></div>'
    + '<div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-a="saveent" style="' + BTNG + '">💾 Save</button><button type="button" data-a="cancelent" style="' + BTN + '">Cancel</button></div></div>';
}
function readOpt(el, o){
  Array.prototype.forEach.call(el.querySelectorAll('[data-o]'), function(i){ var k = i.getAttribute('data-o'); if (k === 'file' || k === 'lib') return; o[k] = i.type === 'checkbox' ? i.checked : i.value; });
  return o;
}
function readReq(sh){
  var f = sh.reqForm, box = sh.body.querySelector('#gchs-reqform'); if (!box) return f;
  Array.prototype.forEach.call(box.querySelectorAll('[data-r]'), function(i){ f[i.getAttribute('data-r')] = i.value; });
  Array.prototype.forEach.call(box.querySelectorAll('[data-opt]'), function(el){ var i = +el.getAttribute('data-opt'); if (f.options[i]) readOpt(el, f.options[i]); });
  return f;
}
function readEnt(sh){
  var f = sh.form, box = sh.body.querySelector('#gchs-entform'); if (!box) return f;
  Array.prototype.forEach.call(box.querySelectorAll('[data-e]'), function(i){ var k = i.getAttribute('data-e'); if (k === 'file' || k === 'lib') return; f[k] = i.type === 'checkbox' ? i.checked : i.value; });
  return f;
}
function fromLib(id){ var r = arr(I.LIB && I.LIB.list).filter(function(x){ return x.id === id; })[0]; if (!r) return null; return { libId: r.id, brand: s(r.brand), product: s(r.line), color: s(r.color), code: s(r.code), finish: s(r.finish), price: r.price != null ? r.price : '', unit: s(r.unit), vendor: s(r.vendor), label: [r.line, r.color].filter(Boolean).join(' — ') || s(r.brand) }; }
function shrink(file){
  return new Promise(function(res){
    if (!file || !/^image\//.test(file.type)) return res(null);
    var rd = new FileReader();
    rd.onload = function(){ var img = new Image(); img.onload = function(){ var k = Math.min(1, 1600 / Math.max(img.width, img.height)); var c = D.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); try { res(c.toDataURL('image/jpeg', 0.82)); } catch (e) { res(null); } }; img.onerror = function(){ res(null); }; img.src = rd.result; };
    rd.onerror = function(){ res(null); }; rd.readAsDataURL(file);
  });
}
function upload(sh, files, target){
  files = Array.prototype.slice.call(files || [], 0, 6);
  var chain = Promise.resolve();
  files.forEach(function(fl){ chain = chain.then(function(){ return shrink(fl); }).then(function(du){ if (!du) return; return call({ action: 'staff-photo', projectId: sh.pid, dataUrl: du }).then(function(j){ if (j.ok) { target.photos = (target.photos || []).concat([j.ref]).slice(0, 6); target.photoUrls = (target.photoUrls || []).concat(j.url ? [j.url] : []); } else toast(j.error || 'The photo did not upload.', '#991b1b'); }); }); });
  return chain.then(function(){ paint(sh); });
}
function blankOpt(){ return { showPrice: false, photos: [], photoUrls: [] }; }
function wire(sh){
  var j = ST[sh.pid] || {}, sg = j.signed || {};
  wireAge(sh.body, function(){ load(sh); });
  var on = function(a, fn){ Array.prototype.forEach.call(sh.body.querySelectorAll('[data-a="' + a + '"]'), function(b){ b.onclick = function(ev){ ev.preventDefault(); fn(b); }; }); };
  on('newreq', function(){ sh.reqForm = { cat: 'paint', options: [blankOpt(), blankOpt()] }; paint(sh); var f = sh.body.querySelector('#gchs-reqform'); if (f) f.scrollIntoView({ block: 'start' }); });
  on('cancelreq', function(){ sh.reqForm = null; paint(sh); });
  on('addopt', function(){ readReq(sh); if (sh.reqForm.options.length < 12) sh.reqForm.options.push(blankOpt()); paint(sh); });
  on('delopt', function(b){ readReq(sh); sh.reqForm.options.splice(+b.getAttribute('data-i'), 1); paint(sh); });
  on('pic', function(b){ readReq(sh); var el = b.closest('[data-opt]'), fi = el.querySelector('input[type=file]'); fi.onchange = function(){ upload(sh, fi.files, sh.reqForm.options[+el.getAttribute('data-opt')]); }; fi.click(); });
  var rf = sh.body.querySelector('#gchs-reqform');
  if (rf) {
    rf.querySelector('[data-r="cat"]').onchange = function(){ readReq(sh); paint(sh); };
    Array.prototype.forEach.call(rf.querySelectorAll('select[data-o="lib"]'), function(se){ se.onchange = function(){ readReq(sh); var i = +se.closest('[data-opt]').getAttribute('data-opt'), v = fromLib(se.value); if (v) Object.assign(sh.reqForm.options[i], v); else delete sh.reqForm.options[i].libId; paint(sh); }; });
  }
  on('savereq', function(b){
    var f = readReq(sh);
    var opts = f.options.filter(function(o){ return s(o.label) || s(o.product) || s(o.color) || (o.photos || []).length; });
    if (!opts.length) { toast('Add at least one option (a photo, a product or a color).', '#991b1b'); return; }
    b.disabled = true;
    call({ action: 'staff-request-save', projectId: sh.pid, request: { id: f.id, cat: f.cat, area: f.area, title: f.title, question: f.question, due: f.due, options: opts.map(function(o){ var x = Object.assign({}, o); delete x.photoUrls; return x; }) } }).then(function(r){
      if (!r.ok) { b.disabled = false; toast(r.error || 'Could not save it.', '#991b1b'); return; }
      S.saved++; ST[sh.pid] = r; sh.reqForm = null; sh.msg = '✓ Saved — it shows in the customer’s portal.'; sh.msgBad = false; paint(sh); pullLib();
    });
  });
  on('editreq', function(b){ var r = arr(j.requests).filter(function(x){ return x.id === b.getAttribute('data-id'); })[0]; if (!r) return; sh.reqForm = JSON.parse(JSON.stringify(r)); sh.reqForm.options.forEach(function(o){ o.photoUrls = (o.photos || []).map(function(x){ return sg[x]; }).filter(Boolean); if (o.price == null) o.price = ''; }); paint(sh); });
  on('closereq', function(b){ b.disabled = true; call({ action: 'staff-request-close', projectId: sh.pid, id: b.getAttribute('data-id') }).then(function(r){ if (r.ok) { ST[sh.pid] = r; paint(sh); } else { b.disabled = false; toast(r.error || 'Could not archive it.', '#991b1b'); } }); });
  on('reply', function(b){ var id = b.getAttribute('data-id'), inp = sh.body.querySelector('[data-reply="' + id + '"]'), t = s(inp && inp.value); if (!t) return; b.disabled = true; call({ action: 'staff-reply', projectId: sh.pid, requestId: id, text: t }).then(function(r){ if (r.ok) { ST[sh.pid] = r; paint(sh); } else { b.disabled = false; toast(r.error || 'Could not save it.', '#991b1b'); } }); });
  on('newent', function(){ sh.form = { cat: 'paint', status: 'existing', showPrice: false, photos: [], photoUrls: [] }; paint(sh); });
  on('cancelent', function(){ sh.form = null; paint(sh); });
  on('editent', function(b){ var e = arr(j.entries).filter(function(x){ return x.id === b.getAttribute('data-id'); })[0]; if (!e) return; sh.form = JSON.parse(JSON.stringify(e)); sh.form.photoUrls = (e.photos || []).map(function(x){ return sg[x]; }).filter(Boolean); if (sh.form.price == null) sh.form.price = ''; paint(sh); });
  on('archent', function(b){ b.disabled = true; call({ action: 'staff-entry-archive', projectId: sh.pid, id: b.getAttribute('data-id') }).then(function(r){ if (r.ok) { ST[sh.pid] = r; paint(sh); } else { b.disabled = false; toast(r.error || 'Could not archive it.', '#991b1b'); } }); });
  on('entpic', function(){ readEnt(sh); var fi = sh.body.querySelector('#gchs-entform input[type=file]'); fi.onchange = function(){ upload(sh, fi.files, sh.form); }; fi.click(); });
  var ef = sh.body.querySelector('#gchs-entform');
  if (ef) {
    ef.querySelector('[data-e="cat"]').onchange = function(){ readEnt(sh); paint(sh); };
    ef.querySelector('[data-e="lib"]').onchange = function(){ readEnt(sh); var v = fromLib(this.value); if (v) { delete v.label; Object.assign(sh.form, v); } paint(sh); };
  }
  on('saveent', function(b){
    var f = readEnt(sh); b.disabled = true;
    var e = Object.assign({}, f); delete e.photoUrls; delete e.priceAge; if (s(e.price) === '') e.price = null;
    call({ action: 'staff-entry-save', projectId: sh.pid, entry: e }).then(function(r){
      if (!r.ok) { b.disabled = false; toast(r.error || 'Could not save it.', '#991b1b'); return; }
      S.saved++; ST[sh.pid] = r; sh.form = null; sh.msg = '✓ Saved to the home record.'; sh.msgBad = false; paint(sh); pullLib();
    });
  });
}

/* ── where: a chip on the job's Customer portal card, next to patch CH / SEL / PORTALCHOICES's chips ── */
var prevChips = HOOKS.chips;
HOOKS.chips = function(pid){
  var base = ''; try { base = prevChips ? prevChips(pid) : ''; } catch (e) {}
  var p = I.proj(pid); if (!p || !canSee(p)) return base;
  return base + '<button type="button" class="gcch-chip" data-hsel="1" data-pid="' + esc(pid) + '">🏠 Home record &amp; selections</button>';
};
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-hsel]'); if (!b) return;
  ev.stopPropagation(); ev.preventDefault(); open(b.getAttribute('data-pid'));
}, true);

W._gcHomeSelStaff = { open: open, data: function(pid){ return ST[pid] || null; }, status: function(){ return Object.assign({}, S); } };
try { console.log('[GC] Home record & selections ready (patch HOMESEL).'); } catch (e) {}
})();
