// test_FILEDL.mjs [build-dir] — patch FILEDL (owner 12/14: a contract PDF in a job's Docs → Contracts showed in the list but its 📥
// download said "Couldn't download - No file"; the money strip said CONTRACT $0.00 with the contract PDF right there).
//   · resolve() on every record shape: ref only (the bug), data: URL, dataUrl, an expired Supabase signed URL, storage_path,
//     fileUrl on a Files & Docs grid file, nested file{}, an empty data: URL, a blob: URL from an old session, no file at all;
//   · 📥 on each good row really downloads (the browser's download event, the file's own name and bytes) — fresh bytes each click;
//   · the name opens the in-page viewer; a stored file missing from storage + the no-file records show "File missing — upload again",
//     their 📥 gives no download, and the job shows the staff count; ⬆ Upload again puts a new ref on the record;
//   · no contract amount + a contract file → "📄 Read contract amount from Contract_….pdf": the reader's amount is filled in, nothing is
//     saved until a person presses Save; an unclear paper leaves the amount blank; a crew role never sees the offer;
//   · the index.html patch is in place and idempotent; no page errors, no dialogs. Screenshots (desktop 1440 + phone 390).
// Usage: node tools/tests/test_FILEDL.mjs [dir with index.html + filedl.js]   (SHOTS=<dir> for the screenshots)
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/filedl';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── the index.html patch ── */
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(html.includes('if(window._gcFileDl){window._gcFileDl.download(ut);return}'), 'index: the Docs row 📥 calls _gcFileDl.download');
ok(html.includes('"data-gc-fdl-open":ut.id'), 'index: the Docs row name opens the viewer');
ok(html.includes('"data-gc-fdl-dl":_f.id||""'), 'index: the Files & Docs grid ⬇ Download calls _gcFileDl');
ok(/<script src="filedl\.js" defer><\/script>/.test(html), 'index: filedl.js is loaded');
const again = execFileSync('python3', [path.join(build, 'tools', 'patch_FILEDL.py'), path.join(build, 'index.html')]).toString();
ok(/already patched/.test(again), 'patch_FILEDL.py is idempotent', again);

