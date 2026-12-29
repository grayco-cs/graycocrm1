// test_MKTPLAN_fn.mjs [worktree] — patch MKTPLAN (owner 12/17): the monthly content plan, the marketing photo pool, Facebook posting of
// approved days, day-of-week ad budget suggestions, the Marketing Manager's view, marketing To-Do routing. Made-up jobs, photos, people
// and leads only. Supabase (gc_kv), the Facebook Graph API and Google Ads are mocked — nothing real is called.
//   1. pool: only great finished photos (⭐ or the AI quality read); commercial / GC jobs and opted-out jobs excluded; before photos only paired
//   2. draft: every day of the month × 2–3 options; truthful captions (no price, review, name, address); a before photo never alone
//   3. routing: the plan To-Do reaches the Marketing Manager first, the admins on day 4 (not before)
//   4. review: pick / edit (a price refused) / swap (a lone before or a commercial photo refused) / delete / restore / add (future job → his 📷 To-Do)
//   5. approve: the Marketing Manager cannot; an admin can; nothing posts unapproved; an approved day posts once (photo sets as one post);
//      a change after approval withdraws the post until approved again; a failed post rings the admins' 🔔 once
//   6. ads: "Raise Tue/Wed …, lower Sun …" from lead data; never applied without ✅ (MM refused); not connected → numbers by hand;
//      connected → only after ✅ the morning run sets the day's budget
//   7. the marketing view: every job (active, finished, closed, lost), before photos too, Google LSA leads — no money, no names / phones
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', META_PAGE_ID: '111', META_PAGE_TOKEN: 'pt-test' });
['AYRSHARE_API_KEY', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GOOGLE_ADS_DEVELOPER_TOKEN', 'GBP_ACCOUNT_ID'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } }

/* ── fixtures ── */
const projects = [
  { id: 'J1', name: 'Pat Example roof', client: 'Pat Example', address: '123 Oak St, Bartlett, TN 38135', type: 'Roof replacement', jobType: 'Residential', status: 'Completed', completedAt: '2026-11-02', contract: 18500, pct: 100 },
  { id: 'J2', name: 'Acme warehouse', client: 'Acme Holdings LLC', address: '900 Dock Rd, Memphis, TN 38118', type: 'Commercial roof', gcJob: true, status: 'Completed', contract: 240000 },
  { id: 'J3', name: 'Lee kitchen', client: 'Jordan Lee', address: '45 Elm Cv, Cordova, TN 38016', type: 'Kitchen remodel', status: 'Closed', contract: 42000 },
  { id: 'J4', name: 'Kim roof', client: 'Sam Kim', address: '77 Pine Ln, Germantown, TN 38138', type: 'Roof replacement', status: 'Active', contract: 15000, pct: 60 },
  { id: 'J5', name: 'Church roof', client: 'Grace Church', address: '1 Church St, Collierville, TN 38017', type: 'Commercial roof', isCommercial: true, status: 'Completed', contract: 99000 },
  { id: 'J6', name: 'Diaz bath', client: 'Ana Diaz', address: '8 Maple Dr, Arlington, TN 38002', type: 'Bath remodel', status: 'Lost', contract: 0 }
];
const ph = (id, jobId, tag, at) => ({ id, jobId, tag, ref: 'sb:crm-files/' + id + '.jpg', thumbRef: 'sb:crm-files/' + id + '_t.jpg', at: at || '2026-11-01T15:00:00Z' });
const gc_photos = [ph('a1', 'J1', 'After'), ph('a2', 'J1', 'After'), ph('a3', 'J1', 'After'), ph('a4', 'J1', 'After'), ph('b1', 'J1', 'Before', '2026-10-01T15:00:00Z'), ph('d1', 'J1', 'Damage'),
  ph('c1', 'J2', 'After'), ph('o1', 'J3', 'After'), ph('g1', 'J4', 'After'), ph('g2', 'J4', ''), ph('g3', 'J4', 'During'), ph('e1', 'J5', 'After'), ph('b6', 'J6', 'Before')];
const good = { view: 'exterior', sharp: true, lit: true, faces: false, plates: false, showcase: 0.9 };
const tags = { a1: { stage: 'final', materials: ['architectural shingles'], mk: good }, a2: { stage: 'final' }, a3: {}, a4: { stage: 'final', mk: Object.assign({}, good, { faces: true }) },
  b1: { stage: 'before' }, d1: { stage: 'before', damage: ['hail'] }, c1: { stage: 'final', mk: good }, o1: { stage: 'final', mk: good }, g1: { stage: 'final', mk: good }, g2: { stage: 'final', mk: Object.assign({}, good, { showcase: 0.8 }) },
  g3: { stage: 'install' }, e1: { stage: 'final', mk: good }, b6: { stage: 'before' } };
const KV = {
  gc_mkt_v1: { media: { ph_a3: { id: 'ph_a3', best: true, jobId: 'J1' }, ph_g3: { id: 'ph_g3', best: true, jobId: 'J4' }, ph_c1: { id: 'ph_c1', best: true, jobId: 'J2' }, ph_o1: { id: 'ph_o1', best: true, jobId: 'J3' } }, perms: { job_J3: { id: 'job_J3', marketing: false } }, posts: {} },
  projects, gc_photos, gc_photo_ai: { map: tags }, gc_automation_pause: { on: false }, gc_approval_queue: [], users: [], gc_deleted_projects: []
};
const PUB = [], MUT = [];
global.fetch = async (u, o = {}) => {
  u = String(u); const J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '';
    if ((o.method || 'GET') === 'GET') {
      if (/^in\./.test(kp)) { const ks = kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')); return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k], updated_at: '2026-12-01T00:00:00Z' }))); }
      const k = kp.replace(/^eq\./, ''); return J(KV[k] !== undefined ? [{ key: k, value: KV[k], updated_at: '2026-12-01T00:00:00Z' }] : []);
    }
    const b = JSON.parse(o.body); KV[b.key] = b.value; return J(null, 201);
  }
  if (/sb\.test\/storage\/v1\/object\/sign/.test(u)) return J({ signedURL: '/object/sign/crm-files/x.jpg?token=t' });
  if (/graph\.facebook\.com/.test(u)) { PUB.push({ u, b: String(o.body || '') }); return J(/\/photos/.test(u) ? { id: 'fbph' + PUB.length, post_id: 'fbpost' + PUB.length } : { id: 'fbfeed' + PUB.length }); }
  if (/googleads/.test(u)) { MUT.push({ u, b: String(o.body || '') }); return J({ results: [] }); }
  return J([], 200);
};
const P = require(path.join(SRC, '_lib', 'mktplan.js')), M = require(path.join(SRC, '_lib', 'mkt.js'));
const PD = P._D;
let NOW = Date.parse('2026-12-01T16:00:00Z');   /* Tue Dec 1, 10 AM Central */
PD.now = () => NOW;
PD.kvGet = async k => KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k]));
PD.kvCas = async (k, f) => { const cur = KV[k] === undefined ? null : JSON.parse(JSON.stringify(KV[k])); const r = f(cur); if (r !== undefined) KV[k] = r; return { ok: true }; };
const BELLS = []; PD.bell = async (to, o) => { BELLS.push({ to: [].concat(to), o }); return { added: [].concat(to) }; };
const people = { users: [{ name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }, { name: 'Ben Owner', email: 'owner2@grayco-cs.com', role: 'Admin' }, { name: 'Max Marketer', email: 'mm@grayco-cs.com', role: 'Staff' }],
  staff: [{ email: 'owner1@grayco-cs.com', role: 'admin', active: true }, { email: 'owner2@grayco-cs.com', role: 'admin', active: true }, { email: 'mm@grayco-cs.com', role: 'staff', active: false, profile: 'marketing', mkt_active: true }] };
