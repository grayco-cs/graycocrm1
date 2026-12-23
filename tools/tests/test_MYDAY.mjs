// test_MYDAY.mjs <build-dir> [shot-dir] — patch APPRTRUST part 1 / MYDAY (owner 12/16) in the real page (offline harness_N, made-up data):
//   A. a superintendent on a phone: the once-a-day "You have N past days to fill in" card (no text); 📋 My day lists the job, today,
//      procedures and 📅 30 past days with "⚠ Not filled in"; opening a past day, adding who worked + hours and what got done saves it on
//      the Site Book's own record (gc_sitebook) with a history line; the day turns "✓".
//   B. a second computer — the job's APM: sees the super's past day, edits it; the history keeps both (who / when / what changed).
//   C. a third computer — a PM who is NOT on the job: no Daily notes tab for that job, a save is refused, nothing written.
//   D. an admin on a desktop: the job page's 🗒 Daily notes tab shows the logs newest first, labor days (no pay), the filters.
//   No dialogs, no page errors. Screenshots: phone My day / a past day, desktop Daily notes.
import fs from 'fs'; import path from 'path';
const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; let A = null;
const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const shot = async (X, n) => { if (SHOTS) await X.page().screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };
const old = new Date(Date.now() - 40 * 864e5).toISOString();
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
/* the most recent weekday before today */
let back = 1; while ([0, 6].includes(new Date(dayAgo(back) + 'T12:00:00').getDay())) back++;
const PAST = dayAgo(back);

ACCOUNTS['super@grayco-cs.com'] = { id: 'u-super', name: 'Demo Super', role: 'staff' };
ACCOUNTS['apm@grayco-cs.com'] = { id: 'u-apm', name: 'Demo Apm', role: 'staff' };
ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pmtwo', name: 'Other Pm', role: 'staff' };
resetCloud();
cset('users', [
  { id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u6', name: 'Other Pm', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u7', name: 'Demo Apm', email: 'apm@grayco-cs.com', role: 'Assistant Project Manager', active: true },
  { id: 'u8', name: 'Demo Super', email: 'super@grayco-cs.com', role: 'Superintendent', active: true },
  { id: 'u9', name: 'Demo Laborer', email: 'laborer@example.test', role: 'Laborer', active: true }]);
const P = (id, o) => Object.assign({ id, status: 'Active', type: 'Commercial Reno', created: dayAgo(45), createdAt: old, updatedAt: old, savedAt: old, startDate: dayAgo(45) }, o);
cset('projects', [P('PJ1', { name: 'Demo Chapel Reno', client: 'Demo Chapel', address: '10 Demo Way, Memphis, TN', pm: 'Demo PM', apm: 'Demo Apm', superintendent: 'Demo Super', subs: [{ name: 'Demo Drywall LLC', trade: 'Drywall' }], autoPO: 'M101' }),
  P('PJ2', { name: 'Demo Other Kitchen', client: 'Pat Other', address: '20 Demo St', pm: 'Other Pm', type: 'Residential Reno', autoPO: 'M102' })]);
['schedule', 'invs', 'invoices', 'expenses', 'estimates', 'leads', 'subs'].forEach(k => cset(k, []));
cset('gc_tombstones', {});
cset('gc_sitebook', [{ id: 'PJ1', updatedAt: old, logs: [{ id: 'LOGOLD1', date: dayAgo(back + 7), work: 'Demo prior work', by: 'Demo Super', byEmail: 'super@grayco-cs.com', crew: [{ name: 'Demo Super', kind: 'staff', hours: 8 }], history: [{ at: old, by: 'Demo Super', what: 'created', changes: {} }] }] }]);
const READY = () => !!(window._gcMyDay && window._gcRP && window._gcRP.site() && window._gcRP.site().logPut && window._crm && (window._crm.projects || []).length > 0);
const ready = async X => { await waitFor(X, READY, null, 60000); await sleep(1500); return await waitFor(X, READY, null, 30000); };
const logOn = (pid, d) => { const l = (cget('gc_sitebook') || []).find(r => r.id === pid); return l ? (l.logs || []).find(x => x.date === d && !x.deleted) : null; };

