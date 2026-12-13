#!/usr/bin/env python3
# patch PMFIELD2 (owner 12/13): "Make sure the field view is still very easy to use and it's all the PMs need to get jobs done the
# traditional way. If PMs never need to be on desktop, I want that."
#   A PM / APM on a phone (patch FIELDSIMPLE's rule, by role) gets, on top of what the phone already does:
#   · Home: "🧰 My jobs — what's next" (each open job with the one thing it needs next);
#   · the job page: "▶ Next up" (the next 3 things this job needs) and "🗂 This job" — 💲 Budget · 🔁 Change orders · 🔨 Subs & materials ·
#     💵 Invoices & draws · ❓ RFIs & submittals · ☐ Punch & closeout · 📐 Estimate & plans, each one phone screen over the CRM's own
#     screens and saves. tools/pmfield2_tail.js (a script of its own at the end of the page) — window._gcPmJob.
#   Small exports so the phone re-uses the desk's logic instead of copying it:
#   1. patch FIELDSIMPLE's paint() calls window._gcPmJob.paint() right after its own job-page paint (no new timer / observer);
#   2. patch FIELD's window._gcField gets matSheet(id) — its own "📦 Materials: Approve order / Don't approve" screen;
#   3. patch PUNCH2's window._gcPunch2 gets done(id, on) — marks a punch item done / reopens it through its own savePunch();
#   4. patch X12's "✨ Next invoice" draft maker becomes one function, window._gcX12.draftInvoice(pid, {amt, desc, due, source}) —
#      the desk's ✨ Next invoice and the phone's 💵 Ask for a draw make the same draft (✅ Approvals before a customer sees it).
# Idempotent: prints "already patched" on a re-run.
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TAIL = open(os.path.join(ROOT, 'tools', 'pmfield2_tail.js'), encoding='utf-8').read().rstrip('\n') + '\n'

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
def sub(t, a, b, where):
    n = t.count(a)
    assert n == 1, (where, a[:90], n)
    return t.replace(a, b)

t = rd(IDX)
if '__GC_PATCH_PMFIELD2__' in t:
    print('already patched'); sys.exit(0)

# 1. the paint hook (patch FIELDSIMPLE)
t = sub(t, "    try { jobPaint(); } catch (e) { warn(e); }\n",
        "    try { jobPaint(); } catch (e) { warn(e); }\n    try { if (W._gcPmJob && W._gcPmJob.paint) W._gcPmJob.paint(); } catch (e) { warn(e); }   /* patch PMFIELD2: Next up · This job · My jobs what's next */\n", 'fieldsimple paint')

# 2. patch FIELD: the materials approval screen
t = sub(t, "approvals: apprItems, sync: syncState",
        "approvals: apprItems, matSheet: function(id){ return matSheet(id); } /* patch PMFIELD2 */, sync: syncState", 'field export')

# 3. patch PUNCH2: done / reopen
t = sub(t, "W._gcPunch2 = { suggest: suggest, add: add,",
        "W._gcPunch2 = { done: function(id, on){ var hit = false, L = punch().map(function(x){ if (x && x.id === id) { hit = true; return Object.assign({}, x, on ? { status: 'done', doneAt: nowIso(), doneBy: s(me().name) } : { status: 'open', reopenedAt: nowIso(), reopenedBy: s(me().name) }); } return x; }); if (hit) savePunch(L); return hit; }, list: function(){ return punch(); }   /* patch PMFIELD2 */,\n  suggest: suggest, add: add,", 'punch2 export')

# 4. patch X12: one draft-invoice maker
OLD = """    var inv = { id: uid('INV'), pid: p.id, type: 'client', po: s(p.autoPO), amt: amt, desc: s(O.body.querySelector('[data-d]').value), date: today(), due: s(O.body.querySelector('[data-due]').value), status: 'draft', by: myName(), createdAt: nowIso(), source: 'smart-default' };
    if (typeof W._setInvoices !== 'function') { toast('Open the CRM page first.', true); return; }
    W._setInvoices(function(list){ return arr(list).concat([inv]); }); toast('🧾 Draft invoice created — finish it on the job’s invoices.'); O.close();"""
NEW = """    var inv = mkDraftInv(p, { amt: amt, desc: s(O.body.querySelector('[data-d]').value), due: s(O.body.querySelector('[data-due]').value), source: 'smart-default' });   /* patch PMFIELD2: one maker (the phone's 💵 Ask for a draw too) */
    if (!inv) { toast('Open the CRM page first.', true); return; }
    toast('🧾 Draft invoice created — finish it on the job’s invoices.'); O.close();"""
