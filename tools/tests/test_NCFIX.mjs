// test_NCFIX.mjs <build-dir> — patch NCFIX (owner 12/4: "NOT CONTACTED doesnt mean a notification … commercial leads i definitely dont want
// counted there only lsa website entered leads phone calls etc … we dont contact any commercial leads working under gcs, only when we are
// the gc and those come from manual entry lsa website google ads etc").
//   A. node: the one rule (netlify/functions/_lib/lead-watch.js needsContact) on made-up leads; the page carries the file word for word;
//      the server's speed-to-lead (bid-alerts.js speedCandidates / inbound) never picks a sub / bid-site / bids@ lead.
//   B. the CRM page (offline harness, made-up leads only), the owner (admin role) at the desk. Seeded, all assigned 30 h ago, none contacted:
//      a residential website lead, a Google LSA lead, a manual-entry commercial lead as the prime, a PlanHub bid as a sub under a GC and a
//      bids@ invitation (Prime / Sub not marked) + two Lead Inbox items not on the list yet (a website lead, a bids@ invitation):
//        * "Not contacted" box = 3 (website, LSA, commercial prime) and its filter shows exactly those 3;
//        * the Leads menu badge = Needs assigning ∪ Not contacted + the inbox website item only (the bids@ item is not counted);
//        * ⏱ chips (Board view) only on those 3; "Not contacted > 4h" (when the KPI strip is drawn) the same;
//        * 🚨 Leads at risk / the To-Do rule (core risk): the website and LSA leads, never the sub or the bids@ invitation;
//        * the Office tab: "PMs: … leads not contacted" and the estimators' "Assigned leads not contacted" never list the two bids;
//        * "Due in 7 days" still counts the bids (unchanged); no page errors, no dialogs.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const SPD = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };

const H = 3600e3, now = Date.now(), ago30 = new Date(now - 30 * H).toISOString(), due10 = new Date(now + 5 * 864e5).toISOString().slice(0, 10) + 'T14:00';
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: ago30, assignedAt: ago30, updatedAt: ago30, savedAt: ago30, city: 'Memphis', state: 'TN' }, o);
const SEEDS = [
  L('LNC-res', { name: 'NCFIX Res Website', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, leadKind: 'Residential', type: 'Roofing', pm: 'Wesley Johnson', contactName: 'Rae Demo', phone: '9015550191' }),
  L('LNC-lsa', { name: 'NCFIX LSA Call', source: 'Google LSA', leadKind: 'Residential', type: 'Roofing', pm: 'Wesley Johnson', contactName: 'Lou Demo', phone: '9015550192' }),
  L('LNC-cprime', { name: 'NCFIX Commercial Prime Manual', source: 'Manual entry', createdBy: 'Wesley Johnson', leadKind: 'Commercial', type: 'Commercial', owner: 'Demo Holdings', bidRole: 'prime', bidRoleManual: true, bidRoleBy: 'Wesley Johnson', pm: 'Wesley Johnson', contactName: 'Cam Demo', phone: '9015550193' }),
  L('LNC-sub', { name: 'NCFIX PlanHub Sub Bid', source: 'PlanHub', origin: 'email', leadKind: 'Commercial', type: 'Commercial', gc: 'Demo Builders LLC', bidDue: due10, estimator: 'Wesley Johnson', pm: 'Wesley Johnson' }),
  L('LEADIN-ncinv', { name: 'NCFIX bids@ Invitation', inboxId: 'LI-ncinv', source: 'bids@grayco-cs.com', origin: 'email', leadKind: 'Commercial', type: 'Commercial', bidDue: due10, estimator: 'Wesley Johnson', pm: 'Wesley Johnson', createdBy: 'Lead Inbox' }),
];
const COUNTS = ['LNC-res', 'LNC-lsa', 'LNC-cprime'], NOT = ['LNC-sub', 'LEADIN-ncinv'];
const ITEMS = [
  { id: 'LI-ncweb2', status: 'new', title: 'NCFIX inbox website lead', source: 'Website (grayco-cs.com)', origin: 'website', type: 'Residential', receivedAt: ago30, leadExtra: { websiteLead: true } },
  { id: 'LI-ncinv2', status: 'new', title: 'NCFIX inbox bids@ invitation', source: 'bids@grayco-cs.com', origin: 'email', type: 'Commercial', bidDue: due10, receivedAt: ago30 },
];

