// test_AMTCENTER.mjs <build-dir> [template-shot-dir] — patch AMTCENTER (owner 12/23: "when we make that proposal and contract the final
//   contract amount should be centered, you sent it far right"). Makes every proposal and contract paper the CRM makes, for each kind of job,
//   from a made-up job and estimate, opens it as a page (letter width) and measures it: the final total stands in the middle of the page in its
//   own box, on the screen and printed; the money columns stay on the right; the amount is on the paper as before. The Preview button, the plain
//   PDF and the sub agreement too, and the portal's estimate card. With a second argument it also saves a picture of each paper.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), OUT = process.argv[3] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const R = []; const ok = (c, n, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const A = Object.keys(H.ACCOUNTS), ADMIN = A.find(e => H.ACCOUNTS[e].role === 'admin'), now = new Date().toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Pat Sample', email: 'pat@example.com', role: 'Project Manager', phone: '9015550143', active: true }]);
['customers', 'leads', 'invs', 'expenses', 'cos', 'projectDocs'].forEach(k => H.cset(k, []));
const m = (cat, desc, qty, unit, charge) => ({ cat, desc, qty, unit, unitPrice: Math.round(charge / qty * 100) / 100, cost: Math.round(charge / qty * 100) / 100, charge, type: 'material' });
const KINDS = [
  ['residential', 'grayco-resi-portal', { name: 'Sample Kitchen & Bath Remodel', type: 'Residential Reno', address: '123 Sample St, Memphis TN 38117' }, [m('Demolition', 'Remove cabinets, tops and floor', 1, 'LS', 3200), m('Cabinets', 'Shaker wall and base cabinets', 24, 'LF', 14400), m('Tile', 'Porcelain floor tile', 260, 'SF', 5200), m('Paint', 'Walls and ceilings, two coats', 900, 'SF', 2450)]],
  ['roofing', 'grayco-roofing', { name: 'Sample Home Re-roof', type: 'Roofing', address: '124 Sample St, Memphis TN 38117' }, [m('Roofing', 'Architectural shingles', 28, 'SQ', 12600), m('Roofing', 'Synthetic underlayment', 28, 'SQ', 1400), m('Roofing', 'Drip edge', 220, 'LF', 660), m('Gutters', '6 in seamless gutters', 180, 'LF', 1980)]],
  ['commercial_sub', 'grayco-commercial', { name: 'Sample Retail TI', type: 'Commercial TI', isCommercial: true, client: 'Sample Builders LLC', gc: 'Sample Builders LLC', address: '500 Sample Pkwy, Memphis TN 38118' }, [m('Metal Framing', 'Metal studs 3-5/8 in 20ga', 1830, 'LF', 23270), m('Drywall', '5/8 in Type X board', 6400, 'SF', 19840), m('Ceilings', '2x2 acoustical ceiling', 2200, 'SF', 13200)]],
  ['commercial_gc', 'grayco-commercial-gc', { name: 'Sample Office Build-out', type: 'Commercial TI', isCommercial: true, bidRole: 'prime', client: 'Sample Office Owner LLC', address: '700 Sample Blvd, Olive Branch MS 38654' }, [m('Metal Framing', 'Partitions', 900, 'LF', 18400), m('Electrical', 'Lights and receptacles per plan', 1, 'LS', 26500), m('Flooring', 'LVT', 3100, 'SF', 17050)]],
  ['insurance', 'grayco-insurance', { name: 'Sample Storm Claim', type: 'Insurance Claim', isInsurance: true, claimNumber: '88-12345', deductible: 1000, address: '127 Sample St, Memphis TN 38117' }, [m('Roofing', 'Remove and replace shingles', 31, 'SQ', 14880), m('Siding', 'Vinyl siding, north side', 640, 'SF', 5120), m('Drywall', 'Ceiling repair, bedroom', 180, 'SF', 1260)]],
  ['mitigation', 'grayco-mitigation', { name: 'Sample Water Loss', type: 'Water Damage', companyId: 'mitigation', address: '125 Sample St, Memphis TN 38117' }, [m('Mitigation', 'Water extraction', 620, 'SF', 930), m('Mitigation', 'Air movers, 3 days', 12, 'EA', 1260), m('Mitigation', 'Dehumidifier, 3 days', 2, 'EA', 780), m('Demolition', 'Flood cut drywall', 96, 'LF', 720)]],
  ['environmental', 'grayco-environmental', { name: 'Sample Asbestos Abatement', type: 'Environmental', companyId: 'environmental', address: '129 Sample St, Memphis TN 38117' }, [m('Abatement', 'Remove asbestos floor tile and mastic', 740, 'SF', 8880), m('Abatement', 'Containment and air filtration', 1, 'LS', 2600), m('Abatement', 'Disposal, manifest', 1, 'LS', 1450)]],
  ['new_construction', 'grayco-newcon', { name: 'Sample New Home', type: 'New Construction', address: '131 Sample St, Memphis TN 38117' }, [m('Concrete', 'Monolithic slab', 2100, 'SF', 23100), m('Framing', 'Wall and roof framing', 2100, 'SF', 58800), m('Roofing', 'Shingle roof', 34, 'SQ', 15300)]]];
