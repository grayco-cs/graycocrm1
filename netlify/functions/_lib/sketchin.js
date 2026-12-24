/* sketchin.js — patch XACTSKETCH (owner 12/24: "If there is a sketch itself download from Xactimate when it's in our CRM it should transfer too").
   Every sketch file goes on its claim: claim.sketches. This is the one place on the server that writes that list.
     entry(o)      one line of the list: { id, type, open, ref, name, size, at, updatedAt, by, via, proof, claimNumber, lossAddress, estId, say }
                     open: false = kept, but only Xactimate can open it; `say` is the one line for the person. Nothing is ever opened by force.
     put(c, e)     adds it once (same id or same file = there already)
     run()         sketch files somebody put into the job's or the lead's own Files, whoever that was: every 10 minutes (sketchin-scheduled.js), a few at a time.
                     Only where that job or lead has one claim, or the file prints the claim's number. When no list has changed since the last look nothing is read.
   claims@ uses entry() and put() (_lib/claimest.js); the page has the same for a drop on the claim (xactin-ui.js). The drawing is made elsewhere (_lib/insplan.js).
   Nothing here sends anything to anyone. Tests: tools/tests/test_XACTSKETCH_fn.mjs */
'use strict';
const crypto = require('crypto');
const RD = require('../../../xactread-core.js');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [], cn = v => low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, '');
const KEY = 'gc_sketchin', NAME = /\.(dxf|skx|sfz|esx|zip|pdf)$/i, REF = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/i, PER_RUN = 8, MAX = 30 * 1048576, PDF_DAYS = 30;
const DIR = { north: 'n', south: 's', east: 'e', west: 'w' };
function addr(a){ const t = low(a).replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim(), m = /^(\d+[a-z]?)\s+(.*)$/.exec(t); if (!m) return null; const w = m[2].split(' ').filter(x => !DIR[x] && !/^[nsew]$/.test(x)), z = /\b(\d{5})(?:-\d{4})?\b/.exec(m[2]); return { no: m[1], st: w[0] || '', zip: z ? z[1] : '' }; }
function sameAddr(a, b){ a = addr(a); b = addr(b); return !!(a && b && a.st && a.no === b.no && a.st === b.st && (!a.zip || !b.zip || a.zip === b.zip)); }
function entry(o){
  const k = o.sk, at = new Date(D.now()).toISOString(), proof = cn(k.claimNumber) && cn(k.claimNumber) === cn(o.c.claimNumber) ? 'number' : k.lossAddress && sameAddr(k.lossAddress, o.c.address) ? 'address' : o.proof || 'person';
  return { id: s(o.id), type: s(k.type), open: !!k.open, ref: s(o.ref), name: s(o.name), size: +o.size || 0, at, updatedAt: at, by: s(o.by), via: s(o.via), proof, claimNumber: s(k.claimNumber), lossAddress: s(k.lossAddress), estId: s(o.estId), say: s(k.say) };
}
function has(c, e){ return arr(c.sketches).some(x => x && (x.id === e.id || (x.deleted !== true && x.ref === e.ref))); }
function put(c, e, doc){
  if (!e.ref || has(c, e)) return false; c.sketches = arr(c.sketches).concat([e]);
  if (doc && !arr(c.docs).some(d => d && d.deleted !== true && d.ref === e.ref)) c.docs = arr(c.docs).concat([{ id: 'D' + e.id, at: e.at, by: e.by, kind: 'other', name: e.name, ref: e.ref, type: 'application/octet-stream', size: e.size, inbound: true, internal: true, sketch: e.id }]);
  return true;
}

