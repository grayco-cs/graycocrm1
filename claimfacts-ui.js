/* ============================================================================
   GrayCo CRM — THE CLAIM ITSELF, without steps.   /claimfacts-ui.js   (patch CLAIMSWITCH)
   Owner (12/24): "Don't have insurance pm guy click I called them don't give him steps he knows what to do"; then "I don't hate the
   steps … default that off and if I want to turn on steps for a pm I can"; 12/25: "I do like that steps thing as default".
   · on(): the steps show for everybody but a person an Admin turned them off for (Admin, Team roles, "Show claim steps"; saved with the team
     settings, which only an Admin can write). That person sees this page: the customer with Call / Text /
     Set appointment, the claim number and the adjuster, our final estimate, the supplements, the status; the tools beside it.
   · what happened is noted by itself: a call or text from here, an appointment, a typed note. Nobody confirms anything.
   · the short list (who waits, a clock that runs) is worked out from the claim each time (insfacts-core.js): a line is gone when it is done.
   Nothing here contacts anybody. No repeating timers.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcClaimFacts) return;
var K = W.GCInsFacts; if (!K) return;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function live(l){ return arr(l).filter(function(x){ return x && x.deleted !== true; }); }
function iso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC] claim', e); } catch (x) {} }
function G(){ return W._gcClaims; }
function CW(){ return W._gcClaimWay || {}; }
function crm(k){ return arr(W._crm && W._crm[k]); }
function byId(l, id){ id = s(id); return id ? l.filter(function(x){ return x && s(x.id) === id; })[0] || null : null; }
function proj(id){ return byId(crm('projects'), id); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = crm('users').filter(function(x){ return x && e && low(x.email) === e; })[0]; return s(u && u.name); }
function role(){ try { return s(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) { return ''; } }
function day(n){ return new Date(Date.now() + (n || 0) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function dayTxt(d){ var x = new Date(s(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : s(d).slice(0, 10) === day() ? 'Today' : x.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + (x.getMonth() + 1) + '/' + x.getDate(); }
function timeTxt(t){ var m = /^(\d{1,2}):(\d\d)/.exec(s(t)); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : ''; }
function tel(v){ v = s(v); return v.replace(/\D/g, '').length >= 7 ? v.replace(/[^\d+]/g, '') : ''; }

/* ══ THE SWITCH: one per person, on until an Admin turns it off ═════════════════════════════════ */
function on(){ return !!W._gcNoSteps && !W._gcNoSteps(); }   /* the rule itself is in index.html (team settings) */

