// test_EVE1208_fn.mjs <build-dir> — patch EVE1208, the server side. Offline: the REAL netlify functions on in-memory stand-ins.
// Made-up people, devices and jobs; nothing leaves this computer, nobody is contacted.
//   B. bootwatch (an estimator's PC: 403): the CRM's own two addresses count whatever SITE_ORIGIN lists; any https grayco-cs.com
//      address counts; an unknown address lands only with a signed-in ACTIVE staff token (an inactive one, a non-staff one, or
//      none → 403 as before, nothing written)
//   C. bid-hub ?lead= (the Owner's 2x POST 404 on Leads): a CRM lead put on the bid portal → its REAL bid job (job: true);
//      a lead that is not a bid job yet → job: false (the page then makes no invite call that can only 404); an inbox lead
//      → its own job as before; ?subbids= unchanged
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };

/* ════ B. bootwatch ════ */
console.log('B · bootwatch');
{
  const saveFetch = globalThis.fetch;
  const env0 = Object.assign({}, process.env);
  process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test'; process.env.SUPABASE_ANON_KEY = 'anon-test';
  process.env.SITE_ORIGIN = 'https://crm.grayco-cs.com';   /* a SITE_ORIGIN that lists only one of the CRM's two addresses */
  const KV = new Map();
  const EST = 'estimator.demo' + String.fromCharCode(64) + 'grayco-cs.com', GONE = 'former.demo' + String.fromCharCode(64) + 'grayco-cs.com', SUBE = 'sub.demo' + String.fromCharCode(64) + 'example.test';
  const TOK = { 'tok-est': EST, 'tok-gone': GONE, 'tok-sub': SUBE };
  const STAFF = { [EST]: { email: EST, active: true }, [GONE]: { email: GONE, active: false } };
  globalThis.fetch = async (url, init) => {
    init = init || {}; const u = new URL(url); const h = init.headers || {};
    const res = (status, body, hd) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => (hd || {})[k.toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.host !== 'sb.test') throw new Error('unexpected host ' + u.host);
    if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return TOK[t] ? res(200, { id: 'x', email: TOK[t] }) : res(401, {}); }
    if (u.pathname === '/rest/v1/gc_staff') { if (h.apikey !== 'svc-key-test') return res(401, {}); const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); return res(200, STAFF[e] ? [STAFF[e]] : []); }
    if (u.pathname === '/rest/v1/gc_kv') {
      if ((init.method || 'GET') === 'HEAD') return res(200, null, { 'content-range': '*/3' });
      if ((init.method || 'GET') === 'POST') { const r = JSON.parse(init.body); KV.set(r.key, r.value); return res(201, null); }
      const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); return res(200, KV.has(k) ? [{ value: KV.get(k), updated_at: '' }] : []);
    }
    return res(404, {});
  };
  const fn = require(path.join(BUILD, 'netlify/functions/bootwatch.js'));
  let n = 0;
  const call = async (origin, tok) => { const dev = 'Pdev' + (++n) + 'eve'; const hd = { origin, 'content-type': 'text/plain;charset=UTF-8' }; if (tok) hd.authorization = 'Bearer ' + tok;
    const r = await fn.handler({ httpMethod: 'POST', headers: hd, body: JSON.stringify({ v: 1, dev, boot: { id: 'b' + n + 'abcd', at: new Date().toISOString(), build: '33.476-test', kind: 'pc', m: { html: 500 } } }) });
    return { code: r.statusCode, row: KV.get('gc_bootrep_' + dev), cors: r.headers['Access-Control-Allow-Origin'] }; };
  let r = await call('https://graycocrm1.netlify.app');
  ok('B1 the CRM\'s netlify address lands although SITE_ORIGIN lists only crm.grayco-cs.com', r.code === 200 && !!r.row, r);
  r = await call('https://crm.grayco-cs.com', 'tok-est');
  ok('B2 an estimator\'s signed-in report lands, with the sign-in kept', r.code === 200 && r.row && r.row.email === EST, r.code);
  r = await call('https://www.grayco-cs.com');
  ok('B3 any https grayco-cs.com address counts (and is answered with its own CORS origin)', r.code === 200 && !!r.row && r.cors === 'https://www.grayco-cs.com', r);
  r = await call('https://unknown-host.example', 'tok-est');
  ok('B4 an address not on the list + a signed-in ACTIVE staff token → lands', r.code === 200 && r.row && r.row.email === EST, r.code);
  r = await call('https://unknown-host.example');
  ok('B5 an address not on the list, no sign-in → 403, nothing written', r.code === 403 && !r.row, r.code);
  r = await call('https://unknown-host.example', 'tok-gone');
  ok('B6 … an inactive staff member → 403', r.code === 403 && !r.row, r.code);
  r = await call('https://unknown-host.example', 'tok-sub');
  ok('B7 … a signed-in non-staff account → 403', r.code === 403 && !r.row, r.code);
  r = await call('http://crm.grayco-cs.com');
  ok('B8 plain http is not the CRM → 403', r.code === 403 && !r.row, r.code);
  globalThis.fetch = saveFetch;
  Object.keys(process.env).forEach(k => { if (!(k in env0)) delete process.env[k]; }); Object.assign(process.env, env0);
}

