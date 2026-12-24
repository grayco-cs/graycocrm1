/* ============================================================================
   GrayCo — THE CARRIER'S MAIL STAYS WITH THE CLAIM (patch CARRIERMAIL, security check 12/24).   netlify/functions/_lib/carriermail.js

   The e-mail and text history of an insurance job (comms.js ?job=) also holds what the adjuster, the carrier and the program wrote.
   All of it: only for the people who may work on the claim (claimsend.js mayRole: an admin, the office, the insurance PM, the job's own PM).
   Everybody else, a superintendent, an assistant PM, another PM: only an e-mail or a text that is with the customer or a sub and with nobody else
   outside GrayCo. What we do not know (a new adjuster, a mail passed on inside GrayCo, an unknown number) stays hidden. An archived claim still counts.
   By role, never a name. A list that cannot be read means: no history (the caller says "busy"), never more than allowed.
   ========================================================================== */
'use strict';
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
  const ok = new Set(), ph = new Set(), no = new Set(), noPh = new Set(), add = (S, P, l) => l.forEach(v => { mails(v).forEach(e => S.add(e)); const n = d10(v); if (!/@/.test(s(v)) && n.length === 10) P.add(n); });
  if (job) { const c = require('./portalanswer.js').custOf(d, job); add(ok, ph, c.mails.concat(c.phones)); }
  arr(d.subs).concat(arr(d.vendors)).forEach(x => add(ok, ph, [x.email, x.email2, x.contactEmail, x.phone, x.cell, x.mobile]));
  arr(claims).forEach(c => { add(ok, ph, [c.insuredEmail, c.insuredPhone]); const L = c.links || {};
    [c.adjuster, c.deskAdjuster, c.ia, c.programContact].forEach(a => { if (a) add(no, noPh, [a.email, a.phone, a.cell, a.mobile]); }); add(no, noPh, [c.carrierEmail, c.claimsEmail, c.carrierPhone, (L.email || {}).to, (L.dash || {}).email, (L.xa || {}).email]); });
  no.forEach(e => ok.delete(e)); noPh.forEach(n => ph.delete(n)); return { mail: ok, phone: ph };
}
function keep(d, job, claims, items){
  const K = known(d, job, claims);
  return items.filter(x => {
    const k = s(x.kind) || 'email'; if (k !== 'email' && k !== 'text') return true;   /* the portal's own lines: the customer's */
    const from = vals(x.from && x.from.email), to = vals(x.to).concat(vals(x.cc));
    if (k === 'text') { const n = (s(x.dir) === 'out' ? to : from).map(d10).filter(z => z.length === 10); return n.length > 0 && n.every(z => K.phone.has(z)); }
    const out = from.concat(to).filter(e => !OURS.test(e)); return out.length > 0 && out.every(e => K.mail.has(e));
  });
}
/* the history of one job for one signed-in person. read(keys) = the CRM lists */
async function forPerson(who, pid, items, read){
  if (who && who.admin === true) return items;
  const L = require('./kvpieces.js').list, [projects, all] = await Promise.all([L('projects'), L('gc_claims')]), claims = arr(all).filter(c => s(c.projectId) === s(pid)), job = arr(projects).find(p => s(p.id) === s(pid)) || null;
  if (!claims.length && !(job && require('../portal.js')._core.isInsJob(job))) return items;   /* not an insurance job */
  const S = require('./claimsend.js'), P = await require('./mailguard.js').D.people(); if (!arr(P.staff).length) throw new Error('staff list');
  const c = claims.filter(x => x.deleted !== true).sort((a, b) => s(a.createdAt) < s(b.createdAt) ? 1 : -1)[0] || claims[0] || null, d = await read(['customers', 'subs', 'vendors', 'gc_team_settings']); let team = d.gc_team_settings; if (typeof team === 'string') { try { team = JSON.parse(team); } catch (e) { team = null; } }
  return await S.mayRole(who, job, P, c, team, projects) ? items : keep(d, job, claims, items);
}
module.exports = { forPerson, keep };
