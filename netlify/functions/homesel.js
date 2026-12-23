// netlify/functions/homesel.js — patch HOMESEL: 🏠 HOME RECORD & SELECTIONS (owner 12/17). Rules: homesel-core.js (shared).
//
// One home record per customer PROPERTY (gc_kv "gc_homesel_<propKey>", one row per house — never one big list), carried across
// every job at that house. Every write is read → merge → write-if-unchanged (updated_at check), so two people saving the same
// house at once both keep their change, and two houses never touch each other.
//
// PUBLIC (the portal link code in x-portal-token, or the signed-in customer session in x-portal-session — the same check as
// portal.js; a customer only ever reaches the property of the job their link opens):
//   view                                   → their home record (entries) + "Please choose / please OK" requests — NO price
//                                            unless that option's / entry's "Show price to customer" is on (stripped HERE)
//   photo {dataUrl}                        → a photo stored in private file storage → { ref, url }
//   entry-save {entry} / entry-archive {id} → their own entries (what they have now / may want); staff entries are read-only
//   answer {requestId, optionId, name?}    → ✅ OK this one: recorded on the request and in the home record (Approved, who / when)
//   ask {requestId, text, name?}           → 💬 a question: on the request's thread + a 💬 Job Messages post with a 🔔 for the job's
//                                            PM / APM (estimator while bidding; the office when nobody is assigned). Never a text or
//                                            an e-mail (owner: go slow) — the portal shows it, staff can tell the customer themselves.
// STAFF (CRM sign-in, gc_staff; admin / office / estimator / the job's PM or APM — by role, never a name; supers and crew: no):
//   staff-get {projectId}                  → the whole record with prices, the job list of this house, stale library prices
//   staff-photo {projectId, dataUrl}       · staff-entry-save {projectId, entry} · staff-entry-archive {projectId, id}
//   staff-request-save {projectId, request}  (a price on an option adds / refreshes the 📚 Product library record)
//   staff-request-close {projectId, id}    · staff-reply {projectId, requestId, text}
//   price-keep {libId}                     → ✅ Keep: the library price's date is stamped now (who is kept)
//   price-update {libId, price, unit?, vendor?} → ✏️ Update (the old price goes to its history)
//   stale {}                               → every library product whose price is over 6 months old
// Nothing here sends an e-mail or a text to anyone.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const crypto = require('crypto');
const HS = require('../../homesel-core.js');
const LIB_KEY = 'selectionLibrary', MSGS = 'gc_job_messages';
const MAX_IMG = 2.5 * 1024 * 1024;
function C(){ return require('./portal.js')._core; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v).replace(/[<>]/g, ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function nowIso(){ return new Date(Date.now()).toISOString(); }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(function(x){ return x.toLowerCase() === name; }); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function H(extra){ return Object.assign(C().keyHeaders(C().svcKey()), { 'Content-Type': 'application/json' }, extra || {}); }

/* ── one gc_kv row, written only if nobody changed it since we read it (updated_at), else read again and redo ── */
async function rowRead(key){
  const r = await fetch(C().sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r.ok) return null;
  const rows = await r.json().catch(function(){ return null; });
  if (!Array.isArray(rows)) return null;
  if (!rows[0]) return { exists: false, value: null, at: '' };
  let v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
  return { exists: true, value: v, at: s(rows[0].updated_at) };
}
async function rowUpdate(key, mutate){
  for (let tries = 0; tries < 6; tries++) {
    const cur = await rowRead(key);
    if (!cur) return { ok: false, error: 'unreadable' };
    const m = mutate(cur.value == null ? null : JSON.parse(JSON.stringify(cur.value)));
    if (!m || m.value === undefined) return { ok: true, value: cur.value, result: m && m.result, unchanged: true };
    const at = nowIso();
    let w;
    if (cur.exists) w = await fetch(C().sbUrl() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: m.value, updated_at: at }) });
    else w = await fetch(C().sbUrl() + '/rest/v1/gc_kv', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: m.value, updated_at: at }) });
    if (!w.ok) return { ok: false, error: 'write ' + w.status };
    const got = await w.json().catch(function(){ return null; });
    if (Array.isArray(got) && got.length) return { ok: true, value: m.value, result: m.result };
    await sleep(120 + 180 * tries);   /* someone saved in between: read again */
  }
  return { ok: false, error: 'busy' };
}

