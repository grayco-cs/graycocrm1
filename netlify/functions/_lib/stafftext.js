/* ============================================================================
   GrayCo — 📱 STAFF TEXTS: one table of every automated staff text, a Text / Bell only / Off switch per kind, and the
   global guard (patch QUIETTEXT).   netlify/functions/_lib/stafftext.js

   Owner 12/11: "We don't need to be texted job is won, we know. Don't over text us." (a PM got "<job> won — no sub picked
   yet for: Scope of work" again and again: the once-memory lived on the job record, which every staff device sweeps and
   saves whole — a device with an older copy of the job did not see the memory and sent again.)

     • KINDS — every automated staff text the CRM sends (docs/STAFF-TEXTS.md is the same list in words). Each kind has a
       mode: 'text' (as before: phone push, else a staff text), 'bell' (only the in-CRM 🔔 list / To-Do, never a text or a
       push) or 'off'. Emergencies / call-outs are fixed on 'text' (safety). Defaults: job won / active / no sub = bell.
       Saved (admins only) in service-only gc_lead_inbox_kv "gc_staff_texts".
     • bell(): the in-CRM bell — service-only gc_lead_inbox_kv "gc_staff_bell", ONE item per person + key (30 days), so
       many devices / many renders asking for the same notice still leave one item. The CRM reads its own items with the
       🏖 Away state call it already makes (no new timer).
     • guardClaim(): inside smsalert's state claim — the same person + the same message (or the same kind + job key) at most
       once in 24 h; at most CAP automated texts per person per Central day (the rest go to the bell); every suppressed text
       is logged (st.guard.log, the last 200). Emergencies, lead texts and conversation relays (customer / sub texts,
       missed calls, team job messages) are not capped; conversations are not de-duplicated either.
   ========================================================================== */
'use strict';
const KEY = 'gc_staff_texts';
const BELL = 'gc_staff_bell';
const DAY_MS = 864e5;
const CAP = 6;
const BELL_DAYS = 30;
const MODES = ['text', 'bell', 'off'];

