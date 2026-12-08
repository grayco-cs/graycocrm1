<script id="gc-patch-bspmappr">
/* __GC_PATCH_BSPMAPPR__ (owner 12/8: "show PM approvals from bid site in CRM approvals too")
   A PM picked on the bid site by someone who is not an Owner (patch BSFILL: the bid job's pmPending — "waiting for Owner approval") is a card
   on ✅ Approvals for the Owners, the same card as patch PORTFORM's:
     "⏳ PM: <name (role) from the people list> for <job> — picked by <estimator> on the bid site"   ✅ Approve · 👤 Pick another · ✕ Decline
   · Loaded with the Approvals list itself and the badge's set (bid-hub ?pmpicks=1, kept 90 s) — no timer of its own; Owners only.
   · ONE server path decides (bid-hub op 'pmpick', Owners only — 403 for anyone else): the bid job gets the PM (or the pick is cleared) and
     keeps the decision (pmDecided). The linked CRM lead / job then gets it here through PORTFORM's own approve → the Leads page's normal
     assign (ASGTEXT's one text to the PM, quiet hours) and its activity line; ✕ Decline clears it and the picker is told in the app.
   · One card per pick: a CRM lead / job whose own pmPending is the same pick as its linked bid job's shows only this card (PORTFORM's
     list leaves it out). Decided on the bid site (an Owner picked the PM there) → the CRM's card closes and the lead / job is brought in
     step the same way (once).
   · 👤 Pick another: a PM list right on the card (no popup) → ✅ Make PM.
   · Counted in the Approvals badge (the one approval set, "other" group) with PORTFORM's PM picks.
   window._gcBsPm = { load(force), picks(), decided(), rows(scope, now), decide(jobId, act, pm), trim(list), covers(kind, rec), state() } */
