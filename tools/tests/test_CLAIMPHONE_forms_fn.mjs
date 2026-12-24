// test_CLAIMPHONE_forms_fn.mjs [root] — whose phone and e-mail is it? The usual ways a claim e-mail is written (one line, columns, a table, forwarded,
// several phones, a signature …) through the REAL rules, the real lead (claim-lead.js) and the claim's own "Review & apply" facts. The insured's number
// must never be written down as the adjuster's or the other way round. The customer's phone is filled in only from a form line that says so ("Insured
// phone:") and only when the reader says the same; else the lead asks "Which number is the customer's?" with the numbers. Made-up people, no network.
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
  return { r, facts, phone: d(f && f.phone), email: f ? f.email : '', name: f ? f.name : '', ask: ((o && o.leadExtra.phoneAsk) || []).map(x => d(x.v)), notes: o ? o.notes : [], adj: (o ? o.notes : []).filter(x => /^Adjuster:/.test(x)).join(' ') };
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
  if (L.phone) bad.push('a phone without the reader ' + L.phone); if (w.c && L.ask[0] !== d(w.c)) bad.push('her number is not the first button ' + L.ask); if (w.a && w.a !== w.c && L.ask.includes(d(w.a))) bad.push('the adjuster offered'); if ((L.email || '') !== (w.cm || '')) bad.push('customer e-mail ' + L.email);
  if (d(L.facts.adjuster_phone) !== d(w.a)) bad.push('adjuster phone ' + L.facts.adjuster_phone); if ((L.facts.adjuster_email || '') !== (w.am || '')) bad.push('adjuster e-mail ' + L.facts.adjuster_email); if (d(L.facts.desk_adjuster_phone) !== d(w.dk)) bad.push('desk ' + L.facts.desk_adjuster_phone);
  if (w.c && w.a !== w.c && L.adj.includes(w.c)) bad.push('the insured\'s phone in the adjuster note'); if (w.name && L.name !== 'Cora Claimwell') bad.push('name ' + L.name);
  if (w.ask && !L.ask.includes(d(w.ask)) && !(w.askor && all.includes(w.ask))) bad.push('not asked: ' + w.ask); if (L.ask.length && !all.includes('Which number is the customer’s?')) bad.push('no question in the note'); if (w.other && !all.includes(w.other)) bad.push('the other phone is not said');
  ok(name, L.r.made || !(w.c || w.ask) ? !bad.length : /insured name, phone/.test(L.r.why) ? !bad.filter(b => !/asked|not said|first button/.test(b)).length : false, [bad, L.r.why, L.notes]);
}
console.log('with the reader\'s answer');
{ const t = 'New claim assignment. Insured: Cora Claimwell\nPhone: ' + C + '\nEmail: ' + CM, L = await lead('New assignment', t, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: C, insured_email: CM });
  ok('the rules do not fill the adjuster with her phone; a number under her name is a button', !L.phone && L.ask.join() === d(C) && !L.facts.adjuster_phone && !L.adj, L);
  const M = await lead('New assignment', t + '\nAdjuster: Al Adjust\nPhone: ' + A, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: A, adjuster_phone: C });
  ok('the reader and the headings do not agree: the number is nobody\'s, a person is asked about both', !M.phone && !M.facts.adjuster_phone && [C, A].every(v => M.ask.includes(d(v))), [M.phone, M.notes]);
  const say = (b, p, x) => lead('New assignment', 'New claim assignment.\n' + b, Object.assign({ mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: p }, x));
  const SURE = ['Insured: Cora Claimwell\nInsured Phone: ' + C, "Insured's cell: " + C + '\nAdjuster phone: ' + A, 'POLICYHOLDER PHONE #: (901) 555-0251', 'Homeowner mobile phone: ' + C + ' (cell)', '| Insured phone | ' + C + ' |', 'Name: Cora | Insured phone: ' + C + ' | Loss: fire', 'Customer contact number: ' + C], off = [];
  for (const b of SURE) { const L = await say(b, C); if (L.phone !== d(C) || L.ask.length) off.push([b, L.phone, L.ask]); const N = await say(b, ''); if (N.phone || !N.ask.includes(d(C))) off.push(['reader silent', b, N.phone, N.ask]); const O = await say(b, A); if (O.phone || !O.ask.includes(d(C))) off.push(['reader says another', b, O.phone, O.ask]); }
  ok('a form line that says so and the reader says the same: filled in; else asked', !off.length, off);
  const NOT = ['Insured phone: ' + C + ' ext 2204', 'Insured phone: ' + C + ' / ' + A, 'Insured phone: ' + C + '\n(this is my number, not hers)', 'Insured office phone: ' + C, 'Insured direct phone: ' + C, 'Insured phone: ' + C + '\n\nThanks,\nAl Adjust\n' + C, 'Insured phone: ' + C + '\nCarrier phone: ' + C, 'Insured phone: ' + C + ' - Al at Sample Mutual', 'Insured phone: TBD (' + C + ' desk)', 'I have the insured phone: ' + C, 'Insured: Cora Claimwell\nPhone: ' + C], no = [];
  for (const b of NOT) { const L = await say(b, C); if (L.phone || !L.ask.includes(d(C))) no.push([b, L.phone, L.ask]); } ok(NOT.length + ' lines that only look like it: asked, although the reader is sure', !no.length, no); }
