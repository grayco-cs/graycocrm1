'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
/* GrayCo — patch PORTALJOB: 👤 What the customer sees, for ALL of a customer's jobs (the customer's pick) — read by the CRM's editor
   (✏️ Edit portal and the job's 🏠 Customer portal sheet). The job-only picks live on the project (project.portalOverrides, saved by the
   CRM like any other person's edit); the rule is netlify/functions/_lib/portalcfg.js.
   POST { action: 'get', projectId }                     → { customer, ckey, picks: { key: { m, src } }, auto, cust, job, log, canAll }
   POST { action: 'set', projectId, key, value }          → the customer's pick (value 'on' | 'off' | 'auto' = no pick), all their jobs
   Staff only (the CRM sign-in). Who: admins, the office, and the job's own PM / APM; only admins and the office change ALL of a
   customer's jobs (by role, from the data — never a name). Nothing here is ever sent to a customer or a sub.
   patch PORTALDEF (owner 12/9) — ⚙ Admin → 🌐 Portal defaults (who sees what, per kind of person; gc_kv "gc_portal_defaults", /portaldef-core.js):
   POST { action: 'pd-get', projectId? }                 → { table, grid, kinds, items, canEdit, log, job?: { status, cells } } (any signed-in staff)
   POST { action: 'pd-set', kind, item, value }           → one cell ('see' | 'hide'); OWNERS only (the admin rule: an owner counts);
                                                            🔒 Never rows are refused for everyone; every change is kept in the row's log */