(function(W, D){
'use strict';
if (W._gcBsPm) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC BSPMAPPR]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function isAdmin(){ try { if (W._gcBidRole && W._gcBidRole.admin) return !!W._gcBidRole.admin(); } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function PF(){ return W._gcPortForm || null; }
function K(){ var p = PF(); return (p && p._k) || null; }
function crm(){ return W._crm || {}; }
function leadNow(id){ var k = K(); if (!s(id)) return null; try { if (k) return k.leadNow(id); } catch (e) {} return arr(crm().leads).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function projNow(id){ var k = K(); if (!s(id)) return null; try { if (k) return k.projNow(id); } catch (e) {} return arr(crm().projects).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function pendOf(x){ var p = x && x.pmPending; return p && s(p.name) ? p : null; }
function userBy(n){ var k = K(); try { return k ? k.userBy(n) : null; } catch (e) { return null; } }
function fresh(){ try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} }

/* ── the list (bid-hub ?pmpicks=1) ── */
var ST = { picks: [], decided: [], at: 0, busy: null, err: '', mine: {}, applied: {} }, LOG = [];
function sig(){ return ST.picks.map(function(p){ return p.jobId + '|' + p.at; }).join() + '#' + ST.decided.map(function(d){ return d.jobId + '|' + d.at; }).join(); }
function load(force){
  if (!isAdmin()) return Promise.resolve(ST.picks);
  if (ST.busy) return ST.busy;
  if (!force && ST.at && Date.now() - ST.at < 90000) return Promise.resolve(ST.picks);
  ST.at = Date.now();
  ST.busy = W.fetch('/.netlify/functions/bid-hub?pmpicks=1', { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
    ST.busy = null;
    if (j && Array.isArray(j.picks)) { var was = sig(); ST.picks = j.picks; ST.decided = arr(j.decided); ST.err = ''; reconcile(); if (was !== sig()) fresh(); }
    return ST.picks;
  }, function(e){ ST.busy = null; ST.err = s(e && e.message) || 'not loaded'; return ST.picks; });
  return ST.busy;
}

/* which CRM lead / job a bid job is */
function linkedTo(x, kind, rec){
  if (!x || !rec) return false; var id = s(rec.id);
  if (kind === 'L') return s(x.crmLeadId) === id || (!!s(x.jobId) && (s(rec.subPortal && rec.subPortal.jobId) === s(x.jobId) || s(rec.bidPortalJob) === s(x.jobId)));
  return s(x.crmProjectId) === id || (!!s(x.jobId) && s(rec.bidJobId) === s(x.jobId));
}
function samePick(a, b){ return !!s(a) && !!s(b) && low(a) === low(b); }
function crmRecs(x){
  var out = [], l = leadNow(x.crmLeadId), p = projNow(x.crmProjectId);
  if (p) out.push({ kind: 'P', id: s(p.id), x: p });
  if (l) out.push({ kind: 'L', id: s(l.id), x: l });
  return out;
}
/* a CRM lead / job whose own waiting pick is this card's (or was decided on the bid site since) → PORTFORM shows no second card */
function covers(kind, rec){
  var pd = pendOf(rec); if (!pd) return false;
  if (ST.picks.some(function(x){ return linkedTo(x, kind, rec) && samePick(x.pm && x.pm.name, pd.name); })) return true;
  return ST.decided.some(function(d){ return linkedTo(d, kind, rec) && samePick(d.pendingName, pd.name) && (Date.parse(d.at) || 0) >= (Date.parse(pd.at) || 0); });
}
function trim(list){ if (!isAdmin() || (!ST.picks.length && !ST.decided.length)) return list; return arr(list).filter(function(it){ return !(it && it.x && covers(it.kind, it.x)); }); }

/* ── the cards ── */
function pmLabel(pm){ pm = pm || {}; var u = userBy(pm.email) || userBy(pm.name), n = s(u && u.name) || s(pm.name), r = s(u && u.role) || s(pm.role); return n ? n + (r ? ' (' + r + ')' : '') : (r || 'a PM'); }
function byName(by){ by = by || {}; var u = userBy(by.email) || userBy(by.name); return s(u && u.name) || s(by.name) || s(by.email) || 'staff'; }
function crmName(pm){ pm = pm || {}; var u = userBy(pm.email) || userBy(pm.name); return s(u && u.name) || s(pm.name); }
var PICK = {}, SEL = {}, BUSY = {}, MSG = {};
function keyOf(x){ return 'bp:pm:' + s(x.jobId); }
function rows(sc, now){
  if (!isAdmin() || (sc && sc.kind && sc.kind !== 'admin')) return [];
  load(false); wrapRow();
  return ST.picks.filter(function(x){ return ST.mine[x.jobId] !== s(x.at); }).map(function(x){
    var recs = crmRecs(x), merged = recs.filter(function(c){ var pd = pendOf(c.x); return pd && samePick(pd.name, x.pm && x.pm.name); })[0], p = recs.filter(function(c){ return c.kind === 'P'; })[0];
    var key = keyOf(x);
    return { key: key, id: s(x.jobId), src: 'bp', group: 'other', kind: 'pm_pick', kindL: 'PM pick', icon: '👷',
      title: '⏳ PM: ' + pmLabel(x.pm) + ' for ' + s(x.title) + ' — picked by ' + byName(x.by) + ' on the bid site', pid: p ? p.id : '', job: [s(x.po), s(x.title)].filter(Boolean).join(' · '), pm: s(x.pm && x.pm.name),
      step: 'admin', waits: 'an Owner', since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false,
      chain: 'The PM is not told until an Owner approves' + (merged ? ' · the same pick as the CRM ' + (merged.kind === 'P' ? 'job' : 'lead') : '') + (MSG[key] ? ' · ' + MSG[key] : ''),
      approve: { l: BUSY[x.jobId] ? 'Working…' : '✅ Approve', f: function(){ return decide(x.jobId, 'approve'); } },
      edit: { l: '👤 Pick another', f: function(){ PICK[key] = !PICK[key]; fresh(); } },
      doc: { l: '✕ Decline', f: function(){ return decide(x.jobId, 'decline'); } }, open: null, drop: 'td:pmpick_bs_' + s(x.jobId) };
  });
}
/* the ✅ Approvals list: these cards, each in place of its plain badge-set line (drop); PORTFORM's PM-pick cards likewise (the same key as
   PORTFORM's own row — the list keeps PORTFORM's, only the plain line goes) */
function apxRows(sc, now){
  var out = rows(sc, now);
  try { var P = PF(); if (P && P.rows && isAdmin()) arr(P.rows(sc, now)).forEach(function(r){ var m = /^pmpick:(\w):(.+)$/.exec(s(r.key)); if (m) out.push(Object.assign({}, r, { drop: 'td:pmpick_' + m[1] + '_' + m[2] })); }); } catch (e) { warn(e); }
  return out;
}
/* 👤 Pick another — the PM list on the card itself (the Approvals card's per-row hook) */
function pickHtml(r){
  var x = ST.picks.filter(function(y){ return keyOf(y) === r.key; })[0]; if (!x) return '';
  var ppl = []; try { ppl = PF() ? PF().people('pm', '') : []; } catch (e) { warn(e); }
  var cur = SEL[r.key] || '';
  return '<div class="bspm-pick" data-bspm-pick="' + esc(r.key) + '"><label class="bspm-l">👤 PM for ' + esc(x.title) + ' <select data-bspm-sel="' + esc(r.key) + '"><option value="">— pick —</option>'
    + ppl.filter(function(u){ return !samePick(u.name, x.pm && x.pm.name); }).map(function(u){ return '<option value="' + esc(u.name) + '"' + (cur === u.name ? ' selected' : '') + '>' + esc(u.name) + (u.tag ? ' — ' + esc(u.tag) : '') + '</option>'; }).join('')
    + '</select></label><button type="button" class="apx-b go" data-bspm-go="' + esc(r.key) + '">✅ Make PM</button><button type="button" class="apx-b op" data-bspm-x="' + esc(r.key) + '">Cancel</button>'
    + '<span class="bspm-msg" data-bspm-msg="' + esc(r.key) + '"></span></div>';
}
function wrapRow(){
  var f = W._gcAutoApRowHtml; if (f && f.__bspm) return;
  var w = function(r){ var h = ''; try { h = typeof f === 'function' ? s(f.apply(this, arguments)) : ''; } catch (e) { warn(e); } try { if (r && PICK[r.key] && /^bp:pm:/.test(s(r.key))) h += pickHtml(r); } catch (e) { warn(e); } return h; };
  w.__bspm = true; W._gcAutoApRowHtml = w;
}
D.addEventListener('change', function(ev){ var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-bspm-sel')) SEL[t.getAttribute('data-bspm-sel')] = t.value; }, true);
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-bspm-go],[data-bspm-x]') : null; if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  var key = t.getAttribute('data-bspm-go') || t.getAttribute('data-bspm-x');
  if (t.hasAttribute('data-bspm-x')) { delete PICK[key]; fresh(); return; }
  var box = t.closest('[data-bspm-pick]'), sel = box && box.querySelector('[data-bspm-sel]'), name = s((sel && sel.value) || SEL[key]);
  var msg = box && box.querySelector('[data-bspm-msg]');
  if (!name) { if (msg) msg.textContent = 'Pick the PM first.'; return; }
  var u = userBy(name);
  decide(key.replace(/^bp:pm:/, ''), 'other', { name: s(u && u.name) || name, email: low(u && u.email) });
}, true);

/* ── deciding: the server first (the bid job), then the CRM lead / job the normal way ── */
function post(body){
  return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); });
}
function decide(jobId, act, pm){
  if (!isAdmin()) { toast('Only an Owner approves the PM.', true); return Promise.resolve(false); }
  if (BUSY[jobId]) return BUSY[jobId];
  var x = ST.picks.filter(function(y){ return s(y.jobId) === s(jobId); })[0]; if (!x) return Promise.resolve(false);
  var key = keyOf(x); delete MSG[key];
  return (BUSY[jobId] = post({ op: 'pmpick', jobId: jobId, act: act, pm: pm || null, pendingAt: s(x.at) }).then(function(j){
    if (!j.ok) {
      delete BUSY[jobId];
      if (j.already || j.__s === 409) { MSG[key] = s(j.error) || 'Decided already'; ST.at = 0; load(true); }
      else MSG[key] = s(j.error) || 'Not saved — try again.';
      toast(MSG[key], true); fresh(); return false;
    }
    ST.mine[jobId] = s(x.at); delete PICK[key];
    ST.picks = ST.picks.filter(function(y){ return s(y.jobId) !== s(jobId); });
    if (j.decided) ST.decided = ST.decided.filter(function(d){ return s(d.jobId) !== s(jobId); }).concat([{ jobId: s(jobId), crmLeadId: s(x.crmLeadId), crmProjectId: s(x.crmProjectId), act: s(j.decided.act), pendingName: s(x.pm && x.pm.name), pendingAt: s(x.at), at: s(j.decided.at), via: 'crm', pm: j.pm }]);
    fresh();
    return crmSide(x, act, j).then(function(r){ delete BUSY[jobId]; LOG.push({ at: new Date().toISOString(), job: jobId, act: act, pm: j.pm ? crmName(j.pm) : '', crm: r }); fresh(); return true; });
  }, function(){ delete BUSY[jobId]; MSG[key] = 'Not saved — check the connection and try again.'; toast(MSG[key], true); fresh(); return false; }));
}
/* the linked CRM lead / job: PORTFORM's approve (the normal assign → the PM's one text, its activity line) — or decline (the picker told) */
function crmSide(x, act, j){
  var P = PF(), k = K(), recs = crmRecs(x), t = recs[0] || null, pmName = j.pm ? crmName(j.pm) : '', title = s(x.title) || 'the job';
  var by = (k && k.me && k.me().name) || 'an Owner';
  var quiet = function(c, text, f){ if (!k) return; try { var g = function(y){ if (f) f(y); k.act(y, text); };   /* PORTFORM's own activity line */ return c.kind === 'P' ? k.patchP(c.id, g) : k.patchL(c.id, g); } catch (e) { warn(e); } };
  if (act === 'approve' || act === 'other') {
    if (!t || !P) {   /* not linked to a CRM lead / job here: the PM is told once (in the app; a text per their settings) */
      try { if (W._gcNotify && pmName) W._gcNotify(j.pm.email || pmName, { kind: 'assign', title: 'You are the PM on ' + title, body: 'Approved by ' + by + ' (bid site).', link: '' }); } catch (e) {}
      toast('✅ ' + (pmName || 'The PM') + ' is the PM on the bid job'); return Promise.resolve('notified');
    }
    return Promise.resolve(P.approve(t.kind, t.id, pmName)).then(function(){
      recs.slice(1).forEach(function(c){ var pd = pendOf(c.x); if (pd) quiet(c, 'PM: ' + pmName + ' (approved on the ' + (t.kind === 'P' ? 'CRM job' : 'lead') + ')', function(y){ delete y.pmPending; }); });
      return t.kind + ':' + t.id;
    });
  }
  /* decline */
  var withPend = recs.filter(function(c){ var pd = pendOf(c.x); return pd && samePick(pd.name, x.pm && x.pm.name); });
  if (withPend.length && P) return Promise.resolve(P.decline(withPend[0].kind, withPend[0].id)).then(function(){ withPend.slice(1).forEach(function(c){ quiet(c, 'PM pick declined: ' + s(x.pm && x.pm.name), function(y){ delete y.pmPending; }); }); return 'declined:' + withPend[0].kind + ':' + withPend[0].id; });
  if (t) quiet(t, 'PM pick declined: ' + s(x.pm && x.pm.name) + ' (bid site, by ' + by + ')');
  var pk = j.picker || x.by || {};
  try { if (W._gcNotify && (pk.email || pk.name)) W._gcNotify(pk.email || pk.name, { kind: 'info', quiet: true, title: 'PM pick declined', body: by + ' declined ' + s(x.pm && x.pm.name) + ' as PM for ' + title + '. Pick another on the bid site.', link: t ? (t.kind === 'P' ? '#job/' + t.id : '#lead/' + t.id) : '' }); } catch (e) {}
  toast('Declined — ' + byName(pk) + ' is told in the app');
  return Promise.resolve('declined');
}
/* decided on the bid site (or by another Owner) → this computer's CRM lead / job in step, once (Owners only) */
function reconcile(){
  if (!isAdmin() || !PF()) return;
  ST.decided.forEach(function(d){
    var k = s(d.jobId) + '|' + s(d.at); if (ST.applied[k] || (ST.mine[d.jobId] && ST.mine[d.jobId] === s(d.pendingAt))) return;
    var recs = crmRecs(d), hit = recs.filter(function(c){ var pd = pendOf(c.x); return pd && samePick(pd.name, d.pendingName) && (Date.parse(d.at) || 0) >= (Date.parse(pd.at) || 0); });
    if (!hit.length) return;   /* nothing waiting here (or the CRM lists are not loaded yet) — looked at again on the next load */
    ST.applied[k] = 1;
    var c = hit[0], name = d.pm ? crmName(d.pm) : '';
    try {
      if (d.act === 'declined' || !name) { var kk = K(); if (kk) { var g = function(y){ delete y.pmPending; y.pmDeclined = { name: s(d.pendingName), by: s(d.by), at: s(d.at) }; kk.act(y, 'PM pick declined: ' + s(d.pendingName) + ' (by ' + (s(d.by) || 'an Owner') + ')'); }; if (c.kind === 'P') kk.patchP(c.id, g); else kk.patchL(c.id, g); } }
      else PF().approve(c.kind, c.id, name);
      LOG.push({ at: new Date().toISOString(), reconciled: c.kind + ':' + c.id, act: d.act, pm: name, via: d.via });
    } catch (e) { warn(e); }
  });
}