t = sub(t, OLD, NEW, 'x12 draft body')
t = sub(t, "function draftInvoice(p){\n  var n = nextInvoice(p); if (!n) { toast('Nothing left to bill on this job.'); return; }",
        "/* patch PMFIELD2: the draft invoice — a draft only; ✅ Approvals before the customer sees it */\n"
        "function mkDraftInv(p, o){ o = o || {}; if (!p || typeof W._setInvoices !== 'function' || !(num(o.amt) > 0)) return null;\n"
        "  var inv = { id: uid('INV'), pid: p.id, type: 'client', po: s(p.autoPO), amt: num(o.amt), desc: s(o.desc), date: today(), due: s(o.due), status: 'draft', by: myName(), createdAt: nowIso(), source: s(o.source) || 'smart-default' };\n"
        "  W._setInvoices(function(list){ return arr(list).concat([inv]); }); return inv; }\n"
        "function draftInvoice(p){\n  var n = nextInvoice(p); if (!n) { toast('Nothing left to bill on this job.'); return; }", 'x12 maker')
t = sub(t, "W._gcX12 = { health: W._gcJobHealth,",
        "W._gcX12 = { draftInvoice: function(pid, o){ return mkDraftInv(proj(pid), o); } /* patch PMFIELD2 */, health: W._gcJobHealth,", 'x12 export')

# 5. patch ESTIN: the supplier PO draft the server / signed-estimate run makes, also for the phone's 🚚 Order from the estimate
#    (one queuePo() for the ✅ Approvals card; orderLines / suppliers / phonePO exported — no prices go to the phone or the supplier)
t = sub(t, """    return Promise.all(list.filter(function(po){ return po.supplierEmail; }).map(function(po){
      return call(PORTAL_FN, { action: 'approval', op: 'queue', kind: 'supplier_po', projectId: p.id, poId: po.id, to: po.supplierEmail, supplier: po.supplier, priority: 'normal',
        title: '🚚 Purchase order ' + po.poNo + ' — ' + po.supplier, subject: 'Purchase order ' + po.poNo + ' — GrayCo Construction Services', html: poHtml(po, p) });
    }));""", """    return Promise.all(list.filter(function(po){ return po.supplierEmail; }).map(function(po){ return queuePo(po, p); }));   /* patch PMFIELD2: one queuePo() */""", 'estin queue')
