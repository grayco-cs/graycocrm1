// netlify/functions/sub-texts.js — patch SUBTXT: 📱 schedule texts for subs (the rules are in _lib/subtxt.js).
//   GET  ?list=1          → staff: every sub with its switch, the number texts go to, and whether texting is set up
//   POST ?set=1           → staff: { subId, on, phone? } — turn schedule texts on / off for one sub (the switch is the
//                           approval for these operational texts)
//   GET  ?confirm=1[&pid=] → staff: today's and tomorrow's confirmations (✓ Confirmed / waiting / ⚠ problem)
//   POST ?run=1           → admins: run the clock now ({ force } ignores nothing — the same checks as the schedule)
// The clock is sub-texts-scheduled.js (every 15 minutes). Replies come in through missed-call.js?event=sms → handleReply;
// the sub portal's "Can't make it / running late" comes in through portal-access.js (p-late) → portalLate.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const crypto = require('crypto');
const U = require('./_lib/subtxt.js');
const s = U.s, low = U.low, arr = U.arr, clip = U.clip;
function env(k){ return s(process.env[k]); }
function L(){ return require('./bid-inbox.js')._lib; }
function T(){ return require('./bid-inbox.js')._test; }
function MC(){ return require('./missed-call.js')._test; }
function core(){ return require('./portal.js')._core; }
function now(){ return typeof exports._now === 'function' ? exports._now() : Date.now(); }
function nowIso(){ return new Date(now()).toISOString(); }
function site(){ return (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
async function getSettings(){ try { return U.settings(await L().kvGet(U.SETTINGS_KEY)); } catch (e) { return U.settings(null); } }
async function getState(){ try { return U.loadState(await L().kvGet(U.STATE_KEY)); } catch (e) { return U.loadState(null); } }
async function patchState(fn){ return L().kvCas(U.STATE_KEY, v => { const st = U.prune(U.loadState(v), now()); const r = fn(st); return r === undefined ? undefined : st; }); }
async function paused(){ try { return await require('./_lib/pause').isPaused(); } catch (e) { return true; } }
async function crm(){ try { return await core().kvRead(['projects', 'schedule', 'subs', 'vendors', 'users', 'gc_deleted_projects', 'gc_senior_pm']); } catch (e) { return {}; } }

/* ── telling the PM: phone push + a 🔴 ASAP To-Do + an e-mail (office copied) + the job's messages + the sub's portal thread ── */
async function alertPm(rec, words, how, data){
  data = data || await crm();
  const at = nowIso(), p = arr(data.projects).find(x => s(x.id) === s(rec.pid)) || { id: rec.pid, name: rec.job, pm: rec.pm };
  let pm = null; try { pm = core().pmOf(data, p); } catch (e) {}
  let office = []; try { office = core().officeEmails(data) || []; } catch (e) {}
  const noReply = how === 'noreply';
  /* CALLOUT (owner 11/16): a sub calling out → that job's PM only (the superintendent instead on a commercial job; the office when
     nobody is set) — never the admins, no office copy; it is urgent: "📣 Call-out" passes the 9 PM – 7 AM quiet hours */
  let callTo = []; if (!noReply) { try { callTo = require('./_lib/callout.js').route({ who: 'sub', jobs: [p], users: arr(data.users), office: office }); } catch (e) { callTo = pm && pm.email ? [low(pm.email)] : []; } }
  const head = noReply ? '⏰ ' + rec.sub + ' hasn\'t confirmed' : '📣 Call-out — ' + rec.sub + ': "' + clip(words, 120) + '"';
  const line = (noReply ? rec.sub + ' has not answered the schedule text for ' : rec.sub + (how === 'portal' ? ' (sub portal)' : ' (text)') + ' about ') + (rec.job || 'the job') + ' — ' + U.dayWord(rec.day) + ' ' + U.hhmm(rec.start) + (rec.title ? ' (' + rec.title + ')' : '') + '.';
  const out = {};
  const id = 'subalert_' + crypto.createHash('sha1').update(rec.key + '|' + how + '|' + (noReply ? '' : clip(words, 200))).digest('hex').slice(0, 20);
  const task = { id, kind: 'sub_alert', label: head + ' — ' + (rec.job || ''), note: line + (noReply ? '' : '\n\nThey said: ' + clip(words, 1200)) + (rec.phone ? '\n📞 ' + U.tidy(rec.phone) : ''),
    assignees: noReply ? (pm && pm.email ? [low(pm.email)] : []) : callTo.slice(0, 6), urgency: 'asap', priority: 'asap', pid: s(rec.pid), addedBy: 'Sub schedule texts', addedAt: at, createdAt: at, updatedAt: at, done: false };
  const has = l => l.some(t => t && s(t.id) === id);
  try { out.todo = (await core().kvListUpdate('gc_office_tasks', l => has(l) ? null : { list: l.concat([task]), check: has })).ok; } catch (e) { out.todo = false; }
  const pushTo0 = noReply ? (pm && pm.email ? [low(pm.email)] : []) : callTo;   /* CALLOUT */
  if (pushTo0.length) { try { out.push = await core().pushTo(pushTo0, { title: head, body: line, tag: id, url: site() + '/?jobmsg=' + encodeURIComponent(s(rec.pid)) }); } catch (e) {} }
  out.to = pushTo0;
  if (!noReply) {
    const mid = 'SUBT_' + id;
    const msg = { id: mid, pid: s(rec.pid), authorId: 'sub:' + s(rec.subId), authorName: (how === 'portal' ? '🧰 ' : '📱 ') + rec.sub + (how === 'portal' ? ' (sub portal)' : ' (text)'), text: clip(words, 1600), tags: [], at, source: how === 'portal' ? 'subportal' : 'sms', channel: how === 'portal' ? 'subportal' : 'sms', dir: 'in' };
    const hasM = l => l.some(m => m && s(m.id) === mid);
    try { await core().kvListUpdate('gc_job_messages', l => hasM(l) ? null : { list: l.concat([msg]), check: hasM }); } catch (e) {}
    if (how === 'sms') {   /* the text also lands in that sub's thread in the sub portal (never a customer's) */
      try { await require('./portal-access.js')._core.msgInsert(s(rec.pid), 's:' + s(rec.subId), 'them', rec.sub + ' (text)', '📱 ' + clip(words, 3900), []); out.thread = true; } catch (e) { out.thread = false; }
    }
  }
  const key = env('RESEND_API_KEY'), to = Array.from(new Set((noReply ? [pm && pm.email].concat(office) : callTo).map(low).filter(x => /@grayco-cs\.com$/.test(x))));   /* CALLOUT: a call-out → only who it is for */
  if (key && to.length) {
    const link = site() + '/?jobmsg=' + encodeURIComponent(s(rec.pid));
    const html = '<div style="font:14px Arial;color:#1b1640;max-width:640px"><div style="background:' + (noReply ? '#b45309' : '#b91c1c') + ';color:#fff;padding:14px 18px;font-weight:700;font-size:16px">' + U.esc(head) + '</div><div style="padding:6px 18px 18px">'
      + '<p>' + U.esc(line) + '</p>' + (noReply ? '' : '<blockquote style="border-left:3px solid #d4a017;margin:0;padding:6px 12px;white-space:pre-wrap">' + U.esc(clip(words, 1600)) + '</blockquote>')
      + (rec.phone ? '<p>📞 ' + U.esc(U.tidy(rec.phone)) + '</p>' : '') + '<p><a href="' + U.esc(link) + '" style="background:#d4a017;color:#1b1640;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700">Open the job in the CRM</a></p></div></div>';
    try {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env('SMS_RELAY_FROM') || 'GrayCo Texts <leads@grayco-cs.com>', reply_to: env('REPLY_TO_ADMIN') || 'replies@grayco-cs.com', to, subject: head + ' — ' + (rec.job || ''), html, text: head + '\n\n' + line + (noReply ? '' : '\n\n' + words), headers: { 'X-GrayCo-CRM': 'sub-texts' } }) });
      out.mail = r.ok;
    } catch (e) { out.mail = false; }
  }
  return out;
}

