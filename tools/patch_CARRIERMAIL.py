#!/usr/bin/env python3
"""patch CARRIERMAIL (security check 12/24): the claim itself (the job's 🛡 Claim tab, the phone's "Insurance claim" button, a notice's link, the Insurance tab) had
almost no check on the page: a superintendent, an assistant PM, an estimator, marketing and a PM without that job could open it and read the adjuster's mail and the
carrier's numbers. Now: admins, the office, the insurance (and mitigation) roles and the PM of that job see the claim; everybody else gets the work only: kind of
claim, appointment, rooms, drying, photos. By role, never a name. The server's half: netlify/functions/_lib/carriermail.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('CARRIERMAIL: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
once("""/* the 🛡 badge (React element) next to a job's name */
""", """/* patch CARRIERMAIL: who sees a claim's papers, mail and numbers. claimRole: 'all' (admin, office, insurance, mitigation) · 'pm' (his own jobs) · '' (the work only) */
function claimRole(){
  try { if (window._gcNoCustMoney && window._gcNoCustMoney()) return ''; } catch (e) { return ''; }
  if (!window._gcRP || !window._gcRP.role) return 'all';   /* the preview of this block on its own */
  var r = s(window._gcRP.role()); if (/admin|owner|office|book|account|insurance|mitigation|environmental/i.test(r) && !/tech|field|crew/i.test(r)) return 'all';
  try { if (window._gcIsOfficeFull && window._gcIsOfficeFull()) return 'all'; } catch (e) {}
  try { if (window._gcLeadRoles && window._gcLeadRoles.mine({ isInsurance: true })) return 'all'; } catch (e) {}   /* holds the insurance seat of the team roles */
  return /project\\s*manager|\\bpm\\b/i.test(r) ? 'pm' : '';
}
function mayClaim(c, p){
  var r = claimRole(); if (r !== 'pm') return r === 'all'; if (!c && !p) return true;
  if (!s(c && c.pm) && !s(p && (p.pm || p.projectManager))) return true;   /* nobody has it yet */
  try { return typeof window._gcInsVisible !== 'function' || !!window._gcInsVisible(c || {}, p); } catch (e) { return false; }
}
window._gcClaimRole = claimRole;
/* the claim for the people who do the work: no carrier, no mail, no numbers */
function workView(A, c, p){
  A.S.work = true; var ap = [], day = today(), when1 = s(c && c.adjusterMeetingAt || p && p.adjusterMeetingAt), kind = c && (JOB_TYPES.find(function(x){ return x.k === c.jobType; }) || {}).l || s(c && c.causeOfLoss);
  if (when1.slice(0, 10) >= day) ap.push([when1, when(when1) + ' · the adjuster comes to the job']);
  arr(crm().schedule).filter(function(x){ return x && !x.deleted && p && (s(x.pid) === s(p.id) || s(x.projectId) === s(p.id)) && (s(x.endDate) || s(x.date)).slice(0, 10) >= day; }).forEach(function(x){ var d = s(x.date).slice(0, 10); ap.push([d + 'T' + s(x.time), [md(d + 'T12:00'), s(x.time), s(x.title || x.task || x.name || x.trade || x.type)].filter(Boolean).join(' · ')]); });
  ap = ap.sort(function(a, b){ return a[0] < b[0] ? -1 : 1; }).slice(0, 6).map(function(x){ return x[1]; });
  var h = '<div class="gcbb-hd in"><span class="gcbb-brand"><img src="' + LOGO_WHITE + '" alt="GrayCo Construction Services"><b>INSURANCE</b></span><span class="gcbb-ttl"><b>' + esc(s(p && p.name) || 'Insurance job') + '</b><span>The work on this job</span></span>' + (A.opts.onClose ? '<button class="gcbb-btn dk sm" data-a="close" aria-label="Close">✕</button>' : '') + '</div><div class="gcbb-main gcbb-easy" data-claim-work="1">' + (A.S.err ? '<div class="gcbb-err" role="alert">' + esc(A.S.err) + '</div>' : '');
  if (!p && !c) return h + '<div class="gcbb-empty"><b>Claims are with the insurance team.</b><br>Open the job: its 🛡 Claim tab shows the kind of claim, the appointment, the rooms, the drying and the photos.</div></div>';
  h += '<div class="gcbb-panel"><h3>🛡 ' + esc(kind || 'Kind of claim not set yet') + '</h3><p style="margin:0 0 4px;font-weight:700">📅 Appointments</p>' + (ap.length ? ap.map(function(x){ return '<div class="gcbb-ap">' + esc(x) + '</div>'; }).join('') : '<p class="gcbb-csub">Nothing on the schedule.</p>') + '</div>';
  return h + (c ? P2PANELS.rooms(A, c) + (c.jobType === 'water' || arr(c.moisture).length || liveEquip(c).length ? P2PANELS.drying(A, c) : '') + P2PANELS.photos(A, c) : '') + '</div>';
}
/* the 🛡 badge (React element) next to a job's name */
""", 'the rule')
once("""title: c ? 'Insurance claim · ' + c.phase + (c.claimNumber ?""", """title: c ? 'Insurance claim · ' + c.phase + (c.claimNumber && mayClaim(c, p) ?""", 'the claim number on the badge')
once("""    var c = cur(), sc = A.S.screen;
    if (A.opts.projectId && !c && sc !== 'new') return projectEmpty();""", """    var c = cur(), sc = A.S.screen, pj = proj(A.opts.projectId || (c && c.projectId)); A.S.work = false;
    if (!mayClaim(c, pj)) return workView(A, c, pj);   /* patch CARRIERMAIL */
    if (sc === 'mailmatch' && claimRole() !== 'all') sc = A.S.screen = 'board';   /* mail nobody has put on a claim yet may be about anybody's claim */
    if (A.opts.projectId && !c && sc !== 'new') return projectEmpty();""", 'the screen')
once("""  if (c && liveEstimates(c).length) { var b2 = b.cloneNode(false);""", """  if (c && liveEstimates(c).length && mayClaim(c, p)) { var b2 = b.cloneNode(false);""", 'the compare button on the phone')
once("""(nNew ? '<button class="gcbb-big pri" data-a="photosend">""", """(nNew && !A.S.work ? '<button class="gcbb-big pri" data-a="photosend">""", 'photos to the carrier')
once("""what('The photos the carrier expects for this kind of job. Missing ones are in red. Photos go to the carrier only when you tap ✉ Send.')""", """what(A.S.work ? 'The photos this kind of job needs. Missing ones are in red.' : 'The photos the carrier expects for this kind of job. Missing ones are in red. Photos go to the carrier only when you tap ✉ Send.')""", 'the photo words')
once("""    (mitigationLines(c, eqCfg(settings())).length ? '<p style="margin:10px 0 4px;font-weight:700">Suggested mitigation invoice lines</p>""", """    (!A.S.work && mitigationLines(c, eqCfg(settings())).length ? '<p style="margin:10px 0 4px;font-weight:700">Suggested mitigation invoice lines</p>""", 'the invoice lines')
once("""(dryOutState(c) ? '<span class="gcbb-tag ' + (dryOutState(c) === 'sent' ? 'ok' : 'warn')""", """(A.S.work ? '' : dryOutState(c) ? '<span class="gcbb-tag ' + (dryOutState(c) === 'sent' ? 'ok' : 'warn')""", 'the report to the carrier')
once("""W._gcInsVisible = function(c, p){
  if (effRole() !== 'Project Manager') return true;
""", """W._gcInsVisible = function(c, p){
  if (typeof W._gcClaimRole === 'function') { var cr = W._gcClaimRole(); if (cr !== 'pm' && effRole() !== 'Project Manager') return cr === 'all'; if (!cr) return false; }   /* patch CARRIERMAIL */
  else if (effRole() !== 'Project Manager') return true;
""", 'the lists')
once("""    var role = effRole(n), l = ux()[role];
    if (role === 'Project Manager') return pmHas('ins');
""", """    var role = effRole(n), l = ux()[role];
    if (role === 'Project Manager') return pmHas('ins');
    if (typeof W._gcClaimRole === 'function' && W._gcClaimRole() === '') return false;   /* patch CARRIERMAIL: no Insurance tab without a claim to show */
""", 'the tab in the menu')
once("""      return order.map(function(id){ return by[id]; }).filter(Boolean);   /* exactly the profile's tabs, in its order */""", """      return order.filter(function(id){ return id !== 'insurance' || typeof W._gcClaimRole !== 'function' || !!W._gcClaimRole(); }).map(function(id){ return by[id]; }).filter(Boolean);   /* exactly the profile's tabs, in its order; patch CARRIERMAIL: no Insurance tab without a claim to show */""", 'the tailored menu')
once("""function toMatch(){ return inboxItems()""", """function toMatch(){ if (claimRole() !== 'all') return [];   /* patch CARRIERMAIL */ return inboxItems()""", 'the mail to match')
once("""g.claim.deleted !== true && (!mine || g.can); })""", """g.claim.deleted !== true && (!mine || g.can) && (g.can || mayClaim(g.claim, proj(g.claim.projectId))); })""", 'the approvals of other claims')
if n: open(P, 'w', encoding='utf-8', newline='').write(t); print('CARRIERMAIL: patched (%d)' % n)
else: print('CARRIERMAIL: already patched')
