/* ═══ patch PORTALJOB (owner 12/3) ═══════════════════════════════════════════════════════════════════════════════════════════
   "If I change a customer's portal, that means for all the customer's jobs. If I want to edit only the job and not all the
   customer's portal with that feature, let me click a little button when editing it."
   👤 What the customer sees (maintenance plans, How did you hear, review / referral asks, Request a project, My home, the
   Superintendent card, the Payments / Photos / Documents tabs) — one panel, used in two places:
     • ✏️ Edit portal (the customer's portal editor): changes go to ALL of <customer>'s jobs (the customer's pick, server
       netlify/functions/portal-cfg.js → gc_kv gc_portal_cust); the "Only this job" switch makes it this job's own pick.
     • the job's 🏠 Customer portal sheet: "Only this job" is ON there (switch it off for all of the customer's jobs).
   A job's own pick = project.portalOverrides = { <key>: 'on' | 'off' | 'auto', by, at } — a "Job only" chip, and
   "↺ Use the customer's setting" takes it away (kept in project.portalOverrideLog — never purged). Older per-job picks
   (project.portalShow) count as job-only too. Who: admins / the office / the job's PM (by role); only admins and the office
   change all of a customer's jobs. The rule: the job's own pick > the customer's pick > Automatic (netlify/functions/_lib/portalcfg.js).
   No timers, no observers; nothing here e-mails or texts anyone. Console: window._gcPortalJob.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var W = window, D = document;
if (W._gcPortalJob) return;
var MARK = '__GC_PATCH_PORTALJOB__';
var ST0 = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST0.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function ago(iso){ var t = Date.parse(iso || ''); if (!t) return ''; var m = Math.round((Date.now() - t) / 60000); if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + ' h ago'; var d = Math.round(h / 24); return d + ' day' + (d === 1 ? '' : 's') + ' ago'; }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(x){ return x && String(x.id) === String(pid); })[0] || null; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function me(){ var u = meU(); return s(u && u.name) || myEmail() || 'GrayCo'; }
function toast(msg, bad){ try { if (W._gcSubHub && W._gcSubHub.toast) return W._gcSubHub.toast(msg, bad); } catch (e) {} try { console.log('[GC PORTALJOB]', msg); } catch (e) {} }
/* who sees the panel (by role, from the data): the editor's own rule, else admins / the office / PMs */
function canSee(pid){
  try { if (W._gcPortalEd && typeof W._gcPortalEd.can === 'function' && W._gcPortalEd.can(pid)) return true; } catch (e) {}
  try { if (W._gcSubJobs && typeof W._gcSubJobs.canStaff === 'function') return !!W._gcSubJobs.canStaff(); } catch (e) {}
  return false;
}

var KEYS = [['plans', '🛠 Maintenance plans (GrayCo Care)', 'Automatic: only when ⚙ Admin turns the plans on, and only on a residential job.'],
  ['heard', '🙋 How did you hear about us', 'Automatic: shown (not on a GC job).'],
  ['review', '⭐ Review & “Share a few words” asks', 'Automatic: when the job is done (not on a GC job).'],
  ['referral', '🎁 Referral program & Refer a friend', 'Automatic: shown (not on a GC job).'],
  ['project', '🏗 Request a new project', 'Automatic: shown (not on a GC job).'],
  ['myhome', '🏠 My home / 🏢 My property record', 'Automatic: shown on a residential job, hidden on a commercial job.'],
  ['super', '👷 Your Superintendent card', 'Automatic: commercial jobs, when the job has a superintendent.'],
  ['pay', '💵 Payments tab', 'Automatic: shown.'], ['photos', '📷 Photos tab', 'Automatic: shown.'], ['docs', '📄 Documents tab', 'Automatic: shown.'],
  /* the features staff fill in: Automatic = shown only once something is in it */
  ['checklist', '✅ Your project checklist', 'Automatic: shown once you add a task.'],
  ['updates', '📣 Updates from your team', 'Automatic: shown once you post an update.'],
  ['needs', '📎 We need from you', 'Automatic: shown once you ask the customer for something.'],
  ['choices', '🎨 Your selections', 'Automatic: shown once you add a choice for them.']];
