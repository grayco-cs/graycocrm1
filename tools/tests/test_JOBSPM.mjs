// test_JOBSPM.mjs <build-dir> [pictures] — patch JOBSPM: the office gives new leads to a PM from the Leads list. The job that is made by itself a few
// seconds later has that PM on it, and the PM sees it on his own computer. Made-up people only.
import { H, P, part, step, ok, note, open, row, rows, until, sleep } from './wholepath_world.mjs';
await part('JOBSPM', '', async () => {
  const at = new Date(Date.now() - 6e5).toISOString(), L = (id, name, phone) => ({ id, name, client: name, contactName: name, phone, email: id.toLowerCase() + '@example.test', address: '14 Birch Test Ln, Memphis, TN 38117', stage: 'New Lead', leadKind: 'Residential', type: 'Residential Reno', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, unassigned: true, date: at.slice(0, 10), createdAt: at, receivedAt: at, updatedAt: at });
  H.cset('leads', [L('LW1', 'Hannah Homeowner', '9015550311'), L('LW2', 'Harry Hallway', '9015550366')]);
  step('1 the office has Leads open for a while, then gives both to Pat'); let c = await open('office'); await c.view('leads'); await c.wait(() => !!document.querySelector('#gc-leads-hub [data-gcl-id="LW2"]'), null, 40000); await sleep(9000);
  for (const id of ['LW1', 'LW2']) { await c.act(async ([id, nm]) => { document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="' + id + '"] [data-gcl-asg]').click(); await new Promise(z => setTimeout(z, 700)); document.querySelector('#gcl-asgpick [data-asg-to="' + nm + '"]').click(); }, [id, P.pm[1]]);
    const j = await until(() => row('projects', p => p && p.leadId === id), 45000); ok(id + ': its job is made by itself', !!j, rows('projects').length); await sleep(2500); const k = row('projects', p => p && p.leadId === id); ok(id + ': Pat is the job\'s PM', !!k && k.pm === P.pm[1], k && { pm: k.pm, createdBy: k.createdBy, needsPm: k.needsPm }); }
  await c.shot('jobspm_office'); await c.done();
  step('2 Pat\'s own computer'); c = await open('pm'); await c.view('projects'); ok('Pat sees both jobs', await c.has('Hannah Homeowner', 20000) && await c.has('Harry Hallway', 5000), (await c.text()).slice(0, 400)); await c.shot('jobspm_pat'); await c.done();
});
