// Questions from the plan reader. The owner's rule: don't guess on anything in the plans. Whatever the reader is
// unsure of, or the plans don't say, or the sheets disagree on, becomes a QUESTION: what was found, where (sheet +
// a cropped picture of the spot), the reader's suggestion (labelled as a suggestion), and answer choices or a field.
//  • "❓ Questions (N)" in PlanBuilder lists them while the set is read and after it is built.
//  • Everything a question touches is marked "unverified" (2D, 3D and the estimate) until it is answered.
//  • The job's estimator and PM (the job's own assignees, by role, never named here) get a CRM notice and the office
//    gets a To-Do, through the CRM's own notification path (window._gcNotify and the office to-do list), so the
//    per-employee notification settings plug in.
//  • Answers are kept on the plan (who / when) and in this browser by the set's fingerprint, so reading the same set
//    again re-uses them; an answer changes the model (and so the estimate) right away.
// Build-standard defaults are still used where the plans say nothing, labelled "standard (not on plans)" and listed.

import { readCrmIDB } from './crm.js';
import { parseScaleText } from './planscale.js';
import { parseFtIn, fmtFtIn } from './geom.js';
import { restack } from './model.js';

const KEY = 'pb_plan_answers_v1';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const openQuestions = P => (P.planQuestions || []).filter(q => q.answer == null);

// ---------- answers remembered per plan set
export function savedAnswers(fp) { try { const all = JSON.parse(localStorage.getItem(KEY) || '{}'); return Object.fromEntries(Object.entries(all[fp] || {}).map(([k, v]) => [k, v.value])); } catch (e) { return {}; } }
function remember(fp, q) {
  if (!fp) return;
  try { const all = JSON.parse(localStorage.getItem(KEY) || '{}'); all[fp] = all[fp] || {}; all[fp][q.id] = { value: q.answer, by: q.by, at: q.at }; localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage full or blocked */ }
}

// ---------- applying an answer to the model
const products = app => { const f = id => app.catalog.find(p => p.id === id); return { door: f('dr-int-6p'), window: f('wn-sh-3050'), cased: f('op-cased') || f('dr-int-6p'), extDoor: f('dr-ext-steel') }; };
export function answerQuestion(app, q, value) {
  const P = app.project;
  q.answer = value; q.by = (app.who && app.who()) || 'this computer'; q.at = new Date().toISOString();
  remember(P.planLayers && P.planLayers.fingerprint, q);
  const touched = [];
  P.levels.forEach(L => {
    const has = o => (o.unverified || []).includes(q.id);
    L.rooms.filter(has).forEach(r => { touched.push(r); if (q.kind === 'roomName' && value) r.name = String(value); if (q.kind === 'conflict' && isFinite(+value)) r.height = +value; });
    L.openings.filter(has).forEach(o => {
      touched.push(o);
      if (q.kind === 'opening') {
        const pr = products(app), w = L.walls.find(x => x.id === o.wallId);
        if (value === 'window' && pr.window) { o.productId = pr.window.id; o.type = 'window'; o.sill = pr.window.sill || 3; o.height = pr.window.h || 5; }
        else if ((value === 'door' || value === 'slider') && pr.door) { const p = w && w.exterior ? pr.extDoor : pr.door; o.productId = p.id; o.type = 'door'; if (value === 'slider') o.note = 'Pocket / sliding / bifold (from the plan questions)'; }
        else if (value === 'cased' && pr.cased) { o.productId = pr.cased.id; o.type = 'door'; }
      }
    });
    L.walls.filter(has).forEach(w => { touched.push(w); if (q.kind === 'wall' && value === 'delete') { L.walls = L.walls.filter(x => x !== w); L.openings = L.openings.filter(o => o.wallId !== w.id); } });
    // level-wide answers
    if (q.kind === 'height' && L.planQ && L.planQ.height === q.id) { const v = typeof value === 'number' ? value : parseFtIn(value); if (v > 0) { L.height = Math.round(v * 12) / 12; L.heightSrc = 'answer'; } }
    if (q.kind === 'scale' && L.planSrc && L.planSrc.sheet === q.sheet) {
      const s = parseScaleText(String(value))[0];
      if (s && L.planSrc.ftPerPt) { const k = s.ftPerPt / L.planSrc.ftPerPt; if (Math.abs(k - 1) > 1e-6) scaleLevel(L, k); L.planSrc.ftPerPt = s.ftPerPt; }
    }
  });
  if (q.kind === 'height') restack(P);
  // clear the mark everywhere
  P.levels.forEach(L => [L.rooms, L.openings, L.walls].forEach(list => list.forEach(o => { if (o.unverified) { o.unverified = o.unverified.filter(id => id !== q.id); if (!o.unverified.length) delete o.unverified; } })));
  app.commit && app.commit('Plan question answered: ' + q.text.slice(0, 60));
  refreshNotice(app);
  return touched.length;
}
function scaleLevel(L, k) {
  const S = p => ({ x: Math.round(p.x * k * 1000) / 1000, y: Math.round(p.y * k * 1000) / 1000 });
  L.walls.forEach(w => { w.a = S(w.a); w.b = S(w.b); });
  L.rooms.forEach(r => { r.points = r.points.map(S); });
  L.openings.forEach(o => { o.width = Math.round(o.width * k * 12) / 12; });
  L.items.forEach(it => { const p = S(it); it.x = p.x; it.y = p.y; });
}

