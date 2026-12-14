/* netlify/functions/_lib/leadsrcq.js — patch LEADSRC (owner 12/10): the lead-source cards on ✅ Approvals.
     lead_source      "Confirm lead source: <job> — Proposed: GrayCo lead (matched …) / <PM>'s own lead (no match found)"
                      ✅ GrayCo lead · 👤 <PM>'s own lead · 🔎 Show matches
     lead_source_adj  "Commission adjustment: <job>" — a confirmed change on a commission already paid (never changed silently)
   Both: the Owner / Admin role only (office-kinds.js ADMIN_ONLY_KINDS), never automatic (autoappr.js excluded → 'leadsrc'),
   nothing is ever sent. The card is closed with op 'lsdone' once the CRM saved the decision on the job. */
'use strict';
const LC = require('./leadcheck.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const KINDS = [LC.KIND, LC.ADJ_KIND];
function handles(kind){ return KINDS.indexOf(s(kind)) >= 0; }
/* body: { kind, projectId, job: { id, name }, proposal } (lead_source) | { kind, projectId, adj } (lead_source_adj) */
async function queue(body, who, o){
  const kind = s(body.kind), pid = s(body.projectId || (body.job && body.job.id));
  if (!pid) return { status: 400, out: { ok: false, error: 'No job.' } };
  const job = Object.assign({ id: pid }, body.job && typeof body.job === 'object' ? { name: s(body.job.name).slice(0, 160), commissionSource: s(body.job.commissionSource) } : {});
  let item;
  if (kind === LC.KIND) {
    const p = body.proposal && typeof body.proposal === 'object' ? body.proposal : null;
    if (!p || !/^(company|self)$/.test(s(p.proposed))) return { status: 400, out: { ok: false, error: 'No proposal.' } };
    if (p.auto && s(p.proposed) === 'company' && body.recheck !== true) return { status: 200, out: { ok: true, queued: false, auto: true, why: s(p.auto.why) } };   /* patch LEADSRC-AUTO: a confident GrayCo lead is never a question */
    const c = LC.cardFor(job, Object.assign({}, p, LC.matchesFor(p, false)), { recheck: body.recheck === true, stamp: body.recheck === true ? new Date().toISOString() : '' });   /* subjects / mailboxes are never stored on the card */
    item = { id: c.id, kind: kind, title: c.title, pid: pid, jobName: c.jobName, pm: null, to: '', channel: 'decision', subject: c.subject, html: '', attachments: [],
      meta: Object.assign(c.meta, { by: s(who && (who.name || who.email)) }), priority: 'normal' };
  } else {
    const a = body.adj && typeof body.adj === 'object' ? body.adj : null;
    if (!a || !isFinite(Number(a.delta))) return { status: 400, out: { ok: false, error: 'No adjustment.' } };
    item = { id: 'appr_leadsrc_adj_' + pid + '_' + s(a.id).replace(/[^0-9a-z_]/gi, '').slice(-20), kind: kind, pid: pid, jobName: job.name, pm: null, to: '', channel: 'decision', html: '', attachments: [],
      title: 'Commission adjustment: ' + (job.name || pid) + ' — paid $' + LC.r2(a.paid).toFixed(2) + ', correct $' + LC.r2(a.correct).toFixed(2) + ' (' + (a.delta >= 0 ? '+' : '−') + '$' + Math.abs(LC.r2(a.delta)).toFixed(2) + ')',
      subject: 'Commission adjustment', meta: { adminOnly: true, payment: true, leadSource: true, adj: { id: s(a.id), jobId: pid, pm: s(a.pm), paid: LC.r2(a.paid), correct: LC.r2(a.correct), delta: LC.r2(a.delta), why: s(a.why).slice(0, 300) } } };
  }
  const ok = await o.queueApproval(item);
  return { status: ok ? 200 : 502, out: { ok: !!ok, id: item.id, queued: !!ok } };
}
/* the Owner / Admin's answer closes the card (the job itself was saved by the CRM) */
async function done(it0, body, who, o){
  if (!o.admin) return { status: 403, out: { ok: false, adminOnly: true, error: 'Only the Owner / Admin role decides a lead source.' } };
  const choice = s(body.choice);
  const okChoice = s(it0.kind) === LC.KIND ? /^(company|self)$/.test(choice) : /^(add|none)$/.test(choice);
  if (!okChoice) return { status: 400, out: { ok: false, error: 'Pick one of the buttons.' } };
  const now = new Date().toISOString(), by = s(who.name) || s(who.email);
  const r = await o.upd(function(x){
    if (x.status !== 'waiting') return false;
    x.status = 'recorded'; x.recordOnly = true; x.recordedBy = by; x.recordedEmail = s(who.email).toLowerCase(); x.recordedAt = now;
    x.decision = { choice: choice, by: by, at: now, note: s(body.note).slice(0, 300) };
    if (body.auto === true && choice === 'company') { x.decision.by = 'auto: company channel ' + s(body.channel).slice(0, 60); x.decision.auto = true; x.decision.clearedOn = by; x.recordedBy = x.decision.by; }   /* patch LEADSRC-AUTO */
    x.approvals = arr(x.approvals).concat([{ step: x.step, by: by, email: s(who.email).toLowerCase(), role: 'admin', at: now, decision: choice }]);
  }, function(z){ return z.status === 'recorded' && z.recordedAt === now; });
  if (!r.ok || !r.result || r.result.status !== 'recorded') return { status: 409, out: { ok: false, error: 'Someone already answered this one — look again.', item: r.result } };
  return { status: 200, out: { ok: true, item: r.result, decision: r.result.decision } };
}
module.exports = { KINDS, handles, queue, done };
