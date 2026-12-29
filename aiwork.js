/* aiwork.js — patch AIWORK (owner 12/28: "He does all his takeoffs in Claude. I need to also put Claude or gpt chats etc into the performance reports" ·
   "He does all commercial estimates that are assigned to him. If they aren't assigned to him we do them so don't include those chat. Cross reference with
   what's assigned in CRM").
   ➕ Add takeoff / AI work on a lead, a job, an estimate, the estimator's home and ☰ More: the file (or the pasted result) goes to the lead or job.
   📂 Bring in my past chats: a person's own export from Claude or ChatGPT, read ONLY on this device (aiwork-core.js); titles and days are listed, nothing is
   sent until the person ticks a chat, checks its lead and presses Save; the words of a chat only when they choose to attach it.
   The CRM cannot read anybody's private chats and never asks for a key. A link is kept as a private note and is never opened by the CRM.
   WHO IT COUNTS FOR is the estimator the CRM had assigned on that day, not who added it. Seen by the people who see takeoffs and prices, by role
   (the server decides: netlify/functions/_lib/aiwork.js). Archive, never delete. No numbers from a file go into an estimate.
   API: window._gcAiWork = { can(), open({ leadId, pid }), past(), records({ person, from, to }), items(), load(), paint(), flush() }
     records() → Promise of the small stable records of aiwork-core.js report() — for the performance report. */
(function(W){
'use strict';
var D = W.document, C = W.GCAiWork; if (!D || !C || W._gcAiWork) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(t, ms){ try { if (W._gcToast) W._gcToast(t, ms || 4000); } catch (e) {} }
function warn(e){ try { console.warn('[GC AIWORK]', e && e.message || e); } catch (x) {} }
function today(){ return C.dayOf(Date.now()); }
function nice(d){ if (!C.isDay(d)) return ''; var t = new Date(d + 'T12:00:00'), y = d.slice(0, 4) !== today().slice(0, 4); return t.toLocaleDateString('en-US', y ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }); }
function msgs(n){ n = +n || 0; return n + (n === 1 ? ' message' : ' messages'); }
function crm(){ return W._crm || {}; }
function lead(id){ id = s(id); return id ? arr(crm().leads).filter(function(l){ return l && s(l.id) === id; })[0] || null : null; }
function job(id){ id = s(id); return id ? arr(crm().projects).filter(function(p){ return p && s(p.id) === id; })[0] || null : null; }
function nm(r){ return s(r && (r.name || r.client || r.contactName || r.address)); }
function users(){ return arr(crm().users).filter(function(u){ return u && u.active !== false && s(u.name); }); }
function email(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var u = null, m = email(); try { u = W._gcMeUser && W._gcMeUser(); } catch (e) {} if (!u || (m && low(u.email) !== m)) u = users().filter(function(x){ return low(x.email) === m; })[0] || u; return { id: s(u && u.id), name: s(u && u.name), email: m || low(u && u.email), role: s(u && u.role) }; }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) && !(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
var DENY = '';
/* takeoffs and prices, by role: what the server checks again */
function can(){ try { var u = me(); if (DENY && DENY === u.email) return false; if (/market/i.test(u.role)) return false; return !!(W._gcSeesMoney && W._gcSeesMoney.yes()); } catch (e) { return false; } }

/* ── who an entry counts for ── */
var OPT = { isEst: function(n, l){ try { return !!(W._gcBidRole && W._gcBidRole.isEst && W._gcBidRole.isEst(n, l && l.estimator)); } catch (e) { return false; } },
  today: function(l){ var i = null, B = W._gcBidRole; try { i = W._gcLeadAsg && W._gcLeadAsg.info(l); } catch (e) {}
    if (i && (i.src === 'manual' || i.src === 'event') && s(i.who) && (low(i.who) !== low(l.pm) || OPT.isEst(i.who, l))) return i.who;
    try { return s(B && B.estOf ? B.estOf(l) : '') || s(l.estimator) || s(i && i.est); } catch (e) { return s(l.estimator); } },
  nameOf: function(x){ x = low(x); var u = x && users().filter(function(y){ return low(y.email) === x || low(y.id) === x; })[0]; return u ? u.name : ''; } };
function tied(t){ var p = job(t && t.pid), l = lead(t && t.leadId) || lead(p && (p.leadId || p.fromLeadId)); return { l: l, p: p }; }
function credit(t, day, kept){ var x = tied(t); return C.creditAt(x.l, x.p, day, OPT, kept); }
function countsLine(t, day){ if (!t) return ''; var c = credit(t, day); return c.name ? 'Counts for <b>' + esc(c.name) + '</b>, the estimator assigned ' + (c.how === 'that day' ? 'that day' : c.how === 'first' ? 'first' : 'today') + '.' : '<b>Nobody is assigned as estimator here.</b> It is kept, but counts for nobody.'; }

/* ── the cloud ── */
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(b){
  var A = typeof AbortController === 'function' ? new AbortController() : null, t = A && later(function(){ A.abort(); }, 25000);
  return W.fetch('/.netlify/functions/aiwork', { method: 'POST', cache: 'no-store', signal: A ? A.signal : undefined, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(b) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (r.status === 403 && b.action === 'list') DENY = email(); if (!r.ok) { var e = new Error(s(j.error) || 'The CRM did not answer.'); e.code = r.status; throw e; } return j; }); })
    .then(function(j){ if (t) clearTimeout(t); return j; }, function(e){ if (t) clearTimeout(t); throw e; });
}
var S = { by: {}, at: '', who: '', asked: 0, busy: null, loaded: false, q: [] };
function put(L){ arr(L).forEach(function(x){ if (x && x.id) S.by[x.id] = x; }); }
function load(force){
  if (!can()) return Promise.resolve(false); var w = email();
  if (S.who !== w) { S.by = {}; S.at = ''; S.who = w; S.asked = 0; S.loaded = false; }
  if (S.busy) return S.busy; if (!force && Date.now() - S.asked < 180000) return Promise.resolve(S.loaded);
  S.asked = Date.now();
  S.busy = api({ action: 'list', since: S.at || undefined }).then(function(j){ put(j.items); if (j.at) S.at = j.at; S.loaded = true; S.busy = null; paint(); return true; }, function(e){ S.busy = null; warn(e); return S.loaded; });
  return S.busy;
}
/* what is still waiting on this device: its own small store, one line per entry, with who added it */
function db(){ return new Promise(function(r, x){ var o = W.indexedDB.open('grayco_aiwork', 1); o.onupgradeneeded = function(){ o.result.createObjectStore('q', { keyPath: 'id' }); }; o.onsuccess = function(){ r(o.result); }; o.onerror = function(){ x(o.error); }; }); }
function store(mode, f){ return db().then(function(d){ return new Promise(function(r, x){ var t = d.transaction('q', mode), q = f(t.objectStore('q')); t.oncomplete = function(){ d.close(); r(q && q.result); }; t.onerror = t.onabort = function(){ d.close(); x(t.error); }; }); }); }
function waiting(){ return store('readonly', function(o){ return o.getAll(); }).then(function(L){ S.q = arr(L).filter(function(x){ return x.who === email(); }); return S.q; }, function(e){ warn(e); return S.q; }); }
function keep(L){ var w = email(); return store('readwrite', function(o){ L.forEach(function(x){ o.put({ id: x.id, who: w, item: x }); }); }).then(waiting, function(e){ warn(e); S.q = S.q.concat(L.map(function(x){ return { id: x.id, who: w, item: x }; })); return S.q; }); }
function drop(ids){ S.q = S.q.filter(function(x){ return ids.indexOf(x.id) < 0; }); return store('readwrite', function(o){ ids.forEach(function(i){ o['delete'](i); }); }).then(null, warn); }
var FL = null;
/* → { done: [items], bad: [{ id, error }], left: n } */
function flush(){
  if (FL) return FL.then(flush);
  var R = { done: [], bad: [], again: 0, left: 0 };
  function go(){
    var L = S.q.filter(function(x){ return x.who === email(); }).slice(0, 50); if (!L.length) return Promise.resolve(R);
    return api({ action: 'save', items: L.map(function(x){ return x.item; }) }).then(function(j){
      var gone = []; arr(j.results).forEach(function(r){ if (r.ok) { put([r.item]); R.done.push(r.item); if (r.already) R.again++; gone.push(r.id); } else if (!r.retry) { R.bad.push(r); gone.push(r.id); } });
      if (!gone.length) return R; return drop(gone).then(go);
    });
  }
  FL = waiting().then(function(){ return S.q.length ? go() : R; }).then(function(x){ FL = null; R.left = S.q.length; paint(); return x; }, function(e){ FL = null; R.left = S.q.length; R.why = e && e.code ? e.message : ''; if (e && (e.code === 403 || e.code === 400)) R.stop = e.message; warn(e); paint(); return R; });
  return FL;
}
function back(){ if (can()) flush().then(function(r){ if (r.done.length) toast(r.done.length === 1 ? 'Your work is saved in the CRM now.' : r.done.length + ' entries are saved in the CRM now.'); if (r.bad.length) toast(r.bad[0].error, 7000); }); }
W.addEventListener('online', function(){ later(back, 1200); });

