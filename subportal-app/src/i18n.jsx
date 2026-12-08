/* patch BIDES (owner 12/8: "When I do español shouldn't all wording be in español?") — the bid site in Spanish, beyond the dictionary:
   · dates in Spanish (16/12/2026) — fmtDate / fmtDateTime follow the language picked;
   · GrayCo's fixed lists (trades, project types) from /bid-es.js (the server uses the same file);
   · the words GrayCo staff type (scope, notes, trade scopes, addenda, Q&A, messages, free-typed trades): <Tx text jobId> shows the
     Spanish the server made ONCE for that text (netlify/functions/_lib/bides.js, cached per text + language) with a small
     "Original (English)" toggle. Everything a page shows is asked for in one call; English is shown until it arrives, and stays
     when the translator is not available — never an error. */
import React, { useEffect, useState } from 'react';
import { api } from './auth.js';
import '../../bid-es.js';

const BE = () => (typeof window !== 'undefined' && window._gcBidEs) || null;
let LANG = 'en';
export function setCurLang(l) { LANG = l === 'es' ? 'es' : 'en'; }
export function curLang() { return LANG; }
/* the locale for toLocaleDateString / toLocaleString on a date: the browser's in English (as before), es-US in Spanish */
export function dloc() { return LANG === 'es' ? 'es-US' : undefined; }
export function fmtDate(v) { const b = BE(); return b ? b.date(v, LANG) : String(v || ''); }
export function fmtDateTime(v) { const b = BE(); return b ? b.dateTime(v, LANG) : String(v || ''); }
export function projectTypeName(v) { const b = BE(); return (LANG === 'es' && b && b.projectType(v)) || ({ commercial: 'Commercial', multifamily: 'Multifamily', residential: 'Residential', insurance: 'Insurance' })[String(v || '').toLowerCase()] || v; }
export function tradeDict(name) { const b = BE(); return LANG === 'es' && b ? b.trade(name) : ''; }

/* ── free text: the store, one call per page ── */
const store = new Map();      /* english text → spanish */
const asked = new Map();      /* jobId + text → times asked */
let queue = [], timer = null, busy = false;
const subs = new Set();
function notify() { subs.forEach(f => { try { f(); } catch (e) { /* ignore */ } }); }
function want(jobId, text) {
  if (!jobId || !text || store.has(text)) return;
  const k = jobId + '\u0001' + text;
  if (asked.has(k)) return;
  asked.set(k, 1); queue.push({ jobId, text });
  if (!timer) timer = setTimeout(flush, 120);
}
async function flush() {
  timer = null;
  if (busy) { timer = setTimeout(flush, 300); return; }
  if (!queue.length || LANG !== 'es') { queue = []; return; }
  const batch = queue.splice(0, 120);
  busy = true;
  let r = null;
  try { r = await api('translate', { lang: 'es', items: batch }); } catch (e) { r = null; }
  busy = false;
  const out = (r && r.out) || {};
  let n = 0;
  Object.keys(out).forEach(k => { if (typeof out[k] === 'string' && out[k]) { store.set(k, out[k]); n++; } });
  /* the server did a part (a long page) → ask again for the rest, a few times at most */
  if (r && r.more) batch.forEach(x => { if (!store.has(x.text)) { const k = x.jobId + '\u0001' + x.text, c = asked.get(k) || 1; if (c < 4) { asked.set(k, c + 1); queue.push(x); } } });
  if (n) notify();
  if (queue.length && !timer) timer = setTimeout(flush, 200);
}
export function useTxStore() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(v => v + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
}
/* the Spanish for a text when the server has made it (else ''), asking for it */
export function txOf(text, jobId) {
  if (LANG !== 'es' || !text) return '';
  const v = store.get(text); if (v) return v;
  want(jobId, text); return '';
}
/* a free-typed trade: GrayCo's list first, else the translator */
export function tradeName(name, jobId) { if (LANG !== 'es') return name; return tradeDict(name) || txOf(name, jobId) || name; }