/* id, label, group, def (default mode), who, when, often, chatty (worth asking the owner), fixed (always a text) */
const KINDS = [
  { id: 'jobstatus', group: 'Jobs', def: 'bell', label: 'Job won / is active / no sub picked yet', who: "The job's PM", when: 'A job is won or made active and a trade has no sub', often: 'Was: on every device that saw the job (repeats)', chatty: true },
  { id: 'n_job', group: 'Jobs', def: 'text', label: 'Job notices (bid wins over the estimate pick, subs taken off a lost job, order materials)', who: "The job's PM", when: 'Award / revert / materials on a job', often: 'A few a week per PM', chatty: true },
  { id: 'n_inspection', group: 'Jobs', def: 'text', label: 'Inspections (failed / partial, the day before)', who: 'The PM / superintendent', when: 'An inspection result or the day before', often: 'Per inspection' },
  { id: 'n_doc', group: 'Jobs', def: 'text', label: 'Job paperwork to-dos (push only, weekdays)', who: "The job's PM", when: 'A document is due', often: 'Push only — never a text' },
  { id: 'a_jobmsg', group: 'Jobs', def: 'text', label: 'Team job messages (💬 Job Messages, marketing manager messages)', who: 'The people tagged', when: 'Someone messages them', often: 'Per message', convo: true },
  { id: 'a_assigned', group: 'Leads', def: 'text', label: 'A lead / job assigned to you (PM, estimator, pre-bid, signed contract)', who: 'The person assigned', when: 'Assigned', often: 'Per assignment' },
  { id: 'n_lead', group: 'Leads', def: 'text', label: 'Lead notices from the CRM (new lead assigned, PM on a won bid, pick denied)', who: 'The PM / estimator', when: 'A person assigns / decides', often: 'Per lead' },
  { id: 'a_lead', group: 'Leads', def: 'text', label: 'New leads (Owners: every new lead; Google LSA)', who: 'Owners + whoever turned it on', when: 'A new lead', often: 'Every lead (7 AM bundle overnight)', chatty: true, uncapped: true },
  { id: 'a_bidreq', group: 'Leads', def: 'text', label: 'Bid reminders (sub bids still missing)', who: 'The estimator', when: 'Before a bid is due', often: 'Per bid step', chatty: true },
  { id: 'a_approvals', group: 'Approvals', def: 'text', label: 'Approvals waiting on you (bundled) and tax deadlines', who: 'The approver', when: 'A new approval (checked every 5 min)', often: 'Up to several a day', chatty: true },
  { id: 'n_approval', group: 'Approvals', def: 'text', label: 'Approval notices (sent back to you, price changes)', who: 'The person', when: 'An approval is sent back / a price changes', often: 'Per approval' },
  { id: 'a_cust', group: 'Conversations', def: 'text', label: 'Customer texts to the GrayCo number', who: 'Per the 📱 Text alerts card', when: 'A customer texts', often: 'Per text', convo: true },
  { id: 'a_subs', group: 'Conversations', def: 'text', label: 'Sub texts', who: 'Per the 📱 Text alerts card', when: 'A sub texts', often: 'Per text', convo: true },
  { id: 'a_missed', group: 'Conversations', def: 'text', label: 'Missed calls (screened callers)', who: 'Per the 📱 Text alerts card', when: 'A missed call', often: 'Per call', convo: true },
  { id: 'a_direct', group: 'Conversations', def: 'text', label: 'Answers / welcome texts to one staff cell (appointment replies, job assigned by the bid portal)', who: 'That person', when: 'A customer answers / an assignment', often: 'Per event' },
  { id: 'n_problem', group: 'Office & admin', def: 'text', label: 'Problem reports (fixed / answered)', who: 'The person who reported it', when: 'An admin answers', often: 'Rare' },
  { id: 'n_info', group: 'Office & admin', def: 'text', label: 'Info notices (other CRM screens)', who: 'The person named', when: 'Varies', often: 'Rare' },
  { id: 'a_owner', group: 'Office & admin', def: 'text', label: 'Owner updates (stuck items, the Friday update)', who: 'Owners', when: 'Daily stuck check / Friday', often: 'Once a day at most', uncapped: true },
  { id: 'a_system', group: 'Office & admin', def: 'text', label: 'Admin / system alerts (backup / health failures, executive notes, problem reports)', who: 'Admins', when: 'Something failed', often: 'Rare' },
  { id: 'a_other', group: 'Office & admin', def: 'text', label: 'Other automated staff texts', who: 'Varies', when: 'Varies', often: 'Rare' },
  { id: 'emergency', group: 'Safety', def: 'text', label: 'Emergencies and call-outs (water / fire / storm, sick / late)', who: 'On call, admins, the PM', when: 'At once, any hour', often: 'Rare', fixed: true }
];
const BY = {}; KINDS.forEach(k => { BY[k.id] = k; });

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); } }

/* ── which kind a notice is ── */
const JOBSTATUS_RX = /(\bwon\b|\bis active\b|\bis approved\b)\s*[—–-]\s*no sub (picked|selected)|no sub (picked|selected) yet|^.{1,90}\s(won|is active)\s*$/i;
/* a window._gcNotify call (appr-away op notify): { kind, title, body } */
function classifyNotice(o){
  o = o || {}; const k = low(o.kind), t = s(o.title) + ' ' + s(o.body);
  if (/^(callout|call-out|emergency)$/.test(k)) return 'emergency';
  if (k === 'jobstatus' || JOBSTATUS_RX.test(s(o.title)) || /no sub (picked|selected)/i.test(t)) return 'jobstatus';
  return ({ job: 'n_job', approval: 'n_approval', lead: 'n_lead', assign: 'n_lead', doc: 'n_doc', info: 'n_info', inspection: 'n_inspection', problem: 'n_problem' })[k] || 'n_info';
}
/* a smsalert.notify() call: { type, thread, text, emergency, stKind } */
function kindOfAlert(o){
  o = o || {};
  if (o.emergency) return 'emergency';
  if (s(o.stKind) && BY[s(o.stKind)]) return s(o.stKind);
  if (/no sub (picked|selected)/i.test(s(o.text))) return 'jobstatus';
  const ty = s(o.type), th = s(o.thread);
  const m = /^notice:(.+)$/.exec(th); if (m && ty === 'system') return classifyNotice({ kind: m[1], title: o.text });
  return ({ lead: 'a_lead', assigned: 'a_assigned', cust: 'a_cust', subs: 'a_subs', missed: 'a_missed', approvals: 'a_approvals', system: 'a_system', jobmsg: 'a_jobmsg', bidreq: 'a_bidreq', stuck: 'a_owner', friday: 'a_owner', welcome: 'a_direct' })[ty] || 'a_other';
}

