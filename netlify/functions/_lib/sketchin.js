/* sketchin.js — patch XACTSKETCH (owner 12/24: "If there is a sketch itself download from Xactimate when it's in our CRM it should transfer too").
   Every sketch file goes on its claim: claim.sketches. This is the one place on the server that writes that list.
     entry(o)      one line of the list: { id, type, open, ref, name, size, at, updatedAt, by, via, proof, claimNumber, lossAddress, estId, say }
                     open: false = kept, but only Xactimate can open it; `say` is the one line for the person. Nothing is ever opened by force.
     put(c, e)     adds it once (same id or same file = there already)
     run()         sketch files AND Xactimate estimates that lie in a job's or a lead's own Files. The page leaves a small mark (one row gc_skm_<file>_<claim>,
                     xactin-ui.js marks()) when such a file is there and the job or lead has a claim; every 10 minutes (sketchin-scheduled.js) only the open
                     marks are asked for. No mark = one answer of two characters, no list is read. A mark is worked once: the file is opened once, then
                     the claims list is read and written once for all of them. An estimate goes the way of the claims@ mail (_lib/claimest.js add()): the same
                     rules, the same "Looks right", and the same file that also came by mail makes no second version. Two claims and no number: it waits.
   claims@ uses entry() and put() (_lib/claimest.js); the page has the same for a drop on the claim (xactin-ui.js). The drawing is made elsewhere (_lib/insplan.js).
   Nothing here sends anything to anyone. Tests: tools/tests/test_XACTSKETCH_fn.mjs */
