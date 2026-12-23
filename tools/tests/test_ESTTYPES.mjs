// test_ESTTYPES.mjs <build> — estimate JOB TYPES: picker default from the job / lead, tools per type, target margin + alert low,
// proposal wording per type, quantity calculators priced only from the Rate Book, ⚙ Estimate types (owners / executives edit),
// and COMMERCIAL unchanged.
import { computer, signIn, sleep, cset, resetCloud, waitFor, onFn, ACCOUNTS } from './lib/wN/harness_N.mjs';
const build = process.argv[2] || '.';
const SHOTS = process.env.SHOTS || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
ACCOUNTS['owner@grayco-cs.com'] = { id: 'u-owner', name: 'Owner Demo', role: 'admin' };
ACCOUNTS['estimator@grayco-cs.com'] = { id: 'u-estim', name: 'Estimator Demo', role: 'staff' };
resetCloud();
ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM Demo', role: 'staff' };
ACCOUNTS['super@grayco-cs.com'] = { id: 'u-sup', name: 'Super Demo', role: 'staff' };
/* the bid site (bid-hub) answered here: what is posted is kept; two sub bids per trade come back (made-up companies) */
const POSTS = [];
onFn('bid-hub', ({ body, query }) => { const b = typeof body === 'string' ? (() => { try { return JSON.parse(body); } catch (e) { return {}; } })() : (body || {});
  const q = query || {};
  if (q.subbids) return { ok: true, bids: [{ source: 'bid', id: 'b1', company: 'Secret Framers LLC', sub: 'Secret Framers LLC', trade: 'Framing', amount: 42000 }, { source: 'bid', id: 'b2', company: 'Other Framers Co', trade: 'Framing', amount: 47500 }, { source: 'bid', id: 'b3', company: 'Pour Co', trade: 'Concrete', amount: 18000 }] };
  if (b.op === 'postjob') { POSTS.push(b); return { ok: true, jobId: 'BJ1', trades: b.trades }; }
  return { ok: true, jobs: [], subs: [], bids: [] }; });