/* the other way round: the adjuster's (a tenant's, a rep's) phone after the insured's name. It must never become the customer's: his number gets the welcome text */
console.log('never somebody else\'s number as the customer\'s');
{ const F=[
['insured name, then adjuster word without colon','Insured: Cora Claimwell\nAdjuster Al Adjust\n'+A],
['insured heading, mail signed by adjuster without title','Insured: Cora Claimwell\nLoss address: 48 Sample Ct, Memphis, TN 38104\nKitchen fire.\n\nAl Adjust\n'+A],
['same, no blank line','Insured: Cora Claimwell\nAl Adjust\nSample Mutual\n'+A],
['signature Thanks Al (first name only)','Insured: Cora Claimwell\nLoss: kitchen fire\n\nThanks Al\n'+A],
['signature "Thank you!!" line','Insured: Cora Claimwell\n48 Sample Ct\n\nThank you!!\nAl Adjust\n'+A],
['signature "Have a great day"','Insured: Cora Claimwell\n\nHave a great day,\nAl Adjust\nCell: '+A],
['signature "Sent from my iPhone"','Insured: Cora Claimwell\nPhone:\n\nSent from my iPhone\n'+A],
['insured phone left empty, adjuster under it','Insured: Cora Claimwell\nInsured Phone:\nAdjuster Phone: '+A],
['insured phone empty, next label Phone of the rep','Insured: Cora Claimwell\nPhone: \nRep: Al Adjust\nPhone: '+A],
['claims rep','Insured: Cora Claimwell\nAssigned to: Al Adjust\nPhone: '+A],
['handler word','Insured: Cora Claimwell\nHandler: Al Adjust\nPhone: '+A],
['assigned adjuster on a line, phone below w/o label','Insured: Cora Claimwell\nAssigned Adjuster - Al Adjust\n'+A],
['Adj abbreviation','Insured: Cora Claimwell\nAdj: Al Adjust '+A],
['IA abbreviation','Insured: Cora Claimwell\nIA: Al Adjust\nPhone: '+A],
['Desk Adj','Insured: Cora Claimwell\nDesk Adj. Al Adjust\nPhone: '+A],
['Team lead','Insured: Cora Claimwell\nTeam Lead: Al Adjust\nPhone: '+A],
['insured adjuster in one heading','Insured\'s Adjuster: Al Adjust\nPhone: '+A],
['insured\'s adjuster phone','Insured: Cora Claimwell\nInsured\'s adjuster phone: '+A],
['homeowner insurance adjuster','Homeowner insurance adjuster: Al Adjust\nPhone: '+A],
['customer adjuster','Customer: Cora Claimwell\nCustomer adjuster: Al Adjust, '+A],
['call me before the insured','Please call me before you contact the insured: '+A],
['insured can reach me','The insured can reach me at '+A],
['insured was told to call','I told the insured to call '+A],
['insured has my cell','The insured has my cell '+A],
['have the insured call','Have the insured call '+A+' to file the contents list.'],
['insured should call the desk','The insured should call our office at '+A],
['ask insured to contact claims at','Please ask the insured to contact claims at '+A],
['insured represented','The insured is represented. Contact '+A],
['insured does not answer','Insured does not answer. Use '+A],
['contact for the insured is their adjuster','Contact for the insured: Al Adjust, adjuster, '+A],
['columns, only adjuster has phone (spaces)','Insured: Cora Claimwell          Adjuster: Al Adjust\nPhone:                            Phone: '+A],
['columns, insured phone empty web mail','Insured: Cora Claimwell Adjuster: Al Adjust\nPhone: Phone: '+A],
['columns with emails, one phone','Insured: Cora Claimwell          Adjuster: Al Adjust\nEmail: '+CM+'         Email: '+AM+'\nPhone: '+A],
['table row empty cell','| Role | Name | Phone |\n| Insured | Cora Claimwell | |\n| Adjuster | Al Adjust | '+A+' |'],
['table column empty cell','| | Insured | Adjuster |\n| Phone | | '+A+' |'],
['tab table column empty cell','\tInsured\tAdjuster\nPhone\t\t'+A],
['table spaces lost','Insured Adjuster\nCora Claimwell Al Adjust\n'+A],
['reply above old mail','Insured: Cora Claimwell\n\nCall me, '+A+'\n\nFrom: x\nInsured: Cora Claimwell'],
['html list','• Insured: Cora Claimwell\n• Loss: fire\n• Phone: '+A+' (Al Adjust, State Sample)'],
['name + company of adjuster in brackets','Insured: Cora Claimwell\nPhone: '+A+' - Al at Sample Mutual'],
['phone comment "mine"','Insured: Cora Claimwell\nPhone: '+A+' (mine)'],
['phone comment "my direct line"','Insured: Cora Claimwell\nPhone: '+A+' that is my direct line'],
['phone "(adj)"','Insured: Cora Claimwell\nPhone: '+A+' (adj)'],
['phone "carrier"','Insured: Cora Claimwell\nPhone: '+A+' (carrier rep)'],
['agent','Insured: Cora Claimwell\nAgent: Al Adjust\nPhone: '+A],
['spouse','Insured: Cora Claimwell\nHusband: Joe\nPhone: '+Z],
['tenant','Insured: Cora Claimwell\nTenant Joe Renter\nPhone: '+Z],
['same family name','Insured: Al Claimwell\nAdjuster: Al Adjust\nPlease call Al at '+A],
['insured = carrier word','Insured by: Sample Mutual\nPhone: '+A],
['insured by carrier line','Home is insured by Sample Mutual, '+A],
['customer service','Customer: Cora Claimwell\nCustomer service: '+A],
['claimant rep','Claimant: Cora Claimwell\nClaimant rep: Al Adjust '+A],
['insured contact is adjuster','Insured Contact: Al Adjust (adjuster) '+A],
['Spanish','Asegurado: Cora Claimwell\nAjustador: Al Adjust\nTelefono: '+A],
['two mails glued','Insured: Cora Claimwell\nPhone: see below\nRegards\nAl\n'+A],
['Owner heading','Owner: Cora Claimwell\nAdjuster: Al Adjust\nPhone: '+A+'\nOwner phone: '+C],
['adj phone first, insured after w/o label','Adjuster: Al Adjust\nPhone: '+A+'\nCora Claimwell\nPhone: '+C],
['Contact below adjuster','Adjuster: Al Adjust\nContact: Cora Claimwell\nPhone: '+C],
['bracket note on next line','Insured: Cora Claimwell\nPhone: '+A+'\n(this is my number, not hers)'],
['Phone (adjuster)','Insured: Cora Claimwell\nPhone (adjuster): '+A],
['Phone # for questions','Insured: Cora Claimwell\nQuestions? '+A],
['Office phone','Insured: Cora Claimwell\nOffice: '+A],
['Office phone 2','Insured: Cora Claimwell\nOffice Phone: '+A],
['Direct','Insured: Cora Claimwell\nDirect: '+A],
['Claim office','Insured: Cora Claimwell\nClaims Phone: '+A],
['Fax','Insured: Cora Claimwell\nFax: '+A],
['Text me','Insured: Cora Claimwell\nText: '+A],
['policy lines then phone','Insured: Cora Claimwell\nPolicy: HO-3\nCarrier: State Sample\nPhone: '+A],
['company then phone','Insured: Cora Claimwell\nState Sample Insurance\nPhone: '+A],
['company Co. ','Insured: Cora Claimwell\nSample Mutual\n'+A],
['Reported by','Insured: Cora Claimwell\nReported by: Al Adjust\nPhone: '+A],
['Caller','Insured: Cora Claimwell\nCaller: Al Adjust '+A],
['24h line','Insured: Cora Claimwell\n24 hour line: '+A],
['after claim no','Insured: Cora Claimwell\nClaim: 44-1234\n'+A],
['ext','Insured: Cora Claimwell\nPhone: '+A+' ext 2204'],
['ext x','Insured: Cora Claimwell\nPhone: '+A+' x2204'],
['before number: adj on same line','Insured: Cora Claimwell / Al '+A],
['comma','Insured: Cora Claimwell, adjuster Al, '+A],
['dash','Insured - Cora Claimwell - Al Adjust - '+A],
['same first name adjuster','Insured: Cora Claimwell\nCora Adjust\nPhone: '+A],
['same last name adjuster','Insured: Cora Claimwell\nJim Claimwell, State Sample\nPhone: '+A],
['lower case mail','insured cora claimwell\nal adjust state sample\n'+A],
['caps','INSURED: CORA CLAIMWELL\nAL ADJUST\n'+A],
['insured contact #','Insured contact number is not known, use mine '+A],
['no phone for insured','Insured phone: unknown, call '+A],
['none','Insured Phone: N/A\n'+A],
['tba','Insured Phone: TBD ('+A+' desk)'],
['two numbers in one cell','Insured Phone: '+C+' / '+A],
['two numbers second adj','Insured: Cora Claimwell\nPhone: '+C+'\nPhone: '+A],
['Owner word in address','Owner occupied, call '+A],
['Homeowners policy','Homeowners policy HO-3\nPhone: '+A],
['customer care','Customer care '+A],
['client = carrier','Client: State Sample\nPhone: '+A],
['forward header','From: Al Adjust\nTo: claims\nInsured: Cora Claimwell\nCell: '+A],
['p: style','Insured: Cora Claimwell\nAl Adjust | P: '+A+' | F: '+Z],
['address then adjuster','Insured: Cora Claimwell\n48 Sample Ct, Memphis, TN 38104\nAl\n'+A],
['OK1','Insured: Cora Claimwell\nPhone: '+C],
['OK2','Insured Phone: '+C+' (cell)'],
['OK3','Insured: Cora Claimwell '+C],
['OK4','Homeowner: Cora Claimwell\n48 Sample Ct\nMemphis, TN 38104\nCell: '+C],
['OK5','Insured: Cora Claimwell\nHome: '+C+'\nEmail: '+CM+'\n\nAl Adjust\nAdjuster\n'+A],
];
  const MORE = [['the next sentence says whose', 'Insured: Cora Claimwell\nPhone: ' + A + '. That is my cell.'], ['company under his name', 'Insured: Cora Claimwell\nSample Mutual\nPhone: ' + A], ['the number of a person by name', 'Insured: Cora Claimwell, call Al on ' + A], ['the husband', 'Insured: Cora Claimwell (husband Joe ' + Z + ')'], ['adjuster in the same line without a colon', 'Insured: Cora Claimwell, adjuster Al Adjust ' + A]];
  for (const half of ['no reader', 'the reader is right', 'the reader is wrong']) { const bad = [], lost = []; for (const [n, b] of F.concat(MORE)) { const L = await lead('New assignment', 'New claim assignment.\n' + b, half === 'no reader' ? undefined : { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: half === 'the reader is wrong' ? (b.includes(A) ? A : Z) : b.includes(C) ? C : '', adjuster_name: 'Al Adjust', adjuster_phone: half === 'the reader is wrong' ? '' : b.includes(A) ? A : '' });
      if ((b.includes(A) && L.phone === d(A)) || L.phone === d(Z) || (half === 'no reader' && L.phone) || [L.facts.adjuster_phone, L.facts.desk_adjuster_phone].some(x => d(x) === d(C))) bad.push(n); if (L.notes.length && n !== 'Fax' && ![A, C, Z].filter(v => b.includes(v)).every(v => JSON.stringify([L.phone, L.ask, L.notes]).replace(/[^\d]/g, '').includes(d(v)))) lost.push(n); }
    ok((F.length + MORE.length) + ' mails, ' + half + ': none', !bad.length, bad); ok('and no number is lost, ' + half + ': it is on the lead or in its note', !lost.length, lost); }
  const near = [['Insured: Cora Claimwell, ' + C + ', 48 Sample Ct, Memphis, TN 38104'], ['Insured: Cora Claimwell, 48 Sample Ct, Memphis, TN 38104, ' + C + '. Loss: kitchen fire.'], ['Insured\nCora Claimwell\n48 Sample Ct\nMemphis, TN 38104\n' + C], ['Insured: Cora Claimwell\nCell: ' + C + ' (best after 5 pm)'], ['Policyholder: Cora Claimwell | Phone: ' + C + ' | Loss: fire'], ['The insured, Cora Claimwell, can be reached at ' + C + '.'], ['Insured Phone: ' + C + ' Email: ' + CM], ['Insured: Cora Claimwell - ' + C + ', adjuster: Al Adjust ' + A], ['Insured: Cora Claimwell\nLoss: kitchen fire\nDate of loss: 12/20/2026\nPhone: ' + C]], off = [];
  for (const [b] of near) { const L = await lead('New assignment', 'New claim assignment.\n' + b); if (L.phone || L.ask[0] !== d(C)) off.push([b, L.phone, L.ask]); } ok('the customer\'s own number is the first button in the usual ways', !off.length, off);
  const H = await lead('Fire at my house', 'Hi, we had a kitchen fire and need help. This is a new claim. Please call me at ' + C + '.\n\nThanks,\nCora Claimwell\n' + C, { mail_kind: 'new_assignment', insured_name: 'Cora Claimwell', insured_phone: C }); ok('the customer writes himself: his number is a button', !H.phone && H.ask.join() === d(C), H.notes); }
