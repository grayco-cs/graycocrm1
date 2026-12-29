/* __GC_PATCH_LEFTPERSON__ (owner 12/24: new PMs come, someone may leave) — "Mark as no longer employed" ends their sign-in in the same press (the server
   call of the sign-in list's "take off" button) and says so only when the server said yes; else "Not ended yet, try again" and a To-Do for the admins.
   Then one short card: how many open jobs, leads and schedule entries are still theirs and one pick for who takes them; that never holds up the
   sign-in, and nothing moves by itself. Jobs and leads go through the tool that is there (👥 Team roles → Reassign open work, logged); the schedule
   only from today on. Closed jobs, past visits, pay and commissions keep their name. Nothing is deleted from the books.
   🧮 Data check, admins: a person marked as left (or switched off) whose sign-in is still on, with the button. By role, never by name. */
(function(W, D){
'use strict';
if (W._gcLeftCard) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
var CLOSED = /complete|closed|lost|cancel|dead|archived|declined|won/i, LGONE = /won|lost|dead|converted|declined/i, WHO = ['assignee', 'assignedTo', 'who', 'schedFor'];
function person(name){ var l = arr(W._crm && W._crm.users).filter(function(u){ return u && norm(u.name) === norm(name); }); return l[0] || { name: name }; }
function parts(v){ return s(v).split(/\s*[,;&]\s*/).filter(Boolean); }
function is(v, u){ return !!s(v) && parts(v).some(function(x){ return norm(x) === norm(u.name) || (u.email && low(x) === low(u.email)); }); }
function today(){ return typeof W._gcDay === 'function' ? W._gcDay() : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function jobs(u){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && !p.deleted && !CLOSED.test(s(p.status)) && [p.pm || p.projectManager, p.apm, p.superintendent].some(function(v){ return is(v, u); }); }); }
function leads(u){ return arr(W._crm && W._crm.leads).filter(function(l){ return l && !l.deleted && !LGONE.test(s(l.stage || l.status)) && ['pm', 'estimator', 'assignedTo', 'owner'].some(function(f){ return is(l[f], u); }); }); }
function visit(x, u){ return !!x && x.deleted !== true && x.archived !== true && !/done|complete|cancel/i.test(s(x.status)) && x.done !== true && s(x.end || x.endDate || x.date || x.start).slice(0, 10) >= today() && WHO.some(function(f){ return typeof x[f] === 'string' && is(x[f], u); }); }
function visits(u){ return arr(W._crm && W._crm.schedule).filter(function(x){ return visit(x, u); }); }
function many(n, one, more){ return n + ' ' + (n === 1 ? one : more); }
function say(j, l, v){ var a = []; if (j) a.push(many(j, 'job', 'jobs')); if (l) a.push(many(l, 'lead', 'leads')); if (v) a.push(many(v, 'schedule entry', 'schedule entries')); var t = a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; return t; }
function moveVisits(u, to){
  var n = 0, at = new Date().toISOString(), upd = function(list){ n = 0; return arr(list).map(function(x){
    if (!visit(x, u)) return x; var ch = {}; WHO.forEach(function(f){ if (typeof x[f] === 'string' && is(x[f], u)) ch[f] = parts(x[f]).map(function(y){ return norm(y) === norm(u.name) || low(y) === low(u.email) ? s(to.name) : y; }).filter(function(y, i, a){ return a.indexOf(y) === i; }).join(', '); });
    n++; return Object.assign({}, x, ch, { updatedAt: at }); }); };
  var out = upd(W._crm && W._crm.schedule); if (!n) return 0;
  if (W._setSchedule) W._setSchedule(function(l){ var k = n, r = upd(l); n = k; return r; });
  try { if (W._gcApplySync) W._gcApplySync('schedule', out); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e2) {}
  return n;
}
function call(body){ var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; return f('/.netlify/functions/staff-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return { error: 'The server did not answer (' + r.status + ').' }; }); }, function(){ return { error: 'No connection. Try again.' }; }); }
/* ── the sign-in ── */
var OT = 'gc_office_tasks';
function saveTasks(l){ try { W.localStorage.setItem(OT, JSON.stringify(l)); } catch (e) { return; } try { if (W._gcApplySync) W._gcApplySync(OT, l); } catch (e) {} try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); else if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow(OT, JSON.stringify(l)); } catch (e) {} }
function tasks(){ try { return arr(JSON.parse(W.localStorage.getItem(OT) || '[]')); } catch (e) { return []; } }
function todo(u, done){
  var key = 'endsign_' + low(u.email || u.name).replace(/[^a-z0-9]+/g, '_'), at = new Date().toISOString(), l = tasks(), by = s((W._gcMeNow || {}).name);
  var mine = function(t){ return t && !t.done && s(t.source) === 'leftperson' && (s(t.id).indexOf(key) === 0 || s(t.label) === '🔑 End the sign-in of ' + s(u.name)); };
  if (done) { if (l.some(mine)) saveTasks(l.map(function(t){ return mine(t) ? Object.assign({}, t, { done: true, doneAt: at, doneBy: by, updatedAt: at }) : t; })); return; }
  var adm = arr(W._crm && W._crm.users).filter(function(x){ return W._gcPeople.isActive(x) && s(x.email) && (/^admin$/i.test(s(x.role)) || low(x.payType) === 'owner'); }), have = {};
  l.forEach(function(t){ if (t && !t.done) have[s(t.id)] = 1; });
  var add = adm.map(function(x){ return { id: key + '_' + s(x.id), label: '🔑 End the sign-in of ' + s(u.name), note: 'Marked as no longer employed, but the sign-in is still on. Admin → 🧮 Data check, or More → 👥 Team access.', addedBy: by, addedAt: at, updatedAt: at, done: false, assignee: s(x.name), assigneeEmail: low(x.email), due: today(), source: 'leftperson', link: '#onesource' }; }).filter(function(t){ return !have[t.id]; });
  if (add.length) saveTasks(l.filter(function(t){ return !(t && add.some(function(a){ return a.id === s(t.id); })); }).concat(add));
}
/* which sign-in is whose: the link on the people record first (signInEmail, kept by + Add Employee), then the e-mail. The same name or cell is only a
   hint for a person to look at, never taken by itself. */
var LS = { list: null, at: 0 };
function people(){ return arr(W._crm && W._crm.users).filter(Boolean); }
function cell(v){ var d = s(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function mail(u){ return low(u && (u.signInEmail || u.email)); }
function owners(x){ var e = low(x.email), us = people(), r = us.filter(function(u){ return low(u.signInEmail) === e; }); return r.length ? r : us.filter(function(u){ return !s(u.signInEmail) && low(u.email) === e; }); }
function alike(u, x){
  var c = cell(u.phone || u.cell); if (norm(u.name) && norm(u.name) === norm(x.name)) return 'name';
  return c && (cell(x.phone) === c || people().some(function(y){ return y !== u && low(y.email) === low(x.email) && cell(y.phone || y.cell) === c; })) ? 'cell' : '';
}
function maybe(u){ return arr(LS.list).filter(function(x){ return x && x.active !== false && alike(u, x) && !owners(x).some(W._gcPeople.isActive); }); }
/* → { ok, none, error } — ok only when the server took somebody off the list, or blocked the sign-in itself */
function endSign(u, email){
  var e = low(email) || mail(u); if (!e) return Promise.resolve({ ok: false, none: true, error: 'There is no e-mail on their record.' });
  if (owners({ email: e }).some(W._gcPeople.isActive)) return Promise.resolve({ ok: false, error: 'Somebody who works here uses the same e-mail.' });
  return call({ action: 'remove', email: e }).then(function(r){
    var yes = !!(r && r.ok === true), ok = yes && (r.removed === true || r.signInBlocked === true); todo(u, ok);
    if (ok) { LS.list = LS.list && LS.list.filter(function(x){ return low(x.email) !== e; }); return { ok: true }; }
    return yes ? { ok: false, none: true, error: 'No sign-in with this e-mail (' + e + ').' } : { ok: false, error: s(r && r.error) || 'The server did not confirm it.' };
  });
}
/* ── 🧮 Data check: marked as left, sign-in still on ── */
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function flags(){
  if (!admin()) return []; var on = W._gcPeople.isActive, out = [];
  /* patch MONEYFLASH: an address given to somebody new while the record before still has it */
  if (W._gcSeesMoney) W._gcSeesMoney.shared(people()).forEach(function(x){ out.push({ id: 'two_signin:' + x.email, key: 'two_' + x.email, sev: 'high', area: 'people', code: 'two_signin', what: 'Two people share one sign-in address: ' + x.names.join(' and ') + ' (' + x.email + '). Until it is on one of them only, it opens without amounts. Correct the e-mail on the Employees list.', where: { kind: 'sign-in' } }); });
  if (!LS.list) return out;
  LS.list.forEach(function(x){
    if (!x || x.active === false) return; var r = owners(x), sure = r.length > 0; if (r.some(on)) return;
    if (!sure) { r = people().filter(function(u){ return alike(u, x); }); if (!r.length || r.some(on)) return; }
    var u = r[0], how = u.departed ? 'marked as no longer employed' : 'switched off on the Employees list', e = low(x.email);
    out.push({ id: 'left_signin:' + e, key: 'left_' + e, sev: sure ? 'high' : 'med', area: 'people', code: 'left_signin', what: sure ? s(u.name) + ' is ' + how + ', but the sign-in is still on' + (low(u.email) === e ? '.' : ' (they sign in as ' + e + ').')
      : 'Check this one: ' + s(u.name) + ' is ' + how + ', and a sign-in with the same ' + alike(u, x) + ' is still on (' + e + ').', where: { kind: 'sign-in' }, fix: { label: sure ? '🔑 End their sign-in' : '🔑 It is theirs: end it', act: 'leftEnd', email: e, name: s(u.name) } });
  });
  return out;
}
function pullList(now){
  if (!admin() || (!now && LS.at && Date.now() - LS.at < 120000)) return Promise.resolve(false); LS.at = Date.now(); var was = JSON.stringify(flags());
  var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
  return Promise.resolve(f('/.netlify/functions/staff-admin?action=list')).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(j){ if (j && Array.isArray(j.staff)) LS.list = j.staff; return JSON.stringify(flags()) !== was; }, function(){ LS.at = 0; return false; });
}
/* patch SWITCHOFF: Disable or the trash can on the Employees list. ask → flip() changes the record → the sign-in ends as soon as the record is off.
   A server that does not answer leaves the To-Do for the admins (endSign). */
W._gcSwitchOff = function(u, flip, del){
  var n = s(u && u.name) || 'This person', off = del || W._gcPeople.isActive(u), me = W._gcMeNow || {}, say2 = function(x){   /* its own line: the page's notice is gone after 3 seconds */
    var o = D.getElementById('gc-so-note'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-so-note'; o.setAttribute('role', 'status');
    o.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,calc(100vw - 24px));box-sizing:border-box;background:#fff;color:#111827;border:1px solid ' + (/NOT ended/.test(x) ? '#b45309' : '#166534') + ';border-radius:10px;padding:10px 12px;font:600 14px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);display:flex;gap:10px;align-items:flex-start';
    o.innerHTML = '<span style="flex:1">' + esc(x) + '</span><button type="button" aria-label="Close" style="border:0;background:none;font-size:16px;cursor:pointer;min-width:32px;min-height:32px">✕</button>';
    o.lastChild.onclick = function(){ o.remove(); }; D.body.appendChild(o); setTimeout(function(){ o.remove(); }, 15000);
  };
  if (!off) { flip(); say2(n + ' is on again. They need a new sign-in: More → 👥 Team access → Add.'); return Promise.resolve({ on: true }); }
  if ((s(me.id) && s(me.id) === s(u.id)) || (mail(u) && mail(u) === low(me.signInEmail || me.email))) { say2('You cannot switch yourself off.'); return Promise.resolve({ self: true }); }
  var gone = function(){ var r = people().filter(function(x){ return s(x.id) === s(u.id); })[0]; return !r || !W._gcPeople.isActive(r); };
  var wait = function(k){ return gone() || k < 1 ? Promise.resolve() : new Promise(function(r){ setTimeout(r, 150); }).then(function(){ return wait(k - 1); }); };
  var ask = typeof W._gcFoAsk === 'function' ? W._gcFoAsk((del ? 'Delete ' : 'Disable ') + n + '? Their sign-in ends right away on every phone and computer. Their jobs, pay and history stay.', del ? '🗑 Delete' : 'Disable') : Promise.resolve(true);
  return ask.then(function(yes){
    if (!yes) return { no: true }; flip();
    var word = n + (del ? ' is deleted.' : ' is switched off.');
    say2(word + ' Ending their sign-in…'); return wait(40).then(function(){ return endSign(u); }).then(function(r){
      say2(r.ok ? word + ' Their sign-in has ended.' : r.none ? word + ' No sign-in was found under their e-mail; look in More → 👥 Team access if they use another one.' : word + ' The sign-in is NOT ended yet: ' + r.error + ' More → 👥 Team access.'); return r;
    });
  });
};
W._gcLeftCheck = { flags: flags, pull: pullList, end: function(a){ return endSign(people().filter(function(y){ return s(y.name) === s(a.name); })[0] || { name: a.name, email: a.email }, a.email); } };
var B = 'min-height:44px;border:0;border-radius:8px;font:700 14px Inter,Arial,sans-serif;padding:0 16px;cursor:pointer;';
W._gcLeftCard = function(box, name){
  if (!box) return; var u = person(name), P = W._gcPeople, j = jobs(u).length, l = leads(u).length, v = visits(u).length, first = s(u.name).split(' ')[0];
  var c = D.createElement('div'); c.setAttribute('data-left', '1'); c.style.cssText = 'margin-top:12px;padding:12px;border:1px solid #d1d5db;border-left:4px solid #166534;background:#fff;border-radius:10px;color:#111;font-size:14px;line-height:1.45';
  var pick = arr(P && P.users ? P.users() : []).filter(function(x){ return P.isActive(x) && norm(x.name) !== norm(u.name) && s(x.email); }).sort(function(a, b){ return (P.isPm(b) ? 1 : 0) - (P.isPm(a) ? 1 : 0) || s(a.name).localeCompare(s(b.name)); });
  c.innerHTML = '<div data-left-sign></div>' + (j + l + v && P && P.reassign ? '<div data-left-work style="margin-top:12px;padding-top:12px;border-top:1px solid #e5e7eb"><b>' + say(j, l, v) + (j + l + v === 1 ? ' is' : ' are') + ' still theirs.</b><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"><select data-left-to aria-label="Give them to" style="flex:1 1 180px;min-height:44px;border:1px solid #9ca3af;border-radius:8px;font-size:16px;padding:0 8px;background:#fff;color:#111"><option value="">Give them to…</option>'
      + pick.map(function(x){ return '<option value="' + esc(x.email) + '">' + esc(x.name) + (x.role ? ' · ' + esc(x.role) : '') + '</option>'; }).join('') + '</select><button type="button" data-left-give disabled style="' + B + 'background:#166534;color:#fff;opacity:.5">Give</button></div><div data-left-said style="margin-top:6px;color:#374151"></div></div>' : '<div style="margin-top:8px">No open work is in their name.</div>');
  box.appendChild(c);
  var sel = c.querySelector('[data-left-to]'), give = c.querySelector('[data-left-give]'), sg = c.querySelector('[data-left-sign]');
  if (sel) { sel.onchange = function(){ give.disabled = !sel.value; give.style.opacity = sel.value ? '1' : '.5'; };
    give.onclick = function(){
      var to = P.find(sel.value), said = c.querySelector('[data-left-said]'); if (!to) return; give.disabled = sel.disabled = true; give.textContent = 'Giving…'; var nj = jobs(u).length, nl = leads(u).length;
      P.reassign(u.email || u.name, to.email || to.id, {}).then(function(r){
        if (!r || !r.ok) { give.disabled = sel.disabled = false; give.textContent = 'Give'; said.textContent = (r && r.error) || 'That did not work. Nothing was moved.'; return; }
        var n = moveVisits(u, to), w = say(nj, nl, n); c.querySelector('[data-left-work]').innerHTML = '<b>✓ ' + esc(w ? w + ' given to ' + to.name + '.' : 'Nothing was left to give.') + '</b><div style="color:#374151">Closed jobs and past visits keep ' + esc(first) + '’s name.</div>';
      }, function(){ give.disabled = sel.disabled = false; give.textContent = 'Give'; said.textContent = 'That did not work. Try again.'; });
    }; }
  /* the same press ends the sign-in; the work under it can wait */
  function box2(head, text, btn){ sg.innerHTML = '<div style="border:1px solid #b45309;background:#fffbeb;border-radius:8px;padding:10px"><b>' + head + '</b><div style="margin-top:4px">' + text + '</div>' + btn + '</div>'; }
  function btn(attr, label){ return '<button type="button" ' + attr + ' style="' + B + 'background:#166534;color:#fff">' + label + '</button>'; }
  function end(email){
    sg.innerHTML = '<b>Ending their sign-in…</b>';
    endSign(u, email).then(function(r){
      /* patch SECONDSIGN: "cannot sign in any more" only when the list, read again now, has no other sign-in with their name or cell */
      if (r.ok) { LS.list = null; return pullList(true).then(function(){
        var l = maybe(u); if (l.length) return other('', low(email) || mail(u));
        sg.innerHTML = '<b>✓ Their sign-in has ended.</b><div style="color:#374151">' + (LS.list ? esc(first) + ' cannot sign in any more. ' : 'Whether they have another one could not be checked now; 🧮 Data check looks again. ') + 'A page they still have open gets nothing new and cannot save.</div>';
      }); }
      if (r.none) return pullList(true).then(function(){ other(r.error); });
      box2('Their sign-in: not ended yet, try again.', esc(r.error) + ' A To-Do is with the admins.', '<div style="margin-top:8px">' + btn('data-left-end', 'End their sign-in') + '</div>');
      sg.querySelector('button').onclick = function(){ end(email); };
    });
  }
  /* another e-mail signs in: the ones that look like theirs, a person picks */
  function other(why, ended){
    var l = maybe(u);
    box2(ended ? 'This sign-in has ended (' + esc(ended) + '). ' + (l.length > 1 ? 'Others are' : 'Another one is') + ' still on.' : 'Their sign-in is not ended.', ended ? 'The same name or cell. Is it theirs too?' : esc(why) + (l.length ? ' Is it one of these? The same name or cell:' : ' No sign-in has the same name or cell.'),
      l.map(function(x){ return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px"><span style="flex:1 1 160px;overflow-wrap:anywhere">' + esc(x.email) + '<br><span style="color:#374151">' + esc(x.name) + '</span></span>' + btn('data-left-pick="' + esc(low(x.email)) + '"', 'End this one') + '</div>'; }).join('') + '<div style="margin-top:8px">' + btn('data-left-list', 'Open the sign-in list') + '</div>');
    sg.querySelectorAll('[data-left-pick]').forEach(function(b){ b.onclick = function(){ end(b.getAttribute('data-left-pick')); }; });
    sg.querySelector('[data-left-list]').onclick = function(){ if (W._gcTeamAccess) W._gcTeamAccess(true); };
  }
  end();
};
W._gcLeftCard._t = { jobs: jobs, leads: leads, visits: visits, say: say, person: person };
})(window, document);