cset('users', [{ id: 'u1', name: 'Owner Demo', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Estimator Demo', email: 'estimator@grayco-cs.com', role: 'Estimator', active: true },
  { id: 'u3', name: 'Other PM Demo', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'u4', name: 'Job PM Demo', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u5', name: 'Super Demo', email: 'super@grayco-cs.com', role: 'Superintendent', active: true }]);
const P = (id, name, type, x) => Object.assign({ id, name, type, status: 'Estimating', address: id + ' Test St, Memphis TN', autoPO: 'PO-' + id, created: '2026-12-01', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z' }, x || {});
cset('projects', [P('pc', 'Office TI Job', 'Commercial TI'), P('pi', 'Water Loss Job', 'Residential Reno', { claimNumber: 'CL-77', isInsurance: true }),
  P('pr', 'Reroof Job', 'Roofing'), P('pn', 'Ground Up Job', 'New Construction', { pm: 'Job PM Demo' }), P('ph', 'Kitchen Job', 'Kitchen'),
  P('px', 'Margin Job', 'Bath', { expectedMargin: 35 })]);
cset('estimates', [{ id: 'EPN', name: 'Ground Up estimate', num: 'EPN', pid: 'pn', jobType: 'New construction', status: 'Draft', jobMult: 1.3333, savedAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z',
  lines: [{ id: 'f1', desc: 'Wall framing 2x6 exterior', qty: 400, unit: 'per LF', cost: 0, cat: 'Framing', type: 'sub', mult: 'type' }, { id: 'c1', desc: 'Slab on grade 4 in', qty: 2000, unit: 'per SF', cost: 6, cat: 'Concrete', type: 'sub', mult: 'type' }, { id: 'd1', desc: 'Hang drywall', qty: 300, unit: 'per sheet', cost: 14, cat: 'Drywall', type: 'labor', mult: 'type' }] }]);
cset('leads', [{ id: 'l1', name: 'Storm Lead Home', address: '9 Lead Ln, Memphis TN', type: 'Residential', isInsurance: true, stage: 'New Lead', date: '2026-12-08', createdAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z' }]);

const A = await computer('owner@grayco-cs.com', { build });
await signIn(A, 'owner@grayco-cs.com', 15000); await sleep(6000);
const ready = X => waitFor(X, () => document.readyState !== 'loading' && !document.getElementById('gc-boot-cover') && !!window._crm && !!window._gcEstTypes && !!window._gcEST3, null, 240000);
await ready(A);
const p = A.page();
await p.setViewportSize({ width: 1440, height: 1000 });
/* open a new estimate on any computer (the builder loads lazily; on a busy machine the first ask can time out — ask again) */
const openOn = async (X, pid) => { for (let k = 0; k < 4; k++) { await X.ev(pid => window._gcEST3.newEst(pid, { full: true }), pid).catch(() => null);
  const cond = pid => typeof lines !== 'undefined' && !!document.getElementById('et-strip') && (!pid || ((typeof _gcLinkedProject === 'function' && _gcLinkedProject()) || {}).id === pid);
  const okk = await waitFor(X, cond, pid, 45000);
  if (okk) { await sleep(6000); if (await X.ev(cond, pid).catch(() => false)) return true; } } return false; };
/* a computer that just signed in gets its job list from the cloud a moment later; the builder is opened for a job only once that
   job is on its screen (asked before that, the builder finds no such job, and while the builder is busy the CRM holds cloud updates) */
const jobsIn = (X, pid) => waitFor(X, pid => ((window._crm || {}).projects || []).some(p => p && p.id === pid), pid, 120000);
const open = async pid => { await waitFor(A, () => !!(window._gcEST3 && window._gcEstTypes), null, 60000);
  await A.ev(() => { const s = document.getElementById('et-strip'); if (s) s.remove(); });
  await openOn(A, pid); };
const typeNow = () => A.ev(() => document.getElementById('ej-type').value);
const addLine = (cost, type) => A.ev(({ cost, type }) => { document.getElementById('nl-desc').value = 'Test line'; document.getElementById('nl-cost').value = String(cost); document.getElementById('nl-qty').value = '1'; document.getElementById('nl-type').value = type || 'labor'; window.addLine(); }, { cost, type });
const st = () => A.ev(() => { let tc = 0, tch = 0; lines.forEach(l => { tc += lineBaseCost(l); tch += lineCharge(l); });
  const m = document.getElementById('ej-type-margin'), r = document.getElementById('ej-margin-rule');
  return { type: document.getElementById('ej-type').value, jm: String(jobMult), margin: tch ? Math.round((tch - tc) / tch * 1000) / 10 : 0, line: m ? m.textContent : '', under: m ? m.getAttribute('data-under') : '', rule: r ? r.textContent : '', strip: (document.getElementById('et-strip-info') || {}).textContent || '' }; });
const toolsShown = () => A.ev(() => { window._gcEstTypes.apply(); const L = [...document.querySelectorAll('#tab-calcs > [data-et-calc]')].filter(c => !c.classList.contains('et-off')).map(c => c.getAttribute('data-et-calc'));
  const w = document.getElementById('gc-est-wrap'); if (w && w.getAttribute('data-et-roofm') === '1' && !L.includes('roofm')) L.push('roofm'); return L; });   /* 🏠 Roof from address sits on the Estimate tab */
const pct = m => Math.round((1 - 1 / parseFloat(m)) * 1000) / 10;
if (SHOTS) { const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 2, mobile: false }); }
const shot = async name => { if (!SHOTS) return; await p.screenshot({ path: SHOTS + '/esttypes_' + name + '.png' }); };

/* 1. the picker */
await open('ph');
const pk = await A.ev(() => ({ chips: [...document.querySelectorAll('#et-strip [data-etc-type]')].map(b => b.textContent), opts: [...document.getElementById('ej-type').options].map(o => o.value),
  top: (() => { const s = document.getElementById('et-strip'), j = [...document.querySelectorAll('#tab-est > .card')][0]; return !!s && !!j && (s.compareDocumentPosition(j) & 4) > 0; })() }));
ok('picker at the top of the builder: 5 types', pk.chips.length === 5 && /Commercial/.test(pk.chips[0]) && /Residential/.test(pk.chips[1]) && /Insurance restoration/.test(pk.chips[2]) && /Roofing/.test(pk.chips[3]) && /New construction/.test(pk.chips[4]) && pk.top, pk);
ok('Job type select keeps its stored values + Roofing / New construction', JSON.stringify(pk.opts) === JSON.stringify(['Residential', 'Commercial', 'Insurance', 'Roofing', 'New construction']), pk.opts);

/* 2. default from the job / lead, tools, target + alert, per type */
const CASES = [
  { pid: 'ph', type: 'Residential', target: 40, alert: 20, has: ['rooms', 'cabfix', 'demo', 'paint', 'flooring'], not: ['act', 'metalbldg', 'frp', 'mitig'] },
  { pid: 'pi', type: 'Insurance', target: 40, alert: 30, has: ['mitig', 'demo', 'rooms', 'drywall', 'roofm'], not: ['act', 'metalbldg'], first: 'mitig' },
  { pid: 'pr', type: 'Roofing', target: 50, alert: 20, has: ['roofsq', 'roofm', 'gutters', 'plywood'], not: ['drywall', 'act', 'rooms'], first: 'roofsq' },
  { pid: 'pn', type: 'New construction', target: 25, alert: 20, has: ['concrete', 'framing', 'roofsq', 'cabfix'], not: ['act', 'mitig'], first: 'concrete' },
  { pid: 'pc', type: 'Commercial', target: 25, alert: 20, has: ['uni', 'drywall', 'framing', 'act', 'frp', 'metalbldg', 'tpo', 'granite', 'roofm'], not: ['rooms', 'mitig', 'cabfix', 'roofsq', 'demo'], first: 'uni' }
];
for (const c of CASES) {
  await open(c.pid);
  const t = (await waitFor(A, k => document.getElementById('ej-type').value === k ? k : null, c.type, 45000)) || await typeNow();
  ok(c.type + ': picked from the job', t === c.type, t);
  let sh = await toolsShown();
  for (let k = 0; k < 60 && !(c.has.every(x => sh.includes(x)) && c.not.every(x => !sh.includes(x))); k++) { await sleep(500); sh = await toolsShown(); }
  ok(c.type + ': tools shown', c.has.every(x => sh.includes(x)) && c.not.every(x => !sh.includes(x)) && (!c.first || sh[0] === c.first), sh);
  await addLine(1000, 'labor'); await sleep(700);
  const want = 'Target ' + c.target + '% · alert below ' + c.alert + '%';
  let s = await st(); for (let k = 0; k < 20 && !(s.line.includes(want) && s.strip.includes(want)); k++) { await sleep(500); s = await st(); }
  if (c.type === 'Commercial') ok('Commercial: unchanged default 25% (x1.3333) and its rule line', s.jm === '1.3333' && s.margin === 25 && s.rule === 'Default margin: Commercial $500k or less → 25%', s);
  else ok(c.type + ': new estimate prices to the target ' + c.target + '%', Math.abs(s.margin - c.target) < 0.05 && Math.abs(pct(s.jm) - c.target) < 0.05, s);
  ok(c.type + ': summary shows "Target ' + c.target + '% · alert below ' + c.alert + '%"', s.line.includes('Target ' + c.target + '% · alert below ' + c.alert + '%') && s.under === '0' && s.strip.includes('Target ' + c.target + '% · alert below ' + c.alert + '%'), s);
  await shot(c.type.toLowerCase().replace(/ /g, ''));
}
/* the lead */
await A.ev(() => window._gcEST3.newEst('', { full: true })); await waitFor(A, () => !!document.getElementById('et-strip'), null, 20000); await sleep(800);
await A.ev(() => { const n = document.getElementById('ej-name'); n.value = 'Storm Lead Home'; n.dispatchEvent(new Event('input', { bubbles: true })); }); await addLine(500, 'labor'); await sleep(800);
ok('no job: the lead with an insurance claim makes it Insurance', (await typeNow()) === 'Insurance', await typeNow());

/* 3. alert low: under the line, and a job's expected margin replaces it */
await open('pi'); await addLine(1000, 'labor'); await A.ev(() => setJM(1.3, null)); await sleep(600);
let s = await st();
ok('insurance at 23.1% is under the 30% alert low (red)', s.under === '1' && /under the alert line/.test(s.line) && s.margin < 30, s);
await open('px'); await addLine(1000, 'labor'); await A.ev(() => setJM(1.5, null)); await sleep(600); s = await st();
ok('job with expected margin 35%: alert below 35% (this job’s expected margin), 33.3% is under', /alert below 35% \(this job’s expected margin\)/.test(s.line) && s.under === '1', s);

/* 4. proposal wording per type (the proposal template picks by the estimate's type) */
const prop = await A.ev(() => { const r = {}; window._gcEstTypes.ORDER.forEach(t => { const e = { id: 'e_' + t, name: 'Proposal ' + t, jobType: t, firstSavedAt: new Date().toISOString(), savedAt: new Date().toISOString(), lines: [{ id: 'l1', desc: 'Work', qty: 1, cost: 100, type: 'labor', cat: 'General', mult: 'type' }], totalCharge: 150, totalCost: 100 };
  const tx = window._gcEstTpl.html(e).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  r[t] = { tpl: (window._gcEstTpl.forEst(e) || {}).id, bond: /bond/i.test(tx), retain: /retainage/i.test(tx), deduct: /deductible/i.test(tx), gc: /GC\/Owner|general contractor/i.test(tx) }; }); return r; });
ok('Commercial proposal unchanged (commercial template, bond exclusion)', prop.Commercial.tpl === 'grayco-commercial' && prop.Commercial.bond, prop.Commercial);
ok('Residential proposal: homeowner template, no GC / retainage / bond', prop.Residential.tpl === 'grayco-resi-portal' && !prop.Residential.bond && !prop.Residential.retain && !prop.Residential.gc, prop.Residential);
ok('Insurance proposal: deductible / insurance lines, no GC / retainage / bond', prop.Insurance.tpl === 'grayco-insurance' && prop.Insurance.deduct && !prop.Insurance.bond && !prop.Insurance.retain, prop.Insurance);
ok('Roofing proposal: roofing template, no bond / retainage', prop.Roofing.tpl === 'grayco-roofing' && !prop.Roofing.bond && !prop.Roofing.retain, prop.Roofing);
ok('New construction proposal: new-construction template, no bond / retainage', prop['New construction'].tpl === 'grayco-newcon' && !prop['New construction'].bond && !prop['New construction'].retain, prop['New construction']);

/* 5. AI estimate guidance */
const ai = await A.ev(() => { const sp = "You are GrayCo Construction Services' estimating AI. You understand GrayCo's standard Division 9 takeoff workbook structure which includes: X. When you see a Claude-generated takeoff in this format, extract every line item across all tabs.\nGrayCo is a Division 9 specialty contractor (drywall, framing, flooring, ceilings, paint) and licensed GC based in Memphis/Shelby County TN. Tax rate: 9.75%.\nRULES:\n- Include realistic exclusions for a specialty sub (GC work, MEP, permits unless stated)";
  window._gcSetJobType('Commercial', true); const c = window._gcEstTypes.aiSystem(sp); window._gcSetJobType('Insurance', true); const i = window._gcEstTypes.aiSystem(sp); return { same: c === sp, i }; });
ok('AI prompt: commercial unchanged; insurance gets restoration guidance, no Division 9 / specialty-sub wording, never guesses prices', ai.same && /INSURANCE RESTORATION/.test(ai.i) && !/Division 9/.test(ai.i) && !/specialty sub/.test(ai.i) && /never guess a price/.test(ai.i), ai);

/* 6. quantity calculators: prices only from the Rate Book (or the mitigation price list), else "price needed" */
await open('pi');
await A.ev(() => { const S = window._gcEstTypes.state; S.rooms.list = [{ name: 'Living', l: 12, w: 10, h: 8, open: 20 }]; S.mitig.am = 3; S.mitig.dehu = 1; S.mitig.days = 4; S.mitig.anti = 200; });
const before = await A.ev(() => lines.length);
const added = await A.ev(() => window._gcEstTypes.add('rooms') + window._gcEstTypes.add('mitig')); await sleep(800);
const L = await A.ev(n => lines.slice(n).map(l => ({ d: l.desc, q: l.qty, c: l.cost, cat: l.cat, t: l.type, n: l.calcNote, row: l.estType && l.estType.row, fromBook: l.cost > 0 && rates.some(r => Number(r.cost) === Number(l.cost)) })), before);
const row = k => L.find(l => l.row === k), pw = row('ptw'), dwf = row('dwf'), dwb = row('dwb'), base = row('base'), am = row('am'), anti = row('anti');
ok('rooms + mitigation lines added (quantities)', added >= 8 && L.length === added, { added, n: L.length });
ok('rooms: walls 12×10×8 less 20 SF = 332 SF × 2 coats = 664 SF of wall paint', pw && pw.q === 664, pw);
ok('rooms: drywall 332 + 120 SF = 452 SF tape & finish, 10 sheets of 4x12, baseboard 44 LF', dwf && dwf.q === 452 && dwb && dwb.q === 10 && base && base.q === 44, [dwf, dwb, base]);
ok('every calculator line is priced from the Rate Book / mitigation list, or "❓ … price needed" at $0 (never made up)', L.every(l => (l.c === 0 && /❓.*price needed/.test(l.d) && /no price in the Rate Book yet/.test(l.n)) || l.fromBook || (l.cat === 'Mitigation' && l.c > 0)), L);
ok('no Rate Book price for drywall tape & finish → "❓ Drywall tape & finish — price needed"', dwf && dwf.c === 0 && /price needed/.test(dwf.d), dwf);
ok('antimicrobial (no price anywhere) → price needed', anti && anti.c === 0 && /price needed/.test(anti.d), anti);
const mr = await A.ev(() => window._gcEstTypes.mitRates());
ok('mitigation: 3 air movers × 4 days = 12 days at the mitigation price list rate', am && am.q === 12 && am.c > 0 && (am.c === mr.airmover || am.fromBook) && am.cat === 'Mitigation', [am, mr]);
const dm = await A.ev(() => { const S = window._gcEstTypes.state.demo; S.dump = 1; S.dw = 300; return window._gcEstTypes.linesOf('demo').map(l => ({ d: l.desc, c: l.cost, row: l.estType.row, book: l.cost > 0 && rates.some(r => Number(r.cost) === Number(l.cost)) })); });
const dump = dm.find(l => l.row === 'dump'), dwd = dm.find(l => l.row === 'dwd');
ok('demo & haul: the dumpster takes the Rate Book’s own price; wall drywall demo has none → price needed', dump && dump.c > 0 && dump.book && dwd && dwd.c === 0 && /price needed/.test(dwd.d), dm);
const rf = await A.ev(() => { const S = window._gcEstTypes.state.roofsq; S.foot = 2000; S.pitch = 6; S.waste = 10; S.eave = 120; S.rake = 80; return window._gcEstTypes.roofCalc(); });
ok('roof squares: 2,000 SF footprint at 6/12 = 2,236 SF = 22.4 sq, 24.6 with 10% waste', rf.area === 2236 && rf.sq === 22.4 && rf.sqw === 24.6, rf);
const fill = await A.ev(() => { const r = window._gcEstTypes.roofFill(); return { r, ls: lines.filter(l => l.roofm).map(l => ({ d: l.desc, q: l.qty, c: l.cost, n: l.calcNote })) }; });
ok('roof squares fill the roofing lines through the roof tool, unpriced parts "❓ price needed", noted as measured on site', fill.r && fill.r.ok && fill.ls.length >= 5 && fill.ls.every(l => l.c === 0 ? /❓/.test(l.d) : true) && fill.ls.some(l => /measured on site/.test(l.n)), fill);
await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /calc/i.test(x.textContent)); t && t.click(); }); await sleep(800);
await A.ev(() => { const c = document.querySelector('[data-et-calc="mitig"]'); c && c.scrollIntoView(); }); await sleep(300);
await shot('calculators_insurance');
const sp = await A.ev(() => { window._gcEstTypes.redraw('rooms'); const b = document.querySelector('[data-et-calc="rooms"] [data-etc-setprice="rooms|dwf"]'); if (!b) return null; b.click(); return { desc: document.getElementById('rf-desc').value, unit: document.getElementById('rf-unit').value, vis: !!document.getElementById('tab-rates') && getComputedStyle(document.getElementById('tab-rates')).display !== 'none' }; });
ok('"set price" opens the Rate Book filled in (Drywall tape & finish, per SF)', sp && sp.vis && sp.desc === 'Drywall tape & finish' && sp.unit === 'per SF', sp);
const showAll = await A.ev(() => { window._gcSetJobType('Roofing', true); window._gcEstTypes.showAll(true); const n = [...document.querySelectorAll('#tab-calcs > [data-et-calc]')].filter(c => !c.classList.contains('et-off')).length; window._gcEstTypes.showAll(false); return { n, all: document.querySelectorAll('#tab-calcs > [data-et-calc]').length }; });
ok('📂 Show all tools shows every calculator', showAll.n === showAll.all && showAll.all >= 27, showAll);

/* 7. ⚙ Settings → Estimate types (owners / executives edit) */
await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /settings/i.test(x.textContent)); t && t.click(); }); await sleep(1800);
const se = await A.ev(() => { const c = document.getElementById('et-settings'); return c ? { tabs: [...c.querySelectorAll('[data-ets-tab]')].map(b => b.textContent), dis: document.getElementById('ets-target').disabled, save: !!c.querySelector('[data-ets-save]') } : null; });
ok('Settings has "Estimate types" with a tab per type, editable by the owner', se && se.tabs.length === 5 && !se.dis && se.save, se);
await A.ev(() => document.querySelector('[data-ets-tab="Roofing"]').click()); await sleep(200);
await A.ev(() => { document.getElementById('ets-target').value = '45'; document.getElementById('ets-alert').value = '22'; document.querySelector('[data-ets-tool="tpo"]').checked = false; document.querySelector('[data-ets-save]').click(); }); await sleep(600);
await A.ev(() => document.querySelector('[data-ets-tab="Roofing"]') && document.querySelector('[data-ets-tab="Roofing"]').click());
await shot('settings');
const sv = await A.ev(() => ({ o: settings.estTypes && settings.estTypes.Roofing, msg: (document.getElementById('ets-msg') || {}).textContent }));
ok('saved to the builder settings (target 45, alert 22, TPO off)', sv.o && sv.o.target === 45 && sv.o.alert === 22 && !sv.o.tools.includes('tpo') && sv.o.tools.includes('roofsq'), sv);
await open('pr'); await addLine(1000, 'labor'); await sleep(700); s = await st();
ok('a new roofing estimate now prices to 45% · alert below 22%', Math.abs(s.margin - 45) < 0.05 && /Target 45% · alert below 22%/.test(s.line), s);
ok('roofing tools follow the setting (no TPO)', !(await toolsShown()).includes('tpo'));

/* 8. COMMERCIAL regression */
await open('pc'); await addLine(380000, 'sub'); await sleep(700); s = await st();
ok('commercial cost $380k → large commercial 20% (unchanged rule)', pct(s.jm) === 20 && s.rule === 'Default margin: Commercial over $500k → 20%', s);
const saved = await A.ev(() => { const ls = [{ id: 'x1', desc: 'Framing sub', cost: 100000, qty: 1, cat: 'Framing', type: 'sub', mult: 'type' }];
  estimates.push({ id: 'OLDC', name: 'Old commercial', num: 'OLDC', jobType: 'Commercial', status: 'Draft', jobMult: 1.4286, lines: ls, totalCharge: 142860, savedAt: '2026-11-01T00:00:00Z' }); loadEst('OLDC'); return true; }); await sleep(900); s = await st();
ok('saved commercial estimate opens with its own margin (x1.4286), never moved', saved && s.jm === '1.4286' && s.type === 'Commercial' && /default margin is 25%/.test(await A.ev(() => (document.getElementById('ej-margin-banner') || {}).textContent || '')), s);
const res = await A.ev(() => { estimates.push({ id: 'OLDR', name: 'Old residential', num: 'OLDR', jobType: 'Residential', status: 'Draft', jobMult: 'mat', lines: [{ id: 'y1', desc: 'x', cost: 1000, qty: 1, cat: 'X', type: 'labor', mult: 'type' }], totalCharge: 1428.6, savedAt: '2026-11-01T00:00:00Z' }); loadEst('OLDR'); return true; }); await sleep(900); s = await st();
ok('saved residential estimate keeps its saved margin (30%, not moved to 40%)', res && s.margin === 30 && s.type === 'Residential', s);

/* 10. BID ITEMS */
const NL = (o) => A.ev(o => { const l = Object.assign({ id: 'L' + Math.random().toString(36).slice(2, 8), qty: 1, unit: 'per LF', mult: 'type' }, o); lines.push(l); renderLines(); renderSummary(); return l.id; }, o);
const lineOf = id => A.ev(id => { const l = lines.find(x => x.id === id); if (!l) return null; const row = document.querySelector('[data-lineid="' + id + '"]');
  return { cost: l.cost, qty: l.qty, type: l.type, desc: l.desc, bi: l.bidItem ? { on: l.bidItem.on, by: l.bidItem.by, pick: l.bidItem.pick || null, jobId: l.bidItem.jobId || '' } : null, off: !!l.bidItemOff, charge: lineCharge(l), badge: row ? ((row.querySelector('[data-bi-badge]') || {}).textContent || '') : null, btn: row ? ((row.querySelector('[data-bi-toggle]') || {}).textContent || '') : null }; }, id);
ok('bid items by default: New construction → Framing; the others none (Owner-editable)', await A.ev(() => JSON.stringify(window._gcEstTypes.ORDER.map(t => window._gcEstTypes.cfg(t).bidCats)) === JSON.stringify([[], [], [], [], ['Framing']])));
await open('pn');
const fr = await NL({ desc: 'Wall framing 2x6 exterior', qty: 400, cost: 5, cat: 'Framing', type: 'labor' }), cn = await NL({ desc: 'Slab on grade 4 in', qty: 2000, unit: 'per SF', cost: 6, cat: 'Concrete', type: 'sub' }); await sleep(500);
let f = await lineOf(fr), c = await lineOf(cn);
ok('New construction: a Framing line is a bid item by default — $0, "Bid item — waiting on sub bids", no price made up', f.bi && f.bi.on && f.bi.by === 'type' && f.cost === 0 && f.charge === 0 && /Bid item — waiting on sub bids/.test(f.badge), f);
ok('…and the Concrete line is priced as usual', !c.bi && c.cost === 6 && /^Bid item$/.test(c.btn), c);
await A.ev(id => document.querySelector('[data-bi-toggle="' + id + '"]').click(), cn); await sleep(400); c = await lineOf(cn);
ok('estimator flips the Concrete line to a bid item', c.bi && c.bi.on && c.bi.by === 'person' && c.cost === 0 && /waiting on sub bids/.test(c.badge), c);
await A.ev(id => document.querySelector('[data-bi-toggle="' + id + '"]').click(), cn); await sleep(400); c = await lineOf(cn);
ok('…and back: its own price returns ($6, sub) and it stays off (not re-flagged)', !c.bi && c.off && c.cost === 6 && c.type === 'sub', c);
await A.ev(id => document.querySelector('[data-bi-toggle="' + id + '"]').click(), cn); await sleep(400);
const panel = await A.ev(() => { const p = document.getElementById('bi-panel'); return p ? { trades: [...p.querySelectorAll('[data-bi-sel]')].map(x => x.getAttribute('data-bi-sel')), txt: p.textContent } : null; });
ok('📢 Bid items panel lists Framing and Concrete', panel && JSON.stringify(panel.trades) === '["Concrete","Framing"]', panel);
await shot('biditems');
/* post ONLY the selected one */
await A.ev(() => { const b = document.querySelector('[data-bi-sel="Framing"]'); b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('[data-bi-post]').click(); });
await waitFor(A, () => /On the bid site/.test((document.getElementById('bi-msg') || {}).textContent || ''), null, 10000);
const pb = POSTS[POSTS.length - 1] || {};
ok('📢 Post selected → bid-hub postjob with ONLY Framing (its scope, this job), not the whole job', POSTS.length === 1 && pb.op === 'postjob' && pb.pid === 'pn' && JSON.stringify(pb.trades) === '["Framing"]' && pb.bidItems.length === 1 && pb.bidItems[0].trade === 'Framing' && /Wall framing 2x6 exterior/.test(pb.bidItems[0].scope) && !/400 LF/.test(pb.bidItems[0].scope) /* patch NOTAKEOFF: our quantities (takeoff) stay internal — the work only */ && !/Slab/.test(JSON.stringify(pb)), pb);
f = await lineOf(fr); c = await lineOf(cn);
ok('the Framing line remembers its bid job; Concrete is not posted', f.bi.jobId === 'BJ1' && !c.bi.jobId, [f.bi, c.bi]);
/* the sub bids come back; pick one */
await A.ev(() => document.querySelector('[data-bi-load="BJ1"]').click());
await waitFor(A, () => document.querySelectorAll('[data-bi-pick^="Framing|"]').length, null, 8000);
const shown = await A.ev(() => [...document.querySelectorAll('[data-bi-pick^="Framing|"]')].map(b => b.parentNode.textContent));
ok('received Framing sub bids show on the estimate (staff only), Concrete’s bid not among them', shown.length === 2 && /Secret Framers LLC — \$42,000\.00/.test(shown[0]) && !shown.some(x => /Pour Co/.test(x)), shown);
await A.ev(() => document.querySelector('[data-bi-pick="Framing|0"]').click()); await sleep(600);
f = await lineOf(fr); const jm0 = await A.ev(() => String(jobMult));
ok('picking the sub bid fills the line: 1 lump sum at $42,000 (sub), our price adds the type margin (25% → $56,000)', f.qty === 1 && f.cost === 42000 && f.type === 'sub' && f.bi.pick && f.bi.pick.amount === 42000 && Math.abs(f.charge - 42000 / 0.75) < 5 && /sub bid picked/.test(f.badge) && !/Secret/.test(f.desc), { f, jm0 });
/* the proposal: our marked-up line, never the sub */
const pr = await A.ev(() => { const e = { id: 'e_bi', name: 'Proposal bid items', pid: 'pn', jobType: 'New construction', firstSavedAt: new Date().toISOString(), savedAt: new Date().toISOString(), jobMult: jobMult, lines: lines.map(l => Object.assign({}, l)) };
  e.totalCost = lines.reduce((a, l) => a + lineBaseCost(l), 0); e.totalCharge = lines.reduce((a, l) => a + lineCharge(l), 0);
  const h = window._gcEstTpl.html(e).replace(/<style[\s\S]*?<\/style>/g, ''); return { sub: /Secret Framers|Other Framers|Pour Co/.test(h), cost: /42,000|42000/.test(h), ours: /55,99\d|56,00\d/.test(h), raw: h.length }; });
ok('the proposal shows our marked-up line, never the sub’s name or price', !pr.sub && !pr.cost && pr.ours, pr);
/* framing labor wording: renovation vs new construction */
const fw = await A.ev(() => { window._gcEstTypes.apply(); const o = document.querySelector('#fr-labor-opt option[value="wall"]'), n = document.getElementById('et-fr-note'); return { opt: o ? o.text : '', note: n ? n.textContent : '' }; });
ok('framing: $/LF of wall labor labelled RENOVATION (tenant build-out, remodel, insurance rebuild); New construction: "framing is a bid item"', /^Renovation walls \/ partitions \(tenant build-out, remodel, insurance rebuild\)/.test(fw.opt) && /New construction framing is a bid item/.test(fw.note), fw);
await open('ph');
const fr2 = await NL({ desc: 'Partition framing', qty: 80, cost: 5, cat: 'Framing', type: 'labor' }); await sleep(400);
const f2 = await lineOf(fr2), fw2 = await A.ev(() => ({ note: !!document.getElementById('et-fr-note'), opt: (document.querySelector('#fr-labor-opt option[value="wall"]') || {}).text || '' }));
ok('Residential remodel: framing stays priced at the renovation $/LF of wall (not a bid item, no bid note)', !f2.bi && f2.cost === 5 && !fw2.note && /^Renovation/.test(fw2.opt), [f2, fw2]);

/* 9. an estimator reads the settings, cannot change them */
const B = await computer('estimator@grayco-cs.com', { build });
await signIn(B, 'estimator@grayco-cs.com', 15000).catch(() => null); await ready(B);
await openOn(B, '');
await B.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /settings/i.test(x.textContent)); t && t.click(); }); await sleep(1800);
const ro = await B.ev(() => { const c = document.getElementById('et-settings'); return c ? { dis: document.getElementById('ets-target').disabled, save: !!c.querySelector('[data-ets-save]'), refuse: window._gcEstTypes.saveType('Roofing', { target: 60, alert: 20, tools: [] }) } : null; });
ok('estimator: Estimate types read-only, save refused (by role)', ro && ro.dis && !ro.save && ro.refuse && ro.refuse.ok === false, ro);

