/* A server's save of one of the CRM's big shared lists (jobs, schedule …), kept as one row or in pieces: only while nobody else saved it since it was read.
   Before, the photo-project sync, a texted job and the site walk read the list, changed it and wrote it back without a condition (some looked once more just
   before): what a person saved in that moment was gone from the cloud.
     · every row is written with "only while its time stamp is still the one I read", in one step in the database; else the whole list is read again and the
       change is made again on it, up to 8 times; then { ok: false } — nothing is ever written without the condition;
     · a list the cloud does not have yet is only made if it is still not there;
     · in pieces: first the manifest (total, fingerprints), so of two servers only one goes on, then only the pieces that change. A list whose pieces do not fit
       the manifest is a save on its way: wait and read again. A piece that could not be written: the manifest is put back.
   change(list) → null (nothing to do) or { map: record → record (the same one = not changed), add: [records] }; asked again for every try, on the list as it is then.
   → { ok, list, tries, unchanged } · { ok: false, error }. opts: { epoch, tries, wait } */
'use strict';
const s = v => v == null ? '' : String(v), KP = require('./kvpieces.js'), { newStamp, sameStamp } = require('./kvlist.js');
const D = { fetch: (u, o) => fetch(u, o), wait: ms => new Promise(r => setTimeout(r, ms)), now: () => Date.now() };
const base = () => s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '') + '/rest/v1/gc_kv';
const H = x => { const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, x || {}); };
const val = v => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return undefined; } } return v; };
async function rows(keys){
  const r = await D.fetch(base() + '?select=key,value,updated_at&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')', { headers: H() }); if (!r.ok) throw new Error('read ' + r.status);
  const l = await r.json(), o = {}; if (!Array.isArray(l)) throw new Error('read: no rows'); l.forEach(x => { if (x && x.key) o[x.key] = { v: val(x.value), str: typeof x.value === 'string', at: x.updated_at == null ? null : s(x.updated_at) }; }); return o;
}
/* the list as it is now; null = being saved this moment, or not whole: read again */
async function look(key){
  const r = await rows([key, key + '__manifest']), one = r[key], man = r[key + '__manifest'], m = man && man.v;
  if (!(m && m.chunked && +m.count > 0 && (!one || s(man.at) >= s(one.at)))) { const v = one ? one.v : null; if (v != null && v !== '' && !Array.isArray(v)) throw new Error('not a list'); return { one: one || null, parts: [{ key, v: v || [], at: one ? one.at : null, str: !!one && one.str, is: !!one }] }; }
  const keys = Array.from({ length: Math.min(+m.count, 200) }, (_, i) => key + '__chunk' + i), c = await rows(keys); if (keys.some(k => !c[k] || !Array.isArray(c[k].v))) return null;
  const parts = keys.map(k => ({ key: k, v: c[k].v, at: c[k].at, str: c[k].str, is: true })), n = parts.reduce((a, p) => a + p.v.length, 0);
  if (typeof m.total === 'number' && m.total !== n) return null;
  if (Array.isArray(m.sig) && parts.some((p, i) => m.sig[i] !== KP.sig(p.v)) && [man.at].concat(parts.map(p => p.at)).some(a => { const t = Date.parse(a); return isFinite(t) && Math.abs(D.now() - t) < 180000; })) return null;
  if (!Array.isArray(m.sig) && parts.some(p => { const x = Date.parse(p.at); return s(p.at) > s(man.at) && isFinite(x) && Math.abs(D.now() - x) < 180000; })) return null;   /* no fingerprints: a piece newer than its manifest is a save on its way */
  return { man, parts };
}
/* one row, only while it is as it was read → its new stamp, or '' = somebody else was first. No answer: looked up whether it went in, else once more */
async function put(p, v, epoch, wait){
  const at = newStamp(p.at);
  for (let n = 0; ; n++) {
    try { return (await putOnce(p, v, epoch, at)) ? at : ''; }
    catch (e) { if (n >= 2 || /write 40[013]/.test(s(e && e.message))) throw e; await wait(300 * (n + 1)); const r = (await rows([p.key]))[p.key]; if (r && sameStamp(r.at, at)) return at; if ((r ? s(r.at) : '') !== (p.is ? s(p.at) : '')) return ''; }
  }
}
async function putOnce(p, v, epoch, at){
  const b = Object.assign({ value: p.str ? JSON.stringify(v) : v, updated_at: at }, epoch ? { epoch } : {});
  const r = p.is ? await D.fetch(base() + '?key=eq.' + encodeURIComponent(p.key) + '&updated_at=' + (p.at == null ? 'is.null' : 'eq.' + encodeURIComponent(p.at)) + '&select=key', { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify(b) })
    : await D.fetch(base() + '?on_conflict=key&select=key', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify(Object.assign({ key: p.key }, b)) });
  if (!r.ok) throw new Error('write ' + r.status); const l = await r.json(); return Array.isArray(l) && l.length > 0;
}
async function save(key, change, opts){
  opts = opts || {}; const most = opts.tries || 8, wait = opts.wait || D.wait; let why = 'busy';
  for (let t = 0; t < most; t++) {
    if (t) await wait(150 * t + Math.floor(Math.random() * 300 * t));
    try {
      const cur = await look(key); if (!cur) { why = 'being saved'; continue; }
      const list = [].concat.apply([], cur.parts.map(p => p.v)), c = await change(list); if (!c) return { ok: true, list, tries: t + 1, unchanged: true };
      const map = c.map || (r => r), next = cur.parts.map(p => { let ch = false; const l = p.v.map(r => { const o = map(r); if (o !== r) ch = true; return o; }); return ch ? l : p.v; }), last = next.length - 1;
      if (c.add && c.add.length) next[last] = next[last].concat(c.add);
      const todo = cur.parts.map((p, i) => i).filter(i => next[i] !== cur.parts[i].v), out = [].concat.apply([], next); if (!todo.length) return { ok: true, list, tries: t + 1, unchanged: true };
      const M = cur.man && Object.assign({ key: key + '__manifest', is: true }, cur.man); why = 'busy';
      const claim = M ? await put(M, Object.assign({}, Array.isArray(M.v.sig) ? KP.refit(M.v, cur.parts.map(p => p.v), next) : Object.assign({}, M.v, { sig: next.map(KP.sig) }) /* it had none, and it was whole */, { total: out.length, at: new Date().toISOString() }), opts.epoch, wait) : 'x'; if (!claim) continue;
      let done = 0; try { for (const i of todo) { if (!(await put(cur.parts[i], next[i], opts.epoch, wait))) break; done++; } } catch (e) { why = s(e && e.message || e); }
      if (done === todo.length) return { ok: true, list: out, tries: t + 1 };
      if (M && !done) { try { await put(Object.assign({}, M, { at: claim }), M.v, opts.epoch, wait); } catch (e) {} }   /* nothing of ours went in: the manifest as it was (only if it is still ours) */
    } catch (e) { why = s(e && e.message || e); if (/^(not a list|write 40[013])/.test(why)) break; }
  }
  try { console.error('[listsave] ' + s(key).slice(0, 40) + ': NOT saved (' + why + ')'); } catch (e) {}
  return { ok: false, error: why };
}
/* for a writer that gives back the whole changed list: fn(copy of the list) → null, or { list }. Only what it changed or added is written, on the list as it is then; nothing is ever taken out here */
async function edit(key, fn, opts){
  return save(key, async list => {
    const m = await fn(JSON.parse(JSON.stringify(list))); if (!m || !Array.isArray(m.list)) return null;
    const idOf = r => r && typeof r === 'object' ? s(r.id != null ? r.id : r._id) : '', now = new Map(), was = new Set(list.map(idOf)); m.list.forEach(r => { const i = idOf(r); if (i) now.set(i, r); });
    return { map: r => { const o = now.get(idOf(r)); return o && JSON.stringify(o) !== JSON.stringify(r) ? o : r; }, add: m.list.filter(r => { const i = idOf(r); return i && !was.has(i); }) };
  }, opts);
}
module.exports = { save, edit, look, D };
