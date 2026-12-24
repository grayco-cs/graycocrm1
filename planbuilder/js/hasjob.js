// patch PLANHASJOB: every plan drawn here has its job. The first save of a plan without one looks for it with the CRM's own matching
// (window._gcPBEST.findJob): one sure job or lead (claim number, PO, site address) → the plan goes on it by itself and one line says so, with
// "Not right? Change"; more than one, or only the name → a card on top asks; none → the card makes a lead ("Not sold yet") or a job ("Already our
// job") from what the plan knows. Never a window over the drawing: the plan keeps saving while the card is there. Nothing is sent to anyone.
import * as store from './store.js';
import { LOOK } from './look.js';
import { isCommercial, isRestoration } from './model.js';
import { bridge } from './ebsync.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const drawn = p => (p.levels || []).some(L => (L.walls || []).length || (L.rooms || []).length || (L.items || []).length);
const facts = P => ({ client: P.client || '', address: P.address || '', claim: P.claimNo || '', name: P.name || '' });
const LATER = 600000, TYPES = ['Residential', 'Commercial', 'Insurance'];
const CSS = `#pj-card{padding:12px 14px;border-bottom:1px solid var(--line2,#8885);background:var(--panel-solid,#fff);color:var(--text,#111);max-height:62vh;overflow:auto}
#pj-card p{margin:0}#pj-card .pj-t{font-weight:700;font-size:15px}#pj-card .pj-s{font-size:13px;color:var(--muted,#666);margin-top:2px}
#pj-card .pj-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#pj-card button{min-height:44px;padding:6px 14px}#pj-card .pj-b.line{margin-top:0;align-items:center}
#pj-card .pj-j{text-align:left;max-width:100%}#pj-card .pj-j b,#pj-card .pj-j small{display:block}#pj-card small{color:var(--muted,#666);font-weight:400}#pj-card .primary small{color:inherit;opacity:.85}
#pj-card .pj-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px 12px;margin-top:10px;max-width:900px}#pj-card label{display:block;font-size:13px;min-width:0}
#pj-card input,#pj-card select{display:block;width:100%;min-height:44px;margin-top:3px;box-sizing:border-box;font-size:16px}#pj-card .pj-e{color:var(--danger,#b91c1c);font-weight:600;margin-top:8px}
.customer #pj-card{display:none}
@media(max-width:820px){body .center.pj-open.pj-open{height:auto!important;min-height:0}.center.pj-open #pj-card{max-height:none;padding:8px 12px}.center.pj-open .stage{flex:0 0 260px}#pj-card .pj-e{margin-top:4px}}
@media(max-width:600px){#pj-card .pj-b.line p{flex-basis:100%!important}#pj-card .pj-f{grid-template-columns:1fr 1fr}#pj-card .pj-f label:first-child:nth-last-child(odd){grid-column:1/-1}#pj-card .pj-f{margin-top:6px;gap:6px 10px}#pj-card .pj-f+.pj-e+.pj-b{margin-top:8px;gap:6px 8px}#pj-card .pj-f+.pj-e+.pj-b button{flex:1 1 40%;padding:4px 8px}}
.pj-list summary{font-weight:700;min-height:44px;display:flex;align-items:center;cursor:pointer}.pj-list summary::before{content:'▸';margin-right:8px}.pj-list details[open] summary::before{content:'▾'}
.pj-list td{vertical-align:middle}.pj-list .btn{min-height:40px;margin:2px 6px 2px 0}`;

