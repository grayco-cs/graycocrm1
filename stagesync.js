/* stagesync.js — patch STAGESYNC, the CRM side (the rule itself: /stagesync-core.js, shared with the portal server).
   · The progress % moves (📈 Update Progress, the job page, the desk editor, a schedule milestone — every caller of
     window._gcSetProjectPct): at once, the job's portal stage is worked out by the shared rule and saved on the job with the new %
     (project.stageSync = the stage now, so a later drag back to 0 % never moves it backward), a stage change is logged on the job
     (project.stageLog + the job's automation log) and a small note says what the customer now sees. Nothing is sent to anybody:
     no e-mail, no text, no portal notice (data-entry mode and the job's switches are untouched — only fields are saved).
   · A person's stage pick (🏠 Portal card / ✏️ Edit portal → "Stage the customer sees") is saved with the progress at that moment
     (portalStagePct) — it wins until the progress changes again.
   · "Automatic" in those pickers reads "Automatic — now: <stage>" (the same answer the portal gives).
   API: window.GCStageSyncCRM = { stage(p), ctx(p), autoLabel(p), pick(p, i), wrapped(), stats() } */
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
function afterMove(p0, val){
  var n = parseFloat(val); if (!p0 || !isFinite(n)) return null;
  var pct = Math.max(0, Math.min(100, Math.round(n)));
  if (C.pctOf(p0) === pct && p0.pct != null && p0.pct !== '') return null;
  STATS.moves++;
  var who = me(), res = C.onProgress(p0, pct, ctx(p0), who), patch = Object.assign({ pct: pct }, res.patch);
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
var inside = 0;
function wrap(){
  var f = W._gcSetProjectPct; if (typeof f !== 'function' || f.__gcSS) return !!f;
  var w = function(pid, val){
    if (inside) return f.apply(this, arguments);   /* a later patch wrapped ours and we wrapped again: the stage once per move */
    var p0 = null; try { p0 = proj(pid); p0 = p0 ? JSON.parse(JSON.stringify(p0)) : null; } catch (e) { p0 = null; }
    inside++;
    try { return f.apply(this, arguments); }
    finally { inside--; try { afterMove(p0, val); } catch (e) { warn(e); } }   /* even when a draw-invoice step inside throws */
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcSS = true; W._gcSetProjectPct = w;
  return true;
}
/* the progress writer is there before this file in index.html; later patches wrap it again (theirs call ours) — a few local
   retries cover a page where it arrives late (no network, no polling of the cloud) */
[0, 1500, 5000, 15000].forEach(function(ms){ ST.call(W, wrap, ms); });

W.GCStageSyncCRM = { stage: stage, ctx: ctx, autoLabel: autoLabel, pick: pick, afterMove: afterMove,
  wrapped: function(){ var f = W._gcSetProjectPct; return !!(f && f.__gcSS); }, stats: function(){ return JSON.parse(JSON.stringify(STATS)); } };
try { console.log('[GC] patch STAGESYNC: the progress % moves the portal stage (one rule with the portal) — GCStageSyncCRM.stage(p)'); } catch (e) {}
})(window);
