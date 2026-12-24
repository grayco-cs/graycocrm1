/* ── GrayCo — 🏢 PROPERTY MANAGER mode of the customer portal (patch PROPMGR) ───────────────────────────────────────
   Owner 12/21: "For the apartment manager customer portal: create their profiles … yearly budget items … unit turn-outs …
   request work easily … a messenger board they can always comment on … all their projects on their home page … photos,
   info on jobs, invoices … easy for the property manager to request and see all their jobs in one place."

   WHO is a property manager: a signed-in customer (or a link code) whose CRM customer record is Type "Property Manager"
   (customer.type 'property_manager' — the office sets it on the customer as today), or whose e-mail is the manager of a
   🏢 maintenance portfolio (patch MAINTTAB). Only THEIR jobs (the portal's own links), never anyone else's.

   STORES (gc_kv, no new tables):
     gc_pm_profiles — one per customer id: company, name, title, phone, e-mail, how to reach them, billing contact / PO rule,
                      properties (name, addresses / buildings, units) and 📅 yearly budget items (item, when, THEIR budget
                      amount, status). They edit it any time; staff see it on the customer (👤 Customer 360 → 🏢 Property manager).
     gc_pm_board    — 💬 the message board: one thread per property + a General thread. They post (with a photo); staff reply
                      from the CRM (💬 Messages → 🏢 Property boards, or the customer's 🏢 card). Nothing is texted or e-mailed
                      to the customer — it is in their portal. Staff get the usual in-app / phone push.
   REQUESTS ("＋ Request work" / "＋ Unit turn") go through the portal's own request path (_lib/portalreq.js, patch PORTALREQ):
     a Lead Inbox lead linked to the customer + the ✅ Approvals / To-Do card for the PM and the office with the photos — the
     extras here (building / unit, what is needed, access, PO, move-out / ready-by, the turn checklist) ride along.
   NEVER in a portal answer: a sub, a cost, a price that is not on their own invoice, an internal note, a staff e-mail.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
'use strict';
const crypto = require('crypto');

const PROF_KEY = 'gc_pm_profiles', BOARD_KEY = 'gc_pm_board';
const APT = require('./aptaddr.js');   /* patch APTADDR */
const MAX_PROPS = 40, MAX_ADDR = 300, MAX_BUDGET = 200, MAX_POST = 2000, BOARD_CAP = 6000;
const NEEDS = { hvac: 'Heating & air (HVAC)', repair: 'Repair / handyman', paint: 'Painting', flooring: 'Flooring', drywall: 'Drywall', doors: 'Doors & windows', plumbing: 'Plumbing repair',
  roof: 'Roof / leak', water: 'Water damage', cleaning: 'Cleaning', makeready: 'Make-ready', other: 'Other' };
const NEED_WORK = { roof: 'roofing', water: 'restoration' };   /* every other need → commercial maintenance */
const CHECK = { paint: 'Paint', flooring: 'Flooring', cleaning: 'Cleaning', repairs: 'Repairs', appliances: 'Appliances', doors: 'Doors & locks',
  fixtures: 'Fixtures & lights', blinds: 'Blinds', drywall: 'Drywall patch', carpet: 'Carpet cleaning' };
