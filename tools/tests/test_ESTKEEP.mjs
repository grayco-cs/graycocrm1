// test_ESTKEEP.mjs <build-dir> — patch ESTKEEP (owner 12/23, an owner's computer): "I edited a bunch of contract language, exclusions, clicked them …
// make proposal, nothing changed" · "Hit pdf … this came up" (the staff material list, as code) · "some of these should be checked auto depending on
// the type of job" · "all info clicked into estimate should be saving as we type it in" · the Word file lost its pictures · "make sure the portal
// links on our estimates are for sure to the customer and project that we send it for". Made-up jobs, people and links.
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), build = path.resolve(process.argv[2] || '.'), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), now = new Date().toISOString();
const list = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
const tok = c => c.repeat(43), URL1 = 'https://portal.grayco-cs.com/#t=' + tok('a'), URL2 = 'https://portal.grayco-cs.com/#t=' + tok('b');
H.resetCloud(); H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
const J = (id, o) => Object.assign({ id, status: 'Estimate', po: 'PO-' + id, autoPO: 'PO-' + id, updatedAt: now, createdAt: now }, o);
H.cset('projects', [J('P1', { name: 'Sample Attic', client: 'Alex Sample', address: '12 Sample St, Memphis, TN 38117', type: 'Residential', portalUrl: URL1 }),
  J('P2', { name: 'Sample Store', client: 'Demo Retail LLC', address: '900 Demo Ave, Memphis, TN 38118', type: 'Commercial', portalUrl: URL2 }),
  J('P3', { name: 'Sample Water Claim', client: 'Robin Example', address: '44 Example Rd, Memphis, TN 38119', type: 'Insurance Claim', isInsurance: true, claimNumber: 'CL-0' })]);
for (const k of ['leads', 'customers', 'invs', 'cos', 'projectDocs', 'estimates']) H.cset(k, []);
H.cset('__est__gc_rates_v3', JSON.stringify([]));
const shot = async (A, n) => { if (process.env.GC_SHOTS) await A.page().screenshot({ path: process.env.GC_SHOTS + '/estkeep_' + n + '.png' }).catch(() => {}); };
async function comp(n){ const A = await H.computer(n, { build, viewport: { width: 1440, height: 900 } }); await H.signIn(A, ADM, 9000); await H.waitFor(A, () => !!(window._gcEST3 && window._gcPropTerms && window._gcQuickEst && ((window._crm || {}).projects || []).length), null, 60000); return A; }
async function full(A, pid){ let up = false; for (let k = 0; k < 3 && !up; k++) { await A.ev(p => window._gcEST3.newEst(p, { full: true }), pid).catch(() => null); up = !!await H.waitFor(A, () => !!document.querySelector('#ej-pt select'), null, 25000); } await sleep(900);
  if (!await A.ev(() => (document.querySelector('#ej-pt [data-pt-dd]') || {}).getAttribute('aria-expanded') === 'true')) await A.page().click('#ej-pt [data-pt-dd]'); await sleep(400); }
