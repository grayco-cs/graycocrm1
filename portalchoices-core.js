/* ============================================================================
   GrayCo — 🎨 CUSTOMER CHOICES BY CATEGORY (patch PORTALCHOICES, owner 12/15: "Make sure customer portals have choices on their
   portal for their jobs, whether it's roofing, painting, etc.").   portalchoices-core.js — pure, no network, no timers.
   Shared by the CRM page (index.html patch PORTALCHOICES), the customer portal (portal-choices.js) and the server
   (netlify/functions/_lib/portalchoices.js).

   It builds on what is there (patch CH / SEL): the job's choice records live in gc_kv "selectionChoices" (+ the job's copy,
   project.portalChoices); what the customer does is in gc_kv "selectionResponses" (written only by the portal function).
   A record made here carries pc:1 and portal:false, so the older "Your selections" card never shows it twice; it shows in
   the customer's portal only once staff PUBLISH it (pub = { at, by }). Nothing is sent to anyone by publishing.

   THE CATALOG ADAPTER: adaptCatalog(any) reads whatever finish catalog exists — the shared 📚 Product library records
   (cat / brand / line / color / hex / photo / price) and a store catalog's customer read shape (items | products | colors |
   finishes with name / code / sku / hex / image / url / category / tier / upgrade). Prices are kept for STAFF only;
   customerOption() is the one whitelist a customer ever gets (no price, ever).

   STATE of one choice (stateOf): open → submitted (the customer's latest pick, changeable) → locked (staff lock it, or approve
   the ✅ "Customer submitted choices" card). A change after the lock is a change-order request (portal-req's path).
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GCPortalChoices = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ var t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function num(v){ var n = Number(v); return isFinite(n) ? n : null; }
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24); }
function okHttps(u){ return /^https:\/\/[^\s"'<>]+$/i.test(s(u)) ? s(u) : ''; }
function okHex(h){ h = s(h); if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; return /^#[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : ''; }
function okRef(r){ return /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(r)) ? s(r) : ''; }

/* ── the categories staff can turn on for a job (roofs first, the owner's order) ── */
var GROUPS = [
  { key: 'roof',       en: 'Roofing — shingle & color', es: 'Techo — teja y color',        re: /shingle|roof|metal roof/i },
  { key: 'paint',      en: 'Paint colors',              es: 'Colores de pintura',          re: /paint|stain|color/i, perArea: true, areas: ['Exterior body', 'Exterior trim'] },
  { key: 'siding',     en: 'Siding',                    es: 'Revestimiento (siding)',      re: /siding/i },
  { key: 'tile',       en: 'Tile',                      es: 'Azulejo',                     re: /tile|backsplash/i, perArea: true, areas: ['Bathroom'] },
  { key: 'flooring',   en: 'Flooring',                  es: 'Pisos',                       re: /floor|lvp|vinyl plank|carpet|hardwood|laminate/i, perArea: true, areas: ['Main floor'] },
  { key: 'fixtures',   en: 'Fixtures',                  es: 'Accesorios (grifos, luces)',  re: /fixture|faucet|plumbing|lighting|light|hardware|sink|toilet/i, perArea: true, areas: ['Kitchen'] },
  { key: 'cabinets',   en: 'Cabinets',                  es: 'Gabinetes',                   re: /cabinet/i },
  { key: 'countertops', en: 'Countertops',              es: 'Encimeras',                   re: /counter|quartz|granite/i },
  { key: 'gutters',    en: 'Gutters',                   es: 'Canaletas',                   re: /gutter/i },
  { key: 'windows',    en: 'Windows',                   es: 'Ventanas',                    re: /window/i },
  { key: 'doors',      en: 'Doors',                     es: 'Puertas',                     re: /door/i },
  { key: 'trim',       en: 'Trim',                      es: 'Molduras',                    re: /trim|drip edge|flashing/i }
];
var BYKEY = {}; GROUPS.forEach(function(g){ BYKEY[g.key] = g; });
function groupLabel(key, lang){ var g = BYKEY[s(key)]; return g ? (lang === 'es' ? g.es : g.en) : ''; }
function groupOf(cat){ cat = s(cat); if (!cat) return ''; for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].re.test(cat)) return GROUPS[i].key; return ''; }

