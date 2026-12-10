/* ============================================================================
   GrayCo — 🦺 RESTORATION SAFETY PROGRAM: the content, the papers, the job rules and the dates (patch SAFETYTRAIN).   /safety-core.js
   ONE file for the CRM page (window._gcSafetyCore) and the server / tests (require('./safety-core.js')). Pure: no I/O, no timers.

   Sources: "GrayCo Restoration Safety Program" (effective 12/10/2026, 7 pages) and "HST Study Guide" (8 pages) — both the owner's PDFs
   (company-docs/5b7e2c90d41a8f36/). The OSHA wording quoted word for word (29 CFR 1910.1030 Appendix A, 29 CFR 1910.134 Appendix D) is
   the version that counts; the Spanish beside it is a translation for reading only. Nothing here adds a legal rule the PDFs or the cited
   OSHA standards do not state.
     courses(lang)     → the two 🎓 Training courses in that language (part ids never change between languages, so a tick stays put)
     JHA               → the page-2 job hazard assessment checklist (sections → items), PPE_LEVELS (the PPE selection guide)
     facts(p, extra)   → what the job is (restoration, Cat 3, mold, fire, odor / ozone, year built, subs, crew)
     RULES / evaluate(p, extra) → which safety papers this job needs, who signs, done / missing
     paper(id, lang, ctx) → a printable paper (EN or ES); PAPERS → the list
     addWorkingDays, hepbDue, postWindow (300A, Feb 1 – Apr 30), refreshDue (yearly refreshers), recordable / severe (OSHA 1904)
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ymd(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function L(o, lang){ if (o && typeof o === 'object' && !Array.isArray(o)) return s(o[lang === 'es' ? 'es' : 'en'] || o.en); return s(o); }
function T(en, es){ return { en: en, es: es }; }
function lines(a){ return a.join('\n'); }

/* ── the files (the owner's two PDFs, staff only: company-docs/<random>/) ── */
var DIR = '/company-docs/5b7e2c90d41a8f36/';
var FILES = {
  program: { url: DIR + 'GrayCo_Restoration_Safety_Program.pdf', name: T('GrayCo Restoration Safety Program (PDF, 7 pages)', 'Programa de Seguridad en Restauración de GrayCo (PDF en inglés, 7 páginas)') },
  hst: { url: DIR + 'HST_Study_Guide.pdf', name: T('HST Study Guide (PDF, 8 pages)', 'Guía de estudio HST (PDF en inglés, 8 páginas)') }
};

/* ── words the screens use ── */
var UI = {
  lang: T('Español', 'English'), langBtn: T('ES', 'EN'),
  sign: T('✍ Sign', '✍ Firmar'), signed: T('Signed', 'Firmado'), name: T('Your full name', 'Su nombre completo'), date: T('Date', 'Fecha'),
  typeName: T('Type your full name to sign. Your name, the date and the time are saved with this record.', 'Escriba su nombre completo para firmar. Se guardan su nombre, la fecha y la hora con este registro.'),
  trainer: T('Trainer', 'Instructor'), trainerSign: T('Trainer sign-off', 'Firma del instructor'), waitingTrainer: T('waiting for the trainer to sign', 'esperando la firma del instructor'),
  refresher: T('Yearly refresher due', 'Repaso anual pendiente'), refreshed: T('✓ I reviewed it again', '✓ Lo repasé de nuevo'),
  files: T('Reference documents', 'Documentos de referencia'), encouraged: T('Encouraged for technicians (optional)', 'Recomendado para técnicos (opcional)'),
  beforeFirst: T('Required before your first restoration job.', 'Obligatorio antes de su primer trabajo de restauración.'),
  print: T('🖨 Print', '🖨 Imprimir'), close: T('Close', 'Cerrar'), save: T('Save', 'Guardar'),
  translation: T('', 'Traducción al español para leer. La versión en inglés es la que cuenta.')
};

/* ═════════════ 1 · THE COURSES ═════════════ */
function q(qe, qs, ce, cs, a, we, ws){ return { q: T(qe, qs), c: ce.map(function(x, i){ return T(x, cs[i]); }), a: a, why: T(we, ws) }; }
var ACK_TEXT = T('I have received, read and been trained on the GrayCo Restoration Safety Program. I understand it and agree to follow it. I understand I may stop work I believe is unsafe and must report every injury, exposure and hazard.',
  'He recibido, leído y he sido capacitado en el Programa de Seguridad en Restauración de GrayCo. Lo entiendo y acepto cumplirlo. Entiendo que puedo detener un trabajo que creo que no es seguro y que debo reportar toda lesión, exposición y peligro.');

