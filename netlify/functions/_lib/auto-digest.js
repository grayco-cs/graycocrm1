/* netlify/functions/_lib/auto-digest.js — patch AUTO-DIGEST: the 7 AM approvals digest (owner: "automate it as much as
   possible with only approvals"). Every morning except Sunday, each person who has approvals waiting gets ONE e-mail and
   one phone push listing them. Each line is a link that opens that exact item in the CRM (#appr=<id>) — the CRM asks for
   the usual sign-in, and the approval is given there, never from the e-mail. Who gets what is the approvals list's
   own rule (and in its order: 🔴 ASAP, 🟠 Soon, ⚪ Routine, newest first — _lib/appr-order.js): the job's PM for a PM step; Owner 1 and Owner 2 for an admin step (and the office too when the item lets the
   office approve, or it waited 24 hours); PM-step items and job costs not yet hers are one
   "N waiting on PMs — optional" line for the office (patch APOFFICE2); JOB COSTS (sub invoices, job expenses) to the job's PM, then the office after 24 h
   (or at once with no PM) — an admin only as that job's PM (patch SUBINV); payroll runs waiting on an admin.
   Staff only (every address @grayco-cs.com), so data-entry mode lets it through. */
'use strict';
const A = require('./auto-common.js');
const { s, low, arr, usd, esc, clip, staffEmail } = A;
const MAX = 40;
let AO = null; try { AO = require('./appr-order.js'); } catch (e) {}   /* patch APPRORDER: the same order as the CRM (ASAP, Soon, Routine; newest first) */
function order(list, now){
  if (!AO) return list;
  return AO.sort(list.map(function(it){ return Object.assign({}, it.raw || {}, { __it: it }); }), now).map(function(x){ const it = x.__it; it.tier = AO.tierOf(x, now).label; return it; });
}
function pingsOn(){ return s(process.env.APPR_PING_OFF) !== '1'; }   /* APPRONCE */
function line(it){ return '<li style="margin:4px 0">' + (it.tier ? '<span style="font-size:12px">' + esc(it.tier) + '</span> ' : '') + '<a href="' + esc(it.link) + '" style="color:#0F1D2F;font-weight:bold">' + esc(clip(it.title, 140)) + '</a>' + (it.sub ? ' <span style="color:#55626F">— ' + esc(it.sub) + '</span>' : '') + '</li>'; }
/* patch SUBPHOTOS: who has what waiting (the digest's own rule) — also used by the 12 PM reminder (_lib/appr-noon.js) */
/* patch PAYTODO2 (owner 12/29: "owner 2 gets them"): whoever holds Owner 2 (Team roles); nobody → every admin, as before */
async function ownerTwo(admins){ try { const o = (await require('./smsalert.js').loadOwners()).find(x => x && x.slot === 2), e = low(o && o.email); if (e && admins.map(low).indexOf(e) >= 0) return [e]; } catch (e) {} return admins; }
async function collect(now){
  const C = A.core();
  const data = await C.crmData(true);
  const cur = await C.kvListRead(C.AQ_KEY);
  const extra = await C.kvRead(['gc_sub_approvals', 'gc_expense_approvals', 'payrollRuns', 'gc_apx_decided_approvals']);
  const gone = require('./apprclear.js').gone(arr(extra.gc_apx_decided_approvals));   /* patch BIDASK: a card somebody deleted for the team is in nobody's reminder */
  const admins0 = C.adminEmails(data).filter(staffEmail), office = C.officeEmails(data).filter(staffEmail);
  /* NOTIFYPROF: "Approvals they handle" on each employee's profile — every queue defaults to today's role rule exactly; a ✓ adds a person,
     a ✗ takes them off (_lib/notifyprefs.js) */
  let NPW = null, NP = null; try { NP = require('./notifyprefs.js'); NPW = await NP.duties(); } catch (e) { NPW = null; }
  const duty = function(id, base){ return NPW ? NP.dutyList(NPW, id, base).filter(staffEmail) : base; };
  const pmTakes = function(e){ return NPW ? NP.pmDuty(NPW, e) : true; };
  const admins = duty('admin', admins0), officeCust = duty('cust', office), officeCosts = duty('costs', office), two = await ownerTwo(admins0), payrollTo = duty('payroll', two), pmFallback = admins;   /* patch PAYTODO2: payroll reminders are Owner 2's */
  const users = arr(data.users), byName = {};
  users.forEach(function(u){ if (u && u.name && staffEmail(u.email)) byName[low(u.name)] = low(u.email); });
  const nameOf = {}; users.forEach(function(u){ if (u && staffEmail(u.email)) nameOf[low(u.email)] = s(u.name); });
  const box = {}, opt = {};   /* patch APOFFICE2: per office person, how many wait on a PM (optional for the office) */
  const optional = function(){ office.forEach(function(e){ opt[e] = (opt[e] || 0) + 1; }); };
  const mineOf = require('./apprsee.js').forPeople(data, { admins: admins0, office: office });   /* patch APPRSAFE: no amount for somebody who sees none */
  const add = function(email, it){ email = low(email); if (!staffEmail(email)) return; it = mineOf(email, it); const l = (box[email] = box[email] || []); if (l.indexOf(it) < 0) l.push(it); };   /* patch APOFFICE: once per person */
  const base = A.crmBase();
  const OK4 = require('./office-kinds.js');
  /* patch NOTIFYROUTE (owner 12/9, decision 4c): the money items (a sub / supplier invoice, a change order, a payment) with their amount —
     apprping.js tells the Owners about one at or above the big-money amount (⚙ Settings → 🔔 Who gets alerts) */
  const money = [], mKeys = {};
  const moneyAdd = function(it, amt){ const a = A.num(amt); if (!(a > 0) || mKeys[it.key]) return; mKeys[it.key] = 1; it.amt = a; money.push(it); };
  const moneyKind = function(x){ return require('./ownrules.js').isCoKind(x) || /sub_?inv|supplier|vendor_?bill|bill_?pay|payment|pay_?app|check_?sign|sign_?check|change.?order/i.test(s(x.kind) + ' ' + s(x.type)); };
  const amtOf = function(x){ const m = x.meta || {}; const l = [m.amount, x.amount, m.total, x.total, m.amt, x.amt]; for (let i = 0; i < l.length; i++) { if (l[i] != null && l[i] !== '' && A.num(l[i]) > 0) return l[i]; } return 0; };
  (cur ? cur.list : []).forEach(function(x){
    if (!x || x.status !== 'waiting' || require('./mktpost.js').isPost(x) /* patch MKTEITHER: posts have their own one notice a day */) return;
    const it = { key: 'ap2:' + s(x.id), title: s(x.title) || s(x.kind), sub: s(x.jobName), link: base + '/#appr=' + encodeURIComponent(s(x.id)), raw: x };   /* AWAY: key = the CRM's approval key */
    if (moneyKind(x)) moneyAdd(it, amtOf(x));   /* NOTIFYROUTE */
    const offK = OK4.isOfficeKind(x), adminOnly = OK4.isAdminOnly(x);   /* patch APOFFICE4: a customer-facing kind is the office's own at once, any step; money / permission kinds never */
    /* patch OFFICEOWN: told = the one who can act. A card on its PM's step is the PM's (the office is refused there unless that PM lets it, or it is
       the office's own kind); a card saved without pmEmail still names its holder */
    const own31 = !!(x.meta && x.meta.officeOwn === true) || require('./apprslim.js').officeBasic(x), pmEm = s(x.pmEmail) || s(x.holder && x.holder.email);
    const pmHas = x.step === 'pm' && Array.isArray(x.chain) && x.chain.length > 0 && x.officeMay !== true && !own31 && staffEmail(pmEm) && pmTakes(pmEm);
    if (offK && !pmHas) officeCust.forEach(function(e){ add(e, it); });
    if (own31 && officeCust.length && x.meta && x.meta.officeOwn === true) return;   /* the office's, not the owners' */
    /* owner 12/21: "admin definitely doesn't approve basic office type things": with somebody in the office, those are never an admin's */
    if (offK && officeCust.length && require('./apprslim.js').officeBasic(x) && (x.step !== 'pm' || !staffEmail(x.pmEmail) || !pmTakes(x.pmEmail) || admins.some(function(e){ return low(e) === low(x.pmEmail); }))) return;
    const coK = require('./ownrules.js').isCoKind(x);   /* patch OWNRULES (owner 12/9): a change order is the PM's, else the office's — never an Owner's */
    if (coK && x.step !== 'pm') { if (!offK) office.forEach(function(e){ add(e, it); }); return; }
    if (x.step === 'pm') { if (staffEmail(pmEm) && pmTakes(pmEm)) add(pmEm, it); else (coK ? office : pmFallback).forEach(function(e){ add(e, it); }); if (!offK && !adminOnly) optional(); return; }   /* patch APOFFICE2: the office may take the PM step at once — one count line, not in her list */
    (/^(pay_draft|pay_week|clockout_review)$/.test(s(x.kind)) ? payrollTo : admins).forEach(function(e){ add(e, it); });
    const esc24 = x.escalated || (Date.parse(x.adminSince || x.createdAt || 0) && now - Date.parse(x.adminSince || x.createdAt) >= (C.portalSide && C.portalSide(x) ? 48 : 24) * 3600e3);   /* PORTAL48: portal-side items wait 48 h for an admin */
    if (!adminOnly && (x.officeOk === true || esc24)) office.forEach(function(e){ add(e, it); });
  });
  /* patch SUBINV (owner 10/27): JOB COSTS (sub invoices, job expenses / receipts) go to the job's PM; after 24 hours without
     the PM — or at once when the job has no PM — to the OFFICE. An admin gets one only as that job's PM — never as the extra / default approver. */
  const jobCost = function(pmName, since, it, lateMs){   /* patch MONEYREVIEW (owner 12/14): a SUB BILL moves to the office after 48 h (lateMs); expenses keep 24 h */
    const e0 = byName[low(pmName)], e = e0 && pmTakes(e0) ? e0 : '', late = since && now - since >= (lateMs || 24 * 3600e3);
    if (e) add(e, it);
    if (!e || late) officeCosts.forEach(function(x){ add(x, it); }); else optional();   /* patch APOFFICE2: sooner = optional for the office (a count line) */
  };
  /* patch EXPJOB (12/22, a PM's screenshot): a cost card says which job it is on (name + PO) — "Materials" alone told them nothing */
  const jobBy = {}; arr(data.projects).forEach(function(p){ if (p && p.id != null) jobBy[s(p.id)] = p; });
  const jobLine = function(pid, name){ const p = jobBy[s(pid)]; return p ? '🏗 ' + clip(p.name || p.address || 'Job', 70) + (p.autoPO || p.po ? ' · PO ' + s(p.autoPO || p.po) : '') : s(name); };
  arr(extra.gc_sub_approvals).forEach(function(a){
    if (!a || a.status !== 'pending_pm' || gone('sub:' + s(a.id || a.invId), 'sub', a)) return;
    const it = { key: 'sub:' + s(a.id || a.invId), title: '👷 Sub invoice ' + usd(a.amt) + ' from ' + (s(a.sub) || 'a sub'), sub: jobLine(a.pid || a.jobId, a.jobName) || '⚠ no job yet', pid: s(a.pid || a.jobId), link: base + '/#apx=' + encodeURIComponent('sub:' + s(a.id || a.invId)),   /* AWAY: opens that one */ raw: { kind: 'sub_invoice', urgency: a.urgency, createdAt: a.createdAt } };
    jobCost(a.pmName, +a.createdAt || Date.parse(a.createdAt) || 0, it, 48 * 3600e3);
    moneyAdd(it, a.amt);   /* NOTIFYROUTE */
  });
  arr(extra.gc_expense_approvals).forEach(function(a){
    if (!a || (a.status !== 'pending_pm' && a.status !== 'escalated') || gone('exp:' + s(a.expId || a.id), 'exp', a)) return;
    const it = { key: 'exp:' + s(a.expId || a.id), title: '🧾 Job expense ' + usd(a.amount) + (a.payee ? ' — ' + s(a.payee) : ''), sub: (jobLine(a.jobId, a.jobName) || '⚠ no job yet') + (a.desc ? ' — ' + s(a.desc) : ''), pid: s(a.jobId), link: base + '/#apx=' + encodeURIComponent('exp:' + s(a.expId || a.id)),   /* AWAY */ raw: { kind: 'expense', createdAt: a.enteredAt } };
    jobCost(a.status === 'escalated' ? '' : a.pm, Date.parse(a.enteredAt) || 0, it);
    moneyAdd(it, a.amount);   /* NOTIFYROUTE: a supplier's bill / job expense */
  });
  arr(extra.payrollRuns).forEach(function(r){
    if (!r || r.status !== 'pending' || gone('pay:' + s(r.id), 'pay')) return;
    const n = arr(r.lines).filter(function(L){ return L && L.status !== 'denied'; }).length;
    const it = { key: 'pay:' + s(r.id), title: '💵 Payroll for ' + s(r.payDate) + ' — ' + n + ' check' + (n === 1 ? '' : 's') + ', net ' + usd(r.totals && r.totals.net), sub: r.auto ? 'made by itself on Thursday' : '', link: base + '/#apx=' + encodeURIComponent('pay:' + s(r.id)),   /* AWAY */ raw: { kind: 'payroll_run', meta: { urgency: 'soon' }, createdAt: r.submittedAt || r.createdAt } };
    payrollTo.forEach(function(e){ add(e, it); });
  });
  /* patch APPRINBOX: the rest of the ONE feed — server cards (_lib/apprinbox.js addCard), the CRM page's approvals kept on the server,
     CompanyCam review, lead holds, money-intake rows — routed by role (apprinbox.js routeCard) */
  try { const ex = await require('./apprinbox.js').extraItems(data, now); ex.forEach(function(e){ arr(e.to).forEach(function(m){ add(m, Object.assign({ link: base + '/#inbox=' + encodeURIComponent(e.it.key) }, e.it)); }); }); } catch (e) {}
  /* AWAY: an admin on 🏖 Away gets nothing (the 7 AM digest, the 12 PM reminder, the 5-minute pings); what waited on them
     alone goes to their cover — "any admin" items the other admin has already (_lib/away.js routeBox) */
  let awayMap = {}; try { awayMap = await require('./away.js').activeNow(now); } catch (e) {}
  const routed = Object.keys(awayMap).length ? require('./away.js').routeBox(box, awayMap) : box;
  Object.keys(awayMap).forEach(function(e){ delete opt[e]; });
  return { box: routed, opt: opt, nameOf: nameOf, base: base, data: data, away: awayMap, money: money };
}
/* patch SUBPHOTOS: the one line at the top of the digest — how many approvals wait and the link to 📋 Approvals */
function apprLine(n, base){
  return '<p style="font-size:15px;margin:0 0 10px"><b>📋 ' + n + ' approval' + (n === 1 ? '' : 's') + ' waiting.</b> <a href="' + esc(base + '/#approvals') + '" style="color:#0F1D2F;font-weight:bold">Open 📋 Approvals</a></p>';
}
async function run(opts){
  opts = opts || {};
  await A.loadStaff();   /* patch OFFICEFIX: staff = @grayco-cs.com or a gc_staff staff e-mail (the Marketing Manager) */
  const C = A.core(), now = opts.now != null ? opts.now : Date.now(), c = A.central(now);
  if (c.wd === 'Sun') return { ok: true, skipped: 'Sunday' };
  const got = await collect(now), box = got.box, opt = got.opt, nameOf = got.nameOf, base = got.base;
  const rep = { ok: true, people: 0, mailed: 0, pushed: 0, items: 0 };
  /* OWNWEEK (owner 12/9: "No approval texts or pushes to Owners … no 8 AM reminder"): an Owner (owners.js admins(), by role) gets no
     morning digest — the ✅ Approvals page / badge and the Friday update; the office gets no text (its e-mail digest stays) */
  let own = {}, offc = {}; try { const P = await require('./smsalert.js')._D.people(); require('./owners.js').admins(P && P.users, P && P.staff).forEach(function(x){ own[low(x.email)] = true; }); require('./smsalert.js')._r.officeEmails(P).forEach(function(e){ offc[low(e)] = true; }); } catch (e) { own = {}; }
  /* patch NOTIFYROUTE (owner 12/9, decision 4b): approvals waiting on an Owner → ONE 7 AM digest (e-mail + push, never a text, never one
     per item — apprping.js does not ping Owners). ⚙ Settings → 🔔 Who gets alerts → "Approvals waiting on an Owner": digest (default) /
     in the CRM only. Two Owners' digests: a mailbox read on the other Owner's phone gets one copy (route.js collapse). */
  let ownDigest = false, ownKeep = {};
  try { const R = require('./route.js'), set = await R.settings(); ownDigest = R.targetOf('approval_owner', set) === 'digest';
    if (ownDigest) { let ol = []; try { ol = await require('./smsalert.js').loadOwners(); } catch (e) { ol = []; }
      R.collapse(Object.keys(box).filter(function(e){ return own[low(e)]; }), { settings: set, owners: ol }, set).forEach(function(e){ ownKeep[low(e)] = true; }); } } catch (e) { ownDigest = false; }
  for (const email of Object.keys(box)) {
    if (own[low(email)] && !(ownDigest && ownKeep[low(email)])) { rep.owners = (rep.owners || 0) + 1; continue; }
    const isOwn = !!own[low(email)];
    const list = order(box[email], now); rep.people++; rep.items += list.length;
    const optLine = opt[email] ? '<p style="font-size:13px;color:#55626F">👷 ' + opt[email] + ' waiting on PMs — optional for you (✅ Approvals → <b>👷 PM approvals</b>).</p>' : '';   /* patch APOFFICE2 */
    const subject = '✅ ' + list.length + ' approval' + (list.length === 1 ? '' : 's') + ' waiting on you — GrayCo CRM';
    const html = A.shell('Good morning' + (nameOf[email] ? ', ' + nameOf[email].split(' ')[0] : '') + ' — ' + list.length + ' waiting on you',
      apprLine(list.length, base) + '<p>Tap one to open it in the CRM (you may be asked to sign in). Nothing is approved from this e-mail.</p><ul style="padding-left:18px">' + list.slice(0, MAX).map(line).join('') + '</ul>' + optLine +
      (list.length > MAX ? '<p>+' + (list.length - MAX) + ' more in the CRM.</p>' : '') +
      '<p style="font-size:13px;color:#55626F">Routine ones (payment reminders, appointment reminders, waiver requests to known subs) can be approved together in the CRM: ✅ Approvals → <b>Approve all routine</b>.</p>' +
      '<p><a href="' + esc(base + '/#approvals') + '">Open my approvals</a></p>');
    /* APPRONCE (owner 11/19: "I don't need 3 reminders"): while the 5-minute approval pings are on, the morning reminder is their ONE 8 AM
       "Still waiting on you" text (_lib/apprping.js) — this digest no longer texts; someone who gets texts gets nothing more from it */
    if (isOwn) { rep.ownerDigests = (rep.ownerDigests || 0) + 1; }   /* NOTIFYROUTE: an Owner's digest is e-mail + push only (no text) */
    else if (pingsOn()) { let tb = false; try { tb = await require('./smsalert.js').textable(email); } catch (e) { tb = false; } if (tb) { rep.leftToPing = (rep.leftToPing || 0) + 1; continue; } }
    else if (!offc[low(email)]) { let tx = 0; try { const c = await require('./smsalert.js').approvals(email, list.length); tx = c.sent || 0; rep.texted = (rep.texted || 0) + tx; } catch (e) {}   /* patch SMSALERT: one text a day at most */
      if (tx) continue; }   /* TEXTFIRST (owner 11/10: "one or the other … text, not e-mails"): texted → no e-mail / push too */
    const m = await A.staffMail(email, subject, html, { now: now }); if (m.ok) rep.mailed++;   /* QUIET: the run's clock */
    try { const p = await C.pushTo([email], { title: subject.replace(' — GrayCo CRM', ''), body: list.slice(0, 3).map(function(x){ return clip(x.title, 60); }).join(' · '), tag: 'gc-digest' }); rep.pushed += p.sent || 0; } catch (e) {}
  }
  return rep;
}
module.exports = { run, collect, apprLine, order };
