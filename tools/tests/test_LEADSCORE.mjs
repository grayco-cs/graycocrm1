// test_LEADSCORE.mjs <build-dir> — patch LEADSCORE (owner 12/7): 📊 Lead scoreboard — "shows which lead sources actually turn into
// signed jobs and how fast each PM follows up. You can see where to spend marketing money and who needs a nudge."
// Made-up people / leads / spend only; nothing leaves this computer. Accounts are picked by ROLE, never by a person's name.
//   A. node: the page carries _lib/leadscore.js and tools/leadscore_tail.js word for word; the numbers by source (leads, appointments,
//      estimates, signed, close rate, revenue, average job, spend spread over the days of the period, cost per lead / signed job,
//      return), unknown / disputed sources on their own rows, residential vs commercial bids apart, best / worst; by person (median /
//      average first contact from the lead log after the assignment, ≤ 1 h, same day, not contacted, follow-ups overdue, nudge);
//      every row's count = the list behind it; the Marketing Manager's server answer (soc.js mm_leadscore): sources only, no names,
//      no sold values when they are hidden.
//   B. the admin (browser): Leads → 📊 Lead scoreboard → the custom period → the same numbers in the table; clicks open lists with
//      the same count; sort; 🏗 Commercial bids; no freeze (company-sized data: compute < 1 s, no long task ≥ 1 s); remembered.
//   C. the marketing role (people list): 📣 Marketing → 📊 Lead scoreboard: the sources, no PM rows; no Leads button.
//   D. a PM: cannot open it (no button, open() refused). No pop-ups, no page errors.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');

