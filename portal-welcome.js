/* GrayCo customer portal — patch PORTALWELCOME (owner 12/9, preview): "👋 Welcome to your GrayCo portal" at the top of Home.
   Worded for the customer's KIND — homeowner · insurance / restoration · property manager · GC / commercial · unknown (generic) —
   matching the welcome e-mail's "What your portal does for you" (netlify/functions/_lib/welcome.js WORDS), but short: one
   friendly line, 4–6 rows that each open the right part of the portal, the PM's name + phone, and "Got it".
   The kind is the SERVER's (portal.js welcomeOf → view.welcome); this page never decides it. A row whose tab is switched off for
   this customer is left out. "Got it" hides it for good on this device; it also stops after the customer's 3rd visit
   (localStorage per customer key, every read / write in try / catch — no storage, it simply shows). A staff preview never counts.
   No timers, no requests of its own. Never on the sub portal. EN / ES. */
(function(){
'use strict';
if (window.__GC_PWELCOME__) return; window.__GC_PWELCOME__ = true;
var MAX_VISITS = 3, OFFICE = '901-585-0944';
var card = null, painted = '', counted = {};

/* the words: { t: title, sub: [ [icon, label, line, target] ] } — target: 'sched' | 'photos' | 'docs' | 'pay' | 'msgs' */
var W = {
  en: {
    title: '👋 Welcome to your GrayCo portal', got: 'Got it', pmL: 'Your project manager', office: 'GrayCo office',
    homeowner: { hi: 'Thank you for choosing GrayCo! Everything about your project is right here, on your phone or computer.', rows: [
      ['📅', 'Your schedule', 'See where your project stands and when we are coming.', 'sched'],
      ['📸', 'Photos', 'Progress photos from the job, as the work goes.', 'photos'],
      ['✍️', 'Sign your estimate and change orders', 'Read and sign online — no printing, no scanning.', 'docs'],
      ['💳', 'Invoices', 'See each invoice {pay}.', 'pay'],
      ['💬', 'Messages', 'Message your project manager right from here.', 'msgs']] },
    insurance: { hi: 'We are sorry you are dealing with this — and glad you called GrayCo. Follow the work and your claim paperwork here.', rows: [
      ['📋', 'Where the work stands', 'Your claim and the work, step by step.', 'sched'],
      ['📸', 'Photos', 'Before, during and after — the ones your adjuster needs too.', 'photos'],
      ['📑', 'Scope and claim documents', 'Reports, the scope and the papers for your claim, kept together.', 'docs'],
      ['✍️', 'Approve and sign', 'Estimates, contract and change orders — online.', 'docs'],
      ['💳', 'Invoices', 'See each invoice {pay}.', 'pay'],
      ['💬', 'Messages', 'Message your project manager right from here.', 'msgs']],
      boxT: '🤝 Working with your insurance company',
      box: 'We work directly with your insurance company and adjuster on the scope. In general, insurance pays for the covered, approved work; you pay your deductible and anything you add that insurance does not cover. Your project manager will go over who pays what before the work starts.' },
    pm: { hi: 'Thank you for working with GrayCo. Status, approvals, invoices and documents for your properties — in one login.', rows: [
      ['🛠️', 'Job status', 'Where this job stands, with dates.', 'sched'],
      ['📸', 'Photos', 'Photos from the job, as the work goes.', 'photos'],
      ['✅', 'Approvals', 'Review and approve estimates and change orders online.', 'docs'],
      ['💳', 'Invoices', 'Each invoice for this property — see it {pay}.', 'pay'],
      ['💬', 'Messages', 'Message your project manager — ask for our W-9 or a certificate of insurance any time.', 'msgs']],
      multiSw: '🏢 You have {n} properties with us — all of them are here, in one login. Tap ‹ All projects at the top to switch.',
      multiLink: '🏢 You have {n} properties with us — sign in with your e-mail to see all of them in one login.' },
    gc: { hi: 'Thank you for working with GrayCo. Your project with us, in one place for your team.', rows: [
      ['📅', 'Schedule', 'Our schedule and progress on the job.', 'sched'],
      ['📑', 'Documents', 'Plans, signed contracts, lien waivers and our COI and W-9.', 'docs'],
      ['🔁', 'Change orders', 'Review, approve and sign change orders online.', 'docs'],
      ['💳', 'Pay applications and invoices', 'See each one and where it stands.', 'pay'],
      ['💬', 'Messages', 'Message our project manager right from here.', 'msgs']] },
    '': { hi: 'Thank you for choosing GrayCo. Everything about your job is in one place.', rows: [
      ['📋', 'Updates and schedule', 'See where your project stands.', 'sched'],
      ['📸', 'Photos', 'Photos from the job as the work goes.', 'photos'],
      ['✍️', 'Documents to sign', 'Estimates, contracts and change orders — sign online.', 'docs'],
      ['💳', 'Invoices', 'See each invoice {pay}.', 'pay'],
      ['💬', 'Messages', 'Message your project manager right from here.', 'msgs']] },
    payOn: 'and pay online', payOff: 'and how to pay'
  },
  es: {
    title: '👋 Bienvenido a su portal GrayCo', got: 'Entendido', pmL: 'Su gerente de proyecto', office: 'Oficina de GrayCo',
    homeowner: { hi: '¡Gracias por escoger a GrayCo! Todo sobre su proyecto está aquí, en su teléfono o computadora.', rows: [
      ['📅', 'Su calendario', 'Vea cómo va su proyecto y cuándo vamos.', 'sched'],
      ['📸', 'Fotos', 'Fotos del avance del trabajo.', 'photos'],
      ['✍️', 'Firme su estimado y órdenes de cambio', 'Léalos y fírmelos en línea — sin imprimir ni escanear.', 'docs'],
      ['💳', 'Facturas', 'Vea cada factura {pay}.', 'pay'],
      ['💬', 'Mensajes', 'Escríbale a su gerente de proyecto desde aquí.', 'msgs']] },
    insurance: { hi: 'Sentimos que esté pasando por esto — y nos alegra que llamó a GrayCo. Siga el trabajo y los papeles de su reclamo aquí.', rows: [
      ['📋', 'Cómo va el trabajo', 'Su reclamo y el trabajo, paso a paso.', 'sched'],
      ['📸', 'Fotos', 'Antes, durante y después — las que su ajustador también necesita.', 'photos'],
      ['📑', 'Alcance y documentos del reclamo', 'Reportes, el alcance y los papeles de su reclamo, juntos.', 'docs'],
      ['✍️', 'Aprobar y firmar', 'Estimados, contrato y órdenes de cambio — en línea.', 'docs'],
      ['💳', 'Facturas', 'Vea cada factura {pay}.', 'pay'],
      ['💬', 'Mensajes', 'Escríbale a su gerente de proyecto desde aquí.', 'msgs']],
      boxT: '🤝 Cómo trabajamos con su aseguranza',
      box: 'Trabajamos directamente con su compañía de seguros y su ajustador en el alcance. Por lo general, el seguro paga el trabajo cubierto y aprobado; usted paga su deducible y lo que agregue que el seguro no cubra. Su gerente de proyecto le explicará quién paga qué antes de empezar.' },
    pm: { hi: 'Gracias por trabajar con GrayCo. Estado, aprobaciones, facturas y documentos de sus propiedades — con un solo acceso.', rows: [
      ['🛠️', 'Estado del trabajo', 'Cómo va este trabajo, con fechas.', 'sched'],
      ['📸', 'Fotos', 'Fotos del trabajo, según avanza.', 'photos'],
      ['✅', 'Aprobaciones', 'Revise y apruebe estimados y órdenes de cambio en línea.', 'docs'],
      ['💳', 'Facturas', 'Cada factura de esta propiedad — véala {pay}.', 'pay'],
      ['💬', 'Mensajes', 'Escríbale a su gerente de proyecto — pida nuestro W-9 o un certificado de seguro cuando quiera.', 'msgs']],
      multiSw: '🏢 Tiene {n} propiedades con nosotros — todas están aquí, con un solo acceso. Toque ‹ Todos los proyectos arriba para cambiar.',
      multiLink: '🏢 Tiene {n} propiedades con nosotros — entre con su correo para verlas todas con un solo acceso.' },
    gc: { hi: 'Gracias por trabajar con GrayCo. Su proyecto con nosotros, en un solo lugar para su equipo.', rows: [
      ['📅', 'Calendario', 'Nuestro calendario y el avance del trabajo.', 'sched'],
      ['📑', 'Documentos', 'Planos, contratos firmados, liberaciones de gravamen y nuestro COI y W-9.', 'docs'],
      ['🔁', 'Órdenes de cambio', 'Revise, apruebe y firme órdenes de cambio en línea.', 'docs'],
      ['💳', 'Solicitudes de pago y facturas', 'Vea cada una y en qué estado está.', 'pay'],
      ['💬', 'Mensajes', 'Escríbale a nuestro gerente de proyecto desde aquí.', 'msgs']] },
    '': { hi: 'Gracias por escoger a GrayCo. Todo sobre su trabajo está en un solo lugar.', rows: [
      ['📋', 'Novedades y calendario', 'Vea cómo va su proyecto.', 'sched'],
      ['📸', 'Fotos', 'Fotos del trabajo según avanza.', 'photos'],
      ['✍️', 'Documentos para firmar', 'Estimados, contratos y órdenes de cambio — firme en línea.', 'docs'],
      ['💳', 'Facturas', 'Vea cada factura {pay}.', 'pay'],
      ['💬', 'Mensajes', 'Escríbale a su gerente de proyecto desde aquí.', 'msgs']] },
    payOn: 'y pague en línea', payOff: 'y cómo pagar'
  }
};
var KINDS = { homeowner: 1, insurance: 1, pm: 1, gc: 1 };

function M(){ try { return window.GCPortalMain && window.GCPortalMain.cur(); } catch (e) { return null; } }
function h(tag, attrs, kids){
  var el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function(k){
    var v = attrs[k]; if (v == null || v === false) return;
    if (k === 'text') el.textContent = v;
    else if (k === 'on') Object.keys(v).forEach(function(e){ el.addEventListener(e, v[e]); });
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  (kids || []).forEach(function(c){ if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
/* per customer, per device: { n: visits counted, done: "Got it" tapped } */
function sKey(w){ return 'gc_pwelcome_' + String(w && w.key || 'x').replace(/[^a-z0-9]/gi, '').slice(0, 24); }
function readSt(w){ try { var v = JSON.parse(localStorage.getItem(sKey(w)) || 'null'); return v && typeof v === 'object' ? v : { n: 0 }; } catch (e) { return { n: 0 }; } }
function writeSt(w, v){ try { localStorage.setItem(sKey(w), JSON.stringify(v)); } catch (e) {} }
/* one visit = one opening of the portal in a tab (sessionStorage), counted the first time Home is shown */
function countVisit(w, st){
  var k = sKey(w); if (counted[k]) return st; counted[k] = 1;
  var seen = false; try { seen = sessionStorage.getItem(k) === '1'; sessionStorage.setItem(k, '1'); } catch (e) {}
  if (seen) return st;
  st.n = (Number(st.n) || 0) + 1; writeSt(w, st); return st;
}
function css(){
  if (document.getElementById('gc-pwelcome-css')) return;
  var st = document.createElement('style'); st.id = 'gc-pwelcome-css';
  /* order -2 = the schedule's own (portal.html: #gcSched{order:-2}) and first in the page → on top of Home, under the job switcher */
  st.textContent = '#gcWelcome{order:-2;border-top:4px solid var(--gold,#D4A017)}#gcWelcome h2{font-size:17px}' +
    '#gcWelcome .pw-hi{margin:0;font-size:15px;line-height:1.45;color:var(--ink,#14202E)}' +
    '#gcWelcome .pw-rows{display:flex;flex-direction:column;border:1px solid var(--edge,#E2DCCD);border-radius:12px;overflow:hidden}' +
    '#gcWelcome .pw-row{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:10px 12px;background:#fff;border:0;border-top:1px solid var(--rule,#EFEAE0);font:inherit;color:inherit;text-align:left;cursor:pointer}' +
    '#gcWelcome .pw-row:first-child{border-top:0}#gcWelcome .pw-row:hover,#gcWelcome .pw-row:focus-visible{background:var(--goldBg,#FCF0CF);outline:none}' +
    '#gcWelcome .pw-ic{flex:0 0 36px;height:36px;border-radius:10px;background:var(--goldBg,#FCF0CF);display:flex;align-items:center;justify-content:center;font-size:18px}' +
    '#gcWelcome .pw-tx{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}#gcWelcome .pw-tx b{font-size:15px}#gcWelcome .pw-tx span{font-size:13px;color:var(--mute,#55626F);line-height:1.35}' +
    '#gcWelcome .pw-go{flex:0 0 auto;color:var(--goldDk,#8A5A00);font-size:20px;font-weight:700}' +
    '#gcWelcome .pw-multi{margin:0;font-size:14px;line-height:1.45;background:var(--goldBg,#FCF0CF);border-radius:10px;padding:10px 12px}' +
    '#gcWelcome .pw-box{border:1px solid var(--edge,#E2DCCD);background:#fffdf7;border-radius:12px;padding:10px 12px}#gcWelcome .pw-box b{display:block;font-size:15px;margin-bottom:4px}#gcWelcome .pw-box p{margin:0;font-size:14px;line-height:1.45}' +
    '#gcWelcome .pw-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}#gcWelcome .pw-pm{font-size:14px;line-height:1.4}#gcWelcome .pw-pm a{color:var(--navy2,#1A3A5F);font-weight:700;white-space:nowrap}' +
    '#gcWelcome .pw-got{min-width:120px}';
  document.head.appendChild(st);
}
function homeShown(){ var t = document.getElementById('tabs'); if (!t || t.hidden) return false; var b = document.querySelector('nav.tabs button[data-tab="home"]'); return !b || b.getAttribute('aria-selected') === 'true'; }
function remove(){ if (card && card.parentNode) card.parentNode.removeChild(card); card = null; painted = ''; }
/* the schedule / where the job stands, on Home */
function schedEl(){
  var el = document.getElementById('schedSteps') || document.getElementById('insTrack') || document.getElementById('gc-claimhelp') || document.getElementById('claim') || document.getElementById('track') || document.getElementById('estDone');
  return el ? (el.closest('section.card') || el) : null;
}
function goTo(t){
  var g = window.GCPortalMain; if (!g) return;
  if (t !== 'sched') { g.go(t); return; }
  g.go('home'); tick();   /* the card is back on top before the page scrolls (else it pushes the schedule down) */
  try { var el = schedEl(); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
}
function build(m){
  var es = m.lang === 'es', L = W[es ? 'es' : 'en'], w = m.welcome, kind = KINDS[w.kind] ? w.kind : '', K = L[kind], sh = m.show || {};
  var pay = m.payOnline ? L.payOn : L.payOff;
  var rows = K.rows.filter(function(r){ return r[3] === 'sched' || sh[r[3]] !== false; }).slice(0, 6);
  var kids = [h('h2', { text: L.title }), h('p', { class: 'pw-hi', text: K.hi })];
  if (kind === 'pm' && Number(w.jobs) > 1) kids.push(h('p', { class: 'pw-multi', 'data-pw-multi': String(w.jobs), text: (m.jobs > 1 ? K.multiSw : K.multiLink).replace('{n}', String(w.jobs)) }));
  kids.push(h('div', { class: 'pw-rows', role: 'list' }, rows.map(function(r){
    return h('button', { type: 'button', class: 'pw-row', role: 'listitem', 'data-pw-go': r[3], on: { click: function(){ goTo(r[3]); } } }, [
      h('span', { class: 'pw-ic', 'aria-hidden': 'true', text: r[0] }),
      h('span', { class: 'pw-tx' }, [h('b', { text: r[1] }), h('span', { text: r[2].replace('{pay}', pay) })]),
      h('span', { class: 'pw-go', 'aria-hidden': 'true', text: '›' })]);
  })));
  if (kind === 'insurance' && K.boxT) kids.push(h('div', { class: 'pw-box', 'data-pw-ins': '1' }, [h('b', { text: K.boxT }), h('p', { text: K.box })]));
  var pm = m.pm || {}, phone = pm.phone || OFFICE;
  kids.push(h('div', { class: 'pw-foot' }, [
    h('div', { class: 'pw-pm', 'data-pw-pm': '1' }, ['👷 ' + L.pmL + ': ', h('b', { text: pm.name || L.office }), ' · ', h('a', { href: 'tel:' + String(phone).replace(/[^0-9+]/g, ''), text: phone })]),
    h('button', { type: 'button', class: 'btn gold pw-got', id: 'gcWelcomeGot', text: L.got, on: { click: function(){
      if (!m.preview) { var st = readSt(w); st.done = true; writeSt(w, st); }
      gone[sKey(w)] = 1; remove();
    } } })]));
  var c = h('section', { class: 'card', id: 'gcWelcome', 'data-kind': kind || 'unknown', 'aria-label': L.title }, kids);
  return c;
}
var gone = {};
function place(){
  var main = document.getElementById('main'); if (!main || !card) return;
  var host = main.querySelector('.col-r') || main;
  var first = host.firstElementChild; while (first && first.classList && first.classList.contains('jobbar')) first = first.nextElementSibling;
  if (first === card) return;
  host.insertBefore(card, first || null);
}
function tick(){
  if (window.GCPartner) { remove(); return; }   /* the sub portal never shows this */
  var m = M();
  if (!m || !m.shown || !m.welcome || !homeShown()) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  var w = m.welcome, k = sKey(w);
  if (gone[k]) { remove(); return; }
  if (!m.preview) {
    var st = countVisit(w, readSt(w));
    if (st.done || (Number(st.n) || 0) > MAX_VISITS) { gone[k] = 1; remove(); return; }
  }
  var sig = [m.pid, m.lang, w.kind, w.jobs, m.jobs, m.payOnline, JSON.stringify(m.show || {}), m.pm && m.pm.name, m.pm && m.pm.phone].join('|');
  if (!card || sig !== painted) { css(); var c = build(m); if (card && card.parentNode) card.parentNode.replaceChild(c, card); card = c; painted = sig; }
  place();
}
try {
  var mainEl = document.getElementById('main');
  if (mainEl) new MutationObserver(function(){ tick(); }).observe(mainEl, { childList: true, subtree: true });
  var tb = document.getElementById('tabs'); if (tb) new MutationObserver(function(){ tick(); }).observe(tb, { attributes: true, subtree: true, attributeFilter: ['hidden', 'aria-selected'] });
} catch (e) {}
tick();
window._gcPortalWelcome = { words: W, refresh: tick };
})();
