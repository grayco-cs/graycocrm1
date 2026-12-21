/* GrayCo customer portal — patch PROPMGR: 🏢 the PROPERTY MANAGER Home.
   portal.html's picker() hands its <main> here when the server says this signed-in customer is a property manager
   (c-jobs pm:true — the CRM customer's Type is "Property Manager", or they manage a 🏢 maintenance portfolio).
   Home: big ＋ Request work / ＋ Unit turn, their requests and where each is, every project grouped by property (tap → the
   project page: Overview · Invoices · Photos · Documents · Messages, the portal's own), 💬 a message board per property, and
   👤 Profile & yearly budget. Everything goes through /.netlify/functions/portal-pm (and portal-req for the requests) with the
   page's own sign-in; the server checks every input. English / Spanish follow the portal's language. Never on the sub portal. */
(function(){
'use strict';
if (window.GCPM) return;
var FN = '/.netlify/functions/portal-pm', RFN = '/.netlify/functions/portal-req', OFFICE = '901-585-0944', EMERGENCY = '(901) 582-8255', EMERGENCY_TEL = 'tel:9015828255';
var MAXF = 8, MAXB = 4 * 1024 * 1024;
var D = null, O = null, MAIN = null, busy = false, showAllReq = false;

var S = {
  en: { hello: 'Your properties', projects1: '{n} project', projectsN: '{n} projects', props1: '{n} property', propsN: '{n} properties', reqWork: '＋ Request work', reqTurn: '＋ Unit turn',
    board: '💬 Message board', profile: '👤 Profile & budget', myReq: 'Your requests', noReq: 'No requests yet. Tap ＋ Request work or ＋ Unit turn — add photos right from your phone.',
    showAll: 'Show all {n}', reviewing: 'Requested — GrayCo is reviewing', declined: 'Not possible', jobSet: 'Job set up', estimate: 'Estimate being prepared', urgent: '🚨 Emergency', soon: 'Soon',
    noJobs: 'No projects here yet.', other: 'Other addresses', units: '{n} units', next: '{w}: {d}', start: 'Start', finish: 'Finish', open1: '{n} open request', openN: '{n} open requests', msgs: 'new message',
    addProps: 'Add your properties (name, buildings, units) in 👤 Profile so your projects group by property.', loading: 'Loading your properties…', loadFail: 'Could not load — check your signal and try again.', retry: 'Try again',
    close: 'Close', cancel: 'Cancel', save: 'Save', saving: 'Saving…', saved: '✓ Saved', send: 'Send request', sending: 'Sending…', sendingPhotos: 'Sending photos… {i} of {n}', done: 'Done',
    property: 'Property', pickProp: 'Pick the property…', building: 'Building', unit: 'Unit', unitReq: 'Unit (required)', need: 'What is needed?', pick: 'Pick one…', details: 'Details', phDetails: 'What do you need? A few words is fine.',
    urgency: 'How soon?', u_normal: 'Normal', u_soon: 'Soon', u_emergency: '🚨 Emergency', em1: 'Water coming in, fire, or someone could get hurt? Call now: ', em2: '. Send this too.',
    photos: 'Photos / videos', addPhotos: '📷 Add photos or a short video', photoNote: 'Up to 8. Photos are made smaller for you; a video must be under 4 MB.', access: 'Access / best time', phAccess: 'e.g. key at the office, tenant home after 3 PM',
    po: 'PO number', poReq: 'PO number (your company needs one)', moveOut: 'Move-out date', readyBy: 'Ready by', checklist: 'What does the unit need?', notes: 'Notes', phNotes: 'Anything else (optional)',
    turnTitle: '＋ Unit turn', workTitle: '＋ Request work', ePreview: 'Preview — only the customer can send.', eProp: 'Pick the property.', eUnit: 'Type the unit.', eNeed: 'Pick what is needed.', eText: 'Tell us what you need (a few words is fine).',
    thanks: '✓ Thank you — GrayCo has your request.', thanksNote: 'Someone from our team will be with you shortly. You can follow it under “Your requests”.', filesBad: 'Sent, but {n} file(s) did not go — post them on the message board.',
    boardTitle: '💬 Message board', general: 'General', phPost: 'Write a message…', post: 'Post', posting: 'Posting…', addPhoto: '📷', noPosts: 'No messages yet. Ask anything — your GrayCo team answers here.', grayco: 'GrayCo',
    profTitle: '👤 Profile & yearly budget', company: 'Management company', yourName: 'Your name', title: 'Your title', phone: 'Phone', email: 'E-mail', reach: 'Best way to reach you',
    c_call: 'Call me', c_text: 'Text me', c_email: 'E-mail me', c_portal: 'Message me in the portal', billing: 'Billing', billName: 'Billing contact', billEmail: 'Billing e-mail', billPhone: 'Billing phone', poRule: 'We need a PO number on every job', poNote: 'PO / billing notes',
    props: 'Properties', addProp: '＋ Add a property', propName: 'Property name', addresses: 'Addresses / buildings (one per line)', unitCount: 'Units', remove: 'Remove', budget: '📅 Yearly budget items', budgetNote: 'Plan the year with us: what you want done, when, and your budget for it. Your GrayCo team sees this.',
    addItem: '＋ Add a budget item', item: 'Item', when: 'When (month / quarter)', amount: 'Budget $', status: 'Status', allProps: 'All properties', b_planned: 'Planned', b_requested: 'Requested', b_scheduled: 'Scheduled', b_done: 'Done',
    noConn: 'No connection — check your signal and try again.', photo: 'Photo', ck_paint: 'Paint', ck_flooring: 'Flooring', ck_cleaning: 'Cleaning', ck_repairs: 'Repairs', ck_appliances: 'Appliances', ck_doors: 'Doors & locks', ck_fixtures: 'Fixtures & lights', ck_blinds: 'Blinds', ck_drywall: 'Drywall patch', ck_carpet: 'Carpet cleaning' },
  es: { hello: 'Sus propiedades', projects1: '{n} proyecto', projectsN: '{n} proyectos', props1: '{n} propiedad', propsN: '{n} propiedades', reqWork: '＋ Pedir trabajo', reqTurn: '＋ Preparar unidad',
    board: '💬 Tablero de mensajes', profile: '👤 Perfil y presupuesto', myReq: 'Sus solicitudes', noReq: 'Todavía no hay solicitudes. Toque ＋ Pedir trabajo o ＋ Preparar unidad — agregue fotos desde su teléfono.',
    showAll: 'Ver las {n}', reviewing: 'Solicitado — GrayCo lo está revisando', declined: 'No es posible', jobSet: 'Trabajo creado', estimate: 'Preparando el presupuesto', urgent: '🚨 Emergencia', soon: 'Pronto',
    noJobs: 'Todavía no hay proyectos aquí.', other: 'Otras direcciones', units: '{n} unidades', next: '{w}: {d}', start: 'Inicio', finish: 'Fin', open1: '{n} solicitud abierta', openN: '{n} solicitudes abiertas', msgs: 'mensaje nuevo',
    addProps: 'Agregue sus propiedades (nombre, edificios, unidades) en 👤 Perfil para agrupar sus proyectos.', loading: 'Cargando sus propiedades…', loadFail: 'No se pudo cargar — revise su señal e intente otra vez.', retry: 'Intentar otra vez',
    close: 'Cerrar', cancel: 'Cancelar', save: 'Guardar', saving: 'Guardando…', saved: '✓ Guardado', send: 'Enviar solicitud', sending: 'Enviando…', sendingPhotos: 'Enviando fotos… {i} de {n}', done: 'Listo',
    property: 'Propiedad', pickProp: 'Escoja la propiedad…', building: 'Edificio', unit: 'Unidad', unitReq: 'Unidad (obligatorio)', need: '¿Qué se necesita?', pick: 'Escoja uno…', details: 'Detalles', phDetails: '¿Qué necesita? Unas palabras están bien.',
    urgency: '¿Qué tan pronto?', u_normal: 'Normal', u_soon: 'Pronto', u_emergency: '🚨 Emergencia', em1: '¿Entra agua, hay fuego, o alguien podría lastimarse? Llame ahora: ', em2: '. Envíe esto también.',
    photos: 'Fotos / videos', addPhotos: '📷 Agregar fotos o un video corto', photoNote: 'Hasta 8. Las fotos se achican solas; un video debe pesar menos de 4 MB.', access: 'Acceso / mejor hora', phAccess: 'p. ej. llave en la oficina, inquilino en casa después de las 3 PM',
    po: 'Número de PO', poReq: 'Número de PO (su compañía lo pide)', moveOut: 'Fecha de salida', readyBy: 'Lista para', checklist: '¿Qué necesita la unidad?', notes: 'Notas', phNotes: 'Algo más (opcional)',
    turnTitle: '＋ Preparar unidad', workTitle: '＋ Pedir trabajo', ePreview: 'Vista previa — solo el cliente puede enviar.', eProp: 'Escoja la propiedad.', eUnit: 'Escriba la unidad.', eNeed: 'Escoja qué se necesita.', eText: 'Díganos qué necesita (unas palabras están bien).',
    thanks: '✓ Gracias — GrayCo recibió su solicitud.', thanksNote: 'Alguien de nuestro equipo se comunicará con usted en breve. Puede seguirla en “Sus solicitudes”.', filesBad: 'Enviada, pero {n} archivo(s) no se enviaron — publíquelos en el tablero.',
    boardTitle: '💬 Tablero de mensajes', general: 'General', phPost: 'Escriba un mensaje…', post: 'Publicar', posting: 'Publicando…', addPhoto: '📷', noPosts: 'Todavía no hay mensajes. Pregunte lo que sea — su equipo de GrayCo contesta aquí.', grayco: 'GrayCo',
    profTitle: '👤 Perfil y presupuesto anual', company: 'Compañía administradora', yourName: 'Su nombre', title: 'Su cargo', phone: 'Teléfono', email: 'Correo', reach: 'La mejor forma de contactarle',
    c_call: 'Llámeme', c_text: 'Envíeme un texto', c_email: 'Envíeme un correo', c_portal: 'Escríbame en el portal', billing: 'Facturación', billName: 'Contacto de facturación', billEmail: 'Correo de facturación', billPhone: 'Teléfono de facturación', poRule: 'Necesitamos un número de PO en cada trabajo', poNote: 'Notas de PO / facturación',
    props: 'Propiedades', addProp: '＋ Agregar una propiedad', propName: 'Nombre de la propiedad', addresses: 'Direcciones / edificios (una por línea)', unitCount: 'Unidades', remove: 'Quitar', budget: '📅 Presupuesto anual', budgetNote: 'Planee el año con nosotros: qué quiere hacer, cuándo y su presupuesto. Su equipo de GrayCo lo ve.',
    addItem: '＋ Agregar un renglón', item: 'Trabajo', when: 'Cuándo (mes / trimestre)', amount: 'Presupuesto $', status: 'Estado', allProps: 'Todas las propiedades', b_planned: 'Planeado', b_requested: 'Solicitado', b_scheduled: 'Programado', b_done: 'Hecho',
    noConn: 'Sin conexión — revise su señal e intente otra vez.', photo: 'Foto', ck_paint: 'Pintura', ck_flooring: 'Pisos', ck_cleaning: 'Limpieza', ck_repairs: 'Reparaciones', ck_appliances: 'Electrodomésticos', ck_doors: 'Puertas y cerraduras', ck_fixtures: 'Lámparas y accesorios', ck_blinds: 'Persianas', ck_drywall: 'Parches de paredes', ck_carpet: 'Limpieza de alfombra' }
};
var NEED_ES = { repair: 'Reparación / mantenimiento', paint: 'Pintura', flooring: 'Pisos', drywall: 'Paredes (drywall)', doors: 'Puertas y ventanas', plumbing: 'Reparación de plomería', roof: 'Techo / gotera', water: 'Daño por agua', cleaning: 'Limpieza', makeready: 'Preparar para rentar', other: 'Otro' };
function lang(){ try { if (O && O.lang === 'es') return 'es'; if (document.documentElement.lang === 'es') return 'es'; return localStorage.getItem('gc_lang') === 'es' ? 'es' : 'en'; } catch (e) { return 'en'; } }
function T(k, v){ var s = (S[lang()] || S.en)[k]; if (s == null) s = S.en[k] != null ? S.en[k] : k; if (v) Object.keys(v).forEach(function(x){ s = s.split('{' + x + '}').join(v[x]); }); return s; }
function needLabel(n){ return lang() === 'es' && NEED_ES[n.id] ? NEED_ES[n.id] : n.label; }

/* ── the page's own sign-in ── */
function token(){ try { var m = /(?:^#|&)t=([A-Za-z0-9_-]{20,80})/.exec(location.hash || ''); if (m) return m[1]; return localStorage.getItem('gc_portal_t') || ''; } catch (e) { return ''; } }
function sess(){ try { return token() ? '' : (localStorage.getItem('gc_portal_s') || ''); } catch (e) { return ''; } }
function preview(){ return !!(O && O.preview) || !!window.__GC_PREVIEW__; }
function post(fn, body){
  var hd = { 'Content-Type': 'application/json' }; if (sess()) hd['x-portal-session'] = sess(); else hd['x-portal-token'] = token();
  return fetch(fn, { method: 'POST', headers: hd, body: JSON.stringify(Object.assign(preview() ? { preview: true } : {}, { lang: lang() }, body)), cache: 'no-store', credentials: 'omit' })
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { status: r.status, data: j || { ok: false, error: 'The server answered ' + r.status + '.' } }; }); }, function(){ return { status: 0, data: { ok: false, error: T('noConn') } }; });
}
function h(tag, attrs, kids){
  var el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function(k){
    var v = attrs[k]; if (v == null || v === false) return;
    if (k === 'text') el.textContent = v;
    else if (k === 'on') Object.keys(v).forEach(function(e){ el.addEventListener(e, v[e]); });
    else if ((k === 'href' || k === 'src') && !/^(https:\/\/|tel:|mailto:|blob:)/i.test(String(v))) return;
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  (kids || []).forEach(function(c){ if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function dt(s){ var d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString(lang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric' }); }
function dtt(s){ var d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(lang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function css(){
  if (document.getElementById('gc-pm-css')) return;
  var st = document.createElement('style'); st.id = 'gc-pm-css';
  st.textContent = '.pmx-top{display:flex;flex-direction:column;gap:10px}.pmx-hi{font:800 22px/1.2 Arial,sans-serif;margin:0;color:#14202E}.pmx-sub{color:#5B6B7F;font-size:14px}' +
    '.pmx-big{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pmx-big button{min-height:64px;border-radius:14px;border:none;font:800 17px Arial,sans-serif;cursor:pointer;padding:8px}.pmx-big .w{background:#D4A017;color:#14202E}.pmx-big .t{background:#0F766E;color:#fff}' +
    '.pmx-sm{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pmx-sm button{min-height:48px;border-radius:12px;border:1px solid #CBD5E1;background:#fff;color:#14202E;font:700 15px Arial,sans-serif;cursor:pointer;position:relative}' +
    '.pmx-bad{display:inline-block;min-width:20px;padding:1px 6px;border-radius:999px;background:#DC2626;color:#fff;font:700 12px Arial;margin-left:6px;vertical-align:middle}' +
    '.pmx-h2{font:800 18px Arial,sans-serif;margin:0;color:#14202E}.pmx-prop{display:flex;align-items:flex-start;gap:8px;justify-content:space-between}.pmx-prop .a{color:#5B6B7F;font-size:13px}' +
    '.pmx-prop button{min-height:40px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;font:700 13px Arial;cursor:pointer;white-space:nowrap;padding:0 10px}' +
    '.pmx-grid{display:grid;grid-template-columns:1fr;gap:8px}@media(min-width:620px){.pmx-grid{grid-template-columns:1fr 1fr}}' +
    '.pmx-job{display:flex;flex-direction:column;gap:4px;text-align:left;border:1px solid #E2DCCD;border-left:5px solid #0F766E;border-radius:12px;background:#FFFDF8;padding:10px 12px;cursor:pointer;font:14px Arial,sans-serif;color:#14202E;min-height:72px}' +
    '.pmx-job.done{border-left-color:#94A3B8;opacity:.85}.pmx-job b{font-size:15px}.pmx-job .a{color:#5B6B7F;font-size:13px}.pmx-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '.pmx-pill{display:inline-block;border-radius:999px;padding:2px 9px;font:700 12px Arial;background:#E6F4F1;color:#0F5F58}.pmx-pill.g{background:#EEF2F6;color:#475569}.pmx-pill.y{background:#FEF3C7;color:#8A5A00}.pmx-pill.r{background:#FEE2E2;color:#991B1B}' +
    '.pmx-req{display:flex;flex-direction:column;gap:3px;border-top:1px solid #ECE6D8;padding:9px 0}.pmx-req:first-of-type{border-top:0}.pmx-req .m{color:#5B6B7F;font-size:13px}' +
    '.pmx-link{background:none;border:none;color:#0F766E;font:700 14px Arial;cursor:pointer;padding:6px 0;text-align:left;text-decoration:underline}' +
    '.pmx-ov{position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.55);overflow:auto;padding:10px}.pmx-sheet{background:#fff;max-width:640px;margin:0 auto;border-radius:16px;padding:14px 16px 24px;color:#14202E;font:15px/1.45 Arial,sans-serif}' +
    '.pmx-sheet h2{margin:0 0 10px;font-size:20px}.pmx-x{float:right;border:none;background:#EEF2F6;border-radius:10px;min-height:44px;padding:0 14px;font:700 14px Arial;cursor:pointer}' +
    '.pmx-f{display:flex;flex-direction:column;gap:4px;margin:10px 0}.pmx-f>span{font-weight:700;font-size:14px}.pmx-in{width:100%;box-sizing:border-box;min-height:46px;border:1px solid #CBD5E1;border-radius:10px;padding:10px;font:16px Arial,sans-serif;background:#fff;color:#14202E}' +
    'textarea.pmx-in{min-height:90px}.pmx-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pmx-seg{display:flex;gap:6px}.pmx-seg button{flex:1;min-height:46px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;font:700 14px Arial;cursor:pointer}' +
    '.pmx-seg button[aria-pressed=true]{background:#0F766E;color:#fff;border-color:#0F766E}.pmx-seg button.em[aria-pressed=true]{background:#DC2626;border-color:#DC2626}.pmx-em{background:#FEE2E2;color:#7F1D1D;border-radius:10px;padding:10px;font-weight:700}' +
    '.pmx-ck{display:grid;grid-template-columns:1fr 1fr;gap:6px}.pmx-ck label{display:flex;gap:8px;align-items:center;border:1px solid #CBD5E1;border-radius:10px;padding:10px;min-height:44px;box-sizing:border-box;font-size:15px}.pmx-ck input{width:20px;height:20px}' +
    '.pmx-file{display:flex;align-items:center;justify-content:center;min-height:52px;border:2px dashed #94A3B8;border-radius:12px;font:700 15px Arial;cursor:pointer;color:#0F766E;position:relative;overflow:hidden}.pmx-file input{position:absolute;inset:0;opacity:0;cursor:pointer}' +
    '.pmx-chips{display:flex;flex-wrap:wrap;gap:6px}.pmx-chip{display:flex;align-items:center;gap:4px;border-radius:999px;background:#EEF2F6;padding:4px 4px 4px 10px;font-size:13px}.pmx-chip button{border:none;background:#fff;border-radius:999px;width:30px;height:30px;cursor:pointer;font-weight:800}' +
    '.pmx-go{width:100%;min-height:54px;border:none;border-radius:12px;background:#D4A017;color:#14202E;font:800 17px Arial;cursor:pointer;margin-top:8px}.pmx-go:disabled{opacity:.6}.pmx-err{color:#B91C1C;font-weight:700;min-height:1em}.pmx-note{color:#5B6B7F;font-size:13px}' +
    '.pmx-chipsel{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px}.pmx-chipsel button{flex:0 0 auto;min-height:40px;border-radius:999px;border:1px solid #CBD5E1;background:#fff;font:700 13px Arial;padding:0 12px;cursor:pointer}.pmx-chipsel button[aria-pressed=true]{background:#14202E;color:#fff}' +
    '.pmx-msgs{display:flex;flex-direction:column;gap:8px;margin:8px 0;max-height:52vh;overflow:auto}.pmx-msg{max-width:85%;border-radius:12px;padding:8px 10px;background:#F1F5F9;align-self:flex-start}.pmx-msg.me{background:#E6F4F1;align-self:flex-end}.pmx-msg .w{font-size:12px;color:#5B6B7F}.pmx-msg img{max-width:100%;border-radius:8px;margin-top:4px;display:block}' +
    '.pmx-comp{display:flex;gap:6px;align-items:flex-end}.pmx-comp textarea{flex:1;min-height:48px}.pmx-comp button,.pmx-comp label{min-height:48px;min-width:48px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;font:700 15px Arial;cursor:pointer;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}.pmx-comp label input{position:absolute;inset:0;opacity:0}' +
    '.pmx-comp .go{background:#0F766E;color:#fff;border-color:#0F766E;padding:0 14px}.pmx-box{border:1px solid #E2DCCD;border-radius:12px;padding:10px;margin:8px 0;background:#FFFDF8}.pmx-box .pmx-f{margin:6px 0}.pmx-rm{border:none;background:none;color:#B91C1C;font:700 13px Arial;cursor:pointer;min-height:40px}' +
    '.pmx-thanks{font:800 19px Arial;color:#0F5F58;margin:10px 0}.pmx-h3{font:800 16px Arial;margin:16px 0 4px;border-bottom:1px solid #E2DCCD;padding-bottom:4px}';
  document.head.appendChild(st);
}
function card(kids, attrs){ return h('section', Object.assign({ class: 'card' }, attrs || {}), kids); }
function sheet(id, title, kids){
  var ov = h('div', { class: 'pmx-ov', id: id, role: 'dialog', 'aria-modal': 'true' });
  var sh = h('div', { class: 'pmx-sheet' }, [h('button', { type: 'button', class: 'pmx-x', 'data-pmx-close': '1', text: T('close'), on: { click: function(){ close(); } } }), h('h2', { text: title })].concat(kids));
  ov.appendChild(sh); ov.addEventListener('click', function(e){ if (e.target === ov) close(); });
  function close(){ try { ov.remove(); } catch (e) {} document.body.style.overflow = ''; }
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  return { el: sh, close: close };
}
function field(label, input, attrs){ return h('label', Object.assign({ class: 'pmx-f' }, attrs || {}), [h('span', { text: label }), input]); }
function input(id, type, val, ph, max){ var i = h('input', { class: 'pmx-in', id: id, type: type || 'text', maxlength: String(max || 120), placeholder: ph || null }); if (val != null) i.value = val; return i; }
function select(id, opts, val){ var sl = h('select', { class: 'pmx-in', id: id }, opts.map(function(o){ return h('option', { value: o[0], text: o[1] }); })); if (val != null) sl.value = val; return sl; }

/* ── HOME ── */
function load(){
  MAIN.innerHTML = '';
  MAIN.appendChild(card([h('div', { class: 'pmx-sub', text: T('loading') })], { 'data-pmx-loading': '1' }));
  return post(FN, { action: 'home' }).then(function(r){
    if (!(r.data && r.data.ok)) { MAIN.innerHTML = ''; MAIN.appendChild(card([h('div', { class: 'pmx-err', text: (r.data && r.data.error) || T('loadFail') }), h('button', { type: 'button', class: 'btn', text: T('retry'), on: { click: load } })])); return; }
    if (!r.data.pm) { D = null; plain(); return; }
    D = r.data; paint();
  });
}
/* not a property manager after all (the server decides): the plain project list */
function plain(){
  MAIN.innerHTML = '';
  MAIN.appendChild(card((O.jobs || []).map(function(j){ return h('button', { type: 'button', class: 'jobrow', 'data-job': j.id, on: { click: function(){ O.open(j.id, 'home'); } } }, [h('span', { class: 'grow' }, [h('b', { text: j.name }), h('span', { class: 'muted', text: j.address || '' })])]); })));
}
function unreadMsgs(pid){ var j = (O.jobs || []).filter(function(x){ return x.id === pid; })[0]; return j ? (Number(j.unread) || 0) : 0; }
function toSign(pid){ var j = (O.jobs || []).filter(function(x){ return x.id === pid; })[0]; return j ? (Number(j.toSign) || 0) : 0; }
function reqStatus(r){
  if (r.status === 'declined') return [T('declined'), 'r'];
  if (r.progressStep === 'job') return [T('jobSet') + (r.progress && r.jobId ? '' : ''), ''];
  if (r.progressStep === 'estimate') return [T('estimate'), 'y'];
  return [T('reviewing'), 'y'];
}
function paint(){
  css(); MAIN.innerHTML = '';
  var P = D.profile || {}, props = P.properties || [], jobs = D.jobs || [];
  var unreadAll = Object.keys(D.unread || {}).reduce(function(a, k){ return a + (Number(D.unread[k]) || 0); }, 0);
  var subl = [T(jobs.length === 1 ? 'projects1' : 'projectsN', { n: jobs.length }), props.length ? T(props.length === 1 ? 'props1' : 'propsN', { n: props.length }) : ''].filter(Boolean).join(' · ');
  MAIN.appendChild(card([h('div', { class: 'pmx-top' }, [
    h('h1', { class: 'pmx-hi', 'data-pmx-hi': '1', text: '🏢 ' + (P.company || T('hello')) }), h('div', { class: 'pmx-sub', text: subl }),
    h('div', { class: 'pmx-big' }, [h('button', { type: 'button', class: 'w', id: 'pmx-work', text: T('reqWork'), on: { click: function(){ reqForm('work'); } } }), h('button', { type: 'button', class: 't', id: 'pmx-turn', text: T('reqTurn'), on: { click: function(){ reqForm('turn'); } } })]),
    h('div', { class: 'pmx-sm' }, [h('button', { type: 'button', id: 'pmx-board', on: { click: function(){ board(props[0] ? props[0].id : 'gen'); } } }, [T('board'), unreadAll ? h('span', { class: 'pmx-bad', text: String(unreadAll) }) : null]),
      h('button', { type: 'button', id: 'pmx-profile', text: T('profile'), on: { click: profile } })])])], { 'data-pmx-home': '1' }));
  /* requests */
  var reqs = (D.requests || []), openR = reqs.filter(function(r){ return r.open; }), shown = showAllReq ? reqs : (openR.length ? openR : reqs).slice(0, 5);
  var rk = [h('h2', { class: 'pmx-h2', text: T('myReq') + (openR.length ? ' (' + openR.length + ')' : '') })];
  if (!reqs.length) rk.push(h('div', { class: 'pmx-note', text: T('noReq') }));
  shown.forEach(function(r){
    var st = reqStatus(r);
    rk.push(h('div', { class: 'pmx-req', 'data-pmx-req': r.id }, [h('b', { text: (r.turn ? '🔑 ' : '🛠 ') + r.title }),
      h('div', { class: 'pmx-row' }, [h('span', { class: 'pmx-pill ' + st[1], text: st[0] }), r.urgency === 'emergency' ? h('span', { class: 'pmx-pill r', text: T('urgent') }) : r.urgency === 'soon' ? h('span', { class: 'pmx-pill g', text: T('soon') }) : null,
        h('span', { class: 'pmx-note', text: dt(r.at) + (r.files ? ' · 📷 ' + r.files : '') + (r.readyBy ? ' · ' + T('readyBy') + ' ' + dt(r.readyBy) : '') })]),
      r.progressStep === 'job' && r.jobId ? h('button', { type: 'button', class: 'pmx-link', text: '› ' + (r.progress || T('jobSet')), on: { click: function(){ O.open(r.jobId, 'home'); } } }) : null,
      (r.replies || []).length ? h('div', { class: 'pmx-note', text: '💬 ' + r.replies[r.replies.length - 1].by + ': ' + r.replies[r.replies.length - 1].text }) : null,
      r.note ? h('div', { class: 'pmx-note', text: r.note }) : null]));
  });
  if (!showAllReq && reqs.length > shown.length) rk.push(h('button', { type: 'button', class: 'pmx-link', text: T('showAll', { n: reqs.length }), on: { click: function(){ showAllReq = true; paint(); } } }));
  MAIN.appendChild(card(rk, { 'data-pmx-reqs': '1' }));
  /* projects by property */
  if (!props.length) MAIN.appendChild(card([h('div', { class: 'pmx-note', text: T('addProps') })]));
  var groups = props.map(function(p){ return { id: p.id, name: p.name, addr: (p.addresses || [])[0] || '', units: p.units, jobs: [] }; }), byAddr = {};
  jobs.forEach(function(j){
    var g = groups.filter(function(x){ return x.id && x.id === j.propId; })[0];
    if (!g) { var k = 'a:' + String(j.address || j.name).toLowerCase().split(',')[0]; g = byAddr[k]; if (!g) { g = byAddr[k] = { id: '', name: (j.address || j.name || '').split(',')[0], addr: j.address, jobs: [], loose: true }; groups.push(g); } }
    g.jobs.push(j);
  });
  groups.forEach(function(g){
    var un = g.id ? Number((D.unread || {})[g.id]) || 0 : 0;
    var kids = [h('div', { class: 'pmx-prop' }, [h('div', {}, [h('h2', { class: 'pmx-h2', text: '🏢 ' + g.name }), h('div', { class: 'a', text: [g.loose ? '' : g.addr, g.units ? T('units', { n: g.units }) : ''].filter(Boolean).join(' · ') })]),
      g.id ? h('button', { type: 'button', 'data-pmx-boardbtn': g.id, on: { click: function(){ board(g.id); } } }, ['💬', un ? h('span', { class: 'pmx-bad', text: String(un) }) : null]) : null])];
    var grid = h('div', { class: 'pmx-grid' });
    g.jobs.sort(function(a, b){ return (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(a.next || '9').localeCompare(String(b.next || '9')); }).forEach(function(j){
      var m = unreadMsgs(j.id), sg = toSign(j.id);
      grid.appendChild(h('button', { type: 'button', class: 'pmx-job' + (j.done ? ' done' : ''), 'data-pmx-job': j.id, on: { click: function(){ O.open(j.id, 'home'); } } }, [
        h('b', { text: j.name }), h('span', { class: 'a', text: [j.unit ? T('unit') + ' ' + j.unit : '', j.address].filter(Boolean).join(' · ') }),
        h('span', { class: 'pmx-row' }, [h('span', { class: 'pmx-pill' + (j.done ? ' g' : ''), text: j.status }), j.next ? h('span', { class: 'pmx-note', text: T('next', { w: j.nextWhat === 'Start' ? T('start') : T('finish'), d: dt(j.next) }) }) : null,
          j.openReq ? h('span', { class: 'pmx-pill y', text: T(j.openReq === 1 ? 'open1' : 'openN', { n: j.openReq }) }) : null, m ? h('span', { class: 'pmx-pill r', text: '💬 ' + m }) : null, sg ? h('span', { class: 'pmx-pill y', text: '✍️ ' + sg }) : null])]));
    });
    if (!g.jobs.length) grid.appendChild(h('div', { class: 'pmx-note', text: T('noJobs') }));
    kids.push(grid);
    MAIN.appendChild(card(kids, { 'data-pmx-prop': g.id || 'addr' }));
  });
}

/* ── files: photos made smaller, a short video as it is ── */
function readFile(f){
  return new Promise(function(res, rej){
    var type = String(f.type || '');
    if (/^video\//.test(type)) { if (f.size > MAXB) return rej('video over 4 MB'); var fr = new FileReader(); fr.onload = function(){ res({ data: fr.result, name: f.name }); }; fr.onerror = function(){ rej('could not read'); }; return fr.readAsDataURL(f); }
    if (type === 'application/pdf') { if (f.size > MAXB) return rej('PDF over 4 MB'); var fp = new FileReader(); fp.onload = function(){ res({ data: fp.result, name: f.name }); }; fp.onerror = function(){ rej('could not read'); }; return fp.readAsDataURL(f); }
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function(){ try { var k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res({ data: c.toDataURL('image/jpeg', 0.8), name: String(f.name || 'photo').replace(/\.[a-z0-9]+$/i, '') + '.jpg' }); } catch (e) { rej('could not read'); } };
    img.onerror = function(){ URL.revokeObjectURL(url); if (f.size <= MAXB) { var fr2 = new FileReader(); fr2.onload = function(){ res({ data: fr2.result, name: f.name }); }; fr2.readAsDataURL(f); } else rej('could not read'); };
    img.src = url;
  });
}
function filePicker(F, id){
  var chips = h('div', { class: 'pmx-chips' }), fi = h('input', { type: 'file', accept: 'image/*,video/*', multiple: true, id: id });
  function draw(){ chips.innerHTML = ''; F.forEach(function(f, i){ chips.appendChild(h('span', { class: 'pmx-chip' }, [h('span', { text: (/^video/.test(f.type) ? '🎬 ' : '📷 ') + f.name }), h('button', { type: 'button', 'aria-label': T('remove'), text: '×', on: { click: function(){ F.splice(i, 1); draw(); } } })])); }); }
  fi.addEventListener('change', function(){ Array.prototype.forEach.call(fi.files || [], function(f){ if (F.length < MAXF) F.push(f); }); fi.value = ''; draw(); });
  return h('div', { class: 'pmx-f' }, [h('span', { text: T('photos') }), h('label', { class: 'pmx-file' }, [T('addPhotos'), fi]), chips, h('div', { class: 'pmx-note', text: T('photoNote') })]);
}

/* ── ＋ Request work / ＋ Unit turn ── */
function reqForm(kind, propPick){
  if (busy) return;
  var P = D.profile || {}, F = [], urgency = 'normal';
  var props = (D.reqProps || []);
  var prop = select('pmx-prop', [['', T('pickProp')]].concat(props.map(function(p){ return [p.id, p.label]; })), propPick || (props.length === 1 ? props[0].id : ''));
  var bld = input('pmx-bldg', 'text', '', T('building'), 60), unit = input('pmx-unit', 'text', '', T('unit'), 30);
  var kids = [field(T('property'), prop), h('div', { class: 'pmx-2' }, [field(T('building'), bld), field(kind === 'turn' ? T('unitReq') : T('unit'), unit)])];
  var need = null, details = null, moveOut = null, readyBy = null, cks = [];
  if (kind === 'work') {
    need = select('pmx-need', [['', T('pick')]].concat((D.needs || []).map(function(n){ return [n.id, needLabel(n)]; })), '');
    details = h('textarea', { class: 'pmx-in', id: 'pmx-text', maxlength: '3000', placeholder: T('phDetails') });
    kids.push(field(T('need'), need), field(T('details'), details));
    var emNote = h('div', { class: 'pmx-em', hidden: true }, [T('em1'), h('a', { href: EMERGENCY_TEL, text: EMERGENCY }), T('em2')]);
    var seg = h('div', { class: 'pmx-seg', role: 'group' });
    ['normal', 'soon', 'emergency'].forEach(function(u){ seg.appendChild(h('button', { type: 'button', class: u === 'emergency' ? 'em' : '', 'data-u': u, 'aria-pressed': u === urgency ? 'true' : 'false', text: T('u_' + u), on: { click: function(){ urgency = u; Array.prototype.forEach.call(seg.children, function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-u') === u ? 'true' : 'false'); }); emNote.hidden = u !== 'emergency'; } } })); });
    kids.push(h('div', { class: 'pmx-f' }, [h('span', { text: T('urgency') }), seg]), emNote);
  } else {
    moveOut = input('pmx-moveout', 'date', '', '', 10); readyBy = input('pmx-readyby', 'date', '', '', 10);
    kids.push(h('div', { class: 'pmx-2' }, [field(T('moveOut'), moveOut), field(T('readyBy'), readyBy)]));
    var ck = h('div', { class: 'pmx-ck', id: 'pmx-checklist' });
    (D.checklist || []).forEach(function(c){ var cb = h('input', { type: 'checkbox', value: c.id, 'data-ck': c.id }); cks.push(cb); ck.appendChild(h('label', {}, [cb, T('ck_' + c.id)])); });
    kids.push(h('div', { class: 'pmx-f' }, [h('span', { text: T('checklist') }), ck]));
    details = h('textarea', { class: 'pmx-in', id: 'pmx-text', maxlength: '3000', placeholder: T('phNotes') });
    kids.push(field(T('notes'), details));
  }
  kids.push(filePicker(F, 'pmx-files'));
  var access = input('pmx-access', 'text', '', T('phAccess'), 200), po = input('pmx-po', 'text', '', '', 40);
  kids.push(field(T('access'), access), field(P.billing && P.billing.poRequired ? T('poReq') : T('po'), po));
  var err = h('div', { class: 'pmx-err', role: 'alert' }), go = h('button', { type: 'button', class: 'pmx-go', id: 'pmx-send', text: T('send') });
  kids.push(err, go);
  var sh = sheet('pmx-reqsheet', kind === 'turn' ? T('turnTitle') : T('workTitle'), kids);
  sh.el.setAttribute('data-pmx-kind', kind);
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    if (!prop.value) { err.textContent = T('eProp'); prop.focus(); return; }
    if (kind === 'turn' && unit.value.trim().length < 1) { err.textContent = T('eUnit'); unit.focus(); return; }
    if (kind === 'work' && !need.value) { err.textContent = T('eNeed'); need.focus(); return; }
    if (kind === 'work' && details.value.trim().length < 5) { err.textContent = T('eText'); details.focus(); return; }
    busy = true; go.disabled = true; go.textContent = T('sending');
    var pm = { type: kind, building: bld.value, unit: unit.value, access: access.value, po: po.value };
    if (kind === 'work') pm.need = need.value; else { pm.moveOut = moveOut.value; pm.readyBy = readyBy.value; pm.checklist = cks.filter(function(c){ return c.checked; }).map(function(c){ return c.value; }); }
    var b = { action: 'project', property: prop.value, workType: 'commaint', text: details.value, urgency: kind === 'work' ? urgency : 'normal', contact: P.contactPref || 'portal', contactNote: '', name: P.name || '', pm: pm };
    post(RFN, b).then(function(r){
      if (!(r.data && r.data.ok)) { busy = false; go.disabled = false; go.textContent = T('send'); err.textContent = (r.data && r.data.error) || T('noConn'); return; }
      var id = r.data.request.id, files = F.slice(), n = files.length, i = 0, bad = 0;
      (function next(){
        var f = files.shift();
        if (!f) return finish();
        i++; go.textContent = T('sendingPhotos', { i: i, n: n });
        readFile(f).then(function(d){ return post(RFN, { action: 'attach', id: id, file: d }).then(function(x){ if (!(x.data && x.data.ok)) bad++; }); }, function(){ bad++; }).then(next);
      })();
      function finish(){
        busy = false;
        sh.el.innerHTML = '';
        sh.el.appendChild(h('div', { class: 'pmx-thanks', id: 'pmx-thanks', text: T('thanks') }));
        sh.el.appendChild(h('p', { text: T('thanksNote') }));
        if (urgency === 'emergency') sh.el.appendChild(h('div', { class: 'pmx-em' }, [T('em1'), h('a', { href: EMERGENCY_TEL, text: EMERGENCY })]));
        if (bad) sh.el.appendChild(h('div', { class: 'pmx-err', text: T('filesBad', { n: bad }) }));
        sh.el.appendChild(h('button', { type: 'button', class: 'pmx-go', id: 'pmx-done', text: T('done'), on: { click: function(){ sh.close(); load(); } } }));
      }
    });
  });
}

/* ── 💬 the message board ── */
function board(propId){
  var P = D.profile || {}, cur = propId || 'gen', F = null;
  var tabs = h('div', { class: 'pmx-chipsel', role: 'tablist' }), list = h('div', { class: 'pmx-msgs', id: 'pmx-msgs', 'aria-live': 'polite' });
  var ta = h('textarea', { class: 'pmx-in', id: 'pmx-post', maxlength: '2000', placeholder: T('phPost') });
  var fi = h('input', { type: 'file', accept: 'image/*', id: 'pmx-postfile' }), fl = h('label', { title: T('photo') }, [T('addPhoto'), fi]);
  var go = h('button', { type: 'button', class: 'go', id: 'pmx-postgo', text: T('post') }), err = h('div', { class: 'pmx-err', role: 'alert' }), fn = h('div', { class: 'pmx-note' });
  fi.addEventListener('change', function(){ F = fi.files && fi.files[0] || null; fn.textContent = F ? '📷 ' + F.name : ''; });
  var threads = [{ id: 'gen', name: T('general') }].concat((P.properties || []).map(function(p){ return { id: p.id, name: p.name }; }));
  function drawTabs(){ tabs.innerHTML = ''; threads.forEach(function(t){ var un = Number((D.unread || {})[t.id]) || 0; tabs.appendChild(h('button', { type: 'button', 'data-thread': t.id, 'aria-pressed': t.id === cur ? 'true' : 'false', on: { click: function(){ cur = t.id; drawTabs(); open(); } } }, [t.name, un && t.id !== cur ? h('span', { class: 'pmx-bad', text: String(un) }) : null])); }); }
  function drawMsgs(ms){
    list.innerHTML = '';
    if (!ms.length) list.appendChild(h('div', { class: 'pmx-note', text: T('noPosts') }));
    ms.forEach(function(m){ list.appendChild(h('div', { class: 'pmx-msg' + (m.mine ? ' me' : ''), 'data-pmx-msg': m.id }, [h('div', { class: 'w', text: (m.us ? '🏗 ' : '') + m.by + ' · ' + dtt(m.at) }), m.text ? h('div', { text: m.text }) : null].concat((m.files || []).map(function(f){ return /^image\//.test(f.type) ? h('img', { src: f.url, alt: f.name, loading: 'lazy' }) : h('a', { href: f.url, target: '_blank', rel: 'noopener', text: '📎 ' + f.name }); })))); });
    list.scrollTop = list.scrollHeight;
  }
  function open(){ list.innerHTML = ''; list.appendChild(h('div', { class: 'pmx-note', text: T('loading') })); post(FN, { action: 'board', propId: cur }).then(function(r){ if (r.data && r.data.ok) { if (D.unread) D.unread[cur] = 0; drawMsgs(r.data.messages || []); } else { list.innerHTML = ''; err.textContent = (r.data && r.data.error) || T('loadFail'); } }); }
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    if (!ta.value.trim() && !F) { ta.focus(); return; }
    busy = true; go.disabled = true; go.textContent = T('posting');
    (F ? readFile(F) : Promise.resolve(null)).then(function(d){ return post(FN, { action: 'board-post', propId: cur, text: ta.value, file: d || undefined, name: P.name || '' }); }, function(e){ return { data: { ok: false, error: String(e) } }; }).then(function(r){
      busy = false; go.disabled = false; go.textContent = T('post');
      if (!(r.data && r.data.ok)) { err.textContent = (r.data && r.data.error) || T('noConn'); return; }
      ta.value = ''; F = null; fi.value = ''; fn.textContent = ''; drawMsgs(r.data.messages || []);
    });
  });
  var sh = sheet('pmx-boardsheet', T('boardTitle'), [tabs, list, h('div', { class: 'pmx-comp' }, [ta, fl, go]), fn, err]);
  sh.el.setAttribute('data-pmx-board', '1');
  var oc = sh.close; sh.el.querySelector('[data-pmx-close]').onclick = function(e){ e.stopPropagation(); oc(); paint(); };
  drawTabs(); open();
}

/* ── 👤 profile & yearly budget ── */
function profile(){
  var P = JSON.parse(JSON.stringify(D.profile || {})); P.billing = P.billing || {}; P.properties = P.properties || []; P.budget = P.budget || [];
  var body = h('div');
  var f = { company: input('pmx-pf-company', 'text', P.company, '', 120), name: input('pmx-pf-name', 'text', P.name, '', 80), title: input('pmx-pf-title', 'text', P.title, '', 80), phone: input('pmx-pf-phone', 'tel', P.phone, '', 40), email: input('pmx-pf-email', 'email', P.email, '', 120),
    contactPref: select('pmx-pf-reach', (D.contacts || []).map(function(c){ return [c.id, T('c_' + c.id)]; }), P.contactPref || 'call'),
    bName: input('pmx-pf-bname', 'text', P.billing.name, '', 80), bEmail: input('pmx-pf-bemail', 'email', P.billing.email, '', 120), bPhone: input('pmx-pf-bphone', 'tel', P.billing.phone, '', 40), poNote: input('pmx-pf-ponote', 'text', P.billing.poNote, '', 200) };
  var poReq = h('input', { type: 'checkbox', id: 'pmx-pf-poreq' }); poReq.checked = P.billing.poRequired === true;
  body.appendChild(field(T('company'), f.company)); body.appendChild(h('div', { class: 'pmx-2' }, [field(T('yourName'), f.name), field(T('title'), f.title)]));
  body.appendChild(h('div', { class: 'pmx-2' }, [field(T('phone'), f.phone), field(T('email'), f.email)])); body.appendChild(field(T('reach'), f.contactPref));
  body.appendChild(h('div', { class: 'pmx-h3', text: T('billing') }));
  body.appendChild(h('div', { class: 'pmx-2' }, [field(T('billName'), f.bName), field(T('billPhone'), f.bPhone)])); body.appendChild(field(T('billEmail'), f.bEmail));
  body.appendChild(h('div', { class: 'pmx-ck' }, [h('label', {}, [poReq, T('poRule')])])); body.appendChild(field(T('poNote'), f.poNote));
  var propBox = h('div', { id: 'pmx-pf-props' }), budBox = h('div', { id: 'pmx-pf-budget' });
  body.appendChild(h('div', { class: 'pmx-h3', text: T('props') })); body.appendChild(propBox);
  body.appendChild(h('button', { type: 'button', class: 'pmx-link', id: 'pmx-pf-addprop', text: T('addProp'), on: { click: function(){ P.properties.push({ id: 'p' + Math.random().toString(36).slice(2, 8), name: '', addresses: [], units: 0 }); drawProps(); drawBudget(); } } }));
  body.appendChild(h('div', { class: 'pmx-h3', text: T('budget') })); body.appendChild(h('div', { class: 'pmx-note', text: T('budgetNote') })); body.appendChild(budBox);
  body.appendChild(h('button', { type: 'button', class: 'pmx-link', id: 'pmx-pf-additem', text: T('addItem'), on: { click: function(){ P.budget.push({ id: 'b' + Math.random().toString(36).slice(2, 8), propId: P.properties[0] ? P.properties[0].id : '', item: '', when: '', amount: null, status: 'planned' }); drawBudget(); } } }));
  function drawProps(){
    propBox.innerHTML = '';
    P.properties.forEach(function(p, i){
      var nm = input('', 'text', p.name, T('propName'), 100), ad = h('textarea', { class: 'pmx-in', maxlength: '1500', rows: '2' }), un = input('', 'number', p.units || '', '', 6);
      ad.value = (p.addresses || []).join('\n'); nm.setAttribute('data-pf-pname', String(i)); ad.setAttribute('data-pf-paddr', String(i)); un.setAttribute('data-pf-punits', String(i)); un.setAttribute('inputmode', 'numeric');
      nm.addEventListener('input', function(){ p.name = nm.value; }); ad.addEventListener('input', function(){ p.addresses = ad.value.split('\n'); }); un.addEventListener('input', function(){ p.units = un.value; });
      nm.addEventListener('change', drawBudget);
      propBox.appendChild(h('div', { class: 'pmx-box', 'data-pf-prop': p.id }, [field(T('propName'), nm), field(T('addresses'), ad), field(T('unitCount'), un),
        h('button', { type: 'button', class: 'pmx-rm', text: T('remove'), on: { click: function(){ P.properties.splice(i, 1); drawProps(); drawBudget(); } } })]));
    });
  }
  function drawBudget(){
    budBox.innerHTML = '';
    P.budget.forEach(function(b, i){
      var it = input('', 'text', b.item, '', 120), wh = input('', 'text', b.when, 'e.g. March / Q2', 30), am = input('', 'text', b.amount == null ? '' : String(b.amount), '', 14);
      var pr = select('', [['', T('allProps')]].concat(P.properties.map(function(p){ return [p.id, p.name || '—']; })), b.propId || ''), st = select('', (D.budgetStatus || []).map(function(x){ return [x.id, T('b_' + x.id)]; }), b.status || 'planned');
      it.setAttribute('data-pf-bitem', String(i)); wh.setAttribute('data-pf-bwhen', String(i)); am.setAttribute('data-pf-bamt', String(i)); am.setAttribute('inputmode', 'decimal'); pr.setAttribute('data-pf-bprop', String(i)); st.setAttribute('data-pf-bstatus', String(i));
      it.addEventListener('input', function(){ b.item = it.value; }); wh.addEventListener('input', function(){ b.when = wh.value; }); am.addEventListener('input', function(){ b.amount = am.value; }); pr.addEventListener('change', function(){ b.propId = pr.value; }); st.addEventListener('change', function(){ b.status = st.value; });
      budBox.appendChild(h('div', { class: 'pmx-box', 'data-pf-budget': b.id }, [field(T('item'), it), h('div', { class: 'pmx-2' }, [field(T('property'), pr), field(T('when'), wh)]), h('div', { class: 'pmx-2' }, [field(T('amount'), am), field(T('status'), st)]),
        h('button', { type: 'button', class: 'pmx-rm', text: T('remove'), on: { click: function(){ P.budget.splice(i, 1); drawBudget(); } } })]));
    });
  }
  drawProps(); drawBudget();
  var err = h('div', { class: 'pmx-err', role: 'alert' }), go = h('button', { type: 'button', class: 'pmx-go', id: 'pmx-pf-save', text: T('save') });
  body.appendChild(err); body.appendChild(go);
  var sh = sheet('pmx-profsheet', T('profTitle'), [body]);
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    busy = true; go.disabled = true; go.textContent = T('saving');
    var out = { company: f.company.value, name: f.name.value, title: f.title.value, phone: f.phone.value, email: f.email.value, contactPref: f.contactPref.value,
      billing: { name: f.bName.value, email: f.bEmail.value, phone: f.bPhone.value, poRequired: poReq.checked, poNote: f.poNote.value }, properties: P.properties, budget: P.budget };
    post(FN, { action: 'profile-save', profile: out }).then(function(r){
      busy = false; go.disabled = false; go.textContent = T('save');
      if (!(r.data && r.data.ok)) { err.textContent = (r.data && r.data.error) || T('noConn'); return; }
      sh.close(); load();
    });
  });
}

window.GCPM = { home: function(main, opts){ MAIN = main; O = opts || {}; showAllReq = false; return load(); }, _state: function(){ return D; } };
})();