/* the made-up company: times at 10:00 in Memphis (16:00 UTC in December; the checks never cross midnight) */
const NOW = Date.now();
const ctDay = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const TODAY = ctDay(NOW);
const at = (d, h = 0) => { const [y, m, dd] = TODAY.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd - d, 16) + h * 3600e3).toISOString(); };
const dayOf = d => at(d).slice(0, 10);
const ym = k => { const [y, m] = TODAY.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const FROM = ym(-2) + '-01';   /* the custom period: the 1st of the month two months back → today (whole spend months) */
function world(filler){
  const users = [{ id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office Admin', active: true },
    { id: 'u4', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true },
    { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u6', name: 'Demo Marketing', email: 'mkt.demo@example.test', role: 'Marketing Manager', active: true }];
  const L = (o) => Object.assign({ type: 'Residential Reno', updatedAt: at(1) }, o);
  const leads = [
    L({ id: 'LS1', name: 'Ava Adsone', source: 'Google Ads', createdAt: at(10), pm: 'Demo PM', assignedAt: at(10), activity: [{ type: 'call', text: 'Called from the Leads tab', at: at(10, 0.5), by: 'Demo PM' }], stage: 'Won', projectId: 'PS1' }),
    L({ id: 'LS2', name: 'Ben Adstwo', source: 'Google Ads', createdAt: at(20), pm: 'Demo PM', assignedAt: at(20), stage: 'Lost', lostReason: 'went with another roofer', contactedAt: at(20, 26) }),
    L({ id: 'LS3', name: 'Cara Facebook', source: 'Facebook', createdAt: at(5), estimator: 'Demo Estimator', assignedAt: at(5), stage: 'Estimate Sent', estimateSentAt: at(3), activity: [{ type: 'text', text: 'Texted', at: at(5, 3) }], followUpDate: dayOf(2) }),
    L({ id: 'LS4', name: 'Dan Nosource', createdAt: at(3), pm: 'Demo PM', assignedAt: at(3), stage: 'New Lead' }),
    L({ id: 'LS5', name: 'Eve Oldads', source: 'Google Ads', createdAt: at(200), pm: 'Demo PM', stage: 'Won' }),
    L({ id: 'LS6', name: 'Fox Plaza Bid', source: 'PlanHub', type: 'Commercial', leadKind: 'bid', createdAt: at(4), estimator: 'Demo Estimator', stage: 'New Lead', bidDue: dayOf(-20) }),
    L({ id: 'LS7', name: 'Gus Referral', source: 'Referral', createdAt: at(6), pm: 'Demo PM', assignedAt: at(6), stage: 'Contacted', contactedAt: at(6, 2), leadSourceDisputed: { why: 'the PM says it is his own lead', at: at(5) } }),
    L({ id: 'LS8', name: 'Hal Nextdoor', source: 'Nextdoor', createdAt: at(15), pm: 'Demo PM', assignedAt: at(15), stage: 'Site Visit', apptDate: dayOf(12), activity: [{ type: 'call', text: 'Called', at: at(15, 0.75) }] }),
    L({ id: 'LS9', name: 'Ivy Adsthree', source: 'Google Ads', createdAt: at(40), pm: 'Demo PM', assignedAt: at(40), activity: [{ type: 'text', text: 'Texted', at: at(40, 1 / 3) }], stage: 'Won', projectId: 'PS9' })];
  const projects = [{ id: 'PS1', name: 'Adsone Roof', client: 'Ava Adsone', status: 'Active', contract: 20000, leadId: 'LS1', fromLeadId: 'LS1', pm: 'Demo PM', createdAt: at(8), updatedAt: at(1), autoPO: 'S101' },
    { id: 'PS9', name: 'Adsthree Kitchen', client: 'Ivy Adsthree', status: 'Completed', contract: 10000, leadId: 'LS9', fromLeadId: 'LS9', pm: 'Demo PM', createdAt: at(35), updatedAt: at(1), autoPO: 'S109' }];
  if (filler) {   /* company-sized, all of it long before the period (it must not change a number, only the work) */
    for (let i = 0; i < 1400; i++) leads.push(L({ id: 'LF' + i, name: 'Filler Lead ' + i, source: ['Google Ads', 'Facebook', 'Referral', 'Website'][i % 4], createdAt: at(420 + (i % 300)), pm: i % 2 ? 'Demo PM' : 'Demo Estimator', stage: i % 3 ? 'Lost' : 'Won', activity: [{ type: 'call', at: at(420 + (i % 300), 2) }] }));
    for (let i = 0; i < 500; i++) projects.push({ id: 'PF' + i, name: 'Filler Job ' + i, client: 'Filler ' + i, status: i % 3 ? 'Completed' : 'Active', contract: 5000 + i, pm: 'Demo PM', createdAt: at(430 + (i % 200)), updatedAt: at(400), autoPO: 'F' + (1000 + i) });
  }
  const spend = { sp1: { id: 'sp1', channel: 'Google Ads', month: ym(-2), amount: 1200, at: at(30) }, sp2: { id: 'sp2', channel: 'Google Ads', month: ym(-1), amount: 900, at: at(30) },
    sp3: { id: 'sp3', channel: 'Google Ads', month: ym(0), amount: 300, at: at(1) }, sp4: { id: 'sp4', channel: 'Facebook/Instagram Ads', month: ym(-1), amount: 500, at: at(30) },
    sp5: { id: 'sp5', channel: 'Google Ads', month: ym(-8), amount: 999, at: at(250) } };
  return { users, leads, projects, spend };
}
const SPEND_GA = 1200 + 900 + 300;   /* the custom period holds whole months */

/* ════ A. node ════ */
{
  const between = (a, b) => { const i = T.indexOf(a); if (i < 0) return null; const j = T.indexOf(b, i + a.length); return j < 0 ? null : T.slice(i + a.length, j); };
  ok('A1 the page carries _lib/leadscore.js word for word', between('/* LEADSCORE */ /* ═══ netlify/functions/_lib/leadscore.js (word for word) ═══ */\n', '\n/* LEADSCORE */ /* ═══ tools/leadscore_tail.js') === fs.readFileSync(path.join(FN, '_lib/leadscore.js'), 'utf8'));
  ok('A2 …and tools/leadscore_tail.js word for word', between('/* LEADSCORE */ /* ═══ tools/leadscore_tail.js (word for word) ═══ */\n', '\n/* LEADSCORE end */') === fs.readFileSync(path.join(BUILD, 'tools/leadscore_tail.js'), 'utf8'));
  ok('A3 its own script right after the marketing-numbers block it builds on (whose copy stays word for word)', /<\/script>\n<script id="gc-patch-leadscore">\n\/\* LEADSCORE \*\/ /.test(T) && T.includes('<script id="gc-patch-mktmath-core">\n' + fs.readFileSync(path.join(FN, '_lib/mktmath.js'), 'utf8') + '</script>\n<script id="gc-patch-leadscore">'));
  const LS = require(path.join(FN, '_lib/leadscore.js'));
  const W0 = world(false), spend = Object.values(W0.spend);
  const r = LS.compute({ leads: W0.leads, projects: W0.projects, users: W0.users, spend, now: NOW, from: FROM, to: TODAY, segment: 'res' });
  const row = k => r.sources.rows.find(x => x.key === k) || {};
  const ga = row('Google Ads');
  ok('A4 Google Ads: 3 leads, 2 appointments, 2 estimates, 2 signed, close rate 66.7 %, $30,000 signed, $15,000 average job', ga.leads === 3 && ga.appts === 2 && ga.ests === 2 && ga.signed === 2 && ga.closeRate === 66.7 && ga.revenue === 30000 && ga.avgJob === 15000, ga);
  ok('A5 …spend $' + SPEND_GA + ' (whole months in the period; the old month left out), cost per lead $800, per signed job $1,200, return 12.5×', ga.spend === SPEND_GA && ga.cpl === 800 && ga.cps === 1200 && ga.roas === 12.5, ga);
  ok('A6 unknown source and the disputed one on their own rows; the bid and the old lead are not in the residential period', row(LS.UNKNOWN).leads === 1 && row(LS.DISPUTED).leads === 1 && r.sources.total.leads === 7 && !r.sources.rows.some(x => /PlanHub/.test(x.key)), r.sources.rows.map(x => [x.key, x.leads]));
  ok('A7 Facebook: 1 lead, 1 estimate, no decided lead → close rate —; spend $500 with no signed job → cost per signed —', row('Facebook/Instagram Ads').ests === 1 && row('Facebook/Instagram Ads').closeRate === null && row('Facebook/Instagram Ads').spend === 500 && row('Facebook/Instagram Ads').cps === null, row('Facebook/Instagram Ads'));
  ok('A8 best / worst: Google Ads has the most signed jobs and revenue; Facebook the lowest cost per lead ($500 vs $800)', r.sources.best.signed === 'Google Ads' && r.sources.best.revenue === 'Google Ads' && r.sources.best.cpl === 'Facebook/Instagram Ads' && r.sources.worst.cpl === 'Google Ads', [r.sources.best, r.sources.worst]);
  const every = r.sources.rows.concat([r.sources.total]).every(x => ['leads', 'appts', 'ests', 'signed', 'decided'].every(m => LS.listOf(r, 'src', x.key, m).length === (m === 'decided' ? x.decided : x[m])));
  ok('A9 every source number = the length of the list behind it', every);
  const pm = r.people.rows.find(x => x.name === 'Demo PM'), es = r.people.rows.find(x => x.name === 'Demo Estimator');
  ok('A10 Demo PM (by role): 6 assigned, 5 contacted, median 45 min, ≤ 1 h 3 of 6 (50 %), 1 not contacted yet', pm && pm.assigned === 6 && pm.contacted === 5 && pm.medianH === 0.75 && pm.pct1h === 50 && pm.notYet === 1, pm);
  ok('A11 …same day 4 of 6 (the lost lead was called the next day); average 5.92 h', pm && pm.pctSameDay === 66.7 && pm.avgH === 5.92, pm);
  ok('A12 Demo Estimator: a follow-up overdue now → 👋 needs a nudge; Demo PM: no nudge; team median 1.38 h', es && es.overdue === 1 && /overdue/.test(es.nudge) && pm.nudge === '' && r.people.teamMedianH === 1.38, { es, t: r.people.teamMedianH });
  ok('A13 the marketing person (not a PM role, no leads) is not a row', !r.people.rows.some(x => x.name === 'Demo Marketing'));
  ok('A14 every person number = its list', r.people.rows.every(x => LS.listOf(r, 'ppl', x.key, 'assigned').length === x.assigned && LS.listOf(r, 'ppl', x.key, 'overdue').length === x.overdue && LS.listOf(r, 'ppl', x.key, 'notYet').length === x.notYet));
  const rc = LS.compute({ leads: W0.leads, projects: W0.projects, users: W0.users, spend, now: NOW, from: FROM, to: TODAY, segment: 'com' });
  ok('A15 🏗 commercial bids apart: the PlanHub bid only, no spend', rc.sources.total.leads === 1 && /PlanHub/.test(rc.sources.rows[0].key) && rc.sources.total.spend === 0, rc.sources.rows.map(x => [x.key, x.leads]));
  const r365 = LS.compute({ leads: W0.leads, projects: W0.projects, users: W0.users, spend, now: NOW, days: 365, segment: 'res' });
  ok('A16 365 days: the 200-day-old Google Ads lead counts (4 leads, 3 signed)', r365.sources.rows.find(x => x.key === 'Google Ads').leads === 4 && r365.sources.rows.find(x => x.key === 'Google Ads').signed === 3);
  const r30 = LS.compute({ leads: W0.leads, projects: W0.projects, users: W0.users, spend, now: NOW, days: 30, segment: 'res' });
  const ga30 = r30.sources.rows.find(x => x.key === 'Google Ads');
  const sp30 = LS.spendIn([{ channel: 'Google Ads', month: ym(-1), amount: 900 }, { channel: 'Google Ads', month: ym(0), amount: 300 }], r30.from, r30.to, TODAY).by['Google Ads'];
  ok('A17 30 days: 2 Google Ads leads (the 40-day one out); a month partly inside counts for its days (' + sp30 + ')', ga30.leads === 2 && ga30.spend === sp30 && sp30 > 300 && sp30 < 1200, [ga30.leads, ga30.spend]);
  /* the Marketing Manager's server answer */
  const M = require(path.join(FN, '_lib/mkt.js')), MMl = require(path.join(FN, '_lib/mm.js')), SOC = require(path.join(FN, 'soc.js'));
  const keep = { c: M.crmData, d: M.readDoc, s: MMl.settings };
  M.crmData = async () => ({ leads: W0.leads, projects: W0.projects, users: W0.users, invs: [], invoices: [], expenses: [], estimates: [] });
  M.readDoc = async () => ({ spend: W0.spend });
  MMl.settings = async () => ({ soldValues: false });
  const out = await SOC._mmOps('mm_leadscore', { from: FROM, to: TODAY, segment: 'res' }, { marketing: true, email: 'mkt.demo@example.test', name: 'Demo Marketing' });
  const j = JSON.parse(out.body), js = out.body;
  const sga = (j.sources && j.sources.rows || []).find(x => x.key === 'Google Ads') || {};
  ok('A18 mm_leadscore: the same source counts (3 leads, 2 signed, spend $' + SPEND_GA + '), no PM rows', j.ok && sga.leads === 3 && sga.signed === 2 && sga.spend === SPEND_GA && !j.people, { ok: j.ok, sga, p: !!j.people, e: j.error });
  ok('A19 …no names, no people, no phones in it; sold values hidden when the admin hid them', !/Adsone|Adstwo|Demo PM|Demo Estimator|Facebook Cara|Cara|9015/.test(js) && sga.revenue === null && Object.values(j.items).every(x => !x.label && !x.who && !x.id && x.value === null), js.slice(0, 400));
  MMl.settings = async () => ({ soldValues: true });
  const j2 = JSON.parse((await SOC._mmOps('mm_leadscore', { from: FROM, to: TODAY, segment: 'res' }, { marketing: true })).body);
  ok('A20 …sold values shown when allowed ($30,000 signed revenue)', (j2.sources.rows.find(x => x.key === 'Google Ads') || {}).revenue === 30000);
  Object.assign(M, { crmData: keep.c, readDoc: keep.d }); MMl.settings = keep.s;
}

/* ════ B–D. the page ════ */
const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs').href);
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin' && /^wjohnson@/.test(e)) || Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
const PMAIL = Object.keys(H.ACCOUNTS).find(e => /^pm@/.test(e));
const MKT = 'mkt.demo@example.test'; H.ACCOUNTS[MKT] = { id: 'u-mktdemo', name: 'Demo Marketing', role: 'staff' };
H.resetCloud();
const WB = world(true);
WB.users[0].email = ADMIN;
H.cset('users', WB.users); H.cset('leads', WB.leads); H.cset('projects', WB.projects);
['customers', 'schedule', 'estimates', 'expenses', 'invs', 'punch', 'projectDocs', 'vendors', 'subs'].forEach(k => H.cset(k, []));
H.cset('gc_mkt_v1', { spend: WB.spend, cfg: { main: { id: 'main', at: at(30) } } });
const LT = `(() => { window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push({ t: e.startTime, ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} })()`;
const ready = A => H.waitFor(A, () => !!(window._gcLeadScore && window.__gcLeadScore && window.__gcMktMath && window._gcMktExt && window._crm && (window._crm.leads || []).length >= 1400 && (window._crm.projects || []).length >= 500 && (window._crm.users || []).length >= 5), null, 90000);
const txt = (A, sel) => A.ev(sel => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
const cell = (A, tbl, row, col) => A.ev(([tbl, row, col]) => { const t = document.querySelector('#gc-lsc-ov table[data-lsc-tbl="' + tbl + '"]'); if (!t) return null; const ths = [...t.querySelectorAll('thead th')]; const ci = ths.findIndex(th => (th.innerText || '').replace(/[▲▼]/g, '').trim() === col);
  const tr = [...t.querySelectorAll('tbody tr')].find(r => r.getAttribute('data-lsc-row') === row); if (!tr || ci < 0) return null; const td = tr.children[ci]; const b = td.querySelector('button.lsc-n'); return { text: td.innerText.replace(/\s+/g, ' ').trim(), btn: !!b, cls: td.className }; }, [tbl, row, col]);
const clickCell = (A, tbl, row, col) => A.ev(([tbl, row, col]) => { const t = document.querySelector('#gc-lsc-ov table[data-lsc-tbl="' + tbl + '"]'); const ths = [...t.querySelectorAll('thead th')]; const ci = ths.findIndex(th => (th.innerText || '').replace(/[▲▼]/g, '').trim() === col);
  const tr = [...t.querySelectorAll('tbody tr')].find(r => r.getAttribute('data-lsc-row') === row); const b = tr && tr.children[ci].querySelector('button'); if (!b) return false; b.click(); return true; }, [tbl, row, col]);
const listBox = A => A.ev(() => { const b = document.querySelector('#gc-lsc-ov [data-lsc-listbox]'); return b ? { n: +b.getAttribute('data-n'), rows: b.querySelectorAll('tr[data-lsc-item]').length, head: b.querySelector('.lsc-lh b').innerText, names: [...b.querySelectorAll('tr[data-lsc-item]')].map(r => r.children[1].innerText) } : null; });

/* ── B. the admin ── */
const PART = process.env.LSC_PART || 'BCD';
if (PART.includes('B')) {
const B = await H.computer('admin', { build: BUILD, init: [LT] });
ok('B0 signed in as an admin', await H.signIn(B, ADMIN, 25000));
ok('B0b the CRM has the made-up company (1,409 leads, 502 jobs) and the scoreboard', !!(await ready(B)));
await H.sleep(6000);   /* the app settles after sign-in */
await B.ev(() => { try { window._setView('leads'); } catch (e) {} });
const btn = await H.waitFor(B, () => !!document.getElementById('gc-lsc-btn') && document.getElementById('gc-lsc-btn').getClientRects().length > 0, null, 40000);
ok('B1 Leads → the views row has "📊 Lead scoreboard" (admin)', !!btn);
const lt0 = await B.ev(() => performance.now());
await B.page().click('#gc-lsc-btn').catch(() => B.ev(() => document.getElementById('gc-lsc-btn').click()));
await H.waitFor(B, () => !!(window._gcLeadScore.result() && !window._gcLeadScore.state().busy), null, 20000);
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-days="custom"]').click());
await B.ev(([f, t]) => { const ov = document.getElementById('gc-lsc-ov'); ov.querySelector('[data-lsc-from]').value = f; ov.querySelector('[data-lsc-to]').value = t; ov.querySelector('[data-lsc-apply]').click(); }, [FROM, TODAY]);
const res = await H.waitFor(B, (f) => { const r = window._gcLeadScore.result(), st = window._gcLeadScore.state(); return r && !st.busy && r.from === f && r.spend.lines.length ? { from: r.from, to: r.to, ms: st.ms, rows: r.sources.rows.map(x => ({ k: x.key, l: x.leads, s: x.signed, sp: x.spend })) } : null; }, FROM, 20000);
ok('B2 the custom period ' + FROM + ' – ' + TODAY + ' is worked out', res && res.to === TODAY, res);
await H.sleep(400);
const lt1 = await B.ev(() => performance.now());
const lts = await B.ev(([a, b]) => window.__lt.filter(x => x.t >= a && x.t <= b), [lt0, lt1]);
ok('B3 no freeze: computed in ' + (res && res.ms) + ' ms over 1,409 leads / 502 jobs (< 1 s), no long task ≥ 1 s while it opened', res && res.ms < 1000 && lts.every(x => x.ms < 1000), { ms: res && res.ms, n: lts.length, big: lts.filter(x => x.ms >= 300).map(x => ({ at: Math.round(x.t - lt0), ms: x.ms })), span: Math.round(lt1 - lt0) });
const C = async (row, col) => (await cell(B, 'src', row, col) || {}).text;
const gaCells = { leads: await C('Google Ads', 'Leads'), appts: await C('Google Ads', 'Appointments'), ests: await C('Google Ads', 'Estimates sent'), signed: await C('Google Ads', 'Signed jobs'), close: await C('Google Ads', 'Close rate'),
  rev: await C('Google Ads', 'Signed revenue'), avg: await C('Google Ads', 'Avg job size'), spend: await C('Google Ads', 'Spend'), cpl: await C('Google Ads', 'Cost / lead'), cps: await C('Google Ads', 'Cost / signed job'), roas: await C('Google Ads', 'Return (revenue ÷ spend)') };
ok('B4 the table: Google Ads 3 · 2 · 2 · 2 · 66.7% · $30,000 · $15,000 · $' + SPEND_GA.toLocaleString() + ' · $800.00 · $1,200 · 12.5×', gaCells.leads === '3' && gaCells.appts === '2' && gaCells.ests === '2' && /^2/.test(gaCells.signed) && /^66\.7%/.test(gaCells.close) && /^\$30,000/.test(gaCells.rev) && /^\$15,000/.test(gaCells.avg) && gaCells.spend === '$' + SPEND_GA.toLocaleString() && /^\$800\.00/.test(gaCells.cpl) && /^\$1,200/.test(gaCells.cps) && /^12\.5×/.test(gaCells.roas), Object.assign(gaCells, await B.ev(() => ({ mk: (window._gcMktExt.MK.all('spend') || []).map(x => x.channel + ' ' + x.month + ' ' + x.amount), lines: window._gcLeadScore.result().spend.lines.map(x => x.channel + ' ' + x.month + ' ' + x.counted), row: (function(){ const x = Object.assign({}, window._gcLeadScore.result().sources.rows.find(r => r.key === 'Google Ads')); delete x.ids; return x; })(), html: document.querySelector('#gc-lsc-ov tr[data-lsc-row="Google Ads"]').innerHTML.slice(0, 1500), norm: window._gcMktExt.M && window._gcMktExt.M.normSource ? window._gcMktExt.M.normSource('Google Ads') : '-' }))));
const tot = await C('total', 'Leads'), unk = await C('❓ Unknown source', 'Leads'), dis = await C('🏷 Source to confirm', 'Leads');
ok('B5 all sources 7 leads (residential), ❓ Unknown source 1, 🏷 Source to confirm 1; the filler (long before the period) changes nothing', tot === '7' && unk === '1' && dis === '1', { tot, unk, dis, rows: res && res.rows });
const best = await cell(B, 'src', 'Google Ads', 'Signed jobs'), fbs = await cell(B, 'src', 'Facebook/Instagram Ads', 'Spend');
ok('B6 best is marked (Google Ads, signed jobs); Facebook shows its $500 spend', /lsc-best/.test(best.cls) && /best/i.test(best.text) && fbs && fbs.text === '$500', { best, fbs });
await clickCell(B, 'src', 'Google Ads', 'Signed jobs'); await H.sleep(200);
let lb = await listBox(B);
ok('B7 click Google Ads → signed jobs: the list of 2 (Ava Adsone, Ivy Adsthree)', lb && lb.n === 2 && lb.rows === 2 && lb.names.some(n => /Ava Adsone/.test(n)) && lb.names.some(n => /Ivy Adsthree/.test(n)), lb);
await clickCell(B, 'src', 'total', 'Leads'); await H.sleep(200); lb = await listBox(B);
ok('B8 click All sources → leads: the list of 7 (the count in the cell)', lb && lb.n === 7 && lb.rows === 7, lb);
await clickCell(B, 'src', 'Google Ads', 'Close rate'); await H.sleep(200); lb = await listBox(B);
ok('B9 click a close rate → the 3 decided leads behind it (2 signed + 1 lost)', lb && lb.n === 3 && /decided/.test(lb.head), lb);
/* the people */
const P = async (row, col) => (await cell(B, 'ppl', 'demo pm', col) || {}).text;
const pmC = { asg: await P(0, 'Leads assigned'), med: await P(0, 'Median first contact'), h1: await P(0, 'Contacted ≤ 1 h'), sd: await P(0, 'Contacted same day'), ny: await P(0, 'Not contacted yet') };
ok('B10 Demo PM: 6 assigned, median 45 min, 50% within 1 h, 66.7% same day, 1 not contacted yet', pmC.asg === '6' && pmC.med === '45 min' && pmC.h1 === '50%' && pmC.sd === '66.7%' && pmC.ny === '1', pmC);
await clickCell(B, 'ppl', 'demo pm', 'Not contacted yet'); await H.sleep(200); lb = await listBox(B);
ok('B11 click Demo PM → not contacted yet: Dan Nosource (1)', lb && lb.n === 1 && /Dan Nosource/.test(lb.names[0]), lb);
const nud = await B.ev(() => { const tr = document.querySelector('#gc-lsc-ov table[data-lsc-tbl="ppl"] tr[data-lsc-row="demo estimator"]'); return tr ? { cls: tr.className, t: tr.innerText } : null; });
ok('B12 Demo Estimator: 👋 needs a nudge (1 follow-up overdue); Demo PM is not flagged', nud && /lsc-nudge/.test(nud.cls) && /needs a nudge/.test(nud.t) && /1 follow-up overdue/.test(nud.t) && !/needs a nudge/.test(await txt(B, '#gc-lsc-ov table[data-lsc-tbl="ppl"] tr[data-lsc-row="demo pm"]')), nud);
await clickCell(B, 'ppl', 'demo estimator', 'Follow-ups overdue now'); await H.sleep(200); lb = await listBox(B);
ok('B13 click → the overdue follow-up: Cara Facebook (1)', lb && lb.n === 1 && /Cara Facebook/.test(lb.names[0]), lb);
/* sort */
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-sort="src|leads"]').click()); await H.sleep(150);
const order1 = await B.ev(() => [...document.querySelectorAll('#gc-lsc-ov table[data-lsc-tbl="src"] tbody tr')].map(r => r.getAttribute('data-lsc-row')));
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-sort="src|revenue"]').click()); await H.sleep(150);
const order2 = await B.ev(() => [...document.querySelectorAll('#gc-lsc-ov table[data-lsc-tbl="src"] tbody tr')].map(r => r.getAttribute('data-lsc-row')));
ok('B14 sort by Leads (click again: the other way) and by Signed revenue: Google Ads first; the total stays last', order1[0] !== 'Google Ads' && order1[order1.length - 1] === 'total' && order2[0] === 'Google Ads' && order2[order2.length - 1] === 'total', { order1, order2 });
/* commercial bids */
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-seg="com"]').click());
const com = await H.waitFor(B, () => { const r = window._gcLeadScore.result(); return r && r.segment === 'com' && !window._gcLeadScore.state().busy ? r.sources.rows.map(x => [x.key, x.leads]) : null; }, null, 15000);
ok('B15 🏗 Commercial bids: shown apart (the PlanHub bid, 1)', com && com.length === 1 && /PlanHub/.test(com[0][0]) && com[0][1] === 1, com);
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-seg="res"]').click());
await H.waitFor(B, () => { const r = window._gcLeadScore.result(); return r && r.segment === 'res' && !window._gcLeadScore.state().busy; }, null, 15000);
const t1 = await B.ev(() => { const t = performance.now(); document.querySelector('#gc-lsc-ov [data-lsc-x]').click(); window._gcLeadScore.open(); return performance.now() - t; });
await H.waitFor(B, () => !!window._gcLeadScore.result() && !window._gcLeadScore.state().busy, null, 10000);
ok('B16 opened again with the same data: the answer is remembered (no work)', await B.ev(() => window._gcLeadScore.state().cached) && t1 < 500, t1);
await B.ev(() => document.querySelector('#gc-lsc-ov [data-lsc-x]').click());
ok('B17 ✕ Close takes it away; no pop-ups, no page errors (admin)', !(await B.ev(() => !!document.getElementById('gc-lsc-ov'))) && !B.dialogs.length && !B.errs.length, { d: B.dialogs, e: B.errs.slice(0, 3) });
await B.close();
}

