/* patch LSASEND2: the names on a Google lead without a browser (tools/lsasend_ui.js in a made-up page). Counts next to the names are right after a
   send, all leads are gone through once a second at most (not once per name and row), an estimator is not offered, no "he / his" after a tap,
   no answer from the server says "Not sent yet, tap again", a double tap sends once. Made-up people.   node tools/tests/test_LSASEND2_ui.mjs [build] */
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const ROOT = path.resolve(process.argv[2] || '.'), html = fs.readFileSync(ROOT + '/index.html', 'utf8'), ui = fs.readFileSync(ROOT + '/tools/lsasend_ui.js', 'utf8').trimEnd();
let bad = 0, n = 0; const ok = (t, c, x) => { n++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); if (!c) bad++; };
ok('the page carries tools/lsasend_ui.js word for word', html.includes('<script id="gc-patch-lsasendnoph">\n' + ui + '\n</script>'));
ok('✕ Clear on Leads at risk takes the 24-hour card along', /function lrClear[\s\S]{0,1400}_gcLsaSend\.gone24\(l\.id\)/.test(html));
const node = () => ({ style: {}, setAttribute(){}, getAttribute(){ return null; }, remove(){}, appendChild(){}, getClientRects(){ return []; }, isConnected: false, innerHTML: '' });
let now = Date.parse('2026-12-28T20:00:00Z'), reads = 0; class D8 extends Date { constructor(...a){ super(...(a.length ? a : [now])); } static now(){ return now; } }
const PEOPLE = [['Pat Sample', 'pat@example.test', 'pm'], ['Pia Sample', 'pia@example.test', 'pm'], ['Eli Sample', 'eli@example.test', 'estimator'], ['Ann Sample', 'ann@example.test', 'owner']].map(p => ({ name: p[0], email: p[1], role: p[2] }));
const lead = (id, o) => { const l = Object.assign({ id: 'LEADIN-' + id, inboxId: 'LI-' + id, source: 'Google LSA', stage: 'New Lead', lsaCheck: 'pending', leadExtra: {} }, o); let pm = l.pm; Object.defineProperty(l, 'pm', { enumerable: true, configurable: true, get(){ reads++; return pm; }, set(v){ pm = v; } }); return l; };
const leads = [lead('A1')].concat(Array.from({ length: 400 }, (_, i) => lead('X' + i, i < 3 ? { pm: 'Pat Sample', pmEmail: 'pat@example.test' } : i < 4 ? { pm: 'Pia Sample' } : i < 6 ? { pm: 'Pat Sample', stage: 'Lost' } : {})));
let answer = { ok: false, net: true }, sends = 0;
const W = { _crm: { leads, users: [] }, addEventListener(){}, dispatchEvent(){}, setTimeout: () => 0, innerWidth: 390, innerHeight: 800, fetch: async () => ({ json: async () => ({ ok: false }) }), _gcSendPm: { canSend: () => true, people: async () => PEOPLE, send: async () => { sends++; return answer; } } };
W.window = W; W.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: node, body: node(), addEventListener(){} };
const cx = Object.assign(vm.createContext(Object.assign(W, { Date: D8, Event: class {}, CustomEvent: class {}, console, URL })), {}); vm.runInContext(ui, cx); const G = W._gcLsaSend, A = leads[0];
G.strip(A); await new Promise(r => setImmediate(r)); now += 1500; const txt = h => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'), h1 = txt(G.strip(A));
ok('the names with their open leads: Pat 3, Pia 1, Ann 0', /Pat\|3 open leads/.test(h1) && /Pia\|1 open lead\|/.test(h1) && /Ann\|0 open leads/.test(h1), h1); ok('no estimator', !/Eli/.test(h1)); ok('a PM with fewer leads comes first, the owners last', h1.indexOf('Pia') < h1.indexOf('Pat') && h1.indexOf('Pat') < h1.indexOf('Ann'), h1);
now += 1500; G.strip(A); const one = reads; reads = 0; for (let i = 0; i < 30; i++) G.strip(leads[7 + i]); ok('30 rows at risk in the same second: the leads are gone through once at most', reads < 401 * 4 + 30 * 6, { reads });
reads = 0; let r = await G.go('LEADIN-A1', 'pat@example.test'); ok('no answer: "Not sent yet, tap again", the names stay', /Not sent yet, tap again/.test(G.strip(A)) && /Pat/.test(G.strip(A)) && !/Sending/.test(G.strip(A)), txt(G.strip(A)));
sends = 0; answer = { sent: true, j: { ok: true, sid: 'S1', to: 'Pat Sample', sms: 'already' } }; await Promise.all([G.go('LEADIN-A1', 'pat@example.test'), G.go('LEADIN-A1', 'pat@example.test')]); ok('a double tap sends once', sends === 1, sends);
const h2 = txt(G.strip(A)); ok('"Sent to Pat Sample · texted about it before" with ↩ Undo', /Sent to \|Pat Sample\| · texted about it before/.test(h2) && /Undo/.test(h2), h2); ok('no "he / his"', !/\b(he|his|him)\b/i.test(h2));
leads[7].pm = 'Pia Sample'; now += 1500; ok('the count follows', /Pia\|2 open leads/.test(txt(G.strip(leads[8]))), txt(G.strip(leads[8])));
console.log((bad ? 'FAILED ' : 'ALL PASSED ') + (n - bad) + ' ok, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