/* ── the property ── */
async function jobOf(pid){ const data = await C().crmData(false); const p = C().findProject(data, pid); return p ? { data: data, p: p } : null; }
function houseJobs(data, p){ const pk = HS.propKey(p), out = {}; arr(data.projects).forEach(function(x){ if (x && x.deleted !== true && HS.propKey(x) === pk) out[s(x.id)] = clip(x.name, 90); }); out[s(p.id)] = clip(p.name, 90); return out; }
async function homeOf(p){ const pk = HS.propKey(p), r = await rowRead(HS.kvKey(pk)); if (!r) return null; return HS.normHome(r.value, pk, p); }
function updHome(p, fn){ const pk = HS.propKey(p); return rowUpdate(HS.kvKey(pk), function(v){ const h = HS.normHome(v, pk, p); const res = fn(h); if (res === false) return null; h.updatedAt = nowIso(); return { value: h, result: res }; }); }

/* ── photos: a data URL → private storage (crm-files/<sha256>.<ext>) → a ref; the view signs refs for an hour ── */
async function storePhoto(dataUrl){
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s(dataUrl)); if (!m) return { error: 'That is not a photo (JPG, PNG or WebP).' };
  const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > MAX_IMG) return { error: 'That photo is too big — try a smaller one.' };
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1], path = crypto.createHash('sha256').update(buf).digest('hex') + '.' + ext;
  try { const r = await fetch(C().sbUrl() + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(C().keyHeaders(C().svcKey()), { 'Content-Type': 'image/' + (ext === 'jpg' ? 'jpeg' : ext), 'x-upsert': 'true' }), body: buf }); if (!(r.ok || r.status === 409)) return { error: 'The photo did not upload — try again.' }; }
  catch (e) { return { error: 'The photo did not upload — try again.' }; }
  return { ref: 'sb:crm-files/' + path };
}
async function signed(refs){ try { return await C().signRefs(Array.from(new Set(refs.filter(HS.okRef)))); } catch (e) { return {}; } }

/* ── views ── */
async function customerView(h, jobs, lang){
  const live = h.entries.filter(function(e){ return !e.archived; }), reqs = h.requests.filter(function(r){ return !r.archived; });
  const sg = await signed(HS.refsOf({ entries: live, requests: reqs }));
  return { ok: true, address: s(h.address), cats: HS.CATS.map(function(c){ return { key: c.key, label: lang === 'es' ? c.es : c.en }; }),
    entries: live.map(function(e){ return HS.customerEntry(e, sg, lang, jobs); }),
    requests: reqs.map(function(r){ return HS.customerRequest(r, sg, lang); }).sort(function(a, b){ return (a.state === 'open' ? 0 : 1) - (b.state === 'open' ? 0 : 1); }) };
}
async function staffView(h, jobs, lib){
  const sg = await signed(HS.refsOf(h));
  const now = Date.now();
  const libById = {}; arr(lib).forEach(function(r){ libById[r.id] = r; });
  const age = function(x){ const r = x.libId && libById[x.libId]; const a = HS.priceAge(r || x, now); return a ? a.label : ''; };
  return { ok: true, key: h.key, address: s(h.address), jobs: jobs, signed: sg,
    entries: h.entries.map(function(e){ return Object.assign({}, e, { priceAge: age(e) }); }),
    requests: h.requests.map(function(r){ return Object.assign({}, r, { state: HS.stateOfRequest(r), options: arr(r.options).map(function(o){ return Object.assign({}, o, { priceAge: age(o) }); }) }); }),
    stale: HS.staleProducts(lib, now).slice(0, 200).map(function(x){ return { id: x.rec.id, cat: s(x.rec.cat), brand: s(x.rec.brand), line: s(x.rec.line), color: s(x.rec.color), price: x.rec.price, unit: s(x.rec.unit), vendor: s(x.rec.vendor), label: x.age.label }; }) };
}

