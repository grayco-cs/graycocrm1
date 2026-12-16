// test_ADDRDATE.mjs <worktree> — patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027").
// GrayCo is at 4007 Broadway Rd, Bartlett, TN 38135 until the move day (an Owner setting, default 2027-02-01, Central time),
// then at 5792 Ferguson Rd, Bartlett, TN 38134. Offline, made-up data only; nothing is written anywhere but temp folders.
//   A. node: the index.html patch (idempotent, after ADDR5792, syntax), no pop-ups / navy / model names in the new code.
//   B. the ONE helper with a fake clock, before and after the move day (Central-time edges): gc-address.js (the inline copy in
//      index.html is the same text), _lib/brand.js (e-mail shell footer, BRAND.zip, invoice header, news, the Resend
//      wrapper), mkt-public ?company=1, legal2.js (the bid site / portal papers), the website and the generators (python).
//   C. the Owner setting: company-address.js — the Owner saves (signed), the office / a PM / an Executive admin cannot; a value
//      written to gc_kv without the server's signature (a hand edit, an older save) is ignored.
//   D. static files show 4007 now and the 5792 copies are ready: print pack PDFs (print/ vs print/next/), the company-docs
//      written programs (company-docs vs tools/addr_next), the static page text; tools/addr_switch.py refuses before the
//      move day and switches everything in a copy with --force (second run: "already switched").
//   E. browser (offline CRM harness): the CRM before / after (fake clock): the helper, GC_BRAND, a saved paper, the company
//      letterhead, the legal library; ⚙ Admin → 🏢 Company address: the Owner gets the inputs and saves through the server,
//      the office and a PM see it read-only and the server refuses them; the portal footer, the bid site's legal text, a
//      static legal page and the print pack page before / after.
// Usage: NODE_PATH=<node_modules> node tools/tests/test_ADDRDATE.mjs <worktree> [--no-browser]
import fs from 'fs'; import path from 'path'; import os from 'os'; import vm from 'vm';
import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || '.');
const NOB = process.argv.includes('--no-browser');
const NOW = '4007 Broadway Rd, Bartlett, TN 38135', NEW = '5792 Ferguson Rd, Bartlett, TN 38134';
/* Central time: 2027-01-31 23:30 CST = 2027-02-01T05:30Z (still before), 2027-02-01 00:30 CST = 06:30Z (moved) */
const BEFORE = Date.parse('2027-02-01T05:30:00Z'), AFTER = Date.parse('2027-02-01T06:30:00Z'), TODAY = Date.parse('2026-12-09T18:00:00Z');
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const section = s => console.log('\n== ' + s);
const rd = f => fs.readFileSync(path.join(WT, f), 'utf8');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'addrdate-'));

/* a fake clock for this node process: Date / Date.now follow CLOCK.t when set */
const RD = Date, CLOCK = { t: null };
function FD(...a){ if (!new.target) return new RD(FD.now()).toString(); return a.length ? new RD(...a) : new RD(FD.now()); }
FD.prototype = RD.prototype; FD.now = () => (CLOCK.t == null ? RD.now() : CLOCK.t); FD.parse = RD.parse; FD.UTC = RD.UTC;
globalThis.Date = FD;
const at = (t, fn) => { const was = CLOCK.t; CLOCK.t = t; try { return fn(); } finally { CLOCK.t = was; } };
const atA = async (t, fn) => { const was = CLOCK.t; CLOCK.t = t; try { return await fn(); } finally { CLOCK.t = was; } };

/* no call leaves this process: the database answers from FAKEKV */
const FAKEKV = {}; const realFetch = globalThis.fetch; const NET = [];
globalThis.fetch = async (u, init) => {
  u = String(u); NET.push(u);
  const m = /\/rest\/v1\/gc_kv\?select=value&key=eq\.([\w]+)/.exec(u);
  if (m) return { ok: true, status: 200, json: async () => (FAKEKV[m[1]] ? [{ value: FAKEKV[m[1]] }] : []), text: async () => '' };
  return { ok: false, status: 599, json: async () => ({}), text: async () => '' };
};
process.env.SUPABASE_SERVICE_KEY = 'test-service-key-not-real';
process.env.SUPABASE_URL = 'https://db.test';

