// test_LEADACCT.mjs — patch LEADACCT (owner 12/11: "The leads@ email needs to send emails that are sign ups on bid websites to office so we
// can see them, all others just go to CRM … If I forget user or password and I reset passwords, it needs to [reach me too] … But the actual
// leads need to go in CRM." Decision: account e-mails go to BOTH office@ AND the owner).
// Made-up data only: the invmail world mocks Supabase / Resend at fetch(); every outgoing e-mail is caught here, nothing leaves.
// Usage: node tools/tests/test_LEADACCT.mjs <repo root>
import { createRequire } from 'module';
import path from 'path';
const ROOT = path.resolve(process.argv[2] || process.cwd());
process.env.INVMAIL_FN = path.join(ROOT, 'netlify/functions');
delete process.env.OWNER_EMAILS; delete process.env.LEADACCT_OFFICE_TO;
const { W, kv, resend, deliver, BI, file, pdf } = await import(path.join(ROOT, 'tools/tests/invmail_world.mjs'));
const require = createRequire(import.meta.url);
const LA = require(path.join(ROOT, 'netlify/functions/_lib/leadacct.js'));
const O = require(path.join(ROOT, 'netlify/functions/_lib/owners.js'));

let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const SENT = []; const inner = globalThis.fetch;
globalThis.fetch = async (u, o) => { if (/^https:\/\/api\.resend\.com\/emails$/.test(String(u)) && o && /POST/i.test(o.method || '')) { SENT.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ id: 's' + SENT.length }), text: async () => '{}', headers: { get: () => null } }; } return inner(u, o); };
const OFFICE = ['office', 'grayco-cs.com'].join('@'), OWNER1 = ['wjohnson', 'grayco-cs.com'].join('@'), OWNER2 = ['nthomas', 'grayco-cs.com'].join('@');   /* the world's made-up Owner 1 / Owner 2 (by title) */
const acctSent = () => SENT.filter(m => m.headers && m.headers['X-GrayCo-CRM'] === 'leads-account');
const anySent = () => SENT.filter(m => m.headers && /^leads-/.test(m.headers['X-GrayCo-CRM'] || ''));
const leads = () => (kv('gc_lead_inbox', 'gc_lead_inbox_kv') || kv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const log = () => kv(LA.LOG_KEY, 'gc_lead_inbox_kv') || [];
const L = { envelope: ['leads@in.grayco-cs.com'], toHdr: ['leads@grayco-cs.com'] };
const mailAt = o => resend(Object.assign({}, L, o));

/* 1. Bonfire "verify your e-mail" → forwarded to office@ AND the owner, no lead */
let n0 = leads().length;
let r = await deliver(mailAt({ from: 'Bonfire <noreply@bonfirehub.com>', mid: '<la1@bonfire.test>', subject: 'Verify your email address',
  text: 'Hi, please verify your email address to finish setting up your Bonfire vendor account.\nVerify: https://vendor.bonfirehub.test/verify?token=vt-998877\n',
  files: [file('Vendor-Guide.pdf', pdf(['Bonfire vendor guide']))] }));
let f = acctSent();
ok(r.status === 200 && r.body && r.body.account === true && r.body.kind === 'verify', '1 a Bonfire verify e-mail is account mail', r.body);
ok(f.length === 1 && f[0].to.length === 2 && f[0].to.includes(OFFICE) && f[0].to.includes(OWNER1) && !f[0].to.includes(OWNER2), '1b forwarded to office@ and the owner (Owner 1 by role) — nobody else', f.map(m => m.to));
ok(f[0] && f[0].subject === '[leads@ account] Verify your email address' && f[0].reply_to === 'noreply@bonfirehub.com', '1c "[leads@ account] " + the original subject, Reply-To the original sender', f[0] && [f[0].subject, f[0].reply_to]);
ok(f[0] && /From Bonfire &lt;noreply@bonfirehub\.com&gt; via leads@/.test(f[0].html) && /From Bonfire <noreply@bonfirehub\.com> via leads@/.test(f[0].text), '1d it says "From … via leads@"', f[0] && f[0].text.slice(0, 200));
ok(f[0] && /token=vt-998877/.test(f[0].text) && /token=vt-998877/.test(f[0].html), '1e the full body with its link intact', f[0] && f[0].html.slice(0, 300));
ok(f[0] && Array.isArray(f[0].attachments) && f[0].attachments.length === 1 && f[0].attachments[0].filename === 'Vendor-Guide.pdf', '1f the attachment is kept', f[0] && f[0].attachments);
ok(leads().length === n0, '1g never a lead');

/* 2. a password reset → forwarded, no lead */
r = await deliver(mailAt({ from: 'PlanHub <support@planhub.com>', mid: '<la2@planhub.test>', subject: 'Reset your password', text: 'Someone asked to reset the password for your PlanHub account. Reset it: https://app.planhub.test/reset?k=rr-4411' }));
ok(r.body && r.body.account === true && r.body.kind === 'reset' && acctSent().length === 2 && acctSent()[1].to.includes(OWNER1) && leads().length === n0, '2 a password reset → forwarded to the office and the owner, no lead', r.body);

/* 3. a one-time code → forwarded; the code is nowhere in the CRM */
r = await deliver(mailAt({ from: 'Ion Wave <noreply@ionwave.net>', mid: '<la3@ionwave.test>', subject: 'Your one-time code 583104', text: 'Your one-time code is 583104. It expires in 10 minutes.' }));
ok(r.body && r.body.account === true && r.body.kind === 'code' && acctSent().length === 3 && /583104/.test(acctSent()[2].text), '3 a one-time code → forwarded (the code in the e-mail)', r.body);
ok(!JSON.stringify(W.tables).includes('583104'), '3b the code is stored nowhere in the CRM (not even the mail logs\' subject)');

/* 4. a bid invitation that says "log in to view documents" → a bid lead, not forwarded */
let s0 = anySent().length; n0 = leads().length;
r = await deliver(mailAt({ from: 'BuildingConnected <noreply@buildingconnected.com>', mid: '<la4@bc.test>', subject: 'Invitation to Bid: Oakview Elementary Reroof',
  text: 'Ridge GC invited GrayCo to bid Oakview Elementary Reroof, Memphis TN. Log in to view documents and submit your bid. Bids due 12/18/2026 2:00 PM.\nhttps://app.buildingconnected.test/opportunities/77' }));
ok(!(r.body && r.body.account) && anySent().length === s0, '4 a bid invitation ("log in to view documents") is not forwarded', [r.body, anySent().slice(s0).map(m => m.subject)]);
ok(leads().length > n0 || (r.body && Array.isArray(r.body.leads) && r.body.leads.length > 0), '4b … it becomes a bid lead', r.body);

/* 5. a lead from a partner (who signed up to send leads) → a lead in the CRM */
s0 = anySent().length;
r = await deliver(mailAt({ from: 'Partner Roofing Referrals <referrals@partnerroof.test>', mid: '<la5@partner.test>', subject: 'New lead for GrayCo - roof leak',
  text: 'Hi GrayCo, a new lead for you.\nName: Jamie Sample\nPhone: 901-555-0142\nEmail: jamie.sample@example.test\nAddress: 100 Test Lane, Memphis TN 38117\nThe homeowner has a roof leak and wants an estimate.' }));
ok(r.body && r.body.inbox === 'leads' && !r.body.ignored && !r.body.account && acctSent().length === 3, '5 a partner\'s lead e-mail becomes a lead (not account mail)', r.body);

/* 6. ambiguous (account words AND an invitation) → both: forwarded, and read as a bid lead too — forwarded once */
s0 = anySent().length; n0 = leads().length;
r = await deliver(mailAt({ from: 'DemandStar <support@demandstar.com>', mid: '<la6@ds.test>', subject: 'Action required',
  text: 'You have been invited to bid on Oakview Library Roof Replacement, Memphis TN. Bids are due 12/20/2026. Confirm your email address to view the plans: https://www.demandstar.test/confirm?c=77' }));
const f6 = anySent().slice(s0);
ok(f6.length === 1 && f6[0].headers['X-GrayCo-CRM'] === 'leads-account' && f6[0].to.includes(OFFICE) && f6[0].to.includes(OWNER1), '6 the ambiguous e-mail is forwarded to the office and the owner, once', f6.map(m => [m.subject, m.to]));
ok(!(r.body && r.body.account) && (leads().length > n0 || (r.body && Array.isArray(r.body.leads) && r.body.leads.length > 0)), '6b … and it is a lead too', r.body);
ok(log().some(x => x.site === 'DemandStar' && x.alsoLead === true && x.sent), '6c the log says it was also read as a lead', log());

/* 7. the log: site, kind, date, "forwarded to office + owner" — no subject, body, link or code */
const lg = log(), txt = JSON.stringify(lg);
ok(lg.length === 4 && lg.every(x => x.sent && x.to === 'office + owner' && x.at), '7 every account e-mail is logged as forwarded to office + owner', lg);
ok(['Bonfire', 'PlanHub', 'Ion Wave'].every(n => lg.some(x => x.site === n)) && ['verify', 'reset', 'code'].every(k => lg.some(x => x.kind === k)), '7b the site and the kind are kept', lg);
ok(!/http|token|vt-998877|rr-4411|583104|Verify your email|Reset your password|one-time|subject|text|html/i.test(txt) && lg.every(x => Object.keys(x).every(k => /^(id|at|site|kind|box|alsoLead|sent|to|why|tries)$/.test(k))), '7c the log keeps no subject, body, link or code', txt.slice(0, 400));
r = await deliver(mailAt({ from: 'Bonfire <noreply@bonfirehub.com>', mid: '<la1@bonfire.test>', subject: 'Verify your email address', text: 'Verify: https://vendor.bonfirehub.test/verify?token=vt-998877' }));
ok(acctSent().length === 4 && log().length === 4, '7d a webhook retry of the same e-mail is not forwarded twice', r.body);

/* 8. only an admin or the office sees the log */
async function view(tok){ BI._test.resetKvTable(); const x = await BI.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: { leadacct: '1' }, body: '' }); return { status: x.statusCode, body: JSON.parse(x.body || '{}') }; }
let v = await view('tok-pm');
ok(v.status === 403 && !v.body.entries, '8 a PM (not admin / office) cannot see the log', v);
v = await view('tok-office');
ok(v.status === 200 && Array.isArray(v.body.entries) && v.body.entries.length === 4, '8b the office sees it', v.status);
v = await view('tok-owner');
ok(v.status === 200 && v.body.entries.length === 4 && !/http|583104/.test(JSON.stringify(v.body)), '8c an admin sees it — still no link or code', v.status);
ok(!LA.canSee({ ok: true, role: 'staff', admin: false, office: false }) && LA.canSee({ ok: true, role: 'office' }) && LA.canSee({ ok: true, admin: true }), '8d the gate is by role, not by name');

