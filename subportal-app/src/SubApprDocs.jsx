/* ============================================================================
   patch SUBAPPRDOCS (owner 12/14, on ✅ Pending Approvals: "need to be able to see their documents COI AND W9 THEY UPLOAD AND ANYTHING
   ELSE THEY SAY")
   · 📎 Documents — every file the sign-up uploaded (at sign-up or since): type, file name, upload date; a COI shows its expiry (read from
     the paper by COIREAD, or typed) with a red "Expired" / amber "Expires in N days" badge. A missing W-9 / GL COI / workers' comp shows
     a "Not uploaded" chip (or "Says they have it — not uploaded yet" when they ticked that on the form).
   · Tapping a file opens it in an in-page viewer (PDF / image) on the short-lived signed link the server already puts on each file.
   · 💬 What they told us — every sign-up answer and note they typed, read-only; long text folds behind "Show more".
   GrayCo staff only: the files come from subdocs:* which the server gives to staff alone (subportal.js → 403 for anyone else), and this
   card is only on the staff "Pending Approvals" tab. A tax ID is never shown in full here — the last 4 only (the full one is only inside
   the W-9 file itself). Approve / Deny stay as they were; nothing here approves anyone.
   ============================================================================ */
import React, { useState } from 'react';
import { curLang, dloc } from './i18n.jsx';
import { isPdfFile, openFile } from './storage.js';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { border: '#E2E8F0', text: '#0F172A', text2: '#64748B', red: '#B42318', redSoft: '#FDECEA', amber: '#92400E', amberSoft: '#FEF3C7', green: '#15803D', greenSoft: '#DCFCE7', soft: '#F8FAFC', gold: '#A07509' };

const TYPES = {
  w9: ['W-9', 'W-9'],
  insurance_general: ['General liability COI', 'COI responsabilidad general'],
  insurance_workers_comp: ["Workers' comp", 'Compensación laboral'],
  insurance_auto: ['Auto insurance', 'Seguro de auto'],
  license: ['License', 'Licencia'],
  other: ['Other', 'Otro'],
};
export const sadTypeLabel = (type) => { const x = TYPES[type]; return x ? Ls(x[0], x[1]) : String(type || Ls('Other', 'Otro')); };
const COI = { insurance_general: 1, insurance_workers_comp: 1, insurance_auto: 1 };

