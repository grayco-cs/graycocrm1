// test_MAILQUOTE_fn.mjs <build-dir> — patch MAILQUOTE (owner 12/3: "also be able to read basic emails quote when they just type things in
// like this"; the live Belltower "Bids received": "none of these are right"). Pure tests of netlify/functions/_lib/mailquote.js (the plain-text
// quote reader), _lib/subbids.js (GrayCo's own mail is never a bid; a staff forward stored before unforward is read again; job matching needs
// evidence) and _lib/emailbidread.js (a PDF-only bid is queued for the document reader). Made-up names, companies, phones and amounts only.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const MQ = require(path.join(BUILD, 'netlify/functions/_lib/mailquote.js'));
const SB = require(path.join(BUILD, 'netlify/functions/_lib/subbids.js'));
const EBR = require(path.join(BUILD, 'netlify/functions/_lib/emailbidread.js'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const rd = (t, o) => MQ.read(t, o);
const amts = q => q.items.map(i => i.amount);

/* 1 the owner's example (fake name / company / phone) */
const EX = `Per Building...

Unit A 8 Units Per Building
Unit B 4 Units Per Building

Cabinets and Installation: $41400
White Shaker w/ Pressed Wood Box Construction
Slab Drawer Front

Granite Tops: $32,956
Black Pearl
4" Splash
Undermount Stainless Kitchen Sink 50/50
Rectangle Undermount Porcelain Bowl In Bathrooms

Total Per Building: $74,356

Jane Sample
Sample Kitchen & Bath
(555)237-4759`;
const q1 = rd(EX);
ok('1a the example: items $41,400 + $32,956', JSON.stringify(amts(q1)) === '[41400,32956]', q1.items);
ok('1b total $74,356 STATED (not summed), per building, items add up (no flag)', q1.total === 74356 && q1.totalSource === 'stated' && q1.basis === 'per building' && !q1.mismatch, q1);
ok('1c trades Cabinets + Countertops', JSON.stringify(q1.trades) === '["Cabinets","Countertops"]', q1.trades);
ok('1d the lines under each price are its scope', q1.items[0].scope.join('|') === 'White Shaker w/ Pressed Wood Box Construction|Slab Drawer Front' && q1.items[1].scope.indexOf('Black Pearl') === 0 && q1.items[1].scope.join('|').indexOf('4" Splash') > 0, q1.items.map(i => i.scope));
ok('1e unit counts kept as counts, never multiplied (Unit A 8 per building, Unit B 4)', q1.quantities.length === 2 && q1.quantities[0].count === 8 && q1.quantities[0].per === 'per building' && q1.total === 74356, q1.quantities);
ok('1f the phone number is never money; bidder from the signature', !q1.items.some(i => i.amount === 5552374759 || i.amount === 2374759) && q1.bidder.name === 'Jane Sample' && q1.bidder.company === 'Sample Kitchen & Bath' && q1.bidder.phone === '(555)237-4759' && !q1.check, q1.bidder);
const v1 = MQ.view({ id: 'sbe_ex', sub: { email: 'office@samplekb.test', name: 'Office' }, subject: 'Pricing', text: EX });
ok('1g view: "$74,356 per building"; two trade rows (Cabinets $41,400, Countertops $32,956); bidder from the signature (generic mailbox)', v1.amountText === '$74,356 per building' && v1.rows.length === 2 && v1.rows[0].trade === 'Cabinets' && v1.rows[0].amount === 41400 && v1.rows[1].amount === 32956 && v1.bidder.name === 'Jane Sample', { a: v1.amountText, r: v1.rows, b: v1.bidder });

/* 2..20 other real-world styles */
const q2 = rd('Hi,\nOur price is $12,500 for drywall at the clubhouse.\nThanks,\nBob Demo');
ok('2 one-liner "Our price is $12,500 for drywall" → total 12,500, Drywall', q2.total === 12500 && q2.trades[0] === 'Drywall' && !q2.check, q2);
const q3 = rd('Labor $8k / Material $4,250\n\nPete Demo');
ok('3 "Labor $8k / Material $4,250" → 8,000 + 4,250, total SUMMED 12,250', JSON.stringify(amts(q3)) === '[8000,4250]' && q3.total === 12250 && q3.totalSource === 'summed', q3);
const q4 = rd('Item\tQty\tUnit\tTotal\nHang drywall\t1200 SF\t$1.10\t$1,320.00\nFinish drywall\t1200 SF\t$0.90\t$1,080.00\nTotal\t\t\t$2,400.00');
ok('4 a tab table: each row\'s last amount, stated total 2,400', JSON.stringify(amts(q4)) === '[1320,1080]' && q4.total === 2400 && q4.totalSource === 'stated', q4);
const q5 = rd('Buenas tardes,\nPintura interior: $9,800\nPrecio total: $9,800\nGracias\nJuan Demo');
ok('5 Spanish "Precio total" → 9,800 stated, Paint', q5.total === 9800 && q5.totalSource === 'stated' && q5.trades[0] === 'Paint', q5);
const q6 = rd('Base bid: $48,000\nAlt 1: Upgrade to 50 yr shingles add $3,200\nDeduct $1,500 if we reuse the drip edge\nExcludes: permits, rotten decking, gutters');
ok('6 alternates / deducts / exclusions apart from the base bid', q6.total === 48000 && q6.alternates.length === 2 && q6.alternates[1].kind === 'deduct' && q6.exclusions.join('|') === 'permits|rotten decking|gutters', q6);
const q7 = rd('Framing: $22,000\nTrusses: $9,400\nWindows: $6,150');
ok('7 no total → summed 37,550 (marked summed)', q7.total === 37550 && q7.totalSource === 'summed', q7);
const q8 = rd('Electrical rough: $10,000\nElectrical trim: $5,000\nTotal: $16,000');
ok('8 stated total ≠ the items → the stated total kept, flagged "items add to $15,000"', q8.total === 16000 && q8.mismatch && q8.mismatchText === 'items add to $15,000', q8);
const q9 = rd('Gutters - 41.4k installed');
ok('9 k-suffix "41.4k" → 41,400', q9.total === 41400, q9);
const q10 = rd('Insulation: 4,250.50\nBlown in attic R-38');
ok('10 decimals without $ "4,250.50" → 4,250.50; R-38 not money', q10.total === 4250.5 && q10.items.length === 1, q10);
const q11 = rd('Building 1: $40,000\nBuilding 2: $42,500\nTotal: $82,500\n6 buildings total in the project');
ok('11 several buildings: each line, stated total, the count kept (never multiplied)', JSON.stringify(amts(q11)) === '[40000,42500]' && q11.total === 82500 && q11.quantities.some(x => x.count === 6), q11);
const q12 = rd('Price: 18500\nCall me at 901 555 0147\nZip 38017, job at 123 Main St Collierville TN 38017');
ok('12 phone / zip / street number never money; a bare number is flagged "❓ check"', q12.total === 18500 && q12.check && !q12.items.concat(q12.alternates).some(i => [9015550147, 38017, 123].includes(i.amount)), q12);
const q13 = rd('Thanks for the opportunity. We will get you a number next week.\n\nSam Demo\n(555) 010-2000');
ok('13 no amount at all → total null, "❓ check amount" (no amount found)', q13.total === null && q13.check && /no amount/.test(q13.checkWhy), q13);
const q14 = rd('Here is our number for the paint: $14,750.\n\nOn Tue, Dec 1, 2026 at 9:14 AM Demo Estimator <est@grayco-cs.com> wrote:\n> Please send your price by Friday. Last job was $99,999.\n> Thanks');
ok('14 quoted reply history is ignored ("On … wrote:" and > lines)', q14.total === 14750 && !JSON.stringify(q14).includes('99999'), q14);
const q15 = rd('Our bid is $6,300\n\n-----Original Message-----\nFrom: Demo Estimator\nSent: Monday\nSubject: Bid Request\nBudget was $50,000');
ok('15 Outlook "-----Original Message-----" history ignored', q15.total === 6300 && !JSON.stringify(q15).includes('50000'), q15);
const q16 = rd('---------- Forwarded message ---------\nFrom: Tile Demo <tile@demo.test>\nDate: Mon, Nov 30, 2026\nSubject: tile\n\nShower tile: $3,900\nBacksplash tile: $1,100\nTotal $5,000\n');
ok('16 a forwarded Gmail wrapper (sub forwarding their own mail) is unwrapped → Tile, 5,000', q16.total === 5000 && q16.trades[0] === 'Tile', q16);
const q17 = rd('Cabinets $18,000 per unit\nTops $6,000 per unit');
ok('17 every line "per unit" → basis per unit, summed 24,000', q17.basis === 'per unit' && q17.total === 24000, q17);
const q18 = rd('$12,000 drywall hang and finish\n$3,500 texture');
ok('18 "$x <label>" order', JSON.stringify(amts(q18)) === '[12000,3500]' && q18.items[0].label === 'drywall hang and finish', q18);
const q19 = rd('Lump sum $88,000 for the roof replacement\nPrice good for 30 days\nStart in 2 weeks');
ok('19 "Lump sum" stated; notes kept; 30 days / 2 weeks not money', q19.total === 88000 && q19.notes.some(n => /30 days/.test(n)) && q19.items.length === 0, q19);
const q20 = rd('Concrete flatwork $25,000\nAdditional sidewalk $8.50 per SF');
ok('20 a unit price ("$8.50 per SF") is an alternate / unit price, not an item', q20.total === 25000 && q20.alternates.some(a => a.kind === 'unit' && a.amount === 8.5), q20);
const q21 = rd('Bid date 12/15/2026. Plumbing rough and trim: $31,200.\nSale #89050');
ok('21 dates and sale / PO numbers never money', q21.total === 31200 && q21.items.length === 1, q21);

/* 30.. the live Belltower fixes (fake data shaped the same) */
const own = { id: 'sbe_own', sub: { name: 'Demo Owner', email: 'owner@grayco-cs.com', company: 'GrayCo Construction Services, LLC' }, subject: 'Bid Request – Demo Hunting Club (Demo County, AR) – Plumbing',
  text: "We're looking for a licensed plumbing contractor. Attached is our plumbing material list. Please send your bid to bids@grayco-cs.com.\nTo unsubscribe: bids+unsubscribe@grayco-cs.com", jobId: 'J1' };
ok('30 GrayCo\'s own bid request to subs is GrayCo\'s own mail — never a bid', SB.isOwnRec(own) && MQ.view(own).own, own.sub);
ok('31 a "bidder" named GrayCo is never a bid either', SB.isOwnRec({ sub: { email: 'x@demo.test', company: 'GrayCo Construction Services' }, text: '' }));
const fwd = { id: 'sbe_legacy', jobId: 'J_BT', sub: { name: 'Nick Demo', email: 'nick@grayco-cs.com', company: '' }, subject: 'Fwd: concrete proposals',
  text: 'See below\n\n---------- Forwarded message ---------\nFrom: Stoneway Concrete & Construction <stoneway.demo@gmail.test>\nDate: Wed, Dec 2, 2026\nSubject: concrete proposals\nTo: Nick Demo <nick@grayco-cs.com>\n\nNick,\n\nHere are our concrete proposals for both jobs:\n\nLos Gatos / Hamlets Build Back (PO# H138): $145,463.34\nBelltower Hunting Club, Wynne AR (PO# E552): $146,435.83\n\nThanks,\nPat Stone\nOwner\nStoneway Concrete & Construction\n555-555-1212\n\n\nNick Demo\nGrayCo Construction Services\nCONFIDENTIALITY NOTICE: This e-mail is intended only for the addressee.' };
const fx = SB.fixRec(fwd);
ok('32 a staff forward stored before unforward is read again: the ORIGINAL sender is the bidder, Nick the forwarder (never the bidder)', fx.sub.email === 'stoneway.demo@gmail.test' && fx.fwdBy && fx.fwdBy.email === 'nick@grayco-cs.com' && !SB.isOwnRec(fwd), fx.sub);
const vb = MQ.view(fwd, { id: 'J_BT', po: 'E552', title: 'Belltower Hunting Club' }), vl = MQ.view(fwd, { id: 'J_LG', po: 'H138', title: 'Los Gatos Build Back' }), vn = MQ.view(fwd, { id: 'J_X', po: 'Z999', title: 'Riverside Warehouse' });
ok('33 one e-mail, two jobs: Belltower gets ITS $146,435.83, Los Gatos its $145,463.34, another job nothing', vb.amount === 146435.83 && vl.amount === 145463.34 && vn.multiJob && !vn.multiJob.on, [vb.amount, vl.amount, vn.multiJob]);
ok('34 the bidder shown is the company + the signature name (not the forwarder, not GrayCo)', vb.bidder.company === 'Stoneway Concrete & Construction' && vb.bidder.name === 'Pat Stone' && !/grayco/i.test(JSON.stringify(vb.bidder)), vb.bidder);
ok('35 the scope shown has no forward headers, no signature, no disclaimer', !/Forwarded message|CONFIDENTIAL|GrayCo|From:/i.test(vb.scopeText) && /PO# E552/.test(vb.scopeText), vb.scopeText);
const pdfOnly = { id: 'sbe_pdf', jobId: 'J_BT', sub: { name: 'Demo Carpet', email: 'abct@demo.test' }, subject: 'Proposal', text: 'Please see attached proposal.\n\nThank you', files: [{ name: 'Demo Proposal - Sale.PDF', type: 'application/pdf', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf' }] };
const vp = MQ.view(pdfOnly);
ok('36 a PDF-only bid: no amount (never $0) → "❓ amount not found", the file needs reading', vp.amount === null && vp.check && EBR.needs(pdfOnly) && EBR.fileOf(pdfOnly).name === 'Demo Proposal - Sale.PDF', { a: vp.amount, c: vp.checkWhy });
const pdfRead = Object.assign({}, pdfOnly, { read: { status: 'read', total: 18250.4, file: 'Demo Proposal - Sale.PDF', lines: [{ desc: 'Carpet pad', qty: 100, unit: 'SY', unitPrice: 30, amount: 3000 }, { desc: 'LVP', qty: 500, unit: 'SF', unitPrice: 30.5008, amount: 15250.4 }], inclusions: ['Install'], exclusions: ['Furniture moving'] } });
const vr = MQ.view(pdfRead);
ok('37 … once read: the file\'s total and its lines (qty / unit / price) for line-by-line comparing; not read twice', vr.amount === 18250.4 && vr.totalSource === 'file' && vr.items.length === 2 && vr.file.lines.length === 2 && !EBR.needs(pdfRead), vr.items);
ok('38 GrayCo\'s own mail is never queued for reading', !EBR.needs(Object.assign({}, own, { files: pdfOnly.files })));
/* job matching needs evidence */
const jobs = [{ id: 'J_BT', title: 'Belltower Hunting Club', po: 'E552', address: '1 Bell Ct', invited: ['sub@demo.test'] }, { id: 'J_OT', title: 'Riverside Warehouse', po: 'R100', address: '9 River Rd', invited: [] }];
ok('39 invited alone (no PO#, address or job name in the e-mail) → unmatched ("bids@ don\'t go to jobs just randomly")', SB.matchJob({ from: { email: 'sub@demo.test' }, subject: 'my price', text: 'Price $5,000' }, jobs) === null);
ok('40 the PO# in the e-mail → that job', (SB.matchJob({ from: { email: 'x@demo.test' }, subject: 'Proposal PO E552', text: '$5,000' }, jobs) || {}).job.id === 'J_BT');
/* staff edits */
const ed = JSON.parse(JSON.stringify(Object.assign({}, pdfOnly)));
const e1 = MQ.edit(ed, { amount: '21,000', basis: 'per house' }, { email: 'est@grayco-cs.com', name: 'Demo Estimator' });
const ve = MQ.view(ed);
ok('41 staff fix the amount / basis: logged who / when, shown as "set by GrayCo"', e1.ok && ve.amount === 21000 && ve.basis === 'per house' && ve.totalSource === 'edited' && !ve.check && ve.log.length === 1 && ve.log[0].by === 'est@grayco-cs.com' && ve.log[0].changes.amount[1] === 21000, ve.log);
ok('42 a bad amount is refused', !MQ.edit(ed, { amount: 'abc' }, { email: 'e@grayco-cs.com' }).ok);
const sp = JSON.parse(JSON.stringify({ id: 'sbe_ex', sub: { email: 'office@samplekb.test' }, text: EX }));
MQ.edit(sp, { part: 'countertops', amount: 33000 }, { email: 'est@grayco-cs.com' });
ok('43 a trade row of a split bid is corrected on its own', MQ.view(sp).rows.find(r => r.key === 'countertops').amount === 33000 && MQ.view(sp).rows.find(r => r.key === 'cabinets').amount === 41400);
ok('44 splitId reads "<id>~<trade>"', JSON.stringify(MQ.splitId('sbe_x~countertops')) === '{"id":"sbe_x","part":"countertops"}' && MQ.splitId('sbe_x').part === '');

/* 50.. owner 12/3: GrayCo's own words on a forward / reply count for the job, and go on the job as a note */
const COR = { from: { email: 'wes@grayco-cs.com', name: 'Wesley Demo' }, subject: 'Fwd: Re: CORDOVA CLUB APPTS', files: [],
  text: 'this is for cordova club apartments\n\n---------- Forwarded message ---------\nFrom: Wesley Demo <wes@grayco-cs.com>\nDate: Tue, Dec 1, 2026\nSubject: Re: CORDOVA CLUB APPTS\nTo: Dan Demo <dan@demohcs.test>\n\ngood deal ill put this one down, its our best number\n\nWesley Demo\nGrayCo Construction Services\n\nOn Mon, Nov 30, 2026 at 3:10 PM Dan Demo <dan@demohcs.test> wrote:\n> Building 1 - 12 units\n> Building 2 - 8 units\n> Building 3 - 8 units\n>\n> Dan Demo\n> Demo HCS Kitchen & Bath\n> (555) 010-3030\n' };
const cu = SB.unforward(COR);
ok('50 a staff forward of the staff\'s own reply: the bidder is the QUOTED sub (Dan), not Wesley; Wesley is the forwarder', cu.from.email === 'dan@demohcs.test' && cu.from.name === 'Dan Demo' && cu.fwdBy.email === 'wes@grayco-cs.com', cu.from);
ok('51 Wesley\'s typed words are his notes ("this is for cordova club apartments", "good deal ill put this one down, its our best number") — his signature off', (cu.staffNotes || []).map(n => n.text).join('|') === 'this is for cordova club apartments|good deal ill put this one down, its our best number' && cu.staffNotes.every(n => n.by.name === 'Wesley Demo'), cu.staffNotes);
const CJ = [{ id: 'J_COR', title: 'Cordova Club Apartments', po: 'C210' }, { id: 'J_RIV', title: 'Riverside Warehouse', po: 'R100' }];
const nm = SB.matchJobNoted(Object.assign({}, cu, { subject: 'pricing' }), CJ);
ok('52 the job named in Wesley\'s note files it — even when the subject names no job — and ranks first ("staff note")', nm && nm.job.id === 'J_COR' && nm.why[0] === 'staff note', nm);
ok('53 no job in the note, the subject or the body → unmatched (never a random job)', SB.matchJobNoted({ from: { email: 'dan@demohcs.test' }, subject: 'pricing', text: 'Building 1 - 12 units', staffNotes: [{ text: 'nice one' }] }, CJ) === null);
const cq = MQ.read(cu.text, { subject: cu.subject });
ok('54 the bid is Dan\'s quoted message (per-building unit counts), never Wesley\'s "good deal…": no amount → none invented, counts kept', cq.total === null && cq.items.length === 0 && cq.quantities.length === 3 && cq.quantities[0].count === 12 && !JSON.stringify(cq).includes('good deal'), cq);
const cv = MQ.view({ id: 'sbe_cor', jobId: 'J_COR', sub: { name: 'Dan Demo', email: 'dan@demohcs.test' }, subject: cu.subject, text: cu.text, staffNotes: cu.staffNotes, fwdBy: cu.fwdBy });
ok('55 view: amount not stated (null, "❓"), the notes on the bid (staff only), bidder Dan / Demo HCS Kitchen & Bath', cv.amount === null && cv.check && cv.staffNotes.length === 2 && !cv.hasFile && cv.bidder.company === 'Demo HCS Kitchen & Bath', { a: cv.amount, n: cv.staffNotes, b: cv.bidder });
const RP = { from: { email: 'wes@grayco-cs.com', name: 'Wesley Demo' }, subject: 'RE: pricing', text: 'This is for the Cordova Club Apartments job, PO C210.\n\nWesley Demo\n\nOn Mon, Nov 30, 2026 at 3:10 PM Dan Demo <dan@demohcs.test> wrote:\n> Building 1 - 12 units\n', files: [] };
const ru = SB.unforward(RP);
ok('56 a staff REPLY quoting the sub ("On … wrote:") reads like a forward: Dan\'s text, Wesley\'s note → PO C210 files it', ru.from.email === 'dan@demohcs.test' && ru.viaReply && SB.matchJobNoted(ru, CJ).job.id === 'J_COR', { f: ru.from, n: ru.staffNotes });

const n = R.filter(Boolean).length; console.log('\nMAILQUOTE_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
