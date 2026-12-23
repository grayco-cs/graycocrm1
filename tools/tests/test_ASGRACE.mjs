// test_ASGRACE.mjs <build-dir> — an admin and the office assign the SAME lead at the same moment (test_MULTIPM D4, 12/23).
// The first press wins; the second person is told "Already sent to …". On a commercial bid the person picked is the ESTIMATOR: the second
// person's page wrote the winner into the PM slot, so a bid showed a PM it does not have before it is won. On a customer lead it is the PM.
// The claim is answered by the real netlify/functions/_lib/leadqueue.js. Made-up data only.
import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const Q = require(path.join(BUILD, 'netlify/functions/_lib/leadqueue.js'));
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const AC = H.ACCOUNTS, mail = f => Object.keys(AC).find(e => f(AC[e])), ADMIN = mail(a => a.role === 'admin'), OFFICE = mail(a => a.role === 'office');
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const USERS = [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u5', name: 'Demo PM Four', email: 'pm4@example.test', role: 'Project Manager', active: true }, { id: 'u7', name: 'Demo PM Five', email: 'pm5@example.test', role: 'Project Manager', active: true }];
H.resetCloud(); H.cset('users', USERS); H.cset('customers', []);
H.cset('leads', [
  { id: 'BID1', name: 'Sample School Reroof', type: 'Commercial', leadType: 'Commercial', source: 'Bid invite', isBid: true, stage: 'New Lead', createdAt: ago(5), updatedAt: ago(5) },
  { id: 'HOME1', name: 'Pat Sample', type: 'Residential', leadType: 'Residential', source: 'Website', phone: '(901) 555-0113', address: '13 Sample Ct, Memphis, TN', stage: 'New Lead', createdAt: ago(5), updatedAt: ago(5) }]);
const KV = {}, WHO = {};
H.onFn('bid-inbox', async ({ query, body, method, A }) => {
  if (!(query.leadqueue && method === 'POST' && body && body.op === 'assign')) return { ok: true, items: [], jobs: [] };
  const o = WHO[A.name] === OFFICE;
  const r = await Q.assign({ kvCas: async (k, f) => { const n = f(KV[k] == null ? null : JSON.parse(JSON.stringify(KV[k]))); if (n !== undefined) KV[k] = n; return true; }, now: () => Date.now() }, body.id, { email: WHO[A.name], name: o ? 'Office Demo' : 'Demo Owner', admin: !o, office: o }, body.to, body.from);
  return r.ok ? r : { status: r.code || 400, body: r };
});
const comp = async (n, e) => { WHO[n] = e; const A = await H.computer(n, { build: BUILD, viewport: { width: 1440, height: 900 } }); await H.signIn(A, e, 60000); await H.waitFor(A, () => !!(window.GCLeadOriginUI && window._gcLeadsHub && (window._crm && window._crm.leads || []).length > 1), null, 60000); await H.sleep(2500); return A; };
const A = await comp('Adm', ADMIN), B = await comp('Off', OFFICE);
try {
  for (const [id, f, no] of [['BID1', 'estimator', 'pm'], ['HOME1', 'pm', 'estimator']]) {
    await Promise.all([A.ev(i => window.GCLeadOriginUI.assign(i, 'Demo PM Four'), id), B.ev(i => window.GCLeadOriginUI.assign(i, 'Demo PM Five'), id)]);
    let l = {}; for (let i = 0; i < 40; i++) { await H.sleep(1000); l = (H.cget('leads') || []).find(x => x.id === id) || {}; if ((l.trail || []).some(t => t.k === 'assign_refused') && l[f]) break; }
    await H.sleep(4000); l = (H.cget('leads') || []).find(x => x.id === id) || {};
    const win = (l.trail || []).filter(t => t.k === 'assign_refused').map(t => /already sent to (.*)$/.exec(t.text)[1])[0];
    ok(win && l[f] === win, id + ': the first person picked has it (' + f + ')', { win, pm: l.pm, est: l.estimator });
    ok(!l[no], id + ': the other slot stays empty', { win, pm: l.pm, est: l.estimator });
    const scr = await Promise.all([A, B].map(x => x.ev(i => { const l = window._crm.leads.find(q => q.id === i); return [l.pm || '', l.estimator || '']; }, id)));
    ok(scr.every(x => x[f === 'pm' ? 0 : 1] === win && !x[f === 'pm' ? 1 : 0]), id + ': both screens say the same', scr);
  }
  ok(!A.errs.length && !B.errs.length, 'no page errors', [A.errs, B.errs]);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
for (const x of [A, B]) { try { await x.close(); } catch (e) {} }
console.log('ASGRACE ' + R.filter(Boolean).length + '/' + R.length); process.exit(R.every(Boolean) ? 0 : 1);
