// test_DOCAUDIT.mjs <build-dir> — audit (12/7, read-only): for EVERY job type the CRM knows (the job editor's list + the claims board's
// types), with made-up jobs on the offline harness (harness_N; fake functions, in-memory cloud — nothing live, no real customer data):
//   A. 📑 JOBDOCS: the papers each type gets by itself (project.jobDocs) — none empty; every library paper it names exists in 📚 the
//      document library (_gcDocLib.builtins) and renders filled in for the job.
//   B. ✍️ DOCAUTO: the papers that go to the customer's portal by themselves (papers) and the "More papers" (others).
//   C. 📤 Send on each customer paper of each type → where it goes (portal e-sign request / ✅ Approvals → portal) — never "nothing".
//   D. 🧭 JOBSTEPS: the type has a steps playbook; each step has a when / what / who.
//   E. 🛡 Claims board: walk a made-up claim of each claim type through nextStep() — each completed step must lead to a different
//      next step (a repeat after completing it = a dead end), ending at "closed".
// Prints a table (DOCAUDIT_TABLE …) for the audit report.
import path from 'path';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const { computer, signIn, sleep, cset, resetCloud, onFn } = await import('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const now = new Date().toISOString();
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
const J = (id, o) => Object.assign({ id, name: 'Audit ' + id, client: 'Audit Client ' + id, clientEmail: 'audit-' + id.toLowerCase() + '@example.com', clientPhone: '9015550100', address: id + ' Demo St, Memphis, TN 38135', status: 'active', pct: 0, startDate: day(6), pm: 'Demo PM', createdAt: now, updatedAt: now }, o);
/* the job editor's list (index.html JOB_TYPES, INVMATCH) — with the company its typeFor() would give */
const TYPES = [
  ['T_RES', 'Residential Reno', 'construction'], ['T_COM', 'Commercial Reno', 'construction'], ['T_TI', 'Commercial TI', 'construction'],
  ['T_NEW', 'New Construction', 'construction'], ['T_ROOF', 'Roofing', 'construction'], ['T_INS', 'Insurance Claim', 'construction'],
  ['T_WDC', 'Water Damage', 'construction'], ['T_FDC', 'Fire Damage', 'construction'], ['T_WDM', 'Water Damage', 'mitigation'],
  ['T_FDM', 'Fire Damage', 'mitigation'], ['T_MIT', 'Mitigation', 'mitigation'], ['T_ENV', 'Environmental', 'environmental'],
  ['T_ENVM', 'Environmental', 'environmental', { description: 'Mold remediation in the basement' }],
  ['T_ENVA', 'Environmental', 'environmental', { description: 'Asbestos floor tile removal' }],
  ['T_PROG', 'Program Work', 'construction'], ['T_OTH', 'Other', 'construction'], ['T_OTHE', 'Other', 'environmental'], ['T_OTHM', 'Other', 'mitigation']];
cset('projects', TYPES.map(([id, type, companyId, extra]) => J(id, Object.assign({ type, companyId }, id === 'T_INS' ? { claimNo: 'CLM-0001' } : {}, extra || {}))));
const QUEUED = [], SIGNREQ = [];
onFn('portal', ({ body }) => { if (body && body.action === 'approval') { if (body.op === 'auto_cfg') return { ok: true }; QUEUED.push(body); return { ok: true, id: 'AP' + QUEUED.length }; } return { ok: true }; });
onFn('portal-sign', ({ body }) => { if (body && body.action === 'list') return { ok: true, items: [] }; if (body && body.action === 'request-many') { SIGNREQ.push(body); return { ok: true, made: (body.items || []).length, mailed: false, held: true }; } return { ok: true }; });
const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
await signIn(A, 'wjohnson@grayco-cs.com', 20000);
const wait = async (f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
ok('0 the CRM is up (JOBDOCS, DOCAUTO, doc library, claims)', !!await wait(n => window._gcJobDocs && window._gcDocAuto && window._gcDocLib && window._gcClaims && window._gcJobSteps && (window._crm.projects || []).length >= n, TYPES.length, 90000));
await A.ev(() => { try { window._gcJobDocs.sweep(); } catch (e) {} });
await wait(ids => ids.every(id => { const p = window._crm.projects.find(x => x.id === id); return p && p.jobDocs && p.jobDocs.items; }), TYPES.map(t => t[0]), 30000);

/* ═══ A + B + D ═══ */
const info = await A.ev(async ids => {
  const L = window._gcDocLib, lib = {}; (L.builtins() || []).forEach(b => { if (b && b.id) lib[b.id] = b; });
  const out = {};
  for (const id of ids) {
    const p = window._crm.projects.find(x => x.id === id), jd = p.jobDocs || {}, items = jd.items || [];
    const missingLib = items.filter(x => x.doc && /^gcb_/.test(x.doc) && !lib[x.doc]).map(x => x.doc);
    const noRender = [];
    for (const x of items) { if (!x.doc || !/^gcb_/.test(x.doc) || !lib[x.doc]) continue; try { const r = await L.render(x.doc, id); if (!r || !r.page || r.page.length < 200) noRender.push(x.doc); } catch (e) { noRender.push(x.doc + ':' + String(e).slice(0, 60)); } }
    let auto = [], more = []; try { auto = (await window._gcDocAuto.papers(id)).map(b => b.id); more = (await window._gcDocAuto.others(id)).map(b => b.id); } catch (e) { auto = ['ERR ' + e]; }
    const steps = window._gcJobSteps.forJob(p).map(g => ({ kind: g.kind, n: g.steps.length, bad: g.steps.filter(st => !st[1] || !st[2] || !st[4]).map(st => st[0]) }));
    out[id] = { types: jd.types || [], n: items.length, cust: items.filter(x => x.who === 'customer').map(x => x.k), needsForm: items.filter(x => x.needsForm).map(x => x.label.slice(0, 50)),
      missingLib, noRender, auto, more, steps, emergency: window._gcJobDocs.emergency(p), notClientFacing: items.filter(x => x.who === 'customer' && x.doc && lib[x.doc] && !lib[x.doc].clientFacing).map(x => x.doc),
      before: items.filter(x => x.when === 'before').length, during: items.filter(x => x.when === 'during').length, after: items.filter(x => x.when === 'after').length };
  }
  return out;
}, TYPES.map(t => t[0]));
for (const [id, type, co] of TYPES) {
  const x = info[id];
  console.log('DOCAUDIT_JOB ' + id + ' | ' + type + ' / ' + co + ' | types=' + x.types.join('+') + ' | papers=' + x.n + ' (before ' + x.before + ' · during ' + x.during + ' · after ' + x.after + ') | customer=' + x.cust.length +
    ' | auto→portal=' + x.auto.join(',') + ' | more=' + x.more.length + ' | needsForm=' + x.needsForm.length + ' | steps=' + x.steps.map(s => s.kind + ':' + s.n).join(',') + ' | emergency=' + x.emergency +
    (x.notClientFacing.length ? ' | customer-but-not-clientFacing=' + x.notClientFacing.join(',') : ''));
  ok('A ' + id + ' (' + type + ' / ' + co + ') gets papers by itself', x.n > 0, x);
  ok('A ' + id + ' every library paper it names exists in the library', !x.missingLib.length, x.missingLib);
  ok('A ' + id + ' every library paper renders filled in for the job', !x.noRender.length, x.noRender);
  ok('A ' + id + ' has a completion paper (COC / certificate / sign-off / clearance)', (await A.ev(id => { const p = window._crm.projects.find(q => q.id === id); return ((p.jobDocs || {}).items || []).some(x => x.when === "after"); }, id)), x);
  /* by design (owner 11/9, "i barely want 3 or 4"): a plain construction job sends nothing by itself — its contract / proposal has its own flow */
  const plainCon = co === 'construction' && x.types.length === 1 && x.types[0] === 'construction';
  ok('B ' + id + (plainCon ? ' plain construction: nothing goes to the portal by itself (by design), never more than 4' : ' at least one paper goes to the portal by itself (DOCAUTO, ≤4)'), plainCon ? x.auto.length <= 4 : x.auto.length > 0 && x.auto.length <= 4, x.auto);
  ok('D ' + id + ' has a 🧭 steps playbook (steps with when / what / who)', x.steps.length > 0 && x.steps.every(s => !s.bad.length), x.steps);
}

/* ═══ C: 📤 Send on every customer paper → portal e-sign or ✅ Approvals ═══ */
for (const [id, type, co] of TYPES) {
  const res = await A.ev(async id => {
    const p = window._crm.projects.find(x => x.id === id), out = [];
    for (const x of ((p.jobDocs || {}).items || []).filter(y => y.who === "customer")) {
      const before = { st: ((window._crm.projects.find(q => q.id === id).jobDocs || {}).sent || {})[x.k] };
      let r = null; try { r = await Promise.race([window._gcJobDocs.send(id, x.k), new Promise(res => setTimeout(() => res({ timeout: true }), 25000))]); } catch (e) { r = { err: String(e).slice(0, 80) }; }
      await new Promise(res => setTimeout(res, 150));
      const sent = ((window._crm.projects.find(q => q.id === id).jobDocs || {}).sent || {})[x.k];
      out.push({ k: x.k, doc: x.doc || '', file: !!x.file, needsForm: !!x.needsForm, ok: !!(r && r.ok), via: sent ? sent.via : (r && r.routed ? 'routed: ' + r.routed : ''), timeout: !!(r && r.timeout) });
    }
    return out;
  }, id);
  const none = res.filter(r => !r.via);
  console.log('DOCAUDIT_SEND ' + id + ' | ' + res.length + ' customer papers | portal e-sign ' + res.filter(r => /portal e-sign/.test(r.via)).length + ' · approvals ' + res.filter(r => /approvals/.test(r.via)).length + ' · NOT SENDABLE ' + none.length + (none.length ? ' (' + none.map(r => r.doc || (r.file ? 'file' : r.needsForm ? 'needs a form' : r.k)).join(', ') + ')' : ''));
  ok('C ' + id + ' (' + type + ') every customer paper can be sent (portal e-sign, approvals, or its own flow — the pay app)', !none.length, none);
}
console.log('DOCAUDIT_PORTALREQ ' + SIGNREQ.length + ' request-many calls, ' + SIGNREQ.reduce((a, b) => a + (b.items || []).length, 0) + ' papers; approvals queued ' + QUEUED.length);

/* ═══ E: the claims board's next step, walked ═══ */
const walk = await A.ev(async () => {
  const C = window._gcClaims, P2 = C.p2, core = C.core, st = (C.settings && C.settings()) || {};
  const out = {}, today = new Date().toISOString().slice(0, 10), yest = new Date(Date.now() - 2 * 864e5).toISOString();
  const est = side => core.normEstimate({ lines: [{ room: 'Kitchen', desc: 'Drywall', qty: 10, unit: 'SF', unitPrice: 2, rcv: 20, acv: 15, dep: 5, recoverable: true }], totals: { rcv: 20, acv: 15, dep: 5 } }, { id: 'E-' + side, side: side, label: side });
  for (const t of P2.JOB_TYPES.map(x => x.k)) {
    const c = { id: 'CL-' + t, projectId: '', phase: 'New loss', phaseHistory: [{ phase: 'New loss', at: yest }], createdAt: yest, carrier: 'Audit Mutual', docs: [], estimates: [], notes: [], followups: [] };
    const seq = [], dead = [];
    let prev = null, guard = 0;
    while (guard++ < 40) {
      let n; try { n = P2.nextStep(c, { settings: st }); } catch (e) { seq.push('ERR:' + String(e).slice(0, 80)); break; }
      seq.push(n.k + (n.k === 'phase' ? '→' + n.v : ''));
      if (n.k === 'done') break;
      const key = n.k + '|' + (n.v || '') + '|' + c.phase;
      if (prev === key) { dead.push({ k: n.k, phase: c.phase, title: n.title }); /* step did not go away after doing it: move on by hand so the walk continues */ const ph = core.PHASES, i = ph.indexOf(c.phase); if (i < ph.length - 1) { c.phase = ph[i + 1]; c.phaseHistory.push({ phase: c.phase, at: new Date().toISOString() }); prev = null; continue; } break; }
      prev = key;
      switch (n.k) {   /* do what the step asks (as a person would) */
        case 'type': c.jobType = t; break;
        case 'contact': c.contactedAt = new Date().toISOString(); break;
        case 'photos': c.photosReq = P2.photoStatus(c, []).list.map(q => ({ k: q.k })); break;
        case 'rooms': c.rooms = [{ id: 'R1', name: 'Kitchen', room: 'Kitchen', l: 12, w: 10, h: 8, wetFloorSF: 60 }]; break;
        case 'place': c.equipment = [{ id: 'EQ1', kind: 'airmover', qty: 3, room: 'Kitchen', placedAt: yest.slice(0, 10) }]; break;
        case 'readings': c.moisture = (c.moisture || []).concat([{ id: 'M' + guard, room: 'Kitchen', material: 'drywall', point: '1', reading: 10, goal: 12, date: today }]); c.atmos = [{ id: 'AT1', date: today }]; break;
        case 'remove': c.equipment.forEach(e => { e.removedAt = today; }); break;
        case 'drycomplete': c.drying = Object.assign({}, c.drying, { completeAt: new Date().toISOString(), reportAt: new Date().toISOString(), reportDocId: 'D-dry' }); c.docs.push({ id: 'D-dry', kind: 'dryreport', name: 'Drying report' }); break;
        case 'drysend': c.drying.sentAt = new Date().toISOString(); c.dryOutSent = true; break;   /* the real send goes through the carrier outbox; a person would send it */
        case 'carrierest': c.estimates.push(est('carrier')); if (!c.estimates.some(e => e.side === 'grayco')) c.estimates.push(est('grayco')); break;
        case 'compare': c.compares = [{ id: 'CMP1', summary: { diff: 0 }, savedAt: new Date().toISOString() }]; break;
        case 'workauth': c.docs.push({ id: 'D-wa', kind: 'workauth', name: 'Work authorization' }); break;
        case 'final': c.docs.push({ id: 'D-coc', kind: 'coc', name: 'Certificate of completion' }, { id: 'D-inv', kind: 'invoice', name: 'Final invoice' }); c.depRequestedAt = new Date().toISOString(); break;
        case 'followup': c.followups.push({ at: new Date().toISOString() }); break;
        case 'phase': c.phase = n.v; c.phaseHistory.push({ phase: n.v, at: new Date().toISOString() }); break;
        default: seq.push('?' + n.k); guard = 99;
      }
    }
    out[t] = { seq, dead };
  }
  return out;
});
for (const [t, w] of Object.entries(walk)) {
  console.log('DOCAUDIT_CLAIM ' + t + ' | ' + w.seq.join(' > ') + (w.dead.length ? ' | DEAD ENDS: ' + w.dead.map(d => d.k + '@' + d.phase).join(', ') : ''));
  ok('E claim ' + t + ': every step done leads to a new next step (no dead end)', !w.dead.length, w.dead);
  ok('E claim ' + t + ': the walk reaches "closed"', w.seq[w.seq.length - 1] === 'done', w.seq.slice(-4));
}
ok('Z no page errors from the audited blocks', !A.errs.filter(e => /jobdocs|docauto|docLib|claims|nextStep/i.test(e)).length, A.errs.slice(0, 5));
const pass = R.filter(Boolean).length;
console.log('\nDOCAUDIT ' + pass + '/' + R.length + ' passed');
await A.close(); process.exit(0);
