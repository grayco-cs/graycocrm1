// test_MKTTRENDS.mjs [shot-dir] — patch MKTTRENDS (owner 12/13): 📣 Marketing → 📈 Trends & timing.
// Made-up leads / jobs only; Supabase, Google Ads, Meta (Facebook / Instagram) and the approvals list are mocked — no real API is called.
//   · trends: source × day × hour, booked / won / revenue, month / season / job type; cost per lead blank without spend, filled with it;
//   · spend suggestions: none from a tiny sample (with the reason); a clear LSA window → "raise budget … Tue–Thu" with evidence + old → new;
//     a weak block (nights, no won job, no emergency lead) → turn off; the manual LSA steps;
//   · Approve: not connected → recorded + steps (no API call); connected → Google Ads budget mutate, logged with who; weekly cap / max % /
//     changed-in-Google / data-entry mode block (no mutate); a non-admin approval refused; ↩ Undo restores the old budget; Dismiss recorded;
//   · posting times from the trends; trend-timed posts never auto-approve (AUTOAPPROVE excludes them, mkt_spend, post retries);
//   · a video of a customer's property needs the job's marketing OK; Facebook video + Instagram Reel publishing (mocked Graph API);
//   · sealed keys: round trip, only last 4 come back, loadEnv fills only what Netlify does not have;
//   · the page: desktop 1440 + phone 390 screenshots of the section in an offline harness, no page errors, no horizontal page scroll.
// Usage: node tools/tests/test_MKTTRENDS.mjs [/path/to/shots]
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.join(HERE, '..', '..'), SRC = path.join(ROOT, 'netlify', 'functions');
const SHOTS = process.argv[2] || '';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'AYRSHARE_API_KEY', 'GOOGLE_ADS_DEVELOPER_TOKEN', 'GOOGLE_ADS_CUSTOMER_ID', 'GBP_ACCOUNT_ID'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }

/* ── fixtures: 12 months of made-up leads (times in Central = UTC − 6) ── */
let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const leads = [], projects = [];
function add(i, src, d, h, won, type, extra){
  const day = new Date(Date.UTC(2026, 0, 5) + d * 864e5), iso = new Date(day.getTime() + (h + 6) * 3600e3).toISOString();
  const l = Object.assign({ id: 'L' + i, name: 'Pat Example ' + i, createdAt: iso, source: src, stage: won ? 'Won' : (rnd() < 0.3 ? 'Site Visit' : 'New Lead'), projectType: type }, extra || {});
  if (won) { const p = { id: 'P' + i, name: 'Job ' + i, status: 'Completed', contract: 8000 + Math.round(rnd() * 4000), fromLeadId: 'L' + i, createdAt: iso }; projects.push(p); l.pid = p.id; }
  leads.push(l);
}
let n = 0;
for (let d = 0; d < 330; d++) {
  const dow = new Date(Date.UTC(2026, 0, 5) + d * 864e5).getUTCDay();
  /* LSA: Tue–Thu 7–11 AM wins; nights bring junk */
  if (rnd() < 0.55) { const h = 7 + Math.floor(rnd() * 12); const strong = dow >= 2 && dow <= 4 && h < 11; add(++n, 'Google LSA', d, h, strong ? rnd() < 0.6 : rnd() < 0.08, rnd() < 0.5 ? 'Roof repair' : 'Insurance claim', { lsaCheck: 'good' }); }
  if (rnd() < 0.12) add(++n, 'Google LSA', d, 21 + Math.floor(rnd() * 3), false, 'Roof repair', { lsaCheck: 'good' });
  if (rnd() < 0.3) add(++n, 'Website', d, 8 + Math.floor(rnd() * 10), rnd() < 0.2, rnd() < 0.5 ? 'Remodel kitchen' : 'Water damage');
  if (rnd() < 0.12) add(++n, 'Facebook', d, 18 + Math.floor(rnd() * 3), rnd() < 0.1, 'Roof replacement');
  if (rnd() < 0.08) add(++n, 'Referral', d, 10, rnd() < 0.5, 'Roof');
}
leads.push({ id: 'LX', name: 'Date only', createdAt: '2026-06-03', source: 'Website', stage: 'New Lead', projectType: 'Roof' });
const I = { leads, projects, invs: [], expenses: [], estimates: [], users: [], spend: [], srcfix: {}, now: '2026-12-13', months: 12 };