/* 11. ANY PM (not this job's PM) posts bid items from the estimate; a superintendent cannot */
const C = await computer('pm2@grayco-cs.com', { build });
await signIn(C, 'pm2@grayco-cs.com', 15000).catch(() => null); await ready(C);
await jobsIn(C, 'pn'); await openOn(C, 'pn');
await C.ev(() => { lines.push({ id: 'PMF', desc: 'Roof truss framing', qty: 2400, unit: 'per SF', cost: 3, cat: 'Framing', type: 'labor', mult: 'type' }); renderLines(); renderSummary(); }); await sleep(500);
/* the PM's builder loads lazily and can come back up once more on a busy machine: keep the job's estimate and the line in place */
await waitFor(C, () => { if (document.querySelector('[data-bi-sel="Framing"]')) return 1;
  if (((typeof _gcLinkedProject === 'function' && _gcLinkedProject()) || {}).id !== 'pn') { if (Date.now() - (window.__zzReopen || 0) > 15000) { window.__zzReopen = Date.now(); window._gcEST3.newEst('pn', { full: true }); } return null; }
  if (!lines.some(l => l.id === 'PMF')) lines.push({ id: 'PMF', desc: 'Roof truss framing', qty: 2400, unit: 'per SF', cost: 3, cat: 'Framing', type: 'labor', mult: 'type' });
  renderLines(); renderSummary(); return null; }, null, 90000);
