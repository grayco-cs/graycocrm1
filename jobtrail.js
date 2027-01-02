/* ============================================================================
   GrayCo — THE JOB'S PAPER TRAIL, THE EXPENSES CHECK AND "CLOSE OUT JOB" (patch JOBTRAIL, owner 12/28)   /jobtrail.js
   The rule is /jobtrail-core.js (the server has the same file). Here is what people see and tap:
   1. The line at the top of the job (computer and phone; the office, Admins and the job's own PM): Lead · Estimate · Signed · Change orders ·
      Invoices · Paid · Expenses, each with a check or "missing", who and when; a tap opens the paper, or the fix.
   2. No estimate on the job: the CRM looks. A sure one is put on the job (by the page of the person whose own save made the job active or saved
      the estimate, and by the server every 15 minutes; looking at a job never writes anything), with Undo. A likely one is asked: Yes / No.
      None: Make one · Add a PDF · Ask the PM (one To-Do, no text).
   3. "Close out job": one screen: expenses, missing papers, close-out documents (send in portal / download / skip), Finish. Every other way to
      finish a job comes here. What is done is kept on the job, so it goes on where it stopped.
   4. "Jobs with papers missing" on the Missing job data board and the office / PM home.
   By role, never by name. No timers that reach the cloud, no pop-ups, no text or e-mail to anybody. */
