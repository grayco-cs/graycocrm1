// test_NEWJOBLIGHT.mjs [build] [picture folder] — "＋ New project" on a phone. A superintendent opened it, pressed "More details" and was asked for "Contract $",
// "Retainage %" and which messages the customer gets, in a dark navy window with dark small print. He gets a white window without money; a PM still has the amount.
import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), OUT = process.argv[3] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const H = await import('./lib/wN/harness_demo.mjs'); let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok ' : '  FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
const P = { super: ['sam.super@example.test', 'Sam Super', 'Superintendent', 'superintendent'], pm: ['pat.pm@example.test', 'Pat Sample', 'Project Manager', 'pm'] };
for (const k of ['super', 'pm']) {
  const [mail, name, role, prof] = P[k]; H.resetCloud(); H.ACCOUNTS[mail] = { id: 'u-' + k, name, role: 'staff', profile: prof }; H.onFn('staff-admin', () => ({ email: mail, role: 'staff', name, profile: prof }));
  H.cset('users', [{ id: 'u-own', name: 'Olive Owner', email: 'olive.owner@example.test', role: 'Admin', payType: 'owner', active: true }, { id: 'u-' + k, name, email: mail, role, payType: 'salary', active: true }]);
  ['leads', 'subs', 'vendors', 'customers', 'estimates', 'invs', 'cos', 'punch', 'expenses', 'timesheets', 'projectDocs', 'schedule', 'gc_office_tasks', 'projects'].forEach(x => H.cset(x, []));
  const A = await H.computer('njl' + k, { build: BUILD, mobile: true, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {} }] }), pg = A.page();
  await H.signIn(A, mail, 60000); await H.waitFor(A, () => !!(window._gcSelfNewJob && window._gcSelfNewJob.__df && window._crm && window._gcField), null, 90000).catch(() => {}); await H.sleep(5000);
  for (let i = 0; i < 40; i++) { const up = await A.ev(() => { if (!(window._gcSelfNewJob && window._gcSelfNewJob.__df)) return 0; if (!document.getElementById('gc-cc2-new')) { window._gcSelfNewJob({}); return 0; } return 1; }).catch(() => 0); if (up) break; await H.sleep(700); }
  await H.sleep(900); await pg.tap('#gc-cc2-new .gc-df-moreb').catch(() => {}); await H.sleep(700);
  const z = await A.ev(() => { const ov = document.getElementById('gc-cc2-new'), vis = e => !!(e && e.getClientRects().length), lum = c => { const v = (c.match(/[\d.]+/g) || [255, 255, 255]).map(Number); return v.length > 3 && v[3] < 0.5 ? null : v[0] * .3 + v[1] * .6 + v[2] * .1; };
    const dark = []; ov.querySelectorAll('div[role=dialog],input,select,.gcja-box,.gcja-opt,.gc-df-chip').forEach(e => { const l = lum(getComputedStyle(e).backgroundColor); if (vis(e) && l !== null && l < 120) dark.push(e.id || e.className || e.tagName); });
    const pale = []; ov.querySelectorAll('div,label,b,span,button').forEach(e => { if (!vis(e) || ![...e.childNodes].some(t => t.nodeType === 3 && t.nodeValue.trim())) return; let p = e, bg = null; while (p && bg === null) { bg = lum(getComputedStyle(p).backgroundColor); p = p.parentElement; } const fg = lum(getComputedStyle(e).color); if (Math.abs((bg === null ? 255 : bg) - fg) < 70) pale.push(e.textContent.trim().slice(0, 40)); });
    return { dark, pale, contract: vis(ov.querySelector('[data-m="contract"]')), ret: !!ov.querySelector('[data-m="retainagePct"]'), box: vis(ov.querySelector('[data-gc-ja]')), start: vis(ov.querySelector('[data-m="startDate"]')), text: ov.innerText.slice(0, 1500) }; });
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'newjob_' + k + '.png'), scale: 'css' });
  ok(role + ': no dark box in the window', !z.dark.length, z.dark); ok(role + ': every line can be read', !z.pale.length, z.pale); ok(role + ': the more-details part is open (start date)', z.start, z.text);
  if (k === 'super') { ok('superintendent: no "Contract $", no retainage, no customer messages list', !z.contract && !z.ret && !z.box && !/Contract \$|Retainage|Change orders over/.test(z.text), z); }
  else ok('PM: the contract amount and the messages list are there', z.contract && z.ret && z.box, z);
  await pg.fill('#gc-cc2-name', 'Avery Demo ' + k); await pg.fill('#gc-cc2-addr', '12 Demo St'); await pg.fill('#gc-cc2-phone', '9015550142'); await pg.selectOption('#gc-cc2-type', 'Roofing').catch(() => {}); await A.ev(() => document.getElementById('gc-cc2-save').click()); await H.sleep(5000);
  const j = (H.cget('projects') || []).filter(p => p.name === 'Avery Demo ' + k)[0]; ok(role + ': the job is saved in the cloud, with its automatic messages as set for the company', !!j && j.type === 'Roofing' && !!j.auto, j && [j.type, j.auto]); ok(role + ': no page error', !A.errs.length, A.errs.slice(0, 3));
  await A.ctx.close().catch(() => {});
}
console.log(`\nNEWJOBLIGHT ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
