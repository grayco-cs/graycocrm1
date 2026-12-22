/* ============================================================================
   GrayCo — "CAN'T MISS A LEAD" LADDER + 🙋 UNCLAIMED LEADS (patch LEADQUEUE, owner 12/16).   netlify/functions/_lib/leadqueue.js

   Owner (12/16): "i need to watch all my leads … i cant miss assigning leads, if i miss it assign to office to then assign, we cant miss
   leads, once we start getting alot of leads and admin or office dont assign they will be up for grabs for any pm apm or estimator to
   take, so unassigned leads stay in que for anyone, tell the pms there is a lead unclaimed if you are interested and show the lead"
   + "as soon as admin gets we have a new lead text they will send it to pm or qualify it themselves by calling after 2 hours yes send
   back to office to send lead out".

   THE LADDER for every new, unassigned Lead Inbox lead (a customer lead or a prime bid; not a sub / supplier looking for work), counted
   in BUSINESS HOURS (7 AM – 6 PM Central, Monday – Friday):
     a. new → the admins see it at once (the existing lead texts / bells; nothing new here).
     b. still unassigned after cfg.officeH business hours (default 2) → a 🔔 to every OFFICE-role person + ONE office To-Do
        "📋 Lead not assigned yet — please assign: …" (the office may assign any lead — LEADORIGIN).
     c. still unassigned after cfg.queueH more business hours (default 4) → into "🙋 Unclaimed leads": every PM, APM and estimator
        ROLE person gets a 🔔 "A lead is unclaimed — take it if you're interested" with the lead (name, area, job type, source).
        The first one to press "🙋 Take this lead" gets it (one compare-and-set on the Lead Inbox — never two people). It stays a
        GrayCo lead (LEADORIGIN), never the taker's own. An admin / the office can still assign it at any time; that ends it.
     d. an unclaimed lead stays in the queue until someone takes or assigns it — never dropped or archived by this.
   STOPS: anyone assigned (CRM or Lead Inbox), the lead closed, or an ADMIN working it: an admin logged a call / text / note on the
   lead (📞 Log a call / note, the Call / Text buttons) or pressed "🙋 I'm qualifying this" → the lead is assigned to that admin.
   A Google LSA lead nobody marked 👍 / 👎 yet goes to the office (b) but waits for the mark before the queue (c) (LEADMAKE).
   Bells only — never a text, so no quiet-hours question; internal only, so data-entry mode (pause.js) does not hold it (GOLIVESCOPE:
   staff / internal automations run). ⚡ "Lead ladder: office, then 🙋 Unclaimed leads" (lead_queue, default ON) turns it off.
   The times: gc_kv "gc_lead_queue_cfg" { officeH, queueH } — admins change them in ⚙ Admin → ⚡ Automations.
   Runs in the 10-minute bid-alerts sweep (bid-inbox releaseHolds) — no browser timer. Gated by ROLE, never by a person's name.
   Leads that came in more than 7 days before the first sweep that sees them are never announced (no backlog burst).

   PMTEXTONLY (owner 12/18: "If there is a lead that goes unassigned for 48 hours then it becomes a lead in the CRM for anyone to
   pickup as unclaimed lead"): step c now opens at 48 HOURS after the lead came in (clock hours, OPEN_H), not cfg.queueH business
   hours. A COMMERCIAL lead goes to the Lead Estimator instead when that role is filled (the 48-hour rule, _lib/roleassign.js, runs
   first in the same sweep); a RESIDENTIAL lead always opens here (owner 12/19: "Residential jobs go to unassigned where anyone can
   get it"). Before that only the admins and the office see unassigned leads in 🙋 Unclaimed (view: pending rows)
   and only they assign. The opening is a 🔔 "🙋 New unclaimed lead open to everyone" — never a text. A PM's / APM's / estimator's
   claim is "took it himself" (pmAssign role 'self'), logged; the lead's notices are his from then on.

   QUALIFY ANSWERS (owner 12/16: "lead qualifying text doesn't show reply to pm it puts it under notes … don't send a text to a pm or
   admin with their lead qualifying reply"): isQualifyReply() — a customer's reply within 72 h of the lead's qualify text, before any
   staff member texted them, and not an emergency, is saved on the lead only (📝 Notes & activity, "Qualifying answer"); no staff
   text, push, e-mail, To-Do or bell for it (missed-call.js inboundSms).
   ========================================================================== */
