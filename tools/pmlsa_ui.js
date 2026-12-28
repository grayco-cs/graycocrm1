/* __GC_PATCH_PMLSA__ */
/* ── patch PMLSA (owner 12/18) — the CRM side of netlify/functions/_lib/pmlsa.js (tools/pmlsa_ui.js, inserted by tools/patch_PMLSA.py) ──
   "Steven is getting too many texts from Lsa and he shouldn't get any leads to him unless they are assigned directly from admin or office
    no pms get automatic leads. He should get assigned lead by whoever assigned him and all Lsa need to have phone numbers or they need to
    automatically be marked not good lead make that a todo for marketing manager to make sure they have numbers or it's bad".
   1. W._gcPmlsa.stamp(lead, name): every assign from the Leads list records who gave it (pmAssign: name + ROLE admin / office / self /
      staff) — the server's PM alerts go only to a PM an admin / the office gave the lead to (or his own).
   2. 📞 Google calls: "📵 No phone number" (the server marks it by itself) + "📞 Add the caller's number" (the office,
      an admin, the Marketing Manager — by role) → the mark clears, the Marketing Manager's To-Do closes. "PM … · assigned by <name>".
   3. ⚙ Settings → 🧹 Remove automatic PM assignments (admins only, by role): preview → tick → Apply → Undo (texts?pmclean). Clears the PMs
      automation set on open leads (back to 🙋 Unclaimed), logged on the server; never a PM's own lead.
   No alert / confirm / prompt. ───────────────────────────────────────────────────────────────────────────────────── */
(function(){
var W = window; if (W._gcPmlsa) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); var u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.email) === e && !(s(x.id) === 'U5' && s(x.name) === 'Office'); })[0]; if (u) return u; try { return JSON.parse(W.localStorage.getItem('grayco_user') || '{}') || {}; } catch (x) { return {}; } }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var u = meU(); return /^admin$/i.test(s(u.role)) || /owner/i.test(s(u.payType)); }
function isOffice(){ if (isAdmin()) return false; try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} var u = meU(); return /office/i.test(s(u.role) + ' ' + s(u.profile)); }
function isMkt(){ var u = meU(); return /marketing/i.test(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title)); }
function emailOf(name){ var n = low(name); var u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.name) === n; })[0]; return low(u && u.email); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function api(method, q, body){
  return Promise.resolve(F()('/.netlify/functions/texts?' + q, method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }))
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}

/* 1. who gave the lead (the Leads list's assign) */
function stamp(l, name){
  if (!l || !s(name)) return l;
  var me = meU(), em = emailOf(name) || low(l.pmEmail), mine = myEmail();
  var role = em && em === mine ? 'self' : isAdmin() ? 'admin' : isOffice() ? 'office' : isMkt() ? 'marketing' : 'staff';
  l.pmAssign = { email: em, name: s(name), by: s(me.name) || mine, byEmail: mine, role: role, at: new Date().toISOString() };
  delete l.autoAssignedAt;
  return l;
}

