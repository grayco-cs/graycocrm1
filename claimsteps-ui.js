/* ============================================================================
   GrayCo CRM — THE STEPS OF A CLAIM, on the page.   /claimsteps-ui.js   (patch CLAIMSTEPS)
   · only for a person an Admin turned them on for (patch CLAIMSWITCH); everybody else sees the claim itself (claimfacts-ui.js);
   · on a claim: the steps on the left (a computer) or folded under the next step (a phone), one next button, at most six tabs and "More";
   · on the Insurance page: "Do these today", one line per claim;
   · for a claim from a program with its own system: the note, written from the finished steps, to copy.
   The rules are in claimsteps-core.js. Every button runs an action the claims app already has; nothing is sent from here. No repeating timers.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcClaimSteps) return;
var K = W._gcClaimStepsCore; if (!K) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function first1(v){ v = s(v); return v ? v.charAt(0).toLowerCase() + v.slice(1) : ''; }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(v); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function G(){ return W._gcClaims; }
function stepsOn(){ var F = W._gcClaimFacts; return !F || F.on(); }   /* patch CLAIMSWITCH */
function live(l){ return arr(l).filter(function(x){ return x && x.deleted !== true; }); }
function iso(){ return new Date().toISOString(); }
function dayKey(v){ var d = v ? new Date(v) : new Date(); return isNaN(d) ? '' : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function md(v){ v = s(v); if (!v) return ''; var d = /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v + 'T12:00:00') : new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (x) {} var u = arr((W._crm || {}).users).filter(function(y){ return e && y && low(y.email) === e; })[0]; return s(u && u.name) || e.split('@')[0] || 'Staff'; }
function proj(id){ id = s(id); return id ? arr((W._crm || {}).projects).filter(function(p){ return p && s(p.id) === id; })[0] || null : null; }
function phaseAt(c, name){ return arr(c.phaseHistory).filter(function(h){ return h && (!name || h.phase === name); }).map(function(h){ return s(h.at); }).sort().pop() || ''; }