console.log('an e-mail about a claim we already have (its adjuster box)');
{ const r = X.ruleClaimFacts('Claim WPTH77001 update', 'Hello,\nthe homeowner Cora Claimwell can be reached at ' + C + '. The estimate is approved.\n\nThanks,\nAl Adjust\nField Adjuster\nPhone: ' + A + '\n' + AM);
  ok('only the adjuster\'s own number is offered for his box', d(r.adjuster_phone) === d(A) && r.adjuster_email === AM && d(r.insured_phone) === d(C), r);
  const q = X.ruleClaimFacts('Claim WPTH77001 update', 'Please call the insured at ' + C + ' to schedule.\nPhone: ' + Z); ok('no adjuster in the e-mail: nothing for his box', !q.adjuster_phone && !q.desk_adjuster_phone, q);
  const g = X.ruleClaimFacts('Re: Claim WPTH77001', 'Adjuster: Al Adjust\nPhone: ' + A + '\n\nOn Mon, Jan 5, 2027 at 9:00 AM Pat wrote:\n> Thanks,\n> Pat Sample\n> GrayCo Construction Services\n> Cell: ' + Z); ok('our own signature in the reply is nobody\'s phone', d(g.adjuster_phone) === d(A) && !JSON.stringify(g).includes(Z), g); }
console.log('\nCLAIMPHONE forms: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