/* ── C. the marketing role (the people list's Marketing Manager) ── */
const Cm = await H.computer('marketing', { build: BUILD });
ok('C0 signed in as the marketing person', await H.signIn(Cm, MKT, 25000));
await H.waitFor(Cm, () => !!(window._gcLeadScore && window._gcMktExt && window._crm && (window._crm.users || []).length >= 5), null, 90000);
const gm = await Cm.ev(() => window._gcLeadScore.gate());
ok('C1 the role (not a name) lets the marketing person in for the sources only', gm.ok && gm.marketing && !gm.admin && !gm.people, gm);
await H.waitFor(Cm, () => { try { window._setView('marketing'); } catch (e) {} return true; }, null, 10000);
await H.sleep(3000);
const card = await H.waitFor(Cm, () => { if (document.querySelector('[data-lsc-open]')) return true; const n = (window.__lscN = (window.__lscN || 0) + 1); if (n % 20 === 5 && window._setView && localStorage.getItem('grayco_view') !== 'marketing') { try { window._setView('marketing'); } catch (e) {} } return false; }, null, 60000);
if (!card) console.log('   C2 diag', JSON.stringify(await Cm.ev(() => ({ rs: document.readyState, gv: localStorage.getItem('grayco_view'), body: (document.querySelector('main') || document.body).innerText.slice(0, 300), tick: (function(){ try { window._gcLeadScore.tick(); return 'ok ' + !!window._gcMktExt.VIEWS.dashboard.__lsc; } catch (e) { return String(e); } })(), dashSrc: String(window._gcMktExt.VIEWS.dashboard).slice(0, 200), rp: window._gcRP && window._gcRP.status(), allowedM: window._gcViewAllowed && window._gcViewAllowed('marketing'), allowedL: window._gcViewAllowed && window._gcViewAllowed('mmt_leads'), view: localStorage.getItem('grayco_view'), sec: document.querySelector('.gmt[data-gmt-sec]') && document.querySelector('.gmt[data-gmt-sec]').getAttribute('data-gmt-sec'), go: !!window._gcMkt, dash: !!(window._gcMktExt && window._gcMktExt.VIEWS.dashboard.__lsc), ml: !!(window._gcMktExt && window._gcMktExt.VIEWS.myleads && window._gcMktExt.VIEWS.myleads.__lsc), gmm: !!(window._gcMktExt && window._gcMktExt.VIEWS.dashboard.__gmm), isMM: window._gcIsMM && window._gcIsMM(), role: window._gcMktExt && window._gcMktExt.role && window._gcMktExt.role() }))));
ok('C2 📣 Marketing has the 📊 Lead scoreboard card', !!card);
await H.waitFor(Cm, () => { const b = document.querySelector('[data-lsc-open]'); if (b) b.click(); else window._gcLeadScore.open(); return true; }, null, 10000);
await H.waitFor(Cm, () => !!(window._gcLeadScore.result() && !window._gcLeadScore.state().busy), null, 30000);
await H.waitFor(Cm, ([f, t]) => window._gcLeadScore.open({ from: f, to: t }), [FROM, TODAY], 10000);
const mr = await H.waitFor(Cm, (f) => { const r = window._gcLeadScore.result(); return r && r.from === f && !window._gcLeadScore.state().busy ? { people: r.people, ga: r.sources.rows.find(x => x.key === 'Google Ads'), ppl: !!document.querySelector('#gc-lsc-ov table[data-lsc-tbl="ppl"]'), h: document.getElementById('gc-lsc-ov').innerText } : null; }, FROM, 30000);
ok('C3 the sources: Google Ads 3 leads, 2 signed', mr && mr.ga && mr.ga.leads === 3 && mr.ga.signed === 2, mr && mr.ga);
ok('C4 …but no PM / estimator rows (not worked out, not drawn)', mr && mr.people === null && !mr.ppl && !/By PM \/ estimator|Demo PM/.test(mr.h), mr && mr.h.slice(0, 300));
await H.waitFor(Cm, () => { try { window._setView('leads'); } catch (e) {} return true; }, null, 10000); await H.sleep(2500);
ok('C5 no 📊 Lead scoreboard button on Leads for the marketing role (the Leads one is the owners\')', !(await Cm.ev(() => !!document.getElementById('gc-lsc-btn'))));
ok('C6 no pop-ups, no page errors (marketing)', !Cm.dialogs.length && !Cm.errs.length, { d: Cm.dialogs, e: Cm.errs.slice(0, 3) });
await Cm.close();

