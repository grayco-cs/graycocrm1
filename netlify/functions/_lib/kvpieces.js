// netlify/functions/_lib/kvpieces.js — a big list of the CRM (projects, customers, subs, vendors …) as a whole.
// The page keeps a list above about 1.2 MB in pieces: <key>__manifest + <key>__chunk0..N (index.html sbWriteChunked). Reading only the row <key> then
// gives an old or empty list. This is the one strict reader for code that decides something from the list: the newer of the two counts, and a set that
// is not whole (a save is under way) is read again and then an error, never half a list.
//   await list(key) → the records ; throws when the database did not answer or the pieces are not one set
//   The pieces are one set only when each has the fingerprint the page wrote into the manifest (sig; index.html _gcChunkSig, the same rule here), or,
//   for a manifest without fingerprints, when the manifest is the same before and after and no piece is newer than it (the manifest is always written last):
//   a right count alone may be two saves mixed.
//   That is refused only while something moves. A manifest can also stay behind its pieces for good: a computer whose clock runs ahead, a page left open since
//   before the fingerprints, a server job that changed one record in its piece. Refusing for ever would stop the claims mail and every job that needs the list
//   until the next save. So when no row was written in the last few minutes, the count is right and no record is there twice, the list is taken (and logged);
//   it then carries .taken (the reason): one record may be missing, so nobody makes a new one by itself because it is not in the list.
//   keysOf(key)     → the names of every row that may hold the list (for a search over the raw rows)
'use strict';
const D = { wait: ms => new Promise(r => setTimeout(r, ms)), now: () => Date.now() }, QUIET = 5 * 60e3;
const URL0 = 'https://ieeonhpfahmwwecizdut.supabase.co', s = v => v == null ? '' : String(v), arr = v => Array.isArray(v) ? v : [];
/* the page's _gcChunkSig, word for word in what it computes (test_CLAIMSMAIL_fn.mjs compares both) */
function h32(x){ let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function stampOf(r){ const a = s(r.updatedAt || r.updated_at), b = s(r.savedAt); return a > b ? a : b; }
function sig(chunk){ return h32(chunk.map(r => r && typeof r === 'object' ? s(r.id) + '@' + stampOf(r) : JSON.stringify(r === undefined ? null : r)).join('|') + '#' + chunk.length); }
async function row(key, f){
  const k = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '', r = await (f || fetch)((process.env.SUPABASE_URL || URL0).replace(/\/$/, '') + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
  if (!r.ok) throw new Error(key + ': read ' + r.status); const rows = await r.json(); if (!Array.isArray(rows)) throw new Error(key + ': no rows');
  let v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return { is: !!rows[0], v, at: rows[0] ? s(rows[0].updated_at) : '' };
}
/* a stamp far ahead is a wrong clock, not a save of this moment */
function still(ats){ const n = D.now(); return ats.every(a => { const t = Date.parse(a); return !isFinite(t) || Math.abs(n - t) >= QUIET; }); }
function twice(l){ const o = new Set(); return l.some(x => { const id = s(x && x.id); if (!id) return false; if (o.has(id)) return true; o.add(id); return false; }); }
async function list(key, f){
  for (let t = 0; ; t++) {
    try { const one = await row(key, f), man = await row(key + '__manifest', f), m = man.v; if (!(m && m.chunked && +m.count > 0 && (!one.is || man.at >= one.at))) return arr(one.v);
      const out = [], ats = [man.at]; let why = ''; for (let i = 0; i < Math.min(+m.count, 200); i++) { const p = await row(key + '__chunk' + i, f); if (!Array.isArray(p.v)) throw new Error(key + ': a piece is missing'); if (Array.isArray(m.sig) && m.sig[i] !== sig(p.v)) why = 'a piece is of another save'; if (!Array.isArray(m.sig) && p.at > man.at) why = 'a save is under way'; ats.push(p.at); p.v.forEach(x => out.push(x)); }
      if (typeof m.total === 'number' && m.total !== out.length) throw new Error(key + ': the pieces are not one set'); if (why) { if (!still(ats) || twice(out)) throw new Error(key + ': ' + why); console.warn('[kvpieces] ' + key + ': ' + why + ', but nothing has moved for minutes and the count is right: taken'); Object.defineProperty(out, 'taken', { value: why }); }
      if ((why || !Array.isArray(m.sig)) && (await row(key + '__manifest', f)).at !== man.at) throw new Error(key + ': it was saved just now'); return out; }
    catch (e) { if (t >= 2) throw e; await D.wait(500 * (t + 1)); }
  }
}
/* for server code that changes pieces: the manifest's fingerprints after it, from the pieces before and after. A piece that did not fit before (somebody's save
   is under way) keeps its old one, so a half-saved list never looks whole. No fingerprints: none. */
function refit(man, before, after){ if (!man || !Array.isArray(man.sig)) return man; return Object.assign({}, man, { sig: man.sig.map((g, i) => before[i] && after[i] && g === sig(before[i]) ? sig(after[i]) : g) }); }
function keysOf(key){ return [key].concat(Array.from({ length: 24 }, (_, i) => key + '__chunk' + i)); }
module.exports = { D, list, keysOf, sig, refit };
