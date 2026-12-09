/* ============================================================================
   GrayCo — bid-job notices to subs (patch SYS2).   netlify/functions/_lib/bp-notice.js

   An addendum, a due-date change or an update posted from the CRM's 🏗 Bid portal → 📂 Manage is on the bid site at once
   (only for the subs who may see that job). The E-MAIL to the subs is never sent from there: it waits on ✅ Approvals
   (kind "bp_notice", queued by bid-hub.js), and nothing is queued while ⏸ Data-entry mode is on (the CRM shows
   "held — data-entry mode" with a Send button for later). portal.js aqSend → onApproved(item) sends it: one e-mail per sub
   (nobody sees who else got it), in Spanish when that is the sub's language, from the bid site's sender.
   item.meta = { jobId, what: 'addendum' | 'post', ref, to: [{ email, lang }], en: { subject, html }, es: { subject, html } }
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* the note on the job: what happened to its e-mail (shown in 📂 Manage) */
async function mark(SP, jobId, what, ref, patch){
  try {
    const row = await SP.getRow('jobs', jobId); if (!row) return;
    const job = Object.assign({}, row.data);
    if (what === 'addendum') job.addenda = arr(job.addenda).map(function(a){ return a && String(a.num) === String(ref) ? Object.assign({}, a, { notice: Object.assign({}, a.notice || {}, patch) }) : a; });
    else job.posts = arr(job.posts).map(function(p){ return p && p.id === ref ? Object.assign({}, p, { notice: Object.assign({}, p.notice || {}, patch) }) : p; });
    job.log = arr(job.log).concat([{ at: new Date().toISOString(), by: 'approvals', what: (what === 'addendum' ? 'Addendum #' + ref : 'Update') + ' e-mail ' + s(patch.status) + (patch.n != null ? ' (' + patch.n + ' sub' + (patch.n === 1 ? '' : 's') + ')' : '') }]).slice(-300);
    await SP.upsertRows([SP.rowFor('jobs', job)], 'approvals');
  } catch (e) {}
}

async function onApproved(item, now){
  const SP = require('../subportal.js')._hub;
  const m = (item && item.meta) || {};
  const to = arr(m.to).filter(function(x){ return x && SP.okEmail(s(x.email).toLowerCase()); });
  let n = 0;
  /* patch BIDFORM (owner 12/8): an addendum e-mail written before the bid-form rule (still waiting on ✅ Approvals) never names a staff-only file */
  let hide = [];
  if (s(m.what) === 'addendum') { try { const BF = require('./bidform.js'), row = await SP.getRow('jobs', s(m.jobId)), a = arr(row && row.data && row.data.addenda).find(function(x){ return x && String(x.num) === String(m.ref); });
    hide = arr(a && a.files).filter(function(f){ return BF.staffOnly(f, 'addendum'); }).map(function(f){ return s(f.name); }); } catch (e) { hide = []; } }
  const scrub = function(L){ if (!hide.length || !L) return L; const BF = require('./bidform.js'); return Object.assign({}, L, { html: BF.scrubHtml(L.html, hide) }); };
  /* patch SUBQUIET: each one through the sub-notice gate — an addendum (or a due-date change) to a sub who is BIDDING is urgent, the rest
     stays in the portal (the bid site shows the addendum / the update on the job) */
  let bidding = {}; try { bidding = await require('./bidmail.js').biddingSet(s(m.jobId)); } catch (e) { bidding = {}; }
  const SN = require('./subnotify.js'), isAdd = s(m.what) === 'addendum';
  let portalOnly = 0;
  for (const x of to) {
    const L = scrub(x.lang === 'es' && m.es && m.es.subject ? m.es : m.en), e = s(x.email).toLowerCase();
    try {
      const r = await SN.send({ kind: isAdd || m.dueChanged ? 'addendum' : 'bid_update', to: e, subject: s(L.subject), html: s(L.html), jobId: s(m.jobId), lang: x.lang, ref: s(m.what) + '|' + s(m.ref),
        portalDone: !isAdd, ctx: { bidding: !!bidding[e], scopeChanged: isAdd, dueChanged: !!m.dueChanged }, send: function(t2, sj, h){ return SP.sendMail(t2, sj, h); } });
      if (r.mail === 'sent' || r.mail === 'queued') n++; else if (SN.handled(r)) portalOnly++;
    } catch (e2) {}
  }
  await mark(SP, s(m.jobId), s(m.what), s(m.ref), { status: 'sent', sentAt: now || new Date().toISOString(), n: n, portalOnly: portalOnly });
  return n || portalOnly || !to.length ? { ok: true, sent: n, portalOnly: portalOnly } : { ok: false, error: 'No e-mail went out (the e-mail service did not answer).' };
}
module.exports = { onApproved, mark };
