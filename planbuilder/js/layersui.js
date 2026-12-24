// The ▤ Layers panel (show / hide, opacity, X-ray) and the 💲 Pricing panel (live takeoff × unit prices by layer).
// Both float over the plan / 3D; on a phone they open as a sheet from the bottom. Nothing here blocks the page.
import { LAYERS, layerState, setLayer } from './layers.js';
import { pricingByLayer } from './pricing.js';
import { RATE_LIST } from './systems.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyTxt = (q, u) => (Math.round(q * 100) / 100).toLocaleString('en-US') + ' ' + (u || '');
const pref = (k, d) => { try { const v = localStorage.getItem('pb.ui.' + k); return v == null ? d : v === '1'; } catch (e) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem('pb.ui.' + k, v ? '1' : '0'); } catch (e) { /* storage blocked */ } };

export function installLayersUI(app) {
  const stage = $('#stage');
  const pop = document.createElement('div'); pop.id = 'layers-pop'; pop.className = 'float-panel layers-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Layers');
  const dock = document.createElement('div'); dock.id = 'price-dock'; dock.className = 'float-panel price-dock price-only'; dock.hidden = true; dock.setAttribute('role', 'region'); dock.setAttribute('aria-label', 'Pricing');
  stage.append(pop, dock);

  // ---------- layers ----------
  app.layersChanged = () => {
    const P = app.project; if (!P) return;
    // a way of looking, not a drawing change: saved with the plan, not put on the Undo list
    app.lastSaved = JSON.stringify(P); P.dirty = true; app.save();
    if (app.view3d && app.view3d.visible) app.view3d.layersChanged();
    app.plan.draw();
    syncButtons(); if (!pop.hidden) renderLayers();
  };
  const syncButtons = () => {
    const st = app.project ? layerState(app.project) : { xray: false };
    ['#v-xray', '#plan-xray'].forEach(s => { const b = $(s); if (b) { b.classList.toggle('on', st.xray); b.setAttribute('aria-pressed', st.xray ? 'true' : 'false'); } });
    ['#v-layers', '#plan-layers'].forEach(s => { const b = $(s); if (b) b.classList.toggle('on', !pop.hidden); });
    ['#v-price', '#plan-price'].forEach(s => { const b = $(s); if (b) b.classList.toggle('on', !dock.hidden); });
  };
  app.syncLayerButtons = syncButtons;
  function renderLayers() {
    const P = app.project; if (!P) return;
    const st = layerState(P);
    pop.innerHTML = `<div class="fp-head"><b>▤ Layers</b><button class="fp-x" data-x aria-label="Close layers">×</button></div>
      <button class="xray-btn${st.xray ? ' on' : ''}" data-xray aria-pressed="${st.xray}">◎ X-ray: ${st.xray ? 'on — the walls, roof and finishes are see-through' : 'off'}</button>
      <div class="ly-list">${LAYERS.map(l => `<div class="ly-row${st[l.id].on ? '' : ' off'}" data-ly="${l.id}">
        <label class="ly-on" title="${esc(l.hint)}"><input type="checkbox" data-on="${l.id}"${st[l.id].on ? ' checked' : ''}><i style="background:${l.color}"></i><span>${esc(l.name)}</span></label>
        <input type="range" min="0" max="100" step="5" value="${Math.round(st[l.id].op * 100)}" data-op="${l.id}" aria-label="${esc(l.name)} opacity">
        <output>${Math.round(st[l.id].op * 100)}%</output></div>`).join('')}</div>
      <div class="fp-foot"><button class="btn small" data-all>Show all</button><button class="btn small" data-reset>Reset</button></div>
      <p class="fp-hint">Opacity is for the 3D view. A layer turned off is hidden on the plan too (walls always show there, to edit). Framing, foundation and MEP are figured from the drawing (the same as Studio).</p>`;
  }
  pop.addEventListener('click', e => {
    const P = app.project; if (!P) return;
    if (e.target.closest('[data-x]')) { pop.hidden = true; setPref('layers', false); syncButtons(); return; }
    if (e.target.closest('[data-xray]')) { setLayer(P, 'xray', !layerState(P).xray); app.layersChanged(); return; }
    if (e.target.closest('[data-all]')) { LAYERS.forEach(l => setLayer(P, l.id, { on: true, op: 1 })); app.layersChanged(); return; }
    if (e.target.closest('[data-reset]')) { delete P.settings.layers3d; app.layersChanged(); return; }
  });
  pop.addEventListener('change', e => { const id = e.target.dataset.on; if (id) { setLayer(app.project, id, { on: e.target.checked }); app.layersChanged(); } });
  // the slider fades live (no save while dragging); the change saves it
  pop.addEventListener('input', e => {
    const id = e.target.dataset.op; if (!id) return;
    const v = +e.target.value / 100; setLayer(app.project, id, { op: v, on: v > 0 ? true : undefined });
    const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value + '%';
    if (app.view3d && app.view3d.visible) app.view3d.layersChanged();
  });
  pop.addEventListener('change', e => { if (e.target.dataset.op) app.layersChanged(); });
  const toggleLayers = on => { pop.hidden = on == null ? !pop.hidden : !on; setPref('layers', !pop.hidden); if (!pop.hidden) { renderLayers(); if (window.matchMedia('(max-width: 820px)').matches) dock.hidden = true; } syncButtons(); };
  app.toggleLayers = toggleLayers;
  const xray = () => { setLayer(app.project, 'xray', !layerState(app.project).xray); app.layersChanged(); };
  app.toggleXray = xray;

  // ---------- pricing ----------
  const rateInfo = Object.fromEntries(RATE_LIST.map(([k, label, unit]) => [k, { label, unit }]));
  function renderPricing() {
    const P = app.project; if (!P || dock.hidden) return;
    const T = app.takeoff || app.takeoffNow();
    const R = pricingByLayer(P, app.catalog, T), s = P.settings || {};
    const closed = app._priceClosed || (app._priceClosed = new Set());
    const row = l => {
      const key = l.extraId ? 'x:' + l.extraId : l.category === 'structure' ? 'r:' + l.rateKey : l.productId ? 'p:' + l.productId : '';
      const val = l.missing ? '' : (Math.round(l.unitPrice * 100) / 100);
      const input = key ? `<input class="pr-in" type="number" min="0" step="0.01" inputmode="decimal" data-price="${esc(key)}" value="${val === '' ? '' : val}" placeholder="price" aria-label="Unit price: ${esc(l.name)}" title="${l.category === 'structure' && rateInfo[l.rateKey] ? esc('Studio rate: ' + rateInfo[l.rateKey].label + ' (every line at this rate)') : 'Installed unit price for this plan (material + labor). Blank = use the catalog / CRM price.'}">` : '';
      return `<tr class="${l.missing ? 'miss' : ''}"><td class="pr-name">${esc(l.name)}<small>${esc(l.from || (l.missing ? 'no price yet' : ''))}</small></td><td class="num">${l.measure ? '—' : qtyTxt(l.qty, l.unit)}</td><td class="num pr-unit">${input}<span class="per">/${esc(l.unit || '')}</span></td><td class="num pr-ext">${l.missing ? '<span class="noprice">— no price</span>' : money(l.total)}</td></tr>`;
    };
    const t = R.totals || {};
    dock.innerHTML = `<div class="fp-head"><b>💲 Pricing</b><span class="pr-total" data-grand>${money(t.grand || 0)}</span><button class="fp-x" data-x aria-label="Close pricing">×</button></div>
      <div class="pr-sum">${R.priced} of ${R.lines} lines priced${R.missing ? ` · <b class="pr-miss" data-missing="${R.missing}">${R.missing} with no price — not in the total</b>` : ''}</div>
      <label class="pr-struct"><input type="checkbox" data-struct${s.includeStructure ? ' checked' : ''}> Include framing, foundation &amp; MEP (figured from the drawing)</label>
      <div class="pr-groups">${R.groups.map(g => `<details class="pr-g" data-g="${g.id}"${closed.has(g.id) ? '' : ' open'}><summary><i style="background:${g.color}"></i><span>${esc(g.name)}</span>${g.missing ? `<em>${g.missing} no price</em>` : ''}<b data-sub="${g.id}">${money(g.subtotal)}</b></summary>
        <table class="pr-t"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit $</th><th class="num">Total</th></tr></thead><tbody>${g.lines.map(row).join('')}</tbody></table></details>`).join('') || '<p class="fp-hint">Nothing to price yet: draw rooms, walls, a roof or place products.</p>'}</div>
      <table class="pr-foot"><tr><td>Priced lines</td><td class="num">${money(R.direct)}</td></tr>
        ${t.tax ? `<tr><td>Sales tax</td><td class="num">${money(t.tax)}</td></tr>` : ''}${t.overhead ? `<tr><td>Overhead</td><td class="num">${money(t.overhead)}</td></tr>` : ''}${t.profit ? `<tr><td>Profit</td><td class="num">${money(t.profit)}</td></tr>` : ''}
        <tr class="grand"><td>Total${R.missing ? ` <small>(${R.missing} line${R.missing === 1 ? '' : 's'} not priced)</small>` : ''}</td><td class="num">${money(t.grand || 0)}</td></tr></table>
      <p class="fp-hint">Prices come from the CRM (linked in 📦 Catalog → 🔗 CRM prices), prices typed in the catalog, a price list, or a price typed here for this plan. Nothing is made up: a line with no price shows "— no price" and adds $0.</p>`;
  }
  app.renderPricing = renderPricing;
  dock.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) { dock.hidden = true; setPref('price', false); syncButtons(); }
  });
  dock.addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('details[data-g]'); if (!d) return; const c = app._priceClosed || (app._priceClosed = new Set()); if (d.open) c.delete(d.dataset.g); else c.add(d.dataset.g); }, true);
  dock.addEventListener('change', e => {
    const P = app.project; if (!P) return;
    if (e.target.matches('[data-struct]')) { P.settings.includeStructure = e.target.checked; app.commit(e.target.checked ? 'Framing, foundation & MEP priced' : 'Framing, foundation & MEP not priced'); return; }
    const k = e.target.dataset.price; if (!k) return;
    const raw = String(e.target.value).trim(), v = raw === '' ? null : +raw;
    if (v != null && !(isFinite(v) && v >= 0)) { e.target.value = ''; return; }
    const [kind, id] = [k.slice(0, 1), k.slice(2)];
    if (kind === 'p') { P.unitPrices = P.unitPrices || {}; if (v == null) delete P.unitPrices[id]; else P.unitPrices[id] = v; }
    else if (kind === 'r') { P.settings.sysRates = P.settings.sysRates || {}; if (v == null) delete P.settings.sysRates[id]; else P.settings.sysRates[id] = v; }
    else if (kind === 'x') { const x = (P.extraLines || []).find(z => z.id === id); if (!x) return; x.price = v == null ? '' : v; x.labor = v == null ? x.labor : ''; }
    app.commit(v == null ? 'Unit price cleared' : 'Unit price');
  });
  const togglePrice = on => { dock.hidden = on == null ? !dock.hidden : !on; setPref('price', !dock.hidden); if (!dock.hidden) { renderPricing(); if (window.matchMedia('(max-width: 820px)').matches) pop.hidden = true; } syncButtons(); };
  app.togglePricing = togglePrice;

  // ---------- buttons ----------
  const on = (sel, fn) => { const b = $(sel); if (b) b.addEventListener('click', e => { e.stopPropagation(); fn(); }); };
  on('#v-layers', () => toggleLayers()); on('#plan-layers', () => toggleLayers());
  on('#v-xray', xray); on('#plan-xray', xray);
  on('#v-price', () => togglePrice()); on('#plan-price', () => togglePrice());
  // panels belong to the plan / 3D views
  const origView = app.setView.bind(app);
  app.setView = async v => { const r = await origView(v); const drawing = v === 'plan' || v === 'split' || v === '3d'; stage.classList.toggle('no-float', !drawing); if (drawing && !dock.hidden) renderPricing(); return r; };
  const origRefresh = app.refresh.bind(app);
  app.refresh = (full = true, fast = false) => { origRefresh(full, fast); if (!fast && !dock.hidden) renderPricing(); if (!fast) syncButtons(); };
  const phone = window.matchMedia('(max-width: 820px)').matches;
  if (pref('layers', false) && !phone) toggleLayers(true);
  if (pref('price', false) && !phone) togglePrice(true);
  syncButtons();
}
