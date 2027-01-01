/* patch MSGCLEAR (owner 12/17, 💬 Messages → "For you (31)", the pointer at the card's right edge: "I need to be able to clear messages
   by clicking a button where my pointer is" · "a delete button and a clear button, both small buttons top right"; on an Estimator's
   screen: "why would he have these messages at all … those are messages for Owner 1"). Inside the JOBMENTION block (forMe / meP / toast).
   ✓ Clear = read for ME only; 🗑 Delete = gone from MY Messages (listed under "🗑 Deleted (n)", ↺ Restore). Never a delete for anyone:
   gc_job_messages is not touched, the message stays on the job's thread for everyone. One record per person per message
   ({ id: 'jx:<me>:<message id>', mid, pid, at, st: 'clr' | 'del' | '', by, deletedBy, deletedAt }) in the per-person read list that
   already syncs between devices (gc_apx_decided_approvals, newest updatedAt wins per record — patch APPRSYNC). Undo = a newer record.
   Owner 1 (⚙ Team roles; not set → an Admin): the robot / unfiled items (no job, no lead) — 📥 Unsorted + its Move tools, and they count
   in Owner 1's For you and 💬 badge. Everyone else: their own jobs' / leads' threads and what names them (@Office = office-role people).
   API: window._gcMsgClr = { set(list), deletedHtml(), refresh(), recs() } · window._gcMsgOwn = { owner1(), bidGroups(g, router), leadKeep(lead, msgs) } */
