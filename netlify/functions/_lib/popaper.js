/* ============================================================================
   GrayCo — THE SUPPLIER PURCHASE ORDER PAPER (patch POPAPER).   netlify/functions/_lib/popaper.js

   Owner 12/13: "supplier purchase order paperwork for commercial jobs and any job built in the estimate builder".
   The PO DRAFTS already exist (gc_kv "gc_supplier_pos": ESTIN's signed-estimate POs, srvjobs supplier_po_drafts, the phone's
   🚚 Order from the estimate, the bid site's material requests). This file is the ONE set of rules for the PAPER:

     STATUS    draft → sent → confirmed → partial / delivered → closed   (void = cancelled; archived, never deleted).
               The stored words of the older drafts ('waiting', 'needs-supplier') read as draft.
     NUMBER    job-based: the job's PO + "-" + n (e.g. Q4821-3). n = one more than the highest n EVER used on that job (archived /
               voided POs count), so a number is never handed out twice. Once a PO has been sent its number is locked (paperNo).
     BLOCKERS  a blank quantity stays blank on the paper ("enter qty") and blocks sending; so do no lines / no supplier e-mail.
     COPIES    supplier copy — items, quantities, units, spec, sheet ref; NO prices, unless the owner ticks "include the agreed unit
               prices" on that PO (off by default) — then only the AGREED price typed for that line (never our cost, never made up).
               internal copy — our internal unit cost, extended cost and the PO total (staff with cost permission only — the server
               strips cost for everyone else).
     COMMITTED the PO amount for cost codes = Σ qty × internal unit cost (never the agreed / sell price); drafts and voids do not count.
     RECEIVED  quantities received are added up per line (from the phone); all lines in full → delivered, some → partial.

   Pure: no network, no storage. The same file is the server's module (require) and the CRM page's window.GCPoPaper
   (tools/patch_POPAPER.py copies it in). ========================================================================== */
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCPoPaper = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function has(v){ return v != null && s(v) !== '' && isFinite(num(v)); }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ return s(v).slice(0, n); }

var STATUSES = ['draft', 'sent', 'confirmed', 'partial', 'delivered', 'closed', 'void'];
var LABEL = { draft: 'Draft', sent: 'Sent', confirmed: 'Confirmed', partial: 'Partly delivered', delivered: 'Delivered', closed: 'Closed', void: 'Void' };
/* what a person may move it to by hand (sent comes only from ✅ Approve; partial / delivered also from marking received) */
var MOVES = { draft: ['void'], sent: ['confirmed', 'partial', 'delivered', 'void'], confirmed: ['partial', 'delivered', 'void'], partial: ['delivered', 'closed'], delivered: ['closed', 'partial'], closed: [], void: [] };
function status(po){
  var t = low(po && po.status);
  if (STATUSES.indexOf(t) >= 0) return t;
  if (/^(cancel|void|deleted)/.test(t)) return 'void';
  if (/^(received|delivered)$/.test(t)) return 'delivered';
  return 'draft';   /* waiting, needs-supplier, '' … */
}
function label(po){ return LABEL[status(po)]; }
function canMove(po, to){ return (MOVES[status(po)] || []).indexOf(s(to)) >= 0; }
function counts(po){ var st = status(po); return st !== 'draft' && st !== 'void'; }   /* a commitment (cost codes) */

/* ── the lines ── */
function qtyOf(i){ return has(i && i.qty) && num(i.qty) > 0 ? num(i.qty) : null; }
function items(po){ return arr(po && po.items); }
function blankQty(po){ return items(po).filter(function(i){ return qtyOf(i) == null; }).length; }
function blockers(po, opt){
  opt = opt || {}; var out = [];
  if (!items(po).length) out.push('The PO has no lines.');
  var b = blankQty(po); if (b) out.push(b + ' line' + (b === 1 ? ' has' : 's have') + ' no quantity — enter qty before it can be sent.');
  if (!s(po && po.supplierEmail) && opt.needEmail !== false) out.push('No order e-mail for the supplier — add it in Vendors.');
  return out;
}
/* the PO amount for cost codes: internal cost only */
function committed(po){
  var amt = 0, missing = 0;
  items(po).forEach(function(i){ var q = qtyOf(i); if (q == null || !has(i.cost)) { missing++; return; } amt += q * num(i.cost); });
  return { amount: r2(amt), missingCost: missing, counts: counts(po) };
}

