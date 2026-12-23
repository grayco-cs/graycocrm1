// test_WATCHONE_fn.mjs: owner 12/23 (screenshot of "[GrayCo app watch] 1 problems — POST appr-away state 2×", sent to both owners):
// the watch e-mail goes to Owner 1 only, and a phone that lost its signal for a moment is not mailed; a real failure still is.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); };
process.env.RESEND_API_KEY = 'x'; process.env.SUPABASE_SERVICE_KEY = 'k';
const RT = require(R + '/netlify/functions/_lib/route.js'), asked = []; RT.routeNow = async k => { asked.push(k); return { to: ['one@grayco-cs.com'] }; };
const T = require(R + '/netlify/functions/crm-errwatch-scheduled.js')._test, CW = require(R + '/netlify/functions/_lib/crmwatch.js');
const g = (sig, o) => Object.assign({ sig, kind: 'call', view: 'field home', call: 'POST /.netlify/functions/appr-away state', status: 0, msg: '', btn: '', count: 2, firstAt: '2026-12-22T10:00:00Z', lastAt: '2026-12-23T13:52:00Z', roles: { pm: 1, admin: 1 } }, o);
let kv = {}, mails = [];
T.D.fetch = async (u, o) => { o = o || {}; const J = (st, b) => ({ ok: st < 300, status: st, json: async () => b });
  if (/resend/.test(u)) { mails.push(JSON.parse(o.body)); return J(200, {}); }
  if (o.method === 'POST') { const b = JSON.parse(o.body); kv[b.key] = b.value; return J(200, []); }
  const k = decodeURIComponent(u.split('key=eq.')[1] || ''); return J(200, kv[k] ? [{ value: kv[k] }] : []); };
kv[CW.DIG] = { groups: [g('9b7a93b2c1458ef6')] }; let r = await T.run({ force: true });
ok(!r.mailed && !mails.length, 'two calls with no answer (weak signal) → no e-mail', r);
kv[CW.DIG] = { groups: [g('9b7a93b2c1458ef6'), g('aaaa93b2c1458ef6', { status: 500, count: 1 })] }; r = await T.run({ force: true });
ok(r.mailed && mails.length === 1 && mails[0].to.join() === 'one@grayco-cs.com', 'a real failure (500) → one e-mail, to Owner 1 only', [r, mails.map(m => m.to)]);
ok(asked.length && asked.every(k => k === 'portal_problem'), 'the person comes from ⚙ Who gets alerts (Owner 1 by default), never a list of admins', asked);
kv[CW.DIG] = { groups: [g('9b7a93b2c1458ef6', { count: 14 })] }; r = await T.run({ force: true }); ok(r.mailed, 'the same lost call piling up (14) is mailed', r);
const real = RT.ALERTS || RT.LIST || null; ok(/portal_problem'.*def: 'owner1'/.test(require('fs').readFileSync(R + '/netlify/functions/_lib/route.js', 'utf8')), 'default = Owner 1');
console.log('WATCHONE ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
