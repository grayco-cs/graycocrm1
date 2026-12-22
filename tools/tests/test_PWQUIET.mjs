// test_PWQUIET — owner 12/21 (phone screenshot of the 7 AM digest): "1 sub got an error from the bid site (keep) — 500" and
// "a page error on the portal for 2 people: Script error." / "Uncaught Error: Error invoking postMessage: Java object is…".
// (keep) is the background "stay signed in" backup (staykeep) — the sub sees nothing when it fails, and it works on the next try.
// The two page errors come from phone in-app browsers / other sites' scripts, not our code. All three stay in the list
// (⚙ Admin → portal problems) but must never send the owner an alert.
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const repo = path.resolve(process.argv[2] || '.');   /* a relative path would be looked up next to this file */
const PW = require(repo + '/netlify/functions/portalwatch.js')._test;
let pass = 0, fail = 0;
function ok(c, n){ if (c) { pass++; } else { fail++; console.log('FAIL', n); } }
const base = { app: 'bids', dev: 'dev123456', build: 'b', path: '/', job: '', on: true };
ok(typeof PW.quiet === 'function', 'quiet() exists');
const q = PW.quiet || (() => false);
ok(q(Object.assign({}, base, { kind: 'call', where: 'staykeep:keep', status: 500, msg: 'HTTP 500' })) === true, 'bid site staykeep keep 500 is quiet');
ok(q(Object.assign({}, base, { kind: 'call', where: 'staykeep:restore', status: 503, msg: 'x' })) === true, 'staykeep restore is quiet');
ok(q(Object.assign({}, base, { app: 'portal', kind: 'js', where: 'page', status: 0, msg: 'Script error.' })) === true, 'Script error. is quiet');
ok(q(Object.assign({}, base, { app: 'portal', kind: 'js', where: 'page', status: 0, msg: 'Uncaught Error: Error invoking postMessage: Java object is gone' })) === true, 'Android in-app bridge error is quiet');
// real problems still alert
ok(q(Object.assign({}, base, { kind: 'call', where: 'subportal:save-bid', status: 500, msg: 'HTTP 500' })) === false, 'a bid save 500 still alerts');
ok(q(Object.assign({}, base, { app: 'portal', kind: 'js', where: 'page', status: 0, msg: 'TypeError: x is undefined' })) === false, 'a real page error still alerts');
ok(q(Object.assign({}, base, { kind: 'boot', where: 'page', status: 0, msg: 'blank' })) === false, 'blank page still alerts');
console.log('PWQUIET', pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
