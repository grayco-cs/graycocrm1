/* ============================================================================
   GrayCo CRM — SUB & BID PORTAL OWNER DECISIONS (patch SUBREVIEW, owner 12/14).   /subreview.js (loaded by index.html, defer)

   1. Sub pay rule: an invoice in by Wednesday is paid the NEXT week's Friday (the CRM's rule, the server's _lib/subinv.js and the sub
      portal agree). Only an ADMIN (by role) can move ONE invoice up to the same-week Friday (📅 Pay date by hand / ⚡ Pay ASAP) — it
      is logged on the invoice (payOverLog / asapBy) as before. window._gcSubPayEarlyOk(inv, date) answers "may this person?".
   2. An expired insurance certificate (COI) while the sub is on an ACTIVE job: the Friday pay list holds the check
      (window._gcSubPayHold) and the job page shows a red banner to the PM; an admin can override it for that sub and that expiry date
      (portal-access s-sub-hold, logged). New schedule dates for that sub are refused by the server (sub portal + the PM's approve / pick).
   7. Lien waivers per job (OFF by default; meant for commercial jobs): the PM of the job or an admin turns it on in the job's
      "📝 Sub lien waivers" box; on such a job the check waits until the waiver for that invoice is signed in the sub's portal.
   8. 🏆 Award a sub bid: admin, estimator, and the PM on their own job (the server decides — bid-hub canAward; this only shows the
      button for the jobs the server listed in me.canAwardJobs).
   No new cloud polling: the holds list is read once when a job page first needs it (and after an override). Gate by role, never a name.
   ========================================================================== */
(function(){
'use strict';
if (window.__GC_SUBREVIEW__) return; window.__GC_SUBREVIEW__ = true;
var W = window, D = document, FN = '/.netlify/functions/portal-access';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function crm(){ return W._crm || {}; }
function todayC(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function me(){
  try { if (typeof W._gcMeUser === 'function') { var u0 = W._gcMeUser(); if (u0) return u0; } } catch (e) {}
  var e2 = ''; try { e2 = low(localStorage.getItem('grayco_user')); } catch (x) {}
  return arr(crm().users).filter(function(u){ return e2 && (low(u.email) === e2 || low(u.name) === e2); })[0] || {};
}
function isAdmin(){ var u = me(); return /^admin/i.test(s(u.role)) || low(u.payType) === 'owner'; }
var PM_RX = /project\s*manager|\bpm\b|\bapm\b|senior\s*pm/i, FIELD_RX = /superintendent|\bsuper\b|foreman|field|crew|laborer|technician|\btech\b|helper/i;
function pmRole(){ var u = me(), t = low(s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile)); return PM_RX.test(t) && !(FIELD_RX.test(t) && !/project\s*manager/i.test(t)); }
/* the PM of THIS job: by role + the job's PM assignment (its pmEmail, or its pm field = my own people-list name) — never a hard-coded name */
function isJobPm(p){
  if (!p || !pmRole()) return false;
  var u = me(), e = low(u.email), n = low(u.name);
  return (!!e && [p.pmEmail, p.projectManagerEmail].some(function(x){ return low(x) === e; })) || (!!n && [p.pm, p.projectManager, p.pmName].some(function(x){ return low(x) === n; }));
}
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function subsAll(){ return arr(crm().subs).concat(arr(crm().vendors)); }
function subOf(id, name){ var n = low(name); return subsAll().filter(function(x){ return (id && s(x.id) === s(id)); })[0] || subsAll().filter(function(x){ return n && (low(x.name) === n || low(x.company) === n); })[0] || null; }

/* ── 1. the pay rule: earlier than the rule = an admin's call ── */
function ruleDate(iv){
  if (!iv) return '';
  try { if (W._gcPayOver && W._gcPayOver.ruleOf) { var r = day(W._gcPayOver.ruleOf(iv)); if (r) return r; } } catch (e) {}
  try { if (W._gcPayDateFor) return day(W._gcPayDateFor(iv.recvDate || iv.date).payDate); } catch (e) {}
  return '';
}
W._gcSubPayEarlyOk = function(iv, date){ var d = day(date), r = ruleDate(iv); if (!d || !r || d >= r) return true; return isAdmin(); };

/* ── 2. expired COI on an active job ── */
function coiExp(sub){ return day(sub && (sub.coiExp || sub.insExp || sub.insuranceExp || sub.coiExpiration)); }
function activeJob(p){ return !!p && p.deleted !== true && p.archived !== true && !/complete|closed|lost|cancel|dead|archiv|lead|bidding|estimat|prospect|warrant|void/i.test(s(p.status)); }
function rowLive(r){ return !!r && r.deleted !== true && !s(r.removedAt) && !/^(removed|declined|cancel|done|complete)|reject/i.test(s(r.status)); }
function onJob(p, sub){ var id = s(sub.id), n = low(sub.company || sub.name); return arr(p.subs).some(function(r){ return rowLive(r) && ((id && (s(r.subId) === id || s(r.vendorId) === id)) || (n && (low(r.name) === n || low(r.sub) === n || low(r.company) === n))); }); }
var HOLDS = { at: 0, list: null, busy: null, canOverride: false };
function overrideOf(subId, exp){ var h = arr(HOLDS.list).filter(function(x){ return s(x.subId) === s(subId) && day(x.exp) === day(exp); })[0]; return h && h.overridden ? h.overridden : null; }
function coiHold(sub){
  var exp = coiExp(sub); if (!sub || !exp || exp >= todayC()) return null;
  var jobs = arr(crm().projects).filter(function(p){ return activeJob(p) && onJob(p, sub); });
  if (!jobs.length) return null;
  return { exp: exp, jobs: jobs, overridden: overrideOf(sub.id, exp) };
}
W._gcSubCoiHold = coiHold;
function loadHolds(force){
  if (HOLDS.busy) return HOLDS.busy;
  if (!force && HOLDS.list) return Promise.resolve(HOLDS);
  HOLDS.busy = W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 's-sub-hold', op: 'list' }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; })
    .then(function(j){ HOLDS.busy = null; if (j && j.ok) { HOLDS.list = arr(j.holds); HOLDS.canOverride = !!j.canOverride; HOLDS.at = Date.now(); } else if (!HOLDS.list) HOLDS.list = []; return HOLDS; });
  return HOLDS.busy;
}
/* ── 7. lien waiver per job: the check waits for the signed waiver of THAT invoice ── */
function lienHold(iv){
  var L = W._gcLien, st = L && L.state ? L.state() : null; if (!st || !iv) return null;
  var on = (st.settings && st.settings.jobs || {})[s(iv.pid)]; if (!on) return null;
  var w = arr(st.waivers).filter(function(x){ return s(x.id) === 'LWc_' + s(iv.id); })[0];
  return w && /^(signed|uploaded)$/.test(s(w.status)) ? null : 'waiting for the signed lien waiver (required on this job)';
}
/* the Friday pay list (_gcChecksDue) asks here after its own compliance check: c = { ok, note } → the answer */
W._gcSubPayHold = function(iv, c){
  c = c || { ok: true, note: '' };
  var sub = subOf(iv && iv.subId, iv && (iv.sub || iv.vendor)), why = [];
  var h = sub ? coiHold(sub) : null;
  /* the page's own check: "missing general liability + workers comp + W-9" */
  var miss = c.ok === false ? s(c.note).replace(/^missing\s+/, '').split(/\s*\+\s*/).filter(Boolean) : [];
  if (h && h.overridden) miss = miss.filter(function(x){ return x !== 'general liability'; });   /* an admin's logged override lifts the COI part */
  else if (h) { miss = miss.filter(function(x){ return x !== 'general liability'; }); why.push('COI expired ' + h.exp + ' — pay held until a current certificate is on file'); }
  if (miss.length) why.unshift('missing ' + miss.join(' + '));
  var lh = lienHold(iv); if (lh) why.push(lh);
  var dv = W._gcDavis && W._gcDavis.payHold ? W._gcDavis.payHold(iv) : ''; if (dv) why.push(dv);   /* patch DAVIS: no certified payroll, no pay (davisbacon-ui.js) */
  return why.length ? { ok: false, note: why.join(' · '), davis: !!dv } : { ok: true, note: '' };
};

