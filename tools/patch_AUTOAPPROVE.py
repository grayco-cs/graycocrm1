#!/usr/bin/env python3
"""Idempotent patch AUTOAPPROVE: approvals nobody answered go out by themselves (from Feb 1 2027).

Owner 12/2 (verbatim): "I wouldn't say never but Feb 1 let's start doing automatically after 24 hours with no approval by
admin or office".

The server does the work (netlify/functions/_lib/autoappr.js + portal.js autoApproveDue, run by the EXISTING 15-minute
approvals sweep approval-escalate.js; docs/AUTOAPPROVE.md). This patch is the page side:

 * ✅ Approvals (the desk tab, patch APX's rowHtml; and the old list, patch APPR's card): each waiting item shows
   "⏰ Goes out automatically Mon 2:00 PM" with a "⏸ Hold" button (from the start date on); an item that never goes by
   itself shows "✋ Needs a person — …" and why (💲 price change, paid ads, payment / refund, security, legal, on hold …);
   a held one shows who held it and "▶ Release hold". Hold / Release go through the ONE approval door (portal function,
   op hold / unhold — the server gates it by role: admin, office or the item's PM). No popups.
 * Before the start date: a small banner on ✅ Approvals — "From Feb 1, items go out after 24 h without an answer."
 * Admin settings → ✅ Approvals: on / off, the start date (default 2027-02-01), the hours (default 24) and the exclusion
   list (price changes, paid ads / spending, payments / refunds, security, legal — all on by default). Saved on the
   server (gc_kv gc_appr_auto, op auto_cfg_set: admins only).
 * The time rules here are the server's (weekday 8 AM–6 PM Central, else the next weekday 8:00) — the test checks they agree.
Console: _gcAutoAp.cfg(), .dueAt(item), .excluded(item), .whenL(ms), .load(), .hold(id), .unhold(id)
Usage: python3 tools/patch_AUTOAPPROVE.py [index.html]
"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch AUTOAPPROVE'
if MARK in t:
    print('AUTOAPPROVE: already patched'); sys.exit(0)

def rep(name, old, new, count=1):
    global t
    n = t.count(old)
    assert n == count, 'AUTOAPPROVE %s: expected %d, found %d' % (name, count, n)
    t = t.replace(old, new)

# 1. the desk tab's row: the auto-send line + Hold
rep('row', """    + (W._gcCQRowHtml ? W._gcCQRowHtml(r) : '')   /* patch CUSTQUIET: "Scheduled 7:00 AM" + the admin's Send now */
""", """    + (W._gcCQRowHtml ? W._gcCQRowHtml(r) : '')   /* patch CUSTQUIET: "Scheduled 7:00 AM" + the admin's Send now */
    + (W._gcAutoApRowHtml ? W._gcAutoApRowHtml(r) : '')   /* patch AUTOAPPROVE: "Goes out automatically Mon 2:00 PM" + ⏸ Hold */
""")
# 2. the desk tab's banner (before the start date)
rep('banner', """exactly what you are approving.</div></div>';
""", """exactly what you are approving.</div></div>';
  h += (W._gcAutoApBanner ? W._gcAutoApBanner() : '');   /* patch AUTOAPPROVE: "From Feb 1, items go out after 24 h without an answer." */
""")
# 3. the old ✅ Approvals list's card
rep('card', """'<div style="margin:6px 0;font-size:13px">' + stepLabel(x) + '</div>' +
""", """'<div style="margin:6px 0;font-size:13px">' + stepLabel(x) + '</div>' +
    (window._gcAutoApRowHtml ? window._gcAutoApRowHtml({ src: 'queue', id: x.id }) : '') +   /* patch AUTOAPPROVE */
