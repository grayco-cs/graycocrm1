// test_BIDES_fn.mjs <build-dir> — patch BIDES (owner 12/8: "When I do español shouldn't all wording be in español?"). Offline: the REAL
// subportal.js "translate" action and _lib/bides.js on qaa_world's in-memory Supabase, with a fake translator (no AI is called).
// Made-up people, companies and jobs; nothing leaves this computer, nobody is contacted.
//   A. the fixed lists (/bid-es.js): trades, plural / case, project types, dates 16/12/2026, unknown → ''
//   B. free text: translated once, cached per text + language (sp_rows "xlate"), a second ask is served from the cache (no AI call);
//      two pages asking at once → one AI call; a batch for a page in one call
//   C. never sent: internal notes, bid notes / prices, a text not in the sub's view, e-mail / phone / links / dollars (masked and put back),
//      a ReproConnect plan room's job and its plan-room words; a job the sub can't see; a sub not approved yet; staff Q&A not public
//   D. AI off / failing → the cached ones, the rest English (nothing), ok: true — never an error
//   E. a translation that loses a placeholder is thrown away (English stays)
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
const F = W.fns(BUILD);
const ES = require(path.join(BUILD, 'bid-es.js'));
const BX = require(path.join(BUILD, 'netlify/functions/_lib/bides.js'));
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
let ipN = 0;
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.7.' + (++ipN % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

/* the fake translator */
const AI = []; let AI_MODE = 'on';
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.host === 'api.anthropic.com') {
    const body = JSON.parse(init.body); AI.push(body);
    if (AI_MODE === 'off') return { ok: false, status: 529, json: async () => ({ type: 'error' }), text: async () => '' };
    if (AI_MODE === 'slow') await new Promise(r => setTimeout(r, 300));
    const txt = body.messages[0].content[0].text, items = JSON.parse(txt.slice(txt.indexOf('\n') + 1));
    const out = items.map(it => ({ i: it.i, t: AI_MODE === 'drop' ? 'ES sin marcas' : ('ES[' + it.text + ']') }));
    return { ok: true, status: 200, json: async () => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'translations', input: { items: out } }] }), text: async () => '' };
  }
  return base(url, init);
};
const aiText = () => AI.map(b => JSON.stringify(b)).join('\n');

/* the world (made up) */
const OWN = 'owner@grayco-cs.com', SUBE = 'sub@demoroof.test', PENDE = 'pending@demopaint.test';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('subs', []); W.H.cset('leads', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_own', email: OWN });
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUBE, name: 'Demo Sub', company: 'Demo Roofing LLC', trades: ['Roofing'], lang: 'es', emailVerifiedAt: ago(500) }, { user_id: 'u_sub', email: SUBE });
putRow('users', 'u_pend', { id: 'u_pend', role: 'sub', approved: false, email: PENDE, name: 'Demo Pending', company: 'Demo Paint LLC', trades: ['Paint'], lang: 'es', emailVerifiedAt: ago(5) }, { user_id: 'u_pend', email: PENDE });
const SCOPE = 'The scope of work includes framing, roofing and final clean.';
const NOTES = 'Call the office at 901-555-0199 or owner@grayco-cs.com with questions. Budget $250,000. Plans at https://example.test/plans';
putRow('jobs', 'j1', { id: 'j1', title: 'Demo Clinic Norte', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(8), grayCoRole: 'gc', tradesSought: 'Roofing, Fluid-applied membrane',
  scope: SCOPE, notes: NOTES + '\nBring your own lift.\nSite gate code is posted at the trailer.', internalNotes: 'SECRET-STAFF-NOTE do not share', createdAt: ago(30), postedAt: ago(30), postedBy: OWN,
  tradeScopes: [{ id: 'ts1', trade: 'Roofing', scope: 'Install new TPO roof over the clinic wing.' }], addenda: [{ num: 1, title: 'Addendum 1', text: 'Roof drains moved to the north side.', publishedAt: ago(20), files: [] }] }, { job_id: 'j1' });