/* A. the super on a phone */
A = await computer('phone:super', { build: BUILD, mobile: true });
ok('A0 the superintendent signs in on a phone', await signIn(A, 'super@grayco-cs.com', 30000));
await ready(A);
ok('A1 My day is there and the super is eligible (super on PJ1)', !!(await waitFor(A, () => window._gcMyDay && window._gcMyDay.eligible() && window._gcMyDay.myJobs().map(j => j.id).join() === 'PJ1', null, 20000)));
const gd = await A.ev(() => { window._gcPmWelcome(true); const c = document.getElementById('_gcHelpWelcome'), r = { card: c ? c.textContent : '', tour: window._gcPmTourSteps().join(' | '), how: window._gcRdStart.how().join(' | ') }; const l = document.getElementById('_hwDismiss'); if (l) l.click(); return r; });
ok('A1b a superintendent\'s Welcome card, tour and How do I… show his own work: no leads, estimates, invoices, change orders', /Daily log/.test(gd.card) && !/\bleads?\b|estimate|invoice|change order|price/i.test(gd.card.replace(/new leads and jobs/g, '') + gd.tour + gd.how), gd);
const miss = await waitFor(A, () => window._gcMyDay.missing(), null, 15000);
ok('A2 missing weekdays are counted (old log day is filled)', miss >= 18 && miss <= 23, miss);
await sleep(4000); const nud = await A.ev(() => { const b = [...document.querySelectorAll('[data-md-openb]')].find(e => /to fill in/.test(e.textContent)); return { note: !!document.getElementById('gc-md-nudge'), btn: b ? b.textContent.replace(/\s+/g, ' ').trim() : '' }; });
ok('A3 "N to fill in" is on the 📋 My day button on Home, no note floats over the page (no text, no push)', !nud.note && /My day · \d+ to fill in/.test(nud.btn) && !A.fn.some(f => f.body && /notify/.test(JSON.stringify(f.body)) && /past day/.test(JSON.stringify(f.body))), nud);
await A.ev(() => window._gcMyDay.open());
ok('A4 Fill in → 📋 My day with the job, today, procedures and the past-days list', !!(await waitFor(A, () => { const o = document.getElementById('gc-md'); return o && /Demo Chapel Reno/.test(o.textContent) && /Procedures today/.test(o.textContent) && o.querySelectorAll('.md-pd').length === 30 && o.querySelectorAll('.md-pd.missing').length > 15; }, null, 15000)));
ok('A5 still no floating note', await A.ev(() => !document.getElementById('gc-md-nudge')));
await shot(A, 'phone_myday_home');
await A.ev(d => document.querySelector('[data-md-day="' + d + '"]').click(), PAST);
await waitFor(A, () => !!document.querySelector('#gc-md [data-md-save]'), null, 8000);
/* real taps and typing (a Field phone only uploads what a person changed — patch FIELDGUARD) */
const pg = A.page();
await pg.fill('#gc-md [data-md-addp]', 'Demo Laborer'); await pg.click('#gc-md [data-md-addb]');
await pg.fill('#gc-md [data-md-addp]', 'Demo Drywall LLC'); await pg.click('#gc-md [data-md-addb]');
await pg.fill('#gc-md [data-md-h="0"]', '8');
await pg.fill('#gc-md [data-md-f="work"]', 'Hung drywall in the fellowship hall');
await pg.fill('#gc-md [data-md-f="weather"]', 'Cloudy 50F');
await pg.fill('#gc-md [data-md-f="delays"]', 'Mud delivery late');
await shot(A, 'phone_myday_pastday');
const pw = await A.ev(() => { const r = document.documentElement; return { sw: r.scrollWidth, cw: r.clientWidth }; });
ok('A6 phone layout: no sideways scroll on the past-day log', pw.sw <= pw.cw + 1, pw);
await pg.click('#gc-md [data-md-save]');
const st = await waitFor(A, () => { const b = document.querySelector('#gc-md [data-md-st]'); return b && b.textContent; }, null, 5000);
ok('A7 saved: "✓ Saved for …"', /Saved for/.test(st || ''), st);
const cl = await (async () => { for (let i = 0; i < 40; i++) { const l = logOn('PJ1', PAST); if (l && /fellowship/.test(l.work || '')) return l; await sleep(300); } return logOn('PJ1', PAST); })();
ok('A8 the log is on the Site Book record in the cloud: who worked (+hours), work, weather, issues, author, history', !!cl && cl.crew.length === 2 && cl.crew.find(c => c.name === 'Demo Laborer').hours === 8 && cl.crew.find(c => c.name === 'Demo Drywall LLC').kind === 'sub' && cl.weather === 'Cloudy 50F' && cl.delays === 'Mud delivery late' && cl.by === 'Demo Super' && cl.history.length === 1, cl || { cloud: cget('gc_sitebook'), page: await A.ev(d => { const sb = window._gcRP.site(); return { lg: sb.logGet('PJ1', d), st: sb.state() }; }, PAST) });
await waitFor(A, () => !!document.querySelector('#gc-md .md-pd'), null, 5000);
ok('A9 back on My day the day shows ✓', !!(await waitFor(A, d => { const b = document.querySelector('[data-md-day="' + d + '"]'); return b && b.classList.contains('filled'); }, PAST, 6000)));
ok('A10 no dialogs, no page errors', A.dialogs.length === 0 && A.errs.length === 0, { d: A.dialogs, e: A.errs.slice(0, 3) });

