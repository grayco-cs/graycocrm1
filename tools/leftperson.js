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
  var key = 'endsign_' + low(u.email).replace(/[^a-z0-9]+/g, '_'), at = new Date().toISOString(), l = tasks(), by = s((W._gcMeNow || {}).name);
  if (done) { if (l.some(function(t){ return t && s(t.id).indexOf(key) === 0 && !t.done; })) saveTasks(l.map(function(t){ return t && s(t.id).indexOf(key) === 0 && !t.done ? Object.assign({}, t, { done: true, doneAt: at, doneBy: by, updatedAt: at }) : t; })); return; }
  var adm = arr(W._crm && W._crm.users).filter(function(x){ return W._gcPeople.isActive(x) && s(x.email) && (/^admin$/i.test(s(x.role)) || low(x.payType) === 'owner'); }), have = {};
  l.forEach(function(t){ if (t && !t.done) have[s(t.id)] = 1; });
  var add = adm.map(function(x){ return { id: key + '_' + s(x.id), label: '🔑 End the sign-in of ' + s(u.name), note: 'Marked as no longer employed, but the sign-in is still on. Admin → 🧮 Data check, or More → 👥 Team access.', addedBy: by, addedAt: at, updatedAt: at, done: false, assignee: s(x.name), assigneeEmail: low(x.email), due: today(), source: 'leftperson', link: '#onesource' }; }).filter(function(t){ return !have[t.id]; });
  if (add.length) saveTasks(l.filter(function(t){ return !(t && add.some(function(a){ return a.id === s(t.id); })); }).concat(add));
}
/* → { ok, error } — ok only when the server confirmed it */
function endSign(u){
  if (!u || !s(u.email)) return Promise.resolve({ ok: false, error: 'There is no e-mail on their record.' });
  if (arr(W._crm && W._crm.users).some(function(x){ return low(x && x.email) === low(u.email) && W._gcPeople.isActive(x); })) return Promise.resolve({ ok: false, error: 'Somebody who works here uses the same e-mail.' });
  return call({ action: 'remove', email: low(u.email) }).then(function(r){ var ok = !!(r && r.ok === true && r.removed === true); todo(u, ok); if (ok) { LS.list = LS.list && LS.list.filter(function(x){ return low(x.email) !== low(u.email); }); } return ok ? { ok: true } : { ok: false, error: s(r && r.error) || 'The server did not confirm it.' }; });
}
/* ── 🧮 Data check: marked as left, sign-in still on ── */
var LS = { list: null, at: 0 };
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function flags(){
  if (!admin() || !LS.list) return []; var us = arr(W._crm && W._crm.users), P = W._gcPeople;
  return LS.list.filter(function(x){ if (!x || x.active === false) return false; var r = us.filter(function(u){ return u && low(u.email) === low(x.email); }); return r.length > 0 && !r.some(P.isActive); }).map(function(x){
    var u = us.filter(function(y){ return y && low(y.email) === low(x.email); })[0];
    return { id: 'left_signin:' + low(x.email), key: 'left_' + low(x.email), sev: 'high', area: 'people', code: 'left_signin', what: s(u.name) + ' is ' + (u.departed ? 'marked as no longer employed' : 'switched off on the Employees list') + ', but the sign-in is still on.', where: { kind: 'sign-in' }, fix: { label: '🔑 End their sign-in', act: 'leftEnd', email: low(x.email), name: s(u.name) } };
  });
}
function pullList(){
  if (!admin() || (LS.at && Date.now() - LS.at < 120000)) return Promise.resolve(false); LS.at = Date.now(); var was = JSON.stringify(flags());
  var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
  return Promise.resolve(f('/.netlify/functions/staff-admin?action=list')).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(j){ if (j && Array.isArray(j.staff)) LS.list = j.staff; return JSON.stringify(flags()) !== was; }, function(){ LS.at = 0; return false; });
}
W._gcLeftCheck = { flags: flags, pull: pullList, end: function(a){ var u = arr(W._crm && W._crm.users).filter(function(y){ return y && low(y.email) === low(a.email); })[0] || { name: a.name, email: a.email }; return endSign(u); } };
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
  /* the same press ends the sign-in; the work above it can wait */
  function end(){
    sg.innerHTML = '<b>Ending their sign-in…</b>';
    endSign(u).then(function(r){
      if (r.ok) { sg.innerHTML = '<b>✓ Their sign-in has ended.</b><div style="color:#374151">' + esc(first) + ' cannot sign in any more. A page they still have open gets nothing new and cannot save.</div>'; return; }
      sg.innerHTML = '<div style="border:1px solid #b45309;background:#fffbeb;border-radius:8px;padding:10px"><b>Their sign-in: not ended yet, try again.</b><div style="margin-top:4px">' + esc(r.error) + (s(u.email) ? ' A To-Do is with the admins.' : '') + '</div><div style="margin-top:8px"><button type="button" ' + (s(u.email) ? 'data-left-end' : 'data-left-list') + ' style="' + B + 'background:#166534;color:#fff">' + (s(u.email) ? 'End their sign-in' : 'Open the sign-in list') + '</button></div></div>';
      var b = sg.querySelector('button'); b.onclick = function(){ if (s(u.email)) { b.disabled = true; end(); } else if (W._gcTeamAccess) W._gcTeamAccess(true); };
    });
  }
  end();
};
W._gcLeftCard._t = { jobs: jobs, leads: leads, visits: visits, say: say, person: person };
})(window, document);
