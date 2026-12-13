/* ============================================================================
   GrayCo — the time clock's JOB PICKER (patch COSTCODES, labor): which job each person's clocked time goes to.
   · On clock-in (the automatic one on load, or ⏱ in GrayCo Field) today's punch gets its first job: the job picked on the ⏱
     tile, else the job the person is on today's schedule for. Its labor code comes from that schedule entry's trade (the
     server falls back to the person's default code; a PM can change any of it on the job's 💲 Cost codes → Assign).
   · "⏱ On: <job> · Switch" (bottom left, desktop and phone) → pick another job: the current job's time ends now and the new
     one starts now — still ONE punch for the day (punch.jobSegs = [{ pid, at, code, by }]), so payroll hours do not change.
     "No job" (shop / office / driving) is a choice too. Old punches without a job stay unassigned.
   · Nothing about pay is here: rates are never read or shown on this page; the $ is worked out on the server.
   · Clocking out (owner 12/13: closing or reloading the app no longer clocks anyone out): "⏹ Clock out for today" on the ⏱
     sheet, the field app's ⏱ "Clock out" tile (ends the Site Book day too), a texted "out" (TEXTOUT), or the automatic end-of-day clock-out on the server (STAYIN, hourly people, every 2 min).
     The safety net for anything left open: a person's own punch still open from an earlier day is closed at 5:00 PM (or at its
     clock-in if that was later) the next time they open the app, marked autoOut + needsReview for the office (🕐 Timesheets).
   · No timer and no polling: the punch is looked at when the page loads (two one-shot checks), on clock-in, when the page
     comes back into view, and when the person taps. No alert / confirm / prompt.
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_COSTCODES_LABOR__) return; W.__GC_PATCH_COSTCODES_LABOR__ = true;
var D = W.document, C = W._gcCostCodesCore; if (!C) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC COSTCODES labor]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function TC(){ return W._gcTimeClock || null; }
function me(){ try { return s(TC() && TC().user()); } catch (e) { return ''; } }
function meU(){ try { return W._gcMeNow || {}; } catch (e) { return {}; } }
function today(){ try { return TC().today(); } catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); } }
function nowHM(){ try { return TC().nowHM(); } catch (e) { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } }
function toMin(hm){ var m = /^(\d{1,2}):(\d{2})/.exec(s(hm)); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function jobName(pid){ var p = proj(pid); return p ? (s(p.name) || s(p.address) || 'Job') : (pid ? 'a job' : 'No job'); }
/* the time clock's own rule: PMs and commission people have no time sheet */
function myRec(){ var n = low(me()); return arr(crm().users).filter(function(u){ return low(u.name) === n || low(u.email).split('@')[0] === n; })[0] || meU() || {}; }
function clocked(){ var u = myRec(), r = low(u.role); return !!me() && !(/pm|project manager|commission|owner/.test(r) || /^(commission|owner)$/.test(low(u.payType))); }   /* + owners: their time is never costed */
var DEAD = /lost|cancel|dead|declin|deleted|void|archiv|completed?|closed|done|finished|paid/i;
function liveJob(p){ return p && p.deleted !== true && p.archived !== true && !DEAD.test(low(p.status)); }