await A.close().catch(() => {});
/* B. the APM on a second computer edits the super's day */
const B = await computer('desk:apm', { build: BUILD });
ok('B0 the APM signs in', await signIn(B, 'apm@grayco-cs.com', 30000));
await ready(B);
await waitFor(B, d => { const sb = window._gcRP && window._gcRP.site(); return sb && sb.logGet('PJ1', d) && /fellowship/.test(sb.logGet('PJ1', d).work); }, PAST, 25000);
const be = await B.ev(d => window._gcMyDay.save('PJ1', d, { work: 'Hung drywall in the fellowship hall; taped the lobby', delays: 'Mud delivery late' }), PAST);
ok('B1 the job\'s APM edits the super\'s past day', be && be.ok && be.changes.work && !be.changes.delays, be);
const bl = await (async () => { for (let i = 0; i < 40; i++) { const l = logOn('PJ1', PAST); if (l && /lobby/.test(l.work || '')) return l; await sleep(300); } return logOn('PJ1', PAST); })();
ok('B2 history kept: created by the super, edited by the APM (from → to); author unchanged', !!bl && bl.history.length === 2 && bl.history[0].by === 'Demo Super' && bl.history[1].by === 'Demo Apm' && /fellowship hall$/.test(bl.history[1].changes.work.from) && bl.by === 'Demo Super', bl && bl.history);
await B.ev(() => { const d = document.createElement('div'); d.id = 'gc-ai-day'; d.innerHTML = '<div class="hd"><b>📋 My day</b></div><div class="ft">x</div>'; document.body.appendChild(d); });
const ail = await waitFor(B, () => { const b = document.querySelector('#gc-ai-day [data-md-ailine]'); return b && b.textContent; }, null, 6000);
ok('B4 the PM morning card (📋 My day) gets the line into the field My day', /daily logs/i.test(ail || ''), ail);
await B.ev(() => { document.querySelector('#gc-ai-day [data-md-ailine]').click(); });
ok('B5 the line opens 📋 My day', !!(await waitFor(B, () => !!document.querySelector('#gc-md .md-pd'), null, 6000)));
await B.ev(() => { window._gcMyDay.close(); const d = document.getElementById('gc-ai-day'); if (d) d.remove(); });
ok('B3 the APM sees My day for the job', await B.ev(() => window._gcMyDay.myJobs().map(j => j.id).join()) === 'PJ1');

