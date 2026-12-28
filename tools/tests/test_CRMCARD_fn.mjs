// test_CRMCARD_fn.mjs <build-dir> — patch CRMCARD: what a card on ✅ Approvals says it will do. A schedule-of-values draft and a deposit draft without an amount do not
// "send this e-mail to Hannah"; a real e-mail still says so. Runs the page's own functions. Made-up people only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const h = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), a = h.indexOf("function firstLine(html){\n  var t = s(String(html || '').replace(/<style"), z = h.indexOf('/* duplicates already waiting: same job', a), W = {};
vm.runInNewContext("function s(v){ return v == null ? '' : String(v).trim(); } function proj(){ return { client: 'Hannah Homeowner' }; }" + h.slice(a, z), { W, window: W });
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); }, say = (x, l) => W._gcApprSay(x, l !== false);
const sov = { kind: 'gcp_sov', channel: 'crm', to: '', pid: 'J1', subject: 'Schedule of values draft — Hannah Homeowner', html: '<p>Schedule of values — draft</p>', meta: { gcdocs: { step: 'sov' } } };
ok('schedule of values: saved in the CRM, nothing sent', /saves it in the CRM\. Nothing is sent to the customer/.test(say(sov)) && !/e-mail/.test(say(sov)), say(sov));
const dep = amt => ({ kind: 'draw_draft', channel: 'crm', to: '', pid: 'J1', subject: 'Deposit invoice draft', html: '<p>x</p>', meta: { amount: amt, apply: { op: 'create_invoice', data: { invoice: { amt } } } } });
ok('deposit without an amount: a draft, type the amount, press Send', /makes the draft invoice/.test(say(dep(null))) && !/e-mail/.test(say(dep(null))), say(dep(null))); ok('deposit of $100: made AND sent — it says so', /makes the invoice and sends it to the customer/.test(say(dep(100))), say(dep(100)));
const mail = { kind: 'welcome', channel: 'email', to: 'hannah@example.test', pid: 'J1', subject: 'Welcome to GrayCo', html: '<p>Thank you</p>', meta: {} }; ok('a real e-mail still names who gets it', /sends this e-mail to Hannah Homeowner \(hannah@example\.test\)/.test(say(mail)), say(mail));
ok('duplicates keep their own words', /Merge/.test(say({ kind: 'dup_review', channel: 'crm' })), say({ kind: 'dup_review', channel: 'crm' })); ok('a PM who passes it on reads that', /passes it to Owner 1 or Owner 2; when they approve, it saves it in the CRM/.test(say(sov, false)), say(sov, false));
ok('subs who get invited are not called "nothing is sent"', !/Nothing is sent/.test(say({ kind: 'sub_autoinvite', channel: 'crm', to: '', subject: 'x', html: 'x' })));
console.log('\nCRMCARD: ' + (n - bad) + ' of ' + n + ' work'); process.exit(bad ? 1 : 0);
