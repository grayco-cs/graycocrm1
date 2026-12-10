// test_LEADNUDGE.mjs <build-dir> — patch LEADNUDGE on the CRM page (offline harness, made-up data only).
//   A. node: the patch is in (the marker once); lead-watch.js is still inlined word for word; no alert() / confirm(), no names, no new timers.
//   B. the owner (admin role) on Leads → 🚨 Leads at risk: the PM's late lead has 🔔 Nudge + 🔁 Switch on the same line as Open / ✓ / ✕
//      (desktop); the no-PM lead has no Nudge and reads 🔁 Assign. On a phone width the buttons wrap and nothing scrolls sideways.
//   C. 🔔 Nudge → ONE call to bid-inbox ?lwnudge=1 with that lead; "🔔 Nudged <time> by Demo Owner" under the chip; the button is off
//      ("🔔 Nudged <time>"); the lead keeps lwNudge + lwNudgeLog; a nudge is not a contact (the row stays).
//   D. 🔁 Switch → the inline picker (PM / Estimator, today's people preselected); a new PM is saved through the Leads page's own assign
//      (history line, the usual ?notify=1 assignment notice), lwSwitch / lwSwitchLog on the lead, the clock restarts → the row leaves the
//      card with no reload. 🔁 Assign on the no-PM lead → an estimator through 👤 Give to… (admin: directly) → off the card too.
//   Screenshots (deviceScaleFactor 2): GC_SHOTS/leadnudge_1.png (the row with Nudge / Switch), leadnudge_2.png (the Switch picker open).
// Usage: timeout 900 node tools/tests/test_LEADNUDGE.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

