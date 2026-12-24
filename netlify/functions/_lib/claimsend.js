/* ============================================================================
   GrayCo — who may send from claims@, and to whom (patch CLAIMSEND, owner 12/24).   netlify/functions/_lib/claimsend.js

   The server decides, not the page. By position, never by name:
     who      an admin, the office, the senior insurance project manager: any claim. The project manager of this claim's own job.
              An insurance project manager: his own claims and the ones nobody has yet (new mail lands with him), never another PM's (patch CLAIMOWN).
              Never a superintendent, a field worker, an assistant PM, an estimator, sales or marketing, also when the job names them.
     to whom  only an address that is on this claim: adjuster, desk adjuster, adjusting firm, the claim or program address, the people picked for the claim,
              the standard claims address from Integrations, the customer of the job, or somebody whose e-mail is filed on this claim and was confirmed.
     how many 30 e-mails an hour for one person; 12 files in one e-mail.
     files    only files of this claim or its job.
     an OK    an estimate of ours, an invoice and the completion package go out only after an admin's OK of exactly that file. A file's address in the
              storage is its own fingerprint (sha-256 of its bytes), so a changed file needs a new OK. The OK is kept where the page cannot write (approve()).
              A supplement request is the project manager's own OK (owner 12/13).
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
/* what goes with this item: [{ ref, name }] */
function filesOf(item){ const ev = (item && item.event) || {}, seen = new Set(); return arr((ev.reply || {}).files).concat([ev.doc, ev.estimate]).filter(f => f && s(f.ref) && !seen.has(s(f.ref)) && seen.add(s(f.ref))).map(f => ({ ref: s(f.ref), name: s(f.name) || 'a file' })); }   /* every file in it, whatever kind it says it is */
/* our own costs, sub bids and contracts are never an adjuster's business: such a paper needs an admin's OK too */
const INNER = /\b(bids?|quotes?|quotation|subs?|subcontract\w*|labou?r|costs?|contracts?|bills?|payroll|margins?|profit|takeoffs?)\b/i, inner = d => INNER.test([d.name, d.fileName, d.title, d.kind, d.type, d.cat, d.category].map(s).join(' | ').replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'));
const GUARDED = /^(estimate|invoice|package|final)$/, FP = /^sb:crm-files\/([0-9a-f]{64})\./;
/* the files of the claim → { ref → needs an admin's OK } */
function claimFiles(c){
  const m = new Map(), add = (ref, g) => { if (s(ref)) m.set(s(ref), m.get(s(ref)) || !!g); }, theirs = {}; arr(c.estimates).forEach(e => { if (e && !e.deleted) { if (e.side === 'carrier') theirs[s(e.fileRef)] = 1; add(e.fileRef, e.side !== 'carrier'); } });
  arr(c.docs).forEach(d => { if (d && !d.deleted) add(d.ref, !d.inbound && !theirs[s(d.ref)] && (GUARDED.test(s(d.kind)) || (s(d.kind) !== 'supplement' && inner(d)))); }); arr(c.supplements).forEach(x => { if (x && !x.deleted) add(x.ref, false); }); arr(c.photos).forEach(x => add(x && x.ref, false)); return m;
}
/* the marks one item needs OK'd: its guarded files, or the item itself when it carries numbers and no file */
function marks(item, m){ const F = filesOf(item), k = s(item.event && item.event.kind); const g = F.filter(f => m.get(f.ref) || GUARDED.test(k)).map(f => { const x = FP.exec(f.ref); return x ? x[1] : f.ref; }); return g.length || F.length || !GUARDED.test(k) ? g : ['item:' + s(item.id) + ':' + require('crypto').createHash('sha256').update(JSON.stringify([s(item.event.what), s(item.event.text), (e => [s(e.label), s(e.version), e.totals || 0])(item.event.estimate || {})])).digest('hex').slice(0, 24)]; }
const okKey = id => 'claimok:' + s(id);
/* the files this item takes along that are not on the claim but among the job's papers: also ref → needs an admin's OK (estimate, invoice, change order, pay app, sub bid, cost, contract) */
async function withJob(item, c){
  const m = claimFiles(c); if (!s(c.projectId)) return m;
  for (const f of filesOf(item).slice(0, 12)) { if (m.has(f.ref)) continue; const r = await MG.D.sb('gc_kv?select=key,value&key=like.doc:*&value->>ref=eq.' + encodeURIComponent(f.ref)); if (!r.ok) throw new Error('job papers'); const rows = await r.json();
    const d = arr(rows).map(x => { let v = x && x.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }).find(d => d && d.deleted !== true && s(d.pid || d.projectId) === s(c.projectId)); if (d) m.set(f.ref, !!require('./moneypaper.js').moneyPaper(d) || inner(d)); }
  return m;
}
/* an admin's OK for the items of one approval: { claimId, items } */
async function approve(who, o){
  try { const P = await MG.D.people(), row = arr(P.staff).find(r => r && low(r.email) === low(who && who.email)); if (!row || row.active === false || !require('./staff-role.js').isAdmin(Object.assign({}, row, { ok: true }))) return { ok: false, status: 403, error: 'Only an admin can approve this.' };
    const c = arr(await kv('gc_claims')).find(x => x && s(x.id) === s(o && o.claimId) && x.deleted !== true); if (!c) return { ok: false, error: 'This claim is not saved yet. Try again in a minute.' };
    const l = []; for (const i of arr(o.items).slice(0, 40)) if (i) l.push(...marks(i, await withJob(i, c))); if (!l.length) return { ok: true, n: 0 };
    const T = await MG.D.table(), r = await CM.change(T, okKey(c.id), v => { const m = v && typeof v === 'object' ? v : {}; l.forEach(k => { m[k] = { by: low(who.email), at: new Date().toISOString() }; }); return m; }); return r.ok ? { ok: true, n: l.length } : { ok: false, error: 'The OK could not be saved. Try again.' };
  } catch (e) { return { ok: false, error: 'The CRM database did not answer. Try again in a minute.' }; }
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
    const F = filesOf(item); if (F.length > 12) return no('12 files are the most for one e-mail. Send the others in a second one.', { permanent: true });
    const own = await withJob(item, c); for (const f of F) if (!own.has(f.ref)) return no('Not sent: "' + f.name + '" is not a file of this claim or its job.');
    const need = marks(item, own); if (need.length) { const have = (await MG.D.read(okKey(c.id))).v || {}; if (need.some(k => !have[k])) return no('It waits for an admin’s OK of exactly this file.', { needsOk: true }); }
    const u = arr(P.users).find(x => x && low(x.email) === low(who.email)), n = await MG.D.hit('csend:' + low(who.email), 3600);
    if (n > HOUR_MAX) return no('30 e-mails in one hour is the limit for one person. It goes out a little later.', { wait: 20 * 60e3 });
    let firm = false; try { firm = await business(l, c, job, settings); } catch (e) { firm = null; }
    return { ok: true, claimId: s(c.id), firmTo: firm ? l : [], unsure: firm === null, facts: { claimNumber: s(c.claimNumber), insured: s(c.insured || (job && job.client)), projectName: s(job && job.name), address: s(c.address || (job && (job.address || job.jobAddress))) }, role, name: s(u && u.name) || s(who.name) || low(who.email), first: l.filter(x => !arr(c.notes).some(y => y && arr(y.sentTo).indexOf(x) >= 0)) };
  } catch (e) { return no('The CRM database did not answer. Nothing was sent; it is tried again.'); }
}
/* one line on the claim (the claim's own time of change stays: the page's newer edits win as before) */
async function log(ok, item, what, to, via, held){
  const l = split(to), id = 'N-SENT-' + s(item.id), text = (l.length ? held ? 'E-mail waiting, it goes out in the morning or after an OK, to ' : 'E-mail sent to ' + l.join(', ') : 'Sent to ' + s(via)) + ': ' + (s(what) || 'Update') + (filesOf(item).length ? ' (' + filesOf(item).map(f => f.name).join(', ') + ')' : '') + (ok.first.length && l.length ? '. First e-mail to this address on the claim.' : '');
  try { return await CM.change('gc_kv', 'gc_claims', v => { const c = arr(v).find(x => x && s(x.id) === ok.claimId); if (!c) return undefined;
    c.notes = arr(c.notes).filter(n => !(n && n.id === id)).concat([{   /* patch HELDMAIL: sent again after data-entry mode kept it back: the line gets the day it really went */ id, at: new Date().toISOString(), by: ok.name, text, internal: true, sentTo: l, filedBy: 'server' }]); return v; }); } catch (e) { return { ok: false }; }
}
module.exports = { check, log, approve, marks, mayRole, addresses, HOUR_MAX };
