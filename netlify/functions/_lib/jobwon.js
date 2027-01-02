'use strict';
/* patch AWARDWON (owner 12/23): "We don't send award e-mails to subs if we used their bid for our bid. We only send award e-mails for jobs we won and when we
   select the quotes … No award e-mails or texts until it's actually awarded to us and them."
   won(job, lists): did GrayCo win this bid job? Its own ✔ Won on the bid site, else its CRM job (linked either way) with a won status, else its lead marked won.
   Not sure (the lists did not load, no link) = NO: the bid stays "selected" and the award goes out by itself once the job is won. */
const s = v => (v == null ? '' : String(v)).trim(), arr = v => (Array.isArray(v) ? v.filter(Boolean) : []);
const WON = /^(approved|won|active|contract|signed|awarded|in[ _-]?progress|punch|complete)/i, LEAD_WON = /^(won|sold|converted)\b/i, LOST = /^(lost|cancel|archiv|deleted|void)/i;
function won(job, lists){
  if (!job) return false; const d = lists || {}, id = s(job.id), pid = s(job.crmProjectId), lid = s(job.crmLeadId);
  if (LOST.test(s(job.status))) return false;
  if (/^won$/i.test(s(job.status)) || s(job.wonAt)) return true;
  const ps = arr(d.projects).filter(p => !p.deleted && ((pid && s(p.id) === pid) || (id && s(p.bidJobId) === id)));
  /* patch SIGNFIRST: a job the CRM itself moved to Approved because the bid was marked Won sends nothing new by that: the award goes once it is signed or started, as before */
  const byItself = p => !!(p.wonMove && p.wonMove.at) && /^approved$/i.test(s(p.status)) && !s(p.contractSignedAt) && !/^(signed|executed)$/i.test(s(p.contractStatus));
  if (ps.length) return ps.some(p => WON.test(s(p.status)) && !byItself(p));
  const l = lid && arr(d.leads).find(x => s(x.id) === lid); return !!l && !l.deleted && LEAD_WON.test(s(l.stage || l.status));
}
let C = null; const D = { read: null, now: () => Date.now() };
async function lists(){ if (C && D.now() - C.at < 30e3) return C.v; const rd = D.read || (k => require('../subportal.js')._atGate.kvRead(k)); let v = null; try { v = await rd(['projects', 'leads']); } catch (e) { return {}; } C = { at: D.now(), v: v || {} }; return C.v; }
async function wonNow(job){ if (won(job, {})) return true; return won(job, await lists()); }
module.exports = { won, wonNow, reset: () => { C = null; }, _D: D, WHY: 'we have not won this job yet. It goes by itself when the job is won' };