const BSTATUS = { planned: 'Planned', requested: 'Requested', scheduled: 'Scheduled', done: 'Done' };
const CONTACT = { call: 'Call me', text: 'Text me', email: 'E-mail me', portal: 'Message me in the portal' };
const GEN = 'gen';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function line(v, n){ return clip(s(v).replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' '), n); }
function text(v, n){ return clip(s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n'), n); }
function nowIso(){ return new Date(Date.now()).toISOString(); }
function hex(n){ return crypto.randomBytes(n).toString('hex'); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function okId(v){ return /^[A-Za-z0-9_-]{1,40}$/.test(s(v)); }
function ymd(v){ const t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function streetKey(a){ try { const k = require('./custall.js').street(a); if (k) return k; } catch (e) {} return low(a).split(',')[0].replace(/[^a-z0-9]+/g, ' ').trim(); }
let CORE = null, PRL = null;
function core(){ if (!CORE) CORE = require('../portal.js')._core; return CORE; }
function PC(){ return require('./pmcare.js'); }   /* patch PMCARE: 🎨 colors & options, 🧰 maintenance contacts, 🚨 emergencies */
function CD(){ return require('./custdocs.js'); }   /* patch PMPLANS: 📋 their maintenance plan + documents */
function plansOf(data, cid, jobs, profile, rows){ const idx = propIndex(profile); return CD().listFor({ cid: cid, rows: rows, docs: data.projectDocs, jobs: jobs, propOf: function(p){ return propOfJob(profile, idx, p); } }); }
function PR(){ if (!PRL) PRL = require('./portalreq.js'); return PRL; }

/* ── is this customer a property manager ────────────────────────────────────────────────────────────────────── */
function isPmCustomer(c){ return !!c && /^(property[_ ]?manager|pm)$/i.test(s(c.type)); }
function pmFromJobs(data, jobs, portfolios){
  if (jobs.some(function(p){ return isPmCustomer(PR().custRec(data, p)); })) return true;
  return !!PR().portfolioOf(data, jobs, portfolios);
}
/* portal-access c-jobs asks this (one extra read of the portfolios) */
async function isPmJobs(data, jobs){
  if (!arr(jobs).length) return false;
  let pf = []; try { pf = arr((await core().kvRead(['gc_maint_portfolios'])).gc_maint_portfolios); } catch (e) { pf = []; }
  try { return pmFromJobs(data, jobs, pf); } catch (e) { return false; }
}

/* ── the profile ────────────────────────────────────────────────────────────────────────────────────────────── */
async function profiles(){ try { const r = await core().kvListRead(PROF_KEY); return r ? r.list : []; } catch (e) { return []; } }
function profileOf(list, cid){ return arr(list).find(function(x){ return x && s(x.cid) === s(cid) && !x.archived; }) || null; }
function money2(v){ const n = Number(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 && n < 1e8 ? Math.round(n * 100) / 100 : null; }
/* what may be saved (from the portal or the CRM): plain text, clipped, nothing else */
function clean(inp, prev){
  inp = inp && typeof inp === 'object' ? inp : {}; prev = prev || {};
  const out = { company: line(inp.company, 120), name: line(inp.name, 80), title: line(inp.title, 80), phone: line(inp.phone, 40), email: okEmail(inp.email) ? low(inp.email).slice(0, 120) : '',
    contactPref: CONTACT[s(inp.contactPref)] ? s(inp.contactPref) : 'call' };
  const b = inp.billing && typeof inp.billing === 'object' ? inp.billing : {};
  out.billing = { name: line(b.name, 80), email: okEmail(b.email) ? low(b.email).slice(0, 120) : '', phone: line(b.phone, 40), poRequired: b.poRequired === true, poNote: line(b.poNote, 200) };
  const seen = {};
  out.properties = arr(inp.properties).slice(0, MAX_PROPS).map(function(p){
    if (!p || typeof p !== 'object') return null;
    let id = okId(p.id) ? s(p.id) : 'p' + hex(4); while (seen[id]) id = 'p' + hex(4); seen[id] = 1;
    const addrs = (Array.isArray(p.addresses) ? p.addresses : s(p.addresses || p.address).split(/\n|;/)).map(function(a){ return line(a, 160); }).filter(Boolean).slice(0, MAX_ADDR);
    const units = Math.max(0, Math.min(100000, Math.round(Number(p.units) || 0)));
    const nm = line(p.name, 100) || (addrs[0] ? addrs[0].split(',')[0] : '');
    if (!nm && !addrs.length) return null;
    const o = { id: id, name: nm, addresses: addrs, units: units, unitList: line(p.unitList, 2000), notes: line(p.notes, 240) }, was = arr(prev.properties).find(function(y){ return y && s(y.id) === id; });
    if (was) ['specs', 'specsAt', 'specsBy'].forEach(function(k){ if (was[k]) o[k] = was[k]; });   /* patch PMCARE: the colors have their own save — an older page never wipes them */
    return o;
  }).filter(Boolean);
  const pids = out.properties.map(function(p){ return p.id; });
  out.budget = arr(inp.budget).slice(0, MAX_BUDGET).map(function(x){
    if (!x || typeof x !== 'object') return null;
    const item = line(x.item, 120); if (!item) return null;
    return { id: okId(x.id) ? s(x.id) : 'b' + hex(4), propId: pids.indexOf(s(x.propId)) >= 0 ? s(x.propId) : '', item: item, when: line(x.when, 30),
      amount: money2(x.amount), status: BSTATUS[s(x.status)] ? s(x.status) : 'planned', note: line(x.note, 200) };
  }).filter(Boolean);
  ['maint', 'maintAt', 'maintBy'].forEach(function(k){ if (prev[k]) out[k] = prev[k]; });   /* patch PMCARE: staff only, saved on its own */
  out.cid = s(prev.cid); out.createdAt = s(prev.createdAt) || nowIso();
  return out;
}
function seed(data, cid, jobs, portfolio){
  const c = arr(data.customers).find(function(x){ return x && s(x.id) === s(cid); }) || PR().custRec(data, jobs[0] || {}) || {};
  return { cid: s(cid), company: s(c.company || (portfolio && portfolio.name) || c.name), name: s(c.contact || (portfolio && portfolio.contact) || c.name), title: '', phone: s(c.phone), email: low(c.email),
    contactPref: 'call', billing: { name: '', email: '', phone: '', poRequired: false, poNote: '' }, properties: [], budget: [], seeded: true };
}
async function saveProfile(cid, inp, by){
  let saved = null;
  const r = await core().kvListUpdate(PROF_KEY, function(l){
    const i = l.findIndex(function(x){ return x && s(x.cid) === s(cid) && !x.archived; });
    const prev = i >= 0 ? l[i] : { cid: cid };
    const rec = clean(inp, prev); rec.cid = s(cid); rec.updatedAt = nowIso(); rec.updatedBy = clip(by, 80);
    if (i >= 0) l[i] = rec; else l.push(rec);
    saved = rec; const stamp = rec.updatedAt;
    return { list: l, check: function(l2){ return l2.some(function(x){ return x && s(x.cid) === s(cid) && x.updatedAt === stamp; }); }, result: rec };
  });
  return r && r.ok ? saved : null;
}

/* ── grouping their jobs by property ────────────────────────────────────────────────────────────────────────── */
function propIndex(profile){
  const idx = [];
  arr(profile && profile.properties).forEach(function(p){ p.addresses.forEach(function(a){ const k = streetKey(a); if (k) idx.push({ k: k, id: p.id }); }); });
  return idx;
}
function propOfJob(profile, idx, p){
  const k = streetKey(p.address || p.siteAddress || '');
  const hit = k && idx.find(function(x){ return x.k === k; }); if (hit) return hit.id;
  const rng = arr(profile && profile.properties).find(function(x){ return APT.coversAny(x, p.address || p.siteAddress); }); if (rng) return rng.id;   /* patch APTADDR: "100-140 Oak Court Dr", "Bldg 2: …" */
  const nm = low(p.name);
  const byName = arr(profile && profile.properties).find(function(x){ return low(x.name).length >= 4 && nm.indexOf(low(x.name)) >= 0; });
  return byName ? byName.id : '';
}
/* the plain words a property manager sees for where a job is (never a sales step, never money) */
function jobState(p){
  const st = low(p.status || p.stage), pct = Number(p.pct || p.progress) || 0, today = new Date(Date.now()).toISOString().slice(0, 10);
  const start = ymd(p.startDate || p.start || p.schedStart), end = ymd(p.endDate || p.end || p.finishDate);
  let label = 'Getting started';
  if (/archiv|cancel/.test(st)) label = 'Closed';
  else if (/complete|closed|done|finished|paid/.test(st) || pct >= 100) label = 'Complete';
  else if (/punch/.test(st)) label = 'Punch list';
  else if (pct > 0 || /progress|active|started|working|production/.test(st)) label = 'In progress';
  else if (start && start > today) label = 'Scheduled';
  const next = [start, end].filter(function(d){ return d && d >= today; }).sort()[0] || '';
  return { status: label, next: next, nextWhat: next ? (next === start ? 'Start' : 'Finish') : '', done: label === 'Complete' || label === 'Closed' };
}

/* patch ACCTBOARD (owner 12/23: "all of these little jobs also have a spot in their portal as completed, active … in one spot"): an account's
   small jobs with their own status: customer-safe words only (never a price, a note, the crew); a draft invoice never shows as Invoiced */
function smallJobs(data, p, clean){
  try {
    const AJ = require('./acctjob.js'), C = core(); if (!AJ.isAcct(p)) return undefined;
    const iv = C.listOf(data, ['invs', 'invoices']).filter(function(r){ return C.invOfProject(r, p) && C.isCustomerInvoice(r); });
    return AJ.custView(p, iv, {}).map(function(w){ return { id: w.id, title: clean(w.title), unit: clean(w.unit), status: w.status, state: w.state, scheduled: w.scheduled, doneAt: w.done, done: /^(done|invoiced|paid|moved)$/.test(w.state) }; });
  } catch (e) { console.error('[smalljobs]', e && e.message); return undefined; }
}

/* ── requests: what became of them (the office turns the lead into an estimate / a job) ─────────────────────── */
function progressOf(data, req, myPids){
  if (req.status === 'declined') return null;
  const lid = s(req.leadId), rid = s(req.id);
  const leads = arr(data.leads).filter(function(l){ return l && ((lid && (s(l.id) === lid || s(l.inboxId) === lid)) || (l.leadExtra && s(l.leadExtra.portalRequest) === rid)); }).map(function(l){ return s(l.id); });
  const ids = leads.concat(lid ? [lid] : []).filter(Boolean);
  if (!ids.length) return null;
  const linked = function(x){ return x && [x.leadId, x.fromLeadId, x.fromLead, x.sourceLeadId, x.inboxId].some(function(v){ return v && ids.indexOf(s(v)) >= 0; }); };
  const job = arr(data.projects).find(function(p){ return linked(p) && p.deleted !== true; });
  if (job) return { step: 'job', label: 'Job set up', jobId: myPids.indexOf(s(job.id)) >= 0 ? s(job.id) : '', job: clip(job.name, 90) };
  const est = arr(data.estimates).find(linked);
  if (est) return { step: 'estimate', label: 'Estimate being prepared' };
  return null;
}

/* ── the board ──────────────────────────────────────────────────────────────────────────────────────────────── */
async function boardAll(){ try { const r = await core().kvListRead(BOARD_KEY); return r ? r.list : []; } catch (e) { return []; } }
function threadOk(profile, propId){ return propId === GEN || arr(profile && profile.properties).some(function(p){ return p.id === propId; }); }
function threadLabel(profile, propId){ if (propId === GEN) return 'General'; const p = arr(profile && profile.properties).find(function(x){ return x.id === propId; }); return p ? p.name : 'Property'; }
async function boardOut(list, cid, propId, reader){
  const rows = arr(list).filter(function(m){ return m && s(m.cid) === s(cid) && s(m.propId) === s(propId) && !m.archived; }).slice(-300);
  const refs = []; rows.forEach(function(m){ arr(m.files).forEach(function(f){ refs.push(f.ref); }); });
  const signed = refs.length ? await PR().signRefs(refs) : {};
  return rows.map(function(m){ return { id: s(m.id), mine: m.side === reader, us: m.side === 'us', by: m.side === 'us' ? (s(m.byFirst) || 'GrayCo') + ' · GrayCo' : s(m.by), text: s(m.text), at: s(m.at),
    files: arr(m.files).map(function(f){ return { name: s(f.name), type: s(f.type), url: signed[f.ref] || '' }; }).filter(function(f){ return f.url; }) }; });
}
async function markRead(cid, propId, side){
  const now = nowIso();
  try {
    await core().kvListUpdate(BOARD_KEY, function(l){
      let n = 0; l.forEach(function(m){ if (m && s(m.cid) === s(cid) && s(m.propId) === s(propId) && m.side === side && !m.readAt) { m.readAt = now; n++; } });
      return n ? { list: l, check: function(){ return true; } } : null;
    });
  } catch (e) {}
}
async function boardAdd(msg){
  const r = await core().kvListUpdate(BOARD_KEY, function(l){ return { list: l.concat([msg]).slice(-BOARD_CAP), check: function(l2){ return l2.some(function(x){ return x && x.id === msg.id; }); } }; });
  return !!(r && r.ok);
}
/* patch PORTALREPLY: a PM's answer by text (portaltext.js) → a GrayCo post on that board; → its id or null */
async function boardAnswer(cid, propId, by, words){
  const t = text(words, MAX_POST); if (!t) return null;
  const msg = { id: 'PB-' + hex(6), cid: s(cid), propId: s(propId) || GEN, side: 'us', by: s(by), byFirst: firstName(by), text: t, files: [], at: nowIso(), via: 'text' };
  if (!(await boardAdd(msg))) return null;
  await markRead(s(cid), msg.propId, 'them'); return msg.id;
}
function firstName(n){ const w = s(n).split(/\s+/)[0] || ''; return /^[A-Za-z][A-Za-z'-]{0,20}$/.test(w) ? w : ''; }

/* ── PUBLIC (the portal: x-portal-session / x-portal-token) ─────────────────────────────────────────────────── */
function out(code, body){ return { code: code, body: body }; }
async function pmCtx(event, body){
  const C = core(), ip = C.ipOf(event);
  if (C.limited(ip)) return { err: out(429, { ok: false, error: 'Too many tries. Please call GrayCo ' + C.OFFICE_PHONE + '.' }) };
  let who = null; try { who = await PR().whoOf(event, body); } catch (e) { who = null; }
  if (!who || who.portal !== 'customer') { C.noteBad(ip); return { err: out(404, { ok: false, error: C.NOT_ACTIVE }) }; }
  const ctx = await PR().context(who);
  ctx.who = who; if (who.preview) body.preview = true;   /* patch PMPREVIEW: staff looking at their portal: nothing is saved */
  ctx.cid = ctx.jobs[0] ? PR().customerIdOf(ctx.data, ctx.jobs[0]) : '';
  return { ctx: ctx };
}
function needTypes(){ return Object.keys(NEEDS).map(function(k){ return { id: k, label: NEEDS[k] }; }); }
function checklist(){ return Object.keys(CHECK).map(function(k){ return { id: k, label: CHECK[k] }; }); }
async function home(ctx){
  const C = core(), data = ctx.data, profile = ctx.pmProfile || seed(data, ctx.cid, ctx.jobs, ctx.portfolio);
  const idx = propIndex(profile), myPids = ctx.who.pids;
  const clean = PR().cleaner(ctx, ctx.jobs);
  let shown = data; try { shown = await require('./invhold.js').forCustomer(data); } catch (e) {}   /* patch ACCTANS */
  const all = (await PR().readAll()) || [];
  const reqs = all.filter(function(r){ return PR().inScope(r, ctx.who); }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }).slice(0, 60);
  const empty = { sign: [], aq: [], gcp: {}, cos: [] };
  const rOut = reqs.map(function(r){
    const o = PR().custOut(r, empty, clean, false), pm = r.pmx || {};
    o.propId = s(pm.propId) || (r.property && /^pm:/.test(s(r.property.id)) ? s(r.property.id).slice(3) : '');
    o.unit = clean(s(pm.unit)); o.building = clean(s(pm.building)); o.turn = pm.type === 'turn'; o.readyBy = s(pm.readyBy); o.moveOut = s(pm.moveOut);
    o.need = pm.need ? (NEEDS[pm.need] || '') : ''; o.jobId = s(r.pid);
    const pg = progressOf(data, r, myPids); if (pg) { o.progress = pg.label; o.progressStep = pg.step; if (pg.jobId) o.jobId = pg.jobId; }
    o.open = r.status !== 'declined' && !(pg && pg.step === 'job');
    return o;
  });
  const jobs = ctx.jobs.map(function(p){
    const st = jobState(p), pid = s(p.id), propId = propOfJob(profile, idx, p);
    const open = rOut.filter(function(r){ return r.open && r.jobId === pid; }).length;
    let site = s(p.address); try { site = s(require('./jobloc.js').siteOf(p)) || s(p.address); } catch (e) {}   /* patch JOBLOC: the job's own site */
    return { id: pid, name: clean(clip(p.name, 120)), address: clean(clip(site, 160)), unit: clean(line(p.unit || p.unitNo, 30)), propId: propId, status: st.status, next: st.next, nextWhat: st.nextWhat, done: st.done, openReq: open, small: smallJobs(shown, p, clean) };
  });
  /* the board: how many of OUR posts they have not read, per thread */
  const care = await PC().all(); rOut.forEach(function(o){ const r = reqs.find(function(x){ return s(x.id) === o.id; }); if (r && r.pmx && r.pmx.type === 'emergency') { o.emergency = true; o.trade = s(r.pmx.trade); o.emState = PC().stateFor(care, o.id) || (r.pmx.asap ? 'alerted' : s(r.pmx.when) ? 'service' : 'urgent'); o.asap = r.pmx.asap === true; } });   /* patch PMCARE */
  let plans = []; try { plans = (await CD().signed(plansOf(data, ctx.cid, ctx.jobs, profile, await CD().all()).filter(function(x){ return x.shown; }).slice(0, 120))).filter(function(x){ return x.url; }).map(function(x){ return { id: x.id, name: clean(x.name), propId: x.propId, jobId: x.jobId, plan: x.plan, at: x.at, url: x.url }; }); } catch (e) { console.error("[custdocs]", e && e.message); plans = []; }   /* patch PMPLANS */
  const board = await boardAll(), unread = {};
  board.forEach(function(m){ if (m && s(m.cid) === s(ctx.cid) && m.side === 'us' && !m.readAt) unread[m.propId] = (unread[m.propId] || 0) + 1; });
  return out(200, { ok: true, pm: true, profile: await withSpecs(profileOut(profile, true), profile), jobs: jobs, specRows: PC().SPECS, trades: Object.keys(PC().TRADES).map(function(k){ const t = PC().TRADES[k]; return { id: k, label: t.label, es: t.es, icon: t.icon, asap: t.asap === true }; }), requests: rOut, plans: plans, unread: unread,
    reqProps: PR().properties(ctx).map(function(x){ return { id: x.id, label: clean(x.label), propId: /^pm:/.test(x.id) ? x.id.slice(3) : '' }; }),
    needs: needTypes(), checklist: checklist(), contacts: Object.keys(CONTACT).map(function(k){ return { id: k, label: CONTACT[k] }; }), budgetStatus: Object.keys(BSTATUS).map(function(k){ return { id: k, label: BSTATUS[k] }; }),
    office: C.OFFICE_PHONE });
}
/* the profile as the page / the CRM gets it (money: the budget amounts — the customer's own numbers; a staff role that sees no money gets none) */
function profileOut(p, money){
  const o = JSON.parse(JSON.stringify(p || {}));
  delete o.updatedBy; delete o.archived; ['maint', 'maintAt', 'maintBy'].forEach(function(k){ delete o[k]; });   /* patch PMCARE: who maintains it is staff only */
  arr(o.properties).forEach(function(p){ delete p.specsBy; p.specs = arr(p.specs).map(function(x){ return { id: x.id, label: x.label, value: x.value, hasPhoto: !!x.photo }; }); });
  if (!money) o.budget = arr(o.budget).map(function(b){ const x = Object.assign({}, b); delete x.amount; return x; });
  return o;
}
async function withSpecs(o, profile){ for (const p of arr(o.properties)) { const w = PC().propOf(profile, p.id); if (w && arr(w.specs).some(function(x){ return x.photo; })) p.specs = await PC().specsOut(w.specs); } return o; }   /* patch PMCARE */
async function publicAction(event, body){
  const action = s(body.action || 'home');
  const g = await pmCtx(event, body); if (g.err) return g.err;
  const ctx = g.ctx;
  if (ctx.kind !== 'pm') return out(200, { ok: true, pm: false });
  if (action === 'home') return home(ctx);
  if (action === 'board') {
    const profile = ctx.pmProfile || seed(ctx.data, ctx.cid, ctx.jobs, ctx.portfolio), propId = s(body.propId) || GEN;
    if (!threadOk(profile, propId)) return out(404, { ok: false, error: 'That board is not in your portal.' });
    const list = await boardAll();
    if (body.preview !== true) await markRead(ctx.cid, propId, 'us');
    return out(200, { ok: true, propId: propId, label: threadLabel(profile, propId), messages: await boardOut(list, ctx.cid, propId, 'them') });
  }
  if (body.preview === true) return out(403, { ok: false, error: 'Preview — only the customer can change this.' });
  if (action === 'profile-save') {
    const by = s(ctx.who.signedIn ? 'portal sign-in' : 'portal link');
    const rec = await saveProfile(ctx.cid, body.profile, by);
    if (!rec) return out(503, { ok: false, error: 'We could not save it just now — please try again.' });
    return out(200, { ok: true, profile: await withSpecs(profileOut(rec, true), rec), say: '✓ Saved' });
  }
  if (action === 'specs-save' || action === 'spec-photo') return specsAction(ctx.cid, body, ctx.who.signedIn ? 'portal sign-in' : 'portal link', action === 'spec-photo');   /* patch PMCARE */
  if (action === 'board-post') {
    const profile = ctx.pmProfile || seed(ctx.data, ctx.cid, ctx.jobs, ctx.portfolio), propId = s(body.propId) || GEN;
    if (!threadOk(profile, propId)) return out(404, { ok: false, error: 'That board is not in your portal.' });
    const t = text(body.text, MAX_POST);
    let file = null;
    if (body.file) { const st = await PR().storeFile(body.file); if (!st.file) return out(400, { ok: false, error: st.error }); file = st.file; }
    if (!t && !file) return out(400, { ok: false, error: 'Type a message or add a photo.' });
    const recent = (await boardAll()).filter(function(m){ return m && s(m.cid) === s(ctx.cid) && m.side === 'them' && Date.now() - Date.parse(m.at) < 3600e3; }).length;
    if (recent >= 60) return out(429, { ok: false, error: 'That is a lot of posts in an hour — please call GrayCo ' + core().OFFICE_PHONE + '.' });
    const by = line(body.name, 80) || s(profile.name) || s(profile.company) || 'Property manager';
    const msg = { id: 'PB-' + hex(6), cid: s(ctx.cid), propId: propId, side: 'them', by: by, text: t, files: file ? [Object.assign({ at: nowIso() }, file)] : [], at: nowIso() };
    if (!(await boardAdd(msg))) return out(503, { ok: false, error: 'We could not post it just now — please try again.' });
    await tellStaff(ctx, profile, propId, msg);
    const list = await boardAll();
    return out(200, { ok: true, messages: await boardOut(list, ctx.cid, propId, 'them') });
  }
  return out(400, { ok: false, error: 'Bad request' });
}
/* patch PMCARE: 🎨 colors & options of ONE of their properties — the manager's page and the CRM card use the same two saves */
async function specsAction(cid, body, by, photo){
  const pid = s(body.propId), prof = profileOf(await profiles(), cid); if (!PC().propOf(prof, pid)) return out(404, { ok: false, error: 'Add the property first.' });
  if (photo) { const r = await PC().saveSpecPhoto(cid, pid, s(body.id), body.label, body.file, by); return r.error ? out(400, { ok: false, error: r.error }) : out(200, { ok: true, specs: await PC().specsOut(r.specs) }); }
  const l = await PC().saveSpecs(cid, pid, body.specs, by); return l ? out(200, { ok: true, specs: await PC().specsOut(l) }) : out(503, { ok: false, error: 'We could not save it just now — please try again.' });
}
/* staff hear about a post the usual way: a phone push to the account's PM and the office (best effort; nothing to the customer) */
async function tellStaff(ctx, profile, propId, msg){
  try {
    const C = core(), p = ctx.jobs[0], pm = p ? C.pmOf(ctx.data, p) : null;
    /* patch PORTALREPLY: the account's PM gets it on his phone; his answer by text goes on this board */
    let told = null; if (p) { try { told = await require('./portalsaid.js').said(p, '🏢 ' + threadLabel(profile, propId) + ' board: ' + (msg.text || '📷 Photo'), { id: msg.id, board: { cid: s(ctx.cid), propId: propId }, customer: clip(profile.company || msg.by, 40) }); } catch (e) {} }
    const to = [told && told.pmTold ? '' : pm && pm.email].concat(C.officeEmails(ctx.data)).filter(okEmail).filter(function(v, i, a){ return a.indexOf(v) === i; });
    if (to.length) await C.pushTo(to, { title: '🏢 ' + clip(profile.company || msg.by, 50) + ' — ' + threadLabel(profile, propId) + ' board', body: clip(msg.text || '📷 Photo', 120), tag: 'pmb-' + s(ctx.cid) });
  } catch (e) {}
}

/* ── what a work request / unit turn adds to the portal request (portalreq.js requestProject asks this) ─────── */
function reqExtras(inp, ctx, prop){
  inp = inp && typeof inp === 'object' ? inp : {};
  if (inp.type === 'emergency') return emExtras(inp, prop);   /* patch PMCARE */
  const type = inp.type === 'turn' ? 'turn' : 'work';
  const x = { type: type, propId: prop && /^pm:/.test(s(prop.id)) ? s(prop.id).slice(3) : '', building: line(inp.building, 120), unit: line(inp.unit, 80),
    need: type === 'work' && NEEDS[s(inp.need)] ? s(inp.need) : '', access: line(inp.access, 200), po: line(inp.po, 40) };
  if (type === 'turn') { x.moveOut = ymd(inp.moveOut); x.readyBy = ymd(inp.readyBy); x.checklist = arr(inp.checklist).map(s).filter(function(k, i, a){ return CHECK[k] && a.indexOf(k) === i; }); }
  const where = [APT.bldgText(x.building), APT.unitText(x.unit)].filter(Boolean).join(', ');
  const lines = [];
  if (type === 'turn') {
    lines.push('UNIT TURN' + (x.unit ? ' — ' + APT.unitText(x.unit) : '') + '.');
    if (x.moveOut) lines.push('Move-out: ' + x.moveOut); if (x.readyBy) lines.push('Ready by: ' + x.readyBy);
    if (x.checklist.length) lines.push('Checklist: ' + x.checklist.map(function(k){ return CHECK[k]; }).join(', '));
  } else if (x.need) lines.push('Needed: ' + NEEDS[x.need]);
  if (x.access) lines.push('Access / best time: ' + x.access);
  if (x.po) lines.push('PO #: ' + x.po);
  return { pmx: x, where: where, workType: type === 'turn' ? 'commaint' : (NEED_WORK[x.need] || 'commaint'), addText: lines.join('\n'),
    tags: ['Property manager'].concat(prop && prop.label ? [clip(prop.label, 60)] : []).concat(x.unit ? [APT.unitText(x.unit)] : []).concat(type === 'turn' ? ['Unit turn'] : []) };
}

/* patch PMCARE: the manager's 🚨 button */
function emExtras(inp, prop){
  const T = PC().TRADES, tr = T[s(inp.trade)] ? s(inp.trade) : 'other';
  const x = { type: 'emergency', trade: tr, propId: prop && /^pm:/.test(s(prop.id)) ? s(prop.id).slice(3) : '', building: line(inp.building, 120), unit: line(inp.unit, 80), need: '', access: line(inp.access, 200), po: '', asap: PC().asapOf(tr, inp.text), when: PC().whenOf(inp.when), phone: line(inp.phone, 40) };
  const where = [APT.bldgText(x.building), APT.unitText(x.unit)].filter(Boolean).join(', ');
  return { pmx: x, where: where, workType: T[tr].work, addText: [(x.asap ? 'EMERGENCY: ' : 'SERVICE CALL (' + PC().WHEN[x.when].t.toLowerCase() + '): ') + T[tr].label, x.phone ? 'Call back: ' + x.phone : '', x.access ? 'Access: ' + x.access : ''].filter(Boolean).join('\n'),
    tags: ['Property manager', (x.asap ? '🚨 ' : '🔧 ') + T[tr].label].concat(prop && prop.label ? [clip(prop.label, 60)] : []).concat(x.unit ? [APT.unitText(x.unit)] : []) };
}

/* ── STAFF (the CRM) ────────────────────────────────────────────────────────────────────────────────────────── */
function roleOf(data, who){ const u = arr(data.users).find(function(x){ return low(x.email) === low(who.email); }); return s(u && (u.role || u.profile)) || s(who.role); }
function seesMoney(data, who){ try { if (require('./staff-role.js').isAdmin(who)) return true; } catch (e) {} return !/super|crew|field|labor|tech|helper|marketing/i.test(roleOf(data, who)); }
function custJobs(data, cid){
  const del = {}; arr(data.gc_deleted_projects).forEach(function(x){ del[s(x)] = 1; });
  return arr(data.projects).filter(function(p){ return p && !del[s(p.id)] && p.deleted !== true && PR().customerIdOf(data, p) === s(cid); });
}
async function maintNames(prof){
  const m = (prof && prof.maint) || {}; if (!Object.keys(m).length) return {};
  const o = await PC().options(), nm = {}; o.subs.forEach(function(x){ nm['sub:' + x.id] = x.name; }); o.staff.forEach(function(x){ nm['staff:' + x.id] = x.name + ' (our tech)'; });
  const out2 = {}; Object.keys(m).forEach(function(k){ Object.keys(m[k] || {}).forEach(function(t){ const v = m[k][t], id = v.kind + ':' + v.id; out2[id] = nm[id] || '⚠ no longer on file'; }); }); return out2;
}
function staffReq(r){
  const pm = r.pmx || {};
  return { id: s(r.id), at: s(r.createdAt), kind: r.kind, turn: pm.type === 'turn', em: pm.type === 'emergency', asap: pm.asap === true, when: pm.type === 'emergency' ? PC().WHEN[PC().whenOf(pm.when)].t : '', trade: s(pm.trade), title: clip(s(r.text).split('\n')[0], 120), text: s(r.text), where: s(r.where), urgency: s(r.urgency), status: s(r.status),
    property: s(r.property && r.property.label), propId: s(pm.propId), unit: s(pm.unit), building: s(pm.building), need: pm.need ? NEEDS[pm.need] || '' : '', access: s(pm.access), po: s(pm.po),
    moveOut: s(pm.moveOut), readyBy: s(pm.readyBy), checklist: arr(pm.checklist).map(function(k){ return CHECK[k] || k; }), files: arr(r.files).length, leadId: s(r.leadId), by: s(r.by) };
}
async function staffAction(body, who){
  const C = core(), action = s(body.action), data = await C.crmData(true), money = seesMoney(data, who), me = s(who.name) || s(who.email);
  if (action === 'staff-list') {   /* 🏢 Property boards in 💬 Messages: every property manager with a board, unread first */
    const profs = await profiles(), board = await boardAll(), map = {};
    board.forEach(function(m){ if (!m || m.archived) return; const k = s(m.cid) + '|' + s(m.propId); const t = map[k] = map[k] || { cid: s(m.cid), propId: s(m.propId), unread: 0, last: '', lastText: '' };
      if (m.side === 'them' && !m.readAt) t.unread++; if (s(m.at) > t.last) { t.last = s(m.at); t.lastText = clip(m.text || '📷 Photo', 90); } });
    const threads = Object.keys(map).map(function(k){ const t = map[k], pr = profileOf(profs, t.cid) || {}; const c = arr(data.customers).find(function(x){ return x && s(x.id) === t.cid; }) || {};
      return Object.assign(t, { company: s(pr.company || c.company || c.name) || 'Property manager', label: threadLabel(pr, t.propId) }); })
      .sort(function(a, b){ return (b.unread - a.unread) || b.last.localeCompare(a.last); }).slice(0, 60);
    return out(200, { ok: true, threads: threads });
  }
  const cid = s(body.cid); if (!/^[A-Za-z0-9_.:@-]{1,120}$/.test(cid)) return out(400, { ok: false, error: 'Which customer?' });
  const profs = await profiles(), prof = profileOf(profs, cid);
  const c = arr(data.customers).find(function(x){ return x && s(x.id) === cid; }) || null;
  if (action === 'staff-pm') {
    const jobs = custJobs(data, cid), pids = jobs.map(function(p){ return s(p.id); });
    const all = (await PR().readAll()) || [];
    const reqs = all.filter(function(r){ return r && !r.deleted && r.portal !== 'gc' && (s(r.cid) === cid || pids.indexOf(s(r.fromPid)) >= 0 || pids.indexOf(s(r.pid)) >= 0); })
      .sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }).slice(0, 80).map(staffReq);
    const profile = prof || seed(data, cid, jobs, null), idx = propIndex(profile), board = await boardAll(), unread = {};
    board.forEach(function(m){ if (m && s(m.cid) === cid && m.side === 'them' && !m.readAt) unread[m.propId] = (unread[m.propId] || 0) + 1; });
    const care = (await PC().all()).filter(function(x){ return x && s(x.cid) === cid; }).slice(-20).reverse().map(PC().staffRow), may = PC().maySet(who, roleOf(data, who));   /* patch PMCARE */
    let plans = []; try { plans = (await CD().signed(plansOf(data, cid, jobs, profile, await CD().all()).slice(0, 200))).map(function(x){ return { id: x.id, name: x.name, propId: x.propId, plan: x.plan, at: x.at, by: x.by, url: x.url, shown: x.shown, jobName: x.jobName || '' }; }); } catch (e) { console.error("[custdocs]", e && e.message); plans = []; }   /* patch PMPLANS */
    return out(200, { ok: true, plans: plans, pm: isPmCustomer(c) || !!prof, money: money, care: care, maint: (prof && prof.maint) || {}, maintNames: await maintNames(prof), mayMaint: may, specRows: PC().SPECS, trades: Object.keys(PC().TRADES).map(function(k){ return { id: k, label: PC().TRADES[k].label, icon: PC().TRADES[k].icon }; }), profile: await withSpecs(profileOut(profile, money), profile), requests: reqs, unread: unread,
      jobs: jobs.map(function(p){ const st = jobState(p); return { id: s(p.id), name: s(p.name), address: s(p.address), status: st.status, next: st.next, propId: propOfJob(profile, idx, p), po: s(p.autoPO) }; }),
      needs: needTypes(), checklist: checklist(), budgetStatus: Object.keys(BSTATUS).map(function(k){ return { id: k, label: BSTATUS[k] }; }) });
  }
  /* patch PMPLANS: 📋 a plan / document on the customer (or one of their properties) — the office, a PM or an admin; never deleted */
  if (action === 'staff-docs-add' || action === 'staff-doc-set') {
    if (!PC().maySet(who, roleOf(data, who))) return out(403, { ok: false, error: 'The office, a PM or an admin adds documents here.' });
    if (action === 'staff-doc-set') { const ok = await CD().set(cid, s(body.id), { portal: body.portal, archived: body.archived }, me); return ok ? out(200, { ok: true }) : out(404, { ok: false, error: 'That document is not here any more. Tap ↻.' }); }
    if (!c) return out(404, { ok: false, error: 'That customer is not on file.' });
    const r = await CD().add(arr(body.files).map(function(f){ return Object.assign({}, f, { cid: cid }); }), me); return r.error ? out(400, { ok: false, error: r.error }) : out(200, Object.assign({ ok: true }, r));
  }
  if (action === 'staff-specs-save' || action === 'staff-spec-photo') return specsAction(cid, body, me, action === 'staff-spec-photo');   /* patch PMCARE */
  if (action === 'staff-maint-options' || action === 'staff-maint-save') {
    if (!PC().maySet(who, roleOf(data, who))) return out(403, { ok: false, error: 'The office, a PM or an admin sets the maintenance contacts.' });
    if (action === 'staff-maint-options') return out(200, Object.assign({ ok: true }, await PC().options()));
    const r = await PC().saveMaint(cid, s(body.propId) || '*', body.picks, me, seed(data, cid, custJobs(data, cid), null));
    return r.error ? out(400, { ok: false, error: r.error }) : out(200, { ok: true });
  }
  if (action === 'staff-profile-save') {
    let inp = body.profile;
    if (!money && prof) inp = Object.assign({}, inp, { budget: arr(inp && inp.budget).map(function(b){ const old = arr(prof.budget).find(function(x){ return x.id === s(b && b.id); }); return Object.assign({}, b, { amount: old ? old.amount : null }); }) });   /* no money: amounts kept as they were */
    const rec = await saveProfile(cid, inp, me);
    return rec ? out(200, { ok: true, profile: profileOut(rec, money) }) : out(503, { ok: false, error: 'Could not save — try again.' });
  }
  if (action === 'staff-board' || action === 'staff-board-reply') {
    const propId = s(body.propId) || GEN, profile = prof || seed(data, cid, custJobs(data, cid), null);
    if (!threadOk(profile, propId)) return out(404, { ok: false, error: 'That board is not on file.' });
    if (action === 'staff-board-reply') {
      const t = text(body.text, MAX_POST); if (!t) return out(400, { ok: false, error: 'Type the reply.' });
      const msg = { id: 'PB-' + hex(6), cid: cid, propId: propId, side: 'us', by: me, byFirst: firstName(me), text: t, files: [], at: nowIso() };
      if (!(await boardAdd(msg))) return out(503, { ok: false, error: 'Could not post — try again.' });
      try { await require('./portaltext.js').answered('pmb:' + s(cid) + ':' + propId, 'answered on the board'); } catch (e) {}   /* patch PORTALREPLY */
    }
    await markRead(cid, propId, 'them');
    return out(200, { ok: true, label: threadLabel(profile, propId), company: s(profile.company), messages: await boardOut(await boardAll(), cid, propId, 'us') });
  }
  return out(400, { ok: false, error: 'Bad request' });
}

module.exports = { boardAnswer, PROF_KEY, BOARD_KEY, NEEDS, CHECK, BSTATUS, GEN, isPmCustomer, pmFromJobs, isPmJobs, profiles, profileOf, clean, seed, saveProfile, jobState, propOfJob, propIndex, reqExtras, publicAction, staffAction, progressOf };
