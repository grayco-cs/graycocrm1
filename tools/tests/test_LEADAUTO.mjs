/* Owner 12/23: "Steven added a lead into system and it auto to Grayco lead … if it's in our system already it's Grayco, if it's first entry from …
   a pms profile it needs to be qualified correctly". Does what the PM did: signed in as a PM, Leads → ＋ New lead, types it in, Save. The answers come
   from the real server code over made-up data.   GC_HARNESS=<harness_demo.mjs> node tools/tests/test_LEADAUTO.mjs [build] */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.');
const H = await import(process.env.GC_HARNESS); H.resetCloud();
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('leads', [{ id: 'LOFF', name: 'Orson Office', phone: '(901) 555-0101', address: '10 Office Way, Memphis, TN', source: 'Phone call', stage: 'New Lead', createdAt: ago(20), addedBy: 'Demo Owner' }]);
H.cset('customers', []); H.cset('gc_leadsrc_cfg', { on: true, since: ago(60), history: [] });
let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 500))); if (!c) bad++; };
/* the real lead-source function, reading the test's made-up cloud */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
const LC = require(path.join(build, 'netlify/functions/_lib/leadcheck.js')); H.cset(LC.KEY, { on: true, since: ago(60), history: [] });
const realFetch = globalThis.fetch; let me = PM; const side = {};
globalThis.fetch = async (url, init) => { const u = decodeURIComponent(String(url)); if (!u.startsWith('https://sb.test')) return realFetch(url, init); const J = b => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => null } });
  if (u.includes('/auth/v1/user')) return J({ email: me }); if (u.includes('gc_staff')) return J([{ email: me, name: me === PM ? 'Demo PM' : 'Demo Owner', role: me === PM ? 'staff' : 'admin', active: true }]);
  if (u.includes('/gc_kv') && (!init || !init.method || init.method === 'GET')) { const m = /key=in\.\(([^)]*)\)/.exec(u); return J((m ? m[1].split(',').map(k => k.replace(/"/g, '')) : []).map(k => ({ key: k, value: side[k] !== undefined ? side[k] : H.cget(k) })).filter(r => r.value !== undefined && r.value !== null)); }
  if (u.includes('/gc_kv')) { [].concat(JSON.parse(init.body)).forEach(r => { side[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; }); } return J([]); };
const LS = require(path.join(build, 'netlify/functions/lead-source.js')), acts = [];
H.onFn('lead-source', async r => { const b = r.body && typeof r.body === 'object' ? r.body : (() => { try { return JSON.parse(r.body || r.postData || '{}'); } catch (e) { return {}; } })(); if (b.action) acts.push(b.action);
  const q = r.query && typeof r.query.get === 'function' ? Object.fromEntries(r.query) : (r.query || {});
  const x = await LS.handler({ httpMethod: b.action ? 'POST' : 'GET', queryStringParameters: q, headers: { authorization: 'Bearer t', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(b) }); return JSON.parse(x.body); });
const c = await H.computer('la-pm', { build }); ok('signed in as the PM', await H.signIn(c, PM, 25000));
await H.waitFor(c, () => window._crm && window._gcSelfStamp && window.GCLeadOriginUI && window.GCPmTrackCore ? 1 : 0, null, 40000); await H.sleep(2500);
const byName = n => c.ev(n => { let L = []; window._setLeads(p => { L = p; return p; }); const l = L.find(x => x.name === n); return l ? JSON.parse(JSON.stringify(l)) : null; }, n);
async function typeIn(name, phone, addr, shot) {
  await c.ev(() => window._setView('leads')); await H.waitFor(c, () => document.querySelector('[data-gcl-new]') ? 1 : 0, null, 15000); await H.sleep(600);
  await c.ev(() => document.querySelector('[data-gcl-new]').click()); await H.waitFor(c, () => document.getElementById('gc-lo-form') ? 1 : 0, null, 9000); await H.sleep(500);
  const form = await c.ev(() => { const f = document.getElementById('gc-lo-form'), host = f && f.parentNode; if (!host) return null; host.setAttribute('data-t', '1');
    [...host.querySelectorAll('input')].forEach((i, n) => i.setAttribute('data-n', n)); return { text: f.innerText, tick: !!f.querySelector('input[type=checkbox]'), ins: [...host.querySelectorAll('input')].map(i => (i.placeholder || '') + '|' + ((i.previousElementSibling || i.parentNode).textContent || '').slice(0, 30)) }; });
  const at = rx => form.ins.findIndex(x => rx.test(x)), P = c.page();
  for (const [rx, v] of [[/name/i, name], [/phone/i, phone], [/address/i, addr]]) { const n = at(rx); if (n >= 0 && v) await P.fill('[data-t] input[data-n="' + n + '"]', v).catch(() => {}); }
  await c.ev(() => { const s = [...document.querySelectorAll('[data-t] select')].find(s => [...s.options].some(o => /choose one/.test(o.text))); if (!s) return; const o = [...s.options].find(o => /referr|word of mouth/i.test(o.text)) || s.options[1]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); });   /* How did you hear about us? * */
  if (shot && process.env.GC_SHOTS) await P.screenshot({ path: process.env.GC_SHOTS + '/' + shot }).catch(() => {});
  await c.ev(() => [...document.querySelectorAll('[data-t] button')].find(b => b.textContent.trim() === 'Save').click()); return form;
}
const settled = async n => { for (let i = 0; i < 24; i++) { const l = await byName(n); if (l && l.leadAuto) return l; await H.sleep(500); } return byName(n); };
const f1 = await typeIn('Newt Fresh', '901-555-0909', '99 Brand New Ln, Memphis, TN', 'leadauto_form.png');
ok('the form asks nothing extra: no box to tick, one plain line', f1 && !f1.tick && /New to our system = your lead/.test(f1.text), f1);
const a = await settled('Newt Fresh');
ok('someone who was never in our system → the PM\'s own lead, by itself', a && a.leadOrigin === 'pm' && a.commissionSource === 'self' && a.leadOwner === 'Demo PM' && a.pm === 'Demo PM', a && { o: a.leadOrigin, auto: a.leadAuto, pm: a.pm, acts });
await typeIn('Orson O.', '901.555.0101', '');
const b = await settled('Orson O.');
ok('already in our system (the PM cannot see that lead himself) → a GrayCo lead, by itself', b && b.leadOrigin === 'grayco' && b.leadAuto && /already in our system — same phone/.test(b.leadAuto.why) && !b.pmOwn, b && { o: b.leadOrigin, auto: b.leadAuto });
ok('the PM still runs it', b && b.pm === 'Demo PM', b && b.pm);
if (a) { await c.ev(id => window._gcLeadsHub.open(id), a.id); await H.waitFor(c, () => document.getElementById('gc-lo-sec') ? 1 : 0, null, 12000).catch(() => 0); const w = await c.ev(() => { const s = document.getElementById('gc-lo-sec'); return s ? s.textContent : ''; }); ok('the lead page says whose it is, and why', /Demo PM’s own lead ✓/.test(w) && /first entry in our system/.test(w), w.slice(0, 200)); }
/* the job made from it */
const j = a && await c.ev(id => { const o = window._gcSelfStamp({ id: 'PRJLA1', name: 'Newt Fresh', client: 'Newt Fresh', address: '99 Brand New Ln, Memphis, TN', phone: '901-555-0909', leadId: id, pm: 'Demo PM', createdBy: 'Demo PM', status: 'active', createdAt: new Date().toISOString() }, 'job', 'desk'); window._setProjects(p => p.concat([o])); return 1; }, a.id);
await H.sleep(7000); const jj = await c.ev(() => { let L = []; window._setProjects(p => { L = p; return p; }); const x = L.find(q => q.id === 'PRJLA1'); return x ? JSON.parse(JSON.stringify({ c: x.leadSrcCheck, s: x.commissionSource, o: x.leadOwner })) : null; });
if (process.env.DBG) console.log(JSON.stringify(await c.ev(() => ({ dr: !!document.getElementById('gcl-drawer'), src: window._gcLeadSrcCheck && window._gcLeadSrcCheck.cfg && window._gcLeadSrcCheck.cfg() }))));
ok('the job made from it is his too, no card to approve', jj && jj.s === 'self' && jj.o === 'Demo PM' && jj.c && jj.c.state === 'confirmed' && !jj.c.cardId, jj);
await H.sleep(3000); await c.close();
/* the admin: nothing to confirm; one press switches it */
me = AD; const d = await H.computer('la-ad', { build }); await H.signIn(d, AD, 25000); await H.waitFor(d, () => (window._crm && window._crm.leads || []).some(l => l.name === 'Newt Fresh') && window.GCLeadOriginUI ? 1 : 0, null, 40000).catch(() => 0); await H.sleep(2500);
const q = await d.ev(() => ({ conf: window.GCLeadOriginUI.toConfirm().map(l => l.name), own: window.GCLeadOriginUI.ownPending().map(l => l.name), chk: window.GCLeadOriginUI.checkItems().filter(x => /Newt|Orson O/.test(x.name)).map(x => x.kind), cards: (window._gcHot1Approvals ? window._gcHot1Approvals() : []).map(x => String(x.title)).filter(t => /Newt|Orson O\./.test(t)) }));
ok('the admin has nothing to check for either lead', !q.conf.length && !q.own.length && !q.chk.length && !q.cards.length, q);
if (a) { await d.ev(id => { window._setView('leads'); setTimeout(() => window._gcLeadsHub.open(id), 1200); }, a.id); await H.waitFor(d, () => document.querySelector('[data-lo-switch]') ? 1 : 0, null, 12000).catch(() => 0);
  if (process.env.GC_SHOTS) { await d.ev(() => { const x = document.getElementById('gc-lo-sec'); if (x) x.scrollIntoView({ block: 'center' }); }); await H.sleep(500); await d.page().screenshot({ path: process.env.GC_SHOTS + '/leadauto_admin.png' }).catch(() => {}); }
  const n = await d.ev(() => { const x = document.querySelector('[data-lo-switch]'); if (!x) return ''; const t = x.textContent; x.click(); return t; }); await H.sleep(2500);
  const z = await d.ev(id => { let L = []; window._setLeads(p => { L = p; return p; }); const l = L.find(x => x.id === id); return { o: l.leadOrigin, s: l.commissionSource, a: l.leadAuto }; }, a.id);
  ok('one press on the lead page makes it a GrayCo lead', /Change to a GrayCo lead/.test(n) && z.o === 'grayco' && z.s === 'company', { n, z }); }
await d.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
