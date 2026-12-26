/* No e-mail is lost between "Resend was told 200" and "it is in the CRM". Every e-mail to one of GrayCo's own addresses gets ONE row of
   its own in the inbox's private table (key "mailin:<id>"), written BEFORE the work starts. One row per e-mail: nobody else writes it, so
   it is never "busy". The row says where the e-mail stands:
     work   being read now (until: when somebody else may take it, for a server that stopped in the middle)
     wait   not filed yet: the database was busy, the mail service did not answer … (next: when it is tried again)
     done   filed / held / ignored, with the outcome in words
   bid-inbox.js: the webhook writes the row, the background half tries for up to two minutes, and bid-alerts.js (every 10 minutes)
   picks up what is left until it is filed. The body of an e-mail is never kept here. Rows are never deleted. */
'use strict';
const crypto = require('crypto');
const PRE = 'mailin:', LEASE = 16 * 60000;   /* a background function runs 15 minutes at most */
const BOXES = ['invoices', 'receipts', 'leads', 'bids', 'crm', 'subs', 'orders', 'estimates', 'permits'];
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }
function mailOf(x){ x = s(x && typeof x === 'object' ? (x.email || x.address) : x).toLowerCase(); const m = /<([^>]+)>/.exec(x); return (m ? m[1] : x).trim(); }
function nameOf(x){ if (x && typeof x === 'object') return s(x.name); const m = /^\s*"?([^"<]*?)"?\s*</.exec(s(x)); return m ? s(m[1]) : ''; }
function data(evt){ return (evt && (evt.data || evt)) || {}; }
/* which of our addresses it came to ('' = none: a copy for the job e-mail history or a person's mailbox) */
function boxOf(evt){
  const d = data(evt), to = [].concat(d.to || [], d.cc || [], d.bcc || []).map(mailOf);
  for (const t of to) { const m = /^([a-z]+)(\+[^@]*)?@(?:in\.)?grayco-cs\.com$/.exec(t); if (!m) continue; if (BOXES.indexOf(m[1]) >= 0) return m[1]; if (m[2] && m[1] === 'sub') return 'subs'; if (m[2] && (m[1] === 'results' || m[1] === 'lead')) return 'bids'; }
  return '';
}
function idOf(evt){ const d = data(evt), e = s(d.email_id || d.emailId || d.id); return e || 'x' + crypto.createHash('sha256').update(mailOf(d.from) + '|' + s(d.subject) + '|' + s(d.created_at)).digest('hex').slice(0, 24); }
/* the webhook's own words without any file content; a copy that is not to one of our addresses: only what finds it again */
function slim(evt){
  const d = Object.assign({}, data(evt));
  if (!boxOf(evt)) return { type: 'email.received', data: { email_id: s(d.email_id || d.id), to: d.to, cc: d.cc, created_at: d.created_at } };
  if (Array.isArray(d.attachments)) d.attachments = d.attachments.map(function(a){ if (!a || typeof a !== 'object') return a; a = Object.assign({}, a); if (d.email_id || d.id) delete a.content; return a; });
  const o = { type: 'email.received', data: d }; if (evt && evt.rerun) { o.rerun = true; o.by = s(evt.by); } if (evt && evt.mgRelease) { o.mgRelease = evt.mgRelease; o.mgTok = evt.mgTok; }
  if (JSON.stringify(o).length > 200000) { o.data = { email_id: s(d.email_id || d.id), from: d.from, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, created_at: d.created_at }; }
  return o;
}
function row(evt, st, more){
  const d = data(evt), box = boxOf(evt), now = Date.now(), at = Date.parse(d.created_at);
  const o = { id: idOf(evt), eid: s(d.email_id || d.emailId || d.id), box: box, at: new Date(isNaN(at) ? now : at).toISOString(), in: new Date(now).toISOString(), st: st, tries: 0 };
  if (box) Object.assign(o, { from: mailOf(d.from).slice(0, 200), fromName: nameOf(d.from).slice(0, 80), to: [].concat(d.to || []).map(mailOf).slice(0, 6), subject: s(d.subject).slice(0, 200) });
  if (st !== 'done') o.evt = slim(evt);
  return Object.assign(o, more || {});
}
/* db: { sb(path, opts) → fetch answer, table() → the private table, or 'gc_kv' while it is not there } */
function make(db){
  const eq = function(id){ return '?key=eq.' + encodeURIComponent(PRE + id); };
  async function put(id, v){ const T = await db.table();
    const r = await db.sb(T + '?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: PRE + id, value: v, updated_at: new Date().toISOString() }) }); return r; }
  async function get(id){ const T = await db.table(), r = await db.sb(T + eq(id) + '&select=value,updated_at'); if (!r.ok) throw new Error('read ' + r.status); const x = await r.json(), w = Array.isArray(x) && x[0], v = w && obj(w.value); return v && v.id ? { v: v, at: s(w.updated_at) } : null; }
  /* before the work: 'ok' (kept) · 'no' (cannot be kept here, go on as before) · 'down' (nothing can be kept now: the sender must send again) */
  async function accept(evt){
    if (!boxOf(evt)) return 'no';
    for (let i = 0; i < 3; i++) {
      try {
        const T = await db.table(); if (T === 'gc_kv') return 'no';   /* never a work row in a table a browser reads */
        const r = await db.sb(T, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: PRE + idOf(evt), value: row(evt, 'work', { until: Date.now() + LEASE }), updated_at: new Date().toISOString() }) });
        if (r.ok || r.status === 409) return 'ok';   /* 409: the same delivery came twice — its row is there */
        if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) return 'no';
      } catch (e) {}
      if (i < 2) await new Promise(function(z){ setTimeout(z, 150 + Math.random() * 250); });
    }
    return 'down';
  }
  /* after a try. o: { ok, what, stored, mm, why } — ok = the CRM decided (filed, held, ignored); else it waits for the next try */
  async function finish(evt, o, tries){
    const id = idOf(evt), box = boxOf(evt); let was = null, err = null;
    if (o.ok && !box) { try { was = await get(id); } catch (e) { was = null; } if (!was) return true; }   /* a history copy that went well leaves nothing */
    for (let i = 0; i < 8; i++) {
      try {
        if (!was) was = await get(id);
        const p = was ? was.v : {}, n = (p.tries || 0) + (tries || 1);
        const v = o.ok ? Object.assign(row(evt, 'done', { what: s(o.what).slice(0, 200), stored: !!o.stored, inbox: s(o.inbox), ref: s(o.ref).slice(0, 80), done: new Date().toISOString() }), { tries: n })
          : row(evt, 'wait', { what: s(o.what).slice(0, 200), tries: n, next: Date.now() + (o.wait || Math.min(60, 8 * Math.pow(1.6, Math.max(0, Math.floor(n / 6) - 1))) * 60000) });
        if (p.in) v.in = p.in; if (p.by) v.by = p.by;
        const r = await put(id, v); if (r.ok) return true; err = r.status;
        if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) break;
      } catch (e) { err = e; }
      await new Promise(function(z){ setTimeout(z, Math.min(8000, 250 * Math.pow(2, i)) * (0.6 + Math.random() * 0.8)); });
    }
    try { console.error('[mailkeep] could not note an e-mail (' + s(err && err.message || err).slice(0, 80) + ')'); } catch (e) {}
    return false;
  }
  /* the rows that are not done: work and wait */
  async function open(limit){
    const T = await db.table(), out = [];
    const r = await db.sb(T + '?select=key,value,updated_at&key=like.' + encodeURIComponent(PRE + '*') + '&value->>st=in.(work,wait)&order=updated_at.asc&limit=' + (limit || 200));
    if (!r.ok) throw new Error('read ' + r.status);
    (await r.json().catch(function(){ return []; }) || []).forEach(function(x){ const v = x && obj(x.value); if (v && v.id && s(x.key).indexOf(PRE) === 0 && v.st !== 'done') out.push({ v: v, at: s(x.updated_at) }); });
    return out;
  }
  function due(v, now){ return v.st === 'wait' ? !(v.next > now) : v.st === 'work' ? !(v.until > now) : false; }
  /* take one row for this server: only if nobody took it since it was read */
  async function claim(x){
    const T = await db.table(), v = Object.assign({}, x.v, { st: 'work', until: Date.now() + LEASE });
    const r = await db.sb(T + eq(x.v.id) + '&updated_at=eq.' + encodeURIComponent(x.at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: v, updated_at: require('./kvlist.js').newStamp(x.at) }) });
    if (!r.ok) return null; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length ? v : null;
  }
  return { accept: accept, finish: finish, open: open, due: due, claim: claim, get: get };
}
module.exports = { make: make, boxOf: boxOf, idOf: idOf, slim: slim, row: row, PRE: PRE, LEASE: LEASE };
