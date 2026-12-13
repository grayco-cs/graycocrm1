// test_SUBGROUPS.mjs <build-dir> — patch SUBGROUPS (owner 12/10: "I need different groups of subs I can all invite for something, like types
// of jobs … I have the stars for favourites, but I need groups, and to be able to create them too"). Offline: the CRM (harness computers) with
// the REAL bid-hub.js on qaa_world's in-memory Supabase; the gc_kv row gc_sub_groups answered here with real compare-and-swap rules (PATCH
// …&updated_at=eq.<read> → [] when someone wrote in between). Made-up companies / e-mails only; nothing leaves this computer.
//   picker: ➕ New group inline from the ticked subs (no popups); one tap ticks a group, tap again / ✕ unticks; an empty group by Enter;
//   ✏️ Groups: add / remove subs from the same list, rename, archive (inline ask, kept, never purged) and ↩ Restore; the sub's page chips.
//   two editors: a stale copy never wipes another's group; two saves at the same moment both land (CAS + retry); a blank cloud answer never
//   writes. role gate: an estimator edits; a superintendent uses the groups but has no ➕ New group / ✏️ Groups.
//   SHOTS=<dir>: the picker with group chips, the New group form, the editor.
//   patch SUBGROUPS2 (bid site 👥 Sub groups: rule groups, cleanup, gaps, auto-invite default OFF) runs first in its own process
//   (tools/tests/subgroups2_part.mjs); its PASS / FAIL lines count here. SHOTS adds the groups list, a group's members + preview, the cleanup
//   list, the auto-invite switches and 👥 Invite a group.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, SBH } = W; const H = W.H;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
{ const { spawnSync } = await import('child_process'); const here = path.dirname(new URL(import.meta.url).pathname);
  const P = spawnSync(process.execPath, [path.join(here, 'subgroups2_part.mjs'), BUILD], { encoding: 'utf8', env: process.env, timeout: 600000, maxBuffer: 1 << 26 });
  const out = (P.stdout || '') + (P.stderr || ''); process.stdout.write(out);
  out.split('\n').forEach(l => { if (/^PASS /.test(l)) R.push(true); else if (/^FAIL /.test(l)) R.push(false); });
  if (!/SUBGROUPS2 \d+\/\d+/.test(out)) ok('SUBGROUPS2 part ran to the end', false, out.slice(-600)); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.install();
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const acc = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin'), A1 = ADM[0], A2 = ADM[1], EST = acc('u-sbiffle'), SUP = acc('u-pm');
H.resetCloud(); H.cset('schedule', []);
H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: A1, role: 'Admin', active: true }, { id: 'c2', name: 'Demo Owner Two', email: A2, role: 'Admin', active: true },
  { id: 'c3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }, { id: 'c4', name: 'Demo Super', email: SUP, role: 'Superintendent', active: true }]);
H.cset('leads', [{ id: 'L_ENG', name: 'Demo Clinic — tenant finish', stage: 'Bidding', type: 'Commercial', address: '1 Demo St', city: 'Tupelo', state: 'MS', bidDue: DAY(14) + 'T14:00', scope: 'Tenant finish', createdAt: now }]);
const SUBS = [['v1', 'Cool Air HVAC', 'hvac@cool.test', 'HVAC', 'preferred'], ['v2', 'Pipe Pros', 'plumb@pipe.test', 'Plumbing'], ['v3', 'Roof Top Roofing', 'roof@rooftop.test', 'Roofing'],
  ['v4', 'Shingle Bros', 'shingle@shingle.test', 'Roofing'], ['v5', 'North Paint', 'paint@north.test', 'Painting'], ['v6', 'TI Framers', 'frame@tiframe.test', 'Framing']];
H.cset('vendors', SUBS.map(([id, name, email, trade, flag]) => Object.assign({ id, name, company: name, email, trade, isSub: true }, flag ? { subFlag: flag } : {})));
ADM.forEach(e => DB.gc_staff.push({ email: e, name: 'Demo Owner', role: 'admin', active: true }));

/* ── the gc_sub_groups row: real CAS rules ── */
const KEY = 'gc_sub_groups', CAS = { patches: 0, conflicts: 0, posts: 0, other: [], slow: 0, blankFor: null, log: [] };
const row = () => H.cloud.get(KEY) || null;
const groupsNow = () => { const r = row(); return r && r.value && r.value.groups ? Object.values(r.value.groups) : []; };
const gByName = n => groupsNow().find(g => g.name === n) || null;
let tick = 0;
const stamp = () => { tick = Math.max(Date.now(), tick + 1); return new Date(tick).toISOString(); };
async function casRoute(C, tag){
  await C.ctx.route(u => { const x = new URL(u); return x.host === SBH && x.pathname === '/rest/v1/gc_kv'; }, async r => {
    const rq = r.request(), u = new URL(rq.url()), m = rq.method(), body = rq.postData() || '';
    const keyQ = u.searchParams.get('key') || '';
    const hdr = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (m === 'GET' && keyQ === 'eq.' + KEY) {
      if (CAS.blankFor === tag) return r.fulfill({ status: 200, headers: hdr, body: '[]' });   /* this computer's reads come back blank */
      const x = row(); return r.fulfill({ status: 200, headers: hdr, body: JSON.stringify(x ? [{ value: x.value, updated_at: x.updated_at }] : []) });
    }
    if (m === 'PATCH' && keyQ === 'eq.' + KEY) {
      CAS.patches++; const want = u.searchParams.get('updated_at'); const b = JSON.parse(body); const L = { tag, m, t: Date.now(), want, by: (Object.values((b.value || {}).groups || {}).sort((x, y) => x.updatedAt < y.updatedAt ? 1 : -1)[0] || {}).updatedBy }; CAS.log.push(L);
      if (CAS.slow) await sleep(CAS.slow);
      const x = row();
      L.done = Date.now(); if (!x || (want && want !== 'eq.' + x.updated_at)) { L.res = 'conflict'; CAS.conflicts++; return r.fulfill({ status: 200, headers: hdr, body: '[]' }); }
      const nx = { key: KEY, value: b.value, updated_at: stamp() }; H.cloud.set(KEY, nx); L.res = 'written';
      return r.fulfill({ status: 200, headers: hdr, body: JSON.stringify([nx]) });
    }
    if ((m === 'POST' || m === 'PATCH') && body.indexOf('"' + KEY + '"') >= 0) {
      let b = null; try { b = JSON.parse(body); } catch (e) {}
      if (Array.isArray(b) || !b || b.key !== KEY) { CAS.other.push({ tag, m, len: body.length }); return r.fallback(); }   /* a sync engine writing the row: must never happen */
      CAS.posts++; const pref = rq.headers()['prefer'] || '';
      if (row() && /ignore-duplicates/.test(pref)) { CAS.conflicts++; return r.fulfill({ status: 201, headers: hdr, body: '[]' }); }
      const nx = { key: KEY, value: b.value, updated_at: stamp() }; H.cloud.set(KEY, nx);
      return r.fulfill({ status: 201, headers: hdr, body: JSON.stringify([nx]) });
    }
    return r.fallback();
  });
}
/* a computer whose bid-hub ?subs=1 is answered with a fixed list (the role-gate people) */
const FAKE_SUBS = SUBS.map(([id, name, email, trade, flag]) => ({ email, name, company: name, trade, trades: [trade], flag: flag || '', crmId: id, coId: id, onBidSite: true }));
async function fakeHub(C){ await C.ctx.route(u => /\/\.netlify\/functions\/bid-hub/.test(u), r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ subs: FAKE_SUBS }) })); }