/* ══ THE SHORT LIST ══════════════════════════════════════════════════════════════════════════════ */
var CLOSED = /^(won|lost|dead|deleted|converted|declined|archived|cancell?ed|closed|dismissed|merged)$/i;
function contacted(l){ var st = low(l.stage); if (st && !/^(new|new lead|lead|unassigned)$/.test(st)) return true; return ['contactedAt', 'lastContact', 'lastContacted', 'lastContactAt', 'firstContactAt'].some(function(f){ return !!s(l[f]); }); }
function leadOf(c){ try { return W._gcInsAuto.leadOf(c.leadId) || (proj(c.projectId) ? W._gcInsAuto.leadOf(proj(c.projectId).leadId || proj(c.projectId).fromLeadId) : null); } catch (e) { return null; } }
function openLeads(){ return crm('leads').filter(function(l){ if (!l || l.deleted || l.archived || l.converted || CLOSED.test(s(l.stage)) || CLOSED.test(s(l.status))) return false; try { return W._gcInsAuto.isLead(l) && !W._gcInsAuto.jobOfLead(l.id); } catch (e) { return false; } }); }
function world(claims){
  var n = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })), out = [], inb = [], w = [];
  claims.forEach(function(c){ if (!live(c.supplements).length) return; try { out = out.concat(arr(G().ext.outboxFor(c.id))); } catch (e) {} });
  try { inb = arr(G().inbox.list()); } catch (e) {} try { w = arr(W._gcMsgOne.claimWaits()); } catch (e) {}
  return { now: Date.now(), day: day(), clock: n.getHours() * 60 + n.getMinutes(), contacted: contacted, schedule: crm('schedule'), outbox: out, inbox: inb, waiting: w };
}
function xOf(o){ var x = Object.assign({}, o, { waiting: {} }); arr(o.waiting).forEach(function(r){ if (r) x.waiting[s(r.claimId)] = r; }); return x; }
/* what waits on one claim: [] = nothing */
function why(c, o){ var p = proj(c.projectId); try { return K.reasons({ claim: c, job: p, lead: p ? null : leadOf(c) }, xOf(o || world([c]))); } catch (e) { warn(e); return []; } }
function mineRule(){ var r = role(), all = /^(admin|office)/i.test(r), me = { name: low(myName()), email: myEmail() }; return { senior: all || !!(W._gcInsSenior && W._gcInsSenior()), mine: function(v){ v = low(v); return all || (!!v && (v === me.name || v === me.email)); } }; }
function lines(){
  if (!G()) return []; var cl = []; try { cl = arr(G().visible()).filter(function(c){ return c && !c.deleted && c.phase !== 'Closed'; }); } catch (e) {}
  var m = mineRule(), jobs = {}; crm('projects').forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  try { return K.lines({ name: myName(), email: myEmail() }, m.senior, m.mine, Object.assign(world(cl), { claims: cl, jobBy: jobs, leads: openLeads() })); } catch (e) { warn(e); return []; }
}
function listHtml(){
  css(); var l = lines(); if (!l.length) return '';
  return '<section class="cf-list" data-cf="list"><div class="cf-h" role="presentation"><b>Today</b> <span>' + l.length + '</span></div>' + l.map(function(x){ var t = s(x.label).replace(/^🛡 /, ''), i = t.lastIndexOf(': ', (/(: )(?=(New claim|Appointment|The |Somebody|Drying|Supplement|Ready))/.exec(t) || { index: t.length }).index), a = i > 0 ? t.slice(0, i) : t, b = i > 0 ? t.slice(i + 2) : ''; return '<button type="button" data-a="cfopen" data-v="' + esc((x.go || {}).claim ? 'c|' + x.go.claim : 'l|' + (x.go || {}).lead) + '"><b>' + esc(a) + '</b><span>' + esc(b) + '</span></button>'; }).join('') + '</section>';
}
/* 📅 Today's plan (written at 2 AM): the claim lines are looked at again now. Not known here = kept as written. No tick on any of them */
function planItems(t){
  if (!t || t.kind !== 'daily_plan') return arr(t && t.items); var o = null;
  return arr(t.items).map(function(x){
    if (!x || x.cat !== 'ins' || !x.go) return x; var c = null, l = null, r; try { c = x.go.claim ? G().get(x.go.claim) : null; l = !c && x.go.lead ? byId(crm('leads'), x.go.lead) : null; } catch (e) {}
    if (!c && !l) return Object.assign({}, x, { info: true, done: false }); o = o || world(arr(G().list()));
    try { r = c ? why(c, o) : CLOSED.test(s(l.stage)) || W._gcInsAuto.jobOfLead(l.id) ? [] : K.reasons({ lead: l }, xOf(o)); } catch (e) { return Object.assign({}, x, { info: true, done: false }); }
    var other = /Supplement, no answer for .*\(.+\)/.test(s(x.label)); if (other) { r = r.filter(function(y){ return /^Supplement/.test(y); }); return r.length ? Object.assign({}, x, { info: true, done: false }) : null; }
    return r.length ? Object.assign({}, x, { info: true, done: false, label: '🛡 ' + K.title({ claim: c, job: c && proj(c.projectId), lead: l || (c && leadOf(c)) }) + ': ' + r.join('. ') }) : null;
  }).filter(Boolean);
}