/* ── tiers: good / better / best (or standard / upgrade / premium, or 1 / 2 / 3) ── */
function tierRank(t){
  var n = num(t); if (n != null && n >= 1 && n <= 5) return Math.round(n);
  t = low(t); if (!t) return 0;
  if (/^(good|standard|builder|basic|base|allowance)/.test(t)) return 1;
  if (/^(better|mid|upgrade|plus)/.test(t)) return 2;
  if (/^(best|premium|luxury|designer)/.test(t)) return 3;
  return 0;
}

/* ── THE CATALOG ADAPTER: anything in → one shape out ─────────────────────────
   { id, cat, group, brand, line, name, code, hex, img, link, tier, upgrade, price, unit }  (price / unit: staff only) */
function pick(o, keys){ for (var i = 0; i < keys.length; i++) { var v = o[keys[i]]; if (v != null && s(v) !== '') return v; } return ''; }
function normItem(x, i){
  if (!x || typeof x !== 'object' || x.removed || x.archived || x.deleted) return null;
  var cat = s(pick(x, ['cat', 'category', 'kind', 'type', 'trade']));
  var name = s(pick(x, ['color', 'colorName', 'name', 'title', 'label', 'finish']));
  var line = s(pick(x, ['line', 'productLine', 'series', 'collection']));
  if (!name) name = line;
  if (!name) return null;
  var img = s(pick(x, ['img', 'image', 'imageUrl', 'imgUrl', 'swatch', 'swatchUrl', 'photo', 'thumb']));
  var price = num(pick(x, ['price', 'unitPrice', 'cost', 'storePrice']));
  var id = s(pick(x, ['id', 'sku', 'code', 'colorNumber'])) || ('cat_' + slug(cat) + '_' + slug(line) + '_' + slug(name) + '_' + i);
  return {
    id: clip(id.replace(/[^A-Za-z0-9_.:-]/g, '_'), 80), cat: clip(cat, 60), group: s(x.group) && BYKEY[s(x.group)] ? s(x.group) : groupOf(cat + ' ' + line),
    brand: clip(pick(x, ['brand', 'manufacturer', 'vendor', 'store', 'maker']), 60), line: clip(line === name ? '' : line, 80), name: clip(name, 80),
    code: clip(pick(x, ['code', 'colorNumber', 'colorCode', 'sku', 'model', 'itemNumber']), 40), hex: okHex(pick(x, ['hex', 'rgb', 'colorHex'])),
    img: okHttps(img) || okRef(img), link: okHttps(pick(x, ['link', 'url', 'productUrl', 'href'])), tier: s(pick(x, ['tier', 'grade', 'level'])).slice(0, 20),
    upgrade: x.upgrade === true || x.isUpgrade === true, price: price, unit: clip(pick(x, ['unit', 'uom']), 12)
  };
}
/* the 📚 Product library (patch CH): a line with colors offers its colors; a line with none offers itself */
function fromLibrary(list){
  var live = arr(list).filter(function(r){ return !r.removed && s(r.cat); }), withColor = {};
  live.forEach(function(r){ if (s(r.color)) withColor[low(r.cat) + '|' + low(r.brand) + '|' + low(r.line)] = 1; });
  return live.filter(function(r){ return s(r.color) || (s(r.line) && !withColor[low(r.cat) + '|' + low(r.brand) + '|' + low(r.line)]); })
    .map(function(r){ return { id: s(r.id), cat: r.cat, brand: r.brand, line: r.line, color: s(r.color) || s(r.line), hex: r.hex, photo: r.photo, price: r.price, unit: r.unit, tier: r.tier, upgrade: r.upgrade }; });
}
function adaptCatalog(src){
  var out = [], seen = {};
  function add(list){ arr(list).forEach(function(x, i){ var it = normItem(x, out.length + i); if (it && !seen[it.id]) { seen[it.id] = 1; out.push(it); } }); }
  (Array.isArray(src) ? src : [src]).forEach(function(c){
    if (!c) return;
    if (Array.isArray(c)) { add(c); return; }
    if (typeof c !== 'object') return;
    if (c.library) add(fromLibrary(c.library));
    ['items', 'products', 'colors', 'finishes', 'options'].forEach(function(k){ if (Array.isArray(c[k])) add(c[k]); });
    if (c.categories && typeof c.categories === 'object' && !Array.isArray(c.categories)) Object.keys(c.categories).forEach(function(k){ add(arr(c.categories[k]).map(function(x){ return Object.assign({ cat: k }, x); })); });
  });
  return out;
}