const TT = require(path.join(SRC, '_lib', 'mkttrends.js'));
TT._D.now = () => Date.parse('2026-12-14T15:00:00Z');   /* a Monday, 9 AM Central */

/* ── 1. trends ── */
console.log('trends');
let T = TT.build(I, { keepRows: true });
const rows = T.rows;
const lsa = T.sources.find(x => x.source === 'Google LSA'), all = T.sources.find(x => x.source === 'All sources');
ok(lsa && lsa.leads > 100 && lsa.won > 10, 'LSA leads and won jobs counted', lsa);
ok(lsa.spend === null && lsa.cpl === null && lsa.cpw === null && /no spend/.test(lsa.why), 'no spend entered → cost per lead / per won job blank (not 0)');
ok(all.booked >= all.won && all.booked > 0, 'booked estimates ≥ won');
const cell = T.cube['Google LSA'].grid['3_8'];
ok(cell && cell.l > 0 && cell.w > 0, 'Wed 8 AM LSA cell has leads and won jobs (Central time)', cell);
ok(T.hourUnknown === 1, 'a date-only lead is counted by day but not given an invented hour', T.hourUnknown);
ok(T.months.length >= 10 && T.seasons.length === 4, 'by month + by season');
ok(T.jobTypes.some(j => j.type === 'insurance') && T.jobTypes.some(j => j.type === 'mitigation') && T.jobTypes.some(j => j.type === 'roof'), 'job types: roof, insurance, mitigation', T.jobTypes.map(j => j.type));
const I2 = Object.assign({}, I, { spend: [{ channel: 'Google LSA', month: '2026-06', amount: 3000 }] });
const T2 = TT.build(I2), lsa2 = T2.sources.find(x => x.source === 'Google LSA');
ok(lsa2.spend === 3000 && lsa2.cpl > 0 && lsa2.cpw > 0, 'staff-entered spend → cost per lead + per won job', lsa2);

/* ── 2. suggestions ── */
console.log('suggestions');
const tiny = TT.suggest(rows.slice(0, 20), {}, { now: '2026-12-13' });
ok(tiny.list.length === 0 && /Not enough/.test(tiny.why), 'a tiny sample → no suggestion, with the reason', tiny.why);
const cur = { budgetMicros: 50000000, schedule: [] };
let S = TT.suggest(rows, {}, { now: '2026-12-13', week: '2026-12-14', spend: 3000, cur });
const up = S.list.find(x => x.kind === 'budget'), cut = S.list.find(x => x.kind === 'schedule');
ok(up && up.window.days.every(d => d >= 2 && d <= 4) && up.window.from >= 6 && up.window.to <= 12, 'strong window found inside Tue–Thu mornings', up && up.window);
ok(up && /won Google LSA jobs/.test(up.line) && up.evidence.wonShare > up.evidence.leadShare && up.evidence.costPerWonWindow < up.evidence.costPerWonAll, 'evidence: won share > lead share, lower cost per won job', up && up.evidence);
ok(up && up.change.budget.fromMicros === 50000000 && up.change.budget.toMicros === 57500000, 'old → new budget shown ($50 → $57.50, +15%)', up && up.change.budget);
ok(cut && cut.window.block === 'nights' && cut.change.schedule && !cut.change.schedule.to.some(e => e.end > 20 || e.start < 6), 'weak block: LSA off at night (no won job, no emergency lead)', cut && cut.change.schedule);
const html = TT.changeHtml(up, { connected: false });
ok(/Connect Google Ads to apply automatically/.test(html) && /ads.google.com\/localservices/.test(html), 'card without Google: "Connect Google Ads…" + manual LSA steps');

