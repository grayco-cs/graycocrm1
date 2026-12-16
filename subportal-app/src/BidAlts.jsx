/* patch BIDALTS (owner 12/16: "when people are putting in bids on bid site, they can put in their base bid and have a section for alternates
   for people needing different, so I can see base bids as the price on my bids but I need to click their bid and see alternates too and all
   the PDFs").
   · AltsEditor — the sub's bid form: "Alternates (optional)" under Base bid. Each row: name / description, add (+) or deduct (−), amount, an
                  optional note. "+ Add alternate" adds a row; ✕ removes it before sending. Rows left completely empty are dropped.
   · AltsView   — GrayCo staff (Bids received) and the sub's own bid: name, add / deduct, amount, note, and the base ± each alternate.
   Stored on the bid record: alternates: [{ name, sign: 'add' | 'deduct', amount, note }] (the server cleans it; netlify/functions/subportal.js).
   The base bid stays THE price everywhere (lists, ranking, results sharing); alternates never change it. Only GrayCo staff and the sub who
   sent the bid ever get them (a coworker / another sub never). */
import React from 'react';
import { curLang } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { text: '#1F2937', text2: '#4B5563', line: '#E5E7EB', green: '#166534', greenBg: '#ECFDF5', red: '#B91C1C', redBg: '#FEF2F2', white: '#fff', soft: '#F9FAFB' };
let seq = 0;
const key = () => 'alt' + (++seq) + Date.now().toString(36);

