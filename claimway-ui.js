/* ============================================================================
   GrayCo CRM — THE WAY OF A CLAIM between Leads, the job and the Insurance tab.   /claimway-ui.js   (patch CLAIMWAY)
   · Leads: an insurance lead says its one next step ("Call the customer and set the appointment", without a number "Needs a phone number");
   · a job's page: one small claim block near the top with "Open claim" (amounts only for those who see them in the Insurance tab);
   · a claim: "Give it to" another Insurance PM. The lead, the claim and the job move together; he gets one app notice; everything done so far stays on it.
   Rights go by position, never by name. Nothing here contacts a customer or an adjuster. No repeating timers.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcClaimWay) return;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function G(){ return W._gcClaims; }
function iso(){ return new Date().toISOString(); }
function users(){ return arr(W._crm && W._crm.users); }
function proj(id){ id = s(id); return id ? arr(W._crm && W._crm.projects).filter(function(p){ return p && s(p.id) === id; })[0] || null : null; }
function digits(v){ return s(v).replace(/\D/g, ''); }
function tel(v){ return digits(v).length >= 7 ? s(v).replace(/[^\d+]/g, '') : ''; }
function md(v){ v = s(v); if (!v) return ''; var d = new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T12:00:00' : v); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); }
function money(v){ var n = Math.round(parseFloat(v) || 0); return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return users().filter(function(u){ return u && e && low(u.email) === e; }).pop() || {}; }
function myName(){ return s(meU().name) || myEmail().split('@')[0]; }
function warn(e){ try { console.warn('[GC CLAIMWAY]', e && e.message || e); } catch (x) {} }

/* ══ THE LEAD'S NEXT STEP ════════════════════════════════════════════════════════════════════════ */
function isIns(l){ try { return !!(W._gcInsAuto && W._gcInsAuto.isLead(l)); } catch (e) { return false; } }
function booked(l){ return !!(s(l.apptDate) || s(l.apptSetAt) || s(l.apptSchedId)); }
function leadNext(l){
  if (!l || l.deleted === true || l.archived === true || l.converted === true || /won|lost|closed|dead|archiv|convert|spam|duplicate|merged/i.test(s(l.stage) + ' ' + s(l.status)) || !isIns(l) || booked(l)) return '';
  try { if (W._gcInsAuto.jobOfLead(l.id)) return ''; } catch (e) {}
  if (digits(l.phone || l.clientPhone || (l.leadExtra || {}).phone).length < 10) return 'Needs a phone number';
  return s(l.contactedAt) ? 'Set the appointment' : 'Call the customer and set the appointment';
}
/* patch CLAIMSWITCH: without steps only the fact that nobody can call yet */
function noSteps(){ return !!(W._gcNoSteps && W._gcNoSteps()); }
function leadRow(l){ var t = ''; try { t = leadNext(l); } catch (e) {} if (noSteps()) return /phone/.test(t) ? '<div class="gcw-n">No phone number yet</div>' : ''; return t ? '<div class="gcw-n" data-gcw-next="' + esc(l.id) + '">Next: ' + esc(t) + '</div>' : ''; }
function leadBox(l){ var t = ''; try { t = leadNext(l); } catch (e) {} css(); if (noSteps()) return /phone/.test(t) ? '<div class="gcw-box" data-gcw-box="1"><b>No phone number yet</b></div>' : ''; return t ? '<div class="gcw-box" data-gcw-box="1"><small>Next step</small><b>' + esc(t) + '</b></div>' : ''; }

