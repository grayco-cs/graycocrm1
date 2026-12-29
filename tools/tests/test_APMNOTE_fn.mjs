/* test_APMNOTE_fn.mjs (patches APMJOBSCREENS + APMCO): what an Assistant PM / superintendent reads of a note. The words are the ones people type; amounts are made up. */
import fs from 'fs'; import path from 'path';
const src = fs.readFileSync(path.resolve(process.argv[2] || '.', 'tools/pmpostall.js'), 'utf8'), a = src.indexOf('var NOTE_BARE'), b = src.indexOf('\n', src.indexOf('function mask(t)'));
const mask = new Function((/var MONEY_G = .*/.exec(src))[0] + '\nvar W = {};\n' + src.slice(src.indexOf('var BARE ='), src.indexOf('function bareAmt(t)')) + src.slice(a, b) + '\nreturn mask;')();
let bad = 0; const t = (i, o) => { const r = mask(i); if (r !== o) { bad++; console.log('  ✗ FAIL', JSON.stringify([i, r, o])); } else console.log('  ✓', i); };
t('Contract $55,555 agreed', 'Contract — agreed'); t('contract 55555', 'contract —'); t('55,555 dollars all in', '— all in'); t('He said 27.5k', 'He said —'); t('deposit 5k', 'deposit —'); t('quoted 27500 total', 'quoted — total');
t('27,311 is the contract', '— is the contract'); t('32% margin', '— margin'); t('margin 32%', 'margin —'); t('paid 5,000, rest later', 'paid — rest later'); t('paid 5000.', 'paid —.');
t('1.2M budget', '— budget'); t('USD 900 for tile', '— for tile'); t('change order 1200 for the joist', 'change order — for the joist'); if (/\(\?<[=!]/.test(src)) { bad++; console.log('  ✗ FAIL a look-behind in the block that hides money (an iPhone before iOS 16.4 drops it)'); }
/* a measure, a phone number, a date, a year, a code stay */
for (const k of ['total 1250 sf', 'Total 1,250 sq ft of tile', '1250 sf total', 'total 320 lf of base', 'Gate code 4471', 'Call 901-555-0201', 'Start 01/04/2027', 'bid due 2027-01-04', 'contract signed 2026', '90% done', 'Unit 1204 total loss', 'balance 1200 cfm fan']) t(k, k);
console.log('APMNOTE_fn ' + (bad ? bad + ' failed' : 'ok')); process.exit(bad ? 1 : 0);