/* ── 3. Approve / Undo / Dismiss (mocked store, Google Ads, approvals) ── */
console.log('approve');
let STORE = {}, MUT = [], QUEUE = [], PAUSED = false, GBUD = 50000000, GSCHED = [];
TT._D.kvGet = async () => JSON.parse(JSON.stringify(STORE));
TT._D.kvCas = async (k, f) => { const nv = f(JSON.parse(JSON.stringify(STORE))); if (nv !== undefined) STORE = nv; return { ok: true }; };
TT._D.isPaused = async () => PAUSED;
TT._D.keys = () => ({ loadEnv: async () => {} });
TT._D.core = () => ({ queueApproval: async o => { QUEUE.push(o); return true; } });
let CONNECTED = false;
TT._D.gads = () => ({ configured: () => CONNECTED, tokens: async () => ({ google: CONNECTED ? { refresh: 'r', customers: [{ id: '1234567890' }] } : {} }), access: async () => 'AT', headers: () => ({ Authorization: 'Bearer AT' }), base: () => 'https://googleads.googleapis.com/v21',
  query: async (at, cid, q) => /FROM campaign_criterion/.test(q) ? GSCHED.map((e, i) => ({ campaignCriterion: { resourceName: 'customers/1/campaignCriteria/9~' + i, adSchedule: { dayOfWeek: e.day, startHour: e.start, endHour: e.end } } }))
    : [{ campaign: { id: '555', name: 'GrayCo LSA', status: 'ENABLED', resourceName: 'customers/1234567890/campaigns/555' }, campaignBudget: { resourceName: 'customers/1234567890/campaignBudgets/77', amountMicros: String(GBUD) } }] });
TT._D.fetch = async (u, o) => { if (!/googleads\.googleapis\.com/.test(u)) throw new Error('unexpected call ' + u); const b = JSON.parse(o.body); MUT.push({ u, b });
  b.operations.forEach(op => { if (op.update && op.update.amountMicros) GBUD = +op.update.amountMicros; }); if (/campaignCriteria/.test(u)) GSCHED = b.operations.filter(x => x.create).map(x => ({ day: x.create.adSchedule.dayOfWeek, start: x.create.adSchedule.startHour, end: x.create.adSchedule.endHour }));
  return { ok: true, status: 200, text: async () => '{"results":[]}' }; };