'use strict';
const H = 3600e3, DAY = 864e5, BIZ_START = 7, BIZ_END = 18;
const DEF = { officeH: 2, queueH: 4 };
const OPEN_H = 48;   /* PMTEXTONLY: 🙋 Unclaimed opens to every PM / APM / estimator 48 h after the lead came in */
const CFG_KEY = 'gc_lead_queue_cfg', INBOX = 'gc_lead_inbox', AUTO_KEY = 'lead_queue', MAX_DAYS = 7, QUAL_MS = 72 * H;
const TAKE_HOW = '🙋 Took it from Unclaimed leads', WORK_HOW = '🙋 Qualifying it (admin)';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function iso(t){ return new Date(t).toISOString(); }
function LH(){ return require('./lead-hold.js'); }
function LW(){ return require('./lead-watch.js'); }
function PR(){ return require('./pickroles.js'); }

/* ── business hours ── */
function dayStart(t){ const w = LH().ct(t); return { y: w.y, mo: w.mo, d: w.d, dow: w.dow }; }
function nextDay(w){ const d = new Date(Date.UTC(w.y, w.mo - 1, w.d + 1)); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: (w.dow + 1) % 7 }; }
function win(w){ return [LH().ctMs(w.y, w.mo, w.d, BIZ_START, 0), LH().ctMs(w.y, w.mo, w.d, BIZ_END, 0)]; }
/* business ms between a and b */
function bizMs(a, b){
  if (!(isFinite(a) && isFinite(b)) || b <= a) return 0;
  let w = dayStart(a), n = 0, tot = 0;
  while (n++ < 800) {
    const [o, c] = win(w);
    if (o >= b) break;
    if (w.dow >= 1 && w.dow <= 5) tot += Math.max(0, Math.min(c, b) - Math.max(o, a));
    w = nextDay(w);
  }
  return tot;
}
/* the moment `hours` business hours after a */
function addBiz(a, hours){
  let left = hours * H, w = dayStart(a), n = 0;
  while (n++ < 800) {
    const [o, c] = win(w);
    if (w.dow >= 1 && w.dow <= 5) { const st = Math.max(o, a); if (c > st) { if (c - st >= left) return st + left; left -= c - st; } }
    w = nextDay(w);
  }
  return NaN;
}
function num(v, d, lo, hi){ const n = parseFloat(v); return isFinite(n) && n >= lo && n <= hi ? Math.round(n * 4) / 4 : d; }
function cleanCfg(v){ v = obj(v); return { officeH: num(v.officeH, DEF.officeH, 0.25, 24), queueH: num(v.queueH, DEF.queueH, 0.25, 40), by: s(v.by), at: s(v.at) }; }

/* ── people, by ROLE ── */
function staffRowOf(pp, e){ return arr(pp && pp.staff).find(r => low(r.email) === e) || null; }
function personOf(pp, email){ const e = low(email); const u = arr(pp && pp.users).find(x => low(x.email) === e) || null, r = staffRowOf(pp, e); if (!u && !r) return null; return PR().person(u, r); }
function active(u){ return !!u && u.active !== false && u.departed !== true && u.deleted !== true && !/^(inactive|deactivated|disabled|former|terminated)$/i.test(s(u.status)); }
function isAdminP(pp, u){ const r = staffRowOf(pp, low(u.email)); return /^(admin|owner)$/i.test(s(r && r.role)) || /^(admin|owner|administrator)$/i.test(s(u.role)) || low(u.payType) === 'owner' || u.admin === true || u.isAdmin === true; }
function adminsOf(pp){ return arr(pp && pp.users).filter(u => active(u) && /@/.test(s(u.email)) && isAdminP(pp, u)).map(u => ({ name: s(u.name) || low(u.email), email: low(u.email) })); }
function officeOf(pp){
  const out = [];
  arr(pp && pp.users).forEach(u => { const e = low(u.email); if (!active(u) || !/@/.test(e) || isAdminP(pp, u)) return; const r = staffRowOf(pp, e);
    if (/office|reception|admin\s*assist/i.test([u.role, u.title, u.profile, r && r.role].map(s).join(' ')) && out.indexOf(e) < 0) out.push(e); });
  arr(pp && pp.staff).forEach(r => { const e = low(r.email); if (e && r.active !== false && /^office/i.test(s(r.role)) && out.indexOf(e) < 0) out.push(e); });
  return out;
}
/* the queue's people: PM, APM or estimator ROLE (never the office; admins assign anyway) → 'pm' | 'estimator' | '' */
function takeKind(p){ if (!p || p.active === false) return ''; const k = PR().kinds(p); if (k.office || k.owner) return ''; return k.pm || k.apm ? 'pm' : k.est ? 'estimator' : ''; }
/* PMOWNWORK (owner 12/22: "PMs get leads only from admin or office"): a PM / APM neither sees nor takes an unclaimed lead — the office / an admin
   gives it to him (takeKind still lists him as someone it can be given to). Estimators as before. */