console.log('A. node');
const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(build, 'netlify/functions/_lib/lead-watch.js'), 'utf8').replace(/\n+$/, '');
const a = t.indexOf('/* __LEADWATCH_CORE_BEGIN__'), b = t.indexOf('/* __LEADWATCH_CORE_END__ */');
ok(t.split('/* __GC_PATCH_LEADNUDGE__ */').length === 2 && t.slice(t.indexOf('\n', a) + 1, b).replace(/\n+$/, '') === core && core.indexOf('lwSwitch') > 0, 'the patch is in once; lead-watch.js (with lwSwitch) is inlined word for word');
const blk = fs.readFileSync(path.join(build, 'tools/patch_LEADNUDGE_block.js'), 'utf8');
ok(!/\b(alert|confirm|prompt)\s*\(|setInterval|wjohnson|ngray|Wesley|Nick|#241968|navy/i.test(blk), 'the block has no alert() / confirm(), no timers, no names, no navy');

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADMIN = byId('u-wesley'), PM = byId('u-pm'), EST = byId('u-sbiffle'), OFFICE = byId('u-office');
H.onFn('automation-pause', () => ({ paused: false, flag: { on: false } }));
const NUDGES = [], NOTIFY = [];
H.onFn('bid-inbox', x => {
  if (x.query.lwnudge) { NUDGES.push(x.body && x.body.lead && x.body.lead.id);
    if (NUDGES.length > 1) return { status: 429, body: { ok: false, error: 'Nudged already this hour.', last: new Date().toISOString() } };
    return { ok: true, rec: { at: new Date().toISOString(), by: 'Demo Owner', byEmail: ADMIN, to: 'Demo PM', field: 'pm', how: { notice: true, push: 'sent', text: 'sent' } } }; }
  if (x.query.notify) { NOTIFY.push(x.body && x.body.lead && x.body.lead.id); return { ok: true }; }
  return { ok: true };
});
const NOW = Date.now(), iso = h => new Date(NOW - h * 3600e3).toISOString();
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u5', name: 'Demo PM Two', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }]);
H.cset('leads', [
  { id: 'LN_WEB', name: 'Website lead — Sample Home A', contactName: 'Sample Home A', phone: '(901) 555-0101', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', createdAt: iso(6), leadKind: 'Residential', companyId: 'construction' },
  { id: 'LN_PH', name: 'Roof leak — Sample Home B', contactName: 'Sample Home B', phone: '(901) 555-0102', source: 'Phone call', stage: 'New Lead', createdAt: iso(40), pm: 'Demo PM', pmEmail: PM, assignedAt: iso(34), leadKind: 'Residential', companyId: 'construction',
    activity: [{ type: 'assign', text: 'Assigned to Demo PM', at: iso(34), by: 'Demo Owner' }] }]);
H.cset('projects', []);
for (const k of ['customers', 'schedule', 'estimates', 'expenses', 'vendors', 'subs', 'punch', 'projectDocs', 'invs', 'gc_office_tasks']) H.cset(k, []);
const sev = async (A, f, x) => { for (let i = 0; i < 30; i++) { try { return await A.ev(f, x); } catch (e) { if (!/context was destroyed|navigation|Target closed/i.test(String(e))) throw e; await sleep(1000); } } return A.ev(f, x); };
const OPEN = [];
/* the card at deviceScaleFactor 2 (the CDP override above; Chromium's own capture, so the pixels are really 2x) */
async function shot(A, cdp, name){
  await sev(A, () => document.getElementById('gc-lw-card').scrollIntoView({ block: 'start' })); await sleep(500);
  const o = await cdp.send('Page.captureScreenshot', { format: 'png' });   /* the viewport, at the emulated 2x */
  const png = await sev(A, src => new Promise(res => { const b = document.getElementById('gc-lw-card').getBoundingClientRect(), im = new Image();
    im.onload = () => { const k = im.width / window.innerWidth, c = document.createElement('canvas'), h = Math.min(b.height, window.innerHeight - b.top);
      c.width = Math.round(b.width * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, b.left * k, b.top * k, c.width, c.height, 0, 0, c.width, c.height); res(c.toDataURL('image/png').split(',')[1]); };
    im.src = 'data:image/png;base64,' + src; }), o.data);
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(png, 'base64'));
}
try {
  console.log('B. the owner: 🚨 Leads at risk');
  const A = await H.computer('ADMIN', { build }); OPEN.push(A);
  await H.signIn(A, ADMIN, 30000);
  await H.waitFor(A, () => window._gcLeadWatch && window._gcLeadWatch.nudge && (window._crm.leads || []).length >= 2, null, 60000);
  await sev(A, () => { window.__lnNoReload = 1; window._setView('leads'); });
  await H.waitFor(A, () => document.querySelectorAll('#gc-lw-card [data-lw-row]').length === 2 && window._gcLeadsHub && window._gcLeadsHub.people && window._gcPortalStage && window._gcPortalStage.people, null, 30000);
  const rows = await sev(A, () => { const q = id => document.querySelector('#gc-lw-card [data-lw-row="' + id + '"]');
    const line = r => { const bs = [...r.querySelectorAll('button,a')]; return { n: bs.length, tops: [...new Set(bs.map(x => Math.round(x.getBoundingClientRect().top)))].length, txt: bs.map(x => x.textContent.trim()) }; };
    return { ph: line(q('LN_PH')), web: line(q('LN_WEB')), webNudge: !!q('LN_WEB').querySelector('[data-lw-nudge]') }; });
  ok(rows.ph.txt.join('|').replace(/📞 [^|]+\|/, '') === 'Open|🔔 Nudge|🔁 Switch|✓ Contacted|✕ Clear' && rows.ph.tops === 1, 'the PM\'s late lead: Open · 🔔 Nudge · 🔁 Switch · ✓ Contacted · ✕ Clear, all on one line (desktop)', rows.ph);
  ok(!rows.webNudge && rows.web.txt.indexOf('🔁 Assign') >= 0, 'the no-PM lead: no Nudge (nobody to remind), 🔁 Assign instead', rows.web);
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 2, mobile: false });
  await sleep(600);

  console.log('C. 🔔 Nudge');
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-nudge="LN_PH"]').click());
  const nd = await H.waitFor(A, () => { const r = document.querySelector('#gc-lw-card [data-lw-row="LN_PH"]'), l = (window._crm.leads || []).find(x => x.id === 'LN_PH'), btn = r && r.querySelector('[data-lw-nudge]'), line = r && r.querySelector('[data-lw-nudged]');
    return l && l.lwNudge && line && btn && btn.disabled ? { line: line.textContent, btn: btn.textContent, log: (l.lwNudgeLog || []).length, by: l.lwNudge.by, to: l.lwNudge.to, act: (l.activity || []).length, contacted: !!l.contactedAt } : null; }, null, 15000);
  ok(nd && NUDGES.length === 1 && NUDGES[0] === 'LN_PH', 'ONE call to bid-inbox ?lwnudge=1 with that lead', { NUDGES });
  ok(nd && /^🔔 Nudged \d{1,2}:\d\d [AP]M by Demo Owner$/.test(nd.line) && /^🔔 Nudged \d{1,2}:\d\d [AP]M$/.test(nd.btn), '"🔔 Nudged <time> by Demo Owner" under the chip; the button is off and says when', nd);
  ok(nd && nd.log === 1 && nd.by === 'Demo Owner' && nd.to === 'Demo PM' && nd.act === 1 && !nd.contacted, 'kept on the lead (lwNudge + lwNudgeLog); not a contact, no history line that would count as one', nd);
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-nudge="LN_PH"]').click()); await sleep(600);
  ok(NUDGES.length === 1 && await sev(A, () => !!document.querySelector('#gc-lw-card [data-lw-row="LN_PH"]')), 'a second click does nothing (one an hour); the row stays on the card');
  fs.mkdirSync(SHOTS, { recursive: true });
  await shot(A, cdp, 'leadnudge_1.png');

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(600);
  const ph = await sev(A, () => { const r = document.querySelector('#gc-lw-card [data-lw-row="LN_PH"]'), bs = [...r.querySelectorAll('button')], c = document.getElementById('gc-lw-card').getBoundingClientRect();
    return { tops: [...new Set(bs.map(x => Math.round(x.getBoundingClientRect().top)))].length, inside: bs.every(x => x.getBoundingClientRect().right <= c.right + 1 && x.getBoundingClientRect().left >= c.left - 1), sx: document.documentElement.scrollWidth <= window.innerWidth + 1, h: Math.min(...bs.map(x => x.getBoundingClientRect().height)) }; });
  ok(ph.tops > 1 && ph.inside && ph.sx && ph.h >= 36, 'phone width: the buttons wrap inside the card (no sideways scroll), each at least 36 px tall', ph);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 2, mobile: false });
  await sleep(600);
  await sleep(900);

  console.log('D. 🔁 Switch');
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-switch="LN_PH"]').click());
  const pk = await H.waitFor(A, () => { const p = document.querySelector('#gc-lw-card [data-lw-swpanel="LN_PH"]'); if (!p) return null; const pm = p.querySelector('[data-lw-swpm]'), es = p.querySelector('[data-lw-swest]');
    return { pm: pm.value, pms: [...pm.options].map(o => o.value), est: es.value, ests: [...es.options].map(o => o.value) }; }, null, 8000);
  ok(pk && pk.pm === 'Demo PM' && pk.pms.indexOf('Demo PM Two') > 0 && pk.est === '' && pk.ests.indexOf('Demo Estimator') > 0, 'the inline picker: PM (Demo PM selected) and Estimator, with the people the Leads pickers show', pk);
  await shot(A, cdp, 'leadnudge_2.png');
  await A.page().selectOption('#gc-lw-card [data-lw-swpm]', 'Demo PM Two');
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-swsave="LN_PH"]').click());
  const sw = await H.waitFor(A, () => { const l = (window._crm.leads || []).find(x => x.id === 'LN_PH'); const gone = !document.querySelector('#gc-lw-card [data-lw-row="LN_PH"]');
    return l && l.lwSwitch && gone ? { pm: l.pm, sw: l.lwSwitch, log: (l.lwSwitchLog || []).length, hist: (l.activity || []).map(x => x.text), risk: window._gcLeadWatch.risk(l), noReload: window.__lnNoReload === 1 } : null; }, null, 15000);
  ok(sw && sw.pm === 'Demo PM Two' && sw.hist.some(x => /Assigned to Demo PM Two/.test(x)) && NOTIFY.indexOf('LN_PH') >= 0, 'the new PM is saved through the Leads page\'s assign (history line + the usual ?notify=1 assignment notice)', { sw, NOTIFY });
  ok(sw && sw.sw.to === 'Demo PM Two' && sw.sw.from === 'Demo PM' && sw.sw.by === 'Demo Owner' && sw.log === 1, 'lwSwitch { from, to, by } and lwSwitchLog on the lead', sw);
  ok(sw && sw.risk === null && sw.noReload, 'the clock restarts for Demo PM Two → the row leaves the card, no reload', sw);
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-switch="LN_WEB"]').click());
  await H.waitFor(A, () => !!document.querySelector('#gc-lw-card [data-lw-swpanel="LN_WEB"]'), null, 8000);
  await A.page().selectOption('#gc-lw-card [data-lw-swest]', 'Demo Estimator');
  await sev(A, () => document.querySelector('#gc-lw-card [data-lw-swsave="LN_WEB"]').click());
  const es = await H.waitFor(A, () => { const l = (window._crm.leads || []).find(x => x.id === 'LN_WEB'); return l && l.estimator && !document.getElementById('gc-lw-card') ? { est: l.estimator, sw: l.lwSwitch, give: l.estGive || null } : null; }, null, 15000);
  ok(es && es.est === 'Demo Estimator' && es.sw && es.sw.to === 'Demo Estimator' && !es.give && NOTIFY.indexOf('LN_WEB') >= 0, '🔁 Assign an estimator: 👤 Give to… (an admin: directly, the usual notice) → no lead left at risk, the card goes away', { es, NOTIFY });
  ok(!A.dialogs.length && !A.errs.filter(e => /\bln[A-Z]|lwSw|lwNudge|LEADNUDGE/.test(e)).length, 'no pop-ups; no page errors from this patch', { d: A.dialogs, e: A.errs.slice(0, 5) });
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } try { const b0 = OPEN[0] && OPEN[0].b; if (b0) await b0.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
