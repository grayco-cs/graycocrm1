/* patch SUBCO (Owner 12/9: "This is the same company — 2 people but same company"): on the bid site each person signs in with their OWN login
   and sees their COMPANY's bids (read-only for a coworker's bid — only its sender changes it; the server's own user_id check stays).
   The companies come from the CRM: when an Owner / the office clicks 🏢 Combine on two sub records (or ↩ Undo / Split), the CRM writes
   gc_kv "gc_sub_cos" = { v: 1, cos: { <CRM sub id>: { name, emails: [...], userIds: [...], at, by } } } — only Owner-combined companies,
   never a guess. Read here (30 s cache). Nothing is e-mailed from here.
   siblings(who, deps) → null | { id, name, emails: [the others' e-mails], userIds: [the others' bid-site ids] } */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
let cache = null;
async function load(kvRead, force){
  if (!force && cache && Date.now() - cache.at < 30e3) return cache.v;
  let v = {}; try { v = (await kvRead(['gc_sub_cos'])).gc_sub_cos || {}; if (typeof v === 'string') v = JSON.parse(v); } catch (e) { v = {}; }
  if (!v || typeof v !== 'object') v = {};
  cache = { at: Date.now(), v: v }; return v;
}
function coOf(v, emails, ids){
  const cos = v && v.cos && typeof v.cos === 'object' ? v.cos : {};
  const E = emails.map(low).filter(Boolean), I = ids.map(s).filter(Boolean);
  for (const k of Object.keys(cos)) {
    const c = cos[k]; if (!c || c.undone) continue;
    const ce = arr(c.emails).map(low), ci = arr(c.userIds).map(s);
    if (E.some(e => ce.indexOf(e) > -1) || I.some(i => ci.indexOf(i) > -1)) return { id: k, name: s(c.name), emails: ce, userIds: ci };
  }
  return null;
}
async function siblings(who, deps){
  if (!who || who.isAdmin || !who.profile) return null;
  const mine = [low(who.email), low(who.profile.email)].filter(Boolean), me = s(who.profile.id);
  const c = coOf(await load(deps.kvRead), mine, [me]); if (!c) return null;
  const emails = c.emails.filter(e => mine.indexOf(e) < 0);
  let ids = c.userIds.filter(i => i && i !== me);
  if (emails.length && deps.listRows && deps.eq && deps.inList) {
    try { (await deps.listRows([deps.eq('collection', 'users'), deps.inList('email', emails)])).forEach(r => { const d = r.data || {}; if ((d.role === 'sub' || d.role === 'supplier') && s(d.id) && s(d.id) !== me && ids.indexOf(s(d.id)) < 0) ids.push(s(d.id)); }); } catch (e) {}
  }
  if (!emails.length && !ids.length) return null;
  return { id: c.id, name: c.name, emails: emails, userIds: ids };
}
module.exports = { siblings, coOf, load, _reset: function(){ cache = null; } };
