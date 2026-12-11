/* patch PSOFFER (owner 12/11) — GrayCo's 💲 offer for ONE trade, shown ONLY to the sub it was made to (the server sends a sub only its
   own offers — job.psOffers, allow-listed: trade, amount, note, status, their answer). Accept = their bid at that amount; Counter = their
   bid at their price; Decline = recorded. A withdrawn offer never arrives. 🖨 My scope (PDF): the trade's scope + this offer, named by the
   document naming standard (Sub Scope, the sub's company) — print / save as PDF. */
import React, { useState } from 'react';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { gold: '#D4A017', goldBg: '#fffbea', text: '#22272b', mut: '#6b737b', line: '#e3e6ea', grn: '#22743d', grnBg: '#e8f5ec', red: '#a5332a', redBg: '#fdeceb', blu: '#2457b8', white: '#fff' };
const btn = (p) => ({ border: `1px solid ${p ? C.gold : '#d5d9de'}`, borderRadius: 8, padding: '7px 12px', fontWeight: 600, background: p ? C.gold : C.white, color: p ? C.white : C.text, fontSize: 13, cursor: 'pointer', marginRight: 6, marginTop: 6 });
const fmt = n => n == null ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const same = (a, b) => { a = String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); b = String(b || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); };

export function offersFor(job, trade) { return (job && Array.isArray(job.psOffers) ? job.psOffers : []).filter(o => o && same(o.trade, trade)); }
/* offers whose trade has no scope card on the page */
export function offersLoose(job) { const ts = (job && Array.isArray(job.tradeScopes) ? job.tradeScopes : []); return (job && Array.isArray(job.psOffers) ? job.psOffers : []).filter(o => o && !ts.some(t => same(t && t.trade, o.trade))); }

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function printScope(job, o, scopeText) {
  const name = String(o.docName || 'Sub Scope.pdf').replace(/\.pdf$/i, '');
  const w = window.open('', '_blank'); if (!w) return false;
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(name) + '</title><style>body{font:13px Arial,sans-serif;color:#22272b;margin:28px}h1{font-size:18px;margin:0 0 4px}.box{border:2px solid #D4A017;border-radius:8px;padding:10px 12px;margin:14px 0;background:#fffbea}pre{white-space:pre-wrap;font:inherit}</style></head><body>'
    + '<h1>' + esc(job.title || 'Bid job') + ' — ' + esc(o.trade) + '</h1><div>GrayCo Construction Services · Sub Scope' + (o.license && o.license.number ? ' · License (' + esc(o.license.state) + '): ' + esc(o.license.number) : '') + '</div>'
    + '<div class="box"><b>GrayCo offer for this scope: ' + esc(fmt(o.amount)) + '</b>' + (o.note ? '<div>' + esc(o.note) + '</div>' : '') + '</div>'
    + '<pre>' + esc(scopeText || '') + '</pre></body></html>');
  w.document.close(); try { w.focus(); w.print(); } catch (e) { /* the window stays open */ }
  return true;
}