function selfTake(p){ const k = takeKind(p); return k === 'pm' ? '' : k; }
function audienceOf(pp){ return arr(pp && pp.users).filter(u => active(u) && /@/.test(s(u.email))).filter(u => selfTake(personOf(pp, u.email))).map(u => low(u.email)).filter((e, i, l) => l.indexOf(e) === i); }

/* ── the lead ── */
function leadIdOf(it){ return s(it.leadId) || ('LEADIN-' + s(it.id).replace(/^LI-/, '')); }
function crmIndex(crm){ const by = {}; arr(crm).forEach(l => { if (s(l.inboxId)) by[s(l.inboxId)] = l; }); return by; }
function merged(it){ return Object.assign({}, obj(it.leadExtra), it); }
function openLead(it, c){
  if (!it || !it.id || it.stub || it.mergedInto) return false;
  const l = merged(it), W = LW();
  if (W.assignee(it) || W.closed(l)) return false;
  /* patch NOAUTO2: no lead is the lead estimator's by the clock any more — an old stored autoEst hold waits in the queue like the rest */
  const k = W.kindOf(l); if (!(k === 'bid' || W.isCustomer(l))) return false;
  if (c && (W.assignee(c) || W.closed(Object.assign({}, obj(c.leadExtra), c)) || c.deleted || c._deleted)) return false;
  return true;
}
function summary(it){
  const l = merged(it), c = obj(it.contact), ex = obj(it.leadExtra);
  const area = [s(it.city || ex.city), s(it.state || ex.state)].filter(Boolean).join(', ') || s(it.zip || ex.zip) || (/,\s*([^,\d][^,]*?)\s*,\s*[A-Z]{2}\b/.exec(s(it.address)) || [])[1] || '';
  const job = s(ex.service || it.service || ex.lsaJob || it.jobType) || (LW().isBid(l) ? 'Bid' : s(it.type)) || '';
  return { id: s(it.id), leadId: leadIdOf(it), name: clip(s(c.name || it.name) || s(it.title) || 'New lead', 60), area: clip(area, 40), job: clip(job.replace(/[_-]+/g, ' '), 40),
    source: clip(s(it.source) || 'Lead Inbox', 40), at: s(it.createdAt || it.receivedAt || ex.receivedAt), queuedAt: s(obj(it.lq).queuedAt), kind: LW().isBid(l) ? 'bid' : 'customer' };
}
function line(sm){ return [sm.name, sm.area, sm.job, sm.source].filter(Boolean).join(' · '); }