/* ── the list on a lead / job ── */
function all(){ var h = Object.assign({}, S.by); S.q.forEach(function(x){ if (!h[x.id]) h[x.id] = Object.assign({ addedAt: x.item.savedAt, by: me(), waiting: true }, x.item); }); return Object.keys(h).map(function(k){ return h[k]; }); }
function mine(t){   /* everything of this lead and of its job */
  var x = tied(t), L = {}, P = {}; if (t.leadId) L[s(t.leadId)] = 1; if (t.pid) P[s(t.pid)] = 1; if (x.l) { L[s(x.l.id)] = 1; [x.l.pid, x.l.projectId, x.l.convertedTo].forEach(function(i){ if (s(i)) P[s(i)] = 1; }); arr(crm().projects).forEach(function(p){ if (p && s(p.leadId || p.fromLeadId) === s(x.l.id)) P[s(p.id)] = 1; }); }
  return all().filter(function(i){ return (s(i.leadId) && L[s(i.leadId)]) || (s(i.pid) && P[s(i.pid)]); }).sort(function(a, b){ return a.day < b.day ? 1 : a.day > b.day ? -1 : s(a.addedAt) < s(b.addedAt) ? 1 : -1; });
}
var OLD = {};
function rowHtml(x, V){
  var c = credit(x, x.day, x.credit), v = V[x.id] || 1, by = s(x.by && x.by.name), own = admin() || low(x.by && x.by.email) === email();
  return '<div class="gcaw-r' + (x.archivedAt ? ' old' : '') + '" data-aw-row="' + esc(x.id) + '"><div class="t"><b>' + esc(C.KINDS[x.kind] || 'Work') + (v > 1 ? ' · version ' + v : '') + '</b> · ' + esc(c.name || by) + ' · ' + esc(nice(x.day)) + ' · ' + esc(C.TOOLS[x.tool] || '') + '</div>'
    + '<div class="d">' + (x.title ? esc(x.title) + (x.chat ? ' (' + msgs(x.chat.messages) + ')' : '') + ' ' : '') + arr(x.files).map(function(f){ return '<button type="button" class="lk" data-aw-file="' + esc(f.ref) + '" data-aw-name="' + esc(f.name) + '">' + esc(f.name) + '</button>'; }).join(' ') + (x.link ? '<a class="lk" href="' + esc(x.link) + '" target="_blank" rel="noopener noreferrer">Private link</a>' : x.linkKept ? 'A private link is kept' : '') + '</div>'
    + '<div class="d">' + [!c.name ? 'Nobody assigned, not counted' : '', c.name && by && low(by) !== low(c.name) ? 'Added by ' + esc(by) : '', x.late ? 'Added later' : '', x.waiting ? 'On this device, goes up when the signal is back' : '', x.archivedAt ? 'Archived' : ''].filter(Boolean).join(' · ')
    + (own && !x.waiting ? ' <button type="button" class="lk q" data-aw-arc="' + esc(x.id) + '" data-on="' + (x.archivedAt ? '' : '1') + '">' + (x.archivedAt ? 'Bring back' : 'Archive') + '</button>' : '') + '</div></div>';
}
function boxHtml(t){
  var L = mine(t), V = C.versions(all()), k = s(t.leadId || t.pid), on = L.filter(function(x){ return !x.archivedAt; }), off = L.length - on.length, show = OLD[k] ? L : on;
  return '<button type="button" class="gcaw-add" data-aw-open="' + esc(k) + '" data-aw-t="' + (t.leadId ? 'lead' : 'job') + '">➕ Add takeoff / AI work</button>' + show.slice(0, 40).map(function(x){ return rowHtml(x, V); }).join('') + (off ? '<button type="button" class="lk q" data-aw-old="' + esc(k) + '">' + (OLD[k] ? 'Hide archived' : 'Show archived (' + off + ')') + '</button>' : '');
}
function fill(e, t){ var h = boxHtml(t); if (e.__h !== h) { e.__h = h; e.innerHTML = h; } }
function mk(id, tag){ var e = D.createElement(tag || 'div'); e.id = id; e.className = 'gcaw-box'; e.setAttribute('data-gc-keep', '1'); return e; }
function gone(id){ var e = D.getElementById(id); if (e) e.remove(); }
function paint(){
  try {
    var dr = D.getElementById('gcl-drawer'), pg = D.querySelector('#gc-ps-page[data-ps="lead"] [data-ps-fulllead]'), jd = D.getElementById('_gcJobDash'), jw = D.getElementById('gc-job-widgets'); if (!dr && !pg && !jd && !jw) return;
    if (!can()) { ['gc-aiw-lead', 'gc-aiw-ps', 'gc-aiw-job', 'gc-aiw-desk'].forEach(gone); return; }
    css(); var key = [dr && W._gcLeadsHub && W._gcLeadsHub.ui && s((W._gcLeadsHub.ui() || {}).open), pg && pg.getAttribute('data-ps-fulllead'), jd && s(jd.getAttribute('data-gcfp')), jw && 'd'].join('|'); if (key !== S.key) { S.key = key; load(false); }   /* a lead or job was opened */
    if (dr) { var H = W._gcLeadsHub, id = s(H && H.ui && H.ui() && H.ui().open), e = D.getElementById('gc-aiw-lead'); if (id && lead(id)) { if (!e || e.parentNode !== dr) { if (e) e.remove(); e = mk('gc-aiw-lead', 'section'); var st = dr.querySelector('[data-lps="status"]'); if (st && st.parentNode === dr) dr.insertBefore(e, st); else dr.appendChild(e); } fill(e, { leadId: id }); } }
    if (pg) { var l = s(pg.getAttribute('data-ps-fulllead')), f = D.getElementById('gc-aiw-ps'); if (l) { if (!f || f.nextElementSibling !== pg && f.parentNode !== pg.parentNode) { if (f) f.remove(); f = mk('gc-aiw-ps'); pg.insertAdjacentElement('beforebegin', f); } fill(f, { leadId: l }); } }
    if (jd) { var b = jd.querySelector('.gcfp-body'), pid = b && (s(jd.getAttribute('data-gcfp')) || s((b.querySelector('.gc-fs-job') || jd).getAttribute('data-fs-pid')) || s(W._gcCurrentJob && W._gcCurrentJob.id)), g = D.getElementById('gc-aiw-job');
      if (b && pid && job(pid)) { if (!g || g.parentNode !== b) { if (g) g.remove(); g = mk('gc-aiw-job'); g.classList.add('gc-fs-show'); var J = b.querySelector(':scope > .gc-fs-job'); if (J) J.insertAdjacentElement('afterend', g); else b.appendChild(g); } fill(g, { pid: pid }); } }
    if (jw) { var bar = jw.querySelector(':scope > .gc-a8-bar[data-pid]:not(#gc-a8-admin)'), p = bar && s(bar.getAttribute('data-pid')); if (p) {
      if (!bar.querySelector(':scope > [data-mkt2="aiwork"]')) { var w = D.createElement('span'); w.setAttribute('data-mkt2', 'aiwork'); w.style.display = 'contents'; w.innerHTML = '<button type="button" data-aw-open="' + esc(p) + '" data-aw-t="job">➕ Add takeoff / AI work</button>'; bar.appendChild(w); }
      var q = D.getElementById('gc-aiw-desk'), n = mine({ pid: p }).length; if (!n) { if (q) q.remove(); } else { if (!q || q.parentNode !== jw) { if (q) q.remove(); q = mk('gc-aiw-desk'); q.classList.add('gcjp2-inl'); jw.appendChild(q); } fill(q, { pid: p }); } } }
  } catch (e) { warn(e); }
}

