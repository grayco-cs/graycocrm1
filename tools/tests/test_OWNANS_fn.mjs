// test_OWNANS_fn.mjs <build-dir> — patch OWNANS (owner 12/9), the server's part. Made-up names and data only; nothing live.
//   1 portal passwords: the customer sign-in answers mustChange only for GrayCo's starting password (no own password saved);
//     a staff-set bid-site password is always flagged; a sign-up's own password never is
//   2 the "Your new GrayCo account is ready" e-mail: a warm welcome — bid site, find bids, W-9 / COI, trades + areas, send a bid,
//     Measure, portal first / e-mail only when urgent; no navy; phone-sized; Spanish too
//     WELCOME2: + "Once you're awarded a job" — GrayCo Portal: invoices + payment status, sign/download papers, scope/plans/schedule, PM messages
//   3 (framing is the page's — test_OWNANS.mjs)
//   4 payday: weekend / bank holiday → the last business day before; auto-pay checks the business day before that
//   5 (Spent is the page's — test_OWNANS.mjs)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.'), FN = path.join(build, 'netlify', 'functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const read = f => fs.readFileSync(path.join(FN, f), 'utf8');

console.log('1 portal passwords');
const PA = read('portal-access.js');
ok(/const must = !\(cl\.row && cl\.row\.pw_hash\);/.test(PA) && /mustChange: must, session:/.test(PA), '1a customer sign-in: mustChange = signed in with no own password saved (the starter / a staff reset back to it)');
ok(/pw_hash: hash, changed: true/.test(PA), '1b their own password (c-password) is saved with a fingerprint → never mustChange again');
const SA = read('sub-accounts.js');
ok(/suggestPasswordChange: true \/\* patch OWNANS/.test(SA) && !/suggestPasswordChange: body\.mustChange !== false/.test(SA), '1c a staff-set bid-site password is ALWAYS flagged (no opt-out)');
const SP = read('subportal.js');
const reg = SP.slice(SP.indexOf("if (action === 'register')"), SP.indexOf("if (action === 'register')") + 400);
ok(!/suggestPasswordChange/.test(reg) && !/suggestPasswordChange\s*:\s*true/.test(SP), '1d sign-up / invite (self-made passwords) never set the flag');
ok(/delete next\.suggestPasswordChange/.test(read('_lib/subreacct.js')), '1e an approved new account (own password) clears it');

console.log('2 welcome e-mail');
const RA = require(path.join(FN, '_lib/subreacct.js'));
const html = RA.welcomeHtml({ name: 'Riley Sample', email: 'riley@sampletrim.test', url: 'https://bids.example.test/x?signup-confirm=TOKEN1', address: '1 Sample Rd' });
const txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
for (const w of ['Welcome to GrayCo, Riley!', 'bids.grayco-cs.com', 'Find bids', 'Open Jobs', 'W-9 and COI', 'trades and service areas', 'Send a bid', 'Submit', 'Measure', 'messages you in the portal', 'e-mail only when something is urgent', '901-585-0944'])
  ok(txt.includes(w), '2 says: ' + w);
ok(html.includes('Once you&#39;re awarded a job'), '2 WELCOME2 heading: Once you\'re awarded a job (apostrophe escaped)');
for (const w of ['All your active jobs with GrayCo live in one place', 'portal.grayco-cs.com', 'same password', 'Send invoices and see where each payment stands', 'Sign and download subcontract agreements, change orders and lien waivers', 'signed copies stay there', 'scope, plans and your schedule', 'Message your PM'])
  ok(txt.includes(w), '2 WELCOME2 awarded-job section says: ' + w);
