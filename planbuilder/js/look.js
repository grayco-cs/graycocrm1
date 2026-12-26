// patch PHONELIGHT (owner 12/23: "We can show the 3D rendering, just that, and be active with it once it's built, but we can't build on the app part").
// ?look=1: the finished model only — turn, zoom, walk. No tools, no prices, nothing is saved or sent. The CRM's 🧊 View the 3D on a phone opens this.
export const LOOK = (() => { try { return /[?&]look=1(&|$)/.test(location.search); } catch (e) { return false; } })();

const CSS = `
body.pb-look{overflow:hidden}
body.pb-look #view-pane{position:fixed!important;inset:0!important;width:auto!important;height:auto!important;z-index:2147480000;display:block!important;animation:none}
body.pb-look #view-pane>*:not(canvas){display:none!important}
body.pb-look .topbar,body.pb-look .left,body.pb-look .right,body.pb-look .toast,body.pb-look footer.status,body.pb-look #walk-pad,body.pb-look #walk-hud{display:none!important}
.look-bar{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147480010;display:flex;gap:8px;font-family:Inter,system-ui,sans-serif}
.look-bar button{min-height:48px;min-width:92px;padding:0 14px;border:0;border-radius:24px;background:rgba(17,17,19,.86);color:#fff;font:700 16px Inter,system-ui,sans-serif;touch-action:manipulation}
.look-bar button[aria-pressed="true"]{background:#fff;color:#111}
.look-pad{position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147480010;display:grid;grid-template-columns:repeat(3,64px);gap:8px;user-select:none;-webkit-user-select:none;touch-action:none}
.look-pad[hidden]{display:none}
.look-pad button{height:56px;border:0;border-radius:14px;background:rgba(17,17,19,.78);color:#fff;font-size:22px;touch-action:none}
.look-msg{position:fixed;inset:0;z-index:2147480020;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:#f4f4f2;color:#222;font:600 17px/1.5 Inter,system-ui,sans-serif}`;
function css() { if (document.getElementById('look-css')) return; const s = document.createElement('style'); s.id = 'look-css'; s.textContent = CSS; document.head.append(s); }

const LOGO = "<div class=\"gclogo\" role=\"img\" aria-label=\"GrayCo\"><style>.gclogo{position:relative;width:100%;aspect-ratio:728/266}.gclogo i,.gclogo b{position:absolute;inset:0;display:block;margin:0;font-style:normal}.gclogo svg{position:absolute;inset:0;width:100%;height:100%;display:block}.gclogo .gclr{overflow:hidden;animation:gclr 3s cubic-bezier(.6,.05,.25,1) infinite both;will-change:transform,opacity}.gclogo .gclr b{animation:gclb 3s cubic-bezier(.6,.05,.25,1) infinite both;will-change:transform}.gclogo .gcll{clip-path:inset(0 0 1.7% 0);animation:gcll 3s ease-out infinite both;will-change:transform,opacity}@keyframes gclr{0%{transform:translateX(-100%);opacity:1}22%,78%{transform:none;opacity:1}88%,100%{transform:none;opacity:0}}@keyframes gclb{0%{transform:translateX(100%)}22%,100%{transform:none}}@keyframes gcll{0%{opacity:0;transform:translateY(7%)}12%,70%{opacity:1;transform:none}80%,100%{opacity:0;transform:none}}@media(prefers-reduced-motion:reduce){.gclogo .gclr,.gclogo .gclr b,.gclogo .gcll{animation:none}}<\/style><i class=\"gclr\" style=\"animation-delay:0s\"><b style=\"animation-delay:0s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M82.5 158.5 317 8 550 158.5\"/><\/svg><\/b><\/i><i class=\"gclr\" style=\"animation-delay:0.25s\"><b style=\"animation-delay:0.25s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M163.2 105V38.6H205.6V74\"/><\/svg><\/b><\/i><i class=\"gclr\" style=\"animation-delay:0.18s\"><b style=\"animation-delay:0.18s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M368.5 41 416 10.8 637 155.5\"/><\/svg><\/b><\/i><i class=\"gcll\" style=\"animation-delay:0.20s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M100.4 199.5V199A20.7 20.7 0 0 0 79.7 178.3H28.2A20.7 20.7 0 0 0 7.5 199V233.4A20.7 20.7 0 0 0 28.2 254.1H79.7A20.7 20.7 0 0 0 100.4 233.4V220.3H54\"/><\/svg><\/i><i class=\"gcll\" style=\"animation-delay:0.26s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M132.4 259.6V178.3H209.5A16 16 0 0 1 225.5 194.3V205.7A16 16 0 0 1 209.5 221.7H132.4M209.5 221.7A16 16 0 0 1 225.5 237.7V259.6\"/><\/svg><\/i><i class=\"gcll\" style=\"animation-delay:0.32s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M244.4 265.6 308.8 168M361.4 265.6 296.6 168M271 234.2H334\"/><\/svg><\/i><i class=\"gcll\" style=\"animation-delay:0.38s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M369 167.4 424.6 214 480 167.4M424.6 212V259.6\"/><\/svg><\/i><i class=\"gcll\" style=\"animation-delay:0.44s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M591 199.5V199A20.7 20.7 0 0 0 570.3 178.3H518.5A20.7 20.7 0 0 0 497.8 199V233.4A20.7 20.7 0 0 0 518.5 254.1H570.3A20.7 20.7 0 0 0 591 233.4V232.4\"/><\/svg><\/i><i class=\"gcll\" style=\"animation-delay:0.50s\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-4 -2 728 266\" fill=\"none\" stroke=\"#23272e\" stroke-width=\"10.6\"><path d=\"M666 178.3H640.4A20.7 20.7 0 0 0 619.7 199V233.4A20.7 20.7 0 0 0 640.4 254.1H691.9A20.7 20.7 0 0 0 712.6 233.4V199A20.7 20.7 0 0 0 691.9 178.3H666\"/><\/svg><\/i><\/div>";   // patch GCLOAD: tools/logo_loading.mjs
export function lookSay(t) {
  css(); document.querySelectorAll('.look-msg').forEach(x => x.remove()); if (!t) return;
  const d = document.createElement('div'); d.className = 'look-msg'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d);
  if (/^Opening/.test(t)) { d.textContent = ''; const l = document.createElement('div'), w = document.createElement('p'); l.style.width = 'min(280px,66vw)'; l.innerHTML = LOGO; w.style.cssText = 'margin:24px 0 0'; w.textContent = t; l.append(w); d.append(l); }   // patch GCLOAD
}
/** The bar under the model. a: { walk(on), reset(), key(code, down) } */
export function lookBar(a) {
  css(); const bar = document.createElement('div'), pad = document.createElement('div'); bar.className = 'look-bar'; pad.className = 'look-pad'; pad.hidden = true;
  bar.innerHTML = '<button type="button" data-look="turn" aria-pressed="true">🔄 Turn</button><button type="button" data-look="walk" aria-pressed="false">🚶 Walk</button><button type="button" data-look="reset">⤢ Whole</button>';
  pad.innerHTML = '<button data-k="ArrowLeft" aria-label="Turn left">⟲</button><button data-k="KeyW" aria-label="Forward">▲</button><button data-k="ArrowRight" aria-label="Turn right">⟳</button><span></span><button data-k="KeyS" aria-label="Back">▼</button><span></span>';
  const set = on => { a.walk(on); pad.hidden = !on; bar.querySelector('[data-look=turn]').setAttribute('aria-pressed', String(!on)); bar.querySelector('[data-look=walk]').setAttribute('aria-pressed', String(on)); };
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.look; if (k === 'walk') set(true); else { set(false); if (k === 'reset') a.reset(); } });
  pad.querySelectorAll('button').forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); a.key(b.dataset.k, true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => a.key(b.dataset.k, false)));
  });
  document.body.append(pad, bar); return { bar, pad };
}

