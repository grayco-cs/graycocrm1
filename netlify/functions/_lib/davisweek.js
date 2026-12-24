/* ============================================================================
   GrayCo — ONE BUTTON: SEND A WEEK'S CERTIFIED PAYROLL (patch DAVISWEEK, owner 12/23: "make sure we are able to send in all documents needed for
   that week to get paid with one button").   netlify/functions/_lib/davisweek.js

   On a Davis-Bacon job, for one week: our own payroll + every sub's payroll, statement of compliance and DB-3 forms as ONE packet PDF, and that
   week's invoice / pay application when one waits in Approvals. The store and the packet are davissend.js / davisbacon.js.
     plan(data, p, week)   the panel's list (no pay numbers): items [{ id, who, own, state: ready|missing|sent|none, what, why, ask }], the bill,
                           who it goes to, what happened to the week already
     week-ask  { id }      "Ask them again": a line on THAT sub's portal card. No text, no e-mail (owner)
     week-send { pid, week, to, why, bill, seen }
         admin / office    sends it now, ONE e-mail. With a bill: the bill's own e-mail (portal.js approvalAction: every check of an approved bill)
                           takes the week along; else the packet's own e-mail. A person's press passes data-entry mode for that one e-mail
                           (pause.js davisWeekPass) and nothing else.
         the job's PM      an Approvals card for the office / admins; nothing is sent until one of them approves (then the same send)
     A paper is missing → it is not sent without a reason (kept). A second tap while it goes, or after, sends nothing.
     list(data, week)      every Davis-Bacon job with that week's state (the office's list)
   Kept in the job's own record: weeks[<week ending>] { state: sending|asked|sent, at, by, to, bill, why, missing, error } + sends[].
   ========================================================================== */
