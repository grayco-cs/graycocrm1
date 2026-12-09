#!/usr/bin/env python3
# OWNWEEK (owner 12/9: "Owner only needs week end updates and for the next week on Friday mornings"): the "📅 Friday update" card on the
# Owner's desktop Home (the 🏠 Dashboard, "Company Dashboard" / "My Dashboard"), above the 📅 Schedule card. It shows the latest Friday
# update (netlify/functions/owner-weekly.js — Owners only, by role: anyone else gets a 403 and sees nothing): what needs an Owner (each
# with an Open link), this week, next week, and the reports' lines. Read-only; no pop-ups; titles only.
# How: a light check every 1.5 s finds the Dashboard host the DASHSCHED way (#root h1 → its grand-parent's parent) and keeps ONE
# #gc-ownweek card as its first child; the data is fetched once (again after 30 minutes) through the CRM's signed-in fetch.
# Kill switch: localStorage gc_ownweek_off = '1'. Console: _gcOwnWeek.state().
# Idempotent: run it again → "already patched" (the block is refreshed when it changed).
#   python3 tools/patch_OWNWEEK.py [index.html]
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_OWNWEEK__'
ANCHOR = '<script id="gc-patch-dashsched">'

JS = r"""
(function(){
'use strict';
if (window.__GC_PATCH_OWNWEEK__) return; window.__GC_PATCH_OWNWEEK__ = true;
var W = window, D = document, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
var FN = '/.netlify/functions/owner-weekly', REFRESH = 30 * 60e3;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function off(){ try { return W.localStorage.getItem('gc_ownweek_off') === '1'; } catch (e) { return false; } }
function md(d){ var x = new Date(s(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? s(d) : x.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'numeric', day: 'numeric' }); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
var S = { at: 0, busy: false, owner: null, card: null, err: '', open: false, shown: 0 };
function css(){
  if (D.getElementById('gc-ownweek-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ownweek-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = [
    '#gc-ownweek{margin-bottom:14px;border:1px solid #d7e7e4;border-left:3px solid #0f766e;border-radius:12px;background:#fff;padding:12px 14px;font:13px/1.4 Inter,Arial,sans-serif;color:#1f2937;max-width:100%;box-sizing:border-box}',
    '#gc-ownweek *{box-sizing:border-box}',
    '#gc-ownweek .ow-hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}#gc-ownweek .ow-hd b{font-size:14px;color:#0f766e}',
    '#gc-ownweek .ow-sub{font-size:11.5px;color:#64748b}#gc-ownweek .sp{flex:1}',
    '#gc-ownweek .ow-need{background:#fff8e6;border:1px solid #f2d48a;border-radius:10px;padding:8px 10px;margin:0 0 10px}',
    '#gc-ownweek .ow-need.ok{background:#ecfdf5;border-color:#a7f3d0}',
    '#gc-ownweek .ow-need .t{font-weight:800;margin-bottom:2px}',
    '#gc-ownweek .ow-ni{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;padding:5px 0;border-top:1px solid #f4e3b5}',
    '#gc-ownweek .ow-ni .k{font-size:11px;font-weight:800;color:#92400e;text-transform:uppercase;letter-spacing:.02em}',
    '#gc-ownweek .ow-ni a{color:#0f766e;font-weight:800;text-decoration:none;margin-left:auto}',
    '#gc-ownweek .ow-cols{display:flex;flex-wrap:wrap;gap:14px}#gc-ownweek .ow-col{flex:1 1 280px;min-width:0}',
    '#gc-ownweek .ow-h{font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:.03em;padding:2px 0 4px;border-bottom:1px solid #eef2f7}',
    '#gc-ownweek .ow-r{display:flex;gap:10px;padding:6px 0;border-bottom:1px solid #f1f5f9}',
    '#gc-ownweek .ow-r .k{flex:0 0 42%;color:#4b5563;font-size:12px}#gc-ownweek .ow-r .v{flex:1;min-width:0;font-weight:700;overflow-wrap:anywhere}',
    '#gc-ownweek .ow-r .v i{display:block;font-style:normal;font-weight:400;color:#6b7280;font-size:11.5px}',
    '#gc-ownweek .ow-more{border:1px solid #cbd5e1;background:#fff;color:#0f766e;border-radius:8px;min-height:32px;padding:0 10px;font:700 12px Inter,Arial,sans-serif;cursor:pointer}',
    '#gc-ownweek .ow-rep{margin-top:8px}#gc-ownweek .ow-rep .t{font-weight:700;margin-top:6px}#gc-ownweek .ow-rep ul{margin:2px 0 0;padding-left:18px;color:#374151}',
    '#gc-ownweek .ow-foot{font-size:11px;color:#6b7280;margin-top:8px}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
/* the card's HTML from owner-weekly.js { card } (pure — the test and the sample screenshot use it) */
function render(c){
  if (!c) return '<div class="ow-hd"><b>📅 Friday update</b><span class="ow-sub">The first one comes Friday at 7:12 AM.</span></div>';
  var need = c.need || [], row = function(r){ return '<div class="ow-r"><div class="k">' + esc(r.k) + '</div><div class="v">' + esc(r.v) + (r.sub ? '<i>' + esc(r.sub) + '</i>' : '') + '</div></div>'; };
  var h = '<div class="ow-hd"><b>📅 Friday update</b><span class="ow-sub">Week of ' + esc(md(c.from)) + ' – ' + esc(md(c.to)) + ' · next week to ' + esc(md(c.nextTo)) + '</span><span class="sp"></span>'
    + ((c.notes || []).length ? '<button type="button" class="ow-more" data-ow="more">' + (S.open ? 'Hide reports' : 'Reports (' + c.notes.length + ')') + '</button>' : '') + '</div>';
  h += need.length ? '<div class="ow-need"><div class="t">Needs an Owner (' + need.length + ')</div>' + need.map(function(n){ return '<div class="ow-ni"><span class="k">' + esc(n.sub) + '</span><span>' + esc(n.title) + '</span><a href="' + esc(n.link) + '">Open</a></div>'; }).join('') + '</div>'
    : '<div class="ow-need ok">✓ Nothing is waiting on an Owner.</div>';
  h += '<div class="ow-cols">' + ((c.week || []).length ? '<div class="ow-col"><div class="ow-h">This week</div>' + c.week.map(row).join('') + '</div>' : '')
    + ((c.next || []).length ? '<div class="ow-col"><div class="ow-h">Next week</div>' + c.next.map(row).join('') + '</div>' : '') + '</div>';
  if (S.open && (c.notes || []).length) h += '<div class="ow-rep">' + c.notes.map(function(n){ return '<div class="t">' + esc(n.label) + (n.title ? ' <span class="ow-sub">— ' + esc(n.title) + '</span>' : '') + '</div>' + ((n.lines || []).length ? '<ul>' + n.lines.map(function(l){ return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : ''); }).join('') + '</div>';
  return h + '<div class="ow-foot">Read-only. Routine alerts stay in the CRM for the office; anything not handled in 48 h is texted to you once a day.</div>';
}
function findHost(){
  var h = D.querySelector('#root h1'); if (!h || !/^(Company Dashboard|My Dashboard)$/.test(s(h.textContent))) return null;
  var head = h.parentElement && h.parentElement.parentElement; return head && head.parentElement ? head.parentElement : null;
}
function load(){
  if (S.busy) return; S.busy = true;
  Promise.resolve().then(function(){ return F()(FN, { method: 'GET', cache: 'no-store' }); }).then(function(r){ return r.json().then(function(j){ return { st: r.status, j: j || {} }; }); })
    .then(function(x){ S.at = Date.now(); S.busy = false; if (x.st === 403 || x.j.owner === false) { S.owner = false; return; } if (!x.j.ok) { S.err = s(x.j.error); return; } S.owner = true; S.card = x.j.card || null; S.err = ''; tick(true); },
      function(e){ S.at = Date.now(); S.busy = false; S.err = s(e && e.message); });
}
function tick(force){
  if (off()) { var o = D.getElementById('gc-ownweek'); if (o) o.remove(); return; }
  var host = findHost(); if (!host) return;
  if (S.owner === null || Date.now() - S.at > REFRESH) { if (!S.busy) load(); if (S.owner === null) return; }
  if (S.owner !== true) return;
  css();
  var el = D.getElementById('gc-ownweek');
  if (!el || el.parentElement !== host) { if (el) el.remove(); el = D.createElement('div'); el.id = 'gc-ownweek'; el.setAttribute('data-gc-keep', '1');
    el.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-ow="more"]'); if (!b) return; S.open = !S.open; el.innerHTML = render(S.card); });
    host.insertBefore(el, host.firstChild); force = true; S.shown++; }
  else if (host.firstChild !== el) { host.insertBefore(el, host.firstChild); }
  if (force) el.innerHTML = render(S.card);
}
SI(function(){ try { tick(false); } catch (e) {} }, 1500);
W._gcOwnWeek = { render: render, css: css, state: function(){ return { owner: S.owner, at: S.at, err: S.err, shown: S.shown, has: !!S.card }; }, _S: S };
})();
"""

BLOCK = '<script id="gc-patch-ownweek">\n/* patch OWNWEEK ' + MARK + ' — the Owners\' 📅 Friday update card (tools/patch_OWNWEEK.py) */' + JS + '</script>\n'

t = open(P, encoding='utf-8').read()
if MARK in t:
    m = re.search(r'<script id="gc-patch-ownweek">.*?</script>\n', t, re.S)
    assert m, 'marker present but the block is not whole'
    if m.group(0) == BLOCK:
        print('OWNWEEK already patched'); sys.exit(0)
    t = t[:m.start()] + BLOCK + t[m.end():]
    open(P, 'w', encoding='utf-8').write(t)
    print('OWNWEEK already patched — block refreshed'); sys.exit(0)
assert t.count(ANCHOR) == 1, ('anchor', t.count(ANCHOR))
t = t.replace(ANCHOR, BLOCK + ANCHOR)
open(P, 'w', encoding='utf-8').write(t)
print('OWNWEEK applied')
