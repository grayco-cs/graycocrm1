#!/usr/bin/env python3
"""patch SHAREBTN (owner, job page header): "don't have the share button here, have that in the edit part only".
  1. The 🏢 ▾ pill (patch MULTICO-LINK: share this job with another company / add its Mitigation / Environmental part) is
     no longer drawn next to the job's name (the row with the Customer portal button and the PO number). Its click handler,
     menu and W._gcCoLink stay as they were.
  2. ✏️ Edit Project is where it lives now: the "Shared with" checkboxes (patch DONEPCT, the same job.sharedWith the menu's
     🔗 Share wrote) plus, for admins on a saved Construction job, "➕ Mitigation part" / "➕ Environmental part" with a
     "Bill to" box — they call the same W._gcCoLink.part (no prompt: the bill-to comes from the box) and keep the open form's
     sharedWith / parts in step so its Save does not undo them."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_SHAREBTN__'
if MARK in src: print('already patched'); sys.exit(0)
def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:80], s.count(old))
    return s.replace(old, new)

# 1. no 🏢 ▾ in the job header (MULTICO-LINK's _gcInsBadge)
src = once(src, "  if (admin()) kids.push(e.jsx('button', { key: 'm', type: 'button', 'data-co-jobmenu': s(p.id),",
                "  if (false /* patch SHAREBTN: the 🏢 ▾ lives in ✏️ Edit Project only */ && admin()) kids.push(e.jsx('button', { key: 'm', type: 'button', 'data-co-jobmenu': s(p.id),")
# 2. Edit Project passes its form setter so the part buttons can keep the form in step
src = once(src, 'window._gcCoShareField(e,re,z,function(v){De(function(q){return {...q,sharedWith:v}})})',
                'window._gcCoShareField(e,re,z,function(v){De(function(q){return {...q,sharedWith:v}})},De/* patch SHAREBTN */)')

TAIL = r'''<script id="gc-patch-sharebtn">
/* __GC_PATCH_SHAREBTN__ — see tools/patch_SHAREBTN.py. The 🏢 ▾ share / part choices: not in the job header, in ✏️ Edit Project. */
(function(W){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
var F0 = W._gcCoShareField;
if (typeof F0 !== 'function' || F0.__sb) return;
var F = function(e, Re, job, set, upd){
  var base = F0.apply(this, arguments);
  var C = W._gcCo, L = W._gcCoLink;
  if (!base || typeof upd !== 'function' || !C || !L || typeof L.part !== 'function' || !admin() || !job || !job.id || !C.jobById(job.id)) return base;
  var own = s(job.companyId) && C.valid(job.companyId) ? job.companyId : C.ofJob(job);
  if (own !== 'construction') return base;
  var btn = { border: '1px solid #cbd5e1', background: '#fff', borderRadius: 999, padding: '3px 10px', font: '700 12px Inter,Arial,sans-serif', cursor: 'pointer', color: '#334155' };
  var kids = [e.jsx('input', { key: 'bill', 'data-co-partbill': '1', defaultValue: C.get(own).legal || '', placeholder: 'Bill the part to (contractor)', title: 'Who the new part is billed to', style: { flex: '1 1 180px', minWidth: 140, padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: 6, font: '12px Inter,Arial,sans-serif' } })];
  C.list().forEach(function(c){ if (c.id === 'construction') return;
    kids.push(e.jsx('button', { key: c.id, type: 'button', 'data-co-editpart': c.id, title: 'A new ' + c.short + ' job for its share of this work, billed to the contractor', style: btn,
      onClick: function(ev){
        var box = ev.currentTarget.parentElement, inp = box && box.querySelector('[data-co-partbill]'), bill = s(inp && inp.value) || (C.get(own).legal || '');
        var id = L.part(job.id, c.id, bill); if (!id) return;
        upd(function(q){ var sw = arr(q.sharedWith).slice(); if (sw.indexOf(c.id) < 0) sw.push(c.id); return Object.assign({}, q, { sharedWith: sw, parts: arr(q.parts).concat([id]) }); });
      }, children: '➕ ' + c.short + ' part' }));
  });
  return e.jsxs('div', { style: { display: 'contents' }, children: [base, e.jsx(Re, { l: 'Add a part', children: e.jsx('div', { 'data-co-editparts': s(job.id), style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', minHeight: 30 }, children: kids }) })] });
};
F.__sb = 1; W._gcCoShareField = F;
})(window);
</script>
'''
src = once(src, '<script id="gc-patch-schedfreeze">', TAIL + '<script id="gc-patch-schedfreeze">')
open(P, 'w', encoding='utf-8').write(src)
print('patched SHAREBTN')
