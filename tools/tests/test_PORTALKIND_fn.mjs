// test_PORTALKIND_fn.mjs [build-dir] — patch PORTALKIND (owner 12/10): "insurance claim tab is only on insurance jobs roofing jobs that
// are marked insurance etc, some roofing in cash non insurance". The customer portal's "🛡 Your insurance claim" (view.claimHelp),
// the "Your insurance" details, the insurance welcome and the "Insurance claims" contact line show ONLY on a job MARKED insurance:
// isInsurance set by a person, an insurance / restoration / mitigation type, a claim number or insurance company on the job, a claim
// record, a GrayCo Mitigation job. Roofing alone, the CRM's automatic word-guess tag, "storm" / "claim" words: never.
// Offline: custportal_world.mjs fakes the cloud; the REAL portal.js view; made-up data only.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const CH = require(path.join(build, 'netlify/functions/_lib/claimhelp.js'));
const S = W.S, L = () => ({ 'x-portal-token': S.link });
W.fullClock();

const CARRIER_KEYS = ['insCarrier', 'insuranceCompany', 'carrier', 'claimNumber', 'claimNo', 'isInsurance', 'insuranceTaggedBy', 'companyId', 'portalStyle'];
function seed(job, cust){
  W.setDay(); W.seedSample({ crmDocs: false, photos: 4 }); W.resetCaches();
  const pj = W.get('projects'), j = pj[0];
  CARRIER_KEYS.forEach(k => { delete j[k]; });
  Object.assign(j, job);
  W.put('projects', pj);
  if (cust) { const c = W.get('customers'); Object.assign(c[0], cust); W.put('customers', c); }
  W.resetCaches();
}
async function view(){ const r = await W.handlerCall('portal', { action: 'view' }, L()); return r.data; }
const CASES = [
  { k: 'insurance roof', job: { type: 'Residential Roofing', isInsurance: true, claimNumber: 'TST-1001', insCarrier: 'Sample Mutual Insurance', name: 'Sample — Roof (insurance)' }, card: true },
  { k: 'cash roof', job: { type: 'Residential Roofing', name: 'Sample — Roof (cash)' }, card: false },
  { k: 'remodel', job: { type: 'Kitchen Remodel', name: 'Sample — Kitchen' }, card: false },
  { k: 'mitigation', job: { type: 'Water Mitigation', name: 'Sample — Water damage' }, card: true },
  /* the guesses that must NOT make a cash roof an insurance job */
  { k: 'cash roof, CRM auto word-guess tag (hail in the scope)', job: { type: 'Residential Roofing', isInsurance: true, insuranceTaggedBy: 'auto', scope: 'Replace hail-damaged shingles', name: 'Sample — Roof (cash, hail)' }, card: false },
  { k: 'storm-damage roof, nothing marked', job: { type: 'Storm damage roof repair', name: 'Sample — Roof (storm, cash)' }, card: false },
  { k: 'roof ruled out by hand (carrier left on the job)', job: { type: 'Residential Roofing', isInsurance: false, insuranceTaggedBy: 'demo pm' /* the CRM writes who said no; a "no" nobody said is not one (patch CLAIMJOB) */, insCarrier: 'Sample Mutual Insurance', claimNumber: 'OLD-1' }, card: false },
  /* the other marks */
  { k: 'roof with only a claim number', job: { type: 'Residential Roofing', claimNumber: 'TST-2002' }, card: true },
  { k: 'roof with only an insurance company', job: { type: 'Residential Roofing', insuranceCompany: 'Sample Mutual Insurance' }, card: true },
  { k: 'GrayCo Mitigation job', job: { type: 'Drying', companyId: 'mitigation' }, card: true },
  { k: 'auto tag on a real restoration job', job: { type: 'Fire Damage Restoration', isInsurance: true, insuranceTaggedBy: 'auto' }, card: true },
  { k: 'GC / commercial (we are the sub)', job: { type: 'Commercial', portalStyle: 'gc', name: 'Sample Builders — Office fit-out' }, cust: { type: 'General Contractor', name: 'Sample Builders LLC' }, card: false, gc: true }
];

console.log('A. the rule (_lib/claimhelp.js insuranceType)');
{
  const I = p => CH.insuranceType(Object.assign({ id: 'x' }, p), {});
  ok(!I({ type: 'Residential Roofing' }) && !I({ type: 'Roofing' }) && !I({ type: 'Re-roof', jobType: 'Roof' }), 'roofing alone is not insurance');
  ok(I({ type: 'Residential Roofing', isInsurance: true }) && I({ type: 'Insurance Claim' }) && I({ type: 'Roofing - Insurance' }), 'marked insurance (flag or type)');
  ok(I({ type: 'Water Mitigation' }) && I({ type: 'Restoration' }) && I({ type: 'Fire Damage' }) && I({ type: 'Mold Remediation' }) && I({ type: 'Flood cleanup' }), 'insurance / restoration / mitigation kinds');
  ok(I({ type: 'Roofing', claimNumber: 'A-1' }) && I({ type: 'Roofing', claimNo: 'A-1' }) && I({ type: 'Roofing', insCarrier: 'Some Mutual' }), 'a claim number or insurance company on the job');
  ok(!I({ type: 'Roofing', claimNumber: 'N/A' }) && !I({ type: 'Roofing', insCarrier: 'none' }) && !I({ type: 'Roofing', insuranceCompany: 'Cash' }), 'placeholders (N/A, none, cash) are not a mark');
  ok(I({ type: 'Roofing' , id: 'cl' }) === false && CH.insuranceType({ id: 'cl', type: 'Roofing' }, { gc_claims: [{ projectId: 'cl' }] }), 'a claim record (gc_claims)');
  ok(!I({ type: 'Roofing', isInsurance: true, insuranceTaggedBy: 'auto' }) && I({ type: 'Water Mitigation', isInsurance: true, insuranceTaggedBy: 'auto' }), 'the CRM automatic word-guess tag alone does not count');
  ok(!I({ type: 'Storm damage roof' }) && !I({ type: 'Hail roof' }) && !I({ type: 'Warranty claim' }) && !I({ type: 'Water heater install' }), 'storm / hail / claim / water words are not a mark');
  ok(!I({ type: 'Insurance Claim', isInsurance: false }) && !I({ type: 'Water Mitigation', isInsurance: false, claimNumber: 'X' }), 'isInsurance false (by hand) is final');
  ok(I({ companyId: 'mitigation' }) && !I({ companyId: 'environmental' }), 'a GrayCo Mitigation job');
}

