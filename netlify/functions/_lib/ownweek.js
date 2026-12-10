/* ============================================================================
   GrayCo — OWNER ALERTS TO THE OFFICE + THE FRIDAY OWNER UPDATE (patch OWNWEEK).   netlify/functions/_lib/ownweek.js

   Owner 12/9: "What is everything everyone gets as default. I want PMs to get what they need, office needs to get stuff so we
   don't get so many updates, admin gets important stuff." · "Owner only needs week end updates and for the next week on Friday
   mornings."  "Owner" = the Owner tier by ROLE (owners.js admins(): an active admin who is not an Executive) — never a name.
   The Executive tier is unchanged.

   Owner 12/9 (later the same day): "Office gets NO texts for now" — everything moved off the Owners lands IN THE CRM only.
   1. ROUTINE → IN THE CRM. Routine alerts that went to the Owners (scorecard, CRM health, data check, docs expiring, warranty,
      no-PO, marketing, social, referral, partner, price index, taxes, payroll set-up) no longer reach an Owner: route() drops the
      Owner tier from the list (the Executive tier and every other person keep what they had) and nobody new is e-mailed or texted.
      Instead officeTodo() puts an Office To-Do (✅ gc_office_tasks, ownRoute) on the office's list and stash() keeps the lines for
      the Friday update (gc_lead_inbox_kv "gc_owner_weekly_stash", service-only).
      Staff text alerts: smsalert.notify() drops an Owner unless the alert is a new lead (owners keep those), their own work
      (assigned to them / tags them), a system alert (database down / backup failed / exec-watch), ownerOk (the stuck text, the
      Friday text) or the Owner CHOSE that switch on in their own 🔔 settings (their settings still win).
   2. STUCK 48 h. Anything routed to the office that nobody handled for 48 h (an open Office To-Do from these routes; an approval
      the office has had for 48 h) → ONE text to the Owners, "GrayCo: N items stuck 48 h — open <link>", at most once a day, weekdays
      in the Owners' text hours (owner-stuck-scheduled.js, about 10:40 AM Central). Logged for the Friday update.
   3. THE FRIDAY UPDATE (owner-weekly-scheduled.js: Fridays 7:12 AM Central, a Chicago-hour gate like planpick-scheduled). Read-only,
      nothing ever goes to a customer. One e-mail + one push to each Owner + one short text "Your Friday update is ready — N things
      need you"; the latest is kept (gc_lead_inbox_kv "gc_owner_weekly") for the Owner's desktop Home card (owner-weekly.js, Owners
      only). A line whose source has no data is left out — numbers are never made up.
   ========================================================================== */
'use strict';
const TZ = 'America/Chicago';
const KEY = 'gc_owner_weekly', STASH = 'gc_owner_weekly_stash', STUCK = 'gc_owner_stuck';
const OFFICE_BOX = 'office@grayco-cs.com';
const STUCK_MS = 48 * 3600e3, DAY = 864e5;
const OFFICE_KINDS = ['datacheck', 'docs', 'warranty', 'nopo', 'referral', 'partner', 'payroll'];
const FRIDAY_KINDS = ['scorecard', 'health', 'tax', 'marketing', 'social', 'priceindex'];
const KIND_LABEL = { scorecard: '📊 Scorecard', health: '🩺 CRM health', tax: '🧾 Taxes', marketing: '📈 Marketing', social: '📣 Social', priceindex: '📦 Material prices', datacheck: '🔎 Data check', docs: '📄 Company docs', warranty: '🛡 Warranty', nopo: '🧾 No PO', referral: '🤝 Referrals', partner: '🤝 Partners', payroll: '💵 Payroll set-up', approvals: '✅ Approvals' };
/* the Office To-Dos these routes make (their ids) — an open one older than 48 h is "stuck" */
const STUCK_ID = /^(LWASG_|LSAUNM_|LSAESC_|LSA25_|LSADISPUTE_|LSARATE_|poguard_|GCP_DOCS_|GCP_CERTS_|autopay_missing_|warranty48_|mtg_|referral_)/;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function uniq(l){ const o = {}, out = []; (l || []).forEach(x => { x = low(x); if (x && !o[x]) { o[x] = 1; out.push(x); } }); return out; }
function ymd(v){ const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); const ms = /^\d{10,13}$/.test(t) ? (t.length > 10 ? +t : +t * 1000) : Date.parse(t); return isFinite(ms) && ms > 0 ? cymd(ms) : ''; }
function cymd(ms){ const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)), o = {}; p.forEach(x => { o[x.type] = x.value; }); return o.year + '-' + o.month + '-' + o.day; }
function addDays(day, n){ const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function central(ms){
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)), o = {};
  p.forEach(x => { o[x.type] = x.value; });
  return { wd: o.weekday, hour: parseInt(o.hour, 10) % 24, min: parseInt(o.minute, 10) || 0, ymd: o.year + '-' + o.month + '-' + o.day };
}
function usd0(v){ return '$' + Math.round(num(v)).toLocaleString('en-US'); }
function md(day){ const d = new Date(ymd(day) + 'T12:00:00Z'); return isNaN(d) ? s(day) : d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'numeric', day: 'numeric' }); }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function SA(){ return require('./smsalert.js'); }
function core(){ return require('../portal.js')._core; }

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  people: () => SA()._D.people(),
  kvGet: k => SA()._D.kvGet(k),
  kvCas: (k, f) => SA()._D.kvCas(k, f),
  owners: pp => SA().loadOwners(pp),
  routing: () => require('./route.js').settings(),   /* NOTIFYROUTE */
  crm: () => core().crmData(true),
  kvRead: keys => core().kvRead(keys),
  tax: async today => { try { return await require('./taxalerts.js').load(today, core()); } catch (e) { return null; } },
  holds: async () => { try { const r = await require('./exec.js')._D.sb('gc_exec_holds?select=id,at,kind,target,cnt,actor_title&status=eq.held&order=at.asc&limit=20'); return r && r.ok ? arr(await r.json()) : []; } catch (e) { return []; } },
  mail: (to, subject, html) => require('./auto-common.js').staffMail(to, subject, html, { noAway: true, noQuiet: true }),   /* amounts: never to an away Owner's cover */
  push: (to, p) => require('./staffpush.js').send(to, p, { noAway: true, noQuiet: true }),
  text: o => SA().notify(o),
  once: () => require('./notifyonce.js').on(),   /* patch NOTIFYONCE */
  todo: async task => { const has = l => l.some(x => x && s(x.id) === task.id); return core().kvListUpdate('gc_office_tasks', l => has(l) ? null : { list: l.concat([task]), check: has }); }
};