putRow('jobs', 'j2', { id: 'j2', title: 'Demo Library Reroof', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(12), grayCoRole: 'sub', tradesSought: 'Roofing',
  scope: 'REPRO-SCOPE remove existing roof down to deck and install a new roof system.', createdAt: ago(60), postedAt: ago(60), postedBy: OWN,
  planRoom: { url: 'https://www.mrplanroom.com/projects/4821/details/demo', kind: 'repro', fields: { scope: 'remove existing roof down to deck and install a new roof system' } } }, { job_id: 'j2' });
putRow('jobs', 'j3', { id: 'j3', title: 'Demo Private Job', status: 'open', visibility: 'invite', draft: false, bidDueDate: DAY(9), tradesSought: 'Paint', scope: 'PRIVATE-SCOPE paint the hallway.', createdAt: ago(5) }, { job_id: 'j3' });
putRow('questions', 'q1', { id: 'q1', jobId: 'j1', userId: 'u_x', body: 'Is the roof insulation in the scope?', answer: 'Yes, tapered insulation is included.', answeredAt: ago(5), at: ago(8), visibility: 'public', num: 1 }, { job_id: 'j1', user_id: 'u_x' });
putRow('questions', 'q2', { id: 'q2', jobId: 'j1', userId: 'u_y', body: 'PRIVATE-Q what is your budget?', at: ago(8), visibility: 'private' }, { job_id: 'j1', user_id: 'u_y' });
putRow('bids', 'b1', { id: 'b1', jobId: 'j1', userId: 'u_sub', amount: 48250, notes: 'BIDNOTE-PRICE-48250 includes tear-off', status: 'submitted', submittedAt: ago(10) }, { job_id: 'j1', user_id: 'u_sub' });
const SUB = tokOf(SUBE), PEND = tokOf(PENDE), STAFF = tokOf(OWN);
const tr = (tok, items, lang = 'es') => call(tok, { action: 'translate', lang, items });

/* A. fixed lists */
ok('A1 trades: GrayCo\'s list in Spanish, any case / plural; free-typed → \'\'', ES.trade('Framing') === 'Armazón' && ES.trade('DRYWALL') === 'Tablaroca' && ES.trade('roofing') === 'Techos' && ES.trade('Lockers') === 'Casilleros' && ES.trade('cabinet') === 'Gabinetes' && ES.trade('Fluid-applied membrane') === '',
  [ES.trade('Framing'), ES.trade('DRYWALL'), ES.trade('roofing'), ES.trade('Lockers'), ES.trade('cabinet'), ES.trade('Fluid-applied membrane')]);
ok('A2 project types', ES.projectType('commercial') === 'Comercial' && ES.projectType('multifamily') === 'Multifamiliar' && ES.projectType('zzz') === '', [ES.projectType('commercial'), ES.projectType('multifamily')]);
ok('A3 dates: 16/12/2026 in Spanish, \'\' for a bad date', ES.date('2026-12-16', 'es') === '16/12/2026' && ES.date('nope', 'es') === '' && ES.date('', 'es') === '' && /2026/.test(ES.date('2026-12-16', 'en')), [ES.date('2026-12-16', 'es'), ES.date('2026-12-16', 'en')]);
ok('A4 mask / unmask: e-mail, phone, link, dollars out and back; a lost placeholder → null', (() => {
  const m = BX.mask(NOTES); return m.keep.length === 4 && !/901-555|owner@|\$250|example\.test/.test(m.m) && BX.unmask(m.m, m.keep) === NOTES && BX.unmask('sin marcas', m.keep) === null;
})(), BX.mask(NOTES));

