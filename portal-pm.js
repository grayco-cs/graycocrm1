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
var D = null, O = null, MAIN = null, busy = false, showAllReq = false, showAllPlans = false, CURG = '';

var S = {
  en: { hello: 'Your properties', projects1: '{n} project', projectsN: '{n} projects', props1: '{n} property', propsN: '{n} properties', reqWork: '＋ Request work', reqTurn: '＋ Unit turn',
    board: '💬 Message board', profile: '👤 Profile & budget', myReq: 'Your requests', noReq: 'No requests yet. Tap ＋ Request work or ＋ Unit turn — add photos right from your phone.',
    showAll: 'Show all {n}', reviewing: 'Requested — GrayCo is reviewing', declined: 'Not possible', jobSet: 'Job set up', estimate: 'Estimate being prepared', urgent: '🚨 Emergency', soon: 'Soon',
    sjH: '🧰 Small jobs', sjAct: 'Active', sjDone: 'Completed', sjOn: 'Scheduled {d}', sjFin: 'Finished {d}', sjAll: 'Show all {n}', noJobs: 'No projects here yet.', other: 'Other addresses', units: '{n} units', next: '{w}: {d}', start: 'Start', finish: 'Finish', open1: '{n} open request', openN: '{n} open requests', msgs: 'new message',
    addProps: 'Add your properties (name, buildings, units) in 👤 Profile so your projects group by property.', loading: 'Loading your properties…', loadFail: 'Could not load — check your signal and try again.', retry: 'Try again',
    close: 'Close', cancel: 'Cancel', save: 'Save', saving: 'Saving…', saved: '✓ Saved', send: 'Send request', sending: 'Sending…', sendingPhotos: 'Sending photos… {i} of {n}', done: 'Done',
    property: 'Property', pickProp: 'Pick the property…', building: 'Building', unit: 'Unit', unitReq: 'Unit (required)', need: 'What is needed?', pick: 'Pick one…', details: 'Details', phDetails: 'What do you need? A few words is fine.',
    urgency: 'How soon?', u_normal: 'Normal', u_soon: 'Soon', u_emergency: '🚨 Emergency', em1: 'Water coming in, fire, or someone could get hurt? Call now: ', em2: '. Send this too.',
    photos: 'Photos / videos', addPhotos: '📷 Add photos or a short video', photoNote: 'Up to 8. Photos are made smaller for you; a video must be under 4 MB.', access: 'Access / best time', phAccess: 'e.g. key at the office, tenant home after 3 PM',
    po: 'PO number', poReq: 'PO number (your company needs one)', moveOut: 'Move-out date', readyBy: 'Ready by', checklist: 'What does the unit need?', notes: 'Notes', phNotes: 'Anything else (optional)',
    turnTitle: '＋ Unit turn', workTitle: '＋ Request work', ePreview: 'Preview — only the customer can send.', eProp: 'Pick the property.', eUnit: 'Type the unit.', eNeed: 'Pick what is needed.', ePo: 'Your company needs a PO number. Type it, or tap Send again to send without one.', eText: 'Tell us what you need (a few words is fine).',
    thanks: '✓ Thank you — GrayCo has your request.', thanksNote: 'Someone from our team will be with you shortly. You can follow it under “Your requests”.', filesBad: 'Sent, but {n} file(s) did not go — post them on the message board.',
    boardTitle: '💬 Message board', general: 'General', phPost: 'Write a message…', post: 'Post', posting: 'Posting…', addPhoto: '📷', noPosts: 'No messages yet. Ask anything — your GrayCo team answers here.', grayco: 'GrayCo',
    profTitle: '👤 Profile & yearly budget', company: 'Management company', yourName: 'Your name', title: 'Your title', phone: 'Phone', email: 'E-mail', reach: 'Best way to reach you',
    c_call: 'Call me', c_text: 'Text me', c_email: 'E-mail me', c_portal: 'Message me in the portal', billing: 'Billing', billName: 'Billing contact', billEmail: 'Billing e-mail', billPhone: 'Billing phone', poRule: 'We need a PO number on every job', poNote: 'PO / billing notes',
    props: 'Properties', addProp: '＋ Add a property', propName: 'Property name', addresses: 'Addresses / buildings (one per line)', phAddr: 'Bldg 1: 100 Oak Court Dr, Memphis\n110-140 Oak Court Dr, Memphis', unitNums: 'Unit numbers (optional)', phUnits: '101-124, 201-224, A1-A12', phUnit: '204, 12-B, 204 & 206', unitCount: 'How many units', remove: 'Remove', budget: '📅 Yearly budget items', budgetNote: 'Plan the year with us: what you want done, when, and your budget for it. Your GrayCo team sees this.',
    addItem: '＋ Add a budget item', item: 'Item', when: 'When (month / quarter)', amount: 'Budget $', status: 'Status', allProps: 'All properties', b_planned: 'Planned', b_requested: 'Requested', b_scheduled: 'Scheduled', b_done: 'Done',
    noConn: 'No connection — check your signal and try again.', photo: 'Photo', ck_paint: 'Paint', ck_flooring: 'Flooring', ck_cleaning: 'Cleaning', ck_repairs: 'Repairs', ck_appliances: 'Appliances', ck_doors: 'Doors & locks', ck_fixtures: 'Fixtures & lights', ck_blinds: 'Blinds', ck_drywall: 'Drywall patch', ck_carpet: 'Carpet cleaning',
    /* patch PMCARE */ emBtn: '🚨 Emergency', emTitle: '🚨 Emergency', em911: 'Fire, gas smell or someone hurt? Call 911 first.', docs: '📄 Documents', jobsH: '🏗 Jobs', yourProps: 'Your properties', allProps: 'All properties', act1: '1 open job', actN: '{n} open jobs', actNone: 'No open jobs', plans: '📋 Maintenance plan', plansNone: '', planAll: 'All properties', planMore: 'Show all {n}', slow: 'No answer from GrayCo yet. Check your signal and tap it again.', emWhat: '🚨 Right now, day or night', em48: '⏱ Within 24 to 48 hours', emSend48: 'Send urgent request', emThanks48: '✓ GrayCo has it.', emThanks482: 'We plan to be there within 24 to 48 hours. This page shows when someone has it.', st_urgent: 'Urgent, within 24 to 48 hours', st_taken: '✓ Someone has it', emText: 'What is happening? (optional)', phEmText: 'e.g. Water coming through the ceiling in 3 units', svcBtn: '🔧 Service call', svcWhat: 'What needs fixing?', svcWhen: 'How soon?', w_48: '24 to 48 hours', w_week: 'This week', w_any: 'Schedule it', svcSend: 'Send service call', svcPhone: 'Phone to reach you', phSvc: 'e.g. AC not cooling, sink leaking, door will not lock', toSvc: 'Something else? 🔧 Service call', toEm: 'Big leak, tarp, tree or fire? 🚨 Emergency', st_service: 'GrayCo has it', emPhone: 'Phone we call right now', emSend: 'Send emergency now', emCall: '📞 Or call us: ', emThanks: '🚨 GrayCo has been alerted.', emThanks2: 'Keep your phone close, we are calling you. This page shows when help is on the way.', eTrade: 'Tap what it is.', ePhone: 'Type a phone number we can call right now.', emPhotoNote: 'Photos help, but send first if you are in a hurry.', st_alerted: 'GrayCo is alerted', st_onway: '✓ Help is on the way',
    colors: '🎨 Colors & options', colTitle: '🎨 Colors & options', colNote: 'What each complex uses. Fill in what you know, or take a photo of the paint can or shingle label. We use it on every job there.', colPh: 'Brand, color, number…', colAdd: '＋ Add something else', colName: 'What is it?', colNone: 'Add roof color, paint colors and more', colOn: 'Colors on file: ', colNeedProp: 'First add your property, then its colors.', photoOf: 'Photo of {n}', colUnsaved: 'You have changes that are not saved. Tap Save first, or tap the other property again to leave them.', photoBad: 'Saved, but a photo did not go. Try that photo again.' },
  es: { hello: 'Sus propiedades', projects1: '{n} proyecto', projectsN: '{n} proyectos', props1: '{n} propiedad', propsN: '{n} propiedades', reqWork: '＋ Pedir trabajo', reqTurn: '＋ Preparar unidad',
    board: '💬 Tablero de mensajes', profile: '👤 Perfil y presupuesto', myReq: 'Sus solicitudes', noReq: 'Todavía no hay solicitudes. Toque ＋ Pedir trabajo o ＋ Preparar unidad — agregue fotos desde su teléfono.',
    showAll: 'Ver las {n}', reviewing: 'Solicitado — GrayCo lo está revisando', declined: 'No es posible', jobSet: 'Trabajo creado', estimate: 'Preparando el presupuesto', urgent: '🚨 Emergencia', soon: 'Pronto',
    sjH: '🧰 Trabajos pequeños', sjAct: 'Activos', sjDone: 'Terminados', sjOn: 'Programado {d}', sjFin: 'Terminado {d}', sjAll: 'Ver los {n}', noJobs: 'Todavía no hay proyectos aquí.', other: 'Otras direcciones', units: '{n} unidades', next: '{w}: {d}', start: 'Inicio', finish: 'Fin', open1: '{n} solicitud abierta', openN: '{n} solicitudes abiertas', msgs: 'mensaje nuevo',
    addProps: 'Agregue sus propiedades (nombre, edificios, unidades) en 👤 Perfil para agrupar sus proyectos.', loading: 'Cargando sus propiedades…', loadFail: 'No se pudo cargar — revise su señal e intente otra vez.', retry: 'Intentar otra vez',
    close: 'Cerrar', cancel: 'Cancelar', save: 'Guardar', saving: 'Guardando…', saved: '✓ Guardado', send: 'Enviar solicitud', sending: 'Enviando…', sendingPhotos: 'Enviando fotos… {i} de {n}', done: 'Listo',
    property: 'Propiedad', pickProp: 'Escoja la propiedad…', building: 'Edificio', unit: 'Unidad', unitReq: 'Unidad (obligatorio)', need: '¿Qué se necesita?', pick: 'Escoja uno…', details: 'Detalles', phDetails: '¿Qué necesita? Unas palabras están bien.',
    urgency: '¿Qué tan pronto?', u_normal: 'Normal', u_soon: 'Pronto', u_emergency: '🚨 Emergencia', em1: '¿Entra agua, hay fuego, o alguien podría lastimarse? Llame ahora: ', em2: '. Envíe esto también.',
    photos: 'Fotos / videos', addPhotos: '📷 Agregar fotos o un video corto', photoNote: 'Hasta 8. Las fotos se achican solas; un video debe pesar menos de 4 MB.', access: 'Acceso / mejor hora', phAccess: 'p. ej. llave en la oficina, inquilino en casa después de las 3 PM',
    po: 'Número de PO', poReq: 'Número de PO (su compañía lo pide)', moveOut: 'Fecha de salida', readyBy: 'Lista para', checklist: '¿Qué necesita la unidad?', notes: 'Notas', phNotes: 'Algo más (opcional)',
    turnTitle: '＋ Preparar unidad', workTitle: '＋ Pedir trabajo', ePreview: 'Vista previa — solo el cliente puede enviar.', eProp: 'Escoja la propiedad.', eUnit: 'Escriba la unidad.', eNeed: 'Escoja qué se necesita.', ePo: 'Su compañía pide un número de PO. Escríbalo, o toque Enviar otra vez para enviarlo sin número.', eText: 'Díganos qué necesita (unas palabras están bien).',
    thanks: '✓ Gracias — GrayCo recibió su solicitud.', thanksNote: 'Alguien de nuestro equipo se comunicará con usted en breve. Puede seguirla en “Sus solicitudes”.', filesBad: 'Enviada, pero {n} archivo(s) no se enviaron — publíquelos en el tablero.',
    boardTitle: '💬 Tablero de mensajes', general: 'General', phPost: 'Escriba un mensaje…', post: 'Publicar', posting: 'Publicando…', addPhoto: '📷', noPosts: 'Todavía no hay mensajes. Pregunte lo que sea — su equipo de GrayCo contesta aquí.', grayco: 'GrayCo',
    profTitle: '👤 Perfil y presupuesto anual', company: 'Compañía administradora', yourName: 'Su nombre', title: 'Su cargo', phone: 'Teléfono', email: 'Correo', reach: 'La mejor forma de contactarle',
    c_call: 'Llámeme', c_text: 'Envíeme un texto', c_email: 'Envíeme un correo', c_portal: 'Escríbame en el portal', billing: 'Facturación', billName: 'Contacto de facturación', billEmail: 'Correo de facturación', billPhone: 'Teléfono de facturación', poRule: 'Necesitamos un número de PO en cada trabajo', poNote: 'Notas de PO / facturación',
    props: 'Propiedades', addProp: '＋ Agregar una propiedad', propName: 'Nombre de la propiedad', addresses: 'Direcciones / edificios (una por línea)', phAddr: 'Edif. 1: 100 Oak Court Dr, Memphis\n110-140 Oak Court Dr, Memphis', unitNums: 'Números de unidad (opcional)', phUnits: '101-124, 201-224, A1-A12', phUnit: '204, 12-B, 204 y 206', unitCount: 'Cuántas unidades', remove: 'Quitar', budget: '📅 Presupuesto anual', budgetNote: 'Planee el año con nosotros: qué quiere hacer, cuándo y su presupuesto. Su equipo de GrayCo lo ve.',
    addItem: '＋ Agregar un renglón', item: 'Trabajo', when: 'Cuándo (mes / trimestre)', amount: 'Presupuesto $', status: 'Estado', allProps: 'Todas las propiedades', b_planned: 'Planeado', b_requested: 'Solicitado', b_scheduled: 'Programado', b_done: 'Hecho',
    noConn: 'Sin conexión — revise su señal e intente otra vez.', photo: 'Foto', ck_paint: 'Pintura', ck_flooring: 'Pisos', ck_cleaning: 'Limpieza', ck_repairs: 'Reparaciones', ck_appliances: 'Electrodomésticos', ck_doors: 'Puertas y cerraduras', ck_fixtures: 'Lámparas y accesorios', ck_blinds: 'Persianas', ck_drywall: 'Parches de paredes', ck_carpet: 'Limpieza de alfombra',
    emBtn: '🚨 Emergencia', emTitle: '🚨 Emergencia', em911: '¿Fuego, olor a gas o alguien herido? Llame primero al 911.', docs: '📄 Documentos', jobsH: '🏗 Trabajos', yourProps: 'Sus propiedades', allProps: 'Todas las propiedades', act1: '1 trabajo abierto', actN: '{n} trabajos abiertos', actNone: 'Sin trabajos abiertos', plans: '📋 Plan de mantenimiento', plansNone: '', planAll: 'Todas las propiedades', planMore: 'Ver los {n}', slow: 'GrayCo aún no contesta. Revise su señal y toque otra vez.', emWhat: '🚨 Ahora mismo, de día o de noche', em48: '⏱ En 24 a 48 horas', emSend48: 'Enviar solicitud urgente', emThanks48: '✓ GrayCo ya lo tiene.', emThanks482: 'Pensamos llegar en 24 a 48 horas. Esta página le dice cuando alguien lo tiene.', st_urgent: 'Urgente, en 24 a 48 horas', st_taken: '✓ Alguien ya lo tiene', emText: '¿Qué está pasando? (opcional)', phEmText: 'p. ej. Entra agua por el techo en 3 unidades', svcBtn: '🔧 Pedir servicio', svcWhat: '¿Qué hay que arreglar?', svcWhen: '¿Qué tan pronto?', w_48: '24 a 48 horas', w_week: 'Esta semana', w_any: 'Programarlo', svcSend: 'Enviar servicio', svcPhone: 'Teléfono para llamarle', phSvc: 'p. ej. El aire no enfría, fuga en el lavabo, la puerta no cierra', toSvc: '¿Otra cosa? 🔧 Pedir servicio', toEm: '¿Fuga grande, lona, árbol o fuego? 🚨 Emergencia', st_service: 'GrayCo ya lo tiene', emPhone: 'Teléfono para llamarle ahora', emSend: 'Enviar emergencia ahora', emCall: '📞 O llámenos: ', emThanks: '🚨 GrayCo ya fue avisado.', emThanks2: 'Tenga su teléfono cerca, le vamos a llamar. Esta página le dice cuando la ayuda va en camino.', eTrade: 'Toque cuál es.', ePhone: 'Escriba un teléfono al que podamos llamar ahora.', emPhotoNote: 'Las fotos ayudan, pero envíe primero si tiene prisa.', st_alerted: 'GrayCo está avisado', st_onway: '✓ La ayuda va en camino',
    colors: '🎨 Colores y opciones', colTitle: '🎨 Colores y opciones', colNote: 'Lo que usa cada propiedad. Escriba lo que sepa, o tome una foto de la lata de pintura o la etiqueta. Lo usamos en cada trabajo.', colPh: 'Marca, color, número…', colAdd: '＋ Agregar otra cosa', colName: '¿Qué es?', colNone: 'Agregue color de techo, pinturas y más', colOn: 'Colores guardados: ', colNeedProp: 'Primero agregue su propiedad, luego sus colores.', photoOf: 'Foto de {n}', colUnsaved: 'Tiene cambios sin guardar. Toque Guardar primero, o toque la otra propiedad otra vez para dejarlos.', photoBad: 'Guardado, pero una foto no se envió. Intente esa foto otra vez.' }
};
var SPEC_ES = { roof: 'Color y marca del techo', ext_body: 'Pintura exterior: paredes', ext_trim: 'Pintura exterior: molduras', ext_door: 'Puertas de entrada', int_wall: 'Pintura interior: paredes', int_trim: 'Pintura interior: molduras y puertas', floor: 'Pisos', carpet: 'Alfombra', counter: 'Encimeras y gabinetes', fixture: 'Llaves, lámparas y herrajes', appliance: 'Electrodomésticos', blinds: 'Persianas' };   /* patch PMCARE */
var NEED_ES = { hvac: 'Aire y calefacción (HVAC)', repair: 'Reparación / mantenimiento', paint: 'Pintura', flooring: 'Pisos', drywall: 'Paredes (drywall)', doors: 'Puertas y ventanas', plumbing: 'Reparación de plomería', roof: 'Techo / gotera', water: 'Daño por agua', cleaning: 'Limpieza', makeready: 'Preparar para rentar', other: 'Otro' };
function lang(){ try { if (O && O.lang === 'es') return 'es'; if (document.documentElement.lang === 'es') return 'es'; return localStorage.getItem('gc_lang') === 'es' ? 'es' : 'en'; } catch (e) { return 'en'; } }
function T(k, v){ var s = (S[lang()] || S.en)[k]; if (s == null) s = S.en[k] != null ? S.en[k] : k; if (v) Object.keys(v).forEach(function(x){ s = s.split('{' + x + '}').join(v[x]); }); return s; }
function needLabel(n){ return lang() === 'es' && NEED_ES[n.id] ? NEED_ES[n.id] : n.label; }

