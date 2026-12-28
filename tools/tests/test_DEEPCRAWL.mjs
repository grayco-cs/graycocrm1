// test_DEEPCRAWL.mjs <build-dir> [out-dir] — owner 12/22: "test all avenues use every button try everything". One ROLE per run, computer or
// phone: every left-menu tab (and the job, lead and estimate pages); in each, EVERY visible button — also send, approve, delete, archive (the
// whole world is made up and offline) — and every button inside the window it opens. A FAIL: a page error, "undefined / NaN / [object Object]"
// on the screen, a blank screen, a browser alert / confirm / prompt, "something went wrong". A button that does nothing at all is listed.
//   ROLE=admin|office|book|pm|apm|super|tech|est|sales|mkt|ins|insr|mit|mitt|none  PHONE=1
//   ROLEWALK=<folder> (test_ROLEBTN.mjs): goes on where the last run of this role stopped, presses what another role did not press yet, and also looks for
//   money on a screen of a person who sees none, navy, a window without a way out, a covered control on the phone, "not for you" after a press,
//   slow answers, and writes down every server door each role's buttons knock on.  TMAX=ms for the whole run  SHARD=1/3  MAXB=60 (per tab)  MAXIN=14 (per window)  TABS=regex
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const BUILD = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '/tmp/deepcrawl'), HERE = path.dirname(fileURLToPath(import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const ROLE = process.env.ROLE || 'admin', PHONE = process.env.PHONE === '1', MAXB = +(process.env.MAXB || 60), MAXIN = +(process.env.MAXIN || 14), [SI, SN] = (process.env.SHARD || '1/1').split('/').map(Number), TABS = process.env.TABS ? new RegExp(process.env.TABS, 'i') : null, KEY = ROLE + (PHONE ? '_phone' : '') + '_' + SI;
const H = await import(pathToFileURL(path.join(HERE, 'lib/wN/harness_demo.mjs')).href);
const PPL = { admin: ['Olive Owner', 'Admin'], office: ['Fran Office', 'Office Manager'], pm: ['Pat Pm', 'Project Manager'], apm: ['Andy Apm', 'Assistant PM'], super: ['Sam Super', 'Superintendent'], est: ['Ed Estimator', 'Estimator'], mkt: ['Mo Market', 'Marketing Manager'], ins: ['Ines Insure', 'Insurance PM'],
  book: ['Bea Books', 'Bookkeeper'], tech: ['Tim Tech', 'Field Technician'], sales: ['Sal Sales', 'Sales'], insr: ['Sid Senior', 'Senior Insurance PM'], mit: ['Max Mitman', 'Mitigation Manager'], mitt: ['Mia Mittech', 'Mitigation Technician'], none: ['Nora Norole', ''] };
const WALK = process.env.ROLEWALK ? path.resolve(process.env.ROLEWALK) : '', TMAX = +(process.env.TMAX || 0), TSTART = Date.now(), TABMS = +(process.env.TABMS || (WALK ? 80e3 : 9 * 60e3)), late = () => TMAX && Date.now() - TSTART > TMAX;
const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const PROG = WALK ? path.join(WALK, 'done_' + ROLE + (PHONE ? '_phone' : '') + '.json') : '', PRE = (WALK && rd(PROG)) || { tabs: {}, fn: {}, screens: {}, slow: [] }, GSEEN = path.join(WALK, 'seen' + (PHONE ? '_phone' : '') + '.json'), ALLSEEN = (WALK && rd(GSEEN)) || {}, NOMONEY = /^(super|apm|tech|mitt|none)$/.test(ROLE);
const mailOf = k => k + '.demo@example.com';
Object.keys(PPL).forEach(k => { H.ACCOUNTS[mailOf(k)] = { id: 'u-' + k, name: PPL[k][0], role: k === 'admin' ? 'admin' : WALK && /^(office|book)$/.test(k) ? 'office' : 'staff' }; });
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
function seed(){
  H.resetCloud(); const c = H.cset;
  c('users', Object.keys(PPL).map((k, i) => ({ id: 'u-' + k, name: PPL[k][0], email: mailOf(k), role: PPL[k][1], active: true, phone: '90155501' + (10 + i), payType: k === 'admin' ? 'owner' : 'salary' })));
  c('projects', [
    { id: 'P1', autoPO: 'T2001', name: 'Demo Kitchen', client: 'Zed Homeowner', clientPhone: '9015551234', clientEmail: 'zed@example.test', address: '100 Demo St', city: 'Bartlett', state: 'TN', zip: '38134', pm: 'Pat Pm', superintendent: 'Sam Super', apm: 'Andy Apm', estimator: 'Ed Estimator', status: 'active', contractStatus: 'signed', contract: 25000, pct: 40, type: 'Residential', startDate: day(-9), endDate: day(20), createdAt: ago(20), updatedAt: ago(1), subs: [{ id: 'r1', subId: 'S1', name: 'Ace Demo Drywall', trade: 'Drywall', status: 'Awarded', amount: 3000 }] },
    { id: 'P2', autoPO: 'T2002', name: 'Demo Roof', client: 'Demo Roof Client', address: '200 Demo Ave', city: 'Cordova', state: 'TN', pm: 'Pat Pm', superintendent: 'Sam Super', status: 'active', contractStatus: 'signed', contract: 14000, pct: 10, type: 'Roofing', createdAt: ago(12), updatedAt: ago(5) },
    { id: 'P3', autoPO: 'T2003', name: 'Demo Storm Claim', client: 'Demo Claim Client', address: '300 Demo Rd', pm: 'Ines Insure', status: 'active', contract: 9000, contractStatus: 'signed', type: 'Insurance', insurance: true, createdAt: ago(8), updatedAt: ago(1) },
    { id: 'P4', autoPO: 'T2004', name: 'Demo Done Bath', client: 'Demo Bath Client', address: '400 Demo Ln', pm: 'Pat Pm', status: 'Completed', contract: 7000, pct: 100, createdAt: ago(60), updatedAt: ago(3) }]);
  c('subs', [{ id: 'S1', name: 'Ace Demo Drywall', company: 'Ace Demo Drywall', trade: 'Drywall', isSub: true, phone: '9015552000', email: 'ace@example.test' }]); c('vendors', [{ id: 'V1', name: 'Demo Lumber Supply', cat2: 'Lumber', phone: '9015552100' }]);
  c('customers', [{ id: 'C1', name: 'Zed Homeowner', email: 'zed@example.test', phone: '9015551234', address: '100 Demo St' }]);
  c('schedule', [{ id: 'SC1', pid: 'P1', projectId: 'P1', date: day(0), title: 'Drywall hang', sub: 'Ace Demo Drywall', start: day(0), end: day(1) }]);
  c('leads', [{ id: 'L1', name: 'Bid — demo warehouse', client: 'Demo Warehouse Co', type: 'Commercial', leadKind: 'Commercial', stage: 'New Lead', bidDue: day(3), estimator: 'Ed Estimator', createdAt: ago(2), updatedAt: ago(2) }, { id: 'L2', name: 'Demo deck', client: 'Demo Web Lead', type: 'Residential', stage: 'New Lead', source: 'Website', phone: '9015553333', email: 'web@example.test', address: '5 Demo Ct', pm: 'Pat Pm', assignedBy: 'Fran Office', createdAt: ago(0.1), updatedAt: ago(0.1) }]);
  c('estimates', [{ id: 'E1', name: 'Demo Kitchen base', status: 'Draft', pid: 'P1', client: 'Zed Homeowner', by: PPL[ROLE][0], lines: [{ id: 'H1', desc: 'Cabinets', cost: 6000, qty: 1, cat: 'Cabinets', type: 'material', mult: 'type' }], scope: { text: 'Kitchen remodel.' }, settings: {}, totalCost: 6000, totalCharge: 9000, createdAt: ago(3), savedAt: ago(3), updatedAt: ago(3) }]);
  c('invs', [{ id: 'I1', pid: 'P1', type: 'client', num: '2001', amt: 10000, status: 'paid', date: day(-10) }, { id: 'I2', pid: 'P1', type: 'client', num: '2002', amt: 5000, status: 'sent', date: day(-40), dueDate: day(-10) }, { id: 'I3', pid: 'P1', type: 'sub', sub: 'Ace Demo Drywall', num: 'A-7', amt: 1500, status: 'pending', date: day(-2) }]);
  c('cos', [{ id: 'CO1', pid: 'P1', num: 1, title: 'Add pantry', amt: 1200, status: 'pending', date: day(-1) }]); c('punch', [{ id: 'PU1', pid: 'P1', text: 'Touch up paint', done: false }]);
  c('expenses', [{ id: 'X1', pid: 'P1', vendor: 'Demo Lumber Supply', amt: 212.4, date: day(-1), cat: 'Materials' }]); c('timesheets', []); c('projectDocs', []);
  c('gc_office_tasks', [{ id: 'T1', label: 'Call Zed back', assignees: [mailOf(ROLE)], assignee: PPL[ROLE][0], addedBy: 'Olive Owner', addedAt: ago(1), updatedAt: ago(1), done: false }]);
  c('gc_approval_queue', { items: [] });
  if (WALK) {
    const pj = H.cget('projects'), me = PPL[ROLE][0]; pj[0].crew = ['Tim Tech']; pj[1].crew = ['Tim Tech']; pj[2].crew = ['Mia Mittech']; pj[2].estimator = 'Ed Estimator'; pj[2].salesperson = 'Sal Sales'; pj[2].mitigationManager = 'Max Mitman';
    pj.push({ id: 'P5', autoPO: 'T2005', name: 'Demo Wet Basement', client: 'Demo Wet Client', clientPhone: '9015551299', clientEmail: 'wet@example.test', address: '500 Demo Way', city: 'Memphis', state: 'TN', zip: '38117', pm: /^(mit|mitt|insr)$/.test(ROLE) ? me : 'Max Mitman', superintendent: 'Mia Mittech', crew: ['Mia Mittech'], status: 'active', contract: 5400, contractStatus: 'signed', type: 'Mitigation', companyId: 'mitigation', insurance: true, createdAt: ago(3), updatedAt: ago(0.5) }); c('projects', pj);
    c('gc_claims', [{ id: 'CL1', projectId: 'P5', title: 'Demo Wet Basement', phase: 'Work', scope: 'mitigation', jobType: 'water', mitigation: true, companyId: 'mitigation', carrier: 'Demo Mutual', claimNumber: 'D-100', createdAt: ago(3), updatedAt: ago(0.5), contactedAt: ago(2.5), rooms: [{ id: 'R1', name: 'Basement', l: 12, w: 10, h: 8, affected: true }], equipment: [{ id: 'e1', kind: 'airmover', room: 'Basement', qty: 4, placedAt: ago(2) }, { id: 'e2', kind: 'dehu', room: 'Basement', qty: 1, placedAt: ago(2) }], moisture: [{ id: 'm1', room: 'Basement', material: 'Drywall', point: 'N1', reading: 30, goal: 12, date: day(-1), at: ago(1) }] },
      { id: 'CL2', projectId: 'P3', title: 'Demo Storm Claim', phase: 'Estimate', scope: 'reconstruction', jobType: 'wind', carrier: 'Demo Casualty', claimNumber: 'C-200', assignedTo: 'Ines Insure', createdAt: ago(8), updatedAt: ago(1), contactedAt: ago(7), rooms: [{ id: 'R2', name: 'Kitchen', l: 12, w: 14, h: 8, affected: true }], payments: [{ id: 'Y1', date: day(-2), from: 'Carrier', kind: 'ACV (first check)', amount: 7000, status: 'Received' }], docs: [] }]);
    const sc = H.cget('schedule'); ['Tim Tech', 'Sam Super', 'Mia Mittech'].forEach((n, i) => sc.push({ id: 'SCX' + i, pid: i === 2 ? 'P5' : 'P1', projectId: i === 2 ? 'P5' : 'P1', date: day(0), start: day(0), end: day(0), title: 'Demo work ' + (i + 1), assignee: n, startTime: '08:00', endTime: '12:00' })); c('schedule', sc);
    const ld = H.cget('leads'); ld.push({ id: 'L3', name: 'Demo own lead', client: 'Demo Own Client', type: 'Residential', stage: 'Contacted', phone: '9015554444', email: 'own@example.test', address: '7 Demo Ct', pm: me, estimator: me, salesperson: me, createdAt: ago(1), updatedAt: ago(0.5) }); c('leads', ld);
    c('dailyLogs', [{ id: 'DL1', pid: 'P1', date: day(-1), by: 'Sam Super', work: 'Hung drywall in the kitchen', crew: '3' }]); c('punch', [{ id: 'PU1', pid: 'P1', text: 'Touch up paint', done: false, assignee: 'Tim Tech' }]);
    c('timesheets', [{ id: 'TS1', userId: 'u-tech', name: 'Tim Tech', employee: 'Tim Tech', date: day(-1), hours: 8, pid: 'P1' }]); const cx = H.cget('cos'); cx.push({ id: 'CO2', pid: 'P1', num: 2, title: 'Bigger island', amt: 2310, status: 'approved', date: day(-4) }); c('cos', cx);
    c('gc_automation_pause', { on: false }); c('products', [{ id: 'PR1', name: 'Demo base cabinet', desc: 'Demo base cabinet', cost: 210, price: 294, unit: 'ea', cat: 'Cabinets' }]); c('warranties', [{ id: 'W1', pid: 'P4', title: 'Demo bath warranty', status: 'active', start: day(-3), end: day(362) }]);
    c('projectDocs', [{ id: 'DC1', pid: 'P1', name: 'Demo contract.pdf', cat: 'Contract', type: 'application/pdf', uploaded: day(-9), by: 'Pat Pm' }, { id: 'DC2', pid: 'P1', name: 'Demo floor plan.pdf', cat: 'Plans', type: 'application/pdf', uploaded: day(-9), by: 'Pat Pm' }]);
    c('gc_job_messages', JSON.stringify([{ id: 'MS1', pid: 'P1', at: ago(0.1), text: 'Drywall is on site', authorName: 'Sam Super', authorId: 'u-super' }]));
  }
}
seed();
const NOISE = /ResizeObserver|Script error|net::ERR|Failed to fetch|Load failed|NetworkError|AbortError|play\(\)|WebGL|THREE|google|maps/i;
const c = await H.computer('dc-' + KEY, { build: BUILD, mobile: PHONE, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(x => localStorage.setItem(x, '1')); } catch (e) {}
  const D = window.__dc = { dlg: [], mut: 0, net: 0, ext: 0, cerr: [], long: 0 }; try { new PerformanceObserver(l => l.getEntries().forEach(e => { D.long += e.duration; })).observe({ type: 'longtask' }); } catch (e) {}
  window.alert = m => { D.dlg.push('alert: ' + String(m).slice(0, 120)); }; window.confirm = m => { D.dlg.push('confirm: ' + String(m).slice(0, 120)); return true; }; window.prompt = m => { D.dlg.push('prompt: ' + String(m).slice(0, 120)); return ''; };
  window.print = () => { D.ext++; }; window.open = () => { D.ext++; return null; };
  const f = window.fetch; window.fetch = function(){ D.net++; return f.apply(this, arguments); }; const ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function(){ if (this.type === 'file') { D.ext++; return; } return ic.apply(this, arguments); };
  const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if (/^(blob:|data:|tel:|sms:|mailto:|https?:)/.test(this.getAttribute('href') || '') || this.download) { D.ext++; return; } return ac.apply(this, arguments); };
  document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (a && !/^(#|javascript:)/.test(a.getAttribute('href'))) { D.ext++; e.preventDefault(); } }, true);
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(l => { D.mut += l.length; }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true }));
}] });
const p = c.page(), FAILS = [], DEAD = [], SEEN = new Set(); let clicks = 0, cur = '';
const ready = () => H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.projects || []).length), null, 60000);
await H.signIn(c, mailOf(ROLE), 9000); await ready(); await H.sleep(6000);
const save = () => fs.writeFileSync(path.join(OUT, KEY + '.json'), JSON.stringify({ role: ROLE, phone: PHONE, clicks, fails: FAILS, dead: DEAD }, null, 1));
async function bad(kind, where, info){ const k = kind + '|' + where + '|' + String(info).slice(0, 80); if (SEEN.has(k)) return; SEEN.add(k); const f = KEY + '_' + (FAILS.length + 1) + '.png'; FAILS.push({ kind, where, info: String(info).slice(0, 500), shot: f }); console.log('FAIL ' + kind + ' · ' + where + ' · ' + String(info).slice(0, 260)); await p.screenshot({ path: path.join(OUT, f), timeout: 8000 }).catch(() => {}); save(); }
/* what is on top: a window (dialog / fixed layer) or the page */
const PAGE = `(() => { const vis = e => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const layers = () => [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); if (s.position !== 'fixed' && e.getAttribute('role') !== 'dialog') return false; if (!vis(e) || e.closest('aside')) return false; const r = e.getBoundingClientRect(); return r.width * r.height > innerWidth * innerHeight * 0.18 && s.pointerEvents !== 'none' && (+s.zIndex >= 40 || e.getAttribute('role') === 'dialog'); }).filter((e, i, l) => !l.some(o => o !== e && o.contains(e)));
  const top = () => { const l = layers().filter(e => !e.hasAttribute('data-dc-base')); return l.sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0)).pop() || null; };
  const name = b => ((b.innerText || b.getAttribute('aria-label') || b.title || b.placeholder || b.id || '') + '').replace(/\\s+/g, ' ').trim().slice(0, 46);
  const list = root => { const seen = {}, out = []; [...root.querySelectorAll('button,[role=button],[role=tab],[role=menuitem],a[href],a:not([href]),summary,[onclick],input[type=checkbox],tr,li,.card,[data-pid]')].forEach(b => { if (!vis(b) || b.disabled || b.closest('aside,[data-dc-base]') && root === document) return; const cs = getComputedStyle(b); if (/^(TR|LI|DIV)$/.test(b.tagName) && !b.hasAttribute('onclick') && b.getAttribute('role') !== 'button' && cs.cursor !== 'pointer') return; const r = b.getBoundingClientRect(); if (r.width < 6 || r.height < 6) return; const n = name(b); if (!n) return; const k0 = b.tagName + '|' + n.replace(/\\d+/g, '#'); seen[k0] = (seen[k0] || 0) + 1; if (seen[k0] > 2) return; out.push({ k: k0 + '|' + seen[k0], n, b }); }); return out; };
  window.__dcT = { vis, layers, top, list, name }; })()`;
