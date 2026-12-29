// test_ESTPDFOPEN.mjs <build-dir> [shots dir] — owner 12/28, at the Estimator's desk: "Some of these don't open the pdf some do".
// Presses 📄 PDF the way a person does on an estimate of every kind and looks at what is ON TOP of the screen: a paper with words in it, or one plain
// sentence with a button that goes on. Nothing, a blank page, a refused page or a hidden question = a fault. Also: "Not sent to the CRM yet" must not
// show on an estimate that was only opened, and must show when a change really is not sent. Made-up data only, no live site.
// Usage: node tools/tests/test_ESTPDFOPEN.mjs <dir with index.html> [shots]   (PART=list,builder,note | doors,note2 | more,low | jobpage | roles | phone: one browser run each, under 7 minutes)
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs'; import crypto from 'crypto';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.SHOTS || '', PART = (process.env.PART || 'list,builder,note').split(',');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
let pass = 0, fail = 0; const stk = async c => console.log('  stack: ' + (await c.ev(() => (window.__stk || []).slice(0, 2).join('\n --- \n')).catch(() => '')));
const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms)), at = n => new Date(Date.now() - n * 864e5).toISOString(), who = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const L = (n, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: 'l' + i, desc: 'Sample line ' + (i + 1), qty: 2, cost: 100, mult: 1.25, unit: 'EA', type: 'labor', cat: i % 2 ? 'Paint' : 'Drywall' }, o || {}));
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n164\n%%EOF').toString('base64');
const PAPER = n => '<!doctype html><html><head><title>Sample</title></head><body><h1>Sample paper ' + n + '</h1><p>' + 'Words of the proposal that was sent. '.repeat(12) + '</p></body></html>', GONE = 'sb:crm-files/' + 'ab'.repeat(32) + '.pdf', REAL = 'sb:crm-files/' + crypto.createHash('sha256').update(Buffer.from(PDF.split(',')[1], 'base64')).digest('hex') + '.pdf';
/* kind: [record, papers, what a person must see: doc = the paper, ask = one sentence and a button] */
const K = {
  lines: [{ lines: L(6), totalCharge: 1500, totalCost: 1200, pid: 'PRJ1' }, [], 'doc'],
  empty: [{ lines: [], status: 'Bidding' }, [], 'ask'],
  emptyjob: [{ status: 'Bidding', pid: 'PRJ2' }, [], 'ask'],
  fromlead: [{ status: 'Bidding', leadId: 'LD1', source: 'lead', lines: [] }, [], 'ask'],
  onecopy: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ content: PAPER('one'), type: 'html', name: 'Sample.html' }], 'doc'],
  copies: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ content: PAPER('a'), type: 'html', name: 'A.html' }, { content: PAPER('b'), type: 'html', name: 'B.html' }], 'pick'],
  drive: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ url: 'https://drive.google.com/file/d/SAMPLEFILEID/view', name: 'Sample.pdf' }], 'any'],
  stored: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ url: GONE, name: 'Sample.pdf' }], 'any'],
  storeddata: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ data: GONE, ref: GONE, name: 'Sample.pdf' }], 'any'],
  oldhtml: [{ lines: L(3), totalCharge: 750 }, [{ data: 'data:text/html;charset=utf-8,' + encodeURIComponent(PAPER('old')), type: 'html', name: 'Old.html' }], 'doc'],
  pdfcopy: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ data: PDF, name: 'Sample.pdf', mime: 'application/pdf' }], 'pdf'],
  badcopy: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ data: 'data:application/pdf;base64,', name: 'Sample.pdf' }], 'any'],
  sentgone: [{ lines: L(3), totalCharge: 750, status: 'Submitted', sentPdfs: [{ id: 'v1', ref: GONE, status: 'sent', via: 'crm-email', sentAt: at(3), sentTo: 'pat@example.test', version: 1 }] }, [], 'any'],
  signed: [{ lines: L(3), totalCharge: 750, status: 'Signed', signedAt: at(2), customerSigned: true, pid: 'PRJ3' }, [], 'any'],
  signedgone: [{ lines: L(3), totalCharge: 750, status: 'Signed', signedAt: at(2), customerSigned: true, signedDocRef: GONE }, [], 'any'],
  notmeas: [{ lines: [], status: 'Bidding', fromPlan: 'PL1', pbWait: [{ name: 'Drywall' }, { name: 'Paint' }] }, [], 'ask'],
  somemeas: [{ lines: L(2), totalCharge: 500, fromPlan: 'PL1', pbWait: [{ name: 'Drywall' }] }, [], 'ask'],
  oldplan: [{ lines: L(2, { pb: { planId: 'PLX', key: 'a' } }), totalCharge: 500 }, [], 'doc'],
  commercial: [{ lines: L(4), totalCharge: 1000, commercial: true, estKind: 'commercial', scope: { overview: 'Sample scope' } }, [], 'doc'],
  matlabor: [{ mats: [{ name: 'Board', qty: 10, uc: 12 }], labor: [{ name: 'Hang', hrs: 8, rate: 40 }], totalCharge: 900 }, [], 'doc'],
  numbers: [{ lines: [{ desc: null, qty: '2', cost: '100' }, null, { qty: 1 }], totalCharge: '1,500', scope: 'words', settings: null }, [], 'doc'],
  totalonly: [{ totalCharge: 4000, status: 'Submitted' }, [], 'any'],
  imported: [{ source: 'upload', sourceRef: GONE, sourceName: 'Imported.pdf', lines: [], totalCharge: 2200 }, [], 'any'],
  quotes: [{ name: 'Pat\'s "Sample" & Sons <Kitchen>', lines: L(3), totalCharge: 750 }, [], 'doc'],
  many: [{ lines: L(400), totalCharge: 100000 }, [], 'doc'],
  kept: [{ lines: L(3), totalCharge: 750, proposalHtml: PAPER('kept'), proposalAt: at(4) }, [], 'doc'],
  webcopy: [{ lines: L(3), totalCharge: 750, status: 'Submitted' }, [{ url: 'https://files.example.test/sample.pdf', name: 'Sample.pdf' }], 'any'],
  leadscope: [{ lines: [], status: 'Bidding', scope: { overview: 'Sample words about the work that came with the lead.' } }, [], 'doc'],
  realsent: [{ lines: L(3), totalCharge: 750, status: 'Submitted', pid: 'PRJ2', sentPdfs: [{ id: 'v9', ref: REAL, status: 'sent', via: 'crm-email', sentAt: at(3), sentTo: 'pat@example.test', version: 1 }] }, [], 'pdf'],
  realsigned: [{ lines: L(3), totalCharge: 750, status: 'Signed', signedAt: at(30), customerSigned: true, signedDocRef: REAL }, [], 'pdf'],
  uplreal: [{ source: 'upload', sourceRef: REAL, sourceType: 'application/pdf', sourceName: 'Uploaded.pdf', lines: [], totalCharge: 2200, pid: 'PRJ2' }, [], 'pdf'],
  filesigned: [{ lines: L(3), totalCharge: 750, pid: 'PRJ1' }, [{ ref: REAL, cat: 'Contracts', name: 'Signed contract.pdf', type: 'application/pdf', signed: true, pid: 'PRJ1' }], 'pdf'],
};
const EST = Object.keys(K).map((k, i) => Object.assign({ id: 'E_' + k, name: 'Sample ' + k, client: 'Pat Sample', address: (10 + i) + ' Demo St, Memphis, TN 38103', status: 'Draft', createdAt: at(9), firstSavedAt: at(9), savedAt: at(5), updatedAt: at(5), estimator: 'Demo Person' }, K[k][0]));
const DOCS = [].concat(...Object.keys(K).map(k => K[k][1].map((d, i) => Object.assign({ id: 'D_' + k + i, estimateId: 'E_' + k, cat: 'Estimates', savedAt: at(4 - i), confirmed: true }, d))));
function seed(email, role) {
  H.resetCloud(); const me = { id: 'u2', name: 'Demo Person', email, role, title: role, active: true };
  H.cset('users', role === 'Admin' ? [Object.assign(me, { payType: 'owner' })] : [{ id: 'u1', name: 'Demo Owner', email: 'other@example.test', role: 'Admin', payType: 'owner', active: true }, me]);
  H.cset('projects', ['PRJ1', 'PRJ2', 'PRJ3'].map((id, i) => ({ id, name: 'Demo Job ' + (i + 1), client: 'Pat Sample', pm: 'Demo Person', estimator: 'Demo Person', address: (i + 1) + ' Demo Ave, Memphis, TN 38103', status: i === 2 ? 'signed' : 'bidding', contract: i === 2 ? 750 : 0, type: 'Remodel', autoPO: 'T88' + i, created: at(20).slice(0, 10), createdAt: at(20), savedAt: at(5), updatedAt: at(5) })));
  H.cset('estimates', EST); H.cset('projectDocs', DOCS); H.cset('gc_pb_plans', [{ id: 'PLX', name: 'Plan', data: { levels: [] } }]);
}
async function start(id, role, o) {
  const em = who(id); seed(em, role); const c = await H.computer(o && o.mobile ? 'Phone' : 'Desk', Object.assign({ build: BUILD, init: PRN }, o || {})); await H.signIn(c, em, 45000);
  for (let i = 0, last = -1; i < 14; i++) { const t = await c.ev(() => window._setView ? performance.timeOrigin : -2).catch(() => -2); if (t === last && t > 0) break; last = t; await sleep(2000); }
  return c;
}
const ready = c => H.waitFor(c, () => (window._gcEstimatesState || (window._crm || {}).estimates || []).length > 10 && !!window._gcEST3, null, 60000);
/* the file store of this computer has the sample PDF (as if it was read before) */
const store = c => c.ev(async d => { const b = await (await fetch(d)).blob(); return (await window._gcStoreFile(new File([b], 'Sample.pdf', { type: 'application/pdf' }), { kind: 'doc', name: 'Sample.pdf' })).ref; }, PDF).then(r => ok(r === REAL, 'the sample PDF is in the file store', r), e => ok(false, 'the sample PDF is in the file store', String(e).slice(0, 200)));
const PRN = `window.addEventListener('error', function(e){ try { (window.__stk = window.__stk || []).push(String(e.error && e.error.stack || e.message).slice(0, 900)); } catch (x) {} }); window.print = function(){ try { top.__printed = (top.__printed || 0) + 1; top.__plen = document.body ? document.body.innerText.trim().length : 0; } catch (e) {} };`;
/* what a person sees: the thing on top in the middle of the screen */
const look = c => c.ev(() => {
  const m = document.elementsFromPoint(innerWidth / 2, Math.min(innerHeight / 2, innerHeight - 40))[0], ask = document.elementFromPoint(innerWidth / 2, innerHeight / 2), box = e => e && e.closest && e.closest('[data-gc-estpdf],#gc-est-pdfview,#gc-estpdf-view,#gc-viewer,#gc-estwait,#gc-estpdf-pv'), b = box(m) || box(ask); if (!b) return { see: 'nothing' };
  const f = b.querySelector('iframe'), vis = f && f.offsetWidth && getComputedStyle(f).display !== 'none', words = b.innerText.replace(/\s+/g, ' ').trim(), go = [...b.querySelectorAll('button,a')].map(x => x.innerText.trim()).filter(t => t && !/^(‹ |← )?(Back|Close|×)$/i.test(t));
  if (vis) { const src = f.getAttribute('src') || '', sd = f.getAttribute('srcdoc') || ''; let t = ''; try { t = f.contentDocument.body.innerText.trim(); } catch (e) { t = ''; } if (/^(https?|sb):/.test(src) || /^sb:/.test(sd)) return { see: 'refused', src: src.slice(0, 60) }; if (/^blob:/.test(src) && !sd) return { see: 'pdf' }; return t.length > 60 ? { see: 'doc', n: t.length, t: t.slice(0, 60) } : { see: /Opening/.test(words) ? 'opening' : 'blank', words: words.slice(0, 120), n: t.length }; }
  if (b.querySelector('img.gv-page,canvas')) return { see: 'pdf' }; if (/copies on file|every PDF sent/.test(words)) return { see: 'pick', words };
  if (/Opening/.test(words) && words.length < 160) return { see: 'opening', words }; return { see: 'ask', words: words.slice(0, 260), go };
}).catch(e => ({ see: 'error', e: String(e).slice(0, 100) }));
const clear = c => c.ev(() => { ['gc-est-pdfview', 'gc-estpdf-view', 'gc-viewer', 'gc-estwait', 'gc-estpdf-vers', 'gc-estpdf-pv'].forEach(i => { const e = document.getElementById(i); if (e) e.remove(); }); document.querySelectorAll('[data-gc-estpdf],#gc-est3-more').forEach(e => e.remove()); });
/* the made-up signed job makes the CRM ask "Use $750 as the contract?" over the page: answered as a person would, "Not now" */
const notNow = async c => { const b = c.page().locator('button:has-text("Not now (type it on the job)")').first(); if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 3000 }).catch(() => {}); await sleep(300); } };
async function press(c, sel, n) {   /* a real click, then what is there every 100 ms until it settles */
  await notNow(c); await c.ev(q => { for (let i = 0; i < 12 && !document.querySelector(q); i++) { const b = document.querySelector('#gc-est3-rows .gc-est3-g:not(.open) .gh'); if (!b) break; b.click(); } }, sel);   /* each click draws the list again */
  await c.ev(q => { const b = document.querySelector(q); if (b) b.scrollIntoView({ block: 'center' }); }, sel); await sleep(80); const line = [], t0 = Date.now(); let one = false; try { await c.page().click(sel, { timeout: 4000, clickCount: n || 1 }); one = true; } catch (e) { return { see: 'no button', e: String(e).replace(/\s+/g, ' ').slice(60, 460) }; }
  let v = null, blank = 0, lastT = Date.now(); for (let i = 0; i < 45; i++) { v = await look(c); const now = Date.now(); if (/nothing|blank/.test(v.see)) blank += now - lastT; lastT = now; if (!line.length || line[line.length - 1][1] !== v.see) line.push([now - t0, v.see]); if (/doc|pdf|ask|pick/.test(v.see) && i > 3) break; await sleep(100); }
  return Object.assign({ blank, line }, v);
}
/* "goes on": a button that leads somewhere else than the same unreadable file (new tab / download / print of it is a dead end) */
const onward = v => (v.go || []).filter(x => !/new tab|download|print/i.test(x)).length > 0;
const good = (w, v) => v && v.blank < 700 && (w === 'any' ? /^(doc|pdf)$/.test(v.see) || v.see === 'ask' && onward(v) : w === 'ask' ? v.see === 'ask' && onward(v) : v.see === w);
/* a phone: the page's own Back is on the screen, on top, and the bar over the paper is not half the screen (the red "wrong site" bar is only on the test address) */
const back = c => c.ev(() => { document.querySelectorAll('body > div').forEach(d => { if (/WRONG SITE/.test(d.textContent) && d.textContent.length < 300) d.remove(); }); const v = document.querySelector('[data-gc-estpdf],#gc-viewer'); if (!v) return { no: 'page' }; const b = [...v.querySelectorAll('button')].find(x => /Back|Close/.test(x.innerText) && x.getClientRects().length); if (!b) return { no: 'Back' }; const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { y: Math.round(q.top), h: Math.round(q.height), top: b === e || b.contains(e), bar: Math.round(b.parentElement.getBoundingClientRect().height) }; });
const backOk = b => b.top === true && b.h >= 40 && b.bar < 200;
const shot = async (c, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await c.page().screenshot({ path: path.join(SHOTS, n + '.jpg'), type: 'jpeg', quality: 70 }); } };
const toList = async c => { await c.ev(() => { window._setView('estbuilder'); });   /* the list draws itself again while it loads: the "All" chip is pressed until the rows are there */
  for (let i = 0; i < 90; i++) { const n = await c.ev(() => { if (!window._gcEST3) return 0; if (localStorage.getItem('grayco_view') !== 'estbuilder') { window._setView('estbuilder'); return 0; } if (window._gcEST3.mode() !== 'list') window._gcEST3.mode('list'); const b = document.querySelector('#gc-est3-chips [data-f="all"]'); if (!b) return 0; if (!b.classList.contains('on')) { b.click(); return 0; } return document.querySelectorAll('#gc-est3-rows [data-ac="pdf"]').length; }).catch(() => 0); if (n > 15) return; await sleep(1000); }
  throw new Error('the Estimates list did not come up: ' + JSON.stringify(await c.ev(() => ({ view: localStorage.getItem('grayco_view'), mode: window._gcEST3 && window._gcEST3.mode(), rows: document.querySelectorAll('#gc-est3-rows [data-ac="pdf"]').length, words: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200) })).catch(e => String(e)))); };
