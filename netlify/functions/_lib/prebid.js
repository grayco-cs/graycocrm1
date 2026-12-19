/* ============================================================================
   GrayCo — MANDATORY PRE-BID MEETING ALERTS (patch PREBID).   netlify/functions/_lib/prebid.js

   Owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job".

   FOUND (the words: /prebid-core.js parse — plain rules, no AI): a bid e-mail / plan-room digest (bid-inbox recordsFrom), an addendum
   (bid-inbox merge: a NEW addendum's meeting replaces one the reading set, never one a person set), a plan-room project page
   (planroom.js — its pre-bid fields, unchanged), a picked-up plan file / spec / addendum PDF (planpick.js fetchOne → item), the
   bid portal job's site walk, and the lead's / item's own words (notes, scope, the e-mail snippets) when nothing is stored yet.
   Kept in the CRM's existing fields (prebid-core.js of(): preBid / preBidLocation / preBidMandatory + preBidSource / preBidFoundAt;
   the bid job's siteWalk). A person's edit on the lead (preBidBy / preBidCleared) wins over anything read later.

   ALERTS (sweep — the 10-minute bid-alerts.js run; no browser timer):
     who     the admins / owners (by role: smsalert staffList — gc_staff admin, role Admin, pay type owner, Owner 1 / 2) + the lead's /
             the job's Estimator and PM. Active GrayCo staff only — never a customer, never a sub. A lead with no estimator still
             alerts the admins (a safety alert, not an estimating invite).
     every meeting (mandatory or not): ONE 🔔 For you notice per person —
             "⚠ MANDATORY pre-bid meeting — <job> — <date time> @ <where>"   /   "🚶 Pre-bid meeting — <job> — <date time> @ <where>"
     MANDATORY only:
       · a TEXT in work hours (staffquiet.js — the person's own window; outside it nothing is sent and the next run in work hours
         sends it); ⚙ 🔔 Who gets alerts → "prebid" (route.js, group Team): "team" (default) or "In the CRM only" (no texts);
       · reminders — the WORK day before (Mon–Fri, 8:00 AM Central) and 7:00 AM Central on the meeting day: a 🔔 notice + a work-hours
         text each, once; a meeting found late gets only the step it is in (no burst); the To-Do ticked done stops them;
       · a ✅ To-Do for the estimator (no estimator → the admins), due the meeting day.
     never   the same alert twice to the same person for the same meeting (gc_kv "gc_prebid_state": <group>|<at>|<email>|<step>),
             anything for a meeting that has passed, an e-mail.
   A meeting moved to another date / time (an addendum, a person's fix) is a new meeting: it is announced again.
   Tests: tools/tests/test_PREBID_fn.mjs
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const PB = require('../../../prebid-core.js');
const KEY = 'gc_prebid_state', MSGS = 'gc_job_messages', MAX = 300;
const CLOSED = /^(won|lost|dead|closed|declined|no[- ]?bid|not bidding|archived|deleted|converted|dismissed|merged|submitted|cancell?ed)$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function bare(u){ return s(u).replace(/^https?:\/\//, ''); }
function SA(){ return require('./smsalert.js'); }
function JA(){ return require('./jobassign.js'); }
function SP(){ return require('../subportal.js')._hub; }

const _D = {
  now: () => Date.now(),
  kvCas: (k, f) => SA()._D.kvCas(k, f),
  people: () => SA()._D.people(),
  index: () => JA().index(),
  post: msg => JA()._D.post(msg),
  schedUpd: mutate => SP().schedKvUpd(mutate),   /* the CRM's schedule list (gc_kv "schedule"), the bid site's site-walk writer */
  quiet: (e, ms) => require('./staffquiet.js').isQuietFor(e, ms),
  textsOn: () => JA()._D.textsOn(),
  target: async () => { const R = require('./route.js'); return R.targetOf('prebid', await R.settings()); },
  minPrio: async () => require('./route.js').prebidMin(),   /* patch OWNERANS: pre-bid alerts only at / above this priority (default 10) */
  /* one staff text now (the caller checked work hours): the person's own cell, the alerts number, tagged 'staff', in the text log */
  text: async (email, body, link) => {
    const S = SA(); let set = {}; try { set = await S.load(); } catch (e) { set = {}; }
    const row = obj(set.people)[email]; if (row && row.on === false) return { sent: 0, why: 'their texts are switched off' };
    const ph = await S.cellOf(email); if (!ph) return { sent: 0, why: 'no cell on their CRM record' };
    let opt = {}; try { opt = await S._D.optouts(); } catch (e) { opt = {}; } if (opt[ph]) return { sent: 0, why: 'texted STOP' };
    const r = await S.staffDirect(ph, body, { email, link, ctx: { type: 'prebid' } });
    return r && r.ok && !r.held ? { sent: 1 } : { sent: 0, why: r && r.held ? 'quiet hours' : s(r && (r.why || r.error)) || 'not sent' };
  },
  keep: async () => { try { return obj((await SP().kvRead(['gc_lead_keep'])).gc_lead_keep); } catch (e) { return {}; } },   /* P10SCHED */
  tasks: async () => { try { return arr((await SP().kvRead(['gc_office_tasks'])).gc_office_tasks); } catch (e) { return []; } },
  todo: async (task) => {
    const r = await SP().kvListUpd('gc_office_tasks', l => { const i = l.findIndex(y => y && s(y.id) === task.id);
      if (i >= 0) { if (l[i].done) return null; l[i] = Object.assign({}, l[i], task, { addedAt: l[i].addedAt || task.updatedAt }); } else l.push(Object.assign({ addedAt: task.updatedAt }, task));
      return { list: l, check: ll => ll.some(y => y && s(y.id) === task.id) }; });
    return !!(r && r.ok);
  }
};

