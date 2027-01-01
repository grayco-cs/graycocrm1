/* ============================================================================
   GrayCo — PAY APPLICATIONS ARE OUR INVOICES (patch PAYAPPINV, owner 12/28).   /payapps.js   (rules: /payapp-core.js)
   "some commercial jobs we have to do application for payments, those are technically the invoices for those jobs, be able to accept those
   as our invoices" · "only commercial jobs will have the pay app option, don't even show that button for insurance or residential jobs".

     · New invoice → a commercial job is picked → "Use a pay application" (first on public and Davis-Bacon jobs)
     · our paper (PDF, picture, Excel) is read, a person checks the figures, then it goes the way it always went: PM, then Admin, then the GC.
       One that went out before is written down with its day: nothing is sent
     · the pay application is the invoice (moneyreview.js makes it, one each); its paper opens as the invoice
     · edit, void and payments: the pay application and its invoice move together
     · a job that is not commercial: only what it already has, to read, and the money still to come in
   No timer. Nothing here writes to a customer.   window._gcPayApps
   ========================================================================== */
(function(W, D){
'use strict';
if (!W || !D || W._gcPayApps) return;
function C(){ return W._gcPayAppCore; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function esc(v){ return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function usd(v){ return C().usd(v); }
function warn(e){ try { console.warn('[GC PAYAPPINV]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function proj(id){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(id); })[0] || null; }
function invs(){ return arr(crm().invoices || crm().invs); }
function today(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function nowIso(){ return new Date().toISOString(); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1].slice(2) : s(v); }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, function(){ try { f(); } catch (e) { warn(e); } }, ms || 0); }
var LS = 'gc_payapps_mine';

/* ── who: by role (Admin and the office on every job, a project manager on the jobs he or she is PM of) ── */
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {}
  var u = arr(crm().users).filter(function(x){ return e && low(x.email) === e; })[0]; return { email: e, name: s(u && u.name) || e || 'staff', role: s(u && u.role), pay: low(u && u.payType) }; }
function noMoney(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function books(){ var u = me(); return !!u.email && !noMoney() && (isAdmin() || /^(admin|owner)$/i.test(u.role) || u.pay === 'owner' || /office|bookkeep|account/i.test(u.role)); }
function ownPm(p){
  var u = me(); if (!u.email || !p) return false;
  if (/superintendent|supervisor|^super\b|marketing|field|labor|crew|technician|sales/i.test(u.role)) return false;
  var mine = s(p.pmEmail) ? low(p.pmEmail) === u.email : !!s(u.name) && low(p.pm || p.projectManager) === low(u.name);
  return mine || (!!s(u.name) && low(p.pm || p.projectManager) === low(u.name));
}
function may(p){ p = typeof p === 'object' ? p : proj(p); if (books()) return true; return !!p && ownPm(p) && (!noMoney() || /\bapm\b|assistant/i.test(me().role)); }

/* ── which jobs ── */
function custOf(p){ var id = s(p.customerId), n = low(p.client || p.customer); return arr(crm().customers).filter(function(c){ return (id && s(c.id) === id) || (n && low(c.name || c.company) === n); })[0] || null; }
function leadOf(p){ var id = s(p.leadId || p.fromLead || p.fromLeadId); return arr(crm().leads).filter(function(l){ return (id && s(l.id) === id) || s(l.projectId || l.convertedTo) === s(p.id); })[0] || null; }
function ctx(p){
  var o = { customer: custOf(p), lead: leadOf(p) };
  try { if (W._gcDavis && W._gcDavis.shows) o.papers = !!W._gcDavis.shows(p); } catch (e) {}
  return o;
}
function offer(x){ var p = x && typeof x === 'object' ? x : proj(x); if (!p || !C()) return { show: false, first: false, why: '' }; try { return C().offer(p, ctx(p)); } catch (e) { warn(e); return { show: false, first: false, why: '' }; } }
function show(x){ return offer(x).show; }

/* ── a pay application and its invoice ── */
function M(){ return W.GCOneSrc && W.GCOneSrc.inv; }
function dead(iv){ if (W._gcInvOff) return !!W._gcInvOff(iv); return !iv || iv.deleted === true || iv.archived === true || /void|denied|rejected|cancel|deleted/.test(low(iv.status)); }
function amtOf(iv){ return r2(iv.amt != null && iv.amt !== '' ? iv.amt : iv.amount); }
function gotOf(iv){ var m = M(); try { if (m) return r2(m.got(iv)); } catch (e) {} return r2(iv.amountPaid); }
function paid(iv){ var m = M(); try { if (m) return !!m.paid(iv); } catch (e) {} return low(iv.status) === 'paid'; }
function invOf(p, a){ return invs().filter(function(i){ return s(i.pid || i.projectId) === s(p.id) && s(i.payAppId) === s(a.id) && !dead(i); })[0] || null; }
function gcInv(p, x){ var a = arr(p.payApps).filter(function(y){ return C().gcIdOf(y) === s(x.id); })[0]; return a ? invOf(p, a) : invs().filter(function(i){ return s(i.gcPayId) === s(x.id) && !dead(i); })[0] || null; }
function isPA(iv){ return !!iv && (!!s(iv.payAppId) || low(iv.source) === 'pay-app' || !!s(iv.payAppNum)); }
/* how it stands, in one line; its invoice says what came in */
function stand(p, a){
  var iv = invOf(p, a), st = low(a.status);
  if (st === 'void') return { k: 'void', t: 'Voided' };
  if (iv) { var got = gotOf(iv), amt = amtOf(iv); if (paid(iv)) return { k: 'paid', t: 'Paid', iv: iv }; if (got > 0.004) return { k: 'part', t: usd(got) + ' of ' + usd(amt) + ' paid', iv: iv }; return { k: 'open', t: 'Sent, not paid yet', iv: iv }; }
  if (st === 'draft') return { k: 'draft', t: 'Draft' };
  if (s(a.notSent)) return { k: 'hold', t: 'Not in Approvals yet' };
  return st === 'paid' ? { k: 'paid', t: 'Paid' } : st === 'queued' ? { k: 'wait', t: 'Waits in Approvals' } : { k: 'open', t: 'Sent' };
}
function wayAsk(p){ return C().hasSchedule(p) && C().billBy(p) !== 'payapps'; }

/* ── saving on the job ── */
function mineAll(){ try { var l = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function mineKeep(pid, app){ var was = mineAll().filter(function(x){ return x && x.pid === s(pid) && x.app && x.app.id === app.id; })[0]; app = Object.assign({}, was && was.app, app); try { var cut = Date.now() - 48 * 36e5; localStorage.setItem(LS, JSON.stringify([{ pid: s(pid), at: Date.now(), app: app }].concat(mineAll().filter(function(x){ return x && x.at > cut && !(x.pid === s(pid) && x.app && x.app.id === app.id); })).slice(0, 40))); } catch (e) {} return app; }
function saveJob(pid, fn){
  if (W._gcAut && W._gcAut.saveProject) return Promise.resolve(W._gcAut.saveProject(pid, fn, { fresh: true }));
  return Promise.reject(new Error('Reload the page and try again.'));
}
function saveApp(pid, app, more){
  var by = me().name, at = nowIso();
  var full = mineKeep(pid, app);
  return saveJob(pid, function(q){ q.payApps = C().put(q.payApps, arr(q.payApps).some(function(a){ return s(a.id) === s(app.id); }) ? app : full, by, at); if (more) more(q); });
}
/* one saved on this computer that an older copy of the job took away comes back (two people at once, no signal) */
function putBack(){
  if (!C()) return; mineAll().forEach(function(x){
    var p = proj(x.pid); if (!p || !x.app || !x.app.id) return;
    if (arr(p.payApps).some(function(a){ return s(a.id) === s(x.app.id); })) return;
    saveJob(x.pid, function(q){ if (!arr(q.payApps).some(function(a){ return s(a.id) === s(x.app.id); })) q.payApps = C().put(q.payApps, x.app, me().name, nowIso()); }).then(sync, warn);
  });
}
/* the job's new figures are on the screen's list a moment after the save */
function syncWhen(pid, id, n){ var p = proj(pid), m = mineAll().filter(function(x){ return x.pid === s(pid) && x.app && x.app.id === id; })[0]; n = n || 0;
  if (n < 40 && !(p && arr(p.payApps).some(function(a){ return s(a.id) === s(id) && (!m || (r2(a.due) === r2(m.app.due) && s(a.status) === s(m.app.status) && s(a.approvalId) === s(m.app.approvalId))); }))) { later(function(){ syncWhen(pid, id, n + 1); }, 60); return; } sync(); }
function sync(){ try { if (W._gcMoneyReview) W._gcMoneyReview.sync(); } catch (e) { warn(e); } paint(); }
function patchInv(id, patch){ if (typeof W._setInvoices !== 'function') return; W._setInvoices(function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(id) ? Object.assign({}, x, typeof patch === 'function' ? patch(x) : patch, { updatedAt: nowIso(), updatedBy: me().name }) : x; }); }); }

/* void on one side is void on the other. Only for what is voided from this version on: nothing old changes by itself */
var FROM = '2026-12-29', BUSY = {};
function together(){
  if (!C() || !me().email) return;
  arr(crm().projects).forEach(function(p){
    if (!arr(p.payApps).length || BUSY[p.id] || !may(p)) return; var off = [], on = [];
    arr(p.payApps).forEach(function(a){
      if (low(a.status) === 'draft') return;
      var mine = invs().filter(function(i){ return s(i.payAppId) === s(a.id) && s(i.pid || i.projectId) === s(p.id); }); if (!mine.length) return;
      var alive = mine.some(function(i){ return !dead(i); }), was = mine.filter(dead)[0];
      if (!alive && !a.removed && (a.v || s(was && (was.voidedAt || was.updatedAt)) >= FROM)) off.push(s(a.id));
      if (alive && a.removed && a.voidBy === 'invoice') on.push(s(a.id));
    });
    if (!off.length && !on.length) return; BUSY[p.id] = 1;
    saveJob(p.id, function(q){ q.payApps = (Array.isArray(q.payApps) ? q.payApps : []).map(function(a){
      if (a && off.indexOf(s(a.id)) >= 0 && !a.removed) return Object.assign({}, a, { removed: true, voidWas: a.status, status: 'void', voidBy: 'invoice', voidedAt: nowIso() });
      if (a && on.indexOf(s(a.id)) >= 0 && a.removed) { var b = Object.assign({}, a, { status: a.voidWas || 'sent' }); delete b.removed; delete b.voidWas; delete b.voidBy; delete b.voidedAt; return b; }
      return a; }); }).then(function(){ delete BUSY[p.id]; paint(); }, function(e){ delete BUSY[p.id]; warn(e); });
  });
}

/* ── the look ── */
function css(){ if (D.getElementById('gc-pap-css')) return; var t = D.createElement('style'); t.id = 'gc-pap-css';
  t.textContent = '#gc-pap{position:fixed;inset:0;z-index:2147483210;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}'
    + '#gc-pap .b{background:#fff;color:#0f172a;border-radius:14px;width:min(640px,100%);max-height:94vh;overflow:auto;padding:18px 18px 16px;box-sizing:border-box;font:400 15px/1.45 Inter,Arial,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.3)}#gc-pap .b.w{width:min(820px,100%)}'
    + '#gc-pap h3{margin:0 0 2px;font-size:18px;color:#0f172a}#gc-pap h4{margin:14px 0 4px;font-size:14px;color:#0f172a}#gc-pap p{margin:8px 0;color:#334155}#gc-pap .who{color:#475569;font-size:14px;overflow-wrap:anywhere}'
    + '#gc-pap button,.gc-pap-s button{min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font:600 15px Inter,Arial,sans-serif;padding:8px 14px;cursor:pointer}#gc-pap button.go,.gc-pap-s button.go{background:#15803d;border-color:#15803d;color:#fff}#gc-pap button:disabled{opacity:.55;cursor:default}'
    + '#gc-pap .g{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:10px 0}#gc-pap .g label{display:block;font-size:13px;color:#475569;min-width:0}#gc-pap input[type=text],#gc-pap input[type=date],#gc-pap select{width:100%;min-height:44px;margin-top:3px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:8px 11px;font:500 16px Inter,Arial,sans-serif;color:#0f172a;background:#fff}'
    + '#gc-pap .g label.x input{border-color:#d97706;background:#fffbeb}#gc-pap .g label.x{color:#92400e}#gc-pap .g label.due{grid-column:1/-1;font-weight:700;color:#0f172a}#gc-pap .g label.due input{font-size:20px;font-weight:700;border-width:2px;border-color:#15803d}'
    + '#gc-pap .n{border:1px solid #e2e8f0;background:#f8fafc;border-radius:10px;padding:9px 11px;margin:10px 0;color:#334155;overflow-wrap:anywhere}#gc-pap .n.ok{background:#ecfdf5;border-color:#86efac;color:#14532d}#gc-pap .n.no{background:#fffbeb;border-color:#fcd34d;color:#78350f}#gc-pap .n:empty{display:none}'
    + '#gc-pap .o{display:flex;gap:10px;align-items:flex-start;min-height:44px;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px;margin:6px 0;cursor:pointer;box-sizing:border-box;color:#0f172a}#gc-pap .o input{width:18px;height:18px;flex:none;margin:3px 0 0}#gc-pap .o small{display:block;color:#64748b;font-size:13px}#gc-pap .o:has(input:checked){border-color:#15803d;background:#ecfdf5}'
    + '#gc-pap .f{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}#gc-pap .f button{flex:1 1 150px}#gc-pap .e{color:#b91c1c;font-weight:600;min-height:20px;margin:8px 0 0}#gc-pap .e:empty{display:none}#gc-pap .lk{border:0;background:none;color:#15803d;text-decoration:underline;padding:4px 0;min-height:32px;font-size:14px}'
    + '#gc-pap .r{border-top:1px solid #e2e8f0;padding:10px 0;display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center}#gc-pap .r .t{flex:1 1 220px;min-width:0}#gc-pap .r small{display:block;color:#64748b;font-size:13px}#gc-pap .r button{min-height:38px;font-size:14px;padding:5px 12px}'
    + '.gc-pap-m{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:7px;background:#ecfdf5;border:1px solid #86efac;color:#14532d;font:600 10.5px Inter,Arial,sans-serif;vertical-align:1px;white-space:nowrap}'
    + '.gc-pap-s{background:#fff;color:#0f172a;border:1px solid #d6dde6;border-radius:12px;padding:10px 12px;margin:0 0 12px;font:400 14px/1.45 Inter,Arial,sans-serif;box-sizing:border-box}.gc-pap-s .l{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;min-height:44px}.gc-pap-s .l+.l{border-top:1px solid #e2e8f0;margin-top:8px;padding-top:8px}.gc-pap-s .l>span{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.gc-pap-s small{display:block;color:#64748b;font-size:13px}'
    + '@media (max-width:640px){#gc-pap{align-items:flex-end;padding:0}#gc-pap .b,#gc-pap .b.w{width:100%;border-radius:16px 16px 0 0;padding-bottom:22px}#gc-pap .g{grid-template-columns:1fr 1fr;gap:10px}.gc-pap-s button{flex:1 1 140px}}';
  (D.head || D.documentElement).appendChild(t); }
function toast(m, bad){ css(); var t = D.getElementById('gc-pap-toast'); if (t) t.remove(); t = D.createElement('div'); t.id = 'gc-pap-toast'; t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147483600;max-width:min(92vw,480px);box-sizing:border-box;padding:12px 16px;border-radius:12px;font:600 14px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);' + (bad ? 'background:#fff7ed;color:#9a3412;border:1px solid #fdba74' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7');
  D.body.appendChild(t); later(function(){ t.remove(); }, bad ? 9000 : 6000); }
var BX = null;   /* the open box: { busy, on } */
function close(){ var o = D.getElementById('gc-pap'); if (o) o.remove(); BX = null; }
function box(html, on, wide){ css(); close(); var o = D.createElement('div'), st = { busy: false, on: on }; BX = st; o.id = 'gc-pap'; o.setAttribute('data-gc-keep', '1'); o.innerHTML = '<div class="b' + (wide ? ' w' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o) { if (!st.busy && !st.typed) close(); return; } var b = e.target.closest && e.target.closest('button[data-pa]'); if (!b || b.disabled) return; e.preventDefault(); if (b.getAttribute('data-pa') === 'x') { if (!st.busy) close(); return; } on(b.getAttribute('data-pa'), b, o); });
  o.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !st.busy) { e.stopPropagation(); close(); } });
  D.body.appendChild(o); return o; }