/* ── who hears about a customer's question: the job's PM / APM; while bidding (or no PM) the estimator(s); nobody → the office ── */
function staffList(data){ return arr(data.users).filter(function(u){ return u.active !== false && /@/.test(s(u.email)); }); }
function tellWho(data, p){
  const staff = staffList(data), out = [];
  const byE = function(e){ e = low(e); return e ? staff.find(function(u){ return low(u.email) === e; }) : null; };
  const byN = function(n){ n = low(n); return n && n !== 'office' ? staff.find(function(u){ return low(u.name) === n; }) : null; };
  const add = function(u, why){ if (u && !out.some(function(x){ return x.email === low(u.email); })) out.push({ email: low(u.email), name: s(u.name), why: why }); };
  const bidding = /lead|bid|estimat|proposal|prospect|quote/i.test(s(p.status) + ' ' + s(p.stage) + ' ' + s(p.stageName));
  if (!bidding) { add(byN(p.pm || p.projectManager) || byE(p.pmEmail || p.projectManagerEmail), 'pm'); add(byN(p.apm || p.assistantPm) || byE(p.apmEmail), 'apm'); }
  if (!out.length) { add(byE(p.estimatorEmail) || byN(p.estimator || p.estimatorName), 'estimator'); arr(p.estimators).forEach(function(x){ add(byE(x.email) || byN(x.name), 'estimator'); }); (Array.isArray(p.estimators) ? p.estimators : []).forEach(function(x){ if (typeof x === 'string') add(byN(x) || byE(x), 'estimator'); }); }
  if (!out.length && bidding) { add(byN(p.pm || p.projectManager) || byE(p.pmEmail), 'pm'); add(byN(p.apm) || byE(p.apmEmail), 'apm'); }
  if (!out.length) staff.filter(function(u){ return /office/i.test(s(u.role) + ' ' + s(u.profile)); }).forEach(function(u){ add(u, 'office'); });
  return out;
}
async function postQuestion(data, p, req, text, name){
  const who = tellWho(data, p); if (!who.length) return { told: 0 };
  const site = (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '');
  const id = 'M_HS_' + crypto.createHash('sha256').update(s(p.id) + '|' + s(req.id) + '|' + text + '|' + Math.floor(Date.now() / 60000)).digest('hex').slice(0, 14);
  const msg = { id: id, pid: s(p.id), authorId: 'portal', authorName: clip(name || p.client || 'Customer', 60), source: 'homesel-question', at: nowIso(), link: site + '/#job=' + encodeURIComponent(s(p.id)),
    text: '💬 ' + clip(name || p.client || 'The customer', 60) + ' asked about "' + clip(req.title, 80) + '" (🏠 Home record & selections): ' + clip(text, 600),
    tags: who.map(function(w){ return w.email; }), mentions: who.map(function(w){ return { id: '', e: w.email, n: w.name }; }), notify: who.map(function(w){ return { id: '', e: w.email, n: w.name, why: 'mention' }; }) };
  const has = function(l){ return l.some(function(m){ return m && s(m.id) === id; }); };
  const r = await C().kvListUpdate(MSGS, function(l){ return has(l) ? null : { list: l.concat([msg]), check: has }; });
  return { told: r && r.ok ? who.length : 0, who: who.map(function(w){ return w.why; }) };
}

/* ── the Product library (gc_kv selectionLibrary: the shared list patch CH keeps; written the same union way) ── */
async function libRead(){ const r = await rowRead(LIB_KEY); return r ? arr(r.value) : null; }
async function libWrite(fn){ return rowUpdate(LIB_KEY, function(v){ const out = fn(arr(v)); if (!out || !out.changed) return { value: undefined, result: out }; return { value: out.list, result: out }; }); }
async function libAddFrom(items, who){
  const recs = items.map(function(x){ return x && x.price != null ? HS.libRecord(x, who, nowIso()) : null; }).filter(Boolean);
  if (!recs.length) return { ok: true, ids: [] };
  const ids = [];
  const r = await libWrite(function(list){ let ch = false; recs.forEach(function(rec){ const u = HS.libUpsert(list, rec, nowIso()); list = u.list; if (u.changed) ch = true; ids.push(u.rec ? u.rec.id : ''); }); return { list: list, changed: ch }; });
  return { ok: r.ok, ids: ids };
}

