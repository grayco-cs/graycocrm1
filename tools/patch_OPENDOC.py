#!/usr/bin/env python3
"""patch OPENDOC — Approvals "Open document" opens the card's own file (owner screen recording, live r228).

  python3 tools/patch_OPENDOC.py [index.html]

The bug: on a "Put in the customer portal — Document: <file>.pdf" card, "Open document" opened the job page and then a
best-effort helper (_gcOpenJobTab) clicked the FIRST button anywhere on the screen whose text contained "Docs" — the menu's
"Forms & Docs" → the paper template library. While the screen changed, the background "estimate → Pipeline" rule (patch
ESTPIPE, run on any estimates write) made a Pipeline job by itself: "🧾 1 estimate added to Pipeline (Projects)".

What it does to index.html (each step guarded by its own marker; a second run prints "already patched"):
  1. loads /opendoc.js (styles: the template library in the staff palette — no navy; the viewer's ↩ Back button);
  2. Approvals (patch APX / APPRDOC):
     · "📄 Open document" on a portal card (Document / Google Doc / Link) = that card's own file in the viewer beside the card
       (the same viewer the other cards use); ↩ Back closes it and flashes the same card; no file → "File not found" (no
       screen change, no file picker);
     · the card's file is found from the approval itself (meta.refId → the job's Files & Docs record; the job's portal link /
       Google Doc), so the card also shows it as a chip;
     · a portal card has no e-mail: "✉️ The e-mail" → "📄 Details", no "✏️ Edit before sending";
     · "🧾 Invoice PDF": an invoice that is not on this computer → "File not found" in the viewer (was a browser alert);
     · a file the store does not have → "File not found — <name>" (was "Could not open …");
  3. _gcOpenJobTab (used by "Open change order" and others): only a visible tab whose name IS the wanted one (a count is
     allowed: "Expenses (3)"), never inside the menu / sidebar / Approvals / the template library; links are not clicked;
  4. estimate → Pipeline (patch ESTPIPE): the background pass (after an estimates write, at load, the backfill) still links
     estimates to jobs that exist, but NEVER makes a new Pipeline job by itself any more — it lists it under 🧾 Jobs made from
     estimates → "Waiting — add to Pipeline?" with ➕ Add to Pipeline (a person's tap). The builders' own save / 📁 Create
     Project button (forEstimate) are a person's action and are unchanged.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. load opendoc.js
A = '<script src="apprinbox.js" defer></script>   <!-- patch APPRINBOX: the Approvals inbox -->'
rep(A, A + '\n<script src="opendoc.js" defer></script>   <!-- patch OPENDOC: template library in the staff palette; the viewer\'s Back -->',
    'src="opendoc.js"')

# 2a. "Open document" on a portal card = the card's own file
rep("if (k === 'portal_publish' && (m.type === 'd' || m.type === 'g' || m.type === 'l')) return { l: '✏️ Open document', f: function(){ goAway('ap2:' + x.id, function(){ openJob(pid); later(function(){ call('_gcOpenJobTab', pid, 'docs'); }, 700); }); } };",
    "if (k === 'portal_publish' && (m.type === 'd' || m.type === 'g' || m.type === 'l')) return { l: '📄 Open document', od: 1, f: function(){ odOpen(x); } };   /* patch OPENDOC: the card's own file, beside the card (was: the job page + a blind \"Docs\" click → the template library) */",
    "od: 1, f: function(){ odOpen(x); }")

# 2b. a portal card has no e-mail; the invoice PDF of a missing invoice → File not found
rep("doc: invId ? { l: '🧾 Invoice PDF', f: function(){ call('_gcViewInvoicePDF', invId, s(x.jobId || x.pid)); } } : { l: x.channel === 'crm' ? '📄 Details'",
    "doc: invId ? { l: '🧾 Invoice PDF', f: function(){ odInv('ap2:' + x.id, invId, s(x.jobId || x.pid)); } } : { l: x.channel === 'crm' || x.channel === 'portal' /* patch OPENDOC */ ? '📄 Details'",
    "odInv('ap2:' + x.id, invId")
rep("doc: { l: '🧾 Invoice PDF', f: function(){ call('_gcViewInvoicePDF', id, s(iv.pid)); } } };",
    "doc: { l: '🧾 Invoice PDF', f: function(){ odInv('inv:' + id, id, s(iv.pid)); } } };   /* patch OPENDOC */",
    "odInv('inv:' + id, id, s(iv.pid))")
rep("  var sendEdit = r.src === 'queue' && typeof W._gcAp2Preview === 'function' && r.approve && !PEND[r.key];",
    "  var sendEdit = r.src === 'queue' && typeof W._gcAp2Preview === 'function' && r.approve && !PEND[r.key] && r.kind !== 'portal_publish';   /* patch OPENDOC: nothing is sent — no \"Edit before sending\" */",
    "r.kind !== 'portal_publish';   /* patch OPENDOC")

# 2c. the card's file from the approval itself (Files & Docs record / portal link / Google Doc)
rep("  if (w.k === 'queue') { adFromRec(w.x, out); if (w.inv) out = out.concat(adLineDocs('inv', w.inv)); }",
    "  if (w.k === 'queue') { adFromRec(w.x, out); if (w.inv) out = out.concat(adLineDocs('inv', w.inv)); out = out.concat(odGate(w.x)); }   /* patch OPENDOC */",
    "out = out.concat(odGate(w.x)); }   /* patch OPENDOC */")
rep("  else if (adDocs(r).length) o.view = { l: '📎 Attachments ('",
    "  else if (adDocs(r).length && !(r.edit && r.edit.od)) /* patch OPENDOC: \"📄 Open document\" is the file */ o.view = { l: '📎 Attachments ('",
    "!(r.edit && r.edit.od)) /* patch OPENDOC")

# 2d. the viewer: ↩ Back (the same card); a missing file says so
rep("  v.innerHTML = '<div class=\"apxd-hd\"><b>' + esc(title || 'Document') + '</b>",
    "  v.innerHTML = '<div class=\"apxd-hd\">' + (ADV.key && !ADV.line ? '<button type=\"button\" class=\"apxd-back\" data-od-back=\"' + key + '\">↩ Back</button>' : '') /* patch OPENDOC */ + '<b>' + esc(title || 'Document') + '</b>",
    'data-od-back="')
rep("function(e){ body.innerHTML = '<div class=\"apxd-load\">Could not open '",
    "function(e){ if (e && e.kind === 'missing') { body.innerHTML = '<div class=\"apxd-load\" data-od-missing=\"1\">File not found — ' + esc(x.name) + '</div>'; return; }   /* patch OPENDOC */\n    body.innerHTML = '<div class=\"apxd-load\">Could not open '",
    "data-od-missing=\"1\">File not found — ")

OD = r'''/* patch OPENDOC — "📄 Open document" = the card's own file, in the viewer beside the card (no screen change; ↩ Back = the same card) */
var OD = { all: null, at: 0 };
function odAllDocs(){
  if (Date.now() - OD.at > 20000 && typeof W.idbGet === 'function') { OD.at = Date.now(); try { Promise.resolve(W.idbGet('projectDocs')).then(function(v){ if (Array.isArray(v)) { var had = !!OD.all; OD.all = v; if (!had) { fresh(); paintSoon(); } } }, function(){}); } catch (e) {} }
  return OD.all || [];
}
function odFile(d){
  if (!d || d.deleted === true) return null;
  var v = [d.ref, d.data, d.url, d.fileData, d.fileUrl, d.pdfUrl, d.src].filter(adIsSrc)[0];
  return v ? { name: s(d.name || d.fileName || d.title) || 'Document', type: s(d.type || d.mime || d.fileType), src: s(v) } : null;
}
/* the thing a "Put in the customer portal" approval is about: meta.type d (a Files & Docs record) · l (the job's portal link) · g (its Google Doc) */
function odGate(x){
  var out = []; if (!x || s(x.kind) !== 'portal_publish') return out;
  var m = x.meta || {}, t = s(m.type), ref = s(m.refId), p = proj(x.jobId || x.pid) || {};
  if (t === 'd' && ref) { var d = arr(crm().projectDocs).concat(odAllDocs()).filter(function(z){ return z && s(z.id) === ref; })[0], f = odFile(d); if (f) out.push(f); }
  if (t === 'l' && ref) { var l = arr(p.portalLinks).filter(function(z){ return z && s(z.id) === ref; })[0]; if (l && /^https?:/i.test(s(l.url))) out.push({ name: s(l.title) || 'Link', type: '', src: s(l.url) }); }
  if (t === 'g' && /^https?:/i.test(s(p.gdocUrl))) out.push({ name: 'Proposal (Google Doc)', type: '', src: s(p.gdocUrl) });
  return out;
}
function odMissing(key){
  var r = adRowFor(key) || { key: key };
  ADV.key = s(key); ADV.i = 0; ADV.line = null;
  adDraw([], (r.kindL ? r.kindL + ' — ' : '') + s(r.title || ''), 0);
  var b = D.querySelector('#apxd-view .apxd-body'); if (b) b.innerHTML = '<div class="apxd-load" data-od-missing="1">File not found</div>';
  return true;
}
function odOpen(x){
  var key = 'ap2:' + s(x && x.id), r = adRowFor(key) || { key: key, src: 'queue', id: s(x && x.id) };
  if (adDocs(r).length) return adOpen(key);
  if (s(((x || {}).meta || {}).type) === 'd' && !OD.all && typeof W.idbGet === 'function') {   /* the job's Files & Docs not read yet on this computer */
    Promise.resolve(W.idbGet('projectDocs')).then(function(v){ if (Array.isArray(v)) { OD.all = v; OD.at = Date.now(); } if (adDocs(r).length) adOpen(key); else odMissing(key); }, function(){ odMissing(key); });
    return true;
  }
  return odMissing(key);
}
/* 🧾 Invoice PDF: an invoice this computer does not have → File not found (never a browser alert) */
function odInv(key, id, pid){ if (!adInvoice(id)) return odMissing(key); call('_gcViewInvoicePDF', id, pid); return true; }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-od-back]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var k = s(b.getAttribute('data-od-back')); adClose();
  var el = D.querySelector('.apx-row[data-k="' + cssq(k) + '"]');
  if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} el.classList.add('apx-flash'); later(function(){ el.classList.remove('apx-flash'); }, 2500); }
}, true);
'''
rep("/* a job-page line (exp | inv | co + id) */", OD + "/* a job-page line (exp | inv | co + id) */", "function odOpen(x){")

# 3. _gcOpenJobTab: only the open job's own tab, by its exact name
OLD_TAB = """window._gcOpenJobTab = function(pid, jobTab){
  var labels = { expenses:['Expenses','Accounting','Costs','P&L'], invoices:['Invoices','Billing'], docs:['Docs','Documents'], subs:['Subs','Subcontractors','Vendors'], schedule:['Schedule'], changeorders:['Change Orders','COs'] };
  var wants = labels[jobTab] || [jobTab];
  var tries = 0;
  (function attempt(){
    tries++;
    var btns = document.querySelectorAll('button, [role=tab], .tab, a');
    var hit = null;
    btns.forEach(function(b){
      if(hit) return;
      var t = (b.textContent||'').trim();
      for(var i=0;i<wants.length;i++){ if(t && t.toLowerCase().indexOf(wants[i].toLowerCase())>=0){ hit=b; break; } }
    });
    if(hit){ hit.click(); return; }
    if(tries < 12) setTimeout(attempt, 250);
  })();
};"""
NEW_TAB = """window._gcOpenJobTab = function(pid, jobTab){
  /* patch OPENDOC: the open job's own tab by its exact name ("Expenses (3)" counts), never a menu item that only CONTAINS the
     word (the old "contains Docs" click opened the menu's "Forms & Docs" — the template library) and never a link */
  var labels = { expenses:['Expenses','Accounting','Costs','P&L'], invoices:['Invoices','Billing'], docs:['Docs','Documents','Files & Docs'], subs:['Subs','Subcontractors','Vendors'], schedule:['Schedule'], changeorders:['Change Orders','COs'] };
  var norm = function(t){ return String(t||'').toLowerCase().replace(/\\(\\s*\\d+\\s*\\)/g,' ').replace(/[^a-z0-9&]+/g,' ').replace(/\\s+\\d+\\s*$/,'').trim(); };
  var wants = (labels[jobTab] || [jobTab]).map(norm);
  var NOT = 'nav, aside, [role=navigation], [class*=sidebar], [class*=Sidebar], [id*=sidebar], .apx, [class*=apx-], #apxd-view, #gc-inbox, #gc-doclib-box, #gc-doclib-overlay, #gc-forms-nav-mount, #gc-forms-lib-btn';
  var tries = 0;
  (function attempt(){
    tries++;
    var hit = null;
    document.querySelectorAll('button, [role=tab], .tab').forEach(function(b){
      if(hit || !b.getClientRects().length) return;
      try{ if(b.closest(NOT)) return; }catch(e){}
      var t = norm(b.textContent);
      if(t && wants.indexOf(t) >= 0) hit = b;
    });
    if(hit){ hit.click(); return; }
    if(tries < 12) setTimeout(attempt, 250);
  })();
};"""
rep(OLD_TAB, NEW_TAB, "patch OPENDOC: the open job's own tab by its exact name")

# 4. estimate → Pipeline: never a new job by itself
_B0 = "var BUSY = false, QUIET = false;"
if src.count(_B0 + "\n") == 0 and "var BUSY = false, QUIET = false, OWNW = 0;   /* patch ESTLOOP */" in src: _B0 = "var BUSY = false, QUIET = false, OWNW = 0;   /* patch ESTLOOP */"   # r232: ESTLOOP (live) changed that line
rep(_B0,
    _B0 + "\n"
    "var WAIT = { m: {} };   /* patch OPENDOC: estimates that would make a NEW Pipeline job — waiting for a person's ➕ Add to Pipeline */",
    "var WAIT = { m: {} };")
rep("  if (pl.act === 'make') {\n    if (!guard) { out.queue.push(g); return; }",
    "  if (pl.act === 'make') {\n"
    "    if (!opt.explicit && !opt.approved) { WAIT.m[fixedId(g)] = { id: fixedId(g), name: s(g.name || g.client) || 'Estimate', total: g.total, at: nowIso() }; out.waiting = (out.waiting || 0) + 1; if (!W._gcEstLoop) return; }   /* r232: with ESTLOOP (live) the group still goes to its ✅ Approvals suggestion (never made by itself) */   /* patch OPENDOC: the background pass never makes a job */\n"
    "    if (!guard) { out.queue.push(g); return; }",
    "WAIT.m[fixedId(g)] = { id: fixedId(g)")
rep("  var out = { made: [], linked: [], dead: 0, real: 0, queue: [] };\n  var bf = !!opt.backfill;",
    "  var out = { made: [], linked: [], dead: 0, real: 0, queue: [] };\n  if (!opt.explicit) WAIT.m = {};   /* patch OPENDOC: rebuilt on every pass */\n  var bf = !!opt.backfill;",
    "if (!opt.explicit) WAIT.m = {};")
ADD = r'''/* patch OPENDOC: ➕ Add to Pipeline — a person's tap (the 🧾 panel); the same fresh re-check (DUPFIX) right before the job is made */
function addNow(id){
  id = s(id); var g = groups().filter(function(x){ return fixedId(x) === id; })[0];
  if (!g || BUSY) return Promise.resolve(null);
  var out = { made: [], linked: [], dead: 0, real: 0, queue: [] };
  try { step(g, { explicit: true, force: true }, false, out, null); } catch (e) { warn(e); }
  delete WAIT.m[id];
  if (!out.queue.length) { paintPanel(); return Promise.resolve(out); }
  return recheck(out.queue, { explicit: true, force: true }, false).then(function(r){ paintPanel(); return r; });
}
function waiting(){ return Object.keys(WAIT.m).map(function(k){ return WAIT.m[k]; }); }
'''
rep("/* one estimate (the builders' \"📁 Create Project (Bidding)\"", ADD + "/* one estimate (the builders' \"📁 Create Project (Bidding)\"", "function addNow(id){")
rep("if (k === 'x') el.remove(); else if (k === 'undo') undo(pid); else if (k === 'restore') restore(pid);",
    "if (k === 'x') el.remove(); else if (k === 'undo') undo(pid); else if (k === 'restore') restore(pid); else if (k === 'add') addNow(t.getAttribute('data-id'));   /* patch OPENDOC */",
    "else if (k === 'add') addNow(")
rep("'<div style=\"color:#475569;margin:3px 0 6px\">A priced estimate (a draft too) puts its job in Pipeline. ↩ Undo archives the job — never deleted.</div>' +",
    "'<div style=\"color:#475569;margin:3px 0 6px\">A priced estimate goes to Pipeline when you save it in the builder or tap ➕ Add to Pipeline — never by itself in the background. ↩ Undo archives the job — never deleted.</div>' +   /* patch OPENDOC */\n"
    "    (waiting().length ? '<div data-ep-wait=\"1\" style=\"margin:0 0 6px;padding:6px 8px;border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb\"><b>Waiting — add to Pipeline? (' + waiting().length + ')</b>' + waiting().slice(0, 30).map(function(w){ return '<div style=\"display:flex;gap:8px;align-items:center;padding:4px 0;border-top:1px solid #f1f5f9\"><div style=\"flex:1;min-width:0\">' + esc(w.name) + ' · Est. ' + esc(money(w.total)) + '</div><button type=\"button\" data-ep=\"add\" data-id=\"' + esc(w.id) + '\" ' + b + '>➕ Add to Pipeline</button></div>'; }).join('') + '</div>' : '') +",
    "data-ep-wait=")
_E1 = "  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); },\n  approve: approveKey, groupByKey: groupByKey, bidFix: bidFix };   /* patch ESTLOOP */"
if "waiting: waiting, addNow: addNow };" not in src and src.count(_E1) == 1:   # r232: ESTLOOP (live) extended the API object
    rep(_E1, _E1.replace("bidFix: bidFix };   /* patch ESTLOOP */", "bidFix: bidFix,   /* patch ESTLOOP */\n  waiting: waiting, addNow: addNow };   /* patch OPENDOC */"), "waiting: waiting, addNow: addNow };")
rep("  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); } };",
    "  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); },\n"
    "  waiting: waiting, addNow: addNow };   /* patch OPENDOC */",
    "waiting: waiting, addNow: addNow };")

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