/* 2. 📞 Google calls */
function chip(x){
  var h = '';
  if (x && x.noPhone) h += '<span data-pmlsa-flag title="' + esc(s(x.noPhone.why) || 'Google gave no caller number') + ' — set by the CRM by itself" style="display:inline-block;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:800;color:#334155;background:#f1f5f9;border:1px solid #cbd5e1">📵 No phone number' + (x.noPhone.mkt && !x.pm ? ': with Marketing' : '') + '</span>';
  return h;
}
function by(x){ return x && x.pm && x.pmBy ? '<span style="font-size:12px;color:#475569">· assigned by ' + esc(s(x.pmBy).split(' ')[0]) + '</span>' : ''; }
function phoneBox(x){
  if (!x || !x.noPhone || !(isAdmin() || isOffice() || isMkt())) return '';
  return '<span data-pmlsa-ph-row style="display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap"><input data-pmlsa-ph-in="' + esc(x.id) + '" type="tel" inputmode="tel" placeholder="Caller\'s number" aria-label="Caller\'s number" style="min-height:40px;width:150px;border:1px solid #cbd5e1;border-radius:9px;padding:0 10px;font:14px Inter,Arial,sans-serif">'
    + '<button type="button" data-pmlsa-ph="' + esc(x.id) + '" style="min-height:40px;padding:0 12px;border-radius:9px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;border:1px solid #9a3412;background:#fff7ed;color:#9a3412">📞 Add the caller\'s number</button>'
    + '<span data-pmlsa-ph-msg style="font-size:12.5px;color:#475569"></span></span>';
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-pmlsa-ph]') : null; if (!t) return;
  var id = t.getAttribute('data-pmlsa-ph'), row = t.closest('[data-pmlsa-ph-row]'), inp = row && row.querySelector('[data-pmlsa-ph-in]'), msg = row && row.querySelector('[data-pmlsa-ph-msg]');
  var ph = s(inp && inp.value).replace(/\D/g, ''); if (ph.length === 11 && ph[0] === '1') ph = ph.slice(1);
  if (ph.length !== 10) { if (msg) msg.textContent = 'Type the 10-digit number first.'; return; }
  t.disabled = true; if (msg) msg.textContent = 'Saving…';
  api('POST', 'lsaphone=1', { leadId: id, phone: ph }).then(function(j){ t.disabled = false;
    if (msg) msg.textContent = j && j.ok ? '✓ Saved — the "no phone number" mark is cleared; it is a normal lead now.' : s(j && j.error) || 'Could not save — try again.';
    if (j && j.ok) { try { W._gcLsaCalls && W._gcLsaCalls.load && W._gcLsaCalls.load(true); } catch (x) {} } });
});

/* give(lead, number) saves a number on the Google call · put(lead, number) on the CRM's lead. LSASENDNOPH (owner 12/28: "should be able to
   send these still without phone"): the box that asked for the number before a lead could go (LSANUM, 12/23) is gone */
