// test_PIECES_fn.mjs — a long job list is kept in pieces with a fingerprint of each (<key>__manifest.sig). A server job that changes a piece must leave
//   the list readable: with old fingerprints every computer and the claims mail take it for a half-saved list, until somebody saves the jobs again.
//   Found 12/24: the CompanyCam sync and "terminate" left the old fingerprints. Made-up data, a fake database.   Usage: node tools/tests/test_PIECES_fn.mjs [root]
import path from 'path'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || '.'), req = createRequire(path.join(ROOT, 'x.js')), FN = ROOT + '/netlify/functions/';
let pass = 0, fail = 0; const ok = (m, c, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't', COMPANYCAM_TOKEN: 'T'.repeat(43), URL: 'https://crm.test', CC_BACKOFF_MS: '0' });
const KV = {}, J = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { 'content-type': 'application/json' } }); let tick = 0; const T0 = Date.now();
const at = () => new Date(T0 + (++tick) * 1000).toISOString(), put = (k, v) => { KV[k] = { value: JSON.parse(JSON.stringify(v)), updated_at: at() }; };
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const m = o.method || 'GET', U = new URL(u), q = U.searchParams;
  if (U.host === 'api.companycam.com') return J(U.pathname.endsWith('/company') ? { id: 1, name: 'Demo' } : U.pathname.endsWith('/projects') ? [] : {});
  if (U.host !== 'sb.test' || !U.pathname.endsWith('/gc_kv')) return J([]);
  const k = q.get('key') || ''; if (m === 'GET') { const ks = k.startsWith('in.') ? k.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : k.startsWith('eq.') ? [k.slice(3)] : []; return J(ks.filter(x => KV[x]).map(x => ({ key: x, value: KV[x].value, updated_at: KV[x].updated_at }))); }
  const b = JSON.parse(o.body || '{}'); if (m === 'POST') { [].concat(b).forEach(r => put(r.key, r.value)); return J([], 201); }
  if (m === 'PATCH') { const x = k.slice(3), a = q.get('updated_at'); if (!KV[x] || (a && a !== 'eq.' + KV[x].updated_at)) return J([]); put(x, b.value); return J([{ key: x }]); } return J([]);
};
const KP = req(FN + '_lib/kvpieces.js'); KP.D.wait = async () => {}; const read = async () => { try { return (await KP.list('projects')).map(x => x.id).join(' '); } catch (e) { return 'ERROR ' + e.message; } };
const up = '2026-12-01T00:00:00Z', A = [{ id: 'P1', name: 'One', ccProjectId: '501', updatedAt: up }, { id: 'P2', name: 'Two', updatedAt: up }], B = [{ id: 'P3', name: 'Three', pm: 'Pat Demo', updatedAt: up }, { id: 'P4', name: 'Four', updatedAt: up }];
const save = sig => { put('projects__chunk0', A); put('projects__chunk1', B); put('projects__manifest', { chunked: true, count: 2, total: 4, at: at(), gen: 'g1', ...(sig ? { sig: [A, B].map(KP.sig) } : {}) }); };
const L = console.log, quiet = async f => { console.log = console.warn = () => {}; try { return await f(); } finally { console.log = L; } };
save(true); ok('as the page saves it: all four jobs', await read() === 'P1 P2 P3 P4', await read());
put('gc_cc_sync_request', { unlink: { '501|P1': up } }); { const M = req(FN + 'companycam-sync.js'), r = await quiet(() => M._t.run({ person: true }).catch(e => ({ error: String(e && e.stack) }))); const p1 = KV.projects__chunk0.value[0]; ok('the CompanyCam sync changed a job in the first piece', !p1.ccProjectId && p1.updatedAt !== up, [p1, r]); ok('… and the list can still be read, whole', await read() === 'P1 P2 P3 P4', await read()); }
save(true); { const T = req(FN + '_lib/terminate.js'); const w = await T._t.updateRecs('projects', r => r.id === 'P3' ? { rec: { ...r, pm: '', updatedAt: '2026-12-24T01:00:00Z' }, info: 1 } : null); ok('a person leaves: his job in the second piece is changed', w.ok && KV.projects__chunk1.value[0].pm === '', w); ok('… and the list can still be read, whole', await read() === 'P1 P2 P3 P4', await read()); ok('… nothing else in the manifest changed', KV.projects__manifest.value.total === 4 && KV.projects__manifest.value.gen === 'g1' && KV.projects__manifest.value.sig[0] === KP.sig(A)); }
save(true); put('projects__chunk0', [{ id: 'PN', updatedAt: up }, A[0]]); { const T = req(FN + '_lib/terminate.js'); await T._t.updateRecs('projects', r => r.id === 'P3' ? { rec: { ...r, pm: '', updatedAt: '2026-12-24T01:00:00Z' }, info: 1 } : null); ok('a page is in the middle of its save: the change does not make the half list look whole', /^ERROR/.test(await read()), await read()); }
save(true); put('projects__chunk1', [{ id: 'PN', updatedAt: up }, B[0]]); put('gc_cc_sync_request', { unlink: { '501|P1': '2026-12-02T00:00:00Z' } }); await quiet(() => req(FN + 'companycam-sync.js')._t.run({ person: true }).catch(() => 0)); ok('a page is in the middle of its save: the sync does not make the half list look whole', /^ERROR/.test(await read()), await read());
save(false); ok('a manifest without fingerprints: read', await read() === 'P1 P2 P3 P4', await read()); put('projects__chunk0', [{ id: 'PN', updatedAt: up }, A[0]]); ok('… and a page save got only the first piece up: refused, though the count is right', /^ERROR/.test(await read()), await read());
save(false); { const m = KV.projects__manifest.value; put('projects__chunk1', B.concat([{ id: 'P5' }])); put('projects__manifest', { ...m, total: 5 }); ok('a server writer without fingerprints (piece, then manifest): read', await read() === 'P1 P2 P3 P4 P5', await read()); }
console.log('\n' + (fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
