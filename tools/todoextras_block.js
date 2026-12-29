/* __GC_PATCH_TODOEXTRAS__ — the extra To-Do reminders are OFF for everyone (owner 12/22: "All of those naggy todos … a button where I can
   turn all of those on at once … default that off completely … the pm can turn on if they want on their profile … default is default for
   everyone"). A line on the To-Do of one of the kinds below shows only when the person turned that kind on (⚙ My automations: My Profile, and
   the first-day step) or an admin turned them on for everyone (automation "todo_extras"). The person's own choice wins over the company's.
   A training reminder an admin asked for is an admin's follow-up and always shows. tools/patch_TODOEXTRAS.py; word for word here;
   tools/tests/test_TODOEXTRAS.mjs. One cloud read per page load (the person's own settings row), no timers. */
(function(){
'use strict';
if (window._gcTodoExtras) return;
var W = window, D = document, AUTO = 'todo_extras';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var KINDS = [
  { k: 'progress', t: '“Update progress” reminders', d: 'a job with no progress update in a week' },
  { k: 'scope', t: '“No scope written”', d: 'a job with no scope of work yet' },
  { k: 'expiring', t: 'Estimates getting old', d: 'a draft over 30 days old' },
  { k: 'bidfollow', t: '“Follow up on bid”', d: 'a bid with no contact lately' },
  { k: 'training', t: 'Training reminders', d: 'lessons left (one an admin asks for always shows)' },
  { k: 'backup', t: 'Backup notices', d: 'the CRM backs itself up' },
  { k: 'papers', own: 1, t: 'Show suggested paperwork on To-Do', d: 'papers you can send, finish photos, the closeout checklist' },   /* patch TODOLESS: only the person himself turns these on */
  { k: 'papersme', own: 1, t: 'Also notify me', d: 'suggested paperwork counts in my number too' }
];
var OWN = {}; KINDS.forEach(function(x){ if (x.own) OWN[x.k] = 1; });
function kindOf(r){
  if (!r || r.src === 'st' || r.manualId) return '';            /* a to-do a person wrote is never an extra */
  var t = s(r.title || r.text), k = s(r.key);
  if (r.src === 'prog' || /^Update progress\b/i.test(t)) return 'progress';
  if (/^No scope written\b/i.test(t)) return 'scope';
  if (/^Estimate expiring\b/i.test(t)) return 'expiring';
  if (/^Follow up on bid\b/i.test(t)) return 'bidfollow';
  if (r.tag === 'Backup' || /^(Data backed up to cloud|Weekly backup pending)/i.test(t)) return 'backup';
  if (k.indexOf('train:me:') === 0 && !/asked\)\s*$/.test(t)) return 'training';
  return '';
}
function email(){ try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()).toLowerCase(); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function preview(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function company(){ try { return typeof W._gcAutoOn === 'function' && W._gcAutoOn(AUTO) === true; } catch (e) { return false; } }
var MINE = null, WHO = '', ASKED = '';
function clean(o){ var r = {}; KINDS.forEach(function(x){ if (o && typeof o[x.k] === 'boolean') r[x.k] = o[x.k]; }); return r; }
function mine(){
  var e = email(); if (!e) return {};
  if (WHO !== e) { WHO = e; MINE = {}; try { MINE = clean(JSON.parse(localStorage.getItem('gc_todo_extras:' + e) || '{}')); } catch (x) {} }
  var A = W._gcMyAuto, key = ''; try { key = localStorage.getItem('grayco_sb_key') || ''; } catch (x) {}
  if (ASKED !== e && key && A && A.load) { ASKED = e; try { A.load().then(function(row){ if (row && email() === e) setMine(row.todo); }, function(){}); } catch (x) {} }   /* once per page load */
  return MINE;
}
function setMine(o){
  var e = email(), v = clean(o), was = JSON.stringify(MINE || {}); if (!e) return;
  WHO = e; MINE = v; try { localStorage.setItem('gc_todo_extras:' + e, JSON.stringify(v)); } catch (x) {}
  if (JSON.stringify(v) !== was) redraw();
}
function redraw(){ try { if (W._gcBustTodoCache) W._gcBustTodoCache(); } catch (e) {} try { if (W._gcTD2) W._gcTD2.paint(); } catch (e) {} }
function on(kind){ var m = preview() ? {} : mine(); if (OWN[kind]) return m[kind] === true; return typeof m[kind] === 'boolean' ? m[kind] : company(); }
function show(r){ var k = kindOf(r); return !k || on(k); }
function filter(l){ return Array.isArray(l) ? l.filter(show) : l; }
/* the part of ⚙ My automations */
function cb(k, on1){ return '<input type="checkbox" data-te-kind="' + k + '"' + (on1 ? ' checked' : '') + ' style="width:20px;height:20px;min-width:20px;margin:1px 0 0;accent-color:#16a34a;flex:none;-webkit-appearance:checkbox;appearance:auto;opacity:1;position:static;display:inline-block;visibility:visible">'; }
var BTN = 'padding:9px 12px;border-radius:10px;border:1px solid #16a34a;background:#fff;color:#166534;font:700 13px Inter,Arial,sans-serif;cursor:pointer';
function allLabel(){ return company() ? 'Turn all off for everyone' : 'Turn all on for everyone'; }
function html(row){   /* row = another person's saved choices (an admin on their profile); none = mine */
  var is = function(k){ if (OWN[k]) return row ? row[k] === true : on(k); return row ? (typeof row[k] === 'boolean' ? row[k] : company()) : on(k); };
  return '<section data-ma-sec="todo" style="margin:0 0 14px"><h3 style="margin:0 0 2px;font:800 15px Inter,Arial,sans-serif">✅ Extra To-Do reminders</h3>'
    + '<div style="font-size:12.5px;color:#4b5563;margin:0 0 6px;line-height:1.4">' + (company() ? 'On for the company.' : 'Off unless you want them.') + ' Your real work always shows on ✅ To-Do.</div>'
    + KINDS.map(function(x){ return '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 2px;border-bottom:1px solid #f1f5f9;cursor:pointer">' + cb(x.k, is(x.k)) + '<span style="flex:1;font-size:14px;line-height:1.35"><b>' + esc(x.t) + '</b> <span style="color:#4b5563">— ' + esc(x.d) + '</span></span></label>'; }).join('')
    + '<div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px 0 0"><button type="button" data-te="mine" style="' + BTN + '">Turn all on</button>'
    + (isAdmin() ? '<button type="button" data-te="all" style="' + BTN + ';background:#f0fdf4">' + allLabel() + '</button>' : '') + '</div>'
    + '<div data-te-msg role="status" style="font-size:12.5px;color:#4b5563;padding:4px 0 0"></div></section>';
}
function wire(box, row){
  var q = function(){ return Array.prototype.slice.call(box.querySelectorAll('input[data-te-kind]')); }, me = box.querySelector('[data-te="mine"]'), all = box.querySelector('[data-te="all"]'), msg = box.querySelector('[data-te-msg]');
  function lab(){ if (me) me.textContent = q().every(function(i){ return i.checked; }) ? 'Turn all off' + (row ? '' : ' for me') : 'Turn all on' + (row ? '' : ' for me'); }
  lab(); box.addEventListener('change', lab);
  if (me) me.addEventListener('click', function(){ var to = !q().every(function(i){ return i.checked; }), l = q(); l.forEach(function(i){ i.checked = to; }); if (l[0]) l[0].dispatchEvent(new Event('change', { bubbles: true })); });
  if (all) all.addEventListener('click', function(){
    var to = !company(), set = {}; set[AUTO] = to; all.disabled = true; if (msg) msg.textContent = 'Saving…';
    Promise.resolve(W._gcAutomations && W._gcAutomations.set(set)).then(function(r){
      all.disabled = false;
      if (!r || r.__status !== 200) { if (msg) msg.textContent = (r && r.error) || 'Could not save — tap again.'; return; }
      var m = row || mine(); q().forEach(function(i){ var k = i.getAttribute('data-te-kind'); if (!OWN[k] && typeof m[k] !== 'boolean') i.checked = company(); });
      all.textContent = allLabel(); lab(); redraw();
      if (msg) msg.textContent = (to ? 'On for everyone.' : 'Off for everyone.') + ' A person’s own choice on their profile stays.';
    });
  });
}
/* only what differs from the company is kept: the rest follows it */
function read(box){ var o = {}; box.querySelectorAll('input[data-te-kind]').forEach(function(i){ if (i.checked !== (OWN[i.getAttribute('data-te-kind')] ? false : company())) o[i.getAttribute('data-te-kind')] = i.checked; }); return o; }
function openPanel(){ if (W._gcMyAuto && W._gcMyAuto.open) W._gcMyAuto.open(); }
D.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-te-open]'); if (b) { e.preventDefault(); openPanel(); } });
W._gcTodoExtras = { kinds: function(){ return KINDS.map(function(x){ return x.k; }); }, kindOf: kindOf, on: on, show: show, filter: filter, setMine: setMine, html: html, wire: wire, read: read, open: openPanel, company: company };
})();
