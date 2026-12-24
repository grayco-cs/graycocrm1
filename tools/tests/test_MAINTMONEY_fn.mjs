// test_MAINTMONEY_fn.mjs [root] — patch MAINTMONEY (24 Dec): 🛠 Maintenance showed every signed-in person every contract with its price, cost, commission
// and the ledger. Now by role, on the server: admins and the office everything · a PM (Insurance PM, senior too) the plans of his own jobs, never another
// person's commission · superintendent, Assistant PM, field, marketing, a role we do not know: only what the work on their jobs needs, no money anywhere in
// the answer · turned off in the people list or in gc_staff: 401 · a sub / customer: nothing. The real functions on a made-up database. Made-up people.
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), req = createRequire(path.join(ROOT, 'x.js')), FN = ROOT + '/netlify/functions/';
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 420))); };
Object.assign(process.env, { SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't', SUPABASE_URL: 'https://sb.test', PORTAL_MAIL_OFF: '1' }); for (const k of ['URL', 'OWNER_EMAILS', 'STAFF_EMAILS', 'LEAD_ADMINS', 'RESEND_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
const D = '@demo.example', T = { gc_kv: {}, gc_guard_kv: {} }, hits = {}; let tick = 0;
/* id, people-list role, gc_staff profile, gc_staff role, active in the people list, active in gc_staff */
const PPL = [['admin', 'Admin', '', 'admin'], ['office', 'Office', '', 'office'], ['pm', 'Project Manager', 'pm'], ['pm2', 'Project Manager'], ['ipm', 'Insurance', 'insurance'], ['sipm', 'Senior Insurance PM', 'insurance'], ['apm', 'Assistant Project Manager', 'apm'],
  ['super', 'Superintendent', 'super'], ['field', 'Crew Lead', 'field'], ['mkt', 'Marketing Manager', 'marketing'], ['odd', 'Greeter'], ['gone', 'Project Manager', 'pm', 'staff', false], ['gones', 'Project Manager', 'pm', 'staff', true, false], ['goneo', 'Office', '', 'office', false]];
const STAFF = PPL.map(([id, , p, sr, , a]) => ({ email: id + D, name: 'Demo ' + id, role: sr || 'staff', profile: p || '', active: a !== false })), USERS = PPL.map(([id, role, , , act]) => ({ id, name: 'Demo ' + id, email: id + D, role, active: act !== false }));
const J = (v, st = 200) => new Response(JSON.stringify(v), { status: st, headers: { 'content-type': 'application/json' } }), stamp = () => new Date(Date.now() + (++tick)).toISOString();
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const U = new URL(u), q = U.searchParams, m = o.method || 'GET';
  if (u.includes('/auth/v1/user')) { const t = String((o.headers || {}).Authorization || '').slice(7); return t ? J({ id: t, email: t + D }) : J({}, 401); }
  if (U.host !== 'sb.test') return J({ id: 'x' }); if (u.includes('/storage/v1/')) return J({ Key: 'x' });
  if (u.includes('/rpc/gc_guard_hit')) { const b = JSON.parse(o.body); hits[b.p_k] = (hits[b.p_k] || 0) + b.p_n; return J(1); }
  const tb = U.pathname.split('/').pop(); if (tb === 'gc_staff') { const e = q.get('email'); return J(e ? STAFF.filter(x => 'eq.' + x.email === e) : STAFF); }
  if (!T[tb]) return J([]);
  const R = T[tb], key = String(q.get('key') || ''), one = key.replace(/^eq\./, ''); if (m === 'GET') { const ks = /^in\./.test(key) ? key.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')) : key ? [one] : Object.keys(R); return J(ks.filter(k => R[k]).map(k => ({ key: k, value: R[k].value, updated_at: R[k].updated_at }))); }
  const b = JSON.parse(o.body || '{}'); if (m === 'POST') { for (const x of [].concat(b)) { if (R[x.key] && !q.get('on_conflict')) return J({}, 409); R[x.key] = { value: x.value, updated_at: x.updated_at || stamp() }; } return J([].concat(b), 201); }
  if (m === 'PATCH') { const r = R[one], at = q.get('updated_at'); if (!r || (at && at !== 'eq.' + r.updated_at)) return J([]); R[one] = { value: b.value, updated_at: b.updated_at || stamp() }; return J([R[one]]); } return J([]);
};
const put = (k, v) => { T.gc_kv[k] = { value: v, updated_at: stamp() }; }, get = k => { const v = T.gc_kv[k] && T.gc_kv[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };
const job = (id, pm, x) => Object.assign({ id, name: 'Demo job ' + id, client: 'Home ' + id, pm, address: id + ' Demo St, Memphis, TN 38103', type: 'Commercial', clientEmail: id.toLowerCase() + '@owner.example', clientPhone: '9015550100', status: 'active' }, x);
const plan = (id, pid, price, x) => Object.assign({ id, pid, planId: 'c_roof', planName: 'Roof care ' + pid, status: 'signed', market: 'commercial', freq: 'twice', visitsPerYear: 2, tier: 'gold', price, cost: price - 1000, subCost: price - 900, includes: 'Two visits. Price: [' + price + ']', signedAt: '2026-10-01T12:00:00Z',
  invoices: [{ year: '1.1', status: 'paid', amount: price / 2, paidAt: '2026-10-05' }, { year: '1.2', status: 'sent', amount: price / 2 }], repairs: [{ id: 'r', desc: 'Boot', price: price - 7, net: price - 8 }], visits: [{ at: '2026-11-01T12:00:00Z', by: 'Demo', note: 'Fixed for $' + (price - 9) }],
  history: [{ at: '2026-10-01', by: 'x', what: 'Quoted $' + price + ' / year' }], handyman: { days: 1, dayPrice: price - 11, total: price - 12, tasks: ['Caulk'], other: [] }, addOns: [{ id: 'infrared', name: 'Infrared', price: price - 13, note: 'scan' }] }, x);
function world(){
  Object.keys(T.gc_kv).forEach(k => delete T.gc_kv[k]);
  put('users', USERS); put('gc_automation_pause', { on: false });
  put('projects', [job('J1', 'Demo pm', { apm: 'Demo apm', superintendent: 'Demo super', tech: 'Demo field' }), job('J2', 'Demo pm2', { pmEmail: 'pm' + D }), job('J3', 'Demo ipm'), job('J4', 'Demo sipm'), job('J5', '')]);
  put('gc_maint', JSON.stringify([plan('c1', 'J1', 4100, { soldBy: 'pm' + D }), plan('c1b', 'J1', 5200, { soldBy: 'pm2' + D, planId: 'c_wash' }), plan('c1q', 'J1', 3300, { status: 'quoted', planId: 'c_gutter' }), plan('c2', 'J2', 6300, { soldBy: 'pm2' + D }), plan('c3', 'J3', 7400, { soldBy: 'ipm' + D }), plan('c4', 'J4', 8500, { soldBy: 'sipm' + D }), plan('c5', 'J5', 9600)]));
  put('gc_maint_visits', JSON.stringify(['1', '2', '3', '4', '5'].map(i => ({ id: 'v' + i, contractId: 'c' + i, pid: 'J' + i, planName: 'Roof care J' + i, property: 'J' + i + ' Demo St', customer: 'Home J' + i, date: '2027-03-0' + i, status: 'planned', soldBy: 'pm2' + D, pm: 'x' }))));
  put('gc_maint_props', JSON.stringify(Object.fromEntries(['J1', 'J2', 'J3'].map(p => [p, { emready: { building: 'Flat roof ' + p, contacts: [{ name: 'Site contact ' + p, phone: '9015550111' }], shutoffs: [{ what: 'Water', location: 'Basement ' + p }] }, pcr: [{ year: 2026, systems: [{ name: 'Roof', budget: [77123, 0, 0, 0, 0] }] }] }]))));
  put('gc_maint_portfolios', JSON.stringify([{ id: 'pfA', name: 'Demo Portfolio', pids: ['J1', 'J2'], email: 'pf@owner.example', combined: true }, { id: 'pfB', name: 'Other Portfolio', pids: ['J2'] }]));
  put('gc_maint_prospects', JSON.stringify([{ id: 'p1', company: 'Mine Co', assigned: 'Demo pm', email: 'mine@owner.example', stage: 'Prospect' }, { id: 'p2', company: 'Theirs Co', assigned: 'Demo pm2', email: 'theirs@owner.example', phone: '901-555-0122', stage: 'Prospect' }]));
  put('gc_portal_heard', JSON.stringify([{ id: 'h1', pid: 'J1', answer: 'A friend', who: 'Friend One' }, { id: 'h2', pid: 'J2', answer: 'A friend', who: 'Friend Two' }]));
}
const h = req(FN + 'portal-plus.js').handler;
const call = async (who, body) => { try { const c = req(FN + 'portal.js'); if (c._core && c._core.crmData) await c._core.crmData(true); } catch (e) {}
  const r = await h({ httpMethod: 'POST', headers: { ...(who ? { authorization: 'Bearer ' + who } : {}), origin: 'https://crm.grayco-cs.com', 'x-nf-client-connection-ip': '10.0.' + (n % 200) + '.' + (tick % 250) }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, j }; };
const ids = r => (r.j.contracts || []).map(c => c.id).sort().join();
/* no money anywhere: no money field with a value, no $ amount, none of the made-up amounts */
const KEYS = /^(price|cost|subcost|costest|net|amount|total|dayprice|discount|refcredit|yearly|yearlydiscount|monthly|repairmargin|budget|profit|revenue|overhead|payment|costshare|soldby|seller|commission|ledger|invoices|repairs|history|unitprices|products)$/i;
function money(v, at){ const out = []; (function w(x, p){ if (x && typeof x === 'object') { for (const k of Object.keys(x)) { const y = x[k]; if (KEYS.test(k) && !(y == null || y === '' || (typeof y === 'object' && !Object.keys(y).length))) out.push(p + '.' + k); w(y, p + '.' + k); } } else if (/\$\s?\d/.test(String(x)) || /\b(4[01]\d\d|5[12]\d\d|6[23]\d\d|7[34]\d\d|8[45]\d\d|9[56]\d\d|77123)\b/.test(String(x).replace(/901-?555-?\d{4}/g, ''))) out.push(p + '=' + x); })(v, at || ''); return out; }

world(); let r = await call('admin', { action: 'tab' });
console.log('1. what each role gets (tab and list)');
for (const w of ['admin', 'office']) for (const a of ['tab', 'list']) { r = await call(w, { action: a }); ok(w + ', ' + a + ': every contract with its price and cost', r.st === 200 && ids(r) === 'c1,c1b,c1q,c2,c3,c4,c5' && r.j.contracts.every(c => c.price && c.cost), ids(r)); }
r = await call('admin', { action: 'tab' }); ok('admin: the ledger, every commission, all prospects, portfolios, visits, properties', r.j.ledger.length === 7 && Object.keys(r.j.commission).length === 7 && r.j.prospects.length === 2 && r.j.portfolios.length === 2 && r.j.visits.length === 5 && Object.keys(r.j.props).length === 3, [r.j.ledger.length]);
for (const [w, own, pids] of [['pm', 'c1,c1b,c1q', 'J1'], ['pm2', 'c2', 'J2'], ['ipm', 'c3', 'J3'], ['sipm', 'c4', 'J4']]) {
  r = await call(w, { action: 'list' }); ok(w + ', list: only the plans of his own jobs, with their price', r.st === 200 && ids(r) === own && r.j.contracts.every(c => c.price > 0), [r.st, ids(r)]);
  ok(w + ', list: the price list to quote from', (r.j.settings.plans || []).length > 5); ok(w + ', list: "how did you hear" only of his own jobs', (r.j.heard || []).every(x => x.pid === pids), r.j.heard);
  r = await call(w, { action: 'tab' }); const t = r.j, P = x => [...new Set((x || []).map(y => String(y.pid)))].join();
  ok(w + ', tab: only the plans of his own jobs', r.st === 200 && ids(r) === own, [r.st, ids(r)]);
  ok(w + ', tab: visits, properties, priority, area only of his own jobs', P(t.visits) === pids && Object.keys(t.props).every(k => k === pids) && P(t.priority) === pids && Object.keys(t.area).join() === pids, [P(t.visits), Object.keys(t.props), P(t.priority), Object.keys(t.area)]);
  const oth = (t.ledger || []).filter(x => x.seller && x.seller !== w + D); ok(w + ', tab: no ledger line of another seller', (t.ledger || []).length > 0 && !oth.length, oth);
}
r = await call('pm', { action: 'tab' }); { const t = r.j, c = id => (t.contracts || []).find(x => x.id === id) || {};
  ok('a plan somebody else sold on his job: no commission, and no cost it could be worked out from', !!t.commission.c1 && !t.commission.c1b && c('c1').cost > 0 && c('c1b').price === 5200 && c('c1b').cost === undefined && c('c1b').subCost === undefined, [t.commission, c('c1b').cost]);
  ok('portfolios: only those with a job of his, and only his properties in them', t.portfolios.map(x => x.id).join() === 'pfA' && t.portfolios[0].pids.join() === 'J1', t.portfolios);
  ok('prospects: his own', t.prospects.map(x => x.id).join() === 'p1', t.prospects.map(x => x.id)); }
for (const w of ['super', 'apm', 'field']) for (const a of ['tab', 'list']) { r = await call(w, { action: a });
  ok(w + ', ' + a + ': only the signed plans of his job', r.st === 200 && ids(r) === 'c1,c1b', [r.st, ids(r)]); ok(w + ', ' + a + ': no money anywhere in the answer', r.st === 200 && !money(r.j).length, money(r.j).slice(0, 8));
  if (a === 'tab') ok(w + ', tab: the visit date, the shutoffs and the contacts are there', (r.j.visits || []).map(v => v.date).join() === '2027-03-01' && /Basement J1/.test(JSON.stringify(r.j.props.J1 || '')) && /9015550111/.test(JSON.stringify(r.j.props.J1 || '')) && !r.j.props.J2, r.j.props); }
for (const w of ['mkt', 'odd']) for (const a of ['tab', 'list', 'plans']) { r = await call(w, { action: a }); ok(w + ', ' + a + ': no contract, no money', !(r.j.contracts || []).length && !money(r.j).length && !(r.j.prospects || []).length, [r.st, money(r.j).slice(0, 6)]); }
r = await call('super', { action: 'plans' }); ok('super, plans: the names, no price', r.st === 200 && r.j.settings.plans.length > 5 && !money(r.j).length, money(r.j).slice(0, 6));
for (const w of ['gone', 'gones', 'goneo']) for (const b of [{ action: 'tab' }, { action: 'list' }, { action: 'plans' }, { action: 'visit-set', contractId: 'c1', date: '2027-04-01' }]) { r = await call(w, b); ok(w + ', ' + b.action + ': turned off = 401, nothing in it', r.st === 401 && !r.j.contracts && !r.j.settings, [r.st, Object.keys(r.j)]); }
r = await call('somesub', { action: 'tab' }); ok('a sub / customer sign-in: refused as today', r.st === 403 && !r.j.contracts, r.st); r = await call('', { action: 'tab' }); ok('no sign-in: 401', r.st === 401);

console.log('2. the other actions');
const A = { quote: { action: 'quote', planId: 'c_hvac', price: 900 }, 'quote-many': { action: 'quote-many', items: [{ planId: 'c_hvac', price: 900 }] }, cancel: { action: 'update', cancel: true }, next: { action: 'update', nextVisit: '2027-05-05' }, 'visit-set': { action: 'visit-set', date: '2027-04-04' }, 'visit-post': { action: 'visit-post', text: 'Cleared the drains.' },
  emready: { action: 'emready', info: { building: 'New words' } }, pcr: { action: 'pcr', systems: [{ name: 'Roof', y1: 100 }] }, letter: { action: 'letter', kind: 'cert_sale', fields: { inspectedOn: '2026-11-01' } }, repair: { action: 'visit-post', text: 'Found one.', repairs: [{ desc: 'Boot', price: 300 }] } };
const act = async (w, a, i) => { world(); const before = JSON.stringify([get('gc_maint'), get('gc_maint_visits'), get('gc_maint_props')]); const q = await call(w, Object.assign({ pid: 'J' + i, contractId: /quote/.test(a) ? undefined : 'c' + i }, A[a])); return Object.assign(q, { same: before === JSON.stringify([get('gc_maint'), get('gc_maint_visits'), get('gc_maint_props')]) }); };
for (const a of Object.keys(A)) {
  r = await act('office', a, 2); ok('office, ' + a + ': works on every job', r.st === 200, [r.st, r.j.error]);
  r = await act('pm', a, 1); ok('PM, ' + a + ': works on his own job', r.st === 200, [r.st, r.j.error]);
  r = await act('pm', a, 2); ok('PM, ' + a + ': refused on another PM\'s job, nothing changed', r.st === 403 && r.same, [r.st, r.same]);
}
r = await act('ipm', 'quote', 3); ok('Insurance PM: quotes on his own job', r.st === 200, [r.st, r.j.error]); r = await act('ipm', 'quote', 2); ok('Insurance PM: not on another PM\'s job', r.st === 403 && r.same, r.st);
for (const w of ['super', 'apm', 'field']) {
  for (const a of ['quote', 'quote-many', 'cancel', 'pcr', 'repair']) { r = await act(w, a, 1); ok(w + ', ' + a + ': refused (money or the contract)', r.st === 403 && r.same, [r.st, r.same]); }
  for (const a of ['visit-post', 'visit-set', 'next', 'emready']) { r = await act(w, a, 1); ok(w + ', ' + a + ': the work on his job goes on, no money in the answer', r.st === 200 && !money(r.j).length, [r.st, r.j.error, money(r.j).slice(0, 5)]); r = await act(w, a, 2); ok(w + ', ' + a + ': not on another job', r.st === 403 && r.same, [r.st, r.same]); }
  for (const b of [{ action: 'prospect-save', prospect: { company: 'X' } }, { action: 'outreach', prospectId: 'p1' }, { action: 'portfolio-save', portfolio: { name: 'X' } }, { action: 'pamphlet-mail', audience: 'commercial', to: 'x@owner.example' }]) { world(); r = await call(w, b); ok(w + ', ' + b.action + ': refused', r.st === 403, r.st); }
}
for (const w of ['pm', 'super', 'apm', 'field', 'mkt', 'odd']) for (const b of [{ action: 'contract-set', contractId: 'c1', cost: 1 }, { action: 'invoice-paid', contractId: 'c1', year: '1.2' }, { action: 'plan-prices', prices: { c_roof: 1 } }, { action: 'settings-set', set: { repairMargin: 1 } }, { action: 'tier', pid: 'J1', tier: 'gold' }, { action: 'plans', set: { plans: [{ name: 'X' }] } }]) { world(); r = await call(w, b); ok(w + ', ' + b.action + (b.set ? ' (save)' : '') + ': the office only, as today', r.st === 403, r.st); }
world(); r = await act('pm', 'visit-post', 1); ok('PM: his answer after a visit has his plan with its price', r.j.contract && r.j.contract.price === 4100);
world(); r = await call('pm', { action: 'prospect-save', prospect: { id: 'p2', company: 'Taken' } }); ok('PM: another PM\'s prospect cannot be changed', r.st === 403 && get('gc_maint_prospects')[1].company === 'Theirs Co', r.st);
r = await call('pm', { action: 'outreach', prospectId: 'p2' }); ok('PM: … nor written to', r.st === 403, r.st); r = await call('pm', { action: 'outreach', prospectId: 'p1' }); ok('PM: his own prospect gets the draft', r.st === 200, r.j.error);
r = await call('pm', { action: 'prospect-save', prospect: { company: 'Again', phone: '(901) 555-0122' } }); ok('PM: somebody already on the list with another person is not added twice', r.st === 409 && !/pm2|Theirs/.test(JSON.stringify(r.j)), [r.st, r.j]);
r = await call('pm', { action: 'prospect-save', prospect: { company: 'Fresh Co' } }); ok('PM: adds a prospect and sees it', r.st === 200 && (await call('pm', { action: 'tab' })).j.prospects.some(x => x.company === 'Fresh Co'), r.j.error);
const V = id => (get('gc_maint_visits').find(v => v.id === id) || {}), Q = () => JSON.stringify(get('gc_approval_queue') || []);
for (const w of ['pm', 'ipm', 'super', 'apm', 'field', 'admin']) { const c = w === 'ipm' ? 'c3' : 'c1', own = w === 'ipm' ? 'v3' : 'v1'; for (const vid of ['v2', 'nope']) {
  world(); const b = JSON.stringify([get('gc_maint'), get('gc_maint_visits')]); r = await call(w, { action: 'visit-set', contractId: c, visitId: vid, date: '2027-04-04' }); ok(w + ', visit-set: his plan with visit "' + vid + '" of another plan or none = 404, nothing moved or added', r.st === 404 && b === JSON.stringify([get('gc_maint'), get('gc_maint_visits')]), [r.st, r.j]); }
  world(); r = await call(w, { action: 'visit-set', contractId: c, visitId: own, date: '2027-04-04' }); ok(w + ', visit-set: the plan\'s own visit moves', r.st === 200 && V(own).date === '2027-04-04', [r.st, V(own)]);
  world(); { const b = JSON.stringify([get('gc_maint'), get('gc_maint_visits')]), q = Q(); r = await call(w, { action: 'visit-post', contractId: c, visitId: 'v2', text: 'Cleared the drains.' }); ok(w + ', visit-post: a visit of another plan is not marked done, no update is made', r.st === 404 && b === JSON.stringify([get('gc_maint'), get('gc_maint_visits')]) && q === Q(), [r.st, r.j]); }
  world(); r = await call(w, { action: 'visit-post', contractId: c, visitId: own, text: 'Cleared the drains.' }); ok(w + ', visit-post: the plan\'s own visit is done', r.st === 200 && V(own).status === 'done' && V('v2').status === 'planned', [r.st, V(own)]); }
for (const [w, pf, st] of [['pm', 'pfB', 403], ['pm', 'nope', 403], ['pm', 'pfA', 200], ['office', 'pfB', 200]]) { world(); r = await call(w, { action: 'quote-many', pid: 'J1', portfolioId: pf, items: [{ planId: 'c_hvac', price: 900 }] }); ok(w + ', a quote in portfolio ' + pf + ' = ' + st, r.st === st, [r.st, r.j]); }
world(); r = await call('pm', { action: 'portfolio-save', portfolio: { id: 'pfA', name: 'Renamed', email: 'me@owner.example', combined: false, pids: ['J1'] } }); { const p = get('gc_maint_portfolios')[0]; ok('PM saves a shared portfolio: the other PM\'s property, name, e-mail and invoice setting stay', r.st === 200 && p.pids.slice().sort().join() === 'J1,J2' && p.name === 'Demo Portfolio' && p.combined === true && p.email === 'pf@owner.example' && r.j.portfolio.pids.join() === 'J1', [r.st, p]); }
r = await call('pm', { action: 'portfolio-save', portfolio: { name: 'New one', pids: ['J1', 'J2'] } }); { const L = get('gc_maint'), p = get('gc_maint_portfolios').slice(-1)[0]; ok('PM makes a portfolio: only his own jobs go in', r.st === 200 && p.pids.join() === 'J1' && !L.find(c => c.id === 'c2').portfolioId && L.find(c => c.id === 'c1').portfolioId === p.id, [r.st, p.pids]); }
r = await call('pm', { action: 'portfolio-save', portfolio: { id: 'pfB', name: 'Mine now', pids: ['J1'] } }); ok('PM: a portfolio without a job of his is not his to change', r.st === 403, r.st);
console.log('3. the daily job reads the same store');
world(); { const X = req(FN + 'portal-plus.js')._x9, a = await X.readAll(); ok('maint-scheduled.js still reads every contract', a.list.length === 7); }
console.log((bad ? 'FAILED ' : 'ALL PASS ') + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