/* ══ WHAT HAPPENED IS NOTED BY ITSELF ════════════════════════════════════════════════════════════ */
function reached(c){   /* the first contact: on the claim, and on its lead when there is one */
  if (!c) return Promise.resolve(); var l = leadOf(c), at = iso(), by = myName() || myEmail();
  return Promise.resolve(s(c.contactedAt) ? null : G().update(c.id, function(x){ if (!s(x.contactedAt)) x.contactedAt = at; })).then(function(){
    return l && !contacted(l) && W._gcLeadsHub && W._gcLeadsHub.patchLead ? W._gcLeadsHub.patchLead(l.id, function(x){ if (s(x.contactedAt)) return false; x.contactedAt = at; x.contactedBy = by; x.lastContact = at; if (/^(|new|new lead)$/i.test(s(x.stage))) { x.stage = 'Contacted'; x.stageChangedAt = at; } }) : null;
  }).catch(warn);
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest && ev.target.closest('[data-cf-call]'); if (!t || !G()) return; var p = t.getAttribute('data-cf-call').split('|'), c = G().get(p[1]); if (!c) return;
  if (/^tel:/.test(s(t.getAttribute('data-href')))) try { W.open(t.getAttribute('data-href'), '_self'); } catch (e) {}
  Promise.resolve(W._gcIns4 && W._gcIns4._int && W._gcIns4._int.contactLog ? W._gcIns4._int.contactLog(c.id, 'call', p[0] === 'home' ? 'the homeowner' : 'the adjuster') : null).then(function(){ return p[0] === 'home' ? reached(G().get(c.id)) : null; }).catch(warn);
});
/* a text, e-mail or portal message to the customer went out of the CRM */
function sent(i){
  if (!i || !G() || (i.rec && /^(sub|staff|employee|vendor)/.test(s(i.rec.kind))) || (i.party && !/cust|home/i.test(s(i.party)))) return; var k = s(i.key).split(':'), c = null;
  try { c = k[0] === 'claim' ? G().get(k[1]) : i.pid ? G().forProject(i.pid) : arr(G().listAll()).filter(function(x){ return x && k[0] === 'lead' && s(x.leadId) === k[1]; })[0]; } catch (e) {} if (c && !s(c.contactedAt)) reached(c);
}