t = sub(t, "function makePOs(e, opts){\n", r"""/* patch PMFIELD2: the ✅ Approvals card for a supplier PO (its e-mail: items, quantities, units — never a price) */
function queuePo(po, p){
  return call(PORTAL_FN, { action: 'approval', op: 'queue', kind: 'supplier_po', projectId: p.id, poId: po.id, to: po.supplierEmail, supplier: po.supplier, priority: 'normal',
    title: '🚚 Purchase order ' + po.poNo + ' — ' + po.supplier, subject: 'Purchase order ' + po.poNo + ' — GrayCo Construction Services', html: poHtml(po, p) });
}
/* patch PMFIELD2: the phone's 🚚 Order from the estimate — the sold estimate's material lines (a blank quantity stays blank) */
function soldFor(pid){
  var p = proj(pid); if (!p) return { p: null, est: null, signed: false };
  var L = estList().filter(function(e){ if (!e || e.deleted || e.archived) return false; var j = s(e.pid || e.projectId) === s(pid) ? p : jobOf(e); return j && s(j.id) === s(pid); });
  var st = function(e){ return s(e.updatedAt || e.savedAt || e.date || e.createdAt); };
  L.sort(function(a, b){ return st(b) < st(a) ? -1 : 1; });
  var e = L.filter(signedEstimate)[0] || (jobSigned(p) ? L[0] : null) || null;
  return { p: p, est: e, signed: !!(e && (signedEstimate(e) || jobSigned(p))) };
}
function rawMatLines(e){
  var l = arr(e && e.lines);
  if (l.length) { var hasMats = arr(e.mats).length; return l.map(function(x, i){ return { i: i, x: x }; }).filter(function(o){ return /material/i.test(s(o.x.type)) || (!s(o.x.type) && hasMats); })
    .map(function(o){ return { i: o.i, desc: s(o.x.desc || o.x.name), qty: o.x.qty == null || s(o.x.qty) === '' ? '' : s(o.x.qty), unit: s(o.x.unit), cat: s(o.x.cat), sup: s(o.x.supplier || o.x.vendor), cost: num(o.x.cost), src: o.x }; }); }
  return arr(e && e.mats).map(function(m, i){ return { i: 1000 + i, desc: s(m.name || m.desc), qty: m.qty == null || s(m.qty) === '' ? '' : s(m.qty), unit: s(m.unit), cat: s(m.cat), sup: s(m.supplier || m.vendor), cost: num(m.uc != null ? m.uc : m.cost), src: Object.assign({}, m, { desc: s(m.name || m.desc) }) }; });
}
function orderLines(pid){
  var r = soldFor(pid); if (!r.p) return null;
  var lines = r.est ? rawMatLines(r.est) : [], cnt = {};
  lines.forEach(function(l){ var v = vendorFor(l.src); if (v && v.id) cnt[v.name] = (cnt[v.name] || 0) + 1; });
  var top = Object.keys(cnt).sort(function(a, b){ return cnt[b] - cnt[a]; })[0] || '';
  return { est: r.est ? { id: s(r.est.id), name: s(r.est.name || r.est.title) || 'Estimate' } : null, signed: r.signed, supplier: top,
    lines: lines.map(function(l){ return { i: l.i, desc: l.desc, qty: l.qty, unit: l.unit, cat: l.cat, sup: l.sup }; }) };   /* no cost to the phone */
}
function suppliers(){ var seen = {}, out = []; vendors().forEach(function(v){ var n = s(v && (v.name || v.company)); if (!n || v.deleted || v.archived || /inactive/i.test(s(v.status)) || seen[low(n)]) return; seen[low(n)] = 1; out.push({ id: s(v.id) || n, name: n, email: !!low(v.orderEmail || v.email || v.contactEmail) }); }); return out.sort(function(a, b){ return a.name < b.name ? -1 : 1; }); }
function phonePO(pid, o){
  o = o || {}; var r = soldFor(pid), p = r.p;
  if (!p) return Promise.resolve({ ok: false, error: 'No job.' });
  if (!r.signed || !r.est || s(r.est.id) !== s(o.estimateId)) return Promise.resolve({ ok: false, refused: true, error: 'Nothing is ordered before the contract is signed.' });
  var by = {}; rawMatLines(r.est).forEach(function(l){ by[l.i] = l; });
  var items = arr(o.picks).map(function(k){ var l = by[k && k.i]; var q = num(k && k.qty); return l && q > 0 ? { desc: l.desc, qty: q, unit: l.unit, cat: l.cat, cost: l.cost } : null; }).filter(Boolean);
  if (!items.length) return Promise.resolve({ ok: false, error: 'Tick at least one item and type how many.' });
  var vs = vendors(), sv = s(o.supplier), v = vs.filter(function(x){ return s(x.id) && s(x.id) === sv; })[0] || vs.filter(function(x){ return low(x.name || x.company) === low(sv); })[0];
  if (!v) return Promise.resolve({ ok: false, error: 'Pick the supplier.' });
  var email = low(v.orderEmail || v.email || v.contactEmail), n = S.pos.filter(function(x){ return x && s(x.pid) === s(p.id); }).length + 1;
  var po = { id: 'PO_PH_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), pid: p.id, estimateId: s(r.est.id), poNo: s(p.autoPO || 'PO') + '-' + n, supplier: s(v.name || v.company), supplierEmail: email, vendorId: s(v.id), items: items,
    cost: r2(items.reduce(function(a, i){ return a + i.qty * i.cost; }, 0)), status: email ? 'waiting' : 'needs-supplier', createdAt: nowIso(), updatedAt: nowIso(), by: (s(o.by) || 'PM') + ' (phone order)', source: 'phone' };
  return savePos([po]).then(function(){ return email ? queuePo(po, p) : null; }).then(function(){
    if (!email) officeTodo('estin_po_' + po.id, '🚚 Pick the supplier e-mail for PO ' + po.poNo + ' — ' + s(p.name), 'A phone order for ' + po.supplier + ' has no order e-mail (Vendors). Open 📨 Proposals → POs.', p.id);
    note('phone PO ' + po.poNo + ' for ' + po.supplier);
    return { ok: true, po: { id: po.id, poNo: po.poNo, supplier: po.supplier, status: po.status, pid: po.pid, items: items.map(function(i){ return { desc: i.desc, qty: i.qty, unit: i.unit }; }) } };
  });
}
function makePOs(e, opts){
""", 'estin phone po')
t = sub(t, "W._gcEstin = { measure: measureFor,", "W._gcEstin = { orderLines: orderLines, suppliers: suppliers, phonePO: phonePO /* patch PMFIELD2 */, measure: measureFor,", 'estin export')

t = t.rstrip('\n') + '\n<script id="gc-patch-pmfield2">\n' + TAIL + '</script>\n'
wr(IDX, t)
print('patched')
