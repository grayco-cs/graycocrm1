// 📷 Match photo: line the 3D model up with real photos of the building.
//   • Add photos: screenshots from Google Earth / Google Maps (3D or satellite) or your own street and drone photos.
//     They are shrunk and saved with the job (project.refPhotos).
//   • Pick one: it shows over the 3D view (Overlay, with an opacity slider) or beside it (Side by side).
//     Turn the model until it lines up, then "Save this view": the camera is kept with the photo, so picking the photo
//     again lines the model up in one click.
//   • A straight-down (satellite) photo can go to the 2D plan as a picture to trace over (scale it with 📏 Set scale,
//     square it with "Turn picture").
//   • Google Earth / satellite: opens the job address there, to take the screenshots. (PlanBuilder can't pull Google's
//     imagery itself: that needs Google's own app or a paid key.)
//   • 🏠 Guess the inside: once the outside walls are traced over the satellite photo, lay out the rooms a house that
//     shape and size usually has (guessrooms.js). Everything it adds is marked unverified with a plan question.

import { guessInside, clearGuess } from './guessrooms.js';
import { autoFurnish } from './styles.js';
import { autoRoof } from './model.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'ph' + Math.random().toString(36).slice(2, 9);

// Links that open the job address in Google Earth and in Google Maps' satellite view.
export function earthLinks(address) {
  const a = String(address || '').trim();
  if (!a) return null;
  const q = encodeURIComponent(a);
  return { earth: `https://earth.google.com/web/search/${q}`, maps: `https://www.google.com/maps/search/?api=1&query=${q}&basemap=satellite` };
}

function shrink(file, max = 1600) {
  return new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onerror = () => rej(rd.error);
    rd.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('Not a picture'));
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res({ src: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height });
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
}

