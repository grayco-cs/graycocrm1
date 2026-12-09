#!/usr/bin/env python3
"""patch SUBREACCT (owner 12/9): "One sub is having an issue getting into his account. Can he have an option to make another account
with the same e-mail? If they try to do that, send it for Owner approval of making a new account."
  python3 tools/patch_SUBREACCT.py [index.html]

The bid site (subportal-app/src/App.jsx, auth.js) and the server (netlify/functions/subportal.js, sub-accounts.js,
_lib/subreacct.js) carry the request itself. What changes in index.html (the CRM):
  · a new <script id="gc-patch-subreacct"> right after patch BIDSITE3's block: window._gcSubReacct —
      - ✅ Approvals rows (window._gcApxExtra, under the 🏗 Bid portal chip) for OWNERS only (by role: __GC_AUTH__.isAdmin; the
        server's sub-accounts.js reacct-list / reacct-decide check the same): "🔁 New account request — <company>", the old account
        (company, trades, last sign-in, papers on file, bids) next to the request; ✅ Approve new account / ✕ Deny / 🔐 Open account;
        no prompt, no pop-up; no text or e-mail to anyone;
      - the APPROVE badge / To-Do chip set (W._gcApprovalSet) counts them for owners;
      - sheetHtml(g): the request section in Admin → 🔐 Sub portal accounts → the account's sheet.
  · patch SUBACCT's account sheet: shows the account's new-account requests (owners AND the office look; owners ✅ / ✕), with
    the quick fix "🎲 Set a temporary password" (the existing set-password tool) right there; its click handler gains raok / rano.
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /* SUBREACCT */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* SUBREACCT */'

def once(t, a, b, name):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

BLOCK = r"""<script id="gc-patch-subreacct">
/* SUBREACCT */
/* __GC_PATCH_SUBREACCT__ — 🔁 a sub asks for a NEW bid-site account with the same e-mail (owner 12/9; tools/patch_SUBREACCT.py).
   The bid site's sign-up, when the e-mail already has an account: [Reset password] [Request a new account]. A request makes no account:
   it waits here, in ✅ Approvals (🏗 Bid portal), for an OWNER (by role). ✅ Approve → the old sign-in is archived (kept, turned off), a
   new sign-in is made with the same e-mail; the account record stays the same, so the company link, trades, W-9 / COI, bids and jobs
   stay on it; the sub sees it on the bid site and gets one e-mail "Your new account is ready" (confirm link). ✕ Deny → the bid site
   says "Request not approved — call the office". Server: netlify/functions/sub-accounts.js reacct-list / reacct-decide.
   Console: _gcSubReacct.list(), .load(true), .decide(id, true|false) */