/* patch SUBQUIET: the sub-notice gate (_lib/subnotify.js) for the schedule texts */
async function SNurgent(kind){ try { const SN = require('./_lib/subnotify.js'); return SN.urgent(kind, {}, await SN.settings()); } catch (e) { return true; } }
async function SNtext(kind, phone, text, from, ref){
  let g = null;
  try { g = await require('./_lib/subnotify.js').send({ kind: kind, phone: phone, text: text, portalDone: true, ref: ref, sendText: (p2, b2) => MC().sendSms(p2, b2, from) }); } catch (e) { return MC().sendSms(phone, text, from); }
  return g.text === 'sent' || g.text === 'queued' ? { ok: true, queued: g.text === 'queued' } : { ok: false, why: 'sub notices: ' + g.text };
}
/* ── the clock ── */
async function run(opts){
  opts = opts || {};
  const set = await getSettings();
  if (!Object.keys(set.subs).some(k => set.subs[k].self === true)) return { skipped: 'no sub has turned schedule texts on' };   /* patch SCHEDREVIEW: the sub's own opt-in */
  if (!MC().ready()) return { skipped: 'texting (Twilio) is not set up' };   /* patch SCHEDREVIEW: texts only once Twilio is configured */
  const data = await crm(), st = await getState(), list = U.due(data, set, st, now());
  const out = { due: list.length, sent: 0, alerts: 0, skipped: [] };
  if (!list.length) return out;
  const isPaused = await paused();
  const AUTO = require('./_lib/automations.js'), subOn = await AUTO.isOn('sub_schedule_texts'), pmOn = await AUTO.isOn('sub_unconfirmed_pm'), heldS = [], heldP = [];   /* patch AUTOPANEL */
  let optout = {}; try { optout = (await MC().stateGet()).optout || {}; } catch (e) {}
  for (const d of list) {
    if (d.kind === 'noreply' && !pmOn) { heldP.push(s(d.rec && d.rec.sub)); continue; }
    if (d.kind !== 'noreply' && !subOn) { heldS.push(s(d.rec && d.rec.sub) + ' (' + d.kind + ')'); continue; }
    if (d.kind === 'noreply') {
      await patchState(st2 => { const r = st2.rows[d.key]; if (!r || r.noReplyAt || r.status !== 'sent') return undefined; r.noReplyAt = nowIso(); return true; });
      await alertPm(Object.assign({ key: d.key }, d.rec), '', 'noreply', data); out.alerts++; continue;
    }
    if (isPaused) { out.skipped.push(d.key + ': data-entry mode'); continue; }
    if (optout[d.rec.phone]) { out.skipped.push(d.key + ': STOP'); continue; }
    if (!U.quietOk(d.kind, now())) { out.skipped.push(d.key + ': quiet hours'); continue; }
    /* patch SUBQUIET: a schedule reminder is portal-only unless the Owner put it on 📬 Urgent for subs — it lands in the sub's portal thread
       for the job (no text), marked 'portal' so the PM gets no "hasn't confirmed" alert for a text that never went */
    const optedIn = (set.subs[s(d.rec.subId)] || {}).self === true;   /* patch SCHEDREVIEW: the sub asked for these texts themselves */
    if (!optedIn && !(await SNurgent('schedule_reminder'))) {
      let mineP = false;
      await patchState(st2 => { const r = st2.rows[d.key] = Object.assign({}, d.rec, st2.rows[d.key] || {}); const f = d.kind === 'evening' ? 'eveAt' : 'mornAt'; if (r[f]) return undefined; r[f] = nowIso(); if (!r.status) r.status = 'portal'; mineP = true; return true; });
      if (mineP) { try { await require('./portal-access.js')._core.msgInsert(s(d.rec.pid), 's:' + s(d.rec.subId), 'gc', 'GrayCo', '📅 ' + d.text, [], { notify: false }); } catch (e) {} out.portal = (out.portal || 0) + 1; }
      continue;
    }
    if (!MC().ready()) { out.skipped.push(d.key + ': texting not set up'); continue; }
    /* mark first (a second run at the same moment then finds it taken), send, and undo the mark if Twilio said no */
    let mine = false;
    await patchState(st2 => { const r = st2.rows[d.key] = Object.assign({}, d.rec, st2.rows[d.key] || {}); const f = d.kind === 'evening' ? 'eveAt' : 'mornAt'; if (r[f]) return undefined; r[f] = nowIso(); if (!r.status || r.status === 'sent') r.status = 'sent'; mine = true; return true; });
    if (!mine) continue;
    /* patch SMSROUTE: from the Subs number (TWILIO_FROM_SUBS / Admin → 💬 Our numbers), else the default */
    let subFrom = ''; try { const S0 = require('./_lib/sms.js'); subFrom = require('./_lib/smsroute.js').fromFor('subs', S0.settings(await L().kvGet(S0.SETTINGS_KEY)), env); } catch (e) {}
    const r = await SNtext('schedule_reminder', d.rec.phone, d.text, subFrom, 'subtxt|' + d.key + '|' + d.kind);   /* patch SUBQUIET: quiet hours / one text a day */
    if (r.ok) {
      out.sent++;
      const mid = 'SUBTO_' + crypto.createHash('sha1').update(d.key + '|' + d.kind).digest('hex').slice(0, 16), has = l => l.some(x => x && s(x.id) === mid);
      const msg = { id: mid, pid: d.rec.pid, authorId: 'sms:auto', authorName: '🤖 GrayCo schedule text → ' + d.rec.sub, text: d.text, tags: [], at: nowIso(), source: 'sms', channel: 'sms', dir: 'out', smsTo: d.rec.phone };
      try { await core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); } catch (e) {}
    } else {
      await patchState(st2 => { const x = st2.rows[d.key]; if (!x) return undefined; delete x[d.kind === 'evening' ? 'eveAt' : 'mornAt']; return true; });
      out.skipped.push(d.key + ': Twilio ' + (r.status || r.why || 'failed'));
    }
  }
  if (heldS.length) out.held = await AUTO.held('sub_schedule_texts', heldS.length, heldS.slice(0, 3));
  if (heldP.length) out.heldPm = await AUTO.held('sub_unconfirmed_pm', heldP.length, heldP.slice(0, 3));
  return out;
}

