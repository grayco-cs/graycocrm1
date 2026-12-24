/* ============================================================================
   GrayCo — THE MORNING LIST OF AN INSURANCE PROJECT MANAGER (patch INSEND).   netlify/functions/_lib/insmorning.js

   Owner (12/24): "don't remind so many things to insurance pms but some things we need to. A lot of busy work I want to lower the
   amount of busy work and forgetting". One line per claim in 📅 Today's plan (plan.js, ready before 7 AM), only for:
     1 a new claim nobody called by the next workday · 2 an appointment today · 3 an adjuster, a TPA or the customer waiting for our
     answer more than one workday · 4 a supplement with no answer in 14 days (from 28 days also for the Senior Insurance PM) ·
     5 a drying job that needs its reading today · 6 a claim ready to bill or to close.
   Everything else is a mark on the claim's own list. Pure: nothing is read, saved or sent here. By position, never by name.
   ========================================================================== */
'use strict';
const SF = require('./suppfu.js'), FA = require('./fa-core.js');
const PH = ['New loss', 'Inspection', 'Estimate written', 'Submitted to carrier', 'Approved', 'Supplement', 'Work', 'Final invoice', 'Depreciation released', 'Closed'];
const WHO = { adj: 'The adjuster', tpa: 'The TPA', cust: 'The customer' };
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function live(l){ return arr(l).filter(function(x){ return x.deleted !== true; }); }
function md(v){ const d = new Date(/^\d{4}-\d\d-\d\d$/.test(s(v)) ? v + 'T17:00:00Z' : v); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', timeZone: 'America/Chicago' }); }
function wd(ms){ return new Date(ms).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Chicago' }); }
/* one workday after t: the same hour of the next workday */
function nextWorkday(t){ do { t += 864e5; } while (/Sat|Sun/.test(wd(t))); return t; }
function time(v){ v = s(v); const m = /^(\d{1,2}):(\d\d)$/.exec(v); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : v; }

/* what one claim (or one insurance lead that has no claim yet) needs this morning: [] = nothing.
   u { claim, job, lead } · x { now, day, contacted(lead), schedule, outbox, inbox, waiting: { claimId: row } } */
function reasons(u, x){
  const c = u.claim || {}, p = u.job || {}, l = u.lead || null, out = [], pid = s(c.projectId || p.id);
  if (l && !x.contacted(l) && !s(c.contactedAt) && !pid && Date.parse(s(l.createdAt || l.created || c.createdAt)) < Date.parse(x.day + 'T05:00:00Z')) out.push('Call the customer: nobody has called yet');
  live(x.schedule).filter(function(r){ return s(r.date).slice(0, 10) === x.day && !/cancel|done|complete/i.test(s(r.status)) && (l && s(r.leadId) === s(l.id) || pid && FA.pidOf(r) === pid && /visit|appoint|inspect|estimat|adjuster|meeting|walk/i.test(s(r.type) + ' ' + s(r.title) + ' ' + s(r.kind))); }).slice(0, 1)
    .forEach(function(r){ out.push('Appointment today' + (s(r.time || r.startTime) ? ' at ' + time(r.time || r.startTime) : '')); });
  if (!u.claim || c.phase === 'Closed') return out;
  const w = (x.waiting || {})[s(c.id)], late = arr(w && w.by).filter(function(b){ return nextWorkday(Date.parse(b.since)) < x.now; }).sort(function(a, b){ return Date.parse(a.since) - Date.parse(b.since); });
  if (late.length) out.push((WHO[late[0].p] || 'Somebody') + ' waits for our answer since ' + md(late[0].since));
  if (live(c.equipment).some(function(e){ return !e.removedAt; }) && !(c.drying && c.drying.completeAt) && !live(c.moisture).some(function(m){ return s(m.date || m.at).slice(0, 10) === x.day; })) out.push('Drying: take today’s readings');
  const sp = SF.due(c, p, x.outbox, x.inbox, x.now)[0]; if (sp) out.push('Supplement: no answer for ' + sp.days + ' days');
  const i = PH.indexOf(s(c.phase)), coc = live(c.docs).some(function(d){ return d.kind === 'coc' && (d.signedAt || d.signed === true); });
  if (i < PH.indexOf('Final invoice')) { if (s(c.workDoneAt) || coc) out.push('Ready to bill: the work is finished'); }
  else { let st = null; try { st = FA.closeoutState(c, p, { now: x.now }); } catch (e) {} if (st && st.due && !st.open) out.push('Ready to close'); }
  return out;
}
function title(u){ const c = u.claim || {}, p = u.job || {}, l = u.lead || {}; return (s(c.insured) || s(p.client) || s(p.name) || s(l.name || l.title) || 'Claim').slice(0, 50) + (s(c.claimNumber || l.claimNumber) ? ', claim ' + s(c.claimNumber || l.claimNumber) : ''); }
/* the lines of one person. me { name, email } · senior · mine(v) = is it me · o = src + { day, now, contacted, jobBy, leads (open insurance ones) } */
function lines(me, senior, mine, o){
  const x = { now: o.now, day: o.day, contacted: o.contacted, schedule: arr(o.schedule), outbox: arr(o.outbox), inbox: arr(o.inbox), waiting: {} }, out = [], used = {};
  arr(o.waiting).forEach(function(w){ x.waiting[s(w.claimId)] = w; });
  const leadBy = {}; arr(o.leads).forEach(function(l){ leadBy[s(l.id)] = l; });
  live(o.claims).forEach(function(c){
    const p = o.jobBy[s(c.projectId)] || null, l = p ? null : leadBy[s(c.leadId)] || null, pm = s(p && p.pm) || s(c.pm) || s(l && l.pm), free = !pm; if (l) used[s(l.id)] = 1;
    if (c.importedHistory === true || (p && /archived|cancel|lost|dead/i.test(s(p.status)))) return;
    const u = { claim: c, job: p, lead: l }, go = { claim: s(c.id) }; if (p) go.pid = s(p.id);
    if (free ? senior : mine(pm)) { const r = reasons(u, x); if (r.length) out.push({ key: 'insc:' + s(c.id), label: '🛡 ' + title(u) + ': ' + r.join('. '), go: go, lead: l ? s(l.id) : '' }); return; }
    if (senior) { const sp = SF.due(c, p, x.outbox, x.inbox, x.now).filter(function(y){ return y.senior; })[0]; if (sp) out.push({ key: 'insc:' + s(c.id), label: '🛡 ' + title(u) + ': Supplement, no answer for ' + sp.days + ' days (' + pm + ')', go: go }); }
  });
  arr(o.leads).forEach(function(l){ if (used[s(l.id)] || !(s(l.pm) ? mine(s(l.pm)) : senior)) return; const r = reasons({ lead: l }, x); if (r.length) out.push({ key: 'insl:' + s(l.id), label: '🛡 ' + title({ lead: l }) + ': ' + r.join('. '), go: { lead: s(l.id) }, lead: s(l.id) }); });
  return out;
}
module.exports = { lines, reasons, nextWorkday };
