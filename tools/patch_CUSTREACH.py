#!/usr/bin/env python3
"""Idempotent patch CUSTREACH (owner 12/9): "As long as they are active on the portal they don't need email but some people
don't do portal, some don't do email, some do text etc."
The page side of netlify/functions/_lib/custreach.js:
• "📣 How they want to hear from us" — Portal (default, not set) · Portal · Text · E-mail · Text + E-mail, next to the customer's
  contact info: 👤 Customer 360 → Overview (the primary contact) and the job's 👷 Subs & portal → Customer card. It rides the 🔕
  slot (patch OWNERDEC C, window._gcContactPref.slot) and the same store (contact-pref.js what:'reach'). Everyone on the staff
  sees it; owners / admins, the office and the customer's PM change it (the server checks). Who changed it and when shows under it.
• ✅ Approvals: every customer card the server shaped (meta.reach) shows "📣 Goes by: Portal (active)" / "Text" / "E-mail" /
  "Text + E-mail" (both card lists: the chip line, window._gcApprovalChip).
No timers, no popups; the server is asked only when someone ticks a box.
Console: window._gcCustReach.label(['text'])"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch CUSTREACH'
if MARK in t:
    print('CUSTREACH: already patched'); sys.exit(0)
def once(old, new, n=1):
    global t
    c = t.count(old); assert c == n, ('CUSTREACH anchor', c, old[:90]); t = t.replace(old, new)

# 1. OWNERDEC C: the list answer says who may change the setting
once("CP.people = j.people || {}; CP.canEdit = !!j.canEdit; CP.loaded = true;",
     "CP.people = j.people || {}; CP.canEdit = !!j.canEdit; CP.canReach = !!j.canReach; " + MARK + " */ CP.loaded = true;")
# 2. the slot carries the job (the PM check on the server)
once("['kind', 'id', 'name', 'email', 'phone']", "['kind', 'id', 'name', 'email', 'phone', 'pid']", 2)
# 3. the setting inside the slot (customer / job only)
once("""    if (last) h += '<span class="w" data-gccp-last>' + esc((last.what === 'email' ? 'E-mail' : 'Texts') + ' turned ' + (last.off ? 'off' : 'back on') + ' by ' + s(last.byName || last.by) + ' · ' + when(last.at)) + '</span>';
  }
  return h;""", """    if (last) h += '<span class="w" data-gccp-last>' + esc((last.what === 'email' ? 'E-mail' : 'Texts') + ' turned ' + (last.off ? 'off' : 'back on') + ' by ' + s(last.byName || last.by) + ' · ' + when(last.at)) + '</span>';
  }
  if (W._gcCustReach) { try { h += W._gcCustReach.html(o, CP, when); } catch (e) {} }   """ + MARK + """: how they want to hear from us */
  return h;""")
# 4. the job's 👷 Subs & portal → Customer card: the setting next to the contact buttons
once("""    h += contactBtns(p.client, p.clientPhone || p.phone, p.clientEmail || p.email);
""", """    h += contactBtns(p.client, p.clientPhone || p.phone, p.clientEmail || p.email);
    try { if (window._gcCustReach) h += window._gcCustReach.jobSlot(p); } catch (e) {}   """ + MARK + """: how they want to hear from us */
