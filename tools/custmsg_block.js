/* __GC_PATCH_CUSTMSG__ — patch CUSTMSG (owner 12/17, items 7 + 10).
   7. "💬 Customer messages — who decides" on the job's ⚙ Automations (the sheet and the job page's inline panel): every automatic
      customer message (the main five, the appointment notices, the optional ones) with a Default / On / Off switch for THIS job and
      the level that decides it now ("Off — company default", "On — Dana’s default", "On — this job"). Order: job > PM default > company.
      My Profile → "💬 My jobs' customer messages": the staff member's own default for the jobs they run (an admin picks anyone).
      Who may change (the server checks, by role, never by name): a job → its PM / APM or an admin; a default → the person, or an admin.
   10. #apptask=<id> (the 🔔 / 💬 link when a customer asked by text to move an appointment): "✅ Move it to <time>" (only when a
      clear time was read) and "📅 Pick a new time". The schedule changes only on that tap; the normal "updated time" text follows.
   One fetch when a panel / card opens; no timer ever calls the cloud (the My Profile check is DOM-only). No pop-up dialogs.
   Server: netlify/functions/cust-msg.js, netlify/functions/appt-ask.js; rules: /custmsg-core.js (window.GCCustMsg). */
(function(W){
'use strict';
if (W.__GC_PATCH_CUSTMSG__) return; W.__GC_PATCH_CUSTMSG__ = true;
var D = W.document, ST = W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
var FN = '/.netlify/functions/cust-msg', ASK = '/.netlify/functions/appt-ask';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function api(url, body){
  var o = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' };
  return W.fetch(url, o).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer from the server.' }; }).then(function(j){ if (!r.ok && j && j.ok !== false) j.ok = false; return j || {}; }); },
    function(){ return { ok: false, error: 'Could not reach the server — check the connection.' }; });
}
var CSS = 0;
function css(){
  if (CSS || D.getElementById('gc-custmsg-css')) return; CSS = 1;
  var st = D.createElement('style'); st.id = 'gc-custmsg-css';
  st.textContent =
    '.gccm-box{margin:12px 0;padding:12px;border:1px solid rgba(148,163,184,.4);border-radius:12px;color:inherit;font-size:14px}' +
    '.gccm-box h3{margin:0 0 4px;font-size:15px}.gccm-mut{opacity:.75;font-size:12.5px;line-height:1.4}' +
    '.gccm-g{margin:10px 0 4px;font-weight:700;font-size:12.5px;text-transform:uppercase;letter-spacing:.03em;opacity:.8}' +
    '.gccm-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:7px 0;border-top:1px solid rgba(148,163,184,.22)}' +
    '.gccm-row:first-of-type{border-top:0}.gccm-l{min-width:0;overflow-wrap:anywhere}' +
    '.gccm-say{grid-column:1 / -1;font-size:12.5px;font-weight:600}.gccm-say.on{color:#16a34a}.gccm-say.off{color:#b45309}' +
    '.gccm-sel{font:inherit;font-size:13px;padding:5px 6px;border-radius:8px;border:1px solid rgba(148,163,184,.6);background:transparent;color:inherit;max-width:190px}' +
    '.gccm-sel option{color:#111;background:#fff}.gccm-err{color:#dc2626;font-size:12.5px;margin-top:6px}' +
    '.gccm-pick{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}' +
    '#gc-custmsg-prof{background:var(--card,#fff);border-radius:12px;padding:14px;margin:14px 0;box-shadow:0 1px 3px rgba(0,0,0,.08)}' +
    '.gccm-ov{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;box-sizing:border-box;overflow:auto}' +
    '.gccm-card{background:var(--card,#fff);color:var(--text,#111827);border-radius:14px;max-width:460px;width:100%;padding:16px;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.25)}' +
    '.gccm-card h3{margin:0 0 8px;font-size:17px}.gccm-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
    '.gccm-btn{font:inherit;font-size:14px;padding:9px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.7);background:transparent;color:inherit;cursor:pointer}' +
    '.gccm-btn.pri{background:#16a34a;border-color:#16a34a;color:#fff}.gccm-btn:disabled{opacity:.6;cursor:default}' +
    '.gccm-in{font:inherit;padding:7px;border-radius:8px;border:1px solid rgba(148,163,184,.7);margin-right:6px}' +
    '@media (max-width:560px){.gccm-row{grid-template-columns:1fr}.gccm-sel{max-width:none;width:100%}}';
  (D.head || D.documentElement).appendChild(st);
}
var GROUPS = [['main', 'The main five'], ['appt', 'Appointment notices'], ['optional', 'Optional — off unless turned on']];
try { if (W.GCCustMsg && W.GCCustMsg.GROUPS) GROUPS = W.GCCustMsg.GROUPS; } catch (e) {}
/* the rows: scope 'job' → Default (PM / company) / On for this job / Off for this job; scope 'pm' → Company default / On / Off for my jobs */
function rows(kinds, scope, canEdit){
  var cur = scope === 'job' ? 'jobSet' : 'pmDefault';
  var opts = scope === 'job' ? [['', 'Default (PM / company)'], ['on', 'On for this job'], ['off', 'Off for this job']]
    : [['', 'Company default'], ['on', 'On for these jobs'], ['off', 'Off for these jobs']];
  var h = '';
  GROUPS.forEach(function(g){
    var list = (kinds || []).filter(function(k){ return k && k.group === g[0]; }); if (!list.length) return;
    h += '<div class="gccm-g">' + esc(g[1]) + '</div>';
    list.forEach(function(k){
      var v = k[cur] === true ? 'on' : k[cur] === false ? 'off' : '';
      h += '<div class="gccm-row" data-gccm-k="' + esc(k.k) + '"><div class="gccm-l">' + esc(k.label) + '</div>' +
        '<select class="gccm-sel" data-gccm-sel="' + esc(k.k) + '" aria-label="' + esc(k.label) + '"' + (canEdit ? '' : ' disabled') + '>' +
        opts.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' +
        '<div class="gccm-say ' + (k.on ? 'on' : 'off') + '" data-gccm-say>' + esc(k.say) + '</div></div>';
    });
  });
  return h;
}
function wire(el, post){
  el.addEventListener('change', function(e){
    var sel = e.target && e.target.getAttribute && e.target.getAttribute('data-gccm-sel') ? e.target : null; if (!sel) return;
    var k = sel.getAttribute('data-gccm-sel'), v = sel.value === 'on' ? true : sel.value === 'off' ? false : null;
    sel.disabled = true; var err = el.querySelector('.gccm-err'); if (err) err.textContent = '';
    post(k, v).then(function(r){ sel.disabled = false; if (!r || !r.ok) { if (err) err.textContent = (r && r.error) || 'Not saved — try again.'; } });
  });
}
/* ── 7a. the job panel ─────────────────────────────────────────────────────────────────────────────── */
function jobBox(pid){
  css();
  var el = D.createElement('div'); el.className = 'gccm-box'; el.setAttribute('data-gccm-pid', s(pid)); el.setAttribute('data-gc-keep', '1');
  el.innerHTML = '<h3>💬 Customer messages — who decides</h3><div class="gccm-mut">Each automatic text / e-mail to this customer. The job’s own switch wins, then the PM’s default (My Profile), then the company default (⚡ Automations). Quiet hours, STOP and “once only” always apply; commercial / GC / bid contacts never get these.</div><div data-gccm-host><div class="gccm-mut" style="margin-top:8px">Loading…</div></div><div class="gccm-err" role="status"></div>';
  function paint(r){
    var host = el.querySelector('[data-gccm-host]');
    if (!r || !r.ok) { host.innerHTML = ''; el.querySelector('.gccm-err').textContent = (r && r.error) || 'Could not load the customer messages.'; return; }
    host.innerHTML = rows(r.kinds, 'job', !!r.canEdit) + (r.canEdit ? '' : '<div class="gccm-mut" style="margin-top:6px">Only this job’s PM / APM or an admin can change these.</div>') +
      (r.pm && r.pm.name ? '<div class="gccm-mut" style="margin-top:6px">PM on this job: ' + esc(r.pm.name) + '</div>' : '');
    el.__gccmCan = !!r.canEdit;
  }
  wire(el, function(k, v){ return api(FN, { scope: 'job', pid: pid, kind: k, value: v }).then(function(r){ if (r && r.ok) paint(Object.assign({ canEdit: el.__gccmCan }, r)); return r; }); });
  api(FN + '?pid=' + encodeURIComponent(s(pid))).then(paint);
  return el;
}
function addToSheet(ov, pid){
  if (!ov || !pid) return;
  var sh = ov.querySelector('.gcja-sheet'); if (!sh || sh.querySelector('[data-gccm-pid]')) return;
  var host = sh.querySelector('.gcja-host'), box = jobBox(pid);
  if (host && host.parentNode === sh) sh.insertBefore(box, host.nextSibling); else sh.appendChild(box);
}
var LASTPID = null;
function wrapJA(){
  var J = W._gcJA; if (!J || typeof J.open !== 'function' || J.open.__gcCM) return !!(J && J.open && J.open.__gcCM);
  var o = J.open;
  var w = function(pid){ LASTPID = pid; var ov = o.apply(this, arguments); try { addToSheet(ov, pid); } catch (e) {} return ov; };
  w.__gcCM = true; Object.keys(o).forEach(function(k){ try { w[k] = o[k]; } catch (e) {} }); J.open = w; return true;
}
function wrapJp2(){
  var f = W._gcJp2Auto; if (typeof f !== 'function' || f.__gcCM) return;
  var w = function(pid, bar){
    var r = f.apply(this, arguments);
    try { var el = bar && bar.nextElementSibling; if (el && el.id === 'gc-jp2-auto' && !el.querySelector('[data-gccm-pid]')) { var h = el.querySelector('[data-jp2-host]'), box = jobBox(pid); if (h && h.parentNode) h.parentNode.insertBefore(box, h.nextSibling); else el.appendChild(box); } } catch (e) {}
    return r;
  };
  w.__gcCM = true; W._gcJp2Auto = w;
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-ja-open]'); if (!b) return;
  var bar = b.closest('.gcja-bar'); if (bar && bar.getAttribute('data-pid')) LASTPID = bar.getAttribute('data-pid');
}, true);
try {
  new MutationObserver(function(ms){
    for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
      var n = ms[i].addedNodes[j];
      if (n && n.id === 'gcja-job' && LASTPID) { (function(ov, pid){ ST(function(){ try { addToSheet(ov, pid); } catch (e) {} }, 0); })(n, LASTPID); }
    }
  }).observe(D.body || D.documentElement, { childList: true });
} catch (e) {}
/* ── 7b. My Profile → "My jobs' customer messages" ─────────────────────────────────────────────────── */
function staffList(){
  var out = [], seen = {};
  try { (W._crm && Array.isArray(W._crm.users) ? W._crm.users : []).forEach(function(u){
    var em = low(u && u.email); if (!em || seen[em] || u.deleted || u.archived) return;
    if (/^(sub|subcontractor|vendor|supplier|customer|client|portal|guest)$/i.test(s(u.role))) return;
    seen[em] = 1; out.push({ email: em, name: s(u.name) || em });
  }); } catch (e) {}
  return out.sort(function(a, b){ return a.name.localeCompare(b.name); });
}
function profCard(h1){
  css();
  var c = D.createElement('div'); c.id = 'gc-custmsg-prof'; c.setAttribute('data-gc-keep', '1');
  var me = myEmail(), admin = isAdmin(), who = me;
  c.innerHTML = '<h3 style="margin:0 0 4px">💬 My jobs’ customer messages</h3><div class="gccm-mut">Your default for every job where you are the PM. A job’s own switch (⚙ Automations on the job) still wins; “Company default” follows ⚡ Automations.</div>' +
    (admin ? '<div class="gccm-pick"><label class="gccm-mut" for="gccm-who">Whose defaults:</label><select id="gccm-who" class="gccm-sel" data-gccm-who></select></div>' : '') +
    '<div data-gccm-host><div class="gccm-mut" style="margin-top:8px">Loading…</div></div><div class="gccm-err" role="status"></div>';
  var par = h1.parentNode; par.appendChild(c);
  if (admin) {
    var sel = c.querySelector('[data-gccm-who]'), L = staffList();
    if (me && !L.some(function(x){ return x.email === me; })) L.unshift({ email: me, name: 'Me' });
    sel.innerHTML = L.map(function(x){ return '<option value="' + esc(x.email) + '"' + (x.email === me ? ' selected' : '') + '>' + esc(x.email === me ? x.name + ' (me)' : x.name) + '</option>'; }).join('');
    sel.addEventListener('change', function(){ who = sel.value; load(); });
  }
  function paint(r){
    var host = c.querySelector('[data-gccm-host]'), err = c.querySelector('.gccm-err');
    if (!r || !r.ok) { host.innerHTML = ''; err.textContent = (r && r.error) || 'Could not load your defaults.'; return; }
    err.textContent = ''; c.__gccmCan = r.canEdit !== false;
    host.innerHTML = rows(r.kinds, 'pm', c.__gccmCan);
  }
  function load(){ c.querySelector('[data-gccm-host]').innerHTML = '<div class="gccm-mut" style="margin-top:8px">Loading…</div>'; api(FN + (who && who !== me ? '?pm=' + encodeURIComponent(who) : '')).then(paint); }
  wire(c, function(k, v){ return api(FN, { scope: 'pm', email: who || me, kind: k, value: v }).then(function(r){ if (r && r.ok) paint(Object.assign({ canEdit: c.__gccmCan }, r)); return r; }); });
  load();
  return c;
}
function profTick(){
  var h1 = null, hs = D.querySelectorAll('main h1'); for (var i = 0; i < hs.length; i++) if (s(hs[i].textContent) === 'My Profile') { h1 = hs[i]; break; }
  var have = D.getElementById('gc-custmsg-prof');
  if (!h1) { if (have) have.remove(); return; }
  if (have && have.isConnected && have.parentNode === h1.parentNode) return;
  if (have) have.remove();
  profCard(h1);
}
/* ── 10. #apptask=<id>: the customer asked by text to move an appointment ──────────────────────────── */
function askCard(id){
  css();
  var old = D.getElementById('gc-apptask'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gc-apptask'; ov.className = 'gccm-ov'; ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="gccm-card" role="dialog" aria-modal="true" aria-label="Appointment move request"><h3>📅 Move request</h3><div data-gccm-body class="gccm-mut">Loading…</div><div class="gccm-err" role="status"></div><div class="gccm-btns" data-gccm-btns></div></div>';
  function close(){ ov.remove(); try { if (/^#apptask=/.test(W.location.hash)) W.history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} }
  ov.addEventListener('click', function(e){ if (e.target === ov) close(); });
  D.body.appendChild(ov);
  var body = ov.querySelector('[data-gccm-body]'), btns = ov.querySelector('[data-gccm-btns]'), err = ov.querySelector('.gccm-err');
  function done(r){ body.innerHTML = '✅ Moved to <b>' + esc(r.when) + '</b>. The customer gets the normal “updated time” text.'; btns.innerHTML = '<button type="button" class="gccm-btn" data-gccm-x>Close</button>'; }
  function move(b, extra){
    err.textContent = ''; [].forEach.call(btns.querySelectorAll('button'), function(x){ x.disabled = true; });
    api(ASK, Object.assign({ id: id, op: 'move' }, extra || {})).then(function(r){
      if (r && r.ok) return done(r);
      err.textContent = (r && r.error) || 'Not moved — try again.'; [].forEach.call(btns.querySelectorAll('button'), function(x){ x.disabled = false; });
    });
  }
  btns.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
    if (b.hasAttribute('data-gccm-x')) return close();
    if (b.hasAttribute('data-gccm-move')) return move(b);
    if (b.hasAttribute('data-gccm-pick')) {
      var f = ov.querySelector('[data-gccm-form]'); if (f) { f.style.display = ''; return; }
    }
    if (b.hasAttribute('data-gccm-save')) {
      var d = ov.querySelector('[data-gccm-d]').value, t = ov.querySelector('[data-gccm-t]').value;
      if (!d || !t) { err.textContent = 'Pick a day and a time.'; return; }
      return move(b, { date: d, time: t });
    }
  });
  api(ASK + '?id=' + encodeURIComponent(id)).then(function(r){
    if (!r || !r.ok) { body.textContent = ''; err.textContent = (r && r.error) || 'That request could not be opened.'; btns.innerHTML = '<button type="button" class="gccm-btn" data-gccm-x>Close</button>'; return; }
    var a = r.ask || {}, ap = r.appt || {};
    body.innerHTML = '<div><b>' + esc(a.name || 'The customer') + '</b> asked to move <b>' + esc(ap.when) + '</b>' + (r.toLabel ? ' → <b>' + esc(r.toLabel) + '</b>' : '') + '.</div>' +
      (a.text ? '<div style="margin-top:6px">“' + esc(a.text) + '”</div>' : '') +
      (a.status === 'moved' ? '<div style="margin-top:6px">Already moved' + (a.movedBy ? ' by ' + esc(a.movedBy) : '') + '.</div>' : '<div style="margin-top:6px">Nothing changes until you tap below.</div>') +
      '<div data-gccm-form style="display:none;margin-top:10px"><input type="date" class="gccm-in" data-gccm-d aria-label="New day" value="' + esc(ap.date) + '"><input type="time" class="gccm-in" data-gccm-t aria-label="New time" value="' + esc(ap.time) + '"><button type="button" class="gccm-btn pri" data-gccm-save>Save the new time</button></div>';
    btns.innerHTML = (a.status === 'moved' ? '' : (r.toLabel ? '<button type="button" class="gccm-btn pri" data-gccm-move>✅ Move it to ' + esc(r.toLabel) + '</button>' : '') + '<button type="button" class="gccm-btn" data-gccm-pick>📅 Pick a new time</button>') + '<button type="button" class="gccm-btn" data-gccm-x>Close</button>';
  });
  return ov;
}
function hashCheck(){ var m = /^#apptask=([A-Za-z0-9_.:-]{3,80})$/.exec(s(W.location && W.location.hash)); if (m && !D.getElementById('gc-apptask')) askCard(m[1]); }
W.addEventListener('hashchange', hashCheck);
/* ── start ──────────────────────────────────────────────────────────────────────────────────────── */
function start(){ wrapJA(); wrapJp2(); hashCheck(); }
start();
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else ST(start, 0);
W.addEventListener('load', start);
SI.call(W, function(){ try { profTick(); } catch (e) {} }, 1500);   /* DOM-only: never calls the cloud; the card fetches once when it is made */
W._gcCustMsg = { jobBox: jobBox, profTick: profTick, askCard: askCard, addToSheet: addToSheet };
try { console.log('[GC] 💬 Customer messages — job / PM switches (patch CUSTMSG)'); } catch (e) {}
})(window);
