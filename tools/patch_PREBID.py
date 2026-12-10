#!/usr/bin/env python3
"""Idempotent patch PREBID: mandatory pre-bid meeting alerts — the CRM page's side.

Owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job".

* /prebid-core.js (the same reader the server's alerts use) is loaded once → window._gcPreBidCore.
* The lead's panel: a RED banner "⚠ Mandatory pre-bid <date time> — <where>" (a non-mandatory meeting: an amber "🚶 Pre-bid meeting …"),
  the words it came from, ✏️ Edit / ✕ Clear / ＋ Add (staff). A person's edit is stamped (preBidBy / preBidSetAt; cleared → preBidCleared)
  and wins over every later reading (the Lead Inbox import, the 📐 plan room read).
* The bid portal job's 📝 Details: the same banner (its site walk, else the linked lead's meeting).
* Leads list: a ⚠ / 🚶 Pre-bid chip on the row, and a "🚶 Pre-bid" filter chip (upcoming meetings).
* No new browser timer: the banner rides the existing heartbeat (window.__GC_BEAT) and a MutationObserver on the panel.
  The alerts themselves (🔔 notices, texts, reminders, To-Do) are the server's (_lib/prebid.js, the 10-minute bid-alerts run).
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-prebid"'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:80], s.count(old))
    return s.replace(old, new)

# 1. the Lead Inbox import: a person's pre-bid on the lead stays; the reading's source / when come along
src = once(src, "})(); l.preBid = s(it.preBid); l.bidNumber = s(it.bidNumber);",
           "})(); if (!(prev && (s(prev.preBidBy) || prev.preBidCleared === true))) { l.preBid = s(it.preBid); if (s(it.preBidSource)) l.preBidSource = s(it.preBidSource).slice(0, 300); if (s(it.preBidFoundAt)) l.preBidFoundAt = s(it.preBidFoundAt); if (s(it.preBid) && typeof it.preBidMandatory === 'boolean' && s(prev && prev.preBid) !== s(it.preBid)) { l.preBidMandatory = it.preBidMandatory; if (s(it.preBidLocation)) l.preBidLocation = s(it.preBidLocation); } }   /* patch PREBID: a person's pre-bid stays */ l.bidNumber = s(it.bidNumber);")
# 2. the 📐 plan room: never over a person's pre-bid (its own ✏️ Edit is a person)
src = once(src, "  if (pb) { own('preBid', pb, 'pre-bid ' + fmt(pb));",
           "  if (pb && (byPerson || !(s(l.preBidBy) || l.preBidCleared === true))) { own('preBid', pb, 'pre-bid ' + fmt(pb));")
src = once(src, "    if (!s(l.preBidLocation) && s(it.preBidLocation)) l.preBidLocation = s(it.preBidLocation);",
           "    if (!s(l.preBidLocation) && s(it.preBidLocation) && !s(l.preBidBy) && l.preBidCleared !== true) l.preBidLocation = s(it.preBidLocation);   /* + patch PREBID */")
src = once(src, "    if (l.preBidMandatory == null && typeof it.preBidMandatory === 'boolean') l.preBidMandatory = it.preBidMandatory;",
           "    if (l.preBidMandatory == null && typeof it.preBidMandatory === 'boolean' && !s(l.preBidBy) && l.preBidCleared !== true) l.preBidMandatory = it.preBidMandatory;   /* + patch PREBID */")
# 3. Leads list: the row chip and the "🚶 Pre-bid" filter
src = once(src, "+ (W._gcBidCoi ? W._gcBidCoi.chip(l, bc) : '') /* patch BIDCOI */",
           "+ (W._gcBidCoi ? W._gcBidCoi.chip(l, bc) : '') /* patch BIDCOI */ + (W._gcPreBid ? W._gcPreBid.chip(l) : '') /* patch PREBID */")
src = once(src, "  if (UI.mi) { var d = distOf(l); if (d == null || d > UI.mi) return false; }",
           "  if (UI.mi) { var d = distOf(l); if (d == null || d > UI.mi) return false; }\n  if (UI.pb && !(W._gcPreBid && W._gcPreBid.upcoming(l))) return false;   /* patch PREBID */")
src = once(src, "function anyFilter(){ return !!(UI.k || UI.un || ",   # PORTALSTAGE puts UI.pk after UI.un: the anchor stops there
           "function anyFilter(){ return !!(UI.pb /* patch PREBID */ || UI.k || UI.un || ")
src = once(src, "'closed', 'imp', 'arch'].forEach(function(k){ UI[k] = false; });",   # PORTALSTAGE adds 'pk' earlier in this list
           "'closed', 'imp', 'arch', 'pb'].forEach(function(k){ UI[k] = false; });")
src = once(src, "JSON.stringify([UI.k, UI.un, ",   # PORTALSTAGE puts UI.pk after UI.un
           "JSON.stringify([UI.pb, UI.k, UI.un, ")
src = once(src, "else if (k === 'un' || k === 'wk'",   # PORTALSTAGE adds || k === 'pk' after this
           "else if (k === 'un' || k === 'wk' || k === 'pb'")
src = once(src, "      + chipB('wk', '⏰ Due this week', UI.wk, 'Bid due from today through Sunday')",
           "      + chipB('wk', '⏰ Due this week', UI.wk, 'Bid due from today through Sunday')\n      + chipB('pb', '🚶 Pre-bid', !!UI.pb, 'Leads with a pre-bid / site walk meeting still to come (⚠ = mandatory)')   /* patch PREBID */")

BLOCK = r'''
<script src="prebid-core.js"></script>   <!-- patch PREBID: the pre-bid meeting reader (the server's alerts use the same file) -->
<script id="gc-patch-prebid">
/* ============================================================================
   GrayCo — PRE-BID MEETINGS ON THE LEAD AND THE BID JOB (patch PREBID).
   Owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job".
   The banner (red = mandatory), ✏️ Edit / ✕ Clear / ＋ Add on the lead, the bid job's banner, the Leads chip + filter.
   The alerts (🔔 notices, work-hours texts, reminders, To-Do) are sent by the server (_lib/prebid.js) — nothing is sent from here.
   No new timer: the existing heartbeat (__GC_BEAT) + a MutationObserver on the panel.
   Console: _gcPreBid.state()  _gcPreBid.of(lead)
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_PREBID__) return; W.__GC_PATCH_PREBID__ = true;
var D = W.document, P = function(){ return W._gcPreBidCore || null; };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC PREBID]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function crm(){ return W._crm || {}; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} var u = arr(crm().users).filter(function(x){ return x && low(x.email) === myEmail(); })[0]; return s(u && u.name) || myEmail() || 'Staff'; }
function allLeads(){ var a = arr(crm().leads); try { var k = W._gcLeadsHubKit && W._gcLeadsHubKit.all && W._gcLeadsHubKit.all(); if (arr(k).length) a = arr(k).concat(a); } catch (e) {} return a; }
function lead(id){ id = s(id); return id ? allLeads().filter(function(l){ return l && s(l.id) === id; })[0] || null : null; }
function setLead(id, mut){
  var K = W._gcLeadsHubKit;
  var apply = function(list){ list = arr(list).slice(); var i = -1; list.forEach(function(l, k){ if (l && s(l.id) === s(id)) i = k; }); if (i < 0) return null;
    var l = Object.assign({}, list[i]); if (mut(l) === false) return null; l.updatedAt = nowIso(); list[i] = l;
    try { var cl = W._crm && W._crm.leads; if (Array.isArray(cl)) W._crm.leads = cl.map(function(x){ return x && x.id === id ? l : x; }); } catch (e) {}
    return list; };
  try { if (K && K.setLeads) return Promise.resolve(K.setLeads(apply)).then(function(){ return true; }, function(e){ warn(e); return false; }); } catch (e) { warn(e); }
  try { if (typeof W._setLeads === 'function') { W._setLeads(function(list){ return apply(list) || list; }); return Promise.resolve(true); } } catch (e) { warn(e); }
  return Promise.resolve(false);
}
function openLeadId(){ try { var u = W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui(); return s(u && u.open); } catch (e) { return ''; } }
function isBid(l){ try { if (W._gcLeadsHub && W._gcLeadsHub.isBid && W._gcLeadsHub.isBid(l)) return true; } catch (e) {} return !!(l && (s(l.inboxId) || s(l.bidDue) || /commercial|government|industrial/i.test(s(l.leadKind) + ' ' + s(l.type)))); }

/* ── the meeting ── */
function of(l){ var C = P(); if (!C || !l) return null; try { return C.of(l); } catch (e) { warn(e); return null; } }
function ofJob(j){ var C = P(); if (!C || !j) return null; var m = null; try { m = C.of(j, { job: true, parse: false }); } catch (e) {} if (!m && s(j.crmLeadId)) { var l = lead(j.crmLeadId) || lead(/^LI-/.test(s(j.crmLeadId)) ? 'LEADIN-' + s(j.crmLeadId).slice(3) : ''); if (l) m = of(l); } return m; }
function upcoming(l){ var m = of(l), C = P(); return !!(m && C && !C.passed(m, Date.now())); }
function chip(l){
  var m = of(l), C = P(); if (!m || !C || C.passed(m, Date.now())) return '';
  var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(m.at);
  return '<span class="gcpb-chip' + (m.mandatory ? ' m' : '') + '" title="' + esc(C.banner(m)) + '">' + (m.mandatory ? '⚠ Pre-bid ' : '🚶 Pre-bid ') + (d ? (+d[2]) + '/' + (+d[3]) : '') + '</span>';
}

/* ── words / look ── */
var CSS = '.gcpb{margin:8px 0 10px;border-radius:10px;padding:10px 12px;font:14px Arial,sans-serif;border:2px solid #dc2626;background:#fef2f2;color:#7f1d1d}'
  + '.gcpb.nm{border-color:#f59e0b;background:#fffbeb;color:#78350f}.gcpb.old{border:1px solid #d1d5db;background:#f9fafb;color:#4b5563}.gcpb.none{border:1px dashed #d1d5db;background:#fff;color:#4b5563;padding:6px 10px}'
  + '.gcpb .t{font-weight:800;font-size:15px;line-height:1.3}.gcpb .src{font-size:12px;opacity:.85;margin-top:4px;overflow-wrap:anywhere}.gcpb .who{font-size:11px;opacity:.75;margin-top:2px}'
  + '.gcpb .bt{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.gcpb button{border:1px solid currentColor;background:#fff;color:inherit;border-radius:8px;padding:5px 10px;font:700 12px Arial;cursor:pointer;min-height:30px}'
  + '.gcpb .ed{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}.gcpb .ed label{font-size:12px;font-weight:700;display:flex;flex-direction:column;gap:3px}.gcpb .ed .w{grid-column:1/-1}'
  + '.gcpb .ed input[type=date],.gcpb .ed input[type=time],.gcpb .ed input[type=text]{border:1px solid #d1d5db;border-radius:6px;padding:6px;font:14px Arial;color:#111827;background:#fff;min-width:0}'
  + '.gcpb .ed .mk{flex-direction:row;align-items:center;gap:6px;grid-column:1/-1}.gcpb .err{color:#b91c1c;font-size:12px;font-weight:700;margin-top:6px}'
  + '.gcpb-chip{display:inline-block;margin-left:4px;padding:1px 7px;border-radius:999px;font:700 11px Arial;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;white-space:nowrap;vertical-align:middle}'
  + '.gcpb-chip.m{background:#fee2e2;color:#991b1b;border-color:#dc2626}'
  + '@media (max-width:640px){.gcpb .ed{grid-template-columns:1fr}.gcpb .t{font-size:14px}}';
function css(){ if (D.getElementById('gcpb-css')) return; var st = D.createElement('style'); st.id = 'gcpb-css'; st.setAttribute('data-gc-keep', '1'); st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
var UI = { edit: '', err: '', busy: false, auto: {} };
function bannerHtml(m, ctx){
  var C = P(), edit = ctx.lead && UI.edit === ctx.key, h = '';
  if (edit) {
    var at = s(m && m.at), d = at.slice(0, 10), t = at.length > 10 ? at.slice(11, 16) : '';
    return '<div class="gcpb nm" data-gcpb-k="' + esc(ctx.key) + '"><div class="t">🚶 Pre-bid meeting — ' + (m ? 'fix it' : 'add it') + '</div><div class="ed">'
      + '<label>Date<input type="date" data-gcpb-f="date" value="' + esc(d) + '"></label><label>Time (Central)<input type="time" data-gcpb-f="time" value="' + esc(t) + '"></label>'
      + '<label class="w">Where<input type="text" data-gcpb-f="where" maxlength="240" value="' + esc(m && m.where) + '" placeholder="Address / room"></label>'
      + '<label class="mk"><input type="checkbox" data-gcpb-f="mandatory"' + (m && m.mandatory ? ' checked' : '') + '> Mandatory — attendance is required</label></div>'
      + (UI.err ? '<div class="err">' + esc(UI.err) + '</div>' : '')
      + '<div class="bt"><button type="button" data-gcpb="save"' + (UI.busy ? ' disabled' : '') + '>💾 Save</button><button type="button" data-gcpb="cancel">Cancel</button></div></div>';
  }
  if (!m) return ctx.lead && ctx.bid ? '<div class="gcpb none" data-gcpb-k="' + esc(ctx.key) + '">🚶 No pre-bid meeting on file <button type="button" data-gcpb="add" style="margin-left:6px">＋ Add</button></div>' : '';
  var old = C.passed(m, Date.now());
  h = '<div class="gcpb' + (old ? ' old' : m.mandatory ? '' : ' nm') + '" role="' + (old ? 'note' : 'alert') + '" data-gcpb-k="' + esc(ctx.key) + '" data-gcpb-m="' + (m.mandatory ? '1' : '0') + '">'
    + '<div class="t">' + esc(old ? '🚶 Pre-bid was ' + C.fmt(m.at) + (m.where ? ' — ' + m.where : '') + ' (passed)' : C.banner(m)) + '</div>'
    + (s(m.source) && !old ? '<div class="src">From: “' + esc(s(m.source).slice(0, 260)) + '”</div>' : '')
    + (s(m.by) ? '<div class="who">Set by ' + esc(m.by) + '</div>' : ctx.job && ctx.viaLead ? '<div class="who">From the linked lead — fix it there</div>' : '')
    + (ctx.lead ? '<div class="bt"><button type="button" data-gcpb="edit">✏️ Edit</button><button type="button" data-gcpb="clear">✕ Clear</button></div>' : '')
    + '</div>';
  return h;
}

/* ── a person's edit on the lead: it wins over every later reading ── */
function saveEdit(id, box){
  var v = function(k){ var el = box.querySelector('[data-gcpb-f="' + k + '"]'); return el ? (el.type === 'checkbox' ? !!el.checked : s(el.value)) : ''; };
  var d = v('date'), t = v('time'), where = v('where'), mand = v('mandatory');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { UI.err = 'Pick the meeting date.'; return paint(true); }
  if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) { UI.err = 'The time looks wrong.'; return paint(true); }
  UI.busy = true; UI.err = '';
  var who = myName(), at = nowIso();
  return setLead(id, function(l){
    l.preBid = d + (t ? 'T' + t : ''); l.preBidLocation = where.slice(0, 240); l.preBidMandatory = mand === true;
    l.preBidSource = 'Entered by ' + who; l.preBidBy = who; l.preBidSetAt = at; l.preBidFoundAt = l.preBidFoundAt || at; l.preBidCleared = false;   /* false, not deleted: the CRM's sync never lets a missing / blank field beat a filled one */
    var a = arr(l.activity).slice(); a.push({ type: 'note', text: ('🚶 Pre-bid meeting set: ' + (mand ? 'MANDATORY ' : '') + P().fmt(l.preBid) + (where ? ' — ' + where : '')).slice(0, 500), at: at, by: who }); l.activity = a.slice(-200);
  }).then(function(ok){ UI.busy = false; if (ok) { UI.edit = ''; toast('🚶 Pre-bid meeting saved'); } else UI.err = 'Could not save — try again.'; paint(true); });
}
function clearIt(id){
  var who = myName(), at = nowIso();
  return setLead(id, function(l){
    /* preBidCleared: true is what counts (every reader skips a cleared meeting); the blanks are for the older readers — an older copy
       elsewhere may fill a blank back in (a blank never beats a value in the sync), the flag is never blank */
    l.preBid = ''; l.preBidLocation = ''; l.preBidMandatory = false; l.preBidSource = ''; l.preBidCleared = true; l.preBidBy = who; l.preBidSetAt = at;
    var a = arr(l.activity).slice(); a.push({ type: 'note', text: '🚶 Pre-bid meeting cleared', at: at, by: who }); l.activity = a.slice(-200);
  }).then(function(ok){ toast(ok ? '🚶 Pre-bid meeting cleared' : 'Could not clear — try again.', !ok); paint(true); });
}
/* a meeting read from the lead's own words (no stored one yet) is stored on it once — the source and when it was found */
function storeFound(l, m){
  if (!l || !m || UI.auto[l.id] || s(l.preBid) || s(l.preBidBy) || l.preBidCleared === true || m.from !== 'text') return;
  UI.auto[l.id] = 1;
  setLead(l.id, function(x){ if (s(x.preBid) || s(x.preBidBy) || x.preBidCleared === true) return false; x.preBid = m.at; x.preBidLocation = s(m.where).slice(0, 240); x.preBidMandatory = m.mandatory === true; x.preBidSource = s(m.source).slice(0, 300); x.preBidFoundAt = nowIso(); });
}

/* ── painting (the heartbeat + the panel's own changes) ── */
var SIG = { lead: '', job: '' };
function paintLead(force){
  var d = D.getElementById('gcl-drawer'), old = D.getElementById('gcpb-lead');
  var on = d && d.isConnected && getComputedStyle(d).display !== 'none', id = on ? openLeadId() : '', l = id ? lead(id) : null;
  if (!l) { if (old) old.remove(); SIG.lead = ''; return; }
  var m = of(l), ctx = { key: 'lead:' + id, lead: true, bid: isBid(l), id: id };
  if (m && m.from === 'text') storeFound(l, m);
  if (UI.edit === ctx.key && old && d.contains(old) && !force && old.querySelector('.ed')) return;   /* typing: leave it */
  var h = bannerHtml(m, ctx);
  if (!h) { if (old) old.remove(); return; }
  if (old && old.__h === h && d.contains(old) && !force) return;
  css();
  if (!old) { old = D.createElement('div'); old.id = 'gcpb-lead'; old.setAttribute('data-gc-keep', '1');
    old.addEventListener('click', function(ev){ var t = ev.target.closest ? ev.target.closest('[data-gcpb]') : null; if (!t) return; ev.preventDefault(); ev.stopPropagation(); act(t.getAttribute('data-gcpb'), old); });
    old.addEventListener('input', function(ev){ ev.stopPropagation(); }); }
  old.__h = h; old.innerHTML = h;
  if (!d.contains(old)) {
    var body = d.querySelector('.gcl-body, [data-gcl-body]') || d, hd = body.querySelector('.hd');
    if (hd && hd.parentNode === body) body.insertBefore(old, hd.nextSibling); else body.insertBefore(old, body.firstChild);
  }
}
function act(k, box){
  var id = openLeadId(), key = 'lead:' + id; if (!id) return;
  if (k === 'edit' || k === 'add') { UI.edit = key; UI.err = ''; return paint(true); }
  if (k === 'cancel') { UI.edit = ''; UI.err = ''; return paint(true); }
  if (k === 'save') return saveEdit(id, box);
  if (k === 'clear') return clearIt(id);
}
function paintJob(){
  var host = D.querySelector('#gcsys2 [data-details]'), old = D.getElementById('gcpb-job');
  var j = null; try { var st = W._gcSys2 && W._gcSys2.state && W._gcSys2.state(); j = st && st.jobId && W._gcSys2.job ? W._gcSys2.job() : null; if (j && s(j.id) !== s(st.jobId)) j = null; } catch (e) { j = null; }
  if (!host || !j) { if (old) old.remove(); return; }
  var own = null; try { own = P() ? P().of(j, { job: true, parse: false }) : null; } catch (e) {}
  var m = ofJob(j), h = m ? bannerHtml(m, { key: 'job:' + j.id, job: true, viaLead: !own }) : '';
  if (!h) { if (old) old.remove(); return; }
  if (old && old.__h === h && host.contains(old)) return;
  css();
  if (!old) { old = D.createElement('div'); old.id = 'gcpb-job'; old.setAttribute('data-gc-keep', '1'); }
  old.__h = h; old.innerHTML = h;
  if (!host.contains(old) || host.firstElementChild !== old) host.insertBefore(old, host.firstChild);
}
function paint(force){ if (!P()) return; try { paintLead(force === true); } catch (e) { warn(e); } try { paintJob(); } catch (e) { warn(e); } }
function watch(){ var d = D.getElementById('gcl-drawer'), g = D.getElementById('gcsys2'); [d, g].forEach(function(x){ if (x && !x.__gcpbMo && typeof MutationObserver === 'function') { x.__gcpbMo = 1; try { new MutationObserver(function(ms){ if (ms.every(function(r){ return r.target && r.target.closest && r.target.closest('#gcpb-lead,#gcpb-job'); })) return; paint(); }).observe(x, { childList: true, subtree: true }); } catch (e) {} } }); }
function beat(){ if (D.hidden) return; watch(); paint(); }
try { if (typeof W.__GC_BEAT === 'function') W.__GC_BEAT('pre-bid banner (PREBID)', beat); } catch (e) { warn(e); }

W._gcPreBid = { of: of, ofJob: ofJob, upcoming: upcoming, chip: chip, paint: function(){ watch(); paint(true); }, edit: function(id){ UI.edit = 'lead:' + s(id); paint(true); },
  state: function(){ var l = lead(openLeadId()); return { core: !!P(), lead: openLeadId(), meeting: l ? of(l) : null, banner: !!D.getElementById('gcpb-lead'), job: !!D.getElementById('gcpb-job'), edit: UI.edit }; } };
try { console.log('[GC] 🚶 Pre-bid meetings: the banner on the lead / bid job, ✏️ Edit, the Leads chip (patch PREBID) — _gcPreBid.state()'); } catch (e) {}
})(window);
</script>
'''
src = src.rstrip('\n') + '\n' + BLOCK.lstrip('\n')
open(path, 'w', encoding='utf-8').write(src)
print('patched PREBID')