/* ═══ A ═══ */
section('A · the patch');
const HTML = rd('index.html');
{
  fs.copyFileSync(path.join(WT, 'index.html'), path.join(tmp, 'index.html'));
  const out = execFileSync('python3', ['-B', path.join(WT, 'tools/patch_ADDRDATE.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }).trim();
  ok(out === 'ADDRDATE: already patched' && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === HTML, 'tools/patch_ADDRDATE.py: a second run says "already patched" and changes nothing', out);
  const src = rd('tools/patch_ADDRDATE.py');
  ok(/assert '\/\* patch ADDR5792 \*\/' in t, 'ADDRDATE runs after ADDR5792'/.test(src), 'the patch needs ADDR5792 first (it sits after it)');
  ok(/def once\(old, new\):\n    global t\n    c = t\.count\(old\)\n    assert c == 1/.test(src) && /assert seg\.count\(old\) == n/.test(src), 'every anchor is asserted (once, or once per piece)');
  const NEWCODE = ['tools/patch_ADDRDATE.py', 'gc-address.js', 'netlify/functions/company-address.js', 'tools/addr_switch.py', 'tools/gc_addr.py', 'website/landing/office.mjs', 'print/index.html'].map(rd).join('\n');
  ok(!/(^|[^.\w$])(alert|confirm|prompt)\s*\(/m.test(NEWCODE.replace(/confirm\('Throw away/g, '')), 'no pop-ups (alert / confirm / prompt) in the new code');
  ok(!/navy|#1e2060|#1e3a8a|#172554|#0f1d2f/i.test(rd('tools/patch_ADDRDATE.py')), 'no navy in the staff UI the patch draws (the Save button is teal)');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(NEWCODE), 'no model names');
  /* the syntax checker now lives in the repo (tools/tests/lib/slice0/synchk.mjs; the old session's synchk.py is gone) */
  let syn = ''; try { syn = execFileSync(process.execPath, [path.join(WT, 'tools/tests/lib/slice0/synchk.mjs'), path.join(WT, 'index.html')], { encoding: 'utf8' }); } catch (e) { syn = String(e.stdout || e); }
  ok(/bad 0/.test(syn), 'index.html scripts parse (synchk: bad 0)', syn.trim().split('\n').pop());
  const gca = rd('gc-address.js');
  const inl = HTML.slice(HTML.indexOf('/* gc-address.js (patch ADDRDATE (index.html)'), HTML.indexOf('\n})();\n', HTML.indexOf('/* gc-address.js (patch ADDRDATE (index.html)')) + 7);
  ok(inl.replace('/* gc-address.js (patch ADDRDATE (index.html): the same text as /gc-address.js) — ', '/* gc-address.js — ') === gca, 'the CRM inlines exactly /gc-address.js (one helper)');
  const left = HTML.split('\n').filter(l => /5792 Ferguson Rd, Bartlett, TN 38134/.test(l) && !/next: '5792 Ferguson Rd, Bartlett, TN 38134'/.test(l) && !/every way GrayCo's office has been written/.test(l)
    && !/^\s*var (OURS_DEFAULT|OWN) = \[/.test(l));   /* patch INVJOB2: _lib/jobmatch.js's "our own address" alias list (never a printed address) */
  ok(left.length === 0, 'index.html: 5792 only as the "next" address (no hard-coded 5792 left)', left.map(l => l.slice(0, 120)));
}

/* ═══ B ═══ */
section('B · the helper with a fake clock (before / after the move day, Central time)');
function browserHelper(store){
  const ls = Object.assign({}, store || {});
  const doc = { readyState: 'complete', querySelectorAll: () => [], addEventListener(){} };
  const win = { document: doc, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } }, location: { protocol: 'file:' }, setInterval(){} };
  const ctx = vm.createContext({ window: win, document: doc, localStorage: win.localStorage, location: win.location, Date: FD, Intl, JSON, String, Math, isNaN, setInterval(){} });
  vm.runInContext(rd('gc-address.js'), ctx);
  return { A: win._gcCompanyAddress, win, ls };
}
{
  const { A } = browserHelper();
  ok(at(TODAY, () => A()) === NOW && at(BEFORE, () => A()) === NOW, 'gc-address.js: 4007 Broadway today and on Jan 31 at 11:30 PM Central', [at(TODAY, () => A()), at(BEFORE, () => A())]);
  ok(at(AFTER, () => A()) === NEW && at(AFTER, () => A.street()) === '5792 Ferguson Rd' && at(AFTER, () => A.cityLine()) === 'Bartlett, TN 38134', 'gc-address.js: 5792 Ferguson from Feb 1 at 12:30 AM Central (street, city line)');
  ok(at(TODAY, () => A.cityLine()) === 'Bartlett, TN 38135' && at(TODAY, () => window_street(A)) === '4007 Broadway Rd', 'gc-address.js: the city line and street before the move');
  const paper = '<p>GrayCo Construction Services, LLC, 5792 Ferguson Rd, Bartlett, TN 38134 · 4007 Broadway Rd., Bartlett TN 38135 · 123 Main St, Bartlett, TN 38134</p>';
  ok(at(TODAY, () => A.rewrite(paper)) === '<p>GrayCo Construction Services, LLC, ' + NOW + ' · ' + NOW + ' · 123 Main St, Bartlett, TN 38134</p>', 'rewrite(): a paper with either office shows 4007 before the move; a customer address is left alone');
  ok(at(AFTER, () => A.rewrite(paper)).split(NEW).length === 3, 'rewrite(): … and 5792 after');
  const raw = browserHelper({ gc_company_address: JSON.stringify({ current: NEW, next: NEW, switchOn: '' }) }).A;
  ok(at(TODAY, () => raw()) === NOW, 'a raw gc_kv copy in the browser (r156 saved 5792 / no date) is ignored');
  const srv = browserHelper({ gc_company_address_ok: JSON.stringify({ current: NOW, next: NEW, switchOn: '2027-01-15', v: 2 }) }).A;
  ok(at(Date.parse('2027-01-14T18:00:00Z'), () => srv()) === NOW && at(Date.parse('2027-01-15T18:00:00Z'), () => srv()) === NEW, 'the server\'s checked answer (the Owner moved the day to Jan 15) is followed');
}
function window_street(A){ return A.street(); }
const B = require(path.join(WT, 'netlify/functions/_lib/brand.js'));
await (async () => {
  B._reset(); B._setAddress(null);
  ok(B.ADDRESS_DEFAULTS.current === NOW && B.ADDRESS_DEFAULTS.next === NEW && B.ADDRESS_DEFAULTS.switchOn === '2027-02-01', 'brand.js defaults: 4007 → 5792 on 2027-02-01');
  ok(at(BEFORE, () => B.companyAddress()) === NOW && at(AFTER, () => B.companyAddress()) === NEW, 'brand.js companyAddress(): the Central-time edge', [at(BEFORE, () => B.companyAddress()), at(AFTER, () => B.companyAddress())]);
  ok(at(TODAY, () => B.BRAND.zip) === '38135' && at(AFTER, () => B.BRAND.zip) === '38134' && at(AFTER, () => B.BRAND.street) === '5792 Ferguson Rd', 'BRAND.zip / BRAND.street follow the move');
  const sh = at(TODAY, () => B.shell('<p>Hello</p>')), sh2 = at(AFTER, () => B.shell('<p>Hello</p>'));
  ok(sh.includes(NOW) && !sh.includes('5792') && sh2.includes(NEW) && !sh2.includes('4007'), 'e-mail footer (brand.shell): 4007 before, 5792 after');
  const IV = require(path.join(WT, 'netlify/functions/_lib/invoice-view.js'));
  const h1 = at(TODAY, () => IV.docHeader({})), h2 = at(AFTER, () => IV.docHeader({}));
  ok(String(h1).includes(NOW) && String(h2).includes(NEW), 'papers (invoice-view docHeader): the office of the day');
  const NEWS = require(path.join(WT, 'netlify/functions/_lib/news.js'));
  ok(at(TODAY, () => NEWS.ADDRESS) === NOW && at(AFTER, () => NEWS.ADDRESS) === NEW, 'newsletter footer (news.js ADDRESS)');
  const REF = rd('netlify/functions/_lib/referral.js'), BR = rd('netlify/functions/brain.js');
  ok(/function FOOT\(\)\{ return/.test(REF) && /FALLBACK_RULES\.replace\('\{\{GC_ADDR\}\}', require\('\.\/_lib\/brand\.js'\)\.companyAddress\(\)\)/.test(BR), 'no address frozen at a cold start (referral footer, brain rules)');
  ok(at(TODAY, () => B.fixOldAddress('x 5792 Ferguson Road, Bartlett TN 38134 y')) === 'x ' + NOW + ' y' && at(AFTER, () => B.fixOldAddress('x ' + NOW + ' y')) === 'x ' + NEW + ' y', 'fixOldAddress(): queued text shows the office of the day');
  const g = globalThis, orig = g.fetch; let seen = null;
  g.fetch = async (u, init) => { if (/resend/.test(String(u))) { seen = init; return { ok: true, json: async () => ({}) }; } return orig(u, init); };
  try {
    B.installResend();
    await atA(TODAY, () => g.fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ to: ['pat@example.com'], subject: 'Hi', html: '<p>GrayCo<br>' + NEW + '</p>', text: 'GrayCo\n' + NEW }) }));
    const b = JSON.parse(seen.body);
    ok(b.html.includes(NOW) && b.text.includes(NOW) && !/5792 Ferguson/.test(b.text), 'an e-mail queued during r156–r158 with 5792 goes out with 4007 (the Resend wrapper)');
  } finally { g.fetch = orig; }
  /* mkt-public ?company=1 (the public pages, the portal and the bid site read it) */
  const MP = require(path.join(WT, 'netlify/functions/mkt-public.js'));
  const r1 = await atA(TODAY, () => MP.handler({ httpMethod: 'GET', queryStringParameters: { company: '1' }, headers: {} }));
  const j1 = JSON.parse(r1.body);
  const r2 = await atA(AFTER, () => MP.handler({ httpMethod: 'GET', queryStringParameters: { company: '1' }, headers: {} }));
  ok(j1.ok && j1.address === NOW && j1.config.v === 2 && j1.config.switchOn === '2027-02-01' && JSON.parse(r2.body).address === NEW, 'mkt-public ?company=1: 4007 before, 5792 after, the config the pages keep', j1);
})();
{
  /* legal2.js (the CRM, the portal and the bid site): with the page's helper and on its own */
  const run = (t, withHelper) => at(t, () => {
    const win = { document: { addEventListener(){}, readyState: 'complete', querySelectorAll: () => [] } };
    if (withHelper) win._gcCompanyAddress = browserHelper().A;
    const ctx = vm.createContext({ window: win, Date: FD, Intl, JSON, String, Math, isNaN, document: win.document });
    vm.runInContext(rd('subportal/legal2.js'), ctx);
    return JSON.stringify(win.GCLegal.data);
  });
  const b1 = run(TODAY, true), b2 = run(AFTER, true), b3 = run(TODAY, false), b4 = run(AFTER, false);
  ok(b1.includes(NOW) && !b1.includes('5792 Ferguson') && b2.includes(NEW) && !b2.includes('4007 Broadway'), 'bid site legal text (subportal/legal2.js) with the helper: 4007 before, 5792 after');
  ok(b3.includes(NOW) && !b3.includes('5792 Ferguson') && b4.includes(NEW) && !b4.includes('4007 Broadway'), '… and on its own (built-in rule, same day)');
  ok(rd('legal2.js') === rd('subportal-app/public/legal2.js') || rd('legal2.js').includes('patch ADDRDATE'), 'legal2.js copies carry the rule (CRM / portal copy too)');
  ok(['legal2.js', 'subportal-app/public/legal2.js', 'tools/legal2/runtime.py'].every(f => rd(f).includes('patch ADDRDATE (owner 12/9')), 'the generator (tools/legal2/runtime.py) and every copy have the same rule');
  ok(/<script src="\/gc-address\.js"><\/script><!-- patch ADDRDATE[^>]*--><script src="\.\/legal2\.js">/.test(rd('subportal/index.html')) && /<script src="\/gc-address\.js"><\/script><!-- patch ADDRDATE[^>]*--><script src="\/legal2\.js">/.test(rd('subportal-app/index.html')), 'the bid site loads the helper before legal2.js (built page and its source)');
  ok(!/Ferguson|4007|Broadway/.test(fs.readdirSync(path.join(WT, 'subportal-app/src')).map(f => rd('subportal-app/src/' + f)).join('')), 'the bid-site sources (subportal-app/src) carry no street address (so no bundle rebuild was needed)');
}
{
  const OFF = await import(pathToFileURL(path.join(WT, 'website/landing/office.mjs')).href);
  ok(OFF.officeText('at 5792 Ferguson Road, Bartlett, TN 38134', new FD(TODAY)) === 'at 4007 Broadway Road, Bartlett, TN 38135' && OFF.officeText('headquartered on Broadway Road', new FD(AFTER)) === 'headquartered on Ferguson Road', 'website (landing/office.mjs): the office of the day');
  const py = d => execFileSync('python3', ['-B', '-c', 'import sys; sys.path.insert(0, "' + path.join(WT, 'tools') + '"); import gc_addr; print(gc_addr.company_address(' + (d ? '"' + d + '"' : '') + '))'], { encoding: 'utf8' }).trim();
  ok(py('2027-01-31') === NOW && py('2027-02-01') === NEW, 'the generators (tools/gc_addr.py): 2027-01-31 → 4007, 2027-02-01 → 5792');
  const pp = d => execFileSync('python3', ['-B', '-c', 'import sys; sys.path.insert(0, "' + path.join(WT, 'tools/printpack') + '"); import brand; print(brand.CO["addr1"])'], { encoding: 'utf8', env: Object.assign({}, process.env, { PRINTPACK_ADDR: d }) }).trim();
  ok(pp('now') === '4007 Broadway Rd' && pp('next') === '5792 Ferguson Rd', 'the print pack generator builds either set (PRINTPACK_ADDR=now|next)');
}

/* ═══ C ═══ */
section('C · the Owner setting (company-address.js)');
await (async () => {
  const CA = require(path.join(WT, 'netlify/functions/company-address.js'));
  const WHO = {
    owner: { ok: true, email: 'owner@example.com', role: 'admin', admin: true, office: false, exec: false },
    office: { ok: true, email: 'office@example.com', role: 'office', admin: false, office: true, exec: false },
    pm: { ok: true, email: 'pm@example.com', role: 'staff', admin: false, office: false, exec: false },
    exec: { ok: true, email: 'exec@example.com', role: 'admin', admin: true, office: false, exec: true },
    none: { ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' }
  };
  let as = 'owner'; const wrote = [];
  CA._test.D.auth = async () => WHO[as];
  CA._test.D.write = async v => { wrote.push(v); FAKEKV.gc_company_address = v; return true; };
  const call = async (who, method, body) => { as = who; B._reset(); const r = await CA.handler({ httpMethod: method, headers: { authorization: 'Bearer x', origin: 'https://crm.grayco-cs.com' }, body: body ? JSON.stringify(body) : '' }); return { st: r.statusCode, j: JSON.parse(r.body || '{}') }; };
  delete FAKEKV.gc_company_address;
  const g1 = await atA(TODAY, () => call('owner', 'GET'));
  ok(g1.st === 200 && g1.j.address === NOW && g1.j.canEdit === true && g1.j.config.switchOn === '2027-02-01', 'GET as the Owner: 4007 today, may edit', g1);
  for (const w of ['office', 'pm', 'exec']) { const g = await call(w, 'GET'); ok(g.st === 200 && g.j.canEdit === false, 'GET as ' + w + ': read-only'); }
  ok((await call('none', 'GET')).st === 401, 'GET signed out: 401');
  for (const w of ['office', 'pm', 'exec']) {
    const r = await call(w, 'POST', { switchOn: '2026-12-10' });
    ok(r.st === 403 && !wrote.length, 'POST as ' + w + ': 403, nothing saved', r);
  }
  ok((await call('owner', 'POST', { switchOn: '31/01/2027' })).st === 400 && (await call('owner', 'POST', { current: 'Bartlett' })).st === 400 && !wrote.length, 'POST as the Owner with a bad date / address: 400, nothing saved');
  const p = await atA(TODAY, () => call('owner', 'POST', { switchOn: '2027-01-15' }));
  ok(p.st === 200 && wrote.length === 1 && wrote[0].v === 2 && /^[0-9a-f]{64}$/.test(wrote[0].sig) && wrote[0].by === 'owner@example.com' && wrote[0].current === NOW && wrote[0].next === NEW, 'POST as the Owner: saved with v 2, a signature and who saved it', wrote[0]);
  B._reset(); await B.refreshAddress();
  ok(at(Date.parse('2027-01-14T18:00:00Z'), () => B.companyAddress()) === NOW && at(Date.parse('2027-01-15T18:00:00Z'), () => B.companyAddress()) === NEW, 'every server output follows the Owner\'s new day (Jan 15)');
  FAKEKV.gc_company_address = Object.assign({}, wrote[0], { switchOn: '2026-12-01' });   /* someone edits the row by hand: the signature no longer matches */
  B._reset(); await B.refreshAddress();
  ok(at(TODAY, () => B.companyAddress()) === NOW && B.addressConfig().switchOn === '2027-02-01', 'a hand-edited gc_kv row (signature broken) is ignored: the defaults apply');
  FAKEKV.gc_company_address = { current: NEW, next: NEW, switchOn: '' };   /* what an r156–r158 CRM could have saved */
  B._reset(); await B.refreshAddress();
  ok(at(TODAY, () => B.companyAddress()) === NOW, 'an old unsigned save (5792 / no date) is ignored too');
  delete FAKEKV.gc_company_address; B._reset();
  /* _lib/brand.js now also reads the CRM's users list (gc_kv "users", for the sender's signature) from the same database */
  /* STALE: patch MAILGUARD — the mail guard (through pause.js) first checks which table it keeps its counters in (gc_guard_kv?select=key&limit=1, read only) */
  const MGPROBE = /^https:\/\/db\.test\/rest\/v1\/gc_guard_kv\?select=key&limit=1$/;
  ok(!NET.some(u => !MGPROBE.test(u) && !/^https:\/\/db\.test\/rest\/v1\/gc_kv\?select=value&key=eq\.(gc_company_address|users)$/.test(u)), 'no other network call was made', NET.filter(u => !MGPROBE.test(u) && !/key=eq\.(gc_company_address|users)$/.test(u)).slice(0, 5));
})();

/* ═══ D ═══ */
section('D · static files: 4007 now, the 5792 copies ready, the one-step switch');
const PDFT = f => execFileSync('pdftotext', ['-q', path.join(WT, f), '-'], { encoding: 'utf8' });
{
  const pdfs = fs.readdirSync(path.join(WT, 'print')).filter(f => /\.pdf$/.test(f));
  const bad = pdfs.filter(f => { const a = PDFT('print/' + f), b = PDFT('print/next/' + f); return !a.includes(NOW) || /Ferguson|38134/.test(a) || !b.includes(NEW) || /Broadway|38135/.test(b); });
  ok(pdfs.length === 20 && bad.length === 0, 'print pack: 20 PDFs show 4007 (print/) with a 5792 copy each (print/next/)', bad);
  const th = fs.readdirSync(path.join(WT, 'print/thumbs')).length;
  ok(th === 19 && fs.readdirSync(path.join(WT, 'print/next/thumbs')).length === th, 'print pack thumbnails: both sets (' + th + ')');
  const DOCX = f => execFileSync('unzip', ['-p', path.join(WT, f), 'word/document.xml'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const kept = fs.readdirSync(path.join(WT, 'tools/addr_next/company-docs/01667c529f454cf1'));
  const badD = kept.filter(f => /\.docx$/.test(f)).filter(f => !DOCX('company-docs/01667c529f454cf1/' + f).includes(NOW) || !DOCX('tools/addr_next/company-docs/01667c529f454cf1/' + f).includes(NEW));
  ok(kept.length === 8 && badD.length === 0 && PDFT('company-docs/01667c529f454cf1/GrayCo_Lead_Decon_Unit_Setup_Checklist.pdf').includes(NOW) && PDFT('tools/addr_next/company-docs/01667c529f454cf1/GrayCo_Lead_Decon_Unit_Setup_Checklist.pdf').includes(NEW), 'company-docs written programs (7 Word + 1 PDF): 4007 now, the 5792 copies in tools/addr_next/', badD);
  const pages = ['coupon.html', 'giveaway.html', 'partner.html', 'roofcheck.html', 'portal.html', 'esign-consent.html', 'portal-terms.html', 'sub-terms.html', 'sub-privacy.html'];
  const badP = pages.filter(f => /5792 Ferguson|38134/.test(rd(f)) || !rd(f).includes('<span data-gc-addr>' + NOW + '</span>') || !/<script src="\/gc-address\.js"/.test(rd(f)));
  ok(badP.length === 0, 'static pages: the address is a <span data-gc-addr> written as 4007 and filled by /gc-address.js (' + pages.length + ' pages)', badP);
  const web = rd('website/index.html');
  ok(/"streetAddress": "4007 Broadway Road"[^}]*"postalCode": "38135"/.test(web) && /"address": "4007 Broadway Road, Bartlett, TN 38135"/.test(web), 'website: Google\'s address and the built-in content are written with 4007');
  for (const f of ['legal2.js', 'subportal/legal2.js', 'subportal-app/public/legal2.js']) { const d = rd(f).split('\n').find(l => l.startsWith('var DATA = ')); ok(d.includes(NOW) && !d.includes('5792'), f + ': the text is written with 4007'); }
  /* the switch, in a copy of the repository */
  const cp = path.join(tmp, 'repo');
  execFileSync('bash', ['-c', 'mkdir -p "$1" && cd "$2" && tar --exclude=.git --exclude=planbuilder --exclude=training --exclude=roofscout --exclude=node_modules -cf - . | (cd "$1" && tar xf -)', 'x', cp, WT]);
  const sw = args => { try { return { code: 0, out: execFileSync('python3', ['-B', path.join(cp, 'tools/addr_switch.py')].concat(args), { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: String(e.stdout || '') }; } };
  const c0 = sw(['--check']);
  ok(c0.code === 0 && /would copy  print\/door-hanger\.pdf/.test(c0.out) && /would edit  esign-consent\.html/.test(c0.out) && /addr_switch: \d+ file\(s\) still show/.test(c0.out), 'addr_switch.py --check lists the files, changes nothing', c0.out.split('\n').slice(-2));
  const r0 = sw([]);
  ok(r0.code === 1 && /Nothing changed/.test(r0.out) && fs.readFileSync(path.join(cp, 'esign-consent.html'), 'utf8').includes(NOW), 'addr_switch.py refuses before the move day (today ' + new RD().toISOString().slice(0, 10) + ')', r0.out);
  const r1 = sw(['--force']);
  const after = execFileSync('pdftotext', ['-q', path.join(cp, 'print/door-hanger.pdf'), '-'], { encoding: 'utf8' });
  ok(r1.code === 0 && /switched \d+ file\(s\)/.test(r1.out) && after.includes(NEW) && fs.readFileSync(path.join(cp, 'esign-consent.html'), 'utf8').includes('<span data-gc-addr>' + NEW + '</span>') && /"streetAddress": "5792 Ferguson Road"/.test(fs.readFileSync(path.join(cp, 'website/index.html'), 'utf8')), 'addr_switch.py --force: PDFs, static pages, website switched', r1.out.split('\n').slice(-3));
  ok(fs.readFileSync(path.join(cp, 'legal2.js'), 'utf8').includes("'4007 Broadway Rd, Bartlett, TN 38135'; })();"), 'addr_switch.py leaves legal2.js\'s built-in rule as it is (only its text switches)');
  const r2 = sw([]);
  ok(r2.code === 0 && /already switched/.test(r2.out), 'a second run: "already switched"', r2.out);
}

/* ═══ E ═══ */
if (NOB) { console.log('\n(--no-browser: E skipped)'); }
else {
  section('E · in the browser (offline CRM harness, fake clock)');
  const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
  const { computer, signIn, waitFor, cset, cloud, onFn, sleep } = H;
  cloud.clear();
  cset('users', [{ id: 'UW', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', active: true },
    { id: 'UO', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
    { id: 'UP', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  /* the real company-address function behind the harness; who is asking = the computer that asks */
  const CA = require(path.join(WT, 'netlify/functions/company-address.js'));
  const ROLE = { 'wjohnson@grayco-cs.com': { role: 'admin', admin: true }, 'office@grayco-cs.com': { role: 'office', admin: false, office: true }, 'pm@grayco-cs.com': { role: 'staff', admin: false } };
  let saved = null;
  onFn('company-address', async ({ body, method, A }) => {
    CA._test.D.auth = async () => Object.assign({ ok: true, email: A.who, office: false, exec: false }, ROLE[A.who] || { ok: false, code: 401 });
    CA._test.D.write = async v => { saved = v; FAKEKV.gc_company_address = v; return true; };
    B._reset();
    const r = await CA.handler({ httpMethod: method, headers: { authorization: 'Bearer t' }, body: body ? JSON.stringify(body) : '' });
    return { status: r.statusCode, body: JSON.parse(r.body) };
  });
  const CLOCKJS = `(function(){ var RD = Date; window.__gcOff = 0; try { var o = +sessionStorage.getItem('__gcOff'); if (o) window.__gcOff = o; } catch (e) {}
    function FD(){ var a = [].slice.call(arguments); if (!(this instanceof FD)) return new RD(FD.now()).toString(); return a.length ? new (Function.prototype.bind.apply(RD, [null].concat(a)))() : new RD(FD.now()); }
    FD.prototype = RD.prototype; FD.now = function(){ return RD.now() + window.__gcOff; }; FD.parse = RD.parse; FD.UTC = RD.UTC; window.Date = FD; })();`;
  const setDay = (A, iso) => A.ev(t => { window.__gcOff = t - (Date.now() - window.__gcOff); }, Date.parse(iso));
  const open = async email => { const A = await computer(email.split('@')[0], { build: WT, init: CLOCKJS }); A.who = email; ok(await signIn(A, email, 20000), 'signed in as ' + email); await waitFor(A, () => !!(window._gcADDR2 && window.GC_BRAND && window._gcAut && window._gcCo && window._gcDocLib), null, 90000); return A; };
  const surfaces = A => A.ev(() => {
    const paper = '<div style="padding:4px">GrayCo Construction Services, LLC · 5792 Ferguson Rd, Bartlett, TN 38134 · (901) 585-0944</div>';
    let lh = ''; try { lh = window._gcCo.letterhead('construction').address; } catch (e) { lh = 'ERR ' + e.message; }
    let lib = ''; try { const t = window._gcDocLib.builtins().find(x => x && x.id === 'gcb_esign_consent'); lib = t ? t.body : 'none'; } catch (e) { lib = 'ERR'; }
    return { a: window._gcCompanyAddress(), brand: window.GC_BRAND.address, zip: window.GC_BRAND.zip, paper: window._gcAut.brandHtml(paper), lh, lib: lib.indexOf('4007 Broadway') > -1 ? '4007' : lib.indexOf('5792 Ferguson') > -1 ? '5792' : lib.slice(0, 40) };
  });
  const own = await open('wjohnson@grayco-cs.com');
  try {
    await setDay(own, '2026-12-09T18:00:00Z');
    const s1 = await surfaces(own);
    ok(s1.a === NOW && s1.brand === NOW && s1.zip === '38135' && s1.paper.includes(NOW) && !s1.paper.includes('5792') && s1.lh === NOW && s1.lib === '4007', 'CRM today: helper, GC_BRAND (zip 38135), a saved paper with 5792, the letterhead and the E-SIGN consent all show 4007', s1);
    await setDay(own, '2027-02-01T06:30:00Z');
    const s2 = await surfaces(own);
    ok(s2.a === NEW && s2.brand === NEW && s2.zip === '38134' && s2.paper.includes(NEW) && s2.lh === NEW, 'CRM on Feb 1 (12:30 AM Central): helper, GC_BRAND (zip 38134), the saved paper and the letterhead show 5792', s2);
    await setDay(own, '2027-02-01T05:30:00Z');
    ok((await own.ev(() => window._gcCompanyAddress())) === NOW, 'CRM on Jan 31 at 11:30 PM Central: still 4007');
    await setDay(own, '2026-12-09T18:00:00Z');
    /* ⚙ Admin → 🏢 Company address as the Owner */
    await own.ev(() => window._gcADDR2.pull());
    const ui = await own.ev(() => { const b = document.createElement('div'); b.id = 'gca-test'; document.body.appendChild(b); window._gcADDR2.render(b); return { owner: b.firstChild.getAttribute('data-gca-owner'), save: !!b.querySelector('#gca-save'), dis: b.querySelector('#gca-day').disabled, day: b.querySelector('#gca-day').value, cur: b.querySelector('#gca-cur').value, bg: b.querySelector('#gca-save') && b.querySelector('#gca-save').style.background }; });
    ok(ui.owner === '1' && ui.save && !ui.dis && ui.day === '2027-02-01' && ui.cur === NOW && !/1e2060|rgb\(30, 32, 96\)/i.test(ui.bg || ''), 'Admin → Company address (Owner): the inputs and Save, move day 2027-02-01, current 4007', ui);
    const n0 = own.fn.length;
    await own.ev(() => { const b = document.getElementById('gca-test'); b.querySelector('#gca-day').value = '2026-12-10'; b.querySelector('#gca-save').click(); });
    const msg = await waitFor(own, () => { const m = document.querySelector('#gca-test #gca-msg'); return m && /Saved|Not|server/.test(m.textContent) ? m.textContent : ''; }, null, 15000);
    ok(/Saved for everyone/.test(msg || '') && saved && saved.switchOn === '2026-12-10' && saved.by === 'wjohnson@grayco-cs.com' && own.fn.slice(n0).some(x => x.name === 'company-address' && x.method === 'POST'), 'the Owner moves the day to Dec 10: saved through the server (signed), no pop-up', { msg, saved });
    ok((await own.ev(() => window._gcCompanyAddress())) === NOW, 'Dec 9: still 4007');
    await setDay(own, '2026-12-10T18:00:00Z');
    ok((await own.ev(() => window._gcCompanyAddress())) === NEW && (await own.ev(() => window.GC_BRAND.zip)) === '38134', 'Dec 10 (the Owner\'s new day): 5792 in the CRM');
    ok(at(Date.parse('2026-12-10T18:00:00Z'), () => { B._setAddress(saved); return B.companyAddress(); }) === NEW, '… and on the server');
    ok(own.dialogs.length === 0, 'no pop-ups as the Owner', own.dialogs);
  } finally { await own.close(); }
  delete FAKEKV.gc_company_address; saved = null; B._reset();
  for (const email of ['office@grayco-cs.com', 'pm@grayco-cs.com']) {
    const C = await open(email);
    try {
      await C.ev(() => window._gcADDR2.pull());
      const ui = await C.ev(() => { const b = document.createElement('div'); document.body.appendChild(b); window._gcADDR2.render(b); return { owner: b.firstChild.getAttribute('data-gca-owner'), save: !!b.querySelector('#gca-save'), dis: b.querySelector('#gca-day').disabled, ro: (b.querySelector('#gca-ro') || {}).textContent || '' }; });
      ok(ui.owner === '0' && !ui.save && ui.dis && /Only the Owner/.test(ui.ro), email + ': Admin → Company address is read-only (no Save)', ui);
      const r = await C.ev(() => fetch('/.netlify/functions/company-address', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ switchOn: '2026-12-10' }) }).then(x => x.status));
      ok(r === 403 && saved === null, email + ': the server refuses a save (403)', r);
      ok((await C.ev(() => window._gcCompanyAddress())) === NOW, email + ': the CRM shows 4007');
    } finally { await C.close(); }
  }
  /* the portal footer, the bid site's legal text, a static legal page, the print pack page — before / after */
  for (const [label, iso, want] of [['today', '2026-12-09T18:00:00Z', NOW], ['Feb 1', '2027-02-01T12:00:00Z', NEW]]) {
    const P = await computer('pub-' + label, { build: WT, init: CLOCKJS.replace("window.__gcOff = 0;", 'window.__gcOff = ' + (Date.parse(iso) - RD.now()) + ';') });
    try {
      const pg = P.page();
      await pg.goto('http://app.local/portal.html', { waitUntil: 'load' }); await sleep(800);
      const ft = await pg.evaluate(() => Array.from(document.querySelectorAll('[data-gc-addr]')).map(e => e.textContent));
      ok(ft.length > 0 && ft.every(x => x === want), 'portal footer (' + label + '): ' + want, ft);
      await pg.goto('http://app.local/subportal/index.html', { waitUntil: 'load' }); await sleep(800);
      const sel = await pg.evaluate(() => (window.GCLegal && window.GCLegal.data && window.GCLegal.data.seller) || '');
      ok(sel.includes(want), 'bid site legal text (' + label + '): ' + want, sel);
      await pg.goto('http://app.local/esign-consent.html', { waitUntil: 'load' }); await sleep(500);
      const es = await pg.evaluate(() => document.body.innerText);
      ok(es.includes(want) && !es.includes(want === NOW ? NEW : NOW), 'E-SIGN consent page (' + label + '): ' + want);
      await pg.goto('http://app.local/print/index.html', { waitUntil: 'load' }); await sleep(600);
      const hrefs = await pg.evaluate(() => Array.from(document.querySelectorAll('a[href$=".pdf"]')).map(a => a.getAttribute('href')));
      ok(hrefs.length > 10 && hrefs.every(h => want === NOW ? !/^next\//.test(h) : /^next\//.test(h)), 'print pack page (' + label + '): links ' + (want === NOW ? 'the 4007 PDFs' : 'the 5792 copies in next/'), hrefs.slice(0, 3));
      ok(P.errs.filter(e => !/supabase|Failed to fetch|NetworkError/i.test(e)).length === 0 && P.dialogs.length === 0, 'no page errors, no pop-ups (' + label + ')', P.errs.slice(0, 3));
    } finally { await P.close(); }
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
globalThis.fetch = realFetch;
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
