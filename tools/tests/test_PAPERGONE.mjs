// test_PAPERGONE.mjs <build> — owner 12/4: the 📄 Paperwork card leaves when its job is deleted or no job page is open.
const S0 = process.env.GC_SCRATCH || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const { computer, sleep, signIn, resetCloud } = await import(process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const build = process.argv[2]; if (!build) { console.error('usage: node test_PAPERGONE.mjs <dir>'); process.exit(2); }
resetCloud();
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); } };
const c = await computer('PG', { build, viewport: { width: 1280, height: 900 } }); const p = c.page(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('https://app.local/index.html'); await sleep(2500); await signIn(c, 'wjohnson@grayco-cs.com'); await sleep(6000);
const r = await p.evaluate(async () => {
  const W = window, out = {};
  W._crm = Object.assign(W._crm || {}, { projects: [{ id: 'PX1', name: 'Studio Res', status: 'Active' }] });
  W._gcOpenProject = { id: 'PX1', name: 'Studio Res' };
  const head = document.createElement('div'); head.className = 'gc-jobhead'; document.body.appendChild(head);
  const card = document.createElement('section'); card.className = 'gcef'; card.setAttribute('data-gcef', 'PX1'); card.textContent = 'Paperwork'; head.after(card);
  W._gcEstFlow.place(); out.kept = !!document.querySelector('section.gcef[data-gcef="PX1"]');
  W._crm.projects = [{ id: 'PX1', name: 'Studio Res', status: 'Active', deleted: true }];
  W._gcEstFlow.place(); out.afterDelete = !!document.querySelector('section.gcef[data-gcef="PX1"]');
  W._crm.projects = [{ id: 'PX1', name: 'Studio Res', status: 'Active' }];
  head.after(card); head.remove(); W._gcEstFlow.place(); out.noJobPage = !!document.querySelector('section.gcef[data-gcef="PX1"]');
  return out;
});
ok(r.kept === true, 'the card stays while its job page is open');
ok(r.afterDelete === false, 'deleting the job takes the card away');
ok(r.noJobPage === false, 'leaving the job page takes the card away');
ok(errs.length === 0, 'no page errors', errs.slice(0, 2));
console.log((fail ? 'FAILED ' : '') + 'PAPERGONE ' + pass + '/' + (pass + fail)); await c.close?.(); process.exit(fail ? 1 : 0);
