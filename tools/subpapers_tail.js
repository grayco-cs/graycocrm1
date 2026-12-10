/* ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch SUBPAPERS (owner 12/10) — the papers a job needs reach the sub's GrayCo Portal by themselves.
   1. A sub added to a job (the job's Sub/Vendor table, the sub's ➕ Add to a job, award-on-win — every one moves project.subs, and the
      CRM's event bus says gc:sub-added) → a SUB AGREEMENT DRAFT (portal-access s-scope-save, auto 'sub-added': prefilled with the row's
      awarded scope lines and amount when known). It waits on the job PM's ✅ Approvals; one tap there (Approve) puts it in their portal —
      no e-mail, no text, no popup on this path. The server makes at most ONE per job + sub (none when a scope already exists for them;
      the same id on a retry or from a second open CRM). Never sent to the portal without the PM's tap.
   2. The field 📄 Sub Agreement (window._gcOpenSubAgreement): once its PDF is made it goes to the sub's portal to e-sign
      (doc-post sign-post, kind sub_agreement, portal only — never e-mailed). The old "Text it to …?" confirm is gone.
   Staff by ROLE (window._gcSubJobs.canStaff: admins / Owners, the office, PMs / APMs) — never a name. No timers that reach the cloud
   (the toast's own removal only), no alert / confirm, no navy.
   Console: window._gcSubPapers.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W, D){
'use strict';
if (!W || !D || W._gcSubPapers) return;
var MARK = '__GC_PATCH_SUBPAPERS__';
W[MARK] = true;
function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(s(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: new Date().toISOString(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); if (W.GC && typeof W.GC.toast === 'function') return W.GC.toast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('data-gcsp-toast', '1'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 18px;border-radius:10px;z-index:100200;font:14px Inter,Arial;max-width:92vw';
    D.body.appendChild(t); setTimeout(function(){ t.remove(); }, 4000); } catch (e) {}
}
function canStaff(){ try { return !!(W._gcSubJobs && typeof W._gcSubJobs.canStaff === 'function' && W._gcSubJobs.canStaff()); } catch (e) { return false; } }
function subsAll(){ return arr(crm().subs).concat(arr(crm().vendors)); }
/* the sub's record: the row's subId, else ONE exact name (never a guess) */
function subByName(name){
  var nm = low(name); if (!nm) return null;
  try { if (W._gcSubJobs && typeof W._gcSubJobs.exactSub === 'function') { var e = W._gcSubJobs.exactSub(name); if (e) return e; } } catch (x) {}
  var hs = subsAll().filter(function(x){ return x && (low(x.name) === nm || low(x.company) === nm); });
  return hs.length === 1 ? hs[0] : null;
}
function subFor(row){
  var id = s(row && row.subId);
  var hit = id ? subsAll().filter(function(x){ return x && s(x.id) === id; })[0] : null;
  return hit || subByName(row && (row.name || row.sub || row.vendor));
}
function keyOf(r){ return s(r && (r.subId || r.id || r.name)); }   /* the bus's own key for a row (subKeys) */
var CLOSED = /lost|dead|cancel|complete|closed|archiv|void|warrant/i;
var NOTYET = /bid|reject|declin|^removed|lost/i;   /* a bid not awarded yet, a turned-down or Removed row: no agreement */
/* a row added long ago (a computer that was off for weeks sees it "added" now): no draft */
function recent(r){ var d = s(r && (r.addedDate || r.addedAt || r.awardedAt)); if (!d) return true; var t = Date.parse(d.length <= 10 ? d + 'T12:00:00' : d); return !isFinite(t) || Date.now() - t < 14 * 864e5; }
var BUSY = {};
function draftFor(pid, key){
  var p = proj(pid);
  if (!p || p.deleted === true || CLOSED.test(s(p.status))) return Promise.resolve({ skipped: 'job' });
  var row = arr(p.subs).filter(function(r){ return keyOf(r) === s(key); })[0];
  if (!row || row.deleted === true || s(row.removedAt) || NOTYET.test(s(row.status))) return Promise.resolve({ skipped: 'row' });
  if (!recent(row)) return Promise.resolve({ skipped: 'old' });
  var sb = subFor(row); if (!sb || !s(sb.id)) return Promise.resolve({ skipped: 'no sub' });
  var k = s(pid) + '|' + s(sb.id); if (BUSY[k]) return Promise.resolve({ skipped: 'busy' });
  var H = W._gcSubHub; if (!H || typeof H.api !== 'function') return Promise.resolve({ skipped: 'not ready' });
  BUSY[k] = 1;
  var sc = row.scope && typeof row.scope === 'object' ? row.scope : null, trade = s(row.trade || sb.trade);
  var lines = arr(sc && sc.lines).slice(0, 400).map(function(l){ return { room: s(l && l.trade), desc: s(l && l.desc), qty: l && l.qty != null ? l.qty : '', unit: s(l && l.unit), srcId: s(l && l.id) }; }).filter(function(l){ return l.desc; });
  var amt = num(row.bidAmt || row.amount || row.contractAmt || row.price);
  var body = { action: 's-scope-save', submit: true, auto: 'sub-added', scope: { projectId: s(pid), subId: s(sb.id), kind: 'scope', title: 'Sub agreement — ' + (trade ? trade + ' — ' : '') + s(p.name),
    lines: lines, included: typeof row.scope === 'string' ? row.scope : '', total: amt > 0 ? amt : 0, source: 'sub-added' } };
  return H.api(body).then(function(r){
    var d = (r && r.data) || {};
    log('draft', { pid: s(pid), subId: s(sb.id), ok: !!(r && r.ok), already: !!d.already, id: s(d.id), error: r && !r.ok ? s(d.error) : '' });
    if (!(r && r.ok)) delete BUSY[k];
    return d;
  }, function(e){ delete BUSY[k]; log('draft-error', { pid: s(pid), error: s(e && e.message) }); return null; });
}
D.addEventListener('gc:sub-added', function(ev){
  var d = (ev && ev.detail) || {};
  if (!canStaff()) { log('skip', { pid: s(d.pid), why: 'role' }); return; }
  try { draftFor(s(d.pid), s(d.sub)); } catch (e) { log('draft-error', { error: s(e && e.message) }); }
});

