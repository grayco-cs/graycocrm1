/* ============================================================================
   GrayCo — THE CARRIER'S MAIL STAYS WITH THE CLAIM (patch CARRIERMAIL, security check 12/24).   netlify/functions/_lib/carriermail.js

   The e-mail and text history of an insurance job (comms.js ?job=) also holds what the adjuster, the carrier and the program wrote.
   All of it: only for the people who may work on the claim (claimsend.js mayRole: an admin, the office, the insurance PM, the job's own PM).
   Everybody else, a superintendent, an assistant PM, another PM: only an e-mail or a text that is with the customer or a sub and with nobody else
   outside GrayCo. What we do not know (a new adjuster, a mail passed on inside GrayCo, an unknown number) stays hidden. An archived claim still counts.
   By role, never a name. A list that cannot be read means: no history (the caller says "busy"), never more than allowed.
   ========================================================================== */
'use strict';
const SIDE = /adjust|insurance|carrier|\btpa\b|claims?\b/i;
const OURS = /@([a-z0-9-]+\.)*grayco-cs\.com$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
const mails = v => (s(v).match(/[^\s,;<>"'()]+@[^\s,;<>"'()]+/g) || []).map(low), flat = l => [].concat.apply([], l);
/* an address or a number as it is on record: 'a@b.com', 'Name <a@b.com>', { email }, '(901) 555-0100' */
const vals = v => flat((Array.isArray(v) ? v : v ? [v] : []).map(x => { const t = s(x && typeof x === 'object' ? x.email : x), m = mails(t); return m.length ? m : t ? [t] : []; }));

/* whom a person without the claim may read: the customer of the job and our subs, never an address or a number of the claim's other side */
function known(d, job, claims){
  const ok = new Set(), ph = new Set(), no = new Set(), noPh = new Set(), own = new Set(), ownPh = new Set(), add = (S, P, l) => l.forEach(v => { mails(v).forEach(e => S.add(e)); const n = d10(v); if (!/@/.test(s(v)) && n.length === 10) P.add(n); });
  if (job) { const c = require('./portalanswer.js').custOf(d, job); add(ok, ph, c.mails.concat(c.phones));
    [job, c.rec].filter(Boolean).forEach(x => add(own, ownPh, ['clientEmail', 'customerEmail', 'email', 'email2', 'billingEmail', 'clientPhone', 'customerPhone', 'phone', 'phone2', 'mobile', 'cell'].map(k => x[k])));
    arr(c.rec && c.rec.contacts).forEach(x => { if (SIDE.test([x.name, x.role, x.title, x.type, x.company, x.relation, x.label].map(s).join(' '))) add(no, noPh, [x.email, x.phone, x.cell, x.mobile]); }); }
  arr(d.subs).concat(arr(d.vendors)).forEach(x => add(SIDE.test([x.trade, x.type, x.category, x.kind].concat(x.trades || []).map(s).join(' ')) ? no : ok, SIDE.test([x.trade, x.type, x.category, x.kind].concat(x.trades || []).map(s).join(' ')) ? noPh : ph, [x.email, x.email2, x.contactEmail, x.phone, x.cell, x.mobile]));
  arr(claims).forEach(c => { add(ok, ph, [c.insuredEmail, c.insuredPhone]); add(own, ownPh, [c.insuredEmail, c.insuredPhone]); });
  /* the claim's own side wins, also when the same person is saved as the customer's contact, a sub or a vendor */
  arr(claims).forEach(c => { const L = c.links || {}, more = new Set(), morePh = new Set();
    [c.adjuster, c.deskAdjuster, c.ia, c.programContact].forEach(a => { if (a) add(no, noPh, [a.email, a.phone, a.cell, a.mobile]); }); add(no, noPh, [c.carrierEmail, c.claimsEmail, c.carrierPhone, (L.email || {}).to, (L.dash || {}).email, (L.xa || {}).email]);
    add(more, morePh, vals(c.recipients).concat(arr(c.notes).map(x => x.inbound && x.inbound.from))); more.forEach(e => { if (!own.has(e)) no.add(e); }); morePh.forEach(n => { if (!ownPh.has(n)) noPh.add(n); }); });   /* who was picked for the claim or wrote on it, unless it is the customer */
  no.forEach(e => ok.delete(e)); noPh.forEach(n => ph.delete(n)); return { mail: ok, phone: ph };
}
function keep(d, job, claims, items){
  const K = known(d, job, claims);
  return items.filter(x => {
    const k = s(x.kind) || 'email'; if (k !== 'email' && k !== 'text') return true;   /* the portal's own lines: the customer's */
    if (/^welcome_/.test(s(x.id))) return true;   /* our welcome text: it only ever goes to the customer and is kept without the number */
    const from = vals(x.from && x.from.email), to = vals(x.to).concat(vals(x.cc));
    if (k === 'text') { const n = (s(x.dir) === 'out' ? to : from).map(d10).filter(z => z.length === 10); return n.length > 0 && n.every(z => K.phone.has(z)); }
    const out = from.concat(to).filter(e => !OURS.test(e)); return out.length > 0 && out.every(e => K.mail.has(e));
  });
}
const insLead = l => l.isInsurance === true || l.insuranceClaim === true || !!s(l.claimNumber) || !!s(l.claimId) || low(l.leadRole) === 'insurance' || /insurance|claim/i.test(s(l.type) + ' ' + s(l.jobType));
/* the history of one job for one signed-in person. read(keys) = the CRM lists */
async function forPerson(who, pid, items, read){
  if (who && who.admin === true) return items;
  const L = require('./kvpieces.js').list, [projects, all] = await Promise.all([L('projects'), L('gc_claims')]), claims = arr(all).filter(c => s(c.projectId) === s(pid)), job = arr(projects).find(p => s(p.id) === s(pid)) || null;
  if (!claims.length && job && !require('../portal.js')._core.isInsJob(job)) return items;   /* not an insurance job */
  let lead = null; if (!claims.length && !job) { lead = arr((await read(['leads'])).leads).find(l => s(l.id) === s(pid)) || null; if (lead && !insLead(lead)) return items; }   /* no longer on the job list: nobody can tell any more, so it stays closed */
  const S = require('./claimsend.js'), P = await require('./mailguard.js').D.people(); if (!arr(P.staff).length) throw new Error('staff list');
  const c = claims.filter(x => x.deleted !== true).sort((a, b) => s(a.createdAt) < s(b.createdAt) ? 1 : -1)[0] || claims[0] || null, d = await read(['customers', 'subs', 'vendors', 'gc_team_settings']); let team = d.gc_team_settings; if (typeof team === 'string') { try { team = JSON.parse(team); } catch (e) { team = null; } }
  return await S.mayRole(who, job, P, c || {}, team, projects) ? items : keep(d, job || lead, claims, items);
}
module.exports = { forPerson, keep };
