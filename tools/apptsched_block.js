<script id="gc-patch-apptsched">
/* __GC_PATCH_APPTSCHED__ — 📅 a job's appointments on its Schedule tab (owner 12/16: "The PM said he made the initial appointment on the
   CRM. Make sure appointments scheduled for jobs are marked in the CRM schedule too for me to see … if I look at the job's record of
   scheduling (job page → Schedule tab) it should show '<the PM> marked appointment' etc.").
   tools/patch_APPTSCHED.py · tools/apptsched_block.js (this text, word for word).
   Why it was empty: an appointment booked from a LEAD (GrayCo Field 📅 New appointment "With: the lead", the lead window's 📅 Set
   appointment before the job exists) is a schedule row with the lead's id and no job id, and the job's Schedule tab (its "Schedule (N)"
   list and 🕘 Schedule change history) only looks at rows with the job's id.
   What this shows, read only (nothing is written; no timer of its own — patch SCHEDHIST's job-tab paint calls it):
     • "📅 Appointments (N)" at the top of the job's Schedule tab: the appointments on the job and on its lead(s) (the job's leadId /
       fromLeadId, a lead whose projectId / pid / convertedTo / jobId is this job) — 📅 day · time, "First appointment · Estimate",
       booked by, going, the address; a lead that only carries apptDate (no schedule row) counts too. "Schedule (N)" keeps counting
       the job's own schedule items.
     • 🕘 Schedule change history: "<who> booked the first appointment for <day · time>" (later ones: "booked an appointment
       (<kind>) for …"), "<who> changed the appointment — now <day · time>", "<who> cancelled the appointment for <day>"; the
       plain "Added “…”" line of the same appointment row is folded into it.
   Console: _gcApptSched.list(pid), .hist(pid) */