// ---------- the CRM: notice to the job's estimator + PM, To-Do for the office
function crmWindow() {
  for (const w of [window.parent, window.opener, window]) { try { if (w && typeof w._gcNotify === 'function') return w; } catch (e) { /* another site */ } }
  return null;
}
export async function notifyQuestions(app, list) {
  const P = app.project, open = (list || openQuestions(P));
  if (!open.length) return { sent: false };
  const W = crmWindow();
  // the job's own people, by their role on the job (never a fixed name)
  let to = [];
  try {
    if (P.crmJob && P.crmJob.pid) {
      const v = await readCrmIDB(['projects', 'leads']);
      const arr = x => Array.isArray(x) ? x : (typeof x === 'string' ? (() => { try { return JSON.parse(x); } catch (e) { return []; } })() : []);
      const job = arr(v.projects).concat(arr(v.leads)).find(j => j && String(j.id) === String(P.crmJob.pid));
      if (job) to = [job.estimator, job.pm || job.projectManager].filter(Boolean);
    }
  } catch (e) { /* no CRM data here */ }
  if (P.crmJob && P.crmJob.estimator) to.push(P.crmJob.estimator);
  if (P.crmJob && P.crmJob.pm) to.push(P.crmJob.pm);
  to = [...new Set(to)];
  const title = `❓ ${open.length} question${open.length > 1 ? 's' : ''} on the plans: ${P.name}`;
  const body = open.slice(0, 3).map(q => (q.sheet ? q.sheet + ': ' : '') + q.text).join(' · ').slice(0, 230);
  let notified = null;
  try { if (W && to.length) notified = await W._gcNotify(to, { kind: 'approval', link: '#todo', title, body }); } catch (e) { /* CRM notice failed: the To-Do is still there */ }
  // the office To-Do (one per plan, kept up to date)
  try {
    const KEYT = 'gc_office_tasks', ot = JSON.parse(localStorage.getItem(KEYT) || '[]');
    const id = 'PBQ_' + P.id, now = new Date().toISOString();
    const task = { id, kind: 'pb_questions', label: title, note: open.slice(0, 8).map(q => '• ' + (q.sheet ? q.sheet + ': ' : '') + q.text).join('\n') + (open.length > 8 ? `\n… and ${open.length - 8} more in PlanBuilder (❓ Questions)` : ''), addedBy: 'PlanBuilder', pid: (P.crmJob && P.crmJob.pid) || '', assignees: to, roles: ['estimator', 'pm'], done: false, at: now, updatedAt: now };
    const i = ot.findIndex(t => t && t.id === id);
    if (i >= 0) ot[i] = { ...ot[i], ...task, at: ot[i].at || now }; else ot.push(task);
    localStorage.setItem(KEYT, JSON.stringify(ot));
    const w2 = W || window; if (w2._gcOfficeTasksPush) w2._gcOfficeTasksPush();
  } catch (e) { /* storage blocked */ }
  P.planLayers = P.planLayers || {}; P.planLayers.notified = { at: new Date().toISOString(), count: open.length, to: to.length };
  return { sent: true, to: to.length, notified };
}
// all answered: close the office To-Do
function refreshNotice(app) {
  const P = app.project; if (openQuestions(P).length) return;
  try { const ot = JSON.parse(localStorage.getItem('gc_office_tasks') || '[]'), t = ot.find(x => x && x.id === 'PBQ_' + P.id); if (t && !t.done) { t.done = true; t.doneAt = new Date().toISOString(); t.doneBy = 'PlanBuilder: every plan question answered'; localStorage.setItem('gc_office_tasks', JSON.stringify(ot)); } } catch (e) { /* ignore */ }
}