const items = A => A.ev(() => [...document.querySelectorAll('#ej-pt [data-pt-ck]')].map(x => ({ id: x.getAttribute('data-pt-ck'), on: x.checked, t: (x.closest('label') || x.parentNode).innerText.slice(0, 160) })));
const push = async (id, f) => { for (let i = 0; i < 25; i++) { const e = list('estimates').find(x => x.id === id); if (e && (!f || f(e))) return e; await sleep(1200); } return list('estimates').find(x => x.id === id) || null; };
const paper = async A => { await H.waitFor(A, () => { const f = document.querySelector('#gc-estpdf iframe, [id*="estpdf"] iframe, .gc-estpdf iframe') || [...document.querySelectorAll('iframe')].filter(x => x.offsetParent && x.getBoundingClientRect().height > 300).pop(); return !!(f && f.contentDocument && f.contentDocument.body && f.contentDocument.body.innerText.length > 60); }, null, 12000); return A.ev(() => { const f = [...document.querySelectorAll('iframe')].filter(x => x.offsetParent && x.getBoundingClientRect().height > 300).pop(); return f && f.contentDocument ? f.contentDocument.body.innerText : ''; }); };
try {
  const A = await comp('OWN'), P = A.page();
  /* 1. the list follows the type of job */
  await full(A, 'P1'); let L = await items(A), txt = L.map(x => x.t).join('\n');
  ok(L.length > 4 && L.length < 40, 'a home: a short list', L.length); ok(!L.some(x => /^(i_|m_|cg|cs|e_|nc)/.test(x.id)) && !/insurance (claim|proceeds|company)|abatement|adjuster|deductible/i.test(txt), 'a home: no insurance, commercial, abatement or new-construction lines', L.filter(x => /^(i_|m_|cg|cs|e_|nc)/.test(x.id) || /insurance|abatement/i.test(x.t)));
  ok(!L.some(x => /^rf_|r_x_gutters/.test(x.id)), 'an attic job: no roofing lines', L.filter(x => /^rf_/.test(x.id))); ok(L.some(x => /^r_/.test(x.id) && x.on), 'a home: its own lines are already ticked', L.filter(x => /^r_/.test(x.id)));
  ok(/for a residential job/.test(await A.ev(() => document.getElementById('ej-pt').innerText)), 'the list says which type of job it is for'); await shot(A, 'home');
  /* 2. what was clicked and typed is saved by itself and is on the paper */
  const off = L.find(x => x.on && /^(r_x|x_)/.test(x.id)), offText = off && off.t.trim(); await P.click('#ej-pt [data-pt-ck="' + off.id + '"]'); await sleep(200);
  await P.fill('#ej-pt [data-pt-addtext="excl"]', 'Sample: moving the piano'); await P.press('#ej-pt [data-pt-addtext="excl"]', 'Enter'); await P.fill('#ej-pt [data-pt-addtext="note"]', 'Sample: work hours 8 to 5'); await P.press('#ej-pt [data-pt-addtext="note"]', 'Enter');
  await sleep(4200); const id = await A.ev(() => (window._gcEST3.state ? (window._gcEST3.state().id || '') : '') || (openSlots[activeSlot] || {})._savedEstId || ''); ok(!!id, 'saved by itself: no Save was pressed, no price line yet', id);
  const off2 = (await items(A)).find(x => x.on && x.id === 'n_permits'); await P.click('#ej-pt [data-pt-ck="' + off2.id + '"]');
  /* a staff material list was made from this estimate */
  await A.ev(id => { const d = { id: 'DM1', pid: 'P1', estimateId: id, scopeDoc: 'materials', materialList: true, internal: true, cat: 'Specs', name: 'Material list — Sample Attic', type: 'text/html', data: 'data:text/html;charset=utf-8,' + encodeURIComponent('<b>MATLIST sample shingles</b>'), date: '2026-12-23', updatedAt: new Date().toISOString() }; return Promise.resolve(window.idbGet('projectDocs')).then(l => window.idbSet('projectDocs', (Array.isArray(l) ? l : []).concat([d]))); }, id);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /^\s*(📄|🖨)?\s*PDF\b/.test(b.innerText)).pop(); if (b) b.click(); else throw new Error('no PDF button'); });
  let t = await paper(A); await sleep(400); await shot(A, 'pdf');
  ok(/PROPOSAL/i.test(t) && !/MATLIST|%3C|data:text/.test(t), 'PDF opens the proposal, not the staff material list', t.slice(0, 200));
  ok(/moving the piano/.test(t) && /work hours 8 to 5/.test(t), 'the paper has my own exclusion and note'); ok(!t.includes(offText.slice(0, 60)) && !t.includes(off2.t.trim().slice(0, 60)), 'what I unticked is off the paper (one of them the second before)', [offText.slice(0, 60), off2.t.slice(0, 60)]);
  const e1 = await push(id, e => JSON.stringify(e.propTerms || {}).includes('piano')); ok(e1 && e1.propTerms && e1.propTerms._fe[off.id] === false && e1.propTerms._fe[off2.id] === false, 'and it is in the company list for every computer', e1 && e1.propTerms);
  /* a saved web page file is shown as a page, never as its code; the material list is not the estimate's copy */
  ok(!(await A.ev(id => window._gcEstSentCopies({ id })) || []).some(c => /material/i.test(JSON.stringify(c))), 'the material list never counts as a copy of the estimate');
  await A.ev(() => { const x = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /^\s*(✕|×|Close|← Back)/.test(b.innerText)).pop(); if (x) x.click(); }); await sleep(400);
  const mk = await A.ev(async id => { let got = ''; const o0 = window._gcOpenDocHTML, p0 = window._gcProposalToPdf; window._gcOpenDocHTML = h => { got = String(h); }; window._gcProposalToPdf = () => {}; const L0 = lines; try { lines = [{ desc: 'Sample framing', type: 'labor', qty: 1, cost: 100 }]; window._gcGenerateMyProposal(); } finally { lines = L0; } await new Promise(r => setTimeout(r, 300)); window._gcOpenDocHTML = o0; window._gcProposalToPdf = p0; return got; }, id);
  ok(/moving the piano/.test(mk) && /work hours 8 to 5/.test(mk) && !mk.includes(off2.t.trim().slice(0, 60)) && (mk.match(/data-gc-tpl-qr="1"/g) || []).length === 1, '"Make proposal" prints the same ticks and notes, one portal code', [mk.length, (mk.match(/data-gc-tpl-qr="1"/g) || []).length]);
  /* 3. other types */
  await full(A, 'P2'); L = await items(A); txt = L.map(x => x.t).join('\n'); ok(!L.some(x => /^(r_|i_|m_|e_|nc)/.test(x.id)) && !/homeowner/i.test(txt) && L.some(x => /^c[gs]/.test(x.id)), 'a commercial job: commercial lines, nothing for homeowners or insurance', L.filter(x => /^(r_|i_|m_|e_|nc)/.test(x.id) || /homeowner/i.test(x.t))); await shot(A, 'store');
  await full(A, 'P3'); L = await items(A); ok(L.some(x => /^i_/.test(x.id) && x.on) && !L.some(x => /^c[gs]_|^cs|^cg/.test(x.id)), 'an insurance job: the insurance lines are there and ticked', L.map(x => x.id)); await shot(A, 'claim');
  /* 4. the portal QR on the paper is this customer's own job */
  const qr = await A.ev(() => { const src = h => { const m = /data-gc-tpl-qr="1" src="([^"]+)"/.exec(h); return m ? m[1] : ''; }, h = e => window._gcProposalPaper(e), base = { name: 'x', lines: [], totalCharge: 100 };
    return { right: src(h({ ...base, id: 'E1', pid: 'P1', gc: 'Alex Sample', address: '12 Sample St' })), store: src(h({ ...base, id: 'E2', pid: 'P2', gc: 'Demo Retail LLC', address: '900 Demo Ave' })), wrong: src(h({ ...base, id: 'E3', pid: 'P2', gc: 'Alex Sample', address: '12 Sample St' })), none: src(h({ ...base, id: 'E4', gc: 'Nobody Known', address: '1 None St' })) }; });
  /* what each code says: drawn again from the link and compared square by square */
  const same = await A.ev(([q, u1, u2]) => { const bits = src => { const x = atob(src.split(',')[1]); return (/viewBox="0 0 (\d+)/.exec(x) || [])[1] + '|' + (/ d="([^"]+)"/.exec(x) || [])[1]; }, ref = (u, n) => { for (let ty = 1; ty < 15; ty++) { try { const z = window.__gcQr(ty, 'M'); z.addData(u); z.make(); const c = z.getModuleCount(); if (c + 8 !== +n) continue; let d = ''; for (let r = 0; r < c; r++) for (let k = 0; k < c; k++) if (z.isDark(r, k)) d += 'M' + (k + 4) + ' ' + (r + 4) + 'h1v1h-1z'; return n + '|' + d; } catch (e) {} } return ''; }, is = (src, u) => { if (!src) return null; const b = bits(src); return b === ref(u, b.split('|')[0]); }, home = 'https://portal.grayco-cs.com/';
    return { right: is(q.right, u1), store: is(q.store, u2), wrongHasP2: is(q.wrong, u2), wrongHome: is(q.wrong, home), none: is(q.none, home) }; }, [qr, URL1, URL2]);
  ok(same.right === true && same.store === true, 'the QR opens the portal of that customer and that job', same); ok(same.wrongHasP2 === false && same.wrongHome === true, 'an estimate tied to another customer\'s job never carries that job\'s private link (plain sign-in page instead)', same); ok(same.none === true, 'no job yet: the plain sign-in page', same);
  /* 5. the Word file has its pictures inside */
  const w = await A.ev(() => { const e = { id: 'E1', pid: 'P1', name: 'x', gc: 'Alex Sample', address: '12 Sample St', lines: [], totalCharge: 100 }; return window._gcWordFile.make(window._gcProposalPaper(e)); });
  fs.writeFileSync((process.env.GC_SHOTS || '/tmp') + '/estkeep.doc', w); const pics = (w.match(/Content-Type: image\/png/g) || []).length, body = Buffer.from((/proposal\.htm\r\n\r\n([\s\S]*?)\r\n\r\n?--/.exec(w) || [, ''])[1], 'base64').toString();
  ok(pics >= 2 && !/src="data:/.test(body) && /src="image1\.png"/.test(body) && /data-gc-word-qr/.test(body), 'Word: the logo and the QR codes are inside the file', [pics, (body.match(/<img[^>]*>/g) || []).map(x => x.slice(0, 120))]); ok(/PROPOSAL/.test(body), 'Word: the whole proposal is in it');
  /* 6. another computer sees it as it was left */
  const B = await comp('TWO'); await H.waitFor(B, id => ((window._crm || {}).estimates || []).some(e => e && e.id === id), id, 40000); await B.ev(id => window._gcEST3.open(id, { full: true }), id); await H.waitFor(B, () => !!document.querySelector('#ej-pt select'), null, 25000); await sleep(1500);
  if (!await B.ev(() => document.querySelector('#ej-pt [data-pt-dd]').getAttribute('aria-expanded') === 'true')) await B.page().click('#ej-pt [data-pt-dd]'); await sleep(400); L = await items(B); ok(L.some(x => /piano/.test(x.t) && x.on) && !L.some(x => (x.id === off.id || x.id === off2.id) && x.on), 'another computer: the same ticks and notes', L.filter(x => x.on).map(x => x.id));
} catch (e) { fail++; console.log('  ✗ FAIL crashed ' + (e && e.stack || e)); }
console.log(`ESTKEEP: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
