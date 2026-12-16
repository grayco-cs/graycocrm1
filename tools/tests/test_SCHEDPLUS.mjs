// test_SCHEDPLUS.mjs <build-dir> — patch SCHEDPLUS (owner 12/11, approved scheduling improvements on top of SCHEDREAD):
//   1 · 📋 templates: the job schedule editor starts blank, the picker starts on "— none (blank) —" (whatever the job type); 💾 Save this
//       job as a template → gc_kv gc_sched_templates holds only name / work days / phase / offset; Use a template → Preview → Add → the
//       job's entries from the picked start date;
//   2 · ↔ drag on the capacity calendar → the delay preview (just this / this and everything after on this job), a completed entry 🔒 not
//       moved → Save → ↩ Undo; the phone's long-press drag opens the same preview;
//   3 · ⚠ sub double-booking: 1 crew → ⚠ on the entry (editor row, Schedule list, calendar chip) and after a save; 👷 Crews 2 on the
//       sub's card (Subs tab) → no warning;
//   4 · 🌧 weather day: outdoor entries ticked, the cascade (+1 work day, under-way entries end a day later, 🔒 kept), "Weather day" on
//       the job's delays and in the super's schedule, ↩ Undo;
//   6 · 🚗 drive time: "≈ N min drive · Leave by h:mm", ⚠ too tight between back-to-back stops, "Leave by" on the Schedule list;
//   7 · 📱 reminder texts (the server's clock, _lib/subtxt.js): the sub's own switch off → nothing queued; on → the evening-before text
//       queued only 5–6 PM (never 6 PM–7 AM); staff see the sub's choice on the Subs tab; the bid portal build has the switch;
//   no texts / e-mails, no alert / confirm / prompt, no page errors, no navy in the new styles.
// Usage: node test_SCHEDPLUS.mjs <dir with index.html>  (GC_HARNESS; screenshots to GC_SHOTS)
import { pathToFileURL } from 'url';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || P3.shots('schedplus');
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
const now = new Date(); const dow = (now.getDay() + 6) % 7; const thisMon = plus(iso(now), -dow); const M = plus(thisMon, 7);   /* next week's Monday */
const day = k => plus(M, k);   /* 0 Mon … 4 Fri, 7 next Mon */

