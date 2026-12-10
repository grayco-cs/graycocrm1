// test_SAFETYTRAIN.mjs <build-dir> — patch SAFETYTRAIN: the GrayCo Restoration Safety Program in the CRM (made-up people and jobs; nothing is sent).
//   U. safety-core.js alone: courses EN / ES (same part ids), the job rules (commercial / residential, modes, Block / Warn per scope, optional,
//      per-person rules), working-day dates (hepatitis B +10 working days, 2-work-day escalation), the 300A window, the papers (App A exact wording)
//   A. the CRM: the course in 🎓 Training (EN / ES), the 🦺 Safety docs panel on a commercial and a residential job, the JHA (full / quick, EN / ES,
//      signed by the PM, versions kept), ⚙ Rules (admin: mode, applies to, Block / Warn commercial / residential, ask-first → PM), Documents list
//   S. screenshots at deviceScaleFactor 2 → scratchpad/shots/safetytrain_*.png (SAFETY_SHOTS=<dir>; SAFETY_SHOTS=0 to skip)
// Usage: node tools/tests/test_SAFETYTRAIN.mjs <build-dir>
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.');
const require = createRequire(import.meta.url);
const K = require(path.join(BUILD, 'safety-core.js'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const SHOTS = process.env.SAFETY_SHOTS === undefined ? '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots' : process.env.SAFETY_SHOTS;

/* ── U · the core ── */
{
  const en = K.courses('en'), es = K.courses('es');
  ok('U1 two courses (Restoration Safety Program, HST Study Guide), the same part ids in EN and ES', en.length === 2 && en.map(c => c.id).join() === 'safety-program,hst-guide' && en.every((c, i) => c.parts.map(p => p.id).join() === es[i].parts.map(p => p.id).join()));
  const prog = en[0]; ok('U1 the program: required for the restoration field roles, an acknowledgment + trainer sign-off, yearly refreshers on respirators and BBP', prog.required.indexOf('super') >= 0 && prog.parts.some(p => p.ack && p.trainer) && prog.parts.filter(p => p.refresh === 12).map(p => p.id).sort().join() === 'bbp,resp');
  ok('U1 the HST guide: optional, 18 practice questions', en[1].required.length === 0 && en[1].parts.find(p => p.id === 'quiz').quiz.length === 18);
  const job = (o) => Object.assign({ id: 'J', name: 'Demo', type: 'Water Mitigation', status: 'In Progress', companyId: 'mitigation' }, o);
  const ev = (p, x, cfg) => K.evaluate(p, Object.assign({ company: 'mitigation', crew: [], subs: [] }, x), { today: '2026-12-10', cfg: cfg || {} });
  const C1 = ev(job({ isCommercial: true, yearBuilt: 1970, notes: 'sewage; ozone' }), { subs: ['Demo Drywall'] });
  const ids = r => r.rows.map(x => x.id).join();
  ok('U2 commercial water job: every paper listed (JHA, emergency card, sub ack, chemical / SDS list, daily check, training, lead, asbestos, BBP, ozone)', ids(C1) === 'jha,ecard,subs,chem,daily,train,lead,asb,bbp,ozone', ids(C1));
  ok('U2 nothing blocks by default (JHA Warn on both scopes)', C1.block.length === 0 && C1.rows.find(r => r.id === 'jha').gate === 'warn');
  const R1 = ev(job({ yearBuilt: 1990, notes: 'mold in the closet' }), { subs: ['Demo Drywall'] });
  ok('U3 a job without the Commercial box counts as residential: every paper listed, every one optional, nothing missing, nothing blocks', R1.facts.scope === 'res' && !R1.facts.scopeSet && R1.rows.length >= 4 && R1.rows.every(r => r.status === 'optional') && R1.missing === 0 && R1.block.length === 0, R1.rows.map(r => r.id + ':' + r.status));
  const R1b = ev(job({ yearBuilt: 1990, notes: 'mold', safety: { jha: [{ v: 1, at: '2026-12-10T10:00:00Z', a: {}, ppe: 'mold_small', controls: 'x', sig: { name: 'Demo PM' } }] } }), {});
  ok('U3 residential: a paper that is filled in shows done', R1b.rows.find(r => r.id === 'jha').status === 'done' && R1b.missing === 0);
  const sw = K.sweep([job({ id: 'C1', isCommercial: true }), job({ id: 'R1' })], {}, { C1: { jha: '2026-12-01' } }, '2026-12-10');
  ok('U3 the nightly sweep stamps missing papers on commercial jobs only, keeping the first day', sw.C1 && sw.C1.jha === '2026-12-01' && Object.keys(sw.C1).join() === 'jha' && !sw.R1, sw);
  const T1 = ev(job({ isCommercial: true, yearBuilt: 1970, notes: 'sewage; ozone' }), { subs: ['Demo Drywall'], supers: [] });
  ok('U10 commercial, minimum: only the JHA is missing; every other paper optional; no super / APM → the daily check is not due (never the PM\'s)', T1.missing === 1 && T1.rows.find(r => r.id === 'jha').status === 'missing' && T1.rows.find(r => r.id === 'daily').status === 'notdue' && T1.rows.filter(r => !/jha|daily/.test(r.id)).every(r => r.status === 'optional'), T1.rows.map(r => r.id + ':' + r.status));
  const T2 = ev(job({ isCommercial: true }), { supers: [{ name: 'Demo Super' }] });
  ok('U10 with a super / APM on the job the daily check is due (Warn) on a work day', T2.rows.find(r => r.id === 'daily').status === 'missing' && T2.missing === 2);
  const T3 = ev(job({ isCommercial: true }), { subs: ['Demo Drywall'], subAck: { 'demo drywall': { at: '2026-03-01T10:00:00Z', signer: 'Ann' } } });
  ok('U10 the sub safety acknowledgment counts once a year from the sub record', T3.rows.find(r => r.id === 'subs').status === 'done' && ev(job({ isCommercial: true }), { subs: ['Demo Drywall'], subAck: { 'demo drywall': { at: '2025-11-01T10:00:00Z' } } }).rows.find(r => r.id === 'subs').status === 'optional');
  const R2 = ev(job({ yearBuilt: 1990 }), {}, { rules: { jha: { gateRes: 'block' } } });
  ok('U4 Block is set separately for residential', R2.block.map(r => r.id).join() === 'jha' && ev(job({ isCommercial: true }), {}, { rules: { jha: { gateRes: 'block' } } }).block.length === 0);
  const A1 = ev(job({ isCommercial: true, yearBuilt: 1990 }), {}, { rules: { ecard: { mode: 'ask' } } });
  ok('U5 "Ask first" waits for approval and goes to the job PM by default', A1.rows.find(r => r.id === 'ecard').status === 'ask' && A1.rows.find(r => r.id === 'ecard').askTo === 'pm');
  ok('U5 Off removes it; scope "commercial" + residential required keeps it off residential', !ids(ev(job({ isCommercial: true }), {}, { rules: { jha: { mode: 'off' } } })).includes('jha') && !ids(ev(job({ yearBuilt: 1970 }), {}, { rules: { lead: { scope: 'com', gateRes: 'warn' } } })).includes('lead'));
  const st = ev(job({ isCommercial: true, safety: { missSince: { jha: '2026-12-04' } } }), {});
  ok('U6 more than 2 work days missing → stale (escalation to the Safety Coordinator)', st.rows.find(r => r.id === 'jha').stale === true && K.workDaysBetween('2026-12-08', '2026-12-10') === 2);
  ok('U7 hepatitis B offer due 10 working days after assignment (Mon–Fri)', K.hepbDue('2026-12-10') === '2026-12-24');
  ok('U7 the 300A: January = get it certified, Feb 1 – Apr 30 = posted', K.postWindow('2027-01-15').phase === 'prep' && K.postWindow('2027-02-03').phase === 'post' && K.postWindow('2027-06-01').phase === 'off');
  const hb = K.paper('hepb', 'es', {});
  ok('U8 hepatitis B declination: the exact OSHA Appendix A English text is on the Spanish copy too', /I understand that due to my occupational exposure to blood or other potentially infectious materials I may be at risk of acquiring hepatitis B virus \(HBV\) infection/.test(hb) && /translation|traducción/i.test(hb));
  ok('U8 every paper renders in EN and ES with no navy', K.PAPERS.every(p => { const a = K.paper(p.id, 'en', {}), b = K.paper(p.id, 'es', {}); return a && b && !/#1e3a8a|#172554|#0b1f4b|navy/i.test(a + b); }));
  ok('U9 the quick residential JHA list is the key checks only', K.JHA_QUICK.join() === 'floors,power,gas,cat,mold,year');
}

/* ── V · the server: the serious-incident alert (the only safety message), the incident store, no message for missing papers ── */
{
  const SAF = require(path.join(BUILD, 'netlify/functions/_lib/safetyalert.js'));
  const posts = [], texts = []; let quiet = false; const KV = { gc_safety_role: { email: 'coord@example.com', name: 'Demo Coordinator' }, gc_owner_roles: null };
  const deps = { now: () => Date.parse('2026-12-10T15:00:00Z'), kvGet: async k => KV[k], people: async () => ({ users: [{ id: 'u1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true, title: 1 }], staff: [] }),
    post: async m => { posts.push(m); return true; }, todo: async it => { TODOS.push(it); return true; }, quiet: async () => quiet, textsOn: async () => true, text: async (e, b) => { texts.push({ e, b }); return { sent: 1 }; } };
  const TODOS = [];
  let r = await SAF.severe({ id: 'I1', pid: 'J1', job: 'Demo Oak Plaza', date: '2026-12-10', severe: { hosp: true } }, { name: 'Demo PM' }, deps);
  ok('V1 a hospital admission → the Safety Coordinator AND the owners get a 🔔 notice + a To-Do line, "within 24 hours" — never a text', r.told >= 2 && r.todos === r.told && posts.some(m => m.tags[0] === 'coord@example.com') && posts.every(m => /within 24 hours/.test(m.text)) && texts.length === 0 && TODOS.every(x => /within 24 hours/.test(x.label)), r);
  posts.length = 0; texts.length = 0; TODOS.length = 0;
  r = await SAF.severe({ id: 'I2', job: 'Demo', date: '2026-12-10', severe: { death: true } }, { name: 'Demo PM' }, deps);
  ok('V1 a death → "within 8 hours", the notice and the To-Do line, no text', r.told >= 2 && texts.length === 0 && /within 8 hours/.test(posts[0].text) && TODOS.length === r.told, r);
  posts.length = 0; KV.gc_safety_role = null; quiet = false;
  r = await SAF.severe({ id: 'I3', job: 'Demo', severe: { eye: true } }, {}, deps);
  ok('V1 no Safety Coordinator set → the owners still get it', r.told >= 1 && !posts.some(m => m.tags[0] === 'coord@example.com'));
  posts.length = 0; r = await SAF.severe({ id: 'I4', job: 'Demo', severe: {} }, {}, deps);
  ok('V2 a non-serious report sends nothing', r.told === 0 && posts.length === 0);
  const LIB = require(path.join(BUILD, 'netlify/functions/_lib/envcomp.js'));
  let store = {}; const calls = []; const md = { medGet: async () => JSON.parse(JSON.stringify(store)), medPut: async v => { store = v; }, kvGet: async () => null, kvPut: async () => {}, mail: async () => calls.push('mail'), todo: async () => calls.push('todo'), todoDone: async () => {}, safetyAlert: async (rec) => { calls.push('alert:' + Object.keys(rec.severe).join()); return { told: 2 }; } };
  let o = await LIB.medOp({ email: 'pm@grayco-cs.com', name: 'Demo PM', priv: false }, { op: 'incident', pid: 'J1', job: 'Demo', email: 'tech@grayco-cs.com', rec: { type: 'Injury', what: 'Cut hand on drywall', outcome: { daysAway: 2 }, severe: { hosp: true } } }, md);
  ok('V3 any staff member (the PM) reports an incident into the private store; the serious one calls the alert', o.code === 200 && store.incidents.length === 1 && calls.includes('alert:hosp'), o);
  o = await LIB.medOp({ email: 'pm@grayco-cs.com', priv: false }, { op: 'incidents' }, md);
  ok('V3 the OSHA cases are read only by admins / the Office Manager', o.code === 403);
  o = await LIB.medOp({ email: 'office@grayco-cs.com', priv: true }, { op: 'incidents' }, md);
  ok('V3 …who get the cases for the 300 / 300A', o.code === 200 && o.out.cases.length === 1);
  const blk = fs.readFileSync(path.join(BUILD, 'tools/safetytrain_block.js'), 'utf8');
  ok('V4 missing papers never message anyone (no fetch for escalations; the To-Do line only)', /function escalate\(\)\{ return null; \}/.test(blk.replace(/\s+/g, '')) || /function escalate\(\){ return null; }/.test(blk));
}

/* ── A · the CRM ── */
if (process.env.SAFETY_UI !== '0') {
  const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
  const H = await import(pathToFileURL(HARNESS).href);
  const { computer, signIn, sleep, cset, cget, resetCloud, onFn, ACCOUNTS } = H;
  const OWNER = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com', TECH = 'sbiffle@grayco-cs.com', CO = 'ngray@grayco-cs.com';
  const at = new Date(Date.now() - 864e5).toISOString();
  resetCloud();
  cset('users', [{ id: 'u1', name: ACCOUNTS[OWNER].name, email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
    { id: 'u3', name: 'Demo Tech', email: TECH, role: 'Mitigation Tech', active: true }, { id: 'u4', name: 'Demo Coordinator', email: CO, role: 'Admin', active: true }, { id: 'u5', name: 'Demo Field Lead', email: 'fieldlead@example.com', role: 'Mitigation Tech', role2: 'Assistant PM', active: true }]);
  cset('projects', [
    { id: 'SP1', name: 'Demo Oak Plaza — Water Loss', client: 'Demo Oak Plaza LLC', type: 'Water Mitigation', companyId: 'mitigation', isCommercial: true, yearBuilt: 1972, address: '100 Demo Oak Plaza, Memphis, TN 38103', status: 'In Progress', pm: 'Demo PM', crew: ['Demo Tech'], subs: [{ name: 'Demo Drywall LLC', status: 'assigned', trade: 'Drywall' }], notes: 'Category 3 sewage backup in the first-floor suites; odor treatment with ozone after demo.', createdAt: at, updatedAt: at },
    { id: 'SP3', name: 'Demo Pine Tower — Fire', client: 'Demo Pine Tower LLC', type: 'Fire restoration', companyId: 'mitigation', isCommercial: true, yearBuilt: 2004, address: '300 Demo Pine Ave, Memphis, TN 38117', status: 'In Progress', pm: 'Demo PM', crew: ['Demo Field Lead', 'Demo Tech'], notes: 'Smoke and soot on floors 3-4.', createdAt: at, updatedAt: at },
    { id: 'SP2', name: 'Demo Elm Street — Mold', client: 'Ann Demo', type: 'Mold remediation', companyId: 'mitigation', yearBuilt: 1986, address: '22 Demo Elm St, Memphis, TN 38104', status: 'In Progress', pm: 'Demo PM', crew: ['Demo Tech'], notes: 'Mold behind the bathroom vanity, about 20 sq ft.', createdAt: at, updatedAt: at }]);
  cset('schedule', []);
  cset('gc_train_p_' + TECH.replace(/[^a-z0-9@]+/g, '_'), { who: TECH, name: 'Demo Tech', done: {} });
  /* the seat is a setting that points at a person — seeded here only (made-up) */
  let SEAT = { email: CO, name: 'Demo Coordinator' };
  onFn('texts', ({ query, body, method }) => query.safetyrole ? (method === 'POST' ? (SEAT = body.email ? { email: body.email, name: 'Demo Coordinator' } : null, { ok: true, holder: SEAT }) : { ok: true, holder: SEAT }) : { ok: true });
  const ESC = []; onFn('envcomp', ({ body }) => { if (body && body.op === 'safetyesc') ESC.push(body); return { ok: true, cases: [] }; });
  const A = await computer('Owner', { build: BUILD, viewport: { width: 1440, height: 1000 } });
  const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 2, mobile: false });
  await signIn(A, OWNER, 20000);
  const wait = async (f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
  ok('A0 the CRM is up with SAFETYTRAIN', !!await wait(() => window._gcSafety && window._gcSafetyCore && window._gcTrain && (window._crm.projects || []).length >= 2 && typeof window._navToJob === 'function', null, 90000));
  await sleep(4500);
  if (SHOTS !== '0') fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (n, clip) => { if (SHOTS === '0') return; await sleep(400); await A.page().screenshot({ path: path.join(SHOTS, 'safetytrain_' + n + '.png'), fullPage: false }).catch(e => console.log('shot failed', n, e.message)); };
  const shotEl = async (n, sel) => { if (SHOTS === '0') return; await sleep(400); const el = await A.page().$(sel); if (el) await el.screenshot({ path: path.join(SHOTS, 'safetytrain_' + n + '.png') }).catch(e => console.log('shot failed', n, e.message)); else await shot(n); };
  const lang = l => A.ev(l => window._gcSafety.setLang(l), l);
  const close = () => A.ev(() => document.querySelectorAll('.gcsf-ov').forEach(x => x.remove()));

  /* 1 · the course */
  await A.ev(() => window._gcTrain.open()); await sleep(1500);
  await A.ev(() => { const b = document.querySelector('[data-tr="mod"][data-m="b:safety-program"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); }); await sleep(800);
  const crs = await A.ev(() => { const m = document.querySelector('[data-trmod="b:safety-program"]'); return m ? { t: m.textContent, parts: m.querySelectorAll('.gctr-part').length, pdf: !!m.querySelector('a[href$="GrayCo_Restoration_Safety_Program.pdf"]'), sign: !!m.querySelector('[data-sf="ack"]') } : null; });
  ok('A1 🎓 Training shows the Restoration Safety Program: its parts, the PDF, the signing box', crs && crs.parts >= 12 && crs.pdf && crs.sign, crs);
  await A.ev(() => { const m = document.querySelector('[data-trmod="b:safety-program"]'); if (m) m.scrollIntoView(); }); await shot('1');
  await lang('es'); await sleep(900);
  await A.ev(() => { const b = document.querySelector('[data-tr="mod"][data-m="b:safety-program"]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); const m = document.querySelector('[data-trmod="b:safety-program"]'); if (m) m.scrollIntoView(); }); await sleep(700);
  ok('A1 EN / ES: the same course in Spanish', /Programa de Seguridad|Alcance|EPP/.test(await A.ev(() => (document.querySelector('[data-trmod="b:safety-program"]') || {}).textContent || '')));
  await shot('1_es'); await lang('en');
  await A.ev(() => { const b = document.querySelector('[data-tr="mod"][data-m="b:hst-guide"]'); if (b) { b.click(); b.scrollIntoView(); } }); await sleep(700); await shot('1_hst');
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(1000);

  /* 2 · the job panel: commercial and residential */
  /* the offline harness does not open the job page (with or without this patch), so the panel is mounted on a plain host the way the job page mounts it */
  const openJob = async pid => { await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(800); await A.ev(id => window._navToJob(id), pid); await sleep(2500); await A.ev(() => window._gcSafety.paintJob());
    let t = await wait(pid => { const x = document.getElementById('gcsf-job'); return x && x.getAttribute('data-pid') === pid ? x.textContent : null; }, pid, 4000);
    if (!t) t = await A.ev(pid => { let h = document.getElementById('st-host'); if (!h) { h = document.createElement('div'); h.id = 'st-host'; h.style.cssText = 'position:absolute;left:220px;top:60px;right:20px;z-index:2147483000;background:#f5f5f4;padding:14px;border-radius:12px'; document.body.appendChild(h); } h.innerHTML = '<h2 style="font:700 20px Arial;margin:0 0 6px">' + window._crm.projects.find(x => x.id === pid).name + '</h2>'; const el = window._gcSafety.mount(pid, h); return el ? el.textContent : null; }, pid);
    return t; };
  const unhost = () => A.ev(() => { const h = document.getElementById('st-host'); if (h) h.remove(); });
  let t1 = await openJob('SP1');
  ok('A2 the commercial job: 🦺 Safety docs with JHA, emergency card, sign-in sheet, sub ack, training, lead, asbestos, BBP, ozone — PM signs', t1 && /COMMERCIAL/.test(t1) && /Demo Drywall LLC/.test(t1) && /Job PM: Demo PM/.test(t1) && /Daily safety check/i.test(t1) && /SDS list/.test(t1) && /ozone/i.test(t1) && /hepatitis B/i.test(t1), t1 && t1.slice(0, 600));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_commercial', '#st-host');
  let t2 = await openJob('SP2');
  ok('A2 the residential job (no Commercial box → residential): every paper "Optional — open / print", no missing chip', t2 && /RESIDENTIAL/.test(t2) && /treated as residential/.test(t2) && /every paper optional/.test(t2) && /Optional — open \/ print/.test(t2) && !/Missing/.test(t2) && !/⚠ \d+ safety/.test(t2), t2 && t2.slice(0, 600));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_residential2', '#st-host');
  ok('A2 opening the panel stamps when each paper went missing on the commercial job (no timers); the residential job gets none', !!await wait(() => { const p = window._crm.projects.find(x => x.id === 'SP1'); return p.safety && p.safety.missSince && p.safety.missSince.jha; }, null, 15000) && await A.ev(() => { const p = window._crm.projects.find(x => x.id === 'SP2'); return !(p.safety && p.safety.missSince && Object.keys(p.safety.missSince).length); }));
  await A.ev(() => { window._setProjects(prev => prev.map(x => x.id === 'SP1' ? Object.assign({}, x, { safety: Object.assign({}, x.safety, { missSince: {} }), updatedAt: new Date().toISOString() }) : x)); });
  await sleep(500); await A.ev(() => window._supaUpsertNow('projects', window._crm.projects));
  ok('A2 a job save runs the commercial rules check (missSince stamped again after the save)', !!await wait(() => { const p = window._crm.projects.find(x => x.id === 'SP1'); return p.safety && p.safety.missSince && p.safety.missSince.jha; }, null, 15000));

  await unhost();
  /* 2b · the commercial daily safety check (the Safety section of the daily log) */
  await openJob('SP1'); await A.ev(() => { const b = document.querySelector('#gcsf-job [data-sf="daily"]'); if (b) b.click(); }); await sleep(700);
  ok('A2b the commercial daily safety check opens (4 questions + sign)', await A.ev(() => { const m = document.getElementById('gcsf-daily'); return !!m && m.querySelectorAll('input[type=radio]').length === 8; }));
  await A.ev(() => { const m = document.getElementById('gcsf-daily'); ['hazards:no', 'ppe:yes', 'signin:yes', 'incidents:no'].forEach(x => { const [k, v] = x.split(':'); const r = m.querySelector('input[name="gcsf-d-' + k + '"][value="' + v + '"]'); if (r) r.checked = true; }); m.querySelector('[data-d="note"]').value = 'Negative air running; P100s on the crew in suite 104.'; });
  await shot('daily');
  await A.ev(() => document.querySelector('#gcsf-daily [data-sfd]').click()); await sleep(900);
  ok('A2b saved into today\'s daily log (safetyCheck) and the panel row turns done', !!await wait(() => { const sb = window._gcRP && window._gcRP.site && window._gcRP.site(); const d = new Date(); const td = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); const lg = sb && sb.logGet('SP1', td); return lg && lg.safetyCheck && lg.safetyCheck.sig && lg.safetyCheck.sig.name; }, null, 8000));
  await unhost(); await close();
  /* 3 · the JHA: residential quick (EN, ES), commercial full; signed by the PM; versions kept */
  await A.ev(() => window._gcSafety.jhaForm('SP2')); await sleep(600);
  const q = await A.ev(() => { const m = document.getElementById('gcsf-jha'); return m ? { n: m.querySelectorAll('[data-j]').length, t: m.querySelector('h2').textContent } : null; });
  ok('A3 residential → the quick JHA (key checks only)', q && /quick/.test(q.t) && q.n < 14, q);
  await shot('2_quick');
  await lang('es'); await sleep(500); await A.ev(() => { const m = document.getElementById('gcsf-jha'); if (!m) window._gcSafety.jhaForm('SP2'); }); await sleep(500);
  ok('A3 the JHA in Spanish', /Evaluación de Peligros/.test(await A.ev(() => (document.querySelector('#gcsf-jha h2') || {}).textContent || '')));
  await shot('2_es'); await lang('en'); await close(); await A.ev(() => window._gcSafety.jhaForm('SP1')); await sleep(600);
  const fl = await A.ev(() => document.querySelectorAll('#gcsf-jha [data-j]').length);
  ok('A3 commercial → the full JHA', fl > 25, fl);
  await shot('2');
  await A.ev(() => { const m = document.getElementById('gcsf-jha'); m.querySelector('[data-j="power"]').checked = true; m.querySelector('textarea[data-j="controls"]').value = 'Power off at the panel; containment and negative air; P100 full-face for Cat 3.'; m.querySelector('select[data-j="ppe"]').value = 'cat3'; m.querySelector('[data-j="signer"]').value = 'Demo PM'; m.querySelector('[data-sfj="save"]').click(); });
  ok('A3 signed and saved in the job file (version 1, no approval step)', !!await wait(() => { const p = window._crm.projects.find(x => x.id === 'SP1'); const j = p.safety && p.safety.jha; return j && j.length === 1 && j[0].v === 1 && j[0].sig.name === 'Demo PM' && j[0].ppe === 'cat3'; }, null, 10000));
  await sleep(800); await openJob('SP1'); await sleep(500);
  ok('A3 the panel shows the JHA done', /JHA|hazard/i.test(await A.ev(() => (document.querySelector('#gcsf-job tr[data-rule="jha"]') || {}).textContent || '')) && await A.ev(() => !!document.querySelector('#gcsf-job tr[data-rule="jha"] .chip.ok')));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_commercial_after', '#st-host'); await unhost();

  /* 4 · ⚙ Rules (admin), Documents */
  await A.ev(() => window._gcSafety.open('rules')); await sleep(900);
  const rl = await A.ev(() => { const m = document.getElementById('gcsf-hub'); return m ? { rows: m.querySelectorAll('tr[data-rule]').length, t: m.textContent, jcom: (m.querySelector('[data-sf-gcom="jha"]') || {}).value, jres: (m.querySelector('[data-sf-gres="jha"]') || {}).value, ask: (m.querySelector('[data-sf-askto="jha"]') || {}).value, sc: (m.querySelector('[data-sf-scope="subs"]') || {}).value } : null; });
  ok('A4 ⚙ Rules: every rule with mode, applies to, Block / Warn commercial + residential, who signs, ask-first → the PM', rl && rl.rows === K.RULES.length && rl.jcom === 'warn' && rl.jres === 'opt' && rl.ask === 'pm' && rl.sc === 'com' && /Safety Coordinator: Demo Coordinator/.test(rl.t), rl && Object.assign({}, rl, { t: rl.t.slice(0, 300) }));
  await shot('rules');
  await A.ev(() => { const s = document.querySelector('[data-sf-gres="jha"]'); s.value = 'block'; document.querySelector('[data-sf="saverules"]').click(); });
  ok('A4 saving the rules → gc_kv gc_safety_cfg (residential JHA → Block), the change logged', !!await wait(() => true) && await (async () => { for (let i = 0; i < 30; i++) { const c = cget('gc_safety_cfg'); if (c && c.rules && c.rules.jha && c.rules.jha.gateRes === 'block') return c.log.length >= 1; await sleep(300); } return false; })());
  await A.ev(() => { const s = document.querySelector('[data-sf-gres="jha"]'); if (s) { s.value = 'opt'; document.querySelector('[data-sf="saverules"]').click(); } }); await sleep(800);
  await A.ev(() => window._gcSafety.open('docs')); await sleep(700);
  const dl = await A.ev(() => document.querySelectorAll('#gcsf-hub [data-sf="paper"][data-l="es"]').length);
  ok('A5 Documents: every paper with EN and ES', dl === K.PAPERS.length, dl);
  await shot('3');
  await close();

  /* 4b · the small amber chip on the Projects list */
  await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(1500); await A.ev(() => window._gcSafety.paintChips()); await sleep(300);
  const chips = await A.ev(() => [...document.querySelectorAll('.gcsf-chip[data-gcsf-chip]')].map(x => x.getAttribute('data-gcsf-chip') + ':' + x.textContent));
  const d3 = await A.ev(() => { const E = window._gcSafety.evalJob(window._crm.projects.find(x => x.id === 'SP3')); const r = E.rows.find(x => x.id === 'daily'); return { fill: (r.fillers || []).map(x => x.name), st: r.status }; });
  ok('A6 an APM through role2 ("Also works as") counts as the super: the daily check is theirs, not the PM\'s', d3.fill.join() === 'Demo Field Lead' && /missing|later/.test(d3.st), d3);
  const d1 = await A.ev(() => window._gcSafety.evalJob(window._crm.projects.find(x => x.id === 'SP1')).rows.find(x => x.id === 'daily').status);
  ok('A6 no super / APM on the job → the daily check is "not due"', d1 === 'notdue', d1);
  ok('A6 the Projects list: a small "⚠ 1 safety doc" chip only on the commercial job whose JHA is missing (signed / residential: none; no popup, no bar)', !chips.some(c => /^SP1:/.test(c)) && chips.some(c => /^SP3:⚠ 1 safety doc/.test(c)) && !chips.some(c => /^SP2:/.test(c)) && !await A.ev(() => !!document.querySelector('.gcsf-ov')), chips);
  await shot('chips');
  /* 5 · each paper, EN, and one Spanish per form type */
  if (SHOTS !== '0') {
    const pg = await A.ctx.newPage(); const c2 = await A.ctx.newCDPSession(pg); await c2.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1200, deviceScaleFactor: 2, mobile: false });
    const ctx = { job: { name: 'Demo Oak Plaza — Water Loss', address: '100 Demo Oak Plaza, Memphis, TN 38103' }, coordinator: 'Demo Coordinator', person: 'Demo Tech', date: '2026-12-10', trainer: 'Demo PM', sub: 'Demo Drywall LLC', ecard: { address: '100 Demo Oak Plaza, Memphis, TN 38103', exit1: 'Front lobby doors', exit2: 'Rear loading dock', meet: 'Parking lot light pole #3', hospital: 'Demo General Hospital', hospitalAddr: '1 Demo Medical Dr · 555-0100', lead: 'Demo PM 555-0101' } };
    Object.assign(ctx, await A.ev(() => window._gcSafety.brand({})));
    ok('S1 the papers carry the CRM\'s own logo header (window._gcDocHeader)', /data-gc-logo/.test(ctx.head || '') && /^data:image|grayco-logo/.test(ctx.logo || ''));
    for (const p of K.PAPERS) for (const l of ['en', 'es']) { const h = K.paper(p.id, l, ctx); await pg.setContent(h, { waitUntil: 'load' }).catch(() => {}); await pg.screenshot({ path: path.join(SHOTS, 'safetytrain_paper_' + p.id + '_' + l + '.png'), fullPage: true }).catch(() => {}); }
    await pg.close();
  }
  /* 6 · the PM's To-Do: ONE quiet line per job */
  const P = await computer('PM', { build: BUILD, viewport: { width: 1440, height: 1000 } });
  const cdp2 = await P.ctx.newCDPSession(P.page()); await cdp2.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 2, mobile: false });
  await signIn(P, PM, 20000);
  await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 90000) { if (await P.ev(() => !!(window._gcSafety && (window._crm.projects || []).length >= 2)).catch(() => false)) break; await sleep(500); } })(); await sleep(5000);
  const td = await P.ev(() => window._gcSafety.todo().map(x => ({ key: x.key, title: x.title, prio: x.prio })));
  ok('A7 the PM: ONE quiet line only on the commercial job whose JHA is missing (SP3); none once signed (SP1), none on residential, no daily line ever', td.filter(x => /^sf/.test(x.key)).length === 1 && td.some(x => x.key === 'sf:SP3') && td.filter(x => /^sf:/.test(x.key)).every(x => /^⚠ \d+ safety doc/.test(x.title) && x.prio === 'low'), td);
  await P.ev(() => { try { window._setView('todo'); } catch (e) {} }); await sleep(3000);
  for (const t of ['Today — overdue & due today', 'Yours']) { await P.page().getByText(t, { exact: false }).first().click({ timeout: 4000 }).catch(() => {}); await sleep(700); }
  const seen = await P.ev(() => /safety doc/.test(document.body.innerText));
  ok('A7 the line shows in the PM\'s To-Do list', seen);
  await P.ev(() => { const el = [...document.querySelectorAll('*')].find(x => x.children.length < 6 && /⚠ \d+ safety docs? — Demo Oak/.test(x.textContent || '')); if (el) el.scrollIntoView({ block: 'center' }); });
  await sleep(500); if (SHOTS !== '0') await P.page().screenshot({ path: path.join(SHOTS, 'safetytrain_todo.png') }).catch(() => {});
  await P.close().catch(() => {});
  ok('A9 no alert() / confirm() / prompt()', A.dialogs.length === 0, A.dialogs);
  ok('A9 no page errors from SAFETYTRAIN', !A.errs.some(e => /gcsf|_gcSafety|safety-core/.test(e)) && !(await A.ev(() => window.__gcSfErr || '')), A.errs.slice(0, 5));
  await A.close().catch(() => {});
}
const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
