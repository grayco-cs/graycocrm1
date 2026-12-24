#!/usr/bin/env python3
"""patch NEWPERSON (owner 12/24: "I need to make sure I can add new pms soon"). ⚙ Admin → + Add Employee made a person who could not sign
in: the same name, e-mail and role had to be typed a second time in 💎 → Team access. Now the button opens the one form that does it all
(🧩 Team & positions → ➕ Add a person, in a sheet over any screen, computer or phone: name, cell, e-mail, position, start date → on the list AND their sign-in), with what a
new person gets beside it. The old form is one tap away ("Pay record only, no sign-in") and still opens by itself when the server
cannot be asked. The answer has 📋 Copy the sign-in and what to do next.
  💎 → Team access (on a phone the only way there is) had the other half: a sign-in and no Employees record. Its "Add a person" is the same
one form now; "Sign-in only" keeps the short one.
  Typed in once already, in either place: on the Employees list with that e-mail → the same record (pay and everything kept) + the sign-in;
on the list with another e-mail → asked "same person?" (never two records); a sign-in but not on the list → put on the list, the sign-in
stays as it is. Somebody who was let go and comes back is a current person again.
  ✏️ EDIT → another role also changes what they can open (it stayed at the old role's screens). Offboarding says when the sign-in still works.
Changes index.html and the same words in tools/patch_POSTEAM.py and patch_OFFICEFIX.py. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
R = [
 # the button (the page's own team list): only in index.html
 ('onClick:()=>{F({id:"NEW"}),$e(Re),Oe("info")},children:"+ Add Employee"',
  'onClick:()=>{const _go=()=>{F({id:"NEW"}),$e(Re),Oe("info")};window._gcNewPerson?window._gcNewPerson(_go):_go()}/* patch NEWPERSON */,children:"+ Add Employee"'),
 # the words: nothing is sent, the password shows here
 ("'➕ Add and send the sign-in'", "'+ Add them and make the sign-in'"),
 ("Pay amounts stay in Payroll.</div></div>';\n",
  "Pay amounts stay in Payroll.</div>'\n    + (OLDADD ? '<div style=\"margin-top:8px\"><button type=\"button\" class=\"gpt-b g\" data-a=\"payonly\">' + esc(OLDADD.lbl || 'Pay record only, no sign-in') + '</button></div>' : '') + '</div>';   /* patch NEWPERSON */\n"),
 ("temporary password (shown once — give it to them in person or by phone):</div><div class=\"pw\" data-pw>' + esc(R.tempPassword) + '</div><div class=\"n\">At the first sign-in they choose their own password.</div>'",
  "temporary password (shown once — give it to them in person or by phone):</div><div class=\"pw\" data-pw>' + esc(R.tempPassword) + '</div> <button type=\"button\" class=\"gpt-b g\" data-a=\"copysign\">📋 Copy the sign-in</button><div class=\"n\">At the first sign-in they choose their own password. Next: give them a lead (Leads → 👤 Assign) or put them on a job (the job → 👥 Job team). They see only what is theirs.</div>'"),
 ("  if (a === 'again') { S.result = null;",
  """  if (a === 'payonly') { var og = OLDADD; OLDADD = null; sheetX(); if (og) og(); try { var top = D.querySelector('main'); if (top) top.scrollTop = 0; W.scrollTo(0, 0); } catch (e2) {} return; }   /* patch NEWPERSON */
  if (a === 'copysign' && S.result) { var RS = S.result, tx = 'GrayCo CRM: https://crm.grayco-cs.com\\nE-mail: ' + s(RS.email) + '\\nFirst password: ' + s(RS.tempPassword) + '\\nYou choose your own password when you sign in.';
    var done = function(){ b.textContent = '✓ Copied'; }; try { W.navigator.clipboard.writeText(tx).then(done, function(){ b.textContent = 'Press and hold the password to copy it'; }); } catch (e3) { b.textContent = 'Press and hold the password to copy it'; } return; }
  if (a === 'again') { S.result = null;"""),
 ("  if (a === 'add') {\n    var F = S.form;",
  """  if (a === 'twin') { var tw = b.getAttribute('data-id'); S.twin = null; S.twinOk = tw || 'other'; var ab = S.box.querySelector('[data-a="add"]'); if (ab) { paint(); ab = S.box.querySelector('[data-a="add"]'); if (ab) ab.click(); } return; }   /* patch NEWPERSON */
  if (a === 'add') {
    var F = S.form;"""),
 ("    S.sending = true; S.err = ''; paint();\n    api('', { action: 'add-person',",
  """    if (!S.twinOk) { S.twin = sameName(F); if (S.twin) { S.err = ''; paint(); return; } }   /* patch NEWPERSON: typed in before with another e-mail */
    var recId = S.twinOk && S.twinOk !== 'other' ? S.twinOk : ''; S.twinOk = '';
    S.sending = true; S.err = ''; paint();
    api('', { action: 'add-person',"""),
 ("extras: { add: F.extras } }).then(function(j){\n",
  """extras: { add: F.extras } }).then(function(j){ return hasSignIn(j, F); }).then(function(j){   /* patch NEWPERSON */
      if (j && j.person && recId) j.person.recId = recId;
"""),
 ("    + (S.err ? '<div class=\"bad\" data-err>' + esc(S.err) + '</div>' : '')\n    + '<div class=\"gpt-row\" style=\"margin-top:12px\">",
  """    + (S.err ? '<div class="bad" data-err>' + esc(S.err) + '</div>' : '')
    + (S.twin ? '<div class="warn" data-twin><b>' + esc(S.twin.name) + '</b> is already on the Employees list (' + esc([S.twin.email, S.twin.role].filter(Boolean).join(', ')) + '). Is it the same person?<div class="gpt-row" style="margin-top:8px"><button type="button" class="gpt-b" data-a="twin" data-id="' + esc(S.twin.id) + '">Yes, use that record</button><button type="button" class="gpt-b g" data-a="twin">No, somebody else</button></div></div>' : '')   /* patch NEWPERSON */
    + '<div class="gpt-row" style="margin-top:12px">"""),
 # the record: found by e-mail or by the record picked; what it already has stays
 ("hit = cur.filter(function(u){ return u && low(u.email) === low(p.email); })[0];\n  var next;",
  """hit = cur.filter(function(u){ return u && (p.recId ? s(u.id) === s(p.recId) : low(u.email) === low(p.email)); })[0];
  if (hit) { p = Object.assign({}, p, { payType: hit.payType || p.payType, phone: hit.phone || p.phone }); try { if (W._gcHasDeparted && W._gcHasDeparted(hit.name) && W._gcRehireEmployee) W._gcRehireEmployee(hit.name); } catch (e) {} }   /* patch NEWPERSON: pay and phone on file stay; back at work */
  var next;"""),
 ("next = cur.map(function(u){ return u === hit ? Object.assign({}, u, { role: p.role,",
  "next = cur.map(function(u){ return u === hit ? Object.assign({}, u, { departed: false, tombstoned: false }, stampP(u, { role: p.role, title: p.title, email: p.email }), { email: p.email }, { role: p.role,"),
 ("var h2 = c.filter(function(u){ return u && low(u.email) === low(p.email); })[0];",
  "var h2 = c.filter(function(u){ return u && (hit ? s(u.id) === s(hit.id) : low(u.email) === low(p.email)); })[0];"),
 ("/* the people-list record (the same way a hired candidate is added: _setUsers + the sync) */\n",
  """/* patch NEWPERSON */
function stampP(u, o){ try { return (W._gcPeopleStamp && W._gcPeopleStamp(u, o)) || {}; } catch (e) { return {}; } }
function onList(em){ return arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === low(em); })[0] || null; }
function nameKey(v){ return low(v).replace(/[^a-z ]/g, '').replace(/\\s+/g, ' ').trim(); }
function sameName(F){ if (onList(F.email)) return null; var k = nameKey(F.name); return k && arr(W._crm && W._crm.users).filter(function(u){ return u && u.id && !u.deleted && nameKey(u.name) === k && !/^(admin|owner)/i.test(s(u.role)); })[0] || null; }
/* they can sign in already: put them on the Employees list with this position; the sign-in stays as it is */
function hasSignIn(j, F){
  if (!j || j.ok || !/already on the team/i.test(s(j.error))) return j;
  var u = onList(F.email); if (u && u.active !== false && !u.departed) { j.error = s(u.name) + ' is already on the team and can sign in. To change what they do: 👥 People, above.'; return j; }
  if (arr(S.d && S.d.people).some(function(x){ return x && low(x.email) === low(F.email) && /^(owner|executive)$/.test(s(x.position)); })) return j;   /* never changes an Owner */
  var pid = W._gcRoleAdm ? W._gcRoleAdm.presetFor(F.position) : F.position;
  return api('', { action: 'assign', email: low(F.email), position: pid }).then(function(r){
    if (!r || !r.ok) return r || j; var L = r.legacy || {};
    return { ok: true, email: low(F.email), position: r.position, legacy: L, note: 'They could sign in already: that stays as it is, with their own password. Now they are on the Employees list too.',
      person: { name: s(F.name), email: low(F.email), role: L.peopleRole, title: s(F.title) || r.position.title, phone: s(F.cell), payType: L.payType || F.pay, startDate: F.start, positionId: r.position.id } };
  });
}
function sayP(m){ var t = D.createElement('div'); t.textContent = m; t.setAttribute('role', 'status'); t.setAttribute('data-gc-np-say', '1'); t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;margin:auto;max-width:460px;background:#1f2937;color:#fff;padding:12px 16px;border-radius:12px;z-index:100200;font:14px/1.4 Inter,Arial,sans-serif'; D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, 7000); }
/* ⚙ Admin → Employees → EDIT → another role: what they can open follows (the sign-in list kept the old position) */
W._gcPersonRole = function(was, now){
  try {
    if (!was || !now || !s(now.role) || low(was.role) === low(now.role) || /^(admin|owner)/i.test(s(was.role)) || !low(now.email || was.email)) return;
    var id = Object.keys(T.LEGACY).filter(function(k){ return low(T.LEGACY[k].peopleRole) === low(now.role); })[0] || (W.__GC_POSCORE__ ? W.__GC_POSCORE__.fromPeopleRole(now.role) : ''), L = T.LEGACY[id], em = low(now.email || was.email), nm = s(now.name || was.name);
    if (!L || L.role === 'admin' || L.payroll || L.restricted) { sayP(nm + ' is ' + s(now.role) + ' on the list. Set what they can open in 🧩 Team & positions → 👥 People.'); return; }
    now.positionId = id;
    api('', { action: 'assign', email: em, position: id }).then(function(r){
      if (r && r.ok) sayP('✓ ' + nm + ' now has the ' + s(r.position && r.position.title) + ' screens. They see them the next time they open the CRM.');
      else if (r && r._status !== 404 && !/not on the Team access list/i.test(s(r.error))) sayP(nm + ' is ' + s(now.role) + ' on the list, but what they can open did not change: ' + s(r && r.error));
    });
  } catch (e) {}
};
/* the people-list record (the same way a hired candidate is added: _setUsers + the sync) */
"""),
 ('(window._gcOnUserRenamed&&window._gcOnUserRenamed(W,Ne)),Ya(j=>', '(window._gcOnUserRenamed&&window._gcOnUserRenamed(W,Ne)),(window._gcPersonRole&&window._gcPersonRole(W,Ne))/* patch NEWPERSON */,Ya(j=>'),
 ("'.<br><b>'+r.keptProjects+' job(s) kept</b> for the record.';",
  """'.<br><b>'+r.keptProjects+' job(s) kept</b> for the record.'
        +(typeof window._gcTeamAccess==='function'?'<div style="margin-top:10px;padding:10px;border:1px solid #fcd34d;background:#fffbeb;border-radius:8px;color:#111"><b>Their sign-in still works.</b> Take them off the sign-in list too.<br><button type="button" id="_ob_signin" style="margin-top:8px;min-height:44px;border:0;border-radius:8px;background:#166534;color:#fff;font-weight:700;padding:0 16px;cursor:pointer">🔑 Open the sign-in list</button></div>':'');   /* patch NEWPERSON */
      var _si=document.getElementById('_ob_signin'); if(_si) _si.onclick=function(){ ov.remove(); window._gcTeamAccess(); };"""),
 ("window._gcTeamAccess = async function(){", "window._gcTeamAccess = async function(plain){"),
 ("  W._gcTeamAccess(); var n = 0;", "  W._gcTeamAccess(true); var n = 0;"),
 ("  m.card.appendChild(form);\n  async function reload(){",
  """  m.card.appendChild(form);
  if (!plain && window._gcNewPerson) {   /* patch NEWPERSON: the one form (Employees list + sign-in); this short one is a tap away */
    var np = el('div', 'margin:0 0 12px'); form.style.display = 'none'; m.card.insertBefore(np, list);
    np.innerHTML = '<button type="button" id="gcTaNew" style="width:100%;min-height:48px;border:none;border-radius:8px;background:#166534;color:#fff;font:700 16px Inter,sans-serif;cursor:pointer">+ Add a person</button>';
    var short = function(){ m.ov.remove(); window._gcTeamAccess(true); }; short.lbl = 'Sign-in only';
    np.querySelector('#gcTaNew').onclick = function(){ var b = this; b.disabled = true; b.textContent = 'One moment…'; window._gcNewPerson(short, function(){ m.ov.remove(); }); };
  }
  async function reload(){"""),
 # somebody who leaves: the change is stamped (an older copy cannot bring them back) and every list on the screen knows at once
 ("users[i].departedAt=new Date().toISOString();\n        await window.idbSet('users', users);",
  "users[i].departedAt=new Date().toISOString(); users[i].updatedAt=users[i].savedAt=users[i].departedAt;   /* patch NEWPERSON */\n        await window.idbSet('users', users);\n        try{ var _dg=users[i]; if(window._setUsers) window._setUsers(function(l){ return (l||[]).map(function(u){ return u&&(u.id===_dg.id)?Object.assign({},u,{active:false,departed:true,departedAt:_dg.departedAt,updatedAt:_dg.updatedAt,savedAt:_dg.savedAt}):u; }); }); }catch(e){}"),
 ('data-gpt><div class="gpt-tabs" role="tablist">\' + TABS.map(function(t){', 'data-gpt><div class="gpt-tabs" role="tablist">\' + TABS.filter(function(t){ return !S.only || /^(add|people)$/.test(t[0]); }).map(function(t){'),
 ("(S.d && !S.d.ready && S.tab === 'add' ?", "(S.d && !S.d.ready && S.tab === 'add' && !S.only ?"),
 ("var LV = {}; T.LEVELS.forEach(",  """/* patch NEWPERSON: + Add Employee → this form; old = the page's own form (kept: a pay record only, or when the server cannot be asked) */
var OLDADD = null;
/* a sheet over any screen, computer or phone: the form and 👥 People */
function sheetX(){ var o = D.getElementById('gc-np'); if (o) o.remove(); S.only = false; S.box = null; }
function sheetP(){
  sheetX(); css(); var o = D.createElement('div'); o.id = 'gc-np'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Add a person');
  o.style.cssText = 'position:fixed;inset:0;z-index:100090;background:rgba(17,24,39,.5);display:flex;justify-content:center;align-items:flex-start;padding:max(10px,env(safe-area-inset-top,0px)) 10px 10px;box-sizing:border-box;font:15px Inter,Arial,sans-serif';
  o.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:16px;width:100%;max-width:640px;max-height:100%;overflow:auto;padding:12px 14px 18px;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:18px">Add a person</b><button type="button" data-np-x aria-label="Close" style="border:0;background:#f3f4f6;border-radius:10px;min-width:44px;min-height:44px;font-size:18px;color:#1f2937;cursor:pointer">✕</button></div><div data-np-box></div></div>';
  D.body.appendChild(o); o.querySelector('[data-np-x]').onclick = sheetX;
  S.only = true; render(o.querySelector('[data-np-box]'));
}
W._gcNewPerson = function(old, opened){
  var ask = S.d && S.d.me ? Promise.resolve(S.d) : Promise.race([api('?action=list'), new Promise(function(r){ ST.call(W, function(){ r(null); }, 6000); })]);
  ask.then(function(j){
    if (j && j.ok && j.me) S.d = j;
    if (!(S.d && S.d.me && S.d.me.canAdd)) return old();
    if (opened) opened();
    OLDADD = old; S.tab = 'add'; S.result = null; S.err = ''; S.twin = null; sheetP();
  }).catch(function(){ old(); });
};
var LV = {}; T.LEVELS.forEach("""),
]
if 'W._gcNewPerson = function(old, opened){' in open(os.path.join(root, 'index.html'), encoding='utf-8', newline='').read(): print('NEWPERSON already patched'); sys.exit()   # patch LEFTPERSON changed some of its lines afterwards
n = 0
for p in [os.path.join(root, 'index.html'), os.path.join(here, 'patch_POSTEAM.py'), os.path.join(here, 'patch_OFFICEFIX.py')]:
    page = p.endswith('index.html'); t = open(p, encoding='utf-8', newline='').read(); k = 0
    for a, b in R:
        if not page and (a.startswith(('onClick', 'window._gcTeamAccess', 'users[i].departedAt', '  m.card', '(window._gcOnUserRenamed', "'.<br><b>'")) or a not in t and b not in t): continue   # the page's own code; what later patches changed
        if b in t: continue
        c = t.count(a)
        if c != 1: sys.exit('NEWPERSON: %d of %s in %s' % (c, a[:70], os.path.basename(p)))
        t = t.replace(a, b); k += 1
    if k: open(p, 'w', encoding='utf-8', newline='').write(t); n += k; print('  %s: %d' % (os.path.basename(p), k))
print('NEWPERSON patched (%d)' % n if n else 'NEWPERSON already patched')