ok(!/pay app/i.test(txt), '2 WELCOME2 no pay applications claimed (subs invoice; the portal has no sub pay apps)');
ok(html.includes('signup-confirm=TOKEN1') && /Confirm and sign in/.test(html), '2 the confirm link (button) is there');
ok(!/#0F1D2F|#140665|#0F172A|#1e3a5f|navy/i.test(html), '2 no navy');
ok(/max-width:560px/.test(html) && /width=device-width/.test(html) && txt.split(' ').length < 320, '2 short and phone-sized (' + txt.split(' ').length + ' words)');
ok(!/Riley Sample<|riley@sampletrim\.test<\/b>.*riley@/.test(html) && /<b>riley@sampletrim\.test<\/b>/.test(html), '2 the e-mail shown once, escaped');
const hx = RA.welcomeHtml({ name: '<b>x</b>', email: 'a@b.test', url: 'https://x.test/"><script>' });
ok(!/<script>/.test(hx) && /&lt;b&gt;x/.test(hx), '2 escapes what a person typed');
const es = RA.welcomeHtml({ name: 'Ana', email: 'a@b.test', url: 'u', es: true });
ok(/Bienvenido a GrayCo, Ana/.test(es) && /Trabajos Abiertos/.test(es) && /Medir/.test(es) && /Cuando gane un trabajo/.test(es) && /Enviar facturas y ver cómo va cada pago/.test(es) && /órdenes de cambio y renuncias de gravamen/.test(es) && /Mandar mensajes a su PM/.test(es) && /misma contraseña/.test(es), '2 Spanish (+ the awarded-job section)');
ok(/welcomeHtml\(\{ name: prof\.name/.test(read('_lib/subreacct.js')) && /'Your new GrayCo account is ready'/.test(read('_lib/subreacct.js')), '2 readyMail sends it (same subject)');

console.log('4 payday');
const PD = require(path.join(FN, '_lib/paydate.js'));
ok(PD.adjust('2027-01-01') === '2026-12-31' && PD.adjust('2026-12-25') === '2026-12-24', '4a Fri Jan 1 2027 → Thu Dec 31; Fri Dec 25 2026 → Thu Dec 24');
ok(PD.approveDay('2027-01-01') === '2026-12-30' && PD.approveDay('2026-12-25') === '2026-12-23' && PD.approveDay('2026-12-18') === '2026-12-17', '4b the approve day moves a day earlier too (Wed Dec 30, Wed Dec 23; a normal week Thu)');
ok(PD.adjust('2026-12-18') === '2026-12-18' && PD.adjust('2026-07-03') === '2026-07-03', '4c a normal Friday stays (Jul 3 2026: Jul 4 is a Saturday — banks are open Friday)');
ok(PD.adjust('2027-12-25') === '2027-12-24' && PD.approveDay('2026-11-27') === '2026-11-25', '4d a Saturday → Friday; Thanksgiving week: paid Fri, approved Wed');
let bad = [];
for (let d = '2026-01-02'; d < '2031-01-01'; d = PD.addDays(d, 7)) {
  const a = PD.adjust(d), ap = PD.approveDay(d);
  if (!PD.isBizDay(a) || a > d || ap >= a || !PD.isBizDay(ap)) bad.push(d);
  for (let x = PD.addDays(a, 1); x <= d; x = PD.addDays(x, 1)) if (PD.isBizDay(x)) bad.push(d + ' skipped ' + x);
}
ok(!bad.length, '4e every Friday 2026–2030: paid on the last business day on or before it, approved the business day before', bad);
ok(PD.forDay('2026-12-23').isApproveDay && PD.forDay('2026-12-23').payday === '2026-12-24' && !PD.forDay('2026-12-24').isApproveDay && PD.forDay('2026-12-25').payday === '2026-12-31', '4f forDay: Wed Dec 23 is the approve day for Thu Dec 24; Fri Dec 25 looks to Thu Dec 31');

// auto-pay with a stubbed auto-common (no network)
const acPath = require.resolve(path.join(FN, '_lib/auto-common.js'));
const AC = require(acPath); const TODO = [], MAILS = [];
let NOW = null;
require.cache[acPath].exports = Object.assign({}, AC, {
  central: () => NOW,
  core: () => ({ kvRead: async () => ({ payrollRuns: [{ id: 'PR1', status: 'pending', payDate: '2027-01-15' }] }), crmData: async () => ({}), adminEmails: () => ['owner@example.test'], officeEmails: () => [], pushTo: async () => ({ sent: 0 }) }),
  todo: async (k, l, o) => { TODO.push({ k, l, o }); }, staffMail: async (to, l) => { MAILS.push(l); return { ok: true }; }
});
delete require.cache[require.resolve(path.join(FN, '_lib/auto-pay.js'))];
const AP = require(path.join(FN, '_lib/auto-pay.js'));
NOW = { wd: 'Wed', ymd: '2026-12-23', hour: 10 }; let r = await AP.run({ now: 0 });
ok(r.missing && r.payday === '2026-12-24' && TODO.length === 1 && /Thursday 2026-12-24/.test(TODO[0].l) && /Christmas/.test(TODO[0].l), '4g Wed Dec 23: checks Thursday Dec 24\'s draft (moved from Christmas) → a To-Do', { r, TODO });
NOW = { wd: 'Thu', ymd: '2026-12-24', hour: 10 }; r = await AP.run({ now: 0 }); ok(!!r.skipped && TODO.length === 1, '4h Thu Dec 24 (pay day): no check', r);
/* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th; the check of the draft is on the approval Wednesday */
NOW = { wd: 'Wed', ymd: '2027-01-13', hour: 10 }; r = await AP.run({ now: 0 }); ok(r.payday === '2027-01-15' && !r.missing && r.draft && r.draft[0].id === 'PR1', '4i Wednesday Jan 13 before payday Friday Jan 15: its draft is found', r);
NOW = { wd: 'Wed', ymd: '2026-12-30', hour: 10 }; r = await AP.run({ now: 0 }); ok(!!r.missing && r.payday === '2026-12-31' && TODO.length === 2, '4j Wed Dec 30: the approval day of payday Thu Dec 31, no draft: a To-Do', { r, TODO });
NOW = { wd: 'Thu', ymd: '2026-12-31', hour: 10 }; r = await AP.run({ now: 0 }); ok(!!r.skipped, '4k Thu Dec 31: no Thursday check any more', r);
ok(AP.isPayday('2026-12-24') && !AP.isPayday('2026-12-25') && !AP.isPayday('2027-01-08') && !AP.isPayday('2026-12-18') && AP.isPayday('2026-12-31') && AP.isPayday('2027-01-15') && AP.isPayday('2027-02-01'), '4l isPayday: Thu Dec 24 yes (the last one of every 2 weeks), then Thu Dec 31, Fri Jan 15, Mon Feb 1; Dec 25 and Jan 8 no');
const AW = read('auto-wins.js');
ok(/key: 'pay'[^\n]*Mon\|Tue\|Wed\|Thu\|Fri/.test(AW), '4m the server runs the check on any weekday (auto-pay decides the day)');

console.log(`\nOWNANS_fn ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