(function(){
'use strict';
if (window.__GC_PATCH_APPTSCHED__) return; window.__GC_PATCH_APPTSCHED__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function sched(){ var L = null; try { if (typeof W._setSchedule === 'function') W._setSchedule(function(p){ if (Array.isArray(p)) L = p; return p; }); } catch (e) {} return arr(L || crm().schedule); }
function leads(){ var a = arr(crm().leads), b = []; try { if (typeof W._gcLaLeads === 'function') b = arr(W._gcLaLeads()); } catch (e) {} return b.length > a.length ? b : a; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
var LEADF = ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom', 'lead'], JOBF = ['projectId', 'pid', 'convertedTo', 'jobId', 'convertedPid'];
/* the job's lead(s): { id: lead record or true } */
function leadsOf(p){
  var ids = {}, pid = s(p && p.id); if (!pid) return ids;
  LEADF.forEach(function(k){ var v = p[k]; v = typeof v === 'object' && v ? s(v.id) : s(v); if (v) { ids[v] = true; ids[v.replace(/^LEAD_RS_/, '')] = true; } });
  leads().forEach(function(l){ if (!l || !l.id || l.deleted === true) return; var hit = ids[s(l.id)] || JOBF.some(function(k){ return s(l[k]) === pid; }); if (hit) ids[s(l.id)] = l; });
  Object.keys(ids).forEach(function(k){ if (ids[k] === true) { var l = leads().filter(function(x){ return s(x.id) === k; })[0]; if (l) ids[k] = l; } });
  return ids;
}
function isAppt(x){
  if (!x || !x.id) return false;
  var ty = low(x.type);
  if (/^(appointment|appt|estimate|site visit|consult|consultation)$/.test(ty) || s(x.apptKind)) return true;
  if (x.source === 'sendpm') return true;
  return !s(x.vendor) && /^(💲 Estimate|🏠 Site visit)\b/.test(s(x.title));
}
function cap(t){ t = s(t); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
function kindOf(x){ var k = s(x.apptKind) || (/^(estimate|site visit|consult|consultation)$/i.test(s(x.type)) ? s(x.type) : ''); return cap(k) || 'Appointment'; }
function tm(t){ t = s(t); var m = /^(\d{1,2}):(\d{2})$/.exec(t); if (!m) return t; var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; }
function day(d){ d = s(d).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d || 'no date'; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return d; } }
function when(x){ return day(x.date) + (s(x.time) ? ' · ' + tm(x.time) : ''); }
function bookedAt(x){ return s(x.createdAt || x.addedAt || x.apptSetAt || x.updatedAt) || (s(x.date) ? s(x.date).slice(0, 10) + 'T12:00:00' : ''); }
function whoBy(x, l){ return s(x.by || x.createdBy || x.addedBy || (l && l.apptBy)) || 'Someone'; }
function going(x){ var v = [x.assignee, x.who, x.schedFor].map(function(y){ return typeof y === 'object' && y ? s(y.name) : s(y); }).filter(Boolean); return v.length ? v.filter(function(y, i){ return v.indexOf(y) === i; }).join(', ') : ''; }
/* every appointment of the job (cancelled ones too, marked), oldest booking first */
function list(pid){
  var p = proj(pid); if (!p) return [];
  var L = leadsOf(p), out = [], seen = {};
  sched().forEach(function(x){
    if (!isAppt(x) || seen[x.id]) return;
    var mine = s(x.pid) === s(pid) || (!!s(x.leadId) && !!L[s(x.leadId)] && (!s(x.pid) || s(x.pid) === s(pid)));
    if (!mine) return;
    seen[x.id] = 1; out.push({ row: x, lead: typeof L[s(x.leadId)] === 'object' ? L[s(x.leadId)] : null });
  });
  /* a lead (or the job) that carries the appointment but has no schedule row for it */
  var carriers = Object.keys(L).map(function(k){ return L[k]; }).filter(function(l){ return typeof l === 'object'; }).concat([p]);
  carriers.forEach(function(l){
    var d = s(l.apptDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    if (s(l.apptSchedId) && out.some(function(o){ return o.row.id === s(l.apptSchedId); })) return;
    if (out.some(function(o){ return s(o.row.date).slice(0, 10) === d && (!s(l.apptSchedId) || o.row.id === s(l.apptSchedId) || s(o.row.leadId) === s(l.id)); })) return;
    out.push({ row: { id: 'rec:' + s(l.id), date: d, time: s(l.apptTime), apptKind: s(l.apptKind) || 'appointment', by: s(l.apptBy), assignee: s(l.apptBy) || s(typeof l.pm === 'object' && l.pm ? l.pm.name : l.pm), address: s(l.apptAddress), createdAt: s(l.apptSetAt), _rec: true }, lead: l === p ? null : l });
  });
  out.sort(function(a, b){ var x = bookedAt(a.row), y = bookedAt(b.row); return x < y ? -1 : x > y ? 1 : 0; });
  out.forEach(function(o, i){ o.first = i === 0; o.cancelled = o.row.deleted === true || /^cancel/i.test(s(o.row.status)); });
  return out;
}
/* 🕘 history lines for the job's appointments, merged into the job's history (oldest first, like SCHEDHIST's own list) */
function histOf(pid){
  var out = [];
  list(pid).forEach(function(o){
    var x = o.row, by = whoBy(x, o.lead), at0 = bookedAt(x);
    out.push({ id: 'AS' + x.id, pid: s(pid), at: at0, kind: 'appt', how: 'manual', by: by, apptRow: s(x.id),
      text: by + (o.first ? ' booked the first appointment for ' : ' booked an appointment (' + kindOf(x) + ') for ') + when(x) });
    var up = s(x.updatedAt), ub = s(x.movedBy || x.updatedBy);
    if (!o.cancelled && up && ub && at0 && Date.parse(up) - Date.parse(at0) > 60000) out.push({ id: 'AS' + x.id + ':' + up, pid: s(pid), at: up, kind: 'appt', how: 'manual', by: ub, apptRow: s(x.id), text: ub + ' changed the appointment — now ' + when(x) });
    if (o.cancelled) { var cb = s(x.deletedBy || x.cancelledBy || x.updatedBy) || 'Someone'; out.push({ id: 'AS' + x.id + ':x', pid: s(pid), at: s(x.deletedAt || x.cancelledAt || x.updatedAt) || at0, kind: 'appt', how: 'manual', by: cb, apptRow: s(x.id), text: cb + ' cancelled the appointment for ' + when(x) }); }
  });
  return out;
}
function hist(pid, mine){
  var add = []; try { add = histOf(pid); } catch (e) { return mine; }
  if (!add.length) return mine;
  var rows = {}; add.forEach(function(e){ rows[e.apptRow] = 1; });
  var keep = arr(mine).filter(function(e){ return !(e.kind === 'added' && arr(e.rowIds).length && e.rowIds.every(function(id){ return rows[id]; })); });
  return keep.concat(add).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : s(a.at) > s(b.at) ? 1 : 0; });
}
/* the "📅 Appointments (N)" box at the top of the job's Schedule tab */
var last = '';
function paint(host, pid){
  var el = D.getElementById('_gcApptSched');
  var L = []; try { L = list(pid).filter(function(o){ return !o.cancelled; }); } catch (e) {}
  if (!L.length) { if (el) el.remove(); last = ''; return; }
  var key = pid + '|' + L.map(function(o){ var x = o.row; return [x.id, x.date, x.time, x.assignee, x.by, x.apptKind].join('/'); }).join('|');
  if (el && el.parentElement === host && key === last) return;
  last = key;
  if (!el) { el = D.createElement('div'); el.id = '_gcApptSched'; el.setAttribute('data-gc-keep', '1'); }
  if (el.parentElement !== host) host.insertBefore(el, host.firstChild);
  el.style.cssText = 'margin:0 0 14px;border:1px solid rgba(37,99,235,.35);border-left:4px solid #2563eb;border-radius:10px;padding:10px 12px;font-size:12.5px;background:rgba(37,99,235,.04)';
  el.innerHTML = '<details open><summary style="cursor:pointer;font-weight:800;font-size:13px">📅 Appointments (' + L.length + ')</summary>' +
    L.map(function(o){ var x = o.row, g = going(x), ad = s(x.address);
      return '<div class="gcas-row" data-id="' + esc(x.id) + '" style="padding:7px 0;border-bottom:1px solid rgba(148,163,184,.2)"><div><b>📅 ' + esc(when(x)) + '</b> — ' + esc((o.first ? 'First appointment · ' : 'Appointment · ') + kindOf(x)) + '</div>' +
        '<div style="opacity:.8">Booked by ' + esc(whoBy(x, o.lead)) + (g ? ' · Going: ' + esc(g) : '') + (ad ? ' · ' + esc(ad) : '') + (o.lead && s(o.lead.name || o.lead.client) ? ' · from the lead “' + esc(s(o.lead.name || o.lead.client)) + '”' : '') + '</div></div>'; }).join('') +
    '<div style="opacity:.7;padding-top:6px">Booked on the person’s own schedule — shown here read only. Change it from that person’s schedule or the lead.</div></details>';
}
W._gcApptSched = { list: function(pid){ return list(pid).map(function(o){ return { id: o.row.id, date: s(o.row.date), time: s(o.row.time), kind: kindOf(o.row), by: whoBy(o.row, o.lead), going: going(o.row), first: o.first, cancelled: o.cancelled }; }); },
  hist: hist, histOf: histOf, paint: paint, isAppt: isAppt };
try { console.log('[GC] 📅 A job\'s appointments (also those booked on its lead) on its Schedule tab + history (patch APPTSCHED) — _gcApptSched.list(pid)'); } catch (e) {}
})();
</script>