'use strict';
const A = require('./auto-common.js');
const { s, low, arr, clip, okEmail } = A;
const HOLD_MS = 4 * 60 * 1000;
function txt(v){ return Array.isArray(v) ? v.map(s) : []; }
function DB(){ return require('./davisbacon.js'); }
function DS(){ return require('./davissend.js'); }
function CQ(){ return require('./custquiet.js'); }
function no(status, error, extra){ return { status: status, out: Object.assign({ ok: false, error: error }, extra || {}) }; }
function names(L){ return L.map(function(x){ return x.who + ' (' + x.why + ')'; }).join('; '); }
/* the last payroll week that is over (Saturday itself counts) */
function lastWeek(){ const C = DB().C, t = DB().today(), w = C.weekEnd(t); return w === t ? w : C.addDays(w, -7); }
/* each week that was handed in, whichever way it went: { week: { at, by, to, bill } } + one being asked / a failed one */
function weeksOf(d){
  const o = {}, W = DB().obj(d && d.weeks); arr(d && d.sends).forEach(function(z){ const seen = {}; (z.ids || []).forEach(function(id){ const q = DB().parseId(id); if (q && !seen[q.week]) { seen[q.week] = 1; o[q.week] = { state: 'sent', at: z.at, by: z.by, to: z.to, bill: s(z.bill), without: s(z.without) }; } }); });
  Object.keys(W).forEach(function(k){ const x = W[k]; if (x.state === 'sent' && !(o[k] && o[k].at > x.at)) o[k] = { state: 'sent', at: x.at, by: x.by, to: x.to, bill: s(x.bill), without: s(x.why) }; else if (x.state === 'asked' || x.error) o[k] = Object.assign({}, o[k], x.state === 'asked' ? { askedBy: x.by, askedAt: x.at } : {}, x.error ? { error: x.error } : {}); });
  return o;
}
/* the bill that belongs to the week: one that waits in Approvals and is dated in the week or the week after (we bill when the week is over) */
async function billFor(pid, week, data){
  const B = DB(), C = B.C, S = DS(), core = A.core(), r = await core.kvListRead(core.AQ_KEY); if (!r) throw B.Err(503, 'Approvals could not be read just now — try again.');
  const from = C.addDays(week, -6), to = C.addDays(week, 7), wait = [], out = []; let more = 0;
  for (const x of arr(r.list)) { if (!S.isBill(x) || s(x.jobId) !== s(pid) || !/^(waiting|sent|scheduled|sending)$/.test(s(x.status))) continue; const day = await S.billDate(x, data); if (day < from || day > to) { if (x.status === 'waiting') more++; continue; } (x.status === 'waiting' ? wait : out).push({ x: x, day: day }); }
  const by = function(a, b){ return a.day < b.day ? 1 : -1; }; wait.sort(by); out.sort(by);
  return { card: wait.length ? wait[0].x : null, more: more + Math.max(0, wait.length - 1), sent: out.length ? { name: S.billName(out[0].x), at: s(out[0].x.sentAt || out[0].x.updatedAt), out: out[0].x.status === 'sent' } : null };
}
function billTo(data, p, x){ let t = null; if (x.kind !== 'gcp_payapp_invoice') { try { t = require('./apmail.js').atSend(data, p, x, null); } catch (e) {} } return (t && t.to.length ? t.to.concat(t.cc) : [low(x.to)].concat(txt(x.toMore).map(low), txt(x.cc).map(low))).filter(function(e, i, a){ return okEmail(e) && a.indexOf(e) === i; }); }
function nameOf(data, x){ const r = DB().subRec(data, x.subId, x.sub); return r && s(r.company || r.name) || x.sub; }
async function plan(data, p, week, clock){
  const B = DB(), C = B.C, S = DS(), w = C.weekEnd(week), J = await S.jobFor(p.id, data); if (!J || !w) return null;
  const W = S.weekOnly(await S.weeksTo(J.p, J.d, data, w, clock), w), pk = B.obj(J.d.packets), items = [];
  W.ready.forEach(function(x){ items.push({ id: x.id, who: x.own ? 'Our own payroll' : x.who, own: x.own, state: 'ready', what: x.what }); });
  W.missing.forEach(function(x){ const k = pk[(B.parseId(x.id) || {}).key]; items.push({ id: x.id, who: x.own ? 'Our own payroll' : x.who, own: x.own, state: 'missing', why: x.why, status: k ? k.status : 'none', ask: k && k.ask || null }); });
  Object.keys(pk).forEach(function(k){ const x = pk[k]; if (x.week === w && x.sent) items.push({ id: x.id, who: x.subId === B.own.OWN ? 'Our own payroll' : nameOf(data, x), own: x.subId === B.own.OWN, state: 'sent', what: 'Handed in ' + C.mdy(x.sent.at) }); });
  if (!items.some(function(x){ return x.own; })) items.push({ id: '', who: 'Our own payroll', own: true, state: 'none', what: 'Nobody of ours clocked in on this job that week' });
  items.sort(function(a, b){ return a.own !== b.own ? (a.own ? -1 : 1) : a.who < b.who ? -1 : 1; });
  return { J: J, week: w, items: items, ready: W.ready, missing: W.missing, state: B.obj(B.obj(J.d.weeks)[w]), handed: weeksOf(J.d)[w] || null };
}
function view(P, bl, data, roles){
  const st = P.J.cfg.sendTo, busy = P.state.state === 'sending' && Date.now() - Date.parse(P.state.at || 0) < HOLD_MS;
  return { ok: true, pid: s(P.J.p.id), name: s(P.J.p.name), po: s(P.J.p.autoPO || P.J.p.po), week: P.week, over: P.week <= DB().today(), items: P.items, to: { name: s(st.name), email: s(st.email) }, handed: P.handed, busy: busy, pm: !!roles.pm,
    bill: bl.card ? { id: s(bl.card.id), name: DS().billName(bl.card), to: billTo(data, P.J.p, bl.card), error: s(bl.card.lastError) } : null, billSent: bl.sent, moreBills: bl.more, needs: DB().C.needs(P.J.cfg).filter(function(x){ return x !== 'who we send it to'; }) };
}
/* ── send ── */
async function setWeek(pid, w, fn){ return DB().edit(pid, function(v){ v.weeks = DB().obj(v.weeks); const n = fn(DB().obj(v.weeks[w]), v); if (n === undefined) return undefined; v.weeks[w] = n; return 1; }); }
async function mailOut(P, to, by){   /* the packet on its own (no bill waits for this week) */
  const B = DB(), C = B.C, core = A.core(), BR = require('./brand.js'), p = P.J.p, q = { p: p, d: P.J.d, cfg: P.J.cfg, bill: 'Week ending ' + C.mdy(P.week), ready: P.ready, missing: P.missing, cc: '' };
  if (!s(process.env.RESEND_API_KEY)) return { ok: false, error: 'E-mail is not set up on Netlify (RESEND_API_KEY).' };
  const F = await DS().bundle(q, to); if (!F.ok) return F;
  const nm = s(P.J.cfg.sendTo.name), li = function(L, f){ return L.length ? '<ul style="margin:6px 0 12px;padding-left:20px">' + L.map(function(x){ return '<li>' + core.esc(f(x)) + '</li>'; }).join('') + '</ul>' : ''; };
  let html = '<p>Hello' + (nm ? ' ' + core.esc(nm) : '') + ',</p><p>Attached is the certified payroll for the week ending <b>' + C.mdy(P.week) + '</b> on ' + core.esc(B.projectLine(p)) + (s(P.J.cfg.contractNo) ? ' (contract ' + core.esc(P.J.cfg.contractNo) + ')' : '') + ':</p>' + li(P.ready, function(x){ return (x.own ? 'GrayCo Construction Services' : x.who) + (x.nowork ? ': no work this week' : ': payroll and statement of compliance'); }) + (P.missing.length ? '<p>To follow:</p>' + li(P.missing, function(x){ return x.own ? 'GrayCo Construction Services' : x.who; }) : '') + '<p>Please reply to this e-mail if anything else is needed.</p>';
  try { html = await BR.shellFor(html, { email: BR.billingEmail(), name: 'GrayCo Billing' }); } catch (e) {}
  const m = { from: BR.billingFrom(), reply_to: BR.billingEmail(), to: [to], subject: 'Certified payroll, week ending ' + C.mdy(P.week) + ' - ' + B.projectLine(p) + (s(P.J.cfg.contractNo) ? ' - contract ' + P.J.cfg.contractNo : ''), html: html, attachments: F.files };
  try { const dj = await core.crmData(false), CB = require('./cobrand.js'); CB.apply(m, CB.info(p, dj.gc_companies)); } catch (e) {}
  let r = null; try { r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + s(process.env.RESEND_API_KEY), 'Content-Type': 'application/json' }, body: JSON.stringify(m) }); } catch (e) { return { ok: false, error: 'The e-mail did not go out (no answer). Nothing was marked — try again.' }; }
  if (!r.ok) return { ok: false, error: (require('./personwall.js').capped(r) || {}).error || 'The e-mail did not go out (' + r.status + '). Nothing was marked — try again.' };
  const h = function(k){ try { return s(r.headers.get(k)); } catch (e) { return ''; } }; if (h('x-gc-contact-off')) return { ok: false, error: 'E-mail to ' + to + ' is switched off in the CRM, so it was not sent.' };
  if (h('x-gc-held') || !(await DS().left(r))) return { ok: false, error: 'It was held, not sent' + (h('x-gc-mass') ? ' (the same message went to many people — see Approvals)' : h('x-gc-paused') ? ' (data-entry mode)' : '') + '. Nothing was marked.' };
  let ref = ''; try { ref = (await B.D.store(F.buf)).ref; } catch (e) {}
  await DS().mark(p.id, F.ids, { to: to, bill: '', by: by, how: 'for the week ending ' + C.mdy(P.week), name: F.name, ref: ref, week: P.week, why: P.why }); return { ok: true };
}
/* the real send. b = { week, to, why, bill: true|false, seen: [missing ids on the panel] } */
async function send(data, p, b, who, roles, o){
  const B = DB(), C = B.C, by = clip(s(who.name) || low(who.email), 80) + (o && o.askedBy ? ' (asked by ' + o.askedBy + ')' : ''), P = await plan(data, p, b.week); if (!P) return no(404, 'That job has no Davis-Bacon payroll.');
  if (P.week > B.today()) return no(400, 'That week is not over yet.');
  const to = low(b.to) || low(P.J.cfg.sendTo.email), why = clip(b.why, 300); if (!okEmail(to)) return no(400, 'Type the e-mail address it goes to.', { needTo: true });
  const bl = await billFor(p.id, P.week, data), bill = b.bill === false ? null : bl.card;
  if (!P.ready.length && !(bill && P.missing.length)) { if (P.handed && P.handed.state === 'sent' && !P.missing.length) return { status: 200, out: { ok: true, already: true, handed: P.handed } }; return no(409, 'Nothing for this week is in yet, so there is nothing to send.'); }
  if (Array.isArray(b.seen)) { const seen = txt(b.seen), nw = P.missing.filter(function(x){ return seen.indexOf(x.id) < 0; }); if (nw.length) return no(409, 'Something changed since you opened this: ' + names(nw) + '. Look again.', { changed: true }); }
  if (P.missing.length && why.length < 3) return no(400, 'Still missing: ' + names(P.missing) + '. Type why it goes without them.', { needWhy: true });
  if (!roles.admin && !roles.office) return askOffice(P, p, { to: to, why: why, bill: !!bill, billName: bill ? DS().billName(bill) : '' }, who);
  /* one at a time: a double tap, or two people */
  const at = B.nowIso(); let mine = false, was = null; await setWeek(p.id, P.week, function(x, v){ mine = false; if (x.state === 'sending' && Date.now() - Date.parse(x.at || 0) < HOLD_MS) return undefined;
    if (P.ready.some(function(r){ const k = B.obj(v.packets)[(B.parseId(r.id) || {}).key]; return !k || !!k.sent || k.status === 'back'; })) return undefined;   /* the other tap was faster */
    was = x; if (!s(C.cfgOf(p).sendTo && C.cfgOf(p).sendTo.email)) v.sendTo = { name: clip(b.toName, 80) || s(B.obj(v.sendTo).name), email: to }; mine = true; return { state: 'sending', at: at, by: by, to: to, n: x.n }; });
  if (!mine) return no(409, 'It is being sent, or was just sent. Look again.', { busy: true, changed: true });
  let r = null; const K = { week: P.week, bill: bill ? s(bill.id) : '', to: to, by: by, at: at, why: why, left: 1 }; P.why = why;
  try { r = await CQ().byPerson(function(){ return CQ().run('manual', async function(){
      if (!bill) return mailOut(P, to, by);
      const a = await A.core().approvalAction({ op: 'approve', id: s(bill.id) }, who), x = (a && a.out) || {}; if (x.ok && x.sent) return { ok: true, bill: DS().billName(bill), to: billTo(data, p, bill).concat([to]).filter(function(e, i, l){ return l.indexOf(e) === i; }).join(', ') };
      return { ok: false, error: x.ok ? 'The ' + DS().billName(bill) + ' was not sent (' + (s(x.say) || 'held') + ').' : s(x.error) || 'The bill did not go out.', billProblem: true };
    }, { davisWeek: K }); }); } catch (e) { r = { ok: false, error: 'It did not go out (' + clip(e && e.message, 100) + ').' }; }
  await setWeek(p.id, P.week, function(x, v){ if (x.state !== 'sending' || x.at !== at) return undefined; if (!r.ok) return Object.assign({}, was && was.state === 'sent' ? was : {}, was && was.state === 'asked' && !(o && o.askedBy) ? was : {}, { n: x.n, error: clip(r.error, 200), errorAt: B.nowIso() }); if (P.missing.length) B.logIt(v, 'Week ending ' + C.mdy(P.week) + ' sent WITHOUT ' + names(P.missing) + ' — ' + why, by); return { state: 'sent', n: x.n, at: B.nowIso(), by: by, to: r.to || to, bill: s(r.bill), why: why, missing: P.missing.map(function(x){ return x.who; }) }; });
  if (!r.ok) return no(502, r.error, { billProblem: r.billProblem === true });
  try { await B.D.resolve(cardKey(p.id, P.week, was && was.n), 'done', 'Sent by ' + by, by); } catch (e) {}
  return { status: 200, out: { ok: true, sent: true, handed: { state: 'sent', at: B.nowIso(), by: by, to: r.to || to, bill: s(r.bill) } } };
}
function cardKey(pid, w, n){ return 'davisweek:' + s(pid) + ':' + w + ':' + (n || 1); }
/* the job's PM pressed it: the office or an admin says yes in Approvals, then it goes */
async function askOffice(P, p, q, who){
  const B = DB(), C = B.C, by = clip(s(who.name) || low(who.email), 80); let n = 0, there = null;
  await setWeek(p.id, P.week, function(x){ if (x.state === 'asked' || x.state === 'sending') { there = x; return undefined; } n = (x.n || 0) + 1; return { state: 'asked', at: B.nowIso(), by: by, email: low(who.email), to: q.to, why: q.why, n: n }; });
  if (there) return { status: 200, out: { ok: true, waiting: true, already: true, by: s(there.by) } };
  const c = await B.D.card({ key: cardKey(p.id, P.week, n), kind: 'davis_week', risk: 'high', title: 'Send the certified payroll, week ending ' + C.mdy(P.week) + (q.billName ? ' + ' + q.billName : ''), sub: s(p.autoPO || p.po) + ' ' + s(p.name) + (P.missing.length ? ' · without ' + P.missing.map(function(x){ return x.who; }).join(', ') : ''), jobId: s(p.id), roles: ['admin', 'office'],
    onApprove: 'E-mails it to ' + q.to + (P.missing.length ? '. Missing: ' + names(P.missing) + '. Why: ' + q.why : ''), where: 'Davis-Bacon on the job', link: '#davisweek=' + encodeURIComponent(s(p.id) + '|' + P.week), handler: 'davisbacon.js', meta: { pid: s(p.id), week: P.week, to: q.to, why: q.why, bill: q.bill, seen: P.missing.map(function(x){ return x.id; }), askedBy: by } });
  if (!c || c.ok === false) { await setWeek(p.id, P.week, function(x){ return { n: x.n }; }); return no(502, 'It could not be put in Approvals — try again.'); }
  return { status: 200, out: { ok: true, waiting: true } };
}
async function onInboxDecision(card, dec, who){
  const m = DB().obj(card && card.meta), B = DB(); if (dec !== 'approved' && dec !== 'rejected') return { ok: true };
  if (dec === 'rejected' || (card && card.noSend)) { await setWeek(m.pid, m.week, function(x){ return x.state === 'asked' ? { n: x.n, error: 'The office did not send it' + (s(card.why) ? ': ' + clip(card.why, 160) : '') + '.' } : undefined; }); return { ok: true }; }
  const admin = require('./staff-role.js').isAdmin(who); let office = false; try { office = !admin && await require('./office-access.js').officeOrAdmin(who); } catch (e) {} if (!admin && !office) return { ok: false, error: 'The office or an admin sends it.' };
  const data = await B.fullData(), p = arr(data.projects).find(function(x){ return s(x.id) === s(m.pid); }); if (!p) return { ok: false, error: 'That job is not there.' };
  const r = await send(data, p, { week: m.week, to: m.to, why: m.why, bill: m.bill, seen: m.seen }, who || {}, { admin: admin, office: office }, { askedBy: s(m.askedBy) });
  if (!r.out.ok || r.out.already) await setWeek(m.pid, m.week, function(x){ return x.state === 'asked' ? { n: x.n, error: r.out.ok ? undefined : 'Approved, but not sent: ' + r.out.error } : undefined; });   /* already = it went with a bill meanwhile */
  return r.out;
}
/* ── ask again: that sub's portal only ── */
async function ask(data, p, b, who){
  const B = DB(), q = B.parseId(b.id), sb = q && q.pid === s(p.id) ? B.subsOn(p, data).find(function(x){ return x.id === q.subId; }) : null; if (!sb) return no(404, 'That sub is not on this job.');
  const by = clip(s(who.name) || low(who.email), 80); if (q.week > B.C.weekEnd(B.today())) return no(400, 'That week has not started.'); await B.open(p.id, sb, q.week, by); let done = null, st = '';
  await B.edit(p.id, function(v){ const x = v.packets[q.key]; done = null; st = x ? x.status : ''; if (!x || !/^(open|draft|back)$/.test(x.status)) return undefined; x.ask = done = { at: B.nowIso(), by: by, n: ((x.ask || {}).n || 0) + 1 }; B.logIt(v, 'Asked ' + x.sub + ' again for week ending ' + q.week + ' (portal only)', by); return 1; });
  return done ? { status: 200, out: { ok: true, ask: done } } : no(409, 'That payroll is ' + B.C.statusWord(st) + ' now.');
}
async function staff(b, who, roles, data, p){
  const op = s(b.op); if (op === 'week-ask') return ask(data, p, b, who); if (op === 'week-send') return send(data, p, b, who, roles);
  const P = await plan(data, p, b.week || lastWeek()); if (!P) return no(404, 'That job has no Davis-Bacon payroll.'); return { status: 200, out: view(P, await billFor(p.id, P.week, data), data, roles) };
}
/* ── every Davis-Bacon job, one week ── */
async function list(b, data){
  const B = DB(), C = B.C, L = lastWeek(), w = b.week ? C.weekEnd(b.week) : L, wk = !w || w > C.weekEnd(B.today()) ? L : w, jobs = await B.dbJobs(data), out = []; let clock = null; try { clock = await B.own.load(); } catch (e) {}
  for (const j of jobs) { const P = await plan(data, j.p, wk, clock); if (!P) continue; const wait = P.items.filter(function(x){ return x.state === 'missing'; }), went = P.items.some(function(x){ return x.state === 'sent'; }) || !!(P.handed && P.handed.state === 'sent');
    out.push({ pid: s(j.p.id), name: s(j.p.name), po: s(j.p.autoPO || j.p.po), pm: s(j.p.pm), state: !P.ready.length && went ? 'handed' : P.state.state === 'asked' ? 'asked' : wait.length ? 'waiting' : P.ready.length ? 'ready' : 'none', waiting: wait.map(function(x){ return { id: x.id, who: x.who, why: x.why }; }), ready: P.ready.length, handed: P.handed }); }
  const R = { waiting: 0, ready: 1, asked: 2, handed: 3, none: 4 }; out.sort(function(a, z){ return R[a.state] - R[z.state] || (a.name < z.name ? -1 : 1); });
  return { status: 200, out: { ok: true, week: wk, last: L, jobs: out } };
}
module.exports = { plan, send, staff, list, onInboxDecision, weeksOf, lastWeek, billFor };
