// diagnostic (slice1): why does the "Not saved yet" pill show in the offline harness? Made-up data only.
import * as H from '../wN/harness_N.mjs';
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Sample PM', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Carl Crew', email: 'crew@grayco-cs.com', role: 'Superintendent', payType: 'hourly', active: true }]);
H.cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Sample Homeowner', address: '100 Demo St', pm: 'Sample PM', superintendent: 'Carl Crew', status: 'Active', contract: 25000 }]);
H.cset('punch', []); H.cset('timesheets', []);
for (const who of ['crew@grayco-cs.com', 'sbiffle@grayco-cs.com']) {
  const C = await H.computer('D' + who[0], { build: process.argv[2], mobile: true });
  await H.signIn(C, who, 9000); await H.sleep(25000);
  const st = await C.ev(() => ({ nsp: window._gcNoSavePill && window._gcNoSavePill.state(), unsent: typeof window._gcUnsent === 'function' ? window._gcUnsent() : null }));
  console.log(who, JSON.stringify(st).slice(0, 1500));
  console.log('cloud keys', [...H.cloud.keys()].filter(k => /timeclock|timesheet/.test(k)).join(','));
  console.log('writes', JSON.stringify(H.writes.slice(-12).map(w => [w.key || w.k || w.table, w.status || w.code])).slice(0, 800));
  await C.b.close();
}
process.exit(0);
