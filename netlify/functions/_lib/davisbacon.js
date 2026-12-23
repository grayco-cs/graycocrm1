/* ============================================================================
   GrayCo — DAVIS-BACON / CERTIFIED PAYROLL ON THE SERVER (patch DAVIS, owner 12/23).   netlify/functions/_lib/davisbacon.js

   Rules + math: /davisbacon-core.js (shared with the CRM page and the portal). PDFs: _lib/davisbacon-pdf.js.
   Store (service-only, never a browser read — it holds workers' names, last-4 digits and pay): gc_lead_inbox_kv
     gc_davis:<job id>       { pid, first, packets: { '<sub id>|<week ending>': packet }, ours, picks, sent, log }
     gc_davis_sub:<sub id>   { jobs: [job ids], last: { workers, fringe, plan, title, address }, acks: { '<wage det.>|<person>': DB-3 } }
   packet = { id: '<job>|<sub>|<week>', status: open → draft → signed → ok | back (→ draft …) | nowork, draft, rev, cur (what was signed / uploaded:
     v, sheet, rows, sig, ref, name, at), archived: [older cur] (never deleted), review, released: { by, at, why } }

   partner(ctx, body, deps)   the sub portal's p-db: their own packets only; saves refuse a full Social Security number; signing re-checks
                              everything here (never the phone's word), dates it, writes the PDF and tells the office + admins ONCE (an
                              ✅ Approvals card per signed version).
   staff(body, who, roles)    the CRM's review (office / admins; pay is never sent to anybody else).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const C = require('../../../davisbacon-core.js');
const A = require('./auto-common.js');
const { s, low, arr, clip, okEmail } = A;
const PRE = 'gc_davis:', SPRE = 'gc_davis_sub:', KIND = 'davis_bacon';
function X(){ return require('../bid-inbox.js')._lib; }
function SEND(){ return require('./davissend.js'); }   /* goes with the pay app / invoice */
function WEEK(){ return require('./davisweek.js'); }   /* one button: everything a week needs */
function PDF(){ return require('./davisbacon-pdf.js'); }
const OWN = require('./davisown.js');   /* our own people's payroll: the packet '<job>|OWN|<week>' */
function ownSub(){ return { id: OWN.OWN, name: s(company().legalName) || 'GrayCo' }; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function nowIso(){ return new Date(D.now()).toISOString(); }
function today(){ return A.central(new Date(D.now())).ymd; }
/* tests replace these */
const D = {
  now: function(){ return Date.now(); },
  get: function(k){ return X().kvGet(k); }, cas: function(k, f){ return X().kvCas(k, f); },
  store: function(buf){ return upload(buf); },
  card: function(c){ return require('./apprinbox.js').addCard(c); }, resolve: function(k, st, why, by){ return require('./apprinbox.js').resolveCard(k, st, why, by); },
  todo: function(id, l, o){ return A.todo(id, l, o); }, sign: function(refs){ return A.core().signRefs(refs); },
  crm: function(force){ return A.core().crmData(force); }, kv: function(keys){ return A.core().kvRead(keys); },
  bidJobs: async function(){ try { const H = require('../subportal.js')._hub; return (await H.listRows([H.eq('collection', 'jobs')])).map(function(r){ return r && r.data; }).filter(Boolean); } catch (e) { return []; } }
};
async function upload(buf){
  const hash = crypto.createHash('sha256').update(buf).digest('hex'), path = hash + '.pdf', k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const url = s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  const r = await fetch(url + '/storage/v1/object/crm-files/' + path, { method: 'POST', headers: Object.assign(h, { 'Content-Type': 'application/pdf', 'x-upsert': 'true' }), body: buf });
  if (r.ok || r.status === 409) return { ref: 'sb:crm-files/' + path, size: buf.length, hash: hash };
  throw Err(503, 'The PDF could not be saved just now. Your work is kept — try again.');
}
function Err(status, msg, extra){ const e = new Error(msg); e.statusCode = status; e.status = status; e.extra = extra; return e; }
function pdfId(pid, subId, week){ return [s(pid), s(subId), s(week)].join('|'); }
function parseId(id){ const m = /^(.+)\|([^|]+)\|(\d{4}-\d{2}-\d{2})$/.exec(s(id)); return m ? { pid: m[1], subId: m[2], week: m[3], key: m[2] + '|' + m[3] } : null; }

/* ── the job and who is on it ── */
let WORLD = { at: 0, v: null };
async function world(data){   /* the bid records that can turn a job on (one read a minute) */
  if (WORLD.v && Date.now() - WORLD.at < 60000) return WORLD.v;
  let bids = []; try { bids = arr((await D.kv(['bids'])).bids); } catch (e) {}
  WORLD = { at: Date.now(), v: { bids: bids, leads: arr(data && data.leads), jobs: await D.bidJobs() } }; return WORLD.v;
}
function onFor(p, doc, data, W){
  const cfg = C.cfgOf(p); if (cfg.on === false || cfg.on === true) return C.isOn(p);
  const r = C.isOn(p, { bids: W ? C.bidsOf(p, W) : [], customer: C.customerOf(p, data && data.customers) });
  return !r.on && doc && doc.first ? { on: true, by: 'auto', why: 'payroll papers are open on this job' } : r;
}
function activeJob(p){ return require('./subhold.js').activeJob(p); }
/* awarded / on the job: not a bidder, not removed (the same "live row" rule as the portal) */
function rowOn(r){ return !!r && r.deleted !== true && !s(r.removedAt) && !/reject|declin|^removed|^cancel|bid|receiv|invit|pending|not.?select|quot|request|prospect/i.test(s(r.status)); }
function subRec(data, id, name){ const all = arr(data.subs).concat(arr(data.vendors)), n = low(name); return all.find(function(x){ return s(id) && s(x.id) === s(id); }) || (s(id) ? null : all.find(function(x){ return n && (low(x.company) === n || low(x.name) === n); })) || null; }
function subsOn(p, data){ const out = []; arr(p && p.subs).forEach(function(r){ if (!rowOn(r)) return; const sb = subRec(data, r.subId || r.vendorId, r.name || r.sub || r.company); if (!sb || !s(sb.id) || out.some(function(x){ return x.id === s(sb.id); })) return;
  out.push({ id: s(sb.id), name: s(sb.company || sb.name), since: C.ymd(r.addedDate || r.addedAt || r.startDate) }); }); return out; }
function siteOf(p){ let a = ''; try { a = s(require('./jobloc.js').siteOf(p)); } catch (e) {} return a || s(p && (p.address || p.jobAddress)); }
/* the project line on the forms: what a person typed for the forms, else the address (a sub never sees the customer's name) */
function projectLine(p){ const t = s(C.cfgOf(p).project), a = siteOf(p); return t ? t + (a && low(t).indexOf(low(a)) < 0 ? ', ' + a : '') : a || 'GrayCo job ' + s(p.autoPO || p.po || p.id); }
function subAddress(sub){ return s(sub.address || sub.mailingAddress || sub.addr) + (s(sub.city) && low(s(sub.address)).indexOf(low(sub.city)) < 0 ? ', ' + s(sub.city) + (s(sub.state) ? ', ' + s(sub.state) : '') + (s(sub.zip) ? ' ' + s(sub.zip) : '') : ''); }
function company(){ let a = ''; const B = require('./brand.js'); try { a = B.companyAddress(); } catch (e) {} return { legalName: B.BRAND.legalName, address: a || s(B.BRAND.address), phone: B.BRAND.phone, licenses: B.BRAND.licenses }; }

/* ── store ── */
async function doc(pid){ return obj(await D.get(PRE + s(pid))); }
async function subDoc(id){ return obj(await D.get(SPRE + s(id))); }
async function edit(pid, fn){ let out = null; await D.cas(PRE + s(pid), function(v){ v = obj(v); v.pid = s(pid); v.packets = obj(v.packets); out = fn(v); return out === undefined ? undefined : v; }); return out; }
async function editSub(id, fn){ await D.cas(SPRE + s(id), function(v){ v = obj(v); v.jobs = Array.isArray(v.jobs) ? v.jobs : []; v.acks = obj(v.acks); return fn(v) === undefined ? undefined : v; }); }
function logIt(v, what, by){ v.log = arr(v.log).concat([{ at: nowIso(), by: s(by) || 'CRM', what: clip(what, 240) }]).slice(-500); }
function blankPacket(pid, sub, week, by){ return { id: pdfId(pid, sub.id, week), pid: s(pid), subId: s(sub.id), sub: s(sub.name), week: week, status: 'open', openedAt: nowIso(), openedBy: s(by) || 'Saturday', rev: 0 }; }
/* open one week for one sub — once (idempotent) */
async function open(pid, sub, week, by){
  const w = C.weekEnd(week); let made = false;
  await edit(pid, function(v){ const k = s(sub.id) + '|' + w; if (v.packets[k]) return undefined; v.packets[k] = blankPacket(pid, sub, w, by); if (!v.first || w < v.first) v.first = w; v.subFirst = obj(v.subFirst); if (!v.subFirst[s(sub.id)] || w < v.subFirst[s(sub.id)]) v.subFirst[s(sub.id)] = w; logIt(v, 'Opened week ending ' + w + ' for ' + s(sub.name), by); made = true; return 1; });
  if (s(sub.id) !== OWN.OWN) await editSub(sub.id, function(v){ if (v.jobs.indexOf(s(pid)) > -1) return undefined; v.jobs.push(s(pid)); return 1; });
  return made;
}
function payrollNoFor(d, subId, week){ let n = 0; Object.keys(obj(d.packets)).forEach(function(k){ const p = d.packets[k]; if (p.subId !== s(subId) || p.week >= week || p.status === 'nowork') return; n = Math.max(n, Math.round(C.num((p.cur && p.cur.sheet || p.draft || {}).payrollNo) || 0) || 0); });
  return n + 1; }
function plain(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }
/* the address on the form is the CRM's Subs record: only a different one they typed is kept with the week */
function ownAddress(sheet, sub){ if (s(sheet.address) && plain(sheet.address) === plain(subAddress(sub))) sheet.address = ''; return sheet; }
function ackKey(wd, w){ return s(wd) + '|' + C.personKey(w); }
function acksFor(sd, wd){ const o = {}, pre = s(wd) + '|'; Object.keys(obj(sd.acks)).forEach(function(k){ if (k.indexOf(pre) === 0) o[k.slice(pre.length)] = true; }); return o; }
/* the same sub's other sheets of that week (overtime counts all of them) */
function othersOf(docs, pk){ const out = []; docs.forEach(function(d){ const p = obj(d.packets)[pk.subId + '|' + pk.week]; if (!p || p.pid === pk.pid) return; const sg = (p.status === 'signed' || p.status === 'ok') && p.cur && arr(p.cur.rows).length;
  if (sg) out.push({ pid: p.pid, signed: true, rows: p.cur.rows }); else if (p.draft && p.status !== 'nowork') out.push({ pid: p.pid, signed: false, rows: arr(p.draft.workers) }); }); return out; }

/* ── one packet with everything around it ── */
async function around(subId, id, data){
  const q = parseId(id); if (!q || q.subId !== s(subId)) throw Err(404, 'That payroll is not yours.');
  const sd = await subDoc(subId), pids = Array.from(new Set([q.pid].concat(sd.jobs || []))), docs = await Promise.all(pids.map(doc)), d = docs[0], pk = obj(d.packets)[q.key]; if (!pk) throw Err(404, 'That payroll is not open yet.');
  const p = arr(data.projects).find(function(x){ return s(x.id) === q.pid; }); if (!p) throw Err(404, 'That job is not active any more.');
  return { q: q, sd: sd, docs: docs, d: d, pk: pk, p: p, cfg: C.cleanCfg(C.cfgOf(p)), others: othersOf(docs, pk) };
}
function checkCtx(R, sub, sheet){ return { cfg: R.cfg, others: R.others, pid: R.q.pid, week: R.q.week, today: today(), acks: acksFor(R.sd, R.cfg.wdNo), company: s(sub.company || sub.name), address: s(sheet.address) || subAddress(sub) }; }
function outPacket(R, sub){
  const pk = R.pk, sheet = C.cleanSheet(pk.draft || (pk.cur && pk.cur.sheet) || {}); if (!sheet.payrollNo) sheet.payrollNo = String(payrollNoFor(R.d, pk.subId, pk.week));
  const last = obj(R.sd.last); if (!sheet.address) sheet.address = subAddress(sub) || s(last.address); if (!sheet.signer) sheet.signer = s(last.signer) || s(sub.contact || sub.contactName || sub.ownerName); if (!sheet.title) sheet.title = s(last.title) || 'Owner';
  return { ok: true, id: pk.id, status: pk.status, week: pk.week, days: C.weekDays(pk.week), today: today(), rev: pk.rev || 0, dev: s(pk.dev), note: pk.review && !pk.review.ok ? s(pk.review.note) : '', company: s(sub.company || sub.name), prime: PDF().LEGAL, project: projectLine(R.p), po: s(R.p.autoPO || R.p.po),
    cfg: { contractNo: R.cfg.contractNo, wdNo: R.cfg.wdNo, classes: R.cfg.classes }, sheet: sheet, others: R.others, pid: R.q.pid, acks: Object.keys(acksFor(R.sd, R.cfg.wdNo)), lastWorkers: C.carryWorkers(last.workers), last: { fringe: s(last.fringe), plan: s(last.plan) },
    uploads: arr(pk.uploads).map(function(f){ return { name: f.name }; }), signedAt: pk.cur ? s(pk.cur.at) : '', v: pk.cur ? pk.cur.v : 0, released: !!pk.released };
}
/* a full Social Security number is refused before anything is written */
function guardSsn(v){
  const bad = arr(v && v.workers).some(function(w){ return (/\d/.test(s(w.last4)) && s(w.last4).replace(/\D/g, '').length > 4) || [w.name, w.exempt, w.otherWhat, w.cls].some(C.hasSsn); }) || [v && v.plan, v && v.exceptions, v && v.remarks, v && v.signer, v && v.title].some(C.hasSsn);
  if (bad) throw Err(400, 'Only the last 4 digits of a Social Security number. The whole number was not saved.', { code: 'ssn' });
}

/* ── the PDF of a signed packet ── */
function docsOf(o){   /* o: { p, cfg, sub, sheet, rows, sig, db3: [ack], week } → the page list (rebuilt from saved numbers any time) */
  const b = { co: company(), company: o.company, address: o.address, project: projectLine(o.p), site: siteOf(o.p), week: o.week, payrollNo: s(o.sheet.payrollNo), contractNo: o.cfg.contractNo, wdNo: o.cfg.wdNo, rows: o.rows, fringe: o.sheet.fringe, plan: o.sheet.plan, exceptions: o.sheet.exceptions, remarks: o.sheet.remarks,
    waiverAmt: o.sheet.waiverAmt, owner: 'the owner of the project below', ownerName: o.sheet.signer, sig: o.sig, own: o.own === true, draft: o.draft === true };
  const L = [Object.assign({ t: 'payroll' }, b), Object.assign({ t: 'statement' }, b)]; if (!o.own) L.push(Object.assign({ t: 'waiver' }, b));
  arr(o.db3).forEach(function(k){ L.push(Object.assign({}, b, { t: 'db3', project: s(k.project) || b.project, worker: k.name, last4: k.last4, cls: k.cls, rate: C.num(k.rate), classes: k.classes || o.cfg.classes, wdNo: k.wdNo, apprentice: k.apprentice, workerSig: k.sig, repSig: k.rep, refused: k.refused })); });
  return L;
}
function fileName(p, who, week, signed){ try { return require('../../../docname-core.js').name({ job: p, type: 'certpay', sub: who, signed: signed !== false, date: week }); } catch (e) { return 'Certified Payroll - ' + who + ' - WE ' + week + '.pdf'; } }
function howSigned(ctx, at){ return 'Signed by hand on screen in the GrayCo Portal on ' + new Date(at).toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'long', timeStyle: 'short' }) + ' (Central)' + (s(ctx.ip) ? ' – IP ' + clip(ctx.ip, 45) : ''); }

