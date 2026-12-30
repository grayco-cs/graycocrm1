/* ═══ patch LEADORIGIN (__GC_PATCH_LEADORIGIN__) — owner 12/16: leads are GrayCo's unless a PM marks one as his own and an admin approves;
   every lead says how it came in; office → admin → assigned; a quiet trail and a quiet daily check (rules: window.GCLeadOrigin, the same
   file as netlify/functions/_lib/lead-origin.js). This page part:
     · a new lead (stamp() / LEADSRC2 atCreate call onCreate): never PM-own by itself; the channel; who took it in; the trail;
     · the ＋ New lead form: "Where did this lead come from?" + "☐ This is my own lead (I brought it in)" for a PM (locked as 🏢 GrayCo lead
       when the CRM knows it is ours); the office: channel "☎️ Phone call to office", "📋 Send to admin for approval" (default) or
       "👤 Send straight to …" (anyone who takes leads — the office's permission);
     · ✅ Approvals (admins, quiet — no texts): "📋 New lead from the office: … — assign", "👤 PM's own lead to approve: …";
     · the Leads tab "🧭 Lead check" (admin + office): office leads to assign, PM's own to approve, 🧭 New leads to confirm, the nightly list;
     · the lead page: whose lead it is, the 🧭 trail, and the PM's "This is my own lead…" (refused on a locked lead, here and on the server);
     · the lead table chip: the channel ("☎️ Office call", "🌐 Website" …) instead of "Manual"; "👤 PM's own ✓" only when approved.
   No alert / confirm / prompt. No timers that call the cloud: the nightly side list is read when the Leads tab opens (at most every 5 min). */