const inst = () => c.ev(s => { if (!window.__dcT) (0, eval)(s); }, PAGE);
const names = inTop => c.ev(t => { const T = window.__dcT, r = t ? T.top() : (document.querySelector('#root main') || document.querySelector('main') || document.body); return r ? T.list(r).map(x => [x.k, x.n]) : []; }, inTop);
const press = (k, inTop) => c.ev(([k, t]) => { const T = window.__dcT, r = t ? T.top() : (document.querySelector('#root main') || document.querySelector('main') || document.body); const x = r && T.list(r).find(z => z.k === k); if (!x) return null; const D = window.__dc; const st = { m: D.mut, n: D.net, e: D.ext, d: D.dlg.length, y: scrollY, on: /active|selected|\bon\b/.test(x.b.className || '') || x.b.getAttribute('aria-selected') === 'true' || x.b.getAttribute('aria-pressed') === 'true' }; st.l = D.long; st.t = document.body.innerText || ''; st.t = st.t.length > 60000 ? '' : st.t; try { x.b.scrollIntoView({ block: 'center' }); } catch (e) {}
  try { const q = x.b.getBoundingClientRect(), X = q.left + q.width / 2, Y = q.top + Math.min(q.height / 2, 40), o = X > 0 && Y > 0 && X < innerWidth && Y < innerHeight ? document.elementFromPoint(X, Y) : null; if (o && !x.b.contains(o) && !o.contains(x.b)) { let c = o; while (c.parentElement && c.parentElement !== document.body && !c.id) c = c.parentElement; st.cov = (c.id || c.className || c.tagName) + ' "' + (o.innerText || '').slice(0, 40) + '"'; } else if (X <= 0 || X >= innerWidth) st.off = Math.round(X); } catch (e) {}
  x.b.click(); return st; }, [k, inTop]);