(function(W, D){
'use strict';
if (W.__GC_PATCH_SUBREACCT__) return; W.__GC_PATCH_SUBREACCT__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC SUBREACCT]', e && e.message || e); } catch (x) {} }
function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} try { console.log('[GC SUBREACCT] ' + t); } catch (e) {} }
function owner(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function office(){ try { return !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function SA(){ return W._gcSubAcct; }
function when(v){ if (!v) return 'never'; var d = new Date(v); return isNaN(d) ? s(v) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function papersTxt(p){ p = p || {}; var out = []; [['w9', 'W-9'], ['gl', 'COI (GL)'], ['wc', 'Workers comp'], ['license', 'License']].forEach(function(k){ var x = p[k[0]]; if (x) out.push(k[1] + (x.ok ? '' : ' (expired)') + (x.exp ? ' exp ' + x.exp : '')); }); return out.length ? out.join(', ') : 'no papers on file'; }

var RA = { list: [], at: 0, busy: null };
function fresh(){ try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} }
function load(force){
  if (!owner() || !SA()) return Promise.resolve(RA.list);
  if (RA.busy) return RA.busy;
  if (!force && RA.at && Date.now() - RA.at < 90000) return Promise.resolve(RA.list);
  RA.busy = SA().api('reacct-list', {}).then(function(j){ RA.busy = null; RA.at = Date.now(); var was = RA.list.map(function(x){ return x.id; }).join(); RA.list = arr(j.requests); if (was !== RA.list.map(function(x){ return x.id; }).join()) fresh(); return RA.list; },
    function(e){ RA.busy = null; RA.at = Date.now(); warn(e); return RA.list; });
  return RA.busy;
}
var BUSY = {};
function decide(id, ok){
  if (BUSY[id]) return BUSY[id];
  if (!owner()) { toast('Only an owner decides a new-account request.', true); return Promise.resolve({ ok: false }); }
  var x = RA.list.filter(function(r){ return r.id === id; })[0] || { id: id, request: {} };
  toast(ok ? '⏳ Making the new account…' : '⏳ Saving…');
  return (BUSY[id] = SA().api('reacct-decide', { requestId: id, approve: !!ok }).then(function(j){
    delete BUSY[id];
    try { if (W._gcApprHist) W._gcApprHist.log({ key: 'bp:ra:' + s(id), src: 'bp', kind: 'New account request', title: '🔁 ' + s((x.old && x.old.company) || x.request.company) + ' — new bid-site account', decision: ok ? 'approved' : 'denied' }); } catch (e) {}
    RA.list = RA.list.filter(function(r){ return r.id !== id; }); fresh();
    toast(j.already ? 'Already decided (' + s(j.status) + ')' : ok ? '✅ Approved — the old sign-in is archived, the new one is made' + (j.mailed ? '; they got "Your new account is ready"' : '; they see it on the bid site (the e-mail did not go)') : '✕ Not approved — the bid site tells them to call the office');
    return j;
  }, function(e){ delete BUSY[id]; toast(e.message || 'Not saved — try again.', true); return { ok: false }; }));
}
function cmp(x){
  var o = x.old || {}, n = x.request || {};
  return 'OLD: ' + (s(o.company) || '(gone)') + ' · ' + (arr(o.trades).join(', ') || 'no trades') + ' · last sign-in ' + when(o.lastSignInAt) + ' · ' + papersTxt(o.papers) + ' · ' + (o.bids || 0) + ' bid(s) · ' + s(o.status) + (o.signinOff ? ' (sign-in turned off)' : '')
    + '  →  NEW: ' + s(n.name) + (n.contactTitle ? ' (' + s(n.contactTitle) + ')' : '') + ' · ' + s(n.company) + ' · ' + (arr(n.trades).join(', ') || 'no trades') + ' · phone ' + (n.phoneSame ? 'same as the old account' : 'DIFFERENT from the old account')
    + ' · asked ' + when(x.at) + ' · the company link, papers, bids and jobs stay on the account';
}
/* ✅ Approvals tab rows — OWNERS only */
function rows(sc, now){
  if (!owner()) return [];
  load(false);
  return RA.list.map(function(x){
    var o = x.old || {}, n = x.request || {};
    return { key: 'bp:ra:' + s(x.id), id: s(x.id), src: 'bp', group: 'bp', kind: 'bid_reacct', kindL: 'New account request', icon: '🔁',
      title: '🔁 ' + (s(o.company) || s(n.company)) + ' asks for a new bid-site account (same e-mail)' + (s(n.company) && s(o.company) && s(n.company).toLowerCase() !== s(o.company).toLowerCase() ? ' — the request says "' + s(n.company) + '"' : ''),
      pid: '', job: '', pm: '', step: 'admin', waits: 'an owner', since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false,
      chain: cmp(x),
      approve: { l: '✅ Approve new account', f: function(){ return decide(x.id, true); } }, open: null,
      coiDeny: { l: '✕ Deny', f: function(){ return decide(x.id, false); } },
      edit: o.id ? { l: '🔐 Open account', f: function(){ try { SA().openSheet(o.id); } catch (e) { warn(e); } } } : null, doc: null };
  });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);
function setAdd(r){
  try {
    if (!r || !r.groups || !RA.list.length || !owner()) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    RA.list.forEach(function(x){ var id = 'reacct_' + s(x.id); if (have[id]) return; have[id] = 1; n++;
      g.push({ id: id, title: '🔁 New account request: ' + s((x.old && x.old.company) || (x.request && x.request.company)), sub: 'Old account vs the request — ✅ Approve or ✕ Deny in ✅ Approvals', act: { l: '✅ Approve', f: function(){ return decide(x.id, true); } } }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' new-account request' + (n === 1 ? '' : 's'); }
  } catch (e) { warn(e); }
  return r;
}
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcReacct) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcReacct = true; W._gcApprovalSet = w; fresh();
}
wrapSet(); SI.call(W, wrapSet, 3000);
SI.call(W, function(){ if (!D.hidden) load(false); }, 120000);
later(function(){ load(true); }, 6000);
/* the 🔐 Sub portal accounts sheet: the account's requests (owners and the office look; owners decide) + the quick fix */
function sheetHtml(g){
  var list = arr(g && g.reacct); if (!list.length) return '';
  var ed = !!(g && g.canEdit), r = (g && g.account) || {};
  var h = '<h4>🔁 New-account requests</h4><div class="box" data-sa-reacct="1">';
  list.forEach(function(x){
    var n = x.request || {}, st = s(x.status);
    h += '<div style="padding:6px 0;border-bottom:1px solid #e5e7eb"><b>' + (st === 'pending' ? '⏳ Waiting for an owner' : st === 'approved' ? '✅ Approved' : '✕ Not approved') + '</b> · asked ' + esc(when(x.at))
      + (x.decidedAt ? ' · decided ' + esc(when(x.decidedAt)) + (x.decidedBy ? ' by ' + esc(x.decidedBy) : '') : '')
      + '<div class="w">' + esc(n.name) + (n.contactTitle ? ' (' + esc(n.contactTitle) + ')' : '') + ' · ' + esc(n.company) + ' · ' + esc(arr(n.trades).join(', ') || 'no trades') + ' · phone ' + (n.phoneSame ? 'same as this account' : 'different from this account') + '</div>'
      + (st === 'pending' && ed ? '<div class="acts" style="margin-top:6px"><button type="button" data-sa-act="raok" data-ra="' + esc(x.id) + '">✅ Approve new account</button><button type="button" class="r" data-sa-act="rano" data-ra="' + esc(x.id) + '">✕ Deny</button></div>' : '')
      + '</div>';
  });
  h += '<div class="w" style="margin-top:6px">✅ Approve = the old sign-in is archived (kept, turned off) and a new one is made with the same e-mail and the password they chose; this account record — company link, trades, papers, bids, jobs — stays. '
    + (ed ? 'Quick fix instead: <button type="button" class="g" data-sa-act="genpw"' + (r.hasLogin ? '' : ' disabled') + '>🎲 Set a temporary password</button> and tell them by phone.' : 'Quick fix: an owner can set a temporary password here (🔑 Password) and tell them by phone.') + '</div></div>';
  return h;
}
W._gcSubReacct = { list: function(){ return RA.list.slice(); }, load: load, decide: decide, rows: function(){ return rows({ kind: 'admin' }, Date.now()); }, sheetHtml: sheetHtml };
try { console.log('[GC] patch SUBREACCT: 🔁 new-account requests in ✅ Approvals (owners) — _gcSubReacct'); } catch (e) {}
})(window, document);
</script>
"""

A1 = """try { console.log('[GC] patch BIDSITE3: 🧱 material requests in ✅ Approvals, the Insurance Restoration Manager role — _gcMatReq'); } catch (e) {}
})(window, document);
</script>
"""
t = once(t, A1, A1 + BLOCK, 'after BIDSITE3')
# the SUBACCT sheet: the request section near the top (after the temporary-password box), and its buttons
A2 = "  var orphan = r.status === 'orphan';\n"
t = once(t, A2, "  try { if (W._gcSubReacct && r.status !== 'orphan') h += W._gcSubReacct.sheetHtml(g); } catch (e) { warn(e); }   " + MARK + "\n" + A2, 'SUBACCT sheet')
A3 = "  if (a === 'svresend') return run('Sending the link…', 'verify-resend', {}"
t = once(t, A3, "  if (a === 'raok' || a === 'rano') { var raId = b.getAttribute('data-ra'); return run(a === 'raok' ? 'Making the new account…' : 'Saving…', 'reacct-decide', { requestId: raId, approve: a === 'raok' }, function(j){ toast(j.already ? 'Already decided' : a === 'raok' ? '✅ Approved — new sign-in made; the old one is archived' : '✕ Not approved — the bid site tells them to call the office'); try { if (W._gcSubReacct) W._gcSubReacct.load(true); } catch (e) {} }); }   " + MARK + "\n" + A3, 'SUBACCT click')
open(path, 'w', encoding='utf-8').write(t)
print('patched')