/* ── the job page banner (the PM / office / admin): right under the job's "👷 Subs & portal messages" row ── */
function bannerHtml(pid){
  var p = proj(pid); if (!p || !activeJob(p)) return '';
  var rows = [];
  arr(p.subs).forEach(function(r){ if (!rowLive(r)) return; var sb = subOf(r.subId || r.vendorId, r.name || r.sub || r.company); if (!sb || rows.some(function(x){ return x.sub === sb; })) return; var h = coiHold(sb); if (h) rows.push({ sub: sb, h: h }); });
  if (!rows.length) return '';
  return '<div class="gcsr-hold" data-pid="' + esc(pid) + '" style="border:2px solid #DC2626;background:#FEF2F2;color:#7F1D1D;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:13px">' +
    rows.map(function(x){
      var nm = s(x.sub.company || x.sub.name);
      return '<div style="margin:2px 0"><b>⛔ ' + esc(nm) + ' — insurance certificate (COI) expired ' + esc(x.h.exp) + '.</b> ' +
        (x.h.overridden ? '<span style="color:#92400E">Admin override by ' + esc(x.h.overridden.by) + ' (' + esc(s(x.h.overridden.at).slice(0, 10)) + (x.h.overridden.why ? ' — ' + esc(x.h.overridden.why) : '') + '): dates and pay allowed.</span>' + (isAdmin() ? ' <button type="button" data-gcsr-end="' + esc(x.sub.id) + '" style="border:1px solid #DC2626;background:#fff;color:#991B1B;border-radius:8px;padding:3px 9px;font-weight:700;cursor:pointer">End override</button>' : '')
          : 'No new schedule dates and their pay is on hold until a current certificate is on file (the sub sees the same banner in their portal).' + (isAdmin() ? ' <button type="button" data-gcsr-ovr="' + esc(x.sub.id) + '" data-name="' + esc(nm) + '" style="border:1px solid #92400E;background:#fff;color:#92400E;border-radius:8px;padding:3px 9px;font-weight:700;cursor:pointer">Admin override…</button>' : '')) + '</div>';
    }).join('') + '</div>';
}
function paint(){
  if (D.hidden) return;
  var seen = {};
  Array.prototype.forEach.call(D.querySelectorAll('main .gcsub-row[data-pid]'), function(row){
    var pid = s(row.getAttribute('data-pid')); if (!pid || seen[pid]) return; seen[pid] = 1;
    var html = bannerHtml(pid), nx = row.nextElementSibling, mine = nx && nx.classList && nx.classList.contains('gcsr-hold') ? nx : null;
    if (html && !HOLDS.list && !HOLDS.busy) loadHolds(false).then(paint);
    if (!html) { if (mine) mine.remove(); return; }
    if (mine && mine.__html === html) return;
    var el = D.createElement('div'); el.innerHTML = html; el = el.firstChild; el.__html = html;
    if (mine) mine.replaceWith(el); else row.parentNode.insertBefore(el, row.nextSibling);
  });
}
function toast(t){ try { if (W._gcToast) return W._gcToast(t); } catch (e) {} var d = D.createElement('div'); d.textContent = t; d.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;z-index:2147483600;font:600 14px Arial'; D.body.appendChild(d); ST.call(W, function(){ d.remove(); }, 4500); }
function overrideBox(subId, name){
  var ov = D.createElement('div'); ov.setAttribute('data-gcsr-modal', '1');
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:2147483605;display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML = '<div style="background:#fff;color:#0f172a;border-radius:12px;max-width:440px;width:100%;padding:16px;font:14px Arial">' +
    '<b>Override the expired-COI hold for ' + esc(name) + '?</b><div style="margin:6px 0 10px;color:#475569">New dates and pay go ahead until a current certificate is on file. Your name, the time and the reason are logged.</div>' +
    '<textarea data-why rows="3" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:8px" placeholder="Reason (e.g. agent confirmed renewal, certificate on the way)"></textarea>' +
    '<div data-err style="color:#B91C1C;min-height:18px;margin-top:4px"></div>' +
    '<div style="display:flex;gap:8px;margin-top:8px"><button data-y style="flex:1;padding:10px;border:none;border-radius:8px;background:#B45309;color:#fff;font-weight:700;cursor:pointer">Override (logged)</button><button data-n style="flex:1;padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font-weight:700;cursor:pointer">Cancel</button></div></div>';
  D.body.appendChild(ov);
  ov.querySelector('[data-n]').onclick = function(){ ov.remove(); };
  ov.querySelector('[data-y]').onclick = function(){
    var why = s(ov.querySelector('[data-why]').value), err = ov.querySelector('[data-err]');
    if (why.length < 3) { err.textContent = 'Type a short reason (it is logged).'; return; }
    send('override', subId, why).then(function(j){ if (j && j.ok) { ov.remove(); toast('Override saved — logged with your name'); } else err.textContent = (j && j.error) || 'Not saved — try again.'; });
  };
}
function send(op, subId, why){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 's-sub-hold', op: op, subId: subId, why: why || '' }) })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer (' + r.status + ')' }; }); }, function(){ return { ok: false, error: 'No internet — try again.' }; })
    .then(function(j){ if (j && j.ok) return loadHolds(true).then(function(){ paint(); return j; }); return j; });
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-gcsr-ovr],[data-gcsr-end]') : null; if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  if (!isAdmin()) return toast('Only an admin can override this.');
  if (t.hasAttribute('data-gcsr-ovr')) return overrideBox(t.getAttribute('data-gcsr-ovr'), t.getAttribute('data-name') || 'this sub');
  send('end', t.getAttribute('data-gcsr-end'), 'ended').then(function(j){ toast(j && j.ok ? 'Override ended' : '⚠ ' + ((j && j.error) || 'Not saved')); });
}, true);
/* the page draws the job card when it is opened — repaint on those DOM changes (local only, no cloud calls) */
var pend = false;
try { new MutationObserver(function(){ if (pend) return; pend = true; ST.call(W, function(){ pend = false; try { paint(); } catch (e) {} }, 400); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {}

/* ── 8. award on the PM's own job (the server listed them) ── */
function canAwardJob(jobId){ try { var S = W._gcBidSys || null, me0 = (W.__GC_BP_ME__ || (S && S.state && S.state().me)) || null; return !!(me0 && Array.isArray(me0.canAwardJobs) && me0.canAwardJobs.indexOf(s(jobId)) > -1); } catch (e) { return false; } }

W._gcSubReview = { isJobPm: isJobPm, pmRole: pmRole, isAdmin: isAdmin, coiHold: coiHold, lienHold: lienHold, loadHolds: loadHolds, paint: paint, canAwardJob: canAwardJob, _holds: HOLDS };
try { console.log('[GC] Sub & bid portal decisions (patch SUBREVIEW): pay next week\'s Friday, COI hold, lien waivers per job, PM awards'); } catch (e) {}
})();
