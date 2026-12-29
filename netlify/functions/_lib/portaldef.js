'use strict';
/* GrayCo — patch PORTALDEF (owner 12/9: "show me the default for what customers, GCs, anyone in portal sees, I want to edit the default").
   The server's door to /portaldef-core.js (the same file the CRM page loads): the table lives in ONE gc_kv row "gc_portal_defaults".
     load(fresh)                 → the table (20 s cache per function instance; a read hiccup = the table we had, else the built-in default)
     save(kind, item, v, by)     → one cell (read → change → write when nobody wrote in between; every change kept in its log)
     kindFor(C, data, p, ident)  → { kind, base, why } — who is looking (ident = the portal session's HMAC of 'e:<email>' / 'p:<phone>')
     forRow(C, data, p, row)     → { kind, a } — a = what that person may see on this job (core.allows: the job's own cells > the company default)
     forEvent(C, event, data, p, body) → the same, finding the signed-in person from the request's x-portal-session (a link = the customer)
   Nothing here sends anything. A failure to tell who is looking = the job's own kind (the customer), as before this patch. */
const PD = require('../../../portaldef-core.js');
const KV_KEY = PD.KV_KEY;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function phone10(v){ if (/(?:ext(?:ension)?\.?|x|#)\s*\d{1,8}\s*$/i.test(s(v))) return ''; const d = s(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }   /* patch LSAEXT: a number with an extension: its last 10 digits are somebody else's phone */
function sbUrl(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); }
function hdr(extra){ const k = svc(), jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k); return Object.assign(jwt ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }, extra || {}); }

let CACHE = { at: 0, v: null };
async function readRow(){
  const r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + KV_KEY, { headers: hdr() });
  if (!r.ok) throw new Error('gc_portal_defaults read ' + r.status);
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { v: PD.norm(row && row.value), stamp: s(row && row.updated_at), exists: !!row };
}
async function load(fresh){
  if (!fresh && CACHE.v && Date.now() - CACHE.at < 20000) return CACHE.v;
  if (!svc()) return CACHE.v || PD.norm(null);
  try { const x = await readRow(); CACHE = { at: Date.now(), v: x.v }; return x.v; }
  catch (e) { return CACHE.v || PD.norm(null); }
}
/* one cell — 3 tries against someone else writing at the same moment */
async function save(kd, it, v, by){
  if (!svc()) throw new Error('no SUPABASE_SERVICE_KEY');
  for (let i = 0; i < 3; i++) {
    const cur = await readRow(), at = new Date().toISOString();
    const out = PD.setCell(cur.v, kd, it, v, by, at);
    if (!out.changed) return { ok: true, unchanged: true, table: cur.v };
    let r;
    if (cur.exists) r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?key=eq.' + KV_KEY + (cur.stamp ? '&updated_at=eq.' + encodeURIComponent(cur.stamp) : ''), { method: 'PATCH', headers: hdr({ Prefer: 'return=representation' }), body: JSON.stringify({ value: out.table, updated_at: at }) });
    else r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: KV_KEY, value: out.table, updated_at: at }) });
    if (!r.ok) throw new Error('gc_portal_defaults write ' + r.status);
    let rows = null; try { rows = await r.json(); } catch (e) { rows = null; }
    if (Array.isArray(rows) && rows.length === 0) {
      const again = await readRow();
      if (again.stamp !== cur.stamp) continue;
      const r2 = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KV_KEY, value: out.table, updated_at: at }) });
      if (!r2.ok) throw new Error('gc_portal_defaults write ' + r2.status);
    }
    CACHE = { at: Date.now(), v: out.table };
    return { ok: true, table: out.table, from: out.from };
  }
  throw new Error('busy');
}