/* 2. the field 📄 Sub Agreement → the sub's portal to e-sign (portal only) */
function postAgreement(job, subName, doc, price){
  if (!job || !s(job.id) || job.id === 'SAMPLE') return Promise.resolve({ skipped: 'sample' });
  var sb = subByName(subName);
  if (!sb || !s(sb.id)) { toast('Agreement saved. Not in a portal: "' + s(subName) + '" is not one sub in the Subs list — add them there, then 📄 Post a document.'); log('agree-skip', { pid: s(job.id), why: 'no sub' }); return Promise.resolve({ skipped: 'no sub' }); }
  if (typeof W._gcStoreFile !== 'function' || !doc || typeof doc.output !== 'function') return Promise.resolve({ skipped: 'not ready' });
  var name = 'SubAgreement_' + s(subName).replace(/[^a-z0-9]/gi, '_') + '_' + s(job.name || 'job').replace(/[^a-z0-9]/gi, '_') + '.pdf', blob;
  try { blob = doc.output('blob'); } catch (e) { return Promise.resolve({ skipped: 'pdf' }); }
  return Promise.resolve(W._gcStoreFile(new File([blob], name, { type: 'application/pdf' }), { kind: 'doc', pid: s(job.id), name: name })).then(function(m){
    if (!m || !m.ref) { toast('Agreement saved — it could not be put in ' + s(sb.name) + '’s portal just now (📄 Post a document).'); return { ok: false }; }
    return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sign-post', pid: s(job.id), subId: s(sb.id), kind: 'sub_agreement',
      title: 'Sub agreement — ' + s(job.name || 'job'), docRef: m.ref, docName: m.name || name, amount: num(price) || undefined, portalOnly: true }) })
      .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { ok: false, error: 'No connection.' }; })
      .then(function(j){ log('agree', { pid: s(job.id), subId: s(sb.id), ok: !!(j && j.ok), id: s(j && j.id) }); toast(j && j.ok ? '✍️ In ' + s(sb.name) + '’s GrayCo Portal to sign' + (j.note ? ' — ' + j.note : '') : 'Agreement saved — not in the portal: ' + s(j && j.error || 'try 📄 Post a document')); return j; });
  }, function(){ toast('Agreement saved — it could not be put in the portal just now (📄 Post a document).'); return { ok: false }; });
}

W._gcSubPapers = { MARK: MARK, draftFor: draftFor, postAgreement: postAgreement, canStaff: canStaff, subFor: subFor, state: function(){ return { log: LOG.slice(-30), busy: Object.keys(BUSY) }; } };
try { console.log('[GC] 📄 papers to the sub portal by themselves (patch SUBPAPERS) — _gcSubPapers.state()'); } catch (e) {}
})(window, document);