/* ── the number: job PO + "-" + n, never reused ── */
function nOf(no, base){ var m = new RegExp('^' + s(base).replace(/[^A-Za-z0-9]/g, '') + '-(\\d{1,4})$', 'i').exec(s(no)); return m ? +m[1] : 0; }
function jobBase(job, po){ return s(job && (job.autoPO || job.po)) || s(po && po.poNo).replace(/-\d+$/, '') || 'PO'; }
function maxN(all, pid, base){
  var mx = 0;
  arr(all).forEach(function(x){ if (s(x.pid) !== s(pid)) return; mx = Math.max(mx, nOf(x.paperNo, base), nOf(x.poNo, base), num(x.paperN)); });
  return mx;
}
function mint(all, pid, job){ var base = jobBase(job); return base + '-' + (maxN(all, pid, base) + 1); }
/* the number a PO prints: its locked one; else its own when no other PO of the job prints the same; else a fresh one */
function numberFor(po, all, job){
  if (s(po.paperNo)) return s(po.paperNo);
  var mine = s(po.poNo), clash = !mine || arr(all).some(function(x){ return x !== po && s(x.id) !== s(po.id) && s(x.pid) === s(po.pid) && (s(x.paperNo) === mine || (!s(x.paperNo) && s(x.poNo) === mine)); });
  return clash ? mint(all, po.pid, job) : mine;
}

/* ── received quantities (the phone) ── */
function applyReceive(po, lines, who, at){
  var out = JSON.parse(JSON.stringify(po)), L = items(out), log = [];
  arr(lines).forEach(function(r){ var i = +r.i, it = L[i]; if (!it) return; var q = num(r.qty); if (!(q > 0)) return; it.received = r2(num(it.received) + q); log.push({ i: i, qty: q }); });
  if (!log.length) return { po: po, changed: false };
  out.receipts = arr(out.receipts).concat([{ at: at, by: clip(who, 80), lines: log }]).slice(-50);
  var all = L.every(function(it){ var q = qtyOf(it); return q != null && num(it.received) >= q; });
  var st = status(out); if (st !== 'closed' && st !== 'void') out.status = all ? 'delivered' : 'partial';
  out.updatedAt = at;
  return { po: out, changed: true, state: all ? 'delivered' : 'partial' };
}

/* ── what leaves the office: a PO without our costs (the supplier, a PM without cost permission, the phone) ── */
var COST_KEYS = /^(cost|costs|unitcost|uc|ext|extcost|total|amount|margin|markup|sell|price)$/i;
function noCost(po){
  var o = {}; Object.keys(po || {}).forEach(function(k){ if (k === 'items' || COST_KEYS.test(k)) return; o[k] = po[k]; });
  o.items = items(po).map(function(i){ var x = {}; Object.keys(i).forEach(function(k){ if (!COST_KEYS.test(k)) x[k] = i[k]; }); return x; });
  return o;
}

/* ── the estimate's / takeoff's material lines → PO lines (a blank quantity stays blank) ── */
function estimateItems(e){
  var L = arr(e && e.lines), out;
  if (L.length) { var hasMats = arr(e.mats).length;
    out = L.filter(function(x){ return /material/i.test(s(x.type)) || (!s(x.type) && hasMats); })
      .map(function(x){ return { desc: s(x.desc || x.name), qty: has(x.qty) && num(x.qty) > 0 ? num(x.qty) : null, unit: s(x.unit), cat: s(x.cat), spec: s(x.spec || x.notes || x.note), sheet: s(x.sheet || x.sheetRef), cost: has(x.cost) ? num(x.cost) : null, supplier: s(x.supplier || x.vendor) }; }); }
  else out = arr(e && e.mats).map(function(m){ return { desc: s(m.name || m.desc), qty: has(m.qty) && num(m.qty) > 0 ? num(m.qty) : null, unit: s(m.unit), cat: s(m.cat), spec: s(m.spec || m.note), sheet: s(m.sheet), cost: has(m.uc) ? num(m.uc) : has(m.cost) ? num(m.cost) : null, supplier: s(m.supplier || m.vendor) }; });
  return out.filter(function(x){ return x.desc; });
}
function takeoffItems(rec){
  var out = [];
  Object.keys((rec && rec.trades) || {}).forEach(function(k){
    arr(rec.trades[k].materials).forEach(function(m){
      var sh = Array.isArray(m.sheets) ? m.sheets.filter(Boolean).slice(0, 3).join(', ') : s(m.sheet);
      out.push({ desc: s(m.item || m.desc), qty: has(m.qty) && num(m.qty) > 0 ? num(m.qty) : null, unit: s(m.unit), cat: k, spec: s(m.spec || m.note), sheet: sh,
        cost: m.priceApproved && has(m.unitPrice) ? num(m.unitPrice) : null });   /* an approved material price only — never a suggestion */
    });
  });
  return out.filter(function(x){ return x.desc; });
}

