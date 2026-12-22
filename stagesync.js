/* stagesync.js — patch STAGESYNC, the CRM side (the rule itself: /stagesync-core.js, shared with the portal server).
   · The progress % moves (📈 Update Progress, the job page, the desk editor, a schedule milestone — every caller of
     window._gcSetProjectPct): at once, the job's portal stage is worked out by the shared rule and saved on the job with the new %
     (project.stageSync = the stage now, so a later drag back to 0 % never moves it backward), a stage change is logged on the job
     (project.stageLog + the job's automation log) and a small note says what the customer now sees. Nothing is sent to anybody:
     no e-mail, no text, no portal notice (data-entry mode and the job's switches are untouched — only fields are saved).
   · A person's stage pick (🏠 Portal card / ✏️ Edit portal → "Stage the customer sees") is saved with the progress at that moment
     (portalStagePct) — it wins until the progress changes again.
   · "Automatic" in those pickers reads "Automatic — now: <stage>" (the same answer the portal gives).
   · Owner add-on: a 1-day grace before progress-triggered billing (the rule: stagesync-core.js graceOnMove). Progress rising past a
     draw milestone or 100 % saves project.billGrace; while it waits, the CRM's progress billing (the slider's draw / final invoice,
     the job-stage final invoice, the plan draws) is held for that job — nothing is drafted, no approval card, nothing reaches the
     portal or the customer. The job shows "100 % — final invoice goes out <when> · Undo / Send now / Hold". Below the point again =
     cancelled. When the time is up (checked on this computer's own copy — no cloud polling) the billing runs exactly as before.
   API: window.GCStageSyncCRM = { stage(p), ctx(p), autoLabel(p), pick(p, i), graceOf(pid), sendNow(pid), hold(pid), undo(pid),
     release(pid), wrapped(), stats() } */
(function(W){
'use strict';
if (W.GCStageSyncCRM) return;
var C = W.GCStageSync; if (!C) { try { console.warn('[GC] patch STAGESYNC needs /stagesync-core.js'); } catch (e) {} return; }
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var STATS = { moves: 0, changes: 0, saves: 0, errs: [] };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC STAGESYNC]', e); STATS.errs.push(String(e && e.message || e).slice(0, 160)); if (STATS.errs.length > 20) STATS.errs.shift(); } catch (x) {} }
function me(){ try { var u = typeof W._gcMeUser === 'function' && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} return 'CRM'; }
function proj(pid){ var l = arr(crm().projects); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === s(pid)) return l[i]; try { var cj = W._gcCurrentJob; if (cj && s(cj.id) === s(pid)) return cj; } catch (e) {} return null; }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId || r.project_id)); }
/* the portal's own invoice rules (netlify/functions/portal.js invFinal / invBalance) */
function invFinal(r){ return r.isFinal === true || r.final === true || /^final/i.test(s(r.drawType)) || /^final/i.test(s(r.draw)); }
function invPaid(r){ return /paid/.test(low(r.status)) && !/unpaid|partial/.test(low(r.status)) || r.paidInFull === true; }
function invBalance(r){
  if (invPaid(r)) return 0;
  if (r.openBalance != null && r.openBalance !== '' && isFinite(num(r.openBalance))) return num(r.openBalance);
  if (r.balance != null && r.balance !== '') return num(r.balance);
  var amt = num(r.amt != null ? r.amt : (r.amount != null ? r.amount : r.total));
  var paid = typeof r.paid === 'number' ? r.paid : num(r.amountPaid || r.paidAmount || r.partialPaid || r.paidAmt);
  return Math.max(0, amt - paid);
}
function ctx(p){
  var pid = s(p && p.id), c = crm();
  var invs = arr(c.invoices).concat(arr(c.invs)).filter(function(r, i, l){ return r && pidOf(r) === pid && (r.type === 'client' || !r.type) && r.deleted !== true && !/void|cancel|draft/i.test(s(r.status)) && l.indexOf(r) === i; });
  var finals = invs.filter(invFinal);
  return { finals: finals.length, finalOpen: finals.some(function(r){ return invBalance(r) > 0; }),
    openPunch: C.punchOpen(arr(c.punchlist).concat(arr(c.punch)), pid),
    proposals: arr(c.estimates).filter(function(e){ return e && pidOf(e) === pid; }).length };
}
function stage(p){ return p ? C.stageOf(p, ctx(p)) : null; }
function gcLike(p){ return low(p && p.portalStyle) === 'gc'; }
function nameFor(p, r){ return gcLike(p) ? r.gcName : r.name; }
function autoLabel(p){
  try { var q = Object.assign({}, p, { portalStage: '' }), r = C.stageOf(q, ctx(p)); return ' — now: ' + nameFor(p, r) + (!gcLike(p) && r.gcName !== r.name ? ' (GC portal: ' + r.gcName + ')' : ''); } catch (e) { return ''; }
}
function pick(p, i){ return C.onPick(p || {}, i, me()); }