var PROGRAM = {
  id: 'safety-program', cat: 'OSHA / Safety', passPct: 80, cos: ['mitigation', 'environmental'],
  required: ['insurance', 'super', 'pm', 'apm', 'enviro'],   /* the roles that do restoration field work (the role keys of 🎓 Training) */
  gate: 'restoration', files: ['program'],
  title: T('🦺 GrayCo Restoration Safety Program', '🦺 Programa de Seguridad en Restauración de GrayCo'),
  intro: T('Effective December 10, 2026. The safety rules for every GrayCo restoration job: water, mold, fire and smoke, sewage and storm losses. **Required before your first restoration job.** Read each part, pass the test (80 %), then sign the acknowledgment. Respirators and bloodborne pathogens are reviewed again every year.',
    'Vigente desde el 10 de diciembre de 2026. Las reglas de seguridad para todo trabajo de restauración de GrayCo: daños por agua, moho, fuego y humo, aguas negras y tormentas. **Obligatorio antes de su primer trabajo de restauración.** Lea cada parte, apruebe el examen (80 %) y luego firme el acuse de recibo. Los respiradores y los patógenos de la sangre se repasan cada año.'),
  parts: [
    { id: 'scope', title: T('1. Purpose, scope and who does what', '1. Propósito, alcance y quién hace qué'),
      body: T(lines(['No job is worth an injury. **Any worker may stop work they believe is unsafe without penalty** and must tell the job lead right away.',
        'This program follows OSHA (federal OSHA in Arkansas and Mississippi; TOSHA in Tennessee), the IICRC S500 (water), S520 (mold) and S700 (fire and smoke) standards, and the EPA lead and asbestos rules. Where two rules differ, the stricter one applies.',
        '| Who | Does |', '| --- | --- |',
        '| Owners | Approve this program and fund it (money, equipment, time); name the Safety Coordinator; review the program and the injury records every January |',
        '| Safety Coordinator | Keeps this program, the SDS library, the OSHA logs and the training records; runs the respiratory protection program and the yearly fit tests; investigates every injury and near miss; does surprise site checks |',
        '| Job lead / restoration PM | Does the hazard assessment before work starts and updates it when conditions change; makes sure the right PPE and equipment are on the truck; holds a short safety talk at the start of each job; stops work when a hazard is not controlled |',
        '| Every technician | Follows this program and wears the PPE issued; inspects their own PPE and tools before use; reports every injury, exposure, near miss and hazard the same day |',
        '| Subcontractors | Follow this program and OSHA on GrayCo sites; bring their own trained and certified people; give the job lead their SDSs for any chemicals they bring |']),
        lines(['Ningún trabajo vale una lesión. **Cualquier trabajador puede detener un trabajo que cree que no es seguro, sin castigo,** y debe avisar de inmediato al líder del trabajo.',
        'Este programa sigue a OSHA (OSHA federal en Arkansas y Mississippi; TOSHA en Tennessee), las normas IICRC S500 (agua), S520 (moho) y S700 (fuego y humo), y las reglas de la EPA sobre plomo y asbesto. Cuando dos reglas son distintas, se aplica la más estricta.',
        '| Quién | Qué hace |', '| --- | --- |',
        '| Dueños | Aprueban este programa y le dan dinero, equipo y tiempo; nombran al Coordinador de Seguridad; revisan el programa y los registros de lesiones cada enero |',
        '| Coordinador de Seguridad | Mantiene este programa, la biblioteca de SDS, los registros de OSHA y los registros de capacitación; dirige el programa de protección respiratoria y las pruebas de ajuste anuales; investiga toda lesión y casi-accidente; hace revisiones sorpresa en la obra |',
        '| Líder del trabajo / PM de restauración | Hace la evaluación de peligros antes de empezar y la actualiza cuando cambian las condiciones; se asegura de que el EPP y el equipo correctos estén en el camión; da una charla corta de seguridad al empezar cada trabajo; detiene el trabajo cuando un peligro no está controlado |',
        '| Cada técnico | Cumple este programa y usa el EPP que se le da; revisa su propio EPP y herramientas antes de usarlos; reporta el mismo día toda lesión, exposición, casi-accidente y peligro |',
        '| Subcontratistas | Cumplen este programa y OSHA en las obras de GrayCo; traen su propia gente capacitada y certificada; entregan al líder del trabajo las SDS de los químicos que traigan |'])) },
    { id: 'jha', title: T('2. The job hazard assessment', '2. La evaluación de peligros del trabajo'),
      body: T(lines(['The job lead walks the loss **before any crew starts work**, fills in the checklist on the job in the CRM (job → 🦺 Safety docs → Job hazard assessment) and saves it in the job file. **Redo it if conditions change** (new water, collapse, lead or asbestos found).',
        '- Structure and access: floors, ceilings and roof safe; a safe way in and out and a second exit; confined-space check for crawlspaces and attics.',
        '- Utilities: power to wet areas shut off at the panel or confirmed safe; gas smell checked (if present, leave and call the gas company); water source stopped.',
        '- Contamination: water category 1 / 2 / 3 and time since the loss; visible mold and its area; the year built (**before 1978: treat paint as lead unless tested; before 1981 or unknown: test suspect materials for asbestos before disturbing**); sharps, blood or body fluids; animal waste, rodents, insects, snakes; soot or chemicals.',
        '- Work and equipment: demolition; chemicals listed and SDSs on hand; generators outside, away from openings; ladders or work over 6 feet; heavy lifting; heat index or cold.',
        '- People: occupants, children, pregnant women, the elderly or people with breathing problems moved out of the work area; pets out; homeowner or tenant conflict.',
        'Then choose the controls with the hierarchy — **remove the hazard, substitute, engineering, administrative, then PPE** — pick the PPE level and sign.']),
        lines(['El líder del trabajo recorre el daño **antes de que cualquier cuadrilla empiece**, llena la lista en el trabajo en el CRM (trabajo → 🦺 Documentos de seguridad → Evaluación de peligros) y la guarda en el expediente del trabajo. **Repítala si cambian las condiciones** (agua nueva, derrumbe, se encuentra plomo o asbesto).',
        '- Estructura y acceso: pisos, techos y techo exterior seguros; una entrada y salida segura y una segunda salida; revisión de espacio confinado en sótanos bajos (crawlspace) y áticos.',
        '- Servicios: la electricidad de las áreas mojadas apagada en el panel o confirmada segura; revisar olor a gas (si lo hay, salga y llame a la compañía de gas); la fuente de agua detenida.',
        '- Contaminación: categoría del agua 1 / 2 / 3 y el tiempo desde el daño; moho visible y su área; el año de construcción (**antes de 1978: trate la pintura como plomo a menos que se haya probado; antes de 1981 o si no se sabe: pruebe los materiales sospechosos de asbesto antes de tocarlos**); objetos punzantes, sangre o fluidos corporales; desechos de animales, roedores, insectos, serpientes; hollín o químicos.',
        '- Trabajo y equipo: demolición; químicos en la lista y sus SDS a la mano; generadores afuera, lejos de aberturas; escaleras o trabajo a más de 6 pies; levantar cosas pesadas; índice de calor o frío.',
        '- Personas: ocupantes, niños, mujeres embarazadas, ancianos o personas con problemas para respirar fuera del área de trabajo; mascotas fuera; conflictos con el dueño o inquilino.',
        'Después elija los controles con la jerarquía — **eliminar el peligro, sustituir, controles de ingeniería, controles administrativos y, al final, EPP** — escoja el nivel de EPP y firme.'])) },
    { id: 'ppe', title: T('3. PPE selection guide', '3. Guía para escoger el EPP'),
      body: T(lines(['This is the **minimum**; the job lead adds more when the hazard assessment calls for it. **Safety-toe boots are worn on every job.**',
        '| Work | Minimum PPE |', '| --- | --- |',
        '| Category 1 water, no mold, no demolition | Nitrile gloves, safety glasses |',
        '| Category 1 or 2 with drywall, pad or flooring removal | Nitrile gloves under work gloves; safety glasses or goggles; N95 or a half-face respirator with P100 filters; hearing protection when running saws or many air movers |',
        '| Category 3 (sewage, rising floodwater), trauma or biohazard | Waterproof disposable coveralls with hood, taped at wrists and ankles; nitrile gloves under heavy rubber or cut-resistant gloves; rubber boots or boot covers over safety boots; goggles, or a full-face respirator with P100 filters (full-face preferred); sharps: tongs and a sharps container, never bare hands |',
        '| Mold under about 10 SF, no containment | N95, gloves, goggles |',
        '| Mold, containment jobs | Half-face or full-face P100, disposable coveralls with hood and boot covers, nitrile gloves, goggles if half-face |',
        '| Mold, large or heavy growth, or a sensitive occupant | Full-face P100 or a PAPR |',
        '| Fire and smoke cleanup | Full-face or half-face respirator with P100 filters plus organic vapor cartridges; disposable coveralls, nitrile gloves, goggles if half-face; hard hat and cut-resistant gloves around burned framing and debris |',
        '| Odor treatments (thermal fogging, hydroxyl, ozone) | The respirator and cartridges the product SDS calls for, usually organic vapor. Ozone: nobody in the space while running; post a sign on every entry; air the space out before re-entry |',
        '| Lead or asbestos work | Follow the lead and asbestos section. Only certified workers do this work |',
        'Every job: check the weather and heat index, and wear high-visibility vests around traffic or equipment.']),
        lines(['Esto es lo **mínimo**; el líder del trabajo agrega más cuando la evaluación de peligros lo pide. **Las botas con punta de seguridad se usan en todo trabajo.**',
        '| Trabajo | EPP mínimo |', '| --- | --- |',
        '| Agua categoría 1, sin moho, sin demolición | Guantes de nitrilo, lentes de seguridad |',
        '| Categoría 1 o 2 quitando tablaroca, bajo-alfombra o pisos | Guantes de nitrilo debajo de guantes de trabajo; lentes de seguridad o goggles; N95 o respirador de media cara con filtros P100; protección para los oídos al usar sierras o muchos ventiladores |',
        '| Categoría 3 (aguas negras, inundación que sube), trauma o riesgo biológico | Overol desechable impermeable con capucha, sellado con cinta en muñecas y tobillos; guantes de nitrilo debajo de guantes gruesos de hule o anticorte; botas de hule o cubrebotas sobre las botas de seguridad; goggles, o respirador de cara completa con filtros P100 (mejor cara completa); objetos punzantes: pinzas y un contenedor para punzantes, nunca con las manos |',
        '| Moho de menos de unos 10 pies², sin contención | N95, guantes, goggles |',
        '| Moho, trabajos con contención | Media cara o cara completa P100, overol desechable con capucha y cubrebotas, guantes de nitrilo, goggles si es media cara |',
        '| Moho, crecimiento grande o fuerte, o un ocupante sensible | Cara completa P100 o un PAPR |',
        '| Limpieza de fuego y humo | Respirador de cara completa o media cara con filtros P100 más cartuchos para vapores orgánicos; overol desechable, guantes de nitrilo, goggles si es media cara; casco y guantes anticorte cerca de madera quemada y escombros |',
        '| Tratamientos de olor (nebulización térmica, hidroxilo, ozono) | El respirador y los cartuchos que pide la SDS del producto, casi siempre para vapores orgánicos. Ozono: nadie en el espacio mientras funciona; un letrero en cada entrada; ventilar el espacio antes de volver a entrar |',
        '| Trabajo con plomo o asbesto | Siga la sección de plomo y asbesto. Solo trabajadores certificados hacen este trabajo |',
        'En todo trabajo: revise el clima y el índice de calor, y use chaleco de alta visibilidad cerca del tráfico o de equipo.'])) },
    { id: 'resp', refresh: 12, title: T('4. Respiratory protection program (yearly refresher)', '4. Programa de protección respiratoria (repaso anual)'),
      body: T(lines(['GrayCo requires respirators on restoration work, so this written program meets OSHA 29 CFR 1910.134.',
        '- **Medical clearance first:** every worker who wears a respirator completes the OSHA medical questionnaire, reviewed by a licensed health care provider, **before fit testing**. Repeat it if you have trouble breathing, gain or lose a lot of weight, or the provider asks. Your answers go to the provider, not to your supervisor.',
        '- **Fit testing:** before first use, then **every 12 months**, and whenever the make, model or size changes. Only the make, model and size you passed on may be issued to you.',
        '- **Seal check:** a positive and negative pressure check every time the respirator goes on.',
        '- **Facial hair:** no beard or stubble where the mask seals. Workers who keep a beard use a loose-fitting PAPR.',
        '- **Filters and cartridges:** P100 (magenta) for mold, sewage, lead and asbestos dust. Organic vapor (black) added for solvents, soot odor and fogging products. Particulate filters are replaced when breathing gets hard or they are damaged or wet. Gas and vapor cartridges are replaced at the end of each shift, or sooner if you smell or taste the chemical.',
        '- **No air-purifying respirators** in low-oxygen spaces (under 19.5 %) or air that is immediately dangerous. Those jobs are stopped and referred out.',
        '- **Care:** clean and disinfect after each use, store in a sealed bag away from contamination, inspect before each use. Damaged respirators are taken out of service.',
        '- **Voluntary N95 use** is allowed: you receive and sign for OSHA Appendix D (🦺 Safety → My papers).',
        '- The Safety Coordinator checks the program every year and after any respirator problem.']),
        lines(['GrayCo exige respiradores en el trabajo de restauración, por eso este programa escrito cumple con OSHA 29 CFR 1910.134.',
        '- **Primero la autorización médica:** todo trabajador que usa respirador llena el cuestionario médico de OSHA, que revisa un profesional de salud con licencia, **antes de la prueba de ajuste**. Se repite si tiene problemas para respirar, sube o baja mucho de peso, o el profesional lo pide. Sus respuestas van al profesional de salud, no a su supervisor.',
        '- **Prueba de ajuste:** antes del primer uso, luego **cada 12 meses**, y cada vez que cambie la marca, el modelo o la talla. Solo se le puede dar la marca, el modelo y la talla con que pasó la prueba.',
        '- **Revisión del sello:** una prueba de presión positiva y negativa cada vez que se pone el respirador.',
        '- **Vello facial:** nada de barba ni barba de un día donde sella la máscara. Quien quiera tener barba usa un PAPR holgado.',
        '- **Filtros y cartuchos:** P100 (magenta) para polvo de moho, aguas negras, plomo y asbesto. Se agrega vapor orgánico (negro) para solventes, olor a hollín y productos de nebulización. Los filtros de partículas se cambian cuando cuesta respirar o están dañados o mojados. Los cartuchos de gases y vapores se cambian al final de cada turno, o antes si huele o siente el sabor del químico.',
        '- **No se usan respiradores purificadores de aire** en espacios con poco oxígeno (menos de 19.5 %) ni en aire inmediatamente peligroso. Esos trabajos se detienen y se refieren a otros.',
        '- **Cuidado:** limpiar y desinfectar después de cada uso, guardar en una bolsa sellada lejos de la contaminación, revisar antes de cada uso. Un respirador dañado se saca de servicio.',
        '- **El uso voluntario de N95** está permitido: usted recibe y firma el Apéndice D de OSHA (🦺 Seguridad → Mis documentos).',
        '- El Coordinador de Seguridad revisa el programa cada año y después de cualquier problema con un respirador.'])) },
    { id: 'hazcom', title: T('5. Hazard communication (chemicals and SDS)', '5. Comunicación de peligros (químicos y SDS)'),
      body: T(lines(['- A current **SDS for every product we use is kept in the CRM** (🧪 Materials & SDS — open it on your phone or the truck\'s tablet).',
        '- **Every container is labeled**, including spray bottles filled from a jug (🦺 Safety → Container label).',
        '- Use only the dilution on the label. **Never mix chemicals, and never mix bleach with ammonia or acids.**',
        '- New products are added to the chemical list and the crew is trained before first use.']),
        lines(['- **En el CRM se guarda una SDS vigente de cada producto que usamos** (🧪 Materiales y SDS — ábrala en su teléfono o en la tableta del camión).',
        '- **Todo recipiente lleva etiqueta**, también las botellas atomizadoras llenadas de un galón (🦺 Seguridad → Etiqueta para recipiente).',
        '- Use solo la dilución de la etiqueta. **Nunca mezcle químicos, y nunca mezcle cloro con amoníaco o con ácidos.**',
        '- Los productos nuevos se agregan a la lista de químicos y se capacita a la cuadrilla antes del primer uso.'])) },
    { id: 'bbp', refresh: 12, title: T('6. Bloodborne pathogens and Category 3 (yearly refresher)', '6. Patógenos de la sangre y Categoría 3 (repaso anual)'),
      body: T(lines(['- GrayCo keeps a **written exposure control plan** for workers on sewage, trauma and biohazard jobs (🦺 Safety → papers).',
        '- The **hepatitis B vaccine is offered at no cost within 10 working days of assignment** to those jobs. Declinations are signed and kept (confidential medical record).',
        '- **Any exposure** (needlestick, cut, splash to eyes or mouth) is washed right away and reported to the job lead **the same day**. GrayCo pays for the medical evaluation.',
        '- **No eating, drinking or smoking in the work zone.** Wash hands and face before breaks.',
        '- Contaminated PPE and waste are bagged on site. Sharps go in a sharps container.']),
        lines(['- GrayCo tiene un **plan escrito de control de exposición** para los trabajadores en trabajos de aguas negras, trauma y riesgo biológico (🦺 Seguridad → documentos).',
        '- **La vacuna contra la hepatitis B se ofrece sin costo dentro de los 10 días hábiles después de ser asignado** a esos trabajos. Quien la rechaza firma el rechazo y se guarda (registro médico confidencial).',
        '- **Cualquier exposición** (pinchazo con aguja, cortada, salpicadura en los ojos o la boca) se lava de inmediato y se reporta al líder del trabajo **el mismo día**. GrayCo paga la evaluación médica.',
        '- **No comer, beber ni fumar en la zona de trabajo.** Lávese las manos y la cara antes de los descansos.',
        '- El EPP y los desechos contaminados se embolsan en la obra. Los objetos punzantes van en un contenedor para punzantes.'])) },
    { id: 'lam', title: T('7. Lead, asbestos and mold', '7. Plomo, asbesto y moho'),
      body: T(lines(['**Lead.** GrayCo is a certified lead abatement contractor. On any building built **before 1978**, painted surfaces are treated as lead unless tested negative.',
        '- Only EPA RRP-certified renovators (or state-certified abatement workers for abatement) lead the work. The firm certificate is in the job file.',
        '- The Renovate Right pamphlet goes to the customer at least 7 days before lead work starts. The HVAC system is shut off and sealed for the whole job.',
        '- Posted signs say no eating, drinking or smoking, in English and Spanish. Containment, HEPA vacuums and wet methods only — no dry sweeping, open-flame burning or high-speed sanding without HEPA shrouds.',
        '- The full EPA and state form set goes in the job file (the ☣️ Lead & asbestos card on the job).',
        '**Asbestos.** Suspect materials (popcorn ceilings, joint compound, old floor tile and mastic, pipe wrap, some siding and roofing) are **tested by an accredited inspector before they are disturbed**. Positive results: GrayCo stops work in that area; removal is done by a licensed abatement contractor, with the 10-working-day notice and waste shipment records.',
        '**Mold.** Follow IICRC S520: containment, negative air, HEPA filtration, physical removal, and clearance before rebuild. **Spraying alone is not remediation.**',
        '**Change orders.** Any lead, mold or asbestos found on a job is resolved by change order before that work goes ahead.',
        '**Your health.** Lead affects the brain, kidneys and blood and passes to unborn children; asbestos causes lung disease and cancer years later; mold causes allergies, asthma attacks and infections in vulnerable people.']),
        lines(['**Plomo.** GrayCo es un contratista certificado para eliminar plomo. En todo edificio construido **antes de 1978**, las superficies pintadas se tratan como plomo a menos que la prueba salga negativa.',
        '- Solo renovadores certificados por la EPA (RRP), o trabajadores certificados por el estado para la eliminación, dirigen el trabajo. El certificado de la empresa está en el expediente del trabajo.',
        '- El folleto Renovate Right se entrega al cliente al menos 7 días antes de empezar el trabajo con plomo. El sistema de aire (HVAC) se apaga y se sella durante todo el trabajo.',
        '- Los letreros dicen no comer, beber ni fumar, en inglés y en español. Solo contención, aspiradoras HEPA y métodos húmedos — nada de barrer en seco, quemar con llama abierta ni lijar a alta velocidad sin cubierta HEPA.',
        '- El juego completo de formularios de la EPA y del estado va en el expediente del trabajo (la tarjeta ☣️ Plomo y asbesto del trabajo).',
        '**Asbesto.** Los materiales sospechosos (techos de "palomitas", compuesto para juntas, losetas viejas y su pegamento, aislante de tubería, algunos revestimientos y techos) **los prueba un inspector acreditado antes de tocarlos**. Si sale positivo: GrayCo detiene el trabajo en esa área; un contratista con licencia los quita, con el aviso de 10 días hábiles y los registros de envío de desechos.',
        '**Moho.** Siga la IICRC S520: contención, aire negativo, filtración HEPA, remoción física y una prueba de despeje antes de reconstruir. **Solo rociar no es remediación.**',
        '**Órdenes de cambio.** Todo plomo, moho o asbesto encontrado en un trabajo se resuelve con una orden de cambio antes de seguir con ese trabajo.',
        '**Su salud.** El plomo daña el cerebro, los riñones y la sangre y pasa a los bebés antes de nacer; el asbesto causa enfermedades del pulmón y cáncer años después; el moho causa alergias, ataques de asma e infecciones en personas vulnerables.'])) },
    { id: 'site', title: T('8. Site safety rules', '8. Reglas de seguridad en la obra'),
      body: T(lines(['**Electrical and equipment**',
        '- Wet areas are treated as live until power is shut off at the panel. Nobody wades into standing water near outlets or equipment.',
        '- All cords and equipment plug into GFCI protection. Cords are checked daily; damaged cords are tagged out and thrown away. Do not overload one circuit — the job lead plans power for air movers and dehumidifiers.',
        '- Generators, pumps and pressure washers run **outdoors only, at least 20 feet from doors, windows and vents.**',
        '- Lockout/tagout before servicing any equipment that could start up or release energy. Stay at least 10 feet from overhead power lines with ladders, poles and equipment.',
        '**Falls and ladders**',
        '- Fall protection (guardrails, covers or personal fall arrest) at **6 feet and above**.',
        '- Extension ladders: 4-to-1 angle, 3 feet past the landing, tied off or held. Stepladders fully open, never on the top step. Fiberglass ladders only near electricity.',
        '- Keep walkways clear; run hoses and cords along walls or overhead; post wet-floor signs. Roof work and storm tarping follow the fall-protection plan for that roof.',
        '**Lifting and handling** — two-person lift for saturated carpet and pad, wet drywall, furniture and equipment over 50 pounds. Cut wet carpet into strips small enough to carry. Use dollies and hand trucks.',
        '**Heat and cold** — water, rest and shade, with more breaks as the heat index climbs. New workers build up their time in the heat over the first week. Heat stroke (confusion, hot skin, collapse): call 911 and cool the person right away. Cold: layers, dry clothes and warm breaks.']),
        lines(['**Electricidad y equipo**',
        '- Las áreas mojadas se tratan como si tuvieran corriente hasta apagar la electricidad en el panel. Nadie camina en agua estancada cerca de enchufes o equipo.',
        '- Todos los cables y el equipo se conectan con protección GFCI. Los cables se revisan cada día; un cable dañado se marca fuera de servicio y se tira. No sobrecargue un solo circuito — el líder del trabajo planea la electricidad para ventiladores y deshumidificadores.',
        '- Generadores, bombas y lavadoras a presión funcionan **solo afuera, a por lo menos 20 pies de puertas, ventanas y ventilas.**',
        '- Bloqueo y etiquetado antes de dar servicio a un equipo que pueda arrancar o soltar energía. Manténgase a por lo menos 10 pies de las líneas eléctricas aéreas con escaleras, postes y equipo.',
        '**Caídas y escaleras**',
        '- Protección contra caídas (barandales, cubiertas o arnés) a **6 pies o más**.',
        '- Escaleras de extensión: ángulo de 4 a 1, 3 pies arriba del descanso, amarradas o sostenidas. Escaleras de tijera bien abiertas, nunca en el último escalón. Cerca de electricidad, solo escaleras de fibra de vidrio.',
        '- Mantenga libres los pasillos; pase mangueras y cables junto a las paredes o por arriba; ponga letreros de piso mojado. El trabajo en techos y las lonas por tormenta siguen el plan de protección contra caídas de ese techo.',
        '**Levantar y cargar** — entre dos personas para alfombra y bajo-alfombra empapados, tablaroca mojada, muebles y equipo de más de 50 libras. Corte la alfombra mojada en tiras que se puedan cargar. Use carretillas y diablitos.',
        '**Calor y frío** — agua, descanso y sombra, con más descansos cuando sube el índice de calor. Los trabajadores nuevos se acostumbran al calor poco a poco durante la primera semana. Golpe de calor (confusión, piel caliente, desmayo): llame al 911 y enfríe a la persona de inmediato. Frío: varias capas de ropa, ropa seca y descansos en un lugar tibio.'])) },
    { id: 'emerg', title: T('9. Emergencies', '9. Emergencias'),
      body: T(lines(['- At the start of each job the crew knows **the site address, two ways out, the meeting point and the nearest hospital** — the job\'s 🚑 Site emergency card.',
        '- Every truck carries a stocked first aid kit, an eyewash bottle and an ABC fire extinguisher.',
        '- Fire: get everyone out, call 911, and only fight a small fire with a clear exit behind you.',
        '- Threatening people on site: leave, call 911 if needed, and report it to the office.']),
        lines(['- Al empezar cada trabajo la cuadrilla sabe **la dirección de la obra, dos salidas, el punto de reunión y el hospital más cercano** — la 🚑 Tarjeta de emergencia de la obra.',
        '- Cada camión lleva un botiquín de primeros auxilios completo, una botella para lavar los ojos y un extintor ABC.',
        '- Fuego: saque a todos, llame al 911 y solo apague un fuego pequeño si tiene una salida libre detrás de usted.',
        '- Personas que amenazan en la obra: váyase, llame al 911 si hace falta y repórtelo a la oficina.'])) },
    { id: 'incident', title: T('10. Reporting injuries and near misses', '10. Reportar lesiones y casi-accidentes'),
      body: T(lines(['- **Every injury, exposure and near miss** is reported to the job lead **the same day**, and to the Safety Coordinator before the end of the shift (🦺 Safety → Report an incident, or 🚑 in the field app).',
        '- **Call the Safety Coordinator right away** for any death, hospital admission, amputation or loss of an eye. GrayCo must report a work-related death to OSHA (TOSHA in Tennessee) **within 8 hours**, and an in-patient hospital admission, amputation or loss of an eye **within 24 hours**.',
        '- The Safety Coordinator keeps the OSHA 301 Incident Report for each recordable case (within 7 days), the OSHA 300 Log and the 300A Summary (signed by an owner, posted at the office February 1 to April 30). These records are kept for 5 years.',
        '- Investigation: within 24 hours the job lead and the Safety Coordinator look at the scene, talk to the people involved, find the root cause and write the fix. Near misses are investigated the same way. **The goal is to fix the cause, not blame the person.**',
        '- **No worker will be punished for reporting an injury or a hazard in good faith.**']),
        lines(['- **Toda lesión, exposición y casi-accidente** se reporta al líder del trabajo **el mismo día**, y al Coordinador de Seguridad antes de terminar el turno (🦺 Seguridad → Reportar un incidente, o 🚑 en la aplicación de campo).',
        '- **Llame de inmediato al Coordinador de Seguridad** si hay una muerte, una hospitalización, una amputación o la pérdida de un ojo. GrayCo debe reportar a OSHA (TOSHA en Tennessee) una muerte relacionada con el trabajo **dentro de 8 horas**, y una hospitalización, amputación o pérdida de un ojo **dentro de 24 horas**.',
        '- El Coordinador de Seguridad lleva el Reporte de Incidente OSHA 301 de cada caso registrable (dentro de 7 días), el Registro OSHA 300 y el Resumen 300A (firmado por un dueño y publicado en la oficina del 1 de febrero al 30 de abril). Estos registros se guardan 5 años.',
        '- Investigación: dentro de 24 horas el líder del trabajo y el Coordinador de Seguridad revisan el lugar, hablan con las personas involucradas, encuentran la causa principal y escriben la solución. Los casi-accidentes se investigan igual. **La meta es arreglar la causa, no culpar a la persona.**',
        '- **Ningún trabajador será castigado por reportar de buena fe una lesión o un peligro.**'])) },
    { id: 'records', title: T('11. Training and records', '11. Capacitación y registros'),
      body: T(lines(['Before your first restoration job: this program and the job hazard assessment; PPE use, care and limits; respirator medical clearance, fit test and training; hazard communication and the SDS library; bloodborne pathogens and Category 3 work; health effects of lead, asbestos and mold; electrical, ladder and fall safety; heat illness, lifting and emergency procedures.',
        'Ongoing: a short safety talk at the start of each job, **yearly refreshers on respirators and bloodborne pathogens**, and retraining after any incident or new hazard. IICRC courses (WRT, AMRT, FSRT, OCT, HST) are encouraged for technicians — see the 📘 HST Study Guide course.',
        'Records: training sign-in sheets, fit tests, medical clearances, certifications and hepatitis B records are kept in the CRM. **Medical records are kept confidential and separate from the personnel file** (only the worker, the admins and the Office Manager see them).']),
        lines(['Antes de su primer trabajo de restauración: este programa y la evaluación de peligros; uso, cuidado y límites del EPP; autorización médica, prueba de ajuste y capacitación del respirador; comunicación de peligros y la biblioteca de SDS; patógenos de la sangre y trabajo en Categoría 3; efectos del plomo, el asbesto y el moho en la salud; seguridad eléctrica, con escaleras y contra caídas; enfermedades por calor, cómo levantar cosas y qué hacer en emergencias.',
        'Siempre: una charla corta de seguridad al empezar cada trabajo, **repasos anuales de respiradores y de patógenos de la sangre**, y nueva capacitación después de cualquier incidente o peligro nuevo. Se recomiendan los cursos IICRC (WRT, AMRT, FSRT, OCT, HST) para los técnicos — vea el curso 📘 Guía de estudio HST.',
        'Registros: las hojas de asistencia de capacitación, pruebas de ajuste, autorizaciones médicas, certificaciones y registros de hepatitis B se guardan en el CRM. **Los registros médicos son confidenciales y se guardan aparte del expediente de personal** (solo los ven el trabajador, los administradores y la Gerente de Oficina).'])) },
    { id: 'quiz', title: T('Test: pass 80 % to finish', 'Examen: apruebe con 80 % para terminar'), body: T('Take it after you have read every part.', 'Tómelo después de leer todas las partes.'), quiz: [
      q('Who may stop work they believe is unsafe?', '¿Quién puede detener un trabajo que cree que no es seguro?', ['Only the owners', 'Only the Safety Coordinator', 'Any worker, without penalty', 'Only the job lead'], ['Solo los dueños', 'Solo el Coordinador de Seguridad', 'Cualquier trabajador, sin castigo', 'Solo el líder del trabajo'], 2, 'Any worker may stop work they believe is unsafe without penalty and must tell the job lead right away.', 'Cualquier trabajador puede detener un trabajo que cree que no es seguro, sin castigo, y debe avisar de inmediato al líder del trabajo.'),
      q('When does the job lead do the job hazard assessment?', '¿Cuándo hace el líder del trabajo la evaluación de peligros?', ['After the first day of work', 'Before any crew starts work, and again when conditions change', 'Only on Category 3 jobs', 'Once a year'], ['Después del primer día de trabajo', 'Antes de que empiece cualquier cuadrilla, y de nuevo cuando cambian las condiciones', 'Solo en trabajos de Categoría 3', 'Una vez al año'], 1, 'The job lead walks the loss before any crew starts work and redoes it if conditions change.', 'El líder del trabajo recorre el daño antes de que empiece la cuadrilla y la repite si cambian las condiciones.'),
      q('The building was built in 1972. How is the paint treated?', 'El edificio se construyó en 1972. ¿Cómo se trata la pintura?', ['As lead unless tested negative', 'As safe', 'As asbestos', 'It depends on the color'], ['Como plomo a menos que la prueba salga negativa', 'Como segura', 'Como asbesto', 'Depende del color'], 0, 'Built before 1978: treat paint as lead unless tested.', 'Construido antes de 1978: la pintura se trata como plomo a menos que se pruebe.'),
      q('What is worn on every job?', '¿Qué se usa en todo trabajo?', ['A full-face respirator', 'Safety-toe boots', 'Waterproof coveralls', 'A hard hat'], ['Un respirador de cara completa', 'Botas con punta de seguridad', 'Overol impermeable', 'Un casco'], 1, 'Safety-toe boots are worn on every job.', 'Las botas con punta de seguridad se usan en todo trabajo.'),
      q('Category 3 water: which respirator is preferred?', 'Agua de Categoría 3: ¿qué respirador es mejor?', ['None', 'A dust mask', 'A full-face respirator with P100 filters', 'An organic vapor cartridge alone'], ['Ninguno', 'Una mascarilla contra polvo', 'Un respirador de cara completa con filtros P100', 'Solo un cartucho de vapor orgánico'], 2, 'Goggles, or a full-face respirator with P100 filters (full-face preferred).', 'Goggles, o un respirador de cara completa con filtros P100 (mejor cara completa).'),
      q('How often is a respirator fit test done?', '¿Cada cuánto se hace la prueba de ajuste del respirador?', ['Only once', 'Before first use, then every 12 months, and when the make, model or size changes', 'Every 5 years', 'Only after an injury'], ['Solo una vez', 'Antes del primer uso, luego cada 12 meses, y cuando cambia la marca, el modelo o la talla', 'Cada 5 años', 'Solo después de una lesión'], 1, 'Fit testing: before first use, then every 12 months, and whenever the make, model or size changes.', 'Antes del primer uso, cada 12 meses, y cuando cambia la marca, el modelo o la talla.'),
      q('What comes before the fit test?', '¿Qué va antes de la prueba de ajuste?', ['The OSHA medical questionnaire reviewed by a licensed health care provider', 'Buying your own respirator', 'A week of work', 'Nothing'], ['El cuestionario médico de OSHA revisado por un profesional de salud con licencia', 'Comprar su propio respirador', 'Una semana de trabajo', 'Nada'], 0, 'Medical clearance comes before fit testing.', 'La autorización médica va antes de la prueba de ajuste.'),
      q('A worker keeps a beard. Which respirator can they use?', 'Un trabajador quiere tener barba. ¿Qué respirador puede usar?', ['Any tight-fitting mask', 'A loose-fitting PAPR', 'A half-face respirator', 'An N95'], ['Cualquier máscara ajustada', 'Un PAPR holgado', 'Un respirador de media cara', 'Una N95'], 1, 'No beard where the mask seals; workers who keep a beard use a loose-fitting PAPR.', 'Nada de barba donde sella la máscara; quien tiene barba usa un PAPR holgado.'),
      q('When are gas and vapor cartridges replaced?', '¿Cuándo se cambian los cartuchos de gases y vapores?', ['Once a month', 'At the end of each shift, or sooner if you smell or taste the chemical', 'Only when they look dirty', 'Never'], ['Una vez al mes', 'Al final de cada turno, o antes si huele o siente el sabor del químico', 'Solo cuando se ven sucios', 'Nunca'], 1, 'Gas and vapor cartridges are replaced at the end of each shift, or sooner.', 'Se cambian al final de cada turno, o antes.'),
      q('Which mix is never allowed?', '¿Qué mezcla nunca se permite?', ['Water and detergent', 'Bleach with ammonia or acids', 'Two water-based cleaners from the same maker at label dilution', 'None of these'], ['Agua y detergente', 'Cloro con amoníaco o con ácidos', 'Dos limpiadores a base de agua del mismo fabricante a la dilución de la etiqueta', 'Ninguna'], 1, 'Never mix chemicals, and never mix bleach with ammonia or acids.', 'Nunca mezcle químicos, y nunca mezcle cloro con amoníaco o con ácidos.'),
      q('Within how many working days of assignment to sewage, trauma or biohazard work is the hepatitis B vaccine offered?', '¿Dentro de cuántos días hábiles después de ser asignado a aguas negras, trauma o riesgo biológico se ofrece la vacuna contra la hepatitis B?', ['10', '30', '90', 'It is not offered'], ['10', '30', '90', 'No se ofrece'], 0, 'Offered at no cost within 10 working days of assignment.', 'Se ofrece sin costo dentro de 10 días hábiles después de la asignación.'),
      q('How far from doors, windows and vents must a generator run?', '¿A qué distancia de puertas, ventanas y ventilas debe funcionar un generador?', ['5 feet', '10 feet', 'At least 20 feet, outdoors', 'Inside is fine'], ['5 pies', '10 pies', 'Por lo menos 20 pies, afuera', 'Adentro está bien'], 2, 'Generators, pumps and pressure washers run outdoors only, at least 20 feet away.', 'Solo afuera, por lo menos a 20 pies.'),
      q('At what height is fall protection required?', '¿A qué altura se requiere protección contra caídas?', ['4 feet', '6 feet and above', '10 feet', '20 feet'], ['4 pies', '6 pies o más', '10 pies', '20 pies'], 1, 'Fall protection at 6 feet and above.', 'A 6 pies o más.'),
      q('A technician is admitted to the hospital after a fall. How long does GrayCo have to report it?', 'Un técnico es hospitalizado después de una caída. ¿Cuánto tiempo tiene GrayCo para reportarlo?', ['8 hours', '24 hours', '7 days', '30 days'], ['8 horas', '24 horas', '7 días', '30 días'], 1, 'An in-patient hospital admission, amputation or loss of an eye: within 24 hours (a death: 8 hours).', 'Hospitalización, amputación o pérdida de un ojo: 24 horas (una muerte: 8 horas).'),
      q('When is a near miss reported?', '¿Cuándo se reporta un casi-accidente?', ['Never — nobody was hurt', 'The same day', 'At the end of the job', 'Only if the customer saw it'], ['Nunca — nadie se lastimó', 'El mismo día', 'Al terminar el trabajo', 'Solo si el cliente lo vio'], 1, 'Every injury, exposure and near miss is reported to the job lead the same day.', 'Toda lesión, exposición y casi-accidente se reporta el mismo día.'),
      q('How long are the OSHA 300, 300A and 301 kept?', '¿Cuánto tiempo se guardan los formularios OSHA 300, 300A y 301?', ['1 year', '3 years', '5 years', 'Until the job closes'], ['1 año', '3 años', '5 años', 'Hasta cerrar el trabajo'], 2, 'These records are kept for 5 years.', 'Se guardan 5 años.')
    ] },
    { id: 'ack', ack: true, trainer: true, title: T('Employee acknowledgment (sign)', 'Acuse de recibo del empleado (firmar)'), body: ACK_TEXT }
  ]
};