/* ── the paper's content ── */
function isCommercial(job){ return !!(job && (job.isCommercial === true || /commercial|industrial|\bgc\b|general contractor/i.test(s(job.type) + ' ' + s(job.jobType)))); }
function taxExemptOf(po, job){
  var t = po && po.taxExempt && typeof po.taxExempt === 'object' ? po.taxExempt : null;
  var on = t ? t.on === true : !!(job && (job.taxExempt === true || low(job.taxExempt) === 'yes'));
  var cert = s(t && t.cert) || s(job && (job.taxExemptCert || job.exemptCert));
  return { on: on, cert: cert };
}
/* ctx: { job, vendor, company{name,address,phone,email,licenses,ordersEmail,billEmail}, all (every PO, for the number), approvedBy, approvedAt }
   opt: { copy: 'supplier' | 'internal', today: 'YYYY-MM-DD' } */
function model(po, ctx, opt){
  ctx = ctx || {}; opt = opt || {};
  var job = ctx.job || {}, v = ctx.vendor || {}, co = ctx.company || {};
  var internal = opt.copy === 'internal', showAgreed = !internal && po.includePrices === true;
  var L = items(po).map(function(i, n){
    var q = qtyOf(i), row = { n: n + 1, qty: q, unit: s(i.unit), desc: s(i.desc), spec: s(i.spec), sheet: s(i.sheet), received: has(i.received) ? num(i.received) : null };
    if (internal) { row.price = has(i.cost) ? r2(i.cost) : null; row.ext = q != null && row.price != null ? r2(q * row.price) : null; }
    else if (showAgreed) { row.price = has(i.agreedPrice) ? r2(i.agreedPrice) : null; row.ext = q != null && row.price != null ? r2(q * row.price) : null; }
    return row;
  });
  var priced = internal || showAgreed, total = null;
  if (priced) { var miss = L.some(function(r){ return r.ext == null; }); total = { amount: r2(L.reduce(function(a, r){ return a + (r.ext || 0); }, 0)), incomplete: miss }; }
  var tx = taxExemptOf(po, job), commercial = isCommercial(job);
  var terms = [
    'Show PO ' + numberFor(po, ctx.all || [po], job) + ' on every order confirmation, delivery ticket and invoice.',
    'Confirm the order, the quantities and the delivery date to ' + (s(co.ordersEmail) || 'orders@grayco-cs.com') + '.',
    'Bill to ' + (s(co.billEmail) || 'invoices@grayco-cs.com') + '. No substitutions or back-orders without written approval from GrayCo.',
    'Call the site contact before delivery. Deliveries are checked against this PO; shorts and damage are noted on the ticket.'
  ];
  if (!priced) terms.push('Prices are per the supplier\'s quote / GrayCo\'s account terms — none are shown on this copy.');
  return {
    copy: internal ? 'internal' : 'supplier', copyLabel: internal ? 'INTERNAL COPY — COSTS, STAFF ONLY' : 'SUPPLIER COPY',
    no: numberFor(po, ctx.all || [po], job), status: status(po), statusLabel: label(po),
    date: s(po.sentAt || opt.today || po.createdAt).slice(0, 10),
    company: { name: s(co.name) || 'GrayCo Construction Services', address: s(co.address), phone: s(co.phone), email: s(co.email), licenses: s(co.licenses) },
    supplier: { name: s(po.supplier || v.name || v.company) || 'Supplier not set', email: low(po.supplierEmail || v.orderEmail || v.email), phone: s(v.phone || v.contactPhone), address: s(v.address), contact: s(v.contact || v.contactName || v.rep) },
    shipTo: { job: s(job.name), address: s(po.shipTo || job.address || job.jobAddress), jobPo: s(job.autoPO || job.po) },
    neededBy: s(po.neededBy).slice(0, 10), site: { name: s(po.siteContact && po.siteContact.name) || s(job.super || job.pm), phone: s(po.siteContact && po.siteContact.phone) },
    items: L, priced: priced, agreed: showAgreed, total: total,
    notes: s(po.notes),
    taxNote: commercial && tx.on ? 'Tax-exempt job — do not charge sales tax. ' + (tx.cert ? 'Exemption certificate # ' + tx.cert + ' is on file.' : 'GrayCo\'s exemption certificate is on file / attached on request.') : '',
    terms: terms,
    approval: { by: s(ctx.approvedBy || po.sentBy), at: s(ctx.approvedAt || po.sentAt).slice(0, 10) },
    blockers: blockers(po, { needEmail: false }),
    committed: internal ? committed(po) : null
  };
}
function niceDate(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); if (!m) return s(d); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1]; }
/* the paper as HTML (the CRM's preview, its 🖨 Print, and the PDF's twin). Light ink on white — never navy. */
var CSS = '.gcpo-paper{background:#fff;color:#1f2937;font:13px/1.45 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:820px;margin:0 auto;padding:28px 30px;box-sizing:border-box}' +
  '.gcpo-paper *{box-sizing:border-box}.gcpo-hd{text-align:center;border-bottom:3px solid #d4a017;padding-bottom:10px}.gcpo-hd img{height:54px}' +
  '.gcpo-co{font-size:18px;font-weight:800;color:#1f2937}.gcpo-mut{color:#6b7280;font-size:11.5px}.gcpo-t{display:flex;justify-content:space-between;align-items:baseline;margin:14px 0 6px;flex-wrap:wrap;gap:6px}' +
  '.gcpo-t h1{font-size:20px;margin:0;letter-spacing:.04em}.gcpo-copy{font-weight:800;font-size:11px;padding:3px 8px;border-radius:4px;background:#f3f4f6;color:#374151}.gcpo-copy.int{background:#fef3c7;color:#92400e}' +
  '.gcpo-g{display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;margin:10px 0}.gcpo-b h4{margin:0 0 3px;font-size:10.5px;letter-spacing:.06em;color:#6b7280}.gcpo-b div{word-break:break-word}' +
  '.gcpo-tbl{width:100%;border-collapse:collapse;margin:10px 0}.gcpo-tbl th{background:#f5f1e8;text-align:left;font-size:11px;padding:6px;border-bottom:1px solid #e5e7eb}.gcpo-tbl td{padding:6px;border-bottom:1px solid #eee;vertical-align:top}' +
  '.gcpo-tbl .r{text-align:right;white-space:nowrap}.gcpo-need{color:#b45309;font-weight:800}.gcpo-sp{color:#6b7280;font-size:11.5px}.gcpo-tot{text-align:right;font-weight:800;font-size:14px}' +
  '.gcpo-tax{border:1px solid #fcd34d;background:#fffbeb;padding:8px 10px;border-radius:6px;margin:8px 0;font-weight:700}.gcpo-terms{font-size:11.5px;color:#374151;padding-left:18px}' +
  '.gcpo-sig{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:22px}.gcpo-sig div{border-top:1px solid #9ca3af;padding-top:4px;font-size:11px;color:#6b7280}.gcpo-ok{font-size:12px;color:#065f46;font-weight:700;min-height:16px}' +
  '.gcpo-warn{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:8px 10px;border-radius:6px;margin:8px 0;font-weight:700}' +
  '@media (max-width:560px){.gcpo-paper{padding:16px 12px;font-size:12.5px}.gcpo-g,.gcpo-sig{grid-template-columns:1fr}.gcpo-tbl th:nth-child(1),.gcpo-tbl td:nth-child(1){display:none}}' +
  '@media print{.gcpo-paper{max-width:none;padding:0}}';