/* ── what one group offers: its items, an allowed list, an allowance tier ── */
function optionsFor(key, catalog, o){
  o = o || {};
  var allow = Array.isArray(o.allow) && o.allow.length ? o.allow.map(s) : null, max = tierRank(o.tier);
  var list = arr(catalog).filter(function(it){ return it.group === key; });
  if (allow) list = list.filter(function(it){ return allow.indexOf(it.id) > -1; });
  var out = [];
  list.forEach(function(it){
    var r = tierRank(it.tier), up = !!it.upgrade;
    if (max && r > max) { if (!o.allowUpgrades) return; up = true; }
    out.push({ id: it.id, label: it.name, color: it.name, brand: it.brand, line: it.line, code: it.code, hex: it.hex, img: it.img, link: it.link, tier: it.tier, upgrade: up,
      price: it.price, unit: it.unit, cat: it.cat });
  });
  return out.slice(0, 80);
}

/* ── the records a staff plan makes (one per group, or one per area for paint / tile / flooring / fixtures) ── */
function cleanAreas(v){ return (Array.isArray(v) ? v : s(v).split(/[,\n;]+/)).map(function(a){ return clip(s(a).replace(/[<>]/g, ''), 60); }).filter(Boolean).filter(function(a, i, l){ return l.indexOf(a) === i; }).slice(0, 20); }
function makeRecords(plan, catalog, me, nowIso, rnd){
  plan = plan || {}; var out = [], n = 0;
  rnd = rnd || function(){ return Math.random().toString(36).slice(2, 7); };
  arr(plan.groups).forEach(function(g){
    var G = BYKEY[s(g.key)]; if (!G) return;
    var opts = optionsFor(G.key, catalog, g);
    var areas = G.perArea ? cleanAreas(g.areas) : [];
    (areas.length ? areas : ['']).forEach(function(area){
      out.push({ id: 'pc_' + G.key + (area ? '_' + slug(area) : '') + '_' + Date.parse(nowIso).toString(36) + (n++) + rnd(), pc: 1, portal: false,
        group: G.key, cat: G.en, title: G.en, area: area, options: opts, tier: s(g.tier).slice(0, 20), allowUpgrades: !!g.allowUpgrades,
        dueBy: /^\d{4}-\d{2}-\d{2}$/.test(s(plan.dueBy)) ? s(plan.dueBy) : '', note: clip(g.note || plan.note, 300), at: nowIso, by: s(me), offerAt: nowIso, pub: null });
    });
  });
  return out;
}
function isPc(c){ return !!(c && c.pc && s(c.id).indexOf('pc_') === 0); }
function published(c){ return isPc(c) && !c.removed && !!(c.pub && c.pub.at); }

/* ── THE ONE RULE: the state of a choice from the customer's records ── */
function stateOf(c, resps){
  var mine = arr(resps).filter(function(r){ return s(r.choiceId) === s(c.id) && /^pc_/.test(s(r.kind)); }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : s(a.at) > s(b.at) ? 1 : 0; });
  var lock = null, pk = null, ch = null, offer = s(c.offerAt || c.at);
  mine.forEach(function(r){
    if (r.kind === 'pc_lock') { lock = r; ch = null; }
    else if (r.kind === 'pc_unlock') lock = null;
    else if (r.kind === 'pc_pick' && s(r.at) >= offer && (!lock)) pk = r;
    else if (r.kind === 'pc_change' && lock) ch = r;
  });
  if (pk && !arr(c.options).some(function(o){ return s(o.id) === s(pk.optionId); }) && !lock) pk = null;   /* the option was taken off: pick again */
  if (lock) return { status: 'locked', pick: { optionId: s(lock.optionId), label: s(lock.label), note: s(lock.note), at: s(lock.pickAt || lock.at) }, lock: lock, change: ch };
  if (pk) return { status: 'submitted', pick: { optionId: s(pk.optionId), label: s(pk.label), note: s(pk.note), at: s(pk.at), by: s(pk.name) } };
  return { status: 'open' };
}

