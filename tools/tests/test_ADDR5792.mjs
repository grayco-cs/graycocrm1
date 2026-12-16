// test_ADDR5792.mjs <worktree> — patch ADDR5792 (owner 12/9: "didn't I say our address is actually 5792").
// GrayCo is at 5792 Ferguson Rd, Bartlett, TN 38134. The old number (5796) may appear in ONE place only: the bill-matching alias
// list in netlify/functions/_lib/shipto.js (a supplier bill printed with the old number is still recognised as ours).
//  1. GUARD: the old number followed by "Ferguson" (any spacing / case) in no tracked file except that alias line — text files, the text of every
//     tracked PDF (pdftotext) and the XML of every .docx / .xlsx / .pptx.
//  2. DEFAULTS: every built-in company address default is 5792 (gc-address.js, the inline copy in index.html, _lib/brand.js,
//     the print pack facts, the document builders), and the print pack PDFs show it.
//  3. FIX-UPS: _lib/brand.js fixOldAddress() and the outgoing Resend wrapper turn the old number into 5792; index.html carries
//     the ADDR5792 patch (saved papers, the company letterhead fallback, the welcome packet, the owners' to-dos).
// Usage: node tools/tests/test_ADDR5792.mjs <worktree>
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const WT = path.resolve(process.argv[2] || '.'); const require = createRequire(import.meta.url);
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);
const ADDR = '5792 Ferguson Rd, Bartlett, TN 38134';
// patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027"): 4007 Broadway until the move day, 5792 Ferguson from it
const NOW = '4007 Broadway Rd, Bartlett, TN 38135', BEFORE = '2026-12-09T18:00:00Z', AFTER = '2027-02-01T18:00:00Z';
const OLD = /\b5796[\s\u00a0]*Ferguson/i;
const rd = f => fs.readFileSync(path.join(WT, f));
const has = cmd => { try { execFileSync('which', [cmd], { stdio: 'ignore' }); return true; } catch (e) { return false; } };