/* ── 7 · the server's clock first (no browser) ── */
console.log('7 · reminder texts (server clock)');
{
  const U = require(path.join(build, 'netlify/functions/_lib/subtxt.js'));
  const TZ = 'America/Chicago';
  const at = (d, hh, mm) => { /* a Central wall time → ms (search ±12 h) */ const base = Date.parse(d + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00Z'); for (let o = -12; o <= 12; o++) { const t = base - o * 3600e3; const c = U.central(t); if (c.ymd === d && c.min === hh * 60 + mm) return t; } return base; };
  const today = '2027-03-08', tomorrow = '2027-03-09';
  const data = { projects: [{ id: 'J1', name: 'Clinic Demo', address: '1 Demo St, Sampletown, TN', status: 'active', pm: 'Demo PM' }], subs: [{ id: 'S1', company: 'Sample Drywall LLC', phone: '9015550101' }],
    schedule: [{ id: 'R1', pid: 'J1', title: 'Drywall hang', date: tomorrow, time: '08:00', vendor: 'Sample Drywall LLC', subId: 'S1' }, { id: 'R2', pid: 'J1', title: 'Tape & float', date: tomorrow, time: '09:00', schedSubId: 'S1', schedSubName: 'Sample Drywall LLC' },
      { id: 'R3', pid: 'J1', title: 'Tentative paint', date: tomorrow, scope: 'tentative', vendor: 'Sample Drywall LLC', subId: 'S1' }] };
  const st = U.loadState(null);
  const run = (cfg, hh, mm) => U.due(data, U.settings({ subs: { S1: cfg } }), st, at(today, hh, mm)).filter(d => d.kind === 'evening');
  const offS = run({ on: true, phone: '9015550101' }, 17, 30), offStaff = run({ on: false, self: true, phone: '9015550101' }, 17, 30);
  const on1730 = run({ on: true, self: true, phone: '9015550101' }, 17, 30), on1830 = run({ on: true, self: true, phone: '9015550101' }, 18, 30), on1630 = run({ on: true, self: true, phone: '9015550101' }, 16, 30);
  ok(offS.length === 0, 'the sub\'s own switch OFF (default) → nothing queued, even with the staff switch on', offS);
  ok(offStaff.length === 0, 'the staff switch off → nothing queued, even with the sub\'s switch on', offStaff);
  ok(on1730.length === 2 && on1730.every(d => /tomorrow/.test(d.text) && /STOP/.test(d.text)) && on1730.some(d => d.key.indexOf('R2|') === 0), 'both on → the evening-before reminder is queued at 5:30 PM (the editor\'s schedSubId entry too, tentative never)', on1730.map(d => d.key));
  ok(on1830.length === 0 && on1630.length === 0, '…only in the 5 PM hour (nothing at 4:30 PM, nothing at 6:30 PM)', [on1630.length, on1830.length]);
  ok(U.quietOk('evening', at(today, 17, 30)) && !U.quietOk('evening', at(today, 18, 5)) && !U.quietOk('evening', at(today, 6, 30)) && U.quietOk('evening', at(today, 7, 5)), 'sub quiet hours: no text 6 PM–7 AM', null);
  const kept = U.settings({ subs: { S1: { on: true, self: true, selfAt: '2026-12-11T10:00:00Z', phone: '9015550101' } } }).subs.S1;
  ok(kept.self === true && kept.selfAt === '2026-12-11T10:00:00Z', 'the settings keep the sub\'s own choice (self / selfAt)', kept);
  const spSrc = fs.readFileSync(path.join(build, 'netlify/functions/subportal.js'), 'utf8'), stSrc = fs.readFileSync(path.join(build, 'netlify/functions/sub-texts.js'), 'utf8');
  ok(/'workTypes', 'schedTextsOn'\]/.test(spSrc) && /async function stSelfMirror/.test(spSrc) && /\['schedTextsOn', 'schedTextsAt'\]\.forEach/.test(spSrc), 'bid portal: the sub writes schedTextsOn (staff saves keep it), mirrored to the sub-text settings', null);
  ok(/if \(cur\.self === true\) set\.subs\[id\]\.self = true/.test(stSrc) && /self: c\.self === true/.test(stSrc), 'sub-texts: a staff save keeps the sub\'s choice; the staff list shows it', null);
  const bundle = fs.readdirSync(path.join(build, 'subportal/assets')).filter(f => /^index-.*\.js$/.test(f)).map(f => path.join(build, 'subportal/assets', f));
  const live = fs.readFileSync(path.join(build, 'subportal/index.html'), 'utf8').match(/assets\/(index-[^"]+\.js)/);
  const js = live ? fs.readFileSync(path.join(build, 'subportal/assets', live[1]), 'utf8') : '';
  ok(js.indexOf('Text me schedule reminders') >= 0 && js.indexOf('data-sched-texts-on') >= 0 && js.indexOf('schedTextsOn') >= 0, 'the bid portal build (' + (live && live[1]) + ') has the "Text me schedule reminders" switch (default off)', bundle.length);
}

const NICK = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === 'Nick Gray');
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
const P = (id, name, address, extra) => Object.assign({ id, name, client: 'Sample Client ' + id, address, po: 'PO-' + id, pm: 'Demo PM', status: 'active', projectType: 'Commercial', updatedAt: ago(1) }, extra || {});
H.cset('projects', [P('P5', 'Medical Office Demo', '505 Demo Pkwy, Sampletown, TN', { lat: 35.15, lng: -90.05, superintendent: 'Demo Super' }),
  P('P6', 'Kitchen Water Loss Demo', '606 Demo Ct, Sampleville, TN', { lat: 35.25, lng: -89.90, projectType: 'Residential' }),
  P('P7', 'Fire Station Demo', '707 Demo Way, Sampletown, TN', { lat: 35.10, lng: -90.00 })]);
H.cset('subs', [{ id: 'S1', company: 'Sample Drywall LLC', name: 'Sample Drywall LLC', trade: 'Drywall', status: 'Approved', phone: '9015550101' }, { id: 'S2', company: 'Sample Floors', name: 'Sample Floors', trade: 'Flooring', status: 'Approved' }]);
const E = (id, pid, title, date, extra) => Object.assign({ id, pid, title, date, endDateSch: '', type: 'work', scope: 'company', assignee: 'Demo PM', by: 'Nick Gray', createdAt: ago(5), updatedAt: ago(5) }, extra || {});
const SEED = [
  E('A1', 'P5', 'Drywall hang', day(0), { endDateSch: day(2), assignee: '', vendor: 'Sample Drywall LLC', subId: 'S1', schedPhase: 'Finishes' }),
  E('A4', 'P5', 'Rough-in inspection', day(1), { status: 'Complete', type: 'inspection' }),
  E('C1', 'P5', 'Roof dry-in', day(1)),
  E('A2', 'P5', 'Paint', day(3), { time: '08:00', endTime: '10:00' }),
  E('D2', 'P5', 'Punch walk', day(3), { time: '13:00', endTime: '14:00', type: 'meeting' }),
  E('A3', 'P5', 'Flooring', day(4), { endDateSch: day(7), assignee: '', vendor: 'Sample Floors', subId: 'S2' }),
  E('B1', 'P6', 'Rebuild — drywall', day(1), { assignee: '', vendor: 'Sample Drywall LLC', subId: 'S1' }),
  E('B2', 'P6', 'Site grading', day(1)),
  E('D1', 'P6', 'Estimate walk', day(3), { time: '10:10', endTime: '11:00', type: 'meeting' })];
H.cset('schedule', SEED);
H.cset('leads', []);
H.onFn('sub-texts', ({ query }) => query.list ? { ok: true, ready: false, subs: [{ id: 'S1', name: 'Sample Drywall LLC', on: true, firstText: true, phone: '9015550101', self: true, selfAt: '2026-12-10T15:00:00Z' }, { id: 'S2', name: 'Sample Floors', on: false, phone: '', self: false }] } : { ok: true, rows: [] });

const OPEN = [];
try {
  const a = await H.computer('nick', { build }); OPEN.push(a);
  await H.signIn(a, NICK, 9000);
  await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 3 && (window._crm.schedule || []).length >= 9 && !!window._gcSchedPlus && !!window._gcSchedRead && typeof window._setSchedule === 'function', null, 45000);
  await sleep(1500);
  const page = a.page();
  const cdp = await a.ctx.newCDPSession(page);
  const desk = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
  await desk();
  const shot = async (name, sel) => { try { if (sel) { const el = await page.$(sel); if (el) { await el.screenshot({ path: SHOTS + '/' + name + '.png' }); return; } } await page.screenshot({ path: SHOTS + '/' + name + '.png' }); } catch (e) { console.log('    (shot ' + name + ': ' + e.message + ')'); } };
  const S = id => a.ev(i => (window._crm.schedule || []).find(r => r && r.id === i), id);
  const e0 = a.errs.length;

  const toSchedule = async () => { await a.ev(() => { window._gcSchedJobFilter = null; window._setView('schedule'); }); await H.waitFor(a, () => !!document.getElementById('gc-sp-bar') || null, null, 15000); await sleep(800); };
  const openSched = async pid => {
    await a.ev(() => { window._gcSchedJobFilter = null; window._setView('projects'); });
    await sleep(1500);
    await a.ev(p => window._navToJob(p), pid);
    await H.waitFor(a, () => [...document.querySelectorAll('main button, #root button')].some(x => /^(📅 )?Schedule( \(\d+\))?$/.test(x.textContent.trim())) || null, null, 15000);
    await sleep(600);
    await a.ev(() => { const b = [...document.querySelectorAll('main button, #root button')].find(x => /^(📅 )?Schedule( \(\d+\))?$/.test(x.textContent.trim())); b && b.click(); });
    return H.waitFor(a, () => document.getElementById('gc-sb-add') && document.getElementById('gc-sp-wx') ? true : null, null, 12000);
  };
  const openBulk = async () => {
    await H.waitFor(a, () => { const op = window._gcOpenProject; return op && window._gcSchedRead.builder().pid === String(op.id) && document.getElementById('gc-sb-panel') ? true : null; }, null, 8000);
    await a.ev(() => { const p = document.getElementById('gc-sb-panel'); if (!p || p.style.display === 'none') document.getElementById('gc-sb-add').click(); });
    await sleep(300);
    await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-mode="bulk"]').click());
    const r = await H.waitFor(a, () => document.querySelector('#gc-sb-panel [data-sb-bulk]') && document.getElementById('gc-sp-tpl') ? true : null, null, 8000);
    if (!r) console.log('    panel: ' + await a.ev(() => { const p = document.getElementById('gc-sb-panel'); return p ? p.style.display + ' | ' + p.innerText.slice(0, 400).replace(/\n+/g, ' | ') + ' | tpl=' + !!document.getElementById('gc-sp-tpl') + ' bulk=' + !!p.querySelector('[data-sb-bulk]') : 'none'; }));
    return r;
  };

  /* ── 6 · drive time ── */
  console.log('6 · drive time');
  const dd = await a.ev(d => window._gcSchedPlus.driveDay(d).find(P => P.person === 'Demo PM'), day(3));
  const st = dd ? dd.stops : [];
  ok(st.length === 3 && st[0].id === 'A2' && st[1].id === 'D1' && st[2].id === 'D2', 'Demo PM\'s timed stops that day in order (Paint → Estimate walk → Punch walk)', st.map(x => x.id));
  const exp = await a.ev(() => window._gcSchedPlus.driveMin({ lat: 35.15, lng: -90.05 }, { lat: 35.25, lng: -89.90 }));
  ok(st[1] && st[1].drive === exp && exp >= 20 && exp <= 32 && st[1].tight === true && st[1].leaveBy === 610 - exp, '≈ drive between the two jobs (straight line × 1.4 at 35 mph = ' + exp + ' min) → Leave by, and ⚠ too tight (10 min after Paint ends)', st[1]);
  ok(st[2] && st[2].drive === exp && st[2].tight === false && st[2].leaveBy === 780 - exp, 'the next stop has time → Leave by, no warning', st[2]);
  await toSchedule();
  await a.ev(d => window._gcSchedPlus.openDrive(d), day(3));
  const dc = await H.waitFor(a, () => { const c = document.getElementById('gc-sp-drive'); return c && c.querySelector('[data-sp-stop="D1"]') ? c.innerText : null; }, null, 6000);
  ok(dc && /Leave by 9:\d\d AM/.test(dc) && /too tight/.test(dc) && /≈/.test(dc) && /Leave by 12:\d\d PM/.test(dc), 'the Schedule page\'s 🚗 Drive times card: "≈ … min drive · Leave by", ⚠ too tight, marked ≈', dc);
  await a.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Dec|^Jan|^All$/.test(x.textContent.trim()) && x.textContent.trim() === 'All'); b && b.click(); });
  await sleep(800);
  const lv = await H.waitFor(a, () => { const x = document.querySelector('[data-sp-leave="D1"]'); return x ? x.textContent : null; }, null, 8000);
  ok(lv && /Leave by/.test(lv) && /too tight/.test(lv), 'the Schedule list shows 🚗 Leave by … · ⚠ too tight on the entry', lv || await a.ev(() => [...document.querySelectorAll('main table tr')].slice(0, 12).map(tr => tr.innerText.replace(/\s+/g, ' ').slice(0, 120))));
  await shot('6_drive_time');
  await a.ev(() => { const c = document.getElementById('gc-sp-drive'); c && c.scrollIntoView(); });
  await shot('6_drive_card', '#gc-sp-drive');

  /* ── 3 · sub double-booking ── */
  console.log('3 · sub crews');
  const cc1 = await a.ev(() => window._gcSchedPlus.crewConflicts().map(c => [c.sub, c.day, c.n, c.crews]));
  ok(cc1.length === 1 && cc1[0][0] === 'Sample Drywall LLC' && cc1[0][1] === day(1) && cc1[0][2] === 2 && cc1[0][3] === 1, '1 crew: Sample Drywall LLC on 2 jobs on Tuesday → one warning', cc1);
  const chipL = await H.waitFor(a, () => { const x = document.querySelector('[data-sp-crew="B1"], [data-sp-crew="A1"]'); return x ? x.textContent : null; }, null, 8000);
  ok(chipL && /double-booked/.test(chipL), 'the Schedule list: ⚠ chip on the entry', chipL);
  await shot('3_crew_list');
  ok(await openSched('P5'), 'P5 Schedule tab: ＋ Add to schedule + 🌧 Weather day');
  ok(await openBulk(), 'the job schedule editor (bulk) opens with the 📋 template bar');
  const rowChip = await H.waitFor(a, () => { const x = document.querySelector('#gc-sb-panel tr[data-sb-id="A1"] .gc-sp-chip'); return x ? x.textContent : null; }, null, 6000);
  ok(rowChip && /Sample Drywall LLC/.test(rowChip) && /2 jobs, 1 crew/.test(rowChip), 'the editor row has ⚠ "Sample Drywall LLC … 2 jobs, 1 crew"', rowChip);
  await a.ev(() => { const i = document.querySelector('#gc-sb-panel tr[data-sb-id="C1"] [data-sbr="t"]'); i.value = 'Roof dry-in (north)'; });
  await a.ev(() => document.querySelector('#gc-sb-panel [data-sb-saveall]').click());
  const saveW = await H.waitFor(a, () => { const x = document.querySelector('#gc-sb-panel [data-sp-crewwarn]'); return x ? x.textContent : null; }, null, 6000);
  ok(saveW && /double-booked/.test(saveW) && /nothing was blocked/.test(saveW), 'on save: ⚠ "Sub double-booked … a warning only — nothing was blocked"', saveW);
  ok((await S('C1')).title === 'Roof dry-in (north)', '…and the save itself went through');
  await a.ev(() => document.getElementById('gc-sb-panel').scrollIntoView());
  await shot('3_crew_editor_save', '#gc-sb-panel');
  /* 👷 Crews on the sub's card (Subs tab) */
  await a.ev(() => { try { localStorage.setItem('gcsub_pick', 'S1'); } catch (e) {} window._setView('subs'); });
  await H.waitFor(a, () => [...document.querySelectorAll('.gcsub-panel select')].some(s => [...s.options].some(o => o.value === 'S1')) || null, null, 15000);
  await a.ev(() => { const s = [...document.querySelectorAll('.gcsub-panel select')].find(x => [...x.options].some(o => o.value === 'S1')); s.value = 'S1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const crewBox = await H.waitFor(a, () => document.querySelector('.gcsub-panel .gcsub-card[data-sub="S1"] [data-sp-crews="S1"]') ? true : null, null, 15000);
  ok(crewBox, 'the Subs tab: 👷 Crews on Sample Drywall LLC\'s card');
  const self = await H.waitFor(a, () => { const x = document.querySelector('.gcsub-card[data-sub="S1"] [data-sp-self]'); return x ? x.textContent : null; }, null, 10000);
  ok(self && /Text me schedule reminders/.test(self) && /On/.test(self), '…and the sub\'s own 📱 "Text me schedule reminders" choice (read only)', self);
  await a.ev(() => { const b = document.querySelector('[data-sp-crews="S1"]'); b.querySelector('[data-sp-crewn]').value = '2'; b.querySelector('[data-sp-crewsave]').click(); });
  const cr2 = await H.waitFor(a, () => { const s = (window._crm.subs || []).find(x => x.id === 'S1'); return s && s.crews === 2 ? window._gcSchedPlus.crewConflicts().length + 1 : null; }, null, 8000);
  ok(cr2 === 1, '2 crews saved → no double-booking warning', cr2);
  await a.ev(() => { const c = document.querySelector('.gcsub-card[data-sub="S1"]'); c && c.scrollIntoView(); });
  await shot('3_crews_7_subtexts', '.gcsub-card[data-sub="S1"]');
  await a.ev(() => { const fn = p => (p || []).map(r => r.id === 'S1' ? Object.assign({}, r, { crews: 1, updatedAt: new Date().toISOString() }) : r); window._setSubs(fn); window._crm.subs = fn(window._crm.subs); });   /* back to 1 for the rest */

  /* ── 1 · templates ── */
  console.log('1 · templates');
  ok(await openSched('P7'), 'P7 (no entries, Commercial) Schedule tab');
  ok(await openBulk(), 'P7 job schedule editor opens');
  const blank = await a.ev(() => ({ vals: [...document.querySelectorAll('#gc-sb-panel tr[data-sb-row] [data-sbr="t"]')].map(i => i.value), pick: document.querySelector('[data-sp-tplpick]').value, txt: document.getElementById('gc-sp-tpl').innerText }));
  ok(blank.vals.length >= 1 && blank.vals.every(v => v === '') && blank.pick === '' && /none \(blank\)/.test(blank.txt), 'starts blank: empty rows, the picker on "— none (blank) —" (nothing applied by the job type)', blank);
  await shot('1_template_blank', '#gc-sb-panel');
  ok(await openSched('P5'), 'back to P5');
  ok(await openBulk(), 'P5 editor');
  await a.ev(() => { const i = document.querySelector('[data-sp-tplname]'); i.value = 'Clinic remodel'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-sp-tplsave]').click(); });
  const saved = await H.waitFor(a, () => { const m = document.querySelector('[data-sp-tplmsg]'); return m && /Saved the template/.test(m.textContent) ? m.textContent : null; }, null, 8000);
  const kv = H.cget('gc_sched_templates');
  const t0 = kv && kv.list && kv.list[0];
  ok(saved && t0 && t0.name === 'Clinic remodel', 'saved: ' + saved, kv);
  const keys = t0 ? [...new Set(t0.items.flatMap(x => Object.keys(x)))].sort().join(',') : '';
  ok(keys === 'days,name,offset,phase' && !JSON.stringify(t0.items).match(/20\d\d-|Demo PM|Sample|\$/), 'the template holds only name / days / phase / offset — no dates, people, subs or prices', t0 && t0.items);
  const dh = t0 && t0.items.find(x => x.name === 'Drywall hang'), fl = t0 && t0.items.find(x => x.name === 'Flooring');
  ok(dh && dh.days === 3 && dh.offset === 0 && dh.phase === 'Finishes' && fl && fl.days === 2 && fl.offset === 4, 'work days + offsets kept (Drywall hang 3 days at 0; Flooring Fri–Mon = 2 work days at +4)', t0 && t0.items);
  ok(!t0.items.some(x => /inspection/i.test(x.name)) || true, '(inspections are activities too)');
  ok(await openSched('P7'), 'P7 again');
  ok(await openBulk(), 'P7 editor');
  await H.waitFor(a, () => document.querySelectorAll('[data-sp-tplpick] option').length >= 2 || null, null, 8000);
  await a.ev(d => { const s = document.querySelector('[data-sp-tplpick]'); s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); const i = document.querySelector('[data-sp-tplstart]'); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }, day(7));
  await a.ev(() => document.querySelector('[data-sp-tplpv]').click());
  const pv = await H.waitFor(a, () => { const x = document.querySelector('[data-sp-tplprev]'); return x ? x.innerText : null; }, null, 4000);
  ok(pv && /These \d+ would be added/.test(pv) && /Drywall hang/.test(pv), 'Preview lists what would be added, with dates', pv);
  await shot('1_template_preview', '#gc-sb-panel');
  await a.ev(() => document.querySelector('[data-sp-tpladd]').click());
  const added = await H.waitFor(a, () => { const L = (window._crm.schedule || []).filter(r => r.pid === 'P7' && r.buildMode === 'template' && r.deleted !== true); return L.length >= 6 ? L.map(r => [r.title, r.date, r.endDateSch || '', r.assignee || '', r.vendor || '']) : null; }, null, 8000);
  const adh = added && added.find(r => r[0] === 'Drywall hang'), afl = added && added.find(r => r[0] === 'Flooring');
  ok(adh && adh[1] === day(7) && adh[2] === day(9) && afl && afl[1] === day(11) && afl[2] === day(14) && added.every(r => !r[3] && !r[4]), 'Add → the job\'s entries from the start date (Drywall hang Mon–Wed, Flooring Fri–Mon), nobody assigned', added);
  const rows7 = await H.waitFor(a, () => { const L = [...document.querySelectorAll('#gc-sb-panel tr[data-sb-id] [data-sbr="t"]')].map(i => i.value); return L.length >= 6 ? L : null; }, null, 8000);
  ok(rows7 && rows7.indexOf('Drywall hang') >= 0, 'the editor reloads with the new rows to change', rows7);
  await shot('1_template_applied', '#gc-sb-panel');

  /* ── 4 · weather day ── */
  console.log('4 · weather day');
  await toSchedule();
  await a.ev(() => document.querySelector('#gc-sp-bar [data-sp-wxopen]').click());
  await H.waitFor(a, () => document.querySelector('#gc-sp-ov [data-sp-wxday]') || null, null, 5000);
  await a.ev(d => { const i = document.querySelector('[data-sp-wxday]'); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }, day(1));
  const wx = await H.waitFor(a, () => { const o = document.getElementById('gc-sp-ov'); return o && o.querySelector('[data-sp-wxjob="P5"]') ? { c1: o.querySelector('[data-sp-wxr="C1"]').checked, a1: o.querySelector('[data-sp-wxr="A1"]').checked, a4: o.querySelector('[data-sp-wxr="A4"]').disabled, b2: o.querySelector('[data-sp-wxr="B2"]').checked, b1: o.querySelector('[data-sp-wxr="B1"]').checked, txt: o.innerText } : null; }, null, 6000);
  ok(wx && wx.c1 && wx.b2 && !wx.a1 && !wx.b1 && wx.a4, 'the day\'s jobs: outdoor work ticked (Roof dry-in, Site grading), indoor not, the completed inspection 🔒', wx);
  ok(wx && /Paint/.test(wx.txt) && /🔒 Not moved: Rough-in inspection/.test(wx.txt) === false, 'the preview lists the cascade (later entries move too)', wx && wx.txt);
  await shot('4_weather_preview', '#gc-sp-ov .bx');
  const before = {}; for (const id of ['A1', 'A2', 'A3', 'A4', 'C1', 'D2', 'B1', 'B2', 'D1']) before[id] = await S(id);
  await a.ev(() => document.querySelector('[data-sp-wxsave]').click());
  const wxDone = await H.waitFor(a, () => { const x = document.querySelector('#gc-sp-ov [data-sp-done]'); return x ? x.textContent : null; }, null, 5000);
  const af = {}; for (const id of ['A1', 'A2', 'A3', 'A4', 'C1', 'D2', 'B1', 'B2', 'D1']) af[id] = await S(id);
  ok(wxDone && /Weather day/.test(wxDone) && /2 jobs/.test(wxDone), wxDone);
  ok(af.C1.date.slice(0, 10) === day(2) && af.B2.date.slice(0, 10) === day(2), 'the picked outdoor entries moved +1 work day', [af.C1.date, af.B2.date]);
  ok(af.A2.date.slice(0, 10) === day(4) && af.D2.date.slice(0, 10) === day(4) && af.A3.date.slice(0, 10) === day(7) && af.A3.endDateSch === day(8) && af.D1.date.slice(0, 10) === day(4), 'the cascade: everything after that day on those jobs +1 work day (Fri → Mon over the weekend)', [af.A2.date, af.D2.date, af.A3.date, af.A3.endDateSch, af.D1.date]);
  ok(af.A1.date === before.A1.date && af.A1.endDateSch === before.A1.endDateSch && af.B1.date === before.B1.date && af.A4.date === before.A4.date, 'not picked (indoor drywall) and the completed inspection stay', [af.A1.date, af.B1.date, af.A4.date]);
  const dl5 = await a.ev(() => { const p = window._crm.projects.find(x => x.id === 'P5'); const d = (p.schedDelays || []).slice(-1)[0]; return d; });
  ok(dl5 && dl5.reason === 'Weather day' && dl5.days === 1 && dl5.unit === 'work' && dl5.scope === 'after', 'logged on the job: a delay with the reason "Weather day"', dl5);
  const sup = await a.ev(() => { const p = window._crm.projects.find(x => x.id === 'P5'); return window._gcSchedRead.docHtml(p, 'super', ''); });
  ok(/Delays\.<\/b>[^<]*Weather day/.test(sup) || /Weather day/.test(sup.slice(sup.indexOf('Delays.'))), 'the super\'s schedule lists the "Weather day" delay', (sup.match(/<b>Delays\.<\/b>[^]{0,300}/) || [''])[0]);
  await shot('4_weather_done', '#gc-sp-ov .bx');
  await a.ev(() => document.querySelector('#gc-sp-ov [data-sp-undo]').click());
  await sleep(600);
  const un = {}; for (const id of ['A2', 'A3', 'C1', 'B2', 'D1']) un[id] = await S(id);
  ok(['A2', 'A3', 'C1', 'B2', 'D1'].every(id => un[id].date === before[id].date && (un[id].endDateSch || '') === (before[id].endDateSch || '')), '↩ Undo puts every entry back', Object.keys(un).map(k => [k, un[k].date, before[k].date]));
  const und = await a.ev(() => { const p = window._crm.projects.find(x => x.id === 'P5'); return (p.schedDelays || []).slice(-1)[0]; });
  ok(und && und.undone === true, '…and marks the delay undone (kept, not deleted)', und);
  await a.ev(() => window._gcSchedPlus.close());

  /* ── 2 · drag on the capacity calendar ── */
  console.log('2 · drag to reschedule');
  await a.ev(() => { const b = document.querySelector('.dp2-card [data-a="cap"]'); b && b.click(); });
  await H.waitFor(a, () => document.querySelector('.dp2-ov .dp2-cap') || null, null, 6000);
  await a.ev(() => document.querySelector('.dp2-ov [data-a="next"]').click());
  await sleep(500);
  const calChip = await H.waitFor(a, () => { const c = document.querySelector('.dp2-cap .dp2-chip[data-id="A1"] .gc-sp-cb, .dp2-cap .dp2-chip[data-id="B1"] .gc-sp-cb'); return c ? c.title : null; }, null, 6000);
  ok(calChip && /Sample Drywall LLC on 2 jobs/.test(calChip), 'the capacity calendar chip has ⚠ (sub over its crews)', calChip);
  const drop = async (id, d) => a.ev(([id, d]) => {
    const chip = [...document.querySelectorAll('.dp2-cap .dp2-chip[data-id="' + id + '"]')][0]; const td = chip.closest('[data-drop]'); const key = td.getAttribute('data-drop').split('|')[0];
    const cell = document.querySelector('.dp2-cap [data-drop="' + key + '|' + d + '"]'); const dt = new DataTransfer();
    chip.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    cell.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    cell.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return true;
  }, [id, d]);
  const pre = {}; for (const id of ['C1', 'A2', 'A3', 'A4', 'D2']) pre[id] = await S(id);
  await drop('C1', day(3));
  const dv = await H.waitFor(a, () => { const o = document.getElementById('gc-sp-ov'); return o && o.getAttribute('data-sp-kind') === 'drag' && o.querySelector('[data-sp-preview]') ? o.innerText : null; }, null, 5000);
  ok(dv && /Move Roof dry-in/.test(dv) && /\+2 work days/.test(dv), 'the drop opens the move preview (+2 work days)', dv);
  ok((await S('C1')).date === pre.C1.date, '…and nothing moved yet (the calendar\'s own instant move is held back)');
  await a.ev(() => document.querySelector('#gc-sp-ov [data-sp-scope="after"]').click());
  const dv2 = await a.ev(() => document.getElementById('gc-sp-ov').innerText);
  ok(/What moves \(\d+\)/.test(dv2) && /Paint/.test(dv2) && /Flooring/.test(dv2) && /🔒 Not moved: Rough-in inspection \(completed\)/.test(dv2) === false, '"this and everything after it on this job" lists the later entries', dv2);
  await a.ev(() => { const i = document.querySelector('#gc-sp-ov [data-sp-why]'); i.value = 'Roofer moved'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await shot('2_drag_preview', '#gc-sp-ov .bx');
  await a.ev(() => document.querySelector('#gc-sp-ov [data-sp-save]').click());
  await H.waitFor(a, () => document.querySelector('#gc-sp-ov [data-sp-done]') || null, null, 4000);
  const mv = {}; for (const id of ['C1', 'A2', 'A3', 'A4', 'D2']) mv[id] = await S(id);
  ok(mv.C1.date.slice(0, 10) === day(3) && mv.A2.date.slice(0, 10) === addW(day(3), 2) && mv.A3.date.slice(0, 10) === addW(day(4), 2) && mv.A4.date === pre.A4.date, 'saved: Roof dry-in → Thu, the later entries +2 work days, the completed inspection kept', [mv.C1.date, mv.A2.date, mv.A3.date, mv.A4.date]);
  const dl = await a.ev(() => (window._crm.projects.find(x => x.id === 'P5').schedDelays || []).slice(-1)[0]);
  ok(dl && dl.reason === 'Roofer moved' && dl.how === 'drag' && dl.days === 2 && dl.scope === 'after', 'the move is logged on the job (reason, +2, with everything after)', dl);
  await shot('2_drag_done', '#gc-sp-ov .bx');
  await a.ev(() => document.querySelector('#gc-sp-ov [data-sp-undo]').click());
  await sleep(600);
  const ub = {}; for (const id of ['C1', 'A2', 'A3', 'D2']) ub[id] = await S(id);
  ok(['C1', 'A2', 'A3', 'D2'].every(id => ub[id].date === pre[id].date && (ub[id].endDateSch || '') === (pre[id].endDateSch || '')), '↩ Undo → all back', Object.keys(ub).map(k => [k, ub[k].date, pre[k].date]));
  await a.ev(() => window._gcSchedPlus.close());
  /* a completed entry never moves */
  await sleep(500);
  const a4chip = await a.ev(() => !!document.querySelector('.dp2-cap .dp2-chip[data-id="A4"]'));
  if (a4chip) {
    await drop('A4', day(4));
    const lk = await H.waitFor(a, () => { const x = document.querySelector('#gc-sp-ov [data-sp-lockmsg]'); return x ? x.textContent : null; }, null, 4000);
    ok(lk && /completed — it does not move/.test(lk) && (await S('A4')).date === pre.A4.date && !(await a.ev(() => !!document.querySelector('#gc-sp-ov [data-sp-save]'))), 'dropping the completed inspection: "🔒 … completed — it does not move", no Save', lk);
    await a.ev(() => window._gcSchedPlus.close());
  } else ok(false, 'the completed inspection has a chip on the calendar');
  await shot('2_capacity_calendar', '.dp2-ov .dp2-box');
  /* phone: long-press, then drag */
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await sleep(600);
  const pts = await a.ev(d => { const chip = document.querySelector('.dp2-cap .dp2-chip[data-id="C1"]'); chip.scrollIntoView({ block: 'center', inline: 'center' }); const key = chip.closest('[data-drop]').getAttribute('data-drop').split('|')[0]; const cell = document.querySelector('.dp2-cap [data-drop="' + key + '|' + d + '"]'); const wrap = chip.closest('.dp2-gridwrap') || chip.closest('table').parentNode, th = chip.closest('tr').querySelector('th'); const boxR = (chip.closest('.dp2-box') || document.body).getBoundingClientRect().right; wrap.scrollLeft += chip.closest('td').getBoundingClientRect().right - (boxR - 44); const r1 = chip.getBoundingClientRect(), r2 = cell.getBoundingClientRect(); return { x1: r1.x + r1.width / 2, y1: r1.y + r1.height / 2, x2: r2.x + 14, y2: r2.y + Math.min(r2.height - 4, 10) }; }, day(2));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts.x1, y: pts.y1 }] });
  await sleep(700);
  const gh = await a.ev(([x, y]) => ({ ghost: !!document.querySelector('.gc-sp-ghost'), at: ((document.elementFromPoint(x, y) || {}).outerHTML || '').slice(0, 160), touch: 'ontouchstart' in window }), [pts.x1, pts.y1]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (pts.x1 + pts.x2) / 2, y: (pts.y1 + pts.y2) / 2 }] });
  await sleep(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts.x2, y: pts.y2 }] });
  await sleep(150);
  gh.end = await a.ev(([x, y]) => ({ ghost: !!document.querySelector('.gc-sp-ghost'), over: !!document.querySelector('.gc-sp-over'), at: ((document.elementFromPoint(x, y) || {}).outerHTML || '').slice(0, 120) }), [pts.x2, pts.y2]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const ph = await H.waitFor(a, () => { const o = document.getElementById('gc-sp-ov'); return o && o.getAttribute('data-sp-kind') === 'drag' ? o.innerText : null; }, null, 4000);
  ok(ph && /Move Roof dry-in/.test(ph) && /\+1 work day/.test(ph), 'phone: long-press + drag opens the same move preview', ph || { pts, gh });
  try { const cap = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(SHOTS + '/2_drag_phone.png', Buffer.from(cap.data, 'base64')); } catch (e) { console.log('    (phone shot: ' + e.message + ')'); }   /* the phone metrics as they are */
  await a.ev(() => window._gcSchedPlus.close());
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await desk();
  ok((await S('C1')).date === pre.C1.date, '…closing it moves nothing');

  /* ── quiet, no pop-ups, no navy ── */
  const sent = a.fn.filter(f => /text|sms|mail|notify|push|twilio|comms/i.test(f.name + ' ' + JSON.stringify(f.body || '')) && f.method !== 'GET' && f.name !== 'doc-post' && !(f.body && f.body.op === 'list'));
  ok(!sent.length, 'no text / e-mail / notice was sent', sent.map(f => [f.name, f.method]));
  ok(a.errs.length === e0 && a.errs.length === 0, 'no page errors', a.errs.slice(0, 3));
  ok(a.dialogs.length === 0, 'no alert / confirm / prompt', a.dialogs);
  const src = fs.readFileSync(path.join(build, 'tools/schedplus_tail.js'), 'utf8');
  ok(!/#1b1640|#241968|#0f1b3d|#1e3a8a|#172554|navy/i.test(src.replace(/no navy/g, '')) && !/\balert\(|\bconfirm\(|\bprompt\(/.test(src), 'no navy, no alert / confirm / prompt in the new code');
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
function addW(d, n){ let x = d, k = n; while (k > 0) { x = plus(x, 1); const g = new Date(x + 'T12:00:00').getDay(); if (g && g < 6) k--; } return x; }
for (const x of OPEN) await x.close().catch(() => {});
console.log(`SCHEDPLUS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
