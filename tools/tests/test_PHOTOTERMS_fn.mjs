// test_PHOTOTERMS_fn: the owner's sentence about photos of the work (12/28) stands in every copy of the customer portal terms.
import fs from 'node:fs';
const NEW = "GrayCo may use photos of the work in our marketing. We never show your name or address. Tell us if you'd rather we didn't.";
let bad = 0; const t = (n, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; };
const page = fs.readFileSync('portal-terms.html', 'utf8'), crm = fs.readFileSync('index.html', 'utf8'), lib = fs.readFileSync('tools/legal2/portal.py', 'utf8');
const count = (s, x) => s.split(x).length - 1;
t('the public terms page says it, once', count(page, NEW) === 1);
t('the terms in the CRM say it, once', count(crm, NEW) === 1);
t('the source of the papers says it too', count(lib, NEW) >= 1);
t('the old promise is nowhere', ![page, crm, lib].some(s => /will not post your photos publicly/.test(s)));
t('the page carries the day of the change', /Last updated December 28, 2026/.test(page));
t('a customer can still say no', /ask us not to use your photos publicly/.test(crm) && /Do not use my photos for marketing\./.test(crm));
const row = crm.split('\n').find(l => l.startsWith('T("portal_tou"')) || '';
let title = ''; try { new Function('T', 'l2', 'window', row)((k, n) => { title = n; }, x => x, {}); } catch (e) { title = 'broken: ' + e.message; }
t('the paper still opens in the CRM', title === 'Customer Portal Terms of Use');
console.log(bad ? bad + ' FAILED' : 'PHOTOTERMS: all pass'); process.exit(bad ? 1 : 0);