/* ══ THE CLAIM BLOCK ON THE JOB ══════════════════════════════════════════════════════════════════ */
function claimOf(pid){
  pid = s(pid); if (!pid || !G()) return null; var c = null; try { c = G().forProject(pid) || G().listAll().filter(function(x){ return x && s(x.projectId) === pid; })[0] || null; } catch (e) {}
  if (!c || c.deleted) return null; try { return !W._gcInsVisible || W._gcInsVisible(c, proj(pid) || {}) ? c : null; } catch (e) { return null; }
}
function seesMoney(){ try { return !!W._gcIns4.core.canMoney(); } catch (e) { return false; } }
function live(l){ return arr(l).filter(function(x){ return x && x.deleted !== true; }); }
function total(e){ var t = e && e.totals || {}; return parseFloat(t.rcv) || parseFloat(t.lineItems) || 0; }
function facts(c){
  var M = seesMoney(), a = c.adjuster || {}, l0 = ests(c), ours = l0.filter(function(e){ return e.side === 'grayco' && !isSupp(e); }), fin = s(c.finalEstAt) ? ourFinal(c) : null, mine = fin || ours[ours.length - 1];
  var sup = live(c.supplements).filter(function(x){ return !/approved|denied|answered|cancel/i.test(s(x.status)); }), step = ''; try { step = (W._gcClaimSteps.of(c).cur || {}).t || ''; } catch (e) {}
  var out = [['Insurance company', s(c.carrier)], ['Claim #', s(c.claimNumber)], ['Loss', [s(c.causeOfLoss), md(c.dateOfLoss)].filter(Boolean).join(', ')], ['TPA', s(c.tpa) || (/^(none|no\b|n\/a|direct)/i.test(s(c.program)) ? '' : s(c.program))]];
  if (M && parseFloat(c.deductible) > 0) out.push(['Deductible', money(c.deductible)]);
  out.push(['Status', s(c.phase)]);
  if (mine) out.push([fin ? 'Our final estimate' : 'Our estimate', M && total(mine) ? money(total(mine)) : 'Version ' + (s(mine.version) || '1')]);
  if (sup.length) out.push(['Supplement', sup.map(function(x){ return (/sent/i.test(s(x.status)) ? 'Sent ' + md(x.sentAt || x.updatedAt) : 'Not sent yet') + (M && parseFloat(x.total) ? ', ' + money(x.total) : ''); }).join('; ')]);
  return { rows: out.filter(function(r){ return r[1]; }), adj: { name: s(a.name), tel: tel(a.phone), mail: s(a.email) }, next: step };
}
/* the carrier, the numbers and the adjuster: only for the people of the claim, the same rule as the claim itself (patch CARRIERMAIL); everybody else: the kind of loss */
function ofClaim(c){
  if (typeof W._gcClaimRole !== 'function') return true; var r = W._gcClaimRole(); if (r !== 'pm') return r === 'all';
  var p = proj(c.projectId); if (!s(c.pm) && !s(p && (p.pm || p.projectManager))) return true; try { return !!W._gcInsVisible(c, p); } catch (e) { return false; }
}
function msgBtn(c){ var m = W._gcMsgOne, h = ''; if (!m || !m.claimBtn || !m.claimOpen) return ''; try { h = m.claimBtn(c, 'gcw-msg').replace('data-a="msgs"', 'data-gcw-mail="' + esc(c.id) + '"'); } catch (e) { warn(e); } return h; }
function inner(c, btn){
  var f = facts(c), a = f.adj, all = ofClaim(c); if (!all) { f.rows = f.rows.filter(function(r){ return r[0] === 'Loss'; }); a = {}; }
  return '<div class="gcw-h"><b>Insurance claim</b>' + (f.next && c.phase !== 'Closed' && !noSteps() ? '<span>Next: ' + esc(f.next) + '</span>' : '') + (all ? msgBtn(c) : '') + (btn ? '<button type="button" class="gcw-open" data-gcw-open="' + esc(c.id) + '">Open claim</button>' : '') + '</div><dl>'
    + f.rows.map(function(r){ return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('')
    + (a.name || a.tel || a.mail ? '<div><dt>Adjuster</dt><dd>' + esc(a.name || 'No name yet') + (a.tel ? ' <a href="tel:' + esc(a.tel) + '">Call</a>' : '') + '</dd></div>' : '') + '</dl>';
}
/* the desk: a box the page keeps for it (React leaves its inside alone) */
function card(e, j){ try { return j && e && e.jsx ? e.jsx('div', { id: 'gc-claim-card', 'data-gcw-pid': s(j.id), ref: paint }, 'gcw-' + s(j.id)) : null; } catch (x) { return null; } }
function paint(el){
  el = el && el.nodeType === 1 ? el : D.getElementById('gc-claim-card'); if (!el) return;
  try { var c = claimOf(el.getAttribute('data-gcw-pid')), h = c ? inner(c, true) : ''; if (el.__h === h) return; css(); el.__h = h; el.className = h ? 'gcw-card' : ''; el.innerHTML = h; } catch (e) { warn(e); }
}
/* the phone's job screen: the same facts above its "Insurance claim" button */
function dash(jobId, body){ try { var c = claimOf(jobId); if (!c || !body || body.querySelector('.gcw-card')) return; css(); var d = D.createElement('div'); d.className = 'gcw-card'; d.innerHTML = inner(c, false); body.insertBefore(d, body.firstChild); } catch (e) { warn(e); } }
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest && ev.target.closest('[data-gcw-open],[data-gcw-mail]'); if (!t || !G()) return; ev.preventDefault(); ev.stopPropagation();
  var m = t.getAttribute('data-gcw-mail'); if (m) { var mc = arr(G().list()).filter(function(x){ return s(x.id) === m; })[0]; if (mc && W._gcMsgOne) W._gcMsgOne.claimOpen(mc); return; }
  G().open({ claimId: t.getAttribute('data-gcw-open') });
});