/* ══ THE FACTS ═══════════════════════════════════════════════════════════════════════════════════ */
function facts(c){
  var ld = {}; try { ld = W._gcInsAuto.leadOf(c.leadId) || {}; } catch (e) {}   /* patch CLAIMWAY: the first call and the appointment are on its lead */
  var p = proj(c.projectId) || {}, X = G().ext, P2 = G().p2, st = G().settings(), m = G().core.calc(c), docs = live(c.docs), ests = live(c.estimates), ours = ests.filter(function(e){ return e.side === 'grayco'; }), theirs = ests.filter(function(e){ return e.side !== 'grayco'; }), mine = (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) || ours[ours.length - 1];
  var ph = []; try { ph = arr(W._gcPhotos.records()).filter(function(r){ return r && !r.deleted && r.source !== 'ccflag' && s(c.projectId) && s(r.jobId) === s(c.projectId); }); } catch (e) {}
  var req = live(c.photosReq), need = []; try { need = P2.photoStatus(c, ph).missing.map(function(q){ return q.l; }); } catch (e) {}
  var out = arr(X.outboxFor(c.id)), wait = function(k){ return out.some(function(o){ return o.kind === k && o.status === 'approval'; }); }, sent = function(k){ return out.filter(function(o){ return o.kind === k && o.status === 'sent'; }).map(function(o){ return s(o.sentAt || o.updatedAt || o.createdAt); }).sort()[0] || ''; };
  /* signed: the signed copy came back, a person said so, or a signed paper was added by hand; one that was only made or sent out is not */
  var paper = function(kinds){ var l = docs.filter(function(d){ return kinds.indexOf(d.kind) >= 0; }), ok = l.filter(function(d){ return d.signedAt || d.signed || (!d.esign && !d.printed && !d.paper && !d.internal); })[0], open = l.filter(function(d){ return !d.signedAt; }).pop(); return { signed: ok ? s(ok.signedAt || ok.at) || 'yes' : '', made: ok || !open ? null : open }; };
  var a = paper(['workauth', 'aob', 'dtp']), coc = paper(['coc']), wet = false, D1 = null;
  try { wet = !!G().mit.isMit(c) && (/water|mold|flood|sewage|pipe|leak/i.test(s(c.causeOfLoss) + ' ' + s(c.jobType)) || c.scope === 'mitigation' || c.scope === 'both' || live(c.moisture).length > 0); } catch (e) {}
  if (wet) try { D1 = P2.dryingState(c, dayKey()); } catch (e) {}
  var sla = {}; try { P2.slas(c, st).forEach(function(x){ if (!x.done) sla[x.k] = { at: x.due, late: !!x.overdue, left: x.leftMs }; }); } catch (e) {}
  var co = c.closeout || {}, cs = null; try { cs = W._gcInsCloseout.state(c.id); } catch (e) {}   /* the last supplement check comes before the final invoice; a supplement asked for there goes with it and does not hold it up */
  var sup = live(c.supplements).filter(function(x){ return /sent|prepared/i.test(s(x.status)) && s(x.id) !== s((co.supp || {}).suppId); }).pop(), cmp = null; try { cmp = X.latestCompare(c); } catch (e) {}
  var phots = ph.concat(req).map(function(r){ return s(r.at || r.addedAt); }).filter(Boolean).sort();
  return { phase: s(c.phase) || 'New loss', createdAt: s(c.createdAt), insured: s(c.insured) || s(p.client), address: s(c.address) || s(p.address), carrier: s(c.carrier), claimNumber: s(c.claimNumber), phone: s(c.phone) || s(p.phone) || s(p.clientPhone) || s(ld.phone) || s(ld.clientPhone), leadId: ld.id && !p.id ? s(ld.id) : '', projectId: p.id ? s(p.id) : '',
    contactedAt: s(c.contactedAt) || s(ld.contactedAt) || (s(ld.apptDate) ? s(ld.apptSetAt) : ''), onsiteAt: s(c.onsiteAt), jobType: s(c.jobType), photos: ph.length + req.length + docs.filter(function(d){ return d.kind === 'photos'; }).length, photoAt: phots[0] || '', photosMissing: need,
    authSigned: a.signed, authMade: a.made && a.made.id, authMadeOn: a.made && md(a.made.at), cocSigned: coc.signed, cocMade: coc.made && coc.made.id,
    wet: wet, dryStarted: live(c.moisture).length > 0 || live(c.equipment).length > 0, rooms: live(c.rooms).length, equip: live(c.equipment).length, allDry: !!(D1 && D1.allDry), readToday: live(c.moisture).some(function(x){ return s(x.date || dayKey(x.at)).slice(0, 10) === dayKey(); }), dryDone: !!(D1 && D1.complete), dryDoneAt: s((c.drying || {}).completeAt), drySent: !!(c.drying && (c.drying.sentAt || c.drying.preparedAt)),
    ours: ours.length, oursId: mine && mine.id, oursAt: ours.map(function(e){ return s(e.importedAt || e.createdAt || e.at); }).filter(Boolean).sort()[0] || '', theirs: theirs.length, compared: !!cmp, review: !!c.inboxReview, diffText: (c.inboxReview ? s(c.inboxReview.text) : '') || (ours.length && theirs.length && !live(c.supplements).length && W._gcXactCmpUI && W._gcXactCmpUI.leftText ? W._gcXactCmpUI.leftText(c) : ''), closeNeed: W._gcClaimWay && W._gcClaimWay.closeNeeds ? W._gcClaimWay.closeNeeds(c) : '', sentAt: sent('estimate') || phaseAt(c, 'Submitted to carrier'), sentWait: wait('estimate'), adjEmail: s(X.suppAddress(c)),
    suppOpen: !!sup, suppOn: sup ? md(sup.sentAt || sup.updatedAt || sup.at) : '', approvedAt: phaseAt(c, 'Approved'), mitOnly: c.scope === 'mitigation', workDoneAt: s(c.workDoneAt), finalAt: sent('final') || sent('invoice'), finalWait: wait('final') || wait('invoice'), suppCheck: !!cs && !cs.suppDone, depReqAt: s(c.depRequestedAt) || s((co.dep || {}).sentAt) || sent('final'), hasMoney: !!m.hasEstimate || live(c.payments).length > 0,
    owes: { carrier: Math.max(0, num(m.carrierOwes) - num(m.depOutstanding)), owner: num(m.ownerOwes), dep: Math.min(num(m.depOutstanding), num(m.carrierOwes)) }, sla: sla, phaseAt: phaseAt(c), closedAt: phaseAt(c, 'Closed') };
}
function of(c){ var f = facts(c); return Object.assign(K.build(f, c.steps), { f: f }); }
function whoGets(c, ref){ var l = []; try { arr(G().ext.outboxFor(c.id)).forEach(function(o){ if (o && s(o.refId) === s(ref) && o.program === 'email') l.push(s(G()._test.payloadFor(o).claim.emailTo)); }); } catch (e) {} l = l.filter(Boolean); return l.length ? ' It goes to ' + l.join(', ') + '.' : ''; }
/* what waits for this person's OK comes before the next step (the same card the easy screen always had) */
function mine(c){ try { return arr(G().approvals.list(true)).filter(function(g){ return g.claimId === c.id; }); } catch (e) { return []; } }
var WHAT = { note: 'the note', estimate: 'our estimate', doc: 'the document', photos: 'the photos', supplement: 'the supplement', final: 'the completion package', invoice: 'the invoice' };
/* a status mail does not stand in front of the work: it waits in Approvals and is named in a line below the button */
function first(c, r){ var g = mine(c).filter(function(x){ return x.kind !== 'phase'; })[0]; if (!g) return r.cur; var w = s(g.what) || WHAT[g.kind] || 'the update'; return { k: 'approve', l: 'Look over ' + w + ' and send it', hint: 'Nothing is sent until you approve.' + whoGets(c, g.refId), missing: [], btn: { t: 'Approve and send', a: 'apprgo', v: g.refId }, alt: { t: 'Open Approvals', a: 'approvals', v: '' } }; }

