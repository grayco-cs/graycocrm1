/* planmake.js — patch PLANHASJOB: a PlanBuilder plan without a job gets its lead ("Not sold yet") or its job ("Already our job"), made ONCE.
   Two people, or two pages, may ask for the same plan at the same moment: the first one writes a row for the plan (gc_kv gc_pb_made_<plan>, the
   database lets only one in), everybody else gets the record that one made. The record goes into the shared list the careful way (_lib/textjob.js addTo).
   Making it sends NOTHING to the customer: createdVia 'planbuilder' brings no welcome (_lib/entryjob.js typedLead); an appointment set later does, once.
   No appointment and no contract amount is made up. The PM: a PM's own; an assistant PM, superintendent or anybody else never becomes it by this; the
   office or an admin picks one, or nobody yet. */
'use strict';
const crypto = require('crypto');
const TJ = require('./textjob.js'), PEOPLE = require('./people.js'), PICK = require('./pickroles.js');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [], cut = (v, n) => s(v).replace(/[\u0000-\u001f<>]+/g, ' ').slice(0, n);
const VIA = 'planbuilder', KEY = 'gc_pb_made_', BUSY = 45000, TYPES = { Residential: 'Residential Reno', Commercial: 'Commercial Reno', Insurance: 'Insurance Claim' };
const hash = v => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 20), phone10 = v => { const d = s(v).replace(/\D/g, ''), x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; };
const okMail = v => /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(v)), tidy = d => d ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : '';
function sb(q, o){
  o = o || {}; const url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  return fetch(url + '/rest/v1/' + q, Object.assign({}, o, { headers: Object.assign({ apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, o.headers || {}) }));
}
const _D = {
  now: () => Date.now(),
  people: async () => arr((await require('../portal.js')._core.crmData(true)).users),
  /* true = this call is the one that makes it */
  claim: async (key, value) => { const r = await sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify({ key, value, updated_at: new Date(_D.now()).toISOString() }) }); if (!r.ok) throw new Error('claim ' + r.status); return arr(await r.json()).length > 0; },
  read: async key => { const r = await sb('gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key)); if (!r.ok) throw new Error('read ' + r.status); return arr(await r.json())[0] || null; },
  swap: async (key, at, value) => { const r = await sb('gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at: new Date(_D.now()).toISOString() }) }); return r.ok && arr(await r.json()).length > 0; }
};
const LIST = { lead: 'leads', job: 'projects' }, gone = r => !r || r.deleted || r._deleted || !!s(r.mergedInto);
async function find(kind, id){ const l = await TJ.readList(LIST[kind]); if (!l) throw new Error('list'); const r = l.list.find(x => x && s(x.id) === id); return gone(r) || l.dead.indexOf(id) >= 0 ? null : r; }
/* the whole record only to the one who made it just now: an existing job has money and phone numbers in it */
const answer = (kind, r, made) => ({ ok: true, made, kind, id: s(r.id), name: s(r.name), ...(made ? { client: s(r.client), address: s(r.address), pm: s(r.pm), rec: r } : {}) });
/* the record this plan has already, of either kind */
async function has(planId){ for (const kind of ['lead', 'job']) { const l = await TJ.readList(LIST[kind]); if (!l) throw new Error('list'); const r = l.list.find(x => x && s(x.planId) === planId && x.createdVia === VIA && !gone(x) && l.dead.indexOf(s(x.id)) < 0); if (r) return { kind, r }; } return null; }

/* what the form gave; '' or what is missing, in plain words */
function clean(b){
  const f = { planId: s(b.planId), planName: cut(b.planName, 80), kind: b.kind === 'job' ? 'job' : b.kind === 'lead' ? 'lead' : '', name: cut(b.name, 90), address: cut(b.address, 160), phone: phone10(b.phone), email: okMail(b.email) ? low(b.email) : '', type: TYPES[s(b.type)] ? s(b.type) : '', claim: cut(b.claim, 40), pm: cut(b.pm, 80) };
  const why = !/^[\w-]{4,64}$/.test(f.planId) || !f.kind ? 'Bad request' : !f.name ? 'Type the customer’s name.' : !f.address ? 'Type the address.' : s(b.phone) && !f.phone ? 'That phone number does not look right.' : s(b.email) && !f.email ? 'That e-mail does not look right.' : !f.phone && !f.email ? 'Type a phone number or an e-mail.' : !f.type ? 'Pick the kind of work.' : '';
  return { f, why };
}
function record(f, who, user, users, id, at, lists){
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(at)), by = s(user && user.name) || s(who.name) || low(who.email), boss = !!(who.admin || who.office), own = !boss && !!user && PEOPLE.isPm(user), ins = f.type === 'Insurance';
  const picked = boss && f.pm ? arr(users).find(u => low(u.name) === low(f.pm) && PEOPLE.isActive(u) && PICK.canPm(u)) : null, pm = own ? user : picked, note = 'Made from the PlanBuilder plan “' + (f.planName || 'plan') + '” by ' + by + '. The customer was not contacted.';
  const r = { id, name: f.kind === 'lead' ? f.name + ' – ' + TYPES[f.type] : f.name, client: f.name, address: f.address, type: TYPES[f.type], scope: '', notes: '[' + new Date(at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '') + ' ' + by + '] ' + note,
    pm: s(pm && pm.name), createdVia: VIA, createdFrom: 'PlanBuilder', planId: f.planId, createdBy: by, createdByEmail: low(who.email), createdByKind: boss ? 'admin' : own ? 'pm' : 'staff', created: day, createdAt: at, updatedAt: at, savedAt: at };
  if (pm && s(pm.email)) r.pmEmail = low(pm.email); if (ins) Object.assign(r, { insurance: true, isInsurance: true }, f.claim ? { claimNumber: f.claim } : {}); if (f.type === 'Commercial') r.commercial = true;
  if (f.kind === 'lead') return Object.assign(r, { contactName: f.name, contact: f.name, phone: tidy(f.phone), email: f.email, stage: 'New Lead', status: 'new', priority: 'Medium', estVal: 0, estValue: 0, source: 'PlanBuilder', date: day, addedBy: by, holdSkip: true, companyId: 'construction' });
  return Object.assign(r, { clientPhone: tidy(f.phone), clientEmail: f.email, status: 'approved' /* patch SIGNFIRST: Active when it is signed */, contract: 0, estId: '', startDate: '', endDate: '', subs: [], keepAsJob: true, autoPO: require('./bidpo.js').nextPO({ projects: lists.projects, leads: [], gc_deleted_projects: [] }, lists.bids) }, pm ? {} : { needsPm: true });
}
/* → { ok, made, kind, id, name, client, address, pm, rec } (from client on only when made just now) | { ok: false, code, error } */
async function make(who, body){
  if (/market/i.test(s(who.role)) && !who.admin && !who.office) return { ok: false, code: 403, error: 'The marketing sign-in does not make jobs. Ask the office.' };
  const { f, why } = clean(body || {}); if (why) return { ok: false, code: 400, error: why };
  const key = KEY + f.planId, now = _D.now(), at = new Date(now).toISOString(); let n = 0, mine = await _D.claim(key, { at, by: low(who.email) }), row = null;
  if (!mine) {
    for (let i = 0; i < 12 && !mine; i++) {
      row = await _D.read(key); const v = row && row.value || {};
      if (s(v.id)) { const r = await find(v.kind, s(v.id)); if (r) return answer(v.kind, r, false); n = (+v.n || 0) + 1; }   /* a person took that one away: a new one may be made */
      else if (row && _D.now() - Date.parse(s(v.at)) < BUSY) { await _D.wait(700); continue; }
      mine = !!row && await _D.swap(key, s(row.updated_at), { at, by: low(who.email), n });
    }
    if (!mine) return { ok: false, code: 409, error: 'Somebody is making it right now. Try again in a moment.' };
  }
  const me = low(who.email), own = r => !!r && s(r.value && r.value.at) === at && low(r.value.by) === me && !s(r.value.id);
  const free = async v => { const r = await _D.read(key).catch(() => null); if (own(r)) await _D.swap(key, s(r.updated_at), v).catch(() => {}); };
  const idOf = k => (k === 'lead' ? 'LEADPB' : 'PRJPB') + hash(f.planId + '|' + n), id = idOf(f.kind);
  try {
    /* taken over from one that never answered: what it had already written is the one */
    if (row) for (const k of ['lead', 'job']) { const r = await find(k, idOf(k)); if (r) { await free({ at, by: low(who.email), kind: k, id: idOf(k), n }); return answer(k, r, false); } }
    const users = await _D.people(), user = users.find(u => low(u.email) === low(who.email)) || null; let bids = []; if (f.kind === 'job') { try { bids = await TJ._D.bidJobs(); } catch (e) { bids = []; } }
    /* right before writing: is it still mine, and is there really none? (a slow call may have been taken over meanwhile) */
    const now2 = await has(f.planId); if (now2) { await free({ at, by: me, kind: now2.kind, id: s(now2.r.id), n }); return answer(now2.kind, now2.r, false); }
    const busy = { ok: false, code: 409, error: 'Somebody is making it right now. Try again in a moment.' }; if (!own(await _D.read(key))) return busy;
    const out = await TJ.addTo(LIST[f.kind], list => { const have = list.find(x => x && s(x.id) === id); if (!have && _D.now() - now > BUSY - 15000) throw new Error('late'); return have ? { have } : { rec: record(f, who, user, users, id, at, { projects: list, bids }) }; });
    if (!out.ok || !out.rec) { await free({ at: '', n }); return { ok: false, code: 503, error: 'It could not be saved just now. Your plan is safe. Try again.' }; }
    await free({ at, by: low(who.email), kind: f.kind, id, n }); return answer(f.kind, out.rec, !!out.added);
  } catch (e) { await free({ at: '', n }); if (e && e.message === 'late') return { ok: false, code: 409, error: 'Somebody is making it right now. Try again in a moment.' }; throw e; }
}
_D.wait = ms => new Promise(r => setTimeout(r, ms));
module.exports = { make, clean, VIA, KEY, TYPES, _D };