/* 9. a mocked send: office@ + the owner resolved by role (made-up people) */
const mem = {}; const kvm = { kvGet: async k => mem[k] || null, kvCas: async (k, fn) => { const n = fn(mem[k] ? JSON.parse(JSON.stringify(mem[k])) : null); if (n !== undefined) mem[k] = n; return { ok: true }; } };
const people = [{ id: 'u1', name: 'Test Admin A', email: 'admin.a@grayco-cs.com', role: 'Admin', active: true }, { id: 'u2', name: 'Test Admin B', email: 'admin.b@grayco-cs.com', role: 'Admin', title: 'Owner 1', active: true },
  { id: 'u3', name: 'Test PM', email: 'pm.c@grayco-cs.com', role: 'Project Manager', active: true }];
const calls = []; const send = async p => { calls.push(p); return { ok: true }; };
const m9 = { id: 'm9', messageId: '<m9@test>', from: { email: 'noreply@centralbidding.com', name: 'Central Bidding' }, subject: 'Activate your Central Bidding account', text: 'Activate: https://cb.test/a?k=1', html: '', files: [], date: '' };
let h = await LA.handle(m9, 'leads@', LA.classify(m9), Object.assign({ send, owners: async () => O.everyone(people, [], null) }, kvm));
ok(h.forwarded && calls.length === 1 && JSON.stringify(calls[0].to) === JSON.stringify([OFFICE, 'admin.b@grayco-cs.com']) && h.how === 'Owner 1', '9 the send goes to office@ + Owner 1 (by title, not by name)', [calls.map(c => c.to), h]);
const saved = { owner1: 'u1' }; calls.length = 0;
h = await LA.handle(Object.assign({}, m9, { messageId: '<m9b@test>' }), 'leads@', LA.classify(m9), Object.assign({ send, owners: async () => O.everyone(people, [], saved) }, kvm));
ok(calls.length === 1 && calls[0].to.includes('admin.a@grayco-cs.com') && !calls[0].to.includes('admin.b@grayco-cs.com'), '9b Owner 1 saved in Team roles wins', calls.map(c => c.to));
calls.length = 0;
const noTitle = people.map(p => Object.assign({}, p, { title: '' })).concat([{ id: 'x', name: 'Outside', email: 'someone@example.test', role: 'Admin', active: true }]);
h = await LA.handle(Object.assign({}, m9, { messageId: '<m9c@test>' }), 'leads@', LA.classify(m9), Object.assign({ send, owners: async () => O.everyone(noTitle, [], null) }, kvm));
ok(calls.length === 1 && calls[0].to.every(a => /@grayco-cs\.com$/.test(a)) && calls[0].to.includes(OFFICE) && calls[0].to.includes('admin.a@grayco-cs.com') && !calls[0].to.includes('pm.c@grayco-cs.com'), '9c Owner 1 not set → every active admin (never a PM, never an outside address)', calls.map(c => c.to));
/* the log archives, never purges */
mem[LA.LOG_KEY] = Array.from({ length: LA.LIVE_MAX }, (_, i) => ({ id: 'old' + i, at: '2026-01-01T00:00:' + String(i % 60).padStart(2, '0') + 'Z', site: 'x', kind: 'notice', sent: true }));
await LA.handle(Object.assign({}, m9, { messageId: '<m9d@test>' }), 'leads@', LA.classify(m9), Object.assign({ send, owners: async () => O.everyone(people, [], null) }, kvm));
ok(mem[LA.LOG_KEY].length === LA.LIVE_MAX && (mem[LA.ARCH_KEY] || []).length === 1 && mem[LA.ARCH_KEY][0].id === 'old0', '9d over the live limit the oldest entry moves to the archive (never purged)', [mem[LA.LOG_KEY].length, (mem[LA.ARCH_KEY] || []).length]);
ok(SENT.concat(calls).every(m => (Array.isArray(m.to) ? m.to : [m.to]).every(a => /@grayco-cs\.com$/.test(a))), '10 every e-mail sent went to GrayCo addresses only (never a customer)');

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