/* ── D. a PM ── */
if (PART.includes('D')) {
const Dp = await H.computer('pm', { build: BUILD });
ok('D0 signed in as a PM', await H.signIn(Dp, PMAIL, 25000));
await H.waitFor(Dp, () => !!(window._gcLeadScore && window._crm && (window._crm.users || []).length >= 5), null, 90000);
await H.waitFor(Dp, () => { try { window._setView('leads'); } catch (e) {} return true; }, null, 10000); await H.sleep(3500);
const dp = await H.waitFor(Dp, () => window._gcLeadScore && (window._crm.users || []).length >= 5 && (window.__lscW = (window.__lscW || 0) + 1) > 10 ? { g: window._gcLeadScore.gate(), btn: !!document.getElementById('gc-lsc-btn'), opened: window._gcLeadScore.open(), ov: !!document.getElementById('gc-lsc-ov'), r: window._gcLeadScore.result() } : null, null, 60000) || {};
ok('D1 a PM cannot open it: no button, open() refused, nothing worked out', dp.g && !dp.g.ok && !dp.btn && dp.opened === false && !dp.ov && !dp.r, dp);
ok('D2 no pop-ups, no page errors (PM)', !Dp.dialogs.length && !Dp.errs.length, { d: Dp.dialogs, e: Dp.errs.slice(0, 3) });
await Dp.close();
}

const pass = R.filter(Boolean).length;
console.log(`\n${pass} passed, ${R.length - pass} failed`);
process.exit(R.length - pass ? 1 : 0);