function html(m, opt){
  opt = opt || {}; var logo = s(opt.logo) || '/grayco-logo-wide.jpg';
  var c = m.company, h = '<div class="gcpo-paper" data-gcpo-copy="' + esc(m.copy) + '">';
  h += '<div class="gcpo-hd"><img src="' + esc(logo) + '" alt="GrayCo"><div class="gcpo-co">' + esc(c.name) + '</div><div class="gcpo-mut">' + esc([c.address, c.phone, c.email].filter(Boolean).join('  ·  ')) + '</div>' + (c.licenses ? '<div class="gcpo-mut">' + esc(c.licenses) + '</div>' : '') + '</div>';
  h += '<div class="gcpo-t"><h1>PURCHASE ORDER ' + esc(m.no) + '</h1><span class="gcpo-copy' + (m.copy === 'internal' ? ' int' : '') + '">' + esc(m.copyLabel) + '</span></div>';
  if (m.status === 'draft' && m.blockers.length) h += '<div class="gcpo-warn">Draft — not sendable yet: ' + esc(m.blockers.join(' ')) + '</div>';
  h += '<div class="gcpo-g"><div class="gcpo-b"><h4>SUPPLIER</h4><div><b>' + esc(m.supplier.name) + '</b></div>' + [m.supplier.contact ? 'Attn: ' + m.supplier.contact : '', m.supplier.address, m.supplier.phone, m.supplier.email].filter(Boolean).map(function(x){ return '<div>' + esc(x) + '</div>'; }).join('') + '</div>';
  h += '<div class="gcpo-b"><h4>PO DETAILS</h4><div>PO #: <b>' + esc(m.no) + '</b></div><div>Date: ' + esc(niceDate(m.date)) + '</div><div>Needed by: ' + (m.neededBy ? '<b>' + esc(niceDate(m.neededBy)) + '</b>' : '<span class="gcpo-need">enter date</span>') + '</div><div>Status: ' + esc(m.statusLabel) + '</div>' + (m.shipTo.jobPo ? '<div>Job PO: ' + esc(m.shipTo.jobPo) + '</div>' : '') + '</div>';
  h += '<div class="gcpo-b"><h4>SHIP TO (JOB SITE)</h4><div><b>' + esc(m.shipTo.job) + '</b></div><div>' + (m.shipTo.address ? esc(m.shipTo.address) : '<span class="gcpo-need">enter address</span>') + '</div></div>';
  h += '<div class="gcpo-b"><h4>CONTACT ON SITE</h4><div>' + (m.site.name ? esc(m.site.name) : '<span class="gcpo-need">enter name</span>') + '</div><div>' + (m.site.phone ? esc(m.site.phone) : (c.phone ? 'Office ' + esc(c.phone) : '')) + '</div></div></div>';
  h += '<table class="gcpo-tbl"><thead><tr><th>#</th><th class="r">Qty</th><th>Unit</th><th>Description / spec</th><th>Sheet</th>' + (m.priced ? '<th class="r">' + (m.copy === 'internal' ? 'Unit cost' : 'Agreed unit price') + '</th><th class="r">Ext.</th>' : '') + (opt.received ? '<th class="r">Rec\'d</th>' : '') + '</tr></thead><tbody>';
  m.items.forEach(function(r){
    h += '<tr><td>' + r.n + '</td><td class="r">' + (r.qty == null ? '<span class="gcpo-need">enter qty</span>' : esc(String(r.qty))) + '</td><td>' + esc(r.unit) + '</td><td>' + esc(r.desc) + (r.spec ? '<div class="gcpo-sp">' + esc(r.spec) + '</div>' : '') + '</td><td>' + esc(r.sheet) + '</td>' +
      (m.priced ? '<td class="r">' + (r.price == null ? '<span class="gcpo-need">' + (m.copy === 'internal' ? 'enter cost' : '—') + '</span>' : esc(money(r.price))) + '</td><td class="r">' + (r.ext == null ? '' : esc(money(r.ext))) + '</td>' : '') +
      (opt.received ? '<td class="r">' + (r.received == null ? '' : esc(String(r.received))) + '</td>' : '') + '</tr>';
  });
  h += '</tbody></table>';
  if (m.total) h += '<div class="gcpo-tot">' + (m.copy === 'internal' ? 'PO total (internal cost — counts as Committed)' : 'Total at agreed prices') + ': ' + esc(money(m.total.amount)) + (m.total.incomplete ? ' <span class="gcpo-need">(some lines have no price)</span>' : '') + '</div>';
  if (m.taxNote) h += '<div class="gcpo-tax">' + esc(m.taxNote) + '</div>';
  if (m.notes) h += '<div class="gcpo-b" style="margin-top:8px"><h4>NOTES</h4><div>' + esc(m.notes).replace(/\n/g, '<br>') + '</div></div>';
  h += '<div class="gcpo-b" style="margin-top:8px"><h4>TERMS</h4><ol class="gcpo-terms">' + m.terms.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ol></div>';
  h += '<div class="gcpo-sig"><div><div class="gcpo-ok">' + (m.approval.by ? 'Approved by ' + esc(m.approval.by) + (m.approval.at ? ' on ' + esc(niceDate(m.approval.at)) : '') : '') + '</div>Authorized for ' + esc(c.name) + ' — signature / date</div><div><div class="gcpo-ok"></div>Accepted by supplier — signature / date</div></div>';
  return h + '</div>';
}
/* the supplier e-mail's body (the PDF is attached): items + quantities only, prices only when the owner opted in */
function emailHtml(m){
  return '<p>Hello ' + esc(m.supplier.name) + ',</p><p>Please confirm purchase order <b>' + esc(m.no) + '</b> for ' + esc(m.company.name) + ' — the PO is attached as a PDF. Show the PO number on the confirmation, the delivery ticket and the invoice.</p>' +
    '<table style="border-collapse:collapse;font-size:14px"><tr><th style="text-align:left;border-bottom:1px solid #ccc;padding:4px 8px">Item</th><th style="border-bottom:1px solid #ccc;padding:4px 8px">Qty</th><th style="border-bottom:1px solid #ccc;padding:4px 8px">Unit</th></tr>' +
    m.items.map(function(r){ return '<tr><td style="padding:4px 8px">' + esc(r.desc) + (r.spec ? '<br><span style="color:#6b7280;font-size:12px">' + esc(r.spec) + '</span>' : '') + '</td><td style="padding:4px 8px;text-align:right">' + esc(String(r.qty == null ? '' : r.qty)) + '</td><td style="padding:4px 8px">' + esc(r.unit) + '</td></tr>'; }).join('') + '</table>' +
    '<p>Deliver to: <b>' + esc(m.shipTo.address) + '</b> (' + esc(m.shipTo.job) + ')' + (m.neededBy ? '<br>Needed by: <b>' + esc(niceDate(m.neededBy)) + '</b>' : '') + (m.site.name ? '<br>On site: ' + esc(m.site.name) + (m.site.phone ? ' · ' + esc(m.site.phone) : '') : '') + '</p>' +
    (m.taxNote ? '<p><b>' + esc(m.taxNote) + '</b></p>' : '') +
    '<p><b>Bill to: invoices@grayco-cs.com</b> (put the PO number on every invoice). Send order confirmations to orders@grayco-cs.com.</p>';
}
function filename(m){ return 'PO-' + s(m.no).replace(/[^A-Za-z0-9_.-]/g, '') + (m.copy === 'internal' ? '-internal' : '') + '.pdf'; }

return { STATUSES: STATUSES, LABEL: LABEL, MOVES: MOVES, status: status, label: label, canMove: canMove, counts: counts, qtyOf: qtyOf, blankQty: blankQty, blockers: blockers,
  committed: committed, mint: mint, numberFor: numberFor, maxN: maxN, applyReceive: applyReceive, noCost: noCost, estimateItems: estimateItems, takeoffItems: takeoffItems,
  isCommercial: isCommercial, taxExemptOf: taxExemptOf, model: model, html: html, emailHtml: emailHtml, filename: filename, niceDate: niceDate, CSS: CSS, money: money };
});