""")

BLOCK = r"""
<script id="gc-patch-custreach">
""" + MARK + r""" (owner 12/9) — "📣 How they want to hear from us" + "Goes by" on ✅ Approvals. Server: _lib/custreach.js. */
(function(W, D){
'use strict';
if (!W || !D || W.__GC_CUSTREACH__) return; W.__GC_CUSTREACH__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function norm(ch){ ch = arr(ch).map(low); var c = ['text', 'email'].filter(function(x){ return ch.indexOf(x) >= 0; }); return c.length ? c : (ch.indexOf('portal') >= 0 ? ['portal'] : []); }
function label(ch){ ch = norm(ch); return !ch.length ? 'Portal (default)' : ch[0] === 'portal' ? 'Portal' : ch.length === 2 ? 'Text + E-mail' : ch[0] === 'text' ? 'Text' : 'E-mail'; }
var OPTS = [['', 'Portal (default — not set)'], ['portal', 'Portal'], ['text', 'Text'], ['email', 'E-mail'], ['text,email', 'Text + E-mail']];
function pkey(kind, id){ return (/^(customer|lead|contact|job)$/.test(s(kind)) ? s(kind) : 'customer') + ':' + s(id).replace(/[^A-Za-z0-9_:.@-]+/g, '_').slice(0, 120); }
var CSS = '.gccr{display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex-basis:100%;margin-top:2px;padding:6px 8px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:10px;box-sizing:border-box;max-width:100%;color:#14532d}'
  + '.gccr b{font-weight:800}.gccr label{border-color:#86efac!important}.gccr .w{color:#3f6212!important}'
  + '.gccr-chip{display:inline-block;font:700 11.5px/1.3 Inter,-apple-system,Arial,sans-serif;border-radius:999px;padding:2px 8px;border:1px solid #99f6e4;background:#f0fdfa;color:#115e59}'
  + '.gccr-chip[data-gccr-route="text"],.gccr-chip[data-gccr-route="both"]{border-color:#fde68a;background:#fffbeb;color:#92400e}.gccr-chip[data-gccr-route="email"]{border-color:#e2e8f0;background:#f8fafc;color:#334155}';
function css(){ if (D.getElementById('gccr-css')) return; var st = D.createElement('style'); st.id = 'gccr-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }

/* the setting inside the 🔕 slot (patch OWNERDEC C calls this from its inner()) */
function html(o, CP, when){
  o = o || {}; if (!/^(customer|job|lead)$/.test(s(o.kind)) || !s(o.id)) return '';
  css();
  var own = (CP && CP.people && CP.people[pkey(o.kind, o.id)]) || {}, rc = own.reach || null, ch = norm(rc && rc.ch);
  var h = '<div class="gccr" data-gccr><span>📣 How they want to hear from us: <b data-gccr-now>' + esc(label(ch)) + '</b></span>';
  if (CP && (CP.canReach || CP.canEdit)) {
    var cur = ch.join(',');
    h += '<select data-gccr-sel aria-label="How they want to hear from us" style="min-height:28px;border:1px solid #86efac;border-radius:8px;background:#fff;color:#14532d;font:12px Inter,Arial,sans-serif;max-width:100%">'
      + OPTS.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>';
  }
  h += '<span class="w">Portal (or not set and active on the portal: signed in within 30 days, or app notifications on) → portal post + app push only, except the final past-due notice. Not set and not active → e-mail for invoices, a text for short nudges.</span>';
  if (rc && (rc.byName || rc.by)) h += '<span class="w" data-gccr-last>Changed by ' + esc(s(rc.byName || rc.by)) + (rc.at ? ' · ' + esc(typeof when === 'function' ? when(rc.at) : rc.at) : '') + '</span>';
  return h + '</div>';
}
/* the job's 👷 Subs & portal → Customer card */
function crmData(){ return W._crm || {}; }
function jobSlot(p){
  if (!p || !W._gcContactPref) return '';
  var nm = low(p.client || p.customer || p.clientName);
  var c = arr(crmData().customers).filter(function(x){ return x && x.deleted !== true && ((s(x.id) && s(x.id) === s(p.customerId)) || (nm && low(x.name || x.company) === nm)); })[0] || null;
  var kind = c || s(p.client) ? 'customer' : 'job', id = c ? s(c.id || c.name || c.company) : (s(p.client) || s(p.id));
  return W._gcContactPref.slot({ kind: kind, id: id, name: s(p.client) || (c && s(c.name)), email: s(p.clientEmail || p.customerEmail || p.email || (c && c.email)), phone: s(p.clientPhone || p.customerPhone || p.phone || (c && c.phone)), pid: s(p.id) });
}
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function post(body){
  return token().then(function(t){ return W.fetch('/.netlify/functions/contact-pref', { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); })
    .then(function(r){ return r.text().then(function(x){ var j = {}; try { j = JSON.parse(x); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } if (!r.ok || j.ok === false) throw new Error(j.error || ('The server answered ' + r.status + '.')); return j; }); });
}
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-gccr-sel')) return;
  var box = t.closest('[data-gccp]'), wrap = t.closest('[data-gccr]'); if (!box || !wrap) return;
  var a = function(k){ return box.getAttribute('data-gccp-' + k) || ''; };
  var was = t.getAttribute('data-gccr-was'); if (was == null) { var so = t.querySelector('option[selected]'); was = so ? so.value : ''; }
  var ch = s(t.value) ? s(t.value).split(',') : [];
  t.disabled = true;
  var now = wrap.querySelector('[data-gccr-now]'); if (now) now.textContent = label(ch) + ' — saving…';
  post({ kind: a('kind'), id: a('id'), name: a('name'), emails: a('email') ? [a('email')] : [], phones: a('phone') ? [a('phone')] : [], pid: a('pid'), what: 'reach', ch: ch }).then(function(j){
    var CP = W._gcContactPref && W._gcContactPref._cp; if (CP && j.key) CP.people[j.key] = j.person;
    if (W._gcContactPref) W._gcContactPref.paint();
  }, function(e){
    t.disabled = false; t.value = was;   /* back as it was */
    if (now) now.textContent = 'Not saved — ' + e.message;
  });
}, true);

/* ✅ Approvals: "📣 Goes by: …" on every card the server shaped (meta.reach) */
function rawOf(r){
  if (r && r.__raw) return r.__raw;
  if (!r || (r.src && r.src !== 'queue')) return null;
  try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all).filter(function(x){ return x && s(x.id) === s(r.id); })[0] || null; } catch (e) { return null; }
}
function chip(x){
  var rc = x && x.meta && x.meta.reach; if (!rc || !s(rc.label)) return '';
  css();
  return '<span class="gccr-chip" data-gccr-route="' + esc(s(rc.route)) + '" title="' + esc(s(rc.why)) + '">📣 Goes by: ' + esc(s(rc.label)) + '</span>';
}
function wrapChip(){
  var orig = W._gcApprovalChip;
  if (typeof orig !== 'function' || orig.__gccr) return !!(orig && orig.__gccr);
  var g = function(r){
    var h = orig.apply(this, arguments);
    try { var c = chip(rawOf(r)); if (c) h = /<\/div>\s*$/.test(s(h)) ? s(h).replace(/<\/div>\s*$/, c + '</div>') : s(h) + '<div class="gcao-line">' + c + '</div>'; } catch (e) {}
    return h;
  };
  g.__gccr = true; W._gcApprovalChip = g; return true;
}
if (!wrapChip()) W._gcApprovalChip = function(r){ var c = ''; try { c = chip(rawOf(r)); } catch (e) {} return c ? '<div class="gcao-line">' + c + '</div>' : ''; };

W._gcCustReach = { html: html, jobSlot: jobSlot, label: label, chip: chip, rawOf: rawOf };
try { console.log('[GC] 📣 how customers hear from us + "Goes by" on Approvals (patch CUSTREACH)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>
"""
t = t.rstrip('\n') + '\n' + BLOCK.lstrip('\n')
open(p, 'w', encoding='utf-8').write(t)
print('CUSTREACH: patched')