""")

JS = r'''<script id="gc-patch-autoapprove">
/* patch AUTOAPPROVE — approvals nobody answered go out by themselves (owner 12/2: "Feb 1 let's start doing automatically after
   24 hours with no approval by admin or office"). The server sends them (approval-escalate.js, every 15 minutes; _lib/autoappr.js);
   this shows when each one goes, ⏸ Hold, the banner before the start date, and Admin settings → ✅ Approvals.
   tools/patch_AUTOAPPROVE.py, docs/AUTOAPPROVE.md. Console: _gcAutoAp */
(function(W, D){
'use strict';
if (W.__GC_PATCH_AUTOAPPROVE__) return; W.__GC_PATCH_AUTOAPPROVE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC AUTOAPPROVE]', e && e.message || e); } catch (x) {} }
var TZ = 'America/Chicago', FN = '/.netlify/functions/portal';
var DEF = { on: true, start: '2027-02-01', hours: 24, exclude: { price: true, ads: true, payments: true, security: true, legal: true } };
var LBL = { price: '💲 price change', ads: 'paid ads / spends money', payments: 'payment or refund', security: 'security', legal: 'legal', hold: '⏸ on hold',
  adminOnly: 'owner money / permission decision', noSend: 'a PM asked not to send it', choice: 'someone must pick what to share', failed: 'the automatic send failed' };
var EXN = [['price', '💲 Price changes (they keep their own 48 h admin → office / estimator rule)'], ['ads', '📣 Paid-ads drafts and anything that spends money'],
  ['payments', '💵 Payments and refunds'], ['security', '🛡 Items flagged security (staff access, sign-ins, portal sign-ups)'], ['legal', '⚖️ Items flagged legal']];
var S = { cfg: null, at: 0, ok: false, busy: false, err: '' };
function cfgOf(v){
  v = v && typeof v === 'object' ? v : {};
  var ex = {}; Object.keys(DEF.exclude).forEach(function(k){ ex[k] = v.exclude && typeof v.exclude[k] === 'boolean' ? v.exclude[k] : true; });
  var h = Number(v.hours);
  return { on: v.on !== false, start: /^\d{4}-\d{2}-\d{2}$/.test(s(v.start)) ? s(v.start) : DEF.start, hours: isFinite(h) && h >= 1 && h <= 336 ? Math.round(h) : DEF.hours, exclude: ex,
    updatedBy: s(v.updatedBy), updatedAt: s(v.updatedAt) };
}
function cfg(){ return S.cfg || cfgOf(null); }
/* ── the Central clock (the same rules as _lib/autoappr.js) ── */
function parts(ms){
  var o = {};
  try { new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
    return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute }; }
  catch (e) { var d = new Date(ms - 6 * 3600e3); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
}
function atCentral(y, mo, d, h, mi){ var want = Date.UTC(y, mo - 1, d, h, mi || 0, 0), g = want; for (var i = 0; i < 3; i++) { var p = parts(g), diff = want - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, 0); if (!diff) break; g += diff; } return g; }
function wday(p){ return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); }
function weekday(p){ var w = wday(p); return w >= 1 && w <= 5; }
function addDay(p, n){ var t = new Date(Date.UTC(p.y, p.mo - 1, p.d + n)); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
function startMs(c){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cfgOf(c || cfg()).start); return m ? atCentral(+m[1], +m[2], +m[3], 0) : 0; }
function businessShift(ms){
  var p = parts(ms), mins = p.h * 60 + p.mi;
  if (weekday(p) && mins >= 480 && mins < 1080) return ms;
  var day = (weekday(p) && mins < 480) ? p : addDay(p, 1);
  for (var i = 0; i < 7 && !weekday(day); i++) day = addDay(day, 1);
  return atCentral(day.y, day.mo, day.d, 8);
}
function active(nowMs){ var c = cfg(); return c.on && (nowMs || Date.now()) >= startMs(c); }
var RE = {
  price: /price|pricechg/,
  ads: /(^|_)ads?($|_)|ad_?spend|addraft|mkt_ad|lsa|budget|boost|spend|payout/,
  payments: /refund|payout|payment(?!_reminder)|^pay$|^pay_(out|run|ment)|charge|refcredit|refgift|credit|^draw/,
  security: /security|access|password|login|(^|_)sign_?in($|_)|permission|staff|(^|_)roles?($|_)|portal_signup|token|2fa|mfa/,
  legal: /legal|attorney|lawyer|lawsuit|subpoena|demand_letter|dispute|lien_notice|notice_of_lien/
};
function flagsOf(x){ return arr(x && x.flags).map(function(f){ return low(f && typeof f === 'object' ? (f.id || f.kind || f.flag) : f); }); }
function adminOnly(x){ try { return !!(W._gcApAdminOnlyKind && W._gcApAdminOnlyKind(x)); } catch (e) { return false; } }
function excluded(x, c){
  c = c || cfg(); var k = low(x && x.kind), m = (x && x.meta) || {}, fl = flagsOf(x), t = s(x && x.title);
  if (x && x.onHold) return 'hold';
  if (c.exclude.price && (RE.price.test(k) || m.priceChange === true || /^💲/.test(t))) return 'price';
  if (c.exclude.ads && (RE.ads.test(k) || fl.indexOf('ad-spend') >= 0 || m.paidAds === true || m.spends === true || m.adSpend === true)) return 'ads';
  if (c.exclude.payments && (RE.payments.test(k) || m.payment === true || m.refund === true)) return 'payments';
  if (c.exclude.security && (RE.security.test(k) || fl.indexOf('security') >= 0 || m.security === true)) return 'security';
  if (c.exclude.legal && (RE.legal.test(k) || fl.indexOf('legal') >= 0 || m.legal === true)) return 'legal';
  if (adminOnly(x)) return 'adminOnly';
  if (x && x.noSendAsk) return 'noSend';
  if (k === 'sub_contact') return 'choice';
  if (x && x.autoFailed) return 'failed';
  return '';
}
function dueAt(x, c){
  c = c || cfg();
  if (!c.on || !x || x.status !== 'waiting' || excluded(x, c)) return 0;
  var made = Date.parse(s(x.createdAt)); if (!isFinite(made)) return 0;
  return businessShift(Math.max(made, startMs(c)) + c.hours * 3600e3);
}
function fmt(ms, o){ try { return new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: TZ }, o)); } catch (e) { return new Date(ms).toISOString(); } }
function whenL(ms, nowMs){ var far = nowMs != null && ms - nowMs > 6 * 864e5; return fmt(ms, { weekday: 'short' }) + ' ' + (far ? fmt(ms, { month: 'short', day: 'numeric' }) + ', ' : '') + fmt(ms, { hour: 'numeric', minute: '2-digit' }); }
function startL(c){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cfgOf(c || cfg()).start); return m ? fmt(atCentral(+m[1], +m[2], +m[3], 12), { month: 'short', day: 'numeric' }) : ''; }

/* ── the settings, from the server (anyone on staff may read them) ── */
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'approval' }, body)) })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 160) }; } j.__status = r.status; return j; }); }, function(e){ return { ok: false, error: 'No connection', __status: 0 }; });
}
function signedIn(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } }
function load(force){
  if (S.busy || (!force && !signedIn())) return Promise.resolve(cfg());
  S.busy = true;
  return post({ op: 'auto_cfg' }).then(function(j){
    S.busy = false;
    if (j && j.ok && j.cfg) { S.cfg = cfgOf(j.cfg); S.ok = true; S.at = Date.now(); S.err = ''; repaint(); }
    else S.err = s(j && j.error);
    return cfg();
  });
}
function repaint(){
  try { if (W._gcAp2Refresh) W._gcAp2Refresh(); else if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) { warn(e); }
  try { var b = D.getElementById('gc-autoap-adm'); if (b && !b.__dirty) paintAdmin(b); } catch (e) { warn(e); }
}

/* ── the line on each item ── */
function itemOf(id){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; } catch (e) { return null; } }
var BUSY = {};
function rowHtml(r){
  try {
    if (!r || r.src !== 'queue') return '';
    var x = itemOf(r.id), now = Date.now(), c = cfg();
    if (!x || x.status !== 'waiting' || !c.on || !active(now)) return '';
    var id = esc(x.id), why = excluded(x, c);
    if (why === 'hold') return '<div class="gc-autoap hold" data-autoap-id="' + id + '">⏸ On hold' + (x.onHold.by ? ' — ' + esc(x.onHold.by) : '') + ': needs a person, never goes out by itself. '
      + '<button type="button" class="gc-autoap-b" data-autoap-unhold="' + id + '"' + (BUSY[x.id] ? ' disabled' : '') + '>▶ Release hold</button></div>';
    if (why) return '<div class="gc-autoap need" data-autoap-id="' + id + '">✋ Needs a person — never goes out by itself (' + esc(LBL[why] || why) + ').</div>';
    var due = dueAt(x, c); if (!due) return '';
    var paused = false; try { var ps = W._gcPause && W._gcPause.state(); paused = !!(ps && ps.paused); } catch (e) {}
    return '<div class="gc-autoap" data-autoap-id="' + id + '">⏰ Goes out automatically ' + (due <= now ? 'now (at the next check)' : esc(whenL(due, now))) + (paused ? ' — held while ⏸ data-entry mode is on' : '') + ' '
      + '<button type="button" class="gc-autoap-b" data-autoap-hold="' + id + '"' + (BUSY[x.id] ? ' disabled' : '') + ' title="Stop the automatic send — it waits for a person">⏸ Hold</button></div>';
  } catch (e) { warn(e); return ''; }
}
function banner(){
  try {
    var c = cfg(); if (!c.on || active(Date.now())) return '';
    return '<div class="gc-autoap-banner" data-autoap-banner="1">⏰ From ' + esc(startL(c)) + ', items go out after ' + c.hours + ' h without an answer.</div>';
  } catch (e) { warn(e); return ''; }
}
function toast(t, bad){
  try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {}
  try { var n = D.createElement('div'); n.setAttribute('data-gc-keep', '1'); n.setAttribute('role', 'status'); n.textContent = t; n.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100400;background:' + (bad ? '#7f1d1d' : '#14532d') + ';color:#fff;padding:10px 16px;border-radius:10px;font:600 13px Arial,sans-serif;max-width:92vw'; D.body.appendChild(n); later(function(){ try { n.remove(); } catch (e) {} }, 3500); } catch (e) {}
}
function act(id, op){
  if (BUSY[id]) return Promise.resolve(null);
  BUSY[id] = 1;
  var p = typeof W._gcApprovalAct === 'function' ? Promise.resolve(W._gcApprovalAct(id, op)) : post({ op: op, id: id });   /* the one approval door */
  return p.then(function(j){
    delete BUSY[id]; j = j || {};
    if (j.ok) toast(op === 'hold' ? '⏸ On hold — it will not go out by itself.' : '▶ Hold released — it may go out by itself again.');
    else toast('⚠ ' + (j.error || 'Not saved — try again.'), true);
    repaint(); return j;
  }, function(){ delete BUSY[id]; toast('⚠ Not saved — check the connection.', true); return null; });
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-autoap-hold],[data-autoap-unhold]') : null; if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var h = b.getAttribute('data-autoap-hold'); b.disabled = true;
  act(h || b.getAttribute('data-autoap-unhold'), h ? 'hold' : 'unhold');
}, true);

/* ── Admin settings → ✅ Approvals ── */
function paintAdmin(box){
  var c = cfg(), now = Date.now();
  box.innerHTML = '<div id="gc-autoap-adm" class="gc-autoap-adm">'
    + '<div class="gc-autoap-st">' + (!c.on ? 'Off — nothing goes out by itself.' : active(now) ? '✅ On since ' + esc(startL(c)) + ': an item nobody approved, rejected or held goes out ' + c.hours + ' h after it entered ✅ Approvals.' : '⏰ Starts ' + esc(startL(c)) + ' — until then nothing changes.') + '</div>'
    + '<label class="gc-autoap-row"><input type="checkbox" data-autoap-f="on"' + (c.on ? ' checked' : '') + '> Send approvals automatically when nobody answers</label>'
    + '<label class="gc-autoap-row">Start date <input type="date" data-autoap-f="start" value="' + esc(c.start) + '"></label>'
    + '<label class="gc-autoap-row">After <input type="number" min="1" max="336" step="1" data-autoap-f="hours" value="' + c.hours + '" style="width:80px"> hours without an answer</label>'
    + '<div class="gc-autoap-h">Never by itself (they keep waiting, "needs a person"):</div>'
    + EXN.map(function(e){ return '<label class="gc-autoap-row"><input type="checkbox" data-autoap-x="' + e[0] + '"' + (c.exclude[e[0]] ? ' checked' : '') + '> ' + esc(e[1]) + '</label>'; }).join('')
    + '<div class="gc-autoap-note">Always waiting for a person: an item someone put ⏸ On hold or rejected, owner money / permission decisions (payroll, offer letters, referral credits …), an item a PM approved as “don’t send”, and one whose automatic send failed. '
    + 'Timing: weekdays 8 AM–6 PM Central only — a send due on a weekend or after hours goes the next weekday at 8:00 AM. About 4 hours before, the admins and the office get one notice per batch. ⏸ Data-entry mode holds everything. An item that came in before the start date counts from the start date.</div>'
    + '<div class="gc-autoap-ft"><button type="button" class="gc-adm-btn" data-autoap-save="1">Save</button> <span class="gc-autoap-msg" data-autoap-msg="1">' + (c.updatedBy ? 'Last changed by ' + esc(c.updatedBy) + (c.updatedAt ? ', ' + esc(fmt(Date.parse(c.updatedAt), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : '') : '') + '</span></div></div>';
  var root = box.querySelector('#gc-autoap-adm');
  root.addEventListener('change', function(){ root.__dirty = true; });
  root.querySelector('[data-autoap-save]').addEventListener('click', function(){
    var msg = root.querySelector('[data-autoap-msg]'), ex = {};
    EXN.forEach(function(e){ ex[e[0]] = !!root.querySelector('[data-autoap-x="' + e[0] + '"]').checked; });
    var body = { on: !!root.querySelector('[data-autoap-f="on"]').checked, start: s(root.querySelector('[data-autoap-f="start"]').value), hours: Number(root.querySelector('[data-autoap-f="hours"]').value), exclude: ex };
    msg.textContent = 'Saving…';
    post({ op: 'auto_cfg_set', cfg: body }).then(function(j){
      if (j && j.ok && j.cfg) { S.cfg = cfgOf(j.cfg); root.__dirty = false; paintAdmin(box); var m2 = box.querySelector('[data-autoap-msg]'); if (m2) m2.textContent = '✓ Saved.'; repaint(); }
      else msg.textContent = '⚠ ' + s(j && j.error || 'Not saved.');
    });
  });
}
function renderAdmin(box){ paintAdmin(box); load(true).then(function(){ var b = box.querySelector('#gc-autoap-adm'); if (b && !b.__dirty) paintAdmin(box); }); }
var admAdded = false;
function addAdmin(){
  if (admAdded || typeof W._gcAdmAddSection !== 'function') return admAdded;
  admAdded = W._gcAdmAddSection({ id: 'autoappr', after: 'pay', ic: '✅', t: 'Approvals', d: 'Approvals nobody answers go out by themselves (from ' + startL(cfg()) + '): start date, hours, what never goes by itself', render: renderAdmin }) || true;
  return admAdded;
}

var CSS = '.gc-autoap{font-size:13px;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:6px 8px;margin:4px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}'
  + '.gc-autoap.need{color:#7c2d12;background:#fff7ed;border-color:#fed7aa}.gc-autoap.hold{color:#334155;background:#f1f5f9;border-color:#cbd5e1}'
  + '.gc-autoap-b{border:1px solid #94a3b8;background:#fff;color:#0f172a;border-radius:8px;padding:6px 10px;font:700 13px Arial,sans-serif;cursor:pointer;min-height:36px}.gc-autoap-b:disabled{opacity:.6}'
  + '.gc-autoap-banner{font-size:13px;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:8px 10px;margin:6px 0 10px}'
  + '.gc-autoap-adm{display:flex;flex-direction:column;gap:8px;font-size:14px;color:#0f172a}.gc-autoap-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gc-autoap-row input[type=date],.gc-autoap-row input[type=number]{padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px}'
  + '.gc-autoap-h{font-weight:800;margin-top:6px}.gc-autoap-note{font-size:12.5px;color:#475569}.gc-autoap-st{font-weight:700}.gc-autoap-msg{font-size:13px;color:#166534}';
try { var st = D.createElement('style'); st.id = 'gc-autoap-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); } catch (e) {}

W._gcAutoApRowHtml = rowHtml;
W._gcAutoApBanner = banner;
W._gcAutoAp = { cfg: cfg, cfgOf: cfgOf, load: load, dueAt: dueAt, excluded: excluded, whenL: whenL, startMs: startMs, businessShift: businessShift, active: active, atCentral: atCentral,
  hold: function(id){ return act(id, 'hold'); }, unhold: function(id){ return act(id, 'unhold'); }, rowHtml: rowHtml, banner: banner, state: function(){ return S; } };
[2500, 8000, 20000].forEach(function(ms){ later(function(){ addAdmin(); if (!S.ok) load(); }, ms); });
RI.call(W, function(){ if (D.hidden) return; addAdmin(); if (!S.ok || Date.now() - S.at > 15 * 60e3) load(); }, 60000);
try { console.log('[GC] patch AUTOAPPROVE: approvals nobody answers go out by themselves from ' + startL(cfg()) + ' (⏸ Hold stops one) — _gcAutoAp'); } catch (e) {}
})(window, document);
</script>
'''

ANCHOR = """try { console.log('[GC] patch APPRNOSEND: ✅ Approve — don’t send (one door, the server records it, nothing is sent)'); } catch (e) {}
})(window, document);
</script>
"""
rep('script', ANCHOR, ANCHOR + JS)
open(p, 'w', encoding='utf-8').write(t)
print('AUTOAPPROVE: patched')
