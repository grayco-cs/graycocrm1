/* test_DAVISPUBLIC_fn.mjs — owner 12/28: "only show davis bacon payroll button on state school government and public commercial jobs, not private
   ones". The rule C.showFor (davisbacon-core.js) on a table of made-up names and kinds; that it only decides what is SHOWN (nothing is switched
   on that was not before); the new job type "Commercial (Government / School)" is a commercial job wherever "Commercial TI" is one.
   Usage: node tools/tests/test_DAVISPUBLIC_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const C = require(path.join(ROOT, 'davisbacon-core.js'));
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || i === undefined ? '' : ' — ' + JSON.stringify(i).slice(0, 600))); };
if (typeof C.showFor !== 'function') { console.log('  ✗ there is no rule for what is shown: the box stands on every job'); process.exit(1); }
const GOV = 'Commercial (Government / School)', OLD = { createdAt: '2026-11-02T15:00:00Z' }, NEW = { createdAt: '2027-01-05T15:00:00Z' };
const J = o => Object.assign({ id: 'P1', type: 'Commercial Reno', sector: 'Commercial', client: 'Demo Builders LLC', name: 'Phase 2 Renovation' }, OLD, o);
const cu = t => ({ customer: { type: t } }), lead = o => ({ bids: [Object.assign({ id: 'L1' }, o)] });
/* 1. the table: [show?, job, ctx] */
const T = [
  /* public */
  [1, { client: 'State of Tennessee' }], [1, { client: 'City of Demo' }], [1, { client: 'Town of Demo' }], [1, { client: 'Demo County Government' }], [1, { client: 'Demo County Schools' }], [1, { client: 'Demo Public Schools' }],
  [1, { client: 'Demo School District' }], [1, { client: 'Demo Housing Authority' }], [1, { client: 'Demo Housing Authority', sector: 'Residential', type: 'Residential Reno' }], [1, { client: 'Department of Veterans Affairs' }],
  [1, { client: 'Demo State University' }], [1, { client: 'Demo Community College' }], [1, { client: 'Demo Airport Authority' }], [1, { client: 'U.S. Army Corps of Engineers' }], [1, { client: 'Sample Head Start' }], [1, { client: 'Demo Municipal Schools' }],
  [1, { client: 'City of Demo', name: 'Church Street sidewalk' }],
  [1, { client: 'Demo Agency' }, cu('Government')], [1, { client: 'Demo Agency' }, cu('Public agency')], [1, { client: 'Demo Agency' }, cu('School district')], [1, { client: 'Demo Agency' }, cu('County')],
  [1, { type: 'Government' }], [1, { type: 'Municipal' }], [1, { projectType: 'Public works' }], [1, { type: GOV }], [1, { type: GOV, sector: 'Residential' }], [1, { type: GOV.toLowerCase(), sector: '' }, cu('homeowner')],
  [1, { name: 'Demo County Jail reroof' }], [1, { name: 'Demo Middle School gym floor' }], [1, { name: 'Demo High School music room' }], [1, { name: 'Demo County Courthouse, 12 Oak St' }], [1, { name: 'Fire Station 5 bathrooms' }], [1, { name: 'City Hall lobby' }], [1, { name: 'TDOT Region 9 garage' }],
  [1, {}, lead({ leadKind: 'Government' })], [1, {}, lead({ leadKind: 'Commercial', prevailingWage: true })], [1, {}, lead({ requirements: { certifiedPayroll: true } })], [1, {}, lead({ type: GOV })], [1, {}, lead({ owner: 'City of Demo' })], [1, {}, lead({ name: 'Demo Elementary School HVAC' })],
  /* private */
  [0, {}], [0, { type: 'Commercial TI' }], [0, { client: 'Sample Homeowner', sector: 'Residential', type: 'Kitchen' }], [0, { client: 'Sample Homeowner', sector: '', type: 'Residential Reno' }, cu('homeowner')], [0, { client: 'Sample Homeowner', type: 'Insurance Claim', sector: '' }],
  [0, { client: 'State Farm' }], [0, { client: 'County Line BBQ' }], [0, { client: 'City Cafe' }], [0, { client: 'Capital City Cafe', address: '100 Capital City Dr' }], [0, { client: 'Demo Dental', name: 'Demo Dental 100 Capital City Dr' }],
  [0, { client: 'Federal Express Demo' }], [0, { client: 'Old School Pizza' }], [0, { client: 'State of Mind Yoga' }], [0, { client: 'City of Hope Church' }], [0, { client: 'Demo County Builders LLC' }], [0, { client: 'Public Storage Demo' }],
  [0, { client: 'Demo Christian School' }], [0, { client: 'Holy Demo Elementary School' }], [0, { client: 'St. Demo High School' }], [0, { client: 'Demo Catholic High School' }], [0, { client: 'Demo Montessori School' }], [0, { client: 'Demo Driving School' }], [0, { client: 'Demo Baptist Church' }],
  [0, { client: 'Demo Christian School', type: GOV }], [0, { client: 'Demo Christian School' }, lead({ leadKind: 'Government' })],
  [0, { client: 'Sample Homeowner', sector: '', type: 'Roofing', name: 'House by Demo Middle School' }], [0, { client: 'Sample Homeowner', sector: '', type: 'Addition', name: 'Smith house next to Demo High School' }],
  [0, { name: 'Shop on Demo High School Rd' }], [0, { name: '1200 County Road 12 warehouse' }], [0, { name: 'Courthouse Grill' }], [0, { name: 'Old Middle School Lofts' }], [0, { name: 'State of the art lobby' }], [0, { name: 'Install fire department connection' }],
  [0, {}, lead({ leadKind: 'Commercial', source: 'BuildingConnected' })], [0, {}, lead({ leadKind: 'Government', deleted: true })], [0, { type: 'Real estate' }]
];
const bad = T.filter(r => C.showFor(J(r[1]), r[2]) !== !!r[0]).map(r => [r[0] ? 'should show' : 'should NOT show', r[1], r[2], C.looksPublic(J(r[1]), r[2])]);
ok(T.length + ' names and kinds: shown on public jobs only', T.length >= 40 && !bad.length, bad);
/* 2. safety: on, or papers there = always shown */
const priv = J({ client: 'Demo Cafe LLC', name: 'Cafe' });
ok('a person turned it on: always shown', C.showFor(J({ client: 'Sample Homeowner', sector: 'Residential', davisBacon: { on: true } })));
ok('payroll weeks / papers are there: always shown, also when it is off', C.showFor(Object.assign({}, priv, { davisBacon: { on: false } }), { papers: true }) && !C.showFor(Object.assign({}, priv, { davisBacon: { on: false } })));
const words = ['State of Mind Yoga', 'City of Demo', 'Demo Christian School', 'Town of Demo Builders LLC', 'Demo Middle School Lofts', 'Demo Cafe'];
ok('whatever is on by itself is shown, so no pay is held unseen', words.every(n => [NEW, OLD].every(d => ['client', 'name'].every(k => { const j = J(Object.assign({ [k]: n }, d)); return !C.isOn(j).on || C.showFor(j); }))));
/* 3. the rule switches nothing on */
ok('a lead of kind Government: shown, not on', !C.isOn(J(NEW), lead({ leadKind: 'Government' })).on && C.looksPublic(J(NEW), lead({ leadKind: 'Government' })).on);
/* 4. the new type */
ok('a new job with the new type: on by itself, as every public job today', C.isOn(J(Object.assign({ type: GOV }, NEW))).on && C.isOn(J(Object.assign({ type: GOV, sector: 'Residential' }, NEW))).on);
ok('a job from before 12/24 with it: asked, not on', C.isOn(J({ type: GOV })).by === 'ask');
const was = J(NEW), re = C.retype(was, GOV, was);
ok('picked later on a job that is already here: the office is asked, never on by itself', re.type === GOV && C.isOn(re).by === 'ask' && !C.isOn(re).on && C.showFor(re), re);
ok('and On / Off by a person still wins', C.isOn(Object.assign({}, re, { davisBacon: Object.assign({}, re.davisBacon, { on: true }) })).on);
const back = C.retype(re, 'Commercial TI', was); ok('back to the old type: nothing is left behind', back.davisBacon === undefined && !C.showFor(back), back);
const typed = Object.assign({}, re, { davisBacon: Object.assign({}, re.davisBacon, { contractNo: 'DEMO-1' }) }), tb = C.retype(typed, 'Commercial TI', was), t2 = C.retype(tb, GOV, was);
ok('what was typed in the box is kept through the change and back', tb.davisBacon.contractNo === 'DEMO-1' && !C.showFor(tb) && t2.davisBacon.contractNo === 'DEMO-1' && C.showFor(t2) && !C.isOn(t2).on, [tb, t2]);
const pub = J(Object.assign({ client: 'City of Demo' }, NEW)); ok('a city job that is on stays on when the type is picked', C.isOn(C.retype(pub, GOV, pub)).on);
/* 5. the new type is a commercial job everywhere "Commercial TI" is: the page's own rules, taken out of index.html */
const H = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), cut = (a, z) => { const i = H.indexOf(a); if (i < 0) throw new Error('not in the page: ' + a); return H.slice(i, H.indexOf(z, i) + z.length); };
const run = (src, ret) => new Function('s', 'low', 'W', src + ';return ' + ret)(v => v == null ? '' : String(v).trim(), v => (v == null ? '' : String(v).trim()).toLowerCase(), {});
const list = cut('nd=["Residential Reno"', ']'); ok('it is in the Type list of the new-job form, Edit Project and the lead form', list.includes('"' + GOV + '"') && list.split(GOV).length === 2, list);
const kt = run(cut('var ROOF_JOB = ', ';') + cut('function kindText(t, p){', '\n}'), 'kindText'); ok('proposal template: commercial, like Commercial TI (not insurance / mitigation)', kt(GOV) === 'commercial' && kt('Commercial TI') === 'commercial', kt(GOV));
const wo = run('var ' + cut('wo=g=>{if(!g)', '"Commercial":"Residential Reno"}'), 'wo'); ok('contract terms: commercial', wo(GOV) === 'Commercial' && wo('Commercial TI') === 'Commercial', wo(GOV));
const jt = run(cut('function jobType(est){', '\n}'), 'jobType'); ok('a job made from its estimate keeps the type', jt({ jobType: GOV }) === GOV && jt({ jobType: 'Commercial' }) === 'Commercial TI', jt({ jobType: GOV }));
const JT = cut("function getTemplate(jobType){", '\n}'), gt = new Function('JOB_TEMPLATES', JT + ';return getTemplate')({ 'Commercial TI': 'ti', 'Insurance Claim': 'ins', 'Fire Damage': 'fire', 'Commercial Reno': 'reno', Other: 'other' }); ok('the job’s checklist is the commercial one', gt(GOV) === 'ti' && gt('Commercial Reno') === 'reno' && gt('Zzz') === 'other', gt(GOV));
const ty = { window: {} }; new Function('window', cut("var COMMERCIAL = ['Commercial Reno'", 'yes\n  };'))(ty.window); ok('no homeowner thank-you', ty.window._gcGetsThankYou({ jobType: GOV }) === false && ty.window._gcGetsThankYou({ jobType: 'Kitchen' }) === true);
const child = new Function('s', cut('var CHILD_OCC = ', ';') + cut('function childOcc(pj, t){', '\n') + ';return childOcc')(v => String(v == null ? '' : v)); ok('the word School in the type is not a "children live here" lead paint form; a school name still is', !child({ type: GOV, name: 'County jail' }, '') && child({ type: GOV, name: 'Demo Elementary School' }, ''));
const lists = [...H.matchAll(/\[(['"])Residential Reno\1[^\]]{0,400}\]/g)].map(m => m[0]).filter(x => /Commercial TI/.test(x)); ok('every Type list of the page has it (' + lists.length + ')', lists.length >= 6 && lists.every(x => x.includes(GOV)), lists.filter(x => !x.includes(GOV)));
/* every server rule that knows a commercial job by its type */
const bidfill = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/bsfill.js'), 'utf8'), pt = new Function('low', bidfill.slice(bidfill.indexOf('function ptype('), bidfill.indexOf('\n', bidfill.indexOf('function ptype('))) + ';return ptype')(v => String(v || '').toLowerCase()); ok('bid portal: commercial', pt(GOV) === 'commercial');
const FILES = ['index.html', 'portal-app.js'].concat(fs.readdirSync(ROOT).filter(f => /-core\.js$/.test(f)), ...['netlify/functions', 'netlify/functions/_lib'].map(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.js$/.test(f)).map(f => d + '/' + f)));
let rules = 0; const off = []; for (const f of FILES) { const x = f === 'index.html' ? H : fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of x.matchAll(/\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n\[]){0,900}?commerc(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n\[]){0,900}?)\/[gimsuy]*/gi)) { if (/government \\\/ school/.test(m[1])) continue; let r; try { r = new RegExp(m[1], 'i'); } catch (e) { continue; } rules++; const g = r.test(GOV); if (r.test('Commercial TI') !== g && r.test('Commercial Reno') !== g || r.test('Commercial TI') !== g && !/tenant/.test(m[1])) off.push(f + ' /' + m[1].slice(0, 90) + '/'); } }
ok(rules + ' rules that read "commercial" (page, portal, server: homeowner texts, papers, money, bids) answer the same for it as for Commercial TI', rules > 300 && !off.length, off);
ok('no insurance / fire / water / homeowner word in it', !/insur|claim|fire|water|storm|mitig|mold|restor|resid|home|kitchen|bath|roof/i.test(GOV));
/* the real davisbacon-ui.js without a browser: the box of ✏️ Edit Project and the job page's row (the clicks: test_DAVISPUBLIC.mjs) */
{ const UI = process.env.GC_UI || path.join(ROOT, 'davisbacon-ui.js'), noop = () => {}; const mk = P => { const boxes = [], row = { getAttribute: () => P.id, nextSibling: null, __gcdb: 1 }; row.parentNode = { children: boxes, insertBefore: x => boxes.push(x) };
    const node = () => ({ style: {}, setAttribute: noop, getAttribute: () => P.id, addEventListener: noop, remove: noop, classList: { contains: () => true } });
    const doc = { hidden: false, addEventListener: noop, documentElement: {}, querySelectorAll: q => /gcsub-row/.test(q) ? [row] : [], querySelector: () => null, getElementById: () => null, createElement: node, body: { appendChild: noop } };
    const w = { GCDavis: C, document: doc, setTimeout: () => 0, clearTimeout: noop, fetch: () => new Promise(noop), MutationObserver: function(){ this.observe = noop; }, location: { hash: '' }, addEventListener: noop, _gcMeUser: () => ({ name: 'Demo Admin', role: 'Admin' }), _crm: { projects: [P], leads: [{ id: 'L1', leadKind: 'Government', name: 'x' }], bids: [], customers: [], users: [] } };
    new Function('window', 'document', 'localStorage', 'setTimeout', 'MutationObserver', 'location', 'fetch', fs.readFileSync(UI, 'utf8'))(w, doc, { getItem: () => '' }, () => 0, function(){ this.observe = noop; }, w.location, () => new Promise(noop)); return { w, boxes }; };
  const txt = x => x == null || typeof x === 'boolean' ? '' : typeof x === 'object' ? (Array.isArray(x) ? x.map(txt).join(' ') : txt(x.props && x.props.children) + ' ' + (x.props && x.props.label || '') + ' ' + (x.props && x.props.value || '')) : String(x);
  const e = { jsx: (t, props) => ({ t, props }), jsxs: (t, props) => ({ t, props }) }, box = (w, z) => { const r = w._gcDavisField(e, 'lab', z, noop, {}); return r ? txt(r) || 'box' : ''; }, view = (P, z) => { const m = mk(P); m.w._gcDavis.paint(); return { box: box(m.w, z || P), row: m.boxes.map(b => b.innerHTML || '').join(' '), w: m.w }; };
  let v = view(J({})); ok('screen: a private commercial job has no box in Edit Project and nothing on the job page', !v.box && !v.row, v.box);
  v = view(J({ type: 'Kitchen', sector: 'Residential', client: 'Sample Homeowner' })); ok('screen: a homeowner’s job: the same', !v.box && !v.row, v.box);
  v = view(J({ client: 'Demo County Schools' })); ok('screen: a school job that was here before: the box, and the question on the job page', /certified payroll/.test(v.box) && /looks like a public job/.test(v.row), v);
  v = view(J(Object.assign({ client: 'Demo County Schools' }, NEW))); ok('screen: a new school job: on by itself, as before', /On by itself/.test(v.box), v.box);
  v = view(J(Object.assign({ leadId: 'L1' }, NEW))); ok('screen: a job from a government lead: asked, never on', /Off — it looks like a public job/.test(v.box) && /looks like a public job/.test(v.row) && !v.w._gcDavis.on(v.w._crm.projects[0]), v);
  const P = J(Object.assign({}, NEW)), m = mk(P), a = m.w._gcDavisType(P, GOV), b = m.w._gcDavisType(a, 'Commercial TI'); ok('screen: the Type picked in the form: the box is there, off; back again: gone', /Off/.test(box(m.w, a)) && !m.w._gcDavis.on(a) && !box(m.w, b) && !b.davisBacon, [box(m.w, a), b]);
  const t1 = J(Object.assign({ client: 'Demo County Schools', davisBacon: { contractNo: 'DEMO-77' } }, NEW)), t2 = Object.assign({}, t1, { client: 'Demo Cafe LLC' }); ok('screen: the customer changed to a private one and back: what was typed is still there', !box(m.w, t2) && /DEMO-77/.test(JSON.stringify(m.w._gcDavisField(e, 'lab', Object.assign({}, t2, { client: t1.client }), noop, {}))));
  const on = J({ davisBacon: { on: true, by: 'Demo Admin' } }); v = view(on, Object.assign({}, on, { davisBacon: { on: false, by: 'Demo Admin' } })); ok('screen: a private job somebody turned on keeps the box, also while it is turned off', /turned off by Demo Admin/.test(v.box) && !!view(on).box, v.box);
  const q = m.w._gcDavisPatch('P1', { type: GOV }); ok('screen: the type changed anywhere else: ask, not on', q.davisBacon && q.davisBacon.ask === true && q.davisBacon.on === undefined && !m.w._gcDavisPatch('P1', { type: 'Roofing' }).davisBacon, q); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