/* ── the Lead Inbox item: a meeting read from words / a file onto the item (a blank, or a value the reading set itself) ── */
function fillItem(it, m, opt){
  opt = opt || {}; if (!it || !m || !s(m.at)) return false;
  if (s(it.preBidBy) || it.preBidCleared === true) return false;   /* a person's edit wins */
  const cur = s(it.preBid), auto = s(it.preBidAuto);
  const mine = !cur || (!!opt.addendum && (!auto || auto === cur || cur !== s(m.at)));   /* an addendum moves the meeting; any other reading fills a blank */
  if (!mine) {
    /* the same day, the reading only adds what is missing: the time, the place, mandatory */
    if (cur.slice(0, 10) !== s(m.at).slice(0, 10)) return false;
    let ch = false;
    if (cur.length === 10 && s(m.at).length > 10) { it.preBid = s(m.at); it.preBidAuto = s(m.at); ch = true; }
    if (!s(it.preBidLocation) && s(m.where)) { it.preBidLocation = clip(m.where, 240); ch = true; }
    /* MANDFIX: a newer reading that clearly says mandatory / optional replaces the older one (an addendum can drop "mandatory") */
    const ms = m.mandState === 'mandatory' || m.mandState === 'optional' ? m.mandState === 'mandatory' : (m.mandatory === true ? true : null);
    if (ms !== null && (it.preBidMandatory === true) !== ms) { it.preBidMandatory = ms; ch = true; }
    if (s(m.says)) { const said = arr(it.preBidSays).filter(x => x && s(x.text) !== s(m.says)); said.push({ text: clip(m.says, 300), from: clip(opt.from || (opt.addendum ? 'Addendum' : 'Bid e-mail'), 120), at: new Date(_D.now()).toISOString() }); it.preBidSays = said.slice(-6); ch = true; }
    if (ch && !s(it.preBidSource)) it.preBidSource = clip(opt.source || m.source, 300);
    return ch;
  }
  if (cur === s(m.at) && s(it.preBidLocation) === clip(m.where, 240) && (it.preBidMandatory === true) === (m.mandatory === true)) return false;
  it.preBid = s(m.at); it.preBidAuto = s(m.at); it.preBidLocation = clip(m.where, 240); it.preBidMandatory = m.mandatory === true;
  it.preBidSource = clip(opt.source || m.source, 300); it.preBidFoundAt = new Date(_D.now()).toISOString();
  if (s(m.says)) it.preBidSays = arr(it.preBidSays).filter(x => x && s(x.text) !== s(m.says)).concat([{ text: clip(m.says, 300), from: clip(opt.from || (opt.addendum ? 'Addendum' : 'Bid e-mail'), 120), at: it.preBidFoundAt }]).slice(-6);   /* MANDFIX */
  return true;
}
/* bid-inbox merge: what a new e-mail / addendum says about the meeting → the item. → true when it changed */
function mergeItem(hit, rec, t){
  if (!hit || !rec || !s(rec.preBid)) return false;
  const said = arr(rec.preBidSays).slice(-1)[0] || {};
  const m = { at: s(rec.preBid), where: s(rec.preBidLocation), mandatory: rec.preBidMandatory === true, source: s(rec.preBidSource), mandState: s(rec.preBidMandState), says: s(said.text) };   /* + MANDFIX */
  const before = [s(hit.preBid), s(hit.preBidLocation), hit.preBidMandatory === true].join('|');
  const ch = fillItem(hit, m, { addendum: !!rec.addendum && s(hit.preBid) !== m.at, source: m.source, from: s(said.from) });
  if (ch && rec.addendum && before.split('|')[0] && before.split('|')[0] !== s(hit.preBid))
    hit.history = arr(hit.history).concat([{ at: t || new Date(_D.now()).toISOString(), type: 'prebid', text: ('🚶 Pre-bid ' + PB.fmt(before.split('|')[0]) + ' → ' + PB.fmt(hit.preBid) + ' (Addendum #' + rec.addendum + ')').slice(0, 300) }]).slice(-40);
  return ch;
}
/* the e-mail's own words → the meeting for one record (several projects in one digest: only the words around this project's name) */
function fromMail(allText, title, many, ref){
  let t = s(allText);
  if (many) { const i = low(t).indexOf(low(title).slice(0, 60)); if (!title || i < 0) return null; t = t.slice(i, i + 1600); }
  return PB.parse(t, { ref });
}

