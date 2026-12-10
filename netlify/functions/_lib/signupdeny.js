/* ============================================================================
   GrayCo — ✕ DENY A SUB SIGN-UP, WITH A REASON.   netlify/functions/_lib/signupdeny.js   (patch DENYREASON)

   Owner 12/10 (a sub sign-up on ✅ Approvals, "✕ Deny sign-up"): "if i deny i need to tell them a reason and email that deny with why,
   sometimes ill just deny sometimes they have wrong info etc, i also need to see the pdf documents they are giving me here too".

   Three ways to deny (the CRM's in-page panel → portal-access.js s-bids-approve { approve: false, deny: {…} }):
     plain — "Just deny": a short, polite "your sign-up was not approved" e-mail;
     fix   — "Deny — wrong / missing info": the reasons picked (COI, workers' comp, W-9, company info, trade, license, other) + a note;
             the e-mail says exactly what to fix and links to the bid site (?go=fix) where they sign in, fix it and send it back.
             Nothing they entered is removed (their profile and papers are kept — archive, never purge).
     fit   — "Deny — not a fit": an optional note.
   "Don't e-mail them" (email: false) skips the e-mail. Every denial is logged on the sign-up (signupDenial = the latest,
   signupDenials = the history): who, when, how, reasons, note, e-mailed or not (and why not).
   Resubmit (bid site, the sub's own account, only after a "fix" denial): back to waiting for approval, marked
   "Resubmitted after: <reasons>" on the approval row.
   docsOf(): every paper the sign-up uploaded (COI, WC / exemption, W-9, license, other PDFs / images) with what the COI reader found —
   for GrayCo staff only (s-sync is a staff action); never sent to a sub or a customer.
   ========================================================================== */
'use strict';