const n0 = POSTS.length;
await C.ev(() => { const b = document.querySelector('[data-bi-sel="Framing"]'); b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('[data-bi-post]').click(); });
await waitFor(C, () => /On the bid site/.test((document.getElementById('bi-msg') || {}).textContent || ''), null, 10000);
const cp = POSTS[n0] || {}, cr = await C.ev(() => ({ post: window._gcEstTypes.bids.canPost(), pick: window._gcEstTypes.bids.canPick({ id: 'pn', pm: 'Job PM Demo' }) }));
ok('a PM who is not this job’s PM posts its Framing bid item from the estimate (the server allows any PM — test_ESTTYPES_fn)', POSTS.length === n0 + 1 && cp.pid === 'pn' && JSON.stringify(cp.trades) === '["Framing"]' && /Roof truss framing/.test(cp.bidItems[0].scope) && !/2,400 SF/.test(cp.bidItems[0].scope) /* NOTAKEOFF */, cp);
ok('…but does not pick sub bids on a job that is not theirs (existing rule)', cr.post === true && cr.pick === false, cr);
const D2 = await computer('super@grayco-cs.com', { build });
await signIn(D2, 'super@grayco-cs.com', 15000).catch(() => null); await ready(D2);
await jobsIn(D2, 'pn'); await openOn(D2, 'pn'); await waitFor(D2, () => !!document.getElementById('bi-panel'), null, 30000);
await D2.ev(() => { lines.push({ id: 'SPF', desc: 'Stud framing', qty: 10, cost: 3, cat: 'Framing', type: 'labor', mult: 'type' }); renderLines(); }); await sleep(800);
const sb = await D2.ev(() => ({ btn: !!document.querySelector('[data-bi-post]'), can: window._gcEstTypes.bids.canPost(), r: null }));
sb.r = await D2.ev(() => window._gcEstTypes.bids.post({ groups: window._gcEstTypes.bids.groups() }).then(r => r));
ok('a superintendent gets no "Post" button and cannot post bid items (by role)', !sb.btn && sb.can === false && sb.r && sb.r.ok === false, sb);

