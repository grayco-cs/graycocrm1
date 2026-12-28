// test_SERVERDATES_fn.mjs — the portals' and the server's "today" is the day in Memphis, also in the evening. The server's clock (UTC) says tomorrow
// from 6 PM (7 PM in summer): a sub's invoice sent on Wednesday evening was paid a week later, a customer read "Overdue" on the due date, a paper
// that ends today was not on file any more. The clock stands at noon, 5:59 PM, 6:01 PM, 7:30 PM and 11:59 PM Memphis, winter and summer.
// Function test: no server, no network, made-up data. ONLY=A|B
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || fileURLToPath(new URL('../..', import.meta.url))), FN = path.join(ROOT, 'netlify/functions'), require = createRequire(path.join(FN, 'x.js')), ONLY = process.env.ONLY || 'AB';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', TZ: 'UTC' }); globalThis.fetch = async () => { throw new Error('no network in this test'); };
let bad = 0, n = 0; const ok = (w, c, g) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + w + (c || g === undefined ? '' : '  got ' + JSON.stringify(g).slice(0, 420))); };
const R = Date; let NOW = 0; function F(...a){ if (!(this instanceof F)) return new R(NOW).toString(); return a.length ? new R(...a) : new R(NOW); } F.prototype = R.prototype; F.now = () => NOW; F.parse = R.parse; F.UTC = R.UTC; globalThis.Date = F;
const HOURS = [['noon', 12, 0], ['5:59 PM', 17, 59], ['6:01 PM', 18, 1], ['7:30 PM', 19, 30], ['11:59 PM', 23, 59]], DAYS = [['2026-12-16', 6, 'winter'], ['2026-07-15', 5, 'summer'], ['2026-12-31', 6, 'Dec 31']];   /* two Wednesdays, and the end of the year */
const plus = (d, k) => new R(R.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const at = async (name, f, want, days) => { const wrong = []; for (const [d, off, say] of days || DAYS) for (const [h, H, M] of HOURS) { NOW = R.parse(d + 'T00:00:00Z') + (H + off) * 36e5 + M * 6e4; let g; try { g = await f(d); } catch (e) { g = String(e && e.message || e).slice(0, 200); } const w = want(d); if (JSON.stringify(g) !== JSON.stringify(w)) wrong.push([say + ' ' + h, g, w]); } ok(name, !wrong.length, wrong.slice(0, 3)); };
const src = f => fs.readFileSync(path.join(FN, f), 'utf8');
/* one function that the file keeps to itself, with the helpers it names */
function own(f, name, extra){ const t = src(f), a = t.indexOf('\nfunction ' + name + '('), b = t.indexOf('\n}', a); if (a < 0) throw new Error(f + ' has no ' + name); const req = p => require(path.resolve(FN, path.dirname(f), p)), one = k => { const i = t.indexOf('\nfunction ' + k + '('); const l = t.slice(i + 1, t.indexOf('\n', i + 1)); return /\}\s*(\/\*.*)?$/.test(l) && l.includes('{') ? l : t.slice(i + 1, t.indexOf('\n}', i) + 2); };
  return new Function('require', ['s', 'low', 'num', 'money', 'clip', 'arr', 'ymd'].filter(k => t.includes('\nfunction ' + k + '(')).map(one).join('\n') + '\n' + (extra || '') + '\n' + t.slice(a + 1, b + 2) + '\nreturn ' + name + ';')(req); }