export function PsOfferCard({ job, o, scopeText, setJobs, showToast }) {
  const [mode, setMode] = useState('');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const say = (t, bad) => { if (showToast) showToast(t, bad ? 'error' : undefined); };
  async function send(kind) {
    setErr(''); if (kind === 'counter' && !(Number(amt) > 0)) { setErr(Ls('Type your price.', 'Escriba su precio.')); return; }
    setBusy(true);
    try {
      const r = await api('ps-offer', { id: o.id, kind, amount: kind === 'counter' ? Number(amt) : undefined, note });
      if (setJobs && r && r.offer) setJobs(js => (js || []).map(j => j && j.id === job.id ? { ...j, psOffers: (j.psOffers || []).map(x => x.id === o.id ? r.offer : x) } : j));
      setMode(''); say(kind === 'accept' ? Ls('Accepted — that is your bid for this scope.', 'Aceptada — esa es su oferta.') : kind === 'counter' ? Ls('Counter sent — GrayCo will review it.', 'Contraoferta enviada.') : Ls('Declined.', 'Rechazada.'));
    } catch (e) { setErr(e.message || 'Failed'); }
    setBusy(false);
  }
  const r = o.response;
  return (
    <div data-psoffer={o.trade} style={{ border: `2px solid ${C.gold}`, background: C.goldBg, borderRadius: 10, padding: '10px 12px', marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <b style={{ fontSize: 15 }}>💲 {Ls('GrayCo offer for this scope:', 'Oferta de GrayCo para este alcance:')} {fmt(o.amount)}</b>
        {o.status === 'open' && <span style={{ fontSize: 12, color: C.mut }}>{Ls('Waiting for your answer', 'Esperando su respuesta')}</span>}
        {o.status === 'accepted' && <span style={{ fontSize: 12, fontWeight: 700, color: C.grn }}>✅ {Ls('You accepted', 'Usted aceptó')} {fmt(r && r.amount)}</span>}
        {o.status === 'countered' && <span style={{ fontSize: 12, fontWeight: 700, color: C.blu }}>↔ {Ls('You countered at', 'Contraoferta de')} {fmt(r && r.amount)}</span>}
        {o.status === 'declined' && <span style={{ fontSize: 12, fontWeight: 700, color: C.red }}>✖ {Ls('You declined', 'Usted rechazó')}</span>}
      </div>
      {o.note && <div style={{ fontSize: 13, marginTop: 4, whiteSpace: 'pre-wrap' }}>{o.note}</div>}
      <div style={{ fontSize: 11.5, color: C.mut, marginTop: 4 }}>{Ls('This price is for you only, for this trade on this job.', 'Este precio es solo para usted, para este oficio en este trabajo.')}</div>
      {o.status === 'open' && !mode && <div>
        <button type="button" style={btn(true)} disabled={busy} onClick={() => setMode('accept')}>✅ {Ls('Accept', 'Aceptar')}</button>
        <button type="button" style={btn(false)} disabled={busy} onClick={() => setMode('counter')}>↔ {Ls('Counter', 'Contraoferta')}</button>
        <button type="button" style={btn(false)} disabled={busy} onClick={() => setMode('decline')}>✖ {Ls('Decline', 'Rechazar')}</button>
        <button type="button" style={btn(false)} onClick={() => printScope(job, o, scopeText)}>🖨 {Ls('My scope (PDF)', 'Mi alcance (PDF)')}</button>
      </div>}
      {o.status !== 'open' && <div><button type="button" style={btn(false)} onClick={() => printScope(job, o, scopeText)}>🖨 {Ls('My scope (PDF)', 'Mi alcance (PDF)')}</button></div>}
      {mode && <div style={{ marginTop: 8, background: C.white, border: `1px solid ${C.line}`, borderRadius: 8, padding: 10 }}>
        {mode === 'accept' && <div style={{ fontSize: 13 }}>{Ls('Accept', 'Aceptar')} <b>{fmt(o.amount)}</b> {Ls('for the', 'para')} <b>{o.trade}</b> {Ls('scope? This becomes your bid for this trade.', '? Esto será su oferta para este oficio.')}</div>}
        {mode === 'counter' && <div style={{ fontSize: 13 }}><label>{Ls('Your price', 'Su precio')} $ <input type="number" min="0" step="1" value={amt} onChange={e => setAmt(e.target.value)} style={{ width: 130, padding: 6, border: '1px solid #d5d9de', borderRadius: 6 }} aria-label={Ls('Your price', 'Su precio')} /></label></div>}
        {mode === 'decline' && <div style={{ fontSize: 13 }}>{Ls('Decline this offer?', '¿Rechazar esta oferta?')}</div>}
        <textarea value={note} onChange={e => setNote(e.target.value)} placeholder={Ls('Note to GrayCo (optional)', 'Nota para GrayCo (opcional)')} style={{ width: '100%', minHeight: 54, marginTop: 6, padding: 6, border: '1px solid #d5d9de', borderRadius: 6, boxSizing: 'border-box', font: 'inherit' }} />
        {err && <div style={{ color: C.red, fontSize: 12.5 }}>{err}</div>}
        <button type="button" style={btn(true)} disabled={busy} onClick={() => send(mode)}>{mode === 'accept' ? '✅ ' + Ls('Yes, accept', 'Sí, aceptar') : mode === 'counter' ? '↔ ' + Ls('Send counter', 'Enviar contraoferta') : '✖ ' + Ls('Yes, decline', 'Sí, rechazar')}</button>
        <button type="button" style={btn(false)} disabled={busy} onClick={() => { setMode(''); setErr(''); }}>{Ls('Cancel', 'Cancelar')}</button>
      </div>}
    </div>
  );
}
