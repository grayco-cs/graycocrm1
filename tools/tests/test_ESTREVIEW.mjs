// test_ESTREVIEW.mjs <build> — owner decisions from the estimating review (12/13):
//  1 one margin source by job type (Commercial 25 / 20 over $500k, Residential 40, Insurance 40, Roofing 50, New construction 25),
//  2 every multiplier reads "20% margin (1.25×)", 3 signed estimate → three kickoff cards (nothing sent), 4 the portal shows a
//  proposal only after Send is approved, 5 every start lands in one estimate shape, 6 default layout per job type / no 5-page layout,
//  7 estimate follow-ups are never auto-approved, 8 the background proposal maker (ON since APPRTRUST 12/16) never posts or sends. Made-up data only; nothing leaves.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
import { computer, signIn, sleep, cset, resetCloud, waitFor, ACCOUNTS } from './lib/wN/harness_ER.mjs';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/estreview';
fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const L = f => require(path.join(build, 'netlify/functions', f));

/* ── server side (node) ── */
const ES = L('_lib/estshape.js');
ok('the page copy estshape-core.js is the same file as _lib/estshape.js', fs.readFileSync(path.join(build, 'estshape-core.js'), 'utf8') === fs.readFileSync(path.join(build, 'netlify/functions/_lib/estshape.js'), 'utf8'));
ok('label: 1.25 → "20% margin (1.25×)", 1.6667 → "40% margin (1.67×)"', ES.label(1.25) === '20% margin (1.25×)' && ES.label(1 / 0.6) === '40% margin (1.67×)', [ES.label(1.25), ES.label(1 / 0.6)]);
const P = (t, n) => ES.pctFor(t, n, ES.cfgFrom({}));
ok('defaults: Commercial 25, Commercial $600k 20, Residential 40, Insurance 40, Roofing 50, New construction 25',
  P('Commercial', 100000) === 25 && P('Commercial', 600000) === 20 && P('Commercial', 500000) === 25 && P('Residential', 0) === 40 && P('Insurance', 0) === 40 && P('Roofing', 0) === 50 && P('New construction', 0) === 25,
  [P('Commercial', 100000), P('Commercial', 600000), P('Residential', 0), P('Insurance', 0), P('Roofing', 0), P('New construction', 0)]);
const cfgE = ES.cfgFrom({ estTypes: { Residential: { target: 42 } }, comMarginPct: 18 });
ok('admin edits in ⚙ Settings win (Residential 42, large commercial 18)', ES.pctFor('Residential', 0, cfgE) === 42 && ES.pctFor('Commercial', 900000, cfgE) === 18, cfgE);
ok('price = cost ÷ (1 − margin): 40% → 1.6667×', Math.abs(ES.multOf(40) - 1 / 0.6) < 1e-4, ES.multOf(40));
const sh = ES.shape({ id: 'E1', items: [{ desc: 'Demo line', qty: 2, cost: 10 }] }, { job: { type: 'Kitchen' } });
ok('one estimate shape: job type, margin target and lines filled from any start', sh.jobType === 'Residential' && sh.marginTarget === 40 && Array.isArray(sh.lines) && sh.lines.length === 1 && sh.shapeV === 1, sh);
const keep = ES.shape({ id: 'E2', jobType: 'Commercial', marginTarget: 31, jobMult: 1.45, lines: [] }, {});
ok('a saved estimate keeps its own numbers', keep.marginTarget === 31 && keep.jobMult === 1.45, keep);
ok('default layout: Residential / Roofing / Insurance → GrayCo Residential; Commercial / New construction → standard',
  ES.layoutFor('Residential') === 'grayco-resi-portal' && ES.layoutFor('Roofing') === 'grayco-resi-portal' && ES.layoutFor('Insurance') === 'grayco-resi-portal' && ES.layoutFor('Commercial') === 'std' && ES.layoutFor('New construction') === 'std');