/* ── pure helpers (also used by the test through the built page) ── */
export function sadMaskTax(v) {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  return d ? '•••-••-' + d.slice(-4) : '';
}
/* any 9-digit tax-ID-looking number typed into free text → last 4 only */
export function sadScrub(s) {
  return String(s == null ? '' : s).replace(/\b\d{3}-\d{2}-\d{4}\b|\b\d{2}-\d{7}\b|\b\d{9}\b/g, m => sadMaskTax(m));
}
function ymd(v) { const s = String(v || ''); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''; }
function showDate(v) {
  const s = ymd(v); if (!s) return '';
  try { return new Date(s + 'T12:00:00').toLocaleDateString(dloc(), { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s; }
}
/* the COI's expiry: the date on the paper (typed or read), else what the reader found on the file */
export function sadExpiry(doc) {
  if (!doc) return '';
  if (ymd(doc.expirationDate)) return ymd(doc.expirationDate);
  const r = doc.docRead; if (!r) return '';
  const k = doc.type === 'insurance_general' ? 'gl' : doc.type === 'insurance_workers_comp' ? 'wc' : doc.type === 'insurance_auto' ? 'auto' : '';
  const p = (Array.isArray(r.policies) ? r.policies : []).find(x => x && x.kind === k && ymd(x.expires));
  if (p) return ymd(p.expires);
  if (doc.wcExempt && r.exempt && ymd(r.exempt.expires)) return ymd(r.exempt.expires);
  return '';
}
export function sadExpState(exp, today) {
  if (!exp) return null;
  const t0 = today ? new Date(today + 'T12:00:00') : (() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; })();
  const days = Math.round((new Date(exp + 'T12:00:00') - t0) / 864e5);
  return { days, kind: days < 0 ? 'expired' : days <= 30 ? 'expiring' : 'ok' };
}
function insurerOf(doc) {
  if (!doc) return '';
  if (doc.insurer) return String(doc.insurer);
  const r = doc.docRead, k = doc.type === 'insurance_general' ? 'gl' : doc.type === 'insurance_workers_comp' ? 'wc' : 'auto';
  const p = r && Array.isArray(r.policies) ? r.policies.find(x => x && x.kind === k) : null;
  return p && p.insurer ? String(p.insurer) : '';
}
/* the required papers that are not on file (a denied one is not on file) */
export function sadMissing(u, docs) {
  const have = t => (docs || []).some(d => d && d.type === t && !d.rejected);
  const c = (u && u.papersClaimed) || {}, out = [];
  if (!have('w9')) out.push({ type: 'w9', says: !!c.w9 });
  if (u && u.role === 'supplier') return out;   /* a supplier only needs the W-9 */
  if (!have('insurance_general')) out.push({ type: 'insurance_general', says: !!c.gl });
  if (!have('insurance_workers_comp')) out.push({ type: 'insurance_workers_comp', says: !!(c.wc || c.wcExempt), exempt: !!c.wcExempt });
  return out;
}

/* ── the in-page viewer ── */
function Viewer({ doc, onClose }) {
  const url = String(doc.dataUrl || ''), pdf = isPdfFile(doc), img = /^image\//i.test(String(doc.fileType || '')) || /\.(png|jpe?g|gif|webp|heic)$/i.test(String(doc.fileName || ''));
  return (
    <div data-sad-viewer={doc.id} role="dialog" aria-modal="true" aria-label={doc.fileName || sadTypeLabel(doc.type)}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div style={{ background: '#fff', borderRadius: 12, width: 'min(980px, 100%)', height: 'min(92vh, 1100px)', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{sadTypeLabel(doc.type)}</div>
            <div style={{ fontSize: 12, color: C.text2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.fileName}</div>
          </div>
          {url && <button type="button" data-sad-dl="1" onClick={() => openFile(url, doc.fileName, { download: true })} style={btn()}>{Ls('⬇ Download', '⬇ Descargar')}</button>}
          <button type="button" data-sad-close="1" onClick={onClose} style={btn()} aria-label={Ls('Close', 'Cerrar')}>✕</button>
        </div>
        <div style={{ flex: 1, background: '#F1F5F9', minHeight: 0 }}>
          {!url ? <div style={{ padding: 24, color: C.text2 }}>{Ls('This file is not available right now. Reload the page and try again.', 'Este archivo no está disponible ahora. Recargue la página e intente otra vez.')}</div>
            : img ? <div style={{ width: '100%', height: '100%', overflow: 'auto', textAlign: 'center' }}><img data-sad-img="1" src={url} alt={doc.fileName || ''} style={{ maxWidth: '100%', height: 'auto' }} /></div>
            : pdf ? <iframe data-sad-frame="1" title={doc.fileName || 'file'} src={url} style={{ width: '100%', height: '100%', border: 0 }} />
            : <div style={{ padding: 24, color: C.text2 }}>{Ls('This kind of file can\'t be shown here — use Download.', 'Este tipo de archivo no se puede mostrar aquí — use Descargar.')}</div>}
        </div>
      </div>
    </div>
  );
}
const btn = () => ({ border: `1px solid ${C.border}`, background: '#fff', color: C.text, borderRadius: 8, padding: '6px 10px', fontWeight: 700, fontSize: 13, cursor: 'pointer', minHeight: 34 });
const chip = (bg, fg, bd) => ({ display: 'inline-block', padding: '2px 8px', borderRadius: 999, background: bg, color: fg, border: `1px solid ${bd || bg}`, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' });

/* ── 📎 Documents ── */
export function PendingDocs({ u, docs, today }) {
  const [view, setView] = useState(null);
  const list = (Array.isArray(docs) ? docs : []).filter(Boolean).slice().sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')));
  const miss = sadMissing(u, list);
  return (
    <div data-sad-docs={u.id} style={{ marginTop: 10, padding: 10, border: `1px solid ${C.border}`, borderRadius: 10, background: C.soft }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>📎 {Ls('Documents', 'Documentos')} ({list.length})</div>
      {miss.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: list.length ? 8 : 0 }}>
          {miss.map(m => (
            <span key={m.type} data-sad-missing={m.type} style={chip(C.redSoft, C.red)}>
              {sadTypeLabel(m.type)}: {m.says ? (m.exempt ? Ls('says exempt — not uploaded', 'dice exento — no subido') : Ls('says they have it — not uploaded', 'dice que lo tiene — no subido')) : Ls('Not uploaded', 'No subido')}
            </span>
          ))}
        </div>
      )}
      {list.length === 0 ? <div style={{ fontSize: 13, color: C.text2 }}>{Ls('No files uploaded yet.', 'Todavía no subió archivos.')}</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {list.map(d => {
            const exp = COI[d.type] ? sadExpiry(d) : (ymd(d.expirationDate) || '');
            const st = sadExpState(exp, today);
            const up = showDate(d.uploadedAt);
            const ins = COI[d.type] ? insurerOf(d) : '';
            return (
              <button type="button" key={d.id || d.fileName} data-sad-doc={d.type} data-sad-id={d.id} onClick={() => setView(d)}
                style={{ textAlign: 'left', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', width: '100%', background: '#fff', border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 10px', cursor: 'pointer', color: C.text, fontSize: 13, minHeight: 44 }}>
                <span style={chip('#EEF2FF', '#3730A3')}>{sadTypeLabel(d.type)}{d.wcExempt ? ' · ' + Ls('exemption', 'exención') : ''}</span>
                <span style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>📄 {d.fileName || d.label || Ls('file', 'archivo')}</span>
                {up && <span style={{ color: C.text2, fontSize: 12 }}>{Ls('Uploaded', 'Subido')} {up}{d.atSignup ? ' · ' + Ls('at sign-up', 'al registrarse') : ''}</span>}
                {ins && <span style={{ color: C.text2, fontSize: 12 }}>· {ins}</span>}
                {exp && st && (st.kind === 'expired'
                  ? <span data-sad-exp="expired" style={chip(C.redSoft, C.red)}>{Ls('Expired', 'Vencido')} {showDate(exp)}</span>
                  : st.kind === 'expiring'
                    ? <span data-sad-exp="expiring" style={chip(C.amberSoft, C.amber, '#FCD34D')}>{Ls('Expires', 'Vence')} {showDate(exp)} ({st.days === 0 ? Ls('today', 'hoy') : Ls('in ' + st.days + ' days', 'en ' + st.days + ' días')})</span>
                    : <span data-sad-exp="ok" style={chip(C.greenSoft, C.green)}>{Ls('Expires', 'Vence')} {showDate(exp)}</span>)}
                {COI[d.type] && !exp && !d.wcExempt && <span data-sad-exp="unknown" style={chip(C.amberSoft, C.amber, '#FCD34D')}>{Ls('Expiry not found — check the file', 'Vencimiento no encontrado — revise el archivo')}</span>}
                {d.rejected && <span data-sad-rejected="1" style={chip(C.redSoft, C.red)}>{Ls('Denied', 'Rechazado')}{d.rejected.reason ? ': ' + d.rejected.reason : ''}</span>}
                <span style={{ color: C.gold, fontWeight: 700, fontSize: 12 }}>{Ls('View', 'Ver')} ›</span>
              </button>
            );
          })}
        </div>
      )}
      {view && <Viewer doc={view} onClose={() => setView(null)} />}
    </div>
  );
}

/* ── 💬 What they told us ── */
function More({ text, n = 180 }) {
  const [open, setOpen] = useState(false);
  const s = String(text || '');
  if (s.length <= n) return <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s}</span>;
  return (
    <span data-sad-more="1" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {open ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…'}{' '}
      <button type="button" data-sad-more-btn="1" onClick={() => setOpen(!open)} style={{ background: 'transparent', border: 'none', color: C.gold, fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: 13 }}>{open ? Ls('Show less', 'Ver menos') : Ls('Show more', 'Ver más')}</button>
    </span>
  );
}
const KNOWN = new Set(['id', 'authUserId', 'username', 'email', 'phone', 'role', 'approved', 'approvedAuto', 'name', 'company', 'trades', 'workTypes', 'createdAt', 'updatedAt',
  'contactTitle', 'dbaName', 'businessAddress', 'businessCity', 'businessState', 'businessZip', 'website', 'yearsInBusiness', 'numEmployees', 'unionAffiliation',
  'serviceArea', 'serviceAreas', 'travelMiles', 'travelFrom', 'services', 'licenseNumbers', 'license', 'einLast4', 'description', 'prices', 'pricesUpdatedAt', 'deliveryFee', 'minOrder',
  'papersClaimed', 'lang', 'wantsJoin', 'prevRemoved', 'invitedJobId', 'vetPending', 'mustFinish', 'mustFinishAt', 'crmSubId', 'crmVendorId', 'papersCrm', 'licenses']);
/* never on the card: sign-in / system fields */
const SYS = /token|auth|hash|secret|pass|code|verif|session|^sv|^_|Id$|At$|^is[A-Z]|^st[A-Z]|^sp[A-Z]|flag|^pick|^fav|^sched|denied|revok|removed|^bm|^tl[A-Z]/i;
const label = k => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
export function sadAnswers(u, docs) {
  const rows = [], add = (k, l, v, long) => { if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return; rows.push({ k, l, v: typeof v === 'string' ? sadScrub(v) : v, long: !!long }); };
  add('contactTitle', Ls('Title', 'Cargo'), u.contactTitle);
  add('dbaName', 'DBA', u.dbaName);
  const addr = [u.businessAddress, [u.businessCity, [u.businessState, u.businessZip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', ');
  add('address', Ls('Business address', 'Dirección'), addr);
  add('website', Ls('Website', 'Sitio web'), u.website);
  add('yearsInBusiness', Ls('Years in business', 'Años en el negocio'), u.yearsInBusiness != null && u.yearsInBusiness !== '' ? String(u.yearsInBusiness) : '');
  add('numEmployees', Ls('Crew size', 'Tamaño de la cuadrilla'), u.numEmployees != null && u.numEmployees !== '' ? String(u.numEmployees) : '');
  add('unionAffiliation', Ls('Union', 'Sindicato'), u.unionAffiliation);
  const areas = [u.serviceArea, Array.isArray(u.serviceAreas) && u.serviceAreas.length ? u.serviceAreas.map(x => typeof x === 'string' ? x.replace(/^[a-z]+:/, '').replace(/[-_]/g, ' ') : (x && (x.name || x.label)) || '').filter(Boolean).join(', ') : '',
    u.travelMiles ? Ls('travels ' + u.travelMiles + ' mi' + (u.travelFrom ? ' from ' + u.travelFrom : ''), 'viaja ' + u.travelMiles + ' mi' + (u.travelFrom ? ' desde ' + u.travelFrom : '')) : ''].filter(Boolean);
  add('serviceArea', Ls('Service area', 'Área de servicio'), Array.from(new Set(areas)).join(' · '));
  add('services', Ls('Services', 'Servicios'), Array.isArray(u.services) ? u.services.map(x => typeof x === 'string' ? x : (x && (x.name || x.label)) || '').filter(Boolean).join(', ') : (typeof u.services === 'string' ? u.services : ''));
  add('licenseNumbers', Ls('License #', 'Licencia #'), u.licenseNumbers || u.license);
  add('einLast4', Ls('Tax ID (EIN / SSN)', 'ID fiscal (EIN / SSN)'), u.einLast4 ? sadMaskTax(u.einLast4) + ' ' + Ls('(last 4 only — full number is on the W-9 file)', '(solo los últimos 4 — el número completo está en el W-9)') : '');
  const carriers = Array.from(new Set((docs || []).filter(d => d && COI[d.type]).map(d => { const i = insurerOf(d); return i ? i + ' (' + sadTypeLabel(d.type) + ')' : ''; }).filter(Boolean)));
  add('carrier', Ls('Insurance carrier', 'Aseguradora'), carriers.join(', '));
  const pols = Array.from(new Set((docs || []).filter(d => d && COI[d.type] && d.policyNumber).map(d => d.policyNumber + ' (' + sadTypeLabel(d.type) + ')')));
  add('policy', Ls('Policy #', 'Póliza #'), pols.join(', '));
  const c = u.papersClaimed || {};
  const says = [c.w9 && 'W-9', c.gl && Ls('GL COI', 'COI RG'), c.wc && Ls("workers' comp", 'compensación laboral'), c.wcExempt && Ls("workers' comp exempt", 'exento de compensación laboral')].filter(Boolean);
  add('papersClaimed', Ls('Says they have (will send later)', 'Dice que tiene (lo enviará)'), says.join(', '));
  add('description', Ls('What their company does', 'Qué hace su compañía'), u.description, true);
  if (u.wantsJoin && u.wantsJoin.company) add('wantsJoin', Ls('Asked to join company', 'Pidió unirse a'), String(u.wantsJoin.company));
  add('lang', Ls('Language', 'Idioma'), u.lang === 'es' ? 'Español' : u.lang ? 'English' : '');
  if (Array.isArray(u.prices) && u.prices.length) {
    const fm = v => typeof v === 'number' ? '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
    add('prices', Ls('Their prices (staff only)', 'Sus precios (solo personal)'), u.prices.slice(0, 40).map(p => [p.trade, p.item, p.call ? Ls('call for price', 'llamar') : [fm(p.price), p.unit ? '/ ' + p.unit : ''].filter(Boolean).join(' '), p.notes].filter(Boolean).join(' · ')).join('\n'), true);
  }
  /* anything else they typed that the form saved (a note, a message …) */
  Object.keys(u || {}).forEach(k => {
    if (KNOWN.has(k) || SYS.test(k)) return;
    const v = u[k];
    if (typeof v === 'string' && v.trim()) add(k, label(k), v.trim().slice(0, 4000), true);
    else if (typeof v === 'number' && isFinite(v)) add(k, label(k), String(v));
  });
  return rows;
}
export function PendingSaid({ u, docs }) {
  const rows = sadAnswers(u, docs);
  return (
    <div data-sad-said={u.id} style={{ marginTop: 10, padding: 10, border: `1px solid ${C.border}`, borderRadius: 10, background: '#fff' }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>💬 {Ls('What they told us', 'Lo que nos dijeron')}</div>
      {rows.length === 0 ? <div style={{ fontSize: 13, color: C.text2 }}>{Ls('Nothing else on the sign-up form.', 'Nada más en el formulario.')}</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, min(38%, 220px)) minmax(0, 1fr)', columnGap: 12, rowGap: 4, fontSize: 13 }}>
          {rows.map(r => (
            <React.Fragment key={r.k}>
              <div style={{ color: C.text2 }}>{r.l}</div>
              <div data-sad-ans={r.k} style={{ minWidth: 0 }}>{r.long ? <More text={r.v} /> : <span style={{ overflowWrap: 'anywhere' }}>{r.v}</span>}</div>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