/* ── who ── */
/* the Owner tier (owners.js admins(): active admins, never an Executive) */
function ownerTier(users, staff){ try { return require('./owners.js').admins(arr(users), arr(staff)).map(x => low(x.email)); } catch (e) { return []; } }
function activeU(u){ try { return require('./people.js').isActive(u); } catch (e) { return u.active !== false && !u.departed; } }
/* the office ROLE (role / title / profile says office, admin assistant, reception; or gc_staff role office) — never an Owner */
function officeOf(users, staff){
  const own = ownerTier(users, staff), sr = {}, out = [];
  arr(staff).forEach(r => { if (r && r.email) sr[low(r.email)] = s(r.role) + ' ' + s(r.profile); });
  arr(users).forEach(u => { const e = low(u && u.email); if (!staffEmail(e) || !activeU(u) || /^admin$/i.test(s(u.role))) return; if (/office|admin\s*assist|reception|bookkeep/i.test([u.role, u.title, u.profile, sr[e]].map(s).join(' ')) && out.indexOf(e) < 0) out.push(e); });
  arr(staff).forEach(r => { const e = low(r && r.email); if (staffEmail(e) && r.active !== false && /^office$/i.test(s(r.role) || s(r.profile)) && out.indexOf(e) < 0) out.push(e); });
  return out.filter(e => own.indexOf(e) < 0);
}
function strip(list, owners){ const o = uniq(owners); return uniq(list).filter(e => o.indexOf(e) < 0); }
/* an alert list → where it goes now: the same list without the Owner tier (nobody added — the office hears in the CRM) */
function route(kind, list, users, staff){
  const own = ownerTier(users, staff), l = uniq(list);
  return { kind, to: l.filter(e => own.indexOf(e) < 0), dropped: l.filter(e => own.indexOf(e) >= 0), friday: OFFICE_KINDS.concat(FRIDAY_KINDS).indexOf(kind) >= 0, todo: OFFICE_KINDS.indexOf(kind) >= 0 };
}
/* an Office To-Do (in the CRM, never a text): one per id; shared with the office; counted by the 48 h stuck check */
async function officeTodo(id, label, o){
  o = o || {}; const at = new Date(_D.now()).toISOString();
  const task = { id: s(id), label: clip(label, 220), note: clip(o.note, 600), kind: s(o.kind) || 'ownroute', ownRoute: true, office: true, assignees: ['office'], assignee: 'Office', shared: true, personal: false,
    prio: o.prio || 'normal', due: at.slice(0, 10), addedBy: o.by || '🔔 Alerts', addedAt: at, updatedAt: at, done: false, link: s(o.link) };
  try { return await _D.todo(task); } catch (e) { return { ok: false, error: s(e && e.message) }; }
}
/* one routine sender's list → the list without Owners; the lines stashed for the Friday update; the Office To-Do (office kinds).
   o = { title, html | lines, todo: { id, label, note, link, prio } } — never throws (a failure keeps the Owner-free list) */
