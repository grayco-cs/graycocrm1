/* ============================================================================
   GrayCo — PRE-BID MEETINGS ON BOTH OWNERS' SCHEDULES (patch PREBIDSCHED).
   Owner (Schedule page): "shouldnt me and nick have auto pre bid meetings here".
   · every open lead with a pre-bid meeting (prebid-core.js of(lead): preBid / preBidLocation / preBidMandatory, or the plan room's
     pre-bid fields) → "Pre-bid: <job>" on BOTH owners' schedules (👤 My Schedule of each owner + 👁 Everything);
     "⚠ MANDATORY" when the record says mandatory or the lead's Priority is 9–10;
   · a bid that only the server knows (the bid portal job's site walk, a Lead Inbox item not in the CRM yet) comes from the pre-bid
     rows the server already writes on the schedule (_lib/prebid.js, source "prebid") — shown once, for both owners;
   · Priority 10 leads: "Bid due: <job>" as an FYI line (not a meeting) on both owners' schedules.
   DERIVED, never saved: the rows are worked out from the leads each time the Schedule shows (nothing is written to the schedule list,
   so a re-run never doubles one; the date moved on the lead → the row moves; the lead lost / no-bid / archived / converted → gone).
   A person's own schedule items are never touched. The owners are a ROLE (Admin / owner in the staff list) — no names in the code.
   No timer, no cloud call, no text / e-mail, no alert / confirm / prompt.
   Console: _gcPrebidSched.rows()  _gcPrebidSched.owners()
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_PREBIDSCHED__) return; W.__GC_PATCH_PREBIDSCHED__ = true;
var BY = 'Pre-bid meetings';
var CLOSED = /^(won|lost|dead|closed|declined|no[- ]?bid|not bidding|archived|deleted|converted|dismissed|merged|cancell?ed|expired)$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC PREBIDSCHED]', e && e.message || e); } catch (x) {} }
function prio(l){ var p = Math.round(+(l && l.priority)); return p >= 1 && p <= 10 ? p : 0; }
function leadKey(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function cleanName(n){ return low(n).replace(/\s+/g, ' '); }

/* ── the owners: Admin / owner by role ── */
function owners(){
  var n = [];
  try { if (typeof W._gcOwnerNames === 'function') n = arr(W._gcOwnerNames()); } catch (e) { n = []; }
  if (!n.length) n = arr(crm().users).filter(function(u){ return u && u.active !== false && (/^(admin|owner)$/i.test(s(u.role)) || low(u.payType) === 'owner'); }).map(function(u){ return s(u.name); });
  var seen = {}; return n.map(s).filter(function(x){ var k = cleanName(x); if (!x || seen[k]) return false; seen[k] = 1; return true; });
}
function isOwner(name){ var k = cleanName(name); return !!k && owners().some(function(o){ return cleanName(o) === k; }); }

/* ── the leads (the Leads hub's own list first, else the CRM's) ── */
function leads(){
  var a = []; try { var K = W._gcLeadsHubKit; if (K && K.all) a = arr(K.all()); } catch (e) { a = []; }
  if (!a.length) a = arr(crm().leads);
  return a;
}
function closedLead(l){
  if (!l || !s(l.id) || l.deleted === true || l._deleted || l.archived === true || l.converted || l.notBidding || l.noBid || l.dismissed || s(l.mergedInto) || l._dupOf) return true;
  if ([l.stage, l.status, l.bidStatus, l.inboxState].some(function(v){ return CLOSED.test(s(v)); })) return true;
  try { if (typeof W._gcIsTombstoned === 'function' && W._gcIsTombstoned('leads', l.id)) return true; } catch (e) {}
  try { if (W._gcLDEL && typeof W._gcLDEL.blockedOnList === 'function' && W._gcLDEL.blockedOnList(l)) return true; } catch (e) {}
  return false;
}
function meetingOf(l){
  var C = W._gcPreBidCore;
  if (C && C.of) { try { return C.of(l, { parse: false }); } catch (e) { warn(e); } }
  if (l.preBidCleared === true) return null;
  var at = s(l.preBid || l.prebidDate || l.preBidDate);
  return /^\d{4}-\d{2}-\d{2}/.test(at) ? { at: at.slice(0, 16), where: s(l.preBidLocation), mandatory: l.preBidMandatory === true } : null;
}
function split(at){ at = s(at); var m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(at); return m ? { date: m[1], time: m[2] || '' } : null; }
function jobName(l){ return clip(l.name || l.title || l.projectName || l.client || 'bid', 90); }
function addrOf(l){ return s(l.address || l.siteAddress || l.jobAddress || l.projectAddress || l.location); }

