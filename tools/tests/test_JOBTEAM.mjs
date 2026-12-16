// test_JOBTEAM.mjs <build> — owner 12/4: Job team PM list has admins too; APM = any employee; Super = APMs or supers;
// Reassign open work moves only the ticked jobs; the Lead roles card has a Senior Estimator picker.
const S0 = process.env.GC_SCRATCH || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const { computer, sleep, signIn, resetCloud } = await import(process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const build = process.argv[2]; if (!build) { console.error('usage: node test_JOBTEAM.mjs <dir>'); process.exit(2); }
resetCloud();
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); } };
const c = await computer('JT', { build, viewport: { width: 1280, height: 900 } }); const p = c.page(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('https://app.local/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 }); await sleep(2500); await signIn(c, 'wjohnson@grayco-cs.com'); await sleep(6000);
const r = await p.evaluate(async () => {
  const W = window, U = [
    { id: 'u1', name: 'Ada Admin', email: 'ada@x.com', role: 'Admin' }, { id: 'u2', name: 'Pete Pm', email: 'pete@x.com', role: 'Project Manager' },
    { id: 'u3', name: 'Ed Est', email: 'ed@x.com', role: 'Estimator' }, { id: 'u4', name: 'Amy Apm', email: 'amy@x.com', role: 'Assistant Project Manager' },
    { id: 'u5', name: 'Sam Super', email: 'sam@x.com', role: 'Superintendent' }, { id: 'u6', name: 'Old Gone', email: 'old@x.com', role: 'Project Manager', active: false }];
  const J = [{ id: 'j1', name: 'Job One', status: 'Active', pm: 'Pete Pm' }, { id: 'j2', name: 'Job Two', status: 'Active', pm: 'Pete Pm' }, { id: 'j3', name: 'Job Three', status: 'Active', pm: 'Pete Pm' }];
  W._crm = Object.assign(W._crm || {}, { users: U, projects: J });
  let saved = null; W._setProjects = f => { saved = f(J); W._crm.projects = saved; }; W._setLeads = () => {};
  const box = document.createElement('div'); document.body.appendChild(box); W._gcPmgRender(box);
  await new Promise(r => setTimeout(r, 400));
  const names = sel => [...box.querySelectorAll('[data-pmg="' + sel + '"] option')].map(o => o.textContent).filter(t => t !== '—');
  const out = { pm: names('jpm'), apm: names('japm'), sup: names('jsup') };
  const from = box.querySelector('[data-pmg="rfrom"]'); from.value = 'pete@x.com'; from.dispatchEvent(new Event('change', { bubbles: true }));
  out.rows = box.querySelectorAll('[data-pmg-rjob]').length;
  box.querySelector('[data-pmg-rjob="j2"]').checked = false;
  box.querySelector('[data-pmg="rto"]').value = 'amy@x.com'; W.confirm = () => true;
  box.querySelector('[data-pmg-act="reassign"]').click(); await new Promise(r => setTimeout(r, 800));
  out.after = (saved || []).map(p => p.id + ':' + p.pm);
  return out;
});
ok(r.pm.includes('Ada Admin') && r.pm.includes('Pete Pm') && !r.pm.includes('Old Gone'), 'PM list: PMs and admins (no one who left)', r.pm);
ok(['Ada Admin', 'Pete Pm', 'Ed Est', 'Amy Apm', 'Sam Super'].every(n => r.apm.includes(n)), 'APM list: any employee', r.apm);
ok(r.sup.includes('Amy Apm') && r.sup.includes('Sam Super') && !r.sup.includes('Ed Est'), 'Super list: APMs and supers', r.sup);
ok(r.rows === 3, 'picking "From" lists that person\'s 3 open jobs', r.rows);
ok(JSON.stringify(r.after) === JSON.stringify(['j1:Amy Apm', 'j2:Pete Pm', 'j3:Amy Apm']), 'only the ticked jobs moved', r.after);
ok(errs.length === 0, 'no page errors', errs.slice(0, 2));
console.log((fail ? 'FAILED ' : '') + 'JOBTEAM ' + pass + '/' + (pass + fail)); await c.close?.(); process.exit(fail ? 1 : 0);