const LOOK = `(() => { const vis = window.__dcT.vis, out = { money: [], navy: [], wide: 0 }, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const m = /\\$\\s?\\d[\\d,.]*|\\b\\d{1,3},\\d{3}(\\.\\d\\d)?\\b/.exec(n.nodeValue || ''); if (!m) continue; const e = n.parentElement; if (!e || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName) || !vis(e)) continue; let c = e; while (c.parentElement && (c.innerText || '').length < 30) c = c.parentElement; out.money.push((c.innerText || '').replace(/\\s+/g, ' ').slice(0, 140)); if (out.money.length > 5) break; }
  document.querySelectorAll('header,section,div,button,nav,a,th,tr').forEach(e => { if (out.navy.length > 3) return; const r = e.getBoundingClientRect(); if (r.width * r.height < 2400 || r.bottom < 0 || r.top > innerHeight) return; const s = getComputedStyle(e), m = /rgba?\\((\\d+), (\\d+), (\\d+)(?:, ([\\d.]+))?\\)/.exec(s.backgroundColor + (s.backgroundImage !== 'none' ? ' ' + s.backgroundImage : '')) , all = (s.backgroundColor + ' ' + (s.backgroundImage !== 'none' ? s.backgroundImage : '')).match(/rgba?\\([^)]+\\)/g) || []; for (const q of all) { const v = q.match(/[\\d.]+/g).map(Number); if (v.length > 3 && v[3] < 0.6) continue; if (v[0] < 45 && v[1] < 75 && v[2] > 50 && v[2] < 150 && v[2] > v[0] + 24 && v[2] > v[1] + 14 && vis(e)) { out.navy.push(q + ' ' + e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className).slice(0, 40) + ' "' + (e.innerText || '').replace(/\\s+/g, ' ').slice(0, 40) + '"'); break; } } });
  out.wide = document.documentElement.scrollWidth - innerWidth; return out; })()`.replace(/\\\\/g, '\\');