/* 12. the job page: pick line items / trades of the job's estimate and post only those */
/* the offline harness does not draw this job's page, so a stand-in job header with ✏️ Edit Project is put in <main> (the same anchor the
   bid portal's 📢 Put on bid portal uses) and the job is the open one */
await A.ev(() => { window._setView('projects'); }); await sleep(1500);
/* the screen can be drawn again meanwhile (the open job reset, <main> redrawn): the stand-in is put back whenever it is gone */
const standIn = () => { const m = document.querySelector('main'); if (m && !document.getElementById('zz-jobhead')) { const h = document.createElement('div'); h.id = 'zz-jobhead'; h.setAttribute('data-gc-keep', '1'); h.style.display = 'flex';
  h.innerHTML = '<button type="button">✏️ Edit Project</button>'; m.insertBefore(h, m.firstChild); }
  if (((window._gcOpenProject || {}).id) !== 'pn') window._gcOpenProject = (window._crm.projects || []).find(x => x.id === 'pn'); return true; };
await A.ev(standIn);
const jb = await waitFor(A, () => { const b = document.getElementById('jbi-btn'); return b && { t: b.textContent, prev: (b.previousElementSibling || {}).textContent || '' }; }, null, 30000);
ok('job page: "📢 Bid items" right after ✏️ Edit Project', jb && jb.t === '📢 Bid items' && /Edit Project/.test(jb.prev), jb);
if (jb) {
  await A.ev(() => document.getElementById('jbi-btn').click());
  /* the panel is drawn again when the screen repaints on a busy machine: open it again / pick the estimate again until its lines show */
  await waitFor(A, standIn => { if (document.querySelectorAll('[data-jbi-line^="EPN:"]').length === 3 && document.querySelector('[data-jbi-trade="Concrete"]')) return 1;
    (new Function('return (' + standIn + ')'))()();
    const b = document.getElementById('jbi-btn'); if (b && !document.getElementById('jbi-panel')) { b.click(); return null; }
    const e = document.querySelector('[data-jbi-est]'); if (e && e.value !== 'EPN') { e.value = 'EPN'; e.dispatchEvent(new Event('change', { bubbles: true })); }
    return null; }, String(standIn), 60000);
  const tick = await A.ev(() => { const b = document.querySelector('[data-jbi-trade="Concrete"]'); if (!b) return { op: (window._gcOpenProject || {}).id || null, head: !!document.getElementById('zz-jobhead'), btn: !!document.getElementById('jbi-btn'), panel: !!document.getElementById('jbi-panel'), lines: [...document.querySelectorAll('[data-jbi-line]')].map(x => x.getAttribute('data-jbi-line')) };
    b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); return null; }); await sleep(300);
  if (tick) console.log('job page panel not ready: ' + JSON.stringify(tick));
  const n1 = POSTS.length;
  await A.ev(() => { const b = document.querySelector('[data-jbi-post]'); b && b.click(); });
  await waitFor(A, () => /On the bid site/.test((document.getElementById('jbi-msg') || {}).textContent || ''), null, 10000);
  const jp = POSTS[n1] || {};
  ok('job page post → only the ticked Concrete line item (this job, its estimate)', POSTS.length === n1 + 1 && jp.pid === 'pn' && jp.estId === 'EPN' && JSON.stringify(jp.trades) === '["Concrete"]' && /Slab on grade 4 in/.test(jp.bidItems[0].scope) && !/Hang drywall|Wall framing/.test(JSON.stringify(jp.bidItems)), jp);
  await shot('jobpage_biditems');
}

/* the picker screenshot */
if (SHOTS) { await open('ph'); await A.ev(() => { const s = document.getElementById('et-strip'); s && s.scrollIntoView({ block: 'start' }); }); await sleep(400); await p.screenshot({ path: SHOTS + '/esttypes_picker.png' }); }
const noDialogs = [A, B, C, D2].every(x => x.dialogs.length === 0);
ok('no alert / confirm dialogs', noDialogs, [A.dialogs, B.dialogs, C.dialogs, D2.dialogs]);
ok('no page errors', [A, B, C, D2].every(x => x.errs.length === 0), A.errs.concat(B.errs, C.errs, D2.errs).slice(0, 4));
console.log(R.filter(Boolean).length + '/' + R.length + (R.every(Boolean) ? ' ALL PASS' : ' SOME FAIL'));
await A.b.close(); process.exit(R.every(Boolean) ? 0 : 1);
