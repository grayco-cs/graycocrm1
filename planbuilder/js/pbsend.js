// pbsend.js — patch PBSIMPLE: the ONE way to send a design to a customer (owner 12/24: "I have a couple different options how we want to send the
// rendering or pan builder 3d design"). "Send to customer" is the same button everywhere; it opens one short step: what they will see, what to send,
// where it goes, a note, Send. The rules are the ones that were there: the CRM page around PlanBuilder saves it with the job and says who may put it
// on that customer's portal (window._gcDesign3D.pages: the job's PM, the office, an admin; never an APM); no price, quantity, phone or e-mail goes out
// (designpage-core.js wordsOnly / forCustomer); one job at a time; nobody is texted or e-mailed by it. Someone from the website design tool has no
// portal yet: finished pictures go to their own design page, and no portal is made.
import { design, wordsOnly } from './designpage-core.js';
import { noSizesOut } from './takeoff.js';
import { needs } from './attic-core.js';
import { hasRooms } from './room-core.js';
import { bridge } from './ebsync.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
#dp-sheet{color-scheme:light}#dp-sheet .pbe-in{max-width:1120px;display:flex;flex-direction:column;padding-bottom:0}#dp-sheet .pbe-body{flex:1;min-height:0}
.sd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,380px);gap:22px;padding:16px 0 18px;height:100%}
.sd-v{position:relative;border:1px solid #d1d5db;border-radius:14px;overflow:hidden;background:#f4f6fb;min-height:300px}.sd-v .sd-3{position:absolute;left:12px;right:12px;bottom:12px;min-height:44px;border:0;border-radius:10px;background:#111827;color:#fff;font:600 14px inherit;font-family:inherit;cursor:pointer}.sd-v iframe{width:100%;height:100%;border:0;display:block}.sd-v .w{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#6b7280;font-size:14px}
.sd-f{overflow-y:auto;padding-right:2px;display:flex;flex-direction:column;gap:14px}.sd-f h4{margin:0 0 6px;font-size:15px}
.sd-k{display:flex;gap:11px;align-items:flex-start;padding:9px 11px;border:1px solid #d1d5db;border-radius:11px;margin-bottom:6px;cursor:pointer;font-size:15px;line-height:1.3}.sd-k:has(input:checked){border-color:#b45309;background:#fffbeb}.sd-k input{accent-color:#b45309;margin-top:0}
.pbe-ov .sd-k input[type=radio]{width:20px;min-height:20px;height:20px;flex:0 0 20px}.sd-k b{font-weight:700;display:block}.sd-k small{display:block;color:#4b5563;font-size:13px}.sd-go{width:100%;background:none;color:inherit;font:inherit;text-align:left;justify-content:space-between}.sd-go::after{content:"";width:8px;height:8px;border-right:2px solid #6b7280;border-top:2px solid #6b7280;transform:rotate(45deg);align-self:center;margin-right:4px}.sd-k[aria-disabled=true]{opacity:.6;cursor:default}
.pbe-ov .sd textarea{min-height:64px;resize:vertical}.pbe-ov .sd details textarea{min-height:110px}.sd summary{cursor:pointer;font-weight:700;font-size:14.5px;min-height:40px;display:flex;align-items:center;color:#78350f}.sd details label{display:block;font-weight:600;font-size:13.5px;margin-bottom:10px}.sd details label>span{display:block;margin-bottom:4px}
.dp-list{font-size:14px;color:#374151;padding-left:18px;margin:4px 0 12px}.dp-ph{display:grid;grid-template-columns:22px 60px 1fr;gap:9px;align-items:center;margin-bottom:8px}.dp-ph img{width:60px;height:46px;object-fit:cover;border-radius:7px}.dp-ph input[type=checkbox]{accent-color:#b45309}
.sd-b{position:sticky;bottom:0;background:#fff;border-top:1px solid #e5e7eb;margin:auto 0 0;padding:12px 0 calc(12px + env(safe-area-inset-bottom,0px))}.sd-b .r{display:flex;gap:8px;flex-wrap:wrap}.sd-b .pbe-b{flex:1 1 auto}.sd-b .pbe-b.pri{flex:2 1 170px}
.dp-st{font-size:14px;margin:0 0 9px;color:#374151;line-height:1.4}.dp-st.bad{color:#b91c1c}.dp-st.ok{color:#166534;font-weight:600}.sd-lk{display:flex;gap:8px;margin-top:8px}.sd-lk input{flex:1;font-size:14px!important;min-height:44px}.sd-lk button{flex:0 0 auto;min-height:44px}
@media (max-width:820px){.sd{grid-template-columns:minmax(0,1fr);height:auto;gap:14px;padding-bottom:0}.sd-v{height:34dvh;min-height:220px}.sd-f{overflow:visible}.sd-b{margin:0 -16px;padding-left:16px;padding-right:16px}}`;
const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return t.length + '.' + h.toString(36); };
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/* a picture small enough to travel: JPEG, at most `w` wide */
export async function jpeg(src, w = 1400, q = 0.84) { const i = await load(src), k = Math.min(1, w / i.width), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }

/* pictures → one PDF, a letter page on its side for each (no library: a JPEG goes into a PDF as it is) */
export function pdfOf(pages) {
  const enc = new TextEncoder(), parts = [], at = []; let n = 0; const add = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); n += u.length; }, obj = (i, b) => { at[i] = n; add(`${i} 0 obj\n`); (Array.isArray(b) ? b : [b]).forEach(add); add('\nendobj\n'); };
  add('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'); const N = pages.length, W = 792, H = 612; obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => { const a = 3 + i * 3, raw = Uint8Array.from(atob(p.src.split(',')[1]), c => c.charCodeAt(0)), k = Math.min(W / p.w, H / p.h), w = p.w * k, h = p.h * k, s = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W - w) / 2).toFixed(2)} ${((H - h) / 2).toFixed(2)} cm /I Do Q`;
    obj(a, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${a + 1} 0 R >> >> /Contents ${a + 2} 0 R >>`); obj(a + 1, [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${raw.length} >>\nstream\n`, raw, '\nendstream']); obj(a + 2, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  const x = n, last = 2 + N * 3; add(`xref\n0 ${last + 1}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${last + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`); return new Blob(parts, { type: 'application/pdf' });
}

export function installSend(app) {
  const X = app.designPage; if (!X) return; document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const P = () => app.project, S = app.sendStep = {}, api = () => app.atticUI && app.atticUI.api ? app.atticUI.api() : null, slots = w => app.frame ? app.frame.slots(w) : [];
  const drawn = () => P().levels.some(l => (l.walls || []).length || (l.rooms || []).length || (l.items || []).length);

  /* the pictures: finished photo pictures when there are some, else stills from the 3D as it is */
  S.pictures = async () => {
    const out = []; for (const s of slots('photo')) { if (s.list) { try { for (const p of await s.list(app) || []) out.push({ src: await jpeg(p.src, 1600), cap: wordsOnly(p.cap || '', 100), real: true }); } catch (e) { /* the 3D ones do */ } } } if (out.length) return out.slice(0, 6);
    const v = await app.load3D(); if (!v) return []; if (app.frame) app.frame.stop(); const pane = document.getElementById('view-pane'); if (v.walk) return [{ src: await jpeg(v.screenshot()), cap: '' }];
    /* one picture at a time, with a breath in between: the step is on the screen at once and its buttons answer */
    const o = hasRooms(P()) ? ['iso', 'front', 'back'] : ['iso', 'front'], me = P(), L = [], breath = () => new Promise(r => setTimeout(r, 30)); await breath();
    const take = names => { const cam = v.camera.position.clone(), tg = v.controls.target.clone(), had = !!app._fitted3d, off = pane.hidden, vis = v.visible; v.hold(); try { if (off) { pane.hidden = false; v.visible = true; v.resize(); } } finally { v.release(false); }
      try { L.push(...v.shots(names)); v.hold(); try { if (had) { v.camera.position.copy(cam); v.controls.target.copy(tg); v.controls.update(); } else v.fit(); } finally { v.release(!off); } } finally { if (off) { pane.hidden = true; v.visible = vis; } } };
    const yard = !v.realLook && !v.opts.studio && !v.opts.holo; v._presentShot = v._presentShot || yard;
    try { v.hold(); try { await v.warm(); v.rebuild(); await breath(); await v.ready(); } finally { v.release(false); }
      for (const n of o) { if (P() !== me || v.walk || v._anim) break; take([n]); await breath(); } } finally { if (yard) { v._presentShot = false; if (v.visible) { v.hold(); try { v.rebuild(); } finally { v.release(); } } } } app.plan.resize();
    const seen = new Set(); for (const src of L) { const k = hash(src); if (seen.has(k)) continue; seen.add(k); out.push({ src: await jpeg(src), cap: '' }); } return out;
  };
  /* the floor plan, a page a floor, with our name on it. The picture under a drawing (someone else's plan) stays off it. */
  S.planPages = async () => {
    const lv = app.level, out = [], logo = await load(new URL('../img/grayco-logo-navy.png', import.meta.url).href).catch(() => null), title = wordsOnly((P().designPage || {}).title || design(P(), app.catalog).title, 80);
    for (const L of P().levels.filter(l => (l.walls || []).length || (l.rooms || []).length)) {
      const u = L.underlay, uh = u && u.hidden; if (u) u.hidden = true; app.level = L; let img; try { img = await load(app.plan.snapshot(2000, 1290, 'send')); } finally { if (u) { if (uh === undefined) delete u.hidden; else u.hidden = uh; } }
      const c = document.createElement('canvas'); c.width = 2200; c.height = 1700; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2200, 1700); if (logo) { const h = 130; x.drawImage(logo, 100, 70, logo.width * h / logo.height, h); }
      x.fillStyle = '#12161b'; x.textAlign = 'right'; x.font = '700 46px Inter, Arial, sans-serif'; x.fillText(title, 2100, 130, 1300); x.font = '400 32px Inter, Arial, sans-serif'; x.fillStyle = '#4b5563'; x.fillText(wordsOnly(L.name, 60) + ' floor plan'.replace(/^ floor/, /floor/i.test(L.name) ? '' : ' floor'), 2100, 180); x.fillRect(100, 225, 2000, 2); x.drawImage(img, 100, 250); x.textAlign = 'left'; x.font = '400 26px Inter, Arial, sans-serif'; x.fillText('This is a design. Sizes are measured on site before anything is ordered. GrayCo Construction Services', 100, 1630);
      out.push({ src: c.toDataURL('image/jpeg', 0.86), w: 2200, h: 1700, name: L.name });
    }
    app.level = lv; app.plan.draw(); return out;
  };
  /* More → Downloads → Customer page: the same page as a file */
  S.download = async () => { if (!drawn()) { app.toast('Draw or open a plan first.'); return; } app.toast('Making the page…'); try { const pics = await S.pictures(), r = await X.build({ pics }), u = URL.createObjectURL(new Blob([r.html], { type: 'text/html' })), l = document.createElement('a'); l.href = u; l.download = X.slug(r.M.title) + '.html'; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); app.toast('Downloaded. Open it on any phone or computer.'); } catch (e) { app.toast('The page could not be made just now. Check the internet and try again.', 5000); } };

  /* may this person put things on this job's portal? (no job yet: by role) */
  S.may = async role => { const B = api(), J = P().crmJob; if (!B) return false; if (!J || !J.pid) return /^(admin|office|pm)$/.test(role || ''); try { const s = await B.state(J.pid, P().id); return !!(s && s.portal); } catch (e) { return false; } };

  S.open = X.open = async (o = {}) => {
    if (!drawn()) { app.toast(P().attic ? 'First the size of the main attic.' : 'Draw or open a plan first.'); return; }
    if (app.frame) app.frame.more(false); if (app.hasJob && !app.hasJob.need('send it')) return;   /* patch PLANHASJOB */
    if (o.video) S.video = { ...o.video, plan: P().id }; if (S.video && S.video.plan !== P().id) S.video = null;
    const D = design(P(), app.catalog), { o: ov, body } = X.sheet('dp-sheet', 'Send to customer'), dp0 = P().designPage || {}, photos = P().refPhotos || [], wait = [...new Set(P().levels.filter(noSizesOut).map(L => 'sheet ' + ((L.wallsRead && L.wallsRead.sheet) || (L.planSrc && L.planSrc.sheet) || L.name)))], miss = P().attic ? needs(P()) : [], rooms = (() => { try { return hasRooms(P()); } catch (e) { return false; } })();
    const st = { s: null, busy: false, pics: null, html: '', M: null, saved: '', place: 'portal', done: false, tick: { d3: true, pics: true, pdf: P().levels.some(l => (l.walls || []).length || (l.rooms || []).length), choose: rooms, video: !!S.video } }, T = st.tick, stale = dp0.text && dp0.base !== D.text;
    const row = (k, name, note, off) => `<label class="sd-k"${off ? ' aria-disabled="true"' : ''}><input type="checkbox" data-p="${k}"${T[k] && !off ? ' checked' : ''}${off ? ' disabled' : ''}><span><b>${name}</b>${note ? `<small data-n="${k}">${note}</small>` : ''}</span></label>`, extra = slots('send').filter(x => x.build), goes = slots('send').filter(x => !x.build && x.go); extra.forEach(x => { T['x:' + x.id] = x.on !== false; });
    body.innerHTML = `<div class="sd"><div class="sd-v" data-f><div class="w">Making the preview…</div></div><div class="sd-f">
      ${wait.length ? `<p class="at-warn" data-wait style="margin:0">Sizes stay off: nobody has checked the walls of ${esc(wait.join(', '))} yet. <button type="button" class="at-lnk" data-check>Check the walls</button></p>` : ''}
      <section data-what><h4>What to send</h4>${row('d3', '3D walk-around', 'They turn it, look inside and stand in the rooms')}${row('pics', slots('photo').length ? 'Photo-quality pictures' : 'Pictures of the design', 'Taking them from the 3D…')}${row('pdf', 'Floor plan (PDF)', 'To print or save, with our name on it')}${rooms ? row('choose', 'Choices they can pick', 'Colors and styles. You see what they sent') : ''}${extra.map(x => row('x:' + esc(x.id), esc(x.label), esc(x.note || ''))).join('')}${goes.map(x => `<button type="button" class="sd-k sd-go" data-go="${esc(x.id)}"><span><b>${esc(x.label)}</b><small>${esc(x.note || '')}</small></span></button>`).join('')}${S.video ? row('video', 'Walk-through video', 'The one you just recorded') : ''}</section>
      <section data-where><h4>Where it goes</h4><div data-w></div></section>
      <section><h4><label for="sd-note">A note (if you like)</label></h4><textarea id="sd-note" data-note maxlength="300" rows="2" placeholder="Here is the kitchen we talked about.">${esc(dp0.note || '')}</textarea></section>
      <details><summary>Change the words and photos</summary>
        <label><span>Title</span><input type="text" data-t maxlength="80" value="${esc(dp0.title || D.title)}"></label>${(P().looks || []).length > 1 ? `<p class="pbe-note" style="margin:0 0 8px">The customer can flip between ${esc(P().looks.map(k => k.name).join(', '))}, as you saved them.</p>` : ''}
        <label style="margin-bottom:4px"><span>Description</span><textarea data-d maxlength="600">${esc(dp0.text || D.text)}</textarea></label><p class="at-warn" data-stale ${stale ? '' : 'hidden'} style="margin:0 0 6px">The plan changed after this was written. Check the words.</p><button type="button" class="at-lnk" data-own ${dp0.text ? '' : 'hidden'}>Use the words from the plan</button>
        <b style="font-size:13.5px;display:block;margin-top:8px">Listed on the page</b><ul class="dp-list">${D.list.map(x => `<li>${esc(x)}</li>`).join('') || '<li>No rooms on the plan yet.</li>'}</ul>
        ${photos.length ? `<b style="font-size:13.5px;display:block;margin-bottom:6px">Photos for the customer</b>${photos.map(p => `<div class="dp-ph" data-ph="${esc(p.id)}"><input type="checkbox" aria-label="Put this photo on the page"${p.page ? ' checked' : ''}><img alt="" src="${esc(p.thumb || '')}"><input type="text" maxlength="100" placeholder="Words under it" value="${esc(p.cap || '')}"></div>`).join('')}` : ''}</details>
      ${miss.length ? `<p class="at-warn" style="margin:0">Still needs measuring: ${esc(miss.map(x => x.t).join(', '))}. The page leaves it out or says so.</p>` : ''}
      <div class="sd-b"><p class="dp-st" data-st role="status"></p><div class="r" data-b></div></div></div></div>`;
    const $ = q => body.querySelector(q), $$ = q => [...body.querySelectorAll(q)], say = (t, k) => { const e = $('[data-st]'); if (!e) return; e.textContent = t || ''; e.classList.toggle('bad', k === 'bad'); e.classList.toggle('ok', k === 'ok'); };
    const alive = () => ov.isConnected, note = (k, t) => { const e = $(`[data-n="${k}"]`); if (e) e.textContent = t; };
    /* a phone or a weak computer would draw a second 3D next to its own: there the preview shows the pictures, and the 3D when they ask for it */
    let nth = 0, full = false; const lite = () => !full && T.d3 && T.pics && (st.pics || []).length && ((app.view3d ? app.view3d.quality === 'low' : (navigator.hardwareConcurrency || 8) <= 4) || matchMedia('(pointer: coarse)').matches);
    async function draw() { const me = ++nth, l = lite(); try { const b = await X.build({ pics: T.pics ? st.pics || [] : [], no3d: !T.d3 || l }); if (me !== nth) return b; st.html = b.html; st.M = b.M; if (alive()) { const F = $('[data-f]'); X.preview(F, b.html); if (l) { const g = document.createElement('button'); g.type = 'button'; g.className = 'sd-3'; g.dataset.full = ''; g.textContent = 'Show the 3D they get too'; g.onclick = () => { full = true; draw(); }; F.append(g); } } return b; } catch (e) { console.warn('page', e); say('The page could not be made just now. Check the internet and try again.', 'bad'); return null; } }
    const taken = (async () => { try { st.pics = await S.pictures(); } catch (e) { console.warn('pictures', e); st.pics = []; } if (!alive()) return; note('pics', st.pics.length ? `${st.pics.length} picture${st.pics.length === 1 ? '' : 's'}${st.pics[0].real ? '' : ' from the 3D'}` : 'None yet: look at it in 3D first'); if (!st.pics.length) { T.pics = false; const i = $('[data-p=pics]'); i.checked = false; i.disabled = true; } })();

    /* the job, who may, where it goes and what is there already */
    async function state(msg, k) {
      const B = api(), J = P().crmJob; let s = null; if (B && J && J.pid) { try { s = await B.state(J.pid, P().id); } catch (e) { s = null; } } st.s = s; if (!alive()) return; if (!st.first) { st.first = 1; if (s && s.doc && s.doc.on && s.can) { if (T.pdf) T.pdf = !!s.pdf; if (rooms) T.choose = !!s.choose; ['pdf', 'choose'].forEach(q => { const i = $(`[data-p="${q}"]`); if (i) i.checked = T[q]; }); } if (B && s) for (const e of extra) { try { const z = await B.state(J.pid, P().id + ':' + e.id), i = $(`[data-p="x:${e.id}"]`); if (z && z.doc && i) i.checked = T['x:' + e.id] = !!z.doc.on; } catch (er) { /* as it was */ } } if (!alive()) return; } const b = $('[data-b]'), w = $('[data-w]'), btn = (a, t, pri) => `<button type="button" class="pbe-b${pri ? ' pri' : ''}" data-a="${a}">${t}</button>`, name = esc(s && s.name || J && J.name || 'this job'), fixed = (t, n) => `<div class="sd-k" style="cursor:default"><span><b>${t}</b><small>${n}</small></span></div>`;
      if (!J || !J.pid) { w.innerHTML = fixed('No job picked yet', 'It goes to one job’s customer only'); b.innerHTML = btn('job', 'Pick the job', 1); say(msg || 'Pick the job or lead it is for.', k); return; }
      if (!s || !s.save) { w.innerHTML = fixed(name, ''); b.innerHTML = btn('down', 'Download the page'); say((s && s.why) || 'To send it, open PlanBuilder from the CRM.'); return; }
      const d = s.doc, live = !!(d && d.on), lead = s.place === 'lead', web = lead && s.web; $('[data-what]').hidden = false;
      if (web) { if (T.d3) { T.d3 = T.choose = false; draw(); } /* pictures only: the preview shows just those */ $$('[data-p]').forEach(e => { if (!/^(pics|pdf)$/.test(e.dataset.p)) e.closest('.sd-k').style.display = 'none'; }); note('pdf', 'As a picture, with our name on it'); w.innerHTML = fixed('Their design page', `${name} made a design on our website. They see your pictures there. They get a portal when an appointment is booked`); }
      else if (lead) w.innerHTML = fixed(name, 'A lead has no portal yet. It is saved with the lead');
      else if (!s.portal) w.innerHTML = fixed(name, 'It is saved with the job. The PM, the office or an admin sends it');
      else { w.innerHTML = `<label class="sd-k"><input type="radio" name="sd-w" value="portal"${st.place === 'portal' ? ' checked' : ''}><span><b>Their portal</b><small>${name}${s.link ? '' : '. Their portal is not set up yet: they see it once it is'}</small></span></label><label class="sd-k"${s.link ? '' : ' aria-disabled="true"'}><input type="radio" name="sd-w" value="link"${st.place === 'link' && s.link ? ' checked' : ''}${s.link ? '' : ' disabled'}><span><b>Copy a link</b><small>${s.link ? 'Also on their portal, and you get the link to paste in your own message' : 'There is a link once their portal is set up'}</small></span></label>`; $$('[name=sd-w]').forEach(r => { r.onchange = () => { st.place = r.value; }; }); }
      if (S.video && !(s.portal && !lead)) { const i = $('[data-p=video]'); if (i) { T.video = i.checked = false; i.disabled = true; note('video', 'Not sent with this. Download it from the recorder'); } }
      b.innerHTML = web ? btn('web', 'Send', 1) + btn('save', 'Save, don’t send yet') : lead || !s.portal ? btn('save', lead ? 'Save to the lead' : 'Save for the PM to send', 1) : btn('on', live ? 'Send the new version' : 'Send', 1) + btn(live ? 'off' : 'save', live ? 'Take it off the portal' : 'Save, don’t send yet');
      say(msg || (web ? 'No text or e-mail goes out.' : live ? 'The customer sees this page now. Sending again changes what they see.' : d ? 'Saved with ' + s.name + '. Not on the portal yet.' : lead ? 'Saving does not show it to the customer.' : 'They see it the next time they open their portal. No text or e-mail goes out.'), k);
    }
    const dp = () => P().designPage = P().designPage || {}, keep = () => { const t = wordsOnly($('[data-t]').value, 80), d = wordsOnly($('[data-d]').value, 600), n = wordsOnly($('[data-note]').value, 300), q = dp(); if (t && t !== D.title) q.title = t; else delete q.title; if (d && d !== D.text) { if (q.text !== d) { q.text = d; q.base = D.text; } } else { delete q.text; delete q.base; } if (n) q.note = n; else delete q.note; if (!Object.keys(q).length) delete P().designPage; $('[data-own]').hidden = !q.text; $('[data-stale]').hidden = !(q.text && q.base !== D.text); };
    const changed = () => { ['[data-d]', '[data-note]'].forEach(q => { const e = $(q), c = wordsOnly(e.value, q === '[data-d]' ? 600 : 300); if (c !== e.value.trim()) { if (/\d{3}|@|\$/.test(e.value)) say('Phone numbers, e-mails and prices stay off the page.'); e.value = c; } }); keep(); app.commit('Customer page'); draw(); };
    $('[data-t]').onchange = $('[data-d]').onchange = $('[data-note]').onchange = changed; $('[data-own]').onclick = () => { $('[data-d]').value = D.text; changed(); };
    $$('[data-p]').forEach(i => { i.onchange = () => { T[i.dataset.p] = i.checked; if (/^(d3|pics)$/.test(i.dataset.p)) draw(); }; });
    $$('.dp-ph').forEach(e => { const p = photos.find(x => x.id === e.dataset.ph), [c, t] = e.querySelectorAll('input'); c.onchange = () => { p.page = c.checked; changed(); }; t.onchange = () => { p.cap = wordsOnly(t.value, 100); if (p.page) changed(); else app.commit('Photo'); }; });
    $$('[data-go]').forEach(b => { b.onclick = () => { const g = goes.find(x => x.id === b.dataset.go); keep(); ov.querySelector('[data-x]').click(); g.go(app); }; });
    if ($('[data-check]')) $('[data-check]').onclick = async () => { keep(); ov.querySelector('[data-x]').click(); await app.setView('estimate'); const e = document.querySelector('[data-walls]'); if (e) e.scrollIntoView({ block: 'center' }); };
    const need = x => { if (!x || !x.ok) throw new Error(x && x.error || 'it was not saved'); return x; };
    /* the page (3D and pictures), then the papers next to it */
    async function save(B, J) {
      keep(); await taken; const r = await X.build({ pics: T.pics ? st.pics || [] : [], no3d: !T.d3 }), id = P().id, can = st.s && st.s.can || {}, h = hash(r.html); let x = { on: !!(st.s.doc && st.s.doc.on), place: st.s.place }; if (st.saved !== h || !st.s.doc) { x = need(await B.save({ pid: J.pid, planId: id, title: r.M.title, html: r.html })); st.saved = h; }
      if (can.pdf && T.pdf && !(st.s.web)) { const pg = await S.planPages(); if (pg.length) { const f = pdfOf(pg); need(await B.save({ pid: J.pid, planId: id + ':pdf', title: 'Floor plan', file: f, type: 'application/pdf' })); } }
      for (const e of extra) if (can.pdf && T['x:' + e.id]) { say('Making “' + e.label + '”…'); const f = await e.build(app); if (f && f.blob) need(await B.save({ pid: J.pid, planId: id + ':' + e.id, title: e.label, file: f.blob, type: f.type || 'text/html' })); }
      return { x, title: r.M.title };
    }
    async function act(a, B, J) {
      const id = P().id, can = st.s && st.s.can || {};
      if (a === 'down') { await S.download(); return 'Downloaded.'; }
      if (a === 'save') { say('Saving…'); const { x } = await save(B, J); return x.on ? 'Saved. The customer sees the new page now.' : 'Saved with the ' + (x.place === 'lead' ? 'lead' : 'job') + '. Not on the portal yet.'; }
      if (a === 'off') { need(await B.put(J.pid, id, false)); if (can.pdf) for (const k of ['pdf'].concat(extra.map(e => e.id))) await B.put(J.pid, id + ':' + k, false); if (can.choose) await B.choose(J.pid, id, false); return 'Taken off the portal. The page is kept.'; }
      if (a === 'web') { await taken; const pics = []; if (T.pics) for (const p of (st.pics || []).slice(0, 3)) pics.push(await jpeg(p.src, 1200, 0.8)); const pg = T.pdf ? await S.planPages() : []; if (pg[0]) pics.push(await jpeg(pg[0].src, 1400, 0.8)); if (!pics.length) throw new Error('there is no picture to send yet'); keep(); need(await B.web({ pid: J.pid, pictures: pics, title: wordsOnly($('[data-t]').value, 80) || D.title, id: hash(pics.join('')) })); return 'Sent. The pictures are on their design page.'; }
      say('Sending…'); if (app.ebSend) { try { await app.ebSend(true); } catch (e) { /* the page has its own copy */ } }
      if (T.d3 || T.pics || T.pdf || T.choose || extra.length) { await save(B, J); need(await B.put(J.pid, id, true)); if (can.pdf) for (const [k, on] of [['pdf', T.pdf]].concat(extra.map(e => [e.id, T['x:' + e.id]]))) { const z = await B.put(J.pid, id + ':' + k, !!on); if (on) need(z); } if (can.choose && rooms) need(await B.choose(J.pid, id, !!T.choose)); }
      if (T.video && S.video) { const W = bridge(), v = S.video; if (!W || !W.postWalk) throw new Error('the video needs the CRM around PlanBuilder'); const r = await W.postWalk(J.pid, { text: wordsOnly($('[data-note]').value, 300) || 'A walk-through of the new design.', video: v.blob, type: v.type, name: v.name, poster: v.poster ? await v.poster() : null, planId: id, by: 'planbuilder' }); if (!r || r.ok === false) throw new Error(r && r.error || 'the video was not posted'); P().walkSends = (P().walkSends || []).concat([{ at: new Date().toISOString(), postId: r.id || '', by: app.who && app.who() || '' }]); app.commit('Walk-through posted to the customer portal'); S.video = null; T.video = false; const i = $('[data-p=video]'); if (i) { i.checked = false; i.disabled = true; note('video', 'Sent'); } }
      if (st.place === 'link' && B.link) st.link = await B.link(J.pid); return 'Sent. It is in their portal now.';
    }
    function linkRow() { const u = st.link; st.link = ''; if (!u) return ''; const d = document.createElement('div'); d.className = 'sd-lk'; d.innerHTML = `<input readonly aria-label="Their link" value="${esc(u)}"><button type="button" class="pbe-b">Copy</button>`; const i = d.querySelector('input'), go = async () => { let ok = false; try { await navigator.clipboard.writeText(u); ok = true; } catch (e) { i.select(); try { ok = document.execCommand('copy'); } catch (z) { ok = false; } } d.querySelector('button').textContent = ok ? 'Copied' : 'Copy'; }; d.querySelector('button').onclick = go; const old = $('.sd-lk'); if (old) old.remove(); $('[data-st]').after(d); return go(); }
    $('[data-b]').onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b || st.busy) return; const a = b.dataset.a, B = api(), J = P().crmJob; if (a === 'job') return X.pickJob(() => state()); st.busy = true; const lock = v => $$('[data-a],[data-p],[name=sd-w]').forEach(x => { if (v) { x.dataset.was = x.disabled ? '1' : ''; x.disabled = true; } else x.disabled = x.dataset.was === '1'; }); lock(true); let msg = '', k = 'ok';
      try { msg = await act(a, B, J); } catch (er) { console.warn('send', er); msg = 'That did not work: ' + (er && er.message || er) + '. Try again.'; k = 'bad'; }
      st.busy = false; if (!alive()) { app.toast(msg); return; } lock(false); await state(msg, k); if (k === 'ok' && (a === 'on')) linkRow();
    };
    await Promise.all([state(), taken.then(() => { if (alive()) return draw(); })]);
  };
}
