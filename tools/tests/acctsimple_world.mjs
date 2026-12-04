// acctsimple_world.mjs — the made-up CRM for test_ACCTSIMPLE*.mjs (patch ACCTSIMPLE). Made-up data only.
export const PROJECTS = () => [
  { id: 'PJ1', name: 'Demo Kitchen Remodel', client: 'Pat Demo', address: '100 Demo St, Memphis, TN', autoPO: 'T601', status: 'active', type: 'Residential Reno', contract: 20000, created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' },
  { id: 'PJ2', name: 'Lee Bath', client: 'Lee Demo', address: '200 Demo Ave, Memphis, TN', autoPO: 'B202', status: 'active', type: 'Residential Reno', contract: 9000, created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' },
  { id: 'PJ3', name: 'Kim Old Roof', client: 'Kim Past', address: '300 Old Rd, Memphis, TN', autoPO: 'R303', status: 'completed', type: 'Roofing', contract: 4000, created: '2025-06-01', createdAt: '2025-06-01T12:00:00.000Z' },
  { id: 'PJ4', name: 'Ann Lake Deck', client: 'Ann Lake', address: '5 Shore Rd, Memphis, TN', autoPO: 'D404', status: 'active', type: 'Residential Reno', contract: 6000, created: '2026-11-21', createdAt: '2026-11-21T12:00:00.000Z' }
];
export const CUSTOMERS = () => [{ id: 'CU1', name: 'Pat Demo' }, { id: 'CU2', name: 'Lee Demo' }, { id: 'CU3', name: 'Kim Past' }, { id: 'CU4', name: 'Ann Lake' }];
export const SUBS = () => [{ id: 'S1', name: 'Demo Plumbing LLC', trade: 'Plumbing' }, { id: 'S2', name: 'Q&A Construction LLC', trade: 'Framing', email: 'qa@example.test' },
  { id: 'S3', name: 'Q and A Builders', trade: 'Framing', subMerges: [{ id: 'S9', name: 'QA Construction (old)' }] }];
export const VENDORS = () => [{ id: 'V1', name: 'ABC Supply Co', isSub: false, cat: 'Supplier', email: 'statements@abcsupply.example.test' }, { id: 'V2', name: 'Demo Lumber Yard', isSub: false, cat: 'Supplier' }];
export const INVS = () => [
  { id: 'I1', type: 'client', pid: 'PJ1', client: 'Pat Demo', invNum: '1042', amt: 5000, date: '2026-10-05', dueDate: '2026-11-04', status: 'sent', source: 'quickbooks', qbNum: '1042' },
  { id: 'I2', type: 'client', pid: 'PJ2', client: 'Lee Demo', invNum: '1043', amt: 3000, date: '2026-10-12', dueDate: '2026-11-11', status: 'sent', source: 'quickbooks', qbNum: '1043' },
  { id: 'I3', type: 'client', pid: 'PJ3', client: 'Kim Past', invNum: '1001', amt: 4000, date: '2025-07-01', status: 'sent', source: 'quickbooks', qbNum: '1001' },
  { id: 'B1', type: 'sub', pid: 'PJ1', sub: 'Demo Plumbing LLC', subId: 'S1', invNum: 'DP-55', amt: 800, date: '2026-11-02', recvDate: '2026-11-02', status: 'received' },
  { id: 'AB1', type: 'sub', payeeType: 'supplier', pid: 'PJ1', sub: 'ABC Supply Co', invNum: '2345678', amt: 412.5, date: '2026-11-02', recvDate: '2026-11-02', status: 'received' },
  { id: 'AB2', type: 'sub', payeeType: 'supplier', pid: 'PJ2', sub: 'ABC Supply Co', invNum: '2345690', amt: 220.1, date: '2026-11-09', recvDate: '2026-11-09', status: 'received' },
  { id: 'AB3', type: 'sub', payeeType: 'supplier', pid: 'PJ4', sub: 'ABC Supply Co', invNum: '2345701', amt: 135, date: '2026-11-16', recvDate: '2026-11-16', status: 'received' },
  /* a sub: one bill equals the sum of two others — NOT a statement (owner 12/4: "doesnt make sense why its here this is a sub") */
  { id: 'QA1', type: 'sub', pid: 'PJ1', sub: 'Q&A Construction LLC', subId: 'S2', invNum: '1530', amt: 1500, date: '2026-10-20', recvDate: '2026-10-20', status: 'received' },
  { id: 'QA2', type: 'sub', pid: 'PJ2', sub: 'Q&A Construction LLC', subId: 'S2', invNum: '1531', amt: 2000, date: '2026-10-22', recvDate: '2026-10-22', status: 'received' },
  { id: 'QA3', type: 'sub', pid: '', sub: 'Q&A construction', invNum: '1532', amt: 3500, date: '2026-10-26', recvDate: '2026-10-26', status: 'received' },
  /* a supplier's statement typed in as a bill: = AB-like bills of Demo Lumber Yard */
  { id: 'LY1', type: 'sub', payeeType: 'supplier', pid: 'PJ1', sub: 'Demo Lumber Yard', invNum: 'LY-1', amt: 100, date: '2026-11-03', recvDate: '2026-11-03', status: 'received' },
  { id: 'LY2', type: 'sub', payeeType: 'supplier', pid: 'PJ2', sub: 'Demo Lumber Yard', invNum: 'LY-2', amt: 250.25, date: '2026-11-10', recvDate: '2026-11-10', status: 'received' },
  { id: 'LYS', type: 'sub', payeeType: 'supplier', pid: '', sub: 'Demo Lumber Yard', invNum: 'STMT-1130', amt: 350.25, date: '2026-11-30', recvDate: '2026-11-30', status: 'received' }
];