(function(){
'use strict';
var W = window, D = document;
if (W.GCLeadOriginUI) return;
var GO = W.GCLeadOrigin; if (!GO) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(m){ try { var f = W.showToast || W._toast || W._gcToast; if (typeof f === 'function') return f(m); } catch (e) {} try { console.log('[GC] ' + m); } catch (e) {} }
function crm(){ return W._crm || {}; }
function leads(){ return arr(crm().leads); }
function users(){ return arr(crm().users); }
function byId(id){ return leads().filter(function(l){ return s(l.id) === s(id); })[0] || null; }

/* ── who is signed in: by ROLE ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ var e = myEmail(), L = users().filter(function(u){ return low(u.email) === e; }), R = L.filter(function(u){ return !(s(u.id) === 'U5' && s(u.name) === 'Office'); });   /* the app's built-in "Office" (U5) shares the office e-mail: the real person's record wins, whichever loaded first */
  return R[0] || L[0] || null; }
function actor(){
  var u = meUser(), name = s(u && u.name), admin = false, office = false, vas = false;
  try { vas = !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) {}
  try { admin = !vas && !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  try { office = !admin && typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) {}
  if (!admin && !office && u) { if (GO.isAdmin(u) && !vas) admin = true; else if (GO.isOffice(u)) office = true; }
  if (!name) { try { name = s(localStorage.getItem('grayco_user')); } catch (e) {} }
  var est = false; try { est = !admin && !office && !!u && GO.kindOf(u) === 'estimator'; } catch (e) {}   /* patch PMJAN ROLEKIND: an estimator reads as an estimator, not a PM */
  return { name: name || myEmail(), email: myEmail(), kind: admin ? 'admin' : office ? 'office' : est ? 'estimator' : 'pm' };
}
function ctx(){ return { leads: leads(), customers: arr(crm().customers), now: Date.now() }; }
function recs(){ return { schedule: arr(crm().schedule), estimates: arr(crm().estimates) }; }
/* everyone the office may send a lead to: PM / APM / estimator / superintendent / admin (active) */
/* patch LEADQUEUE: the admins (by ROLE) for "📱 Owner / admin sent it to me" */
function adminsList(){ return users().filter(function(u){ return u.active !== false && s(u.name) && GO.isAdmin(u); }).map(function(u){ return s(u.name); }); }
function takers(){ return users().filter(function(u){ return u.active !== false && s(u.name) && (GO.isAdmin(u) || /project manager|\bpm\b|\bapm\b|assistant|estimat|superint|\bsuper\b/i.test([u.role, u.title, u.profile].map(s).join(' '))); })
  .map(function(u){ return { name: s(u.name), est: /estimat/i.test(s(u.role) + ' ' + s(u.title)) }; }); }

/* ── saving a lead through the CRM's own path ── */
function save(id, fn){
  var H = W._gcLeadsHub;
  if (H && typeof H.patchLead === 'function') return Promise.resolve(H.patchLead(id, function(x){ var r = fn(x); if (r && r !== x) { Object.keys(x).forEach(function(k){ delete x[k]; }); Object.assign(x, r); } })).then(function(){ return true; });
  if (typeof W._setLeads !== 'function') return Promise.resolve(false);
  try { W._setLeads(function(prev){ return arr(prev).map(function(l){ if (s(l.id) !== s(id)) return l; var x = Object.assign({}, l), r = fn(x) || x; r.updatedAt = r.savedAt = new Date().toISOString(); return r; }); }); } catch (e) { return Promise.resolve(false); }
  return Promise.resolve(true);
}
/* patch LEADAUTO: whose lead it is, once decided, is written in the ledger of decisions (ACCTSTICK _gcDecide) — else its older entry puts the old answer back */
var TELL = ['commissionSource', 'pmSourced', 'selfGenerated', 'leadIsMine', 'ownLead', 'graycoOrigin', 'broughtInBy', 'leadOwner', 'leadSource', 'leadSourceTag', 'leadSourceWhy', 'ownLeadClaim', 'leadOrigin', 'pmOwn', 'leadAuto', 'intakeConfirm', 'intakeChannel', 'intakeChannelBy', 'source', 'originWas', 'trail'];
function replaceWith(res){ return function(x){ var r = res(x); if (!r || !r.ok) return x;
  try { if (typeof W._gcDecide === 'function') { var ch = {}, n = 0; TELL.forEach(function(k){ if (JSON.stringify(x[k]) !== JSON.stringify(r.lead[k])) { ch[k] = r.lead[k]; n++; } }); if (n) W._gcDecide('leads', s(x.id), ch, { what: 'whose lead' }); } } catch (e) {}
  return r.lead; }; }

/* ── 1. a new lead (stamp() / atCreate) ── */
var PICK_MS = 20 * 60000;
function takePick(a){ var p = W.__gcLeadOriginPick; if (!p || Date.now() - (+p.at || 0) > PICK_MS || (p.by && a.email && p.by !== a.email)) return {}; W.__gcLeadOriginPick = null; return p; }
function onCreate(o){
  if (!o || typeof o !== 'object' || (o.intakeBy && o.intakeBy.name)) return o;
  var a = actor(), p = takePick(a), r = GO.atCreate(o, a, p, ctx()), L = r.lead;
  if (r.refused) toast('🏢 Saved as a GrayCo lead — ' + r.refused);
  if (GO.autoNeed(L)) autoSoon(3000);   /* patch LEADAUTO */
  if ((a.kind === 'office' || a.kind === 'admin') && p.route === 'direct' && s(p.to)) {   /* patch LEADQUEUE: an admin's "Send straight to …" too (📱 admin handoff) */
    try { if (W._gcAsgText) W._gcAsgText.stamp(L, p.to, a.name); } catch (e) {}   /* the normal assignment notice (urgent-only text rules) */
    var to = s(p.to), nm = s(L.name || L.title || 'Lead');
    setTimeout(function(){ try { if (typeof W._gcNotify === 'function') W._gcNotify(to, { kind: 'lead', link: '#leads', title: '📥 New lead assigned to you: ' + nm, body: (a.kind === 'admin' ? 'From ' + a.name + ' (admin)' : 'From the office (' + a.name + ')') + ' · ' + GO.chanWords(L.intakeChannel) }); } catch (e) {} }, 400);
  }
  return L;
}

/* patch LEADAUTO (owner 12/23): whose lead it is, decided by itself — the server looks at everything we have (this page only holds this person's own
   records). Asked after a new lead and when the Leads tab opens; no timer of its own. An answer that never comes leaves the lead as it was. */
var AUTO = { t: 0, busy: false, tried: {} };
function autoSoon(ms){ if (AUTO.t) return; AUTO.t = setTimeout(function(){ AUTO.t = 0; autoRun(); }, ms || 1500); }
function autoRun(){
  if (AUTO.busy) return Promise.resolve(0);
  var L = leadsNow().filter(function(l){ return GO.autoNeed(l) && (AUTO.tried[s(l.id)] || 0) < 3; }).slice(0, 20); if (!L.length) return Promise.resolve(0);
  AUTO.busy = true; L.forEach(function(l){ AUTO.tried[s(l.id)] = (AUTO.tried[s(l.id)] || 0) + 1; });
  var slim = L.map(function(l){ var o = {}; ['id', 'name', 'title', 'client', 'company', 'phone', 'email', 'address', 'jobAddress', 'city', 'zip', 'createdAt', 'source', 'leadSource', 'origin', 'intakeChannel'].forEach(function(k){ if (typeof l[k] === 'string') o[k] = l[k].slice(0, 300); });
    o.by = s((l.intakeBy || {}).name); return o; });
  return callServer({ action: 'origin-auto', leads: slim }).then(function(sv){
    AUTO.busy = false; var A = sv && sv.ok && sv.answers ? sv.answers : null; if (!A) return 0;
    return L.reduce(function(pr, l){ return pr.then(function(n){ var r = A[s(l.id)]; if (!r) return n;
      return save(l.id, replaceWith(function(x){ return GO.autoDecide(x, r); })).then(function(){ return n + 1; }); }); }, Promise.resolve(0)).then(function(n){ if (n) drawAll(); return n; });
  }, function(){ AUTO.busy = false; return 0; });
}
/* patch LEADAUTO: the job made from a lead keeps the lead's answer (leadsrc_tail stampNew) → { source, owner, by } | null */
function answerFor(j){
  var id = s(j && (j.leadId || j.fromLeadId || j.sourceLeadId)); if (!id) return null; var l = byId(id); if (!l || !l.leadAuto) return null;
  var own = GO.ownState(l) === 'approved'; return { source: own ? 'self' : 'company', owner: own ? GO.ownPm(l) : '', by: s(l.leadAuto.by) || 'the CRM', why: s(l.leadAuto.why) };
}

/* ── 2. the ＋ New lead form block ── */
function chanOptions(sel, withOwn){ return GO.CHANNELS.filter(function(c){ return withOwn || c[0] !== 'pm_own'; }).map(function(c){ return '<option value="' + c[0] + '"' + (c[0] === sel ? ' selected' : '') + '>' + c[1] + ' ' + esc(c[2]) + '</option>'; }).join(''); }
function formLead(host){
  var o = { id: '__new_lead__' };
  Array.prototype.forEach.call((host.closest('div') || host).parentNode.querySelectorAll('input'), function(i){ var v = s(i.value); if (!v || i.closest('#gc-lo-form')) return;
    if (/@/.test(v) && !o.email) o.email = v; else if (s(v).replace(/\D/g, '').length >= 10 && !/[a-z]{3}/i.test(v) && !o.phone) o.phone = v; else if (/^\d+\s+\w+/.test(v) && !o.address) o.address = v; });
  return o;
}
function mountForm(host, opts){
  if (!host) return null; var old = host.querySelector ? host.querySelector('#gc-lo-form') : null; if (old) return old;
  var a = actor(), box = D.createElement('div'); box.id = 'gc-lo-form'; box.setAttribute('data-gc-keep', '1');
  box.style.cssText = 'margin:10px 0;padding:10px 12px;border:1px solid #d6d3ea;border-radius:10px;background:#faf9ff;font:13px Arial,sans-serif;color:#1b1640;grid-column:1/-1';
  var def = GO.staffK(a.kind) ? '' : 'office_call';
  var h = '<div style="font-weight:700;margin-bottom:6px">' + (GO.staffK(a.kind) ? 'Where did this lead come from?' : 'How did it come in?') + '</div>'
    + '<select data-lo="ch" style="min-height:36px;padding:4px 8px;border:1px solid #c9c4e6;border-radius:8px;max-width:100%">' + (GO.staffK(a.kind) ? '<option value="">— pick one —</option>' : '') + chanOptions(def, false) + '</select>';
  if (GO.staffK(a.kind)) h += '<div data-lo="lockline" style="margin-top:8px"></div>'   /* patch LEADAUTO: nothing to tick — the CRM checks it */
    + (a.kind === 'pm' ? '<div style="color:#55626F;font-size:12px;margin-top:4px">New to our system = your lead. Already in it, or from GrayCo = a GrayCo lead.</div>' : '')
    + '<label data-lo="hbyrow" style="display:none;gap:8px;align-items:center;margin-top:8px;min-height:32px;flex-wrap:wrap">Which owner / admin? <select data-lo="hby" style="min-height:34px;border:1px solid #c9c4e6;border-radius:8px"><option value="">— optional —</option>' + adminsList().map(function(n){ return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</select></label>';   /* patch LEADQUEUE */
  else if (a.kind === 'office' || a.kind === 'admin') h += '<div style="margin-top:8px"><b>🏢 GrayCo lead</b> <span style="color:#55626F">(' + (a.kind === 'admin' ? 'admin' : 'office') + ' intake)</span></div>'
    + '<label style="display:flex;gap:8px;align-items:center;margin-top:8px;min-height:32px"><input type="radio" name="gc-lo-route" data-lo="route" value="admin" checked> 📋 Send to admin for approval</label>'
    + '<label style="display:flex;gap:8px;align-items:center;min-height:32px;flex-wrap:wrap"><input type="radio" name="gc-lo-route" data-lo="route" value="direct"> 👤 Send straight to <select data-lo="to" style="min-height:34px;border:1px solid #c9c4e6;border-radius:8px"><option value="">— pick —</option>'
    + takers().map(function(t){ return '<option value="' + esc(t.name) + '"' + (t.est ? ' data-est="1"' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>';
  box.innerHTML = h;
  var ref = opts && opts.before; if (ref && ref.parentNode === host) host.insertBefore(box, ref); else host.appendChild(box);
  function q(k){ return box.querySelector('[data-lo="' + k + '"]'); }
  function upd(){
    if (!box.isConnected) return;   /* a closed form never changes the pick */
    var p = { by: a.email, at: Date.now(), channel: s(q('ch') && q('ch').value) };
    if (GO.staffK(a.kind)) {
      var fl = formLead(box); if (p.channel) fl.intakeChannel = p.channel; if (q('hby') && s(q('hby').value)) fl.handoffBy = { name: s(q('hby').value) };   /* patch LEADQUEUE: 📱 admin handoff locks the box */
      var lk = GO.lockReason(fl, ctx()), line = q('lockline');
      if (q('hbyrow')) q('hbyrow').style.display = p.channel === 'admin_handoff' ? 'flex' : 'none'; p.handoffBy = p.channel === 'admin_handoff' && q('hby') ? s(q('hby').value) : '';
      line.innerHTML = lk ? '<b>🏢 GrayCo lead</b> <span style="color:#55626F">— ' + esc(lk) + '</span>' : '';   /* patch LEADAUTO */
    } else if (a.kind === 'office' || a.kind === 'admin') {   /* patch LEADQUEUE: the admin gets the same routing */
      var r = box.querySelector('[data-lo="route"]:checked'), t = q('to');
      p.route = r ? r.value : 'admin'; p.to = p.route === 'direct' ? s(t.value) : ''; p.asEstimator = !!(t.selectedOptions && t.selectedOptions[0] && t.selectedOptions[0].getAttribute('data-est'));
      if (p.to && p.route !== 'direct') p.to = '';
    }
    W.__gcLeadOriginPick = p;
  }
  box.addEventListener('change', upd); box.addEventListener('input', upd);
  if (host.parentNode) host.parentNode.addEventListener('input', function(ev){ if (!box.contains(ev.target)) upd(); });
  upd();
  try { pmForm(host, a); } catch (e) {}   /* patch PMJAN PMLEAD */
  try { bidBoxes(host); } catch (e) {}   /* patch HOMELEAD */
  return box;
}
/* patch HOMELEAD: the bid's boxes (due date, due to, how to submit) only on a bid — the type or the property says commercial / multi-family / … */
var BIDB = /^(Bid due|Due-to contact|Contact e-mail|Contact phone|How to submit|Submit where|Due info)/i;
function bidBoxes(host){
  var cell = function(rx){ return Array.prototype.filter.call(host.querySelectorAll('input,select'), function(x){ return !x.closest('#gc-lo-form') && x.parentNode && rx.test(s(x.parentNode.textContent)); }); };
  function set(){
    var L = cell(BIDB), pick = cell(/^(Type|Property)/i).map(function(x){ return s(x.value); }).join(' ');
    var bid = /commercial|industrial|multi|government/i.test(pick) || L.some(function(x){ return x.tagName === 'INPUT' && !!s(x.value); });
    L.forEach(function(x){ x.parentNode.style.display = bid ? '' : 'none'; });
  }
  set(); host.addEventListener('change', set);
}
/* patch PMJAN PMLEAD (owner 12/16, two new PMs): a lead a PM / APM / estimator types in is HIS to work — the form's "Assigned PM /
   estimator" list shows only him, picked (the office / admins keep the whole list and reassign as before); and the lead he saves
   always gets the lead rules' stamp at once (who took it in, the channel, GrayCo unless he ticked "my own" → an admin's OK, the trail)
   — the form's Save, not only the "a person is typing" watcher (CC2), so it never depends on how fast the list settles. By ROLE. */
function leadsNow(){ var L = null; try { if (typeof W._setLeads === 'function') W._setLeads(function(p){ L = p; return p; }); } catch (e) {} return arr(L || leads()); }
function pmForm(host, a){
  if (!host || host.__gcPmLead) return; host.__gcPmLead = true;
  var staff = GO.staffK(a.kind);
  if (staff && s(a.name)) {
    var sel = Array.prototype.filter.call(host.querySelectorAll('select'), function(x){ var c = x.parentNode; return c && !x.closest('#gc-lo-form') && /^\s*Assigned PM/i.test(s(c.textContent).slice(0, 40)); })[0];
    var has = sel && Array.prototype.some.call(sel.options, function(o){ return s(o.value) === s(a.name); });
    if (sel && has) {
      try { var d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(sel), 'value'); d.set.call(sel, a.name); sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { sel.value = a.name; }
      Array.prototype.forEach.call(sel.options, function(o){ if (s(o.value) !== s(a.name)) o.hidden = true; });
      sel.setAttribute('data-gc-pmself', '1'); sel.title = 'Your lead — the office or an admin can reassign it'; Array.prototype.forEach.call(sel.options, function(o){ if (s(o.value) !== s(a.name)) o.disabled = true; }); sel.disabled = true; sel.style.opacity = '1'; sel.style.background = '#f3f4f6';   /* patch ROLEDAY2: locked for a PM */
    }
  }
  var before = {}; leadsNow().forEach(function(l){ if (l && l.id) before[s(l.id)] = 1; });
  host.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('button') : null; if (!b || s(b.textContent) !== 'Save') return;
    [400, 1500, 4000].forEach(function(ms){ setTimeout(function(){ stampNew(before, a); }, ms); });
  }, true);
}
function stampNew(before, a){
  var cut = Date.now() - 15 * 60000;
  leadsNow().filter(function(l){ if (!l || !l.id || before[s(l.id)] || l.deleted) return false; var t = Date.parse(s(l.createdAt)) || 0; return !t || t > cut; }).forEach(function(l){
    before[s(l.id)] = 1;
    var need = !(l.intakeBy && l.intakeBy.name), mine = GO.staffK(a.kind) && s(a.name) && !s(l.pm) && !s(l.estimator);
    if (!need && !mine) return;
    save(l.id, function(x){
      var o = Object.assign({}, x);
      if (mine) { if (a.kind === 'estimator') o.estimator = a.name; else o.pm = a.name; o.assignedTo = o.assignedTo || a.name; o.assignedBy = o.assignedBy || a.name; o.assignedAt = o.assignedAt || new Date().toISOString(); }
      if (need) { try { o = typeof W._gcSelfStamp === 'function' ? W._gcSelfStamp(o, 'lead', 'desk') : onCreate(o); } catch (e) {} if (!(o.intakeBy && o.intakeBy.name)) { try { o = onCreate(o); } catch (e) {} } }
      else if (mine) o.trail = arr(o.trail).concat([{ k: 'assigned', at: o.assignedAt, by: a.name, text: 'Assigned to ' + a.name + ' by ' + a.name + ' (himself)', ref: 'asg:' + low(a.name) }]);
      return o;
    });
  });
}
/* the Leads hub's ＋ New lead opens the classic "+ Add" form: the block goes under its "Add New" heading */
function findAddForm(){ var b = Array.prototype.filter.call(D.querySelectorAll('#root main b'), function(x){ return /^(Add New|Edit Item)$/.test(s(x.textContent)) && x.offsetParent; })[0]; return b && /Add New/.test(b.textContent) ? b.parentNode : null; }
function tryMount(n){ var f = findAddForm(); if (f) { var grid = f.querySelector('div'); mountForm(f, { before: grid && grid.nextSibling }); return; } if ((n || 0) < 8) setTimeout(function(){ tryMount((n || 0) + 1); }, 250); }
D.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('[data-gcl-new]') : null; if (t) setTimeout(tryMount, 300); }, true);

/* ── 3. the nightly side list (read when the Leads tab opens) ── */
var SIDE = { by: {}, check: [], meta: null, at: 0, busy: false };
function creds(){ var u = '', k = ''; try { u = (localStorage.getItem('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); k = localStorage.getItem('grayco_sb_key') || ''; } catch (e) {} return { u: u, k: k }; }
function pullSide(force){
  if (SIDE.busy || (!force && Date.now() - SIDE.at < 300000)) return Promise.resolve(false);
  var c = creds(); if (!c.u || !c.k || typeof W.fetch !== 'function') return Promise.resolve(false);
  SIDE.busy = true;
  return W.fetch(c.u + '/rest/v1/gc_kv?select=key,value&key=eq.' + GO.SIDE_KEY, { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){
      SIDE.busy = false; SIDE.at = Date.now(); var v = rows && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } }
      var by = {}; arr(v).forEach(function(x){ by[s(x.id)] = x; }); SIDE.by = by; SIDE.check = arr(by._check && by._check.items); SIDE.meta = by._meta || null;
      return applySide().then(function(){ drawBar(); return true; });
    }).catch(function(){ SIDE.busy = false; return false; });
}
/* the safe fills (empty channel, missing trail lines) and refused own-claims on locked leads go onto the leads — Admin / Office pages only */
function applySide(){
  var a = actor(); if (GO.staffK(a.kind)) return Promise.resolve(0);
  var todo = [], c = ctx();
  leads().forEach(function(l){
    var r = SIDE.by[s(l.id)], need = false;
    if (r) { var w = GO.withSide(l, SIDE.by); need = s(w.intakeChannel) !== s(l.intakeChannel) || arr(w.trail).length !== arr(l.trail).length; }
    var lockedClaim = GO.ownState(l) === 'pending' && !!GO.lockReason(l, c);
    if (need || lockedClaim) todo.push(s(l.id));
  });
  return todo.slice(0, 60).reduce(function(pr, id){ return pr.then(function(n){ return save(id, function(x){ var o = GO.withSide(x, SIDE.by), c2 = ctx(), lk = GO.ownState(o) === 'pending' ? GO.lockReason(o, c2) : '';
    if (lk) { o = GO.toGrayCo(Object.assign({}, o), '🏢 GrayCo lead — ' + lk + ' (an own-lead claim on it is refused)', 'lead check', new Date().toISOString()); o.pmOwn = Object.assign({}, o.pmOwn || {}, { state: 'rejected', decidedBy: 'auto (GrayCo for sure)', decidedAt: new Date().toISOString(), why: lk }); }
    return o; }).then(function(){ return n + 1; }); }); }, Promise.resolve(0));
}

/* ── 4. lists ── */
function openL(l){ return l && !l.deleted && l.archived !== true && !/^(won|lost|dead|deleted|converted|declined|archived|cancell?ed|closed|merged)$/i.test(s(l.stage || l.status)); }
/* an office lead sent to an admin: waiting until someone assigns it after the office took it in (here, or the Leads picker) */
function officePending(){ return leads().filter(function(l){ var oi = l.officeIntake; return openL(l) && oi && oi.state === 'pending' && !(s(l.pm || l.estimator) && s(l.assignedAt) > s(oi.at) && low(l.assignedBy) !== low(oi.by)); }); }
function ownPending(){ return leads().filter(function(l){ return openL(l) && GO.ownState(l) === 'pending'; }); }
function toConfirm(){ return leads().filter(function(l){ return openL(l) && l.intakeConfirm && /^(pending|info)$/.test(s(l.intakeConfirm.state)); }); }
function legacyList(){ return leads().filter(function(l){ return openL(l) && GO.legacyOwn(l) && GO.ownState(l) !== 'pending'; }); }
function checkItems(){
  var live = GO.check({ leads: leads(), customers: arr(crm().customers), schedule: arr(crm().schedule), estimates: arr(crm().estimates) }).items, seen = {};
  return live.concat(SIDE.check).filter(function(x){ var k = x.id + '|' + x.kind; if (seen[k] || !byId(x.id)) return false; seen[k] = 1; return !/^own_(pending|legacy)$/.test(x.kind); });
}
function count(){ var a = actor(); if (GO.staffK(a.kind)) return 0; return officePending().length + (a.kind === 'admin' ? ownPending().length + legacyList().length + toConfirm().filter(function(l){ return l.intakeConfirm.state === 'pending'; }).length : 0) + checkItems().length; }

/* ── 5. ✅ Approvals (admins; quiet) ── */
/* the approvals set is rebuilt every second (chip, badge, panel): the cards are kept while the leads list (the same array) and the
   person stay the same, at most 5 s, so the extra work on every rebuild is a compare (r265: a heavier rebuild on every tick held up
   the CRM's own job saves — test_LEADSRC2 D1 / D2) */
var CARDS = { list: null, who: '', at: 0, v: [] };
function cards(){
  var raw = crm().leads, who = myEmail();
  if (CARDS.list === raw && CARDS.who === who && Date.now() - CARDS.at < 5000) return CARDS.v.slice();
  var v = cards0(); CARDS = { list: raw, who: who, at: Date.now(), v: v }; return v.slice();
}
function cards0(){
  if (actor().kind !== 'admin') return [];
  var out = [];
  officePending().forEach(function(l){ var nm = s(l.name || l.title || 'Lead');
    out.push({ id: 'td:lo:office:' + l.id, title: '📋 New lead from the office: ' + nm + ' — assign', sub: [GO.chanWords(GO.channelOf(l)), s(l.phone), s(l.address), 'taken in by ' + s(l.officeIntake.by)].filter(Boolean).join(' · '),
      act: { l: '👤 Assign', f: function(){ openPanel(l.id); } } }); });
  ownPending().forEach(function(l){ var p = l.pmOwn || {};
    out.push({ id: 'td:lo:own:' + l.id, title: '👤 PM’s own lead to approve: ' + s(l.name || l.title || 'Lead'), sub: s(p.pm || GO.ownPm(l)) + ' — “' + s(p.reason || (l.ownLeadClaim || {}).why).slice(0, 100) + '” · GrayCo’s until approved',
      act: { l: '👤 Review', f: function(){ openPanel(l.id); } } }); });
  return out;
}
function wrapAppr(){
  var prev = W._gcHot1Approvals; if (typeof prev === 'function' && prev.__gcLeadOrigin) return;
  var w = function(){ var base = []; try { base = typeof prev === 'function' ? arr(prev.apply(this, arguments)) : []; } catch (e) {} if (base.some(function(x){ return /^td:lo:/.test(s(x.id)); })) return base; try { return base.concat(cards()); } catch (e) { return base; } };   /* never twice, whoever wraps whom */
  w.__gcLeadOrigin = true; if (prev) { try { Object.keys(prev).forEach(function(k){ if (!(k in w)) w[k] = prev[k]; }); } catch (e) {} } W._gcHot1Approvals = w;
  var pa = W._gcLeadsToAssign;   /* an office lead sent to an admin has ONE card (this one), not also "👤 Assign this lead" */
  if (typeof pa === 'function' && !pa.__gcLeadOrigin) { var wa = function(){ return arr(pa.apply(this, arguments)).filter(function(l){ return !(l.officeIntake && l.officeIntake.state === 'pending'); }); }; wa.__gcLeadOrigin = true; W._gcLeadsToAssign = wa; }
}

/* ── 6. actions ── */
function assignTo(id, to, asEst){
  var a = actor(); if (a.kind !== 'admin' && a.kind !== 'office') { toast('Only the office or an admin assigns leads to anyone.'); return Promise.resolve(false); }
  if (!s(to)) { toast('Pick who gets it.'); return Promise.resolve(false); }
  /* patch PMJAN ASGRACE: the first press wins — one compare-and-set on the server (bid-inbox leadqueue op "assign"); the second person is
     told "Already sent to <PM>" and that attempt is written on the lead's trail (the trail is kept from both copies when they merge).
     No answer from the server (offline) → the assignment is saved here as before. */
  var l0 = byId(id), from = s(l0 && (asEst ? l0.estimator : (l0.pm || l0.estimator)));
  return claimAsg(id, to, from).then(function(c){
    if (c && c.taken) {
      var at = new Date().toISOString(), win = s(c.taken);
      toast('✋ Already sent to ' + win + (c.by ? ' (by ' + c.by + ')' : '') + ' — not changed.');
      return save(id, function(x){ var bid = false; try { bid = !!(W._gcBidRole && W._gcBidRole.isBid(x)) && !s(x.pm); } catch (e) {} var f = asEst || bid ? 'estimator' : 'pm';   /* patch ASGBID: on a bid the pick is the estimator */ if (low(x[f]) !== low(win) && !s(x[f])) x[f] = win;
        x.trail = arr(x.trail).concat([{ k: 'assign_refused', at: at, by: a.name, text: '✋ Not saved — Assigned to ' + to + ' by ' + a.name + ' (' + a.kind + '): already sent to ' + win, ref: 'asgrace:' + at }]).slice(-200); return x; })
        .then(function(){ drawAll(); return false; });
    }
    var H = W._gcLeadsHub, first = H && typeof H.assign === 'function' ? Promise.resolve(H.assign(id, to)) : save(id, function(x){ if (asEst) x.estimator = to; else x.pm = to; x.assignedAt = new Date().toISOString(); x.assignedBy = a.name; return x; });
    return first.then(function(ok){ if (ok === false) { drawAll(); return false; }   /* patch EDITRACE: not saved = not done */
      return save(id, replaceWith(function(x){ return GO.assignLine(x, a, to); })).then(function(){ drawAll(); return true; }); });
  });
}
function claimAsg(id, to, from){
  var F = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch, done = false;
  return new Promise(function(res){
    setTimeout(function(){ if (!done) { done = true; res(null); } }, 8000);
    try {
      Promise.resolve(F.call(W, '/.netlify/functions/bid-inbox?leadqueue=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'assign', id: s(id), to: s(to), from: s(from) }) }))
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); })
        .then(function(j){ if (done) return; done = true; res(j && j.__s === 409 && s(j.taken) ? j : null); }, function(){ if (!done) { done = true; res(null); } });
    } catch (e) { done = true; res(null); }
  });
}
function decide(id, choice){
  var a = actor(); if (a.kind !== 'admin') { toast('Only an admin approves a PM’s own lead.'); return Promise.resolve(false); }
  var no = '';   /* patch TRUETICK: a choice that was refused (no PM on the lead) never says ✓ */
  return save(id, replaceWith(function(x){ var r = GO.decideOwn(x, a, choice); no = r && r.ok ? '' : s(r && r.error) || 'That did not work.'; return r; })).then(function(){
    if (no) { toast(/^No PM/.test(no) ? 'This lead has no PM yet. Pick the PM first.' : no); drawAll(); return false; }
    callServer({ action: 'origin-decide', leadId: id, choice: choice });
    toast(choice === 'approve' ? '👤 PM’s own lead ✓' : '🏢 GrayCo lead'); drawAll(); return true; });
}
function confirmNew(id, ch){
  var a = actor(); if (a.kind !== 'admin') return Promise.resolve(false);
  return save(id, replaceWith(function(x){ return GO.confirmIntake(x, a, { channel: ch }); })).then(function(){ drawAll(); return true; });
}
function setChannel(id, ch){
  var a = actor(); if (GO.staffK(a.kind) || !GO.CHANNELS.some(function(c){ return c[0] === ch && ch !== 'pm_own'; })) return Promise.resolve(false);
  return save(id, function(x){ var was = x.intakeChannel; x.intakeChannel = ch; x.intakeChannelBy = a.name; x.trail = arr(x.trail).concat([{ k: 'channel', at: new Date().toISOString(), by: a.name, text: 'Channel set to ' + GO.chanWords(ch) + ' by ' + a.name + (was ? ' (was ' + GO.chanWords(was) + ')' : ''), ref: 'ch:' + ch + ':' + Date.now() }]); return x; }).then(function(){ drawAll(); return true; });
}
/* a PM marks a lead as his own (after it was made): checked here and on the server */
function claim(id, reason){
  var a = actor(), l = byId(id); if (!l) return Promise.resolve({ ok: false, error: 'Lead not found.' });
  var r = GO.claimOwn(l, a, reason, ctx()); if (!r.ok) return Promise.resolve(r);
  return callServer({ action: 'origin-own', leadId: id, reason: reason }).then(function(sv){
    if (sv && sv.ok === false && (sv.locked || sv.status === 409 || sv.status === 403)) return { ok: false, locked: !!sv.locked, error: s(sv.error) || 'Refused by the server.' };
    return save(id, function(x){ var r2 = GO.claimOwn(x, a, reason, ctx()); return r2.ok ? r2.lead : x; }).then(function(){ drawAll(); return { ok: true }; });
  });
}
function callServer(body){
  try {
    var go = W.fetch('/.netlify/functions/lead-source', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.status = r.status; return j; }); });
    return Promise.resolve(go).catch(function(){ return null; });
  } catch (e) { return Promise.resolve(null); }
}

/* ── 7. the Leads tab "🧭 Lead check" bar + panel (admin + office) ── */
var OPEN = false, FOCUS = '';
function row(l, inner){ return '<div class="gclo-row" data-lo-id="' + esc(l.id) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid #eee' + (FOCUS === s(l.id) ? ';background:#fef3c7' : '') + '"><div style="min-width:200px;flex:1"><b>' + esc(l.name || l.title || 'Lead') + '</b><div style="color:#55626F;font-size:12px">' + inner + '</div></div>'; }
function btn(a, id, t, pri){ return '<button type="button" data-lo-a="' + a + '" data-lo-id="' + esc(id) + '" style="min-height:36px;padding:6px 12px;border-radius:8px;border:1px solid ' + (pri ? '#16a34a;background:#16a34a;color:#fff' : '#c9c4e6;background:#fff;color:#1b1640') + ';font:600 13px Arial;cursor:pointer">' + t + '</button>'; }
function pickSel(id){ return '<select data-lo-to="' + esc(id) + '" style="min-height:36px;border:1px solid #c9c4e6;border-radius:8px"><option value="">— assign to —</option>' + takers().map(function(t){ return '<option value="' + esc(t.name) + '"' + (t.est ? ' data-est="1"' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>'; }
function chSel(id, cur){ return '<select data-lo-ch="' + esc(id) + '" style="min-height:36px;border:1px solid #c9c4e6;border-radius:8px">' + (cur ? '' : '<option value="">— channel —</option>') + chanOptions(cur, false) + '</select>'; }
function panelHtml(){
  var a = actor(), adm = a.kind === 'admin', h = '';
  var op = officePending(); if (op.length) h += '<h4 style="margin:10px 0 2px">📋 Office leads to assign</h4>' + op.map(function(l){ return row(l, esc(GO.chanWords(GO.channelOf(l))) + ' · ' + esc([l.phone, l.address].map(s).filter(Boolean).join(' · ')) + ' · taken in by ' + esc(l.officeIntake.by)) + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + pickSel(l.id) + btn('assign', l.id, '✅ Assign', true) + '</div></div>'; }).join('');
  if (adm) { var ow = ownPending().concat(legacyList()); if (ow.length) h += '<h4 style="margin:10px 0 2px">👤 PM’s own — confirm PM-own or make GrayCo</h4>' + ow.map(function(l){ var p = l.pmOwn || {}, c = l.ownLeadClaim || {}; return row(l, esc(p.pm || GO.ownPm(l) || s(l.pm) || 'a PM') + ' — ' + esc(p.reason || c.why || l.leadSourceWhy || 'shows as his own lead (no admin OK yet)').slice(0, 160) + ' · shows as 🏢 GrayCo until approved') + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + btn('approve', l.id, '✅ Approve PM’s own') + btn('grayco', l.id, '🏢 Make GrayCo', true) + '</div></div>'; }).join(''); }
  if (adm) { var tc = toConfirm(); if (tc.length) h += '<h4 style="margin:10px 0 2px">🧭 New leads to confirm</h4>' + tc.map(function(l){ var info = l.intakeConfirm.state === 'info', ib = l.intakeBy || {};
    return row(l, 'Taken in by ' + esc(ib.name || l.createdBy || '?') + ' (' + esc(GO.kindWord(ib.kind) === 'the CRM' ? (ib.kind || '?') : GO.kindWord(ib.kind)) + ') · ' + esc(GO.chanWords(GO.channelOf(l))) + ' · ' + (s(l.pm || l.estimator) ? 'assigned to ' + esc(l.pm || l.estimator) : 'not assigned') + (info ? ' · ℹ️ sent straight by the office — nothing to do' : '')) + (info ? '<div>' + btn('seen', l.id, '✓ Seen') + '</div>' : '<div style="display:flex;gap:6px;flex-wrap:wrap">' + chSel(l.id, GO.channelOf(l)) + btn('confirm', l.id, '✅ Confirm', true) + '</div>') + '</div>'; }).join(''); }
  var ci = checkItems(); if (ci.length) h += '<h4 style="margin:10px 0 2px">🔎 Lead check</h4>' + ci.map(function(x){ var l = byId(x.id); return row(l, esc(x.text)) + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + (x.kind === 'channel' ? chSel(x.id, '') + btn('setch', x.id, 'Save') : '') + btn('open', x.id, 'Open') + '</div></div>'; }).join('');
  var m = SIDE.meta && arr(SIDE.meta.runs).slice(-1)[0];
  return (h || '<div style="color:#55626F;padding:8px 0">✓ Nothing to check — every lead has its channel and trail.</div>') + (m ? '<div style="color:#8a8fa0;font-size:11px;margin-top:8px">Nightly check ' + esc(s(m.at).slice(0, 16).replace('T', ' ')) + ' · filled ' + (+m.fixed || 0) + ' · listed ' + (+m.listed || 0) + ' · texts / e-mails sent: 0</div>' : '');
}
function drawBar(){
  var hub = D.getElementById('gc-leads-hub'), a = actor(); var bar = D.getElementById('gc-lo-bar');
  if (!hub || GO.staffK(a.kind)) { if (bar && GO.staffK(a.kind)) bar.remove(); return; }
  if (!bar) { bar = D.createElement('div'); bar.id = 'gc-lo-bar'; bar.setAttribute('data-gc-keep', '1'); bar.style.cssText = 'margin:0 0 8px;font:13px Arial,sans-serif;color:#1b1640'; hub.parentNode.insertBefore(bar, hub); bar.addEventListener('click', onBar); bar.addEventListener('change', function(ev){ var t = ev.target; if (t && t.hasAttribute('data-lo-to')) t.setAttribute('data-picked', t.value); }); }
  var n = count();
  bar.innerHTML = '<button type="button" data-lo-a="newlead" style="min-height:34px;padding:4px 14px;margin-right:8px;border-radius:999px;border:1px solid #16a34a;background:#16a34a;color:#fff;font:700 13px Arial;cursor:pointer" title="A call or a text came to you or the office — put it in the CRM now (admin approval or straight to a PM)">☎️ New lead</button>'   /* patch LEADQUEUE (owner 12/16) */
    + '<button type="button" data-lo-a="toggle" style="min-height:34px;padding:4px 12px;border-radius:999px;border:1px solid #d6d3ea;background:' + (n ? '#fffbeb' : '#fff') + ';font:600 13px Arial;cursor:pointer">🧭 Lead check' + (n ? ' (' + n + ')' : ' ✓') + '</button>'
    + (OPEN ? '<div id="gc-lo-panel" style="margin-top:6px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#fff">' + panelHtml() + '</div>' : '');
}
function drawAll(){ try { drawBar(); } catch (e) {} try { drawDrawer(); } catch (e) {} }
function openPanel(id){ OPEN = true; FOCUS = s(id); try { if (W._setView) W._setView('leads'); } catch (e) {} setTimeout(function(){ drawBar(); var r = D.querySelector('#gc-lo-panel [data-lo-id="' + (W.CSS && CSS.escape ? CSS.escape(FOCUS) : FOCUS) + '"]'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); }, 400); }
function onBar(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-lo-a]') : null; if (!b) return;
  var a = b.getAttribute('data-lo-a'), id = b.getAttribute('data-lo-id'), bar = D.getElementById('gc-lo-bar');
  if (a === 'toggle') { OPEN = !OPEN; if (OPEN) pullSide(); return drawBar(); }
  if (a === 'newlead') { var nb = D.querySelector('[data-gcl-new]'); if (nb) { nb.click(); setTimeout(tryMount, 300); } else toast('Open Leads first.'); return; }   /* patch LEADQUEUE: the existing ＋ New lead form (office / admin routing) */
  if (a === 'assign') { var sel = bar.querySelector('select[data-lo-to="' + id + '"]'), o = sel && sel.selectedOptions && sel.selectedOptions[0]; return assignTo(id, sel && sel.value, !!(o && o.getAttribute('data-est'))); }
  if (a === 'approve' || a === 'grayco') return decide(id, a === 'approve' ? 'approve' : 'grayco');
  if (a === 'confirm') { var cs = bar.querySelector('select[data-lo-ch="' + id + '"]'); return confirmNew(id, cs && cs.value); }
  if (a === 'seen') return save(id, function(x){ x.intakeConfirm = Object.assign({}, x.intakeConfirm || {}, { state: 'seen', by: actor().name, at: new Date().toISOString() }); return x; }).then(drawAll);
  if (a === 'setch') { var c2 = bar.querySelector('select[data-lo-ch="' + id + '"]'); return setChannel(id, c2 && c2.value); }
  if (a === 'open') { try { W._gcLeadsHub.open(id); } catch (e) {} }
}

/* ── 8. the lead page: whose lead, the trail, "This is my own lead…" ── */
function staffIn(l){ return !!(l && l.intakeBy && GO.staffK(s(l.intakeBy.kind)) && s(l.intakeBy.name)); }
function drawDrawer(){
  var d = D.getElementById('gcl-drawer'); if (!d) return;
  var l = null; try { l = byId(W._gcLeadsHub.ui().open); } catch (e) {} if (!l) return;
  if (!d.__gcLo) { d.__gcLo = true; try { mo.observe(d, { childList: true, subtree: true }); } catch (e) {} }
  var sec = d.querySelector('#gc-lo-sec');
  var a = actor(), st = GO.ownState(l), lk = GO.lockReason(l, ctx()), w = GO.withSide(l, SIDE.by), tr = GO.trailOf(w, recs());
  var la = l.leadAuto || {}, sw = a.kind === 'admin' && staffIn(l) ? '<div style="margin-top:6px"><button type="button" data-lo-switch="' + (st === 'approved' ? 'grayco' : 'approve') + '" style="min-height:34px;border:1px solid #c9c4e6;border-radius:8px;background:#fff;padding:4px 10px;cursor:pointer">' + (st === 'approved' ? '🏢 Change to a GrayCo lead' : '👤 Change to ' + esc(s(l.intakeBy.name)) + '’s own lead') + '</button></div>' : '';   /* patch LEADAUTO: one press for an admin */
  var who = st === 'approved' ? '👤 ' + esc(GO.ownPm(l)) + '’s own lead ✓' + (la.state === 'own' ? ' <span style="color:#55626F">— first entry in our system</span>' : '') : st === 'pending' ? '🏢 GrayCo lead — 👤 ' + esc(GO.ownPm(l)) + ' marked it as his own, waiting for an admin’s OK' : '🏢 GrayCo lead' + (lk ? ' <span style="color:#55626F">— ' + esc(lk) + '</span>' : '');
  var mine = GO.staffK(a.kind) && low(l.pm || l.estimator) === low(a.name);
  var h = '<h4>🧭 Whose lead · how it came in</h4><div>' + who + '</div><div style="margin-top:4px">' + esc(GO.chanWords(GO.channelOf(w))) + '</div>'
    + sw + (mine && !st && !lk && !GO.autoNeed(l) ? '<div style="margin-top:6px"><button type="button" data-lo-own="open" style="min-height:34px;border:1px solid #c9c4e6;border-radius:8px;background:#fff;padding:4px 10px;cursor:pointer">👤 This is my own lead…</button><span data-lo-ownbox style="display:none"> <input data-lo-ownwhy placeholder="How did you get it?" style="min-height:32px;border:1px solid #c9c4e6;border-radius:8px;padding:2px 8px"> <button type="button" data-lo-own="send" style="min-height:34px;border:0;border-radius:8px;background:#16a34a;color:#fff;padding:4px 10px;cursor:pointer">Send to admin</button></span><div data-lo-ownsay style="color:#b45309;font-size:12px"></div></div>' : '')
    + (mine && lk ? '<div style="color:#55626F;font-size:12px;margin-top:4px">🔒 GrayCo lead for sure — it cannot be marked as your own.</div>' : '')
    + '<h4 style="margin-top:10px">🧭 Lead trail</h4><ol style="margin:0;padding-left:18px">' + tr.slice(-30).map(function(e){ return '<li style="margin:2px 0"><span style="color:#55626F">' + esc(s(e.at).slice(0, 16).replace('T', ' ')) + '</span> ' + esc(e.text) + '</li>'; }).join('') + '</ol>';
  if (sec && sec.getAttribute('data-sig') === h) return;
  if (!sec) { sec = D.createElement('section'); sec.id = 'gc-lo-sec'; sec.setAttribute('data-gc-keep', '1'); (d.querySelector('section') ? d.querySelector('section').parentNode : d).appendChild(sec);
    sec.addEventListener('click', function(ev){ var z = ev.target.closest && ev.target.closest('[data-lo-switch]'); if (z) { decide(sec.getAttribute('data-lead'), z.getAttribute('data-lo-switch')); return; }   /* patch LEADAUTO */
      var b = ev.target.closest && ev.target.closest('[data-lo-own]'); if (!b) return; var box = sec.querySelector('[data-lo-ownbox]'), say = sec.querySelector('[data-lo-ownsay]');
      if (b.getAttribute('data-lo-own') === 'open') { box.style.display = ''; return; }
      claim(sec.getAttribute('data-lead'), s(sec.querySelector('[data-lo-ownwhy]').value)).then(function(r){ if (!r.ok) say.textContent = r.error; else toast('👤 Sent to an admin — it stays a GrayCo lead until approved'); }); }); }
  sec.setAttribute('data-lead', s(l.id)); sec.setAttribute('data-sig', h); sec.innerHTML = h;
}

/* ── 9. the chip on the lead table ── */
function ownChip(l){ return GO.ownState(l) === 'approved' ? ' <span class="gcl-src" data-lo-own="1" title="Approved by ' + esc((l.pmOwn || {}).approvedBy || (l.ownLeadClaim || {}).decidedBy || 'an admin') + '" style="display:inline-flex;padding:0 6px;border-radius:999px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font:600 11px/1.7 Arial;white-space:nowrap">👤 PM’s own ✓</span>' : ''; }
function badge(l, big, oldKey){
  var ch = GO.channelOf(GO.withSide(l, SIDE.by)); if (!ch || ch === 'pm_own') return '';
  if (!s(l.intakeChannel) && !/^(manual|unknown|other)$/.test(s(oldKey))) return '';   /* the old chip already knows it */
  return '<span class="gcl-src" data-gcl-src="' + esc(oldKey || 'manual') + '" data-lo-ch="' + ch + '" title="' + esc('Came in: ' + GO.chanWords(ch) + (s(l.intakeChannelBy) ? ' (set by ' + s(l.intakeChannelBy) + ')' : '')) + '" style="display:inline-flex;align-items:center;gap:3px;padding:0 6px;border-radius:999px;background:#f1f5f9;border:1px solid #e2e8f0;color:#334155;font:600 ' + (big ? '12px' : '11px') + '/1.7 Arial;white-space:nowrap">' + esc(GO.chip(ch)) + '</span>' + ownChip(l);
}

/* ── wiring: no timers that call the cloud — the side list is read when the Leads tab opens ── */
var lastView = '';
function onView(){ var v = D.getElementById('gc-leads-hub') ? 'leads' : ''; if (v === 'leads' && lastView !== 'leads') { pullSide(); autoSoon(1500); } lastView = v; }
var mo = new MutationObserver(function(){ if (mo._q) return; mo._q = true; Promise.resolve().then(function(){ mo._q = false; try { wrapAppr(); onView(); if (D.getElementById('gc-leads-hub') && !D.getElementById('gc-lo-bar')) drawBar(); drawDrawer(); } catch (e) {} }); });
function start(){ try { mo.observe(D.body, { childList: true }); var m = D.querySelector('#root'); if (m) mo.observe(m, { childList: true, subtree: true }); } catch (e) {} wrapAppr(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);

W.GCLeadOriginUI = { actor: actor, onCreate: onCreate, autoRun: autoRun, answerFor: answerFor, mountForm: mountForm, pick: function(p){ W.__gcLeadOriginPick = Object.assign({ by: actor().email, at: Date.now() }, p || {}); return W.__gcLeadOriginPick; },
  cards: cards, officePending: officePending, ownPending: ownPending, toConfirm: toConfirm, checkItems: checkItems, count: count,
  assign: assignTo, decide: decide, confirm: confirmNew, setChannel: setChannel, claim: claim, badge: badge, ownChip: ownChip, side: function(){ return SIDE; }, pullSide: pullSide, applySide: applySide, openPanel: openPanel, drawBar: drawBar, drawDrawer: drawDrawer };
try { console.log('[GC] patch LEADORIGIN: leads are GrayCo’s unless an admin approves a PM’s own; channel, trail, 🧭 Lead check — window.GCLeadOriginUI'); } catch (e) {}
})();
