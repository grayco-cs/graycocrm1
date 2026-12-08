/* ============================================================================
   patch BSPMAPPR — a PM picked on the bid site waits on the CRM's ✅ Approvals too.   netlify/functions/_lib/bspmappr.js

   Owner (12/8): "show PM approvals from bid site in CRM approvals too"

   patch BSFILL keeps a PM picked on a CRM-linked bid job by someone who is not an Owner as job.pmPending ("waiting for Owner approval").
   Pure rules (no I/O) for bid-hub.js (GET ?pmpicks=1, POST op 'pmpick') and subportal.js (the bid site's own save):
     personOf(idOrEmail, staff, users)    → { id, email, name, role }   the bid-site staff id (st_…) / e-mail → the CRM people list's name
                                            and role (gc_staff as the fallback). Never a sub, never a customer.
     list(jobs, staff, users, now)        → { picks: [pick], decided: [decision] }
                                            picks:   open bid jobs with a pending PM pick (the card on ✅ Approvals)
                                            decided: the decisions of the last 14 days (approved / other / declined, on the bid site or
                                                     from the CRM) — the CRM closes its own card for the same pick and brings the lead /
                                                     job in step
     decide(job, act, o)                  → { ok, job, pm, picker, pending } | { code, error }
                                            act 'approve' (the pick is the PM) · 'other' (o.pm is the PM instead) · 'decline' (cleared)
                                            the bid job: pmId / pmEmail / pmName, pmPending cleared, pmDecided (what the other side reads),
                                            pmDeclined on a decline, a line on the job's log
     ownerPick(rec, old, want, who, at)   the bid site's own save: an Owner's pick while one waits → pmDecided (approved / other)
     staleSame(old, want)                 a page loaded before the decision saves the PM it had → not a new pick
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
const KEEP_DAYS = 14;
function staffId(email){ email = low(email); return email && /@/.test(email) ? 'st_' + email.split('@')[0].replace(/[^a-z0-9]+/g, '_').slice(0, 40) : ''; }
function gone(j){ return !j || j.deleted === true || /^(archived|deleted)$/i.test(s(j.status)) || !!s(j.archivedAt); }
function pendOf(j){ const p = j && j.pmPending; return p && typeof p === 'object' && (s(p.id) || s(p.email) || s(p.name)) ? p : null; }

/* the bid-site staff id / e-mail → the CRM people list's person (name + role); gc_staff when the CRM does not have them */
function personOf(key, staff, users, fallbackName){
  key = s(key); const k = low(key);
  const st = arr(staff).find(function(x){ return low(x.email) === k || staffId(x.email) === k; }) || null;
  const email = /@/.test(k) ? k : low(st && st.email);
  const u = arr(users).find(function(x){ return x && email && low(x.email) === email && x.active !== false; })
    || arr(users).find(function(x){ return x && !email && s(fallbackName) && low(x.name) === low(fallbackName) && x.active !== false; }) || null;
  return { id: /@/.test(k) ? staffId(k) : (k || staffId(email)), email: email || low(u && u.email), name: s(u && u.name) || s(st && st.name) || s(fallbackName), role: s(u && (u.role || u.title)) || '' };
}
function pickOf(j, staff, users){
  const p = pendOf(j); if (!p) return null;
  const pm = personOf(s(p.id) || s(p.email), staff, users, s(p.name));
  const by = personOf(s(p.byEmail) || s(p.by), staff, users, s(p.byName));
  return { jobId: s(j.id), title: s(j.title) || 'a bid job', po: s(j.poNumber), crmLeadId: s(j.crmLeadId), crmProjectId: s(j.crmProjectId), crmEstId: s(j.crmEstId),
    at: s(p.at), via: s(p.via) || 'bid-site', pm: pm, by: { email: by.email, name: by.name || s(p.byName) || s(p.by), role: by.role } };
}
function list(jobs, staff, users, now){
  const t = Number(now) || Date.now(), picks = [], decided = [];
  arr(jobs).forEach(function(j){
    if (!s(j.id)) return;
    if (!gone(j)) { const p = pickOf(j, staff, users); if (p) picks.push(p); }
    const d = j.pmDecided;
    if (d && typeof d === 'object' && t - (Date.parse(d.at) || 0) < KEEP_DAYS * 864e5) {
      const pm = d.act === 'declined' ? null : personOf(s(d.id) || s(d.email), staff, users, s(d.name));
      decided.push({ jobId: s(j.id), title: s(j.title), crmLeadId: s(j.crmLeadId), crmProjectId: s(j.crmProjectId), act: s(d.act), pm: pm, pendingName: s(d.pendingName), pendingAt: s(d.pendingAt), at: s(d.at), by: s(d.byName) || s(d.by), via: s(d.via) });
    }
  });
  picks.sort(function(a, b){ return (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0); });
  return { picks: picks, decided: decided };
}
function logTo(job, by, what, at){ job.log = arr(job.log).concat([{ at: at, by: by, what: s(what).slice(0, 300) }]).slice(-300); }
function decide(job, act, o){
  o = o || {}; const at = o.at || new Date().toISOString(), who = o.who || {}, by = s(who.name) || s(who.email) || 'Owner';
  if (!job || !s(job.id)) return { code: 404, error: 'No such bid job.' };
  if (['approve', 'other', 'decline'].indexOf(act) < 0) return { code: 400, error: 'Approve, pick another or decline.' };
  const p = pendOf(job);
  if (!p) return { code: 409, error: 'Nothing is waiting on this bid job any more — it was decided already.', already: true, decided: job.pmDecided || null };
  if (s(o.pendingAt) && s(p.at) && s(o.pendingAt) !== s(p.at)) return { code: 409, error: 'The PM pick changed since this card was loaded — look again.', changed: true };
  const pend = pickOf(job, o.staff, o.users), before = s(job.pmId);
  let pm = null;
  if (act === 'approve') pm = pend.pm;
  if (act === 'other') { const w = o.pm || {}; pm = personOf(s(w.email) || s(w.id), o.staff, o.users, s(w.name)); if (!pm.email && !pm.name) return { code: 400, error: 'Pick the PM.' }; if (!pm.name) pm.name = s(w.name); }
  delete job.pmPending;
  if (pm) {
    if (pm.id) job.pmId = pm.id; if (pm.email) job.pmEmail = pm.email; if (pm.name) job.pmName = pm.name;
    delete job.pmDeclined;
    logTo(job, by, act === 'approve' ? '👷 PM approved: ' + (pm.name || pm.email) + ' (picked by ' + (pend.by.name || 'staff') + ')' : '👷 PM set to ' + (pm.name || pm.email) + ' instead of ' + (pend.pm.name || 'the pick'), at);
  } else {
    job.pmDeclined = { name: pend.pm.name, by: by, at: at, pickedBy: pend.by.name || pend.by.email };
    logTo(job, by, '👷 PM pick declined: ' + (pend.pm.name || 'the pick') + ' (picked by ' + (pend.by.name || 'staff') + ')', at);
  }
  job.pmDecided = { act: act === 'approve' ? 'approved' : act === 'other' ? 'other' : 'declined', id: pm ? pm.id : '', email: pm ? pm.email : '', name: pm ? pm.name : '',
    pendingName: pend.pm.name, pendingId: pend.pm.id, pendingAt: s(p.at), by: low(who.email), byName: s(who.name), at: at, via: o.via || 'crm', before: before };
  job.updatedAt = at;
  return { ok: true, job: job, pm: pm, picker: pend.by, pending: pend };
}
/* the bid site's own save: an Owner picked a PM while one waited (bsfPm's Owner branch) */
function ownerPick(rec, old, want, who, at){
  const p = pendOf(old); if (!p || !s(want)) return;
  at = at || new Date().toISOString();
  const same = s(want) === s(p.id), name = same ? s(p.name) : s(rec && rec._pmName);
  rec.pmDecided = { act: same ? 'approved' : 'other', id: s(want), email: '', name: name, pendingName: s(p.name), pendingId: s(p.id), pendingAt: s(p.at), by: low(who && who.email), byName: s(who && who.profile && who.profile.name), at: at, via: 'bid-site', before: s(old.pmId) };
  delete rec.pmDeclined;
  logTo(rec, s(who && who.profile && who.profile.name) || s(who && who.email) || 'Owner', same ? '👷 PM approved: ' + (s(p.name) || 'the pick') + ' (Owner, bid site)' : '👷 PM picked by an Owner instead of ' + (s(p.name) || 'the pick') + ' (bid site)', at);
}
/* a page loaded before the decision saves the PM it had then → the same as no change */
function staleSame(old, want){ const d = old && old.pmDecided; return !!(d && s(want) && s(d.before) && s(want) === s(d.before) && s(old.pmId) !== s(want)); }
module.exports = { personOf, pickOf, list, decide, ownerPick, staleSame, staffId, pendOf, KEEP_DAYS };