const admin = { by: 'Ann Owner', email: 'ann@example.test', role: 'admin' };
const item = (id, who) => ({ kind: 'mkt_spend', id: 'appr_' + id, meta: { recId: id }, approvals: [who || admin] });
/* not connected: recorded + steps */
STORE = { sugs: { s1: Object.assign({ id: 's1', status: 'waiting', connected: false }, up, { change: { budget: { fromMicros: null, toMicros: null, pct: 15 }, schedule: null } }) } };
let r = await TT.onSpendApproved(item('s1'));
ok(r.ok && r.manual && STORE.sugs.s1.status === 'approved_manual' && STORE.sugs.s1.steps.length >= 3 && MUT.length === 0, 'not connected → decision recorded, steps kept, no API call', r);
/* the office / Marketing Manager cannot */
r = await TT.onSpendApproved(item('s1', { by: 'Olive', role: 'office' }));
ok(!r.ok && /Owner 1 or Owner 2/.test(r.error), 'a non-admin approval is refused');
/* connected: the saved default cap is $200 / week (owner 12/13) → $57.50 a day (≈ $402 / week) is blocked */
CONNECTED = true;
ok(TT.settingsOf({}).weeklyCap === 200, 'default weekly LSA cap = $200');
STORE = { settings: {}, sugs: { s2: Object.assign({ id: 's2', status: 'waiting', connected: true }, up) } };
r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /above your weekly cap of \$200/.test(r.error) && MUT.length === 0, 'default $200 cap blocks a change that would push weekly spend over $200', r);
/* the owner cleared the cap → a raise is blocked until one is set */
STORE.settings = { weeklyCap: null }; STORE.sugs.s2.status = 'waiting';
r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /weekly spend cap/.test(r.error) && MUT.length === 0, 'no weekly cap → a raise is blocked, nothing changed', r);
/* cap too low */
STORE.settings = { weeklyCap: 300 }; STORE.sugs.s2.status = 'waiting';
r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /above your weekly cap/.test(r.error) && MUT.length === 0, 'above the weekly cap → blocked', r);
/* max % */
STORE.settings = { weeklyCap: 1000, maxPct: 10 };
r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /more than your max/.test(r.error) && MUT.length === 0, 'above the max % → blocked', r);
/* data-entry mode */
STORE.settings = { weeklyCap: 1000, maxPct: 20 }; PAUSED = true;
r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /Data-entry mode/.test(r.error) && MUT.length === 0, 'data-entry mode → refused (the pause would only pretend)'); PAUSED = false;
/* changed in Google since the card */
GBUD = 60000000; r = await TT.onSpendApproved(item('s2'));
ok(!r.ok && /not the \$50\.00/.test(r.error) && MUT.length === 0, 'budget changed in Google since the card → nothing changed', r); GBUD = 50000000;
/* applied */
STORE.sugs.s2.status = 'waiting';
r = await TT.onSpendApproved(item('s2'));
ok(r.ok && r.applied && GBUD === 57500000 && MUT.length === 1 && /campaignBudgets:mutate/.test(MUT[0].u) && MUT[0].b.operations[0].updateMask === 'amount_micros', 'connected → budget applied through campaignBudgets:mutate', { r, MUT });
const L1 = STORE.log && STORE.log[0];
ok(L1 && L1.by === 'Ann Owner' && L1.before.budgetMicros === 50000000 && L1.after.budgetMicros === 57500000 && STORE.sugs.s2.status === 'applied', 'change logged with who approved, before and after', L1);
/* undo */
r = await TT.undo(L1.id, { by: 'Ben Owner', email: 'ben@example.test' });
ok(r.ok && GBUD === 50000000 && STORE.sugs.s2.status === 'undone' && STORE.log.some(x => x.what === 'undo' && x.by === 'Ben Owner'), '↩ Undo puts the old budget back through the API, logged', r);
r = await TT.undo(L1.id, {}); ok(!r.ok && /Already/.test(r.error), 'undo only once');
/* schedule change applied */
STORE.sugs.s3 = Object.assign({ id: 's3', status: 'waiting', connected: true }, cut); MUT = [];
r = await TT.onSpendApproved(item('s3'));
ok(r.ok && MUT.length === 1 && /campaignCriteria:mutate/.test(MUT[0].u) && GSCHED.length === 7 && GSCHED.every(e => e.start === 6 && e.end === 20), 'ad schedule change: AD_SCHEDULE criteria replaced (6 AM–8 PM every day)', GSCHED);
/* dismiss */
STORE.sugs.s4 = { id: 's4', status: 'waiting' };
await TT.onSpendRejected({ meta: { recId: 's4' }, reason: 'not now' }, { by: 'Ann Owner' });
ok(STORE.sugs.s4.status === 'dismissed' && STORE.sugs.s4.decidedBy === 'Ann Owner', 'Dismiss recorded');
/* weekly run: queued as admin-only, never auto; once per week */
STORE = {}; QUEUE = []; CONNECTED = false;
const M0 = { update: async () => ({ ok: true }), readDoc: async () => ({}) };
TT._D.M = () => M0;
let w = await TT.weekly({ input: { I, doc: {} }, conn: { googleAds: { connected: false } } });
ok(w.made.length >= 1 && QUEUE.length === w.made.length && QUEUE.every(q => q.kind === 'mkt_spend' && q.meta.adminOnly && q.meta.neverAuto && q.meta.adSpend && !q.mmOk && !q.officeOk), 'weekly: suggestions on ✅ Approvals — Owner / Admin only, never automatic', QUEUE.map(q => q.meta));
ok(w.postTimes.enough && w.postTimes.soc.mon && w.postTimes.times.length >= 2, 'weekly: best posting times picked', w.postTimes);
const q0 = QUEUE.length; w = await TT.weekly({ input: { I, doc: {} }, conn: { googleAds: { connected: false } } });
ok(QUEUE.length === q0, 'the same week is not queued twice');
STORE = {}; QUEUE = []; PAUSED = true;
w = await TT.weekly({ input: { I, doc: {} }, conn: { googleAds: { connected: false } } });
ok(QUEUE.length === 0 && Object.values(STORE.sugs).every(x => x.status === 'held'), 'data-entry mode: suggestions held, nothing queued'); PAUSED = false;
const rel = await TT.releaseHeld(); ok(rel.released >= 1 && QUEUE.length === rel.released, 'held suggestions go to ✅ Approvals after the mode ends', rel);