/* the HST Study Guide — optional IICRC prep; the guide's sections; its 18 practice questions with their answers */
var HQ = [
  ['A technician is hospitalized overnight after falling through a fire-damaged floor. How long does the employer have to report it to OSHA?', 'Un técnico pasa la noche en el hospital después de caer por un piso dañado por fuego. ¿Cuánto tiempo tiene el empleador para reportarlo a OSHA?', '24 hours (in-patient hospitalization)', '24 horas (hospitalización)', ['8 hours', '7 days', '30 days'], ['8 horas', '7 días', '30 días']],
  ['Which form is posted at the workplace from February 1 to April 30?', '¿Qué formulario se publica en el lugar de trabajo del 1 de febrero al 30 de abril?', 'OSHA 300A Summary', 'Resumen OSHA 300A', ['OSHA 301 Incident Report', 'OSHA 300 Log', 'The SDS list'], ['Reporte de incidente OSHA 301', 'Registro OSHA 300', 'La lista de SDS']],
  ['How long must the OSHA 300, 300A and 301 be kept?', '¿Cuánto tiempo se deben guardar los OSHA 300, 300A y 301?', '5 years', '5 años', ['1 year', '3 years', '30 years'], ['1 año', '3 años', '30 años']],
  ['Name the five levels of the hierarchy of controls, from most to least effective.', 'Nombre los cinco niveles de la jerarquía de controles, del más al menos efectivo.', 'Elimination, substitution, engineering controls, administrative controls, PPE', 'Eliminación, sustitución, controles de ingeniería, controles administrativos, EPP', ['PPE, administrative controls, engineering controls, substitution, elimination', 'Substitution, elimination, PPE, engineering controls, administrative controls', 'Engineering controls, PPE, elimination, substitution, administrative controls'], ['EPP, controles administrativos, controles de ingeniería, sustitución, eliminación', 'Sustitución, eliminación, EPP, controles de ingeniería, controles administrativos', 'Controles de ingeniería, EPP, eliminación, sustitución, controles administrativos']],
  ['Setting up poly containment with a negative air machine is which type of control?', 'Poner contención de plástico con una máquina de aire negativo, ¿qué tipo de control es?', 'Engineering control', 'Control de ingeniería', ['Administrative control', 'PPE', 'Substitution'], ['Control administrativo', 'EPP', 'Sustitución']],
  ['What is the APF of a full-face air-purifying respirator?', '¿Cuál es el factor de protección asignado (APF) de un respirador purificador de aire de cara completa?', '50', '50', ['10', '25', '1,000'], ['10', '25', '1,000']],
  ['A worker needs protection from an oily mist. Which filter letters are acceptable?', 'Un trabajador necesita protección contra una neblina aceitosa. ¿Qué letras de filtro sirven?', 'R (one shift) or P', 'R (un turno) o P', ['N only', 'N or R', 'Any letter'], ['Solo N', 'N o R', 'Cualquier letra']],
  ['What color is an organic vapor cartridge?', '¿De qué color es un cartucho para vapores orgánicos?', 'Black', 'Negro', ['White', 'Yellow', 'Magenta'], ['Blanco', 'Amarillo', 'Magenta']],
  ['Can an air-purifying respirator be used in an atmosphere with 18% oxygen?', '¿Se puede usar un respirador purificador de aire en un ambiente con 18 % de oxígeno?', 'No. Below 19.5% oxygen is oxygen-deficient, and an APR supplies no oxygen.', 'No. Menos de 19.5 % de oxígeno es deficiente, y un purificador de aire no da oxígeno.', ['Yes, with a P100 filter', 'Yes, for up to one shift', 'Yes, if the worker is clean-shaven'], ['Sí, con un filtro P100', 'Sí, hasta por un turno', 'Sí, si el trabajador está bien rasurado']],
  ['How often is fit testing required?', '¿Cada cuánto se requiere la prueba de ajuste?', 'Before first use and at least once a year after', 'Antes del primer uso y por lo menos una vez al año después', ['Only once, at hire', 'Every 5 years', 'Only when the worker asks'], ['Solo una vez, al contratar', 'Cada 5 años', 'Solo cuando el trabajador lo pide']],
  ['On a GHS label, which signal word means the more severe hazard?', 'En una etiqueta GHS, ¿qué palabra de advertencia indica el peligro más grave?', 'Danger', 'Peligro (Danger)', ['Warning', 'Caution', 'Notice'], ['Advertencia (Warning)', 'Precaución (Caution)', 'Aviso (Notice)']],
  ['Which SDS section lists PPE and exposure limits?', '¿Qué sección de la SDS da el EPP y los límites de exposición?', 'Section 8', 'Sección 8', ['Section 1', 'Section 4', 'Section 7'], ['Sección 1', 'Sección 4', 'Sección 7']],
  ['Within how many working days must the hepatitis B vaccine be offered?', '¿Dentro de cuántos días hábiles se debe ofrecer la vacuna contra la hepatitis B?', '10 working days', '10 días hábiles', ['5 working days', '30 working days', '90 days'], ['5 días hábiles', '30 días hábiles', '90 días']],
  ['A toilet overflow with feces is which water category?', 'El desborde de un inodoro con heces, ¿qué categoría de agua es?', 'Category 3', 'Categoría 3', ['Category 1', 'Category 2', 'It has no category'], ['Categoría 1', 'Categoría 2', 'No tiene categoría']],
  ['An extension ladder rests against a wall 16 feet up. How far out should its base be?', 'Una escalera de extensión se apoya en una pared a 16 pies de altura. ¿A qué distancia debe estar su base?', '4 feet (16 ÷ 4)', '4 pies (16 ÷ 4)', ['2 feet', '8 feet', '16 feet'], ['2 pies', '8 pies', '16 pies']],
  ['At what height is fall protection required in construction?', '¿A qué altura se requiere protección contra caídas en construcción?', '6 feet', '6 pies', ['4 feet', '10 feet', '15 feet'], ['4 pies', '10 pies', '15 pies']],
  ['Which extinguisher class is for energized electrical fires?', '¿Qué clase de extintor es para fuegos eléctricos con corriente?', 'Class C', 'Clase C', ['Class A', 'Class B', 'Class K'], ['Clase A', 'Clase B', 'Clase K']],
  ['Why must no one be in a room while an ozone generator runs?', '¿Por qué no debe haber nadie en un cuarto mientras funciona un generador de ozono?', 'Ozone damages the lungs at the levels used for odor treatment.', 'El ozono daña los pulmones a los niveles que se usan para quitar olores.', ['It makes too much noise', 'It uses too much power', 'It only works in the dark'], ['Hace demasiado ruido', 'Usa demasiada electricidad', 'Solo funciona en la oscuridad']]
];
var HQ_POS = [1, 2, 0, 3, 1, 2, 0, 3, 1, 2, 0, 3, 1, 2, 0, 3, 1, 2];   /* where the right answer sits (fixed, so the test is the same for everyone) */
function hstQuiz(){ return HQ.map(function(x, i){ var ce = x[4].slice(), cs = x[5].slice(), p = HQ_POS[i]; ce.splice(p, 0, x[2]); cs.splice(p, 0, x[3]); return q(x[0], x[1], ce, cs, p, 'Answer from the study guide: ' + x[2], 'Respuesta de la guía de estudio: ' + x[3]); }); }
var HST = {
  id: 'hst-guide', cat: 'IICRC', cos: ['mitigation', 'environmental'], required: [], encouraged: ['insurance', 'super', 'enviro'], files: ['hst'], passPct: 80,
  title: T('📘 HST Study Guide — IICRC Health and Safety Technician prep (optional)', '📘 Guía de estudio HST — preparación IICRC para Técnico de Salud y Seguridad (opcional)'),
  intro: T('GrayCo study notes for the IICRC Health and Safety Technician exam. **Optional — encouraged for technicians.** Use with the course manual; numbers are OSHA rules as of December 10, 2026. The practice test is the guide\'s own 18 questions.',
    'Notas de estudio de GrayCo para el examen IICRC de Técnico de Salud y Seguridad. **Opcional — recomendado para técnicos.** Úsela con el manual del curso; los números son reglas de OSHA al 10 de diciembre de 2026. El examen de práctica son las 18 preguntas de la guía.'),
  parts: [
    { id: 'rec', title: T('1. Recordkeeping and reporting (29 CFR 1904)', '1. Registros y reportes (29 CFR 1904)'), body: T(lines([
      'Firms with 10 or fewer employees all year are generally exempt from keeping the logs, but every firm must still report severe events.',
      '- **OSHA 301** (Incident Report): one per recordable injury or illness, within 7 calendar days of learning of it — what happened, the body part, treatment.',
      '- **OSHA 300** (Log): every recordable case for the year, one line each.',
      '- **OSHA 300A** (Summary): the yearly totals, certified by a company officer and posted where workers see it **February 1 to April 30**.',
      '- Keep all three for **5 years** after the year they cover.',
      'Recordable = a work-related case that leads to death, days away from work, restricted duty or a job transfer, medical treatment beyond first aid, loss of consciousness, a significant diagnosed injury or illness (for example a fracture, cancer or a punctured eardrum), or a needlestick or cut from a sharp contaminated with blood or OPIM. First aid alone (bandages, cold packs, non-prescription meds at normal strength, cleaning a wound) is not recordable.',
      'Report to OSHA directly: a work-related death **within 8 hours**; an in-patient hospitalization, amputation or loss of an eye **within 24 hours**.',
      'Incident investigation: the goal is the root cause, not the person to blame. Investigate near misses too. Interview soon, photograph the scene and fix what you find.']), lines([
      'Las empresas con 10 empleados o menos durante todo el año en general no tienen que llevar los registros, pero toda empresa debe reportar los eventos graves.',
      '- **OSHA 301** (Reporte de incidente): uno por cada lesión o enfermedad registrable, dentro de 7 días calendario de saberlo — qué pasó, la parte del cuerpo, el tratamiento.',
      '- **OSHA 300** (Registro): todos los casos registrables del año, una línea cada uno.',
      '- **OSHA 300A** (Resumen): los totales del año, certificado por un directivo de la empresa y publicado donde lo vean los trabajadores **del 1 de febrero al 30 de abril**.',
      '- Los tres se guardan **5 años** después del año que cubren.',
      'Registrable = un caso relacionado con el trabajo que causa muerte, días sin trabajar, trabajo restringido o cambio de puesto, tratamiento médico más allá de primeros auxilios, pérdida del conocimiento, una lesión o enfermedad importante diagnosticada (por ejemplo una fractura, cáncer o un tímpano perforado), o un pinchazo o cortada con un objeto contaminado con sangre u OPIM. Solo primeros auxilios (curitas, compresas frías, medicinas sin receta a dosis normal, limpiar una herida) no es registrable.',
      'Reportar directamente a OSHA: una muerte relacionada con el trabajo **dentro de 8 horas**; una hospitalización, amputación o pérdida de un ojo **dentro de 24 horas**.',
      'Investigación de incidentes: la meta es la causa principal, no a quién culpar. Investigue también los casi-accidentes. Entreviste pronto, tome fotos del lugar y arregle lo que encuentre.'])) },
    { id: 'rights', title: T('2. Rights and duties', '2. Derechos y deberes'), body: T(lines([
      'Under the OSH Act of 1970, the employer owns site safety. The worker\'s job is to follow the rules and speak up.',
      '- **Employer must:** keep the workplace free of recognized serious hazards (the General Duty Clause, Section 5(a)(1)); follow every OSHA standard that applies; provide required PPE at no cost (a few exceptions, such as ordinary safety-toe boots); train in a language and vocabulary workers understand; keep injury records and report severe events; post the OSHA "Job Safety and Health" poster; never retaliate against a worker for raising a safety concern.',
      '- **Worker has the right to:** a safe workplace and the training to stay safe; file a complaint with OSHA and ask for an inspection; see their own exposure and medical records, plus the injury log; report an injury without retaliation. A Section 11(c) retaliation complaint must be filed within 30 days.',
      '- **Worker is expected to:** follow the safety rules, wear the PPE issued, report hazards and injuries right away, and stop work when conditions change.',
      'State plans must be at least as strict as federal OSHA. Tennessee (TOSHA) is a state plan; Mississippi and Arkansas fall under federal OSHA. When rules conflict, follow the stricter one.']), lines([
      'Según la Ley OSH de 1970, el empleador es responsable de la seguridad en el trabajo. El trabajo del trabajador es seguir las reglas y hablar.',
      '- **El empleador debe:** mantener el lugar de trabajo libre de peligros graves conocidos (la Cláusula de Deber General, Sección 5(a)(1)); cumplir toda norma de OSHA que aplique; dar sin costo el EPP requerido (con pocas excepciones, como botas comunes con punta de seguridad); capacitar en un idioma y vocabulario que los trabajadores entiendan; llevar los registros de lesiones y reportar los eventos graves; poner el póster de OSHA "Seguridad y Salud en el Trabajo"; nunca tomar represalias contra un trabajador por hablar de seguridad.',
      '- **El trabajador tiene derecho a:** un lugar de trabajo seguro y la capacitación para trabajar seguro; poner una queja con OSHA y pedir una inspección; ver sus propios registros de exposición y médicos, y el registro de lesiones; reportar una lesión sin represalias. Una queja por represalias bajo la Sección 11(c) se debe poner dentro de 30 días.',
      '- **Se espera que el trabajador:** siga las reglas, use el EPP que se le da, reporte peligros y lesiones de inmediato y detenga el trabajo cuando cambian las condiciones.',
      'Los planes estatales deben ser por lo menos tan estrictos como OSHA federal. Tennessee (TOSHA) tiene plan estatal; Mississippi y Arkansas están bajo OSHA federal. Si las reglas chocan, siga la más estricta.'])) },
    { id: 'jha', title: T('3. Hazards, risk and job hazard analysis', '3. Peligros, riesgo y análisis de peligros del trabajo'), body: T(lines([
      'A **hazard** is anything that can cause harm. **Risk** is how likely that harm is, combined with how bad it would be.',
      'Six hazard groups: biological (mold, bacteria, viruses, sewage, animal waste, insects); chemical (cleaners, antimicrobials, solvents, fumes, dusts); physical (noise, heat, cold, radiation, pressure, vibration); ergonomic (lifting, awkward postures, repetitive motion); safety (slips, trips, falls, moving equipment, unguarded machines, electricity); psychosocial (stress, fatigue, workplace violence).',
      'Risk rating — likelihood (low, medium, high) against severity (minor, moderate, serious): immediately dangerous = stop the work now; high = fix before the work continues; medium = work may go on with a control plan in place soon; low = proceed and keep watching.',
      'JHA / JSA: 1 pick the task (history of injuries or near misses, or new); 2 break it into steps by watching it; 3 list the hazards in each step and rate each one; 4 choose controls with the hierarchy of controls; 5 write it up, train the crew, and review it whenever the task or the site changes.',
      'On a restoration loss, the first walk-through is a hazard assessment: structural damage, live electrical, gas, water category, possible lead or asbestos (by building age), mold, sharps, and whether the air is safe to breathe.']), lines([
      'Un **peligro** es cualquier cosa que puede causar daño. El **riesgo** es qué tan probable es ese daño, junto con qué tan grave sería.',
      'Seis grupos de peligros: biológicos (moho, bacterias, virus, aguas negras, desechos de animales, insectos); químicos (limpiadores, antimicrobianos, solventes, humos, polvos); físicos (ruido, calor, frío, radiación, presión, vibración); ergonómicos (levantar, malas posturas, movimientos repetidos); de seguridad (resbalones, tropiezos, caídas, equipo en movimiento, máquinas sin guarda, electricidad); psicosociales (estrés, cansancio, violencia en el trabajo).',
      'Clasificación del riesgo — probabilidad (baja, media, alta) contra gravedad (menor, moderada, grave): inmediatamente peligroso = pare el trabajo ya; alto = arréglelo antes de seguir; medio = se puede seguir con un plan de control pronto; bajo = siga y mantenga vigilancia.',
      'JHA / JSA: 1 escoja la tarea (con historial de lesiones o casi-accidentes, o nueva); 2 divídala en pasos observándola; 3 anote los peligros de cada paso y califíquelos; 4 escoja controles con la jerarquía de controles; 5 escríbalo, capacite a la cuadrilla y revíselo cuando cambie la tarea o el lugar.',
      'En un daño de restauración, el primer recorrido es una evaluación de peligros: daño estructural, electricidad con corriente, gas, categoría del agua, posible plomo o asbesto (según la edad del edificio), moho, objetos punzantes y si el aire es seguro para respirar.'])) },
    { id: 'hoc', title: T('4. Hierarchy of controls', '4. Jerarquía de controles'), body: T(lines([
      'Work from the top down. **PPE is the last line of defense, not the first choice.**',
      '1. Elimination: get rid of the hazard (remove saturated drywall before it molds; shut off power to a flooded area).',
      '2. Substitution: something less hazardous (a low-VOC or water-based product instead of a solvent-based one; a safety knife instead of an open razor blade).',
      '3. Engineering controls: isolate people from the hazard (containment with poly and negative air, HEPA air scrubbers, local exhaust, guards, GFCIs). Good engineering controls work without workers having to do anything.',
      '4. Administrative controls: change how people work (written procedures, training, signs, limited entry, job rotation and rest breaks for heat, odor treatments when the building is empty).',
      '5. PPE: respirators, gloves, suits, eye protection — when the first four still leave exposure.',
      'Most restoration jobs use several layers at once: containment plus negative air, a posted entry rule and a half-face respirator.']), lines([
      'Trabaje de arriba hacia abajo. **El EPP es la última línea de defensa, no la primera opción.**',
      '1. Eliminación: quitar el peligro (quitar la tablaroca empapada antes de que le salga moho; apagar la electricidad de un área inundada).',
      '2. Sustitución: algo menos peligroso (un producto bajo en VOC o a base de agua en lugar de uno a base de solvente; una navaja de seguridad en lugar de una hoja de rasurar abierta).',
      '3. Controles de ingeniería: separar a las personas del peligro (contención con plástico y aire negativo, depuradores de aire HEPA, extracción local, guardas, GFCI). Los buenos controles de ingeniería funcionan sin que el trabajador tenga que hacer nada.',
      '4. Controles administrativos: cambiar cómo se trabaja (procedimientos escritos, capacitación, letreros, entrada limitada, rotación y descansos por el calor, tratamientos de olor con el edificio vacío).',
      '5. EPP: respiradores, guantes, trajes, protección de ojos — cuando los primeros cuatro todavía dejan exposición.',
      'La mayoría de los trabajos de restauración usan varias capas a la vez: contención con aire negativo, una regla de entrada en un letrero y un respirador de media cara.'])) },
    { id: 'ppe', title: T('5. PPE and respirators', '5. EPP y respiradores'), body: T(lines([
      'The employer must assess the hazards, pick the PPE, pay for it, fit it and train workers on it; the assessment is documented in a written certification (29 CFR 1910.132).',
      '- Eyes and face: safety glasses with side shields (flying particles; the minimum on most jobs); goggles (splashes, mists, fine dust and spores — they seal); a face shield over glasses or goggles, never alone; a full-face respirator covers eyes and lungs. Look for ANSI Z87.1 (Z87+ = impact rated).',
      '- Respirators: air-purifying (APR) clean room air and never supply oxygen — never below 19.5 % oxygen or in IDLH air; atmosphere-supplying (SAR, SCBA) bring clean air from a source.',
      '| Respirator | APF |', '| --- | --- |', '| Filtering facepiece (N95) or half-face | 10 |', '| Loose-fitting PAPR (hood or helmet) | 25 |', '| Full-face air-purifying | 50 |', '| Full-face PAPR or pressure-demand supplied air | 1,000 |', '| Pressure-demand SCBA | 10,000 |',
      'Maximum use concentration = APF × the exposure limit.',
      '- Filters (NIOSH): N = not resistant to oil; R = resistant to oil, one shift (8 hours); P = oil-proof; 95, 99 or 100 (99.97 %) efficiency. P100 is magenta — the usual choice for mold, sewage and lead dust.',
      '- Cartridges: black = organic vapors; white = acid gases (chlorine); yellow = organic vapors and acid gases; green = ammonia and methylamine; olive = multi-gas or vapor; magenta = P100 (can be stacked on a gas or vapor cartridge).',
      '- Written respiratory protection program (1910.134): medical evaluation before fit testing; fit test before first use and every year (also after weight change, dental work or a model change); user seal check every time; training, cleaning, storage and a cartridge change schedule; a clean-shaven seal area. Voluntary N95 use still requires giving the worker Appendix D.']), lines([
      'El empleador debe evaluar los peligros, escoger el EPP, pagarlo, ajustarlo y capacitar a los trabajadores; la evaluación se documenta en una certificación escrita (29 CFR 1910.132).',
      '- Ojos y cara: lentes de seguridad con protección lateral (partículas que vuelan; lo mínimo en la mayoría de los trabajos); goggles (salpicaduras, neblinas, polvo fino y esporas — sellan); careta sobre lentes o goggles, nunca sola; un respirador de cara completa cubre ojos y pulmones. Busque ANSI Z87.1 (Z87+ = resistente a impactos).',
      '- Respiradores: los purificadores de aire (APR) limpian el aire del cuarto y nunca dan oxígeno — nunca con menos de 19.5 % de oxígeno ni en aire IDLH; los de suministro de aire (SAR, SCBA) traen aire limpio de una fuente.',
      '| Respirador | APF |', '| --- | --- |', '| Mascarilla filtrante (N95) o media cara | 10 |', '| PAPR holgado (capucha o casco) | 25 |', '| Purificador de aire de cara completa | 50 |', '| PAPR de cara completa o aire suministrado de demanda a presión | 1,000 |', '| SCBA de demanda a presión | 10,000 |',
      'Concentración máxima de uso = APF × el límite de exposición.',
      '- Filtros (NIOSH): N = no resiste el aceite; R = resiste el aceite, un turno (8 horas); P = a prueba de aceite; eficiencia de 95, 99 o 100 (99.97 %). El P100 es magenta — lo usual para moho, aguas negras y polvo de plomo.',
      '- Cartuchos: negro = vapores orgánicos; blanco = gases ácidos (cloro); amarillo = vapores orgánicos y gases ácidos; verde = amoníaco y metilamina; olivo = varios gases o vapores; magenta = P100 (se puede poner encima de un cartucho de gas o vapor).',
      '- Programa escrito de protección respiratoria (1910.134): evaluación médica antes de la prueba de ajuste; prueba de ajuste antes del primer uso y cada año (también después de cambios de peso, trabajo dental o cambio de modelo); revisión del sello cada vez; capacitación, limpieza, almacenamiento y un horario de cambio de cartuchos; la zona del sello bien rasurada. El uso voluntario de N95 también requiere darle al trabajador el Apéndice D.'])) },
    { id: 'body', title: T('6. Protective clothing, hands, feet, head and hearing', '6. Ropa protectora, manos, pies, cabeza y oídos'), body: T(lines([
      '- Coveralls: basic (dust and light splash), fluid-resistant or waterproof (sewage, wet demo), flame-resistant (fire jobs with heat sources), high-visibility (traffic and equipment areas). Tape cuffs to gloves and boots when contamination must not reach skin.',
      '- EPA levels: A = fully encapsulated suit with SCBA; B = SCBA or supplied air with a chemical-resistant suit; C = air-purifying respirator with a chemical-resistant suit (most heavy restoration work); D = work uniform, gloves, glasses, safety boots, no respiratory hazard.',
      '- Gloves: nitrile for most cleaning chemicals and Category 3 water; cut-resistant for demolition and debris; leather for handling materials — check the SDS for the right glove material.',
      '- Boots: safety toe and puncture-resistant soles on demolition; rubber boots for standing water. Hard hat wherever there are overhead hazards.',
      '- Hearing protection at 85 dBA averaged over 8 hours (hearing conservation program); many air movers, demolition saws and generators exceed this.']), lines([
      '- Overoles: básico (polvo y salpicaduras leves), resistente a líquidos o impermeable (aguas negras, demolición mojada), resistente a llama (trabajos de fuego con fuentes de calor), de alta visibilidad (áreas con tráfico y equipo). Selle con cinta los puños a los guantes y las botas cuando la contaminación no debe tocar la piel.',
      '- Niveles de la EPA: A = traje totalmente encapsulado con SCBA; B = SCBA o aire suministrado con traje resistente a químicos; C = respirador purificador de aire con traje resistente a químicos (la mayoría del trabajo pesado de restauración); D = uniforme de trabajo, guantes, lentes, botas de seguridad, sin peligro respiratorio.',
      '- Guantes: nitrilo para la mayoría de los químicos de limpieza y el agua de Categoría 3; anticorte para demolición y escombros; de cuero para manejar materiales — revise la SDS para el material de guante correcto.',
      '- Botas: punta de seguridad y suela contra perforaciones en demolición; botas de hule en agua estancada. Casco donde haya peligros por arriba.',
      '- Protección de oídos a 85 dBA en promedio de 8 horas (programa de conservación auditiva); muchos ventiladores, sierras de demolición y generadores pasan ese nivel.'])) },
    { id: 'ghs', title: T('7. Hazard communication and GHS', '7. Comunicación de peligros y GHS'), body: T(lines([
      'OSHA\'s Hazard Communication Standard (29 CFR 1910.1200) is built on the GHS. The employer must have a written hazard communication program; a list of every hazardous chemical on hand; an SDS for each, available on every shift (on a job site: in the truck or on a phone the crew can reach); labels on every container, including spray bottles filled from a larger jug; training before first use and whenever a new hazard comes in.',
      'Label elements: product name, signal word, pictograms, hazard statements, precautionary statements and supplier contact. **Danger** = the more severe hazards; **Warning** = the less severe.',
      'Nine GHS pictograms (red diamond border): health hazard, exclamation mark, skull and crossbones, corrosion, flame, flame over circle, exploding bomb, gas cylinder, environment (not required by OSHA).',
      'The SDS has 16 sections in a fixed order; most used: 1 identification, 2 hazards, 4 first aid, 7 handling and storage, 8 exposure controls and PPE.',
      'Restoration chemicals to respect: antimicrobials and disinfectants, odor counteractants and thermal foggers, solvents and degreasers, ozone or hydroxyl generators. Ozone harms the lungs — no people, pets or plants in the space while it runs. Never mix bleach with ammonia or acids.']), lines([
      'La Norma de Comunicación de Peligros de OSHA (29 CFR 1910.1200) se basa en el GHS. El empleador debe tener un programa escrito de comunicación de peligros; una lista de todo químico peligroso que tiene; una SDS de cada uno, disponible en cada turno (en la obra: en el camión o en un teléfono que la cuadrilla pueda ver); etiquetas en todo recipiente, también las botellas atomizadoras llenadas de un galón; capacitación antes del primer uso y cada vez que llega un peligro nuevo.',
      'Partes de la etiqueta: nombre del producto, palabra de advertencia, pictogramas, indicaciones de peligro, consejos de prudencia y datos del proveedor. **Peligro (Danger)** = los peligros más graves; **Advertencia (Warning)** = los menos graves.',
      'Nueve pictogramas GHS (rombo con borde rojo): peligro para la salud, signo de exclamación, calavera y huesos, corrosión, llama, llama sobre círculo, bomba explotando, cilindro de gas, medio ambiente (no lo exige OSHA).',
      'La SDS tiene 16 secciones en orden fijo; las más usadas: 1 identificación, 2 peligros, 4 primeros auxilios, 7 manejo y almacenamiento, 8 controles de exposición y EPP.',
      'Químicos de restauración que hay que respetar: antimicrobianos y desinfectantes, neutralizadores de olor y nebulizadores térmicos, solventes y desengrasantes, generadores de ozono o de hidroxilo. El ozono daña los pulmones — ni personas, ni mascotas, ni plantas en el espacio mientras funciona. Nunca mezcle cloro con amoníaco o con ácidos.'])) },
    { id: 'bio', title: T('8. Biohazards, bloodborne pathogens, water categories and mold', '8. Riesgos biológicos, patógenos de la sangre, categorías de agua y moho'), body: T(lines([
      'The Bloodborne Pathogens Standard (29 CFR 1910.1030) applies to any worker reasonably expected to contact blood or OPIM — trauma scenes, needles in debris, some sewage jobs. Main concerns: hepatitis B, hepatitis C and HIV.',
      '- A written exposure control plan, reviewed every year; universal (standard) precautions; the hepatitis B vaccine offered free within 10 working days of assignment (a worker who declines signs a declination and can change their mind later); after an exposure: wash, report right away, free confidential medical evaluation and follow-up; sharps in a puncture-resistant, labeled, leak-proof container, picked up with tongs; biohazard waste gets the orange-red label or a red bag.',
      'Water categories (IICRC S500): Category 1 clean (a broken supply line); Category 2 significant contamination (washing machine or dishwasher overflow, toilet overflow with urine only); Category 3 grossly contaminated (sewage, rising floodwater, seawater). Water gets worse over time and temperature.',
      'Category 3 work: waterproof coveralls, nitrile gloves under heavier gloves, rubber boots, eye protection and a respirator with P100 filters at minimum. Wash hands before eating, drinking or smoking. Tetanus shots should be current.',
      'Mold (IICRC S520): allergic reactions, asthma and irritation; some people are more sensitive. Remediation uses containment, negative air, HEPA filtration, physical removal and at least an N95 or P100; larger jobs call for full-face respirators and coveralls.',
      'Other biohazards: rodent droppings (hantavirus — wet them with disinfectant, never sweep or vacuum dry), bird droppings (histoplasmosis), insects, stinging insects and snakes in flood zones.']), lines([
      'La Norma de Patógenos Transmitidos por la Sangre (29 CFR 1910.1030) aplica a todo trabajador que razonablemente pueda tener contacto con sangre u OPIM — escenas de trauma, agujas en los escombros, algunos trabajos de aguas negras. Las principales preocupaciones: hepatitis B, hepatitis C y VIH.',
      '- Un plan escrito de control de exposición, revisado cada año; precauciones universales (estándar); la vacuna contra la hepatitis B ofrecida gratis dentro de 10 días hábiles después de la asignación (quien la rechaza firma un rechazo y puede cambiar de opinión después); después de una exposición: lavar, reportar de inmediato, evaluación médica confidencial y seguimiento gratis; objetos punzantes en un contenedor resistente a perforaciones, etiquetado y que no gotee, recogidos con pinzas; los desechos biológicos llevan la etiqueta rojo-anaranjada o una bolsa roja.',
      'Categorías de agua (IICRC S500): Categoría 1 limpia (una línea de suministro rota); Categoría 2 contaminación importante (desborde de lavadora o lavaplatos, desborde de inodoro solo con orina); Categoría 3 muy contaminada (aguas negras, inundación que sube, agua de mar). El agua empeora con el tiempo y la temperatura.',
      'Trabajo en Categoría 3: overol impermeable, guantes de nitrilo debajo de guantes más gruesos, botas de hule, protección de ojos y como mínimo un respirador con filtros P100. Lávese las manos antes de comer, beber o fumar. La vacuna del tétanos debe estar al día.',
      'Moho (IICRC S520): reacciones alérgicas, asma e irritación; algunas personas son más sensibles. La remediación usa contención, aire negativo, filtración HEPA, remoción física y por lo menos una N95 o P100; los trabajos grandes piden respiradores de cara completa y overoles.',
      'Otros riesgos biológicos: excremento de roedores (hantavirus — mójelo con desinfectante, nunca lo barra ni aspire en seco), excremento de aves (histoplasmosis), insectos, insectos que pican y serpientes en zonas inundadas.'])) },
    { id: 'site', title: T('9. Other site hazards', '9. Otros peligros en la obra'), body: T(lines([
      '- Electrical: treat any wet area as live until power is confirmed off at the panel; never step into standing water to reach a breaker. GFCI on all temporary power and cords on construction sites (1926.404) — a GFCI trips at about 5 milliamps. Inspect cords daily. Lockout/tagout (1910.147): your own lock, then try to start it. At least 10 feet from overhead lines up to 50 kV.',
      '- Falls and ladders: fall protection at 6 feet in construction (1926.501) and 4 feet in general industry (1910.28). Guardrails: top rail 42 inches (± 3), 200 pounds. Cover floor holes marked "HOLE" or "COVER". Extension ladders 4-to-1, side rails 3 feet above the landing, secured top and bottom. Stepladders fully open and locked; never the top step or top cap. Three points of contact, face the ladder; fiberglass near electricity. Route cords overhead or tape them down; post wet-floor signs.',
      '- Fire and emergencies: two ways out, a meeting point and how to call 911 with the site address. Never block exits. Extinguishers: A ordinary combustibles, B flammable liquids, C energized electrical, D combustible metals, K cooking oils. PASS: Pull, Aim at the base, Squeeze, Sweep. Fire-damaged structures: collapse, hidden hot spots, toxic soot — respiratory protection for soot cleanup.',
      '- Confined spaces (crawlspaces, attics, tanks): permit-required if there is or may be a bad atmosphere, engulfment, a trapping shape or another serious hazard — air testing, an attendant and a rescue plan.',
      '- Carbon monoxide: never run gas generators, pumps or pressure washers indoors or near open windows. Heat: water, rest, shade, acclimatization; heat stroke = call 911 and cool the person. Cold: layers, dry clothes, warm breaks. Lifting: keep loads close, lift with the legs, don\'t twist, team-lift. Workplace violence: defuse, leave if threatened, report it; never work alone in an unsafe area.']), lines([
      '- Electricidad: trate toda área mojada como si tuviera corriente hasta confirmar que está apagada en el panel; nunca entre al agua estancada para llegar a un interruptor. GFCI en toda la electricidad temporal y los cables en las obras (1926.404) — un GFCI se dispara a unos 5 miliamperios. Revise los cables cada día. Bloqueo y etiquetado (1910.147): su propio candado, y luego intente arrancarlo. Por lo menos 10 pies de las líneas aéreas de hasta 50 kV.',
      '- Caídas y escaleras: protección contra caídas a 6 pies en construcción (1926.501) y 4 pies en la industria general (1910.28). Barandales: riel de arriba a 42 pulgadas (± 3), 200 libras. Cubra los hoyos del piso marcados "HOLE" o "COVER". Escaleras de extensión 4 a 1, rieles laterales 3 pies arriba del descanso, aseguradas arriba y abajo. Escaleras de tijera bien abiertas y trabadas; nunca el último escalón ni la tapa. Tres puntos de contacto, de frente a la escalera; fibra de vidrio cerca de la electricidad. Pase los cables por arriba o péguelos con cinta; ponga letreros de piso mojado.',
      '- Fuego y emergencias: dos salidas, un punto de reunión y cómo llamar al 911 con la dirección de la obra. Nunca bloquee las salidas. Extintores: A materiales comunes, B líquidos inflamables, C electricidad con corriente, D metales combustibles, K aceites de cocina. PASS: jale el seguro, apunte a la base, apriete, barra de lado a lado. Estructuras dañadas por fuego: derrumbe, puntos calientes escondidos, hollín tóxico — protección respiratoria para limpiar hollín.',
      '- Espacios confinados (sótanos bajos, áticos, tanques): requieren permiso si hay o puede haber aire peligroso, riesgo de quedar atrapado o sepultado, u otro peligro grave — prueba del aire, un vigilante y un plan de rescate.',
      '- Monóxido de carbono: nunca use generadores, bombas o lavadoras a presión de gasolina adentro o cerca de ventanas abiertas. Calor: agua, descanso, sombra, aclimatación; golpe de calor = llame al 911 y enfríe a la persona. Frío: capas de ropa, ropa seca, descansos tibios. Levantar: la carga cerca, levante con las piernas, no se tuerza, levante en equipo. Violencia en el trabajo: calme la situación, váyase si lo amenazan, repórtelo; nunca trabaje solo en un área insegura.'])) },
    { id: 'answers', title: T('10. The 18 practice questions and answers', '10. Las 18 preguntas de práctica y sus respuestas'),
      body: { en: HQ.map(function(x, i){ return (i + 1) + '. ' + x[0] + ' — **' + x[2] + '**'; }).join('\n'), es: HQ.map(function(x, i){ return (i + 1) + '. ' + x[1] + ' — **' + x[3] + '**'; }).join('\n') } },
    { id: 'quiz', title: T('Practice test: the guide\'s 18 questions (pass 80 %)', 'Examen de práctica: las 18 preguntas de la guía (apruebe con 80 %)'), body: T('Multiple-choice form of the practice questions above; the right answer is the guide\'s answer.', 'Las preguntas de práctica de arriba con opciones; la respuesta correcta es la de la guía.'), quiz: hstQuiz() }
  ]
};
var COURSES = [PROGRAM, HST];
function courseIn(c, lang){
  var o = { id: c.id, title: L(c.title, lang), intro: L(c.intro, lang), required: c.required.slice(), cat: c.cat, cos: c.cos.slice(), lang: lang === 'es' ? 'es' : 'en', safety: true };
  if (c.passPct) o.passPct = c.passPct;
  if (c.gate) o.gate = c.gate;
  if (c.encouraged) o.encouraged = c.encouraged.slice();
  o.files = arr(c.files).map(function(k){ return { url: FILES[k].url, name: L(FILES[k].name, lang) }; });
  o.parts = c.parts.map(function(p){
    var x = { id: p.id, title: L(p.title, lang), body: L(p.body, lang) };
    if (p.refresh) x.refresh = p.refresh; if (p.ack) x.ack = true; if (p.trainer) x.trainer = true;
    if (p.quiz) x.quiz = p.quiz.map(function(z){ return { q: L(z.q, lang), c: z.c.map(function(y){ return L(y, lang); }), a: z.a, why: L(z.why, lang) }; });
    return x;
  });
  return o;
}
function courses(lang){ return COURSES.map(function(c){ return courseIn(c, lang); }); }