/* ── today's schedule: the entries I am on ── */
function names(v){ var o = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (!x) return; if (typeof x === 'object') o.push(low(x.name), low(x.email)); else o.push(low(x)); }); return o.join(' | '); }
function schedMine(){
  var t = today(), n = low(me()), e = low(meU().email), L = arr(crm().schedule);
  try { if (typeof W._gcSchedVisible === 'function') L = arr(W._gcSchedVisible(L)); } catch (x) {}
  if (!n) return [];
  return L.filter(function(x){
    if (x.deleted) return false;
    var d = s(x.date), a = s(x.start || x.startDate).slice(0, 10) || d, b = s(x.end || x.endDate).slice(0, 10) || a;
    if (!(d ? d.slice(0, 10) === t : (a && a <= t && t <= b))) return false;
    if (!s(x.pid || x.projectId || x.jobId)) return false;
    var who = names([x.assignee, x.who, x.crew, x.people, x.schedFor, x.assignees, x.assignedTo, x.workers]);
    return who.indexOf(n) >= 0 || (!!e && who.indexOf(e) >= 0);
  });
}
function schedPid(){ var m = schedMine(); return m.length ? s(m[0].pid || m[0].projectId || m[0].jobId) : ''; }
/* the code a job's time starts with: that day's schedule entry's trade (else blank — the server uses the person's default) */
function codeFor(pid){
  var d = null; try { d = W._gcCostCodes && W._gcCostCodes.doc ? W._gcCostCodes.doc() : null; } catch (e) {}
  if (!d) return '';
  var row = schedMine().filter(function(x){ return s(x.pid || x.projectId || x.jobId) === s(pid); })[0];
  if (!row) return '';
  return C.suggest([row.trade, row.title, row.task, row.desc, row.description, row.type].filter(Boolean).join(' '), d) || '';
}
/* the jobs to pick from: today's schedule first, then the person's jobs (GrayCo Field's own list), then any job they may open */
function choices(q){
  var out = [], seen = {}, add = function(pid, tag){ pid = s(pid); if (!pid || seen[pid]) return; var p = proj(pid); if (!p || !liveJob(p)) return; seen[pid] = 1; out.push({ pid: pid, name: jobName(pid), tag: tag }); };
  schedMine().forEach(function(x){ add(x.pid || x.projectId || x.jobId, 'on today\'s schedule'); });
  try { var J = W._gcField && W._gcField.jobs ? W._gcField.jobs() : null; if (J && !J.company) arr(J.list).slice(0, 20).forEach(function(p){ add(p.id, 'your job'); }); } catch (e) {}
  var n = low(me());   /* the jobs that name the person (PM / super / foreman / crew) */
  if (n) arr(crm().projects).forEach(function(p){ if (out.length < 25 && names([p.pm, p.apm, p.assistantPm, p.superintendent, p.superName, p.super, p.foreman, p.crew, p.crewMembers, p.crewNames, p.laborers]).split(' | ').indexOf(n) >= 0) add(p.id, 'your job'); });
  if (q) {
    var u = meU(), qq = low(q);
    arr(crm().projects).forEach(function(p){
      if (out.length > 40 || !liveJob(p) || low(s(p.name) + ' ' + s(p.address)).indexOf(qq) < 0) return;
      var ok = false; try { ok = typeof W._gcCanSeeProject === 'function' ? !!W._gcCanSeeProject(u, p) : false; } catch (e) {}
      if (ok) add(p.id, '');
    });
    out = out.filter(function(c){ return low(c.name).indexOf(qq) >= 0 || low((proj(c.pid) || {}).address).indexOf(qq) >= 0; });
  }
  return out;
}

/* ── today's punch (the time clock's own list and save) ── */
function isMine(r){ return r && r.user === me() && r.date === today() && !r.manual && !r.emergency; }
function getPunch(){
  if (!TC() || !me()) return Promise.resolve(null);
  return Promise.resolve().then(function(){ return TC().list(); }).then(function(l){ l = Array.isArray(l) ? l : []; return { list: l, rec: l.filter(isMine)[0] || null }; }, function(){ return null; });
}
function curSeg(rec){ var L = arr(rec && rec.jobSegs); return L.length ? L[L.length - 1] : null; }
var BUSY = false;
/* change today's punch: fn(rec) → true to save */
function change(fn){
  if (BUSY) return Promise.resolve(false); BUSY = true;
  return getPunch().then(function(g){
    if (!g || !g.rec) return false;
    var rec = g.rec; if (!fn(rec)) return false;
    rec.updatedAt = rec.savedAt = new Date().toISOString();
    return Promise.resolve(TC().save(g.list)).then(function(){ return rec; });
  }).catch(function(e){ warn(e); return false; }).then(function(r){ BUSY = false; return r; });
}
/* the first job of the day (the ⏱ tile's job, else today's schedule) — only on a punch that has no job yet */
var HINT = { pid: '', at: 0 };
function ensureFirst(){
  if (!clocked()) return Promise.resolve(null);
  return change(function(rec){
    if (rec.clockOut || arr(rec.jobSegs).length || rec.jobPickDone) return false;
    var pid = HINT.pid && Date.now() - HINT.at < 120e3 ? HINT.pid : schedPid();
    if (!pid) return false;
    rec.jobSegs = [{ pid: pid, at: s(rec.clockIn) || nowHM(), code: codeFor(pid), by: HINT.pid === pid ? 'clock-in' : 'schedule' }];
    return true;
  }).then(function(r){ if (r) toast('⏱ Clocked in on ' + jobName(curSeg(r).pid) + '. Tap ⏱ at the bottom to switch jobs.'); paintPill(); return r; });
}
/* a punch of mine still open from an earlier day: closed at 5 PM on this open, for the office to check (never deleted).
   Yesterday's is left to the server's own end-of-day run until 7 AM (it knows the last activity). */