/* an admin is working the lead: a call / text / note logged by an admin on the CRM lead, or "🙋 I'm qualifying this" */
function workingBy(it, c, admins){
  const born = LW().bornAt(merged(it)); const A = arr(admins), hit = by => { const b = low(by); return b ? A.find(a => low(a.name) === b || a.email === b) || null : null; };
  if (c && c.lqWorking && hit(c.lqWorking.email || c.lqWorking.name)) return hit(c.lqWorking.email || c.lqWorking.name);
  const acts = arr(c && c.activity).filter(a => /call|text|sms|note|contact|email|e-mail/i.test(s(a.type)) && (!isFinite(born) || Date.parse(a.at) >= born - 60e3)).sort((a, b) => s(a.at).localeCompare(s(b.at)));
  for (const a of acts) { const w = hit(a.by || a.savedBy); if (w) return w; }
  if (c && s(c.contactedBy)) { const w = hit(c.contactedBy); if (w) return w; }
  return null;
}
/* what the sweep does now → { work:[{it, who}], office:[it], queue:[it], close:[it] } */
function plan(items, crm, now, cfg, admins){
  cfg = cleanCfg(cfg); const idx = crmIndex(crm), out = { work: [], office: [], queue: [], close: [] };
  arr(items).forEach(it => {
    const c = idx[s(it.id)], lq = obj(it.lq), open = openLead(it, c);
    if (!open) { if ((lq.officeAt || lq.queuedAt) && !lq.doneAt) out.close.push(it); return; }
    const born = LW().bornAt(merged(it)); if (!isFinite(born)) return;
    const fresh = now - born <= MAX_DAYS * DAY, b = bizMs(born, now);
    if (!fresh && !lq.officeAt && !lq.queuedAt) return;   /* leads from before the ladder (or older than a week) are left as they are */
    const w = workingBy(it, c, admins); if (w) { out.work.push({ it, who: w }); return; }
    if (now - born >= OPEN_H * H && !lq.queuedAt && (fresh || lq.officeAt) && !LW().lsaUnmarked(merged(it))) { if (!lq.officeAt) out.office.push(it); out.queue.push(it); }   /* PMTEXTONLY: 48 h (was cfg.officeH + cfg.queueH business hours) */
    else if (b >= cfg.officeH * H && !lq.officeAt && fresh) out.office.push(it);
  });
  return out;
}
/* stage words for a lead (the page / tests) */
function stageOf(it, now, cfg){ cfg = cleanCfg(cfg); const born = LW().bornAt(merged(it)); if (!isFinite(born)) return 'new'; const b = bizMs(born, now); return now - born >= OPEN_H * H ? 'queue' : b >= cfg.officeH * H ? 'office' : 'new'; }   /* PMTEXTONLY: the queue at 48 h */
function dueTimes(it, cfg){ cfg = cleanCfg(cfg); const born = LW().bornAt(merged(it)); return { office: addBiz(born, cfg.officeH), queue: born + OPEN_H * H }; }