/* ── A. node ── */
const LW = require(path.join(build, 'netlify/functions/_lib/lead-watch.js'));
const want = { 'LNC-res': true, 'LNC-lsa': true, 'LNC-cprime': true, 'LNC-sub': false, 'LEADIN-ncinv': false };
SEEDS.forEach(l => ok('rule: ' + l.id + ' → ' + (want[l.id] ? 'needs contacting' : 'never counted (' + LW.ncWhy(l) + ')'), LW.needsContact(l) === want[l.id], { why: LW.ncWhy(l), kind: LW.kindOf(l), role: LW.primeSub(l) }));
const more = [
  [{ id: 'x1', leadKind: 'Commercial', source: 'Google LSA', gc: 'Demo Construction Co' }, false, 'a commercial LSA call from a GC (sub)'],
  [{ id: 'x2', leadKind: 'Commercial', source: 'Google Ads', createdBy: 'Office Demo' }, true, 'a commercial Google Ads lead, Prime / Sub not marked'],
  [{ id: 'x3', leadKind: 'Commercial', source: 'Referral', createdBy: 'Office Demo' }, true, 'a commercial referral, not marked'],
  [{ id: 'x4', leadKind: 'Commercial', source: 'Phone call', callrailId: 'CR1' }, true, 'a commercial phone call (CallRail)'],
  [{ id: 'x5', leadKind: 'Commercial', source: 'MR plan room', origin: 'watch' }, false, 'a prime bid the public bid watcher found (bid site)'],
  [{ id: 'x6', leadKind: 'Commercial', source: 'BuildingConnected', origin: 'api' }, false, 'BuildingConnected'],
  [{ id: 'x7', leadKind: 'Commercial', source: '', createdBy: 'Office Demo' }, true, 'a commercial lead typed in with no source (manual entry)'],
  [{ id: 'x8', leadKind: 'Insurance', type: 'Insurance claim', source: 'Contractor Connection' }, true, 'an insurance lead'],
  [{ id: 'x9', leadKind: 'Residential', source: 'Building permit', permitId: 'P1' }, false, 'a permit (never a lead to call)'],
  [{ id: 'x10', leadKind: 'Commercial', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, bidRole: 'sub', bidRoleManual: true }, false, 'a website lead a person marked SUB'],
];
more.forEach(([l, w, n]) => ok('rule: ' + n + ' → ' + (w ? 'counts' : 'not counted'), LW.needsContact(l) === w, { why: LW.ncWhy(l), kind: LW.kindOf(l), role: LW.primeSub(l) }));
const idx = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(build, 'netlify/functions/_lib/lead-watch.js'), 'utf8').replace(/\n+$/, '');
ok('the page carries lead-watch.js word for word (window._gcLeadWatchCore.needsContact)', idx.includes('/* __LEADWATCH_CORE_BEGIN__ netlify/functions/_lib/lead-watch.js, inlined word for word: */\n' + core + '\n/* __LEADWATCH_CORE_END__ */'));
ok('core risk (🚨 Leads at risk, the To-Do): the website and LSA leads, never the sub or the bids@ invitation', !!LW.risk(SEEDS[0], now) && !!LW.risk(SEEDS[1], now) && !LW.risk(SEEDS[3], now) && !LW.risk(SEEDS[4], now));
/* the server's speed to lead (bid-alerts.js, as bid-inbox.js builds it) */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test' });
const realFetch = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => [], text: async () => '[]' });
try {
  const BI = require(path.join(build, 'netlify/functions/bid-inbox.js')), A = BI._lib.alertsApi();
  const cand = A.speedCandidates(SEEDS, ITEMS, {}).map(x => s(x.key));
  ok('server speed to lead (e-mails / texts): the website, LSA leads and the inbox website item are on the clock', ['LNC-res', 'LNC-lsa', 'LEADIN-ncweb2'].every(k => cand.includes(k)), cand);
  ok('server speed to lead: never the PlanHub sub, the bids@ invitation or the inbox bids@ item', !['LNC-sub', 'LEADIN-ncinv', 'LEADIN-ncinv2'].some(k => cand.includes(k)), cand);
} catch (e) { ok('server speed to lead loads', false, String(e && e.stack || e).slice(0, 400)); }
globalThis.fetch = realFetch;
function s(v){ return v == null ? '' : String(v); }