/* ── the page's own sign-in ── */
function token(){ try { var m = /(?:^#|&)t=([A-Za-z0-9_-]{20,80})/.exec(location.hash || ''); if (m) return m[1]; return localStorage.getItem('gc_portal_t') || ''; } catch (e) { return ''; } }
function sess(){ try { return token() ? '' : (localStorage.getItem('gc_portal_s') || ''); } catch (e) { return ''; } }
function preview(){ return !!(O && O.preview) || !!window.__GC_PREVIEW__; }
function post(fn, body, again){
  var hd = { 'Content-Type': 'application/json' }; if (sess()) hd['x-portal-session'] = sess(); else hd['x-portal-token'] = token();
  /* patch PMPLANS (owner 12/22: "make sure all buttons on these portals are working"): a tap never hangs for good — after 45 s it says so and
     the button works again; just opening something is asked once more by itself. The server keeps one copy of a request sent twice. */
  var read = /^(home|board)$/.test(body.action || ''), ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function(){ ac.abort(); }, read ? 20000 : 45000) : 0;
  return fetch(fn, { method: 'POST', signal: ac ? ac.signal : undefined, headers: hd, body: JSON.stringify(Object.assign(preview() ? { preview: true } : {}, { lang: lang() }, body)), cache: 'no-store', credentials: 'omit' })
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { status: r.status, data: j || { ok: false, error: 'The server answered ' + r.status + '.' } }; }); }, function(e){ return { status: 0, data: { ok: false, error: T(e && e.name === 'AbortError' ? 'slow' : 'noConn') } }; })
    .then(function(r){ clearTimeout(tm); if (read && !again && (r.status === 0 || r.status >= 502)) return new Promise(function(ok){ setTimeout(ok, 1500); }).then(function(){ return post(fn, body, true); }); return r; });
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
    '.pmx-embtn{width:100%;min-height:58px;border:none;border-radius:14px;background:#DC2626;color:#fff;font:800 19px Arial,sans-serif;cursor:pointer}.pmx-sm button.wide{grid-column:1/-1}.pmx-col{display:block;width:100%;text-align:left;border:1px dashed #CBD5E1;border-radius:10px;background:#fff;color:#14202E;font:14px/1.4 Arial;min-height:44px;padding:8px 10px;cursor:pointer;margin:8px 0}.pmx-tr{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pmx-tr button{min-height:64px;border-radius:12px;border:2px solid #CBD5E1;background:#fff;color:#14202E;font:800 16px Arial;cursor:pointer;padding:6px}.pmx-tr button[aria-pressed=true]{background:#FEE2E2;border-color:#DC2626;color:#7F1D1D}.pmx-tr.t48 button[aria-pressed=true]{background:#FEF3C7;border-color:#B45309;color:#7C4A00}#pmx-em-trades>span{display:block;margin:0 0 6px;font:800 16px Arial}.pmx-go.em{background:#DC2626;color:#fff;min-height:60px;font-size:19px}.pmx-sp{display:grid;grid-template-columns:1fr 52px;gap:8px;align-items:end;margin:10px 0}.pmx-sp .pmx-f{margin:0}.pmx-sp .nm{grid-column:1/-1}.pmx-cam{position:relative;overflow:hidden;width:52px;height:46px;border:1px solid #CBD5E1;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer;background:#fff center/cover no-repeat;box-sizing:border-box}.pmx-cam input{position:absolute;inset:0;opacity:0;cursor:pointer}' +
    '.pmx-apt .pmx-pill{flex:0 0 auto}.pmx-svc{width:100%;min-height:56px;border:none;border-radius:14px;background:#14202E;color:#fff;font:800 18px Arial,sans-serif;cursor:pointer}[data-pmx-prop] .pmx-svc{margin-top:10px}.pmx-apt{width:100%;display:flex;align-items:center;gap:10px;text-align:left;border:1px solid #E2DCCD;border-left:5px solid #0F766E;border-radius:14px;background:#FFFDF8;padding:13px 12px;margin-top:10px;cursor:pointer;color:#14202E;font:15px/1.4 Arial,sans-serif}.pmx-apt .g{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.pmx-apt b{font-size:17px;overflow-wrap:anywhere}.pmx-apt .c{font-size:26px;color:#0F766E}.pmx-back{min-height:44px;border:1px solid #CBD5E1;border-radius:12px;background:#fff;color:#14202E;font:700 15px Arial,sans-serif;padding:0 14px;margin-bottom:12px;cursor:pointer}[data-pmx-prop] .pmx-embtn{margin-top:12px}[data-pmx-prop] .pmx-big{margin-top:10px}.pmx-plans{margin:10px 0 12px}.pmx-h3{font:800 16px/1.3 inherit;font-family:inherit;margin:0 0 4px;color:#14202E}.pmx-plan{display:flex;flex-direction:column;gap:2px;border-top:1px solid #ECE6D8;padding:11px 0;min-height:44px;box-sizing:border-box;color:#14202E;text-decoration:none}.pmx-plan b{color:#0F5F58;text-decoration:underline;overflow-wrap:anywhere}.pmx-h2{font:800 18px Arial,sans-serif;margin:0;color:#14202E}.pmx-prop{display:flex;align-items:flex-start;gap:8px;justify-content:space-between}.pmx-prop .a{color:#5B6B7F;font-size:13px}' +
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
  var typed = false; sh.addEventListener('input', function(){ typed = true; }); sh.addEventListener('change', function(){ typed = true; });
  ov.appendChild(sh); ov.addEventListener('click', function(e){ if (e.target === ov && !(typed && sh.querySelector('input,textarea,select'))) close(); });   /* a slip beside a half-written form never throws it away: Close does */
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
    D = r.data; D_AT = Date.now(); paint();
  });
}
/* the page was left open and is looked at again ("This page shows when help is on the way"): read again after half a minute, never over an open sheet */
var D_AT = 0;
function freshen(){
  if (document.hidden || !D || !D_AT || !MAIN || preview() || Date.now() - D_AT < 30e3 || document.querySelector('.pmx-ov') || !MAIN.querySelector('[data-pmx-home], #pmx-back')) return;
  D_AT = Date.now(); var was = D;
  post(FN, { action: 'home' }).then(function(r){
    if (!(r.data && r.data.ok && r.data.pm) || D !== was || document.querySelector('.pmx-ov') || !MAIN.querySelector('[data-pmx-home], #pmx-back') || JSON.stringify(r.data) === JSON.stringify(was)) return;
    var y = window.scrollY; D = r.data; paint(); window.scrollTo(0, y);
  });
}
document.addEventListener('visibilitychange', freshen); window.addEventListener('focus', freshen); window.addEventListener('pageshow', freshen);
/* not a property manager after all (the server decides): the plain project list */
function plain(){
  MAIN.innerHTML = '';
  MAIN.appendChild(card((O.jobs || []).map(function(j){ return h('button', { type: 'button', class: 'jobrow', 'data-job': j.id, on: { click: function(){ O.open(j.id, 'home'); } } }, [h('span', { class: 'grow' }, [h('b', { text: j.name }), h('span', { class: 'muted', text: j.address || '' })])]); })));
}
function unreadMsgs(pid){ var j = (O.jobs || []).filter(function(x){ return x.id === pid; })[0]; return j ? (Number(j.unread) || 0) : 0; }
function toSign(pid){ var j = (O.jobs || []).filter(function(x){ return x.id === pid; })[0]; return j ? (Number(j.toSign) || 0) : 0; }
function reqStatus(r){
  if (r.status === 'declined') return [T('declined'), 'r'];
  if (r.emergency) return r.emState === 'onway' ? [T('st_onway'), ''] : r.emState === 'taken' ? [T('st_taken'), ''] : r.emState === 'service' ? [T('st_service'), 'y'] : r.emState === 'urgent' ? [T('st_urgent'), 'y'] : [T('st_alerted'), 'r'];   /* patch PMCARE */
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
    h('button', { type: 'button', class: 'pmx-embtn', id: 'pmx-emerg', text: T('emBtn'), on: { click: function(){ emForm(); } } }),   /* patch PMCARE */
    h('button', { type: 'button', class: 'pmx-svc', id: 'pmx-svc', text: T('svcBtn'), on: { click: function(){ emForm('', '', '', '', true); } } }),
    h('div', { class: 'pmx-big' }, [h('button', { type: 'button', class: 'w', id: 'pmx-work', text: T('reqWork'), on: { click: function(){ reqForm('work'); } } }), h('button', { type: 'button', class: 't', id: 'pmx-turn', text: T('reqTurn'), on: { click: function(){ reqForm('turn'); } } })]),
    h('div', { class: 'pmx-sm' }, [h('button', { type: 'button', class: 'wide', id: 'pmx-colors', text: T('colors'), on: { click: function(){ colors(); } } }), h('button', { type: 'button', id: 'pmx-board', on: { click: function(){ board(props[0] ? props[0].id : 'gen'); } } }, [T('board'), unreadAll ? h('span', { class: 'pmx-bad', text: String(unreadAll) }) : null]),
      h('button', { type: 'button', id: 'pmx-profile', text: T('profile'), on: { click: profile } })])])], { 'data-pmx-home': '1' }));
  /* requests */
  var reqs = (D.requests || []), openR = reqs.filter(function(r){ return r.open; }), shown = showAllReq ? reqs : (openR.length ? openR : reqs).slice(0, 5);
  var rk = [h('h2', { class: 'pmx-h2', text: T('myReq') + (openR.length ? ' (' + openR.length + ')' : '') })];
  if (!reqs.length) rk.push(h('div', { class: 'pmx-note', text: T('noReq') }));
  shown.forEach(function(r){
    var st = reqStatus(r);
    rk.push(h('div', { class: 'pmx-req', 'data-pmx-req': r.id }, [h('b', { text: (r.emergency ? (r.asap ? '🚨 ' : '🔧 ') : r.turn ? '🔑 ' : '🛠 ') + r.title }),
      h('div', { class: 'pmx-row' }, [h('span', { class: 'pmx-pill ' + st[1], text: st[0] }), r.emergency ? null : r.urgency === 'emergency' ? h('span', { class: 'pmx-pill r', text: T('urgent') }) : r.urgency === 'soon' ? h('span', { class: 'pmx-pill g', text: T('soon') }) : null,
        h('span', { class: 'pmx-note', text: dt(r.at) + (r.files ? ' · 📷 ' + r.files : '') + (r.readyBy ? ' · ' + T('readyBy') + ' ' + dt(r.readyBy) : '') })]),
      r.progressStep === 'job' && r.jobId ? h('button', { type: 'button', class: 'pmx-link', text: '› ' + (r.progress || T('jobSet')), on: { click: function(){ O.open(r.jobId, 'home'); } } }) : null,
      (r.replies || []).length ? h('div', { class: 'pmx-note', text: '💬 ' + r.replies[r.replies.length - 1].by + ': ' + r.replies[r.replies.length - 1].text }) : null,
      r.note ? h('div', { class: 'pmx-note', text: r.note }) : null]));
  });
  if (!showAllReq && reqs.length > shown.length) rk.push(h('button', { type: 'button', class: 'pmx-link', text: T('showAll', { n: reqs.length }), on: { click: function(){ showAllReq = true; paint(); } } }));
  MAIN.appendChild(card(rk, { 'data-pmx-reqs': '1' }));
  /* patch PMPLANS (owner 12/22: "your maintenance plan should go under the property, not at top — what if they have 2 properties or more"):
     each plan sits in its own property's card; one kept for all their properties is in every card */
  var pl = D.plans || [];
  function plansOf(g){ return pl.filter(function(x){ return x.jobId && !propById(x.propId) ? g.jobs.some(function(j){ return j.id === x.jobId; }) : propById(x.propId) ? x.propId === g.id : true; }); }
  function planBox(list, what, key){
    if (!list.length) return null;
    var pk = [h('h3', { class: 'pmx-h3', text: T(what) })], ps = showAllPlans ? list : list.slice(0, 4);
    ps.forEach(function(x){ pk.push(h('a', { class: 'pmx-plan', 'data-pmx-plan': x.id, href: x.url, target: '_blank', rel: 'noopener' }, [h('b', { text: (x.plan ? '📋 ' : '📄 ') + x.name }), h('span', { class: 'pmx-note', text: [x.propId || x.jobId || props.length < 2 ? '' : T('planAll'), dt(x.at)].filter(Boolean).join(' · ') })])); });
    if (list.length > ps.length) pk.push(h('button', { type: 'button', class: 'pmx-link', text: T('planMore', { n: list.length }), on: { click: function(){ showAllPlans = true; paint(); } } }));
    return h('div', what === 'docs' ? { class: 'pmx-plans', 'data-pmx-docs': key } : { class: 'pmx-plans', 'data-pmx-plans': key }, pk);
  }
  /* projects by property */
  if (!props.length) MAIN.appendChild(card([h('div', { class: 'pmx-note', text: T('addProps') })]));
  var groups = props.map(function(p){ return { id: p.id, name: p.name, addr: (p.addresses || [])[0] || '', units: p.units, specs: p.specs || [], jobs: [] }; }), byAddr = {};
  jobs.forEach(function(j){
    var g = groups.filter(function(x){ return x.id && x.id === j.propId; })[0];
    if (!g) { var k = 'a:' + String(j.address || j.name).toLowerCase().split(',')[0]; g = byAddr[k]; if (!g) { g = byAddr[k] = { id: '', name: (j.address || j.name || '').split(',')[0], addr: j.address, jobs: [], loose: true }; groups.push(g); } }
    g.jobs.push(j);
  });
  /* patch PMPLANS (owner 12/22: "maybe you click that apartment and then it shows your list to pick from, and maintenance plans, documents
     show there"): Home = one row per apartment; tap it → its own page. Only one property → its page is right on Home. */
  groups.forEach(function(g){ g.key = g.id || 'a:' + g.name; });
  var cur = CURG && groups.filter(function(g){ return g.key === CURG; })[0];
  if (cur) { MAIN.innerHTML = ''; propPage(cur, true); return; }
  CURG = '';
  if (!groups.length) { if (pl.length) MAIN.appendChild(card([planBox(pl, 'plans', 'all')])); return; }
  if (groups.length === 1) { propPage(groups[0], false); return; }
  var rows = [h('h2', { class: 'pmx-h2', text: T('yourProps') })];
  groups.forEach(function(g){
    var un = g.id ? Number((D.unread || {})[g.id]) || 0 : 0, live = g.jobs.reduce(function(a, x){ return a + (x.small && x.small.length ? x.small.filter(function(w){ return !w.done; }).length : x.done ? 0 : 1); }, 0), sg = 0, m = 0, mine = plansOf(g), np = mine.filter(function(x){ return x.plan; }).length;
    g.jobs.forEach(function(x){ sg += toSign(x.id); m += unreadMsgs(x.id); });
    rows.push(h('button', { type: 'button', class: 'pmx-apt', 'data-pmx-open': g.key, on: { click: function(){ CURG = g.key; showAllPlans = false; paint(); try { window.scrollTo(0, 0); } catch (e) {} } } }, [
      h('span', { class: 'g' }, [h('b', { text: '🏢 ' + g.name }), h('span', { class: 'pmx-note', text: [g.loose ? '' : g.addr, g.units ? T('units', { n: g.units }) : ''].filter(Boolean).join(' · ') }),
        h('span', { class: 'pmx-row' }, [h('span', { class: 'pmx-pill' + (live ? '' : ' g'), text: live ? T(live === 1 ? 'act1' : 'actN', { n: live }) : T('actNone') }), np ? h('span', { class: 'pmx-pill g', text: T('plans') }) : null, un + m ? h('span', { class: 'pmx-pill r', text: '💬 ' + (un + m) }) : null, sg ? h('span', { class: 'pmx-pill y', text: '✍️ ' + sg }) : null])]),
      h('span', { class: 'c', 'aria-hidden': 'true', text: '›' })]));
  });
  MAIN.appendChild(card(rows, { 'data-pmx-list': '1' }));

  /* patch ACCTBOARD: every small job here with its own status, active ones first, all in one spot */
  function smallBox(g){
    var L = []; g.jobs.forEach(function(j){ (j.small || []).forEach(function(w){ L.push({ w: w, j: j }); }); }); if (!L.length) return [];
    var es = lang() === 'es', ES = { Received: 'Recibido', Scheduled: 'Programado', 'In progress': 'En curso', Done: 'Terminado', Invoiced: 'Facturado', Paid: 'Pagado', 'Moved to its own project': 'Ahora es un proyecto' };
    var row = function(x){ var w = x.w, when = w.done ? (w.doneAt ? T('sjFin', { d: dt(w.doneAt) }) : '') : w.scheduled ? T('sjOn', { d: dt(w.scheduled) }) : '';
      return h('button', { type: 'button', class: 'pmx-job' + (w.done ? ' done' : ''), 'data-pmx-small': w.id, style: 'min-height:52px;width:100%', on: { click: function(){ O.open(x.j.id, 'home'); } } }, [h('b', { text: (w.unit ? w.unit + ': ' : '') + w.title }), h('span', { class: 'pmx-row' }, [h('span', { class: 'pmx-pill' + (w.done ? ' g' : ''), text: es ? ES[w.status] || w.status : w.status }), when ? h('span', { class: 'pmx-note', text: when }) : null])]); };
    var part = function(k, l){ if (!l.length) return null; var box = h('div', { class: 'pmx-grid' }, l.slice(0, 8).map(row)), out = [h('div', { class: 'pmx-note', style: 'font-weight:700;margin:8px 0 6px', 'data-pmx-smallh': k, text: T(k) + ' (' + l.length + ')' }), box];
      if (l.length > 8) { var b = h('button', { type: 'button', class: 'pmx-back', text: T('sjAll', { n: l.length }), on: { click: function(){ l.slice(8).forEach(function(x){ box.appendChild(row(x)); }); b.remove(); } } }); out.push(b); } return h('div', {}, out); };
    return [h('h3', { class: 'pmx-h3', text: T('sjH') }), part('sjAct', L.filter(function(x){ return !x.w.done; })), part('sjDone', L.filter(function(x){ return x.w.done; }).sort(function(a, b){ return a.w.doneAt < b.w.doneAt ? 1 : -1; }))].filter(Boolean);
  }
  /* one apartment: its buttons, 📋 plan, 📄 documents, 🏗 jobs */
  function propPage(g, back){
    var un = g.id ? Number((D.unread || {})[g.id]) || 0 : 0, pick = g.id ? 'pm:' + g.id : '', list = plansOf(g), plans = list.filter(function(x){ return x.plan; }), docs = list.filter(function(x){ return !x.plan; });
    var kids = [back ? h('button', { type: 'button', class: 'pmx-back', id: 'pmx-back', text: '‹ ' + T('allProps'), on: { click: function(){ CURG = ''; paint(); try { window.scrollTo(0, 0); } catch (e) {} } } }) : null,
      h('div', { class: 'pmx-prop' }, [h('div', {}, [h('h2', { class: 'pmx-h2', text: '🏢 ' + g.name }), h('div', { class: 'a', text: [g.loose ? '' : g.addr, g.units ? T('units', { n: g.units }) : ''].filter(Boolean).join(' · ') })])])].filter(Boolean);
    if (back) {
      kids.push(h('button', { type: 'button', class: 'pmx-embtn', 'data-pmx-act': 'emerg', text: T('emBtn'), on: { click: function(){ emForm(pick); } } })); kids.push(h('button', { type: 'button', class: 'pmx-svc', 'data-pmx-act': 'svc', text: T('svcBtn'), on: { click: function(){ emForm(pick, '', '', '', true); } } }));
      kids.push(h('div', { class: 'pmx-big' }, [h('button', { type: 'button', class: 'w', 'data-pmx-act': 'work', text: T('reqWork'), on: { click: function(){ reqForm('work', pick); } } }), h('button', { type: 'button', class: 't', 'data-pmx-act': 'turn', text: T('reqTurn'), on: { click: function(){ reqForm('turn', pick); } } })]));
    }
    if (g.id) kids.push(h('div', { class: 'pmx-sm', style: 'margin-top:10px' }, [h('button', { type: 'button', class: 'wide', 'data-pmx-boardbtn': g.id, on: { click: function(){ board(g.id); } } }, [T('board'), un ? h('span', { class: 'pmx-bad', text: String(un) }) : null])]));
    if (g.id) kids.push(h('button', { type: 'button', class: 'pmx-col', 'data-pmx-colors': g.id, text: '🎨 ' + (specText(g.specs, 3) || T('colNone')), on: { click: function(){ colors(g.id); } } }));   /* patch PMCARE */
    var pb = planBox(plans, 'plans', g.id || 'addr'), db = planBox(docs, 'docs', g.id || 'addr');
    if (pb) kids.push(pb); if (db) kids.push(db);
    smallBox(g).forEach(function(x){ kids.push(x); });
    kids.push(h('h3', { class: 'pmx-h3', text: T('jobsH') }));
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
  }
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

