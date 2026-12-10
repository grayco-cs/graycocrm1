/* ── patch SUBPLANS (owner 12/10: "I just had a sub call me about plans. I don't want that to happen as the admin even if I'm PM. He should
   call the estimator, or he can request plans if there are no plans.") ─────────────────────────────────────────────────────────────────
   ONE rule for every place a sub / supplier sees a GrayCo contact about a job or a bid (the bid site, the sub portal, the invite / award
   e-mails, the plan room):
     • plans / bid / scope questions → the job's ESTIMATOR; the job has none → the bid's (the CRM lead's) estimator;
     • a person whose ROLE is Owner / Admin / Executive is never that contact — not as the estimator, not as the PM (an Owner / Admin who is
       also the job's PM is still not shown), not as "who posted it";
     • nobody left → the company's main office line (_lib/brand.js BRAND.phone / BRAND.email — the CRM's GC.phone), never a person.
   By role only (gc_staff role, the CRM people list's role / title / pay type, OWNER_EMAILS) — never by a person's name in code.
   Pure: the callers hand in the people lists and the role test; nothing here reads or writes the database. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function okEmail(e){ return /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(s(e)); }

/* the company's main office line — _lib/brand.js BRAND (the CRM's GC.phone / GC.email): the number on every GrayCo paper */
function office(o){
  let B = {}; try { B = require('./brand.js').BRAND || {}; } catch (e) { B = {}; }
  o = o || {};
  return { role: 'office', name: s(o.name) || 'GrayCo office', phone: s(o.phone) || s(B.phone) || '(901) 585-0944', email: low(o.email) || low(B.email) || 'office@grayco-cs.com' };
}

/* fn({ email, name }) → true when that person's ROLE is Owner / Admin / Executive.
   o = { staff: gc_staff rows [{ email, role }], users: the CRM people list, owners: OWNER_EMAILS list, officeEmails: [the office line's e-mails] } */
function bossTest(o){
  o = o || {};
  const staff = arr(o.staff), users = arr(o.users), owners = arr(o.owners).map(low).filter(Boolean), offi = arr(o.officeEmails).map(low).filter(Boolean);
  const memo = {};
  return function(p){
    p = p && typeof p === 'object' ? p : { email: p };
    const e0 = low(p.email), n = low(p.name).replace(/\s+/g, ' ');
    let u = e0 ? users.find(function(x){ return x && low(x.email) === e0; }) || null : null;
    if (!u && n) u = users.find(function(x){ return x && low(x.name).replace(/\s+/g, ' ') === n; }) || null;
    const e = e0 || low(u && u.email);
    const key = e + '|' + n; if (key in memo) return memo[key];
    if (e && offi.indexOf(e) > -1) return (memo[key] = false);
    if (e && owners.indexOf(e) > -1) return (memo[key] = true);
    const g = e ? staff.find(function(x){ return x && low(x.email) === e; }) || null : null;
    if (!g && !u) return (memo[key] = false);
    let np = 'other'; try { np = require('./notifyprefs.js').roleOf(u || {}, s(g && g.role), false); } catch (er) {}
    let r = {}; try { r = require('./bidform.js').rolesOf(s(g && g.role), u || {}); } catch (er) {}
    return (memo[key] = np === 'owner' || np === 'admin' || !!r.admin || !!r.exec);
  };
}

/* the people who could be the estimator, best first: [{ name, email, phone }] —
   job = the bid job (contacts.est*, estimatorEmail, estimatorId → idEmail), project = the CRM job (estimator / estimatorName / estimatorEmail),
   lead = the CRM lead / bid (estimator / estimatorEmail) */
function estimatorCands(o){
  o = o || {};
  const job = o.job || {}, c = (job.contacts && typeof job.contacts === 'object') ? job.contacts : {}, out = [];
  const idEmail = typeof o.idEmail === 'function' ? o.idEmail : function(){ return ''; };
  if (s(c.estName) || okEmail(c.estEmail)) out.push({ name: s(c.estName), email: low(c.estEmail), phone: s(c.estPhone) });
  if (okEmail(job.estimatorEmail) || s(job.estimatorName)) out.push({ name: s(job.estimatorName), email: low(job.estimatorEmail), phone: '' });
  if (s(job.estimatorId)) { const em = low(idEmail(s(job.estimatorId))); if (okEmail(em)) out.push({ name: '', email: em, phone: '' }); }
  [o.project, o.lead].forEach(function(x){
    if (!x || typeof x !== 'object') return;
    const nm = s(x.estimator || x.estimatorName), em = low(x.estimatorEmail);
    if (nm || okEmail(em)) out.push({ name: /@/.test(nm) ? '' : nm, email: okEmail(em) ? em : (okEmail(nm) ? low(nm) : ''), phone: '' });
  });
  return out;
}

/* pick the sub's plans / bid / scope contact from the candidates: the first real, active, non-Owner/Admin person; else the office.
   A name that matches nobody in the people list (no e-mail either) cannot be checked → skipped (the office instead). */
function pick(cands, o){
  o = o || {};
  const users = arr(o.users), boss = typeof o.isBoss === 'function' ? o.isBoss : function(){ return true; };
  const phoneOf = typeof o.phoneOf === 'function' ? o.phoneOf : function(u){ return s(u && (u.phone || u.cell || u.mobile)); };
  const offi = arr(o.officeEmails).map(low);
  for (const c of arr(cands)) {
    const e0 = low(c.email), n = low(c.name).replace(/\s+/g, ' ');
    let u = e0 ? users.find(function(x){ return x && low(x.email) === e0; }) || null : null;
    if (!u && n) u = users.find(function(x){ return x && low(x.name).replace(/\s+/g, ' ') === n; }) || null;
    const em = e0 || low(u && u.email);
    if (!em && !u) continue;                          /* cannot be checked */
    if (u && u.active === false) continue;            /* has left */
    if (em && offi.indexOf(em) > -1) continue;        /* the office line is the fallback, below */
    if (boss({ email: em, name: s(c.name) || s(u && u.name) })) continue;   /* Owner / Admin / Executive: never */
    const same = !!u && ((!!e0 && low(u.email) === e0) || (!!n && low(u.name).replace(/\s+/g, ' ') === n));
    return { role: 'estimator', name: s(u && u.name) || s(c.name) || em.split('@')[0], phone: s(c.phone) && (!u || same) ? s(c.phone) : phoneOf(u), email: em };
  }
  return office(o.office);
}

/* a sub-facing PM: null when the PM is an Owner / Admin / Executive by role (the caller shows the office line or the estimator instead) */
function subPm(pm, isBoss){
  if (!pm || typeof pm !== 'object') return pm;
  if (!s(pm.name) && !s(pm.email)) return pm;
  return isBoss({ email: low(pm.email), name: s(pm.name) }) ? null : pm;
}

/* the words a sub reads next to the contact */
function line(c, es){
  if (!c) return '';
  const bits = [c.phone, c.email].filter(Boolean).join(' · ');
  if (c.role === 'office') return (es ? 'Preguntas sobre planos, la oferta o el alcance: la oficina de GrayCo' : 'Plans, bid or scope questions: the GrayCo office') + (bits ? ' — ' + bits : '');
  return (es ? 'Preguntas sobre planos, la oferta o el alcance: el estimador, ' : 'Plans, bid or scope questions: the estimator, ') + s(c.name) + (bits ? ' — ' + bits : '');
}

module.exports = { office, bossTest, estimatorCands, pick, subPm, line, okEmail };