/* the fields that give item x to `who` ({ name, email }) — the CRM copies them onto its lead (LEADHOLD fromItem: hold 'auto') */
function asgFields(x, who, field, how, now){
  const at = iso(now), o = { assignedBy: how + ' — ' + s(who.name), assignedAt: at, leadOrigin: 'grayco' };
  o[field] = s(who.name); o[field + 'Email'] = low(who.email);
  o.hold = Object.assign({}, obj(x.hold), { state: 'auto', name: s(who.name), email: low(who.email), field, label: how, k: 'leadqueue', until: at, at: s(obj(x.hold).at) || at, doneAt: at, doneBy: low(who.email) });
  const note = '🙋 ' + how + ' → ' + s(who.name) + ' (' + at.slice(0, 16).replace('T', ' ') + ' UTC) — a GrayCo lead';
  o.notes = Array.isArray(x.notes) ? x.notes.concat([note]).slice(-120) : (s(x.notes) ? s(x.notes) + '\n' : '') + note;
  if (s(x.status) === 'new') o.status = 'imported';
  o.lq = Object.assign({}, obj(x.lq), { doneAt: at, how, by: low(who.email) });
  return o;
}
function fieldFor(it, kind){ return LW().isBid(merged(it)) || kind === 'estimator' ? 'estimator' : 'pm'; }
/* the claim inside one compare-and-set: list = the Lead Inbox → { ok, item } | { ok:false, taken, error } (pure, mutates list) */
function claimIn(list, id, who, kind, now, crm){
  const x = arr(list).find(y => s(y.id) === s(id) || leadIdOf(y) === s(id)); if (!x) return { ok: false, error: 'That lead is not in the Lead Inbox any more.' };
  const c = crmIndex(crm)[s(x.id)], have = LW().assignee(x) || (c && LW().assignee(c));
  if (have) return { ok: false, taken: s(have), error: 'Already taken — ' + s(have) + ' has it.' };
  if (!obj(x.lq).queuedAt) return { ok: false, error: 'That lead is not in 🙋 Unclaimed leads.' };
  if (!openLead(x, c)) return { ok: false, error: 'That lead is closed.' };
  if (kind === 'estimator' && !LW().isBid(merged(x))) return { ok: false, error: 'Estimator only does commercial — a PM or an admin takes this residential lead.' };   /* patch NOAUTO2: the Estimator role is commercial only (an admin may still give it: giveIn) */
  Object.assign(x, asgFields(x, who, fieldFor(x, kind), TAKE_HOW, now)); x.rev = (x.rev || 1) + 1; x.updatedAt = iso(now);
  x.pmAssign = { email: low(who.email), name: s(who.name), by: s(who.name), byEmail: low(who.email), role: 'self', at: iso(now) };   /* PMTEXTONLY: "took it himself" — his (pmlsa.verdict), no text */
  return { ok: true, item: JSON.parse(JSON.stringify(x)) };
}
/* an admin gives it to someone / works it himself (the lead page's 👤 Send to a PM / 🙋 I'm qualifying this) */
function giveIn(list, id, who, kind, how, now, crm){
  const x = arr(list).find(y => s(y.id) === s(id) || leadIdOf(y) === s(id)); if (!x) return { ok: false, error: 'That lead is not in the Lead Inbox.' };
  const c = crmIndex(crm)[s(x.id)];
  if (LW().assignee(x) && low(x.pmEmail || x.estimatorEmail) === low(who.email)) return { ok: true, same: true, item: JSON.parse(JSON.stringify(x)) };
  Object.assign(x, asgFields(x, who, fieldFor(x, kind), how, now)); if (c) x.lq.crm = s(c.id);
  x.adminHandoff = { by: s(how), to: s(who.name), at: iso(now) }; x.rev = (x.rev || 1) + 1; x.updatedAt = iso(now);
  return { ok: true, item: JSON.parse(JSON.stringify(x)) };
}
/* PMTEXTONLY: unassigned open leads not in the queue yet (admins / office only) — when they open to everyone */
function pendingOf(items, crm, now){ const idx = crmIndex(crm), t = typeof now === 'number' ? now : Date.now();
  return arr(items).filter(it => { const b = LW().bornAt(merged(it)); return isFinite(b) && t - b <= MAX_DAYS * DAY && !obj(it.lq).queuedAt && openLead(it, idx[s(it.id)]); })
    .map(it => Object.assign(summary(it), { pending: true, opensAt: iso(LW().bornAt(merged(it)) + OPEN_H * H) })); }
function queueOf(items, crm){ const idx = crmIndex(crm); return arr(items).filter(it => obj(it.lq).queuedAt && !obj(it.lq).doneAt && openLead(it, idx[s(it.id)])).map(summary).sort((a, b) => s(a.queuedAt).localeCompare(s(b.queuedAt))); }

/* ── qualify answers ── */
function isQualifyReply(lc, o){
  o = o || {}; lc = obj(lc); if (!s(lc.leadId)) return false;
  if (!/^(asked|yes|web|night)$/.test(s(lc.stage))) return false;
  const at = Date.parse(s(lc.at)), now = typeof o.now === 'number' ? o.now : Date.now();
  if (!isFinite(at) || now - at > QUAL_MS || now < at - 60e3) return false;
  if (o.urgent) return false;   /* an emergency still goes the emergency way */
  const lo = obj(o.lastOut), lt = Date.parse(s(lo.at || o.lastOut));
  if (isFinite(lt) && lt > at && !/automatic|auto/i.test(s(lo.who || lo.email))) return false;   /* a person texted them since: a conversation */
  return true;
}