/* ── patch SUBPHOTOS — the owner's first-day text: "subs get a sub portal text anytime they are scheduled for a job,
   first day". 7 AM Central on the sub's FIRST scheduled day of each job: one text with the job, the address, the CRM PO,
   the start, their own portal link and "add photos of your work in your portal". ON by default for every sub with a
   10-digit mobile (not tied to the 📱 schedule-texts switch); an admin turns it off for one sub (firstOff). Never: after
   STOP, in ⏸ data-entry mode, with SUB_FIRSTDAY_OFF=1, or twice for the same sub and job (rules: _lib/subwork.js). ── */
const FIRST_KEY = 'gc_sub_firstday';
function SW(){ return require('./_lib/subwork.js'); }
async function portalLink(subId){
  try { const PA = require('./portal-access.js')._core; const l = await PA.subLinkActive(subId); return l && l.token ? PA.linkFor(l.token) : PA.portalBase(); }
  catch (e) { return (env('PORTAL_BASE_URL') || 'https://portal.grayco-cs.com').replace(/\/$/, ''); }
}
async function firstDayRun(opts){
  opts = opts || {};
  if (env('SUB_FIRSTDAY_OFF') === '1') return { off: true };
  const set = await getSettings(), data = await crm();
  let st = { sent: {} }; try { const v = await L().kvGet(FIRST_KEY); if (v && typeof v === 'object' && v.sent) st = v; } catch (e) {}
  const list = SW().firstDayDue(data, set, st, now());
  const out = { due: list.length, sent: 0, skipped: [] };
  if (!list.length) return out;
  if (!(await require('./_lib/automations.js').isOn('sub_firstday_text'))) return Object.assign(out, await require('./_lib/automations.js').held('sub_firstday_text', list.length, list.map(d => s(d.sub)).slice(0, 3)));   /* patch AUTOPANEL */
  if (await paused()) { out.skipped.push('data-entry mode'); return out; }
  const fdUrgent = await SNurgent('schedule_reminder');   /* patch SUBQUIET: the first-day text is a schedule reminder — portal-only unless urgent */
  if (fdUrgent && !MC().ready()) { out.skipped.push('texting not set up'); return out; }
  let optout = {}; try { optout = (await MC().stateGet()).optout || {}; } catch (e) { out.skipped.push('STOP list unreadable'); return out; }   /* fail closed */
  for (const d of list) {
    if (optout[d.phone]) { out.skipped.push(d.key + ': STOP'); continue; }
    let mine = false;
    await L().kvCas(FIRST_KEY, v => { const x = v && typeof v === 'object' && v.sent ? v : { sent: {} }; const prev = x.sent[d.key]; if (prev && prev.day === d.day) return undefined; x.sent[d.key] = { day: d.day, at: nowIso(), prev: prev ? prev.day : undefined }; mine = true; return x; });
    if (!mine) continue;
    const text = SW().firstText(Object.assign({}, d, { link: await portalLink(d.subId) }));
    if (!fdUrgent) { try { await require('./portal-access.js')._core.msgInsert(s(d.pid), 's:' + s(d.subId), 'gc', 'GrayCo', '👷 ' + text, [], { notify: false }); } catch (e) {} out.portal = (out.portal || 0) + 1; continue; }   /* patch SUBQUIET */
    let subFrom = ''; try { const S0 = require('./_lib/sms.js'); subFrom = require('./_lib/smsroute.js').fromFor('subs', S0.settings(await L().kvGet(S0.SETTINGS_KEY)), env); } catch (e) {}
    const r = await SNtext('schedule_reminder', d.phone, text, subFrom, 'firstday|' + d.key + '|' + d.day);
    if (r && r.ok) {
      out.sent++;
      const mid = 'SUBFD_' + crypto.createHash('sha1').update(d.key + '|' + d.day).digest('hex').slice(0, 16), has = l => l.some(x => x && s(x.id) === mid);
      const msg = { id: mid, pid: d.pid, authorId: 'sms:auto', authorName: '🤖 GrayCo first-day text → ' + d.sub, text, tags: [], at: nowIso(), source: 'sms', channel: 'sms', dir: 'out', smsTo: d.phone };
      try { await core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); } catch (e) {}
    } else {
      await L().kvCas(FIRST_KEY, v => { const x = v && v.sent ? v : null; if (!x || !x.sent[d.key] || x.sent[d.key].day !== d.day) return undefined; const pv = x.sent[d.key].prev; if (pv) x.sent[d.key] = { day: pv }; else delete x.sent[d.key]; return x; });
      out.skipped.push(d.key + ': Twilio ' + ((r && (r.status || r.why)) || 'failed'));
    }
  }
  return out;
}

