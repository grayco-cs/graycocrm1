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
  ok('U2 commercial water job: JHA, emergency card, sign-in sheet, sub ack, training, lead, asbestos, BBP, ozone', ids(C1) === 'jha,ecard,signin,subs,train,lead,asb,bbp,ozone', ids(C1));
  ok('U2 nothing blocks by default (JHA Warn on both scopes)', C1.block.length === 0 && C1.rows.find(r => r.id === 'jha').gate === 'warn');
  const R1 = ev(job({ yearBuilt: 1990, notes: 'mold in the closet' }), { subs: ['Demo Drywall'] });
  ok('U3 a job without the Commercial box counts as residential: no sign-in sheet, no sub ack, the emergency card is optional', R1.facts.scope === 'res' && !R1.facts.scopeSet && ids(R1) === 'jha,ecard,train,mold' && R1.rows.find(r => r.id === 'ecard').status === 'optional', ids(R1));
  const R2 = ev(job({ yearBuilt: 1990 }), {}, { rules: { jha: { gateRes: 'block' } } });
  ok('U4 Block is set separately for residential', R2.block.map(r => r.id).join() === 'jha' && ev(job({ isCommercial: true }), {}, { rules: { jha: { gateRes: 'block' } } }).block.length === 0);
  const A1 = ev(job({ isCommercial: true, yearBuilt: 1990 }), {}, { rules: { ecard: { mode: 'ask' } } });
  ok('U5 "Ask first" waits for approval and goes to the job PM by default', A1.rows.find(r => r.id === 'ecard').status === 'ask' && A1.rows.find(r => r.id === 'ecard').askTo === 'pm');
  ok('U5 Off removes it; scope "commercial" keeps it off residential', !ids(ev(job({ isCommercial: true }), {}, { rules: { jha: { mode: 'off' } } })).includes('jha') && !ids(ev(job({}), {}, { rules: { lead: { scope: 'com' } } , })).includes('lead'));
  const st = ev(job({ isCommercial: true, safety: { missSince: { jha: '2026-12-04' } } }), {});
  ok('U6 more than 2 work days missing → stale (escalation to the Safety Coordinator)', st.rows.find(r => r.id === 'jha').stale === true && K.workDaysBetween('2026-12-08', '2026-12-10') === 2);
  ok('U7 hepatitis B offer due 10 working days after assignment (Mon–Fri)', K.hepbDue('2026-12-10') === '2026-12-24');
  ok('U7 the 300A: January = get it certified, Feb 1 – Apr 30 = posted', K.postWindow('2027-01-15').phase === 'prep' && K.postWindow('2027-02-03').phase === 'post' && K.postWindow('2027-06-01').phase === 'off');
  const hb = K.paper('hepb', 'es', {});
  ok('U8 hepatitis B declination: the exact OSHA Appendix A English text is on the Spanish copy too', /I understand that due to my occupational exposure to blood or other potentially infectious materials I may be at risk of acquiring hepatitis B virus \(HBV\) infection/.test(hb) && /translation|traducción/i.test(hb));
  ok('U8 every paper renders in EN and ES with no navy', K.PAPERS.every(p => { const a = K.paper(p.id, 'en', {}), b = K.paper(p.id, 'es', {}); return a && b && !/#1e3a8a|#172554|#0b1f4b|navy/i.test(a + b); }));
  ok('U9 the quick residential JHA list is the key checks only', K.JHA_QUICK.join() === 'floors,power,gas,cat,mold,year');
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
    { id: 'u3', name: 'Demo Tech', email: TECH, role: 'Mitigation Tech', active: true }, { id: 'u4', name: 'Demo Coordinator', email: CO, role: 'Admin', active: true }]);
  cset('projects', [
    { id: 'SP1', name: 'Demo Oak Plaza — Water Loss', client: 'Demo Oak Plaza LLC', type: 'Water Mitigation', companyId: 'mitigation', isCommercial: true, yearBuilt: 1972, address: '100 Demo Oak Plaza, Memphis, TN 38103', status: 'In Progress', pm: 'Demo PM', crew: ['Demo Tech'], subs: [{ name: 'Demo Drywall LLC', status: 'assigned', trade: 'Drywall' }], notes: 'Category 3 sewage backup in the first-floor suites; odor treatment with ozone after demo.', createdAt: at, updatedAt: at },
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
  const openJob = async pid => { await A.ev(() => { try { window._setView('projects'); } catch (e) {} }); await sleep(800); await A.ev(id => window._navToJob(id), pid); await sleep(2500); await A.ev(() => window._gcSafety.paintJob()); return wait(pid => { const x = document.getElementById('gcsf-job'); return x && x.getAttribute('data-pid') === pid ? x.textContent : null; }, pid, 20000); };
  let t1 = await openJob('SP1');
  ok('A2 the commercial job: 🦺 Safety docs with JHA, emergency card, sign-in sheet, sub ack, training, lead, asbestos, BBP, ozone — PM signs', t1 && /COMMERCIAL/.test(t1) && /Demo Drywall LLC/.test(t1) && /Job PM: Demo PM/.test(t1) && /sign-in sheet/i.test(t1) && /ozone/i.test(t1) && /hepatitis B/i.test(t1), t1 && t1.slice(0, 600));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_commercial', '#gcsf-job');
  let t2 = await openJob('SP2');
  ok('A2 the residential job (no Commercial box → residential): JHA, optional emergency card, training, mold PPE; no sign-in sheet / sub ack', t2 && /RESIDENTIAL/.test(t2) && /treated as residential/.test(t2) && /Optional/.test(t2) && !/Sign-in sheet/.test(t2), t2 && t2.slice(0, 600));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_residential', '#gcsf-job');
  await A.ev(() => window._gcSafety.paintJob());
  ok('A2 opening the panel stamps when each paper went missing (no timers)', !!await wait(() => { const p = window._crm.projects.find(x => x.id === 'SP2'); return p.safety && p.safety.missSince && p.safety.missSince.jha; }, null, 15000));

  /* 3 · the JHA: residential quick (EN, ES), commercial full; signed by the PM; versions kept */
  await A.ev(() => window._gcSafety.jhaForm('SP2')); await sleep(600);
  const q = await A.ev(() => { const m = document.getElementById('gcsf-jha'); return m ? { n: m.querySelectorAll('[data-j]').length, t: m.querySelector('h2').textContent } : null; });
  ok('A3 residential → the quick JHA (key checks only)', q && /quick/.test(q.t) && q.n < 14, q);
  await shot('2_quick');
  await lang('es'); await sleep(500); await A.ev(() => { const m = document.getElementById('gcsf-jha'); if (!m) window._gcSafety.jhaForm('SP2'); }); await sleep(500);
  ok('A3 the JHA in Spanish', /Evaluación de Peligros/.test(await A.ev(() => (document.querySelector('#gcsf-jha h2') || {}).textContent || '')));
  await shot('2_es'); await lang('en'); await close();
  await openJob('SP1'); await A.ev(() => window._gcSafety.jhaForm('SP1')); await sleep(600);
  const fl = await A.ev(() => document.querySelectorAll('#gcsf-jha [data-j]').length);
  ok('A3 commercial → the full JHA', fl > 25, fl);
  await shot('2');
  await A.ev(() => { const m = document.getElementById('gcsf-jha'); m.querySelector('[data-j="power"]').checked = true; m.querySelector('textarea[data-j="controls"]').value = 'Power off at the panel; containment and negative air; P100 full-face for Cat 3.'; m.querySelector('select[data-j="ppe"]').value = 'cat3'; m.querySelector('[data-j="signer"]').value = 'Demo PM'; m.querySelector('[data-sfj="save"]').click(); });
  ok('A3 signed and saved in the job file (version 1, no approval step)', !!await wait(() => { const p = window._crm.projects.find(x => x.id === 'SP1'); const j = p.safety && p.safety.jha; return j && j.length === 1 && j[0].v === 1 && j[0].sig.name === 'Demo PM' && j[0].ppe === 'cat3'; }, null, 10000));
  await sleep(800); await A.ev(() => window._gcSafety.paintJob()); await sleep(500);
  ok('A3 the panel shows the JHA done', /JHA|hazard/i.test(await A.ev(() => (document.querySelector('#gcsf-job tr[data-rule="jha"]') || {}).textContent || '')) && await A.ev(() => !!document.querySelector('#gcsf-job tr[data-rule="jha"] .chip.ok')));
  await A.ev(() => { const x = document.getElementById('gcsf-job'); if (x) x.scrollIntoView(); }); await shotEl('job_commercial_after', '#gcsf-job');

  /* 4 · ⚙ Rules (admin), Documents */
  await A.ev(() => window._gcSafety.open('rules')); await sleep(900);
  const rl = await A.ev(() => { const m = document.getElementById('gcsf-hub'); return m ? { rows: m.querySelectorAll('tr[data-rule]').length, t: m.textContent, jcom: (m.querySelector('[data-sf-gcom="jha"]') || {}).value, jres: (m.querySelector('[data-sf-gres="jha"]') || {}).value, ask: (m.querySelector('[data-sf-askto="jha"]') || {}).value, sc: (m.querySelector('[data-sf-scope="subs"]') || {}).value } : null; });
  ok('A4 ⚙ Rules: every rule with mode, applies to, Block / Warn commercial + residential, who signs, ask-first → the PM', rl && rl.rows === K.RULES.length && rl.jcom === 'warn' && rl.jres === 'warn' && rl.ask === 'pm' && rl.sc === 'com' && /Safety Coordinator: Demo Coordinator/.test(rl.t), rl && Object.assign({}, rl, { t: rl.t.slice(0, 300) }));
  await shot('rules');
  await A.ev(() => { const s = document.querySelector('[data-sf-gres="jha"]'); s.value = 'block'; document.querySelector('[data-sf="saverules"]').click(); });
  ok('A4 saving the rules → gc_kv gc_safety_cfg (residential JHA → Block), the change logged', !!await wait(() => true) && await (async () => { for (let i = 0; i < 30; i++) { const c = cget('gc_safety_cfg'); if (c && c.rules && c.rules.jha && c.rules.jha.gateRes === 'block') return c.log.length >= 1; await sleep(300); } return false; })());
  await A.ev(() => { const s = document.querySelector('[data-sf-gres="jha"]'); if (s) { s.value = 'warn'; document.querySelector('[data-sf="saverules"]').click(); } }); await sleep(800);
  await A.ev(() => window._gcSafety.open('docs')); await sleep(700);
  const dl = await A.ev(() => document.querySelectorAll('#gcsf-hub [data-sf="paper"][data-l="es"]').length);
  ok('A5 Documents: every paper with EN and ES', dl === K.PAPERS.length, dl);
  await shot('3');
  await close();

  /* 5 · each paper, EN, and one Spanish per form type */
  if (SHOTS !== '0') {
    const pg = await A.ctx.newPage(); const c2 = await A.ctx.newCDPSession(pg); await c2.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1200, deviceScaleFactor: 2, mobile: false });
    const ctx = { job: { name: 'Demo Oak Plaza — Water Loss', address: '100 Demo Oak Plaza, Memphis, TN 38103' }, coordinator: 'Demo Coordinator', person: 'Demo Tech', date: '2026-12-10', trainer: 'Demo PM', sub: 'Demo Drywall LLC', ecard: { address: '100 Demo Oak Plaza, Memphis, TN 38103', exit1: 'Front lobby doors', exit2: 'Rear loading dock', meet: 'Parking lot light pole #3', hospital: 'Demo General Hospital', hospitalAddr: '1 Demo Medical Dr · 555-0100', lead: 'Demo PM 555-0101' } };
    for (const p of K.PAPERS) for (const l of ['en', 'es']) { const h = K.paper(p.id, l, ctx); await pg.setContent(h, { waitUntil: 'load' }).catch(() => {}); await pg.screenshot({ path: path.join(SHOTS, 'safetytrain_paper_' + p.id + '_' + l + '.png'), fullPage: true }).catch(() => {}); }
    await pg.close();
  }
  ok('A9 no alert() / confirm() / prompt()', A.dialogs.length === 0, A.dialogs);
  ok('A9 no page errors from SAFETYTRAIN', !A.errs.some(e => /gcsf|_gcSafety|safety-core/.test(e)) && !(await A.ev(() => window.__gcSfErr || '')), A.errs.slice(0, 5));
  await A.close().catch(() => {});
}
const pass = R.filter(Boolean).length; console.log('\n' + pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