const PC = require('./_lib/portalcfg.js');
const PS = require('./_lib/portalshow.js');
function core(){ return require('./portal.js')._core; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function reply(code, headers, o){ return { statusCode: code, headers: headers, body: JSON.stringify(o) }; }
const PM_RX = /project manager|^pm$|^apm$|assistant\s*(pm|project)/i;

/* who may do what on this job: { see, all } */
async function rights(who, data, p){
  const C = core();
  let office = false; try { office = await require('./_lib/office-access.js').officeOrAdmin(who, { users: data.users }); } catch (e) { office = false; }
  if (who.admin || office) return { see: true, all: true };
  const u = arr(data.users).find(function(x){ return x && x.active !== false && low(x.email) === low(who.email); });
  if (u && require('./_lib/jobpm.js').insRole(who, data.users)) return { see: require('./_lib/jobpm.js').insOwnJob(who, data, p), all: false };   /* patch INSDOORS: the Insurance PM, his own jobs only */
  if (!u || !(PM_RX.test(s(u.role)) || PM_RX.test(s(u.profile)))) return { see: false, all: false };
  const mine = [p.pm, p.apm, p.assistantPm].map(low).filter(Boolean);
  return { see: mine.indexOf(low(u.name)) >= 0 || mine.indexOf(low(u.email)) >= 0, all: false };
}
/* patch PORTALDEF: ⚙ Admin → 🌐 Portal defaults */
function PDL(){ return require('./_lib/portaldef.js'); }
function pdOut(t, canEdit){
  const PD = PDL().PD;
  return { ok: true, table: { cells: t.cells, by: t.by, at: t.at }, grid: PD.grid(t), kinds: PD.KINDS, items: PD.ITEMS, canEdit: !!canEdit,
    log: t.log.slice(-60).reverse().map(function(x){ return { at: s(x.at), by: s(x.by), kind: s(x.kind), item: s(x.item), from: s(x.from), to: s(x.to) }; }) };
}
async function pdAction(C, who, body, headers){
  const SR = require('./_lib/staff-role.js'), owner = SR.isAdmin(who);
  if (s(body.action) === 'pd-set') {
    if (!owner) return reply(403, headers, { ok: false, error: 'Only an Owner changes the portal defaults. The office can look.' });
    const kd = s(body.kind), it = s(body.item), v = low(body.value), PD = PDL().PD;
    if (PD.LOCKED[it]) return reply(403, headers, { ok: false, locked: true, error: '🔒 ' + PD.item(it).t + ' is never shown on any portal — it cannot be turned on.' });
    if (PD.KIND_KEYS.indexOf(kd) < 0 || PD.EDIT.indexOf(it) < 0 || ['see', 'hide'].indexOf(v) < 0) return reply(400, headers, { ok: false, error: 'Bad setting' });
    try { const out = await PDL().save(kd, it, v, who.name || who.email); return reply(200, headers, Object.assign(pdOut(PD.norm(out.table), true), { unchanged: !!out.unchanged })); }
    catch (e) { return reply(502, headers, { ok: false, error: /busy/.test(String(e && e.message)) ? 'Someone else is changing the defaults — try again.' : 'Not saved. Try again.' }); }
  }
  const t = await PDL().load(true), out = pdOut(t, owner);
  const pid = s(body.projectId);
  if (pid && /^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) {
    try { const data = await C.crmData(false), p = C.findProject(data, pid);
      if (p) { const b = PDL().baseOf(C, data, p); out.job = { status: PDL().PD.jobStatus(t, p), cells: PDL().PD.jobCells(p), base: b.kind }; } } catch (e) {}
  }
  return reply(200, headers, out);
}
function lean(c){ return c ? { show: PS.norm(c.show), by: s(c.by), at: s(c.at) } : { show: {}, by: '', at: '' }; }

exports.handler = async function(event){
  event = event || {};
  const C = core();
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, headers, { ok: false, error: 'Method not allowed' });
  if (String(event.body || '').length > 4000) return reply(413, headers, { ok: false, error: 'Too big' });
  let body = {}; try { body = JSON.parse(event.body || '{}') || {}; } catch (e) { return reply(400, headers, { ok: false, error: 'Bad request' }); }
  const action = s(body.action), pid = s(body.projectId);
  if (['get', 'set', 'pd-get', 'pd-set'].indexOf(action) < 0) return reply(400, headers, { ok: false, error: 'Unknown action' });
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return reply(who.statusCode || 401, headers, { ok: false, error: who.error || 'Sign in to the GrayCo CRM first.' });
  if (action === 'pd-get' || action === 'pd-set') return pdAction(C, who, body, headers);   /* patch PORTALDEF */
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return reply(400, headers, { ok: false, error: 'Open a job first.' });
  let data;
  try { data = await C.crmData(true); } catch (e) { return reply(502, headers, { ok: false, error: 'Could not read the CRM. Try again.' }); }
  const p = C.findProject(data, pid);
  if (!p) return reply(404, headers, { ok: false, error: 'That job is not in the CRM.' });
  if (!(await require('./_lib/doorguard.js').mayOf(who, data)).price && !(await C.isOffice(who))) return reply(403, headers, { ok: false, error: require('./_lib/nomoney.js').REFUSE });   /* patch PMPOSTALL */
  const R = await rights(who, data, p);
  if (!R.see) return reply(403, headers, { ok: false, error: 'Only an admin, the office or the job’s PM changes what the customer sees.' });
  const ckey = PC.custKey(data, p), cname = PC.custName(data, p);
  if (action === 'set') {
    const k = s(body.key), v = low(body.value);
    if (PC.KEYS.indexOf(k) < 0 || ['on', 'off', 'auto'].indexOf(v) < 0) return reply(400, headers, { ok: false, error: 'Bad setting' });
    if (!R.all) return reply(403, headers, { ok: false, error: 'Only an admin or the office changes all of a customer’s jobs — use “Only this job”.' });
    if (!ckey) return reply(409, headers, { ok: false, error: 'This job has no customer name — use “Only this job”.' });
    try { const out = await PC.saveCustPick(ckey, cname, k, v, who.name || who.email); return reply(200, headers, { ok: true, cust: lean(out.customer), unchanged: !!out.unchanged }); }
    catch (e) { return reply(502, headers, { ok: false, error: /busy/.test(String(e && e.message)) ? 'Someone else is changing this customer — try again.' : 'Not saved. Try again.' }); }
  }
  let store = null; try { store = await PC.load(true); } catch (e) { store = null; }
  const cust = PC.custOf(store, ckey), L = PC.layer(p, cust);
  let auto = {}, kind = {};
  try {
    const a = await C.portalShowFor(data, Object.assign({}, p, { portalShow: {}, portalOverrides: null, _pcfgAuto: true }));
    PC.KEYS.forEach(function(k){ auto[k] = a[k] === true; }); kind = { commercial: !!a.commercial, gc: !!a.gc, plansOn: !!a.plansOn };
  } catch (e) { auto = null; }
  /* 📎 We need from you: Automatic = shown once something was asked (the customer's card hides itself while empty) */
  const has = PC.contentOf(data, p);
  try { has.needs = (await require('./_lib/care11.js').needsFor(pid, false)).length > 0; if (auto) auto.needs = has.needs; } catch (e) {}
  const jobsOfCust = arr(data.projects).filter(function(x){ return x && x.deleted !== true && PC.custKey(data, x) === ckey; }).length;
  return reply(200, headers, { ok: true, ckey: ckey ? ckey.slice(0, 2) + '…' : '', customer: cname, jobs: jobsOfCust, picks: L, auto: auto, has: has, kind: kind, cust: lean(cust),
    log: PC.custLog(store, ckey, 30).map(function(x){ return { at: s(x.at), by: s(x.by), key: s(x.key), from: s(x.from), to: s(x.to), what: s(x.what) }; }), canAll: R.all && !!ckey });
};
exports._pcfg = { rights: rights };
