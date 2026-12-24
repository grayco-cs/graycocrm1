// netlify/functions/_lib/kvpieces.js — a big list of the CRM (projects, customers, subs, vendors …) as a whole.
// The page keeps a list above about 1.2 MB in pieces: <key>__manifest + <key>__chunk0..N (index.html sbWriteChunked). Reading only the row <key> then
// gives an old or empty list. This is the one strict reader for code that decides something from the list: the newer of the two counts, and a set that
// is not whole (a save is under way) is read again and then an error, never half a list.
//   await list(key) → the records ; throws when the database did not answer or the pieces are not one set
//   keysOf(key)     → the names of every row that may hold the list (for a search over the raw rows)
'use strict';
const D = { wait: ms => new Promise(r => setTimeout(r, ms)) };
const URL0 = 'https://ieeonhpfahmwwecizdut.supabase.co', s = v => v == null ? '' : String(v), arr = v => Array.isArray(v) ? v : [];
async function row(key){
  const k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '', r = await fetch((process.env.SUPABASE_URL || URL0).replace(/\/$/, '') + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
  if (!r.ok) throw new Error(key + ': read ' + r.status); const rows = await r.json(); if (!Array.isArray(rows)) throw new Error(key + ': no rows');
  let v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return { is: !!rows[0], v, at: rows[0] ? s(rows[0].updated_at) : '' };
}
async function list(key){
  for (let t = 0; ; t++) {
    try { const one = await row(key), man = await row(key + '__manifest'), m = man.v; if (!(m && m.chunked && +m.count > 0 && (!one.is || man.at >= one.at))) return arr(one.v);
      const out = []; for (let i = 0; i < Math.min(+m.count, 200); i++) { const p = await row(key + '__chunk' + i); if (!Array.isArray(p.v)) throw new Error(key + ': a piece is missing'); p.v.forEach(x => out.push(x)); }
      if (typeof m.total === 'number' && m.total !== out.length) throw new Error(key + ': the pieces are not one set'); return out; }
    catch (e) { if (t >= 2) throw e; await D.wait(500 * (t + 1)); }
  }
}
function keysOf(key){ return [key].concat(Array.from({ length: 24 }, (_, i) => key + '__chunk' + i)); }
module.exports = { D, list, keysOf };