const TX = {
  en: { orig: 'Original (English)', tr: 'Spanish' },
  es: { orig: 'Original (English)', tr: 'Ver en español' },
};
/* <Tx text={job.scope} jobId={job.id} /> — the text, in Spanish when the server has it, with "Original (English)" */
export function Tx({ text, jobId, noToggle, style }) {
  useTxStore();
  const [orig, setOrig] = useState(false);
  const es = txOf(text, jobId);
  if (!es) return <>{text}</>;
  if (noToggle) return <span data-tx="es">{es}</span>;
  return (
    <span data-tx={orig ? 'orig' : 'es'} style={style}>
      {orig ? text : es}
      <button type="button" data-tx-toggle="1" onClick={e => { e.stopPropagation(); e.preventDefault(); setOrig(!orig); }}
        style={{ display: 'inline-block', marginLeft: 8, padding: '1px 8px', fontSize: 11, fontWeight: 600, lineHeight: 1.6, borderRadius: 999,
          border: '1px solid #D9D9E3', background: '#fff', color: '#55556A', cursor: 'pointer', verticalAlign: 'baseline', whiteSpace: 'nowrap' }}>
        {orig ? TX.es.tr : TX.es.orig}
      </button>
    </span>
  );
}

/* ── the page's words outside the app (index.html's pay note and "newer version" bar, the legal links legal2.js adds): Spanish while
   Español is on, the English put back on English. The legal papers themselves (the linked pages) stay as written. ── */
const STATIC_ES = {
  'Send all invoices and pay requests to ': 'Envíe todas las facturas y solicitudes de pago a ',
  ' (include the job name/PO). Send your price for our bids to ': ' (incluya el nombre del trabajo / OC). Envíe sus precios para nuestras ofertas a ',
  'By signing in you agree to the ': 'Al iniciar sesión usted acepta los ',
  'Sub Portal Terms of Use': 'Términos de uso del portal de subcontratistas',
  'Sub Portal Privacy Notice': 'Aviso de privacidad del portal de subcontratistas',
  'E-SIGN Disclosure': 'Aviso de firma electrónica (E-SIGN)',
  '. Documents may be signed electronically after you agree to the ': '. Los documentos se pueden firmar electrónicamente después de aceptar el ',
  '🔄 A newer version of the bid site is ready.': '🔄 Hay una versión nueva del sitio de ofertas.',
  'Reload': 'Recargar',
};
const STATIC_SEL = '#gc-sub-pay-note, [data-gc-legal-note], [data-gc-legal-footer], #gc-newver';
const staticOrig = new WeakMap();
function paintStatic() {
  if (typeof document === 'undefined') return;
  try { document.documentElement.lang = LANG; } catch (e) { /* ignore */ }
  document.querySelectorAll(STATIC_SEL).forEach(box => {
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const en = staticOrig.has(n) ? staticOrig.get(n) : n.nodeValue;
      if (LANG === 'es' && STATIC_ES[en]) { if (!staticOrig.has(n)) staticOrig.set(n, en); if (n.nodeValue !== STATIC_ES[en]) n.nodeValue = STATIC_ES[en]; }
      else if (LANG !== 'es' && staticOrig.has(n) && n.nodeValue !== en) n.nodeValue = en;
    }
  });
}
let staticObs = null;
export function useStaticLang(lang) {
  useEffect(() => {
    paintStatic();
    if (!staticObs && typeof MutationObserver !== 'undefined') {
      let q = false;
      staticObs = new MutationObserver(() => { if (q) return; q = true; setTimeout(() => { q = false; paintStatic(); }, 50); });
      try { staticObs.observe(document.body, { childList: true, subtree: true }); } catch (e) { staticObs = null; }
    }
  }, [lang]);
}

/* patch BIDES — job / work status words the server sends in English */
const STATUS_ES = { awarded: 'Adjudicado', 'in progress': 'En progreso', rejected: 'Rechazado', completed: 'Terminado', complete: 'Terminado', open: 'Abierto', closed: 'Cerrado', won: 'Ganado', lost: 'Perdido', pending: 'Pendiente', 'on hold': 'En pausa', cancelled: 'Cancelado', canceled: 'Cancelado' };
export function statusName(v) {
  const s = String(v == null ? '' : v);
  if (curLang() !== 'es') return s;
  return STATUS_ES[s.trim().toLowerCase()] || s;
}
