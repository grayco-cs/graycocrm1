// test_APPTKEEP_fn.mjs <build-dir> [edit|insp|lead] — 📅 My Schedule on the phone → Edit → change the time or the day → Save, and Cancel (the real form,
// record builder, save and appointment list cut from index.html; the page is a small stand-in). Made-up data only.
//   edit: an inspection, a meeting, a site visit, an office meeting with no job, a milestone: only the time changes, name and kind stay.
//   insp: moving / cancelling an inspection goes to the inspections list too (the CRM's own schedule check then agrees).
//   lead: cancelling or moving a lead's appointment changes the lead too, so the job no longer shows it as going ahead.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const B = path.resolve(process.argv[2] || '.'), only = process.argv[3] || '', T = fs.readFileSync(path.join(B, 'index.html'), 'utf8');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const script = has => { const i = T.indexOf(has); if (i < 0) throw new Error('not found: ' + has); const a = T.lastIndexOf('<script', i); return T.slice(T.indexOf('>', a) + 1, T.indexOf('</script>', i)); };
const PMF = script("var APPT_KINDS = ['Estimate', 'Site visit'"), L = PMF.split('\n');
const cut = (LL, n) => { const i = LL.findIndex(x => x.startsWith('function ' + n + '(')); if (i < 0) return ''; let j = i; try { new vm.Script(LL[i]); } catch (e) { while (LL[++j] !== '}'); } return LL.slice(i, j + 1).join('\n'); };
const JOBS = [{ id: 'P1', name: 'Test job', client: 'Made Up', address: '1 Test St', leadId: 'LFLD_1' }];
function world(rows, leads, insp){
  const el = () => ({ setAttribute(){}, style: {}, appendChild(){}, querySelector: () => null });
  const w = { console, Promise, Object, Array, Math, Date, RegExp, JSON, String, Number, document: { addEventListener(){}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, head: el(), body: el(), documentElement: el() }, setTimeout: () => 0, setInterval: () => 0, addEventListener(){}, disk: rows, toasts: [], inspCalls: [] };
  w.window = w; w.W = w; vm.createContext(w);
  w._crm = { projects: JOBS, leads: leads || [], subs: [], schedule: rows, users: [] };
  w._setSchedule = fn => { w._crm.schedule = fn(w._crm.schedule); }; w._setLeads = fn => { w._crm.leads = fn(w._crm.leads); };
  w.idbGet = async () => w.disk; w.idbSet = async (k, v) => { w.disk = v; };
  if (insp) w._gcInsp2 = { list: (pid, all) => insp.filter(r => r.pid === pid && (all || !r.archived)), canEdit: () => true,
    reschedule: (pid, id, o) => { w.inspCalls.push(['move', id, o.date, o.from, o.to]); const r = insp.find(x => x.id === id); r.date = o.date; r.from = o.from; r.to = o.to; w._setSchedule(l => l.map(x => x.id === 'SCH_INS_' + id ? Object.assign({}, x, { date: o.date, time: o.from }) : x)); return { ok: true, row: r }; },
    archive: (pid, id) => { w.inspCalls.push(['archive', id]); insp.find(x => x.id === id).archived = true; return { ok: true }; } };
  Object.assign(w, { s: v => v == null ? '' : String(v).trim(), low: v => String(v == null ? '' : v).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], esc: v => String(v == null ? '' : v), users: () => [{ name: 'Test PM', role: 'PM', active: true }], C: () => w._crm, proj: id => JOBS.find(q => q.id === id) || null, leadById: id => w._crm.leads.find(l => l.id === id) || null,
    myJobs: () => JOBS, myLeads: () => w._crm.leads, myJobIds: () => ({ P1: 1 }), seesAll: () => false, myName: () => 'Test PM', SV: { day: '2026-12-28' }, today: () => '2026-12-26', nowIso: () => '2026-12-26T12:00:00Z', uid: q => q + 'x', pad: n => String(n).padStart(2, '0'), ymd: v => String(v || '').slice(0, 10), coOf: () => '', canEdit: () => true, toast: t => w.toasts.push(t), warn: e => w.toasts.push('warn ' + e), tomb: () => false, D: { body: { contains: () => false } }, pflWire(){}, K: () => null, later(){}, openSched(){},
    PEND: { up: {}, rm: {}, at: 0 }, SAVES: 0, HC: {}, KEEP: {}, repaint(){}, sched: () => w._crm.schedule, withTimeout: q => q,
    sheet: (t, h) => { const o = { addEventListener(){}, setAttribute(){}, querySelector(q){ let m; if (/data-seg=/.test(q)) { const g = /data-seg="(\w+)"/.exec(q)[1], sm = new RegExp('data-seg="' + g + '">(.*?)</div>').exec(h); if (!sm) return null; const seg = g === 'ak' && w.TAP ? 'data-v="' + w.TAP + '" class="on"' : sm[1]; m = /data-v="([^"]*)" class="on"/.exec(seg); return m ? { getAttribute: () => m[1] } : null; }
      const k = /data-f="([^"]+)"/.exec(q)[1]; if (/^(with|crew|sub|for)$/.test(k)) { const b = new RegExp('<select data-f="' + k + '"[^>]*>(.*?)</select>').exec(h); if (!b) return null; m = /<option value="([^"]*)" selected/.exec(b[1]); return { type: 'x', value: m ? m[1] : '' }; }
      if (k === 'err') return { set textContent(v){ if (v) w.toasts.push('ERR ' + v); } };
      if (k === 'notes') { m = /<textarea data-f="notes"[^>]*>([\s\S]*?)<\/textarea>/.exec(h); return { type: 'x', value: w.EDIT.notes != null ? w.EDIT.notes : m[1] }; }
      m = new RegExp('data-f="' + k + '"[^>]*? value="([^"]*)"').exec(h); return m ? { type: 'x', value: w.EDIT[k] != null ? w.EDIT[k] : m[1] } : null; } }; return o; },
    _gcSheet: () => Promise.resolve({ ok: 1 }) });
  vm.runInContext(L.find(x => x.startsWith('var APPT_KINDS')), w);
  for (const n of ['tmin', 't12', 't24', 'kindIc', 'dayOf', 'subsAll', 'crewAll', 'opt', 'jobOpts', 'val', 'segv', 'workDays', 'addDays', 'dow', 'err', 'apptCheck', 'apptKnown', 'apptSame', 'apptRec', 'inspRow', 'inspFollow', 'leadAppt', 'formSheet', 'saveForm', 'openItem', 'cancelItem', 'baseList', 'applyTo', 'lostIn', 'mirror', 'keepSched', 'saveSched']) { const c = cut(L, n); if (c) vm.runInContext(c, w); }
  w.EDIT = {}; return w;
}
const edit = async (w, id, ch, tap) => { w.EDIT = ch; w.TAP = tap || ''; const o = w.openItem(id); if (!o) return null; await w.saveForm(o, {}); return w._crm.schedule.find(x => x.id === id); };
const row = (id, o) => Object.assign({ id, pid: 'P1', date: '2026-12-28', time: '8:00 AM', assignee: 'Test PM', address: '9 Site Rd', scope: 'company', source: 'desk', by: 'Office' }, o);
if (!only || only === 'edit') {
  const R = [row('S1', { type: 'inspection', title: 'Rough-in electrical — county' }), row('S2', { type: 'site visit', apptKind: 'site visit', title: '🏠 Site visit — Made Up', leadId: 'LFLD_1', time: '09:00' }), row('S3', { type: 'meeting', title: 'Preconstruction meeting with owner' }),
    row('S4', { type: 'appointment', apptKind: 'Walkthrough', title: 'Walkthrough — Made Up' }), row('S5', { type: 'meeting', title: 'Office meeting', pid: '' }), row('S6', { type: 'milestone', title: 'Slab done' })];
  for (const x of R) {
    const w = world([Object.assign({}, x)]), r = await edit(w, x.id, { time: '13:00' });
    const diff = Object.keys(Object.assign({}, x, r)).filter(k => !['time', 'updatedAt', 'updatedBy', 'notes', 'endTime', 'vendor', 'subId', 'po', 'companyId', 'leadId'].includes(k) && String(x[k] || '') !== String(r[k] || ''));
    ok(x.title + ': only the time changed', r.time === '1:00 PM' && !diff.length && String(r.leadId || '') === String(x.leadId || ''), [r.time, diff.map(k => [k, x[k], r[k]]), w.toasts]);
  }
  const w = world([Object.assign({}, R[2])]), r = await edit(w, 'S3', {}, 'Walkthrough'); ok('a kind the person tapped is used', r.apptKind === 'Walkthrough' && /^Walkthrough — /.test(r.title), r);
}
if (!only || only === 'insp') {
  const I = () => [{ id: '1', pid: 'P1', label: 'Electrical inspection', date: '2026-12-28', from: '08:00', to: '12:00', status: 'scheduled' }];
  const R = () => row('SCH_INS_1', { type: 'inspection', title: 'Test job — Electrical inspection', insId: '1', time: '08:00', endTime: '12:00' });
  let ins = I(), w = world([R()], [], ins), r = await edit(w, 'SCH_INS_1', { date: '2026-12-31', time: '13:00', etime: '15:00' });
  ok('an inspection moved on the phone moves in the inspections list', ins[0].date === '2026-12-31' && ins[0].from === '13:00', [ins, w.inspCalls, w.toasts]);
  const tick = script('function insTick(){').split('\n'); let rows = w._crm.schedule;
  const t = { s: w.s, arr: w.arr, nowIso: () => '2026-12-26T12:10:00Z', schedRows: () => rows, setRows: fn => { rows = fn(rows); }, A: { proj: () => ({ id: 'P1', name: 'Test job', pm: 'Test PM' }) }, insLoad: () => ({ P1: ins }) }; t.window = t; vm.createContext(t); vm.runInContext(cut(tick, 'insTick'), t); t.insTick();
  ok('… and the CRM\'s own schedule check leaves it there', rows[0].date === '2026-12-31' && rows[0].title === 'Test job — Electrical inspection', rows);
  ins = I(); w = world([R()], [], ins); await edit(w, 'SCH_INS_1', { notes: 'Gate code' }); ok('a note alone does not re-book it', !w.inspCalls.length && w._crm.schedule[0].notes === 'Gate code', w.inspCalls);
  ins = I(); w = world([R()], [], ins); w.EDIT = {}; w.cancelItem(w.openItem('SCH_INS_1')); await new Promise(z => setTimeout(z, 20)); ok('cancelled on the phone: archived in the inspections list', ins[0].archived === true && !w._crm.schedule.length, [w.inspCalls, w._crm.schedule]);
}
if (!only || only === 'lead') {
  const lead = () => ({ id: 'LFLD_1', client: 'Made Up', apptDate: '2026-12-29', apptTime: '09:00', apptKind: 'estimate', apptSetAt: '2026-12-26T12:00:00Z', apptBy: 'Test PM', apptSchedId: 'SCHpm1' });
  const R = () => row('SCHpm1', { leadId: 'LFLD_1', pid: '', type: 'appointment', apptKind: 'Estimate', title: 'Estimate — Made Up', date: '2026-12-29', time: '9:00 AM', createdBy: 'Test PM', createdAt: '2026-12-26T12:00:00Z' });
  const A = script('window.__GC_PATCH_APPTSCHED__) return');
  let w = world([R()], [lead()]); vm.runInContext(A, w); ok('booked: the job shows the appointment', w._gcApptSched.list('P1').length === 1);
  await edit(w, 'SCHpm1', { date: '2026-12-30', time: '10:30' }); let l = w._crm.leads[0]; ok('moved: the lead has the new day and time', l.apptDate === '2026-12-30' && l.apptTime === '10:30', l);
  w.EDIT = {}; w.cancelItem(w.openItem('SCHpm1')); await new Promise(z => setTimeout(z, 20)); l = w._crm.leads[0];
  ok('cancelled: the job does not show it as going ahead', w._gcApptSched.list('P1').filter(x => !x.cancelled).length === 0, w._gcApptSched.list('P1'));
  ok('… the lead is not booked any more and says it was cancelled', !l.apptDate && !l.apptSetAt && !l.apptSchedId && (l.activity || []).some(x => /cancel/i.test(x.text)), l);
}
console.log('APPTKEEP: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
