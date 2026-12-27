// test_HOLDPHONE.mjs <build-dir> [pictures] — a PM puts his job on hold on the phone (✏️ Job info → On hold), as the office does on the computer (12/27). The coming visits must be held with the job
// and come back when he taps Active; a visit that is over and another job's visit stay as they are. Made-up people only.
import { H, P, part, ok, note, step, open, rows, sleep, iso, day } from './wholepath_world.mjs';
const is = (c, m, i) => ok(m, c, i);
await part('HOLDPHONE', '', async () => {
  H.cset('projects', [0, 1].map(i => ({ id: 'PRJ_' + i, name: ['Clara Claim', 'Nora Newcomb'][i], client: ['Clara Claim', 'Nora Newcomb'][i], clientPhone: '901555020' + i, clientEmail: 'c' + i + '@example.test', address: (22 + i) + ' Sample Ave, Memphis, TN 38104', autoPO: 'B539' + i, status: 'active', type: 'Residential Reno', pm: P.pm[1], startDate: day(-3), createdAt: iso(-5), updatedAt: iso(-1) })));
  const S = (id, pid, d) => ({ id, pid, title: 'Drywall ' + id, date: day(d), endDate: day(d), time: '8:00 AM', assignee: P.pm[1], scope: 'company', createdAt: iso(-2), updatedAt: iso(-2) });
  H.cset('schedule', [S('NEXT1', 'PRJ_0', 2), S('NEXT2', 'PRJ_0', 5), S('PAST', 'PRJ_0', -2), S('OTHER', 'PRJ_1', 2)]);
  const st = () => (H.cget('schedule') || []).filter(r => /^(NEXT|PAST|OTHER)/.test(r.id)).map(r => r.id + ':' + (r.tentative === true ? 'held' : 'on')).sort().join(' '), job = () => ((H.cget('projects') || []).find(p => p.id === 'PRJ_0') || {}).status;
  const until = async f => { for (let i = 0; i < 40; i++) { if (f()) return true; await sleep(500); } return !!f(); };
  const c = await open('pm', { phone: true, settle: 6000 }); step('Job info on the phone'); await c.job('PRJ_0'); await sleep(3500); if (!await c.ev(() => __vis(document.getElementById('_gcJobDash')))) { await c.press('^Open job$'); await sleep(2500); } await c.act(() => window._gcJobInfo.open('PRJ_0')); await sleep(2500);
  const tap = async to => { const l = c.page().locator('[data-ji-st="' + to + '"],[data-ji-a="' + to + '"]').first(); await l.scrollIntoViewIfNeeded().catch(() => {}); return l.click({ timeout: 6000 }).then(() => true, () => false); };
  is(await tap('on_hold'), 'the PM taps On hold'); is(await until(() => job() === 'on_hold'), 'the job is on hold', job()); await until(() => /NEXT1:held NEXT2:held/.test(st())); await c.shot('hold_1');
  is(st() === 'NEXT1:held NEXT2:held OTHER:on PAST:on', 'its two coming visits are held; the past one and the other job stay', st());
  await sleep(1500); is(await tap('active'), 'he taps Active'); is(await until(() => job() === 'active'), 'the job is active again', job()); await until(() => /NEXT1:on NEXT2:on/.test(st())); await c.shot('hold_2');
  is(st() === 'NEXT1:on NEXT2:on OTHER:on PAST:on', 'the visits are back', JSON.stringify((H.cget('schedule') || []).filter(r => /^NEXT/.test(r.id)))); await sleep(2500);
  /* the other door: ✏️ Update job → Stage */
  const upd = async v => { await c.act(() => { document.querySelectorAll('.gcji-page').forEach(x => x.remove()); window._gcPmField.update('PRJ_0'); }); await sleep(1500); const o = await c.page().locator('select[data-f="stage"]').last().selectOption(v, { timeout: 6000 }).then(() => 1, e => String(e).slice(0, 120)); await c.shot('hold_upd_' + v.replace(/\W/g, '')); return o === 1 && await c.tap('[data-pmf-a="usave"]'); };
  is(await upd('On Hold'), '✏️ Update job: On Hold, save'); is(await until(() => job() === 'on_hold'), 'the job is on hold', job()); await until(() => /NEXT1:held NEXT2:held/.test(st())); is(st() === 'NEXT1:held NEXT2:held OTHER:on PAST:on', 'the visits are held from this door too', st()); await sleep(2500);
  is(await upd('Active'), '✏️ Update job: Active, save'); is(await until(() => job() === 'active'), 'the job is active again', job()); await until(() => /NEXT1:on NEXT2:on/.test(st())); is(st() === 'NEXT1:on NEXT2:on OTHER:on PAST:on', 'the visits are back', st()); await c.done();
});
