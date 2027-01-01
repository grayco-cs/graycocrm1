// test_ADSASK_fn.mjs [worktree] — patch BESTTIME, part "approve everything" (owner 12/28: "we want auto posting our ads still but we do have to approve
// all auto ads"). Made-up people, jobs and leads only; Facebook, Instagram, Google, TikTok and LinkedIn are caught here, nothing real is called.
// The worst case on purpose: data-entry mode OFF, every automation ON, everything connected, "Post by itself without a review" ON, stage 3 saved,
// every kind on "Automatic" in the Trust settings.
//   1 all server jobs, hour by hour, through Christmas and New Year: drafts and cards are made, nothing is posted, boosted, spent or changed
//   2 every kind waits on Approvals; who may say yes; ads and money: only an Admin      3 a yes sends it, once
//   4 a change of the words, the picture or the time after the yes asks again           5 no name on the yes = no yes
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(process.argv[2] || path.join(HERE, '..', '..')), SRC = path.join(ROOT, 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', META_PAGE_ID: '111', META_PAGE_TOKEN: 'pt-test', META_IG_USER_ID: '222', GBP_ACCOUNT_ID: '333', GBP_LOCATION_ID: '444', GBP_REFRESH_TOKEN: 'gr-test', GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' });
['AYRSHARE_API_KEY', 'ANTHROPIC_API_KEY', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF', 'OWNER_EMAILS'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v)), D0 = '@grayco-cs.com';
const PEOPLE = { admin: ['Ann Admin', 'ann' + D0, 'Admin', 'admin'], office: ['Olive Office', 'office' + D0, 'Office Manager', 'office'], mm1: ['Max Profile', 'max' + D0, 'Marketing Manager', 'staff'], mm2: ['Mia Position', 'mia' + D0, 'Marketing Manager', 'staff'], pm: ['Pat Manager', 'pm' + D0, 'Project Manager', 'pm'], tech: ['Tim Tech', 'tim' + D0, 'Technician', 'staff'], sup: ['Sue Super', 'sue' + D0, 'Superintendent', 'staff'], est: ['Eli Estimator', 'eli' + D0, 'Estimator', 'staff'] };
const users = Object.keys(PEOPLE).map(k => ({ id: 'u_' + k, name: PEOPLE[k][0], email: PEOPLE[k][1], role: PEOPLE[k][2] }));
const staff = Object.keys(PEOPLE).map(k => k === 'mm1' ? { email: PEOPLE[k][1], name: PEOPLE[k][0], role: 'staff', active: false, profile: 'marketing', mkt_active: true } : { email: PEOPLE[k][1], name: PEOPLE[k][0], role: PEOPLE[k][3], active: true, profile: null, mkt_active: false });
const J = (id, name, type, more) => Object.assign({ id, name, client: 'Dana Whitlock', type, status: 'Completed', completedAt: '2026-12-10', address: '4021 ' + name.replace(/\s/g, '') + ' Cove, Bartlett, TN 38133' }, more || {});
const JOBS = [J('H1', 'House', 'Roofing'), J('C1', 'Shop', 'Commercial', { customerType: 'commercial' }), J('G1', 'Builder', 'Remodel', { customerType: 'General Contractor' }), J('N1', 'Nope', 'Remodel', { marketingOk: false }), J('N2', 'Opt', 'Roofing', { mktOptOut: true })];
const PIC = JOBS.flatMap(j => [{ id: 'b_' + j.id, jobId: j.id, ref: 'sb:crm-files/b_' + j.id + '.jpg', tag: 'Before', at: '2026-12-01T12:00:00Z', shared: true }, { id: 'a_' + j.id, jobId: j.id, ref: 'sb:crm-files/a_' + j.id + '.jpg', tag: 'After', at: '2026-12-09T12:00:00Z', shared: true }]);
let KV, OUT, tick = 0, NET = 'ok', NOW = 0, DEAD = false; const RD = Date.now;
const fresh = o => { KV = Object.assign({ gc_mkt_v1: { posts: {}, cfg: { main: { id: 'main' } } }, projects: clone(JOBS), gc_photos: clone(PIC), customers: [{ id: 'c1', name: 'Dana House', email: 'dana@example.com' }], users: clone(users), gc_automation_pause: { on: false }, gc_approval_queue: [], gc_office_tasks: [] }, o || {}); OUT = []; NET = 'ok'; DEAD = false; try { L('pause.js').reset(); L('office-access.js')._reset(); } catch (e) {} };
global.fetch = async (u, o = {}) => {
  if (DEAD) throw new Error('the server is gone'); u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), R = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/auth\/v1\/user/.test(u)) { const k = String((o.headers || {}).Authorization || '').replace('Bearer tok-', ''); return PEOPLE[k] ? R({ id: 'u_' + k, email: PEOPLE[k][1] }) : k === 'stranger' ? R({ id: 'u_x', email: 'dana@example.com' }) /* a customer or a sub signed in on the portal */ : R({}, 401); }
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const q = new URL(u), kp = q.searchParams.get('key') || '', k0 = kp.replace(/^eq\./, '');
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : kp ? [k0] : Object.keys(KV).filter(k => k[0] !== '@'); return R(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: typeof KV[k] === 'string' ? KV[k] : JSON.stringify(KV[k]), updated_at: KV['@' + k] || '2026-12-01T00:00:00Z' }))); }
    if (m === 'DELETE') return R([]);
    const at = (q.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (m === 'PATCH' && at && at !== (KV['@' + k0] || '2026-12-01T00:00:00Z')) return R([]);   /* somebody saved first */
    const rows = [].concat(JSON.parse(o.body || '{}')); rows.forEach(b => { const k = b.key || k0; let v = b.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } KV[k] = v; KV['@' + k] = new Date(Date.parse('2026-12-01T00:00:00Z') + ++tick * 1000).toISOString(); });
    return R(rows.map(b => ({ key: b.key || k0, value: KV[b.key || k0], updated_at: KV['@' + (b.key || k0)] })), m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test\/rest\/v1\/gc_staff/.test(u)) { const em = /email=(?:eq|ilike)\.([^&]+)/.exec(u); return R(em ? staff.filter(x => x.email === decodeURIComponent(em[1]).toLowerCase()) : staff); }
  if (/sb\.test\/storage\/v1\/object\/sign/.test(u)) return R({ signedURL: '/object/sign/' + u.split('/sign/')[1] + '?token=t' });
  if (/gc_lead_inbox_kv/.test(u)) { const k = '~' + ((new URL(u).searchParams.get('key') || '').replace(/^eq\./, '') || [].concat(JSON.parse(o.body || '{}'))[0].key); if (m === 'GET') return R(KV[k] === undefined ? [] : [{ key: k.slice(1), value: KV[k], updated_at: '2026-12-01T00:00:00Z' }]); KV[k] = [].concat(JSON.parse(o.body || '{}'))[0].value; return R([{ key: k.slice(1), value: KV[k], updated_at: '2026-12-01T00:00:00Z' }], 201); }
  if (/sb\.test/.test(u)) return R([]);
  OUT.push({ u, m, b: String(o.body || '') });
  if (/ayrshare/.test(u)) { if (NET === 'cut') { DEAD = true; throw new Error('the server is gone'); } if (NET === 'slow') throw new Error('The operation was aborted due to timeout'); if (NET === 'down') return R({ status: 'error', message: 'Facebook says the sign-in has run out' }, 400); return R({ status: 'success', id: 'ay' + OUT.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1' }, { platform: 'instagram', status: 'success', id: 'i1' }, { platform: 'gmb', status: 'success', id: 'g1' }] }); }
  if (/oauth2\.googleapis/.test(u)) return R({ access_token: 'g-at', expires_in: 3600 });
  if (/graph\.facebook/.test(u) && m === 'GET') return R({ data: [] });
  return R({ id: 'x', post_id: '111_9' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), SOC = require(path.join(SRC, 'soc.js')), PLANFN = require(path.join(SRC, 'mkt-plan.js')), M = L('mkt.js'), MM = L('mm.js'), TT = L('mkttrends.js'), SC = L('soc-content.js'), SLIM = L('apprslim.js'), MP = L('mktplan.js'), PCAL = L('postcal.js');
const at = t => { NOW = Date.parse(t); }; at('2026-12-29T17:00:00Z');   /* Tue Dec 29, 11 AM Central */
Date.now = () => NOW; M._setNow(() => NOW); MM._setNow(() => NOW); PCAL._setNow(() => NOW); L('soc.js')._setNow(() => NOW);
const core = { queueApproval: P._core.queueApproval, officeTodo: P._core.officeTodo };
const whoOf = k => k === 'mm1' ? { ok: true, email: PEOPLE.mm1[1], name: PEOPLE.mm1[0], role: 'marketing', marketing: true } : { ok: true, email: PEOPLE[k][1], name: PEOPLE[k][0], role: PEOPLE[k][3] };
const call = async (mod, k, body) => { const r = await mod.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + k, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: {}, body: JSON.stringify(body) }); let out = {}; try { out = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, out }; };
/* each person the way their own app does it: the profile through the marketing function, everybody else through Approvals */
const act = (k, op, id, more) => k === 'mm1' ? call(SOC, k, Object.assign({ op: 'mm_approve', decision: op, id }, more || {})) : P._core.approvalAction(Object.assign({ op, id }, more || {}), whoOf(k));
const q = () => KV.gc_approval_queue, wait = () => q().filter(x => x.status === 'waiting'), card = id => q().find(x => x.id === id), post = id => ((KV.gc_mkt_v1 || {}).posts || {})[id];
const social = () => OUT.filter(x => /ayrshare|graph\.facebook|mybusiness/.test(x.u) && x.m === 'POST'), sent = () => OUT.filter(x => /resend|twilio|googleads/.test(x.u) && x.m !== 'GET');
const put = (id, o) => { KV.gc_mkt_v1.posts[id] = Object.assign({ id, title: 'Demo post', caption: 'A finished roof in Bartlett. Free estimates: 901-585-0944', networks: ['facebook', 'instagram'], photoRef: 'sb:crm-files/a_H1.jpg', jobId: 'H1', status: 'draft', createdAt: new Date(NOW).toISOString() }, o || {}); return id; };
const send = async (kind, id, k = 'admin', more = {}) => { const r = await M.queueForApproval(Object.assign({ kind, recId: id }, more), whoOf(k), core); return r.out && r.out.id ? r.out.id : r; };
const say = r => String((r.out && (r.out.say || r.out.error)) || '');


/* a year of made-up leads and won jobs: enough for the weekly ad suggestions */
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

const D2 = L('mktplan.js')._D, AUTO = L('automations.js'), HOL = L('holpost.js'), DAILY = L('dailypost.js'), F = require(path.join(SRC, 'mkt-feat.js')), MK2 = L('mkt2.js'), JOBS5 = ['mkt-scheduled', 'mkt2-scheduled', 'mkt-plan-scheduled', 'mkt-trends-scheduled', 'mkt-feat'].map(f => [f, require(path.join(SRC, f + '.js'))]);
if (L('mktfeat.js')._setNow) L('mktfeat.js')._setNow(() => NOW); if (MK2._setNow) MK2._setNow(() => NOW);
let BUD = 50e6; TT._D.gads = () => ({ configured: () => true, tokens: async () => ({ google: { refresh: 'r', customers: [{ id: '1234567890' }] } }), access: async () => 'AT', headers: () => ({ Authorization: 'Bearer AT' }), base: () => 'https://googleads.googleapis.com/v21',
  query: async (a, c, q) => /FROM campaign_criterion/.test(q) ? [] : [{ campaign: { id: '555', name: 'GrayCo LSA', status: 'ENABLED', resourceName: 'customers/1/campaigns/555' }, campaignBudget: { resourceName: 'customers/1/campaignBudgets/77', amountMicros: String(BUD) } }] });
TT._D.adsStatus = async () => ({ google: { configured: true, connected: true }, meta: { connected: true } });
const KINDS_ALL = ['social_post', 'soc_week', 'mkt_postretry', 'mkt_ad', 'mkt_addraft', 'mkt_spend', 'mkt_experiment', 'mkt_payout', 'mkt_campaign'], AUTOALL = () => { const m = {}; KINDS_ALL.forEach(k => { m[k] = { mode: 'auto', at: '2026-01-01' }; }); return { mode: m, pm: {} }; };
const worst = () => { fresh({ leads: clone(leads), projects: clone(JOBS.concat(projects)), gc_automations: Object.fromEntries(AUTO.LIST ? AUTO.LIST.map(a => [a.key || a[0], true]) : []), gc_appr_trust: AUTOALL() });
  KV.gc_mkt_v1.cfg.main = { id: 'main', at: '2026-12-01T00:00:00Z', apprStage: { stage: 3, since: '2026-11-01', known: ['post:custom:', 'post:tip:roofing', 'email:custom'] }, autopilot: { on: true, networks: ['facebook', 'instagram', 'gbp'], reviewThanks: true, ticked: {} }, socPlan: { on: true }, adsFocus: { restoration: 100 } };
  KV.gc_mkt_v1.media = Object.fromEntries(PIC.filter(x => x.tag === 'After').map(x => ['ph_' + x.id, { id: 'ph_' + x.id, best: true, jobId: x.jobId }]));
  KV.gc_mkt_v1.reviews = { r1: { id: 'r1', rating: 5, text: 'Great crew, on time.', name: 'Dana Whitlock', createdAt: '2026-12-20T15:00:00Z', at: '2026-12-20T15:00:00Z', reply: 'x', replyStatus: 'posted' } }; };
const OUTWARD = /graph\.facebook|ayrshare|mybusiness|googleads|tiktokapis|linkedin\.com|googleapis\.com\/upload/, wrote = () => OUT.filter(x => x.m !== 'GET' && OUTWARD.test(x.u) && !/oauth|searchStream|token/.test(x.u));

(async () => {
console.log('1. the worst case, two weeks of every server job');
worst(); await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); ok((await MM.settings()).autoPost === true, 'an Admin switched "Post by itself without a review" on');
const E = {}; for (let t = Date.parse('2026-12-20T15:03:00Z'); t < Date.parse('2027-01-03T03:00:00Z'); t += 3 * 36e5) { NOW = t; for (const [n, f] of JOBS5) { try { const r = await f.handler({ body: '{"next_run":"x"}', headers: {}, httpMethod: 'POST' }), b = JSON.parse(r.body || '{}'); JSON.stringify(b).replace(/"(\w*[eE]rror)":"([^"]{3,120})/g, (_, k, v) => { E[n + ' ' + k + ' ' + v] = 1; }); } catch (e) { E[n + ' ' + String(e && e.message || e)] = 1; } } }
const P1 = Object.values(KV.gc_mkt_v1.posts || {}), kinds = {}; q().forEach(x => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
ok(!wrote().length, 'nothing was posted, boosted, spent or changed at Facebook, Instagram, Google, TikTok or LinkedIn', wrote().slice(0, 3));
ok(P1.some(p => p.daily) && P1.some(p => p.holiday) && P1.some(p => p.socWeek) && q().some(x => x.kind === 'soc_week') && q().some(x => x.kind === 'social_post'), 'the drafts were still made by themselves: daily, holiday, the week (making and timing stays on)', { kinds, d: P1.filter(p => p.daily).length, h: P1.filter(p => p.holiday).length, w: P1.filter(p => p.socWeek).length, E: Object.keys(E).slice(0, 6) });
ok(P1.every(p => !/^(posted|approved|posting)$/.test(p.status) && !p.autoApproved), 'not one of them is approved', P1.filter(p => /^(posted|approved|posting)$/.test(p.status)).map(p => [p.id, p.approvedBy]));
ok(kinds.mkt_spend >= 1 && q().filter(x => x.kind === 'mkt_spend').every(x => x.status === 'waiting') && BUD === 50e6, 'the ad budget suggestions wait too, the budget at Google is as it was', kinds);
ok(P1.filter(p => p.scheduleAt && (p.socWeek || p.autopilot)).every(p => { const h = +new Date(p.scheduleAt).toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }); return h >= 7 && h < 19; }), 'every time it chose is between 7 AM and 7 PM');
{ const mp = (KV['~gc_mkt_plan'] || {}), mo = Object.values(mp.months || {}); ok(!Object.keys((mp.ads || {}).plans || {}).length, 'no day by day ad budget runs without an Apply', mp.ads && mp.ads.plans); ok(!P1.some(p => p.planDay), 'the month plan is only a plan: none of its days became a post', mo.map(m => m.status)); }

