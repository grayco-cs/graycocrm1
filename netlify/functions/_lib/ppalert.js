/* ============================================================================
   GrayCo — 📐 PLAN PICKUP ALERTS, THE CRM'S NORMAL WAY (patch PPLOGIN).   netlify/functions/_lib/ppalert.js

   Owner (12/8): "These should go in CRM same way everything else does, same alerts etc."
   Each plan-pickup event reaches its people the way a sub's question / a bid reply does (subportal sfTell):
     · a 💬 Job Messages post on the lead's thread naming them → their 🔔 For you (desk and GrayCo Field);
     · a phone push + a staff text through _lib/jobmsgnotify.js — 🌙 staff quiet hours and Saturdays / Sundays held for the morning
       (_lib/staffquiet.js, QUIET6: employees from 6 PM), 🏖 Away cover, the person's 📱 text-alert row / STOP, one per person per
       thread per 5 minutes. Never an emergency: no weekend or night text (the post / 🔔 is there at once);
     · a To-Do (✅ the office's To-Do list, gc_office_tasks) where somebody has to DO something (a plan room refused us, an e-mail
       that needs its lead picked, an estimator asking for a plan room).
   Who (by role, never a name; the bid's own people only — MYSCOPE: an estimator hears about HIS bids, nothing company-wide):
     plans    "📐 Plans in for <lead> — N sheets, M specs"   → the bid's estimator; nobody assigned / held → the office (NOTIFYROUTE)
     addendum "📐 Addendum N for <lead>"                      → the bid's estimator + its PM; nobody assigned / held → the office
     site     sign-in refused / captcha / two-step code / plan holders only / no login for a lead from that site → the office
              (NOTIFYROUTE 'planroom'), ONE per plan room per day (not per lead), with a To-Do
     question "📐 Which lead are these plans for?"           → the office + the estimators (the To-Do bid-inbox already makes)
     request  "📐 Add plan room <site> for <lead>"            → the office (NOTIFYROUTE 'planroom'), a To-Do (an estimator asked)
   One alert per event: the event's key is claimed in gc_lead_inbox_kv "gc_planpick_alerts" before anything is sent; the post and the
   ping carry an id made from that key, so a retry never posts or pings twice.
   Tests: tools/tests/test_PPLOGIN_fn.mjs swaps _D (people, owners, post, todo, ping, state, clock).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const STATE = 'gc_planpick_alerts';
const KEEP_MS = 60 * 864e5;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function core(){ return require('../portal.js')._core; }
function JMN(){ return require('./jobmsgnotify.js'); }
function hash(t){ return crypto.createHash('sha256').update(String(t)).digest('hex'); }
function centralDay(ms){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  people: async () => arr((await core().kvRead(['users'])).users),
  owners: async () => { try { return await require('./smsalert.js').loadOwners(); } catch (e) { return []; } },   /* NOTIFYROUTE: the Owner slots */
  routing: async () => require('./route.js').settings(),
  post: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); return core().kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); },
  todo: async task => { const has = l => l.some(t => t && s(t.id) === task.id); return core().kvListUpdate('gc_office_tasks', l => has(l) ? null : { list: l.concat([task]), check: has }); },
  ping: (who, b) => JMN().run(who, b),
  estMail: item => require('./estmail.js').add(item),   /* OWNWEEK */
  stateCas: f => require('../bid-inbox.js')._lib.kvCas(STATE, f)
};

/* ── people (by role) ── */
function inactive(u){ return !u || u.active === false || u.disabled === true || !!u.terminated || !!u.letGo || !!u.departed || /^(inactive|terminated|disabled|former|let go)$/i.test(s(u.status)); }
function roleText(u){ return [u.role, u.profile, u.title, u.jobTitle].map(s).join(' '); }
function isOffice(u){ return !!u && (/office/i.test(s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile))); }
function isEstimator(u){ return !!u && /estimat/i.test(roleText(u)); }
function staff(users){ return arr(users).filter(u => !inactive(u) && staffEmail(u.email)); }
function uniq(list){ const seen = {}; return list.map(low).filter(e => e && staffEmail(e) && !seen[e] && (seen[e] = 1)); }
function heldOrUnassigned(item){ const h = obj(item && item.hold); return !staffEmail(item && item.estimatorEmail) || h.state === 'held'; }