/* ── I/O (deps injected: { kvGet, kvCas, now, crmLeads, people, bell, officeTodo, tasksDone, isOn }) ── */
async function cfgOf(deps){ let v = null; try { v = await (deps.cfgGet || deps.kvGet)(CFG_KEY); } catch (e) { v = null; } return cleanCfg(v); }   /* the times live in gc_kv (cfgGet) */
async function officeStep(deps, items, pp, cfg){
  cfg = cleanCfg(cfg);
  const office = officeOf(pp), out = [];
  for (const it of items) {
    const sm = summary(it), link = '#leads&lead=' + encodeURIComponent(sm.leadId);
    let b = null, t = null;
    try { b = await deps.bell(office, { kind: 'n_lead', key: 'lq:office:' + sm.leadId, title: '📋 Lead not assigned yet — please assign: ' + sm.name, body: line(sm), link }); } catch (e) {}
    try { t = await deps.officeTodo('LQOFF_' + sm.id, '📋 Lead not assigned yet — please assign: ' + sm.name, line(sm) + ' — nobody has it after ' + cfg.officeH + ' business hours. Open it and assign it (you can give any lead to anyone).', { office: true, kind: 'lead_unassigned', prio: 'high', leadId: sm.leadId, link }); } catch (e) {}
    out.push({ id: sm.id, office: office.length, bell: !!(b && b.added && b.added.length), todo: !!t });
  }
  return out;
}
async function queueStep(deps, items, pp){
  const aud = audienceOf(pp), out = [];
  for (const it of items) {
    const sm = summary(it);
    let b = null; try { b = await deps.bell(aud, { kind: 'n_lead', key: 'lq:queue:' + sm.leadId, title: '🙋 New unclaimed lead open to everyone: ' + sm.name,   /* PMTEXTONLY (owner 12/18): 48 h, the Lead Estimator role empty — a 🔔 only */ body: line(sm) + ' — 🙋 Take this lead', link: '#lq=' + encodeURIComponent(sm.leadId) }); } catch (e) {}
    out.push({ id: sm.id, people: aud.length, bell: !!(b && b.added && b.added.length) });
  }
  return out;
}
async function sweep(deps){
  if (deps.isOn && !(await deps.isOn(AUTO_KEY))) return { off: true };
  const cfg = await cfgOf(deps), now = deps.now(), crm = arr(deps.crmLeads);
  const items = arr(await deps.kvGet(INBOX)); let pp = {}; try { pp = await deps.people(); } catch (e) { pp = {}; }
  const admins = adminsOf(pp), p = plan(items, crm, now, cfg, admins);
  if (!p.work.length && !p.office.length && !p.queue.length && !p.close.length) return { work: 0, office: 0, queue: 0, close: 0 };
  const want = { work: {}, office: {}, queue: {}, close: {} };
  p.work.forEach(w => { want.work[w.it.id] = w.who; }); p.office.forEach(it => { want.office[it.id] = 1; }); p.queue.forEach(it => { want.queue[it.id] = 1; }); p.close.forEach(it => { want.close[it.id] = 1; });
  const done = { work: [], office: [], queue: [], close: [] };
  await deps.kvCas(INBOX, v => {
    const list = arr(v), idx = crmIndex(crm), at = iso(now); Object.keys(done).forEach(k => { done[k].length = 0; });
    list.forEach(x => {
      const id = s(x.id), c = idx[id], open = openLead(x, c), lq = obj(x.lq);
      if (want.close[id] && !open && !lq.doneAt) { x.lq = Object.assign({}, lq, { doneAt: at, how: 'assigned / closed' }); done.close.push(JSON.parse(JSON.stringify(x))); return; }
      if (!open) return;   /* recomputed on every retry: a person who took it meanwhile wins */
      if (want.work[id]) { const w = want.work[id]; Object.assign(x, asgFields(x, w, fieldFor(x, ''), WORK_HOW, now)); x.rev = (x.rev || 1) + 1; x.updatedAt = at; done.work.push(JSON.parse(JSON.stringify(x))); return; }
      let ch = false;
      if (want.office[id] && !lq.officeAt) { x.lq = Object.assign({}, obj(x.lq), { officeAt: at }); done.office.push(JSON.parse(JSON.stringify(x))); ch = true; }
      if (want.queue[id] && !lq.queuedAt) { x.lq = Object.assign({}, obj(x.lq), { queuedAt: at }); done.queue.push(JSON.parse(JSON.stringify(x))); ch = true; }
      if (ch) x.updatedAt = at;
    });
    return done.work.length + done.office.length + done.queue.length + done.close.length ? list : undefined;
  });
  const res = { work: done.work.map(x => ({ id: x.id, to: s(x.pm || x.estimator) })), office: [], queue: [], close: done.close.length };
  if (done.office.length) res.office = await officeStep(deps, done.office, pp, cfg);
  if (done.queue.length) res.queue = await queueStep(deps, done.queue, pp);
  const fin = done.work.concat(done.close).map(x => 'LQOFF_' + s(x.id));
  if (fin.length && deps.tasksDone) { try { await deps.tasksDone(fin, 'lead assigned'); } catch (e) {} }
  return res;
}
async function take(deps, id, email){
  let pp = {}; try { pp = await deps.people(); } catch (e) { pp = {}; }
  const p = personOf(pp, email), kind = selfTake(p);
  if (!kind) return { ok: false, code: 403, error: 'Leads come from the office or an admin.' };
  const who = { name: s(p.name) || low(email), email: low(email) };
  let r = { ok: false, error: 'Could not save — try again.' };
  await deps.kvCas(INBOX, v => { const list = arr(v); r = claimIn(list, id, who, kind, deps.now(), deps.crmLeads); return r.ok ? list : undefined; });
  if (r.ok && deps.tasksDone) { try { await deps.tasksDone(['LQOFF_' + s(r.item.id)], 'taken by ' + who.name); } catch (e) {} }
  return r.ok ? { ok: true, lead: summary(r.item), to: who.name, field: r.item.estimator ? 'estimator' : 'pm' } : Object.assign({ code: r.taken ? 409 : 400 }, r);
}
async function give(deps, id, actorEmail, to, how){
  let pp = {}; try { pp = await deps.people(); } catch (e) { pp = {}; }
  const me = arr(pp.users).find(u => low(u.email) === low(actorEmail)) || { email: actorEmail };
  if (!isAdminP(pp, me)) return { ok: false, code: 403, error: 'Only an admin sends a lead from here.' };
  const who = to && /@/.test(s(to.email)) ? { name: s(to.name) || low(to.email), email: low(to.email) } : { name: s(me.name) || low(actorEmail), email: low(actorEmail) };
  const p = personOf(pp, who.email), kind = takeKind(p) || 'pm';
  let r = { ok: false, error: 'Could not save — try again.' };
  await deps.kvCas(INBOX, v => { const list = arr(v); r = giveIn(list, id, who, kind, how || (to ? '👤 Sent by an admin' : WORK_HOW), deps.now(), deps.crmLeads);
    if (r.ok && !r.same) { const x = list.find(y => s(y.id) === s(r.item.id)); if (x) { x.pmAssign = { email: who.email, name: who.name, by: s(me.name) || low(actorEmail), byEmail: low(actorEmail), role: 'admin', at: iso(deps.now()) }; r.item.pmAssign = x.pmAssign; } }   /* PMTEXTONLY: who gave it (pmlsa.verdict) */
    return r.ok && !r.same ? list : undefined; });
  if (r.ok && deps.tasksDone) { try { await deps.tasksDone(['LQOFF_' + s(r.item.id)], 'assigned'); } catch (e) {} }
  return r.ok ? { ok: true, lead: summary(r.item), to: who.name } : Object.assign({ code: 400 }, r);
}
/* patch PMJAN ASGRACE: two people assign the same CRM lead at the same moment (an admin → PM Four, the office → PM Five) — the first one
   wins, in one compare-and-set on gc_kv "gc_lead_assign" ({ leadId: { to, by, at } }); the second gets "Already sent to <PM>" and its
   screen writes that attempt on the lead's trail. A claim only guards a short window (RACE_MS): an older one never blocks a later
   reassignment (the lead's own pm field is the truth; this row only orders near-simultaneous presses). from = who the person saw. */
