/* ═══ patch POPAPER — the supplier PURCHASE ORDER paper (desktop + phone).   window._gcPoPaper
   Owner 12/13: "supplier purchase order paperwork for commercial jobs and any job built in the estimate builder".
   · 🚚 POs on every job bar (and 📄 PO / 📦 Received on the phone's Subs & materials, 📄 PO paper on 📨 Proposals → Supplier orders
     and on the ✅ Approvals card): the PO as a clean paper — GrayCo letterhead, the job-based PO number (never reused), date,
     supplier, ship-to job address, needed-by, the contact on site, the lines (qty / unit / description / spec / sheet ref; a blank
     quantity stays blank and blocks sending), notes / terms, the tax-exempt note on a tax-exempt commercial job, the signature lines.
   · Two copies: SUPPLIER (no prices — unless an Owner / Admin ticks "include agreed unit prices", off by default) and INTERNAL (our
     costs + the PO total that counts as Committed) — the internal copy only for staff with cost permission (the server strips cost
     for everyone else: netlify/functions/popaper.js).
   · ⬇ PDF (made on the server, the same writer as the e-mailed copy), 🖨 Print, ✎ Edit, the status (draft → sent → confirmed →
     partly delivered / delivered → closed; "sent" only by ✅ Approve, which e-mails the supplier copy as a PDF), 📦 Mark received.
   · New PO from the sold estimate or from the job's takeoff material list (PlanBuilder / ⚡ Auto takeoff) — a DRAFT + its ✅ Approvals card.
   · The PDF that went out is filed in the job's documents ("Purchase orders", internal — never in the customer portal).
   · Cost codes: a sent PO counts as Committed at its INTERNAL cost (Σ qty × unit cost), unless the job already has a material-PO
     expense row for the same PO number. No timers: everything happens when someone opens a screen. ═══ */
(function(){
'use strict';
if (window.__GC_PATCH_POPAPER__) return; window.__GC_PATCH_POPAPER__ = true;
var W = window, D = document, P = W.GCPoPaper; if (!P) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[POPAPER]', e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token()) || (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
var FN = '/.netlify/functions/popaper';
function call(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'No connection — try again.' }; });
}
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function toast(t, bad){
  try { if (W._gcToast) return W._gcToast(t, bad ? 'error' : 'ok'); } catch (e) {}
  var d = D.createElement('div'); d.className = 'gcpo-toast' + (bad ? ' bad' : ''); d.textContent = t; D.body.appendChild(d); later(function(){ d.remove(); }, 4200);
}