/* ── settings ── */
function clean(v){
  v = obj(v); const m = obj(v.modes), out = {};
  KINDS.forEach(k => { const x = low(m[k.id]); out[k.id] = k.fixed ? 'text' : (MODES.indexOf(x) >= 0 ? x : k.def); });
  return { modes: out, cap: Math.max(1, Math.min(50, parseInt(v.cap, 10) || CAP)), at: s(v.at), by: s(v.by) };
}
function modeOf(set, id){ const k = BY[id] || BY.a_other; if (k.fixed) return 'text'; const m = clean(set).modes[k.id]; return m || k.def; }
function view(set){
  const c = clean(set);
  return { ok: true, cap: c.cap, at: c.at, by: c.by, kinds: KINDS.map(k => ({ id: k.id, group: k.group, label: k.label, who: k.who, when: k.when, often: k.often, def: k.def, mode: c.modes[k.id], fixed: !!k.fixed, chatty: !!k.chatty })) };
}
function L(){ return require('../bid-inbox.js')._lib; }
const _D = { kvGet: k => L().kvGet(k), kvCas: (k, f) => L().kvCas(k, f), now: () => Date.now() };
let CACHE = null;
async function settings(force){
  if (!force && CACHE && _D.now() - CACHE.at < 60e3) return CACHE.v;
  let raw = null; try { raw = await _D.kvGet(KEY); } catch (e) { raw = null; }
  const v = clean(raw); CACHE = { at: _D.now(), v }; return v;
}
async function mode(id){ return modeOf(await settings(), id); }
async function save(body, by){
  const cur = await settings(true), m = Object.assign({}, cur.modes), inm = obj(body && body.modes);
  Object.keys(inm).forEach(id => { if (BY[id] && !BY[id].fixed && MODES.indexOf(low(inm[id])) >= 0) m[id] = low(inm[id]); });
  const next = clean({ modes: m, cap: body && body.cap != null ? body.cap : cur.cap, at: new Date(_D.now()).toISOString(), by: low(by) });
  await _D.kvCas(KEY, () => next);
  CACHE = { at: _D.now(), v: next };
  return next;
}

/* ── the in-CRM bell: one item per person + key ── */
function normText(t){ return low(t).replace(/^grayco( \(\+\d+ more\))?:\s*/, '').replace(/\s+open:\s+\S+$/, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160); }
/* the key of a notice: the caller's key, else for a job-status notice the job's name (the trade list may change), else kind + text */
function noticeKey(o, kid){
  o = o || {}; if (s(o.key)) return s(o.key).slice(0, 120);
  if (kid === 'jobstatus') { const n = normText(s(o.title).replace(/^grayco:\s*/i, '').replace(/\s+(won|is active|is approved)\b[\s\S]*$/i, '').replace(/\s*[—–-]\s*no sub[\s\S]*$/i, '')); return 'jobstatus:' + n.slice(0, 100); }
  return '';
}
function bellKey(o){ return s(o.key) ? s(o.key).slice(0, 120) : (s(o.kind) || 'x') + '|' + normText(o.title).slice(0, 100); }
function bellMerge(list, emails, o, now){
  const at = new Date(now).toISOString(), key = bellKey(o), cut = now - BELL_DAYS * DAY_MS, added = [];
  let l = arr(list).filter(x => Date.parse(x.at || 0) > cut);
  emails.map(low).filter(Boolean).forEach(e => {
    if (l.some(x => low(x.to) === e && s(x.key) === key)) return;
    const it = { id: 'B' + now.toString(36) + Math.random().toString(36).slice(2, 7), to: e, key, kind: s(o.kind), title: clip(o.title, 140), body: clip(o.body, 240), link: s(o.link).slice(0, 300), at };
    l.push(it); added.push(e);
  });
  if (l.length > 800) l = l.slice(-800);
  return { list: l, added };
}
async function bell(emails, o){
  emails = (Array.isArray(emails) ? emails : [emails]).map(low).filter(Boolean);
  if (!emails.length) return { added: [] };
  let added = [];
  try { await _D.kvCas(BELL, v => { const r = bellMerge(v, emails, o || {}, _D.now()); added = r.added; return r.added.length ? r.list : undefined; }); } catch (e) { return { added: [], error: s(e && e.message) }; }
  return { added };
}
async function bellFor(email){
  let v = null; try { v = await _D.kvGet(BELL); } catch (e) { v = null; }
  const e = low(email), cut = _D.now() - BELL_DAYS * DAY_MS;
  return arr(v).filter(x => low(x.to) === e && Date.parse(x.at || 0) > cut).sort((a, b) => s(b.at).localeCompare(s(a.at))).slice(0, 40)
    .map(x => ({ id: s(x.id), key: s(x.key), kind: s(x.kind), title: s(x.title), body: s(x.body), link: s(x.link), at: s(x.at) }));
}