var CONTENT = { checklist: 1, updates: 1, needs: 1, choices: 1 };
var KS = KEYS.map(function(x){ return x[0]; });
function label(k){ return ((KEYS.filter(function(x){ return x[0] === k; })[0]) || [k, k])[1]; }
function word(m){ return m === 'on' ? 'Show' : m === 'off' ? 'Hide' : m === 'auto' ? 'Automatic' : '—'; }

/* ── the rule (the same as netlify/functions/_lib/portalcfg.js) ── */
function onOff(v){ var o = obj(v), out = {}; KS.forEach(function(k){ var m = low(o[k]); if (m === 'on' || m === 'off') out[k] = m; }); return out; }
function jobPicks(p){
  var o = obj(p && p.portalOverrides), legacy = onOff(p && p.portalShow), out = {};
  KS.forEach(function(k){ var m = low(o[k]); if (m === 'on' || m === 'off' || m === 'auto') out[k] = { m: m, legacy: false }; else if (legacy[k]) out[k] = { m: legacy[k], legacy: true }; });
  return out;
}
function layer(p, custShow){
  var j = jobPicks(p), c = onOff(custShow), out = {};
  KS.forEach(function(k){ out[k] = j[k] ? { m: j[k].m, src: 'job', legacy: j[k].legacy } : c[k] ? { m: c[k], src: 'customer' } : { m: 'auto', src: 'company' }; });
  return out;
}

/* ── the server (the CRM's sign-in layer adds the staff sign-in) ── */
function api(body){
  return W.fetch('/.netlify/functions/portal-cfg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().then(function(d){ return { ok: r.ok && d && d.ok !== false, data: d || {} }; }, function(){ return { ok: false, data: { error: 'The portal server did not answer.' } }; }); },
      function(){ return { ok: false, data: { error: 'No connection — try again.' } }; });
}
var S = {}, LOG = [];
function st(pid){ return S[pid] || (S[pid] = { cfg: null, err: '', loading: false, only: {}, msg: '' }); }
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }
function load(pid){
  var x = st(pid); if (x.loading) return x.loading;
  x.loading = api({ action: 'get', projectId: pid }).then(function(r){
    x.loading = false;
    if (r.ok) { x.cfg = r.data; x.err = ''; } else { x.err = s(r.data && r.data.error) || 'Could not load the customer’s settings.'; }
    repaint(pid); return x.cfg;
  });
  return x.loading;
}
function repaint(pid){
  var l = D.querySelectorAll('[data-pj-panel]');
  for (var i = 0; i < l.length; i++) if (l[i].getAttribute('data-pj-panel') === String(pid)) l[i].innerHTML = inner(pid, l[i].getAttribute('data-pj-surface'));
}

