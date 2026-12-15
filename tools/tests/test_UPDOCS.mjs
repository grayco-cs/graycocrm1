// test_UPDOCS.mjs <build-dir> — patch UPDOCS (owner 12/14, the admin on his iPhone, GrayCo Field 🏠 Home tile "🧾 Snap a receipt"):
// "Snap a receipt on this home page should also be upload documents … put what job it's for if it's a company documents etc and if it's
//  multiple jobs or documents it should read and suggest which job it goes too … Can still send off without project if can't tell but that
//  will be for office to approve where it goes".
//   A (node): tools/updocs_tail.js = the page's UPDOCS block, word for word; the patch is idempotent; no alert / confirm / prompt in it.
//   B (browser, offline harness GC_HARNESS, made-up data, iPhone admin): the Home tile is 🧾 Receipt / 📄 Upload documents; 3 files —
//     a permit naming a job's address (read by the REAL doc-post reader → "Suggested: Sample Roof — because the address … matches"; a blank
//     Send stops once and points at it; ✓ Use), a vendor agreement marked 🏢 Company document (→ 📁 Company documents via gc-portal
//     docs-add, the real library rules), an unknown note left blank (→ the office queue: ✅ Approvals "📄 Where does this go?"); the job
//     file is on the job's documents, staff only; the admin opens the card from Field ✅ Approvals, picks a job, ✅ Approve → on that job.
//     🧾 Receipt still opens the same expense form. No page errors, no dialogs, no sideways scroll.
//   C: a PM — the office card is not his (role), the waiting document is not listed for him.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/updocs';
const build = path.resolve(process.argv[2] || '.');
const FN = path.join(build, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

console.log('A. node — the block, the patch');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const blk = (() => { const m = T.match(/<script id="gc-patch-updocs">\n([\s\S]*?)\n<\/script>/); return m ? m[1] : null; })();
const SRC = fs.readFileSync(path.join(build, 'tools/updocs_tail.js'), 'utf8').replace(/\n+$/, '');
ok(blk === SRC, 'tools/updocs_tail.js = the UPDOCS block in index.html, word for word');
ok(T.indexOf('<script id="gc-patch-updocs">') > -1 && T.indexOf('<script id="gc-patch-updocs">') < T.indexOf('<script id="gc-patch-pmfield">'), 'the block sits right before PMFIELD');
ok((T.match(/patch UPDOCS: 🧾 Receipt \/ 📄 Upload documents \*\//g) || []).length === 1, 'PMFIELD\'s 🧾 tile asks UPDOCS once');
{ const tmp = path.join(SHOTS, 'idem.html'); fs.writeFileSync(tmp, T); const o = execFileSync('python3', [path.join(build, 'tools/patch_UPDOCS.py'), tmp], { encoding: 'utf8' }).trim(); ok(o === 'already patched' && fs.readFileSync(tmp, 'utf8') === T, 'patch_UPDOCS.py is idempotent', o); fs.unlinkSync(tmp); }
ok(!/\b(alert|confirm|prompt)\s*\(/.test(SRC.replace(/\/\*[\s\S]*?\*\//g, '')), 'no alert / confirm / prompt');
ok(!/#0F1D2F|#14202E|#1e3a8a|#172554|navy/i.test(SRC.replace(/\/\*[\s\S]*?\*\//g, '')), 'no navy in the UI');

/* the server, in memory (no network) */
const kv = {};
const fakeLib = { kvGet: async k => kv[k], kvCas: async (k, fn) => { const nv = fn(kv[k] === undefined ? undefined : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { value: kv[k] }; }, alertsApi: () => ({ recipients: async () => [] }), sb: async () => ({ ok: false }) };
require.cache[require.resolve(path.join(FN, 'bid-inbox.js'))] = { id: 'bi', filename: 'bi', loaded: true, exports: { _lib: fakeLib } };
const G = require(path.join(FN, '_lib/gcp.js'));
const CF = require(path.join(FN, '_lib/cofiles.js'));
const DOCPOST = require(path.join(FN, 'doc-post.js'));
const sel = require(path.join(FN, 'selections.js'))._sel;
const pdf = (head, title, lines) => sel.buildPdf([{ t: 'title', text: head }, { t: 'h', text: title }].concat(lines.map(x => ({ t: 'p', text: x }))));
const FILES = new Map();
const ref = (buf, ext) => { const r = 'sb:crm-files/' + crypto.createHash('sha256').update(buf).digest('hex') + '.' + (ext || 'pdf'); FILES.set(r, { buf, ext: ext || 'pdf' }); return r; };
const PERMIT = pdf('City of Memphis', 'Building Permit', ['Permit No: 2041', 'Property address: 101 Demo St, Memphis, TN 38103']);
const VENDOR = pdf('Sample Supply Co', 'Vendor Agreement', ['Between Sample Supply Co and GrayCo Construction Services', 'Term: 12 months']);
const MYSTERY = pdf('Notes', 'Things to remember', ['Call back about the thing']);
const PROJECTS = [{ id: 'P1', name: 'Sample Roof', client: 'Test Client One', address: '101 Demo St, Memphis, TN 38103', autoPO: 'O046', pm: 'Demo PM', status: 'Active', type: 'Roofing' },
  { id: 'P2', name: 'Kitchen - Oak', client: 'Test Client Two', address: '202 Demo Ave, Memphis, TN 38104', autoPO: 'O047', pm: 'Demo PM', status: 'Active', type: 'Remodel' }];

const H = await import(pathToFileURL(HARNESS).href);
const { sleep, waitFor } = H;
const acct = n => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === n);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', PROJECTS.map(p => Object.assign({ updatedAt: ago(1) }, p)));
H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('subs', []); H.cset('expenses', []);

const SRV = { reads: [], portal: [] };
H.onFn('doc-post', async ({ body }) => {
  if (body && body.action === 'read') {
    SRV.reads.push(body);
    const crm = { projects: PROJECTS, subs: [], vendors: [] };
    const items = []; for (const it of (body.items || [])) items.push(await DOCPOST._t.readOne(it, body, crm, async r => FILES.get(r) || null));
    return { ok: true, items };
  }
  if (body && body.action === 'signed') return { ok: true, items: [] };
  return { ok: true, items: [] };
});
async function mockPortal(c){
  await c.ctx.route('**/.netlify/functions/gc-portal', async r => {
    const req = r.request(); const tok = (req.headers()['authorization'] || '').replace(/^Bearer /, '');
    const m = /^utok-(u-[a-z0-9]+)-\d+$/.exec(tok); const em = m && Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === m[1]);
    const role = em ? H.ACCOUNTS[em].role : ''; const lvl = role === 'admin' ? 'admin' : role === 'office' ? 'office' : role ? 'staff' : '';
    const hire = lvl === 'admin' || (lvl === 'office' && CF.hireOk({ email: em }));
    const J = (st, b) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (!lvl) return J(401, { ok: false, error: 'Sign in' });
    let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) {}
    SRV.portal.push(Object.assign({ who: em }, b));
    if (b.action === 'docs-list') return J(200, { ok: true, level: lvl, hire, docs: G.docsForStaff(await G.companyDocs(lvl !== 'staff'), lvl, hire), kinds: G.DOC_KINDS, folders: G.DOC_FOLDERS, cfg: G.cfgClean({}) });
    if (/^docs-(add|flags|remove|cfg)$/.test(b.action) && lvl === 'staff') return J(403, { ok: false, error: 'Only an admin or the office can change the company documents.' });
    const x = b.action === 'docs-add' ? await G.docAdd({}, b, { email: em }) : b.action === 'docs-flags' ? await G.docFlags(b, { email: em }) : b.action === 'docs-remove' ? await G.docRemove(b, { email: em }) : { code: 200, out: { ok: true } };
    return J(x.code, x.out);
  });
}
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, init: IPHONE }); OPEN.push(c);
  await mockPortal(c);
  await H.signIn(c, email, 9000);
  await waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 45000);
  await waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcUpDocs && !!window._gcPostDoc && !!window._gcCompanyLib, null, 30000);
  await c.page().exposeFunction('nodeStore', async (b64, name) => { const buf = Buffer.from(b64, 'base64'); const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, 'pdf'])[1].toLowerCase(); return { ref: ref(buf, ext), type: 'application/pdf', size: buf.length }; });
  await c.ev(() => { window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), (o && o.name) || f.name); }; window._gcFilesUploadNow = async () => {}; });
  await sleep(1500);
  return c;
}
async function shot(c, name){ try { await c.page().screenshot({ path: path.join(SHOTS, name) }); } catch (e) { console.log('    (screenshot ' + name + ': ' + e.message + ')'); } }
const home = async c => { await c.ev(() => { document.querySelectorAll('#gc-ud-sheet,.gc-ra-sheet,.gc-fh-sheet,.gcfp-sheet,._gcSheetOv,#_gcJobDash,#_gcLogExpOv').forEach(o => o.remove()); const h = document.querySelector('#gc-fh-tabs [data-t="home"]'); if (h) h.click(); }); await sleep(900); };
async function tap(c, selr){
  const L = c.page().locator(selr).first();
  await L.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await sleep(150);
  const bb = await L.boundingBox().catch(() => null);
  const free = bb ? await L.evaluate((e, p) => { const h = document.elementFromPoint(p.x, p.y); return !!h && (h === e || e.contains(h)); }, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }).catch(() => false) : false;
  if (bb && free) await c.page().touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await L.evaluate(e => e.click()).catch(() => {});
  await sleep(600);
}
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 25000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(400); } try { return await fn(); } catch (e) { return null; } };
const rowTxt = (c, n) => c.ev(n => { const r = [...document.querySelectorAll('#gc-ud-sheet [data-ud-row]')].find(x => x.querySelector('.nm b') && x.querySelector('.nm b').textContent === n); return r ? r.innerText : ''; }, n);
const rowSel = n => `#gc-ud-sheet [data-ud-row]:has(.nm b:text-is("${n}"))`;
const pdocs = c => c.ev(() => ((window._crm && window._crm.projectDocs) || []).map(d => ({ id: d.id, name: d.name, pid: d.pid, portalShare: d.portalShare, shareSubs: d.shareSubs, cat: d.cat, up: d.upReview || null, archived: !!d.archived, docRead: !!d.docRead })));

