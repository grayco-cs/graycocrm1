/* ============================================================================
   GrayCo — A TEXTED LEAD OR APPOINTMENT IS A JOB (patch TEXTJOB).   netlify/functions/_lib/textjob.js

   Owner 12/23: "If I type in a new lead or appointment in my Grayco text … it should read that as making the job on our system and that
   should send that auto welcome text with portal."

   stafflead.js calls this after it filed the lead (staff only, by role): ensureJob makes ONE job for that lead here on the server — no
   CRM page has to be open. The job carries leadId = the CRM lead's own id (LEADIN-…), so the CRM's lead → job step finds it and links
   it, never a second one. Bidding, its own PO (_lib/bidpo.js nextPO), the customer, the address and the words with who and when. A
   lead that has a job already, or the same customer + address (_lib/dupes.js), → that job. Deleted jobs stay deleted.
   addTo writes one record into a shared list the way the CRM keeps it: one row, or (a big list) <key>__chunkN + <key>__manifest; read,
   add, read again just before writing, read back — a save from a computer at the same moment is never lost.
   The welcome itself is _lib/welcome.js (event "texted"): one per customer ever, 9 AM–5 PM, never a GC / commercial customer.
   Tests: tools/tests/test_TEXTJOB_fn.mjs.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ const d = phone10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 20); }
function core(){ return require('../portal.js')._core; }
const VIA = 'staff text';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const _D = {
  now: () => Date.now(),
  rows: async keys => {
    const r = await sb('gc_kv?select=key,value,updated_at&key=in.(' + keys.map(k => '"' + k + '"').join(',') + ')'); if (!r.ok) throw new Error('gc_kv read ' + r.status);
    const o = {}; arr(await r.json()).forEach(x => { o[x.key] = { v: x.value, at: s(x.updated_at) }; }); return o;
  },
  write: async (key, value, epoch) => {
    const r = await sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(Object.assign({ key, value, updated_at: new Date().toISOString() }, epoch ? { epoch } : {})) });
    return !!(r && r.ok);
  },
  bidJobs: async () => { try { return arr(await require('../bid-inbox.js')._lib.portalJobs()); } catch (e) { return []; } },
  photoAdd: rec => core().photoRecAdd(rec),
  textNote: row => require('./textin.js')._D.textNote(row)
};
function sb(q, o){
  o = o || {}; const url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  return fetch(url + '/rest/v1/' + q, Object.assign({}, o, { headers: Object.assign({ apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, o.headers || {}) }));
}

/* ── one shared list as it really is now: { list, chunked, last (the last piece's key), sig (what the re-read compares) } ── */
function listOf(v){ if (v == null || v === '') return []; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } return Array.isArray(v) ? v : null; }
async function readList(key){
  const r = await _D.rows([key, key + '__manifest', 'gc_epoch', 'gc_deleted_projects']), man = obj(r[key + '__manifest'] && r[key + '__manifest'].v), one = r[key];
  const out = { epoch: s(obj(r.gc_epoch && r.gc_epoch.v).epoch), dead: arr0(r.gc_deleted_projects && r.gc_deleted_projects.v).map(x => s(x && typeof x === 'object' ? x.id : x)) };
  /* the pieces count while they are at least as new as the one row (the CRM's own rule) */
  if (man.chunked && man.count > 0 && (!one || s(r[key + '__manifest'].at) >= one.at)) {
    const keys = []; for (let i = 0; i < Math.min(man.count, 200); i++) keys.push(key + '__chunk' + i);
    const c = await _D.rows(keys), parts = keys.map(k => c[k] ? listOf(c[k].v) : null);
    if (parts.some(x => !x)) return null;
    return Object.assign(out, { chunked: true, man, parts, last: keys[keys.length - 1], str: typeof c[keys[keys.length - 1]].v === 'string', list: [].concat.apply([], parts), sig: keys.map(k => c[k].at).join('|') });
  }
  const list = listOf(one && one.v); if (!list) return null;   /* unreadable: never write over it */
  return Object.assign(out, { chunked: false, list, str: !!one && typeof one.v === 'string', sig: one ? one.at : '' });
}
function arr0(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
/* pick(list, dead) → { rec } to add, or { have } (nothing to write) → { ok, rec, added } */
async function addTo(key, pick){
  for (let tries = 0; tries < 7; tries++) {
    let cur = null; try { cur = await readList(key); } catch (e) { cur = null; }
    if (!cur) { await sleep(120 + 150 * tries); continue; }
    const p = await pick(cur.list, cur.dead); if (!p || !p.rec) return { ok: !!(p && p.have), rec: (p && p.have) || null, added: false };
    let again = null; try { again = await readList(key); } catch (e) { again = null; }
    if (!again || again.sig !== cur.sig) { await sleep(60 + Math.floor(Math.random() * 120) + 120 * tries); continue; }
    const val = l => cur.str ? JSON.stringify(l) : l;
    if (cur.chunked) {
      if (!(await _D.write(cur.last, val(cur.parts[cur.parts.length - 1].concat([p.rec])), cur.epoch))) return { ok: false };
      const n = cur.parts.length - 1, b = [], x = []; b[n] = cur.parts[n]; x[n] = b[n].concat([p.rec]);
      const man = Object.assign({}, require('./kvpieces.js').refit(cur.man, b, x), { total: cur.list.length + 1, at: new Date().toISOString() });   /* its new fingerprint: the CRM page takes the list as whole */
      if (!(await _D.write(key + '__manifest', man, cur.epoch))) return { ok: false };
    } else if (!(await _D.write(key, val(cur.list.concat([p.rec])), cur.epoch))) return { ok: false };
    await sleep(40 + Math.floor(Math.random() * 60));
    let after = null; try { after = await readList(key); } catch (e) { after = null; }
    if (!after) return { ok: true, rec: p.rec, added: true };
    if (after.list.some(x => x && s(x.id) === s(p.rec.id))) return { ok: true, rec: p.rec, added: true };
    await sleep(80 + Math.floor(Math.random() * 200) + 150 * tries);   /* a save at the same moment took it out: again */
  }
  return { ok: false };
}

/* ── the lead ↔ its job ── */
function crmLeadId(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.replace(/^LI-/, '') : id; }
function live(p, dead){ return !!p && !!s(p.id) && !p.deleted && !p._deleted && !s(p.mergedInto) && (dead || []).indexOf(s(p.id)) < 0 && !/^(lost|dead|cancell?ed|declined|deleted|void|merged|archived)/i.test(s(p.status)); }
function poOf(p){ return s(p && (p.autoPO || p.po || p.poNumber)); }
function jobOf(projects, leadId, lead, dead){ const id = crmLeadId(leadId); lead = lead || {}; if (!id) return null;
  const own = [lead.pid, lead.projectId, lead.convertedTo, lead.jobId].map(s).filter(Boolean);
  return arr(projects).find(p => live(p, dead) && (s(p.leadId) === id || s(p.fromLeadId) === id || own.indexOf(s(p.id)) >= 0)) || null; }
/* a bid for a GC / commercial customer (the lead's own marks, or the words) */
const COMM = /\b(commercial|general\s+contractors?|gc|bid\s+(?:invite|invitation|due|package|set)|itb|rfp|tenant\s+(?:build|improvement)|warehouse|office\s+building|strip\s+(?:mall|center))\b/i;
function isBid(l){ l = l || {}; return /bid|commercial/i.test(s(l.leadKind)) || !!s(l.bidDue) || !!s(l.gc) || /^commercial/i.test(s(l.type)) || l.gcJob === true; }
function isCommercial(text){ return COMM.test(s(text)); }

function when(ms){ return new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', ''); }
/* patch WELCOMEIN: o.via 'staff entry' + o.entryAt = a lead / appointment a person typed into the CRM (_lib/entryjob.js); o.noLead = an appointment
   with no lead (the job then carries no lead) */
/* o = { who { name, email, role, pm }, lead { id, name, phone, email, address, city, state, zip, note, pm, … }, said, sid, at } → { ok, pid, po, name, made } */
async function ensureJob(o){
  const via = s(o.via) || VIA, typed = via !== VIA, L = o.lead || {}, who = o.who || {}, at = s(o.at) || new Date(_D.now()).toISOString(), lid = crmLeadId(L.id);
  if (!lid) return { ok: false, why: 'no lead' };
  const id = 'PRJTX' + hash('textjob|' + lid), isPm = !!who.pm, day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(Date.parse(at)));
  let bids = []; try { bids = await _D.bidJobs(); } catch (e) { bids = []; }
  const said = s(o.said || L.note), words = [said, s(L.scope)].filter((x, i, a) => x && a.indexOf(x) === i).join('\n'), comm = isCommercial(words) || isBid(L);
  const tail = [s(L.city), [s(L.state), s(L.zip)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const address = [s(L.address), s(L.address) && tail && low(L.address).indexOf(low(L.city)) < 0 ? tail : ''].filter(Boolean).join(', ');
  const r = await addTo('projects', async (list, dead) => {
    const have = (o.noLead ? null : jobOf(list, lid, L, dead)) || (typed ? list.find(p => p && s(p.id) === id && live(p, dead)) : null); if (have) return { have };
    if (dead.indexOf(id) >= 0 || list.some(p => p && s(p.id) === id)) return {};   /* made once and removed by a person: never made again */
    const po = s(L.autoPO) || require('./bidpo.js').nextPO({ projects: list, leads: [], gc_deleted_projects: [] }, bids);
    const job = { id, name: s(L.jobName) || s(L.name) || tidy(L.phone) || low(L.email), client: s(L.name), clientPhone: tidy(L.phone), clientEmail: low(L.email), address, type: comm ? 'Commercial Reno' : s(L.type) || 'Residential', status: 'bidding',
      pm: typed && s(L.pm) ? s(L.pm) : isPm ? s(who.name) : s(L.pm), estimator: s(L.estimator), contract: 0, estId: '', startDate: '', endDate: '', scope: s(L.scope) || said, autoPO: po, subs: [], created: day, createdAt: at, isInsurance: false,
      leadId: lid, fromLeadId: lid, leadSource: s(L.source), createdVia: via, createdBy: s(who.name), createdByEmail: low(who.email), textJob: { at, by: s(who.name), byEmail: low(who.email) }, updatedAt: at, savedAt: at,
      notes: '[' + when(Date.parse(at)) + ' ' + s(who.name) + ', text] ' + (said || 'New lead texted in') };
    if (typed) { delete job.textJob; job.entryJob = { at: s(o.entryAt) || at, by: s(who.name) }; job.notes = s(L.note) || '[' + when(Date.parse(at)) + ' ' + s(who.name) + '] ' + said;
      if (s(L.pmEmail)) job.pmEmail = low(L.pmEmail); if (o.noLead) { job.leadId = ''; job.fromLeadId = ''; } if (s(L.customerId)) job.customerId = s(L.customerId); }
    /* patch CLAIMJOB: a claim lead's job is a claim: marked, with its number, company, adjuster and date of loss, and it stays with the PM who has the lead */
    const ins = require('./insrule.js').toJob(L); if (ins.isInsurance) { Object.assign(job, ins); if (s(L.pm)) { job.pm = s(L.pm); if (s(L.pmEmail)) job.pmEmail = low(L.pmEmail); } }
    if (isPm && s(job.pm) === s(who.name)) job.pmEmail = low(who.email);
    if (comm) job.customerType = 'General contractor / commercial';
    /* the same customer at the same address is that job already */
    try { const d = require('./dupes.js').guardAdd('job', list.filter(p => live(p, dead)), [job], { at, by: typed ? 'A lead or appointment typed in' : 'A lead texted in' }); const k = Object.keys(d.fold)[0]; if (k && !d.add.length) return { have: list.find(p => s(p.id) === k) }; } catch (e) {}
    return { rec: job };
  });
  const J = r.rec; if (!r.ok || !J) return { ok: false, why: 'the job list could not be saved' };
  return { ok: true, pid: s(J.id), po: poOf(J), name: s(J.name), client: s(J.client), address: s(J.address), made: !!r.added, job: J };
}
/* the appointment on the job's own schedule (every computer sees it; the sender's computer skips its personal copy: textId) */
async function addAppt(o){
  const A = o.appt || {}, who = o.who || {}, at = s(o.at) || new Date(_D.now()).toISOString();
  const row = { id: 'SCH' + s(A.id), textId: s(A.id), pid: s(o.pid), leadId: crmLeadId(o.leadId), title: s(A.title), date: s(A.date), time: s(A.time), endTime: s(A.endTime), assignee: s(who.name), assigneeEmail: low(who.email), vendor: '',
    type: 'appointment', apptKind: 'appointment', address: s(A.address) || s(o.address), phone: tidy(A.phone), notes: '📱 ' + s(A.text), scope: 'job', private: false, internal: false, by: s(who.name), createdBy: s(who.name), source: 'text', addedAt: at, createdAt: at, updatedAt: at };
  if (A.emergency) row.emergency = true;
  const r = await addTo('schedule', async list => { const h = list.find(x => x && (s(x.id) === row.id || s(x.textId) === row.textId)); return h ? { have: h } : { rec: row }; });
  return { ok: !!r.ok, row };
}
/* the words → the job's (or the lead's) notes: gc_text_notes, which the CRM puts in the notes with who and when */
async function note(o){
  const who = o.who || {}, at = s(o.at) || new Date(_D.now()).toISOString(), text = s(o.text).slice(0, 1000); if (!text) return false;
  const row = { id: 'TN_' + hash((s(o.sid) || at) + '|' + (s(o.pid) || s(o.leadId)) + '|note'), pid: s(o.pid), po: s(o.po), text, by: s(who.name) || low(who.email), byEmail: low(who.email), at, via: '📱 text' };
  if (!row.pid) { delete row.pid; row.leadId = crmLeadId(o.leadId); }
  if (arr(o.files).length) row.files = arr(o.files).map(f => ({ name: s(f.name), type: s(f.type), size: f.size || 0, ref: s(f.ref), hash: s(f.hash || f.sha) }));
  try { return !!(await _D.textNote(row)); } catch (e) { return false; }
}
/* the pictures on the text → the job's photos (staff only until someone shares them) */
async function photos(o){
  let n = 0; const who = o.who || {}, at = s(o.at) || new Date(_D.now()).toISOString(), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(Date.parse(at)));
  for (const f of arr(o.files).filter(x => /^image\//.test(low(x.type)) && s(x.ref))) {
    try { if (await _D.photoAdd({ id: 'ph_text_' + hash(s(o.sid) + '|' + f.ref + '|' + s(o.pid)), jobId: s(o.pid), ref: f.ref, thumbRef: f.ref, tag: 'Before', note: s(o.text).slice(0, 300), by: s(who.name), byKey: 'staff:' + low(who.email), source: 'text', label: 'Texted in', labels: ['Texted in', s(who.name), day],
      at, addedAt: at, updatedAt: at, lat: null, lng: null, shared: false, shareSet: false, hideSubs: true, annotatedRef: '', pairId: '', hash: s(f.hash || f.sha), srcHash: s(f.hash || f.sha), size: f.size || 0, fileName: s(f.name) })) n++; } catch (e) {}
  }
  return n;
}
module.exports = { ensureJob, addAppt, addTo, readList, note, photos, jobOf, crmLeadId, isBid, isCommercial, poOf, VIA, _D };
