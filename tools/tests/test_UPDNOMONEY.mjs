// test_UPDNOMONEY.mjs <repo> — a superintendent opens "📝 Updates & notes" on the phone: he reads who signed what and when, but no amount ("… signed the
// contract … in the customer portal ($…)"), also in old lines. The same for an Assistant PM and a field worker, on the Job Info sheet, the job's Notes,
// the "✍️ Signed" card and in the text and the e-mail a signature sends to its PM. The PM, the office and an admin read it all. What is saved does not
// change. Part S = server (no browser), part C = the CRM. Made-up people and amounts, no network.   PART=S|C  WHO=super,apm,field,pm,office,admin
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url'; import { createRequire } from 'module';
const BUILD = path.resolve(process.argv[2] || '.'), HERE = path.dirname(fileURLToPath(import.meta.url)), PART = process.env.PART || 'SC';
let bad = 0, n = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
if (/S/.test(PART)) {
  const W = await import(pathToFileURL(path.join(BUILD, 'tools/tests/custportal_world.mjs')).href), S = W.S, ST = createRequire(import.meta.url)(path.join(W.FNDIR, '_lib/signtext.js'));
  for (const [role, sees] of [['Project Manager', true], ['Assistant Project Manager', false]]) {
    W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches(); W.put('users', (W.get('users') || []).map(u => String(u.email).toLowerCase() === String(S.pm.email).toLowerCase() ? Object.assign({}, u, { role }) : u)); W.resetCaches();
    const TX = []; ST._deps.notify = async o => { TX.push(o); return { sent: 1 }; }; ST._deps.now = () => Date.now(); const m0 = W.RESEND.length;
    const ref = W.storeFile(W.pdfOf('Contract Deck', ['Deck contract', 'Owner signature ________']), 'pdf', 'application/pdf'), T = 'Contract — Deck ' + role;
    await W.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'contract', refId: 'un_' + role.length, title: T, docRef: ref, docName: 'Contract - Deck.pdf', amount: 21507 }, { authorization: 'Bearer good-pm' });
    const L = { 'x-portal-token': S.link }, it = ((await W.handlerCall('portal-sign', { action: 'view' }, L)).data.items || []).find(x => x.title === T);
    const r = await W.handlerCall('portal-sign', { action: 'sign', id: it && it.id, name: 'Pat Sample', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 40]]] }, L);
    const mails = W.RESEND.slice(m0).filter(x => JSON.stringify(x.to || '').toLowerCase().includes(String(S.pm.email).toLowerCase())), t = TX.map(x => x.text).join(' '), h = mails.map(x => String(x.html || x.text || '')).join(' ');
    ok(role + ' as the job\'s PM: the text says who signed what' + (sees ? ', with the amount' : ', without the amount'), r.data.ok && /Pat Sample signed the contract/.test(t) && /\$/.test(t) === sees, [r.data, t]);
    ok(role + ': the e-mail the same', /signed the contract/.test(h) && /\$21,507/.test(h) === sees, h.slice(0, 500));
  }
  Date.now = W.realNow;
}
if (/C/.test(PART)) {
  const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href), at = d => new Date(Date.now() - d * 864e5).toISOString();
  const P = { super: ['Demo Super', 'Superintendent'], apm: ['Demo Apm', 'Assistant PM'], field: ['Demo Field', 'Carpenter'], pm: ['Demo Pm', 'Project Manager'], office: ['Demo Office', 'Office Manager'], admin: ['Demo Admin', 'Admin'] };
  H.resetCloud(); for (const k in P) H.ACCOUNTS['demo.' + k + '@example.com'] = { id: 'u-' + k, name: P[k][0], role: k === 'admin' ? 'admin' : k === 'office' ? 'office' : 'staff' };
  H.cset('users', Object.keys(P).map(k => ({ id: 'n-' + k, name: P[k][0], email: 'demo.' + k + '@example.com', role: P[k][1], payType: k === 'admin' ? 'owner' : 'salary', active: true })));
  const signed = '✍️ Pat Sample signed the contract “Sample Kitchen” in the customer portal ($21,507.00).', J = { id: 'J1', name: 'Sample Kitchen', client: 'Pat Sample', phone: '9015550100', address: '10 Sample St, Memphis, TN', status: 'active', phase: 'In Progress', pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', apm: 'Demo Apm', apmEmail: 'demo.apm@example.com', superintendent: 'Demo Super', superEmail: 'demo.super@example.com', super: 'Demo Super', crew: ['Demo Field'], companyId: 'construction', contract: 21507, contractStatus: 'signed', createdAt: at(30), updatedAt: at(1),
    autoLog: [{ at: at(1), by: 'Automations', text: signed }, { at: at(400), by: 'Automations', text: '✍️ Pat Sample signed the change order “Pantry” in the customer portal ($1,350).' }],
    updates: [{ at: at(2), by: 'Demo Office', text: 'Deposit check $8,009.50 is here, start Monday at 8:00' }, { at: at(3), by: 'Demo Pm', text: 'The customer adds 900 dollars for paint, 12 sheets of plywood on site' }], notes: '2026-10-02 Contract is 21,507.00, code on file', customerNotes: 'Budget was $20k' };
  H.cset('projects', [J]); ['leads', 'vendors', 'subs', 'timesheets', 'punch', 'expenses', 'projectDocs', 'invoices', 'invs', 'cos', 'estimates', 'schedule'].forEach(k => H.cset(k, []));
  H.cset('gc_sign_requests', [{ id: 'SR1', pid: 'J1', kind: 'contract', title: 'Sample Kitchen', amount: 21507, status: 'signed', signed: { name: 'Pat Sample', at: at(1) }, createdAt: at(2), updatedAt: at(1) }]);
  const MON = /\$\s?\d|21,?507|1,?350|8,?009|900 dollars|\$20k/;
  for (const who of (process.env.WHO || 'super,apm,field,pm,office,admin').split(',')) {
    const c = await H.computer('un-' + who, { build: BUILD, mobile: true, init: [H.fillNone || (() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} })] }), sees = /pm$|office|admin/.test(who) && who !== 'apm';
    try {
      await H.signIn(c, 'demo.' + who + '@example.com', 9000); await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length && window._gcJobUpdates && window._gcNoCustMoney), null, 120000); await H.sleep(5000);
      const page = () => c.ev(() => { const o = document.querySelector('#_gcJobUpd'); return o ? o.innerText.replace(/\s+/g, ' ') : ''; });
      await c.ev(() => window._gcJobUpdates.open('J1')); const first = await page(); await H.sleep(3000); const t = await page();   /* at once, and after it has loaded everything */
      ok(P[who][1] + ': reads who signed what', /Pat Sample signed the contract “Sample Kitchen” in the customer portal/.test(t) && /start Monday at 8:00/.test(t) && /12 sheets of plywood/.test(t), t);
      if (sees) ok(P[who][1] + ': with every amount, word for word', t.includes(signed) && /\$8,009\.50/.test(t) && /900 dollars/.test(t) && /21,507\.00, code/.test(t) && /\$20k/.test(t), t);
      else ok(P[who][1] + ': no amount in any line, new or old, not for a moment', !MON.test(t) && !MON.test(first) && !/\(\s*—?\s*\)/.test(t), t);
      if (process.env.SHOTS) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'updnomoney_' + who + '.png') });
      const nt = await c.ev(() => window._gcJobNotesTab.list('J1').map(x => x.text).join(' / ')); ok(P[who][1] + ': the job\'s 📝 Notes the same', /start Monday/.test(nt) && MON.test(nt) === sees, nt);
      await c.ev(() => window._gcJobUpdates.close()); const ji = await c.ev(async () => { window._gcOpenJobProfile('J1'); await new Promise(r => setTimeout(r, 1500)); const x = document.getElementById('_jpUpdatesSection'); return x ? x.innerText : 'no section'; });
      ok(P[who][1] + ': the Job Info sheet\'s updates the same', /start Monday/.test(ji) && MON.test(ji) === sees, ji);
      const card = await c.ev(() => { document.querySelectorAll('[id^="_jp"]').forEach(x => x.remove()); window._gcJobDashboard && window._gcJobDashboard('J1'); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('[data-bks-signed]')].map(x => x.innerText).join(' | ')), 4000)); });
      ok(P[who][1] + ': the ✍️ Signed card the same' + (card ? '' : ' (no card for him)'), sees ? /contract \$21,507/.test(card) || !card : !MON.test(card), card);
      const kept = await c.ev(() => JSON.stringify([window._crm.projects[0].autoLog, window._crm.projects[0].updates])); ok(P[who][1] + ': what is saved is unchanged', kept.includes('($21,507.00)') && kept.includes('$8,009.50') && kept.includes('900 dollars'), kept);
    } catch (e) { ok(who + ': ran to the end', false, String(e && e.stack || e)); }
    try { await (c.ctx ? c.ctx.close() : c.close()); } catch (e) {}
  }
}
console.log((bad ? 'FAILED ' + bad : 'ALL PASS') + ' of ' + n); process.exit(bad ? 1 : 0);