/* ── the page ── */
const H = n => n.toString(16).padStart(2, '0').repeat(32);
const PRESENT = { [H(1)]: 1, [H(3)]: 1, [H(4)]: 1, [H(9)]: 1 };   /* in storage; H(5) is not */
const DOCS = [
  { id: 'D1', pid: 'P1', cat: 'Contracts', name: 'Contract_Sample Job #12 (signed copy).pdf', size: 647168, type: 'application/pdf', ref: 'sb:crm-files/' + H(1) + '.pdf', uploaded: '2026-10-22', by: 'Staff' },
  { id: 'D2', pid: 'P1', cat: 'Contracts', name: 'Proposal.pdf', size: 20, type: 'application/pdf', data: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 proposal').toString('base64'), uploaded: '2026-10-01', by: 'Staff' },
  { id: 'D3', pid: 'P1', cat: 'Permits', name: 'Permit.pdf', type: 'application/pdf', url: 'https://example.supabase.co/storage/v1/object/sign/crm-files/' + H(3) + '.pdf?token=expired', uploaded: '2026-09-01' },
  { id: 'D4', pid: 'P1', cat: 'Plans/Drawings', name: 'Plans.pdf', type: 'application/pdf', storage_path: 'crm-files/' + H(4) + '.pdf', uploaded: '2026-09-02' },
  { id: 'D5', pid: 'P1', cat: 'Receipts', name: 'Lost receipt.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + H(5) + '.pdf', uploaded: '2026-09-03' },
  { id: 'D6', pid: 'P1', cat: 'Other', name: 'Never saved.pdf', type: 'application/pdf', uploaded: '2026-09-04' },
  { id: 'D7', pid: 'P1', cat: 'Other', name: 'Notes.txt', type: 'text/plain', dataUrl: 'data:text/plain;base64,' + Buffer.from('hello notes').toString('base64'), uploaded: '2026-09-05' },
  { id: 'D8', pid: 'P1', cat: 'Other', name: 'Old blob.pdf', type: 'application/pdf', data: 'blob:https://crm.example/1234', uploaded: '2026-09-06' },
  { id: 'D9', pid: 'P1', cat: 'Other', name: 'Nested.pdf', file: { ref: 'sb:crm-files/' + H(9) + '.pdf' }, uploaded: '2026-09-07' },
  { id: 'D10', pid: 'P1', cat: 'Other', name: 'Empty data.pdf', data: 'data:application/pdf;base64,', uploaded: '2026-09-08' }
];
const FILES = [{ id: 'FL1', name: 'Site photo notes.txt', type: 'text/plain', fileUrl: 'data:text/plain;base64,' + Buffer.from('grid file').toString('base64'), size: 9, date: '2026-09-09' }];
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font:13px Inter,Arial,sans-serif;background:#f5f7fa;color:#14202e}main{max-width:1100px;margin:0 auto;padding:16px}
.tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:2px solid #e2e8f0}.tabs button{border:0;background:none;padding:6px 12px;font:600 12px inherit}
.money{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin:10px 0}.money div{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px}
.fold{background:#fff;border:1px solid #e2e8f0;border-radius:8px}.fh{display:flex;justify-content:space-between;padding:8px 12px;background:#f0f4ff;font-weight:700}
.r{display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid #e2e8f0;font-size:12px}.r>div:first-child{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-right:8px}
.r button{background:none;border:none;cursor:pointer;font-size:11px}.cat{padding:6px 12px 10px 34px}</style></head><body>
<main><h2 style="margin:0 0 6px">Sample Job #12</h2><div class="money"><div><small>CONTRACT</small><br><b>$0.00</b></div><div><small>Contract status</small><br><b style="color:#b45309">⚠ No signed contract on file</b></div></div>
<div class="tabs"><button>Overview</button><button>Files &amp; Docs (1/10)</button><button>Docs (10)</button></div>
<div style="margin-top:10px" class="fold"><div id="_jobDocs" class="fh">Documents (10)</div><div id="cats"></div></div>
<div id="grid" style="margin-top:10px"></div></main></body></html>`;

const browser = await chromium.launch();
const errors = [], dialogs = [];
async function setup(ctx, roleName){
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await page.route('**/*', r => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  await page.goto('https://crm.test/');
  await page.evaluate(({ DOCS, FILES, PRESENT, roleName }) => {
    const W = window;
    sessionStorage.setItem('grayco_subtab', 'docs');
    W.__GC_FILEDL_SB__ = 'https://sb.test';
    W._crm = { projects: [{ id: 'P1', name: 'Sample Job #12', status: 'active', contract: 0, files: FILES }], projectDocs: DOCS, users: [] };
    W._gcOpenProject = { id: 'P1' };
    W._gcRP = { role: () => roleName };
    W.__T = { list: 0, blobs: 0, viewer: [], enter: [], patch: [], pdfText: 'AGREEMENT\nThe Contract Sum shall be $48,250.00 (Forty-eight thousand two hundred fifty dollars).', stored: [] };
    const bytes = hash => new TextEncoder().encode('%PDF-1.4 file ' + hash + ' ' + 'x'.repeat(2000));
    W.fetch = async (url, o) => {
      if (/\/storage\/v1\/object\/list\//.test(url)) { W.__T.list++; const h = JSON.parse(o.body).search; return new Response(JSON.stringify(PRESENT[h] ? [{ name: h + '.pdf' }] : []), { status: 200 }); }
      return new Response('nope', { status: 404 });
    };
    W._gcFileBlob = async ref => { W.__T.blobs++; const h = /([0-9a-f]{64})/.exec(ref)[1]; if (!PRESENT[h]) { const e = new Error('not in the file storage yet'); e.kind = 'missing'; throw e; } return new Blob([bytes(h)], { type: 'application/pdf' }); };
    W._gcViewer = { open: o => { W.__T.viewer.push(o); } };
    W._gcPdfText = async () => W.__T.pdfText;
    W._gcCAmt = { read: t => { const m = /Contract Sum shall be \$([\d,]+\.\d\d)/.exec(t); return m ? { amount: parseFloat(m[1].replace(/,/g, '')), label: 'Contract Sum', conf: 3 } : { unsure: true, why: 'no labelled total in the file', cands: [] }; },
      camt2: { enter: async (pid, docId, v) => { W.__T.enter.push([pid, docId, v]); W._crm.projects[0].contract = v; return true; } } };
    W._gcxPatchJob = async (pid, patch) => { W.__T.patch.push([pid, patch]); return true; };
    W._gcStoreFile = async (f, o) => { W.__T.stored.push(o); return { ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', type: 'application/pdf', size: f.size, hash: 'a'.repeat(64) }; };
    W._setProjectDocs = fn => { W._crm.projectDocs = fn(W._crm.projectDocs); };
    /* the React Docs folder rows (the same markup as the patched component) */
    const cats = {}; DOCS.forEach(d => (cats[d.cat] = cats[d.cat] || []).push(d));
    const host = document.getElementById('cats');
    Object.keys(cats).forEach(c => {
      const sec = document.createElement('div'); sec.innerHTML = '<div class="fh" style="background:#fff;font-weight:500">▼ ' + c + ' <span style="background:#2563eb;color:#fff;border-radius:8px;padding:1px 6px;font-size:9px">' + cats[c].length + '</span></div>';
      const box = document.createElement('div'); box.className = 'cat';
      cats[c].forEach(d => {
        const r = document.createElement('div'); r.className = 'r';
        r.innerHTML = '<div title=""><b data-gc-fdl-open="' + d.id + '" style="cursor:pointer;text-decoration:underline;text-decoration-color:#cbd5e1"></b><span style="color:#94a3b8;margin-left:6px;font-size:10px">' + (d.size ? Math.round(d.size / 1024) + ' KB' : '') + ' · ' + d.uploaded + ' · ' + (d.by || '') + '</span></div><div style="display:flex;gap:4px"><button title="Download">📥</button><button title="Delete" style="color:#dc2626">🗑</button></div>';
        r.querySelector('b').textContent = d.name; r.firstElementChild.title = d.name;
        r.querySelector('b').onclick = () => W._gcFileDl.open(W._crm.projectDocs.find(x => x.id === d.id));
        r.querySelector('button[title="Download"]').onclick = () => W._gcFileDl.download(W._crm.projectDocs.find(x => x.id === d.id));
        box.appendChild(r);
      });
      sec.appendChild(box); host.appendChild(sec);
    });
    const g = document.getElementById('grid');
    FILES.forEach(f => { const a = document.createElement('a'); a.href = f.link || f.data || f.ref || '#'; a.setAttribute('data-gc-fdl-dl', f.id); a.setAttribute('download', f.name); a.textContent = '⬇ Download ' + f.name;
      a.onclick = ev => { if (f.link || !W._gcFileDl || ev.defaultPrevented) return; ev.preventDefault(); ev.stopPropagation(); W._gcFileDl.download(f); }; g.appendChild(a); });
  }, { DOCS, FILES, PRESENT, roleName });
  await page.addScriptTag({ content: fs.readFileSync(path.join(build, 'filedl.js'), 'utf8') });
  return page;
}

const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const page = await setup(ctx, 'Admin');

/* resolve() */
const R = await page.evaluate(() => window._crm.projectDocs.concat(window._crm.projects[0].files).map(d => { const r = window._gcFileDl.resolve(d); return [d.id, r.kind, r.field || '', r.value ? String(r.value).slice(0, 120) : '']; }));
const kind = Object.fromEntries(R.map(r => [r[0], r]));
ok(kind.D1[1] === 'ref' && kind.D1[2] === 'ref', 'D1 ref-only record (the bug) → ref', kind.D1);
ok(kind.D2[1] === 'data', 'D2 data: URL → data', kind.D2);
ok(kind.D3[1] === 'ref' && kind.D3[3] === 'sb:crm-files/' + H(3) + '.pdf', 'D3 expired signed URL → its stored ref', kind.D3);
ok(kind.D4[1] === 'ref' && kind.D4[2] === 'storage_path', 'D4 storage_path → ref', kind.D4);
ok(kind.D7[1] === 'data' && kind.D7[2] === 'dataUrl', 'D7 dataUrl → data', kind.D7);
ok(kind.D6[1] === 'none' && kind.D8[1] === 'none' && kind.D10[1] === 'none', 'no file / blob: of an old session / empty data: → none', [kind.D6, kind.D8, kind.D10]);
ok(kind.D9[1] === 'ref' && kind.D9[2] === 'file.ref', 'D9 nested file{} → ref', kind.D9);
ok(kind.FL1[1] === 'data' && kind.FL1[2] === 'fileUrl', 'grid file fileUrl → data', kind.FL1);

/* downloads */
const rowBtn = id => page.locator('[data-gc-fdl-open="' + id + '"]').locator('xpath=ancestor::div[contains(@class,"r")][1]').locator('button[title="Download"],button[data-gcfdl-off]').first();
async function dl(id){
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), rowBtn(id).click()]);
  const p = await d.path(); return { name: d.suggestedFilename(), size: p ? fs.statSync(p).size : 0, text: p ? fs.readFileSync(p, 'utf8').slice(0, 40) : '' };
}
const d1 = await dl('D1');
ok(d1.name === 'Contract_Sample Job #12 (signed copy).pdf' && d1.size > 2000 && /^%PDF/.test(d1.text), 'D1 (ref only, the owner\'s contract) downloads with its own name and bytes', d1);
const b0 = await page.evaluate(() => window.__T.blobs);
const d1b = await dl('D1');
ok(d1b.size === d1.size && (await page.evaluate(() => window.__T.blobs)) === b0 + 1, 'a second click fetches the file again (fresh, no stale link)', d1b);
const d2 = await dl('D2'); ok(d2.name === 'Proposal.pdf' && /proposal/.test(d2.text), 'D2 data: record downloads', d2);
const d3 = await dl('D3'); ok(d3.name === 'Permit.pdf' && /^%PDF/.test(d3.text), 'D3 expired signed URL downloads from the store', d3);
const d4 = await dl('D4'); ok(d4.name === 'Plans.pdf' && d4.size > 2000, 'D4 storage_path record downloads', d4);
const d7 = await dl('D7'); ok(d7.name === 'Notes.txt' && d7.text === 'hello notes', 'D7 dataUrl record downloads', d7);
const d9 = await dl('D9'); ok(d9.name === 'Nested.pdf' && d9.size > 2000, 'D9 nested record downloads', d9);
const [gd] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('a[data-gc-fdl-dl="FL1"]')]);
ok(gd.suggestedFilename() === 'Site photo notes.txt', 'the Files & Docs grid ⬇ Download works (fileUrl)', gd.suggestedFilename());

/* open in the viewer */
await page.click('[data-gc-fdl-open="D1"]');
const v = await page.evaluate(() => window.__T.viewer.slice(-1)[0]);
ok(v && v.ref === 'sb:crm-files/' + H(1) + '.pdf' && /^Contract_/.test(v.name), 'clicking the name opens the in-page viewer (ref)', v);
await page.click('[data-gc-fdl-open="D2"]');
ok(await page.evaluate(() => /^data:application\/pdf/.test((window.__T.viewer.slice(-1)[0] || {}).data || '')), 'a data: record opens in the viewer too');

/* missing files */
await page.waitForFunction(() => document.querySelectorAll('.gcfdl-miss').length >= 4, null, { timeout: 8000 }).catch(() => {});
const miss = await page.evaluate(() => [...document.querySelectorAll('.gcfdl-miss')].map(e => e.getAttribute('data-gcfdl-miss')).sort());
ok(JSON.stringify(miss) === JSON.stringify(['D10', 'D5', 'D6', 'D8']), '"File missing — upload again" on exactly the missing rows (store miss, no file, blob:, empty data)', miss);
const cnt = await page.evaluate(() => { const e = document.querySelector('[data-gcfdl-misscount]'); return e ? [e.getAttribute('data-gcfdl-misscount'), e.textContent] : null; });
ok(cnt && cnt[0] === '4' && /4 files/.test(cnt[1]), 'the job shows the staff count of missing files', cnt);
let gotDl = false; page.once('download', () => { gotDl = true; });
await rowBtn('D5').click({ force: true }); await sleep(800);
const tst = await page.evaluate(() => [...document.querySelectorAll('.gcfdl-toast')].map(e => e.textContent).join(' | '));
ok(!gotDl && /File missing — upload again/.test(tst), 'a missing file\'s 📥 gives no broken download, only the message', tst);
const lists = await page.evaluate(() => window.__T.list);
await page.evaluate(() => window._gcFileDl.paint()); await sleep(1700);
ok((await page.evaluate(() => window.__T.list)) === lists, 'each stored file is looked up once per session (no repeated cloud calls)', lists);

await page.screenshot({ path: path.join(SHOTS, 'filedl_desktop_list.png'), fullPage: true });

/* the contract offer */
const offer = await page.evaluate(() => { const b = document.querySelector('[data-gcfdl-ct]'); return b ? [b.getAttribute('data-gcfdl-ct'), b.textContent] : null; });
ok(offer && offer[0] === 'D1' && /Read contract amount from Contract_Sample Job #12/.test(offer[1]), 'no contract amount + a contract file → "Read contract amount from Contract_…pdf"', offer);
await page.click('[data-gcfdl-ct]');
await page.waitForSelector('[data-gcfdl-amt]', { timeout: 5000 });
const pre = await page.inputValue('[data-gcfdl-amt]');
ok(pre === '48250.00', 'the reader\'s amount is filled in for the person to check', pre);
ok((await page.evaluate(() => window.__T.enter.length)) === 0, 'nothing is saved before the person presses Save');
await page.screenshot({ path: path.join(SHOTS, 'filedl_desktop_contract.png') });
await page.click('[data-gcfdl-save]');
await page.waitForFunction(() => window.__T.enter.length === 1, null, { timeout: 4000 }).catch(() => {});
const en = await page.evaluate(() => window.__T);
ok(JSON.stringify(en.enter[0]) === JSON.stringify(['P1', 'D1', 48250]), 'Save → the contract reader\'s typed path (logged, with undo)', en.enter);
ok(en.patch.some(p => p[1].contractFrom && p[1].contractFrom.file === 'Contract_Sample Job #12 (signed copy).pdf' && p[1].contractFrom.amount === 48250), 'the job records which file the amount came from', en.patch);
await sleep(1700);
ok(!(await page.$('[data-gcfdl-ct]')), 'the offer goes once the job has a contract amount');

/* an unclear paper: blanks, never a guess */
await page.evaluate(() => { window._crm.projects[0].contract = 0; window.__T.pdfText = 'Scope of work. Price to be agreed.'; window._gcFileDl.paint(); });
await page.waitForSelector('[data-gcfdl-ct]', { timeout: 4000 });
await page.click('[data-gcfdl-ct]'); await page.waitForSelector('[data-gcfdl-amt]', { timeout: 5000 });
ok((await page.inputValue('[data-gcfdl-amt]')) === '', 'an unclear paper leaves the amount blank ("enter value")');
await page.click('[data-gcfdl-save]'); await sleep(300);
ok((await page.evaluate(() => window.__T.enter.length)) === 1 && /Type the contract amount/.test(await page.textContent('[data-gcfdl-msg]')), 'Save with no amount saves nothing');
await page.click('[data-gcfdl-cancel]');

/* ⬆ Upload again */
const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 4000 }), page.click('[data-gcfdl-re="D5"]')]);
await chooser.setFiles({ name: 'Lost receipt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 again') });
await page.waitForFunction(() => (window._crm.projectDocs.find(d => d.id === 'D5') || {}).reuploadedAt, null, { timeout: 4000 }).catch(() => {});
const d5 = await page.evaluate(() => window._crm.projectDocs.find(d => d.id === 'D5'));
ok(d5.ref === 'sb:crm-files/' + 'a'.repeat(64) + '.pdf' && d5.reuploadedAt, '⬆ Upload again puts the new file on the same record', d5);
await sleep(1700);
ok(!(await page.$('[data-gcfdl-miss="D5"]')), 'the row is no longer flagged after the upload');

/* phone */
const pctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const ph = await setup(pctx, 'Project Manager');
await ph.waitForFunction(() => document.querySelectorAll('.gcfdl-miss').length >= 4, null, { timeout: 8000 }).catch(() => {});
ok(await ph.$('[data-gcfdl-ct]'), 'a PM sees the contract offer');
const sw = await ph.evaluate(() => document.documentElement.scrollWidth);
ok(sw <= 392, 'no sideways scroll on a phone', sw);
await ph.screenshot({ path: path.join(SHOTS, 'filedl_phone_list.png'), fullPage: true });
await ph.click('[data-gcfdl-ct]'); await ph.waitForSelector('[data-gcfdl-amt]', { timeout: 5000 });
await ph.screenshot({ path: path.join(SHOTS, 'filedl_phone_contract.png') });

/* a crew role: the missing count, never the money offer */
const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const cr = await setup(cctx, 'Crew');
await cr.waitForFunction(() => document.querySelector('[data-gcfdl-misscount]'), null, { timeout: 8000 }).catch(() => {});
ok(await cr.$('[data-gcfdl-misscount]') && !(await cr.$('[data-gcfdl-ct]')), 'crew: sees the missing count, not the contract offer');

ok(!errors.length, 'no page errors', errors);
ok(!dialogs.length, 'no alert / confirm / prompt', dialogs);
await browser.close();
console.log(`\nFILEDL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
