/* netlify/functions/_lib/bidnotify.js — patch BIDNOTIFY (owner 12/9: three copies of one "[GrayCo CRM · Bids] Sub bid received (no matching
   bid job)" e-mail — his inbox, the office mailbox and the other Owner's mailbox, all in his Gmail).
   Who gets the "Sub bid received" e-mail (bid-inbox.js subBidMailTo), by assignment only — never a name or an address in the code:
     1. ONLY the bid job's PM and its estimator(s) (the bid-site job's PM / estimator, its Lead Inbox item's PM / estimator, the CRM
        lead / project the job is linked to — what subportal.js planReqContacts reads, without its "poster" / office fallbacks).
     2. Never the office mailbox, a group / role address (bids@, leads@ …, the Email Center's groups and aliases) or the Owners as such.
        An Owner who IS the job's PM or estimator is that PM / estimator and gets it.
     3. No PM yet (common while bidding) → the estimator alone.
     4. No job matched → NO e-mail. The bid waits in the CRM (Leads → 📨 Sub bids, and the To-Do's "sub bid on no estimator's bid to
        sort"). A MATCHED job with no PM and no estimator → NOTIFYROUTE (owner 12/9): where _lib/route.js sends a job's alert
        with nobody on it (the office by default), once — never the Owners.
     5. One e-mail per person per bid: addresses are compared after aliases (the Email Center's alias → mailbox, "+tag", the
        in.grayco-cs.com copy), and a ledger (gc_subbid_told) keeps who was already told about the same bid (the same sub, job, subject,
        words and files), so the same bid posted twice, or by two routes, is never e-mailed twice.
     6. 🌙 staff quiet hours by person (staffquiet.js: employees from 6 PM, Owners from 9 PM, to 7 AM): inside them the e-mail is held
        for that person's 7 AM bundle.
   Pure helpers + notify(rec, contacts, deps); bid-inbox.js gives the I/O. */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/;
const ROLES = ['PM', 'Estimator'];