try {
  console.log('B. the admin on an iPhone');
  const a = await phone(NICK, 'nick');
  await home(a);
  const t0 = await a.ev(() => { const t = document.querySelector('#_gcJobPick .gc-pmf-q .gc-ud-split'); return t ? { txt: t.innerText.replace(/\s+/g, ' '), halves: [...t.children].map(b => b.getAttribute('data-pmf-a') || b.getAttribute('data-ud-a')), h: [...t.children].map(b => Math.round(b.getBoundingClientRect().height)), quick: [...document.querySelectorAll('#_gcJobPick .gc-pmf-q [data-pmf-a]')].map(b => b.getAttribute('data-pmf-a')), sw: document.scrollingElement.scrollWidth, iw: innerWidth } : null; });
  ok(t0 && /🧾 Receipt/.test(t0.txt) && /📄 Upload documents/.test(t0.txt) && t0.halves.join() === 'receipt,open', 'Home: one tile 🧾 Receipt / 📄 Upload documents', t0);
  ok(t0 && t0.h.every(x => x >= 72) && t0.quick.includes('receipt') && t0.sw <= t0.iw + 1, 'both halves are big tap targets; the 🧾 receipt button is the same quick action; no sideways scroll', t0);
  await a.ev(() => document.querySelector('#_gcJobPick .gc-ud-split').scrollIntoView({ block: 'center' }));
  await shot(a, 'updocs_home_tile_iphone.png');

  // 🧾 Receipt: unchanged — the same expense form
  await tap(a, '#_gcJobPick .gc-ud-split [data-pmf-a="receipt"]');
  ok(!!(await waitFor(a, () => !!document.getElementById('_gcLogExpOv'), null, 6000)), '🧾 Receipt opens the same expense form (W._gcFieldLogExpense)');
  await home(a);

  // 📄 Upload documents
  await tap(a, '#_gcJobPick .gc-ud-split [data-ud-a="open"]');
  ok(!!(await waitFor(a, () => !!document.querySelector('#gc-ud-sheet [data-ud-file]'), null, 6000)), '📄 Upload documents opens the upload sheet (📷 Scan / 📁 Pick files)');
  const fn0 = a.fn.length;
  await a.page().setInputFiles('#gc-ud-sheet [data-ud-file]', [
    { name: 'Permit 2041.pdf', mimeType: 'application/pdf', buffer: PERMIT },
    { name: 'Vendor Agreement - Sample Supply.pdf', mimeType: 'application/pdf', buffer: VENDOR },
    { name: 'notes 7.pdf', mimeType: 'application/pdf', buffer: MYSTERY }]);
  await waitFor(a, () => document.querySelectorAll('#gc-ud-sheet [data-ud-row]').length === 3 && !document.querySelector('#gc-ud-sheet [data-ud-st]'), null, 20000);
  const r1 = await rowTxt(a, 'Permit 2041.pdf'), r2 = await rowTxt(a, 'Vendor Agreement - Sample Supply.pdf'), r3 = await rowTxt(a, 'notes 7.pdf');
  ok(SRV.reads.length >= 3 && SRV.reads.every(b => !b.pid), 'each file was read by the CRM\'s reader (doc-post read, no job given)', SRV.reads.length);
  ok(/💡 Suggested: Sample Roof — because the address 101 Demo St, Memphis, TN 38103 matches this job/.test(r1) && /Looks like: Building permit|Looks like: Permit/i.test(r1), 'the permit: "💡 Suggested: Sample Roof — because the address … matches this job", looks like a permit', r1);
  ok(/Suggested: 🏢 Company document · Company contract/.test(r2), 'the vendor agreement: suggested 🏢 Company document · Company contract', r2);
  ok(/No job found on it/.test(r3) && !/Suggested/.test(r3), 'the note: no job found — pick one or leave it blank', r3);
  await shot(a, 'updocs_suggestions_iphone.png');
  // the vendor agreement: marked 🏢 Company document with the pulldown (not the suggestion button)
  await a.page().locator(rowSel('Vendor Agreement - Sample Supply.pdf') + ' [data-ud-dest]').selectOption('co');
  const catV = await a.ev(() => { const r = [...document.querySelectorAll('#gc-ud-sheet [data-ud-row]')].find(x => /Vendor Agreement/.test(x.textContent)); const s = r && r.querySelector('[data-ud-cat]'); return s ? s.value : ''; });
  ok(catV === 'contract', 'marked 🏢 Company document — its category is guessed (Company contract)', catV);
  // a blank Send with a suggestion waiting: stops once and points at it
  await tap(a, '#gc-ud-sheet [data-ud-send]');
  const nud = await a.ev(() => ({ msg: (document.querySelector('#gc-ud-sheet [data-ud-msg]') || {}).textContent || '', nudge: [...document.querySelectorAll('#gc-ud-sheet [data-ud-row].nudge')].map(r => r.querySelector('.nm b').textContent), sent: !!document.querySelector('#gc-ud-sheet [data-ud-done]') }));
  ok(/This file has a suggested job — tap ✓ Use, or tap Send again/.test(nud.msg) && nud.nudge.join() === 'Permit 2041.pdf' && !nud.sent, 'Send with the permit still blank: it suggests the job first (nothing sent yet)', nud);
  await shot(a, 'updocs_suggest_before_send_iphone.png');
  await tap(a, rowSel('Permit 2041.pdf') + ' [data-ud-use]');
  const used = await a.ev(() => { const r = [...document.querySelectorAll('#gc-ud-sheet [data-ud-row]')].find(x => /Permit 2041/.test(x.textContent)); return { v: r.querySelector('[data-ud-dest]').value, t: r.innerText, sum: document.querySelector('#gc-ud-sheet [data-ud-sum]').textContent }; });
  ok(used.v === 'j:P1' && /✓ Suggested/.test(used.t) && /1 to job · 1 company · 1 for the office to place/.test(used.sum), '✓ Use: one tap — the permit goes to Sample Roof; 1 job · 1 company · 1 for the office', used);
  await tap(a, '#gc-ud-sheet [data-ud-send]');
  await waitFor(a, () => document.querySelectorAll('#gc-ud-sheet [data-ud-done]').length === 3, null, 15000);
  const d1 = await rowTxt(a, 'Permit 2041.pdf'), d2 = await rowTxt(a, 'Vendor Agreement - Sample Supply.pdf'), d3 = await rowTxt(a, 'notes 7.pdf');
  ok(/✅ → Sample Roof · Documents › Permits \(staff only\)/.test(d1), 'sent: the permit → Sample Roof · Documents › Permits (staff only)', d1);
  ok(/✅ → 📁 Company documents · Company contract/.test(d2), 'sent: the vendor agreement → 📁 Company documents · Company contract', d2);
  ok(/📨 → ✅ Approvals: "Where does this go\?" — the office picks the job/.test(d3), 'sent: the note → ✅ Approvals "Where does this go?" for the office', d3);
  await shot(a, 'updocs_sent_iphone.png');
  const P = await pdocs(a);
  const pj = P.find(d => d.name === 'Permit 2041.pdf'), pq = P.find(d => d.name === 'notes 7.pdf');
  ok(pj && pj.pid === 'P1' && pj.portalShare === false && pj.shareSubs === false && pj.cat === 'Permits' && pj.docRead, 'the permit is on Sample Roof\'s documents (projectDocs) — not on a portal, not shared with subs, marked read', pj);
  ok(pq && pq.pid === '' && pq.up && pq.up.status === 'waiting' && pq.portalShare === false && !P.some(d => d.name === 'Vendor Agreement - Sample Supply.pdf'), 'the note waits with no job (upReview) — the company paper is not on any job', pq);
  const kd = (kv['gc_company_docs'] || []).find(d => d.name === 'Vendor Agreement - Sample Supply.pdf');
  ok(kd && kd.folder === 'legal' && kd.access === 'office' && kd.shareGc === false && kd.cocat === 'contract' && SRV.portal.filter(x => x.action === 'docs-add').every(x => x.sendToGcs === false), 'in 📁 Company documents (gc-portal docs-add): Legal & contracts, admins + office, never shared / sent to GCs', kd);
  const cloud = await until(() => { const l = H.cget('projectDocs') || []; return l.some(d => d.name === 'Permit 2041.pdf' && d.pid === 'P1') && l.some(d => d.name === 'notes 7.pdf' && d.upReview) ? l : null; }, 25000);
  ok(!!cloud, 'saved to the database (projectDocs)', (H.cget('projectDocs') || []).map(d => d.name));
  const sentCalls = a.fn.slice(fn0).filter(f => /Permit 2041|Vendor Agreement|notes 7/.test(JSON.stringify(f.body || '')) && !(f.name === 'doc-post' && f.body && f.body.action === 'read') && !(f.name === 'gc-portal' && f.body && f.body.action === 'docs-add') && !(f.name === 'appr-inbox' && f.body && f.body.op === 'report') && !(f.name === 'appr-away' && f.body && (f.body.op === 'audit' || f.body.op === 'notify')));   /* appr-away audit = who approved, from which device (staff only) */   /* appr-inbox report = the staff ✅ Approvals inbox (the office card) */
  ok(!sentCalls.length && !a.fn.slice(fn0).some(f => f.name === 'portal-sign' || (f.name === 'doc-post' && f.body && f.body.action === 'sign-post')), 'nothing went to a customer or a sub (only the reader and the company library were called with these files)', sentCalls.map(f => f.name));

  // the office queue in ✅ Approvals
  await a.ev(() => document.getElementById('gc-ud-sheet').remove());
  const set = await until(() => a.ev(() => { try { window._gcApprovalSetFresh && window._gcApprovalSetFresh(); } catch (e) {} const st = window._gcApprovalSet(); return ((st.groups || {}).other || []).filter(x => x && x.updocs).map(x => ({ id: x.id, title: x.title, sub: x.sub })); }).then(l => l.length ? l : null), 10000);
  ok(set && set.length === 1 && /📄 Where does this go\? — notes 7\.pdf/.test(set[0].title) && /could not tell|best guess/i.test(set[0].sub), 'the ONE approval set has the card "📄 Where does this go? — notes 7.pdf" (badge / Needs you count it)', set);
  await home(a);
  await tap(a, '#gc-fh-tabs [data-t="appr"]'); await sleep(800);
  let opened = false;
  const rv = await a.page().locator('[data-ra-a="approne"][data-id^="updocs_"]').first();
  if (await rv.count()) { await rv.scrollIntoViewIfNeeded().catch(() => {}); await shot(a, 'updocs_approvals_card_iphone.png'); await rv.evaluate(e => e.click()); opened = !!(await waitFor(a, () => !!document.querySelector('#gc-ud-sheet[data-ud-review]'), null, 5000)); }
  if (!opened) { const txt = await a.ev(() => document.body.innerText.includes('Where does this go?')); console.log('    (Field ✅ Approvals list: card text on screen = ' + txt + '; opening from the set)'); if (txt) await shot(a, 'updocs_approvals_card_iphone.png'); await a.ev(() => { const x = ((window._gcApprovalSet().groups || {}).other || []).find(y => y && y.updocs); x.act.f(); }); opened = !!(await waitFor(a, () => !!document.querySelector('#gc-ud-sheet[data-ud-review]'), null, 5000)); }
  ok(opened, '✅ Approvals → Review opens "📄 Where does this go?"');
  const rvT = await a.ev(() => document.querySelector('#gc-ud-sheet').innerText);
  ok(/notes 7\.pdf/.test(rvT) && /could not tell which job/.test(rvT) && /✅ Approve — file it there/.test(rvT) && /🗄 Archive — not needed \(kept, never deleted\)/.test(rvT), 'the card: the file, the CRM\'s best guess (none here), pick the job / company, ✅ Approve, 🗄 Archive', rvT);
  await a.page().selectOption('#gc-ud-sheet [data-ud-dest]', 'j:P2');
  await shot(a, 'updocs_office_pick_iphone.png');
  await tap(a, '#gc-ud-sheet [data-ud-approve]');
  const dec = await waitFor(a, () => { const e = document.querySelector('#gc-ud-sheet [data-ud-decided]'); return e ? e.textContent : null; }, null, 8000);
  ok(/✅ Filed on Kitchen - Oak · Documents \(staff only\)/.test(dec || ''), 'approved: filed on Kitchen - Oak', dec);
  const P2 = await pdocs(a), pq2 = P2.find(d => d.name === 'notes 7.pdf');
  ok(pq2 && pq2.pid === 'P2' && pq2.up.status === 'done' && pq2.portalShare === false, 'the document is on Kitchen - Oak now (upReview done), still staff only', pq2);
  const left = await a.ev(() => { try { window._gcApprovalSetFresh && window._gcApprovalSetFresh(); } catch (e) {} return ((window._gcApprovalSet().groups || {}).other || []).filter(x => x && x.updocs).length; });
  ok(left === 0, 'the card leaves ✅ Approvals', left);
  // one more waiting item for the PM check (left blank, unknown)
  await a.ev(() => document.getElementById('gc-ud-sheet') && document.getElementById('gc-ud-sheet').remove());
  await a.ev(() => window._gcUpDocs.open());
  await a.page().setInputFiles('#gc-ud-sheet [data-ud-file]', { name: 'misc scan.pdf', mimeType: 'application/pdf', buffer: MYSTERY });
  await waitFor(a, () => !!document.querySelector('#gc-ud-sheet [data-ud-row]') && !document.querySelector('#gc-ud-sheet [data-ud-st]'), null, 15000);
  await tap(a, '#gc-ud-sheet [data-ud-send]');
  await waitFor(a, () => !!document.querySelector('#gc-ud-sheet [data-ud-done]'), null, 10000);
  await until(() => (H.cget('projectDocs') || []).some(d => d.name === 'misc scan.pdf' && d.upReview && d.upReview.status === 'waiting'), 25000);
  ok(a.errs.length === 0, 'admin: no page errors', a.errs.slice(0, 3));
  ok(a.dialogs.length === 0, 'admin: no alert / confirm / prompt', a.dialogs);
  await a.close().catch(() => {}); OPEN.splice(OPEN.indexOf(a), 1);

  console.log('C. a PM');
  const p = await phone(PM, 'pm');
  await until(() => p.ev(() => ((window._crm && window._crm.projectDocs) || []).some(d => d.name === 'misc scan.pdf')), 20000);
  const pmv = await p.ev(() => ({ can: window._gcUpDocs.can(), items: window._gcUpDocs.items().length, rev: window._gcUpDocs.state().canReview, set: (() => { try { return ((window._gcApprovalSet().groups || {}).other || []).filter(x => x && x.updocs).length; } catch (e) { return -1; } })() }));
  ok(pmv.items === 0 && pmv.rev === false && pmv.set === 0, 'PM: the office card is not his (by role) — the waiting document is not listed for him', pmv);
  ok(p.errs.length === 0 && p.dialogs.length === 0, 'PM: no page errors, no dialogs', p.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`UPDOCS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