/* ══ GIVE IT TO ANOTHER INSURANCE PM ═════════════════════════════════════════════════════════════ */
function insPerson(u){
  if (!u || u.active === false || u.deleted === true || u.departed === true || !s(u.name)) return false; if (/^(senior_)?insurance_pm$/.test(s(u.position))) return true;
  try { return /^(senior_)?insurance_pm$/.test(W._gcPos.core.derive({ role: u.role, profile: u.profile, peopleRole: u.role }).preset); } catch (e) { return /^insurance$/i.test(s(u.role)); }
}
function holder(){ try { var h = W._gcLeadRoles.holder('insurance'); return h && s(h.name) ? h : null; } catch (e) { return null; } }
function people(){ var o = {}; users().filter(insPerson).concat([holder()]).forEach(function(u){ if (u && s(u.name)) o[low(u.name)] = { name: s(u.name), email: low(u.email) }; }); return Object.keys(o).map(function(k){ return o[k]; }).sort(function(a, b){ return a.name.localeCompare(b.name); }); }
function jobOf(c){ return proj(c && c.projectId); }
function leadOf(c){ try { return W._gcInsAuto.leadOf(c.leadId) || arr([jobOf(c)]).filter(Boolean).map(function(p){ return W._gcInsAuto.leadOf(p.leadId || p.fromLeadId); })[0] || null; } catch (e) { return null; } }
function rowNext(c){ try { var l = leadOf(c); return l ? leadNext(l) : ''; } catch (e) { return ''; } }
function pmOf(c){ return s(c.pm) || s((jobOf(c) || {}).pm); }
/* admins, the office and the senior: every claim · an Insurance PM: his own and one that nobody has */
function canGive(c){
  try { if (W._gcInsSenior && W._gcInsSenior()) return true; var r = s(W._gcRP && W._gcRP.role && W._gcRP.role()); if (/^(Admin|Office)$/i.test(r)) return true; if (!/^Insurance$/i.test(r)) return false; var p = pmOf(c); return !p || low(p) === low(myName()); } catch (e) { return false; }
}
function give(id, name){
  var c = G().get(id) || G().listAll().filter(function(x){ return x.id === id; })[0], u = people().filter(function(x){ return low(x.name) === low(name); })[0];
  if (!c || !u || !canGive(c)) return Promise.resolve(false); var was = pmOf(c), at = iso(), by = myName(), l = leadOf(c), p = jobOf(c); if (low(was) === low(u.name)) return Promise.resolve(true);
  return Promise.resolve(G().update(c.id, function(x){ x.pm = u.name; x.pmHistory = arr(x.pmHistory).concat([{ id: 'PM-' + Date.now().toString(36), from: was, to: u.name, at: at, by: by }]).slice(-40); })).then(function(){
    return G().note(c.id, (was ? 'Moved from ' + was + ' to ' : 'Given to ') + u.name + '.', { internal: true });
  }).then(function(){ return p && typeof W._gcxPatchJob === 'function' ? W._gcxPatchJob(s(p.id), { pm: u.name, needsPm: false, pmAssignedBy: by, pmAssignedAt: at }, 'Insurance claim given to ' + u.name) : true;
  }).then(function(){ return l && W._gcLeadsHub && W._gcLeadsHub.patchLead ? W._gcLeadsHub.patchLead(l.id, function(x){ x.pm = u.name; x.pmEmail = u.email; x.assignedAt = at; x.assignedBy = by; x.activity = arr(x.activity).concat([{ type: 'assign', text: 'Assigned to ' + u.name + ' with the claim', at: at, by: by }]).slice(-200); }) : true;
  }).then(function(){ if (low(u.name) !== low(by) && typeof W._gcNotify === 'function') try { W._gcNotify(u.name, { kind: 'job', quiet: true, link: '/?app=claims&claim=' + encodeURIComponent(c.id), title: 'A claim is yours now: ' + (s(c.insured) || s(c.title) || 'insurance claim'), body: 'Given by ' + by + '. Everything done so far is on it.', key: 'claimpm-' + c.id + '-' + at }); } catch (e) { warn(e); } return true; });
}
/* the button in the claim's head, and the list it opens there (no pop-up) */
function leftLine(c){   /* patch INSEND: said on the claim itself until there is a supplement or a person said that none is needed */
  if (!seesMoney() || c.phase === 'Closed' || supps(c).length || s(((c.closeout || {}).supp || {}).state)) return ''; var t = ''; try { t = W._gcXactCmpUI.leftText(c); } catch (e) {} css();
  if (!noSteps()) try { if (W._gcClaimSteps.of(c).cur.k === 'appr') return ''; } catch (e) {}   /* the next step says it already */
  return t ? '<div class="gcw-fin gcw-left"><b>' + esc(t) + '</b><button type="button" class="gcbb-btn" data-a="cmpopen">Look at the supplement</button></div>' : '';
}
function giveHtml(A, c){ return leftLine(c) + giveIt(A, c); }
function giveIt(A, c){
  if (!canGive(c)) return ''; css(); var p = pmOf(c), on = A.S.asgnFor === c.id, l = on ? people() : [];
  return '<div class="gcw-pm"><span>Insurance PM: <b>' + esc(p || 'Nobody yet') + '</b></span><button type="button" class="gcbb-btn sm" data-a="asgn" data-v="' + esc(c.id) + '" aria-expanded="' + on + '">' + (p ? 'Give it to' : 'Pick the PM') + '</button>'
    + (on ? '<div class="gcw-list" role="group" aria-label="Insurance PMs">' + (l.length ? l.map(function(u){ var me = low(u.name) === low(p); return '<button type="button" class="gcbb-btn sm" data-a="asgnto" data-asgn-to="' + esc(u.name) + '" data-v="' + esc(u.name) + '"' + (me ? ' disabled' : '') + '>' + esc(u.name) + (me ? ' (has it)' : '') + '</button>'; }).join('') + '<p>The claim, its lead and its job move together. Notes, photos and papers stay on it.</p>' : '<p>Nobody has the Insurance Project Manager position yet. An admin sets it in Admin, Team roles.</p>') + '</div>' : '') + '</div>';
}
/* ══ WHOSE AND WHICH: OURS, FINAL ════════════════════════════════════════════════════════════════
   one "Our final estimate" per claim, set by one tap. It counts once the people who must approve it have (the claim's PM, then an owner) or it went to the insurance company;
   until then it waits. A supplement is never the final one and never added to it. The customer's page, the comparison and the claim block read this mark, not the newest file. */