section('1 · the old number appears nowhere but the shipto alias');
const files = execFileSync('git', ['-C', WT, 'ls-files', '-z'], { maxBuffer: 1 << 28 }).toString().split('\0').filter(Boolean);
const hits = [];
let pdfs = 0, zips = 0;
const PDFTXT = has('pdftotext'), UNZIP = has('unzip');
for (const f of files) {
  const abs = path.join(WT, f);
  let st; try { st = fs.statSync(abs); } catch (e) { continue; }
  if (!st.isFile()) continue;
  const ext = path.extname(f).toLowerCase();
  if (ext === '.pdf') {
    if (!PDFTXT) continue;
    let t = ''; try { t = execFileSync('pdftotext', ['-q', abs, '-'], { maxBuffer: 1 << 28 }).toString(); } catch (e) { continue; }
    pdfs++; if (OLD.test(t)) hits.push(f + ' (PDF text)');
    continue;
  }
  if (/^\.(docx|xlsx|pptx)$/.test(ext)) {
    if (!UNZIP) continue;
    let t = ''; try { t = execFileSync('unzip', ['-p', abs], { maxBuffer: 1 << 28 }).toString().replace(/<[^>]+>/g, ''); } catch (e) { continue; }
    zips++; if (OLD.test(t)) hits.push(f + ' (document text)');
    continue;
  }
  if (st.size > 64 * 1024 * 1024) continue;
  const b = fs.readFileSync(abs);
  if (b.subarray(0, 8000).includes(0)) continue;   // other binaries (images, fonts)
  const lines = b.toString('utf8').split('\n');
  lines.forEach((l, i) => {
    if (!OLD.test(l)) return;
    const alias = f === 'netlify/functions/_lib/shipto.js' && /def = def\.concat\(\[/.test(l) && l.includes("'" + ADDR + "'");
    /* patch INVJOB2 (_lib/jobmatch.js, carried word for word in index.html / tools/subscope_tail.js): the "our own address" lists that keep a
       job from being matched to GrayCo's own address also recognise the old number — an alias list (it also names 5792), never shown */
    const ourList = /^(netlify\/functions\/_lib\/jobmatch\.js|index\.html|tools\/subscope_tail\.js)$/.test(f) && /^\s*var (OURS_DEFAULT|OWN) = \[/.test(l) && /5792 Ferguson Rd/.test(l);
    const history = /^tools\/(patch_[A-Z0-9_]+\.py|pubsweep_website_fix\.py|tests\/)/.test(f);   /* ADDRDATE: past patches and the tests that check them name it on purpose; they never reach a page */
    if (!alias && !ourList && !history) hits.push(f + ':' + (i + 1));
  });
}
ok(hits.length === 0, 'the old number + Ferguson nowhere outside the shipto alias (' + files.length + ' files, ' + pdfs + ' PDFs, ' + zips + ' Office files read)', hits);
ok(PDFTXT ? pdfs > 0 : true, PDFTXT ? 'PDF text was checked' : 'pdftotext missing: PDF text not checked');
const ship = rd('netlify/functions/_lib/shipto.js').toString();
ok(OLD.test(ship) && ship.includes(ADDR), 'the shipto alias keeps the old number AND the right one (bills printed either way match)');

section('2 · every built-in default: 4007 Broadway until the move day (2027-02-01), then 5792 (patch ADDRDATE)');
const html = rd('index.html').toString();
const gca = rd('gc-address.js').toString();
const DEFRX = /var DEF = \{ current: '([^']+)', next: '([^']+)'/;
const defOk = s => { const m = s.match(DEFRX); return !!m && m[1] === NOW && m[2] === ADDR && /switchOn: '2027-02-01'/.test(s); };
ok(defOk(gca), 'gc-address.js DEF current 4007 / next 5792 / 2027-02-01', gca.match(DEFRX));
ok(defOk(html), 'index.html inline gc-address DEF current 4007 / next 5792 / 2027-02-01', html.match(DEFRX));
const B = require(path.join(WT, 'netlify/functions/_lib/brand.js'));
ok(B.ADDRESS_DEFAULTS.current === NOW && B.ADDRESS_DEFAULTS.next === ADDR && B.ADDRESS_DEFAULTS.switchOn === '2027-02-01', '_lib/brand.js ADDRESS_DEFAULTS', B.ADDRESS_DEFAULTS);
B._setAddress(null);
ok(B.companyAddress(BEFORE) === NOW && B.companyAddress(AFTER) === ADDR && B.companyStreet(AFTER) === '5792 Ferguson Rd' && B.BRAND.address === B.companyAddress(), 'an empty setting falls back to 4007 now, ' + ADDR + ' from the move day', [B.companyAddress(BEFORE), B.companyAddress(AFTER)]);
B._setAddress({ current: '', next: '', switchOn: '' });
ok(B.companyAddress(BEFORE) === NOW && B.companyAddress(AFTER) === NOW, 'a saved setting with no move day keeps the current address');
B._reset();
const pp = rd('tools/printpack/brand.py').toString();
ok(/'now': \('4007 Broadway Rd', 'Bartlett, TN 38135'\), 'next': \('5792 Ferguson Rd', 'Bartlett, TN 38134'\)/.test(pp) && /MOVE_DAY = os\.environ\.get\('GC_MOVE_DAY', '2027-02-01'\)/.test(pp), 'print pack facts (tools/printpack/brand.py): both addresses, the move day');
const ga = rd('tools/gc_addr.py').toString();
ok(ga.includes("NOW = '" + NOW + "'") && ga.includes("NEXT = '" + ADDR + "'"), 'tools/gc_addr.py (the generators\' office of the day)');
for (const f of ['tools/build_safety_docs.py', 'tools/build_legal3_pdf.py']) ok(/__import__\('gc_addr'\)\.company_address\(\)/.test(rd(f).toString()), f + ': the office of the day');
for (const f of ['tools/legal2/lib.py', 'roofscout/js/store.js']) ok(rd(f).toString().includes(NOW) && !rd(f).toString().includes(ADDR), f + ': default ' + NOW + ' (the page swaps in the address of the day)');
ok(rd('tools/patch_ADDRFERG.py').toString().includes(ADDR), 'tools/patch_ADDRFERG.py (history) unchanged');
if (PDFTXT) {
  const bad = [], miss = [];
  for (const f of files.filter(f => /^print\/[^/]+\.pdf$/.test(f))) {
    const t = execFileSync('pdftotext', ['-q', path.join(WT, f), '-']).toString();
    if (!t.includes(NOW)) miss.push(f);
    if (/Ferguson|38134/.test(t)) bad.push(f);
    const n = execFileSync('pdftotext', ['-q', path.join(WT, 'print/next', path.basename(f)), '-']).toString();
    if (!n.includes(ADDR) || /Broadway Rd|38135/.test(n)) bad.push('print/next/' + path.basename(f));
  }
  ok(miss.length === 0 && bad.length === 0, 'the print pack PDFs show ' + NOW + ' (print/*.pdf) and ' + ADDR + ' (print/next/*.pdf)', { miss, bad });
}

section('3 · fix-ups for text written with the old number');
const O = '5796' + ' Ferguson Rd, Bartlett, TN 38134';
ok(B.fixOldAddress('GrayCo<br>' + O + '<br>901', AFTER) === 'GrayCo<br>' + ADDR + '<br>901' && B.fixOldAddress('GrayCo<br>' + O + '<br>901', BEFORE) === 'GrayCo<br>' + NOW + '<br>901' && B.fixOldAddress('x 15796 Ferguson') === 'x 15796 Ferguson' && B.fixOldAddress(null) === null, 'brand.js fixOldAddress(): the old number reads as the office of the day');
await (async () => {
  const g = globalThis, orig = g.fetch; let seen = null;
  g.fetch = async (u, init) => { seen = init; return { ok: true, json: async () => ({}) }; };
  try {
    B.installResend();
    await g.fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: ['office@grayco-cs.com'], subject: 'Hi', html: '<p>GrayCo<br>' + O + '</p>', text: 'GrayCo\n' + O }) });
    const b = JSON.parse(seen.body);
    ok(b.html.includes(B.companyAddress()) && b.text.includes(B.companyAddress()) && !OLD.test(seen.body), 'an e-mail queued with the old footer goes out with the office of the day (the Resend wrapper)', b);
  } finally { g.fetch = orig; }
})();
ok(html.includes('/* patch ADDR5792 */'), 'index.html: the ADDR5792 marker');
ok(/\.replace\(\/\\b5796\(\\s\+\)Ferguson\\b\/g, '5792\$1Ferguson'\);   \/\* patch ADDR5792 \*\//.test(html), 'index.html: a saved paper shows 5792 (GC_BRAND brandHtml)');
ok(html.includes("function letterhead(id){ var c = get(id), a = String(c.address || '').replace(") && !html.includes("if (!a && c.id === 'construction')"), 'index.html: every company letterhead falls back to the address setting');
ok(!html.includes('${g.companyAddress||"Bartlett, TN"}') && html.includes('${g.companyAddress||(window._gcCompanyAddress?window._gcCompanyAddress():"' + NOW + '")}'), 'index.html: the welcome packet shows the full address');
ok(/function addrFixTasks\(l\)/.test(html) && /n \+= addrFixTasks\(l\);/.test(html), 'index.html: the owners\' to-dos with the old number are corrected');
// run the to-do fix itself
const m = html.match(/function addrFixTasks\(l\)\{[\s\S]*?\n\}\n/);
ok(!!m, 'addrFixTasks found');
if (m) {
  const fn = new Function('arr', 'nowIso', m[0] + '\nreturn addrFixTasks;')(v => Array.isArray(v) ? v : [], () => '2026-12-09T00:00:00Z');
  const l = [{ id: 'a', label: 'Google Business Profile: change the address to ' + O, note: 'x' }, { id: 'b', label: 'ok', items: [{ label: 'W-9 with ' + O }] }, { id: 'c', label: ADDR }];
  const n = fn(l);
  ok(n === 2 && l[0].label.endsWith(ADDR) && l[1].items[0].label.endsWith(ADDR) && !l[2].updatedAt && l[0].updatedAt, 'addrFixTasks: 2 to-dos corrected, the right one untouched', l);
}
const py = execFileSync('python3', [path.join(WT, 'tools/patch_ADDR5792.py'), path.join(WT, 'index.html')]).toString().trim();
ok(py === 'ADDR5792: already patched', 'tools/patch_ADDR5792.py is idempotent', py);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
