// test_CLAIMPHONE_forms_fn.mjs [root] — whose phone and e-mail is it? The usual ways a claim e-mail is written (one line, columns, a table, forwarded,
// several phones, a signature …) through the REAL rules, the real lead (claim-lead.js) and the claim's own "Review & apply" facts. The insured's number
// must never be written down as the adjuster's or the other way round; an unclear one is a question on the lead. Made-up people, no network.
import path from 'path'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || '.'), req = createRequire(path.join(ROOT, 'x.js')), FN = ROOT + '/netlify/functions/_lib/';
globalThis.fetch = async u => { throw new Error('no network in this test: ' + u); };
const X = req(FN + 'x12.js'), CL = req(FN + 'claim-lead.js'); let pass = 0, fail = 0;
const ok = (m, c, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const d = v => String(v || '').replace(/\D/g, '').slice(-10), C = '901-555-0251', A = '901-555-0377', Z = '901-555-0999', CM = 'cora@example.test', AM = 'al.adjust@example.com';
async function lead(subject, text, ai){
  const rules = X.ruleClaimFacts(subject, text), facts = Object.assign(X.mergeFacts(ai || {}, rules), { ok: true, ai: !!ai }); let f = null, o = null;
  const mail = { id: 'm1', from: { name: 'Intake Desk', email: 'intake@example.net' }, subject, text, date: '2026-12-24T15:00:00Z', headers: {}, files: [] };
  const r = await CL.newClaimLead({ kv: async () => null, L: { kvGet: async () => null, KV: 'a', KV_SET: 'b', kvCas: async () => {} }, WI: { fileLead: async (a, b) => { f = a; o = b; return { action: 'added', id: 'L1', rec: {} }; }, alertLead: async () => null } }, { mail, facts, match: {}, files: [], claims: [], projects: [], inboxId: 'IN-1' });
  return { r, facts, phone: d(f && f.phone), email: f ? f.email : '', name: f ? f.name : '', notes: o ? o.notes : [], adj: (o ? o.notes : []).filter(x => /^Adjuster:/.test(x)).join(' ') };
}
/* want: c / cm = the customer's phone and e-mail, a / am = the adjuster's, dk = the desk adjuster's phone, ask = asked on the lead */
const FORMS = [
  ['one under the other, the insured only', 'Insured: Cora Claimwell\nPhone: ' + C + '\nEmail: ' + CM + '\nLoss address: 48 Sample Ct, Memphis, TN 38104\nClaim number: WPTH77001', { c: C, cm: CM }],
  ['the insured, then the adjuster', 'Insured: Cora Claimwell\nPhone: ' + C + '\nEmail: ' + CM + '\nAdjuster: Al Adjust\nPhone: ' + A + '\nEmail: ' + AM, { c: C, cm: CM, a: A, am: AM }],
  ['the adjuster first, then the insured', 'Adjuster: Al Adjust\nOffice: ' + A + ' x204\nEmail: ' + AM + '\n\nPolicyholder: Cora Claimwell\nCell: ' + C + '\nE-mail: ' + CM, { c: C, cm: CM, a: A, am: AM }],
  ['all on one line', 'Insured: Cora Claimwell, ' + C + ', ' + CM + ' | Adjuster: Al Adjust, ' + A + ', ' + AM, { c: C, cm: CM, a: A, am: AM }],
  ['a label for each', 'Insured Name: Cora Claimwell\nInsured Phone: ' + C + '\nInsured Email: ' + CM + '\nAdjuster Name: Al Adjust\nAdjuster Phone: ' + A + '\nAdjuster Email: ' + AM, { c: C, cm: CM, a: A, am: AM }],
  ['two columns', 'Insured: Cora Claimwell          Adjuster: Al Adjust\nPhone: ' + C + '              Phone: ' + A + '\nEmail: ' + CM + '         Email: ' + AM, { c: C, cm: CM, a: A, am: AM }],
  ['two columns from a web mail (spaces gone)', 'Insured: Cora Claimwell Adjuster: Al Adjust\nPhone: ' + C + ' Phone: ' + A + '\nEmail: ' + CM + ' Email: ' + AM, { c: C, cm: CM, a: A, am: AM }],
  ['a table, a row for each person', '| Role | Name | Phone | Email |\n| Insured | Cora Claimwell | ' + C + ' | ' + CM + ' |\n| Adjuster | Al Adjust | ' + A + ' | ' + AM + ' |', { c: C, cm: CM, a: A, am: AM }],
  ['a table, a column for each person', '\tAdjuster\tInsured\nName\tAl Adjust\tCora Claimwell\nPhone\t' + A + '\t' + C + '\nEmail\t' + AM + '\t' + CM, { c: C, cm: CM, a: A, am: AM }],
  ['a table where only the insured has a phone', '| | Adjuster | Insured |\n| Phone | | ' + C + ' |', { c: C }],
  ['headings with blocks', 'INSURED INFORMATION\nName: Cora Claimwell\nAddress: 48 Sample Ct, Memphis, TN 38104\nHome: 901-555-0252\nCell: ' + C + '\nEmail: ' + CM + '\n\nCLAIM REPRESENTATIVE\nName: Al Adjust\nPhone: ' + A, { c: C, cm: CM, a: A, name: true }],
  ['forwarded, with the adjuster\'s signature', 'See below.\n\nThanks,\nIntake Desk\n' + Z + '\n\n---------- Forwarded message ---------\nFrom: Al Adjust <' + AM + '>\nTo: claims@grayco-cs.com\nSubject: assignment\n\n> Homeowner: Cora Claimwell\n> Phone: ' + C + '\n> Email: ' + CM + '\n>\n> Regards,\n> Al Adjust\n> Senior Claims Adjuster\n> Direct: ' + A, { c: C, cm: CM, a: A, ask: Z }],
  ['in sentences', 'Please call the insured, Cora Claimwell, at ' + C + '. Questions go to the adjuster Al Adjust at ' + A + '.', { c: C, a: A }],
  ['the word after the number', C + ' (insured)\n' + A + ' (adjuster)', { c: C, a: A }],
  ['field and desk adjuster', 'Insured: Cora Claimwell\nMobile: ' + C + '\nField Adjuster: Al Adjust\nPhone: ' + A + '\nDesk Adjuster: Dee Desk\nPhone: ' + Z, { c: C, a: A, dk: Z }],
  ['an examiner', 'Claimant: Cora Claimwell\nTel: (901) 555-0251\nExaminer: Al Adjust\nTel: (901) 555-0377', { c: C, a: A }],
  ['the TPA\'s own phone', 'TPA: Sample Network\nPhone: ' + Z + '\n\nInsured: Cora Claimwell\nPhone: ' + C, { c: C, other: Z }],
  ['the plain word "Contact"', 'Loss address: 48 Sample Ct, Memphis, TN 38104\nContact: Cora Claimwell\nPhone: ' + C, { c: C }],
  ['a fax and a number that is no phone', 'Insured: Cora Claimwell\nClaim number: 9015550888\nFax: ' + Z + '\nPhone: ' + C, { c: C }],
  ['the heading after a sentence', 'Kitchen fire, please schedule. Insured: Cora Claimwell\nPhone: ' + C + '\nEmail: ' + CM, { c: C, cm: CM }],
  ['a signature with a title and no thanks', 'Insured: Cora Claimwell\nPhone: ' + C + '\n\nAl Adjust\nProperty Claims Adjuster\nSample Mutual\n' + A + ' | ' + AM, { c: C, a: A, am: AM }],
  /* unclear: asked, never guessed */
  ['a phone without anybody', 'New loss at 48 Sample Ct, Memphis, TN 38104.\nPhone: ' + C, { ask: C }],
  ['a sentence under the insured', 'Insured: Cora Claimwell\nPhone: ' + C + '\nLoss address: 48 Sample Ct, Memphis, TN 38104\n\nPlease call me with questions at ' + Z, { c: C, ask: Z }],
  ['both named, one phone', 'Insured: Cora Claimwell Adjuster: Al Adjust\nPhone: ' + C, { ask: C }],
  ['the adjuster\'s block is over', 'Adjuster: Al Adjust\nLoss address: 48 Sample Ct, Memphis, TN 38104\nPhone: ' + C, { ask: C }],
  ['the property manager in between', 'Insured: Cora Claimwell\nProperty manager: Sue Sample\nPhone: ' + Z, { other: Z }],
  ['the insured writes herself, no reader', 'My roof is leaking after the storm, claim is open. Call me at ' + C + '.', { ask: C }],
  ['a firm\'s number after the insured\'s block', 'Insured: Cora Claimwell\nPhone: ' + C + '\n\nSample Intake Desk\nCrest Sample Network\nPhone: ' + Z, { c: C, ask: Z, askor: 1 }],
  ['the same number for both', 'Insured: Cora Claimwell\nPhone: ' + C + '\nAdjuster: Al Adjust\nPhone: ' + C, { ask: C }],
  ['the adjuster who asks to be called by the insured', 'The insured asked the adjuster to use ' + Z + ' for now.', { ask: Z }]
];
for (const [name, body, w] of FORMS) {
  const L = await lead('New assignment', 'New claim assignment.\n' + body), all = L.notes.join('\n'), bad = [];
  if (L.phone !== d(w.c)) bad.push('customer phone ' + L.phone); if ((L.email || '') !== (w.cm || '')) bad.push('customer e-mail ' + L.email);
  if (d(L.facts.adjuster_phone) !== d(w.a)) bad.push('adjuster phone ' + L.facts.adjuster_phone); if ((L.facts.adjuster_email || '') !== (w.am || '')) bad.push('adjuster e-mail ' + L.facts.adjuster_email); if (d(L.facts.desk_adjuster_phone) !== d(w.dk)) bad.push('desk ' + L.facts.desk_adjuster_phone);
  if (w.c && w.a !== w.c && L.adj.includes(w.c)) bad.push('the insured\'s phone in the adjuster note'); if (w.name && L.name !== 'Cora Claimwell') bad.push('name ' + L.name);
  const asked = L.notes.filter(x => /whose\?/.test(x)); if (w.askor && all.includes(w.ask)) {} else if (w.ask ? !(asked.length === 1 && asked[0].startsWith('Phone in the mail, whose? ' + w.ask)) : asked.length) bad.push('asked: ' + asked.join(' / ')); if (w.other && !all.includes(w.other)) bad.push('the other phone is not said');
  ok(name, L.r.made || !(w.c || w.ask) ? !bad.length : /insured name, phone/.test(L.r.why) ? !bad.filter(b => !/^asked|not said/.test(b)).length : false, [bad, L.r.why, L.notes]);
}
console.log('with the reader\'s answer');
{ const t = 'New claim assignment. Insured: Cora Claimwell\nPhone: ' + C + '\nEmail: ' + CM, L = await lead('New assignment', t, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: C, insured_email: CM });
  ok('the rules do not fill the adjuster with her phone', L.phone === d(C) && !L.facts.adjuster_phone && !L.adj, L);
  const M = await lead('New assignment', t + '\nAdjuster: Al Adjust\nPhone: ' + A, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: A, adjuster_phone: C });
  ok('the reader mixed the two up: the headings win', M.phone === d(C) && d(M.facts.adjuster_phone) === d(A), M.facts);
  const U = await lead('New assignment', 'New claim assignment for 48 Sample Ct.\nCora Claimwell\nPhone: ' + C, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: C });
  ok('the reader knows whose it is: no question', U.phone === d(C) && !U.notes.some(x => /whose/.test(x)), U.notes); }
