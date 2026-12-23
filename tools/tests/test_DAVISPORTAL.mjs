/* test_DAVISPORTAL.mjs — patch DAVIS: a sub fills out and signs a week of certified payroll on a phone, exactly the way a person does it (portal.html
   + portal-app.js + davisbacon-sub.js on the REAL portal-access.js; custportal_world's fake database; made-up people). GC_SHOTS = picture folder. */
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
const { put, get, S } = W, SHOTS = process.env.GC_SHOTS || '', sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const DB = require(path.join(W.FNDIR, '_lib/davisbacon.js'));
W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches(); W.fullClock(); W.setAt('2026-12-19T16:00:00Z');
put('gc_automation_pause', { on: true, until: '2027-01-01', by: 'Demo Owner' });
const SUB = { id: 'SUBD', name: 'Demo Paint LLC', company: 'Demo Paint LLC', contact: 'Dana Example', address: '12 Sample Ave, Memphis, TN 38100', email: 'dana@demopaint.test', phone: '901-555-0410' };
put('projects', get('projects').concat([{ id: 'PDB', name: 'Secret Agency Repairs', client: 'City of Secretville', address: '200 Demo St, Memphis, TN 38100', autoPO: 'D101', pm: S.pm.name, status: 'active', type: 'Commercial Reno', sector: 'Commercial', subs: [{ id: 'R1', subId: 'SUBD', name: SUB.name, trade: 'Paint', status: 'Awarded' }],
  davisBacon: { contractNo: 'DEMO-77', wdNo: 'WD-DEMO-1', classes: [{ name: 'Painter', rate: 20, fringe: 4 }, { name: 'Laborer: common', rate: 15, fringe: 3 }] } }]));
