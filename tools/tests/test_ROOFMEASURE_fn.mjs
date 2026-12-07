// test_ROOFMEASURE_fn.mjs [repo root] — netlify/functions/solar-lookup.js { action:'roof', address } (ROOFMEASURE).
// No network: global fetch is faked (Supabase sign-in + gc_staff + gc_kv + rs_settings / rs_usage, the Census geocoder, Google Solar).
//   1. a signed-in staff member → the address is geocoded, Google Solar is asked once, the answer (area, pitch, facets) is returned and
//      kept in gc_kv "gc_roofm_<hash>"; only the address goes out (to the geocoder), never a name / phone / e-mail;
//   2. the same address again (any spacing / case) → the kept answer (cached:true), Google is NOT asked again, nothing is counted;
//   3. Google has no building there → found:false why 'no-data' (kept 30 days, not counted);
//   4. no key set → 503 not-connected (and a kept answer is still returned without a key);
//   5. an address the geocoder cannot find → found:false why 'no-address', Google not asked;
//   6. not signed in → 401; the key never appears in an answer.
import path from 'path'; import { createRequire } from 'module';
const root = path.resolve(process.argv[2] || '.');
const require = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 800) : '')); } };

const KV = new Map(); const CALLS = []; let used = 0;
const SOLAR_OK = { center: { latitude: 35.1, longitude: -90.0 }, imageryDate: { year: 2024, month: 5, day: 1 }, imageryQuality: 'HIGH',
  solarPotential: { wholeRoofStats: { areaMeters2: 222.97, groundAreaMeters2: 199.7 },
    roofSegmentStats: [{ pitchDegrees: 26.57, azimuthDegrees: 180, stats: { areaMeters2: 111.48, groundAreaMeters2: 99.7 } }, { pitchDegrees: 26.57, azimuthDegrees: 0, stats: { areaMeters2: 74.32, groundAreaMeters2: 66.5 } }, { pitchDegrees: 33.69, azimuthDegrees: 90, stats: { areaMeters2: 37.16, groundAreaMeters2: 30.9 } }] } };
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
global.fetch = async (url, o) => {
  o = o || {}; const u = new URL(url); CALLS.push({ host: u.host, path: u.pathname, q: u.search, method: o.method || 'GET', body: o.body || '' });
  if (u.pathname === '/auth/v1/user') return /good-token/.test((o.headers || {}).Authorization || '') ? json(200, { id: 'x', email: 'estimator@grayco-cs.com' }) : json(401, {});
  if (u.pathname === '/rest/v1/gc_staff') return json(200, [{ email: 'estimator@grayco-cs.com', name: 'Demo', role: 'staff', active: true }]);
  if (u.pathname === '/rest/v1/rs_settings') return json(200, [{ data: { solar: { monthlyLimit: 500 } } }]);
  if (u.pathname === '/rest/v1/rs_usage') return json(200, [{ count: used }]);
  if (u.pathname === '/rest/v1/rpc/rs_bump_usage') { used++; return json(200, used); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if ((o.method || 'GET') === 'POST') { const r = JSON.parse(o.body); KV.set(r.key, r.value); return json(201, []); }
    const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); return json(200, KV.has(k) ? [{ value: KV.get(k) }] : []);
  }
  if (u.host === 'geocoding.geo.census.gov') { const a = u.searchParams.get('address') || ''; return json(200, { result: { addressMatches: /Lost/i.test(a) ? [] : [{ matchedAddress: a.toUpperCase(), coordinates: { x: /Empty/i.test(a) ? -89.5 : -90.0, y: 35.1 } }] } }); }
  if (u.host === 'solar.googleapis.com') { if (u.searchParams.get('location.longitude').startsWith('-89.5')) return json(404, { error: { message: 'not found' } }); return json(200, SOLAR_OK); }
  return json(404, {});
};
process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.GOOGLE_SOLAR_API_KEY = 'TESTKEY-not-real';
const F = require(path.join(root, 'netlify/functions/solar-lookup.js'));
const call = async (body, tok) => { const r = await F.handler({ httpMethod: 'POST', headers: tok === null ? {} : { authorization: 'Bearer ' + (tok || 'good-token'), origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(body) }); return { status: r.statusCode, body: JSON.parse(r.body), raw: r.body }; };
const google = () => CALLS.filter(c => c.host === 'solar.googleapis.com').length;

console.log('== solar-lookup { action:"roof" }');
const A1 = '123 Demo Ln, Memphis, TN 38103';
let r = await call({ action: 'roof', address: A1 });
ok(r.status === 200 && r.body.found === true && r.body.areaSqft === 2400 && r.body.pitch === 6 && r.body.cached === false, 'measured: 2,400 sq ft, 6/12', r.body);
ok(Array.isArray(r.body.facets) && r.body.facets.length === 3 && r.body.facets[0].rise === 6 && r.body.facets[2].rise === 8 && r.body.facets[0].azimuthDeg === 180, 'each facet: area, pitch (rise / 12), facing', r.body.facets);
ok(r.body.imageryDate === '2024-05-01' && r.body.source === 'Google Solar API' && !('ridgeLf' in r.body) && !('eaveLf' in r.body), 'source + imagery date; no made-up lengths');
ok(google() === 1 && used === 1, 'Google asked once, counted once');
const key = F._roof.cacheKey(A1);
ok(/^gc_roofm_[0-9a-f]{20}$/.test(key) && KV.has(key) && KV.get(key).result.areaSqft === 2400, 'kept in gc_kv per address', key);
const geo = CALLS.filter(c => c.host === 'geocoding.geo.census.gov');
ok(geo.length === 1 && /123%20Demo%20Ln/.test(geo[0].q) && !CALLS.some(c => /Client|@|555/.test(c.q + c.body) && c.host !== 'ieeonhpfahmwwecizdut.supabase.co'), 'only the address goes out');
ok(!/TESTKEY/.test(r.raw), 'the key is never in the answer');

r = await call({ action: 'roof', address: '  123 demo ln,   memphis, tn 38103 ' });
ok(r.status === 200 && r.body.found && r.body.cached === true && r.body.areaSqft === 2400, 'same address (other spacing / case) → the kept answer', r.body);
ok(google() === 1 && used === 1, 'cache hit: Google not asked again, nothing counted');

r = await call({ action: 'roof', address: '5 Empty Lot Rd, Memphis, TN' });
ok(r.status === 200 && r.body.found === false && r.body.why === 'no-data', 'no building in Google\'s data → found:false no-data', r.body);
ok(used === 1, 'a "nothing there" answer is not counted');
r = await call({ action: 'roof', address: '5 Empty Lot Rd, Memphis, TN' });
ok(r.body.found === false && r.body.cached === true && google() === 2, '"nothing there" is kept too (not asked again within 30 days)');

r = await call({ action: 'roof', address: '1 Lost Way, Nowhere' });
ok(r.status === 200 && r.body.found === false && r.body.why === 'no-address' && google() === 2, 'the geocoder cannot find it → no-address, Google not asked', r.body);

delete process.env.GOOGLE_SOLAR_API_KEY;
r = await call({ action: 'roof', address: '9 Other St, Memphis, TN' });
ok(r.status === 503 && r.body.code === 'not-connected', 'no key → 503 not-connected', r.body);
r = await call({ action: 'roof', address: A1 });
ok(r.status === 200 && r.body.found && r.body.cached === true, 'a kept answer is still returned without a key');

r = await call({ action: 'roof', address: A1 }, null);
ok(r.status === 401, 'not signed in → 401');
r = await call({ action: 'roof', address: 'x' });
ok(r.status === 400, 'no real address → 400');
const s0 = F._summarize(SOLAR_OK);
ok(s0.segments === 3 && s0.areaSqft === 2400 && s0.pitch === 6, '_summarize still gives what RoofScout reads (segments count, area, pitch)', s0);

console.log('\nROOFMEASURE_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
