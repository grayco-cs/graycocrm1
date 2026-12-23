/* Owner 12/23 (recording): "I clicked the lead from the Grayco text and it went through all this to open up lead directly. I want it to
   open up directly from the text". Does what they did: signed in on a phone, tap the text's link (a fresh page) and write down every
   screen that shows until the lead is there.   GC_HARNESS=<harness_demo.mjs> node tools/tests/test_LEADLINK.mjs [pm|admin] [build] */
const H = await import(process.env.GC_HARNESS), who = process.argv[2] || 'pm';
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
const at = new Date().toISOString();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', Array.from({ length: 120 }, (_, i) => ({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo C' + i, clientPhone: '901555' + (1000 + i), address: i + ' Demo St, Memphis, TN', type: 'Residential', pm: 'Demo PM', status: 'active', autoPO: 'S' + (200 + i), createdAt: '2026-10-01T10:00:00Z', addrSameAt: at, billingSame: true })));
const LEAD = { id: 'L7', name: 'Demo Caller', phone: '9015550177', address: '77 Lead Rd, Bartlett, TN', source: 'Phone call', stage: 'New Lead', status: 'new', pm: 'Demo PM', notes: 'Roof leaks over the kitchen.', createdAt: at };
H.cset('leads', Array.from({ length: 60 }, (_, i) => ({ id: 'LX' + i, name: 'Demo Lead ' + i, address: i + ' Lead Rd', stage: 'New Lead', status: 'new', pm: 'Demo PM', createdAt: '2026-12-01T10:00:00Z' })).concat([LEAD]));
let bad = 0, asked = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (x === undefined ? '' : ' — ' + x)); if (!c) bad++; };
H.onFn('lead-mail', r => { if (r.query && (r.query.peek || (r.query.get && r.query.get('peek')))) { asked++; return { ok: true, lead: { id: 'L7', name: LEAD.name, phone: LEAD.phone, address: LEAD.address, pm: LEAD.pm, source: LEAD.source, said: LEAD.notes } }; } return { ok: true, entries: [] }; });
const c = await H.computer('ll-' + who, { build: process.argv[3] || '.', phone: true, mobile: true, init: `(function(){ if (!/lead=/.test(location.hash)) return; var L = window.__seen = [], last = '', t0 = Date.now(); (function f(){ try { var D = document, v = function(x){ return !!(x && x.getClientRects().length); }, top = D.elementFromPoint(innerWidth / 2, innerHeight / 2), inn = function(q){ return top && top.closest && top.closest(q); };
  var n = inn('#gc-ll') ? (/Demo Caller/.test(D.getElementById('gc-ll').textContent) ? 'lead on top' : 'opening') : inn('#gc-fb-splash') ? 'logo' : inn('#gcl-drawer') ? 'LEAD' : v(D.getElementById('gcl-drawer')) ? 'lead covered' : inn('#gc-leads-hub') ? 'leads list' : top && top !== D.documentElement && top !== D.body ? 'other: ' + (inn('[id]') || top).id : 'white';
  if (n !== last) { last = n; L.push([Date.now() - t0, n]); } } catch (e) {} (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout)(f, 60); })(); })();` });
await H.signIn(c, who === 'pm' ? PM : AD, 12000); await H.waitFor(c, () => (window._crm && window._crm.leads || []).length > 50 ? 1 : 0, null, 40000); await H.sleep(2500);
const url = c.page().url().split('#')[0];
await c.page().goto('about:blank'); await c.page().goto(url + '#leads&lead=L7', { waitUntil: 'commit' });
await H.waitFor(c, () => (window.__seen || []).some(x => x[1] === 'LEAD') ? 1 : 0, null, 45000); await H.sleep(300);
if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/leadlink_' + who + '.png' }).catch(() => {});
await H.sleep(3500); const seen = await c.ev(() => window.__seen), names = seen.map(x => x[1]); console.log('  screens:', seen.map(x => x[0] + ' ms ' + x[1]).join(' → '));
ok('the lead is open', names.includes('LEAD'));
ok('no home screen, no list, nothing else on the way', !names.slice(0, names.indexOf('LEAD')).some(n => /^other|leads list/.test(n)), names.join(' → '));
ok('who it is shows before the whole page is ready', names.includes('lead on top'));
ok('it stays on the lead', names[names.length - 1] === 'LEAD', names[names.length - 1]);
ok('the server is asked once', asked === 1, asked);
/* a lead that is not in the CRM / not his: the app opens, never stuck */
if (process.env.GONE) { await c.page().goto('about:blank'); await c.page().goto(url, { waitUntil: 'commit' }); }
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