/* ── who: active GrayCo staff only ── */
function linkFor(g){ if (g.leadId) return site() + '/#leads&lead=' + encodeURIComponent(g.leadId); let o = 'https://bids.grayco-cs.com'; try { o = SP().PORTAL_ORIGIN; } catch (e) {} return o + '/?open=' + encodeURIComponent(g.jobId); }
function leadKey(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id; }
function closedRec(x){ return !x || x.deleted === true || x._deleted || x.converted || x.notBidding || x.noBid || x.archived === true || s(x.mergedInto) || [x.stage, x.status, x.bidStatus, x.inboxState].some(v => CLOSED.test(s(v))); }
function liveJob(j){ if (!j || typeof j !== 'object' || !s(j.id)) return false; if (/^(archived|deleted|closed|awarded|cancell?ed)$/i.test(s(j.status)) || s(j.archivedAt) || j.deleted === true) return false; return true; }

/* ── P10SCHED (owner 12/14): "only priority 10s should be showing on my auto schedule". The bid's priority (1–10; the lead's own
   stamp or the pages' person-set record gc_lead_keep — the newest wins, _lib/prio10.js) and whether an owner already answered the
   pre-bid (I'm going / Not going — lead.preBidGoing.answers for this meeting time, patch PREBIDGO). ── */
function prioN(v){ const n = Math.round(+v); return n >= 1 && n <= 10 ? n : 0; }
function prioOfRec(l, keep){ try { return require('./prio10.js').prioOf(l, keep || {}).v || 0; } catch (e) { return prioN(l && l.priority); } }
function answered(g){
  if (!g || !g.m) return false; const a = obj(obj(g.going).answers), at = s(g.m.at);
  return Object.keys(a).some(k => { const x = obj(a[k]); return typeof x.going === 'boolean' && (!s(x.for) || s(x.for) === at); });
}
/* the owner seat gets the auto pre-bid row only for a Priority 10 bid — or one an owner already answered (that row stays) */
function ownerSeatOk(g){ return !!g && (g.prio === 10 || answered(g)); }

/* PREBIDCAL (owner 12/17): an estimator does commercial estimates only — a residential lead's pre-bid is not put on the estimator's schedule */
function resi(l){ return /residential/i.test(s(l && l.leadKind) + ' ' + s(l && l.type) + ' ' + s(l && l.projectType)); }
/* the groups: one per bid (a CRM lead, a Lead Inbox item not in the CRM yet, a bid job — a job linked to a lead joins its lead) */
function groupsOf(src, ix){
  const W = JA().who, out = [], by = {}, haveLead = {}, haveInbox = {};
  const add = (gk, g) => { if (by[gk]) return by[gk]; by[gk] = g; out.push(g); return g; };
  arr(src.leads).forEach(l => { if (l && l.id) { haveLead[s(l.id)] = 1; if (l.inboxId) haveInbox[s(l.inboxId)] = 1; } });
  arr(src.leads).forEach(l => { if (!l || !s(l.id) || closedRec(l)) return;
    add('lead:' + s(l.id), { gk: 'lead:' + s(l.id), leadId: s(l.id), title: s(l.name || l.title), m: PB.of(l, { ref: l.inboxAt || l.createdAt }), est: W(ix, l.estimatorEmail) || W(ix, l.estimator), pm: W(ix, l.pmEmail) || W(ix, l.pm), jobIds: [],
      prio: prioOfRec(l, src.keep), going: obj(l.preBidGoing), res: resi(l) }); });   /* P10SCHED; PREBIDCAL: res */
  arr(src.items).forEach(it => { if (!it || it.stub || !s(it.id) || haveInbox[s(it.id)] || closedRec(it) || /^(dismissed|merged)$/i.test(s(it.status))) return; const lid = leadKey(it.id); if (haveLead[lid]) return;
    add('lead:' + lid, { gk: 'lead:' + lid, leadId: lid, title: s(it.title), m: PB.of(it, { ref: it.receivedAt }), est: W(ix, it.estimatorEmail) || W(ix, it.estimator), pm: W(ix, it.pmEmail) || W(ix, it.pm), jobIds: [],
      prio: prioOfRec(it, src.keep), going: obj(it.preBidGoing), res: resi(it) }); });   /* P10SCHED; PREBIDCAL: res */
  arr(src.jobs).forEach(j => { if (!liveJob(j)) return;
    const lid = s(j.crmLeadId) ? leadKey(j.crmLeadId) : '', gk = lid && by['lead:' + lid] ? 'lead:' + lid : 'bid:' + s(j.id);
    let pm = '', est = ''; try { const c = obj(j.contacts); pm = W(ix, j.pmEmail) || W(ix, j.pmId) || W(ix, c.pmEmail) || W(ix, c.pmName); est = W(ix, j.estimatorId) || W(ix, c.estEmail) || W(ix, c.estName); } catch (e) {}
    const g = by[gk];
    if (g) { g.jobIds.push(s(j.id)); g.jobPm = g.jobPm || pm; g.jobEst = g.jobEst || est; if (!g.m) { g.m = PB.of(j, { job: true, parse: false }); } return; }
    add(gk, { gk, leadId: '', jobId: s(j.id), title: s(j.title), m: PB.of(j, { job: true, parse: false }), est, pm, jobIds: [s(j.id)], prio: prioN(j.priority), going: obj(j.preBidGoing) });   /* P10SCHED */
  });
  return out;
}