/* ── 4. posts ── */
console.log('posts');
const AA = require(path.join(SRC, '_lib', 'autoappr.js'));
const ex = AA.excluded || AA._t && AA._t.excluded;
if (typeof ex === 'function') {
  ok(ex({ kind: 'mkt_spend', meta: {} }, {}) !== '', 'AUTOAPPROVE never sends an ad spend suggestion');
  ok(ex({ kind: 'social_post', meta: { neverAuto: true } }, {}) === 'choice', 'AUTOAPPROVE never sends a trend-timed post');
  ok(ex({ kind: 'mkt_postretry', meta: {} }, {}) === 'choice', 'AUTOAPPROVE never sends a post retry');
} else ok(/neverAuto === true \|\| k === 'mkt_spend'/.test(fs.readFileSync(path.join(SRC, '_lib', 'autoappr.js'), 'utf8')), 'AUTOAPPROVE exclusion present');
ok(TT.trendTimed({}, [{ trendTimed: true }]) && !TT.trendTimed({}, [{}]), 'trend-timed week detected');
const doc = { perms: {} }, prj = [{ id: 'J1' }];
const vb = TT.videoBlock(doc, prj, [{ videoRef: 'sb:crm-files/v.mp4', jobId: 'J1', jobName: 'Oak St job' }]);
ok(/Customer OK'd marketing use/.test(vb), 'video of a customer property blocked without the job\'s OK');
doc.perms.job_J1 = { marketing: true };
ok(TT.videoBlock(doc, prj, [{ videoRef: 'v.mp4', jobId: 'J1' }]) === '' && TT.videoBlock({}, [], [{ videoRef: 'team.mp4' }]) === '', 'with the OK (or no job) the video may be approved');
const mktSrc = fs.readFileSync(path.join(SRC, '_lib', 'mkt.js'), 'utf8');
ok(/if \(ttPost\) \{ rt\.auto = false; rt\.office = false; meta\.neverAuto = true;/.test(mktSrc) && /\|\| \(ttPost && !rt\.flags\.length\)/.test(mktSrc), 'queueForApproval: trend-timed → no stage-3 auto, not the office alone, Marketing Manager may approve');
/* Facebook video + Instagram Reel (mocked Graph) */
Object.assign(process.env, { META_PAGE_ID: '111', META_PAGE_TOKEN: 'pt', META_IG_USER_ID: '222' });
const GR = []; const realFetch = global.fetch;
global.fetch = async (u, o = {}) => { GR.push({ u: String(u), m: o.method, b: o.body ? String(o.body) : '' }); const J = b => ({ ok: true, status: 200, text: async () => JSON.stringify(b) });
  if (/\/111\/videos/.test(u)) return J({ id: 'v9' }); if (/\/222\/media$/.test(u)) return J({ id: 'c1' }); if (/c1\?fields=status_code/.test(u)) return J({ status_code: GR.filter(x => /status_code/.test(x.u)).length > 1 ? 'FINISHED' : 'IN_PROGRESS' });
  if (/media_publish/.test(u)) return J({ id: 'ig5' }); if (/ig5\?fields=permalink/.test(u)) return J({ permalink: 'https://instagram.test/p/ig5' }); return { ok: false, status: 404, text: async () => '{}' }; };
const SOC = require(path.join(SRC, '_lib', 'social.js')); SOC._sleep(async () => {});
const pr = await SOC.publish({ caption: 'Before and after on a roof in Bartlett.', networks: ['facebook', 'instagram'], videoUrl: 'https://files.test/v.mp4', imageUrl: '' });
ok(pr.facebook && pr.facebook.ok && pr.facebook.video && GR.some(x => /\/111\/videos/.test(x.u) && /file_url=/.test(x.b)), 'Facebook: the video posted (Page /videos)', pr.facebook);
ok(pr.instagram && pr.instagram.ok && pr.instagram.url === 'https://instagram.test/p/ig5' && GR.some(x => /\/222\/media$/.test(x.u) && /media_type=REELS/.test(x.b)), 'Instagram: Reel created, waited for FINISHED, published, link logged', pr.instagram);
global.fetch = realFetch;

/* an approved post during data-entry mode is HELD (not posted, not marked posted), then goes out after the mode */
{
  const M = require(path.join(SRC, '_lib', 'mkt.js'));
  const KV = { gc_mkt_v1: { posts: { p9: { id: 'p9', title: 'Tip', caption: 'Clean gutters keep water out.', networks: ['facebook'], status: 'approved', scheduleAt: '2026-01-01T00:00:00Z', at: '2026-01-01T00:00:00Z' } } },
    gc_automation_pause: { on: true, at: '2026-12-01T00:00:00Z' }, gc_approval_queue: [] };
  const PUB = []; const prev = global.fetch;
  global.fetch = async (u, o = {}) => { u = String(u); const J = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) { const q = new URL(u), k = (q.searchParams.get('key') || '').replace(/^eq\./, '');
      if ((o.method || 'GET') === 'GET') return J(KV[k] !== undefined ? [{ key: k, value: KV[k], updated_at: '2026-12-01T00:00:00Z' }] : []);
      const b = JSON.parse(o.body); KV[b.key] = b.value; return J(null, 201); }
    if (/graph\.facebook\.com/.test(u)) { PUB.push(u); return J({ id: 'x', post_id: 'x' }); }
    return J([], 200); };
  require(path.join(SRC, '_lib', 'pause.js')).reset();
  await M.runDue({ budgetMs: 5000 });
  const p9 = KV.gc_mkt_v1.posts.p9;
  ok(PUB.length === 0 && p9.status === 'approved' && p9.heldPause && /Held — data-entry mode/.test(p9.lastError), 'data-entry mode: approved post held — not posted, not marked posted', { PUB, p9 });
  KV.gc_automation_pause = { on: false }; require(path.join(SRC, '_lib', 'pause.js')).reset();
  await M.runDue({ budgetMs: 5000 });
  ok(PUB.length >= 1 && KV.gc_mkt_v1.posts.p9.status === 'posted' && !KV.gc_mkt_v1.posts.p9.heldPause, 'after the mode ends the held post goes out', KV.gc_mkt_v1.posts.p9);
  global.fetch = prev;
}