function ests(c){ return live(c && c.estimates).slice().sort(function(a, b){ return (parseFloat(a.version) || 0) - (parseFloat(b.version) || 0) || (s(a.importedAt) < s(b.importedAt) ? -1 : 1); }); }
function isSupp(e){ return /supplement/i.test(s(e && e.label)); }
function okAt(c, e){
  var l = []; try { l = G().ext.outboxFor(c.id, e.id); } catch (x) {} var o = l.filter(function(x){ return s(x.approvedAt) || x.status === 'sent'; })[0]; if (o) return s(o.approvedAt || o.sentAt) || iso();
  if (/approved|sent|submitted/i.test(s(e.status))) return iso(); return '';
}
function ownerHere(){ try { return typeof W._gcOwnerUsers === 'function' && W._gcOwnerUsers().some(function(u){ return s(u.name).toLowerCase() === s(myName()).toLowerCase(); }); } catch (e) { return false; } }
function asked(c, e){ try { return G().ext.outboxFor(c.id, e.id).some(function(x){ return x.status === 'approval'; }); } catch (x) { return false; } }
function ourFinal(c){ return s(c && c.finalEstId) ? ests(c).filter(function(e){ return s(e.id) === s(c.finalEstId) && e.side === 'grayco'; })[0] || null : null; }
function tag(c, e){
  if (e.side === 'carrier') return 'Adjuster’s'; if (isSupp(e)) return e.label && /\d/.test(e.label) ? s(e.label) : 'Supplement'; if (e.side !== 'grayco') return 'Whose is it?';
  var f = ourFinal(c); if (f && f.id === e.id) return s(c.finalEstAt) ? 'Ours, final' : 'Ours, final once approved'; return arr(c.finalBefore).indexOf(e.id) >= 0 ? 'Ours, earlier version' : 'Ours, draft';
}
function finalHtml(A, c, e){ return e ? finHtml(A, c, e) + custHtml(c, e) : ''; }
function finHtml(A, c, e){
  if (e.side !== 'grayco' || isSupp(e)) return ''; css(); var f = ourFinal(c), is = f && f.id === e.id, ask = A.S.finAsk === e.id;
  if (is) return '<div class="gcw-fin on"><b>' + (s(c.finalEstAt) ? 'This is our final estimate' : 'Our final estimate, once it is approved') + '</b><span>' + (s(c.finalEstAt) ? 'Since ' + md(c.finalEstAt) + (c.finalEstBy ? ', ' + esc(c.finalEstBy) : '') + '. The customer sees it without supplements.' : asked(c, e) ? 'The customer sees it after the OK in Approvals.' : ownerHere() ? 'It waits for your OK.' : 'An owner opens this claim and presses OK. The customer sees it after that.') + '</span>' + (!s(c.finalEstAt) && !asked(c, e) && ownerHere() ? '<button type="button" class="gcbb-btn pri" data-a="csfinal" data-v="' + esc(e.id) + '">OK, it is final</button>' : '') + '</div>';
  return '<div class="gcw-fin">' + (ask ? '<span>Version ' + esc(f ? f.version : '') + ' is the final one now. It stays here as an earlier version.</span><button type="button" class="gcbb-btn pri" data-a="csfinal" data-v="' + esc(e.id) + '|yes">Make this one final</button><button type="button" class="gcbb-btn" data-a="csfinal" data-v="">Keep version ' + esc(f ? f.version : '') + '</button>'
    : '<button type="button" class="gcbb-btn pri" data-a="csfinal" data-v="' + esc(e.id) + '">This is our final estimate</button>') + '</div>';
}
/* the customer's page: the adjuster's versions and our final one, each can be switched off */
function custHtml(c, e){
  if (e.side === 'grayco' && isSupp(e)) return !/^sb:.*\.pdf$/i.test(s(e.fileRef)) || !okAt(c, e) ? '<p class="gcw-cu">A supplement. Not shown to the customer.</p>' : '<p class="gcw-cu">' + (e.portalShare === true ? 'A supplement. The customer sees it in the portal.' : 'A supplement. Not shown to the customer.') + ' <button type="button" class="gcbb-btn sm" data-a="cscust" data-v="' + esc(e.id) + '">' + (e.portalShare === true ? 'Hide it' : 'Show it') + '</button></p>';   /* patch INSEND: only when a person switches it on */
  if (e.side !== 'carrier' && !(ourFinal(c) && ourFinal(c).id === e.id && s(c.finalEstAt))) return e.side === 'grayco' ? '<p class="gcw-cu">Not shown to the customer.</p>' : '';
  if (!/^sb:.*\.pdf$/i.test(s(e.fileRef))) return '<p class="gcw-cu">Not shown to the customer: there is no PDF of it here.</p>'; var off = e.portalShare === false;
  return '<p class="gcw-cu">' + (off ? 'Not shown to the customer.' : 'The customer sees it in the portal.') + ' <button type="button" class="gcbb-btn sm" data-a="cscust" data-v="' + esc(e.id) + '">' + (off ? 'Show it' : 'Hide it') + '</button></p>';
}
function setFinal(id, estId){
  var c = G().get(id), e = c && ests(c).filter(function(x){ return s(x.id) === s(estId); })[0]; if (!e || e.side !== 'grayco' || isSupp(e)) return Promise.resolve(''); var ok = okAt(c, e) || (ownerHere() && !asked(c, e) ? iso() : ''), by = myName();
  return Promise.resolve(G().update(id, function(x){ var was = s(x.finalEstId); if (was && was !== e.id) x.finalBefore = arr(x.finalBefore).concat([was]).filter(function(y, i, l){ return l.indexOf(y) === i && y !== e.id; }); x.finalEstId = e.id; x.finalEstAt = ok ? iso() : ''; x.finalEstBy = by; })).then(function(){ return G().note(id, 'Our final estimate: version ' + s(e.version) + (ok ? '.' : ', once it is approved.'), { internal: true }); }).then(function(){ return ok ? 'final' : 'waits'; });
}
/* patch INSEND: three lines, never added together: ours without supplements · the supplements, each with its answer · what the insurance company approved */
var SAID = /approv|partial|paid|den(y|ied)|reject|answer|cancel|withdrawn/i;
function supps(c){ return live(c && c.supplements); }
function wentOut(c, x){ if (/^sent$/i.test(s(x.status)) || s(x.sentAt)) return s(x.sentAt) || s(x.updatedAt) || s(x.at); try { return s((G().ext.outboxFor(c.id, x.docId).filter(function(o){ return o.status === 'sent'; })[0] || {}).sentAt); } catch (e) { return ''; } }
function suppWord(c, x){ var st = s(x.status), at = wentOut(c, x); return /partial/i.test(st) ? 'Approved in part' : /approv|paid/i.test(st) ? 'Approved' : /den|reject/i.test(st) ? 'Denied' : SAID.test(st) ? 'Closed' : at ? 'Sent ' + md(at) + ', no answer yet' : 'Not sent yet'; }
function threeLines(c){
  css(); var M = seesMoney(), f = ourFinal(c), l = supps(c), th = ests(c).filter(function(e){ return e.side === 'carrier'; }).pop(); if (!f && !l.length) return '';
  var amt = function(v){ return M && parseFloat(v) ? money(v) : ''; };
  return '<div class="gcbb-panel gcw-three"><dl><div><dt>Our final estimate</dt><dd>' + (f ? [amt(total(f)), 'version ' + esc(s(f.version) || '1') + (s(c.finalEstAt) ? '' : ', not approved yet')].filter(Boolean).join(', ') : 'Not picked yet') + '</dd></div>'
    + '<div><dt>Supplements</dt><dd>' + (l.length ? '' : 'None') + '</dd></div>' + l.map(function(x, i){
      var open = !SAID.test(s(x.status)), at = wentOut(c, x), can = !open || !!at, id = esc(x.id), pdf = /^sb:.*\.pdf$/i.test(s(x.ref));
      return '<div class="gcw-sup"><dt>Supplement ' + (i + 1) + '</dt><dd>' + [amt(x.total), suppWord(c, x) + (amt(x.approved) && /partial/i.test(s(x.status)) ? ', ' + amt(x.approved) : '')].filter(Boolean).join(', ') + '</dd>'
        + (open && at ? '<span>The answer: <button type="button" class="gcbb-btn sm" data-a="cssupans" data-v="' + id + '|approved">Approved</button><button type="button" class="gcbb-btn sm" data-a="cssupans" data-v="' + id + '|partial">In part</button><button type="button" class="gcbb-btn sm" data-a="cssupans" data-v="' + id + '|denied">Denied</button></span>' : '')
        + (can && pdf ? '<span>' + (x.portalShare === true ? 'The customer sees it. ' : 'The customer does not see it. ') + '<button type="button" class="gcbb-btn sm" data-a="cssupcust" data-v="' + id + '">' + (x.portalShare === true ? 'Hide it' : 'Show it') + '</button></span>' : '') + '</div>'; }).join('')
    + '<div><dt>Approved by the insurance company</dt><dd>' + (th ? [amt(total(th)), 'their version ' + ests(c).filter(function(e){ return e.side === 'carrier'; }).length + ', ' + md(th.importedAt || th.createdAt)].filter(Boolean).join(', ') : 'Their estimate is not here yet') + '</dd></div></dl></div>';
}
/* a claim closes only when the supplement was sent and answered, or a person said that none is needed. '' = it may close · 'answer' · 'check' */
function closeNeeds(c){
  if (!c || c.auto || c.importedHistory === true || c.historyOnly === true) return ''; var co = (c.closeout || {}).supp || {}, st = s(co.state), l = supps(c);
  if (l.some(function(x){ return !SAID.test(s(x.status)) && wentOut(c, x); })) return 'answer'; if (/^(none|approved|denied)$/.test(st) || l.some(function(x){ return SAID.test(s(x.status)); })) return ''; return st === 'requested' ? 'answer' : 'check';
}
function closeStop(c){ var n = closeNeeds(c); return n === 'answer' ? 'A supplement has no answer yet. Put the answer on it (Estimate tab), then close the claim.' : n === 'check' ? 'One look first: did the insurance company leave something out? Send a supplement or mark that none is needed (Closeout tab), then close the claim.' : ''; }
/* the OK came: the final one counts from now on (called by the approval) */
function approved(claimId, refId){ try { var c = G().get(claimId); if (c && s(c.finalEstId) === s(refId) && !s(c.finalEstAt)) G().update(claimId, function(x){ x.finalEstAt = iso(); }); } catch (e) { warn(e); } }