/* ── the customer's whitelist (never a price, a cost, a staff name or a supplier account) ── */
function customerOption(o, signed){
  var img = okHttps(o.img) || (signed && okRef(o.img) ? s(signed[o.img]) : '');
  return { id: s(o.id), label: clip(o.label, 80), brand: clip(o.brand, 60), line: clip(o.line, 80), code: clip(o.code, 40), hex: okHex(o.hex), img: okHttps(img), link: okHttps(o.link), upgrade: !!o.upgrade };
}
function customerView(records, resps, signed){
  var items = arr(records).filter(published).map(function(c){
    var st = stateOf(c, resps);
    var it = { id: s(c.id), group: s(c.group), title: clip(c.title || groupLabel(c.group, 'en'), 80), area: clip(c.area, 60), note: clip(c.note, 300), dueBy: s(c.dueBy).slice(0, 10), status: st.status,
      options: arr(c.options).slice(0, 80).map(function(o){ return customerOption(o, signed); }) };
    if (st.pick) it.pick = { optionId: st.pick.optionId, label: clip(st.pick.label, 120), note: clip(st.pick.note, 300), at: st.pick.at };
    if (st.lock) it.locked = { at: s(st.lock.at) };
    if (st.change) it.change = { at: s(st.change.at), ref: s(st.change.reqId) };
    return it;
  });
  var n = { total: items.length, open: 0, submitted: 0, locked: 0 };
  items.forEach(function(x){ n[x.status]++; });
  return { items: items, counts: n };
}
function imageRefs(records){ var r = []; arr(records).filter(published).forEach(function(c){ arr(c.options).forEach(function(o){ if (okRef(o.img)) r.push(o.img); }); }); return r; }

/* ── a submission: every pick checked against what staff published ── */
function checkSubmit(records, resps, picks){
  if (!Array.isArray(picks) || !picks.length) return { error: 'Pick at least one choice.' };
  if (picks.length > 60) return { error: 'Bad request' };
  var by = {}, seen = {}, out = [];
  arr(records).filter(published).forEach(function(c){ by[s(c.id)] = c; });
  for (var i = 0; i < picks.length; i++) {
    var x = picks[i] || {}, cid = s(x.choiceId), oid = s(x.optionId);
    if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(cid) || !/^[A-Za-z0-9_.:-]{1,90}$/.test(oid) || seen[cid]) return { error: 'Bad request' };
    seen[cid] = 1;
    var c = by[cid]; if (!c) return { error: 'That choice is not on your job.', code: 404 };
    var st = stateOf(c, resps); if (st.status === 'locked') return { error: 'This choice is locked — use "Ask for a change".', code: 409, locked: cid };
    var o = arr(c.options).find(function(y){ return s(y.id) === oid; }); if (!o) return { error: 'That option is not one you can pick.' };
    var note = clip(s(x.note).replace(/[\u0000-\u001f\u007f<>]/g, ' '), 300);
    if (st.status === 'submitted' && st.pick.optionId === oid && st.pick.note === note) continue;   /* unchanged */
    out.push({ c: c, o: o, note: note });
  }
  return { ok: true, picks: out };
}

/* ── for the estimate / PO: what was chosen, as items (never a quantity made up here) ── */
function selectedItems(records, resps){
  var out = [];
  arr(records).filter(published).forEach(function(c){
    var st = stateOf(c, resps); if (!st.pick) return;
    var o = arr(c.options).find(function(y){ return s(y.id) === st.pick.optionId; }) || {};
    out.push({ choiceId: s(c.id), group: s(c.group), cat: s(o.cat) || s(c.cat), area: s(c.area), brand: s(o.brand), line: s(o.line), name: s(o.label) || st.pick.label, code: s(o.code),
      desc: [groupLabel(c.group, 'en') || c.title, c.area, [o.brand, o.line].filter(Boolean).join(' '), s(o.label) || st.pick.label, o.code ? '#' + o.code : ''].filter(function(v){ return s(v); }).join(' — '),
      qty: '', unit: '', upgrade: !!o.upgrade, locked: st.status === 'locked', note: st.pick.note });
  });
  return out;
}

/* ── who may set choices up on a job: admin, the office, an estimator, the job's PM / APM (by role on the job, never a fixed name) ── */
function canEdit(u, p){
  u = u || {}; p = p || {};
  var role = low(u.role) + ' ' + low(u.profile);
  if (u.isAdmin || u.isOffice || /\b(admin|owner|office|estimat)/.test(role)) return true;
  var me = [low(u.name), low(u.email)].filter(Boolean);
  return [p.pm, p.projectManager, p.pmEmail, p.apm, p.assistantPm, p.apmEmail].some(function(v){ return low(v) && me.indexOf(low(v)) > -1; });
}