/* ── the derived rows ── */
var MEMO = { leads: null, sched: null, users: null, at: 0, rows: [], sig: '', ver: 0 };
function base(o){
  return Object.assign({ pid: '', vendor: '', scope: 'company', type: 'meeting', by: BY, createdBy: BY, endTime: '', notes: '',
    _gcDerived: true, _gcBoth: true, readOnly: true }, o);
}
function fromLead(l, out){
  var m = meetingOf(l), p = prio(l), lid = leadKey(l.id), name = jobName(l);
  if (m && m.at) {
    var d = split(m.at);
    if (d) {
      var mand = m.mandatory === true || p >= 9;
      out.push(base({ id: 'PBS_' + lid + '_prebid', key: 'lead:' + lid, leadId: s(l.id), bidJobId: '', date: d.date, time: d.time,
        title: 'Pre-bid: ' + name, address: clip(s(m.where) || addrOf(l), 240), mandatory: mand, _gcMand: mand, _gcRecMand: m.mandatory === true, _gcPrio: p,
        notes: (mand ? '⚠ MANDATORY pre-bid meeting' : 'Pre-bid meeting') + (s(m.where) ? ' — ' + clip(m.where, 160) : '') + (p ? ' · Priority ' + p : ''),
        _gcKind: 'prebid', _gcColor: mand ? '#dc2626' : '#d97706', _gcBg: mand ? '#fef2f2' : '#fffbeb' }));
    }
  }
  if (p === 10) {
    var dd = split(l.bidDue || l.bidDueDate);
    if (dd) out.push(base({ id: 'PBS_' + lid + '_biddue', key: 'lead:' + lid, leadId: s(l.id), bidJobId: '', date: dd.date, time: dd.time || (s(l.bidDueTime).match(/^\d{2}:\d{2}$/) ? s(l.bidDueTime) : '') || 'All day',
      title: 'Bid due: ' + name, address: '', type: 'fyi', mandatory: false, _gcFyi: true, _gcPrio: p, notes: 'FYI — the bid is due (not a meeting) · Priority 10',
      _gcKind: 'biddue', _gcColor: '#94a3b8', _gcBg: '#f8fafc' }));
  }
}
function rowKey(r){ if (!r) return ''; var k = s(r.prebidKey); if (k) return k; if (s(r.leadId)) return 'lead:' + leadKey(r.leadId); if (s(r.bidJobId)) return 'bid:' + s(r.bidJobId); return ''; }
function isServerRow(r){ return !!r && !r._gcDerived && s(r.source) === 'prebid' && !!rowKey(r); }
/* a bid only the server knows (no open lead in this list): its pre-bid row, once */
function fromServer(sched, haveLead, closedIds, out){
  var seen = {};
  arr(sched).forEach(function(r){
    if (!isServerRow(r) || r.deleted === true || r.archived === true) return;
    var k = rowKey(r); if (seen[k] || haveLead[k] || closedIds[k]) return; seen[k] = 1;
    var d = split(r.date + (r.time ? 'T' + r.time : '')); if (!d) return;
    var mand = r.mandatory === true || /\(MANDATORY\)\s*$/.test(s(r.title));
    var name = clip(s(r.title).replace(/^Pre-bid meeting\s*[—-]\s*/i, '').replace(/\s*\(MANDATORY\)\s*$/i, '') || 'bid', 90);
    out.push(base({ id: 'PBS_' + k.replace(/[^A-Za-z0-9_-]/g, '_') + '_prebid', key: k, leadId: s(r.leadId), bidJobId: s(r.bidJobId), link: s(r.link),
      date: d.date, time: d.time, title: 'Pre-bid: ' + name, address: clip(r.address, 240), mandatory: mand, _gcMand: mand, _gcRecMand: mand,
      notes: (mand ? '⚠ MANDATORY pre-bid meeting' : 'Pre-bid meeting') + (s(r.address) ? ' — ' + clip(r.address, 160) : ''),
      _gcKind: 'prebid', _gcColor: mand ? '#dc2626' : '#d97706', _gcBg: mand ? '#fef2f2' : '#fffbeb' }));
  });
}
function refresh(sched){
  var now = Date.now(), cl = crm().leads, us = crm().users;
  if (MEMO.sched === sched && MEMO.leads === cl && MEMO.users === us && now - MEMO.at < 3000) return MEMO.rows;
  MEMO.sched = sched; MEMO.leads = cl; MEMO.users = us; MEMO.at = now;
  var out = [], haveLead = {}, closedIds = {};
  try {
    leads().forEach(function(l){
      if (!l || !s(l.id)) return;
      var k = 'lead:' + leadKey(l.id);
      if (closedLead(l)) { closedIds[k] = 1; return; }
      var n = out.length; fromLead(l, out);
      if (out.length > n || meetingOf(l)) haveLead[k] = 1;
      else if (s(l.preBidBy) || l.preBidCleared === true) haveLead[k] = 1;   /* a person cleared it: the server's row does not bring it back */
    });
    fromServer(sched || [], haveLead, closedIds, out);
  } catch (e) { warn(e); }
  out.sort(function(a, b){ return (a.date + a.time).localeCompare(b.date + b.time); });
  var sig = out.map(function(r){ return [r.id, r.date, r.time, r.title, r.address, r._gcMand ? 1 : 0].join('|'); }).join('\n');
  if (sig !== MEMO.sig) { MEMO.sig = sig; MEMO.ver++; }
  MEMO.rows = out;
  return out;
}
function show(U, who){ return U === 'all' || (U === 'mine' && isOwner(who)); }
function withWho(rows, U, who){
  var both = owners().join(' + ');
  return rows.map(function(r){ return Object.assign({}, r, { assignee: U === 'mine' ? s(who) : both, _gcOwners: both }); });
}
/* the Schedule's list for a tab: + the derived rows; the server's own pre-bid rows for the same bid are shown once (as the derived row) */
function mix(list, U, who, sched){
  list = arr(list);
  if (!show(U, who)) return list;
  var D = refresh(sched), keys = {};
  if (!D.length) return list;
  D.forEach(function(r){ keys[r.key] = 1; });
  return list.filter(function(r){ return !(isServerRow(r) && keys[rowKey(r)]); }).concat(withWho(D, U, who));
}
/* the tab's count: what mix() adds */
function extra(U, who, sched, pidF){
  try {
    if (pidF || W._gcSchedJobFilter || !show(U, who)) return 0;
    var pf = arr(W._gcSchedPersonFilter);
    if (pf.length && !(U === 'mine' && pf.indexOf(who) > -1)) return 0;
    var D = refresh(sched), keys = {}; if (!D.length) return 0;
    D.forEach(function(r){ keys[r.key] = 1; });
    var hid = arr(sched).filter(function(r){ return isServerRow(r) && keys[rowKey(r)] && (U === 'all' || r.assignee === who || r.by === who); }).length;
    return D.length - hid;
  } catch (e) { warn(e); return 0; }
}