console.log('2. every kind waits, and who may say yes');
const put2 = (coll, id, o) => { (KV.gc_mkt_v1[coll] = KV.gc_mkt_v1[coll] || {})[id] = Object.assign({ id, status: 'draft', at: new Date(NOW).toISOString() }, o); return id; };
const MONEY = {
  'an ad change (mkt_ad)': async sys => { put2('adchanges', 'a1', { platform: 'meta', action: 'budget', campaignId: '9', campaignName: 'Storm', amount: 40, oldAmount: 20 }); return M.queueForApproval({ kind: 'mkt_ad', recId: 'a1', system: sys }, whoOf('admin'), core); },
  'an ad change at Google': async sys => { put2('adchanges', 'a1', { platform: 'google', action: 'pause', campaignId: '9', campaignName: 'Storm', customer: '1' }); return M.queueForApproval({ kind: 'mkt_ad', recId: 'a1', system: sys }, whoOf('admin'), core); },
  'an ad draft or boost (mkt_addraft)': async sys => { put2('addrafts', 'd1', { kind: 'boost', name: 'Water damage help', service: 'restoration', budget: 100 }); return M.queueForApproval({ kind: 'mkt_addraft', recId: 'd1', system: sys }, whoOf('admin'), core); },
  'an experiment': async sys => { put2('experiments', 'e1', { title: 'Two pictures', channel: 'Facebook', cost: 50, goal: 'more calls' }); return M.queueForApproval({ kind: 'mkt_experiment', recId: 'e1', system: sys }, whoOf('admin'), core); },
  'an ad budget suggestion (mkt_spend)': async () => { await TT.weekly({}); return { out: { id: (q().find(x => x.kind === 'mkt_spend') || {}).id } }; }
};
for (const k of Object.keys(MONEY)) { const bad = []; let made = 0;
  for (const sys of [true, false]) for (const w of ['office', 'mm1', 'mm2', 'pm', 'tech', 'est']) { worst(); at('2026-12-29T17:00:00Z'); await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); const r = await MONEY[k](sys), c = card(r.out && r.out.id); if (!c) { bad.push(['no card', r]); break; } made++;
    if (c.status !== 'waiting' || wrote().length) bad.push(['before', c.status, wrote().length]); await M.runDue({}); at('2026-12-31T17:00:00Z'); await M.runDue({}); await L('apprinbox.js').runRules({ rules: { paused: false, rules: { [c.kind]: { on: true, cap: 50, waitH: 0, customerOk: true } } }, now: NOW }); if (card(c.id).status !== 'waiting' || wrote().length) bad.push(['two days later', card(c.id).status]); at('2026-12-29T17:00:00Z');
    const x = await act(w, 'approve', c.id); if (x.status !== 403 || card(c.id).status !== 'waiting' || wrote().length) bad.push([w, x.status, card(c.id).status, wrote().length, say(x)]); }
  ok(!bad.length && made > 1, k + ': waits, never by itself; the office, the Marketing Manager, a PM and the others cannot say yes', bad.slice(0, 4)); }