/* ══ ON THE CLAIM ════════════════════════════════════════════════════════════════════════════════ */
function dueText(d){ if (!d) return ''; if (d.today) return 'due today'; var a = Math.abs(d.left), h = a / 36e5, t = h < 1 ? Math.max(1, Math.round(a / 6e4)) + ' min' : h < 48 ? Math.round(h) + (Math.round(h) === 1 ? ' hour' : ' hours') : Math.round(h / 24) + ' days'; return d.late ? t + ' late' : 'due in ' + t; }
function btn(b, cls){ return b ? '<button type="button" class="' + cls + '" data-a="' + esc(b.a) + '" data-v="' + esc(b.v) + '">' + esc(b.t) + '</button>' : ''; }
function nextCard(c, r){
  var n = first(c, r); if (!n) return '<div class="cst-next ok" data-next="done"><b>This claim is closed</b><p>Nothing is left to do.</p></div>';
  var own = n === r.cur, i = own ? r.steps.indexOf(n) + 1 : 0, d = own ? dueText(n.due) : '';
  return '<div class="cst-next' + (own && n.due && n.due.late ? ' late' : '') + '" data-next="' + esc(n.k) + '"><span class="cst-l">' + (own ? 'Next: step ' + i + ' of ' + r.steps.length : 'Before the next step') + (d ? '<i>' + esc(d) + '</i>' : '') + '</span><b>' + esc(n.t || n.l) + '</b>' + (n.hint ? '<p>' + esc(n.hint) + (n.tel ? ' <button type="button" class="cst-tel" data-cf-call="home|' + esc(c.id) + '" data-href="tel:' + esc(n.tel.replace(/[^\d+]/g, '')) + '">Call now</button>' : '') + '</p>' : '') +
    (n.missing && n.missing.length ? '<ul>' + n.missing.slice(0, 6).map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + (n.missing.length > 6 ? '<li>and ' + (n.missing.length - 6) + ' more</li>' : '') + '</ul>' : '') + btn(n.btn, 'cst-go') + btn(n.alt, 'cst-alt') + (W._gcClaimFacts && W._gcClaimFacts.form ? W._gcClaimFacts.form(c) : '') +
    (own && (n.btn || {}).a !== 'approvals' && (i = mine(c).length) ? '<p class="cst-w">' + (i === 1 ? '1 status mail waits' : i + ' status mails wait') + ' for your OK. <a href="#" role="button" data-a="approvals" data-v="">Open Approvals</a></p>' : '') +
    (r.waiting.length && own ? '<p class="cst-w">Waiting for others: ' + esc(r.waiting.map(function(o){ return first1(o.missing[0] || o.l); }).join('; ')) + '</p>' : '') + '</div>';
}
var ST = { done: 'Done', skip: 'Skipped', none: 'Not needed', open: 'To do' };
function row(A, c, o, i){
  var on = A.S.cstOpen === o.k, sub = o.state === 'done' ? (o.at && o.at !== 'yes' ? md(o.at) : 'Done') : o.state === 'skip' || o.state === 'none' ? ST[o.state] : o.wait ? 'Waiting' : o.now ? 'Now' : '';
  return '<li class="cst-s ' + o.state + (o.now ? ' now' : '') + '" data-step="' + o.k + '"><button type="button" data-a="cstopen" data-v="' + o.k + '" aria-expanded="' + on + '"><em aria-hidden="true">' + (o.state === 'done' ? '✓' : o.state === 'skip' || o.state === 'none' ? '–' : i + 1) + '</em><span>' + esc(o.state === 'open' ? o.t || o.l : o.l) + '</span><small>' + esc(sub) + '</small></button>' + (on ? detail(A, c, o) : '') + '</li>';
}
function detail(A, c, o){
  var h = '<div class="cst-d">';
  if (o.state === 'open') {
    h += (o.missing.length ? '<p>Missing: ' + esc(o.missing.map(first1).join(', ')) + '</p>' : '') + (o.now ? '' : (o.hint ? '<p>' + esc(o.hint) + '</p>' : '') + btn(o.btn, 'cst-alt'));
    if (o.k !== 'closed') h += '<button type="button" class="cst-alt" data-a="cstmark" data-v="' + o.k + '|done">It is done already</button><details class="cst-sk"' + (A.S.cstWhy === o.k ? ' open' : '') + '><summary>Skip this step</summary><label>Why?<input class="gcbb-in" data-draft="cst-' + esc(c.id) + '-' + o.k + '" placeholder="Not needed on this claim"></label><button type="button" class="cst-alt" data-a="cstmark" data-v="' + o.k + '|skip">Skip it</button></details>';
  } else h += '<p>' + esc([o.why, o.by ? 'by ' + o.by : ''].filter(Boolean).join(', ')) + '</p>' + (o.k === 'closed' ? '' : '<button type="button" class="cst-alt" data-a="cstmark" data-v="' + o.k + '|open">Work on this again</button>');
  return h + '</div>';
}
function listHtml(A, c, r){ return '<ol class="cst-list">' + r.steps.map(function(o, i){ return row(A, c, o, i); }).join('') + '</ol>'; }
/* a program with its own system: the note writes itself from the finished steps; a person copies it over and says so */
function program(c){ var p = s(c.program); return /^(none|no\b|direct|—|-)|^$/i.test(p) ? '' : p; }
function jobMail(c){ var a = s(((c.links || {}).dash || {}).email); return /^[^@\s,;]+@[^@\s,;]+$/.test(a) && mailOn() ? a : ''; }
function mailOn(){ try { return !!G().settings().programs.email.on; } catch (e) { return false; } }   /* e-mail to carriers and programs is switched off: only copying is offered */   /* the program's own address for this job (Sync page); nothing else is offered */
function noteHtml(A, c, r){
  var p = program(c); if (!p) return ''; var since = s((c.steps || {}).notedAt), t = K.note(r.f, r, since, md, !stepsOn());
  return '<div class="cst-note" data-cstnote><b>Note for ' + esc(p) + '</b>' + (t ? '<pre>' + esc(t) + '</pre><div class="cst-b"><button type="button" class="cst-alt" data-a="cstcopy">Copy the note</button>' + (jobMail(c) ? '<button type="button" class="cst-alt" data-a="cstmail">Put it in Approvals for ' + esc(jobMail(c)) + '</button>' : '') + '</div>' : '<p>Nothing new since ' + esc(md(since) || 'the start') + '.</p>' + (s((c.steps || {}).noteText) ? '<div class="cst-b"><button type="button" class="cst-alt" data-a="cstcopy" data-v="last">Copy the last note again</button></div>' : '')) + '</div>';
}
/* the claim page puts these where the ten status buttons and the seventeen tabs were */
var MAIN = [['cc', 'Overview'], ['mail', 'E-mail'], ['xa4', 'Estimates'], ['gallery', 'Photos'], ['docs', 'Papers'], ['mn4', 'Money']], MIT = [['cc', 'Overview'], ['drying', 'Drying'], ['rooms', 'Rooms'], ['gallery', 'Photos'], ['docs', 'Papers'], ['mail', 'E-mail']];
function plain(t){ return s(t).replace(/^[^\w(]+\s*/, ''); }
function tabs(A, list){
  var by = {}, six = [], rest; arr(list).forEach(function(t){ by[t[0]] = t; }); (A.opts.mode === 'mitigation' ? MIT : MAIN).forEach(function(t){ if (by[t[0]]) six.push(t); }); if (six.length < 3) return '';
  rest = arr(list).filter(function(t){ return !six.some(function(x){ return x[0] === t[0]; }); }); var cur = rest.filter(function(t){ return t[0] === A.S.tab; })[0], b = function(t, l){ return '<button type="button" role="tab" class="gcbb-tab' + (A.S.tab === t[0] ? ' on' : '') + '" data-a="tab" data-v="' + esc(t[0]) + '" aria-selected="' + (A.S.tab === t[0]) + '">' + esc(l) + '</button>'; };
  return '<div class="gcbb-tabs cst-tabs" role="tablist">' + six.map(function(t){ return b(t, t[1]); }).join('') + '<button type="button" class="gcbb-tab' + (cur ? ' on' : '') + '" data-a="cstmore" aria-expanded="' + !!A.S.cstMore + '">' + (cur ? esc(plain(cur[1])) + ' ▾' : 'More ▾') + '</button></div>' + (A.S.cstMore ? '<div class="cst-more">' + rest.map(function(t){ return b(t, plain(t[1])); }).join('') + '</div>' : '');
}
function wide(A){ try { return A.root.clientWidth >= 900; } catch (e) { return true; } }
function later(f){ return Promise.resolve().then(f); }
function stepsBox(A, c, r, open, extra){ return '<details class="cst-all"' + (open ? ' open' : '') + '><summary data-a="cstall">' + r.done + ' of ' + r.total + ' steps done</summary>' + listHtml(A, c, r) + (extra || '') + '</details>'; }
/* without steps: the claim itself on the left, the same tabs */
function wrapPlain(A, c, list, body){
  css(); var t = tabs(A, list), r, n = 0; if (!t) return ''; try { r = of(c); n = mine(c).length; } catch (e) { return ''; } later(function(){ run(c, r); });
  return '<div class="cst"><aside class="cst-left" aria-label="The claim">' + W._gcClaimFacts.panel(A, c) + (n ? '<div class="cst-note"><p>' + (n === 1 ? '1 paper waits' : n + ' papers wait') + ' for the OK. <a href="#" role="button" data-a="approvals" data-v="">Open Approvals</a></p></div>' : '') + noteHtml(A, c, r) + '</aside><section class="cst-right">' + t + body + '</section></div>';
}
function wrap(A, c, list, body, phases){
  if (!stepsOn()) return wrapPlain(A, c, list, body);
  css(); var r, t; try { r = of(c); t = tabs(A, list); } catch (e) { try { console.warn('[GC] claim steps', e); } catch (x) {} return ''; } if (!t) return '';
  later(function(){ run(c, r); });
  return '<div class="cst"><aside class="cst-left" aria-label="Steps of this claim">' + nextCard(c, r) + stepsBox(A, c, r, A.S.cstAll == null ? wide(A) : A.S.cstAll, '<details class="cst-hand"><summary>Change the status by hand</summary>' + (W._gcClaimFacts && W._gcClaimFacts.statusBox ? W._gcClaimFacts.statusBox(c) : phases) + '</details>') + noteHtml(A, c, r) + '</aside><section class="cst-right">' + t + body + '</section></div>';
}
function easy(A, c){
  if (!stepsOn()) { try { var r0 = of(c); later(function(){ run(c, r0); }); } catch (e) {} return { next: W._gcClaimFacts.panel(A, c), strip: '' }; }
  css(); var r; try { r = of(c); } catch (e) { return null; } later(function(){ run(c, r); }); return { next: nextCard(c, r), strip: stepsBox(A, c, r, !!A.S.cstAll) }; }

/* the status follows newer proof, forward only, once per claim and status */
var RAN = {};
/* the status the proof says, when it is ahead of the saved one ('' = the saved one stands). The list, the board and the claim all ask this, so
   they never say two different things; it is saved when the claim is opened or worked on, never by looking at the list. A status a person picked
   stands until there is newer proof. Asked many times while a list is drawn: kept for a moment. */
function ahead(c, f){ return K.follow(Object.assign({}, f, { phaseAt: [s(f.phaseAt), s((c.ins4 || {}).stageAt)].sort().pop() })); }
var KEPT = {}, ASKING = false;
function shown(c){
  if (!c || c.auto || c.deleted || ASKING || K.PHASES.indexOf(s(c.phase)) < 0 || K.PHASES.indexOf(s(c.phase)) >= K.PHASES.indexOf('Submitted to carrier')) return '';
  var k = [c.phase, c.updatedAt, (c.ins4 || {}).stageAt, arr(c.phaseHistory).length, arr(c.estimates).length].join('|'), h = KEPT[c.id]; if (h && h.k === k && Date.now() - h.at < 5000 && Date.now() >= h.at) return h.v;
  var v = ''; ASKING = true; try { v = ahead(c, facts(c)); } catch (e) {} ASKING = false; KEPT[c.id] = { k: k, at: Date.now(), v: v }; return v;
}
function run(c, r){ if (c.auto || c.deleted) return; var to = ahead(c, r.f); if (!to || RAN[c.id + to]) return; RAN[c.id + to] = 1; G().move(c.id, to).catch(function(){}); }

/* ══ DO THESE TODAY ══════════════════════════════════════════════════════════════════════════════ */
function today(claims){
  return arr(claims).filter(function(c){ return c && !c.auto && !c.deleted && c.phase !== 'Closed'; }).map(function(c){ var r; try { r = of(c); } catch (e) { return null; } var n = first(c, r); if (!n || (n.wait && !(n.due && n.due.late))) return null; return { c: c, n: n, late: !!(n.due && n.due.late), p: n.due && n.due.late ? 0 : n.k === 'approve' ? 1 : n.due ? 2 : 3 }; }).filter(Boolean).sort(function(a, b){ return a.p - b.p || (a.late ? num(a.n.due.left) - num(b.n.due.left) : 0) || (s(a.c.createdAt) < s(b.c.createdAt) ? -1 : 1); });
}
function todayHtml(A){
  if (!stepsOn()) return W._gcClaimFacts.listHtml();
  css(); var l = today(G().visible()), show = A.S.cstToday ? l : l.slice(0, 6); if (!l.length) return '';
  return '<section class="cst-today" data-cst="today"><h3>Do these today <span>' + l.length + '</span></h3>' + show.map(function(x){ var d = dueText(x.n.due); return '<div class="cst-t' + (x.late ? ' late' : '') + '" data-claimrow="' + esc(x.c.id) + '"><button type="button" class="cst-tn" data-a="ins4open" data-v="' + esc(x.c.id) + '"><b>' + esc(G().ext.claimTitle(x.c)) + '</b><span>' + esc(x.n.t || x.n.l) + (x.n.missing && x.n.missing[0] ? ': ' + esc(first1(x.n.missing[0])) : '') + '</span></button>' + (d ? '<i>' + esc(d) + '</i>' : '<i></i>') + '<button type="button" class="cst-alt" data-a="cstrow" data-v="' + esc(x.c.id) + '">' + esc(x.n.btn.t) + '</button></div>'; }).join('') +
    (l.length > show.length ? '<button type="button" class="cst-alt" data-a="csttoday">Show all ' + l.length + '</button>' : '') + '</section>';
}

/* ══ ACTIONS ═════════════════════════════════════════════════════════════════════════════════════ */
var GO = { form: ['overview', ''], type: ['rooms', 'type'], photos: ['photos', 'photos'], rooms: ['rooms', 'rooms'], drying: ['drying', 'drying'], papers: ['papers', 'papers'], est: ['xa4', 'upload'], people: ['ct4', ''], money: ['mn4', 'money'], closeout: ['closeout', ''] };
function wire(){
  var X = G() && G().ext && G().ext.EXT_ACT; if (!X || X.csgo) return !!X;
  var done = function(A, pr, msg){ return pr.then(function(){ if (msg) A.toast(msg); A.render(true); }, A.fail); };
  X.csappt = function(A, v){ try { G().close(); } catch (e) {} if (typeof W._gcOpenLead === 'function') W._gcOpenLead(v); };   /* patch CLAIMWAY */
  X.csgo = function(A, v){
    var g = GO[v]; if (!g) return; if (A.S.easy && g[1]) return X.ep(A, g[1]);
    A.S.easy = false; A.S.ep = ''; A.S.screen = 'claim'; A.S.tab = g[0]; A.S.cstMore = false; A.render(true);
    var t = A.root.querySelector('.cst-right'); if (t && !wide(A)) try { t.scrollIntoView({ block: 'start' }); } catch (e) {}
  };
  X.csphase = function(A, v, t, ev, c){ return done(A, G().move(c.id, v), 'Status: ' + v); };
  X.csdone = function(A, v, t, ev, c){ return done(A, G().update(c.id, function(x){ x.workDoneAt = iso(); }).then(function(){ return G().note(c.id, 'The work is finished.', { internal: true }); }), 'The work is finished'); };
  X.cssend = function(A, v, t, ev, c){
    var e = live(c.estimates).filter(function(y){ return y.id === v; })[0]; if (!e) return;
    var m = G().ext.enqueue(c, 'estimate', e.id, s(e.label || 'Our estimate') + ' (v' + (e.version || 1) + ')', null, { manual: true, selfApprove: true, what: 'GrayCo estimate' });
    if (!m.length) { A.S.err = 'It could not be prepared: e-mail to the insurance company is off in Settings, or this file is already waiting or sent.'; return A.render(true); }
    A.toast('It waits for the OK in Approvals'); return A.render(true);
  };
  X.cstopen = function(A, v){ A.S.cstOpen = A.S.cstOpen === v ? '' : v; A.S.cstWhy = ''; return A.render(true); };
  X.cstall = function(A, v, t){ var d = t && t.parentNode; A.S.cstAll = !(d && d.open); };   /* the browser opens or folds it itself; this only keeps it that way */
  X.cstmore = function(A){ A.S.cstMore = !A.S.cstMore; return A.render(true); };
  X.csttoday = function(A){ A.S.cstToday = true; return A.render(true); };
  /* from the list: the claim opens at the place of the button. One that changes or sends something is pressed on the claim itself, where one sees it */
  X.cstrow = function(A, v){ var c = G().get(v), n; if (!c) return; n = first(c, of(c)); A.S.screen = 'claim'; A.S.claimId = v; A.S.tab = 'cc'; A.S.ep = ''; A.S.cstMore = false; try { A.root.scrollTop = 0; } catch (e) {} A.render(true); if (n && /^(csgo|cmpopen|approvals|cfappt)$/.test(n.btn.a) && X[n.btn.a]) return X[n.btn.a](A, n.btn.v, null, null, c); };
  X.cstmark = function(A, v, t, ev, c){
    var q = s(v).split('|'), k = q[0], st = q[1], key = 'cst-' + c.id + '-' + k, why = ''; if (K.KEYS.indexOf(k) < 0 || k === 'closed') return;
    if (st === 'skip') { why = s((A.S.drafts || {})[key]); if (why.length < 3) { A.S.cstWhy = k; A.S.err = 'Write in a few words why this step is skipped.'; return A.render(true); } delete A.S.drafts[key]; }
    var l = K.STEPS.filter(function(x){ return x.k === k; })[0].l; A.S.cstOpen = ''; A.S.cstWhy = '';
    return done(A, G().update(c.id, function(x){ x.steps = Object.assign({}, x.steps || {}); x.steps[k] = { state: st, why: why, by: me(), at: iso() }; }).then(function(){ return G().note(c.id, 'Step “' + l + '”: ' + (st === 'done' ? 'marked done.' : st === 'skip' ? 'skipped. ' + why : 'opened again.'), { internal: true }); }), st === 'open' ? 'Opened again' : st === 'skip' ? 'Skipped' : 'Done');
  };
  X.cstcopy = function(A, v, t, ev, c){
    var r = of(c), last = v === 'last', x = last ? s((c.steps || {}).noteText) : K.note(r.f, r, s((c.steps || {}).notedAt), md, !stepsOn()), cb = W.navigator.clipboard; if (!x) return;
    /* copied = noted; nobody presses "posted" (patch CLAIMSWITCH). The words stay on the claim, to copy again */
    return (cb && cb.writeText ? cb.writeText(x) : Promise.reject(new Error('no clipboard'))).then(function(){ A.toast('Copied. Paste it in ' + program(c) + '.', 5000); if (!last) return X.cstposted(A, 'copy', t, ev, c, x); }, function(){ var p = A.root.querySelector('[data-cstnote] pre'); if (p) { var g = D.createRange(), z = W.getSelection(); g.selectNodeContents(p); z.removeAllRanges(); z.addRange(g); } A.toast('The note is marked: copy it.', 5000); });
  };
  X.cstmail = function(A, v, t, ev, c){   /* only into Approvals: nothing leaves before somebody approves it there, where the address is shown */
    var r = of(c), x = K.note(r.f, r, s((c.steps || {}).notedAt), md, !stepsOn()), to = jobMail(c); if (!x || !to) return;
    if (!G().ext.enqueue(c, 'note', 'PN' + Date.now().toString(36), x, null, { manual: true, only: ['email'], what: 'note for ' + program(c), item: { to: to, what: 'the note for ' + program(c) } }).length) { A.S.err = 'It could not be prepared: e-mail is off in Settings. Copy the note instead.'; return A.render(true); }
    return X.cstposted(A, 'mail', t, ev, c);
  };
  /* the material of one estimate, to print or save as PDF: no prices, net quantities */
  X.cstmats = function(A, v, t, ev, c){
    var e = live(c.estimates).filter(function(y){ return y.id === v; })[0], l = K.materials(e && e.lines), cat = '', p = proj(c.projectId) || {}; if (!l.length) { A.toast('No material lines in this estimate.', 4000); return; }
    var h = '<!doctype html><html><head><meta charset="utf-8"><title>Materials list</title><style>body{font:13px Arial,sans-serif;color:#1e293b;margin:28px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;border-bottom:2px solid #F2A51A;padding-bottom:3px}table{width:100%;border-collapse:collapse}td,th{padding:5px 6px;border-bottom:1px solid #e5e5ee;text-align:left}.q{text-align:right;white-space:nowrap}.m{color:#555}</style></head><body>' + (W._gcDocHeader ? W._gcDocHeader({}) : '') + '<h1>Materials list</h1><div class="m">' + esc([s(p.name) || s(c.insured), s(c.address) || s(p.address)].filter(Boolean).join(' · ')) + '</div>';
    l.forEach(function(x){ if (x.cat !== cat) { h += (cat ? '</table>' : '') + '<h2>' + esc(x.cat) + '</h2><table><tr><th>Item</th><th>Rooms</th><th class="q">Quantity</th></tr>'; cat = x.cat; } h += '<tr><td>' + esc(x.desc) + ' <span class="m">' + esc(x.code) + '</span></td><td>' + esc(x.rooms.join(', ')) + '</td><td class="q">' + esc(x.qty) + ' ' + esc(x.unit) + '</td></tr>'; });
    h += '</table><p class="m">Quantities as in the insurance estimate, version ' + esc(e.version) + '. Waste is not added. Check them before ordering.</p></body></html>';
    var w = W.open('', '_blank'); if (!w) { A.S.err = 'The browser blocked the new window. Allow it for this page and tap again.'; return A.render(true); }
    w.document.write(W._gcBrandPrintHtml ? W._gcBrandPrintHtml(h) : h); w.document.close(); W.setTimeout(function(){ try { w.focus(); w.print(); } catch (x) {} }, 400);
  };
  X.cstposted = function(A, v, t, ev, c, text){ return done(A, G().update(c.id, function(x){ x.steps = Object.assign({}, x.steps || {}, { notedAt: iso(), notedBy: me(), noteText: s(text) }); }).then(function(){ return G().note(c.id, (v === 'mail' ? 'Note for ' + program(c) + ' is in Approvals, for ' + jobMail(c) + '.' : 'Note for ' + program(c) + ' copied.'), { internal: true }); }), v === 'mail' ? 'In Approvals. Nothing is sent until it is approved.' : ''); };
  return true;
}
if (!wire()) D.addEventListener('DOMContentLoaded', wire);

var CSS = '@media (max-width:700px){.gcbb .gcbb-bar:has(+.cst) .gcbb-cmpbtn{display:none}}.cst .ins4-sec[data-ins4="next"]{display:none}.gcbb .gcbb-bar:has(+.cst) .gcbb-cmpbtn{background:#fff;color:var(--ink);border:1px solid #c9ccd9}.cst{display:block}.cst-left,.cst-right{min-width:0}' +
  '@container gcbb (min-width:900px){.cst{display:grid;grid-template-columns:300px minmax(0,1fr);gap:18px;align-items:start}}' +
  '.cst-next{background:#fff;border:1px solid var(--line);border-left:5px solid var(--gold);border-radius:10px;padding:14px 16px;margin:0 0 12px;display:flex;flex-direction:column;gap:6px;color:var(--ink)}.cst-next.late{border-left-color:var(--bad)}.cst-next.ok{border-left-color:var(--ok)}' +
  '.cst-next>b{font-size:20px;line-height:1.2}.cst-next p{margin:0;font-size:14.5px;color:#475569}.cst-next p a{font-weight:700;color:var(--info);white-space:nowrap}.gcbb .cst-tel{background:none;border:0;padding:0 4px;min-height:36px;font:700 14.5px Inter,Arial,sans-serif;color:#166534;text-decoration:underline;cursor:pointer}.cst-next ul{margin:2px 0 4px;padding-left:18px;font-size:14.5px}.cst-l{font-size:13px;color:var(--muted);display:flex;justify-content:space-between;gap:8px}.cst-l i,.cst-t i{font-style:normal;font-weight:700;color:var(--warn)}.cst-next.late .cst-l i,.cst-t.late i{color:var(--bad)}.cst-w{border-top:1px solid var(--line);padding-top:8px}' +
  '.gcbb .cst-go{background:var(--gold);color:#1e293b;border:0;border-radius:8px;min-height:48px;padding:10px 16px;font-weight:700;font-size:16px;width:100%;margin-top:4px}.gcbb .cst-go:hover{filter:brightness(.96)}.gcbb .cst-alt{background:#fff;color:var(--ink);border:1px solid #c9ccd9;border-radius:8px;min-height:44px;padding:8px 14px;font-weight:600;font-size:14.5px}.gcbb .cst-alt:hover{border-color:#8b90a8}.cst button:focus-visible,.cst summary:focus-visible,.cst-today button:focus-visible{outline:3px solid #2563eb;outline-offset:2px}' +
  '.cst-all{background:#fff;border:1px solid var(--line);border-radius:10px;margin:0 0 12px;color:var(--ink)}.cst-all>summary{padding:12px 14px;font-weight:700;cursor:pointer;min-height:44px}.cst-list{list-style:none;margin:0;padding:0 6px 6px}.cst-s>button{width:100%;display:grid;grid-template-columns:26px 1fr auto;gap:10px;align-items:center;background:none;border:0;border-radius:8px;min-height:44px;padding:4px 8px;text-align:left;font-size:15px}.cst-s>button:hover{background:#f4f5f9}' +
  '.cst-s em{font-style:normal;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;border:1.5px solid #b9bdcc;color:#5B5F75}.cst-s.done em{background:var(--ok);border-color:var(--ok);color:#fff}.cst-s.now em{background:var(--gold);border-color:var(--gold);color:#1e293b}.cst-s.now span{font-weight:700}.cst-s small{font-size:13px;color:var(--muted)}.cst-s.none span,.cst-s.skip span{color:#5B5F75}' +
  '.cst-d{padding:4px 8px 12px 44px;display:flex;flex-direction:column;gap:8px;font-size:14.5px}.cst-d p{margin:0}.cst-sk summary{cursor:pointer;min-height:36px;padding-top:8px;color:var(--muted)}.cst-sk label{display:block;margin-bottom:8px}.cst-hand{border-top:1px solid var(--line)}.cst-hand>summary{padding:12px 14px;cursor:pointer;font-size:14px;color:var(--muted)}.cst-hand .gcbb-steps{display:flex;flex-direction:column;align-items:stretch;padding:0 10px 10px;margin:0;overflow:visible}' +
  '.cst-note{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 12px;font-size:14.5px;color:var(--ink)}.cst-note pre{white-space:pre-wrap;font:inherit;background:#f4f5f9;border-radius:8px;padding:10px;margin:8px 0}.cst-note p{margin:6px 0 0}.cst-b{display:flex;gap:8px;flex-wrap:wrap}.gcbb .cst-tabs{flex-wrap:wrap}.cst-more{display:flex;flex-wrap:wrap;gap:6px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px;margin:0 0 12px}' +
  '.cst-today{background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 14px 12px;margin:0 0 14px;color:var(--ink)}.cst-today h3{font-size:18px;margin:8px 0 4px}.cst-today h3 span{color:var(--muted);font-weight:400}.cst-t{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center;border-top:1px solid var(--line);padding:8px 0}.cst-t i{font-size:13.5px}.cst-tn{background:none;border:0;text-align:left;padding:4px 0;min-height:44px;display:flex;flex-direction:column;min-width:0}.cst-tn b{font-size:16px}.cst-tn span{color:#475569;font-size:14.5px}.cst-t .cst-alt{min-width:220px}' +
  '@container gcbb (max-width:640px){.cst-t{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}.cst-t .cst-alt{grid-column:1/-1;width:100%}}';
function css(){ if (D.getElementById('gc-cst-css')) return; var t = D.createElement('style'); t.id = 'gc-cst-css'; t.textContent = CSS; (D.head || D.documentElement).appendChild(t); }

W._gcClaimSteps = { shown: shown, of: of, facts: facts, wrap: wrap, tabs: tabs, easy: easy, today: today, todayHtml: todayHtml, wire: wire };
})(window, document);