/* ═════════════ 2 · THE JOB HAZARD ASSESSMENT (page 2) and the PPE levels (page 3) ═════════════ */
var JHA = [
  { id: 'struct', t: T('Structure and access', 'Estructura y acceso'), items: [
    ['floors', T('Floors, ceilings and roof are safe to walk under and on (sagging ceilings drained or removed, fire-damaged framing checked)', 'Pisos, techos y techo exterior seguros para caminar debajo y encima (techos vencidos drenados o quitados, madera dañada por fuego revisada)')],
    ['exits', T('Safe way in and out, and a second exit identified', 'Entrada y salida seguras, y una segunda salida identificada')],
    ['confined', T('Crawlspace or attic entry: confined-space check done', 'Entrada a sótano bajo o ático: revisión de espacio confinado hecha')] ] },
  { id: 'util', t: T('Utilities', 'Servicios'), items: [
    ['power', T('Power to wet areas shut off at the panel, or confirmed safe', 'Electricidad de las áreas mojadas apagada en el panel, o confirmada segura')],
    ['gas', T('Gas smell checked. If present, leave and call the gas company.', 'Olor a gas revisado. Si lo hay, salga y llame a la compañía de gas.')],
    ['water', T('Water source stopped', 'Fuente de agua detenida')] ] },
  { id: 'cont', t: T('Contamination', 'Contaminación'), items: [
    ['cat', T('Water category', 'Categoría del agua'), 'cat'], ['since', T('Time since the loss', 'Tiempo desde el daño'), 'text'],
    ['mold', T('Visible mold', 'Moho visible')], ['moldSf', T('Estimated mold area (SF)', 'Área de moho estimada (pies²)'), 'num'],
    ['year', T('Year the building was built (blank = unknown)', 'Año de construcción (vacío = no se sabe)'), 'year'],
    ['sharps', T('Sharps, needles, blood or body fluids', 'Objetos punzantes, agujas, sangre o fluidos corporales')],
    ['animals', T('Animal waste, rodents, insects, snakes', 'Desechos de animales, roedores, insectos, serpientes')],
    ['soot', T('Soot, chemical residue or stored chemicals in the area', 'Hollín, residuos químicos o químicos guardados en el área')] ] },
  { id: 'work', t: T('Work and equipment', 'Trabajo y equipo'), items: [
    ['demo', T('Demolition planned', 'Demolición planeada')], ['demoMat', T('Materials to be removed', 'Materiales que se van a quitar'), 'text'],
    ['chem', T('Chemicals to be used listed and SDSs on hand', 'Químicos a usar en la lista y sus SDS a la mano')],
    ['ozone', T('Odor treatment planned (fogging, hydroxyl or ozone)', 'Tratamiento de olor planeado (nebulización, hidroxilo u ozono)')],
    ['gen', T('Generators or gas equipment kept outside, away from openings', 'Generadores o equipo de gasolina afuera, lejos de las aberturas')],
    ['ladder', T('Ladders or work over 6 feet', 'Escaleras o trabajo a más de 6 pies')],
    ['lift', T('Heavy or awkward lifting', 'Levantar cosas pesadas o difíciles')],
    ['heat', T('Heat index or cold stress for the day', 'Índice de calor o estrés por frío del día')] ] },
  { id: 'people', t: T('People', 'Personas'), items: [
    ['occ', T('Occupants, children, pregnant women, elderly or people with breathing problems in the building (move them out of the work area)', 'Ocupantes, niños, mujeres embarazadas, ancianos o personas con problemas para respirar en el edificio (sáquelos del área de trabajo)')],
    ['pets', T('Pets out of the work area', 'Mascotas fuera del área de trabajo')],
    ['conflict', T('Homeowner or tenant conflict or safety concern', 'Conflicto o problema de seguridad con el dueño o inquilino')] ] }
];
var PPE_LEVELS = [
  ['cat1', T('Category 1 water, no mold, no demolition', 'Agua categoría 1, sin moho, sin demolición')],
  ['cat12demo', T('Category 1 or 2 with drywall, pad or flooring removal', 'Categoría 1 o 2 quitando tablaroca, bajo-alfombra o pisos')],
  ['cat3', T('Category 3 / trauma or biohazard', 'Categoría 3 / trauma o riesgo biológico')],
  ['mold_small', T('Mold under about 10 SF, no containment', 'Moho de menos de unos 10 pies², sin contención')],
  ['mold_cont', T('Mold, containment job', 'Moho, trabajo con contención')],
  ['mold_large', T('Mold, large or heavy growth, or a sensitive occupant', 'Moho, crecimiento grande o fuerte, o un ocupante sensible')],
  ['fire', T('Fire and smoke cleanup', 'Limpieza de fuego y humo')],
  ['odor', T('Odor treatment (fogging, hydroxyl, ozone)', 'Tratamiento de olor (nebulización, hidroxilo, ozono)')],
  ['leadasb', T('Lead or asbestos work (certified workers only)', 'Trabajo con plomo o asbesto (solo trabajadores certificados)')]
];
function jhaItems(){ var out = []; JHA.forEach(function(g){ g.items.forEach(function(i){ out.push({ id: i[0], t: i[1], kind: i[2] || 'check', sec: g.id }); }); }); return out; }
/* a JHA is complete when the job lead signed it, a PPE level is picked and the controls are written */
function jhaComplete(j){ j = obj(j); return !!(s(obj(j.sig).name) && s(j.ppe) && s(j.controls)); }
function latest(list){ var l = arr(list).filter(function(x){ return x && !x.void; }); return l.length ? l[l.length - 1] : null; }

