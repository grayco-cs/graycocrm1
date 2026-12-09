#!/usr/bin/env python3
"""patch PHONESAVE — a staff phone is saved in ONE place and every reader sees it (owner 12/9: "It also keeps saying people dont
have Phone numbers like it's not saving or something").

  python3 tools/patch_PHONESAVE.py [repo-dir]

Root cause: a staff cell had two homes. The 📱 Text alerts card, the 🔔 Notifications "📱 Cell for texts" box (on each employee
profile and in GrayCo Field → ⚙ Settings) saved the number ONLY into the text-alerts settings (gc_lead_inbox_kv "gc_sms_alerts",
people[email].phone). Every other reader — My Profile, the job sheets / portal PM number, flyers, the call order, the data check,
the assignment panel, the "has no cell" notes — reads the people list (gc_kv "users", field `phone`), which never got it. On top
of that a phone typed in My Profile / ✏️ EDIT carried no stamp, so a pull of an older cloud copy (whole record, "ties keep the
cloud's") could put the empty number back before the save went up.

What this changes:
  • server (_lib/smsalert.js): a cell saved on the 📱 card or the 🔔 box is written to the person's record in "users" too
    (phone + phoneAt + updatedAt, piece by piece for a chunked list, compare-and-set); texts.js copies a number that is only
    in the alerts settings onto the CRM record when a person / an owner / the office opens it (by role, never by name);
    staffList reads `phone` first.
  • page: My Profile and ⚙ Admin → ✏️ EDIT stamp phoneAt / updatedAt when the phone changes; the people-list merge keeps the
    number with the newest phoneAt (an empty one never wins without a newer stamp); a 🔔 / 📱 cell save updates the
    people list on this page at once; the "no phone" messages say where to add it, and the signed-in person's own missing
    number gets a one-tap inline field (no popups). Only owners / the office change someone else's number (role).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_PHONESAVE__'
P_HTML = os.path.join(ROOT, 'index.html')
P_SA = os.path.join(ROOT, 'netlify/functions/_lib/smsalert.js')
P_TX = os.path.join(ROOT, 'netlify/functions/texts.js')

html = open(P_HTML, encoding='utf-8').read()
sa = open(P_SA, encoding='utf-8').read()
tx = open(P_TX, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)
assert 'PHONESAVE' not in sa and 'PHONESAVE' not in tx, 'half patched: smsalert.js / texts.js already have PHONESAVE'


def rep(text, old, new, what):
    n = text.count(old)
    assert n == 1, (what, n)
    return text.replace(old, new)


# ───────────────────────────── server: _lib/smsalert.js ─────────────────────────────
sa = rep(sa, """  people: async () => {   /* the CRM's people list + gc_staff (role) */""",
"""  /* PHONESAVE: the person's CRM record (gc_kv "users", field `phone`) — the ONE place a staff phone lives; every reader reads it */
  usersPhone: async (email, ph, by) => {
    const T = require('./terminate.js')._t, at = new Date(_D.now()).toISOString(), v = ph ? tidy(ph) : '';
    return T.updateRecs('users', r => { if (low(r.email) !== email || r.deleted === true) return null; if (phone10(r.phone) === ph && s(r.phoneAt)) return { info: 'same' };
      return { rec: Object.assign({}, r, { phone: v, phoneAt: at, updatedAt: at }), info: 'set' }; });
  },
  people: async () => {   /* the CRM's people list + gc_staff (role) */""", 'smsalert _D.people')

sa = rep(sa, """    by[e] = { email: e, name: s(u.name) || e, phone: phone10(u.cell || u.mobile || u.phone || u.cellPhone), admin: /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner', u };""",
"""    const ph0 = phone10(u.phone || u.cell || u.mobile || u.cellPhone), prev = by[e];   /* PHONESAVE: \u0060phone\u0060 (what every editor writes) first; two records of one e-mail (a built-in "Office" default beside the real one) — the one WITH a number counts */
    by[e] = { email: e, name: s(u.name) || e, phone: (ph0.length === 10 || !prev) ? ph0 : prev.phone, admin: /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner' || !!(prev && prev.admin), u };""",
    'smsalert staffList phone')

sa = rep(sa, """  const set = await load();
  return { ok: true, row, eff: effOf(set, x), stale };""",
"""  if (phone10(p0.phone).length === 10 && phone10(p0.phone) !== x.phone) { try { await usersPhone(email, p0.phone, who.email); } catch (e) {} }   /* PHONESAVE: the CRM record too */
  const set = await load();
  return { ok: true, row, eff: effOf(set, x), stale };""", 'smsalert savePerson')

sa = rep(sa, """    outSet = { people, by: low(by), at, mm: obj(v).mm ? mmCfg(obj(v).mm) : mmCfg(base.mm) }; return outSet;   /* LSAMM */
  });
  return outSet;
}""",
"""    outSet = { people, by: low(by), at, mm: obj(v).mm ? mmCfg(obj(v).mm) : mmCfg(base.mm) }; return outSet;   /* LSAMM */
  });
  /* PHONESAVE: a cell typed on the 📱 card is the person's CRM phone too (an empty box = "follow the CRM record": never a clear) */
  for (const e of Object.keys(set.people)) {
    if (e === ROLE_MIT) continue; const ph = phone10(obj(obj(obj(v).people)[e]).phone), x = list.find(y => y.email === e);
    if (ph.length === 10 && x && x.phone !== ph) { try { await usersPhone(e, ph, by); } catch (er) {} }
  }
  return outSet;
}
/* PHONESAVE: write one person's phone onto their CRM record (gc_kv "users") → { ok, changed } */
async function usersPhone(email, ph, by){ email = low(email); ph = phone10(ph); if (!staffEmail(email) || (ph && ph.length !== 10)) return { ok: false }; return _D.usersPhone(email, ph, low(by)); }""",
    'smsalert save')

sa = rep(sa, """module.exports.staffDirect = staffDirect;""",
"""module.exports.staffDirect = staffDirect;
module.exports.usersPhone = usersPhone;   /* PHONESAVE */""", 'smsalert exports')

# ───────────────────────────── server: texts.js ─────────────────────────────
tx = rep(tx, """      const v = await SA.personView(target); if (!v) return J(404, { ok: false, error: 'Not an active staff member.' }, C);""",
"""      let v = await SA.personView(target); if (!v) return J(404, { ok: false, error: 'Not an active staff member.' }, C);
      /* PHONESAVE: a cell that is only in the alerts settings goes onto the CRM record (the person, an owner or the office — by role) */
      if (v.cell && v.cell.alerts && !v.cell.crm && (self || boss)) { try { await SA.usersPhone(target, v.cell.alerts, who.email); v = (await SA.personView(target)) || v; } catch (e) {} }""",
    'texts nprefs view')

tx = rep(tx, """        const pp = await SA._D.people(), staff = SA.staffList(pp), set = await SA.load();""",
"""        let pp = await SA._D.people(), staff = SA.staffList(pp); const set = await SA.load();
        /* PHONESAVE: cells saved here before (alerts settings only) are copied onto the CRM records once (owners / the office) */
        { let healed = 0; for (const x of staff) { const ph = String((set.people[x.email] || {}).phone || '').replace(/\\D/g, '').slice(-10); if (!x.phone && ph.length === 10) { try { const r = await SA.usersPhone(x.email, ph, who.email); if (r && r.changed) healed++; } catch (e) {} } }
          if (healed) { pp = await SA._D.people(); staff = SA.staffList(pp); } }""",
    'texts alerts GET')

# ───────────────────────────── page: index.html ─────────────────────────────
# 1. My Profile → ✏️ Edit My Info → Save: the phone change is stamped (phoneAt / updatedAt)
html = rep(html, 'E=()=>{Ya(N=>N.map(Ee=>Ee.id===g.id?{...Ee,...y}:Ee)),r(N=>({...N,...y})),Q(!1),se("Profile updated")}',
    'E=()=>{const _ps=(window._gcPhoneStamp&&window._gcPhoneStamp(g,y))||{};/* PHONESAVE */Ya(N=>N.map(Ee=>Ee.id===g.id?{...Ee,...y,..._ps}:Ee)),r(N=>({...N,...y,..._ps})),Q(!1),se("Profile updated");try{_ps.phoneAt&&window._gcPhoneSave&&window._gcPhoneSave.local(g.email,y.phone)}catch(_pe){}/* PHONESAVE: every record of this e-mail */}',
    'My Profile save')
# 2. ⚙ Admin → 👤 Employees → EDIT → Save
html = rep(html, 'Ya(j=>j.map(kt=>kt.id===W.id?{...kt,...Ne}:kt))',
    'Ya(j=>j.map(kt=>kt.id===W.id?{...kt,...Ne,...((window._gcPhoneStamp&&window._gcPhoneStamp(kt,Ne))||{})/* PHONESAVE */}:kt))',
    'Employees EDIT save')
# 3. 🔔 Notifications: a saved cell is the people list's phone on this page at once; the warning says where
html = rep(html, """      draw(box, r, opts); msg(k || 'save', '✓ Saved');""",
"""      draw(box, r, opts); msg(k || 'save', '✓ Saved');
      try { if (patch && patch.phone && W._gcPhoneSave) W._gcPhoneSave.local(o.email, patch.phone); } catch (e) {}   /* PHONESAVE: the CRM record on this page too */""",
    'NOTIFYPROF send')
html = rep(html, """    + (cell.effective ? '' : '<div class="gcnp-warn">⚠ ' + esc(o.name) + ' has no cell number — add it here to text them (lead texts cannot reach them until then).</div>');""",
"""    + (cell.effective ? '' : '<div class="gcnp-warn">⚠ ' + (o.self ? 'You have no cell number on file — type it in the 📱 box above and press Save cell (it is saved on your CRM record too).' : esc(o.name) + ' has no cell number — type it in the 📱 box above and press Save cell (it is saved on their CRM record too; lead texts cannot reach them until then).') + '</div>');   /* PHONESAVE: where */""",
    'NOTIFYPROF warn')
html = rep(html, """    t.textContent = '📵 ' + who + ' has no cell number — add it in their profile to text them (⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications).';
    t.onclick = function(){ try { t.remove(); } catch (e) {} };""",
"""    var PS = W._gcPhoneSave, em = PS ? PS.emailOf(who) : '', mine = !!(PS && em && em === PS.me());   /* PHONESAVE: where to add it; my own → the field right here */
    if (mine) t.innerHTML = '📵 You have no cell number on file — add it here: ' + PS.field(em);
    else t.textContent = '📵 ' + who + ' has no cell number — ' + (PS ? PS.where(em) : 'add it in their profile (⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications)') + ' to text them.';
    t.onclick = function(ev){ if (ev && ev.target && ev.target.closest && ev.target.closest('.gcps')) return; try { t.remove(); } catch (e) {} };""",
    'NOTIFYPROF noCellNote')
html = rep(html, """D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 12000);""",
    """D.body.appendChild(t); ST.call(W, function(){ try { if (!t.querySelector('.gcps input:focus')) t.remove(); } catch (e) {} }, mine ? 45000 : 12000);""",
    'NOTIFYPROF noCellNote timer')
# 4. 📱 Text alerts card: a saved cell is the people list's phone on this page; the NOCELL flags say where
html = rep(html, """        if (r && r.ok) { if (DATA) DATA.settings = r.settings; try { snap(); } catch (e) {} toast('✅ Text alerts saved.'); }""",
"""        if (r && r.ok) { if (DATA) DATA.settings = r.settings; try { snap(); } catch (e) {} toast('✅ Text alerts saved.');
          try { if (W._gcPhoneSave) Object.keys(v.people).forEach(function(e){ if (v.people[e] && v.people[e].phone) W._gcPhoneSave.local(e, v.people[e].phone); }); } catch (e) {} }   /* PHONESAVE */""",
    'SMSALERT card save')
html = rep(html, """flag.textContent = '⚠ no cell — gets no texts';""",
    """flag.textContent = '⚠ no cell — type it in the Cell box on this row, then Save (gets no texts until then)';   /* PHONESAVE: where */""",
    'NOCELL row flag')
html = rep(html, """'. Add their cell or they get no texts.'""",
    """'. Type their cell in the Cell box on their row and press Save (it is saved on their CRM record too) — or they get no texts.'""",
    'NOCELL summary')
# 5. GrayCo Field → ⚙ Settings → 👤 My profile: my own missing number → the inline field
html = rep(html, """'<div><b>' + esc(u.name || lsGet('grayco_user') || '') + '</b><div class="gcfp-mut">' + esc(u.phone || u.cell || 'No phone on file') + ' · ' + esc(me || u.email || '') + '</div></div></div>'""",
"""'<div><b>' + esc(u.name || lsGet('grayco_user') || '') + '</b><div class="gcfp-mut">' + ((W._gcStaffPhone ? W._gcStaffPhone(u) : (u.phone || u.cell)) ? esc(W._gcStaffPhone ? W._gcStaffPhone(u) : (u.phone || u.cell)) : 'No phone on file') + ' · ' + esc(me || u.email || '') + '</div></div></div>'
      + ((W._gcStaffPhone && !W._gcStaffPhone(u) && W._gcPhoneSave) ? '<div class="gcfp-mut" data-gcps-where="me">Add your cell — it goes on your jobs, flyers and texts: ' + W._gcPhoneSave.field(me || u.email) + '</div>' : '')   /* PHONESAVE */""",
    'Field settings profile')
html = rep(html, """' <span class="gcfp-mut">— add your cell in My profile first</span>'""",
    """(' <span class="gcfp-mut">— add your cell first:</span> ' + (W._gcPhoneSave ? W._gcPhoneSave.field(me) : ''))""",
    'Field notif fallback')
html = rep(html, """toast('Add your cell in My profile first.')""", """toast('Add your cell in the box above first (one tap: Save).')""", 'Field notif toast')
# 6. flyers: my own missing number → the inline field
html = rep(html, """<div class="gmt-muted" data-fly="nophone">⚠️ Add your cell in My Profile so it prints on your flyers — the office line prints until then.</div>""",
    """<div class="gmt-muted" data-fly="nophone">⚠️ Add your cell so it prints on your flyers — the office line prints until then. ' + (W._gcPhoneSave ? W._gcPhoneSave.field(W._gcPhoneSave.me()) : '') + '</div>""",
    'flyer note')
html = rep(html, """function phoneOf(u){ return u ? s(u.cell || u.mobile || u.phone || u.phoneNumber) : ''; }""",
    """function phoneOf(u){ return u ? s(u.phone || u.cell || u.mobile || u.phoneNumber) : ''; }   /* PHONESAVE: `phone` first (what every editor writes) */""",
    'flyer phoneOf')
# 7. other "no phone / no cell" notes: where to add it
html = rep(html, """(ST8.senior.phone ? ' · ' + esc(ST8.senior.phone) : ' · <span style="color:#b45309">no phone on file</span>')""",
    """(ST8.senior.phone ? ' · ' + esc(ST8.senior.phone) : ' · <span style="color:#b45309">no phone on file — ' + esc(window._gcPhoneSave ? window._gcPhoneSave.where(window._gcPhoneSave.emailOf(ST8.senior.name)) : 'add it in ⚙ Admin → 👤 Employees') + '</span>')""",
    'senior PM no phone')
html = rep(html, """(x.phone ? ' · ' + esc(tidy(x.phone)) : ' · <span style="color:#b45309">no cell on file</span>')""",
    """(x.phone ? ' · ' + esc(tidy(x.phone)) : ' · <span style="color:#b45309">no cell on file — ' + esc(window._gcPhoneSave ? window._gcPhoneSave.where(x.email) : 'add it in ⚙ Admin → 👤 Employees') + '</span>')""",
    'mitigation holder no cell')
html = rep(html, """' — no cell on his CRM record: he sees it in the CRM'""",
    """' — no cell on his CRM record: he sees it in the CRM (' + (window._gcPhoneSave ? window._gcPhoneSave.where(T[0].email) : 'add it in ⚙ Admin → 👤 Employees') + ')'""",
    'MM no cell (marketing)')
html = rep(html, """'no cell on his CRM record — sent by e-mail.'""",
    """'no cell on his CRM record — sent by e-mail (add it: ⚙ Admin → 👤 Employees → ✏️ EDIT → Phone).'""",
    'MM no cell (alerts card)')
html = rep(html, """'No cell on file — they see it in the CRM / their e-mail'""",
    """'No cell on file — they see it in the CRM / their e-mail (add it: ⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications → 📱 Cell for texts)'""",
    'approvals PM pick title')
html = rep(html, """'No cell on file — they get the e-mail and see it in the CRM'""",
    """'No cell on file — they get the e-mail and see it in the CRM (add it: ⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications → 📱 Cell for texts)'""",
    'approvals PM2 pick title')

PART = r"""
<script id="gc-patch-phonesave">
/* __GC_PATCH_PHONESAVE__ — ONE home for a staff phone (owner 12/9: "It also keeps saying people dont have Phone numbers like it's
   not saving or something").
     • The number lives on the person's record in the people list (gc_kv "users", field `phone`). The 📱 Text alerts card and the
       🔔 "📱 Cell for texts" box save it there too (server: _lib/smsalert.js usersPhone; on this page: _gcPhoneSave.local).
     • A phone change carries phoneAt (+ updatedAt). Merging two copies of the people list keeps the number with the newest
       phoneAt; an empty number never replaces one without a newer phoneAt (a stale copy on another computer cannot blank it).
     • "No phone" notes say where to add it. The signed-in person's own missing number: a one-tap field right there (Save or
       Enter — never on blur alone, no popups). Someone else's: owners / the office (by role, never by name) — the others are
       told to ask the office.
   API: window._gcStaffPhone(user) → "(xxx) xxx-xxxx" | '' · window._gcPhoneStamp(prev, next) · window._gcPhoneSave */
(function(){
'use strict';
if (window.__GC_PATCH_PHONESAVE__) return; window.__GC_PATCH_PHONESAVE__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var FN = '/.netlify/functions/texts?nprefs=1';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function nowIso(){ return new Date().toISOString(); }
function users(){ return arr(W._crm && W._crm.users); }
function me(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.email) return low(W.__GC_AUTH__.email()); } catch (e) {} try { return low(W._gcMeNow && W._gcMeNow.email); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ try { return W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
/* owners / the office change other people's numbers — by role (the company sign-in), never by name */
function boss(){ if (isAdmin()) return true; try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/i.test(role()); }
function phone(u){ if (!u || typeof u !== 'object') return ''; var l = [u.phone, u.cell, u.mobile, u.cellPhone]; for (var i = 0; i < l.length; i++) { var d = d10(l[i]); if (d.length === 10) return d; } return ''; }
/* the number for a person: their record's; two records of one e-mail (a built-in default beside the real one) — the one that has it */
W._gcStaffPhone = function(u){
  var d = phone(u); if (d) return tidy(d);
  var e = low(u && u.email); if (!e) return '';
  var o = users().filter(function(x){ return x && x !== u && low(x.email) === e && x.active !== false && phone(x); })[0];
  return o ? tidy(phone(o)) : '';
};
function emailOf(who){ who = low(who); if (!who) return ''; if (who.indexOf('@') > 0) return who; var u = users().filter(function(x){ return x && low(x.name) === who && x.active !== false; })[0]; return u ? low(u.email) : ''; }

/* a phone edit: stamp it (phoneAt + updatedAt) so no older copy of the list can put the old number back */
W._gcPhoneStamp = function(prev, next){
  try { if (!next || typeof next !== 'object' || !('phone' in next)) return null; if (d10(prev && prev.phone) === d10(next.phone)) return null;
    var t = nowIso(); return { phoneAt: t, updatedAt: t }; } catch (e) { return null; }
};

/* the merge rule for two copies of one person: the number with the newest phoneAt; without stamps, a number beats none */
function pickPhone(copies){
  var best = null;
  copies.forEach(function(c){
    if (!c || typeof c !== 'object') return;
    if (!best) { best = c; return; }
    var a = s(c.phoneAt), b = s(best.phoneAt);
    if (a > b) best = c;
    else if (a === b && !phone(best) && phone(c)) best = c;
  });
  return best;
}
function guardUsers(out, a, b){
  if (!Array.isArray(out)) return out;
  var A = {}, B = {};
  arr(a).forEach(function(r){ if (r && r.id != null) A[String(r.id)] = r; });
  arr(b).forEach(function(r){ if (r && r.id != null) B[String(r.id)] = r; });
  var ch = false;
  var res = out.map(function(r){
    if (!r || typeof r !== 'object' || r.id == null) return r;
    var id = String(r.id), w = pickPhone([A[id], B[id]]) || r;   /* the copies themselves: a merged record can carry one copy's stamp and the other's number */
    if (!w) return r;
    /* a copy (the cloud's) without the kept number that is as new as the one kept: unless the kept one is stamped newer,
       every push filter ("the newer copy wins", "an unedited record goes up as the cloud has it") sends the cloud's back */
    var lag = s(w.phoneAt) && [A[id], B[id]].some(function(c){ return c && c !== r && d10(c.phone) !== d10(w.phone) && s(c.updatedAt) >= s(r.updatedAt); });
    if (!lag && (w === r || (d10(w.phone) === d10(r.phone) && s(w.phoneAt) <= s(r.phoneAt)))) return r;
    if (!lag && d10(w.phone) === d10(r.phone) && !s(w.phoneAt)) return r;
    /* the kept number is newer than the copy it came back into: stamped now, so this computer sends it up again (the cloud's
       copy without it is not left there) */
    ch = true; var o = Object.assign({}, r, { phone: w.phone == null ? '' : w.phone }); if (s(w.phoneAt)) o.phoneAt = w.phoneAt;
    var t = nowIso(); if (s(o.updatedAt) < t) o.updatedAt = t; return o;
  });
  if (ch) resendSoon();
  return ch ? res : out;
}
W._gcPhoneGuard = guardUsers;
/* a number was kept over a copy without it: this computer sends the list again (once, a moment later — after the merge is in) */
var resendT = null;
function resendSoon(){
  if (resendT) return;
  resendT = ST.call(W, function(){ resendT = null; try { if (typeof W._gcSyncDirty === 'function') { W.__gcPhoneResent = (W.__gcPhoneResent || 0) + 1; W._gcSyncDirty('users'); } } catch (e) {} }, 2500);
}
/* after a pull: the cloud's copy lacks a number this computer has (stamped, not older) → this computer sends the list again */
function cloudCheck(v){
  var L = v; if (typeof L === 'string') { try { L = JSON.parse(L); } catch (e) { return; } } if (!Array.isArray(L)) return;
  var C = {}; L.forEach(function(r){ if (r && r.id != null) C[String(r.id)] = r; });
  ST.call(W, function(){
    var lacks = function(u){
      if (!u || u.id == null) return false; var d = d10(u.phone); if (d.length !== 10 || !s(u.phoneAt)) return false;
      var c = C[String(u.id)]; return !!c && d10(c.phone) !== d && s(c.phoneAt) <= s(u.phoneAt);
    };
    W.__gcPhoneChecks = (W.__gcPhoneChecks || 0) + 1;
    if (!users().some(lacks)) { srvAt = {}; return; }   /* the cloud has every number: a later loss is put back at once */
    W.__gcPhoneBumped = (W.__gcPhoneBumped || 0) + 1;
    /* the list this computer has may be exactly the one it last sent (and "a save the cloud already holds is not sent again"):
       the record is stamped now, so the list really goes up again and "the newer copy wins" keeps it there */
    var t = nowIso(), f = function(list){ return arr(list).map(function(u){ return lacks(u) && s(u.updatedAt) < t ? Object.assign({}, u, { updatedAt: t }) : u; }); };
    try { if (typeof W._setUsers === 'function') W._setUsers(function(p){ return f(p); }); } catch (e) {}
    try { if (W._crm) W._crm.users = f(W._crm.users); } catch (e) {}
    resendSoon();
    /* GrayCo Field on a phone sends only what a person changed (the field guard holds the rest): there the server puts the
       number back on the CRM record (the viewer's own; owners / the office: anyone's) */
    try {
      var fg = W.__gcFG;
      if (fg && typeof fg.isHeld === 'function' && fg.isHeld('users')) users().filter(lacks).forEach(function(u){ var em = low(u.email); if (em && (em === me() || boss())) serverOnce(em, u.phone); });
    } catch (e) {}
  }, 500);
}
var srvAt = {};
function serverOnce(email, ph){
  var k = email + '|' + d10(ph); if (srvAt[k] && Date.now() - srvAt[k] < 20000) return; srvAt[k] = Date.now();
  W.__gcPhoneServer = (W.__gcPhoneServer || 0) + 1;
  try { W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, patch: { phone: d10(ph) } }) }).catch(function(){}); } catch (e) {}
}
/* before a push: "a record nobody changed here goes up as the cloud has it" (_gcxCloudWins) — never with an older / missing
   number when this computer has the newer one */
(function wrapCloudWins(){
  var f = W._gcxCloudWins; if (typeof f !== 'function' || f.__gcPhoneSave) return;
  var w = function(base, arr){
    var out = f.apply(this, arguments);
    if (String(base) !== 'users' || out === arr || !Array.isArray(out) || !Array.isArray(arr) || out.length !== arr.length) return out;
    try {
      /* the record this computer has goes up as it is (the same object: not counted as "taken out") when its number wins */
      var same = true, res = out.map(function(c, q){ var m = arr[q]; if (c !== m && m && c && pickPhone([c, m]) === m && (d10(m.phone) !== d10(c.phone) || s(m.phoneAt) > s(c.phoneAt))) return m; if (c !== m) same = false; return c; });
      return same ? arr : res;
    } catch (e) { return out; }
  };
  w.__gcPhoneSave = true; W._gcxCloudWins = w;
})();
(function wrapSeen(){
  var f = W._gcCloudSeen;
  var w = function(k, v){ var r; if (typeof f === 'function') r = f.apply(this, arguments); if (k === 'users') { try { cloudCheck(v); } catch (e) {} } return r; };
  w.__gcPhoneSave = true; W._gcCloudSeen = w;
})();
(function wrapMerge(){
  var f = W._gcxFieldMerge;
  var w = function(key, out, a, b){ var r = typeof f === 'function' ? f.apply(this, arguments) : out; if (String(key) === 'users') { try { r = guardUsers(r, a, b); } catch (e) {} } return r; };
  w.__gcPhoneSave = true; W._gcxFieldMerge = w;
})();

/* this page's people list: the number on the person's record (the app's own setter → saved and synced like any edit) */
function local(email, ph){
  email = low(email); var d = d10(ph); if (!email || d.length !== 10) return false;
  var t = nowIso(), hit = false;
  var f = function(list){ return arr(list).map(function(u){ if (u && low(u.email) === email && (d10(u.phone) !== d || !s(u.phoneAt))) { hit = true; return Object.assign({}, u, { phone: tidy(d), phoneAt: t, updatedAt: t }); } return u; }); };
  var next = f(users()); if (!hit) return false;
  try { if (typeof W._setUsers === 'function') W._setUsers(function(p){ return f(p); }); else if (W._crm) W._crm.users = next; } catch (e) {}
  try { if (W._crm) W._crm.users = next; } catch (e) {}
  try { if (W._gcMeNow && low(W._gcMeNow.email) === email && typeof W._gcSetMeUser === 'function') W._gcSetMeUser(function(m){ return Object.assign({}, m, { phone: tidy(d), phoneAt: t, updatedAt: t }); }); } catch (e) {}
  return true;
}
/* save a number: the record on this page at once + the server (CRM record and the text-alerts row) */
function save(email, ph){
  email = low(email); var d = d10(ph);
  if (!email) return Promise.resolve({ ok: false, error: 'Nobody to save it for.' });
  if (d.length !== 10) return Promise.resolve({ ok: false, error: 'Type a 10-digit cell number.' });
  if (email !== me() && !boss()) return Promise.resolve({ ok: false, error: 'Only an owner or the office can change someone else’s number — ask the office.' });
  var lo = local(email, d);
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, patch: { phone: d } }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { ok: !!(r.ok && j && j.ok) || lo, server: !!(r.ok && j && j.ok), local: lo, error: s(j && j.error) }; }); },
      function(){ return { ok: lo, server: false, local: lo, error: lo ? '' : 'No signal — try again.' }; });
}
/* where to add a missing number (said in the note) */
function where(email){
  email = low(email);
  if (email && email === me()) return 'add your cell in ⚙ Settings → 👤 My profile (or My Profile → ✏️ Edit My Info → Phone)';
  if (boss()) return 'add it in ⚙ Admin → 👤 Employees → 👁 Profile → 🔔 Notifications → 📱 Cell for texts (or ✏️ EDIT → Phone)';
  return 'ask the office to add it (⚙ Admin → 👤 Employees)';
}
function css(){
  if (D.getElementById('gcps-css')) return;
  var st = D.createElement('style'); st.id = 'gcps-css';
  st.textContent = '.gcps{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0;max-width:100%}'
    + '.gcps input{width:150px;max-width:100%;padding:7px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:16px;color:#1f2937;background:#fff}'
    + '.gcps button{border:0;border-radius:8px;padding:8px 14px;font-weight:800;font-size:14px;cursor:pointer;background:#16a34a;color:#fff;touch-action:manipulation}'
    + '.gcps [data-gcps-msg]{font-size:12px;color:#15803d}.gcps [data-gcps-msg].bad{color:#b91c1c}';
  (D.head || D.documentElement).appendChild(st);
}
/* the one-tap field — only for the signed-in person's own number */
function field(email){
  email = low(email); if (!email || email !== me()) return '';
  css();
  return '<span class="gcps" data-gcps="' + esc(email) + '"><input type="tel" inputmode="tel" autocomplete="tel" data-gcps-in placeholder="Your cell (10 digits)" aria-label="Your cell number">'
    + '<button type="button" data-gcps-go>Save</button><span data-gcps-msg role="status"></span></span>';
}
function go(wrap){
  if (!wrap || wrap.__busy) return;
  var inp = wrap.querySelector('[data-gcps-in]'), msg = wrap.querySelector('[data-gcps-msg]'), btn = wrap.querySelector('[data-gcps-go]');
  var say = function(t, bad){ if (msg) { msg.textContent = t; msg.className = bad ? 'bad' : ''; } };
  var d = d10(inp && inp.value); if (d.length !== 10) { say('Type a 10-digit cell number.', true); return; }
  wrap.__busy = true; if (btn) btn.disabled = true; say('Saving…');
  save(wrap.getAttribute('data-gcps'), d).then(function(r){
    wrap.__busy = false; if (btn) btn.disabled = false;
    if (r && r.ok) { say('✓ Saved — ' + tidy(d) + (r.server ? '' : ' (on this phone; it goes up when there is signal)')); wrap.setAttribute('data-gcps-saved', d); if (inp) inp.value = tidy(d); }
    else say('Not saved: ' + s(r && r.error), true);
  });
}
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-gcps-go]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); go(b.closest('.gcps')); }, true);
D.addEventListener('keydown', function(ev){ if (ev.key !== 'Enter') return; var i = ev.target && ev.target.closest && ev.target.closest('.gcps [data-gcps-in]'); if (!i) return; ev.preventDefault(); go(i.closest('.gcps')); }, true);

W._gcPhoneSave = { save: save, local: local, field: field, where: where, me: me, boss: boss, emailOf: emailOf, guard: guardUsers, phone: W._gcStaffPhone, version: 'PHONESAVE-1' };
try { console.log('[GC] 📞 Staff phones: one home (the people list), stamped, kept through merges (patch PHONESAVE)'); } catch (e) {}
})();
</script>
"""
assert MARK in PART and MARK not in html
html = html.rstrip('\n') + '\n' + PART.strip('\n') + '\n'

open(P_SA, 'w', encoding='utf-8').write(sa)
open(P_TX, 'w', encoding='utf-8').write(tx)
open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched: index.html, netlify/functions/_lib/smsalert.js, netlify/functions/texts.js')