/* ── 5. sealed keys ── */
console.log('keys');
const K = require(path.join(SRC, '_lib', 'mktkeys.js')), AKV = {};
K._deps({ adminKv: async (k, v) => { if (v === undefined) return AKV[k] || null; AKV[k] = v; return true; } });
let kr = await K.save('gads', { devToken: 'DEVTOKEN-abcd1234', clientId: 'cid.apps', customerId: '123-456-7890' }, 'Ann Owner');
ok(kr.ok && AKV.srv_gads && !JSON.stringify(AKV.srv_gads).includes('DEVTOKEN-abcd1234') && AKV.srv_gads.last4.devToken === '1234', 'keys sealed in gc_admin_kv (no plain text stored)');
const kst = await K.status();
ok(!JSON.stringify(kst).includes('DEVTOKEN') && kst.gads.fields.find(f => f.id === 'devToken').last4 === '1234', 'status shows set / last 4 only');
process.env.GOOGLE_ADS_CLIENT_ID = 'from-netlify';
await K.loadEnv(true);
ok(process.env.GOOGLE_ADS_DEVELOPER_TOKEN === 'DEVTOKEN-abcd1234' && process.env.GOOGLE_ADS_CLIENT_ID === 'from-netlify', 'loadEnv: sealed key used where Netlify has none; Netlify still wins');
const st = K.sealTok({ refresh: 'rt-secret', by: 'x' }); ok(/^enc:/.test(st.refresh) && K.openTok({ google: st }).google.refresh === 'rt-secret', 'OAuth refresh token sealed in place and opened on read');