/* ═════════════ 3 · WHAT THE JOB IS, AND THE RULES ═════════════ */
var RX = { resto: /water|flood|mitigat|restor|fire|smoke|soot|mold|mould|sewage|sewer|storm|wind|hail|tarp|board.?up|biohazard|trauma|dry.?out|drying|extraction|leak/i,
  cat3: /cat(egory)?\.?\s*3|\bcat3\b|sewage|sewer|black\s*water|flood\s*water|rising\s*water|trauma|biohazard|crime\s*scene|unattended\s*death|blood/i,
  mold: /\bmold\b|\bmould\b|microbial/i, fire: /\bfire\b|smoke|soot/i, odor: /\bodor\b|\bodour\b|ozone|hydroxyl|thermal\s*fog|deodoriz/i,
  asb: /asbestos|popcorn|joint\s*compound|floor\s*tile|mastic|pipe\s*wrap|vermiculite|\bacm\b/i };
function words(p){ p = obj(p); var n = p.notes; if (Array.isArray(n)) n = n.map(function(x){ return x && typeof x === 'object' ? (x.text || x.note || '') : x; }).join(' ');
  return [p.type, p.jobType, p.lossType, p.damageType, p.workType, p.service, p.category, p.division, p.trade, p.name, p.title, p.description, p.desc, p.scope, p.scopeOfWork, n].concat(arr(p.tags).map(function(t){ return t && typeof t === 'object' ? (t.name || t.label) : t; })).map(s).join(' | '); }
/* extra = { company: 'mitigation'|'environmental'|'construction', kinds: [ENVCOMP kinds], crew: [{ name, email }], subs: [names] } */
function facts(p, extra){
  p = obj(p); extra = obj(extra); var w = words(p), S = obj(p.safety), j = latest(S.jha) || {}, a = obj(j.a), kinds = arr(extra.kinds);
  var co = s(extra.company || p.companyId);
  var yr = parseInt(a.year || obj(p.leadAsb).yearBuilt || p.yearBuilt, 10); if (!(yr > 1700 && yr < 2200)) yr = 0;
  var f = {
    company: co,
    resto: co === 'mitigation' || RX.resto.test(s(p.type) + ' ' + s(p.jobType) + ' ' + s(p.lossType) + ' ' + s(p.damageType) + ' ' + s(p.workType) + ' ' + s(p.service)) || kinds.indexOf('mold') >= 0 || kinds.indexOf('trauma') >= 0,
    cat3: s(a.cat) === '3' || RX.cat3.test(w) || kinds.indexOf('trauma') >= 0,
    mold: !!a.mold || RX.mold.test(w) || kinds.indexOf('mold') >= 0,
    fire: RX.fire.test(s(p.type) + ' ' + s(p.jobType) + ' ' + s(p.lossType) + ' ' + s(p.damageType)) || !!a.soot && RX.fire.test(w),
    odor: !!a.ozone || RX.odor.test(w),
    year: yr, yearKnown: !!yr,
    pre1978: (yr && yr < 1978) || kinds.indexOf('lead_rrp') >= 0 || kinds.indexOf('lead_abate') >= 0,
    asb: (yr && yr < 1981) || (!yr && !!a.demo) || RX.asb.test(w) || RX.asb.test(s(a.demoMat)) || kinds.indexOf('asbestos') >= 0,
    demo: !!a.demo,
    crew: arr(extra.crew).filter(function(c){ return c && (s(c.email) || s(c.name)); }),
    subs: arr(extra.subs).map(s).filter(Boolean),
    scope: jobScope(p), scopeSet: p.isCommercial === true || p.isCommercial === false || p.commercial === true || p.commercial === false,
    incident: arr(p.incidents).length > 0,
    active: !/complete|closed|cancel|lost|warrant|archiv/i.test(s(p.status))
  };
  f.field = f.resto || f.crew.length > 0 || f.subs.length > 0 || /progress|scheduled|active|sold|approved/i.test(s(p.status));
  return f;
}
/* the rules: when → the papers, who signs. Plain data — 🦺 Safety → Rules lists them (admins change mode, scope, Block / Warn per scope).
   scope: 'com' commercial only · 'both' · 'person' (tracked per person, not by job scope). gate: { com, res } — Block or Warn before work starts.
   opt: { res: true } = optional on residential (shown, never counted missing). Job scope = p.isCommercial === true (or p.commercial === true) → commercial; anything else → residential. */
var RULES = [
  { id: 'jha', mode: 'every', scope: 'both', gate: { com: 'warn', res: 'warn' }, when: 'resto', docs: ['jha'], who: 'pm', before: true,
    t: T('Every mitigation / restoration job, before work starts (and again when conditions change) — residential: the quick layout, optional', 'Todo trabajo de mitigación / restauración, antes de empezar (y de nuevo si cambian las condiciones) — residencial usa la versión rápida') },
  { id: 'ecard', mode: 'every', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'field', docs: ['ecard'], who: 'pm', before: true,
    t: T('Every field job: the site emergency card (address, two exits, meeting point, nearest hospital) — optional on residential', 'Todo trabajo de campo: la tarjeta de emergencia (dirección, dos salidas, punto de reunión, hospital más cercano) — opcional en residencial') },
  { id: 'subs', mode: 'every', scope: 'com', gate: { com: 'opt', res: 'opt' }, when: 'subs', docs: ['sub_ack'], who: 'subs',
    t: T('Subcontractors on a field job: the subcontractor safety acknowledgment, once a year per sub (kept on the sub record)', 'Subcontratistas asignados a un trabajo comercial: cada uno firma el acuse de seguridad (el PM se asegura)') },
  { id: 'chem', mode: 'every', scope: 'com', gate: { com: 'opt', res: 'opt' }, when: 'field', docs: ['chemlist'], who: 'pm',
    t: T('Commercial job start: the chemical / SDS list for the job (from 🧪 Materials & SDS)', 'Inicio de trabajo comercial: la lista de químicos / SDS del trabajo (de 🧪 Materiales y SDS)') },
  { id: 'daily', mode: 'every', scope: 'com', gate: { com: 'warn', res: 'warn' }, fill: { com: 'super', res: 'pm' }, when: 'field', docs: ['daily', 'signin'], who: 'super', daily: true,
    t: T('Commercial job, each work day: the daily safety check in the daily log (hazards changed? PPE in use? crew sign-in / toolbox talk; incidents or near misses)', 'Trabajo comercial, cada día de trabajo: la revisión diaria de seguridad en el registro diario (¿cambiaron los peligros? ¿EPP en uso? asistencia / charla; incidentes o casi-accidentes)') },
  { id: 'train', mode: 'auto', scope: 'person', gate: { com: 'opt', res: 'opt' }, when: 'resto', docs: ['course:safety-program'], who: 'crew',
    t: T('Restoration job: everyone assigned has finished the Restoration Safety Program and signed the acknowledgment (once per person)', 'Trabajo de restauración: todos los asignados terminaron el Programa de Seguridad y firmaron el acuse (una vez por persona)') },
  { id: 'lead', mode: 'auto', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'pre1978', docs: ['renovate_right', 'sign_lead'], who: 'pm',
    t: T('Built before 1978 (or a lead job): lead RRP items — the Renovate Right pamphlet given by staff, lead signs in English and Spanish, the ☣️ Lead & asbestos card (matters most on pre-1978 homes and child-occupied buildings)', 'Construido antes de 1978 (o trabajo con plomo): requisitos RRP de plomo — el folleto Renovate Right lo entrega el personal, letreros de plomo en inglés y español, la tarjeta ☣️ (sobre todo casas antes de 1978 y lugares con niños)') },
  { id: 'asb', mode: 'auto', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'asb', docs: ['asb_test'], who: 'pm', before: true,
    t: T('Built before 1981 (or year unknown with demolition), or suspect materials named: test suspect materials (accredited inspector) before disturbing', 'Construido antes de 1981 (o año desconocido con demolición), o materiales sospechosos: probar los materiales sospechosos (inspector acreditado) antes de tocarlos') },
  { id: 'bbp', mode: 'auto', scope: 'person', gate: { com: 'opt', res: 'opt' }, when: 'cat3', docs: ['course:safety-program#bbp', 'hepb'], who: 'crew',
    t: T('Category 3 / sewage / trauma: each assigned tech has bloodborne pathogens training and the hepatitis B vaccine offered within 10 working days of assignment (per person)', 'Categoría 3 / aguas negras / trauma: cada técnico asignado tiene la capacitación de patógenos de la sangre y se le ofreció la vacuna contra la hepatitis B dentro de 10 días hábiles (por persona)') },
  { id: 'mold', mode: 'auto', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'mold', docs: ['jha:ppe-mold'], who: 'pm',
    t: T('Mold: a mold PPE level picked on the job hazard assessment', 'Moho: un nivel de EPP para moho escogido en la evaluación de peligros') },
  { id: 'fire', mode: 'auto', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'fire', docs: ['jha:ppe-fire'], who: 'pm',
    t: T('Fire / smoke: the fire and smoke PPE level picked on the job hazard assessment', 'Fuego / humo: el nivel de EPP de fuego y humo escogido en la evaluación de peligros') },
  { id: 'ozone', mode: 'auto', scope: 'both', gate: { com: 'opt', res: 'opt' }, when: 'odor', docs: ['sign_ozone'], who: 'pm',
    t: T('Odor treatment / ozone: the ozone "do not enter" sign posted on every entry', 'Tratamiento de olor / ozono: el letrero de ozono "no entrar" en cada entrada') },
  { id: 'incident', mode: 'every', scope: 'both', gate: { com: 'opt', res: 'opt' }, fill: { com: 'superpm', res: 'pm' }, when: 'incident', docs: ['incident'], who: 'pm',
    t: T('Something happened on the job (injury, exposure, near miss): the incident report and OSHA 301 details (the PM is copied), then the review', 'Pasó algo en el trabajo (lesión, exposición, casi-accidente): el reporte de incidente y los detalles OSHA 301, luego la revisión') }
];
var FILLS = ['pm', 'super', 'superpm'], FILL_T = { pm: T('PM', 'PM'), super: T('Super / APM (not due if none)', 'Superintendente / APM (no aplica si no hay)'), superpm: T('Super, then PM', 'Superintendente, luego PM') };
/* who fills it, per scope (a job with no super → the PM) */
function fillOf(r, cfg, sc){ var c = obj(obj(obj(cfg).rules)[r.id]), v = c[sc === 'com' ? 'fillCom' : 'fillRes']; return FILLS.indexOf(v) >= 0 ? v : (obj(r.fill)[sc === 'com' ? 'com' : 'res'] || 'pm'); }
/* the daily safety check (a "Safety" section inside the job's daily log: log.safetyCheck) */
var DAILY = [
  ['hazards', T("Today's hazards changed since the JHA?", '¿Cambiaron los peligros de hoy desde la evaluación?'), [['no', T('No', 'No')], ['yes', T('Yes — JHA redone / noted', 'Sí — evaluación repetida / anotado')]]],
  ['ppe', T('PPE in use matches the JHA level?', '¿El EPP en uso coincide con el nivel de la evaluación?'), [['yes', T('Yes', 'Sí')], ['fixed', T('No — corrected on site', 'No — se corrigió en la obra')]]],
  ['signin', T('Crew sign-in / toolbox talk done?', '¿Asistencia / charla de seguridad hecha?'), [['yes', T('Yes', 'Sí')], ['no', T('Not today', 'Hoy no')]]],
  ['incidents', T('Any incidents or near misses today?', '¿Algún incidente o casi-accidente hoy?'), [['no', T('None', 'Ninguno')], ['yes', T('Yes — reported', 'Sí — reportado')]]]
];
function dailyComplete(c){ c = obj(c); return DAILY.every(function(d){ return !!s(c[d[0]]); }) && !!s(obj(c.sig).name); }
function isWorkday(d){ var x = ymd(d); if (!x) return false; var w = new Date(x + 'T12:00:00Z').getUTCDay(); return w !== 0 && w !== 6; }
function prevWorkday(d){ var x = ymd(d); for (var i = 0; i < 7; i++) { x = addDays(x, -1); if (isWorkday(x)) return x; } return x; }
var WHO = { super: T('Super / APM (not due if none)', 'Superintendente / APM (no aplica si no hay)'), pm: T('Job PM (or APM / job lead)', 'PM del trabajo (o APM / líder)'), lead: T('Job PM (or APM / job lead)', 'PM del trabajo (o APM / líder)'), crew: T('Each assigned worker (the PM makes sure)', 'Cada trabajador asignado (el PM se asegura)'), subs: T('Each subcontractor (the PM makes sure)', 'Cada subcontratista (el PM se asegura)') };
var MODES = ['every', 'auto', 'ask', 'off'];
var MODE_T = { every: T('Every job', 'Todo trabajo'), auto: T('Auto when the job matches', 'Automático si el trabajo coincide'), ask: T('Ask first (approval)', 'Preguntar primero (aprobación)'), off: T('Off', 'Apagado') };
var SCOPES = ['com', 'res', 'both'], SCOPE_T = { com: T('Commercial', 'Comercial'), res: T('Residential', 'Residencial'), both: T('Both', 'Ambos'), person: T('Per person (any job)', 'Por persona (cualquier trabajo)') };
var ASK_TO = ['pm', 'admin', 'coord'], ASK_T = { pm: T("The job's PM", 'El PM del trabajo'), admin: T('An admin', 'Un administrador'), coord: T('The Safety Coordinator', 'El Coordinador de Seguridad') };
function jobScope(p){ p = obj(p); return p.isCommercial === true || p.commercial === true ? 'com' : 'res'; }
/* cfg = gc_kv gc_safety_cfg { rules: { id: { mode, scope, gateCom, gateRes, askTo } } }; a job's own override (admins, with a reason) wins: p.safety.over[id] = { mode, why, by, at } */
function modeOf(r, cfg, p){ var o = obj(obj(obj(obj(p).safety).over)[r.id]); if (MODES.indexOf(o.mode) >= 0) return o.mode; var c = obj(obj(obj(cfg).rules)[r.id]); return MODES.indexOf(c.mode) >= 0 ? c.mode : r.mode; }
function scopeOf(r, cfg){ if (r.scope === 'person') return 'person'; var c = obj(obj(obj(cfg).rules)[r.id]); return SCOPES.indexOf(c.scope) >= 0 ? c.scope : r.scope; }
/* owner 12/10 (final): RESIDENTIAL — nothing is required; every paper is there if needed ('opt'). An admin may still make one Warn / Block. */
function gateOf(r, cfg, sc){ var c = obj(obj(obj(cfg).rules)[r.id]), k = sc === 'com' ? 'gateCom' : 'gateRes', v = c[k] || (sc === 'com' ? c.gate : ''); if (v === 'block' || v === 'warn' || v === 'opt') return v; return sc === 'com' ? (obj(r.gate).com || 'opt') : 'opt'; }
/* owner 12/10 (final trim): COMMERCIAL requires only the JHA (the PM, once) and the daily check (the super / APM); everything else is optional */
function askToOf(r, cfg){ var c = obj(obj(obj(cfg).rules)[r.id]); return ASK_TO.indexOf(c.askTo) >= 0 ? c.askTo : 'pm'; }
function ruleOn(r, f){ if (r.when === 'subs') return f.subs.length > 0 && f.field; return !!f[r.when]; }
/* residential gets the quick job hazard assessment: only the key checks */
var JHA_QUICK = ['floors', 'power', 'gas', 'cat', 'mold', 'year'];
/* ctx = { train: { email: { done: bool, ack: bool, bbp: bool } }, people: { email: { hepbOfferedAt } }, today } */
function evaluate(p, extra, ctx){
  p = obj(p); ctx = obj(ctx); var f = facts(p, extra), S = obj(p.safety), j = latest(S.jha), rows = [], td = ymd(ctx.today) || ymd(new Date().toISOString());
  RULES.forEach(function(r){
    if (!f.active) return;
    var mode = modeOf(r, ctx.cfg, p), match = ruleOn(r, f), ask = obj(obj(S.ask)[r.id]);
    if (mode === 'off') return;
    var sc = scopeOf(r, ctx.cfg), resOpt = gateOf(r, ctx.cfg, f.scope) === 'opt';
    if (!resOpt && sc !== 'person' && sc !== 'both' && sc !== f.scope && !obj(obj(S.over)[r.id]).mode) return;   /* optional: every paper is listed (there if needed) */
    if (r.when === 'incident') { if (!match) return; }
    else if (mode === 'every') { if (!(f.field && (r.when !== 'subs' || f.subs.length))) return; }
    else if (!match) return;
    var row = { id: r.id, rule: r, docs: r.docs, who: r.who, people: [], status: 'missing', note: '', mode: mode, gate: gateOf(r, ctx.cfg, f.scope), match: match, fill: fillOf(r, ctx.cfg, f.scope), scope: sc, optional: resOpt, askTo: askToOf(r, ctx.cfg) };
    if (mode === 'ask' && ask.state !== 'approved') { if (ask.state === 'denied') return; row.status = 'ask'; rows.push(row); return; }
    if (r.id === 'jha') { row.status = j && jhaComplete(j) ? 'done' : 'missing'; if (j) row.note = 'v' + arr(S.jha).filter(function(x){ return x && !x.void; }).length + ' · ' + s(obj(j.sig).name) + ' · ' + ymd(j.at); }
    else if (r.id === 'ecard') { var e = obj(S.ecard); row.status = s(e.address) && s(e.exit1) && s(e.exit2) && s(e.meet) && s(e.hospital) ? 'done' : 'missing'; }
    else if (r.id === 'train' || r.id === 'bbp') {
      row.people = f.crew.map(function(c){
        var em = low(c.email), tr = obj(obj(ctx.train)[em]), pe = obj(obj(ctx.people)[em]);
        var x = { name: s(c.name) || em, email: em, ok: false, why: '' };
        if (!em) { x.why = 'no CRM e-mail — check by hand'; return x; }
        if (r.id === 'train') { x.ok = !!(tr.done && tr.ack); x.why = x.ok ? '' : !tr.known ? 'training not loaded' : !tr.done ? 'training not finished' : 'acknowledgment not signed'; }
        else {
          var assigned = ymd(obj(S.bbpAssigned)[em]) || td, due = hepbDue(assigned), offered = ymd(pe.hepbOfferedAt);
          x.assigned = assigned; x.due = due; x.offered = offered;
          x.ok = !!(tr.bbp && offered); x.late = !offered && due < td;
          x.why = x.ok ? '' : (!tr.bbp ? 'bloodborne pathogens training not done' : '') + (!offered ? (tr.bbp ? '' : ' · ') + 'hepatitis B not offered yet — due ' + due + (x.late ? ' (LATE)' : '') : '');
        }
        return x;
      });
      row.status = !row.people.length ? 'nobody' : row.people.every(function(x){ return x.ok; }) ? 'done' : 'missing';
    }
    else if (r.id === 'lead') { row.status = obj(S.marks).lead ? 'done' : 'check'; }
    else if (r.id === 'asb') { var m = obj(obj(S.marks).asb); row.status = m.at ? 'done' : 'missing'; row.note = s(m.note); }
    else if (r.id === 'mold') { row.status = j && /^mold_/.test(s(j.ppe)) ? 'done' : 'missing'; }
    else if (r.id === 'fire') { row.status = j && s(j.ppe) === 'fire' ? 'done' : 'missing'; }
    else if (r.id === 'ozone') { row.status = obj(S.marks).ozone ? 'done' : 'missing'; }
    else if (r.id === 'daily' && f.scope === 'com' && extra && Array.isArray(extra.supers) && !extra.supers.length) { row.status = 'notdue'; row.note = 'no super / APM on the job — not due (never the PM\'s)'; }
    else if (r.id === 'daily') { var dl = obj(ctx.daily); if (!isWorkday(td)) { row.status = 'done'; row.note = 'not a work day'; } else { row.status = dailyComplete(dl.today) ? 'done' : 'missing'; } row.prevMissing = !!dl.known && isWorkday(prevWorkday(td)) && !dailyComplete(dl.prev) && !!dl.prevExpected; if (row.status === 'missing') row.note = 'today ' + td; }
    else if (r.id === 'chem') { row.status = obj(S.marks).chem ? 'done' : 'missing'; }
    else if (r.id === 'signin') { row.status = obj(S.marks).signin ? 'done' : 'missing'; row.note = s(obj(obj(S.marks).signin).note); }
    else if (r.id === 'incident') { var inc = arr(p.incidents); row.people = inc.map(function(x){ var rv = obj(x.review); return { name: s(x.type) + ' · ' + ymd(x.date || x.at), ok: !!rv.by, why: rv.by ? '' : 'review waiting' }; }); row.status = row.people.every(function(x){ return x.ok; }) ? 'done' : 'missing'; }
    else if (r.id === 'subs') {
      var acks = obj(S.subAck);
      var subAck = obj(obj(extra).subAck);   /* once per sub per year, on the sub record: { lowname: { at, signer } } */
      row.people = f.subs.map(function(n){ var a = obj(subAck[low(n)]); if (!a.at) a = obj(acks[low(n)]); var okA = !!a.at && addMonths(ymd(a.at), 12) > td; return { name: n, ok: okA, why: okA ? '' : a.at ? 'signed ' + ymd(a.at) + ' — over a year ago' : 'not signed this year', at: ymd(a.at), signer: s(a.signer) }; });
      row.status = row.people.every(function(x){ return x.ok; }) ? 'done' : 'missing';
    }
    if (row.optional && row.status !== 'done') row.status = 'optional';
    var since = ymd(obj(S.missSince)[r.id]) || ymd(obj(obj(ctx.miss)[s(p.id)])[r.id]);   /* the nightly sweep's stamp (gc_kv gc_safety_miss) when nobody opened the job */ if (row.status === 'missing' && since) { row.since = since; row.stale = workDaysBetween(since, td) > 2; }
    rows.push(row);
  });
  var miss = rows.filter(function(r){ return r.status === 'missing'; }).length;
  var block = rows.filter(function(r){ return r.status === 'missing' && r.gate === 'block' && r.rule.before; });
  return { facts: f, rows: rows, missing: miss, ok: !miss, block: block, asks: rows.filter(function(r){ return r.status === 'ask'; }) };
}