/* patch APTADDR: the building and unit boxes suggest what is on file for that property; anything else can be typed */
function unitsOf(p){
  var out = [], seen = {}, add = function(v){ if (v && !seen[v] && out.length < 500) { seen[v] = 1; out.push(v); } };
  [p.unitList || ''].concat((p.addresses || []).map(function(a){ var m = /[([]\s*(?:units?|apts?\.?|#)?\s*([^)\]]+)[)\]]\s*$/i.exec(a); return m ? m[1] : ''; })).join(',').split(/[,;&\n]+/).forEach(function(t){
    t = t.trim(); var r = /^([A-Za-z]*-?)(\d{1,5})\s*(?:-|–|to|thru|through)\s*([A-Za-z]*-?)(\d{1,5})$/i.exec(t);
    if (r && (!r[3] || r[3].toLowerCase() === r[1].toLowerCase()) && +r[4] >= +r[2] && +r[4] - +r[2] < 400) { for (var n = +r[2]; n <= +r[4]; n++) add(r[1] + String(n).padStart(r[2].length, '0')); } else add(t); });
  return out;
}
var DLN = 0;
function aptHelp(prop, bld, unit){
  var a = h('datalist', { id: 'pmx-dl' + (++DLN) }), b = h('datalist', { id: 'pmx-dl' + (++DLN) });
  document.body.appendChild(a); document.body.appendChild(b); bld.setAttribute('list', a.id); unit.setAttribute('list', b.id); bld.setAttribute('autocomplete', 'off'); unit.setAttribute('autocomplete', 'off');
  function draw(){ var p = propById(String(prop.value).replace(/^pm:/, '')) || {}; a.innerHTML = ''; b.innerHTML = '';
    (p.addresses || []).forEach(function(x){ a.appendChild(h('option', { value: String(x).replace(/\s*[([][^)\]]*[)\]]\s*$/, '') })); }); unitsOf(p).forEach(function(x){ b.appendChild(h('option', { value: x })); }); }
  prop.addEventListener('change', draw); draw();
}
/* ── ＋ Request work / ＋ Unit turn ── */
function reqForm(kind, propPick){
  if (busy) return;
  var P = D.profile || {}, F = [], urgency = 'normal';
  var props = (D.reqProps || []);
  var prop = select('pmx-prop', [['', T('pickProp')]].concat(props.map(function(p){ return [p.id, p.label]; })), propPick || (props.length === 1 ? props[0].id : ''));
  var bld = input('pmx-bldg', 'text', '', T('building'), 120), unit = input('pmx-unit', 'text', '', T('phUnit'), 80); aptHelp(prop, bld, unit);
  var onfile = h('div', { class: 'pmx-note', id: 'pmx-onfile' });   /* patch PMCARE: their colors ride along by themselves */
  function drawFile(){ var p = propById(String(prop.value).replace(/^pm:/, '')), t = p ? specText(p.specs, 12) : ''; onfile.textContent = t ? '🎨 ' + T('colOn') + t : ''; }
  prop.addEventListener('change', drawFile); drawFile();
  var kids = [field(T('property'), prop), onfile, h('div', { class: 'pmx-2' }, [field(T('building'), bld), field(kind === 'turn' ? T('unitReq') : T('unit'), unit)])];
  var need = null, details = null, moveOut = null, readyBy = null, cks = [];
  if (kind === 'work') {
    need = select('pmx-need', [['', T('pick')]].concat((D.needs || []).map(function(n){ return [n.id, needLabel(n)]; })), '');
    details = h('textarea', { class: 'pmx-in', id: 'pmx-text', maxlength: '3000', placeholder: T('phDetails') });
    kids.push(field(T('need'), need), field(T('details'), details));
    var emNote = h('div', { class: 'pmx-em', hidden: true }, [T('em1'), h('a', { href: EMERGENCY_TEL, text: EMERGENCY }), T('em2')]);
    var seg = h('div', { class: 'pmx-seg', role: 'group' });
    ['normal', 'soon', 'emergency'].forEach(function(u){ seg.appendChild(h('button', { type: 'button', class: u === 'emergency' ? 'em' : '', 'data-u': u, 'aria-pressed': u === urgency ? 'true' : 'false', text: T('u_' + u), on: { click: function(){ if (u === 'emergency') { sh.close(); emForm(prop.value, bld.value, unit.value, details.value); return; } urgency = u; Array.prototype.forEach.call(seg.children, function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-u') === u ? 'true' : 'false'); }); emNote.hidden = u !== 'emergency'; } } })); });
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
  var noPo = false, sh = sheet('pmx-reqsheet', kind === 'turn' ? T('turnTitle') : T('workTitle'), kids);
  sh.el.setAttribute('data-pmx-kind', kind);
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    if (!prop.value) { err.textContent = T('eProp'); prop.focus(); return; }
    if (kind === 'turn' && unit.value.trim().length < 1) { err.textContent = T('eUnit'); unit.focus(); return; }
    if (kind === 'work' && !need.value) { err.textContent = T('eNeed'); need.focus(); return; }
    if (kind === 'work' && details.value.trim().length < 5) { err.textContent = T('eText'); details.focus(); return; }
    if (P.billing && P.billing.poRequired && !po.value.trim() && !noPo) { noPo = true; err.textContent = T('ePo'); po.focus(); return; }   /* they told us every job needs a PO: asked once, never blocked */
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

/* ── patch PMCARE: 🚨 emergency — what, where, a phone, send ── */
function propById(id){ return ((D.profile || {}).properties || []).filter(function(p){ return p.id === id; })[0] || null; }
function specLabel(x){ return lang() === 'es' && SPEC_ES[x.id] ? SPEC_ES[x.id] : x.label; }
function specText(l, n){ return (l || []).filter(function(x){ return x.value; }).slice(0, n).map(function(x){ return specLabel(x) + ': ' + x.value; }).join(' · '); }
/* patch SVCCALL (owner 12/22): one form, two doors: 🚨 the four real emergencies · 🔧 a service call of any kind, with how soon */
function emForm(propPick, b0, u0, t0, svc){
  if (busy) return;
  var P = D.profile || {}, F = [], trade = '', props = D.reqProps || [];
  var prop = select('pmx-em-prop', [['', T('pickProp')]].concat(props.map(function(p){ return [p.id, p.label]; })), propPick || (props.length === 1 ? props[0].id : ''));
  var bld = input('pmx-em-bldg', 'text', b0 || '', '', 120), unit = input('pmx-em-unit', 'text', u0 || '', T('phUnit'), 80), phone = input('pmx-em-phone', 'tel', P.phone || '', '', 40), access = input('pmx-em-access', 'text', '', T('phAccess'), 200);
  aptHelp(prop, bld, unit);
  var details = h('textarea', { class: 'pmx-in', id: 'pmx-em-text', maxlength: '1500', placeholder: T(svc ? 'phSvc' : 'phEmText') }); details.value = t0 || '';
  var tr = h('div', { id: 'pmx-em-trades', role: 'group' }), g1 = h('div', { class: 'pmx-tr' }), g2 = h('div', { class: 'pmx-tr t48' });   /* patch ASAPONLY: 24/7 first, then 24–48 hours */
  tr.appendChild(h('span', { text: T(svc ? 'svcWhat' : 'emWhat') })); tr.appendChild(svc ? g2 : g1);
  tr.appendChild(h('button', { type: 'button', class: 'pmx-link', id: 'pmx-em-switch', text: T(svc ? 'toEm' : 'toSvc'), on: { click: function(){ if (busy) return; sh.close(); emForm(prop.value, bld.value, unit.value, details.value, !svc); } } }));
  var when = '', ws = h('div', { class: 'pmx-seg', role: 'group', id: 'pmx-when' });
  ['', 'week', 'any'].forEach(function(w){ ws.appendChild(h('button', { type: 'button', 'data-w': w, 'aria-pressed': w === when ? 'true' : 'false', text: T('w_' + (w || '48')), on: { click: function(){ when = w; Array.prototype.forEach.call(ws.children, function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-w') === w ? 'true' : 'false'); }); } } })); });
  (D.trades || []).filter(function(t){ return !!t.asap === !svc; }).forEach(function(t){ (t.asap ? g1 : g2).appendChild(h('button', { type: 'button', 'data-trade': t.id, 'aria-pressed': 'false', text: t.icon + ' ' + (lang() === 'es' ? t.es : t.label), on: { click: function(){ trade = t.id; err.textContent = ''; Array.prototype.forEach.call(tr.querySelectorAll('button'), function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-trade') === trade ? 'true' : 'false'); }); } } })); });
  var err = h('div', { class: 'pmx-err', role: 'alert' }), go = h('button', { type: 'button', class: 'pmx-go' + (svc ? '' : ' em'), id: 'pmx-em-send', text: T(svc ? 'svcSend' : 'emSend') });
  var call = h('a', { href: EMERGENCY_TEL, class: 'pmx-link', style: 'display:block;text-align:center', text: T('emCall') + EMERGENCY });
  var pics = filePicker(F, 'pmx-em-files');
  var sh = sheet('pmx-emsheet', T(svc ? 'svcBtn' : 'emTitle'), [svc ? null : h('div', { class: 'pmx-em', style: 'clear:both;margin-top:14px', text: T('em911') }), h('div', { class: 'pmx-f', style: svc ? 'clear:both;padding-top:10px' : '' }, [tr]), svc ? h('div', { class: 'pmx-f' }, [h('span', { text: T('svcWhen') }), ws]) : null, field(T('property'), prop), h('div', { class: 'pmx-2' }, [field(T('building'), bld), field(T('unit'), unit)]),
    field(T(svc ? 'svcPhone' : 'emPhone'), phone), field(T('emText'), details), err, go, call, field(T('access'), access), pics, h('div', { class: 'pmx-note', text: T('emPhotoNote') })]);
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    if (!trade) { err.textContent = T('eTrade'); tr.scrollIntoView({ block: 'center' }); return; }
    if (!prop.value) { err.textContent = T('eProp'); prop.focus(); return; }
    if (phone.value.replace(/\D/g, '').length < 10) { err.textContent = T('ePhone'); phone.focus(); return; }
    busy = true; go.disabled = true; go.textContent = T('sending');
    post(RFN, { action: 'project', property: prop.value, workType: 'commaint', text: details.value, urgency: 'emergency', contact: 'call', name: P.name || '', pm: { type: 'emergency', trade: trade, when: svc ? when : '', building: bld.value, unit: unit.value, phone: phone.value, access: access.value } }).then(function(r){
      busy = false;
      if (!(r.data && r.data.ok)) { go.disabled = false; go.textContent = T(svc ? 'svcSend' : 'emSend'); err.textContent = ((r.data && r.data.error) || T('noConn')) + ' ' + T('emCall') + EMERGENCY; return; }
      /* the alert is out: say so now, the photos follow */
      var id = r.data.request.id, files = F.slice(), bad = 0, note = h('div', { class: 'pmx-note', 'aria-live': 'polite' }), done = h('button', { type: 'button', class: 'pmx-go', id: 'pmx-em-done', text: T('done'), on: { click: function(){ sh.close(); load(); } } });
      sh.el.innerHTML = ''; sh.el.appendChild(h('div', { class: 'pmx-thanks', id: 'pmx-em-thanks', text: T(r.data.asap ? 'emThanks' : 'emThanks48') })); sh.el.appendChild(h('p', { text: r.data.asap ? T('emThanks2') : (r.data.say || T('emThanks482')) })); sh.el.appendChild(h('a', { href: EMERGENCY_TEL, class: 'pmx-link', text: T('emCall') + EMERGENCY })); sh.el.appendChild(note); sh.el.appendChild(done);
      var n = files.length, i = 0; done.disabled = n > 0;
      (function next(){ var f = files.shift(); if (!f) { done.disabled = false; note.textContent = bad ? T('filesBad', { n: bad }) : ''; return; } i++; note.textContent = T('sendingPhotos', { i: i, n: n });
        readFile(f).then(function(d){ return post(RFN, { action: 'attach', id: id, file: d }).then(function(x){ if (!(x.data && x.data.ok)) bad++; }); }, function(){ bad++; }).then(next); })();
    });
  });
}

/* ── patch PMCARE: 🎨 colors & options, one list per property ── */
function colors(propId){
  if (busy) return;
  var props = (D.profile || {}).properties || [];
  if (!props.length) { profile(); return; }
  var cur = propId || props[0].id, rows = [], dirty = false, warned = '';
  var tabs = h('div', { class: 'pmx-chipsel', role: 'tablist' }), list = h('div', { id: 'pmx-col-list' }), err = h('div', { class: 'pmx-err', role: 'alert' }), go = h('button', { type: 'button', class: 'pmx-go', id: 'pmx-col-save', text: T('save') });
  function row(x, custom){
    var r = { id: x.id, label: x.label, custom: custom, file: null };
    r.nm = custom ? input('', 'text', x.label || '', T('colName'), 60) : null; r.val = input('', 'text', x.value || '', T('colPh'), 200); r.val.setAttribute('data-spec', x.id);
    if (r.nm) { r.nm.setAttribute('data-spec-name', x.id); r.nm.addEventListener('input', function(){ dirty = true; }); } r.val.addEventListener('input', function(){ dirty = true; });
    var fi = h('input', { type: 'file', accept: 'image/*', 'data-spec-photo': x.id, 'aria-label': T('photoOf', { n: x.label || '' }) }), cam = h('label', { class: 'pmx-cam' }, [x.photo ? null : '📷', fi]);
    if (x.photo && /^https:\/\//.test(x.photo)) cam.style.backgroundImage = 'url("' + String(x.photo).replace(/["\\\n]/g, '') + '")';
    fi.addEventListener('change', function(){ var f = fi.files && fi.files[0]; if (!f) return; r.file = f; dirty = true; try { cam.style.backgroundImage = 'url("' + URL.createObjectURL(f) + '")'; if (cam.firstChild !== fi) cam.removeChild(cam.firstChild); } catch (e) {} });
    rows.push(r); list.appendChild(h('div', { class: 'pmx-sp', 'data-spec-row': x.id }, [custom ? h('div', { class: 'nm' }, [r.nm]) : null, custom ? r.val : field(specLabel(x), r.val), cam]));
    return r;
  }
  function draw(){
    var p = propById(cur) || props[0], have = {}, def = D.specRows || {}; rows = []; list.innerHTML = ''; dirty = false; warned = ''; err.textContent = '';
    (p.specs || []).forEach(function(x){ have[x.id] = x; });
    Object.keys(def).forEach(function(k){ row(have[k] || { id: k, label: def[k], value: '' }, false); });
    (p.specs || []).forEach(function(x){ if (!def[x.id]) row(x, true); });
  }
  function drawTabs(){ tabs.innerHTML = ''; props.forEach(function(p){ tabs.appendChild(h('button', { type: 'button', 'data-col-prop': p.id, 'aria-pressed': p.id === cur ? 'true' : 'false', text: p.name, on: { click: function(){ if (p.id === cur || busy) return; if (dirty && warned !== p.id) { warned = p.id; err.textContent = T('colUnsaved'); go.scrollIntoView({ block: 'center' }); return; } cur = p.id; drawTabs(); draw(); } } })); }); }
  var add = h('button', { type: 'button', class: 'pmx-link', id: 'pmx-col-add', text: T('colAdd'), on: { click: function(){ var r = row({ id: 'c' + Math.random().toString(36).slice(2, 10), label: '', value: '' }, true); dirty = true; r.nm.focus(); } } });
  var sh = sheet('pmx-colsheet', T('colTitle'), [h('div', { class: 'pmx-note', text: T('colNote') }), tabs, list, add, err, go]);
  go.addEventListener('click', function(){
    if (busy) return; err.textContent = '';
    if (preview()) { err.textContent = T('ePreview'); return; }
    busy = true; go.disabled = true; go.textContent = T('saving');
    var specs = rows.map(function(r){ return { id: r.id, label: r.custom ? r.nm.value : r.label, value: r.val.value }; }), pics = rows.filter(function(r){ return r.file; }), bad = 0;
    post(FN, { action: 'specs-save', propId: cur, specs: specs }).then(function(r){
      if (!(r.data && r.data.ok)) { busy = false; go.disabled = false; go.textContent = T('save'); err.textContent = (r.data && r.data.error) || T('noConn'); return; }
      var latest = r.data.specs;
      (function next(){
        var x = pics.shift();
        if (!x) { busy = false; go.disabled = false; var p = propById(cur); if (p) p.specs = latest; if (bad) { go.textContent = T('save'); err.textContent = T('photoBad'); return; } draw(); go.textContent = T('saved'); setTimeout(function(){ go.textContent = T('save'); }, 1800); return; }
        readFile(x.file).then(function(d){ return post(FN, { action: 'spec-photo', propId: cur, id: x.id, label: x.custom ? x.nm.value : x.label, file: d }).then(function(q){ if (q.data && q.data.ok) { latest = q.data.specs; x.file = null; } else bad++; }); }, function(){ bad++; }).then(next);
      })();
    });
  });
  sh.el.querySelector('[data-pmx-close]').addEventListener('click', function(){ paint(); });
  drawTabs(); draw();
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
      var nm = input('', 'text', p.name, T('propName'), 100), ad = h('textarea', { class: 'pmx-in', maxlength: '20000', rows: '4', placeholder: T('phAddr') }), un = input('', 'number', p.units || '', '', 6), ul = h('textarea', { class: 'pmx-in', maxlength: '2000', rows: '2', placeholder: T('phUnits'), 'data-pf-plist': String(i) });
      ul.value = p.unitList || ''; ul.addEventListener('input', function(){ p.unitList = ul.value.replace(/\n/g, ', '); });
      ad.value = (p.addresses || []).join('\n'); nm.setAttribute('data-pf-pname', String(i)); ad.setAttribute('data-pf-paddr', String(i)); un.setAttribute('data-pf-punits', String(i)); un.setAttribute('inputmode', 'numeric');
      nm.addEventListener('input', function(){ p.name = nm.value; }); ad.addEventListener('input', function(){ p.addresses = ad.value.split('\n'); }); un.addEventListener('input', function(){ p.units = un.value; });
      nm.addEventListener('change', drawBudget);
      propBox.appendChild(h('div', { class: 'pmx-box', 'data-pf-prop': p.id }, [field(T('propName'), nm), field(T('addresses'), ad), field(T('unitNums'), ul), field(T('unitCount'), un),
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

window.GCPM = { home: function(main, opts){ MAIN = main; O = opts || {}; showAllReq = false; showAllPlans = false; return load(); }, _state: function(){ return D; } };
})();
