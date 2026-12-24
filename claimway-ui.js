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
function leadRow(l){ var t = ''; try { t = leadNext(l); } catch (e) {} return t ? '<div class="gcw-n" data-gcw-next="' + esc(l.id) + '">Next: ' + esc(t) + '</div>' : ''; }
function leadBox(l){ var t = ''; try { t = leadNext(l); } catch (e) {} css(); return t ? '<div class="gcw-box" data-gcw-box="1"><small>Next step</small><b>' + esc(t) + '</b></div>' : ''; }

/* ══ THE CLAIM BLOCK ON THE JOB ══════════════════════════════════════════════════════════════════ */
function claimOf(pid){
  pid = s(pid); if (!pid || !G()) return null; var c = null; try { c = G().forProject(pid) || G().listAll().filter(function(x){ return x && s(x.projectId) === pid; })[0] || null; } catch (e) {}
  if (!c || c.deleted) return null; try { return !W._gcInsVisible || W._gcInsVisible(c, proj(pid) || {}) ? c : null; } catch (e) { return null; }
}
function seesMoney(){ try { return !!W._gcIns4.core.canMoney(); } catch (e) { return false; } }
function live(l){ return arr(l).filter(function(x){ return x && x.deleted !== true; }); }
function total(e){ var t = e && e.totals || {}; return parseFloat(t.rcv) || parseFloat(t.lineItems) || 0; }
function facts(c){
  var M = seesMoney(), a = c.adjuster || {}, ests = live(c.estimates), ours = ests.filter(function(e){ return e.side === 'grayco'; }), fin = ours.filter(function(e){ return s(e.id) === s(c.finalEstId); })[0], mine = fin || ours[ours.length - 1];
  var sup = live(c.supplements).filter(function(x){ return !/approved|denied|answered|cancel/i.test(s(x.status)); }), step = ''; try { step = (W._gcClaimSteps.of(c).cur || {}).t || ''; } catch (e) {}
  var out = [['Insurance company', s(c.carrier)], ['Claim #', s(c.claimNumber)], ['Loss', [s(c.causeOfLoss), md(c.dateOfLoss)].filter(Boolean).join(', ')], ['TPA', s(c.tpa) || (/^(none|no\b|n\/a|direct)/i.test(s(c.program)) ? '' : s(c.program))]];
  if (M && parseFloat(c.deductible) > 0) out.push(['Deductible', money(c.deductible)]);
  out.push(['Status', s(c.phase)]);
  if (mine) out.push([fin ? 'Our final estimate' : 'Our estimate', M && total(mine) ? money(total(mine)) : 'Version ' + (s(mine.version) || '1')]);
  if (sup.length) out.push(['Supplement', sup.map(function(x){ return (/sent/i.test(s(x.status)) ? 'Sent ' + md(x.sentAt || x.updatedAt) : 'Not sent yet') + (M && parseFloat(x.total) ? ', ' + money(x.total) : ''); }).join('; ')]);
  return { rows: out.filter(function(r){ return r[1]; }), adj: { name: s(a.name), tel: tel(a.phone), mail: s(a.email) }, next: step };
}
function inner(c, btn){
  var f = facts(c), a = f.adj;
  return '<div class="gcw-h"><b>Insurance claim</b>' + (f.next && c.phase !== 'Closed' ? '<span>Next: ' + esc(f.next) + '</span>' : '') + (btn ? '<button type="button" class="gcw-open" data-gcw-open="' + esc(c.id) + '">Open claim</button>' : '') + '</div><dl>'
    + f.rows.map(function(r){ return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('')
    + (a.name || a.tel || a.mail ? '<div><dt>Adjuster</dt><dd>' + esc(a.name || 'No name yet') + (a.tel ? ' <a href="tel:' + esc(a.tel) + '">Call</a>' : '') + (a.mail ? ' <button type="button" data-gcw-mail="' + esc(c.id) + '">Messages</button>' : '') + '</dd></div>' : '') + '</dl>';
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
  var m = t.getAttribute('data-gcw-mail'), A = G().open({ claimId: m || t.getAttribute('data-gcw-open') }); if (m && A && A.S) { A.S.tab = 'notes'; A.S.easy = false; A.render(true); }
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
function giveHtml(A, c){
  if (!canGive(c)) return ''; css(); var p = pmOf(c), on = A.S.asgnFor === c.id, l = on ? people() : [];
  return '<div class="gcw-pm"><span>Insurance PM: <b>' + esc(p || 'Nobody yet') + '</b></span><button type="button" class="gcbb-btn sm" data-a="asgn" data-v="' + esc(c.id) + '" aria-expanded="' + on + '">' + (p ? 'Give it to' : 'Pick the PM') + '</button>'
    + (on ? '<div class="gcw-list" role="group" aria-label="Insurance PMs">' + (l.length ? l.map(function(u){ var me = low(u.name) === low(p); return '<button type="button" class="gcbb-btn sm" data-a="asgnto" data-asgn-to="' + esc(u.name) + '" data-v="' + esc(u.name) + '"' + (me ? ' disabled' : '') + '>' + esc(u.name) + (me ? ' (has it)' : '') + '</button>'; }).join('') + '<p>The claim, its lead and its job move together. Notes, photos and papers stay on it.</p>' : '<p>Nobody has the Insurance Project Manager position yet. An admin sets it in Admin, Team roles.</p>') + '</div>' : '') + '</div>';
}
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X) return false;
  X.asgn = function(A, v, t, ev, c){ A.S.asgnFor = A.S.asgnFor === c.id ? '' : c.id; return A.render(true); };
  X.asgnto = function(A, v, t, ev, c){ if (!c || t.disabled) return; t.disabled = true; return give(c.id, v).then(function(ok){ A.S.asgnFor = ''; if (A.toast) A.toast(ok ? 'This claim is with ' + v + ' now.' : 'That did not save. Try again.', 4000); return A.render(true); }); };
  return true;
}
if (!wire()) D.addEventListener('DOMContentLoaded', wire);

var CSS = '.gcw-n{font:600 12px/1.35 Inter,Arial,sans-serif;color:#7a4b00;margin-top:2px}.gcw-box{border-left:4px solid #F2A51A;background:#fff8ea;color:#1f2937;padding:10px 14px;margin:0 0 6px;font:14px Inter,Arial,sans-serif}.gcw-box small{display:block;color:#5B5F75;font-size:12px}.gcw-box b{font-size:16px}'
  + '.gcw-card{background:#fff;color:#1f2937;border:1px solid #e2e5ee;border-left:4px solid #F2A51A;border-radius:8px;padding:10px 14px;margin:0 0 12px;font:13.5px/1.4 Inter,Arial,sans-serif;text-align:left}.gcw-h{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-bottom:6px}.gcw-h>b{font-size:14.5px}.gcw-h>span{color:#7a4b00;font-weight:600;flex:1 1 160px}'
  + '.gcw-open{margin-left:auto;background:#241968;color:#fff;border:0;border-radius:8px;min-height:36px;padding:6px 16px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}.gcw-open:focus-visible,.gcw-card a:focus-visible,.gcw-card button:focus-visible{outline:3px solid #F2A51A;outline-offset:2px}'
  + '.gcw-card dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 16px;margin:0}.gcw-card dl>div{min-width:0}.gcw-card dt{color:#5B5F75;font-size:12px}.gcw-card dd{margin:0;font-weight:600;overflow-wrap:anywhere}.gcw-card dd a,.gcw-card dd button{color:#241968;background:none;border:0;padding:4px 6px 4px 2px;font:700 13px Inter,Arial,sans-serif;text-decoration:underline;cursor:pointer}'
  + '.gcw-pm{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 10px;font-size:14px;color:#1f2937}.gcw-list{flex-basis:100%;display:flex;flex-wrap:wrap;gap:8px;background:#fff;border:1px solid #d9dce8;border-radius:8px;padding:10px 12px}.gcw-list button{min-height:44px}.gcw-list p{flex-basis:100%;margin:0;color:#5B5F75;font-size:13px}'
  + '@media (max-width:600px){.gcw-card dl{grid-template-columns:1fr 1fr}.gcw-card dd a,.gcw-card dd button{display:inline-block;min-height:32px}}';
function css(){ if (D.getElementById('gc-gcw-css')) return; var t = D.createElement('style'); t.id = 'gc-gcw-css'; t.textContent = CSS; (D.head || D.documentElement).appendChild(t); }

W._gcClaimWay = { leadNext: leadNext, leadRow: leadRow, leadBox: leadBox, card: card, paint: paint, dash: dash, facts: facts, people: people, canGive: canGive, give: give, giveHtml: giveHtml, wire: wire };
css();
})(window, document);