/* ── the guard (pure — works on smsalert's state object st; returns { ok } or { ok: false, why: 'dup' | 'cap' }) ──
   o = { kindId, key (kind + job), text, emergency }; st.guard = { k24: { 'email|key': at }, day: { email: { d, n } }, log: [] } */
function guardOf(st){
  const g = st.guard = obj(st.guard); g.k24 = obj(g.k24); g.day = obj(g.day); g.log = Array.isArray(g.log) ? g.log.filter(x => x && typeof x === 'object') : [];
  return g;
}
function guardPrune(st, now){
  const g = guardOf(st), today = centralDay(now);
  Object.keys(g.k24).forEach(k => { if (now - Date.parse(g.k24[k] || 0) > DAY_MS) delete g.k24[k]; });
  Object.keys(g.day).forEach(e => { if (obj(g.day[e]).d !== today) delete g.day[e]; });
  if (g.log.length > 200) g.log = g.log.slice(-200);
  return g;
}
function guardClaim(st, email, o, now, cap){
  o = o || {}; const e = low(email); const k = BY[o.kindId] || BY.a_other;
  if (o.emergency || k.fixed) return { ok: true };
  const g = guardPrune(st, now), at = new Date(now).toISOString(), today = centralDay(now);
  const keys = [];
  if (!k.convo) { const nt = normText(o.text); if (nt) keys.push('m:' + nt); if (s(o.key)) keys.push('k:' + k.id + ':' + s(o.key)); }
  const log = why => { g.log.push({ at, to: e, kind: k.id, why, text: clip(o.text, 120) }); if (g.log.length > 200) g.log = g.log.slice(-200); return { ok: false, why }; };
  if (keys.some(x => g.k24[e + '|' + x])) return log('dup');
  if (!k.convo && !k.uncapped) {
    const d = obj(g.day[e]); const n = d.d === today ? (+d.n || 0) : 0;
    if (n >= (cap || CAP)) return log('cap');
    g.day[e] = { d: today, n: n + 1 };
  }
  keys.forEach(x => { g.k24[e + '|' + x] = at; });
  return { ok: true };
}

/* ── generic scopes: never a missing trade ── */
const GENERIC = /^(general|general conditions?|sub|subs|subcontract(or|ors)?|travel|misc|miscellaneous|other|other work|others|scope|scopes|scope of work|sow|work|labor|labour|materials?|equipment|allowances?|contingency|overhead|profit|permit|permits|fees?|supervision|project management|cleanup|clean up|final clean|dumpster|mobilization|demo prep|notes?|exclusions?|trade|trades|tbd|n a|na|none|line item|items?)$/i;
function isGenericScope(t){ const k = low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); return !k || GENERIC.test(k); }

function _reset(){ CACHE = null; }
module.exports = { KEY, BELL, CAP, MODES, KINDS, BY, classifyNotice, kindOfAlert, clean, modeOf, view, settings, mode, save, normText, noticeKey, bellKey, bellMerge, bell, bellFor,
  guardClaim, guardPrune, centralDay, isGenericScope, _D, _reset };