const base = () => s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), auth = () => { const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return { apikey: k, Authorization: 'Bearer ' + k }; };
const D = {
  now: () => Date.now(), cm: () => require('./claimmail.js'), list: k => require('./kvpieces.js').list(k),
  stamps: async () => { const k = ['gc_claims', 'projectDocs', 'projectDocs__manifest', 'leads', 'leads__manifest'], r = await fetch(base() + '/rest/v1/gc_kv?select=key,updated_at&key=in.(' + k.join(',') + ')', { headers: auth() }); if (!r.ok) throw new Error('read ' + r.status); return arr(await r.json()).map(x => s(x.key) + '@' + s(x.updated_at)).sort().join('|'); },
  bytes: async h => { const r = await fetch(base() + '/storage/v1/object/crm-files/' + h, { headers: auth() }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
  store: async (buf, name) => { const p = crypto.createHash('sha256').update(buf).digest('hex') + '.' + low(name.split('.').pop()), r = await fetch(base() + '/storage/v1/object/crm-files/' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': /\.pdf$/i.test(name) ? 'application/pdf' : /\.esx$/i.test(name) ? 'application/zip' : 'application/octet-stream', 'x-upsert': 'false' }, auth()), body: buf }); if (r.ok || r.status === 409) return 'sb:crm-files/' + p; const t = await r.text().catch(() => ''); return r.status === 400 && /exist|duplicate/i.test(t) ? 'sb:crm-files/' + p : ''; }
};
const mark = (ref, C) => s(ref).slice(14, 38) + '@' + C.map(c => s(c.id || c)).sort().join('+');   /* the same file on another job is another look */
/* the files of jobs and leads that have a claim and were not looked at yet → [{ f, via, claims }] */
function due(claims, docs, leads, looked){
  const by = {}, L = arr(claims).filter(c => c && c.deleted !== true), out = [], seen = {}, add = (id, c) => { id = s(id); if (id) (by[id] = by[id] || []).indexOf(c) < 0 && by[id].push(c); }; L.forEach(c => { add('j' + s(c.projectId), s(c.projectId) && c); add('l' + s(c.leadId), s(c.leadId) && c); }); Object.keys(by).forEach(k => { by[k] = by[k].filter(Boolean); if (!by[k].length) delete by[k]; });
  const old = f => { const t = Date.parse(s(f.uploadedAt || f.savedAt || f.uploaded || f.at || f.updatedAt)); return /\.pdf$/i.test(s(f.name)) && !(isFinite(t) && D.now() - t < PDF_DAYS * 864e5); };
  const one = (f, k, via) => { if (!f || f.deleted === true || f.archived === true || !by[k]) return; const ref = s(f.ref); if (!REF.test(ref) || !NAME.test(s(f.name)) || looked[mark(ref, by[k])] || seen[mark(ref, by[k])] || (+f.size || 0) > MAX || old(f)) return; if (by[k].some(c => arr(c.sketches).concat(arr(c.estimates).map(e => ({ ref: e && e.fileRef })), arr(c.estIn)).some(x => x && x.ref === ref))) return; seen[mark(ref, by[k])] = 1; out.push({ f, via, claims: by[k].map(c => s(c.id)) }); };
  arr(docs).forEach(d => { if (d) { one(d, 'j' + s(d.pid), 'job'); one(d, 'l' + s(d.pid), 'lead'); } }); arr(leads).forEach(l => { if (l && l.deleted !== true) arr(l.files).concat(arr(l.docs)).forEach(f => { one(f, 'l' + s(l.id), 'lead'); if (s(l.pid)) one(f, 'j' + s(l.pid), 'lead'); }); }); return out;
}
/* one stored file → the sketches in it. null = the storage did not answer */
async function sketches(f){
  const buf = await D.bytes(REF.exec(s(f.ref))[1]); if (!buf) return null; if (!/\.zip$/i.test(s(f.name))) { const k = await RD.sketch(buf, { name: s(f.name) }).catch(() => null); return k ? [{ sk: k, ref: s(f.ref), name: s(f.name), size: buf.length }] : []; }
  const z = await RD.unpack(buf, { name: s(f.name) }).catch(() => null), out = []; for (const q of z ? z.files : []) { const b = Buffer.from(q.d.buffer, q.d.byteOffset, q.d.byteLength), k = await RD.sketch(b, { name: q.name }).catch(() => null); if (!k) continue; const ref = await D.store(b, q.name); if (!ref) return null; out.push({ sk: k, ref, name: q.name, size: b.length, zip: 1 }); } return out;
}
async function run(){
  const CM = D.cm(), st = (await CM.readKv('gc_kv', KEY)).v || {}, stamp = await D.stamps(); if (st.stamp === stamp && !st.more) return { same: true };
  const claims = arr((await CM.readKv('gc_kv', 'gc_claims')).v), looked = Object.assign({}, st.looked), out = { due: 0, added: 0, wait: 0 }; let more = 0;
  if (claims.some(c => c && c.deleted !== true && (s(c.projectId) || s(c.leadId)))) {
    const L = due(claims, await D.list('projectDocs'), await D.list('leads'), looked); out.due = L.length; more = L.length > PER_RUN ? 1 : 0;
    for (const x of L.slice(0, PER_RUN)) {
      const K = await sketches(x.f); if (!K) { more = 1; continue; } let miss = 0;
      for (const [n, q] of K.entries()) {
        const mine = claims.filter(c => x.claims.indexOf(s(c.id)) >= 0), no = cn(q.sk.claimNumber), hit = no ? mine.filter(c => cn(c.claimNumber) === no) : [], to = hit.length === 1 ? hit[0] : mine.length === 1 && !(no && cn(mine[0].claimNumber) && cn(mine[0].claimNumber) !== no) ? mine[0] : null; if (!to) { out.wait++; continue; }   /* two claims, or it names another one: it stays a file, a person puts it on the claim */
        let did = false; const id = 'SK-' + REF.exec(s(x.f.ref))[1].slice(0, 16) + '-' + n, w = await CM.change('gc_kv', 'gc_claims', v => { did = false; const c = arr(v).find(y => y && s(y.id) === s(to.id) && y.deleted !== true); if (!c) return undefined; did = put(c, entry({ id, sk: q.sk, c, ref: q.ref, name: q.name, size: q.size, by: s(x.f.by), via: q.zip ? 'zip' : x.via })); return did ? v : undefined; });
        if (!w.ok) { miss = 1; more = 1; } else if (did) out.added++;
      }
      if (!miss) looked[mark(x.f.ref, x.claims)] = 1;
    }
  }
  const keep = {}; Object.keys(looked).slice(-4000).forEach(k => { keep[k] = 1; }); await CM.change('gc_kv', KEY, () => ({ stamp: out.added ? '' : stamp, more, looked: keep, at: new Date(D.now()).toISOString() })); return out;
}
module.exports = { D, entry, put, due, sketches, run, sameAddr };
