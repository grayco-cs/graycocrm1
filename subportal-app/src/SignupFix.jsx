/* ============================================================================
   patch DENYREASON (owner 12/10) — the bid site's side of "✕ Deny sign-up" with a reason.
   GrayCo denied the sign-up for wrong / missing info → a banner on top (not a popup): what to fix (the reasons GrayCo picked, in English /
   Spanish), GrayCo's note, buttons to the right place (My Documents for a paper, the profile for company info / trade), and
   "✅ Send it back to GrayCo" (subportal.js signup-resubmit) → it waits for GrayCo's approval again, marked "Resubmitted after: …".
   Nothing they entered was removed. "Just deny" / "not a fit" → one short line (no resubmit). The e-mail's link (?go=fix) lands here.
   ============================================================================ */
import React, { useEffect, useState } from 'react';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';

const C = { gold: '#D4A017', border: '#EDE9E0', text: '#0F172A', text2: '#475569', red: '#B91C1C', redSoft: '#FFF5F5', green: '#15803D', font: 'inherit' };
const R = {
  coi:     { en: 'Certificate of insurance (COI) missing or expired', es: 'Certificado de seguro (COI) falta o está vencido', fixEn: 'Upload a current certificate of insurance (general liability).', fixEs: 'Suba un certificado de seguro vigente (responsabilidad general).', paper: 'insurance_general' },
  wc:      { en: 'Workers\' comp missing', es: 'Falta la compensación de trabajadores', fixEn: 'Upload your workers\' comp certificate — or your state exemption if you have no employees.', fixEs: 'Suba su certificado de compensación de trabajadores — o su exención estatal si no tiene empleados.', paper: 'insurance_workers_comp' },
  w9:      { en: 'W-9 missing', es: 'Falta el W-9', fixEn: 'Upload a signed W-9.', fixEs: 'Suba un W-9 firmado.', paper: 'w9' },
  company: { en: 'Wrong company info', es: 'Información de la compañía incorrecta', fixEn: 'Check your company name, address, phone and contact person.', fixEs: 'Revise el nombre de su compañía, dirección, teléfono y contacto.' },
  trade:   { en: 'Wrong trade', es: 'Oficio incorrecto', fixEn: 'Pick the trades your company actually does.', fixEs: 'Escoja los oficios que su compañía realmente hace.' },
  /* patch TRADELIC: the license the sign-up asks for (Electrical / HVAC / new-construction Plumbing) — 📷 Upload it opens My Documents → License */
  license: { en: 'Contractor license (required for Electrical, HVAC and new-construction Plumbing)', es: 'Licencia de contratista (obligatoria para Electricidad, HVAC y Plomería — construcción nueva)',
    fixEn: 'Upload your state contractor license: the file (PDF or photo) and its number, and tick the trades it covers. An expired license counts as missing.', fixEs: 'Suba su licencia estatal de contratista: el archivo (PDF o foto) y su número, y marque los oficios que cubre. Una licencia vencida cuenta como faltante.', paper: 'license' },
  other:   { en: 'Other', es: 'Otro', fixEn: 'See GrayCo\'s note.', fixEs: 'Vea la nota de GrayCo.' }
};
const W = {
  en: { head: 'GrayCo can\'t approve your sign-up yet — please fix:', note: 'Note from GrayCo', up: '📷 Upload it', edit: '✎ Edit my profile', send: '✅ Send it back to GrayCo', sending: 'Sending…',
    kept: 'Everything you entered is kept — fix the items above, then send it back. GrayCo will look at it again.', done: 'Sent — GrayCo will review your sign-up again.',
    plain: 'GrayCo did not approve your sign-up. Questions? Call 901-585-0944.', fit: 'GrayCo reviewed your sign-up — it is not a fit for our work right now. Questions? Call 901-585-0944.' },
  es: { head: 'GrayCo todavía no puede aprobar su registro — por favor corrija:', note: 'Nota de GrayCo', up: '📷 Subirlo', edit: '✎ Editar mi perfil', send: '✅ Enviar de nuevo a GrayCo', sending: 'Enviando…',
    kept: 'Todo lo que escribió se guarda — corrija lo de arriba y envíelo de nuevo. GrayCo lo revisará otra vez.', done: 'Enviado — GrayCo revisará su registro otra vez.',
    plain: 'GrayCo no aprobó su registro. ¿Preguntas? Llame al 901-585-0944.', fit: 'GrayCo revisó su registro — por ahora no es lo que necesitamos para nuestros trabajos. ¿Preguntas? Llame al 901-585-0944.' }
};
/* a denial this banner speaks for (a denied sign-up, not approved, the bid site still off) */
export function sfShows(user){ const d = user && user.signupDenial; return !!(d && user.role === 'sub' && user.approved !== true && user.bidsRevoked === true && d.at); }