'use strict';
const crypto = require('crypto');
const RD = require('../../../xactread-core.js');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [], cn = v => low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, '');
const PRE = 'gc_skm_', REF = /^sb:crm-files\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/i, PER_RUN = 8, MAX = 30 * 1048576, TRIES = 6, BUDGET = 17000 /* a scheduled function has 30 seconds */, PAPER = /xact|estimat|supplement|adjuster|scope/i;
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
  now: () => Date.now(), cm: () => require('./claimmail.js'), ce: () => require('./claimest.js'),
  /* the open marks, oldest first: the only thing asked for when nothing is new */
  marks: async () => { const r = await fetch(base() + '/rest/v1/gc_kv?select=key,value&key=like.' + PRE + '*&value->>open=eq.true&order=updated_at.asc&limit=' + PER_RUN, { headers: auth() }); if (!r.ok) throw new Error('read ' + r.status); return arr(await r.json()).filter(x => x && x.value && x.value.open === true); },
  save: async (key, value) => { const r = await fetch(base() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key), { method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }, auth()), body: JSON.stringify({ value, updated_at: new Date(D.now()).toISOString() }) }); if (!r.ok) throw new Error('write ' + r.status); },
  bytes: async h => { const r = await fetch(base() + '/storage/v1/object/crm-files/' + h, { headers: auth() }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
  store: async (buf, name) => { const p = crypto.createHash('sha256').update(buf).digest('hex') + '.' + low(name.split('.').pop()), r = await fetch(base() + '/storage/v1/object/crm-files/' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': /\.pdf$/i.test(name) ? 'application/pdf' : /\.esx$/i.test(name) ? 'application/zip' : 'application/octet-stream', 'x-upsert': 'false' }, auth()), body: buf }); if (r.ok || r.status === 409) return 'sb:crm-files/' + p; const t = await r.text().catch(() => ''); return r.status === 400 && /exist|duplicate/i.test(t) ? 'sb:crm-files/' + p : ''; }
};
/* one stored file (or a ZIP) → [{ R, ref, name, size, zip }]. null = the storage did not answer */
async function open(f){
  const buf = await D.bytes(REF.exec(s(f.ref))[1]); if (!buf) return null; if (buf.length > MAX) return [];
  if (!/\.zip$/i.test(s(f.name))) return [{ R: await D.ce().readOne(buf, s(f.name)), ref: s(f.ref), name: s(f.name), size: buf.length, zip: '' }];
  const z = await RD.unpack(buf, { name: s(f.name) }).catch(() => null), out = []; for (const q of z ? z.files : []) { const b = Buffer.from(q.d.buffer, q.d.byteOffset, q.d.byteLength), ref = await D.store(b, q.name); if (!ref) return null; out.push({ R: await D.ce().readOne(b, q.name), ref, name: q.name, size: b.length, zip: s(f.name) }); } return out;
}
/* is it one of ours to file? An invoice, a contract, a plan set in the Files is left alone */
const ours = x => !!(x.R && (x.R.ok || x.R.sk || RD.sketchOf(x.R) || (/^(scan|locked|unreadable)$/.test(s(x.R.kind)) && PAPER.test(x.name))));
/* pure: the files of one mark on the claims list → what happened with each. seeds = claims that so far only the screen made from the insurance job or lead */
function place(claims, m, files, known){
  const f = m.f || {}, id = 'FILE-' + s(RD.refHash(f.ref)).slice(0, 20), did = [], fit = files.map((x, i) => ({ x, i })).filter(y => ours(y.x)); if (!fit.length) return did;
  arr(m.seeds).forEach(c => { if (c && s(c.id) && !claims.some(y => y && s(y.id) === s(c.id)) && !claims.some(y => y && y.deleted !== true && ((s(c.projectId) && s(y.projectId) === s(c.projectId)) || (s(c.leadId) && s(y.leadId) === s(c.leadId))))) claims.push(JSON.parse(JSON.stringify(c))); });
  const jobs = arr(m.seeds).map(c => s(c.projectId)).filter(Boolean), lds = arr(m.seeds).map(c => s(c.leadId)).filter(Boolean), mine = claims.filter(c => c && c.deleted !== true && (arr(m.claims).indexOf(s(c.id)) >= 0 || (s(c.projectId) && jobs.indexOf(s(c.projectId)) >= 0) || (s(c.leadId) && lds.indexOf(s(c.leadId)) >= 0))); if (!mine.length) return did;
  const est = fit.find(y => y.x.R.ok), noOf = R => cn((R.header || {}).claimNumber || (R.sk || {}).claimNumber);
  fit.forEach(y => {
    const no = noOf(y.x.R) || (est ? noOf(est.x.R) : ''), hit = no ? mine.filter(c => cn(c.claimNumber) === no) : [], to = hit.length === 1 ? hit[0] : mine.length === 1 ? mine[0] : null;
    const item = { id, files_: true, by: s(m.by), cust: !!m.cust, via: s(m.via) || 'job', at: s(f.at), match: { claimId: to ? to.id : '' } }, file = { ref: y.x.ref, name: y.x.name, size: y.x.size, type: s(f.type), zip: y.x.zip };
    if (to) { did.push(D.ce().add(claims, item, file, y.i, y.x.R, known, est && est !== y ? 'EST-' + id + '-' + est.i : '')); return; }
    /* more than one claim and the file does not say which: it waits on the newest, a person picks */
    const c = mine.slice().sort((a, b) => s(a.createdAt) < s(b.createdAt) ? 1 : -1)[0], h = RD.refHash(y.x.ref), at = new Date(D.now()).toISOString(); if (mine.some(q => arr(q.estIn).concat(arr(q.estimates), arr(q.sketches)).some(e => e && RD.refHash(e.ref || e.fileRef) === h))) { did.push({ did: 'there' }); return; }
    c.estIn = arr(c.estIn).concat([Object.assign({ id: 'EST-' + id + '-' + y.i, at, updatedAt: at, name: y.x.name, ref: y.x.ref, type: s(f.type), from: s(m.by), side: '', status: 'wait', why: 'There are ' + mine.length + ' claims here. Which one is it for?', via: 'files', pick: true }, y.x.R.sk || RD.sketchOf(y.x.R) ? { sketch: true } : {})]); did.push({ did: 'wait', claimId: c.id });
  });
  return did;
}
async function run(){
  const L = await D.marks(); if (!L.length) return { idle: true };
  const CM = D.cm(), t0 = D.now(), W = [], out = { marks: L.length, version: 0, sketch: 0, wait: 0, there: 0, left: 0, again: 0 };
  for (const x of L) {
    if (W.length && D.now() - t0 > BUDGET) { out.again++; continue; } const m = x.value; if (!m.f || !REF.test(s(m.f.ref))) { await D.save(x.key, Object.assign({}, m, { open: false, did: 'no file' })); continue; }
    m.tries = (+m.tries || 0) + 1; await D.save(x.key, Object.assign({}, m, m.tries > TRIES ? { open: false, did: 'gave up' } : {}));   /* counted first: a file that stops the run does not stop it for ever */
    if (m.tries > TRIES) { console.warn('[sketchin] gave up on ' + x.key); if (/\.(dxf|esx|skx|sfz)$/i.test(s(m.f.name)) || PAPER.test(s(m.f.name))) W.push({ x, m, files: [{ R: { ok: false, kind: 'unreadable', message: 'It could not be read by itself. Look at it.' }, ref: s(m.f.ref), name: s(m.f.name), size: +m.f.size || 0, zip: '' }], last: true }); continue; }
    const files = await open(m.f).catch(e => { console.warn('[sketchin] ' + String(e && e.message || e).slice(0, 120)); return null; }); if (!files) { const miss = (+m.miss || 0) + 1; await D.save(x.key, Object.assign({}, m, { tries: m.tries - 1, miss }, miss > 150 ? { open: false, did: 'no file' } : {})); out.again++; continue; }   /* the storage did not answer: that is not the file's fault, about a day */
    W.push({ x, m, files });
  }
  const go = W.filter(w => w.files.some(ours) || w.last); let known = {}, all = [];
  if (go.length) {
    if (go.some(w => w.files.some(f => f.R.ok))) known = ((await CM.readKv('gc_kv', 'gc_integration_settings')).v || {}).xactLayouts || {};
    const w = await CM.change('gc_kv', 'gc_claims', v => { if (v != null && !Array.isArray(v)) throw new Error('claims unreadable'); const l = arr(v); all = go.map(g => place(l, g.m, g.files, known)); return all.some(d => d.some(y => /version|wait|sketch/.test(y.did))) ? l : undefined; });
    if (!w.ok) { out.again += go.length; out.error = s(w.why); return out; }
  }
  for (const w of W) { const d = all[go.indexOf(w)] || []; d.forEach(y => { if (out[y.did] != null) out[y.did]++; }); if (!d.length) out.left++; const m = Object.assign({}, w.m, { open: false, at: new Date(D.now()).toISOString(), did: d.map(y => y.did).join(',') || 'left' }); delete m.seeds; await D.save(w.x.key, m); }
  return out;
}
module.exports = { D, PRE, entry, put, place, run, sameAddr };
