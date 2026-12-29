// n28lead.mjs — what the lead-page tests (LEADTRASH, LEADISJOB, GOODBAD, ESTOFF) share: made-up people and leads on the offline harness.
import { pathToFileURL, fileURLToPath } from 'url'; import path from 'path';
export const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(path.dirname(fileURLToPath(import.meta.url)), 'wN/harness_demo.mjs')).href);
export const { sleep, cset, cget, waitFor } = H;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
export const ADMIN = byId('u-wesley'), ADMIN2 = byId('u-nick'), PM = byId('u-pm'), EST = byId('u-sbiffle'), OFFICE = byId('u-office'), CREW = byId('u-crew');
export let pass = 0, fail = 0;
export const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } return !!c; };
export const crash = e => { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); };
export const iso = h => new Date(Date.now() - h * 3600e3).toISOString();
export const day = d => new Date(Date.now() + d * 864e5 - 6 * 3600e3).toISOString().slice(0, 10);
export const TEXTS = [];
export function seed(leads, projects, more){
  H.resetCloud(); H.cset('users', [
    { id: 'u1', name: 'Owner One', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u1b', name: 'Owner Two', email: ADMIN2, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
    { id: 'u5', name: 'Demo Super', email: CREW, role: 'Superintendent', active: true }, { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }]);
  H.cset('leads', leads); H.cset('projects', projects || []);
  for (const k of ['customers', 'schedule', 'estimates', 'expenses', 'vendors', 'subs', 'punch', 'projectDocs', 'invs', 'gc_office_tasks', 'cos']) H.cset(k, []);
  H.cset('gc_epahud_seed_v1', { at: '2026-11-18T00:00:00.000Z' });
  Object.keys(more || {}).forEach(k => H.cset(k, more[k]));
  H.onFn('automation-pause', () => ({ paused: false, flag: { on: false } }));
  H.onFn('texts', r => { TEXTS.push({ q: r.query, b: r.body }); return { ok: true }; });
}
let NP = 10;
export const L = (id, o) => Object.assign({ id, name: 'Lead ' + id, contactName: 'Sample ' + id, phone: '(901) 555-01' + (NP++), address: (NP * 10) + ' Sample St, Memphis, TN 38117', source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, leadKind: 'Residential', stage: 'New Lead', createdAt: iso(30), updatedAt: iso(30), companyId: 'construction' }, o);
export const ev = async (A, f, x) => { for (let i = 0; i < 30; i++) { try { return await A.ev(f, x); } catch (e) { if (!/context was destroyed|navigation|Target closed/i.test(String(e))) throw e; await sleep(800); } } return A.ev(f, x); };
export async function comp(name, who, opt){
  const A = await H.computer(name, Object.assign({ build: path.resolve(process.argv[2] || '.'), viewport: { width: 1440, height: 900 } }, opt || {}));
  await H.signIn(A, who, 30000); await waitFor(A, () => (window._crm && (window._crm.leads || []).length > 0) && window._gcLeadsHub && window._gcLeadWatch, null, 90000); await sleep(3500); return A;
}
export async function toLeads(A){ await ev(A, () => { window._setView('leads'); }); await waitFor(A, () => !!document.querySelector('#gc-leads-hub'), null, 30000); await sleep(1500);
  await ev(A, () => { const b = document.querySelector('#gc-leads-hub [data-gcl-v=list]'); if (b) b.click(); }); await sleep(900); }
export const rows = A => ev(A, () => [...document.querySelectorAll('#gc-leads-hub tr[data-gcl-id]')].map(r => r.getAttribute('data-gcl-id')));
export const lead = (A, id) => ev(A, id => { const l = (window._crm.leads || []).find(x => x && x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
export const cloudLead = id => { let v = H.cget('leads'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (v || []).find(l => l && l.id === id) || null; };
export const cloudJobs = f => (H.cget('projects') || []).filter(p => p && !/archiv/i.test(p.status || '') && (!f || f(p)));
export async function until(f, ms, step){ const t = Date.now(); let v; for (;;) { v = await f(); if (v || Date.now() - t > (ms || 15000)) return v; await sleep(step || 500); } }
export const SHOTS = process.argv[3] || '';
export const shot = async (A, n, el) => { if (!SHOTS) return; const p = A.page(); await (el ? p.locator(el).first() : p).screenshot({ path: SHOTS + '/' + n + '.png' }).catch(() => {}); };
export const end = (name, A) => { console.log(name + ' ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0); };

export const errsOf = c => c.errs.filter(e => !/ResizeObserver/.test(e) && !/unstable_scheduleCallback.*react-dom\.production/.test(e));
