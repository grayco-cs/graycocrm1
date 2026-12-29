/* patch AIWORK (owner 12/28) — the server side of "Add takeoff / AI work" (the page: /aiwork.js, the rules: /aiwork-core.js).
   One small row per piece of work in gc_admin_kv "gc_aiwork_<id>" (only this function and the admins reach that table; never the portal, the bid site or a role without prices):
     { v, id, kind, tool, source, title, day, savedAt, addedAt, late, leadId, pid, leadName, of, files: [{ ref, name, type, size, hash }], link,
       chat: { first, last, messages, attached }, by: { id, name, email } (the sign-in), person: { … } (whose work it is said to be),
       credit: { name, at } (the estimator the CRM showed when it was added), archivedAt, archivedBy }
   Who it counts for is worked out when it is read (aiwork-core creditAt), from the assignment on that day.
   list { since } · save { items } (the same id twice = one row) · archive { id, on }. Only people who may see takeoffs AND prices, by role.
   "by" comes from the sign-in, never from the page; only an admin may add for somebody else. Nothing is fetched from a link, nothing is sent. */
'use strict';
const C = require('../../../aiwork-core.js');
const PRE = 'gc_aiwork_', ID = /^[a-z0-9_-]{8,48}$/, REF = /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function parse(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
function no(code, error){ return { ok: false, code, error }; }

function realDeps(){
  const base = () => (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '') + '/rest/v1/gc_admin_kv'   /* not gc_kv: every staff sign-in reads that table, and these rows hold the address of a priced takeoff */;
  const H = x => { const k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, x || {}); };
  const rows = async r => { if (!r.ok) throw new Error('storage ' + r.status); return arr(await r.json()).map(x => ({ key: x.key, value: parse(x.value), at: s(x.updated_at) })); };
  return {
    now: () => new Date().toISOString(),
    async list(since){   /* pages of 1000, by the change time */
      let out = [], n = 0;
      for (;;) { const R = await rows(await fetch(base() + '?select=key,value,updated_at&key=like.' + PRE + '*&updated_at=gte.' + encodeURIComponent(since) + '&order=updated_at.asc,key.asc&limit=1000&offset=' + n, { headers: H() })); out = out.concat(R); n += R.length; if (R.length < 1000 || n >= 20000) return out; }
    },
    async get(id){ return (await rows(await fetch(base() + '?select=key,value,updated_at&key=eq.' + PRE + id, { headers: H() })))[0] || null; },
    async add(id, value, at){ return (await rows(await fetch(base() + '?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: PRE + id, value, updated_at: at }) }))).length > 0; },
    async change(id, value, at, was){ return (await rows(await fetch(base() + '?key=eq.' + PRE + id + '&updated_at=eq.' + encodeURIComponent(was), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value, updated_at: at }) }))).length > 0; }
  };
}

function person(u){ return { id: s(u && u.id).slice(0, 80), name: C.clean(u && u.name, 80), email: low(u && u.email).slice(0, 120) }; }
/* what a page sends → a clean row, or why not */
function cleanItem(x, who, users, now){
  if (!x || typeof x !== 'object') return { why: 'Nothing to save.' };
  const id = s(x.id); if (!ID.test(id)) return { why: 'This entry has no number of its own.' };
  const kind = C.KINDS[x.kind] ? x.kind : '', tool = C.TOOLS[x.tool] ? x.tool : '', source = C.SOURCES[x.source] ? x.source : '';
  if (!kind || !tool || !source) return { why: 'Pick what it is and what it was made with.' };
  const leadId = s(x.leadId).slice(0, 80), pid = s(x.pid).slice(0, 80); if (!leadId && !pid) return { why: 'Pick the lead or job.' };
  const day = s(x.day); if (!C.isDay(day) || day > C.dayOf(Date.parse(now) + 864e5)) return { why: 'Check the day it was done.' };
  const files = arr(x.files).slice(0, 20).map(f => f && REF.test(s(f.ref)) ? { ref: s(f.ref), name: C.clean(f.name, 160) || 'File', type: C.clean(f.type, 80), size: Math.max(0, Math.round(+f.size || 0)), hash: /^[0-9a-f]{64}$/.test(s(f.hash)) ? s(f.hash) : s(f.ref).slice(13, 77) } : null).filter(Boolean);
  const link = /^https:\/\/[^\s"'<>]{4,500}$/.test(s(x.link)) ? s(x.link) : '';
  if ((source === 'file' || source === 'pasted') && !files.length) return { why: 'Add the file or paste the result.' };
  if (source === 'link' && !link) return { why: 'That is not a link.' };
  let chat = null;
  if (source === 'chat') { const c = x.chat || {}; if (!C.isDay(c.first) || !C.isDay(c.last)) return { why: 'This chat has no day.' }; chat = { first: c.first, last: c.last, messages: Math.max(0, Math.min(1e6, Math.round(+c.messages || 0))), attached: files.length > 0 }; }
  const me = person(who); let forWho = me;
  if (x.person && low(x.person.email || x.person.name) && low(x.person.email) !== me.email && low(x.person.name) !== low(me.name)) {
    if (!who.admin) return { why: 'Only an admin can add work for somebody else.' };
    const u = arr(users).find(y => y && y.active !== false && ((low(x.person.email) && low(y.email) === low(x.person.email)) || (low(y.name) && low(y.name) === low(x.person.name)))); if (!u) return { why: 'That person is not on the staff list.' };
    forWho = person(u);
  }
  let saved = Date.parse(x.savedAt); const t = Date.parse(now); if (!(saved <= t + 6e4 && saved > t - 21 * 864e5)) saved = t;   /* saved on the phone without signal: the day it was pressed */
  const of = ID.test(s(x.of)) && s(x.of) !== id ? s(x.of) : '';
  return { row: { v: 1, id, kind, tool, source, title: C.clean(x.title, 160), day, savedAt: new Date(saved).toISOString(), addedAt: now, late: C.dayOf(saved) > day, leadId, pid, leadName: C.clean(x.leadName, 160), of, files, link, chat, by: me, person: forWho,
    credit: { name: C.clean(x.credit && x.credit.name, 80), at: new Date(saved).toISOString() }, archivedAt: '', archivedBy: '' } };
}
/* a private link is for the person who kept it and the admins */
function view(r, who){ if (!r || !r.link || who.admin || low(r.by && r.by.email) === low(who.email)) return r; return Object.assign({}, r, { link: '', linkKept: true }); }

async function act(D, who, body, users){
  if (!who || !who.seesPrices || !who.takeoffs) return no(403, 'Takeoffs and AI work are for people who estimate.');
  const now = D.now(), a = s(body && body.action);
  if (a === 'list') {
    let since = Date.parse(body.since); if (!isFinite(since)) since = Date.parse(now) - 760 * 864e5;
    const R = await D.list(new Date(since).toISOString());
    return { ok: true, at: R.length ? R[R.length - 1].at : '', items: R.map(x => view(x.value, who)).filter(x => x && x.id) };
  }
  if (a === 'save') {
    const L = arr(body.items).slice(0, 200), out = []; if (!L.length) return no(400, 'Nothing to save.');
    for (const x of L) {
      const c = cleanItem(x, who, users, now); if (!c.row) { out.push({ id: s(x && x.id), ok: false, error: c.why }); continue; }
      const r = c.row; let done = null;
      for (let n = 0; n < 4 && !done; n++) {
        const h = await D.get(r.id);
        if (!h) { if (await D.add(r.id, r, now)) done = { id: r.id, ok: true, item: r }; continue; }
        const o = h.value || {};
        if (r.source !== 'chat') { done = low(o.by && o.by.email) === low(who.email) ? { id: r.id, ok: true, already: true, item: view(o, who) } : { id: r.id, ok: false, error: 'This entry is already used.' }; break; }
        /* the same chat brought in again: the same row, with the newer count and the lead picked now. Who added it first stays */
        const newer = r.chat.messages >= (o.chat && o.chat.messages || 0), y = Object.assign({}, o, { leadId: r.leadId, pid: r.pid, leadName: r.leadName, kind: r.kind, archivedAt: '', archivedBy: '' });
        if (s(o.leadId) !== r.leadId || s(o.pid) !== r.pid) y.credit = r.credit;
        if (newer) { y.chat = r.chat; y.title = r.title; y.day = r.day; } if (r.files.length) { y.files = r.files; }
        y.chat = Object.assign({}, y.chat, { attached: arr(y.files).length > 0 }); y.late = C.dayOf(o.savedAt || o.addedAt) > y.day;
        if (JSON.stringify(y) === JSON.stringify(o)) { done = { id: r.id, ok: true, already: true, item: view(o, who) }; break; }
        y.changedAt = now; y.changedBy = person(who); if (await D.change(r.id, y, now, h.at)) done = { id: r.id, ok: true, already: true, item: view(y, who) };
      }
      out.push(done || { id: r.id, ok: false, retry: true, error: 'It could not be saved just now. Try again.' });
    }
    return { ok: true, results: out };
  }
  if (a === 'archive') {
    const id = s(body.id); if (!ID.test(id)) return no(400, 'Pick the entry.');
    for (let n = 0; n < 4; n++) {
      const h = await D.get(id); if (!h || !h.value) return no(404, 'This entry is not there any more.');
      const o = h.value; if (!who.admin && !who.office && low(o.by && o.by.email) !== low(who.email)) return no(403, 'Only the person who added it, the office or an admin can archive it.');
      const y = Object.assign({}, o, body.on === false ? { archivedAt: '', archivedBy: '' } : { archivedAt: now, archivedBy: person(who).name || person(who).email });
      if (await D.change(id, y, now, h.at)) return { ok: true, item: view(y, who) };
    }
    return no(409, 'It could not be saved just now. Try again.');
  }
  return no(400, 'Unknown request.');
}
module.exports = { act, cleanItem, realDeps, view, PRE };