/* the job's own kind: GC (we are the sub) / commercial / homeowner */
function baseOf(C, data, p){
  let gc = false, com = false;
  try { gc = !!C.portalStyle(data, p).gc; } catch (e) {}
  try { com = !!require('./portalshow.js').commercial(p, require('./portalcfg.js').custRec(data, p)); } catch (e) {}
  return { gc: gc, commercial: com, kind: PD.kindOf({ gc: gc, commercial: com }) };
}
function claimOf(data, p){ return arr(data && data.gc_claims).find(function(c){ return c && c.deleted !== true && s(c.projectId) === s(p.id); }) || null; }
async function kindFor(C, data, p, ident){
  const b = baseOf(C, data, p);
  if (!p || !ident) return { kind: b.kind, base: b.kind, why: 'link' };
  const H = require('./greetname.js').hmac, is = function(k){ return H(k) === String(ident); };
  const hasE = function(list){ return list.map(low).filter(Boolean).some(function(e){ return is('e:' + e); }); };
  const hasP = function(list){ return list.map(phone10).filter(Boolean).some(function(x){ return is('p:' + x); }); };
  let c = null; try { c = require('./portalcfg.js').custRec(data, p); } catch (e) {}
  c = c || {}; let unsure = false;   /* patch REFWHO: a list could not be read — who this is, is not certain */
  if (hasE([p.clientEmail, p.customerEmail, p.email, c.email].concat(arr(p.moreClientEmails))) || hasP([p.clientPhone, p.customerPhone, p.phone, c.phone])) return { kind: b.kind, base: b.kind, why: 'the customer' };
  const cl = claimOf(data, p) || {}, adj = cl.adjuster || {};
  if (hasE([p.adjusterEmail, p.tpaEmail, adj.email, cl.adjusterEmail]) || hasP([p.adjusterPhone, p.tpaPhone, adj.phone, cl.adjusterPhone])) return { kind: 'ins', base: b.kind, why: 'the job’s adjuster' };
  try {
    const mem = (await require('./greetname.js').members(data, p, true)).filter(function(m){ return m && m.status === 'active' && m.kind === 'customer'; });
    if (mem.some(function(m){ return (s(m.email) && is('e:' + low(m.email))) || (phone10(m.phone) && is('p:' + phone10(m.phone))); })) return { kind: 'team', base: b.kind, why: 'the customer’s team' };
  } catch (e) { unsure = true; }
  try {
    const r = await C.kvListRead('gc_portal_signups'), list = r ? arr(r.list) : []; if (!r) unsure = true;
    const gs = list.filter(function(x){ return x && x.status === 'granted' && x.grant && arr(x.grant.keys).some(function(k){ return H(k) === String(ident); }) && arr(x.grant.pids).concat([x.grant.pid]).map(s).indexOf(s(p.id)) > -1; });
    if (gs.length) {   /* patch REALTORREF: a realtor (they said so on "Other", staff said so, or an active realtor partner) → their OWN referral membership, only when they signed in with the e-mail they confirmed (the phone was only typed: signed in with it = closed) */
      const mark = gs.find(function(x){ return low(x.who) === 'realtor'; }), g = mark || gs[0], cust = !mark && low(g.kind) === 'customer';
      const out = { kind: cust ? b.kind : 'guest', base: b.kind, why: 'a portal sign-up' }; let rl = !!mark;
      if (!rl && !(cust && require('./portalsignup.js').nameMatch(g.name, p.client || p.customerName || p.customer))) { try { rl = !!(await require('./mkt2.js').realtorPartner(g.email)); } catch (e) { out.unsure = true; } }
      if (rl) { if (s(g.email) && is('e:' + low(g.email))) out.realtor = { email: low(g.email), name: s(g.name) }; else out.unsure = true; }
      return out;
    }
  } catch (e) { unsure = true; }
  return Object.assign({ kind: b.kind, base: b.kind, why: 'the customer’s account' }, unsure ? { unsure: true } : {});
}
async function forRow(C, data, p, row){
  let k = null; try { k = await kindFor(C, data, p, row && row.ident); } catch (e) { k = null; }
  const kind = k ? k.kind : 'home';
  const table = await load(false);
  return { kind: kind, base: k ? k.base : '', why: k ? k.why : '', unsure: !k || k.unsure === true, realtor: (k && k.realtor) || null, a: PD.allows(table, p, kind) };
}
function header(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? s(h[k]) : ''; }
async function forEvent(C, event, data, p, body){
  let ident = null;
  const tok = header(event, 'x-portal-token'), sess = header(event, 'x-portal-session');
  if (!C.TOKEN_RE.test(tok) && C.TOKEN_RE.test(sess)) { try { const r = await C.sessionRow(sess, s(body && body.projectId) || s(p && p.id)); ident = r ? r.ident || null : null; } catch (e) { ident = null; } }
  return forRow(C, data, p, { ident: ident });
}
module.exports = { PD: PD, KV_KEY: KV_KEY, load: load, save: save, readRow: readRow, kindFor: kindFor, forRow: forRow, forEvent: forEvent, baseOf: baseOf,
  _reset: function(){ CACHE = { at: 0, v: null }; } };