/* ── when: the reminder steps (Central) ── */
function prevWorkDay(day){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day); let d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)); do { d = new Date(d.getTime() - 864e5); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10); }
function wall(day, hm){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day), h = /^(\d{2}):(\d{2})$/.exec(hm); return PB.wallIn(+m[1], +m[2], +m[3], +h[1], +h[2], PB.TZ); }
/* the reminder steps reached at t: [] | ['d1'] | ['d1', 'day'] */
function stepsAt(m, t){
  const day = s(m.at).slice(0, 10), out = [];
  const d1 = wall(prevWorkDay(day), '08:00'), d0 = wall(day, '07:00');
  if (t >= d1) out.push('d1'); if (t >= d0 && (s(m.at).length === 10 || d0 < PB.epochOf(m.at))) out.push('day');
  return out;
}
function whenLabel(m, step){
  if (step === 'day') return 'TODAY';
  const day = s(m.at).slice(0, 10), x = /^(\d{4})-(\d{2})-(\d{2})/.exec(day), prev = new Date(Date.UTC(+x[1], +x[2] - 1, +x[3] - 1, 12)).toISOString().slice(0, 10);
  return prevWorkDay(day) === prev ? 'TOMORROW' : ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date(Date.UTC(+x[1], +x[2] - 1, +x[3], 12)).getUTCDay()];
}
/* ── words ── */
function noticeOf(g, step){
  const base = PB.notice(g.m, g.title);
  return (step === 'found' ? '' : '⏰ ' + whenLabel(g.m, step) + ': ') + base + '. Open: ' + linkFor(g);
}
function textOf(g, step){
  const head = step === 'found' ? 'GrayCo: ' : 'GrayCo ⏰ ' + whenLabel(g.m, step) + ': ', tail = ' — open: ' + bare(linkFor(g));
  let body = head + PB.notice(g.m, g.title) + tail;
  if (body.length > MAX) { const room = MAX - head.length - tail.length - (PB.notice(g.m, '').length); body = head + PB.notice(g.m, clip(g.title, Math.max(20, room))) + tail; }
  return body.length > MAX ? body.slice(0, MAX - 1) + '…' : body;
}
function todoId(g){ return 'prebid_' + g.gk.replace(/[^A-Za-z0-9_-]+/g, '_'); }