/* ── 6. the page (offline harness) ── */
console.log('page');
const { chromium } = require('playwright');
const VIEW = { ok: true, role: 'admin', trends: (() => { const t = TT.build(I2); return t; })(), settings: TT.settingsOf({ settings: { weeklyCap: 700 } }), connections: { googleAds: { configured: false, connected: false }, meta: {}, social: {} },
  lastRun: { at: '2026-12-14T15:00:00Z', week: '2026-12-14', why: '' }, suggestions: [Object.assign({ id: 'a', status: 'waiting', connected: false, at: '2026-12-14T15:00:00Z', steps: TT.manualSteps(up) }, up, { change: { budget: { fromMicros: null, toMicros: null, pct: 15 }, schedule: null } }),
    Object.assign({ id: 'b', status: 'applied', connected: true, at: '2026-12-07T15:00:00Z', week: '2026-12-07', decidedBy: 'Ann Owner', decidedAt: '2026-12-07T16:00:00Z' }, cut)],
  log: [{ id: 'chg1', what: 'applied', at: '2026-12-07T16:00:00Z', by: 'Ann Owner', campaign: 'GrayCo LSA', before: { budgetMicros: 50000000, schedule: [] }, after: { budgetMicros: 50000000, schedule: cut.change.schedule.to } }],
  trendTimes: null, adsNote: 'Connect Google Ads for automatic spend (and to apply approved LSA changes).' };
const POSTS = { ok: true, trendTimes: { on: true, soc: { mon: '09:00', wed: '10:00', fri: '08:00' }, evidence: ['Mon 9 AM–12 PM: 41% of that day\'s leads'] }, social: { facebook: false, instagram: false, gbp: false, tiktok: false },
  posts: [{ id: 'p1', title: 'Before / after — roof', status: 'waiting', scheduleAt: '2026-12-16T16:00:00Z', networks: ['facebook', 'instagram'], trendTimed: true, video: true, jobId: 'J1', jobName: 'Oak St roof', needsConsent: true, links: [], caption: 'x' },
    { id: 'p2', title: 'Tip: gutters', status: 'approved', scheduleAt: '2026-12-18T14:00:00Z', networks: ['facebook', 'gbp'], trendTimed: true, ready: true, links: [], caption: 'Clean gutters keep water out of your walls. Free estimates: (901) 555-0100' }] };
const KEYS = { ok: true, keys: await K.status(), connections: { googleAds: { connected: false } } };
const harness = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f5f6f8;font-family:system-ui,Arial}#root{max-width:1100px;margin:0 auto;padding:16px}</style></head><body><div id="root"></div><script>' +
  '(function(){var R=document.getElementById("root"),SECS=[{id:"home"},{id:"x"}],VIEWS={},ACT={},UI={sec:"trends",root:R};' +
  'function draw(){R.innerHTML="<h2 style=\\"margin:0 0 10px\\">📈 Trends &amp; timing</h2>"+(VIEWS[UI.sec]?VIEWS[UI.sec]():"")}' +
  'R.addEventListener("click",function(e){var b=e.target.closest("[data-a]");if(b&&ACT[b.getAttribute("data-a")])ACT[b.getAttribute("data-a")](b,e)});' +
  'R.addEventListener("change",function(e){var t=e.target,a=t.getAttribute("data-ch");if(a&&ACT[a])ACT[a](t,e)});' +
  'window._gcMktExt={SECS:SECS,VIEWS:VIEWS,ACT:ACT,UI:UI,draw:draw,redrawSoon:draw,role:function(){return "admin"},copyText:function(){return Promise.resolve(true)},openUrl:function(){},' +
  'api:function(n,b){return fetch("/.netlify/functions/"+n,{method:"POST",body:JSON.stringify(b)}).then(function(r){return r.json()})}};window.__draw=draw;})();' +
  '</script><script src="/mkt-trends.js"></script><script>setTimeout(function(){window.__draw()},50)</script></body></html>';