/* B. translated once, cached */
const r1 = await tr(SUB, [{ jobId: 'j1', text: SCOPE }, { jobId: 'j1', text: 'Install new TPO roof over the clinic wing.' }, { jobId: 'j1', text: 'Roof drains moved to the north side.' }, { jobId: 'j1', text: 'Yes, tapered insulation is included.' }, { jobId: 'j1', text: 'Fluid-applied membrane' }]);
ok('B1 a page\'s texts: one AI call, all five in Spanish', r1.code === 200 && r1.j.ai === true && AI.length === 1 && Object.keys(r1.j.out).length === 5 && r1.j.out[SCOPE] === 'ES[' + SCOPE + ']', { r: r1.j, calls: AI.length });
const keyRows = rowsOf('xlate');
ok('B2 kept in sp_rows "xlate": one row per text + language, id es_<hash>', keyRows.length === 5 && keyRows.every(r => /^es_[0-9a-f]{40}$/.test(r.id) && r.data.lang === 'es' && r.data.t) && keyRows.some(r => r.id === BX.keyOf('es', SCOPE)), keyRows.map(r => r.id));
const r2 = await tr(SUB, [{ jobId: 'j1', text: SCOPE }, { jobId: 'j1', text: 'Roof drains moved to the north side.' }]);
ok('B3 asked again (another page load): from the cache, no AI call', AI.length === 1 && r2.j.out[SCOPE] === 'ES[' + SCOPE + ']', { calls: AI.length, r: r2.j });
const r2b = await tr(STAFF, [{ jobId: 'j1', text: SCOPE }]);
ok('B4 the same text for another person (staff): the same cached row, no AI call', AI.length === 1 && r2b.j.out[SCOPE] === 'ES[' + SCOPE + ']', { calls: AI.length, r: r2b.j });
AI_MODE = 'slow'; const n0 = AI.length;
const [p1, p2] = await Promise.all([tr(SUB, [{ jobId: 'j1', text: 'Is the roof insulation in the scope?' }]), tr(SUB, [{ jobId: 'j1', text: 'Is the roof insulation in the scope?' }])]);
AI_MODE = 'on';
ok('B5 two pages asking at the same time → one AI call, both get it', AI.length - n0 === 1 && p1.j.out['Is the roof insulation in the scope?'] && p2.j.out['Is the roof insulation in the scope?'], { calls: AI.length - n0, p1: p1.j, p2: p2.j });
const r3 = await tr(SUB, [{ jobId: 'j1', text: 'Bring your own lift.\nSite gate code is posted at the trailer.' }]);
ok('B6 notes shown with some lines left out: still part of the sub\'s view → translated', Object.keys(r3.j.out).length === 1, r3.j);
ok('B7 English asks nothing', (await tr(SUB, [{ jobId: 'j1', text: SCOPE }], 'en')).j.ai === false);

/* C. never sent */
const n1 = AI.length;
const r4 = await tr(SUB, [{ jobId: 'j1', text: 'SECRET-STAFF-NOTE do not share' }, { jobId: 'j1', text: 'BIDNOTE-PRICE-48250 includes tear-off' }, { jobId: 'j1', text: 'Anything I make up for the translator' },
  { jobId: 'j1', text: 'PRIVATE-Q what is your budget?' }, { jobId: 'j2', text: 'REPRO-SCOPE remove existing roof down to deck and install a new roof system.' }, { jobId: 'j2', text: 'Roofing' }, { jobId: 'j3', text: 'PRIVATE-SCOPE paint the hallway.' }]);
ok('C1 internal notes, bid notes / price, made-up text, a private question, the ReproConnect job, a job the sub can\'t see → nothing sent, English', AI.length === n1 && Object.keys(r4.j.out).length === 0 && r4.code === 200, { calls: AI.length - n1, r: r4.j });
const r5 = await tr(SUB, [{ jobId: 'j1', text: NOTES + '\nBring your own lift.\nSite gate code is posted at the trailer.' }]);
const notesOut = Object.values(r5.j.out)[0] || '';
ok('C2 e-mail / phone / dollars / links never sent — and put back in the Spanish', !/901-555|owner@grayco|\$250|example\.test/.test(aiText()) && /901-555-0199/.test(notesOut) && /owner@grayco-cs\.com/.test(notesOut) && /\$250,000/.test(notesOut) && /https:\/\/example\.test\/plans/.test(notesOut), { notesOut });
ok('C3 the AI never saw: internal notes, bid notes, prices, the plan room\'s words, a private job / question', !/SECRET-STAFF|BIDNOTE|48250|48,250|REPRO|mrplanroom|PRIVATE-|remove existing roof/.test(aiText()));
/* PORTALOPEN (owner 12/14: "Make sure everyone can get on the portal tonight") + ALLPUBLIC (12/22): a sub waiting for approval sees the public jobs
   and may bid → the Spanish of that same text, nothing more. A turned-off / revoked account still gets nothing. */