/* ── style (white + gold, green actions; no navy) ── */
function css(){
  if (D.getElementById('gcpo-css')) return;
  var st = D.createElement('style'); st.id = 'gcpo-css';
  st.textContent = P.CSS + '#gcpo-ov{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:100050;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}' +
    '#gcpo-ov .box{background:#f9fafb;border-radius:12px;width:100%;max-width:900px;box-shadow:0 12px 40px rgba(0,0,0,.25);border-top:4px solid #d4a017}' +
    '#gcpo-ov .bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid #e5e7eb;background:#fff;border-radius:12px 12px 0 0}' +
    '#gcpo-ov .bar h3{margin:0;font-size:16px;flex:1;min-width:180px;color:#111827}#gcpo-ov .chip{font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;background:#f3f4f6;color:#374151}' +
    '#gcpo-ov .chip.sent,#gcpo-ov .chip.confirmed{background:#dbeafe;color:#1e40af}#gcpo-ov .chip.delivered,#gcpo-ov .chip.closed{background:#d1fae5;color:#065f46}#gcpo-ov .chip.partial{background:#fef3c7;color:#92400e}#gcpo-ov .chip.void{background:#fee2e2;color:#991b1b}' +
    '#gcpo-ov .b{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:13.5px;min-height:38px;color:#111827}#gcpo-ov .b.go{background:#059669;border-color:#059669;color:#fff}#gcpo-ov .b.on{background:#fef3c7;border-color:#d4a017}#gcpo-ov .b.no{color:#b91c1c}#gcpo-ov .b[disabled]{opacity:.5}' +
    '#gcpo-ov .tools{display:flex;gap:6px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid #e5e7eb;align-items:center}#gcpo-ov .steps{display:flex;gap:4px;flex-wrap:wrap;padding:8px 14px;font-size:12px}' +
    '#gcpo-ov .steps span{padding:3px 8px;border-radius:6px;background:#eef2f7;color:#6b7280}#gcpo-ov .steps span.now{background:#d4a017;color:#fff;font-weight:800}#gcpo-ov .steps span.done{background:#d1fae5;color:#065f46}' +
    '#gcpo-ov .pv{padding:14px;overflow:auto}#gcpo-ov .msg{padding:0 14px;font-weight:700;font-size:13px;min-height:4px}#gcpo-ov .msg.bad{color:#b91c1c}#gcpo-ov .msg.ok{color:#047857}' +
    '#gcpo-ov .frm{padding:14px;display:grid;gap:10px}#gcpo-ov label{font-size:12px;font-weight:700;color:#374151;display:block}#gcpo-ov input,#gcpo-ov textarea,#gcpo-ov select{width:100%;box-sizing:border-box;padding:9px;border:1px solid #d1d5db;border-radius:8px;font-size:15px;background:#fff;color:#111827}' +
    '#gcpo-ov .ln{display:grid;grid-template-columns:2fr 80px 70px 1.4fr 80px;gap:6px;align-items:end;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:8px}#gcpo-ov .ln.c{grid-template-columns:2fr 80px 70px 1.4fr 80px 90px 90px}' +
    '#gcpo-ov .row{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}#gcpo-ov .row .t{flex:1;min-width:180px}#gcpo-ov .row .m{color:#6b7280;font-size:12.5px}' +
    '#gcpo-ov .need{color:#b45309;font-weight:800}#gcpo-ov .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '.gcpo-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#065f46;color:#fff;padding:10px 16px;border-radius:10px;z-index:100060;font-weight:700}.gcpo-toast.bad{background:#b91c1c}' +
    '@media (max-width:600px){#gcpo-ov{padding:0}#gcpo-ov .box{border-radius:0;min-height:100%}#gcpo-ov .ln,#gcpo-ov .ln.c{grid-template-columns:1fr 1fr}#gcpo-ov .ln .d{grid-column:1/-1}#gcpo-ov .two{grid-template-columns:1fr}#gcpo-ov .b{min-height:44px}}';
  D.head.appendChild(st);
}