async function routine(kind, list, o){
  o = o || {}; let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; }
  const r = route(kind, list, pp.users, pp.staff);
  if (s(process.env.OWNWEEK_OFF) === '1') return Object.assign(r, { to: uniq(list), off: true });
  if (o.title) { try { r.stashed = await stash(kind, o.title, Array.isArray(o.lines) ? o.lines : linesOf(o.html)); } catch (e) { r.stashed = false; } }
  if (o.todo && o.todo.id) { try { r.todoRes = await officeTodo(o.todo.id, o.todo.label, Object.assign({ kind: 'own_' + kind }, o.todo)); } catch (e) { r.todoRes = { ok: false }; } }
  return r;
}
async function routeNow(kind, list, o){ let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; } return route(kind, list, pp.users, pp.staff, o); }
/* the Friday-only numbers: one short entry per sender per run (kept 45 days, ≤ 80) */
async function stash(kind, title, lines, o){
  o = o || {}; const at = new Date(_D.now()).toISOString(), item = { kind: s(kind), title: clip(title, 140), lines: arr(lines.map ? lines.map(x => typeof x === 'string' ? { t: x } : x) : []).map(x => clip(x.t, 200)).filter(Boolean).slice(0, 8), at };
  try { await _D.kvCas(STASH, v => { const st = obj(v), l = arr(st.items).filter(x => _D.now() - Date.parse(x.at || 0) < 45 * DAY && !(x.kind === item.kind && x.title === item.title && ymd(x.at) === ymd(at))); l.push(item); st.items = l.slice(-80); return st; }); return true; } catch (e) { return false; }
}
/* plain lines from a sender's HTML (the scorecard / health / marketing / social e-mails), never more than 8 */
function linesOf(html){ return s(html).replace(/<\/(p|li|tr|h\d|div)>/gi, '\n').replace(/<td[^>]*>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x && !/^(open the crm|open|view)/i.test(x) && x.length > 2).slice(0, 8); }