/* ══ THE CLAIM ═══════════════════════════════════════════════════════════════════════════════════ */
function apptOf(c){
  var l = leadOf(c), pid = s(c.projectId), d0 = day(), rows = live(crm('schedule')).filter(function(r){ return s(r.date).slice(0, 10) >= d0 && !/cancel|done|complete/i.test(s(r.status)) && (s(r.claimId) === s(c.id) || (l && s(r.leadId) === s(l.id)) || (pid && s(r.pid || r.projectId || r.jobId) === pid && /visit|appoint|inspect|estimat|adjuster|meeting|walk/i.test(s(r.type) + ' ' + s(r.title) + ' ' + s(r.kind)))); }).sort(function(a, b){ return s(a.date) + s(a.time) < s(b.date) + s(b.time) ? -1 : 1; });
  return rows[0] || (l && s(l.apptDate).slice(0, 10) >= d0 ? { date: l.apptDate, time: l.apptTime, leadOnly: true } : null);
}
function phoneOf(c){ var p = proj(c.projectId) || {}, l = leadOf(c) || {}; return s(c.phone) || s(p.clientPhone) || s(p.phone) || s(l.phone) || s(l.clientPhone); }
var FORM = '';   /* the claim whose appointment form is open */
function apptForm(A, c, a){
  return '<div class="cf-form"><label>Day<input class="gcbb-in" type="date" name="cfDate" value="' + esc(a ? s(a.date).slice(0, 10) : day(1)) + '"></label><label>Time<input class="gcbb-in" type="time" name="cfTime" value="' + esc(a ? s(a.time).slice(0, 5) : '10:00') + '"></label><button type="button" class="cf-b gold" data-a="cfapptsave" data-v="' + esc(c.id) + '">Save</button><button type="button" class="cf-b" data-a="cfappt" data-v="off">Cancel</button></div>';
}
function sees(c){ try { return !!W._gcIns4.core.canMoney(); } catch (e) { return false; } }
function money(v){ return '$' + String(Math.round(parseFloat(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function total(e){ var t = (e && e.totals) || {}; return parseFloat(t.rcv) || parseFloat(t.lineItems) || 0; }
function panel(A, c, o){
  css(); o = o || {}; var p = proj(c.projectId) || {}, F = CW().facts ? CW().facts(c) : { rows: [], adj: {} }, ph = phoneOf(c), a = apptOf(c), M = sees(c), fin = CW().ourFinal ? CW().ourFinal(c) : null, ours = live(c.estimates).filter(function(e){ return e.side === 'grayco'; }), row = function(k){ return s((F.rows.filter(function(r){ return r[0] === k; })[0] || [])[1]); }, w = [];
  try { w = why(c); } catch (e) {}
  var dl = [['Claim number', esc(s(c.claimNumber) || 'Not known yet')], ['Insurance company', esc(s(c.carrier) || 'Not known yet')], ['TPA', esc(row('TPA'))], ['Loss', esc(row('Loss'))],
    ['Adjuster', esc(F.adj.name || 'Not known yet') + (F.adj.tel ? ' <button type="button" class="cf-l" data-cf-call="adj|' + esc(c.id) + '" data-href="tel:' + esc(F.adj.tel) + '">Call</button>' : '')],
    ['Our final estimate', fin ? esc((M && total(fin) ? money(total(fin)) + ', ' : '') + 'version ' + (s(fin.version) || '1') + (s(c.finalEstAt) ? '' : ', not approved yet')) : ours.length ? 'Not picked yet' : 'None yet'], ['Supplements', esc(row('Supplement') || (live(c.supplements).length ? 'Answered' : 'None'))]].filter(function(r){ return r[1]; });
  return '<section class="cf" data-cf="claim"><div class="cf-c"><h3>' + esc(s(c.insured) || s(p.client) || 'Customer') + '</h3>' + (s(c.address) || s(p.address) ? '<p>' + esc(s(c.address) || s(p.address)) + '</p>' : '')
    + (ph ? '' : '<p class="cf-w">No phone number yet</p>') + w.map(function(t){ return '<p class="cf-w">' + esc(t) + '</p>'; }).join('')
    + '<div class="cf-r">' + (tel(ph) ? '<button type="button" class="cf-b" data-cf-call="home|' + esc(c.id) + '" data-href="tel:' + esc(tel(ph)) + '">Call</button><button type="button" class="cf-b" data-a="cftext" data-v="' + esc(c.id) + '">Text</button>' : '') + (c.phase === 'Closed' ? '' : '<button type="button" class="cf-b" data-a="cfappt" data-v="' + esc(c.id) + '" aria-expanded="' + (FORM === c.id) + '">' + (a ? 'Move appointment' : 'Set appointment') + '</button>')
    + '<button type="button" class="cf-b" data-a="' + (s(c.projectId) ? 'openphotos' : 'cfphotos') + '">Take photos</button></div>'
    + (FORM === c.id ? apptForm(A, c, a) : a ? '<p class="cf-a"><b>Appointment</b> ' + esc([dayTxt(a.date), timeTxt(a.time)].filter(Boolean).join(', ')) + '</p>' : '') + '</div>'
    + '<dl>' + dl.map(function(r){ return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('')
    + '<div><dt>Status</dt><dd>' + statusBox(c) + '</dd></div></dl></section>';
}

/* ══ ACTIONS ═════════════════════════════════════════════════════════════════════════════════════ */
function saveAppt(c, date, time){
  var a = apptOf(c), l = leadOf(c), p = proj(c.projectId), at = iso(), say = [dayTxt(date), timeTxt(time)].filter(Boolean).join(', '), addr = s(c.address) || s((p || {}).address), go;
  var put = function(fn){ if (typeof W._setSchedule !== 'function') return false; W._setSchedule(function(prev){ var nx = fn(arr(prev)); try { if (W._supaUpsert) W._supaUpsert('schedule', nx); } catch (e) {} try { if (W._gcRecIDBput) W._gcRecIDBput('schedule', nx); } catch (e) {} return nx; }); return true; };
  if (a && !a.leadOnly) go = put(function(l0){ return l0.map(function(r){ return r && r.id === a.id ? Object.assign({}, r, { date: date, time: time, updatedAt: at }) : r; }); });
  else if (l && !p && W._gcSendPm && W._gcSendPm.appt) go = W._gcSendPm.appt(l.id, { date: date, time: time, kind: 'site visit' }).then(function(r){ return !!(r && r.appt); });
  else go = put(function(l0){ return l0.concat([{ id: 'SCH_CLM_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), claimId: s(c.id), leadId: s(l && l.id), pid: s(p && p.id), title: '🏠 Site visit — ' + (s(c.insured) || s((p || {}).client) || 'Claim'), date: date, time: time, endTime: '', assignee: myName(), assigneeEmail: myEmail(), vendor: '', type: 'site visit', apptKind: 'site visit', address: addr, phone: phoneOf(c), notes: '', scope: 'job', private: false, internal: false, by: myName(), source: 'claim', addedAt: at }]); });
  return Promise.resolve(go).then(function(ok){
    if (!ok) throw new Error('That did not save. Try again.');
    if (l && (p || (a && !a.leadOnly)) && W._gcLeadsHub && W._gcLeadsHub.patchLead) W._gcLeadsHub.patchLead(l.id, function(x){ x.apptDate = date; x.apptTime = time; x.apptSetAt = s(x.apptSetAt) || at; });
    return reached(G().get(c.id) || c);
  }).then(function(){ return G().note(c.id, 'Appointment ' + (a ? 'moved to ' : 'set: ') + say + '.', { internal: true }); }).then(function(){ return say; });
}
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X) return false;
  X.cfopen = function(A, v){ var q = s(v).split('|'); if (q[0] === 'l') { try { G().close(); } catch (e) {} if (typeof W._setView === 'function') W._setView('leads'); if (W._gcLeadsHub) W.setTimeout(function(){ W._gcLeadsHub.open(q[1]); }, 300); return; } return X.ins4open ? X.ins4open(A, q[1]) : G().open({ claimId: q[1] }); };
  X.cftext = function(A, v){ var c = G().get(v); if (c && W._gcMsgOne && W._gcMsgOne.claimOpen) W._gcMsgOne.claimOpen(c); };
  X.cfphotos = function(A){ if (A.S.easy) return X.ep(A, 'photos'); A.S.tab = 'photos'; return A.render(true); };
  X.cfstatus = function(A, v, t, ev, c){ if (!c) return; var x = stages().filter(function(x){ return x.k === v; })[0]; return (x ? W._gcIns4.moveStage(c.id, v) : G().move(c.id, v)).then(function(){ A.toast('Status: ' + (x ? x.l : v)); A.render(true); }, function(e){ A.fail(e); }); };
  X.cfappt = function(A, v, t, ev, c){ var id = v === 'off' ? '' : s(v) || s(c && c.id); FORM = FORM === id && t && t.getAttribute && t.getAttribute('aria-expanded') ? '' : id; return A.render(true); };   /* only the button that opened it closes it: from the list the form is open already */
  X.cfapptsave = function(A, v){
    var c = G().get(v), g = function(n){ return s((A.root.querySelector('[name="' + n + '"]') || {}).value); }, d = g('cfDate'), t = g('cfTime'); if (!c) return; if (!/^\d{4}-\d\d-\d\d$/.test(d)) { A.S.err = 'Pick the day.'; return A.render(true); }
    return saveAppt(c, d, t).then(function(say){ FORM = ''; A.toast('Appointment: ' + say); A.render(true); }, A.fail);
  };
  return true;
}
if (!wire()) D.addEventListener('DOMContentLoaded', wire);

var CSS = '.cf{background:#fff;border:1px solid var(--line,#e2e5ee);border-radius:10px;margin:0 0 12px;color:#1f2937;font-size:15px}.cf-c{padding:14px 16px;border-bottom:1px solid var(--line,#e2e5ee)}.cf h3{font-size:19px;line-height:1.25;margin:0}.cf p{margin:2px 0 0;color:#475569}.cf p.cf-w{margin:8px 0 0;padding:8px 12px;border-left:4px solid #F2A51A;background:#fff8ea;color:#1f2937;font-weight:600}.cf p.cf-a{margin:10px 0 0;color:#1f2937}'
  + '.cf-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:12px}.gcbb .cf-b{min-height:44px;background:#fff;color:#1f2937;border:1px solid #c9ccd9;border-radius:8px;padding:6px 10px;font:600 14.5px Inter,Arial,sans-serif;cursor:pointer}.gcbb .cf-b:hover{border-color:#8b90a8}.gcbb .cf-b.gold{background:#F2A51A;border-color:#F2A51A}.cf button:focus-visible,.cf-list button:focus-visible{outline:3px solid #2563eb;outline-offset:2px}'
  + '.cf dl{margin:0;padding:8px 16px 12px;display:grid;gap:0}.cf dl>div{display:grid;grid-template-columns:minmax(104px,38%) minmax(0,1fr);gap:10px;align-items:center;min-height:36px;border-top:1px solid #f1f3f8}.cf dl>div:first-child{border-top:0}.cf dt{color:#5B5F75;font-size:14px}.cf dd{margin:0;font-weight:600;overflow-wrap:anywhere}.cf dd select.gcbb-in{width:100%;min-height:40px;margin:4px 0}.gcbb .cf-l{background:none;border:0;color:#166534;font:700 14.5px Inter,Arial,sans-serif;text-decoration:underline;min-height:36px;padding:0 6px;cursor:pointer}'
  + '.td2-si .gcpl-go{margin-left:8px;min-height:32px;background:#fff;color:#1f2937;border:1px solid #c9ccd9;border-radius:8px;padding:4px 12px;font:600 14px Inter,Arial,sans-serif;white-space:nowrap;cursor:pointer}@media(max-width:640px){.td2-si .gcpl-go{min-height:44px}}'
  + '.cf-form{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.cf-form label{font-size:13.5px;color:#5B5F75}.cf-form .gcbb-in{width:100%}'
  + '.cf-list{background:#fff;border:1px solid var(--line,#e2e5ee);border-radius:10px;padding:6px 14px 8px;margin:0 0 14px;color:#1f2937}.cf-list .cf-h{font-size:17px;margin:8px 0 4px}.cf-list .cf-h span{color:#5B5F75;font-weight:400}.cf-list button{display:flex;flex-wrap:wrap;gap:2px 14px;align-items:baseline;width:100%;background:none;border:0;border-top:1px solid #eef0f5;text-align:left;min-height:44px;padding:8px 0;font:15px Inter,Arial,sans-serif;color:#1f2937;cursor:pointer}.cf-list button b{flex:0 1 auto}.cf-list button span{color:#7a4b00}'
  + '@container gcbb (min-width:900px){.gcbb-easy .cf{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.gcbb-easy .cf-c{border-bottom:0;border-right:1px solid var(--line,#e2e5ee)}}';
/* the same words as the Stage box of the list, and the same move */
function stages(){ try { return arr(W._gcIns4.core.STAGES); } catch (e) { return []; } }
function statusBox(c){ var l = stages(), k = l.length ? W._gcIns4.core.stageOf(c) : ''; if (!l.length) { l = arr((W._gcClaimStepsCore || {}).PHASES).map(function(x){ return { k: x, l: x }; }); k = c.phase; } return '<select class="gcbb-in" data-a="cfstatus" data-id="' + esc(c.id) + '" aria-label="Status of the claim">' + l.map(function(x){ return '<option value="' + esc(x.k) + '"' + (x.k === k ? ' selected' : '') + '>' + esc(x.l) + '</option>'; }).join('') + '</select>'; }
function css(){ if (D.getElementById('gc-cf-css')) return; var t = D.createElement('style'); t.id = 'gc-cf-css'; t.textContent = CSS; (D.head || D.documentElement).appendChild(t); }

/* a lead whose claim or itself stands on his list already: the To-Do says it once */
function says(id){ id = s(id); return !!id && lines().some(function(x){ var g = x.go || {}, c = g.claim && G().get(g.claim), l = c && leadOf(c); return s(g.lead) === id || (!!l && s(l.id) === id); }); }
css();
W._gcClaimFacts = { says: says, statusBox: statusBox, on: on, form: function(c){ return FORM === c.id ? apptForm(null, c, apptOf(c)) : ''; }, why: why, lines: lines, listHtml: listHtml, planItems: planItems, panel: panel, reached: reached, sent: sent, wire: wire,
  text: function(){ var o = {}, l = lines(); l.forEach(function(x){ var g = x.go || {}; o[g.claim || g.lead] = s(x.label).replace(/^.*?: (?=(New claim|Appointment|The |Somebody|Drying|Supplement|Ready))/, ''); }); return o; } };
})(window, document);