const ASG_KEY = 'gc_lead_assign', RACE_MS = 120e3;
function assignIn(map, id, to, from, who, now){
  map = obj(map); const cur = obj(map[s(id)]), t = Date.parse(s(cur.at));
  if (s(cur.to) && isFinite(t) && now - t < RACE_MS && low(cur.to) !== low(to) && low(cur.to) !== low(from)) return { ok: false, code: 409, taken: s(cur.to), by: s(cur.by), at: s(cur.at), error: 'Already sent to ' + s(cur.to) + (s(cur.by) ? ' (by ' + s(cur.by) + ')' : '') + '.' };
  map[s(id)] = { to: s(to), by: s(who.name) || low(who.email), at: iso(now) };
  const cut = now - 30 * DAY; Object.keys(map).forEach(k => { const a = Date.parse(s(obj(map[k]).at)); if (!isFinite(a) || a < cut) delete map[k]; });
  return { ok: true, to: s(to), map };
}
async function assign(deps, id, who, to, from){
  if (!who || !(who.admin || who.office)) return { ok: false, code: 403, error: 'Only the office or an admin assigns leads to anyone.' };
  if (!s(id) || !s(to)) return { ok: false, code: 400, error: 'Which lead, and to whom?' };
  let r = { ok: false, error: 'Could not save — try again.' };
  await deps.kvCas(ASG_KEY, v => { const m = obj(v); r = assignIn(m, id, s(to).slice(0, 80), s(from).slice(0, 80), who, deps.now()); return r.ok ? r.map : undefined; });
  if (r.map) delete r.map;
  return r;
}
/* an admin's "Office to assign": the office step now */
async function toOffice(deps, id, actorEmail){
  let pp = {}; try { pp = await deps.people(); } catch (e) { pp = {}; }
  const me = arr(pp.users).find(u => low(u.email) === low(actorEmail)) || { email: actorEmail };
  if (!isAdminP(pp, me)) return { ok: false, code: 403, error: 'Only an admin sends a lead to the office from here.' };
  let hit = null;
  await deps.kvCas(INBOX, v => { const list = arr(v); hit = list.find(y => s(y.id) === s(id) || leadIdOf(y) === s(id)) || null; if (!hit) return undefined; hit.lq = Object.assign({}, obj(hit.lq), { officeAt: obj(hit.lq).officeAt || iso(deps.now()), officeBy: low(actorEmail) }); hit = JSON.parse(JSON.stringify(hit)); return list; });
  if (!hit) return { ok: false, code: 404, error: 'That lead is not in the Lead Inbox.' };
  const r = await officeStep(deps, [hit], pp, await cfgOf(deps));
  return { ok: true, office: r[0] };
}
async function view(deps, email){
  let pp = {}; try { pp = await deps.people(); } catch (e) { pp = {}; }
  const p = personOf(pp, email), me = arr(pp.users).find(u => low(u.email) === low(email)) || { email };
  const items = arr(await deps.kvGet(INBOX));
  const adm = isAdminP(pp, me), off = !adm && officeOf(pp).some(o => low(o.email || o) === low(email));
  /* PMTEXTONLY: before 48 h an unassigned lead is the admins' / office's only — they also see the ones not open yet (pending, opensAt) */
  const pend = adm || off ? pendingOf(items, deps.crmLeads, deps.now()) : [];
  return { ok: true, items: adm || off || selfTake(p) ? queueOf(items, deps.crmLeads).concat(pend) : [], canTake: !!selfTake(p), admin: adm, office: off, cfg: await cfgOf(deps),
    takers: arr(pp.users).filter(u => active(u) && /@/.test(s(u.email)) && takeKind(personOf(pp, u.email))).map(u => ({ name: s(u.name) || low(u.email), email: low(u.email), kind: takeKind(personOf(pp, u.email)) })) };
}

module.exports = { DEF, CFG_KEY, AUTO_KEY, INBOX, MAX_DAYS, QUAL_MS, TAKE_HOW, WORK_HOW, bizMs, addBiz, cleanCfg, adminsOf, officeOf, audienceOf, takeKind, selfTake, personOf,
  openLead, summary, line, workingBy, plan, pendingOf, OPEN_H, stageOf, dueTimes, asgFields, claimIn, giveIn, queueOf, isQualifyReply, sweep, take, give, toOffice, view, cfgOf, leadIdOf, ASG_KEY, assignIn, assign };