console.log('B. the portal view (portal.js, the server decides)');
for (const c of CASES) {
  seed(c.job, c.cust);
  const v = await view();
  const js = JSON.stringify(v);
  if (!v || !v.job) { ok(false, c.k + ': the view loads', v); continue; }
  ok(!!v.claimHelp === c.card, c.k + ': ' + (c.card ? '🛡 Your insurance claim card' : 'no claim card'), { claimHelp: !!v.claimHelp, type: c.job.type });
  if (c.card) {
    ok(v.claimHelp && /Your insurance claim/.test(v.claimHelp.title || '') && v.claimHelp.steps.length >= 5, c.k + ': the card has its title and steps', v.claimHelp && v.claimHelp.title);
    if (!c.gc) ok(v.welcome && v.welcome.kind === 'insurance', c.k + ': the insurance welcome', v.welcome);
    ok(v.insJob === true, c.k + ': V.insJob (the "Insurance claims" contact line)');
  } else {
    ok(!v.insurance && !(v.job && v.job.insurance), c.k + ': no insurance claim view, no "Your insurance" details', { insurance: !!v.insurance, details: v.job && v.job.insurance });
    ok(v.insJob !== true, c.k + ': no "Insurance claims" contact line');
    ok(v.welcome && (c.gc ? v.welcome.kind === 'gc' : (v.welcome.kind === 'homeowner' || v.welcome.kind === '')), c.k + ': the ' + (c.gc ? 'gc' : 'homeowner / generic') + ' welcome, never the insurance one', v.welcome);
    ok(!/Your insurance claim|insurance company or agent|your deductible/i.test(js), c.k + ': no insurance-claim wording anywhere in the view');
  }
  if (c.gc) ok(v.variant === 'gc', c.k + ': the GC variant', v.variant);
}

console.log('C. the page and the CRM use the server\'s answer');
{
  const ph = fs.readFileSync(path.join(build, 'portal.html'), 'utf8');
  ok(/V && V\.insJob \? \(es \? 'Reclamos de seguro: ' : 'Insurance claims: '\)/.test(ph), 'portal.html: the "Insurance claims" contact line only when V.insJob');
  ok(/if \(!V \|\| !V\.claimHelp \|\| !window\.GCClaimHelp\) return null;/.test(ph), 'portal.html: the claim card only from V.claimHelp (never decided on the page)');
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const blk = html.slice(html.indexOf('<script id="gc-patch-claimhelp">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-claimhelp">')));
  ok(/patch PORTALKIND/.test(blk) && !/storm\\s\*damage/.test(blk) && /insuranceTaggedBy\) !== 'auto'/.test(blk), 'index.html: the CRM claim bar uses the same rule (patch_PORTALKIND.py)');
  const out = require('child_process').execFileSync('python3', [path.join(build, 'tools/patch_PORTALKIND.py'), path.join(build, 'index.html')]).toString();
  ok(/already patched/.test(out), 'patch_PORTALKIND.py is idempotent', out);
  /* the CRM block's rule = the server's rule, on the same jobs */
  const vm = require('vm');
  const fnSrc = blk.slice(blk.indexOf('var INS_TYPE ='), blk.indexOf('function featureSetting'));
  const ctx = { W: {}, s: v => v == null ? '' : String(v).trim(), arr: v => Array.isArray(v) ? v : [] };
  vm.createContext(ctx); vm.runInContext(fnSrc + '\nthis.IT = insuranceType;', ctx);
  const jobs = [{ type: 'Residential Roofing' }, { type: 'Residential Roofing', isInsurance: true }, { type: 'Roofing', isInsurance: true, insuranceTaggedBy: 'auto' }, { type: 'Water Mitigation' },
    { type: 'Kitchen Remodel' }, { type: 'Roofing', claimNumber: 'A1' }, { type: 'Roofing', insCarrier: 'X Mutual' }, { type: 'Storm damage' }, { companyId: 'mitigation' }, { type: 'Insurance Claim', isInsurance: false }];
  const diff = jobs.filter(j => !!ctx.IT(Object.assign({ id: 'z' }, j)) !== CH.insuranceType(Object.assign({ id: 'z' }, j), {}));
  ok(!diff.length, 'CRM and server agree on every sample job', diff);
}
console.log('PORTALKIND: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