PD.people = async () => people;
let TODOS = []; PD.todos = async f => { const r = f(TODOS.slice()); if (r) TODOS = r.list; return { ok: true }; }; PD.todoList = async () => TODOS;
PD.isOn = async () => true; PD.isPaused = async () => false; PD.social = () => ({ facebook: true });
PD.signMany = async refs => { const o = {}; refs.forEach(r => { o[r] = 'https://files.test/' + r.split('/').pop(); }); return o; };
PD.ai = () => ({ ready: () => false });
const MMW = { by: 'Max Marketer', email: 'mm@grayco-cs.com', role: 'marketing' }, ADM = { by: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'admin' };

/* ── 1. the pool ── */
console.log('pool');
const L = await P.loadPool(), pool = L.pool, ids = a => a.map(x => x.photoId).sort().join(',');
ok(ids(pool.eligible) === 'a1,a3,c1,e1,g1,g2,o1', 'eligible = great finished photos (AI read) + ⭐ finished ones, of every job (owner 12/28: no customer OK needed)', ids(pool.eligible));
ok([0, 1, 2].every(i => P.jobPhotoOk(KV.gc_mkt_v1, projects[i]).ok) && !P.jobPhotoOk(KV.gc_mkt_v1, projects[1]).asked && P.jobPhotoOk(KV.gc_mkt_v1, projects[2]).asked, 'house and GC jobs are OK; the opted-out one is marked "asked us not to"');
ok(pool.eligible.some(x => x.photoId === 'c1' && !x.asked) && pool.eligible.some(x => x.photoId === 'o1' && x.asked), 'a ⭐ photo of a GC job and of the opted-out job can be picked by a person; the second is marked');
ok(!pool.eligible.some(x => /^(a2|a4|d1|g3|b1)$/.test(x.photoId)), 'no quality read, a face, damage, a ⭐ progress photo or a before photo → not eligible');
ok(pool.candidates.some(x => x.photoId === 'a2') && pool.before.map(x => x.photoId).sort().join() === 'b1,b6', 'finished-without-read photos are candidates for ⭐; before photos kept apart');
/* J5 is commercial (isCommercial) — off unless turned on */
ok(P.jobPhotoOk({}, projects[4]).ok && !P.jobPhotoOk({}, projects[4]).asked, 'commercial job: OK like any other');
KV.gc_mkt_v1.perms.job_J5 = { id: 'job_J5', marketing: false };
const L2 = await P.loadPool();
ok(L2.pool.eligible.some(x => x.photoId === 'e1' && x.asked), 'recorded "asked us not to" → still there for a person, marked');
delete KV.gc_mkt_v1.perms.job_J5;
const L3 = await P.loadPool();
ok(L3.pool.eligible.some(x => x.photoId === 'e1' && !x.asked), 'commercial job with nothing recorded → in the list');

