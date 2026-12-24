// designpage-ui.js — patch ATTICPLAN: "Make customer page" for any PlanBuilder plan. The words are built from the plan (designpage-core.js) and a
// person looks at them; the page is one .html file with its 3D inside. It is saved with the job's documents, and is NOT on the customer's portal
// until a person taps "Put on the portal". Saving again takes the place of the earlier page of the same plan (kept, archived). The CRM page
// around PlanBuilder does the saving and checks who may (window._gcDesign3D.pages, tools/portal3d_crm.js). Nobody is texted or e-mailed.
import { design, pageModel, pageHtml, wordsOnly } from './designpage-core.js';
import { needs } from './attic-core.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
.dp-g{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:18px;padding-top:14px}.dp-g label{display:block;font-weight:600;font-size:13.5px;margin-bottom:12px}.dp-g label>span{display:block;margin-bottom:4px}
.dp-g input[type=text],.dp-g textarea{width:100%;border:1px solid #cfd4dc;border-radius:10px;padding:9px 11px;font:16px/1.4 Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff;min-height:44px}.dp-g textarea{min-height:130px;resize:vertical}.dp-g input:focus,.dp-g textarea:focus{outline:2px solid #b45309;outline-offset:1px}
.dp-list{font-size:14px;color:#374151;padding-left:18px;margin:4px 0 12px}.dp-f{border:1px solid #d1d5db;border-radius:12px;overflow:hidden;background:#fff;height:min(72vh,760px);position:relative}.dp-f iframe{width:100%;height:100%;border:0;display:block}
.dp-b{display:grid;gap:8px}.dp-st{font-size:14px;margin:0 0 10px;color:#374151}.dp-st.bad{color:#b91c1c}.dp-ph{display:grid;grid-template-columns:22px 60px 1fr;gap:9px;align-items:center;margin-bottom:8px}.dp-ph img{width:60px;height:46px;object-fit:cover;border-radius:7px}.dp-ph input[type=checkbox]{width:20px;height:20px;accent-color:#b45309}
.dp-g .at-lnk{padding-left:0}#dp-sheet .pbe-in{max-width:1180px}
@media (max-width:820px){.dp-g{grid-template-columns:minmax(0,1fr)}.dp-f{height:66vh}}`;
const root = new URL('../../', import.meta.url), here = new URL('../', import.meta.url);
let core = null, parts = null;
const loadCore = () => core = core || (window.GCDesign3DCore ? Promise.resolve(window.GCDesign3DCore) : new Promise((res, rej) => { const e = document.createElement('script'); e.src = new URL('design3d-core.js', root).href; e.onload = () => window.GCDesign3DCore ? res(window.GCDesign3DCore) : rej(new Error('core')); e.onerror = () => { core = null; rej(new Error('core')); }; document.head.append(e); }));
const loadParts = () => parts = parts || Promise.all([fetch(new URL('vendor/designpage.js', here)).then(r => { if (!r.ok) throw new Error('page'); return r.text(); }), fetch(new URL('img/grayco-logo-white.png', here)).then(r => r.blob()).then(b => new Promise(res => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = () => res(''); f.readAsDataURL(b); })).catch(() => '')]).then(([bundle, logo]) => ({ bundle, logo }), e => { parts = null; throw e; });

export function installDesignPage(app) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const P = () => app.project, api = () => app.atticUI && app.atticUI.api ? app.atticUI.api() : null;
  const X = app.designPage = {};
  function sheet(id, title) { const old = document.getElementById(id); if (old) old.remove(); const o = document.createElement('div'); o.className = 'pbe-ov wide at-sheet'; o.id = id; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title); o.innerHTML = `<div class="pbe-in"><div class="pbe-hd"><h3>${esc(title)}</h3><button type="button" class="pbe-x" data-x aria-label="Close">✕</button></div><div class="pbe-body"></div></div>`; o.addEventListener('keydown', e => { if (e.key === 'Escape') o.remove(); }); o.querySelector('[data-x]').onclick = () => o.remove(); document.body.append(o); return { o, body: o.querySelector('.pbe-body') }; }

  /* which job or lead is it for? */
  X.pickJob = async (then, only) => {   /* only: just say which one, the open plan stays as it is */
    const { o, body } = sheet('dp-job', 'Which job or lead is this for?'); body.innerHTML = '<input type="search" placeholder="Search jobs and leads" aria-label="Search jobs and leads" style="width:100%;margin-top:14px"><div class="pbe-recent" data-jl style="margin-top:10px"><p class="pbe-note">Loading the CRM’s jobs…</p></div>';
    const q = body.querySelector('input'), box = body.querySelector('[data-jl]'); let L = []; try { L = await app.ebJobs(); } catch (e) { L = []; }
    const paint = () => { const t = q.value.toLowerCase(), l = L.filter(j => !t || (j.name + ' ' + j.client + ' ' + j.address).toLowerCase().includes(t)).slice(0, 30); box.innerHTML = l.length ? l.map(j => `<button type="button" data-job="${esc(j.id)}" data-k="${esc(j.kind)}">${esc(j.name)}<small>${esc([j.kind === 'lead' ? 'Lead' : 'Job', j.client, j.address].filter(Boolean).join(' · '))}</small></button>`).join('') : `<p class="pbe-note">${L.length ? 'Nothing found.' : 'The CRM’s jobs are not here. Open PlanBuilder from the CRM.'}</p>`; };
    paint(); q.oninput = paint; q.focus(); box.onclick = e => { const b = e.target.closest('[data-job]'); if (!b) return; const j = L.find(x => String(x.id) === b.dataset.job && x.kind === b.dataset.k); if (!j) return; o.remove(); if (only) { then(j); return; } if (P().attic && P().name === 'Attic plan') P().name = 'Attic plan — ' + j.name; app.tieJob(j); if (then) then(j); };
  };

  const slug = t => (t.replace(/[^A-Za-z0-9 ]+/g, '').trim().replace(/\s+/g, ' ') || 'Design').slice(0, 60);
  async function build() {
    const [C, A] = await Promise.all([loadCore(), loadParts()]), dp = P().designPage || {}, ph = [];
    for (const p of (P().refPhotos || []).filter(x => x.page)) { const src = app.atticUI && app.atticUI.photoSrc ? await app.atticUI.photoSrc(p) : p.src; if (src) ph.push({ src, cap: p.cap }); }
    const M = pageModel(P(), C, { catalog: app.catalog, photos: ph }); return { M, html: pageHtml(M, A), dp };
  }
  X.build = build;
  /* the page in the same closed box the customer's portal uses */
  let hear = null;
  function preview(box, html) {
    if (hear) window.removeEventListener('message', hear, true); box.innerHTML = ''; const f = document.createElement('iframe'); f.title = 'Preview of the customer page'; f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); f.setAttribute('referrerpolicy', 'no-referrer');
    hear = e => { if (e.source !== f.contentWindow) return; e.stopImmediatePropagation(); if (e.data && e.data.gc3d === 'ready') f.contentWindow.postMessage({ gc3dHtml: html }, '*'); }; window.addEventListener('message', hear, true); f.src = new URL('design3d-frame.html', root).href; box.append(f);
  }

  X.open = async () => {
    if (app.hasJob && !app.hasJob.need('make the customer page')) return;   /* patch PLANHASJOB */
    if (!P().levels.some(l => (l.walls || []).length || (l.rooms || []).length)) { app.toast(P().attic ? 'First the size of the main attic.' : 'Draw or open a plan first.'); return; }
    const D = design(P(), app.catalog), { o, body } = sheet('dp-sheet', 'Customer page'), st = { cur: null, busy: false };
    const dp = () => P().designPage = P().designPage || {}, photos = P().refPhotos || [], miss = P().attic ? needs(P()) : [];
    const stale = P().designPage && P().designPage.text && P().designPage.base !== D.text;
    body.innerHTML = `<div class="dp-g"><div>
      <label><span>Title</span><input type="text" data-t maxlength="80" value="${esc((P().designPage || {}).title || D.title)}"></label>
      ${(P().looks || []).length > 1 ? `<p class="pbe-note" style="margin:0 0 8px">The customer can flip between ${esc(P().looks.map(k => k.name).join(', '))}, as you saved them.</p>` : ''}
      <label style="margin-bottom:4px"><span>Description</span><textarea data-d maxlength="600">${esc((P().designPage || {}).text || D.text)}</textarea></label>
      <p class="at-warn" data-stale ${stale ? '' : 'hidden'} style="margin:0 0 6px">The plan changed after this was written. Check the words.</p>
      <button type="button" class="at-lnk" data-own ${(P().designPage || {}).text ? '' : 'hidden'}>Use the words from the plan</button>
      <b style="font-size:13.5px;display:block;margin-top:8px">Listed on the page</b><ul class="dp-list">${D.list.map(x => `<li>${esc(x)}</li>`).join('') || '<li>No rooms on the plan yet.</li>'}</ul>
      ${photos.length ? `<b style="font-size:13.5px;display:block;margin-bottom:6px">Photos for the customer</b>${photos.map(p => `<div class="dp-ph" data-ph="${esc(p.id)}"><input type="checkbox" aria-label="Put this photo on the page"${p.page ? ' checked' : ''}><img alt="" src="${esc(p.thumb || '')}"><input type="text" maxlength="100" placeholder="Words under it" value="${esc(p.cap || '')}"></div>`).join('')}` : ''}
      ${miss.length ? `<p class="at-warn" style="margin:0 0 12px">Still needs measuring: ${esc(miss.map(x => x.t).join(', '))}. The page leaves it out or says so.</p>` : ''}
      <p class="dp-st" data-st role="status"></p><div class="dp-b" data-b></div></div><div class="dp-f" data-f></div></div>`;
    const $ = q => body.querySelector(q), say = (t, bad) => { const e = $('[data-st]'); e.textContent = t || ''; e.classList.toggle('bad', !!bad); };
    async function draw() { try { const b = await build(); st.html = b.html; st.M = b.M; if (o.isConnected) preview($('[data-f]'), b.html); return b; } catch (e) { say('The page could not be made just now. Check the internet and try again.', true); return null; } }
    /* the job, who may, and what is there already */
    async function state(msg) {
      const B = api(), J = P().crmJob, b = $('[data-b]'); st.cur = null; let s = null; if (B && J && J.pid) { try { s = await B.state(J.pid, P().id); } catch (e) { s = null; } } st.cur = s; const btn = (a, t, pri) => `<button type="button" class="at-b wide${pri ? ' pri' : ''}" data-a="${a}">${t}</button>`;
      if (!J || !J.pid) { b.innerHTML = btn('job', 'Pick the job', 1) + btn('down', 'Download'); say(msg || 'Pick the job or lead to save it there.'); return; }
      if (!s || !s.save) { b.innerHTML = btn('down', 'Download'); say((s && s.why) || 'To save it with the job, open PlanBuilder from the CRM.'); return; }
      const d = s.doc, on = d && d.on; b.innerHTML = btn('save', d ? 'Save again' : 'Save to the ' + (s.place === 'lead' ? 'lead' : 'job'), !d || on) + (d && s.portal ? btn(on ? 'off' : 'on', on ? 'Take off the portal' : 'Put on the portal', !on) : '') + btn('down', 'Download');
      say(msg || (d ? on ? 'The customer sees this page now. Saving again changes what they see.' : 'Saved with ' + s.name + '. Not on the portal yet.' : 'For ' + s.name + '. Saving does not show it to the customer.'));
    }
    const keep = () => { const t = wordsOnly($('[data-t]').value, 80), d = wordsOnly($('[data-d]').value, 600), q = dp(); if (t && t !== D.title) q.title = t; else delete q.title; if (d && d !== D.text) { if (q.text !== d) { q.text = d; q.base = D.text; } } else { delete q.text; delete q.base; } if (!Object.keys(q).length) delete P().designPage; $('[data-own]').hidden = !q.text; $('[data-stale]').hidden = !(q.text && q.base !== D.text); };
    const changed = () => { const e = $('[data-d]'), c = wordsOnly(e.value, 600); keep(); if (c !== e.value.trim()) { if (/\d{3}|@|\$/.test(e.value)) say('Phone numbers, e-mails and prices stay off the page.'); e.value = c; } app.commit('Customer page'); draw(); };
    $('[data-t]').onchange = $('[data-d]').onchange = changed; $('[data-own]').onclick = () => { $('[data-d]').value = D.text; changed(); };
    body.querySelectorAll('.dp-ph').forEach(e => { const p = photos.find(x => x.id === e.dataset.ph), [c, t] = e.querySelectorAll('input'); c.onchange = () => { p.page = c.checked; changed(); }; t.onchange = () => { p.cap = wordsOnly(t.value, 100); if (p.page) changed(); else app.commit('Photo'); }; });
    $('[data-b]').onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b || st.busy) return; const a = b.dataset.a, B = api(), J = P().crmJob; if (a === 'job') return X.pickJob(() => state()); st.busy = true; body.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; }); let msg = '', bad = false;
      try {
        if (a === 'down' || a === 'save') { keep(); const r = await build(); if (a === 'down') { const u = URL.createObjectURL(new Blob([r.html], { type: 'text/html' })), l = document.createElement('a'); l.href = u; l.download = slug(r.M.title) + '.html'; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); msg = 'Downloaded.'; }
          else { say('Saving…'); const x = await B.save({ pid: J.pid, planId: P().id, title: r.M.title, html: r.html }); if (!x || !x.ok) throw new Error(x && x.error || 'it was not saved'); msg = x.on ? 'Saved. The customer sees the new page now.' : 'Saved with the ' + (x.place === 'lead' ? 'lead' : 'job') + '. Not on the portal yet.'; } }
        else { const x = await B.put(J.pid, P().id, a === 'on'); if (!x || !x.ok) throw new Error(x && x.error || 'it was not changed'); msg = a === 'on' ? 'The customer has a 3D design button now.' : 'Taken off the portal. The page is kept.'; }
      } catch (er) { msg = 'That did not work: ' + (er && er.message || er) + '.'; bad = true; }
      st.busy = false; await state(msg); if (bad) say(msg, true);
    };
    await Promise.all([draw(), state()]);
  };
}