/* ── staff ── */
function staffMe(data, who){ const u = arr(data.users).find(function(x){ return low(x.email) === low(who.email); }) || {}; return { role: s(who.role) + ' ' + s(u.role), profile: s(u.profile), name: s(u.name || who.name), email: s(who.email), isAdmin: !!who.admin }; }
async function staff(action, body, who){
  if (action === 'stale' || action === 'price-keep' || action === 'price-update') {
    const data = await C().crmData(false), me = staffMe(data, who);
    if (!HS.canPrice(me)) return { status: 403, out: { ok: false, error: 'Product prices are kept by an admin, the office, an estimator or a PM.' } };
    if (action === 'stale') { const lib = await libRead(); if (!lib) return { status: 503, out: { ok: false, error: 'Could not read the product list.' } }; return { status: 200, out: { ok: true, stale: HS.staleProducts(lib, Date.now()).map(function(x){ return { id: x.rec.id, cat: x.rec.cat, brand: x.rec.brand, line: x.rec.line, color: x.rec.color, price: x.rec.price, unit: s(x.rec.unit), vendor: s(x.rec.vendor), label: x.age.label }; }) } }; }
    const id = HS.okId(body.libId); if (!id) return { status: 400, out: { ok: false, error: 'Pick a product.' } };
    const by = me.name || me.email;
    if (action === 'price-keep') { const r = await libWrite(function(l){ return HS.libKeep(l, id, by, nowIso()); }); return r.ok && r.result && r.result.rec ? { status: 200, out: { ok: true, rec: r.result.rec } } : { status: r.ok ? 404 : 503, out: { ok: false, error: r.ok ? 'That product has no price to keep.' : 'Could not save it just now.' } }; }
    const price = HS.num(body.price); if (price == null) return { status: 400, out: { ok: false, error: 'Type the new price.' } };
    const r = await libWrite(function(l){ const old = l.find(function(x){ return x.id === id && !x.removed; }); if (!old) return { list: l, changed: false }; return HS.libUpsert(l, Object.assign({}, old, { price: price, priceBy: by, by: by, unit: s(body.unit) || s(old.unit), vendor: s(body.vendor) || s(old.vendor), photo: '' }), nowIso()); });
    if (r.ok && r.result && r.result.changed === false && r.result.rec) {   /* the same price typed again: that is a ✅ Keep */
      const k = await libWrite(function(l){ return HS.libKeep(l, id, by, nowIso()); }); return { status: k.ok ? 200 : 503, out: { ok: k.ok, rec: k.result && k.result.rec } };
    }
    return r.ok && r.result && r.result.rec ? { status: 200, out: { ok: true, rec: r.result.rec } } : { status: r.ok ? 404 : 503, out: { ok: false, error: r.ok ? 'That product is not in the list.' : 'Could not save it just now.' } };
  }
  const pid = s(body.projectId);
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  const J = await jobOf(pid); if (!J) return { status: 404, out: { ok: false, error: 'The job is not in the cloud yet.' } };
  const me = staffMe(J.data, who), by = me.name || me.email;
  if (!HS.canStaff(me, J.p)) return { status: 403, out: { ok: false, error: 'The home record is kept by an admin, the office, an estimator or the job\'s PM / APM.' } };
  const jobs = houseJobs(J.data, J.p);
  const done = async function(r){ if (!r.ok) return { status: 503, out: { ok: false, error: 'Could not save it just now — try again.' } }; const h = HS.normHome(r.value, HS.propKey(J.p), J.p); const lib = (await libRead()) || []; return { status: 200, out: Object.assign(await staffView(h, jobs, lib), { result: r.result || null }) }; };
  if (action === 'staff-get') { const h = await homeOf(J.p); if (!h) return { status: 503, out: { ok: false, error: 'Could not read the home record.' } }; return { status: 200, out: await staffView(h, jobs, (await libRead()) || []) }; }
  if (action === 'staff-photo') { const ph = await storePhoto(body.dataUrl); if (ph.error) return { status: 400, out: { ok: false, error: ph.error } }; const r = await updHome(J.p, function(h){ if (h.uploads.indexOf(ph.ref) < 0) h.uploads = h.uploads.concat([ph.ref]).slice(-400); }); const sg = await signed([ph.ref]); return { status: r.ok ? 200 : 503, out: { ok: r.ok, ref: ph.ref, url: sg[ph.ref] || '' } }; }
  if (action === 'staff-entry-save') {
    const e = HS.cleanEntry(body.entry, true); const at = nowIso();
    const lib = e.price != null ? await libAddFrom([e], by) : { ids: [] };
    if (lib.ids && lib.ids[0]) e.libId = lib.ids[0];
    return done(await updHome(J.p, function(h){
      const old = e.id ? h.entries.find(function(x){ return x.id === e.id; }) : null;
      const rec = Object.assign({}, old || { id: HS.newId('he_'), at: at, by: { kind: 'staff', name: by } }, e, { updatedAt: at, editedBy: by });
      if (rec.price === null) { delete rec.price; delete rec.priceAt; } else if (rec.price != null && (!old || Number(old.price) !== Number(rec.price))) rec.priceAt = at;
      if (rec.status === 'selected' && !rec.jobId) rec.jobId = pid;
      h.entries = HS.mergeList(h.entries, [rec]); return rec.id;
    }));
  }
  if (action === 'staff-entry-archive' || action === 'staff-request-close') {
    const id = HS.okId(body.id), at = nowIso(), list = action === 'staff-entry-archive' ? 'entries' : 'requests';
    return done(await updHome(J.p, function(h){ const o = h[list].find(function(x){ return x.id === id; }); if (!o) return false; h[list] = HS.mergeList(h[list], [Object.assign({}, o, { archived: true, archivedAt: at, archivedBy: by, updatedAt: at })]); return id; }));
  }
  if (action === 'staff-request-save') {
    const q = HS.cleanRequest(body.request), at = nowIso();
    if (!q.options.length) return { status: 400, out: { ok: false, error: 'Add at least one option (a photo, a product or a color).' } };
    q.options.forEach(function(o, i){ if (!o.id) o.id = 'ho_' + Date.now().toString(36) + i + crypto.randomBytes(2).toString('hex'); if (!o.cat) o.cat = q.cat; });
    const lib = await libAddFrom(q.options, by); (lib.ids || []).forEach(function(){});
    let k = 0; q.options.forEach(function(o){ if (o.price != null) { const id = (lib.ids || [])[k++]; if (id) o.libId = id; } });
    return done(await updHome(J.p, function(h){
      const old = q.id ? h.requests.find(function(x){ return x.id === q.id; }) : null;
      const rec = Object.assign({}, old || { id: HS.newId('hr_'), at: at, by: by, thread: [] }, q, { pid: old ? old.pid : pid, updatedAt: at, editedBy: by });
      arr(rec.options).forEach(function(o){ const was = old && arr(old.options).find(function(x){ return x.id === o.id; }); o.priceAt = o.price != null ? (was && Number(was.price) === Number(o.price) ? s(was.priceAt) || at : at) : undefined; });
      h.requests = HS.mergeList(h.requests, [rec]); return rec.id;
    }));
  }
  if (action === 'staff-reply') {
    const id = HS.okId(body.requestId), text = clip(body.text, 800), at = nowIso(); if (!text) return { status: 400, out: { ok: false, error: 'Type the answer.' } };
    try { await require('./_lib/portalsaid.js').answered(Object.keys(houseJobs(J.data, J.p)), 'answered in 🏠 Home record'); } catch (e) {}   /* patch PORTALREPLY */
    return done(await updHome(J.p, function(h){ const o = h.requests.find(function(x){ return x.id === id; }); if (!o) return false; h.requests = HS.mergeList(h.requests, [Object.assign({}, o, { thread: arr(o.thread).concat([{ kind: 'staff', by: by, text: text, at: at }]).slice(-60), updatedAt: at })]); return id; }));
  }
  return { status: 400, out: { ok: false, error: 'Bad request' } };
}

