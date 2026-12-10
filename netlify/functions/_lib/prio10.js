/* ============================================================================
   GrayCo — ONLY PRIORITY 10 LEADS GO ON THE BID PORTAL (patch PRIO10).   netlify/functions/_lib/prio10.js

   Owner 12/10: "only priority 10 jobs go on the portal" … "all 10s don't auto become in portals, we still add in portals but have to be
   a 10 to be in the portal".

   THE GATE — a lead whose priority is below 10 (or not set) is never put ON the bid portal:
        bid-hub.js op postjob (📢 Put on bid portal, 📢 Put selected on bid portal, 📢 Ready to post — all the same op) answers 409
        "Only priority 10 leads go on the bid portal — set it to 10 first".
      · an Owner / admin / executive (by ROLE — _lib/adminpost.js posterOf, the same check) may post any lead: ADMINPOST makes
        that post priority 10 itself;
      · a job ALREADY on the portal stays there and can still be edited / saved (the gate is only for putting it on);
      · a post for a CRM job (pid) or a bid site job with no lead is not a lead post — unchanged.
      The lead's priority lives in two places — the lead (priority 1–10, prioritySetAt, prioritySetBy) and the pages' person-set
      record (gc_kv gc_lead_keep, f.prio = { v, at, by }, patch LEADKEEP). Both are read; the newest time wins.

   NOT AUTOMATIC: setting a lead to 10 puts nothing on the portal — a person still posts it with 📢; being a 10 only lets it go on.
   Tests: tools/tests/test_PRIO10_fn.mjs
   ========================================================================== */
'use strict';
const PRIO = 10, KEEP = 'gc_lead_keep';
const MSG = 'Only priority 10 leads go on the bid portal — set it to 10 first';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function tms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function AP(){ return require('./adminpost.js'); }

const _D = {
  kv: keys => require('../portal.js')._core.kvRead(keys)   /* gc_kv: the CRM's leads + the pages' person-set record */
};

/* ── priority ── */
function prioN(v){ const n = +v; return n >= 1 && n <= 10 && Math.round(n) === n ? n : 0; }
/* the identity keys the pages use for a lead (patch LEADKEEP keys(): ids, merged ids, the inbox item) */
function keysOf(l, id){
  const out = []; l = l || {}; id = s(id) || s(l.id);
  if (id) { out.push('id:' + id); if (/^LI-/.test(id)) out.push('id:LEADIN-' + id.slice(3), 'ib:' + id); if (/^LEADIN-/.test(id)) out.push('ib:LI-' + id.slice(7)); }
  arr(l.mergedFrom).forEach(x => { if (s(x)) out.push('id:' + s(x)); });
  if (s(l.inboxId)) out.push('ib:' + s(l.inboxId), 'id:LEADIN-' + s(l.inboxId).replace(/^LI-/, ''));
  if (s(l.inboxLinked)) out.push('ib:' + s(l.inboxLinked));
  return out.filter((k, i, a) => a.indexOf(k) === i);
}
function keepRec(db, ks){
  const recs = arr(obj(db).recs);
  for (const pre of ['id:', 'ib:']) for (const k of ks) if (k.indexOf(pre) === 0) { const r = recs.find(x => x && arr(x.k).indexOf(k) > -1); if (r) return r; }
  return null;
}
/* the lead's priority → { v, at, by, from } — the newest time wins (the lead's own stamp, or the person-set record) */
function prioOf(l, db, id){
  l = l || {}; const own = prioN(l.priority) ? { v: prioN(l.priority), at: s(l.prioritySetAt), by: s(l.prioritySetBy), from: 'lead' } : null;
  const r = keepRec(db, keysOf(l, id)), x = r && obj(r.f).prio, kp = x && prioN(x.v) ? { v: prioN(x.v), at: s(x.at), by: s(x.by), from: 'keep' } : null;
  if (own && kp) return tms(kp.at) > tms(own.at) ? kp : own;
  return own || kp || { v: 0, at: '', by: '', from: '' };
}
function findLead(leads, id){
  id = s(id); if (!id) return null; const L = arr(leads).filter(l => l && !l.deleted && !l._deleted);
  const alt = /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : /^LEADIN-/.test(id) ? 'LI-' + id.slice(7) : '';
  return L.find(l => s(l.id) === id) || (alt && L.find(l => s(l.id) === alt)) || L.find(l => s(l.inboxId) === id || (alt && s(l.inboxId) === alt)) || L.find(l => arr(l.mergedFrom).map(s).indexOf(id) > -1) || null;
}
async function leadNow(id){
  const d = obj(await _D.kv(['leads', KEEP])), l = findLead(d.leads, id);
  return { lead: l, prio: prioOf(l, d[KEEP], id), db: d[KEEP] };
}
/* ── A. the gate ── who: bid-hub's whoIs; ref = { leadId, pid, job (the bid job before this post, or null), inboxItem }
   → null (may post) or { code: 409, error: MSG, prio10: { priority } } ── */
async function gate(who, ref){
  ref = ref || {}; const leadId = s(ref.leadId) || s(ref.inboxItem);
  if (!leadId || s(ref.pid)) return null;                 /* not a lead post */
  if (AP().onPortal(ref.job)) return null;                 /* already on the portal: it stays, edits are fine */
  let p = null; try { p = await AP().posterOf(who, { admin: who && who.admin === true, exec: who && who.exec === true }); } catch (e) { p = null; }
  if (p) return null;                                      /* an Owner / admin / executive: ADMINPOST makes it 10 */
  let n; try { n = await leadNow(leadId); } catch (e) { return { code: 503, error: 'The lead\'s priority could not be read — try again.' }; }
  if (n.prio.v >= PRIO) return null;
  return { code: 409, error: MSG, prio10: { priority: n.prio.v || 0 } };
}

module.exports = { PRIO, MSG, prioN, keysOf, keepRec, prioOf, findLead, leadNow, gate, _D };
