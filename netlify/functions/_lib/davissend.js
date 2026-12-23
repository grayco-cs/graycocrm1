/* ============================================================================
   GrayCo — CERTIFIED PAYROLL GOES WITH THE BILL (patch DAVIS, owner 12/23).   netlify/functions/_lib/davissend.js

   A pay app / invoice card on a Davis-Bacon job: every OK'd payroll (ours + the subs'; the subs' lien waivers stay on the job, they show what we pay) up to the bill's date that
   has not gone out yet is added to that bill's own e-mail as ONE packet PDF. Nothing here sends: portal.js aqSend0 / gcp.js onApproved
   (the approved card) ask attach() for the files and tell done() after the e-mail really left.
     plan(item)            { ready: [{ id, week, who, what }], missing: [{ id, week, who, why }], choice, block, to, cc }   — no pay numbers
     choose(item, go, who) a week is missing: a person picks 'ready' (send what we have) or 'none' (send without payroll papers). It covers
                           exactly the weeks named then; a newly missing week asks again. Nobody picks → the bill waits.
     done(...)             marks each packet sent { at, to, bill } — it is never added to another bill (a corrected one goes again)
   Only on Davis-Bacon jobs. Kept in the job's own record (gc_davis:<job>): sends[], choices{}.
   ========================================================================== */
