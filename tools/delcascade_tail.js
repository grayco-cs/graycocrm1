<script>
/* ============================================================================
   GrayCo — A DELETED LEAD OR JOB COMES OFF THE BID SITE AND THE PORTALS.   patch DELCASCADE

   Owner 12/16 (the Leads table, 🗑 on a lead that is "On Portal"): "if I delete a job from here that's also on my portal, or from
   projects and it's on my portal, make sure it deletes from the whole system including the bid site and portals."

   · 🗑 on Leads (one lead, or the selection's Delete) → after the lead is deleted (Recently deleted keeps it), the bid site job posted
     for it is 🗄 archived on the bid site (bid-hub op delcascade): subs no longer see it in open bids or their sub portal; its open plan
     requests are closed. Undo / Recently deleted → Restore puts the posting back as it was.
   · 🗑 on Projects (a job) → the same for the job's bid posting and the sub portal plan requests on the job. The customer portal and
     the subs' portal job list leave it by themselves (they read the job's delete mark); the portal link is kept, not revoked. When the
     job is brought back (its delete mark cleared), the posting comes back and the same portal link works again.
   · 📦 Archive job → when the archive is done: the job is marked portalOff (off the customer portal and the sub portal) and its bid
     posting is archived. The job page's archive card shows "↩ Put back on the portals" (clears portalOff, the posting comes back).
   Archive, never purge: nothing is deleted anywhere. Nothing is sent: no e-mail, no text, no bid-site message to a sub or a customer.
   No timers: it runs on the person's delete / restore / archive. window._gcDelCascade = { run, jobArchived, putBack, last }
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_DELCASCADE__) return; W.__GC_DELCASCADE__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} try { console.log('[GC DELCASCADE] ' + m); } catch (e) {} }
function proj(pid){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
function me(){ try { var a = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); return s(a && a.user && a.user.email); } catch (e) { return ''; } }
var LAST = [], RECENT = {};
function hub(body){
  return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return r.ok && j && j.ok ? j : Object.assign({ ok: false, code: r.status }, j || {}); }); })
    .catch(function(e){ return { ok: false, error: s(e && e.message || e) }; });
}
/* kind 'lead' | 'job'; on true = take off, false = put back; extra = { how, leadIds: { jobId: its lead id } }. Calls made in the same
   moment go up as ONE request (a backup import clears thousands of delete marks in one loop); an id is sent once per direction per 10 s. */
var Q = {};
function run(kind, ids, on, extra){
  on = on !== false; extra = extra || {};
  var now = Date.now(), how = extra.how === 'archived' ? 'archived' : 'deleted', k = kind + '|' + (on ? 1 : 0) + '|' + how;
  ids = arr(ids).map(s).filter(Boolean).filter(function(id){ var r = k + '|' + id; if (RECENT[r] && now - RECENT[r] < 10000) return false; RECENT[r] = now; return true; });
  if (!ids.length) return Promise.resolve({ ok: true, jobs: [] });
  var q = Q[k] || (Q[k] = { ids: [], leadIds: {}, p: null });
  ids.forEach(function(id){ if (q.ids.indexOf(id) < 0) q.ids.push(id); if (extra.leadIds && extra.leadIds[id]) q.leadIds[id] = s(extra.leadIds[id]); });
  if (!q.p) q.p = Promise.resolve().then(function(){
    delete Q[k];
    return hub({ op: 'delcascade', kind: kind, ids: q.ids.slice(0, 2000), leadIds: q.leadIds, how: how, on: on }).then(function(r){
      var n = arr(r.jobs).length;
      LAST.push({ at: new Date().toISOString(), kind: kind, ids: q.ids.slice(0, 20), on: on, how: how, ok: !!r.ok, jobs: n, error: s(r.error) }); if (LAST.length > 50) LAST.shift();
      if (!r.ok) { if (on) toast('⚠ The bid site was not updated — take it off in 🏗 Bid portal'); }
      else if (n && on) toast('Also taken off the bid site (' + n + ' posting' + (n === 1 ? '' : 's') + ') — kept in 🗄 Archived; no one was e-mailed');
      else if (n) toast('Back on the bid site (' + n + ' posting' + (n === 1 ? '' : 's') + ')');
      return r;
    });
  });
  return q.p;
}

/* ── leads: the Leads list 🗑 (remove with cascade), the selection's Delete (ask), and every restore ── */
function wrapLeads(){
  var L = W._gcLDEL; if (!L || L.__dc) return;
  var rm0 = L.remove, ask0 = L.ask, back0 = L.restore;
  if (typeof rm0 === 'function') L.remove = function(ids, opts){ var r0 = rm0.apply(this, arguments); return Promise.resolve(r0).then(function(r){ if (r && r.ok && opts && opts.cascade) run('lead', r.ids || ids, true); return r; }); };
  if (typeof ask0 === 'function') L.ask = function(ids){ var r0 = ask0.apply(this, arguments); return Promise.resolve(r0).then(function(r){ if (r && r.ok) run('lead', r.ids || ids, true); return r; }); };
  if (typeof back0 === 'function') L.restore = function(ids){ var r0 = back0.apply(this, arguments); return Promise.resolve(r0).then(function(r){ if (r && r.ok) run('lead', r.ids || ids, false); return r; }); };
  L.__dc = true;
}