/* ════ C. bid-hub ?lead= ════ */
console.log('C · bid-hub ?lead=');
{
  const W = await import('./qaa_world.mjs');
  const { DB, ACC, TOK, putRow } = W;
  W.install();
  const F = W.fns(BUILD);
  const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
  const hub = async (tok, body, qs) => { const r = await F.hub.handler(Object.assign({ httpMethod: body ? 'POST' : 'GET', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: qs || {} }, body ? { body: JSON.stringify(body) } : {})); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
  const OWN = 'owner.demo' + String.fromCharCode(64) + 'grayco-cs.com';
  W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []);
  W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
  DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
  putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN }); ACC[OWN] = { pw: 'x', id: 'auth-own' };
  W.H.cset('leads', [{ id: 'L7', name: 'Demo Birch Clinic', address: '7 Demo Birch Rd', status: 'New' }, { id: 'L8', name: 'Demo Fir Office', address: '8 Demo Fir Rd', status: 'New' }]);
  putRow('jobs', 'j_l7old', { id: 'j_l7old', title: 'Demo Birch Clinic', status: 'archived', crmLeadId: 'L7', updatedAt: '2026-11-01T00:00:00Z' }, { job_id: 'j_l7old' });
  putRow('jobs', 'j_l7', { id: 'j_l7', title: 'Demo Birch Clinic', address: '7 Demo Birch Rd', status: 'open', visibility: 'private', draft: false, crmLeadId: 'L7', postedAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }, { job_id: 'j_l7' });
  putRow('jobs', 'j_inb', { id: 'j_inb', title: 'Demo Inbox Job', status: 'open', leadId: 'LI-55', updatedAt: '2026-12-01T00:00:00Z' }, { job_id: 'j_inb' });
  const OT = tokOf(OWN);
  let r = await hub(OT, null, { lead: 'crm:L7' });
  ok('C1 a CRM lead on the bid portal → its real bid job (the open one, not the archived one), job: true', r.code === 200 && r.j.jobId === 'j_l7' && r.j.job === true, r.j);
  r = await hub(OT, null, { lead: 'crm:L8' });
  ok('C2 a CRM lead not on the bid portal → job: false (no job the page could invite to)', r.code === 200 && r.j.job === false && Array.isArray(r.j.bids), r.j);
  const inv = await hub(OT, { op: 'invite', jobId: 'j_l7', emails: [] });
  ok('C3 the real job answers op invite (not "No such bid job")', inv.code !== 404, inv);
  r = await hub(OT, null, { lead: 'LI-55' });
  ok('C4 an inbox lead with a job made for it → that job', r.code === 200 && r.j.jobId === 'j_inb' && r.j.job === true, r.j);
  r = await hub(OT, null, { subbids: 'j_l7' });
  ok('C5 ?subbids= unchanged', r.code === 200 && r.j.jobId === 'j_l7' && r.j.job === true, r.j);
}

/* ════ the page: the drawer's Invite with no job opens 📢 Put on bid portal; no call ════ */
console.log('page');
{
  const fs = await import('fs');
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  ok('P1 the drawer gives Invite no job id when it is not a bid job yet, and offers no 📂 Manage', html.includes("(r.job === false ? '' : '<button type=\"button\" class=\"b\" data-sys=\"manage\"") && html.includes("data-job=\"' + esc(r.job === false ? '' : r.jobId) + '\""));
  ok('P2 Invite with no job opens 📢 Put on bid portal before any bid-hub call', /if \(a === 'invite' && !job\) \{[\s\S]{0,400}W\._gcBidPost\.open\(\{ leadId: lo0 \}\)/.test(html));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