/* ── one run (bid-alerts.js, every 10 minutes). src = { leads, items, jobs } ── */
async function sweep(src, opts){
  src = src || {}; opts = opts || {};
  const t = _D.now(), at = new Date(t).toISOString(), out = { meetings: 0, told: 0, texted: 0, todos: 0, list: [] };
  const ix = opts.ix || await _D.index();
  let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; }
  try { await SA().loadOwners(pp); } catch (e) {}
  const admins = SA().staffList(pp).filter(x => x.admin).map(x => low(x.email)).filter(e => ix.byEmail[e]);
  /* patch OWNERANS (owner 12/15: "Pre-bid alerts for priority 10"): only a bid whose ⭐ priority (lead stamp / the pages' person-set
     record, newest wins — _lib/prio10.js) is at or above the ⚙ 🔔 Who gets alerts floor (default 10, the top priority) is announced */
  let minP = 10; try { minP = Math.max(1, Math.min(10, Math.round(+(opts.minPrio != null ? opts.minPrio : await _D.minPrio())) || 10)); } catch (e) { minP = 10; }
  if (!src.keep) { try { src = Object.assign({}, src, { keep: await _D.keep() }); } catch (e) {} }
  const all = groupsOf(src, ix).filter(g => g.m && s(g.m.at) && !PB.passed(g.m, t));
  const groups = all.filter(g => minP <= 1 || (g.prio || 0) >= minP);   /* 1 = every bid, a bid with no priority too */
  out.minPrio = minP; out.belowPrio = all.length - groups.length;
  out.meetings = groups.length; if (!groups.length) return out;
  let target = 'team'; try { target = (await _D.target()) || 'team'; } catch (e) {}
  const textsOn = target !== 'crm' && await _D.textsOn();
  let tasks = []; try { tasks = await _D.tasks(); } catch (e) { tasks = []; }
  const done = {}; arr(tasks).forEach(x => { if (x && /^prebid_/.test(s(x.id)) && x.done === true) done[s(x.id)] = s(x.due); });
  /* what each person is owed now */
  const plan = [], qm = {};
  for (const g of groups) {
    const mk = g.gk + '|' + s(g.m.at), people = [g.est, g.pm, g.jobEst, g.jobPm].concat(admins).map(low).filter((e, i, a) => e && a.indexOf(e) === i && ix.byEmail[e]);
    const steps = g.m.mandatory ? stepsAt(g.m, t) : [], tdDone = done[todoId(g)] === s(g.m.at).slice(0, 10);
    for (const e of people) {
      if (g.m.mandatory && textsOn && !(e in qm)) qm[e] = !!(await _D.quiet(e, t));
      const q = g.m.mandatory && textsOn ? qm[e] : true;
      plan.push({ g, mk, e, steps: tdDone ? [] : steps, quiet: q, role: e === g.est || e === g.jobEst ? 'est' : e === g.pm || e === g.jobPm ? 'pm' : 'admin' });
    }
  }
  /* claim them in the ledger (a second computer / a second run never sends the same one again) */
  let mine = [];
  await _D.kvCas(KEY, v => {
    const st = obj(v); st.told = obj(st.told); st.tx = obj(st.tx); st.todo = obj(st.todo); st.seen = obj(st.seen); mine = [];
    for (const x of plan) {
      const k = x.mk + '|' + x.e, first = !st.told[k + '|found'];
      const r = { x, notice: '', text: '', todo: false };
      if (first) { r.notice = 'found'; st.told[k + '|found'] = at; x.steps.forEach(sp => { st.told[k + '|' + sp] = at; }); }
      else { const due = x.steps.filter(sp => !st.told[k + '|' + sp]); if (due.length) { r.notice = due[due.length - 1]; due.forEach(sp => { st.told[k + '|' + sp] = at; }); } }
      if (x.g.m.mandatory && textsOn && !x.quiet) {
        const owed = ['found'].concat(x.steps).filter(sp => !st.tx[k + '|' + sp]);
        if (owed.length) { r.text = owed[owed.length - 1]; owed.forEach(sp => { st.tx[k + '|' + sp] = at; }); }
      }
      if (!st.seen[x.mk]) st.seen[x.mk] = at;
      if (r.notice || r.text) mine.push(r);
    }
    for (const g of groups) { const mk = g.gk + '|' + s(g.m.at); if (g.m.mandatory && !st.todo[mk]) { st.todo[mk] = at; mine.push({ todoFor: g }); } }
    /* 60 days, at most 6000 of each */
    const cut = new Date(t - 60 * 864e5).toISOString();
    ['told', 'tx', 'todo', 'seen'].forEach(f => { const o = st[f]; Object.keys(o).forEach(k => { if (s(o[k]) < cut) delete o[k]; }); const ks = Object.keys(o); if (ks.length > 6000) ks.sort((a, b) => s(o[a]).localeCompare(s(o[b]))).slice(0, ks.length - 6000).forEach(k => { delete o[k]; }); });
    return mine.length ? st : undefined;
  });
  /* PMTEXTONLY (owner 12/18: "No PMs get leads unless it says 'admin with my name - assigned you lead …'"; bid reminders are in the CRM):
     a PM / APM / estimator (by position) gets the 🔔 notice, the ✅ To-Do and the 📅 schedule row — no pre-bid text */
  let ptIx = null; try { const pp0 = await _D.people(); try { await SA().loadOwners(pp0); } catch (e) {} ptIx = require('./pmtextonly.js').index(pp0, SA().ownerEmails()); } catch (e) { ptIx = null; }
  const ptTeam = e => { try { return !!ptIx && require('./pmtextonly.js').isTeam(null, null, e, ptIx); } catch (er) { return false; } };
  for (const r of mine) {
    if (r.todoFor) {   /* ✅ To-Do: the estimator, else the admins */
      const g = r.todoFor, to = (g.est || g.jobEst) ? [g.est || g.jobEst] : admins;
      const names = to.map(e => s(ix.byEmail[e] && ix.byEmail[e].name) || e);
      const task = { id: todoId(g), kind: 'prebid', label: (g.m.mandatory ? '⚠ Attend the MANDATORY pre-bid' : '🚶 Pre-bid') + ' — ' + clip(g.title || 'bid', 70) + ' — ' + PB.fmt(g.m.at), note: (s(g.m.where) ? 'Where: ' + clip(g.m.where, 160) + '. ' : '') + (s(g.m.source) ? 'From: “' + clip(g.m.source, 200) + '”. ' : '') + 'Tick this when it is handled — its reminders stop.',
        leadId: g.leadId || '', bidJobId: g.jobId || (g.jobIds[0] || ''), assignees: to, assignee: names.join(', '), shared: to.length > 1, prio: 'high', due: s(g.m.at).slice(0, 10), addedBy: 'Pre-bid alerts', updatedAt: at, done: false, link: linkFor(g) };
      let ok = false; try { ok = await _D.todo(task); } catch (e) { ok = false; }
      if (ok) out.todos++;
      out.list.push({ gk: g.gk, todo: ok, to });
      continue;
    }
    const x = r.x, g = x.g, e = x.e, p = ix.byEmail[e], uid = s(ix.uid[e]), rec = { gk: g.gk, at: g.m.at, mandatory: !!g.m.mandatory, email: e, role: x.role };
    if (r.notice) {
      const msg = { id: 'M_PREBID_' + crypto.createHash('sha256').update(x.mk + '|' + e + '|' + r.notice).digest('hex').slice(0, 14), pid: g.leadId || ('bidjob:' + g.jobId), authorId: 'prebid', authorName: 'Pre-bid meetings',
        text: noticeOf(g, r.notice), tags: [uid || e], mentions: [{ id: uid, e, n: p.name }], notify: [{ id: uid, e, n: p.name, why: 'mention' }], at, source: 'prebid', link: linkFor(g), step: r.notice, mandatory: !!g.m.mandatory, preBidAt: s(g.m.at) };
      if (g.jobId || g.jobIds.length) msg.bidJobId = g.jobId || g.jobIds[0];
      try { rec.notice = await _D.post(msg) ? r.notice : false; } catch (er) { rec.notice = false; }
      if (rec.notice) out.told++;
    }
    if (r.text && ptTeam(e)) rec.text = 'in the CRM only — a PM / estimator gets no bid reminder text (owner 12/18)';   /* PMTEXTONLY */
    else if (r.text) { let res = null; try { res = await _D.text(e, textOf(g, r.text), linkFor(g)); } catch (er) { res = { sent: 0, why: s(er && er.message) }; } rec.text = res && res.sent ? r.text : (res && res.why) || 'not sent'; if (res && res.sent) out.texted++; }
    else if (g.m.mandatory) rec.text = target === 'crm' ? 'in the CRM only (⚙ 🔔 Who gets alerts)' : !textsOn ? 'staff texts are off' : x.quiet ? 'outside work hours — waits for work hours' : 'already texted';
    out.list.push(rec);
  }
  return out;
}