put('subs', get('subs').concat([SUB])); W.resetCaches();
await DB.open('PDB', { id: 'SUBD', name: SUB.name }, '2026-12-19', 'test');
await DB.edit('PDB', v => { v.packets['SUBD|2026-12-19'].ask = { at: new Date().toISOString(), by: 'Demo Office', n: 1 }; return 1; });   /* the office pressed "Ask them again" */
const SESSION = W.tok(), LINK = W.tok(); W.TABLES.gc_portal_session = W.TABLES.gc_portal_session || []; W.TABLES.gc_sub_link = W.TABLES.gc_sub_link || [];
W.TABLES.gc_sub_link.push({ token: LINK, sub_id: 'SUBD', revoked: false, created_at: new Date().toISOString() });
W.TABLES.gc_portal_session.push({ id: W.sha(SESSION), kind: 'partner', sub_id: 'SUBD', links: [LINK], revoked: false, expires_at: '2027-03-01T00:00:00Z', last_seen_at: new Date().toISOString() });
{ const h = await W.handlerCall('portal-access', { action: 'p-home' }, { 'x-portal-session': SESSION }); console.log('  home answers', h.status, JSON.stringify((h.data || {}).davis || h.data).slice(0, 300)); }
if (process.env.DRY) process.exit(0);
const srv = await W.startServer(), br = await W.launch();
try {
  const ctx = await W.context(br, 'phone', { clock: true }); await ctx.addInitScript(([s]) => { try { localStorage.setItem('gc_portal_s', s); if (!localStorage.getItem('gc_lang')) localStorage.setItem('gc_lang', 'en'); } catch (e) {} }, [SESSION]);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e))); const shot = async n => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const nn = async p => { try { await p.locator('button', { hasText: /^(Not now|Ahora no)$/ }).first().click({ timeout: 5000 }); } catch (e) {} };   /* the "put it on your home screen" card: Not now, like a person */
  const T = () => pg.evaluate(() => document.body.innerText);
  const draw = async (sel, k) => { await pg.locator(sel).scrollIntoViewIfNeeded(); await sleep(250); const b = await pg.locator(sel).boundingBox(); await pg.mouse.move(b.x + 20, b.y + b.height / 2); await pg.mouse.down(); for (let i = 1; i < 14; i++) await pg.mouse.move(b.x + 20 + i * 16, b.y + b.height / 2 + (i % 2 ? 1 : -1) * (12 + k * 4)); await pg.mouse.up(); };
  await pg.goto(srv.ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  try { await pg.waitForSelector('[data-db-open]', { timeout: 40000 }); } catch (e) { console.log('  page:', (await T()).slice(0, 400).replace(/\n/g, ' | '), JSON.stringify(errs), JSON.stringify(srv.LOG.filter(x => x.status !== 200 || x.action || /davis|portal-app/.test(x.path)).slice(-14))); await shot('sub_fail'); throw e; } await nn(pg); const home = await T();
  ok(/Certified payroll/.test(home) && /Week ending 12\/19\/2026/.test(home) && !/Secret/.test(await pg.evaluate(() => (document.querySelector('[data-davis]') || {}).innerText || '')), 'Home shows the week to fill out, by address (no customer name)'); ok(/GrayCo asked again: please finish/.test(home) && !/Demo Office/.test(home), '“Ask them again” shows on their Home'); await shot('sub_1_home');
  await pg.click('[data-db-open]'); await pg.waitForSelector('[data-db-add]', { timeout: 15000 }); let t = await T();
  ok(/Demo Paint LLC/.test(t) && /DEMO-77/.test(t) && /WD-DEMO-1/.test(t) && await pg.inputValue('[data-s=address]') === SUB.address && await pg.locator('[data-worker]').count() === 0, 'company, contract, wage determination and address are filled in; no worker is'); await shot('sub_2_form_blank');
  await pg.click('[data-db-add]'); await pg.fill('[data-w=name]', 'Worker One'); await pg.locator('[data-w=last4]').pressSequentially('123456789');
  ok(await pg.inputValue('[data-w=last4]') !== '123456789' && /long number was erased/.test(await T()), 'a whole Social Security number is erased from the box'); await pg.fill('[data-w=last4]', ''); await pg.locator('[data-w=last4]').pressSequentially('1234');
  await pg.click('[data-kind=w2]'); await pg.fill('[data-w=exempt]', '1'); await pg.selectOption('[data-w=cls]', 'Painter'); await pg.fill('[data-w=rate]', '22'); for (const d of [1, 2, 3, 4]) await pg.fill('[data-h="' + d + '"]', '11');
  t = await T(); ok(/below the required \$24\.00/.test(t) && !(await pg.isVisible('[data-db-send]')), 'a rate under rate + fringe: it says so and there is no Sign button'); await shot('sub_3_worker_below_rate');
  await pg.fill('[data-w=rate]', '26'); await pg.fill('[data-w=fica]', '91.49'); t = await T(); ok(/44 hours · 4 overtime · Gross \$1,196\.00 · Net \$1,104\.51/.test(t.replace(/\s+/g, ' ')), 'hours, overtime, gross and net are worked out', t.match(/44 hours[^\n]*/));
  /* the phone dies: reopen, everything is there */
  await sleep(200); await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForSelector('[data-db-open]', { timeout: 40000 }); await pg.click('[data-db-open]'); try { await pg.waitForSelector('[data-worker]', { timeout: 30000 }); } catch (e) { console.log('  reopened:', (await T()).slice(0, 700).replace(/\n/g, ' | '), JSON.stringify(srv.LOG.slice(-8))); await shot('sub_fail'); throw e; }
  ok(await pg.inputValue('[data-w=name]') === 'Worker One' && await pg.inputValue('[data-h="4"]') === '11' && await pg.inputValue('[data-w=rate]') === '26', 'closing the page a moment after typing loses nothing');
  /* no signal */
  await ctx.setOffline(true); await pg.fill('[data-s=waiverAmt]', '1500'); await sleep(2600); ok(/Saved on this phone/.test(await T()), 'no signal: saved on the phone'); await ctx.setOffline(false); await sleep(2500);
  const saved = (await DB.doc('PDB')).packets['SUBD|2026-12-19']; ok(saved.draft && saved.draft.waiverAmt === '1500', '…and it goes to GrayCo when the signal is back', saved.draft && saved.draft.waiverAmt);
  await pg.click('[data-fringe=cash]'); await pg.click('[data-db-db3]'); await pg.waitForSelector('[data-db3=save]'); await draw('.sheet:last-of-type canvas >> nth=0', 3); await draw('.sheet:last-of-type canvas >> nth=1', 1); await shot('sub_4_worker_signs'); await pg.click('[data-db3=save]'); await pg.waitForFunction(() => !document.querySelector('[data-db3=save]'), null, { timeout: 10000 });
  ok(await pg.isVisible('[data-db-send]') && /You can sign/.test(await T()), 'the worker signed their wage rate form; now the sheet can be signed', (await T()).match(/Still missing[\s\S]{0,300}/)); await shot('sub_5_ready');
  await pg.click('[data-db-send]'); ok(/Tick the box/.test(await T()), 'the boxes have to be ticked'); await pg.evaluate(() => { document.querySelectorAll('[data-db-sign] input[type=checkbox]').forEach(c => { if (!c.checked) c.click(); }); }); await draw('[data-db-sign] canvas', 1); await shot('sub_6_sign'); await pg.click('[data-db-send]');
  await pg.waitForFunction(() => /Signed and sent/.test(document.body.innerText), null, { timeout: 15000 }); const pk = (await DB.doc('PDB')).packets['SUBD|2026-12-19']; ok(pk.status === 'signed' && pk.cur.rows[0].otHours === 4 && /^sb:/.test(pk.cur.ref), 'signed and sent; the PDF is saved', pk.status);
  ok((get('gc_appr_cards') || []).filter(c => c.kind === 'davis_bacon').length === 1, 'the office gets one notice');
  /* next week: last week's workers, in Spanish */
  W.setAt('2026-12-26T16:00:00Z'); await DB.open('PDB', { id: 'SUBD', name: SUB.name }, '2026-12-26', 'test'); const ctx2 = await W.context(br, 'phone', { clock: true }); await ctx2.addInitScript(([s]) => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'es'); }, [SESSION]); const p2 = await ctx2.newPage();
  await p2.goto(srv.ORIGIN + '/', { waitUntil: 'domcontentloaded' }); try { await p2.waitForSelector('[data-db-open]', { timeout: 60000 }); } catch (e) { console.log('  page 2:', (await p2.evaluate(() => document.body.innerText)).slice(0, 500).replace(/\n/g, ' | '), JSON.stringify(srv.LOG.slice(-10))); throw e; } await nn(p2); await p2.click('[data-db-open]'); await p2.waitForSelector('[data-db-last]', { timeout: 15000 }); await p2.click('[data-db-last]');
  ok(await p2.inputValue('[data-w=name]') === 'Worker One' && await p2.inputValue('[data-h="1"]') === '' && await p2.inputValue('[data-w=rate]') === '26' && /Todavía falta/.test(await p2.evaluate(() => document.body.innerText)), '“Usar los trabajadores de la semana pasada”: names and rate, hours blank, in Spanish'); if (SHOTS) await p2.screenshot({ path: path.join(SHOTS, 'sub_7_spanish_last_week.png') });
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { ok(false, 'ran to the end', String(e && e.stack || e).slice(0, 500)); } finally { await br.close(); await srv.close(); }
console.log('DAVISPORTAL ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