/* ── the panel ── */
function css(){
  if (D.getElementById('gcpj-css')) return;
  var c = D.createElement('style'); c.id = 'gcpj-css';
  c.textContent = '.pj-panel{color:#1f2937;font-size:13px}.pj-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border:1px solid #d6dde6;border-radius:10px;background:#f8fafc;margin:4px 0 6px}'
    + '.pj-tog{display:inline-flex;align-items:center;gap:6px;font-weight:800;cursor:pointer;min-height:36px}.pj-tog input{width:18px;height:18px;accent-color:#0f766e}'
    + '.pj-scope{flex:1 1 220px;color:#475569;font-size:12px}.pj-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-top:1px solid #eef1f5;padding:8px 0;min-height:44px}'
    + '.pj-x{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}.pj-x small{display:block;color:#64748b;font-size:12px}'
    + '.pj-chip{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:2px 8px;margin:3px 4px 0 0;white-space:nowrap}'
    + '.pj-chip.job{background:#FEF3C7;color:#92400E}.pj-chip.cust{background:#CCFBF1;color:#115E59}.pj-chip.ok{background:#DCFCE7;color:#14532D}.pj-chip.off{background:#F1F5F9;color:#64748B}'
    + '.pj-btns{display:flex;gap:4px;flex-wrap:wrap}.pj-b{min-height:40px;min-width:44px;border-radius:9px;border:1px solid #94a3b8;background:#fff;color:#1f2937;font:700 13px inherit;font-family:inherit;padding:0 10px;cursor:pointer}'
    + '.pj-b.on{background:#D4A017;border-color:#D4A017;color:#1f2937;font-weight:800}.pj-b.rs{border-color:#0f766e;color:#0f766e}.pj-b:disabled{opacity:.45;cursor:default}'
    + '.pj-empty{padding-top:10px;padding-bottom:10px}.pj-sec>summary{cursor:pointer;font-weight:800;min-height:32px;line-height:32px;color:#334155}.pj-sec[open]>summary{margin-bottom:6px}'
    + '.pj-msg{font-size:12px;color:#475569;margin:6px 0 0}.pj-hist{margin-top:8px;font-size:12px;color:#475569}.pj-hist li{margin:2px 0}';
  (D.head || D.documentElement).appendChild(c);
}
function onlyOf(pid, surface){
  var x = st(pid), c = x.cfg;
  if (c && c.canAll === false) return true;   /* a PM (or a job with no customer name): this job only */
  var v = x.only[surface || 'editor'];
  return typeof v === 'boolean' ? v : surface === 'job';   /* the job's 🏠 sheet: this job; the customer's portal editor: all their jobs */
}
function custName(pid){ var c = st(pid).cfg, p = proj(pid); return s(c && c.customer) || s(p && p.client) || 'the customer'; }
function inner(pid, surface){
  var p = proj(pid), x = st(pid), c = x.cfg;
  if (!p) return '<p class="pj-msg">That job is not loaded yet.</p>';
  if (!c && !x.err && !x.loading) later(function(){ load(pid); });
  var only = onlyOf(pid, surface), who = esc(custName(pid)), n = c && c.jobs > 1 ? ' (' + c.jobs + ' jobs)' : '';
  var h = '<div class="pj-top"><label class="pj-tog"><input type="checkbox" data-pj="only"' + (only ? ' checked' : '') + (c && c.canAll === false ? ' disabled' : '') + '> Only this job</label>'
    + '<span class="pj-scope" data-pj-scope="' + (only ? 'job' : 'all') + '">' + (only ? 'Changes are for <b>this job only</b> — ' + who + '’s other jobs keep the customer’s setting.' : 'Changes are for <b>all of ' + who + '’s jobs</b>' + n + '.') + '</span></div>';
  if (c && c.canAll === false) h += '<p class="pj-msg">Only an admin or the office changes all of a customer’s jobs — your changes are for this job.</p>';
  if (x.err) h += '<p class="pj-msg" data-pj-err="1">' + esc(x.err) + '</p>';
  if (!c && !x.err) return h + '<p class="pj-msg" data-pj-loading="1">Checking the customer’s settings…</p>';
  if (!c) return h;
  var L = layer(p, c.cust && c.cust.show), cs = onOff(c.cust && c.cust.show), auto = c.auto || {};
  KEYS.forEach(function(k3){
    var k = k3[0], y = L[k], now = y.m === 'on' ? true : y.m === 'off' ? false : (auto[k] === true ? true : auto[k] === false ? false : null);
    var pressed = only ? y.m : (cs[k] || 'auto');
    h += '<div class="pj-row" data-pj-key="' + k + '" data-pj-src="' + y.src + '"><div class="pj-x">' + esc(k3[1]) + '<small>' + esc(k3[2]) + (y.m === 'auto' && now != null ? ' Now: ' + (now ? 'shown' : 'hidden' + (k === 'myhome' && c.kind && (c.kind.commercial || c.kind.gc) ? ' (commercial job)' : CONTENT[k] ? ' — nothing added yet' : '')) + '.' : '') + '</small>'
      + (now === true ? '<span class="pj-chip ok">Customer sees it</span>' : now === false ? '<span class="pj-chip off">Hidden from customer</span>' : '')
      + (y.src === 'job' ? '<span class="pj-chip job" data-pj-chip="job" title="' + esc('This job only: ' + word(y.m) + (cs[k] ? ' · the customer’s setting: ' + word(cs[k]) : '')) + '">Job only</span>'
        : y.src === 'customer' ? '<span class="pj-chip cust" data-pj-chip="cust">All of ' + who + '’s jobs</span>' : '')
      + (!only && y.src === 'job' ? '<small data-pj-keeps="1">This job keeps its own setting (' + esc(word(y.m)) + ').</small>' : '') + '</div>'
      + '<div class="pj-btns" role="group" aria-label="' + esc(k3[1]) + '">' + [['auto', 'Automatic'], ['on', 'Show'], ['off', 'Hide']].map(function(o){
        return '<button type="button" class="pj-b' + (pressed === o[0] ? ' on' : '') + '" data-pj="set" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (pressed === o[0] ? 'true' : 'false') + '">' + o[1] + '</button>'; }).join('')
      + (y.src === 'job' ? '<button type="button" class="pj-b rs" data-pj="reset" data-k="' + k + '">↺ Use the customer’s setting</button>' : '') + '</div></div>';
  });
  h += '<p class="pj-msg" role="status" data-pj-msg="1">' + esc(x.msg || 'Each tap saves — nothing is sent to the customer.') + '</p>';
  var hist = arr(p.portalOverrideLog).map(function(e){ return { at: s(e.at), t: 'This job · ' + label(e.key) + ': ' + (e.to ? word(e.to) : 'uses the customer’s setting') + (e.from ? ' (was ' + word(e.from) + ')' : '') + ' — ' + s(e.by) }; })
    .concat(arr(c.log).map(function(e){ return { at: s(e.at), t: 'All jobs · ' + label(e.key) + ': ' + word(e.to) + (e.from ? ' (was ' + word(e.from) + ')' : '') + ' — ' + s(e.by) }; }))
    .sort(function(a, b){ return a.at < b.at ? 1 : -1; }).slice(0, 25);
  if (hist.length) h += '<details class="pj-hist" data-pj-hist="1"><summary>History (' + hist.length + ')</summary><ul>' + hist.map(function(e){ return '<li>' + esc(ago(e.at)) + ' · ' + esc(e.t) + '</li>'; }).join('') + '</ul></details>';
  return h;
}
function panel(pid, surface){
  if (!canSee(pid)) return '';
  css(); surface = surface === 'job' ? 'job' : 'editor';
  return '<div class="pj-panel" data-pj-panel="' + esc(pid) + '" data-pj-surface="' + surface + '">' + inner(pid, surface) + '</div>';
}
/* the job's 🏠 Customer portal sheet: the panel inside a fold (it stays open when the sheet paints again) */
var FOLD = {};
D.addEventListener('toggle', function(e){ var d = e.target; if (d && d.getAttribute && d.getAttribute('data-pj-fold')) FOLD[d.getAttribute('data-pj-fold')] = !!d.open; }, true);
function sheetHtml(pid){
  var h = panel(pid, 'job'); if (!h) return '';
  return '<details class="gcsj-card" data-pj-fold="' + esc(pid) + '" style="margin-top:10px"' + (FOLD[pid] ? ' open' : '') + '><summary class="gcsj-h" style="cursor:pointer">👤 What the customer sees</summary>' + h + '</details>';
}

/* ── saving ── */
function patchJob(pid, patch, why){
  if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false);
  return Promise.resolve(W._gcxPatchJob(pid, patch, why || 'customer portal: what the customer sees')).then(function(ok){ return !!ok; }, function(){ return false; });
}
function jobSet(pid, k, v){
  var p = proj(pid); if (!p) return Promise.resolve(false);
  var at = nowIso(), by = me(), was = jobPicks(p)[k], o = Object.assign({}, obj(p.portalOverrides));
  if (was && !was.legacy && was.m === v) return Promise.resolve(true);
  o[k] = v; o.by = by; o.at = at;
  var patch = { portalOverrides: o, portalOverrideLog: arr(p.portalOverrideLog).concat([{ at: at, by: by, key: k, from: was ? was.m : '', to: v, what: 'job only' }]) };
  if (was && was.legacy) { var ps = onOff(p.portalShow); delete ps[k]; patch.portalShow = ps; }   /* the older pick moves into the override (kept in the log) */
  log('job-set', { pid: pid, k: k, v: v });
  return patchJob(pid, patch, 'customer portal: ' + k + ' (this job only)');
}
function jobReset(pid, k){
  var p = proj(pid); if (!p) return Promise.resolve(false);
  var was = jobPicks(p)[k]; if (!was) return Promise.resolve(true);
  var at = nowIso(), by = me(), o = Object.assign({}, obj(p.portalOverrides)); delete o[k]; o.by = by; o.at = at;
  var patch = { portalOverrides: o, portalOverrideLog: arr(p.portalOverrideLog).concat([{ at: at, by: by, key: k, from: was.m, to: '', what: 'reset: uses the customer’s setting', legacy: was.legacy || undefined }]) };
  if (was.legacy) { var ps = onOff(p.portalShow); delete ps[k]; patch.portalShow = ps; }
  log('job-reset', { pid: pid, k: k });
  return patchJob(pid, patch, 'customer portal: ' + k + ' back to the customer’s setting');
}
function custSet(pid, k, v){
  log('cust-set', { pid: pid, k: k, v: v });
  return api({ action: 'set', projectId: pid, key: k, value: v }).then(function(r){
    var x = st(pid);
    if (!r.ok) { x.msg = s(r.data && r.data.error) || 'Not saved — try again.'; return false; }
    if (x.cfg) x.cfg.cust = r.data.cust || x.cfg.cust;
    return load(pid).then(function(){ return true; });
  });
}
function set(pid, k, v, surface){
  if (KS.indexOf(k) < 0 || !/^(auto|on|off)$/.test(v)) return Promise.resolve(false);
  var x = st(pid), only = onlyOf(pid, surface), who = custName(pid);
  return (only ? jobSet(pid, k, v) : custSet(pid, k, v)).then(function(ok){
    if (ok) x.msg = '✓ Saved — ' + label(k) + ': ' + word(v) + (only ? ' on this job only.' : ' on all of ' + who + '’s jobs.') + ' Nothing was sent.';
    else if (only) x.msg = 'Not saved — reload the CRM and try again.';
    repaint(pid); if (!ok) toast(x.msg, true);
    return ok;
  });
}
function reset(pid, k){
  var x = st(pid);
  return jobReset(pid, k).then(function(ok){ x.msg = ok ? '↺ ' + label(k) + ' uses ' + custName(pid) + '’s setting again (kept in the history).' : 'Not saved — reload the CRM and try again.'; repaint(pid); return ok; });
}

D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-pj]'); if (!b || b.disabled) return;
  var a = b.getAttribute('data-pj'); if (a !== 'set' && a !== 'reset') return;
  var host = b.closest('[data-pj-panel]'); if (!host) return;
  e.stopPropagation();
  var pid = host.getAttribute('data-pj-panel'), surface = host.getAttribute('data-pj-surface');
  if (!canSee(pid)) return toast('Only an admin, the office or the job’s PM changes what the customer sees.', true);
  b.disabled = true;
  if (a === 'set') set(pid, b.getAttribute('data-k'), b.getAttribute('data-v'), surface);
  else reset(pid, b.getAttribute('data-k'));
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute || t.getAttribute('data-pj') !== 'only') return;
  var host = t.closest('[data-pj-panel]'); if (!host) return;
  var pid = host.getAttribute('data-pj-panel'), surface = host.getAttribute('data-pj-surface');
  st(pid).only[surface] = !!t.checked; st(pid).msg = ''; repaint(pid);
}, true);

