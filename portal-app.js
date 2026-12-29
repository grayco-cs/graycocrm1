/* GrayCo Portal — the working portal for companies that work with GrayCo (build 33.151).
   Loaded by portal.html only after the server says this sign-in / link is one of theirs.
   Everything goes through /.netlify/functions/portal-access with the signed-in session (x-portal-session).
   English / Español: every string is in L below; the choice is remembered on this device. */
(function(){
'use strict';
var FN = '/.netlify/functions/portal-access';
var OFFICE = '901-585-0944';   /* LEGAL2-patch */
var L = {
  en: {
    hi: 'Welcome', portal: 'GrayCo Portal', home: 'Home', jobs: 'Jobs', pay: 'Pay', papers: 'Papers', back: '‹ Back', close: 'Close',
    needs: 'Needs you', nothingNeeded: 'Nothing waiting on you. Thank you!', week: 'This week', noWeek: 'Nothing on the schedule this week.',
    bidDue: 'Bid due', bidOpenBid: 'Open & bid', bidsNone: 'No jobs to bid right now — GrayCo invites you when one fits your trade.', toBid: '📝 To bid', jobsNow: '🔨 Jobs I\'m on now', jobsNext: '✅ Awarded / coming up', jobsDone: '✔ Done', poHint: 'Use this PO at Home Depot, Lowe\'s and the supply house so it lands on the right job.',
    money: 'Money', submitted: 'Submitted', approvedM: 'Approved', paidMonth: 'Paid this month', yourJobs: 'Your jobs', noJobs: 'No jobs with GrayCo yet. Your Project Manager adds you to a job, and it shows up here.',
    newScope: 'New scope', unread: 'new message', unreads: 'new messages', starts: 'starts', ends: 'ends', done: 'done',
    nScope: 'Sub agreement to sign', nCo: 'Change order to sign', nPunch: 'Punch item', nMsg: 'Messages from GrayCo', nCoiExp: 'Insurance certificate has run out — upload a new one', nCoiSoon: 'Insurance certificate runs out in {d} days — upload a new one', nW9: 'GrayCo needs your W-9', rejectedP: 'Rejected: {r} — please upload a new one',
    overview: 'Overview', scope: 'Scope', cos: 'Change orders', photos: 'Photos', progress: 'Progress', punch: 'Punch list', invoices: 'Invoices', messages: 'Messages',
    address: 'Address', maps: 'Open in Maps', po: 'PO#', dates: 'Dates', schedule: 'Your days on the schedule', site: 'Site notes', gate: 'Gate code', parking: 'Parking', hours: 'Work hours', dumpster: 'Dumpster', power: 'Power', water: 'Water', notes: 'Notes', none: '—',
    pm: 'Your Project Manager', call: 'Call', text: 'Text', email: 'E-mail', office: 'GrayCo office', customer: 'Customer',
    scopeUpd: '🔄 Scope updated — what changed', chAdded: 'Added', chRemoved: 'Taken out', chChanged: 'Changed', asTitle: 'Your part of this job', asJob: 'Entire job', asPart: 'Your scope', asJobTxt: 'GrayCo assigned you the entire job.', asPartTxt: '{n} line items in {t} trade(s) — only these are yours on this job.', asPrice: 'Your agreed price (your bid)', asBudget: 'Budget for this work',
    version: 'Version', date: 'Date', area: 'Area', desc: 'Work', qty: 'Qty', unit: 'Unit', meas: 'Measurement', included: 'Included', excluded: 'Not included', matGc: 'Material GrayCo provides', matSub: 'Material you provide',
    files: 'Plans, drawings and specs', open: 'Open', yourTotal: 'Your total for this scope', coTotal: 'Amount of this change order', accept: '✍️ Review & sign', acceptScope: '✍️ Review & sign', ask: 'Ask a question', accepted: 'Signed',
    signTitle: 'Sign', signAgreeScope: 'I agree to do this scope of work for {amt} as written above (sub agreement with GrayCo Construction Services, version {v}).', signAgreeCo: 'I agree to this change order for {amt} as written above (version {v}).',
    signName: 'Your full name', signDraw: 'Draw your signature (or leave it blank and sign with your typed name):', signClear: 'Clear signature', signBtn: 'Sign', signNeedName: 'Please type your full name.', signNeedAgree: 'Please tick the box to agree.', signedBy: 'Signed by {n}', signing: 'Signing…', asked: 'Question sent — your PM will answer in Messages',
    typeQ: 'Type your question', send: 'Send', cancel: 'Cancel', noScope: 'GrayCo has not sent a scope for this job yet.', noCo: 'No change orders.', confirmAccept: 'Accept this scope for {t}?',
    addPhotos: '📷 Add photos', photoNote: 'Note (optional)', noPhotos: 'No photos yet.', you: 'You', grayco: 'GrayCo',
    pct: '% done', postProgress: 'Post progress', progressNote: 'What got done today', noProgress: 'No progress posted yet.',
    noPunch: 'No punch items for you on this job.', markDone: 'Mark done with a photo', isDone: 'Done', due: 'due',
    newInvoice: '🧾 Send an invoice', amount: 'Amount', invNum: 'Your invoice #', againstScope: 'For', whole: 'This job', invFile: 'Invoice (PDF or photo)', invNote: 'Note (optional)',
    payRule: 'Invoices in by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday, are paid that payday. Otherwise: the next payday. Paydays are the 1st and the 15th; when a payday is a Thursday, both by 2 PM that Wednesday. Send invoices to invoices@grayco-cs.com (include the job name/PO).', stSubmitted: 'Submitted', stApproved: 'Approved', stScheduled: 'Scheduled to pay', stPaid: 'Paid', stDeclined: 'Not approved — call the office', stVoid: 'Cancelled by GrayCo', noInvoices: 'No invoices yet.', payOn: 'pay date', payExpect: 'If approved in time, paid on', payByCheck: 'Paid by check', paidOn: 'paid',
    lien: 'A signed lien waiver is required for this job. Upload it under Papers.',
    msgPh: 'Write a message', noMsgs: 'No messages yet. Write to your Project Manager here.', read: 'Read', sentM: 'Sent', attach: '📎 Photo / file',
    w9: 'W-9', coi: 'Insurance certificate (COI)', agreement: 'Agreement with GrayCo', lienW: 'Lien waivers', onFile: 'On file', missing: 'Not on file', sentFile: 'Sent — GrayCo is filing it', expires: 'Expires', expired: 'Expired', upload: 'Upload', uploadNew: 'Upload new', expDate: 'Date it runs out', language: 'Language', score: 'Your GrayCo scorecard', scoreShow: 'Show my scorecard', scoreHide: 'Hide', scoreTips: 'How to raise it', scoreNote: 'From your on-time work, punch items, callbacks, paperwork and your PM\u2019s rating. Only you and GrayCo see it.',
    bidsTitle: 'GrayCo bids', bidsInvite: "You're invited to bid on GrayCo jobs at bids.grayco-cs.com.", bidsAccept: 'Accept invite', bidsPw: 'Choose a password for the bid site (8 or more characters)', bidsWaiting: 'Waiting for GrayCo approval. You get an e-mail when you can sign in.', bidsApproved: 'Approved — sign in with your e-mail and password.', bidsOpen: 'Open bids.grayco-cs.com', bidsOff: 'Bid site access is turned off. Call the office.', bidsNoEmail: 'GrayCo needs your e-mail on file first. Call the office.',
    signout: 'Sign out', saved: 'Sent to GrayCo', failed: 'That did not go through. Try again.', noSig: 'No signal, so it did not go through. Check your signal and try again.', sending: 'Sending…', tooBig: 'That file is too big (4 MB at most).', pickFile: 'Pick a file first.',
    dlicense: 'GrayCo Construction Services · TN #85034 BCB · AR #0486990627 · MS #27769', jobsTo: 'Jobs to bid', loadFail: 'Could not load. Check your signal and try again.', retry: 'Try again',
    awarded: 'Awarded', inprogress: 'In Progress', complete: 'Complete', bidding: 'Bidding'
  },
  es: {
    hi: 'Bienvenido', portal: 'Portal GrayCo', home: 'Inicio', jobs: 'Trabajos', pay: 'Pagos', papers: 'Papeles', back: '‹ Atrás', close: 'Cerrar',
    needs: 'Pendiente para usted', nothingNeeded: 'Nada pendiente. ¡Gracias!', week: 'Esta semana', noWeek: 'Nada en el calendario esta semana.',
    bidDue: 'Fecha límite', bidOpenBid: 'Abrir y licitar', bidsNone: 'No hay trabajos para licitar ahora — GrayCo le invita cuando uno sea de su oficio.', toBid: '📝 Para licitar', jobsNow: '🔨 Trabajos en curso', jobsNext: '✅ Adjudicados / próximos', jobsDone: '✔ Terminados', poHint: 'Use este PO en Home Depot, Lowe\'s y el proveedor para que se cargue al trabajo correcto.',
    money: 'Dinero', submitted: 'Enviado', approvedM: 'Aprobado', paidMonth: 'Pagado este mes', yourJobs: 'Sus trabajos', noJobs: 'Todavía no tiene trabajos con GrayCo. Su Gerente de Proyecto lo agrega a un trabajo y aparece aquí.',
    newScope: 'Alcance nuevo', unread: 'mensaje nuevo', unreads: 'mensajes nuevos', starts: 'empieza', ends: 'termina', done: 'hecho',
    nScope: 'Acuerdo de subcontrato para firmar', nCo: 'Orden de cambio para firmar', nPunch: 'Pendiente de la lista final', nMsg: 'Mensajes de GrayCo', nCoiExp: 'El certificado de seguro venció — suba uno nuevo', nCoiSoon: 'El certificado de seguro vence en {d} días — suba uno nuevo', nW9: 'GrayCo necesita su W-9', rejectedP: 'Rechazado: {r} — por favor suba uno nuevo',
    overview: 'Resumen', scope: 'Alcance', cos: 'Órdenes de cambio', photos: 'Fotos', progress: 'Avance', punch: 'Lista final', invoices: 'Facturas', messages: 'Mensajes',
    address: 'Dirección', maps: 'Abrir en Mapas', po: 'PO#', dates: 'Fechas', schedule: 'Sus días en el calendario', site: 'Notas del sitio', gate: 'Código del portón', parking: 'Estacionamiento', hours: 'Horario de trabajo', dumpster: 'Contenedor de basura', power: 'Electricidad', water: 'Agua', notes: 'Notas', none: '—',
    pm: 'Su Gerente de Proyecto', call: 'Llamar', text: 'Mensaje de texto', email: 'Correo', office: 'Oficina de GrayCo', customer: 'Cliente',
    scopeUpd: '🔄 Alcance actualizado — qué cambió', chAdded: 'Agregado', chRemoved: 'Quitado', chChanged: 'Cambiado', asTitle: 'Su parte de este trabajo', asJob: 'Trabajo completo', asPart: 'Su alcance', asJobTxt: 'GrayCo le asignó el trabajo completo.', asPartTxt: '{n} partidas en {t} oficio(s) — solo estas son suyas en este trabajo.', asPrice: 'Su precio acordado (su oferta)', asBudget: 'Presupuesto para este trabajo', version: 'Versión', date: 'Fecha', area: 'Área', desc: 'Trabajo', qty: 'Cant.', unit: 'Unidad', meas: 'Medida', included: 'Incluido', excluded: 'No incluido', matGc: 'Material que pone GrayCo', matSub: 'Material que pone usted',
    files: 'Planos, dibujos y especificaciones', open: 'Abrir', yourTotal: 'Su total por este alcance', coTotal: 'Monto de esta orden de cambio', accept: '✍️ Revisar y firmar', acceptScope: '✍️ Revisar y firmar', ask: 'Hacer una pregunta', accepted: 'Firmado',
    signTitle: 'Firmar', signAgreeScope: 'Acepto hacer este alcance de trabajo por {amt} como está escrito arriba (acuerdo de subcontrato con GrayCo Construction Services, versión {v}).', signAgreeCo: 'Acepto esta orden de cambio por {amt} como está escrita arriba (versión {v}).',
    signName: 'Su nombre completo', signDraw: 'Dibuje su firma (o déjela en blanco y firme con su nombre escrito):', signClear: 'Borrar firma', signBtn: 'Firmar', signNeedName: 'Por favor escriba su nombre completo.', signNeedAgree: 'Por favor marque la casilla para aceptar.', signedBy: 'Firmado por {n}', signing: 'Firmando…', asked: 'Pregunta enviada — su gerente contestará en Mensajes',
    typeQ: 'Escriba su pregunta', send: 'Enviar', cancel: 'Cancelar', noScope: 'GrayCo todavía no ha enviado un alcance para este trabajo.', noCo: 'No hay órdenes de cambio.', confirmAccept: '¿Acepta este alcance para {t}?',
    addPhotos: '📷 Agregar fotos', photoNote: 'Nota (opcional)', noPhotos: 'Todavía no hay fotos.', you: 'Usted', grayco: 'GrayCo',
    pct: '% hecho', postProgress: 'Publicar avance', progressNote: 'Lo que se hizo hoy', noProgress: 'Todavía no hay avance publicado.',
    noPunch: 'No tiene pendientes en este trabajo.', markDone: 'Marcar hecho con una foto', isDone: 'Hecho', due: 'para el',
    newInvoice: '🧾 Enviar una factura', amount: 'Monto', invNum: 'Su factura #', againstScope: 'Por', whole: 'Este trabajo', invFile: 'Factura (PDF o foto)', invNote: 'Nota (opcional)',
    payRule: 'Las facturas recibidas hasta el miércoles antes de un día de pago y aprobadas por su gerente de proyecto a más tardar a las 2 PM del día siguiente, jueves, se pagan ese día de pago. Las demás, el siguiente día de pago. Los días de pago son el 1 y el 15; si el día de pago cae en jueves, ambas cosas a más tardar a las 2 PM de ese miércoles. Envíe las facturas a invoices@grayco-cs.com (con el nombre del trabajo y el PO).', stSubmitted: 'Enviada', stApproved: 'Aprobada', stScheduled: 'Programada para pagar', stPaid: 'Pagada', stDeclined: 'No aprobada — llame a la oficina', stVoid: 'Anulada por GrayCo', noInvoices: 'Todavía no hay facturas.', payOn: 'fecha de pago', payExpect: 'Si se aprueba a tiempo, se paga el', payByCheck: 'Pagada con cheque', paidOn: 'pagada',
    lien: 'Este trabajo requiere una renuncia de gravamen (lien waiver) firmada. Súbala en Papeles.',
    msgPh: 'Escriba un mensaje', noMsgs: 'Todavía no hay mensajes. Escríbale a su Gerente de Proyecto aquí.', read: 'Leído', sentM: 'Enviado', attach: '📎 Foto / archivo',
    w9: 'W-9', coi: 'Certificado de seguro (COI)', agreement: 'Acuerdo con GrayCo', lienW: 'Renuncias de gravamen', onFile: 'En archivo', missing: 'No está en archivo', sentFile: 'Enviado — GrayCo lo está archivando', expires: 'Vence', expired: 'Vencido', upload: 'Subir', uploadNew: 'Subir nuevo', expDate: 'Fecha en que vence', language: 'Idioma', score: 'Su calificación con GrayCo', scoreShow: 'Ver mi calificación', scoreHide: 'Ocultar', scoreTips: 'Cómo subirla', scoreNote: 'Según trabajos a tiempo, pendientes, llamadas de garantía, papeles y la calificación de su gerente. Solo usted y GrayCo la ven.',
    bidsTitle: 'Licitaciones GrayCo', bidsInvite: 'Está invitado a licitar trabajos de GrayCo en bids.grayco-cs.com.', bidsAccept: 'Aceptar invitación', bidsPw: 'Escoja una contraseña para el sitio de licitaciones (8 caracteres o más)', bidsWaiting: 'Esperando la aprobación de GrayCo. Recibirá un correo cuando pueda entrar.', bidsApproved: 'Aprobado — entre con su correo y su contraseña.', bidsOpen: 'Abrir bids.grayco-cs.com', bidsOff: 'El acceso al sitio de licitaciones está apagado. Llame a la oficina.', bidsNoEmail: 'GrayCo necesita su correo en archivo primero. Llame a la oficina.',
    signout: 'Salir', saved: 'Enviado a GrayCo', failed: 'No se pudo enviar. Intente otra vez.', noSig: 'Sin señal: no se envió. Revise su señal e intente otra vez.', sending: 'Enviando…', tooBig: 'El archivo es muy grande (4 MB como máximo).', pickFile: 'Escoja un archivo primero.',
    dlicense: 'GrayCo Construction Services · TN #85034 BCB · AR #0486990627 · MS #27769', jobsTo: 'Trabajos para licitar', loadFail: 'No se pudo cargar. Revise su señal e intente otra vez.', retry: 'Intentar otra vez',
    awarded: 'Adjudicado', inprogress: 'En progreso', complete: 'Terminado', bidding: 'Licitando'
  }
};
/* patch SUBPORTAL3 */
Object.assign(L.en, { invAttach: '📎 Attach your invoice PDF', invAttachHow: 'Attach your own invoice (PDF, or a photo of it — up to 15 MB) and enter the amount. GrayCo gets the file with the invoice.', tooBig15: 'That file is too big (15 MB at most).' });
Object.assign(L.es, { invAttach: '📎 Adjuntar su factura en PDF', invAttachHow: 'Adjunte su propia factura (PDF, o una foto — hasta 15 MB) y escriba el monto. GrayCo recibe el archivo con la factura.', tooBig15: 'El archivo es muy grande (15 MB como máximo).' });
Object.assign(L.en, { phCount: '{n} photos of this job', noDate: 'No date', jobDocs: 'Plans & documents', noDocs: 'No plans or documents shared with you yet. Tap 📄 Request plans — the estimator adds them here.' });
Object.assign(L.es, { phCount: '{n} fotos de este trabajo', noDate: 'Sin fecha', jobDocs: 'Planos y documentos', noDocs: 'Todavía no hay planos ni documentos para usted. Toque 📄 Pedir planos — el estimador los pone aquí.' });
/* patch X10 */
Object.assign(L.en, { avail: 'My schedule & days off', availBtn: 'Open my calendar', availNote: 'Tap a day to mark it busy (you can’t work that day); tap again to clear it. Your PM sees it when scheduling.',
  busy: 'Busy', free: 'Open', scheduled: 'Scheduled', availSaved: 'Saved — your PM will see it', availLoad: 'Loading your calendar…', codes: 'Access codes', codesBtn: 'Show access codes',
  codesNote: 'Lockbox / gate / door codes show here only on the days you are scheduled on this job. Every look is logged. Never share them.', codesNone: 'No codes for this job.',
  codesNotToday: 'Codes show only on the days you are scheduled on this job.' });
Object.assign(L.es, { avail: 'Mi calendario y días libres', availBtn: 'Abrir mi calendario', availNote: 'Toque un día para marcarlo ocupado (no puede trabajar ese día); tóquelo otra vez para quitarlo. Su PM lo ve al programar.',
  busy: 'Ocupado', free: 'Libre', scheduled: 'Programado', availSaved: 'Guardado — su PM lo verá', availLoad: 'Cargando su calendario…', codes: 'Códigos de acceso', codesBtn: 'Mostrar códigos de acceso',
  codesNote: 'Los códigos de caja de llaves / portón / puerta aparecen aquí solo los días que usted está programado en este trabajo. Cada consulta queda registrada. Nunca los comparta.', codesNone: 'No hay códigos para este trabajo.',
  codesNotToday: 'Los códigos aparecen solo los días que usted está programado en este trabajo.' });
var X10_ES = { l: { ontime: 'A tiempo', punch: 'Lista de pendientes', callbacks: 'Llamadas de garantía', papers: 'Papeles', rating: 'Calificación del PM' },
  tips: { 'Upload a current insurance certificate (COI).': 'Suba un certificado de seguro (COI) vigente.', 'Send GrayCo your W-9.': 'Envíe su W-9 a GrayCo.', 'Great work — keep it up.': 'Excelente trabajo — siga así.',
    'Finish scheduled tasks by their end date — tell your PM early when something slips.': 'Termine las tareas programadas para su fecha final — avise a su PM a tiempo si algo se atrasa.' } };
function x10Es(txt){ if (LANG !== 'es') return txt; return String(txt || '').replace(/ of /g, ' de ').replace('scheduled tasks finished on time', 'tareas programadas terminadas a tiempo').replace('punch items closed within a week', 'pendientes cerrados en una semana').replace('open over a week', 'abiertos más de una semana')
  .replace('No callbacks', 'Sin llamadas de garantía').replace(/warranty callbacks?/, 'llamada(s) de garantía').replace(/ on (\d+) jobs?/, ' en $1 trabajo(s)').replace('COI current', 'COI vigente').replace('COI missing or expired', 'COI faltante o vencido').replace('W-9 on file', 'W-9 en archivo').replace('W-9 missing', 'W-9 faltante').replace(/^Average /, 'Promedio ').replace(/ from (\d+) jobs?/, ' de $1 trabajo(s)'); }
function availSheet(){
  var body = h('div', null, [h('div', { class: 'muted', text: t('availLoad') })]), sh = sheet(t('avail'), [body]), D = null;
  function paint(){
    body.innerHTML = '';
    body.appendChild(h('div', { class: 'muted', text: t('availNote') }));
    var busyMap = {}; (D.busy || []).forEach(function(b){ busyMap[b.date] = b; });
    var sched = {}; (D.sched || []).forEach(function(x){ (sched[x.date] = sched[x.date] || []).push(x); });
    var start = new Date(D.today + 'T12:00:00'), grid = h('div', { class: 'gc-avail', style: 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:10px' });
    var lead = start.getDay(); for (var i = 0; i < lead; i++) grid.appendChild(h('div'));
    for (var k = 0; k < 56; k++) {
      var d = new Date(start.getTime() + k * 864e5), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      (function(ymd, isB, sc, day){
        grid.appendChild(h('button', { type: 'button', 'data-day': ymd, 'aria-pressed': isB ? 'true' : 'false', 'aria-label': dt(ymd) + ' — ' + (isB ? t('busy') : sc ? t('scheduled') : t('free')),
          style: 'min-height:54px;border-radius:8px;border:1px solid ' + (isB ? '#b91c1c' : sc ? '#1d4ed8' : '#d6d0c0') + ';background:' + (isB ? '#fee2e2' : sc ? '#dbeafe' : '#fff') + ';font:600 13px Arial;cursor:pointer;padding:2px',
          on: { click: function(){ api('p-avail-set', { days: [ymd], busy: !isB }).then(function(r){ D = r; paint(); toast(t('availSaved')); }, function(e){ toast(e.message, true); }); } } },
          [h('div', { text: String(day) }), h('div', { style: 'font-size:10px', text: isB ? t('busy') : sc ? '🔨' : '' })]));
      })(ymd, !!busyMap[ymd], sched[ymd], d.getDate());
    }
    body.appendChild(grid);
    var list = (D.sched || []).slice(0, 30);
    if (list.length) body.appendChild(card(t('scheduled'), list.map(function(x){ return lateRow(x, h('div', { class: 'line' }, [h('span', { text: dts(x.date) + (x.time ? ' · ' + x.time : '') }), h('span', { text: x.job + (x.title ? ' — ' + x.title : '') })])); })));
  }
  api('p-avail').then(function(r){ D = r; paint(); }, function(e){ body.innerHTML = ''; body.appendChild(h('div', { class: 'muted', text: e.message || t('loadFail') })); });
  return sh;
}
function codesCard(pid){
  var box = h('div', { class: 'gc-codes' });
  box.appendChild(h('div', { class: 'muted', text: t('codesNote') }));
  var b = h('button', { type: 'button', class: 'btn', text: '🔐 ' + t('codesBtn'), on: { click: function(){ busy(b, true); api('p-codes', { projectId: pid }).then(function(r){ b.remove();
    if (!r.codes || !r.codes.length) { box.appendChild(h('div', { class: 'empty', text: r.why === 'not-today' ? t('codesNotToday') : t('codesNone') })); return; }
    r.codes.forEach(function(c){ box.appendChild(h('div', { class: 'line' }, [h('span', { text: c.label }), h('b', { style: 'font-size:20px;letter-spacing:2px', text: c.code })])); }); }, function(e){ busy(b, false); toast(e.message, true); }); } } });
  box.appendChild(b);
  return card(t('codes'), [box]);
}
/* patch SUBINVJOB words */
var SUBINVJOB_EN = { invOtherJob: '➕ A job I’m not listed on', invOtherHow: 'Not listed on the job yet? Send it anyway — type the job’s street address and attach your invoice. GrayCo matches it to the job and adds you to it.',
  invOtherAddr: 'Job street address', invOtherAddrPh: 'e.g. 1234 Oak St, Bartlett', invOtherName: 'Job or customer name (if you know it)', invOtherNamePh: 'optional',
  invOtherNeedAddr: 'Type the job’s street address.', invOtherSent: 'Sent ✓ GrayCo will match it to the job and add you to it.' };
var SUBINVJOB_ES = { invOtherJob: '➕ Un trabajo donde no aparezco', invOtherHow: '¿Todavía no aparece en el trabajo? Envíela de todos modos: escriba la dirección del trabajo y adjunte su factura. GrayCo la asigna al trabajo y lo agrega a usted.',
  invOtherAddr: 'Dirección del trabajo', invOtherAddrPh: 'ej. 1234 Oak St, Bartlett', invOtherName: 'Nombre del trabajo o del cliente (si lo sabe)', invOtherNamePh: 'opcional',
  invOtherNeedAddr: 'Escriba la dirección del trabajo.', invOtherSent: 'Enviada ✓ GrayCo la asignará al trabajo y lo agregará a usted.' };
Object.assign(L.en, SUBINVJOB_EN); Object.assign(L.es, SUBINVJOB_ES);
var LANG = 'en', session = '', H = null, HOME = null, JOB = null, TAB = 'dash',   /* patch SUBSIMPLE3: a sub lands on 🏠 Home */ JTAB = 'scope', root = null;
function t(k, v){ var s = (L[LANG] && L[LANG][k]) || L.en[k] || k; if (v) Object.keys(v).forEach(function(x){ s = s.replace('{' + x + '}', v[x]); }); return s; }

/* ── tiny DOM helpers ── */
function safeUrl(u){ return /^(https:\/\/|tel:|sms:|mailto:|#|blob:)/i.test(String(u || '')); }
function h(tag, attrs, kids){
  var el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function(k){
    var v = attrs[k]; if (v == null || v === false) return;
    if (k === 'text') el.textContent = v;
    else if (k === 'on') Object.keys(v).forEach(function(e){ el.addEventListener(e, v[e]); });
    else if ((k === 'href' || k === 'src') && !safeUrl(v)) return;
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  (kids || []).forEach(function(c){ if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function usd(n){ n = Number(n) || 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function dt(s){ if (!s) return ''; var d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString(LANG === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function dts(s){ if (!s) return ''; var d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString(LANG === 'es' ? 'es-US' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
function tm(s){ var d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(LANG === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function telOf(p){ return 'tel:' + String(p || '').replace(/[^0-9+]/g, ''); }
function smsOf(p){ return 'sms:' + String(p || '').replace(/[^0-9+]/g, ''); }
function card(title, kids, cls){ return h('section', { class: 'card' + (cls ? ' ' + cls : '') }, [title ? h('h2', { text: title }) : null].concat(kids || [])); }
function pill(text, cls){ return h('span', { class: 'pill ' + (cls || 'now'), text: text }); }
function toast(msg, bad){ var x = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status', text: msg }); document.body.appendChild(x); setTimeout(function(){ if (x.parentNode) x.parentNode.removeChild(x); }, 3800); }
function statusWord(s){ var k = String(s || '').toLowerCase(); if (/progress/.test(k)) return t('inprogress'); if (/complete/.test(k)) return t('complete'); if (/bid/.test(k)) return t('bidding'); return t('awarded'); }
/* patch SUBTXT: "Can't make it / running late" under each of my coming days — it goes straight to my PM (and the office) */
Object.assign(L.en, { late: '⚠️ Can’t make it / running late', lateCant: 'Can’t make it', lateLate: 'Running late', lateOther: 'Something else', lateText: 'What is going on? Your PM gets this right away.', lateSend: 'Send to my PM', lateSent: 'Sent — your PM has it', lateNeed: 'Pick one or type a note.' });
Object.assign(L.es, { late: '⚠️ No puedo ir / voy tarde', lateCant: 'No puedo ir', lateLate: 'Voy tarde', lateOther: 'Otra cosa', lateText: '¿Qué pasa? Su PM lo recibe enseguida.', lateSend: 'Enviar a mi PM', lateSent: 'Enviado — su PM ya lo tiene', lateNeed: 'Elija una opción o escriba una nota.' });
/* patch SUBPHOTOS (owner 10/30): today's jobs on Home (address, Maps, customer, PO + Copy PO), "📍 I'm here", "📷 Add photos",
   "✅ Done for today" (all optional) — and the one rule: enough photos on the job before an invoice */
/* SUBAFTER (owner 11/10): After photos of the finished work before an invoice; send every photo; a video before an insurance job starts */
Object.assign(L.en, { phDuring: '🛠 During the job', phAfter: '📸 Finished work (After)', addAfter: '📸 Add finished-work photos (After)',
  tipDuring: 'Send all your photos as you work — they go straight into the job’s photos for GrayCo.',
  tipAfter: 'For your final invoice: take clear photos of the finished work, and send any photos from the job you haven’t sent yet. Good, well-lit photos help us show off your work.',
  afterRule: 'Finished-work (After) photos for your invoice: {have} of {need}',
  insTip: 'Tip for insurance jobs: before you start, take a short video of the work area — any damage or problems you see that are not part of your scope. It protects you and GrayCo if questions come up later about what was already there.' });
Object.assign(L.es, { phDuring: '🛠 Durante el trabajo', phAfter: '📸 Trabajo terminado (Después)', addAfter: '📸 Agregar fotos del trabajo terminado',
  tipDuring: 'Envíe todas sus fotos mientras trabaja — van directo a las fotos del trabajo para GrayCo.',
  tipAfter: 'Para su factura final: tome fotos claras del trabajo terminado y envíe las fotos del trabajo que aún no haya enviado. Las fotos buenas y con luz nos ayudan a mostrar su trabajo.',
  afterRule: 'Fotos del trabajo terminado (Después) para su factura: {have} de {need}',
  insTip: 'Consejo para trabajos de seguro: antes de empezar, grabe un video corto del área — cualquier daño o problema que vea que no sea parte de su trabajo. Le protege a usted y a GrayCo si luego hay preguntas sobre lo que ya estaba ahí.' });
Object.assign(L.en, { careT: '🤝 How we treat this customer', careX: 'This is an emergency loss (fire, water or board-up). The owner is going through a hard time. Be calm, kind and respectful: introduce yourself, say you\'re with GrayCo, and keep the site clean and quiet. Handle their belongings like they\'re irreplaceable and ask before moving or tossing anything. Don\'t discuss the cause, insurance, money or blame — send any questions to the GrayCo PM. Protect the home first (tarp, board-up, water stopped, doors secured). Your attitude on site is part of the job.' });
Object.assign(L.es, { careT: '🤝 Cómo tratamos a este cliente', careX: 'Esta es una pérdida de emergencia (incendio, agua o tapiado). El dueño está pasando por un momento difícil. Sea calmado, amable y respetuoso: preséntese, diga que viene de parte de GrayCo y mantenga el sitio limpio y tranquilo. Trate sus pertenencias como irremplazables y pregunte antes de mover o tirar algo. No hable de la causa, el seguro, el dinero ni de culpas — envíe cualquier pregunta al PM de GrayCo. Proteja la casa primero (lona, tapiado, agua detenida, puertas aseguradas). Su actitud en el sitio es parte del trabajo.' });   /* CARE (owner 11/11): compassion on emergency losses */
Object.assign(L.en, { today: 'Today', noToday: 'Nothing on the schedule today.', here: '📍 I’m here', doneDay: '✅ Done for today', hereSent: 'Checked in — thank you', doneSent: 'Marked done for today — thank you',
  copyPo: 'Copy PO', copied: 'PO copied', todayHint: 'Add today’s photos of your work.', photoRule: 'Photos for your invoice: {have} of {need}', photoRuleOk: 'Enough photos for your invoice ({have}).',
  takePhoto: '📷 Take a photo', choosePhotos: '🖼 Choose photos', custPhone: 'Customer' });
Object.assign(L.es, { today: 'Hoy', noToday: 'Nada en el calendario hoy.', here: '📍 Ya llegué', doneDay: '✅ Terminé por hoy', hereSent: 'Registrado — gracias', doneSent: 'Marcado terminado por hoy — gracias',
  copyPo: 'Copiar PO', copied: 'PO copiado', todayHint: 'Agregue las fotos de hoy de su trabajo.', photoRule: 'Fotos para su factura: {have} de {need}', photoRuleOk: 'Fotos suficientes para su factura ({have}).',
  takePhoto: '📷 Tomar foto', choosePhotos: '🖼 Elegir fotos', custPhone: 'Cliente' });
function copyPo(po){
  var ok = function(){ toast(t('copied') + ': ' + po); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(po).then(ok, function(){ fallback(); }); } catch (e) {}
  fallback();
  function fallback(){ var ta = h('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = po; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) {} ta.remove(); }
}
function poRow(po){ return po ? h('span', { class: 'po-row' }, [h('b', { class: 'po', 'data-po': po, text: t('po') + ' ' + po }), ' ', h('button', { type: 'button', class: 'btn sm', 'data-copy-po': po, text: '📋 ' + t('copyPo'), on: { click: function(){ copyPo(po); } } })]) : null; }
function checkin(pid, op, btn){ busy(btn, true); api('p-checkin', { projectId: pid, op: op }).then(function(){ busy(btn, false); btn.textContent = '✓ ' + t(op === 'done' ? 'doneSent' : 'hereSent'); btn.disabled = true; }, function(e){ busy(btn, false); toast(e.message, true); }); }
function dayButtons(pid){
  var p = dayPair(pid);
  return h('div', { class: 'btns3 daybtns' }, [p[0], h('button', { type: 'button', class: 'btn gold', 'data-addph': pid, text: t('addPhotos'), on: { click: function(){ addPhotos(pid); } } }), p[1]]);
}
function todayCard(x, needs){
  var c = x.customer || {};
  return h('div', { class: 'post today-job', 'data-today': x.id }, [
    h('div', { class: 'row' }, [h('b', { text: x.name }), x.time ? h('span', { class: 'muted', text: x.time }) : null]),
    x.address ? h('div', null, [h('span', { text: x.address }), ' ', x.maps ? h('a', { href: x.maps, target: '_blank', rel: 'noopener', class: 'lnk', text: '📍 ' + t('maps') }) : null]) : null,
    c.name || c.phone ? h('div', null, [h('span', { class: 'muted', text: t('custPhone') + ': ' }), h('span', { text: c.name || '' }), c.phone ? ' · ' : '', c.phone ? h('a', { href: telOf(c.phone), 'data-cust-tel': x.id, text: '📞 ' + c.phone }) : null]) : null,
    poRow(x.po),
    h('div', { class: 'muted', text: t('todayHint') }),
    dayButtons(x.id),
    needs && needs.length ? h('div', { class: 'ss-needs', 'data-today-needs': x.id }, needs) : null,   /* patch SUBHOME2: this job's punch items / new messages, one short line each */
    h('button', { type: 'button', class: 'lnk', 'data-today-open': x.id, text: t('open') + ' ›', on: { click: function(){ openJob(x.id, 'scope'); } } })]);
}
function todayYmd(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function lateRow(x, line){
  if (!x || !x.pid || !x.date || x.date < todayYmd()) return line;
  var kind = '', wrap = h('div', { class: 'late-wrap' }), form = null;
  var btn = h('button', { type: 'button', class: 'btn late-btn', 'data-late': x.pid + '|' + x.date, text: t('late'), on: { click: function(){
    if (form) { form.remove(); form = null; return; }
    var ta = h('textarea', { rows: '3', 'aria-label': t('lateText'), placeholder: t('lateText'), class: 'late-ta' });
    var pick = function(k, el){ kind = k; Array.prototype.forEach.call(form.querySelectorAll('.late-k'), function(b){ b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); }); };
    var kb = function(k, label){ var b = h('button', { type: 'button', class: 'btn late-k', 'aria-pressed': 'false', text: label, on: { click: function(){ pick(k, b); } } }); return b; };
    var send = h('button', { type: 'button', class: 'btn gold', text: t('lateSend'), on: { click: function(){
      var txt = ta.value.trim(); if (!kind && !txt) { toast(t('lateNeed'), true); return; }
      send.disabled = true;
      api('p-late', { projectId: x.pid, day: x.date, time: x.time || '', title: x.title || '', kind: kind || 'other', text: txt }).then(function(){ toast(t('lateSent')); if (form) { form.remove(); form = null; } btn.textContent = '✓ ' + t('lateSent'); })
        .catch(function(e){ send.disabled = false; toast(e.message || 'Error', true); });
    } } });
    form = h('div', { class: 'late-form' }, [h('div', { class: 'late-ks' }, [kb('cant', t('lateCant')), kb('late', t('lateLate')), kb('other', t('lateOther'))]), ta, send]);
    wrap.appendChild(form);
  } } });
  wrap.insertBefore(line, null); wrap.appendChild(btn);
  return wrap;
}

/* ── patch SCHEDSYNC (owner 12/03): "📅 Your schedule on <job>" — one timeline: my days (assigned to me) + the job's key dates
   (job milestones: start, inspections, deliveries, completion), the job's color chip, 📌 Strict / 〰 Relaxed banner. On each of
   my days: ✓ Confirm · 📅 Propose new date(s) · 🚫 Can't be there (a reason, a new date optional). A proposal never changes the
   schedule by itself — it goes to my PM to approve; the answer shows here and in my messages. No pop-ups. ── */
Object.assign(L.en, { ssT: '📅 Your schedule on {job}', ssStrict: '📌 Strict dates — hold these days', ssRelaxed: '〰 Relaxed dates — target dates, we\'ll confirm', ssKey: 'Job milestone', ssTent: 'Tentative',
  ssConfirm: '✓ Confirm', ssPropose: '📅 Propose new date(s)', ssCant: '🚫 Can\'t be there', ssNew: 'New first day', ssNewEnd: 'New last day (optional)', ssNewOpt: 'A new day that works (optional)', ssWhy: 'Reason (your PM sees it)',
  ssSend: 'Send to my PM', ssSent: 'Sent — your PM will approve or answer here', ssConfd: '✅ You confirmed this day', ssPend: '⏳ Waiting for your PM: ', ssAppr: '✅ PM approved — now ', ssDecl: '✖ PM kept the day: ', ssPickDate: 'Pick the new day.', ssNeedWhy: 'Type the reason.' });
Object.assign(L.es, { ssT: '📅 Su calendario en {job}', ssStrict: '📌 Fechas firmes — mantenga estos días', ssRelaxed: '〰 Fechas flexibles — fechas objetivo, las confirmamos', ssKey: 'Hito del trabajo', ssTent: 'Tentativo',
  ssConfirm: '✓ Confirmar', ssPropose: '📅 Proponer otra(s) fecha(s)', ssCant: '🚫 No puedo ir', ssNew: 'Nuevo primer día', ssNewEnd: 'Nuevo último día (opcional)', ssNewOpt: 'Un día que le sirva (opcional)', ssWhy: 'Razón (su PM la ve)',
  ssSend: 'Enviar a mi PM', ssSent: 'Enviado — su PM lo aprueba o contesta aquí', ssConfd: '✅ Usted confirmó este día', ssPend: '⏳ Esperando a su PM: ', ssAppr: '✅ El PM aprobó — ahora ', ssDecl: '✖ El PM dejó el día: ', ssPickDate: 'Escoja el nuevo día.', ssNeedWhy: 'Escriba la razón.' });
function ssRange(a, b){ return dts(a) + (b && b !== a ? ' – ' + dts(b) : ''); }
function ssCard(){
  var V = JOB && JOB.ssched; if (!V || !V.rows) return null;
  if (!V.rows.length) return null;   /* nothing visible → no section */
  var kids = [h('div', { class: 'row' }, [h('h2', { text: t('ssT', { job: V.job }) }), h('span', { class: 'pill', 'data-ss-chip': '1', style: 'background:' + V.color + ';color:#fff', text: V.job })]),
    h('div', { class: 'how', 'data-ss-mode': V.mode, style: V.mode === 'strict' ? 'background:#fef2f2;border-left:3px solid #b91c1c;padding:6px 10px;border-radius:6px;color:#7f1d1d' : 'background:#f0fdf4;border-left:3px solid #15803d;padding:6px 10px;border-radius:6px;color:#14532d', text: V.mode === 'strict' ? t('ssStrict') : t('ssRelaxed') })];
  V.rows.forEach(function(x){
    var line = h('div', { class: 'line', style: 'border-left:4px solid ' + V.color + ';padding-left:8px' }, [h('span', { text: ssRange(x.date, x.end) }), h('span', { style: 'color:' + V.color + ';font-weight:600', text: [x.time, x.title].filter(Boolean).join(' · ') }),
      x.key ? pill(t('ssKey'), 'now') : null, x.tent ? pill(t('ssTent'), 'now') : null]);
    var box = h('div', { class: 'post', 'data-ss-row': x.id, 'data-ss-mine': x.mine ? '1' : '0' }, [x.mine ? lateRow({ pid: JOB.job.id, date: x.date, time: x.time, title: x.title }, line) : line]);
    if (x.mine) {
      var q = x.req;
      if (q && q.status === 'pending') box.appendChild(h('div', { class: 'muted', 'data-ss-state': 'pending', text: t('ssPend') + (q.to ? ssRange(q.to.date, q.to.end) : t('ssCant')) }));
      else if (q && q.status === 'approved') box.appendChild(h('div', { class: 'muted', 'data-ss-state': 'approved', text: t('ssAppr') + ssRange(x.date, x.end) }));
      else if (q && q.status === 'declined') box.appendChild(h('div', { class: 'muted', 'data-ss-state': 'declined', text: t('ssDecl') + (q.note || '') }));
      if (x.confirmed && !(q && q.status === 'pending')) box.appendChild(h('div', { class: 'muted', 'data-ss-state': 'confirmed', text: t('ssConfd') }));
      if (x.canAct && !(q && q.status === 'pending')) box.appendChild(h('div', { class: 'btns' }, [
        x.confirmed ? null : h('button', { type: 'button', class: 'btn', 'data-ss-act': 'confirm', text: t('ssConfirm'), on: { click: function(ev){ ssSend(x, 'confirm', {}, ev.currentTarget); } } }),
        h('button', { type: 'button', class: 'btn', 'data-ss-act': 'propose', text: t('ssPropose'), on: { click: function(){ ssForm(box, x, 'propose'); } } }),
        h('button', { type: 'button', class: 'btn', 'data-ss-act': 'cant', text: t('ssCant'), on: { click: function(){ ssForm(box, x, 'cant'); } } })]));
    }
    kids.push(box);
  });
  return h('section', { class: 'card', id: 'ssched', 'data-pid': JOB.job.id, 'data-color': V.color }, kids);
}
function ssForm(box, x, kind){
  var old = box.querySelector('.ss-form'); if (old) { old.remove(); if (old.getAttribute('data-kind') === kind) return; }
  var today = (JOB.ssched && JOB.ssched.today) || todayYmd();
  var d1 = h('input', { type: 'date', class: 'inp', 'data-ss-f': 'date', min: today }), d2 = h('input', { type: 'date', class: 'inp', 'data-ss-f': 'end', min: today });
  var why = h('textarea', { class: 'inp', rows: '2', maxlength: '500', 'data-ss-f': 'reason', 'aria-label': t('ssWhy'), placeholder: t('ssWhy') });
  var err = h('div', { class: 'err', role: 'alert' });
  var go = h('button', { type: 'button', class: 'btn gold', 'data-ss-act': 'send', text: t('ssSend') });
  d1.addEventListener('change', function(){ d2.min = d1.value || today; if (d2.value && d2.value < d1.value) d2.value = ''; });
  go.addEventListener('click', function(){
    err.textContent = '';
    if (kind === 'propose' && !d1.value) { err.textContent = t('ssPickDate'); return; }
    if (why.value.trim().length < 3) { err.textContent = t('ssNeedWhy'); return; }
    ssSend(x, kind, { date: d1.value, end: d2.value, reason: why.value.trim() }, go, err);
  });
  var f = h('div', { class: 'late-form ss-form', 'data-kind': kind }, kind === 'propose' ? [field(t('ssNew'), d1), field(t('ssNewEnd'), d2), field(t('ssWhy'), why), err, go] : [field(t('ssWhy'), why), field(t('ssNewOpt'), d1), err, go]);
  box.appendChild(f);
}
function ssSend(x, kind, o, btn, err){
  busy(btn, true);
  api('p-sched-req', { projectId: JOB.job.id, rowId: x.id, kind: kind, date: o.date || '', end: o.end || '', reason: o.reason || '', lang: LANG }).then(function(r){
    if (r.view) JOB.ssched = r.view; toast(kind === 'confirm' ? t('ssConfd') : t('ssSent')); drawJob();
    var c = document.getElementById('ssched'); if (c && c.scrollIntoView) try { c.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }, function(e){ busy(btn, false); if (err) err.textContent = e.message; else toast(e.message, true); });
}

/* ── the server ── */
/* patch SUBSESS (owner 11/12: "keep subs signed in on portal"): "not active" signs the sub out only when it is real — this
   browser's copy is read again (another tab may have signed in anew), the session is checked (whoami) and the call is tried
   once more. No signal / a 5xx / a 429 never signs anyone out. */
var ENDED = false;
function notActiveRes(r, j){ return r.status === 404 && /not active/i.test((j && j.error) || ''); }
function stillIn(){
  var disk = ''; try { disk = localStorage.getItem('gc_portal_s') || ''; } catch (e) {}
  if (disk && disk !== session) { session = disk; return Promise.resolve(true); }
  return fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-portal-session': session }, cache: 'no-store', credentials: 'omit', body: JSON.stringify({ action: 'whoami' }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return j && j.ok ? true : notActiveRes(r, j) ? false : null; }); }, function(){ return null; });
}
function api(action, body, again){
  return sfetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-portal-session': session }, cache: 'no-store', credentials: 'omit', body: JSON.stringify(Object.assign({ action: action }, body || {})) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
      if (notActiveRes(r, j)) {
        if (again) { ENDED = true; H.ended(); throw new Error(j.error); }
        return stillIn().then(function(yes){
          if (yes === true) return api(action, body, true);
          if (yes === null) throw new Error(t('failed'));   /* could not check: keep the sign-in */
          ENDED = true; H.ended(); throw new Error(j.error);
        });
      }
      if (!r.ok || !j.ok) { var er = new Error(j.error || t('failed')); er.data = j; throw er; } return j; }); });   /* patch DAVIS: + the server's answer on the error */
}
/* no signal: plain words in the sub's language, never the browser's own "Failed to fetch" */
function sfetch(url, o){ return fetch(url, o).then(function(r){ return r; }, function(){ throw new Error(t('noSig')); }); }
/* a picked file → base64 (photos are made small first: longest side 1600 px, JPEG) */
function readFile(file){
  return new Promise(function(res, rej){
    if (!file) return rej(new Error(t('pickFile')));
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function(){
        var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        var d = c.toDataURL('image/jpeg', 0.72); res({ name: (file.name || 'photo').replace(/\.[a-z0-9]+$/i, '') + '.jpg', data: d.split(',')[1] });
      };
      img.onerror = function(){ URL.revokeObjectURL(url); plain(); };
      img.src = url; return;
    }
    plain();
    function plain(){
      if (file.size > 4.5 * 1024 * 1024) return rej(new Error(t('tooBig')));
      var fr = new FileReader(); fr.onload = function(){ res({ name: file.name || 'file', data: String(fr.result).split(',')[1] }); }; fr.onerror = function(){ rej(new Error(t('failed'))); }; fr.readAsDataURL(file);
    }
  });
}
/* patch SUBPORTAL3: the sub's own invoice PDF (or a photo of it), up to 15 MB: a PDF / a big file goes straight to the CRM's file
   storage with a one-time link from the server (no 4 MB limit); a small photo the usual way (made small first) */
var BIG_MAX = 15 * 1024 * 1024;
function invoiceUpload(file, pid){
  if (!file) return Promise.resolve(null);
  if (file.size > BIG_MAX) return Promise.reject(new Error(t('tooBig15')));
  if (!/pdf/i.test(file.type || '') && !/\.pdf$/i.test(file.name || '') && file.size <= 4 * 1024 * 1024) return upload(file, 'invoice', pid);
  return bigUpload(file, 'invoice', pid).catch(function(e){ if (file.size <= 4.4 * 1024 * 1024 && !/15 MB|PDF or a photo/.test(e.message || '')) return upload(file, 'invoice', pid); throw e; });
}
function bigUpload(file, purpose, pid){
  var type = /\.pdf$/i.test(file.name || '') && !file.type ? 'application/pdf' : (file.type || '').toLowerCase();
  if (type === 'image/jpg') type = 'image/jpeg';
  return file.arrayBuffer().then(function(buf){
    return crypto.subtle.digest('SHA-256', buf).then(function(d){
      var hash = Array.prototype.map.call(new Uint8Array(d), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
      return api('p-upload-url', { projectId: pid || undefined, hash: hash, type: type, size: file.size, name: file.name }).then(function(r){
        var put = r.exists ? Promise.resolve() : sfetch(r.url, { method: 'PUT', headers: Object.assign({ 'Content-Type': type, 'x-upsert': 'false' }, r.apikey ? { apikey: r.apikey } : {}), body: buf, credentials: 'omit' })
          .then(function(x){ if (!x.ok && x.status !== 409) throw new Error(t('failed')); });
        return put.then(function(){ return api('p-upload-done', { projectId: pid || undefined, path: r.path, name: file.name, size: file.size, purpose: purpose }); });
      });
    });
  });
}
function upload(file, purpose, pid){ return readFile(file).then(function(f){ return api('p-upload', { projectId: pid || undefined, purpose: purpose, name: f.name, data: f.data }); }); }
function picker(accept, multiple, cb, cap){ var i = h('input', { type: 'file', accept: accept, multiple: multiple ? true : null, capture: cap || null, style: 'display:none' }); i.addEventListener('change', function(){ cb(Array.prototype.slice.call(i.files || [])); i.remove(); }); document.body.appendChild(i); i.click(); }
function busy(btn, on){ if (!btn) return; btn.disabled = !!on; if (on) { btn.__t = btn.textContent; btn.textContent = t('sending'); } else if (btn.__t) btn.textContent = btn.__t; }

/* ── a sheet (full screen on a phone, centered on a computer) with a visible ‹ Back / ✕ ── */
function sheet(title, kids){
  var ov = h('div', { class: 'sheet', role: 'dialog', 'aria-label': title });
  function close(){ if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', key); }
  function key(e){ if (e.key === 'Escape') close(); }
  ov.appendChild(h('div', { class: 'sheet-in' }, [
    h('div', { class: 'sheet-top' }, [h('button', { type: 'button', class: 'back', text: t('back'), on: { click: close } }), h('b', { text: title }), h('button', { type: 'button', class: 'x', 'aria-label': t('close'), text: '✕', on: { click: close } })]),
    h('div', { class: 'sheet-body' }, kids)]));
  document.addEventListener('keydown', key);
  document.body.appendChild(ov);
  return { el: ov, close: close };
}
function field(label, input){ return h('label', { class: 'fld' }, [h('span', { text: label }), input]); }

/* ── HOME ── */
function needRow(n, short){   /* patch SUBHOME2: short = a line under today's job (no job name) */
  var label, go = null, jn = short ? '' : ' — ' + n.job;
  if (n.kind === 'scope') label = t('nScope') + jn;
  else if (n.kind === 'co') label = t('nCo') + jn;
  else if (n.kind === 'punch') label = (short ? '🔨 ' : '') + t('nPunch') + ': ' + n.title + jn;
  else if (n.kind === 'message') label = (short ? '💬 ' : '') + t('nMsg') + ' (' + n.count + ')' + jn;
  else if (n.kind === 'coi-expired') label = t('nCoiExp');
  else if (n.kind === 'coi-expiring') label = t('nCoiSoon', { d: n.days });
  else if (n.kind === 'paper-expiring' || n.kind === 'paper-expired') label = t(n.kind === 'paper-expired' ? 'nPaperRanOut' : 'nPaperSoon', { p: t('pp_' + n.paper), date: dt(n.exp) });   /* patch AUTOIDEAS B */
  else if (n.kind === 'w9') label = t('nW9');
  else if (n.kind === 'paper-missing') label = t('nNeedPaper', { p: t('pp_' + n.paper) });   /* patch SUBPAPERS */
  else if (n.kind === 'paper-rejected') label = (n.paper === 'w9' ? t('w9') : t('coi')) + ' — ' + dnRej(n.reason);   /* patch DENYNOTE: dnRej */   /* patch SUBDOCDENY */
  if (n.pid) go = function(){ openJob(n.pid, n.kind === 'scope' ? 'scope' : n.kind === 'co' ? 'cos' : n.kind === 'punch' ? 'punch' : n.kind === 'message' ? 'messages' : 'overview'); };
  else go = function(){ goTab('papers'); };
  return h('button', { type: 'button', class: 'need' + (short ? ' sm' : ''), 'data-need': n.kind + (n.pid ? '|' + n.pid : ''), on: { click: go } }, [h('span', { class: 'dotg', 'aria-hidden': 'true' }), h('span', { text: label }), h('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })]);
}
function jobRow(j){
  var tags = [];
  if (j.newScope) tags.push(pill(t('newScope')));
  if (j.unread) tags.push(pill(j.unread + ' ' + t(j.unread === 1 ? 'unread' : 'unreads'), 'due'));
  if (!tags.length) tags.push(pill(statusWord(j.status), 'ok'));
  var sub = [j.address, j.start ? t('starts') + ' ' + dt(j.start) : '', j.pct ? j.pct + '% ' + t('done') : ''].filter(Boolean).join(' · ');
  return h('button', { type: 'button', class: 'jobrow', 'data-job': j.id, on: { click: function(){ openJob(j.id, 'overview'); } } }, [h('span', { class: 'grow' }, [h('b', { text: j.name }), h('span', { class: 'muted', text: sub })]), h('span', { class: 'tags' }, tags)]);
}
/* patch AUTOIDEAS B (owner 12/4): the paper-expiry notice on Home (30 / 15 days before; no e-mail) */
Object.assign(L.en, { nPaperSoon: 'Your {p} expires on {date} — upload the new one', nPaperRanOut: 'Your {p} ran out on {date} — upload the new one', pp_coi: 'COI (insurance certificate)', pp_wc: 'workers’ comp certificate', pp_license: 'contractor license', pp_w9: 'W-9' });
/* patch SUBPAPERS (owner 12/10): no COI / workers' comp on file while on an active job → "GrayCo needs your …" (Papers) */
Object.assign(L.en, { nNeedPaper: 'GrayCo needs your {p}' });
Object.assign(L.es, { nNeedPaper: 'GrayCo necesita su {p}' });
Object.assign(L.es, { nPaperSoon: 'Su {p} vence el {date} — suba el nuevo', nPaperRanOut: 'Su {p} venció el {date} — suba el nuevo', pp_coi: 'COI (certificado de seguro)', pp_wc: 'certificado de compensación al trabajador', pp_license: 'licencia de contratista', pp_w9: 'W-9' });
/* patch SUBBIDS (owner 11/11): 📋 Jobs to bid — GrayCo's open bid jobs and the sub's own bid, right here (p-bidjobs / p-bid-save).
   Not joined yet → "Join GrayCo bids" (p-bids: a password, then GrayCo approves the company). Papers first: W-9, GL, WC. */
Object.assign(L.en, { jobsToBid: '📋 Jobs to bid', bidsJoin: 'Join GrayCo bids', bidsJoinWhy: 'See GrayCo’s open jobs to bid and send your bids right here in your portal. Join once — GrayCo approves your company, then the jobs show up here.',
  bidsPwShort: 'Choose a password with at least 8 characters.', bidsLoading: 'Loading jobs to bid…', bidsNoneOpen: 'No jobs to bid right now — GrayCo invites you when one fits your trade.',
  daysLeft: '{n} days left', dayLeft: '1 day left', dueToday: 'Due today', pastDue: 'Past due', bidInvited: '📨 Invited', bidOpen: 'Open to bid', bidPending: '✓ Bid sent', bidAccepted: '🏆 Awarded', qaTitle: 'Questions about this job', qaYou: 'You asked', qaOther: 'A bidder asked', qaShared: 'answer to all bidders', qaWaiting: 'Waiting for GrayCo’s answer.', qaNone: 'No questions yet. Ask GrayCo anything about the job before you bid.', qaPh: 'e.g. Is the 2nd floor in this bid? Who supplies the paint?', qaAsk: 'Ask a question', qaNeed: 'Type your question.', qaSent: 'Question sent — GrayCo answers here.', qaLbl: 'Your question', bidAwardPm: 'Your GrayCo project manager', bidAwardNext: 'Next: GrayCo will send your sub agreement / scope to sign here in your GrayCo Portal.', bidAwardConfirm: 'Please confirm these before we finalize', bidRejected: 'Not selected', bidClosed: 'Closed',
  bidOpenBtn: 'Open & bid ›', bidSeeBtn: 'See my bid ›', plansLbl: 'Plans', planFiles: 'Plan files', scopeLbl: 'Scope of work', specsLbl: 'Specifications', notesLbl: 'Notes', tradesLbl: 'Trades', yourTradeScope: 'Scope for your trade',
  yourBid: 'Your bid', bidAmount: 'Bid amount ($)', bidNotes: 'Notes for GrayCo (what is included / not included, timing)', bidSubmit: 'Submit bid', bidUpdate: 'Update bid', bidSent: 'Bid sent to GrayCo', bidUpdated: 'Bid updated',
  bidDecided: 'GrayCo has decided on this bid — it can no longer be changed.', bidThanks: 'Thank you for bidding. GrayCo went with another bid for this trade this time. We hope you will bid on the next one.', bidTrade: 'Trade you are bidding', bidIncl: 'What is included', bidExcl: 'Not included', bidFiles: 'Your bid files (PDF or photos)', bidPo: 'Your PO for this job', bidPoHow: 'Use it at the supply house and on every receipt and invoice.', bidClosedNote: 'Bids are closed on this job.', bidSentOn: 'Sent {d}', bidUpdOn: 'updated {d}', amountNeed: 'Enter your bid amount.',
  papersOk: 'Papers on file: W-9, GL, WC', papersNeed: 'You can still bid — GrayCo needs these papers on file before it can approve your bid:', papersMissing: 'missing', papersExpired: 'expired', papersHow: 'Upload them in My Documents on the bid site, or send them to GrayCo from Papers here.',
  papersOpen: 'Open My Documents', papersBlocked: 'The bid form opens once your papers are on file.', pW9: 'W-9', pGL: 'General liability (GL)', pWC: 'Workers’ comp (WC)', bidsSite: 'Open bids.grayco-cs.com' });
Object.assign(L.es, { jobsToBid: '📋 Trabajos para licitar', bidsJoin: 'Unirse a licitaciones GrayCo', bidsJoinWhy: 'Vea los trabajos abiertos de GrayCo y envíe sus ofertas aquí mismo en su portal. Únase una vez — GrayCo aprueba su compañía y los trabajos aparecen aquí.',
  bidsPwShort: 'Escoja una contraseña de al menos 8 caracteres.', bidsLoading: 'Cargando trabajos para licitar…', bidsNoneOpen: 'No hay trabajos para licitar ahora — GrayCo le invita cuando uno sea de su oficio.',
  daysLeft: 'Quedan {n} días', dayLeft: 'Queda 1 día', dueToday: 'Vence hoy', pastDue: 'Ya venció', bidInvited: '📨 Invitado', bidOpen: 'Abierto para licitar', bidPending: '✓ Oferta enviada', bidAccepted: '🏆 Adjudicada', qaTitle: 'Preguntas sobre este trabajo', qaYou: 'Usted preguntó', qaOther: 'Un licitante preguntó', qaShared: 'respuesta para todos', qaWaiting: 'Esperando la respuesta de GrayCo.', qaNone: 'Aún no hay preguntas. Pregunte a GrayCo lo que necesite antes de licitar.', qaPh: 'p. ej. ¿El 2.º piso está en esta oferta? ¿Quién pone la pintura?', qaAsk: 'Hacer una pregunta', qaNeed: 'Escriba su pregunta.', qaSent: 'Pregunta enviada — GrayCo contesta aquí.', qaLbl: 'Su pregunta', bidAwardPm: 'Su gerente de proyecto en GrayCo', bidAwardNext: 'Siguiente: GrayCo le enviará su contrato de subcontratista / el alcance para firmar aquí en su Portal GrayCo.', bidAwardConfirm: 'Por favor confirme esto antes de finalizar', bidRejected: 'No seleccionada', bidClosed: 'Cerrado',
  bidOpenBtn: 'Abrir y licitar ›', bidSeeBtn: 'Ver mi oferta ›', plansLbl: 'Planos', planFiles: 'Archivos de planos', scopeLbl: 'Alcance del trabajo', specsLbl: 'Especificaciones', notesLbl: 'Notas', tradesLbl: 'Oficios', yourTradeScope: 'Alcance para su oficio',
  yourBid: 'Su oferta', bidAmount: 'Monto de la oferta ($)', bidNotes: 'Notas para GrayCo (qué incluye / qué no, tiempos)', bidSubmit: 'Enviar oferta', bidUpdate: 'Actualizar oferta', bidSent: 'Oferta enviada a GrayCo', bidUpdated: 'Oferta actualizada',
  bidDecided: 'GrayCo ya decidió sobre esta oferta — ya no se puede cambiar.', bidThanks: 'Gracias por su oferta. Esta vez GrayCo escogió otra oferta para este oficio. Esperamos que oferte en el próximo.', bidTrade: 'Oficio que oferta', bidIncl: 'Qué incluye', bidExcl: 'Qué no incluye', bidFiles: 'Archivos de su oferta (PDF o fotos)', bidPo: 'Su PO para este trabajo', bidPoHow: 'Úselo en el proveedor y en cada recibo y factura.', bidClosedNote: 'Las ofertas están cerradas en este trabajo.', bidSentOn: 'Enviada {d}', bidUpdOn: 'actualizada {d}', amountNeed: 'Escriba el monto de su oferta.',
  papersOk: 'Papeles en archivo: W-9, GL, WC', papersNeed: 'Puede licitar igual — GrayCo necesita estos papeles en archivo antes de aprobar su oferta:', papersMissing: 'falta', papersExpired: 'vencido', papersHow: 'Súbalos en Mis Documentos del sitio de licitaciones, o envíelos a GrayCo desde Papeles aquí.',
  papersOpen: 'Abrir Mis Documentos', papersBlocked: 'El formulario de oferta se abre cuando sus papeles estén en archivo.', pW9: 'W-9', pGL: 'Responsabilidad general (GL)', pWC: 'Compensación al trabajador (WC)', bidsSite: 'Abrir bids.grayco-cs.com' });
/* patch PLANREQ (owner 11/12): 📩 Request plans / more info on a job — what they need + a note; the job's PM + estimator get an e-mail,
   a CRM message and a To-Do (portal-access p-bid-request → subportal.js). A big button when the job has no plans, a small link otherwise. */
/* patch SUBFLOW: ⬇ All plans (ZIP) · 💬 Messages with GrayCo on a bid job · past due */
Object.assign(L.en, { sfLate: '⏰ Late bid', sfLateOk: 'The bid due date has passed. Because you saved this job or started your bid before then (✋ I’m bidding, a draft, a question or request), you can still send or change your bid — GrayCo sees it marked ⏰ Late bid.', brBidding: "✋ I'm bidding", brNot: '🚫 Not bidding', brYouBid: "✋ You said you're bidding", brYouNot: '🚫 You said not bidding', brAsk: 'Are you bidding this job? We remind you 3 days before it is due and on the due day.', brUndo: 'Change', brOpen: 'Open', brDismiss: 'Dismiss', brSaved: 'Saved', sfAddUpd: 'Updated', sfNowDue: 'Now due:', sfAddenda: 'Addenda', sfAddN: 'Addendum #', sfDueTo: 'Bid due date changed to', sfZip: '⬇ All plans (ZIP)', sfZipBusy: 'Making the ZIP…', sfMsgs: 'Messages with GrayCo', sfYou: 'You', sfPastDue: 'The bid due date has passed — GrayCo is not taking new bids or changes. Call GrayCo if you need more time.' });
Object.assign(L.es, { sfLate: '⏰ Oferta tardía', sfLateOk: 'La fecha límite ya pasó. Como usted guardó este trabajo o empezó su oferta antes (✋ Voy a ofertar, un borrador, una pregunta o solicitud), todavía puede enviar o cambiar su oferta — GrayCo la ve marcada ⏰ Oferta tardía.', brBidding: '✋ Voy a ofertar', brNot: '🚫 No voy a ofertar', brYouBid: '✋ Usted dijo que va a ofertar', brYouNot: '🚫 Usted dijo que no va a ofertar', brAsk: '¿Va a ofertar este trabajo? Le recordamos 3 días antes de la fecha límite y el mismo día.', brUndo: 'Cambiar', brOpen: 'Abrir', brDismiss: 'Descartar', brSaved: 'Guardado', sfAddUpd: 'Actualizada', sfNowDue: 'Ahora vence:', sfAddenda: 'Adendas', sfAddN: 'Adenda #', sfDueTo: 'La fecha límite cambió a', sfZip: '⬇ Todos los planos (ZIP)', sfZipBusy: 'Preparando el ZIP…', sfMsgs: 'Mensajes con GrayCo', sfYou: 'Usted', sfPastDue: 'La fecha límite ya pasó — GrayCo no recibe ofertas ni cambios nuevos. Llame a GrayCo si necesita más tiempo.' });
Object.assign(L.en, { prBtn: '📩 Request plans / more info', prSmall: '📩 Request more info', prNoPlans: 'No plans posted yet. Ask GrayCo for them — the job’s PM / estimator gets your request right away.', prWhat: 'What do you need?',
  prPlans: 'Plans', prSpecs: 'Specs', prSitewalk: 'Site walk / access', prOther: 'Other', prNote: 'Note (optional)', prNotePh: 'e.g. which sheets, your trade, best time for a walk', prFrom: 'From (your profile)',
  prSend: 'Send request', prPickOne: 'Tick what you need.', prOtherNote: 'Write what you need.', prSent: 'Request sent — the job’s PM / estimator will get back to you.', prOpen: 'Request sent {d}',
  prWaiting: 'GrayCo has it — you will hear back here and by e-mail.', prPosted: 'Plans are now posted.', prAnswered: 'GrayCo answered', prSentNote: 'GrayCo sent what you asked for', prAgain: '📩 Ask for something else', prTag: '📩 Requested' });
Object.assign(L.es, { prBtn: '📩 Pedir planos / más información', prSmall: '📩 Pedir más información', prNoPlans: 'Todavía no hay planos. Pídalos a GrayCo — el gerente / estimador del trabajo recibe su pedido al instante.', prWhat: '¿Qué necesita?',
  prPlans: 'Planos', prSpecs: 'Especificaciones', prSitewalk: 'Visita al sitio / acceso', prOther: 'Otro', prNote: 'Nota (opcional)', prNotePh: 'p. ej. qué hojas, su oficio, mejor hora para la visita', prFrom: 'De (su perfil)',
  prSend: 'Enviar pedido', prPickOne: 'Marque lo que necesita.', prOtherNote: 'Escriba lo que necesita.', prSent: 'Pedido enviado — el gerente / estimador del trabajo le responderá.', prOpen: 'Pedido enviado {d}',
  prWaiting: 'GrayCo lo tiene — le responderán aquí y por correo.', prPosted: 'Los planos ya están publicados.', prAnswered: 'GrayCo contestó', prSentNote: 'GrayCo le envió lo que pidió', prAgain: '📩 Pedir otra cosa', prTag: '📩 Pedido' });
var PR_KEYS = ['plans', 'specs', 'sitewalk', 'other'];
/* patch SUBPLANS (owner 12/10: "I just had a sub call me about plans … He should call the estimator, or he can request plans if there are no
   plans."): who to ask about plans / bid / scope (the estimator, else the office line — never an Owner / Admin) and a one-tap 📄 Request plans
   on a job with none (a bid job here; an awarded job under Plans & documents). The request → the estimator's 🔔 + To-Do + the job's messages. */
Object.assign(L.en, { spPlanQ: 'Plans & scope questions', spEst: 'Estimator', spReqBtn: '📄 Request plans', spReqd: 'Requested — the estimator will add plans here', spNoPlans: 'No plans on this job yet.',
  prNoPlans: 'No plans posted yet. Tap 📄 Request plans — the estimator gets it right away.' });
Object.assign(L.es, { spPlanQ: 'Preguntas de planos y alcance', spEst: 'Estimador', spReqBtn: '📄 Pedir planos', spReqd: 'Pedido — el estimador pondrá los planos aquí', spNoPlans: 'Todavía no hay planos en este trabajo.',
  prNoPlans: 'Todavía no hay planos. Toque 📄 Pedir planos — el estimador lo recibe al instante.' });
function planLine(c){   /* "Plans & scope questions: Estimator Name · 📞 phone" (or the GrayCo office) */
  if (!c) return null;
  var who = c.role === 'office' ? t('office') : t('spEst') + ' ' + (c.name || '');
  return h('div', { class: 'muted', 'data-plancontact': c.role === 'office' ? 'office' : 'estimator' }, [t('spPlanQ') + ': ', h('b', { text: who }),
    c.phone ? h('span', null, [' · ', h('a', { href: telOf(c.phone), text: '📞 ' + c.phone })]) : null, c.email ? h('span', null, [' · ', h('a', { href: 'mailto:' + c.email, text: c.email })]) : null]);
}
/* patch PLANREQ-T (owner 11/12: "need to put what trades we are bidding on some places"): "✓ Your trade: Drywall" when the job wants it */
Object.assign(L.en, { yourTrade: 'Your trade', dTitle: 'Bid details', dWalk: 'Site walk / pre-bid', dQs: 'Questions due by', dStart: 'Start / duration', dReq: 'Requirements', dAlt: 'Alternates', dUnit: 'Unit prices requested', dContacts: 'Contacts', dHow: 'How to bid', dOwner: 'Bidding to', dLines: 'Price each line GrayCo asks for', dClosed: 'Bidding is closed — GrayCo is not taking new bids or changes.' });
Object.assign(L.es, { yourTrade: 'Su oficio', dTitle: 'Detalles de la oferta', dWalk: 'Visita / reunión previa', dQs: 'Preguntas hasta el', dStart: 'Inicio / duración', dReq: 'Requisitos', dAlt: 'Alternativas', dUnit: 'Precios unitarios', dContacts: 'Contactos', dHow: 'Cómo ofertar', dOwner: 'Ofertamos a', dLines: 'Ponga precio a cada línea que pide GrayCo', dClosed: 'Las ofertas están cerradas — GrayCo no recibe ofertas ni cambios nuevos.' });
/* patch PLANREQ-E: what GrayCo filled in on 📂 Manage → 📝 Details */
function detailsBox(j){
  var d = j.details || {}, w = d.siteWalk, r = d.requirements || {}, c = d.contacts || {}, rows = [];
  var req = [r.bond && 'Bond', r.prevailingWage && 'Prevailing wage / Davis-Bacon', r.certifiedPayroll && 'Certified payroll', r.coi && ('COI' + ([r.coiGl && 'GL ' + r.coiGl, r.coiWc && 'WC ' + r.coiWc, r.coiAuto && 'Auto ' + r.coiAuto].filter(Boolean).length ? ' (' + [r.coiGl && 'GL ' + r.coiGl, r.coiWc && 'WC ' + r.coiWc, r.coiAuto && 'Auto ' + r.coiAuto].filter(Boolean).join(', ') + ')' : '')), r.licenses && ('Licenses' + (r.licensesText ? ': ' + r.licensesText : '')), r.mbeWbe && ('MBE / WBE' + (r.mbeWbeText ? ': ' + r.mbeWbeText : ''))].filter(Boolean);
  if (d.ownerGc) rows.push(['dOwner', d.ownerGc]);
  if (w) rows.push(['dWalk', dt(w.date) + (w.time ? ' ' + w.time : '') + (w.location ? ' — ' + w.location : '') + (w.mandatory ? ' (!)' : '')]);
  if (d.questionsDue) rows.push(['dQs', dt(d.questionsDue)]);
  if (d.startDate || d.duration) rows.push(['dStart', [d.startDate ? dt(d.startDate) : '', d.duration].filter(Boolean).join(' · ')]);
  if (req.length) rows.push(['dReq', req.join(' · ')]);
  if ((d.alternates || []).length) rows.push(['dAlt', d.alternates.join(' · ')]);
  if ((d.unitPrices || []).length) rows.push(['dUnit', d.unitPrices.join(' · ')]);
  if (c.pmName || c.estName) rows.push(['dContacts', c.pmName && c.estName && String(c.pmName).toLowerCase() === String(c.estName).toLowerCase() ? 'PM & estimator ' + [c.pmName, c.pmPhone || c.estPhone, c.pmEmail || c.estEmail].filter(Boolean).join(' · ')   /* patch PLANREQ-J: once */
    : [c.pmName && ('PM ' + [c.pmName, c.pmPhone, c.pmEmail].filter(Boolean).join(' · ')), c.estName && [c.estName, c.estPhone, c.estEmail].filter(Boolean).join(' · ')].filter(Boolean).join(' | ')]);
  if (!rows.length && !d.instructions) return null;
  return h('div', { class: 'box', 'data-biddetails': j.id }, [h('b', { text: t('dTitle') }), h('dl', { class: 'info' }, [].concat.apply([], rows.map(function(x){ return [h('dt', { text: t(x[0]) }), h('dd', { text: x[1] })]; })))]
    .concat(d.instructions ? [h('b', { text: t('dHow') }), h('p', { class: 'pre', text: d.instructions })] : []));
}
function yourTrades(j){ var mine = ((BIDS && BIDS.me && BIDS.me.trades) || []).map(function(x){ return String(x).toLowerCase().trim(); }).filter(Boolean);
  return String(j.tradesSought || '').split(/\s*[,;\/]\s*/).filter(Boolean).filter(function(t0){ var a = t0.toLowerCase(); return mine.some(function(b){ return a.indexOf(b) > -1 || b.indexOf(a) > -1; }); }); }
function yourTradeTag(j){ var y = yourTrades(j); return y.length ? h('div', { class: 'yourtrade', 'data-yourtrade': j.id, text: '✓ ' + t('yourTrade') + ': ' + y.join(', ') }) : null; }
function prLbl(k){ return t({ plans: 'prPlans', specs: 'prSpecs', sitewalk: 'prSitewalk', other: 'prOther' }[k] || 'prOther'); }
function prIsOpen(q){ return !!q && q.status !== 'closed' && !q.closedAt && !q.notifiedAt; }
function planReqBox(j){
  var q = j.request, open = prIsOpen(q), has = (j.plansLinks || []).length || (j.plans || []).length, me = (BIDS && BIDS.me) || {};
  var kids = [], st = null;
  if (q && open && !has && (q.needs || ['plans']).indexOf('plans') > -1) st = h('div', { 'data-prstatus': 'open', 'data-spreq': 'open' }, [h('b', { text: '✓ ' + t('spReqd') })]);   /* patch SUBPLANS */
  else if (q && open) st = h('div', { 'data-prstatus': 'open' }, [h('b', { text: '✓ ' + t('prOpen', { d: dt(q.at) }) + ': ' + (q.needs || ['plans']).map(prLbl).join(', ') }), h('div', { class: 'muted', text: t('prWaiting') })]);
  else if (q && q.closedHow === 'answered') st = h('div', { 'data-prstatus': 'answered' }, [h('b', { text: '💬 ' + t('prAnswered') + ':' }), h('p', { class: 'pre', text: q.reply || '' })]);
  else if (q && q.closedHow === 'sent') st = h('div', { 'data-prstatus': 'sent', text: '✅ ' + t('prSentNote') + (q.sentNote ? ': ' + q.sentNote : '.') });
  else if (q && has) st = h('div', { 'data-prstatus': 'plans', text: '✅ ' + t('prPosted') });
  if (st) kids.push(st);
  var form = h('div', { class: 'prform', 'data-prform': j.id, style: 'display:none;flex-direction:column;gap:8px' });
  var boxes = PR_KEYS.map(function(k){ var c = h('input', { type: 'checkbox', 'data-prneed': k }); if (k === 'plans' && !has) c.checked = true; return { k: k, c: c, l: h('label', { class: 'prchk' }, [c, h('span', { text: prLbl(k) })]) }; });
  var note = h('textarea', { class: 'inp', rows: '3', maxlength: '1000', placeholder: t('prNotePh'), 'data-prnote': '1' }), err = h('div', { class: 'err', role: 'alert' });
  var go = h('button', { type: 'button', class: 'btn gold', 'data-prsend': j.id, text: t('prSend') });
  form.appendChild(h('b', { text: t('prWhat') })); form.appendChild(h('div', { class: 'prchks' }, boxes.map(function(b){ return b.l; })));
  form.appendChild(field(t('prNote'), note));
  form.appendChild(h('div', { class: 'muted', 'data-prfrom': '1', text: t('prFrom') + ': ' + [me.company, me.name, me.phone, me.email].filter(Boolean).join(' · ') }));
  form.appendChild(err); form.appendChild(go);
  go.addEventListener('click', function(){
    var needs = boxes.filter(function(b){ return b.c.checked; }).map(function(b){ return b.k; });
    err.textContent = '';
    if (!needs.length) { err.textContent = t('prPickOne'); return; }
    if (needs.length === 1 && needs[0] === 'other' && !String(note.value || '').trim()) { err.textContent = t('prOtherNote'); note.focus(); return; }
    busy(go, true);
    api('p-bid-request', { jobId: j.id, needs: needs, note: note.value }).then(function(r){ j.request = r.request || { status: 'open', needs: needs, at: new Date().toISOString() }; toast(t('prSent')); var nb = planReqBox(j); box.parentNode.replaceChild(nb, box); loadBids(true).then(paintBids); },
      function(e){ busy(go, false); err.textContent = e.message; toast(e.message, true); });
  });
  var openBtn = null;
  if (!open && j.canBid) {
    openBtn = h('button', { type: 'button', class: has ? 'linkbtn' : 'btn gold', 'data-propen': has ? 'small' : 'big', text: q ? t('prAgain') : has ? t('prSmall') : t('prBtn') });
    openBtn.addEventListener('click', function(){ form.style.display = 'flex'; openBtn.style.display = 'none'; try { note.focus(); } catch (e) {} });
    if (!has && !q) kids.push(h('div', { class: 'muted', text: t('prNoPlans') }));
    if (!has) {   /* patch SUBPLANS: no plans → ONE tap asks for the plans (📩 more info stays a small link) */
      var one = h('button', { type: 'button', class: 'btn gold', 'data-spreq': 'btn', text: t('spReqBtn') });
      one.addEventListener('click', function(){ busy(one, true);
        api('p-bid-request', { jobId: j.id, needs: ['plans'], note: '' }).then(function(r){ j.request = r.request || { status: 'open', needs: ['plans'], at: new Date().toISOString() }; toast(t('spReqd')); var nb = planReqBox(j); box.parentNode.replaceChild(nb, box); loadBids(true).then(paintBids); },
          function(e){ busy(one, false); toast(e.message, true); }); });
      openBtn.className = 'linkbtn'; openBtn.setAttribute('data-propen', 'small'); openBtn.textContent = t('prSmall');
      kids.push(one);
    }
    kids.push(openBtn, form);
  }
  var pl = planLine(j.plan); if (pl) kids.push(pl);   /* patch SUBPLANS */
  if (!kids.length) return null;
  var box = h('div', { class: has ? 'prsmall' : 'box prbig', 'data-planreq': j.id }, kids);
  return box;
}
var BIDS = null, BIDS_AT = 0, bidBody = null;
function bidCss(){
  if (document.getElementById('gc-subbid-css')) return;
  var st = document.createElement('style'); st.id = 'gc-subbid-css';
  st.textContent = '.bidjob .bidlinks,.bidsheet .bidlinks{display:flex;flex-wrap:wrap;gap:6px}.bidlinks a{display:inline-flex;align-items:center;min-height:36px;font-size:14px;font-weight:600;padding:4px 12px;border:1px solid var(--edge);border-radius:999px;text-decoration:none;background:#fff;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.bidjob .scp{margin:0;font-size:14px;line-height:1.45;color:var(--ink);overflow-wrap:anywhere}.bidjob > .btn{width:100%}@media(min-width:700px){.bidjob > .btn{width:auto;align-self:flex-start;padding:0 18px}}' +
    '.bidpapers{border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.45;display:flex;flex-direction:column;gap:6px}.bidpapers.ok{background:var(--greenBg);color:var(--green);font-weight:600}.bidpapers.bad{background:#fdf1f1;border:1px solid #e7b4b4;color:#7a1a1a}' +
    '.bidpapers ul{margin:0;padding-left:18px}.bidpapers .btn{align-self:flex-start;min-height:40px;font-size:14px;padding:0 12px}.duesoon{color:#8a1c1c;font-weight:700}.bidform{display:flex;flex-direction:column;gap:10px}.bidform[aria-disabled="true"]{opacity:.55}' +
    '.bidsheet .mybid{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.bidsheet .mybid b{font-size:22px}.bidsheet .err{white-space:pre-wrap}' +
    '.prbig{background:#fffbeb;border:1px solid #e9c46a}.prbig > .btn{width:100%}.prchks{display:flex;flex-wrap:wrap;gap:8px}.prchk{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:4px 12px;border:1px solid var(--edge);border-radius:999px;background:#fff;font-size:15px}.prchk input{width:20px;height:20px}' +
    '.yourtrade{align-self:flex-start;background:var(--greenBg,#e7f6ec);color:var(--green,#166534);font-weight:800;font-size:13px;padding:3px 10px;border-radius:999px}' +
    '.linkbtn{background:none;border:0;padding:8px 0;min-height:40px;font:inherit;font-weight:700;color:var(--navy,#1b1640);text-decoration:underline;cursor:pointer;align-self:flex-start}.prsmall{display:flex;flex-direction:column;gap:6px}.bidjob .prtag{font-size:13px}';   /* patch PLANREQ */
  document.head.appendChild(st);
}
function daysTo(d){ if (!d) return null; var a = new Date(d + 'T12:00:00'), b = new Date(todayYmd() + 'T12:00:00'); return Math.round((a - b) / 864e5); }
function dueText(d){ var n = daysTo(d); if (n == null) return ''; return t('bidDue') + ' ' + dt(d) + ' · ' + (n < 0 ? t('pastDue') : n === 0 ? t('dueToday') : n === 1 ? t('dayLeft') : t('daysLeft', { n: n })); }
try { Object.assign(L.en, { bidPartly: 'Part of your bid was accepted', bidPartOf: 'of' }); Object.assign(L.es, { bidPartly: 'Aceptaron parte de su oferta', bidPartOf: 'de' }); } catch (e) {}   /* patch BIDMANUAL */
function bidPartsBox(b){   /* patch BIDMANUAL (owner 12/1): which parts of their bid GrayCo accepted / declined */
  if (!b || !b.partial || !(b.parts || []).length) return null;
  return h('div', { class: 'box', 'data-bidparts': '1' }, [h('b', { text: t('bidPartly') + ': ' + usd(b.acceptedAmount) + ' ' + t('bidPartOf') + ' ' + usd(b.amount) }),
    h('ul', null, b.parts.map(function(p){ return h('li', { text: (p.state === 'accepted' ? '✓ ' : p.state === 'declined' ? '✕ ' : '○ ') + p.label + (p.amount != null ? ' — ' + usd(p.amount) : '') + (p.reason ? ' (' + p.reason + ')' : '') }); }))]);
}
function bidPill(j){
  var b = j.myBid;
  if (b && b.partial) return pill(t('bidPartly') + ' · ' + usd(b.acceptedAmount), 'ok');   /* patch BIDMANUAL */
  if (b && b.status === 'accepted') return pill(t('bidAccepted'), 'ok');
  if (b && b.status === 'rejected') return pill(t('bidRejected'), 'skip');
  if (b) return pill(t('bidPending') + ' · ' + usd(b.amount), 'ok');
  if (!j.canBid) return pill(t('bidClosed'), 'skip');
  if (j.lateBid) return pill(t('sfLate'), 'due');   /* patch LATEBID */
  return j.invited ? pill(t('bidInvited'), 'due') : pill(t('bidOpen'));
}
function paperName(k){ return k === 'w9' ? t('pW9') : k === 'insurance_general' ? t('pGL') : k === 'insurance_workers_comp' ? t('pWC') : k; }
function papersBox(docs, url){
  docs = docs || {};
  if (docs.ok) return h('div', { class: 'bidpapers ok', 'data-bidpapers': 'ok', text: '✅ ' + t('papersOk') });
  var li = (docs.missing || []).map(function(k){ return h('li', { text: paperName(k) + ' — ' + t('papersMissing') }); }).concat((docs.expired || []).map(function(k){ return h('li', { text: paperName(k) + ' — ' + t('papersExpired') }); }));
  return h('div', { class: 'bidpapers bad', 'data-bidpapers': 'missing', role: 'note' }, [h('b', { text: '⚠️ ' + t('papersNeed') }), h('ul', null, li), h('span', { text: t('papersHow') }),
    h('div', { class: 'btns' }, [url ? h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener', text: '📄 ' + t('papersOpen') }) : null, h('button', { type: 'button', class: 'btn', text: t('papers'), on: { click: function(){ var s = document.querySelector('.sheet .x'); if (s) s.click(); goTab('papers'); } } })])]);
}
/* patch SUBFLOW: every plan file of the job in one ZIP (a phone opened only the first of several) — the server builds it, a link back */
/* patch PLANDLHOT: a bid job's file button (data-pfile = the job) → a fresh link from the server on every tap (p-bid-file); the window opens inside
   the tap so a phone does not block it; the server's own words when it cannot (missing file, not shared) */
function pfileRef(u){ var m = /\/storage\/v1\/object\/sign\/subportal-files\/([^?#]+)/.exec(String(u || '')); if (!m) return ''; try { return m[1].split('/').map(decodeURIComponent).join('/'); } catch (e) { return m[1]; } }
/* patch DLFIX (owner 12/16: "on portal if they can't download plans and they get an error make that error say to message the project manager
   and estimator for the plans or any questions"): a plan / file download that fails is tried once more quietly; then ONE plain box names the
   job's estimator and PM (GrayCo staff only, from the sub's own job view; nobody set → "message GrayCo") with 💬 Message them (the job's own
   message box — ❓ Ask GrayCo on a bid job, 💬 Messages on an awarded job — prefilled with the file name; sent only when the sub presses
   Send) and ↻ Try again. Logged once to the bid-site error digest (kind 'download'). Nothing is e-mailed or texted by itself. */
Object.assign(L.en, { dlFail: "We couldn't download this file. Please message {who} for the plans or any questions.", dlDrive: "This file is a Google Drive link that isn't shared yet — message {who} for the plans.",
  dlMsg: '💬 Message them', dlRetry: '↻ Try again', dlDraft: "I couldn't download {f} — can you send the plans?", dlEst: 'estimator', dlPm: 'project manager', dlAnd: 'and', dlTo: 'To' });
Object.assign(L.es, { dlFail: 'No pudimos descargar este archivo. Por favor envíe un mensaje a {who} para los planos o cualquier pregunta.', dlDrive: 'Este archivo es un enlace de Google Drive que todavía no está compartido — envíe un mensaje a {who} para los planos.',
  dlMsg: '💬 Enviarles un mensaje', dlRetry: '↻ Intentar otra vez', dlDraft: 'No pude descargar {f} — ¿me pueden enviar los planos?', dlEst: 'estimador', dlPm: 'gerente de proyecto', dlAnd: 'y', dlTo: 'Para' });
/* the names a sub may see: a bid job (j.plan + Bid details contacts — while it is bid the server sends no PM) or the open awarded job (JOB) */
function dlNames(j){
  var est = '', pm = '';
  if (j) { var c = (j.details && j.details.contacts) || {}; est = j.plan && j.plan.role === 'estimator' ? (j.plan.name || '') : (c.estName || ''); pm = c.pmName || ''; }
  else if (JOB) { var pc = JOB.plan, p = JOB.pm || {}; est = pc && pc.role === 'estimator' ? (pc.name || '') : ''; pm = p.office ? '' : (p.name || ''); }
  est = String(est || '').trim(); pm = String(pm || '').trim(); if (est && pm && est.toLowerCase() === pm.toLowerCase()) pm = '';
  return { est: est, pm: pm };
}
function dlWho(n){ var a = []; if (n.est) a.push(n.est + ' (' + t('dlEst') + ')'); if (n.pm) a.push(n.pm + ' (' + t('dlPm') + ')'); return a.length ? a.join(' ' + t('dlAnd') + ' ') : 'GrayCo'; }
function dlBidJob(id){ return ((BIDS && BIDS.jobs) || []).find(function(x){ return x && String(x.id) === String(id); }) || null; }
var DL_BOX = null;
/* o: { name, jobId (a bid job) | null (the open awarded job), retry, reason, call, drive } */
function dlFail(o){
  o = o || {};
  try { api('p-dl-error', { reason: String(o.reason || '').slice(0, 160), call: o.call || 'p-bid-file', status: o.status || 0 }).catch(function(){}); } catch (e) {}
  if (DL_BOX && DL_BOX.parentNode) DL_BOX.parentNode.removeChild(DL_BOX);
  var j = o.jobId ? dlBidJob(o.jobId) : null, n = dlNames(o.jobId ? j : null), who = dlWho(n);
  function close(){ if (box.parentNode) box.parentNode.removeChild(box); }
  var msgB = h('button', { type: 'button', class: 'btn gold', 'data-dlfail-msgbtn': '1', text: t('dlMsg'), on: { click: function(){ close(); dlMessage(o, j, who); } } });
  var tryB = typeof o.retry === 'function' ? h('button', { type: 'button', class: 'btn', 'data-dlfail-retry': '1', text: t('dlRetry'), on: { click: function(){ close(); o.retry(); } } }) : null;
  var box = h('div', { role: 'alert', 'data-dlfail': '1', 'data-dlfail-drive': o.drive ? '1' : null, style: 'position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9500;max-width:560px;margin:0 auto;background:#fff;color:#111;border:2px solid #B91C1C;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:12px 14px;font-size:15px;line-height:1.45' }, [
    h('div', { style: 'display:flex;gap:8px;align-items:flex-start' }, [h('div', { style: 'flex:1;min-width:0' }, [o.name ? h('b', { 'data-dlfail-file': '1', style: 'display:block;word-break:break-word', text: o.name }) : null, h('div', { 'data-dlfail-msg': '1', text: t(o.drive ? 'dlDrive' : 'dlFail').replace('{who}', who) })]),
      h('button', { type: 'button', 'aria-label': t('close'), 'data-dlfail-x': '1', style: 'background:none;border:0;font-size:18px;cursor:pointer;padding:2px', text: '✕', on: { click: close } })]),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, [msgB, tryB])]);
  document.body.appendChild(box); DL_BOX = box;
  return true;
}
/* 💬 Message them → the job's own message box, prefilled (never sent here) */
function dlMessage(o, j, who){
  var text = t('dlDraft').replace('{f}', o.name || 'the file');
  function fill(id){ var el = document.getElementById(id); if (!el) return false; el.value = text; el.setAttribute('data-dl-to', who);
    var lab = el.parentNode && el.parentNode.querySelector('[data-dl-msgto]'); if (!lab) { lab = h('div', { class: 'muted', 'data-dl-msgto': '1' }); el.parentNode.insertBefore(lab, el); } lab.textContent = t('dlTo') + ': ' + who;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); } catch (e) {} return true; }
  if (o.jobId) { if (fill('bidQ')) return; if (j) { bidSheet(j); setTimeout(function(){ fill('bidQ'); }, 60); } return; }
  if (JOB) { JTAB = 'messages'; JSEC = null; JSEC_LAST = null; drawJob(); setTimeout(function(){ if (!fill('msgText')) toast(t('dlFail').replace('{who}', who), true); }, 60); }
}
/* one quiet retry of a server call (a dropped signal, a cold function) */
function dlTwice(fn){ return fn().catch(function(){ return new Promise(function(r){ setTimeout(r, 700); }).then(fn); }); }
document.addEventListener('click', function(ev){
  var a = ev.target && ev.target.closest ? ev.target.closest('a[data-pfile]') : null; if (!a) return;
  var ref = pfileRef(a.getAttribute('href')); if (!ref) return;
  ev.preventDefault();
  var row = a.closest('.doc, [data-addendum]'), nmEl = row && row.querySelector('.n, b');
  pfileGo(a.getAttribute('data-pfile'), ref, a.getAttribute('data-pfile-dl') === '1', String((nmEl && nmEl.textContent) || a.getAttribute('title') || '').trim().slice(0, 160));
}, true);
function pfileGo(jobId, ref, dl, name){
  var w = null;
  if (!dl) { try { w = window.open('', '_blank'); } catch (e) { w = null; } }   /* opened inside the tap, so a phone does not block it */
  var again = function(){ pfileGo(jobId, ref, dl, name); };
  function fail(why){ if (w) try { w.close(); } catch (x) {} dlFail({ name: name, jobId: jobId, retry: again, reason: why, call: 'p-bid-file' }); }
  dlTwice(function(){ return api('p-bid-file', { jobId: jobId, fileRef: ref, download: dl }); }).then(function(r){
    if (!r || !r.url) { fail('no link'); return; }
    if (w) { try { w.location.href = r.url; return; } catch (e) { try { w.close(); } catch (x) {} } }
    var x = document.createElement('a'); x.href = r.url; x.rel = 'noopener'; if (!dl) x.target = '_blank'; document.body.appendChild(x); x.click(); setTimeout(function(){ x.remove(); }, 0);
  }, function(e){ fail((e && e.message) || 'failed'); });
}
/* patch PLANDLHOT: a big plan set's ZIP, built here from fresh signed links (the server cannot zip 60–150 MB in a function) — stored entries */
function pzipBuild(list){
  var T = new Uint32Array(256); for (var q = 0; q < 256; q++) { var c = q; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[q] = c >>> 0; }
  function crc(b){ var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = T[(r ^ b[i]) & 0xFF] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
  var parts = [], cen = [], off = 0, n = 0, miss = [], enc = new TextEncoder(), seen = {};
  function add(nm, d){ var name = enc.encode(nm), c = crc(d), lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, c, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, name.length, true);
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, c, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(lh.buffer, name, d); cen.push(ch.buffer, name); off += 30 + name.length + d.length; n++; }
  return (list || []).reduce(function(p, f){ return p.then(function(){
    var nm = String(f.name || 'plan').replace(/[\\/:*?"<>|]+/g, '_'), key = (f.folder || '') + '/' + nm.toLowerCase();
    if (seen[key]) { var m = /^(.*?)(\.[^.]*)?$/.exec(nm); nm = m[1] + ' (' + (++seen[key]) + ')' + (m[2] || ''); } else seen[key] = 1;
    return (f.url ? fetch(f.url).then(function(r){ return r.ok ? r.arrayBuffer() : null; }) : Promise.resolve(null)).catch(function(){ return null; }).then(function(ab){
      var d = ab ? new Uint8Array(ab) : null, head = d ? String.fromCharCode.apply(null, Array.prototype.slice.call(d, 0, 64)).trim().toLowerCase() : '';
      if (!d || !d.length || (d.length < 400 && /^(\{\s*"(statuscode|error|message)"|<!doctype html|<html)/.test(head))) { miss.push(f.name); return; }
      add((f.folder ? String(f.folder).replace(/[\\/:*?"<>|]+/g, '_') + '/' : '') + nm, d); }); }); }, Promise.resolve()).then(function(){
    if (!n) return null;
    if (miss.length) add('MISSING FILES - ask GrayCo.txt', enc.encode('These plan files are listed on the job but did not download. Ask GrayCo to post them again:\r\n\r\n' + miss.map(function(x){ return ' - ' + x; }).join('\r\n') + '\r\n'));
    var len = 0; cen.forEach(function(x){ len += x.byteLength; }); var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, len, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/zip' }); });
}
function zipBtn(j){
  if ((j.plans || []).length < 2) return null;
  var b = h('button', { type: 'button', class: 'btn sm', 'data-bidzip': j.id, text: t('sfZip'), on: { click: function(){
    var w = null; try { w = window.open('', '_blank'); } catch (e) {}
    busy(b, true); b.textContent = t('sfZipBusy');
    dlTwice(function(){ return api('p-bid-zip', { jobId: j.id }); }).then(function(r){   /* patch DLFIX: one quiet retry */ if (r && r.list) { if (w) try { w.close(); } catch (e) {} return pzipBuild(r.list).then(function(blob){ busy(b, false); b.textContent = t('sfZip'); if (!blob) { toast(LANG === 'es' ? 'Falta el archivo — pregunte a GrayCo.' : 'File missing — ask GrayCo.', true); return; } var u = URL.createObjectURL(blob), x = h('a', { href: u, download: r.name || 'GrayCo plans.zip' }); document.body.appendChild(x); x.click(); x.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 60000); }); }   /* patch PLANDLHOT */ busy(b, false); b.textContent = t('sfZip'); if (w) { try { w.location = r.url; return; } catch (e) {} } var a = h('a', { href: r.url, target: '_blank', rel: 'noopener' }); document.body.appendChild(a); a.click(); a.remove(); },
      function(e){ busy(b, false); b.textContent = t('sfZip'); if (w) try { w.close(); } catch (x2) {} dlFail({ name: t('sfZip').replace(/^[^\w]+/, ''), jobId: j.id, retry: function(){ b.click(); }, reason: (e && e.message) || 'zip', call: 'p-bid-zip' }); }); } } });   /* patch DLFIX */
  return h('div', { class: 'row', style: 'justify-content:flex-start;margin:6px 0' }, [b]);
}
/* patch DLFIX-DRIVE (owner 12/16): a Google Drive plan link → asked first (p-link-state): shared → it opens; not shared yet → the bid site's PDF copy
   when there is one, else "This file is a Google Drive link that isn't shared yet — message <estimator> / <PM>" + 💬 Message them (never
   Google's sign-in wall). The window opens inside the tap (iOS Safari). */
function driveGo(j, l){
  var w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }
  dlTwice(function(){ return api('p-link-state', { jobId: j.id, url: l.url }); }).then(function(r){
    if (r && r.open) { if (w) { try { w.location.href = l.url; return; } catch (e) {} } var a = h('a', { href: l.url, target: '_blank', rel: 'noopener' }); document.body.appendChild(a); a.click(); a.remove(); return; }
    if (w) try { w.close(); } catch (e) {}
    if (r && r.copy && r.copy.fileRef) { pfileGo(j.id, r.copy.fileRef, true, r.copy.name || l.label); return; }
    dlFail({ name: l.label || 'Google Drive link', jobId: j.id, drive: true, retry: function(){ driveGo(j, l); }, reason: 'drive link not shared', call: 'p-link-state' });
  }, function(){ if (w) { try { w.location.href = l.url; } catch (e) {} } });
}
function planLinks(j){
  var a = (j.plansLinks || []).map(function(l){ var drive = /^https:\/\/(drive|docs)\.google\.com\//i.test(String(l.url || '')); return h('a', { href: l.url, target: '_blank', rel: 'noopener', 'data-planlink': '1', title: l.url, text: '🔗 ' + l.label, on: drive ? { click: function(ev){ ev.preventDefault(); driveGo(j, l); } } : null }); });
  return a.length ? h('div', { class: 'bidlinks' }, a) : null;
}
function loadBids(force){
  if (!force && BIDS && Date.now() - BIDS_AT < 60000) return Promise.resolve(BIDS);
  return api('p-bidjobs').then(function(r){ BIDS = r; BIDS_AT = Date.now(); return r; });
}
function paintBids(){
  var body = bidBody; if (!body) return;
  body.innerHTML = '';
  var D = BIDS;
  if (!D) { body.appendChild(h('div', { class: 'muted', text: t('bidsLoading') })); return; }
  if (D.err) { body.appendChild(h('div', { class: 'muted', text: D.err })); return; }
  if (!D.approved) { body.appendChild(h('div', { class: 'muted', text: t('bidsWaiting') })); return; }
  body.appendChild(papersBox(D.docs, D.url));
  var J = D.jobs || [];
  (D.reminders || []).forEach(function(n){   /* patch BIDREMIND2: 🔔 the bid-due reminders (also e-mailed) */
    var jj = J.filter(function(x){ return x.id === n.jobId; })[0];
    body.appendChild(h('div', { class: 'post', 'data-bidreminder': n.id, style: 'border-left:4px solid #d97706' }, [h('b', { text: '🔔 ' + n.title }), h('div', { class: 'muted', text: n.body }),
      h('div', { class: 'row' }, [jj ? h('button', { type: 'button', class: 'btn gold', text: t('brOpen'), on: { click: function(){ bidSheet(jj); } } }) : null,
        h('button', { type: 'button', class: 'btn', 'data-bidreminder-x': n.id, text: t('brDismiss'), on: { click: function(){ api('p-bid-note-read', { ids: [n.id] }).then(function(){ D.reminders = (D.reminders || []).filter(function(x){ return x.id !== n.id; }); J.forEach(function(x){ if (x.reminder && x.reminder.id === n.id) x.reminder = null; }); paintBids(); }, function(e){ toast(e.message, true); }); } } })])]));
  });
  if (!J.length) body.appendChild(h('div', { class: 'empty', text: t('bidsNoneOpen') }));
  J.forEach(function(j){
    var meta = [j.address, j.bidDueDate ? dueText(j.bidDueDate) : ''].filter(Boolean).join(' · '), n = daysTo(j.bidDueDate);
    var short = String(j.scope || (j.tradeScopes[0] || {}).scope || '').replace(/\s+/g, ' ').trim(); if (short.length > 170) short = short.slice(0, 168).replace(/\s+\S*$/, '') + '…';
    body.appendChild(h('div', { class: 'post bidjob', 'data-bidjob': j.id }, [
      h('div', { class: 'row' }, [h('b', { text: j.title }), bidPill(j)]),
      meta ? h('div', { class: 'muted' + (j.canBid && n != null && n <= 3 ? ' duesoon' : ''), text: meta }) : null,
      j.tradesSought ? h('div', { class: 'muted', text: t('tradesLbl') + ': ' + j.tradesSought }) : null,
      yourTradeTag(j),   /* patch PLANREQ-T */
      j.intent && !j.myBid ? h('div', { class: 'muted', 'data-bidintent-tag': j.intent, text: j.intent === 'yes' ? t('brYouBid') : t('brYouNot') }) : null,   /* patch BIDREMIND2 */
      short ? h('p', { class: 'scp', text: short }) : null,
      planLinks(j),
      prIsOpen(j.request) ? h('div', { class: 'muted prtag', 'data-prtag': j.id, text: t('prTag') + ' · ' + dt(j.request.at) }) : null,   /* patch PLANREQ */
      h('button', { type: 'button', class: 'btn' + (j.canBid && !j.myBid ? ' gold' : ''), 'data-bidopen': j.id, text: j.myBid || !j.canBid ? t('bidSeeBtn') : t('bidOpenBtn'), on: { click: function(){ bidSheet(j); } } })]));
  });
  body.appendChild(h('a', { class: 'btn navy', href: D.url, target: '_blank', rel: 'noopener', text: t('bidsSite') }));
}
/* patch BIDNOTE (owner 12/3: "comment on the bids … those should go as notifications on the sub portal and here in the bid portal for the sub"):
   GrayCo's notes on THEIR bid (j.bidNotes from p-bidjobs — their own bid only) and a Reply box (p-bid-note-reply). Loads with the page. */
function bnBox(j){
  var T = j && j.bidNotes; if (!T || !(T.comments || []).length) return null;
  var es = LANG === 'es', box = h('div', { class: 'box', 'data-bn-portal': T.bidId, style: 'border-left:4px solid #d97706' });
  function paint(){
    box.innerHTML = '';
    box.appendChild(h('b', { text: es ? '💬 GrayCo preguntó sobre su oferta' : '💬 GrayCo asked about your bid' }));
    (T.comments || []).forEach(function(n){ box.appendChild(h('div', { class: 'muted', 'data-bn-note': n.id, style: 'margin:4px 0', text: (n.from === 'sub' ? (es ? 'Usted' : 'You') : 'GrayCo') + ': ' + (n.retracted ? (es ? '(retirado por GrayCo)' : '(taken back by GrayCo)') : n.text) + ' · ' + dt(n.at) })); });
    var ta = h('textarea', { rows: '2', 'data-bn-portal-text': T.bidId, placeholder: es ? 'Su respuesta a GrayCo' : 'Your answer to GrayCo', style: 'width:100%;box-sizing:border-box' });
    box.appendChild(ta);
    box.appendChild(h('div', { class: 'row' }, [h('button', { type: 'button', class: 'btn gold', 'data-bn-portal-send': T.bidId, text: es ? 'Responder' : 'Reply', on: { click: function(ev){
      var v = String(ta.value || '').trim(); if (!v) { toast(es ? 'Escriba su respuesta.' : 'Type your answer.', true); return; }
      ev.target.disabled = true;
      api('p-bid-note-reply', { bidId: T.bidId, text: v }).then(function(r){ T.comments = r.comments || T.comments; T.unread = 0; paint(); toast(es ? 'Enviado a GrayCo' : 'Sent to GrayCo'); }, function(e){ ev.target.disabled = false; toast(e.message, true); }); } } })]));
  }
  if (T.unread) { try { api('p-bid-note-seen', { bidId: T.bidId }).catch(function(){}); } catch (e) {} }
  paint(); return box;
}
function intentBox(j){   /* patch BIDREMIND2: ✋ I'm bidding / 🚫 Not bidding (the bid-due reminders go to the subs who are bidding or opened the job) */
  if (!j.canBid || j.myBid || j.pastDue) return null;   /* patch LATEBID: no ✋ after the due date */
  var box = h('div', { class: 'box', 'data-bidintent': j.id });
  function paint(){
    box.innerHTML = '';
    if (j.intent) { box.appendChild(h('b', { text: j.intent === 'yes' ? t('brYouBid') : t('brYouNot') })); box.appendChild(h('button', { type: 'button', class: 'btn sm', 'data-bidintent-change': j.id, text: t('brUndo'), on: { click: function(){ set(''); } } })); return; }
    box.appendChild(h('p', { text: t('brAsk') }));
    box.appendChild(h('div', { class: 'row' }, [h('button', { type: 'button', class: 'btn gold', 'data-bidintent-yes': j.id, text: t('brBidding'), on: { click: function(){ set('yes'); } } }),
      h('button', { type: 'button', class: 'btn', 'data-bidintent-no': j.id, text: t('brNot'), on: { click: function(){ set('no'); } } })]));
  }
  function set(v){ api('p-bid-intent', { jobId: j.id, intent: v }).then(function(){ j.intent = v; paint(); toast(t('brSaved')); try { paintBids(); } catch (e) {} }, function(e){ toast(e.message, true); }); }
  paint(); return box;
}
/* patch SPECMATS (owner 12/15): the materials the plans / specs specify for the sub's trade (j.specMaterials from p-bidjobs — their trades only):
   item — spec — (where it is written) + an "Or equal" / "No substitutions" chip. No quantities, no prices (the server strips them). */
function smNorm(v){ return String(v || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function smSame(a, b){ a = smNorm(a); b = smNorm(b); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); }
function smList(g){
  var es = LANG === 'es';
  return h('ul', { class: 'smlist', style: 'margin:4px 0 0;padding-left:18px' }, (g.lines || []).map(function(l){
    return h('li', { 'data-specmat': l.item, style: 'margin:3px 0' }, [h('b', { text: l.item }), l.spec ? h('span', { text: ' — ' + l.spec }) : null, l.ref ? h('span', { class: 'muted', text: ' (' + l.ref + ')' }) : null,
      l.subs ? h('span', { class: 'smchip', 'data-specsubs': l.subs, style: 'display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;' + (l.subs === 'no substitutions' ? 'background:#fdeceb;color:#a5332a' : 'background:#e8f5ec;color:#22743d'), text: l.subs === 'no substitutions' ? (es ? 'Sin sustituciones' : 'No substitutions') : (es ? 'O igual' : 'Or equal') }) : null,
      l.upd ? h('span', { class: 'muted', 'data-specupd': l.upd, text: ' · ' + (es ? 'Actualizado por ' : 'Updated by ') + l.upd }) : null]); }));
}
function smAdd(j, kids){
  var es = LANG === 'es';
  (j.specMaterials || []).forEach(function(g){
    if (!(g.lines || []).length) return;
    var box = null; kids.forEach(function(k){ if (!box && k && k.getAttribute && k.hasAttribute('data-tradescope') && smSame(k.getAttribute('data-tradescope'), g.trade)) box = k; });
    if (box && !g.noScope) { box.appendChild(h('div', { 'data-specmats': g.trade, style: 'margin-top:6px' }, [h('b', { text: es ? 'Materiales especificados' : 'Specified materials' }), smList(g)])); return; }
    var at = 0; kids.forEach(function(k, i){ if (k && k.getAttribute && k.hasAttribute('data-tradescope')) at = i + 1; });
    if (!at) kids.forEach(function(k, i){ if (!at && k && k.tagName === 'DL') at = i + 1; });
    kids.splice(at || kids.length, 0, h('div', { class: 'box', 'data-specmats': g.trade, 'data-specmats-noscope': '1' }, [h('b', { text: (es ? 'Materiales para ' : 'Materials for ') + g.trade }), smList(g)]));
  });
}
function bidSheet(j){
  var D = BIDS || {}, docs = D.docs || {}, b = j.myBid, kids = [];
  try { api('p-bid-view', { jobId: j.id }).catch(function(){}); } catch (e) {}   /* patch BIDREMIND2: opened → the bid-due reminders */
  if (j.reminder) kids.push(h('div', { class: 'how', 'data-bidreminder-job': j.id, text: '🔔 ' + j.reminder.title + ' — ' + j.reminder.body }));
  var ib = intentBox(j); if (ib) kids.push(ib);
  if (j.address) kids.push(h('div', { class: 'muted', text: j.address }));
  var yt = yourTradeTag(j); if (yt) kids.push(yt);   /* patch PLANREQ-T */
  var dbx = detailsBox(j); if (dbx) kids.push(dbx);   /* patch PLANREQ-E */
  if (j.biddingClosed) kids.push(h('div', { class: 'how', 'data-bidclosed': j.id, text: '⏸ ' + t('dClosed') }));
  kids.push(h('dl', { class: 'info' }, [j.bidDueDate ? h('dt', { text: t('bidDue') }) : null, j.bidDueDate ? h('dd', { 'data-biddue': j.id, text: dueText(j.bidDueDate).replace(t('bidDue') + ' ', '') + (j.bidDueTime ? ' · ' + j.bidDueTime : '') }) : null,
    j.tradesSought ? h('dt', { text: t('tradesLbl') }) : null, j.tradesSought ? h('dd', { text: j.tradesSought }) : null]));
  (j.tradeScopes || []).forEach(function(x){ kids.push(h('div', { class: 'box', 'data-tradescope': x.trade || '' }, [h('b', { text: t('yourTradeScope') + (x.trade ? ' — ' + x.trade : '') }), x.scope ? h('p', { class: 'pre', text: x.scope }) : null].concat((x.files || []).map(function(f){   /* patch PLANREQ-C: the trade's scope files */
    return h('div', { class: 'doc', 'data-scopefile': f.name }, [h('span', { text: /pdf/.test(f.type) ? '📄' : /image/.test(f.type) ? '🖼️' : /sheet|excel|csv/.test(f.type) ? '📊' : /word/.test(f.type) ? '📝' : '📎' }), h('span', { class: 'grow' }, [h('span', { class: 'n', text: f.name })]), h('a', { class: 'btn', href: f.url, target: '_blank', rel: 'noopener', 'data-pfile': j.id, text: t('open') })]); })))); });
  smAdd(j, kids);   /* patch SPECMATS: the specified materials for their trade — inside its scope box, or in the scope's place when none is written */
  [['scopeLbl', j.scope], ['specsLbl', j.specifications], ['notesLbl', j.notes]].forEach(function(r){ if (r[1]) kids.push(h('div', { class: 'box' }, [h('b', { text: t(r[0]) }), h('p', { class: 'pre', text: r[1] })])); });
  if ((j.plansLinks || []).length || (j.plans || []).length) kids.push(h('div', { class: 'box', 'data-bidplans': '1' }, [h('b', { text: t('plansLbl') }), planLinks(j), zipBtn(j)].concat((j.plans || []).map(function(f){
    return h('div', { class: 'doc plan' }, [h('span', { text: /pdf/.test(f.type) ? '📄' : /image/.test(f.type) ? '🖼️' : '📎' }), h('span', { class: 'grow' }, [h('span', { class: 'n', text: f.name }), f.category ? h('span', { class: 'muted', text: f.category }) : null]), h('a', { class: 'btn', href: f.url, target: '_blank', rel: 'noopener', 'data-pfile': j.id, text: t('open') }), h('a', { class: 'btn sm', href: f.url, rel: 'noopener', 'data-pfile': j.id, 'data-pfile-dl': '1', 'aria-label': t('dlPlan') + ' ' + f.name, text: '⬇' }), measureBtn(j.id, f, true)]); }))));
  if ((j.addenda || []).length) kids.push(h('div', { class: 'box', 'data-bidaddenda': j.id }, [h('b', { text: '📎 ' + t('sfAddenda') })].concat(j.addenda.map(function(a){   /* patch SUBFLOW: the job's addenda, as on the bid site */
    return h('div', { class: 'doc', 'data-addendum': a.num, style: 'flex-direction:column;align-items:flex-start' }, [h('b', { text: t('sfAddN') + a.num + (a.title ? ' — ' + a.title : '') + (a.date ? ' · ' + dt(a.date) : '') }), a.updatedAt ? h('span', { class: 'muted', 'data-addupd': a.num, text: '✎ ' + t('sfAddUpd') + ' ' + dt(a.updatedAt) }) : null, a.dueTo ? h('span', { class: 'muted', text: '⏰ ' + t('sfDueTo') + ' ' + a.dueTo }) : null, a.dueTo && j.bidDueDate && String(a.dueTo).slice(0, 10) !== j.bidDueDate ? h('b', { 'data-nowdue': a.num, text: '📅 ' + t('sfNowDue') + ' ' + dt(j.bidDueDate) }) : null,   /* patch ADDEDIT: the job's due date moved after the addendum */ a.text ? h('p', { class: 'pre', text: a.text }) : null].concat(a.files.map(function(f){ return h('a', { class: 'btn sm', href: f.url, target: '_blank', rel: 'noopener', 'data-pfile': j.id, text: '📄 ' + f.name }); }))); }))));
  var prb = planReqBox(j); if (prb) kids.push(prb);   /* patch PLANREQ */
  var sec = [h('div', { class: 'row' }, [h('h2', { text: t('yourBid') }), bidPill(j)])];
  if (b) sec.push(h('div', { class: 'mybid' }, [h('b', { text: usd(b.amount) }), h('span', { class: 'muted', text: t('bidSentOn', { d: dt(b.submittedAt) }) + (b.updatedAt && b.updatedAt.slice(0, 16) !== String(b.submittedAt || '').slice(0, 16) ? ' · ' + t('bidUpdOn', { d: dt(b.updatedAt) }) : '') })]));
  if (b && b.notes) sec.push(h('p', { class: 'pre muted', text: b.notes }));
  { var bnx = bnBox(j); if (bnx) sec.push(bnx); }   /* patch BIDNOTE: GrayCo's notes on their bid + Reply (the same thread as the bid site) */
  var decided = b && (b.status === 'accepted' || b.status === 'rejected');
  { var pbx = bidPartsBox(b); if (pbx) sec.push(pbx); }   /* patch BIDMANUAL */
  if (b && b.award) {   /* patch BIDSCOPE: 🏆 Awarded — the PM to call, the next step, what to confirm */
    var aw = b.award, pmL = [aw.pm && aw.pm.name, aw.pm && aw.pm.phone, aw.pm && aw.pm.email].filter(Boolean).join(' · ');
    sec.push(h('div', { class: 'box', 'data-bidaward': '1' }, [h('b', { text: t('bidAccepted') }),
      pmL ? h('p', { class: 'muted', text: (aw.pm && aw.pm.name === 'GrayCo office' ? t('office') + ': ' + [aw.pm.phone, aw.pm.email].filter(Boolean).join(' · ') : t('bidAwardPm') + ': ' + pmL) }) : null,   /* patch SUBPLANS: an Owner / Admin PM → the office line */
      aw.pm && aw.pm.phone ? h('a', { class: 'btn', href: 'tel:' + String(aw.pm.phone).replace(/[^\d+]/g, ''), text: '📞 ' + aw.pm.phone }) : null,
      aw.po ? h('div', { class: 'box', 'data-bidpo': '1' }, [h('b', { text: t('bidPo') + ': ' + aw.po }), h('div', { class: 'muted', text: t('bidPoHow') })]) : null,   /* patch BIDMULTI */
      h('p', { text: t('bidAwardNext') }),
      (aw.confirm || []).length ? h('div', null, [h('b', { text: t('bidAwardConfirm') + ':' }), h('ul', null, aw.confirm.map(function(x){ return h('li', { text: x }); }))]) : null]));
  }
  if (b && b.status === 'rejected') sec.push(h('div', { class: 'how', 'data-bidthanks': '1', text: t('bidThanks') }));   /* patch BIDMULTI: polite, no prices */
  else if (decided) sec.push(h('div', { class: 'how', text: t('bidDecided') }));
  else if (!j.canBid) sec.push(h('div', { class: 'how', 'data-bidpastdue': j.pastDue ? '1' : null, text: j.pastDue ? t('sfPastDue') : t('bidClosedNote') }));   /* patch SUBFLOW: past due says so */
  else {
    if (j.lateBid) sec.push(h('div', { class: 'how', 'data-bidlate': j.id, text: t('sfLateOk') }));   /* patch LATEBID: past due, on their list → a ⏰ late bid */
    sec.push(papersBox(docs, D.url));
    var blocked = false;   /* patch PLANDLHOT: papers missing → the bid still goes in (papersBox says GrayCo needs them to approve it) */
    var amt = h('input', { class: 'inp', id: 'bidAmt', type: 'number', inputmode: 'decimal', min: '0', step: '0.01', disabled: blocked, placeholder: '0.00' });
    var nt = h('textarea', { class: 'inp', id: 'bidNotes', rows: '4', maxlength: '4000', disabled: blocked });
    var bf = ((j.details || {}).bidForm || []), have = {}; ((b && b.lines) || []).forEach(function(l){ have[l.id] = l; });   /* patch PLANREQ-E: the bid form's line items */
    var lineIn = bf.map(function(x){ var i = h('input', { class: 'inp', type: 'number', inputmode: 'decimal', step: '0.01', 'data-bidline': x.id, disabled: blocked, placeholder: '$' }); if (have[x.id] && have[x.id].amount != null) i.value = String(have[x.id].amount); return { x: x, i: i }; });
    /* patch BIDMULTI: the trade, what is included / not included, files */
    var trs = String(j.tradesSought || '').split(/\s*,\s*/).filter(Boolean), myT = ((D.me || {}).trades || []);
    var trSel = h('select', { class: 'inp', id: 'bidTrade', disabled: blocked }, trs.map(function(x){ return h('option', { value: x, text: x }); }));
    var defT = (b && b.trade) || trs.filter(function(x){ return myT.some(function(m){ return String(m).toLowerCase() === x.toLowerCase(); }); })[0] || trs[0] || ''; if (defT) trSel.value = defT;
    var inc = h('textarea', { class: 'inp', id: 'bidIncl', rows: '3', maxlength: '4000', disabled: blocked }), exc = h('textarea', { class: 'inp', id: 'bidExcl', rows: '3', maxlength: '4000', disabled: blocked });
    var bfiles = h('input', { class: 'inp', id: 'bidFiles', type: 'file', multiple: 'multiple', accept: 'application/pdf,.pdf', disabled: blocked });   /* patch SUBSIMPLE: the bid itself, as a PDF */
    if (b) { amt.value = String(b.amount); nt.value = (b.notesOwn != null ? b.notesOwn : b.notes) || ''; inc.value = b.inclusions || ''; exc.value = b.exclusions || ''; }
    var err = h('div', { class: 'err', role: 'alert' });
    var go = h('button', { type: 'button', class: 'btn gold', id: 'bidSend', disabled: blocked, text: b ? t('bidUpdate') : t('bidSubmit') });
    sec.push(h('div', { class: 'bidform', 'aria-disabled': blocked ? 'true' : 'false' }, [blocked ? h('div', { class: 'muted', text: t('papersBlocked') }) : null, field(t('bidAmount'), amt)]
      .concat(lineIn.length ? [h('b', { text: t('dLines') })].concat(lineIn.map(function(l){ return field(l.x.item + (l.x.trade ? ' · ' + l.x.trade : '') + (l.x.unit ? ' (' + l.x.unit + ')' : ''), l.i); })) : [])
      .concat((trs.length > 1 ? [field(t('bidTrade'), trSel)] : []).concat([field(t('bidIncl'), inc), field(t('bidExcl'), exc), field(t('ssBidPdf') + (b && (b.files || []).length ? ' — ' + b.files.map(function(f){ return f.name; }).join(', ') : ''), bfiles), h('div', { class: 'muted', 'data-bidpdfhint': '1', text: b && b.hasPdf ? t('ssBidPdfHave') : t('ssBidPdfHint') })]))   /* patch BIDMULTI */
      .concat([field(t('bidNotes'), nt), err, go])));
    go.addEventListener('click', function(){
      err.textContent = '';
      if (!(Number(amt.value) > 0)) { err.textContent = t('amountNeed'); amt.focus(); return; }
      var picked = [].slice.call(bfiles.files || []).slice(0, 5), pe = bidPdfCheck(picked, b);   /* patch SUBSIMPLE: a real PDF bid */
      if (pe) { err.textContent = pe; toast(pe, true); return; }
      busy(go, true);
      picked.reduce(function(p, f){ return p.then(function(ids){ return bidUpload(f).then(function(u){ ids.push(u.id); return ids; }); }); }, Promise.resolve([]))   /* patch BIDMULTI */
      .then(function(ids){ return api('p-bid-save', { jobId: j.id, amount: amt.value, notes: nt.value, trade: trSel.value || '', inclusions: inc.value, exclusions: exc.value, uploadIds: ids, lines: lineIn.map(function(l){ return { id: l.x.id, amount: l.i.value === '' ? null : l.i.value }; }) }); }).then(function(r){
        sh.close(); toast(r.created ? t('bidSent') : t('bidUpdated'));
        return loadBids(true).then(paintBids);
      }, function(e){ busy(go, false); err.textContent = e.message; toast(e.message, true); });
    });
  }
  kids.push(h('section', { class: 'card', 'data-mybid': '1' }, sec));
  /* patch BIDPOST: ❓ Ask a question — GrayCo (the person who posted the job / its PM) answers; the answer shows here */
  var qa = [h('h2', { text: '❓ ' + t('qaTitle') })];
  (j.questions || []).forEach(function(q){ qa.push(h('div', { class: 'box', 'data-bidq': q.id }, [h('b', { text: (q.mine ? t('qaYou') : t('qaOther')) + ' · ' + dt(q.at) }), h('p', { class: 'pre', text: q.body }),
    q.answer ? h('div', null, [h('b', { text: 'GrayCo' + (q.shared ? ' · ' + t('qaShared') : '') + ':' }), h('p', { class: 'pre', text: q.answer })]) : h('div', { class: 'muted', text: t('qaWaiting') })])); });
  if (!(j.questions || []).length) qa.push(h('div', { class: 'muted', text: t('qaNone') }));
  var qt = h('textarea', { class: 'inp', id: 'bidQ', rows: '3', maxlength: '4000', placeholder: t('qaPh') }), qerr = h('div', { class: 'err', role: 'alert' });
  var qgo = h('button', { type: 'button', class: 'btn', id: 'bidQSend', text: '❓ ' + t('qaAsk') });
  qgo.addEventListener('click', function(){
    qerr.textContent = ''; if (!String(qt.value || '').trim()) { qerr.textContent = t('qaNeed'); qt.focus(); return; }
    busy(qgo, true);
    api('p-bid-ask', { jobId: j.id, text: qt.value }).then(function(){ sh.close(); toast(t('qaSent')); return loadBids(true).then(paintBids); }, function(e){ busy(qgo, false); qerr.textContent = e.message; toast(e.message, true); });
  });
  qa.push(field(t('qaLbl'), qt), qerr, qgo);
  kids.push(h('section', { class: 'card', 'data-bidqa': j.id }, qa));
  /* patch SUBFLOW: what GrayCo wrote to them about this bid job (a ↩ Reply from the CRM / GrayCo Field lands here and on the bid site) */
  if ((j.messages || []).length) kids.push(h('section', { class: 'card', 'data-bidmsgs': j.id }, [h('h2', { text: '💬 ' + t('sfMsgs') })].concat(j.messages.map(function(m){
    return h('div', { class: 'box', 'data-bidmsg': m.mine ? 'mine' : 'gc' }, [h('b', { text: (m.mine ? t('sfYou') : (m.by || 'GrayCo')) + ' · ' + dt(m.at) }), h('p', { class: 'pre', text: m.text })]); }))));
  var sh = sheet(j.title, [h('div', { class: 'bidsheet', 'data-bidsheet': j.id, style: 'display:flex;flex-direction:column;gap:12px' }, kids)]);
  return sh;
}
function bidsCard(b){
  if (!b) return null;
  bidCss();
  var kids = [];
  if (b.state === 'invite') {
    kids.push(h('p', { class: 'muted', text: t('bidsJoinWhy') }));
    if (b.canAccept) kids.push(h('button', { type: 'button', class: 'btn gold', id: 'bidsAccept', text: t('bidsJoin'), on: { click: function(){
      var pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '8', class: 'inp', id: 'bidsPw' });
      var err = h('div', { class: 'err', role: 'alert' });
      var go = h('button', { type: 'button', class: 'btn gold', id: 'bidsJoinGo', text: t('bidsJoin') });
      var sh = sheet(t('bidsJoin'), [h('p', { text: t('bidsJoinWhy') }), b.email ? h('div', { class: 'muted', text: b.email }) : null, field(t('bidsPw'), pw), err, go]);
      go.addEventListener('click', function(){
        err.textContent = '';
        if (String(pw.value || '').length < 8) { err.textContent = t('bidsPwShort'); pw.focus(); return; }
        busy(go, true); api('p-bids', { password: pw.value }).then(function(){ sh.close(); toast(t('bidsWaiting')); BIDS = null; reloadHome(); }, function(e){ busy(go, false); err.textContent = e.message; toast(e.message, true); });
      });
    } } }));
    else kids.push(h('p', { class: 'muted', text: t('bidsNoEmail') }));
  } else if (b.state === 'waiting') kids.push(h('div', { class: 'row' }, [h('span', { text: t('bidsWaiting') }), pill(t('bidsTitle'))]));
  else if (b.state === 'approved') {
    bidBody = h('div', { class: 'bidlist', 'data-bidlist': '1', style: 'display:flex;flex-direction:column;gap:12px' });
    kids.push(bidBody);
    paintBids();
    loadBids(false).then(function(){ paintBids(); bidCountPaint(); }, function(e){ if (!BIDS) { BIDS = { err: e.message || t('loadFail') }; BIDS_AT = Date.now() - 50000; } paintBids(); });
  }
  else if (b.state === 'off') kids.push(h('p', { class: 'muted', text: t('bidsOff') }));
  if (!kids.length) return null;
  return card(t('jobsToBid'), kids, 'bids');
}
function contactCard(title, name, phone, email){
  var ini = String(name || 'G').split(/\s+/).map(function(x){ return x[0] || ''; }).join('').slice(0, 2).toUpperCase();
  return card(null, [
    h('div', { class: 'pm' }, [h('div', { class: 'av', text: ini }), h('div', { class: 'grow' }, [h('div', { class: 'muted', text: title }), h('div', { class: 'big', text: name }),
      h('div', { class: 'sel' }, [h('a', { href: telOf(phone), text: phone }), email ? ' · ' : '', email ? h('a', { href: 'mailto:' + email, text: email }) : null])])]),
    h('div', { class: 'btns3' }, [h('a', { class: 'btn gold', href: telOf(phone), text: '📞 ' + t('call') }), h('a', { class: 'btn', href: smsOf(phone), text: '💬 ' + t('text') }), email ? h('a', { class: 'btn', href: 'mailto:' + email, text: '✉️ ' + t('email') }) : null])]);
}
function home(){
  /* patch SUBHOME2 (owner 11/27: "make the simpler home and combine the tabs"): top to bottom — ✍ To sign · Today (what needs
     them is folded in: one short line per punch item / new messages on today's job, the rest as a count on the job's row) ·
     🏠 My jobs (one short row per job: name, address, a badge, one Open ›; everything else is on the job page) · their PM ·
     the small 📲 line. The bid list lives in the Bids tab. */
  ssCss();
  var v = HOME, out = [];
  var hb = holdCard(); if (hb) out.push(hb);   /* patch SUBREVIEW: ⛔ expired COI / 📝 lien waiver needed — first */
  var dv = dvCard('card'); if (dv) out.push(dv);   /* patch DAVIS: 🏛 certified payroll to fill out */
  var sp = spCard(); if (sp) out.push(sp);   /* patch PORTALDOCS2: ✍️ Waiting for your signature — at the top */
  var ts = tsCard(); if (ts) out.push(ts);
  var today = v.today || [], tIds = today.map(function(x){ return x.id; }), jIds = (v.jobs || []).map(function(j){ return j.id; });
  var needs = (v.needs || []).filter(function(n){ return !(v.toSign && (n.kind === 'scope' || n.kind === 'co')); });
  var jobNeed = function(n){ return !!n.pid && (n.kind === 'punch' || n.kind === 'message'); };
  /* a punch item / new messages on today's job → a line under that job; on another job → the count on its My jobs row;
     the rest (papers, a receipt without a PO, a job not in the list) → its own line in Today */
  var loose = needs.filter(function(n){ return !(jobNeed(n) && (tIds.indexOf(n.pid) >= 0 || jIds.indexOf(n.pid) >= 0)); });
  var pgN = pgNeedRows();   /* patch POGUARD: 🧾 Add the PO for your receipt */
  if (today.length || loose.length || pgN.length) out.push(h('section', { class: 'card today', 'data-today-card': '1' }, [h('h2', { text: t('today') })]
    .concat(today.map(function(x){ return todayCard(x, needs.filter(function(n){ return jobNeed(n) && n.pid === x.id; }).map(function(n){ return needRow(n, true); })); }))
    .concat(today.length ? [] : [h('div', { class: 'muted', text: t('noToday') })])
    .concat(loose.length || pgN.length ? [h('div', { class: 'ss-needs', 'data-needs': '1' }, pgN.concat(loose.map(function(n){ return needRow(n); })))] : [])));
  var tmc = tomorrowCard(); if (tmc) out.push(tmc);   /* patch SCHEDREVIEW: the evening reminder is this portal notice now */
  var G = jobGroups(v.jobs || []), cur = G.now.concat(G.next);
  out.push(s3Top());   /* patch SUBSIMPLE3: ➕ I'm working at a job not listed · 📅 My schedule · 💵 My pay & invoices */
  out.push(h('section', { class: 'card myjobs', 'data-myjobs': '1' }, [h('h2', { text: t('ssMyJobs') + (cur.length ? ' (' + cur.length + ')' : '') })]
    .concat(cur.length ? cur.map(myJobRow) : [h('div', { class: 'empty', text: t('noJobs') })])
    .concat(G.done.length ? [h('div', { class: 'ss-doneh', 'data-jobs-done': String(G.done.length), text: t('jobsDone') + ' (' + G.done.length + ')' })].concat(G.done.map(myJobRow)) : [])));
  var pm = cur[0] ? cur[0].pm : (v.jobs || [])[0] && v.jobs[0].pm;
  out.push(contactCard(pm && pm.name && pm.name !== 'GrayCo office' ? t('pm') : t('office'), pm ? pm.name : t('office'), pm ? pm.phone : OFFICE, pm ? pm.email : 'office@grayco-cs.com'));
  if (HOME && HOME.bids && HOME.bids.state === 'approved') out.push(bidSiteCard());   /* patch SUBREVIEW: the bid site, already signed in */
  return out;
}
/* patch SUBREVIEW (owner 12/14): 2. an expired COI on an active job — no new dates and pay on hold until a current one is on file;
   7. a job where GrayCo needs a signed lien waiver with each payment. Their own jobs only (the server's holds). */
function holdCard(){
  var hd = (HOME && HOME.holds) || {}, es = LANG === 'es', kids = [];
  if (hd.coi && hd.coi.held) kids.push(h('div', { 'data-hold': 'coi', style: 'background:#FEE2E2;border:2px solid #DC2626;color:#7F1D1D;border-radius:12px;padding:12px 14px;margin-bottom:8px' }, [
    h('b', { text: es ? '⛔ Su certificado de seguro (COI) venció el ' + dt(hd.coi.exp) : '⛔ Your insurance certificate (COI) expired on ' + dt(hd.coi.exp) }),
    h('div', { style: 'margin-top:4px', text: es ? 'Mientras tanto no se pueden poner fechas nuevas y sus pagos están en espera' + (hd.coi.jobs && hd.coi.jobs.length ? ' (' + hd.coi.jobs.join(', ') + ')' : '') + '. Suba el certificado vigente en Papeles; GrayCo lo confirma y todo sigue.' : 'Until a current certificate is on file, new schedule dates are on hold and your pay is on hold' + (hd.coi.jobs && hd.coi.jobs.length ? ' (' + hd.coi.jobs.join(', ') + ')' : '') + '. Upload the current certificate under Papers — once GrayCo confirms it, everything goes on.' })]));
  (hd.lien || []).forEach(function(j){ kids.push(h('div', { 'data-hold': 'lien', style: 'background:#FEF3C7;border:1px solid #D97706;color:#78350F;border-radius:12px;padding:10px 14px;margin-bottom:8px' }, [
    h('b', { text: (es ? '📝 Exención de gravamen requerida — ' : '📝 Lien waiver required — ') + (j.job || '') }),
    h('div', { style: 'margin-top:4px', text: es ? 'En este trabajo cada pago espera su exención de gravamen firmada. Fírmela aquí en su portal (✍️ Para firmar) cuando aparezca.' : 'On this job each payment waits for your signed lien waiver. Sign it here in your portal (✍️ To sign) when it shows up.' })])); });
  return kids.length ? h('section', { class: 'card', 'data-holds': '1' }, kids) : null;
}
/* patch DAVIS (owner 12/23): 🏛 Davis-Bacon certified payroll — its own files, loaded only when GrayCo opened a week for this sub */
var DV = null, dvLoad = null;
function dvCard(what){
  var d = HOME && HOME.davis; if (!d || !((d.open || []).length + (d.rest || []).length + (d.hold || []).length)) return null;
  if (DV) return DV[what]();
  if (!dvLoad) dvLoad = ['/davisbacon-core.js', '/davisbacon-sub.js'].reduce(function(p, src){ return p.then(function(){ return new Promise(function(ok, bad){ var x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = bad; document.head.appendChild(x); }); }); }, Promise.resolve())
    .then(function(){ DV = window.GCDavisSub({ h: h, api: api, sheet: sheet, makePad: makePad, field: field, toast: toast, busy: busy, readFile: readFile, picker: picker, lang: function(){ return LANG; }, home: function(){ return HOME; }, reload: reloadHome }); if (!JOB) draw(); }, function(){ dvLoad = null; });
  return what === 'card' ? card(LANG === 'es' ? 'Nómina certificada' : 'Certified payroll', [h('div', { class: 'muted', text: '…' })]) : null;
}
function bidSiteCard(){
  var es = LANG === 'es', msg = h('div', { class: 'muted', style: 'margin-top:6px' });
  var b = h('button', { type: 'button', class: 'btn', 'data-bids-open': '1', text: es ? '🏗 Abrir el sitio de licitaciones (ya con su sesión)' : '🏗 Open the bid site (already signed in)', on: { click: function(){
    b.disabled = true; msg.textContent = '';
    api('p-bids-open', {}).then(function(r){ if (r && r.url) location.href = r.url; else b.disabled = false; }, function(e){ b.disabled = false; msg.textContent = (e && e.message) || t('failed'); });
  } } });
  return h('section', { class: 'card', 'data-bids-card': '1' }, [h('div', { class: 'muted', text: es ? 'Licitaciones: el mismo correo y contraseña en bids.grayco-cs.com.' : 'Bidding: the same e-mail and password work on bids.grayco-cs.com.' }), b, msg]);
}
function jobGroups(list){
  var today = todayYmd(), G = { now: [], next: [], done: [] };
  list.forEach(function(j){ var st = String(j.status || '').toLowerCase();
    if (/complete|done|closed|finished|paid/.test(st) || (j.end && j.end < today && (j.pct || 0) >= 100)) G.done.push(j);
    else if ((j.start && j.start <= today) || (j.pct || 0) > 0 || /progress|active|started|working/.test(st)) G.now.push(j);
    else G.next.push(j); });
  return G;
}
function jobRowPo(j){ var row = jobRow(j); if (!j.po) return row; return h('div', { class: 'jobrow-po' }, [row, h('div', { class: 'muted', style: 'margin:2px 0 8px 4px' }, [poRow(j.po), ' ', h('span', { text: t('poHint') })])]); }
function jobsTab(){ return [card(t('yourJobs'), (HOME.jobs || []).length ? HOME.jobs.map(jobRow) : [h('div', { class: 'empty', text: t('noJobs') })])]; }

/* ── PAY ── */
function invRow(x){
  var st = x.state === 'paid' ? t('stPaid') : x.state === 'approved' ? (x.payDate ? t('stScheduled') : t('stApproved')) : x.state === 'declined' ? t('stDeclined') : x.state === 'void' ? t('stVoid') : t('stSubmitted');
  var steps = ['submitted', 'approved', 'scheduled', 'paid'], at = x.state === 'paid' ? 3 : x.state === 'approved' ? (x.payDate ? 2 : 1) : 0;
  var bar = h('ol', { class: 'track', 'aria-label': st }, steps.map(function(k, i){ return h('li', { class: i <= at ? 'on' : '' }, [h('span', { text: t(k === 'submitted' ? 'stSubmitted' : k === 'approved' ? 'stApproved' : k === 'scheduled' ? 'stScheduled' : 'stPaid') })]); }));
  var when = x.state === 'paid' ? (x.byCheck ? t('payByCheck') + ', ' : t('paidOn') + ' ') + dt(x.paidDate) : x.payDate ? t(x.state === 'approved' ? 'payOn' : 'payExpect') + ' ' + dt(x.payDate) : dt(x.submitted);
  if (x.part && x.state !== 'paid') when = usd(x.part.amount) + ' ' + (x.part.byCheck ? t('payByCheck') + ', ' : t('paidOn') + ' ') + dt(x.part.date) + ' · ' + when;   /* patch PAYFULL: a part that is paid already */
  return h('div', { class: 'inv' }, [h('div', { class: 'row' }, [h('span', null, [h('b', { text: usd(x.amount) }), ' ', h('span', { class: 'muted', text: [x.job, x.number ? '#' + x.number : '', x.po ? t('po') + ' ' + x.po : ''].filter(Boolean).join(' · ') })]), pill(st, x.state === 'paid' ? 'ok' : x.state === 'declined' ? 'due' : 'now')]),
    x.state !== 'declined' && x.state !== 'void' ? bar : null, h('div', { class: 'muted', text: when }), mkInvExtras(x)]);   /* patch SUBINVMAKE: ✍️ made here · ⬇️ PDF */
}
function payTab(){
  /* patch SUBSIMPLE: 💵 How to get paid (plain steps) → 📄 Upload an invoice · ⚡ Quick invoice ($300, this job) · ✍️ Make an invoice → money → their invoices */
  ssCss();
  var inv = HOME.invoices || [], has = (HOME.jobs || []).length, m = HOME.money || {};
  var steps = [t('ssStep1'), t('ssStep2'), t('ssStep3'), t('ssStep4')];
  return [h('section', { class: 'card ss-how', 'data-payhow': '1' }, [h('h2', { text: t('ssHowPaid') }), h('ol', { class: 'ss-steps' }, steps.map(function(x){ return h('li', { text: x }); })),
      h('div', { class: 'muted' }, [t('ssOrEmail') + ' ', h('a', { href: 'mailto:invoices@grayco-cs.com', text: 'invoices@grayco-cs.com' })])]),
    has ? h('section', { class: 'card ss-paybtns', 'data-paybtns': '1' }, [
      h('button', { type: 'button', class: 'btn gold ss-big', id: 'payNewInv', text: t('ssUpload'), on: { click: function(){ invoiceSheet(null, { needFile: true }); } } }),
      h('div', { class: 'muted', text: t('ssUploadHint') }),
      h('button', { type: 'button', class: 'btn navy ss-big', id: 'payQuick', text: t('ssQuick'), on: { click: function(){ quickInvoiceSheet(null); } } }),
      h('div', { class: 'muted', text: t('ssQuickHint') }),
      mkButton(null, 'payMakeInv')]) : h('section', { class: 'card ss-paybtns', 'data-paybtns': '1' }, [h('div', { class: 'empty', text: t('noJobs') }),
      h('button', { type: 'button', class: 'btn gold ss-big', id: 'payNewInv', text: t('ssUpload'), on: { click: function(){ invoiceSheet(null, { needFile: true }); } } }),
      h('div', { class: 'muted', text: t('invOtherHow') })]),   /* patch SUBINVJOB: no job listed yet → they can still send the invoice */
    dvCard('hold'),   /* patch DAVIS: a bill that waits for a week's certified payroll */
    card(t('money'), [h('div', { class: 'money3' }, [
      h('div', null, [h('span', { class: 'muted', text: t('submitted') }), h('b', { text: usd(m.submitted) })]),
      h('div', null, [h('span', { class: 'muted', text: t('approvedM') }), h('b', { text: usd(m.approved) })]),
      h('div', null, [h('span', { class: 'muted', text: t('paidMonth') }), h('b', { text: usd(m.paidMonth) })])])]),
    card(t('invoices'), inv.length ? inv.map(invRow) : [h('div', { class: 'empty', text: t('noInvoices') })]), pgCard()];   /* patch POGUARD */
}
function invoiceSheet(pid, opt){
  opt = opt || {};
  var jobs = HOME.jobs || [];
  var sel = h('select', { class: 'inp', id: 'invJob' }, jobs.map(function(j){ return h('option', { value: j.id, text: j.name }); }).concat([h('option', { value: '__other', text: t('invOtherJob') })]));   /* patch SUBINVJOB */
  if (pid) sel.value = pid; else if (!jobs.length) sel.value = '__other';
  var oAddr = h('input', { class: 'inp', id: 'invOtherAddr', autocomplete: 'off', placeholder: t('invOtherAddrPh') }), oName = h('input', { class: 'inp', id: 'invOtherName', placeholder: t('invOtherNamePh') });
  var oBox = h('div', { id: 'invOtherBox', class: 'card', style: 'display:none;margin:6px 0' }, [h('div', { class: 'how', text: t('invOtherHow') }), field(t('invOtherAddr'), oAddr), field(t('invOtherName'), oName)]);
  function isOther(){ return sel.value === '__other'; }
  var scopeSel = h('select', { class: 'inp', id: 'invFor' }, [h('option', { value: '', text: t('whole') })]);
  function fillScopes(){
    scopeSel.innerHTML = ''; scopeSel.appendChild(h('option', { value: '', text: t('whole') }));
    var js = JOB && JOB.job && JOB.job.id === sel.value ? JOB : null;
    if (js) js.scopes.concat(js.cos).forEach(function(x){ scopeSel.appendChild(h('option', { value: x.id, text: x.title })); });
    poBox.value = js ? js.job.po : '';
    oBox.style.display = isOther() ? '' : 'none'; scopeSel.parentNode && (scopeSel.parentNode.style.display = isOther() ? 'none' : ''); poBox.readOnly = !isOther(); if (isOther()) poBox.value = '';   /* patch SUBINVJOB */
  }
  var amt = h('input', { class: 'inp', id: 'invAmt', type: 'number', inputmode: 'decimal', min: '0', step: '0.01' });
  var num = h('input', { class: 'inp', id: 'invNum' });
  var poBox = h('input', { class: 'inp', id: 'invPo', readonly: true });
  var note = h('input', { class: 'inp', id: 'invNote' });
  var file = null, fname = h('span', { class: 'muted', text: '' });
  var pick = h('button', { type: 'button', class: 'btn', id: 'invPick', text: t('invAttach'), on: { click: function(){ picker('application/pdf,image/*', false, function(fs){ file = fs[0] || null; if (file && file.size > BIG_MAX) { toast(t('tooBig15'), true); file = null; } fname.textContent = file ? file.name + ' (' + Math.max(1, Math.round(file.size / 1024)) + ' KB)' : ''; }); } } });   /* patch SUBPORTAL3 */
  var go = h('button', { type: 'button', class: 'btn gold', id: 'invSend', text: t('send') });
  sel.addEventListener('change', fillScopes);
  var sh = sheet(opt.needFile ? t('ssUpload') : t('newInvoice'), [h('div', { class: 'how', text: t('payRule') }), field(t('jobs'), sel), oBox, field(t('againstScope'), scopeSel), field(t('amount'), amt), field(t('invNum'), num), field(t('po'), poBox), field(t('invNote'), note), h('div', { class: 'muted', text: t('invAttachHow') }), h('div', { class: 'row inv-attach' }, [pick, fname]), go]);
  fillScopes();
  go.addEventListener('click', function(){
    if (opt.needFile && !file) { toast(t('ssNeedFile'), true); return; }   /* patch SUBSIMPLE: 📄 Upload an invoice = a file */
    var other = isOther();   /* patch SUBINVJOB: a job they are not listed on yet — the street address, the file; GrayCo matches it and adds them */
    if (other && oAddr.value.replace(/[^A-Za-z0-9]/g, '').length < 6) { toast(t('invOtherNeedAddr'), true); oAddr.focus(); return; }
    if (other && !file) { toast(t('ssNeedFile'), true); return; }
    busy(go, true);
    (file ? invoiceUpload(file, other ? null : sel.value) : Promise.resolve(null)).then(function(u){
      if (other) return api('p-invoice', { otherJob: true, jobAddr: oAddr.value, jobName: oName.value, po: poBox.value, amount: amt.value, invNum: num.value, note: note.value, uploadId: u ? u.id : undefined });
      return api('p-invoice', { projectId: sel.value, amount: amt.value, invNum: num.value, note: note.value, scopeId: scopeSel.value, uploadId: u ? u.id : undefined });
    }).then(function(r){ sh.close(); toast(r.notOnJob ? t('invOtherSent') : t('saved') + (r.payDate ? ' · ' + t('payExpect') + ' ' + dt(r.payDate) : '')); reloadHome(); if (JOB && !r.notOnJob) openJob(JOB.job.id, 'invoices'); }, function(e){ busy(go, false); toast(e.message, true); });
  });
}

/* ── patch SUBINVMAKE (owner 11/13: "on subs portal make where they can manually enter an invoice if they don't have an invoice
   app — make it very simple for them, just enter the line items, make them write a description and it'll make a total for them
   from the line items, then it will make an invoice in our own system for them") ──
   ✍️ Make an invoice next to 🧾 Send an invoice (job page → Invoices, and Pay). The job is preselected (name, address, PO — read
   only); date = today; their own invoice # optional (else the server numbers it SUB-<code>-<seq>). Lines: a description (required),
   qty (1), price → the line total and the TOTAL, live. 👁 Preview asks the server (it adds the lines up again, checks the photo rule
   and what is left on their agreement, and shows the number) → 📨 Send invoice. The server makes the PDF and sends it down the same
   road as an uploaded invoice (p-invoice-make → gc_sub_event 'invoice'). A draft is kept on this device until it is sent. */
Object.assign(L.en, { mkBtn: '✍️ Make an invoice', mkHint: 'No invoice app? Type your work below — we add it up and make the invoice for you.', mkTitle: '✍️ Make an invoice',
  mkJob: 'Job', mkAddr: 'Address', mkDate: 'Invoice date', mkNum: 'Your invoice # (optional)', mkNumPh: 'Leave blank — we number it for you', mkLines: 'What you did',
  mkDesc: 'Description', mkDescPh: 'What work is this? e.g. Hang drywall — kitchen', mkQty: 'Qty', mkPrice: 'Price (each)', mkLineTotal: 'Line total', mkAdd: '+ Add line', mkDel: 'Remove line',
  mkTotal: 'TOTAL', mkNote: 'Note (optional)', mkPreview: '👁 Preview', mkEdit: '‹ Edit', mkSend: '📨 Send invoice', mkSent: 'Invoice sent to GrayCo',
  mkDescNeed: 'Write what this line is for (at least 3 letters).', mkPriceNeed: 'Enter the price — the line total must be more than $0.', mkNeedLine: 'Add at least one line.',
  mkTooMany: 'At most 50 lines on one invoice.', mkFrom: 'From', mkBill: 'Bill to', mkNumAuto: '(we number it)', mkOver: 'This is more than what is left on your agreement for this job: {left} left of {agreement}.',
  mkOverOk: 'Send it anyway — my PM will look at it', mkPhotos: 'Before you can send it:', mkMade: '✍️ Made in the portal', mkPdf: '⬇️ PDF', mkDraft: 'Your draft was kept on this phone.',
  mkLeft: 'Left on your agreement: {left} of {agreement}', mkChecking: 'Checking…', mkFor: 'For' });
Object.assign(L.es, { mkBtn: '✍️ Hacer una factura', mkHint: '¿No tiene app de facturas? Escriba su trabajo abajo — nosotros sumamos y hacemos la factura por usted.', mkTitle: '✍️ Hacer una factura',
  mkJob: 'Trabajo', mkAddr: 'Dirección', mkDate: 'Fecha de la factura', mkNum: 'Su factura # (opcional)', mkNumPh: 'Déjelo en blanco — nosotros le ponemos número', mkLines: 'Lo que hizo',
  mkDesc: 'Descripción', mkDescPh: '¿Qué trabajo es? ej. Colgar drywall — cocina', mkQty: 'Cant.', mkPrice: 'Precio (c/u)', mkLineTotal: 'Total de la línea', mkAdd: '+ Agregar línea', mkDel: 'Quitar línea',
  mkTotal: 'TOTAL', mkNote: 'Nota (opcional)', mkPreview: '👁 Vista previa', mkEdit: '‹ Editar', mkSend: '📨 Enviar factura', mkSent: 'Factura enviada a GrayCo',
  mkDescNeed: 'Escriba para qué es esta línea (al menos 3 letras).', mkPriceNeed: 'Escriba el precio — el total de la línea debe ser mayor que $0.', mkNeedLine: 'Agregue al menos una línea.',
  mkTooMany: 'Como máximo 50 líneas en una factura.', mkFrom: 'De', mkBill: 'Facturar a', mkNumAuto: '(nosotros le ponemos número)', mkOver: 'Esto es más de lo que queda en su acuerdo para este trabajo: quedan {left} de {agreement}.',
  mkOverOk: 'Enviarla de todos modos — mi PM la revisará', mkPhotos: 'Antes de poder enviarla:', mkMade: '✍️ Hecha en el portal', mkPdf: '⬇️ PDF', mkDraft: 'Su borrador se guardó en este teléfono.',
  mkLeft: 'Queda en su acuerdo: {left} de {agreement}', mkChecking: 'Revisando…', mkFor: 'Por' });
var MK_MAX = 50;
function mkCss(){
  if (document.getElementById('mk-css')) return;
  var st = document.createElement('style'); st.id = 'mk-css';
  st.textContent = '.mk-line{border:1px solid var(--edge,#E2DCCD);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;background:#fff}' +
    '.mk-line.bad{border-color:#B42318;background:#FFF5F4}.mk-nums{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,1.3fr) auto;gap:8px;align-items:end}' +
    '.mk-nums label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mute,#55626F)}.mk-amt{font-weight:700;font-size:16px;min-height:48px;display:flex;align-items:center;justify-content:flex-end;color:var(--ink,#14202E)}' +
    '.mk-err{color:#B42318;font-size:13px;font-weight:600}.mk-total{display:flex;justify-content:space-between;align-items:center;background:var(--navy,#0F1D2F);color:#fff;border-radius:10px;padding:14px;font-size:20px;font-weight:800}' +
    '.mk-total b{color:var(--gold,#D4A017);font-size:24px}.mk-job{background:var(--goldBg,#FCF0CF);border-radius:10px;padding:10px 12px;line-height:1.5;font-size:14px}.mk-del{min-width:44px}' +
    '.mk-prev table{width:100%;border-collapse:collapse;font-size:14px}.mk-prev td,.mk-prev th{padding:6px 4px;border-bottom:1px solid var(--rule,#EFEAE0);text-align:left;vertical-align:top}.mk-prev .r{text-align:right;white-space:nowrap}' +
    '.mk-warn{background:#FEF3C7;color:#92400E;border-radius:10px;padding:10px 12px;font-size:14px;display:flex;flex-direction:column;gap:8px}.mk-badge{display:inline-block;background:var(--goldBg,#FCF0CF);color:var(--goldDk,#8A5A00);border-radius:999px;padding:2px 8px;font-size:12px;font-weight:700}' +
    '@media (max-width:380px){.mk-nums{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.mk-amt{justify-content:flex-start}}';
  document.head.appendChild(st);
}
function mkButton(pid, id){ return h('div', { class: 'mk-wrap', style: 'display:flex;flex-direction:column;gap:4px' }, [h('button', { type: 'button', class: 'btn navy', id: id, text: t('mkBtn'), on: { click: function(){ makeInvoiceSheet(pid); } } }), h('div', { class: 'muted', text: t('mkHint') })]); }
function mkInvExtras(x){
  if (!x || (!x.made && !x.file)) return null;
  var kids = [];
  if (x.made) kids.push(h('span', { class: 'mk-badge', 'data-mk-made': x.id, text: t('mkMade') }));
  if (x.file) { var b = h('button', { type: 'button', class: 'btn sm', 'data-mk-pdf': x.id, text: t('mkPdf'), on: { click: function(){
    var app = window.GCAppOpen && window.GCAppOpen.app(), w = null; if (!app) try { w = window.open('', '_blank'); } catch (e) {}   /* patch PORTALTAPS: never a blank window in the installed app */
    busy(b, true);
    api('p-invoice-pdf', { id: x.id }).then(function(r){ busy(b, false); if (app) { window.GCAppOpen.sheet(r.url, t('mkPdf')); return; } if (w) { try { w.location = r.url; return; } catch (e) {} } var a = h('a', { href: r.url, target: '_blank', rel: 'noopener' }); document.body.appendChild(a); a.click(); a.remove(); },
      function(e){ busy(b, false); if (w) try { w.close(); } catch (x2) {} toast(e.message, true); }); } } }); kids.push(b); }
  return h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, kids);
}
function mkR2(n){ return Math.round((Number(n) || 0) * 100) / 100; }
function mkNum(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; }
function mkLetters(v){ return String(v || '').replace(/[^A-Za-zÀ-ɏ]/g, '').length; }
function mkDraftKey(pid){ return 'gc_sub_invdraft_' + pid; }
function mkDraftGet(pid){ try { var v = JSON.parse(localStorage.getItem(mkDraftKey(pid)) || 'null'); return v && Array.isArray(v.lines) ? v : null; } catch (e) { return null; } }
function mkDraftPut(pid, v){ try { localStorage.setItem(mkDraftKey(pid), JSON.stringify(v)); } catch (e) {} }
function mkDraftDrop(pid){ try { localStorage.removeItem(mkDraftKey(pid)); } catch (e) {} }
function makeInvoiceSheet(pid0){
  mkCss();
  var jobs = HOME.jobs || [];
  var pid = pid0 || (jobs[0] && jobs[0].id) || '';
  if (!pid) return;
  var lines = [], restored = false, preview = null;
  var form = h('div', { class: 'mk-form', style: 'display:flex;flex-direction:column;gap:12px' });
  var pv = h('div', { class: 'mk-prev', style: 'display:none;flex-direction:column;gap:12px' });
  var sh = sheet(t('mkTitle'), [form, pv]);
  sh.el.classList.add('mk-sheet');
  var jobSel = null;
  if (!pid0 && jobs.length > 1) {
    jobSel = h('select', { class: 'inp', id: 'mkJobPick' }, jobs.map(function(j){ return h('option', { value: j.id, text: j.name }); }));
    jobSel.value = pid;
    jobSel.addEventListener('change', function(){ pid = jobSel.value; load(); });
  }
  var jobBox = h('div', { class: 'mk-job', id: 'mkJobInfo' });
  var date = h('input', { class: 'inp', id: 'mkDate', type: 'date' });
  var num = h('input', { class: 'inp', id: 'mkNum', maxlength: '40', placeholder: t('mkNumPh'), autocomplete: 'off' });
  var scopeSel = h('select', { class: 'inp', id: 'mkFor' });
  var scopeFld = field(t('mkFor'), scopeSel);
  var note = h('textarea', { class: 'inp', id: 'mkNote', rows: '2', maxlength: '500' });
  var list = h('div', { id: 'mkLines', style: 'display:flex;flex-direction:column;gap:10px' });
  var add = h('button', { type: 'button', class: 'btn', id: 'mkAdd', text: t('mkAdd') });
  var totalB = h('b', { id: 'mkTotal', text: usd(0) });
  var photoBox = h('div', { id: 'mkPhotoRule' });
  var errTop = h('div', { class: 'mk-err', id: 'mkErr', role: 'alert' });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'mkPreview', text: t('mkPreview') });
  [h('div', { class: 'how', text: t('mkHint') }), jobSel ? field(t('mkJob'), jobSel) : null, jobBox, photoBox, field(t('mkDate'), date), field(t('mkNum'), num), scopeFld,
    h('h3', { style: 'margin:4px 0 0', text: t('mkLines') }), list, add, h('div', { class: 'mk-total' }, [h('span', { text: t('mkTotal') }), totalB]), field(t('mkNote'), note), errTop, go]
    .forEach(function(k){ if (k) form.appendChild(k); });
  function job(){ return jobs.filter(function(j){ return j.id === pid; })[0] || {}; }
  function jobState(){ return JOB && JOB.job && JOB.job.id === pid ? JOB : null; }
  function paintJob(){
    var j = job(), js = jobState();
    jobBox.innerHTML = '';
    jobBox.appendChild(h('div', null, [h('b', { 'data-mk-name': '', text: (js ? js.job.name : j.name) || '' })]));
    var addr = (js ? js.job.address : j.address) || '', po = (js ? js.job.po : j.po) || '';
    if (addr) jobBox.appendChild(h('div', { 'data-mk-addr': '', text: t('mkAddr') + ': ' + addr }));
    if (po) jobBox.appendChild(h('div', { 'data-mk-po': '', text: t('po') + ' ' + po }));
    photoBox.innerHTML = '';
    var pr = js && js.photoRule;
    if (pr && !pr.invoiceOk) photoBox.appendChild(h('div', { class: 'mk-warn' }, [h('b', { text: t('mkPhotos') }), h('span', { text: pr.message || t('photoRule', { have: pr.have, need: pr.need }) }),
      h('button', { type: 'button', class: 'btn', text: t('addPhotos'), on: { click: function(){ addPhotos(pid); } } })]));
    scopeSel.innerHTML = ''; scopeSel.appendChild(h('option', { value: '', text: t('whole') }));
    var sc = js ? (js.scopes || []).concat(js.cos || []) : [];
    sc.forEach(function(x){ scopeSel.appendChild(h('option', { value: x.id, text: x.title })); });
    scopeFld.style.display = sc.length ? '' : 'none';
  }
  function lineEl(l){
    var d = h('textarea', { class: 'inp', rows: '2', 'data-mk-desc': '', 'aria-label': t('mkDesc'), placeholder: t('mkDescPh'), maxlength: '300' }); d.value = l.desc || '';
    var q = h('input', { class: 'inp', 'data-mk-qty': '', type: 'number', inputmode: 'decimal', min: '0', step: 'any', 'aria-label': t('mkQty') }); q.value = l.qty == null ? '1' : l.qty;
    var p = h('input', { class: 'inp', 'data-mk-price': '', type: 'number', inputmode: 'decimal', min: '0', step: '0.01', 'aria-label': t('mkPrice'), placeholder: '0.00' }); p.value = l.price == null ? '' : l.price;
    var amt = h('span', { class: 'mk-amt', 'data-mk-amt': '' });
    var err = h('div', { class: 'mk-err', 'data-mk-err': '' });
    var del = h('button', { type: 'button', class: 'btn mk-del', 'data-mk-del': '', 'aria-label': t('mkDel'), title: t('mkDel'), text: '✕' });
    var box = h('div', { class: 'mk-line', 'data-mk-line': '' }, [h('label', { class: 'fld' }, [h('span', { text: t('mkDesc') + ' *' }), d]),
      h('div', { class: 'mk-nums' }, [h('label', null, [t('mkQty'), q]), h('label', null, [t('mkPrice'), p]), h('label', null, [t('mkLineTotal'), amt]), del]), err]);
    l.el = box; l.d = d; l.q = q; l.p = p; l.amt = amt; l.err = err; l.delB = del;
    [d, q, p].forEach(function(x){ x.addEventListener('input', function(){ read(l); if (l.tried) check(l); recalc(); save(); }); });
    d.addEventListener('blur', function(){ if (d.value.trim() || l.tried) { l.tried = true; check(l); } });
    del.addEventListener('click', function(){ if (lines.length < 2) return; lines.splice(lines.indexOf(l), 1); box.remove(); recalc(); save(); });
    return box;
  }
  function read(l){ l.desc = l.d.value; l.qty = l.q.value; l.price = l.p.value; }
  function lineTotal(l){ var q = String(l.qty == null ? '' : l.qty).trim() === '' ? 1 : mkNum(l.qty), p = mkNum(l.price); return isNaN(q) || isNaN(p) ? NaN : mkR2(q * p); }
  function blank(l){ return !String(l.desc || '').trim() && String(l.price == null ? '' : l.price).trim() === ''; }
  function check(l){
    var bad = '';
    if (mkLetters(l.desc) < 3) bad = t('mkDescNeed');
    else { var lt = lineTotal(l); if (!(lt > 0)) bad = t('mkPriceNeed'); }
    l.err.textContent = bad; l.el.classList.toggle('bad', !!bad); l.d.setAttribute('aria-invalid', bad && mkLetters(l.desc) < 3 ? 'true' : 'false');
    return !bad;
  }
  function recalc(){
    var tot = 0;
    lines.forEach(function(l){ var lt = lineTotal(l); l.amt.textContent = isNaN(lt) ? '—' : usd(lt); if (lt > 0) tot = mkR2(tot + lt); l.delB.style.visibility = lines.length > 1 ? 'visible' : 'hidden'; });
    totalB.textContent = usd(tot); add.disabled = lines.length >= MK_MAX;
    return tot;
  }
  function addLine(l, focus){ if (lines.length >= MK_MAX) { toast(t('mkTooMany'), true); return; } l = l || { qty: '1' }; lines.push(l); list.appendChild(lineEl(l)); recalc(); if (focus) try { l.d.focus(); } catch (e) {} }
  function save(){ mkDraftPut(pid, { at: Date.now(), invNum: num.value, invDate: date.value, note: note.value, scopeId: scopeSel.value, lines: lines.map(function(l){ return { desc: l.desc || '', qty: l.qty == null ? '1' : l.qty, price: l.price == null ? '' : l.price }; }) }); }
  function load(){
    paintJob(); lines = []; list.innerHTML = ''; errTop.textContent = '';
    var d = mkDraftGet(pid);
    date.value = (d && d.invDate) || todayYmd(); num.value = (d && d.invNum) || ''; note.value = (d && d.note) || '';
    if (d && d.scopeId) scopeSel.value = d.scopeId;
    if (d && d.lines.length && d.lines.some(function(l){ return String(l.desc || '').trim() || String(l.price || '').trim(); })) { restored = true; d.lines.slice(0, MK_MAX).forEach(function(l){ addLine({ desc: l.desc, qty: l.qty, price: l.price }); }); toast(t('mkDraft')); }
    else addLine({ qty: '1' });
  }
  [num, date, note, scopeSel].forEach(function(x){ x.addEventListener('input', save); x.addEventListener('change', save); });
  add.addEventListener('click', function(){ addLine({ qty: '1' }, true); save(); });
  function payload(op, okOver){
    var use = lines.filter(function(l){ return !(blank(l) && lines.length > 1); });
    return { projectId: pid, op: op, okOver: okOver === true, lang: LANG, invNum: num.value.trim(), invDate: date.value, note: note.value.trim(), scopeId: scopeSel.value,
      lines: use.map(function(l){ return { desc: String(l.desc || '').trim(), qty: String(l.qty == null ? '' : l.qty).trim() === '' ? 1 : mkNum(l.qty), price: mkNum(l.price) }; }),
      total: use.reduce(function(t2, l){ var lt = lineTotal(l); return lt > 0 ? mkR2(t2 + lt) : t2; }, 0) };
  }
  go.addEventListener('click', function(){
    errTop.textContent = '';
    lines.forEach(read);
    var use = lines.filter(function(l){ return !(blank(l) && lines.length > 1); });
    if (!use.length) { errTop.textContent = t('mkNeedLine'); return; }
    var firstBad = null;
    use.forEach(function(l){ l.tried = true; if (!check(l) && !firstBad) firstBad = l; });
    lines.filter(function(l){ return use.indexOf(l) < 0; }).forEach(function(l){ l.err.textContent = ''; l.el.classList.remove('bad'); });
    if (firstBad) { errTop.textContent = firstBad.err.textContent; try { firstBad.el.scrollIntoView({ block: 'center' }); firstBad.d.focus(); } catch (e) {} return; }
    busy(go, true);
    api('p-invoice-make', payload('check')).then(function(r){ busy(go, false); preview = r; showPreview(r); }, function(e){ busy(go, false); errTop.textContent = e.message; toast(e.message, true); });
  });
  function showPreview(r){
    pv.innerHTML = '';
    var j = r.job || {};
    pv.appendChild(h('div', { class: 'mk-job' }, [h('div', null, [h('b', { text: t('mkFrom') + ': ' }), h('span', { text: r.from })]), h('div', { 'data-mk-billto': '' }, [h('b', { text: t('mkBill') + ': ' }), h('span', { text: r.billTo })]),
      h('div', null, [h('b', { text: t('mkJob') + ': ' }), h('span', { text: j.name + (j.address ? ' · ' + j.address : '') })]), j.po ? h('div', null, [h('b', { text: t('po') + ' ' }), h('span', { text: j.po })]) : null,
      h('div', null, [h('b', { text: '# ' }), h('span', { 'data-mk-number': '', text: r.number }), r.ownNumber ? null : h('span', { class: 'muted', text: ' ' + t('mkNumAuto') }), h('span', { text: ' · ' + dt(r.date) })])]));
    pv.appendChild(h('table', null, [h('thead', null, [h('tr', null, [h('th', { text: t('mkDesc') }), h('th', { class: 'r', text: t('mkQty') }), h('th', { class: 'r', text: t('mkPrice') }), h('th', { class: 'r', text: t('mkLineTotal') })])]),
      h('tbody', null, r.lines.map(function(l){ return h('tr', { 'data-mk-pline': '' }, [h('td', { text: l.desc }), h('td', { class: 'r', text: String(l.qty) }), h('td', { class: 'r', text: usd(l.price) }), h('td', { class: 'r', text: usd(l.amount) })]); }))]));
    pv.appendChild(h('div', { class: 'mk-total' }, [h('span', { text: t('mkTotal') }), h('b', { id: 'mkPvTotal', text: usd(r.total) })]));
    if (note.value.trim()) pv.appendChild(h('div', { class: 'muted', text: t('mkNote').replace(/ \(.*\)$/, '') + ': ' + note.value.trim() }));
    var send = h('button', { type: 'button', class: 'btn gold', id: 'mkSend', text: t('mkSend') });
    var ag = r.agreement, overBox = null;
    if (ag && ag.over) {
      overBox = h('input', { type: 'checkbox', id: 'mkOver' });
      pv.appendChild(h('div', { class: 'mk-warn', id: 'mkOverWarn' }, [h('span', { text: t('mkOver', { left: usd(Math.max(0, ag.left)), agreement: usd(ag.agreement) }) }), h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:700' }, [overBox, t('mkOverOk')])]));
      send.disabled = true; overBox.addEventListener('change', function(){ send.disabled = !overBox.checked || !r.photos.ok; });
    } else if (ag) pv.appendChild(h('div', { class: 'muted', id: 'mkLeft', text: t('mkLeft', { left: usd(ag.left), agreement: usd(ag.agreement) }) }));
    if (r.photos && !r.photos.ok) { send.disabled = true; pv.appendChild(h('div', { class: 'mk-warn', id: 'mkPvPhotos' }, [h('b', { text: t('mkPhotos') }), h('span', { text: r.photos.message || t('photoRule', { have: r.photos.have, need: r.photos.need }) }), h('button', { type: 'button', class: 'btn', text: t('addPhotos'), on: { click: function(){ addPhotos(pid); } } })])); }
    var back = h('button', { type: 'button', class: 'btn', id: 'mkEdit', text: t('mkEdit'), on: { click: function(){ pv.style.display = 'none'; form.style.display = 'flex'; } } });
    pv.appendChild(h('div', { class: 'btns', style: 'display:grid;grid-template-columns:1fr 2fr;gap:8px' }, [back, send]));
    send.addEventListener('click', function(){
      busy(send, true);
      api('p-invoice-make', payload('send', overBox ? overBox.checked : false)).then(function(x){
        mkDraftDrop(pid); sh.close(); toast(t('mkSent') + ' · #' + x.number + (x.payDate ? ' · ' + t('payExpect') + ' ' + dt(x.payDate) : '')); reloadHome(); if (JOB) openJob(JOB.job.id, 'invoices');
      }, function(e){ busy(send, false); toast(e.message, true); });
    });
    form.style.display = 'none'; pv.style.display = 'flex';
    try { sh.el.querySelector('.sheet-body').scrollTop = 0; } catch (e) {}
  }
  load();
  return sh;
}

/* ── patch SUBSIMPLE (owner 11/20: "this portal should be very simple for them to use — see jobs, see schedule, see bids, see how to
   invoice"): five big tabs Jobs · Schedule · Bids · Pay · Papers. Jobs = ✍ To sign → MY JOBS (every job they are on, all open, all its
   info) → one "🔨 Jobs open for bids (N)" button (the list opens only when tapped). Pay = How to get paid → 📄 Upload an invoice ·
   ⚡ Quick invoice ("$300, this job" → a real sub invoice in the CRM, waiting for approval, + its PDF) · ✍️ Make an invoice.
   Bids: the bid itself is a PDF (required) AND the typed price (required); GrayCo's reader reads the PDF. ── */
Object.assign(L.en, { ssSched: 'Schedule', ssBids: 'Bids', ssMyJobs: '🏠 My jobs', ssToSign: '✍ To sign', ssSignCo: 'Change order', ssSignScope: 'Sub agreement', ssSignBtn: 'Review & sign ›', ssSignQ: 'you asked a question',
  ssPmL: 'Your PM', ssScopeL: 'Your scope', ssSigned: 'Signed ✓', ssNotSigned: 'To sign', ssDocsL: 'Plans & documents', ssDocsNone: 'No plans posted yet — tap 📄 Request plans on the job.', ssDocsLoading: 'Loading plans…',
  ssOpenJob: '📂 Everything on this job', ssMsgs: '💬 Messages', ssInvBtn: '💵 Invoice this job', ssBidBtn: '🔨 Jobs open for bids', ssBidHide: 'Hide jobs to bid', ssBidJoin: '🔨 Bid on GrayCo jobs',
  ssHowPaid: '💵 How to get paid', ssStep1: 'Pick your job.', ssStep2: 'Upload your invoice (PDF or a photo) — or tap ⚡ Quick invoice and just type the amount.', ssStep3: 'Invoices in by the Wednesday before a payday and approved by your project manager by 2 PM the next day, Thursday, are paid that payday. Otherwise: the next payday. Paydays are the 1st and the 15th; when a payday is a Thursday, both by 2 PM that Wednesday.', ssStep4: 'Watch it here: Submitted → Approved → Scheduled → Paid.',
  ssOrEmail: 'Or e-mail it to', ssUpload: '📄 Upload an invoice', ssUploadHint: 'Have an invoice already? Send the PDF or a photo of it.', ssQuick: '⚡ Quick invoice', ssQuickHint: 'No invoice? Type the amount (e.g. $300 for this job) — we make the invoice for you.',
  ssNeedFile: 'Pick your invoice file (PDF or a photo) first.', ssQiTitle: '⚡ Quick invoice', ssQiAmt: 'Amount ($)', ssQiNote: 'What it is for (optional)', ssQiNotePh: 'e.g. Drywall hang — 1st floor', ssQiSend: '📨 Send invoice',
  ssQiNeed: 'Type the amount — more than $0.', ssQiWork: 'Work on', ssQiDone: 'Invoice sent to GrayCo', ssQiKeep: 'Save this PDF for your records:', ssQiOk: 'Done',
  ssCurrent: 'Jobs I’m on', ssFinished: 'Finished jobs', ssComing: 'Coming up (next 60 days)', ssJobDates: 'Job dates', ssNoDates: 'No dates yet — your PM sets them.',
  ssBidPdf: 'Your bid — PDF (required)', ssBidPdfHint: 'Attach your bid as a PDF. We read it and compare it with the price you typed.', ssBidPdfHave: 'Your PDF bid is on file. Attach a new PDF if you change it.',
  ssBidPdfNeed: 'Attach your bid as a PDF — GrayCo needs a real bid, not just a number.', ssBidPdfOnly: 'Only PDF files — save your bid as a PDF and attach it.', ssBidPdfEmpty: 'That PDF is empty. Attach your real bid.', ssBidsTitle: '🔨 Jobs open for bids' });
Object.assign(L.es, { ssSched: 'Horario', ssBids: 'Ofertas', ssMyJobs: '🏠 Mis trabajos', ssToSign: '✍ Para firmar', ssSignCo: 'Orden de cambio', ssSignScope: 'Acuerdo de subcontrato', ssSignBtn: 'Revisar y firmar ›', ssSignQ: 'usted hizo una pregunta',
  ssPmL: 'Su gerente', ssScopeL: 'Su alcance', ssSigned: 'Firmado ✓', ssNotSigned: 'Para firmar', ssDocsL: 'Planos y documentos', ssDocsNone: 'Todavía no hay planos — toque 📄 Pedir planos en el trabajo.', ssDocsLoading: 'Cargando planos…',
  ssOpenJob: '📂 Todo de este trabajo', ssMsgs: '💬 Mensajes', ssInvBtn: '💵 Facturar este trabajo', ssBidBtn: '🔨 Trabajos para ofertar', ssBidHide: 'Ocultar trabajos para ofertar', ssBidJoin: '🔨 Ofertar en trabajos GrayCo',
  ssHowPaid: '💵 Cómo cobrar', ssStep1: 'Escoja su trabajo.', ssStep2: 'Suba su factura (PDF o una foto) — o toque ⚡ Factura rápida y solo escriba el monto.', ssStep3: 'Las facturas recibidas hasta el miércoles antes de un día de pago y aprobadas por su gerente de proyecto a más tardar a las 2 PM del día siguiente, jueves, se pagan ese día de pago. Las demás, el siguiente día de pago. Los días de pago son el 1 y el 15; si el día de pago cae en jueves, ambas cosas a más tardar a las 2 PM de ese miércoles.', ssStep4: 'Sígala aquí: Enviada → Aprobada → Programada → Pagada.',
  ssOrEmail: 'O envíela a', ssUpload: '📄 Subir una factura', ssUploadHint: '¿Ya tiene factura? Envíe el PDF o una foto.', ssQuick: '⚡ Factura rápida', ssQuickHint: '¿No tiene factura? Escriba el monto (ej. $300 por este trabajo) — nosotros hacemos la factura.',
  ssNeedFile: 'Primero escoja el archivo de su factura (PDF o foto).', ssQiTitle: '⚡ Factura rápida', ssQiAmt: 'Monto ($)', ssQiNote: 'Para qué es (opcional)', ssQiNotePh: 'ej. Colgar drywall — 1er piso', ssQiSend: '📨 Enviar factura',
  ssQiNeed: 'Escriba el monto — más de $0.', ssQiWork: 'Trabajo en', ssQiDone: 'Factura enviada a GrayCo', ssQiKeep: 'Guarde este PDF para sus registros:', ssQiOk: 'Listo',
  ssCurrent: 'Mis trabajos', ssFinished: 'Trabajos terminados', ssComing: 'Próximos 60 días', ssJobDates: 'Fechas de trabajos', ssNoDates: 'Sin fechas todavía — su gerente las pone.',
  ssBidPdf: 'Su oferta — PDF (obligatorio)', ssBidPdfHint: 'Adjunte su oferta en PDF. La leemos y la comparamos con el precio que escribió.', ssBidPdfHave: 'Su oferta en PDF está en archivo. Adjunte un PDF nuevo si la cambia.',
  ssBidPdfNeed: 'Adjunte su oferta en PDF — GrayCo necesita una oferta real, no solo un número.', ssBidPdfOnly: 'Solo archivos PDF — guarde su oferta como PDF y adjúntela.', ssBidPdfEmpty: 'Ese PDF está vacío. Adjunte su oferta real.', ssBidsTitle: '🔨 Trabajos para ofertar' });
function ssCss(){
  if (document.getElementById('ss-css')) return;
  var st = document.createElement('style'); st.id = 'ss-css';
  st.textContent = '.ss-big{min-height:56px;font-size:17px}.ss-steps{margin:0;padding-left:22px;display:flex;flex-direction:column;gap:6px;font-size:15px;line-height:1.4}' +
    '.myjob{border:1px solid var(--edge,#E2DCCD);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff}.myjob h3{margin:0;font-size:17px}' +
    '.myjob .kv{display:grid;grid-template-columns:96px 1fr;gap:4px 8px;font-size:14px;margin:0}.myjob .kv dt{color:var(--mute,#55626F)}.myjob .kv dd{margin:0;min-width:0;overflow-wrap:anywhere}' +
    '.myjob .acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.myjob .acts .btn{font-size:14px;padding:0 6px}.ss-scope{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:14px}' +
    '.tosign{border:2px solid var(--gold,#D4A017)}.tosign .need{font-weight:700}.tosign div.need{cursor:default}.tosign .chev{font-size:14px;white-space:nowrap;color:var(--goldDk,#8A5A00)}.ss-bidbtn{min-height:60px;font-size:18px;width:100%}.ss-doc{display:flex;gap:6px;align-items:center;font-size:14px}.ss-doc a{overflow-wrap:anywhere}' +
    '#tabs .in button{font-size:13px;padding:0 2px}' +
    /* patch SUBHOME2: the short My jobs rows, the lines folded into Today, the job page's head and sections */
    '.ssrow{display:flex;align-items:center;gap:10px;border-top:1px solid var(--rule,#ECE6D8);padding:10px 0;min-height:56px}.myjobs h2+.ssrow{border-top:0}' +
    '.ssrow .grow{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}.ssrow .grow b{font-size:16px}.ssrow .grow .muted{font-size:13px;overflow-wrap:anywhere}' +
    '.ssrow .tags{display:flex;gap:6px;flex-wrap:wrap}.ssrow .btn.sm{flex:0 0 auto;min-height:44px;padding:0 14px}' +
    '.ss-doneh{margin:12px 0 0;padding-top:10px;border-top:1px solid var(--rule,#ECE6D8);font-size:13px;font-weight:700;color:var(--mute,#55626F)}.ss-doneh+.ssrow{border-top:0}' +
    '.ss-needs{display:flex;flex-direction:column}.need.sm{min-height:44px;font-size:14px;padding:6px 0}.today .ss-needs .need:first-of-type{border-top:1px solid var(--rule,#ECE6D8)}' +
    '.ss-jhead{gap:8px}.ss-jhead .kv{display:grid;grid-template-columns:72px 1fr;gap:6px 8px;font-size:14px;margin:0;align-items:baseline}.ss-jhead .kv dt{color:var(--mute,#55626F)}.ss-jhead .kv dd{margin:0;min-width:0;overflow-wrap:anywhere}' +
    '.ss-sec{display:flex;flex-direction:column;gap:14px}.ss-sec>h2{margin:8px 2px 0;font-size:17px}' +
    '#jobCos,#jobPunch,#jobProgress,#jobInfo,[data-sec-id]{scroll-margin-top:64px}.ss-day{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
    '#gcs-a2-line{margin:10px 0 2px;padding:6px 2px;border:0;background:transparent;font-size:13px;color:var(--mute,#55626F);display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap}#gcs-a2-line .btn.sm{min-height:32px;font-size:13px;padding:0 10px}';
  document.head.appendChild(st);
}
/* patch PORTALDOCS2 (owner 12/2: "any documents needing signature go to email and portal and the email has a link to portal so they sign in
   portal and they can download their signed copy from portal"): the papers GrayCo posted for this sub to sign (lien waivers, sub agreements,
   change orders, work orders, any paper) — ✍️ Waiting for your signature at the top of the portal; the e-mail's link (#sign=<id>) opens
   the paper here (after sign-in); signed → "✅ Signed <date>" + "⬇ Download signed copy" (always here); a replaced version says so and
   opens the new one — it can never be signed. */
function spDate(d){ var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString(LANG === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function spFile(x, which){   /* patch DLFIX: the window opens inside the tap (iOS Safari blocked window.open after the server answered — nothing opened) */
  var app = window.GCAppOpen && window.GCAppOpen.app(), w = null; if (!app) try { w = window.open('', '_blank'); } catch (e) { w = null; }
  var nm = String(x.title || x.name || '').trim();
  return dlTwice(function(){ return api('p-paper-file', { id: x.id, which: which }); }).then(function(r){
    if (!r.url) throw new Error('no link');
    if (app) { window.GCAppOpen.sheet(r.url, nm); return; }
    if (w) { try { w.location.href = r.url; return; } catch (e) { try { w.close(); } catch (x2) {} } }
    var a = h('a', { href: r.url, target: '_blank', rel: 'noopener' }); document.body.appendChild(a); a.click(); a.remove();
  }).catch(function(e){ if (w) try { w.close(); } catch (x2) {} dlFail({ name: nm, jobId: null, retry: function(){ spFile(x, which); }, reason: (e && e.message) || 'paper', call: 'p-paper-file' }); });
}
function spFind(id){ return ((HOME && HOME.signPapers) || []).filter(function(x){ return x.id === id; })[0] || null; }
function spCard(){
  var L3 = (HOME && HOME.signPapers) || []; if (!L3.length) return null;
  var todo = L3.filter(function(x){ return x.status === 'pending'; }), done = L3.filter(function(x){ return x.status === 'signed'; });
  if (!todo.length && !done.length) return null;
  var kids = [h('h2', { text: todo.length ? '✍️ ' + (LANG === 'es' ? 'Esperando su firma' : 'Waiting for your signature') + ' (' + todo.length + ')' : '✅ ' + (LANG === 'es' ? 'Papeles firmados' : 'Signed papers') })];
  todo.forEach(function(x){ kids.push(h('button', { type: 'button', class: 'need', 'data-sign-paper': x.id, on: { click: function(){ spSheet(x); } } }, [h('span', { class: 'dotg', 'aria-hidden': 'true' }),
    h('span', { class: 'grow', text: x.label + ': ' + x.title + (x.version > 1 ? ' (v' + x.version + ')' : '') + ' — ' + x.job + (x.amount ? ' · ' + usd(x.amount) : '') }), h('span', { class: 'chev', text: LANG === 'es' ? 'Firmar ›' : 'Sign ›' })])); });
  done.slice(0, 12).forEach(function(x){ kids.push(h('div', { class: 'need', 'data-signed-paper': x.id }, [h('span', { class: 'grow', text: '✅ ' + (LANG === 'es' ? 'Firmado ' : 'Signed ') + spDate(x.signedAt) + ' — ' + x.label + ': ' + x.title + ' — ' + x.job }),
    h('button', { type: 'button', class: 'btn sm', 'data-signed-copy': x.id, text: '⬇ ' + (LANG === 'es' ? 'Descargar copia firmada' : 'Download signed copy'), on: { click: function(){ spFile(x, 'signed'); } } })])); });
  return h('section', { class: 'card tosign', id: 'gcs-signpapers', 'data-sign-papers': String(todo.length) }, kids);
}
function spSheet(x){
  if (x.status === 'replaced') {   /* an old link to a replaced version */
    var nx = spFind(x.replacedBy);
    var shr = sheet(x.label, [h('p', { 'data-sign-replaced': '1', text: LANG === 'es' ? 'Este documento fue reemplazado — firme el nuevo.' : 'This document was replaced — sign the new one.' }),
      nx ? h('button', { type: 'button', class: 'btn gold', 'data-open-new': nx.id, text: (LANG === 'es' ? 'Abrir el nuevo' : 'Open the new one') + ' (v' + nx.version + ')', on: { click: function(){ shr.close(); spSheet(nx); } } }) : null]);
    return shr;
  }
  if (x.status === 'signed') {
    return sheet(x.label, [h('p', { 'data-sign-done': '1', text: '✅ ' + (LANG === 'es' ? 'Firmado ' : 'Signed ') + spDate(x.signedAt) + (x.signedName ? ' — ' + x.signedName : '') }),
      h('button', { type: 'button', class: 'btn gold', 'data-signed-copy': x.id, text: '⬇ ' + (LANG === 'es' ? 'Descargar copia firmada' : 'Download signed copy'), on: { click: function(){ spFile(x, 'signed'); } } })]);
  }
  var pad = makePad(), esg = window.GCLegal ? window.GCLegal.esignBox({ base: '' }) : null;
  var nm = h('input', { type: 'text', class: 'inp', id: 'spName', maxlength: '80', autocomplete: 'name' }), ti = h('input', { type: 'text', class: 'inp', id: 'spTitle', maxlength: '80' });
  var ag = h('input', { type: 'checkbox', id: 'spAgree' }), msg = h('div', { class: 'muted', id: 'spMsg', role: 'status' });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'spGo', text: t('signBtn') });
  var sh = sheet('✍️ ' + x.label + ' — ' + x.job, [window.gcDocHead ? window.gcDocHead() : null,
    h('h3', { text: x.title + (x.version > 1 ? ' (v' + x.version + ')' : '') }), x.amount ? h('div', { class: 'row total' }, [h('span', { class: 'muted', text: LANG === 'es' ? 'Monto' : 'Amount' }), h('b', { text: usd(x.amount) })]) : null,
    x.hasDoc ? h('button', { type: 'button', class: 'btn', 'data-read-paper': x.id, text: '📄 ' + (LANG === 'es' ? 'Leer el documento' : 'Read the document'), on: { click: function(){ spFile(x, 'doc'); } } }) : null,
    x.text ? h('div', { class: 'card', 'data-paper-text': x.id, style: 'white-space:pre-wrap;max-height:45vh;overflow:auto;font-size:14px;line-height:1.5', text: x.text }) : null,   /* patch SUBPAPERS: the safety acknowledgment's words */
    (esg ? esg.el : null), field(t('signName'), nm), field(LANG === 'es' ? 'Cargo (dueño, gerente…)' : 'Title (owner, office manager…)', ti), h('div', { class: 'muted', text: t('signDraw') }), pad.el,
    h('button', { type: 'button', class: 'btn', text: t('signClear'), on: { click: function(){ pad.clear(); } } }),
    h('label', { class: 'fld', style: 'display:flex;gap:8px;align-items:flex-start' }, [ag, h('span', { text: LANG === 'es' ? 'Leí este documento y lo firmo por mi empresa. Mi nombre escrito es mi firma.' : 'I have read this document and sign it for my company. My typed name is my signature.' })]), go, msg]);
  go.addEventListener('click', function(){
    if (!esg) { msg.textContent = 'The consent form did not load. Please refresh this page.'; return; } if (!esg.ok()) { msg.textContent = 'Tick the box to agree to do business electronically.'; esg.el.scrollIntoView({ block: 'center' }); return; }
    if (nm.value.trim().length < 3) { msg.textContent = t('signNeedName'); nm.focus(); return; }
    if (!ag.checked) { msg.textContent = t('signNeedAgree'); return; }
    busy(go, true); msg.textContent = t('signing');
    api('p-sign-paper', { id: x.id, name: nm.value, title: ti.value, agree: true, esignConsent: esg.record(), strokes: pad.strokes() }).then(function(){ sh.close(); toast('✅ ' + (LANG === 'es' ? 'Firmado — su copia está aquí para descargar.' : 'Signed — your copy is here to download.')); reloadHome(); },
      function(e){ busy(go, false); msg.textContent = e.message; });
  });
  return sh;
}
/* #sign=<id> (the e-mail's button; kept through sign-in) → that paper */
function hashSign(){
  var m = /[#&]sign=([A-Za-z0-9_.:%-]{3,120})/.exec(location.hash || ''), id = m ? decodeURIComponent(m[1]) : '';
  try { if (!id) id = sessionStorage.getItem('gc_sign_go') || ''; sessionStorage.removeItem('gc_sign_go'); } catch (e) {}
  if (!id) return; var x = spFind(id);
  if (x) spSheet(x); else toast(LANG === 'es' ? 'Ese papel no está en su portal.' : 'That paper is not in your portal.', true);
}
try { var m0 = /[#&]sign=([A-Za-z0-9_.:%-]{3,120})/.exec(location.hash || ''); if (m0) sessionStorage.setItem('gc_sign_go', decodeURIComponent(m0[1])); } catch (e) {}
function tsCard(){
  var L2 = (HOME || {}).toSign || []; if (!L2.length) return null;
  return h('section', { class: 'card tosign', 'data-tosign': String(L2.length) }, [h('h2', { text: t('ssToSign') + ' (' + L2.length + ')' })].concat(L2.map(function(x){
    return h('button', { type: 'button', class: 'need', 'data-tosign-item': x.id, on: { click: function(){ openJob(x.pid, x.kind === 'co' ? 'cos' : 'scope', x.id); } } }, [h('span', { class: 'dotg', 'aria-hidden': 'true' }),
      h('span', { class: 'grow', text: (x.kind === 'co' ? t('ssSignCo') : t('ssSignScope')) + ': ' + x.title + ' — ' + x.job + (x.question ? ' (' + t('ssSignQ') + ')' : '') }), h('span', { class: 'chev', text: t('ssSignBtn') })]); })));
}
/* patch SUBHOME2: 🏠 My jobs — one short row per job: name, address, a badge (✍ to sign · 💬 new messages · 🔨 punch items) and one
   Open ›. The PM, dates, PO, progress, scope, plans, 📐 Measure, Messages and 💵 Invoice this job are on the job page. */
Object.assign(L.en, { shSign: '✍ {n} to sign', shMsg: '💬 {n} new', shPunch: '🔨 {n} punch', shOpen: 'Open ›',
  shInfo: '📂 Everything on this job', shNoCo: 'No change orders on this job.', shTabsLbl: 'This job' });
Object.assign(L.es, { shSign: '✍ {n} para firmar', shMsg: '💬 {n} sin leer', shPunch: '🔨 {n} pendiente(s)', shOpen: 'Abrir ›',
  shInfo: '📂 Todo de este trabajo', shNoCo: 'No hay órdenes de cambio en este trabajo.', shTabsLbl: 'Este trabajo' });
function myJobRow(j){
  var sign = ((HOME || {}).toSign || []).filter(function(x){ return x.pid === j.id; }).length;
  var punch = (HOME.needs || []).filter(function(n){ return n.kind === 'punch' && n.pid === j.id; }).length;
  var tags = [];
  if (sign) tags.push(pill(t('shSign', { n: sign }), 'now'));
  else if (j.newScope) tags.push(pill(t('newScope'), 'now'));
  if (j.unread) tags.push(pill(t('shMsg', { n: j.unread }), 'due'));
  if (punch) tags.push(pill(t('shPunch', { n: punch }), 'now'));
  if (!tags.length) tags.push(pill(statusWord(j.status), 'ok'));
  return h('div', { class: 'ssrow', 'data-myjob': j.id }, [
    h('div', { class: 'grow' }, [h('b', { text: j.name }), j.address ? h('span', { class: 'muted', text: j.address }) : null, h('span', { class: 'tags', 'data-myjob-tags': j.id }, tags)]),
    h('button', { type: 'button', class: 'btn sm', 'data-myjob-open': j.id, 'aria-label': t('open') + ' — ' + j.name, text: t('shOpen'), on: { click: function(){ openJob(j.id, 'scope'); } } }),
    s3Acts(j.id, j.status)]);   /* patch SUBSIMPLE3: 📅 Schedule · 📷 Add photos · 🧾 Send invoice on every job */
}
Object.assign(L.en, { wcP: 'Workers’ comp certificate', licP: 'Contractor license' });   /* patch PAPERS1 */
Object.assign(L.es, { wcP: 'Certificado de compensación al trabajador', licP: 'Licencia de contratista' });
/* patch MEASURE: 📐 Measure — a PDF / picture plan opens in the bid site's measure tool (scale, LF / SF / EA, notes; saved to them) */
Object.assign(L.en, { measureBtn: '📐 Measure & mark up', measureErr: 'The measure tool could not open. Try again.' });
Object.assign(L.en, { dlPlan: 'Download' }); Object.assign(L.es, { dlPlan: 'Descargar' });
Object.assign(L.es, { measureBtn: '📐 Medir y marcar', measureErr: 'No se pudo abrir la herramienta de medir. Intente otra vez.' });
function measureBtn(pid, f, bid){   /* patch PLANMARK: bid = a plan of a bid job (📋 Jobs to bid) → the same saved takeoff as on the bid site */
  if (!pid || !/pdf|image/.test((f.type || '') + ' ' + (/\.pdf$/i.test(f.name || '') ? 'pdf' : /\.(png|jpe?g|webp|gif)$/i.test(f.name || '') ? 'image' : ''))) return null;
  var bref = bid ? pfileRef(f.url) : ''; if (bid && !bref) return null;
  return h('button', { type: 'button', class: 'btn', 'data-measure': f.name, text: t('measureBtn'), on: { click: function(){
    var app = window.GCAppOpen && window.GCAppOpen.app(), w = null; if (!app) try { w = window.open('', '_blank'); } catch (e) {}   /* patch PORTALTAPS: never a blank window in the installed app */
    api('p-measure', bid ? { jobId: pid, fileRef: bref } : { projectId: pid, name: f.name }).then(function(r){ if (app) window.GCAppOpen.sheet(r.url, t('measureBtn') + ' · ' + f.name); else if (w) w.location.href = r.url; else location.href = r.url; },
      function(){ if (w) try { w.close(); } catch (e) {} toast(t('measureErr'), true); }); } } });
}
var SS_BIDOPEN = false;
function bidOpenCount(){ var J = (BIDS && BIDS.jobs) || []; return J.filter(function(j){ return j.canBid; }).length; }
function bidCountPaint(){ var b = document.getElementById('bidsBtn'); if (b && HOME && HOME.bids && HOME.bids.state === 'approved') b.textContent = (SS_BIDOPEN ? t('ssBidHide') : t('ssBidBtn')) + (BIDS && BIDS.jobs ? ' (' + bidOpenCount() + ')' : ''); }
function bidButtonCard(b){
  if (!b || !b.state || b.state === 'off') return null;
  var panel = h('div', { id: 'bidsPanel', 'data-bidpanel': '1', hidden: SS_BIDOPEN ? null : true });
  var btn = h('button', { type: 'button', class: 'btn navy ss-bidbtn', id: 'bidsBtn', 'aria-expanded': SS_BIDOPEN ? 'true' : 'false', text: b.state === 'approved' ? t('ssBidBtn') : t('ssBidJoin'), on: { click: function(){
    SS_BIDOPEN = !SS_BIDOPEN; btn.setAttribute('aria-expanded', SS_BIDOPEN ? 'true' : 'false');
    if (SS_BIDOPEN) { panel.innerHTML = ''; var c = bidsCard(b); if (c) panel.appendChild(c); panel.hidden = false; } else { panel.hidden = true; panel.innerHTML = ''; }
    bidCountPaint(); } } });
  if (SS_BIDOPEN) { var c0 = bidsCard(b); if (c0) panel.appendChild(c0); }
  if (b.state === 'approved') loadBids(false).then(bidCountPaint, function(){});
  setTimeout(bidCountPaint, 0);
  return h('section', { class: 'card', 'data-bidbtncard': '1' }, [btn, panel]);
}
function bidsTab(){ ssCss(); var c = bidsCard((HOME || {}).bids); return [c || card(t('ssBidsTitle'), [h('div', { class: 'empty', text: t('bidsOff') })])]; }
function schedTab(){
  ssCss();
  var wk = (HOME || {}).week || [], out = [];
  out.push(card(t('week'), wk.length ? wk.map(function(x){ return lateRow(x, h('div', { class: 'line' }, [h('span', { text: dts(x.date) + (x.time ? ' · ' + x.time : '') }), h('span', { text: x.job + (x.title ? ' — ' + x.title : '') })])); }) : [h('div', { class: 'empty', text: t('noWeek') })]));
  var more = h('div', { 'data-sched60': '1' }, [h('div', { class: 'muted', text: t('sending') })]);
  out.push(card(t('ssComing'), [more]));
  api('p-avail', {}).then(function(r){ more.innerHTML = ''; var L2 = (r.sched || []).filter(function(x){ return !wk.some(function(w){ return w.id === x.id && w.date === x.date; }); });
    if (!L2.length) more.appendChild(h('div', { class: 'empty', text: t('noWeek').replace(/this week|esta semana/i, '') || t('none') }));
    L2.forEach(function(x){ more.appendChild(h('div', { class: 'line' }, [h('span', { text: dts(x.date) + (x.time ? ' · ' + x.time : '') }), h('span', { text: x.job + (x.title ? ' — ' + x.title : '') })])); }); }, function(){ more.innerHTML = ''; });
  var G = jobGroups(HOME.jobs || []), cur = G.now.concat(G.next);
  out.push(card(t('ssJobDates'), cur.length ? cur.map(function(j){ return h('div', { class: 'line' }, [h('span', { text: j.name }), h('span', { text: [j.start ? t('starts') + ' ' + dt(j.start) : '', j.end ? t('ends') + ' ' + dt(j.end) : ''].filter(Boolean).join(' · ') || t('ssNoDates') })]); }) : [h('div', { class: 'empty', text: t('noJobs') })]));
  out.push(card(t('avail'), [h('button', { type: 'button', class: 'btn', text: '📅 ' + t('availBtn'), on: { click: availSheet } })]));   /* patch X10 */
  out.push(textOptCard());   /* patch SCHEDREVIEW: the sub's own opt-in for schedule texts */
  return out;
}
function isPdfFile(f){ return !!f && (/pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '')); }
function bidPdfCheck(files, b){
  if (files.some(function(f){ return !isPdfFile(f); })) return t('ssBidPdfOnly');
  if (files.some(function(f){ return !(f.size > 0); })) return t('ssBidPdfEmpty');
  if (!files.length && !(b && b.hasPdf)) return t('ssBidPdfNeed');
  return '';
}
function bidUpload(f){ return bigUpload(f, 'bid', null).catch(function(e){ if (f.size <= 4.4 * 1024 * 1024) return upload(f, 'bid'); throw e; }); }
function quickInvoiceSheet(pid){
  ssCss();
  var G = jobGroups(HOME.jobs || []), jobs = G.now.concat(G.next).concat(G.done);
  if (!jobs.length) { toast(t('noJobs'), true); return; }
  var sel = h('select', { class: 'inp', id: 'qiJob' }, jobs.map(function(j){ return h('option', { value: j.id, text: j.name + (j.po ? ' · ' + t('po') + ' ' + j.po : '') }); }));
  if (pid) sel.value = pid;
  var amt = h('input', { class: 'inp', id: 'qiAmt', type: 'text', inputmode: 'decimal', placeholder: '300', autocomplete: 'off' });
  var note = h('input', { class: 'inp', id: 'qiNote', maxlength: '300', placeholder: t('ssQiNotePh') });
  var err = h('div', { class: 'err', role: 'alert', id: 'qiErr' }), extra = h('div', { id: 'qiExtra', style: 'display:flex;flex-direction:column;gap:8px' });
  var go = h('button', { type: 'button', class: 'btn gold ss-big', id: 'qiSend', text: t('ssQiSend') });
  var body = h('div', { style: 'display:flex;flex-direction:column;gap:12px', 'data-quickinv': '1' }, [h('div', { class: 'how', text: t('payRule') }), field(t('mkJob'), sel), field(t('ssQiAmt'), amt), field(t('ssQiNote'), note), extra, err, go]);
  var sh = sheet(t('ssQiTitle'), [body]), over = null;
  sel.addEventListener('change', function(){ over = null; extra.innerHTML = ''; });
  function payload(op){
    var a = mkR2(mkNum(amt.value)), j = jobs.filter(function(x){ return x.id === sel.value; })[0] || {}, n = note.value.trim();
    return { projectId: sel.value, op: op, quick: true, lang: LANG, note: n, okOver: !!(over && over.checked), total: a, lines: [{ desc: mkLetters(n) >= 3 ? n : t('ssQiWork') + ' ' + (j.name || 'job'), qty: 1, price: a }] };
  }
  go.addEventListener('click', function(){
    err.textContent = '';
    var a = mkNum(amt.value); if (!(a > 0)) { err.textContent = t('ssQiNeed'); try { amt.focus(); } catch (e) {} return; }
    busy(go, true);
    api('p-invoice-make', payload('check')).then(function(r){
      if (r.photos && !r.photos.ok) { busy(go, false); extra.innerHTML = ''; extra.appendChild(h('div', { class: 'mk-warn', id: 'qiPhotos' }, [h('span', { text: r.photos.message || t('photoRule', { have: r.photos.have, need: r.photos.need }) }), h('button', { type: 'button', class: 'btn', text: t('addPhotos'), on: { click: function(){ addPhotos(sel.value); } } })])); return; }
      if (r.agreement && r.agreement.over && !(over && over.checked)) { busy(go, false); extra.innerHTML = ''; over = h('input', { type: 'checkbox', id: 'qiOver' });
        extra.appendChild(h('div', { class: 'mk-warn', id: 'qiOverWarn' }, [h('span', { text: t('mkOver', { left: usd(Math.max(0, r.agreement.left)), agreement: usd(r.agreement.agreement) }) }), h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:700' }, [over, t('mkOverOk')])])); return; }
      return api('p-invoice-make', payload('send')).then(function(x){
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'how', id: 'qiDone', text: '✓ ' + t('ssQiDone') + ' · ' + usd(x.total) + ' · #' + x.number + (x.payDate ? ' · ' + t('payExpect') + ' ' + dt(x.payDate) : '') }));
        body.appendChild(h('div', { class: 'muted', text: t('ssQiKeep') }));
        body.appendChild(mkInvExtras({ id: x.id, made: true, file: true }));
        body.appendChild(h('button', { type: 'button', class: 'btn navy', id: 'qiOk', text: t('ssQiOk'), on: { click: function(){ sh.close(); } } }));
        reloadHome();
      });
    }).catch(function(e){ busy(go, false); err.textContent = e.message; toast(e.message, true); });
  });
  setTimeout(function(){ try { amt.focus(); } catch (e) {} }, 50);
  return sh;
}

/* ── PAPERS ── */
function paperRow(k, label, st, needsExp){
  var tag = st.sent ? pill(t('sentFile')) : st.rejected ? pill(dnRej(st.rejected.reason), 'due') : st.onFile ? (st.days != null && st.days < 0 ? pill(t('expired') + ' ' + dt(st.exp), 'due') : st.days != null && st.days <= 30 ? pill(t('expires') + ' ' + dt(st.exp), 'now') : pill(t('onFile') + (st.exp ? ' · ' + t('expires') + ' ' + dt(st.exp) : ''), 'ok')) : pill(t('missing'), 'due');
  var btn = h('button', { type: 'button', class: 'btn', 'data-paper': k, text: st.onFile || st.rejected ? t('uploadNew') : t('upload'), on: { click: function(){ paperSheet(k, label, needsExp); } } });
  return h('div', { class: 'paper' }, [h('div', { class: 'row' }, [h('b', { text: label }), tag]), btn]);
}
function paperSheet(k, label, needsExp){
  var file = null, fname = h('span', { class: 'muted' });
  var exp = h('input', { class: 'inp', type: 'date', id: 'paperExp' });
  var pick = h('button', { type: 'button', class: 'btn', id: 'paperPick', text: '📎 ' + t('upload'), on: { click: function(){ picker('application/pdf,image/*', false, function(fs){ file = fs[0] || null; fname.textContent = file ? file.name : ''; }); } } });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'paperSend', text: t('send') });
  var sh = sheet(label, [h('div', { class: 'row' }, [pick, fname]), needsExp ? field(t('expDate'), exp) : null, go]);
  go.addEventListener('click', function(){
    if (!file) { toast(t('pickFile'), true); return; }
    busy(go, true);
    upload(file, k, null).then(function(u){ return api('p-paper', { paper: k, exp: exp.value, uploadId: u.id }); })
      .then(function(){ sh.close(); toast(t('saved')); reloadHome(); }, function(e){ busy(go, false); toast(e.message, true); });
  });
}
function papersTab(){
  var p = (HOME || {}).papers || {};
  var langBox = h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn' + (LANG === 'en' ? ' navy' : ''), 'aria-pressed': LANG === 'en' ? 'true' : 'false', disabled: LANG === 'en', text: 'English', on: { click: function(){ setLang('en', true); } } }), h('button', { type: 'button', class: 'btn' + (LANG === 'es' ? ' navy' : ''), 'aria-pressed': LANG === 'es' ? 'true' : 'false', disabled: LANG === 'es', text: 'Español', on: { click: function(){ setLang('es', true); } } })]);
  return [s3Profile(), card(t('papers'), [paperRow('w9', t('w9'), p.w9 || {}), paperRow('coi', t('coi'), p.coi || {}, true), paperRow('wc', t('wcP'), p.wc || {}, true), paperRow('license', t('licP'), p.license || {}, true), paperRow('agreement', t('agreement'), p.agreement || {}), paperRow('lien', t('lienW'), { onFile: false, sent: (p.lien || {}).sent })]),
    ];   /* patch SUBSIMPLE3: 👥 My team, Language and the scorecard moved to ☰ More (moreTab) */
  void langBox;
}

/* ═══ patch DENYNOTE (owner 12/3: "if i deny a coi … because i cant read it make sure when sub gets on their portal they get notified … please
   enter manually or send a more clean picture or document"). A banner at the top of every tab (not a popup) for each COI / W-9 GrayCo
   denied (wherever the file came from) — until a newer one is sent: 📷 Upload a clearer copy (the Papers upload for that paper) or
   ✍ Enter it by hand (a short form, inline). Typed values go to GrayCo's "COI / W-9 to confirm" (portal-access p-paper-typed); they count
   only after GrayCo confirms. The full tax ID is never shown back (last 4 only). Server: netlify/functions/_lib/denynote.js. */
Object.assign(L.en, { dnHead: '⚠ GrayCo couldn\'t accept your {p} ({f}, {d})', dnUp: '📷 Upload a clearer copy', dnType: '✍ Enter it by hand', dnTypedOk: '✓ GrayCo has the {p} you typed in{m} — they will check it.',
  dnInsurer: 'Insurance company', dnGlPol: 'General liability policy #', dnWcPol: 'Workers\' comp policy # (if any)', dnAutoPol: 'Auto policy # (if any)', dnGlEach: 'General liability — each occurrence ($)', dnGlAgg: 'General liability — aggregate ($)',
  dnWcEach: 'Workers\' comp — each accident ($)', dnAutoCsl: 'Auto — combined single limit ($)', dnEff: 'Effective date', dnExp: 'Expiration date', dnAgent: 'Agent name', dnAgentPh: 'Agent phone', dnHolder: 'Is GrayCo listed as certificate holder / additional insured?',
  dnYes: 'Yes', dnNo: 'No', dnLegal: 'Legal name (as on your tax return)', dnBiz: 'Business name / DBA (if different)', dnClass: 'Tax classification', dnAddr: 'Address, city, state, ZIP', dnTinType: 'Tax ID type', dnTin: 'Tax ID number (9 digits)',
  dnTinWhy: 'Kept private — GrayCo shows only the last 4.', dnSign: 'Type your full name to sign', dnSignDate: 'Date', dnSend: 'Send to GrayCo', dnCancel: 'Cancel', dnPick: '— pick one —', dnNote: 'GrayCo checks what you type before it counts.' });
Object.assign(L.es, { dnHead: '⚠ GrayCo no pudo aceptar su {p} ({f}, {d})', dnUp: '📷 Subir una copia más clara', dnType: '✍ Escribirlo a mano', dnTypedOk: '✓ GrayCo recibió el {p} que escribió{m} — lo van a revisar.',
  dnInsurer: 'Compañía de seguros', dnGlPol: 'Póliza de responsabilidad general #', dnWcPol: 'Póliza de compensación # (si tiene)', dnAutoPol: 'Póliza de auto # (si tiene)', dnGlEach: 'Responsabilidad general — por ocurrencia ($)', dnGlAgg: 'Responsabilidad general — agregado ($)',
  dnWcEach: 'Compensación — por accidente ($)', dnAutoCsl: 'Auto — límite combinado ($)', dnEff: 'Fecha de inicio', dnExp: 'Fecha de vencimiento', dnAgent: 'Nombre del agente', dnAgentPh: 'Teléfono del agente', dnHolder: '¿GrayCo aparece como titular del certificado / asegurado adicional?',
  dnYes: 'Sí', dnNo: 'No', dnLegal: 'Nombre legal (como en su declaración de impuestos)', dnBiz: 'Nombre del negocio / DBA (si es diferente)', dnClass: 'Clasificación de impuestos', dnAddr: 'Dirección, ciudad, estado, código postal', dnTinType: 'Tipo de número de impuestos', dnTin: 'Número de impuestos (9 dígitos)',
  dnTinWhy: 'Privado — GrayCo muestra solo los últimos 4.', dnSign: 'Escriba su nombre completo para firmar', dnSignDate: 'Fecha', dnSend: 'Enviar a GrayCo', dnCancel: 'Cancelar', dnPick: '— escoja —', dnNote: 'GrayCo revisa lo que escriba antes de que cuente.' });
function dnRej(r){ r = String(r || ''); return /\b(upload|enter)\b/i.test(r) ? t('rejectedP', { r: '' }).split(':')[0] + ': ' + r.replace(/[.\s]+$/, '') : t('rejectedP', { r: r }); }   /* "Can't read it" already says what to do */
var DN_CLASSES = ['Individual / sole proprietor', 'C corporation', 'S corporation', 'Partnership', 'Trust / estate', 'LLC — C corporation', 'LLC — S corporation', 'LLC — partnership', 'LLC — single member', 'Other'];
var DN_OPEN = '';   /* the hand-entry form that is open (its notice key) */
function dnBanner(){
  var list = (HOME && HOME.deniedPapers) || [], typed = (HOME && HOME.typedPapers) || [];
  if (!list.length && !typed.length) return null;
  var box = h('div', { id: 'dnBanner', 'data-denied-banner': '1', style: 'display:flex;flex-direction:column;gap:10px;margin-bottom:12px' });
  list.forEach(function(n){
    var pw = n.paper === 'w9' ? 'W-9' : 'COI', form = h('div', { 'data-dn-form': n.key, style: 'display:flex;flex-direction:column;gap:10px' });
    var row = h('section', { class: 'card', 'data-denied': n.key, 'data-paper-kind': n.paper, role: 'alert', style: 'border:2px solid #b91c1c;background:#fff5f5;gap:8px' }, [
      h('b', { style: 'color:#8a1c1c;font-size:16px;line-height:1.35', text: t('dnHead', { p: pw, f: n.file, d: dt(n.date) }) + ':' }),
      h('div', { 'data-dn-reason': '1', style: 'font-size:15px;line-height:1.45;color:#14202E', text: n.reason }),
      h('div', { class: 'btns', style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        h('button', { type: 'button', class: 'btn gold', 'data-dn-up': n.paper, style: 'flex:1 1 180px', text: t('dnUp'), on: { click: function(){ paperSheet(n.paper, n.paper === 'w9' ? t('w9') : t('coi'), n.paper === 'coi'); } } }),
        h('button', { type: 'button', class: 'btn', 'data-dn-type': n.paper, style: 'flex:1 1 180px', text: t('dnType'), on: { click: function(){ DN_OPEN = DN_OPEN === n.key ? '' : n.key; form.innerHTML = ''; if (DN_OPEN) dnForm(form, n.paper); } } })]),
      form]);
    if (DN_OPEN === n.key) dnForm(form, n.paper);
    box.appendChild(row);
  });
  typed.forEach(function(w){
    box.appendChild(h('div', { class: 'card', 'data-dn-typed': w.paper, style: 'border:1px solid #1D5E2C;background:#E3F1E6;color:#1D5E2C;font-weight:600;font-size:14px', text: t('dnTypedOk', { p: w.paper === 'w9' ? 'W-9' : 'COI', m: w.tinMasked ? ' (' + w.tinMasked + ')' : '' }) }));
  });
  return box;
}
function dnForm(box, paper){
  var I = {}, inp = function(k, attrs){ I[k] = h('input', Object.assign({ class: 'inp', 'data-dn-f': k, autocomplete: 'off' }, attrs || {})); return I[k]; };
  var sel = function(k, opts){ I[k] = h('select', { class: 'inp', 'data-dn-f': k }, opts.map(function(o){ return h('option', { value: o[0], text: o[1] }); })); return I[k]; };
  var err = h('div', { class: 'err', role: 'alert', 'data-dn-err': '1', style: 'color:#8a1c1c;font-weight:600' });
  var kids = paper === 'w9' ? [
    field(t('dnLegal'), inp('legalName', { maxlength: '120' })), field(t('dnBiz'), inp('businessName', { maxlength: '120' })),
    field(t('dnClass'), sel('taxClass', [['', t('dnPick')]].concat(DN_CLASSES.map(function(c){ return [c, c]; })))), field(t('dnAddr'), inp('address', { maxlength: '200' })),
    field(t('dnTinType'), sel('tinType', [['ein', 'EIN'], ['ssn', 'SSN']])),
    field(t('dnTin'), inp('tin', { type: 'password', inputmode: 'numeric', maxlength: '11', autocomplete: 'off', 'data-dn-tin': '1' })), h('div', { class: 'muted', style: 'font-size:13px', text: t('dnTinWhy') }),
    field(t('dnSign'), inp('signName', { maxlength: '80' })), field(t('dnSignDate'), inp('signDate', { type: 'date', value: todayYmd() }))
  ] : [
    field(t('dnInsurer'), inp('insurer', { maxlength: '100' })), field(t('dnGlPol'), inp('glPolicy', { maxlength: '60' })), field(t('dnGlEach'), inp('glEach', { inputmode: 'decimal' })), field(t('dnGlAgg'), inp('glAgg', { inputmode: 'decimal' })),
    field(t('dnWcPol'), inp('wcPolicy', { maxlength: '60' })), field(t('dnWcEach'), inp('wcEach', { inputmode: 'decimal' })), field(t('dnAutoPol'), inp('autoPolicy', { maxlength: '60' })), field(t('dnAutoCsl'), inp('autoCsl', { inputmode: 'decimal' })),
    field(t('dnEff'), inp('eff', { type: 'date' })), field(t('dnExp'), inp('exp', { type: 'date' })), field(t('dnAgent'), inp('agent', { maxlength: '80' })), field(t('dnAgentPh'), inp('agentPhone', { type: 'tel', maxlength: '30' })),
    field(t('dnHolder'), sel('holder', [['', t('dnPick')], ['yes', t('dnYes')], ['no', t('dnNo')]]))
  ];
  var go = h('button', { type: 'button', class: 'btn gold', 'data-dn-send': paper, text: t('dnSend') });
  var no = h('button', { type: 'button', class: 'btn', text: t('dnCancel'), on: { click: function(){ DN_OPEN = ''; box.innerHTML = ''; } } });
  go.addEventListener('click', function(){
    var b = { paper: paper }; Object.keys(I).forEach(function(k){ b[k] = I[k].value; });
    err.textContent = ''; busy(go, true);
    api('p-paper-typed', b).then(function(r){ if (I.tin) I.tin.value = ''; DN_OPEN = ''; toast(t('dnTypedOk', { p: paper === 'w9' ? 'W-9' : 'COI', m: r && r.tinMasked ? ' (' + r.tinMasked + ')' : '' })); reloadHome(); },
      function(e){ busy(go, false); err.textContent = (e && e.message) || t('failed'); });
  });
  [h('div', { class: 'muted', style: 'font-size:13px', text: t('dnNote') })].concat(kids, [err, h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [go, no])]).forEach(function(k){ box.appendChild(k); });
}

/* ═══ patch PORTALTEAM (owner 11/23: "everyone that signs up the entire company can check out the portal") — 👥 My team, in Papers.
   Everyone on the team sees what the company sees. Any active member adds a coworker (name + e-mail or mobile): they have the company's
   access at once; "Send invite" (your click) e-mails them how to sign in — or, with only a mobile, opens a ready text on YOUR phone.
   Remove keeps the record (who / when) and ends their sign-in; Restore brings them back. "Notify me" = GrayCo's notices to you too.
   Inline (no pop-up); phone and desk. Server: portal-access.js p-team* (_lib/portalteam.js). */
var TEAMW = {
  en: { title: '👥 My team', intro: 'Everyone here can sign in and see your company\'s jobs, bids, papers, pay and messages.', main: 'Main contact', you: 'You',
    removed: 'Removed', removedBy: 'by {n} on {d}', asking: 'Asking to join', verifying: 'Confirming their e-mail', add: '＋ Add a coworker', name: 'Name', email: 'E-mail', mobile: 'Mobile (if no e-mail)',
    save: 'Add to my team', cancel: 'Cancel', invite: '✉️ Send invite', reinvite: '✉️ Invite again', invited: 'Invited {d}', remove: 'Remove', restore: 'Restore', confirmRm: 'Tap again to remove {n}',
    notifyOn: '🔔 Notify me too', notifyOff: '🔕 Stop notifying me', notifyHint: 'The main contact always gets GrayCo\'s e-mails. Turn this on to get them too.', notifyIsOn: 'You get GrayCo\'s notices.',
    sent: 'Invite sent to {to}', held: 'Invite will go out from 9:00 AM', paused: 'Not sent — GrayCo has sending paused. They can already sign in at portal.grayco-cs.com with their e-mail.', textIt: '📱 Text the invite from my phone',
    added: '{n} is on your team now — send the invite so they know.', needName: 'Type their name.', needWay: 'Type their e-mail or mobile number.', load: 'Loading your team…' },
  es: { title: '👥 Mi equipo', intro: 'Todos aquí pueden entrar y ver los trabajos, licitaciones, papeles, pagos y mensajes de su compañía.', main: 'Contacto principal', you: 'Usted',
    removed: 'Quitado', removedBy: 'por {n} el {d}', asking: 'Pide unirse', verifying: 'Confirmando su correo', add: '＋ Agregar un compañero', name: 'Nombre', email: 'Correo', mobile: 'Celular (si no tiene correo)',
    save: 'Agregar a mi equipo', cancel: 'Cancelar', invite: '✉️ Enviar invitación', reinvite: '✉️ Invitar otra vez', invited: 'Invitado {d}', remove: 'Quitar', restore: 'Restaurar', confirmRm: 'Toque otra vez para quitar a {n}',
    notifyOn: '🔔 Avisarme también', notifyOff: '🔕 Dejar de avisarme', notifyHint: 'El contacto principal siempre recibe los correos de GrayCo. Actívelo para recibirlos también.', notifyIsOn: 'Usted recibe los avisos de GrayCo.',
    sent: 'Invitación enviada a {to}', held: 'La invitación saldrá a partir de las 9:00 AM', paused: 'No se envió — GrayCo tiene los envíos en pausa. Ya puede entrar en portal.grayco-cs.com con su correo.', textIt: '📱 Enviar la invitación por texto desde mi teléfono',
    added: '{n} ya está en su equipo — envíele la invitación para que sepa.', needName: 'Escriba su nombre.', needWay: 'Escriba su correo o celular.', load: 'Cargando su equipo…' }
};
function tw(k, v){ var s = (TEAMW[LANG] || TEAMW.en)[k] || TEAMW.en[k] || k; if (v) Object.keys(v).forEach(function(x){ s = s.split('{' + x + '}').join(v[x]); }); return s; }
var TEAM = null, TEAM_ERR = '', TEAM_ADD = false, TEAM_RM = '', TEAM_NOTE = null;
function teamCss(){
  if (document.getElementById('gc-team-css')) return;
  var st = document.createElement('style'); st.id = 'gc-team-css';
  st.textContent = '#teamCard .tm-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 0;border-top:1px solid #EFEAE0}#teamCard .tm-row:first-of-type{border-top:0}'
    + '#teamCard .tm-who{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}#teamCard .tm-who b{display:block}#teamCard .tm-acts{display:flex;flex-wrap:wrap;gap:6px}#teamCard .tm-acts .btn{min-height:40px}'
    + '#teamCard .tm-off{opacity:.6}#teamCard .tm-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:8px}#teamCard .tm-form input{width:100%;box-sizing:border-box;min-height:44px;font-size:16px}'
    + '#teamCard .tm-note{background:#E3F5EC;color:#1F5E33;border-radius:10px;padding:8px 10px;margin:8px 0;overflow-wrap:anywhere}#teamCard .tm-note.bad{background:#FDECEC;color:#8a1c1c}';
  document.head.appendChild(st);
}
function teamLoad(){ return api('p-team', {}).then(function(j){ TEAM = j; TEAM_ERR = ''; teamPaint(); }, function(e){ TEAM_ERR = e.message; teamPaint(); }); }
function teamDo(action, body, btn){
  busy(btn, true);
  return api(action, body || {}).then(function(j){ busy(btn, false); TEAM = j; TEAM_ERR = ''; TEAM_RM = ''; return j; }, function(e){ busy(btn, false); TEAM_NOTE = { text: e.message, bad: true }; teamPaint(); throw e; });
}
function teamRow(x){
  var me = TEAM || {}, off = x.status === 'removed', who = [x.email, x.phone].filter(Boolean).join(' · ');
  var tags = [x.primary ? tw('main') : '', x.mine ? tw('you') : '', x.status === 'requested' ? tw('asking') : x.status === 'verify' ? tw('verifying') : '', off ? tw('removed') + (x.removedBy && x.removedBy.name ? ' — ' + tw('removedBy', { n: x.removedBy.name, d: dt(x.removedAt) }) : '') : '',
    !off && !x.primary && x.invitedAt ? tw('invited', { d: dt(x.invitedAt) }) : ''].filter(Boolean).join(' · ');
  var acts = [];
  if (me.canManage && !off && !x.primary && x.status === 'active' && !x.mine) acts.push(h('button', { type: 'button', class: 'btn sm', 'data-tm-invite': x.id, text: x.invitedAt ? tw('reinvite') : tw('invite'), on: { click: function(ev){ teamInvite(x, ev.currentTarget); } } }));
  if (me.canManage && !off && (x.status === 'active' || x.status === 'requested' || x.status === 'verify')) acts.push(h('button', { type: 'button', class: 'btn sm', 'data-tm-remove': x.id, text: TEAM_RM === x.id ? tw('confirmRm', { n: x.name }) : tw('remove'),
    on: { click: function(ev){ if (TEAM_RM !== x.id) { TEAM_RM = x.id; teamPaint(); return; } teamDo('p-team-remove', { id: x.id }, ev.currentTarget).then(function(j){ if (j.self) { ENDED = true; H.ended(); return; } teamPaint(); }, function(){}); } } }));
  if (me.canManage && off) acts.push(h('button', { type: 'button', class: 'btn sm', 'data-tm-restore': x.id, text: tw('restore'), on: { click: function(ev){ teamDo('p-team-restore', { id: x.id }, ev.currentTarget).then(teamPaint, function(){}); } } }));
  return h('div', { class: 'tm-row' + (off ? ' tm-off' : ''), 'data-tm': x.id }, [h('div', { class: 'tm-who' }, [h('b', { text: x.name || who }), who ? h('div', { class: 'muted', text: who }) : null, tags ? h('div', { class: 'muted', text: tags }) : null]), acts.length ? h('div', { class: 'tm-acts' }, acts) : null]);
}
function teamInvite(x, btn){
  teamDo('p-team-invite', { id: x.id }, btn).then(function(j){
    var inv = j.invite || {};
    TEAM_NOTE = inv.paused ? { text: tw('paused'), bad: true, sms: inv.sms } : inv.held ? { text: tw('held') } : inv.how === 'sms' ? { text: '', sms: inv.sms } : inv.ok ? { text: tw('sent', { to: inv.to || x.email }) } : { text: inv.why || t('failed'), bad: true, sms: inv.sms };
    teamPaint();
  }, function(){});
}
function teamPaint(){
  var c = document.getElementById('teamCard'); if (!c) return;
  c.innerHTML = '';
  c.appendChild(h('h2', { text: tw('title') }));
  if (TEAM_ERR) { c.appendChild(h('div', { class: 'err', text: TEAM_ERR })); return; }
  if (!TEAM) { c.appendChild(h('div', { class: 'muted', text: tw('load') })); return; }
  c.appendChild(h('p', { class: 'muted', text: tw('intro') }));
  if (TEAM_NOTE) { var n = TEAM_NOTE; c.appendChild(h('div', { class: 'tm-note' + (n.bad ? ' bad' : ''), role: 'status', 'data-tm-note': '1' }, [n.text ? h('div', { text: n.text }) : null, n.sms ? h('a', { class: 'btn sm', href: n.sms, 'data-tm-sms': '1', text: tw('textIt') }) : null])); }
  (TEAM.team || []).forEach(function(x){ c.appendChild(teamRow(x)); });
  if (TEAM.me && TEAM.me !== 'primary') c.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn', id: 'tmNotify', 'aria-pressed': TEAM.notify ? 'true' : 'false', text: TEAM.notify ? tw('notifyOff') : tw('notifyOn'),
    on: { click: function(ev){ teamDo('p-team-notify', { on: !TEAM.notify }, ev.currentTarget).then(teamPaint, function(){}); } } }), h('span', { class: 'muted', text: TEAM.notify ? tw('notifyIsOn') : tw('notifyHint') })]));
  if (!TEAM.canManage) return;
  if (!TEAM_ADD) { c.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn navy', id: 'tmAdd', text: tw('add'), on: { click: function(){ TEAM_ADD = true; TEAM_NOTE = null; teamPaint(); try { document.getElementById('tmName').focus(); } catch (e) {} } } })])); return; }
  var nm = h('input', { id: 'tmName', type: 'text', maxlength: '80', autocomplete: 'off' }), em = h('input', { id: 'tmEmail', type: 'email', maxlength: '200', autocomplete: 'off', inputmode: 'email' }), ph = h('input', { id: 'tmPhone', type: 'tel', maxlength: '40', autocomplete: 'off', inputmode: 'tel' });
  var err = h('div', { class: 'err', role: 'alert' });
  var go = h('button', { type: 'button', class: 'btn navy', id: 'tmSave', text: tw('save'), on: { click: function(){
    err.textContent = '';
    if (!nm.value.trim()) { err.textContent = tw('needName'); nm.focus(); return; }
    if (!em.value.trim() && !ph.value.trim()) { err.textContent = tw('needWay'); em.focus(); return; }
    teamDo('p-team-add', { name: nm.value.trim(), email: em.value.trim(), phone: ph.value.trim() }, go).then(function(j){ TEAM_ADD = false; TEAM_NOTE = { text: tw('added', { n: (j.added && j.added.name) || nm.value.trim() }) }; teamPaint(); }, function(e){ TEAM_NOTE = null; teamPaint(); });
  } } });
  c.appendChild(h('div', { class: 'tm-form' }, [field(tw('name'), nm), field(tw('email'), em), field(tw('mobile'), ph)]));
  c.appendChild(err);
  c.appendChild(h('div', { class: 'btns' }, [go, h('button', { type: 'button', class: 'btn', id: 'tmCancel', text: tw('cancel'), on: { click: function(){ TEAM_ADD = false; teamPaint(); } } })]));
}
function teamCard(){
  teamCss();
  var c = h('section', { class: 'card', id: 'teamCard' });
  setTimeout(function(){ if (TEAM) teamPaint(); else { teamPaint(); teamLoad(); } }, 0);
  return c;
}
/* ═══ end patch PORTALTEAM ═══ */

/* patch AUTO7: the scorecard — in Papers (the settings page), closed until they open it; only their own numbers */
var SCORE = null, scoreOpen = false;
function scoreCard(){
  var box = h('div', { class: 'gc-score' });
  function paint(){
    box.innerHTML = '';
    if (!scoreOpen) { box.appendChild(h('button', { type: 'button', class: 'btn', text: t('scoreShow'), on: { click: function(){ scoreOpen = true; if (!SCORE) api('p-score').then(function(j){ SCORE = j.score || null; paint(); }, function(){ SCORE = { err: true }; paint(); }); paint(); } } })); return; }
    if (!SCORE) { box.appendChild(h('div', { class: 'muted', text: '…' })); return; }
    if (SCORE.err) { box.appendChild(h('div', { class: 'muted', text: t('loadFail') })); return; }
    box.appendChild(h('div', { style: 'display:flex;align-items:baseline;gap:10px' }, [h('b', { style: 'font-size:34px', text: String(SCORE.score) }), h('span', { style: 'font-size:22px;font-weight:700', text: SCORE.letter })]));
    box.appendChild(h('div', { class: 'muted', text: t('scoreNote') }));
    (SCORE.parts || []).forEach(function(x){ box.appendChild(h('div', { style: 'margin-top:6px' }, [h('b', { text: (LANG === 'es' && X10_ES.l[x.k] || x.l) + ' — ' + x.pct + '%' }), h('div', { class: 'muted', text: x10Es(x.detail) })])); });
    if ((SCORE.tips || []).length) { box.appendChild(h('div', { style: 'margin-top:8px;font-weight:700', text: t('scoreTips') })); SCORE.tips.forEach(function(x){ box.appendChild(h('div', { text: '• ' + (LANG === 'es' && X10_ES.tips[x] || x10Es(x)) })); }); }
    box.appendChild(h('button', { type: 'button', class: 'btn', style: 'margin-top:8px', text: t('scoreHide'), on: { click: function(){ scoreOpen = false; paint(); } } }));
  }
  paint();
  return card(t('score'), [box]);
}

/* ── ONE JOB ── */
/* patch SUBHOME2 (owner 11/27: "combine the tabs"): a job has 4 tabs — Scope (the scope, its change orders under it, the plans) ·
   Photos (photos, 📈 progress, 🔨 punch list) · Invoices · Messages. The old tab names still work (deep links, the buttons that
   open a job): each lands on the tab that now holds it and scrolls to its section. */
var JSEC = null;
var JT_MAP = { overview: ['scope'], scope: ['scope'], cos: ['scope', 'jobCos'], photos: ['photos'], progress: ['photos', 'jobProgress'], punch: ['photos', 'jobPunch'], invoices: ['invoices'], messages: ['messages'], info: ['scope', 'jobInfo'] };
function jtNorm(k){ return JT_MAP[k] || JT_MAP.scope; }
function jtabs(){
  var toSign = (JOB.scopes || []).concat(JOB.cos || []).filter(function(x){ return x.status !== 'accepted'; }).length, punch = (JOB.punch || []).filter(function(p){ return !p.done; }).length;
  var tabs = [['scope', toSign], ['photos', punch], ['invoices', 0], ['messages', JOB.unread || 0]];
  return h('div', { class: 'jtabs', role: 'tablist', 'aria-label': t('shTabsLbl') }, tabs.map(function(x){
    return h('button', { type: 'button', role: 'tab', 'data-jtab': x[0], 'aria-selected': JTAB === x[0] ? 'true' : 'false', text: t(x[0]) + (x[1] ? ' (' + x[1] + ')' : ''), on: { click: function(){ JTAB = x[0]; JSEC = null; JSEC_LAST = null; drawJob(); } } });
  }));
}
/* the job's head: address + Maps, PO + Copy PO, dates · % done, the PM (on the phone above the tabs; on a computer at the top of the left column) */
function jobHead(wide){
  var j = JOB.job, pm = JOB.pm || {};
  var when = [j.start ? t('starts') + ' ' + dt(j.start) : '', j.end ? t('ends') + ' ' + dt(j.end) : ''].filter(Boolean).join(' · ');
  return h('section', { class: 'card ss-jhead', 'data-jobhead': j.id }, [wide ? h('div', { class: 'big', text: j.name }) : null,
    h('dl', { class: 'kv' }, [h('dt', { text: t('address') }), h('dd', null, [j.address || t('none'), j.maps ? h('span', null, [' · ', h('a', { href: j.maps, target: '_blank', rel: 'noopener', class: 'lnk', text: '📍 ' + t('maps') })]) : null]),
      h('dt', { text: t('po') }), h('dd', null, [j.po ? poRow(j.po) : t('none')]),
      h('dt', { text: t('dates') }), h('dd', { text: (when || t('ssNoDates')) + ' · ' + (j.pct || 0) + '% ' + t('done') }),
      h('dt', { text: pm.office ? t('office') : t('ssPmL') }), h('dd', null, [pm.office ? '' : (pm.name || t('office')), ' ', h('a', { href: telOf(pm.phone || OFFICE), 'data-pmcall': j.id, text: '📞 ' + (pm.phone || OFFICE) })])].concat(JOB.plan ? [   /* patch SUBPLANS */
      h('dt', { text: t('spPlanQ') }), h('dd', { 'data-plancontact': JOB.plan.role }, [JOB.plan.role === 'office' ? t('office') : JOB.plan.name, ' ', h('a', { href: telOf(JOB.plan.phone || OFFICE), text: '📞 ' + (JOB.plan.phone || OFFICE) })])] : []))]);
}
function jobNote(k){
  var R = JOB.photoRule;
  if (k === 'lien') return JOB.lien && JOB.lien.required ? h('div', { class: 'how', text: t('lien') }) : null;
  if (k === 'rule') return R ? h('div', { class: 'how photo-rule', text: R.invoiceOk ? t('photoRuleOk', { have: R.have }) : t('photoRule', { have: R.have, need: R.need }) }) : null;
  if (k === 'after') return R && R.afterNeed > 0 && (R.afterHave || 0) < R.afterNeed ? h('div', { class: 'how photo-rule', id: 'afterRule', text: t('afterRule', { have: R.afterHave || 0, need: R.afterNeed }) }) : null;   /* SUBAFTER */
  if (k === 'care') return JOB.care ? h('div', { class: 'how', id: 'careTip', role: 'note', style: 'background:#fff7ed;border-left:3px solid #f97316;padding:8px 10px;border-radius:6px;line-height:1.45' }, [h('b', { text: t('careT') }), h('div', { text: t('careX') })]) : null;   /* CARE */
  if (k === 'ins') return JOB.insurance ? h('div', { class: 'how', id: 'insTip', role: 'note', style: 'background:#eff6ff;border-left:3px solid #3b82f6;padding:6px 10px;border-radius:6px', text: '🎥 ' + t('insTip') }) : null;   /* SUBAFTER */
  return null;
}
/* 📂 everything else on the job (what the old Overview tab had): my schedule, inspections, the schedule, access codes, site notes, the customer, the PM */
function jobDetails(){
  var j = JOB.job, s = j.site || {}, pm = JOB.pm || {}, out = [];
  var msc = mySchedCard(); if (msc) out.push(msc);   /* patch SUBSCHED: 📅 My schedule for this job */
  var isc = inspCardSub(); if (isc) out.push(isc);   /* patch INSPECT2: 📋 Inspections on this job (my trade) + Request an inspection */
  var sch = JOB.schedule || [], ssc = ssCard();   /* patch SCHEDSYNC: 📅 Your schedule on <job> (my days + the job's key dates) — the old list when the server has no view */
  if (ssc) out.push(ssc); else if (!JOB.ssched) out.push(card(t('schedule'), sch.length ? sch.map(function(x){ return lateRow(x, h('div', { class: 'line' }, [h('span', { text: dts(x.date) }), h('span', { text: [x.time && x.endTime ? x.time + '–' + x.endTime : x.time, x.title].filter(Boolean).join(' · ') })])); }) : [h('div', { class: 'empty', text: t('noWeek') })]));
  out.push(codesCard(j.id));   /* patch X10 */
  var rows = [['gate', s.gate], ['parking', s.parking], ['hours', s.hours], ['dumpster', s.dumpster], ['power', s.power], ['water', s.water], ['notes', s.notes]].filter(function(x){ return x[1]; });
  out.push(card(t('site'), rows.length ? [h('dl', { class: 'info' }, [].concat.apply([], rows.map(function(x){ return [h('dt', { text: t(x[0]) }), h('dd', { text: x[1] })]; })))] : [h('div', { class: 'empty', text: t('none') })]));
  if (j.customer && (j.customer.name || j.customer.phone || j.customer.email)) out.push(card(t('customer'), [h('div', { class: 'sel' }, [h('b', { text: j.customer.name }), j.customer.phone ? h('div', null, [h('a', { href: telOf(j.customer.phone), text: j.customer.phone })]) : null, j.customer.email ? h('div', null, [h('a', { href: 'mailto:' + j.customer.email, text: j.customer.email })]) : null])]));
  out.push(contactCard(pm.office ? t('office') : t('pm'), pm.name, pm.phone, pm.email));   /* patch SUBPLANS: an Owner / Admin PM → the office line */
  var pc = JOB.plan; if (pc && !(pc.role === 'office' && pm.office)) out.push(contactCard(t('spPlanQ') + (pc.role === 'office' ? '' : ' — ' + t('spEst')), pc.role === 'office' ? t('office') : pc.name, pc.phone || OFFICE, pc.email));   /* patch SUBPLANS */
  return out.filter(Boolean);
}
/* patch SUBPORTAL3: the job's plans / drawings / specs and files shared with subs (opened in the portal) + 📐 Measure */
function docsCard(){
  var docs = JOB.docs || [], pid = JOB.job.id;
  return h('section', { class: 'card', 'data-subdocs': '1' }, [h('h2', { text: t('jobDocs') })].concat(docs.length ? docs.map(function(f){ return h('div', { class: 'doc plan' }, [h('span', { text: /pdf/.test(f.type) ? '📄' : /image/.test(f.type) ? '🖼️' : '📎' }), h('span', { class: 'grow', text: f.name }), h('button', { type: 'button', class: 'btn', 'data-subdoc': f.name, text: t('open'), on: { click: function(){ docOpen(f); } } }), h('button', { type: 'button', class: 'btn sm', 'data-subdoc-save': f.name, 'aria-label': t('dlPlan') + ' ' + f.name, text: '⬇', on: { click: function(){ docOpen(f, true); } } }), measureBtn(pid, f)]); }) : [h('div', { class: 'empty', text: t('spNoPlans') }), jobPlanReq()]));   /* patch SUBPLANS: 📄 Request plans */
}
/* patch DLFIX: a job's plan / document link is signed for 1 hour when the job opens — a sub who left the page open longer got the file store's
   "expired" error inside the viewer. Now: a link that has run out (or will within 2 minutes) is fetched fresh (p-job, with a quiet retry)
   before it opens; nothing comes back → the "message the estimator / PM" box with ↻ Try again. */
function pSignedOut(u){ var m = /[?&]token=([^&#]+)/.exec(String(u || '')); if (!m) return false; try { var p = JSON.parse(atob(decodeURIComponent(m[1]).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return !!p.exp && p.exp * 1000 < Date.now() + 120000; } catch (e) { return false; } }
/* patch PLANMARK: ⬇ on a job's plan — saves the file itself (a fresh link when the page's one ran out) */
function docSave(f){ var x = document.createElement('a'); x.href = f.url + (/\?/.test(f.url) ? '&' : '?') + 'download=' + encodeURIComponent(f.name); x.rel = 'noopener'; x.setAttribute('data-docsave', f.name); document.body.appendChild(x); x.click(); setTimeout(function(){ x.remove(); }, 0); }
function docOpen(f, save){
  if (f.url && !pSignedOut(f.url)) { (save ? docSave : viewer)(f); return; }
  var pid = JOB && JOB.job && JOB.job.id;
  dlTwice(function(){ return api('p-job', { projectId: pid }); }).then(function(r){
    if (JOB && r && r.docs) JOB.docs = r.docs;
    var g = (r && r.docs || []).find(function(x){ return x.name === f.name; });
    if (!g || !g.url) throw new Error('no link');
    (save ? docSave : viewer)(g);
  }).catch(function(e){ dlFail({ name: f.name, jobId: null, retry: function(){ docOpen(f, save); }, reason: (e && e.message) || 'doc', call: 'p-job' }); });
}
function jobPlanReq(){
  var q = JOB.planReq, pid = JOB.job.id;
  if (q && q.status === 'open') return h('div', { class: 'how', 'data-spreq': 'open', text: '✓ ' + t('spReqd') });
  var b = h('button', { type: 'button', class: 'btn gold', 'data-spreq': 'btn', text: t('spReqBtn') });
  b.addEventListener('click', function(){ busy(b, true);
    api('p-plan-request', { projectId: pid }).then(function(r){ JOB.planReq = (r && r.request) || { status: 'open' }; toast(t('spReqd')); drawJob(); }, function(e){ busy(b, false); toast(e.message, true); }); });
  return h('div', { class: 'btns' }, [b, planLine(JOB.plan)]);
}
/* Scope tab: the scope(s) → the change orders (a section under it, with their sign buttons) → plans & documents (→ on the phone, 📂 everything else on the job) */
/* patch SUBSCOPE (owner 12/9): what GrayCo assigned this sub on the job — Entire job, or their lines grouped by trade (words, qty, unit;
   never GrayCo's prices; the only amount is the sub's own agreed bid when there is one) */
function assignedCard(a){
  var kids = [h('div', { class: 'row' }, [h('h2', { text: '📋 ' + t('asTitle') }), pill(a.mode === 'job' ? t('asJob') : t('asPart'), 'ok')]),
    h('div', { class: 'muted', text: (a.mode === 'job' ? t('asJobTxt') : t('asPartTxt', { n: a.count, t: a.groups.length })) + (a.updated ? ' · ' + dt(a.updated) : '') })];
  (a.groups || []).forEach(function(g){ kids.push(h('div', { class: 'box', 'data-as-trade': g.trade }, [h('b', { text: g.trade })].concat(g.lines.map(function(l){ var q = [l.qty === '' || l.qty == null ? '' : String(l.qty), l.unit].filter(Boolean).join(' '); return h('div', { class: 'as-line' }, [h('span', { text: '• ' + l.desc }), q ? h('span', { class: 'muted', text: ' — ' + q }) : null, l.price ? h('b', { 'data-as-lp': '1', text: ' · ' + usd(l.price) }) : null]); })))); });
  if (a.budget) kids.push(h('div', { class: 'row total', 'data-as-budget': '1' }, [h('span', { class: 'muted', text: t('asBudget') }), h('b', { text: usd(a.budget) })]));   /* patch GIVESCOPE */
  if (a.price) kids.push(h('div', { class: 'row total' }, [h('span', { class: 'muted', text: t('asPrice') }), h('b', { text: usd(a.price) })]));
  var c = card(null, kids, 'scope'); c.setAttribute('data-assigned', a.mode); return c;
}
function scopePane(wide){
  var out = JOB.scopes.length ? JOB.scopes.map(scopeCard) : [card(t('scope'), [h('div', { class: 'empty', text: t('noScope') })])];
  if (JOB.assigned) out.unshift(assignedCard(JOB.assigned));   /* patch SUBSCOPE */
  out.push(h('div', { class: 'ss-sec', id: 'jobCos', 'data-cos': String(JOB.cos.length) }, [h('h2', { text: '➕ ' + t('cos') + (JOB.cos.length ? ' (' + JOB.cos.length + ')' : '') })]
    .concat(JOB.cos.length ? JOB.cos.map(scopeCard) : [card(null, [h('div', { class: 'empty', text: t('shNoCo') })])])));
  out.push(docsCard());
  if (!wide) out.push(h('div', { class: 'ss-sec', id: 'jobInfo' }, [h('h2', { text: t('shInfo') })].concat(jobDetails())));
  return out;
}
function scopeCard(x){
  var kids = [h('div', { class: 'row' }, [h('h2', { text: x.title || t(x.kind === 'co' ? 'cos' : 'scope') }), pill(x.status === 'accepted' ? t('accepted') : x.status === 'question' ? t('ask') : t('newScope'), x.status === 'accepted' ? 'ok' : 'now')]),
    h('div', { class: 'muted', text: t('version') + ' ' + x.version + ' · ' + dt(x.date) + (x.start ? ' · ' + t('starts') + ' ' + dt(x.start) : '') })];
  var xc = x.changes;   /* patch SCOPEVER: what changed since the version before */
  if (xc && x.status !== 'accepted') kids.push(h('div', { class: 'box', 'data-scope-upd': '1' }, [h('b', { text: t('scopeUpd') + ' (v' + xc.from + ' → v' + xc.to + ')' })].concat(
    (xc.added || []).map(function(v){ return h('div', { text: '+ ' + t('chAdded') + ': ' + v }); }), (xc.removed || []).map(function(v){ return h('div', { text: '− ' + t('chRemoved') + ': ' + v }); }),
    (xc.changed || []).map(function(v){ return h('div', { text: '~ ' + t('chChanged') + ': ' + v }); }), (xc.other || []).map(function(v){ return h('div', { text: '~ ' + v }); }))));
  if (x.lines.length) kids.push(h('div', { class: 'tblw' }, [h('table', { class: 'tbl' }, [h('thead', null, [h('tr', null, [t('area'), t('desc'), t('meas'), t('qty'), t('unit')].map(function(c){ return h('th', { text: c }); }))]),
    h('tbody', null, x.lines.map(function(l){ return h('tr', null, [h('td', { text: l.area }), h('td', { text: l.desc }), h('td', { text: l.meas }), h('td', { text: l.qty === '' ? '' : String(l.qty) }), h('td', { text: l.unit })]); }))])]));
  [['included', x.included], ['excluded', x.excluded], ['matGc', x.matGc], ['matSub', x.matSub], ['notes', x.notes]].forEach(function(r){ if (r[1]) kids.push(h('div', { class: 'box' }, [h('b', { text: t(r[0]) }), h('p', { class: 'pre', text: r[1] })])); });
  if (x.files.length) kids.push(h('div', { class: 'box' }, [h('b', { text: t('files') })].concat(x.files.map(function(f){ return h('div', { class: 'doc' }, [h('span', { text: /pdf/.test(f.type) ? '📄' : '🖼️' }), h('span', { class: 'grow', text: f.name }), h('button', { type: 'button', class: 'btn', text: t('open'), on: { click: function(){ viewer(f); } } })]); }))));
  if (x.photos.length) kids.push(h('div', { class: 'pics' }, x.photos.map(function(p, i){ return h('button', { type: 'button', on: { click: function(){ lightbox(x.photos.map(function(q){ return { f: q.url }; }), i); } } }, [h('img', { src: p.url, alt: p.name, loading: 'lazy' })]); })));
  kids.push(h('div', { class: 'row total' }, [h('span', { class: 'muted', text: x.kind === 'co' ? t('coTotal') : t('yourTotal') }), h('b', { text: usd(x.total) })]));
  if (x.status !== 'accepted') {
    var acc = h('button', { type: 'button', class: 'btn gold', 'data-accept': x.id, text: x.kind === 'co' ? t('accept') : t('acceptScope') });
    acc.addEventListener('click', function(){ signSheet(x); });   /* patch AUTO6: signed, not just accepted */
    var askB = h('button', { type: 'button', class: 'btn', 'data-ask': x.id, text: t('ask'), on: { click: function(){
      var q = h('textarea', { class: 'inp', rows: '4', id: 'qText' }), go = h('button', { type: 'button', class: 'btn gold', id: 'qSend', text: t('send') });
      var sh = sheet(t('ask'), [field(t('typeQ'), q), go]);
      go.addEventListener('click', function(){ busy(go, true); api('p-scope', { id: x.id, op: 'question', text: q.value }).then(function(){ sh.close(); toast(t('asked')); openJob(JOB.job.id, 'messages'); }, function(e){ busy(go, false); toast(e.message, true); }); });
    } } });
    kids.push(h('div', { class: 'btns' }, [acc, askB]));
  } else kids.push(h('div', { class: 'muted', text: (x.signedName ? '✍️ ' + t('signedBy', { n: x.signedName }) : t('accepted')) + ' · ' + dt(x.acceptedAt) }));
  if (x.question) kids.push(h('div', { class: 'how', text: t('asked') }));
  var sc = card(null, kids, 'scope'); sc.setAttribute('data-sec-id', x.id); return sc;   /* patch SUBHOME2: #co=<id> scrolls here */
}
/* ── patch AUTO6: sign a sub agreement / change order (typed name + drawn signature; the time, IP and version are
   recorded by the server). The pad is the customer portal's: points on a 600 × 200 pad. ── */
function makePad(){
  var cv = h('canvas', { class: 'sign-pad', width: '600', height: '200', 'aria-label': t('signDraw') });
  cv.style.cssText = 'width:100%;aspect-ratio:3/1;border:1px dashed #9AA5B1;border-radius:10px;background:#fff;touch-action:none;display:block';
  var ctx = cv.getContext('2d'), strokes = [], cur = null;
  function pt(e){ var r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(600, (e.clientX - r.left) * 600 / r.width)), Math.max(0, Math.min(200, (e.clientY - r.top) * 200 / r.height))]; }
  function redraw(){ ctx.clearRect(0, 0, 600, 200); ctx.strokeStyle = '#0F1D2F'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    strokes.forEach(function(st){ ctx.beginPath(); st.forEach(function(p, i){ if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); if (st.length === 1) ctx.lineTo(st[0][0] + 1, st[0][1]); ctx.stroke(); }); }
  cv.addEventListener('pointerdown', function(e){ if (strokes.length >= 38) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} cur = [pt(e)]; strokes.push(cur); redraw(); });
  cv.addEventListener('pointermove', function(e){ if (!cur || cur.length >= 590) return; e.preventDefault(); var p = pt(e), l = cur[cur.length - 1]; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 2) return; cur.push(p); redraw(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(n){ cv.addEventListener(n, function(){ cur = null; }); });
  return { el: cv, strokes: function(){ return strokes.map(function(st){ return st.map(function(p){ return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]; }); }); }, clear: function(){ strokes = []; cur = null; redraw(); } };
}
function signSheet(x){
  var pad = makePad();
  var nm = h('input', { type: 'text', class: 'inp', id: 'signName', maxlength: '80', autocomplete: 'name' });
  var ag = h('input', { type: 'checkbox', id: 'signAgree' });
  var msg = h('div', { class: 'muted', id: 'signMsg', role: 'status' });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'signGo', text: t('signBtn') });
  var agreeTxt = t(x.kind === 'co' ? 'signAgreeCo' : 'signAgreeScope', { amt: usd(x.total), v: x.version });
  var esg = window.GCLegal ? window.GCLegal.esignBox({ base: '' }) : null;   /* LEGAL2-patch: E-SIGN consent before the signature */
  var sh = sheet(t('signTitle') + ' — ' + (x.title || t(x.kind === 'co' ? 'cos' : 'scope')), [
    window.gcDocHead ? window.gcDocHead() : null,   /* patch LOGO */
    h('div', { class: 'row total' }, [h('span', { class: 'muted', text: x.kind === 'co' ? t('coTotal') : t('yourTotal') }), h('b', { text: usd(x.total) })]),
    (esg ? esg.el : null), field(t('signName'), nm), h('div', { class: 'muted', text: t('signDraw') }), pad.el,
    h('button', { type: 'button', class: 'btn', text: t('signClear'), on: { click: function(){ pad.clear(); } } }),
    h('label', { class: 'fld', style: 'display:flex;gap:8px;align-items:flex-start' }, [ag, h('span', { text: agreeTxt })]), go, msg]);
  go.addEventListener('click', function(){
    if (!esg) { msg.textContent = 'The consent form did not load. Please refresh this page.'; return; } if (!esg.ok()) { msg.textContent = 'Tick the box to agree to do business electronically.'; esg.el.scrollIntoView({ block: 'center' }); return; }
    if (nm.value.trim().length < 3) { msg.textContent = t('signNeedName'); nm.focus(); return; }
    if (!ag.checked) { msg.textContent = t('signNeedAgree'); return; }
    busy(go, true); msg.textContent = t('signing');
    api('p-scope', { id: x.id, op: 'sign', version: x.version, signName: nm.value, agree: true, esignConsent: esg.record(), strokes: pad.strokes() }).then(function(){ sh.close(); toast('✍️ ' + t('accepted')); openJob(JOB.job.id, JTAB); reloadHome(); }, function(e){ busy(go, false); msg.textContent = e.message; toast(e.message, true); });
  });
  return sh;
}
var JSEC_LAST = null;   /* the section a link / a jump scrolled to: scrolled to again once the photo grid above it has loaded */
function jumpTo(id){ JSEC_LAST = { sec: id, at: Date.now() }; var e = jobSecEl(id); if (e && e.scrollIntoView) try { e.scrollIntoView({ block: 'start' }); } catch (x) {} }
function dayPair(pid){   /* 📍 I'm here · ✅ Done for today */
  var hb = h('button', { type: 'button', class: 'btn', 'data-here': pid, text: t('here') }); hb.addEventListener('click', function(){ checkin(pid, 'here', hb); });
  var db = h('button', { type: 'button', class: 'btn', 'data-doneday': pid, text: t('doneDay') }); db.addEventListener('click', function(){ checkin(pid, 'done', db); });
  return [hb, db];
}
/* patch SUBHOME2: Photos tab = 📷 photos (+ I'm here / Done for today) → 📈 progress → 🔨 punch list; two buttons at the top jump down */
function photosTab(){ return photosPane().concat(progressPane(), punchPane()); }
function photosPane(){
  var pid = JOB.job.id, openP = (JOB.punch || []).filter(function(p){ return !p.done; }).length;
  var jump = h('div', { class: 'row ss-jump', 'data-photos-jump': '1', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, [
    h('button', { type: 'button', class: 'btn sm', 'data-jump': 'jobPunch', text: '🔨 ' + t('punch') + (openP ? ' (' + openP + ')' : ''), on: { click: function(){ jumpTo('jobPunch'); } } }),
    h('button', { type: 'button', class: 'btn sm', 'data-jump': 'jobProgress', text: '📈 ' + t('progress') + ' · ' + (JOB.job.pct || 0) + '%', on: { click: function(){ jumpTo('jobProgress'); } } })]);
  var box = card(t('photos'), [jump, h('div', { class: 'how', text: t('tipDuring') }), jobNote('rule'), jobNote('after'), jobNote('care'), jobNote('ins'),
    h('div', { class: 'btns3', style: 'grid-template-columns:1fr 1fr' }, [h('button', { type: 'button', class: 'btn gold', id: 'addPhotos', text: t('addPhotos'), on: { click: function(){ addPhotos(pid); } } }),
    h('button', { type: 'button', class: 'btn gold', id: 'addAfter', text: t('addAfter'), on: { click: function(){ addPhotos(pid, 'After'); } } })]),   /* SUBAFTER */
    h('div', { class: 'ss-day daybtns', 'data-daybtns': pid }, dayPair(pid)), h('div', { class: 'empty', id: 'phLoad', text: '…' })]);
  loadPhotos(JOB.job.id).then(function(list){
    var e = box.querySelector('#phLoad'); if (!e) return;
    if (!list.length) { e.textContent = t('noPhotos'); return; }
    e.remove();
    /* patch SUBPORTAL3: every photo of the job, newest day first, one group per day; the grid shows the small copies (lazy), a tap
       opens the picture */
    box.appendChild(h('div', { class: 'muted', id: 'phCount', text: t('phCount', { n: list.length }) }));
    var grid = h('div', { id: 'grid' }), day = null, row = null;
    list.forEach(function(p, i){
      var d = p.at || '';
      if (d !== day || !row) { day = d; grid.appendChild(h('div', { class: 'phday', 'data-phday': d || 'undated', text: d ? dt(d) : t('noDate') })); row = h('div', { class: 'pics' }); grid.appendChild(row); }
      row.appendChild(h('button', { type: 'button', 'aria-label': t('photos') + ' ' + (i + 1), class: 'ph' + (p.mine ? ' mine' : ''), on: { click: function(){ lightbox(list, i); } } },
        [h('img', { src: p.t, alt: '', loading: 'lazy', decoding: 'async', width: '160', height: '160' }), p.tag ? h('span', { class: 'phtag', text: p.tag }) : (p.mine ? h('span', { class: 'phtag', text: t('you') }) : null)]));
    });
    box.appendChild(grid);
    if (JSEC_LAST && Date.now() - JSEC_LAST.at < 10000) jumpTo(JSEC_LAST.sec);
  });
  return [box];
}
/* GrayCo Photos (netlify/functions/sub-photos): this job's photos only, never one marked "hidden from subs".
   The portal gives this sign-in a short photos code; without GrayCo Photos set up, the photos GrayCo shared and your own. */
var PCODE = null;
function photosCode(){ if (PCODE !== null) return Promise.resolve(PCODE); return api('p-photos-code').then(function(r){ PCODE = r.code || ''; return PCODE; }, function(){ PCODE = ''; return ''; }); }
function gphotos(body){
  return photosCode().then(function(code){
    if (!code) return null;
    return fetch('/.netlify/functions/sub-photos', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sub-token': code }, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store' })
      .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; });
  });
}
/* patch SUBPORTAL3: one call — the portal's own server applies the GrayCo Photos rules (every photo of the job but "Hidden from subs") */
function loadPhotos(pid){
  return api('p-photos', { projectId: pid }).then(function(r){ return (r.photos || []).map(function(p){ return { t: p.t || p.f, f: p.f || p.t, at: p.at || '', tag: p.tag || '', mine: !!p.mine }; }).filter(function(p){ return p.t && p.f; }); }, function(){ return []; });
}
/* a photo the sub took → the job's GrayCo Photos, tagged with the sub (false when GrayCo Photos is not there) */
function toGPhotos(file, pid, tag, note){
  return Promise.all([readFile(file), thumbOf(file)]).then(function(x){ var f = x[0]; return gphotos({ action: 'upload', jobId: pid, name: f.name, data: f.data, thumb: x[1] || undefined, tag: tag || 'During', note: note || '' }); }).then(function(j){ return !!(j && j.ok); }, function(){ return false; });
}
/* patch SUBPORTAL3: a 400 px copy for the photo grids (JPEG / PNG / WebP the phone can draw; none for others) */
function thumbOf(file){
  return new Promise(function(res){
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return res('');
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function(){ try { var k = Math.min(1, 400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.7).split(',')[1]); } catch (e) { res(''); } };
    img.onerror = function(){ URL.revokeObjectURL(url); res(''); };
    img.src = url;
  });
}
function addPhotos(pid0, tag0){
  var files = [], list = h('div', { class: 'muted', id: 'phList' }), note = h('input', { class: 'inp', id: 'phNote' }), tag = tag0 === 'After' ? 'After' : 'During';   /* SUBAFTER: During the job / Finished work (After) */
  var tip = h('div', { class: 'how', id: 'phTip', text: t(tag === 'After' ? 'tipAfter' : 'tipDuring') });
  var tb = function(k, l){ return h('button', { type: 'button', class: 'btn' + (tag === k ? ' gold' : ''), 'data-phtag': k, 'aria-pressed': tag === k ? 'true' : 'false', text: t(l), on: { click: function(){ tag = k; tip.textContent = t(k === 'After' ? 'tipAfter' : 'tipDuring'); Array.prototype.forEach.call(document.querySelectorAll('[data-phtag]'), function(b){ var on = b.getAttribute('data-phtag') === tag; b.className = 'btn' + (on ? ' gold' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); } } }); };
  var tagRow = h('div', { class: 'btns3' }, [tb('During', 'phDuring'), tb('After', 'phAfter')]);
  var add = function(fs){ files = files.concat(fs); list.textContent = files.map(function(f){ return f.name; }).join(', '); };
  var cam = h('button', { type: 'button', class: 'btn', id: 'phCam', text: t('takePhoto'), on: { click: function(){ picker('image/*', false, add, 'environment'); } } });   /* patch SUBPHOTOS: the phone's camera */
  var pick = h('button', { type: 'button', class: 'btn', id: 'phPick', text: t('choosePhotos'), on: { click: function(){ picker('image/*', true, add); } } });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'phSend', text: t('send') });
  var sh = sheet(t('photos'), [tagRow, tip, h('div', { class: 'btns3' }, [cam, pick]), list, field(t('photoNote'), note), go]);
  go.addEventListener('click', function(){
    if (!files.length) { toast(t('pickFile'), true); return; }
    busy(go, true);
    var pid = pid0 || JOB.job.id, sentG = 0;
    files.slice(0, 12).reduce(function(p, f){ return p.then(function(ids){ return toGPhotos(f, pid, tag, note.value).then(function(okG){ if (okG) { sentG++; return ids; } return upload(f, 'photo', pid).then(function(u){ ids.push(u.id); return ids; }); }); }); }, Promise.resolve([]))
      .then(function(ids){ return api('p-photos-add', { projectId: pid, uploadIds: ids, gphotos: sentG, note: note.value, tag: tag }); })
      .then(function(){ sh.close(); toast(t('saved')); if (JOB || !pid0) openJob(pid, 'photos'); else reloadHome(); }, function(e){ busy(go, false); toast(e.message, true); });
  });
}
function progressPane(){
  var pct = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(JOB.job.pct || 0), id: 'pgPct', class: 'range' });
  var pv = h('b', { text: (JOB.job.pct || 0) + '%' }); pct.addEventListener('input', function(){ pv.textContent = pct.value + '%'; });
  var note = h('textarea', { class: 'inp', rows: '3', id: 'pgNote' });
  var files = [], fl = h('span', { class: 'muted' });
  var pick = h('button', { type: 'button', class: 'btn', id: 'pgPick', text: t('addPhotos'), on: { click: function(){ picker('image/*', true, function(fs){ files = fs; fl.textContent = fs.length + ' 📷'; }); } } });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'pgSend', text: t('postProgress') });
  go.addEventListener('click', function(){
    busy(go, true); var pid = JOB.job.id;
    files.slice(0, 8).reduce(function(p, f){ return p.then(function(ids){ toGPhotos(f, pid, 'During', note.value); return upload(f, 'progress', pid).then(function(u){ ids.push(u.id); return ids; }); }); }, Promise.resolve([]))
      .then(function(ids){ return api('p-progress', { projectId: pid, pct: pct.value, note: note.value, uploadIds: ids }); })
      .then(function(){ toast(t('saved')); openJob(pid, 'progress'); }, function(e){ busy(go, false); toast(e.message, true); });
  });
  var hist = (JOB.progress || []).map(function(x){ return h('div', { class: 'post' }, [h('div', { class: 'row' }, [h('b', { text: x.pct + '% ' + t('done') }), h('span', { class: 'muted', text: tm(x.at) })]), x.note ? h('p', { text: x.note }) : null,
    x.photos.length ? h('div', { class: 'pics' }, x.photos.map(function(p, i){ return h('button', { type: 'button', on: { click: function(){ lightbox(x.photos.map(function(q){ return { f: q.url }; }), i); } } }, [h('img', { src: p.url, alt: '', loading: 'lazy' })]); })) : null]); });
  var pc = card('📈 ' + t('postProgress'), [h('div', { class: 'row' }, [h('span', { text: t('pct') }), pv]), pct, field(t('progressNote'), note), h('div', { class: 'row' }, [pick, fl]), go]); pc.id = 'jobProgress';
  return [pc, card(t('progress'), hist.length ? hist : [h('div', { class: 'empty', text: t('noProgress') })])];
}
function punchPane(){
  var items = JOB.punch || [];
  var pc = card('🔨 ' + t('punch'), items.length ? items.map(function(x){
    var kids = [h('div', { class: 'row' }, [h('b', { text: x.item }), x.done ? pill(t('isDone') + (x.doneAt ? ' ' + dt(x.doneAt) : ''), 'ok') : pill(x.due ? t('due') + ' ' + dt(x.due) : (x.priority || ''), 'now')])];
    if (x.details) kids.push(h('p', { class: 'muted', text: x.details }));
    if (x.photo) kids.push(h('div', { class: 'pics' }, [h('button', { type: 'button', on: { click: function(){ lightbox([{ f: x.photo.url }], 0); } } }, [h('img', { src: x.photo.url, alt: '' })])]));
    if (!x.done) kids.push(h('button', { type: 'button', class: 'btn gold', 'data-punch': x.id, text: '📷 ' + t('markDone'), on: { click: function(ev){
      var b = ev.currentTarget;
      picker('image/*', false, function(fs){ if (!fs[0]) return; busy(b, true); var pid = JOB.job.id;
        toGPhotos(fs[0], pid, 'Punch', x.item);
        upload(fs[0], 'punch', pid).then(function(u){ return api('p-punch', { projectId: pid, punchId: x.id, uploadId: u.id }); }).then(function(){ toast(t('saved')); openJob(pid, 'punch'); reloadHome(); }, function(e){ busy(b, false); toast(e.message, true); }); });
    } } }));
    return h('div', { class: 'post', 'data-sec-id': x.id }, kids);
  }) : [h('div', { class: 'empty', text: t('noPunch') })]);
  pc.id = 'jobPunch';
  return [pc];
}
function invoicesPane(){   /* patch SUBHOME2: + 💵 Invoice this job (⚡ Quick invoice) — it was on the Home card; the photo rule and lien note sit here too */
  return [card(t('invoices'), [jobNote('lien'), jobNote('rule'), h('div', { class: 'how', text: t('payRule') + (JOB.job.po ? ' ' + t('po') + ' ' + JOB.job.po : '') }),
    h('button', { type: 'button', class: 'btn gold', id: 'jobQuickInv', 'data-myjob-inv': JOB.job.id, text: t('ssInvBtn'), on: { click: function(){ quickInvoiceSheet(JOB.job.id); } } }),
    h('button', { type: 'button', class: 'btn', id: 'jobNewInv', text: t('newInvoice'), on: { click: function(){ invoiceSheet(JOB.job.id); } } }), mkButton(JOB.job.id, 'jobMakeInv')]
    .concat(JOB.invoices.length ? JOB.invoices.map(invRow) : [h('div', { class: 'empty', text: t('noInvoices') })]))];
}
var msgTimer = null;
function messagesPane(){
  var list = h('div', { class: 'msgs', id: 'msgList' }, [h('div', { class: 'empty', text: '…' })]);
  var box = h('textarea', { class: 'inp', rows: '2', id: 'msgText', placeholder: t('msgPh') });
  var files = [], fl = h('span', { class: 'muted' });
  var att = h('button', { type: 'button', class: 'btn', id: 'msgAttach', text: t('attach'), on: { click: function(){ picker('image/*,application/pdf', true, function(fs){ files = fs; fl.textContent = fs.map(function(f){ return f.name; }).join(', '); }); } } });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'msgSend', text: t('send') });
  var pid = JOB.job.id;
  function paint(ms){
    list.innerHTML = '';
    if (!ms.length) { list.appendChild(h('div', { class: 'empty', text: t('noMsgs') })); return; }
    ms.forEach(function(m){
      list.appendChild(h('div', { class: 'msg ' + (m.mine ? 'me' : 'them') }, [h('div', { class: 'who', text: (m.mine ? t('you') : m.by) + ' · ' + tm(m.at) }), m.text ? h('p', { text: m.text }) : null,
        m.files.length ? h('div', { class: 'mfiles' }, m.files.map(function(f){ return /^image\//.test(f.type) ? h('button', { type: 'button', class: 'mimg', 'aria-label': (LANG === 'es' ? 'Abrir foto' : 'Open photo') + (f.name ? ': ' + f.name : ''), on: { click: function(){ lightbox([{ f: f.url }], 0); } } }, [h('img', { src: f.url, alt: f.name })]) : h('button', { type: 'button', class: 'btn', text: '📄 ' + f.name, on: { click: function(){ viewer(f); } } }); })) : null,
        m.mine ? h('div', { class: 'rr', text: m.read ? '✓✓ ' + t('read') : '✓ ' + t('sentM') }) : null]));
    });
    list.scrollTop = list.scrollHeight;
  }
  function load(){ return api('p-msgs', { projectId: pid }).then(function(r){ paint(r.messages || []); JOB.unread = 0; var b = document.querySelector('[data-jtab="messages"]'); if (b) b.textContent = t('messages'); }, function(){}); }
  go.addEventListener('click', function(){
    if (!box.value.trim() && !files.length) return;
    busy(go, true);
    files.slice(0, 6).reduce(function(p, f){ return p.then(function(ids){ return upload(f, 'message', pid).then(function(u){ ids.push(u.id); return ids; }); }); }, Promise.resolve([]))
      .then(function(ids){ return api('p-send', { projectId: pid, text: box.value, uploadIds: ids }); })
      .then(function(){ box.value = ''; files = []; fl.textContent = ''; busy(go, false); return load(); }, function(e){ busy(go, false); toast(e.message, true); });
  });
  load();
  clearInterval(msgTimer); msgTimer = setInterval(function(){ if (JTAB === 'messages' && !document.hidden && document.getElementById('msgList')) load(); else clearInterval(msgTimer); }, 20000);
  return [card(t('messages'), [list, box, h('div', { class: 'row' }, [att, fl]), go])];
}
function paneFor(k, wide){
  if (k === 'photos') return photosTab();
  if (k === 'invoices') return invoicesPane();
  if (k === 'messages') return messagesPane();
  return scopePane(wide);
}
function jobSecEl(sec){
  if (!sec) return null;
  var e = document.getElementById(sec); if (e) return e;
  var all = document.querySelectorAll('[data-sec-id]');
  for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-sec-id') === sec) return all[i];
  return null;
}
function drawJob(){
  var main = document.getElementById('main'); main.innerHTML = '';
  ssCss();
  var wide = window.matchMedia('(min-width: 1000px)').matches;
  var nt = jtNorm(JTAB), sec = JSEC || nt[1] || null, sec2 = nt[1] || null; JTAB = nt[0]; JSEC = null;   /* patch SUBHOME2: an old tab name → its new tab + section */
  var bar = h('div', { class: 'jobbar' }, [h('button', { type: 'button', class: 'back', id: 'jobBack', text: t('back'), on: { click: function(){ JOB = null; draw(); } } }), h('b', { text: JOB.job.name })]);
  main.appendChild(bar);
  if (wide) {
    var left = h('aside', { class: 'col-l' }, [jobHead(true), s3Acts(JOB.job.id, JOB.job.status, true)].concat(jobDetails()));   /* patch SUBSIMPLE3 */
    var right = h('section', { class: 'col-r' }, [jtabs()].concat(paneFor(JTAB, true)));
    main.appendChild(h('div', { class: 'two' }, [left, right]));
  } else {
    main.appendChild(jobHead(false));
    main.appendChild(s3Acts(JOB.job.id, JOB.job.status, true));   /* patch SUBSIMPLE3 */
    main.appendChild(jtabs());
    paneFor(JTAB, false).forEach(function(p){ if (p) main.appendChild(p); });
  }
  markTabs();
  JSEC_LAST = null;
  if (sec) setTimeout(function(){ var k = jobSecEl(sec) ? sec : sec2; if (k) jumpTo(k); }, 0);
}
function openJob(pid, tab, sec){
  try { if (window._gcFieldWatch) window._gcFieldWatch.set({ view: 'job ' + String(tab || 'overview').replace(/[^a-z]/gi, '') }); } catch (e) {}   /* patch FIELDWATCH: never the job */
  JTAB = tab || 'scope'; JSEC = sec || null;
  return api('p-job', { projectId: pid }).then(function(r){ JOB = r; TAB = 'jobs'; window.scrollTo(0, 0); drawJob(); }, function(e){ toast(e.message, true); });
}
function lightbox(list, i){
  var img = h('img', { alt: '' }), count = h('span');
  function show(){ img.src = list[i].f; count.textContent = (i + 1) + ' / ' + list.length; }
  var ov = h('div', { class: 'lb', role: 'dialog' }, [h('div', { class: 'top' }, [h('button', { type: 'button', text: t('back'), on: { click: close } }), count, h('button', { type: 'button', 'aria-label': t('close'), text: '✕', on: { click: close } })]),
    h('div', { class: 'ph' }, [img]), list.length > 1 ? h('div', { class: 'nav' }, [h('button', { type: 'button', text: '‹', on: { click: function(){ i = (i - 1 + list.length) % list.length; show(); } } }), h('button', { type: 'button', text: '›', on: { click: function(){ i = (i + 1) % list.length; show(); } } })]) : null]);
  function close(){ if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', key); }
  function key(e){ if (e.key === 'Escape') close(); if (e.key === 'ArrowRight' && list.length > 1) { i = (i + 1) % list.length; show(); } if (e.key === 'ArrowLeft' && list.length > 1) { i = (i - 1 + list.length) % list.length; show(); } }
  document.addEventListener('keydown', key); show(); document.body.appendChild(ov);
}
function viewer(f){
  if (/pdf/.test(f.type)) {
    /* patch DLFIX: Android Chrome / Samsung Internet (and any browser that says it has no PDF viewer) show a PDF in a frame as a blank box — there the sheet
       has big 📄 Open / ⬇ Download buttons instead of the frame */
    var noPdf = false; try { noPdf = navigator.pdfViewerEnabled === false || /Android|SamsungBrowser/i.test(navigator.userAgent || ''); } catch (e) {}
    if (noPdf) { sheet(f.name, [h('div', { class: 'muted', text: f.name }), h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, [h('a', { class: 'btn gold', 'data-subdoc-open': f.name, href: f.url, target: '_blank', rel: 'noopener', text: '📄 ' + t('open') }), h('a', { class: 'btn', 'data-subdoc-dl': f.name, href: f.url + (/\?/.test(f.url) ? '&' : '?') + 'download=' + encodeURIComponent(f.name), rel: 'noopener', text: '⬇' })])]); return; }
    var sh = sheet(f.name, [window.gcDocHead ? window.gcDocHead() : null, h('iframe', { class: 'pdf', src: f.url, title: f.name }),   /* patch LOGO */ h('a', { class: 'btn', href: f.url, target: '_blank', rel: 'noopener', text: t('open') })]);
    sh.el.classList.add('wide'); return;
  }
  lightbox([{ f: f.url }], 0);
}

/* ── frame ── */
function markTabs(){ var k = s3TabOf(TAB);   /* patch SUBSIMPLE3: Schedule opens from Home, Pay from More */ Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function(b){ b.setAttribute('aria-selected', b.getAttribute('data-tab') === k ? 'true' : 'false'); }); }
function goTab(k){ TAB = k; JOB = null; draw(); window.scrollTo(0, 0); try { if (window._gcFieldWatch) window._gcFieldWatch.set({ view: k }); } catch (e) {} }   /* patch FIELDWATCH: + the tab name only */
function draw(){
  if (JOB) return drawJob();
  var main = document.getElementById('main'); main.innerHTML = '';
  if (!HOME) {   /* 12/22: a tab tapped before the home has loaded (slow signal, or the first try failed): wait for it, never a page error */
    main.appendChild(h('div', { class: 'skel', 'data-home-wait': '1' })); markTabs();
    if (session && !HOMING) { HOMING = true; reloadHome().then(function(){ HOMING = false; }); }
    return;
  }
  if (TAB === 'jobs') TAB = 'home';   /* patch SUBSIMPLE: Jobs is the first tab (home) */
  var parts = TAB === 'sched' ? schedTab() : TAB === 'bids' ? bidsTab() : TAB === 'pay' ? payTab() : TAB === 'papers' ? papersTab() : TAB === 'dash' ? dashTab() : TAB === 'more' ? moreTab() : home();   /* patch SUBSIMPLE3: + 🏠 Home · ☰ More */
  if (HOME && HOME.kind === 'partner') { var dnb = dnBanner(); if (dnb) main.appendChild(dnb); }   /* patch DENYNOTE: ⚠ a COI / W-9 GrayCo denied — at the top of every tab */
  var wide = false;   /* patch SUBSIMPLE: one simple column, top to bottom, on every screen */
  if (wide && TAB === 'home') {
    main.appendChild(h('div', { class: 'two' }, [h('aside', { class: 'col-l' }, parts.slice(0, 3)), h('section', { class: 'col-r' }, parts.slice(3))]));
  } else parts.forEach(function(p){ if (p) main.appendChild(p); });
  if (TAB === 'home') { var a2l = a2Line(); if (a2l) main.appendChild(a2l); }   /* patch A2HS */
  markTabs();
}
var HOMING = false;
function reloadHome(){ return api('p-home').then(function(r){ HOME = r; if (!JOB) draw(); paintHello(); }, function(){}); }
function paintHello(){
  var me = HOME.me || {};
  H.hello(t('hi') + ', ' + (String(me.name || '').split(/\s+/)[0] || ''), me.company + (me.trade ? ' · ' + me.trade : ''), '');
}
function setLang(l, tell){
  LANG = l === 'es' ? 'es' : 'en';
  try { localStorage.setItem('gc_lang', LANG); } catch (e) {}
  if (H && H.setLang) H.setLang(LANG);
  buildTabs(); a2Btn();
  if (HOME) { paintHello(); if (JOB) drawJob(); else draw(); }
  if (tell) api('p-lang', { lang: LANG }).catch(function(){});
}
function buildTabs(){
  var nav = document.getElementById('tabs'); if (!nav) return;
  var inner = nav.querySelector('.in'); inner.innerHTML = '';
  s3Css(); inner.style.gridTemplateColumns = 'repeat(5,minmax(0,1fr))';   /* patch SUBSIMPLE3 (owner 12/17, phone first): 📢 Bids · 🧰 My jobs · 🏠 Home (big, centered) · 👤 Profile · ☰ More */
  [['bids', t('s3Bids')], ['home', t('s3Jobs')], ['dash', t('s3Home')], ['papers', t('s3Prof')], ['more', t('s3More')]].forEach(function(x){
    inner.appendChild(h('button', { type: 'button', role: 'tab', class: 's3-tab' + (x[0] === 'dash' ? ' s3-home' : ''), 'data-tab': x[0], 'aria-selected': s3TabOf(TAB) === x[0] ? 'true' : 'false', text: x[1], on: { click: function(){ goTab(x[0]); } } }));
  });
  nav.hidden = false;
}

/* patch SUBSIGNUP (owner 11/11): "New subcontractor? Create your account" — from the portal's own sign-in screen. The bid site's
   register (netlify/functions/subportal.js): a sign-in + a sub profile that sees nothing until GrayCo approves it (Admin Approvals
   in the CRM) — unless the sub came from a job invite (?invite=…&job=…), which is approved at once. Then they sign in here. */
var SP = '/.netlify/functions/subportal';
Object.assign(L.en, { suTitle: 'Create your subcontractor account', suWhy: 'For subcontractors who want to work with GrayCo. GrayCo reviews every new account before you can see jobs or bid.',
  suFirst: 'First name', suLast: 'Last name', suCompany: 'Company name', suDba: 'DBA (optional)', suEmail: 'E-mail (this is your login)', suPhone: 'Mobile phone', suTrades: 'Your trade(s) — tap all that fit',
  suTradesPh: 'Drywall, paint, framing', suAddr: 'Business address', suCity: 'City', suState: 'State', suZip: 'ZIP', suLic: 'License numbers (optional)', suEin: 'EIN — last 4 digits (optional)',
  suPw: 'Password (8 or more characters)', suPw2: 'Password again', suAgree: 'I agree to the ', suAnd: ' and the ', suTerms: 'Sub Portal Terms of Use', suPriv: 'Sub Portal Privacy Notice', suGo: 'Create my account',
  suBack: '‹ Back to sign in', suNeed: 'Please fill in: {f}.', suEmailBad: 'Enter a valid e-mail address.', suPwShort: 'The password must be at least 8 characters.', suPwDiff: 'The two passwords do not match.',
  suAgreeNeed: 'Please agree to the Sub Portal Terms of Use and Privacy Notice.', suStateBad: 'Use the 2-letter state (TN, MS, AR …).', suEinBad: 'The EIN part is the last 4 digits only.',
  suDupT: 'Is your company already with GrayCo?', suDupX: 'We found a company that looks like yours. If one of these is you, sign in instead (or call GrayCo ' + OFFICE + ').', suDupWhy: 'matched on',
  suForce: 'That’s not us — create anyway', suTaken: 'That e-mail already has an account. Sign in with it — or tap “Forgot password?”.', suSignin: 'Sign in',
  suDoneT: 'Account created', suDone: 'Thanks — GrayCo reviews new accounts (usually the same day). We’ll e-mail you when you’re approved. Then sign in here with your e-mail.',
  suDoneInv: 'Thanks — you came with a GrayCo invite, so your account is approved. Sign in here with your e-mail.', suInvited: 'You’re invited to bid on {j}.', suInvitedAny: 'You’re invited to bid on a GrayCo job.',
  suName: 'Your name', suCrew: 'Crew size (optional)', suTradeOther: 'Other trade(s) — type them here', suArea: 'Service area — where you work', suAreaPh: 'Somewhere else? Type it (GrayCo reviews new ones)', suTravel: 'Will travel', suMilesFrom: 'miles from', suDesc: 'What your company does', suDescHint: '2–5 sentences: the work you do, the kind of jobs, your crew (40 characters at least).', suDescPh: 'Example: We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts.',
  ppLater: 'I have it — will send later', ppUpload: 'Upload', ppExemptS: 'Exempt (sole proprietor)',
  ppT: '📎 Your papers — optional', ppWhy: 'Upload these now for faster approval — a PDF or a phone photo is fine. With your W-9, general liability and workers’ comp on file, GrayCo can approve you and you can bid right away. No files handy? Tick “I have it — will send later”.',
  ppW9: 'W-9', ppGl: 'General liability certificate (COI)', ppWc: 'Workers’ comp certificate (COI)', ppExp: 'Expiration date', ppExempt: 'Exempt / sole proprietor — upload the TN workers’ comp exemption form instead',
  ppLic: 'License', ppLicState: 'State', ppLicType: 'Type (e.g. Electrical, General)', ppLicNum: 'Number', ppLicAdd: '＋ Add another license', ppFile: 'File (PDF or photo, 50 MB at most)',
  ppExpNeed: 'Add the expiration date for: {f}.', ppBig: '{f} is over 50 MB.', ppUp: 'Uploading your papers…', ppDone: '📎 {n} paper(s) uploaded — GrayCo sees them with your request.', ppFail: 'Some papers did not upload ({f}). Sign in and add them in My Documents.' });
Object.assign(L.es, { suTitle: 'Cree su cuenta de subcontratista', suWhy: 'Para subcontratistas que quieren trabajar con GrayCo. GrayCo revisa cada cuenta nueva antes de que usted pueda ver trabajos o licitar.',
  suFirst: 'Nombre', suLast: 'Apellido', suCompany: 'Nombre de la compañía', suDba: 'DBA (opcional)', suEmail: 'Correo (es su usuario)', suPhone: 'Celular', suTrades: 'Su(s) oficio(s) — toque todos los que hace',
  suTradesPh: 'Tabla roca, pintura, estructura', suAddr: 'Dirección del negocio', suCity: 'Ciudad', suState: 'Estado', suZip: 'Código postal', suLic: 'Números de licencia (opcional)', suEin: 'EIN — últimos 4 dígitos (opcional)',
  suPw: 'Contraseña (8 caracteres o más)', suPw2: 'Repita la contraseña', suAgree: 'Acepto los ', suAnd: ' y el ', suTerms: 'Términos de uso del Portal de Subcontratistas', suPriv: 'Aviso de privacidad del Portal de Subcontratistas', suGo: 'Crear mi cuenta',
  suBack: '‹ Volver a entrar', suNeed: 'Por favor llene: {f}.', suEmailBad: 'Escriba un correo válido.', suPwShort: 'La contraseña debe tener al menos 8 caracteres.', suPwDiff: 'Las dos contraseñas no son iguales.',
  suAgreeNeed: 'Por favor acepte los Términos de uso y el Aviso de privacidad.', suStateBad: 'Use el estado de 2 letras (TN, MS, AR …).', suEinBad: 'Del EIN solo los últimos 4 dígitos.',
  suDupT: '¿Su compañía ya está con GrayCo?', suDupX: 'Encontramos una compañía que se parece a la suya. Si es usted, entre en su cuenta (o llame a GrayCo ' + OFFICE + ').', suDupWhy: 'coincide en',
  suForce: 'No somos nosotros — crear de todos modos', suTaken: 'Ese correo ya tiene una cuenta. Entre con él — o toque “¿Olvidó la contraseña? Envíenme un código”.', suSignin: 'Entrar',
  suDoneT: 'Cuenta creada', suDone: 'Gracias — GrayCo revisa las cuentas nuevas (normalmente el mismo día). Le enviaremos un correo cuando esté aprobada. Después entre aquí con su correo.',
  suDoneInv: 'Gracias — usted vino con una invitación de GrayCo, así que su cuenta está aprobada. Entre aquí con su correo.', suInvited: 'Está invitado a licitar en {j}.', suInvitedAny: 'Está invitado a licitar en un trabajo de GrayCo.',
  suName: 'Su nombre', suCrew: 'Tamaño de la cuadrilla (opcional)', suTradeOther: 'Otro(s) oficio(s) — escríbalos aquí', suArea: 'Área de servicio — dónde trabaja', suAreaPh: '¿Otro lugar? Escríbalo (GrayCo revisa los nuevos)', suTravel: 'Viajo', suMilesFrom: 'millas desde', suDesc: 'Qué hace su compañía', suDescHint: '2–5 oraciones: el trabajo que hace, el tipo de trabajos, su cuadrilla (40 caracteres como mínimo).', suDescPh: 'Ejemplo: Instalamos y terminamos tablaroca en obras comerciales y multifamiliares en Memphis. Cuadrilla de 8 con elevadores propios.',
  ppLater: 'Lo tengo — lo envío después', ppUpload: 'Subir', ppExemptS: 'Exento (propietario único)',
  ppT: '📎 Sus documentos — opcional', ppWhy: 'Súbalos ahora para una aprobación más rápida — un PDF o una foto del celular sirve. Con su W-9, el seguro de responsabilidad general y el de compensación de trabajadores, GrayCo puede aprobarlo y usted puede licitar de inmediato. ¿No los tiene a mano? Marque “Lo tengo — lo envío después”.',
  ppW9: 'W-9', ppGl: 'Certificado de responsabilidad general (COI)', ppWc: 'Certificado de compensación de trabajadores (COI)', ppExp: 'Fecha de vencimiento', ppExempt: 'Exento / propietario único — suba el formulario de exención de TN',
  ppLic: 'Licencia', ppLicState: 'Estado', ppLicType: 'Tipo (p. ej. Eléctrica, General)', ppLicNum: 'Número', ppLicAdd: '＋ Agregar otra licencia', ppFile: 'Archivo (PDF o foto, 50 MB máximo)',
  ppExpNeed: 'Agregue la fecha de vencimiento de: {f}.', ppBig: '{f} pasa de 50 MB.', ppUp: 'Subiendo sus documentos…', ppDone: '📎 {n} documento(s) subidos — GrayCo los ve con su solicitud.', ppFail: 'Algunos documentos no se subieron ({f}). Entre y agréguelos en Mis documentos.' });
/* patch BIDSSAME: one line, every sign-up step — the same e-mail and password open the bid site */
Object.assign(L.en, { bsSame: 'Your e-mail and password also sign you in to GrayCo\u2019s bid site — jobs to bid, plans and your bids: ', bsSameAfter: 'Same sign-in for both.' });
Object.assign(L.es, { bsSame: 'Su correo y contraseña también le dan entrada al sitio de licitaciones de GrayCo — trabajos para licitar, planos y sus ofertas: ', bsSameAfter: 'La misma cuenta para los dos.' });
function bidsSame(){ return h('p', { class: 'bids-same', 'data-bids-same': '1', style: 'background:#FFF8E1;border:1px solid #F2D27A;border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.45' },
  ['🏗 ', t('bsSame'), h('a', { href: 'https://bids.grayco-cs.com', target: '_blank', rel: 'noopener', class: 'lnk', style: 'font-weight:700', text: 'bids.grayco-cs.com' }), '. ', t('bsSameAfter')]); }
var DUPWHY = { es: { 'company name': 'nombre de la compañía', address: 'dirección', phone: 'teléfono', EIN: 'EIN' } };
function suCss(){
  if (document.getElementById('gc-signup-css')) return;
  var st = document.createElement('style'); st.id = 'gc-signup-css';
  st.textContent = '.card.signup{max-width:680px;margin:0 auto;width:100%}.su-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}@media(min-width:620px){.su-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.su-grid .wide2{grid-column:1/-1}.su-grid.addr{grid-template-columns:minmax(0,1fr) 90px 120px}}' +
    '.su-agree{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45}.su-agree input{width:22px;height:22px;flex:0 0 22px;margin:1px 0 0}.su-dup{border:1px solid var(--gold);background:var(--goldBg);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px}' +
    '.su-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 6px}.su-grouped{display:block}.su-group{margin:0 0 6px}.su-gh{font:800 11px inherit;letter-spacing:.04em;text-transform:uppercase;color:#64748b;margin:6px 0 2px}.su-travel{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 6px}'
    + '.su-chips .chip{border:1px solid var(--line,#d6d3cc);background:#fff;border-radius:999px;padding:7px 12px;font:600 14px inherit;min-height:38px;cursor:pointer}.su-chips .chip.on{background:var(--navy,#0F1D2F);color:#fff;border-color:var(--navy,#0F1D2F)}' +
    '.su-papers{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px;margin:0}.su-papers legend{font-weight:700;padding:0 6px}.pp-row{display:flex;flex-direction:column;gap:6px;padding:8px 0;border-top:1px dashed var(--line,#e5e7eb)}' +
    '.pp-row [hidden]{display:none!important}.pp-opts{display:flex;flex-wrap:wrap;gap:6px 14px}.pp-opt{display:flex;gap:6px;align-items:center;font-size:14px;min-height:34px}.pp-opt input{width:20px;height:20px;margin:0}.su-grid.lic{grid-template-columns:70px minmax(0,1fr) minmax(0,1fr)}' +
    '.su-dup ul{margin:0;padding-left:18px}.su-req{color:#8a1c1c}.su-done{display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:center}.su-done .big{font-size:22px}';
  document.head.appendChild(st);
}
function sp(body){
  return fetch(SP, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', credentials: 'omit', body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { status: r.status, data: j || {} }; }); });
}
/* patch SIGNUPPAPERS (owner 11/12: "either check they have insurance, W-9 and workman's comp, or they can enter it — PDF or any document …
   get good info from them, not too much though, just what I need: their trades and some basic stuff"): ONE short screen — company,
   contact, e-mail (login), cell, city / state, trades (GrayCo's list + Other), service area and crew size (optional), the language
   (the page's EN / ES switch) — and the papers: W-9, general liability, workers' comp each "I have it — will send later" / 📎 Upload
   (PDF, a photo, Word …; the expiry date for insurance) / for workers' comp "Exempt (sole proprietor)"; one optional license row.
   "Will send later" is recorded as what they say (not a paper on file); bids still need the real papers (the bid-papers check). */
var ACCEPT_DOCS = 'application/pdf,image/*,.heic,.heif,.doc,.docx,.rtf,.odt,.txt,.pages';
var SU_TRADES = ['Drywall', 'Paint', 'Framing', 'Flooring', 'Tile', 'Roofing', 'TPO Roofing', 'EPDM Roofing', 'Metal Roofing', 'Siding', 'Electrical', 'Plumbing', 'HVAC', 'Concrete', 'Masonry', 'Insulation', 'Cabinets', 'Windows & Doors', 'Demolition', 'Landscaping', 'Cleaning', 'Metal stairs'];
function signup(opts){
  opts = opts || {};
  if (opts.lang) LANG = opts.lang === 'es' ? 'es' : 'en';
  suCss();
  var main = opts.main || document.getElementById('main'), keep = opts.keep || {};
  main.innerHTML = '';
  var box = h('section', { class: 'card signin signup', id: 'signupBox' });
  main.appendChild(box);
  var F = {}, TR = keep.tradesPicked || {};
  function inp(k, attrs){ var el = h('input', Object.assign({ class: 'inp', id: 'su_' + k, 'data-su': k }, attrs || {})); if (keep[k] != null) el.value = keep[k]; el.addEventListener('input', function(){ keep[k] = el.value; }); F[k] = el; return el; }
  function req(label){ return h('span', null, [label, h('span', { class: 'su-req', 'aria-hidden': 'true', text: ' *' })]); }
  function fld(label, el, cls, required){ return h('label', { class: 'fld' + (cls ? ' ' + cls : '') }, [required ? req(label) : h('span', { text: label }), el]); }
  var inviteNote = h('div', { class: 'how', id: 'suInvite', hidden: true });
  var err = h('div', { class: 'err', role: 'alert', id: 'suErr' }), dup = h('div', { id: 'suDup' });
  var agree = h('input', { type: 'checkbox', id: 'su_agree', 'data-su': 'agree' }); agree.checked = !!keep.agree; agree.addEventListener('change', function(){ keep.agree = agree.checked; });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'suGo', text: t('suGo') });
  box.appendChild(h('button', { type: 'button', class: 'back', id: 'suBack', style: 'align-self:flex-start', text: t('suBack'), on: { click: function(){ if (opts.back) opts.back(F.email && F.email.value.trim()); } } }));
  box.appendChild(h('h2', { text: t('suTitle') }));
  box.appendChild(h('p', { class: 'muted', text: t('suWhy') }));
  box.appendChild(bidsSame());   /* patch BIDSSAME */
  box.appendChild(inviteNote);
  box.appendChild(h('div', { class: 'su-grid' }, [fld(t('suCompany'), inp('company', { autocomplete: 'organization', maxlength: '120' }), '', true), fld(t('suName'), inp('name', { autocomplete: 'name', maxlength: '80' }), '', true),
    fld(t('suEmail'), inp('email', { type: 'email', inputmode: 'email', autocomplete: 'email', maxlength: '200' }), '', true), fld(t('suPhone'), inp('phone', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: '40' }), '', true)]));
  box.appendChild(h('div', { class: 'su-grid addr' }, [fld(t('suCity'), inp('city', { autocomplete: 'address-level2', maxlength: '80' }), '', true), fld(t('suState'), inp('state', { autocomplete: 'address-level1', maxlength: '2', style: 'text-transform:uppercase' }), '', true),
    fld(t('suCrew'), inp('crew', { type: 'number', inputmode: 'numeric', min: '1', max: '999' }))]));
  /* trades: GrayCo's list (the CRM's trades when the server has them) + Other */
  /* patch SUBTRADES (owner 12/9): GrayCo's ONE master trade list, grouped (Site work · Concrete & masonry · … · Suppliers), English /
     Spanish (/trades-core.js + the server's trade-list); a typed "Other" waits for the office — never a button for everyone */
  var chips = h('div', { class: 'su-chips su-grouped', id: 'suTrades', role: 'group' });
  var TCx = window._gcTrades || null;
  function chip(tr, label){ var b = h('button', { type: 'button', class: 'chip' + (TR[tr] ? ' on' : ''), 'data-su-trade': tr, 'aria-pressed': TR[tr] ? 'true' : 'false', text: label || tr });
    b.addEventListener('click', function(){ TR[tr] = !TR[tr]; keep.tradesPicked = TR; b.classList.toggle('on', !!TR[tr]); b.setAttribute('aria-pressed', TR[tr] ? 'true' : 'false'); }); return b; }
  function drawChips(list){ chips.innerHTML = ''; list.forEach(function(tr){ chips.appendChild(chip(tr)); }); }
  function drawGroups(groups){ chips.innerHTML = '';
    groups.forEach(function(g){ var row = h('div', { class: 'su-chips' }); (g.trades || []).forEach(function(x){ row.appendChild(chip(x.en, LANG === 'es' ? x.es : x.en)); });
      chips.appendChild(h('div', { class: 'su-group', 'data-su-group': g.id }, [h('div', { class: 'su-gh', text: LANG === 'es' ? g.es : g.en }), row])); }); }
  var kindQ = opts.acctType === 'supplier' ? 'supplier' : 'sub';
  if (TCx) drawGroups(TCx.groups(null, kindQ)); else drawChips(SU_TRADES);
  var AREAS = TCx ? TCx.areaGroups(null) : [], AR = keep.areasPicked || {};
  sp({ action: 'trade-list', kind: kindQ }).then(function(r){ var d = r && r.data; if (d && Array.isArray(d.groups) && d.groups.length) drawGroups(d.groups); else if (d && Array.isArray(d.trades) && d.trades.length) drawChips(d.trades);
    if (d && Array.isArray(d.areas) && d.areas.length) drawAreas(d.areas); }, function(){});
  box.appendChild(h('div', { class: 'fld' }, [req(t('suTrades')), chips, inp('tradeOther', { placeholder: t('suTradeOther'), maxlength: '120' })]));
  /* patch SUBTRADES: the service area — required, a picker (chips by state + "Will travel __ miles from <city>" + anything else typed) */
  var areaBox = h('div', { class: 'su-areas', id: 'suAreas' });
  function drawAreas(groups){ AREAS = groups; areaBox.innerHTML = '';
    groups.forEach(function(g){ var row = h('div', { class: 'su-chips' });
      (g.areas || []).forEach(function(x){ var b = h('button', { type: 'button', class: 'chip' + (AR[x.id] ? ' on' : ''), 'data-su-area': x.id, 'aria-pressed': AR[x.id] ? 'true' : 'false', text: LANG === 'es' ? x.es : x.en });
        b.addEventListener('click', function(){ AR[x.id] = !AR[x.id]; keep.areasPicked = AR; b.classList.toggle('on', !!AR[x.id]); b.setAttribute('aria-pressed', AR[x.id] ? 'true' : 'false'); }); row.appendChild(b); });
      areaBox.appendChild(h('div', { class: 'su-group', 'data-su-area-group': g.id }, [h('div', { class: 'su-gh', text: LANG === 'es' ? g.es : g.en }), row])); }); }
  drawAreas(AREAS);
  box.appendChild(h('div', { class: 'fld' }, [req(t('suArea')), areaBox,
    h('div', { class: 'su-travel' }, [h('span', { text: '🚚 ' + t('suTravel') }), inp('miles', { type: 'number', inputmode: 'numeric', min: '1', max: '2000', style: 'width:90px' }), h('span', { text: t('suMilesFrom') }), inp('travelFrom', { maxlength: '60', style: 'width:150px' })]),
    inp('area', { placeholder: t('suAreaPh'), maxlength: '200' })]));
  /* patch SUBPRICE / SUBTRADES: what the company does — required on every sign-up */
  var desc = h('textarea', { class: 'inp', id: 'su_desc', 'data-su': 'description', rows: '4', maxlength: '1000', placeholder: t('suDescPh') }); if (keep.desc) desc.value = keep.desc;
  desc.addEventListener('input', function(){ keep.desc = desc.value; }); F.desc = desc;
  box.appendChild(h('label', { class: 'fld' }, [req(t('suDesc')), desc, h('span', { class: 'how', text: t('suDescHint') })]));
  /* the papers */
  var pbox = h('fieldset', { class: 'su-papers', id: 'suPapers' });
  pbox.appendChild(h('legend', { text: t('ppT') }));
  pbox.appendChild(h('p', { class: 'how', id: 'ppWhy', text: t('ppWhy') }));
  function paperRow(k, label, exp, exempt){
    var name = 'pp_' + k, file = h('input', { type: 'file', class: 'inp', id: 'pp_' + k + 'f', accept: ACCEPT_DOCS, hidden: true }), date = exp ? h('input', { type: 'date', class: 'inp', id: 'pp_' + k + 'e', 'aria-label': t('ppExp') }) : null;
    var dateF = date ? fld(t('ppExp'), date) : null; if (dateF) dateF.hidden = true;
    var opts2 = [['later', t('ppLater')], ['upload', '📎 ' + t('ppUpload')]].concat(exempt ? [['exempt', t('ppExemptS')]] : []);
    var radios = h('div', { class: 'pp-opts' }, opts2.map(function(o){ var r = h('input', { type: 'radio', name: name, value: o[0], id: name + '_' + o[0] });
      r.addEventListener('change', function(){ file.hidden = !(o[0] === 'upload' || o[0] === 'exempt'); if (dateF) dateF.hidden = o[0] !== 'upload'; }); return h('label', { class: 'pp-opt' }, [r, h('span', { text: o[1] })]); }));
    return h('div', { class: 'pp-row', 'data-pp': k }, [h('b', { text: label }), radios, file, dateF]);
  }
  pbox.appendChild(paperRow('w9', t('ppW9'), false, false));
  pbox.appendChild(paperRow('gl', t('ppGl'), true, false));
  pbox.appendChild(paperRow('wc', t('ppWc'), true, true));
  pbox.appendChild(h('div', { class: 'pp-row', 'data-pp': 'lic' }, [h('b', { text: t('ppLic') }), h('div', { class: 'su-grid lic' }, [fld(t('ppLicState'), h('input', { class: 'inp', id: 'pp_ls', maxlength: '2', style: 'text-transform:uppercase' })),
    fld(t('ppLicType'), h('input', { class: 'inp', id: 'pp_lt', maxlength: '80' })), fld(t('ppLicNum'), h('input', { class: 'inp', id: 'pp_ln', maxlength: '60' }))]), h('input', { type: 'file', class: 'inp', id: 'pp_lf', accept: ACCEPT_DOCS })]));
  box.appendChild(pbox);
  box.appendChild(h('div', { class: 'su-grid' }, [fld(t('suPw'), inp('pw', { type: 'password', autocomplete: 'new-password', minlength: '8' }), '', true), fld(t('suPw2'), inp('pw2', { type: 'password', autocomplete: 'new-password', minlength: '8' }), '', true)]));
  box.appendChild(h('label', { class: 'su-agree' }, [agree, h('span', null, [t('suAgree'), h('a', { href: '#', 'data-href': '/sub-terms.html', text: t('suTerms') }), t('suAnd'), h('a', { href: '#', 'data-href': '/sub-privacy.html', text: t('suPriv') }), '.'])]));
  Array.prototype.forEach.call(box.querySelectorAll('a[data-href]'), function(a){ a.setAttribute('href', a.getAttribute('data-href')); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); });
  box.appendChild(dup); box.appendChild(err); box.appendChild(go);
  if (opts.invite) sp({ action: 'invite-info', invite: opts.invite, job: opts.job || '' }).then(function(r){
    if (!r.data || !r.data.ok) return;
    inviteNote.textContent = r.data.jobTitle ? t('suInvited', { j: r.data.jobTitle }) : t('suInvitedAny'); inviteNote.hidden = false;
    if (r.data.email && !F.email.value) { F.email.value = r.data.email; keep.email = r.data.email; }
  }, function(){});
  function v(k){ return String(F[k].value || '').trim(); }
  function choice(k){ var r = box.querySelector('input[name="pp_' + k + '"]:checked'); return r ? r.value : ''; }
  function papersPicked(){
    var out = [], bad = [], big = [], claimed = { w9: false, gl: false, wc: false, wcExempt: false };
    var g = function(id){ return document.getElementById(id) || { value: '', files: [] }; };
    var add = function(id, o, needExp, nm){ var f = g(id).files && g(id).files[0]; if (!f) return false; if (f.size > 50 * 1024 * 1024) { big.push(f.name); return true; } if (needExp && !o.expirationDate) { bad.push(nm); return true; } o.file = f; out.push(o); return true; };
    var c = choice('w9'); if (c === 'later') claimed.w9 = true; if (c === 'upload' && !add('pp_w9f', { type: 'w9', label: 'W-9' }, false, 'W-9')) claimed.w9 = true;
    c = choice('gl'); if (c === 'later') claimed.gl = true; if (c === 'upload' && !add('pp_glf', { type: 'insurance_general', label: 'General liability COI', expirationDate: g('pp_gle').value }, true, t('ppGl'))) claimed.gl = true;
    c = choice('wc'); if (c === 'later') claimed.wc = true;
    if (c === 'upload' && !add('pp_wcf', { type: 'insurance_workers_comp', label: 'Workers\' comp COI', expirationDate: g('pp_wce').value }, true, t('ppWc'))) claimed.wc = true;
    if (c === 'exempt') { claimed.wcExempt = true; add('pp_wcf', { type: 'insurance_workers_comp', label: 'Workers\' comp exemption (sole proprietor)', wcExempt: true }, false, t('ppWc')); }
    add('pp_lf', { type: 'license', licState: g('pp_ls').value.trim().toUpperCase(), licType: g('pp_lt').value.trim(), licNumber: g('pp_ln').value.trim() }, false, t('ppLic'));
    return { items: out, bad: bad, big: big, claimed: claimed };
  }
  function uploadPapers(token, picked){
    var done = [], failed = [];
    var one = function(o){
      return sp({ action: 'signup-upload', paperToken: token, name: o.file.name, size: o.file.size, type: o.file.type }).then(function(r){
        if (r.status !== 200 || !r.data.url) throw new Error((r.data && r.data.error) || 'upload');
        return fetch(r.data.url, { method: 'PUT', headers: { apikey: r.data.apikey || '', 'Content-Type': o.file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: o.file }).then(function(x){ if (!x.ok) throw new Error('upload ' + x.status);
          var it = Object.assign({}, o, { fileRef: r.data.path, fileName: o.file.name, fileSize: o.file.size, fileType: o.file.type }); delete it.file; done.push(it); });
      }).catch(function(){ failed.push(o.file.name); });
    };
    return picked.items.reduce(function(p, o){ return p.then(function(){ return one(o); }); }, Promise.resolve()).then(function(){
      if (!done.length) return { n: 0, failed: failed };
      return sp({ action: 'signup-papers', paperToken: token, items: done }).then(function(r){ return { n: r.status === 200 ? (r.data.saved || 0) : 0, failed: r.status === 200 ? failed : failed.concat(done.map(function(x){ return x.fileName; })) }; });
    });
  }
  function submit(force){
    err.textContent = ''; dup.innerHTML = '';
    var trades = Object.keys(TR).filter(function(k){ return TR[k]; }).concat(v('tradeOther').split(/[,;\n]+/).map(function(x){ return x.trim(); }).filter(Boolean)).slice(0, 30);
    var need = [['company', 'suCompany'], ['name', 'suName'], ['email', 'suEmail'], ['phone', 'suPhone'], ['city', 'suCity'], ['state', 'suState']].filter(function(x){ return !v(x[0]); });
    if (!trades.length) need.push(['tradeOther', 'suTrades']);
    var areaIds = Object.keys(AR).filter(function(k){ return AR[k]; }), miles = parseInt(v('miles'), 10) || 0;
    if (!areaIds.length && !miles && !v('area')) need.push(['area', 'suArea']);   /* patch SUBTRADES: required */
    if (v('desc').length < 40) need.push(['desc', 'suDesc']);
    if (need.length) { err.textContent = t('suNeed', { f: need.map(function(x){ return t(x[1]).replace(/ —.*$/, '').replace(/ \(.*\)$/, ''); }).join(', ') }); F[need[0][0]].focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v('email'))) { err.textContent = t('suEmailBad'); F.email.focus(); return; }
    if (!/^[A-Za-z]{2}$/.test(v('state'))) { err.textContent = t('suStateBad'); F.state.focus(); return; }
    if (String(F.pw.value).length < 8) { err.textContent = t('suPwShort'); F.pw.focus(); return; }
    if (F.pw.value !== F.pw2.value) { err.textContent = t('suPwDiff'); F.pw2.focus(); return; }
    if (!agree.checked) { err.textContent = t('suAgreeNeed'); agree.focus(); return; }
    var picked = papersPicked();
    if (picked.big.length) { err.textContent = t('ppBig', { f: picked.big.join(', ') }); return; }
    if (picked.bad.length) { err.textContent = t('ppExpNeed', { f: picked.bad.join(', ') }); return; }
    var body = { action: 'register', email: v('email').toLowerCase(), password: F.pw.value, force: force ? true : undefined,
      profile: { name: v('name'), company: v('company'), phone: v('phone'), trades: trades, businessCity: v('city'), businessState: v('state').toUpperCase(),
        serviceAreas: areaIds, travelMiles: miles || undefined, travelFrom: miles ? (v('travelFrom') || v('city')) : undefined, description: v('desc'), spForm: true,   /* patch SUBTRADES */
        serviceArea: areaIds.map(function(id){ var a = TCx ? TCx.areaLabel(id, 'en') : id; return a || id; }).concat(miles ? ['within ' + miles + ' miles of ' + (v('travelFrom') || v('city'))] : []).concat(v('area') ? [v('area')] : []).join(', ').slice(0, 400),
        numEmployees: v('crew'), lang: LANG, papersClaimed: picked.claimed, acctType: opts.acctType === 'supplier' ? 'supplier' : undefined } };   /* PORTALSIGNUP: 🧱 Supplier (portal-signup.js) */
    if (opts.invite) { body.invite = opts.invite; body.job = opts.job || ''; }
    busy(go, true);
    sp(body).then(function(r){
      busy(go, false);
      var d = r.data || {};
      if (r.status === 200 && d.duplicates && d.duplicates.length) {
        dup.appendChild(h('div', { class: 'su-dup', 'data-su-dup': '1' }, [h('b', { text: t('suDupT') }), h('span', { text: t('suDupX') }),
          h('ul', null, d.duplicates.map(function(x){ return h('li', { text: x.company + (x.dbaName ? ' (DBA ' + x.dbaName + ')' : '') + ' — ' + t('suDupWhy') + ' ' + (x.reasons || []).map(function(w){ return (DUPWHY[LANG] || {})[w] || w; }).join(', ') }); })),
          h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn', id: 'suDupSignin', text: t('suSignin'), on: { click: function(){ if (opts.back) opts.back(v('email')); } } }),
            h('button', { type: 'button', class: 'btn gold', id: 'suForce', text: t('suForce'), on: { click: function(){ submit(true); } } })])]));
        dup.scrollIntoView({ block: 'center' });
        return;
      }
      if (r.status === 409) {
        dup.appendChild(h('div', { class: 'su-dup', 'data-su-taken': '1' }, [h('span', { text: t('suTaken') }), h('button', { type: 'button', class: 'btn gold', id: 'suTakenSignin', text: t('suSignin'), on: { click: function(){ if (opts.back) opts.back(v('email')); } } })]));
        return;
      }
      if (r.status !== 200 || !d.ok) { err.textContent = d.error || t('failed'); return; }
      if (d.verify) return svCheckMail(body.email, d.message, String(body.profile && body.profile.phone || '').replace(/\D/g, '').length >= 10);   /* + patch LATECODE: they gave a cell → the texted code box */   /* SIGNUPVERIFY: confirm the e-mail first — nothing else until then */
      if (picked.items.length && d.paperToken) {
        busy(go, true); err.textContent = t('ppUp');
        return uploadPapers(d.paperToken, picked).then(function(u){ pendAfterSignup(opts, body.email, body.password, keep, function(){ busy(go, false); done(!!d.approved, body.email, u); }); });   /* patch SUBPEND */
      }
      busy(go, true); pendAfterSignup(opts, body.email, body.password, keep, function(){ busy(go, false); done(!!d.approved, body.email); });   /* patch SUBPEND: signed straight in (else the old "Account created → Sign in") */
    }, function(){ busy(go, false); err.textContent = t('loadFail'); });
  }
  go.addEventListener('click', function(){ submit(false); });
  function done(approved, email, pap){
    main.innerHTML = '';
    Object.keys(keep).forEach(function(k){ delete keep[k]; });
    main.appendChild(h('section', { class: 'card signin signup su-done', id: 'signupDone', 'data-approved': approved ? '1' : '0' }, [h('div', { class: 'big', text: '✅ ' + t('suDoneT') }),
      h('p', { text: approved ? t('suDoneInv') : t('suDone') }), email ? h('div', { class: 'muted', text: email }) : null, bidsSame(),   /* patch BIDSSAME */
      pap && pap.n ? h('p', { id: 'suPapersDone', text: t('ppDone', { n: pap.n }) }) : null, pap && pap.failed && pap.failed.length ? h('p', { class: 'err', id: 'suPapersFail', text: t('ppFail', { f: pap.failed.join(', ') }) }) : null,
      h('button', { type: 'button', class: 'btn gold', id: 'suDoneSignin', text: t('suSignin'), on: { click: function(){ if (opts.back) opts.back(email); } } })]));
    window.scrollTo(0, 0);
  }
  window.scrollTo(0, 0);
  return { el: box };
}

/* ── patch SUBSCHED (owner 11/12: "on the sub portal have where the subs can click the schedule they will do for the job when they get the job
   and that schedule will update our company schedule automatically … with address, PO and task"): 📅 My schedule for this job — on the job
   page (Overview). The sub adds entries (start, end or number of days, Sat/Sun or not, start time, task prefilled with their trade, crew,
   notes; the job's address and PO go with it, read-only) → GrayCo's company schedule by itself (portal-access p-sched; _lib/subsched.js).
   Change / cancel until the first day starts. ── */
Object.assign(L.en, { msT: '📅 My schedule for this job', msHow: 'Pick the days you will work this job. Your PM approves them before they go on GrayCo\'s schedule.', msAdd: '➕ Add my days', msNone: 'No days entered yet.',
  msStart: 'First day', msEnd: 'Last day', msOr: 'or number of work days', msWknd: 'Include Saturday / Sunday', msTime: 'Start time (optional)', msTask: 'Task — what you will do', msCrew: 'Crew size (optional)', msNotes: 'Notes (optional)',
  msSave: 'Send to my PM for approval', msSaved: 'Sent — waiting for your PM to approve', msUpd: 'Sent — the change waits for your PM to approve', msCanc: 'Sent — your PM will approve taking these days off', msEdit: '✏️ Change', msCancel: '✕ Cancel these days',
  msCancelQ: 'Take these days off GrayCo\'s schedule?', msCancelSure: 'Yes — take these days off', msLocked: '🔒 Started — message your PM to change it', msConf: '✅ Approved — on GrayCo\'s schedule', msWait: '✅ On GrayCo\'s schedule', msMove: '📨 GrayCo asks you to move this:',
  msDays: '{n} days', msDay: '1 day', msCrewN: 'Crew of {n}', msAddrPo: 'Goes with it (from the job):', msEditT: 'Change my days', msNewT: 'Add my days', msFrom: 'from', msPick: 'Pick the first day.' });
Object.assign(L.es, { msT: '📅 Mi horario para este trabajo', msHow: 'Escoja los días que va a trabajar en este trabajo. Su PM los aprueba antes de que entren al calendario de GrayCo.', msAdd: '➕ Agregar mis días', msNone: 'Todavía no ha puesto días.',
  msStart: 'Primer día', msEnd: 'Último día', msOr: 'o número de días de trabajo', msWknd: 'Incluir sábado / domingo', msTime: 'Hora de inicio (opcional)', msTask: 'Tarea — lo que va a hacer', msCrew: 'Tamaño del equipo (opcional)', msNotes: 'Notas (opcional)',
  msSave: 'Mandar a mi PM para aprobar', msSaved: 'Enviado — esperando que su PM lo apruebe', msUpd: 'Enviado — el cambio espera la aprobación de su PM', msCanc: 'Enviado — su PM aprobará quitar estos días', msEdit: '✏️ Cambiar', msCancel: '✕ Cancelar estos días',
  msCancelQ: '¿Quitar estos días del calendario de GrayCo?', msCancelSure: 'Sí — quitar estos días', msLocked: '🔒 Ya empezó — mándele un mensaje a su PM para cambiarlo', msConf: '✅ Aprobado — en el calendario de GrayCo', msWait: '✅ En el calendario de GrayCo', msMove: '📨 GrayCo le pide mover esto:',
  msDays: '{n} días', msDay: '1 día', msCrewN: 'Equipo de {n}', msAddrPo: 'Va con esto (del trabajo):', msEditT: 'Cambiar mis días', msNewT: 'Agregar mis días', msFrom: 'desde', msPick: 'Escoja el primer día.' });
/* patch SCHEDREVIEW (owner 12/13): every pick / change waits for the PM — "⏳ Pending" until approved; nothing is on GrayCo's schedule before */
Object.assign(L.en, { srPend: '⏳ Pending — waiting for your PM to approve. Not on GrayCo\'s schedule yet.', srChg: '⏳ Change pending — your PM approves it first. Until then your approved days stay:', srCanc: '⏳ Cancel pending — your PM approves it first. Until then these days stay on the schedule.',
  srDecl: '✖ Not approved by your PM:', srDeclHow: 'Change the days and send them again, or message your PM.', tmT: '📅 Tomorrow', tmNone: 'Nothing on GrayCo\'s schedule for you tomorrow.', tmHow: 'Your work on GrayCo\'s schedule for tomorrow. Can\'t make it? Tap the job and use "Can\'t make it / running late".',
  toT: '📱 Schedule text reminders', toHow: 'Get a text about an hour before each scheduled start. Off unless you turn it on. Never between 6 PM and 7 AM. Reply STOP any time to stop.', toOn: 'Text me schedule reminders', toSaved: 'Saved', toNotReady: 'GrayCo\'s texting is not set up yet — your choice is saved and texts start once it is.', toBlocked: 'GrayCo turned schedule texts off for your company — ask your PM.' });
Object.assign(L.es, { srPend: '⏳ Pendiente — esperando que su PM lo apruebe. Todavía no está en el calendario de GrayCo.', srChg: '⏳ Cambio pendiente — su PM lo aprueba primero. Mientras tanto sus días aprobados se quedan:', srCanc: '⏳ Cancelación pendiente — su PM la aprueba primero. Mientras tanto estos días siguen en el calendario.',
  srDecl: '✖ Su PM no lo aprobó:', srDeclHow: 'Cambie los días y mándelos otra vez, o escríbale a su PM.', tmT: '📅 Mañana', tmNone: 'Nada para usted en el calendario de GrayCo mañana.', tmHow: 'Su trabajo en el calendario de GrayCo para mañana. ¿No puede ir? Abra el trabajo y use "No puedo ir / voy tarde".',
  toT: '📱 Recordatorios por texto', toHow: 'Reciba un texto como una hora antes de cada inicio programado. Apagado a menos que lo prenda. Nunca entre 6 PM y 7 AM. Responda STOP para parar.', toOn: 'Mandarme recordatorios por texto', toSaved: 'Guardado', toNotReady: 'Los textos de GrayCo todavía no están listos — su opción queda guardada y empiezan cuando estén.', toBlocked: 'GrayCo apagó los textos para su compañía — pregúntele a su PM.' });
function srState(e){
  var box = 'background:#fffbeb;color:#78350f;border-left:3px solid #d97706';
  if (e.appr === 'pending') return h('div', { class: 'how', 'data-ms-state': 'pending', style: box, text: t('srPend') });
  if (e.appr === 'declined') return h('div', { class: 'how', 'data-ms-state': 'declined', style: 'background:#fef2f2;color:#7f1d1d;border-left:3px solid #dc2626' }, [h('b', { text: t('srDecl') }), h('div', { text: (e.declined && e.declined.note) || '' }), h('div', { class: 'muted', text: t('srDeclHow') })]);
  if (e.prop && e.prop.cancel) return h('div', { class: 'how', 'data-ms-state': 'cancel-pending', style: box, text: t('srCanc') });
  if (e.prop) return h('div', { class: 'how', 'data-ms-state': 'change-pending', style: box }, [h('div', { text: t('srChg') + ' ' + msLine(e) }), h('div', { text: '→ ' + msLine(e.prop) })]);
  return null;
}
function tomorrowCard(){
  var T = HOME && HOME.tomorrow; if (!T || !T.day) return null;
  var L2 = T.items || [];
  return h('section', { class: 'card', 'data-tomorrow': T.day }, [h('h2', { text: t('tmT') + ' · ' + dts(T.day) }), h('div', { class: 'muted', text: L2.length ? t('tmHow') : t('tmNone') })].concat(L2.map(function(x){
    return h('div', { class: 'post', 'data-tm-item': x.id }, [h('div', { class: 'row' }, [h('b', { text: x.job }), x.time ? h('span', { class: 'muted', text: x.time }) : null]), x.title ? h('div', { text: x.title }) : null,
      x.address ? h('div', null, [h('span', { text: x.address }), ' ', x.maps ? h('a', { href: x.maps, target: '_blank', rel: 'noopener', class: 'lnk', text: '📍 ' + t('maps') }) : null]) : null,
      h('button', { type: 'button', class: 'lnk', text: t('open') + ' ›', on: { click: function(){ openJob(x.pid, 'scope'); } } })]);
  })));
}
function textOptCard(){
  var O = (HOME && HOME.textOpt) || { on: false, ready: false };
  var cb = h('input', { type: 'checkbox', id: 'toOn' }); cb.checked = !!O.on; if (O.blocked) cb.disabled = true;
  var msg = h('div', { class: 'muted', id: 'toMsg', role: 'status', text: O.blocked ? t('toBlocked') : (O.on && !O.ready ? t('toNotReady') : '') });
  cb.addEventListener('change', function(){
    cb.disabled = true;
    api('p-textopt', { on: cb.checked }).then(function(r){ cb.disabled = false; if (HOME) HOME.textOpt = r.textOpt; cb.checked = !!(r.textOpt && r.textOpt.on); msg.textContent = r.textOpt && r.textOpt.on && !r.textOpt.ready ? t('toNotReady') : ''; toast(t('toSaved')); },
      function(x){ cb.disabled = false; cb.checked = !cb.checked; toast(x.message, true); });
  });
  return h('section', { class: 'card', id: 'textOpt', 'data-text-opt': O.on ? 'on' : 'off' }, [h('h2', { text: t('toT') }), h('div', { class: 'muted', text: t('toHow') }),
    h('label', { class: 'fld', style: 'flex-direction:row;align-items:center;gap:8px;margin-top:8px' }, [cb, h('span', { text: t('toOn') })]), msg]);
}
function msTime(v){ var m = /^(\d{2}):(\d{2})$/.exec(String(v || '')); if (!m) return ''; var hr = +m[1], ap = hr >= 12 ? 'PM' : 'AM'; hr = hr % 12 || 12; return hr + ':' + m[2] + ' ' + ap; }
function msLine(e){ var n = (e.days || []).length; if (e.est) return t('msEstLine', { a: dts(e.start), b: dts(e.end || e.start) }) + (e.time ? ' · ' + t('msFrom') + ' ' + msTime(e.time) : '');   /* patch SUBEST */
  return dts(e.start) + (e.end && e.end !== e.start ? ' – ' + dts(e.end) : '') + ' · ' + (n === 1 ? t('msDay') : t('msDays', { n: n })) + (e.time ? ' · ' + t('msFrom') + ' ' + msTime(e.time) : ''); }
function mySchedCard(){
  var M = JOB.mySched; if (!M) return null;
  var j = JOB.job || {}, kids = [h('div', { class: 'muted', text: t('msHow') })];
  var list = M.entries || [];
  if (!list.length) kids.push(h('div', { class: 'empty', id: 'msNone', text: t('msNone') }));
  list.forEach(function(e){
    var st = e.moveAsk ? h('div', { class: 'how', 'data-ms-move': e.id, style: 'background:#fff7ed;color:#7c2d12;border-left:3px solid #f97316' }, [h('b', { text: t('msMove') }), h('div', { text: e.moveAsk.text })])
      : srState(e) || h('div', { class: 'muted', 'data-ms-state': e.confirmed ? 'confirmed' : 'waiting', text: e.confirmed ? t('msConf') : t('msWait') });
    var acts = e.editable ? h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn', 'data-ms-edit': e.id, text: t('msEdit'), on: { click: function(){ msForm(e); } } }),
      h('button', { type: 'button', class: 'btn', 'data-ms-cancel': e.id, text: t('msCancel'), on: { click: function(ev){ msCancel(e, ev.currentTarget); } } })]) : h('div', { class: 'muted', 'data-ms-locked': e.id, text: t('msLocked') });
    kids.push(h('div', { class: 'post', 'data-ms-entry': e.id }, [h('div', { class: 'row' }, [h('b', { text: e.task }), e.crew ? h('span', { class: 'pill now', text: t('msCrewN', { n: e.crew }) }) : null]),
      h('div', { 'data-ms-dates': e.id, text: msLine(e) }), e.notes ? h('p', { class: 'pre muted', text: e.notes }) : null, st, acts]));
  });
  kids.push(h('button', { type: 'button', class: 'btn gold', id: 'msAdd', text: t('msAdd'), on: { click: function(){ msForm(null); } } }));
  return h('section', { class: 'card', id: 'mySched', 'data-pid': j.id }, [h('h2', { text: t('msT') })].concat(kids));
}
function msApply(r, word){ if (JOB && r) JOB.mySched = { today: r.today, job: r.job, entries: r.entries || [] }; toast(t(word)); drawJob(); var c = document.getElementById('mySched'); if (c && c.scrollIntoView) try { c.scrollIntoView({ block: 'nearest' }); } catch (x) {} }
function msCancel(e, btn){
  if (btn && !btn.hasAttribute('data-ms-sure')) { btn.setAttribute('data-ms-sure', '1'); btn.textContent = t('msCancelSure'); btn.title = t('msCancelQ'); return; }   /* patch PORTALQA: a second tap confirms, in the page (was a blocking confirm) */
  busy(btn, true);
  api('p-sched', { projectId: JOB.job.id, op: 'cancel', id: e.id, lang: LANG }).then(function(r){ msApply(r, 'msCanc'); }, function(x){ busy(btn, false); toast(x.message, true); });
}
function msForm(e){
  var M = JOB.mySched || {}, J = M.job || {}, today = M.today || todayYmd();
  var st = h('input', { type: 'date', class: 'inp', id: 'msStart', min: today, value: e ? e.start : '' });
  var en = h('input', { type: 'date', class: 'inp', id: 'msEnd', min: today, value: e ? e.end : '' });
  var nd = h('input', { type: 'number', class: 'inp', id: 'msDaysN', min: '1', max: '60', inputmode: 'numeric', placeholder: '1' });
  var wk = h('input', { type: 'checkbox', id: 'msWknd' }); if (e && e.weekends) wk.checked = true;
  var tm = h('input', { type: 'time', class: 'inp', id: 'msTime', value: e ? e.time : '' });
  var tk = h('input', { type: 'text', class: 'inp', id: 'msTask', maxlength: '120', value: e ? e.task : (J.task || (HOME && HOME.me && HOME.me.trade) || '') });
  var cr = h('input', { type: 'number', class: 'inp', id: 'msCrew', min: '1', max: '99', inputmode: 'numeric', value: e && e.crew ? String(e.crew) : '' });
  var nt = h('textarea', { class: 'inp', id: 'msNotes', rows: '3', maxlength: '500' }); nt.value = e ? (e.notes || '') : '';
  var err = h('div', { class: 'err', role: 'alert', id: 'msErr' });
  st.addEventListener('change', function(){ if (!en.value || en.value < st.value) en.value = st.value; en.min = st.value || today; });
  nd.addEventListener('input', function(){ if (nd.value) en.value = ''; });
  en.addEventListener('change', function(){ if (en.value) nd.value = ''; });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'msSave', text: t('msSave') });
  /* patch SUBEST (owner 12/17): 📆 Pick days (day by day) · ➡️ Start → finish (an estimated start and finish, for a sub who does not plan day by day) */
  var est = !!(e && e.est), fStart = field(t('msStart'), st), fEnd = field(t('msEnd'), en), fN = field(t('msOr'), nd), fW = h('label', { class: 'fld', style: 'flex-direction:row;align-items:center;gap:8px' }, [wk, h('span', { text: t('msWknd') })]);
  var mb = function(k, label){ return h('button', { type: 'button', class: 'btn', 'data-ms-mode': k, text: label, on: { click: function(){ est = k === 'range'; paintMode(); } } }); };
  var modeRow = h('div', { class: 'btns3', id: 'msMode', role: 'group' }, [mb('days', t('msModeDays')), mb('range', t('msModeRange'))]), modeHow = h('div', { class: 'muted', id: 'msModeHow' });
  function paintMode(){ [].forEach.call(modeRow.children, function(b){ var on = (b.getAttribute('data-ms-mode') === 'range') === est; b.className = 'btn' + (on ? ' gold' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    fStart.firstChild.textContent = t(est ? 'msEstStart' : 'msStart'); fEnd.firstChild.textContent = t(est ? 'msEstEnd' : 'msEnd'); fN.style.display = est ? 'none' : ''; fW.style.display = est ? 'none' : ''; if (est) { nd.value = ''; wk.checked = false; }
    modeHow.textContent = t(est ? 'msModeRangeHow' : 'msModeDaysHow'); }
  paintMode();
  var sh = sheet(e ? t('msEditT') : t('msNewT'), [
    h('div', { class: 'box', id: 'msJobInfo' }, [h('b', { text: t('msAddrPo') }), h('div', { 'data-ms-addr': '1', text: t('address') + ': ' + (J.address || t('none')) }), h('div', { 'data-ms-po': '1', text: t('po') + ' ' + (J.po || t('none')) })]),
    modeRow, modeHow, fStart, fEnd, fN, fW,
    field(t('msTime'), tm), field(t('msTask'), tk), field(t('msCrew'), cr), field(t('msNotes'), nt), err, go]);
  go.addEventListener('click', function(){
    err.textContent = '';
    if (!st.value) { err.textContent = t('msPick'); return; }
    if (est && !en.value) { err.textContent = t('msEstNeed'); return; }
    busy(go, true);
    var body = { projectId: JOB.job.id, op: 'save', id: e ? e.id : undefined, est: est, start: st.value, end: est ? en.value : nd.value ? '' : (en.value || st.value), days: est ? undefined : nd.value || undefined, weekends: est ? false : wk.checked, time: tm.value, task: tk.value, crew: cr.value, notes: nt.value, lang: LANG };
    api('p-sched', body).then(function(r){ sh.close(); msApply(r, e ? 'msUpd' : 'msSaved'); }, function(x){ busy(go, false); err.textContent = x.message; });
  });
  return sh;
}

/* ── patch INSPECT2 (owner: "make sure in portals or on all jobs we can schedule inspections"): 📋 Inspections on the job page —
   the job's inspections that touch the sub's trade (all of them when no trade is set): date, time, type, status; and
   "📋 Request an inspection" (type, preferred day, note) → a To-Do card for the job's PM (the superintendent on a commercial
   job), who books it (portal-access p-insp-req; _lib/inspect2.js). Nothing internal (notes, inspector, phone) is sent. ── */
Object.assign(L.en, { inT: '📋 Inspections', inNone: 'No inspections on your part of this job yet.', inReq: '📋 Request an inspection', inType: 'Kind of inspection', inDay: 'Day you would like',
  inNote: 'Note for your PM (optional)', inSend: 'Send the request', inSent: 'Sent — your PM will book it and you will see it here', inAsked: '⏳ Requested — waiting for your PM to book it', inBooked: '✅ Booked by GrayCo',
  inSt_scheduled: 'Scheduled', inSt_passed: 'Passed', inSt_failed: 'Failed — your PM will send the fix list', inSt_partial: 'Partly passed — your PM will send the fix list', inPick: 'Pick the day.', inMine: 'My requests', inUp: 'Coming up', inPast: 'Past' });
Object.assign(L.es, { inT: '📋 Inspecciones', inNone: 'Todavía no hay inspecciones de su parte de este trabajo.', inReq: '📋 Pedir una inspección', inType: 'Tipo de inspección', inDay: 'Día que prefiere',
  inNote: 'Nota para su PM (opcional)', inSend: 'Enviar la solicitud', inSent: 'Enviado — su PM la programa y la verá aquí', inAsked: '⏳ Pedida — esperando que su PM la programe', inBooked: '✅ Programada por GrayCo',
  inSt_scheduled: 'Programada', inSt_passed: 'Aprobada', inSt_failed: 'No aprobada — su PM le manda lo que hay que arreglar', inSt_partial: 'Aprobada en parte — su PM le manda lo que hay que arreglar', inPick: 'Escoja el día.', inMine: 'Mis solicitudes', inUp: 'Próximas', inPast: 'Anteriores' });
function inspCardSub(){
  if (!JOB || !Array.isArray(JOB.inspections)) return null;
  var j = JOB.job || {}, list = JOB.inspections, reqs = JOB.inspReqs || [], kids = [];
  var row = function(x){ return h('div', { class: 'line', 'data-insp-id': x.id, 'data-insp-st': x.status }, [h('span', { text: dts(x.date) + (x.window ? ' · ' + x.window : '') }), h('span', { text: x.type + ' · ' + t('inSt_' + x.status) })]); };
  var up = list.filter(function(x){ return x.upcoming; }), past = list.filter(function(x){ return !x.upcoming; });
  if (!list.length) kids.push(h('div', { class: 'empty', id: 'inNone', text: t('inNone') }));
  if (up.length) { kids.push(h('div', { class: 'muted', text: t('inUp') })); up.forEach(function(x){ kids.push(row(x)); }); }
  if (past.length) { kids.push(h('div', { class: 'muted', style: 'margin-top:6px', text: t('inPast') })); past.slice(0, 10).forEach(function(x){ kids.push(row(x)); }); }
  if (reqs.length) { kids.push(h('div', { class: 'muted', style: 'margin-top:6px', text: t('inMine') })); reqs.slice().reverse().forEach(function(r){ kids.push(h('div', { class: 'line', 'data-insp-req': r.id, 'data-req-st': r.state }, [h('span', { text: dts(r.date) + ' · ' + r.type }), h('span', { text: t(r.state === 'scheduled' ? 'inBooked' : 'inAsked') })])); }); }
  kids.push(h('button', { type: 'button', class: 'btn gold', id: 'inReqBtn', text: t('inReq'), on: { click: function(){ inspReqForm(); } } }));
  return h('section', { class: 'card', id: 'subInsp', 'data-pid': j.id }, [h('h2', { text: t('inT') })].concat(kids));
}
function inspReqForm(){
  var types = (JOB && JOB.inspTypes) || [];
  var ty = h('select', { class: 'inp', id: 'inType' }, types.map(function(x){ return h('option', { value: x.k, text: x.l }); }));
  var dd = h('input', { type: 'date', class: 'inp', id: 'inDay', min: todayYmd() });
  var nt = h('textarea', { class: 'inp', id: 'inNote', rows: '3', maxlength: '500' });
  var err = h('div', { class: 'err', role: 'alert', id: 'inErr' });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'inSend', text: t('inSend') });
  var sh = sheet(t('inReq'), [field(t('inType'), ty), field(t('inDay'), dd), field(t('inNote'), nt), err, go]);
  go.addEventListener('click', function(){
    err.textContent = '';
    if (!dd.value) { err.textContent = t('inPick'); return; }
    busy(go, true);
    api('p-insp-req', { projectId: JOB.job.id, type: ty.value, date: dd.value, note: nt.value, lang: LANG }).then(function(r){ sh.close(); if (JOB && r) { JOB.inspections = r.inspections || JOB.inspections; JOB.inspReqs = r.inspReqs || JOB.inspReqs; } toast(t('inSent')); drawJob(); }, function(x){ busy(go, false); err.textContent = x.message; });
  });
  return sh;
}

/* ═══ patch SUBPEND (owner 11/13: "John signed up and then it wouldn't let him enter with the password he just made — make sure that
   doesn't happen") ═══ A sub who signed up and is not approved yet signs in to a limited "waiting for approval" page (portal-access
   session kind 'pending'): ✅ you're signed in, GrayCo is reviewing it, the papers checklist (W-9 / COI / workers' comp / licenses —
   on file or 📎 upload, straight into their bid-site papers through subportal.js signup-upload / signup-papers), their contact info,
   📞 call GrayCo. The page checks by itself (every minute, when shown again, "↻ Check again"); once GrayCo approves, the same sign-in
   opens the full partner portal. Right after sign-up they are signed straight in with the password they just made. */
Object.assign(L.en, { pdIn: '✅ You\'re signed in.', pdWhy: 'GrayCo is reviewing your sign-up (usually the same business day). You\'ll get an e-mail when you\'re approved.',
  pdThen: 'When GrayCo approves you, this page opens your full GrayCo Portal by itself — no need to sign in again.', pdCall: '📞 Call GrayCo ' + OFFICE, pdCheck: '↻ Check again', pdStill: 'Still waiting for GrayCo\'s approval.',
  pdDenied: 'Your sign-up was not approved — call GrayCo ' + OFFICE + '.', pdPapersT: '📎 Your papers', pdPapersWhy: 'With your W-9, general liability and workers\' comp on file, GrayCo can approve you faster. A PDF or a phone photo is fine.',
  pdHave: 'On file', pdExp: 'expires {d}', pdExpired: 'Expired {d} — upload a new one', pdSays: 'You said you have it — upload it when you can', pdMissing: 'Not on file yet', pdExemptOn: 'Exempt (sole proprietor) — on file',
  pdLicNone: 'No license on file (optional)', pdUpload: '📎 Upload', pdNeedFile: 'Pick the file first.', pdNeedExp: 'Add the expiration date.', pdSaved: 'Uploaded — GrayCo sees it with your sign-up.',
  pdContactT: 'Your contact info', pdEdit: '✏️ Edit', pdSave: 'Save', pdSavedC: 'Saved', pdSince: 'Signed up {d}', pdLoadFail: 'Could not load. Check your signal and try again.' });
Object.assign(L.es, { pdIn: '✅ Ya entró a su cuenta.', pdWhy: 'GrayCo está revisando su registro (normalmente el mismo día hábil). Recibirá un correo cuando esté aprobado.',
  pdThen: 'Cuando GrayCo lo apruebe, esta página abre su Portal GrayCo completo sola — no tiene que entrar otra vez.', pdCall: '📞 Llame a GrayCo ' + OFFICE, pdCheck: '↻ Revisar otra vez', pdStill: 'Todavía esperando la aprobación de GrayCo.',
  pdDenied: 'Su registro no fue aprobado — llame a GrayCo ' + OFFICE + '.', pdPapersT: '📎 Sus documentos', pdPapersWhy: 'Con su W-9, el seguro de responsabilidad general y el de compensación de trabajadores en archivo, GrayCo lo puede aprobar más rápido. Un PDF o una foto del celular sirve.',
  pdHave: 'En archivo', pdExp: 'vence {d}', pdExpired: 'Venció {d} — suba uno nuevo', pdSays: 'Dijo que lo tiene — súbalo cuando pueda', pdMissing: 'Todavía no está en archivo', pdExemptOn: 'Exento (propietario único) — en archivo',
  pdLicNone: 'No hay licencia en archivo (opcional)', pdUpload: '📎 Subir', pdNeedFile: 'Escoja el archivo primero.', pdNeedExp: 'Agregue la fecha de vencimiento.', pdSaved: 'Subido — GrayCo lo ve con su registro.',
  pdContactT: 'Sus datos de contacto', pdEdit: '✏️ Cambiar', pdSave: 'Guardar', pdSavedC: 'Guardado', pdSince: 'Registrado el {d}', pdLoadFail: 'No se pudo cargar. Revise su señal e intente otra vez.' });
/* right after sign-up: sign in with the password they just made (portal-access signin-password → the pending session, or the full
   portal when an invite already approved them). Anything else → fallback() (the old "Account created → Sign in" screen). */
/* SIGNUPVERIFY (owner 11/23: "Yes subs should confirm their email"): after a sign-up — "Check your e-mail" + Resend link (one a minute) */
function svCheckMail(email, msg, cell){
  var main = document.getElementById('main'); if (!main) return;
  var es = LANG === 'es', note = h('p', { class: 'muted', id: 'svNote' });
  /* patch LATECODE (owner 11/24: "i liked earlier the code was sent from grayco text for confirmation"): or type the 6-digit code GrayCo texted */
  var codeBox = null;
  if (cell) {
    var ci = h('input', { id: 'svCode', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7', placeholder: '123456', style: 'font-size:22px;letter-spacing:4px;text-align:center' });
    var cb = h('button', { type: 'button', class: 'btn gold', id: 'svCodeGo', text: es ? 'Confirmar con el código' : 'Confirm with the code', on: { click: function(){
      var code = String(ci.value || '').replace(/\D/g, '');
      if (code.length !== 6) { note.textContent = es ? 'Escriba los 6 dígitos del texto.' : 'Type the 6 digits from the text.'; return; }
      cb.disabled = true; fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', credentials: 'omit', body: JSON.stringify({ action: 'signup-confirm-code', email: email, code: code }) })
        .then(function(r){ return r.json().catch(function(){ return {}; }); })
        .then(function(j){ cb.disabled = false;
          if (j && j.ok) { main.innerHTML = ''; main.appendChild(h('section', { class: 'card signin signup', id: 'svDone' }, [h('div', { class: 'big', text: es ? '✅ Confirmado' : '✅ Confirmed' }),
            h('p', { text: j.approved ? (es ? 'Ya puede entrar con su correo y contraseña.' : 'You can sign in now with your e-mail and password.') : (es ? 'GrayCo revisa las cuentas nuevas (normalmente el mismo día) y le avisa por correo cuando esté aprobada.' : 'GrayCo reviews new accounts (usually the same day) and e-mails you when you are approved.') }),
            bidsSame(), h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'btn gold', text: es ? 'Entrar' : 'Sign in', on: { click: function(){ location.reload(); } } })])])); return; }   /* patch BIDSSAME */
          note.textContent = (j && j.error) || (es ? 'Ese código no es correcto o ya venció.' : 'That code is not right or has run out.'); }, function(){ cb.disabled = false; note.textContent = t('loadFail'); });
    } } });
    codeBox = h('div', { id: 'svCodeBox' }, [h('p', { text: es ? '¿Recibió el texto de GrayCo? Escriba el código de 6 dígitos:' : 'Got the GrayCo text? Type the 6-digit code:' }), ci, h('div', { class: 'btns' }, [cb])]);
  }
  var b = h('button', { type: 'button', class: 'btn gold', id: 'svResend', text: es ? 'Reenviar el enlace' : 'Resend link', on: { click: function(){
    b.disabled = true; fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', credentials: 'omit', body: JSON.stringify({ action: 'signup-resend', email: email }) })
      .then(function(r){ return r.json().catch(function(){ return {}; }); })
      .then(function(j){ if (j && j.sent === false) { note.textContent = j.message || t('loadFail'); setTimeout(function(){ b.disabled = false; }, 60000); return; }   /* patch SVRESEND: never "sent" when it was held */
        note.textContent = cell ? (es ? '✓ Enviado — revise su correo y sus textos.' : '✓ Sent — check your e-mail and your texts.') : (es ? '✓ Enviado — revise su correo (y la carpeta de spam).' : '✓ Sent — check your e-mail (and the spam folder).'); setTimeout(function(){ b.disabled = false; }, 60000); }, function(){ b.disabled = false; note.textContent = t('loadFail'); });
  } } });
  main.innerHTML = '';
  main.appendChild(h('section', { class: 'card signin signup', id: 'svCheck' }, [h('div', { class: 'big', text: es ? '✉️ Revise su correo' : '✉️ Check your e-mail to confirm' }),
    h('p', { text: es ? 'Le enviamos un enlace a ' + email + '. Tóquelo para confirmar su correo (sirve por 24 horas). Después GrayCo revisa su cuenta; podrá subir sus documentos al entrar.' : (msg || 'We sent a link to ' + email + '. Tap it to confirm your e-mail (it works for 24 hours).') + ' After that, GrayCo reviews your account; you can add your papers when you sign in.' }),
    h('div', { class: 'muted', text: email }), codeBox, h('div', { class: 'btns' }, [b]), note, bidsSame()].filter(Boolean)));   /* patch BIDSSAME */
}
function pendAfterSignup(opts, email, pw, keep, fallback){
  if (!opts || !opts.signedIn) return fallback();
  fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', credentials: 'omit', body: JSON.stringify({ action: 'signin-password', email: email, password: pw }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); })
    .then(function(j){
      if (!(j && j.ok && j.session && (j.kind === 'pending' || j.kind === 'partner'))) return fallback();
      if (keep) Object.keys(keep).forEach(function(k){ delete keep[k]; });
      opts.signedIn(j.session, j.kind);
    }, function(){ fallback(); });
}
var PD = { timer: null, onShow: null, opts: null, data: null };
function pdStop(){ if (PD.timer) clearInterval(PD.timer); PD.timer = null; if (PD.onShow) document.removeEventListener('visibilitychange', PD.onShow); PD.onShow = null; }
function pdCall(action, body){
  return sfetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-portal-session': session }, cache: 'no-store', credentials: 'omit', body: JSON.stringify(Object.assign({ action: action }, body || {})) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
      if (j && j.ok && j.kind === 'partner') { pdStop(); H.upgrade(); throw Object.assign(new Error('upgraded'), { quiet: true }); }   /* approved → the full portal, same sign-in */
      if (notActiveRes(r, j)) { pdStop(); H.ended(); throw Object.assign(new Error(j.error || ''), { quiet: true }); }
      if (!r.ok || !j.ok) throw new Error((j && j.error) || t('failed'));
      return j;
    }); });
}
function pdCss(){
  if (document.getElementById('gc-pend-css')) return;
  var st = document.createElement('style'); st.id = 'gc-pend-css';
  st.textContent = '#pendBox{max-width:680px;margin:0 auto;width:100%;display:flex;flex-direction:column;gap:14px}#pendBox .pd-big{font-size:22px;font-weight:700}#pendBox .pd-row{display:flex;flex-direction:column;gap:6px;padding:10px 0;border-top:1px dashed var(--line,#e5e7eb)}' +
    '#pendBox .pd-row .pd-st{font-size:14px}#pendBox .pd-ok{color:#166534}#pendBox .pd-no{color:#8a1c1c}#pendBox .pd-form{display:flex;flex-direction:column;gap:8px;border:1px solid var(--line,#e5e7eb);border-radius:10px;padding:10px}#pendBox .pd-form [hidden]{display:none!important}' +
    '#pendBox .pd-btns{display:flex;flex-wrap:wrap;gap:8px}#pendBox .pd-btns .btn{flex:1 1 180px}#pendBox .pd-kv{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;font-size:15px;overflow-wrap:anywhere}';
  document.head.appendChild(st);
}
function pendStart(opts){
  PD.opts = opts; session = opts.session; H = opts.host;
  LANG = opts.lang === 'es' ? 'es' : 'en';
  suCss(); pdCss(); pdStop();
  var main = document.getElementById('main'); main.innerHTML = window.GCLOAD || '<div class="skel"></div>';
  function load(){
    return pdCall('pend-me').then(function(d){ PD.data = d; if (!opts.langPicked && d.lang && d.lang !== LANG && H.setLang) { LANG = d.lang; H.setLang(d.lang); } pendPaint(main, d, load); },
      function(e){ if (e.quiet) return; if (!PD.data) { main.innerHTML = ''; main.appendChild(h('div', { class: 'off', id: 'pendFail' }, [h('p', { text: e.message || t('pdLoadFail') }), h('button', { type: 'button', class: 'btn gold', text: t('retry'), on: { click: load } })])); } else toast(e.message || t('pdLoadFail'), true); });
  }
  load();
  /* approved yet? every minute while shown, and when the phone shows the page again */
  PD.timer = setInterval(function(){ if (!document.hidden && !document.querySelector('#pendBox .pd-form:not([hidden])')) pdCall('whoami').then(function(w){ if (w.state === 'denied' && PD.data && PD.data.state !== 'denied') load(); }, function(){}); }, 60000);
  PD.onShow = function(){ if (!document.hidden) pdCall('whoami').then(function(){}, function(){}); };
  document.addEventListener('visibilitychange', PD.onShow);
  return { reload: load };
}
function pendPaint(main, d, load){
  main.innerHTML = '';
  var box = h('section', { class: 'card signin', id: 'pendBox', 'data-state': d.state || 'pending' });
  main.appendChild(box);
  var callBtn = h('a', { class: 'btn gold', id: 'pendCall', href: 'tel:9015850944', text: t('pdCall') });
  if (d.state === 'denied') {
    box.appendChild(h('p', { class: 'pd-big', id: 'pendDenied', text: t('pdDenied') }));
    box.appendChild(callBtn);
    pdStop();
    return;
  }
  var me = d.me || {};
  var check = h('button', { type: 'button', class: 'btn', id: 'pendCheck', text: t('pdCheck'), on: { click: function(){ busy(check, true); load().then(function(){ if (document.getElementById('pendBox')) toast(t('pdStill')); }); } } });
  box.appendChild(h('div', { class: 'pd-big', id: 'pendIn', text: t('pdIn') }));
  box.appendChild(h('p', { id: 'pendWhy', text: t('pdWhy') }));
  box.appendChild(h('p', { class: 'muted', text: t('pdThen') }));
  box.appendChild(bidsSame());   /* patch BIDSSAME */
  box.appendChild(pendBids());   /* patch PORTALOPEN */
  if (me.company || me.email) box.appendChild(h('div', { class: 'muted', id: 'pendWho', text: [me.company, me.email].filter(Boolean).join(' · ') + (me.createdAt ? ' · ' + t('pdSince', { d: dt(me.createdAt) }) : '') }));
  box.appendChild(h('div', { class: 'pd-btns' }, [callBtn, check]));
  box.appendChild(pendPapers(d, load));
  box.appendChild(pendContact(me, load));
}
/* patch PORTALOPEN (owner 12/14: "Make sure everyone can get on the portal tonight"): while GrayCo reviews the sign-up they can already
   see the jobs they were invited to (and open public jobs), open / measure the plans and send a bid — on the bid site, signed in with
   one tap (portal-access pend-bids: a one-time sign-in link, nothing e-mailed). GrayCo approves the account before a bid is awarded. */
function pendBids(){
  var es = LANG === 'es';
  var cnt = h('span', { id: 'pendBidsN', text: '' });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'pendBidsGo', 'data-pend-bids': '1', text: es ? '📋 Ver mis trabajos y planos →' : '📋 Open my jobs & plans →', on: { click: function(){
    busy(go, true);
    pdCall('pend-bids', { open: true }).then(function(j){ if (j && j.url) window.location.href = j.url; else busy(go, false); },
      function(e){ busy(go, false); if (!(e && e.quiet)) toast((e && e.message) || t('failed')); });
  } } });
  var box = h('div', { id: 'pendBids', 'data-pend-bids-box': '1', style: 'background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;margin:10px 0' }, [
    h('b', { text: es ? '✅ Ya puede licitar' : '✅ You can bid now' }),
    h('span', { text: es ? 'Vea los trabajos a los que GrayCo lo invitó, abra y mida los planos y mande su oferta. GrayCo aprueba su cuenta (y sus papeles) antes de adjudicar una oferta.' : 'See the jobs GrayCo invited you to, open and measure the plans and send your bid. GrayCo approves your account (and papers) before a bid is awarded.' }),
    cnt, go]);
  pdCall('pend-bids').then(function(j){ var n = (j && j.jobs) || 0; cnt.textContent = n ? (es ? n + (n === 1 ? ' trabajo para licitar' : ' trabajos para licitar') : n + (n === 1 ? ' job to bid' : ' jobs to bid')) : (es ? 'Todavía no hay trabajos para usted — aparecerán aquí cuando GrayCo lo invite.' : 'No jobs for you yet — they show up when GrayCo invites you.'); }, function(){});
  return box;
}
function pendPapers(d, load){
  var P = d.papers || {}, wrap = h('div', { id: 'pendPapers' }, [h('h2', { text: t('pdPapersT') }), h('p', { class: 'how', text: t('pdPapersWhy') })]);
  function status(x, exemptOk){
    if (!x) return h('div', { class: 'pd-st pd-no', text: '✕ ' + t('pdMissing') });
    if (x.says) return h('div', { class: 'pd-st', text: '⏳ ' + t('pdSays') });
    if (x.exempt && exemptOk) return h('div', { class: 'pd-st pd-ok', text: '✓ ' + t('pdExemptOn') });
    if (!x.ok) return h('div', { class: 'pd-st pd-no', text: '⚠ ' + t('pdExpired', { d: dt(x.exp) }) });
    return h('div', { class: 'pd-st pd-ok' }, ['✓ ' + t('pdHave') + (x.exp ? ' — ' + t('pdExp', { d: dt(x.exp) }) : '') + ' ', x.name ? (x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener', text: x.name }) : h('span', { class: 'muted', text: x.name })) : null]);
  }
  function row(k, label, x, type, needExp, exempt){
    var file = h('input', { type: 'file', class: 'inp', 'data-pd-file': k, accept: ACCEPT_DOCS });
    var exp = needExp ? h('input', { type: 'date', class: 'inp', 'data-pd-exp': k }) : null;
    var ex = exempt ? h('input', { type: 'checkbox', 'data-pd-exempt': k }) : null;
    var lic = type === 'license' ? [h('input', { class: 'inp', 'data-pd-ls': k, maxlength: '2', style: 'text-transform:uppercase', 'aria-label': t('ppLicState') }), h('input', { class: 'inp', 'data-pd-lt': k, maxlength: '80', 'aria-label': t('ppLicType') }), h('input', { class: 'inp', 'data-pd-ln': k, maxlength: '60', 'aria-label': t('ppLicNum') })] : null;
    var err = h('div', { class: 'err', role: 'alert' });
    var send = h('button', { type: 'button', class: 'btn gold', 'data-pd-send': k, text: t('send') });
    var expF = exp ? field(t('ppExp'), exp) : null;
    if (ex) ex.addEventListener('change', function(){ if (expF) expF.hidden = ex.checked; });
    var form = h('div', { class: 'pd-form', 'data-pd-form': k, hidden: true }, [field(t('ppFile'), file), expF, ex ? h('label', { class: 'pp-opt' }, [ex, h('span', { text: t('ppExemptS') })]) : null,
      lic ? h('div', { class: 'su-grid lic' }, [field(t('ppLicState'), lic[0]), field(t('ppLicType'), lic[1]), field(t('ppLicNum'), lic[2])]) : null, err, send]);
    var open = h('button', { type: 'button', class: 'btn', 'data-pd-up': k, text: t('pdUpload'), on: { click: function(){ form.hidden = !form.hidden; } } });
    send.addEventListener('click', function(){
      err.textContent = '';
      var f = file.files && file.files[0], isEx = !!(ex && ex.checked);
      if (!f) { err.textContent = t('pdNeedFile'); return; }
      if (f.size > 50 * 1024 * 1024) { err.textContent = t('ppBig', { f: f.name }); return; }
      if (needExp && !isEx && !exp.value) { err.textContent = t('pdNeedExp'); return; }
      var it = { type: type, label: label, expirationDate: exp && !isEx ? exp.value : '', file: f };
      if (isEx) { it.wcExempt = true; it.label = 'Workers\' comp exemption (sole proprietor)'; }
      if (lic) { it.licState = lic[0].value.trim().toUpperCase(); it.licType = lic[1].value.trim(); it.licNumber = lic[2].value.trim(); }
      busy(send, true);
      pendUpload(it).then(function(){ toast(t('pdSaved')); return load(); }, function(e){ busy(send, false); err.textContent = (e && e.message) || t('failed'); });
    });
    return h('div', { class: 'pd-row', 'data-pd': k }, [h('b', { text: label }), x === 'lic' ? null : status(x, exempt), open, form]);
  }
  wrap.appendChild(row('w9', t('ppW9'), P.w9, 'w9', false, false));
  wrap.appendChild(row('gl', t('ppGl'), P.gl, 'insurance_general', true, false));
  wrap.appendChild(row('wc', t('ppWc'), P.wc, 'insurance_workers_comp', true, true));
  var lr = row('lic', t('ppLic'), 'lic', 'license', false, false);
  var lics = P.licenses || [];
  lr.insertBefore(lics.length ? h('div', { class: 'pd-st pd-ok' }, lics.map(function(l){ return h('div', { text: '✓ ' + ([l.state, l.type, l.number].filter(Boolean).join(' ') || l.label || l.name) + (l.exp ? ' — ' + t('pdExp', { d: dt(l.exp) }) : '') }); })) : h('div', { class: 'pd-st muted', text: t('pdLicNone') }), lr.children[1]);
  wrap.appendChild(lr);
  return wrap;
}
/* one paper: a fresh token for THEIR papers (pend-me), the signed upload (subportal.js signup-upload), then saved (signup-papers) */
function pendUpload(it){
  return pdCall('pend-me').then(function(d){
    var tok = d.paperToken;
    return sp({ action: 'signup-upload', paperToken: tok, name: it.file.name, size: it.file.size, type: it.file.type }).then(function(r){
      if (r.status !== 200 || !r.data.url) throw new Error((r.data && r.data.error) || t('failed'));
      return fetch(r.data.url, { method: 'PUT', headers: { apikey: r.data.apikey || '', 'Content-Type': it.file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: it.file }).then(function(x){
        if (!x.ok) throw new Error(t('failed'));
        var o = Object.assign({}, it, { fileRef: r.data.path, fileName: it.file.name, fileSize: it.file.size, fileType: it.file.type }); delete o.file;
        return sp({ action: 'signup-papers', paperToken: tok, items: [o] }).then(function(s2){ if (s2.status !== 200 || !(s2.data.saved > 0)) throw new Error((s2.data && s2.data.error) || t('failed')); });
      });
    });
  });
}
function pendContact(me, load){
  var wrap = h('div', { id: 'pendContact' }, [h('h2', { text: t('pdContactT') })]);
  var view = h('div', { class: 'pd-kv' }, [h('div', { text: me.name || '' }), h('div', { text: me.company || '' }), h('div', { text: me.phone || '' }), h('div', { text: me.email || '' }), h('div', { class: 'muted', text: [me.businessCity, me.businessState].filter(Boolean).join(', ') })]);
  var F = {};
  function inp(k, lab, attrs){ F[k] = h('input', Object.assign({ class: 'inp', 'data-pd-c': k, value: me[k] || '' }, attrs || {})); return field(lab, F[k]); }
  var err = h('div', { class: 'err', role: 'alert' });
  var save = h('button', { type: 'button', class: 'btn gold', id: 'pendSave', text: t('pdSave') });
  var form = h('div', { class: 'pd-form', id: 'pendContactForm', hidden: true }, [inp('name', t('suName'), { maxlength: '80', autocomplete: 'name' }), inp('company', t('suCompany'), { maxlength: '120', autocomplete: 'organization' }),
    inp('phone', t('suPhone'), { type: 'tel', maxlength: '40', autocomplete: 'tel' }), inp('businessCity', t('suCity'), { maxlength: '80' }), inp('businessState', t('suState'), { maxlength: '2', style: 'text-transform:uppercase' }), err, save]);
  var edit = h('button', { type: 'button', class: 'btn', id: 'pendEdit', text: t('pdEdit'), on: { click: function(){ form.hidden = !form.hidden; } } });
  save.addEventListener('click', function(){
    err.textContent = ''; busy(save, true);
    var c = {}; Object.keys(F).forEach(function(k){ c[k] = F[k].value.trim(); });
    pdCall('pend-contact', { contact: c }).then(function(){ toast(t('pdSavedC')); return load(); }, function(e){ busy(save, false); if (!e.quiet) err.textContent = e.message || t('failed'); });
  });
  wrap.appendChild(view); wrap.appendChild(edit); wrap.appendChild(form);
  return wrap;
}
/* ═══ end patch SUBPEND (client) ═══ */

/* portal.html calls this: host = { hello(big, small, sub), ended(), setLang(l) } */
/* ── patch POGUARD (owner 11/13: "make sure sub and PM can [put] POs on every receipt and expense" · "when the guys don't put
   a PO … message the sub what PO") ──
   🧾 Send a receipt / expense (Home and Pay): the PO is picked from the jobs they are on (or ✏️ typed, or ❓ "I don't know");
   amount, store, date, note, a photo / PDF. No PO → GrayCo's office and the PM are told, and the server suggests the job they
   were on that day (✓ Use it). Their receipts list: the job / PO, or ✏️ Add PO — theirs to fix until GrayCo approved it.
   "Needs you" on Home: 🧾 Add the PO for your receipt … (with GrayCo's question when they asked). p-receipt / p-receipt-po. */
Object.assign(L.en, { pgSend: '🧾 Send a receipt / expense', pgTitle: '🧾 Receipt / expense', pgPo: 'PO (which job is it for?)', pgPick: '— pick the PO —', pgType: '✏️ Type a PO…', pgDk: '❓ I don\'t know the PO',
  pgTypePh: 'Type the PO', pgStore: 'Store / vendor', pgDate: 'Date on the receipt', pgNote: 'What was it for (optional)', pgPhoto: '📷 Photo / PDF of the receipt', pgReceipts: '🧾 Your receipts',
  pgNoPo: 'No PO yet', pgAddPo: '✏️ Add PO', pgNeed: '🧾 Add the PO for your receipt', pgSentNoPo: 'Sent — it has no PO yet. GrayCo\'s office will ask you; you can add it any time here.',
  pgSug: 'Is it this job?', pgUse: '✓ Use', pgSaved: 'PO saved', pgLocked: 'Approved by GrayCo', pgNone: 'No receipts sent yet.', pgAsked: 'GrayCo asks', pgDkHint: 'GrayCo\'s office and your PM are told; you can add the PO later.',
  pgBadPo: 'That PO is not one of your jobs — it goes to the office to sort out.', pgAmountNeed: 'Enter the amount.', pgStoreNeed: 'Enter the store / vendor.', pgPoNeed: 'Pick the PO — or "I don\'t know the PO".' });
Object.assign(L.es, { pgSend: '🧾 Enviar un recibo / gasto', pgTitle: '🧾 Recibo / gasto', pgPo: 'PO (¿para qué trabajo es?)', pgPick: '— escoja el PO —', pgType: '✏️ Escribir un PO…', pgDk: '❓ No sé el PO',
  pgTypePh: 'Escriba el PO', pgStore: 'Tienda / proveedor', pgDate: 'Fecha del recibo', pgNote: 'Para qué fue (opcional)', pgPhoto: '📷 Foto / PDF del recibo', pgReceipts: '🧾 Sus recibos',
  pgNoPo: 'Sin PO todavía', pgAddPo: '✏️ Agregar PO', pgNeed: '🧾 Agregue el PO de su recibo', pgSentNoPo: 'Enviado — todavía no tiene PO. La oficina de GrayCo le preguntará; puede agregarlo aquí cuando quiera.',
  pgSug: '¿Es este trabajo?', pgUse: '✓ Usar', pgSaved: 'PO guardado', pgLocked: 'Aprobado por GrayCo', pgNone: 'Todavía no ha enviado recibos.', pgAsked: 'GrayCo pregunta', pgDkHint: 'Se avisa a la oficina de GrayCo y a su PM; puede agregar el PO después.',
  pgBadPo: 'Ese PO no es de uno de sus trabajos — va a la oficina para revisarlo.', pgAmountNeed: 'Escriba el monto.', pgStoreNeed: 'Escriba la tienda / el proveedor.', pgPoNeed: 'Escoja el PO — o "No sé el PO".' });
function pgJobs(){ return (HOME && HOME.jobs) || []; }
function pgJobByPo(po){ var k = String(po || '').toUpperCase().replace(/^P\.?\s?O\.?\s*#?\s*[:#-]?\s*/, '').replace(/[^A-Z0-9]/g, ''); if (k.length < 3) return null; var m = pgJobs().filter(function(j){ return String(j.po || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === k; }); return m.length === 1 ? m[0] : null; }
function pgPoSelect(pid, withDk){
  var sel = h('select', { class: 'inp', 'data-pg-po': '1' }, [h('option', { value: '', text: t('pgPick') })].concat(pgJobs().map(function(j){ return h('option', { value: j.id, text: (j.po ? j.po + ' · ' : '') + j.name }); }))
    .concat([h('option', { value: '__type', text: t('pgType') })]).concat(withDk ? [h('option', { value: '__dk', text: t('pgDk') })] : []));
  if (pid) sel.value = pid; return sel;
}
function pgState(){ return (HOME && HOME.poGuard) || { receipts: [], poNeeded: [] }; }
function pgNeedRows(){
  return (pgState().poNeeded || []).filter(function(n){ return n.id; }).map(function(n){
    var r = (pgState().receipts || []).filter(function(x){ return x.id === n.id; })[0] || { id: n.id, amount: n.amount, vendor: n.vendor, date: n.date };
    return h('button', { type: 'button', class: 'need', 'data-pg-need': n.id, on: { click: function(){ pgPoSheet(r, n); } } }, [h('span', { class: 'dotg', 'aria-hidden': 'true' }),
      h('span', null, [t('pgNeed') + ': ' + usd(n.amount) + ' · ' + (n.vendor || '') + ' · ' + dt(n.date)].concat(n.ask ? [h('br'), h('small', { text: '💬 ' + t('pgAsked') + ': ' + n.ask })] : [])),
      h('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })]);
  });
}
function pgRow(r){
  var kids = [h('div', { class: 'row' }, [h('span', null, [h('b', { text: usd(r.amount) }), ' ', h('span', { class: 'muted', text: [r.vendor, dt(r.date)].filter(Boolean).join(' · ') })]),
    r.needsPo ? pill(t('pgNoPo'), 'due') : pill((r.po ? t('po') + ' ' + r.po : '') + (r.job ? ' · ' + r.job : ''), 'ok')])];
  if (r.locked) kids.push(h('div', { class: 'muted', text: '✓ ' + t('pgLocked') }));
  else kids.push(h('button', { type: 'button', class: 'btn sm', 'data-pg-edit': r.id, text: r.needsPo ? t('pgAddPo') : '✏️ ' + t('po'), on: { click: function(){ pgPoSheet(r, null); } } }));
  return h('div', { class: 'inv', 'data-pg-rcpt': r.id }, kids);
}
function pgCard(){
  var R = pgState().receipts || [];
  return card(t('pgReceipts'), [pgJobs().length ? h('button', { type: 'button', class: 'btn gold', id: 'pgNewRcpt', text: t('pgSend'), on: { click: function(){ pgReceiptSheet(JOB && JOB.job ? JOB.job.id : null); } } }) : null]
    .concat(R.length ? R.slice(0, 15).map(pgRow) : [h('div', { class: 'empty', text: t('pgNone') })]), 'pg-receipts');
}
function pgPoPick(sel, txt, hint){
  sel.addEventListener('change', function(){ txt.style.display = sel.value === '__type' ? '' : 'none'; hint.textContent = sel.value === '__dk' ? t('pgDkHint') : ''; if (sel.value === '__type') try { txt.focus(); } catch (e) {} });
  txt.addEventListener('input', function(){ var j = pgJobByPo(txt.value); hint.textContent = j ? '✓ ' + j.name : (String(txt.value).replace(/\W/g, '').length >= 3 ? t('pgBadPo') : ''); });
}
function pgReceiptSheet(pid){
  var sel = pgPoSelect(pid, true), txt = h('input', { class: 'inp', id: 'pgPoTxt', placeholder: t('pgTypePh'), style: 'display:none' }), hint = h('div', { class: 'muted', 'data-pg-hint': '1' });
  sel.id = 'pgPo'; pgPoPick(sel, txt, hint);
  var amt = h('input', { class: 'inp', id: 'pgAmt', type: 'number', inputmode: 'decimal', min: '0', step: '0.01' }), store = h('input', { class: 'inp', id: 'pgStore' }),
    date = h('input', { class: 'inp', id: 'pgDate', type: 'date', value: todayYmd() }), note = h('input', { class: 'inp', id: 'pgNote' });
  var file = null, fname = h('span', { class: 'muted', text: '' });
  var pick = h('button', { type: 'button', class: 'btn', id: 'pgPick', text: t('pgPhoto'), on: { click: function(){ picker('image/*,application/pdf', false, function(fs){ file = fs[0] || null; fname.textContent = file ? file.name : ''; }); } } });
  var err = h('div', { class: 'err', 'data-pg-err': '1', style: 'color:#b91c1c' }), go = h('button', { type: 'button', class: 'btn gold', id: 'pgSendBtn', text: t('send') });
  var sh = sheet(t('pgTitle'), [field(t('pgPo'), sel), txt, hint, field(t('amount'), amt), field(t('pgStore'), store), field(t('pgDate'), date), field(t('pgNote'), note), h('div', { class: 'row' }, [pick, fname]), err, go]);
  go.addEventListener('click', function(){
    err.textContent = '';
    if (!(parseFloat(amt.value) > 0)) { err.textContent = t('pgAmountNeed'); return; }
    if (String(store.value).trim().length < 2) { err.textContent = t('pgStoreNeed'); return; }
    var v = sel.value; if (!v || (v === '__type' && !String(txt.value).trim())) { err.textContent = t('pgPoNeed'); return; }
    var body = { amount: amt.value, vendor: store.value, date: date.value, note: note.value, lang: LANG };
    if (v === '__type') { var j = pgJobByPo(txt.value); if (j) body.projectId = j.id; else body.po = txt.value; } else if (v !== '__dk') body.projectId = v;
    busy(go, true);
    (file ? upload(file, 'receipt', body.projectId) : Promise.resolve(null)).then(function(u){ if (u) body.uploadId = u.id; return api('p-receipt', body); }).then(function(r){
      busy(go, false);
      if (!r.needsPo) { sh.close(); toast(t('saved')); reloadHome(); return; }
      var g = r.suggestion, box = h('div', { class: 'card', 'data-pg-after': '1' }, [h('p', { text: t('pgSentNoPo') })]);
      if (g && g.pid) box.appendChild(h('div', { class: 'row' }, [h('span', { text: t('pgSug') + ' ' + g.job + (g.po ? ' (' + t('po') + ' ' + g.po + ')' : '') }),
        h('button', { type: 'button', class: 'btn gold', id: 'pgUseSug', text: t('pgUse'), on: { click: function(ev){ var b = ev.currentTarget; busy(b, true); api('p-receipt-po', { id: r.receipt.id, projectId: g.pid, lang: LANG }).then(function(){ sh.close(); toast(t('pgSaved')); reloadHome(); }, function(e){ busy(b, false); toast(e.message, true); }); } } })]));
      box.appendChild(h('button', { type: 'button', class: 'btn', text: t('close'), on: { click: function(){ sh.close(); reloadHome(); } } }));
      go.style.display = 'none'; go.parentNode.appendChild(box);
    }, function(e){ busy(go, false); err.textContent = e.message; });
  });
}
function pgPoSheet(r, n){
  var sug = (n && n.sug) || r.sug || null;
  var sel = pgPoSelect(r.pid || '', false), txt = h('input', { class: 'inp', placeholder: t('pgTypePh'), style: 'display:none' }), hint = h('div', { class: 'muted' });
  sel.id = 'pgPoFix'; pgPoPick(sel, txt, hint);
  var err = h('div', { class: 'err', style: 'color:#b91c1c' }), go = h('button', { type: 'button', class: 'btn gold', id: 'pgPoSave', text: t('send') });
  var kids = [h('p', null, [h('b', { text: usd(r.amount) }), ' · ' + (r.vendor || '') + ' · ' + dt(r.date)])];
  if (n && n.ask) kids.push(h('div', { class: 'how', text: '💬 ' + t('pgAsked') + ': ' + n.ask }));
  if (sug && sug.pid) kids.push(h('div', { class: 'row' }, [h('span', { text: t('pgSug') + ' ' + sug.job + (sug.po ? ' (' + t('po') + ' ' + sug.po + ')' : '') }), h('button', { type: 'button', class: 'btn sm', 'data-pg-use': '1', text: t('pgUse'), on: { click: function(){ sel.value = sug.pid; txt.style.display = 'none'; } } })]));
  var sh = sheet(t('pgAddPo'), kids.concat([field(t('pgPo'), sel), txt, hint, err, go]));
  go.addEventListener('click', function(){
    var v = sel.value, body = { id: r.id, lang: LANG };
    if (v === '__type') { var j = pgJobByPo(txt.value); if (j) body.projectId = j.id; else body.po = txt.value; } else if (v) body.projectId = v;
    if (!body.projectId && !body.po) { err.textContent = t('pgPoNeed').replace(/ — .*$/, ''); return; }
    busy(go, true);
    api('p-receipt-po', body).then(function(){ sh.close(); toast(t('pgSaved')); reloadHome(); }, function(e){ busy(go, false); err.textContent = e.message; });
  });
}

/* patch A2HS (owner 11/26: "make sure they know they can share to their home screen and then its like an app … customer and subs
   portal … and how to do it"): the sub / company portal as an app on the phone —
   · first visit on a phone: a card "📲 Put GrayCo Portal on your home screen?" → Show me how (the two-phone steps) · Not now (30 days);
   · always: the 📲 button in the header and a line at the foot of Jobs → the same steps (iPhone: Safari → Share □↑ → Add to Home
     Screen → Add; Android: Chrome ⋮ → Install app / Add to Home screen). Gone inside the installed app. The steps are portal-pwa.js's
     window.GCA2HS sheet (plain help, nothing of the customer portal). portal.html's small GCP bar is not shown to subs any more. */
Object.assign(L.en, { a2Title: '📲 Put GrayCo Portal on your home screen?', a2Why: 'Then it opens with one tap, like an app — your jobs, schedule, pay and papers.', a2How: 'Show me how', a2Not: 'Not now',
  a2Btn: 'Add to home screen — how', a2Line: '📲 <b>Use it like an app</b> — add GrayCo Portal to your phone\u2019s home screen.', a2LineGo: 'How?', a2Note: 'Then open GrayCo from your home screen and sign in once — it remembers you.' });
Object.assign(L.es, { a2Title: '📲 ¿Poner el Portal GrayCo en su pantalla de inicio?', a2Why: 'Así abre con un toque, como una app — sus trabajos, calendario, pagos y papeles.', a2How: 'Muéstreme cómo', a2Not: 'Ahora no',
  a2Btn: 'Agregar a la pantalla de inicio — cómo', a2Line: '📲 <b>Úselo como una app</b> — agregue el Portal GrayCo a la pantalla de inicio de su teléfono.', a2LineGo: '¿Cómo?', a2Note: 'Luego abra GrayCo desde su pantalla de inicio y entre una vez — se acuerda de usted.' });
var A2_KEY = 'gc_sub_a2hs_dismiss', A2_DAYS = 30;
function a2(){ var A = window.GCA2HS; return A && !A.standalone() ? A : null; }
function a2Show(){ var A = a2(); if (!A) return; a2Hide(); A.show({ name: t('portal'), es: LANG === 'es', note: t('a2Note') }); }
function a2Hide(){ var c = document.getElementById('gcs-a2-card'); if (c) c.remove(); }
function a2Dismissed(){ var v = 0; try { v = Number(localStorage.getItem(A2_KEY)) || 0; } catch (e) {} return v && Date.now() - v < A2_DAYS * 864e5; }
function a2Btn(){
  var A = a2(), b = document.getElementById('gcs-a2-btn');
  if (!A) { if (b) b.remove(); return; }
  var bar = document.querySelector('.hbtns.l'); if (!bar) return;
  if (!b) { b = h('button', { type: 'button', class: 'lang', id: 'gcs-a2-btn', text: '📲', on: { click: a2Show } }); bar.appendChild(b); }
  b.setAttribute('aria-label', t('a2Btn')); b.setAttribute('title', t('a2Btn'));
}
function a2Line(){
  if (!a2()) return null;
  ssCss();   /* patch SUBHOME2: one small line at the very bottom (never inside the installed app) */
  return h('div', { class: 'gca-help', id: 'gcs-a2-line' }, [
    (function(){ var sp = document.createElement('span'); sp.innerHTML = t('a2Line'); return sp; })(), h('button', { type: 'button', class: 'btn sm', id: 'gcs-a2-how2', text: t('a2LineGo'), on: { click: a2Show } })]);
}
function a2Card(){
  var A = a2();
  if (!A || !A.phone() || a2Dismissed() || document.getElementById('gcs-a2-card') || document.getElementById('gca-two') || /(?:^#|&)p=1(?:&|$)/.test(location.hash || '')) return;
  if (Array.prototype.some.call(document.querySelectorAll('.sheet,[role=dialog][aria-modal=true]'), function(e){ return e.getClientRects().length > 0; })) { setTimeout(a2Card, 5000); return; }   /* patch CRAWL: never on top of an open sheet (it hid the sheet's buttons: Choose photos, Send) — wait until it is closed */
  A.css();
  var old = document.getElementById('gcp-install'); if (old) old.remove();
  document.body.appendChild(h('div', { class: 'gca-card', id: 'gcs-a2-card', role: 'dialog', 'aria-label': t('a2Title') }, [
    h('div', { class: 'top' }, [(function(){ var im = document.createElement('img'); im.src = '/portal-icon-192.png'; im.alt = ''; im.width = 52; im.height = 52; return im; })(), h('div', {}, [h('h3', { text: t('a2Title') }), h('p', { text: t('a2Why') })])]),
    h('button', { type: 'button', class: 'gca-go', id: 'gcs-a2-how', text: t('a2How'), on: { click: a2Show } }),
    h('button', { type: 'button', class: 'gca-no', id: 'gcs-a2-not', text: t('a2Not'), on: { click: function(){ try { localStorage.setItem(A2_KEY, String(Date.now())); } catch (e) {} a2Hide(); } } })
  ]));
}

/* patch SUBHOME2: a link into a job — #job=<id> (the message e-mails / texts), + &tab=<a tab, old names too: overview, cos, progress,
   punch …> or &co=<change order / scope id> (#co=<id> alone finds its job) or &punch[=<id>] / &progress. It lands on the tab that holds
   it now (Scope · Photos · Invoices · Messages) and scrolls to that section. */
function hashJob(){
  var hs = location.hash || '', g = function(k){ var m = new RegExp('[#&]' + k + '=([A-Za-z0-9_.:-]{1,80})').exec(hs); return m ? decodeURIComponent(m[1]) : ''; };
  var pid = g('job'), co = g('co'), tab = g('tab').toLowerCase(), pu = /[#&]punch(?:=|&|$)/.test(hs), pg = /[#&]progress(?:=|&|$)/.test(hs);
  if (!pid && co) { var hit = ((HOME || {}).toSign || []).filter(function(x){ return x.id === co; })[0]; if (hit) pid = hit.pid;
    if (!pid) (HOME.jobs || []).forEach(function(j){ if (!pid && (j.scopes || []).some(function(x){ return x.id === co; })) pid = j.id; }); }
  if (!pid) return;
  if (co) return openJob(pid, 'cos', co);
  if (pu) return openJob(pid, 'punch', g('punch') || null);
  if (pg) return openJob(pid, 'progress');
  return openJob(pid, JT_MAP[tab] ? tab : 'scope');
}
/* ═══ patch SUBSIMPLE3 + SUBSCHED2 (owner 12/17: "I want subs to schedule themselves, upload photos and post invoices in their portal, and see
   public bids and their own jobs. Make it VERY simple. Their profile has their data and documents, and that's really it." · "If they aren't on
   a job, let them write the address in and then schedule themselves, and it automatically puts them on the job.")
   Three areas: 📢 Bids · 🧰 My jobs · 👤 Profile. Each job: 📅 Schedule (the "When I'm working here" card) · 📷 Add photos (GrayCo Photos,
   tagged with the sub — the existing upload) · 🧾 Send invoice (the existing ⚡ quick invoice). "➕ I'm working at a job not listed" → the address
   + their days (portal-access p-selfjob): "Added to the job" or "Sent to GrayCo to confirm" — nothing else is said about the address. ═══ */
Object.assign(L.en, { s3Home: '🏠 Home', s3More: '☰ More', dHi: 'Hi', dWhat: 'What would you like to do?', dSign: '✍ Sign', dSignN: '{n} waiting for you', dSignNone: 'Nothing to sign', dWeek: '📅 Today / this week', dWeekN: '{n} on your schedule', dWeekNone: 'Nothing scheduled',
  dInv: '🧾 Send an invoice', dInvSub: 'Bill GrayCo for a job', dPh: '📷 Add photos', dPhSub: 'From your phone, to the job', dBids: '📢 New bids for you', dBidsSub: 'Jobs open for bids', dNeed: '📄 GrayCo needs your {p}', dNeedSub: 'Upload it in a minute', dPick: 'Which job?', dNoJobs: 'No jobs yet.',
  mPay: '💵 Pay & payment status', mPapers: '📄 All my papers', mMsgs: '💬 Messages to GrayCo', mSched: '📅 My schedule', mTeam: '👥 My team', mScore: '📊 My scorecard', mHelp: '❓ Help / how-to', mLang: '🌐 Language', mOut: '🚪 Sign out',
  helpT: 'How it works', help1: '📅 My jobs → a job → Schedule: put in the days you will work. Your PM approves them.', help2: '📷 Add photos: from your phone, straight to the job. GrayCo sees them; the customer only if GrayCo shares them.', help3: '🧾 Send invoice: pick the job, type the amount, send. Pay status is under ☰ More → Pay.', help4: '➕ Working at a job that is not listed? My jobs → "I\'m working at a job not listed".', helpCall: '📞 Call GrayCo ' + OFFICE });
Object.assign(L.es, { s3Home: '🏠 Inicio', s3More: '☰ Más', dHi: 'Hola', dWhat: '¿Qué quiere hacer?', dSign: '✍ Firmar', dSignN: '{n} esperándolo', dSignNone: 'Nada que firmar', dWeek: '📅 Hoy / esta semana', dWeekN: '{n} en su horario', dWeekNone: 'Nada programado',
  dInv: '🧾 Mandar una factura', dInvSub: 'Cobrarle a GrayCo un trabajo', dPh: '📷 Subir fotos', dPhSub: 'Desde su celular, al trabajo', dBids: '📢 Ofertas nuevas para usted', dBidsSub: 'Trabajos abiertos para ofertar', dNeed: '📄 GrayCo necesita su {p}', dNeedSub: 'Súbalo en un minuto', dPick: '¿Qué trabajo?', dNoJobs: 'Todavía no hay trabajos.',
  mPay: '💵 Pagos y estado de pago', mPapers: '📄 Todos mis papeles', mMsgs: '💬 Mensajes a GrayCo', mSched: '📅 Mi horario', mTeam: '👥 Mi equipo', mScore: '📊 Mi calificación', mHelp: '❓ Ayuda', mLang: '🌐 Idioma', mOut: '🚪 Salir',
  helpT: 'Cómo funciona', help1: '📅 Mis trabajos → un trabajo → Horario: ponga los días que va a trabajar. Su PM los aprueba.', help2: '📷 Subir fotos: desde su celular, directo al trabajo. GrayCo las ve; el cliente solo si GrayCo las comparte.', help3: '🧾 Mandar factura: escoja el trabajo, escriba el monto, mande. El estado del pago está en ☰ Más → Pagos.', help4: '➕ ¿Trabaja en un trabajo que no aparece? Mis trabajos → "Estoy trabajando en un trabajo que no aparece".', helpCall: '📞 Llame a GrayCo ' + OFFICE });
function s3TabOf(k){ return k === 'jobs' ? 'home' : k === 'sched' ? 'dash' : k === 'pay' ? 'more' : k; }
function s3Jobs(){ return (HOME && HOME.jobs || []).filter(function(j){ return !/complete|closed|done|archiv|void/i.test(j.status || ''); }); }
function s3PickJob(then){
  var L2 = s3Jobs(); if (L2.length === 1) return then(L2[0].id);
  var sh = sheet(t('dPick'), L2.length ? L2.map(function(j){ return h('button', { type: 'button', class: 'btn', 'data-pick-job': j.id, style: 'min-height:56px;justify-content:flex-start;text-align:left', text: j.name, on: { click: function(){ sh.close(); then(j.id); } } }); }) : [h('div', { class: 'empty', text: t('dNoJobs') })]);
}
function dTile(key, title, sub, onClick, hot, attrs){
  return h('button', Object.assign({ type: 'button', class: 'd-tile' + (hot ? ' hot' : ''), 'data-dtile': key, on: { click: onClick } }, attrs || {}), [h('b', { text: title }), sub ? h('span', { text: sub }) : null]);
}
/* 🏠 Home: a calm start page — a welcome and big tiles for what to do next (each opens the right place) */
function dashTab(){
  s3Css(); ssCss();
  var me = (HOME && HOME.me) || {}, first = String(me.name || '').split(/\s+/)[0] || '';
  var signN = ((HOME || {}).toSign || []).length + ((HOME || {}).signPapers || []).filter(function(x){ return x && !x.signed; }).length, dvN = (((HOME || {}).davis || {}).open || []).length, weekN = ((HOME || {}).week || []).length;
  var p = (HOME || {}).papers || {}, need = ['w9', 'coi'].filter(function(k){ var x = p[k] || {}; return !x.onFile && !x.sent; }).map(function(k){ return k === 'w9' ? 'W-9' : 'COI'; });
  var bids = (HOME || {}).bids && HOME.bids.state === 'approved', bidsN = BIDS && !BIDS.err ? (BIDS.jobs || []).filter(function(j){ return !(j.myBid || j.mine || j.bid); }).length : 0;
  if (bids && !BIDS) loadBids().then(function(){ if (!JOB && TAB === 'dash') draw(); }, function(){});   /* once, for the (N) */
  var tiles = [];
  if (need.length) tiles.push(dTile('need', t('dNeed', { p: need.join(' / ') }), t('dNeedSub'), function(){ goTab('papers'); }, true));
  tiles.push(dTile('sign', t('dSign'), signN + dvN ? t('dSignN', { n: signN + dvN }) : t('dSignNone'), function(){ goTab('home'); }, signN + dvN > 0));
  tiles.push(dTile('week', t('dWeek'), weekN ? t('dWeekN', { n: weekN }) : t('dWeekNone'), function(){ goTab('sched'); }, false, { 'data-tab': 'sched' }));
  tiles.push(dTile('invoice', t('dInv'), t('dInvSub'), function(){ s3PickJob(function(pid){ quickInvoiceSheet(pid); }); }));
  tiles.push(dTile('photos', t('dPh'), t('dPhSub'), function(){ s3PickJob(function(pid){ addPhotos(pid); }); }));
  if (bids) tiles.push(dTile('bids', t('dBids') + (bidsN ? ' (' + bidsN + ')' : ''), t('dBidsSub'), function(){ goTab('bids'); }));
  var out = [];
  var hb = holdCard(); if (hb) out.push(hb);
  var dv = dvN ? dvCard('card') : null; if (dv) out.push(dv);   /* patch DAVIS: 🏛 certified payroll to fill out — no pay without it */
  out.push(h('section', { class: 'card d-hello', id: 'dHello' }, [h('div', { class: 'big', text: t('dHi') + (first ? ', ' + first : '') + ' 👋' }), me.company ? h('div', { class: 'muted', text: me.company }) : null, h('div', { class: 'muted', style: 'margin-top:4px', text: t('dWhat') })]));
  out.push(h('section', { class: 'd-tiles', id: 'dTiles' }, tiles));
  var tmc = tomorrowCard(); if (tmc) out.push(tmc);   /* SCHEDREVIEW: the evening reminder is this notice — on Home too */
  return out;
}
/* ☰ More: everything else, one simple list (what was Pay, Papers, team, language, scorecard …) */
function moreTab(){
  s3Css();
  var row = function(key, label, fn, attrs){ return h('button', Object.assign({ type: 'button', class: 'm-row', 'data-more': key, text: label, on: { click: fn } }, attrs || {})); };
  var jobs = s3Jobs();
  var langBox = h('div', { class: 'btns', id: 'mLang' }, [h('button', { type: 'button', class: 'btn' + (LANG === 'en' ? ' gold' : ''), disabled: LANG === 'en', text: 'English', on: { click: function(){ setLang('en', true); } } }), h('button', { type: 'button', class: 'btn' + (LANG === 'es' ? ' gold' : ''), disabled: LANG === 'es', text: 'Español', on: { click: function(){ setLang('es', true); } } })]);
  var list = h('section', { class: 'card m-list', id: 'moreList' }, [
    row('pay', t('mPay'), function(){ goTab('pay'); }, { 'data-tab': 'pay' }),
    row('papers', t('mPapers'), function(){ goTab('papers'); }),
    row('msgs', t('mMsgs'), function(){ s3PickJob(function(pid){ openJob(pid, 'messages'); }); }),
    row('sched', t('mSched'), function(){ goTab('sched'); }),
    row('help', t('mHelp'), function(){ sheet(t('helpT'), [h('p', { text: t('help1') }), h('p', { text: t('help2') }), h('p', { text: t('help3') }), h('p', { text: t('help4') }), h('a', { class: 'btn gold', href: telOf(OFFICE), text: t('helpCall') })]); }),
    row('out', t('mOut'), function(){ var b = document.getElementById('signOut'); if (b) b.click(); })]);
  void jobs;
  return [list, card(t('mLang'), [langBox]), teamCard(), scoreCard()];
}
Object.assign(L.en, { s3Bids: '📢 Bids', s3Jobs: '🧰 My jobs', s3Prof: '👤 Profile', s3Sched: '📅 Schedule', s3Photos: '📷 Add photos', s3Inv: '🧾 Send invoice', s3MySched: '📅 My schedule', s3Pay: '💵 My pay & invoices',
  sjBtn: '➕ I\'m working at a job not listed', sjT: 'A job not listed', sjHow: 'Type the job\'s address and your days. If it is a GrayCo job you\'re added to it; if not, GrayCo checks it and puts you on the right job.',
  sjAddr: 'Job address — number, street, city, ZIP', sjAddrPh: '123 Main St, Memphis, TN 38117', sjNeed: 'Type the address with the ZIP.', sjSend: 'Send', sjAdded: '✅ Added to the job — your days wait for the PM to approve',
  sjSent: '📨 Sent to GrayCo to confirm — you\'ll see the job here once they place you', sjMine: 'Addresses I sent', sjStAdded: '✅ Added', sjStSent: '⏳ Sent to GrayCo to confirm', sjStDeclined: '✖ Not placed — call GrayCo', sjStRemoved: '✖ Taken off by GrayCo',
  s3Company: '🏢 My company', s3Contact: 'Contact', s3Trades: 'Trades', s3Area: 'Service area', s3Phone: 'Phone', s3Email: 'E-mail', s3Change: 'To change these, edit your profile on the bid site or call GrayCo ' + OFFICE + '.', s3EditBids: '✏️ Edit on the bid site' });
Object.assign(L.es, { s3Bids: '📢 Ofertas', s3Jobs: '🧰 Mis trabajos', s3Prof: '👤 Perfil', s3Sched: '📅 Horario', s3Photos: '📷 Subir fotos', s3Inv: '🧾 Mandar factura', s3MySched: '📅 Mi horario', s3Pay: '💵 Mis pagos y facturas',
  sjBtn: '➕ Estoy trabajando en un trabajo que no aparece', sjT: 'Un trabajo que no aparece', sjHow: 'Escriba la dirección del trabajo y sus días. Si es un trabajo de GrayCo lo agregan; si no, GrayCo lo revisa y lo pone en el trabajo correcto.',
  sjAddr: 'Dirección — número, calle, ciudad, código postal', sjAddrPh: '123 Main St, Memphis, TN 38117', sjNeed: 'Escriba la dirección con el código postal.', sjSend: 'Enviar', sjAdded: '✅ Agregado al trabajo — sus días esperan la aprobación del PM',
  sjSent: '📨 Enviado a GrayCo para confirmar — verá el trabajo aquí cuando lo pongan', sjMine: 'Direcciones que mandé', sjStAdded: '✅ Agregado', sjStSent: '⏳ Enviado a GrayCo para confirmar', sjStDeclined: '✖ No se puso — llame a GrayCo', sjStRemoved: '✖ GrayCo lo quitó',
  s3Company: '🏢 Mi compañía', s3Contact: 'Contacto', s3Trades: 'Oficios', s3Area: 'Área de servicio', s3Phone: 'Teléfono', s3Email: 'Correo', s3Change: 'Para cambiar esto, edite su perfil en el sitio de ofertas o llame a GrayCo ' + OFFICE + '.', s3EditBids: '✏️ Editar en el sitio de ofertas' });
Object.assign(L.en, { msModeDays: '📆 Pick days', msModeRange: '➡️ Start → finish', msModeDaysHow: 'The days you will be there.', msModeRangeHow: 'Not sure of each day? Give your estimated start and finish.', msEstStart: 'Estimated start', msEstEnd: 'Estimated finish', msEstNeed: 'Pick the estimated finish.', msEstLine: 'Est. {a} → {b}' });
Object.assign(L.es, { msModeDays: '📆 Escoger días', msModeRange: '➡️ Inicio → fin', msModeDaysHow: 'Los días que va a estar ahí.', msModeRangeHow: '¿No sabe cada día? Ponga su inicio y fin estimados.', msEstStart: 'Inicio estimado', msEstEnd: 'Fin estimado', msEstNeed: 'Escoja el fin estimado.', msEstLine: 'Est. {a} → {b}' });
Object.assign(L.en, { msT: '📅 When I\'m working here', msHow: 'Your days on this job: first day, last day (or number of days), start time, how many workers, a note. Your PM approves them; then they are on GrayCo\'s schedule.', msCrew: 'How many workers (optional)', msCrewN: '{n} workers' });
Object.assign(L.es, { msT: '📅 Cuándo trabajo aquí', msHow: 'Sus días en este trabajo: primer día, último día (o número de días), hora de inicio, cuántos trabajadores, una nota. Su PM los aprueba; luego entran al calendario de GrayCo.', msCrew: 'Cuántos trabajadores (opcional)', msCrewN: '{n} trabajadores' });
var SJ_MINE = null;
function s3Css(){
  if (document.getElementById('s3-css')) return;
  var st = document.createElement('style'); st.id = 's3-css';
  st.textContent = '#tabs .s3-tab{min-height:56px;font-size:12px;font-weight:700;line-height:1.15;padding:2px}#tabs .s3-home{font-size:14px;background:var(--gold,#D4A017);color:#1a1a1a;border-radius:16px;margin:-10px 2px 0;min-height:64px;box-shadow:0 2px 8px rgba(0,0,0,.18)}' +
    '.d-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px}.d-tile{min-height:96px;border:1px solid #e5e7eb;border-radius:16px;background:#fff;text-align:left;padding:14px;display:flex;flex-direction:column;gap:6px;cursor:pointer;font-family:inherit}' +
    '.d-tile b{font-size:17px;line-height:1.2}.d-tile span{font-size:13px;color:#6b7280}.d-tile.hot{border:2px solid var(--gold,#D4A017);background:#FFFBEB}.d-hello .big{font-size:22px}' +
    '.m-list{display:flex;flex-direction:column;gap:0;padding:4px 0}.m-row{min-height:56px;border:0;border-bottom:1px solid #eef0f3;background:#fff;text-align:left;padding:0 16px;font:600 16px inherit;font-family:inherit;cursor:pointer}.m-row:last-child{border-bottom:0}' +
    '.s3-acts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px;flex-basis:100%;width:100%}' +
    '.s3-acts .btn{min-height:56px;font-size:15px;flex-direction:column;gap:2px;padding:4px 6px;line-height:1.15}.s3-top{display:flex;flex-direction:column;gap:8px}.s3-top .btn{min-height:56px;font-size:16px}' +
    '.s3-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ssrow{flex-wrap:wrap}';
  document.head.appendChild(st);
}
function s3Acts(pid, status, onPage){
  s3Css();
  var go = function(what){ return function(ev){ if (ev && ev.stopPropagation) ev.stopPropagation(); s3Do(pid, what); }; };
  return h('div', { class: 's3-acts', 'data-s3-acts': pid }, [
    h('button', { type: 'button', class: 'btn gold', 'data-s3': 'sched', text: t('s3Sched'), on: { click: go('sched') } }),
    h('button', { type: 'button', class: 'btn gold', 'data-s3': 'photos', text: t('s3Photos'), on: { click: go('photos') } }),
    h('button', { type: 'button', class: 'btn gold', 'data-s3': 'invoice', text: t('s3Inv'), on: { click: go('invoice') } })]);
}
function s3Do(pid, what){
  var act = function(){
    if (what === 'photos') return addPhotos(pid);
    if (what === 'invoice') return quickInvoiceSheet(pid);
    var c = document.getElementById('mySched'); if (c && c.scrollIntoView) try { c.scrollIntoView({ block: 'start' }); } catch (e) {}
    return msForm(null);
  };
  if (JOB && JOB.job && JOB.job.id === pid && (what !== 'sched' || document.getElementById('mySched'))) return act();
  return openJob(pid, 'scope').then(function(){ if (JOB && JOB.job && JOB.job.id === pid) act(); });
}
function s3Top(){
  s3Css();
  var kids = [h('button', { type: 'button', class: 'btn', id: 'sjBtn', text: t('sjBtn'), on: { click: function(){ sjForm(); } } }),
    h('button', { type: 'button', class: 'btn', 'data-tab': 'sched', text: t('s3MySched'), on: { click: function(){ goTab('sched'); } } })];
  var mine = (SJ_MINE || []).filter(function(r){ return r.state !== 'added' || !(HOME.jobs || []).some(function(j){ return j.id === r.pid; }); }).slice(0, 5);
  if (mine.length) kids.push(h('div', { id: 'sjMine' }, [h('div', { class: 'muted', text: t('sjMine') })].concat(mine.map(function(r){
    return h('div', { class: 'line', 'data-sj-req': r.id, 'data-sj-state': r.state }, [h('span', { text: r.address + (r.start ? ' · ' + dts(r.start) : '') }), h('span', { text: t(r.state === 'added' ? 'sjStAdded' : r.state === 'declined' ? 'sjStDeclined' : r.state === 'removed' ? 'sjStRemoved' : 'sjStSent') })]);
  }))));
  if (SJ_MINE === null) { SJ_MINE = []; api('p-selfjob', { op: 'list' }).then(function(r){ SJ_MINE = r.requests || []; if (!JOB && TAB === 'home' && SJ_MINE.length) draw(); }, function(){}); }
  return h('section', { class: 'card s3-top', id: 's3Top' }, kids);
}
function sjForm(){
  var ad = h('input', { type: 'text', class: 'inp', id: 'sjAddr', maxlength: '200', autocomplete: 'street-address', placeholder: t('sjAddrPh') });
  var today = todayYmd();
  var st = h('input', { type: 'date', class: 'inp', id: 'sjStart', min: today });
  var en = h('input', { type: 'date', class: 'inp', id: 'sjEnd', min: today });
  var nd = h('input', { type: 'number', class: 'inp', id: 'sjDays', min: '1', max: '60', inputmode: 'numeric', placeholder: '1' });
  var tm = h('input', { type: 'time', class: 'inp', id: 'sjTime' });
  var cr = h('input', { type: 'number', class: 'inp', id: 'sjCrew', min: '1', max: '99', inputmode: 'numeric' });
  var tk = h('input', { type: 'text', class: 'inp', id: 'sjTask', maxlength: '120', value: (HOME && HOME.me && HOME.me.trade) || '' });
  var nt = h('textarea', { class: 'inp', id: 'sjNote', rows: '2', maxlength: '500' });
  var err = h('div', { class: 'err', role: 'alert', id: 'sjErr' });
  st.addEventListener('change', function(){ if (!en.value || en.value < st.value) en.value = st.value; en.min = st.value || today; });
  nd.addEventListener('input', function(){ if (nd.value) en.value = ''; });
  var go = h('button', { type: 'button', class: 'btn gold', id: 'sjSend', text: t('sjSend') });
  var sh = sheet(t('sjT'), [h('div', { class: 'how', text: t('sjHow') }), field(t('sjAddr'), ad), field(t('msStart'), st), field(t('msEnd'), en), field(t('msOr'), nd), field(t('msTime'), tm), field(t('msCrew'), cr), field(t('msTask'), tk), field(t('msNotes'), nt), err, go]);
  go.addEventListener('click', function(){
    err.textContent = '';
    if (!/\b\d{5}\b/.test(ad.value) || !/^\s*\d+/.test(ad.value)) { err.textContent = t('sjNeed'); return; }
    if (!st.value) { err.textContent = t('msPick'); return; }
    busy(go, true);
    api('p-selfjob', { op: 'add', address: ad.value, start: st.value, end: nd.value ? '' : (en.value || st.value), days: nd.value || undefined, time: tm.value, crew: cr.value, task: tk.value, notes: nt.value, lang: LANG }).then(function(r){
      sh.close(); SJ_MINE = null; toast(t(r.result === 'added' ? 'sjAdded' : 'sjSent'));
      if (r.result === 'added' && r.request && r.request.pid) { var pid = r.request.pid; reloadHome().then(function(){ openJob(pid, 'scope'); }); } else reloadHome();
    }, function(x){ busy(go, false); err.textContent = x.message; });
  });
  return sh;
}
function s3Profile(){
  var me = (HOME && HOME.me) || {}, row = function(k, v, key){ return v ? [h('dt', { text: t(k) }), h('dd', { 'data-prof': key, text: v })] : []; };
  return h('section', { class: 'card', id: 's3Profile' }, [h('h2', { text: t('s3Company') }), h('div', { class: 'big', text: me.company || me.name || '' }),
    h('dl', { class: 'kv' }, [].concat(row('s3Contact', me.name, 'contact'), row('s3Phone', me.phone, 'phone'), row('s3Email', me.email, 'email'), row('s3Trades', me.trade, 'trades'), row('s3Area', me.area, 'area'))),
    h('div', { class: 'muted', text: t('s3Change') }), HOME && HOME.bids && HOME.bids.state === 'approved' ? h('a', { class: 'lnk', href: 'https://bids.grayco-cs.com/?view=mySettings', target: '_blank', rel: 'noopener', text: t('s3EditBids') }) : null]);
}
/* a link from the bid site: #job=<id>&do=sched|photos|invoice, or #selfjob (kept through the sign-in hand-off by portal.html) */
function s3Deep(){
  var hs = location.hash || ''; try { var kept = sessionStorage.getItem('gc_deep'); if (kept) { sessionStorage.removeItem('gc_deep'); hs = hs + '&' + kept; } } catch (e) {}
  if (/(?:^#|&)selfjob(?:&|$)/.test(hs)) { goTab('home'); sjForm(); return true; }
  var mj = /(?:^#|&)job=([A-Za-z0-9_.:-]{1,80})/.exec(hs), md = /(?:^#|&)do=(sched|photos|invoice)(?:&|$)/.exec(hs);
  if (mj && md) { s3Do(decodeURIComponent(mj[1]), md[1]); return true; }
  return false;
}
window.GCPartner = {
  a2hs: true,   /* patch A2HS: portal.html's GCP bar leaves subs to this file */
  start: function(opts){
    session = opts.session; H = opts.host;
    try { window.__gcFwSub = true; if (window._gcFieldWatch) window._gcFieldWatch.set({ app: 'portal-sub', role: 'sub', view: 'home' }); } catch (e) {}   /* patch FIELDWATCH */
    var saved = ''; try { saved = localStorage.getItem('gc_lang') || ''; } catch (e) {}
    LANG = saved === 'es' || saved === 'en' ? saved : (opts.lang === 'es' ? 'es' : 'en');
    if (H.setLang) H.setLang(LANG);
    buildTabs();
    return api('p-home').then(function(r){
      HOME = r;
      if (!saved && r.lang && r.lang !== LANG) setLang(r.lang, false);
      paintHello(); draw();
      a2Btn(); setTimeout(a2Card, 2500);   /* patch A2HS */
      if (/[#&]sign=/.test(location.hash || '') || (function(){ try { return !!sessionStorage.getItem('gc_sign_go'); } catch (e) { return false; } })()) hashSign(); else   /* patch PORTALDOCS2 */
      if (!s3Deep()) hashJob();   /* patch SUBHOME2: #job=<id>[&tab=…][&co=<id>] · patch SUBSIMPLE3: &do=sched|photos|invoice, #selfjob */
      try { if (sessionStorage.getItem('gc_go') === 'papers' || /[#&]go=papers/.test(location.hash || '')) { sessionStorage.removeItem('gc_go'); goTab('papers'); } } catch (e) {}   /* patch PAPERS1 */
      setInterval(function(){ if (!document.hidden && !document.querySelector('.sheet')) reloadHome(); }, 60000);
      document.addEventListener('visibilitychange', function(){ if (!document.hidden && !document.querySelector('.sheet')) reloadHome(); });   /* patch SUBSESS: phone awake again → fresh */
    }, function(e){
      if (ENDED) return;   /* signed out for real (H.ended showed that) */
      /* patch SUBSESS: could not load (no signal / a hiccup): still signed in — try again by itself */
      var main = document.getElementById('main'); main.innerHTML = '';
      var again = function(){ cleanup(); main.innerHTML = window.GCLOAD || '<div class="skel"></div>'; window.GCPartner.start(opts); };
      var onShow = function(){ if (!document.hidden) again(); };
      var iv = setInterval(function(){ if (!document.hidden) again(); }, 15e3);
      var cleanup = function(){ clearInterval(iv); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', onShow); };
      window.addEventListener('online', again); document.addEventListener('visibilitychange', onShow);
      main.appendChild(h('div', { class: 'off', id: 'pReconnect' }, [h('p', { text: e.message || t('loadFail') }), h('button', { type: 'button', class: 'btn gold', text: t('retry'), on: { click: again } })]));
    });
  },
  setLang: setLang,
  signup: signup,   /* patch SUBSIGNUP: portal.html's sign-in screen → "New subcontractor? Create your account" */
  pending: pendStart,   /* patch SUBPEND: the "waiting for approval" page (host = { ended(), upgrade(), setLang(l) }) */
  _state: function(){ return { home: HOME, job: JOB, tab: TAB, jtab: JTAB, lang: LANG }; },
  L: L
};
})();