/* ── open the lead / the bid job ── */
function open(r){
  try {
    if (s(r.leadId) && typeof W._gcOpenLead === 'function') { W._gcOpenLead(r.leadId); return true; }
    if (s(r.bidJobId) && W._gcSys2 && typeof W._gcSys2.open === 'function') { W._gcSys2.open(r.bidJobId); return true; }
    if (s(r.link)) { W.open(r.link, '_blank', 'noopener'); return true; }
  } catch (e) { warn(e); }
  return false;
}
function rowClick(r){ return function(ev){ try { var t = ev && ev.target; if (t && t.closest && t.closest('button,a,input,select')) return; } catch (e) {} open(r); }; }

/* ── the title cell: the title (opens the job) + 👥 Both owners / ⚠ MANDATORY / FYI ── */
var PILL = 'display:inline-block;font-size:9px;font-weight:700;border-radius:8px;padding:1px 6px;margin-left:5px;vertical-align:middle;white-space:nowrap';
function pill(e, k, t, css, tip){ return e.jsx('span', { 'data-gc-pbs-tag': k, title: tip || void 0, style: css, children: t }, k); }
function sty(str){ var o = {}; str.split(';').forEach(function(p){ var i = p.indexOf(':'); if (i > 0) o[p.slice(0, i).trim().replace(/-([a-z])/g, function(_, c){ return c.toUpperCase(); })] = p.slice(i + 1).trim(); }); return o; }
function cell(e, r){
  var kids = [e.jsx('b', { 'data-gc-pbs-open': r.id, role: 'link', title: r.leadId ? 'Open the lead' : 'Open the bid job', style: { cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dotted', color: r._gcFyi ? '#475569' : 'inherit', fontStyle: r._gcFyi ? 'italic' : 'normal' },
    onClick: function(ev){ try { ev.stopPropagation(); } catch (x) {} open(r); }, children: r.title }, 't')];
  if (r._gcMand) kids.push(pill(e, 'mand', '⚠ MANDATORY', sty(PILL + ';background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5'), r._gcRecMand ? 'The bid says attendance is mandatory' : 'Priority ' + r._gcPrio + ' lead'));
  if (r._gcFyi) kids.push(pill(e, 'fyi', 'FYI · not a meeting', sty(PILL + ';background:#f1f5f9;color:#64748b;border:1px dashed #cbd5e1')));
  kids.push(pill(e, 'both', '👥 Both owners', sty(PILL + ';background:#f5f3ff;color:#6d28d9;border:1px solid #ddd6fe'), 'On both owners’ schedules' + (r._gcOwners ? ': ' + r._gcOwners : '') + ' — from the ' + (r.leadId ? 'lead' : 'bid job') + ', updates itself'));
  return e.jsxs('span', { 'data-gc-pbs': r._gcKind, children: kids });
}

W._gcPrebidSched = {
  ver: function(sched){ refresh(sched); return MEMO.ver; },
  rows: function(sched){ return refresh(sched === undefined ? MEMO.sched : sched).slice(); },
  mix: mix, extra: extra, cell: cell, rowClick: rowClick, open: open, owners: owners, isOwner: isOwner,
  /* the year tabs: only real years (a mistyped date such as "0226-…" made a "226" tab) */
  years: function(list){ var y = {}; arr(list).forEach(function(r){ var d = s(r && r.date), n = d ? parseInt(d.slice(0, 4), 10) : new Date().getFullYear(); if (n >= 2000 && n <= 2099) y[n] = 1; }); return Object.keys(y).map(Number); },
  _reset: function(){ MEMO.at = 0; MEMO.sched = null; }
};
})(window);