// ---------- the panel
export function questionCard(q, onAnswer) {
  const el = document.createElement('div'); el.className = 'pq-card' + (q.answer != null ? ' done' : ''); el.dataset.q = q.id;
  const choices = (q.choices || []).map(c => `<button class="btn small${q.answer != null && String(q.answer) === String(c.value) ? ' primary' : ''}" data-v="${esc(JSON.stringify(c.value))}">${esc(c.label)}</button>`).join('');
  const input = q.input ? `<span class="pq-in"><input placeholder="${q.input === 'length' ? `e.g. 9'-0"` : q.input === 'scale' ? `e.g. 1/4" = 1'-0"` : 'Type the answer'}" value="${esc(q.answer != null && !(q.choices || []).some(c => String(c.value) === String(q.answer)) ? (q.input === 'length' && isFinite(+q.answer) ? fmtFtIn(+q.answer) : q.answer) : '')}"><button class="btn small" data-in="1">Save</button></span>` : '';
  el.innerHTML = `${q.crop ? `<img class="pq-crop" src="${q.crop}" alt="Where on ${esc(q.sheet)}">` : ''}<div class="pq-body"><div class="pq-where">${esc(q.sheet || '')}${q.kind ? ` · ${esc(KIND_LABEL[q.kind] || q.kind)}` : ''}</div><div class="pq-text">${esc(q.text)}</div>`
    + (q.suggestion ? `<div class="pq-sug"><b>Suggestion</b> (not from the plans): ${esc(q.suggestion.label)} ${q.answer == null ? `<button class="btn small" data-sug="1">Use the suggestion</button>` : ''}</div>` : '')
    + `<div class="pq-ch">${choices}${input}</div>` + (q.answer != null ? `<div class="pq-ans">✓ Answered${q.by ? ' by ' + esc(q.by) : ''}${q.at ? ' · ' + esc(new Date(q.at).toLocaleString()) : ''}</div>` : '') + '</div>';
  el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => onAnswer(q, JSON.parse(b.dataset.v)));
  const sb = el.querySelector('[data-sug]'); if (sb) sb.onclick = () => onAnswer(q, q.suggestion.value);
  const ib = el.querySelector('[data-in]'); if (ib) ib.onclick = () => { const v = el.querySelector('.pq-in input').value.trim(); if (!v) return; onAnswer(q, q.input === 'length' ? parseFtIn(v) : v); };
  return el;
}
export const KIND_LABEL = { scale: 'Scale', level: 'Which floor', twoPlans: 'Two plans for one floor', align: 'Lining up sheets', height: 'Wall / ceiling height', roomName: 'Room name', opening: 'Opening', wall: 'Wall', conflict: 'Sheets disagree', schedule: 'Schedule vs. plan', spec: 'No manufacturer / product', sheet: 'Sheet discipline' };

export const QCSS = `
.pq-card{display:flex;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px;margin:8px 0;background:rgba(255,61,242,.06)}
.pq-card.done{background:rgba(61,220,151,.06);opacity:.85}
.pq-crop{width:150px;height:104px;object-fit:cover;border-radius:6px;background:#fff;flex:none;border:1px solid var(--line)}
.pq-body{flex:1;min-width:0}.pq-where{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.pq-text{margin:3px 0 6px}.pq-sug{font-size:12px;color:var(--muted);margin-bottom:6px}.pq-sug b{color:#ff9bf6}
.pq-ch{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.pq-in{display:inline-flex;gap:4px;flex-wrap:wrap;max-width:100%}.pq-in input{width:120px;min-width:0}
.pq-ans{font-size:12px;color:var(--ok);margin-top:6px}
.unv-tag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:8px;font-size:11px;background:#ff3df2;color:#fff}
`;