/* ══ ESTIMATES CUSTOMERS CAN ALREADY SEE: one list for the office, in Approvals. Nothing is hidden by itself, nobody gets a message ══ */
var SEEN = { j: null, msg: '', busy: false }, SH = null;
function officeRole(){ try { return /^(Admin|Office)/i.test(s(W._gcRP && W._gcRP.role && W._gcRP.role())); } catch (e) { return false; } }
function call(b){ return W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'gate' }, b)) }).then(function(r){ return r.json(); }).catch(function(){ return { ok: false, error: 'No answer. Try again.' }; }); }
function seenPaint(){
  if (!SH || !SH.isConnected) return; css(); var j = SEEN.j, h = '<div class="gcw-seen"><b>Estimates customers can already see</b><p>Offers and bills of ours in a customer’s portal that nobody sent, approved or signed in the CRM. Keep them, or hide them. The customer gets no message.</p>';
  if (!j) h += '<button type="button" data-gcw-s="load"' + (SEEN.busy ? ' disabled' : '') + '>' + (SEEN.busy ? 'Looking…' : 'Open the list') + '</button>';
  else if (!j.n) h += '<p><b>Nothing left to decide.</b></p>';
  else h += j.jobs.map(function(g, n){ return '<div class="gcw-sj"><b>' + esc(g.job) + '</b>' + (g.rows.length > 1 ? '<span><button type="button" data-gcw-s="keep" data-j="' + n + '">Keep all ' + g.rows.length + '</button><button type="button" data-gcw-s="hide" data-j="' + n + '">Hide all</button></span>' : '') + '</div>' + g.rows.map(function(r, m){ return '<div class="gcw-sr"><span>' + esc(r.title) + (r.at ? '<small>' + md(r.at) + '</small>' : '') + '</span><button type="button" data-gcw-s="keep" data-j="' + n + '" data-r="' + m + '">Keep</button><button type="button" data-gcw-s="hide" data-j="' + n + '" data-r="' + m + '">Hide</button></div>'; }).join(''); }).join('');
  SH.innerHTML = h + (SEEN.msg ? '<p role="status">' + esc(SEEN.msg) + '</p>' : '') + '</div>';
}
function seen(host){ if (!host || !officeRole()) return; SH = host; if (!host.__gcw) { host.__gcw = 1; host.addEventListener('click', seenClick); } seenPaint(); }
function seenClick(ev){
  var b = ev.target.closest && ev.target.closest('[data-gcw-s]'), a = b && b.getAttribute('data-gcw-s'); if (!b || SEEN.busy) return; ev.stopPropagation(); SEEN.msg = ''; SEEN.busy = true;
  if (a === 'load') { seenPaint(); return call({ op: 'seen' }).then(function(j){ SEEN.busy = false; if (j && j.ok) SEEN.j = j; else SEEN.msg = s(j && j.error) || 'No answer. Try again.'; seenPaint(); }); }
  var g = SEEN.j.jobs[+b.getAttribute('data-j')], r = b.getAttribute('data-r'), l = r === null ? g.rows.slice() : [g.rows[+r]]; b.disabled = true;
  return call({ op: a === 'hide' ? 'seen_hide' : 'seen_keep', projectId: g.pid, keys: l.map(function(x){ return x.key; }) }).then(function(j){ SEEN.busy = false;
    if (j && j.ok) { g.rows = g.rows.filter(function(x){ return l.indexOf(x) < 0; }); SEEN.j.jobs = SEEN.j.jobs.filter(function(x){ return x.rows.length; }); SEEN.j.n -= l.length; SEEN.msg = l[0].title + (l.length > 1 ? ' and ' + (l.length - 1) + ' more' : '') + (a === 'hide' ? ': hidden.' : ': stays in the portal.'); } else SEEN.msg = s(j && j.error) || 'That did not save. Try again.'; seenPaint(); });
}

