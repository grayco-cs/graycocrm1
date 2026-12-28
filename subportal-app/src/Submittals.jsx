/* patch SUBMITTALS — "📑 My submittals" on the sub's My Work page.
   Only THIS sub's submittals (the server checks: the CRM sub record this account is linked to is the responsible sub). For each one:
   the number (09 29 00-01 Rev 1), title, job, type, required-by date, status, GrayCo's comments to them, their files and the files
   GrayCo returned. "⬆ Upload & submit" on an Open / Revise & resubmit / Rejected one: their files go to their own folder in the portal's
   private storage, then the server files them on the submittal and tells the job's PM (quiet hours apply there).
   Server: netlify/functions/subportal.js action 'submittals' → netlify/functions/_lib/submittals.js subAct. No timers. */
import React, { useState, useEffect } from 'react';
import { api } from './auth.js';
import { uploadBlob, openFile } from './storage.js';
import { curLang } from './i18n.jsx';

const L = (en, es) => (curLang() === 'es' ? es : en);
const K = { text: '#1F2937', text2: '#4B5563', line: '#E5E7EB', red: '#B91C1C', bg: '#F9FAFB', accent: '#B45309' };
const ST_ES = { open: 'Abierto', submitted: 'Enviado', review: 'En revisión', approved: 'Aprobado', approved_noted: 'Aprobado con notas', revise: 'Corregir y reenviar', rejected: 'Rechazado' };
const TY_ES = { product: 'Datos de producto', shop: 'Plano de taller', sample: 'Muestra', closeout: 'Cierre' };
function day(d) { if (!d) return '—'; const x = new Date(d + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString(curLang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }

function One({ x, onDone }) {
  const [files, setFiles] = useState([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [open, setOpen] = useState(false);
  const late = x.requiredBy && x.requiredBy < today() && x.canSubmit;
  async function submit() {
    if (!files.length) { setErr(L('Pick your file(s) first.', 'Elija sus archivos primero.')); return; }
    setBusy(true); setErr('');
    try {
      const up = [];
      for (const f of files) up.push({ path: await uploadBlob(f, f.name), name: f.name, type: f.type || '' });
      await api('submittals', { op: 'submit', projectId: x.pid, id: x.id, files: up, note });
      setFiles([]); setNote(''); setOpen(false); onDone(L('Sent to GrayCo', 'Enviado a GrayCo'));
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }
  async function view(f) {
    try { const r = await api('submittals', { op: 'file', projectId: x.pid, id: x.id, fileId: f.id }); openFile(r.url, f.name); }
    catch (e) { setErr(e.message); }
  }
  const last = (x.revisions || []).filter(r => r.result).slice(-1)[0];
  return (
    <div data-sub-submittal={x.id} style={{ borderTop: `1px solid ${K.line}`, padding: '10px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'start' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontWeight: 700, fontSize: 13 }}>{x.label}</div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{x.title}</div>
          <div style={{ fontSize: 12, color: K.text2 }}>{[x.job, curLang() === 'es' ? (TY_ES[x.type] || x.typeLabel) : x.typeLabel, L('Needed by ', 'Para el ') + day(x.requiredBy)].join(' · ')}{late ? <b style={{ color: K.red }}> · {L('late', 'atrasado')}</b> : null}</div>
        </div>
        <span style={{ background: x.color, color: '#fff', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{curLang() === 'es' ? (ST_ES[x.status] || x.statusLabel) : x.statusLabel}</span>
      </div>
      {last && last.comments ? <div style={{ marginTop: 6, background: K.bg, border: `1px solid ${K.line}`, borderRadius: 8, padding: '6px 10px', fontSize: 13 }}><b>{L('GrayCo: ', 'GrayCo: ')}</b>{last.comments}</div> : null}
      {(x.files || []).length ? <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>{x.files.map(f => (
        <button key={f.id} type="button" onClick={() => view(f)} style={{ border: `1px solid ${K.line}`, background: '#fff', borderRadius: 8, padding: '5px 9px', fontSize: 12, cursor: 'pointer' }}>{f.mine ? '📎 ' : '↩ '}{f.name}{f.rev ? ' (Rev ' + f.rev + ')' : ''}</button>))}</div> : null}
      {x.canSubmit ? (open ? (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input type="file" multiple data-sub-sm-files="1" onChange={e => setFiles(Array.from(e.target.files || []))} />
          <textarea rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder={L('Note for GrayCo (optional)', 'Nota para GrayCo (opcional)')} style={{ border: `1px solid ${K.line}`, borderRadius: 8, padding: 8, font: 'inherit' }} />
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" disabled={busy} onClick={submit} data-sub-sm-send="1" style={{ background: K.accent, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', minHeight: 40 }}>{busy ? L('Sending…', 'Enviando…') : (x.rev || x.status !== 'open' ? L('Resubmit', 'Reenviar') : L('Submit to GrayCo', 'Enviar a GrayCo'))}</button>
            <button type="button" onClick={() => setOpen(false)} style={{ border: `1px solid ${K.line}`, background: '#fff', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', minHeight: 40 }}>{L('Cancel', 'Cancelar')}</button>
          </div>
        </div>
      ) : <button type="button" onClick={() => setOpen(true)} data-sub-sm-open="1" style={{ marginTop: 8, background: '#fff', color: K.accent, border: `1px solid ${K.accent}`, borderRadius: 8, padding: '7px 12px', fontWeight: 700, cursor: 'pointer', minHeight: 40 }}>⬆ {x.status === 'open' ? L('Upload & submit', 'Subir y enviar') : L('Upload revision & resubmit', 'Subir corrección y reenviar')}</button>) : null}
      {err ? <div style={{ color: K.red, fontSize: 13, marginTop: 6 }}>{err}</div> : null}
    </div>
  );
}

/* onlyItems: 🧰 My jobs shows the card only when GrayCo asked this sub for something (there it is seen; the full list stays on 💵 Pay & agreements) */
export function SubSubmittals({ cardStyle, titleStyle, onlyItems }) {
  const [data, setData] = useState(null), [err, setErr] = useState(''), [msg, setMsg] = useState('');
  function load() { api('submittals', { op: 'list' }).then(setData).catch(e => setErr(e.message)); }
  useEffect(load, []);
  if (err) return onlyItems ? null : <div style={cardStyle}><div style={{ color: K.red, fontSize: 13 }}>{err}</div></div>;
  if (!data || !data.linked) return null;
  const items = data.items || [];
  if (onlyItems && !items.length) return null;
  const todo = items.filter(x => x.canSubmit).length;
  return (
    <div style={cardStyle} data-sub-submittals="1">
      <h3 style={titleStyle}>📑 {L('My submittals', 'Mis submittals')} {todo ? <span style={{ fontSize: 13, color: K.accent }}>· {todo} {L('to send', 'por enviar')}</span> : null}</h3>
      <div style={{ fontSize: 12, color: K.text2, marginBottom: 4 }}>{L('Only the submittals GrayCo assigned to your company. Upload product data, shop drawings, samples (photos) and closeout papers here.', 'Solo los submittals que GrayCo asignó a su compañía. Suba aquí datos de producto, planos de taller, muestras (fotos) y papeles de cierre.')}</div>
      {msg ? <div style={{ color: '#166534', fontSize: 13, fontWeight: 600 }}>✓ {msg}</div> : null}
      {items.length ? items.map(x => <One key={x.pid + x.id} x={x} onDone={m => { setMsg(m); load(); }} />) : <div style={{ fontSize: 13, color: K.text2 }}>{L('No submittals assigned to you right now.', 'No tiene submittals asignados ahora.')}</div>}
    </div>
  );
}