/* ============================================================================
   patch PREBID — THE PRE-BID MEETING ON THE PEOPLE'S SCHEDULES (owner 12/10).
   Owner: "When you assign someone to a lead or bid and it has a pre-bid meeting, put that in Owner 2's and the PM's schedule. Sometimes
   he is PM also. Owner 2 will go to more meetings and appointments; Owner 1 assigns and estimates."

   WHERE  the CRM's own schedule list (gc_kv "schedule" — the one every staff member's 📅 Schedule shows, the 📅 Schedule to Phone feed
          (calendar-feed.js) reads, so a phone / Google Calendar subscribed to that feed shows it too). Written the way the bid site's site
          walk is written (subportal schedKvUpd: re-read before and after, never over a newer chunked copy). No new channel.
   WHO    (a) the assigned people: the lead's / bid job's PM AND its estimator (owner 12/10; active GrayCo staff — never a sub, a customer),
              except the Owner 1 seat when it is only the estimator (Owner 1 assigns and estimates; Owner 2 covers meetings) — its row
              stays when Owner 1 is the PM;
          (b) whoever holds the Owner 2 seat (by role: _lib/owners.js — ⚙ Team roles, else an admin titled "Owner 2"; never a name,
              never guessed). The seat empty → only (a). The same person in several roles → ONE entry.
   WHAT   ONE row per bid + person, id SCH_prebid_<hash(bid|e-mail)> (a retry / a second run / a second computer never doubles it):
          "Pre-bid meeting — <job> (MANDATORY)", the date / time (Central wall time, 1 hour), the place, mandatory, a link to the lead / bid
          job; staff only (no CRM job id, internal, never a customer or a sub portal).
   WHEN   every bid-alerts run (10 minutes — the assign paths: the CRM's assign, AUTOASG, the lead-watch switch, the bid hub; a meeting
          found later by bid-watch / plan-scan / the plan room / an addendum) + at once from the assign notices (jobassign.js).
          Reassigned (either role) → only that person's row is archived (never purged), the new one gets theirs, the rest stay.
          The meeting moved → the rows are updated in place. Already passed → nothing added (and past rows are left as they were).
          The meeting cleared / the lead closed → the rows are archived. A row a person deleted (its tombstone) is not put back; a row a
          person edited is left alone until the meeting itself changes.
   NEVER  a text, an e-mail or a notice from here (the pre-bid 🔔 notices above are the only alerts); a customer; a name in the code.
   ========================================================================== */