H.cset('projects', KINDS.map((k, i) => { const t = k[3].reduce((a, l) => a + l.charge, 0); return Object.assign({ id: 'P' + k[0], autoPO: 'T200' + i, client: 'Sample Homeowner', clientPhone: '9015550100', pm: 'Pat Sample', status: 'active', contract: t, contractSignedAt: now, startDate: now.slice(0, 10), createdAt: now, updatedAt: now }, k[2]); }));
H.cset('estimates', KINDS.map(k => ({ id: 'E' + k[0], pid: 'P' + k[0], name: k[2].name, client: k[2].client || 'Sample Homeowner', address: k[2].address, estimator: 'Pat Sample', jobType: k[2].type, status: 'Draft', lines: k[3], totalCharge: k[3].reduce((a, l) => a + l.charge, 0), firstSavedAt: now, savedAt: now })));
const PAPERS = [['paper_construction_agreement', 'gcb_contract', 'residential', 1], ['paper_abatement_agreement', 'gcb_env_abatement_agreement', 'environmental', 1], ['paper_mold_agreement', 'gcb_mold_contract', 'insurance', 0], ['paper_mitigation_agreement', 'gcb_mitigation', 'mitigation', 0], ['paper_roof_contingency', 'gcb_roof_contingency', 'insurance', 0], ['paper_work_authorization', 'gcb_work_auth', 'insurance', 0], ['paper_subcontract', 'gcb_subcontract', 'commercial_gc', 0]];
const c = await H.computer('Admin', { build: BUILD, viewport: { width: 1400, height: 950 } });
const pages = {};
try {
  await H.signIn(c, ADMIN, 60000);
  await H.waitFor(c, () => !!(window._gcEstTpl && window._gcEstPdf && window._gcProposal5 && window._gcDocLib && window._gcEST3 && window._gcEST3.list().length > 7), null, 60000); await H.sleep(4000);
  const made = await c.ev(async (L) => {
    const o = {}, E = id => window._gcEST3.list().find(e => e.id === id), J = id => (window._crm.projects || []).find(e => e.id === id), T = (k, f) => { try { o[k] = f() || ''; } catch (e) { o[k] = 'ERR ' + e.message; } };
    for (const [k, tpl] of L.kinds) T('proposal_' + k, () => window._gcEstPdf.proposalHtml(E('E' + k), tpl));
    T('proposal_standard', () => window._gcEstPdf.proposalHtml(E('Eresidential'), 'std')); T('estimate_paper', () => window._gcEstimateProposalHTML(E('Eresidential')));
    for (const k of ['residential', 'roofing', 'insurance', 'mitigation', 'commercial_gc']) T('fivepage_' + k, () => window._gcProposal5.html(window._gcProposal5.data(J('P' + k), E('E' + k))));
    /* 📜 the client contract of Forms & Docs: the page it opens (a blob address, or handed to the viewer) */
    for (const k of ['residential', 'commercial_gc']) {
      let h = '', url = ''; const op = window.open, od = window._gcOpenDocHTML, ov = window._gcDocOverlay, take = x => { h = Array.isArray(x) ? x.join('') : String(x || ''); return true; };
      window.open = u => { if (/^blob:/.test(String(u || ''))) url = u; return { closed: false, document: { open(){}, close(){}, write(x){ if (!/Preparing/.test(x)) take(x); }, body: null, title: '' }, location: { replace(u2){ url = u2; }, set href(u2){ url = u2; } }, focus(){}, print(){}, close(){} }; }; window._gcOpenDocHTML = take; window._gcDocOverlay = take;
      try { await window.gcDocLib.generate('contract', J('P' + k), true); } catch (e) { h = 'ERR ' + e.message; }
      await new Promise(r => setTimeout(r, 1800)); if (!h && url) h = await (await fetch(url)).text(); window.open = op; window._gcOpenDocHTML = od; window._gcDocOverlay = ov; o['client_contract_' + k] = h;
    }
    for (const p of L.papers) { try { const r = await window._gcDocLib.render(p[1], 'P' + p[2]); o[p[0]] = r ? r.page : ''; } catch (e) { o[p[0]] = 'ERR ' + e.message; } }
    return o;
  }, { kinds: KINDS.map(k => [k[0], k[1]]), papers: PAPERS });
  const ctx = await c.page().context().browser().newContext({ viewport: { width: 860, height: 1100 }, deviceScaleFactor: 2 }), pg = await ctx.newPage();
  const measure = () => pg.evaluate(() => {
    const b = [...document.querySelectorAll('.total,.tot,[data-gc-amt]')].filter(x => x.offsetWidth)[0]; if (!b) return { none: true };
    const s = getComputedStyle(b), r = b.getBoundingClientRect(), par = b.closest('table,.content') && b.tagName === 'TD' ? b.closest('table') : b.parentElement, q = par.getBoundingClientRect(), ps = getComputedStyle(par), l = q.left + parseFloat(ps.paddingLeft), rr = q.right - parseFloat(ps.paddingRight);
    const rg = document.createRange(); rg.selectNodeContents(b); const t = rg.getBoundingClientRect();
    return { off: Math.round((r.left + r.right) / 2 - (l + rr) / 2), align: s.textAlign, box: b.tagName === 'TD' || (parseFloat(s.borderLeftWidth) > 0 && parseFloat(s.borderTopWidth) > 0), fits: t.left >= r.left && t.right <= r.right + 1, text: b.innerText.replace(/\s+/g, ' ') };
  });
  for (const k of Object.keys(made)) {
    const h = made[k]; if (!h || /^ERR/.test(h)) { ok(false, k + ' is made', h); continue; }
    await pg.setContent(h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<link[^>]*>/gi, ''), { waitUntil: 'load' }).catch(() => {});
    if (OUT) { if (/^fivepage/.test(k)) await pg.emulateMedia({ media: 'print' }); await pg.screenshot({ path: path.join(OUT, k + '.png'), fullPage: true }); fs.writeFileSync(path.join(OUT, k + '.txt'), await pg.evaluate(() => document.body.innerText)); await pg.emulateMedia({ media: 'screen' }); }
    const pp = PAPERS.find(x => x[0] === k); if (pp && !pp[3]) continue;   /* no contract amount on these */
    const a = await measure(); await pg.emulateMedia({ media: 'print' }); const b = await measure(); await pg.emulateMedia({ media: 'screen' });
    const kk = (KINDS.find(x => k.endsWith(x[0])) || KINDS[pp ? KINDS.findIndex(x => x[0] === pp[2]) : 0]), amt = (KINDS.find(x => x === kk)[3].reduce((s, l) => s + l.charge, 0)).toLocaleString('en-US');
    ok(!a.none && Math.abs(a.off) <= 2 && a.align === 'center' && a.box && a.fits && Math.abs(b.off) <= 2 && b.align === 'center' && b.box, k + ': the final amount is in the middle, in its box (screen and print)', { a, b });
    if (/^fivepage/.test(k)) { const n = (/\$[\d,.]+/.exec(a.text || '') || [''])[0]; ok(n.length > 4 && (await pg.evaluate(() => document.body.innerText)).split(n).length > 2, k + ': the same amount as on its cover', a.text); continue; }   /* it prices from the cost + margin itself */
    ok(a.text && a.text.includes(amt), k + ': and it is the job\'s amount', { amt, t: a.text });
    if (/^proposal_/.test(k)) { const g = await pg.evaluate(() => ({ boxes: document.querySelectorAll('.total').length, li: [...document.querySelectorAll('ol.scope>li .th')].map(x => x.innerText) })); ok(g.boxes === 1 && g.li.length && g.li.every(x => /\$[\d,]+\.\d\d$/.test(x.trim())), k + ': every scope line has its price ($14,400.00 too) and there is one total', g); }
  }
  { await pg.setContent(made.estimate_paper.replace(/<script[\s\S]*?<\/script>/gi, ''), { waitUntil: 'load' }); ok(await pg.evaluate(() => [...document.querySelectorAll('tbody tr td:last-child')].every(t => getComputedStyle(t).textAlign === 'right')), 'the money column stays on the right'); }
  /* the plain text PDF and the sub agreement: what is drawn, and where */
  const pdf = await c.ev(async () => {
    const seen = []; const Doc = function(){ return new Proxy({ internal: { pageSize: { getWidth: () => 612, getHeight: () => 792 } } }, { get: (t, k) => k in t ? t[k] : k === 'splitTextToSize' ? x => String(x).split('\n') : k === 'text' ? (x, X, Y, op) => seen.push(['t', String(x), X, Y, op && op.align]) : k === 'roundedRect' ? (x, y, w, h) => seen.push(['r', x, y, w, h]) : k === 'output' ? () => new Blob(['x']) : () => {} }); };
    const keep = window.jspdf, H2 = window.html2pdf; window.jspdf = { jsPDF: Doc };
    const J = (window._crm.projects || []).find(p => p.id === 'Pcommercial_gc'); window._gcOpenSubAgreement(J); await new Promise(r => setTimeout(r, 800));
    const set = (id, v) => { const x = document.getElementById(id); if (x) x.value = v; }; set('_saName', 'Sample Drywall LLC'); set('_saScope', 'Hang and finish drywall'); set('_saPrice', '12345'); const pp = window._gcSubPapers; window._gcSubPapers = null; document.getElementById('_saPdf').click(); await new Promise(r => setTimeout(r, 1200)); window._gcSubPapers = pp; window.jspdf = keep; window.html2pdf = H2;
    return seen;
  });
  const am = pdf.filter(x => x[0] === 't' && /12,345/.test(x[1]))[0], rc = pdf.filter(x => x[0] === 'r')[0];
  ok(am && am[2] === 306 && am[4] === 'center' && rc && rc[1] + rc[3] / 2 === 306 && am[3] > rc[2] && am[3] < rc[2] + rc[4], 'the sub agreement PDF: the amount in the middle, inside its box', { am, rc });
  ok(!c.errs.length, 'no page errors', c.errs); await ctx.close();
} catch (e) { ok(false, 'threw ' + (e && e.stack || e)); }
await c.close().catch(() => {});
ok(/'data-est-total': '1'/.test(fs.readFileSync('portal.html', 'utf8')) && /text-align:center;margin:10px auto 8px[^}]*'data-est-total'/.test(fs.readFileSync('portal.html', 'utf8')), 'the portal\'s estimate card has the total in the middle');
const f = R.filter(x => !x).length; console.log(`AMTCENTER ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