const AA = L('_lib/autoappr.js');
ok('auto-approve never takes an estimate follow-up text (day 3 / 7)', AA.excluded({ kind: 'jan_sms', meta: { auto: 'estimate_followup' } }) === 'estfollow' && AA.excluded({ kind: 'estimate_followup', meta: {} }) === 'estfollow');
ok('auto-approve never takes a kickoff card', AA.excluded({ kind: 'welcome', meta: { kickoff: true } }) === 'kickoff');
ok('estimate follow-ups are always a card (golive.alwaysCardOf)', L('_lib/golive.js').alwaysCardOf('estimate_followup') === 'estimate_followup');
const AU = L('_lib/automations.js'); const rows = AU.ROWS || AU.rows || [];
const src = fs.readFileSync(path.join(build, 'netlify/functions/_lib/automations.js'), 'utf8');
/* APPRTRUST (owner 12/16, d99c665d): "proposal_maker and approval_escalation are ON by default" — it only MAKES the PDF and stores it
   on the job; ESTSEND (r279, 46eb0d9f): a save never posts it or sends it, only 📋 Post / 📲 Text / ✉️ E-mail / 📤 Send do */
const pmRow = (/\['proposal_maker',[^\n]*/.exec(src) || [''])[0];
ok('the background proposal maker is ON by default (APPRTRUST) and sends nothing by itself; a save never posts it (ESTSEND)', /^\['proposal_maker', 'cust', 'C', 0, 1, 'page',/.test(pmRow) && /Sends nothing by itself/.test(pmRow) && /A save never posts it or sends it/.test(pmRow), pmRow.slice(0, 200));
ok('follow-up notes say day 3 and 7 (no day 2 / 5 / 10 left in the docs)', !/day 2, 5 and 10|day 2 \/ 5 \/ 10|days 2, 5/i.test(fs.readFileSync(path.join(build, 'docs/PORTAL-SIGNATURES.md'), 'utf8')));

const K = L('_lib/estkickoff.js'); const Q = [];
K._D.on = async () => true; K._D.paused = async () => false; K._D.pmOf = () => ({ name: 'PM Demo' }); K._D.queue = async it => { Q.push(it); return true; };
const job = { id: 'pj1', name: 'Demo Kitchen', type: 'Kitchen', client: 'Demo Customer', clientEmail: 'demo@example.test', contract: 10000, drawSchedule: '30/40/30' };
let ko = await K.onSigned({ data: {}, p: job, r: { id: 'r1', kind: 'estimate' }, at: '2026-12-20T15:00:00Z' });
const kinds = Q.map(x => x.kind).join(',');
ok('signing → three PM cards: deposit invoice draft, welcome note, draft schedule', ko.cards.join(',') === 'deposit,welcome,schedule' && kinds === 'draw_draft,welcome,record_fix', { ko, kinds });
ok('deposit = the job’s own first draw (30% of 10,000) and goes through invoice approval (create_invoice draft)', Q[0].meta.amount === 3000 && Q[0].meta.apply.op === 'create_invoice' && Q[0].meta.apply.data.invoice.status === 'draft', Q[0].meta);
ok('schedule card uses the job type’s template (Residential → kitchen_bath)', Q[2].meta.apply.op === 'sched_from_template' && Q[2].meta.apply.data.tpl === 'kitchen_bath', Q[2].meta.apply);
ok('all three are never auto-approved', Q.every(x => !!AA.excluded(x)), Q.map(x => AA.excluded(x)));
Q.length = 0; K._D.paused = async () => true;
ko = await K.onSigned({ data: {}, p: Object.assign({}, job, { drawSchedule: '' , contract: 0 }), r: { id: 'r2', kind: 'contract' }, at: '2026-12-20T15:00:00Z' });
ok('data-entry mode: the cards are still made and say nothing leaves', Q.length === 3 && Q.every(x => /Data-entry mode/.test(x.html + ' ' + (x.meta.note || ''))), Q.map(x => x.kind));
ok('no deposit on the job → "enter value", no made-up amount', Q[0].meta.amount == null && /enter value/.test(Q[0].html), Q[0].meta.amount);
ok('srvapply knows the schedule op', /sched_from_template/.test(fs.readFileSync(path.join(build, 'netlify/functions/_lib/srvapply.js'), 'utf8')));

const PS = L('portal-sign.js')._ps;
const req = { id: 'q1', kind: 'estimate', refId: 'E9', status: 'pending', portalOnly: true, createdAt: '2026-12-15T10:00:00Z' };
ok('portal: a proposal posted without an approved Send is hidden', PS.visible(req, []) === false);
ok('portal: shown once the Send is approved (sent)', PS.visible(req, [{ id: 'appr_sign_q1', status: 'sent' }], { estimates: [{ id: 'E9', pid: 'pj1' }] }, { id: 'pj1' }) === true);
const aq = []; aq.__gate = { ok: true, map: { 'e:E9': { st: 'approved' } }, gf: {} };
ok('portal: shown once the portal gate is approved for that estimate', PS.visible(req, aq, { estimates: [{ id: 'E9', pid: 'pj1', portalShare: true }] }, { id: 'pj1' }) === true && PS.visible(req, aq) === false);
ok('portal: older posted proposals and other papers stay as they were', PS.visible(Object.assign({}, req, { createdAt: '2026-12-01T10:00:00Z' }), [], { estimates: [{ id: 'E9', pid: 'pj1' }] }, { id: 'pj1' }) === true && PS.visible(Object.assign({}, req, { kind: 'doc' }), []) === true);

/* ── the page (index.html) ── */
const idx = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok('the patch is idempotent ("already patched")', /already patched/.test(execFileSync('python3', [path.join(build, 'tools/patch_ESTREVIEW.py'), path.join(build, 'index.html')]).toString()));
const b64 = /var _estHTML=decodeURIComponent\(escape\(atob\('([A-Za-z0-9+/=]+)'/.exec(idx); const eh = b64 ? Buffer.from(b64[1], 'base64').toString('utf8') : '';
ok('builder: no "22% margin (default)" button; multipliers read "% margin (N×)"', eh && !/22% margin \(default\)/.test(eh) && /20% margin \(1\.25×\)/.test(eh) && !/>\s*1\.25×\s*</.test(eh) && !/>\d\.\d\d×</.test(eh), (eh.match(/.{60}>\d\.\d\d×<.{20}/) || [])[0]);
ok('the 5-page layout is gone from the design picker (old sent copies still open)', !/<option value="p5"/.test(idx) && !/value:\s*'p5'/.test(idx.slice(idx.indexOf('patch ESTREVIEW'))));
ok('estimate Save no longer posts to the portal (estflow onSave returns)', /if \(est\) return;/.test(fs.readFileSync(path.join(build, 'tools/estflow.js'), 'utf8')));

ACCOUNTS['owner@grayco-cs.com'] = { id: 'u-owner', name: 'Owner Demo', role: 'admin' };
resetCloud();
cset('users', [{ id: 'u1', name: 'Owner Demo', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
const PJ = (id, name, type, x) => Object.assign({ id, name, type, status: 'Estimating', address: id + ' Test St', created: '2026-12-01', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z' }, x || {});
cset('projects', [PJ('ph', 'Kitchen Job', 'Kitchen'), PJ('pc', 'Office TI Job', 'Commercial TI'), PJ('pr', 'Reroof Job', 'Roofing')]);
cset('estimates', []);

const runPage = async (vp, tag) => {
  const A = await computer('owner@grayco-cs.com', { build, viewport: vp, dsf: 2 });
  await signIn(A, 'owner@grayco-cs.com', 15000); await sleep(5000);
  const p = A.page();
  await waitFor(A, () => !!window._crm && !!window._gcEST3 && !!window._gcMarginCfg && !!window._gcEstShape && !document.getElementById('gc-boot-cover'), null, 240000);
  const open = async pid => { for (let k = 0; k < 4; k++) { await A.ev(pid => window._gcEST3.newEst(pid, { full: true }), pid).catch(() => null);
    const cond = pid => typeof lines !== 'undefined' && !!document.getElementById('jm-typedef') && (((typeof _gcLinkedProject === 'function' && _gcLinkedProject()) || {}).id === pid);
    if (await waitFor(A, cond, pid, 45000)) { await sleep(3000); return true; } } return false; };
  const o = await open('ph');
  const st = await A.ev(() => ({ jm: typeof jobMult !== 'undefined' ? jobMult : null, lab: (document.getElementById('jm-typedef') || {}).textContent || '', row: (document.getElementById('job-mb') || {}).textContent || '',
    act: (document.querySelector('#job-mb .mb.on, #job-mb .mb.active, #job-mb .mb.sel') || {}).textContent || '',
    pc: window._gcMarginCfg.pct('Commercial', 600000), pr: window._gcMarginCfg.pct('Roofing', 0), cfg: window._gcMarginCfg.get() }));
  if (tag === 'desktop') {
    ok('page: the builder opened on a Residential job', o, st);
    ok('page: a new Residential estimate starts at 40% margin (1.67×)', st.jm && Math.abs(st.jm - 1 / 0.6) < 0.01, st);
    ok('page: the job-type button reads "Residential default — 40% margin (1.67×)"', /Residential/.test(st.lab) && /40% margin \(1\.67×\)/.test(st.lab), st.lab);
    ok('page: no 22% / 30% relabel left on the margin row', !/22%/.test(st.row) && !/30% margin \(default\)/.test(st.row), st.row);
    ok('page: shared config — Commercial $600k 20%, Roofing 50%', st.pc === 20 && st.pr === 50, st);
    ok('page: Job Profit goals and the claims page read the same config (Residential 40, Insurance 40, Commercial 25 / 20)', st.cfg && st.cfg.Residential === 40 && st.cfg.Insurance === 40 && st.cfg.Commercial === 25 && st.cfg.CommercialLarge === 20 && /function _gcGoalDef\(\)\{ try \{ var c = window\._gcMarginCfg/.test(idx) && /function insMargin\(\)[^\n]*_gcMarginCfg/.test(idx), st.cfg);
    await A.ev(() => { const s = document.getElementById('ej-type'); s.value = 'Commercial'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
    const cm = await A.ev(() => ({ jm: jobMult, lab: (document.getElementById('jm-typedef') || {}).textContent }));
    ok('page: switching an unsaved estimate to Commercial moves it to 25% margin (1.33×)', Math.abs(parseFloat(cm.jm) - 1 / 0.75) < 0.01 && /Commercial default — 25% margin \(1\.33×\)/.test(cm.lab), cm);
    await A.ev(() => { const s = document.getElementById('ej-type'); s.value = 'Residential'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
  }
  await A.ev(() => { const e = document.getElementById('job-mb'); e && e.scrollIntoView({ block: 'center' }); }); await sleep(500);
  await p.screenshot({ path: SHOTS + '/estreview_margin_' + tag + '.png' });
  await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /settings/i.test(x.textContent)); t && t.click(); }); await sleep(1800);
  await A.ev(() => { const b = [...document.querySelectorAll('[data-ets-tab]')].find(x => /commercial/i.test(x.textContent) && !/new/i.test(x.textContent)); b && b.click(); }); await sleep(800);
  const se = await A.ev(() => ({ large: !!document.getElementById('ets-large'), txt: ((document.getElementById('et-settings') || {}).textContent || '').slice(0, 4000) }));
  if (tag === 'desktop') ok('⚙ Settings → Estimate types: Commercial has "Large commercial margin %" and the margin summary', se.large && /margin \(/.test(se.txt), se);
  await A.ev(() => { const e = document.getElementById('et-settings'); e && e.scrollIntoView({ block: 'start' }); }); await sleep(500);
  await p.screenshot({ path: SHOTS + '/estreview_settings_' + tag + '.png' });
  const errs = A.errs.filter(e => !/ResizeObserver|Failed to fetch|Load failed|NetworkError/i.test(e));
  ok('page (' + tag + '): no page errors and no alert / confirm / prompt', !errs.length && !A.dialogs.length, { errs, d: A.dialogs });
  await A.close();
};
await runPage({ width: 1440, height: 1000 }, 'desktop');
await runPage({ width: 390, height: 844 }, 'phone');

const n = R.filter(Boolean).length; console.log('ESTREVIEW ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
