#!/usr/bin/env python3
"""patch JOBHEAD — a tidier job page header (owner 12/16: "this is kinda ugly compared to the rest of the CRM, make it a little
nicer on this part" + "GrayCo Photos and Customer Portal buttons should be far right with the others").

  python3 tools/patch_JOBHEAD.py [index.html]

What it does (each step guarded by its own marker; a second run prints "already patched"):
  1. NUDGE's paintJob (also on the phone's GrayCo Field job screen, without 👉 Nudge there as before) draws the details under the title as chips — customer · type · 📍 address (the same map link) · PM —
     read from the CRM's own grey line (which stays in the page, hidden, so React keeps owning it). "PM: <name>" never splits
     (each chip is nowrap, the row wraps between chips); 👉 Nudge is a small pill right after the PM chip (no row of its own).
     It also moves the 📸 Open in GrayCo Photos / 🏠 Customer portal row (#_gcCCLinkRow, same element, same buttons) to the
     start of the right-hand button group (.gc-toprow), where they get the group's size (36 px, 13 px bold, 8 px corners).
  2. NUDGE's styles: the title dark slate, the PO a small pill, the chips, the small Nudge, the two buttons in the group.
  3. CCLINK (showOnJob) puts a new #_gcCCLinkRow straight into the button group when the group is there (no jump).
  4. JOBTOP's dress() counts the row as in place when it is in the button group (no repaint churn).
  5. BIGPLANS' card anchor never uses the row once it is in the button group (also in tools/bigplans_block.js, word for word).
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
BP = os.path.join(ROOT, 'tools', 'bigplans_block.js')
changed = []

def patch(p, steps):
    src = open(p, encoding='utf-8').read(); orig = src
    for old, new, mark in steps:
        if mark in src:
            continue
        assert src.count(old) == 1, (p, mark, src.count(old))
        src = src.replace(old, new)
    if src != orig:
        open(p, 'w', encoding='utf-8').write(src); changed.append(p)

# ── 1. paintJob ──
OLD_PJ = r"""  var r = x.job[s(p.id)], can = canGive() && !!s(p.pm);
  var h = (can ? '<button type="button" class="gcn-btn" style="margin-left:0" data-gcn-open="job|' + esc(p.id) + '" title="Nudge ' + esc(p.pm) + ' about this job">👉 Nudge ' + esc(first(p.pm)) + '</button>' : '') + (r ? '<span class="gcn-tag" title="' + esc(tagTip(r)) + '">' + esc(tagText(r)) + '</span>' : '');
  var el = sub.nextElementSibling && sub.nextElementSibling.classList.contains('gcn-job') ? sub.nextElementSibling : null;
  Array.prototype.forEach.call(old, function(e){ if (e !== el) e.remove(); });
  if (!h) { if (el) el.remove(); return; }
  if (!el) { el = D.createElement('div'); el.className = 'gcn-job'; el.setAttribute('data-gc-keep', '1'); sub.parentNode.insertBefore(el, sub.nextSibling); }
  if (el.__h !== h || el.getAttribute('data-pid') !== s(p.id)) { el.__h = h; el.innerHTML = h; el.setAttribute('data-pid', s(p.id)); }
}"""
NEW_PJ = r"""  var r = x.job[s(p.id)], can = canGive() && !!s(p.pm);
  var nb = (can ? '<button type="button" class="gcn-btn" style="margin-left:0" data-gcn-open="job|' + esc(p.id) + '" title="Nudge ' + esc(p.pm) + ' about this job">👉 Nudge ' + esc(first(p.pm)) + '</button>' : '') + (r ? '<span class="gcn-tag" title="' + esc(tagTip(r)) + '">' + esc(tagText(r)) + '</span>' : '');
  var h = jhMeta(sub, nb);   /* patch JOBHEAD: the details as chips, 👉 Nudge right after the PM chip */
  var el = sub.nextElementSibling && sub.nextElementSibling.classList.contains('gcn-job') ? sub.nextElementSibling : null;
  Array.prototype.forEach.call(old, function(e){ if (e !== el) e.remove(); });
  jhLinks(main);
  if (!h) { if (el) el.remove(); jhSrc(null); return; }
  if (!el) { el = D.createElement('div'); el.className = 'gcn-job gc-jh-meta'; el.setAttribute('data-gc-keep', '1'); sub.parentNode.insertBefore(el, sub.nextSibling); }
  if (el.__h !== h || el.getAttribute('data-pid') !== s(p.id)) { el.__h = h; el.innerHTML = h; el.setAttribute('data-pid', s(p.id)); }
  jhSrc(sub);
}
/* __GC_PATCH_JOBHEAD__ (tools/patch_JOBHEAD.py): the CRM's grey line "client · type · 📍 address · PM: name · Started: …" is read
   into chips (the line stays in the page, hidden — React keeps owning it); the map link keeps its href. */