/* ── B. the page ── */
if (process.env.NODE_ONLY) { const n = R.filter(Boolean).length; console.log('NCFIX ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1); }
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn } = await import(pathToFileURL(HARNESS).href);
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
cset('leads', SEEDS);
onFn('bid-inbox', ({ method }) => method === 'POST' ? { ok: true } : { items: ITEMS, settings: {}, notices: [], portal: { ready: true }, me: { email: 'wjohnson@grayco-cs.com', admin: true }, at: new Date().toISOString() });
const A = await computer('wjohnson@grayco-cs.com', { build });
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(6000);
await A.ev(() => window._setView('leads')); await sleep(4000);
await waitFor(A, () => !!document.querySelector('[data-gclu-cnt="nc"] b'), null, 15000);
const box = await A.ev(() => { const g = k => { const e = document.querySelector('[data-gclu-cnt="' + k + '"] b'); return e ? +e.textContent : null; }; return { un: g('un'), d7: g('d7'), nc: g('nc'), title: (document.querySelector('[data-gclu-cnt="nc"]') || {}).title || '' }; });
ok('"Not contacted" box = 3 (website, LSA, commercial prime by manual entry)', box.nc === 3, box);
ok('the box says what counts (hover)', /sub under a GC/.test(box.title) && /Google LSA/.test(box.title), box.title);
ok('"Due in 7 days" still counts the two bids (unchanged)', box.d7 === 2, box);
await A.ev(() => document.querySelector('[data-gclu-cnt="nc"]').click()); await sleep(1200);
const rows = await A.ev(() => window._gcLeadsUI.rows());
ok('the box\'s filter shows exactly those 3', rows.length === 3 && COUNTS.every(id => rows.includes(id)), rows);
await A.ev(() => document.querySelector('[data-gclu-cnt="nc"]').click()); await sleep(600);
/* the Leads menu badge */
await A.ev(() => { try { window._gcLeadInbox && window._gcLeadInbox.refresh && window._gcLeadInbox.refresh(); } catch (e) {} });
const na = await waitFor(A, () => { const v = window._gcLeadsNeedAction && window._gcLeadsNeedAction(); return v && v.inbox >= 1 ? v : null; }, null, 15000) || await A.ev(() => window._gcLeadsNeedAction());
const nb = await A.ev(() => { const b = document.querySelector('.gcl-nb'); return b ? { n: +b.textContent, title: b.title } : null; });
ok('menu badge: the not-contacted part is the 3 (never the sub or the bids@ invitation)', na.nc === 3 && COUNTS.every(id => na.ids.includes(id)) && !NOT.some(id => na.ids.includes(id)), na);
ok('menu badge: of the Lead Inbox items not on the list, only the website lead counts (not the bids@ invitation)', na.inbox === 1, na);
ok('menu badge number = Needs assigning ∪ Not contacted + inbox (' + (nb && nb.n) + ')', nb && nb.n === na.n && na.n === 4, { nb, na });
/* ⏱ chips on the Board */
const slow0 = await A.ev(() => { const k = document.querySelector('[data-gcl-kpi="slow"] b, [data-gcl-kpi="slow"]'); return k ? k.textContent : null; });
await A.ev(() => { const b = document.querySelector('[data-gcl-v="board"]'); if (b) b.click(); }); await sleep(2000);
const chips = await A.ev(ids => { const o = {}; ids.forEach(id => { const c = document.querySelector('[data-gcl-id="' + id + '"], [data-id="' + id + '"]'); o[id] = c ? /⏱/.test(c.textContent) : null; }); return o; }, COUNTS.concat(NOT));
const chipFn = await A.ev(ids => { const o = {}; try { const L = window._crm.leads; ids.forEach(id => { o[id] = window._gcLeadNC.needs(L.find(l => l.id === id)); }); } catch (e) { o.err = String(e); } return o; }, COUNTS.concat(NOT));
ok('window._gcLeadNC.needs (the ⏱ / "> 4h" test): true for the 3, false for the two bids', COUNTS.every(id => chipFn[id] === true) && NOT.every(id => chipFn[id] === false), chipFn);
const drawn = Object.values(chips).some(v => v !== null);
console.log('      board ⏱ chips: ' + JSON.stringify(chips) + ' · "> 4h" KPI: ' + JSON.stringify(slow0));
ok('⏱ chip on the Board: on the 3, never on the two bids', !drawn || (COUNTS.every(id => chips[id] !== false) && NOT.every(id => !chips[id])), chips);
ok('"Not contacted > 4h" (when the KPI strip is drawn): 3', slow0 == null || /^\s*3\b/.test(slow0), slow0);
/* 🚨 Leads at risk on the page */
const risk = await A.ev(ids => ids.map(id => { const l = window._crm.leads.find(x => x.id === id); return !!window._gcLeadWatchCore.risk(l, Date.now()); }), COUNTS.concat(NOT));
ok('🚨 Leads at risk (page): the website and LSA leads; never the sub or the bids@ invitation', risk[0] && risk[1] && !risk[3] && !risk[4], risk);
/* the Office tab */
await A.ev(() => window._setView('officemanager')); await sleep(3000);
const ob = await waitFor(A, () => { const T = window._gcOfficeTab; if (!T || !T.pmBoard) return null; const ids = g => [].concat.apply([], T[g]().map(r => (r.g.nc || []).map(x => x.id))); return { pm: ids('pmBoard'), est: ids('estBoard') }; }, null, 15000);
ok('Office tab "PMs: … leads not contacted": the 3, never the two bids', ob && COUNTS.every(id => ob.pm.includes(id)) && !NOT.some(id => ob.pm.includes(id)), ob);
ok('Office tab estimators\' "Assigned leads not contacted": never the two bids', ob && !NOT.some(id => ob.est.includes(id)), ob);
ok('no dialogs', !A.dialogs.length, A.dialogs);
ok('no page errors', !A.errs.length, A.errs);
await A.close();
const n = R.filter(Boolean).length; console.log('NCFIX ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