/* ✏️ Edit portal: a feature with nothing in it is ONE compact row ("✅ Checklist — not shown (nothing added) · ➕ Add a task") that opens
   to its editor; a feature with content stays open. html = the section PORTALED made (<section … data-pe-sec="id">…</section>). */
var OPENSEC = {};
function fold(html, empty, line){
  html = String(html || ''); if (!empty) return html;
  var m = /^<section class="pe-card" data-pe-sec="([a-z0-9-]+)">/.exec(html); if (!m || html.slice(-10) !== '</section>') return html;
  css();
  return '<section class="pe-card pj-empty" data-pe-sec="' + m[1] + '" data-pj-empty="1"><details class="pj-sec" data-pj-sec="' + m[1] + '"' + (OPENSEC[m[1]] ? ' open' : '') + '><summary>' + esc(line) + '</summary>'
    + html.slice(m[0].length, -10) + '</details></section>';
}
D.addEventListener('toggle', function(e){ var d = e.target; if (d && d.getAttribute && d.getAttribute('data-pj-sec')) OPENSEC[d.getAttribute('data-pj-sec')] = !!d.open; }, true);

W._gcPortalJob = { MARK: MARK, panel: panel, fold: fold, sheetHtml: sheetHtml, load: load, set: set, reset: reset, layer: layer, jobPicks: jobPicks, KEYS: KS,
  state: function(){ return { log: LOG.slice(-30), jobs: Object.keys(S).map(function(k){ return { pid: k, loaded: !!S[k].cfg, err: S[k].err, only: S[k].only }; }) }; } };
try { console.log('[GC] 👤 What the customer sees: all of the customer\'s jobs, or Only this job (patch PORTALJOB) — _gcPortalJob.state()'); } catch (e) {}
})();