console.log('3. the yes of an Admin');
worst(); at('2026-12-29T17:00:00Z'); { let r = await MONEY['an ad budget suggestion (mkt_spend)'](); const c = card(r.out.id), n0 = wrote().length; const S = (KV['~' + TT.KEY] || {}); r = await act('admin', 'approve', c.id); ok(!n0 && (r.status === 200 || /safety|cap/i.test(say(r))) && wrote().every(x => /googleads/.test(x.u)), 'a budget: only after the Admin\'s yes, and inside the safety rules', [r.status, say(r), wrote().length]); }
worst(); at('2026-12-29T17:00:00Z'); { const r = await MONEY['an ad change (mkt_ad)'](true); MK2._ = 0; const x = await act('admin', 'approve', r.out.id); ok(x.status === 200 && x.out.ok, 'an ad change: an Admin can', x); }
worst(); await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); at('2026-12-27T15:00:00Z'); { const SO2 = L('soc.js'); const pl = await SO2.scheduled({}); const c = wait().find(x => x.kind === 'soc_week'); at('2026-12-30T19:00:00Z'); await M.runDue({}); const n0 = wrote().length; at('2026-12-28T17:00:00Z'); const x = c && await act('admin', 'approve', c.id); await M.runDue({}); at('2026-12-28T20:00:00Z'); await M.runDue({}); await M.runDue({}); const W = wrote().map(y => y.u.slice(0, 90)), n = wrote().filter(y => /111\/(photos|feed)/.test(y.u)).length;
  ok(c && !n0 && x.status === 200 && n === 1, 'the week the CRM made waits, also with the switch on; after the yes Monday\'s goes out once', { W, st: Object.values(KV.gc_mkt_v1.posts).map(p => [p.id.slice(0, 9), p.status, p.scheduleAt, p.lastError]), c: c && c.id, n0, n, x: x && x.status }); }