/* who an event goes to → [emails] (pure apart from the people / owners lists handed in) */
function recipients(ev, P){
  /* patch NOTIFYROUTE (owner 12/9, decision 2): a bid's plans / addenda / "ready to post" → the bid's estimator (+ its PM for an addendum);
     nobody assigned / held → the office (_lib/route.js 'plan_pickup'); a plan room login / a new plan room → the office ('planroom').
     Never the Owners as such (they see it in the CRM). P.route = the saved routing (route.js clean()), P.owners = the Owner slots. */
  const it = obj(ev.item), users = staff(P.users), office = uniq(users.filter(isOffice).map(u => u.email));
  const est = low(it.estimatorEmail), pm = low(it.pmEmail), known = e => users.some(u => low(u.email) === e);
  const R = require('./route.js'), ctx = { settings: P.route || null, owners: arr(P.owners).map(x => typeof x === 'string' ? null : x).filter(Boolean), office: office.length ? office : [R.OFFICE_BOX], center: P.center || null };
  const job = l => uniq(R.route('plan_pickup', Object.assign({ job: l }, ctx)).to);
  if (ev.kind === 'plans') return job(heldOrUnassigned(it) ? [] : [est].filter(known));
  if (ev.kind === 'addendum') return job(heldOrUnassigned(it) ? [] : [est, pm].filter(known));
  if (ev.kind === 'ready') return job(heldOrUnassigned(it) ? [] : [est].filter(known));
  if (ev.kind === 'site' || ev.kind === 'request') return uniq(R.route('planroom', ctx).to);
  if (ev.kind === 'question') return uniq(office.concat(users.filter(isEstimator).map(u => u.email)));
  return [];
}
function keyOf(ev, now){
  const it = obj(ev.item);
  if (ev.kind === 'plans') return 'plans|' + s(it.id) + '|' + hash(arr(ev.files).map(f => s(f.hash) || s(f.remote) || s(f.name)).sort().join(',')).slice(0, 16);
  if (ev.kind === 'addendum') return 'add|' + s(it.id) + '|' + (+ev.n || 0);
  if (ev.kind === 'site') return 'site|' + s(ev.siteKey) + '|' + centralDay(now);
  if (ev.kind === 'question') return 'q|' + s(ev.qid);
  if (ev.kind === 'request') return 'req|' + low(ev.siteKey || ev.siteName) + '|' + s(it.id);
  if (ev.kind === 'ready') return 'ready|' + s(it.id) + '|' + s(ev.mode) + (ev.mode === 'addendum' ? '|' + hash(arr(ev.refs).slice().sort().join(',')).slice(0, 16) : '');
  return '';
}
function leadName(it){ return clip(s(it.title) || s(it.name) || 'a bid lead', 90); }
function pidOf(ev){
  const it = obj(ev.item), lid = s(it.leadId) || (/^crm:/.test(s(it.id)) ? s(it.id).slice(4) : '');
  if (ev.kind === 'site') return 'planroom:' + s(ev.siteKey).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  if (ev.kind === 'question') return 'planroom:questions';
  if (/^[A-Za-z0-9_.:-]{1,80}$/.test(lid)) return lid;
  return ('leadin:' + s(it.id)).replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80);
}
function linkOf(ev){
  const it = obj(ev.item), id = s(it.leadId) || s(it.id);
  if (!id || ev.kind === 'site' || ev.kind === 'question') return site() + '/#gc-adm-hub';
  return site() + '/#leads&lead=' + encodeURIComponent(/^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id.replace(/^crm:/, ''));
}
/* the words: short, no prices, no logins */
function textOf(ev){
  const it = obj(ev.item), nm = leadName(it);
  if (ev.kind === 'plans') { const bits = [ev.sheets + ' sheet' + (ev.sheets === 1 ? '' : 's'), ev.specs + ' spec' + (ev.specs === 1 ? '' : 's')]; if (ev.forms) bits.push(ev.forms + ' bid form' + (ev.forms === 1 ? '' : 's') + ' (staff only)'); if (ev.addenda) bits.push('addenda through ' + ev.addenda);
    return { head: '📐 Plans in for ' + nm, body: '📐 Plans in for ' + nm + ' — ' + bits.join(', ') + (ev.site ? ' (' + clip(ev.site, 50) + ')' : '') + '. Open the lead → 📐 Plans.' }; }
  if (ev.kind === 'addendum') return { head: '📐 Addendum ' + ev.n + ' for ' + nm, body: '📐 Addendum ' + ev.n + ' for ' + nm + (ev.count ? ' — ' + ev.count + ' file' + (ev.count === 1 ? '' : 's') : '') + (ev.site ? ' from ' + clip(ev.site, 50) : '') + '. Check the bid for changes: open the lead → 📐 Plans.' };
  if (ev.kind === 'site' && ev.state === 'badlogin') return { head: '⚠ Sign-in failed for ' + clip(ev.siteName, 60) + ' — check the password', body: '⚠ Sign-in failed for ' + clip(ev.siteName, 60) + ' — check the password. The CRM tried the saved login again and the plan room did not accept it' + (it.id ? ' (first seen on ' + nm + ')' : '') + '. ⚙ Admin settings → 📐 Plan rooms → Change, then Test sign-in.' };   /* patch PLANACCESS: one per plan room per day (keyOf site|KEY|day) */
  if (ev.kind === 'site') return { head: '📐 ' + clip(ev.siteName, 60) + ' needs an Owner', body: '📐 ' + clip(ev.siteName, 60) + ': ' + clip(ev.msg, 200) + (it.id ? ' (first seen on ' + nm + ')' : '') + ' — ⚙ Admin settings → 📐 Plan rooms.' };
  if (ev.kind === 'question') return { head: '📐 Which lead are these plans for?', body: '📐 Which lead are these plans for? ' + clip(ev.subject, 120) + ' — pick it in 📐 Plan rooms → Questions.' };
  if (ev.kind === 'request') return { head: '📐 Add plan room ' + clip(ev.siteName, 60) + ' for ' + nm, body: '📐 Add plan room ' + clip(ev.siteName, 60) + ' for ' + nm + (ev.url ? ' (' + clip(ev.url, 90) + ')' : '') + ' — asked by the ' + clip(ev.byTitle || 'estimator', 40) + '. Leads → 📐 Plan rooms → ＋ Add a plan room.' };
  if (ev.kind === 'ready') { const c = obj(ev.counts), n = (+c.plans || 0) + (+c.addenda || 0), sp = +c.specs || 0;
    const what = n + ' plan' + (n === 1 ? '' : 's') + ', ' + sp + ' spec' + (sp === 1 ? '' : 's');
    if (ev.mode === 'addendum') return { head: '📢 New for the bid portal: ' + nm, body: '📢 New for the bid portal: ' + nm + ' — ' + what + ' to add to the posted bid job (as an addendum). ✅ Approvals → 📢 Post / ✏️ Review / ✕ Not for portal.' };
    return { head: '📢 Ready to post: ' + nm, body: '📢 Ready to post: ' + nm + ' — ' + what + '. ✅ Approvals → 📢 Post / ✏️ Review / ✕ Not for portal.' }; }
  return { head: '📐 Plan pickup', body: '📐 Plan pickup' };
}
const TODO_KINDS = { site: 1, request: 1 };

