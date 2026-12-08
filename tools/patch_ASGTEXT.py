#!/usr/bin/env python3
"""patch ASGTEXT — a lead a PERSON assigns: the hold ends and the assignee gets a text (owner 12/8: "When I assign leads to people
the PM should get a text for new lead — did [the assignee] get this text?" He didn't.)

  python3 tools/patch_ASGTEXT.py [index.html]

Why no text went: on a commercial / bid lead the Leads table's Assigned cell writes the ESTIMATOR (patch BIDROLE: pm stays empty
until the bid is won); the server's "lead assigned" text for a lead that is not a customer lead only reached people whose
"New leads assigned to me" switch was on — off by default for an Owner — so nobody was texted. Now (server: _lib/bid-alerts.js
notifyAssigned o.manual, _lib/smsalert.js asgText, bid-inbox.js ?notify=1 { manual: true }) a person's assignment texts the
assignee whoever it is (quiet hours apply: held texts go at 7 AM and say so on the lead), once per lead and assignee.

This page:
  1. window._gcAsgText.stamp(lead, name, by) — called by every assign path's save (Leads table / lead page, Lead Inbox): the
     assignee's e-mail is the named person's (a bid assigned to someone else no longer keeps the previous estimator's e-mail —
     the lead shows on THAT person's pages and the text goes to them), and a LEADHOLD hold still on the lead ends:
     hold.state 'released by assignment' (to, doneBy, doneAt) + "⏳ Hold ended — released by assignment" on its activity.
  2. A watcher (every 4 s, and on gc-lead-assigned): a lead assigned by ME in the last 30 minutes (any path — the Lead Inbox,
     a co-assignee I added …) is stamped and reported to bid-inbox ?notify=1 with manual: true, once per lead + assignee +
     assignedAt (the server is idempotent too: re-renders, re-imports and a second computer never text twice).
  3. The Leads table assign and LEADHOLD approve report with manual: true at once; LEADHOLD's picked() also tells the Lead
     Inbox when the hold was just released here.
  4. "📱 texted <name> (lead assigned)" on the lead's activity as before; a text held by quiet hours shows
     "⏳ text to <name> held until 7 AM (quiet hours)".
  5. DUPLICATE ACTIVITY: the hub's logAct and the Lead Inbox "+1 GC" copy (BIDMERGE fromItem, which did not remember the lines
     it had just added, so an item history holding a line twice — or re-imports racing — appended it again) never append an
     entry whose (type, text, at) is already there; every write of the leads list (window._setLeads) and the lead panel drop
     exact duplicates; a pass every 30 s cleans the list on screen. Only exact duplicates; history is otherwise untouched.
  6. NO AUTOMATIC PM ON A BID (owner 12/8: "These commercial bids [roofing] don't go auto to [the Senior Roofing PM], they auto to
     estimator. No bids auto to any PM, only estimators. It will default suggestion for admin to send to roofing manager but no
     auto."): the page's lead roles (copy of _lib/lead-roles.js) — coRole is '' (the Leads routing pass no longer adds the Senior
     Roofing PM as a second person); coSuggest names it. The lead panel of a commercial ROOFING bid shows an Owner / the office
     "💡 Suggested: send to the roofing manager <name>?" with ➕ Send to roofing manager (one tap: added as the second person, on
     the activity; the watcher reports it and the server texts them). Nothing is added or texted until a person taps it.
     Residential / insurance routing is unchanged; co-assignments already on leads stay.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_ASGTEXT__'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

# 1. the Leads hub: one entry per (type, text, at); the assign stamps the e-mail / ends the hold and reports as a person's assignment
once("""function logAct(l, type, text){ var a = arr(l.activity).slice(); a.push({ type: type, text: s(text).slice(0, 500), at: nowIso(), by: myName() || myEmail() }); l.activity = a.slice(-200); }""",
     """function logAct(l, type, text){ var a = arr(l.activity).slice(), e = { type: type, text: s(text).slice(0, 500), at: nowIso(), by: myName() || myEmail() }; if (a.some(function(x){ return x && s(x.type) === e.type && s(x.text) === e.text && s(x.at) === e.at; })) return; a.push(e); l.activity = a.slice(-200); }   /* ASGTEXT: never the same entry twice */""",
     'hub logAct')
once("""logAct(l, 'assign', 'Assigned to ' + name); })""",
     """logAct(l, 'assign', 'Assigned to ' + name); try { if (W._gcAsgText) W._gcAsgText.stamp(l, name, myName()); } catch (e) {} /* ASGTEXT */ })""",
     'hub assign stamp')
once("""fn('bid-inbox?notify=1', { body: { lead: l } })""",
     """fn('bid-inbox?notify=1', { body: { lead: l, manual: true } })   /* ASGTEXT: a person's assignment — the assignee is texted */""",
     'hub assign notify')
once("""  arr(l.activity).forEach(function(h){ if (llHideTap(l, h)) return; tl.push(""",
     """  (W._gcActUniq ? W._gcActUniq(l.activity) : arr(l.activity)).forEach(function(h){ if (llHideTap(l, h)) return; tl.push(""",
     'hub panel activity')

# 2. LEADHOLD: approve is a person's assignment; picked() also when the hold was just released by that assignment
once("""fn('bid-inbox?notify=1', { lead: x })""",
     """fn('bid-inbox?notify=1', { lead: x, manual: true })""",
     'leadhold approve notify')
once("""  var l = byId(id); if (!l || !l.hold || l.hold.state !== 'held') return;""",
     """  var l = byId(id); if (!l || !l.hold || (l.hold.state !== 'held' && l.hold.state !== 'released by assignment')) return;   /* ASGTEXT */""",
     'leadhold picked')

# 3. the Lead Inbox assign
once("""x.inboxState = x.pid ? 'job' : 'assigned'; x.assignedAt = nowIso(); x.assignedBy = myName();""",
     """x.inboxState = x.pid ? 'job' : 'assigned'; x.assignedAt = nowIso(); x.assignedBy = myName(); try { if (window._gcAsgText) window._gcAsgText.stamp(x, pm, myName()); } catch (e) {}   /* ASGTEXT */""",
     'inbox assign stamp')

# 4. TEXTLOG: a held text says so
once("""(x.type === 'assigned' ? '📱 texted ' + (nm || 'the PM') + ' (lead assigned): '""",
     """(x.held ? '⏳ text to ' + (nm || 'the PM') + ' held until 7 AM (quiet hours) (lead assigned): ' : x.type === 'assigned' ? '📱 texted ' + (nm || 'the PM') + ' (lead assigned): '""",
     'textlog held')

# 5. BIDMERGE fromItem: a line added here is remembered at once
once("""arr(it.history).forEach(function(h){ if (h && s(h.text) && !have[s(h.at) + '|' + s(h.text)]) act.push(""",
     """arr(it.history).forEach(function(h){ if (h && s(h.text) && !have[s(h.at) + '|' + s(h.text)] && (have[s(h.at) + '|' + s(h.text)] = 1)) act.push(""",
     'bidmerge fromItem')

# 6. lead roles: no automatic second person on a bid; the roofing manager is a suggestion in the lead panel
once("""function lrCoRole(l, kind){ return kind === 'bid' && lrRoofBid(l) ? 'roofing' : ''; }""",
     """function lrCoRole(l, kind){ return ''; }   /* ASGTEXT (owner 12/8): no bid goes to a PM by itself — the roofing manager is a suggestion (lrCoSuggest) */
function lrCoSuggest(l, kind){ return kind === 'bid' && lrRoofBid(l) ? 'roofing' : ''; }""",
     'lead roles coRole')
once("""coRole: lrCoRole,""", """coRole: lrCoRole, coSuggest: lrCoSuggest,""", 'lead roles api')
once("""(W._gcLeadHold ? W._gcLeadHold.drawer(l) : '') /* patch LEADHOLD */""",
     """(W._gcLeadHold ? W._gcLeadHold.drawer(l) : '') /* patch LEADHOLD */ + (W._gcAsgText && W._gcAsgText.coBox ? W._gcAsgText.coBox(l) : '') /* ASGTEXT */""",
     'drawer suggestion')

BLOCK = r"""<script id="gc-patch-asgtext">
/* __GC_PATCH_ASGTEXT__ — a lead a person assigns: the hold ends, the assignee is texted, no duplicate activity (owner 12/8).
   See tools/patch_ASGTEXT.py. Server: bid-inbox.js ?notify=1 { lead, manual: true } → _lib/bid-alerts.js notifyAssigned →
   _lib/smsalert.js asgText (staff quiet hours; once per lead and assignee).
   API: window._gcAsgText = { stamp(lead, name, by), scan(), uniq(activity), clean(list), log() } · window._gcActUniq(activity) */
(function(W){
'use strict';
if (W.__GC_PATCH_ASGTEXT__) return; W.__GC_PATCH_ASGTEXT__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
var LOG = [];
function crm(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){
  var em = myEmail(), me = ''; try { me = low(localStorage.getItem('grayco_user') || ''); } catch (e) {}
  return arr(crm().users).filter(function(u){ return u && ((em && low(u.email) === em) || (me && (low(u.email) === me || low(u.name) === me))); })[0] || null;
}
function myName(){ var u = meUser(); if (u && u.name) return s(u.name); try { return s(localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
function emailOfName(n){
  n = s(n); if (!n) return '';
  var u = arr(crm().users).filter(function(x){ return x && low(x.name) === low(n) && s(x.email); })[0]; if (u) return low(u.email);
  try { if (W._gcBidRole && W._gcBidRole.emailOf) return low(W._gcBidRole.emailOf(n)); } catch (e) {}
  return '';
}

/* ── duplicate activity: one entry per (type, text, at) ── */
var SEEN = typeof WeakMap === 'function' ? new WeakMap() : null;
function actKey(a){ return a && typeof a === 'object' && s(a.at) ? s(a.type) + '\u0001' + s(a.text) + '\u0001' + s(a.at) : ''; }
function uniq(list){
  if (!Array.isArray(list)) return arr(list);
  if (SEEN && SEEN.has(list)) return SEEN.get(list);
  var seen = {}, out = [], dup = false;
  list.forEach(function(a){ var k = actKey(a); if (k) { if (seen[k]) { dup = true; return; } seen[k] = 1; } out.push(a); });
  var r = dup ? out : list; if (SEEN) { SEEN.set(list, r); if (r !== list) SEEN.set(r, r); }
  return r;
}
function cleanLead(l){ if (!l || typeof l !== 'object' || !Array.isArray(l.activity) || l.activity.length < 2) return l; var u = uniq(l.activity); return u === l.activity ? l : Object.assign({}, l, { activity: u }); }
function clean(list){ if (!Array.isArray(list)) return list; var ch = 0, out = list.map(function(l){ var c = cleanLead(l); if (c !== l) ch++; return c; }); if (ch) LOG.push({ at: nowIso(), cleaned: ch }); return ch ? out : list; }
/* every write of the leads list (whoever calls the setter) drops exact duplicates */
function wrapSetter(){
  var f = W._setLeads; if (typeof f !== 'function' || f.__gcASG) return;
  var w = function(arg){
    try {
      if (Array.isArray(arg)) arguments[0] = clean(arg);
      else if (typeof arg === 'function') { var fn = arg, g = function(prev){ var r = fn(prev); return Array.isArray(r) && r !== prev ? clean(r) : r; }; try { Object.keys(fn).forEach(function(p){ g[p] = fn[p]; }); } catch (e) {} arguments[0] = g; }
    } catch (e) {}
    return f.apply(this, arguments);
  };
  try { Object.keys(f).forEach(function(p){ if (!(p in w)) w[p] = f[p]; }); } catch (e) {}
  w.__gcASG = true; W._setLeads = w;
}
/* what is on screen already: cleaned once in a while (nothing changes when there is nothing to clean) */
function cleanNow(){ try { if (D.hidden || typeof W._setLeads !== 'function') return; W._setLeads(function(prev){ return Array.isArray(prev) ? clean(prev) : prev; }); } catch (e) {} }

/* ── the assignment: the named person's e-mail, the hold ends ── */
function stamp(l, name, by){
  if (!l || typeof l !== 'object' || !s(name)) return l;
  var at = s(l.assignedAt) || nowIso(), em = emailOfName(name);
  ['pm', 'estimator'].forEach(function(f){ if (em && low(l[f]) === low(name) && low(l[f + 'Email']) !== em) l[f + 'Email'] = em; });
  var h = l.hold;
  if (h && typeof h === 'object' && (h.state === 'held' || h.state === 'manual')) {
    l.hold = Object.assign({}, h, { state: 'released by assignment', to: s(name), doneAt: at, doneBy: s(by) || 'staff', was: h.state });
    if (h.state === 'held') {
      var a = arr(l.activity).slice(), e = { type: 'assign', text: '⏳ Hold ended — released by assignment to ' + s(name) + (h.name && low(h.name) !== low(name) ? ' (suggested: ' + s(h.name) + ')' : '') + (by ? ' — ' + s(by) : ''), at: at, by: s(by) || 'staff' };
      if (!a.some(function(x){ return actKey(x) === actKey(e); })) { a.push(e); l.activity = a.slice(-200); }
    }
  }
  return l;
}

/* ── the watcher: an assignment I made (any path) is reported once as a person's assignment ── */
var MK = 'gc_asgtext_v1', MEMO = {};
try { MEMO = JSON.parse(localStorage.getItem(MK) || '{}') || {}; } catch (e) { MEMO = {}; }
function memoSave(){ try { var cut = Date.now() - 2 * 864e5; Object.keys(MEMO).forEach(function(k){ if (!(MEMO[k] > cut)) delete MEMO[k]; }); localStorage.setItem(MK, JSON.stringify(MEMO)); } catch (e) {} }
var CLOSED = /^(won|lost|dead|deleted|converted|declined|not\s*bidding|no\s*bid|archived|cancell?ed|closed|dismissed|merged)$/i;
function closed(l){ return !l || l.deleted || l._deleted || l.archived || l.mergedInto || [l.stage, l.status, l.inboxState].some(function(v){ return CLOSED.test(s(v)); }); }
function leadsNow(){ try { var K = W._gcLeadsHubKit; if (K && K.all) return arr(K.all()); } catch (e) {} return arr(crm().leads); }
function byMe(v, me, em){ var b = low(s(v).replace(/\s*\((by )?text[^)]*\)\s*$/i, '')); return !!b && !/^auto\b/.test(b) && ((me && b === me) || (em && b === em)); }
function recent(at){ var t = Date.parse(s(at)); return isFinite(t) && Date.now() - t < 30 * 60e3 && t - Date.now() < 5 * 60e3; }
function payload(l, over){
  var x = Object.assign({}, l, over || {});
  ['activity', 'emails', 'files', 'docs', 'photos', 'llLog', 'messages', 'stageHistory', 'comments'].forEach(function(k){ delete x[k]; });
  return x;
}
function post(lead, name){
  try {
    return W.fetch('/.netlify/functions/bid-inbox?notify=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lead: lead, manual: true }), cache: 'no-store' })
      .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; })
      .then(function(r){ LOG.push({ at: nowIso(), lead: s(lead.id), to: name, r: r }); try { if (r && r.noCell && W._gcNoCellNote) W._gcNoCellNote(r, name); } catch (e) {} return r; });
  } catch (e) { return Promise.resolve({}); }
}
function saveStamp(id, name, by){
  var K = W._gcLeadsHubKit; if (!K || !K.setLeads) return Promise.resolve(false);
  return Promise.resolve(K.setLeads(function(list){ var ch = false; var out = list.map(function(x){ if (!x || s(x.id) !== s(id)) return x; var y = Object.assign({}, x), b = JSON.stringify([y.hold, y.pmEmail, y.estimatorEmail]); stamp(y, name, by); if (JSON.stringify([y.hold, y.pmEmail, y.estimatorEmail]) === b) return x; y.updatedAt = nowIso(); ch = true; return y; }); return ch ? out : null; })).catch(function(){ return false; });
}
function needsStamp(l, name){
  var em = emailOfName(name), h = l.hold;
  if (h && typeof h === 'object' && (h.state === 'held' || h.state === 'manual')) return true;
  return !!em && ['pm', 'estimator'].some(function(f){ return low(l[f]) === low(name) && low(l[f + 'Email']) !== em; });
}
var BUSY = false;
function scan(){
  if (BUSY || D.hidden) return;
  var me = low(myName()), em = myEmail(); if (!me && !em) return;
  var todo = [];
  leadsNow().forEach(function(l){
    if (!l || !l.id || closed(l)) return;
    var nm = s(l.pm || l.estimator);
    if (nm && byMe(l.assignedBy, me, em) && recent(l.assignedAt) && low(nm) !== me && !(l.sentToPm && s(l.sentToPm.at) === s(l.assignedAt)) && !/send to pm/i.test(s(l.assignedBy))) {
      var k = s(l.id) + '|' + low(nm) + '|' + s(l.assignedAt); if (!MEMO[k]) todo.push({ k: k, l: l, nm: nm });
    }
    /* a co-assignee a person added (the automatic roofing co-assign carries no "by") */
    arr(l.coAssignees).forEach(function(c){
      if (!c || !s(c.name) || !byMe(c.by, me, em) || !recent(c.at) || low(c.name) === me) return;
      var k2 = s(l.id) + '|co:' + low(c.name) + '|' + s(c.at); if (!MEMO[k2]) todo.push({ k: k2, l: l, nm: s(c.name), co: c });
    });
  });
  if (!todo.length) return;
  BUSY = true;
  var p = Promise.resolve();
  todo.slice(0, 6).forEach(function(t){
    MEMO[t.k] = Date.now(); memoSave();
    p = p.then(function(){
      if (t.co) return post(payload(t.l, { pm: s(t.co.name), pmEmail: low(t.co.email) || emailOfName(t.co.name), estimator: '', estimatorEmail: '', assignedAt: s(t.co.at), assignedBy: s(t.co.by) }), t.nm);
      var go = needsStamp(t.l, t.nm) ? saveStamp(t.l.id, t.nm, myName()) : Promise.resolve(false);
      return go.then(function(){ var l2 = leadsNow().filter(function(x){ return x && s(x.id) === s(t.l.id); })[0] || stamp(Object.assign({}, t.l), t.nm, myName()); return post(payload(l2), t.nm); });
    });
  });
  p.then(function(){ BUSY = false; }, function(){ BUSY = false; });
}

/* ── the roofing manager on a commercial roofing bid: a suggestion for an Owner / the office, never automatic ── */
function canAsg(){
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  var u = meUser(); return !!(u && (/^admin$/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
function coSug(l){
  var LR = W._gcLeadRoles; if (!l || !LR || !LR.coSuggest || !LR.holder || closed(l)) return null;
  var k = ''; try { k = LR.classify(l); } catch (e) { return null; } if (LR.coSuggest(l, k) !== 'roofing') return null;
  var p = null; try { p = LR.holder('roofing'); } catch (e) {} if (!p || !s(p.name)) return null;
  if (low(p.name) === low(l.pm || l.estimator)) return null;
  if (arr(l.coAssignees).some(function(c){ return c && ((p.email && low(c.email) === low(p.email)) || low(c.name) === low(p.name)); })) return null;
  return p;
}
function escH(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function coBox(l){
  var p = coSug(l); if (!p || !canAsg()) return '';
  return '<div class="note" data-asg-cobox style="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:#eff6ff;color:#1e3a8a;border:1px solid #bfdbfe">💡 <b>Suggested: send to the roofing manager ' + escH(p.name) + '</b>' + (p.label ? ' (' + escH(p.label) + ')' : '') + '? A roofing bid stays with the estimator; nothing is sent until you choose.'
    + ' <button type="button" class="gcl-mv" data-asg-co="' + escH(l.id) + '" style="margin-left:6px;min-height:36px">➕ Send to roofing manager</button></div>';
}
function coAdd(id){
  if (!canAsg()) return Promise.resolve(false);
  var K = W._gcLeadsHubKit; if (!K || !K.setLeads) return Promise.resolve(false);
  var me = myName() || myEmail(), at = nowIso(), who = null;
  return Promise.resolve(K.setLeads(function(list){ var ch = false; var out = list.map(function(x){ if (!x || s(x.id) !== s(id)) return x; var p = coSug(x); if (!p) return x; who = p;
    var y = Object.assign({}, x); y.coAssignees = arr(x.coAssignees).concat([{ name: s(p.name), email: low(p.email) || emailOfName(p.name), role: 'roofing', label: s(p.label), at: at, by: me }]);
    var a = arr(x.activity).slice(); a.push({ type: 'assign', text: '➕ Sent to the ' + (s(p.label) || 'roofing manager') + ' ' + s(p.name) + ' (roofing bid — the estimator keeps it)', at: at, by: me }); y.activity = a.slice(-200); y.updatedAt = at; ch = true; return y; });
    return ch ? out : null; })).then(function(ok){
      LOG.push({ at: nowIso(), coAdd: id, ok: !!ok, to: who && who.name });
      if (ok) { ST.call(W, scan, 300); try { if (W._gcLeadsHub && W._gcLeadsHub.open) W._gcLeadsHub.open(id); } catch (e) {} }
      return !!ok; }, function(){ return false; });
}
D.addEventListener && D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-asg-co]') : null; if (!b) return; ev.preventDefault(); ev.stopPropagation(); b.disabled = true; coAdd(b.getAttribute('data-asg-co')); }, true);

W._gcActUniq = uniq;
W._gcAsgText = { stamp: stamp, scan: scan, uniq: uniq, clean: clean, coBox: coBox, coSuggest: coSug, coAdd: coAdd, log: function(){ return LOG.slice(-50); } };
wrapSetter(); SI.call(W, wrapSetter, 1500);
SI.call(W, scan, 4000);
SI.call(W, cleanNow, 30000); ST.call(W, cleanNow, 8000);
W.addEventListener('gc-lead-assigned', function(){ ST.call(W, scan, 400); });
try { console.log('[GC] patch ASGTEXT: a person’s assignment ends the hold and texts the assignee; no duplicate activity — _gcAsgText'); } catch (e) {}
})(window);
</script>
"""
src = src.rstrip('\n') + '\n' + BLOCK
open(path, 'w', encoding='utf-8').write(src)
print('ASGTEXT ok')