const SCHED_BY = 'Pre-bid meetings', SCHED_SRC = 'prebid';
function schedId(gk, email){ return 'SCH_prebid_' + crypto.createHash('sha256').update(s(gk) + '|' + low(email)).digest('hex').slice(0, 16); }
function plusHour(hm){ const m = /^(\d{2}):(\d{2})$/.exec(s(hm)); if (!m) return ''; const h = Math.min(23, +m[1] + 1); return (h < 10 ? '0' : '') + h + ':' + m[2]; }
/* the assigned people (the lead's own first, then the bid job's). Owner 12/10: the PM AND the estimator both get it */
function assigneeOf(g){ return low(g.pm || g.jobPm || g.est || g.jobEst || ''); }
function pmOf(g){ return low(g.pm || g.jobPm || ''); }
function estOf(g){ return low(g.est || g.jobEst || ''); }
/* the rows the schedule should hold for these groups (only meetings still to come) */
function schedWant(groups, ix, owner2, t, owner1){
  const out = [];
  for (const g of groups) {
    if (!g || !g.m || !s(g.m.at) || PB.passed(g.m, t)) continue;
    const pm = pmOf(g), est = estOf(g), o1 = low(owner1), o2 = ix.byEmail[low(owner2)] ? low(owner2) : '';
    /* one row per person (deduped): the PM, the estimator — except the Owner 1 seat when only the estimator (Owner 1 assigns and
       estimates; Owner 2 covers the meetings) — and the Owner 2 seat. By seat / role, never by name. */
    const who = {}, add = (e, r) => { if (e && ix.byEmail[e]) who[e] = (who[e] || []).concat([r]); };
    add(pm, 'pm'); if (!(o1 && est === o1 && pm !== o1) && !g.res) add(est, 'est');   /* PREBIDCAL: not on a residential lead */
     if (ownerSeatOk(g)) add(o2, 'owner2');   /* P10SCHED: the owner seat — Priority 10 only (the PM / estimator rows are unchanged) */
    const at = s(g.m.at), date = at.slice(0, 10), time = /T(\d{2}:\d{2})/.test(at) ? at.slice(11, 16) : '', link = linkFor(g), mand = g.m.mandatory === true;
    for (const e of Object.keys(who)) {
      const name = s(ix.byEmail[e].name) || e, roles = who[e];
      const row = { pid: '', date, time, endTime: plusHour(time), type: 'meeting', title: 'Pre-bid meeting — ' + clip(g.title || 'bid', 90) + (mand ? ' (MANDATORY)' : ''),
        address: clip(g.m.where, 240), mandatory: mand, mandState: s(g.m.mandState) || (mand ? 'mandatory' : 'unknown'), mandSays: clip(g.m.says, 300), mandFrom: clip(g.m.saysFrom, 120),   /* MANDFIX */
        notes: (mand ? '⚠ MANDATORY pre-bid meeting. ' : 'Pre-bid meeting. ') + (s(g.m.where) ? 'Where: ' + clip(g.m.where, 160) + '. ' : '') + 'On your schedule as ' + roles.map(r => r === 'owner2' ? 'Owner 2' : r === 'pm' ? 'the PM' : 'the estimator').join(' and ') + '. Open the ' + (g.leadId ? 'lead' : 'bid job') + ': ' + link,
        link, leadId: g.leadId || '', bidJobId: g.jobId || (g.jobIds[0] || ''), assignee: name, assigneeEmail: e, schedFor: name, vendor: '',
        notify: false, portal: false, internal: true, staffOnly: true, customerVisible: false, draft: false, scope: 'company', source: SCHED_SRC,
        prebidKey: g.gk, prebidFor: roles, preBidAt: at, prebidPrio: g.prio || 0 };   /* P10SCHED: the page hides an owner-seat row below 10 */
      row.prebidSig = JSON.stringify([row.date, row.time, row.title, row.address, row.mandatory, row.assignee, row.link, roles, row.mandState, row.mandSays]);
      out.push({ id: schedId(g.gk, e), gk: g.gk, e, row });
    }
  }
  return out;
}
/* pure: the schedule list → { list, check, result } | null (nothing to change).
   opts.scope(gk) → true when this run decides that bid's rows (a full run: every bid but the passed ones; one record: that bid only) */
