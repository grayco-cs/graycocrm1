#!/usr/bin/env python3
"""patch SUBQUIET (owner 12/9: "Don't send a bunch of e-mails to subs. They use the portal — don't bombard their e-mail, just when it's
urgent.") — the CRM page (index.html) side of the one sub-notice gate (netlify/functions/_lib/subnotify.js).

  1. ⚙ Admin → 📬 Urgent for subs (a tab next to ⚡ Automations): every kind of automatic notice to a sub / supplier, grouped
     (Bids · Work · Papers · Pay), each with its rule in plain words and a switch "also e-mail / text" — everything that is not
     ticked stays in the sub's portal only. Quiet hours (default 6 PM – 7 AM: no texts; the morning digest waits), the one-a-day cap, and
     "no portal account → e-mail anyway". The transactional ones (password reset, sign-up / sign-in codes, "you are approved")
     are listed as always sent. Only an Owner or an executive (the admin role — the server checks too) changes it; other staff
     read it. Inline status, no popups. Server: netlify/functions/automations.js op 'suburgent'.
  2. ⚡ Automations: the sub rows' descriptions (the word-for-word copy of netlify/functions/_lib/automations.js) say they go
     through the gate.
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_SUBQUIET.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
MARK = '__GC_PATCH_SUBQUIET__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('SUBQUIET: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('SUBQUIET anchor', tag, n)
    src = src.replace(old, new)

# 2. the automations rows (the same lines as netlify/functions/_lib/automations.js)
auto = open(os.path.join(os.path.dirname(here), 'netlify', 'functions', '_lib', 'automations.js'), encoding='utf-8').read()
for k in ['sub_doc_expiry', 'coi_requests', 'sub_schedule_texts', 'sub_firstday_text']:
    new = [l for l in auto.split('\n') if l.startswith("  ['" + k + "',")]
    assert len(new) == 1 and 'SUBQUIET' in new[0], ('SUBQUIET automations row', k)
    old = [l for l in src.split('\n') if l.startswith("  ['" + k + "',")]
    assert len(old) == 1, ('SUBQUIET page row', k, len(old))
    rep(old[0] + '\n', new[0] + '\n', 'row ' + k)

# 1. the 📬 Urgent for subs tab
ANCHOR = "try { console.log('[GC] ⚡ Automations panel (patch AUTOPANEL): _gcAutoPanel.open()'); } catch (e) {}\n})();\n</script>\n"
TAB = r"""<script id="gc-patch-subquiet">
/* __GC_PATCH_SUBQUIET__ — ⚙ Admin → 📬 Urgent for subs (owner 12/9: "Don't send a bunch of e-mails to subs. They use the portal — don't
   bombard their e-mail, just when it's urgent."). Every automatic sub / supplier notice lands in the sub's portal; the ones ticked here
   (and only when their rule is met) also go by e-mail / text — at most one a day per sub, no texts in quiet hours. Owner / executive only
   change it (by role; the server checks too). The rules: netlify/functions/_lib/subnotify.js. API: window._gcSubQuiet = { render(box) } */
