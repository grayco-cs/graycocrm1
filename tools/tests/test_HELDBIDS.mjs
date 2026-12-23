/* HELDBIDS (owner 12/23): a bid e-mail from a sender the CRM has not met was held where only Security showed it. It must be seen on the Leads page.
   run: GC_HARNESS=… node tools/tests/test_HELDBIDS.mjs <build>. Made-up people only. */
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS).href), build = process.argv[2] || '.', SH = process.env.GC_SHOTS; let good = 0, bad = 0; const ok = (c, n, x) => { c ? good++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + n, c || x === undefined ? '' : JSON.stringify(x).slice(0, 400)); };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = acct('u-wesley'), PM = acct('u-steven');
H.resetCloud(); H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }, { id: 'U2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
const now = new Date().toISOString(); H.cset('leads', [{ id: 'LEAD-1', name: 'Old Demo Lead', stage: 'New Lead', leadKind: 'Commercial', createdAt: now, updatedAt: now }]);
const held = [{ id: 'Q-1', at: now, box: 'bids', from: 'pat@samplebuilders.test', name: 'Pat Sample', subject: 'Invitation to bid: Demo Clinic, Mt. Juliet TN' }, { id: 'Q-2', at: now, box: 'leads', from: 'ads@sample.test', name: '', subject: 'Grow your <b>business</b>' }], acts = []; let admin = true, items = [];
H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] }));
H.onFn('bid-inbox', () => Object.assign({ ok: true, lite: true, items, at: now, me: { admin } }, admin ? { held: held.filter(x => !acts.some(a => a.id === x.id)) } : {}));
H.onFn('mailguard', ({ body: j }) => { if (j && j.op) { acts.push(j); if (j.op === 'approve') items = [{ id: 'LI-1', title: 'Demo Clinic', status: 'new', type: 'Commercial', source: 'E-mail', city: 'Mt. Juliet', state: 'TN', receivedAt: now, rev: 1 }]; } return { ok: true }; });
const line = c => c.ev(() => [...document.querySelectorAll('[data-gchb]')].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join('|'));
const a = await H.computer('hb-admin', { build }); await H.signIn(a, ADMIN, 9000); await a.ev(() => { const st = document.createElement('style'); st.textContent = '#gcn-card{display:none!important}'; document.head.appendChild(st); window._setView('leads'); });
ok(await H.waitFor(a, () => /Mt\. Juliet/.test((document.querySelector('main [data-gchb]') || {}).innerText || '') ? 1 : 0, null, 40000), 'an admin sees the waiting bid e-mail on the Leads page', await line(a));
const t = await line(a); ok(/2 e-mails from new senders/.test(t) && /Pat Sample · pat@samplebuilders\.test/.test(t) && t.includes('<b>business</b>'), 'who wrote and the subject, as plain text', t); if (SH) { fs.mkdirSync(SH, { recursive: true }); await a.page().screenshot({ path: SH + '/heldbids.png' }); }
await a.page().click('[data-gchb-no="Q-2"]'); await H.waitFor(a, () => !document.querySelector('[data-gchb-no="Q-2"]') ? 1 : 0, null, 8000); ok(acts.length === 1 && acts[0].op === 'archive' && acts[0].id === 'Q-2', '"Not a bid" puts it away (kept, archived)', acts);
await a.page().click('[data-gchb-in="Q-1"]'); await H.waitFor(a, () => !document.querySelector('[data-gchb-in]') ? 1 : 0, null, 8000); ok(acts.length === 2 && acts[1].op === 'approve' && acts[1].id === 'Q-1', '"Let it in" approves that sender', acts);
ok(await H.waitFor(a, () => (window._crm.leads || []).some(l => l.name === 'Demo Clinic') ? 1 : 0, null, 30000), 'and it becomes a lead on the list by itself'); ok(!(a.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', a.errs); await a.ctx.close().catch(() => {});
console.log('HELDBIDS ' + good + ' pass, ' + bad + ' fail'); process.exit(bad ? 1 : 0);