function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X) return false;
  X.csfinal = function(A, v, t, ev, c){
    var id = s(v).split('|')[0], f = ourFinal(c); if (!id) { A.S.finAsk = ''; return A.render(true); } if (f && f.id !== id && !/\|yes$/.test(v)) { A.S.finAsk = id; return A.render(true); } A.S.finAsk = '';
    return setFinal(c.id, id).then(function(r){ if (A.toast) A.toast(r === 'final' ? 'Marked as our final estimate.' : r ? 'It is the final one as soon as it is approved.' : 'That did not save. Try again.', 5000); return A.render(true); });
  };
  X.cscust = function(A, v, t, ev, c){ var off; return Promise.resolve(G().update(c.id, function(x){ arr(x.estimates).forEach(function(e){ if (e && e.id === s(v)) { off = e.side === 'grayco' && isSupp(e) ? e.portalShare === true : e.portalShare !== false; e.portalShare = off ? false : e.side === 'grayco' && isSupp(e) ? true : null; e.updatedAt = iso(); } }); })).then(function(){ if (A.toast) A.toast(off ? 'The customer does not see it any more.' : 'The customer sees it in the portal. No message was sent.'); return A.render(true); }); };
  X.cssupans = function(A, v, t, ev, c){ var p = s(v).split('|'); return X.ins4suppst ? Promise.resolve(X.ins4suppst(A, p[1], { getAttribute: function(){ return p[0]; } }, ev, c)).then(function(){ return A.render(true); }) : null; };
  X.cssupcust = function(A, v, t, ev, c){ var on; return Promise.resolve(G().update(c.id, function(x){ arr(x.supplements).forEach(function(y){ if (y && y.id === s(v)) { on = y.portalShare !== true; y.portalShare = on; if (!s(y.sentAt)) y.sentAt = wentOut(c, y); y.updatedAt = iso(); } }); })).then(function(){ if (A.toast) A.toast(on ? 'The customer sees it in the portal. No message was sent.' : 'The customer does not see it any more.'); return A.render(true); }, A.fail); };
  X.asgn = function(A, v, t, ev, c){ A.S.asgnFor = A.S.asgnFor === c.id ? '' : c.id; return A.render(true); };
  X.asgnto = function(A, v, t, ev, c){ if (!c || t.disabled) return; t.disabled = true; return give(c.id, v).then(function(ok){ A.S.asgnFor = ''; if (A.toast) A.toast(ok ? 'This claim is with ' + v + ' now.' : 'That did not save. Try again.', 4000); return A.render(true); }); };
  return true;
}
if (!wire()) D.addEventListener('DOMContentLoaded', wire);

