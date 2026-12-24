// PBEASY (owner 12/15: "Plan builder … easier to use, more setup questions, less guessing" · "pop out 3D designs from basic
// plans" · "send a model walking through an area" · the remodel from a phone photo of a printed plan).
//   1. START PAGE — a few big plain choices like the CRM's 📐 Create estimate: Upload plans · Photo of a plan · Start from a
//      job · Draw by hand · Open recent · Pop out 3D; everything else behind one "More tools".
//   2. SETUP QUESTIONS before a takeoff / estimate / the 3D (pbsetup.js): pre-filled only from the plans / job / drawing and
//      marked so; anything still unknown is a "Needs info" line, never a guess; saved on the plan (project.setup).
//   3. ONE-LINE QUESTIONS in the estimate where the takeoff is unsure.
//   4. 📷 PHOTO → plan: crop the paper, straighten, turn upright (the words; or ask), read the room sizes for the scale
//      (confirm one), trace the walls, tap a wall to drop it → the EXISTING plan of a remodel.
//   5. REMODEL: remove / add walls, change or split rooms, move doors; existing vs new (demo dashed red); the list of changes
//      (lengths measured from the drawing only, labor "Sub needed", no prices) + remodel questions.
//   6. 🧊 POP OUT 3D from the plan + the answers (wall height, roof asked, never assumed) · 🚶 walk from a room · 🎥 record a
//      walk-through along a tapped path (MediaRecorder, in this browser) · 📤 send it — a person's tap only, staff by role,
//      through the CRM's own customer-portal post path (window._gcPBEST.postWalk); no prices, quantities or takeoff in it.
// No alert / confirm / prompt; no timers that call the cloud; roles, never names.

import { fromTemplate, addWall, addOpening, addRoom, swingDoorsIntoRooms, autoRoof, uid, newProject } from './model.js';
import { fmtFtIn, parseFtIn, wallLength, polyArea, centroid, bbox, projectOnSeg } from './geom.js';
import * as store from './store.js';
import * as SU from './pbsetup.js';
import * as PH from './pbphoto.js';
import { detectWallsInImage, planFromImage, applyImport } from './planimport.js';
import { bridge } from './ebsync.js';
import { keepMaterials, joinMaterials } from './standards.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEND_ROLES = /^(admin|office|estimator|pm|apm|owner)$/;
const OCR_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const PBE_CSS = `
.pbe-ov{position:fixed;inset:0;z-index:2000;background:rgba(17,24,39,.45);display:flex;justify-content:center;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}
.pbe-ov *{box-sizing:border-box}
.pbe-in{background:#fff;width:100%;max-width:620px;height:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px calc(28px + env(safe-area-inset-bottom,0px))}
.pbe-ov.wide .pbe-in{max-width:880px}
.pbe-hd{position:sticky;top:0;z-index:3;background:#fff;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #e5e7eb}
.pbe-hd h3{margin:0;font-size:19px;flex:1;min-width:0}.pbe-hd .sub{display:block;font-size:13px;color:#4b5563;font-weight:500;overflow-wrap:anywhere}
.pbe-x{flex:0 0 48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}
.pbe-sec{padding:14px 0;border-bottom:1px solid #f1f5f9}.pbe-h{font-weight:800;font-size:15px;margin:0 0 8px}
.pbe-big{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.pbe-c{display:flex;align-items:center;gap:12px;min-height:72px;text-align:left;border:1px solid #d1d5db;border-radius:14px;background:#fff;padding:12px 14px;cursor:pointer;font:inherit;color:#111827;width:100%}
.pbe-c:hover{border-color:#b45309;background:#fffbeb}.pbe-c .i{font-size:26px;flex:0 0 34px;text-align:center}.pbe-c b{display:block;font-size:16px}.pbe-c small{display:block;color:#4b5563;font-size:13px;margin-top:2px}
.pbe-c.pri{border-color:#b45309;background:#fffbeb}.pbe-c:disabled{opacity:.5;cursor:default}
.pbe-chips{display:flex;flex-wrap:wrap;gap:8px}
.pbe-chip{min-height:44px;border:1px solid #d1d5db;border-radius:22px;background:#fff;padding:8px 14px;font:600 14px Inter,Arial,sans-serif;color:#111827;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left}
.pbe-chip[aria-pressed="true"]{border-color:#b45309;background:#fffbeb;color:#78350f}
.pbe-ov input,.pbe-ov select,.pbe-ov textarea{width:100%;max-width:100%;min-height:48px;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}
.pbe-ov input[type=checkbox]{width:22px;min-height:22px;height:22px;flex:0 0 22px}
.pbe-ov input:focus,.pbe-ov select:focus,.pbe-ov textarea:focus{outline:2px solid #b45309;outline-offset:1px}
.pbe-q{padding:10px 0;border-top:1px solid #f3f4f6}.pbe-q:first-of-type{border-top:0}
.pbe-ql{display:flex;gap:8px;align-items:flex-start;justify-content:space-between;font-weight:700;font-size:14.5px;margin-bottom:6px}
.pbe-src{flex:0 0 auto;font-size:11.5px;font-weight:700;border-radius:10px;padding:2px 8px;white-space:nowrap}
.pbe-src.plans,.pbe-src.photo{background:#ecfdf5;color:#065f46}.pbe-src.job,.pbe-src.drawing{background:#eff6ff;color:#1e40af}.pbe-src.you{background:#fffbeb;color:#92400e}.pbe-src.need{background:#fef2f2;color:#991b1b}
.pbe-help{font-size:12.5px;color:#6b7280;margin:4px 0 0}
.pbe-need{background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:10px 12px;font-size:14px;color:#7f1d1d}
.pbe-need ul{margin:6px 0 0;padding-left:18px}.pbe-need li{margin:2px 0}
.pbe-acts{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 0 6px}.pbe-acts .wide{grid-column:1 / -1}
.pbe-b{min-height:52px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 16px Inter,Arial,sans-serif;cursor:pointer;padding:8px 10px}
.pbe-b.pri{background:#b45309;border-color:#b45309;color:#fff}.pbe-b.go{background:#15803d;border-color:#15803d;color:#fff}.pbe-b:disabled{opacity:.55;cursor:default}
.pbe-lnk{min-height:44px;border:0;background:none;color:#92400e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline;padding:6px 0;cursor:pointer;text-align:left}
.pbe-note{font-size:12.5px;color:#6b7280;line-height:1.45;margin:8px 0 0}
.pbe-st{font-size:14px;font-weight:600;padding:10px 12px;border-radius:12px;margin:8px 0 0;overflow-wrap:anywhere;background:#f9fafb;border:1px solid #e5e7eb}
.pbe-st.ok{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}.pbe-st.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}
.pbe-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.pbe-recent{display:flex;flex-direction:column;gap:6px}.pbe-recent button{min-height:48px;text-align:left;border:1px solid #e5e7eb;border-radius:12px;background:#fff;padding:8px 12px;font:600 14px Inter,Arial,sans-serif;cursor:pointer;color:#111827}
.pbe-recent small{display:block;font-weight:500;color:#6b7280}
.pbe-cv{width:100%;height:auto;border-radius:12px;border:1px solid #e5e7eb;background:#f9fafb;touch-action:manipulation;display:block}
.pbe-ask{margin:0 0 12px;border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:8px 12px;color:#78350f;font:14px Inter,Arial,sans-serif}
.pbe-ask .l{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 0;border-top:1px solid #fde68a}.pbe-ask .l:first-of-type{border-top:0}
.pbe-ask .t{flex:1 1 220px;font-weight:600}.pbe-ask input,.pbe-ask select{min-height:40px;border:1px solid #d1d5db;border-radius:10px;padding:6px 10px;font:15px Inter,Arial,sans-serif;width:130px}
.pbe-ask button{min-height:40px;border:1px solid #b45309;border-radius:10px;background:#b45309;color:#fff;font:700 14px Inter,Arial,sans-serif;padding:6px 12px;cursor:pointer}
.pbe-ask button.o{background:#fff;color:#92400e}
.pbe-bar{position:absolute;left:8px;right:8px;bottom:8px;z-index:30;display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:rgba(255,255,255,.96);color:#111827;border:1px solid #e5e7eb;border-radius:14px;padding:8px;font:14px Inter,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);max-height:46%;overflow:auto}
.pbe-bar button{min-height:44px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 14px Inter,Arial,sans-serif;padding:6px 12px;cursor:pointer}
.pbe-bar button.pri{background:#b45309;border-color:#b45309;color:#fff}.pbe-bar .msg{flex:1 1 100%;font-weight:600;font-size:13.5px}
.pbe-bar .as{display:inline-flex;gap:4px;align-items:center;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:4px 8px;font-size:13px;color:#78350f}
.pbe-bar .as button{min-height:32px;padding:2px 8px;font-size:12.5px}
#btn-pbe-start{font-weight:700}
.pbe-ch li{margin:4px 0}.pbe-ch .lab{color:#6b7280;font-size:12.5px}
@media (max-width:600px){.pbe-big{grid-template-columns:1fr}.pbe-row{grid-template-columns:1fr}.pbe-bar{max-height:55%}}
`;