let fnN = 0; const NOTFOR = /[^\n]{0,80}(not allowed|only (an? |the )?(admin|owner|office|pm)|ask (your|the|an?) (pm|office|admin|owner)|is for (the )?(office|admins?|owners?|project managers|marketing)|don.t have (access|permission)|no access|not authori[sz]ed)[^\n]{0,80}/i;
async function walkLook(where, st){
  if (!WALK) return;
  for (const f of c.fn.slice(fnN)) { const b = f.body && typeof f.body === 'object' ? f.body : {}, k = f.name + '|' + f.method + '|' + (b.action || b.op || b.kind || (f.query || {}).action || (f.query || {}).op || ''); if (!PRE.fn[k]) PRE.fn[k] = where; } fnN = c.fn.length;
  if (st && st.cov && PHONE) await bad('covered', where, st.cov); if (st && st.off && PHONE) await bad('off the screen', where, 'at ' + st.off);
  const o = await c.ev(s => (0, eval)(s), LOOK).catch(() => null); if (!o) return;
  if (NOMONEY) for (const m of o.money) { const k = where.split(' › ')[0]; walkLook.n = walkLook.n || {}; if ((walkLook.n[k] = (walkLook.n[k] || 0) + 1) < 40) await bad('money', k, m); } for (const x of o.navy) await bad('navy', 'any', x); if (PHONE && o.wide > 3) await bad('wider than the phone', where.split(' › ')[0], o.wide + ' px');
  if (st) { const z = await c.ev(st => { const t = document.body.innerText || ''; return { long: window.__dc.long - st.l, t: st.t ? t.split('\n').filter(x => x.trim() && !st.t.includes(x)).join('\n').slice(0, 6000) : '' }; }, st).catch(() => null); if (z) { if (z.long > 700) PRE.slow.push([where, Math.round(z.long)]); const r = NOTFOR.exec(z.t); if (r) await bad('says not for you', where, r[0].trim()); } }
}
const NEVER = /sign ?out|log ?out|switch user|lock screen|reload|refresh the app|clear (this )?(cache|browser)|update now/i;
let errN = c.errs.length;
async function check(where, st){
  const errs = c.errs.slice(errN).map(String).filter(e => !NOISE.test(e)); errN = c.errs.length; for (const e of errs) await bad('page error', where, e);
  const a = await c.ev(st => { const D = window.__dc, T = window.__dcT; if (!T) return { lost: true }; const t = document.body.innerText || ''; const m = /[^\n]{0,40}(\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date)[^\n]{0,40}/.exec(t), w = /[^\n]{0,60}(something went wrong|this page crashed|unexpected error|Minified React error)[^\n]{0,60}/i.exec(t);
    const root = document.getElementById('root'); return { junk: m && m[0], wrong: w && w[0], blank: !!root && (root.innerText || '').trim().length < 30 && t.trim().length < 60, dlg: st ? D.dlg.slice(st.d) : [], dead: st ? D.mut === st.m && D.net === st.n && D.ext === st.e && D.dlg.length === st.d && Math.abs(scrollY - st.y) < 4 && !st.on : false, top: !!T.top() }; }, st).catch(e => ({ gone: String(e.message) }));
  if (a.junk) await bad('junk text', where, a.junk); if (a.wrong) await bad('error on screen', where, a.wrong); if (a.blank) await bad('blank screen', where, 'nothing on the page'); for (const d of a.dlg || []) await bad('browser pop-up', where, d); await walkLook(where, st);
  return a;
}
/* a slow answer is not a dead button: look again after 2 more seconds */
async function still(where, st){ await H.sleep(2000); const x = await check(where, st).catch(() => ({})); return !!x.dead; }
async function closeTop(){ for (let i = 0; i < 4; i++) { const t = await c.ev(() => { const l = window.__dcT.top(); if (!l) return 0; const x = [...l.querySelectorAll('button,[role=button],a')].filter(window.__dcT.vis).find(b => /^(✕|×|x|✖|close|cancel|done|not now|later|skip|‹ back|← back|back|no)$/i.test((b.innerText || '').trim()) || /close|dismiss/i.test(b.getAttribute('aria-label') || '')); if (x) { x.click(); return 1; } return 2; }); if (!t) return true; if (t === 2) { await p.keyboard.press('Escape').catch(() => {}); } await H.sleep(260); if (t === 2 && i > 1) { const s = await c.ev(() => { const l = window.__dcT.top(); if (!l) return ''; const s = (l.id || String(l.className).slice(0, 40)) + ' "' + (l.innerText || '').replace(/\s+/g, ' ').slice(0, 90) + '" buttons: ' + [...l.querySelectorAll('button')].filter(window.__dcT.vis).map(b => (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 14)).slice(-6).join(' / '); return s; }); if (s && WALK) await bad('window with no plain way out', cur, s); await c.ev(() => { const l = window.__dcT.top(); if (l) l.remove(); }); } } return false; }
async function reload(){ seed(); await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await ready().catch(() => {}); await H.sleep(3500); await inst(); await base(); errN = c.errs.length; }
const base = () => c.ev(() => { document.querySelectorAll('[data-dc-base]').forEach(e => e.removeAttribute('data-dc-base')); const T = window.__dcT; for (let i = 0; i < 6; i++) { const l = T.top(); if (!l) break; if (l.id === '_gcJobPick' || /gc-fh|gc-ra-dock|tabbar|dock/i.test(l.id + l.className)) { l.setAttribute('data-dc-base', '1'); continue; } const x = [...l.querySelectorAll('button')].find(b => /^(✕|×|close|not now|later|skip|got it|done)/i.test((b.innerText || '').trim())); if (x) x.click(); else l.setAttribute('data-dc-base', '1'); } });
async function crawl(tab, go){
  cur = tab; const T0 = Date.now(); await go(); await H.sleep(1700); await inst(); await base(); await check(tab, null);
  const done = new Set(), via = {}, q = (await names(false)).slice(0, MAXB); let n = 0; const scr = WALK ? (await c.ev(() => { const r = document.querySelector('#root main') || document.querySelector('main') || document.body; return (r.innerText || '').replace(/\s+/g, ' ').slice(0, 160); }).catch(() => '')) : '';
  if (WALK) { PRE.screens[tab] = { text: scr, buttons: q.map(x => x[1]) }; await p.screenshot({ path: path.join(OUT, 'scr_' + ROLE + (PHONE ? '_phone' : '') + '_' + tab.replace(/[^a-z0-9]+/gi, '_').slice(0, 40) + '.jpg'), type: 'jpeg', quality: 45, scale: 'css', timeout: 8000 }).catch(() => {}); }
  while (q.length && n < MAXB && Date.now() - T0 < TABMS && !late()) {
    const [k, nm] = q.shift(); if (done.has(k) || NEVER.test(nm)) continue; done.add(k); if (WALK && ALLSEEN[tab + '|' + k] && ALLSEEN[tab + '|' + k] !== ROLE) { PRE.same = (PRE.same || 0) + 1; continue; } if (WALK) ALLSEEN[tab + '|' + k] = ROLE; n++;
    let st = await press(k, false).catch(() => null);
    if (!st) { await closeTop().catch(() => {}); await go(); await H.sleep(700); await inst(); if (via[k]) { await press(via[k], false).catch(() => null); await H.sleep(500); } st = await press(k, false).catch(() => null); if (!st) continue; }
    clicks++; await H.sleep(480); const w = tab + ' › ' + nm; let a = await check(w, st);
    if (a.lost || a.gone) { await H.sleep(2500); await reload(); await go(); await H.sleep(900); continue; }
    if (a.dead && await still(w, st)) DEAD.push(w);
    if (a.top) {
      const inside = (await names(true)).slice(0, MAXIN);
      for (const [k2, n2] of inside) { if (NEVER.test(n2) || /^(✕|×|close|cancel)$/i.test(n2)) continue; const wk = 'in|' + tab + '|' + k2; if (SEEN.has(wk) || WALK && (late() || ALLSEEN[wk] && ALLSEEN[wk] !== ROLE)) continue; SEEN.add(wk); if (WALK) ALLSEEN[wk] = ROLE;
        let s2 = await press(k2, true).catch(() => null); if (!s2) { await closeTop().catch(() => {}); if (!(await press(k, false).catch(() => null))) break; await H.sleep(450); s2 = await press(k2, true).catch(() => null); if (!s2) continue; }
        clicks++; await H.sleep(420); const b = await check(w + ' › ' + n2, s2); if (b.lost || b.gone) { await H.sleep(2500); await reload(); await go(); await H.sleep(900); break; } if (b.dead && await still(w + ' › ' + n2, s2)) DEAD.push(w + ' › ' + n2); }
      await closeTop().catch(() => {});
    } else { for (const x of await names(false).catch(() => [])) if (!done.has(x[0]) && !via[x[0]] && q.length + n < MAXB && !q.some(z => z[0] === x[0])) { via[x[0]] = k; q.push(x); } }
  }
  console.log('tab ' + tab + ': ' + n + ' buttons, ' + Math.round((Date.now() - T0) / 1000) + ' s'); save();
}
await inst(); await base();
const JOB = t => () => c.ev(t => { try { window._gcOpenJobTab ? window._gcOpenJobTab('P1', t) : window._gcOpenJobProfile('P1'); } catch (e) { window._gcOpenJobProfile('P1'); } }, t);
let todo = [];
if (PHONE) {
  const field = () => c.ev(() => { try { window._gcField.open(); } catch (e) {} });
  todo.push(['Phone home', field]); await field(); await H.sleep(1500); const tiles = await c.ev(() => [...document.querySelectorAll('#_gcJobPick button, #_gcJobPick [data-t], #gc-fh-tabs [data-t]')].filter(b => b.getClientRects().length).map(b => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean));
  [...new Set(tiles)].filter(t => !NEVER.test(t)).forEach(t => todo.push(['Phone ' + t, async () => { await field(); await H.sleep(600); await c.ev(t => { const b = [...document.querySelectorAll('#_gcJobPick button, #_gcJobPick [data-t], #gc-fh-tabs [data-t]')].find(b => b.getClientRects().length && (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) === t); if (b) b.click(); }, t); }]));
} else {
  await c.ev(() => { const b = document.querySelector('#gc-ra-desk [data-ra-a="full"]'); if (b) b.click(); }); await H.sleep(1200);
  const menu = await c.ev(() => [...document.querySelectorAll('aside nav button, aside button')].filter(b => b.offsetParent && !b.closest('#gc-ra-dock,#gc-fh-tabs')).map(b => b.innerText.replace(/\s+/g, ' ').replace(/\s\d+$/, '').trim()).filter(x => x && x !== '☰' && !/sign out/i.test(x)));
  [...new Set(menu)].forEach(l => todo.push([l, () => c.ev(l => { const b = [...document.querySelectorAll('aside nav button, aside button')].filter(b => b.offsetParent).find(b => b.innerText.replace(/\s+/g, ' ').replace(/\s\d+$/, '').trim() === l); if (b) b.click(); }, l)]));
  ['overview', 'documents', 'schedule', 'subs', 'invoices', 'photos', 'budget', 'notes'].forEach(t => todo.push(['Job page ' + t, JOB(t)]));
}
todo = todo.filter((x, i) => i % SN === SI - 1).filter(x => !TABS || TABS.test(x[0])); console.log(KEY + ' tabs: ' + todo.map(x => x[0]).join(' | '));
/* RECHECK=<an earlier run's json>: press only the buttons that did nothing there, each on a fresh screen, with 3 seconds to answer */
if (process.env.RECHECK) {
  const pre = JSON.parse(fs.readFileSync(process.env.RECHECK, 'utf8')).dead, SKIP = new RegExp(process.env.RESKIP || '^$', 'i'); let same = 0, gone = 0, n = 0;
  for (const w of [...new Set(pre)].filter(x => !SKIP.test(x))) {
    const tab = todo.map(x => x[0]).filter(x => w.startsWith(x + ' › ')).sort((a, b) => b.length - a.length)[0]; if (!tab) continue;
    const rest = w.slice(tab.length + 3), go = todo.find(x => x[0] === tab)[1]; n++;
    try {
      await reload(); await go(); await H.sleep(1800); await inst();
      const find = async nm => { for (const top of [true, false]) { const l = await names(top).catch(() => []), x = l.find(z => z[1] === nm) || l.find(z => nm.startsWith(z[1])); if (x) return [x[0], top]; } return null; };
      let st = null, one = await find(rest);
      if (one) st = await press(one[0], one[1]); else { const i = rest.indexOf(' › ', 1), A = rest.slice(0, i), B = rest.slice(i + 3), x = i > 0 && await find(A); if (x) { await press(x[0], x[1]); await H.sleep(1500); const y = await find(B); if (y) st = await press(y[0], y[1]); } }
      if (!st) { gone++; console.log('  not there  ' + w); continue; }
      clicks++; await H.sleep(3000); const a = await check(w, st);
      if (a.dead) { same++; DEAD.push(w); const f = KEY + '_dead' + same + '.png'; await p.screenshot({ path: path.join(OUT, f) }).catch(() => {}); console.log('  STILL DEAD ' + w + '  ' + f); }
    } catch (e) { console.log('  stopped    ' + w + ' ' + String(e.message).slice(0, 120)); }
  }
  save(); console.log('RECHECK ' + KEY + ': ' + n + ' pressed again, ' + same + ' still do nothing, ' + gone + ' not on the first screen, ' + FAILS.length + ' problems'); process.exit(FAILS.length ? 1 : 0);
}
let rl = 0; const keep = t => { if (!WALK) return; if (t) PRE.tabs[t] = (PRE.tabs[t] || 0) + 1; PRE.clicks = (PRE.clicks || 0) + clicks - (keep.n || 0); keep.n = clicks; PRE.fails = (PRE.fails || []).concat(FAILS.slice(keep.f || 0)); keep.f = FAILS.length; PRE.dead = (PRE.dead || []).concat(DEAD.slice(keep.d || 0)); keep.d = DEAD.length; PRE.all = todo.length; fs.writeFileSync(PROG, JSON.stringify(PRE)); fs.writeFileSync(GSEEN, JSON.stringify(Object.assign((rd(GSEEN) || {}), ALLSEEN))); };
for (const [t, go] of todo) { if (WALK && (PRE.tabs[t] || late())) continue; try { await crawl(t, go); if (WALK && late()) { keep(''); break; } keep(t); if (WALK && ++rl % 6 && (H.cget('projects') || []).some(x => x.id === 'P1') && !(await c.ev(() => !window._crm || !window.__dcT).catch(() => true))) { await closeTop().catch(() => {}); await base(); } else await reload(); } catch (e) { await bad('crawler stopped', t, e && e.message); try { await reload(); } catch (e2) { break; } } }
keep(''); save(); console.log('DEEPCRAWL ' + KEY + ': ' + todo.length + ' screens, ' + clicks + ' presses, ' + FAILS.length + ' problems, ' + DEAD.length + ' did nothing'); process.exit(FAILS.length ? 1 : 0);