function schedMutate(list, want, opts){
  opts = opts || {}; list = Array.isArray(list) ? list.slice() : [];
  const at = opts.at || new Date(_D.now()).toISOString(), tombs = obj(opts.tombs), scope = typeof opts.scope === 'function' ? opts.scope : () => false;
  const res = { added: 0, updated: 0, archived: 0, kept: 0 }, wantIds = {}, ix = {};
  list.forEach((r, i) => { if (r && s(r.id)) ix[s(r.id)] = i; });
  const ours = r => s(r.archivedBy) === SCHED_BY;
  for (const w of want) {
    wantIds[w.id] = 1;
    if (tombs['schedule:' + w.id]) { res.kept++; continue; }   /* a person deleted it in the CRM */
    const i = w.id in ix ? ix[w.id] : -1, prev = i > -1 ? list[i] : null, gone = !!(prev && (prev.deleted === true || prev.archived === true));
    if (prev && !gone && s(prev.prebidSig) === w.row.prebidSig) {   /* P10SCHED: only the priority stamp changed → that field alone (a person's edit stays) */
      if ((+prev.prebidPrio || 0) !== (+w.row.prebidPrio || 0)) { list[i] = Object.assign({}, prev, { prebidPrio: w.row.prebidPrio, updatedAt: at, savedAt: at }); res.updated++; }
      continue;
    }   /* as it was (a person's edit of the row keeps its stamp: left alone until the meeting changes) */
    if (prev && gone && !ours(prev) && s(prev.preBidAt) === w.row.preBidAt) { res.kept++; continue; }   /* a person took it off; the meeting is the same */
    const row = Object.assign({}, prev || { id: w.id, createdAt: at, createdBy: SCHED_BY }, w.row, { by: SCHED_BY, acceptedBy: SCHED_BY, updatedAt: at, savedAt: at });
    ['deleted', 'archived', 'archivedAt', 'archivedBy', 'archivedWhy'].forEach(k => { delete row[k]; });
    if (prev && s(prev.preBidAt) && s(prev.preBidAt) !== w.row.preBidAt) row.history = arr(prev.history).concat([{ at, text: ('🚶 Pre-bid moved ' + PB.fmt(prev.preBidAt) + ' → ' + PB.fmt(w.row.preBidAt)).slice(0, 200) }]).slice(-20);
    if (i > -1) { list[i] = row; res.updated++; } else { ix[w.id] = list.length; list.push(row); res.added++; }
  }
  list.forEach((r, i) => {
    if (!r || s(r.source) !== SCHED_SRC || !s(r.prebidKey) || wantIds[s(r.id)] || r.deleted === true || r.archived === true || !scope(s(r.prebidKey))) return;
    const still = want.some(w => w.gk === s(r.prebidKey)), lowP = !!obj(opts.lowPrio)[s(r.prebidKey)] && arr(r.prebidFor).indexOf('owner2') > -1;   /* P10SCHED */
    list[i] = Object.assign({}, r, { deleted: true, archived: true, archivedAt: at, archivedBy: SCHED_BY, archivedWhy: lowP ? 'the bid is no longer Priority 10 — the owners’ schedule shows Priority 10 pre-bids only' : still ? 'reassigned — the pre-bid meeting moved to the new PM / estimator' : 'the pre-bid meeting was cleared, or the lead / bid closed', updatedAt: at, savedAt: at });
    res.archived++;
  });
  if (!res.added && !res.updated && !res.archived) return null;
  const check = l => want.every(w => tombs['schedule:' + w.id] || arr(l).some(x => x && s(x.id) === w.id)) ;
  return { list, check, result: res };
}
async function seatsOf(pp){ try { const o = await SA().loadOwners(pp), O = require('./owners.js'), h1 = O.holder(o, 1), h2 = O.holder(o, 2); return { owner1: h1 ? low(h1.email) : '', owner2: h2 ? low(h2.email) : '' }; } catch (e) { return { owner1: '', owner2: '' }; } }
/* one run. src = { leads, items, jobs, tombs }; opts.only = [group keys] → those bids only (no other row is touched) */
async function schedule(src, opts){
  src = src || {}; opts = opts || {};
  if (s(process.env.PREBID_SCHED_OFF) === '1') return { off: true };
  const t = _D.now(), out = { added: 0, updated: 0, archived: 0, kept: 0 };
  const ix = opts.ix || await _D.index();
  let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; }
  const seats = await seatsOf(pp), owner2 = seats.owner2;
  if (!src.keep) { try { src = Object.assign({}, src, { keep: await _D.keep() }); } catch (e) {} }   /* P10SCHED: the pages' person-set priority */
  const all = groupsOf(src, ix), only = Array.isArray(opts.only) ? opts.only : null;
  const groups = only ? all.filter(g => only.indexOf(g.gk) > -1) : all;
  const want = schedWant(groups, ix, owner2, t, seats.owner1);
  const lowPrio = {}; groups.forEach(g => { if (g.m && s(g.m.at) && !PB.passed(g.m, t) && !ownerSeatOk(g)) lowPrio[g.gk] = 1; });   /* P10SCHED */
  const live = {}; want.forEach(w => { live[w.gk] = 1; });
  const passed = {}; all.forEach(g => { if (g.m && s(g.m.at) && PB.passed(g.m, t)) passed[g.gk] = 1; });
  /* a full run decides every bid's rows (an empty lead list — a failed read — decides none); one record: only that bid, only when it has a meeting to come */
  const full = !only && (arr(src.leads).length > 0 || arr(src.items).length > 0);
  const scope = only ? gk => !!live[gk] || !!lowPrio[gk] : full ? gk => !passed[gk] : () => false;   /* P10SCHED: one record dropped below 10 → its owner-seat row is decided too */
  if (!want.length && !full) return Object.assign(out, { owner2: owner2 ? 'set' : 'empty' });
  let r = null; try { r = await _D.schedUpd(list => { const m = schedMutate(list, want, { at: new Date(t).toISOString(), tombs: src.tombs, scope, lowPrio }); if (m) Object.assign(out, m.result); return m; }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
  if (r && r.ok === false) out.error = s(r.why || r.error) || 'not written';
  return Object.assign(out, { meetings: Object.keys(live).length, owner2: owner2 ? 'set' : 'empty' });
}
/* at once, from an assignment (jobassign.js): a CRM lead / Lead Inbox lead, or a bid portal job that is not linked to a lead
   (a linked one belongs to its lead's group — the 10-minute run decides it) */
async function scheduleLead(lead, opts){ lead = obj(lead); if (!s(lead.id)) return { skipped: 'no lead' }; return schedule({ leads: [lead] }, Object.assign({}, opts, { only: ['lead:' + leadKey(lead.id)] })); }
async function scheduleJob(job, opts){ job = obj(job); if (!s(job.id)) return { skipped: 'no job' }; if (s(job.crmLeadId)) return { skipped: 'linked to a lead — the 10-minute run' }; return schedule({ jobs: [job] }, Object.assign({}, opts, { only: ['bid:' + s(job.id)] })); }

/* the CRM's view of one record (the page's banner uses prebid-core.js itself; this is for the server's answers / tests) */
function view(rec, opt){ const m = PB.of(rec, opt); return m ? Object.assign({}, m, { banner: PB.banner(m), passed: PB.passed(m, _D.now()) }) : null; }

module.exports = { KEY, PB, fillItem, mergeItem, fromMail, groupsOf, stepsAt, prevWorkDay, whenLabel, noticeOf, textOf, todoId, sweep, view, _D,
  SCHED_BY, schedId, schedWant, schedMutate, schedule, scheduleLead, scheduleJob, assigneeOf, pmOf, estOf, ownerSeatOk, answered };   /* + the pre-bid meeting on the schedules (owner 12/10) */
