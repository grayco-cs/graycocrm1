/* test_FIELDSTAY_fn (12/28): the look 1.2 s after the start that threw a phone out of the phone app into the full CRM. The real piece of the page runs here with a made-up page, so the moment does not depend on how
   busy the machine is (the browser half is test_FIELDSTAY.mjs). node tools/tests/test_FIELDSTAY_fn.mjs <repo or folder with index.html> */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const html = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); };
const mid = html.indexOf("/*FVH2*/ if(document.getElementById('_gcJobPick')"), from = html.lastIndexOf('setTimeout(function(){', mid), piece = html.slice(from, html.indexOf('}, 1200);', mid) + 9);
function run({ phone, pref = '', field = true, screens = [] }){
  const cls = new Set(field ? ['_fieldmode', '_fmAppOpen'] : []); let f = null;
  vm.runInNewContext(piece, { window: { _gcView: { phone: () => phone, pref: () => pref } }, FM_KEY: 'k', addToggle() {}, setTimeout: g => { f = g; }, localStorage: { setItem() {} },
    document: { getElementById: id => screens.includes(id) ? {} : null, documentElement: { classList: { contains: k => cls.has(k), remove: (...k) => k.forEach(x => cls.delete(x)) } } } });
  f(); return cls.has('_fieldmode');
}
ok(run({ phone: true, screens: ['_gcJobPick'] }), 'phone, Home is up: stays the phone app');
ok(run({ phone: true, screens: ['gc-pmf-page'] }), 'phone, the person already opened Leads / Schedule from Home: stays the phone app');
ok(run({ phone: true }), 'slow phone, Home is not drawn yet: stays the phone app');
ok(run({ phone: false, pref: 'field' }), 'computer, Field View chosen in this open: stays');
ok(!run({ phone: false }), 'computer, nothing chosen: the Desk'); console.log(`\nFIELDSTAY_fn ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