/* the nightly sweep (server, _lib/envcomp.js run): which job-level papers are missing on active COMMERCIAL jobs, to stamp the day they
   went missing (gc_kv gc_safety_miss) — no message is sent; the CRM turns > 2 work days into the Safety Coordinator's To-Do line */
var JOB_RULES = ['jha'];   /* owner 12/10 (final): the JHA is the only job-level paper required (commercial) */
function sweep(projects, cfg, prev, td, extraOf){
  td = ymd(td) || ymd(new Date().toISOString()); prev = obj(prev); var out = {};
  arr(projects).forEach(function(p){
    if (!p || p.deleted || jobScope(p) !== 'com') return; var E = evaluate(p, extraOf ? extraOf(p) : { company: s(p.companyId), subs: arr(p.subs).map(function(x){ return s(x && typeof x === 'object' ? (x.name || x.company) : x); }).filter(Boolean) }, { cfg: cfg, today: td });
    var m = {}, old = obj(prev[s(p.id)]); E.rows.forEach(function(r){ if (JOB_RULES.indexOf(r.id) >= 0 && r.status === 'missing') m[r.id] = ymd(old[r.id]) || ymd(obj(obj(p.safety).missSince)[r.id]) || td; });
    if (Object.keys(m).length) out[s(p.id)] = m;
  });
  return out;
}