function closeStale(){
  var u = me(); if (!u || !TC()) return Promise.resolve(0);
  var t0 = today(), y = (function(){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t0); if (!m) return ''; var d = new Date(+m[1], +m[2] - 1, +m[3] - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  var early = toMin(nowHM()) < 7 * 60, n = 0;
  return Promise.resolve().then(function(){ return TC().list(); }).then(function(l){
    l = Array.isArray(l) ? l : [];
    var at = new Date().toISOString();
    l.forEach(function(r){
      if (!r || r.user !== u || r.manual || r.emergency || r.outByText || !s(r.clockIn) || s(r.clockOut) || !s(r.date) || r.date >= t0) return;
      if (early && r.date === y) return;
      var inM = toMin(r.clockIn);
      r.clockOut = isFinite(inM) && inM > 17 * 60 ? s(r.clockIn) : '17:00';
      r.autoOut = true; r.needsReview = true; r.autoOutBy = 'next-open';
      r.autoOutWhy = 'no clock-out — closed at ' + r.clockOut + ' when the app was next opened (office: please check the time)';
      r.updatedAt = r.savedAt = at; n++;
    });
    if (!n) return 0;
    return Promise.resolve(TC().save(l)).then(function(){ toast('⏱ ' + (n === 1 ? 'An earlier day was' : n + ' earlier days were') + ' still clocked in — closed at 5:00 PM and sent to the office to check.'); return n; });
  }).catch(function(e){ warn(e); return 0; });
}
function clockOut(){
  var at = nowHM();
  return change(function(rec){ if (rec.clockOut) return false; rec.clockOut = at; rec.clockOutBy = 'tap'; return true; })
    .then(function(r){ if (r) toast('⏹ Clocked out at ' + at + '.'); else toast('Not saved — your time sheet is not ready yet. Try again in a moment.', true); paintPill(); return r; });
}
/* the field ⏱ "Clock out" tile: end the Site Book day on that job and close today's punch, one toast */
function tileOut(pid){
  var ended = false;
  try { var sb = W._gcRP && W._gcRP.site && W._gcRP.site(); if (sb && sb.day && sb.day.end) ended = !!sb.day.end(s(pid), {}); } catch (e) { warn(e); }
  var at = nowHM();
  change(function(rec){ if (rec.clockOut) return false; rec.clockOut = at; rec.clockOutBy = 'tap'; return true; }).then(function(r){
    toast(r ? '⏹ Clocked out at ' + at + (ended ? ' — day ended on ' + jobName(pid) + '.' : '.') : ended ? '⏹ Day ended on ' + jobName(pid) + ' — you were already clocked out.' : 'Not saved — try again in a moment.', !r && !ended);
    paintPill(); try { if (W._gcField && W._gcField.render) W._gcField.render(); } catch (e) {}
  });
  return true;
}
function switchTo(pid){
  var at = nowHM(), done = '';
  return change(function(rec){
    if (rec.clockOut) { done = 'out'; return false; }
    var L = arr(rec.jobSegs).slice(), cur = L.length ? L[L.length - 1] : null;
    if (cur && s(cur.pid) === s(pid)) { done = 'same'; return false; }
    var a = toMin(at), inM = toMin(rec.clockIn); if (isFinite(inM) && a < inM) at = s(rec.clockIn);
    var seg = { pid: s(pid), at: at, code: pid ? codeFor(pid) : '', by: 'switch' };
    if (cur && s(cur.at) === at) L[L.length - 1] = seg; else L.push(seg);
    rec.jobSegs = L.slice(-40); rec.jobPickDone = true;   /* time before the first pick stays "no job" */
    return true;
  }).then(function(r){
    if (r) toast(pid ? '⏱ Now on ' + jobName(pid) + ' since ' + at + '.' : '⏱ Now on no job (shop / office) since ' + at + '.');
    else if (done === 'out') toast('You are clocked out for today — ask the office to fix your time sheet.', true);
    else if (done === 'same') toast('You are already on that job.');
    else toast('Not saved — your time sheet is not ready yet. Try again in a moment.', true);
    paintPill(); return r;
  });
}

/* ── look ── */
function css(){
  if (D.getElementById('gccl-css')) return;
  var st = D.createElement('style'); st.id = 'gccl-css';
  st.textContent = [
    '#gccl-pill{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:99990;display:flex;align-items:center;gap:6px;max-width:calc(100vw - 32px);box-sizing:border-box;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:999px;padding:7px 12px;font:600 13px Inter,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.15);cursor:pointer}',
    '#gccl-pill b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px}#gccl-pill .sw{color:#15803d;white-space:nowrap}#gccl-pill.none{border-color:#f59e0b;background:#fffbeb}',
    '.gccl-ov{position:fixed;inset:0;z-index:2147483600;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,Arial,sans-serif;color:#111827}',
    '.gccl-box{background:#fff;width:100%;max-width:480px;max-height:86vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box;box-shadow:0 -10px 40px rgba(0,0,0,.25)}',
    '@media (min-width:641px){.gccl-ov{align-items:center}.gccl-box{border-radius:14px}}',
    '.gccl-box h3{margin:0 0 4px;font-size:17px}.gccl-mut{color:#6b7280;font-size:12px}.gccl-now{background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px}',
    '.gccl-job{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;border:1px solid #e5e7eb;background:#fff;border-radius:10px;padding:11px 12px;margin:0 0 6px;font:600 14px Inter,Arial,sans-serif;color:#111827;cursor:pointer}',
    '.gccl-job:hover{background:#f9fafb}.gccl-job.on{border-color:#15803d;background:#f0fdf4}.gccl-job small{color:#6b7280;font-weight:600;font-size:11px;white-space:nowrap}',
    '.gccl-q{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #d1d5db;border-radius:9px;font:14px Inter,Arial,sans-serif;margin:4px 0 8px}',
    '.gccl-btn{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:8px 14px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}',
    '.gccl-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483646;background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gccl-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}',
    '@media (max-width:640px){#gccl-pill{bottom:calc(84px + env(safe-area-inset-bottom,0px))}}'
  ].join('\n');
  D.head.appendChild(st);
}
function toast(msg, bad){ try { css(); var t = D.createElement('div'); t.className = 'gccl-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }

/* the pill: only for a person with a time sheet whose punch today is open */
var PILL = { rec: null };
function paintPill(){
  if (!D.body) return;
  var old = D.getElementById('gccl-pill');
  if (!clocked()) { if (old) old.remove(); return; }
  getPunch().then(function(g){
    var rec = g && g.rec, el = D.getElementById('gccl-pill');
    PILL.rec = rec;
    if (!rec || rec.clockOut) { if (el) el.remove(); return; }
    css();
    var cur = curSeg(rec), on = cur && cur.pid;
    var html = '⏱ <span>' + (cur ? 'On:' : '') + '</span><b>' + esc(cur ? (on ? jobName(cur.pid) : 'No job (shop / office)') : 'Which job are you on?') + '</b><span class="sw">· ' + (cur ? 'Switch' : 'Pick') + '</span>';
    if (!el) { el = D.createElement('button'); el.type = 'button'; el.id = 'gccl-pill'; el.setAttribute('aria-label', 'Time clock: the job you are on'); D.body.appendChild(el); }
    if (el.__h !== html) { el.innerHTML = html; el.__h = html; }
    el.className = cur ? '' : 'none';
  });
}

/* the sheet */
var SV = { q: '' };
function openSheet(){
  if (!clocked()) return null;
  try { if (W._gcCostCodes && W._gcCostCodes.load) W._gcCostCodes.load(); } catch (e) {}
  css();
  var old = D.getElementById('gccl-sheet'); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gccl-ov'; ov.id = 'gccl-sheet'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = '<div class="gccl-box"></div>';
  ov.addEventListener('mousedown', function(e){ if (e.target === ov) ov.remove(); });
  D.body.appendChild(ov); SV.q = '';
  paintSheet();
  return ov;
}
function paintSheet(){
  var ov = D.getElementById('gccl-sheet'); if (!ov) return;
  getPunch().then(function(g){
    var rec = g && g.rec, box = ov.querySelector('.gccl-box'); if (!box) return;
    var h = '<div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1">⏱ Which job are you on?</h3><button type="button" class="gccl-btn" data-gcclclose="1">✕</button></div>';
    if (!rec) { box.innerHTML = h + '<div class="gccl-now" style="background:#fffbeb;border-color:#fcd34d">You are not clocked in today.</div>'; return; }
    if (rec.clockOut) { box.innerHTML = h + '<div class="gccl-now" style="background:#fffbeb;border-color:#fcd34d">You clocked out at ' + esc(rec.clockOut) + '. To change today\'s time, ask the office.</div>'; return; }
    var L = arr(rec.jobSegs), cur = L.length ? L[L.length - 1] : null;
    h += '<div class="gccl-now">' + (cur ? 'Since <b>' + esc(cur.at) + '</b> on <b>' + esc(cur.pid ? jobName(cur.pid) : 'no job (shop / office)') + '</b>' : 'Clocked in at <b>' + esc(rec.clockIn) + '</b> — no job picked yet.')
      + (L.length > 1 ? '<div class="gccl-mut" style="margin-top:4px">Today: ' + L.map(function(x){ return esc(x.at) + ' ' + esc(x.pid ? jobName(x.pid) : 'no job'); }).join(' → ') + '</div>' : '') + '</div>';
    h += '<div class="gccl-mut">Tap the job you are on now — your time on the last one ends now.</div>';
    h += '<input class="gccl-q" data-gcclq="1" placeholder="🔎 Find another job" value="' + esc(SV.q) + '" aria-label="Find a job">';
    var list = choices(SV.q);
    h += list.map(function(c){ var on = cur && s(cur.pid) === c.pid; return '<button type="button" class="gccl-job' + (on ? ' on' : '') + '" data-gccljob="' + esc(c.pid) + '"><span>' + esc(c.name) + '</span><small>' + (on ? '✓ now' : esc(c.tag)) + '</small></button>'; }).join('');
    if (!list.length) h += '<div class="gccl-mut" style="margin:6px 0 10px">' + (SV.q ? 'No job matches.' : 'You are not on today\'s schedule — search for the job above.') + '</div>';
    h += '<button type="button" class="gccl-job' + (cur && !cur.pid ? ' on' : '') + '" data-gccljob=""><span>🏠 No job (shop / office / driving)</span><small>' + (cur && !cur.pid ? '✓ now' : '') + '</small></button>';
    h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;border-top:1px solid #e5e7eb;padding-top:12px"><span class="gccl-mut">Closing the app keeps you clocked in.</span><button type="button" class="gccl-btn" data-gccltout="1" style="border-color:#dc2626;color:#991b1b">⏹ Clock out for today</button></div>';
    var foc = D.activeElement && D.activeElement.hasAttribute && D.activeElement.hasAttribute('data-gcclq');
    box.innerHTML = h;
    if (foc) { var qi = box.querySelector('[data-gcclq]'); if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} } }
  });
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('#gccl-pill,[data-gcclclose],[data-gccljob],[data-gccltout]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (b.id === 'gccl-pill') { openSheet(); return; }
  var ov = b.closest('.gccl-ov');
  if (b.hasAttribute('data-gcclclose')) { if (ov) ov.remove(); return; }
  if (b.hasAttribute('data-gccltout')) { clockOut().then(function(r){ if (r && ov) ov.remove(); }); return; }
  var pid = b.getAttribute('data-gccljob');
  switchTo(pid).then(function(r){ if (r && ov) ov.remove(); else paintSheet(); });
}, true);
D.addEventListener('input', function(e){ var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-gcclq')) { SV.q = t.value; paintSheet(); } }, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape') { var o = D.getElementById('gccl-sheet'); if (o) o.remove(); } });

/* ── hooks: clock-in (the window function the ⏱ tile calls), the ⏱ tile's job, page back in view ── */
function afterClockIn(){ later(function(){ ensureFirst(); }, 600); }
function hook(){
  var ok = true;
  var f = W._gcClockInNow;
  if (typeof f === 'function') { if (!f.__gcccLab) { var w = function(){ var r = f.apply(this, arguments); Promise.resolve(r).then(afterClockIn, afterClockIn); return r; }; Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__gcccLab = true; W._gcClockInNow = w; } } else ok = false;
  var T = W._gcFieldTools;
  if (T && typeof T.run === 'function') { if (!T.run.__gcccLab) { var r0 = T.run; T.run = function(id, pid){ if (id === 'day' && pid) { HINT = { pid: s(pid), at: Date.now() }; afterClockIn(); } return r0.apply(this, arguments); }; T.run.__gcccLab = true; } } else ok = false;
  return ok;
}
var tries = 0;
function boot(){ var ok = hook(); if (!ok && ++tries < 20) later(boot, 1500); }
later(boot, 300);
/* the automatic clock-in runs ~8 s after load: look at the punch twice after that (one-shot, not a poll) */
later(function(){ closeStale().then(ensureFirst); }, 11000);
later(function(){ closeStale().then(ensureFirst); }, 26000);
D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') { closeStale().then(ensureFirst); } });

W._gcClockJob = { open: openSheet, clockOut: clockOut, tileOut: tileOut, closeStale: closeStale, paint: paintPill, switchTo: switchTo, ensure: ensureFirst, choices: choices, schedPid: schedPid, punch: function(){ return getPunch().then(function(g){ return g && g.rec ? JSON.parse(JSON.stringify(g.rec)) : null; }); } };
try { console.log('[GC] ⏱ Time-clock job picker (patch COSTCODES) — _gcClockJob.open()'); } catch (e) {}
})(window);