/* PlanBuilder's own drawing (js/app.js): the job's newest plan, 3D only */
export async function lookApp(app) {
  document.body.classList.add('pb-look'); lookSay('');
  await app.setView('3d');
  const v = app.view3d; if (!v) { lookSay('The 3D could not open on this phone. It opens on the computer.'); return; }
  document.body.append(document.getElementById('view-pane'));   // out of the editor's layout: the whole screen
  v.opts.present = true; if (v._applyLook) v._applyLook(); v.resize(); v.rebuild(); v.fit();
  window.addEventListener('resize', () => v.resize());
  lookBar({ walk: on => { if (!!v.walk !== on) v.toggleWalk(on); }, reset: () => v.setPreset('iso'), key: (k, d) => { if (d) v._keys.add(k); else v._keys.delete(k); } });
  window.__look = { v };
}

/* the ⚡ auto takeoff's model (js/trade3d.js): the same bar; walking is done here (it has no walk of its own) */
export function lookTrade(v, project) {
  document.body.classList.add('pb-look');
  v.pick = () => null; v.hover = () => {};   // a tap opens no card: a look, not the takeoff
  const L0 = (project.levels || [])[0] || {}, eye = (+L0.elevation || 0) + 5.4, keys = new Set(), dom = v.renderer.domElement;
  let on = false, yaw = 0, pitch = 0, raf = 0, last = null;
  const step = () => {
    raf = 0; if (!on) return;
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), t = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0), c = v.camera;
    yaw += t * 0.03; c.position.x -= Math.sin(yaw) * f * 0.2; c.position.z -= Math.cos(yaw) * f * 0.2; c.position.y = eye;
    c.rotation.set(pitch, yaw, 0, 'YXZ'); v.renderer.render(v.scene, c); raf = requestAnimationFrame(step);
  };
  dom.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; });
  dom.addEventListener('pointermove', e => { if (!on || !last) return; yaw += (e.clientX - last[0]) * 0.005; pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - last[1]) * 0.004)); last = [e.clientX, e.clientY]; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => dom.addEventListener(k, () => { last = null; }));
  const render = v.render.bind(v); v.render = () => { if (!on) render(); };   // while walking, only the walk draws
  const area = r => Math.abs((r.points || []).reduce((s, p, i, A) => { const q = A[(i + 1) % A.length]; return s + p.x * q.y - q.x * p.y; }, 0));
  const start = () => { const r = (L0.rooms || []).filter(x => x.points && x.points.length > 2 && !x.outdoor).sort((a, b) => area(b) - area(a))[0]; if (!r) return { x: v.center.x, z: v.center.z }; return { x: r.points.reduce((s, p) => s + p.x, 0) / r.points.length, z: r.points.reduce((s, p) => s + p.y, 0) / r.points.length }; };
  lookBar({
    walk: w => { if (w === on) return; on = w; v.controls.enabled = !w; v._fly = null; if (w) { const p = start(); yaw = 0; pitch = -0.03; v.camera.near = 0.1; v.camera.fov = 62; v.camera.updateProjectionMatrix(); v.camera.position.set(p.x, eye, p.z); if (!raf) step(); } else { keys.clear(); v.camera.near = 0.5; v.camera.fov = 38; v.camera.updateProjectionMatrix(); v.camera.rotation.order = 'XYZ'; v.view('iso'); } },
    reset: () => v.view('iso'), key: (k, d) => { if (d) keys.add(k); else keys.delete(k); }
  });
  v.view('iso'); window.__look = { v, get walking() { return on; }, get pos() { return v.camera.position.toArray(); } };
}