/* ── the sub's side (portal-access p-db) ── */
function partnerJobs(sd, data){ return (sd.jobs || []).map(function(pid){ return arr(data.projects).find(function(p){ return s(p.id) === s(pid) && p.deleted !== true; }); }).filter(Boolean); }
async function listFor(ctx){
  const sd = await subDoc(ctx.sub.id), out = [];
  for (const p of partnerJobs(sd, ctx.data)) { const d = await doc(p.id); if (!onFor(p, d, ctx.data).on) continue;
    Object.keys(obj(d.packets)).forEach(function(k){ const x = d.packets[k]; if (x.subId !== s(ctx.sub.id)) return; out.push({ id: x.id, pid: x.pid, job: siteOf(p) || projectLine(p), po: s(p.autoPO || p.po), week: x.week, status: x.status, note: x.status === 'back' && x.review ? s(x.review.note) : '', asked: x.ask && !C.DONE[x.status] && x.status !== 'signed' ? s(x.ask.at) : '', released: !!x.released, copy: !!(x.cur && x.cur.ref), nowork: x.nowork === true }); }); }
  return out.sort(function(a, b){ return a.week < b.week ? 1 : a.week > b.week ? -1 : s(a.job).localeCompare(s(b.job)); });
}
/* the sub's own bills that wait for payroll papers (their unpaid ones on a Davis-Bacon job) */
async function holdsFor(ctx, bills){
  const pids = arr(bills).map(function(x){ return s(x.pid); }).filter(function(v, i, a){ return v && a.indexOf(v) === i; }); if (!pids.length) return [];
  const H = await holds(Object.assign({}, ctx.data, { subs: arr(ctx.data.subs).length ? ctx.data.subs : [ctx.sub] }), pids), seen = {}, out = [];
  arr(bills).forEach(function(iv){ const J = H[s(iv.pid)], me = J && J.subs[s(ctx.sub.id)]; if (!me) return; const p = arr(ctx.data.projects).find(function(x){ return s(x.id) === s(iv.pid); });
    C.billHold({ packets: me.weeks, first: me.first, date: iv.date, today: today() }).forEach(function(w){ const k = iv.pid + '|' + w.week; if (seen[k]) return; seen[k] = 1; const have = me.weeks.find(function(x){ return x.week === w.week; }); out.push({ job: siteOf(p) || projectLine(p), week: w.week, status: w.status, id: have ? have.id : '' }); }); });
  return out.sort(function(a, b){ return a.week < b.week ? -1 : 1; });
}
async function forHome(ctx, bills){ const l = await listFor(ctx); return { hold: await holdsFor(ctx, bills), open: l.filter(function(x){ return !C.DONE[x.status] && x.status !== 'signed'; }), rest: l.filter(function(x){ return C.DONE[x.status] || x.status === 'signed'; }).slice(0, 12) }; }
async function partner(ctx, b, deps){
  const op = s(b.op) || 'list', sub = ctx.sub;
  if (op === 'list') return { ok: true, list: await listFor(ctx) };
  const R = await around(sub.id, b.id, ctx.data), pk = R.pk, k = R.q.key, open_ = !/^(signed|ok)$/.test(pk.status);
  if (!onFor(R.p, R.d, ctx.data).on) throw Err(409, 'This job does not need payroll papers any more.');
  if (op === 'get') return outPacket(R, sub);
  if (op === 'file') { const ref = pk.cur && pk.cur.ref, u = ref ? (await deps.signRefs([ref]))[ref] : ''; if (!u) throw Err(404, 'That file is not available.'); return { ok: true, url: u, name: 'Certified Payroll - WE ' + pk.week + ' - SIGNED.pdf' }; }   /* not the job's name: a sub never sees the customer's */
  if (op === 'blank') {
    const base = { co: company(), company: s(sub.company || sub.name), address: subAddress(sub), project: projectLine(R.p), site: siteOf(R.p), week: pk.week, payrollNo: payrollNoFor(R.d, pk.subId, pk.week), contractNo: R.cfg.contractNo, wdNo: R.cfg.wdNo, blank: true, owner: 'the owner of the project below' };
    const f = await D.store(PDF().build({ title: 'Blank certified payroll', docs: [Object.assign({ t: 'payroll' }, base), Object.assign({ t: 'statement' }, base), Object.assign({ t: 'waiver' }, base), Object.assign({ t: 'db3', classes: R.cfg.classes }, base)] }));
    return { ok: true, url: (await deps.signRefs([f.ref]))[f.ref], name: 'Blank payroll sheets - WE ' + pk.week + '.pdf' };
  }
  if (op === 'preview') {   /* the papers as they would be signed, marked DRAFT */
    guardSsn(b.sheet); const sheet = C.cleanSheet(b.sheet || pk.draft), cx = checkCtx(R, sub, sheet), rows = C.calc(sheet, R.others, R.q.pid).rows;
    const f = await D.store(PDF().build({ title: 'Draft payroll', docs: docsOf({ p: R.p, cfg: R.cfg, company: cx.company, address: cx.address, sheet: sheet, rows: rows, sig: { name: sheet.signer, title: sheet.title, strokes: [[]] }, week: pk.week, draft: true }) }));
    return { ok: true, url: (await deps.signRefs([f.ref]))[f.ref], name: 'Draft payroll - WE ' + pk.week + '.pdf' };
  }
  if (!open_) throw Err(409, pk.status === 'ok' ? 'The office already OK’d this week.' : 'You already signed this week. Call the office to change it.', { code: 'closed' });
  if (op === 'save') {
    guardSsn(b.sheet); const sheet = ownAddress(C.cleanSheet(b.sheet), sub), out = {};
    await edit(R.q.pid, function(v){ const x = v.packets[k]; if (!x || /^(signed|ok)$/.test(x.status)) { out.closed = true; return undefined; } const mine = !!s(b.dev) && s(x.dev) === clip(b.dev, 40); if (mine && +b.at && +b.at < (x.devAt || 0)) { out.rev = x.rev || 0; return undefined; }   /* the same phone's older save that arrived late */
      if (b.force !== true && !mine && (x.rev || 0) !== (+b.rev || 0)) { out.conflict = true; out.rev = x.rev || 0; out.sheet = x.draft || null; return undefined; }
      x.draft = sheet; x.rev = (x.rev || 0) + 1; x.draftAt = nowIso(); x.dev = clip(b.dev, 40); x.devAt = +b.at || 0; if (x.status === 'open' || x.status === 'nowork') { x.status = 'draft'; delete x.nowork; } out.rev = x.rev; return 1; });
    if (out.closed) throw Err(409, 'You already signed this week.', { code: 'closed' });
    if (out.conflict) { const cs = C.cleanSheet(out.sheet || {}); if (!cs.address) cs.address = subAddress(sub); return { ok: false, conflict: true, rev: out.rev, sheet: cs, error: 'This payroll was changed on another phone.' }; }
    return { ok: true, rev: out.rev };
  }
  if (op === 'nowork') {
    /* on GrayCo's schedule that week → the office checks it; else it is done */
    const dd = C.weekDays(pk.week), sched = arr(ctx.data.schedule).some(function(x){ return s(x.pid) === R.q.pid && (s(x.subId) === s(sub.id) || (s(x.vendor) && low(x.vendor) === low(sub.company || sub.name))) && dd.indexOf(C.ymd(x.date)) > -1 && !/cancel/i.test(s(x.status)) && x.deleted !== true; });
    const cur = { v: ((pk.cur && pk.cur.v) || 0) + 1, at: nowIso(), nowork: true, rows: [], sheet: {} };
    await put(R, function(x){ archive(x); x.cur = cur; x.nowork = true; x.status = sched ? 'signed' : 'nowork'; x.review = null; });
    if (sched) await tell(R, sub, cur, 'says no work for week ending ' + C.mdy(pk.week) + ' — but they are on the schedule');
    return { ok: true, status: sched ? 'signed' : 'nowork' };
  }
  if (op === 'ack') {   /* Form DB-3: the worker signs on the phone, once per wage determination */
    guardSsn({ workers: [b.worker] }); const w = C.cleanSheet({ workers: [b.worker] }).workers[0], cl = C.required(R.cfg.classes, w && w.cls);
    if (!w || !s(w.name) || !/^\d{4}$/.test(w.last4)) throw Err(400, 'Type the worker’s full name and the last 4 digits first.'); if (!R.cfg.wdNo) throw Err(409, 'GrayCo still has to fill in the wage determination number.');
    if (!cl) throw Err(400, 'Pick the work classification first.'); if (!(C.num(w.rate) > 0)) throw Err(400, 'Type the hourly rate first.');
    const strokes = deps.cleanStrokes(b.strokes), rep = deps.cleanStrokes(b.rep), day = today(), nm = clip(b.repName, 80), rf = b.refused === true;
    if (nm.length < 3 || !inked(rep)) throw Err(400, 'The employer has to sign too.');
    if (rf ? !/^[A-Za-z\u00c0-\u024f. ]{2,20}$/.test(s(b.by)) : !inked(strokes)) throw Err(400, rf ? 'Type the initials of who told the worker.' : 'The worker has to sign on their own line.');
    if (!rf && same(strokes, rep)) throw Err(400, 'The worker’s line has the employer’s signature. The worker signs their own line.');
    if (!rf && C.personKey({ name: w.name }) !== C.personKey({ name: nm }) && Object.keys(R.sd.acks || {}).some(function(z){ const a = R.sd.acks[z]; return a.sig && C.personKey(a) !== C.personKey(w) && same(a.sig.strokes, strokes); })) throw Err(400, 'That is another worker’s signature. This worker signs their own line.');
    const ak = { name: w.name, last4: w.last4, cls: cl.name, rate: w.rate, wdNo: R.cfg.wdNo, project: projectLine(R.p), classes: R.cfg.classes, apprentice: clip(b.apprentice, 120), at: nowIso(), packet: pk.id, sig: rf ? null : { strokes: strokes, date: day }, rep: { strokes: rep, name: nm, title: clip(b.repTitle, 60), date: day }, refused: rf ? { on: day, by: clip(b.by, 20) } : null };
    await editSub(sub.id, function(v){ v.acks[ackKey(R.cfg.wdNo, w)] = ak; return 1; });
    return { ok: true, key: C.personKey(w) };
  }
  if (op === 'upload') {   /* a photo / PDF of the sheet they filled out by hand */
    const f = await deps.storeFile(b.file, b.name); let n = 0;
    await edit(R.q.pid, function(v){ const x = v.packets[k]; x.uploads = arr(x.uploads).concat([{ ref: f.ref, name: clip(f.name, 100), type: f.type, at: nowIso() }]).slice(-12); n = x.uploads.length; x.draftAt = nowIso(); if (x.status === 'open') x.status = 'draft'; return 1; });
    return { ok: true, n: n };
  }
  if (op === 'upload-clear') { await edit(R.q.pid, function(v){ const x = v.packets[k]; x.uploadsOld = arr(x.uploadsOld).concat(arr(x.uploads)); x.uploads = []; return 1; }); return { ok: true }; }
  if (op === 'upload-send') {
    if (!arr(pk.uploads).length) throw Err(400, 'Add a photo or PDF of the sheet first.'); if (today() < C.addDays(pk.week, -1)) throw Err(400, 'The week is not over yet.');
    const cur = { v: ((pk.cur && pk.cur.v) || 0) + 1, at: nowIso(), upload: arr(pk.uploads), rows: [], sheet: { payrollNo: s(C.cleanSheet(pk.draft || {}).payrollNo) || String(payrollNoFor(R.d, pk.subId, pk.week)) } };
    await put(R, function(x){ archive(x); x.cur = cur; x.uploads = []; x.status = 'signed'; x.review = null; }); await tell(R, sub, cur, 'sent a photo of their payroll for week ending ' + C.mdy(pk.week)); return { ok: true, status: 'signed' };
  }
  if (op === 'sign') {
    guardSsn(b.sheet); const sheet = C.cleanSheet(b.sheet || pk.draft), cx = checkCtx(R, sub, sheet), bad = C.check(sheet, cx), strokes = deps.cleanStrokes(b.strokes), name = clip(String(b.name || '').replace(/\s+/g, ' '), 80), title = clip(b.title, 60);
    if (bad.length) { if (bad.some(function(x){ return /^(setup|classes|needrate)$/.test(x.code); })) await askSetup(R.p, R.cfg); throw Err(400, bad[0].en, { problems: bad }); }
    if (name.length < 3 || !/\S+\s+\S+/.test(name)) throw Err(400, 'Type your full name to sign.'); if (!title) throw Err(400, 'Type your title (Owner, Manager…).');
    if (b.agree !== true || !b.esignConsent || b.esignConsent.agree !== true) throw Err(400, 'Tick the box to agree, then sign.'); if (!inked(strokes)) throw Err(400, 'Sign with your finger in the box.');
    const at = nowIso(), rows = C.calc(sheet, R.others, R.q.pid).rows, sig = { name: name, title: title, date: today(), at: at, strokes: strokes, how: howSigned(ctx, at) };
    sheet.signer = name; sheet.title = title; sheet.address = cx.address;
    const acks = obj(R.sd.acks), db3 = rows.filter(function(r){ return r.first; }).map(function(r){ return acks[ackKey(R.cfg.wdNo, r)]; }).filter(function(a){ return a && a.packet === pk.id; });
    const pdf = PDF().build({ title: 'Certified payroll – week ending ' + pk.week, docs: docsOf({ p: R.p, cfg: R.cfg, company: cx.company, address: cx.address, sheet: sheet, rows: rows, sig: sig, db3: db3, week: pk.week }) }), f = await D.store(pdf);
    const cur = { v: ((pk.cur && pk.cur.v) || 0) + 1, at: at, sheet: sheet, rows: rows, sig: Object.assign({}, sig, { ip: clip(ctx.ip, 60), ua: clip(ctx.ua, 200), esign: { agree: true, at: at, version: clip(b.esignConsent.version, 20) } }), company: cx.company, address: cx.address, cfg: { contractNo: R.cfg.contractNo, wdNo: R.cfg.wdNo, classes: R.cfg.classes }, project: projectLine(R.p), db3: db3, ref: f.ref, size: f.size, hash: f.hash, name: fileName(R.p, cx.company, pk.week) };
    await put(R, function(x){ archive(x); x.cur = cur; x.draft = sheet; x.status = 'signed'; x.review = null; delete x.nowork; });
    await editSub(sub.id, function(v){ v.last = { week: pk.week, workers: C.carryWorkers(sheet.workers), fringe: sheet.fringe, plan: sheet.plan, signer: name, title: title, address: cx.address }; return 1; });
    if (deps.event && (plain(cx.address) !== plain(subAddress(sub)) || !s(sub.contact || sub.contactName || sub.ownerName) || !s(sub.contactTitle))) { try { await deps.event('contact', { address: cx.address, contact: name, contactTitle: title, from: 'certified payroll' }); } catch (e) {} }   /* the CRM's Subs record: a blank is filled, a different address shows beside it */
    await tell(R, sub, cur, '’s payroll for week ending ' + C.mdy(pk.week) + ' is in'); return { ok: true, status: 'signed', v: cur.v };
  }
  throw Err(400, 'Bad request');
}
function inked(st){ return st.reduce(function(t, x){ return t + x.length; }, 0) >= 8; }
function same(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
function archive(x){ if (x.cur) x.archived = arr(x.archived).concat([Object.assign({}, x.cur, { archivedAt: nowIso() })]); }
async function put(R, fn){ let ok = false; await edit(R.q.pid, function(v){ const x = v.packets[R.q.key]; if (!x || /^(signed|ok)$/.test(x.status)) return undefined; fn(x); x.rev = (x.rev || 0) + 1; ok = true; return 1; }); if (!ok) throw Err(409, 'You already sent this week.', { code: 'closed' }); }
/* ONE notice to the office + admins: an ✅ Approvals card (their phone / bell rules apply); never PMs, supers or APMs (it is pay) */
function cardKey(id, v){ return 'davis:' + id + ':' + v; }
async function tell(R, sub, cur, what){
  const nm = s(sub.company || sub.name), apo = /^’/.test(what);
  try { await D.card({ key: cardKey(R.pk.id, cur.v), kind: KIND, risk: 'high', title: nm + (apo ? '' : ' ') + what, sub: s(R.p.autoPO || R.p.po) + ' ' + s(R.p.name), jobId: R.q.pid, roles: ['admin', 'office'], onApprove: 'OK’s this week’s payroll — their pay for the week is not held any more', where: 'Davis-Bacon on the job', link: '#davis=' + encodeURIComponent(R.pk.id), handler: 'davisbacon.js', meta: { packet: R.pk.id, v: cur.v } }); } catch (e) {}
}
async function askSetup(p, cfg){ try { const n = C.needs(cfg).filter(function(x){ return x !== 'who we send it to'; }); if (n.length) await D.todo('davis_setup_' + s(p.id) + '_' + crypto.createHash('md5').update(n.join('|')).digest('hex').slice(0, 6), 'Davis-Bacon setup is missing on ' + (s(p.name) || 'a job') + ': ' + clip(n.join(', '), 160), { pid: s(p.id), by: 'CRM (Davis-Bacon)', note: 'The subs can’t sign their certified payroll until it is filled in: open the job → Edit Project → Davis-Bacon.' }); } catch (e) {} }

/* ── every Saturday, 9 AM Central: this week (and any Saturday that was missed) opens for every sub on every Davis-Bacon job, once ──
   A sub's first week: the week it was first opened for them; the first time = the job's "First payroll week" (typed in Edit Project) or this
   week, never before the sub was put on the job. In the portal only: the 🏛 card on their Home. No text, no e-mail (owner). */
function firstWeek(p, d, sub, now){
  const have = s(obj(d.subFirst)[s(sub.id)]); if (have) return have;
  const w = C.weekEnd(now), typed = C.weekEnd(C.cleanCfg(C.cfgOf(p)).firstWeek), base = typed && !(d.first && !sub.since) ? typed : w, since = sub.since ? C.weekEnd(sub.since) : '';
  return since > base ? since : base;
}
async function saturday(){
  const now = A.central(new Date(D.now())), out = { jobs: 0, opened: 0, subs: 0, own: 0 }; let L = null;
  if (!(await require('./automations.js').isOn('davis_saturday'))) return Object.assign(out, { off: true });
  const data = await fullData(), we = C.weekEnd(now.ymd);
  for (const j of await dbJobs(data)) {
    out.jobs++; const d = await doc(j.p.id);
    for (const sb of subsOn(j.p, data)) { let n = 0;
      for (let w = firstWeek(j.p, d, sb, now.ymd), k = 0; w <= we && k < 26; w = C.addDays(w, 7), k++) if (!obj(d.packets)[sb.id + '|' + w] && await open(j.p.id, sb, w, 'Saturday')) { n++; out.opened++; }
      if (n) out.subs++; }
    await askSetup(j.p, C.cleanCfg(C.cfgOf(j.p)));
    /* our own people: a week somebody hourly clocked in on this job */
    try { L = L || await OWN.load(); const d2 = await doc(j.p.id); for (let w = d2.first || C.weekEnd(C.cleanCfg(C.cfgOf(j.p)).firstWeek) || we, k = 0; w <= we && k < 26; w = C.addDays(w, 7), k++) if (!obj(d2.packets)[OWN.OWN + '|' + w] && OWN.worked(L, j.p.id, w) && await open(j.p.id, ownSub(), w, 'Saturday')) { out.own++;
      await D.todo('davis_own_' + s(j.p.id) + '_' + w, 'Our own certified payroll to finish: ' + (s(j.p.name) || 'a job') + ', week ending ' + C.mdy(w), { pid: s(j.p.id), by: 'CRM (Davis-Bacon)', note: 'Open the job → Davis-Bacon payroll → our own payroll: pick each person’s classification, type the deductions from ADP; an admin signs.' }); } } catch (e) { out.ownError = clip(e && e.message, 120); }
  }
  return out;
}

/* ── no paperwork, no pay ──
   What stands in the way, per Davis-Bacon job and sub: { pid: { name, po, first, subs: { subId: { name, first, weeks: [{ id, week, status, released }] } } } }
   — names, weeks and where each stands; never a pay number. The page and the portal ask C.billHold with the bill's date: every week from the
   sub's first one up to the bill's needs an OK'd payroll ("No work" counts) or an admin's release. A finished job still holds its last bills. */
async function holds(data, only){
  const W = await world(data), now = today(), out = {}, L = arr(data.projects).filter(function(p){ return p.deleted !== true && (!only || only.indexOf(s(p.id)) > -1) && !/lead|bidding|estimat|prospect|lost|dead/i.test(s(p.status)); });
  const on = L.filter(function(p){ return onFor(p, null, data, W).on || only; });
  for (let i = 0; i < on.length; i += 8) await Promise.all(on.slice(i, i + 8).map(async function(p){
    const d = await doc(p.id); if (!onFor(p, d, data, W).on) return; const live = activeJob(p), here = live ? subsOn(p, data) : [], S = {};
    here.forEach(function(sb){ S[sb.id] = { name: sb.name, first: d.first || C.cleanCfg(C.cfgOf(p)).firstWeek ? firstWeek(p, d, sb, now) : C.weekEnd(now), weeks: [] }; });
    Object.keys(obj(d.packets)).forEach(function(k){ const x = d.packets[k]; if (x.subId === OWN.OWN) return; S[x.subId] = S[x.subId] || { name: x.sub, first: '', weeks: [] }; S[x.subId].weeks.push({ id: x.id, week: x.week, status: x.status, released: x.released || null }); });
    if (live || Object.keys(S).length) out[s(p.id)] = { name: s(p.name), po: s(p.autoPO || p.po), first: s(d.first), subs: S };
  }));
  return out;
}
/* an admin lets one week's pay go without the papers — with a reason, kept for good (packet.released + the job's log) */
async function release(pid, sub, week, why, who){
  const w = C.weekEnd(week), by = s(who.name) || low(who.email); await open(pid, sub, w, by); let out = null;
  await edit(pid, function(v){ const x = v.packets[s(sub.id) + '|' + w]; if (!x) return undefined; if (C.DONE[x.status]) { out = { ok: false, status: 409, error: 'That payroll is ' + C.statusWord(x.status) + ' — nothing to release.' }; return undefined; }
    x.released = { by: by, email: low(who.email), at: nowIso(), why: clip(why, 300) }; logIt(v, 'Pay RELEASED without the payroll papers — ' + s(x.sub) + ', week ending ' + w + ': ' + clip(why, 300), by); out = { ok: true }; return 1; });
  return out || { ok: false, status: 404, error: 'That payroll is not there.' };
}

/* ── the office side ── */
async function decide(id, yes, note, who, v){
  const q = parseId(id); if (!q) return { ok: false, status: 400, error: 'Which payroll?' }; let out = null, ver = 0;
  await edit(q.pid, function(d){ const x = d.packets[q.key]; if (!x || !(x.status === 'signed' || (!yes && C.DONE[x.status])) || (v && x.cur && x.cur.v !== v)) { out = { ok: false, status: 409, error: x ? 'That payroll is ' + C.statusWord(x.status) + ' now.' : 'That payroll is not there.' }; return undefined; }
    ver = x.cur ? x.cur.v : 0; x.review = { ok: yes, by: s(who.name) || low(who.email), at: nowIso(), note: clip(note, 400) }; x.status = yes ? (x.nowork ? 'nowork' : 'ok') : 'back'; if (!yes && x.nowork) delete x.nowork; if (yes) delete x.sent; logIt(d, x.sub + ' week ending ' + x.week + ': ' + (yes ? 'OK' : 'sent back — ' + note), x.review.by); out = { ok: true, status: x.status }; return 1; });
  if (out && out.ok) try { await D.resolve(cardKey(q.pid + '|' + q.key, ver), yes ? 'approved' : 'rejected', yes ? 'OK’d' : clip(note, 160), s(who.name) || low(who.email)); } catch (e) {}
  return out;
}
/* ✅ Approvals: approve = OK; reject = send back */
async function onInboxDecision(card, dec, who){ if (card && card.kind === 'davis_week') return WEEK().onInboxDecision(card, dec, who); const m = obj(card && card.meta); if (dec !== 'approved' && dec !== 'rejected') return { ok: true }; const why = s(card && card.why); return decide(m.packet, dec === 'approved', dec === 'approved' ? '' : why && !/^Not approved/.test(why) ? why : 'The office sent it back — call the office.', who || {}, m.v); }
function sumPacket(x){ const c = x.cur || null; return { id: x.id, pid: x.pid, subId: x.subId, sub: x.sub, week: x.week, status: x.status, nowork: x.nowork === true, at: c ? s(c.at) : '', v: c ? c.v : 0, payrollNo: c ? s((c.sheet || {}).payrollNo) : '', note: x.review && !x.review.ok ? s(x.review.note) : '', by: x.review ? s(x.review.by) : '', upload: !!(c && c.upload), released: x.released || null, sent: x.sent || null, ask: x.ask || null }; }
/* a week that is not signed yet, as it stands in the sub's portal right now: how many workers, hours, wage rate forms, photos, what is still
   missing. pm = the job's PM: no pay (rates, deductions, the waiver amount are one word) */
const PAY = /^(rate|below|needrate|ded|otherwhat|net|waiver|exempt)$/;
async function progress(p, d, data, pm){
  const out = {}, M = {}, cfg = C.cleanCfg(C.cfgOf(p)), L = Object.keys(obj(d.packets)).map(function(k){ return d.packets[k]; }).filter(function(x){ return x.subId !== OWN.OWN && /^(open|draft|back)$/.test(x.status) && (x.draft || arr(x.uploads).length); });
  const jd = function(id){ return M[id] = M[id] || (s(id) === s(p.id) ? Promise.resolve(d) : doc(id)); }, sdOf = {};
  for (const x of L) {
    const sd = await (sdOf[x.subId] = sdOf[x.subId] || subDoc(x.subId)), sub = subRec(data, x.subId, x.sub) || { id: x.subId, name: x.sub }, sheet = C.cleanSheet(x.draft || {}), others = othersOf(await Promise.all(Array.from(new Set([s(p.id)].concat(sd.jobs || []))).map(jd)), x), rows = C.calc(sheet, others, s(p.id)).rows, acks = acksFor(sd, cfg.wdNo);
    if (!sheet.payrollNo) sheet.payrollNo = String(payrollNoFor(d, x.subId, x.week));
    const first = rows.filter(function(r){ return r.first && s(r.name); }), ph = arr(x.uploads).length, bad = arr(sheet.workers).length || !ph ? C.check(sheet, { cfg: cfg, others: others, pid: s(p.id), week: x.week, today: today(), acks: acks, company: s(sub.company || sub.name), address: s(sheet.address) || subAddress(sub) }).filter(function(m){ return m.code !== 'early'; }) : [];
    let miss = bad.filter(function(m){ return !pm || !PAY.test(m.code); }).map(function(m){ return m.en; }); if (pm && miss.length < bad.length) miss.push('Pay rates or deductions.');
    miss = miss.filter(function(m, i, a){ return a.indexOf(m) === i; }); if (!miss.length) miss = [ph && !arr(sheet.workers).length ? 'The photos are not sent yet.' : 'Everything is typed. Not signed yet.'];
    out[x.id] = { at: s(x.draftAt), workers: arr(sheet.workers).filter(function(w){ return s(w.name); }).length, hours: Math.round(rows.reduce(function(t, r){ return t + (+r.hours || 0); }, 0) * 100) / 100, db3: first.filter(function(r){ return acks[C.personKey(r)]; }).length, db3Of: first.length, photos: ph, missing: miss.slice(0, 12), more: Math.max(0, miss.length - 12), address: s(sheet.address) && plain(sheet.address) !== plain(subAddress(sub)) ? s(sheet.address) : '' };
  }
  return out;
}
/* photos they added and have not sent yet (opened like the filed ones, by op 'doc') */
function pendOf(x){ return arr(x.uploads).map(function(f, i){ return { id: 'davis_up_' + i, packet: x.id, pid: x.pid, name: 'Photo ' + (i + 1) + ' (not sent yet)' + (/\.[a-z0-9]+$/i.exec(f.ref) || ['.pdf'])[0], type: f.type, real: f.ref, ref: 'sb:crm-files/' + crypto.createHash('sha256').update('davis|up|' + x.id + '|' + f.ref).digest('hex') + (/\.[a-z0-9]+$/i.exec(f.ref) || ['.pdf'])[0], at: s(f.at), week: x.week }; }); }
/* the PDFs the CRM files on the job (each version once; an older version is archived). It is pay, and every signed-in staff page has the job's
   documents list — so the record carries a stand-in address (ref); the page asks for the real file by packet (op 'doc'), office / admins only. */
function fileId(id, v, i){ return 'davis_' + crypto.createHash('md5').update(id).digest('hex').slice(0, 12) + '_v' + v + (i ? '_' + i : ''); }
function filesOf(x, p){ const out = []; const add = function(c, old){ if (!c || c.nowork) return; const b = { packet: x.id, pid: x.pid, at: s(c.at), by: x.sub + (x.subId === OWN.OWN ? '' : ' (sub portal)'), archived: old, week: x.week }, one = function(id, name, real, type, size){ out.push(Object.assign({ id: id, name: name, type: type, size: size, real: real, ref: 'sb:crm-files/' + crypto.createHash('sha256').update('davis|' + id).digest('hex') + ((/\.[a-z0-9]+$/i.exec(real) || ['.pdf'])[0]) }, b)); };
    if (c.ref) one(fileId(x.id, c.v), c.name, c.ref, 'application/pdf', c.size);
    arr(c.upload).forEach(function(f, i){ one(fileId(x.id, c.v, i + 1), fileName(p || {}, x.sub, x.week).replace(/\.pdf$/, '') + ' (' + (i + 1) + ')' + (/\.[a-z0-9]+$/i.exec(f.ref) || ['.pdf'])[0], f.ref, f.type); }); };
  arr(x.archived).forEach(function(c){ add(c, true); }); add(x.cur, false); return out; }
function safeFile(f){ const o = Object.assign({}, f); delete o.real; return o; }
async function dbJobs(data){ const W = await world(data), out = []; for (const p of arr(data.projects)) { if (p.deleted === true || !activeJob(p)) continue; const st = onFor(p, null, data, W); if (st.on) out.push({ p: p, st: st }); } return out; }
async function fullData(){ const d = await D.crm(true); let ex = {}; try { ex = await D.kv(['subs', 'vendors', 'schedule']); } catch (e) {} return Object.assign({}, d, { subs: arr(ex.subs).length ? ex.subs : d.subs, vendors: arr(ex.vendors).length ? ex.vendors : d.vendors, schedule: arr(ex.schedule).length ? ex.schedule : d.schedule }); }
/* one job for the page; pm = its PM: who, which week and how far, never a file, a pay number or an admin's reason */
async function jobOut(p, st, d, data, pm){
  const pk = Object.keys(obj(d.packets)).map(function(k){ return d.packets[k]; }), pg = await progress(p, d, data, pm), cfg = C.cleanCfg(C.cfgOf(p)), sp = function(x){ const o = Object.assign(sumPacket(x), { prog: pg[x.id] || null }), a = x.subId !== OWN.OWN && x.cur && x.cur.sheet ? s(x.cur.sheet.address) : '', cr = a && subAddress(subRec(data, x.subId, x.sub) || {}); if (a && plain(a) !== plain(cr)) o.address = { theirs: a, crm: cr }; if (!pm) return o; ['released', 'payrollNo', 'v', 'upload'].forEach(function(k){ delete o[k]; }); return o; }; if (!s(cfg.sendTo.email) && d.sendTo) cfg.sendTo = d.sendTo;
  return { pid: s(p.id), name: s(p.name), po: s(p.autoPO || p.po), why: st.why, first: s(cfg.firstWeek) || s(d.first), needs: C.needs(cfg), sends: arr(d.sends).slice(-12).map(function(z){ return { at: z.at, to: z.to, bill: z.bill, how: z.how, by: z.by, week: s(z.week), n: (z.ids || []).length, ref: pm ? '' : z.ref, name: z.name }; }).reverse(), weeks: WEEK().weeksOf(d),
    subs: subsOn(p, data), packets: pk.map(sp).sort(function(x, y){ return x.week < y.week ? 1 : -1; }), files: pm ? [] : [].concat.apply([], pk.map(function(x){ return filesOf(x, p).map(safeFile); })) };
}
/* roles: { admin, office } */
async function staff(b, who, roles){
  const op = s(b.op), me = s(who.name) || low(who.email);
  if (op === 'holds') { if (!roles.admin && !roles.office && !roles.pm) return { status: 403, out: { ok: false, error: 'Not yours to see.' } }; return { status: 200, out: { ok: true, holds: await holds(await fullData()), today: today(), canRelease: roles.admin === true } }; }   /* no pay numbers: PMs see why a check waits */
  if (op === 'send-plan' && (roles.admin || roles.office || roles.pm)) return SEND().staff(b, who, roles);
  if (/^week-(plan|ask|send)$/.test(op) || (op === 'state' && s(b.pid) && !roles.admin && !roles.office)) {   /* + the job's own PM (by role and the job's PM field): no pay */
    const data = await fullData(), p = arr(data.projects).find(function(x){ return s(x.id) === s(b.pid || (parseId(b.id) || {}).pid); }), pm = !roles.admin && !roles.office; if (pm && !(roles.pm && p && require('./jobpm.js').isJobPm(who, p, data.users))) return { status: 403, out: { ok: false, error: 'Only the office, an admin or this job’s PM.' } };
    if (!p) return { status: 404, out: { ok: false, error: 'That job is not there.' } };
    if (op !== 'state') return WEEK().staff(b, who, { admin: roles.admin, office: roles.office, pm: pm }, data, p);
    const d = await doc(p.id), st = onFor(p, d, data, await world(data)); if (!st.on) return { status: 200, out: { ok: true, on: false, why: st.why } }; const J = await jobOut(p, st, d, data, true);
    return { status: 200, out: { ok: true, on: true, pm: true, admin: false, today: today(), jobs: [J] } };
  }
  if (!roles.admin && !roles.office) return { status: 403, out: { ok: false, error: 'Only the office or an admin can see payroll papers.' } };
  if (/^(send-choice|pack|pack-sent|sent-file)$/.test(op)) return SEND().staff(b, who, roles);
  if (op === 'week-list') return WEEK().list(b, await fullData());
  if (op === 'state') {   /* one job, or every Davis-Bacon job (the office list) */
    const data = await fullData(), jobs = s(b.pid) ? arr(data.projects).filter(function(p){ return s(p.id) === s(b.pid); }).map(function(p){ return { p: p, st: null }; }) : await dbJobs(data), W = await world(data), out = [];
    for (const j of jobs) { const d = await doc(j.p.id), st = j.st || onFor(j.p, d, data, W); if (!st.on) { if (s(b.pid)) return { status: 200, out: { ok: true, on: false, why: st.why } }; continue; }
      out.push(await jobOut(j.p, st, d, data, false)); }
    return { status: 200, out: { ok: true, on: true, jobs: out, today: today(), admin: roles.admin } };
  }
  if (op === 'open') { const data = await fullData(), p = arr(data.projects).find(function(x){ return s(x.id) === s(b.pid); }), sb = p && (s(b.subId) === OWN.OWN ? ownSub() : subsOn(p, data).find(function(x){ return x.id === s(b.subId); })); if (!p || !sb || !C.ymd(b.week)) return { status: 400, out: { ok: false, error: 'Pick the sub and the week.' } };
    if (C.weekEnd(b.week) > C.weekEnd(today())) return { status: 400, out: { ok: false, error: 'That week has not started.' } }; const made = await open(p.id, sb, b.week, me); await askSetup(p, C.cleanCfg(C.cfgOf(p))); return { status: 200, out: { ok: true, made: made } }; }
  if (/^own-/.test(op)) {   /* our own payroll: the office fills it in, an admin signs */
    const o = parseId(b.id); if (!o || o.subId !== OWN.OWN) return { status: 400, out: { ok: false, error: 'Which week?' } };
    if (/^own-(sign|redo)$/.test(op) && !roles.admin) return { status: 403, out: { ok: false, error: 'An admin signs our own payroll.' } };
    try { return { status: 200, out: op === 'own-save' ? await OWN.save(o.pid, o.week, b, who).then(function(){ return OWN.get(o.pid, o.week, roles.admin); }) : op === 'own-sign' ? await OWN.sign(o.pid, o.week, b, who) : op === 'own-redo' ? await OWN.redo(o.pid, o.week, who) : await OWN.get(o.pid, o.week, roles.admin) }; }
    catch (e) { if (!e || !e.status) throw e; return { status: e.status, out: Object.assign({ ok: false, error: e.message }, e.extra || {}) }; }
  }
  const q = parseId(b.id); if (!q) return { status: 400, out: { ok: false, error: 'Which payroll?' } };
  if (op === 'release') { if (!roles.admin) return { status: 403, out: { ok: false, error: 'Only an admin can release pay without the payroll papers.' } }; const why = clip(b.why, 300); if (why.length < 3) return { status: 400, out: { ok: false, error: 'Type a short reason — it is kept.' } };
    const data = await fullData(), sb = subRec(data, q.subId), p = arr(data.projects).find(function(x){ return s(x.id) === q.pid; }); if (!p || !sb) return { status: 404, out: { ok: false, error: 'That sub or job is not there.' } };
    const r = await release(q.pid, { id: s(sb.id), name: s(sb.company || sb.name) }, q.week, why, who); return { status: r.ok ? 200 : r.status, out: r }; }
  const d = await doc(q.pid), x = obj(d.packets)[q.key]; if (!x) return { status: 404, out: { ok: false, error: 'That payroll is not there.' } };
  if (op === 'doc') { const f = filesOf(x, {}).concat(pendOf(x)).find(function(z){ return z.id === s(b.doc); }), u = f ? (await D.sign([f.real]))[f.real] : ''; return u ? { status: 200, out: { ok: true, url: u } } : { status: 404, out: { ok: false, error: 'That file is not there.' } }; }
  if (/^(open|draft|back)$/.test(x.status) && (op === 'packet' && b.draft === true || op === 'draft-pdf')) {   /* as it stands in their portal right now, not signed */
    const data = await fullData(), p = arr(data.projects).find(function(z){ return s(z.id) === q.pid; }), sub = subRec(data, x.subId, x.sub) || { name: x.sub }; if (!p) return { status: 404, out: { ok: false, error: 'That job is not there.' } };
    const sd = await subDoc(x.subId), cfg = C.cleanCfg(C.cfgOf(p)), sheet = C.cleanSheet(x.draft || {}), docs = await Promise.all(Array.from(new Set([q.pid].concat(sd.jobs || []))).map(doc)), rows = C.calc(sheet, othersOf(docs, x), q.pid).rows, adr = s(sheet.address) || subAddress(sub);
    const db3 = rows.filter(function(r){ return r.first; }).map(function(r){ return obj(sd.acks)[ackKey(cfg.wdNo, r)]; }).filter(function(a){ return a && a.packet === x.id; });
    if (op === 'draft-pdf') { const f = await D.store(PDF().build({ title: 'Draft payroll', docs: docsOf({ p: p, cfg: cfg, company: s(sub.company || sub.name), address: adr, sheet: sheet, rows: rows, sig: { name: sheet.signer, title: sheet.title, strokes: [[]] }, db3: db3, week: x.week, draft: true }) })); return { status: 200, out: { ok: true, url: (await D.sign([f.ref]))[f.ref] } }; }
    return { status: 200, out: Object.assign({ ok: true, draft: true }, sumPacket(x), { prog: (await progress(p, await doc(q.pid), data, false))[x.id] || null, rows: rows.map(function(r){ return Object.assign({}, r, { min: C.minRate(C.required(cfg.classes, r.cls), sheet.fringe) }); }), db3: db3.map(function(a){ return { name: a.name, at: a.at }; }), files: pendOf(x).map(safeFile), admin: roles.admin }) };
  }
  if (op === 'packet') { const c = x.cur || {}, sheet = c.sheet || x.draft || {}, cfg = c.cfg || {};
    return { status: 200, out: Object.assign({ ok: true }, sumPacket(x), { rows: arr(c.rows).map(function(r){ const q2 = C.required(cfg.classes, r.cls); return Object.assign({}, r, { min: C.minRate(q2, sheet.fringe) }); }), fringe: s(sheet.fringe), plan: s(sheet.plan), remarks: s(sheet.remarks), exceptions: s(sheet.exceptions), waiverAmt: C.num(sheet.waiverAmt), signer: c.sig ? c.sig.name + ', ' + c.sig.title : '', files: filesOf(x, {}).filter(function(f){ return !f.archived; }).map(safeFile), older: arr(x.archived).length, admin: roles.admin }) }; }
  if (op === 'ok' || op === 'back') { const note = clip(b.note, 400); if (op === 'back' && note.length < 3) return { status: 400, out: { ok: false, error: 'Say what to fix — the sub sees it.' } }; const r = await decide(b.id, op === 'ok', note, who, +b.v || 0); return { status: r.ok ? 200 : r.status || 409, out: r }; }
  return null;
}
module.exports = { payrollNoFor: payrollNoFor, own: OWN, PRE: PRE, SPRE: SPRE, KIND: KIND, D: D, C: C, parseId: parseId, pdfId: pdfId, world: world, onFor: onFor, subsOn: subsOn, rowOn: rowOn, dbJobs: dbJobs, fullData: fullData, doc: doc, subDoc: subDoc, edit: edit, open: open, docsOf: docsOf, projectLine: projectLine, siteOf: siteOf, company: company, fileName: fileName, askSetup: askSetup, firstWeek: firstWeek, saturday: saturday, holds: holds, holdsFor: holdsFor, release: release, inked: inked, Err: Err,
  partner: partner, forHome: forHome, staff: staff, decide: decide, onInboxDecision: onInboxDecision, obj: obj, today: today, nowIso: nowIso, logIt: logIt, subRec: subRec, _reset: function(){ WORLD = { at: 0, v: null }; } };
