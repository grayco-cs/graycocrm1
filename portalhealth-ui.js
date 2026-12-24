/* __GC_PATCH_PORTALWATCH_UI__ — patch PORTALWATCH: ⚙ Admin settings → 🌐 Portal health (next to 🩺 CRM health).
   The last 30 days of failures subs / suppliers hit on the bid site and the portal (portalwatch.js on those pages →
   netlify/functions/portalwatch.js), grouped by kind + where + build: a plain summary, how many times, how many devices, which companies,
   phone / browser types, first / last seen. "✓ Fixed" marks a group resolved (kept — archive, never purge; it opens again if the failure
   comes back). Owners / admins only (by role — the server decides; anyone else sees its answer). Reads only when the section is opened or
   ↻ Refresh is pressed; no timers to the cloud. API: window._gcPortalHealth = { render(box), load() } */
(function(W){
'use strict';
if (!W || W.__GC_PATCH_PORTALWATCH_UI__) return; W.__GC_PATCH_PORTALWATCH_UI__ = true;
var D = W.document, FN = '/.netlify/functions/portalwatch';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var ICON = { js: '⚠️', boot: '⛔', call: '📡', signin: '🔑', 'signin-denied': '🔑', 'plan-file': '📄', drive: '🔒' };
var BTN = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer';
var BTNOK = 'border:1px solid #15803d;background:#15803d;color:#fff;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer';
var UI = { showFixed: false, data: null, busy: false, err: '' };
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function cap(v){ v = s(v); return v.charAt(0).toUpperCase() + v.slice(1); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso).slice(0, 16); } }
function auth(){ var h = {}; try { var a = JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null'); if (a && a.access_token) h.Authorization = 'Bearer ' + a.access_token; } catch (e) {} return h; }
function toast(m, bad){ try { if (typeof W.showToast === 'function') return W.showToast(m, bad ? 'error' : 'success'); } catch (e) {} try { if (typeof W.toast === 'function') return W.toast(m); } catch (e) {} }
function call(method, body, q){
  var o = { method: method, cache: 'no-store', headers: Object.assign({}, auth()) };
  if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  return W.fetch(FN + (q || ''), o).then(function(r){ return r.text().then(function(t){ var j = null; try { j = JSON.parse(t); } catch (e) {} if (!j) j = { ok: false, error: 'The server answered ' + r.status + '.' }; return j; }); }, function(){ return { ok: false, error: 'Could not reach the server.' }; });
}
function load(box){
  UI.busy = true; UI.err = ''; paint(box);
  return call('GET', null, '?op=list').then(function(j){ UI.busy = false; if (!j || !j.ok) { UI.err = (j && j.error) || 'Could not load.'; UI.data = null; } else UI.data = j; paint(box); return j; });
}
function uaText(ua){ return Object.keys(ua || {}).sort(function(a, b){ return ua[b] - ua[a]; }).slice(0, 4).map(function(k){ return esc(k) + (ua[k] > 1 ? ' ×' + ua[k] : ''); }).join(', '); }
function row(g){
  var fixed = !!g.resolved;
  return '<div data-pwrow="' + esc(g.sig) + '" style="border:1px solid ' + (fixed ? '#e5e7eb' : (g.kind === 'boot' || g.kind === 'drive' || g.kind === 'plan-file' ? '#f59e0b' : '#d1d5db')) + ';border-radius:10px;padding:10px 12px;margin:0 0 8px;background:' + (fixed ? '#f9fafb' : '#fff') + '">'
    + '<div style="display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap">'
    + '<div style="flex:1 1 320px;min-width:0"><div style="font:700 14px Inter,Arial,sans-serif;color:#111827">' + (ICON[g.kind] || '•') + ' ' + esc(cap(g.summary)) + '</div>'
    + '<div style="font:12px Inter,Arial,sans-serif;color:#4b5563;margin-top:3px">' + esc(g.label) + ' · <code>' + esc(g.where) + '</code>' + (arr(g.status).length && !/^(js|boot|drive)$/.test(g.kind) ? ' · status ' + esc(arr(g.status).map(function(x){ return x || 'no answer'; }).join(', ')) : '') + (g.app === 'portal' ? ' · portal.grayco-cs.com' : ' · bid site') + (g.build ? ' · build ' + esc(g.build) : '') + '</div>'
    + (arr(g.msgs).length ? '<div style="font:12px Inter,Arial,sans-serif;color:#374151;margin-top:3px">“' + arr(g.msgs).map(esc).join('” · “') + '”</div>' : '')
    + '<div style="font:12px Inter,Arial,sans-serif;color:#4b5563;margin-top:3px"><b>' + g.count + '×</b> · ' + g.devices + ' device' + (g.devices === 1 ? '' : 's') + (g.devices24 ? ' (' + g.devices24 + ' in 24 h)' : '') + (arr(g.subs).length ? ' · ' + arr(g.subs).map(esc).join(', ') : '') + (g.ua ? ' · ' + uaText(g.ua) : '') + '</div>'
    + '<div style="font:12px Inter,Arial,sans-serif;color:#6b7280;margin-top:3px">First ' + esc(when(g.first)) + ' · last ' + esc(when(g.last)) + (g.job && g.job.title ? ' · job “' + esc(g.job.title) + '”' : '') + (g.ref ? ' · ' + esc(g.ref) : '') + (arr(g.arch).length ? ' · fixed before ' + arr(g.arch).length + '×' : '') + '</div></div>'
    + '<div>' + (fixed ? '<span style="font:700 12px Inter,Arial,sans-serif;color:#15803d">✓ Fixed ' + esc(when(g.resolved.at)) + '</span>' : '<button type="button" data-pwfix="' + esc(g.sig) + '" style="' + BTNOK + '">✓ Fixed</button>') + '</div>'
    + '</div></div>';
}
function paint(box){
  if (!box) return;
  var d = UI.data, groups = d ? arr(d.groups) : [], open = groups.filter(function(g){ return !g.resolved; }), fixed = groups.filter(function(g){ return g.resolved; });
  var h = '<p style="color:#4b5563;margin:0 0 8px;font:13px Inter,Arial,sans-serif">What failed for subs and suppliers on the bid site and the portal in the last 30 days — page errors, pages that did not open, failed calls, sign-in problems, plan files and Drive links that did not open. A new problem (or one 2+ devices hit) also comes to 🔔 For you.'
    + (d ? (d.active ? ' Watching through ' + esc(d.until) + '.' : ' <b>Watching ended ' + esc(d.until) + '</b> (Netlify PORTALWATCH_UNTIL moves the date).') : '') + '</p>'
    + '<div style="display:flex;gap:8px;margin:0 0 10px;flex-wrap:wrap"><button type="button" data-pwre style="' + BTN + '">↻ Refresh</button>'
    + (fixed.length ? '<button type="button" data-pwshow style="' + BTN + '">' + (UI.showFixed ? 'Hide fixed' : 'Show fixed (' + fixed.length + ')') + '</button>' : '') + '</div>';
  if (UI.busy && !d) h += '<div style="color:#4b5563">Loading…</div>';
  else if (UI.err) h += '<div data-pwerr style="color:#b91c1c;font-weight:600">' + esc(UI.err) + '</div>';
  else if (d) {
    h += open.length ? open.map(row).join('') : '<div data-pwnone style="color:#15803d;font-weight:700;margin:6px 0">✅ No open portal problems.</div>';
    if (UI.showFixed && fixed.length) h += '<div style="font:700 12px Inter,Arial,sans-serif;color:#6b7280;text-transform:uppercase;margin:12px 0 6px">Fixed</div>' + fixed.map(row).join('');
  }
  box.innerHTML = h + loginsHtml();
}
/* patch FIRSTCODE: customer logins first set up with only the starting password (the first name was enough before 12/24) — read only, loaded
   when asked for; the server answers owners / admins only */
function loginsHtml(){
  var L = UI.logins, h = '<div data-pwlogins style="border-top:1px solid #e5e7eb;margin:16px 0 0;padding:12px 0 0"><div style="font:700 14px Inter,Arial,sans-serif;color:#111827">🔑 Customer sign-ins set up with only the starting password</div>'
    + '<p style="color:#4b5563;margin:4px 0 8px;font:13px Inter,Arial,sans-serif">Before the 6-digit code was added, a first name was enough to set up a sign-in. If one of these was not the customer, open the job → 👷 Subs &amp; portal → Reset to starter password: it ends that sign-in everywhere. Then check "Who else can open this job" on the same page.</p>';
  if (!L) return h + '<button type="button" data-pwloginsgo style="' + BTN + '"' + (UI.loginsBusy ? ' disabled' : '') + '>' + (UI.loginsBusy ? 'Loading…' : 'Show the list') + '</button></div>';
  if (!L.ok) return h + '<div style="color:#b91c1c;font-weight:600">' + esc(L.error || 'Could not load.') + '</div></div>';
  var a = arr(L.rows).filter(function(r){ return r.how === 'starter'; }), c = arr(L.rows).length - a.length;
  h += a.length ? a.map(function(r){ return '<div data-pwlogin style="border:1px solid #d1d5db;border-radius:10px;padding:8px 12px;margin:0 0 6px;background:#fff;font:13px Inter,Arial,sans-serif;color:#374151;overflow-wrap:anywhere"><b style="color:#111827">' + esc(r.customer) + '</b> · set up ' + esc(day(r.at)) + (s(r.changedAt).slice(0, 10) !== s(r.at).slice(0, 10) ? ' · changed ' + esc(day(r.changedAt)) : '') + '<br>' + arr(r.logins).map(esc).join(', ') + '<br><span style="color:#6b7280">' + arr(r.jobs).map(esc).join(' · ') + '</span></div>'; }).join('') : '<div style="color:#15803d;font-weight:700">✅ None.</div>';
  return h + (c ? '<div style="font:12px Inter,Arial,sans-serif;color:#6b7280;margin-top:6px">' + c + ' other' + (c === 1 ? ' was' : 's were') + ' set up after a 6-digit code.</div>' : '') + '</div>';
}
function day(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s(iso).slice(0, 10); } }
function loadLogins(box){
  UI.loginsBusy = true; paint(box);
  return W.fetch('/.netlify/functions/portal-access', { method: 'POST', cache: 'no-store', headers: Object.assign({ 'Content-Type': 'application/json' }, auth()), body: JSON.stringify({ action: 's-first-logins' }) })
    .then(function(r){ return r.json(); }).catch(function(){ return { ok: false, error: 'Could not load. Check the connection.' }; }).then(function(j){ UI.loginsBusy = false; UI.logins = j || { ok: false }; paint(box); return j; });
}
function render(box){
  if (!box) return;
  if (!box.__gcPw) {
    box.__gcPw = true;
    box.addEventListener('click', function(ev){
      try {
        var t = ev.target; if (!t || !t.closest) return;
        if (t.closest('[data-pwloginsgo]')) { loadLogins(box); return; }   /* patch FIRSTCODE */
        if (t.closest('[data-pwre]')) { UI.logins = null; load(box); return; }
        if (t.closest('[data-pwshow]')) { UI.showFixed = !UI.showFixed; paint(box); return; }
        var b = t.closest('[data-pwfix]'); if (!b) return;
        b.disabled = true; b.textContent = 'Saving…';
        call('POST', { op: 'fixed', sig: b.getAttribute('data-pwfix') }).then(function(j){
          if (!j || !j.ok) { b.disabled = false; b.textContent = '✓ Fixed'; toast((j && j.error) || 'Not saved', true); return; }
          toast('✓ Marked fixed — it opens again if the problem comes back.');
          load(box);
        });
      } catch (e) {}
    });
  }
  load(box);
}
var added = false, tries = 0;
function add(){
  try {
    if (added) return true;
    if (typeof W._gcAdmAddSection !== 'function') return false;
    W._gcAdmAddSection({ id: 'portalhealth', after: 'crmhealth', ic: '🌐', t: 'Portal health', d: 'What failed for subs on the bid site and the portal (last 30 days) — ✓ Fixed when it is handled', render: render });
    added = true; return true;
  } catch (e) { return false; }
}
function wait(){ if (add() || ++tries > 90) return; ST.call(W, wait, 1000); }   /* local only: waits for ⚙ Admin settings to exist */
wait();
W._gcPortalHealth = { render: render, load: load, added: function(){ return added; } };
})(typeof window !== 'undefined' ? window : null);