/* ── the portal's words (English / Español) ── */
var L = {
  en: { title: '🎨 Choices for your project', intro: 'Pick one for each item, add a note if you like, then tap “Submit my choices”. You can change them until your Project Manager locks them.',
    todo: '{n} to pick', allSet: 'All picked', locked: '🔒 Locked', submitted: '✓ Submitted — you can still change it', open: 'Please pick one', due: 'Please pick by {d}',
    upgrade: 'Upgrade — your PM will confirm the cost', note: 'Note (optional)', notePh: 'e.g. match the neighbor’s trim', submit: 'Submit my choices', submitN: 'Submit my choices ({n})',
    saving: 'Saving…', saved: '✓ Thank you — your choices are saved. Your Project Manager will look them over.', nothing: 'Tap an option to pick it.', name: 'Your name (optional)',
    change: 'Ask for a change', changeT: 'What would you like instead?', changeSend: 'Send my change request', changeSent: '✓ Change requested — your Project Manager will get back to you.',
    changeOpen: '⏳ Change requested', changeWhy: 'Locked choices change through a change order. Tell us what you would like.', yours: 'Your pick: ', see: 'See it', code: '#',
    noConn: 'No connection — check your signal and try again.', fail: 'That did not work — please call GrayCo 901-585-0944.', preview: 'Preview — only the customer can pick.',
    screens: 'Colors on screens can vary — ask your Project Manager for a sample.', in3d: '🧊 See it in 3D' },
  es: { title: '🎨 Opciones para su proyecto', intro: 'Elija una para cada artículo, agregue una nota si quiere y toque “Enviar mis opciones”. Puede cambiarlas hasta que su gerente de proyecto las bloquee.',
    todo: '{n} por elegir', allSet: 'Todo elegido', locked: '🔒 Bloqueada', submitted: '✓ Enviada — todavía puede cambiarla', open: 'Por favor elija una', due: 'Por favor elija antes del {d}',
    upgrade: 'Mejora — su gerente de proyecto confirmará el costo', note: 'Nota (opcional)', notePh: 'p. ej. igual a la moldura del vecino', submit: 'Enviar mis opciones', submitN: 'Enviar mis opciones ({n})',
    saving: 'Guardando…', saved: '✓ Gracias — sus opciones están guardadas. Su gerente de proyecto las revisará.', nothing: 'Toque una opción para elegirla.', name: 'Su nombre (opcional)',
    change: 'Pedir un cambio', changeT: '¿Qué le gustaría en su lugar?', changeSend: 'Enviar mi solicitud de cambio', changeSent: '✓ Cambio solicitado — su gerente de proyecto le responderá.',
    changeOpen: '⏳ Cambio solicitado', changeWhy: 'Las opciones bloqueadas se cambian con una orden de cambio. Díganos qué le gustaría.', yours: 'Su elección: ', see: 'Ver', code: '#',
    noConn: 'Sin conexión — revise su señal e intente de nuevo.', fail: 'No funcionó — por favor llame a GrayCo 901-585-0944.', preview: 'Vista previa — solo el cliente puede elegir.',
    screens: 'Los colores en pantalla pueden variar — pida una muestra a su gerente de proyecto.', in3d: '🧊 Verlo en 3D' }
};
function t(lang, k, v){ var x = (L[lang] || L.en)[k] || L.en[k] || k; if (v) Object.keys(v).forEach(function(q){ x = x.replace('{' + q + '}', v[q]); }); return x; }

return { GROUPS: GROUPS, groupLabel: groupLabel, groupOf: groupOf, tierRank: tierRank, normItem: normItem, fromLibrary: fromLibrary, adaptCatalog: adaptCatalog, optionsFor: optionsFor,
  cleanAreas: cleanAreas, makeRecords: makeRecords, isPc: isPc, published: published, stateOf: stateOf, customerOption: customerOption, customerView: customerView, imageRefs: imageRefs,
  checkSubmit: checkSubmit, selectedItems: selectedItems, canEdit: canEdit, L: L, t: t };
});