/* ══════════ the form ══════════ */
var F = null, TK = 'gc_aiwork_tool';
function lastTool(){ var t = ''; try { t = localStorage.getItem(TK) || ''; } catch (e) {} return C.TOOLS[t] ? t : 'claude'; }
function newId(){ var a = new Uint8Array(12), i, o = 'i'; try { W.crypto.getRandomValues(a); } catch (e) { for (i = 0; i < 12; i++) a[i] = Math.random() * 256; } for (i = 0; i < 12; i++) o += (a[i] < 16 ? '0' : '') + a[i].toString(16); return o; }
function sheet(id, label){ var o = D.getElementById(id); if (o) o.remove(); o = D.createElement('div'); o.id = id; o.className = 'gcaw-sh'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(k){ o.setAttribute(k, '1'); }); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', label);
  o.addEventListener('click', function(e){ if (e.target === o) shut(o); }); css(); D.body.appendChild(o); return o; }
function shut(o){ if (!o) return; if (o.__busy) return; o.remove(); if (o.id === 'gcaw-form') F = null; else P = null; }
function chips(k, M, v){ return '<div class="gcaw-ch" role="radiogroup">' + Object.keys(M).map(function(x){ return '<button type="button" role="radio" aria-checked="' + (x === v) + '" data-aw-' + k + '="' + x + '">' + M[x] + '</button>'; }).join('') + '</div>'; }
function open(t){
  if (!can()) { toast('Takeoffs and AI work are for people who estimate.'); return null; }
  t = t || {}; var l = lead(t.leadId), p = job(t.pid); if (!l && !p && t.leadId) { p = job(t.leadId); l = null; } if (!l && !p && t.pid) l = lead(t.pid);
  F = { id: newId(), t: l ? { leadId: s(l.id), pid: s(p && p.id) } : p ? { leadId: '', pid: s(p.id) } : null, kind: C.KINDS[t.kind] ? t.kind : 'takeoff', tool: lastTool(), day: today(), files: [], text: '', of: null, find: '', guess: null };
  var o = sheet('gcaw-form', 'Add takeoff / AI work');
  o.innerHTML = '<div class="gcaw-c"><div class="gcaw-hd"><h3>Add takeoff / AI work</h3><button type="button" class="x" data-aw-x aria-label="Close">✕</button></div>'
    + '<div data-aw-s="lead"></div><div class="gcaw-l">What it is</div><div data-aw-s="kind"></div><div class="gcaw-l">Made with</div><div data-aw-s="tool"></div>'
    + '<label class="gcaw-drop" data-aw-drop><input type="file" multiple accept=".xlsx,.xls,.xlsm,.csv,.pdf,.doc,.docx,.txt,.rtf,image/*" aria-label="Add the file"><b>📎 Add the file</b><span>Excel, PDF, Word, CSV or a picture. Several is fine.</span></label><div data-aw-s="files"></div>'
    + '<textarea data-aw-text rows="2" aria-label="Or paste the result" placeholder="Or paste the result here"></textarea><div class="gcaw-n">Don\'t make the chat public. Add the file instead.</div>'
    + '<div class="gcaw-two"><label>Day it was done<input type="date" data-aw-day max="' + today() + '" value="' + today() + '"></label><div data-aw-s="ver"></div></div>'
    + '<div data-aw-s="say" class="gcaw-say" role="status"></div><button type="button" class="gcaw-b go" data-aw-save>Save</button><button type="button" class="gcaw-b" data-aw-past>📂 Bring in my past chats</button></div>';
  o.addEventListener('change', onChange); o.addEventListener('input', onInput); drops(o); draw(); load(false); return o;
}
function part(o, k){ return o && o.querySelector('[data-aw-s="' + k + '"]'); }
function set(e, h){ if (e && e.__h !== h) { e.__h = h; e.innerHTML = h; } }
function formEl(){ return D.getElementById('gcaw-form'); }
function say(o, t, bad){ var e = part(o, 'say'); if (e) { e.textContent = t || ''; e.classList.toggle('bad', !!bad); } }
function choices(find){   /* leads first, then jobs without one; mine first */
  var q = low(find).split(/\s+/).filter(Boolean), m = low(me().name), out = [];
  records().forEach(function(r){ var h = low(r.name + ' ' + r.company + ' ' + r.address); if (q.some(function(w){ return h.indexOf(w) < 0; })) return; var c = credit(r.t, today()).name; if (!q.length && (low(c) !== m || r.closed)) return; out.push({ r: r, c: c, k: (low(c) === m ? 0 : 1) + (r.closed ? 2 : 0) }); });
  return out.sort(function(a, b){ return a.k - b.k || (a.r.at < b.r.at ? 1 : -1); }).slice(0, 6);
}
function records(){
  var out = [], has = {};
  arr(crm().leads).forEach(function(l){ if (!l || !s(l.id) || l.deleted === true) return; has[s(l.id)] = 1; out.push({ id: s(l.id), t: { leadId: s(l.id), pid: s(l.pid || l.projectId || l.convertedTo) }, name: nm(l), company: s(l.company || l.dueToCompany || l.gc), address: s(l.address || l.addr || l.location), at: s(l.createdAt || l.date || l.updatedAt), closed: /lost|dead|declin|no.?bid/i.test(s(l.stage) + ' ' + s(l.status)) }); });
  arr(crm().projects).forEach(function(p){ if (!p || !s(p.id) || p.deleted === true || has[s(p.leadId || p.fromLeadId)]) return; out.push({ id: s(p.id), t: { leadId: '', pid: s(p.id) }, name: nm(p), company: s(p.client || p.customer), address: s(p.address || p.location), at: s(p.createdAt || p.updatedAt), closed: false, isJob: true }); });
  return out;
}
function leadHtml(){
  if (F.t) { var x = tied(F.t); return '<div class="gcaw-lead"><b>' + esc(nm(x.l || x.p) || 'This job') + '</b> <button type="button" class="lk" data-aw-chg>Change</button><div class="gcaw-n">' + countsLine(F.t, F.day) + '</div></div>'; }
  return '<input type="search" class="gcaw-find" data-aw-find value="' + esc(F.find) + '" placeholder="Which lead or job? Name or address" aria-label="Which lead or job"><div data-aw-s="hits"></div>';
}
function hitsHtml(){
  var g = F.guess && !F.find ? '<button type="button" class="gcaw-hit g" data-aw-pick="' + esc(F.guess.id) + '">Is it <b>' + esc(F.guess.name) + '</b>?<small>' + esc(F.guess.address) + '</small></button>' : '', L = choices(F.find);
  return g + L.filter(function(h){ return !F.guess || F.find || h.r.id !== F.guess.id; }).map(function(h){ return '<button type="button" class="gcaw-hit" data-aw-pick="' + esc(h.r.id) + '"><b>' + esc(h.r.name || 'No name') + '</b><small>' + esc([h.r.address, h.c ? 'Estimator: ' + h.c : 'No estimator'].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') + (!L.length && F.find ? '<div class="gcaw-n">Nothing found.</div>' : '');
}
function before(){   /* the same kind of work already on this lead: this one is its next version */
  if (!F.t) return []; var g = {}, V = C.versions(all()); mine(F.t).forEach(function(x){ if (x.archivedAt || x.kind !== F.kind) return; var k = s(x.of) || x.id; if (!g[k]) g[k] = { k: k, v: 0, day: x.day }; });
  all().forEach(function(x){ var k = s(x.of) || x.id; if (g[k]) g[k].v = Math.max(g[k].v, V[x.id] || 1); }); return Object.keys(g).map(function(k){ return g[k]; });
}
function draw(){
  var o = formEl(); if (!o || !F) return;
  var ae = D.activeElement; if (!(ae && ae.hasAttribute && ae.hasAttribute('data-aw-find') && !F.t)) set(part(o, 'lead'), leadHtml()); set(part(o, 'hits'), F.t ? '' : hitsHtml());
  set(part(o, 'kind'), chips('kind', C.KINDS, F.kind)); set(part(o, 'tool'), chips('tool', C.TOOLS, F.tool));
  set(part(o, 'files'), F.files.map(function(f, i){ return '<div class="gcaw-f">📄 ' + esc(f.name) + ' <button type="button" class="lk" data-aw-rm="' + i + '" aria-label="Take out ' + esc(f.name) + '">Take out</button></div>'; }).join(''));
  var B = before(); if (F.of === null || (F.of && !B.some(function(b){ return b.k === F.of; }))) F.ofNow = B[0] ? B[0].k : ''; else F.ofNow = F.of;
  set(part(o, 'ver'), B.length ? '<label>New or next version<select data-aw-of>' + B.map(function(b){ return '<option value="' + esc(b.k) + '"' + (b.k === F.ofNow ? ' selected' : '') + '>Version ' + (b.v + 1) + ' of the ' + esc(low(C.KINDS[F.kind])) + ' of ' + esc(nice(b.day)) + '</option>'; }).join('') + '<option value=""' + (F.ofNow ? '' : ' selected') + '>A separate one</option></select></label>' : '');
}
function addFiles(L){
  var big = 0; arr([].slice.call(L || [])).forEach(function(f){ if (!f || !f.size) return; if (f.size > 50 * 1048576) { big++; return; } if (F.files.length < 20) F.files.push(f); });
  say(formEl(), big ? 'A file can be 50 MB at most.' : '', !!big); guess(); draw();
}
function guess(){ if (F.t) return; var ix = C.index(records()), t = F.files.map(function(f){ return f.name.replace(/\.[a-z0-9]+$/i, ''); }).concat([F.text.slice(0, 300)]), i, m; F.guess = null; for (i = 0; i < t.length && !F.guess; i++) { m = C.match(t[i], ix); if (m.best) F.guess = m.best; } }
function drops(o){
  var z = o.querySelector('[data-aw-drop]'); ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function(k){ o.addEventListener(k, function(e){ e.preventDefault(); e.stopPropagation(); if (z) z.classList.toggle('on', k === 'dragenter' || k === 'dragover'); if (k === 'drop' && e.dataTransfer && e.dataTransfer.files.length) { if (o.id === 'gcaw-form') addFiles(e.dataTransfer.files); else readFile(e.dataTransfer.files[0]); } }); });
}
function onChange(e){
  var t = e.target; if (!F) return;
  if (t.type === 'file') { addFiles(t.files); t.value = ''; } else if (t.hasAttribute('data-aw-day')) { F.day = C.isDay(t.value) && t.value <= today() ? t.value : today(); if (F.day !== t.value) t.value = F.day; draw(); } else if (t.hasAttribute('data-aw-of')) { F.of = t.value; draw(); }
}
function onInput(e){ var t = e.target; if (!F) return; if (t.hasAttribute('data-aw-text')) { F.text = t.value; if (!F.t) { guess(); set(part(formEl(), 'hits'), hitsHtml()); } } else if (t.hasAttribute('data-aw-find')) { F.find = t.value; set(part(formEl(), 'hits'), hitsHtml()); } }
function keepFile(f, name){ if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file storage is still loading. Try again in a moment.')); return Promise.resolve(W._gcStoreFile(f, { kind: 'doc', name: name || f.name })).then(function(m){ if (!m || !m.ref) throw new Error('The file was not kept. Try again.'); return { ref: m.ref, name: m.name || name || f.name, type: m.type, size: m.size, hash: m.hash }; }); }
function plain(name, text){ return new Blob([text], { type: 'text/plain' }); }
function save(){
  var o = formEl(), t = s(F.text), link = /^https?:\/\/\S+$/i.test(t) ? t.replace(/^http:/i, 'https:') : ''; if (!o || o.__busy) return;
  if (!F.t) { say(o, 'Pick the lead or job first.', true); return; } if (!F.files.length && !t) { say(o, 'Add the file or paste the result.', true); return; }
  var b = o.querySelector('[data-aw-save]'), f0 = F, x = tied(F.t); o.__busy = true; b.disabled = true; b.textContent = 'Saving…'; say(o, '');
  var end = function(m){ o.__busy = false; b.disabled = false; b.textContent = 'Save'; if (m) say(o, m, true); };
  f0.files.reduce(function(P, f){ return P.then(function(L){ return keepFile(f).then(function(m){ L.push(m); return L; }); }); }, Promise.resolve([])).then(function(L){
    if (!t || link) return L; var n = (C.clean(nm(x.l || x.p), 60) || 'Work') + ' ' + low(C.KINDS[f0.kind]) + ' ' + f0.day + (f0.ofNow ? ' version ' + ((before().filter(function(q){ return q.k === f0.ofNow; })[0] || { v: 1 }).v + 1) : '') + '.txt'; return keepFile(plain(n, f0.text), n).then(function(m){ L.push(m); return L; });
  }).then(function(L){
    var h = {}; mine(f0.t).forEach(function(y){ if (!y.archivedAt) arr(y.files).forEach(function(q){ h[q.hash || q.ref] = y; }); }); var dup = L.length && !link && L.every(function(q){ return h[q.hash || q.ref]; }) ? h[L[0].hash || L[0].ref] : null;
    if (dup) { end('This file is already here, from ' + nice(dup.day) + '. It is not added twice.'); return; }
    var c = credit(f0.t, f0.day), it = { id: f0.id, kind: f0.kind, tool: f0.tool, source: f0.files.length ? 'file' : link ? 'link' : 'pasted', title: '', day: f0.day, savedAt: new Date().toISOString(), late: f0.day < today(), leadId: f0.t.leadId, pid: f0.t.pid, leadName: nm(x.l || x.p), of: f0.ofNow || '', files: L, link: link, credit: { name: c.name } };
    try { localStorage.setItem(TK, f0.tool); } catch (e) {}
    return keep([it]).then(flush).then(function(r){
      var bad = r.bad.filter(function(y){ return y.id === it.id; })[0]; if (bad || r.stop) { drop([it.id]); end(bad ? bad.error : r.stop); return; }
      o.__busy = false; shut(o); paint(); toast(S.q.some(function(y){ return y.id === it.id; }) ? 'Saved on this device. It goes up when the signal is back.' : 'Saved on ' + (it.leadName || 'the job') + '.');
    });
  }).then(null, function(e){ warn(e); end(s(e && e.message) || 'It was not saved. Try again.'); });
}

/* ══════════ past chats ══════════ */
var P = null, CAP = 40;
function people(){ var u = me(), h = {}, L = users().filter(function(x){ try { return W._gcPickRoles && W._gcPickRoles.canEstimate ? W._gcPickRoles.canEstimate(x) : /estimat|project manager|admin|owner/i.test(s(x.role)); } catch (e) { return false; } }).filter(function(x){ return h[low(x.name)] ? false : (h[low(x.name)] = 1); });
  if (!L.some(function(x){ return low(x.email) === u.email; })) L.push(u); return L.sort(function(a, b){ return (/estimat/i.test(b.role) ? 1 : 0) - (/estimat/i.test(a.role) ? 1 : 0) || (s(a.name) < s(b.name) ? -1 : 1); }); }
function past(){
  if (!can()) return null; var f = formEl(); if (f) { if (f.__busy) return null; shut(f); }
  var u = me(), L = admin() ? people() : [u], who = admin() ? L.filter(function(x){ return /estimat/i.test(x.role); })[0] || L[0] : u;
  P = { who: { name: s(who.name), email: low(who.email) }, from: C.dayOf(Date.now() - 31 * 864e5), to: today(), file: null, chats: null, rows: {}, more: {}, run: 0 };
  var o = sheet('gcaw-past', 'Bring in my past chats');
  o.innerHTML = '<div class="gcaw-c w"><div class="gcaw-hd"><h3>Bring in my past chats</h3><button type="button" class="x" data-aw-x aria-label="Close">✕</button></div>'
    + '<div class="gcaw-n">In Claude or ChatGPT: Settings, then Export data. They e-mail you a zip. Add it here. It is read on this device only. Nothing is sent until you tick a chat and press Save.</div>'
    + '<div class="gcaw-two">' + (L.length > 1 ? '<label>Whose work<select data-aw-who>' + L.map(function(x){ return '<option value="' + esc(x.email || x.name) + '"' + (low(x.email) === P.who.email && s(x.name) === P.who.name ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' : '') + '<label>From<input type="date" data-aw-from value="' + P.from + '" max="' + today() + '"></label><label>To<input type="date" data-aw-to value="' + P.to + '" max="' + today() + '"></label></div>'
    + '<label class="gcaw-drop s" data-aw-drop><input type="file" accept=".zip,.json,application/zip,application/json" aria-label="Add the export file"><b>📎 Add the export file</b><span>The zip, or conversations.json</span></label>'
    + '<div data-aw-s="say" class="gcaw-say" role="status"></div><div data-aw-s="list"></div><div class="gcaw-foot" hidden><button type="button" class="gcaw-b go" data-aw-psave>Save</button></div></div>';
  o.addEventListener('change', pChange); drops(o); load(false); return o;
}
function pEl(){ return D.getElementById('gcaw-past'); }
function readFile(f){
  var o = pEl(); if (!o || !P || !f || o.__busy) return; P.file = f; P.chats = null; P.rows = {}; P.more = {}; var run = ++P.run, me0 = P; set(part(o, 'list'), ''); o.querySelector('.gcaw-foot').hidden = true; say(o, 'Reading on this device…');
  var lastP = -1; C.readExport(f, { from: P.from, to: P.to, progress: function(x){ var n = Math.floor(x * 100); if (P !== me0 || me0.run !== run || n === lastP) return; lastP = n; say(o, 'Reading on this device… ' + n + '%'); } }).then(function(r){
    if (P !== me0 || me0.run !== run) return; return load(false).then(function(){ if (P !== me0 || me0.run !== run) return; P.chats = r.chats; sortOut(); drawPast();
      say(o, (r.chats.length ? r.chats.length + ' of ' + r.all + ' chats are in these days.' : 'No chats in these days. There are ' + r.all + ' in the file.') + (r.cut ? ' The file stops in the middle: ask for a new export if one is missing.' : '') + (r.skipped ? ' ' + r.skipped + ' was too large to read.' : ''), r.cut); });
  }, function(e){ if (P !== me0 || me0.run !== run) return; warn(e); say(o, e && e.plain ? e.message : 'This file could not be read. Download it again and try once more.', true); });
}
function sortOut(){   /* the first suggestion for every chat */
  var R = records(), ix = C.index(R), by = {}; R.forEach(function(r){ by[r.id] = r; }); P.rec = by; P.rows = {};
  P.chats.forEach(function(c){
    var m = C.match(c.title, ix), L = m.best ? [m.best].concat(m.same) : [], mineL = L.filter(function(r){ return low(credit(r.t, c.last).name) === low(P.who.name); }), r = mineL[0] || L[0] || null, old = S.by[c.id];
    if (old && !old.archivedAt) { r = by[s(old.leadId)] || by[s(old.pid)] || r; }
    var isMine = r && low(credit(r.t, c.last).name) === low(P.who.name), same = !!(old && !old.archivedAt && old.chat && old.chat.messages >= c.messages);
    P.rows[c.id] = { c: c, r: r, two: L.length > 1 && !old, old: !!(old && !old.archivedAt), same: same, on: !!(isMine && L.length === 1 && !same) || !!(isMine && old && !old.archivedAt && !same), kind: old && !old.archivedAt ? old.kind : C.kindOf(c.title), att: false, work: C.workish(c.title) };
  });
}
function groupsOf(){
  var G = [{ k: 'me', t: 'Assigned to ' + P.who.name, L: [] }], no = { k: 'no', t: 'No match, not counted', L: [] }, un = { k: 'un', t: 'Nobody assigned there, not counted', L: [] }, h = {};
  P.chats.forEach(function(c){ var x = P.rows[c.id]; if (!x.r) { no.L.push(x); return; } var n = credit(x.r.t, c.last).name; if (!n) un.L.push(x); else if (low(n) === low(P.who.name)) G[0].L.push(x); else { if (!h[low(n)]) { h[low(n)] = { k: 'p:' + low(n), t: 'Assigned to ' + n + ', counts for ' + n, L: [] }; G.push(h[low(n)]); } h[low(n)].L.push(x); } });
  no.L.sort(function(a, b){ return (b.work ? 1 : 0) - (a.work ? 1 : 0); }); return G.concat([un, no]).filter(function(g){ return g.L.length || g.k === 'me'; });
}
function rowP(x){
  var c = x.c, r = x.r, id = esc(c.id);
  return '<div class="gcaw-p' + (x.on ? ' on' : '') + '"><label class="ck"><input type="checkbox" data-aw-on="' + id + '"' + (x.on ? ' checked' : '') + (r ? '' : ' disabled') + ' aria-label="Bring in ' + esc(c.title) + '"></label><div class="m"><div class="t"><b>' + esc(c.title) + '</b> <span>' + esc(nice(c.first)) + (c.last !== c.first ? ' – ' + esc(nice(c.last)) : '') + ' · ' + C.TOOLS[c.tool] + ' · ' + msgs(c.messages) + '</span></div>'
    + '<div class="d">' + (r ? '→ ' + esc(r.name) + (r.address ? ', ' + esc(r.address) : '') : 'Pick the lead to count it') + ' <button type="button" class="lk" data-aw-pl="' + id + '">' + (r ? 'Change' : 'Pick lead') + '</button>' + (x.two ? ' <b class="w">More than one lead fits. Check it.</b>' : '') + (x.old ? ' <b class="k">' + (x.same ? 'Already in' : 'Already in, longer now') + '</b>' : '') + '</div>'
    + (x.find != null ? '<input type="search" class="gcaw-find" data-aw-pf="' + id + '" value="' + esc(x.find) + '" placeholder="Name or address" aria-label="Find the lead"><div data-aw-ph="' + id + '">' + pHits(x) + '</div>' : '')
    + (x.on ? '<div class="o"><select data-aw-pk="' + id + '" aria-label="What it is">' + Object.keys(C.KINDS).map(function(k){ return '<option value="' + k + '"' + (k === x.kind ? ' selected' : '') + '>' + C.KINDS[k] + '</option>'; }).join('') + '</select><label><input type="checkbox" data-aw-pa="' + id + '"' + (x.att ? ' checked' : '') + '> Attach the chat text</label></div>' : '') + '</div></div>';
}
function pHits(x){ return choices(x.find).map(function(h){ return '<button type="button" class="gcaw-hit" data-aw-pp="' + esc(x.c.id) + '" data-r="' + esc(h.r.id) + '"><b>' + esc(h.r.name || 'No name') + '</b><small>' + esc([h.r.address, h.c ? 'Estimator: ' + h.c : 'No estimator'].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') || '<div class="gcaw-n">Nothing found.</div>'; }
function drawPast(){
  var o = pEl(); if (!o || !P || !P.chats) return; var n = 0; P.chats.forEach(function(c){ if (P.rows[c.id].on) n++; });
  set(part(o, 'list'), P.chats.length ? groupsOf().map(function(g){ var all = P.more[g.k], L = all ? g.L : g.L.slice(0, CAP); return '<div class="gcaw-g" data-aw-g="' + esc(g.k) + '"><h4>' + esc(g.t) + ' (' + g.L.length + ')</h4>' + (L.map(rowP).join('') || '<div class="gcaw-n">None in these days.</div>') + (g.L.length > L.length ? '<button type="button" class="lk" data-aw-all="' + esc(g.k) + '">Show all ' + g.L.length + '</button>' : '') + '</div>'; }).join('') : '');
  var f = o.querySelector('.gcaw-foot'), b = f.querySelector('button'); f.hidden = !P.chats.length; b.disabled = !n; b.textContent = n ? 'Save ' + n + (n === 1 ? ' chat' : ' chats') : 'Tick the chats to save';
}
function pChange(e){
  var t = e.target, k; if (!P) return;
  if (t.type === 'file') { var f = t.files && t.files[0]; t.value = ''; readFile(f); return; }
  if (t.hasAttribute('data-aw-who')) { var u = people().filter(function(x){ return (x.email || x.name) === t.value; })[0]; if (u) P.who = { name: s(u.name), email: low(u.email) }; if (P.chats) { sortOut(); drawPast(); } return; }
  if (t.hasAttribute('data-aw-from') || t.hasAttribute('data-aw-to')) { k = t.hasAttribute('data-aw-from') ? 'from' : 'to'; if (C.isDay(t.value)) { P[k] = t.value; if (P.from > P.to) say(pEl(), 'The first day is after the last day.', true); else if (P.file) readFile(P.file); } return; }
  if ((k = t.getAttribute('data-aw-on'))) { P.rows[k].on = t.checked; drawPast(); } else if ((k = t.getAttribute('data-aw-pk'))) P.rows[k].kind = t.value; else if ((k = t.getAttribute('data-aw-pa'))) P.rows[k].att = t.checked;
}
D.addEventListener('input', function(e){ var t = e.target, k = t && t.getAttribute && t.getAttribute('data-aw-pf'); if (!k || !P || !P.rows[k]) return; P.rows[k].find = t.value; var h = pEl().querySelector('[data-aw-ph="' + k + '"]'); if (h) h.innerHTML = pHits(P.rows[k]); });
function savePast(){
  var o = pEl(); if (!o || o.__busy) return; var L = P.chats.map(function(c){ return P.rows[c.id]; }).filter(function(x){ return x.on && x.r; }), b = o.querySelector('[data-aw-psave]'), p0 = P; if (!L.length) return;
  o.__busy = true; b.disabled = true; b.textContent = 'Saving…'; var at = new Date().toISOString(), want = L.filter(function(x){ return x.att; }).map(function(x){ return x.c.id; });
  C.readText(p0.file, want).then(function(T){ return L.reduce(function(Q, x){ return Q.then(function(out){
    var tx = T[x.c.id], n = (x.c.title.replace(/[\\\/:*?"<>|]+/g, ' ').slice(0, 80) || 'Chat') + '.txt'; return (tx ? keepFile(plain(n, tx), n).then(function(m){ return [m]; }) : Promise.resolve([])).then(function(fs){
      out.push({ id: x.c.id, kind: x.kind, tool: x.c.tool, source: 'chat', title: x.c.title, day: x.c.last, savedAt: at, late: x.c.last < today(), leadId: x.r.t.leadId, pid: x.r.t.pid, leadName: x.r.name, files: fs, chat: { first: x.c.first, last: x.c.last, messages: x.c.messages }, person: p0.who, credit: { name: credit(x.r.t, x.c.last).name } }); return out; });
  }); }, Promise.resolve([])); }).then(keep).then(flush).then(function(r){
    o.__busy = false; var left = S.q.length, bad = r.bad.length || r.stop; paint();
    if (bad) { say(o, r.stop || r.bad[0].error, true); sortOut(); drawPast(); return; }
    shut(o); toast(left ? 'Saved on this device. It goes up when the signal is back.' : (L.length === 1 ? '1 chat saved.' : L.length + ' chats saved.') + (r.again ? ' ' + r.again + ' were here already.' : ''));
  }).then(null, function(e){ o.__busy = false; warn(e); say(o, s(e && e.message) || 'It was not saved. Try again.', true); drawPast(); });
}

/* ── taps ── */
W.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var b = t.closest('.gcaw-box button,.gcaw-sh button,[data-aw-open]'); if (!b) return; var k, x;
  ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  if ((k = b.getAttribute('data-aw-open')) != null) { open(b.getAttribute('data-aw-t') === 'job' ? { pid: k } : { leadId: k }); return; }
  if ((k = b.getAttribute('data-aw-file'))) { try { W._gcOpenRef(k, b.getAttribute('data-aw-name')); } catch (e) { toast('The file could not be opened.'); } return; }
  if ((k = b.getAttribute('data-aw-old'))) { OLD[k] = !OLD[k]; paint(); return; }
  if ((k = b.getAttribute('data-aw-arc'))) { b.disabled = true; api({ action: 'archive', id: k, on: b.getAttribute('data-on') === '1' }).then(function(j){ put([j.item]); paint(); toast(j.item.archivedAt ? 'Archived. It no longer counts.' : 'Back in the list.'); }, function(e){ b.disabled = false; toast(s(e.message) || 'It could not be changed just now.'); }); return; }
  var sh = b.closest('.gcaw-sh'); if (!sh) return;
  if (b.hasAttribute('data-aw-x')) { shut(sh); return; }
  if (sh.__busy) return;
  if (sh.id === 'gcaw-form' && F) {
    if ((k = b.getAttribute('data-aw-kind'))) { F.kind = k; F.of = null; draw(); } else if ((k = b.getAttribute('data-aw-tool'))) { F.tool = k; draw(); }
    else if ((k = b.getAttribute('data-aw-rm')) != null) { F.files.splice(+k, 1); draw(); } else if (b.hasAttribute('data-aw-chg')) { F.t = null; F.of = null; F.find = ''; guess(); draw(); }
    else if ((k = b.getAttribute('data-aw-pick'))) { x = records().filter(function(r){ return r.id === k; })[0]; if (x) { F.t = { leadId: x.t.leadId, pid: x.t.pid }; F.of = null; if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); say(sh, ''); draw(); } }
    else if (b.hasAttribute('data-aw-past')) past(); else if (b.hasAttribute('data-aw-save')) save();
  } else if (P) {
    if (b.hasAttribute('data-aw-psave')) savePast(); else if ((k = b.getAttribute('data-aw-all'))) { P.more[k] = 1; drawPast(); }
    else if ((k = b.getAttribute('data-aw-pl'))) { x = P.rows[k]; x.find = x.find == null ? '' : null; drawPast(); x = sh.querySelector('[data-aw-pf="' + k + '"]'); if (x) x.focus(); }
    else if ((k = b.getAttribute('data-aw-pp'))) { x = P.rows[k]; x.r = P.rec[b.getAttribute('data-r')] || x.r; x.find = null; x.two = false; x.on = true; drawPast(); }
  }
}, true);
D.addEventListener('keydown', function(e){ if (e.key !== 'Escape') return; var o = pEl() || formEl(); if (o) { e.stopPropagation(); shut(o); } }, true);

function css(){
  if (D.getElementById('gcaw-css')) return; var e = D.createElement('style'), f = 'Inter,-apple-system,Arial,sans-serif'; e.id = 'gcaw-css'; e.setAttribute('data-gc-keep', '1');
  e.textContent = '.gcaw-box{margin:10px 0;color:#111827;font:400 14px/1.4 ' + f + '}#gcl-drawer[data-lp]>#gc-aiw-lead{order:4;padding:10px 16px!important}.gcaw-add,.gcaw-b{display:block;width:100%;min-height:48px;padding:8px 14px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px ' + f + ';cursor:pointer;box-sizing:border-box}'
    + '.gcaw-r{padding:8px 2px;border-top:1px solid #e5e7eb}.gcaw-add+.gcaw-r{border-top:0}.gcaw-r.old{opacity:.6}.gcaw-r .d{color:#4b5563;font-size:13px;overflow-wrap:anywhere}.gcaw-box .lk,.gcaw-sh .lk{display:inline-block;border:0;background:none;padding:6px 4px;margin:-4px 0;color:#0f766e;font:600 13px ' + f + ';text-decoration:underline;cursor:pointer;overflow-wrap:anywhere;text-align:left}.gcaw-box .lk.q{color:#6b7280}'
    + '.gcaw-sh{position:fixed;inset:0;z-index:2147483210;display:flex;align-items:center;justify-content:center;background:rgba(17,24,39,.45)}.gcaw-c{width:min(560px,100vw - 24px);max-height:calc(100vh - 40px);overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;border-radius:16px;padding:16px 18px;box-sizing:border-box;color:#111827;font:400 15px/1.4 ' + f + ';box-shadow:0 20px 60px rgba(0,0,0,.25)}.gcaw-c.w{width:min(820px,100vw - 24px)}'
    + '.gcaw-hd{display:flex;align-items:center;gap:10px}.gcaw-hd h3{flex:1;margin:0;font:800 19px ' + f + ';color:#111827}.gcaw-hd .x{width:44px;height:44px;border:0;background:none;font-size:18px;color:#374151;cursor:pointer}.gcaw-l,.gcaw-two label{margin:10px 0 4px;font:700 13px ' + f + ';color:#374151}.gcaw-n{color:#4b5563;font-size:13px;margin:4px 0}.gcaw-lead{background:#f3f4f6;border-radius:12px;padding:8px 12px;margin:6px 0}'
    + '.gcaw-ch{display:flex;flex-wrap:wrap;gap:6px}.gcaw-ch button{min-height:40px;padding:6px 14px;border:1px solid #d1d5db;border-radius:20px;background:#fff;color:#111827;font:600 14px ' + f + ';cursor:pointer}.gcaw-ch [aria-checked=true]{background:#111827;border-color:#111827;color:#fff}'
    + '.gcaw-drop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:92px;margin:14px 0 6px;border:2px dashed #9ca3af;border-radius:14px;background:#f9fafb;text-align:center;cursor:pointer;color:#111827}.gcaw-drop.s{min-height:70px}.gcaw-drop.on{border-color:#0f766e;background:#f0fdfa}.gcaw-drop span{font-size:13px;color:#4b5563}.gcaw-drop input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.gcaw-f{padding:3px 0;font-size:14px;overflow-wrap:anywhere}'
    + '.gcaw-c textarea,.gcaw-c select,.gcaw-c input[type=date],.gcaw-find{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #9ca3af;border-radius:12px;background:#fff;color:#111827;font:400 16px/1.35 ' + f + '}.gcaw-find{margin:6px 0}.gcaw-hit{display:block;width:100%;text-align:left;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#111827;padding:8px 12px;margin:0 0 5px;font:400 15px ' + f + ';cursor:pointer;min-height:44px}.gcaw-hit.g{border-color:#0f766e;background:#f0fdfa}.gcaw-hit small{display:block;color:#4b5563;font-size:12px}'
    + '.gcaw-two{display:flex;gap:10px;flex-wrap:wrap}.gcaw-two>*{flex:1 1 150px;min-width:0}.gcaw-two label{display:block}.gcaw-two label>*{margin-top:4px}.gcaw-two>:empty{display:none}.gcaw-say{min-height:20px;margin:8px 0;font-weight:700;color:#0f766e}.gcaw-say.bad{color:#b91c1c}.gcaw-b{margin-top:8px}.gcaw-b.go{background:#b91c1c;border-color:#b91c1c;color:#fff}.gcaw-b:disabled{opacity:.5;cursor:default}'
    + '.gcaw-g h4{margin:14px 0 4px;font:800 15px ' + f + ';color:#111827}.gcaw-p{display:flex;gap:6px;border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;margin:0 0 6px}.gcaw-p.on{border-color:#0f766e;background:#f0fdfa}.gcaw-p .ck{display:flex;align-items:flex-start;justify-content:center;width:34px;min-height:40px;padding-top:3px}.gcaw-p input[type=checkbox]{width:20px;height:20px;margin:0;accent-color:#0f766e}.gcaw-p .m{flex:1;min-width:0;overflow-wrap:anywhere}.gcaw-p .t span,.gcaw-p .d{color:#4b5563;font-size:13px}.gcaw-p .w{color:#92400e}.gcaw-p .k{color:#374151}'
    + '.gcaw-p .o{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:4px}.gcaw-p .o select{width:auto;padding:6px 10px;font-size:15px}.gcaw-p .o label{display:flex;align-items:center;gap:6px;font-size:14px;min-height:36px}.gcaw-foot{position:sticky;bottom:-16px;background:#fff;padding:4px 0 12px}.gcaw-foot[hidden]{display:none}'
    + '@media(max-width:640px){.gcaw-sh{align-items:flex-end}.gcaw-c,.gcaw-c.w{width:100vw;max-height:94vh;max-height:94dvh;border-radius:18px 18px 0 0;padding-bottom:calc(14px + env(safe-area-inset-bottom,0px))}.gcaw-add{font-size:16px;min-height:50px}}';
  (D.head || D.documentElement).appendChild(e);
}

/* the report's helper: → Promise of records (aiwork-core.js report) for one person ('' = everybody, also what counts for nobody) between two days */
function recordsFor(o){ o = o || {}; return load(true).then(function(okd){ var L = C.report(all().filter(function(x){ return !x.waiting; }), { person: s(o.person), from: o.from, to: o.to, lead: lead, job: job, opts: OPT, isBid: W._gcIsBidLead }); L.ok = !!okd; return L; }); }
W._gcAiWork = { can: can, open: open, past: past, records: recordsFor, items: all, opts: OPT /* patch TEAMPERF */, load: load, paint: paint, flush: flush, _s: S };
var PT = 0; function soon(){ if (PT) return; PT = later(function(){ PT = 0; paint(); }, 350); }
W.addEventListener('pointerup', soon, { capture: true, passive: true });
SI.call(W, function(){ if (!D.hidden) paint(); }, 1500);   /* draws only; the cloud is asked only when another lead or job is opened */
later(function(){ waiting().then(function(L){ if (L.length && W.navigator.onLine !== false) back(); }); }, 9000);
})(window);