'use strict';
const A = require('./auto-common.js');
const { s, low, arr, clip, okEmail } = A;
function list(v){ return Array.isArray(v) ? v : []; }   /* arr() keeps records only; this is for plain text lists */
function DB(){ return require('./davisbacon.js'); }
/* the one-button week send running right now (custquiet meta { davisWeek }, _lib/davisweek.js): its bill takes exactly that week along */
function pressed(){ try { const c = require('./custquiet.js').ctx(); return c && c.meta && c.meta.davisWeek || null; } catch (e) { return null; } }
function weekOnly(W, week){ const f = function(x){ return x.week === week; }; return { ready: W.ready.filter(f), missing: W.missing.filter(f) }; }
const BILL = /^(invoice|final_invoice|pay_app|gcp_payapp_invoice)$/, MAX = 20 * 1024 * 1024;
const D = {
  card: async function(id){ const C = A.core(), r = await C.kvListRead(C.AQ_KEY); return r ? r.list.find(function(x){ return x && s(x.id) === s(id); }) || null : null; },
  file: function(ref, name){ return require('./gcp.js').fileAttachment(ref, name); },
  payapp: async function(pid, id){ const st = await require('./gcp.js').jobState(pid); return arr(st && st.payapps).find(function(x){ return s(x.id) === s(id); }) || null; }
};
function isBill(item){ return !!item && BILL.test(s(item.kind)) && !!s(item.jobId); }
function billName(item){ const m = item.meta || {}; if (/pay_?app/.test(item.kind)) { const n = s(m.number) || (/#\s?([\w-]+)/.exec(s(item.title) + ' ' + s(item.subject)) || [])[1]; return 'Pay application' + (n ? ' #' + n : ''); } return 'Invoice' + (s(m.invoiceNumber) ? ' #' + s(m.invoiceNumber) : ''); }
/* the last day in a typed period ("12/01/2026 – 12/31/2026", "2026-12-01 to 2026-12-31") */
function lastDay(t){ const o = []; s(t).replace(/(\d{4})-(\d{2})-(\d{2})/g, function(m){ o.push(m); return ' '; }).replace(/(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/g, function(m, a, b, y){ o.push((y.length === 2 ? '20' + y : y) + '-' + ('0' + a).slice(-2) + '-' + ('0' + b).slice(-2)); return ' '; }); return o.sort().pop() || ''; }
async function billDate(item, data){
  const C = DB().C, m = item.meta || {}; let d = '';
  if (s(m.invoiceId)) { const r = [].concat(arr(data.invs), arr(data.invoices)).find(function(x){ return x && s(x.id) === s(m.invoiceId); }) || {}; d = lastDay(r.periodTo || r.periodEnd || r.period) || C.ymd(r.date || r.invoiceDate || r.issueDate || r.createdAt); }
  else if (s(m.payappId)) { let pa = null; try { pa = await D.payapp(item.jobId, m.payappId); } catch (e) {} if (pa) d = lastDay(pa.period) || C.ymd(pa.at); }
  else d = lastDay(m.period);
  const t = DB().today(), k = d || C.ymd(item.createdAt) || t; return k > t ? t : k;
}
/* what is ready and what is missing on the job up to a day */
async function weeksTo(p, d, data, to, clock){   /* clock = the time clock already read (a list of jobs reads it once) */
  const B = DB(), C = B.C, ready = [], missing = [], pk = B.obj(d.packets), seen = {};
  const put = function(x, id, who, own, week){
    if (week > to || seen[id]) return; seen[id] = 1; if (x && x.sent) return; const o = { id: id, week: week, who: who, own: own };
    if (x && x.status === 'ok') ready.push(Object.assign(o, { v: x.cur ? x.cur.v : 0, what: x.cur && x.cur.upload ? 'Their filled-out sheet (attached separately). Look at it first: a lien waiver in it shows what we pay them' : own ? 'Payroll, statement of compliance' : 'Payroll, statement of compliance' + (arr(x.cur && x.cur.db3).length ? ', DB-3 forms' : '') }));
    else if (x && x.status === 'nowork') ready.push(Object.assign(o, { v: 0, nowork: true, what: 'No work on this job this week' }));
    else missing.push(Object.assign(o, { why: !x || x.status === 'open' ? 'not filled out' : x.status === 'signed' ? 'in, waiting for the office’s OK' : x.status === 'back' ? 'sent back to be fixed' : 'started, not signed' })); };
  const H = (await B.holds(data, [s(p.id)]))[s(p.id)] || { subs: {} };
  Object.keys(H.subs).forEach(function(k){ const S = H.subs[k]; for (let w = S.first, i = 0; w && w <= to && i < 160; w = C.addDays(w, 7), i++) put(pk[k + '|' + w], B.pdfId(p.id, k, w), S.name, false, w); });
  Object.keys(pk).forEach(function(k){ const x = pk[k], own = x.subId === B.own.OWN; put(x, x.id, own ? 'GrayCo' : x.sub, own, x.week); });
  let L = clock || null; if (!L) try { L = await B.own.load(); } catch (e) {}
  if (d.first) for (let w = d.first, i = 0; w <= to && i < 160; w = C.addDays(w, 7), i++) if (!pk[B.own.OWN + '|' + w] && (!L || B.own.worked(L, p.id, w))) { const id = B.pdfId(p.id, B.own.OWN, w); if (L) put(null, id, 'GrayCo', true, w); else missing.push({ id: id, week: w, who: 'GrayCo', own: true, why: 'our time clock could not be read' }); }
  const by = function(a, b){ return a.week < b.week ? -1 : a.week > b.week ? 1 : a.own !== b.own ? (a.own ? -1 : 1) : a.who < b.who ? -1 : 1; };
  return { ready: ready.sort(by), missing: missing.sort(by) };
}
async function jobFor(pid, data){ const B = DB(), p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); if (!p) return null; const d = await B.doc(p.id); return B.onFor(p, d, data, await B.world(data)).on ? { p: p, d: d, cfg: cfgFor(p, d) } : null; }
/* who it goes to: what is typed in Edit Project, else what was typed on the send panel */
function cfgFor(p, d){ const C = DB().C, c = C.cleanCfg(C.cfgOf(p)); if (!s(c.sendTo.email) && d && d.sendTo && okEmail(d.sendTo.email)) c.sendTo = { name: s(c.sendTo.name) || s(d.sendTo.name), email: low(d.sendTo.email) }; return c; }
/* a customer reached on the portal / by text: a bill with payroll papers still goes by e-mail (the papers can’t go any other way) */
async function byMail(o, data){ return BILL.test(s(o && o.kind)) && okEmail(o.to) && !!(await jobFor(o.pid, data)); }
async function plan(item, data){
  if (!isBill(item)) return null; data = data || await DB().fullData(); const J = await jobFor(item.jobId, data); if (!J) return null;
  const K = pressed(), one = K && K.bill && K.bill === s(item.id) ? K : null, to = one ? one.week : await billDate(item, data); let W = await weeksTo(J.p, J.d, data, to); if (one) W = weekOnly(W, one.week); const ch = DB().obj(DB().obj(J.d.choices)[s(item.id)]), covers = ch.go && W.missing.every(function(x){ return list(ch.missing).indexOf(x.id) > -1; });
  const choice = one ? { go: 'ready', by: one.by, at: one.at } : covers ? ch : null, st = one ? { email: one.to } : J.cfg.sendTo, mails = [item.to].concat(list(item.toMore), list(item.cc)).map(low);
  return { p: J.p, d: J.d, cfg: J.cfg, bill: billName(item), week: one ? one.week : '', why: one ? one.why : '', upTo: to, ready: W.ready, missing: W.missing, choice: choice, block: W.missing.length > 0 && !choice, cc: okEmail(st.email) && mails.indexOf(low(st.email)) < 0 ? low(st.email) : '' };
}
function names(L){ return L.slice(0, 6).map(function(x){ return x.who + ', week ending ' + DB().C.mdy(x.week) + ' (' + x.why + ')'; }).join('; ') + (L.length > 6 ? '; and ' + (L.length - 6) + ' more' : ''); }
/* the packet: a cover list, then every payroll drawn again from its saved, signed numbers */
function packet(P, to){
  const B = DB(), pk = B.obj(P.d.packets); let docs = [], up = [];
  P.ready.forEach(function(r){ const c = (B.obj(pk[r.id.split('|').slice(-2).join('|')])).cur; if (r.nowork || !c) return;
    if (c.upload) { arr(c.upload).forEach(function(f, i){ up.push({ ref: f.ref, name: 'Certified payroll ' + r.who + ' week ending ' + r.week + ' (' + (i + 1) + ')' + (/\.[a-z0-9]+$/i.exec(s(f.ref)) || ['.pdf'])[0] }); }); return; }
    docs = docs.concat(B.docsOf({ own: r.own, p: P.p, cfg: c.cfg || P.cfg, company: c.company, address: c.address, sheet: c.sheet, rows: c.rows, sig: c.sig, db3: c.db3, week: r.week }).filter(function(x){ return x.t !== 'waiver'; })); });   /* a sub's lien waiver shows what we pay them: it stays on the job (never show sub prices to a customer) */
  const notes = P.missing.length ? [{ t: 'To follow: ' + P.missing.map(function(x){ return x.who + ', week ending ' + B.C.mdy(x.week); }).join('; ') + '.' }] : [];
  const cover = { t: 'cover', co: B.company(), project: B.projectLine(P.p), bill: P.bill, contractNo: P.cfg.contractNo, wdNo: P.cfg.wdNo, to: s(P.cfg.sendTo.name) || s(to), items: P.ready, notes: notes };
  return { buf: require('./davisbacon-pdf.js').build({ title: 'Certified payroll packet', docs: [cover].concat(docs) }), name: ('Certified payroll - ' + (P.bill || 'packet') + ' - ' + B.siteOf(P.p)).replace(/[^\w .()#-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 110) + '.pdf', up: up };
}
/* the payroll record could not be read: a private job's bill is never held up by that */
async function looksPublic(pid){ try { const B = DB(), d = await B.D.crm(false), p = arr(d.projects).find(function(x){ return s(x.id) === s(pid); }); return !!p && B.C.isOn(p, { bids: [], customer: B.C.customerOf(p, d.customers) }).on; } catch (e) { return false; } }
/* at the send: null = nothing to do with this bill; { ok:false } = the bill waits; else the files (+ the CC) */
async function attach(item, route){
  if (!isBill(item)) return null; let P; try { P = await plan(item); } catch (e) { if (!(await looksPublic(item.jobId))) return null; return { ok: false, error: 'The certified payroll papers for this bill could not be checked. Nothing was sent — try again.' }; } if (!P) return null;
  if (P.block) return { ok: false, davis: true, error: 'Certified payroll is missing: ' + names(P.missing) + '. Nothing was sent. Open this card: get the papers in, or choose to send without them.' };
  if (!P.ready.length || (P.choice && P.choice.go === 'none')) return { ok: true, files: [], P: P, ids: [] };
  if (/^(portal|text)$/.test(s(route))) return { ok: false, davis: true, error: 'The certified payroll packet goes by e-mail, and this bill goes to the customer’s portal or phone. Open this card and choose “Send without the payroll papers”, then hand the packet in from the job (Davis-Bacon payroll → Packet to hand in).' };
  return bundle(P, item.to);
}
async function bundle(P, to){
  try { const k = packet(P, to), files = [{ filename: k.name, content: k.buf.toString('base64') }]; let n = k.buf.length;
    for (const u of k.up) { const f = await D.file(u.ref, u.name); if (!f) throw new Error('a sheet is not in the file storage'); n += f.content.length * 0.75; files.push(f); }
    if (n > MAX) return { ok: false, davis: true, error: 'The payroll papers are too big for one e-mail. Hand the packet in from the job, mark it sent there, then approve this again.' };
    return { ok: true, files: files, P: P, buf: k.buf, name: k.name, ids: P.ready.map(function(r){ return { id: r.id, v: r.v }; }), cc: P.cc }; }
  catch (e) { return { ok: false, davis: true, error: 'Could not add the certified payroll papers (' + clip(e && e.message || e, 100) + '). Nothing was sent.' }; }
}
/* did the e-mail really leave? (data-entry mode / the go-live rule answer like the provider but send nothing) */
async function left(r){ try { const h = r.headers && r.headers.get ? r.headers : null; if (h && (h.get('x-gc-paused') || h.get('x-gc-golive') || h.get('x-gc-january') || h.get('x-gc-contact-off') || h.get('x-gc-sub-blocked') || h.get('x-gc-guard') === '1')) return false; } catch (e) {} return !!(r && r.ok); }
async function mark(pid, ids, o){
  const B = DB(); let n = 0; const rec = { at: B.nowIso(), to: clip(o.to, 200), bill: clip(o.bill, 80), by: clip(o.by, 80), how: o.how || 'with the bill', name: s(o.name), ref: s(o.ref), week: s(o.week) || undefined, without: clip(o.why, 300) || undefined, ids: ids.map(function(x){ return x.id; }) };
  await B.edit(pid, function(v){ n = 0; ids.forEach(function(k){ const q = B.parseId(k.id), x = q && v.packets[q.key]; if (!x || x.sent || !B.C.DONE[x.status] || (k.v && x.cur && x.cur.v !== k.v)) return; x.sent = { at: rec.at, to: rec.to, bill: rec.bill, by: rec.by }; n++; }); if (!n) return undefined;
    v.sends = arr(v.sends).concat([rec]); B.logIt(v, 'Payroll papers sent ' + rec.how + (rec.bill ? ' (' + rec.bill + ')' : '') + ' to ' + rec.to + ' — ' + n + ' week' + (n === 1 ? '' : 's'), rec.by); return 1; });
  return n;
}
async function done(item, F, to){ if (!F || !arr(F.ids).length) return 0; let ref = ''; try { ref = (await DB().D.store(F.buf)).ref; } catch (e) {} return mark(item.jobId, F.ids, { to: list(to).join(', ') || item.to, bill: F.P.bill, by: s(item.sentBy) || s((arr(item.approvals).slice(-1)[0] || {}).by) || 'approved card', name: F.name, ref: ref, week: F.P.week, why: F.P.why }); }
async function choose(item, go, who){
  const P = await plan(item); if (!P) return { status: 404, out: { ok: false, error: 'This bill has no payroll papers.' } }; const by = s(who.name) || low(who.email);
  await DB().edit(P.p.id, function(v){ v.choices = DB().obj(v.choices); if (!go) { if (!v.choices[s(item.id)]) return undefined; delete v.choices[s(item.id)]; return 1; }
    v.choices[s(item.id)] = { go: go, missing: P.missing.map(function(x){ return x.id; }), by: by, at: DB().nowIso() }; DB().logIt(v, P.bill + ': ' + (go === 'none' ? 'send WITHOUT the payroll papers' : 'send with the papers we have') + (P.missing.length ? ' — missing: ' + names(P.missing) : ''), by); return 1; });
  return { status: 200, out: view(await plan(item)) };
}
function row(x){ return { id: x.id, week: x.week, who: x.who, own: x.own, what: x.what, why: x.why, nowork: x.nowork }; }
function view(P){ return { ok: true, on: true, pid: s(P.p.id), bill: P.bill, upTo: P.upTo, ready: P.ready.map(row), missing: P.missing.map(row), choice: P.choice ? { go: P.choice.go, by: P.choice.by, at: P.choice.at } : null, block: P.block, cc: P.cc }; }
/* the CRM's ops (davis-bacon.js): send-plan (PMs too: names and weeks only) · send-choice · pack (to hand in on the payer's own site) · pack-sent */
async function staff(b, who, roles){
  const op = s(b.op), B = DB();
  if (op === 'send-plan' || op === 'send-choice') {
    if (op === 'send-choice' && !roles.admin && !roles.office) return { status: 403, out: { ok: false, error: 'The office or an admin decides that.' } };
    const it = await D.card(b.card); if (!it) return { status: 404, out: { ok: false, error: 'That card is not there.' } }; if (op === 'send-choice' && it.status === 'sent') return { status: 409, out: { ok: false, error: 'That one went out already.' } };
    if (op === 'send-choice') return choose(it, /^(ready|none)$/.test(s(b.go)) ? s(b.go) : '', who); const P = await plan(it); return { status: 200, out: P ? Object.assign(view(P), { canPick: roles.admin || roles.office }) : { ok: true, on: false } };
  }
  const data = await B.fullData(), J = await jobFor(b.pid, data); if (!J) return { status: 404, out: { ok: false, error: 'That job has no Davis-Bacon payroll.' } };
  if (op === 'sent-file') { const z = arr(J.d.sends).find(function(x){ return x.ref && x.ref === s(b.ref); }), u = z ? (await B.D.sign([z.ref]))[z.ref] : ''; return u ? { status: 200, out: { ok: true, url: u } } : { status: 404, out: { ok: false, error: 'That file is not there.' } }; }
  const W = await weeksTo(J.p, J.d, data, B.today()), P = Object.assign({ bill: clip(b.bill, 80) }, J, W);
  if (op === 'pack') { if (!P.ready.length) return { status: 200, out: Object.assign({ ok: false, error: 'Nothing is waiting to be handed in.' }, { missing: P.missing.map(row) }) }; const k = packet(P, ''), f = await B.D.store(k.buf), refs = [f.ref].concat(k.up.map(function(u){ return u.ref; })), U = await B.D.sign(refs);
    return { status: 200, out: { ok: true, name: k.name, url: U[f.ref], more: k.up.map(function(u){ return { name: u.name, url: U[u.ref] }; }), ready: P.ready.map(row), missing: P.missing.map(row) } }; }
  if (op === 'pack-sent') { const to = clip(b.to, 120), ids = P.ready.filter(function(r){ return list(b.ids).indexOf(r.id) > -1; }); if (to.length < 3) return { status: 400, out: { ok: false, error: 'Who did it go to?' } }; if (!ids.length) return { status: 400, out: { ok: false, error: 'Nothing to mark.' } }; const n = await mark(J.p.id, ids, { to: to, bill: P.bill, by: s(who.name) || low(who.email), how: 'by hand' }); return { status: 200, out: { ok: true, n: n } }; }
  return null;
}
module.exports = { D, BILL, billName, weeksTo, weekOnly, packet, bundle, jobFor, cfgFor, isBill, byMail, plan, attach, left, mark, done, choose, staff, view, billDate, lastDay };
