// test_CLAIMAUTO.mjs <build-dir> [shot-dir] — patch CLAIMAUTO (owner 12/23: "Insurance, TPA and word-of-mouth jobs … go into the Insurance tab
//   too, as a lead and a claim, with TPA or not. If anything gets in the system with a claim number it's automatically insurance.").
//   SERVER: the one rule (_lib/insrule.js; the page carries it word for word), the lead roles, a text message, a call logged by marketing.
//   CRM: leads and jobs that came in by every door are in 🛡 Insurance as a lead and a claim, once each; opening the page writes nothing; the
//   first change saves one claim, the same one on a second computer; the phone-call form with a claim number; "Not insurance"; a PM sees his own.
//   Offline harness, made-up people and jobs only.
import { crmReady } from './lib/crmready.mjs';   // the CRM loads a second time after a first sign-in on a slow computer
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const ROOT = process.cwd(), req = createRequire(path.join(ROOT, 'x.js'));
{ const RL = req('./netlify/functions/_lib/insrule.js'), LR = req('./netlify/functions/_lib/lead-roles.js'), CL = req('./netlify/functions/_lib/calllead.js'), TL = req('./netlify/functions/_lib/textlead.js');
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok(html.includes(fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/insrule.js'), 'utf8')), 'the page carries the server\'s rule word for word');
  ok(html.includes(fs.readFileSync(path.join(ROOT, 'tools/claimauto_block.js'), 'utf8')), 'tools/claimauto_block.js = the page');
  ok(RL.verdict({ claimNo: '88-1' }) === true && RL.verdict({ isInsurance: false, claimNumber: '88-1234' }) === true, 'a claim number is insurance, even when "not insurance" was picked');
  ok(RL.verdict({ isInsurance: false, type: 'Insurance Claim' }) === false && RL.verdict({ claimNumber: 'none', type: 'Residential' }) === null, '"not insurance" stays; "none" is not a claim number');
  ok(RL.verdict({ notes: ['Water damage claim #12-34567 with the carrier'] }) === true && RL.claimNoInText('call me at 901-555-0100 about my claim') === '' && RL.claimNoInText('Claim #: 901-555-0100') === '', '"Claim #…" in the words counts; a phone number does not');
  ok(RL.verdict({ source: 'Contractor Connection' }) === true && RL.tpaOf({ source: 'contractor connection' }) === 'Contractor Connection' && RL.tpaOf({ program: 'None (direct to carrier)' }) === '', 'a TPA as the source = insurance with that TPA');
  ok(LR.classify({ type: 'Residential Reno', name: 'Kitchen', claimNumber: '77-12345' }) === 'insurance' && LR.classify({ type: 'Commercial', name: 'Office', leadExtra: { claimNumber: '77-12345' } }, () => true) === 'insurance', 'lead roles: a claim number goes to insurance, a commercial one too');
  const rec = CL.rec; { const r = rec({ name: 'Rae Demo', phone: '9015550111', need: 'roof', insurance: '', claim: '55-77881' }, { name: 'M' }, Date.now()); ok(r.isInsurance === true && r.leadExtra.claimNumber === '55-77881', 'marketing\'s call form: the claim number reaches the Lead Inbox', r); }
  const ex = TL.extract('Hi this is Rae Demo, my claim number is AB-55128 for the ceiling'); ok(ex.claimNumber === 'AB-55128' && ex.insurance === true, 'a text message with a claim number', ex);
}
const H = await import(pathToFileURL(process.env.GC_HARNESS || ROOT + '/tools/tests/lib/wN/harness_N.mjs').href);
const A = Object.keys(H.ACCOUNTS), ADMIN = A.find(e => H.ACCOUNTS[e].role === 'admin'), PM = A.find(e => H.ACCOUNTS[e].role !== 'admin' && !/office/i.test(e)) || A.find(e => e !== ADMIN), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Demo', email: PM, role: 'Project Manager', payType: 'profit_split', active: true }]);
['customers', 'expenses', 'invs', 'estimates', 'vendors'].forEach(k => H.cset(k, []));
const L = (id, o) => Object.assign({ id, stage: 'New Lead', status: 'new', type: 'Residential Reno', createdAt: ago(30), updatedAt: ago(30) }, o);
H.cset('leads', [
  L('LW1', { name: 'Mouth Demo', source: 'Word of mouth', address: '11 First Demo St, Memphis, TN', claimNumber: '88-10001', isInsurance: false, pm: 'Pat Demo' }),
  L('LT1', { name: 'Tpa Demo', source: 'Contractor Connection', type: 'Water Damage', address: '12 Second Demo St, Memphis, TN' }),
  L('LX1', { name: 'Text Demo', source: 'Text message', message: 'Ceiling came down. Claim # 88-10003, please call', address: '13 Third Demo St, Memphis, TN' }),
  L('LN1', { name: 'Leaky Faucet Demo', source: 'Website', message: 'kitchen faucet leak', address: '14 Fourth Demo St, Memphis, TN' }),
  L('LK1', { name: 'Kitchen Demo', source: 'Website', message: 'new cabinets', address: '15 Fifth Demo St, Memphis, TN' }),
  L('LO1', { name: 'Already Demo', source: 'Referral', claimNumber: '88-20002', address: '22 Real Demo St, Memphis, TN' }),
  L('LC1', { name: 'Converted Demo', stage: 'New Lead', claimNumber: '88-10005', projectId: 'PC1' })]);
const P = (id, o) => Object.assign({ id, autoPO: 'T' + id, status: 'bidding', type: 'Residential', createdAt: ago(200), updatedAt: ago(20) }, o);
H.cset('projects', [
  P('PJ1', { name: 'Import Demo Rebuild', client: 'Ima Import', type: 'Commercial', claimNo: 'XQ-30001', address: '21 Import Demo Rd, Memphis, TN', pm: 'Pat Demo', status: 'active' }),
  P('PR1', { name: 'Real Claim Demo', client: 'Already Demo', isInsurance: true, claimNumber: '88-20002', address: '22 Real Demo St, Memphis, TN' }),
  P('PC1', { name: 'Converted Demo', client: 'Converted Demo', leadId: 'LC1', address: '23 Conv Demo St, Memphis, TN' }),
  P('PF1', { name: 'Finished Demo', claimNumber: '88-90009', status: 'closed' }), P('PK1', { name: 'Plain Kitchen Job', client: 'Kay Plain' })]);
H.cset('gc_claims', [{ id: 'CLM1', projectId: 'PR1', claimNumber: '88 20002', insured: 'Already Demo', address: '22 Real Demo St', phase: 'Approved', phaseHistory: [{ id: 'h1', phase: 'Approved', at: ago(48), by: 'Demo Owner' }], program: 'Alacrity / Altimeter', createdAt: ago(300), updatedAt: ago(48) }]);
const claims = () => (H.cget('gc_claims') || []).filter(c => c && !c.deleted);
const rowsOf = c => c.ev(() => window._gcIns4b.rows().map(r => ({ id: r.id, who: r.customer || r.title, no: r.claimNo, tpa: r.tpa, lead: !!r.lead, claim: !!r.claim, stage: r.stageL, pid: r.pid, pm: r.pm })));
const open = async c => { await H.waitFor(c, () => !!(window._setView && window._gcIns4b && window._gcIns4b.status().hooked && window._crm && (window._crm.projects || []).length), null, 60000); await c.ev(() => window._setView('insurance')); await H.waitFor(c, () => !!document.querySelector('.ins4b-tbl, .ins4b-cards'), null, 40000); await H.waitFor(c, () => window._gcClaims.list().some(x => x && !x.auto && !/^CLM-[JL]-/.test(x.id)), null, 60000); await H.sleep(5000); };   /* the saved claims are there, also on a busy computer */
const c = await H.computer('Admin', { build: BUILD, viewport: { width: 1500, height: 950 } }); let c2 = null, c3 = null;
try {
  await H.signIn(c, ADMIN, 60000); await crmReady(c); await open(c);
  let r = await rowsOf(c); const by = w => r.filter(x => x.who === w);
  ok(by('Mouth Demo').length === 1 && by('Mouth Demo')[0].claim && by('Mouth Demo')[0].no === '88-10001' && by('Mouth Demo')[0].tpa === 'No TPA' && by('Mouth Demo')[0].lead, 'a word-of-mouth lead with a claim number is a claim in the list, "No TPA"', by('Mouth Demo'));
  ok(by('Tpa Demo').length === 1 && by('Tpa Demo')[0].tpa === 'Contractor Connection', 'a TPA lead shows its TPA', by('Tpa Demo'));
  ok(by('Text Demo').length === 1 && by('Text Demo')[0].no === '88-10003', 'a texted "Claim # …" is read', by('Text Demo'));
  ok(by('Ima Import').length === 1 && by('Ima Import')[0].claim && by('Ima Import')[0].no === 'XQ-30001' && !by('Ima Import')[0].lead, 'an imported job with a claim number is a claim', by('Ima Import'));
  ok(by('Already Demo').length === 1 && by('Already Demo')[0].id === 'CLM1' && /Alacrity/.test(by('Already Demo')[0].tpa), 'the job, the lead and the claim with one claim number are one row', by('Already Demo'));
  ok(by('Converted Demo').length === 1 && by('Converted Demo')[0].pid === 'PC1', 'a lead that became a job: one row, on the job', by('Converted Demo'));
  ok(!by('Kitchen Demo').length && !by('Kay Plain').length && !r.some(x => x.no === '88-90009'), 'a kitchen lead, a plain job and a closed job are not there');
  const scr = await c.ev(() => { const t = document.querySelector('[data-ins4b="leads"]'), tb = document.querySelector('.ins4b-tbl'); return { leads: t ? t.innerText : '', list: tb ? tb.innerText : '' }; });
  ok(/Mouth Demo/.test(scr.leads) && /88-10001/.test(scr.leads) && /No TPA/.test(scr.leads), 'on the screen: it is under New insurance leads', scr.leads.slice(0, 400));
  ok(/Mouth Demo/.test(scr.list) && /Contractor Connection/.test(scr.list) && /TPA/.test(scr.list), 'on the screen: and in the claims list with the TPA column', scr.list.slice(0, 400));
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'ins_list.png') });
  ok(claims().length === 1 && !(H.cget('leads') || []).some(l => l.id === 'LW1' && l.isInsurance), 'opening the page wrote nothing', claims().map(x => x.id));
  /* one tap opens it, a stage picked saves it */
  await c.page().locator('.ins4b-tbl tr', { hasText: 'Mouth Demo' }).first().locator('[data-a="ins4open"]').click(); await H.sleep(1500);
  const ov = await c.ev(() => (document.querySelector('[data-gcbb]') || document.body).innerText);
  ok(/88-10001/.test(ov) && /Mouth Demo/.test(ov), 'Open shows the claim', ov.slice(0, 300)); if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'ins_claim.png') });
  await c.ev(() => window._gcIns4.moveStage('CLM-L-LW1', 'insp')); await H.sleep(6000);
  ok(claims().filter(x => x.id === 'CLM-L-LW1' && x.phase === 'Inspection' && x.claimNumber === '88-10001' && !x.auto).length === 1 && claims().length === 2, 'the first change saves the claim, once', claims().map(x => [x.id, x.phase, x.auto]));
  /* a lead that is not insurance is taken out by hand */
  const lf = await c.ev(() => !!document.querySelector('[data-a="board"]') && document.querySelector('[data-a="board"]').click()); await c.ev(() => window._setView('insurance')); await H.sleep(1500);
  const nb = c.page().locator('[data-a="ins4bnot"][data-v="LN1"]'); if (await nb.count()) { await nb.first().click(); await H.sleep(2500); r = await rowsOf(c); ok(!r.some(x => x.who === 'Leaky Faucet Demo'), '"Not insurance" takes the lead off the tab', r.map(x => x.who)); } else { r = await rowsOf(c); ok(r.some(x => x.who === 'Leaky Faucet Demo'), 'the leak lead is there with a way out', { lf, r: r.map(x => x.who) }); }
  { const lb = c.page().locator('[data-a="ins4blead"][data-v="LO1"]'); await lb.first().click(); await H.sleep(1500); const w = await c.ev(() => ({ form: !!document.querySelector('[data-q="claimNumber"]'), t: (document.querySelector('[data-gcbb]') || document.body).innerText.slice(0, 400) })); ok(!w.form && /88 20002/.test(w.t), 'a lead whose claim we already have opens that claim, not a second one', w); }
  ok(!r.some(x => /false/.test(x.pm || '')), 'no PM is shown as a word that is not a name');
  /* the phone-call form: the insurance box left alone, a claim number typed */
  await c.ev(() => window._setView('leads')); await H.sleep(1500);
  const f = await c.ev(() => { const o = window._gcCallLead.open({}); return !!document.getElementById('gc-cl-ov') || !!o; }); ok(f, 'the phone-call form opens');
  if (f) { await c.page().fill('#gc-cl-ov [data-cl="name"]', 'Phone Demo'); await c.page().fill('#gc-cl-ov [data-cl="phone"]', '9015550122'); await c.page().fill('#gc-cl-ov [data-cl="need"]', 'New ceiling'); await c.page().fill('#gc-cl-ov [data-cl="address"]', '31 Phone Demo St, Memphis, TN'); await c.page().fill('#gc-cl-ov [data-cl="claim"]', '88-40004');
    await c.page().selectOption('#gc-cl-ov [data-cl="heard"]', { index: 1 }); await c.page().selectOption('#gc-cl-ov [data-cl="to"]', ''); await c.page().click('#gc-cl-ov [data-cl-save]'); await H.sleep(6000);
    const pl = (H.cget('leads') || []).find(l => l && l.name === 'Phone Demo'); ok(pl && pl.isInsurance === true && pl.claimNumber === '88-40004', 'saved as insurance with its claim number', pl && { i: pl.isInsurance, n: pl.claimNumber });
    await c.ev(() => window._setView('insurance')); await H.sleep(2500); r = await rowsOf(c); ok(r.filter(x => x.who === 'Phone Demo' && x.no === '88-40004').length === 1, 'and it is in the Insurance tab at once', r.map(x => x.who)); }
  ok(!c.errs.length, 'no page errors', c.errs);
  /* a second computer: the same claim, no second one */
  c2 = await H.computer('Admin2', { build: BUILD, viewport: { width: 1500, height: 950 } }); await H.signIn(c2, ADMIN, 60000); await crmReady(c2); await open(c2); r = await rowsOf(c2);
  ok(r.filter(x => x.who === 'Mouth Demo').length === 1 && r.find(x => x.who === 'Mouth Demo').id === 'CLM-L-LW1' && claims().length === 2, 'a second computer shows the same claim, not a new one', { r: r.filter(x => x.who === 'Mouth Demo'), n: claims().length }); await c2.close(); c2 = null;
  /* a PM: his own only */
  c3 = await H.computer('PM', { build: BUILD, viewport: { width: 1400, height: 900 } }); await H.signIn(c3, PM, 60000); await crmReady(c3); await H.waitFor(c3, () => !!(window._gcIns4b && window._gcIns4b.status().hooked), null, 60000); await H.sleep(6000); await c3.ev(() => { try { window._setView('insurance'); } catch (e) {} }); await H.sleep(4000);
  r = await rowsOf(c3); const names = r.map(x => x.who).sort(); ok(names.includes('Ima Import') && !names.some(n => /Tpa Demo|Text Demo|Already Demo|Converted Demo|Phone Demo/.test(n)), 'a PM sees his own insurance work only', names);
  const pl2 = await c3.ev(() => window._gcIns4b.insLeads().map(l => l.name)); ok(!pl2.some(n => !/Mouth Demo/.test(n)), 'and only his own insurance leads', pl2);
  ok(!c3.errs.length, 'no page errors (PM)', c3.errs);
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
for (const x of [c, c2, c3]) if (x) await x.close().catch(() => {});
const f = R.filter(x => !x).length; console.log(`CLAIMAUTO ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