function jhSrc(sub){
  Array.prototype.forEach.call(D.querySelectorAll('.gc-jh-src'), function(e){ if (e !== sub) e.classList.remove('gc-jh-src'); });
  if (sub && !sub.classList.contains('gc-jh-src')) sub.classList.add('gc-jh-src');
}
function jhItems(sub){
  var out = [], cur = '';
  function push(){ var t = cur.replace(/\s+/g, ' ').trim(); cur = ''; if (t) out.push({ t: t }); }
  function text(v){ var parts = String(v || '').split('·'); for (var i = 0; i < parts.length; i++) { if (i) push(); cur += parts[i]; } }
  Array.prototype.forEach.call(sub.childNodes, function(n){
    if (n.nodeType === 3) return text(n.nodeValue);
    if (n.nodeType !== 1) return;
    if (n.tagName === 'A') { push(); out.push({ t: String(n.textContent || '').replace(/\s+/g, ' ').trim(), href: n.getAttribute('href') || '', tg: n.getAttribute('target') || '', rel: n.getAttribute('rel') || '' }); return; }
    if (n.getAttribute('data-jobloc')) { push(); out.push({ t: String(n.textContent || '').replace(/\s+/g, ' ').trim(), warn: 1 }); return; }
    text(n.textContent);
  });
  push();
  return out;
}
function jhMeta(sub, nb){
  var its = jhItems(sub), h = '', pm = '';
  its.forEach(function(it){
    var m = /^PM:\s*(.*)$/.exec(it.t);
    if (m) { pm = '<span class="gc-jh-it gc-jh-pm"><span class="k">PM:</span> <b>' + esc(m[1] || '—') + '</b></span>'; return; }
    if (it.href) { h += '<a class="gc-jh-it gc-jh-addr" href="' + esc(it.href) + '"' + (it.tg ? ' target="' + esc(it.tg) + '"' : '') + (it.rel ? ' rel="' + esc(it.rel) + '"' : '') + ' title="' + esc(it.t.replace(/^📍\s*/, '')) + ' — open the map">' + esc(it.t) + '</a>'; return; }
    h += '<span class="gc-jh-it' + (it.warn ? ' gc-jh-w' : '') + '">' + esc(it.t) + '</span>';
  });
  if (pm || nb) h += '<span class="gc-jh-pmg">' + pm + (nb || '') + '</span>';
  return h;
}
/* 📸 Open in GrayCo Photos + 🏠 Customer portal: the row (same element) goes first in the right-hand button group */
function jhLinks(main){
  var row = D.getElementById('_gcCCLinkRow'), top = main && main.querySelector('.gc-jobhead .gc-toprow');
  if (!row || !top || row.parentNode === top && top.firstElementChild === row) return;
  top.insertBefore(row, top.firstChild);
}"""


# ── 1a. paintJob's early returns: the chips also on the phone's job screen (GrayCo Field shows the same header; no 👉 Nudge
#        there, as before), and the hidden grey line is shown again whenever the chips go ──
OLD_E1 = "  if (!p || !main || D.documentElement.classList.contains('_fieldmode')) { Array.prototype.forEach.call(old, function(e){ e.remove(); }); return; }"
NEW_E1 = "  var fm = D.documentElement.classList.contains('_fieldmode');   /* patch JOBHEAD: chips on the phone too, no 👉 Nudge there */\n  if (!p || !main) { Array.prototype.forEach.call(old, function(e){ e.remove(); }); jhSrc(null); return; }"
OLD_E2 = "  if (!sub || !/PM:/.test(sub.textContent || '')) { Array.prototype.forEach.call(old, function(e){ e.remove(); }); return; }\n  var r = x.job[s(p.id)], can = canGive() && !!s(p.pm);"
NEW_E2 = "  if (!sub || !/PM:/.test(sub.textContent || '')) { Array.prototype.forEach.call(old, function(e){ e.remove(); }); jhSrc(null); return; }\n  var r = x.job[s(p.id)], can = !fm && canGive() && !!s(p.pm);"

# ── 2. styles ──
OLD_CSS = r"""    '.gcn-dr{margin:4px 0}.gcn-job{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px;font:12px Arial,sans-serif}',"""
NEW_CSS = OLD_CSS + r"""
    /* patch JOBHEAD: the job header — dark slate title, PO pill, detail chips, a small 👉 Nudge, 📸 / 🏠 in the button group */
    '.gc-jobhead h1{color:#1e293b!important;letter-spacing:-.01em}',
    '.gc-jobhead [title^="PO number"]{display:inline-block;font:700 11.5px/16px Inter,-apple-system,system-ui,Arial,sans-serif!important;color:#475569!important;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:999px;padding:2px 9px;letter-spacing:.02em!important;white-space:nowrap}',
    '.gc-jh-src{display:none!important}',
    '.gcn-job.gc-jh-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;max-width:100%;font:500 12.5px/16px Inter,-apple-system,system-ui,Arial,sans-serif;color:#334155}',
    '.gc-jh-it{display:inline-block;box-sizing:border-box;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#fff;border:1px solid #e2e8f0;border-radius:999px;padding:4px 10px;line-height:16px}',
    '.gc-jh-it.gc-jh-w{background:#fef3c7;border-color:#fde68a;color:#92400e;font-weight:700}',
    'a.gc-jh-addr{color:#2563eb;text-decoration:none}a.gc-jh-addr:hover{background:#eff6ff;border-color:#bfdbfe;text-decoration:underline}',
    '.gc-jh-pm .k{color:#64748b;font-weight:600}.gc-jh-pm b{color:#1e293b;font-weight:700}',
    '.gc-jh-pmg{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;max-width:100%}',
    '.gc-jh-meta .gcn-btn{margin:0!important;height:26px;min-height:26px!important;padding:0 10px!important;border-radius:999px!important;border:1px solid #fed7aa!important;background:#fff7ed!important;color:#c2410c!important;font:700 12px/24px Inter,-apple-system,system-ui,Arial,sans-serif!important;white-space:nowrap;box-sizing:border-box}',
    '.gc-jh-meta .gcn-btn:hover{background:#ffedd5!important;border-color:#fdba74!important}.gc-jh-meta .gcn-tag{margin:0}',
    '@media (min-width:701px){.gc-jobhead{gap:16px}.gc-jobhead>div:first-child{flex:1 1 42%;min-width:300px}.gc-jobhead>.gc-toprow-col{flex:0 1 auto;max-width:58%}}',
    '.gc-jobhead .gc-toprow>#_gcCCLinkRow{display:contents!important}',
    '.gc-jobhead .gc-toprow>#_gcCCLinkRow>button{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px;box-sizing:border-box!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0 12px!important;margin:0!important;font:700 13px/1.1 Inter,-apple-system,system-ui,Arial,sans-serif!important;border-radius:8px!important;white-space:nowrap!important;cursor:pointer}',
    '.gc-jobhead .gc-toprow #_gcGPOpenBtn{background:#f0fdf4!important;color:#15803d!important;border:1px solid #86efac!important}.gc-jobhead .gc-toprow #_gcGPOpenBtn:hover{background:#dcfce7!important}',
    '.gc-jobhead .gc-toprow #gcCustPortalBtn{background:#fff!important;color:#0f766e!important;border:1px solid #99f6e4!important}.gc-jobhead .gc-toprow #gcCustPortalBtn:hover{background:#f0fdfa!important}',"""

# ── 3. CCLINK: a new row goes straight into the button group ──
OLD_CC = "      if(h1.parentElement) h1.parentElement.insertBefore(row, h1.nextSibling);\n    }catch(e){}\n  }\n  window._gcCCLinkPaint = showOnJob;"
NEW_CC = "      var _jhTop=document.querySelector('main .gc-jobhead .gc-toprow');   /* patch JOBHEAD: first in the right-hand button group */\n      if(_jhTop) _jhTop.insertBefore(row, _jhTop.firstChild); else if(h1.parentElement) h1.parentElement.insertBefore(row, h1.nextSibling);\n    }catch(e){}\n  }\n  window._gcCCLinkPaint = showOnJob;"

# ── 4. JOBTOP dress(): the row in the button group counts as in place ──
OLD_DR = "if (cc && cc.parentElement === DH.parentElement && cc.getAttribute('data-pid') === DRESSED) return; }"
NEW_DR = "if (cc && (cc.parentElement === DH.parentElement || (cc.parentElement && cc.parentElement.classList.contains('gc-toprow')) /* patch JOBHEAD */) && cc.getAttribute('data-pid') === DRESSED) return; }"

# ── 5. BIGPLANS anchor (index.html + tools/bigplans_block.js) ──
OLD_BP = "  var row = D.getElementById('_gcCCLinkRow'); if (row && row.parentNode) return { after: row };"
NEW_BP = "  var row = D.getElementById('_gcCCLinkRow'); if (row && row.parentNode && !row.parentNode.classList.contains('gc-toprow') /* patch JOBHEAD */) return { after: row };"

patch(path, [(OLD_E1, NEW_E1, 'patch JOBHEAD: chips on the phone too'), (OLD_PJ, NEW_PJ, '__GC_PATCH_JOBHEAD__'), (OLD_E2, NEW_E2, "jhSrc(null); return; }\n  var r = x.job[s(p.id)], can = !fm"), (OLD_CSS, NEW_CSS, 'patch JOBHEAD: the job header'),
             (OLD_CC, NEW_CC, 'patch JOBHEAD: first in the right-hand'), (OLD_DR, NEW_DR, "contains('gc-toprow')) /* patch JOBHEAD */"),
             (OLD_BP, NEW_BP, "contains('gc-toprow') /* patch JOBHEAD */) return { after: row }")])
if os.path.exists(BP) and os.path.abspath(path) == os.path.join(ROOT, 'index.html'):
    patch(BP, [(OLD_BP, NEW_BP, "contains('gc-toprow') /* patch JOBHEAD */) return { after: row }")])
print('patched: ' + ', '.join(os.path.relpath(p, ROOT) for p in changed) if changed else 'already patched')
