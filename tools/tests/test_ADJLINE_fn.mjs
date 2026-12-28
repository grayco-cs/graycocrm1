/* A claim came to claims@ and the adjuster was written in the e-mail on one line ("Adjuster: Ada Adjuster 901-555-0177"). The CRM wrote its own clean line under it, but the claim page
   showed no adjuster: only the first "Adjuster:" line was looked at. And with the e-mail reader off, "Carrier: Example Mutual" was in the e-mail and the claim still asked for it.
   Run from the repo root: node tools/tests/test_ADJLINE_fn.mjs <repo folder> */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || '.'), req = createRequire(path.join(ROOT, 'x.js')); let ok = 0, bad = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('ok  ', n); } else { bad++; console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); } };
const MAIL = 'New claim assignment.\nInsured: Dana Sample\nPhone: 901-555-0251\nLoss address: 41 Example Oak Dr, Memphis, TN 38117\nClaim number: SMP-26-004417\nCarrier: Example Mutual\nDate of loss: 12/28/2026\nAdjuster: Ada Adjuster 901-555-0177';
const OURS = '\nAdjuster: Ada Adjuster · 901-555-0177 · ada@carrier-example.com\nGiven to the insurance PM.';
const A = req(path.join(ROOT, 'netlify/functions/_lib/insrule.js'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), at = html.indexOf('var GC_INSRULE'), src = html.slice(at, html.indexOf('W._gcInsRule = R', at)), fn = src.slice(src.indexOf('function adjOf(r){'), src.indexOf('/* what the job made from a claim lead'));
const node = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/insrule.js'), 'utf8'), fn2 = node.slice(node.indexOf('function adjOf(r){'), node.indexOf('/* what the job made from a claim lead'));
T('the page and the server have the same rule, word for word', fn.length > 200 && fn === fn2);
let r = A.adjOf({ claimNumber: 'SMP-26-004417', scope: MAIL, notes: MAIL + OURS });
T('the adjuster is found: name, phone and e-mail', r.name === 'Ada Adjuster' && /555-0177/.test(r.phone) && r.email === 'ada@carrier-example.com', r);
r = A.adjOf({ claimNumber: 'X-1', message: 'Adjuster: Ada Adjuster\nAdjuster phone: 901-555-0177', notes: 'x' + OURS });
T('a line with only the name does not hide the full line', r.name === 'Ada Adjuster' && /555-0177/.test(r.phone), r);
r = A.adjOf({ claimNumber: 'X-1', scope: MAIL });
T('the phone is taken even when it stands right behind the name', r.name === 'Ada Adjuster' && /901-555-0177/.test(r.phone), r);
r = A.adjOf({ claimNumber: 'X-1', notes: 'Adjuster: called twice, no answer, very rude on the phone' });
T('a remark is still not an adjuster', !r.name && !r.phone && !r.email, r);
r = A.adjOf({ claimNumber: 'X-1', notes: 'Adjuster: will not pay, call 901-555-0177 again' });
T('words around a number are never shown as a name', !r.name, r);
r = A.adjOf({ claimNumber: 'X-1', adjusterName: 'Bo Other', notes: OURS });
T('what a person typed in the box stays', r.name === 'Bo Other' && !r.phone, r);
const F = req(path.join(ROOT, 'netlify/functions/_lib/claim-lead.js')).insuredFacts;
T('the insurance company is read from the e-mail when the reader is off', F({ subject: 'New assignment', text: MAIL }, {}).carrier === 'Example Mutual', F({ subject: 'New assignment', text: MAIL }, {}).carrier);
T('the reader’s answer wins', F({ subject: 'x', text: MAIL }, { carrier: 'Sample Farm' }).carrier === 'Sample Farm');
T('a phone or mail line is not an insurance company', !F({ subject: 'x', text: 'Carrier: 901-555-0177\nInsurance company phone: 901-555-0100\nCarrier: ada@carrier-example.com' }, {}).carrier, F({ subject: 'x', text: 'Carrier: 901-555-0177' }, {}).carrier);
console.log('ADJLINE_fn: ' + ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