/* ── the dialog ── */
var V = { po: null, d: null, copy: 'supplier', mode: 'paper', msg: '', bad: false };
function ov(){ css(); var o = D.getElementById('gcpo-ov'); if (!o) { o = D.createElement('div'); o.id = 'gcpo-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); D.body.appendChild(o); } return o; }
function close(){ var o = D.getElementById('gcpo-ov'); if (o) o.remove(); V.d = null; }
function say(t, bad){ V.msg = t || ''; V.bad = !!bad; var m = D.querySelector('#gcpo-ov .msg'); if (m) { m.textContent = V.msg; m.className = 'msg ' + (V.bad ? 'bad' : 'ok'); } }
function steps(st){
  var L = ['draft', 'sent', 'confirmed', st === 'partial' ? 'partial' : 'delivered', 'closed'], i = L.indexOf(st);
  if (st === 'void') return '<div class="steps"><span class="now">Void</span></div>';
  return '<div class="steps">' + L.map(function(k, n){ return '<span class="' + (n === i ? 'now' : n < i ? 'done' : '') + '">' + esc(P.LABEL[k]) + '</span>'; }).join('<span style="background:none">›</span>') + '</div>';
}
function paint(){
  var o = ov(), d = V.d; if (!d) return;
  var po = d.po, st = po.statusNow, can = d.can || {}, m = V.copy === 'internal' && d.internal ? d.internal : d.supplier;
  var h = '<div class="box"><div class="bar"><h3>🚚 PO ' + esc(m.no) + ' · ' + esc(m.supplier.name) + '<div style="font-size:12px;color:#6b7280;font-weight:600">' + esc(d.job.name) + '</div></h3><span class="chip ' + esc(st) + '">' + esc(P.LABEL[st]) + '</span><button class="b" data-po="x" aria-label="Close">✕</button></div>' + steps(st);
  h += '<div class="tools">';
  if (V.mode === 'paper') {
    h += '<button class="b' + (V.copy === 'supplier' ? ' on' : '') + '" data-po="copy" data-v="supplier">Supplier copy</button>' + (d.internal ? '<button class="b' + (V.copy === 'internal' ? ' on' : '') + '" data-po="copy" data-v="internal">Internal copy (costs)</button>' : '');
    h += '<button class="b" data-po="pdf">⬇ PDF</button><button class="b" data-po="print">🖨 Print</button>';
    if (can.edit && st !== 'closed' && st !== 'void') h += '<button class="b" data-po="edit">✎ Edit</button>';
    if (/^(sent|confirmed|partial|delivered)$/.test(st) && can.receive) h += '<button class="b go" data-po="recv">📦 Mark received</button>';
    if (can.edit) (P.MOVES[st] || []).forEach(function(k){ if (k === 'partial') return; h += '<button class="b' + (k === 'void' ? ' no' : '') + '" data-po="move" data-v="' + k + '">' + (k === 'void' ? 'Void' : 'Mark ' + esc(P.LABEL[k].toLowerCase())) + '</button>'; });
    if (can.owner) h += '<label style="display:flex;gap:6px;align-items:center;font-weight:600;font-size:12.5px;width:auto"><input type="checkbox" data-po="prices" style="width:auto"' + (po.includePrices ? ' checked' : '') + '> Include agreed unit prices on the supplier copy</label>';
  }
  h += '</div><div class="msg ' + (V.bad ? 'bad' : 'ok') + '">' + esc(V.msg) + '</div>';
  if (V.mode === 'paper') {
    if (st === 'draft') h += '<div style="padding:8px 14px 0;font-size:12.5px;color:#374151">Draft — the supplier gets this copy as a PDF when it is approved in ✅ Approvals' + (po.blockers.length ? ' — <b class="need">' + esc(po.blockers.join(' ')) + '</b>' : '.') + '</div>';
    h += '<div class="pv">' + P.html(m, { received: st !== 'draft' }) + '</div>';
  } else if (V.mode === 'edit') h += editHtml(d);
  else if (V.mode === 'recv') h += recvHtml(d);
  o.innerHTML = h + '</div>';
}
function editHtml(d){
  var po = d.po, can = d.can || {}, draft = po.statusNow === 'draft', sc = po.siteContact || {}, tx = po.taxExempt || {};
  var h = '<div class="frm"><div class="two"><div><label>Needed by</label><input type="date" data-e="neededBy" value="' + esc(po.neededBy) + '"></div><div><label>Ship to (job address)</label><input data-e="shipTo" value="' + esc(po.shipTo || d.job.address) + '" placeholder="enter address"></div>' +
    '<div><label>Contact on site</label><input data-e="scName" value="' + esc(sc.name) + '" placeholder="enter name"></div><div><label>Site contact phone</label><input data-e="scPhone" inputmode="tel" value="' + esc(sc.phone) + '" placeholder="enter phone"></div></div>' +
    '<div><label>Notes to the supplier</label><textarea data-e="notes" rows="3">' + esc(po.notes) + '</textarea></div>';
  if (d.job.commercial) h += '<div class="two"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-e="taxOn" style="width:auto"' + (tx.on ? ' checked' : '') + '> Tax-exempt job (prints the exemption note)</label><div><label>Exemption certificate #</label><input data-e="taxCert" value="' + esc(tx.cert) + '" placeholder="enter certificate #"></div></div>';
  if (draft) {
    h += '<div style="font-weight:800;margin-top:4px">Lines <span style="font-weight:500;color:#6b7280;font-size:12px">— a blank quantity stays blank and blocks sending' + (can.cost ? '; unit cost is internal, the agreed price shows on the supplier copy only when an Owner ticks it' : '') + '</span></div>';
    arr(po.items).forEach(function(it, i){
      h += '<div class="ln' + (can.cost ? ' c' : '') + '" data-ln="' + i + '"><div class="d"><label>Description</label><input data-l="desc" value="' + esc(it.desc) + '"></div><div><label>Qty</label><input data-l="qty" inputmode="decimal" value="' + esc(it.qty == null ? '' : it.qty) + '" placeholder="enter qty"></div><div><label>Unit</label><input data-l="unit" value="' + esc(it.unit) + '"></div>' +
        '<div class="d"><label>Spec</label><input data-l="spec" value="' + esc(it.spec) + '"></div><div><label>Sheet</label><input data-l="sheet" value="' + esc(it.sheet) + '"></div>' +
        (can.cost ? '<div><label>Unit cost</label><input data-l="cost" inputmode="decimal" value="' + esc(it.cost == null ? '' : it.cost) + '" placeholder="enter cost"></div><div><label>Agreed price</label><input data-l="agreedPrice" inputmode="decimal" value="' + esc(it.agreedPrice == null ? '' : it.agreedPrice) + '"></div>' : '') + '</div>';
    });
  } else h += '<div style="font-size:12.5px;color:#6b7280">The lines of a sent PO stay as sent — use 📦 Mark received for what arrived.</div>';
  return h + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="b go" data-po="save">💾 Save</button><button class="b" data-po="back">Cancel</button></div></div>';
}
function recvHtml(d){
  var h = '<div class="frm"><div style="font-size:13px;color:#374151">Type how many came <b>today</b> for each line (it adds to what was already received).</div>';
  arr(d.po.items).forEach(function(it, i){ var q = P.qtyOf(it), got = +it.received || 0;
    h += '<div class="row" data-rl="' + i + '"><div class="t"><b>' + esc(it.desc) + '</b><div class="m">Ordered ' + esc(q == null ? '—' : q) + ' ' + esc(it.unit) + ' · received so far ' + esc(got) + (q != null && got >= q ? ' ✓' : '') + '</div></div><input data-rq inputmode="decimal" placeholder="came today" style="width:120px;flex:none"></div>'; });
  return h + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="b go" data-po="recvsave">📦 Save received</button><button class="b" data-po="back">Cancel</button></div></div>';
}
function load(q){
  css(); V.mode = 'paper'; V.msg = ''; var o = ov(); o.innerHTML = '<div class="box"><div class="bar"><h3>🚚 Purchase order</h3><button class="b" data-po="x">✕</button></div><div class="pv">Loading…</div></div>';
  return call(Object.assign({ action: 'get' }, q)).then(function(j){
    if (!j || !j.ok) { o.querySelector('.pv').textContent = (j && j.error) || 'Could not open the PO.'; return j; }
    V.d = j; if (V.copy === 'internal' && !j.internal) V.copy = 'supplier'; paint(); fileDocs(j.job.id, [j.po]); return j;
  });
}
function open(poId, opt){ V.copy = (opt && opt.copy) || 'supplier'; return load(typeof poId === 'object' ? poId : { poId: poId }); }
function download(copy){
  say('Making the PDF…');
  return call({ action: 'pdf', poId: V.d.po.id, copy: copy }).then(function(j){
    if (!j || !j.ok) return say((j && j.error) || 'Could not make the PDF.', true);
    try { var bin = atob(j.base64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([u], { type: 'application/pdf' })), a = D.createElement('a'); a.href = url; a.download = j.filename; D.body.appendChild(a); a.click(); a.remove(); later(function(){ URL.revokeObjectURL(url); }, 30000); say('⬇ ' + j.filename); } catch (e) { say('Could not save the PDF.', true); }
  });
}
function printIt(){
  var m = V.copy === 'internal' && V.d.internal ? V.d.internal : V.d.supplier, w = W.open('', '_blank');
  if (!w) return say('Allow pop-ups to print.', true);
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>PO ' + esc(m.no) + '</title><style>body{margin:0;background:#fff}' + P.CSS + '</style></head><body>' + P.html(m, { logo: location.origin + '/grayco-logo-wide.jpg', received: m.status !== 'draft' }) + '</body></html>');
  w.document.close(); later(function(){ try { w.focus(); w.print(); } catch (e) {} }, 400);
}
function after(j, ok){ if (!j || !j.ok) { say((j && j.error) || 'Not saved — try again.', true); return null; } toast(ok); return load({ poId: V.d.po.id }); }

/* ── a job's POs + new ones ── */
function list(pid){
  css(); var p = proj(pid) || { id: pid, name: '' }, o = ov();
  o.innerHTML = '<div class="box"><div class="bar"><h3>🚚 Purchase orders<div style="font-size:12px;color:#6b7280;font-weight:600">' + esc(p.name) + '</div></h3><button class="b" data-po="x">✕</button></div><div class="pv">Loading…</div></div>';
  return call({ action: 'list', pid: pid }).then(function(j){
    if (!j || !j.ok) { o.querySelector('.pv').textContent = (j && j.error) || 'Could not load the POs.'; return; }
    fileDocs(pid, j.pos);
    var ests = arr(W._gcEstimatesState || crm().estimates).filter(function(e){ return s(e.pid || e.projectId) === s(pid) && !e.deleted; });
    var vs = []; try { vs = arr(W._gcEstin && W._gcEstin.suppliers && W._gcEstin.suppliers()); } catch (e) {}
    var h = '<div class="frm">' + (j.pos.length ? j.pos.slice().reverse().map(function(po){ var c = po.committed;
      return '<div class="row"><div class="t"><b>' + esc(po.paperNo || po.poNo) + ' · ' + esc(po.supplier) + '</b><div class="m">' + arr(po.items).length + ' line(s)' + (po.blockers.length && po.statusNow === 'draft' ? ' · <span class="need">' + esc(po.blockers[0]) + '</span>' : '') + (c && j.can.cost ? ' · internal ' + esc(P.money(c.amount)) + (c.missingCost ? ' (' + c.missingCost + ' line(s) no cost)' : '') : '') + '</div></div><span class="chip ' + esc(po.statusNow) + '">' + esc(po.label) + '</span><button class="b" data-popaper="open" data-id="' + esc(po.id) + '">📄 PO paper</button></div>'; }).join('') : '<div class="row">No purchase orders on this job yet.</div>');
    if (j.can.edit) h += '<div style="font-weight:800;margin-top:6px">＋ New PO (a draft — it waits in ✅ Approvals)</div><div class="two"><div><label>From</label><select data-n="src"><option value="estimate">The estimate\'s material lines</option><option value="takeoff">The takeoff material list (PlanBuilder / ⚡ Auto takeoff)</option></select></div>' +
      '<div><label>Estimate</label><select data-n="est">' + ests.map(function(e){ return '<option value="' + esc(e.id) + '">' + esc(s(e.name || e.title) || 'Estimate') + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Supplier</label><select data-n="sup"><option value="">— pick the supplier —</option>' + vs.map(function(v){ return '<option value="' + esc(v.id) + '">' + esc(v.name) + (v.email ? '' : ' (no order e-mail)') + '</option>'; }).join('') + '</select></div><div style="display:flex;align-items:end"><button class="b go" data-po="new" data-pid="' + esc(pid) + '">🚚 Make the PO draft</button></div></div>';
    o.querySelector('.pv').innerHTML = h + '<div class="msg"></div></div>';
  });
}

/* ── the PDF that went out → the job's documents (internal, never in the portal) ── */
function fileDocs(pid, pos){
  try {
    var docs = arr(crm().projectDocs), add = [];
    arr(pos).forEach(function(po){ var pp = po.paper; if (!pp || !s(pp.ref)) return; var id = 'DPO_' + po.id; if (docs.some(function(d){ return d.id === id && d.ref === pp.ref; })) return;
      add.push({ id: id, pid: s(po.pid || pid), projectId: s(po.pid || pid), cat: 'Purchase orders', name: s(pp.name) || ('PO ' + s(po.paperNo || po.poNo) + '.pdf'), ref: pp.ref, type: 'application/pdf', uploadedAt: s(pp.at), uploaded: s(pp.at).slice(0, 10), by: 'CRM (PO sent: ' + s(po.sentBy) + ')', source: 'popaper', portalShare: false, internalNote: 'Supplier PO as e-mailed — internal', noNotice: true, confirmed: true }); });
    if (!add.length) return;
    var put = function(l){ var a = arr(l).slice(); add.forEach(function(d){ var i = a.findIndex(function(x){ return x.id === d.id; }); if (i >= 0) a[i] = Object.assign({}, a[i], d); else a.unshift(d); }); return a; };
    if (typeof W._setProjectDocs === 'function') W._setProjectDocs(function(prev){ return put(prev); });
    if (W._crm) W._crm.projectDocs = put(crm().projectDocs);
    Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } var next = put(v); try { W.idbSet && W.idbSet('projectDocs', next); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} });
  } catch (e) { warn(e); }
}

/* ── cost codes: a sent PO is Committed at its internal cost (no double count with an existing material-PO expense row) ── */
function wrapCostCodes(){
  var C = W._gcCostCodesCore; if (!C || typeof C.report !== 'function' || C.report.__gcPo) return !!C;
  var orig = C.report;
  var w = function(job, data, doc, opt){
    try {
      var pid = s(job && job.id), pos = W._gcEstin && W._gcEstin.pos ? W._gcEstin.pos(pid) : [];
      var ex = arr(data && data.expenses), mpo = ex.filter(function(e){ return s(e.pid) === pid && low(e.type) === 'mpo'; });
      var extra = arr(pos).filter(P.counts).filter(function(po){ var no = low(po.paperNo || po.poNo); return !mpo.some(function(e){ return s(e.poId) === s(po.id) || (no && (low(e.po) === no || low(e.poNum) === no || low(e.desc).indexOf(no) >= 0)); }); })
        .map(function(po){ var c = P.committed(po); return { id: 'spo_' + po.id, pid: pid, type: 'mpo', vendor: po.supplier, desc: 'PO ' + s(po.paperNo || po.poNo) + (c.missingCost ? ' (' + c.missingCost + ' line(s) without cost)' : ''), amt: c.amount, costCode: s(po.costCode), status: 'sent' }; });
      if (extra.length) data = Object.assign({}, data, { expenses: ex.concat(extra) });
    } catch (e) { warn(e); }
    return orig.call(this, job, data, doc, opt);
  };
  w.__gcPo = true; C.report = w; return true;
}

/* ── the 🚚 POs button on the job bar (the same bar decoration as 💲 Cost codes) ── */
function decoBar(b){
  try { var pid = b && b.getAttribute && b.getAttribute('data-pid'); if (!pid || b.querySelector('[data-mkt2="popaper"]')) return;
    var sp = D.createElement('span'); sp.setAttribute('data-mkt2', 'popaper'); sp.style.display = 'contents'; sp.innerHTML = '<button type="button" data-popaper="list" data-pid="' + esc(pid) + '">🚚 POs</button>'; b.appendChild(sp); } catch (e) { warn(e); }
}
function wrapDeco(){
  var f = W._gcMkt2Deco; if (typeof f !== 'function') return false; if (f.__gcPo) return true;
  var w = function(b){ var r = f.apply(this, arguments); decoBar(b); return r; }; Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__gcPo = true; W._gcMkt2Deco = w;
  Array.prototype.forEach.call(D.querySelectorAll('.gc-a8-bar[data-pid]'), decoBar); return true;
}
var tries = 0;
function boot(){ var a = wrapDeco(), b = wrapCostCodes(); if (!(a && b) && ++tries < 40) later(boot, 1500); }
later(boot, 600);

/* ── the clicks ── */
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-popaper],[data-po]') : null; if (!t) return;
  var k = t.getAttribute('data-popaper');
  if (k) { ev.preventDefault(); ev.stopPropagation();
    if (k === 'open') return open(t.getAttribute('data-id'));
    if (k === 'recv') { V.copy = 'supplier'; return load({ poId: t.getAttribute('data-id') }).then(function(j){ if (j && j.ok) { V.mode = 'recv'; paint(); } }); }
    if (k === 'list') return list(t.getAttribute('data-pid'));
    if (k === 'appr') return load({ apprId: t.getAttribute('data-id') });
    return;
  }
  var o = D.getElementById('gcpo-ov'); if (!o || !o.contains(t)) return;
  var a = t.getAttribute('data-po'); if (!a || a === 'prices') return;
  ev.preventDefault();
  if (a === 'x') return close();
  if (a === 'copy') { V.copy = t.getAttribute('data-v'); return paint(); }
  if (a === 'pdf') return download(V.copy === 'internal' && V.d.internal ? 'internal' : 'supplier');
  if (a === 'print') return printIt();
  if (a === 'edit') { V.mode = 'edit'; V.msg = ''; return paint(); }
  if (a === 'recv') { V.mode = 'recv'; V.msg = ''; return paint(); }
  if (a === 'back') { V.mode = 'paper'; V.msg = ''; return paint(); }
  if (a === 'move') { var to = t.getAttribute('data-v'); t.disabled = true; return call({ action: 'status', poId: V.d.po.id, to: to }).then(function(j){ after(j, 'PO marked ' + P.LABEL[to].toLowerCase()); }); }
  if (a === 'save') {
    var q = function(sel){ var x = o.querySelector(sel); return x ? x.value : ''; }, patch = { neededBy: q('[data-e="neededBy"]'), shipTo: q('[data-e="shipTo"]'), notes: q('[data-e="notes"]'), siteContact: { name: q('[data-e="scName"]'), phone: q('[data-e="scPhone"]') } };
    var tx = o.querySelector('[data-e="taxOn"]'); if (tx) patch.taxExempt = { on: tx.checked, cert: q('[data-e="taxCert"]') };
    var lns = o.querySelectorAll('[data-ln]'); if (lns.length) patch.items = Array.prototype.map.call(lns, function(r){ var it = { i: +r.getAttribute('data-ln') }; Array.prototype.forEach.call(r.querySelectorAll('[data-l]'), function(x){ it[x.getAttribute('data-l')] = x.value; }); return it; });
    t.disabled = true; return call({ action: 'save', poId: V.d.po.id, patch: patch }).then(function(j){ after(j, 'PO saved'); });
  }
  if (a === 'recvsave') {
    var lines = Array.prototype.map.call(o.querySelectorAll('[data-rl]'), function(r){ return { i: +r.getAttribute('data-rl'), qty: r.querySelector('[data-rq]').value }; }).filter(function(x){ return +x.qty > 0; });
    if (!lines.length) return say('Type how many came for at least one line.', true);
    t.disabled = true; return call({ action: 'receive', poId: V.d.po.id, lines: lines }).then(function(j){ after(j, j && j.state === 'delivered' ? '📦 Everything received — PO delivered' : '📦 Received — PO partly delivered'); });
  }
  if (a === 'new') {
    var box = o.querySelector('.frm'), v = function(n){ var x = box.querySelector('[data-n="' + n + '"]'); return x ? x.value : ''; }, m = box.querySelector('.msg');
    if (!v('sup')) { m.className = 'msg bad'; m.textContent = 'Pick the supplier.'; return; }
    t.disabled = true; var pid = t.getAttribute('data-pid');
    return call({ action: 'create', pid: pid, source: v('src'), estimateId: v('est'), vendorId: v('sup') }).then(function(j){
      if (!j || !j.ok) { t.disabled = false; m.className = 'msg bad'; m.textContent = (j && j.error) || 'Not made — try again.'; return; }
      toast('🚚 PO ' + s(j.po.paperNo || j.po.poNo) + ' draft made' + (j.noEmail ? ' — the supplier has no order e-mail (Vendors)' : ' — it waits in ✅ Approvals')); open(j.po.id);
    });
  }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || t.getAttribute('data-po') !== 'prices' || !V.d) return;
  call({ action: 'save', poId: V.d.po.id, patch: { includePrices: !!t.checked } }).then(function(j){ after(j, t.checked ? 'Agreed unit prices will show on the supplier copy' : 'No prices on the supplier copy'); });
}, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gcpo-ov')) close(); });

W._gcPoPaper = { open: open, list: list, receive: function(id){ return load({ poId: id }).then(function(j){ if (j && j.ok) { V.mode = 'recv'; paint(); } }); }, fileDocs: fileDocs, state: function(){ return { open: !!V.d, copy: V.copy, mode: V.mode }; } };
})();