/* ── 2. drafting ── */
console.log('draft');
const plan = P.draftMonth('2027-01', L3.pool, { projects, tags });
const days = Object.keys(plan.days);
ok(days.length === 31 && days.every(d => plan.days[d].options.length >= 2 && plan.days[d].options.length <= 3), '31 days × 2–3 options', days.map(d => plan.days[d].options.length).join(''));
const allOpts = days.flatMap(d => plan.days[d].options);
ok(allOpts.every(o => P.photosAllowed(o.photos, L3.pool).ok), 'every option uses only allowed photos');
ok(allOpts.every(o => !o.photos.some(p => /^(o1|a2|a4|b6)$/.test(p.photoId))), 'no opted-out, unchecked or unpaired-before photo in any option the CRM made');
const ba = allOpts.filter(o => o.photos.some(p => p.before));
ok(ba.length > 0 && ba.every(o => o.kind === 'beforeafter' && o.photos.some(p => !p.before && p.jobId === o.photos.find(q => q.before).jobId)), 'a before photo appears only in a before / after option with a finished photo of the same job', ba.length);
ok(allOpts.every(o => P.truthProblems(P.postText(o), { addresses: projects.map(p => p.address), names: projects.map(p => p.client) }).length === 0), 'every drafted caption passes the truth + name / address check',
  allOpts.map(o => P.truthProblems(P.postText(o), { addresses: projects.map(p => p.address), names: projects.map(p => p.client) })).find(x => x.length));
ok(allOpts.some(o => /Bartlett/.test(o.caption)) && !allOpts.some(o => /Oak St|123|Pat|Example/.test(P.postText(o))), 'captions name the city, never the customer or the street');
ok(allOpts.some(o => o.kind === 'set' && o.photos.length >= 2) && allOpts.some(o => o.kind === 'tip'), 'photo sets and home tips are among the options');
ok(P.truthProblems('Roof replaced — $500 off this week!').length && P.truthProblems('Rated 5 stars by our customers').length && P.truthProblems('Licensed and insured since 2009').length && P.truthProblems('Call (901) 555-0100').length, 'truth check catches prices, reviews, unchecked claims, phone numbers');
ok(P.truthProblems('Finished roof for Pat Example', { names: ['Pat Example'] }).length && P.truthProblems('New roof at 123 Oak St', { addresses: ['123 Oak St, Bartlett, TN'] }).length, 'truth check catches a customer name and a street address');