export function installPhotoMatch(app) {
  const pane = document.getElementById('view-pane');
  if (!pane) return;
  const S = { open: false, cur: null, mode: 'overlay', opacity: 0.5, street: 'bottom', garage: 'none', beds: 0, furnish: true, last: null };
  const photos = () => (app.project.refPhotos = app.project.refPhotos || []);

  // the toolbar button
  const btns = pane.querySelector('.view-btns');
  const btn = document.createElement('button');
  btn.id = 'v-photos'; btn.title = 'Match photo: line the 3D model up with Google Earth, satellite or street photos of the building'; btn.textContent = '📷 Match photo';
  btns.append(btn);

  // the photo over / beside the 3D view
  const ov = document.createElement('div'); ov.id = 'pm-overlay'; ov.hidden = true;
  ov.innerHTML = '<img alt="Reference photo">';
  pane.append(ov);
  const ovImg = ov.querySelector('img');

  // the panel
  const panel = document.createElement('aside'); panel.id = 'pm-panel'; panel.className = 'pm-panel'; panel.hidden = true;
  pane.append(panel);

  const v3 = () => app.view3d;
  function layout() {
    const v = v3(), p = S.cur && photos().find(x => x.id === S.cur);
    ov.hidden = !p;
    ov.classList.toggle('split', !!p && S.mode === 'split');
    if (p) { ovImg.src = p.src; ovImg.style.opacity = S.mode === 'split' ? 1 : S.opacity; }
    if (v) { const sp = p && S.mode === 'split' ? 0.5 : 0; if ((v.splitLeft || 0) !== sp) { v.splitLeft = sp; v.resize(); } }
  }
  function camOf(v) {
    const c = v.camera, t = v.controls.target;
    return { pos: [c.position.x, c.position.y, c.position.z], target: [t.x, t.y, t.z], fov: c.fov || null };
  }
  function lineUp(p, ms = 700) {
    const v = v3(); if (!v || !p.cam) return;
    if (p.cam.fov && v.camera.isPerspectiveCamera && Math.abs(v.camera.fov - p.cam.fov) > 0.01) { v.camera.fov = p.cam.fov; v.camera.updateProjectionMatrix(); }
    const V = v.camera.position.constructor;
    v.flyTo(new V(...p.cam.pos), new V(...p.cam.target), ms);
  }
  function choose(id) {
    S.cur = S.cur === id ? null : id;
    const p = photos().find(x => x.id === S.cur);
    if (p && p.cam) lineUp(p);
    layout(); draw();
  }

  async function add(files) {
    let n = 0;
    for (const f of files) {
      if (!/^image\//.test(f.type)) continue;
      try { const r = await shrink(f); photos().push({ id: uid(), name: f.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Photo', ...r, cam: null }); n++; } catch (e) { /* skip */ }
    }
    if (n) { app.commit(n === 1 ? 'Photo added' : `${n} photos added`); S.cur = photos()[photos().length - 1].id; layout(); }
    draw();
    return n;
  }
  function pick() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
    inp.onchange = () => add([...inp.files]); inp.click();
  }

  function draw() {
    if (!S.open) { panel.hidden = true; return; }
    panel.hidden = false;
    const P = app.project, list = photos(), p = list.find(x => x.id === S.cur), links = earthLinks(P.address);
    panel.innerHTML = `
      <div class="pm-head"><b>Match photo</b><button class="pm-x" id="pm-close" aria-label="Close">×</button></div>
      <p class="pm-hint">Add screenshots from Google Earth or Maps, or your own photos of the building. Pick one, turn the model until it lines up, then save the view.</p>
      <div class="pm-links">${links
        ? `<a class="btn small" href="${esc(links.earth)}" target="_blank" rel="noopener">🌍 Google Earth</a><a class="btn small" href="${esc(links.maps)}" target="_blank" rel="noopener">🛰 Satellite map</a>`
        : '<span class="pm-hint">Put the job address on the Project panel to open it in Google Earth.</span>'}</div>
      <div class="pm-drop" id="pm-drop" tabindex="0">＋ Add photos <small>or drop them here</small></div>
      <div class="pm-list">${list.map(x => `<button class="pm-thumb${x.id === S.cur ? ' on' : ''}" data-id="${esc(x.id)}" title="${esc(x.name)}"><img src="${x.src}" alt=""><span>${esc(x.name)}</span>${x.cam ? '<i title="View saved">✓</i>' : ''}</button>`).join('') || '<p class="pm-hint">No photos yet.</p>'}</div>
      ${p ? `
      <div class="pm-seg" role="group" aria-label="Show"><button data-m="overlay" aria-pressed="${S.mode === 'overlay'}">Overlay</button><button data-m="split" aria-pressed="${S.mode === 'split'}">Side by side</button></div>
      ${S.mode === 'overlay' ? `<label class="pm-row">Photo<input type="range" id="pm-op" min="0.1" max="1" step="0.05" value="${S.opacity}"></label>` : ''}
      <div class="pm-btns">
        <button class="btn small primary" id="pm-save">${p.cam ? 'Save this view again' : 'Save this view'}</button>
        ${p.cam ? '<button class="btn small" id="pm-go">Line up</button>' : ''}
        <button class="btn small" id="pm-plan" title="For a straight-down satellite photo: trace over it on the 2D plan">Use on 2D plan</button>
        <button class="btn small danger" id="pm-del">Remove</button>
      </div>
      <p class="pm-hint">${p.cam ? 'The model lines up to this photo when you pick it.' : 'Turn and zoom the model (drag, scroll) until it sits over the photo, then save the view.'}</p>` : ''}
      <div class="pm-guess">
        <b>🏠 Guess the inside</b>
        <p class="pm-hint">Trace the outside walls over the satellite photo on the 2D plan, then let PlanBuilder lay out the rooms a house this shape and size usually has. It is a guess: every room is marked to check on site.</p>
        <label class="pm-row">Street side<select id="pm-street">${[['bottom', 'Bottom of the plan'], ['top', 'Top of the plan'], ['left', 'Left of the plan'], ['right', 'Right of the plan']].map(([v, t]) => `<option value="${v}"${S.street === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="pm-row">Garage<select id="pm-garage">${[['none', 'No garage'], ['left', 'On the left (from the street)'], ['right', 'On the right (from the street)']].map(([v, t]) => `<option value="${v}"${S.garage === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="pm-row">Bedrooms<select id="pm-beds">${[[0, 'By the size'], [2, '2'], [3, '3'], [4, '4'], [5, '5']].map(([v, t]) => `<option value="${v}"${S.beds === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="pm-chk"><input type="checkbox" id="pm-furn"${S.furnish ? ' checked' : ''}> Furnish the rooms</label>
        <div class="pm-btns"><button class="btn small primary" id="pm-guess">Guess the rooms</button>${app.level && app.level.rooms.some(r => r.guess) ? '<button class="btn small" id="pm-unguess">Take the guess out</button>' : ''}</div>
        ${S.last ? `<p class="pm-hint" id="pm-guess-msg">${esc(S.last)}</p>` : ''}
      </div>`;
    panel.querySelector('#pm-close').onclick = () => toggle(false);
    const drop = panel.querySelector('#pm-drop');
    drop.onclick = pick; drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); add([...(e.dataTransfer.files || [])]); };
    panel.querySelectorAll('.pm-thumb').forEach(b => { b.onclick = () => choose(b.dataset.id); });
    panel.querySelector('#pm-street').onchange = e => { S.street = e.target.value; };
    panel.querySelector('#pm-garage').onchange = e => { S.garage = e.target.value; };
    panel.querySelector('#pm-beds').onchange = e => { S.beds = +e.target.value; };
    panel.querySelector('#pm-furn').onchange = e => { S.furnish = e.target.checked; };
    panel.querySelector('#pm-guess').onclick = () => guess();
    const ug = panel.querySelector('#pm-unguess'); if (ug) ug.onclick = () => unguess();
    if (!p) return;
    panel.querySelectorAll('.pm-seg button').forEach(b => { b.onclick = () => { S.mode = b.dataset.m; layout(); draw(); }; });
    const op = panel.querySelector('#pm-op'); if (op) op.oninput = () => { S.opacity = +op.value; layout(); };
    panel.querySelector('#pm-save').onclick = () => { const v = v3(); if (!v) return; p.cam = camOf(v); app.commit('Photo view saved'); app.toast('View saved with this photo.'); draw(); };
    const go = panel.querySelector('#pm-go'); if (go) go.onclick = () => lineUp(p);
    panel.querySelector('#pm-plan').onclick = () => {
      const L = app.level;
      L.underlay = { src: p.src, x: 0, y: 0, scale: 0.05, opacity: 0.5, rot: 0 };
      app.commit('Photo on the 2D plan');
      toggle(false);
      app.setView && app.setView('plan');
      app.toast('The photo is on the 2D plan. In This level: 📏 Set scale (click both ends of a known length), Turn picture to square it, ✥ Move picture to line it up.');
    };
    panel.querySelector('#pm-del').onclick = () => {
      app.project.refPhotos = photos().filter(x => x.id !== p.id); S.cur = null; app.commit('Photo removed'); layout(); draw();
    };
  }

  // ---------- 🏠 guess the inside ----------
  const qid = L => 'guess-' + L.id;
  function guess() {
    const P = app.project, L = app.level; if (!L) return null;
    const had = L.items.filter(it => it.guess).map(it => it.id);
    L.items = L.items.filter(it => !it.guess);
    const r = guessInside(L, { street: S.street, garage: S.garage, bedrooms: S.beds, catalog: app.catalog, questionId: qid(L) });
    if (!r.ok) { if (had.length) app.commit('Guess taken out'); S.last = r.why; app.toast(r.why); draw(); return r; }
    // the plan question that keeps it marked "check on site" (2D, 3D and the estimate) until someone answers it
    P.planQuestions = (P.planQuestions || []).filter(q => q.id !== qid(L));
    P.planQuestions.push({ id: qid(L), kind: 'guess', sheet: '', text: `${L.name || 'This floor'}: the rooms, inside walls, doors, windows (and the roof, if it had none) were GUESSED from the outside of the house (Google Earth). Walk it and fix the plan, then mark it checked.`, choices: [{ label: 'Checked on site', value: 'checked' }] });
    if (!(P.roofs || []).some(x => x.levelId === L.id) && L === P.levels[P.levels.length - 1]) { try { const rf = autoRoof(P, L); if (rf) rf.guess = true; } catch (e) { console.warn(e); } }   // no roof yet: a plain one over the outline
    let n = 0;
    if (S.furnish) {
      const before = new Set(L.items.map(it => it.id));
      try { n = autoFurnish(L, r.rooms.filter(x => !x.garage), P.style || 'farmhouse', app.catalog); } catch (e) { console.warn(e); }
      L.items.forEach(it => { if (!before.has(it.id)) it.guess = true; });
    }
    const rooms = r.rooms.filter(x => !x.garage).length;
    S.last = `Guessed ${rooms} rooms with ${r.bedrooms} bedroom${r.bedrooms === 1 ? '' : 's'} in about ${r.sf.toLocaleString()} SF${n ? `, furnished with ${n} pieces` : ''}. ${r.notes.join(' ')}`.trim();
    app.commit(`Rooms guessed from the outside (${r.bedrooms} bedrooms)`);
    app.toast(S.last);
    draw();
    return r;
  }
  function unguess() {
    const P = app.project, L = app.level; if (!L) return;
    clearGuess(L); L.items = L.items.filter(it => !it.guess);
    P.roofs = (P.roofs || []).filter(x => !x.guess);
    P.planQuestions = (P.planQuestions || []).filter(q => q.id !== qid(L));
    S.last = null; app.commit('Guess taken out'); draw();
  }

  function toggle(on) {
    S.open = on == null ? !S.open : !!on;
    btn.classList.toggle('on', S.open);
    if (!S.open) { S.cur = null; layout(); }
    draw();
  }
  btn.addEventListener('click', () => toggle());
  // drop a photo straight onto the 3D view while the panel is open
  pane.addEventListener('dragover', e => { if (S.open && [...(e.dataTransfer.items || [])].some(i => i.kind === 'file')) e.preventDefault(); });
  pane.addEventListener('drop', e => { if (!S.open) return; const f = [...(e.dataTransfer.files || [])]; if (f.length) { e.preventDefault(); add(f); } });

  // a different job: close the photo
  app.photoMatchReset = () => { S.cur = null; layout(); draw(); };
  app.photoMatch = { add, choose, toggle, state: S, lineUp, guess, unguess };
}