/* ── a text in from a number we sent a schedule text to (missed-call.js) → { handled } ── */
async function handleReply(ph, body, at){
  ph = U.phone10(ph); if (ph.length !== 10) return { handled: false };
  const st = await getState(), open = U.openFor(st, ph, now());
  if (!open) return { handled: false };
  if (U.isYes(body)) {
    await patchState(st2 => { const r = st2.rows[open.key]; if (!r) return undefined; r.status = 'confirmed'; r.confirmedAt = at || nowIso(); return true; });
    return { handled: true, confirmed: true, key: open.key };
  }
  await patchState(st2 => { const r = st2.rows[open.key]; if (!r) return undefined; r.status = 'issue'; r.issueAt = at || nowIso(); r.reply = clip(body, 600); return true; });
  const a = await alertPm(open, body, 'sms');
  return { handled: true, issue: true, key: open.key, alert: a };
}
/* ── the sub portal's "Can't make it / running late" (portal-access.js p-late; the sub is already checked there) ── */
async function portalLate(sub, p, b){
  const kind = ({ cant: 'Can\'t make it', late: 'Running late', other: 'Message' })[s(b.kind)] || 'Message';
  const words = (kind !== 'Message' ? kind + (s(b.text) ? ': ' : '') : '') + clip(b.text, 1200);
  if (!s(words)) return { ok: false, error: 'Type what is going on.' };
  const day = U.ymd(b.day) || U.central(now()).ymd;
  const st = await getState();
  const key = Object.keys(st.rows).find(k => st.rows[k].subId === s(sub.id) && st.rows[k].pid === s(p.id) && st.rows[k].day === day) || ('portal|' + s(sub.id) + '|' + s(p.id) + '|' + day);
  const base = st.rows[key] || { subId: s(sub.id), sub: s(sub.company || sub.name), pid: s(p.id), job: s(p.name), day, start: U.parseTime(b.time) == null ? U.parseTime(U.DEFAULT_START) : U.parseTime(b.time), title: clip(b.title, 80), phone: U.phone10(sub.phone) };
  await patchState(st2 => { const r = st2.rows[key] = Object.assign({}, base, st2.rows[key] || {}); r.status = 'issue'; r.issueAt = nowIso(); r.reply = clip(words, 600); r.via = 'portal'; return true; });
  const a = await alertPm(Object.assign({ key }, base), words, 'portal');
  return { ok: true, words, alert: a };
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await T().staffAuth(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  try {
    if (m === 'GET' && qs.list) {
      const set = await getSettings(), data = await crm();
      const subs = arr(data.subs).concat(arr(data.vendors)).filter(x => x.id && x.deleted !== true).map(x => { const c = set.subs[s(x.id)] || {}; return { id: s(x.id), name: s(x.company || x.name), on: c.on === true, firstText: c.firstOff !== true, phone: U.subPhone(x, set), self: c.self === true, selfAt: c.selfAt || '' }; });   /* patch SCHEDPLUS: + the sub's own choice */
      return J(200, { ok: true, ready: MC().ready(), subs }, C);
    }
    if (m === 'POST' && qs.set) {
      let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
      const id = s(b.subId); if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(id)) return J(400, { ok: false, error: 'Bad sub id.' }, C);
      const ph = U.phone10(b.phone); if (b.phone != null && s(b.phone) && ph.length !== 10) return J(400, { ok: false, error: 'A 10-digit mobile number is needed.' }, C);
      let saved = null;
      if (b.firstText !== undefined && !who.admin) return J(403, { ok: false, error: 'Only an admin turns the first-day portal text on or off.' }, C);
      await L().kvCas(U.SETTINGS_KEY, v => { const set = U.settings(v); const cur = set.subs[id] || {};
        set.subs[id] = { on: b.on === undefined ? cur.on === true : b.on === true, phone: ph || cur.phone || '', by: low(who.email), at: nowIso() };
        if (cur.self === true) set.subs[id].self = true; if (cur.selfAt) set.subs[id].selfAt = cur.selfAt;   /* patch SCHEDPLUS: the sub's own choice is theirs — a staff save keeps it */
        const off = b.firstText === undefined ? cur.firstOff === true : b.firstText === false; if (off) set.subs[id].firstOff = true;   /* patch SUBPHOTOS */
        saved = set.subs[id]; return set; });
      return J(200, { ok: true, sub: Object.assign({ id }, saved) }, C);
    }
    if (m === 'GET' && qs.confirm) {
      const st = await getState(), c = U.central(now()), days = [c.ymd, U.central(now() + 86400000).ymd];
      const pid = s(qs.pid);
      const rows = Object.keys(st.rows).map(k => Object.assign({ key: k }, st.rows[k])).filter(r => days.indexOf(r.day) > -1 && (!pid || r.pid === pid))
        .map(r => ({ key: r.key, sub: r.sub, subId: r.subId, pid: r.pid, job: r.job, day: r.day, time: U.hhmm(r.start), title: r.title, status: r.status || 'sent', reply: r.reply || '', confirmedAt: r.confirmedAt || '', issueAt: r.issueAt || '', noReply: !!r.noReplyAt }));
      return J(200, { ok: true, rows }, C);
    }
    if (m === 'POST' && qs.run) {
      if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Admins and the office only.' }, C);   /* patch OFFICEFULL */
      return J(200, { ok: true, report: await run({}) }, C);
    }
    return J(400, { ok: false, error: 'Unknown request.' }, C);
  } catch (e) { return J(500, { ok: false, error: s(e && e.message) || 'Something went wrong.' }, C); }
};
exports._lib = { run, handleReply, portalLate, alertPm, getSettings, getState, firstDayRun, FIRST_KEY };
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