(function(){
'use strict';
if (window.__GC_PATCH_SUBQUIET__) return; window.__GC_PATCH_SUBQUIET__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function call(body){
  var p; try { p = F().call(W, '/.netlify/functions/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); }, function(){ return { error: 'Cannot reach the server right now.', __status: 0 }; });
}
var V = null;
function css(){
  if (D.getElementById('gcsq-css')) return;
  var st = D.createElement('style'); st.id = 'gcsq-css';
  st.textContent = '.gcsq{font:14px Inter,sans-serif;color:#1f2937}.gcsq h4{margin:16px 0 6px;font-size:15px}.gcsq-note{background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;font-size:13px;color:#78350f;margin:8px 0}' +
    '.gcsq-row{display:flex;gap:10px;align-items:flex-start;padding:8px 6px;border-bottom:1px solid #eef2f7}.gcsq-main{flex:1;min-width:0}.gcsq-name{font-weight:700}.gcsq-rule{color:#475569;font-size:12.5px;margin-top:2px}' +
    '.gcsq-sw{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:12px;white-space:nowrap;cursor:pointer}.gcsq-sw input{width:18px;height:18px;cursor:pointer}.gcsq-on{color:#166534}.gcsq-off{color:#6b7280}' +
    '.gcsq-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}.gcsq-bar select{padding:4px 6px;border-radius:6px;border:1px solid #cbd5e1}.gcsq-save{border:none;border-radius:8px;padding:8px 14px;font:700 13px Inter,sans-serif;cursor:pointer;background:#16a34a;color:#fff}' +
    '.gcsq-st{font-size:12.5px;margin-left:6px}.gcsq-meta{color:#64748b;font-size:12px}.gcsq-tag{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:#ecfdf5;color:#166534;margin-left:6px}';
  (D.head || D.documentElement).appendChild(st);
}
function hours(sel){ var o = ''; for (var h = 0; h < 24; h++) { var l = h === 0 ? '12 AM' : h < 12 ? h + ' AM' : h === 12 ? '12 PM' : (h - 12) + ' PM'; o += '<option value="' + h + '"' + (h === sel ? ' selected' : '') + '>' + l + '</option>'; } return o; }
function paint(box, msg, bad){
  var v = V, adm = isAdmin() && v.admin !== false, dis = adm ? '' : ' disabled';
  var groups = []; v.kinds.forEach(function(k){ if (groups.indexOf(k.group) < 0) groups.push(k.group); });
  var html = '<div class="gcsq"><div class="gcsq-note"><b>Every notice to a sub or supplier is always in their portal</b> (bids.grayco-cs.com 🔔 and the sub portal). Only the ones ticked here also go by <b>e-mail / text</b> — and only when the rule next to them is met. At most ' + v.cap + ' e-mail a day per sub (more wait for the next morning, in one e-mail); no texts in quiet hours.</div>' +
    (adm ? '' : '<div class="gcsq-meta" style="margin:6px 0">You can see this list; only an Owner or an executive changes it.</div>');
  groups.forEach(function(g){
    html += '<h4>' + esc(g) + '</h4>' + v.kinds.filter(function(k){ return k.group === g; }).map(function(k){
      return '<div class="gcsq-row" data-gcsq-kind="' + esc(k.kind) + '"><div class="gcsq-main"><div class="gcsq-name">' + esc(k.label) + (k.dflt ? '<span class="gcsq-tag">urgent by default</span>' : '') + '</div><div class="gcsq-rule">' + esc(k.rule) + '</div></div>' +
        '<label class="gcsq-sw ' + (k.on ? 'gcsq-on' : 'gcsq-off') + '"><input type="checkbox" data-gcsq-sw="' + esc(k.kind) + '"' + (k.on ? ' checked' : '') + dis + '> ' + (k.on ? 'E-mail / text' : 'Portal only') + '</label></div>';
    }).join('');
  });
  html += '<h4>Always sent</h4><div class="gcsq-meta">Password reset, sign-up and sign-in codes, "you are approved", a coworker\'s join link — the person just asked for them.</div>' +
    '<h4>Quiet hours and the daily limit</h4><div class="gcsq-bar">No texts (and no morning digest) from <select data-gcsq-f="quietFrom"' + dis + '>' + hours(v.quietFrom) + '</select> to <select data-gcsq-f="quietTo"' + dis + '>' + hours(v.quietTo) + '</select> (Central) · at most ' +
    '<select data-gcsq-f="cap"' + dis + '>' + [1, 2, 3].map(function(n){ return '<option value="' + n + '"' + (n === v.cap ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> e-mail a day per sub</div>' +
    '<label class="gcsq-sw" style="font-weight:600"><input type="checkbox" data-gcsq-f="noPortalMail"' + (v.noPortalMail ? ' checked' : '') + dis + '> Someone with no portal account at all still gets the e-mail (the portal cannot reach them)</label>' +
    (adm ? '<div class="gcsq-bar"><button type="button" class="gcsq-save" data-gcsq-save="1">Save</button><span class="gcsq-st" data-gcsq-st style="color:' + (bad ? '#b91c1c' : '#166534') + '">' + esc(msg || '') + '</span></div>' : '') +
    '<div class="gcsq-meta">' + (v.setBy ? 'Last changed by ' + esc(v.setBy) + (v.setAt ? ' · ' + esc(new Date(v.setAt).toLocaleString()) : '') + ' · ' : '') + (v.waiting ? v.waiting + ' waiting for the morning e-mail' : 'nothing waiting') + '</div></div>';
  box.innerHTML = html;
  box.onchange = function(ev){ var k = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-gcsq-sw'); if (!k) return; var lab = ev.target.parentNode; lab.className = 'gcsq-sw ' + (ev.target.checked ? 'gcsq-on' : 'gcsq-off'); lab.lastChild.nodeValue = ev.target.checked ? ' E-mail / text' : ' Portal only'; };
  box.onclick = function(ev){
    if (!(ev.target && ev.target.getAttribute && ev.target.getAttribute('data-gcsq-save')) || !adm) return;
    var kinds = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-gcsq-sw]'), function(c){ kinds[c.getAttribute('data-gcsq-sw')] = !!c.checked; });
    var f = function(n){ return box.querySelector('[data-gcsq-f="' + n + '"]'); };
    var save = { kinds: kinds, quietFrom: +f('quietFrom').value, quietTo: +f('quietTo').value, cap: +f('cap').value, noPortalMail: !!f('noPortalMail').checked };
    ev.target.disabled = true; var st = box.querySelector('[data-gcsq-st]'); if (st) st.textContent = 'Saving…';
    call({ op: 'suburgent', save: save }).then(function(o){ if (o && o.__status === 200 && o.kinds) { V = o; paint(box, '✓ Saved — it applies to the next notice.'); } else paint(box, 'Not saved: ' + ((o && o.error) || (o && o.__status)), true); });
  };
}
function render(box){
  css(); box.innerHTML = '<div class="gcsq">Loading…</div>';
  call({ op: 'suburgent' }).then(function(o){ if (o && o.__status === 200 && o.kinds) { V = o; paint(box); } else box.innerHTML = '<div class="gcsq gcsq-note">Could not read it: ' + esc((o && o.error) || (o && o.__status)) + '</div>'; });
}
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'suburgent', after: 'automations', ic: '📬', t: 'Urgent for subs', d: 'Sub notices are in their portal; only the urgent ones also go by e-mail / text (one a day, no texts 6 PM – 7 AM)', render: render,
    count: function(){ return V ? V.kinds.filter(function(k){ return k.on; }).length + ' urgent' : ''; } });
  return true;
}
if (!addSection()) { var tries = 0, iv = RI.call(W, function(){ if (addSection() || ++tries > 120) clearInterval(iv); }, 500); }
W._gcSubQuiet = { render: render };
})();
</script>
"""
rep(ANCHOR, ANCHOR + TAB, 'after the automations panel')
open(P, 'w', encoding='utf-8').write(src)
print('SUBQUIET: patched')