/* ── the one approval set (the ✅ badge, the To-Do chip): one count per PM-pick card ── */
function setAdd(r){
  try {
    if (!r || !r.groups || !isAdmin()) return r;
    load(false);
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    var add = function(id, title, f){ if (have[id]) return; have[id] = 1; n++; g.push({ id: id, title: title, sub: 'PM pick — waits on an Owner', act: { l: '✅ Approve', f: f } }); };
    rows({ kind: 'admin' }, Date.now()).forEach(function(x){ add('pmpick_bs_' + x.id, '👷 ' + x.title, x.approve.f); });
    var P = PF(); if (P && P.pending) arr(P.pending()).forEach(function(it){ add('pmpick_' + it.kind + '_' + it.id, '👷 PM: ' + s(it.p && it.p.name) + ' for ' + s(it.name) + ' — waiting for Owner approval', function(){ return P.approve(it.kind, it.id); }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' PM pick' + (n === 1 ? '' : 's'); }
  } catch (e) { warn(e); }
  return r;
}
(function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcBsPm) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcBsPm = true; W._gcApprovalSet = w;
})();
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(apxRows);
(function(){ try { var st = D.createElement('style'); st.id = 'bspm-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.bspm-pick{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;padding:8px;border:1px solid #fcd34d;border-radius:9px;background:#fffbeb;box-sizing:border-box;max-width:100%}'
    + '.bspm-pick .bspm-l{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font:600 13px Arial,sans-serif;color:#78350f;flex:1 1 220px;min-width:0}'
    + '.bspm-pick select{flex:1 1 160px;min-width:0;max-width:100%;min-height:36px;border:1px solid #d6d3d1;border-radius:7px;padding:5px 8px;font:14px Arial,sans-serif;background:#fff;color:#1f2937}'
    + '.bspm-pick .bspm-msg{width:100%;font-size:12.5px;color:#b91c1c}.bspm-pick .bspm-msg:empty{display:none}';
  (D.head || D.documentElement).appendChild(st); } catch (e) {} })();
W._gcBsPm = { load: load, picks: function(){ return ST.picks.slice(); }, decided: function(){ return ST.decided.slice(); }, rows: rows, decide: decide, trim: trim, covers: covers, reconcile: reconcile,
  state: function(){ return { picks: ST.picks.length, decided: ST.decided.length, at: ST.at, err: ST.err, pickOpen: Object.keys(PICK) }; }, log: function(){ return LOG.slice(); } };
try { console.log('[GC] patch BSPMAPPR: bid-site PM picks on ✅ Approvals — _gcBsPm'); } catch (e) {}
})(window, document);
</script>