const OPEN = [];
const shot = async (C, sel, name) => { if (!SHOTS) return; try { const el = await C.page().$(sel); if (el) await el.screenshot({ path: path.join(SHOTS, name) }); } catch (e) { console.log('shot ' + name + ': ' + e.message); } };
const ROOT = '#gcbp-modal [data-iv-root]';
const picker = (C, root) => C.ev(r => { const m = document.querySelector(r); if (!m) return null;
  return { txt: m.innerText, on: Array.from(m.querySelectorAll('[data-iv-tick]')).filter(x => x.checked && !x.disabled).map(x => x.getAttribute('data-iv-tick')).sort(),
    chips: Array.from(m.querySelectorAll('[data-sg-group]')).map(x => ({ id: x.getAttribute('data-sg-group'), on: x.classList.contains('on'), t: x.innerText.trim() })),
    canNew: !!m.querySelector('[data-sg="new"]'), canEdit: !!m.querySelector('[data-sg="edit"]'), msg: (m.querySelector('[data-sg-msg]') || {}).innerText || '' }; }, root || ROOT);
const chipOf = async (C, name, root) => ((await picker(C, root)) || { chips: [] }).chips.find(c => c.t.indexOf(name) >= 0) || null;
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(200); } return null; };
try {
  /* ═══ A: an admin, 📢 Put on bid portal → ✉️ Invite subs ═══ */
  const A = await H.computer(A1, { build: BUILD }); OPEN.push(A);
  await W.wireCrm(A, BUILD, F); await casRoute(A, 'A');
  ok('0 the admin signs in', await H.signIn(A, A1, 60000));
  await H.waitFor(A, () => !!(window._gcBidPost && window._gcBidInvite && window._gcSubGroups && window._crm && (window._crm.leads || []).some(l => l && l.id === 'L_ENG')), null, 90000);
  await A.ev(() => window._gcBidPost.open({ leadId: 'L_ENG' }));
  await H.waitFor(A, () => { const m = document.querySelector('#gcbp-modal [data-iv-root]'); return m && m.querySelector('[data-iv="star"]') && window._gcSubGroups.state().loaded ? 1 : 0; }, null, 30000);
  let p = await picker(A);
  ok('1 the picker reads the groups (none yet): ⭐ Add my Preferred group as before, ➕ New group next to it, no ✏️ Groups yet', !!p && /⭐ Add my Preferred group \(1\)/.test(p.txt) && p.canNew && !p.canEdit && !p.chips.length, p);
  const pg = A.page();
  for (const [q, e] of [['roof top', 'roof@rooftop.test'], ['shingle', 'shingle@shingle.test']]) { await pg.fill(ROOT + ' [data-iv-q]', q); await pg.click(ROOT + ' [data-iv-hits] [data-e="' + e + '"]'); }
  p = await picker(A);
  ok('2 two subs ticked by search (the existing way)', p.on.join() === 'roof@rooftop.test,shingle@shingle.test', p.on);
  await pg.click(ROOT + ' [data-sg="new"]');
  await pg.waitForSelector(ROOT + ' [data-sg-new]', { timeout: 5000 });
  const nf = await A.ev(r => { const m = document.querySelector(r + ' [data-sg-new]'); return { txt: m.innerText, from: m.querySelector('[data-sg-from]').checked, focus: document.activeElement && document.activeElement.hasAttribute('data-sg-name') }; }, ROOT);
  ok('3 ➕ New group opens INLINE (a name box, emoji / colour, "Start with the 2 ticked subs" ticked) — no prompt()', /Start with the 2 ticked subs/.test(nf.txt) && nf.from && nf.focus && !A.dialogs.length, nf);
  await pg.fill(ROOT + ' [data-sg-name]', 'Roofing');
  await pg.click(ROOT + ' [data-sg="nemo"][data-v="🏠"]'); await pg.click(ROOT + ' [data-sg="ncol"][data-v="#d97706"]');
  ok('3b the typed name stays when an emoji / colour is picked', await A.ev(r => document.querySelector(r + ' [data-sg-name]').value, ROOT) === 'Roofing');
  await shot(A, ROOT, '2_new_group_form.png');
  await pg.click(ROOT + ' [data-sg="create"]');
  const made = await until(async () => { const g = gByName('Roofing'); const c = await chipOf(A, 'Roofing'); return g && c ? { g, c } : null; });
  ok('4 Create group → saved in gc_kv gc_sub_groups: the 2 ticked subs (by CRM id), 🏠, colour, createdBy, updatedAt, not archived; a "➕/✓ 🏠 Roofing (2)" chip', !!made && made.g.subs.slice().sort().join() === 'v3,v4' && made.g.emoji === '🏠' && made.g.color === '#d97706'
    && !!made.g.createdBy && !!made.g.updatedAt && made.g.archived === false && /🏠 Roofing \(2\)/.test(made.c.t) && made.c.on, made);
  p = await picker(A);
  ok('5 the subs stay ticked and nothing was sent (groups send nothing)', p.on.join() === 'roof@rooftop.test,shingle@shingle.test' && !A.fn.some(f => f.name === 'bid-hub' && f.body && f.body.op === 'invite') && /✓ Group “Roofing” saved with 2 subs/.test(p.msg), { on: p.on, msg: p.msg });
  const gid = made.g.id;
  await pg.click(ROOT + ' [data-sg="off"][data-g="' + gid + '"]');
  p = await picker(A);
  ok('6 the chip\'s ✕ unticks every sub in the group', p.on.length === 0 && !(await chipOf(A, 'Roofing')).on, p.on);
  await pg.click(ROOT + ' [data-sg="tog"][data-g="' + gid + '"]');
  p = await picker(A);
  ok('7 one tap on "➕ 🏠 Roofing (2)" ticks both again', p.on.join() === 'roof@rooftop.test,shingle@shingle.test' && (await chipOf(A, 'Roofing')).on, p);
  await pg.click(ROOT + ' [data-sg="tog"][data-g="' + gid + '"]');
  p = await picker(A);
  ok('8 tapping it again unticks them', p.on.length === 0, p.on);

  /* an empty group, by Enter */
  await pg.click(ROOT + ' [data-sg="new"]');
  const dis = await A.ev(r => document.querySelector(r + ' [data-sg-from]').disabled, ROOT);
  await pg.fill(ROOT + ' [data-sg-name]', 'Commercial TI'); await pg.press(ROOT + ' [data-sg-name]', 'Enter');
  const ti = await until(() => gByName('Commercial TI'));
  ok('9 nothing ticked → the group starts empty ("left empty"); Enter creates it', dis && !!ti && ti.subs.length === 0, ti);
  await pg.click(ROOT + ' [data-sg="new"]'); await pg.fill(ROOT + ' [data-sg-name]', 'roofing'); await pg.click(ROOT + ' [data-sg="create"]');
  p = await picker(A);
  ok('10 a name already used is refused inline (no second "Roofing")', /already a group called/.test(p.msg) && groupsNow().filter(g => /^roofing$/i.test(g.name)).length === 1, p.msg);
  await pg.click(ROOT + ' [data-sg="close"]');
  await shot(A, ROOT, '1_picker_group_chips.png');

  /* ✏️ Groups */
  await pg.click(ROOT + ' [data-sg="edit"]');
  await pg.waitForSelector(ROOT + ' [data-sg-editor]', { timeout: 5000 });
  await pg.click(ROOT + ' [data-sg="open"][data-g="' + ti.id + '"]');
  for (const [q, k] of [['paint', 'v5'], ['framing', 'v6']]) { await pg.fill(ROOT + ' [data-sg-q]', q); await pg.click(ROOT + ' [data-sg-hits] [data-sg="addm"][data-k="' + k + '"]'); await until(() => (gByName('Commercial TI') || { subs: [] }).subs.includes(k)); }
  ok('11 ✏️ Groups → Edit → search the same list → ＋ adds North Paint and TI Framers', (gByName('Commercial TI') || {}).subs.join() === 'v5,v6', gByName('Commercial TI'));
  await pg.click(ROOT + ' [data-sg-member="v5"] [data-sg="rm"]');
  ok('12 ✕ on a member takes it out', !!(await until(() => (gByName('Commercial TI') || { subs: ['x', 'y'] }).subs.join() === 'v6')), gByName('Commercial TI'));
  await pg.fill(ROOT + ' [data-sg-rn]', 'Commercial TI work'); await pg.click(ROOT + ' [data-sg="eemo"][data-v="🏢"]'); await pg.click(ROOT + ' [data-sg="ren"]');
  const rn = await until(() => gByName('Commercial TI work'));
  ok('13 rename + emoji → saved (same id, the members kept)', !!rn && rn.id === ti.id && rn.emoji === '🏢' && rn.subs.join() === 'v6', rn);
  await sleep(300); await shot(A, ROOT, '3_groups_editor.png');
  await pg.click(ROOT + ' [data-sg="arch"][data-g="' + ti.id + '"]');
  const ask = await A.ev(r => document.querySelector(r + ' [data-sg-editor]').innerText, ROOT);
  ok('14 🗄 Archive asks inline ("nothing is deleted") — no confirm()', /Archive “Commercial TI work”\? It leaves the picker; nothing is deleted/.test(ask) && !A.dialogs.length, ask);
  await pg.click(ROOT + ' [data-sg="archok"][data-g="' + ti.id + '"]');
  const ar = await until(async () => { const g = groupsNow().find(x => x.id === ti.id); return g && g.archived && !(await chipOf(A, 'Commercial TI work')) ? g : null; });
  ok('15 archived: off the picker, still in the setting with its members (never purged)', !!ar && ar.subs.join() === 'v6' && !!ar.archivedAt, ar);
  await pg.click(ROOT + ' [data-sg="restore"][data-g="' + ti.id + '"]');
  const back = await until(async () => { const g = groupsNow().find(x => x.id === ti.id); return g && !g.archived && (await chipOf(A, 'Commercial TI work')) ? g : null; });
  ok('16 ↩ Restore puts it back in the picker', !!back, groupsNow());
  await pg.click(ROOT + ' [data-sg="close"]');
  await pg.click(ROOT + ' [data-sg="tog"][data-g="' + ti.id + '"]');
  ok('17 its chip ticks TI Framers', (await picker(A)).on.join() === 'frame@tiframe.test');

  /* ═══ B: a second admin, the same picker — two editors ═══ */
  const B = await H.computer(A2, { build: BUILD }); OPEN.push(B);
  await W.wireCrm(B, BUILD, F); await casRoute(B, 'B');
  ok('18 a second admin signs in', await H.signIn(B, A2, 60000));
  await H.waitFor(B, () => !!(window._gcBidInvite && window._gcSubGroups), null, 90000);
  const mountTest = C => C.ev(() => { let d = document.getElementById('sgtest'); if (!d) { d = document.createElement('div'); d.id = 'sgtest'; d.style.cssText = 'position:relative;z-index:2147483000;background:#fff;max-width:760px'; document.body.prepend(d); }
    window.__sgp = window._gcBidInvite.create({ jobId: '', fresh: true, trades: () => [], vis: () => 'public' }); window.__sgp.mount(d); return true; });
  await mountTest(B);
  await H.waitFor(B, () => { const m = document.querySelector('#sgtest'); return m && m.querySelector('[data-sg-group]') ? 1 : 0; }, null, 30000);
  ok('19 B sees both groups', ((await picker(B, '#sgtest')) || { chips: [] }).chips.length === 2, await picker(B, '#sgtest'));
  /* A makes "Tupelo area"; B, with its older copy, makes "Residential remodel" — B reads the cloud first */
  await A.ev(() => window._gcSubGroups.save('sg_tup', () => ({ id: 'sg_tup', name: 'Tupelo area', emoji: '📍', subs: ['v1'], labels: {}, createdBy: 'A', archived: false })));
  const bp = B.page();
  await bp.click('#sgtest [data-sg="new"]'); await bp.fill('#sgtest [data-sg-name]', 'Residential remodel'); await bp.click('#sgtest [data-sg="create"]');
  await until(() => gByName('Residential remodel'));
  const names = groupsNow().map(g => g.name).sort().join();
  ok('20 two editors, different groups: B\'s save (from an older copy) keeps A\'s new group — all four are there', names === 'Commercial TI work,Residential remodel,Roofing,Tupelo area', names);
  await until(async () => ((await picker(B, '#sgtest')) || { chips: [] }).chips.length === 4, 5000);
  ok('21 B\'s picker now shows A\'s group too', ((await picker(B, '#sgtest')) || { chips: [] }).chips.some(c => /📍 Tupelo area/.test(c.t)));
  /* the same moment: A renames Roofing while B adds Pipe Pros to it — both read the same row, the second PATCH loses the CAS and re-reads */
  CAS.slow = 400; const c0 = CAS.conflicts;
  const [ra, rb] = await Promise.all([
    A.ev(id => window._gcSubGroups.save(id, g => { g.name = 'Roofing crews'; return g; }), gid),
    B.ev(id => window._gcSubGroups.save(id, g => { if (g.subs.indexOf('v2') < 0) g.subs.push('v2'); return g; }), gid)]);
  CAS.slow = 0;
  const rc = groupsNow().find(g => g.id === gid);
  ok('22 two saves at the same moment on the same group: both land (the loser re-reads and re-applies its one change)', ra.ok && rb.ok && rc.name === 'Roofing crews' && rc.subs.slice().sort().join() === 'v2,v3,v4' && CAS.conflicts > c0 && groupsNow().length === 4, { ra, rb, rc, conflicts: CAS.conflicts - c0 });
  /* a blank answer from the cloud never writes */
  /* no save of either editor still running (check 22's are awaited; this makes sure), then B's reads come back blank */
  await until(async () => !(await A.ev(() => window._gcSubGroups.state().saving)) && !(await B.ev(() => window._gcSubGroups.state().saving)), 10000);
  const w0 = CAS.patches + CAS.posts, l0 = CAS.log.length; CAS.blankFor = 'B';
  const rbl = await B.ev(id => window._gcSubGroups.save(id, g => { g.subs = []; return g; }), gid); CAS.blankFor = null;
  ok('23 a blank cloud answer (stale / emptied copy) → nothing written, the person is told', !rbl.ok && /did not come back/.test(rbl.msg) && CAS.patches + CAS.posts === w0 && !CAS.log.slice(l0).length && groupsNow().find(g => g.id === gid).subs.length === 3, { rbl, w: CAS.patches + CAS.posts - w0, after: CAS.log.slice(l0) });

  /* ═══ the sub's page ═══ */
  await A.ev(() => window._gcSubGroups.load(true));
  const opened = await A.ev(() => { try { return !!window._gcSub360('v6'); } catch (e) { return String(e && e.message); } });
  const rec = await until(() => A.ev(() => { const m = document.querySelector('[data-sg-rec="v6"]'); return m && !/Loading/.test(m.innerText) ? m.innerText : null; }), 15000);
  ok('24 the sub\'s page (🧰 Overview) shows 👥 Groups: ✓ the ones it is in, ＋ the others', opened === true && !!rec && /✓ 🏢 Commercial TI work/.test(rec) && /＋ 🏠 Roofing crews/.test(rec), { opened, rec });
  await A.page().click('[data-sg-rec="v6"] [data-sgr="in"][data-g="' + gid + '"]');
  ok('25 ＋ Roofing crews on the sub\'s page → saved', !!(await until(() => groupsNow().find(g => g.id === gid).subs.includes('v6'))));
  await until(() => A.ev(id => !!document.querySelector('[data-sg-rec="v6"] [data-sgr="out"][data-g="' + id + '"]'), gid));
  await A.page().click('[data-sg-rec="v6"] [data-sgr="out"][data-g="' + gid + '"]');
  ok('26 ✓ … ✕ takes it out again', !!(await until(() => !groupsNow().find(g => g.id === gid).subs.includes('v6'))));
  await B.close(); OPEN.splice(OPEN.indexOf(B), 1);

  /* ═══ role gate ═══ */
  const D2 = await H.computer(EST, { build: BUILD }); OPEN.push(D2);
  await fakeHub(D2); await casRoute(D2, 'D');
  ok('27 an estimator signs in', await H.signIn(D2, EST, 60000));
  await H.waitFor(D2, () => !!(window._gcBidInvite && window._gcSubGroups), null, 90000);
  await mountTest(D2);
  const pd = await until(async () => { const x = await picker(D2, '#sgtest'); return x && x.chips.length ? x : null; }, 30000);
  ok('28 estimator: the groups, ➕ New group and ✏️ Groups (creates / edits by role)', !!pd && pd.canNew && pd.canEdit && await D2.ev(() => window._gcSubGroups.canEdit()), pd);
  await D2.close(); OPEN.splice(OPEN.indexOf(D2), 1);
  const S = await H.computer(SUP, { build: BUILD }); OPEN.push(S);
  await fakeHub(S); await casRoute(S, 'S');
  ok('29 a superintendent signs in', await H.signIn(S, SUP, 60000));
  await H.waitFor(S, () => !!(window._gcBidInvite && window._gcSubGroups), null, 90000);
  await mountTest(S);
  const ps = await until(async () => { const x = await picker(S, '#sgtest'); return x && x.chips.length ? x : null; }, 30000);
  ok('30 superintendent: sees and uses the groups but has no ➕ New group / ✏️ Groups', !!ps && !ps.canNew && !ps.canEdit && ps.chips.length === 4 && !(await S.ev(() => window._gcSubGroups.canEdit())), ps);
  await S.page().click('#sgtest [data-sg="tog"][data-g="' + gid + '"]', { timeout: 5000 }).catch(() => {});
  ok('31 superintendent: one tap ticks the group\'s subs', ((await picker(S, '#sgtest')) || {}).on.join() === 'plumb@pipe.test,roof@rooftop.test,shingle@shingle.test', await picker(S, '#sgtest'));
  const sw0 = CAS.patches + CAS.posts;
  const sv = await S.ev(() => { const h = window._gcSubGroups.recHtml({ id: 'v3', name: 'Roof Top Roofing' }); return { h, n: (h.match(/data-sgr=/g) || []).length }; });
  ok('32 superintendent: the sub\'s page lists its groups read-only (no add / remove buttons), nothing written', sv.n === 0 && CAS.patches + CAS.posts === sw0, sv);

  ok('33 every write of gc_sub_groups was the one-row compare-and-swap (no sync engine pushed a copy)', CAS.other.length === 0 && CAS.patches > 0, CAS);
  const errs = OPEN.concat([A]).flatMap(c => c.errs).filter(e => /subgroup|gcsg|data-sg|_gcSubGroups/i.test(e));
  ok('34 no popups and no page errors from the groups', !A.dialogs.length && !S.dialogs.length && !errs.length, { d: A.dialogs, errs });
} finally { for (const c of OPEN) await c.close().catch(() => {}); }
const n = R.filter(Boolean).length; console.log('SUBGROUPS ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
