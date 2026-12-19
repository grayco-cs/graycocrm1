// test_RECEIPTREAD.mjs <repo> [shot-dir] — patch PHONEFILE2 (owner 12/19: "And be able to read crinkled up receipts too").
// Made-up receipts only (drawn here, then crumpled, tilted, darkened and torn with canvas transforms); the reader's answer is mocked.
//   A. node: the block = tools/receiptread.js word for word, once, after PHONEFILE; patch re-run "already patched"; no alert / confirm /
//      prompt; no model names in the block.
//   B. the browser (an iPhone, Admin):
//      1. window._gcReceiptPrep on a crumpled, tilted, dim, torn receipt: grey, more contrast, brighter, ≤ 2000 px;
//      2. a photo saved sideways (EXIF orientation 6) comes out upright;
//      3. 📷 Add Photo/File → 🧾 Receipt with that receipt: the copy sent to the reader is the boosted one; the prompt asks for a
//         confidence for each field and never to invent a total; the receipt KEPT on the job is the normal picture;
//      4. low confidence (vendor, total): the form is filled in and those boxes are yellow "Check this";
//      5. no total readable (null): the total box is EMPTY with "type it in"; 💾 Save without a total → "Type the total first.";
//      6. a total that does not add up (subtotal + tax ≠ total) is flagged.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_RECEIPTREAD.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'receiptread');
const TAG = process.env.RECEIPTREAD_TAG || 'after';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