const browser = await chromium.launch();
const calls = [];
for (const vp of [{ n: 'desktop', w: 1440, h: 900, m: false }, { n: 'phone', w: 390, h: 844, m: true }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.m, hasTouch: vp.m });
  const page = await ctx.newPage(), errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => { dialogs.push(d.type()); d.dismiss(); });
  await page.route('**/*', async route => { const u = route.request().url();
    if (u.endsWith('/harness')) return route.fulfill({ contentType: 'text/html', body: harness });
    if (u.endsWith('/mkt-trends.js')) return route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'mkt-trends.js'), 'utf8') });
    if (/mkt-trends$/.test(u)) { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b.op);
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(b.op === 'view' ? VIEW : b.op === 'posts' ? POSTS : b.op === 'keys' ? KEYS : b.op === 'consent' ? { ok: true } : { ok: true }) }); }
    return route.fulfill({ status: 404, body: '' }); });
  await page.goto('http://crm.test/harness');
  await page.waitForSelector('.mtr-hm', { timeout: 8000 }).catch(() => {});
  const info = await page.evaluate(() => ({ sec: (window._gcMktExt.SECS || []).some(x => x.id === 'trends'), hm: document.querySelectorAll('.mtr-hm td.c').length, txt: document.body.innerText, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    navy: [].some.call(document.querySelectorAll('.mtr *'), el => /rgb\(3[0-9], 3[0-9], 9[0-9]\)|rgb\(30, 32, 96\)/.test(getComputedStyle(el).backgroundColor)) }));
  ok(info.sec && info.hm === 168, vp.n + ': section added, 7 × 24 heatmap drawn', { sec: info.sec, hm: info.hm });
  ok(/Connect Google Ads for automatic spend/.test(info.txt) && /Connect Google Ads to apply automatically/.test(info.txt), vp.n + ': "Connect Google Ads" shown while not connected');
  ok(/Raise LSA budget/.test(info.txt) && /Waiting on ✅ Approvals/.test(info.txt) && /ads\.google\.com\/localservices/.test(info.txt), vp.n + ': suggestion with status and manual steps');
  ok(/customer OK'd marketing use/i.test(info.txt) && /Ready to post/.test(info.txt) && /⏱ best time/.test(info.txt), vp.n + ': timed posts — video OK box, ready-to-post text, best-time badge');
  ok(/Auto-apply connections/.test(info.txt) && /Sign in with Google Ads/.test(info.txt), vp.n + ': Owners\' connect screen');
  ok(info.sw <= info.cw + 1, vp.n + ': no horizontal page scroll', info.sw + ' > ' + info.cw);
  ok(!info.navy, vp.n + ': no navy in the section');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'trends_' + vp.n + '.png'), fullPage: true }); }
  if (vp.n === 'phone') {
    await page.selectOption('select[data-ch="mtr-src"]', 'Google LSA'); await page.selectOption('select[data-ch="mtr-metric"]', 'w');
    const lsaW = await page.evaluate(() => ({ n: [].filter.call(document.querySelectorAll('.mtr-hm td.c'), td => td.textContent.trim()).length, sel: document.querySelector('select[data-ch="mtr-src"]').value, wed8: (document.querySelectorAll('.mtr-hm tr')[4].children[9] || {}).title }));
    ok(lsaW.sel === 'Google LSA' && lsaW.n > 0 && lsaW.n < 168 && /won/.test(lsaW.wed8), 'phone: heatmap switches to Google LSA / won jobs (blank where none)', lsaW);
    await page.click('[data-ch="mtr-consent"]'); await page.waitForTimeout(150);
    ok(calls.includes('consent'), 'phone: ticking the customer OK records it');
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); await page.click('[data-a="mtr-undo"]'); const t1 = await page.textContent('[data-a="mtr-undo"]'); ok(/Tap again/.test(t1), 'phone: Undo asks in the page (no dialog)');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'trends_phone_lsa_won.png'), fullPage: false });
  }
  ok(errs.length === 0 && dialogs.length === 0, vp.n + ': no page errors, no dialogs', { errs, dialogs });
  await ctx.close();
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