function put(l, ph){ var c = l.contact, o = c && typeof c === 'object', i = /^LI-/.test(String(l.id || '')); if (!i) l.phone = ph; if (i || o) l.contact = Object.assign({}, o ? c : {}, { phone: ph }); return l; }   /* a lead keeps its number in phone, an inbox item in contact */
function give(l, ph){ var id = s(l && l.inboxId) || (/^LEADIN-/.test(s(l && l.id)) ? 'LI-' + s(l.id).slice(7) : ''); return id ? api('POST', 'lsaphone=1', { leadId: id, phone: ph }) : Promise.resolve(null); }
/* 3. ⚙ Settings → 🧹 Remove automatic PM assignments */
var P = { rows: null, last: null, busy: false, msg: '' };
function render(box){
  if (!box) return;
  if (!isAdmin()) { box.innerHTML = '<div style="color:#64748b">Admins only.</div>'; return; }
  if (P.rows === null && !P.busy) { P.busy = true; box.innerHTML = '<div style="color:#64748b">Looking for leads automation gave to a PM…</div>';
    api('GET', 'pmclean=1').then(function(j){ P.busy = false; P.rows = j && j.ok ? arr(j.rows) : []; P.last = j && j.last; P.msg = j && j.ok ? '' : s(j && j.error) || 'Could not read the leads.'; render(box); }); return; }
  if (P.busy) return;
  var r = P.rows || [], u = P.last;
  box.innerHTML = '<div data-pmlsa-clean style="display:flex;flex-direction:column;gap:8px;font-size:13.5px">'
    + '<div>Only the office or an admin gives a lead to a PM (owner 12/18). These open leads got their PM from an automation (the old 5 PM default PM, a lead-role hold, the 48-hour rule) — nobody with the admin or office role assigned them, so the PM gets no texts for them. Apply takes the PM off: they go back to 🙋 Unclaimed for the office or an admin to assign. A PM\'s own leads and leads a person assigned are never on this list. Every change is logged and can be undone.</div>'
    + (r.length ? '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" class="gc-pmc-all" checked> All (' + r.length + ')</label><div style="max-height:360px;overflow:auto;border:1px solid #e2e8f0;border-radius:8px">'
      + r.map(function(x){ return '<label style="display:flex;gap:8px;padding:6px 8px;border-top:1px solid #f1f5f9;align-items:flex-start"><input type="checkbox" class="gc-pmc-row" data-k="' + esc(x.key) + '" checked><span>' + (x.where === 'inbox' ? '📥' : '📋') + ' <b>' + esc(x.title) + '</b>' + (x.code ? ' <span style="font:700 12px ui-monospace,Menlo,monospace;color:#334155">' + esc(x.code) + '</span>' : '') + ' — PM <b>' + esc(x.pm) + '</b><br><span style="color:#64748b;font-size:12.5px">' + esc(x.why) + '</span></span></label>'; }).join('') + '</div>'
      : '<div style="color:#166534">✓ No open lead has a PM that automation set.</div>')
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + (r.length ? '<button type="button" class="gc-pmc-apply" style="min-height:38px;padding:0 14px;border-radius:8px;border:1px solid #166534;background:#166534;color:#fff;font-weight:700;cursor:pointer">🧹 Remove these PMs</button>' : '')
    + (u && u.n ? '<button type="button" class="gc-pmc-undo" style="min-height:38px;padding:0 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer">↩ Undo the last run (' + u.n + ')</button>' : '')
    + '<button type="button" class="gc-pmc-again" style="min-height:38px;padding:0 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer">↻ Look again</button>'
    + '<span class="gc-pmc-msg" style="color:#475569">' + esc(P.msg) + '</span></div></div>';
  var q = function(c){ return box.querySelector(c); }, qa = function(c){ return Array.prototype.slice.call(box.querySelectorAll(c)); };
  var all = q('.gc-pmc-all'); if (all) all.onchange = function(){ qa('.gc-pmc-row').forEach(function(c){ c.checked = all.checked; }); };
  var again = function(m){ P.rows = null; P.msg = m || ''; render(box); };
  var ap = q('.gc-pmc-apply'); if (ap) ap.onclick = function(){ var ks = qa('.gc-pmc-row').filter(function(c){ return c.checked; }).map(function(c){ return c.getAttribute('data-k'); }); if (!ks.length) { q('.gc-pmc-msg').textContent = 'Tick at least one.'; return; }
    ap.disabled = true; q('.gc-pmc-msg').textContent = 'Saving…'; api('POST', 'pmclean=1', { op: 'apply', keys: ks }).then(function(j){ again(j && j.ok ? '✓ Took the PM off ' + (j.done || 0) + ' lead' + (j.done === 1 ? '' : 's') + ' — back in 🙋 Unclaimed.' : s(j && j.error) || 'Could not save — try again.'); }); };
  var un = q('.gc-pmc-undo'); if (un) un.onclick = function(){ un.disabled = true; api('POST', 'pmclean=1', { op: 'undo' }).then(function(j){ again(j && j.ok ? '↩ Put back ' + (j.undone || 0) + '.' : s(j && j.error) || 'Could not undo.'); }); };
  var ag = q('.gc-pmc-again'); if (ag) ag.onclick = function(){ again(''); };
}
var SEC = { id: 'pmlsa', after: 'leadname', ic: '🧹', t: 'Remove automatic PM assignments', d: 'Open leads an automation gave to a PM → back to 🙋 Unclaimed (admins only; preview, apply, undo)', render: render,
  count: function(){ return P.rows && P.rows.length ? P.rows.length + ' to check' : ''; } };
W._gcPmlsa = { give: give, put: put, stamp: stamp, chip: chip, by: by, phoneBox: phoneBox, section: SEC, render: render, _state: P };
(function(){ var tries = 0; function add(){ if (typeof W._gcAdmAddSection !== 'function') return false; W._gcAdmAddSection(SEC); return true; } if (!add()) { var iv = setInterval(function(){ if (add() || ++tries > 120) clearInterval(iv); }, 500); } })();
})();