var MC = { open: false, o1: null, o1At: 0 };
function mcKey(){ var me = meP(); return me ? (me.e || low(me.id) || low(me.n)) : ''; }
function mcRecs(){ try { var A = W._gcApprShared, k = mcKey(); return A && A.clrList && k ? A.clrList(k) : {}; } catch (e) { return {}; } }
function mcHidden(m){ var r = mcRecs()[s(m && m.id)]; return !!(r && (r.st === 'clr' || r.st === 'del')); }
function mcSig(){ try { var r = localStorage.getItem('gc_apx_decided_approvals') || ''; return r.length + r.slice(-40); } catch (e) { return ''; } }
function mcVas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* Owner 1 by ROLE: the saved Team role (or the "Owner 1" title); nobody holds it → an Admin */
function mcOwner1(){
  if (Date.now() - MC.o1At < 2000 && MC.o1 !== null) return MC.o1;
  var me = meP(), R = W._gcRoleHolders, v = false;
  if (me && R) {
    var h = null; try { h = R.holder('owner1'); } catch (e) {}
    if (h) v = (!!me.e && low(h.email) === me.e) || (!!me.id && s(h.id) === me.id);
    else { try { v = !!(me.e && R.isOwnerPerson(me.e)); } catch (e) {} if (!v) { var u = userBy(me.e || me.n); v = !!u && /^admin$/i.test(s(u.role)); } }
  }
  MC.o1 = v; MC.o1At = Date.now(); return v;
}
var JB = { src: null, m: {} };
function jobOf(pid){ var P = projects(); if (JB.src !== P) { JB = { src: P, m: {} }; P.forEach(function(p){ if (p && p.id) JB.m[s(p.id)] = p; }); } return JB.m[s(pid)] || null; }
function personIs(v, me){ v = s(v); if (!v || !me) return false; return same(v.indexOf('@') > 0 ? { id: '', e: low(v), n: '' } : { id: '', e: '', n: clean(v) }, me); }
function mineRec(p, me, keys){ if (!p || !me) return false; for (var i = 0; i < keys.length; i++) if (personIs(p[keys[i]], me)) return true; return false; }
var JKEYS = ['pm', 'projectManager', 'estimator', 'super', 'superintendent', 'assignedTo', 'assignee', 'apm', 'salesRep'];
function mineJob(p, me){ if (mineRec(p, me, JKEYS)) return true; try { if (p && W._gcMyScope && W._gcMyScope.on() && arr(W._gcMyScope.jobs([p])).length) return true; } catch (e) {} return false; }
/* a robot / unfiled item: no CRM job, no lead, not a bid-site thread */
function mcSys(m){ return !!m && !jobOf(m.pid) && !/^bidjob:/.test(s(m.pid)) && !s(m.onLead) && !(m.manual && s(m.dir) === 'out') && !(W._gcMsgLeadOf && W._gcMsgLeadOf(m)); }
/* patch NOTMINE (owner 12/23): it names an active person → it is theirs, not Owner 1's */
function mcTaken(m){
  if (s(m && m.authorId) === 'job-assign') { if (arr(m.notify).length) return arr(m.notify).some(function(x){ return !!mcLive(x); }); }
  var r = null; try { r = recipients(m); } catch (e) {}
  return arr(r).some(function(x){ return x && x.why === 'mention' && mcLive(x); });
}
function mcLive(x){ var u = userBy(low(x.e)) || userBy(x.n); return !!u && u.active !== false && !u.archived && !u.deleted; }
/* an assignment notice about something I assigned (to someone else or to myself) */
function mcMyAssign(m, me){
  if (s(m && m.authorId) !== 'job-assign') return false; if (s(m.by)) return !!me.e && low(m.by) === me.e;
  var w = /· assigned by (.+?)(?:\s*\((?:by )?text[^)]*\))?\. (?:They said|Open)/.exec(s(m.text)); return !!w && !!me.n && low(w[1]) === low(me.n);
}
function mcTagged(m, me){ var t = arr(m && m.tags); return (!!me.id && t.indexOf(me.id) >= 0) || (!!me.e && t.indexOf(me.e) >= 0); }
/* a customer's text (no "who is told" list): the person tagged, Owner 1, or the job's own people — never everyone */
function mcSmsOk(m, me){ return mcTagged(m, me) || mcOwner1() || mineJob(jobOf(m.pid), me); }
function mcNamesMe(m, me){
  if (!m || !me) return false;
  if (mcTagged(m, me)) return true;
  var r = null; try { r = recipients(m); } catch (e) {}
  if (r && r.some(function(x){ return same(x, me); })) return true;
  return arr(m.routes).some(function(rt){ return rt && (personIs(rt.to, me) || personIs(rt.toName, me)); });
}
function mcMsgs(){ return lsJ('gc_job_messages', []); }
function mcMsg(id){ var l = arr(mcMsgs()); for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === id) return l[i]; return null; }
/* the mention To-Do follows a clear (and its undo) */
function mcTodos(mids, on){
  var me = meP(); if (!me || !mids.length) return;
  var list = lsJ('gc_office_tasks', []); if (!Array.isArray(list)) return;
  var at = nowIso(), ch = false;
  list.forEach(function(t){
    if (!t || t.kind !== 'mention' || t.source !== 'Job Messages' || mids.indexOf(s(t.msgId)) < 0) return;
    var who = s(t.forUser); if (!same({ id: '', e: who.indexOf('@') > 0 ? low(who) : '', n: who.indexOf('@') > 0 ? s(t.assignee) : who }, me)) return;
    if (on && !t.done) { t.done = true; t.doneAt = at; t.doneBy = me.n; t.doneWhy = 'cleared in Messages'; t.updatedAt = at; ch = true; }
    else if (!on && t.done && t.doneWhy === 'cleared in Messages') { t.done = false; t.doneAt = ''; t.doneWhy = ''; t.updatedAt = at; ch = true; }
  });
  if (ch) tasksSave(list);
}
function mcSet(list){
  var A = W._gcApprShared, k = mcKey();
  if (!A || !A.clr || !k || !list.length) { toast('Not saved — try again in a moment.'); return false; }
  var now = nowIso(), R = mcRecs(), on = [], off = [];
  A.clr(list.map(function(x){
    var m = x.m, mid = s(m.id), prev = R[mid];
    var r = { id: 'jx:' + k + ':' + mid, mid: mid, pid: s(m.pid), at: s(m.at), st: x.st, by: k };
    if (x.st === 'del') { r.deletedBy = k; r.deletedAt = now; } else if (prev && prev.deletedAt) { r.deletedBy = prev.deletedBy; r.deletedAt = prev.deletedAt; }
    if (x.st === 'clr') r.clearedAt = now;
    if (!x.st) r.undoneAt = now;
    (x.st ? on : off).push(mid);
    return r;
  }));
  try { mcTodos(on, true); mcTodos(off, false); } catch (e) { warn(e); }
  mcRefresh();
  return true;
}
function mcRefresh(){
  FM.sig = '';
  try { paint(); } catch (e) {}
  try { if (typeof W._gcTopbarSync === 'function') W._gcTopbarSync(); } catch (e) {}   /* the top bar's 💬 count at once (it syncs every 6 s) */
  try { if (W._gcRefreshAlerts) W._gcRefreshAlerts(); } catch (e) {}
  try { if (typeof W._gcRpMsgDraw === 'function') W._gcRpMsgDraw(); } catch (e) { warn(e); }
  /* the phone's "Pick a job to message" list has its own copy of For you */
  try {
    var jp = D.getElementById('_jpForYou'); if (!jp) return;
    jp.innerHTML = W._gcJobMsgForYouHtml();
    Array.prototype.forEach.call(jp.querySelectorAll('.gcjm-fyi[data-pid]'), function(row){
      row.onclick = function(){ var pid = row.getAttribute('data-pid'), ov = jp.parentElement && jp.parentElement.parentElement; if (ov && ov !== D.body) ov.remove(); if (W._gcOpenJobMessages) W._gcOpenJobMessages(pid); };
    });
  } catch (e) { warn(e); }
}
function mcCss(){
  if (D.getElementById('gcmc-css')) return;
  var st = D.createElement('style'); st.id = 'gcmc-css';
  st.textContent = '.gcjm-mcb{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:32px;height:32px;padding:0 9px;border:1px solid #fecdd3;border-radius:8px;background:#fff;color:#9f1239;font:700 12px Arial,sans-serif;cursor:pointer;touch-action:manipulation;box-sizing:border-box;white-space:nowrap;-webkit-tap-highlight-color:rgba(225,29,72,.15)}'
    + '.gcjm-mcb:hover{background:#fff1f2}.gcjm-mcb:focus-visible{outline:2px solid #e11d48;outline-offset:1px}'
    + '.gcjm-fya{position:absolute;top:5px;right:5px;display:flex;gap:4px;z-index:1}'
    + '.gcjm-fya [data-mc="clear"]{color:#166534;border-color:#bbf7d0}.gcjm-fya [data-mc="clear"]:hover{background:#f0fdf4}.gcjm-fya [data-mc="del"]{padding:0}'
    + '.gcjm-fyt{max-width:110ch}'
    + '@media (max-width:700px){.gcjm-toast{bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:calc(100vw - 24px);max-width:none!important;box-sizing:border-box}.gcjm-mcb{min-width:36px;height:36px}.gcjm-fya .gcjm-lbl{display:none}.gcjm-fyw .gcjm-fyi{padding-right:88px!important}}'
    /* the thread view uses the screen too (desk); the bubbles keep a readable line length */
    + '@media (min-width:900px){#_gcJobMsgOv{padding:20px!important}#_gcJobMsgOv>div{max-width:none!important}#_jmThread>div>div:first-child{max-width:min(80%,900px)!important}}';
  (D.head || D.documentElement).appendChild(st);
}
mcCss();
function mcCard(x, can){
  var m = x.m, who = s(m.authorName) || 'Someone', sys = !!x.sys;
  var txt = sys ? '<b>' + esc(who) + '</b>' + (x.mention ? ' @mentioned you' : '') + ' — no job or lead yet: ' + esc(s(m.text).slice(0, 180))
    : '<b>' + esc(who) + '</b> ' + (x.mention ? '@mentioned you on' : 'wrote on your job') + ' <b>' + esc(jobLabel(m.pid)) + '</b>' + coTag(m.pid) + ': ' + esc(s(m.text).slice(0, 180));
  return '<div class="gcjm-fyw" data-mid="' + esc(m.id) + '" style="position:relative;margin:5px 0 0">'
    + '<button type="button" class="gcjm-fyi" ' + (sys ? 'data-mc-sys="1"' : 'data-pid="' + esc(m.pid) + '"') + ' data-mid="' + esc(m.id) + '" data-mention="' + (x.mention ? '1' : '0') + '" style="display:flex;gap:8px;align-items:flex-start;width:100%;text-align:left;background:#fff;border:1px solid #fecdd3;border-radius:8px;padding:9px ' + (can ? '124px' : '10px') + ' 9px 10px;margin:0;cursor:pointer;font:13px Arial,sans-serif;color:#0f2440;min-height:44px;touch-action:manipulation;box-sizing:border-box">'
    + '<span style="flex:0 0 auto;width:22px;height:22px;border-radius:11px;background:' + (sys ? '#c2410c' : x.mention ? '#e11d48' : '#2563eb') + ';color:#fff;font-weight:800;display:inline-flex;align-items:center;justify-content:center;font-size:12px">' + (sys ? '!' : x.mention ? '@' : '💬') + '</span>'
    + '<span class="gcjm-fyt" style="min-width:0;overflow-wrap:anywhere">' + txt
    + '<span style="display:block;color:#64748b;font-size:11px;margin-top:2px">' + esc(when(m.at)) + (sys ? (mcOwner1() ? ' · tap to file it in 📥 Unsorted' : ' · ✓ Clear it when done') : ' · tap to open the thread') + '</span></span></button>'
    + (W._gcBidProj && W._gcBidProj.chip(m) ? '<div class="gcbproj-fy" style="padding:0 10px 0 41px">' + W._gcBidProj.chip(m) + '</div>' : '')   /* patch BIDINBOX */
    + (can ? '<span class="gcjm-fya"><button type="button" class="gcjm-mcb" data-mc="del" data-mid="' + esc(m.id) + '" title="Delete from my Messages (it stays on the job’s thread for everyone)" aria-label="Delete from my Messages">🗑</button>'
      + '<button type="button" class="gcjm-mcb" data-mc="clear" data-mid="' + esc(m.id) + '" title="Clear — mark read (it stays on the job’s thread)" aria-label="Clear — mark read">✓<span class="gcjm-lbl"> Clear</span></button></span>' : '')
    + '</div>';
}
W._gcJobMsgForYouHtml = function(){
  var l = forMeCo(); if (!l.length) return '';   /* patch COLEAK2 */
  var can = !mcVas();
  return '<div class="gcjm-fy" data-gc-keep="1" style="background:#fff1f2;border:1px solid #fecdd3;border-radius:10px;padding:8px 10px;margin:0 0 10px;font-family:Arial,sans-serif">'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><div style="font-weight:800;color:#9f1239;font-size:13px;flex:1 1 auto">🔔 For you (' + l.length + ')</div>'
    + (can ? '<button type="button" class="gcjm-mcb" data-mc="clearall" title="Clear every message in For you (each stays on its job’s thread)" style="height:36px">✓ Clear all</button>' : '') + '</div>'
    + l.slice(0, 30).map(function(x){ return mcCard(x, can); }).join('') + '</div>';
};
function mcDeletedHtml(){
  var R = mcRecs(), ids = Object.keys(R).filter(function(k){ return R[k] && R[k].st === 'del'; }); if (!ids.length) return '';
  var by = {}; arr(mcMsgs()).forEach(function(m){ if (m && m.id) by[m.id] = m; });
  var rows = ids.map(function(id){ return by[id]; }).filter(Boolean).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
  if (!rows.length) return '';
  return '<div class="gcmc-del" data-gc-keep="1" style="margin:14px 0 4px;font:13px Arial,sans-serif">'
    + '<button type="button" data-mc="deleted" aria-expanded="' + MC.open + '" style="background:none;border:0;color:#64748b;font:600 13px Arial,sans-serif;cursor:pointer;padding:8px 4px;min-height:36px;text-decoration:underline">🗑 Deleted (' + rows.length + ')</button>'
    + (MC.open ? '<div style="font-size:12px;color:#64748b;margin:0 4px 4px">Hidden from your Messages only — each is still on its job’s thread for everyone.</div>' + rows.slice(0, 60).map(function(m){
      return '<div data-mc-del-row="' + esc(m.id) + '" style="display:flex;gap:8px;align-items:flex-start;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin:5px 0 0">'
        + '<span style="flex:1 1 auto;min-width:0;overflow-wrap:anywhere;max-width:110ch;color:#334155"><b>' + esc(s(m.authorName) || 'Someone') + '</b>' + (jobOf(m.pid) ? ' on <b>' + esc(jobLabel(m.pid)) + '</b>' : '') + ': ' + esc(s(m.text).slice(0, 180))
        + '<span style="display:block;color:#94a3b8;font-size:11px;margin-top:2px">' + esc(when(m.at)) + '</span></span>'
        + '<button type="button" class="gcjm-mcb" data-mc="restore" data-mid="' + esc(m.id) + '" style="height:36px">↺ Restore</button></div>';
    }).join('') : '') + '</div>';
}
function mcLabel(m){ var j = jobOf(m.pid); return j ? ' — ' + s(m.authorName || 'Someone') + ' on ' + jobLabel(m.pid) : ''; }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-mc],[data-mc-sys]'); if (!b) return;
  var act = b.getAttribute('data-mc');
  if (act === 'undo') return;   /* the toast's own button */
  ev.preventDefault(); ev.stopPropagation();   /* never opens the thread under it */
  try {
    if (b.hasAttribute('data-mc-sys')) {   /* a robot item for Owner 1: show it in 📥 Unsorted (Move) */
      var id0 = b.getAttribute('data-mid'), go = function(){ var row = D.querySelector('.gc-qa-urow [data-qa-pick="' + (W.CSS && CSS.escape ? CSS.escape(id0) : id0) + '"]'); row = row && row.closest('.gc-qa-urow'); if (row) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); row.style.boxShadow = '0 0 0 3px #fdba74'; later(function(){ row.style.boxShadow = ''; }, 2500); } };
      if (!D.getElementById('gc-rp-msg') && typeof W._setView === 'function') { var o = D.getElementById('_jpForYou'); o = o && o.parentElement && o.parentElement.parentElement; if (o && o !== D.body) o.remove(); W._setView('messages'); later(go, 1500); } else go();
      return;
    }
    var mid = b.getAttribute('data-mid'), x = null;
    if (act === 'clear' || act === 'del' || act === 'restore') {
      forMeCo().forEach(function(y){ if (y.m.id === mid) x = y.m; }); if (!x) x = mcMsg(mid); if (!x) return;
    }
    if (act === 'clear') { if (mcSet([{ m: x, st: 'clr' }])) toast('✓ Cleared' + mcLabel(x) + ' (still on the job’s thread)', function(){ mcSet([{ m: x, st: '' }]); }); }
    else if (act === 'del') { if (mcSet([{ m: x, st: 'del' }])) toast('🗑 Deleted from your Messages' + mcLabel(x) + ' — still on the job’s thread for everyone', function(){ mcSet([{ m: x, st: '' }]); }); }
    else if (act === 'restore') { if (mcSet([{ m: x, st: '' }])) toast('↺ Restored to your Messages.'); }
    else if (act === 'clearall') {
      var all = forMeCo().map(function(y){ return y.m; }); if (!all.length) return;
      if (mcSet(all.map(function(m){ return { m: m, st: 'clr' }; }))) toast('✓ Cleared ' + all.length + ' message' + (all.length === 1 ? '' : 's') + ' (still on each job’s thread)', function(){ mcSet(all.map(function(m){ return { m: m, st: '' }; })); });
    }
    else if (act === 'deleted') { MC.open = !MC.open; mcRefresh(); }
  } catch (e) { warn(e); }
}, true);
W._gcMsgClr = { set: mcSet, deletedHtml: mcDeletedHtml, refresh: mcRefresh, recs: mcRecs };
W._gcMsgOwn = {
  owner1: mcOwner1,
  /* 🏗 Bid jobs: Owner 1 and the people who route them see all; anyone else only the items that name them */
  bidGroups: function(g, router){ if (router || mcOwner1()) return g; var me = meP(); if (!me) return []; return arr(g).map(function(x){ return Object.assign({}, x, { items: arr(x.items).filter(function(m){ return mcNamesMe(m, me); }) }); }).filter(function(x){ return x.items.length; }); },
  /* 📋 Lead threads: Owner 1 all; anyone else their own leads or a thread that names them */
  leadKeep: function(lead, list){ if (mcOwner1()) return true; var me = meP(); if (!me) return false; return mineRec(lead, me, ['pm', 'estimator', 'assignedTo', 'assignee', 'salesRep', 'owner', 'claimedBy']) || arr(list).some(function(m){ return mcNamesMe(m, me); }); }
};
