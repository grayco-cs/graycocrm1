// test_FIELDWATCH_fn.mjs — patch FIELDWATCH, the server side (netlify/functions/fieldwatch.js) and the shared scrubber (fieldwatch.js)
// on their own. Nothing leaves the machine: gc_kv is an in-memory stand-in. Made-up people, numbers and jobs only.
//   1. the scrubber strips e-mails, phone numbers, 4+ digit runs, money amounts and names (and tokens, query strings); keeps error words
//   2. a report: only the allowed fields are kept; the signature = scrubbed message + file:line + app; counted, roles / devices / builds /
//      people (opaque ids) / up to 3 screens; a second device on the same problem → 2 people
//   3. guards: 8 KB at most (413), bad JSON / unknown app (400), another site's page (403), POST / GET only; per IP 30 in 10 minutes
//   4. 30 days: older days and old signatures go to the archive rows (never purged)
//   5. status by itself: new on the newest build · fixed in <build> 3 days after a newer build · came back
//   6. the digest: no sign-in, only scrubbed words and counts (no device ids, IPs, user agents, URLs with queries), noindex, no CORS,
//      cached 5 minutes, 30 a hour per IP; ?op=list needs an admin (by role)
//   node tools/tests/test_FIELDWATCH_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc-key-test';
delete process.env.SITE_ORIGIN;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };

/* gc_kv in memory (PATCH only when updated_at still matches) */
const KV = new Map(); let SEQ = 0;
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
const fakeFetch = async (url, init) => {
  init = init || {}; const u = new URL(url), h = init.headers || {}, m = init.method || 'GET';
  if (u.host !== 'sb.test') throw new Error('unexpected host ' + u.host);
  if (h.apikey !== 'svc-key-test') return res(401, {});
  if (u.pathname !== '/rest/v1/gc_kv') return res(404, {});
  const k = (u.searchParams.get('key') || '').replace(/^eq\./, '');
  if (m === 'GET') { const r = KV.get(k); return res(200, r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
  if (m === 'POST') { const b = JSON.parse(init.body); if (KV.has(b.key)) return res(409, {}); KV.set(b.key, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(201, [b]); }
  if (m === 'PATCH') { const at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); const cur = KV.get(k); if (!cur || cur.updated_at !== at) return res(200, []); const b = JSON.parse(init.body); KV.set(k, { value: b.value, updated_at: b.updated_at + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  return res(405, {});
};
const fn = require(path.join(ROOT, 'netlify/functions/fieldwatch.js'));
const CORE = require(path.join(ROOT, 'fieldwatch.js'));
let NOW = Date.parse('2026-12-16T18:00:00Z');
Object.assign(fn._test.D, { now: () => NOW, fetch: fakeFetch,
  staffAuth: async ev => { const a = String((ev.headers || {}).authorization || ''); return a === 'Bearer admin-tok' ? { ok: true, role: 'admin', admin: true } : a === 'Bearer pm-tok' ? { ok: true, role: 'project manager', admin: false } : { ok: false, code: 401, error: 'Sign in' }; } });
const DAY = 864e5;
let IPN = 0;
const call = async (body, o) => { o = o || {}; const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = Object.assign({ origin: 'https://crm.grayco-cs.com', 'content-type': 'text/plain;charset=UTF-8', 'x-nf-client-connection-ip': o.ip || ('10.0.0.' + (++IPN % 250)) }, o.headers || {});
  const r = await fn.handler({ httpMethod: o.method || 'POST', headers, body: raw, queryStringParameters: o.q || {}, isBase64Encoded: false }); let j = null; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j, headers: r.headers, raw: r.body }; };
const agg = () => (KV.get('gc_fieldwatch') || {}).value;
const rep = (o, items) => Object.assign({ v: 1, app: 'crm', role: 'project manager', dt: 'phone', br: 'safari', os: 'ios', b: '33.558-2026-12-16-r265', d: 'fdemo0001aa', items: items || [{ k: 'error', m: 'Cannot read properties of undefined', f: 'index.html', l: 276760, c: 12, s: 'desk leads', n: 1 }] }, o || {});

console.log('1 · the scrubber');
{ const S = t => CORE.scrub(t);
  const a = S('Save failed for jane.doe@example.test and Bob Smith (901) 555-0144, job 48213 owes $12,450.00 — call 901.555.0199');
  ok(!/jane|example\.test|@/.test(a), 'e-mail removed', a);
  ok(!/555|0144|0199|901/.test(a), 'phone numbers removed', a);
  ok(!/48213/.test(a) && /\[n\]/.test(a), 'a 4+ digit run removed (job number)', a);
  ok(!/12,450|\$/.test(a) && /\[amount\]/.test(a), 'a money amount removed', a);
  ok(!/Bob|Smith/.test(a) && /\[name\]/.test(a), 'a name removed', a);
  ok(/Save failed for/.test(a), '…the plain words stay', a);
  const b = S("TypeError: Cannot read properties of undefined (reading 'Maria Gonzalez')");
  ok(/TypeError: Cannot read properties of undefined/.test(b) && !/Maria|Gonzalez/.test(b), 'error words stay, a quoted name goes', b);
  const c = S('Lead for Tamika Washington at 4512 Elm Street: 1200.50 dollars');
  ok(!/Tamika|Washington|4512|Elm|1200/.test(c), 'a lead name, a street address and "dollars" go', c);
  const d = S('Customer: Hernandez not found; estimate EST-20931 total 9,800.25');
  ok(!/Hernandez|20931|9,800/.test(d), 'a single surname after "Customer:" goes; an estimate number and an amount go', d);
  const e = S('fetch https://ieeonhpfahmwwecizdut.supabase.co/rest/v1/gc_kv?key=eq.gc_problem_inbox_jane-doe&select=value failed');
  ok(/supabase\.co\/rest\/v1\/gc_kv/.test(e) && !/jane|select=|key=eq/.test(e), 'a web address keeps host + path, drops the query', e);
  const f = S('POST https://crm.grayco-cs.com/jobs/O\'Brien-Roofing/48213 → 500');
  ok(!/O'Brien|48213/.test(f), 'a name / number in a path segment goes', f);
  const g = S('token=abc.def bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sigpart password: hunter2');
  ok(!/abc\.def|eyJ|hunter2/.test(g), 'tokens / passwords go', g);
  ok(S('x'.repeat(400)).length <= 160, 'at most 160 characters');
  ok(S('Script error.') === 'Script error.' && S('Load failed') === 'Load failed' && S('Failed to fetch') === 'Failed to fetch', 'plain browser errors are unchanged');
  ok(CORE.fileOf('https://crm.grayco-cs.com/index.html?v=1') === 'index.html' && CORE.fileOf('https://cdn.example.com/lib.js') === 'external' && CORE.fileOf('chrome-extension://abc/x.js') === 'external', 'file: ours → its name; others → external');
  ok(CORE.family('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1').dt === 'phone' && CORE.family('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0').br === 'edge', 'device / browser families');
}

console.log('2 · a report: kept fields only, aggregated by signature');
{ KV.clear();
  let r = await call(rep({ items: [{ k: 'error', m: 'Cannot read properties of undefined (reading Ann Lee)', f: 'index.html', l: 276760, c: 12, s: 'desk leads', n: 2, extra: 'secret@x.test', email: 'a@b.test' }], email: 'pm@example.test', name: 'Demo PM', ua: 'Mozilla iPhone' }));
  ok(r.status === 200 && r.j.ok && r.j.kept === 1, 'accepted', r);
  let A = agg(); const ids = Object.keys(A.sigs); const g = A.sigs[ids[0]];
  ok(ids.length === 1 && g.n === 2 && g.app === 'crm' && g.f === 'index.html' && g.l === 276760 && g.k === 'error', 'one signature, counted 2, file:line kept', g);
  ok(!/Ann|Lee|pm@example|Demo PM|secret@|Mozilla/.test(JSON.stringify(A)), 'no name, e-mail or user agent stored', JSON.stringify(A).slice(0, 400));
  ok(g.roles['project manager'] === 2 && g.devs.phone === 2 && g.brs.safari === 2 && g.oss.ios === 2 && g.builds['33.558-2026-12-16-r265'] === 2 && g.screens[0] === 'desk leads', 'role, device, browser, OS, build, screen counted');
  /* the same problem from a second device and a portal page load; a different app → another signature */
  NOW += 1000; r = await call(rep({ d: 'fdemo0002bb', role: 'admin', dt: 'pc', br: 'chrome', os: 'windows', items: [{ k: 'error', m: 'Cannot read properties of undefined (reading Ann Lee)', f: 'index.html', l: 276760, c: 12, s: 'desk jobs', n: 1 }] }));
  NOW += 1000; r = await call(rep({ app: 'portal-customer', role: 'customer', d: undefined, p: 'pabc12345xyz', items: [{ k: 'error', m: 'Cannot read properties of undefined (reading Ann Lee)', f: 'index.html', l: 276760, c: 12, s: 'home', n: 1 }] }), { headers: { origin: 'https://portal.grayco-cs.com' } });
  A = agg(); const crm = Object.values(A.sigs).find(x => x.app === 'crm'), por = Object.values(A.sigs).find(x => x.app === 'portal-customer');
  ok(Object.keys(A.sigs).length === 2 && crm.n === 3 && por && por.n === 1, 'same message + file:line + app → same signature; another app → its own', Object.values(A.sigs).map(x => [x.app, x.n]));
  const v = fn._test.viewOf(A, NOW); const cv = v.sigs.find(x => x.app === 'crm');
  ok(cv.people.today === 2 && cv.count.today === 3 && cv.screens.length === 2, 'people affected (opaque ids) 2, count 3, screens 2', cv);
  /* 3 screens at most */
  for (const sc of ['desk a', 'desk b', 'desk c']) { NOW += 1000; await call(rep({ items: [{ k: 'error', m: 'Cannot read properties of undefined (reading Ann Lee)', f: 'index.html', l: 276760, c: 12, s: sc, n: 1 }] })); }
  ok(Object.values(agg().sigs).find(x => x.app === 'crm').screens.length === 3, 'at most 3 sample screens');
  /* a hello alone (no items): the build is noted */
  NOW += 1000; r = await call({ v: 1, app: 'bids', role: 'visitor', dt: 'pc', br: 'chrome', os: 'mac', b: 'index-NEW1abcd', p: 'pqq11223344', hello: 1, items: [] }, { headers: { origin: 'https://bids.grayco-cs.com' } });
  ok(r.status === 200 && agg().rel.bids[fn._test.liveBuild()] && /-r\d+$/.test(fn._test.liveBuild()) && !agg().rel.bids['index-NEW1abcd'], 'a "this build is live" note is kept per app (portal / bid site: under the deploy\'s build from version.txt)', agg().rel);
  /* 20 items at most per send */
  const many = []; for (let i = 0; i < 30; i++) many.push({ k: 'api', m: 'GET /.netlify/functions/x' + String.fromCharCode(97 + (i % 26)) + i % 3 + ' → 500', s: 'home', n: 1 });
  NOW += 1000; r = await call(rep({ items: many }));
  ok(r.status === 200 && r.j.kept === 20, 'at most 20 items per send', r.j);
}

console.log('3 · guards');
{ let r = await call(rep({ items: [{ k: 'error', m: 'x'.repeat(9000), n: 1 }] }));
  ok(r.status === 413, 'over 8 KB → 413', r.status);
  r = await call('{bad'); ok(r.status === 400, 'bad JSON → 400');
  r = await call(rep({ app: 'evil' })); ok(r.status === 400, 'an unknown app → 400');
  r = await call(rep({ items: [{ k: 'weird', m: 'x' }] })); ok(r.status === 400, 'only known kinds');
  r = await call(rep(), { headers: { origin: 'https://evil.example' } }); ok(r.status === 403, 'another site → 403');
  r = await call(rep(), { headers: { origin: '' } }); ok(r.status === 403, 'no Origin, no Referer, no same-origin word → 403');
  r = await call(rep(), { headers: { origin: '', 'sec-fetch-site': 'same-origin' } }); ok(r.status === 200, 'no Origin but the browser says same-origin → OK');
  r = await call(rep(), { headers: { origin: 'https://deploy-preview-9--graycocrm1.netlify.app' } }); ok(r.status === 200, 'a deploy preview → OK');
  r = await call(rep(), { method: 'PUT' }); ok(r.status === 405, 'PUT → 405');
  /* per IP: 30 in 10 minutes */
  fn._test.MEM.clear(); let last = null, n200 = 0;
  for (let i = 0; i < 32; i++) { NOW += 1000; last = await call(rep(), { ip: '203.0.113.7' }); if (last.status === 200) n200++; }
  ok(n200 === 30 && last.status === 429, 'one IP: 30 sends in 10 minutes, then 429', { n200, last: last.status });
  const raw = JSON.stringify(agg());
  ok(!/203\.0\.113\.7/.test(raw), 'the IP itself is never stored (a salted hash only)');
  fn._test.MEM.clear(); /* the limit is kept in the row too (another warm instance) */
  NOW += 1000; last = await call(rep(), { ip: '203.0.113.7' }); ok(last.status === 429, '…and holds across instances (kept in the row)', last.status);
  NOW += 11 * 60e3; fn._test.MEM.clear(); last = await call(rep(), { ip: '203.0.113.7' }); ok(last.status === 200, '10 minutes later: accepted again', last.status);
  const save = process.env.SUPABASE_SERVICE_KEY; delete process.env.SUPABASE_SERVICE_KEY;
  r = await call(rep()); ok(r.status === 500, 'no service key → 500'); process.env.SUPABASE_SERVICE_KEY = save;
}

console.log('4 · 30 days, then the archive (never purged)');
{ KV.clear(); fn._test.MEM.clear();
  NOW = Date.parse('2026-10-01T18:00:00Z');
  await call(rep({ items: [{ k: 'error', m: 'Old problem from October', f: 'index.html', l: 10, c: 1, s: 'desk', n: 4 }] }));
  NOW = Date.parse('2026-11-10T18:00:00Z');
  await call(rep({ items: [{ k: 'error', m: 'Ongoing problem', f: 'index.html', l: 20, c: 1, s: 'desk', n: 1 }] }));
  NOW = Date.parse('2026-12-16T18:00:00Z');
  await call(rep({ items: [{ k: 'error', m: 'Ongoing problem', f: 'index.html', l: 20, c: 1, s: 'desk', n: 1 }] }));
  const A = agg(); const msgs = Object.values(A.sigs).map(x => x.m);
  ok(msgs.indexOf('Old problem from October') < 0 && msgs.indexOf('Ongoing problem') > -1, 'a signature not seen for 30 days leaves the active row', msgs);
  const ar = (KV.get('gc_fieldwatch_archive_2026-10') || {}).value;
  ok(ar && Object.values(ar.sigs).some(x => x.m === 'Old problem from October' && x.n === 4), '…kept in gc_fieldwatch_archive_2026-10 with its count', ar);
  const og = Object.values(A.sigs).find(x => x.m === 'Ongoing problem');
  ok(!og.days['2026-11-10'] && og.days['2026-12-16'] && og.n === 2, 'days older than 30 leave the row; the total stays', og.days);
  const ar11 = (KV.get('gc_fieldwatch_archive_2026-11') || {}).value;
  ok(ar11 && Object.values(ar11.days).some(d => d['2026-11-10'] && d['2026-11-10'].n === 1), '…the old day is kept in the archive', ar11);
}

console.log('5 · status: new · fixed in <build> · came back');
{ KV.clear(); fn._test.MEM.clear();
  const B1 = '33.558-2026-12-10-r262', B2 = '33.558-2026-12-12-r263';
  NOW = Date.parse('2026-12-10T15:00:00Z');
  await call(rep({ b: B1, items: [{ k: 'error', m: 'Old build problem', f: 'index.html', l: 5, c: 1, s: 'desk', n: 1 }] }));
  NOW = Date.parse('2026-12-12T15:00:00Z');
  await call(rep({ b: B2, hello: 1, items: [{ k: 'save', m: 'POST supabase /rest/v1/gc_kv (gc_problem) → 500', s: 'desk', n: 1 }] }));
  let v = fn._test.viewOf(agg(), NOW);
  const fresh = v.sigs.find(x => x.kind === 'save'), old = v.sigs.find(x => x.message === 'Old build problem');
  ok(fresh.status === 'new', 'first seen on the newest build → "new"', fresh);
  ok(old.status === 'open', 'the old one: still open (less than 3 days since the newer build)', old);
  NOW = Date.parse('2026-12-15T16:00:00Z');
  v = fn._test.viewOf(agg(), NOW);
  ok(v.sigs.find(x => x.message === 'Old build problem').status === 'fixed' && v.sigs.find(x => x.message === 'Old build problem').fixedIn === 'r263', 'not seen for 3 days after r263 went live → "fixed in r263"', v.sigs.find(x => x.message === 'Old build problem'));
  await call(rep({ b: B2, items: [{ k: 'api', m: 'GET /.netlify/functions/other → 502', s: 'desk', n: 1 }] }));   /* any report writes the fixed mark down */
  ok(agg().sigs[Object.keys(agg().sigs).find(k => agg().sigs[k].m === 'Old build problem')].fixed.in === B2, 'the fixed mark is written down');
  NOW += 3600e3;
  await call(rep({ b: B2, items: [{ k: 'error', m: 'Old build problem', f: 'index.html', l: 5, c: 1, s: 'desk', n: 1 }] }));
  v = fn._test.viewOf(agg(), NOW); const back = v.sigs.find(x => x.message === 'Old build problem');
  ok(back.status === 'back' && back.cameBackAfter === 'r263', 'seen again → "came back" (after r263)', back);
}

console.log('6 · the digest (no sign-in) and the admin list');
{ fn._test.resetCache(); fn._test.DIG.clear();
  let r = await call('', { method: 'GET', q: { digest: '1' }, headers: { origin: 'https://evil.example' }, ip: '198.51.100.9' });
  ok(r.status === 200 && r.j.ok && Array.isArray(r.j.sigs) && r.j.sigs.length >= 2, 'GET ?digest=1 works without any token', r.status);
  ok(!r.headers['Access-Control-Allow-Origin'] && !Object.keys(r.headers).some(k => /access-control/i.test(k)), 'no CORS header (other sites\' pages cannot read it)', r.headers);
  ok(/noindex/.test(r.headers['X-Robots-Tag']) && /application\/json/.test(r.headers['Content-Type']) && /max-age=300/.test(r.headers['Cache-Control']), 'noindex, plain JSON, cached 5 minutes', r.headers);
  const dig = r.raw;
  ok(!/fdemo|pabc|pqq|"d:|"p:|10\.0\.0\.|203\.0\.113|Mozilla|\?/.test(dig), 'no device ids, IPs, user agents or query strings', dig.slice(0, 400));
  const one = r.j.sigs[0];
  ok(Object.keys(one).every(k => ['kind', 'message', 'file', 'app', 'screens', 'roles', 'devices', 'browsers', 'os', 'builds', 'count', 'people', 'first', 'last', 'status', 'fixedIn', 'cameBackAfter', 'slow'].indexOf(k) > -1), 'only the listed fields', Object.keys(one));
  ok(r.j.sigs.some(x => x.file === 'index.html:5') && r.j.sigs.every(x => x.message.length <= 160), 'file:line for our files; messages ≤ 160', r.j.sigs.map(x => x.file));
  /* cache: a new report does not change a cached digest within 5 minutes … */
  const before = dig; const keep = fn._test.D.fetch; let reads = 0; fn._test.D.fetch = (u, o) => { reads++; return keep(u, o); };
  r = await call('', { method: 'GET', q: { digest: '1' }, ip: '198.51.100.9' });
  ok(r.raw === before && reads === 0, 'within 5 minutes: the cached answer, no storage read', reads);
  fn._test.D.fetch = keep;
  /* 30 a hour per IP */
  let last = null; for (let i = 0; i < 30; i++) last = await call('', { method: 'GET', q: { digest: '1' }, ip: '198.51.100.9' });
  ok(last.status === 429, 'more than 30 a hour from one IP → 429', last.status);
  r = await call('', { method: 'GET', q: { digest: '1' }, ip: '198.51.100.10' }); ok(r.status === 200, 'another IP is not held back');
  /* the admin list */
  r = await call('', { method: 'GET', q: { op: 'list' } }); ok(r.status === 401, '?op=list signed out → 401');
  r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer pm-tok' } }); ok(r.status === 403, '?op=list as a PM → 403');
  r = await call('', { method: 'GET', q: { op: 'list' }, headers: { authorization: 'Bearer admin-tok' } });
  ok(r.status === 200 && r.j.sigs.length >= 2 && r.j.latest.crm === 'r263' && !/fdemo|pabc|"d:/.test(r.raw), '?op=list as an admin → the list (latest release, no device ids)', r.j.latest);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