/* one event → { sent, dup, key, to, post, todo, ping } */
async function notify(ev, sender){
  ev = obj(ev); const now = _D.now(), at = new Date(now).toISOString(), key = keyOf(ev, now);
  if (!key) return { sent: false, why: 'unknown event' };
  let claimed = true, dup = false;
  try {
    await _D.stateCas(v => { const st = obj(v); st.keys = obj(st.keys); Object.keys(st.keys).forEach(k => { if (now - Date.parse(s(st.keys[k]) || 0) > KEEP_MS) delete st.keys[k]; });
      if (st.keys[key]) { dup = true; return undefined; } st.keys[key] = at; return st; });
  } catch (e) { claimed = false; }   /* the record cannot be written: still tell (the ids below keep the post / ping single) */
  if (dup) return { sent: false, dup: true, key };
  let users = [], owners = [];
  try { users = await _D.people(); } catch (e) { users = []; }
  try { owners = await _D.owners(); } catch (e) { owners = []; }
  let route = null; try { route = await _D.routing(); } catch (e) { route = null; }   /* NOTIFYROUTE */
  const me = low(sender && sender.email);
  const to = recipients(ev, { users, owners, route }).filter(e => e !== me);
  const out = { sent: false, key, claimed, to };
  if (!to.length) return out;
  const T = textOf(ev), pid = pidOf(ev), mid = 'M_PP_' + hash(key).slice(0, 16), byE = {};
  staff(users).forEach(u => { byE[low(u.email)] = u; });
  const nameOf = e => s(byE[e] && byE[e].name) || e.split('@')[0];
  const notifyL = to.map(e => ({ id: s(byE[e] && byE[e].id), e, n: nameOf(e), why: 'mention' }));
  const msg = { id: mid, pid, authorId: 'planpick', authorName: '📐 Plan pickup', text: T.body, tags: to.slice(), mentions: notifyL.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: notifyL, at, source: 'planpick', pp: { kind: ev.kind, key } };
  try { out.post = !!(await _D.post(msg) || {}).ok; } catch (e) { out.post = false; }
  /* OWNWEEK (owner 12/9): an addendum / plan revision → the bid's Estimator also gets it in his batched e-mail (_lib/estmail.js — dropped
     when he has opened this post in the CRM first) */
  if (ev.kind === 'addendum' && !heldOrUnassigned(obj(ev.item)) && to.indexOf(low(obj(ev.item).estimatorEmail)) >= 0) {
    try { out.estMail = await _D.estMail({ id: 'pp:' + key, kind: 'addendum', est: low(obj(ev.item).estimatorEmail), bid: s(obj(ev.item).leadId) || s(obj(ev.item).id), title: leadName(obj(ev.item)), line: T.head, who: clip(ev.site, 40), due: s(obj(ev.item).bidDue).slice(0, 10), msgId: mid }); } catch (e) { out.estMail = { error: s(e && e.message) }; } }
  if (TODO_KINDS[ev.kind]) {
    const tid = 'pp_' + hash(key).slice(0, 18);
    const task = { id: tid, kind: 'planpick', ppKind: ev.kind, label: T.body.slice(0, 220), note: ev.kind === 'site' ? 'Plan pickup stopped on this plan room. ⚙ Admin settings → 📐 Plan rooms: fix the login (Test sign-in), or register as plan holder yourself. The CRM never registers by itself.' : 'Add it: Leads → 📐 Plan rooms → ＋ Add a plan room (its sign-in page, the login and the password), then Test sign-in. The plans are fetched right after.',
      assignees: to.slice(), assignee: to.map(nameOf).join(', '), personal: to.length === 1, shared: to.length > 1, prio: 'high', due: at.slice(0, 10), addedBy: '📐 Plan pickup', addedAt: at, updatedAt: at, done: false, msgPid: pid, leadId: s(obj(ev.item).leadId), inboxId: s(obj(ev.item).id), siteKey: s(ev.siteKey) };
    try { out.todo = !!(await _D.todo(task) || {}).ok; } catch (e) { out.todo = false; }
  }
  try { out.ping = await _D.ping({ email: me || 'planpick@portal.invalid', name: '📐 Plan pickup' }, { pid, msgId: mid, text: T.body, tags: to.slice(), head: T.head, link: linkOf(ev) }); } catch (e) { out.ping = { ok: false }; }
  out.sent = true;
  return out;
}