worst(); await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); at('2026-12-27T15:00:00Z'); { ['w1', 'w2', 'w3'].forEach((x, i) => put(x, { socWeek: '2026-12-28', socDay: ['Mon', 'Wed', 'Fri'][i], socType: 'tip', socService: 'roofing', jobId: '', autopilot: true, caption: 'Check your gutters before the next rain in Bartlett.', scheduleAt: ['2026-12-28T18:00:00Z', '2026-12-30T18:00:00Z', '2027-01-01T17:00:00Z'][i] })); KV.gc_mkt_v1.socweeks = { '2026-12-28': { id: '2026-12-28', week: '2026-12-28', postIds: ['w1', 'w2', 'w3'], status: 'draft' } };
  const r = await M.queueForApproval({ kind: 'soc_week', recId: '2026-12-28', system: true }, { email: 'autopilot@grayco-cs.com', role: 'admin' }, core); for (const d of ['2026-12-28T18:05:00Z', '2026-12-30T18:05:00Z', '2027-01-01T18:05:00Z']) { at(d); await M.runDue({}); } ok(!r.out.auto && wait().length === 1 && !wrote().length, 'a week with nothing flagged, switch on: it still waits for a person', { r, n: wrote().length, p: post('w1').status }); }

console.log('4. changed after the yes');
const later = '2027-01-05T18:00:00Z', approved = async (k = 'admin') => { worst(); at('2026-12-29T17:00:00Z'); put('p1', { cal: true, status: 'draft', scheduleAt: '' }); let r = await PCAL.op('cal_drop', { id: 'p1', day: '2027-01-05' }, whoOf('mm1'), 'marketing', { core }); r = await act(k, 'approve', (wait()[0] || {}).id); return post('p1').status; };
for (const [w, b] of [['the words', { caption: 'New words about a roof in Bartlett.' }], ['the picture', { photoRef: 'sb:crm-files/a_C1.jpg' }]]) { const s0 = await approved(), r = await PCAL.op('cal_edit', Object.assign({ id: 'p1' }, b), whoOf('mm1'), 'marketing', { core }); at('2027-01-05T23:00:00Z'); await M.runDue({}); ok(s0 === 'approved' && post('p1').status === 'waiting' && wait().length === 1 && !wrote().length, w + ' changed by the Marketing Manager after the yes: it waits again and does not go out', { s0, r, st: post('p1').status, n: wrote().length }); }
{ const s0 = await approved(), r = await PCAL.op('cal_drop', { id: 'p1', day: '2027-01-06' }, whoOf('mm1'), 'marketing', { core }); at('2027-01-06T23:00:00Z'); await M.runDue({}); ok(s0 === 'approved' && post('p1').status === 'waiting' && !wrote().length, 'the time changed: the same', { r, st: post('p1').status }); }
{ const s0 = await approved(), x = clone(KV.gc_mkt_v1); x.posts.p1.caption = 'Changed on the page'; x.posts.p1.at = '2027-06-01T00:00:00Z'; const real = clone(KV.gc_mkt_v1); MM.mergeWrite(real, x, { name: 'Max Profile' }); const p = real.posts.p1; ok(s0 === 'approved' && p && p.status === 'draft', 'words changed on the page itself: back to a draft', p && p.status); }

console.log('5. a yes without a name is no yes');
worst(); at('2026-12-29T17:00:00Z'); await call(SOC, 'admin', { op: 'mm_settings', set: { autoPost: true } }); put('p1', { status: 'approved', scheduleAt: '2026-12-29T16:55:00Z' }); await M.runDue({}); await M.runDue({}); ok(!wrote().length && post('p1').status === 'waiting' && wait().length === 1, 'a post marked approved by nobody is not posted: it comes to Approvals', [post('p1').status, wait().length]);
put('p2', { status: 'approved', approvedBy: 'Autopilot', autoApproved: true, autopilot: true, scheduleAt: '2026-12-29T16:55:00Z' }); await M.runDue({}); ok(!wrote().length && post('p2').status === 'waiting', 'one the CRM let through by itself: the same, also with the switch on', post('p2').status);
put('p3', { status: 'approved', approvedBy: 'Ann Admin', approvedEmail: PEOPLE.admin[1], networks: ['facebook'], scheduleAt: '2026-12-29T16:55:00Z' }); await M.runDue({}); ok(post('p3').status === 'posted' && wrote().length === 1, 'one a person approved goes out', [post('p3').status, wrote().length]);
Date.now = RD; console.log('ADSASK_fn ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
