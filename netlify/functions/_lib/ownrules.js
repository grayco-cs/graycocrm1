/* netlify/functions/_lib/ownrules.js — patch OWNRULES (the owner's decisions of 12/9). "Owner" = Owner 1 / Owner 2 (owners.js);
   "office" = the office role. Gated by role, never by a name. The same file runs on the server (require) and on the CRM page
   (tools/patch_OWNRULES.py inlines it as window._gcOwnRulesCore).

   1. CHANGE ORDERS are approved by the job's PM. They never go to an Owner unless the Owner is the PM on that job.
        stepsFor(kind, pm): a change-order kind → ['pm'] (the PM's approval is final), no PM → ['office'] (the office approves).
        isCoKind(kind): sign_change_order (the portal signature request), gcp_co_contract / gcp_co_nudge (a GC change order),
        sign_co_nudge, co, change_order.
   2. OFFICE ASSIGNS A LEAD without an Owner's approval; the Owners get a nudge IN THE CRM ONLY (no text, no e-mail):
        assignNudgeTask(o) → ONE gc_office_tasks record per lead + assignee (kind "given", the NUDGE format, fyi: the in-app card
        "Office assigned <lead> to <name> (<title>)"; the CRM marks it done once the Owner has seen it).
        assignNudge(core, o) → the server side of the same (core = require('./portal.js')._core: crmData + kvListUpdate).
   3. MARGIN ALERTS: insurance jobs under 30 %, every other job under 20 %; a job's own "expected margin %" (expectedMargin on the job)
        replaces that line when it is set. threshold(job, ins) · marginOf({ revenue, costs, projMargin }) (the CRM's own numbers; no
        contract or no costs → null, skipped) · decide(prev, margin, line) (alert once; again only after a further 5-point drop, or
        after it recovered and dropped again).
   4. THE FRIDAY UPDATE reads fridayLines(gc_office_tasks, sinceIso): the "Office assigned …" lines of the week and the jobs whose
        margin alert is open ("Needs an Owner").
*/
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : NaN; var t = s(v).replace(/[$,%\s]/g, ''); if (!t) return NaN; var n = parseFloat(t); return isFinite(n) ? n : NaN; }
function r1(v){ return Math.round(v * 10) / 10; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }

/* ── 1. change orders ── */
var CO_RE = /(^|_)(change_?order|co)(_|$)/;
function isCoKind(x){ var k = low(x && typeof x === 'object' ? x.kind : x); return !!k && CO_RE.test(k); }
/* pm: the job's PM ({ name, email } or a name) — an Owner who is the PM keeps the PM step (it is his job) */
function coSteps(pm){ var has = pm && typeof pm === 'object' ? !!(s(pm.name) || s(pm.email)) : !!s(pm); return has ? ['pm'] : ['office']; }

/* ── 3. margins ── */
var LINE_INS = 30, LINE_STD = 20, REALERT = 5;
/* the line a job is held to: its own expected margin when set (0 < x < 100), else insurance 30 % / everything else 20 % */
function threshold(job, isIns){
  var e = num(job && job.expectedMargin);
  if (isFinite(e) && e > 0 && e < 100) return { pct: r1(e), why: 'expected', label: 'its expected ' + r1(e) + '%' };
  return isIns ? { pct: LINE_INS, why: 'insurance', label: 'the ' + LINE_INS + '% insurance line' } : { pct: LINE_STD, why: 'standard', label: 'the ' + LINE_STD + '% line' };
}
/* o: { revenue (contract + approved COs), costs (the job's costs so far), projMargin (job costing's projected margin, optional) }
   → { pct (the lower of actual / projected), actual, projected, which } | null (no contract or no costs: skipped) */
function marginOf(o){
  o = o || {};
  var rev = num(o.revenue), cost = num(o.costs);
  if (!(rev > 0) || !(cost > 0)) return null;
  var actual = r1((rev - cost) / rev * 100), pj = num(o.projMargin), out = { actual: actual, projected: isFinite(pj) ? r1(pj) : null, pct: actual, which: 'actual' };
  if (isFinite(pj) && pj < actual) { out.pct = r1(pj); out.which = 'projected'; }
  return out;
}
/* prev: the job's alert record ({ alertPct, recovered }) or null; m: marginOf(); line: threshold().pct
   → 'skip' | 'none' | 'alert' (first, or after it recovered) | 'realert' (a further 5-point drop) | 'recover' */
function decide(prev, m, line){
  if (!m) return 'skip';
  var pct = num(m.pct), L = num(line); if (!isFinite(pct) || !isFinite(L)) return 'skip';
  var live = !!prev && prev.recovered !== true;
  if (pct >= L) return live ? 'recover' : 'none';
  if (!live) return 'alert';
  var at = num(prev.alertPct);
  return isFinite(at) && pct <= at - REALERT ? 'realert' : 'none';
}
function marginLabel(jobName, m, t){
  return ('Margin alert: ' + (s(jobName) || 'Job') + ' — ' + m.pct + '% ' + (m.which === 'projected' ? 'projected' : 'actual') + ', under ' + t.label).slice(0, 220);
}

