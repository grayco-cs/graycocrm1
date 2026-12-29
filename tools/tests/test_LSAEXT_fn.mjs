/* test_LSAEXT_fn.mjs (patch LSAEXT) — Google gives a lead its own number with an extension, "(888) 555-0166 ext. 013". A PM taps Call on the new
   lead card and on the lead page; later the customer has a job with that number in the portal. Nobody else's phone may be called, texted or
   signed in with (the last ten digits are "(555) 010-0013", a stranger's).   Usage: node tools/tests/test_LSAEXT_fn.mjs [repo] */
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const R = path.resolve(process.argv[2] || '.'), require = createRequire(import.meta.url), rd = f => fs.readFileSync(path.join(R, f), 'utf8'); let bad = 0, n = 0;
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 300))); };
const EXT = ['(888) 555-0166 ext. 013', '(888) 555-0166 ext 0129', '+18885550166 x13', '888-555-0166 Extension 7', '888.555.0166 #42'], REAL = [['(901) 555-0101', '9015550101'], ['+1 901 555 0101', '9015550101'], ['1-901-555-0101', '9015550101'], ['', ''], ['555-0101', '']];
for (const f of ['portal-access.js', '_lib/portalsignup.js', '_lib/portalteam.js', '_lib/portaldef.js', '_lib/custrec.js', '_lib/addrsign.js']) {
  const line = rd('netlify/functions/' + f).split('\n').find(l => l.startsWith('function phone10(')), c = vm.createContext({});
  vm.runInContext("function s(v){ return v == null ? '' : String(v).trim(); } function digits(v){ return s(v).replace(/\\D/g, ''); }\n" + line, c);
  ok(EXT.every(x => c.phone10(x) === ''), 'portal, ' + f + ': a number with an extension is no phone to text or sign in with', EXT.map(x => c.phone10(x))); ok(REAL.every(([a, b]) => c.phone10(a) === b), '  a plain number works as before', REAL.map(x => c.phone10(x[0]))); }
{ const t = rd('index.html'), nl = t.slice(t.indexOf('<script id="gc-patch-newlead">')), dg = nl.split('\n').find(l => l.startsWith('function digits(')), c = vm.createContext({});
  vm.runInContext("function s(v){ return v == null ? '' : String(v).trim(); }\n" + dg, c); ok(c.digits(EXT[0]) === '8885550166,013' && c.digits('(901) 555-0101') === '9015550101' && c.digits('+19015550101') === '9015550101', 'the New lead card calls the right number, then the extension', c.digits(EXT[0]));
  ok(rd('tools/newlead_tail.js').includes(dg), 'tools/newlead_tail.js is the same');
  const a = t.indexOf('var LI_C = '), rt = t.split('\n').find(l => l.startsWith('function recTidy(')), EMPTY = { getItem: () => null };
  const src = "function s(v){return v==null?'':String(v).trim();}function low(v){return s(v).toLowerCase();}function esc(v){return s(v);}\n" + rt + '\n' + t.slice(a, t.indexOf('\nfunction saidBox(', a));
  const c2 = vm.createContext({ localStorage: EMPTY }); let out = '', err = ''; try { vm.runInContext(src, c2); out = c2.liHtml({ name: 'Robin Sample', message: 'The roof leaks', contact: { phone: EXT[0] }, leadExtra: {} }); } catch (x) { err = String(x && x.message); }
  ok(out.includes('tel:8885550166,013') && out.includes('(888) 555-0166 ext. 013') && !/555\) 010/.test(out), 'the lead page shows and calls the right number', { err, out });
  try { out = c2.liHtml({ message: 'x y', phone: '901-555-0101' }); } catch (x) { out = ''; } ok(out.includes('href="tel:9015550101"') && !/ext\. /.test(out), 'a plain number as before', out);
  const bl = t.slice(t.indexOf('<script id="gc-patch-lsaext">')), js = bl.slice(bl.indexOf('>') + 1, bl.indexOf('</script>')); let fn = null; vm.runInNewContext(js, { document: { addEventListener: (k, f) => { fn = f; } }, decodeURIComponent });
  const tap = h0 => { let v = h0; const el = { getAttribute: () => v, setAttribute: (k, x) => { v = x; } }; fn({ target: { closest: () => el } }); return v; };
  ok(tap('tel:8885550166013') === 'tel:8885550166,013' && tap('tel:' + EXT[0]) === 'tel:8885550166,013' && tap('tel:+18885550166013') === 'tel:8885550166,013', 'every other Call link: the number, a pause, the extension', [tap('tel:8885550166013'), tap('tel:' + EXT[0])]);
  ok(['tel:9015550101', 'tel:+19015550101', 'tel:19015550101', 'tel:(901) 555-0101', 'tel:+442071838750', 'tel:911', 'tel:8885550166,013'].every(x => tap(x) === x), 'all other numbers are left alone'); }
{ const L = require(path.join(R, 'netlify/functions/_lib/lsarec.js')), src = rd('netlify/functions/_lib/lsarec.js'), sp = src.split('\n').find(l => /^(function|const) showPhone/.test(l)), ex = /'Google LSA caller ' \+ \((g\.ext \? .*? : showPhone\(g\.phone\))\)/.exec(src), td = src.split('\n').filter(l => /^(function|const) (tidy|phone10|s|digits)\b/.test(l)).join('\n');
  const v = ex && vm.runInNewContext('(function(){' + td + '\n' + (sp && td.includes(sp) ? '' : sp) + '\nreturn ' + ex[1] + ';})()', { g: { phone: '8885550166', ext: '013' } }), nm = 'Google LSA caller ' + v;
  ok(!!L && nm === 'Google LSA caller 888-555-0166 ext. 013' && nm.length <= 40, 'the text to the owners has the whole extension, not "ext. 0…"', nm); }
console.log((bad ? 'FAIL ' : 'PASS ') + 'LSAEXT_fn ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
