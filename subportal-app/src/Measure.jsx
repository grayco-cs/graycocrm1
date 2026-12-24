/* patch MEASURE (owner 11/20) → patch PLANMEASURE (owner 12/14: "Make sure they can measure on my bid portal with scales etc." ·
   "up to 1/8 of 1 foot")
   📐 Open & measure — the bid site opens the plan viewer + takeoff tools that live in their own files at the site root
   (/planmeasure-core.js = the math, /planmeasure.js = the viewer; the same files the server's totals use). This file only loads them
   and connects them to the saved takeoff (subportal.js action 'takeoffs', _lib/takeoffs.js): per person + job + plan file, private to
   that sub and GrayCo. GrayCo staff can open a sub's takeoff read-only (sub = the sub's id).
   patch PLANMARK (owner 12/23): the same viewer also marks up (pen, highlighter, text, arrow, box, cloud, erase); saved in the same takeoff. */
import React, { useEffect, useState } from 'react';
import { api } from './auth.js';

const isPdf = f => /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
export const canMeasure = f => !!f && (isPdf(f) || /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|gif)$/i.test(f.name || ''));

let loading = null;
function script(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });
}
export function loadViewer() {
  if (window.GCPlanMeasure && window.GCPMCore) return Promise.resolve(window.GCPlanMeasure);
  if (!loading) loading = (window.GCPMCore ? Promise.resolve() : script('/planmeasure-core.js')).then(() => window.GCPlanMeasure ? null : script('/planmeasure.js')).then(() => window.GCPlanMeasure);
  loading.catch(() => { loading = null; });
  return loading;
}

export default function MeasureTool({ file, jobId, mt, sub, ownerLabel, lang = 'en', staff = false, readOnly = false, onClose, onSaved }) {
  const [err, setErr] = useState('');
  useEffect(() => {
    let h = null, off = false;
    const base = mt ? { mt } : { jobId, file: { name: file.name, type: file.type || '' }, ...(sub ? { sub } : {}) };
    const call = (op, extra) => api('takeoffs', { op, ...base, ...(extra || {}) }, mt ? { anonymous: true } : {});
    loadViewer().then(PM => {
      if (off) return;
      h = PM.open({ file, lang, staff, readOnly: readOnly || !!sub, ownerLabel,
        staffNote: lang === 'es' ? 'Medición de GrayCo — guardada en el trabajo.' : 'GrayCo staff takeoff — saved to the job.',
        load: () => call('get').then(r => r.doc || null),
        save: (readOnly || sub) ? null : doc => call('put', { doc }),
        onSaved, onClose: () => { h = null; onClose && onClose(); } });
    }, () => !off && setErr(lang === 'es' ? 'No se pudo abrir el visor. Intente otra vez.' : 'The plan viewer could not open. Try again.'));
    return () => { off = true; if (h) { const x = h; h = null; x.close(); } };
  }, []); // eslint-disable-line
  if (!err) return null;
  return <div data-m-err="1" style={{ position: 'fixed', inset: 0, zIndex: 3000, background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, fontFamily: "'Inter', system-ui, sans-serif" }}>
    <b>{err}</b><button type="button" onClick={onClose} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', fontWeight: 700 }}>✕</button></div>;
}

/* the bid site opened from portal.grayco-cs.com: #measure=<ticket> (no bid-site sign-in) */
export function MeasureFromPortal({ ticket, lang }) {
  const [f, setF] = useState(null), [err, setErr] = useState(''), [closed, setClosed] = useState(false);
  useEffect(() => { api('takeoffs', { op: 'open', mt: ticket }, { anonymous: true }).then(r => setF(r), e => setErr(e.message || 'This measure link could not be opened.')); }, [ticket]);
  const box = { maxWidth: 420, margin: '60px auto', padding: 20, textAlign: 'center', fontFamily: "'Inter', system-ui, sans-serif", color: '#0F172A' };
  if (err) return <div style={box} data-m-err="1"><b>{err}</b><p><a href="https://portal.grayco-cs.com/">portal.grayco-cs.com</a></p></div>;
  if (closed) return <div style={box} data-m-closed="1"><b>{lang === 'es' ? 'Su medición está guardada.' : 'Your takeoff is saved.'}</b><p>{lang === 'es' ? 'Puede cerrar esta pestaña.' : 'You can close this tab.'}</p>
    <p><button type="button" onClick={() => setClosed(false)} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff', fontWeight: 700 }}>📐 {lang === 'es' ? 'Abrir otra vez' : 'Open it again'}</button></p></div>;
  if (!f) return <div style={box}>…</div>;
  return <MeasureTool file={f.file} mt={ticket} lang={lang} onClose={() => { setClosed(true); try { window.close(); } catch (e) {} }} />;
}
