/* ============================================================================
   GrayCo — who may send from claims@, and to whom (patch CLAIMSEND, owner 12/24).   netlify/functions/_lib/claimsend.js

   The server decides, not the page. By position, never by name:
     who      an admin, the office, the senior insurance project manager: any claim. The project manager of this claim's own job.
              An insurance project manager: his own claims and the ones nobody has yet (new mail lands with him), never another PM's (patch CLAIMOWN).
              Never a superintendent, a field worker, an assistant PM, an estimator, sales or marketing, also when the job names them.
     to whom  only an address that is on this claim: adjuster, desk adjuster, adjusting firm, the claim or program address, the people picked for the claim,
              the standard claims address from Integrations, the customer of the job, or somebody whose e-mail is filed on this claim and was confirmed.
     how many 30 e-mails an hour for one person.
     log      every e-mail is one line on the claim: who sent it, when, to whom, what; the first e-mail to a new address says so.
   A database that does not answer means: nothing goes out, it is tried again.
   ========================================================================== */
'use strict';
const CM = require('./claimmail.js'), MG = require('./mailguard.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const HOUR_MAX = 30, INS = /^(senior_)?insurance_pm$/, NEVER = /^(superintendent|field_supervisor|field_tech|env_tech|apm|estimator|senior_estimator|sales_canvasser|marketing_manager)$/, ADDR = /^[^@\s,;<>"']+@[^@\s,;<>"']+\.[^@\s,;<>"']+$/;
const split = v => s(v).split(/[,;\s]+/).map(low).filter(Boolean), kv = async key => (await CM.readKv('gc_kv', key)).v;

/* patch CLAIMOWN: the senior insurance PM = by position, by his role's words, or by the lead role in Admin */
function senior(id, row, u, P, team){
  if (id === 'senior_insurance_pm') return true; const PR = require('./pickroles.js');
  if ([u && u.role, row.profile].some(x => /^senior/.test(low(x)) && PR.insPm(x))) return true;
  try { const h = require('./lead-roles.js').holder('insurance', team, P.users); return !!h && !!h.email && low(h.email) === low(row.email); } catch (e) { return false; }
}
/* his own claim, or nobody's: the job's PM counts; without a job (or a job without a PM) the PM written on the claim. A job that is not on the list: refused */
function ownOrFree(e, u, c, job, P, projects){
  if (!c) return true;   /* not saved yet: check() says so and it is tried again */
  if (s(c.projectId) && !job) return false;
  if (job && (s(job.pm) || s(job.projectManager) || s(job.pmName))) { const pm = require('../portal.js')._core.pmOf({ users: P.users, projects }, job); return !!pm && low(pm.email) === e; }   /* the PM it has now; an old e-mail or name left on the job does not count */
  const by = job ? low(job.pmEmail) || low(job.projectManagerEmail) : ''; if (by) return by === e;
  const on = low(c.pm) || low(c.owner); return !on || on === e || (!!u && !!s(u.name) && on === low(u.name));
}
/* 'admin' · 'office' · 'insurance' · 'pm' (of this job) · '' = may not */
async function mayRole(who, job, P, c, team, projects){
  const e = low(who && who.email); if (!e) return ''; const row = arr(P.staff).find(r => r && low(r.email) === e); if (!row || row.active === false) return '';
  if (require('./staff-role.js').isAdmin(Object.assign({}, row, { ok: true }))) return 'admin';
  const PS = require('./positions-store.js'); let id = ''; try { const p = PS.positionOf(row, P.users, await PS.load()); id = s(p && p.id); } catch (x) {}
  if (low(row.role) === 'marketing' || low(row.profile) === 'marketing' || row.mkt_active === true || NEVER.test(id)) return '';
  if (INS.test(id)) { const u = arr(P.users).find(x => x && low(x.email) === e && x.active !== false); return senior(id, row, u, P, team) || ownOrFree(e, u, c, job, P, projects) ? 'insurance' : ''; }
  if (require('./office-access.js').isOfficeRow(row, P.users, e)) return 'office';
  return require('./jobpm.js').assigned({ email: e }, job, P.users) ? 'pm' : '';
}
function addresses(c, job, settings, inbox){
  const L = c.links || {}, out = new Set(), add = v => split(v).forEach(x => { if (ADDR.test(x)) out.add(x); });
  [c.adjuster, c.deskAdjuster, c.ia].forEach(p => add(p && p.email)); add((L.email || {}).to); add((L.dash || {}).email); add((L.xa || {}).email); arr(c.recipients).forEach(add);
  const st = settings && typeof settings === 'object' ? settings : {}; add(((st.programs || {}).email || {}).to); if (job) { add(job.clientEmail); add(job.customerEmail); }
  arr(inbox).forEach(x => { if (x && x.match && s(x.match.claimId) === s(c.id) && /^(matched|applying|applied)$/.test(x.status) && !(x.sender && x.sender.label)) add(x.from && x.from.email); });
  return out;
}
/* data-entry mode: an e-mail a person sends to the insurance side of the claim goes out; the customer stays in the pause. Never the customer of
   the job and never an address that a customer record has, whichever box of the claim it stands in; somebody who is not the claim's adjuster or program
   address also not when he is one of the job's contacts */
async function business(l, c, job, st){
  if (!l.length) return false; const L = c.links || {}, set = v => new Set([].concat.apply([], v.map(split))), home = set([job && job.clientEmail, job && job.customerEmail, c.insuredEmail, c.clientEmail, c.email]);
  const firm = set([c.adjuster, c.deskAdjuster, c.ia, L.dash, L.xa].map(p => p && p.email).concat((L.email || {}).to, (((st || {}).programs || {}).email || {}).to));
  const near = set(arr(job && job.contacts).map(x => x && x.email));   /* a spouse on the job's own contacts */
  for (const x of l) { if (home.has(x) || (!firm.has(x) && near.has(x))) return false; const w = await require('./newcust.js').who([x], { fresh: true }); if (w === 'unreadable') return null; if (w !== 'none' && w !== 'sub') return false; }
  return true;
}
const no = (error, x) => Object.assign({ ok: false, error }, x);

/* before an item goes out → { ok, who, claim, to } or the answer for the page. Nobody learns anything about a claim he may not work on. */
async function check(who, item, to){
  let claims, projects, settings, inbox, P;
  try { const id = s(item && item.claim && item.claim.id); claims = arr(await kv('gc_claims')); projects = await require('./kvpieces.js').list('projects'); P = await MG.D.people(); if (!arr(P.staff).length) throw new Error('staff list');
    const c = claims.find(x => x && id && s(x.id) === id && x.deleted !== true), job = c ? projects.find(x => x && s(x.id) === s(c.projectId)) || null : null, role = await mayRole(who, job, P, c, await kv('gc_team_settings'), projects);
    if (!role) return no('Only this claim\'s project manager can send this. Ask the office.', { notYou: true, status: 403 });
    if (!c) return no('This claim is not saved yet. It is tried again by itself.');
    settings = await kv('gc_integration_settings'); inbox = await kv('gc_claim_inbox');
    const l = split(to); if (l.length) { const okA = addresses(c, job, settings, inbox), bad = l.filter(x => !okA.has(x)); if (bad.length) return no('Not sent: ' + bad.join(', ') + ' is not on this claim. Save the address on the claim first.'); }
    const u = arr(P.users).find(x => x && low(x.email) === low(who.email)), n = await MG.D.hit('csend:' + low(who.email), 3600);
    if (n > HOUR_MAX) return no('30 e-mails in one hour is the limit for one person. It goes out a little later.', { wait: 20 * 60e3 });
    let firm = false; try { firm = await business(l, c, job, settings); } catch (e) { firm = null; }
    return { ok: true, claimId: s(c.id), firmTo: firm ? l : [], unsure: firm === null, facts: { claimNumber: s(c.claimNumber), insured: s(c.insured || (job && job.client)), projectName: s(job && job.name), address: s(c.address || (job && (job.address || job.jobAddress))) }, role, name: s(u && u.name) || s(who.name) || low(who.email), first: l.filter(x => !arr(c.notes).some(y => y && arr(y.sentTo).indexOf(x) >= 0)) };
  } catch (e) { return no('The CRM database did not answer. Nothing was sent; it is tried again.'); }
}
/* one line on the claim (the claim's own time of change stays: the page's newer edits win as before) */
async function log(ok, item, what, to, via, held){
  const l = split(to), id = 'N-SENT-' + s(item.id), text = (l.length ? held ? 'E-mail waiting, it goes out in the morning or after an OK, to ' : 'E-mail sent to ' + l.join(', ') : 'Sent to ' + s(via)) + ': ' + (s(what) || 'Update') + (ok.first.length && l.length ? '. First e-mail to this address on the claim.' : '');
  try { return await CM.change('gc_kv', 'gc_claims', v => { const c = arr(v).find(x => x && s(x.id) === ok.claimId); if (!c) return undefined;
    c.notes = arr(c.notes).filter(n => !(n && n.id === id)).concat([{   /* patch HELDMAIL: sent again after data-entry mode kept it back: the line gets the day it really went */ id, at: new Date().toISOString(), by: ok.name, text, internal: true, sentTo: l, filedBy: 'server' }]); return v; }); } catch (e) { return { ok: false }; }
}
module.exports = { check, log, mayRole, addresses, HOUR_MAX };
