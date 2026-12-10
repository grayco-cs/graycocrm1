#!/usr/bin/env python3
"""patch SUGGESTINV (owner: "when a job is on the bid portal, the CRM puts together the invite list and a person sends it with one click" —
"dont auto email yet maybe one day") — the CRM page (index.html) side.

  📨 Suggested invites on a bid-portal job, where staff invite subs today:
    1. 🏗 Bid portal tab → ⋯ Actions → "📨 Suggested invites"
    2. 🏗 Bid portal tab → ✉️ Invite subs (the picker) → "📨 Suggested invites" at the top
    3. 📢 Put on bid portal → ✉️ Invite subs (a job already on the bid portal) → "📨 Suggested invites"
  The list (bid-hub GET ?suggest=<job>, read only): approved active subs in the job's trades whose service area covers the job (or who have
  none on file), not ⛔ blocked, not ⛔ Do not use, not invited yet; "⚠ License needed" rows (Electrical / HVAC / new-construction Plumbing
  with no license on file) are shown but NOT ticked; each row says why (trade • area). Ticked by default, Select all / None, ONE button
  "📨 Send N invites" → the existing path (bid-hub op invite: INVITEHOLD 6 PM – 7 AM → 7:00 AM, quiet hours, SUBBLOCK, the send log).
  "⏰ Sends 7:00 AM" when the invites would wait; "No plans on this job yet — subs may skip it" when the job has none (never blocks).
  Nothing is sent by itself; no timers; no popups (no alert / confirm). Staff only (the server answers 403 to anyone who may not invite).
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_SUGGESTINV.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
MARK = '__GC_PATCH_SUGGESTINV__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('SUGGESTINV: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('SUGGESTINV anchor', tag, n)
    src = src.replace(old, new)

# 1. ⋯ Actions → 📨 Suggested invites
rep("""  if (canInvite()) items.push(['invite', '✉️ Invite subs (by trade)']);""",
    """  if (canInvite()) items.push(['invite', '✉️ Invite subs (by trade)']);
  if (canInvite() && W._gcSuggestInv) items.push(['suggest', '📨 Suggested invites']);   /* patch SUGGESTINV */""",
    'actions menu')
rep("""  if (a === 'invite') { if (!BP.jobs) BP.jobs = [];""",
    """  if (a === 'suggest') { if (W._gcSuggestInv) return W._gcSuggestInv.open(job, jobOf(job).title); return toast('Suggested invites is still loading — try again.', true); }   /* patch SUGGESTINV */
  if (a === 'invite') { if (!BP.jobs) BP.jobs = [];""",
    'actions click')
# 2. ✉️ Invite subs (the picker) → the button at the top
rep("""<h3>✉️ Invite subs — ' + esc(j.title) + '</h3>'""",
    """<h3>✉️ Invite subs — ' + esc(j.title) + '</h3>' + (W._gcSuggestInv ? '<div style="margin:0 0 8px">' + W._gcSuggestInv.btn(jobId, j.title) + '</div>' : '')   /* patch SUGGESTINV */""",
    'invite picker')
# 3. 📢 Put on bid portal → ✉️ Invite subs (a job already on the bid portal)
rep("""var head = '<div class="hd"><span class="ttl">✉️ Invite subs</span><span class="mut" data-iv-hint>' + esc(hint) + '</span>';""",
    """var head = '<div class="hd"><span class="ttl">✉️ Invite subs</span><span class="mut" data-iv-hint>' + esc(hint) + '</span>' + (I.jobId && W._gcSuggestInv ? W._gcSuggestInv.btn(I.jobId, '') : '');   /* patch SUGGESTINV */""",
    'post sheet')

BLOCK = r"""<script id="gc-patch-suggestinv">
/* __GC_PATCH_SUGGESTINV__ — owner: "when a job is on the bid portal, the CRM puts together the invite list and a person sends it with one
   click" — "dont auto email yet maybe one day" (tools/patch_SUGGESTINV.py). 📨 Suggested invites: bid-hub GET ?suggest=<job> (read only —
   the server ranks the invite picker's own subs: trade, service area, license, not blocked / Do not use / invited; netlify/functions/
   _lib/suggestinv.js). Ticked by default (not the "⚠ License needed" ones), Select all / None, ONE "📨 Send N invites" → bid-hub op invite
   (the existing path: INVITEHOLD, quiet hours, SUBBLOCK, the send log). Nothing is sent by itself; no timers; no popups.
   Console: _gcSuggestInv = { open(jobId, title), btn(jobId, title), close(), state() } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_SUGGESTINV__) return; W.__GC_PATCH_SUGGESTINV__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC SUGGESTINV]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) return W._gcToast(m, bad); } catch (e) {} }
function fn(path, body){
  if (W._gcSys && W._gcSys.fn) return W._gcSys.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('The server answered ' + r.status)); e.status = r.status; throw e; } return j; }); });
}
function css(){
  if (D.getElementById('gcsi-css')) return;
  var st = D.createElement('style'); st.id = 'gcsi-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '#gcsi-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;box-sizing:border-box;overflow:auto}'
    + '.gcsi-box{background:#fff;color:#1f2937;width:100%;max-width:720px;border-radius:12px;border-top:4px solid #0d9488;box-shadow:0 12px 32px rgba(15,23,42,.25);font:13.5px/1.45 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-sizing:border-box}'
    + '.gcsi-hd{display:flex;gap:10px;align-items:flex-start;padding:14px 16px 8px}.gcsi-hd h3{margin:0;font-size:18px;color:#115e59}.gcsi-x{border:1px solid #cbd5e1;background:#fff;border-radius:8px;min-width:36px;min-height:36px;cursor:pointer;font-weight:800}'
    + '.gcsi-bd{padding:0 16px 14px}.gcsi-mut{color:#64748b;font-size:12.5px}.gcsi-err{color:#b91c1c;font-weight:600;margin:8px 0}'
    + '.gcsi-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0 6px}.gcsi-b{border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:999px;padding:5px 12px;font:700 12.5px system-ui;cursor:pointer;min-height:34px}'
    + '.gcsi-cnt{margin-left:auto;font-weight:800;font-size:12.5px;color:#065f46;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;padding:2px 10px}'
    + '.gcsi-list{border:1px solid #e2e8f0;border-radius:10px;max-height:52vh;overflow:auto}.gcsi-row{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border-bottom:1px solid #f1f5f9;cursor:pointer}.gcsi-row:last-child{border-bottom:0}'
    + '.gcsi-row:hover{background:#f0fdfa}.gcsi-row input{margin-top:3px;width:18px;height:18px;flex:none;accent-color:#0d9488}.gcsi-row.lic{background:#fffbeb}.gcsi-main{flex:1;min-width:0;overflow-wrap:anywhere}'
    + '.gcsi-why{display:block;color:#0f766e;font-size:12.5px;margin-top:2px}.gcsi-lic{display:inline-block;margin-top:4px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;border-radius:999px;padding:1px 9px;font:700 11.5px system-ui}'
    + '.gcsi-pill{flex:none;align-self:center;border:1px solid #e2e8f0;border-radius:999px;padding:0 7px;font:700 11px/1.7 system-ui;color:#475569;background:#f8fafc}'
    + '.gcsi-plans{margin:10px 0 0;background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:8px 10px;font-weight:600}'
    + '.gcsi-ft{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}.gcsi-send{border:1px solid #b8860b;background:#d4a017;color:#1f2937;border-radius:10px;padding:9px 16px;font:800 14px system-ui;cursor:pointer;min-height:42px}'
    + '.gcsi-send[disabled]{opacity:.5;cursor:default}.gcsi-hold{font-weight:700;color:#92400e;background:#fffbeb;border:1px solid #fcd34d;border-radius:999px;padding:3px 10px}.gcsi-msg{margin-top:8px;font-weight:600}'
    + '.gcsi-open{border:1px solid #0d9488;background:#f0fdfa;color:#115e59;border-radius:999px;padding:5px 12px;font:700 12.5px system-ui;cursor:pointer;min-height:32px}.gcsi-open:hover{background:#ccfbf1}'
    + '@media (max-width:560px){#gcsi-ov{padding:0}.gcsi-box{border-radius:0;min-height:100%}.gcsi-list{max-height:none}}';
  (D.head || D.documentElement).appendChild(st);
}
var S = { jobId: '', title: '', r: null, err: '', tick: {}, busy: false, msg: '', bad: false };
function ov(){ return D.getElementById('gcsi-ov'); }
function rows(){ return arr(S.r && S.r.rows); }
function picked(){ return rows().filter(function(x){ return !!S.tick[x.email]; }).map(function(x){ return x.email; }); }
function btn(jobId, title){ css(); return '<button type="button" class="gcsi-open" data-gcsi-open="' + esc(jobId) + '" data-gcsi-title="' + esc(title) + '" title="The subs the CRM suggests for this job — you pick, then one click sends">📨 Suggested invites</button>'; }
function close(){ var o = ov(); if (o) o.remove(); }
function open(jobId, title){
  jobId = s(jobId); if (!jobId) return null; css();
  S = { jobId: jobId, title: s(title), r: null, err: '', tick: {}, busy: false, msg: '', bad: false };
  var o = ov();
  if (!o) { o = D.createElement('div'); o.id = 'gcsi-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Suggested invites');
    o.addEventListener('click', onClick); o.addEventListener('change', onChange); D.body.appendChild(o); }
  draw(); return load();
}
function load(){
  var id = S.jobId;
  return fn('bid-hub?suggest=' + encodeURIComponent(id)).then(function(r){
    if (S.jobId !== id) return;
    S.r = r || {}; S.err = ''; S.tick = {}; rows().forEach(function(x){ if (x.tick) S.tick[x.email] = true; }); if (!S.title) S.title = s(S.r.title); draw();
  }, function(e){ if (S.jobId !== id) return; S.err = s(e && e.message) || 'Could not put the list together.'; draw(); });
}
function left(c){
  c = c || {}; var bits = [];
  if (c.invited) bits.push(c.invited + ' already invited');
  if (c.area) bits.push(c.area + ' outside their service area');
  if (c.trade) bits.push(c.trade + ' not in these trades');
  if (c.inactive) bits.push(c.inactive + ' inactive');
  return bits.length ? 'Left out: ' + bits.join(' · ') + '. ⛔ Blocked and ⛔ Do-not-use subs are never listed.' : '⛔ Blocked and ⛔ Do-not-use subs are never listed.';
}
function rowHtml(x){
  var on = !!S.tick[x.email];
  return '<label class="gcsi-row' + (x.license ? ' lic' : '') + '" data-gcsi-row="' + esc(x.email) + '"><input type="checkbox" data-gcsi-tick="' + esc(x.email) + '"' + (on ? ' checked' : '') + (S.busy ? ' disabled' : '') + ' aria-label="Invite ' + esc(x.company) + '">'
    + '<span class="gcsi-main"><b>' + (x.flag === 'preferred' ? '⭐ ' : '') + esc(x.company) + '</b>' + (x.name ? ' <span class="gcsi-mut">· ' + esc(x.name) + '</span>' : '') + ' <span class="gcsi-mut">· ' + esc(x.email) + '</span>'
    + (x.people ? ' <span class="gcsi-mut">(' + x.people + ' people at this company — the main contact gets it)</span>' : '')
    + '<span class="gcsi-why" data-gcsi-why>' + esc(x.why) + '</span>'
    + (x.license ? '<span class="gcsi-lic" data-gcsi-lic>' + esc(x.licenseText || '⚠ License needed') + ' — not ticked</span>' : '') + '</span>'
    + (x.lang === 'es' ? '<span class="gcsi-pill" title="Gets the e-mail in Spanish">ES</span>' : '') + (x.onBidSite ? '<span class="gcsi-pill" title="Has a bid-site sign-in">🏗 bid site</span>' : '') + '</label>';
}
function draw(){
  var o = ov(); if (!o) return;
  var r = S.r, L = rows(), n = picked().length;
  var h = '<div class="gcsi-box" data-gcsi-box><div class="gcsi-hd"><div style="flex:1;min-width:0"><h3>📨 Suggested invites</h3><div class="gcsi-mut">' + esc(S.title || 'Bid job') + '</div></div><button type="button" class="gcsi-x" data-gcsi="close" aria-label="Close">✕</button></div><div class="gcsi-bd">';
  if (!r) h += S.err ? '<div class="gcsi-err" data-gcsi-err>' + esc(S.err) + '</div>' : '<div class="gcsi-mut">Putting the list together…</div>';
  else {
    var tr = arr(r.jobTrades);
    h += '<div class="gcsi-mut" data-gcsi-what>' + (tr.length ? 'For <b>' + esc(tr.join(', ')) + '</b>' + (r.place ? ' in ' + esc(r.place) : '') + '. ' : '')
      + 'Approved subs in these trades whose service area covers the job (or who have none on file), not invited yet — best first (past awards, then past bids). Nothing is sent until you press Send.</div>';
    if (r.noTrades) h += '<div class="gcsi-plans" data-gcsi-notrades>This job has no trades listed yet — add them (📂 Manage → Details) to get suggestions.</div>';
    else if (!L.length) h += '<div style="margin:12px 0;font-weight:600" data-gcsi-none>Nobody new to suggest.</div><div class="gcsi-mut">' + esc(left(r.counts)) + '</div>';
    else {
      h += '<div class="gcsi-bar"><button type="button" class="gcsi-b" data-gcsi="all"' + (S.busy ? ' disabled' : '') + '>☑ Select all</button><button type="button" class="gcsi-b" data-gcsi="none"' + (S.busy ? ' disabled' : '') + '>☐ None</button>'
        + '<span class="gcsi-cnt" data-gcsi-count="' + n + '">' + n + ' of ' + L.length + ' ticked</span></div>'
        + '<div class="gcsi-list" data-gcsi-list>' + L.map(rowHtml).join('') + '</div>'
        + '<div class="gcsi-mut" style="margin-top:6px" data-gcsi-left>' + esc(left(r.counts)) + '</div>';
    }
    if (L.length && !(+r.plans > 0)) h += '<div class="gcsi-plans" data-gcsi-noplans>⚠ No plans on this job yet — subs may skip it</div>';
    if (L.length) h += '<div class="gcsi-ft"><button type="button" class="gcsi-send" data-gcsi="send"' + (n && !S.busy ? '' : ' disabled') + '>📨 Send ' + n + ' invite' + (n === 1 ? '' : 's') + '</button>'
      + (r.hold && r.hold.held ? '<span class="gcsi-hold" data-gcsi-hold title="Invites made 6 PM – 7 AM wait for the morning">⏰ Sends 7:00 AM</span>' : '')
      + '<span class="gcsi-mut">Each sub gets their own e-mail (nobody sees who else was invited).</span></div>';
  }
  h += '<div class="gcsi-msg" role="status" data-gcsi-msg style="color:' + (S.bad ? '#b91c1c' : '#166534') + '">' + esc(S.msg) + '</div></div></div>';
  o.innerHTML = h;
}
function send(){
  var em = picked(); if (!em.length || S.busy) return null;
  var id = S.jobId; S.busy = true; S.bad = false; S.msg = '⏳ Sending ' + em.length + ' invite' + (em.length === 1 ? '' : 's') + '…'; draw();
  return fn('bid-hub', { op: 'invite', jobId: id, emails: em }).then(function(r){
    S.busy = false; r = r || {};
    var n = +r.invited || 0, q = +r.queued || 0, m = +r.mailed || 0;
    if (!n) { S.bad = true; S.msg = 'Nobody new was invited — ' + s(r.skipped || 'everyone picked is already invited') + (r.subBlockedMsg ? ' ' + s(r.subBlockedMsg) : ''); }
    else S.msg = '✉️ ' + n + ' invited' + (r.mailOff ? ' — invite e-mails are switched off (Admin → 📧 Bid site e-mails)' : (m ? ' · ' + m + ' e-mailed' : '') + (q ? ' · ⏰ Sends 7:00 AM (' + q + ' wait for the morning)' : ''))
      + (r.subBlockedMsg ? ' · ' + s(r.subBlockedMsg) : '') + (r.licWarnMsg ? ' · ' + s(r.licWarnMsg) : '');
    toast(S.msg, S.bad);
    try { if (W._gcSys && W._gcSys.bp && W._gcSys.bp.load) W._gcSys.bp.load(true); } catch (e) { warn(e); }
    if (S.jobId !== id) return;
    return load();   /* the ones just invited drop off ("already invited") */
  }, function(e){ S.busy = false; S.bad = true; S.msg = 'Not sent: ' + s(e && e.message); draw(); });
}
function onChange(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  var e = t.getAttribute('data-gcsi-tick'); if (e == null) return;
  S.tick[e] = !!t.checked; S.msg = ''; S.bad = false; draw();
}
function onClick(ev){
  var o = ov(); if (ev.target === o) { close(); return; }
  var b = ev.target.closest && ev.target.closest('[data-gcsi]'); if (!b) return;
  ev.preventDefault();
  var a = b.getAttribute('data-gcsi');
  if (a === 'close') return close();
  if (S.busy) return;
  if (a === 'all') { rows().forEach(function(x){ S.tick[x.email] = true; }); S.msg = ''; return draw(); }
  if (a === 'none') { S.tick = {}; S.msg = ''; return draw(); }
  if (a === 'send') return send();
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcsi-open]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  open(b.getAttribute('data-gcsi-open'), b.getAttribute('data-gcsi-title'));
}, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && ov()) close(); });
W._gcSuggestInv = { open: open, btn: btn, close: close, send: send, state: function(){ return { jobId: S.jobId, loaded: !!S.r, err: S.err, rows: rows().map(function(x){ return { email: x.email, tick: !!S.tick[x.email], license: !!x.license }; }), picked: picked(), msg: S.msg, busy: S.busy }; } };
})(window, document);
</script>
"""
ANCHOR = '<script id="gc-patch-portalsignup">'
assert src.count(ANCHOR) == 1, ('SUGGESTINV anchor', 'block', src.count(ANCHOR))
src = src.replace(ANCHOR, BLOCK + ANCHOR)
assert src.count(MARK) >= 1
open(P, 'w', encoding='utf-8').write(src)
print('SUGGESTINV: patched')