export function SignupFix({ user, onDone, showToast, goDoc, goProfile }) {
  const es = curLang() === 'es', w = W[es ? 'es' : 'en'], d = (user && user.signupDenial) || {};
  const [busy, setBusy] = useState(false);
  useEffect(() => {   /* the e-mail's link: ?go=fix → this banner */
    try { if (new URLSearchParams(window.location.search).get('go') === 'fix') setTimeout(() => { const el = document.querySelector('[data-signup-fix]'); if (el) el.scrollIntoView({ block: 'start' }); }, 300); } catch (e) { /* ignore */ }
  }, []);
  if (!sfShows(user)) return null;
  const box = { maxWidth: 1280, margin: '0 auto', background: '#fff', border: '1px solid #FCA5A5', borderRadius: 10, padding: '12px 14px', fontSize: 14, color: C.text, lineHeight: 1.45 };
  const btn = (primary) => ({ border: primary ? 0 : `1px solid ${C.border}`, background: primary ? C.green : '#fff', color: primary ? '#fff' : C.text, borderRadius: 8, padding: '8px 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer', minHeight: 36, fontFamily: C.font });
  if (d.mode !== 'fix') return (
    <div data-signup-fix={d.mode || 'plain'} style={{ background: C.redSoft, borderBottom: `2px solid ${C.red}`, padding: '12px 16px' }}>
      <div style={box} role="status">{d.mode === 'fit' ? w.fit : w.plain}{d.mode === 'fit' && d.note ? <div style={{ marginTop: 6, color: C.text2 }} data-sf-note="1"><b>{w.note}:</b> {d.note}</div> : null}</div>
    </div>
  );
  async function send(){
    setBusy(true);
    try { const r = await api('signup-resubmit', {}); if (showToast) showToast(w.done); if (onDone) onDone((r && r.user) || {}); }
    catch (e) { if (showToast) showToast((e && e.message) || (es ? 'Intente de nuevo.' : 'Try again.'), 'error'); }
    setBusy(false);
  }
  const keys = (d.reasons || []).filter(k => R[k]);
  return (
    <div data-signup-fix="fix" style={{ background: C.redSoft, borderBottom: `2px solid ${C.red}`, padding: '12px 16px' }}>
      <div style={box} role="alert">
        <div style={{ fontWeight: 800, color: C.red, fontSize: 15 }}>⚠ {w.head}</div>
        <ol style={{ margin: '8px 0 6px', paddingLeft: 22 }}>
          {keys.map(k => (
            <li key={k} data-sf-reason={k} style={{ marginBottom: 8 }}>
              <b>{es ? R[k].es : R[k].en}</b><div style={{ color: C.text2 }}>{es ? R[k].fixEs : R[k].fixEn}</div>
              {R[k].paper ? <button type="button" style={{ ...btn(false), marginTop: 4 }} data-sf-up={R[k].paper} onClick={() => goDoc && goDoc(R[k].paper)}>{w.up}</button>
                : k !== 'other' ? <button type="button" style={{ ...btn(false), marginTop: 4 }} data-sf-edit={k} onClick={() => goProfile && goProfile()}>{w.edit}</button> : null}
            </li>
          ))}
        </ol>
        {d.note ? <div data-sf-note="1" style={{ background: '#F6F3EC', borderRadius: 8, padding: '8px 10px', margin: '4px 0 8px', whiteSpace: 'pre-wrap' }}><b>{w.note}:</b> {d.note}</div> : null}
        <div style={{ color: C.text2, fontSize: 13, margin: '4px 0 8px' }}>{w.kept}</div>
        <button type="button" data-sf-send="1" disabled={busy} style={btn(true)} onClick={send}>{busy ? w.sending : w.send}</button>
      </div>
    </div>
  );
}