/* ── the customer ── */
const writes = new Map();
function tooMany(k){ const now = Date.now(); let w = writes.get(k); if (!w || now - w.start > 10 * 60e3) { w = { start: now, n: 0 }; writes.set(k, w); } w.n++; if (writes.size > 5000) writes.delete(writes.keys().next().value); return w.n > 60; }
async function customer(action, body, row, event){
  const lang = body.lang === 'es' ? 'es' : 'en';
  const data = await C().crmData(false), p = C().findProject(data, row.project_id);
  if (!p) return { status: 404, out: { ok: false, error: C().NOT_ACTIVE } };
  try { const sh = C().portalShowFor ? await C().portalShowFor(data, p) : null; if (sh && sh.myhome === false) return { status: 200, out: { ok: true, off: true, entries: [], requests: [] } }; } catch (e) {}   /* the "🏠 My home" switch turns it off */
  const jobs = houseJobs(data, p), name = clip(s(body.name) || p.client || p.clientName, 80);
  const after = async function(r){ if (!r.ok) return { status: 503, out: { ok: false, error: 'We could not save that just now — please try again.' } }; if (r.unchanged) return { status: 404, out: { ok: false, error: 'That is not on your home record — refresh the page.' } }; const h = HS.normHome(r.value, HS.propKey(p), p); return { status: 200, out: Object.assign(await customerView(h, jobs, lang), { result: r.result || null }) }; };
  if (action === 'view') { const h = await homeOf(p); if (!h) return { status: 503, out: { ok: false, error: 'We could not load your home record just now.' } }; return { status: 200, out: await customerView(h, jobs, lang) }; }
  if (body.preview === true || row.preview) return { status: 403, out: { ok: false, error: 'Preview — only the customer can change this.' } };
  if (tooMany(s(row.token) || s(row.project_id))) return { status: 429, out: { ok: false, error: 'Too many tries. Please call GrayCo ' + C().OFFICE_PHONE + '.' } };
  const at = nowIso();
  if (action === 'photo') { const ph = await storePhoto(body.dataUrl); if (ph.error) return { status: 400, out: { ok: false, error: ph.error } }; const r = await updHome(p, function(h){ if (h.uploads.indexOf(ph.ref) < 0) h.uploads = h.uploads.concat([ph.ref]).slice(-400); }); const sg = await signed([ph.ref]); return { status: r.ok ? 200 : 503, out: { ok: r.ok, ref: ph.ref, url: sg[ph.ref] || '' } }; }
  if (action === 'entry-save') {
    const e = HS.cleanEntry(body.entry, false);
    return after(await updHome(p, function(h){
      const known = {}; HS.refsOf(h).concat(h.uploads).forEach(function(r){ known[r] = 1; });
      e.photos = e.photos.filter(function(r){ return known[r]; });   /* only photos uploaded to THIS house */
      const old = e.id ? h.entries.find(function(x){ return x.id === e.id; }) : null;
      if (old && !(old.by && old.by.kind === 'customer')) return false;   /* staff entries are read-only for the customer */
      if (old && old.archived) return false;
      if (old) e.photos = HS.cleanPhotos((old.photos || []).concat(e.photos), 6);   /* an edit keeps the photos it had; new ones are added */
      const rec = Object.assign({}, old || { id: HS.newId('he_'), at: at, by: { kind: 'customer', name: name }, pid: s(p.id) }, e, { updatedAt: at, editedBy: name, editedVia: 'portal' });
      h.entries = HS.mergeList(h.entries, [rec]); return rec.id;
    }));
  }
  if (action === 'entry-archive') {
    const id = HS.okId(body.id);
    return after(await updHome(p, function(h){ const o = h.entries.find(function(x){ return x.id === id; }); if (!o || !(o.by && o.by.kind === 'customer')) return false; h.entries = HS.mergeList(h.entries, [Object.assign({}, o, { archived: true, archivedAt: at, archivedBy: name, updatedAt: at })]); return id; }));
  }
  if (action === 'answer') {
    const id = HS.okId(body.requestId), oid = HS.okId(body.optionId);
    return after(await updHome(p, function(h){
      const q = h.requests.find(function(x){ return x.id === id && !x.archived; }); if (!q) return false;
      const o = arr(q.options).find(function(x){ return x.id === oid; }); if (!o) return false;
      const qa = Object.assign({}, q, { answer: { optionId: oid, by: name, at: at, via: 'portal' }, answers: arr(q.answers).concat([{ optionId: oid, by: name, at: at }]).slice(-20), updatedAt: at });
      h.requests = HS.mergeList(h.requests, [qa]);
      const eid = 'he_req_' + q.id;   /* one home-record line per request: a changed answer updates it */
      const rec = { id: eid, cat: HS.catKey(o.cat || q.cat), area: s(q.area), product: s(o.product) || s(o.label), brand: s(o.brand), color: s(o.color), code: s(o.code), finish: s(o.finish), photos: (o.photos || []).slice(0, 6),
        status: 'approved', jobId: s(q.pid) || s(p.id), fromRequest: q.id, optionId: oid, approvedBy: name, approvedAt: at, notes: '', by: { kind: 'staff', name: s(q.by) || 'GrayCo' }, at: at, updatedAt: at };
      if (o.price != null) { rec.price = o.price; rec.unit = s(o.unit); rec.vendor = s(o.vendor); rec.showPrice = o.showPrice === true; if (o.libId) rec.libId = o.libId; }
      h.entries = HS.mergeList(h.entries, [rec]);
      return id;
    }));
  }
  if (action === 'ask') {
    const id = HS.okId(body.requestId), text = clip(body.text, 800); if (text.length < 2) return { status: 400, out: { ok: false, error: 'Type your question.' } };
    let req = null;
    const r = await updHome(p, function(h){ const q = h.requests.find(function(x){ return x.id === id && !x.archived; }); if (!q) return false; req = q; h.requests = HS.mergeList(h.requests, [Object.assign({}, q, { thread: arr(q.thread).concat([{ kind: 'customer', by: name, text: text, at: at }]).slice(-60), updatedAt: at })]); return id; });
    if (r.ok && req) { try { await postQuestion(data, p, req, text, name); } catch (e) {} try { await require('./_lib/portalsaid.js').said(p, '🏠 About “' + clip(req.title, 80) + '”: ' + text, { by: name }); } catch (e) {} }   /* patch PORTALREPLY: + the PM's phone */
    return after(r);
  }
  return { status: 400, out: { ok: false, error: 'Bad request' } };
}

