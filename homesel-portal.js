/* GrayCo portal — patch HOMESEL: "🏠 Home record & selections" on the customer's Home (owner 12/17).
   Their home's colors and materials room by room — what they have now and what they may want (floors, paint, roofing, cabinets,
   everything) — kept with the HOUSE across every job. Staff "Please choose / please OK" requests show here with photos of the
   samples: ✅ OK this one or 💬 a question. Prices never show unless staff turned "Show price to customer" on for that option
   (the server strips them otherwise). Everything goes through /.netlify/functions/homesel with the page's own link code or
   signed-in session; the server checks every input. EN / ES follow the portal's language. Never on the sub portal.
   No timers: it loads when Home shows. Registers itself on the portal home's feature list as "Home record & selections". */
(function(){
'use strict';
if (window.__GC_HOMESEL_P__) return; window.__GC_HOMESEL_P__ = true;
var HS = window.GCHomeSel; if (!HS) return;
var FN = '/.netlify/functions/homesel', TILE = { id: 'homesel', name: 'Home record & selections', el: 'gchs' };
try { var reg = window.GCPortalTiles = window.GCPortalTiles || []; if (Array.isArray(reg) && !reg.some(function(x){ return x && x.id === TILE.id; })) reg.push(TILE); } catch (e) {}
var token = '';
try { var m = /(?:^#|&)t=([A-Za-z0-9_-]{20,80})/.exec(location.hash || ''); if (m) token = m[1]; } catch (e) {}
try { if (!token) token = localStorage.getItem('gc_portal_t') || ''; } catch (e) {}
var PREVIEW = /(?:^#|&)p=1(?:&|$)/.test(location.hash || '');
function sess(){ try { return token ? '' : (localStorage.getItem('gc_portal_s') || ''); } catch (e) { return ''; } }
function pid(){ try { return String(window.PID || ''); } catch (e) { return ''; } }
function lang(){ return /^es/i.test(document.documentElement.lang || '') ? 'es' : 'en'; }
function T(k, v){ return HS.t(lang(), k, v); }
function s(v){ return v == null ? '' : String(v).trim(); }
var D = null, card = null, started = false, lastPid = '', busy = false, msg = '', msgBad = false, form = null, filter = 'all', askOpen = {}, askText = {}, nameV = '';

function h(tag, attrs, kids){
  var el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function(k){
    var v = attrs[k]; if (v == null || v === false) return;
    if (k === 'text') el.textContent = v;
    else if (k === 'on') Object.keys(v).forEach(function(e){ el.addEventListener(e, v[e]); });
    else if ((k === 'href' || k === 'src') && !/^https:\/\//i.test(String(v))) return;
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  (kids || []).forEach(function(c){ if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function usd(n){ n = Number(n); return isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''; }
function css(){
  if (document.getElementById('gchs-css')) return;
  var st = document.createElement('style'); st.id = 'gchs-css';
  st.textContent = '.gchs{min-width:0}.gchs h3{margin:6px 0 0;font-size:15px}.gchs .muted{font-size:13px;color:var(--mute,#55626F)}'
    + '.gchs-req{border:1px solid var(--edge,#E2DCCD);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;background:#FFFDF7}'
    + '.gchs-req.open{border-color:var(--gold,#D4A017);box-shadow:0 0 0 2px rgba(212,160,23,.18)}'
    + '.gchs-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}'
    + '.gchs-opt{display:flex;flex-direction:column;gap:6px;border:2px solid var(--edge,#E2DCCD);border-radius:12px;padding:6px;background:#fff;min-width:0}'
    + '.gchs-opt.on{border-color:#1D5E2C;background:#EEF7EF}'
    + '.gchs-ph{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:#E9E4D8;display:block}'
    + '.gchs-noph{width:100%;aspect-ratio:4/3;border-radius:8px;background:#F1ECE1;display:flex;align-items:center;justify-content:center;font-size:28px}'
    + '.gchs-l{font-size:14px;font-weight:700;overflow-wrap:anywhere}.gchs-s{font-size:12px;color:var(--mute,#55626F);overflow-wrap:anywhere}'
    + '.gchs-b{min-height:44px;border-radius:10px;border:1px solid #C9C2B2;background:#fff;color:var(--ink,#14202E);font:inherit;font-size:14px;font-weight:700;cursor:pointer;padding:0 12px}'
    + '.gchs-b.gold{background:var(--gold,#D4A017);border-color:var(--gold,#D4A017);color:#1F1A0E}.gchs-b.ok{background:#1D5E2C;border-color:#1D5E2C;color:#fff}'
    + '.gchs-b:disabled{opacity:.55;cursor:default}.gchs-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;min-width:0}'
    + '.gchs-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;-webkit-overflow-scrolling:touch}.gchs-chip{flex:0 0 auto;min-height:36px;border-radius:999px;border:1px solid #D9D2C3;background:#fff;font:inherit;font-size:13px;font-weight:700;padding:0 12px;cursor:pointer;color:var(--ink,#14202E)}'
    + '.gchs-chip.on{background:var(--ink,#14202E);color:#fff;border-color:var(--ink,#14202E)}'
    + '.gchs-ent{display:flex;gap:10px;align-items:flex-start;border-top:1px solid var(--rule,#EFEAE0);padding-top:10px;min-width:0}'
    + '.gchs-th{width:64px;height:64px;flex:0 0 64px;border-radius:10px;object-fit:cover;background:#F1ECE1;display:flex;align-items:center;justify-content:center;font-size:24px}'
    + '.gchs-badge{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:2px 8px;background:#F1ECE1;color:#5A4A1E;margin-top:2px}'
    + '.gchs-badge.approved{background:#E3F1E5;color:#1D5E2C}.gchs-badge.wanted{background:#FCF0CF;color:#7A5200}.gchs-badge.selected{background:#E6EEF7;color:#2D4A6B}'
    + '.gchs input,.gchs select,.gchs textarea{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #C9C2B2;border-radius:10px;padding:8px 10px;font:inherit;font-size:16px;background:#fff;color:var(--ink,#14202E)}'
    + '.gchs textarea{min-height:70px}.gchs label{font-size:13px;font-weight:700;display:flex;flex-direction:column;gap:4px;min-width:0}'
    + '.gchs-form{border:1px dashed var(--edge,#E2DCCD);border-radius:14px;padding:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px}.gchs-form .full{grid-column:1/-1}'
    + '@media(max-width:520px){.gchs-form{grid-template-columns:1fr}}'
    + '.gchs-msg{font-size:14px;font-weight:600;color:#1D5E2C}.gchs-msg.bad{color:#9b1c1c}.gchs-thread{font-size:13px;display:flex;flex-direction:column;gap:4px}'
    + '.gchs-thread div{background:#F6F2E8;border-radius:10px;padding:6px 8px;overflow-wrap:anywhere}.gchs-thread div.us{background:#EEF2F7}'
    + '.gchs-pics{display:flex;gap:6px;flex-wrap:wrap}.gchs-pics img{width:56px;height:56px;object-fit:cover;border-radius:8px}';
  document.head.appendChild(st);
}
function api(body){
  var hd = sess() ? { 'Content-Type': 'application/json', 'x-portal-session': sess() } : { 'Content-Type': 'application/json', 'x-portal-token': token };
  return fetch(FN, { method: 'POST', headers: hd, body: JSON.stringify(Object.assign({ lang: lang() }, PREVIEW ? { preview: true } : {}, sess() ? { projectId: pid() || undefined } : {}, body)) })
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { status: r.status, data: j || {} }; }); }, function(){ return { status: 0, data: { error: T('noConn') } }; });
}
function load(){ return api({ action: 'view' }).then(function(r){ if (r.status === 200 && r.data.ok) { D = r.data; paint(); } }); }
function say(t, bad){ msg = t || ''; msgBad = !!bad; }
function done(r, okText){
  busy = false;
  if (r.status === 200 && r.data && r.data.ok) { D = r.data; say(okText || T('saved')); } else say((r.data && r.data.error) || T('noConn'), true);
  paint();
}

/* a photo from the phone → a JPEG no bigger than 1600 px (the server keeps it private) */
function shrink(file){
  return new Promise(function(res){
    if (!file || !/^image\//.test(file.type)) return res(null);
    var rd = new FileReader();
    rd.onload = function(){ var img = new Image(); img.onload = function(){ var k = Math.min(1, 1600 / Math.max(img.width, img.height)); var c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); try { res(c.toDataURL('image/jpeg', 0.82)); } catch (e) { res(null); } }; img.onerror = function(){ res(null); }; img.src = rd.result; };
    rd.onerror = function(){ res(null); }; rd.readAsDataURL(file);
  });
}

function photoEl(url, alt){ return url ? h('a', { href: url, target: '_blank', rel: 'noopener', 'aria-label': T('view') }, [h('img', { class: 'gchs-ph', src: url, alt: alt || '', loading: 'lazy' })]) : h('div', { class: 'gchs-noph', 'aria-hidden': 'true', text: '🎨' }); }
function subLine(o){ return [o.brand, o.product && o.product !== o.label ? o.product : '', o.color && o.color !== o.label ? o.color : '', o.code, o.finish].filter(Boolean).join(' · '); }
function reqEl(q){
  var open = q.state === 'open', box = h('div', { class: 'gchs-req' + (open ? ' open' : ''), 'data-req': q.id });
  box.appendChild(h('div', { class: 'gchs-l', text: (open ? '👉 ' : '✓ ') + q.title }));
  if (q.question) box.appendChild(h('div', { class: 'muted', text: q.question }));
  if (q.due && open) box.appendChild(h('div', { class: 'gchs-s', text: T('due', { d: q.due }) }));
  var grid = h('div', { class: 'gchs-opts' });
  q.options.forEach(function(o){
    var on = q.answer && q.answer.optionId === o.id;
    var el = h('div', { class: 'gchs-opt' + (on ? ' on' : ''), 'data-opt': o.id }, [photoEl(o.photos[0], o.label), h('div', { class: 'gchs-l', text: o.label }), subLine(o) ? h('div', { class: 'gchs-s', text: subLine(o) }) : null,
      o.note ? h('div', { class: 'gchs-s', text: o.note }) : null, o.price != null ? h('div', { class: 'gchs-s', text: T('price') + ': ' + usd(o.price) + (o.unit ? ' / ' + o.unit : '') }) : null,
      o.photos.length > 1 ? h('div', { class: 'gchs-pics' }, o.photos.slice(1, 4).map(function(u){ return h('a', { href: u, target: '_blank', rel: 'noopener' }, [h('img', { src: u, alt: '', loading: 'lazy' })]); })) : null,
      o.link ? h('a', { href: o.link, target: '_blank', rel: 'noopener', class: 'gchs-s', text: '↗ ' + (lang() === 'es' ? 'Ver el producto' : 'See the product') }) : null,
      on ? h('div', { class: 'gchs-s', style: 'color:#1D5E2C;font-weight:800', text: T('chosen') }) : h('button', { type: 'button', class: 'gchs-b ok', 'data-ok': o.id, disabled: busy || PREVIEW, text: T('ok'), on: { click: function(){ answer(q, o); } } })]);
    grid.appendChild(el);
  });
  box.appendChild(grid);
  if (q.thread.length) box.appendChild(h('div', { class: 'gchs-thread' }, q.thread.map(function(m){ return h('div', { class: m.who === 'GrayCo' ? 'us' : '', text: m.who + ': ' + m.text }); })));
  if (askOpen[q.id]) {
    var ta = h('textarea', { 'aria-label': T('askPh'), placeholder: T('askPh'), maxlength: '800', 'data-ask': q.id }); ta.value = askText[q.id] || ''; ta.addEventListener('input', function(){ askText[q.id] = ta.value; });
    box.appendChild(ta);
    box.appendChild(h('div', { class: 'gchs-row' }, [h('button', { type: 'button', class: 'gchs-b gold', disabled: busy || PREVIEW, 'data-send': q.id, text: T('send'), on: { click: function(){ ask(q); } } }), h('button', { type: 'button', class: 'gchs-b', text: T('cancel'), on: { click: function(){ askOpen[q.id] = false; paint(); } } })]));
  } else box.appendChild(h('div', { class: 'gchs-row' }, [h('button', { type: 'button', class: 'gchs-b', 'data-askbtn': q.id, text: T('ask'), on: { click: function(){ askOpen[q.id] = true; paint(); } } })]));
  return box;
}
function answer(q, o){ if (busy || PREVIEW) return; busy = true; say(''); paint(); api({ action: 'answer', requestId: q.id, optionId: o.id, name: nameV || undefined }).then(function(r){ done(r, T('thanks')); }); }
function ask(q){ var t = s(askText[q.id]); if (busy || PREVIEW || t.length < 2) return; busy = true; paint(); api({ action: 'ask', requestId: q.id, text: t, name: nameV || undefined }).then(function(r){ if (r.status === 200) { askText[q.id] = ''; askOpen[q.id] = false; } done(r, T('asked')); }); }

function entEl(e){
  var title = [e.product, e.color].filter(Boolean).join(' — ') || e.catLabel;
  var info = h('div', { style: 'flex:1;min-width:0;display:flex;flex-direction:column;gap:2px' }, [
    h('div', { class: 'gchs-l', text: title }),
    h('div', { class: 'gchs-s', text: [e.catLabel, e.area, e.brand, e.code, e.finish].filter(Boolean).join(' · ') }),
    h('div', {}, [h('span', { class: 'gchs-badge ' + e.status, text: e.statusLabel })]),
    e.approvedBy ? h('div', { class: 'gchs-s', text: T('approvedBy', { n: e.approvedBy }) + (e.approvedAt ? ' · ' + new Date(e.approvedAt).toLocaleDateString(lang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '') }) : null,
    e.price != null ? h('div', { class: 'gchs-s', text: T('price') + ': ' + usd(e.price) + (e.unit ? ' / ' + e.unit : '') }) : null,
    e.notes ? h('div', { class: 'gchs-s', text: e.notes }) : null,
    e.photos.length > 1 ? h('div', { class: 'gchs-pics' }, e.photos.slice(1, 6).map(function(u){ return h('a', { href: u, target: '_blank', rel: 'noopener' }, [h('img', { src: u, alt: '', loading: 'lazy' })]); })) : null,
    e.mine && !PREVIEW ? h('div', { class: 'gchs-row' }, [h('button', { type: 'button', class: 'gchs-b', 'data-edit': e.id, text: T('edit'), on: { click: function(){ form = Object.assign({}, e, { photoUrls: e.photos.slice(), photos: null }); paint(); } } }),
      h('button', { type: 'button', class: 'gchs-b', text: T('archive'), on: { click: function(){ if (busy) return; busy = true; api({ action: 'entry-archive', id: e.id }).then(function(r){ done(r, T('removed')); }); } } })]) : null]);
  var th = e.photos[0] ? h('a', { href: e.photos[0], target: '_blank', rel: 'noopener' }, [h('img', { class: 'gchs-th', src: e.photos[0], alt: title, loading: 'lazy' })]) : h('div', { class: 'gchs-th', 'aria-hidden': 'true', text: '🎨' });
  return h('div', { class: 'gchs-ent', 'data-ent': e.id }, [th, info]);
}
function formEl(){
  var f = form, box = h('div', { class: 'gchs-form', id: 'gchs-form' });
  var inp = function(k, ph, cls){ var i = h('input', { type: 'text', maxlength: k === 'notes' ? '500' : '100', placeholder: ph || '', 'data-f': k }); i.value = s(f[k]); i.addEventListener('input', function(){ f[k] = i.value; }); return h('label', { class: cls || '' }, [T(k), i]); };
  var sel = h('select', { 'data-f': 'cat' }); (D.cats || []).forEach(function(c){ var o = h('option', { value: c.key, text: c.label }); if (c.key === (f.cat || 'paint')) o.selected = true; sel.appendChild(o); }); sel.addEventListener('change', function(){ f.cat = sel.value; }); if (!f.cat) f.cat = sel.value;
  var stl = h('select', { 'data-f': 'status' }); ['existing', 'wanted'].forEach(function(k){ var o = h('option', { value: k, text: HS.statusLabel(k, lang()) }); if ((f.status || 'existing') === k) o.selected = true; stl.appendChild(o); }); stl.addEventListener('change', function(){ f.status = stl.value; }); if (!f.status) f.status = 'existing';
  box.appendChild(h('label', {}, [T('cat'), sel])); box.appendChild(h('label', {}, [T('status'), stl]));
  box.appendChild(inp('area', T('areaPh'), 'full')); box.appendChild(inp('product', T('productPh'))); box.appendChild(inp('brand')); box.appendChild(inp('color')); box.appendChild(inp('code')); box.appendChild(inp('finish'));
  var nt = h('textarea', { maxlength: '500', 'data-f': 'notes' }); nt.value = s(f.notes); nt.addEventListener('input', function(){ f.notes = nt.value; }); box.appendChild(h('label', { class: 'full' }, [T('notes'), nt]));
  f.refs = f.refs || []; f.photoUrls = f.photoUrls || [];
  var pics = h('div', { class: 'gchs-pics' }, f.photoUrls.map(function(u){ return h('img', { src: u, alt: '' }); }));
  var file = h('input', { type: 'file', accept: 'image/*', 'aria-label': T('addPhoto'), style: 'display:none', 'data-f': 'photo' });
  file.addEventListener('change', function(){ var fl = file.files && file.files[0]; if (!fl || busy) return; busy = true; say(''); paint(); shrink(fl).then(function(du){ if (!du) { busy = false; say(T('noConn'), true); paint(); return; } return api({ action: 'photo', dataUrl: du }).then(function(r){ busy = false; if (r.status === 200 && r.data.ok) { f.refs.push(r.data.ref); if (r.data.url) f.photoUrls.push(r.data.url); say(''); } else say(r.data.error || T('noConn'), true); paint(); }); }); });
  box.appendChild(h('div', { class: 'full gchs-row' }, [pics, file, h('button', { type: 'button', class: 'gchs-b', disabled: busy || (f.photoUrls.length >= 6), text: T('addPhoto'), on: { click: function(){ file.click(); } } }), h('span', { class: 'gchs-s', text: T('upTo') })]));
  box.appendChild(h('div', { class: 'full gchs-row' }, [h('button', { type: 'button', class: 'gchs-b gold', id: 'gchs-save', disabled: busy, text: T('save'), on: { click: save } }), h('button', { type: 'button', class: 'gchs-b', text: T('cancel'), on: { click: function(){ form = null; paint(); } } })]));
  return box;
}
function save(){
  var f = form; if (!f || busy) return;
  busy = true; paint();
  api({ action: 'entry-save', entry: { id: f.id || undefined, cat: f.cat, area: f.area, product: f.product, brand: f.brand, color: f.color, code: f.code, finish: f.finish, notes: f.notes, status: f.status, photos: f.refs || [] } })
    .then(function(r){ if (r.status === 200 && r.data.ok) form = null; done(r, T('saved')); });
}

function paint(){
  if (!D || D.off) { if (card && card.parentNode) card.parentNode.removeChild(card); card = null; return; }
  css();
  var c = h('section', { class: 'card gchs', id: 'gchs', 'data-gc-tile': TILE.id });
  var open = (D.requests || []).filter(function(q){ return q.state === 'open'; });
  c.appendChild(h('h2', { text: T('title') }));
  c.appendChild(h('p', { class: 'muted', text: T('intro') }));
  if (open.length) c.appendChild(h('div', { class: 'gchs-badge wanted', style: 'align-self:flex-start;font-size:13px', text: T('waiting', { n: open.length }) }));
  if (msg) c.appendChild(h('div', { class: 'gchs-msg' + (msgBad ? ' bad' : ''), role: 'status', id: 'gchs-msg', text: msg }));
  if ((D.requests || []).length) {
    c.appendChild(h('h3', { text: '👉 ' + T('please') }));
    D.requests.forEach(function(q){ c.appendChild(reqEl(q)); });
  }
  var ents = D.entries || [], catsIn = [];
  ents.forEach(function(e){ if (catsIn.indexOf(e.cat) < 0) catsIn.push(e.cat); });
  if (filter !== 'all' && filter !== 'mine' && catsIn.indexOf(filter) < 0) filter = 'all';
  c.appendChild(h('h3', { text: '🏠 ' + (lang() === 'es' ? 'Su casa, cuarto por cuarto' : 'Your home, room by room') }));
  if (ents.length) {
    var chips = h('div', { class: 'gchs-chips', role: 'tablist' });
    [['all', T('all')]].concat(ents.some(function(e){ return e.mine; }) ? [['mine', T('mine')]] : []).concat(catsIn.map(function(k){ return [k, HS.catLabel(k, lang())]; })).forEach(function(x){
      chips.appendChild(h('button', { type: 'button', class: 'gchs-chip' + (filter === x[0] ? ' on' : ''), 'aria-pressed': filter === x[0] ? 'true' : 'false', text: x[1], on: { click: function(){ filter = x[0]; paint(); } } }));
    });
    c.appendChild(chips);
    ents.filter(function(e){ return filter === 'all' || (filter === 'mine' ? e.mine : e.cat === filter); })
      .sort(function(a, b){ return HS.CATS.findIndex(function(x){ return x.key === a.cat; }) - HS.CATS.findIndex(function(x){ return x.key === b.cat; }) || (a.area < b.area ? -1 : 1); })
      .forEach(function(e){ c.appendChild(entEl(e)); });
  } else c.appendChild(h('p', { class: 'muted', text: T('empty') }));
  if (form) c.appendChild(formEl());
  else if (!PREVIEW) c.appendChild(h('div', { class: 'gchs-row' }, [h('button', { type: 'button', class: 'gchs-b gold', id: 'gchs-add', text: T('add'), on: { click: function(){ form = { cat: filter !== 'all' && filter !== 'mine' ? filter : 'paint', status: 'existing' }; paint(); } } })]));
  var was = card; card = c;
  if (was && was.parentNode) was.parentNode.replaceChild(c, was); else place();
}
function homeShown(){ var t = document.getElementById('tabs'); if (!t || t.hidden) return false; var b = document.querySelector('nav.tabs button[data-tab="home"]'); return !b || b.getAttribute('aria-selected') === 'true'; }
function place(){
  var main = document.getElementById('main'); if (!main) return;
  if (!card || !homeShown()) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  var host = main.querySelector('.col-r') || main;
  if (card.parentNode === host) return;
  var after = document.getElementById('gcph-home') || document.getElementById('gcpch') || document.getElementById('gcsel');
  if (after && after.parentNode === host) { host.insertBefore(card, after.nextSibling); return; }
  var first = host.firstElementChild; while (first && first.classList && first.classList.contains('jobbar')) first = first.nextElementSibling;
  host.insertBefore(card, first || null);
}
function start(){
  if (window.GCPartner) return;   /* never on the sub portal */
  if (started && sess() && pid() !== lastPid) { lastPid = pid(); D = null; form = null; msg = ''; if (card && card.parentNode) card.parentNode.removeChild(card); card = null; if (pid()) load(); return; }
  if (started || !(token || sess())) return; var t = document.getElementById('tabs'); if (!t || t.hidden) return;
  started = true; lastPid = pid(); load();
}
try {
  var mainEl = document.getElementById('main'); if (mainEl) new MutationObserver(function(){ start(); place(); }).observe(mainEl, { childList: true, subtree: false });
  var tb = document.getElementById('tabs'); if (tb) new MutationObserver(function(){ start(); place(); }).observe(tb, { attributes: true, subtree: true, attributeFilter: ['hidden', 'aria-selected'] });
  new MutationObserver(function(){ if (D) { D = null; started = false; start(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
} catch (e) {}
start();
window._gcHomeSel = { reload: load, data: function(){ return D; }, paint: paint, tile: TILE };
})();