try {
  if (PART.includes('list') || PART.includes('builder') || PART.includes('note')) {
    const c = await start('u-pm', 'Estimator'); await ready(c); await store(c); await toList(c); await sleep(1500);
    if (PART.includes('list')) for (const k of process.env.KINDS ? process.env.KINDS.split(',') : Object.keys(K)) { await clear(c); const v = await press(c, `#gc-est3-rows [data-ac="pdf"][data-id="E_${k}"]`); ok(good(K[k][2], v), `list, ${k}: PDF opens the paper or says why`, v); if (/^(empty|notmeas|drive|many|lines|stored|imported)$/.test(k)) await shot(c, 'list_' + k); }
    await clear(c);
    if (PART.includes('note') || PART.includes('builder')) {
      /* exactly what he did: the list, one draft with lines, look at it, PDF, Back, and stay on it */
      await c.ev(() => window._gcEST3.open('E_lines')); await H.waitFor(c, () => { const e = document.getElementById('ej-name'); return e && e.offsetParent && e.value === 'Sample lines' && !!document.querySelector('#gc-est3-acts [data-a="pdf"]'); }, null, 30000); await sleep(1500);
      let v = await press(c, '#gc-est3-acts [data-a="pdf"]'); ok(good('doc', v), 'builder, a draft with lines: PDF opens it', v); await clear(c);
      if (PART.includes('note')) {
        await sleep(29000); const note = () => c.ev(() => { const e = document.getElementById('gc-rp-saved'); return { t: e ? e.innerText : null, unsent: window._gcUnsent ? window._gcUnsent().map(x => x.key) : [], st: window._gcEST3.status().skip, saves: window._gcEST3.status().saves }; });
        let n = await note(); ok(!n.t && !n.unsent.length, 'only opened: no "Not sent to the CRM yet" (nothing was changed, nothing waits)', n);
        await shot(c, 'builder_only_opened');
      }
      if (PART.includes('builder')) for (const k of ['empty', 'notmeas', 'somemeas', 'matlabor', 'many', 'totalonly', 'imported', 'signedgone', 'quotes', 'drive']) {
        await c.ev(i => window._gcEST3.open(i), 'E_' + k); await H.waitFor(c, x => window._gcEST3.status().session && window._gcEST3.status().session.id === x || (typeof openSlots !== 'undefined' && openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === x), 'E_' + k, 15000).catch(() => {}); await sleep(900);
        v = await press(c, '#gc-est3-acts [data-a="pdf"]'); ok(good(k === 'drive' || k === 'signedgone' ? 'any' : K[k][2], v), `builder, ${k}: PDF opens the paper or says why`, v); if (k === 'empty') await shot(c, 'builder_empty'); await clear(c);
      }
    }
    ok(!(c.errs || []).length, 'no page errors', (c.errs || []).slice(0, 3)); await c.close();
  }
  const open = async (c, k) => { await c.ev(i => window._gcEST3.open(i), 'E_' + k); await H.waitFor(c, i => typeof openSlots !== 'undefined' && openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === i && !!document.querySelector('#gc-est3-acts [data-a="more"]'), 'E_' + k, 15000).catch(() => {}); await sleep(1200); };
  const go = (c, n) => c.page().click(`[data-gc-estpdf] [data-go="${n}"]`, { timeout: 3000 }).catch(e => String(e).slice(0, 80)), printed = c => c.ev(() => window.__printed || 0);
  if (PART.includes('doors')) {
    const c = await start('u-pm', 'Estimator'); await ready(c); await toList(c); await sleep(1500); let v, n0;
    v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_lines"]', 2); ok(good('doc', v) && await c.ev(() => document.querySelectorAll('#gc-est-pdfview').length) === 1, 'pressed twice quickly: one paper', v);
    n0 = await printed(c); await c.page().frameLocator('#gc-est-pdf-frame').locator('button:has-text("Save as PDF / Print")').first().click({ timeout: 4000 }).catch(() => {}); ok(await printed(c) === n0 + 1, '"Save as PDF / Print" on the paper prints'); await clear(c);
    v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_onecopy"]'); n0 = await printed(c); await c.page().click('#gc-est-pdfview [data-print]', { timeout: 3000 }).catch(() => {}); ok(await printed(c) === n0 + 1, 'an old copy without its own print button: the page has one'); await clear(c);
    await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_stored"]'); let r = await go(c, 1); await sleep(1500); v = await look(c); ok(v.see === 'doc', 'a copy whose file is gone: its button opens the estimate as it is now', [r, v]); await clear(c);
    await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_empty"]'); r = await go(c, 1); await sleep(3000); v = await c.ev(() => ({ slot: openSlots[activeSlot]._savedEstId, mode: window._gcEST3.mode(), v: !!document.querySelector('[data-gc-estpdf]') })); ok(v.slot === 'E_empty' && v.mode === 'edit' && !v.v, 'no lines yet: "Open estimate" opens it', [r, v]); await toList(c);
    await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_somemeas"]'); await c.page().click('#gc-estwait [data-w="go"]', { timeout: 3000 }).catch(() => {}); await sleep(1500); v = await look(c); ok(v.see === 'doc', '"Open anyway" opens it', v); await clear(c);
    await c.page().keyboard.press('Escape'); v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_lines"]'); await c.page().click('#gc-est-pdf-back', { timeout: 3000 }).catch(() => {}); ok(good('doc', v) && (await look(c)).see === 'nothing', '← Back closes it', v);
    /* the window with a job's estimates (over the page): the question must stand in front of it */
    await c.ev(() => window._gcShowJobEstimates('', 'Demo Job 1', window._gcEstimatesState.filter(e => /^E_(lines|empty|notmeas)$/.test(e.id)))); await sleep(500);
    for (const k of ['notmeas', 'lines', 'empty']) { v = await press(c, `[data-estpdf="E_${k}"]`); ok(good(K[k][2], v), `the job's estimate window, ${k}: in front, readable`, v); if (k === 'notmeas') await shot(c, 'jobwindow_question'); await clear(c); }
    await c.ev(() => { const b = document.getElementById('_gcJobEstClose'); if (b) b.click(); });
    /* a slow computer: the papers list takes 2.5 seconds to read */
    const slow = await c.ev(async () => { window.__slow = true; window.__slowN = 0; const h = window.__GC_IDB_READ_HOOKS__; if (!Array.isArray(h)) return 'no hooks'; h.push((k, out) => window.__slow && (k === 'projectDocs' || k === 'gc_pb_plans') ? (window.__slowN++, new Promise(r => setTimeout(r, 2500)).then(() => out)) : out); const t0 = Date.now(); await window.idbGet('projectDocs'); return Date.now() - t0; }); ok(slow >= 2400, 'the slow read is really slow', slow);
    v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_numbers"]'); ok(good('doc', v) && v.line.some(x => x[1] === 'opening'), 'slow: "Opening" within half a second, then the paper', v); await clear(c); await c.ev(() => { window.__slow = false; });
    /* ⋯ More in the builder */
    const more = async w => { await c.page().click('#gc-est3-acts [data-a="more"]', { timeout: 4000 }); await sleep(300); const i = await c.ev(x => { const b = [...document.querySelectorAll('#gc-est3-more button')].find(q => q.innerText.indexOf(x) >= 0); if (!b) return -1; b.setAttribute('data-t', '1'); return 1; }, w); return i < 0 ? { see: 'no menu line', blank: 0 } : press(c, '#gc-est3-more [data-t="1"]'); };
    await open(c, 'lines'); for (const w of ['GrayCo proposal', 'PDF from a template', 'Print']) { n0 = await printed(c); v = await more(w); await sleep(700); ok(good('doc', v), `⋯ More, ${w}: the paper opens in the CRM`, v); if (w !== 'GrayCo proposal') ok(await printed(c) === n0 + 1 && await c.ev(() => window.__plen) > 60, `⋯ More, ${w}: and it prints, with words on it`, await c.ev(() => [window.__printed, window.__plen])); await clear(c); }
    await open(c, 'empty'); for (const w of ['GrayCo proposal', 'PDF from a template', 'Print']) { v = await more(w); ok(good('ask', v), `⋯ More, ${w}, no lines yet: said`, v); await clear(c); }
    await c.ev(() => window._gcEST3.newEst('', { full: true })); await sleep(2500); v = await press(c, '#gc-est3-acts [data-a="pdf"]'); ok(good('ask', v), 'a new estimate with nothing in it: said', v); await clear(c);
    v = await c.ev(() => { window._gcEstPdfOpenId('E_not_here'); return new Promise(r => setTimeout(r, 1500)); }).then(() => look(c)); ok(v.see === 'ask' && v.go.length > 0, 'an estimate this computer has not got yet: said, with "Try again"', v); await clear(c);
    ok(!(c.errs || []).length, 'no page errors before the reload', (c.errs || []).slice(0, 3)); if ((c.errs || []).length) await stk(c); const e0 = (c.errs || []).length;
    /* straight after the page loaded */
    await c.page().reload(); await H.waitFor(c, () => !!window._setView, null, 60000); await c.ev(() => window._setView('estbuilder')).catch(() => {}); await H.waitFor(c, () => !!document.querySelector('#gc-est3-rows [data-ac="pdf"][data-id="E_lines"]'), null, 90000); v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_lines"]'); ok(good('doc', v), 'pressed the moment the list is there after a reload', v); await clear(c);
    if ((c.errs || []).length > e0) await stk(c);
    ok((c.errs || []).length === e0, 'no page errors after the reload', (c.errs || []).slice(e0, e0 + 3)); await c.close();
  }
  if (PART.includes('low')) {   /* an estimate opened from the end of a long list, as a person does: wheel down, Edit */
    const c = await start('u-pm', 'Estimator'); await ready(c); await toList(c); await sleep(1500); await notNow(c); await c.page().mouse.move(800, 600); for (let i = 0; i < 12; i++) { await c.page().mouse.wheel(0, 600); await sleep(120); } await sleep(500);
    const id = await c.ev(() => { const b = [...document.querySelectorAll('#gc-est3-rows [data-ac="open"]')].filter(x => { const r = x.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && x.contains(e); }); return b.length ? b[b.length - 1].getAttribute('data-id') : ''; }), row = `#gc-est3-rows [data-ac="open"][data-id="${id}"]`, onTop = q => c.ev(x => { const b = document.querySelector(x); if (!b) return 'not there'; const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && b.contains(e) ? true : { y: Math.round(r.top), over: e ? (e.id || e.className || e.tagName) + '' : 'off the screen' }; }, q);
    await c.ev(q => { window.__at = () => { const b = document.querySelector(q), l = []; for (let e = document.getElementById('gc-est3-list'); e; e = e.parentElement) if (e.scrollTop) l.push([e.id || e.tagName, Math.round(e.scrollTop), e.scrollHeight]); return { y: b ? Math.round(b.getBoundingClientRect().top) : null, l }; }; document.addEventListener('pointerdown', () => { window.__down = window.__at(); }, { capture: true, once: true }); }, row); await c.page().click(row, { timeout: 4000 }); await H.waitFor(c, i => openSlots[activeSlot] && openSlots[activeSlot]._savedEstId === i && !!document.querySelector('#gc-est3-acts [data-a="pdf"]'), id, 20000).catch(() => {}); await sleep(2500); await shot(c, 'low_opened');
    const p = await onTop('#gc-est3-acts [data-a="pdf"]'), m = await onTop('#gc-est3-acts [data-a="more"]'); ok(p === true && m === true, 'opened from the end of the list: PDF and More are on the screen, nothing over them', [id, p, m]);
    await c.ev(() => window._gcEST3.mode('list')); const s0 = await c.ev(() => window.__at()); await sleep(800); const s1 = await c.ev(() => window.__at()), s = await c.ev(() => window.__down); const top = z => (z && z.l.find(q => q[0] === 'gc-rp-estb-mount') || [0, 0])[1]; ok(s && top(s) > 300 && Math.abs(top(s1) - top(s)) < 10, 'back on the list: scrolled to the same place',   /* not the row: the samples share one date, so the list may order them anew */
      { press: s, back: s0, later: s1 }); await shot(c, 'low_back'); await c.close();
  }
  if (PART.includes('more')) {   /* the second look: what stands in front, files that do open, the job page, a value typed back */
    const c = await start('u-pm', 'Estimator'); await ready(c); await store(c); await toList(c); await sleep(1500); let v, r;
    for (const k of ['webcopy', 'leadscope', 'realsent', 'realsigned', 'uplreal', 'filesigned']) { await clear(c); v = await press(c, `#gc-est3-rows [data-ac="pdf"][data-id="E_${k}"]`); ok(good(K[k][2], v), `list, ${k}: PDF opens the paper or says why`, v); await shot(c, 'more_' + k); }
    await clear(c); await c.ev(() => { window.__fb = window._gcFileBlob; window._gcFileBlob = x => new Promise(z => setTimeout(z, 2500)).then(() => window.__fb(x)); window.__fu = window._gcFileUrl; window._gcFileUrl = x => new Promise(z => setTimeout(z, 2500)).then(() => window.__fu(x)); });
    v = await press(c, '#gc-est3-rows [data-ac="pdf"][data-id="E_realsent"]'); ok(v.blank < 700 && v.line.some(x => x[1] === 'opening'), 'a slow signal: "Opening" until the sent PDF is there', v); await c.ev(() => { window._gcFileBlob = window.__fb; window._gcFileUrl = window.__fu; }); await clear(c);
    /* the window with a job's estimates: the button that goes on must not open the estimate behind it */
    await c.ev(() => window._gcShowJobEstimates('', 'Demo Job 1', window._gcEstimatesState.filter(e => /^E_(lines|empty)$/.test(e.id)))); await sleep(500);
    await press(c, '[data-estpdf="E_empty"]'); r = await c.page().click('[data-gc-estpdf] [data-go="1"]', { timeout: 3000 }).then(() => '', e => String(e).slice(0, 80)); await sleep(3000);
    v = await c.ev(() => { const n = document.getElementById('ej-name'), q = n && n.getBoundingClientRect(), t = q && q.width ? document.elementFromPoint(q.left + 20, q.top + q.height / 2) : null; return { name: n && n.value, win: !!document.getElementById('_gcJobEstClose'), front: t === n }; }); ok(!r && v.name === 'Sample empty' && !v.win && v.front, "the job's estimate window: \"Open estimate\" shows the estimate, nothing in front of it", [r, v]); await shot(c, 'more_open_from_window');
    await c.ev(() => { const b = document.getElementById('_gcJobEstClose'); if (b) b.click(); });
    /* a quantity changed (saved by itself), then typed back to what it was: the saved estimate must have the old value again */
    await toList(c); await open(c, 'lines'); await sleep(4000); const qty = () => c.ev(async () => { const g = l => { const e = (l || []).find(x => x && x.id === 'E_lines'); return e && e.lines && e.lines[0] ? +e.lines[0].qty : null; }; return { builder: g(estimates), disk: g(await window.idbGet('estimates')), saves: window._gcEST3.status().saves, skip: window._gcEST3.status().skip }; });
    const type = async n => { const b = c.page().locator('#est-lines .el input[type="number"]').first(); await b.scrollIntoViewIfNeeded().catch(() => {}); await b.fill(String(n), { timeout: 5000 }); await b.press('Tab'); };
    await type(7); for (let i = 0; i < 40 && (await qty()).disk !== 7; i++) await sleep(1000); const q1 = await qty(); ok(q1.disk === 7, 'a changed quantity is saved by itself', q1);
    await type(2); for (let i = 0; i < 25 && (await qty()).disk !== 2; i++) await sleep(1000); const q2 = await qty(); ok(q2.disk === 2, 'typed back to what it was: saved again too', q2);
    ok(!(c.errs || []).length, 'no page errors', (c.errs || []).slice(0, 3)); if ((c.errs || []).length) await stk(c); await c.close();
  }
  if (PART.includes('jobpage')) for (const [id, role] of [['u-wesley', 'Admin'], ['u-pm', 'Project Manager'], ['u-pm', 'Estimator']]) {   /* the job page on a computer, reached by clicks: Projects, All, the job, Estimates; the estimate card's own buttons */
    const c = await start(id, role), way = [], at = q => c.page().locator(q).first().click({ timeout: 6000 }).then(() => 'ok', e => String(e).replace(/\s+/g, ' ').slice(0, 300)); await ready(c); await store(c); let v;
    for (let i = 0; i < 20 && await c.ev(() => { if (localStorage.getItem('grayco_view') === 'projects') return true; window._setView('projects'); return false; }) !== true; i++) await sleep(700); await sleep(3000); await notNow(c);
    way.push(await at('button:has-text("All (")')); await sleep(800); await notNow(c); way.push(await at('td:has-text("Demo Job 2")')); await sleep(3000); await notNow(c); await shot(c, 'jobpage_' + role.split(' ')[0]);
    way.push(await at('button:has-text("Estimates (")')); await H.waitFor(c, () => !!document.querySelector('.gcep-slot[data-est="E_realsent"] [data-ep="pdf"]'), null, 15000).catch(() => {});
    if (!await c.ev(() => !!document.querySelector('.gcep-slot[data-est]'))) { console.log('  the way there: ' + JSON.stringify(way)); await shot(c, 'jobpage_not_' + role.split(' ')[0]); }
    for (const [k, b] of [['realsent', 'pdf'], ['uplreal', 'upl']]) { await clear(c); v = await press(c, `.gcep-slot[data-est="E_${k}"] [data-ep="${b}"]`); ok(good('pdf', v), `${role}, the job page's estimate card, ${k}: opens the PDF`, v); if (role === 'Admin') await shot(c, 'more_jobpage_' + k); }
    ok(!(c.errs || []).length, role + ', job page: no page errors', (c.errs || []).slice(0, 3)); if ((c.errs || []).length) await stk(c); await c.close();
  }
  if (PART.includes('note2')) {   /* a real unsent change is never hidden */
    const c = await start('u-pm', 'Estimator'); await ready(c); await toList(c); await open(c, 'lines'); await sleep(3500); const note = () => c.ev(() => { const e = document.getElementById('gc-rp-saved'); return e ? e.innerText.replace(/\s+/g, ' ') : null; });
    await c.ev(() => { window.__ds = window.doSave; window.doSave = function () { throw new Error('made-up: the save does not work'); }; });
    await c.ev(() => { const e = document.querySelector('#est-lines .el input[type="number"]') || document.getElementById('ej-address'); e.scrollIntoView({ block: 'center' }); e.focus(); e.value = e.type === 'number' ? '7' : '99 Demo St'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await sleep(27000); let n = await note(); ok(/Not sent to the CRM yet/.test(n), 'a change whose save fails: "Not sent to the CRM yet" shows', n); await shot(c, 'note_real_unsent');
    await c.ev(() => { window.doSave = window.__ds; }); await sleep(12000); n = await note(); const st = await c.ev(() => window._gcEST3.status()); ok(!n && st.saves > 0, 'the save works again: saved, the note goes', [n, st]);
    await c.ev(() => { window.__gu = window._gcUnsent; window._gcUnsent = () => [{ key: 'estimates', at: Date.now(), since: Date.now() }]; }); await sleep(23000); n = await note(); ok(/^⚠ Not sent to the CRM yet/.test(n), 'saved here but the upload waits: the note shows', n);
    await c.ev(() => { window._gcUnsent = () => [{ key: 'estimates', at: Date.now(), since: Date.now() + 36e5 }]; }); await sleep(1500); n = await note(); ok(/^⚠ Another estimate is not sent/.test(n), 'the wait began long after this estimate was last changed: it says another estimate', n); await c.close();
  }
  if (PART.includes('roles')) for (const [id, role] of [['u-pm', 'Project Manager'], ['u-office', 'Office'], ['u-wesley', 'Admin']]) {
    const c = await start(id, role); await ready(c); await toList(c).catch(() => {}); await sleep(1500);
    for (const k of ['lines', 'emptyjob', 'copies', 'signedgone', 'imported']) { await clear(c); const v = await press(c, `#gc-est3-rows [data-ac="pdf"][data-id="E_${k}"]`); ok(good(K[k][2], v), `${role}, ${k}`, v); } ok(!(c.errs || []).length, role + ': no page errors', (c.errs || []).slice(0, 3)); await c.close();
  }
  if (PART.includes('phone')) {
    const c = await start('u-pm', 'Estimator', { mobile: true, init: PRN + `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()` }); await ready(c); await store(c); await sleep(4000);
    for (const [k, j] of [['lines', 'PRJ1'], ['emptyjob', 'PRJ2'], ['signed', 'PRJ3'], ['filesigned', 'PRJ1']]) { await clear(c); await c.ev(p => { const o = document.getElementById('gc-jobest'); if (o) o.remove(); window._gcJobEst.open(p); }, j); await sleep(800); const v = await press(c, `#gc-jobest [data-je="orig"][data-id="E_${k}"]`); ok(good(K[k][2], v), `phone, the job's estimates, ${k}`, v); { const b = await back(c); ok(backOk(b), `phone, the job's estimates, ${k}: Back is there`, b); } await shot(c, 'phone_' + k); }
    await clear(c); await c.ev(() => { const o = document.getElementById('gc-jobest'); if (o) o.remove(); window._setView('estbuilder'); }); await sleep(3500);
    if (await c.ev(() => !!document.querySelector('#gc-est3-chips [data-f="all"]'))) { await toList(c); for (const k of ['lines', 'empty', 'drive', 'somemeas', 'sentgone']) { await clear(c); const v = await press(c, `#gc-est3-rows [data-ac="pdf"][data-id="E_${k}"]`); ok(good(K[k][2], v), `phone, the list, ${k}`, v); if (k !== 'somemeas') { const b = await back(c); ok(backOk(b), `phone, the list, ${k}: Back is there`, b); } await shot(c, 'phone_list_' + k); } } else console.log('  (the Estimates list is not on this phone)');
    ok(!(c.errs || []).length, 'phone: no page errors', (c.errs || []).slice(0, 3)); await c.close();
  }
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`ESTPDFOPEN: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