const PUBLIC = ['view', 'photo', 'entry-save', 'entry-archive', 'answer', 'ask'];
const STAFF = ['staff-get', 'staff-photo', 'staff-entry-save', 'staff-entry-archive', 'staff-request-save', 'staff-request-close', 'staff-reply', 'price-keep', 'price-update', 'stale'];
exports.handler = async function(event){
  event = event || {};
  const t0 = Date.now();
  const headers = Object.assign(C().gcCors(event, 'POST, OPTIONS', 'x-portal-token, x-portal-session'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 3.6 * 1024 * 1024) return reply(413, headers, { ok: false, error: 'That photo is too big — try a smaller one.' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  if (typeof body !== 'object' || Array.isArray(body)) return reply(400, headers, { ok: false, error: 'Bad request' });
  if (!C().svcKey()) return reply(500, headers, { ok: false, error: 'Server setting missing: SUPABASE_SERVICE_KEY.' });
  const action = s(body.action || 'view');
  if (STAFF.indexOf(action) > -1) {
    const who = await C().gcStaffAuth(event);
    if (!who.ok) return reply(who.statusCode || 401, headers, { ok: false, error: who.error });
    try { const r = await staff(action, body, who); return reply(r.status, headers, r.out); }
    catch (e) { return reply(500, headers, { ok: false, error: 'Could not do it: ' + clip(e && e.message || e, 120) }); }
  }
  if (PUBLIC.indexOf(action) < 0) return reply(400, headers, { ok: false, error: 'Bad request' });
  const ip = C().ipOf(event);
  if (C().limited(ip)) return reply(429, headers, { ok: false, error: 'Too many tries. Please call GrayCo ' + C().OFFICE_PHONE + '.' });
  const token = s(hdr(event, 'x-portal-token')), sess = s(hdr(event, 'x-portal-session'));
  let row = null;
  try { row = C().TOKEN_RE.test(token) ? await C().tokenRow(token) : (sess ? await C().sessionRow(sess, s(body.projectId)) : null); } catch (e) {}
  if (!row || row.revoked === true) { C().noteBad(ip); const wait = (C().MIN_FAIL_MS || 250) - (Date.now() - t0); if (wait > 0) await sleep(wait); return reply(404, headers, { ok: false, error: C().NOT_ACTIVE }); }
  try { const r = await customer(action, body, row, event); return reply(r.status, headers, r.out); }
  catch (e) { return reply(500, headers, { ok: false, error: 'Something went wrong — please call GrayCo ' + C().OFFICE_PHONE + '.' }); }
};
exports._hs = { tellWho: tellWho, houseJobs: houseJobs, rowUpdate: rowUpdate, customerView: customerView, _reset: function(){ writes.clear(); } };
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('homesel', exports.handler, { preset: 'portal' });
