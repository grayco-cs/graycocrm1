// test_STATUSKEEP — patch STATUSKEEP (owner 12/15, a screenshot of the "Apartment fire" job: "This job keeps switching back to active
// that's not good what's going on"). Exactly that: a job the CRM had moved forward (signed paper / progress) is moved back by a person;
// the CRM's automatic passes run again → it must stay where the person put it, until something NEW happens after the pick
// (a signature dated after it, progress changed after it, work scheduled after it). Made-up jobs only; the real index.html blocks in a vm.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
function block(needle){ const i = html.indexOf(needle); if (i < 0) throw new Error('missing block ' + needle); const a = html.indexOf('>', html.lastIndexOf('<script', i)) + 1, b = html.indexOf('</script>', i); return html.slice(a, b); }
const AUTO = [block('<script id="gc-patch-schedpick-core">'), block('<script id="gc-patch-dupfix-core">'), block('__GC_PATCH_STATUSAUTO__'), block('<script id="gc-patch-autostage">')];
const CAMT = block('<script id="gc-patch-contractamt">');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const DAY = 864e5, NOW = Date.now(), iso = t => new Date(t).toISOString(), ymd = t => iso(t).slice(0, 10);
const PICK = NOW - DAY;   /* the person moved it back yesterday */
function world(job, codes){
  const W = { _crm: { projects: [job], schedule: [{ id: 'other', pid: 'PRJOTHER', title: 'x', date: ymd(NOW), type: 'crew' }], estimates: [], leads: [], users: [], projectDocs: [] },
    __GC_AUTH__: { email: () => 'admin@example.test', isAdmin: () => true }, console: { log(){}, warn(){} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout(){} };
  W.window = W; W.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute(){}, appendChild(){} }), addEventListener(){}, body: { appendChild(){} }, head: { appendChild(){} } };
  W.localStorage = { getItem: () => null, setItem(){}, removeItem(){} }; W.addEventListener = () => {};
  const ctx = vm.createContext(W); codes.forEach(c => vm.runInContext(c, ctx)); return W;
}
/* the job: commercial fire job, $750,000 signed in the customer portal 5 days ago; the CRM moved it to Active then */
const signedJob = (o) => Object.assign({ id: 'PRJFIRE', name: 'Apartment fire', client: 'Test Roofs', type: 'Commercial', status: 'bidding', pct: 0, contract: 750000,
  contractSigned: { amount: 750000, at: iso(NOW - 5 * DAY), by: 'Test Client (customer portal)', rid: 'R1', file: 'Proposal' }, contractSignedAt: iso(NOW - 5 * DAY), contractStatus: 'signed',
  contractFrom: { kind: 'portal', file: 'Proposal', rid: 'R1', amount: 750000, signedAt: iso(NOW - 5 * DAY), at: iso(NOW - 5 * DAY), via: 'contractamt' },
  statusLog: [{ from: 'bidding', to: 'active', at: iso(NOW - 5 * DAY), why: 'signed: Proposal', by: 'auto' }] }, o || {});
const picked = (st, by) => ({ _fe: { status: { v: st, at: iso(PICK), by: by || 'Wesley Johnson', was: ['active'] } }, statusChangedAt: iso(PICK) });

/* ── the contract reader (CONTRACTAMT): a signed paper on a Bidding job ── */
{
  let W = world(signedJob(), [CAMT]); let p = W._gcCAmt.plan(W._crm.projects[0], []);
  ok(p && /fill|green/.test(p.act), 'C1 (before the fix, still true) no person pick: a Bidding job with a signed $750,000 → the CRM moves it on', p && p.act);
  W = world(signedJob(picked('bidding')), [CAMT]); p = W._gcCAmt.plan(W._crm.projects[0], []);
  ok(p && !/fill|green/.test(p.act || ''), 'C2 the person moved it back to Bidding after the signature → the reader leaves the stage alone', p && { act: p.act });
  W = world(signedJob(Object.assign(picked('bidding'), { contractSigned: { amount: 750000, at: iso(NOW - 3600e3), rid: 'R2', file: 'Proposal v2' }, contractFrom: null })), [CAMT]); p = W._gcCAmt.plan(W._crm.projects[0], []);
  ok(p && /fill/.test(p.act || ''), 'C3 a NEW signature after the pick → moves it on again', p && p.act);
  W = world(signedJob(picked('bidding', 'auto')), [CAMT]); p = W._gcCAmt.plan(W._crm.projects[0], []);
  ok(p && /fill|green/.test(p.act), 'C4 a stamp made by the CRM itself is not a person\'s pick', p && p.act);
  W = world(signedJob(Object.assign(picked('bidding'), { contract: 0, contractFrom: null })), [CAMT]); p = W._gcCAmt.plan(W._crm.projects[0], []);
  ok(p && p.act === 'fill', 'C5 kept in Bidding but no contract amount yet → the amount is still filled', p && p.act);
}
/* ── AUTOSTAGE: progress / signature ── */
{
  const base = (o) => Object.assign({ id: 'PRJFIRE', name: 'Apartment fire', client: 'Test Roofs', status: 'approved', pct: 0, startDate: ymd(NOW - 30 * DAY), statusLog: [] }, o || {});
  let j = base({ pct: 25 }); let W = world(j, AUTO);
  ok((W._gcAutoStage.plan(j) || {}).to === 'active', 'A1 (still true) no person pick: progress 25 % → Active');
  j = base(Object.assign({ pct: 25, _pctUpdatedAt: iso(NOW - 10 * DAY), statusLog: [{ from: 'approved', to: 'active', at: iso(NOW - 10 * DAY), why: 'progress is 25 %', by: 'auto' }] }, picked('approved'))); W = world(j, AUTO);
  ok(!W._gcAutoStage.plan(j), 'A2 the person moved it back to Approved; the 25 % is from before → stays Approved', W._gcAutoStage.plan(j));
  j = base(Object.assign({ pct: 40, _pctUpdatedAt: iso(NOW - 3600e3) }, picked('approved'))); W = world(j, AUTO);
  ok((W._gcAutoStage.plan(j) || {}).to === 'active', 'A3 progress changed after the pick → Active');
  j = base(Object.assign({ status: 'bidding', contractSignedAt: iso(NOW - 5 * DAY), statusLog: [{ from: 'bidding', to: 'approved', at: iso(NOW - 5 * DAY), why: 'the contract was signed', by: 'auto' }] }, picked('bidding'))); W = world(j, AUTO);
  ok(!W._gcAutoStage.plan(j), 'A4 signed 5 days ago, the person moved it back to Bidding → stays Bidding', W._gcAutoStage.plan(j));
  j = base(Object.assign({ status: 'bidding', contractSignedAt: iso(NOW - 3600e3) }, picked('bidding'))); W = world(j, AUTO);
  ok((W._gcAutoStage.plan(j) || {}).to === 'approved', 'A5 signed after the pick → Approved');
  /* running the passes again and again changes nothing */
  j = base(Object.assign({ pct: 25, status: 'approved' }, picked('approved'))); W = world(j, AUTO);
  ok([1, 2, 3].every(() => !W._gcAutoStage.plan(j)), 'A6 every pass after that: nothing moves');
}
console.log('STATUSKEEP: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
