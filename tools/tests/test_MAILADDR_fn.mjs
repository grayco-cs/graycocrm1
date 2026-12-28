// test_MAILADDR_fn.mjs [repo] — patch MAILADDR: a customer writes to leads@ in their own words; the job address in the e-mail is on the lead,
// the phone number is pointed out in a note and NOT saved as the lead's number (a number on a lead is texted). Everything is mocked; made-up people.
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc', RESEND_API_KEY: 're', CRM_URL: 'https://crm.example.test', OWNER_EMAILS: 'owner@example.test' });
const KV = new Map(), OUT = []; let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 700))); };
const J = (st, b) => ({ ok: st < 300, status: st, headers: { get: () => 'application/json' }, json: async () => b, text: async () => JSON.stringify(b) });
global.fetch = async (url, o = {}) => { const u = new URL(url), m = o.method || 'GET'; if (u.host !== 'sb.test') { OUT.push([u.host, String(o.body)]); return J(200, { id: 'x' }); }
  if (/gc_kv$/.test(u.pathname)) { if (m === 'GET') { const q = u.searchParams.get('key') || '', L = /^eq\./.test(q) ? [q.slice(3)] : /^in\./.test(q) ? q.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')) : []; return J(200, L.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k), updated_at: '2027-01-05T16:00:00Z' }))); }
    const r = [].concat(JSON.parse(o.body || '{}')); r.forEach(x => { const k = x.key || (u.searchParams.get('key') || '').slice(3); if (k) KV.set(k, x.value); }); return J(200, r.length ? r.map(x => ({ key: x.key || (u.searchParams.get('key') || '').slice(3), value: x.value, updated_at: 'z' })) : []); }
  return J(404, { code: 'PGRST205' }); };
const W = require(path.join(WT, 'netlify/functions/website-intake.js'));
const inbox = () => { const v = KV.get('gc_lead_inbox'); return (typeof v === 'string' ? JSON.parse(v) : v) || []; };
let i = 0; const mail = async (from, name, subject, text) => { KV.delete('gc_lead_inbox'); const r = await W.fromEmail({ id: 'M' + (++i), messageId: '<m' + i + '@example.test>', from: { email: from, name }, subject, text, headers: {} }, { quiet: true }); return { r, l: inbox()[0] || {} }; };
let x = await mail('mona@sampleoaks.example', 'Mona Manager', 'Unit 214 bathroom', 'Hello,\nUnit 214 at Sample Oaks needs the shower redone. The address is 3500 Oak Test Rd, Memphis, TN 38118.\nPlease call me.\n\nThanks,\nMona Manager\n(901) 555-0177');
ok(/3500 Oak Test Rd/.test(x.l.address) && x.l.city === 'Memphis' && x.l.zip === '38118', '1 the address in the e-mail is on the lead', x); ok(!String((x.l.contact || {}).phone || ''), '1 the number is not saved as the lead\'s number', x.l.contact); ok(/\(901\) 555-0177/.test(JSON.stringify(x.l.notes || x.l)) && /check it is theirs/.test(JSON.stringify(x.l)), '1 and a note points it out', x.l);
x = await mail('office@bigco.example', 'Bill Big', 'Question', 'Can you price a wall for us?\n\nRegards,\nBill Big\n100 Office Test Pkwy, Memphis, TN 38119'); ok(!/100 Office/.test(x.l.address || ''), '2 a company\'s own signature address is not the job', x.l.address);
x = await mail('hal@gmail.com', 'Hal Home', 'Bath', 'I want my bath redone.\nThanks\nHal Home\n88 Fern Test Cv, Bartlett, TN 38134'); ok(/88 Fern Test Cv/.test(x.l.address || ''), '3 a homeowner\'s address under the name is the job', x.l.address);
x = await mail('two@gmail.com', 'Tia Two', 'Roofs', 'I own 12 Ash Test St, Memphis, TN 38111 and 40 Elm Test Ave, Memphis, TN 38104.'); ok(!(x.l.address || ''), '4 two addresses: none is guessed', x.l.address);
x = await mail('no@gmail.com', 'Ned None', 'Paint', 'We had 25 people drive way out here in 2024. Budget 15000. Order 9015550188123.'); ok(!(x.l.address || '') && !/Phone number in their e-mail/.test(JSON.stringify(x.l)), '5 ordinary numbers are neither an address nor a phone', x.l);
ok(!OUT.some(o => /twilio/.test(o[0])), '6 nothing was texted', OUT.length);
console.log((n - bad) + '/' + n); process.exit(bad ? 1 : 0);