var CSS = '.gcw-n{font:600 12px/1.35 Inter,Arial,sans-serif;color:#7a4b00;margin-top:2px}#gcl-drawer[data-lp]>.gcw-box{order:0}.gcw-box{border-left:4px solid #F2A51A;background:#fff8ea;color:#1f2937;padding:10px 14px;margin:0 0 6px;font:14px Inter,Arial,sans-serif}.gcw-box small{display:block;color:#5B5F75;font-size:12px}.gcw-box b{font-size:16px}'
  + '.gcw-card{background:#fff;color:#1f2937;border:1px solid #e2e5ee;border-left:4px solid #F2A51A;border-radius:8px;padding:10px 14px;margin:0 0 12px;font:13.5px/1.4 Inter,Arial,sans-serif;text-align:left}.gcw-h{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-bottom:6px}.gcw-h>b{font-size:14.5px}.gcw-h>span{color:#7a4b00;font-weight:600;flex:1 1 160px}'
  + '.gcw-msg{margin-left:auto;background:#fff;color:#1f2937;border:1px solid #8a8f98;border-radius:8px;min-height:36px;padding:6px 14px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}.gcw-msg+.gcw-open{margin-left:0}.gcw-open{margin-left:auto;background:#166534;color:#fff;border:0;border-radius:8px;min-height:36px;padding:6px 16px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}.gcw-open:focus-visible,.gcw-card a:focus-visible,.gcw-card button:focus-visible{outline:3px solid #F2A51A;outline-offset:2px}'
  + '.gcw-card dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 16px;margin:0}.gcw-card dl>div{min-width:0}.gcw-card dt{color:#5B5F75;font-size:12px}.gcw-card dd{margin:0;font-weight:600;overflow-wrap:anywhere}.gcw-card dd a,.gcw-card dd button{color:#241968;background:none;border:0;padding:4px 6px 4px 2px;font:700 13px Inter,Arial,sans-serif;text-decoration:underline;cursor:pointer}'
  + '.gcw-pm{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 10px;font-size:14px;color:#1f2937}.gcw-list{flex-basis:100%;display:flex;flex-wrap:wrap;gap:8px;background:#fff;border:1px solid #d9dce8;border-radius:8px;padding:10px 12px}.gcw-list button{min-height:44px}.gcw-list p{flex-basis:100%;margin:0;color:#5B5F75;font-size:13px}'
  + '.gcw-pm button.gcbb-btn.sm{font-size:14px;padding:0 14px}.gcw-cu{font-size:14px;color:#1f2937;margin:0 0 12px}.gcw-seen{border:1px solid #d9dde3;border-radius:12px;background:#fff;color:#1f2937;padding:14px 16px;margin:16px 0;font:14px Inter,Arial,sans-serif}.gcw-seen p{margin:6px 0 10px}.gcw-seen button{min-height:44px;padding:0 14px;border:1px solid #8a8f98;border-radius:8px;background:#fff;color:#1f2937;font:600 14px Inter,Arial,sans-serif;cursor:pointer}.gcw-sj{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-top:14px}.gcw-sj span{display:flex;gap:8px}.gcw-sr{display:flex;gap:8px;align-items:center;border-top:1px solid #e5e7eb;padding:8px 0;margin-top:6px}.gcw-sr>span{flex:1;min-width:0;overflow-wrap:anywhere}.gcw-sr small{display:block;color:#5B5F75}'
  + '.gcw-three dl{display:grid;gap:8px;margin:0}.gcw-three dl>div{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;font-size:14.5px;color:#1f2937}.gcw-three dt{flex:0 0 240px;color:#4b5563}.gcw-three dd{margin:0;font-weight:700}.gcw-three .gcw-sup{padding-left:14px}.gcw-three .gcw-sup dt{flex-basis:226px}.gcw-three span{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gcw-three span button.gcbb-btn.sm{min-height:44px;padding:0 14px;font-size:14px}'
  + '.gcw-fin{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 12px;font-size:14px;color:#1f2937}.gcw-fin.on{background:#eef7f0;border-left:4px solid #15803d;padding:10px 14px;border-radius:0 8px 8px 0}.gcw-fin button{min-height:44px}.gcw-left{background:#fff8ea;border-left:4px solid #F2A51A;padding:10px 14px}.gcw-left b{font-size:15px}'
  + '@media (max-width:600px){.gcw-three dt,.gcw-three .gcw-sup dt{flex-basis:100%}.gcw-card dl{grid-template-columns:1fr 1fr}.gcw-card dd a,.gcw-card dd button{display:inline-block;min-height:32px}}';
function css(){ if (D.getElementById('gc-gcw-css')) return; var t = D.createElement('style'); t.id = 'gc-gcw-css'; t.textContent = CSS; (D.head || D.documentElement).appendChild(t); }

W._gcClaimWay = { leadNext: leadNext, rowNext: rowNext, leadRow: leadRow, leadBox: leadBox, card: card, paint: paint, dash: dash, facts: facts, people: people, canGive: canGive, give: give, giveHtml: giveHtml, ourFinal: ourFinal, tag: tag, threeLines: threeLines, closeNeeds: closeNeeds, closeStop: closeStop, finalHtml: finalHtml, setFinal: setFinal, approved: approved, seen: seen, wire: wire };
css();
})(window, document);