if (ONLY.includes('A')) {
  const pay = own('portal-access.js', 'payDateFor'), biz = require(path.resolve(FN, '_lib/paydate.js')).adjust;   /* a bank holiday Friday pays the business day before (owner 12/9) */
  await at('A a sub\'s invoice sent today, on a Wednesday until midnight: paid the next week\'s Friday', () => pay(''), d => biz(plus(d, 9)), DAYS.slice(0, 2));
  await at('A … on the Thursday after it: a week later', () => pay(''), d => biz(plus(d, 15)), [['2026-12-17', 6, 'winter Thursday'], ['2026-07-16', 5, 'summer Thursday']]);
  ok('A … a typed day keeps its own answer', pay('2026-12-16') === '2026-12-24' && pay('2026-12-17') === '2026-12-31', [pay('2026-12-16'), pay('2026-12-17')]);
  for (const a of ["action === 'p-invoice-nojob'", "action === 'p-invoice'"]) { const t = src('portal-access.js'); const i = t.indexOf(a); const b = i < 0 ? '' : t.slice(i, i + 2600); const l = /const today = ([^\n;]+);\n\s*const eid/.exec(b); if (!l) { if (i >= 0) ok('A ' + a + ' has its day', false, b.slice(0, 200)); continue; } const f = new Function('require', 'return ' + l[1] + ';'); await at('A the day an invoice came in (' + a.slice(12, -1) + ')', () => f(p => require(path.resolve(FN, p))), d => d); }
  const st = own('portal.js', 'invCustStatus', 'function invPaid(r){ return 0; } function invAmount(r){ return 500; }');
  await at('A the customer: an invoice due today is not overdue', d => st({ status: 'sent', dueDate: d }, 500), () => 'Sent'); await at('A the customer: due yesterday is overdue', d => st({ status: 'sent', dueDate: plus(d, -1) }, 500), () => 'Overdue');
  const sp = own('portal-access.js', 'spPapersOf');
  const paper = (d, k) => ({ type: 'insurance_general', expirationDate: plus(d, k), uploadedAt: '2026-01-01', fileRef: 'a' });
  await at('A a sub\'s insurance that ends today counts today, and not tomorrow', d => [0, -1].map(k => { const o = sp([paper(d, k)], {}); const p = o.gl || o.insurance || o.coi || Object.values(o).find(x => x && x.exp); return p && p.ok; }), () => [true, false]);
  const PO = require('./sub-accounts.js')._t.papersOut; await at('A … on the Subs & logins screen too', d => [0, -1].map(k => { const o = JSON.stringify(PO([Object.assign(paper(d, k), {})])); return !/expired":true|"current":false|"ok":false/.test(o) }), () => [true, false]);
  const GCP = require('./_lib/gcp.js'); await at('A … and on the GC project page', d => [0, -1].map(k => GCP.docsForGc([{ id: 'D', kind: 'coi', title: 'COI', expires: plus(d, k), shared: true, share: true, status: 'live', ref: 'x', fileRef: 'x', url: 'x', current: true }]).length), () => [1, 0]);
  const PR = require('./_lib/payreview.js'), cl = Object.keys(PR).map(k => PR[k]).filter(f => typeof f === 'function' && /completionDate: p\.completionDate \|\|/.test(String(f)))[0];
  if (cl) await at('A a job closed out by the office this evening is complete today', () => { const r = cl({ id: 'P1', name: 'Mock job', pm: 'Pat Pm' }, { admin: true, email: 'owner@example.test', name: 'Olive Owner' }, { force: true, override: true, checks: [] }, undefined, true); const x = r && r.patch || {}; return x.completionDate || JSON.stringify(r).slice(0, 150); }, d => d); else console.log('  (closeout function not exported)');
}
if (ONLY.includes('B')) {
  const S = require('./portal.js')._sched, row = (d, k, e) => ({ id: 'R' + k, pid: 'P1', title: 'Step ' + k, date: plus(d, k), end: plus(d, e == null ? k : e), customerVisible: true, status: 'scheduled' });
  const p = d => ({ id: 'P1', name: 'Mock job', schedPlan: { status: 'approved', approvedAt: '2026-01-01', steps: [0, 1].map(k => ({ id: 'S' + k, name: 'Step ' + k, start: plus(d, k), date: plus(d, k), end: plus(d, k) })) } });
  await at('B the customer\'s steps are the same all day', async d => { const a = JSON.stringify(S.portalSteps(p(d))) + JSON.stringify(S.custTimeline(p(d), [row(d, 0), row(d, 14)], [])); const keep = NOW; NOW = R.parse(d + 'T18:00:00Z'); const b = JSON.stringify(S.portalSteps(p(d))) + JSON.stringify(S.custTimeline(p(d), [row(d, 0), row(d, 14)], [])); NOW = keep; return a === b ? 'same' : [b.slice(0, 200), a.slice(0, 200)]; }, () => 'same');
  const PM = require('./_lib/propmgr.js'); await at('B a job that starts today: "next" is still today this evening', d => { const j = PM.jobState({ id: 'P1', startDate: d, endDate: plus(d, 9) }); return [j.next, j.nextWhat]; }, d => [d, 'Start']);
}
/* the places by their line: none of these files takes today from the UTC time stamp where a person sees or keeps the day */
const LEFT = { A: { 'portal-access.js': 1, 'subportal.js': 1, 'sub-accounts.js': 0, '_lib/tradelic.js': 0, '_lib/denynote.js': 0, 'popaper.js': 0, '_lib/po-send.js': 0 }, B: { 'portal.js': 0, 'portal-extra.js': 0, '_lib/propmgr.js': 0, '_lib/portaled.js': 0, '_lib/smsroute.js': 0, '_lib/bidpo.js': 0 } };
for (const P of ['A', 'B']) if (ONLY.includes(P)) for (const f in LEFT[P]) { const m = src(f).split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l) && /new Date\((Date\.now\(\))?\)\.toISOString\(\)\.slice\(0, ?10\)/.test(l) && !/catch ?\(\w+\) ?\{[^}]*new Date/.test(l)).length; ok(P + ' ' + f + ': places left the old way (' + LEFT[P][f] + ' day counters)', m <= LEFT[P][f] + (P === 'A' && ONLY === 'A' && f === 'portal-access.js' ? 1 : 0), m); }
console.log('SERVERDATES: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