/* the Email Center's addresses → { alias: { address → mailbox }, shared: { address: 1 } } (groups, and every mailbox an alias lands in) */
function book(center, extraShared){
  const alias = {}, shared = {};
  arr(center && center.aliases).forEach(a => {
    const ad = low(a && a.address); if (!ad) return;
    if (a.kind === 'group') shared[ad] = 1;
    else if (a.kind === 'alias' && low(a.mailbox)) { alias[ad] = low(a.mailbox); shared[low(a.mailbox)] = 1; }
  });
  arr(extraShared).map(low).filter(Boolean).forEach(e => { shared[e] = 1; });
  return { alias, shared };
}
/* one address as the mailbox it lands in */
function canon(e, bk){
  e = low(e).replace(/^.*<([^>]+)>.*$/, '$1');
  if (!EMAIL_RE.test(e)) return '';
  let [u, d] = e.split('@'); u = u.replace(/\+.*$/, ''); d = d.replace(/^in\./, '');
  e = u + '@' + d;
  const al = bk && bk.alias || {};
  for (let i = 0; i < 3 && al[e]; i++) e = al[e];
  return e;
}
/* the PM / estimator contacts → the people to e-mail, once each, never a shared / role mailbox */
function pick(contacts, bk, roles){
  roles = roles || ROLES;
  const out = [], byE = {}, byId = {};
  arr(contacts).forEach(c => {
    const rs = arr(c && c.roles).filter(r => roles.indexOf(r) >= 0); if (!rs.length) return;
    const e = canon(c.email, bk); if (!e || (bk && bk.shared && bk.shared[e])) return;
    const id = s(c.crmId || c.id);
    const have = byE[e] || (id && byId[id]);
    if (have) { rs.forEach(r => { if (have.roles.indexOf(r) < 0) have.roles.push(r); }); return; }
    const p = { email: e, name: s(c.name), roles: rs.slice(), id };
    byE[e] = p; if (id) byId[id] = p; out.push(p);
  });
  return out;
}
/* the same bid (posted twice, or reaching bids@ by two routes) → the same key */
function thSubj(t){ return low(t).replace(/^\s*(?:(?:re|fwd?|fw|aw|rv)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim(); }
function bidKey(rec){
  rec = rec || {};
  const words = low(rec.text).replace(/[^a-z0-9$.,]+/g, ' ').trim().slice(0, 600);
  const files = arr(rec.files).map(f => low(f && f.name) + ':' + (+(f && f.size) || 0)).sort().join('|');
  return 'sbk_' + crypto.createHash('sha256').update([low(rec.sub && rec.sub.email), s(rec.jobId), thSubj(rec.subject), words, files].join('\n')).digest('hex').slice(0, 24);
}
const LEDGER = 'gc_subbid_told', KEEP_DAYS = 60, KEEP_MAX = 2000;
/* claim (key, person) pairs not yet told → the people this run may tell (deps.kvCas: the inbox's compare-and-set) */
async function claim(kvCas, key, emails, now){
  let fresh = [];
  const at = new Date(now).toISOString(), cut = new Date(now - KEEP_DAYS * 864e5).toISOString();
  await kvCas(LEDGER, v => {
    const l = arr(v).filter(x => x && s(x.at) >= cut);
    fresh = emails.filter(e => !l.some(x => x.k === key && x.e === e));
    if (!fresh.length) return undefined;
    return l.concat(fresh.map(e => ({ k: key, e, at }))).slice(-KEEP_MAX);
  });
  return fresh;
}
async function release(kvCas, key, emails){
  if (!emails.length) return;
  try { await kvCas(LEDGER, v => arr(v).filter(x => !(x && x.k === key && emails.indexOf(x.e) >= 0))); } catch (e) {}
}
/* deps: { kvCas, center: async () => Email Center settings, shared: [role mailboxes], now: () => ms, owners: async () => [{ email, name, id }],
           quiet: async email → bool, hold: async (email, { subject, html }), send: async (email) → { ok, why } } */
async function notify(rec, contacts, deps){
  if (!rec || !s(rec.jobId)) return { ok: true, to: [], none: 'no matching bid job — shown in the CRM only (Leads → 📨 Sub bids)' };
  let center = null; try { center = deps.center ? await deps.center() : null; } catch (e) { center = null; }
  const bk = book(center, deps.shared);
  let people = pick(contacts, bk);
  /* patch NOTIFYROUTE (owner 12/9, decision 2: "anything about one job → that job's PM / estimator; none → the office; never the Owners"):
     a matched job with no PM and no estimator → where _lib/route.js sends a job's alert with nobody on it (the office by default) —
     no longer the Owners. deps.fallback → [emails] (the routed list; the office mailbox is allowed here, once) */
  if (!people.length && deps.fallback) { let o = []; try { o = arr(await deps.fallback()); } catch (e) { o = []; } const seen = {}; people = o.map(e => canon(e, bk)).filter(e => e && !seen[e] && (seen[e] = 1)).map(e => ({ email: e, name: '', roles: ['Routed'], id: '' })); }
  if (!people.length) return { ok: true, to: [], none: 'no PM or estimator on the job and nobody to route it to — shown in the CRM only (Leads → 📨 Sub bids)' };
  const key = bidKey(rec), now = deps.now ? deps.now() : Date.now();
  let mine; try { mine = await claim(deps.kvCas, key, people.map(p => p.email), now); } catch (e) { mine = people.map(p => p.email); }
  const out = { ok: true, to: [], held: [], already: people.map(p => p.email).filter(e => mine.indexOf(e) < 0), people, key }, failed = [];
  for (const e of mine) {
    let q = false; try { q = deps.quiet ? !!(await deps.quiet(e)) : false; } catch (x) { q = false; }
    if (q) { try { await deps.hold(e); out.held.push(e); continue; } catch (x) {} }
    let r; try { r = await deps.send(e); } catch (x) { r = { ok: false, why: 'send failed' }; }
    if (r && r.ok) out.to.push(e); else { failed.push(e); out.ok = false; out.why = s(r && r.why) || 'send failed'; }
  }
  await release(deps.kvCas, key, failed);   /* a retry may try those again */
  return out;
}
module.exports = { ROLES, LEDGER, book, canon, pick, bidKey, thSubj, claim, notify };
