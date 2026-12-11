#!/usr/bin/env python3
"""Idempotent patch LEADACCT (owner 12/11): the 🔑 Bid site accounts log in the CRM page.

leads@ account e-mails (sign-up, verify, reset, code, login / registration / billing notices) are forwarded by the server to office@ and
the owner (netlify/functions/_lib/leadacct.js). This page part only SHOWS the small log — the site, the kind, the date and who it was
forwarded to; never a subject, body, link or code. Admins and the office only (the server checks the role too):
  · ⚙ Lead settings (admins) — the log under the bid boards;
  · Leads → ⋯ More → 🔑 Bid site accounts (admins and the office) — the same log in a side drawer.
No timers: it is read once when it is opened (↻ to read again).
Usage: python3 tools/patch_LEADACCT.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_LEADACCT__ v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

def one(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:70], n)
    src = src.replace(old, new)

# 1. Leads → ⋯ More: 🔑 Bid site accounts (admins and the office)
A = "    + (office ? it('data-gclu-dups', '🧹 Duplicates', 'Records entered twice — merge or archive, 7-day Undo') : '')\n"
one(A, A + "    + (office && W._gcLeadAcct ? it('data-gclu-leadacct', '🔑 Bid site accounts', 'Sign-up, verify, password and code e-mails to leads@ — forwarded to the office and the owner (site, kind, date only)') : '')   /* patch LEADACCT */\n")
one("[data-gclu-dups],[data-gclu-claims],", "[data-gclu-dups],[data-gclu-leadacct],[data-gclu-claims],")
B = "  if (b.hasAttribute('data-gclu-dups')) {"
one(B, "  if (b.hasAttribute('data-gclu-leadacct')) { redraw(); try { if (W._gcLeadAcct) W._gcLeadAcct.open(); } catch (e) { warn(e); } return; }   /* patch LEADACCT */\n" + B)

# 2. ⚙ Lead settings (admins): the log under the bid boards
C = "  if (typeof W._gcRenderBidBoards === 'function') { try { W._gcRenderBidBoards(body); } catch (e) { warn(e); } }\n  else body.innerHTML = '<p style=\"color:#666\">The bid boards manager is still loading"
i = src.index(C)
j = src.index('\n', src.index('\n', i) + 1) + 1   # after the else line
one(src[i:j], src[i:j] + "  if (W._gcLeadAcct) { try { var gla = D.createElement('div'); body.appendChild(gla); W._gcLeadAcct.render(gla); } catch (e) { warn(e); } }   /* patch LEADACCT: 🔑 Bid site accounts */\n")

# 3. the log itself
JS = r'''
<script>
''' + MARK + r'''
/* patch LEADACCT: 🔑 Bid site accounts — what the server forwarded from leads@ to the office and the owner. Read once when shown. */
(function(W, D){
'use strict';
if (W._gcLeadAcct) return;
var FN = '/.netlify/functions/bid-inbox?leadacct=1';
var KIND = { 'sign-up': '📝 Sign-up', verify: '✉️ Verify', reset: '🔁 Password / username reset', code: '🔢 Code', notice: '📣 Notice' };
function s(v){ return (v == null ? '' : String(v)).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(t){ try { var d = new Date(t); return isNaN(d) ? '' : d.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function row(x){
  var sent = x.sent ? '<span style="color:#166534">forwarded to ' + esc(x.to || 'office + owner') + '</span>' : '<span style="color:#991b1b">not forwarded yet' + (x.why ? ' — ' + esc(x.why) : '') + '</span>';
  return '<tr><td style="padding:5px 6px;border-bottom:1px solid #eee;white-space:nowrap">' + esc(when(x.at)) + '</td>'
    + '<td style="padding:5px 6px;border-bottom:1px solid #eee"><b>' + esc(x.site || '—') + '</b>' + (x.box && x.box !== 'leads@' ? ' <span style="color:#6b7280">(' + esc(x.box) + ')</span>' : '') + '</td>'
    + '<td style="padding:5px 6px;border-bottom:1px solid #eee">' + esc(KIND[x.kind] || x.kind) + (x.alsoLead ? ' <span style="color:#6b7280">+ read as a lead</span>' : '') + '</td>'
    + '<td style="padding:5px 6px;border-bottom:1px solid #eee">' + sent + '</td></tr>';
}
function render(el, all){
  if (!el) return null;
  el.innerHTML = '<div class="gc-leadacct" style="margin-top:14px;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;background:#fafafa;color:#1f2937;font:13px/1.4 Arial,sans-serif">'
    + '<div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:14px">🔑 Bid site accounts</b>'
    + '<button type="button" data-gla="all" style="border:1px solid #d1d5db;background:#fff;border-radius:7px;padding:4px 9px;cursor:pointer">' + (all ? 'Recent only' : 'Show archived too') + '</button>'
    + '<button type="button" data-gla="re" style="border:1px solid #d1d5db;background:#fff;border-radius:7px;padding:4px 9px;cursor:pointer" title="Read again">↻</button></div>'
    + '<div style="color:#4b5563;margin:4px 0 8px">Sign-up, verify, password-reset and code e-mails sent to leads@ are forwarded at once to office@ and the owner — open them there. This log keeps only the site, the kind and the date: never the e-mail, its links or codes. Leads and bids still go into the CRM.</div>'
    + '<div class="gla-body" style="color:#6b7280">Loading…</div></div>';
  var box = el.querySelector('.gla-body');
  el.querySelector('[data-gla="re"]').onclick = function(){ render(el, all); };
  el.querySelector('[data-gla="all"]').onclick = function(){ render(el, !all); };
  W.fetch(FN + (all ? '&all=1' : ''), { cache: 'no-store' }).then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t || '{}'); } catch (e) {} if (!r.ok) throw new Error(j.error || ('answered ' + r.status)); return j; }); })
    .then(function(j){
      var l = Array.isArray(j.entries) ? j.entries : [];
      box.innerHTML = l.length ? '<table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr style="text-align:left;color:#4b5563"><th style="padding:4px 6px">When</th><th style="padding:4px 6px">Site</th><th style="padding:4px 6px">Kind</th><th style="padding:4px 6px">Sent</th></tr></thead><tbody>' + l.map(row).join('') + '</tbody></table>'
        + (j.archived && !all ? '<div style="margin-top:6px;color:#6b7280">' + j.archived + ' older entr' + (j.archived === 1 ? 'y is' : 'ies are') + ' archived (Show archived too).</div>' : '')
        : 'No account e-mails yet.';
      box.style.color = '';
    }, function(e){ box.textContent = s(e && e.message) || 'Could not read the log.'; box.style.color = '#991b1b'; });
  return el;
}
function close(){ var d = D.getElementById('gc-leadacct-drawer'), sh = D.getElementById('gc-leadacct-shade'); if (d) d.remove(); if (sh) sh.remove(); }
function open(){
  close();
  var sh = D.createElement('div'); sh.id = 'gc-leadacct-shade'; sh.setAttribute('data-gc-keep', '1'); sh.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.35);z-index:2147483000';
  var d = D.createElement('aside'); d.id = 'gc-leadacct-drawer'; d.setAttribute('data-gc-keep', '1'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Bid site accounts');
  d.style.cssText = 'position:fixed;top:0;right:0;bottom:0;width:min(640px,100vw);background:#fff;z-index:2147483001;box-shadow:-8px 0 30px rgba(0,0,0,.25);display:flex;flex-direction:column;font:14px/1.4 Arial,sans-serif;color:#1f2937';
  d.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #e5e7eb;background:#f9fafb"><b style="flex:1;font-size:16px">🔑 Bid site accounts</b><button type="button" data-gla-x aria-label="Close" style="border:1px solid #d1d5db;background:#fff;border-radius:7px;padding:4px 10px;cursor:pointer">✕</button></div><div class="gla-host" style="flex:1;overflow:auto;padding:0 14px 14px"></div>';
  D.body.appendChild(sh); D.body.appendChild(d);
  sh.onclick = close; d.querySelector('[data-gla-x]').onclick = close;
  render(d.querySelector('.gla-host'), false);
  try { d.querySelector('[data-gla-x]').focus(); } catch (e) {}
  return d;
}
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && D.getElementById('gc-leadacct-drawer')) close(); });
W._gcLeadAcct = { render: render, open: open, close: close };
})(window, document);
</script>
'''
src = src.rstrip('\n') + '\n' + JS.lstrip('\n')
open(path, 'w', encoding='utf-8').write(src)
print('patched LEADACCT')