function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v).replace(/[ \t]+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function Fail(status, message){ const e = new Error(message); e.status = status; return e; }

const MODES = ['plain', 'fix', 'fit'];
/* each reason: the label (staff + the e-mail), what to do about it (the e-mail), the paper it points at (bid site My Documents) */
const REASONS = {
  coi:     { en: 'Certificate of insurance (COI) missing or expired', es: 'Certificado de seguro (COI) falta o está vencido',
             fixEn: 'Upload a current certificate of insurance (general liability) in My Documents.', fixEs: 'Suba un certificado de seguro vigente (responsabilidad general) en Mis Documentos.', paper: 'insurance_general', short: 'COI' },
  wc:      { en: 'Workers\' comp missing', es: 'Falta la compensación de trabajadores',
             fixEn: 'Upload your workers\' comp certificate — or your state exemption if you have no employees.', fixEs: 'Suba su certificado de compensación de trabajadores — o su exención estatal si no tiene empleados.', paper: 'insurance_workers_comp', short: 'workers\' comp' },
  w9:      { en: 'W-9 missing', es: 'Falta el W-9',
             fixEn: 'Upload a signed W-9 in My Documents.', fixEs: 'Suba un W-9 firmado en Mis Documentos.', paper: 'w9', short: 'W-9' },
  company: { en: 'Wrong company info', es: 'Información de la compañía incorrecta',
             fixEn: 'Check your company name, address, phone and contact person on your profile.', fixEs: 'Revise el nombre de su compañía, dirección, teléfono y persona de contacto en su perfil.', short: 'company info' },
  trade:   { en: 'Wrong trade', es: 'Oficio incorrecto',
             fixEn: 'Pick the trades your company actually does on your profile.', fixEs: 'Escoja en su perfil los oficios que su compañía realmente hace.', short: 'trade' },
  /* patch TRADELIC: the same license rule as the sign-up — Electrical, HVAC and new-construction Plumbing need it on file (the file + number) */
  license: { en: 'Contractor license (required for Electrical, HVAC and new-construction Plumbing)', es: 'Licencia de contratista (obligatoria para Electricidad, HVAC y Plomería — construcción nueva)',
             fixEn: 'Upload your state contractor license in My Documents → License: the license file (PDF or photo) and its number, and tick the trades it covers. Electrical, HVAC and new-construction Plumbing need it; an expired license counts as missing.',
             fixEs: 'Suba su licencia estatal de contratista en Mis Documentos → Licencia: el archivo (PDF o foto) y su número, y marque los oficios que cubre. Electricidad, HVAC y Plomería — construcción nueva la necesitan; una licencia vencida cuenta como faltante.', paper: 'license', short: 'license' },
  other:   { en: 'Other', es: 'Otro',
             fixEn: 'See the note from GrayCo below.', fixEs: 'Vea la nota de GrayCo abajo.', short: 'other' }
};
const REASON_KEYS = Object.keys(REASONS);

/* what the CRM sent → { mode, reasons, note, email } (or a 400) */
function clean(d){
  d = d && typeof d === 'object' ? d : {};
  const mode = MODES.indexOf(s(d.mode)) > -1 ? s(d.mode) : 'plain';
  const reasons = mode === 'fix' ? Array.from(new Set(arr(d.reasons).map(s).filter(function(k){ return REASON_KEYS.indexOf(k) > -1; }))) : [];
  const note = mode === 'plain' ? '' : clip(s(d.note).replace(/\r/g, ''), 1200);
  if (mode === 'fix' && !reasons.length) throw Fail(400, 'Pick what they need to fix (or use "Just deny").');
  if (mode === 'fix' && reasons.indexOf('other') > -1 && !note) throw Fail(400, 'You picked "Other" — add a note saying what to fix.');
  return { mode: mode, reasons: reasons, note: note, email: d.email !== false };
}
function labels(keys, lang){ return arr(keys).filter(function(k){ return REASONS[k]; }).map(function(k){ return REASONS[k][lang === 'es' ? 'es' : 'en']; }); }
function fixLink(bidsBase){ return s(bidsBase).replace(/\/$/, '') + '/?go=fix'; }

/* the e-mail's words, in the sub's language: { subject, head, intro, items: [{ label, fix }], note, button, tail } */
function words(prof, deny, o){
  o = o || {};
  const es = o.lang === 'es', phone = s(o.phone) || '901-585-0944';
  const co = s(prof && (prof.company || prof.name));
  const hi = s(prof && prof.name).split(' ')[0];
  const greet = hi ? (es ? 'Hola ' + hi + ',' : 'Hi ' + hi + ',') : '';
  const ask = es ? '¿Preguntas? Llame a GrayCo al ' + phone + '.' : 'Questions? Call GrayCo at ' + phone + '.';
  if (deny.mode === 'fix') return {
    subject: es ? 'Su registro en GrayCo — corrija algunas cosas y vuelva a enviarlo' : 'Your GrayCo sign-up — please fix a few things and resubmit',
    head: es ? 'Falta algo en su registro' : 'A few things to fix on your sign-up',
    intro: [greet, es ? 'Gracias por registrar ' + (co || 'su compañía') + ' con GrayCo Construction Services. Todavía no podemos aprobar su registro. Por favor corrija lo siguiente:' : 'Thank you for signing ' + (co || 'your company') + ' up with GrayCo Construction Services. We can\'t approve your sign-up yet. Please fix the following:'].filter(Boolean).join(' '),
    items: deny.reasons.map(function(k){ const r = REASONS[k]; return { key: k, label: es ? r.es : r.en, fix: es ? r.fixEs : r.fixEn }; }),
    note: deny.note, noteLabel: es ? 'Nota de GrayCo' : 'Note from GrayCo',
    button: { href: fixLink(o.bidsBase), label: es ? 'Corregir y volver a enviar mi registro' : 'Fix and resubmit my sign-up' },
    tail: (es ? 'Entre con el correo y la contraseña que escogió. Todo lo que ya escribió y subió se guarda — solo corrija lo de arriba y toque "Enviar de nuevo a GrayCo". ' : 'Sign in with the e-mail and password you chose. Everything you already entered and uploaded is kept — just fix the items above and tap "Send it back to GrayCo". ') + ask
  };
  if (deny.mode === 'fit') return {
    subject: es ? 'Su registro en GrayCo' : 'Your GrayCo sign-up',
    head: es ? 'Sobre su registro en GrayCo' : 'About your GrayCo sign-up',
    intro: [greet, es ? 'Gracias por su interés en trabajar con GrayCo Construction Services. Revisamos su registro y por ahora no es lo que necesitamos para nuestros trabajos.' : 'Thank you for your interest in working with GrayCo Construction Services. We reviewed your sign-up, and it is not a fit for our work right now.'].filter(Boolean).join(' '),
    items: [], note: deny.note, noteLabel: es ? 'Nota de GrayCo' : 'Note from GrayCo', button: null,
    tail: (es ? 'Le deseamos lo mejor. ' : 'We wish you the best. ') + ask
  };
  return {
    subject: es ? 'Su registro en GrayCo' : 'Your GrayCo sign-up',
    head: es ? 'Sobre su registro en GrayCo' : 'About your GrayCo sign-up',
    intro: [greet, es ? 'Gracias por registrarse con GrayCo Construction Services. En este momento no podemos aprobar su registro.' : 'Thank you for signing up with GrayCo Construction Services. We\'re not able to approve your sign-up at this time.'].filter(Boolean).join(' '),
    items: [], note: '', button: null, tail: ask
  };
}
/* the HTML: the portal's own e-mail look (mailHtml from portal-access.js: the logo header, the title bar, the button) + the list and the note */
function html(mailHtml, w){
  const list = w.items.length ? '<ol style="font-size:15px;line-height:1.5;padding-left:22px;margin:6px 0 14px" data-deny-items="1">' + w.items.map(function(it){
    return '<li style="margin:0 0 8px" data-deny-reason="' + esc(it.key) + '"><b>' + esc(it.label) + '</b><br><span style="color:#374151">' + esc(it.fix) + '</span></li>'; }).join('') + '</ol>' : '';
  const note = w.note ? '<div data-deny-note="1" style="font-size:15px;line-height:1.5;background:#F6F3EC;border-radius:8px;padding:10px 12px;margin:0 0 14px"><b>' + esc(w.noteLabel) + ':</b><br>' + esc(w.note).replace(/\n/g, '<br>') + '</div>' : '';
  const tail = '<p style="font-size:14px;line-height:1.5;color:#374151" data-deny-tail="1">' + esc(w.tail) + '</p>';
  const base = mailHtml(w.head, w.intro, '', w.button, '');
  /* the list + note right under the opening paragraph; the closing words under the button (or under the list when there is none) */
  const i = base.indexOf('</p>');
  let out = i > -1 ? base.slice(0, i + 4) + list + note + (w.button ? '' : tail) + base.slice(i + 4) : base + list + note;
  if (w.button) { const j = out.lastIndexOf('</a></p>'); out = j > -1 ? out.slice(0, j + 8) + tail + out.slice(j + 8) : out + tail; }
  return out;
}

/* the profile after the denial (approved false, bid site off — as before) + the log; nothing they entered is removed */
function record(prof, deny, me, byEmail, mail, nowIso){
  const at = nowIso || new Date().toISOString();
  const entry = { at: at, by: clip(me, 80), byEmail: s(byEmail).toLowerCase(), mode: deny.mode, reasons: deny.reasons.slice(), reasonLabels: labels(deny.reasons, 'en'), note: deny.note,
    emailed: !!(mail && mail.ok), emailOff: deny.email === false || undefined, emailWhy: mail && !mail.ok ? s(mail.why || mail.skipped || (mail.status ? 'status ' + mail.status : 'not sent')) : undefined,
    lang: s(mail && mail.lang) || undefined, canResubmit: deny.mode === 'fix' };
  const out = Object.assign({}, prof, { approved: false, bidsRevoked: true, bidsRevokedAt: at, bidsRevokedBy: clip(me, 80), vetPending: false, signupDenial: entry,
    signupDenials: arr(prof && prof.signupDenials).concat([entry]).slice(-20) });
  delete out.resubmittedAt; delete out.resubmitAfter;
  return out;
}

/* the bid site: the sub's own "Send it back to GrayCo" — only after a "fix" denial, never for an approved / turned-off account */
function resubmit(prof, nowIso){
  if (!prof || (prof.role !== 'sub' && prof.role !== 'supplier')) throw Fail(403, 'Subcontractors only.');
  const d = prof.signupDenial;
  if (prof.approved === true) throw Fail(409, 'Your account is already approved.');
  if (!d || d.mode !== 'fix' || prof.bidsRevoked !== true) throw Fail(409, 'There is nothing to resubmit. Questions? Call GrayCo.');
  const at = nowIso || new Date().toISOString();
  const after = { at: d.at, reasons: arr(d.reasons).slice(), reasonLabels: labels(d.reasons, 'en'), note: s(d.note) };
  const dn = Object.assign({}, d, { resubmittedAt: at });
  const hist = arr(prof.signupDenials).slice(); if (hist.length && hist[hist.length - 1] && hist[hist.length - 1].at === d.at) hist[hist.length - 1] = dn;
  return Object.assign({}, prof, { bidsRevoked: false, approved: false, bidsRequestedAt: at, resubmittedAt: at, resubmitAfter: after, signupDenial: dn, signupDenials: hist,
    resubmits: arr(prof.resubmits).concat([{ at: at, after: after }]).slice(-20) });
}

/* what the sub's own account shows of a denial (no staff names / addresses) */
function subView(prof){
  if (!prof || typeof prof !== 'object' || (!prof.signupDenial && !prof.signupDenials)) return prof;
  const one = function(d){ if (!d || typeof d !== 'object') return d; const o = Object.assign({}, d); delete o.by; delete o.byEmail; delete o.emailWhy; return o; };
  const out = Object.assign({}, prof);
  if (out.signupDenial) out.signupDenial = one(out.signupDenial);
  if (out.signupDenials) out.signupDenials = arr(out.signupDenials).map(one);
  delete out.bidsRevokedBy;
  return out;
}

/* the approval card's extra: "Resubmitted after: …" and the last denial */
function cardInfo(u){
  const r = u && u.resubmitAfter;
  return {
    resubmitted: r && s(u.resubmittedAt) ? { at: s(u.resubmittedAt), reasons: arr(r.reasonLabels).length ? arr(r.reasonLabels) : labels(r.reasons, 'en'), note: clip(r.note, 300) } : null,
    denials: arr(u && u.signupDenials).length,
    lang: s(u && u.lang).toLowerCase() === 'es' ? 'es' : 'en'
  };
}

/* ── the papers they uploaded (sp_rows subdocs items), for staff: every one that is not denied (COI, WC, W-9, license, other; newest first within each) ── */
const TYPE_LABEL = { w9: 'W-9', insurance_general: 'COI — general liability', insurance_workers_comp: 'Workers\' comp', license: 'License', other: 'Other document' };
const ORDER = ['insurance_general', 'insurance_workers_comp', 'w9', 'license', 'other'];   /* COI, WC, W-9, license, the rest — newest first within each */
function kindOf(name, type){ const t = s(type).toLowerCase(), n = s(name).toLowerCase(); if (/pdf/.test(t) || /\.pdf$/.test(n)) return 'pdf'; if (/^image\//.test(t) || /\.(png|jpe?g|gif|webp|heic)$/.test(n)) return 'img'; return 'file'; }
function docsOf(items, signed, coiread){
  signed = signed || {};
  const CR = coiread || null;
  return arr(items).filter(function(d){ return d && typeof d === 'object' && !d.rejected && !d.staffOnly && s(d.type); })
    .sort(function(a, b){ const oa = ORDER.indexOf(s(a.type)), ob = ORDER.indexOf(s(b.type)); return ((oa < 0 ? 9 : oa) - (ob < 0 ? 9 : ob)) || s(b.uploadedAt).localeCompare(s(a.uploadedAt)); }).slice(0, 30)
    .map(function(d){
      const ref = s(d.fileRef), name = clip(d.fileName || d.label || 'file', 160);
      let read = null; try { read = CR ? CR.forCrm(d) : null; } catch (e) { read = null; }
      const exempt = d.type === 'insurance_workers_comp' && d.wcExempt === true;
      return { id: s(d.id), type: s(d.type), label: exempt ? 'Workers\' comp exemption' : (TYPE_LABEL[s(d.type)] || 'Document'), title: clip(d.label, 120), name: name, fileType: clip(d.fileType, 80),
        kind: kindOf(name, d.fileType), url: s(signed[ref]) || '', at: s(d.uploadedAt), exp: s(d.expirationDate).slice(0, 10), expUnknown: d.expUnknown === true || undefined, exempt: exempt || undefined,
        lic: d.type === 'license' ? { state: s(d.licState), type: clip(d.licType, 80), number: clip(d.licNumber, 60), trades: arr(d.licTrades).map(s).filter(Boolean).slice(0, 6) } : undefined,   /* patch TRADELIC: + the trades it covers */
        read: read && (read.insurer || read.policy || read.eff || read.readExp || read.eachOcc || read.aggregate || read.wcEach || read.exemptKind || arr(read.also).length) ? read : undefined };
    });
}

module.exports = { MODES, REASONS, REASON_KEYS, clean, labels, words, html, record, resubmit, subView, cardInfo, docsOf, fixLink };
