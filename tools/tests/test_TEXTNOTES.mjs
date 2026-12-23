// test_TEXTNOTES.mjs <build-dir> — owner 12/23: a lead, an appointment, notes, a photo and a link texted to the GrayCo number "should flow into the
// CRM so when we make the estimate in the job we can also see the notes we made and descriptions". The stored result of real texts
// (test_TEXTJOB_fn.mjs, TJ_OUT) → what an admin's computer and a PM's phone show. Made-up people only. Part: WHO=desk | phone.
import path from 'path'; import fs from 'fs'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(process.argv[2] || '.', 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 700))); };
const build = path.resolve(process.argv[2] || '.'), HERE = path.dirname(new URL(import.meta.url).pathname), out = path.join(os.tmpdir(), 'tj_' + process.pid + '.json');
execFileSync(process.execPath, [path.join(HERE, 'test_TEXTJOB_fn.mjs')], { env: Object.assign({}, process.env, { TJ_OUT: out }), stdio: 'ignore' });
const T = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out);
const shift = Date.now() - 3 * 3600e3 - Date.parse(T.projects[3].createdAt), now = v => JSON.parse(JSON.stringify(v).replace(/"(at|addedAt|createdAt|updatedAt|savedAt|receivedAt)":"([^"]+)"/g, (m, k, d) => isFinite(Date.parse(d)) ? '"' + k + '":"' + new Date(Date.parse(d) + shift).toISOString() + '"' : m));
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), PM = 'demo.pm@example.com'; ACC[PM] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; H.resetCloud();
const J = now(T.projects)[3], LID = J.leadId, old = new Date(Date.now() - 9 * 864e5).toISOString();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Pm', email: PM, role: 'Project Manager', payType: 'salary', active: true }]);
H.cset('projects', [{ id: 'P0', name: 'Other Job', client: 'Other Person', status: 'Active', pm: 'Demo Pm', pmEmail: PM, notes: 'Another job\'s private words', createdAt: old, updatedAt: old }, J]);
H.cset('leads', [{ id: LID, name: 'Casey Ford', contactName: 'Casey Ford', phone: '(901) 555-0177', address: '455 Oak St', scope: 'roof leak over the kitchen, two layers of shingles', pm: 'Demo Pm', pmEmail: PM, assignedTo: 'Demo Pm', assignedToEmail: PM, assignedBy: ACC[ADM].name, assignedAt: new Date().toISOString(), stage: 'New Lead', leadKind: 'Residential', source: 'Text from Admin', createdAt: J.createdAt, updatedAt: J.createdAt },
  { id: 'L-open', name: 'Vera Vance', contactName: 'Vera Vance', phone: '(901) 555-7555', address: '31 Cedar Cove', pm: 'Demo Pm', pmEmail: PM, assignedTo: 'Demo Pm', assignedToEmail: PM, stage: 'New Lead', leadKind: 'Residential', source: 'Phone', createdAt: old, updatedAt: old }]);