export function installEasy(app) {
  if (!document.getElementById('pbe-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'pbe-css', textContent: PBE_CSS }));
  const E = app.easy = { jobs: null, ocr: null };
  const P = () => app.project;
  const who = () => (app.who && app.who()) || '';
  const hasPlan = () => !!(P() && P().levels.some(L => L.walls.length || L.rooms.length));

  // ---------------------------------------------------------------- the sheet (Create-estimate style)
  function sheet(id, title, sub, wide) {
    close(id);
    const o = document.createElement('div'); o.className = 'pbe-ov' + (wide ? ' wide' : ''); o.id = id; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title);
    o.innerHTML = `<div class="pbe-in"><div class="pbe-hd"><h3>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h3><button type="button" class="pbe-x" data-x aria-label="Close">✕</button></div><div class="pbe-body"></div></div>`;
    o.querySelector('[data-x]').onclick = () => close(id);
    o.addEventListener('keydown', e => { if (e.key === 'Escape') close(id); });
    document.body.append(o);
    return { ov: o, body: o.querySelector('.pbe-body') };
  }
  function close(id) { const o = document.getElementById(id); if (o) o.remove(); }
  E.close = close;

  // ---------------------------------------------------------------- 1. START PAGE
  function openStart() {
    const { body } = sheet('pbe-start', '📐 PlanBuilder', 'What do you want to do?', true);
    const cur = hasPlan() ? P() : null, sample = cur && !store.listProjects().some(x => x.id === cur.id);
    body.innerHTML = `
      ${cur ? `<div class="pbe-sec"><button type="button" class="pbe-c pri" data-go="keep"><span class="i">↩</span><span><b>${sample ? 'Look at the sample plan' : 'Keep working on'} “${esc(cur.name)}”</b><small>${esc(summary(cur))}</small></span></button></div>` : ''}
      <div class="pbe-sec"><div class="pbe-big">
        <button type="button" class="pbe-c" data-go="upload"><span class="i">📄</span><span><b>Upload plans</b><small>PDF plan set, CAD (DXF) or IFC</small></span></button>
        <button type="button" class="pbe-c" data-go="photo"><span class="i">📷</span><span><b>Photo of a plan</b><small>A phone picture of a printed plan</small></span></button>
        <button type="button" class="pbe-c" data-go="job"><span class="i">🏗</span><span><b>Start from a job</b><small>Pick a CRM job or lead</small></span></button>
        <button type="button" class="pbe-c" data-go="draw"><span class="i">✏️</span><span><b>Draw by hand</b><small>A blank plan — walls, rooms, doors</small></span></button>
        <button type="button" class="pbe-c" data-go="recent"><span class="i">🕘</span><span><b>Open recent</b><small>Plans in this browser</small></span></button>
        <button type="button" class="pbe-c" data-go="pop3d" ${cur ? '' : 'disabled'}><span class="i">🧊</span><span><b>Pop out 3D</b><small>${cur ? 'See this plan in 3D and walk it' : 'Open or draw a plan first'}</small></span></button>
      </div></div>
      <div class="pbe-sec"><button type="button" class="pbe-c" data-go="design"><span class="i">🏠</span><span><b>Design a room</b><small>Kitchen, bathroom, attic or any room, in 3D, with a page for the customer</small></span></button></div>
      <div class="pbe-sec" data-more-wrap><button type="button" class="pbe-lnk" data-go="more" aria-expanded="false">⋯ More tools</button><div data-more hidden></div></div>
      <div class="pbe-sec" data-recent hidden></div>
      <div class="pbe-sec" data-jobs hidden></div>
      <p class="pbe-note">Everything stays inside GrayCo. Prices come only from the CRM’s Rate Book, products, price log and supplier quotes; labor shows “Sub needed” until it is set. PlanBuilder asks when the plans don’t say.</p>`;
    body.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, b); });
  }
  function summary(p) { const L = p.levels; const sf = L.reduce((a, l) => a + l.rooms.filter(r => !r.outdoor).reduce((b, r) => b + polyArea(r.points), 0), 0); return `${L.length} level${L.length > 1 ? 's' : ''} · ${L.reduce((a, l) => a + l.walls.length, 0)} walls · ${Math.round(sf).toLocaleString()} SF${p.crmJob && p.crmJob.name ? ' · ' + p.crmJob.name : ''}`; }
  async function go(what, btn) {
    const body = $('#pbe-start .pbe-body');
    if (what === 'keep') { close('pbe-start'); return; }
    if (what === 'upload') { close('pbe-start'); app.showImport(); return; }
    if (what === 'photo') { close('pbe-start'); openPhoto(); return; }
    if (what === 'draw') { close('pbe-start'); const p = fromTemplate('blank', app.catalog); p.name = 'New plan'; if (app.carryTie) app.carryTie(p); app.open(p, true); openSetup({ title: 'A few questions first', then: () => { app.setTool('wall'); app.toast('Draw the walls: click each corner. Type a length + Enter for exact walls.', 7000); } }); return; }
    if (what === 'pop3d') { close('pbe-start'); popOut3D(); return; }
    if (what === 'design') { close('pbe-start'); if (app.rooms && app.rooms.openStart) app.rooms.openStart(); return; }   // patch ROOMDESIGN: kitchen, bath, attic, any room
    if (what === 'more') {
      const m = body.querySelector('[data-more]'); m.hidden = !m.hidden; btn.setAttribute('aria-expanded', String(!m.hidden));
      if (!m.hidden && !m.innerHTML) {
        const tools = [['templates', '📁 Templates & all projects'], ['file', '📂 Open a job from computer'], ['setup', '❓ Setup questions'], ['remodel', '🔨 Remodel mode (mark changes)'], ['eb', '📋 Estimate Builder'], ['trades', '📤 Send to Estimate Builder — all trades'], ['catalog', '📦 Catalog & prices'], ['standards', '📐 Build standards'], ['studio', '🏢 Studio (systems & budget)']];
        m.innerHTML = `<div class="pbe-chips">${tools.map(([k, l]) => `<button type="button" class="pbe-chip" data-tool="${k}">${l}</button>`).join('')}</div>`;
        m.onclick = e => { const t = e.target.closest('[data-tool]'); if (!t) return; close('pbe-start'); moreTool(t.dataset.tool); };
      }
      return;
    }
    if (what === 'recent') {
      const box = body.querySelector('[data-recent]'); box.hidden = false;
      const list = store.listProjects().slice(0, 8);
      box.innerHTML = `<div class="pbe-h">Open recent</div>` + (list.length ? `<div class="pbe-recent">${list.map(x => `<button type="button" data-open="${esc(x.id)}">${esc(x.name)}<small>${esc([x.client, x.address].filter(Boolean).join(' · ') || 'Updated ' + new Date(x.updated).toLocaleDateString())}</small></button>`).join('')}</div>` : '<p class="pbe-note">No plans in this browser yet.</p>') + '<button type="button" class="pbe-lnk" data-go="more">More: templates, a job file from your computer…</button>';
      box.onclick = e => { const b = e.target.closest('[data-open]'); if (!b) return; const p = store.loadProject(b.dataset.open); if (p) { app.open(p); close('pbe-start'); } };
      box.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (what === 'job') {
      const box = body.querySelector('[data-jobs]'); box.hidden = false;
      box.innerHTML = `<div class="pbe-h">Start from a job</div><input type="search" data-jq placeholder="Search jobs and leads" aria-label="Search jobs and leads"><div class="pbe-recent" data-jl style="margin-top:8px"><p class="pbe-note">Loading the CRM’s jobs…</p></div>`;
      let jobs = []; try { jobs = E.jobs || (E.jobs = await (app.ebJobs ? app.ebJobs() : [])); } catch (e) { jobs = []; }
      const paint = () => { const q = (box.querySelector('[data-jq]').value || '').toLowerCase(); const l = jobs.filter(j => !q || (j.name + ' ' + j.client + ' ' + j.address).toLowerCase().includes(q)).slice(0, 30); box.querySelector('[data-jl]').innerHTML = l.length ? l.map(j => `<button type="button" data-job="${esc(j.id)}">${esc(j.name)} <small>${esc([j.kind === 'lead' ? 'Lead' : 'Job', j.client, j.address].filter(Boolean).join(' · '))}</small></button>`).join('') : '<p class="pbe-note">No CRM jobs here. Open PlanBuilder from the CRM (📐 on the job) to see them.</p>'; };
      paint(); box.querySelector('[data-jq]').oninput = paint;
      box.querySelector('[data-jl]').onclick = e => { const b = e.target.closest('[data-job]'); if (!b) return; const j = jobs.find(x => x.id === b.dataset.job); if (j) startFromJob(j); };
      box.scrollIntoView({ block: 'nearest' });
    }
  }
  function moreTool(k) {
    if (k === 'templates') app.showProjects();
    else if (k === 'file') app.openFromComputer && app.openFromComputer();
    else if (k === 'setup') openSetup({});
    else if (k === 'remodel') remodelOn(true);
    else if (k === 'eb') { const b = document.getElementById('btn-pbm-eb'); if (b) b.click(); else app.toast('The Estimate Builder opens when PlanBuilder runs from the CRM.'); }
    else if (k === 'trades') { if (app.trades) app.trades.open(); }   // patch PBTRADES
    else if (k === 'catalog') app.showCatalog();
    else if (k === 'standards') app.showStandards();
    else if (k === 'studio') app.setView('studio');
  }
  function startFromJob(j) {
    close('pbe-start');
    const ids = app.jobIds ? app.jobIds(j.id) : [j.id], mine = store.listProjects().map(x => store.loadProject(x.id)).find(p => p && p.crmJob && ids.includes(p.crmJob.pid));   // patch ATTICPLAN: a plan drawn on the lead is the job's plan
    if (mine) { app.open(mine); if (app.toJob) app.toJob(j.id); app.toast(`Opened the plan for ${j.name}.`); return; }
    const p = newProject(j.name || 'Plan', 'newhome'); p.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; p.client = j.client || ''; p.address = j.address || '';
    E.job = j; app.open(p, true);
    openSetup({ title: 'Setup questions — ' + (j.name || 'the job'), then: () => openStart() });
  }
  E.openStart = openStart;

  // ---------------------------------------------------------------- 2. SETUP QUESTIONS
  const jobOf = () => { const J = P() && P().crmJob; if (!J) return null; const j = (E.jobs || []).find(x => x.id === J.pid) || (E.job && E.job.id === J.pid ? E.job : null); return j || { name: J.name }; };
  function badge(a) { if (!a) return '<span class="pbe-src need">Needs info</span>'; return `<span class="pbe-src ${esc(a.src)}">${esc(SU.SRC_LABEL[a.src] || a.src)}</span>`; }
  function control(q, a) {
    const v = a ? a.value : null, k = esc(q.key);
    if (q.kind === 'choice' || q.kind === 'sheetkind') return `<div class="pbe-chips" role="radiogroup" aria-label="${esc(q.label)}">${q.opts.map(([id, l]) => `<button type="button" class="pbe-chip" role="radio" data-q="${k}" data-v="${esc(id)}" aria-pressed="${v === id}" aria-checked="${v === id}">${esc(l)}</button>`).join('')}</div>`;
    if (q.kind === 'multi' || q.kind === 'scope') { const arr = Array.isArray(v) ? v : []; const whole = q.kind === 'scope' ? `<button type="button" class="pbe-chip" data-q="${k}" data-m="whole" aria-pressed="${arr.includes('whole')}">Whole building — every trade</button>` : ''; return `<div class="pbe-chips">${whole}${q.opts.map(([id, l]) => `<button type="button" class="pbe-chip" data-q="${k}" data-m="${esc(id)}" aria-pressed="${arr.includes(id)}">${esc(l)}</button>`).join('')}</div>`; }
    if (q.kind === 'scale') {
      const set = /^set:/.test(v || '') ? v.slice(4).split('/') : null;
      return `${q.read ? `<div class="pbe-help" style="margin:0 0 6px">Scale read on the sheet: <b>${esc(q.read)}</b></div>` : '<div class="pbe-help" style="margin:0 0 6px">No scale read on this sheet.</div>'}<div class="pbe-chips">${q.read ? `<button type="button" class="pbe-chip" data-q="${k}" data-v="ok" aria-pressed="${v === 'ok'}">✓ That scale is right</button>` : ''}<button type="button" class="pbe-chip" data-q="${k}" data-v="measure" aria-pressed="${v === 'measure' || !!set}">📏 Set it by measuring</button><button type="button" class="pbe-chip" data-q="${k}" data-v="nts" aria-pressed="${v === 'nts'}">Not to scale</button></div>
        <div class="pbe-row" data-meas="${k}" ${v === 'measure' || set ? '' : 'hidden'} style="margin-top:8px"><label>A dimension you know (ft)<input data-mk="${k}" inputmode="decimal" placeholder="12'6&quot;" value="${set ? esc(set[0]) : ''}"></label><label>It measures on the paper (inches)<input data-mm="${k}" inputmode="decimal" placeholder="3.125" value="${set ? esc(set[1]) : ''}"></label></div>`;
    }
    if (q.kind === 'split') return `<button type="button" class="pbe-chip" data-split="1" aria-pressed="${!!v}">${v ? '✓ Line set — move it' : '✂ Set the split line'}</button>`;
    const ph = q.kind === 'ftin' ? "8' or 9'6\"" : q.ph || '';
    return `<input data-q="${k}" data-in="1" ${q.kind === 'number' ? 'inputmode="decimal"' : ''} placeholder="${esc(ph)}" value="${v == null || v === 'unknown' ? '' : esc(v)}" aria-label="${esc(q.label)}">`;
  }
  function openSetup(o = {}) {
    const p = P(); if (!p) return;
    p.setup = p.setup || { v: 1, answers: {}, changes: [] };
    const only = o.only ? new Set(o.only) : null;
    const { body, ov } = sheet('pbe-setup', o.title || '❓ Setup questions', 'So PlanBuilder asks instead of guessing — answers are saved with this plan');
    const paint = () => {
      const job = jobOf(), a = SU.answersFor(p, job);
      const qs = SU.questionsFor(p).filter(q => (!q.when || q.when(a)) && (!only || only.has(q.key) || [...only].some(x => q.key.startsWith(x))));
      const need = SU.needsInfo(p, job).filter(n => qs.some(q => q.key === n.key));
      const groups = [...new Set(qs.map(q => q.group))];
      body.innerHTML = `<div class="pbe-sec">${need.length ? `<div class="pbe-need" data-needs><b>Needs info (${need.length})</b> — PlanBuilder won’t guess these:<ul>${need.map(n => `<li>${esc(n.label)} <span class="lab">— ${esc(n.why)}</span></li>`).join('')}</ul></div>` : '<div class="pbe-st ok" data-needs>✓ Everything is answered.</div>'}</div>` +
        groups.map(g => `<div class="pbe-sec"><div class="pbe-h">${esc(g)}</div>${qs.filter(q => q.group === g).map(q => `<div class="pbe-q" data-qrow="${esc(q.key)}"><div class="pbe-ql"><span>${esc(q.label)}</span>${badge(a[q.key])}</div>${control(q, a[q.key])}${q.help ? `<div class="pbe-help">${esc(q.help)}</div>` : ''}</div>`).join('')}</div>`).join('') +
        `<div class="pbe-acts"><button type="button" class="pbe-b pri wide" data-save>${esc(o.saveLabel || '💾 Save answers')}</button><button type="button" class="pbe-b wide" data-later>Answer later</button></div>
         <p class="pbe-note">“from plans” = read from the plan set · “from the job” = the CRM job or lead · “from the drawing” = measured from what is drawn · “you entered” = typed here. Nothing is filled in from a default.</p>`;
    };
    const save1 = (k, v) => { SU.setAnswer(p, k, v, who()); paint(); };
    body.addEventListener('click', e => {
      const sp = e.target.closest('[data-split]'); if (sp) { close('pbe-setup'); splitRoomSheet(); return; }
      const c = e.target.closest('[data-q][data-v]');
      if (c) { const k = c.dataset.q, v = c.dataset.v; if (v === 'measure') { body.querySelector(`[data-meas="${CSS.escape(k)}"]`).hidden = false; SU.setAnswer(p, k, 'measure', who()); paint(); const m = body.querySelector(`[data-meas="${CSS.escape(k)}"]`); if (m) m.hidden = false; return; } save1(k, v); return; }
      const m = e.target.closest('[data-q][data-m]');
      if (m) { const k = m.dataset.q, id = m.dataset.m, cur = (p.setup.answers[k] && Array.isArray(p.setup.answers[k].value)) ? p.setup.answers[k].value.slice() : []; const i = cur.indexOf(id); if (i >= 0) cur.splice(i, 1); else { if (id === 'whole') cur.length = 0; else { const w = cur.indexOf('whole'); if (w >= 0) cur.splice(w, 1); } cur.push(id); } save1(k, cur); return; }
      if (e.target.closest('[data-save]')) { SU.keepPrefill(p, jobOf()); p.setup.done = true; p.setup.at = new Date().toISOString(); const did = SU.applySetup(p, jobOf()); app.commit('Setup answers saved' + (did.length ? ' — ' + did.join(', ') : '')); close('pbe-setup'); if (o.then) o.then(); return; }
      if (e.target.closest('[data-later]')) { SU.keepPrefill(p, jobOf()); app.commit('Setup answers kept'); close('pbe-setup'); if (o.later) o.later(); else if (o.then && !o.must) o.then(); }
    });
    body.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.in) { const k = t.dataset.q, q = SU.questionsFor(p).find(x => x.key === k), raw = t.value.trim(); if (!raw) { delete p.setup.answers[k]; paint(); return; }
        if (q && q.kind === 'ftin' && !(parseFtIn(raw) > 0)) { t.setCustomValidity('Type a length like 8\' or 9\'6"'); t.reportValidity && t.reportValidity(); return; }
        save1(k, q && q.kind === 'number' ? +raw.replace(/[^\d.]/g, '') : q && q.kind === 'ftin' ? fmtFtIn(parseFtIn(raw)) : raw); return; }
      if (t.dataset.mk || t.dataset.mm) { const k = t.dataset.mk || t.dataset.mm, kv = body.querySelector(`[data-mk="${CSS.escape(k)}"]`).value, mv = body.querySelector(`[data-mm="${CSS.escape(k)}"]`).value; const ft = parseFtIn(kv), inch = parseFloat(mv); if (ft > 0 && inch > 0) save1(k, `set:${fmtFtIn(ft)}/${inch}`); }
    });
    paint();
    return ov;
  }
  E.openSetup = openSetup;

  // before the estimate: the setup questions once (not on a plan already answered, not inside a sub / customer view)
  const setView0 = app.setView.bind(app);
  app.setView = async function (v) {
    const r = await setView0(v);
    if (v === 'estimate' && !app.customer && hasPlan() && !(P().setup && (P().setup.done || P().setup.asked)) && !E.noAuto) {
      P().setup = P().setup || { v: 1, answers: {}, changes: [] }; P().setup.asked = new Date().toISOString();
      openSetup({ title: 'Before the estimate: a few questions', then: () => app.renderEstimate && app.renderEstimate() });
    }
    return r;
  };

  // ---------------------------------------------------------------- 3. ONE-LINE QUESTIONS in the estimate
  const render0 = app.renderEstimate.bind(app);
  app.renderEstimate = function (...x) {
    const r = render0(...x);
    try { inlineAsk(); } catch (e) { console.warn(e); }
    return r;
  };
  function inlineAsk() {
    const pane = document.getElementById('est-pane'); if (!pane || app.customer || !P()) return;
    const old = document.getElementById('pbe-ask'); if (old) old.remove();
    const qs = SU.inlineQuestions(P(), jobOf()), need = SU.needsInfo(P(), jobOf());
    if (!qs.length && !need.length) return;
    const box = document.createElement('div'); box.id = 'pbe-ask'; box.className = 'pbe-ask';
    box.innerHTML = qs.map(q => `<div class="l" data-iq="${esc(q.key)}"><span class="t">❓ ${esc(q.text)}</span>${q.kind === 'ftin' ? `<input data-iv placeholder="8' 0&quot;" aria-label="${esc(q.text)}"><button type="button" data-iset>Set</button>` : q.kind === 'choice' ? `<select data-iv aria-label="${esc(q.text)}"><option value="">Pick…</option>${q.opts.map(([id, l]) => `<option value="${esc(id)}">${esc(l)}</option>`).join('')}</select><button type="button" data-iset>Set</button>` : '<button type="button" class="o" data-iplan>Answer</button>'}<button type="button" class="o" data-iunk>Don’t know</button></div>`).join('') +
      `<div class="l"><span class="t">Needs info: ${need.length} — PlanBuilder won’t guess them.</span><button type="button" class="o" data-isetup>All setup questions</button></div>`;
    pane.prepend(box);
    box.onclick = e => {
      const row = e.target.closest('[data-iq]');
      if (e.target.closest('[data-isetup]')) { openSetup({ then: () => app.refresh(true) }); return; }
      if (!row) return; const k = row.dataset.iq;
      if (e.target.closest('[data-iplan]')) { if (app.showPlanQuestions) app.showPlanQuestions(); return; }
      if (e.target.closest('[data-iunk]')) { SU.setAnswer(P(), k, 'unknown', who()); app.commit('Marked: not known yet (Needs info)'); return; }
      if (e.target.closest('[data-iset]')) {
        const v = row.querySelector('[data-iv]').value.trim(); if (!v) return;
        if (/^wallHeight_/.test(k)) { const ft = parseFtIn(v); if (!(ft > 3)) { app.toast('Type a wall height like 8\' or 9\'6".'); return; } SU.setAnswer(P(), k, fmtFtIn(ft), who()); SU.applySetup(P(), jobOf()); }
        else SU.setAnswer(P(), k, v, who());
        app.commit('Answered: ' + row.querySelector('.t').textContent.replace(/^❓\s*/, ''));
      }
    };
  }

  // ---------------------------------------------------------------- 6. POP OUT 3D (+ walk, record, send)
  const NEED3D = p => { const a = SU.answersFor(p, jobOf()); const miss = []; p.levels.forEach(L => { if (L.walls.length && !(a['wallHeight_' + L.id] && parseFtIn(String(a['wallHeight_' + L.id].value)) > 3)) miss.push('wallHeight_' + L.id); }); if (!a.roof) miss.push('roof'); else if (!/none|flat/.test(a.roof.value) && !(a.roofPitch && +a.roofPitch.value > 0)) miss.push('roofPitch'); return miss; };
  async function popOut3D() {
    const p = P(); if (!hasPlan()) { app.toast('Draw or open a plan first — then 🧊 Pop out 3D.'); openStart(); return; }
    const miss = NEED3D(p);
    if (miss.length) { openSetup({ title: '🧊 For the 3D: what the plans don’t say', only: miss.map(k => k.replace(/_.*$/, '_')).concat(miss), saveLabel: '🧊 Pop out 3D', must: true, then: () => { if (NEED3D(P()).length) { app.toast('The 3D needs the wall height and the roof — PlanBuilder won’t guess them.'); return; } build3D(); } }); return; }
    build3D();
  }
  async function build3D() {
    const p = P(), a = SU.answersFor(p, jobOf());
    SU.applySetup(p, jobOf());
    const rf = a.roof && a.roof.value;
    if (rf && rf !== 'none' && !p.roofs.length) { const L = p.levels[p.levels.length - 1]; const r = autoRoof(p, L, { style: rf === 'flat' ? 'flat' : rf, pitch: rf === 'flat' ? 0 : +((a.roofPitch || {}).value) || 0, overhang: 1, phase: SU.hasExisting(p) ? 'existing' : undefined }); if (r) r.fromSetup = true; }
    if (rf === 'none') p.roofs = p.roofs.filter(r => !r.fromSetup);
    app.commit('Pop out 3D');
    await app.setView('3d');
    const v = app.view3d; if (!v) return; stopWalk();
    v.opts.showRoof = rf !== 'none'; const vr = document.getElementById('v-roof'); if (vr) vr.checked = v.opts.showRoof;
    v.rebuild(); v.fit();
    bar3D();
  }
  E.popOut3D = popOut3D;
  function bar3D(msg) {
    const pane = document.getElementById('view-pane'); if (!pane) return;
    let b = document.getElementById('pbe-3dbar'); if (!b) { b = document.createElement('div'); b.id = 'pbe-3dbar'; b.className = 'pbe-bar'; pane.append(b); }
    const p = P(), a = SU.answersFor(p, jobOf());
    const mine = []; p.levels.forEach(L => { const x = a['wallHeight_' + L.id]; if (x && x.src === 'you') mine.push(['wallHeight_' + L.id, `Wall height ${x.value}${p.levels.length > 1 ? ' (' + L.name + ')' : ''}`]); });
    if (a.roof && a.roof.src === 'you') mine.push(['roof', a.roof.value === 'none' ? 'No roof' : `Roof: ${a.roof.value}${a.roofPitch && a.roof.value !== 'flat' ? ' ' + a.roofPitch.value + '/12' : ''}`]);
    b.innerHTML = `${msg ? `<div class="msg">${esc(msg)}</div>` : ''}<span style="font-weight:800">🧊 3D</span>${mine.map(([k, t]) => `<span class="as" data-as="${esc(k)}">assumed: ${esc(t)} — <button type="button" data-chg="${esc(k)}">change</button></span>`).join('')}
      <button type="button" data-w="walk">🚶 Walk through</button><button type="button" data-w="rec">🎥 Record a walk-through</button><button type="button" data-w="plan">← 2D plan</button><button type="button" data-w="x" aria-label="Hide this bar">✕</button>`;
    b.onclick = e => {
      const c = e.target.closest('[data-chg]'); if (c) { openSetup({ only: [c.dataset.chg, c.dataset.chg === 'roof' ? 'roofPitch' : c.dataset.chg], saveLabel: '🧊 Update the 3D', then: build3D }); return; }
      const w = e.target.closest('[data-w]'); if (!w) return;
      if (w.dataset.w === 'x') { b.remove(); return; }
      if (w.dataset.w === 'plan') { stopWalk(); b.remove(); app.setView('plan'); return; }
      if (w.dataset.w === 'walk') walkSheet();
      if (w.dataset.w === 'rec') pathSheet();
    };
  }
  function stopWalk() { const v = app.view3d; if (v && v.walk) { v.toggleWalk(false); } const b = document.getElementById('v-walk'); if (b) b.classList.remove('on'); }
  function walkSheet() {
    const L = app.level, rooms = L.rooms.filter(r => !r.outdoor && r.phase !== 'demo');
    const { body } = sheet('pbe-walk', '🚶 Walk through', 'Pick the room to start in');
    body.innerHTML = `<div class="pbe-sec"><div class="pbe-chips">${rooms.map(r => `<button type="button" class="pbe-chip" data-room="${esc(r.id)}">${esc(r.name)}</button>`).join('') || '<p class="pbe-note">No rooms on this level yet.</p>'}</div>
      <p class="pbe-note">Phone: tap the floor to walk there, ▲ ▼ ⟲ ⟳ to move, drag to look. Computer: W A S D or the arrows, drag to look.</p></div>`;
    body.onclick = e => { const b = e.target.closest('[data-room]'); if (!b) return; close('pbe-walk'); startWalk(b.dataset.room); };
  }
  async function startWalk(roomId) {
    if (app.view !== '3d') await app.setView('3d');
    const v = app.view3d; if (!v) return; stopWalk();
    v.toggleWalk(true, { roomId }); const b = document.getElementById('v-walk'); if (b) b.classList.add('on');
    app.status('Walking: tap the floor to walk there (phone), W A S D or arrows (computer), drag to look.');
  }
  E.startWalk = startWalk;

  // the path: tap points on a small top view of the level
  function pathSheet() {
    const L = app.level, pts = [];
    const { body } = sheet('pbe-path', '🎥 Record a walk-through', 'Tap the path through the area, then Record');
    body.innerHTML = `<div class="pbe-sec"><canvas class="pbe-cv" data-pc width="900" height="640" aria-label="Top view: tap to add points to the path"></canvas>
      <div class="pbe-st" data-ps>Tap 2 or more points on the plan (start in the room you want to show).</div>
      <div class="pbe-acts"><button type="button" class="pbe-b go" data-rec disabled>⏺ Record</button><button type="button" class="pbe-b" data-clr>Clear path</button></div>
      <p class="pbe-note">The video is made in this browser from the 3D view (eye height ${esc(fmtFtIn(Math.min(5.4, (L.height || 9) - 1)))}). It shows no prices, quantities or takeoff. Nothing is sent unless you press 📤 Send.</p></div>`;
    const cv = body.querySelector('[data-pc]'), view = topView(cv, L);
    const draw = () => { view.draw(); const x = cv.getContext('2d'); x.strokeStyle = '#b45309'; x.lineWidth = 4; x.fillStyle = '#b45309'; x.beginPath(); pts.forEach((p, i) => { const s = view.toPx(p); i ? x.lineTo(s.x, s.y) : x.moveTo(s.x, s.y); }); x.stroke(); pts.forEach((p, i) => { const s = view.toPx(p); x.beginPath(); x.arc(s.x, s.y, i ? 7 : 10, 0, 7); x.fill(); }); body.querySelector('[data-rec]').disabled = pts.length < 2; body.querySelector('[data-ps]').textContent = pts.length < 2 ? 'Tap 2 or more points on the plan.' : `${pts.length} points · about ${Math.round(pathLen(pts))} ft · ${Math.ceil(pathLen(pts) / 3.5)} s of video`; };
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); pts.push(view.toFt({ x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height })); draw(); });
    body.querySelector('[data-clr]').onclick = () => { pts.length = 0; draw(); };
    body.querySelector('[data-rec]').onclick = () => { close('pbe-path'); record(pts.slice()); };
    draw();
    E._path = pts;
  }
  const pathLen = pts => pts.reduce((a, p, i) => i ? a + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0, 0);
  function topView(cv, L) {
    const all = L.walls.flatMap(w => [w.a, w.b]).concat(L.rooms.flatMap(r => r.points)); const b = all.length ? bbox(all) : { x: 0, y: 0, w: 20, h: 20 };
    const pad = 30, s = Math.min((cv.width - pad * 2) / Math.max(1, b.w), (cv.height - pad * 2) / Math.max(1, b.h)), ox = pad + ((cv.width - pad * 2) - b.w * s) / 2, oy = pad + ((cv.height - pad * 2) - b.h * s) / 2;
    const toPx = p => ({ x: ox + (p.x - b.x) * s, y: oy + (p.y - b.y) * s }), toFt = q => ({ x: b.x + (q.x - ox) / s, y: b.y + (q.y - oy) / s });
    const draw = () => { const x = cv.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);
      L.rooms.filter(r => r.phase !== 'demo').forEach(r => { x.fillStyle = r.phase === 'new' ? '#fff7ed' : '#f3f4f6'; x.beginPath(); r.points.forEach((p, i) => { const q = toPx(p); i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y); }); x.closePath(); x.fill(); const c = toPx(centroid(r.points)); x.fillStyle = '#374151'; x.font = '600 18px Inter,Arial'; x.textAlign = 'center'; x.fillText(r.name, c.x, c.y); });
      L.walls.forEach(w => { const a = toPx(w.a), c = toPx(w.b); x.setLineDash(w.phase === 'demo' ? [10, 8] : []); x.strokeStyle = w.phase === 'demo' ? '#dc2626' : w.phase === 'new' ? '#b45309' : '#111827'; x.lineWidth = Math.max(3, (w.thickness || 0.4) * s); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(c.x, c.y); x.stroke(); }); x.setLineDash([]); };
    return { toPx, toFt, draw, s };
  }
  function pickMime() { const l = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']; try { return l.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || ''; } catch (e) { return ''; } }
  async function record(path) {
    if (app.view !== '3d') await app.setView('3d');
    const v = app.view3d; if (!v) return;
    stopWalk();
    const cvs = v.renderer.domElement;
    if (!window.MediaRecorder || !cvs.captureStream) { app.toast('This browser can’t record video. Use Chrome, Edge or Safari 14.1+.', 8000); return; }
    const mime = pickMime(), stream = cvs.captureStream(30), chunks = [];
    let rec; try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4e6 } : undefined); } catch (e) { app.toast('Recording could not start: ' + (e.message || e)); return; }
    E.recording = { state: 'recording', path };
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = res; });
    rec.start(250);
    bar3D('⏺ Recording the walk-through…');
    await new Promise(res => v.toggleWalk(true, { path, onPathDone: res }));
    await new Promise(r => setTimeout(r, 400));
    rec.stop(); await done; stream.getTracks().forEach(t => t.stop()); stopWalk();
    const type = (mime || 'video/webm').split(';')[0], blob = new Blob(chunks, { type });
    E.recording = { state: 'done', blob, type, size: blob.size, path };
    bar3D();
    resultSheet(blob, type);
  }
  E.record = record;
  function resultSheet(blob, type) {
    const url = URL.createObjectURL(blob), ext = /mp4/.test(type) ? 'mp4' : 'webm', name = `${(P().name || 'plan').replace(/[^\w -]+/g, '').trim() || 'plan'} walk-through.${ext}`;
    const { body } = sheet('pbe-vid', '🎥 Walk-through ready', `${Math.round(blob.size / 1024)} KB · ${ext.toUpperCase()}`);
    body.innerHTML = `<div class="pbe-sec"><video src="${url}" controls playsinline style="width:100%;border-radius:12px;background:#000"></video>
      <div class="pbe-acts"><a class="pbe-b" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="${url}" download="${esc(name)}" data-dl>⬇ Download</a><button type="button" class="pbe-b go" data-send>📤 Send walk-through</button></div>
      <p class="pbe-note">Only the 3D walk-through — no prices, quantities or takeoff.</p></div>`;
    body.querySelector('[data-send]').onclick = () => sendSheet(blob, type, name);
  }

  // 📤 SEND — staff only (by role), a person's tap, through the CRM's own customer-portal post path
  function sendApi() { const B = bridge(); return B && typeof B.postWalk === 'function' ? B : null; }
  function myRole() { try { const B = bridge(); if (B && typeof B.walkRole === 'function') return String(B.walkRole() || ''); if (B && B.me) return String((B.me() || {}).role || ''); } catch (e) { /* ignore */ } return ''; }
  E.canSend = () => !!sendApi() && SEND_ROLES.test(myRole()) && !app.customer;
  function sendSheet(blob, type, name) {
    const p = P(), J = p.crmJob, api = sendApi(), role = myRole(), ok = !!api && SEND_ROLES.test(role) && !app.customer;
    const { body } = sheet('pbe-send', '📤 Send walk-through', J && J.name ? 'To the customer portal of ' + J.name : 'Pick the job first');
    const why = !api ? 'Sending works when PlanBuilder is opened from the CRM (📐 on the job). You can ⬇ Download the video meanwhile.' : !SEND_ROLES.test(role) ? 'Only office staff, estimators, PMs and admins can send to a customer (by role).' : !(J && J.pid) || J.kind === 'lead' ? 'Tie this plan to a CRM job first (the customer portal belongs to the job).' : '';
    body.innerHTML = `<div class="pbe-sec">
      <label for="pbe-send-text" style="display:block;font-weight:700;margin:0 0 6px">Message with the video</label>
      <textarea id="pbe-send-text" rows="3">A walk-through of the new design.</textarea>
      <label style="display:flex;gap:10px;align-items:center;margin:12px 0 0;font-weight:600"><input type="checkbox" data-portal checked> Post it on the customer’s portal (they see it when they open their portal)</label>
      <div class="pbe-st ${why ? 'warn' : ''}" data-sst>${esc(why || 'The post goes through the same path as the PM’s 📣 Post to customer. Nothing goes out until you press Post.')}</div>
      <div class="pbe-acts"><button type="button" class="pbe-b go wide" data-post ${ok && !why ? '' : 'disabled'}>📤 Post to the portal</button></div>
      <p class="pbe-note">Never includes prices, quantities or the takeoff — only the video and your message.</p></div>`;
    body.querySelector('[data-post]').onclick = async () => {
      const st = body.querySelector('[data-sst]'), btn = body.querySelector('[data-post]');
      if (!body.querySelector('[data-portal]').checked) { st.textContent = 'Tick “Post it on the customer’s portal” to send.'; return; }
      btn.disabled = true; btn.textContent = 'Posting…';
      try {
        const poster = await posterOf();
        const r = await api.postWalk(J.pid, { text: body.querySelector('#pbe-send-text').value.trim().slice(0, 1000), video: blob, type, name, poster, planId: p.id, by: 'planbuilder' });
        if (!r || r.ok === false) throw new Error((r && r.error) || 'not posted');
        p.walkSends = (p.walkSends || []).concat([{ at: new Date().toISOString(), postId: r.id || '', by: who() }]); app.commit('Walk-through posted to the customer portal');
        st.className = 'pbe-st ok'; st.textContent = '✓ Posted — the customer sees it on their portal.'; btn.textContent = '✓ Posted';
      } catch (e) { st.className = 'pbe-st warn'; st.textContent = 'Not posted: ' + (e.message || e); btn.disabled = false; btn.textContent = '📤 Post to the portal'; }
    };
  }
  async function posterOf() { try { const v = app.view3d; v.render(); const c = v.renderer.domElement, t = document.createElement('canvas'), s = Math.min(1, 1280 / c.width); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return await new Promise(res => t.toBlob(res, 'image/jpeg', 0.85)); } catch (e) { return null; } }

  // ---------------------------------------------------------------- 4. PHOTO OF A PLAN
  function loadOCR() {
    if (window.__pbeOCR) return Promise.resolve(window.__pbeOCR);   // a reader handed in (tests)
    if (E.ocr) return E.ocr;
    E.ocr = new Promise((res, rej) => { if (window.Tesseract) return res(window.Tesseract); const s = document.createElement('script'); s.src = OCR_URL; s.async = true; s.onload = () => res(window.Tesseract); s.onerror = () => { E.ocr = null; rej(new Error('the text reader could not be loaded')); }; document.head.append(s); })
      .then(T => ({ recognize: async canvas => { const r = await T.recognize(canvas, 'eng'); const out = []; (r.data.lines || []).forEach((L, li) => (L.words || []).forEach(w => out.push({ text: w.text, conf: w.confidence, x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0, line: li }))); if (!out.length) (r.data.words || []).forEach(w => out.push({ text: w.text, conf: w.confidence, x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 })); return out; } }));
    return E.ocr;
  }
  function turned(src, deg) { const c = document.createElement('canvas'), r = ((deg % 360) + 360) % 360, sw = r % 180 ? src.height : src.width, sh = r % 180 ? src.width : src.height; c.width = sw; c.height = sh; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, sw, sh); x.translate(sw / 2, sh / 2); x.rotate(r * Math.PI / 180); x.drawImage(src, -src.width / 2, -src.height / 2); return c; }
  function rotatedFine(src, deg) { if (!deg) return src; const a = deg * Math.PI / 180, W = src.width, H = src.height, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); x.rotate(-a); x.drawImage(src, -W / 2, -H / 2); return c; }
  function grayOf(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114) | 0; return g; }
  /** picture → paper cropped and straightened (no turn yet). */
  function prepare(img) {
    const s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    const cropTo = (src, b, f) => { const m = Math.round(Math.min(b.w, b.h) * f), o = document.createElement('canvas'); o.width = Math.max(1, b.w - 2 * m); o.height = Math.max(1, b.h - 2 * m); o.getContext('2d', { willReadFrequently: true }).drawImage(src, b.x + m, b.y + m, o.width, o.height, 0, 0, o.width, o.height); return o; };
    const b = PH.paperBox(x.getImageData(0, 0, c.width, c.height)), cr = cropTo(c, b, 0.005);
    // the tilt from the middle of the paper only (the table shows in the corners of a tilted sheet), then crop again upright
    const inner = cropTo(cr, { x: 0, y: 0, w: cr.width, h: cr.height }, 0.08), ang = PH.skewAngle(grayOf(inner), inner.width, inner.height);
    const rot = rotatedFine(cr, ang), b2 = ang ? PH.paperBox(rot.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, rot.width, rot.height)) : { x: 0, y: 0, w: rot.width, h: rot.height };
    const st = ang ? cropTo(rot, b2, 0.012) : rot, g0 = grayOf(st), grid = PH.gridPitch(g0, st.width, st.height);
    // pencil / shadows: even out the light and stretch the contrast (a printed plan just gets cleaner)
    const fl = PH.flatten(g0, st.width, st.height), out = document.createElement('canvas'); out.width = st.width; out.height = st.height;
    const ox = out.getContext('2d', { willReadFrequently: true }), id = ox.createImageData(st.width, st.height);
    for (let i = 0, j = 0; i < fl.length; i++, j += 4) { const v = grid && fl[i] > 140 ? 255 : fl[i]; id.data[j] = id.data[j + 1] = id.data[j + 2] = v; id.data[j + 3] = 255; }   // grid paper: the faint squares go
    ox.putImageData(id, 0, 0);
    return { canvas: st, flat: out, skew: ang, crop: b, grid };
  }
  E.prepare = prepare;
  function openPhoto() {
    const S = E.photo = { turn: 0, words: null, labels: [], k: null, removed: new Set(), stage: 'pick' };
    const { body } = sheet('pbe-photo', '📷 Photo of a plan', 'Take or choose a picture of the printed plan', true);
    body.innerHTML = `<div class="pbe-sec"><label class="pbe-b pri" style="display:flex;align-items:center;justify-content:center;cursor:pointer">📷 Take or choose a photo<input type="file" accept="image/*" capture="environment" data-file hidden></label>
      <p class="pbe-note">Lay the plan flat, fill the picture with it. PlanBuilder crops the paper, straightens it, reads the room sizes for the scale (you confirm one) and traces the walls. The picture stays in this plan, inside GrayCo.</p></div><div data-work></div>`;
    body.querySelector('[data-file]').onchange = async e => { const f = e.target.files && e.target.files[0]; if (f) await photoFile(f); };
  }
  E.openPhoto = openPhoto;
  async function photoFile(f) {
    const url = URL.createObjectURL(f), img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened.')); i.src = url; });
    return photoImage(img, f.name);
  }
  async function photoImage(img, name) {
    const S = E.photo; S.name = name || 'Photo of a plan';
    const pr = prepare(img); S.base = pr.canvas; S.flat = pr.flat; S.skew = pr.skew; S.grid = pr.grid; S.turn = 0;
    paintPhoto('Reading the words to find which way is up…');
    try {
      const ocr = await Promise.race([loadOCR(), new Promise((_, rej) => setTimeout(() => rej(new Error('the text reader is slow to load')), 20000))]);
      const tries = [0, 180, 90, 270], res = [];
      for (const t of tries) { const c = turned(S.base, t); const words = await ocr.recognize(c); res.push({ t, words, score: PH.uprightScore(words) }); if (res.length === 2 && Math.max(...res.map(r => r.score)) > 55) break; }
      res.sort((a, b) => b.score - a.score);
      if (!(res[0].score > 0)) throw new Error('no writing it could read — a sketch or handwriting');
      S.turn = res[0].t; S.words = res[0].words; S.labels = PH.readDims(S.words); S.ocrNote = `${S.turn ? `Turned ${S.turn}°` : 'Kept as it is'} — the writing reads best that way up. Read ${S.labels.length} room size${S.labels.length === 1 ? '' : 's'}${S.labels.length ? ': ' + S.labels.map(l => l.name + ' ' + fmtFtIn(l.a) + ' × ' + fmtFtIn(l.b)).join(', ') : ''}. Check it with the turn buttons.`;
    } catch (e) { S.words = null; S.labels = []; S.ocrNote = `The writing could not be read here (${e.message || e}). Turn the picture upright with the buttons, then type one room size.`; }
    trace();
  }
  E.photoImage = photoImage;
  function cur() { const S = E.photo; return turned(S.base, S.turn); }
  function trace() {
    const S = E.photo; S.canvas = cur(); const c = S.flat ? turned(S.flat, S.turn) : S.canvas;   // walls from the cleaned-up copy, words and the picture from the plain one
    const img = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
    S.det = detectWallsInImage(img, {});
    if (S.det.segs.length < 4) {   // a sketch drawn with single pencil lines: walls as thin as the pencil
      const g = grayOf(c), runs = new Map(); for (let y = 0; y < c.height; y += 3) { let s0 = -1; for (let x = 0; x <= c.width; x++) { const on = x < c.width && g[y * c.width + x] < 128; if (on && s0 < 0) s0 = x; if (!on && s0 >= 0) { const n = x - s0; if (n < 16) runs.set(n, (runs.get(n) || 0) + 1); s0 = -1; } } }
      let pen = 3, most = 0; runs.forEach((v, n) => { if (n >= 2 && v > most) { most = v; pen = n; } });
      const d2 = detectWallsInImage(img, { minThick: Math.max(2, pen - 1) }); if (d2.segs.length > S.det.segs.length) { S.det = d2; S.sketch = true; }
    }
    // a first trace at a rough size from the wall thickness (walls ≈ 5" thick) so the gaps close and rooms are found — only to
    // find the rooms; the real scale comes from a room size on the plan (confirmed), never from this
    const th = S.det.segs.map(s => s.t).sort((a, b) => a - b), tpx = th.length ? th[Math.floor(th.length / 2)] : 8;
    S.kg = 0.42 / Math.max(2, tpx);
    S.px = planFromImage(S.det, S.kg, { labels: S.labels.map(l => ({ x: l.x, y: l.y, text: l.name })) });
    S.pxRooms = S.px.rooms.map(r => ({ ...r, points: r.points.map(q => ({ x: q.x / S.kg, y: q.y / S.kg })) }));
    const sc = PH.scaleFromRooms(S.pxRooms, S.labels) || PH.scaleFromBoxes(S.labels, S.det.segs);
    S.auto = sc; if (sc && !S.kTyped) S.k = sc.k;
    S.removed = new Set();
    paintPhoto();
  }
  function paintPhoto(status) {
    const S = E.photo, w = $('#pbe-photo [data-work]'); if (!w) return;
    if (status && !S.det) { w.innerHTML = `<div class="pbe-st">${esc(status)}</div>`; return; }
    const ex = S.auto && S.auto.each[0];
    const plan = S.k ? planFromImage(S.det, S.k, { labels: S.labels.map(l => ({ x: l.x, y: l.y, text: l.name })) }) : null; S.plan = plan;
    if (plan) boxRooms(plan);
    w.innerHTML = `<div class="pbe-sec"><div class="pbe-h">1. Which way is up?</div><div class="pbe-chips"><button type="button" class="pbe-chip" data-turn="-90">⟲ Turn left</button><button type="button" class="pbe-chip" data-turn="90">⟳ Turn right</button><button type="button" class="pbe-chip" data-turn="180">↕ Upside down</button></div>
      <div class="pbe-st" data-ocr>${esc(S.ocrNote || '')}${S.skew ? ` Straightened ${S.skew}°.` : ''}</div></div>
      <div class="pbe-sec"><div class="pbe-h">2. Scale</div>${ex && !S.kTyped ? `<div class="pbe-st ok" data-scale-auto>From the labels: <b>${esc(ex.name)} ${esc(ex.text.replace(ex.name, '').trim() || '')}</b> — traced as ${esc(fmtFtIn(Math.min(ex.w, ex.h) * S.k))} × ${esc(fmtFtIn(Math.max(ex.w, ex.h) * S.k))}. ${S.auto.each.length > 1 ? `${S.auto.each.length} rooms agree.` : ''} Is that right?</div><div class="pbe-chips" style="margin-top:8px"><button type="button" class="pbe-chip" data-sc="yes" aria-pressed="${!!S.kOk}">✓ Yes</button><button type="button" class="pbe-chip" data-sc="no">No — I’ll set it</button></div>` : ''}
      ${S.grid ? `<div class="pbe-q" data-gridq><div class="pbe-ql"><span>Grid paper — each square is how big?</span><span class="pbe-src need">${S.gridFt ? 'you entered' : 'Needs info'}</span></div><div class="pbe-row"><input data-gridft placeholder="1'" aria-label="Each grid square (feet)" value="${esc(S.gridFt || '')}"><button type="button" class="pbe-b" data-gridset>Use the grid</button></div></div>` : ''}
      <div data-typed ${ex && !S.kTyped && !S.typeOpen ? 'hidden' : ''}><p class="pbe-help" style="margin:0 0 6px">Type one room size you can read on the plan, then tap that room on the picture.</p><div class="pbe-row"><input data-dim placeholder="10'6&quot; x 12'8&quot;" aria-label="A room size from the plan" value="${esc(S.dimText || '')}"><button type="button" class="pbe-b" data-tap>👆 Tap that room</button></div>
      ${S.kTyped ? `<div class="pbe-st ok" data-scale-typed>Scale set from ${esc(S.scaleFrom || S.dimText)} — ${S.plan ? Math.round(S.plan.rooms.reduce((a, r) => a + r.area, 0)) : 0} SF traced.</div>` : ''}</div></div>
      <div class="pbe-sec"><div class="pbe-h">3. Check the walls</div><p class="pbe-help" style="margin:0 0 6px">Orange = a wall it traced. Tap a wrong one to drop it (tap again to keep it).</p><canvas class="pbe-cv" data-pcv width="${S.canvas.width}" height="${S.canvas.height}" aria-label="The plan picture with the traced walls"></canvas>
      <div class="pbe-st" data-found>${plan ? `${plan.walls.length - S.removed.size} walls · ${plan.openings.filter(o => o.type === 'door').length} doors · ${plan.openings.filter(o => o.type === 'window').length} windows · ${plan.rooms.length} rooms` : `${S.px.walls.length} walls traced — set the scale to size them`}</div></div>
      <div class="pbe-acts"><button type="button" class="pbe-b pri wide" data-use ${plan ? '' : 'disabled'}>🔨 Use it as the existing plan (remodel)</button><button type="button" class="pbe-b wide" data-use-new ${plan ? '' : 'disabled'}>Use it as a new plan</button>${app.trades && !app.customer ? `<button type="button" class="pbe-b go wide price-only" data-use-trades ${plan ? '' : 'disabled'}>📤 Use it as a new plan → all trades to the Estimate Builder</button>` : ''}</div>`;
    drawPhoto();
    w.onclick = e => {
      const t = e.target.closest('[data-turn]'); if (t) { S.turn = (S.turn + +t.dataset.turn + 360) % 360; S.kOk = false; trace(); return; }
      const sc = e.target.closest('[data-sc]'); if (sc) { if (sc.dataset.sc === 'yes') { S.kOk = true; paintPhoto(); } else { S.typeOpen = true; S.kOk = false; paintPhoto(); } return; }
      if (e.target.closest('[data-tap]')) { const d = PH.parseDimPair(w.querySelector('[data-dim]').value); if (!d) { app.toast('Type a size like 10\'6" x 12\'8".'); return; } S.dimText = w.querySelector('[data-dim]').value.trim(); S.tapDim = d; S.tapping = true; app.toast('Now tap that room on the picture.'); return; }
      if (e.target.closest('[data-gridset]')) { const ft = parseFtIn(w.querySelector('[data-gridft]').value); if (!(ft > 0)) { app.toast('Type the size of one square, like 1\' or 6".'); return; } S.gridFt = fmtFtIn(ft); S.k = ft / S.grid; S.kTyped = true; S.kOk = true; S.scaleFrom = 'grid squares of ' + S.gridFt; paintPhoto(); return; }
      if (e.target.closest('[data-use]')) { usePhoto(true); return; }
      if (e.target.closest('[data-use-trades]')) { usePhoto(false); close('pbe-setup'); if (app.trades) app.trades.open(); return; }   // patch PBTRADES: a pencil sketch → every trade
      if (e.target.closest('[data-use-new]')) { usePhoto(false); }
    };
    const cv = w.querySelector('[data-pcv]');
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); photoTap({ x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }); });
  }
  // a labelled room the room finder could not close (a window or door gap in its outline): its box from the walls around the label
  function boxRooms(plan) {
    const S = E.photo, k = S.k, names = (S.words ? PH.roomNames(S.words, S.labels) : []);
    // a traced room much bigger than the size printed in it is two rooms run together through a doorway: use the boxes
    const drop = new Set(); S.labels.forEach(l => { const q = { x: l.x * k, y: l.y * k }, r = plan.rooms.find(rm => PH.inside(q, rm.points)); if (r && l.a && l.b && Math.abs(PH.area(r.points)) > l.a * l.b * 1.3) drop.add(r); });
    if (drop.size) plan.rooms = plan.rooms.filter(r => !drop.has(r));
    S.labels.concat(names).forEach(l => {
      const q = { x: l.x * k, y: l.y * k }; if (plan.rooms.some(r => PH.inside(q, r.points))) return;
      const b = PH.roomBoxAt({ x: l.x, y: l.y }, S.det.segs); if (!b || b.w < 10 || b.h < 10) return;
      const x0 = b.x0 * k, y0 = b.y0 * k, w = b.w * k, h = b.h * k; if (w < 2 || h < 2 || w > 60 || h > 60) return;
      plan.rooms.push({ name: l.name, points: [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + h }, { x: x0, y: y0 + h }], area: w * h, fromBox: true });
    });
  }
  function photoTap(q) {
    const S = E.photo;
    if (S.tapping) { const room = S.pxRooms.find(rm => PH.inside(q, rm.points)); if (!room) { app.toast('That spot is not inside a traced room — tap the middle of the room.'); return; } const k = PH.scaleFromTyped(room, S.tapDim.a, S.tapDim.b); if (!k) return; S.k = k; S.kTyped = true; S.kOk = true; S.tapping = false; S.scaleFrom = S.dimText; paintPhoto(); return; }
    if (!S.plan) return; const k = S.k;
    let best = -1, bd = 1e9; S.plan.walls.forEach((w, i) => { const d = projectOnSeg({ x: q.x * k, y: q.y * k }, w.a, w.b).d / k; if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && bd < 25) { if (S.removed.has(best)) S.removed.delete(best); else S.removed.add(best); drawPhoto(); const f = $('#pbe-photo [data-found]'); if (f) f.textContent = `${S.plan.walls.length - S.removed.size} walls · ${S.removed.size} dropped`; }
  }
  E.photoTap = photoTap;
  function drawPhoto() {
    const S = E.photo, cv = $('#pbe-photo [data-pcv]'); if (!cv) return; const x = cv.getContext('2d');
    x.drawImage(S.canvas, 0, 0); x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(0, 0, cv.width, cv.height);
    const k = S.plan ? S.k : S.kg, walls = S.plan ? S.plan.walls : S.px.walls;
    walls.forEach((w, i) => { const off = S.plan && S.removed.has(i); x.setLineDash(off ? [10, 8] : []); x.strokeStyle = off ? '#dc2626' : '#ea580c'; x.lineWidth = Math.max(4, (w.t || 0.4) / k * 0.6); x.beginPath(); x.moveTo(w.a.x / k, w.a.y / k); x.lineTo(w.b.x / k, w.b.y / k); x.stroke(); });
    x.setLineDash([]);
    if (S.plan) S.plan.rooms.forEach(r => { const c = centroid(r.points); x.fillStyle = '#1f2937'; x.font = `700 ${Math.max(14, cv.width / 60)}px Inter,Arial`; x.textAlign = 'center'; x.fillText(`${r.name || 'Room'} ${Math.round(r.area)} SF`, c.x / k, c.y / k + 28); });
  }
  function usePhoto(remodel) {
    const S = E.photo, plan = S.plan; if (!plan) return;
    // drop the walls tapped out (and their doors / windows)
    const keep = plan.walls.map((w, i) => !S.removed.has(i)), map = []; let n = 0; keep.forEach((k, i) => { map[i] = k ? n++ : -1; });
    const fixed = { ...plan, walls: plan.walls.filter((w, i) => keep[i]), openings: plan.openings.filter(o => map[o.wall] >= 0).map(o => ({ ...o, wall: map[o.wall] })) };
    let p = fromTemplate('blank', app.catalog); p.name = (S.name || 'Photo plan').replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Photo plan'; if (app.carryTie) app.carryTie(p);
    app.open(p, true); p = app.project;   // the plan as opened (normalized)
    const L = app.level, find = id => app.catalog.find(x => x.id === id), pick = (...ids) => ids.map(find).find(Boolean) || null;
    const res = applyImport(L, fixed, p.settings, { addWall, addOpening, addRoom, swingDoorsIntoRooms }, { door: pick('dr-int-6p'), extDoor: pick('dr-ext-steel'), window: pick('wn-sh-3050'), garage: pick('dr-garage-16'), cased: pick('op-cased', 'dr-int-6p') }, { phase: remodel ? 'existing' : 'new' });
    try { L.underlay = { src: S.canvas.toDataURL('image/jpeg', 0.8), x: 0, y: 0, scale: S.k, opacity: 0.3 }; } catch (e) { /* too big */ }
    p.planPhoto = { at: new Date().toISOString(), scaleLabel: S.kTyped ? 'from ' + (S.scaleFrom || S.dimText) + ' (you entered)' : S.auto ? 'from the room labels' : '', k: S.k, turn: S.turn, skew: S.skew, labels: S.labels.map(l => l.name + ' ' + fmtFtIn(l.a) + ' × ' + fmtFtIn(l.b)), dropped: S.removed.size };
    p.setup = { v: 1, answers: {}, changes: [], remodel: !!remodel };
    if (S.kOk || S.kTyped) p.setup.answers.photoScale = { value: 'ok', src: S.kTyped ? 'you' : 'photo', at: new Date().toISOString() };
    if (remodel) p.setup.answers.jobType = { value: 'residential', src: 'you', at: new Date().toISOString() };
    close('pbe-photo');
    app.commit(`Plan from the photo: ${res.walls} walls, ${res.rooms} rooms`);
    requestAnimationFrame(() => app.plan.fit());
    if (remodel) remodelOn(true); else openSetup({});
  }

  // ---------------------------------------------------------------- 5. REMODEL
  const ROOM_TO = ['Office', 'Master bath', 'Bath', 'Master closet', 'Closet', 'Master bedroom', 'Bedroom', 'Laundry'];
  function remodelOn(on) {
    const p = P(); E.remodel = !!on;
    if (on) { p.setup = p.setup || { v: 1, answers: {}, changes: [] }; p.setup.remodel = true; app.setPhase('new'); if (app.view !== 'plan') app.setView('plan'); }
    paintRemodel();
  }
  E.remodelOn = remodelOn;
  const sel0 = app.select.bind(app);
  app.select = function (sel) { const r = sel0(sel); if (E.remodel) paintRemodel(); return r; };
  function paintRemodel(msg) {
    const pane = document.getElementById('plan-pane'); let b = document.getElementById('pbe-rm');
    if (!E.remodel) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'pbe-rm'; b.className = 'pbe-bar'; pane.append(b); }
    const p = P(), s = app.selection, it = s && app.findSel(s), n = SU.changeList(p).length;
    let ctx = '<span class="msg">🔨 Remodel — tap a wall, room or door on the plan. Existing = grey, new = orange, removed = dashed red.</span>';
    if (s && s.kind === 'wall' && it) ctx = `<span class="msg">Wall ${esc(fmtFtIn(wallLength(it)))} — ${it.phase === 'demo' ? 'being removed' : it.phase === 'new' ? 'new' : 'existing'}</span>${it.phase === 'demo' ? '<button type="button" data-r="keepwall">↩ Keep this wall</button>' : '<button type="button" class="pri" data-r="rmwall">➖ Remove this wall</button>'}`;
    else if (s && s.kind === 'room' && it) ctx = `<span class="msg">${esc(it.name)} — ${Math.round(polyArea(it.points))} SF${it.remodel ? ' (was ' + esc(it.remodel.from) + ')' : ''}. Make it:</span>${ROOM_TO.map(t => `<button type="button" data-to="${esc(t)}">${esc(t)}</button>`).join('')}<button type="button" class="pri" data-r="split">✂ Split this room</button>`;
    else if (s && s.kind === 'opening' && it) ctx = `<span class="msg">${it.type === 'window' ? 'Window' : 'Door'} ${esc(fmtFtIn(it.width))} — ${esc(it.phase || 'new')}</span>${it.type !== 'window' && it.phase !== 'demo' ? '<button type="button" class="pri" data-r="movedoor">🚪 Move this door</button><button type="button" data-r="rmdoor">➖ Take it out</button>' : ''}`;
    b.innerHTML = (msg ? `<span class="msg">${esc(msg)}</span>` : '') + ctx + `<button type="button" data-r="addwall">➕ Add a wall</button><button type="button" data-r="list">📋 Changes (${n})</button><button type="button" data-r="qs">❓ Remodel questions</button><button type="button" data-r="3d">🧊 3D of the new design</button><button type="button" data-r="done">Done</button>`;
    b.onclick = e => { const t = e.target.closest('[data-to]'); if (t) { convertRoom(it, t.dataset.to); return; } const r = e.target.closest('[data-r]'); if (r) remodelAct(r.dataset.r, it); };
  }
  function note(kind, extra) { const p = P(); p.setup.changes = (p.setup.changes || []).concat([{ kind, at: new Date().toISOString(), ...extra }]); }
  function remodelAct(a, it) {
    const p = P(), L = app.level;
    if (a === 'rmwall' && it) { it.phase = 'demo'; note('remove-wall', { id: it.id }); const j = joinAcross(L, it); app.commit('Wall marked to remove'); if (j) paintRemodel(`The rooms on both sides can be one room: ${j.names}.`), offerJoin(j); else paintRemodel(); return; }
    if (a === 'keepwall' && it) { it.phase = 'existing'; app.commit('Wall kept'); paintRemodel(); return; }
    if (a === 'addwall') { app.setPhase('new'); app.setTool('wall'); paintRemodel('Draw the new wall: click its two ends (type a length + Enter for an exact one).'); return; }
    if (a === 'split' && it) { splitRoomSheet(it); return; }
    if (a === 'movedoor' && it) { const o2 = { ...it, id: uid('op'), phase: 'new', movedFrom: it.id, t: Math.min(0.9, Math.max(0.1, it.t > 0.5 ? it.t - 0.3 : it.t + 0.3)) }; it.phase = 'demo'; L.openings.push(o2); note('move-door', { id: o2.id }); app.commit('Door moved — drag it along the wall to where it goes'); app.select({ kind: 'opening', id: o2.id }); return; }
    if (a === 'rmdoor' && it) { it.phase = 'demo'; note('door-out', { id: it.id }); app.commit('Door marked to take out'); paintRemodel(); return; }
    if (a === 'list') { changesSheet(); return; }
    if (a === 'qs') { openSetup({ only: ['fixtures', 'closetSize', 'splitLine', 'ceilingHeight', 'loadBearing_', 'doorSwing'], title: '❓ Remodel questions' }); return; }
    if (a === '3d') { app.setPhase('new'); popOut3D(); return; }
    if (a === 'done') { E.remodel = false; paintRemodel(); }
  }
  function convertRoom(r, to) { if (!r) return; r.remodel = r.remodel || { from: r.name }; r.name = to; r.phase = 'new'; note('convert', { id: r.id, to }); app.commit(`${r.remodel.from} → ${to}`); paintRemodel(); }
  function roomsBeside(L, w) {
    const len = wallLength(w); if (len < 0.5) return [];
    const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, n = { x: -(w.b.y - w.a.y) / len, y: (w.b.x - w.a.x) / len }, d = (w.thickness || 0.4) / 2 + 0.6;
    const at = q => L.rooms.filter(r => r.phase !== 'demo').find(r => PH.inside(q, r.points));
    return [at({ x: m.x + n.x * d, y: m.y + n.y * d }), at({ x: m.x - n.x * d, y: m.y - n.y * d })];
  }
  function joinAcross(L, w) { const [r1, r2] = roomsBeside(L, w); if (!r1 || !r2 || r1 === r2) return null; const u = SU.joinRects(r1.points, r2.points); return u ? { r1, r2, pts: u, names: r1.name + ' + ' + r2.name } : null; }
  function offerJoin(j) {
    const b = document.getElementById('pbe-rm'); if (!b) return;
    const box = document.createElement('span'); box.className = 'msg'; box.innerHTML = `Join them as: ${['Master bedroom', 'Bedroom', 'Living', 'Office'].map(t => `<button type="button" data-join="${esc(t)}">${esc(t)}</button>`).join(' ')} <button type="button" data-join="">Keep two rooms</button>`;
    b.prepend(box);
    box.onclick = e => { const t = e.target.closest('[data-join]'); if (!t) return; let say = ''; if (t.dataset.join) { const L = app.level; L.rooms = L.rooms.filter(r => r !== j.r1 && r !== j.r2); const r = addRoom(L, j.pts, { name: t.dataset.join, phase: 'new' }); say = joinMaterials(r, j.r1, j.r2); r.remodel = { from: j.names }; note('join', { id: r.id, to: t.dataset.join, names: j.names }); app.commit('Rooms joined: ' + t.dataset.join); } box.remove(); paintRemodel(say); };
  }
  E.joinAcross = (w) => joinAcross(app.level, w);
  function splitRoomSheet(room) {
    const L = app.level; room = room || L.rooms.find(r => r.remodel && /split/.test(r.remodel.how || '')) || (app.selection && app.selection.kind === 'room' && app.findSel(app.selection));
    if (!room) { app.toast('Tap the room to split on the plan first, then ✂ Split this room.'); remodelOn(true); return; }
    const b0 = bbox(room.points), st = { axis: b0.w >= b0.h ? 'x' : 'y', at: null, names: ['Office', 'Master bath'] };
    st.at = st.axis === 'x' ? b0.x + b0.w * 0.6 : b0.y + b0.h * 0.6;
    const { body } = sheet('pbe-split', '✂ Split ' + room.name, 'Drag the line to where the new wall goes');
    body.innerHTML = `<div class="pbe-sec"><div class="pbe-chips" style="margin-bottom:8px"><button type="button" class="pbe-chip" data-ax="x">Line up and down</button><button type="button" class="pbe-chip" data-ax="y">Line across</button></div>
      <canvas class="pbe-cv" data-scv width="800" height="600" style="touch-action:none" aria-label="Drag the split line"></canvas><div class="pbe-st" data-sz></div>
      <div class="pbe-row" style="margin-top:8px"><label>Side 1<select data-n1>${ROOM_TO.map(t => `<option ${t === st.names[0] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><label>Side 2<select data-n2>${ROOM_TO.map(t => `<option ${t === st.names[1] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
      <div class="pbe-acts"><button type="button" class="pbe-b pri wide" data-apply>Put the new wall here</button></div></div>`;
    const cv = body.querySelector('[data-scv]'), pad = 50, s = Math.min((cv.width - 2 * pad) / b0.w, (cv.height - 2 * pad) / b0.h), ox = (cv.width - b0.w * s) / 2, oy = (cv.height - b0.h * s) / 2;
    const draw = () => {
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#f3f4f6'; x.strokeStyle = '#111827'; x.lineWidth = 6; x.fillRect(ox, oy, b0.w * s, b0.h * s); x.strokeRect(ox, oy, b0.w * s, b0.h * s);
      x.strokeStyle = '#b45309'; x.lineWidth = 6; x.beginPath(); if (st.axis === 'x') { const px = ox + (st.at - b0.x) * s; x.moveTo(px, oy); x.lineTo(px, oy + b0.h * s); } else { const py = oy + (st.at - b0.y) * s; x.moveTo(ox, py); x.lineTo(ox + b0.w * s, py); } x.stroke();
      const parts = SU.splitRect(room.points, st.axis, st.at) || []; x.fillStyle = '#374151'; x.font = '700 20px Inter,Arial'; x.textAlign = 'center';
      parts.forEach((pp, i) => { const bb = bbox(pp), c = { x: ox + (bb.x - b0.x + bb.w / 2) * s, y: oy + (bb.y - b0.y + bb.h / 2) * s }; x.fillText(st.names[i], c.x, c.y - 8); x.fillText(`${fmtFtIn(bb.w)} × ${fmtFtIn(bb.h)}`, c.x, c.y + 18); });
      body.querySelector('[data-sz]').textContent = parts.map((pp, i) => { const bb = bbox(pp); return `${st.names[i]}: ${fmtFtIn(bb.w)} × ${fmtFtIn(bb.h)} (${Math.round(bb.w * bb.h)} SF)`; }).join(' · ');
      body.querySelectorAll('[data-ax]').forEach(bt => bt.setAttribute('aria-pressed', String(bt.dataset.ax === st.axis)));
    };
    const move = e => { const r = cv.getBoundingClientRect(), qx = (e.clientX - r.left) * cv.width / r.width, qy = (e.clientY - r.top) * cv.height / r.height; const v = st.axis === 'x' ? b0.x + (qx - ox) / s : b0.y + (qy - oy) / s; const lo = (st.axis === 'x' ? b0.x : b0.y) + 2, hi = (st.axis === 'x' ? b0.x + b0.w : b0.y + b0.h) - 2; st.at = Math.round(Math.min(hi, Math.max(lo, v)) * 12) / 12; draw(); };
    let dragging = false; cv.addEventListener('pointerdown', e => { dragging = true; cv.setPointerCapture(e.pointerId); move(e); }); cv.addEventListener('pointermove', e => { if (dragging) move(e); }); cv.addEventListener('pointerup', () => { dragging = false; });
    body.onclick = e => { const a = e.target.closest('[data-ax]'); if (a) { st.axis = a.dataset.ax; st.at = st.axis === 'x' ? b0.x + b0.w / 2 : b0.y + b0.h / 2; draw(); } };
    body.querySelector('[data-n1]').onchange = e => { st.names[0] = e.target.value; draw(); }; body.querySelector('[data-n2]').onchange = e => { st.names[1] = e.target.value; draw(); };
    body.querySelector('[data-apply]').onclick = () => {
      const parts = SU.splitRect(room.points, st.axis, st.at); if (!parts) return;
      const from = (room.remodel && room.remodel.from) || room.name;
      L.rooms = L.rooms.filter(r => r !== room);
      parts.forEach((pp, i) => { const r = addRoom(L, pp, { name: st.names[i], phase: 'new' }); keepMaterials(r, room); r.remodel = { from, how: 'split' }; });
      const a = st.axis === 'x' ? { x: st.at, y: b0.y } : { x: b0.x, y: st.at }, bb = st.axis === 'x' ? { x: st.at, y: b0.y + b0.h } : { x: b0.x + b0.w, y: st.at };
      addWall(L, a, bb, { phase: 'new', thickness: P().settings.intThick });
      SU.setAnswer(P(), 'splitLine', `${st.axis}@${fmtFtIn(st.at - (st.axis === 'x' ? b0.x : b0.y))}`, who());
      note('split', { names: st.names.join(' + '), from });
      close('pbe-split'); app.commit(`${from} split: ${st.names.join(' + ')}`); remodelOn(true);
    };
    draw();
    E._split = st;
  }
  E.splitRoomSheet = splitRoomSheet;
  function changesSheet() {
    const p = P(), list = SU.changeList(p), need = SU.needsInfo(p, jobOf()).filter(n => n.group === 'Remodel');
    const { body } = sheet('pbe-changes', '📋 The changes', 'From the drawing — lengths measured, no prices made up');
    body.innerHTML = `<div class="pbe-sec">${list.length ? `<ol class="pbe-ch">${list.map(c => `<li>${esc(c.text)}${c.note ? ` <span class="lab">· ${esc(c.note)}</span>` : ''} <span class="lab">· labor: ${esc(c.labor)} · price: from the Rate Book only</span></li>`).join('')}</ol>` : '<p class="pbe-note">No changes marked yet. Tap a wall, room or door on the plan.</p>'}</div>
      ${need.length ? `<div class="pbe-sec"><div class="pbe-need"><b>Needs info (${need.length})</b><ul>${need.map(n => `<li>${esc(n.label)}</li>`).join('')}</ul></div><button type="button" class="pbe-lnk" data-rq>❓ Answer the remodel questions</button></div>` : ''}`;
    const rq = body.querySelector('[data-rq]'); if (rq) rq.onclick = () => { close('pbe-changes'); remodelAct('qs'); };
    if (app.trades && !app.customer) {   // patch PBTRADES: the remodel → a draft per trade (demolition included)
      const sec = document.createElement('div'); sec.className = 'pbe-sec price-only';
      sec.innerHTML = '<button type="button" class="pbe-b go" style="width:100%" data-trades>📤 Send to Estimate Builder — all trades</button>';
      sec.querySelector('[data-trades]').onclick = () => { close('pbe-changes'); app.trades.open(); };
      body.append(sec);
    }
  }
  E.changesSheet = changesSheet;

  // ---------------------------------------------------------------- the top bar button + the first screen
  const tb = document.querySelector('.tb-actions');
  if (tb && !document.getElementById('btn-pbe-start')) { const b = document.createElement('button'); b.id = 'btn-pbe-start'; b.className = 'btn'; b.title = 'Start page: upload plans, a photo, a job, draw, recent, 3D'; b.textContent = '🏠 Start'; b.onclick = openStart; tb.prepend(b); }
  if (tb && app.designPage && !document.getElementById('btn-dpage')) { const b = document.createElement('button'); b.id = 'btn-dpage'; b.className = 'btn'; b.title = 'A page with this plan in 3D for the customer: no prices, no notes'; b.textContent = 'Customer page'; b.onclick = () => app.designPage.open(); const s = document.getElementById('btn-pbe-start'); s ? s.after(b) : tb.prepend(b); }   // patch ATTICPLAN
  const vb = document.querySelector('#view-pane .view-btns');
  if (vb && !document.getElementById('v-pbe-rec')) { const b = document.createElement('button'); b.id = 'v-pbe-rec'; b.title = 'Record a walk-through video along a path'; b.textContent = '🎥 Record'; b.onclick = () => pathSheet(); vb.append(b); }
  let q = null; try { q = new URLSearchParams(location.search); } catch (e) { /* ignore */ }
  let tiedFrame = false; try { tiedFrame = !!(window.frameElement && window.frameElement.getAttribute('data-pid')); } catch (e) { /* cross-origin */ }
  const opened = q && ['plan', 'job', 'pbmanual', 'autotakeoff', 'submittal'].some(k => q.get(k));
  let off = false; try { off = localStorage.getItem('pb.noStart') === '1'; } catch (e) { /* ignore */ }
  E.noAuto = off || opened || tiedFrame || !!(q && q.get('nostart'));   // ?nostart: no start page and no automatic setup sheet (tests, embeds)
  if (!opened && !tiedFrame && !off && !(q && q.get('nostart'))) openStart();
}
