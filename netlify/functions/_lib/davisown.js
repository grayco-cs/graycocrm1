/* ============================================================================
   GrayCo — OUR OWN CERTIFIED PAYROLL (patch DAVIS, owner 12/23).   netlify/functions/_lib/davisown.js      SERVER ONLY.
   One WH-347 per Davis-Bacon job and week for GrayCo's own hourly people, kept as the packet "<job>|OWN|<week>" beside the subs'
   (_lib/davisbacon.js), so it is filed on the job and goes with the bills the same way.
     · Hours by day: the time clock (the part of each punch that was on this job). Time without a job picked is named, never put on a job.
     · Rate: the rate in effect at the week's end on payroll. Classification: a person picks it the first time; then it is remembered per person
       per job. Last 4 / exemptions: from the employee's payroll record, else typed. Deductions: typed from the ADP register. What is not there
       is "Needs info" and it can't be signed — nothing is guessed.
     · Salaried / commission people are not on it (named in a note, in case one did labor).
     · Admin or office fills it in; an ADMIN signs. The hours must be on an approved payroll run, or the admin ticks that he checked them.
   Pay rates go to admins and the office only (the caller checks the role).
   ============================================================================ */
'use strict';
const C = require('../../../davisbacon-core.js'), CL = require('./costlabor.js'), PR = require('./payreview.js');
const OWN = 'OWN', FIELDS = ['cls', 'last4', 'exempt', 'fica', 'wh', 'other', 'otherWhat'], KEEP = ['cls', 'last4', 'exempt'];
const s = C.s, arr = C.arr;
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ return s(v).replace(/[\u0000-\u001f]+/g, ' ').slice(0, n); }
function DB(){ return require('./davisbacon.js'); }
const D = { clocks: function(){ return require('./payreview-srv.js').D.timeclocks(); } };
async function load(){
  const kv = await DB().D.kv(['users', 'users_private', 'payrollProfiles', 'payrollRuns', 'timesheets']); let tc = [];
  tc = await D.clocks();   /* unreadable = an error, never "nobody worked" */
  return { users: arr(kv.users), priv: obj(kv.users_private), profiles: arr(kv.payrollProfiles), runs: arr(kv.payrollRuns), punches: CL.punches(kv.timesheets, arr(tc).map(function(r){ return r.value; })) };
}
/* everybody's week: { key: { key, name, u, prof, by: { pid: [Sun..Sat hours] }, open: [dates], noJob } } */
function weekOf(L, week){
  const days = C.weekDays(week), out = {};
  L.punches.forEach(function(p){
    const d = days.indexOf(s(p.date).slice(0, 10)); if (d < 0) return;
    const u = CL.personOf(p.user, L.users), prof = CL.profileOf(u || { name: p.user }, L.profiles), key = s(u && u.id) || low(p.user); if (!key) return;
    const x = out[key] || (out[key] = { key: key, name: s((prof && prof.legalName) || (u && u.name) || (prof && prof.name) || p.user), u: u, prof: prof, by: {}, open: [], noJob: 0 });
    if (s(p.clockIn) && !s(p.clockOut)) { if (arr(p.jobSegs).length) x.open.push({ date: days[d], pids: arr(p.jobSegs).map(function(z){ return s(z.pid); }) }); return; }
    const sg = CL.segsOf(p); if (!sg) return; x.noJob += sg.noJob / 60;
    if (sg.noJob) add(x, '', d, sg.noJob); sg.segs.forEach(function(z){ add(x, z.pid, d, z.mins); });
  });
  return out;
}
function add(x, pid, d, mins){ (x.by[pid] = x.by[pid] || [0, 0, 0, 0, 0, 0, 0])[d] += mins / 60; }
function hrs(a){ return a.map(function(h){ return Math.round(h * 100) / 100; }); }
function worked(L, pid, week){ const w = weekOf(L, week); return Object.keys(w).some(function(k){ return w[k].by[s(pid)] && kindOf(L, w[k], week).on; }); }
function kindOf(L, x, week){
  const pt = low((x.prof && x.prof.payType) || (x.u && x.u.payType)); if (pt && !/hour|day_rate|1099|contractor/.test(pt)) return { on: false, pt: pt };
  const pay = CL.payOf(x.u, x.prof, x.u ? obj(L.priv[s(x.u.id)]) : null, week); return { on: true, rate: pay.kind === 'hourly' ? pay.rate : 0, kind: PR.is1099(x.prof || {}) ? '1099' : 'w2', day: pay.kind === 'day' };
}
/* the sheet as it stands: worked out live from the clock until it is signed */
function build(L, p, d, x, cfg, dbPids, docs){
  const W = weekOf(L, x.week), pid = s(p.id), dr = obj(x.draft), ppl = obj(dr.people), picks = obj(d.picks), workers = [], others = {}, notes = [], who = [];
  Object.keys(W).sort(function(a, b){ return W[a].name.localeCompare(W[b].name); }).forEach(function(k){
    const y = W[k], here = y.by[pid]; y.open.forEach(function(o){ if (o.pids.indexOf(pid) > -1) notes.push({ stop: true, t: y.name + ' has no clock-out on ' + C.mdy(o.date) + ' — fix it in Timesheets' }); }); if (!here) return;
    const kd = kindOf(L, y, x.week); if (!kd.on) { notes.push({ t: y.name + ' (' + kd.pt.replace(/_/g, ' ') + ') was clocked in on this job and is not on the sheet: salaried and commission people are left off' }); return; }
    const e = obj(ppl[k]), m = obj(picks[k]), pv = y.u ? obj(L.priv[s(y.u.id)]) : {}, pf = y.prof || {}, get = function(f){ return e[f] !== undefined ? s(e[f]) : KEEP.indexOf(f) > -1 && s(m[f]) ? s(m[f]) : f === 'last4' ? (/^\d{4}$/.test(s(pf.ssn4)) ? s(pf.ssn4) : /^\d{4}$/.test(s(pv.ssn4)) ? s(pv.ssn4) : '') : f === 'exempt' ? (C.num(pf.allowances) > 0 ? s(pf.allowances) : '') : ''; };
    const w = { id: k, name: y.name, kind: kd.kind, hrs: hrs(here).map(function(h){ return h || ''; }), rate: kd.rate || '' }; FIELDS.forEach(function(f){ w[f] = get(f); }); workers.push(w); who.push({ key: k, day: kd.day, noJob: C.r2(y.noJob) });
    if (y.noJob > 0.01) notes.push({ t: y.name + ' also has ' + C.r2(y.noJob) + ' hours this week with no job picked — they are not on this sheet' });
    Object.keys(y.by).forEach(function(q){ if (q === pid) return; const op = dbPids.indexOf(q) > -1 ? q : '', key = op; const signed = op && docs[op] && obj(docs[op].packets)[OWN + '|' + x.week]; if (signed && signed.status === 'ok') return; (others[key] = others[key] || { pid: op, rows: [] }).rows.push({ name: w.name, last4: w.last4, hrs: hrs(y.by[q]), rate: kd.rate }); });
  });
  dbPids.forEach(function(q){ if (q === pid || !docs[q]) return; const o = obj(docs[q].packets)[OWN + '|' + x.week]; if (o && o.status === 'ok' && o.cur) (others['~' + q] = { pid: q, signed: true, rows: arr(o.cur.rows).map(function(r){ return { name: r.name, last4: r.last4, hrs: r.hrs, ot: r.ot, rate: r.rate, gross: r.gross }; }) }); });
  const B = DB(), sheet = { workers: workers, fringe: s(dr.fringe) || s(obj(d.ownLast).fringe), plan: dr.plan !== undefined ? s(dr.plan) : s(obj(d.ownLast).plan), exceptions: s(dr.exceptions), remarks: s(dr.remarks), payrollNo: s(dr.payrollNo) || String(B.payrollNoFor(d, OWN, x.week)) };
  const K = C.calc(sheet, Object.keys(others).map(function(k){ return others[k]; }), pid), co = B.company();
  K.rows.forEach(function(r, i){ const w = workers[i]; r.key = w.id; r.needDed = r.kind === 'w2' && (s(w.fica) === '' || s(w.wh) === ''); if (r.needDed || !(r.rate > 0)) r.net = null; const c = C.required(cfg.classes, r.cls); r.min = C.minRate(c, sheet.fringe); });
  const problems = C.check(sheet, { cfg: cfg, others: Object.keys(others).map(function(k){ return others[k]; }), pid: pid, week: x.week, today: B.today(), acks: null, company: co.legalName, address: co.address }).filter(function(b){ return b.code !== 'waiver'; }).map(function(b){
    return /^(setup|classes|needrate)$/.test(b.code) ? 'The job’s Davis-Bacon setup is missing: ' + C.needs(cfg).filter(function(z){ return z !== 'who we send it to'; }).join(', ') : b.code === 'rate' ? s(workers[b.row].name) + ': Needs info — no hourly rate on payroll (Payroll → Employees)' : b.code === 'noworkers' ? 'None of our hourly people clocked in on this job that week.' : b.en; });
  K.rows.forEach(function(r){ if (r.needDed) problems.push(r.name + ': Needs info — type the FICA and withholding from the ADP register (0 is fine)'); }); notes.filter(function(n){ return n.stop; }).forEach(function(n){ problems.push(n.t); });
  const days = C.weekDays(x.week), usedDays = days.filter(function(dd, i){ return workers.some(function(w){ return C.num(w.hrs[i]) > 0; }); });
  const approved = usedDays.length > 0 && usedDays.every(function(dd){ return L.runs.some(function(r){ return /^(approved|paid)$/.test(s(r.status)) && s(r.from).slice(0, 10) <= dd && s(r.to).slice(0, 10) >= dd; }); });
  return { sheet: sheet, rows: K.rows, problems: problems.filter(function(v, i, a){ return a.indexOf(v) === i; }), notes: notes.filter(function(n){ return !n.stop; }).map(function(n){ return n.t; }), approved: approved, company: co };
}
async function gather(pid, week){
  const B = DB(), data = await B.fullData(), p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); if (!p) throw B.Err(404, 'That job is not there.');
  const docs = {}, L = await load(), W = weekOf(L, week), db = (await B.dbJobs(data)).map(function(j){ return s(j.p.id); }).filter(function(q){ return q === s(pid) || Object.keys(W).some(function(k){ return W[k].by[q]; }); });
  docs[s(pid)] = await B.doc(pid); for (const q of db) if (!docs[q]) docs[q] = await B.doc(q);
  const x = obj(docs[s(pid)].packets)[OWN + '|' + week]; if (!x) throw B.Err(404, 'That week is not open.');
  const cfg = C.cleanCfg(C.cfgOf(p)); return { p: p, d: docs[s(pid)], x: x, cfg: cfg, S: x.status === 'ok' ? null : build(L, p, docs[s(pid)], x, cfg, db, docs) };
}
/* the office's form */
async function get(pid, week, admin){
  const G = await gather(pid, week), x = G.x, c = x.cur || {}, S = G.S, sh = S ? S.sheet : c.sheet;
  return { ok: true, id: x.id, pid: s(pid), week: week, status: x.status, v: c.v || 0, days: C.weekDays(week), classes: G.cfg.classes.map(function(z){ return z.name; }), company: S ? S.company.legalName : c.company, rows: S ? S.rows : arr(c.rows), workers: arr(sh.workers).map(function(w){ return { key: w.id, exempt: w.exempt, last4: w.last4, cls: w.cls, fica: w.fica, wh: w.wh, other: w.other, otherWhat: w.otherWhat, kind: w.kind }; }),
    fringe: sh.fringe, plan: sh.plan, exceptions: sh.exceptions, remarks: sh.remarks, payrollNo: sh.payrollNo, problems: S ? S.problems : [], notes: S ? S.notes : [], approved: S ? S.approved : true, signer: c.sig ? c.sig.name + ', ' + c.sig.title : '', signedAt: s(c.at), admin: admin === true, sent: x.sent || null };
}
async function save(pid, week, b, who){
  const B = DB(), w = C.weekEnd(week), bad = function(v){ return C.hasSsn(v); }; let out = null;
  Object.keys(obj(b.people)).forEach(function(k){ const e = obj(b.people[k]); if (e.last4 !== undefined && !/^\d{0,4}$/.test(s(e.last4))) throw B.Err(400, 'Only the last 4 digits of the Social Security number.'); if (FIELDS.some(function(f){ return bad(e[f]); })) throw B.Err(400, 'Only the last 4 digits of the Social Security number.'); });
  if (['plan', 'exceptions', 'remarks'].some(function(f){ return bad(b[f]); })) throw B.Err(400, 'Take the whole Social Security number out.');
  await B.edit(pid, function(v){ const x = v.packets[OWN + '|' + w]; if (!x || x.status === 'ok') { out = false; return undefined; }
    const dr = x.draft = obj(x.draft); dr.people = obj(dr.people); v.picks = obj(v.picks); v.ownLast = obj(v.ownLast);
    Object.keys(obj(b.people)).slice(0, 80).forEach(function(k){ const e = obj(b.people[k]), t = dr.people[k] = obj(dr.people[k]), m = v.picks[k] = obj(v.picks[k]); FIELDS.forEach(function(f){ if (e[f] === undefined) return; t[f] = clip(e[f], f === 'cls' ? 80 : 60); if (KEEP.indexOf(f) > -1) m[f] = t[f]; }); });
    ['fringe', 'plan', 'exceptions', 'remarks', 'payrollNo'].forEach(function(f){ if (b[f] === undefined) return; dr[f] = clip(b[f], 300); if (f === 'fringe') { if (!/^(cash|plan)$/.test(dr.fringe)) dr.fringe = ''; } if (f === 'fringe' || f === 'plan') v.ownLast[f] = dr[f]; });
    if (x.status === 'open') x.status = 'draft'; x.draftBy = s(who.name) || low(who.email); x.draftAt = B.nowIso(); out = true; return 1; });
  if (!out) throw B.Err(409, 'That week is signed — press “Correct it” first.'); return { ok: true };
}
function strokesOf(v){ return (Array.isArray(v) ? v : []).slice(0, 40).map(function(st){ return (Array.isArray(st) ? st : []).slice(0, 600).map(function(p){ const x = Number(p && p[0]), y = Number(p && p[1]); return isFinite(x) && isFinite(y) ? [Math.max(0, Math.min(600, x)), Math.max(0, Math.min(200, y))] : null; }).filter(Boolean); }).filter(function(st){ return st.length; }); }
/* an ADMIN signs → the PDF, filed on the job like the subs' */
async function sign(pid, week, b, who){
  const B = DB(), G = await gather(pid, week); if (!G.S) throw B.Err(409, 'That week is signed already.'); const S = G.S, name = clip(b.name, 80), title = clip(b.title, 60), st = strokesOf(b.strokes);
  if (S.problems.length) throw B.Err(400, S.problems[0], { problems: S.problems }); if (!S.approved && b.hoursOk !== true) throw B.Err(400, 'Payroll for this week is not approved yet. Tick that you checked the hours, or approve the payroll first.');
  if (!/\S+\s+\S+/.test(name)) throw B.Err(400, 'Type your full name to sign.'); if (!title) throw B.Err(400, 'Type your title.'); if (b.agree !== true) throw B.Err(400, 'Tick the statement, then sign.'); if (!B.inked(st)) throw B.Err(400, 'Sign in the box.');
  const at = B.nowIso(), sig = { name: name, title: title, date: B.today(), at: at, strokes: st, by: low(who.email), hoursOk: !S.approved }, co = S.company;
  const pdf = require('./davisbacon-pdf.js').build({ title: 'Certified payroll – week ending ' + G.x.week, docs: B.docsOf({ own: true, p: G.p, cfg: G.cfg, company: co.legalName, address: co.address, sheet: Object.assign({}, S.sheet, { signer: name }), rows: S.rows, sig: sig, week: G.x.week }) }), f = await B.D.store(pdf); let ok = false, v = 0;
  await B.edit(pid, function(y){ const x = y.packets[OWN + '|' + G.x.week]; if (!x || x.status === 'ok') { ok = false; return undefined; } if (x.cur) x.archived = arr(x.archived).concat([Object.assign({}, x.cur, { archivedAt: at })]);
    v = ((x.cur && x.cur.v) || 0) + 1; x.cur = { v: v, at: at, sheet: S.sheet, rows: S.rows, sig: sig, company: co.legalName, address: co.address, cfg: { contractNo: G.cfg.contractNo, wdNo: G.cfg.wdNo, classes: G.cfg.classes }, project: B.projectLine(G.p), own: true, ref: f.ref, size: f.size, hash: f.hash, name: B.fileName(G.p, co.legalName, G.x.week) };
    x.status = 'ok'; x.review = { ok: true, by: s(who.name) || low(who.email), at: at, note: '' }; delete x.sent; B.logIt(y, 'Our own payroll week ending ' + G.x.week + ' signed' + (S.approved ? '' : ' (hours checked by the signer; payroll not approved yet)'), x.review.by); ok = true; return 1; });
  if (!ok) throw B.Err(409, 'That week is signed already.'); return { ok: true, v: v };
}
/* a signed one is wrong: open it again (the signed copy stays until the new one replaces it, then it is archived) */
async function redo(pid, week, who){ const B = DB(); let ok = false; await B.edit(pid, function(v){ const x = v.packets[OWN + '|' + C.weekEnd(week)]; if (!x || x.status !== 'ok') return undefined; x.status = 'draft'; B.logIt(v, 'Our own payroll week ending ' + x.week + ' opened again to correct', s(who.name) || low(who.email)); ok = true; return 1; }); if (!ok) throw B.Err(409, 'That week is not signed.'); return { ok: true }; }
module.exports = { OWN, D, load, weekOf, worked, build, get, save, sign, redo };
