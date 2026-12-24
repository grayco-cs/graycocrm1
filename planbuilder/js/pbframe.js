// pbframe.js — patch PBSIMPLE: the frame of PlanBuilder (owner 12/24: "make sure it doesn't have too many buttons … put them in more and have
// important ones and easy navigation"). In view: Back, the name, Undo, Redo | Draw, Design, 3D, Photo picture, Send to customer, Estimate, More.
// Every other button is still the same button with the same id and the same work behind it: it is MOVED into More, in four groups. A button another
// part of PlanBuilder adds later to the old bars goes into More by itself. Installed last (app.js). Look: css/frame.css.
//
// Other parts plug in by pushing to app.frameSlots (any time, before or after this file runs). A slot nobody fills shows nothing:
//   { where: 'photo',    id, ready(app), run(app), list(app) → [{ src: 'data:image/jpeg…', cap }] }      the Photo picture button + pictures for Send
//   { where: 'design',   id, label, note, ready(app), first(app), run(app) }                             a choice under Design (first → on top)
//   { where: 'download', id, label, note, ready(app), run(app), replaces: 'page' }                       More → Downloads (on top)
//   { where: 'send',     id, label, note, ready(app), on, build(app) → { name, type, blob } }            a tick in Send to customer
//                        (no build but go(app): a row in Send that opens that part's own screen)
//   { where: 'motion',   id, ready(app), start(app), stop(app) }                                         moves with Play in 3D
import { bridge } from './ebsync.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const phone = () => matchMedia('(max-width: 820px)').matches;
export const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>', draw: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13.5 7.5l3 3"/>', plan: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', design: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M9 20v-6h6v6"/>'
};
export const icon = k => `<svg class="pbf-ic" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;

export function installFrame(app) {
  if (app.frame || !$('.topbar')) return;
  const slots = app.frameSlots = app.frameSlots || [], F = app.frame = {}, body = document.body, P = () => app.project;
  /* the walk-in file (walkfile-ui.js), as soon as that part is in: app.walkFile = { open(), build(), has() } */
  const wf = () => !!(app.walkFile && app.walkFile.has && app.walkFile.has());
  slots.push({ where: 'download', id: 'walk', label: 'Walk-in file (HTML)', note: 'One file that opens without internet', ready: wf, run: () => app.walkFile.open(), replaces: 'page' },
    { where: 'send', id: 'walk', label: 'Walk-in 3D they can open without internet', note: 'One file they can keep', on: false, ready: wf, build: async () => ({ blob: new Blob([(await app.walkFile.build()).html], { type: 'text/html' }), type: 'text/html' }) });
  /* the plan set (drawset-ui.js): app.planSet = { open() }, and build() → { blob } once it can make the file by itself */
  const ps = () => !!(app.planSet && app.planSet.open);
  slots.push({ where: 'download', id: 'planset', label: 'Plan set (PDF)', note: 'The drawing sheets, to scale', ready: ps, run: () => app.planSet.open() },
    { where: 'send', id: 'planset', label: 'Plan set (PDF)', note: 'The drawing sheets, to scale', on: false, ready: ps, go: () => app.planSet.open(), get build() { return app.planSet && app.planSet.build ? async () => { const r = await app.planSet.build(); return { blob: r.blob || r, type: 'application/pdf' }; } : null; } });
  F.slots = where => slots.filter(s => { try { return s && s.where === where && (!s.ready || s.ready(app)); } catch (e) { return false; } });
  F.role = () => { try { const B = bridge(); return B && typeof B.walkRole === 'function' ? String(B.walkRole() || '') : ''; } catch (e) { return ''; } };
  const btn = (id, html, on, title) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.innerHTML = html; if (title) b.title = title; b.onclick = on; return b; };
  body.classList.add('pbf');

  // ───────────────────────────────────────── the title row and the main buttons
  const bar = $('.topbar'), nav = $('.views'), sys = $('.tb-sys'), V = v => $(`[data-view="${v}"]`, nav);
  bar.prepend(btn('pbf-back', icon('back') + '<span>Back</span>', () => F.back(), 'Back to where you were')); $('#pbf-back').className = 'btn pbf-back'; $('#pbf-back').setAttribute('aria-label', 'Back');
  $('#save-state').after(sys);
  const split = V('split'), studio = V('studio'), design = btn('pbf-design', 'Design', () => F.design(), 'Design a kitchen, bath, attic, outdoor space or a whole house');
  const photo = btn('pbf-photo', 'Photo picture', () => { const s = F.slots('photo')[0]; if (s) s.run(app); }, 'A finished picture that looks like a photo'), send = btn('pbf-send', '<span class="pbf-long">Send to customer</span><span class="pbf-short">Send</span>', () => app.sendStep ? app.sendStep.open() : app.designPage && app.designPage.open(), 'Look at what they get, then send it'); send.setAttribute('aria-label', 'Send to customer');
  const more = btn('pbf-more', 'More', () => F.more(), 'Everything else'); more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'pbf-panel');
  V('plan').textContent = 'Draw'; V('plan').title = 'The floor plan'; V('3d').title = 'See it in 3D'; V('estimate').title = 'The estimate from this drawing';
  nav.append(V('plan'), design, V('3d'), photo, send, V('estimate'), more); nav.removeAttribute('role'); nav.setAttribute('aria-label', 'Main'); photo.hidden = true;

  // ───────────────────────────────────────── More: the old buttons, moved
  const panel = document.createElement('aside'); panel.id = 'pbf-panel'; panel.className = 'pbf-more'; panel.hidden = true; panel.setAttribute('aria-label', 'More');
  panel.innerHTML = `<div class="pbf-mh"><input type="search" placeholder="Find a tool" aria-label="Find a tool"><button type="button" data-close aria-label="Close More">✕</button></div><div class="pbf-mb">${[['plans', 'Plans'], ['look', '3D view'], ['down', 'Downloads'], ['money', 'Money']].map(([k, t]) => `<section class="pbf-g" data-g="${k}"><button type="button" class="pbf-gh" aria-expanded="false">${t}</button><div class="pbf-gl"></div></section>`).join('')}<p class="pbf-none" hidden>Nothing by that name.</p></div>`;
  body.append(panel); const top = document.createElement('div'); top.className = 'pbf-gl pbf-top'; $('.pbf-mb', panel).prepend(top); const G = k => $(`[data-g="${k}"] .pbf-gl`, panel), find = $('input', panel);
  /* the few that were only inside other screens: a plain way in from here */
  const own = (id, label, note, run) => btn('pbf-' + id, `<span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span>`, run), E = () => app.easy || {};
  const OWN = {
    est: own('est', 'Estimate', '', () => app.setView('estimate')),
    setup: own('setup', 'Setup questions', '', () => E().openSetup && E().openSetup({})), remodel: own('remodel', 'Mark a remodel', 'What stays, what goes, what is new', () => E().remodelOn && E().remodelOn(true)),
    standards: own('standards', 'Build standards', '', () => app.showStandards()), page: own('page', 'Customer page', 'One file they can open in 3D', () => app.sendStep ? app.sendStep.download() : 0)
  };
  /* label: a plain name where the old one was not; order = the order in the group */
  const ORDER = {
    plans: ['#btn-pbe-start', '#btn-projects', '[data-file=save]', '[data-file=open]', '[data-file=close]', '#btn-rend', OWN.setup, OWN.remodel, OWN.standards, '#btn-dry', '#btn-theme', '#btn-signout'],
    look: [split, studio, '#v-level', '#v-phase', 'L#v-roof', 'L#v-cut', 'L#v-ceil', 'L#v-new', 'L#v-dmg', 'L#v-water', '#v-layers', '#v-pbt-trades', '#v-pbt-choices', '#v-present', '#v-holo', '#v-spin', '#btn-make3d', '#v-pbe-rec'],
    down: ['[data-exp=print]', '[data-exp=planpng]', '[data-exp=png]', '[data-exp=glb]', OWN.page, '#btn-pbe-rec'],
    money: ['#btn-pbm-eb', '#btn-pbt', '#v-price', '#btn-catalog', '[data-exp=csv]', '[data-exp=lines]', '#btn-customer']
  };
  const NAME = { '#btn-pbe-start': 'Start page', '#btn-projects': 'Projects and templates', '[data-file=save]': 'Save a copy to this computer', '[data-file=open]': 'Open a saved copy', '[data-file=close]': 'Save a copy, then clear it from this browser', '#btn-rend': 'Versions of this house', '#btn-dry': 'Drying and repairs', '#btn-theme': 'Light or dark',
    '#v-layers': 'Layers and X-ray', '#v-pbt-trades': 'Trades', '#v-pbt-choices': 'Fixtures', '#v-present': 'Yard and street', '#v-holo': 'Glowing view', '#v-spin': 'Turn slowly', '#btn-make3d': 'Watch it build', '#v-pbe-rec': 'Record a video',
    '[data-exp=print]': 'Print or PDF', '[data-exp=planpng]': 'Floor plan picture', '[data-exp=png]': '3D picture', '[data-exp=glb]': '3D model file', '#btn-pbm-eb': 'Estimate Builder', '#btn-pbt': 'Send all trades to the estimate', '#v-price': 'Pricing by layer', '#btn-catalog': 'Catalog and prices', '[data-exp=csv]': 'Estimate spreadsheet', '[data-exp=lines]': 'Line items spreadsheet' };
  split.textContent = 'Plan and 3D side by side'; studio.textContent = 'Studio';
  /* the same work twice: one stays. (Build = Watch it build · X-ray = in Layers · Projects in the Save menu · Job file = Save to this computer · Customer page = Send) */
  const SAME = ['#v-build', '#v-xray', '[data-file=projects]', '[data-exp=json]', '#btn-dpage', '#btn-export', '#btn-file', '#rd-more'];
  const KEEP = '#v-preset,#v-walk,#pbf-play,#od-eve,#rd-more', gone = document.createElement('div'); gone.className = 'pbf-gone'; gone.id = 'pbf-same'; body.append(gone);
  const words = el => (el.tagName === 'SELECT' ? el.getAttribute('aria-label') || '' : el.textContent) + ' ' + (el.title || '');
  function arrange() {
    Object.entries(ORDER).forEach(([g, l]) => { const box = G(g); l.forEach(q => { let el = typeof q === 'string' ? $(q.replace(/^L/, '')) : q; if (!el) return; if (typeof q === 'string' && q[0] === 'L') el = el.closest('label') || el; if (el.parentNode !== box || el.dataset.pbf == null) { el.dataset.pbf = g; if (el.classList) { el.classList.remove('icon', 'has-lbl', 'build-btn'); } if (typeof q === 'string' && NAME[q]) { el.textContent = NAME[q]; el.removeAttribute('aria-label'); } } box.append(el); }); });
    SAME.forEach(q => { const el = $(q); if (el && el.parentNode !== gone && q !== '#rd-more') gone.append(el); });
    /* a button somebody else adds to the old bars */
    $$('.tb-actions > button, .tb-actions > a, .tb-actions > label').forEach(el => { el.dataset.pbf = 'plans'; G(/price-only/.test(el.className) ? 'money' : 'plans').append(el); });
    $$('.tb-actions .menu > button').forEach(el => { if (!el.closest('.pbf-gone')) G(el.closest('#menu-file') ? 'plans' : 'down').append(el); });
    $$('#view-pane .view-btns > *').forEach(el => { if (!el.matches(KEEP) && !el.querySelector('#v-preset,#v-walk')) { el.dataset.pbf = 'look'; G('look').append(el); } });
    $$('[data-slot]', panel).forEach(e => e.remove());
    const dl = F.slots('download'); dl.slice().reverse().forEach(s => { const b = own('dl-' + s.id, s.label, s.note, () => s.run(app)); b.dataset.slot = s.id; b.dataset.pbf = 'down'; G('down').prepend(b); }); OWN.page.hidden = dl.some(s => s.replaces === 'page');
    const cust = $('#btn-customer'); if (cust) cust.textContent = app.customer ? 'Prices are hidden: show them' : 'Hide every price';
    const b = $('#btn-signout'); if (b) b.title = 'Sign out';
  }
  const STAY = 'select,label,#v-present,#v-holo,#v-spin,#btn-theme,[data-view=split],#btn-customer';
  let open = 'plans'; const show = g => { open = g; $$('.pbf-g', panel).forEach(s => { const o = s.dataset.g === g; s.classList.toggle('open', o); $('.pbf-gh', s).setAttribute('aria-expanded', String(o)); }); };
  function search() { const t = find.value.trim().toLowerCase(), ws = t.split(/\s+/).filter(Boolean); panel.classList.toggle('q', !!t); let n = 0; $$('.pbf-g', panel).forEach(s => { let k = 0; $$('.pbf-gl > *', s).forEach(el => { const w = (words(el) + ' ' + $('.pbf-gh', s).textContent).toLowerCase(), hit = !t || ws.every(x => w.includes(x)); el.classList.toggle('x', !hit); if (hit && !el.hidden) k++; }); s.classList.toggle('x', !!t && !k); n += k; }); { const el = OWN.est, hit = !t || ws.every(x => words(el).toLowerCase().includes(x)); el.classList.toggle('x', !hit); if (hit && t && phone()) n++; } $('.pbf-none', panel).hidden = !t || n > 0; }
  const fit = () => requestAnimationFrame(() => { app.plan.resize(); if (app.view3d && app.view3d.visible) app.view3d.resize(); });
  F.more = (on, g) => {
    on = on == null ? panel.hidden : on; if (on) { sync(); arrange(); show(g || (is3D() ? 'look' : app.view === 'estimate' && !body.classList.contains('pbf-nm') ? 'money' : open)); } if (panel.hidden === !on) return; panel.hidden = !on; find.value = ''; search(); body.classList.toggle('pbf-mo', on); more.classList.toggle('on', on); more.setAttribute('aria-expanded', String(on)); fit(); if (on) { guard(); if (!phone()) find.focus(); } else if (document.activeElement && panel.contains(document.activeElement)) more.focus();
  };
  /* open More at one of its buttons (tests, and "where did it go?") */
  F.reveal = q => { F.more(true); const el = $(q), g = el && el.closest('.pbf-g'); if (g) show(g.dataset.g); return !!(g || (el && panel.contains(el))); };
  find.oninput = search; $('[data-close]', panel).onclick = () => F.more(false); panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') F.more(false); });
  const is3D = () => app.view === '3d' || app.view === 'split';
  /* a 3D switch pressed while the plan is on the screen: go to 3D first, then do it */
  const needs3 = el => el.closest('[data-g=look]') && !el.closest('[data-view],#v-layers,#btn-make3d,.pbf-gh') && !is3D();
  panel.addEventListener('click', e => {
    const h = e.target.closest('.pbf-gh'); if (h) { const g = h.parentNode.dataset.g; show(open === g && h.parentNode.classList.contains('open') ? '' : g); return; }
    const b = e.target.closest('.pbf-gl > button'); if (b && !b.__pbfGo && needs3(b)) { e.stopImmediatePropagation(); e.preventDefault(); app.setView('3d').then(() => { b.__pbfGo = 1; try { b.click(); } finally { b.__pbfGo = 0; } }); return; }
    if (b && !b.matches(STAY)) setTimeout(() => F.more(false), 0);
  }, true);
  panel.addEventListener('change', e => { const t = e.target; if (t === find || t.__pbfGo || !needs3(t)) return; e.stopImmediatePropagation(); app.setView('3d').then(() => { t.__pbfGo = 1; try { t.dispatchEvent(new Event('change', { bubbles: true })); } finally { t.__pbfGo = 0; } }); }, true);
  top.append(OWN.est);   /* on a phone the estimate is not in the bottom bar: it is the first line of More */
  arrange(); const later = new MutationObserver(() => arrange2()); let t2 = 0; const arrange2 = () => { clearTimeout(t2); t2 = setTimeout(arrange, 0); };
  [$('.tb-actions'), $('#view-pane .view-btns'), $('#menu-export'), $('#menu-file')].forEach(el => el && later.observe(el, { childList: true }));

  // ───────────────────────────────────────── Design: the one list, with what other parts add
  F.design = () => { F.more(false); if (!app.rooms || !app.rooms.openStart) return; app.rooms.openStart(); const o = $('#pbe-room'); if (!o) return; const dress = () => {
    const h = $('h3', o), row = $('.pbe-row', o); if (h && h.textContent !== 'Design') { h.textContent = 'Design'; const q = $('.pbe-h', o); if (q) q.textContent = 'What are you designing?'; } if (!row || $('[data-slot],[data-here]', row)) return;
    /* a plan that is open: its own kitchen or bath, without starting a new plan */
    if (!P().attic && !empty() && !$('[data-here]', row)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pbe-b'; b.dataset.here = '1'; b.innerHTML = `Kitchen or bath in this plan<small style="display:block;font-weight:500;font-size:13px">${esc(P().name || 'The plan that is open')}</small>`; b.addEventListener('click', e => { e.stopPropagation(); o.remove(); app.rooms.begin(); }); row.append(b); }
    F.slots('design').forEach(s => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pbe-b'; b.dataset.slot = s.id; b.innerHTML = esc(s.label) + (s.note ? `<small style="display:block;font-weight:500;font-size:13px">${esc(s.note)}</small>` : ''); b.addEventListener('click', e => { e.stopPropagation(); o.remove(); s.run(app); }); let first = false; try { first = !!(s.first && s.first(app)); } catch (e) { /* not first */ } if (first) row.prepend(b); else row.append(b); });
  }; dress(); o.setAttribute('aria-label', 'Design'); new MutationObserver(dress).observe(o, { childList: true }); };

  // ───────────────────────────────────────── Back: the last thing opened closes, then the last screen, then where you came from
  const trail = []; let going = false;
  const overlay = () => $$('.pbe-ov').filter(o => o.getClientRects().length).pop(), pops = () => ['#layers-pop', '#pbt-trades', '#pbt-choices'].map(q => $(q)).filter(x => x && !x.hidden && x.getClientRects().length).pop();
  const can = () => !!(overlay() || !$('#modal').hidden || !panel.hidden || pops() || (app.view3d && app.view3d.walk && is3D()) || trail.length);
  F.back = () => {
    const o = overlay(); if (o) { const x = $('[data-x]', o); if (x) x.click(); else o.remove(); return 'sheet'; }
    if (!$('#modal').hidden) { app.closeModal(); return 'sheet'; } if (!panel.hidden) { F.more(false); return 'more'; }
    const pp = pops(); if (pp) { const x = $('[data-x],.fp-x', pp); if (x) x.click(); if (!pp.hidden) pp.hidden = true; return 'panel'; }
    F.stop(); if (app.view3d && app.view3d.walk && is3D()) { app.view3d.toggleWalk(false); app.onWalk(false); return 'walk'; }
    if (trail.length) { going = true; const v = trail.pop(); Promise.resolve(app.setView(v)).finally(() => { going = false; }); return v; }
    if (window === window.top && window.opener) { try { if (app.ebSend) app.ebSend(true); } catch (e) { /* it is saved here already */ } window.close(); if (window.closed) return 'closed'; }   /* its own window: the CRM is right behind it */
    const B = window !== window.top ? bridge() : null; if (B && typeof B.leave === 'function') { try { if (app.ebSend) app.ebSend(true); } catch (e) { /* it is saved here already */ } if (B.leave(P() && P().crmJob ? P().crmJob.pid : '') !== false) return 'crm'; }
    if (app.easy && app.easy.openStart) app.easy.openStart(); return 'start';
  };
  /* the phone's own Back does the same: one entry of history is kept while there is something to go back to */
  let held = false; const guard = () => { if (held || !can()) return; try { history.pushState({ pbf: 1 }, ''); held = true; } catch (e) { /* no history here */ } };
  window.addEventListener('popstate', () => { if (!held) return; held = false; if (can()) F.back(); setTimeout(guard, 60); });
  new MutationObserver(() => { if (overlay()) guard(); }).observe(body, { childList: true }); new MutationObserver(guard).observe($('#modal'), { attributes: true, attributeFilter: ['hidden'] });

  // ───────────────────────────────────────── the screen in view
  function sync() {
    const v = app.view; body.classList.toggle('pbf-3d', v === '3d'); body.classList.toggle('pbf-est', v === 'estimate' || v === 'studio'); [split, studio].forEach(b => b.classList.toggle('on', b.dataset.view === v)); if (v === 'split') V('plan').classList.add('on'); if (v === 'studio') V('3d').classList.add('on');
    const nm = F.role() === 'apm'; app.noMoney = nm; body.classList.toggle('pbf-nm', nm); V('estimate').textContent = app.customer || nm ? 'Scope' : 'Estimate'; const e1 = $('span', OWN.est); if (e1) e1.textContent = V('estimate').textContent;
    photo.hidden = !F.slots('photo').length; blank(); side(); cad();
  }
  F.sync = sync;
  const view0 = app.setView.bind(app); app.setView = async function (v) { const was = app.view; F.stop(); if (!going && was && v !== was) { if (trail[trail.length - 1] !== was) trail.push(was); if (trail.length > 12) trail.shift(); } side(v); const r = view0(v);   /* the room for the 3D first, then the 3D: it is drawn once, at its size */ sync(); if (!phone() || v === 'estimate' || v === 'studio') { if (!/^(3d|split)$/.test(v)) F.more(false); } const x = await r; sync(); guard(); return x; };
  const open0 = app.open.bind(app); app.open = function (p, n) { const r = open0(p, n); trail.length = 0; sync(); return r; };
  const ref0 = app.refresh.bind(app); app.refresh = function (a, b) { const r = ref0(a, b); if (!b) { blank(); side(); } return r; };
  const cust0 = app.setCustomer.bind(app); app.setCustomer = function (a, b) { const r = cust0(a, b); sync(); arrange(); return r; };
  const tool0 = app.setTool.bind(app); app.setTool = function (t) { const r = tool0(t); if (t !== 'select') blankOff = P() && P().id; blank(); side(); return r; };
  /* the Estimate screen: the next step is a button on it */
  const est0 = app.renderEstimate.bind(app); app.renderEstimate = function () { const r = est0(), row = $('#est-pane .est-head .row'); if (row && app.trades && !app.customer && !app.noMoney && !$('#pbf-ebgo')) row.prepend(Object.assign(btn('pbf-ebgo', 'Send all trades to the estimate', () => app.trades.open(), 'One draft in the Estimate Builder, a section per trade'), { className: 'btn primary' })); return r; };
  /* the typed commands: on a phone under the tools, not over the plan */
  const cadBox = document.createElement('div'); cadBox.className = 'pbf-cad'; const cmd = $('#cmd-wrap'), tg = $('.cad-tg'), spot = cmd && cmd.nextSibling, foot = cmd && cmd.parentNode;
  function cad() { if (!cmd || !tg) return; const small = phone(); if (small && cmd.parentNode === foot) { $('.left .toggles').before(cadBox); cadBox.append(cmd, tg); } else if (!small && cmd.parentNode === cadBox) { foot.insertBefore(cmd, $('#coords') || spot); $('#totals').before(tg); cadBox.remove(); } }
  addEventListener('resize', () => { cad(); });

  /* a hint: one line over the plan, never on top of a button; the first tap or key takes it away */
  const hint = document.createElement('p'); hint.className = 'pbf-note'; hint.setAttribute('role', 'status'); hint.hidden = true; $('.center').prepend(hint);
  const unhint = () => { if (hint.hidden) return; setTimeout(() => { hint.hidden = true; fit(); }, 60); };   /* its own button is a click: that comes right after the finger lifts */
  F.note = (t, label, run) => { hint.textContent = t; if (label) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { hint.hidden = true; fit(); run(); }; hint.append(' ', b); } hint.hidden = !t; fit(); };
  document.addEventListener('pointerup', e => { if (!hint.contains(e.target)) unhint(); }, true); document.addEventListener('keydown', unhint, true);

  // ───────────────────────────────────────── the two side panels: only what the next step needs
  { const tg = $('.left .toggles'), d = document.createElement('details'); d.className = 'pbf-set'; d.innerHTML = '<summary>Drawing settings</summary>'; if (tg) { d.append(...tg.children); tg.append(d); } }
  const picker = $('.left .picker'), tip = document.createElement('p'); tip.className = 'pbf-tip'; if (picker) picker.after(tip);
  const HAS = /^(wall|room|roof|opening|item)$/;
  /* the product list is there with Product or Door/Win in hand, or with a surface picked. Kitchen / Bath is the cabinet tool of a kitchen, bath or outdoor design; the way in is Design */
  function side(next) {
    const s = app.selection, pick = /^(item|opening)$/.test(app.tool) || !!(s && HAS.test(s.kind) && app.findSel(s)), p = P(), rd = app.tool === 'rd' || !!(p && (p.roomKind || p.outdoor || (p.levels || []).some(l => (l.runs || []).length || (l.items || []).some(i => i.look || i.od))));
    body.classList.toggle('pbf-pick', pick); body.classList.toggle('pbf-nord', !rd);
    /* in 3D with nothing picked there is nothing on the left: the 3D gets the room */
    const wide = (next || app.view) === '3d' && !pick && app.tool !== 'rd'; if (body.classList.contains('pbf-wide') !== wide) { body.classList.toggle('pbf-wide', wide); fit(); } const t = p && !empty() ? 'Tap a wall, floor or roof to change what it is made of.' : ''; if (tip.textContent !== t) tip.textContent = t;
  }
  const sel0 = app.select.bind(app); app.select = function (s) { const r = sel0(s); side(); return r; };
  /* nothing picked: who it is for and the style; everything else is folded, and stays open once opened */
  let deep = false; const props0 = app.renderProjectProps.bind(app); app.renderProjectProps = function (el) {
    const r = props0(el), kids = [...el.children], at = kids.findIndex(k => k.tagName === 'H3' && k.textContent === 'Style'); if (at < 0) return r; let end = kids.findIndex((k, i) => i > at && k.matches('hr.sep')); if (end < 0) end = kids.length;
    const keep = k => k === kids[0] || k === kids[1] || k.matches('.resto,[class*="wd-"]') || /^(Client|Address)$/.test((k.matches('label.f') && k.firstElementChild || {}).textContent || ''), rest = kids.filter((k, i) => !keep(k) && (i < at - 1 || i >= end));
    const d = document.createElement('details'); d.className = 'pbf-deep'; d.open = deep; d.innerHTML = '<summary>More about this project</summary>'; d.addEventListener('toggle', () => { deep = d.open; }); while (rest[0] && rest[0].matches('hr.sep')) rest.shift(); d.append(...rest); el.append(d); return r;
  };

  // ───────────────────────────────────────── a blank plan: three large choices on the empty sheet
  let blankOff = null; const box = document.createElement('div'); box.className = 'pbf-blank'; box.hidden = true;
  box.innerHTML = `<div role="group" aria-label="Start this plan"><button type="button" data-b="draw">${icon('draw')}<span><b>Draw it</b>Walls, rooms and doors by hand</span></button><button type="button" data-b="plan">${icon('plan')}<span><b>Start from a plan or photo</b>A PDF, a CAD file or a picture</span></button><button type="button" data-b="design">${icon('design')}<span><b>Design</b>A kitchen, bath, attic or outdoor space</span></button></div>`; $('#plan-pane').append(box);
  const empty = () => { const p = P(); return !!p && !p.attic && !p.roomKind && !(p.roofs || []).length && !(p.refModels || []).length && (p.levels || []).every(l => !(l.walls || []).length && !(l.rooms || []).length && !(l.items || []).length && !l.underlay); };
  function blank() { const on = app.tool === 'select' && blankOff !== (P() && P().id) && empty() && !body.classList.contains('at-on'); if (box.hidden === on) { box.hidden = !on; body.classList.toggle('pbf-blk', on); } }
  box.onclick = e => { const b = e.target.closest('[data-b]'); if (!b) return; if (b.dataset.b === 'draw') { app.setTool('wall'); app.toast('Tap each corner of the walls. Type a length and press Enter for an exact wall.', 6000); } else if (b.dataset.b === 'plan') app.showImport(); else F.design(); };

  // ───────────────────────────────────────── Play: a slow look around that opens doors and drawers on the way
  const play = btn('pbf-play', 'Play', () => run ? F.stop() : F.play(), 'A slow look around, with doors and drawers opening'); play.setAttribute('aria-pressed', 'false'); $('#view-pane .view-btns').append(play); $('#view-pane .view-btns').classList.add('rd-all');   /* what is left in this bar shows in a kitchen too (roomui.js hides the rest of the old bar; that is in More now) */ { const w = $('#v-walk'); w.textContent = 'Walk'; w.title = 'Walk through it'; w.after(play); }
  let run = null;
  F.stop = () => { if (!run) return; const r = run; run = null; cancelAnimationFrame(r.raf); play.textContent = 'Play'; play.classList.remove('on'); play.setAttribute('aria-pressed', 'false'); const v = app.view3d; if (v) { try { if (r.openIt) v.openItem(r.openIt, false); } catch (e) { /* closed */ } v.controls.enabled = true; } if (r.eve) { try { app.outdoor.evening(r.eve0); } catch (e) { /* stays */ } } r.moves.forEach(m => { try { m.stop && m.stop(app); } catch (e) { /* stopped */ } }); };
  F.play = async () => {
    const v = app.view3d; if (!v || !v.visible) return false; if (v.walk) { v.toggleWalk(false); app.onWalk(false); } v.fit(); F.more(false); const cam = v.camera, tgt = v.controls.target.clone(), off = cam.position.clone().sub(tgt), R = Math.hypot(off.x, off.z) || 1, a0 = Math.atan2(off.z, off.x), y0 = off.y;
    const inside = $('#view-pane .view-btns').classList.contains('rd-few'), items = P().levels.flatMap(l => l.items).filter(i => i.run || i.look || i.od).map(i => i.id), can1 = []; for (const id of items) { if (can1.length >= 6) break; if (/tub|shower|wc|van-ped/.test(id)) continue; can1.push(id); }
    const T = inside ? 26000 : 32000, me = run = { raf: 0, moves: F.slots('motion'), openIt: '', eve0: !!(app.odView && app.odView.eve), eve: false }; me.moves.forEach(m => { try { m.start && m.start(app); } catch (e) { /* the rest still plays */ } });
    play.textContent = 'Stop'; play.classList.add('on'); play.setAttribute('aria-pressed', 'true'); v.controls.enabled = false; const t0 = performance.now(), dusk = !!($('#od-eve') && !$('#od-eve').hidden && app.outdoor && app.outdoor.evening); let at = -1;
    const step = now => { if (run !== me) return; const k = Math.min(1, (now - t0) / T), s = k * k * (3 - 2 * k), a = a0 + (inside ? Math.sin(s * Math.PI * 2) * 0.55 : s * Math.PI * 2), z = 1 - 0.22 * Math.sin(k * Math.PI) ** 2; cam.position.set(tgt.x + Math.cos(a) * R * z, tgt.y + y0 * (1 - 0.18 * Math.sin(k * Math.PI)), tgt.z + Math.sin(a) * R * z); cam.lookAt(tgt); v.render(true);
      if (can1.length) { const n = Math.floor(k * (can1.length + 1)) - 1; if (n !== at && n < can1.length) { at = n; if (n >= 0) { try { if (v.openItem(can1[n], true)) me.openIt = can1[n]; } catch (e) { /* the next one */ } } } }
      if (dusk && k > 0.55 && !me.eve) { me.eve = true; try { app.outdoor.evening(true); } catch (e) { /* stays day */ } }
      if (k < 1) me.raf = requestAnimationFrame(step); else { F.stop(); v.fit(); } };
    me.raf = requestAnimationFrame(step); return true;
  };
  $('#view-pane').addEventListener('pointerdown', e => { if (run && !e.target.closest('button,select')) F.stop(); }, true); $('#v-preset').addEventListener('change', F.stop, true); $('#v-walk').addEventListener('click', F.stop, true);

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) F.more(false); });
  if (P()) app.renderProps(); sync(); setTimeout(sync, 1500);
}