console.log('A. node');
{
  const t = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const jsP = path.join(REPO, 'tools', 'receiptread.js');
  const js = fs.existsSync(jsP) ? fs.readFileSync(jsP, 'utf8').replace(/\n+$/, '') : '';
  ok(t.split('<script id="gc-patch-receiptread">').length === 2 && !!js && t.indexOf('</script><!-- /PHONEFILE -->\n<script id="gc-patch-receiptread">\n' + js + '\n</script><!-- /RECEIPTREAD -->') >= 0, 'the RECEIPTREAD block is on the page once (right after PHONEFILE), word for word tools/receiptread.js');
  ok(!!js && !/\b(alert|confirm|prompt)\s*\(/.test(js) && !/claude-|sonnet|opus|haiku/i.test(js), 'no alert / confirm / prompt, no model names in the block');
  ok(/NEVER invent a total/.test(t) && /"confidence":\{"vendor":"high\|medium\|low"/.test(t), 'the receipt reader asks for a confidence per field and never to invent a total');
  const py = path.join(REPO, 'tools', 'patch_PHONEFILE2.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'rr-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
    fs.rmSync(d, { recursive: true, force: true });
  } else ok(false, 'tools/patch_PHONEFILE2.py is there');
}

/* a sideways photo: the pixels are stored landscape with EXIF orientation 6 (turn 90° to view) */
const FX = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'rr-fx-'));
execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw
d = sys.argv[1]
im = Image.new('RGB', (1000, 1600), (236, 232, 220)); g = ImageDraw.Draw(im)
for i, t in enumerate(['SAMPLE HARDWARE CO', '12/18/2026', 'STUDS 48.00', 'TAX 4.85', 'TOTAL 52.85']): g.text((120, 200 + i * 160), t, fill=(30, 30, 30))
side = im.rotate(90, expand=True)
ex = Image.Exif(); ex[0x0112] = 6
side.save(d + '/sideways.jpg', quality=90, exif=ex.tobytes())
`, FX]);

const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
const ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');   /* picked by ROLE */
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', [{ id: 'PJ1', autoPO: 'C7001', name: 'Sample Office - CDI', client: 'Sample Corp', address: '11 Sample St, Memphis TN', pm: 'Demo Owner', status: 'active', contract: 250000, contractSigned: true, type: 'Commercial', createdAt: ago(20), updatedAt: ago(1) },
  { id: 'PJ2', autoPO: 'R7002', name: 'Sample Deck Job', client: 'Lou Sample', address: '12 Sample St, Memphis TN', pm: 'Demo Owner', status: 'active', contract: 20000, contractSigned: true, type: 'Residential Reno', createdAt: ago(10), updatedAt: ago(2) }]);
['subs', 'vendors', 'invs', 'timesheets', 'projectDocs', 'expenses', 'customers', 'dailyLogs', 'estimates', 'punch', 'schedule', 'leads', 'gc_office_tasks'].forEach(k => cset(k, []));
let REPLY = {}; const SENT = [];
H.onFn('claude-proxy', async ({ body }) => { SENT.push(body); await sleep(800); return { content: [{ type: 'text', text: JSON.stringify(REPLY) }] }; });
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, TAG + '_' + n) }); } catch (e) {} return TAG + '_' + n; };
async function tap(A, re, sel){
  const r = await A.ev(([src, sel]) => { const re = new RegExp(src); const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const L = [...document.querySelectorAll(sel || 'button')].filter(b => vis(b) && re.test((b.innerText || '').replace(/\s+/g, ' ').trim()));
    for (const b of L) { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 20); const t = document.elementFromPoint(x, y); if (t && (b.contains(t) || t.contains(b))) return { x, y }; }
    return null; }, [re.source, sel || null]);
  if (!r) return null; await A.page().touchscreen.tap(r.x, r.y); await sleep(900); return r;
}
const gotIt = async A => { for (let i = 0; i < 16; i++) { const r = await tap(A, /^✓ Got it$/); if (!r) break; } };
/* 📷 Add Photo/File with a picture made in the page (a File handed to the phone's picker) */
async function pickReceipt(A, makeIn){
  await gotIt(A);
  const fc = A.page().waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
  await tap(A, /Add Photo\/File/);
  const ch = await fc; if (!ch) return false;
  const b64 = await A.ev(makeIn);
  const p = path.join(FX, 'pick-' + Date.now() + '.jpg'); fs.writeFileSync(p, Buffer.from(b64, 'base64'));
  await ch.setFiles(p); await sleep(1200);
  for (let i = 0; i < 3 && !(await A.ev(() => !!document.querySelector('#gc-pf-ov [data-pf-state]'))); i++) await tap(A, /^🧾 Receipt/, '#gc-pf-ov button');
  await waitFor(A, () => !!document.querySelector('#gc-pf-ov [data-pf-state="form"]'), null, 20000);
  return true;
}
/* a made-up receipt drawn on a canvas, then crumpled (strips shifted in a wave), tilted, darkened and torn */
const ROUGH = `(() => {
  const W0 = 900, H0 = 1500, c = document.createElement('canvas'); c.width = W0; c.height = H0; const x = c.getContext('2d');
  x.fillStyle = '#efe9dc'; x.fillRect(0, 0, W0, H0); x.fillStyle = '#222'; x.font = 'bold 44px monospace';
  ['SAMPLE HARDWARE CO', '12/18/2026  10:42', '2X4 STUDS     48.00', 'SCREWS        12.50', 'SUBTOTAL      60.50', 'TAX            4.85', 'TOTAL         65.35'].forEach((t, i) => x.fillText(t, 60, 160 + i * 120));
  const out = document.createElement('canvas'); out.width = 1400; out.height = 1800; const y = out.getContext('2d');
  y.fillStyle = '#3a3a3a'; y.fillRect(0, 0, out.width, out.height);
  y.translate(700, 900); y.rotate(-0.21); y.translate(-W0 / 2, -H0 / 2);
  for (let s = 0; s < H0; s += 20) { const dx = Math.sin(s / 37) * 18 + Math.sin(s / 11) * 6; y.drawImage(c, 0, s, W0, 20, dx, s + Math.sin(s / 53) * 4, W0, 20); }
  y.setTransform(1, 0, 0, 1, 0, 0);
  y.fillStyle = '#3a3a3a'; y.beginPath(); y.moveTo(980, 1800); y.lineTo(1100, 1500); y.lineTo(1180, 1620); y.lineTo(1400, 1400); y.lineTo(1400, 1800); y.closePath(); y.fill();
  y.fillStyle = 'rgba(0,0,0,0.62)'; y.fillRect(0, 0, out.width, out.height);
  return out;
})()`;
const lumStats = `async (blob) => { const b = await createImageBitmap(blob, { imageOrientation: 'from-image' }); const c = document.createElement('canvas'); const k = Math.min(1, 400 / Math.max(b.width, b.height)); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, s = 0, s2 = 0, grey = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; s += l; s2 += l * l; if (Math.abs(d[i] - d[i + 1]) < 3 && Math.abs(d[i + 1] - d[i + 2]) < 3) grey++; }
  const m = s / n; return { w: b.width, h: b.height, mean: Math.round(m), sd: Math.round(Math.sqrt(s2 / n - m * m)), grey: grey / n }; }`;
const look = A => A.ev(() => { const o = document.getElementById('gc-pf-ov'); const f = id => { const e = document.getElementById(id); return e ? { v: e.value, check: e.classList.contains('pf-check'), hint: (e.nextElementSibling && e.nextElementSibling.classList.contains('pf-hint')) ? e.nextElementSibling.textContent : '' } : null; };
  return { txt: o ? o.innerText.replace(/\s+/g, ' ').slice(0, 300) : '', vendor: f('gc-pf-vendor'), date: f('gc-pf-date'), total: f('gc-pf-total'), tax: f('gc-pf-tax'), err: o ? ((o.querySelector('[data-pf-err]') || {}).textContent || '') : '' }; });
const errsOf = A => A.errs.filter(e => !NOISE.test(e));

try {
  console.log('B. the browser (an iPhone, Admin)');
  const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
  const A = await H.computer('admin-phone', { build: REPO, init: [NOWRONG, SEEN, PHONEUA], mobile: true, viewport: { width: 390, height: 844 } });
  await H.signIn(A, ADM, 30000);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 2 && window._gcReceiptPrep && window._gcPhoneFile), null, 120000);
  await sleep(4000);

  /* 1. crumpled, tilted, dim, torn */
  const r1 = await A.ev(async ([rough, stats]) => {
    const st = eval(stats), c = eval(rough);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); const f = new File([blob], 'crumpled.jpg', { type: 'image/jpeg' });
    const out = await window._gcReceiptPrep(f);
    return { before: await st(f), after: await st(out), prepped: !!out.__gcPrepped, type: out.type };
  }, [ROUGH, lumStats]);
  ok(r1.prepped && r1.after.grey > 0.98 && r1.after.sd > r1.before.sd * 1.5 && r1.after.mean > r1.before.mean + 20 && Math.max(r1.after.w, r1.after.h) <= 2000, '1. a crumpled, tilted, dim, torn receipt: made grey, contrast ×' + (r1.after.sd / Math.max(1, r1.before.sd)).toFixed(1) + ', brighter (' + r1.before.mean + ' → ' + r1.after.mean + '), ≤ 2000 px', r1);

  /* 2. EXIF orientation 6 → upright */
  const raw = fs.readFileSync(path.join(FX, 'sideways.jpg')).toString('base64');
  const r2 = await A.ev(async ([b64, stats]) => {
    const st = eval(stats); const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)); const f = new File([bin], 'sideways.jpg', { type: 'image/jpeg' });
    const out = await window._gcReceiptPrep(f); const o = await st(out);
    /* what is stored in the new file, without the browser turning it: */
    const b = await createImageBitmap(out, { imageOrientation: 'none' });
    return { w: o.w, h: o.h, rawW: b.width, rawH: b.height };
  }, [raw, lumStats]);
  ok(r2.rawH > r2.rawW, '2. a photo stored sideways (EXIF orientation 6) comes out upright (' + r2.rawW + ' × ' + r2.rawH + ')', r2);

  /* 3. the whole flow on the job screen; 4. low confidence */
  await A.ev(() => window._gcJobDashboard('PJ1')); await sleep(2500);
  REPLY = { vendor: 'SAMPLE HARDWARE CO', date: '2026-12-18', subtotal: 60.5, tax: 4.85, total: 65.35, lineItems: [{ name: '2X4 STUDS', price: 48, qty: 1 }], confidence: { vendor: 'low', date: 'high', total: 'low', tax: 'medium', lineItems: 'low' } };
  const n0 = SENT.length;
  const got = await pickReceipt(A, `(async () => { const c = ${ROUGH}; const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); })()`);
  const sent = SENT.slice(n0).pop();
  const prompt = sent ? JSON.stringify(sent) : '';
  const img = sent ? (((sent.messages || [])[0] || {}).content || []).find(c => c.type === 'image') : null;
  const sentStats = img ? await A.ev(([b64, stats]) => { const st = eval(stats); const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)); return st(new Blob([bin], { type: 'image/jpeg' })); }, [img.source.data, lumStats]) : null;
  ok(got && !!sentStats && sentStats.grey > 0.98 && Math.max(sentStats.w, sentStats.h) <= 2000 && /NEVER invent a total/.test(prompt) && /confidence/.test(prompt), '3. 🧾 Receipt: the reader gets the boosted copy (grey, ≤ 2000 px) and is asked for confidence + never to invent a total', { got, sentStats });
  const kept = await A.ev(async () => { const d = (window._crm.projectDocs || window._gcProjectDocs || []).filter(x => x && x.cat === 'receipt').pop(); if (!d || !window._gcFileBlob) return null; try { const b = await window._gcFileBlob(d.ref); const bm = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = 60; c.height = 60; const x = c.getContext('2d'); x.drawImage(bm, 0, 0, 60, 60); const p = x.getImageData(0, 0, 60, 60).data; let col = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - p[i + 2]) > 4) col++; return { colour: col }; } catch (e) { return { err: String(e) }; } });
  ok(!!kept && kept.colour > 0, '3. the receipt kept on the job is the normal (colour) picture, not the boosted copy', kept);
  let s = await look(A); const sh1 = await shot(A, 'low_confidence_form.png');
  ok(s.vendor && s.vendor.v === 'SAMPLE HARDWARE CO' && s.vendor.check && /Check this/.test(s.vendor.hint) && s.total && s.total.v === '65.35' && s.total.check && !s.date.check, '4. low confidence: vendor and total filled in and shown "Check this"; the sure date is not flagged [' + sh1 + ']', s);
  ok(/need a look/.test(s.txt), '4. the form says the yellow boxes need a look', s.txt);
  await tap(A, /^Cancel/, '#gc-pf-ov button'); await sleep(800);

  /* 5. no total readable */
  REPLY = { vendor: 'SAMPLE HARDWARE CO', date: '2026-12-18', subtotal: null, tax: null, total: null, confidence: { vendor: 'medium', date: 'medium', total: 'low' } };
  await pickReceipt(A, `(async () => { const c = ${ROUGH}; const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 1100, 1400, 700); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); })()`);
  s = await look(A); const sh2 = await shot(A, 'missing_total_form.png');
  ok(s.total && s.total.v === '' && s.total.check && /type it in/i.test(s.total.hint), '5. no total readable: the total box is EMPTY, yellow, "type it in" (never made up) [' + sh2 + ']', s);
  const e0 = await A.ev(() => (window._crm.expenses || []).length);
  await tap(A, /^💾 Save expense/, '#gc-pf-ov button'); await sleep(800);
  s = await look(A);
  const e1 = await A.ev(() => (window._crm.expenses || []).length);
  ok(/Type the total first/.test(s.err) && e1 === e0, '5. 💾 Save with no total → "Type the total first." and nothing saved', { err: s.err, e0, e1 });
  await tap(A, /^Cancel/, '#gc-pf-ov button'); await sleep(800);

  /* 6. a total that does not add up */
  const c6 = await A.ev(() => window._gcPhoneFile.confOf({ vendor: 'X', date: '2026-12-18', subtotal: 60.5, tax: 4.85, total: 95.35, confidence: { total: 'high' } }));
  const c7 = await A.ev(() => window._gcPhoneFile.confOf({ vendor: 'X', date: '2026-12-18', subtotal: 60.5, tax: 4.85, total: 65.35, confidence: { total: 'high', vendor: 0.3 } }));
  ok(c6.total === 'low' && c7.total === 'high' && c7.vendor === 'low', '6. a total that does not add up is flagged; a number confidence (0.3) counts as low', { c6, c7 });
  ok(errsOf(A).length === 0 && !A.dialogs.length, 'no page errors, no pop-ups', [errsOf(A).slice(0, 4), A.dialogs]);
  await A.close();
} catch (e) { ok(false, 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
try { fs.rmSync(FX, { recursive: true, force: true }); } catch (e) {}
console.log('\nRECEIPTREAD ' + pass + ' pass, ' + fail + ' fail · screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