for (const k of ['schedule', 'gc_text_notes', 'gc_photos', 'gc_text_appts']) H.cset(k, now(T[k]));
for (const k of ['estimates', 'customers', 'invs', 'cos', 'projectDocs']) H.cset(k, []);
const list = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
async function go(n, email, opt){ const c = await H.computer('tn-' + n, Object.assign({ build }, opt || {})); await H.signIn(c, email, 9000); await H.waitFor(c, () => !!window._gcQuickEst && !!window._gcLeadInbox && (window._crm && window._crm.projects || []).length > 0, null, 90000); await H.sleep(2000); return c; }
const later = c => c.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^Later$/.test(x.textContent.trim())); if (b) b.click(); });
async function estimate(c, who){
  const got = await H.waitFor(c, id => { const p = (window._crm.projects || []).find(x => x.id === id); return !!p && /tan color/.test(String(p.notes)); }, J.id, 60000);
  ok(got, who + ': the texted note is in the job\'s notes', await c.ev(id => (window._crm.projects.find(x => x.id === id) || {}).notes, J.id));
  await c.ev(id => window._gcQuickEst.open({ pid: id }), J.id); await H.waitFor(c, () => !!document.querySelector('#gc-qe [data-gcjn-ref]'), null, 8000); await H.sleep(500);
  const n = await c.ev(() => { const d = document.querySelector('#gc-qe [data-gcjn]'); if (!d) return null; const r = d.getBoundingClientRect(), a = d.querySelector('a'); return { t: d.innerText, open: d.open, w: r.width, vw: innerWidth, over: d.scrollWidth > d.clientWidth + 1, href: a && a.href, inputs: d.querySelectorAll('input,textarea').length, ph: d.querySelectorAll('[data-gcjn-ref]').length }; });
  ok(n && n.open && /Notes on this job/.test(n.t), who + ': the estimate shows "Notes on this job"', n);
  ok(n && /roof leak over the kitchen, two layers of shingles/.test(n.t) && /tan color/.test(n.t) && /Owen Admin/.test(n.t), who + ': what was texted, with who and when', n && n.t);
  ok(n && n.href === 'https://photos.example.com/share/AbC-12345?k=77' && n.inputs === 0, who + ': the link can be tapped; the notes are read only', n);
  ok(n && n.ph === 1, who + ': the texted photo can be opened', n);
  ok(n && !/Another job/.test(n.t) && (n.t.match(/two layers of shingles/g) || []).length === 1, who + ': only this job\'s notes, nothing twice', n && n.t);
  ok(n && n.w <= n.vw && !n.over, who + ': it fits the screen', n);
  await c.page().screenshot({ path: path.join(process.env.GC_SHOTS || '/tmp', 'textnotes_' + who + '.png') });
}
try {
if (!process.env.WHO || process.env.WHO === 'desk') {
  const c = await go('desk', ADM, { viewport: { width: 1440, height: 900 } }); await later(c); await estimate(c, 'computer');
  await c.ev(() => document.querySelector('#gc-qe [data-qe="x"]').click()); await H.sleep(800);
  const lead = await H.waitFor(c, () => { const l = (window._crm.leads || []).find(x => x.id === 'L-open'); return !!l && /sketch from the customer/.test(String(l.notes)) && (l.docs || []).some(d => /^sb:/.test(d.ref)); }, null, 40000);
  ok(lead, 'a photo texted for a lead with no job: its words in the lead\'s notes, the photo on the lead', await c.ev(() => { const l = window._crm.leads.find(x => x.id === 'L-open'); return l && [l.notes, l.docs]; }));
  const r = await c.ev(id => window._gcLeadInbox.createJob(id).then(x => ({ pid: x.pid, existed: x.existed }), e => String(e)), LID); await H.sleep(1500);
  ok(r && r.pid === J.id && r.existed && await c.ev(id => window._crm.projects.filter(p => p.leadId === id).length, LID) === 1, 'the page makes no second job for that lead', r);
  ok(await c.ev(id => (window._crm.projects.find(p => p.id === id) || {}).pm, J.id) === 'Demo Pm', 'the PM the lead was given to is on the job', await c.ev(id => (window._crm.projects.find(p => p.id === id) || {}).pm, J.id));
  const ap = await c.ev(() => (window._crm.schedule || []).filter(x => /Casey/.test(x.title)).map(x => [x.id, x.scope, x.pid])); ok(ap.length === 1 && ap[0][2] === J.id, 'the texted appointment is on the job\'s schedule once', ap);
  await c.ev(id => { window._gcEST3.newEst(id, { full: true }); }, J.id); await H.sleep(4000);
  ok(await c.ev(() => { const d = document.querySelector('#gc-jn-full [data-gcjn]'); return !!d && /two layers/.test(d.innerText); }), 'the full estimate builder shows them too', await c.ev(() => (document.getElementById('gc-est-wrap') || {}).innerText && document.getElementById('gc-est-wrap').innerText.slice(0, 300)));
  await c.page().screenshot({ path: path.join(process.env.GC_SHOTS || '/tmp', 'textnotes_full.png') });
}
if (!process.env.WHO || process.env.WHO === 'phone') {
  H.cset('projects', list('projects').map(p => p.id === J.id ? Object.assign({}, p, { pm: 'Demo Pm', pmEmail: PM, updatedAt: new Date().toISOString() }) : p));
  const c = await go('phone', PM, { mobile: true }); await later(c); await estimate(c, 'phone');
}
} catch (e) { ok(false, 'the test ran to the end', String(e && e.stack).slice(0, 600)); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); try { await H.done(); } catch (e) {} process.exit(fail ? 1 : 0);