/* ── 2. the Owners' nudge when the office assigns a lead ── */
function hash(t){ var h = 5381; t = s(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }
function leadName(l){ return s(l && (l.name || l.title || l.company || l.client || l.address)) || 'a lead'; }
function nudgeId(lead, to){ return 'ASGNUDGE_' + s(lead && lead.id || lead).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + hash(low(to)); }
/* o: { lead, to (the assignee's name), toTitle (their title / role), by (who assigned), owners: [e-mail], at } */
function assignNudgeTask(o){
  o = o || {};
  var lead = o.lead || {}, at = s(o.at) || new Date().toISOString(), to = s(o.to), title = s(o.toTitle), who = to ? (title ? to + ' (' + title + ')' : to) : (title || 'someone');
  return { id: nudgeId(lead, to || title), kind: 'given', fyi: true, asgNudge: true, label: ('Office assigned ' + leadName(lead) + ' to ' + who).slice(0, 220),
    givenNote: 'for your information — the office assigned it; nothing to approve', note: '', addedBy: s(o.by) || 'the office', addedByEmail: '', addedAt: at, updatedAt: at,
    done: false, assignees: arr2(o.owners).slice(0, 6), assignee: 'the Owners', personal: false, shared: false, self: false, prio: 'low', due: at.slice(0, 10),
    leadId: s(lead.id), linkLead: s(lead.id), linkName: leadName(lead), asgTo: to, asgTitle: title, asgBy: s(o.by) };
}
function arr2(v){ return (Array.isArray(v) ? v : []).map(low).filter(Boolean).filter(function(x, i, a){ return a.indexOf(x) === i; }); }
function isExec(u){ return low(u && u.adminTier) === 'executive' || low(u && u.tier) === 'executive'; }
/* Owners by role: role Admin / owner or pay type owner — never an Executive, never the shared office account */
function ownerEmails(users){
  return arr(users).filter(function(u){ return u.active !== false && !u.departed && !isExec(u) && !/^office@/.test(low(u.email)) && (/^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner') && /@/.test(s(u.email)); })
    .map(function(u){ return low(u.email); }).filter(function(x, i, a){ return a.indexOf(x) === i; });
}
/* the server side: core = require('./portal.js')._core. Adds the record once (never twice for the same lead + assignee). */
async function assignNudge(core, o){
  o = o || {};
  var d = {}; try { d = await core.crmData(false); } catch (e) { d = {}; }
  var users = arr(d.users), u = users.filter(function(x){ return low(x.name) === low(o.to) || (s(o.toEmail) && low(x.email) === low(o.toEmail)); })[0] || null;
  var rec = assignNudgeTask({ lead: o.lead, to: s(o.to) || s(u && u.name), toTitle: s(o.toTitle) || s(u && (u.title || u.jobTitle || u.role)), by: o.by, owners: o.owners || ownerEmails(users), at: o.at });
  if (!rec.assignees.length) return { ok: false, error: 'no Owner on the staff list' };
  var has = function(l){ return l.some(function(t){ return t && s(t.id) === rec.id; }); };
  var r = await core.kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([rec]), check: has }; });
  return { ok: !!(r && r.ok !== false), id: rec.id, rec: rec };
}

/* ── 4. the Friday update ── */
function fridayLines(tasks, sinceIso){
  var since = s(sinceIso), L = arr(tasks).filter(function(t){ return !t.deleted; });
  var assigned = L.filter(function(t){ return t.asgNudge && (!since || s(t.addedAt) >= since); }).sort(function(a, b){ return s(a.addedAt).localeCompare(s(b.addedAt)); })
    .map(function(t){ return { id: s(t.id), leadId: s(t.leadId), text: s(t.label), at: s(t.addedAt) }; });
  var needsOwner = L.filter(function(t){ return t.ownMargin && !t.done; }).sort(function(a, b){ return (num(a.alertPct) || 0) - (num(b.alertPct) || 0); })
    .map(function(t){ return { id: s(t.id), pid: s(t.pid), text: s(t.label), pct: num(t.alertPct), line: num(t.linePct) }; });
  return { assigned: assigned, needsOwner: needsOwner };
}

var API = { v: 1, isCoKind: isCoKind, coSteps: coSteps, threshold: threshold, marginOf: marginOf, decide: decide, marginLabel: marginLabel, LINE_INS: LINE_INS, LINE_STD: LINE_STD, REALERT: REALERT,
  assignNudgeTask: assignNudgeTask, nudgeId: nudgeId, ownerEmails: ownerEmails, assignNudge: assignNudge, fridayLines: fridayLines };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcOwnRulesCore = API;
})(typeof window !== 'undefined' ? window : this);