/* ── 2. stuck 48 h ── */
/* an Office To-Do one of the OWNWEEK routes made (ownRoute) or one of the routed kinds (by id) — not every shared To-Do */
function isOfficeTask(t){ return t.ownRoute === true || STUCK_ID.test(s(t.id)); }
function stuckItems(tasks, came, office, now){
  const out = [], off = uniq(office);
  (Array.isArray(tasks) ? tasks : []).forEach(t => { if (!t || t.done || t.deleted || !s(t.id)) return; const at = Date.parse(s(t.addedAt || t.createdAt || t.at)); if (!isFinite(at) || now - at < STUCK_MS) return;
    if (!isOfficeTask(t)) return; out.push({ id: 'td:' + s(t.id), label: clip(t.label || t.title, 90), at: new Date(at).toISOString(), kind: 'todo' }); });
  /* an approval waiting on the office (gc_appr_ping came[key].to has an office person) for 48 h */
  Object.keys(obj(came)).forEach(k => { const c = obj(came[k]); if (c.goneAt) return; const at = Date.parse(s(c.at)); if (!isFinite(at) || now - at < STUCK_MS) return;
    if (!(Array.isArray(c.to) && c.to.some(e => off.indexOf(low(e)) >= 0))) return;
    out.push({ id: 'ap:' + k, label: clip(c.title, 90), at: new Date(at).toISOString(), kind: 'approval' }); });
  return out;
}
function stuckText(n){ return 'GrayCo: ' + n + ' item' + (n === 1 ? '' : 's') + ' stuck 48 h — open ' + site().replace(/^https?:\/\//, '') + '/#todo'; }
/* once a day, weekdays, in the Owners' text hours (7 AM – 9 PM Central; the scheduled run is about 10:40 AM) */
async function stuckTick(o){
  o = o || {}; const now = o.now != null ? o.now : _D.now(), c = central(now), out = { ok: true, day: c.ymd };
  if (s(process.env.OWNWEEK_OFF) === '1') return Object.assign(out, { off: true });
  if (!o.force && /^(Sat|Sun)$/.test(c.wd)) return Object.assign(out, { skipped: 'weekend' });
  if (!o.force && (c.hour < 7 || c.hour >= 21)) return Object.assign(out, { skipped: 'not Owner text hours' });
  let pp = {}; try { pp = await _D.people(); } catch (e) {}
  const office = officeOf(pp.users, pp.staff);
  let tasks = [], came = {}; try { tasks = arr((await _D.kvRead(['gc_office_tasks'])).gc_office_tasks); } catch (e) {}
  try { came = obj(obj(await _D.kvRead(['gc_appr_ping'])).gc_appr_ping).came; } catch (e) {}
  const items = stuckItems(tasks, came, office, now); out.n = items.length;
  let mine = false; await _D.kvCas(STUCK, v => { const st = obj(v); if (st.day === c.ymd) return undefined; st.day = c.ymd; st.log = arr(st.log).filter(x => now - Date.parse(x.at || 0) < 60 * DAY);
    if (items.length) st.log.push({ day: c.ymd, at: new Date(now).toISOString(), n: items.length, ids: items.map(x => x.id).slice(0, 60) }); mine = true; return st; }).catch(() => { mine = false; });
  if (!mine) return Object.assign(out, { skipped: 'already today' });
  if (!items.length) return out;
  const owners = uniq((await _D.owners(pp)).map(x => x && x.email));
  const text = stuckText(items.length);
  let r = null; try { r = await _D.text({ type: 'stuck', ownerOk: true, noAway: true, only: owners, text, body: () => text, link: site() + '/#todo', thread: 'own:stuck', daily: true, hold: true }); } catch (e) { r = { error: s(e && e.message) }; }
  return Object.assign(out, { to: owners, text, res: r, items });
}

/* ── 3. the Friday update ── */
function inWin(d, a, b){ d = ymd(d); return !!d && d >= a && d <= b; }
function first(x, keys){ for (const k of keys) { if (x && x[k] != null && s(x[k]) !== '') return x[k]; } return ''; }
function leadSrc(l){ return s(l.source || l.leadSource || obj(l.leadExtra).leadSource || l.src) || 'Other'; }
function verdict(l){ const c = low(l.lsaCheck || obj(l.leadExtra).lsaCheck), st = low(l.status || l.stage);
  if (/^(bad|pm_bad)$/.test(c) || /\bbad\b|spam|junk|not a (real )?lead|dismiss/.test(st)) return 'bad';
  if (/^(good|pm_good)$/.test(c) || /won|signed|sold|qualified/.test(st) || s(l.pm) || s(l.pmEmail) || s(l.assigneeEmail)) return 'good';
  return ''; }
function amtOf(x){ return num(first(x, ['total', 'grandTotal', 'amount', 'amt', 'contract', 'price', 'value'])); }
/* src = { leads, estimates, projects, invoices, payments, schedule, payrollRuns, queue, came, office, stash, stuckLog, tax, docs, oncall, holds,
           isInv(r), bal(r) } — everything already read; build() reads nothing and writes nothing */
function build(src, now){
  src = src || {}; const c = central(now), today = c.ymd, from = addDays(today, -7), to = addDays(today, -1), nextTo = addDays(today, 7), base = site();
  const isInv = typeof src.isInv === 'function' ? src.isInv : (r => !/sub|vendor|bill|expense|cost/.test(low(r.type)));
  const bal = typeof src.bal === 'function' ? src.bal : (r => (r.paid === true || /paid/.test(low(r.status)) ? 0 : num(first(r, ['balance', 'openBalance', 'amount', 'amt', 'total']))));
  const W = { lines: [] }, N = { lines: [] }, need = [];
  /* leads in, by source, good / bad */
  if (Array.isArray(src.leads)) {
    const L = src.leads.filter(l => l && !l.deleted && inWin(first(l, ['createdAt', 'created', 'date', 'dateAdded', 'receivedAt']), from, to));
    const by = {}; L.forEach(l => { const k = leadSrc(l), v = verdict(l); const b = by[k] = by[k] || { src: k, n: 0, good: 0, bad: 0 }; b.n++; if (v) b[v]++; });
    W.leads = { total: L.length, bySrc: Object.keys(by).map(k => by[k]).sort((a, b) => b.n - a.n) };
  }
  if (Array.isArray(src.estimates)) {
    const E = src.estimates.filter(e => e && !e.deleted);
    const sent = E.filter(e => inWin(first(e, ['sentAt', 'sentDate', 'emailedAt', 'sent_at']), from, to)), won = E.filter(e => inWin(first(e, ['signedAt', 'acceptedAt', 'wonAt', 'approvedAt']), from, to) || (/signed|accepted|won|approved/.test(low(e.status)) && inWin(first(e, ['updatedAt', 'statusAt']), from, to)));
    W.est = { sent: sent.length, sentAmt: sent.reduce((t, e) => t + amtOf(e), 0), won: won.length, wonAmt: won.reduce((t, e) => t + amtOf(e), 0) };
  }
  if (Array.isArray(src.projects)) {
    const P = src.projects.filter(p => p && !p.deleted && p.importedHistory !== true);
    W.jobs = { started: P.filter(p => inWin(first(p, ['startedAt', 'actualStart', 'startDate', 'start']), from, to)).length,
      finished: P.filter(p => inWin(first(p, ['completedAt', 'finishedAt', 'completionDate', 'closedAt', 'doneAt']), from, to) || (/complete|finished|closed/.test(low(p.status)) && !first(p, ['completedAt', 'finishedAt', 'completionDate', 'closedAt', 'doneAt']) && inWin(p.updatedAt, from, to))).length };
  }
  if (Array.isArray(src.invoices)) {
    const I = src.invoices.filter(r => r && isInv(r) && r.importedHistory !== true && r.historyOnly !== true && r.recordOnly !== true);
    const sent = I.filter(r => inWin(first(r, ['sentAt', 'emailedAt', 'sentDate', 'date', 'invoiceDate']), from, to)), paid = I.filter(r => inWin(first(r, ['paidAt', 'paidDate', 'paidOn']), from, to));
    W.inv = { sent: sent.length, sentAmt: sent.reduce((t, r) => t + amtOf(r), 0), paid: paid.length, paidAmt: paid.reduce((t, r) => t + amtOf(r), 0) };
    const ar = { d30: 0, d60: 0, d90: 0, d90p: 0 };
    I.forEach(r => { const b = bal(r); if (!(b > 0)) return; const due = ymd(first(r, ['dueDate', 'due'])); if (!due) return; const dd = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(due + 'T12:00:00Z')) / DAY); if (dd <= 0) return;
      if (dd <= 30) ar.d30 += b; else if (dd <= 60) ar.d60 += b; else if (dd <= 90) ar.d90 += b; else ar.d90p += b; });
    ar.total = ar.d30 + ar.d60 + ar.d90 + ar.d90p; W.ar = ar;
  }
  if (src.came && typeof src.came === 'object') {
    const off = uniq(src.office); let n = 0; Object.keys(src.came).forEach(k => { const x = obj(src.came[k]); if (inWin(x.goneAt, from, to) && Array.isArray(x.to) && x.to.some(e => off.indexOf(low(e)) >= 0)) n++; });
    W.officeAppr = n;
  }
  if (Array.isArray(src.stuckLog)) { const l = src.stuckLog.filter(x => inWin(x.day || x.at, from, today)); W.stuck = l.length ? uniq([].concat.apply([], l.map(x => arr(x.ids).length ? x.ids : (Array.isArray(x.ids) ? x.ids : [])))).length || l.reduce((t, x) => Math.max(t, +x.n || 0), 0) : 0; W.stuckDays = l.length; }
  W.notes = (Array.isArray(src.stash) ? src.stash : []).filter(x => x && inWin(x.at, from, today) && OFFICE_KINDS.concat(FRIDAY_KINDS).indexOf(s(x.kind)) >= 0).map(x => ({ kind: s(x.kind), label: KIND_LABEL[s(x.kind)] || s(x.kind), title: s(x.title), lines: arr(x.lines.map ? x.lines.map(t => ({ t })) : []).map(y => s(y.t)).filter(Boolean) }));
  /* next week */
  if (Array.isArray(src.projects) || Array.isArray(src.schedule)) {
    const J = [], seen = {};
    (src.projects || []).forEach(p => { if (!p || p.deleted) return; const d = ymd(first(p, ['startDate', 'start'])); if (d && d > today && d <= nextTo && !/complete|closed|lost|cancel/.test(low(p.status))) { seen[s(p.id)] = 1; J.push({ date: d, name: clip(p.name || p.address, 60), pid: s(p.id) }); } });
    (src.schedule || []).forEach(x => { if (!x) return; const d = ymd(first(x, ['date', 'start', 'startDate'])), pid = s(x.pid || x.projectId || x.jobId); if (!d || d <= today || d > nextTo || !pid || seen[pid]) return; if (!(low(x.kind) === 'start' || /\bstart/i.test(s(x.title)))) return; seen[pid] = 1; J.push({ date: d, name: clip(x.job || x.title, 60), pid }); });
    N.jobs = J.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  if (Array.isArray(src.leads)) N.bids = src.leads.filter(l => l && !l.deleted && !/submitted|won|lost|declin|no bid|closed/.test(low(l.stage || l.status))).map(l => ({ due: ymd(first(l, ['bidDue', 'dueDate', 'bidDate'])), title: clip(l.title || l.name || l.project, 60) })).filter(x => x.due && x.due >= today && x.due <= nextTo).sort((a, b) => a.due < b.due ? -1 : 1);
  { const dw = new Date(today + 'T12:00:00Z').getUTCDay(), payday = addDays(today, ((5 - dw + 7) % 7) || 7);   /* weekly payroll: every Friday — the next one */
    const run = (src.payrollRuns || []).find(r => r && ymd(r.payDate || r.payday || r.date) === payday && !/denied|void|deleted|cancel/i.test(s(r.status)));
    N.payroll = { date: payday, status: run ? s(run.status) || 'draft' : '' }; }
  if (src.tax) { try { const T = require('./taxcal.js'); const rows = [].concat(T.upcoming(src.tax.company || {}, today, (src.tax.company || {}).paid, 20).next, src.tax.owner ? T.upcoming(src.tax.owner, today, src.tax.owner.paid, 20).next : []);
    N.tax = rows.filter(x => x.occ.due <= nextTo).map(x => ({ due: x.occ.due, name: clip(x.item.short || x.item.name, 60) })).sort((a, b) => a.due < b.due ? -1 : 1); } catch (e) {} }
  if (Array.isArray(src.docs)) N.docs = src.docs.filter(d => d && !d.removed && ymd(d.expires) && ymd(d.expires) <= addDays(today, 30)).map(d => ({ title: clip(d.title || d.kind, 60), expires: ymd(d.expires), expired: ymd(d.expires) < today })).sort((a, b) => a.expires < b.expires ? -1 : 1);
  if (src.oncall) N.oncall = clip(s(src.oncall.title) || s(src.oncall.name), 60);
  /* needs an Owner: Owner-only approvals waiting, each with an Open link */
  const AO = (() => { try { return require('./office-kinds.js'); } catch (e) { return null; } })();
  (src.queue || []).forEach(x => { if (!x || x.status !== 'waiting') return; const k = low(x.kind); if (!(AO ? AO.isAdminOnly(x) : /pay|payroll|delete/.test(k))) return;
    if (!/pay_?change|pay_?rate|raise|wage|payroll|pay_?run|pay_?stub|paycheck|delete|merge|owner_?draw|bank|offer_letter|override/.test(k) && !(x.meta && x.meta.payroll === true)) return;
    need.push({ title: clip(x.title || x.label || k.replace(/_/g, ' '), 90), sub: /payroll|pay_?run/.test(k) ? 'Payroll sign-off' : /delete|merge/.test(k) ? 'Delete / merge' : /pay|raise|wage/.test(k) ? 'Pay change' : 'Owner approval', link: base + '/#apx=' + encodeURIComponent('ap2:' + s(x.id)) }); });
  (src.payrollRuns || []).forEach(r => { if (!r || !/^(pending|draft)$/.test(low(r.status)) || (r.auto === true && low(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0)) return; if (need.some(n => n.title.indexOf(ymd(r.payDate)) >= 0)) return;
    need.push({ title: 'Payroll for ' + md(r.payDate || r.payday) + ' — ' + arr(r.lines).filter(L => L.status !== 'denied').length + ' checks' + (r.totals && num(r.totals.gross) ? ', gross ' + usd0(r.totals.gross) : ''), sub: 'Payroll sign-off', link: base + '/#payroll' }); });
  (src.holds || []).forEach(h => { if (!h) return; need.push({ title: 'Held: ' + clip((h.kind || 'bulk change').replace(/_/g, ' ') + ' — ' + s(h.target) + (h.cnt ? ' (' + h.cnt + ')' : '') + (h.actor_title ? ' by the ' + s(h.actor_title) : ''), 90), sub: 'Held big delete', link: base + '/#admin' }); });
  return { v: 1, ymd: today, from, to, nextTo, week: W, next: N, need, needN: need.length, at: new Date(now).toISOString() };
}
/* the lines (omitted when the source had nothing) */
function sections(m){
  const W = m.week || {}, N = m.next || {}, wk = [], nx = [];
  if (W.leads) { wk.push({ k: 'Leads in', v: String(W.leads.total), sub: W.leads.bySrc.map(b => b.src + ' ' + b.n + (b.good || b.bad ? ' (' + [b.good ? b.good + ' good' : '', b.bad ? b.bad + ' bad' : ''].filter(Boolean).join(', ') + ')' : '')).join(' · ') }); }
  if (W.est) wk.push({ k: 'Estimates', v: W.est.sent + ' sent · ' + W.est.won + ' won', sub: usd0(W.est.sentAmt) + ' sent · ' + usd0(W.est.wonAmt) + ' won' });
  if (W.jobs) wk.push({ k: 'Jobs', v: W.jobs.started + ' started · ' + W.jobs.finished + ' finished', sub: '' });
  if (W.inv) wk.push({ k: 'Invoices', v: W.inv.sent + ' sent · ' + W.inv.paid + ' paid', sub: usd0(W.inv.sentAmt) + ' sent · ' + usd0(W.inv.paidAmt) + ' paid' });
  if (W.ar && W.ar.total > 0) wk.push({ k: 'Overdue A/R', v: usd0(W.ar.total), sub: ['1–30 d ' + usd0(W.ar.d30), '31–60 d ' + usd0(W.ar.d60), '61–90 d ' + usd0(W.ar.d90), '90+ d ' + usd0(W.ar.d90p)].join(' · ') });
  if (W.officeAppr != null) wk.push({ k: 'Approvals the office handled', v: String(W.officeAppr), sub: '' });
  if (W.stuck) wk.push({ k: 'Escalated as stuck (48 h)', v: String(W.stuck), sub: '' });
  if (N.jobs && N.jobs.length) nx.push({ k: 'Jobs starting', v: String(N.jobs.length), sub: N.jobs.slice(0, 6).map(j => md(j.date) + ' ' + j.name).join(' · ') });
  if (N.bids && N.bids.length) nx.push({ k: 'Bids due', v: String(N.bids.length), sub: N.bids.slice(0, 6).map(b => md(b.due) + ' ' + b.title).join(' · ') });
  if (N.payroll && N.payroll.date) nx.push({ k: 'Payroll', v: md(N.payroll.date), sub: N.payroll.status ? 'draft: ' + N.payroll.status : '' });
  if (N.tax && N.tax.length) nx.push({ k: 'Tax deadlines', v: String(N.tax.length), sub: N.tax.slice(0, 5).map(t => md(t.due) + ' ' + t.name).join(' · ') });
  if (N.docs && N.docs.length) nx.push({ k: 'Company docs expiring', v: String(N.docs.length), sub: N.docs.slice(0, 5).map(d => d.title + (d.expired ? ' (expired ' : ' (') + md(d.expires) + ')').join(' · ') });
  if (N.oncall) nx.push({ k: 'On call', v: N.oncall, sub: '' });
  return { wk, nx };
}
function rowH(r){ return '<tr><td style="padding:7px 10px;border-bottom:1px solid #ece7dc;color:#4b5563;font-size:13px;width:42%;vertical-align:top">' + esc(r.k) + '</td><td style="padding:7px 10px;border-bottom:1px solid #ece7dc;font-size:14px;vertical-align:top"><b>' + esc(r.v) + '</b>' + (r.sub ? '<div style="color:#6b7280;font-size:12.5px;margin-top:2px">' + esc(r.sub) + '</div>' : '') + '</td></tr>'; }
function tbl(rows){ return '<table role="presentation" style="border-collapse:collapse;width:100%;margin:4px 0 14px">' + rows.map(rowH).join('') + '</table>'; }
function h3(t){ return '<div style="font-size:15px;font-weight:700;color:#0f766e;margin:16px 0 4px">' + esc(t) + '</div>'; }
function html(m){
  const S = sections(m), W = m.week || {};
  const need = m.need && m.need.length ? '<div style="background:#fff8e6;border:1px solid #f2d48a;border-radius:10px;padding:10px 12px;margin:6px 0 12px"><div style="font-weight:700;margin-bottom:4px">Needs an Owner (' + m.need.length + ')</div>' +
    m.need.map(n => '<div style="padding:6px 0;border-top:1px solid #f4e3b5;font-size:13.5px"><span style="color:#92400e;font-size:12px;font-weight:700">' + esc(n.sub) + '</span><br>' + esc(n.title) + ' — <a href="' + esc(n.link) + '" style="color:#0f766e;font-weight:700">Open</a></div>').join('') + '</div>'
    : '<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:10px 12px;margin:6px 0 12px;font-size:13.5px">✓ Nothing is waiting on an Owner.</div>';
  const notes = (W.notes || []).map(n => '<div style="margin:6px 0 10px"><div style="font-weight:700;font-size:13.5px">' + esc(n.label) + (n.title ? ' <span style="font-weight:400;color:#6b7280">— ' + esc(clip(n.title, 80)) + '</span>' : '') + '</div>' + (n.lines.length ? '<ul style="margin:3px 0 0;padding-left:18px;font-size:13px;color:#374151">' + n.lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>' : '') + '</div>').join('');
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#1f2937">' +
    '<div style="background:#0f766e;color:#fff;padding:14px 18px;border-radius:12px 12px 0 0"><div style="font-size:18px;font-weight:700">📅 Friday update</div><div style="font-size:13px;opacity:.9">Week of ' + esc(md(m.from)) + ' – ' + esc(md(m.to)) + ' · next week to ' + esc(md(m.nextTo)) + '</div></div>' +
    '<div style="background:#fff;border:1px solid #e5e0d4;border-top:none;padding:14px 18px;border-radius:0 0 12px 12px;font-size:14px;line-height:1.45">' + need +
    (S.wk.length ? h3('This week') + tbl(S.wk) : '') + (notes ? h3('Reports') + notes : '') + (S.nx.length ? h3('Next week') + tbl(S.nx) : '') +
    '<p style="margin:14px 0 4px"><a href="' + esc(site()) + '" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block">Open the CRM</a></p>' +
    '<p style="font-size:11.5px;color:#6b7280;margin:10px 0 0">Read-only summary for the Owners. Routine alerts now stay in the CRM for the office; anything not handled in 48 h is texted to you once a day.</p></div></div>';
}
function textOf(m){ const n = m.needN || 0; return 'GrayCo: Your Friday update is ready — ' + n + ' thing' + (n === 1 ? '' : 's') + ' need' + (n === 1 ? 's' : '') + ' you. ' + site().replace(/^https?:\/\//, '') + '/#home'; }
/* the desktop Home card's data (Owners only; owner-weekly.js) */
function card(m){ if (!m) return null; const S = sections(m); return { ymd: m.ymd, from: m.from, to: m.to, nextTo: m.nextTo, need: m.need || [], week: S.wk, next: S.nx, notes: (m.week && m.week.notes) || [], at: m.at }; }

/* every Friday 7 AM Central: read, build, keep, send (once per Friday) */
async function gather(now){
  const c = central(now), src = {};
  let data = {}; try { data = await _D.crm(); } catch (e) { data = {}; }
  let C = null; try { C = core(); } catch (e) { C = null; }
  src.leads = Array.isArray(data.leads) ? data.leads : undefined;
  src.estimates = Array.isArray(data.estimates) ? data.estimates : undefined;
  src.projects = Array.isArray(data.projects) ? data.projects : undefined;
  src.schedule = Array.isArray(data.schedule) ? data.schedule : undefined;
  try { src.invoices = C ? C.listOf(data, ['invs', 'invoices']) : arr(data.invoices); src.isInv = C ? C.isCustomerInvoice : undefined; src.bal = C ? C.invBalance : undefined; } catch (e) {}
  let ex = {}; try { ex = await _D.kvRead(['payrollRuns', 'gc_approval_queue', 'gc_appr_ping']); } catch (e) { ex = {}; }
  src.payrollRuns = arr(ex.payrollRuns); src.queue = arr(ex.gc_approval_queue); src.came = obj(obj(ex.gc_appr_ping).came);
  let pp = {}; try { pp = await _D.people(); } catch (e) {}
  src.office = officeOf(pp.users || data.users, pp.staff);
  try { src.stash = arr(obj(await _D.kvGet(STASH)).items); } catch (e) { src.stash = []; }
  try { src.stuckLog = arr(obj(await _D.kvGet(STUCK)).log); } catch (e) { src.stuckLog = []; }
  try { src.tax = await _D.tax(c.ymd); } catch (e) { src.tax = null; }
  try { const d = await _D.kvGet('gc_company_docs'); if (Array.isArray(arr(d))) src.docs = arr(d); } catch (e) {}
  try { const X = require('./x10.js'), cfg = await _D.kvGet('gc_x10_oncall'); if (cfg) { const p = X.onCallNow(now + 4 * DAY, cfg); if (p) { const u = arr(pp.users).find(z => low(z.email) === low(p.email)); src.oncall = { title: s(u && (u.title || u.jobTitle)) ? s(u.title || u.jobTitle) + (s(p.name) ? ' — ' + s(p.name) : '') : s(p.name) }; } } } catch (e) {}
  try { src.holds = await _D.holds(); } catch (e) { src.holds = []; }
  return { src, pp };
}
async function run(o){
  o = o || {}; const now = o.now != null ? o.now : _D.now(), c = central(now), out = { ok: true, day: c.ymd };
  if (s(process.env.OWNWEEK_OFF) === '1') return Object.assign(out, { off: true });
  if (!o.force && c.wd !== 'Fri') return Object.assign(out, { skipped: 'not Friday' });
  let mine = false; await _D.kvCas(KEY, v => { const st = obj(v); if (st.sentDay === c.ymd && !o.force) return undefined; st.sentDay = c.ymd; mine = true; return st; }).catch(() => { mine = false; });
  if (!mine) return Object.assign(out, { skipped: 'already sent today' });
  const g = await gather(now), m = build(g.src, now), h = html(m);
  await _D.kvCas(KEY, v => { const st = obj(v); st.latest = m; st.sentDay = c.ymd; st.hist = arr(st.hist).concat([{ ymd: m.ymd, needN: m.needN, at: m.at }]).slice(-12); return st; }).catch(() => {});
  /* patch NOTIFYROUTE (owner 12/9, decision 3): the Friday update e-mail / push / text → Owner 1 only (by role slot; ⚙ Settings → 🔔 Who gets
     alerts can change it). Owner 2 reads it on the Home card in the CRM. */
  const own0 = arr(await _D.owners(g.pp)); let rset = null; try { rset = await _D.routing(); } catch (e) { rset = null; }
  const owners = own0.length ? uniq(require('./route.js').route('report_owner_weekly', { settings: rset, owners: own0 }).to).filter(staffEmail) : [];
  out.to = owners; out.needN = m.needN;
  if (!owners.length) return Object.assign(out, { skipped: 'no Owner set' });
  const subject = '📅 Friday update — ' + md(m.from) + ' to ' + md(m.to) + (m.needN ? ' · ' + m.needN + ' need' + (m.needN === 1 ? 's' : '') + ' you' : '');
  try { out.mail = await _D.mail(owners, subject, h); } catch (e) { out.mail = { error: s(e && e.message) }; }
  /* patch NOTIFYONCE (owner 12/10: "i only need to see notifications in one place"): the Friday update is a report (a record) — the e-mail
     only; the Home card is the in-CRM place. ⚡ notify_once OFF = e-mail + push + text, as before */
  let once = false; try { once = !!(await _D.once()); } catch (e) { once = false; }
  if (once && out.mail && out.mail.ok) { out.once = 'e-mail only (the report); the Home card in the CRM'; return out; }   /* the e-mail failed → the push / text below, as before */
  try { out.push = await _D.push(owners, { title: '📅 Your Friday update', body: m.needN ? m.needN + ' thing' + (m.needN === 1 ? '' : 's') + ' need you · open the Home card' : 'Nothing waits on you · open the Home card', url: site() + '/#home', tag: 'gc-ownweek' }); } catch (e) { out.push = { error: s(e && e.message) }; }
  const text = textOf(m);
  try { out.text = await _D.text({ type: 'friday', ownerOk: true, noAway: true, only: owners, text, body: () => text, link: site() + '/#home', thread: 'own:friday', daily: true, hold: true }); } catch (e) { out.text = { error: s(e && e.message) }; }
  return out;
}
async function latest(){ try { return obj(await _D.kvGet(KEY)).latest || null; } catch (e) { return null; } }

module.exports = { KEY, STASH, STUCK, OFFICE_BOX, OFFICE_KINDS, FRIDAY_KINDS, STUCK_MS, _D, ownerTier, officeOf, strip, route, routine, routeNow, officeTodo, stash, linesOf,
  stuckItems, stuckText, stuckTick, build, sections, html, textOf, card, gather, run, latest, central };