/* ═════════════ 4 · DATES ═════════════ */
function addDays(d, n){ var t = Date.parse(ymd(d) + 'T12:00:00Z'); return isNaN(t) ? '' : new Date(t + n * 864e5).toISOString().slice(0, 10); }
/* working days = Monday–Friday (holidays are NOT skipped — the owner decides which holidays count) */
function workDaysBetween(a, b){ a = ymd(a); b = ymd(b); if (!a || !b || b <= a) return 0; var k = 0, x = a, g = 0; while (x < b && g++ < 4000) { x = addDays(x, 1); var w = new Date(x + 'T12:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) k++; } return k; }
function addWorkingDays(d, n){ var x = ymd(d); if (!x) return ''; var k = 0; while (k < n) { x = addDays(x, 1); var w = new Date(x + 'T12:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) k++; } return x; }
function hepbDue(assigned){ return addWorkingDays(assigned, 10); }   /* 29 CFR 1910.1030(f)(2)(i): within 10 working days of initial assignment */
function addMonths(d, m){ var t = ymd(d); if (!t) return ''; var y = +t.slice(0, 4), mo = +t.slice(5, 7) - 1 + m, da = +t.slice(8, 10); var x = new Date(Date.UTC(y + Math.floor(mo / 12), ((mo % 12) + 12) % 12, 1)); var last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(da, last)); return x.toISOString().slice(0, 10); }
function refreshDue(at, months){ var d = ymd(at); return d ? addMonths(d, months || 12) : ''; }
/* the 300A: certified and posted February 1 – April 30 for the year before. → { phase: 'prep' (Jan) | 'post' | 'off', year, from, to } */
function postWindow(today){ var t = ymd(today); if (!t) return { phase: 'off' }; var y = +t.slice(0, 4), md = t.slice(5);
  var out = { year: y - 1, from: y + '-02-01', to: y + '-04-30' };
  out.phase = md >= '01-01' && md < '02-01' ? 'prep' : md >= '02-01' && md <= '04-30' ? 'post' : 'off'; return out; }
/* 5 years after the end of the year the record covers (1904.33) — the CRM keeps them longer (archive, never purge) */
function keepUntil(date){ var y = +ymd(date).slice(0, 4); return y ? (y + 5) + '-12-31' : ''; }

/* ═════════════ 5 · INCIDENTS (OSHA 1904) ═════════════ */
var OUTCOMES = [
  ['death', T('Death', 'Muerte')], ['away', T('Days away from work', 'Días sin trabajar')], ['restricted', T('Restricted duty or job transfer', 'Trabajo restringido o cambio de puesto')],
  ['medical', T('Medical treatment beyond first aid', 'Tratamiento médico más allá de primeros auxilios')], ['loc', T('Loss of consciousness', 'Pérdida del conocimiento')],
  ['dx', T('Significant diagnosed injury or illness (fracture, cancer, punctured eardrum…)', 'Lesión o enfermedad importante diagnosticada (fractura, cáncer, tímpano perforado…)')],
  ['sharp', T('Needlestick or cut from a sharp contaminated with blood / OPIM', 'Pinchazo o cortada con un objeto contaminado con sangre / OPIM')] ];
var SEVERE = [['death', T('Death', 'Muerte'), 8], ['hosp', T('In-patient hospital admission', 'Hospitalización'), 24], ['amp', T('Amputation', 'Amputación'), 24], ['eye', T('Loss of an eye', 'Pérdida de un ojo'), 24]];
function recordable(o){ o = obj(o); if (o.workRelated === false) return false; return OUTCOMES.some(function(x){ return !!o[x[0]]; }); }
/* severe → { hours: 8 | 24, what: [labels] } or null */
function severe(sv){ sv = obj(sv); var w = SEVERE.filter(function(x){ return !!sv[x[0]]; }); if (!w.length) return null; return { hours: Math.min.apply(null, w.map(function(x){ return x[2]; })), what: w.map(function(x){ return L(x[1], 'en'); }) }; }
/* the 300 log columns: which one case is classified under (the most serious) */
function classify(o){ o = obj(o); return o.death ? 'G' : o.away ? 'H' : o.restricted ? 'I' : 'J'; }
function summary300A(cases, year){
  var c = arr(cases).filter(function(x){ return x && !x.void && recordable(x.outcome) && s(x.date).slice(0, 4) === String(year); });
  var t = { cases: c.length, G: 0, H: 0, I: 0, J: 0, daysAway: 0, daysRestricted: 0, injury: 0, skin: 0, resp: 0, poison: 0, hearing: 0, other: 0 };
  c.forEach(function(x){ t[classify(x.outcome)]++; t.daysAway += Math.min(180, +obj(x.outcome).daysAway || 0); t.daysRestricted += Math.min(180, +obj(x.outcome).daysRestricted || 0); var k = s(x.kind) || 'injury'; t[t[k] != null ? k : 'other']++; });
  return t;
}

/* ═════════════ 6 · THE PAPERS (EN / ES, printable) ═════════════ */
var CO = { name: 'GrayCo Construction Services, LLC', addr: '4007 Broadway Rd., Bartlett, TN 38135', phone: '(901) 585-0944' };
var CSS = 'body{font:10.5pt/1.45 Arial,Helvetica,sans-serif;color:#111;margin:0;padding:36px 44px}h1{font-size:17pt;margin:4px 0 2px;text-align:center}h2{font-size:12pt;margin:14px 0 4px;border-bottom:1px solid #d1d5db;padding-bottom:2px}'
  + '.lh{text-align:center;font-size:9pt;color:#444;margin-bottom:6px}.sub{text-align:center;color:#444;font-size:9.5pt;margin-bottom:10px}table{border-collapse:collapse;width:100%;margin:4px 0 8px}td,th{border:1px solid #9ca3af;padding:5px 6px;vertical-align:top;text-align:left;font-size:9.5pt}'
  + 'th{background:#f3f4f6}.box{border:1.5px solid #333;padding:8px 10px;margin:8px 0;background:#fafafa}.tr{border:1px dashed #9ca3af;padding:7px 9px;margin:6px 0;color:#374151;font-size:9.5pt}.tr b{color:#111}'
  + '.sig td{border:none;padding:22px 8px 2px;vertical-align:bottom}.sig div{border-top:1px solid #333;padding-top:3px;font-size:8.5pt;color:#444}.ck{font-family:Arial;font-size:11pt}.ft{margin-top:14px;font-size:8pt;color:#666;text-align:right}ul{margin:2px 0 8px 18px;padding:0}li{margin:0 0 3px}@media print{body{padding:0}}';
function page(title, body, lang){ return '<!doctype html><html lang="' + (lang === 'es' ? 'es' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>' + CSS + '</style></head><body>' + headOf() + body + '</body></html>'; }
/* the GrayCo logo + company block: the CRM's own header (window._gcDocHeader, the same one quotes and papers use) comes in ctx.head;
   signs, container labels and the OSHA 300 / 300A get only a small logo line (the warning text / form layout stays as is) */
var CUR = { head: '', logo: '', small: false };
function headOf(){
  if (CUR.small) return '<div data-gc-logo="1" style="display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 6px;font:700 9pt Arial;color:#333">' + (CUR.logo ? '<img src="' + esc(CUR.logo) + '" alt="GrayCo" style="height:0.4in;width:auto">' : '') + '<span>' + CO.name + ' · ' + CO.phone + '</span></div>';
  return CUR.head || '<div class="lh" data-gc-logo="1">' + (CUR.logo ? '<img src="' + esc(CUR.logo) + '" alt="GrayCo" style="height:0.7in;width:auto;display:block;margin:0 auto 4px">' : '') + '<b>' + CO.name + '</b><br>' + CO.addr + ' · ' + CO.phone + '</div>';
}
function sigs(labels){ var h = '<table class="sig"><tr>'; labels.forEach(function(l, i){ if (i && i % 2 === 0) h += '</tr><tr>'; h += '<td style="width:50%"><div>' + esc(l) + '</div></td>'; }); return h + '</tr></table>'; }
function ul(a){ return '<ul>' + a.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
function info(rows){ return '<table>' + rows.map(function(r){ return '<tr><th style="width:34%">' + esc(r[0]) + '</th><td>' + (r[1] == null || r[1] === '' ? '&nbsp;' : esc(r[1])) + '</td></tr>'; }).join('') + '</table>'; }
function fmtD(d){ d = ymd(d); return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + '/' + d.slice(0, 4) : ''; }

/* the OSHA mandatory texts — WORD FOR WORD from the CFR; the Spanish is a reading translation only */
var HEPB_DECL = { en: 'I understand that due to my occupational exposure to blood or other potentially infectious materials I may be at risk of acquiring hepatitis B virus (HBV) infection. I have been given the opportunity to be vaccinated with hepatitis B vaccine, at no charge to myself. However, I decline hepatitis B vaccination at this time. I understand that by declining this vaccine, I continue to be at risk of acquiring hepatitis B, a serious disease. If in the future I continue to have occupational exposure to blood or other potentially infectious materials and I want to be vaccinated with hepatitis B vaccine, I can receive the vaccination series at no charge to me.',
  es: 'Entiendo que, debido a mi exposición en el trabajo a sangre u otros materiales potencialmente infecciosos, puedo estar en riesgo de contraer la infección por el virus de la hepatitis B (VHB). Se me ha dado la oportunidad de vacunarme contra la hepatitis B, sin costo para mí. Sin embargo, rechazo la vacuna contra la hepatitis B en este momento. Entiendo que al rechazar esta vacuna sigo en riesgo de contraer la hepatitis B, una enfermedad grave. Si en el futuro sigo teniendo exposición en el trabajo a sangre u otros materiales potencialmente infecciosos y quiero vacunarme contra la hepatitis B, puedo recibir la serie de vacunas sin costo para mí.',
  cite: '29 CFR 1910.1030 Appendix A — Hepatitis B Vaccine Declination (Mandatory)' };
var APX_D = { en: ['Respirators are an effective method of protection against designated hazards when properly selected and worn. Respirator use is encouraged, even when exposures are below the exposure limit, to provide an additional level of comfort and protection for workers. However, if a respirator is used improperly or not kept clean, the respirator itself can become a hazard to the worker. Sometimes, workers may wear respirators to avoid exposures to hazards, even if the amount of hazardous substance does not exceed the limits set by OSHA standards. If your employer provides respirators for your voluntary use, or if you provide your own respirator, you need to take certain precautions to be sure that the respirator itself does not present a hazard.',
    'You should do the following:',
    '1. Read and heed all instructions provided by the manufacturer on use, maintenance, cleaning and care, and warnings regarding the respirators limitations.',
    '2. Choose respirators certified for use to protect against the contaminant of concern. NIOSH, the National Institute for Occupational Safety and Health of the U.S. Department of Health and Human Services, certifies respirators. A label or statement of certification should appear on the respirator or respirator packaging. It will tell you what the respirator is designed for and how much it will protect you.',
    '3. Do not wear your respirator into atmospheres containing contaminants for which your respirator is not designed to protect against. For example, a respirator designed to filter dust particles will not protect you against gases, vapors, or very small solid particles of fumes or smoke.',
    '4. Keep track of your respirator so that you do not mistakenly use someone else\'s respirator.'],
  es: ['Los respiradores son un método eficaz de protección contra ciertos peligros cuando se escogen y se usan bien. Se recomienda usar respirador, aun cuando la exposición está por debajo del límite, para dar a los trabajadores más comodidad y protección. Sin embargo, si un respirador se usa mal o no se mantiene limpio, el propio respirador puede ser un peligro para el trabajador. A veces los trabajadores usan respiradores para evitar exposiciones aunque la cantidad de la sustancia peligrosa no pase los límites de las normas de OSHA. Si su empleador le da respiradores para uso voluntario, o si usted trae su propio respirador, debe tomar ciertas precauciones para que el respirador mismo no sea un peligro.',
    'Usted debe hacer lo siguiente:',
    '1. Leer y seguir todas las instrucciones del fabricante sobre el uso, mantenimiento, limpieza y cuidado, y las advertencias sobre los límites del respirador.',
    '2. Escoger respiradores certificados para proteger contra el contaminante que le preocupa. NIOSH, el Instituto Nacional para la Seguridad y Salud Ocupacional del Departamento de Salud y Servicios Humanos de EE. UU., certifica los respiradores. Debe haber una etiqueta o declaración de certificación en el respirador o en su empaque. Le dirá para qué está hecho el respirador y cuánto le protege.',
    '3. No usar su respirador en ambientes con contaminantes contra los que su respirador no está hecho para proteger. Por ejemplo, un respirador hecho para filtrar partículas de polvo no le protegerá contra gases, vapores o partículas sólidas muy pequeñas de humos.',
    '4. Llevar control de su respirador para no usar por error el respirador de otra persona.'],
  cite: '29 CFR 1910.134 Appendix D — Information for Employees Using Respirators When Not Required Under the Standard (Mandatory)' };
function mandatory(M, lang, pre){   /* English = the version that counts; Spanish shown below as a translation */
  var en = Array.isArray(M.en) ? M.en.map(function(x){ return '<p style="margin:0 0 6px">' + esc(x) + '</p>'; }).join('') : '<p style="margin:0">' + esc(M.en) + '</p>';
  var es = Array.isArray(M.es) ? M.es.map(function(x){ return '<p style="margin:0 0 6px">' + esc(x) + '</p>'; }).join('') : '<p style="margin:0">' + esc(M.es) + '</p>';
  return '<div class="box"><div style="font-size:8.5pt;color:#444;margin-bottom:4px">' + esc(M.cite) + (pre ? ' — ' + esc(pre) : '') + '</div>' + en + '</div>'
    + (lang === 'es' ? '<div class="tr"><b>Traducción al español (para leer; la versión en inglés de arriba es la que cuenta):</b>' + es + '</div>' : '');
}

var PAPERS = [
  { id: 'jha', who: 'field', title: T('Job Hazard Assessment (restoration)', 'Evaluación de Peligros del Trabajo (restauración)') },
  { id: 'ecard', who: 'field', title: T('Site Emergency Card', 'Tarjeta de Emergencia de la Obra') },
  { id: 'ppe_cert', who: 'office', title: T('Certification of Hazard Assessment — PPE (29 CFR 1910.132(d)(2))', 'Certificación de la Evaluación de Peligros — EPP (29 CFR 1910.132(d)(2))') },
  { id: 'resp_quest', who: 'field', title: T('Respirator medical evaluation — how to send the OSHA questionnaire (Appendix C)', 'Evaluación médica para respirador — cómo enviar el cuestionario de OSHA (Apéndice C)') },
  { id: 'apx_d', who: 'field', title: T('Voluntary respirator use — OSHA Appendix D receipt', 'Uso voluntario de respirador — recibo del Apéndice D de OSHA') },
  { id: 'fit', who: 'office', title: T('Respirator fit test record', 'Registro de la prueba de ajuste del respirador') },
  { id: 'bbp_ecp', who: 'office', title: T('Bloodborne Pathogens Exposure Control Plan (written)', 'Plan de Control de Exposición a Patógenos de la Sangre (escrito)') },
  { id: 'hepb', who: 'field', title: T('Hepatitis B vaccine — offer and declination', 'Vacuna contra la hepatitis B — oferta y rechazo') },
  { id: 'hazcom', who: 'office', title: T('Hazard Communication Program (written)', 'Programa de Comunicación de Peligros (escrito)') },
  { id: 'chemlist', who: 'office', title: T('Hazardous chemical list', 'Lista de químicos peligrosos') },
  { id: 'label', who: 'field', title: T('Secondary container label', 'Etiqueta para recipiente secundario') },
  { id: 'incident', who: 'field', title: T('Incident / near-miss report', 'Reporte de incidente / casi-accidente') },
  { id: 'osha300', who: 'priv', title: T('OSHA 300 Log (GrayCo working copy)', 'Registro OSHA 300 (copia de trabajo de GrayCo)') },
  { id: 'osha300a', who: 'priv', title: T('OSHA 300A Summary (GrayCo working copy)', 'Resumen OSHA 300A (copia de trabajo de GrayCo)') },
  { id: 'sign_ozone', who: 'field', title: T('Sign — OZONE: do not enter (EN / ES)', 'Letrero — OZONO: no entrar (EN / ES)') },
  { id: 'sign_lead', who: 'field', title: T('Sign — Lead work area: no eating, drinking or smoking (EN / ES)', 'Letrero — Área de trabajo con plomo: no comer, beber ni fumar (EN / ES)') },
  { id: 'signin', who: 'field', title: T('Training sign-in sheet', 'Hoja de asistencia a la capacitación') },
  { id: 'sub_ack', who: 'subs', title: T('Subcontractor Restoration Safety Acknowledgment', 'Acuse de Seguridad en Restauración para Subcontratistas') },
  { id: 'ack', who: 'field', title: T('Employee acknowledgment — Restoration Safety Program', 'Acuse de recibo del empleado — Programa de Seguridad en Restauración') }
];
function paperTitle(id, lang){ var p = PAPERS.filter(function(x){ return x.id === id; })[0]; return p ? L(p.title, lang) : id; }

function sign(head, lines1, es1, tone){
  var band = { danger: '#C8102E', warning: '#F47B20' }[tone] || '#C8102E', ink = tone === 'warning' ? '#000' : '#fff';
  return '<div style="border:4px solid #111;margin:0 auto;max-width:7.2in;text-align:center;font-family:Arial,Helvetica,sans-serif">'
    + '<div style="background:' + band + ';color:' + ink + ';font:900 64pt/1.1 Arial;padding:14px 6px">' + esc(head) + '</div>'
    + lines1.map(function(t, i){ return '<div style="font:900 ' + (i === 0 ? 34 : 24) + 'pt/1.2 Arial;padding:8px 10px">' + esc(t) + '</div>'; }).join('')
    + '<div style="border-top:3px solid #111;margin-top:8px"></div>'
    + es1.map(function(t, i){ return '<div style="font:900 ' + (i === 0 ? 30 : 21) + 'pt/1.2 Arial;padding:6px 10px">' + esc(t) + '</div>'; }).join('')
    + '<div style="background:#1f2937;color:#fff;font:700 13pt Arial;padding:8px;margin-top:10px">' + CO.name + '  |  ' + CO.phone + '</div></div>';   /* the small logo line sits above the sign (headOf) */
}

/* paper(id, lang, ctx) → the full HTML page.  ctx = { job: { name, address }, jha, ecard, person, signer, date, materials: [], material, sub, course, rows, cases, year, coordinator } */
function paper(id, lang, ctx){
  CUR = { head: s(obj(ctx).head), logo: s(obj(ctx).logo), small: /^(sign_|label$|osha300)/.test(s(id)) };
  lang = lang === 'es' ? 'es' : 'en'; ctx = obj(ctx); var es = lang === 'es', tl = paperTitle(id, lang), job = obj(ctx.job), b = '';
  var ttl = function(t, sub){ return '<h1>' + esc(t) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : ''); };
  if (id === 'jha') {
    var j = obj(ctx.jha), a = obj(j.a);
    b += ttl(tl, es ? 'El líder del trabajo la llena antes de que empiece cualquier cuadrilla y la guarda en el expediente del trabajo. Se repite si cambian las condiciones.' : 'The job lead fills it in before any crew starts work and saves it in the job file. Redo it if conditions change.');
    b += info([[es ? 'Trabajo / dirección' : 'Job name / address', [job.name, job.address].filter(Boolean).join(' — ')], [es ? 'Fecha' : 'Date', fmtD(j.at)], [es ? 'Evaluado por' : 'Assessed by', obj(j.sig).name || ''], [es ? 'Versión' : 'Version', j.v ? 'v' + j.v : '']]);
    JHA.forEach(function(g){
      b += '<h2>' + esc(L(g.t, lang)) + '</h2><table>';
      g.items.forEach(function(i){ var k = i[2] || 'check', v = a[i[0]];
        var val = k === 'check' ? '<span class="ck">' + (v ? '☑' : '☐') + '</span>' : k === 'cat' ? ['1', '2', '3'].map(function(c){ return (s(v) === c ? '◉ ' : '○ ') + c; }).join('   ') : esc(s(v) || (k === 'year' && j.at ? (es ? 'no se sabe' : 'unknown') : ''));
        b += '<tr><td style="width:6%;text-align:center">' + (k === 'check' ? val : '') + '</td><td>' + esc(L(i[1], lang)) + (k !== 'check' ? ': <b>' + val + '</b>' : '') + '</td></tr>'; });
      b += '</table>';
    });
    if (+a.year && +a.year < 1978) b += '<div class="box">' + (es ? 'Construido antes de 1978: trate la pintura como plomo a menos que se haya probado.' : 'Built before 1978: treat paint as lead unless tested.') + '</div>';
    if (!+a.year || +a.year < 1981) b += '<div class="box">' + (es ? 'Construido antes de 1981 o año desconocido: pruebe los materiales sospechosos de asbesto antes de tocarlos.' : 'Built before 1981 or unknown: test suspect materials for asbestos before disturbing.') + '</div>';
    b += '<h2>' + (es ? 'Controles escogidos (jerarquía: eliminar, sustituir, ingeniería, administrativos, EPP)' : 'Controls chosen (hierarchy: remove the hazard, substitute, engineering, administrative, then PPE)') + '</h2><div class="box" style="min-height:48px">' + esc(j.controls || '') + '</div>';
    var lv = PPE_LEVELS.filter(function(x){ return x[0] === j.ppe; })[0];
    b += info([[es ? 'Nivel de EPP para este trabajo' : 'PPE level for this job', lv ? L(lv[1], lang) + (j.ppeNote ? ' — ' + j.ppeNote : '') : ''], [es ? 'Firma del líder del trabajo' : 'Job lead signature', obj(j.sig).name ? '✍ ' + obj(j.sig).name + ' · ' + fmtD(obj(j.sig).at) + ' ' + s(obj(j.sig).at).slice(11, 16) : '']]);
    if (!obj(j.sig).name) b += sigs([es ? 'Firma del líder del trabajo' : 'Job lead signature', es ? 'Fecha' : 'Date']);
  }
  else if (id === 'ecard') {
    var e = obj(ctx.ecard);
    b += ttl(tl, es ? 'Llame al 911 en una emergencia. Dé la dirección de la obra.' : 'Call 911 in an emergency. Give the site address.');
    b += '<table style="font-size:13pt">' + [[es ? 'Dirección de la obra' : 'Site address', e.address || job.address], [es ? 'Salida 1' : 'Exit 1', e.exit1], [es ? 'Salida 2' : 'Exit 2', e.exit2], [es ? 'Punto de reunión' : 'Meeting point', e.meet], [es ? 'Hospital más cercano' : 'Nearest hospital', e.hospital], [es ? 'Dirección / teléfono del hospital' : 'Hospital address / phone', e.hospitalAddr], [es ? 'Líder del trabajo (celular)' : 'Job lead (cell)', e.lead], [es ? 'Coordinador de Seguridad' : 'Safety Coordinator', ctx.coordinator || (es ? 'no asignado — llame a la oficina' : 'not set — call the office') ], [es ? 'Oficina' : 'Office', CO.phone]].map(function(r){ return '<tr><th style="width:36%;font-size:12pt">' + esc(r[0]) + '</th><td style="font-size:13pt"><b>' + esc(r[1] || '') + '</b></td></tr>'; }).join('') + '</table>';
    b += ul(es ? ['Cada camión: botiquín, botella lavaojos y extintor ABC.', 'Fuego: saque a todos, llame al 911; solo apague un fuego pequeño con una salida libre detrás.', 'Personas que amenazan: váyase, llame al 911 si hace falta, repórtelo a la oficina.'] : ['Every truck: first aid kit, eyewash bottle and ABC fire extinguisher.', 'Fire: get everyone out, call 911; only fight a small fire with a clear exit behind you.', 'Threatening people: leave, call 911 if needed, report it to the office.']);
  }
  else if (id === 'ppe_cert') {
    var c = obj(ctx.cert);
    b += ttl(tl, es ? 'Este documento es una certificación de la evaluación de peligros.' : 'This document is a certification of hazard assessment.');
    b += '<div class="box">' + (es ? 'Certifico que se hizo la evaluación de peligros del lugar de trabajo nombrado abajo para escoger el equipo de protección personal (EPP), como pide 29 CFR 1910.132(d). El EPP escogido es el de la Guía para escoger el EPP del Programa de Seguridad en Restauración de GrayCo; el líder del trabajo agrega más cuando la evaluación de peligros del trabajo lo pide.' : 'I certify that the workplace hazard assessment named below was performed to select personal protective equipment (PPE), as required by 29 CFR 1910.132(d). The PPE selected is the PPE selection guide of the GrayCo Restoration Safety Program; the job lead adds more when the job hazard assessment calls for it.') + '</div>';
    b += info([[es ? 'Lugar de trabajo evaluado' : 'Workplace evaluated', c.workplace || (es ? 'Trabajos de restauración de GrayCo (agua, moho, fuego y humo, aguas negras, tormenta) en TN, MS y AR, y los camiones' : 'GrayCo restoration jobs (water, mold, fire and smoke, sewage, storm) in TN, MS and AR, and the trucks')], [es ? 'Persona que certifica' : 'Person certifying', c.by || ''], [es ? 'Fecha(s) de la evaluación' : 'Date(s) of the hazard assessment', c.dates || '']]);
    b += '<h2>' + (es ? 'Peligros y EPP escogido' : 'Hazards and PPE selected') + '</h2><table><tr><th>' + (es ? 'Trabajo' : 'Work') + '</th><th>' + (es ? 'EPP mínimo' : 'Minimum PPE') + '</th></tr>';
    var g = L(PROGRAM.parts[2].body, lang).split('\n').filter(function(x){ return /^\| /.test(x) && !/^\| (Work|Trabajo) \|/.test(x); });
    g.forEach(function(r){ var cells = r.replace(/^\||\|$/g, '').split('|').map(function(x){ return esc(x.trim()); }); b += '<tr><td>' + cells[0] + '</td><td>' + cells[1] + '</td></tr>'; });
    b += '</table>' + sigs([es ? 'Persona que certifica — nombre y firma' : 'Person certifying — name and signature', es ? 'Fecha' : 'Date']);
  }
  else if (id === 'resp_quest') {
    b += ttl(tl, '29 CFR 1910.134(e) · Appendix C');
    b += '<div class="box"><b>' + (es ? 'Para el empleado (texto del Apéndice C, en inglés):' : 'To the employee (Appendix C wording):') + '</b><p>"Your employer must allow you to answer this questionnaire during normal working hours, or at a time and place that is convenient to you. To maintain your confidentiality, your employer or supervisor must not look at or review your answers, and your employer must tell you how to deliver or send this questionnaire to the health care professional who will review it."</p></div>';
    if (es) b += '<div class="tr"><b>Traducción:</b> Su empleador debe permitirle contestar este cuestionario en horas normales de trabajo, o a una hora y en un lugar que le convenga. Para proteger su privacidad, su empleador o supervisor no debe ver ni revisar sus respuestas, y su empleador debe decirle cómo entregar o enviar este cuestionario al profesional de salud que lo va a revisar.</div>';
    b += '<h2>' + (es ? 'Cómo funciona en GrayCo' : 'How it works at GrayCo') + '</h2>' + ul(es ? ['Use el formulario oficial de OSHA (1910.134 Apéndice C), en blanco, de osha.gov. El CRM <b>no</b> guarda sus respuestas.', 'Contéstelo en horas de trabajo y entréguelo o envíelo directamente al profesional de salud con licencia nombrado abajo — no a su supervisor ni a la oficina.', 'GrayCo paga la evaluación.', 'GrayCo recibe solo la recomendación escrita del profesional (si puede usar el respirador, límites, seguimiento). Se guarda como registro médico confidencial en el CRM (solo usted, los administradores y la Gerente de Oficina), nunca en el expediente de personal.', 'Después de la autorización: prueba de ajuste (cada 12 meses).'] : ['Use OSHA\'s official form (1910.134 Appendix C), blank, from osha.gov. The CRM does <b>not</b> store your answers.', 'Answer it during work hours and hand or send it straight to the licensed health care professional named below — not to your supervisor or the office.', 'GrayCo pays for the evaluation.', 'GrayCo receives only the provider\'s written recommendation (whether you can wear the respirator, any limits, follow-up). It is kept as a confidential medical record in the CRM (only you, the admins and the Office Manager), never in the personnel file.', 'After clearance: the fit test (every 12 months).']);
    b += info([[es ? 'Empleado' : 'Employee', s(ctx.person)], [es ? 'Profesional de salud / clínica' : 'Health care professional / clinic', s(ctx.clinic)], [es ? 'Cómo enviarlo' : 'How to send it', s(ctx.how)], [es ? 'Formulario oficial' : 'Official form', 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.134AppC']]);
  }
  else if (id === 'apx_d') {
    b += ttl(tl, es ? 'Para quien usa una N95 u otro respirador cuando no es obligatorio.' : 'For anyone who wears an N95 or other respirator when it is not required.');
    b += mandatory(APX_D, lang);
    b += '<p>' + (es ? 'Recibí y leí el Apéndice D de OSHA (texto en inglés de arriba).' : 'I received and read OSHA Appendix D (above).') + '</p>';
    var sd = obj(ctx.sig);
    b += sd.name ? info([[es ? 'Firmado' : 'Signed', '✍ ' + sd.name + ' · ' + fmtD(sd.at)]]) : sigs([es ? 'Nombre del empleado' : 'Employee print', es ? 'Fecha' : 'Date', es ? 'Firma del empleado' : 'Employee signature']);
  }
  else if (id === 'fit') {
    var f = obj(ctx.fit);
    b += ttl(tl, es ? 'Confidencial — registro del programa de protección respiratoria. Prueba nueva cada 12 meses y cuando cambia la marca, el modelo o la talla.' : 'Respiratory protection program record. New test every 12 months and whenever the make, model or size changes.');
    b += info([[es ? 'Empleado' : 'Employee', f.person], [es ? 'Marca' : 'Make', f.make], [es ? 'Modelo' : 'Model', f.model], [es ? 'Talla' : 'Size', f.size], [es ? 'Método (cualitativo / cuantitativo)' : 'Method (qualitative / quantitative)', f.method], [es ? 'Fecha de la prueba' : 'Test date', fmtD(f.date)], [es ? 'Resultado' : 'Result', f.result], [es ? 'Próxima prueba (12 meses)' : 'Next test due (12 months)', fmtD(f.date ? addMonths(f.date, 12) : '')], [es ? 'Autorización médica vigente' : 'Medical clearance current', f.cleared]]);
    b += sigs([es ? 'Persona que hizo la prueba' : 'Fit tester', es ? 'Empleado' : 'Employee']);
  }
  else if (id === 'bbp_ecp') {
    b += ttl(tl, '29 CFR 1910.1030(c) · ' + (es ? 'se revisa y actualiza por lo menos cada año' : 'reviewed and updated at least every year'));
    b += '<h2>' + (es ? '1. Determinación de exposición' : '1. Exposure determination') + '</h2><p>' + (es ? 'Trabajos en los que se puede esperar razonablemente contacto con sangre u otros materiales potencialmente infecciosos (OPIM): aguas negras / agua de Categoría 3, limpieza de trauma, escenas de crimen y muerte no atendida, riesgos biológicos, agujas y objetos punzantes en los escombros. Puestos: técnicos de mitigación y restauración, líderes de cuadrilla, supervisores y PM de restauración que entran a esas zonas.' : 'Jobs where contact with blood or other potentially infectious materials (OPIM) can reasonably be expected: sewage / Category 3 water, trauma cleanup, crime scene and unattended death, biohazard, needles and sharps in debris. Positions: mitigation and restoration technicians, crew leads, supervisors and restoration PMs who enter those areas.') + '</p>';
    b += '<h2>' + (es ? '2. Cómo prevenimos la exposición' : '2. How we prevent exposure') + '</h2>' + ul(es ? ['Precauciones universales: toda sangre y fluido corporal se trata como infeccioso.', 'EPP de Categoría 3 de la Guía de EPP (overol impermeable con capucha, nitrilo debajo de guantes gruesos, botas de hule, goggles o cara completa P100).', 'Objetos punzantes: pinzas y contenedor resistente a perforaciones, etiquetado y que no gotee — nunca con las manos.', 'No comer, beber ni fumar en la zona de trabajo; lavarse manos y cara antes de los descansos.', 'EPP y desechos contaminados embolsados en la obra; desechos biológicos con etiqueta rojo-anaranjada o bolsa roja.'] : ['Universal precautions: all blood and body fluids are treated as infectious.', 'The Category 3 PPE from the PPE selection guide (waterproof hooded coveralls, nitrile under heavy gloves, rubber boots, goggles or full-face P100).', 'Sharps: tongs and a puncture-resistant, labeled, leak-proof container — never bare hands.', 'No eating, drinking or smoking in the work zone; wash hands and face before breaks.', 'Contaminated PPE and waste bagged on site; biohazard waste with the orange-red label or a red bag.']);
    b += '<h2>' + (es ? '3. Vacuna contra la hepatitis B' : '3. Hepatitis B vaccination') + '</h2><p>' + (es ? 'Se ofrece sin costo dentro de 10 días hábiles después de la asignación inicial. Quien la rechaza firma la declaración obligatoria del Apéndice A y puede cambiar de opinión después. El CRM cuenta los 10 días hábiles desde que la persona queda asignada a un trabajo de Categoría 3 / trauma y avisa a la oficina.' : 'Offered at no cost within 10 working days of initial assignment. A worker who declines signs the mandatory Appendix A statement and can change their mind later. The CRM counts the 10 working days from the person\'s first assignment to a Category 3 / trauma job and tells the office.') + '</p>';
    b += '<h2>' + (es ? '4. Después de una exposición' : '4. After an exposure') + '</h2><p>' + (es ? 'Lavar de inmediato, reportar al líder del trabajo el mismo día (🦺 Reportar un incidente), evaluación médica confidencial y seguimiento pagados por GrayCo.' : 'Wash right away, report to the job lead the same day (🦺 Report an incident), confidential medical evaluation and follow-up paid by GrayCo.') + '</p>';
    b += '<h2>' + (es ? '5. Capacitación y registros' : '5. Training and records') + '</h2><p>' + (es ? 'Capacitación antes de la asignación y cada año (curso del Programa de Seguridad en Restauración, parte 6). Los registros médicos (vacuna, rechazo, evaluaciones) son confidenciales: tabla médica privada del CRM, nunca el expediente de personal.' : 'Training before assignment and every year (Restoration Safety Program course, part 6). Medical records (vaccination, declination, evaluations) are confidential: the CRM\'s private medical table, never the personnel file.') + '</p>';
    b += info([[es ? 'Revisado por' : 'Reviewed by', ''], [es ? 'Fecha de la revisión anual' : 'Yearly review date', '']]);
  }
  else if (id === 'hepb') {
    b += ttl(tl, '29 CFR 1910.1030(f)');
    b += info([[es ? 'Empleado' : 'Employee', s(ctx.person)], [es ? 'Fecha de asignación a trabajo de Categoría 3 / trauma' : 'Date assigned to Category 3 / trauma work', fmtD(ctx.assigned)], [es ? 'Ofrecer a más tardar (10 días hábiles)' : 'Offer by (10 working days)', fmtD(ctx.assigned ? hepbDue(ctx.assigned) : '')], [es ? 'Fecha de la oferta' : 'Date offered', fmtD(ctx.offered)]]);
    b += '<h2>' + (es ? 'A. Acepto la vacuna' : 'A. I accept the vaccine') + '</h2><p>' + (es ? 'Quiero recibir la serie de vacunas contra la hepatitis B sin costo para mí.' : 'I want to receive the hepatitis B vaccination series at no cost to me.') + '</p>';
    b += '<h2>' + (es ? 'B. Rechazo la vacuna — declaración obligatoria' : 'B. I decline — mandatory declination statement') + '</h2>' + mandatory(HEPB_DECL, lang);
    var hs = obj(ctx.sig);
    b += hs.name ? info([[es ? 'Decisión' : 'Choice', hs.choice === 'accept' ? (es ? 'A. Acepta' : 'A. Accepts') : (es ? 'B. Rechaza' : 'B. Declines')], [es ? 'Firmado' : 'Signed', '✍ ' + hs.name + ' · ' + fmtD(hs.at)]]) : sigs([es ? 'Nombre del empleado' : 'Employee print', es ? 'Fecha' : 'Date', es ? 'Firma del empleado' : 'Employee signature', es ? 'Marque A o B' : 'Circle A or B']);
    b += '<p style="font-size:8.5pt;color:#555">' + (es ? 'Registro médico confidencial: se guarda aparte del expediente de personal.' : 'Confidential medical record: kept separate from the personnel file.') + '</p>';
  }
  else if (id === 'hazcom') {
    b += ttl(tl, '29 CFR 1910.1200(e)');
    b += ul(es ? ['<b>Lista de químicos:</b> todo químico peligroso que usamos está en la lista (🧪 Materiales y SDS del CRM). Los productos nuevos se agregan antes del primer uso.', '<b>SDS:</b> una SDS vigente de cada producto en el CRM, que se abre desde un teléfono o la tableta del camión en cada turno. Los subcontratistas entregan al líder del trabajo las SDS de lo que traen.', '<b>Etiquetas:</b> todo recipiente lleva etiqueta, también las botellas atomizadoras llenadas de un galón (etiqueta para recipiente secundario del CRM). Use solo la dilución de la etiqueta.', '<b>Capacitación:</b> antes del primer uso y cada vez que llega un peligro nuevo (curso del programa, parte 5).', '<b>Nunca mezcle químicos</b>, y nunca mezcle cloro con amoníaco o con ácidos.', '<b>Tareas no rutinarias</b> y clientes / otros contratistas en la obra: el líder del trabajo les dice qué productos se usan y dónde está la SDS.'] : ['<b>Chemical list:</b> every hazardous chemical we use is on the list (the CRM\'s 🧪 Materials & SDS). New products are added before first use.', '<b>SDS:</b> a current SDS for every product in the CRM, opened from a phone or the truck\'s tablet on every shift. Subcontractors give the job lead the SDSs for what they bring.', '<b>Labels:</b> every container is labeled, including spray bottles filled from a jug (the CRM\'s secondary container label). Use only the label dilution.', '<b>Training:</b> before first use and whenever a new hazard comes in (program course, part 5).', '<b>Never mix chemicals</b>, and never mix bleach with ammonia or acids.', '<b>Non-routine tasks</b> and customers / other contractors on site: the job lead tells them which products are in use and where the SDS is.']);
    b += info([[es ? 'Responsable del programa' : 'Program kept by', ctx.coordinator || (es ? 'Coordinador de Seguridad (no asignado)' : 'Safety Coordinator (not set)')], [es ? 'Revisado' : 'Reviewed', '']]);
  }
  else if (id === 'chemlist') {
    b += ttl(tl, es ? 'De la biblioteca 🧪 Materiales y SDS del CRM' : 'From the CRM\'s 🧪 Materials & SDS library');
    var ms = arr(ctx.materials);
    b += '<table><tr><th>' + (es ? 'Producto / clase' : 'Product / class') + '</th><th>' + (es ? 'Para qué' : 'Used for') + '</th><th>' + (es ? 'Peligros típicos' : 'Typical hazards') + '</th><th>SDS</th></tr>' + (ms.length ? ms.map(function(m){ return '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.use) + '</td><td>' + esc(m.hazards) + '</td><td>' + (m.sds ? '✓' : '<b>' + (es ? 'falta' : 'missing') + '</b>') + '</td></tr>'; }).join('') : '<tr><td colspan="4">' + (es ? 'Sin productos en la lista todavía.' : 'No products on the list yet.') + '</td></tr>') + '</table>';
  }
  else if (id === 'label') {
    var m = obj(ctx.material);
    b += '<div style="border:3px solid #111;padding:12px;max-width:5in;margin:0 auto"><div style="font:900 20pt Arial">' + esc(m.name || '____________________') + '</div>'
      + '<div style="font:900 16pt Arial;color:#b91c1c;margin:4px 0">' + esc(m.signal || (es ? 'PELIGRO / ADVERTENCIA: ________' : 'DANGER / WARNING: ________')) + '</div>'
      + '<div><b>' + (es ? 'Peligros' : 'Hazards') + ':</b> ' + esc(m.hazards || '') + '</div><div><b>' + (es ? 'EPP' : 'PPE') + ':</b> ' + esc(m.ppe || '') + '</div><div><b>' + (es ? 'Precauciones' : 'Precautions') + ':</b> ' + esc(m.dont || '') + '</div>'
      + '<div><b>' + (es ? 'Dilución' : 'Dilution') + ':</b> ' + esc(m.dilution || '________') + '</div><div><b>' + (es ? 'Proveedor' : 'Supplier') + ':</b> ' + esc(m.maker || '________') + '</div>'
      + '<div style="font-size:8.5pt;margin-top:6px">' + (es ? 'Vea la SDS y la etiqueta original del fabricante. Pictogramas: copie los de la etiqueta original.' : 'See the SDS and the maker\'s original label. Pictograms: copy those on the original label.') + '</div></div>';
  }
  else if (id === 'incident') {
    var r = obj(ctx.incident);
    b += ttl(tl, es ? 'El mismo día al líder del trabajo; al Coordinador de Seguridad antes de terminar el turno. Llame al 911 primero en una emergencia.' : 'The same day to the job lead; to the Safety Coordinator before the end of the shift. Call 911 first in an emergency.');
    b += info([[es ? 'Trabajo' : 'Job', job.name], [es ? 'Fecha / hora' : 'Date / time', fmtD(r.date) + ' ' + s(r.time)], [es ? 'Tipo' : 'Type', r.type], [es ? 'Qué pasó' : 'What happened', r.what], [es ? 'Reportado por' : 'Reported by', r.by]]);
    b += '<h2>' + (es ? 'Eventos graves (llame de inmediato)' : 'Severe events (call right away)') + '</h2>' + ul(SEVERE.map(function(x){ return (obj(r.severe)[x[0]] ? '☑ ' : '☐ ') + esc(L(x[1], lang)) + ' — ' + (es ? 'reportar a OSHA/TOSHA en ' : 'report to OSHA/TOSHA within ') + x[2] + (es ? ' horas' : ' hours'); }));
    b += '<h2>' + (es ? 'Investigación (dentro de 24 horas)' : 'Investigation (within 24 hours)') + '</h2>' + info([[es ? 'Causa principal' : 'Root cause', r.cause], [es ? 'Solución' : 'Fix', r.fix]]);
    b += sigs([es ? 'Persona que reporta' : 'Person reporting', es ? 'Líder del trabajo' : 'Job lead', es ? 'Coordinador de Seguridad' : 'Safety Coordinator', es ? 'Fecha' : 'Date']);
  }
  else if (id === 'osha300') {
    b += ttl(tl + ' — ' + s(ctx.year), es ? 'Copia de trabajo con las columnas del formulario de OSHA. Use el formulario oficial de osha.gov para el registro. Casos de privacidad: escriba "caso de privacidad" en lugar del nombre.' : 'Working copy in the columns of OSHA\'s form. Use the official form from osha.gov for the record. Privacy cases: write "privacy case" instead of the name.');
    b += '<table><tr><th>(A) Case</th><th>(B) Employee</th><th>(C) Job title</th><th>(D) Date</th><th>(E) Where</th><th>(F) Describe</th><th>G</th><th>H</th><th>I</th><th>J</th><th>(K) Days away</th><th>(L) Restricted</th></tr>'
      + arr(ctx.cases).filter(function(x){ return recordable(x.outcome) && s(x.date).slice(0, 4) === String(ctx.year); }).map(function(x, i){ var k = classify(x.outcome); return '<tr><td>' + (i + 1) + '</td><td>' + esc(x.privacy ? 'Privacy case' : x.name) + '</td><td>' + esc(x.title) + '</td><td>' + fmtD(x.date) + '</td><td>' + esc(x.where) + '</td><td>' + esc(x.describe) + '</td>' + ['G', 'H', 'I', 'J'].map(function(c){ return '<td>' + (k === c ? '✓' : '') + '</td>'; }).join('') + '<td>' + esc(obj(x.outcome).daysAway || '') + '</td><td>' + esc(obj(x.outcome).daysRestricted || '') + '</td></tr>'; }).join('') + '</table>';
  }
  else if (id === 'osha300a') {
    var t = summary300A(ctx.cases, ctx.year);
    b += ttl(tl + ' — ' + s(ctx.year), es ? 'Lo certifica y firma un dueño. Se publica en la oficina del 1 de febrero al 30 de abril. Use el formulario oficial de osha.gov.' : 'Certified and signed by an owner. Posted at the office February 1 to April 30. Use the official form from osha.gov.');
    b += info([[es ? 'Total de casos' : 'Total cases', t.cases], ['(G) ' + (es ? 'Muertes' : 'Deaths'), t.G], ['(H) ' + (es ? 'Casos con días sin trabajar' : 'Days-away cases'), t.H], ['(I) ' + (es ? 'Restringido / cambio de puesto' : 'Job transfer or restriction'), t.I], ['(J) ' + (es ? 'Otros casos registrables' : 'Other recordable cases'), t.J], ['(K) ' + (es ? 'Días sin trabajar' : 'Days away'), t.daysAway], ['(L) ' + (es ? 'Días restringido' : 'Days of restriction / transfer'), t.daysRestricted]]);
    b += sigs([es ? 'Dueño que certifica — firma' : 'Owner certifying — signature', es ? 'Fecha' : 'Date']);
  }
  else if (id === 'sign_ozone') b += sign('DANGER', ['OZONE TREATMENT IN PROGRESS', 'DO NOT ENTER', 'NO PEOPLE, PETS OR PLANTS', 'Ozone harms the lungs. The space is aired out before re-entry.'], ['PELIGRO – TRATAMIENTO CON OZONO', 'NO ENTRAR • NI PERSONAS, NI MASCOTAS, NI PLANTAS', 'El ozono daña los pulmones. Se ventila el espacio antes de volver a entrar.'], 'danger')
    + '<div style="max-width:7.2in;margin:10px auto;font:12pt Arial">Started / Empezó: ____________ &nbsp; Re-entry after / Entrar después de: ____________ &nbsp; Tech / Técnico: ____________</div>';
  else if (id === 'sign_lead') b += sign('WARNING', ['LEAD WORK AREA', 'NO EATING, DRINKING OR SMOKING', 'AUTHORIZED WORKERS ONLY'], ['ADVERTENCIA – ÁREA DE TRABAJO CON PLOMO', 'NO COMER, BEBER NI FUMAR', 'SOLO TRABAJADORES AUTORIZADOS'], 'warning');
  else if (id === 'signin') {
    b += ttl(tl);
    b += info([[es ? 'Capacitación / tema' : 'Training / topic', s(ctx.course)], [es ? 'Instructor' : 'Trainer', s(ctx.trainer)], [es ? 'Fecha' : 'Date', fmtD(ctx.date)], [es ? 'Lugar' : 'Location', s(ctx.where)], [es ? 'Duración' : 'Length', '']]);
    b += '<table><tr><th style="width:5%">#</th><th>' + (es ? 'Nombre (letra de molde)' : 'Printed name') + '</th><th>' + (es ? 'Puesto / empresa' : 'Position / company') + '</th><th>' + (es ? 'Firma' : 'Signature') + '</th></tr>' + Array.apply(null, Array(18)).map(function(_, i){ return '<tr><td>' + (i + 1) + '</td><td style="height:22px"></td><td></td><td></td></tr>'; }).join('') + '</table>' + sigs([es ? 'Firma del instructor' : 'Trainer signature', es ? 'Fecha' : 'Date']);
  }
  else if (id === 'sub_ack') {
    b += ttl(tl, es ? 'Léalo y fírmelo antes del primer día en una obra de restauración de GrayCo.' : 'Read and sign before the first day on a GrayCo restoration site.');
    b += info([[es ? 'Subcontratista' : 'Subcontractor', s(ctx.sub)], [es ? 'Trabajo' : 'Job', [job.name, job.address].filter(Boolean).join(' — ')]]);
    b += ul(es ? ['Cumplimos el Programa de Seguridad en Restauración de GrayCo y OSHA en las obras de GrayCo.', 'Traemos nuestra propia gente capacitada y certificada (respiradores: autorización médica y prueba de ajuste; plomo / asbesto: certificados).', 'Entregamos al líder del trabajo las SDS de todo químico que traemos.', 'Cualquier trabajador puede detener un trabajo que no es seguro; reportamos toda lesión, exposición, casi-accidente y peligro al líder del trabajo el mismo día.', 'Seguimos la evaluación de peligros del trabajo, el nivel de EPP y los letreros (ozono, plomo) de la obra.'] : ['We follow the GrayCo Restoration Safety Program and OSHA on GrayCo sites.', 'We bring our own trained and certified people (respirators: medical clearance and fit test; lead / asbestos: certified).', 'We give the job lead the SDSs for any chemicals we bring.', 'Any worker may stop unsafe work; we report every injury, exposure, near miss and hazard to the job lead the same day.', 'We follow the job hazard assessment, the PPE level and the site\'s signs (ozone, lead).']);
    var ss = obj(ctx.sig); b += ss.name ? info([[es ? 'Firmado' : 'Signed', '✍ ' + ss.name + (ss.signer ? ' (' + ss.signer + ')' : '') + ' · ' + fmtD(ss.at)]]) : sigs([es ? 'Nombre y puesto' : 'Name and title', es ? 'Fecha' : 'Date', es ? 'Firma' : 'Signature', es ? 'Líder del trabajo de GrayCo' : 'GrayCo job lead']);
  }
  else if (id === 'ack') {
    b += ttl(tl);
    b += '<div class="box">' + esc(L(ACK_TEXT, lang)) + '</div>';
    var ks = obj(ctx.sig), tr = obj(ctx.trainer);
    b += info([[es ? 'Empleado (nombre)' : 'Employee print', ks.name || ''], [es ? 'Fecha' : 'Date', fmtD(ks.at)], [es ? 'Firma del empleado' : 'Employee signature', ks.name ? '✍ ' + ks.name : ''], [es ? 'Instructor (nombre)' : 'Trainer print', tr.name || ''], [es ? 'Fecha' : 'Date', fmtD(tr.at)], [es ? 'Firma del instructor' : 'Trainer signature', tr.name ? '✍ ' + tr.name : '']]);
  }
  else return '';
  b += '<div class="ft">' + esc(tl) + ' · GrayCo Restoration Safety Program (12/10/2026)' + (es ? ' · Traducción al español — la versión en inglés es la que cuenta' : '') + '</div>';
  return page(tl, b, lang);
}

var API = { s: s, L: L, UI: UI, FILES: FILES, COURSES: COURSES, PROGRAM: PROGRAM, HST: HST, courses: courses, courseIn: courseIn, HQ: HQ, ACK_TEXT: ACK_TEXT,
  JHA: JHA, PPE_LEVELS: PPE_LEVELS, jhaItems: jhaItems, jhaComplete: jhaComplete, latest: latest,
  words: words, facts: facts, RULES: RULES, MODES: MODES, MODE_T: MODE_T, modeOf: modeOf, gateOf: gateOf, sweep: sweep, JOB_RULES: JOB_RULES, fillOf: fillOf, FILLS: FILLS, FILL_T: FILL_T, DAILY: DAILY, dailyComplete: dailyComplete, isWorkday: isWorkday, prevWorkday: prevWorkday, scopeOf: scopeOf, askToOf: askToOf, jobScope: jobScope, SCOPES: SCOPES, SCOPE_T: SCOPE_T, ASK_TO: ASK_TO, ASK_T: ASK_T, JHA_QUICK: JHA_QUICK, workDaysBetween: workDaysBetween, WHO: WHO, ruleOn: ruleOn, evaluate: evaluate,
  addDays: addDays, addWorkingDays: addWorkingDays, hepbDue: hepbDue, addMonths: addMonths, refreshDue: refreshDue, postWindow: postWindow, keepUntil: keepUntil,
  OUTCOMES: OUTCOMES, SEVERE: SEVERE, recordable: recordable, severe: severe, classify: classify, summary300A: summary300A,
  HEPB_DECL: HEPB_DECL, APX_D: APX_D, PAPERS: PAPERS, paperTitle: paperTitle, paper: paper, CO: CO };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root._gcSafetyCore = API;
})(typeof window !== 'undefined' ? window : null);