/* the note (the job page's own toast when it is there; never a blocking box) */
function note(t){
  try { if (W._gcStageNote && typeof W._gcStageNote.alert === 'function') { W._gcStageNote.alert(t); return; } } catch (e) {}
  try {
    var el = D.getElementById('gcss-toast');
    if (!el) { el = D.createElement('div'); el.id = 'gcss-toast'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);max-width:min(92vw,520px);background:#14532d;color:#fff;padding:10px 14px;border-radius:10px;font:600 14px/1.35 system-ui,-apple-system,sans-serif;z-index:2147483000;box-shadow:0 6px 24px rgba(0,0,0,.25)'; D.body.appendChild(el); }
    el.textContent = t; el.style.display = 'block'; clearTimeout(el.__t); el.__t = ST.call(W, function(){ el.style.display = 'none'; }, 6000);
  } catch (e) {}
}

/* the progress moved: the stage, saved with the new % — at once */
function afterMove(p0, val, gp){
  var n = parseFloat(val); if (!p0 || !isFinite(n)) return null;
  var pct = Math.max(0, Math.min(100, Math.round(n)));
  if (C.pctOf(p0) === pct && p0.pct != null && p0.pct !== '') return null;
  STATS.moves++;
  var who = me(), res = C.onProgress(p0, pct, ctx(p0), who), patch = Object.assign({ pct: pct }, res.patch, gp || {});
  if (gp) graceNote(p0, gp.billGrace);
  if (res.changed) {
    STATS.changes++;
    var text = 'Portal stage: ' + nameFor(p0, res.before) + ' → ' + nameFor(p0, res.after) + ' (progress ' + pct + '%)';
    patch.autoLog = arr(p0.autoLog).slice(-49).concat([{ at: res.patch.stageSync.at, by: who, text: text }]);
    note('📍 ' + s(p0.name || 'Job') + ' — the customer portal now shows "' + nameFor(p0, res.after) + '" (progress ' + pct + '%). Nothing was sent.');
  }
  if (typeof W._gcxPatchJob !== 'function') return res;
  STATS.saves++;
  Promise.resolve(W._gcxPatchJob(s(p0.id), patch, 'portal stage (progress ' + pct + '%)')).catch(warn);
  return res;
}
/* ══ the 1-day billing grace ══ */
var GRACE = {}, RELEASING = {};   /* pid → billGrace as this computer knows it now (set before the save lands) */
function myEmail(){ try { var u = typeof W._gcMeUser === 'function' && W._gcMeUser(); if (u && u.email) return low(u.email); } catch (e) {} try { var j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null'); if (j && j.email) return low(j.email); } catch (e) {} return ''; }
function graceOf(pid){   /* the newer of this computer's own change and the job's saved copy (another computer may have released / held it) */
  var a = GRACE[s(pid)], p = proj(pid), b = p && p.billGrace && typeof p.billGrace === 'object' ? p.billGrace : null;
  if (!a) return b; if (!b) return a;
  return s(b.ts || b.endedAt || b.heldAt || b.at) >= s(a.ts || a.endedAt || a.heldAt || a.at) ? b : a;
}
function stamp(g){ g.ts = new Date().toISOString(); return g; }
function liveGrace(pid){ var g = graceOf(pid); return !!g && C.graceActive({ billGrace: g }, Date.now()); }
function milestones(p){ try { return typeof W._gcDrawMilestones === 'function' ? arr(W._gcDrawMilestones(p)) : []; } catch (e) { return []; } }
function graceMove(p0, val){
  var n = parseFloat(val); if (!p0 || !isFinite(n)) return null;
  var waiting = graceOf(p0.id), back = !!waiting && (waiting.state === 'wait' || waiting.state === 'hold') && n < C.pctOf(p0);   /* 12/22: Undo — going back always cancels an invoice that was waiting, even on a job billed at once */
  try { if (!back && W._gcPayTerms2 && W._gcPayTerms2.owns(p0)) return null; } catch (e) {}   /* patch PAYTERMS2 (owner 12/17): a person's drag bills at once (the customer portal in 2 minutes, Undo) — no 1-day grace */
  var to = Math.max(0, Math.min(100, Math.round(n))), from = C.pctOf(p0);
  var q = Object.assign({}, p0, { billGrace: graceOf(p0.id) || p0.billGrace });
  var gp = C.graceOnMove(q, from, to, { by: me(), email: myEmail(), milestones: milestones(p0) });
  if (gp) { stamp(gp.billGrace); GRACE[s(p0.id)] = gp.billGrace; STATS.grace = (STATS.grace || 0) + 1; }
  return gp;
}
function whenText(iso){ var d = new Date(iso); if (isNaN(d)) return ''; try { return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }); } catch (e) { return d.toLocaleString(); } }
function whatText(g){ return num(g.top) >= 100 || num(g.pct) >= 100 ? 'final invoice' : 'draw invoice (' + num(g.top || g.point) + '%)'; }
function graceLine(g){
  if (!g) return '';
  if (g.state === 'hold') return num(g.pct) + '% — ' + whatText(g) + ' on hold (nothing goes out until Send now)';
  if (g.state === 'wait') return num(g.pct) + '% — ' + whatText(g) + ' goes out ' + whenText(g.until);
  return '';
}
function canAct(pid){ try { if (W._gcJobInfo && typeof W._gcJobInfo.canEdit === 'function') return !!W._gcJobInfo.canEdit(pid); } catch (e) {} return true; }
function btns(pid){ return canAct(pid) ? '<button type="button" data-gs="undo" data-pid="' + esc(pid) + '">Undo</button><button type="button" data-gs="send" data-pid="' + esc(pid) + '">Send now</button><button type="button" data-gs="hold" data-pid="' + esc(pid) + '">Hold</button>' : ''; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var CSS = '.gcss-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#FFF7E6;border:1px solid #E8B44C;color:#5B3B00;border-radius:10px;padding:8px 10px;margin:8px 0;font:600 14px/1.35 system-ui,-apple-system,sans-serif}' +
  '.gcss-bar span{flex:1 1 200px}.gcss-bar button,#gcss-gt button{min-height:40px;padding:0 12px;border-radius:9px;border:1px solid #C9A04A;background:#fff;color:#5B3B00;font:700 14px system-ui,-apple-system,sans-serif;cursor:pointer}' +
  '#gcss-gt{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);width:min(94vw,560px);box-sizing:border-box;z-index:2147483001;box-shadow:0 8px 28px rgba(0,0,0,.22)}';
function css(){ if (D.getElementById('gcss-css')) return; var st = D.createElement('style'); st.id = 'gcss-css'; st.textContent = CSS; D.head.appendChild(st); }
function graceNote(p, g){
  if (!g) return;
  var t = g.state === 'cancelled' ? '↩ ' + s(p.name || 'Job') + ' — progress went back: the ' + whatText(g) + ' is cancelled (nothing went out).' : '⏳ ' + s(p.name || 'Job') + ' · ' + graceLine(g);
  try {
    css(); var el = D.getElementById('gcss-gt');
    if (!el) { el = D.createElement('div'); el.id = 'gcss-gt'; el.className = 'gcss-bar'; el.setAttribute('role', 'status'); el.setAttribute('data-gc-keep', '1'); D.body.appendChild(el); el.addEventListener('click', onClick); }
    el.innerHTML = '<span>' + esc(t) + '</span>' + (g.state === 'cancelled' ? '' : btns(p.id)) + '<button type="button" data-gs="x" aria-label="Close">✕</button>';
    el.style.display = 'flex'; clearTimeout(el.__t); el.__t = ST.call(W, function(){ el.style.display = 'none'; }, 15000);
  } catch (e) { warn(e); }
}
function save(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(s(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
function logged(p, text){ return arr(p.autoLog).slice(-49).concat([{ at: new Date().toISOString(), by: me(), text: text }]); }
function hold(pid){
  var p = proj(pid), g = graceOf(pid); if (!p || !g || !(g.state === 'wait' || g.state === 'hold')) return Promise.resolve(false);
  var ng = stamp(Object.assign({}, g, { state: 'hold', heldAt: new Date().toISOString(), heldBy: me() })); GRACE[s(pid)] = ng;
  note('⏸ ' + s(p.name) + ' — the ' + whatText(g) + ' is on hold. Nothing goes out until someone presses Send now.');
  return save(pid, { billGrace: ng, autoLog: logged(p, 'Billing on hold (' + whatText(g) + ')') }, 'billing grace: hold').then(paint);
}
function undo(pid){
  var g = graceOf(pid); if (!g || !(g.state === 'wait' || g.state === 'hold')) return false;
  if (typeof W._gcSetProjectPct === 'function') W._gcSetProjectPct(s(pid), num(g.from));   /* back below the point → cancelled by the rule */
  ST.call(W, paint, 300); return true;
}
/* the time is up / Send now: the billing runs exactly as it would have at the move (the slider's own path + the stage path) */
function release(pid, why){
  pid = s(pid); var p = proj(pid), g = graceOf(pid); if (!p || !g || !(g.state === 'wait' || g.state === 'hold') || RELEASING[pid]) return false;
  var ng = stamp(Object.assign({}, g, { state: 'released', endedAt: new Date().toISOString(), endedBy: me(), why: s(why) || 'grace over' }));
  GRACE[pid] = ng; RELEASING[pid] = 1; STATS.released = (STATS.released || 0) + 1;
  var pct = C.pctOf(p);
  save(pid, { billGrace: ng, autoLog: logged(p, 'Billing released (' + ng.why + '): ' + whatText(g) + ' at ' + pct + '%') }, 'billing grace: released');
  try {
    var fp = typeof W._gcFindProject === 'function' ? W._gcFindProject(pid) : null, keep = fp ? fp.pct : null;
    if (fp) fp.pct = num(g.from);   /* the slider's billing runs from the % before the move (this computer's copy only, for this call) */
    try { if (typeof W._gcSetProjectPct === 'function') W._gcSetProjectPct(pid, pct); } finally { if (fp && num(fp.pct) === num(g.from)) fp.pct = keep; }
    if (W._gcAut3 && typeof W._gcAut3.ensureDraws === 'function') { W._gcAut3.ensureDraws(pid, 'pct'); if (pct >= 100) W._gcAut3.ensureDraws(pid); }
  } catch (e) { warn(e); }
  finally { ST.call(W, function(){ delete RELEASING[pid]; }, 3000); }
  paint();
  return true;
}
function sendNow(pid){ var ok = release(pid, 'Send now — ' + me()); if (ok) note('▶ Billing released now — it goes through the usual approvals.'); return ok; }
function onClick(e){
  var b = e.target && e.target.closest && e.target.closest('[data-gs]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-gs'), pid = b.getAttribute('data-pid'), gt = D.getElementById('gcss-gt');
  if (a === 'x' || (gt && gt.contains(b))) { if (gt) gt.style.display = 'none'; }
  if (a === 'undo') undo(pid); else if (a === 'send') sendNow(pid); else if (a === 'hold') hold(pid);
}
/* the job page: the line above the tiles while the grace runs */
function paint(){
  try {
    var ov = D.getElementById('_gcJobDash'); if (!ov) return;
    var cj = W._gcCurrentJob, pid = cj && s(cj.id), g = pid ? graceOf(pid) : null, el = ov.querySelector('.gcss-bar[data-gs-bar]');
    var line = g && (g.state === 'wait' || g.state === 'hold') ? graceLine(g) : '';
    if (!line) { if (el) el.remove(); return; }
    css();
    if (!el) { el = D.createElement('div'); el.className = 'gcss-bar'; el.setAttribute('data-gs-bar', '1'); el.setAttribute('role', 'status'); el.addEventListener('click', onClick);
      var body = ov.querySelector('.gcfp-body') || ov.children[1] || ov, near = body.querySelector(':scope>.gcji-notes') || body.querySelector(':scope>.gcji-cc');
      if (near) { body.insertBefore(el, near.nextSibling); try { el.style.order = getComputedStyle(near).order; } catch (e) {} }   /* with the job's own notes (the page orders its blocks) */
      else body.insertBefore(el, body.firstChild); }
    var h = '<span>⏳ ' + esc(line) + '</span>' + btns(pid);
    if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
  } catch (e) { warn(e); }
}
/* the switch the billing asks: held for a job in its grace (the slider's draw / final, the stage final invoice, the plan draws) */
function wrapGate(){
  var f = W._gcAutoGate; if (typeof f !== 'function' || f.__gcSS) return;
  var w = function(key, count, names){
    if ((key === 'progress_autodraw' || key === 'job_stages') && Array.isArray(names) && names.length) {
      var l = arr(crm().projects);
      for (var i = 0; i < names.length; i++) { var nm = s(names[i]); if (!nm) continue;
        for (var j = 0; j < l.length; j++) { var p = l[j]; if (!p || (s(p.id) !== nm && s(p.name) !== nm)) continue;
          if (!RELEASING[s(p.id)] && liveGrace(p.id)) { STATS.heldCalls = (STATS.heldCalls || 0) + 1; return false; } } }
    }
    return f.apply(this, arguments);
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcSS = true; W._gcAutoGate = w;
}
/* the time is up: this computer's own copy, once a minute (no cloud call) — the person who started it releases it; anyone who may
   edit the job after a 2-hour slack (so two computers do not both bill) */
function tick(){
  try {
    if (D.hidden) return;
    var now = Date.now(), mine = myEmail();
    arr(crm().projects).forEach(function(p){
      if (!p || RELEASING[s(p.id)]) return; var g = graceOf(p.id); if (!g || g.state !== 'wait' || now < Date.parse(g.until || 0)) return;
      if (C.quiet(now)) return;   /* never in the customer quiet hours */
      if ((g.byEmail && low(g.byEmail) === mine) || (now - Date.parse(g.until) > 2 * 3600e3 && canAct(p.id))) release(p.id, 'grace over');
    });
    paint();
  } catch (e) { warn(e); }
}
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, tick, 60000);
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ if (D.getElementById('_gcJobDash')) paint(); }, 2000);   /* the job page line (this page only) */

var inside = 0;
function wrap(){
  wrapGate();
  var f = W._gcSetProjectPct; if (typeof f !== 'function' || f.__gcSS) return !!f;
  var w = function(pid, val){
    if (inside || RELEASING[s(pid)]) return f.apply(this, arguments);   /* ours wrapped twice / a grace release re-running the billing */
    var p0 = null; try { p0 = proj(pid); p0 = p0 ? JSON.parse(JSON.stringify(p0)) : null; } catch (e) { p0 = null; }
    var gp = null; try { gp = graceMove(p0, val); } catch (e) { warn(e); }   /* BEFORE the billing inside asks its switch */
    inside++;
    try { return f.apply(this, arguments); }
    finally { inside--; try { afterMove(p0, val, gp); } catch (e) { warn(e); } }   /* even when a draw-invoice step inside throws */
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcSS = true; W._gcSetProjectPct = w;
  return true;
}
/* the progress writer is there before this file in index.html; later patches wrap it again (theirs call ours) — a few local
   retries cover a page where it arrives late (no network, no polling of the cloud) */
[0, 1500, 5000, 15000].forEach(function(ms){ ST.call(W, wrap, ms); });

W.GCStageSyncCRM = { stage: stage, ctx: ctx, autoLabel: autoLabel, pick: pick, afterMove: afterMove, graceOf: graceOf, graceLine: graceLine, graceHeld: function(pid){ return !RELEASING[s(pid)] && liveGrace(pid); }, sendNow: sendNow, hold: hold, undo: undo, release: release, tick: tick,
  wrapped: function(){ var f = W._gcSetProjectPct, g = W._gcAutoGate; return !!(f && f.__gcSS && g && g.__gcSS); }, stats: function(){ return JSON.parse(JSON.stringify(STATS)); } };
try { console.log('[GC] patch STAGESYNC: the progress % moves the portal stage (one rule with the portal) — GCStageSyncCRM.stage(p)'); } catch (e) {}
})(window);