export function altAmt(v) { const t = String(v == null ? '' : v).replace(/[$,\s]/g, ''); if (!t) return NaN; const n = Number(t); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; }
export function usd(n) { const v = Number(n) || 0; return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
export function altsList(b) { return Array.isArray(b && b.alternates) ? b.alternates.filter(a => a && (a.name || a.amount != null)) : []; }

/* the saved alternates → editable rows */
export function altsRows(list) { return (Array.isArray(list) ? list : []).filter(Boolean).map(a => ({ key: key(), name: String(a.name || ''), sign: a.sign === 'deduct' ? 'deduct' : 'add', amount: a.amount == null ? '' : String(a.amount), note: String(a.note || '') })); }
export function altBlank() { return { key: key(), name: '', sign: 'add', amount: '', note: '' }; }

/* the rows → what is sent; a half-filled row is said (never guessed) */
export function altsOut(rows) {
  const out = [], bad = [];
  (rows || []).forEach((r, i) => {
    const name = String(r.name || '').trim(), note = String(r.note || '').trim(), raw = String(r.amount || '').trim();
    if (!name && !raw && !note) return;
    const n = altAmt(raw);
    if (!name || !(n >= 0) || !raw) { bad.push(i + 1); return; }
    out.push({ name: name.slice(0, 200), sign: r.sign === 'deduct' ? 'deduct' : 'add', amount: n, note: note.slice(0, 1000) });
  });
  return { list: out, err: bad.length ? Ls('Alternate ' + bad.join(', ') + ': give it a name and an amount (or remove the row).', 'Alternativa ' + bad.join(', ') + ': póngale nombre y monto (o quite la fila).') : '' };
}

export function AltsEditor({ rows, onChange, inputStyle, disabled }) {
  const set = (k, patch) => onChange(rows.map(r => r.key === k ? { ...r, ...patch } : r));
  const sm = { ...(inputStyle || {}), padding: '8px 10px', fontSize: 14, minWidth: 0, boxSizing: 'border-box' };
  const signBtn = (r, sg) => {
    const on = r.sign === sg;
    return (
      <button type="button" data-alt-sign={sg} aria-pressed={on ? 'true' : 'false'} disabled={disabled} onClick={() => set(r.key, { sign: sg })}
        title={sg === 'add' ? Ls('Add to the base bid', 'Se suma a la oferta base') : Ls('Deduct from the base bid', 'Se resta de la oferta base')}
        style={{ minWidth: 44, minHeight: 40, border: '1px solid ' + (on ? (sg === 'add' ? C.green : C.red) : C.line), background: on ? (sg === 'add' ? C.greenBg : C.redBg) : C.white,
          color: on ? (sg === 'add' ? C.green : C.red) : C.text2, fontWeight: 800, fontSize: 16, cursor: 'pointer', borderRadius: sg === 'add' ? '6px 0 0 6px' : '0 6px 6px 0' }}>
        {sg === 'add' ? '+' : '−'}
      </button>);
  };
  return (
    <div data-bid-alts="1" style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 2 }}>{Ls('Alternates (optional)', 'Alternativas (opcional)')}</div>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 8, lineHeight: 1.4 }}>{Ls('Priced options GrayCo may pick — each one adds to or deducts from your base bid. Your base bid stays your price.', 'Opciones con precio que GrayCo puede escoger — cada una se suma o se resta de su oferta base. Su oferta base sigue siendo su precio.')}</div>
      {rows.map((r, i) => (
        <div key={r.key} data-alt-row={i + 1} style={{ border: '1px solid ' + C.line, borderRadius: 8, padding: 8, marginBottom: 8, background: C.soft }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <input type="text" data-alt-name="1" value={r.name} disabled={disabled} maxLength={200} onChange={e => set(r.key, { name: e.target.value })}
              placeholder={Ls('Alt ' + (i + 1) + ' — e.g. Type C board in breezeways', 'Alt ' + (i + 1) + ' — p. ej. Tablero tipo C en pasillos')} aria-label={Ls('Alternate name', 'Nombre de la alternativa')} style={{ ...sm, flex: '1 1 auto', width: '100%' }} />
            <button type="button" data-alt-remove="1" disabled={disabled} onClick={() => onChange(rows.filter(x => x.key !== r.key))} title={Ls('Remove this alternate', 'Quitar esta alternativa')} aria-label={Ls('Remove this alternate', 'Quitar esta alternativa')}
              style={{ flex: '0 0 40px', minHeight: 40, border: '1px solid ' + C.line, background: C.white, color: C.red, borderRadius: 6, fontWeight: 800, cursor: 'pointer' }}>✕</button>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', flex: '0 0 auto' }}>{signBtn(r, 'add')}{signBtn(r, 'deduct')}</div>
            <input type="text" inputMode="decimal" autoComplete="off" data-alt-amount="1" value={r.amount} disabled={disabled} onChange={e => set(r.key, { amount: e.target.value })}
              placeholder="$ 0.00" aria-label={Ls('Alternate amount', 'Monto de la alternativa')} style={{ ...sm, flex: '1 1 110px', width: 110 }} />
          </div>
          <input type="text" data-alt-note="1" value={r.note} disabled={disabled} maxLength={1000} onChange={e => set(r.key, { note: e.target.value })}
            placeholder={Ls('Note (optional)', 'Nota (opcional)')} aria-label={Ls('Alternate note', 'Nota de la alternativa')} style={{ ...sm, width: '100%' }} />
        </div>))}
      <button type="button" data-alt-add="1" disabled={disabled || rows.length >= 20} onClick={() => onChange([...rows, altBlank()])}
        style={{ minHeight: 40, padding: '6px 12px', border: '1px dashed #9CA3AF', background: C.white, color: C.text, borderRadius: 6, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
        {Ls('+ Add alternate', '+ Agregar alternativa')}
      </button>
    </div>);
}

/* the alternates of one bid, with the base ± each one (the base bid itself never changes) */
export function AltsView({ bid, compact }) {
  const alts = altsList(bid); if (!alts.length) return null;
  const base = bid && bid.amount != null && bid.amount !== '' ? Number(bid.amount) : null;
  const td = { padding: '5px 6px', borderTop: '1px solid ' + C.line, verticalAlign: 'top', fontSize: 12 };
  return (
    <div data-bid-altsview={bid.id} style={{ marginTop: 8, overflowX: 'auto' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.text2, marginBottom: 4 }}>{Ls('Alternates', 'Alternativas')} ({alts.length})</div>
      <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: compact ? 0 : 320, background: C.white, border: '1px solid ' + C.line, borderRadius: 6 }}>
        <thead><tr style={{ textAlign: 'left', color: C.text2, fontSize: 11 }}>
          <th style={{ padding: '5px 6px' }}>{Ls('Alternate', 'Alternativa')}</th><th style={{ padding: '5px 6px', textAlign: 'right' }}>{Ls('Amount', 'Monto')}</th>
          <th style={{ padding: '5px 6px', textAlign: 'right' }}>{Ls('Base ±', 'Base ±')}</th></tr></thead>
        <tbody>{alts.map((a, i) => {
          const amt = Number(a.amount) || 0, ded = a.sign === 'deduct';
          return (
            <tr key={i} data-alt-view={i + 1}>
              <td style={td}><b>{a.name}</b>{a.note ? <div style={{ color: C.text2 }}>{a.note}</div> : null}</td>
              <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', color: ded ? C.red : C.green, fontWeight: 700 }} data-alt-signed={ded ? 'deduct' : 'add'}>{ded ? '− ' : '+ '}{usd(amt)}</td>
              <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }} data-alt-total="1">{base == null ? '—' : usd(base + (ded ? -amt : amt))}</td>
            </tr>);
        })}</tbody>
      </table>
    </div>);
}