/* ── jobs: the Projects 🗑 (and the cleanup's job deletes, which use the same call) ── */
function wrapJobDelete(){
  var f = W._gcDeleteProject; if (typeof f !== 'function' || f.__dc) return;
  var w = async function(id){
    var p = proj(id), lead = s(p && (p.leadId || p.fromLeadId));
    var r = await f.apply(this, arguments);
    if (r !== false && r != null) { var x = {}; if (lead) x[s(id)] = lead; run('job', [id], true, { how: 'deleted', leadIds: x }); }
    return r;
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcxTomb = f.__gcxTomb; w.__dc = true; W._gcDeleteProject = w;
}
/* a deleted job brought back: its delete mark cleared (Recover jobs, Undo) → the posting comes back */
function wrapJobRestore(){
  var f = W._gcClearTombstone;
  if (typeof f === 'function' && !f.__dc) {
    var w = function(type, item){
      var r = f.apply(this, arguments);
      try { var id = item == null ? '' : (typeof item === 'object' ? s(item.id) : s(item)); if (/^projects?$/.test(s(type)) && id) run('job', [id], false); } catch (e) {}
      return r;
    };
    try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
    w.__gcxTomb = f.__gcxTomb; w.__dc = true; W._gcClearTombstone = w;
  }
}

/* ── 📦 Archive job: done → off the portals + the bid site; ↩ Put back ── */
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(s(pid), patch, why)).catch(function(){ return false; }); }
function jobArchived(pid){
  pid = s(pid); var p = proj(pid); if (!pid) return Promise.resolve(false);
  var lead = s(p && (p.leadId || p.fromLeadId)), x = {}; if (lead) x[pid] = lead;
  return patchJob(pid, { portalOff: { at: new Date().toISOString(), by: me(), why: 'archived' } }, 'Archived — off the customer portal and the sub portal')
    .then(function(){ return run('job', [pid], true, { how: 'archived', leadIds: x }); }).then(function(){ repaint(); return true; });
}
function putBack(pid){
  pid = s(pid); if (!pid) return Promise.resolve(false);
  return patchJob(pid, { portalOff: null }, 'Put back on the portals').then(function(){ return run('job', [pid], false, { how: 'archived' }); }).then(function(){ repaint(); return true; });
}
function wrapArchive(){
  var B = W._gcBigPlans; if (!B || typeof B.archive !== 'function' || B.archive.__dc) return;
  var a0 = B.archive;
  B.archive = function(pid){ var r0 = a0.apply(this, arguments); return Promise.resolve(r0).then(function(A){ if (A && /^(done|saved)$/.test(s(A.stage))) jobArchived(pid); return A; }); };
  B.archive.__dc = true;
  var p0 = B.paint;
  if (typeof p0 === 'function' && !p0.__dc) { B.paint = function(){ var r = p0.apply(this, arguments); try { decorate(); } catch (e) {} return r; }; B.paint.__dc = true; }
}
function repaint(){ try { if (W._gcBigPlans && W._gcBigPlans.paint) W._gcBigPlans.paint(true); else decorate(); } catch (e) {} }
/* the job's archive card: what archiving also does, and ↩ Put back while the job is off the portals */
function decorate(){
  var B = W._gcBigPlans, card = D.getElementById('gc-bp-card'); if (!B || !card) return;
  var pid = s(B.state && B.state.pid), p = proj(pid), old = card.querySelector('[data-dc-line]');
  var off = !!(p && p.portalOff && s(p.portalOff.at)), arc = card.querySelector('[data-bp-arc]');
  var html = off ? '📦 Archived ' + esc(s(p.portalOff.at).slice(0, 10)) + ' — off the bid site, the customer portal and the sub portal (kept, nothing deleted). <button type="button" data-dc-back="' + esc(pid) + '" style="margin-left:6px;border:1px solid #c9c3ea;background:#fff;border-radius:7px;padding:4px 10px;font-weight:700;cursor:pointer">↩ Put back on the portals</button>'
    : (arc ? 'Archiving also takes this job off the bid site and the customer portal (no one is e-mailed). ↩ Put back any time.' : '');
  if (!html) { if (old) old.remove(); return; }
  if (old && old.getAttribute('data-dc-line') === html.length + ':' + off) return;
  if (old) old.remove();
  var d = D.createElement('div'); d.setAttribute('data-dc-line', html.length + ':' + off); d.setAttribute('data-gc-keep', '1');
  d.style.cssText = 'font-size:12px;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px;margin:8px 0';
  d.innerHTML = html; (arc || card).appendChild(d);
}
D.addEventListener('click', function(e){
  var t = e.target, b = t && t.closest && t.closest('[data-dc-back]');
  if (b) { e.preventDefault(); e.stopPropagation(); b.disabled = true; putBack(b.getAttribute('data-dc-back')); return; }
  if (t && t.closest && t.closest('button')) install();
}, true);

function install(){ try { wrapLeads(); } catch (e) {} try { wrapJobDelete(); } catch (e) {} try { wrapJobRestore(); } catch (e) {} try { wrapArchive(); } catch (e) {} }
install();
/* the block runs right after the lead delete (_gcLDEL), long before the page has finished loading: the job / archive
   functions defined further down are wrapped once they exist (on load, and on any button click) */
try { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', install); W.addEventListener('load', install); } catch (e) {}
W._gcDelCascade = { run: run, jobArchived: jobArchived, putBack: putBack, last: function(){ return LAST.slice(); }, install: install };
try { console.log('[GC] Delete / archive also takes it off the bid site and the portals (kept, nothing sent): _gcDelCascade.'); } catch (e) {}
})();
</script>