(function(){
'use strict';
var W = window, D = document, J = W._gcJobTrailCore, PR = W._gcPayReviewCore;
if (W._gcJobTrail || !J || !PR) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return (n < 0 ? '-$' : '$') + Math.abs(+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC JOBTRAIL]', e && e.message || e); } catch (x) {} }
function now(){ return new Date().toISOString(); }
function C(){ return W._crm || {}; }
function ls(k, v){ try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
function phone(){ return W.innerWidth < 820; }
function PC(){ return W._gcPmCloseout || {}; }
function me(){ try { return PC().me(); } catch (e) { return {}; } }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || null; }
function toast(t, bad){ var el = D.getElementById('gc-jt-toast'); if (!el) { el = D.createElement('div'); el.id = 'gc-jt-toast'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'status'); D.body.appendChild(el); } css(); el.className = bad ? 'bad' : ''; el.textContent = t; el.style.display = 'block'; clearTimeout(el.__t); el.__t = later(function(){ el.style.display = 'none'; }, 5000); }

/* ── the lists of this page, looked through once per change ── */
var IX = null, KEYS = null;
function leads(){ try { var l = typeof W._gcLaLeads === 'function' ? arr(W._gcLaLeads()) : []; if (l.length) return W._gcLaLeads(); } catch (e) {} return C().leads; }
function ests(){ var a = W._gcEstimatesState, b = C().estimates; return Array.isArray(a) && (a.length || !Array.isArray(b)) ? a : b; }
function reqs(){ try { return W._gcAuto5 && W._gcAuto5.requests ? W._gcAuto5.requests() : []; } catch (e) { return []; } }
function poList(){ return arr(ls('gc_supplier_pos')); }
function both(a, b){ var m = {}, o = []; arr(a).concat(arr(b)).forEach(function(x){ var k = s(x.id); if (k && m[k] !== undefined) { if (s(x.updatedAt) > s(o[m[k]].updatedAt)) o[m[k]] = x; return; } if (k) m[k] = o.length; o.push(x); }); return o; }
function idx(){
  var c = C(), q = reqs(), k = [c.projects, leads(), ests(), c.projectDocs, W._gcProjectDocs, c.invoices, c.invs, c.cos, c.changeOrders, c.expenses, q.length + ':' + q.filter(function(r){ return r.status === 'signed'; }).length + ':' + BUMP];
  if (IX && KEYS && k.every(function(x, i){ return x === KEYS[i]; })) return IX;
  KEYS = k; IX = J.index({ projects: c.projects, leads: k[1], estimates: k[2], docs: both(c.projectDocs, W._gcProjectDocs), reqs: q, invoices: both(c.invoices, c.invs), cos: both(c.cos, c.changeOrders), expenses: c.expenses, users: c.users, pos: poList() }); MISS = null; return IX;
}
var BUMP = 0, MISS = null;
/* the shared lists came in at least once: before that "nothing there" is not an answer */
function ready(){ if ('__gcPulledOkAt' in W && !W.__gcPulledOkAt) return false; return Array.isArray(C().projects) && C().projects.length > 0 && Array.isArray(ests()); }
function hold(p, o){ if (!ready()) return null; return J.hold(p, idx(), o); }
function canSee(p){ return !!p && !vas() && J.canSee(me(), p, PR); }   /* never while an Admin looks through somebody else's eyes */
function save(pid, patch){ try { PC()._save(pid, patch); } catch (e) { warn(e); } BUMP++; paid(); later(function(){ try { if (W._gcCommGate) W._gcCommGate.touch(pid); } catch (e) {} }, 60); }
function paid(){ later(function(){ try { if (PC().paidRule) PC().paidRule(); } catch (e) {} }, 600); }   /* paid already and now the papers are there: Completed */
function openOn(pid){ return CO.pid === s(pid) && !!D.getElementById('gc-jt-co'); }

/* ── who and when, short ── */
function dt(v){ var t = J.day(v); return t.replace(/, \d{4}$/, function(y){ return y.slice(2) === String(new Date().getFullYear()) ? '' : y; }); }
function whoAt(i){ var w = s(i.who).split(',')[0].slice(0, 22), d = dt(i.at); return [w, d].filter(Boolean).join(' · '); }

/* ═════ 1 · the line ═════ */
function lineHtml(p){
  var X = idx(), t = J.trail(p, X), h = J.hold(p, X), m = me(), pid = s(p.id), over = J.isDone(p.status), live = J.isLive(p);
  var chips = t.items.map(function(i){
    var st = i.ok ? 'ok' : i.na || !i.need && !i.ok ? 'na' : 'miss', sub = i.ok ? (i.direct ? i.text : i.k === 'expenses' && i.after ? i.after + ' added after the check' : whoAt(i) || i.text) : i.na ? 'not needed' : i.k === 'paid' ? i.text : i.k === 'expenses' ? 'not checked' : 'missing';
    return '<button type="button" class="c ' + st + '" data-trl="chip" data-k="' + i.k + '" data-pid="' + esc(pid) + '" title="' + esc(i.text + (whoAt(i) ? ' · ' + whoAt(i) : '')) + '"><b>' + (i.ok ? '<i>✓</i> ' : st === 'miss' ? '<i>!</i> ' : '') + esc(i.l) + '</b><small>' + esc(sub) + '</small></button>'; }).join('');
  var btn = (live && !over) || (over && commWants(p)) ? '<button type="button" class="go" data-trl="co" data-pid="' + esc(pid) + '">' + (started(p) ? 'Go on with the close-out' : 'Close out job') + '</button>' : '';
  var ti = tin(p), note = ti && !over ? '<div class="n" data-trl-turned="1">Turned in by ' + esc(ti.by) + ' ' + esc(dt(ti.at)) + '. It is Completed by itself once it is paid.</div>' : '';
  if (h.paidLabel && !over) note += '<div class="n w" data-trl-paid="1">' + esc(h.paidLabel) + '</div>';
  if (h.waived && p.trailWaive) note += '<div class="n">' + esc(p.trailWaive.by) + ' went on without: ' + esc(arr2(p.trailWaive.missing).join(', ')) + ' (' + esc(p.trailWaive.reason) + ')</div>';
  if (p.trailLinked && p.trailLinked.est && !p.trailLinked.ok && t.items.some(function(i){ return i.k === 'estimate' && i.open === s(p.trailLinked.est); })) note += '<div class="n" data-trl-linked="1">The CRM put this estimate on the job (' + esc(p.trailLinked.how) + '). <button type="button" class="tx" data-trl="unlink" data-pid="' + esc(pid) + '">Undo</button></div>';
  var q = live && !t.items.some(function(i){ return i.k === 'estimate' && (i.ok || i.na); }) && t.kind !== 'acct' ? askHtml(p, m) : '';
  return '<div class="row"><div class="cs">' + chips + '</div>' + btn + '</div>' + note + q + (W._gcCommGate ? W._gcCommGate.jobHtml(p) : '');
}
function arr2(v){ return Array.isArray(v) ? v.map(s).filter(Boolean) : []; }
/* patch COMMGATE: turned in and not opened again after it (by the office: the PM or an Admin may still do it, the commission waits for that); the expenses check the same way */
function tin(p){ var t = J.turned(p), q = obj(p.turnedIn), m = me(); if (t) return t; return s(q.at) && !(J.openedAgain(p) >= Date.parse(q.at)) && !m.admin && !PR.closerPm(m, p) ? q : null; }
function expOn(p){ var x = obj(p.expCheck), e, m = me(); if (!s(x.at)) return false; e = J.expState(p, x, J.costRows(p, idx()), PR); return e.ok || (!!e.office && !m.admin && !PR.closerPm(m, p)); }
function commWants(p){ try { var m = me(), G = W._gcCommGate; if (!G || !(m.admin || PR.closerPm(m, p)) || !G.waitSay(p.id)) return false; return G.of(p.id).waiting.some(function(x){ return x.k === 'expenses' || x.k === 'closeout'; }); } catch (e) { return false; } }
function started(p){ return !!(p.expCheck || p.closeDocs) && !tin(p); }
function estRow(p, e, why){
  var by = J.estBy(e), n = s(e.num || e.estNum || e.number);
  return '<div class="er" data-trl-est="' + esc(e.id) + '"><div class="t"><b>' + esc(e.name || 'Estimate') + '</b><small>' + esc([n ? '#' + n : '', J.day(e.createdAt || e.date || e.savedAt), by ? 'by ' + by : '', why].filter(Boolean).join(' · ')) + '</small></div>'
    + '<button type="button" class="b pri" data-trl="yes" data-pid="' + esc(p.id) + '" data-id="' + esc(e.id) + '">Yes</button><button type="button" class="b" data-trl="no" data-pid="' + esc(p.id) + '" data-id="' + esc(e.id) + '">No</button></div>';
}
function askHtml(p, m){
  var f = J.findEst(p, idx()), L = f.sure ? [{ est: f.sure, why: f.how }] : f.likely;
  if (L.length) return '<div class="q" data-trl-ask="1"><div class="qh">Is this the estimate for this job?</div>' + L.map(function(x){ return estRow(p, x.est, x.why); }).join('') + '</div>';
  return '<div class="q" data-trl-none="1"><div class="qh">No estimate on this job yet</div><div class="bs">' + fixBtns(p, 'estimate', m) + '</div></div>';
}

/* ── the fix of one missing paper ── */
function b(a, pid, l, pri, x){ return '<button type="button" class="b' + (pri ? ' pri' : '') + '" data-trl="' + a + '" data-pid="' + esc(pid) + '"' + (x || '') + '>' + l + '</button>'; }
function fixBtns(p, k, m){
  var pid = s(p.id), kind = J.kindOf(p), pm = !!PR.closerPm(m, p), e = J.bestEst(J.onJob(p, idx()));
  if (k === 'estimate') { if (kind === 'acct') return b('job', pid, 'Open the small jobs', 1); if (kind === 'insurance') return b('estpdf', pid, 'Add the estimate PDF', 1) + b('est', pid, 'Make one');
    return b('est', pid, 'Make the estimate', 1) + b('estpdf', pid, 'Add a PDF') + (kind === 'wo' ? b('po', pid, 'Type the customer PO') : '') + (!pm && (m.admin || m.office) ? b('askpm', pid, asked(pid) ? 'Asked the PM ✓' : 'Ask the PM', 0, asked(pid) ? ' disabled' : '') : ''); }
  if (k === 'contract') { if (kind === 'acct') return b('job', pid, 'Open the small jobs', 1); if (kind === 'wo') return b('po', pid, 'Type the customer PO', 1) + b('paper', pid, 'Signed on paper');
    if (kind === 'insurance') return b('sign', pid, 'Send to sign', 1) + b('paper', pid, 'Signed on paper');
    return (e ? b('send', pid, 'Send to sign', 1, ' data-id="' + esc(e.id) + '"') : '') + b('paper', pid, 'Signed on paper', !e) + (e && !texted(p) ? b('text', pid, 'Add their text') : ''); }
  if (k === 'invoice') return b('inv', pid, 'Make the invoice', 1);
  return '';
}
function askedAdm(p){ var a = obj(p.signAsk); return !!a.at && !a.done && a.kind === 'done'; }
function texted(p){ return arr(both(C().projectDocs, W._gcProjectDocs)).some(function(d){ return d.okText === true && s(d.pid) === s(p.id) && !d.deleted; }); }

/* ── doing it ── */
function away(){ var o = D.getElementById('gc-jt-co'); if (o) o.remove(); var f = D.getElementById('gc-jt-fix'); if (f) f.remove(); }
function openTab(pid, part){
  if (phone() && W._gcPmJob && W._gcPmJob.open && part === 'invoices') { try { W._gcPmJob.open('inv', pid); return; } catch (e) { warn(e); } }
  if (phone() && typeof W._gcJobDashboard === 'function') { W._gcJobDashboard(pid); return; }
  if (W._gcDataFull && W._gcDataFull.go) W._gcDataFull.go(pid, part);
}
function pickFile(cam, multi, then){
  var i = D.createElement('input'); i.type = 'file'; i.accept = 'image/*,.heic,.heif,application/pdf,.pdf'; if (cam) i.setAttribute('capture', 'environment'); i.multiple = !!multi;
  i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('data-bp-pick', '1'); i.setAttribute('data-trl-file', '1');
  i.onchange = function(){ var L = [].slice.call(i.files || []); i.remove(); if (L.length) then(L); }; D.body.appendChild(i); i.click(); return i;
}
function storeDoc(p, file, extra){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('Reload the page and try again.'));
  var sh = W._gcPhoneFile && W._gcPhoneFile.shrink ? Promise.resolve(W._gcPhoneFile.shrink(file)).catch(function(){ return file; }) : Promise.resolve(file);
  return sh.then(function(f){ return W._gcStoreFile(f, { kind: 'doc', pid: s(p.id), name: s(f.name) || 'paper.jpg' }).then(function(m){
    if (!m || !m.ref) throw new Error('The picture did not save. Try again when you have signal.');
    var t = now(), rec = Object.assign({ id: 'jt_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: s(p.id), projectId: s(p.id), type: s(m.type || f.type), size: m.size || f.size || 0, ref: m.ref, hash: s(m.hash), uploaded: W._gcDay ? W._gcDay() : t.slice(0, 10), uploadedAt: t, by: s(me().name), source: 'jobtrail', portalShare: false, savedAt: t, updatedAt: t }, extra);
    var add = (W._gcAut && W._gcAut.addJobDoc) || (W._gcFP && W._gcFP.addJobDoc); return Promise.resolve(add(rec)).then(function(){ BUMP++; return rec; }); }); });
}
function paper(pid){   /* signed on paper: the picture is filed as the signed copy of the contract / estimate */
  var p = proj(pid); if (!p) return; pickFile(true, false, function(L){
    var e = J.bestEst(J.onJob(p, idx())), ins = J.kindOf(p) === 'insurance'; toast('Saving the picture…');
    storeDoc(p, L[0], Object.assign({ name: (ins ? 'Signed authorization' : 'Signed ' + (e ? 'estimate' : 'contract')) + ' - ' + s(p.name) + (/pdf/i.test(L[0].type || L[0].name) ? '.pdf' : '.jpg'), cat: 'Contracts', docKind: ins ? 'authorization' : 'contract' }, e ? { signedEstId: s(e.id) } : {})).then(function(d){
      return W._gcPaperSigned.mark(s(p.id), 'contract', { docId: d.id, file: d.name, ref: d.ref, why: 'signed on paper, picture taken by ' + s(me().name), confirmed: true }); })
      .then(function(r){ BUMP++; toast(r && r.ok ? 'Filed as the signed copy.' : 'The picture is on the job. Mark it signed there.', !(r && r.ok)); repaint(true); }, function(x){ toast(s(x && x.message) || 'It did not save. Try again.', true); }); });
}
function textPic(pid){ var p = proj(pid); if (!p) return; pickFile(false, true, function(L){ toast('Saving…'); Promise.all(L.map(function(f){ return storeDoc(p, f, { name: 'Text from the customer - ' + s(p.name) + '.jpg', cat: 'Notes', okText: true, internal: true }); })).then(function(){ toast('Their text is on the job. They still sign the estimate.'); repaint(true); }, function(x){ toast(s(x && x.message), true); }); }); }
/* the estimate the person says is his (or the one the page is sure of): on this job, no number changed, never one that is on another job */
function link(pid, id, how, auto){
  var p = proj(pid), e = idx().est[s(id)], on = e && s(e.pid || e.projectId || e.jobId), q = on && proj(on), sh = q && on !== s(pid) && J.isShell(q); if (!p || !e) return false; if (q && !sh && on !== s(pid) && !q.archived && !q.deleted) { toast('That estimate is already on another job.', true); return false; }
  if (!(W._gcJobFill && W._gcJobFill.moveEstimate(s(e.id), s(pid), how) !== false)) return false; e.pid = s(pid);
  var n = s(e.num || e.estNum), w = 'Estimate ' + (n ? '#' + n + ' ' : '') + s(e.name) + ' put on this job (' + how + ')';
  save(pid, { trailLog: J.logOn(p, w, auto ? '' : me().name, now()), trailLinked: { est: s(e.id), name: s(e.name), num: n, how: how, at: now(), by: auto ? '' : s(me().name), ok: auto ? undefined : true, from: sh ? on : undefined } }); if (sh) emptyShell(q, p, e); syncTodo(pid); return true;
}
/* the bidding job the CRM had made only for this estimate: nothing else on it → archived (never deleted), so the same job is not there twice */
function emptyShell(q, p, e){
  var X = idx(), id = s(q.id); if ((X.inv[id] || []).length || (X.cos[id] || []).length || (X.docs[id] || []).length || (X.exp[id] || []).length || (X.jobEst[id] || []).some(function(x){ return s(x.id) !== s(e.id); })) return;
  save(id, { archived: true, archivedAt: now(), archivedBy: s(me().name), archivedWhy: 'Its estimate is on ' + s(p.name) + ' (' + s(p.autoPO) + ')', trailLog: J.logOn(q, 'Archived: its estimate went to ' + s(p.name), me().name, now()) });
}
function unlink(pid){
  var p = proj(pid), x = p && p.trailLinked; if (!x) return; var set = W._gcSetEstimates, t = now();
  if (typeof set === 'function') set(function(l){ return (l || []).map(function(e){ if (!e || s(e.id) !== s(x.est)) return e; var y = Object.assign({}, e, { pid: s(x.from), projName: '', projPO: '', jobUnlinkedAt: t, jobUnlinkedBy: s(me().name), updatedAt: t }); return y; }); });
  if (s(x.from) && proj(x.from)) save(x.from, { archived: false, archivedWhy: '' });
  save(pid, { trailLinked: null, estNo: arr2(p.estNo).concat([s(x.est)]), trailLog: J.logOn(p, 'Took estimate ' + s(x.name) + ' off this job', me().name, t) }); later(function(){ BUMP++; syncTodo(pid); repaint(true); }, 300);
}

/* ── the To-Do of the job's PM (one per job, the server keeps the same one) ── */
function tasks(){ return arr(ls('gc_office_tasks')); }
function asked(pid){ return tasks().some(function(t){ return t.id === 'TRAIL_' + s(pid) && !t.done; }); }
function saveTasks(l){ ls('gc_office_tasks', l); try { if (W._gcApplySync) W._gcApplySync('gc_office_tasks', l); } catch (e) {} try { if (W._gcOfficeTasksPush) W._gcOfficeTasksPush(); } catch (e) {} }
function syncTodo(pid, by){
  var p = proj(pid), h = p && hold(p); if (!h || (!J.isLive(p)) || (h.older && !by)) return null; var L = J.papersOf(h), cl = {}; if (!L.length || h.ok) cl[s(pid)] = 1; var w = L.length && !h.ok ? J.todo(p, h, C().users, now(), by) : null;
  var l = tasks(), c = J.todoSync(l, w ? [w] : [], cl, now()); if (c) saveTasks(l.map(c.map).concat(c.add)); return w;
}
/* this person's own save made the job active, or saved an estimate: look at once (the server looks at every job every 15 minutes) */
function look(pid, from){ var p = proj(pid); if (!p || !ready() || !J.isLive(p)) return; if (from && !p.trailFrom) save(pid, { trailFrom: from }); var X = idx(); if (!J.onJob(p, X).length && p.acctJob !== true) { var f = J.findEst(p, X); if (f.sure) link(pid, f.sure.id, f.how, true); } later(function(){ syncTodo(pid); repaint(true); }, 400); }
var EST = {};
function estSaved(){ later(function(){ try { if (!ready()) return; var X = idx(), t = Date.now(), my = low(me().name); arr(ests()).forEach(function(e){ var at = Date.parse(s(e.savedAt || e.updatedAt)), k = s(e.id) + '|' + s(e.updatedAt || e.savedAt); if (!(t - at < 120000) || EST[k] || low(J.estBy(e)) !== my) return; EST[k] = 1; if (/^draft_/.test(s(e.id)) || e._isDraft === true) return;
    var on = s(e.pid || e.projectId || e.jobId); if (on && proj(on)) { syncTodo(on); return; } var js = {}; [X.leadJobs[s(e.leadId)], arr(C().projects).filter(function(p){ return [p.estimateId, p._lastEstId].indexOf(s(e.id)) >= 0 || (s(e.address) && s(p.address) && low(p.address) === low(e.address)); }).map(function(p){ return s(p.id); })].forEach(function(l){ (l || []).forEach(function(i){ js[i] = 1; }); }); Object.keys(js).slice(0, 4).forEach(look); }); } catch (x) { warn(x); } }, 1500); }

/* ═════ 2 · the expenses ═════ */
function more(p){
  var out = []; try { arr(W._gcOwnRules && W._gcOwnRules.costs ? W._gcOwnRules.costs(p.id) : []).forEach(function(c){ if (c.kind === 'filed') out.push({ kind: 'confirm', key: c.key, name: c.vendor, amt: c.amount, say: 'Put on this job by the office. Is it this job?' }); }); } catch (e) { warn(e); }
  try { var G = W._gcChargeJobs; if (G && G.mine) arr(G.mine()).forEach(function(c){ var at = s(c.pid || c.pmPickedPid); if (!at) { var S = arr(G.suggestFor ? G.suggestFor(c) : []); at = S[0] && s(S[0].pid || (S[0].job && S[0].job.id)); } if (at === s(p.id)) out.push({ kind: 'charge', key: s(c.id), name: s(c.vendor || c.payee || c.desc).slice(0, 40), amt: Math.abs(+c.amt || +c.amount || 0), say: 'Card charge, no receipt yet' }); }); } catch (e) { warn(e); }
  return out;
}
function exp(p){ return J.expOpen(p, idx(), me(), more(p)); }
var FIX = { nojob: ['here', 'Put it on this job', 'Not this job'], confirm: ['right', 'Yes, this job', 'Not this job'], charge: ['rcpt', 'Add receipt', 'I lost it'], sub: ['rcpt', 'Add the bill', 'No bill to come'], po: ['rcpt', 'Add receipt', 'Nothing to add'] };
function expHtml(p, o){
  var x = obj(p.expCheck), pid = s(p.id), h = '', on = expOn(p), t = J.trail(p, idx()).items.filter(function(i){ return i.k === 'expenses'; })[0] || {};
  h += '<button type="button" class="sum" data-trl="rows" data-pid="' + esc(pid) + '"><b>' + (o.n ? o.n + ' on this job · ' + usd(o.total) : 'Nothing on this job yet') + '</b><span>' + (o.n ? (CO.rows ? 'Hide' : 'See the list') : '') + '</span></button>';
  if (CO.rows && o.n) h += '<div class="list" data-trl-rows="1">' + o.rows.map(function(r){ return '<div><span>' + esc(r.name) + '<small>' + esc(dt(r.day)) + (r.waits ? ' · with the office' : '') + '</small></span><b>' + usd(r.amt) + '</b></div>'; }).join('') + '</div>';
  if (o.office.length) h += '<div class="n" data-trl-office="1">' + o.office.length + ' with the office. ' + (o.office.length === 1 ? 'It does' : 'They do') + ' not hold you up.</div>';
  if (on) return h + '<div class="done" data-trl-exp="1">✓ ' + (x.none ? 'No expenses on this job' : 'All expenses are in') + '<small>' + esc(x.by) + ' · ' + esc(dt(x.at)) + (t.after ? ' · ' + t.after + ' added after the check' : '') + '</small></div>' + (tin(p) || J.isDone(p.status) ? '' : b('rcptmenu', pid, '📷 Add one more') );
  if (s(x.at) && !on) h += '<div class="n" data-trl-exp-again="1">' + (t.after ? t.after + (t.after === 1 ? ' cost' : ' costs') + ' came in after the check. Look once more.' : 'The office checked these. The PM checks them too.') + '</div>';
  o.open.forEach(function(r){ var f = FIX[r.kind] || ['rcpt', 'Add receipt', 'Nothing to add'], a = ' data-kind="' + r.kind + '" data-id="' + esc(r.id) + '" data-key="' + esc(r.key) + '"';
    h += '<div class="op" data-trl-open="' + esc(r.key) + '"><div class="t"><b>' + esc(r.name) + (r.amt ? ' · ' + usd(r.amt) : '') + '</b><small>' + esc(r.say) + '</small></div><div class="bs">' + b(f[0], pid, f[1], 1, a) + b('dismiss', pid, f[2], 0, a) + '</div>' + (CO.why === r.key ? '<div class="wy"><input data-trl-why="1" maxlength="120" placeholder="Which job, or why not?" aria-label="Which job, or why not?">' + b('dismiss', pid, 'Send to the office', 1, a) + '</div>' : '') + '</div>'; });
  h += '<div class="bs big">' + b('rcptmenu', pid, '📷 Add receipt or expense', !!o.open.length || !o.n);
  if (!o.open.length) h += o.n ? b('allin', pid, 'All expenses are in', 1) : b('noexp', pid, 'This job had no expenses');
  return h + '</div>' + (o.open.length ? '<div class="n">' + o.open.length + ' still open. Then tap “All expenses are in”.</div>' : '');
}

/* ═════ 3 · the close-out documents (the list the CRM already makes: _gcCloseout) ═════ */
var CO = { pid: '', items: null, rows: false, why: '', busy: '', msg: '', bad: false, need: false, all: false };
function hasPortal(p){ return !!p && !p.portalOff && !!(p.portalOn || /[?#&]t=/.test(s(p.portalUrl)) || s(p.portalToken)); }
function mayGo(it){ var d = it.d || {}; if (it.why || it.row === 'lien_subs' || it.subWaiver || it.subCost === true || /\bdraft\b/i.test(s(it.name) + ' ' + s(d.name) + ' ' + s(d.status)) || d.draft === true) return false;
  try { if (W._gcDocShare && W._gcDocShare.block && W._gcDocShare.block(d.id ? d : { name: it.name, cat: it.row })) return false; } catch (e) { return false; } return !!it.att; }
function docId(it){ var d = it.d || {}; return !it.photo && s(d.id) && arr(both(C().projectDocs, W._gcProjectDocs)).some(function(x){ return s(x.id) === s(d.id) && s(x.pid) === CO.pid; }) ? s(d.id) : ''; }
function docList(){ return arr(CO.items).filter(mayGo); }
function kSel(pid){ return 'gc_jt_sel:' + s(pid); }
function off(){ return obj(ls(kSel(CO.pid))); }
function ticked(){ var o = off(); return docList().filter(function(it){ return !o[it.key]; }); }
function docsHtml(p){
  var c = obj(p.closeDocs), pid = s(p.id), L = docList(), T = ticked(), port = T.filter(docId), h = '';
  if (CO.items === null) h += '<div class="n">Reading the papers…</div>';
  else if (!L.length) h += '<div class="n" data-trl-nodocs="1">No close-out papers on this job yet. <button type="button" class="tx" data-trl="list" data-pid="' + esc(pid) + '">Make or add them</button></div>';
  else { var o = off(); h += '<div class="docs" data-trl-docs="1">' + L.map(function(it){ return '<label><input type="checkbox" data-trl-tick="' + esc(it.key) + '"' + (o[it.key] ? '' : ' checked') + '><span>' + esc(it.name || it.t) + (it.photo ? '<small>photo, in the download</small>' : '') + '</span></label>'; }).join('') + '</div><button type="button" class="tx" data-trl="list" data-pid="' + esc(pid) + '">Make or add another paper</button>'; }
  var ok = function(k, t){ var r = c[k]; return r && r.at ? '<div class="done" data-trl-choice="' + k + '">✓ ' + t(r) + '<small>' + esc(r.by) + ' · ' + esc(dt(r.at)) + '</small></div>' : ''; };
  h += ok('portal', function(r){ return r.n + (r.n === 1 ? ' paper is' : ' papers are') + ' in their portal'; }) + ok('download', function(){ return 'Downloaded'; }) + (c.portal || c.download ? '' : ok('skip', function(){ return 'Not sent'; }));
  if (L.length && !hasPortal(p)) h += '<div class="n" data-trl-noportal="1">This customer has no portal yet. Download the papers instead.</div>';
  return h + '<div class="bs big three">' + b('dsend', pid, 'Send in portal', !c.portal && hasPortal(p) && port.length, hasPortal(p) && port.length ? '' : ' disabled') + b('ddl', pid, 'Download', 0, T.length ? '' : ' disabled') + b('dskip', pid, 'Skip') + '</div>';
}
function choose(pid, k, r){ var p = proj(pid), c = Object.assign({}, obj(p.closeDocs)); c[k] = Object.assign({ at: now(), by: s(me().name) }, r); save(pid, { closeDocs: c }); }
function sendPortal(pid){
  var p = proj(pid), L = ticked().map(docId).filter(Boolean); if (!p || !L.length || !hasPortal(p) || CO.busy) return; CO.busy = 'send'; paintCo();
  L.reduce(function(q, id){ return q.then(function(){ return W._gcDocShare.setShare(id, true); }); }, Promise.resolve()).then(function(){ CO.busy = ''; choose(pid, 'portal', { n: L.length, ids: L.slice(0, 60) }); say(L.length + (L.length === 1 ? ' paper is' : ' papers are') + ' in their portal now.'); }, function(e){ CO.busy = ''; warn(e); say('It did not go. Try again when you have signal.', true); });
}
function download(pid){
  var p = proj(pid), L = ticked(); if (!p || !L.length || CO.busy) return; CO.busy = 'dl'; paintCo(); var nm = ('Close-out papers - ' + s(p.name)).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 100) + '.pdf';
  Promise.resolve(W._gcCloseout.combined(pid, L)).then(function(r){ CO.busy = ''; if ((r.skipped || []).length >= L.length) { say('The papers could not be read. Try again when you have signal.', true); return; } W._gcFieldDocs.saveBlob(r.blob, nm); choose(pid, 'download', { n: L.length }); say('Downloaded as one PDF.' + (r.skipped && r.skipped.length ? ' Could not read: ' + r.skipped.join(', ') + '.' : '')); }, function(e){ CO.busy = ''; warn(e); say('The file could not be made. Try again when you have signal.', true); });
}

/* ═════ 4 · the one screen ═════ */
function say(t, bad){ CO.msg = t || ''; CO.bad = !!bad; paintCo(); }
function closeout(pid, o){
  var p = proj(pid); if (!p || !canSee(p)) return null; css(); away(); CO = { pid: s(pid), items: null, rows: false, why: '', busy: '', msg: s(o && o.msg), bad: !!(o && o.msg), need: false, free: s(o && o.why) };
  var ov = D.createElement('div'); ov.id = 'gc-jt-co'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(a){ ov.setAttribute(a, '1'); }); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Close out job'); ov.innerHTML = '<div class="in"></div>'; D.body.appendChild(ov);
  ov.addEventListener('change', function(e){ var k = e.target.getAttribute && e.target.getAttribute('data-trl-tick'); if (k == null) return; var f = off(); if (e.target.checked) delete f[k]; else f[k] = 1; ls(kSel(CO.pid), f); paintCo(); });
  ov.addEventListener('input', function(e){ var a = e.target.getAttribute && e.target.getAttribute('data-trl-free'); if (a) { var was = J.freeWhy(CO.free); CO.free = e.target.value; if (J.freeWhy(CO.free) !== was) paintCo(); } });
  paintCo(); papersIn(); try { if (PC()._read && PR.looksFree(PC().facts(p))) PC()._read(true); } catch (e) {} return ov;
}
function papersIn(){ var pid = CO.pid; try { Promise.resolve(W._gcCloseout ? W._gcCloseout.items(pid) : []).then(function(L){ if (CO.pid === pid) { CO.items = arr(L); paintCo(); } }, function(){ CO.items = []; paintCo(); }); } catch (e) { CO.items = []; } }
function isFree(p){ try { var f = PC().facts(p); return PR.noCharge(f); } catch (e) { return false; } }
function paintCo(){
  var ov = D.getElementById('gc-jt-co'), p = proj(CO.pid); if (!ov || !p) return; var box = ov.querySelector('.in'), top = box.scrollTop, af = D.activeElement && ov.contains(D.activeElement) && D.activeElement.tagName === 'INPUT' && D.activeElement.type !== 'checkbox' ? D.activeElement : null, av = af ? [af.getAttribute('data-trl-why') ? 'data-trl-why' : af.getAttribute('data-trl-reason') ? 'data-trl-reason' : 'data-trl-free', af.value] : null;
  var rs = ov.querySelector('[data-trl-reason]'), rv = rs ? rs.value : '';
  var m = me(), free = isFree(p), h = hold(p, { free: free && J.freeWhy(CO.free) }) || { ok: false, missing: [], say: 'Still loading. One moment.' }, o = exp(p), over = J.isDone(p.status), c = obj(p.closeDocs), pap = h.missing.filter(function(x){ return x.k !== 'expenses'; });
  var turnedNow = tin(p), more1 = over && commWants(p), e1 = expOn(p), e2 = !pap.length, e3 = !!(c.portal || c.download || c.skip), lifted = h.waived, okAll = over ? e1 && ready() : (e1 || lifted) && (e2 || lifted) && e3 && ready();
  var sec = function(n, t, ok, body, k){ return '<section data-trl-sec="' + k + '" class="' + (ok ? 'ok' : '') + '"><h4><i>' + (ok ? '✓' : n) + '</i>' + t + '</h4>' + body + '</section>'; };
  var H = '<header><button type="button" data-trl="x" aria-label="Back">‹ Back</button><div><b>Close out job</b><small>' + esc(p.name) + '</small></div></header><div class="bd">';
  if (over) H += '<div class="done" data-trl-over="1">✓ This job is completed.' + (more1 ? '<small>The commission still needs your expenses check and close out.</small>' : '') + '</div>';
  else if (turnedNow) H += '<div class="done" data-trl-turnedin="1">✓ Turned in<small>' + esc(turnedNow.by) + ' · ' + esc(dt(turnedNow.at)) + ' · Completed by itself once it is paid</small></div>';
  H += sec(1, 'Expenses', e1, expHtml(p, o), 'exp');
  H += sec(2, 'Papers', e2 || lifted, (lifted && h.missing.length ? '<div class="n">' + esc((p.trailWaive || p.trailOlder || {}).by) + ' went on without: ' + esc(arr2((p.trailWaive || p.trailOlder || {}).missing).join(', ')) + (p.trailWaive ? ' (' + esc(p.trailWaive.reason) + ')' : '') + '</div>' : '') +
    (pap.length && !lifted ? pap.map(function(x){ return '<div class="op" data-trl-miss="' + x.k + '"><div class="t"><b>' + esc(x.say) + '</b>' + (x.k === 'contract' && J.kindOf(p) === 'normal' ? '<small>A yes by text is not a signature.</small>' : '') + '</div>' + (x.k === 'estimate' && J.kindOf(p) !== 'acct' && J.findEst(p, idx()).likely.concat(J.findEst(p, idx()).sure || []).length ? askHtml(p, m) : '<div class="bs">' + fixBtns(p, x.k, m) + '</div>') + '</div>'; }).join('') : lifted ? '' : '<div class="n">Everything is there.</div>') +
    (free ? '<label class="fr">Warranty or no-charge work? Say so here<input data-trl-free="1" maxlength="60" placeholder="for example: warranty" value="' + esc(CO.free) + '"></label>' : ''), 'pap');
  H += sec(3, 'Close-out documents', e3, docsHtml(p), 'docs');
  if (CO.msg) H += '<div class="msg' + (CO.bad ? ' bad' : '') + '" data-trl-msg="1">' + esc(CO.msg) + '</div>';
  if (!h.ok && !lifted && !over && h.missing.length) {
    if (h.older && (m.admin || m.office)) H += '<div class="skip">' + b('older', p.id, 'Older job, go on') + '</div>';
    else if (m.admin) H += CO.need ? '<div class="skip wy"><input data-trl-reason="1" maxlength="200" placeholder="Short reason, kept on the job" aria-label="Reason">' + b('waive', p.id, 'Go on', 1) + '</div>' : '<div class="skip"><button type="button" class="tx" data-trl="need">Go on without these (Admin)</button></div>';
    else if (W._gcSignFirst && h.missing.some(function(x){ return x.k === 'contract'; })) H += '<div class="skip">' + (askedAdm(p) ? '<span class="n">An Admin was asked.</span>' : '<button type="button" class="tx" data-trl="askadm" data-pid="' + esc(p.id) + '">No signature? Ask an Admin</button>') + '</div>';
  }
  H += '</div>' + (over && !more1 ? '' : '<footer>' + b('finish', p.id, CO.busy === 'fin' ? 'One moment…' : turnedNow && !over ? 'Turned in ✓' : over ? 'Close out job' : 'Finish', 1, okAll && !CO.busy && (over || !turnedNow) ? '' : ' disabled') + (okAll ? '' : '<small>' + esc(!e1 && (over || !lifted) ? 'First the expenses.' : !e2 && !lifted ? 'First the missing papers.' : 'Pick what to do with the documents.') + '</small>') + '</footer>');
  if (box.__h === H) return; box.__h = H; box.innerHTML = H; var bd = box.querySelector('.bd'); if (bd && CO.top) bd.scrollTop = CO.top; if (bd) bd.addEventListener('scroll', function(){ CO.top = bd.scrollTop; }); box.scrollTop = top;
  if (av) { var n = ov.querySelector('[' + av[0] + ']'); if (n) { n.value = av[1]; n.focus(); } } else if (rv) { var r2 = ov.querySelector('[data-trl-reason]'); if (r2) r2.value = rv; }
}
/* turned in the way it is today: paid → Completed (closed out by this person); still money open → turned in: the rest is billed as a draft
   for the usual Send and approval, and the job is Completed by itself once it is paid. Twice = once. */
var FIN = {};
function finish(pid){
  var p = proj(pid); if (!p || FIN[pid]) return; var om = me(), opm = PR.closerPm(om, p);
  if (J.isDone(p.status)) {   /* patch COMMGATE: completed by itself when it was paid: the PM (or an Admin) still checks the expenses and closes it out; nothing else changes on the job */
    if (!(opm || om.admin) || !commWants(p) || !expOn(p)) return; if (!J.turned(p)) save(pid, { turnedIn: { at: now(), by: s(om.name), byEmail: s(om.email), role: opm ? 'pm' : 'admin' }, trailLog: J.logOn(p, 'Closed the job out', om.name, now()) }); say('Done. Your close out is on the job.'); repaint(true); return; }
  if (tin(p)) return; FIN[pid] = 1; CO.busy = 'fin'; paintCo();
  var end = function(t, bad){ CO.busy = ''; delete FIN[pid]; say(t, bad); repaint(true); };
  var go = function(){
    var m = me(), f = PC().facts(p), h = hold(p, { free: PR.noCharge(f) && J.freeWhy(CO.free) }); if (!h) return end('Still loading. Try again in a moment.', true); if (!h.ok) return end(h.say, true); f.whyFree = s(CO.free).slice(0, 60);
    var staff = m.admin || m.office, r = PR.pressComplete(p, m, f, undefined, false);
    if (r.ok && r.final) { PC()._done(pid, m, r); return end('Done. The job is completed.'); }
    if (r.needWhy) return end('Type why there is no charge first.', true); if (r.refused) return end(r.msg, true); if (r.trail) return end(r.msg, true);
    if (!r.money && !(r.blocking && r.blocking.every(function(x){ return x.k === 'paid' || x.k === 'retainage'; }))) return end(r.msg, true);
    var mo = f.money || {}, t = now(), inv = null, I = idx().inv[s(pid)] || [];
    save(pid, { turnedIn: { at: t, by: s(m.name), byEmail: s(m.email), role: PR.closerPm(m, p) ? 'pm' : m.admin ? 'admin' : 'office' }, workDone: true, workCompleteAt: p.workCompleteAt || t, pct: Math.max(100, +p.pct || 0), closeoutAsk: null, trailLog: J.logOn(p, 'Turned the job in', m.name, t) });
    if (mo.unbilled > 0 && !I.some(function(i){ return J.isFinal(i) && !/void|cancel/i.test(s(i.status)) && !i.deleted; })) { try { inv = W._gcCreateFinalInvoice ? W._gcCreateFinalInvoice(proj(pid)) : null; } catch (e) { warn(e); } }
    try { PC().closeTask && PC().closeTask(pid); } catch (e) {}
    end(inv ? 'Turned in. The final invoice is ready as a draft: check it and press Send.' : 'Turned in. The job is completed by itself once it is paid.'); if (inv) CO.inv = 1;
  };
  try { if (PR.looksFree(PC().facts(p)) && PC()._read) { Promise.resolve(PC()._read(true)).then(function(ok){ if (!ok) return end('The invoices could not be read. Try again when you have signal.', true); go(); }); return; } } catch (e) {} go();
}

/* ═════ 5 · jobs with papers missing ═════ */
function missing(){ if (!ready()) return []; var X = idx(); if (MISS) return MISS; MISS = Object.keys(X.job).map(function(id){ var p = X.job[id]; if (!J.isLive(p)) return null; var h = J.hold(p, X), L = J.papersOf(h); return h.ok || !L.length ? null : { p: p, older: h.older, L: L, at: s(p.trailFrom || p.soldAt || p.createdAt), paid: h.paidLabel }; }).filter(Boolean).sort(function(a, b){ return b.at.localeCompare(a.at); }); return MISS; }
var UI = { old: false, n: 40 };
function mineOnly(l){ var m = me(); return l.filter(function(x){ return PR.closerPm(m, x.p); }); }
function rowHtml(x){ var p = x.p, m = me(), k = x.L[0].k; return '<div class="op" data-trl-job="' + esc(p.id) + '"><div class="t"><b>' + esc(p.name) + '</b><small>' + esc([x.L.map(function(y){ return y.say; }).join(', '), s(p.pm) ? 'PM ' + s(p.pm) : '', dt(x.at), x.paid].filter(Boolean).join(' · ')) + '</small></div><div class="bs">' + b(k === 'estimate' ? 'fix' : 'fix', p.id, k === 'estimate' ? 'Fix the estimate' : 'Get it signed', 1, ' data-k="' + k + '"') + (m.admin || m.office ? b('askpm', p.id, asked(p.id) ? 'Asked the PM ✓' : 'Ask the PM', 0, asked(p.id) ? ' disabled' : '') : '') + b('job', p.id, 'Open') + '</div></div>'; }
function listHtml(o){
  var m = me(); if (vas() || !m.email) return ''; var L = missing(), full = m.admin || m.office; if (!full || (o && o.mine)) L = mineOnly(L); var A = L.filter(function(x){ return !x.older; }), O = L.filter(function(x){ return x.older; }); if (!L.length) return ''; css();
  return '<div class="gc-jt-list" data-trl-list="1"><h4>Jobs with papers missing (' + A.length + ')</h4>' + (A.length ? A.slice(0, UI.n).map(rowHtml).join('') + (A.length > UI.n ? '<button type="button" class="tx" data-trl="more">Show more</button>' : '') : '<div class="n">None of the new jobs.</div>') + (O.length ? '<button type="button" class="tx" data-trl="old" data-trl-older="' + O.length + '">' + (UI.old ? 'Hide' : 'Show') + ' older jobs (' + O.length + ')</button>' + (UI.old ? O.slice(0, 80).map(rowHtml).join('') : '') : '') + '</div>';
}
function homeLine(mine){ var m = me(); if (vas() || !m.email) return ''; var L = missing().filter(function(x){ return !x.older; }); if (mine || !(m.admin || m.office)) L = mineOnly(L); css(); return L.length ? '<button type="button" class="gc-jt-home" data-df-home="board"><b>Jobs with papers missing (' + L.length + ')</b><span>' + esc(L.slice(0, 2).map(function(x){ return s(x.p.name) + ': ' + x.L[0].say; }).join(' · ')) + '</span></button>' : ''; }
/* the PM's one to-do line when the job is nearly done (index.html, the "Verify all costs" item) */
function pmOwes(p){ var m = me(); return !!p && !vas() && J.isLive(p) && !(p.expCheck && p.expCheck.at) && PR.closerPm(m, p) && !tin(p); }

/* ── the small sheet of one chip ── */
function sheet(p, k){
  var i = J.trail(p, idx()).items.filter(function(x){ return x.k === k; })[0]; if (!i) return; var m = me(), old = D.getElementById('gc-jt-fix'); if (old) old.remove();
  var body = k === 'estimate' && !i.ok && J.kindOf(p) !== 'acct' ? askHtml(p, m) : '<div class="n">' + esc(i.text + (whoAt(i) && i.ok && !i.direct ? ' · ' + whoAt(i) : '')) + '</div><div class="bs">' + (i.ok ? '' : fixBtns(p, k, m)) + (k === 'lead' && i.open ? b('lead', p.id, 'Open the lead', 1, ' data-id="' + esc(i.open) + '"') : '') + (i.ok && i.ref ? b('ref', p.id, 'Open the paper', 1, ' data-ref="' + esc(i.ref) + '"') : '') + (/^(invoice|paid|cos)$/.test(k) && i.ok || k === 'paid' ? b('inv', p.id, 'Open', 1) : '') + '</div>';
  var ov = D.createElement('div'); ov.id = 'gc-jt-fix'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1'); ov.setAttribute('data-gc-pu-own', '1'); ov.innerHTML = '<div class="in" role="dialog" aria-label="' + esc(i.l) + '"><header><b>' + esc(i.l) + '</b><button type="button" data-trl="fixx" aria-label="Close">✕</button></header>' + body + '</div>'; D.body.appendChild(ov); ov.addEventListener('click', function(e){ if (e.target === ov) ov.remove(); });
}
function openRef(ref){ var w = null; try { w = W.open('', '_blank'); if (w) w.opener = null; } catch (e) {} Promise.resolve(W._gcFileUrl ? W._gcFileUrl(ref) : null).then(function(u){ if (!u) throw new Error('no file'); if (w && !w.closed) w.location.href = u; else W.location.href = u; }).catch(function(){ try { if (w) w.close(); } catch (e) {} toast('The paper did not open. Try again when you have signal.', true); }); }   /* the tab opens with the tap: a phone blocks one opened later */
function openPaper(p, k){
  var i = J.trail(p, idx()).items.filter(function(x){ return x.k === k; })[0]; if (!i) return; if (k === 'expenses') return closeout(p.id);
  if (i.ok && k === 'estimate' && i.open) { try { if (W._gcEstPdf && W._gcEstPdf.openCard) return W._gcEstPdf.openCard(i.open); } catch (e) { warn(e); } }
  if (i.ok && i.ref) return openRef(i.ref);
  if (k === 'invoice' && i.ok || k === 'paid' && i.ok) return openTab(p.id, 'invoices'); sheet(p, k);
}

/* ── every tap ── */
D.addEventListener('click', function(ev){
  var el = ev.target && ev.target.closest && ev.target.closest('[data-trl]'); if (!el || el.disabled) return; var a = el.getAttribute('data-trl'), pid = el.getAttribute('data-pid'), id = el.getAttribute('data-id'), p = pid && proj(pid), m; ev.preventDefault(); ev.stopPropagation();
  try {
    if (a === 'x') { away(); repaint(true); paid(); return; } if (a === 'fixx') { var fx = D.getElementById('gc-jt-fix'); if (fx) fx.remove(); return; }
    if (a === 'old') { UI.old = !UI.old; board(); return; } if (a === 'more') { UI.n += 60; board(); return; } if (a === 'need') { CO.need = true; paintCo(); var ri = D.querySelector('#gc-jt-co [data-trl-reason]'); if (ri) ri.focus(); return; }
    if (!p || !canSee(p)) return; m = me(); var sh = D.getElementById('gc-jt-fix'); if (sh && sh.contains(el)) sh.remove();
    if (a === 'chip') openPaper(p, el.getAttribute('data-k')); else if (a === 'co') closeout(pid); else if (a === 'fix') sheet(p, el.getAttribute('data-k'));
    else if (a === 'yes') { if (link(pid, id, 'said by ' + s(m.name))) toast('The estimate is on this job.'); repaint(true); }
    else if (a === 'no') { save(pid, { estNo: arr2(p.estNo).concat([s(id)]), trailLog: J.logOn(p, 'Said estimate ' + s((idx().est[id] || {}).name) + ' is not for this job', m.name, now()) }); syncTodo(pid); repaint(true); }
    else if (a === 'unlink') unlink(pid);
    else if (a === 'est') { away(); var X = idx(), pv = J.bestEst(J.onJob(p, X)); W._gcQuickEst.open({ pid: pid, leadId: X.leadsOf(p)[0], done: J.isLive(p), estId: pv && pv.quick ? s(pv.id) : undefined }); }
    else if (a === 'estpdf') { away(); W._gcEstPdf.openNewPdf({ pid: pid }); } else if (a === 'send') { away(); W._gcEstPdf.openSend(id, { pid: pid }); } else if (a === 'sign') { away(); W._gcAuto5.openSign(pid); }
    else if (a === 'paper') paper(pid); else if (a === 'text') textPic(pid); else if (a === 'inv') { away(); openTab(pid, 'invoices'); } else if (a === 'job') { away(); if (W._gcDataFull && W._gcDataFull.close) W._gcDataFull.close(); openTab(pid, ''); }
    else if (a === 'lead') { away(); if (W._gcOpenLead) W._gcOpenLead(id); } else if (a === 'ref') { openRef(el.getAttribute('data-ref')); }
    else if (a === 'po') { away(); if (W._gcDataFull && W._gcDataFull.fix) W._gcDataFull.fix(pid, 'po'); }
    else if (a === 'askpm') { syncTodo(pid, m.name || 'The office'); toast(J.pmOf(p, C().users) ? s(p.pm || 'The PM') + ' has it in the To-Do.' : 'This job has no PM yet. Pick one first.', !J.pmOf(p, C().users)); el.disabled = true; el.textContent = 'Asked the PM ✓'; }
    else if (a === 'rows') { CO.rows = !CO.rows; paintCo(); }
    else if (a === 'rcptmenu' || a === 'rcpt') { if (W._gcPhoneFile && W._gcPhoneFile.receiptMenu) W._gcPhoneFile.receiptMenu(p); }
    else if (a === 'here') { if (W._gcJobFill && W._gcJobFill.link) W._gcJobFill.link('expenses', id, pid); later(function(){ BUMP++; paintCo(); }, 350); }
    else if (a === 'right') Promise.resolve(W._gcOwnRules.confirm(pid, id, true, '')).then(function(){ BUMP++; paintCo(); });
    else if (a === 'dismiss') dismiss(p, el);
    else if (a === 'allin' || a === 'noexp') { var r = J.checkExp(p, m, exp(p), a === 'noexp', now(), PR); if (r.ok) save(pid, r.patch); say(r.ok ? '' : r.msg, !r.ok); }
    else if (a === 'list') { W._gcCloseout.open(pid); later(watchList, 800); } else if (a === 'dsend') sendPortal(pid); else if (a === 'ddl') download(pid); else if (a === 'dskip') { choose(pid, 'skip', {}); say(''); }
    else if (a === 'older') { var g = J.goOlder(p, m, hold(p), now()); if (g.ok) save(pid, g.patch); say(g.ok ? '' : g.msg, !g.ok); }
    else if (a === 'askadm') Promise.resolve(W._gcSignFirst.ask(CO.pid, 'done')).then(function(r){ say(r ? '' : 'It did not save. Try again.', !r); });
    else if (a === 'waive') { var w = J.waive(p, m, (D.querySelector('#gc-jt-co [data-trl-reason]') || {}).value, hold(p), now()); if (w.ok) save(pid, w.patch); say(w.msg, !w.ok); }
    else if (a === 'finish') finish(pid);
  } catch (e) { warn(e); toast('That did not work. Reload the page and try again.', true); }
}, true);
function watchList(){ if (D.getElementById('gccl-ov')) return void later(watchList, 700); papersIn(); }   /* the papers list is closed again: read it once more (this page only) */
function dismiss(p, el){
  var key = el.getAttribute('data-key'), kind = el.getAttribute('data-kind'), id = el.getAttribute('data-id'), m = me(), inp = D.querySelector('#gc-jt-co [data-trl-why]'), why = inp && CO.why === key ? s(inp.value) : '';
  if (kind === 'confirm') { if (!why) { CO.why = key; paintCo(); var i = D.querySelector('#gc-jt-co [data-trl-why]'); if (i) i.focus(); return; } Promise.resolve(W._gcOwnRules.confirm(s(p.id), id, false, why)).then(function(){ CO.why = ''; BUMP++; paintCo(); }); return; }
  if (kind === 'charge' && W._gcChargeJobs && W._gcChargeJobs.lostForm) { var c = arr(C().expenses).filter(function(x){ return s(x.id) === id; })[0] || {}; W._gcChargeJobs.lostForm({ chargeId: id, pid: s(p.id), date: s(c.date).slice(0, 10), vendor: s(c.vendor || c.payee) }); return; }
  var o = Object.assign({}, obj(p.expOk)); o[key] = { at: now(), by: s(m.name), why: el.textContent }; save(p.id, { expOk: o }); paintCo();
}

/* ── where the line stands ── */
function deskSpot(){
  var p = W._gcOpenProject; if (!p || !p.id || low((function(){ try { return localStorage.getItem('grayco_view'); } catch (e) { return ''; } })()) !== 'projects') return null; p = proj(p.id) || p; var mn = D.querySelector('main'), nm = s(p.name); if (!mn || !nm) return null;
  var h = [].slice.call(mn.querySelectorAll('h1,h2,h3')).filter(function(x){ return x.getClientRects().length && s(x.textContent).indexOf(nm) >= 0 && !x.closest('#gc-df-ov'); })[0]; if (!h) return null;
  /* under the job's name and buttons, above the money strip and the tabs */
  var tab = mn.querySelector('button[data-jt="overview"]'), r = h, k = 0; while (r.parentNode && r.parentNode !== mn && k++ < 8 && !(tab ? r.parentNode.contains(tab) : r.parentNode.getBoundingClientRect().width - r.getBoundingClientRect().width < 40)) r = r.parentNode;
  var nx = r.nextSibling; if (nx && nx.nodeType === 1 && nx.classList.contains('gc-jt-line')) nx = nx.nextSibling; return { pid: s(p.id), at: r.parentNode, before: nx };
}
function phoneSpot(){ var x = D.querySelector('#_gcJobDash .gc-fs-job[data-fs-pid]'); if (!x) return null; return { pid: s(x.getAttribute('data-fs-pid')), at: x, before: x.querySelector(':scope > .gc-pj-next') || x.querySelector(':scope > [data-fs-main="1"]') || x.firstChild }; }
var WAITS = {};
function paintLine(cls, sp, force){
  var cur = D.querySelector('.gc-jt-line.' + cls), p = sp && proj(sp.pid); if (!p || !ready() || J.kindOf(p) === 'history' || !canSee(p)) { if (cur) cur.remove(); if (sp && (WAITS[sp.pid] = (WAITS[sp.pid] || 0) + 1) < 40) later(soon, 1500); return; }   /* the lists or the sign-in come a little later: look again (this page only, never the cloud) */
  var X = idx(); if (cur && !force && cur.__x === X && cur.__pid === sp.pid && cur.__p === p && cur.isConnected && cur.nextSibling === sp.before) return;
  css(); var h = lineHtml(p); if (!cur) { cur = D.createElement('div'); cur.className = 'gc-jt-line ' + cls; cur.setAttribute('data-gcnav-ignore', '1'); } var sl = cur.querySelector('.cs'), sx = sl ? sl.scrollLeft : 0; if (cur.__h !== h) { cur.innerHTML = h; cur.__h = h; } cur.__x = X; cur.__pid = sp.pid; cur.__p = p; cur.setAttribute('data-pid', sp.pid);
  if (cur.parentNode !== sp.at || cur.nextSibling !== sp.before) sp.at.insertBefore(cur, sp.before); if (sx) { sl = cur.querySelector('.cs'); if (sl) sl.scrollLeft = sx; }
}
function board(){ try { var ov = D.getElementById('gc-df-ov'), l = ov && ov.querySelector('[data-trl-list]'); if (l) { var t = D.createElement('div'); t.innerHTML = listHtml({ mine: l.getAttribute('data-mine') === '1' }); if (t.firstChild) l.replaceWith(t.firstChild); else l.remove(); } } catch (e) { warn(e); } }
function repaint(force){ try { if (force) BUMP++; paintLine('desk', deskSpot(), force); paintLine('ph', phoneSpot(), force); if (D.getElementById('gc-jt-co')) paintCo(); if (force) board(); } catch (e) { warn(e); } }
var pend = false;
function soon(){ if (pend) return; pend = true; later(function(){ pend = false; repaint(false); }, 250); }
/* with the page's own painting of the job (no watcher or timer that the phone may hold back) */
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(function(){ try { paintLine('desk', deskSpot()); } catch (e) {} }); } catch (e) {}
try { var PJ = W._gcPmJob, pj = PJ && PJ.paint; if (typeof pj === 'function') PJ.paint = function(){ var r = pj.apply(this, arguments); try { paintLine('ph', phoneSpot()); } catch (e) { warn(e); } return r; }; } catch (e) {}
try { new MutationObserver(soon).observe(D.body || D.documentElement, { childList: true, subtree: true }); } catch (e) {}
try { ['gc-sync-updated', 'gc:portal-paid', 'resize'].forEach(function(n){ W.addEventListener(n, soon); }); ['gc:contract-signed', 'gc:paper-signed'].forEach(function(n){ D.addEventListener(n, function(){ later(function(){ repaint(true); }, 400); }); }); } catch (e) {}

/* ── a final invoice sent or approved from any older button: the same screen (the server says the same) ── */
function finInv(id){ var i = both(C().invoices, C().invs).filter(function(x){ return s(x.id) === s(id); })[0]; if (!i || !J.isFinal(i)) return null; var p = proj(i.pid || i.projectId), h = p && hold(p, { finalInvoice: true }); return h && !h.ok ? { p: p, h: h } : null; }
function wrapInv(){ ['_gcSendInvoiceNow', '_gcSendInvoiceAsUser', '_gcApproveInvoice'].forEach(function(n){ var f = W[n]; if (typeof f !== 'function' || f.__jt) return; var w = function(id){ var x = null; try { x = finInv(id); } catch (e) {} if (x) { if (canSee(x.p)) closeout(x.p.id, { msg: 'The final invoice waits. ' + x.h.say.replace(/^Not final yet\. /, '') }); return undefined; } return f.apply(this, arguments); }; Object.keys(f).forEach(function(k){ w[k] = f[k]; }); w.__jt = true; W[n] = w; }); }
/* the estimate went onto a job that was there already: in the job's history, with Undo (written only when that save really happened here) */
var KEPT = {};
function kept(e, p){ var id = s(e.id), pid = s(p.id); if (KEPT[id]) return; KEPT[id] = 1; later(function(){ var x = idx().est[id], q = proj(pid); if (!x || !q || s(x.pid) !== pid || (q.trailLinked && q.trailLinked.est === id)) { delete KEPT[id]; return; }
  var n = s(x.num || x.estNum); save(pid, { trailLog: J.logOn(q, 'Estimate ' + (n ? '#' + n + ' ' : '') + s(x.name) + ' put on this job (same customer and address)', '', now()), trailLinked: { est: id, name: s(x.name), num: n, how: 'same customer and address', at: now(), by: '' } }); repaint(true); }, 6000); }
/* before the CRM makes a bidding job for an estimate: the job may be there already under another name (the hole behind "active, but no estimate in it") */
(function(){ var f = W._gcJobForEstimate; if (typeof f !== 'function' || f.__jt) return; W._gcJobForEstimate = function(e, extra){ var p = f.apply(this, arguments); if (p || !e || !ready()) return p; try { p = J.jobFor(e, idx()) || null; if (p) kept(e, p); return p; } catch (x) { return null; } }; W._gcJobForEstimate.__jt = true; })();
wrapInv(); later(wrapInv, 4000); later(wrapInv, 12000);

/* ── look ── */
function css(){
  if (D.getElementById('gc-jt-css')) return; var st = D.createElement('style'); st.id = 'gc-jt-css'; var F = 'Inter,-apple-system,Arial,sans-serif';
  st.textContent = '.gc-jt-line{box-sizing:border-box;width:100%;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;margin:8px 0;font:14px ' + F + ';color:#111827;text-align:left}.gc-jt-line *,#gc-jt-co *,#gc-jt-fix *,.gc-jt-list *{box-sizing:border-box}'
  + '.gc-jt-line .row{display:flex;gap:10px;align-items:center}.gc-jt-line .cs{display:flex;gap:6px;flex:1 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none}.gc-jt-line .cs::-webkit-scrollbar{display:none}'
  + '.gc-jt-line .c{flex:1 0 auto;min-width:92px;max-width:210px;min-height:44px;text-align:left;border:1px solid #e5e7eb;border-radius:9px;background:#fff;padding:4px 9px;cursor:pointer;font:13px ' + F + ';color:#111827}.gc-jt-line .c b{display:block;font-weight:700;white-space:nowrap}.gc-jt-line .c small{display:block;font-size:12px;color:#6b7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gc-jt-line .c i{font-style:normal}'
  + '.gc-jt-line .ok i{color:#15803d}.gc-jt-line .miss{background:#fffbeb;border-color:#fcd34d}.gc-jt-line .miss i,.gc-jt-line .miss small{color:#92400e}.gc-jt-line .na b{color:#6b7280}'
  + '.gc-jt-line .go{flex:0 0 auto;min-height:44px;border:0;border-radius:10px;background:#15803d;color:#fff;font:800 14px ' + F + ';padding:8px 16px;cursor:pointer}.gc-jt-line.ph{margin:0 0 10px}.gc-jt-line.ph .row{flex-direction:column;align-items:stretch}.gc-jt-line.ph .go{min-height:52px;font-size:17px}.gc-jt-line.ph .cs{width:100%}'
  + '.gc-jt-line .n,#gc-jt-co .n,#gc-jt-fix .n,.gc-jt-list .n{font-size:13px;color:#4b5563;margin:6px 0 2px;line-height:1.4}.gc-jt-line .n.w{color:#92400e;font-weight:700}'
  + '.gc-jt-line .q,#gc-jt-co .q,#gc-jt-fix .q{margin-top:8px;padding-top:8px;border-top:1px solid #f3f4f6}.qh{font-weight:700;margin-bottom:6px}.er{display:flex;gap:8px;align-items:center;padding:6px 0;flex-wrap:wrap}.er .t,.op .t{flex:1 1 170px;min-width:0;overflow-wrap:anywhere}.er small,.op small{display:block;color:#6b7280;font-size:12.5px}'
  + '.gc-jt-line .b,#gc-jt-co .b,#gc-jt-fix .b,.gc-jt-list .b{min-height:44px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#111827;font:700 14px ' + F + ';padding:8px 14px;cursor:pointer}.gc-jt-line .b.pri,#gc-jt-co .b.pri,#gc-jt-fix .b.pri,.gc-jt-list .b.pri{background:#15803d;border-color:#15803d;color:#fff}#gc-jt-co .b:disabled,.gc-jt-list .b:disabled,.gc-jt-line .b:disabled{background:#f3f4f6;border-color:#e5e7eb;color:#6b7280;cursor:default}'
  + '.gc-jt-line .bs,#gc-jt-co .bs,#gc-jt-fix .bs,.gc-jt-list .bs{display:flex;flex-wrap:wrap;gap:8px}.gc-jt-line .tx,#gc-jt-co .tx,.gc-jt-list .tx{border:0;background:none;color:#1d4ed8;text-decoration:underline;font:600 13.5px ' + F + ';min-height:36px;padding:4px 2px;cursor:pointer}'
  + '#gc-jt-co{position:fixed;inset:0;z-index:100095;background:rgba(15,23,42,.45);display:flex;justify-content:center;font:15px/1.4 ' + F + ';color:#111827}#gc-jt-co .in{background:#f8fafc;width:100%;max-width:560px;height:100%;display:flex;flex-direction:column}#gc-jt-co header{display:flex;align-items:center;gap:10px;background:#fff;border-bottom:1px solid #e5e7eb;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px}#gc-jt-co header button{min-height:44px;border:0;background:none;color:#1d4ed8;font:700 16px ' + F + ';cursor:pointer;padding:0 6px}#gc-jt-co header b{display:block;font-size:18px}#gc-jt-co header small{color:#6b7280;overflow-wrap:anywhere}'
  + '#gc-jt-co .bd{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px}#gc-jt-co section{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px;margin:0 0 10px}#gc-jt-co h4{margin:0 0 8px;font-size:16.5px;display:flex;align-items:center;gap:8px}#gc-jt-co h4 i{font-style:normal;flex:0 0 26px;height:26px;border-radius:50%;background:#e5e7eb;color:#111827;font-size:14px;display:grid;place-items:center}#gc-jt-co section.ok h4 i{background:#15803d;color:#fff}'
  + '#gc-jt-co .sum{display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px;min-height:44px;border:0;background:#f8fafc;border-radius:10px;padding:8px 12px;font:15px ' + F + ';color:#111827;cursor:pointer;text-align:left}#gc-jt-co .sum span{color:#1d4ed8;font-size:13.5px}#gc-jt-co .list>div{display:flex;justify-content:space-between;gap:8px;padding:7px 12px;border-bottom:1px solid #f3f4f6}#gc-jt-co .list small{color:#6b7280;margin-left:6px}'
  + '#gc-jt-co .op,.gc-jt-list .op{border:1px solid #fcd34d;background:#fffbeb;border-radius:12px;padding:10px;margin:8px 0;display:flex;flex-direction:column;gap:8px}#gc-jt-co .bs.big{margin-top:10px}#gc-jt-co .bs.big .b{flex:1 1 100%;min-height:52px;font-size:16px}#gc-jt-co .bs.three .b{flex:1 1 30%;padding:8px 6px;font-size:15px}#gc-jt-co .op .bs .b{flex:1 1 40%}#gc-jt-co .op>.t{flex:0 0 auto}#gc-jt-co .done{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:10px;padding:10px 12px;font-weight:700;margin:8px 0}#gc-jt-co .done small{display:block;font-weight:500}'
  + '#gc-jt-co .docs label{display:flex;gap:10px;align-items:center;min-height:44px;border-bottom:1px solid #f3f4f6;overflow-wrap:anywhere}#gc-jt-co .docs input{width:22px;height:22px;flex:0 0 auto}#gc-jt-co .docs small{display:block;color:#6b7280;font-size:12.5px}#gc-jt-co .msg{border-radius:10px;padding:10px 12px;margin:0 0 10px;background:#ecfdf5;color:#065f46;font-weight:700}#gc-jt-co .msg.bad{background:#fffbeb;color:#92400e;border:1px solid #fcd34d}'
  + '#gc-jt-co .wy{display:flex;gap:8px;flex-wrap:wrap}#gc-jt-co .wy input,#gc-jt-co .fr input{flex:1 1 180px;width:100%;min-height:46px;border:1px solid #9ca3af;border-radius:10px;padding:8px 12px;font:16px ' + F + '}#gc-jt-co .fr{display:block;font-weight:700;font-size:14px;margin-top:8px}#gc-jt-co footer{background:#fff;border-top:1px solid #e5e7eb;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));text-align:center}#gc-jt-co footer .b{width:100%;min-height:54px;font-size:18px}#gc-jt-co footer small{display:block;color:#6b7280;margin-top:6px}'
  + '#gc-jt-fix{position:fixed;inset:0;z-index:100200;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center;font:15px/1.4 ' + F + ';color:#111827}#gc-jt-fix .in{background:#fff;width:100%;max-width:520px;border-radius:16px 16px 0 0;padding:12px 14px calc(16px + env(safe-area-inset-bottom,0px))}#gc-jt-fix header{display:flex;justify-content:space-between;align-items:center;font-size:17px}#gc-jt-fix header button{min-width:44px;min-height:44px;border:0;background:none;font-size:18px;cursor:pointer}@media(min-width:820px){#gc-jt-fix{align-items:center}#gc-jt-fix .in{border-radius:16px}#gc-jt-co{align-items:center}#gc-jt-co .in{height:min(92vh,900px);border-radius:16px;overflow:hidden}}'
  + '.gc-jt-list{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff;font:14px/1.4 ' + F + ';color:#111827;flex:0 0 auto;max-height:46vh;overflow-y:auto}.gc-jt-list h4{margin:0 0 4px;font-size:15px}.gc-jt-list .op{flex-direction:row;flex-wrap:wrap;align-items:center;background:#fff;border-color:#e5e7eb;margin:6px 0;padding:8px 10px}.gc-jt-list .op .t{flex:1 1 220px}.gc-jt-list .b{min-height:40px;font-size:13.5px;padding:6px 12px}'
  + '.gc-jt-home{display:block;width:100%;text-align:left;border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:8px 12px;margin:0 0 8px;font:13.5px/1.35 ' + F + ';color:#111827;cursor:pointer;min-height:44px}.gc-jt-home b{display:block}.gc-jt-home span{color:#6b7280;font-size:12.5px;overflow-wrap:anywhere}'
  + '#gc-jt-toast{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;max-width:92vw;background:#065f46;color:#fff;border-radius:12px;padding:11px 16px;font:700 14px ' + F + ';display:none}#gc-jt-toast.bad{background:#92400e}';
  (D.head || D.documentElement).appendChild(st);
}

W._gcJobTrail = { closeout: closeout, openOn: openOn, hold: hold, ready: ready, canSee: canSee, look: look, estSaved: estSaved, listHtml: listHtml, homeLine: homeLine, pmOwes: pmOwes, missing: missing, finish: finish, repaint: repaint, expenses: exp, stamp: J.stamp, core: J, idx: idx, save: save, invoices: function(pid){ away(); openTab(pid, 'invoices'); }, state: function(){ return Object.assign({}, CO, { docs: docList().map(function(i){ return i.name; }), ticked: ticked().length }); } };
later(function(){ repaint(false); }, 50);
(function first(n){ if (ready()) paid(); else if (n < 60) later(function(){ first(n + 1); }, 2000); })(0);   /* a job paid while this page was still loading: looked at once now */
})();
