/* patch SUBSCHED2 (owner 12/17: "Let subs schedule when they are going to do jobs on the portal so we all have a good idea what's going on
   at the job. If they aren't on a job, let them write the address in and then schedule themselves, and it automatically puts them on the job.")
   CRM side, in Schedule → 📅 Sub schedules: a "🧰 Self-added subs" section (portal-access s-selfjob):
     · ⏳ Pending — office / PM to place: the address the sub typed, their days, the candidate jobs → 📌 Place on <job> · ✖ Don't place;
     · 🧰 On a job by themselves (the address matched one active job): the job, their days → ✖ Remove from job (off the job and the schedule).
   Loaded when the sheet opens (no timer). The sub's days themselves are the normal sub schedule entries above (✅ Approve / 📅 Move).
   Console: _gcSelfJobs.state() */
(function(W, D){
'use strict';
if (W.__GC_SUBSCHED2__) return; W.__GC_SUBSCHED2__ = true;
var FN = '/.netlify/functions/portal-access', ST = { list: null, at: 0, err: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function api(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){
    return r.text().then(function(t){ var j = null; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok && !!(j && j.ok), data: j || {} }; });
  }, function(){ return { ok: false, data: { error: 'No internet — try again.' } }; });
}
function dShort(d){ try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return d; } }
function days(f){ f = f || {}; return f.start ? dShort(f.start) + (f.end && f.end !== f.start ? ' – ' + dShort(f.end) : '') + (f.crew ? ' · ' + f.crew + ' workers' : '') : ''; }
function html(){
  var L = (ST.list || []).filter(function(r){ return r.status === 'pending' || r.status === 'attached' || r.status === 'placed'; });
  var h = '<section id="gcsj-box" style="margin-top:14px;border-top:2px solid #e5e7eb;padding-top:10px"><h3 style="margin:0 0 6px;font:700 15px Inter,-apple-system,sans-serif">🧰 Self-added subs</h3>'
    + '<div class="gcsub-muted" style="margin-bottom:8px">Subs who typed a job\'s address in their portal. One exact match → they are on that job (their days still wait for approval above). Otherwise they wait here for you to place them — nothing is attached until you pick.</div>';
  if (ST.list === null) h += '<div class="gcsub-note">Loading…</div>';
  else if (ST.err) h += '<div class="gcsub-note" style="color:#B42318">' + esc(ST.err) + '</div>';
  else if (!L.length) h += '<div class="gcsub-note" id="gcsj-none">None right now.</div>';
  L.forEach(function(r){
    var pend = r.status === 'pending';
    h += '<div class="gcsub-card" data-sj="' + esc(r.id) + '" data-sj-status="' + esc(r.status) + '" style="border:1px solid ' + (pend ? '#F59E0B' : '#e5e7eb') + ';border-radius:10px;padding:10px 12px;margin-bottom:8px;background:#fff">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>🧰 ' + esc(r.subName) + '</b><span>' + (pend ? '⏳ Pending — office / PM to place' : '🧰 Added themselves') + '</span></div>'
      + '<div>' + esc(r.typed || r.address) + ' · ' + esc(days(r.f)) + (r.f && r.f.time ? ' · from ' + esc(r.f.time) : '') + '</div>'
      + (pend ? '' : '<div class="gcsub-muted">On: ' + esc(r.job ? (r.job.po ? r.job.po + ' · ' : '') + r.job.name + ' · ' + r.job.address : '') + '</div>')
      + '<div class="gcsub-cta" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">'
      + (pend ? (r.cand || []).map(function(c){ return '<button type="button" class="gcsub-btn g" data-sj-act="place" data-pid="' + esc(c.pid) + '">📌 Place on ' + esc(c.name) + '</button>'; }).join('') + (r.cand && r.cand.length ? '' : '<span class="gcsub-muted">No active job has that address — call the sub, or add the job first.</span>')
          + '<button type="button" class="gcsub-btn" data-sj-act="decline">✖ Don\'t place</button>'
        : '<button type="button" class="gcsub-btn" data-sj-act="remove">✖ Remove from job</button>')
      + '</div></div>';
  });
  return h + '</section>';
}
function paintInto(sheet){
  if (!sheet || !D.body.contains(sheet)) return;
  var body = sheet.querySelector('.gcsub-body'); if (!body) return;
  var old = body.querySelector('#gcsj-box'); if (old) old.remove();
  body.insertAdjacentHTML('beforeend', html());
}
function load(){ return api({ action: 's-selfjob', op: 'list' }).then(function(r){ ST.at = Date.now(); if (!r.ok) { ST.err = r.data.error || 'Could not load'; ST.list = ST.list || []; } else { ST.err = ''; ST.list = r.data.requests || []; } return ST; }); }
function hook(){
  var SS = W._gcSubSched; if (!SS || SS.__sj) return !!(SS && SS.__sj);
  var open0 = SS.open;
  SS.open = function(pid, subId){
    var sh = open0.apply(this, arguments);
    try {
      var el = sh && sh.el; if (!el) return sh;
      var p0 = el.__paint; el.__paint = function(){ if (p0) p0(); paintInto(el); };   /* the sheet repaints itself; the section comes back each time */
      paintInto(el);
      load().then(function(){ paintInto(el); });
      el.addEventListener('click', function(ev){
        var b = ev.target.closest && ev.target.closest('[data-sj-act]'); if (!b) return;
        var card = b.closest('[data-sj]'), id = card && card.getAttribute('data-sj'), act = b.getAttribute('data-sj-act');
        var body = { action: 's-selfjob', op: act, id: id }; if (act === 'place') body.pid = b.getAttribute('data-pid');
        b.disabled = true;
        api(body).then(function(r){
          b.disabled = false;
          if (!r.ok) { card.insertAdjacentHTML('beforeend', '<div class="gcsub-muted" style="color:#B42318">' + esc(r.data.error || 'Not saved') + '</div>'); return; }
          return load().then(function(){ paintInto(el); try { if (SS.refresh) SS.refresh(); } catch (e) {} });
        });
      });
    } catch (e) {}
    return sh;
  };
  SS.__sj = true; return true;
}
if (!hook()) { var tries = 0, nST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout.bind(W); (function again(){ if (hook() || ++tries > 40) return; nST(again, 500); })(); }   /* waits for the SUBSCHED module (no cloud calls) */
W._gcSelfJobs = { state: function(){ return { list: (ST.list || []).slice(), at: ST.at, err: ST.err }; }, load: load };
try { console.log('[GC] patch SUBSCHED2: 🧰 self-added subs in 📅 Sub schedules — _gcSelfJobs.state()'); } catch (e) {}
})(window, document);