console.log('an e-mail about a claim we already have (its adjuster box)');
{ const r = X.ruleClaimFacts('Claim WPTH77001 update', 'Hello,\nthe homeowner Cora Claimwell can be reached at ' + C + '. The estimate is approved.\n\nThanks,\nAl Adjust\nField Adjuster\nPhone: ' + A + '\n' + AM);
  ok('only the adjuster\'s own number is offered for his box', d(r.adjuster_phone) === d(A) && r.adjuster_email === AM && d(r.insured_phone) === d(C), r);
  const q = X.ruleClaimFacts('Claim WPTH77001 update', 'Please call the insured at ' + C + ' to schedule.\nPhone: ' + Z); ok('no adjuster in the e-mail: nothing for his box', !q.adjuster_phone && !q.desk_adjuster_phone, q);
  const g = X.ruleClaimFacts('Re: Claim WPTH77001', 'Adjuster: Al Adjust\nPhone: ' + A + '\n\nOn Mon, Jan 5, 2027 at 9:00 AM Pat wrote:\n> Thanks,\n> Pat Sample\n> GrayCo Construction Services\n> Cell: ' + Z); ok('our own signature in the reply is nobody\'s phone', d(g.adjuster_phone) === d(A) && !JSON.stringify(g).includes(Z), g); }
console.log('\nCLAIMPHONE forms: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