function jobLine(p){ return '<div class="who">' + esc(s(p.name)) + (s(p.client) ? ' · ' + esc(p.client) : '') + '</div>'; }

/* ── reading the paper ── */
function bytesOf(file){ return new Promise(function(res, rej){ var fr = new FileReader(); fr.onload = function(){ res(new Uint8Array(fr.result)); }; fr.onerror = function(){ rej(new Error('The file did not open.')); }; fr.readAsArrayBuffer(file); }); }
function xlsx(){ if (W.XLSX) return Promise.resolve(W.XLSX); return new Promise(function(res, rej){ var sc = D.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = function(){ res(W.XLSX); }; sc.onerror = function(){ rej(new Error('no reader')); }; D.head.appendChild(sc); }); }
/* the words of an Excel sheet, row by row; an amount is written as an amount */
function sheetWords(wb){
  var X = W.XLSX, out = [];
  wb.SheetNames.slice(0, 4).forEach(function(n){ var sh = wb.Sheets[n]; if (!sh || !sh['!ref']) return; var R = X.utils.decode_range(sh['!ref']);
    for (var r = R.s.r; r <= Math.min(R.e.r, 400); r++) { var row = []; for (var c = R.s.c; c <= Math.min(R.e.c, 40); c++) { var x = sh[X.utils.encode_cell({ r: r, c: c })]; if (!x || x.v == null || x.v === '') continue;
      var w = s(x.w != null ? x.w : x.v); if (x.t === 'n' && !/[%\/]|-\d|[a-z]/i.test(w) && (Math.abs(x.v) >= 100 || x.v === 0 || Math.round(x.v) !== x.v)) w = (x.v < 0 ? '-' : '') + '$' + Math.abs(x.v).toFixed(2); row.push(w); } if (row.length) out.push(row.join(' ')); } });
  return out.join('\n');
}
function askWords(file, ref){
  if (!ref) return Promise.resolve('');
  var up = typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : Promise.resolve();
  return up.then(function(){ return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', items: [{ ref: ref, name: s(file.name), mime: s(file.type) }] }) }); })
    .then(function(r){ return r.json(); }).then(function(j){ var x = arr(j && (j.items || j.results || j.texts))[0]; return s(x && x.text); }).catch(function(e){ warn(e); return ''; });
}
/* → the figures the paper says (what is not sure stays empty) */
function readPaper(file, ref){
  var P = C().parse, nm = s(file.name), xl = /\.xlsx?$/i.test(nm);
  return Promise.resolve().then(function(){
    if (xl) return Promise.all([xlsx(), bytesOf(file)]).then(function(x){ return sheetWords(x[0].read(x[1], { type: 'array' })); });
    if (/pdf/i.test(file.type) || /\.pdf$/i.test(nm)) return bytesOf(file).then(function(b){ return W._gcPdfText ? W._gcPdfText(b) : ''; });
    return '';
  }).catch(function(e){ warn(e); return ''; }).then(function(t){
    var f = P(t, nm); if (f.read >= 5 || xl) return f;
    return askWords(file, ref).then(function(t2){ var g = P(t2, nm); return g.read > f.read ? g : f; });
  });
}

/* ── New invoice → Use a pay application ── */
function start(pid, opt){
  opt = opt || {}; var p = proj(pid); if (!p) { toast('Pick the job first.', true); return null; }
  if (!may(p)) { toast('Invoices of this job are made by its project manager or the office.', true); return null; }
  if (!show(p)) { toast(C().REFUSE, true); return null; }
  var canMake = !!(W._gcA8 && W._gcA8.payApp && W._gcA8.payApp.open);
  var o = box('<h3>Pay application</h3>' + jobLine(p) + '<p>It is the invoice for this job. No second invoice is made.</p>'
    + '<input type="file" accept=".pdf,.xls,.xlsx,image/*" style="display:none" data-pa-file><div class="f"><button type="button" class="go" data-pa="up">Upload ours</button>' + (canMake ? '<button type="button" data-pa="make">Make it in the CRM</button>' : '') + '<button type="button" data-pa="x">Cancel</button></div><p class="who">PDF, picture or Excel.</p><div class="e"></div>',
    function(k){ if (k === 'up') o.querySelector('[data-pa-file]').click(); if (k === 'make') { close(); W._gcA8.payApp.open(s(p.id)); } });
  o.querySelector('[data-pa-file]').onchange = function(){ var f = this.files && this.files[0]; if (f) take(s(p.id), f, opt); };
  return o;
}
/* one file, from anywhere → read → the check */
function take(pid, file, opt){
  opt = opt || {}; var p = proj(pid); if (!p) return Promise.resolve(null);
  if (!/\.(pdf|xlsx?|jpe?g|png|heic|webp)$/i.test(s(file.name)) && !/pdf|image\//.test(s(file.type))) { toast('Pick a PDF, a picture or an Excel sheet.', true); return Promise.resolve(null); }
  var o = box('<h3>Reading the pay application</h3>' + jobLine(p) + '<p>' + esc(file.name) + '</p><p>One moment.</p>', function(){}); BX.busy = true;
  var keep = Promise.resolve(W._gcStoreFile ? W._gcStoreFile(file, { kind: 'doc', pid: s(pid), name: file.name }) : null).catch(function(e){ warn(e); return null; });
  return keep.then(function(m){
    var ref = s(m && m.ref); return readPaper(file, ref).then(function(f){
      if (!o.isConnected) return null;
      return check(pid, Object.assign({}, opt, { f: Object.assign({}, f, opt.typed || {}), file: { ref: ref, hash: s(m && m.hash), name: s(file.name), type: s(file.type) || (/\.pdf$/i.test(file.name) ? 'application/pdf' : ''), size: num(m && m.size) || file.size } }));
    });
  });
}

/* ── the check: what the paper says, side by side with what is typed ── */
var FL = [['n', 'Application number'], ['periodTo', 'Period to'], ['contract', 'Contract sum'], ['changeOrders', 'Change orders'], ['completed', 'Completed and stored to date'], ['retainage', 'Retainage'], ['previous', 'Less previous certificates'], ['due', 'Current payment due (the invoice)']];
function show2(v){ return v == null || v === '' ? '' : num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
/* opt: { f, file, edit: the pay app being changed, gc: the GC page's record, note } */
function check(pid, opt){
  var p = proj(pid); if (!p) return null; if (!may(p)) { toast('Invoices of this job are made by its project manager or the office.', true); return null; }
  var f0 = opt.f || {}, ed = opt.edit || null, gc = opt.gc || null, file = opt.file || {}, same = !ed && !gc ? C().find(p, f0, file).same : null;
  if (same) { var iv0 = invOf(p, same); box('<h3>This paper is already here</h3>' + jobLine(p) + '<p>It is pay application ' + esc(same.n) + ' for ' + usd(same.due) + '. ' + esc(stand(p, same).t) + '.</p><div class="f"><button type="button" class="go" data-pa="x">OK</button>' + (paid(iv0 || {}) ? '' : '<button type="button" data-pa="ed">Change its figures</button>') + '</div>', function(k){ if (k === 'ed') edit(pid, s(same.id)); }); return null; }
  var lock = ed || gc, st = ed ? low(ed.status) : '', wait = ed && !invOf(p, ed) && st === 'queued', to = '';
  if (!lock) to = '<h4>Did it go out already?</h4><label class="o"><input type="radio" name="pa-out" value="no"><span>No. Send it for approval<small>Your PM, then an Admin, then ' + esc(s(p.client) || 'the customer') + ' by e-mail.</small></span></label>'
    + '<label class="o"><input type="radio" name="pa-out" value="yes"><span>Yes, it was sent already<small>By e-mail or on their website. Nothing is sent from here.</small></span></label><div data-pa-day hidden><label class="who">Day it was sent<input type="date" name="pa-day" max="' + today() + '"></label></div>';
  var way = wayAsk(p) && !lock ? '<h4>This job also has a payment schedule. Which one bills it?</h4><label class="o"><input type="radio" name="pa-way" value="payapps"><span>The pay applications<small>The payment schedule stays to read. It makes no more invoices.</small></span></label><label class="o"><input type="radio" name="pa-way" value="schedule"><span>The payment schedule<small>Then this paper is not made an invoice.</small></span></label>' : '';
  var h = '<h3>' + (ed ? 'Pay application ' + esc(ed.n) : 'Check the pay application') + '</h3>' + jobLine(p) + (s(file.name) ? '<div class="who">' + esc(file.name) + (file.ref ? ' <button type="button" class="lk" data-pa="open">Open the paper</button>' : '') + '</div>' : '')
    + '<div class="n no" data-pa-un></div><div class="g">' + FL.map(function(x){ var v = f0[x[0]], un = v == null || v === ''; return '<label class="' + (x[0] === 'due' ? 'due ' : '') + (un ? 'x' : '') + '">' + x[1] + '<input name="' + x[0] + '" type="' + (x[0] === 'periodTo' ? 'date' : 'text') + '"' + (x[0] === 'periodTo' ? '' : ' inputmode="decimal"') + ' autocomplete="off" placeholder="Type it in" value="' + esc(x[0] === 'n' || x[0] === 'periodTo' ? s(v) : show2(v)) + '"></label>'; }).join('') + '</div>'
    + '<div data-pa-sum></div><div data-pa-num></div>' + way + to + '<div class="e" role="alert"></div><div class="f"><button type="button" class="go" data-pa="save">' + (ed ? 'Save' : 'Make it the invoice') + '</button><button type="button" data-pa="x">Cancel</button></div>';
  var o = box(h, function(k){ if (k === 'open') openPaper(file.ref, file.name); if (k === 'save') go(); });
  var q = function(sel){ return o.querySelector(sel); }, val = function(n){ var e = q('[name="' + n + '"]'); return e ? s(e.value) : ''; }, pick = function(n){ var e = q('[name="' + n + '"]:checked'); return e ? e.value : ''; };
  function read(){ var f = {}; FL.forEach(function(x){ f[x[0]] = x[0] === 'n' ? (/^\d{1,3}$/.test(val('n')) ? String(+val('n')) : '') : x[0] === 'periodTo' ? val(x[0]) : C().num(val(x[0])); }); return f; }
  var hit = null, seen = '';
  function look(){
    var f = read(), c = C().check(f, p, { id: ed && ed.id }), un = FL.filter(function(x){ return f[x[0]] == null || f[x[0]] === ''; });
    FL.forEach(function(x){ q('[name="' + x[0] + '"]').parentNode.classList.toggle('x', un.indexOf(x) >= 0); });
    q('[data-pa-un]').textContent = un.length ? (un.length === FL.length ? 'The paper could not be read. Type the figures in.' : 'Not on the paper, or not clear: ' + un.map(function(x){ return x[1].replace(/ \(.*/, '').toLowerCase(); }).join(', ') + '. Type it in.') : '';
    var bad = c.bad.length, sum = bad ? '<div class="n no" data-pa-bad>It does not add up. ' + c.bad.map(esc).join(' ') + '<label class="o" style="background:#fff"><input type="checkbox" name="pa-asis"' + (pick('pa-asis') ? ' checked' : '') + '><span>I checked it. Save it as the paper says.</span></label></div>' : !c.need.length ? '<div class="n ok" data-pa-ok>It adds up: ' + usd(f.completed) + ' less ' + usd(f.retainage) + ' retainage less ' + usd(f.previous) + ' before = ' + usd(f.due) + '.</div>' : '';
    if (c.notes.length) sum += '<div class="n" data-pa-note>' + c.notes.map(esc).join('<br>') + '</div>';
    if (seen !== sum) { q('[data-pa-sum]').innerHTML = sum; seen = sum; }
    var l = C().appsOf(p).filter(function(a){ return low(a.status) !== 'draft' && s(a.id) !== s(ed && ed.id) && s(f.n) !== '' && C().n0(a.n) === +f.n; })[0] || null;
    if (l !== hit || !q('[data-pa-num]').__d) { hit = l; q('[data-pa-num]').__d = 1; q('[data-pa-num]').innerHTML = l ? (lock ? '<div class="n no" data-pa-dup>Pay application ' + esc(l.n) + ' is already on this job. Give this one its own number.</div>' : paid(invOf(p, l) || {}) || low(l.status) === 'paid' ? '<div class="n no" data-pa-dup>Pay application ' + esc(l.n) + ' for ' + usd(l.due) + ' is already here and paid. Void its invoice first if this one takes its place.</div>'
      : '<div class="n no" data-pa-dup>Pay application ' + esc(l.n) + ' for ' + usd(l.due) + ' is already on this job.<label class="o" style="background:#fff"><input type="checkbox" name="pa-rep"><span>This is a new version. Use its figures on the same invoice.</span></label></div>') : ''; }
    return { f: f, c: c };
  }
  o.addEventListener('input', function(){ BX.typed = true; look(); });
  o.addEventListener('change', function(){ BX.typed = true; var d = q('[data-pa-day]'); if (d) d.hidden = pick('pa-out') !== 'yes'; look(); });
  look();
  function say(m){ q('.e').textContent = m; var e = q('.e'); if (m && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }
  function go(){
    if (BX.busy) return; var x = look(), f = x.f, c = x.c, asis = !!pick('pa-asis'), out = pick('pa-out'), d = val('pa-day'), w = pick('pa-way');
    if (w === 'schedule') { BX.busy = true; setWay(pid, 'schedule').then(function(){ close(); toast('The payment schedule bills this job. The paper was not made an invoice.'); }); return; }
    if (c.need.length) return say('Still missing: ' + c.need.join(', ') + '.');
    if (c.bad.length && !asis) return say('It does not add up. Correct a figure, or tick that you checked it.');
    if (hit && !(pick('pa-rep') && !lock)) return say(q('[data-pa-dup]').textContent.indexOf('new version') >= 0 ? 'Tick that this is a new version, or give it its own number.' : q('[data-pa-dup]').textContent);
    if (way && !w) return say('Pick what bills this job: the pay applications or the payment schedule.');
    if (!lock && !out) return say('Say if it went out already.');
    if (out === 'yes' && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today())) return say('Put in the day it was sent.');
    if (!lock && !file.ref) return say('The paper is not saved on this computer yet. Pick the file again.');
    var b = q('[data-pa="save"]'); BX.busy = true; b.disabled = true; b.textContent = 'Saving…'; say('');
    save(p, f, { edit: ed, gc: gc, rep: hit, file: file, already: out === 'yes' ? d : '', way: w, asis: c.bad.length ? c.bad.join(' ') : '', wait: wait, note: opt.note }).then(function(m){ close(); toast(m.t, m.bad); paint(); if (opt.done) opt.done(); }, function(e){ warn(e); if (!o.isConnected) return; BX.busy = false; b.disabled = false; b.textContent = 'Try again'; say('It did not save. Try again.'); });
  }
  return o;
}
function setWay(pid, w){ return saveJob(pid, function(q){ if (C().billBy(q) !== w) { q.billByWas = q.billBy || ''; q.billBy = w; q.billByAt = nowIso(); q.billByBy = me().name; } }).then(function(){ paint(); try { W.dispatchEvent(new Event('gc-payterms-changed')); } catch (e) {} }); }

/* ── saving: the pay application on the job first, then its card or its invoice ── */
function rev(p, n){ return arr(p && p.payApps).filter(function(a){ return +a.n === +n && (a.removed || low(a.status) === 'void'); }).length; }
function newId(p, n){ var gone = rev(p, n); return { id: 'PAN_' + n + (gone ? '_' + (gone + 1) : ''), rev: gone }; }
function save(p, f, x){
  var pid = s(p.id), old = x.edit || x.rep, nid = newId(p, f.n), by = me().name, at = nowIso(), iv = old ? invOf(p, old) : null;
  var app = { id: old ? s(old.id) : nid.id, v: 1, n: +f.n, periodTo: f.periodTo, contract: f.contract == null ? null : r2(f.contract), changeOrders: f.changeOrders == null ? null : r2(f.changeOrders), completed: r2(f.completed), retainage: r2(f.retainage), previous: r2(f.previous), due: r2(f.due) };
  if (f.periodFrom) app.periodFrom = f.periodFrom; if (x.asis) app.asPaper = x.asis;
  if (x.edit) { app.v = x.edit.v; if (app.v == null) delete app.v; app.editedAt = at; app.editedBy = by; if (x.wait) { app.rev = (+x.edit.rev || 0) + 1; app.replaces = s(x.edit.approvalId); app.approvalId = ''; app.notSent = 'It has not reached Approvals yet.'; } if (x.edit.sentOutside) app.sentOutside = x.edit.sentOutside; }
  if (x.file && x.file.ref && !x.edit) { app.ref = x.file.ref; app.fileName = x.file.name; app.hash = x.file.hash; app.fileType = x.file.type; }
  if (!old) { app.source = x.gc ? 'gc page' : 'upload'; app.date = today(); app.by = by; app.at = at; }
  if (x.gc) { app.gcpId = s(x.gc.id); app.approvalId = 'appr_gcp_pa_' + s(x.gc.id); app.queuedAt = s(x.gc.at) || at; if (low(x.gc.status) === 'waiting') app.status = 'queued'; else { app.status = 'sent'; app.sentOutside = s(x.gc.sentAt || x.gc.at).slice(0, 10) || today(); app.sentFrom = 'gc page'; } }
  else if (x.already) { app.status = 'sent'; app.sentOutside = x.already; app.notSent = ''; app.rev = x.rep ? (+x.rep.rev || 0) + 1 : nid.rev; }
  else if (!x.edit) { app.status = 'queued'; app.queuedAt = at; app.queuedBy = by; app.notSent = 'It has not reached Approvals yet.'; app.rev = x.rep ? (+x.rep.rev || 0) + 1 : nid.rev; if (x.rep) app.replaces = s(x.rep.approvalId); app.approvalId = ''; if (x.rep) app.sentOutside = ''; }
  /* a version that still waits in Approvals is taken back first: "already sent" means nothing goes out from here */
  var wait = x.already && x.rep && s(x.rep.approvalId) && !iv ? s(x.rep.approvalId) : '', first = wait ? post('field-ops', { action: 'queue_doc', kind: 'pay_app', stop: true, projectId: pid, replaces: wait }).then(function(j){ if (!j || !j.ok) throw new Error('The one in Approvals is still there.'); }) : Promise.resolve();
  return first.then(function(){ return saveApp(pid, app, function(q){ if (x.way === 'payapps') { q.billByWas = q.billBy || ''; q.billBy = 'payapps'; q.billByAt = at; q.billByBy = by; } }); }).then(function(){
    if (!x.edit && !x.gc) fileIt(p, app);
    if (iv && (x.edit || x.already)) followInv(iv, app);
    if (x.edit) { syncWhen(pid, app.id); return x.wait ? send(pid, app.id, x.note).then(function(m){ return { t: 'Saved. ' + m.t, bad: m.bad }; }) : { t: 'Saved. Pay application ' + app.n + ' and its invoice say ' + usd(app.due) + '.' }; }
    if (x.gc) { syncWhen(pid, app.id); return { t: 'Pay application ' + app.n + ' is the invoice: ' + usd(app.due) + (app.status === 'queued' ? ', as soon as it is approved.' : '.') }; }
    if (x.already) { syncWhen(pid, app.id); tellGc(p, app, x.rep && x.rep.gcpId); return { t: 'Pay application ' + app.n + ' is the invoice: ' + usd(app.due) + '. Nothing was sent.' }; }
    return send(pid, app.id, x.note);
  });
}
/* the invoice takes the pay application's new figures (what was paid on it stays) */
function followInv(iv, a){ if (low(iv.source) !== 'pay-app' && !isPA(iv)) return; patchInv(iv.id, function(i){ var o = { amt: r2(a.due), amount: r2(a.due), retainage: r2(a.retainage), completedToDate: r2(a.completed), payApp: s(a.n) }; if (low(i.source) === 'pay-app') { o.drawType = 'Pay application ' + a.n; o.desc = 'Pay application ' + a.n + (a.periodTo ? ' — period to ' + a.periodTo : '') + ' — ' + s(i.project); if (a.ref) { o.fileRef = a.ref; o.fileName = s(a.fileName); } if (a.sentOutside) { o.sentOutside = a.sentOutside; o.sentDate = a.sentOutside; } }
  var got = gotOf(i); if (got > 0.004) { o.openBalance = Math.max(0, r2(a.due - got)); o.status = o.openBalance > 0.005 ? 'partial' : 'paid'; o.paid = o.openBalance <= 0.005; if (!o.paid) o.paidDate = ''; } return o; }); }
/* the paper on the job's documents */
function fileIt(p, a){ try { if (!a.ref || !W._gcAut || !W._gcAut.addJobDoc) return; Promise.resolve(W._gcAut.addJobDoc({ id: 'payapp_' + s(p.id) + '_' + s(a.id) + '_' + (a.hash || '').slice(0, 8), pid: s(p.id), name: a.fileName || 'Pay application ' + a.n, cat: 'Pay Applications', folder: 'Pay Applications', type: a.fileType || 'application/pdf', ref: a.ref, hash: a.hash || '', source: 'pay-app', payAppId: s(a.id), docRead: true, portalShare: false, uploaded: today(), uploadedAt: nowIso(), by: me().name, savedAt: nowIso(), updatedAt: nowIso() })).catch(warn); } catch (e) { warn(e); } }
function token(){ var A = W.__GC_AUTH__; return A && A.fresh ? Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in first.'); return x.access_token; }) : Promise.reject(new Error('Sign in first.')); }
function post(fn, body){ return token().then(function(t){ return W.fetch('/.netlify/functions/' + fn, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }).then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) {} return j; }); }); }
function isGc(p){ if (p.gcJob === true || low(p.hiredBy) === 'gc') return true; if (p.gcJob === false) return false; var c = custOf(p); return !!(c && low(c.type) === 'gc'); }
/* the GC's page shows one that was sent already too; no e-mail goes with it */
function tellGc(p, a, was){ if (!isGc(p)) return; var id = 'AIA_' + s(p.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) + '_' + a.n + (a.rev ? '_r' + a.rev : ''); post('gc-portal', { action: 'gcp-payapp-add', projectId: s(p.id), id: id, number: s(a.n), period: a.periodTo ? 'to ' + day(a.periodTo) : '', amount: a.due, retainage: a.retainage, ref: a.ref, fileName: a.fileName, source: 'upload', already: a.sentOutside, replaces: s(was) })
  .then(function(j){ if (j && j.ok && j.payapp) return saveApp(p.id, { id: a.id, gcpId: s(j.payapp.id) }); }).catch(warn); }
/* into Approvals (PM, then Admin); it goes to the customer only from there */
function send(pid, id, note){
  var p = proj(pid), a = p && arr(p.payApps).filter(function(y){ return s(y.id) === s(id); })[0], m = mineAll().filter(function(y){ return y.pid === s(pid) && y.app && y.app.id === id; })[0];
  a = Object.assign({}, a || {}, m && (!a || low(a.status) !== 'sent') ? m.app : {}); if (!p || !a.id) return Promise.resolve({ t: 'Open the job again.', bad: true });
  var html = '<p>Hello,</p><p>Attached is GrayCo Construction Services\' <b>Application for Payment #' + esc(a.n) + '</b> for <b>' + esc(p.name) + '</b>' + (a.periodTo ? ', period to ' + esc(day(a.periodTo)) : '') + '.</p>' + (s(note) ? '<p>' + esc(note) + '</p>' : '') + '<table style="border-collapse:collapse;font:14px Arial,sans-serif">' + [['Completed and stored to date', a.completed], ['Retainage held', a.retainage], ['Current payment due', a.due]].map(function(x){ return '<tr><td style="padding:3px 12px 3px 0">' + x[0] + '</td><td style="text-align:right"><b>' + usd(x[1]) + '</b></td></tr>'; }).join('') + '</table><p>Thank you,<br>GrayCo Construction Services</p>';
  var fail = function(why){ var t = s(why) || 'There was no connection.'; return saveApp(pid, { id: a.id, notSent: t }).then(function(){ return { t: 'Pay application ' + a.n + ' is saved on the job. It is not in Approvals yet: ' + t, bad: true }; }); };
  var up = typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : Promise.resolve();
  return up.then(function(){ return post('field-ops', { action: 'queue_doc', kind: 'pay_app', projectId: s(pid), number: s(a.n), rev: a.rev || 0, replaces: s(a.replaces), amount: a.due, retainage: a.retainage, period: a.periodTo ? 'to ' + a.periodTo : '', ref: a.ref, fileName: a.fileName, note: s(note), subject: 'Pay Application #' + a.n + ' — ' + s(p.name), title: '🏗 Pay application #' + a.n + ' — ' + s(p.name) + ' — ' + usd(a.due), html: html }); })
    .then(function(j){
      if (!j || !j.ok) return fail(j && j.noEmail ? 'this job has no customer e-mail. Add it on the job, then press Send for approval.' : j && j.notCommercial ? j.error : j && j.retry ? 'the job is still saving. Press Send for approval in a minute.' : '');
      if (j.queued === false) return fail('there is no billing e-mail for the GC. Add it on the GC portal of this job, then press Send for approval.');
      return saveApp(pid, { id: a.id, approvalId: s(j.id) || (j.payapp ? 'appr_gcp_pa_' + s(j.payapp.id) : ''), gcpId: j.payapp ? s(j.payapp.id) : '', notSent: '', status: 'queued' }).then(function(){ syncWhen(pid, a.id); return { t: 'Pay application ' + a.n + ' is in Approvals: PM, then Admin. It is the invoice when it goes out.' }; });
    }, function(e){ warn(e); return fail(''); });
}

/* ── changing one: the pay application and its invoice together ── */
function edit(pid, id){
  var p = proj(pid), a = p && arr(p.payApps).filter(function(x){ return s(x.id) === s(id); })[0]; if (!a) return null;
  if (a.lines) { box('<h3>Pay application ' + esc(a.n) + '</h3>' + jobLine(p) + '<p>It was made in the CRM and its PDF has these figures. To change it, void its invoice and make it again. The old one is kept.</p><div class="f"><button type="button" class="go" data-pa="x">OK</button></div>', function(){}); return null; }
  var iv = invOf(p, a); if (iv && paid(iv) && !books()) { toast('It is paid. The office changes it.', true); return null; }
  var f = { n: a.n, periodTo: C().ymd(a.periodTo), contract: a.contract != null ? a.contract : null, changeOrders: a.changeOrders != null ? a.changeOrders : null, completed: a.completed, retainage: a.retainage, previous: a.previous != null ? a.previous : null, due: a.due };
  return check(pid, { f: f, edit: a, file: { ref: s(a.ref), name: s(a.fileName) || (a.ref ? 'Pay application ' + a.n : '') } });
}

/* ── one that is on the GC's page or in the job without an invoice ── */
function fromGc(pid, x, done){
  var f = { n: s(x.number).replace(/\D/g, ''), due: num(x.amount) || null, retainage: x.retainage == null || x.retainage === '' ? null : num(x.retainage) }, p = proj(pid), ref = s(x.ref), file = { ref: ref, name: s(x.fileName) || 'Pay application ' + s(x.number) };
  var open = function(g){ var o = Object.assign({ n: '', periodTo: '', contract: null, changeOrders: null, completed: null, retainage: null, previous: null, due: null }, g || {}); if (f.n) o.n = f.n; if (f.due) o.due = f.due; if (f.retainage) o.retainage = f.retainage; if (!o.periodTo) o.periodTo = C().ymd(x.period);
    return check(pid, { f: o, gc: x, file: file, done: function(){ if (low(x.status) === 'paid' || num(x.paidAmount) > 0) later(function(){ var p2 = proj(pid), iv = p2 && gcInv(p2, x); if (iv && !paid(iv)) pay(pid, iv, { amount: num(x.paidAmount) || num(x.amount), date: s(x.paidAt).slice(0, 10), was: true }); }, 700); if (done) done(); } }); };
  if (!ref || !p) return Promise.resolve(open());
  box('<h3>Reading the pay application</h3>' + jobLine(p) + '<p>One moment.</p>', function(){}); BX.busy = true;
  return fileOf(ref, file.name).then(function(fl){ return fl ? readPaper(fl, ref) : null; }).catch(function(e){ warn(e); return null; }).then(open);
}
function fileOf(ref, name){ return Promise.resolve(W._gcFileUrl ? W._gcFileUrl(ref) : '').then(function(u){ return u ? W.fetch(u) : null; }).then(function(r){ return r && r.ok !== false ? r.blob() : null; }).then(function(b){ if (!b) return null; var ext = (/\.([a-z0-9]+)$/.exec(ref) || [])[1] || 'pdf'; return new File([b], /\.[a-z0-9]{3,4}$/i.test(name) ? name : name + '.' + ext, { type: b.type || (ext === 'pdf' ? 'application/pdf' : '') }); }); }
/* a pay application among the job's documents: its invoice and its record are one thing. → { has, t } it is here already · { id, keep } */
function fromDoc(pid, iv, ref, name){
  var p = proj(pid), n = +(iv && iv.payApp); if (!p || !(n > 0) || !show(p) || !may(p)) return null;
  var h = C().sentOf(p).filter(function(a){ return C().n0(a.n) === n; })[0]; if (h) return { has: h, t: stand(p, h).t };
  var nid = newId(p, n), nn = function(v){ return v == null || v === '' ? null : r2(v); };
  return { id: nid.id, keep: function(){ var app = { id: nid.id, v: 1, rev: nid.rev, n: n, status: 'sent', source: 'document', sentOutside: C().ymd(iv.date) || today(), periodTo: C().ymd(iv.periodTo), contract: null, changeOrders: null, completed: nn(iv.completedToDate), retainage: nn(iv.retainage), previous: null, due: r2(iv.amountDue), ref: s(ref), hash: (/crm-files\/([0-9a-f]{64})/.exec(s(ref)) || [])[1] || '', fileName: s(name), at: nowIso(), by: me().name, date: today() };
    return saveApp(pid, app).then(function(){ syncWhen(pid, app.id); }); } };
}
/* it is on an invoice somebody typed: tie them, no figure of the invoice changes */
function tie(pid, x){
  var p = proj(pid); if (!p) return; var L = invs().filter(function(i){ return s(i.pid || i.projectId) === s(pid) && /^(client|customer|)$/.test(low(i.type)) && !i.sub && !dead(i) && !s(i.payAppId); }), want = r2(x.amount != null ? x.amount : x.due);
  L.sort(function(a, b){ return Math.abs(amtOf(a) - want) - Math.abs(amtOf(b) - want); });
  if (!L.length) { toast('This job has no other invoice to tie it to.', true); return; }
  var o = box('<h3>Which invoice is pay application ' + esc(x.number || x.n) + '?</h3>' + jobLine(p) + '<p>It is for ' + usd(want) + '. The invoice stays as it is.</p>' + L.slice(0, 30).map(function(i){ return '<label class="o"><input type="radio" name="pa-iv" value="' + esc(i.id) + '"><span>' + usd(amtOf(i)) + ' · ' + esc(s(i.desc || i.drawType) || 'Invoice') + '<small>' + esc([s(i.invNum || i.num), day(i.date), paid(i) ? 'paid' : 'open'].filter(Boolean).join(' · ')) + '</small></span></label>'; }).join('') + '<div class="e" role="alert"></div><div class="f"><button type="button" class="go" data-pa="tie">It is this one</button><button type="button" data-pa="x">Cancel</button></div>', function(k){
    if (k !== 'tie' || BX.busy) return; var e = o.querySelector('[name="pa-iv"]:checked'); if (!e) { o.querySelector('.e').textContent = 'Pick the invoice.'; return; } BX.busy = true; var iid = e.value, iv = L.filter(function(i){ return s(i.id) === iid; })[0];
    var n = s(x.number || x.n).replace(/\D/g, ''), app = x.payAppRec ? { id: s(x.id), v: 1, status: 'sent', notSent: '' } : { id: newId(p, n || 0).id, v: 1, n: +n || 0, periodTo: C().ymd(x.period), retainage: r2(x.retainage), due: want, ref: s(x.ref), fileName: s(x.fileName), status: 'sent', source: 'gc page', gcpId: s(x.id), approvalId: 'appr_gcp_pa_' + s(x.id), tied: iid, at: nowIso(), by: me().name };
    patchInv(iid, function(i){ return { payAppId: app.id, payApp: s(x.number || x.n), payAppLinked: me().name, retainage: i.retainage != null ? i.retainage : r2(x.retainage) }; });   /* first, so no second invoice is made */
    saveApp(pid, app).then(function(){ close(); toast('Pay application ' + (x.number || x.n) + ' is on that invoice.'); later(paint, 60); }, function(er){ warn(er); BX.busy = false; o.querySelector('.e').textContent = 'It did not save. Try again.'; }); });
}

/* ── a payment: one, on the invoice; the GC page reads it from there ── */
function pay(pid, iv, opt){
  opt = opt || {}; var p = proj(pid), B = W._gcBillMethods; if (!p || !iv || !B) return null;
  var open = Math.max(0, r2(amtOf(iv) - gotOf(iv))); if (paid(iv) || !(open > 0)) { toast('It is already paid.'); return null; }
  var o = box('<h3>Payment on pay application ' + esc(s(iv.payApp || iv.payAppNum)) + '</h3>' + jobLine(p) + '<p>' + (opt.was ? 'It was marked paid before. Is this what came in?' : 'Still open: ' + usd(open) + '. A smaller payment leaves the rest open.') + '</p><div class="g"><label>Amount<input type="text" inputmode="decimal" name="a" value="' + esc(show2(opt.amount ? Math.min(open, num(opt.amount)) : open)) + '"></label><label>Day<input type="date" name="d" value="' + esc(opt.date || today()) + '"></label><label>How<select name="m"><option>Check</option><option>Transfer</option><option>Card</option><option>Other</option></select></label><label>Check number or note<input type="text" name="r"></label></div><div class="e" role="alert"></div><div class="f"><button type="button" class="go" data-pa="pay">Record the payment</button><button type="button" data-pa="x">Cancel</button></div>', function(k){
    if (k !== 'pay' || BX.busy) return; var v = function(n){ return s(o.querySelector('[name="' + n + '"]').value); }, a = C().num(v('a')), e = o.querySelector('.e');
    if (!(a > 0)) { e.textContent = 'Type the amount that came in.'; return; } if (!/^\d{4}-/.test(v('d'))) { e.textContent = 'Put in the day.'; return; }
    var now = invs().filter(function(i){ return s(i.id) === s(iv.id); })[0] || iv, left = r2(amtOf(now) - gotOf(now)); if (a > left + 0.004) { e.textContent = 'Only ' + usd(left) + ' is still open.'; return; }
    BX.busy = true; B.recordPayment(iv.id, { amount: a, date: v('d'), method: v('m'), ref: v('r') }).then(function(r){ if (r && r.error) { BX.busy = false; e.textContent = r.error; return; } close(); toast(usd(a) + ' recorded' + (a < left - 0.004 ? '. ' + usd(left - a) + ' is still open.' : '. It is paid.')); later(function(){ paint(); if (opt.done) opt.done(); }, 60); }); });
  return o;
}
function payApp(pid, id, done){ var p = proj(pid), a = p && arr(p.payApps).filter(function(x){ return s(x.id) === s(id); })[0]; if (!a) return null; var iv = invOf(p, a); if (iv) return pay(pid, iv, { done: done }); toast(low(a.status) === 'queued' ? 'It is not approved yet, so there is no invoice to pay.' : 'It has no invoice yet. Make it the invoice first.', true); return null; }
function payGc(pid, x, done){ var p = proj(pid), iv = p && gcInv(p, x); if (iv) { pay(pid, iv, { done: done }); return true; } if (p && show(p) && may(p)) { toast('Make it the invoice first. Then the payment goes on it.'); fromGc(pid, x, done); return true; } return false; }

/* ── a job that is not commercial: what it already has, to read ── */
function records(pid){
  var p = proj(pid); if (!p) return null; var L = C().sentOf(p), held = C().held(p), can = may(p);
  if (!L.length || !sees(p)) { toast(show(p) ? 'No pay applications yet.' : C().REFUSE, true); return null; }
  var A = W._gcA8 && W._gcA8.payApp;
  return box('<h3>Earlier pay applications</h3>' + jobLine(p) + '<p>This is not a commercial job, so it is billed with invoices. These stay to read, with the money still to come in.</p>' + L.map(function(a){ var st = stand(p, a); return '<div class="r" data-pa-rec="' + esc(a.id) + '"><span class="t"><b>Pay application ' + esc(a.n) + '</b> · ' + usd(a.due) + '<small>' + esc([a.periodTo ? 'period to ' + day(C().ymd(a.periodTo) || a.periodTo) : '', 'retainage ' + usd(a.retainage), st.t].filter(Boolean).join(' · ')) + '</small></span>' + (a.ref ? '<button type="button" data-pa="pp:' + esc(a.id) + '">Open</button>' : '') + (can && st.iv && st.k !== 'paid' ? '<button type="button" data-pa="pay:' + esc(a.id) + '">Record a payment</button>' : '') + '</div>'; }).join('')
    + (held > 0 ? '<div class="r"><span class="t"><b>Retainage still held</b> · ' + usd(held) + '</span>' + (can && A && A.billRetainage ? '<button type="button" data-pa="ret">Bill it</button>' : '') + '</div>' : '') + '<div class="f"><button type="button" class="go" data-pa="x">Close</button></div>', function(k){
      var id = k.slice(k.indexOf(':') + 1), a = L.filter(function(y){ return s(y.id) === id; })[0]; if (/^pp:/.test(k)) openPaper(a.ref, a.fileName); if (/^pay:/.test(k)) payApp(pid, id); if (k === 'ret') { BX.busy = true; Promise.resolve(A.billRetainage(s(pid))).then(function(){ close(); paint(); }); } }, true);
}
/* what "Pay apps" opens anywhere: the builder on a commercial job, the records on any other */
function openAny(pid){ var p = proj(pid); if (p && show(p)) { if (sees(p)) return true; toast('Pay applications are for the office and the project manager.', true); return false; } records(pid); return false; }
/* who may see amounts here: not the people who see no money, but a PM always on the own job */
function sees(p){ return !!p && (!noMoney() || may(p)); }
/* the button of the job tools: 'make' on a commercial job · 'rec' = only what is there already · '' = nothing */
function bar(p){ if (!p || !C() || !sees(p)) return ''; return show(p) ? 'make' : C().sentOf(p).length ? 'rec' : ''; }
/* papers of the library that only go with a pay application */
var PAPERS = { gcb_sov: 1, gcb_pay_app: 1 };
function paper(p, doc){ return !PAPERS[s(doc)] || show(p); }
/* an approval card of a schedule of values on a job that is not commercial is not asked */
function card(x){ if (!x || x.kind !== 'gcp_sov') return true; var p = proj(x.jobId || x.pid); return !p || show(p); }

/* ── the paper ── */
function openPaper(ref, name){
  if (!ref || !W._gcFileUrl) return false; var w = null, xl = /\.xlsx?$/i.test(ref); if (!xl) try { w = W.open('', '_blank'); } catch (e) {}
  Promise.resolve(W._gcFileUrl(ref)).then(function(u){ if (!u) throw new Error('no address'); if (w && !w.closed) { w.location.href = u; return; } var a = D.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; if (xl) a.download = s(name) || 'Pay application.xlsx'; D.body.appendChild(a); a.click(); a.remove(); }).catch(function(e){ warn(e); try { if (w) w.close(); } catch (x) {} toast('The paper is not on this computer yet. Try again in a minute.', true); });
  return true;
}
function paperOf(iv){ if (!iv || !isPA(iv) || !s(iv.fileRef)) return ''; return low(iv.source) === 'pay-app' || iv.fromDoc ? s(iv.fileRef) : ''; }

/* ── the job's line: use one, and those without an invoice ── */
var GC = {};   /* pid → { at, list } what the GC's page has */
function loadGc(pid){ var g = GC[pid]; if (g && (g.busy || Date.now() - g.at < 60000)) return; GC[pid] = { at: Date.now(), busy: true, list: g ? g.list : [] };
  post('gc-portal', { action: 'gcp-state', projectId: pid }).then(function(j){ GC[pid] = { at: Date.now(), list: arr(j && j.state && j.state.payapps) }; paint(); }, function(e){ warn(e); GC[pid] = { at: Date.now(), list: g ? g.list : [] }; }); }
function loose(p){
  var out = []; C().sentOf(p).forEach(function(a){ if (s(a.notSent) && !invOf(p, a)) out.push({ k: 'send', n: a.n, id: s(a.id), why: s(a.notSent), a: a }); else if (low(a.status) !== 'queued' && !invOf(p, a) && num(a.due) > 0 && !invs().some(function(i){ return s(i.payAppId) === s(a.id); })) out.push({ k: 'app', n: a.n, id: s(a.id), a: a }); });
  arr((GC[s(p.id)] || {}).list).forEach(function(x){ if (low(x.status) === 'void' || arr(p.payApps).some(function(a){ return C().gcIdOf(a) === s(x.id); }) || gcInv(p, x) || s(x.invId)) return; out.push({ k: 'gc', n: x.number, id: s(x.id), x: x }); });
  return out;
}
function stripHtml(p){
  var o = offer(p), h = '', L = loose(p), held = C().held(p), sent = C().sentOf(p);
  if (o.show) h += '<div class="l"><span>' + (o.first ? '<b>Bill this job with a pay application</b><small>Public or Davis-Bacon job. The pay application is the invoice.</small>' : sent.length ? 'This job is billed with pay applications<small>Each one is its invoice.</small>' : 'Does this customer want an application for payment?<small>It is the invoice then.</small>') + '</span><button type="button"' + (o.first ? ' class="go"' : '') + ' data-pas="start">Use a pay application</button></div>';
  else if (sent.length) h += '<div class="l"><span>Earlier pay applications: ' + sent.length + (held > 0 ? '<small>Retainage still held: ' + usd(held) + '</small>' : '') + '</span><button type="button" data-pas="rec">Open</button></div>';
  L.forEach(function(x){ h += x.k === 'send' ? '<div class="l" data-pas-l="' + esc(x.n) + '"><span>Pay application ' + esc(x.n) + ' is not in Approvals yet<small>' + esc(x.why) + '</small></span><button type="button" class="go" data-pas="send" data-id="' + esc(x.id) + '">Send for approval</button></div>'
    : '<div class="l" data-pas-l="' + esc(x.n) + '"><span>Pay application ' + esc(x.n) + ' has no invoice yet<small>' + usd(x.x ? x.x.amount : x.a.due) + '</small></span>' + '<button type="button" class="go" data-pas="mk:' + x.k + '" data-id="' + esc(x.id) + '">Make it the invoice</button>' + '<button type="button" data-pas="tie:' + x.k + '" data-id="' + esc(x.id) + '">It is already on invoice …</button></div>'; });
  return h;
}
function stripClick(e){
  var b = e.target.closest && e.target.closest('[data-pas]'); if (!b) return; e.preventDefault(); e.stopPropagation(); var pid = b.closest('[data-pap-pid]').getAttribute('data-pap-pid'), k = b.getAttribute('data-pas'), id = b.getAttribute('data-id'), p = proj(pid); if (!p) return;
  if (k === 'start') return start(pid); if (k === 'rec') return records(pid);
  if (k === 'send') { b.disabled = true; b.textContent = 'Sending…'; send(pid, id).then(function(m){ toast(m.t, m.bad); paint(true); }); return; }
  var x = loose(p).filter(function(y){ return y.id === id; })[0]; if (!x) return; var gc = x.x || { id: x.id, number: x.a.n, amount: x.a.due, retainage: x.a.retainage, period: x.a.periodTo, ref: x.a.ref, fileName: x.a.fileName, payAppRec: true, status: x.a.status };
  if (/^tie/.test(k)) return tie(pid, gc);
  if (x.k === 'gc') return fromGc(pid, gc);
  /* it is on the job already: its own day decides, no card is asked for */
  saveApp(pid, { id: x.id, sentOutside: s(x.a.sentAt || x.a.queuedAt || x.a.date).slice(0, 10) || today(), sentFrom: 'before' }).then(function(){ syncWhen(pid, x.id); toast('Pay application ' + x.n + ' is the invoice now.'); });
}
function strip(host, pid, first){
  var p = proj(pid), el = host.querySelector(':scope > .gc-pap-s, .gc-pap-s[data-pap-pid]'), h = p && C() && may(p) ? stripHtml(p) : '';
  if (h && isGc(p)) loadGc(s(pid)); else if (p && C() && may(p) && isGc(p) && C().sentOf(p).length) loadGc(s(pid));
  if (!h) { if (el) el.remove(); return; }
  css(); if (!el) { el = D.createElement('div'); el.className = 'gc-pap-s'; el.addEventListener('click', stripClick); var bar = D.getElementById('_gcProjInvBar'); if (first) host.appendChild(el); else host.insertBefore(el, bar && bar.parentNode === host ? bar.nextSibling : host.firstChild); }
  el.setAttribute('data-pap-pid', s(pid)); if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
}
function paint(){
  if (!C()) return;
  try { var m = D.getElementById('gc-projinv-mount'), pid = m && s(m.getAttribute('data-pid')); if (m && pid && m.firstElementChild) strip(m, pid); } catch (e) { warn(e); }
  try { Array.prototype.forEach.call(D.querySelectorAll('[data-pap-host]'), function(x){ strip(x, x.getAttribute('data-pap-host'), true); }); } catch (e) { warn(e); }
}

/* ── New invoice window: the choice comes with a commercial job and goes with it ── */
function choice(ov){
  var sel = ov.querySelector('#_ie_pid'); if (!sel || !C()) return; css();
  function put(){ var old = ov.querySelector('.gc-pap-s'), p = proj(sel.value), o = offer(p); if (old) old.remove(); if (!p || !o.show || !may(p)) return;
    var el = D.createElement('div'); el.className = 'gc-pap-s'; el.setAttribute('data-pa-choice', o.first ? 'first' : 'also'); el.innerHTML = '<div class="l"><span>' + (o.first ? '<b>Bill this job with a pay application</b><small>Public or Davis-Bacon job. The pay application is the invoice.</small>' : 'Does this customer want an application for payment?') + '</span><button type="button"' + (o.first ? ' class="go"' : '') + '>Use a pay application</button></div>';
    el.querySelector('button').onclick = function(e){ e.preventDefault(); ov.remove(); start(s(p.id)); }; sel.insertAdjacentElement('afterend', el); }
  sel.addEventListener('change', put); put();
}
/* an invoice that is a pay application: its amount is changed on the pay application */
function tied(ov, iv){
  var am = ov.querySelector('#_ie_amt'), p = proj(iv.pid), a = p && arr(p.payApps).filter(function(x){ return s(x.id) === s(iv.payAppId); })[0]; if (!am || !a) return; css();
  am.readOnly = true; am.style.background = '#f1f5f9'; var j = ov.querySelector('#_ie_pid'); if (j) j.disabled = true;
  var el = D.createElement('div'); el.className = 'gc-pap-s'; el.setAttribute('data-pa-tied', s(a.id)); el.innerHTML = '<div class="l"><span>This is pay application ' + esc(a.n) + '. Its amount is changed there, for both.</span><button type="button" class="go">Change the figures</button></div>';
  el.querySelector('button').onclick = function(e){ e.preventDefault(); ov.remove(); edit(s(p.id), s(a.id)); }; if (j) j.insertAdjacentElement('afterend', el);
}
function wrap(){
  var f = W._gcInvoiceEditor;
  if (typeof f === 'function' && !f.__pap) { var w = function(id, pid){ var r = f.apply(this, arguments); return Promise.resolve(r).then(function(x){ try { var ov = D.getElementById('_gcInvEditOv'); if (ov && !ov.querySelector('.gc-pap-s')) { var iv = id ? invs().filter(function(i){ return s(i.id) === s(id); })[0] : null; if (iv && isPA(iv)) tied(ov, iv); else if (!iv) choice(ov); } } catch (e) { warn(e); } return x; }); }; Object.keys(f).forEach(function(k){ w[k] = f[k]; }); w.__pap = 1; W._gcInvoiceEditor = w; }
  ['_gcViewInvoicePDF', '_gcDownloadCustomerInvoice'].forEach(function(n){ var g = W[n]; if (typeof g !== 'function' || g.__pap) return;
    var v = function(id){ if (!W.__gcInvoiceReturnHTML) { var iv = invs().filter(function(i){ return s(i.id) === s(id); })[0], ref = paperOf(iv); if (ref && openPaper(ref, iv.fileName)) return; } return g.apply(this, arguments); }; Object.keys(g).forEach(function(k){ v[k] = g[k]; }); v.__pap = 1; W[n] = v; });
}

W._gcPayApps = { offer: offer, bar: bar, sees: sees, paper: paper, card: card, rev: function(x, n){ return rev(typeof x === 'object' ? x : proj(x), n); }, show: show, may: may, start: start, take: take, check: check, edit: edit, records: records, openAny: openAny, stand: stand, invOf: invOf, payApp: payApp, payGc: payGc, fromGc: fromGc, fromDoc: fromDoc, setWay: setWay, isPA: isPA, paperOf: paperOf, openPaper: openPaper, paint: paint, wrap: wrap, together: together,
  mark: function(iv){ return isPA(iv) ? '<span class="gc-pap-m" data-pa-mark>Pay app</span>' : ''; }, choiceFor: function(pid){ var p = proj(pid); return !!p && show(p) && may(p); }, sheetWords: sheetWords, _loose: function(pid){ return loose(proj(pid)); } };
function all(){ wrap(); css(); try { putBack(); } catch (e) { warn(e); } try { together(); } catch (e) { warn(e); } paint(); }
W.addEventListener('gc-sync-updated', function(){ later(all, 0); }); W.addEventListener('gc-approvals-changed', function(){ later(paint, 0); });
(W.__gcJobPaint = W.__gcJobPaint || []).push(function(){ wrap(); try { together(); } catch (e) { warn(e); } paint(); });
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', all); else all();
W.addEventListener('load', wrap);
try { console.log('[GC] Pay applications are our invoices (patch PAYAPPINV)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