export function installHasJob(app) {
  if (LOOK) return;
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const H = app.hasJob = {}, later = {};
  const B = () => { const b = bridge(); return b && b.findJob && b.makeJob && b.makeInfo ? b : null; }, info = () => { const b = B(); try { return b ? b.makeInfo() : {}; } catch (e) { return {}; } };
  const tied = p => !!(p && p.crmJob && p.crmJob.pid), free = p => p && !tied(p) && !p.practice && !p.putOn && !p.archived && drawn(p);
  const find = f => { const b = B(); try { return b && b.findJob(f) || { sure: null, list: [] }; } catch (e) { return { sure: null, list: [] }; } };
  /* a phone: while the form is there the page gets longer, the drawing stays in sight under it (all of it), and is as before when the form is gone */
  let was = null; const room = on => { const at = document.getElementById('levels'), box = at && at.parentNode, p = app.plan; if (!box || !on && !was || on && innerWidth > 820) return; if (on && !was) was = { id: app.project.id, view: p ? { ...p.view } : null }; box.classList.toggle('pj-open', on); if (!p || !p.resize) { if (!on) was = null; return; } p.resize(); if (on) p.fit(); else { if (was.view && was.id === app.project.id) { p.view = was.view; p.draw(); } was = null; } };
  let shown = null, offT = 0;   /* { id, key, mode } of the card on the screen */
  const off = () => { clearTimeout(offT); const c = document.getElementById('pj-card'); if (c) c.remove(); shown = null; room(false); }; H.off = off;
  function card(mode, html) {
    off(); const at = document.getElementById('levels'); if (!at) return null; const c = document.createElement('div'); c.id = 'pj-card'; c.setAttribute('role', mode === 'form' ? 'group' : 'status'); c.setAttribute('aria-label', 'The job of this plan');
    c.innerHTML = html; at.parentNode.insertBefore(c, at); shown = { id: app.project.id, key: JSON.stringify(facts(app.project)), mode }; if (mode === 'form') room(true); return c;
  }
  const say = (t, ms, btn) => { const c = card('say', `<div class="pj-b line"><p style="flex:1 1 220px">${esc(t)}</p>${btn ? `<button type="button" class="btn" data-x>${esc(btn.label)}</button>` : ''}<button type="button" class="btn" data-ok>OK</button></div>`); if (!c) { app.toast(t, 7000); return; } c.querySelector('[data-ok]').onclick = () => { off(); if (app.tieHold) app.ebSend(true); };   /* OK: it is the right job */ if (btn) c.querySelector('[data-x]').onclick = btn.run; if (ms) offT = setTimeout(off, ms); };
  const where = j => (j.kind === 'lead' ? 'the lead ' : '') + (j.name || 'the job');

  /* one sure job: on it by itself. The card stays until the person taps something or leaves; until then the cloud has the plan on no job (ebsync.js), so "Change" leaves nothing on that job */
  const held = () => !!app.tieHold && !!app.project && app.tieHold.id === app.project.id, undo = () => { const h = app.tieHold, N = app.project; app.tieHold = null; delete N.crmJob; Object.assign(N, h.was, { askJob: true }); };
  const tie0 = app.tieJob;
  function auto(P, j) {
    app.tieHold = { id: P.id, fresh: true, was: { client: P.client, address: P.address } }; tie0(j);
    say(`Saved on ${where(j)}. Not right?`, 0, { label: 'Change', run: () => { if (held()) { undo(); app.save(); } ask(find(facts(app.project)).list); } });
  }
  /* another job picked somewhere else (Estimate, Untie) while the card is there: the same as Change; the same job: yes, right */
  app.tieJob = function (j) { if (held()) { if (j && String(j.id) === app.project.crmJob.pid) { app.ebSend(true); return; } undo(); } off(); return tie0.apply(this, arguments); };
  const put = j => { app.tieJob(j); say(`Saved on ${where(j)}.`, 6000); };

  function ask(list) {   /* which one is it? or: none yet */
    const some = list && list.length; const c = card('ask', `<p class="pj-t">${!some ? 'This plan is not on a job yet.' : list.length === 1 && !app.project.askJob ? `Is this for ${esc(where(list[0]))}?` : 'Which job is this plan for?'}</p><p class="pj-s">${some ? list.length === 1 ? 'It is on no job until you tap it.' : 'It is on no job until you pick one.' : 'Your drawing is saved. Keep drawing if you like.'}</p><div class="pj-b">
      ${(list || []).map((j, i) => `<button type="button" class="btn pj-j" data-j="${i}"><b>${esc(j.name)}</b><small>${esc([j.kind === 'lead' ? 'Lead' : 'Job', j.client, j.address].filter(Boolean).join(' · '))}</small></button>`).join('')}
      <button type="button" class="btn${some ? '' : ' primary'}" data-new>${some ? 'None of these, a new one' : 'Put it on a job'}</button><button type="button" class="btn" data-later>Later</button><button type="button" class="btn" data-practice>Practice plan, no job</button></div>`); if (!c) return;
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.j) put(list[+b.dataset.j]); else if ('new' in b.dataset) form({}, !!some); else if ('later' in b.dataset) { later[app.project.id] = Date.now(); off(); } else H.practice(); };
  }
  H.practice = () => { const P = app.project; P.practice = true; off(); app.save(); say('Practice plan. It is on no job and is not counted.', 6000); };

  /* what is missing for a new one. fresh: he said it is none of the ones found */
  function form(v, fresh) {
    const P = app.project, I = info(), k = { name: P.client || '', address: P.address || '', phone: '', email: '', type: P.claimNo || isRestoration(P.type) ? 'Insurance' : isCommercial(P.type) ? 'Commercial' : '', pm: '', ...v }, open = v.open || {};
    const known = n => !!k[n] && !open[n], line = ['name', 'address'].filter(known).map(n => k[n]).join(', '), box = (n, t, x = '') => known(n) && /name|address/.test(n) ? '' : `<label>${t}<input data-f="${n}" value="${esc(k[n])}" autocomplete="off" ${x}></label>`;
    const c = card('form', `<p class="pj-t">Which job is this plan for?</p><p class="pj-s">${line ? `For ${esc(line)}. <button type="button" class="linkbtn" data-edit style="min-height:0;padding:2px 6px;background:none;border:0;text-decoration:underline;color:inherit;cursor:pointer">Change</button>` : 'If it is in the CRM already, the plan goes on it. If not, it is made here.'}</p>
      <div class="pj-f">${box('name', 'Customer')}${box('address', 'Address')}${box('phone', 'Phone', 'type="tel" inputmode="tel"')}${box('email', 'or e-mail', 'type="email" inputmode="email"')}<label>Kind of work<select data-f="type"><option value="">Pick one</option>${TYPES.map(t => `<option${t === k.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      ${I.boss && I.pms.length ? `<label>Project manager<select data-f="pm"><option value="">Nobody yet</option>${I.pms.map(n => `<option${n === k.pm ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}</div>
      <p class="pj-e" role="alert" hidden></p><div class="pj-b"><button type="button" class="btn primary" data-make="lead">Not sold yet<small style="display:block">Makes a lead</small></button><button type="button" class="btn primary" data-make="job">Already our job<small style="display:block">Makes a job</small></button><button type="button" class="btn" data-pick>Pick from the list</button><button type="button" class="btn" data-later>Later</button></div><p class="pj-s" style="margin-top:8px">The customer gets no message from this.</p>`); if (!c) return;
    const read = () => { const o = { ...k }; c.querySelectorAll('[data-f]').forEach(i => { o[i.dataset.f] = i.value.trim(); }); return o; }, bad = t => { const e = c.querySelector('.pj-e'); e.textContent = t; e.hidden = !t; };
    c.addEventListener('input', e => { if (String(e.target.value || '').trim()) bad(''); });   /* he is filling it in: the red line has done its work */
    c.addEventListener('keydown', e => e.stopPropagation());   /* letters typed here are not drawing keys */
    c.onclick = async e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return; if ('later' in b.dataset) { later[P.id] = Date.now(); off(); return; } if ('pick' in b.dataset) { off(); app.designPage.pickJob(() => {}); return; }
      if ('edit' in b.dataset) { form({ ...read(), open: { name: 1, address: 1 } }, fresh); return; } if (!b.dataset.make) return;
      const f = read(); bad(''); if (!f.name) return bad('Type the customer’s name.'); if (!f.address) return bad('Type the address.');
      if (!fresh) { const r = find({ ...facts(P), client: f.name, address: f.address, phone: f.phone, email: f.email }); if (r.sure || r.list.length) { P.client = f.name; P.address = f.address; if (r.sure && !app.otherJob(P, r.sure)) { put(r.sure); return; } ask(r.list); return; } }
      if (!f.phone && !f.email) return bad('Type a phone number or an e-mail.'); if (!f.type) return bad('Pick the kind of work.');
      c.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.firstChild.textContent = 'Saving…'; const r = await B().makeJob({ planId: P.id, planName: P.name, kind: b.dataset.make, name: f.name, address: f.address, phone: f.phone, email: f.email, type: f.type, claim: P.claimNo || '', pm: f.pm });
      if (!r || !r.ok) { if (document.contains(c)) { c.querySelectorAll('button').forEach(x => { x.disabled = false; }); b.firstChild.textContent = b.dataset.make === 'lead' ? 'Not sold yet' : 'Already our job'; bad(r && r.error || 'It could not be saved. Try again.'); } return; }
      const j = { id: r.id, name: r.name, kind: r.kind, client: r.client, address: r.address }; if (app.project.id !== P.id) { P.crmJob = { pid: j.id, name: j.name, kind: j.kind }; P.client = P.client || j.client; P.address = P.address || j.address; store.saveProject(P); return; }   /* he opened another plan meanwhile */
      P.client = j.client || (r.made ? f.name : P.client); P.address = j.address || (r.made ? f.address : P.address); P.crmJob = { pid: String(j.id), name: j.name || '', kind: j.kind || 'job' }; app.tieJob(j); /* this plan’s own record: never a second plan */ say(r.made ? `Made ${r.kind === 'lead' ? 'the lead' : 'the job'} ${j.name} with this plan on it. The customer got no message.` : `This plan already had ${where(j)}. It is on it now.`, 9000);
    };
  }

  /* after every save: is there anything to ask? */
  function look() {
    const P = app.project; if (!free(P) || app.customer || app.jobSoon || !B()) { if (shown && shown.mode !== 'say') off(); return; }
    if (app.plan && (app.plan.chain || app.plan.poly)) return;   /* in the middle of a wall or a room: the next save */
    if (document.getElementById('job-line') || document.getElementById('late-plan') || shown && shown.id === P.id && (shown.mode !== 'ask' || shown.key === JSON.stringify(facts(P)))) return;
    if (later[P.id] && Date.now() - later[P.id] < LATER || !info().can) return;
    const r = find(facts(P)); if (r.sure && !P.askJob && !P.wasJob && !P.ebEstId && !app.otherJob(P, r.sure)) { auto(P, r.sure); return; } ask(r.list);
  }
  const save0 = app.save; app.save = function () { save0.apply(this, arguments); try { look(); } catch (e) { console.warn('PLANHASJOB', e); } };
  const open0 = app.open; app.open = function () { if (held()) app.ebSend(true); off(); return open0.apply(this, arguments); };
  /* sending, printing and the customer page need the job first */
  H.need = what => { const P = app.project; if (held()) app.ebSend(true);   /* he saw the job and goes on: it is right */
    if (tied(P) || !B() || !info().can) return true; const r = P.askJob || P.wasJob ? { list: find(facts(P)).list } : find(facts(P)); if (r.sure && !app.otherJob(P, r.sure)) { put(r.sure); app.toast(`Look at the job first, then ${what}.`, 6000); return false; } if (r.list.length) ask(r.list); else form({}); app.toast(`Put the plan on a job first, then ${what}.`, 6000); const c = document.getElementById('pj-card'); if (c) c.scrollIntoView({ block: 'nearest' }); return false; };

  /* Projects: the plans that are on no job. Admins and the office see everybody's, a PM his own. Nothing happens by itself */
  H.box = () => {
    const box = document.createElement('div'); box.className = 'pj-list'; const I = info(); if (!B() || !I.can) return box;
    app.ebPlans().catch(() => []).then(cloud => {
      const here = store.listProjects().filter(x => !x.pid).map(x => store.loadProject(x.id)).filter(free), off1 = new Set(store.listProjects().map(x => x.id)), seen = new Set(cloud.filter(r => r && r.pid).map(r => r.id));
      const L = here.filter(p => !(seen.has(p.id) && !p.wasJob)).map(p => ({ p, id: p.id, name: p.name, at: p.updated, by: '' })).concat(cloud.filter(r => r && r.id && !r.pid && !r.practice && !r.archived && !off1.has(r.id) && r.data && (I.boss || String(r.by || '').toLowerCase() === I.email)).map(r => ({ r, p: r.data, id: r.id, name: r.name, at: r.updatedAt, by: r.by }))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      if (!L.length) return; box.innerHTML = `<details${L.length < 4 ? ' open' : ''}><summary>Plans without a job (${L.length})</summary><table class="cat-table"><tbody>${L.slice(0, 100).map((x, i) => { const r = find(facts(x.p)); x.j = r.sure || r.list[0] || null; return `<tr><td><b>${esc(x.name)}</b><div class="hint">${esc([x.p.client, x.p.address].filter(Boolean).join(' · '))} ${esc(new Date(x.at).toLocaleDateString())}${x.by ? ' · ' + esc(x.by) : ''}</div></td><td>${x.j ? `Looks like <b>${esc(x.j.name)}</b><div class="hint">${esc([x.j.client, x.j.address].filter(Boolean).join(' · '))}</div>` : 'No job found'}</td><td>${x.j ? `<button class="btn small" data-m="${i}">Match</button>` : ''}<button class="btn small" data-n="${i}">Make one</button><button class="btn small" data-p="${i}">Practice, leave it</button></td></tr>`; }).join('')}</tbody></table></details>`;
      box.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return; const x = L[+(b.dataset.m || b.dataset.n || b.dataset.p)]; if (!x) return;
        if (b.dataset.p) { b.disabled = true; if (x.r) await B().savePlan({ ...x.r, practice: true, loose: true, base: x.r.updatedAt, updatedAt: new Date().toISOString() }); else { x.p.practice = true; if (app.project.id === x.id) { app.project.practice = true; app.save(); } else store.saveProject(x.p); } b.closest('tr').remove(); return; }
        if (x.r) app.openCloudPlan(x.r); else if (app.project.id !== x.id) app.open(x.p); app.closeModal(); if (b.dataset.m) put(x.j); else form({}, true);
      };
    });
    return box;
  };
}
