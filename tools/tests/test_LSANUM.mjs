/* Owner 12/23: "We cannot do anything with lsa leads if we don't get phone numbers from them. When I send him a lead it has to have a phone
   number". Does what the owner does: opens Leads, gives a Google lead without a number to the PM, three ways (Assign, the Lead Inbox, 📤 Send
   to PM). A box asks for the number; nothing goes before it.   GC_HARNESS=<harness_demo.mjs> node tools/tests/test_LSANUM.mjs [build] */
const H = await import(process.env.GC_HARNESS); H.resetCloud();
const AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
const at = new Date().toISOString(), L = (n, x) => Object.assign({ id: 'LEADIN-' + n, inboxId: 'LI-' + n, name: 'Google LSA caller ' + n, source: 'Google LSA', leadSource: 'Google LSA', stage: 'New Lead', createdAt: at, receivedAt: at, lwMade: { at }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' } }, x);
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('leads', [L('N1'), L('N2'), L('N3'), L('HAS', { contact: { phone: '(901) 555-0144' } }), { id: 'WEB1', name: 'Wendy Web', email: 'w@demo.test', source: 'Website', stage: 'New Lead', createdAt: at }]);
let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 400))); if (!c) bad++; };
const calls = []; H.onFn('texts', async r => { const q = r.query && typeof r.query.get === 'function' ? Object.fromEntries(r.query) : (r.query || {}); let b = r.body || r.postData || {}; if (typeof b === 'string') try { b = JSON.parse(b); } catch (e) { b = {}; }
  if (q.lsaphone) { calls.push(['lsaphone', b.leadId, b.phone]); return { ok: true }; }
  if (q.sendpm && b.leadId) { calls.push(['sendpm', b.leadId, b.phone || '']); return b.phone ? { ok: true, sid: 'S1', to: 'Demo PM', toEmail: PM, role: 'pm', at, sms: { state: 'sent' } } : { ok: false, needPhone: true, error: 'No phone number.' }; }
  return { ok: true, items: [] }; });
const c = await H.computer('ln-ad', { build: process.argv[2] || '.' }); ok('signed in as the owner', await H.signIn(c, AD, 25000));
await H.waitFor(c, () => (window._crm && window._crm.leads || []).length > 3 && window._gcPmlsa && window._gcLeadsHub && window._gcSendPm ? 1 : 0, null, 40000); await H.sleep(2000);
const lead = id => c.ev(id => { let L = []; window._setLeads(p => { L = p; return p; }); const l = L.find(x => x.id === id) || {}; return { pm: l.pm || '', ph: l.contact && l.contact.phone || l.phone || '' }; }, id);
const box = () => H.waitFor(c, () => document.getElementById('gc-lsanum') ? 1 : 0, null, 5000).then(v => !!v, () => false), P = c.page();
const go = (how, id) => c.ev(([how, id]) => { const H = window._gcLeadsHub, f = how === 'hub' ? H.assign : how === 'inbox' ? window._gcLeadInbox.assign : null; Promise.resolve(f ? f(id, 'Demo PM') : window._gcSendPm.send(id, id && 'PMMAIL', '')).catch(() => 0); return !!(f || how === 'send'); }, [how, id]);
await c.ev(() => window._setView('leads')); await H.sleep(1500);
for (const [how, n, name] of [['hub', 'N1', 'Leads → Assign'], ['inbox', 'N2', 'Lead Inbox → Assign'], ['send', 'N3', '📤 Send to PM']]) {
  const id = 'LEADIN-' + n, there = how === 'send' ? await c.ev(([id, e]) => { window._gcSendPm.send(id, e, '').catch(() => 0); return true; }, [id, PM]) : await go(how, id);
  ok(name + ': asks for the number', there && await box(), { there }); if (n === 'N1' && process.env.GC_SHOTS) await P.screenshot({ path: process.env.GC_SHOTS + '/lsanum_box.png' });
  ok(name + ': not given to the PM yet', !(await lead(id)).pm, await lead(id));
  if (!await c.ev(() => !!document.getElementById('gc-lsanum'))) continue;
  await P.fill('#gc-lsanum input', '555-01'); await P.click('#gc-lsanum button[type=submit]'); ok(name + ': a short number is not taken', await c.ev(() => /10 digits/.test(document.getElementById('gc-lsanum').innerText)));
  await P.fill('#gc-lsanum input', '901-555-010' + n.slice(1)); await P.click('#gc-lsanum button[type=submit]'); await H.sleep(2500); const l = await lead(id);
  ok(name + ': now the PM has it, with the number', l.pm === 'Demo PM' && l.ph === '901555010' + n.slice(1), l); }
ok('the number also went to the Google call', calls.filter(x => x[0] === 'lsaphone').length === 2 && calls.some(x => x[0] === 'sendpm' && x[2] === '9015550103'), calls);
await go('hub', 'LEADIN-HAS'); await H.sleep(2000); ok('a Google lead with a number: no box, it just goes', (await lead('LEADIN-HAS')).pm === 'Demo PM' && !await c.ev(() => !!document.getElementById('gc-lsanum')));
await go('hub', 'WEB1'); await H.sleep(2000); ok('a website lead with an e-mail: no box, it just goes', (await lead('WEB1')).pm === 'Demo PM');
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