/* a plan-pickup result for one lead → its events (plans in / new addenda / the plan room needs an Owner) */
function eventsOf(item, r, prevFiles){
  const evs = [], it = obj(item), files = arr(r && r.files), prev = arr(prevFiles);
  const prevMax = prev.reduce((m, f) => Math.max(m, +f.addendum || 0), 0), first = !prev.some(f => !f.linkOnly);
  const kindOf = f => (low(f.category) === 'bidform' ? 'bidform' : s(f.kind));
  const stored = files.filter(f => !f.linkOnly);
  const nonAdd = stored.filter(f => kindOf(f) !== 'addenda' && !(+f.addendum > prevMax && !first));
  const addN = {}; stored.forEach(f => { const n = +f.addendum || 0; if (n && (first ? false : n > prevMax)) addN[n] = (addN[n] || 0) + 1; });
  if (nonAdd.length) evs.push({ kind: 'plans', item: it, files: nonAdd, sheets: nonAdd.filter(f => kindOf(f) === 'plans' || (kindOf(f) === 'addenda' && first)).length, specs: nonAdd.filter(f => kindOf(f) === 'specs').length, forms: nonAdd.filter(f => kindOf(f) === 'bidform').length, addenda: first ? stored.reduce((m, f) => Math.max(m, +f.addendum || 0), 0) : 0, site: s(r.site) });
  Object.keys(addN).map(Number).sort((a, b) => a - b).forEach(n => evs.push({ kind: 'addendum', item: it, n, count: addN[n], site: s(r.site) }));
  const st = s(r && r.state);
  if (/^(needs-login|badlogin|captcha|twofa|planholder)$/.test(st) && s(r.siteKey)) evs.push({ kind: 'site', item: it, siteKey: s(r.siteKey), siteName: s(r.site) || s(r.siteKey), state: st, msg: s(r.msg) });
  return evs;
}

module.exports = { STATE, _D, recipients, keyOf, textOf, pidOf, notify, eventsOf, heldOrUnassigned };