await B.close().catch(() => {});
/* C. a PM who is not on the job */
const Cx = await computer('desk:pm2', { build: BUILD });
ok('C0 the other PM signs in', await signIn(Cx, 'pm2@grayco-cs.com', 30000));
const cw = await ready(Cx);
if (!cw) console.log('   C diag: ' + JSON.stringify(await Cx.ev(() => ({ md: typeof window._gcMyDay, core: typeof window.GCMyDay, rp: typeof window._gcRP, crm: !!window._crm, n: window._crm && (window._crm.projects || []).length, url: location.href, errs: 0 }))) + ' errs=' + JSON.stringify(Cx.errs.slice(0, 3)));
const cr = await Cx.ev(d => { const j = (window._crm.projects || []).find(p => p.id === 'PJ1') || { id: 'PJ1', pm: 'Demo PM', apm: 'Demo Apm', superintendent: 'Demo Super' }; return { tab: window._gcMyDay.tabFor(j), save: window._gcMyDay.save('PJ1', d, { work: 'not mine' }), elig: window._gcMyDay.eligible() }; }, PAST);
ok('C1 no Daily notes tab on a job they are not on, not eligible for My day, a save is refused', cr.tab === false && cr.elig === false && !!(cr.save && cr.save.error), cr);
await sleep(1500);
ok('C2 nothing was written', !/not mine/.test((logOn('PJ1', PAST) || {}).work || ''));

await Cx.close().catch(() => {});
/* D. an admin: the job page's 🗒 Daily notes tab */
const Dx = await computer('desk:admin', { build: BUILD });
ok('D0 the admin signs in', await signIn(Dx, 'wjohnson@grayco-cs.com', 30000));
await ready(Dx);
await waitFor(Dx, d => { const sb = window._gcRP && window._gcRP.site(); return sb && sb.logGet('PJ1', d) && /lobby/.test(sb.logGet('PJ1', d).work); }, PAST, 25000);
await Dx.ev(() => window._setView('projects')); await sleep(1500);
await Dx.ev(() => window._navToJob('PJ1')); await sleep(2500);
const tabB = await waitFor(Dx, () => { const b = Array.from(document.querySelectorAll('button')).find(x => /Daily notes/.test(x.textContent) && !x.closest('#gc-md')); if (b) { b.click(); return true; } return false; }, null, 20000);
ok('D1 the job page has a 🗒 Daily notes tab', !!tabB);
if (!tabB) { await shot(Dx, 'zz_d1_debug'); console.log('   D1 diag: ' + JSON.stringify(await Dx.ev(() => Array.from(document.querySelectorAll('button')).filter(b => b.getClientRects().length).map(b => b.textContent.trim().slice(0, 24)).slice(40, 110)))); }
const dn = await waitFor(Dx, () => { const el = document.querySelector('[data-md-notes="PJ1"]'); return el && el.textContent; }, null, 10000);
ok('D2 it shows the logs newest first with who worked, labor days (no pay) and "staff only"', /lobby/.test(dn || '') && /Labor days/.test(dn || '') && /Demo Laborer/.test(dn || '') && /staff only/.test(dn || '') && !/\$/.test(dn || '') && (dn || '').indexOf('lobby') < (dn || '').indexOf('Demo prior work'), (dn || '').slice(0, 300));
await Dx.ev(() => { const s = document.querySelector('[data-md-notes="PJ1"] [data-md-nf="person"]'); s.value = 'Demo Laborer'; s.dispatchEvent(new Event('change', { bubbles: true })); });
const fl = await waitFor(Dx, () => { const el = document.querySelector('[data-md-notes="PJ1"]'); return el && el.querySelectorAll('.md-nd').length; }, null, 5000);
ok('D3 the person filter leaves the one day Demo Laborer worked', fl === 1, fl);
await shot(Dx, 'desk_dailynotes');
const ph = await Dx.ev(() => window._gcMyDay.print('PJ1'));
ok('D4 🖨 Print / PDF builds the range for printing', /Daily notes — Demo Chapel Reno/.test(ph || '') && /staff only/.test(ph || ''));
ok('D5 no dialogs, no page errors on the other computers', [B, Cx, Dx].every(X => X.dialogs.length === 0 && X.errs.length === 0), [B, Cx, Dx].map(X => X.errs.slice(0, 2)));

for (const X of [A, B, Cx, Dx]) await X.close().catch(() => {});
const f = R.filter(x => !x).length;
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