/* ── 3. drafting + routing ── */
console.log('routing');
const dr = await P.draftNext({});
ok(dr.month === '2027-01' && dr.days === 31 && dr.options >= 62, 'the 1st: next month drafted (31 days)', dr);
ok(TODOS.length === 1 && TODOS[0].assignees[0] === 'mm@grayco-cs.com' && /Next month's posts — review/.test(TODOS[0].label), 'the review To-Do goes to the Marketing Manager first (not the admins)', TODOS.map(t => t.assignees));
const again = await P.draftNext({}); ok(again.already && TODOS.length === 1, 'drafted once (a second run does nothing)');
NOW += 2 * 864e5; let sw = await P.sweepTasks({});
ok(!sw.escalated.length && TODOS.length === 1, 'day 3: still only the Marketing Manager');
NOW += 1 * 864e5 + 3600e3; sw = await P.sweepTasks({});
ok(sw.escalated.length === 1 && TODOS.filter(t => /_adm_/.test(t.id)).map(t => t.assignees[0]).sort().join() === 'owner1@grayco-cs.com,owner2@grayco-cs.com', 'day 4 without action: the admins get it too', TODOS.map(t => t.id));
sw = await P.sweepTasks({}); ok(!sw.escalated.length, 'escalated once');
/* a task he finishes in time never reaches the admins */
await P.addTask({ id: 'mkttask_x', label: '📣 Film the Germantown roof', note: '' });
TODOS.find(t => t.id.indexOf('mkttask_x_') === 0).done = true; NOW += 4 * 864e5; sw = await P.sweepTasks({});
ok(!sw.escalated.includes('mkttask_x') && !TODOS.some(t => /mkttask_x_adm/.test(t.id)), 'a marketing To-Do he did in time never goes to the admins');
/* no Marketing Manager → admins at once */
const savedStaff = people.staff; people.staff = savedStaff.filter(r => r.profile !== 'marketing');
const r0 = await P.addTask({ id: 'mkttask_y', label: '📣 Test', note: '' }); ok(r0.to === 'admins' && r0.n === 2, 'no active Marketing Manager → the admins at once');
people.staff = savedStaff;

/* ── 4. review actions ── */
console.log('review');
NOW = Date.parse('2026-12-02T16:00:00Z');
const M1 = '2027-01', d5 = '2027-01-05', d6 = '2027-01-06';
let st = (await P.store()).months[M1];
const o5 = st.days[d5].options[0];
let r = await P.act('pick', { month: M1, date: d5, optionId: o5.id }, MMW);
ok(r.ok && (await P.store()).months[M1].days[d5].pick === o5.id, 'Marketing Manager picks an option');
r = await P.act('edit', { month: M1, date: d5, optionId: o5.id, caption: 'New roof — only $99 down this month!' }, MMW);
ok(!r.ok && /price or an offer/.test(r.error), 'an edit with a price is refused', r);
r = await P.act('edit', { month: M1, date: d5, optionId: o5.id, caption: 'Fresh roof finished in Bartlett. Our crew took care of every detail.', hashtags: '#GrayCo Roofing', cta: 'Send us a message.' }, MMW);
st = (await P.store()).months[M1];
ok(r.ok && /Fresh roof/.test(st.days[d5].options[0].caption) && st.days[d5].options[0].hashtags.join(' ') === '#GrayCo #Roofing' && st.days[d5].options[0].src === 'edited', 'edit saved (caption, hashtags normalised)');
const opB = st.days[d6].options[1];
r = await P.act('swap', { month: M1, date: d6, optionId: opB.id, photoIds: ['ph_b1'] }, MMW); ok(!r.ok && /before photo/.test(r.error), 'swap to a lone before photo refused', r);
r = await P.act('swap', { month: M1, date: d6, optionId: opB.id, photoIds: ['ph_c1'] }, MMW); ok(r.ok, 'swap to a commercial job photo: fine (owner 12/28)');
r = await P.act('swap', { month: M1, date: d6, optionId: opB.id, photoIds: ['ph_b1', 'ph_a1'] }, MMW);
st = (await P.store()).months[M1];
ok(r.ok && st.days[d6].options[1].kind === 'beforeafter' && st.days[d6].options[1].photos.map(p => p.photoId).join() === 'b1,a1', 'swap to before + finished of the same job → a before / after option');
r = await P.act('swap', { month: M1, date: d6, optionId: opB.id, photoIds: ['ph_b1', 'ph_g1'] }, MMW); ok(!r.ok, 'a before photo with a finished photo of ANOTHER job is refused');
await P.act('pick', { month: M1, date: d6, optionId: opB.id }, MMW);
r = await P.act('delete', { month: M1, date: '2027-01-07' }, MMW); ok(r.ok && (await P.store()).months[M1].days['2027-01-07'].deleted, 'delete a day');
r = await P.act('restore', { month: M1, date: '2027-01-07' }, MMW); ok(r.ok && !(await P.store()).months[M1].days['2027-01-07'].deleted, 'restore a day');
const nOpt = (await P.store()).months[M1].days['2027-01-08'].options.length;
r = await P.act('del_option', { month: M1, date: '2027-01-08', optionId: (await P.store()).months[M1].days['2027-01-08'].options[0].id }, MMW);
ok(r.ok && (await P.store()).months[M1].days['2027-01-08'].options.length === nOpt - 1, 'delete one option');
const t0 = TODOS.length;
r = await P.act('add', { month: M1, date: '2027-01-09', caption: 'Coming soon: a new roof going up in Germantown. Follow along!', hashtags: '#GrayCo', future: true, jobLabel: 'Germantown roof' }, MMW);
st = (await P.store()).months[M1];
ok(r.ok && r.future && st.days['2027-01-09'].pick === r.id && st.days['2027-01-09'].options.find(o => o.id === r.id).needsPhoto, 'add your own post "for a future job" (picked, needs a photo)');
ok(TODOS.length === t0 + 1 && TODOS[TODOS.length - 1].assignees[0] === 'mm@grayco-cs.com' && /Get photos at Germantown roof/.test(TODOS[TODOS.length - 1].label), 'the future-job placeholder gives the Marketing Manager a 📷 To-Do');
r = await P.act('add', { month: M1, date: '2027-01-10', caption: 'Thanks for the 5-star review!', hashtags: '' }, MMW); ok(!r.ok, 'an added post with a review claim is refused');

/* ── 5. approve + post ── */
console.log('approve');
r = await P.act('approve', { month: M1 }, { by: 'Pat', email: 'pm@grayco-cs.com', role: 'staff' }); ok(!r.ok && r.status === 403, 'anybody else cannot approve the month (admins and the Marketing Manager: test_MKTEITHER_fn)');
ok(!Object.keys(KV.gc_mkt_v1.posts || {}).length, 'nothing is in the posting queue before an admin approves');
await M.runDue({ budgetMs: 4000 }); ok(PUB.length === 0, 'the posting run publishes nothing unapproved');
const tb = TODOS.length, bb = BELLS.length;
r = await P.act('send', { month: M1 }, MMW);
ok(r.ok && r.picked === 3 && TODOS.length === tb + 2 && TODOS.slice(-2).every(t => /Approve next month's posts/.test(t.label)) && BELLS.length === bb + 1, 'Send to admins → each admin gets a ✅ To-Do + 🔔', r);
r = await P.act('approve', { month: M1 }, ADM);
ok(r.ok && r.approved === 2 && r.skipped.length === 1 && /placeholder/.test(r.skipped[0].why), 'admin approves: 2 posts made, the photo-less future placeholder skipped', r);
const p5 = KV.gc_mkt_v1.posts.mp_20270105, p6 = KV.gc_mkt_v1.posts.mp_20270106;
ok(p5 && p5.status === 'approved' && p5.networks.join() === 'facebook' && p5.approvedBy === 'Ann Owner' && /Fresh roof/.test(p5.caption) && /#Roofing/.test(p5.caption), 'approved day → an approved Facebook post with the caption, CTA and hashtags');
ok(p5.scheduleAt === '2027-01-05T17:00:00.000Z' || /T1[5-9]:/.test(p5.scheduleAt), 'scheduled at the day\'s time (Central)', p5.scheduleAt);
ok(p6 && p6.photoRefs.length === 2 && p6.jobAddresses[0] === '123 Oak St, Bartlett, TN 38135' && p6.names[0] === 'Pat Example', 'photo set kept + the address / name guard data from the server');
M._setNow(() => Date.parse('2027-01-04T12:00:00Z')); await M.runDue({ budgetMs: 4000 }); ok(PUB.length === 0, 'before its day nothing posts');
M._setNow(() => Date.parse('2027-01-06T23:00:00Z')); await M.runDue({ budgetMs: 8000 });
const posted5 = KV.gc_mkt_v1.posts.mp_20270105, posted6 = KV.gc_mkt_v1.posts.mp_20270106;
ok(posted5.status === 'posted' && posted6.status === 'posted', 'on their day both posted', [posted5.status, posted6.status, posted5.lastError, posted6.lastError]);
const feed = PUB.filter(x => /\/feed/.test(x.u));
ok(feed.length === 1 && /attached_media%5B1%5D/.test(feed[0].b) && PUB.filter(x => /published=false/.test(x.b)).length === 2, 'the photo set went out as ONE Facebook post with 2 photos', PUB.map(x => x.u));
const n1 = PUB.length; await M.runDue({ budgetMs: 4000 }); ok(PUB.length === n1, 'a posted day is never posted again');
r = await P.act('approve', { month: M1 }, ADM); ok(r.ok && r.approved === 0 && PUB.length === n1, 'approving again makes no second post');
r = await P.act('edit', { month: M1, date: d5, optionId: o5.id, caption: 'Changed after posting' }, ADM); ok(!r.ok && /already posted/.test(r.error), 'a posted day cannot change');
/* a change after approval withdraws the post */
await P.act('pick', { month: M1, date: '2027-01-12', optionId: (await P.store()).months[M1].days['2027-01-12'].options[0].id }, MMW);
NOW = Date.parse('2027-01-02T16:00:00Z'); r = await P.act('approve', { month: M1 }, ADM); ok(r.ok && r.approved === 1 && KV.gc_mkt_v1.posts.mp_20270112.status === 'approved', 'Jan 12 approved');
const o12 = (await P.store()).months[M1].days['2027-01-12'].options[0];
await P.act('edit', { month: M1, date: '2027-01-12', optionId: o12.id, caption: 'A finished roof in Germantown. Nice work, team.' }, MMW);
ok(KV.gc_mkt_v1.posts.mp_20270112.status === 'draft' && KV.gc_mkt_v1.posts.mp_20270112.withdrawn && (await P.store()).months[M1].days['2027-01-12'].changedAfter, 'changed after approval → the post is withdrawn (needs ✅ again)');
M._setNow(() => Date.parse('2027-01-12T23:00:00Z')); const n2 = PUB.length; await M.runDue({ budgetMs: 4000 }); ok(PUB.length === n2, 'a withdrawn post does not go out');
r = await P.act('approve', { month: M1 }, ADM); ok(r.ok && r.approved === 1 && KV.gc_mkt_v1.posts.mp_20270112.status === 'approved' && /Nice work/.test(KV.gc_mkt_v1.posts.mp_20270112.caption), 'approved again → back in the queue with the new caption');
/* failed post → the admins' bell once */
KV.gc_mkt_v1.posts.mp_20270112.status = 'failed'; KV.gc_mkt_v1.posts.mp_20270112.lastError = 'Facebook: token expired'; KV.gc_mkt_v1.posts.mp_20270112.claimAt = '2027-01-12T17:00:00Z';
const b0 = BELLS.length; await P.bellFailures(); await P.bellFailures();
ok(BELLS.length === b0 + 1 && BELLS[b0].to.sort().join() === 'owner1@grayco-cs.com,owner2@grayco-cs.com' && /did not go out/.test(BELLS[b0].o.title), 'a failed post rings the admins\' bell once', BELLS.slice(b0));
const csv = P.exportCsv((await P.store()).months[M1]); ok(/^date,/.test(csv) && /2027-01-05/.test(csv) && /posted/.test(csv), 'CSV export of the month');

/* ── 6. ad budget by weekday ── */
console.log('ads');
const rows = []; let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
for (let d = 0; d < 170; d++) { const date = new Date(Date.UTC(2026, 5, 20) + d * 864e5).toISOString().slice(0, 10), dow = new Date(date + 'T12:00:00Z').getUTCDay();
  const n = dow === 2 || dow === 3 ? 2 : dow === 0 ? 1 : 1; for (let i = 0; i < n; i++) rows.push({ ch: 'Google LSA', date, dow, won: dow === 2 || dow === 3 ? rnd() < 0.55 : dow === 0 ? false : rnd() < 0.45, type: 'roof' }); }
const ad = P.adDays(rows, { channel: 'Google LSA', base: 25, spend: 4000, now: '2026-12-07', weeklyCap: 300 });
const sg = ad.list[0];
ok(sg && /^Raise LSA Tue\/Wed to \$28\.75, lower Sun to \$21\.25/.test(sg.text) && /won Google LSA jobs/.test(sg.reason), 'suggestion: "Raise LSA Tue/Wed to $28.75, lower Sun to $21.25 — reason"', sg && sg.text);
ok(P.adDays(rows.slice(0, 10), { channel: 'Google LSA', base: 25 }).list.length === 0, 'too little data → no suggestion (with the reason)');
const tight = P.adDays(rows, { channel: 'Google LSA', base: 25, now: '2026-12-07', weeklyCap: 176 }).list[0];
ok(tight && tight.weekly.to <= 176.01, 'raises trimmed to stay under the weekly cap', tight && tight.weekly);
/* the weekly run with a fake trends module */
let GOK = false; const GCUR = { campaign: { id: '1', name: 'GrayCo LSA' }, budget: { resource: 'customers/9/campaignBudgets/5', micros: 25000000 }, schedule: [] };
PD.T = () => ({ loadInput: async () => ({ I: {} }), build: () => ({ rows, sources: [{ source: 'Google LSA', spend: 4000 }, { source: 'Google Ads', spend: null }] }), store: async () => ({}), settingsOf: () => ({ weeklyCap: 300, maxPct: 20, stepPct: 15 }),
  gads: async () => GOK ? { ok: true, cid: '9', at: 'tok', G: { base: () => 'https://googleads.test/v20', headers: () => ({}) } } : { ok: false, why: 'not signed in' }, readLsa: async () => JSON.parse(JSON.stringify(GCUR)) });
NOW = Date.parse('2026-12-07T16:00:00Z');
const wk = await P.adWeekly({});
const v6 = await P.store(), cards = Object.keys(v6.ads.sugs).map(k => v6.ads.sugs[k]), card = cards.find(c => c.status === 'waiting');
ok(card && card.channel === 'Google LSA' && !card.connected && MUT.length === 0, 'Monday: a waiting card, nothing changed in Google', wk);
ok(BELLS.some(b => /Ad budget by day/.test(b.o.title)), 'the admins get a 🔔 for the new card');
r = await P.adDecide('apply', card.id, MMW); ok(!r.ok && r.status === 403 && MUT.length === 0, 'the Marketing Manager cannot apply a budget');
await P.adMorning(); ok(MUT.length === 0, 'without ✅ the morning run never touches the budget');
r = await P.adDecide('apply', card.id, ADM); ok(r.ok && r.manual && r.steps.some(x => /Tue \$\d+\.\d\d/.test(x) && /Sun \$\d+\.\d\d/.test(x)) && MUT.length === 0, 'not connected: ✅ Apply records it and gives the numbers to set by hand', r);
/* connected */
GOK = true; KV.gc_mkt_plan.ads.lastWeek = ''; NOW = Date.parse('2026-12-14T16:00:00Z');
await P.adWeekly({});
const card2 = Object.values(KV.gc_mkt_plan.ads.sugs).find(c => c.week === '2026-12-14' && c.status === 'waiting');
ok(card2 && card2.connected && card2.base === 25, 'connected: the card uses Google\'s budget');
await P.adMorning(); ok(MUT.length === 0, 'connected but not approved → no change');
r = await P.adDecide('apply', card2.id, ADM); ok(r.ok && r.scheduled && MUT.length === 0, '✅ Apply schedules day-by-day budgets (nothing changed yet)');
NOW = Date.parse('2026-12-15T13:00:00Z');   /* Tue 7 AM Central */
const am = await P.adMorning(); ok(MUT.length === 1 && /amountMicros":"28750000/.test(MUT[0].b) && am.set === 28750000, 'Tuesday morning: the budget set to $28.75 through Google Ads', MUT);
await P.adMorning(); ok(MUT.length === 1, 'once a day');
r = await P.adDecide('stop', card2.id, ADM); ok(r.ok && MUT.length === 1 && KV.gc_mkt_plan.ads.plans['Google LSA'].active === false, '⏹ Stop ends the plan (base already in Google → no extra call)');

/* ── 7. the marketing view ── */
console.log('marketing view');
const inbox = [{ id: 'I1', source: 'Google LSA', receivedAt: '2026-12-10T15:00:00Z', contact: { name: 'Chris Caller', phone: '9015550111', address: '9 Birch St, Memphis, TN' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'good', lsaJob: 'Roof repair', lsaCall: true, lsaCharged: true, lsaCost: 42 }, assignedTo: 'Ann Owner' },
  { id: 'I2', source: 'Website', receivedAt: '2026-12-11T15:00:00Z', contact: { name: 'Web Person' } }];
const mv = P.mmView({ projects, photos: gc_photos, doc: KV.gc_mkt_v1, users: people.users, inbox, pool: L3.pool });
ok(mv.jobs.length === 6 && ['active', 'finished', 'lost'].every(s => mv.jobs.some(j => j.state === s)) && mv.jobs.some(j => j.id === 'J3' && j.status === 'Closed'), 'every job: active, finished, closed and lost', mv.jobs.map(j => j.id + ':' + j.state));
const j1 = mv.jobs.find(j => j.id === 'J1');
ok(j1.photos.some(p => p.before) && j1.photos.some(p => p.tag === 'Damage') && j1.count === 6, 'all photos of a job, before and damage photos too');
ok(j1.photos.find(p => p.id === 'ph_a1').eligible && !j1.photos.find(p => p.id === 'ph_a2').eligible && j1.photos.find(p => p.id === 'ph_a3').starred && j1.photos.find(p => p.id === 'ph_a3').eligible, 'each photo says if it is marketing-ready / ⭐');
ok(P.hasMoney(mv) === '' && !/18500|240000|contract/.test(JSON.stringify(mv)), 'no money field anywhere (no contract, invoice, charge)', P.hasMoney(mv));
ok(!/Pat Example|Acme|123 Oak|Chris Caller|9015550111|Ann Owner/.test(JSON.stringify(mv)) && j1.street === 'Oak St', 'no customer / caller name, phone or house number', JSON.stringify(mv).slice(0, 300));
ok(mv.leads.length === 1 && mv.leads[0].job === 'Roof repair' && mv.leads[0].rating === 'good' && mv.leads[0].assigned === 'Owner / admin' && mv.leads[0].city === 'Memphis', 'Google LSA leads only: job, rating, city, role', mv.leads);
ok(P.hasMoney({ x: { contract: 5 } }) === 'contract' && P.hasMoney({ note: 'paid $400' }) !== '', 'the money check itself works');
/* ⭐ */
r = await P.star('ph_a2', true, MMW); ok(r.ok && KV.gc_mkt_v1.media.ph_a2.best === true && (await P.loadPool()).pool.eligible.some(x => x.photoId === 'a2'), 'Marketing Manager ⭐ a finished photo → it joins the pool');
r = await P.star('ph_b1', true, MMW); ok(!r.ok && /before photo/.test(r.error), 'a before photo cannot be ⭐ on its own');
r = await P.star('ph_a1', true, { by: 'Pat PM', email: 'pm@grayco-cs.com', role: 'staff' }); ok(!r.ok && r.status === 403, 'other staff cannot ⭐');
r = await P.jobOk('J2', true, MMW); ok(!r.ok && r.status === 403, 'the Marketing Manager cannot switch a job\'s marketing OK');
r = await P.jobOk('J2', true, ADM); ok(r.ok && (await P.loadPool()).pool.eligible.some(x => x.photoId === 'c1'), 'an admin turns the GC job ON → its ⭐ photo joins');

/* ── wiring ── */
console.log('wiring');
const fs = require('fs');
const autoSrc = fs.readFileSync(path.join(SRC, '_lib', 'automations.js'), 'utf8'), A = require(path.join(SRC, '_lib', 'automations.js'));
ok(A.BY && A.BY.mkt_monthplan && A.BY.mkt_ad_days && /'scheduled_posts', 'cust', 'A', 0, 1/.test(autoSrc), 'automation rows present; posting stays on the existing scheduled_posts switch');
const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8'); ok(/\[functions\."mkt-plan-scheduled"\]\n  schedule = "29 \* \* \* \*"/.test(toml), 'hourly server schedule (no browser timer)');
const srcs = ['mkt-plan.js', 'netlify/functions/mkt-plan.js', 'netlify/functions/_lib/mktplan.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval|QuickBooks|claude-|opus|sonnet|haiku/i.test(srcs), 'no alert / confirm / prompt, no interval timer, no QuickBooks or model names');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