const n2 = AI.length; const r6 = await tr(PEND, [{ jobId: 'j1', text: 'Install new TPO roof over the clinic wing.' }, { jobId: 'j1', text: 'Some new words' }, { jobId: 'j1', text: 'SECRET-STAFF-NOTE do not share' }, { jobId: 'j3', text: 'PRIVATE-SCOPE paint the hallway.' }]);
ok('C4 a sub not approved yet: the public job\'s own text only (from the cache, no AI call) — never made-up words, a staff note or a private job', AI.length === n2 && r6.code === 200 && Object.keys(r6.j.out || {}).join('|') === 'Install new TPO roof over the clinic wing.', r6);
putRow('users', 'u_pend', { id: 'u_pend', role: 'sub', approved: false, bidsRevoked: true, email: PENDE, name: 'Demo Pending', company: 'Demo Paint LLC', trades: ['Paint'], lang: 'es', emailVerifiedAt: ago(5) }, { user_id: 'u_pend', email: PENDE });
const r6b = await tr(PEND, [{ jobId: 'j1', text: 'Install new TPO roof over the clinic wing.' }]);
ok('C4b a sub whose bidding was revoked: nothing (not even the cache), no AI call', AI.length === n2 && Object.keys((r6b.j && r6b.j.out) || {}).length === 0, r6b);
const n3 = AI.length; const r7 = await tr(STAFF, [{ jobId: 'j1', text: 'SECRET-STAFF-NOTE do not share' }, { jobId: 'j1', text: 'PRIVATE-Q what is your budget?' }]);
ok('C5 staff in Spanish: only what a sub sees (not the internal notes, not a private question)', AI.length === n3 && Object.keys(r7.j.out).length === 0, r7.j);
ok('C6 the ReproConnect check (kind, host, the ai-input=no note)', BX.reproJob({ planRoom: { kind: 'repro' } }) && BX.reproJob({ sourceLink: 'https://www.mrplanroom.com/x' }) && BX.reproJob({ planRoom: { aiNote: 'robots.txt ai-input=no' } }) && !BX.reproJob({ planRoom: { url: 'https://app.isqft.com/x' } }));

/* D. AI off / failing */
AI_MODE = 'off';
const r8 = await tr(SUB, [{ jobId: 'j1', text: SCOPE }, { jobId: 'j1', text: 'Bring your own lift.' }]);
ok('D1 the translator failing: the cached one in Spanish, the new one English (absent), ok: true, 200', r8.code === 200 && r8.j.ok === true && r8.j.out[SCOPE] && !r8.j.out['Bring your own lift.'], r8);
ok('D2 nothing cached for a failure', !rowsOf('xlate').some(r => r.id === BX.keyOf('es', 'Bring your own lift.')));
const KEY = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY; const n4 = AI.length;
const r9 = await tr(SUB, [{ jobId: 'j1', text: SCOPE }, { jobId: 'j1', text: 'Bring your own lift.' }]);
process.env.ANTHROPIC_API_KEY = KEY;
ok('D3 no AI key at all: cached ones only, no call, no error', AI.length === n4 && r9.code === 200 && r9.j.out[SCOPE] && !r9.j.out['Bring your own lift.'], r9);

/* E. a translation that loses a placeholder */
AI_MODE = 'drop';
const NOTE2 = 'Call the office at 901-555-0199 or owner@grayco-cs.com with questions. Budget $250,000. Plans at https://example.test/plans\nBring your own lift.';
const r10 = await tr(SUB, [{ jobId: 'j1', text: NOTE2 }]);
ok('E1 the e-mail / phone dropped by the translator → thrown away, English stays, not cached', !r10.j.out[NOTE2] && !rowsOf('xlate').some(r => r.id === BX.keyOf('es', NOTE2)), r10.j);
AI_MODE = 'on';

const pass = R.filter(Boolean).length; console.log(pass + '/' + R.length + ' passed'); process.exit(pass === R.length ? 0 : 1);
