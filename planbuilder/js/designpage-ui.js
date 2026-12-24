// designpage-ui.js — patch ATTICPLAN: the customer page for any PlanBuilder plan. The words are built from the plan (designpage-core.js) and a
// person looks at them; the page is one .html file with its 3D inside. It is saved with the job's documents, and is NOT on the customer's portal
// until a person taps Send (pbsend.js). Saving again takes the place of the earlier page of the same plan (kept, archived). The CRM page
// around PlanBuilder does the saving and checks who may (window._gcDesign3D.pages, tools/portal3d_crm.js). Nobody is texted or e-mailed.
import { pageModel, pageHtml } from './designpage-core.js';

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
  async function build(o = {}) {   /* o (patch PBSIMPLE): { pics: [{src, cap}] pictures of the design, no3d } */
    const [C, A] = await Promise.all([loadCore(), loadParts()]), dp = P().designPage || {}, ph = (o.pics || []).slice();
    for (const p of (P().refPhotos || []).filter(x => x.page)) { const src = app.atticUI && app.atticUI.photoSrc ? await app.atticUI.photoSrc(p) : p.src; if (src) ph.push({ src, cap: p.cap }); }
    const M = pageModel(P(), C, { catalog: app.catalog, photos: ph, no3d: o.no3d }); return { M, html: pageHtml(M, A), dp };
  }
  X.build = build;
  /* the page in the same closed box the customer's portal uses */
  let hear = null;
  function preview(box, html) {
    if (hear) window.removeEventListener('message', hear, true); box.innerHTML = ''; const f = document.createElement('iframe'); f.title = 'Preview of the customer page'; f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); f.setAttribute('referrerpolicy', 'no-referrer');
    hear = e => { if (e.source !== f.contentWindow) return; e.stopImmediatePropagation(); if (e.data && e.data.gc3d === 'ready') f.contentWindow.postMessage({ gc3dHtml: html }, '*'); }; window.addEventListener('message', hear, true); f.src = new URL('design3d-frame.html', root).href; box.append(f);
  }

  X.preview = preview; X.sheet = sheet; X.slug = slug;   /* the one way to send it: pbsend.js (patch PBSIMPLE), which sets X.open */
}
