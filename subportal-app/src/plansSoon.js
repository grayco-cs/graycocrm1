/* patch PLANSSOON (owner 12/11): "when plans are not in the bid portal, say plans are coming soon, if you are interested please e-mail the
   estimator." A job with no plan files and no plan links → subs see "📐 Plans coming soon — if you're interested, e-mail the estimator"
   with a ✉️ button: a mailto to the job's estimator, else the PM, else bids@grayco-cs.com, subject "Interested: <job title>". */
const s = v => (v == null ? '' : String(v)).trim();
const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(e));
export const PS_FALLBACK = 'bids@grayco-cs.com';

export function psNoPlans(job) {
  return !!job && !(Array.isArray(job.plans) && job.plans.length) && !(Array.isArray(job.plansLinks) && job.plansLinks.length);
}

/* who the ✉️ goes to: { email, role: 'estimator' | 'pm' | 'office' } */
export function psContact(job, users) {
  job = job || {}; const c = job.contacts && typeof job.contacts === 'object' ? job.contacts : {};
  const byId = id => (Array.isArray(users) ? users : []).find(u => u && id && u.id === id) || null;
  const pc = job.planContact && job.planContact.role === 'estimator' ? job.planContact.email : '';
  const est = [pc, job.estimatorEmail, c.estEmail, (byId(job.estimatorId) || {}).email].find(okEmail);
  if (est) return { email: s(est).toLowerCase(), role: 'estimator' };
  const pm = [job.pmEmail, c.pmEmail, (byId(job.pmId) || {}).email].find(okEmail);
  if (pm) return { email: s(pm).toLowerCase(), role: 'pm' };
  return { email: PS_FALLBACK, role: 'office' };
}

export function psMailto(job, users) {
  const to = psContact(job, users).email, title = s(job && job.title) || 'a job on the bid site';
  return 'mailto:' + to + '?subject=' + encodeURIComponent('Interested: ' + title);
}
