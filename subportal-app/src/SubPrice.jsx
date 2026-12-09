/* ============================================================================
   patch SUBPRICE (owner 12/9: "On the sub portal I want a description for these companies to describe what they do when they sign up, if
   they can add prices for what they do, and they also can update their profiles with pricing.")
   · Sign-up: "What your company does *" (2–5 sentences, 40–1000 characters) and "💲 Your prices (optional)" — rows of trade · item /
     work (a supplier: material / product) · unit · price · notes, + "Call for price"; a supplier adds a delivery fee / minimum order.
   · My Profile: the same, editable any time; each price shows "updated <date>"; "Prices last updated <date>"; the earlier prices (archived
     on the server, never purged).
   · An existing sub / supplier without them: a one-time banner (dismissible) — nothing is e-mailed or texted.
   · GrayCo staff (Owners / executives / office / estimators / PMs — the server gives the prices only to them): the description and prices on
     the sub's card, a trade filter with "has prices" and lowest / median per unit across subs, and "📋 Use as reference" in an estimate
     (the number with its source + date; never filled into the estimate).
   Sub-typed text is plain text: React escapes it; the rules (limits, dollars ≥ 0) are /subprice-core.js, the same file the server uses.
   ============================================================================ */
import React, { useState } from 'react';
import '../../subprice-core.js';
import { api } from './auth.js';
import { curLang, tradeDict, fmtDate } from './i18n.jsx';

const SP = () => (typeof window !== 'undefined' && window._gcSubPrice) || null;
const C = { navy: '#140665', gold: '#D4A017', goldDk: '#A07509', goldSoft: '#FFF4D6', border: '#EDE9E0', text: '#0F172A', text2: '#64748B', red: '#B91C1C', redSoft: '#FEE2E2', green: '#15803D', cream: '#FBFAF7', font: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" };
const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', fontSize: 14, border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: C.text, fontFamily: C.font };
const btn = (primary) => ({ padding: '8px 14px', borderRadius: 8, border: primary ? 'none' : `1px solid ${C.border}`, background: primary ? C.gold : '#fff', color: primary ? C.navy : C.text, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: C.font });

const W = {
  en: {
    descLabel: 'What your company does', descHintSub: 'A short description, 2–5 sentences: the work you do, the kind of jobs, your crew and equipment.', descHintSup: 'A short description, 2–5 sentences: what you sell, delivery area, how to order.',
    descPhSub: 'Example: We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts and scaffolding. We also do metal stud framing and acoustical ceilings.',
    descPhSup: 'Example: We supply roofing and siding materials — shingles, underlayment, metal panels and trim — with jobsite delivery across West Tennessee. Same-day pickup at our yard.',
    descNeed: 'Tell us what your company does (a short description).', descShort: 'Please write at least 40 characters (2–5 sentences).', descLong: 'At most 1000 characters.', chars: 'characters',
    pricesTitle: '💲 Your prices (optional — helps us send you the right jobs)', pricesHintSub: 'Add what you charge for the work you do. You can change these any time on My Profile.', pricesHintSup: 'Add your prices for the materials / products you sell. You can change these any time on My Profile.',
    colTrade: 'Trade', colItem: 'Item / work', colItemSup: 'Material / product', colUnit: 'Unit', colPrice: 'Price ($)', colNotes: 'Notes', call: 'Call for price', noTrade: '— trade —',
    itemPh: ['Hang & finish drywall', 'Tear-off & reshingle'], itemPhSup: 'Drywall 1/2" 4x8 sheet', notesPh: 'Min. charge? Includes materials or labor only?', notesPhSup: 'Lead time, brand, pickup / delivered',
    addRow: '+ Add a price', remove: 'Remove', big: 'Over $1,000,000 — is that right?', priceBad: 'Enter a dollar amount (0 or more), or tick "Call for price".', itemNeed: 'What is this price for?',
    deliveryFee: 'Delivery fee ($)', minOrder: 'Minimum order ($)', supTerms: 'Delivery fee / minimum order',
    profileTitle: 'What we do & our prices', lastUpd: 'Prices last updated', updated: 'updated', noPrices: 'No prices yet.', noDesc: 'No description yet — tell GrayCo what your company does.',
    edit: '✎ Edit', save: 'Save', cancel: 'Cancel', saved: 'Saved.', history: 'Earlier prices', histHide: 'Hide earlier prices', histNone: 'No earlier prices.', histChanged: 'changed', histRemoved: 'removed', loading: 'Loading…',
    privacy: '🔒 Only GrayCo staff see your prices — never other subs or customers.',
    banner: '📝 Add a short description, your service area and your prices', bannerBody: 'Tell GrayCo what your company does, where you work and what you charge — it helps us send you the right jobs.', bannerGo: 'Add them now', bannerNo: 'Not now',
    staffDesc: 'What they do', staffPrices: 'Prices', hasPrices: 'Has prices', allTrades: 'All trades', search: 'Search company, item…', statsFor: 'Across subs', lowest: 'lowest', median: 'median', prices: 'prices', subsN: 'subs', price1: 'price', sub1: 'sub',
    staffOnly: 'Staff only — never shown to customers or other subs.', none: 'None match.', useRef: '📋 Use as reference', refTitle: 'Sub price lists (reference)', refNote: 'Reference only — never added to the estimate.', source: 'Source', priceList: 'price list', hideRef: 'Hide',
    perUnit: 'per', delivery: 'Delivery fee', minimum: 'Minimum order',
  },
  es: {
    descLabel: 'Qué hace su compañía', descHintSub: 'Una descripción corta, de 2 a 5 oraciones: el trabajo que hace, el tipo de obras, su cuadrilla y su equipo.', descHintSup: 'Una descripción corta, de 2 a 5 oraciones: qué vende, a dónde entrega, cómo pedir.',
    descPhSub: 'Ejemplo: Colgamos y terminamos tablaroca en obras comerciales y multifamiliares en el área de Memphis. Cuadrilla de 8 con nuestros propios elevadores y andamios. También hacemos armazón de metal y plafones acústicos.',
    descPhSup: 'Ejemplo: Vendemos materiales de techo y fachada — tejas, membrana, paneles de metal y molduras — con entrega en la obra en el oeste de Tennessee. Recogida el mismo día en nuestro patio.',
    descNeed: 'Díganos qué hace su compañía (una descripción corta).', descShort: 'Escriba al menos 40 caracteres (de 2 a 5 oraciones).', descLong: 'Máximo 1000 caracteres.', chars: 'caracteres',
    pricesTitle: '💲 Sus precios (opcional — nos ayuda a enviarle los trabajos correctos)', pricesHintSub: 'Agregue lo que cobra por el trabajo que hace. Puede cambiarlos cuando quiera en Mi Perfil.', pricesHintSup: 'Agregue sus precios de los materiales / productos que vende. Puede cambiarlos cuando quiera en Mi Perfil.',
    colTrade: 'Oficio', colItem: 'Concepto / trabajo', colItemSup: 'Material / producto', colUnit: 'Unidad', colPrice: 'Precio ($)', colNotes: 'Notas', call: 'Llamar para precio', noTrade: '— oficio —',
    itemPh: ['Colgar y terminar tablaroca', 'Quitar y poner teja nueva'], itemPhSup: 'Hoja de tablaroca 1/2" 4x8', notesPh: '¿Cargo mínimo? ¿Incluye materiales o solo mano de obra?', notesPhSup: 'Tiempo de entrega, marca, recogida / entregado',
    addRow: '+ Agregar un precio', remove: 'Quitar', big: 'Más de $1,000,000 — ¿es correcto?', priceBad: 'Escriba una cantidad en dólares (0 o más), o marque "Llamar para precio".', itemNeed: '¿Para qué es este precio?',
    deliveryFee: 'Cargo de entrega ($)', minOrder: 'Pedido mínimo ($)', supTerms: 'Cargo de entrega / pedido mínimo',
    profileTitle: 'Lo que hacemos y nuestros precios', lastUpd: 'Precios actualizados el', updated: 'actualizado el', noPrices: 'Todavía no hay precios.', noDesc: 'Todavía no hay descripción — dígale a GrayCo qué hace su compañía.',
    edit: '✎ Editar', save: 'Guardar', cancel: 'Cancelar', saved: 'Guardado.', history: 'Precios anteriores', histHide: 'Ocultar precios anteriores', histNone: 'No hay precios anteriores.', histChanged: 'cambiado', histRemoved: 'quitado', loading: 'Cargando…',
    privacy: '🔒 Solo el personal de GrayCo ve sus precios — nunca otros subcontratistas ni clientes.',
    banner: '📝 Agregue una descripción corta, su área de servicio y sus precios', bannerBody: 'Dígale a GrayCo qué hace su compañía, dónde trabaja y cuánto cobra — nos ayuda a enviarle los trabajos correctos.', bannerGo: 'Agregarlos ahora', bannerNo: 'Ahora no',
    staffDesc: 'Qué hacen', staffPrices: 'Precios', hasPrices: 'Con precios', allTrades: 'Todos los oficios', search: 'Buscar compañía, concepto…', statsFor: 'Entre subcontratistas', lowest: 'más bajo', median: 'mediana', prices: 'precios', subsN: 'subcontratistas', price1: 'precio', sub1: 'subcontratista',
    staffOnly: 'Solo personal — nunca se muestra a clientes ni a otros subcontratistas.', none: 'Ninguno coincide.', useRef: '📋 Usar como referencia', refTitle: 'Listas de precios de subcontratistas (referencia)', refNote: 'Solo referencia — nunca se agrega al estimado.', source: 'Fuente', priceList: 'lista de precios', hideRef: 'Ocultar',
    perUnit: 'por', delivery: 'Cargo de entrega', minimum: 'Pedido mínimo',
  },
};
export function spW() { return W[curLang() === 'es' ? 'es' : 'en']; }
const unitL = u => { const s = SP(); return s ? s.unitLabel(u, curLang()) : u; };
const tradeL = t => (t && tradeDict(t)) || t;
const usd = n => { const s = SP(); return s ? s.usd(n) : '$' + n; };
const day = v => v ? fmtDate(String(v).slice(0, 10)) : '';
const units = kind => { const s = SP(); return s ? s.UNITS[kind === 'supplier' ? 'supplier' : 'sub'] : ['each']; };
let rowN = 0;
export function spBlankRow(trade, kind) { rowN++; return { id: 'n' + Date.now().toString(36) + rowN, trade: trade || '', item: '', unit: kind === 'supplier' ? 'each' : 'sq ft', price: '', call: false, notes: '' }; }
/* a row as the form holds it (price as typed) → its problem, or '' */
export function spRowErr(r) {
  const s = SP(); if (!s) return '';
  const blank = !String(r.item || '').trim() && (r.price === '' || r.price == null) && !String(r.notes || '').trim() && !r.call;
  if (blank) return '';
  if (!String(r.item || '').trim()) return 'itemNeed';
  if (r.call) return '';
  const m = s.money(r.price);
  if (m == null || m !== m) return 'priceBad';
  return '';
}
/* the description's problem ('' | 'descNeed' | 'descShort' | 'descLong') */
export function spDescErr(v) { const s = SP(); if (!s) return ''; const e = s.descCheck(v).err; return e ? ({ need: 'descNeed', short: 'descShort', long: 'descLong' })[e] : ''; }
/* the rows to send (blank rows left out; prices as numbers) */
export function spRowsOut(rows) { const s = SP(); return (rows || []).filter(r => !(!String(r.item || '').trim() && (r.price === '' || r.price == null) && !String(r.notes || '').trim() && !r.call))
  .map(r => ({ id: /^[A-Za-z0-9_-]{1,40}$/.test(String(r.id || '')) && !/^n/.test(String(r.id)) ? r.id : undefined, trade: r.trade || '', item: r.item || '', unit: r.unit || '', price: r.call ? null : (s ? s.money(r.price) : r.price), call: !!r.call, notes: r.notes || '' })); }
const rowsIn = rows => (rows || []).map(r => ({ id: r.id, trade: r.trade || '', item: r.item || '', unit: r.unit || '', price: r.price == null ? '' : String(r.price), call: r.call === true, notes: r.notes || '', updatedAt: r.updatedAt || '' }));

/* ── the description box ── */
export function SpDesc({ value, onChange, kind, showErr }) {
  const L = spW(), n = String(value || '').length, err = showErr ? spDescErr(value) : '';
  return (
    <div data-sp-desc-wrap="1" style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: C.text2, marginBottom: 6 }}>{L.descLabel} <span style={{ color: C.red }}>*</span></label>
      <textarea data-sp-desc="1" data-su="description" rows={4} maxLength={1000} value={value || ''} placeholder={kind === 'supplier' ? L.descPhSup : L.descPhSub}
        onChange={e => onChange(e.target.value)} style={{ ...inp, resize: 'vertical', minHeight: 92, lineHeight: 1.45, borderColor: err ? C.red : C.border }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: C.text2, marginTop: 4 }}>
        <span>{err ? <span data-sp-desc-err="1" style={{ color: C.red, fontWeight: 600 }}>{L[err]}</span> : (kind === 'supplier' ? L.descHintSup : L.descHintSub)}</span>
        <span style={{ whiteSpace: 'nowrap', color: n && n < 40 ? C.goldDk : C.text2 }}>{n} / 1000</span>
      </div>
    </div>
  );
}

/* ── the price rows (sign-up and My Profile) ── */
export function SpPrices({ rows, setRows, trades, kind, terms, setTerms, showErr, dates }) {
  const L = spW(), sup = kind === 'supplier', tl = (trades || []).filter(Boolean);
  const set = (i, k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const big = r => { const s = SP(); const m = s && !r.call ? s.money(r.price) : null; return typeof m === 'number' && m > 1000000; };
  return (
    <div data-sp-prices="1" style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, marginBottom: 16, background: C.cream }}>
      <div style={{ fontWeight: 700, fontSize: 14, color: C.text, marginBottom: 4 }}>{L.pricesTitle}</div>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 10 }}>{sup ? L.pricesHintSup : L.pricesHintSub} {L.privacy}</div>
      {rows.map((r, i) => {
        const e = showErr ? spRowErr(r) : '';
        return (
          <div key={r.id || i} data-sp-row={i} style={{ background: '#fff', border: `1px solid ${e ? C.red : C.border}`, borderRadius: 8, padding: 10, marginBottom: 8 }}>
            <div className="sp-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              {!sup && <label style={{ fontSize: 11, color: C.text2, fontWeight: 600 }}>{L.colTrade}
                <select data-sp-f="trade" value={r.trade} onChange={ev => set(i, 'trade', ev.target.value)} style={{ ...inp, marginTop: 3 }}>
                  <option value="">{L.noTrade}</option>
                  {tl.concat(r.trade && tl.indexOf(r.trade) < 0 ? [r.trade] : []).map(t => <option key={t} value={t}>{tradeL(t)}</option>)}
                </select></label>}
              <label style={{ fontSize: 11, color: C.text2, fontWeight: 600, gridColumn: 'span 2' }}>{sup ? L.colItemSup : L.colItem}
                <input data-sp-f="item" maxLength={120} value={r.item} placeholder={sup ? L.itemPhSup : L.itemPh[i % 2]} onChange={ev => set(i, 'item', ev.target.value)} style={{ ...inp, marginTop: 3 }} /></label>
              <label style={{ fontSize: 11, color: C.text2, fontWeight: 600 }}>{L.colUnit}
                <select data-sp-f="unit" value={r.unit} onChange={ev => set(i, 'unit', ev.target.value)} style={{ ...inp, marginTop: 3 }}>
                  {units(kind).concat(r.unit && units(kind).indexOf(r.unit) < 0 ? [r.unit] : []).map(u => <option key={u} value={u}>{unitL(u)}</option>)}
                </select></label>
              <label style={{ fontSize: 11, color: C.text2, fontWeight: 600 }}>{L.colPrice}
                <input data-sp-f="price" inputMode="decimal" disabled={r.call} value={r.call ? '' : r.price} placeholder={r.call ? L.call : '0.00'} onChange={ev => set(i, 'price', ev.target.value)} style={{ ...inp, marginTop: 3, background: r.call ? '#f1f5f9' : '#fff' }} /></label>
              <label style={{ fontSize: 11, color: C.text2, fontWeight: 600, gridColumn: 'span 2' }}>{L.colNotes}
                <input data-sp-f="notes" maxLength={300} value={r.notes} placeholder={sup ? L.notesPhSup : L.notesPh} onChange={ev => set(i, 'notes', ev.target.value)} style={{ ...inp, marginTop: 3 }} /></label>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 6, fontSize: 12 }}>
              <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer', color: C.text }}><input type="checkbox" data-sp-f="call" checked={!!r.call} onChange={ev => set(i, 'call', ev.target.checked)} /> {L.call}</label>
              {dates && r.updatedAt ? <span data-sp-upd={i} style={{ color: C.text2 }}>{L.updated} {day(r.updatedAt)}</span> : null}
              {big(r) && <span data-sp-big={i} style={{ color: C.goldDk, fontWeight: 700 }}>⚠ {L.big}</span>}
              {e && <span data-sp-err={i} style={{ color: C.red, fontWeight: 600 }}>{L[e]}</span>}
              <button type="button" data-sp-del={i} onClick={() => setRows(rows.filter((_, j) => j !== i))} style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: C.red, cursor: 'pointer', fontWeight: 700, fontSize: 12 }}>✕ {L.remove}</button>
            </div>
          </div>
        );
      })}
      <button type="button" data-sp-add="1" onClick={() => setRows(rows.concat([spBlankRow(sup ? '' : (tl[0] || ''), kind)]))} disabled={rows.length >= 100} style={btn(false)}>{L.addRow}</button>
      {sup && setTerms && (
        <div data-sp-terms="1" style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.text, marginBottom: 6 }}>{L.supTerms}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: 11, color: C.text2, fontWeight: 600 }}>{L.deliveryFee}<input data-sp-f="deliveryFee" inputMode="decimal" value={terms.deliveryFee} placeholder="0.00" onChange={ev => setTerms({ ...terms, deliveryFee: ev.target.value })} style={{ ...inp, marginTop: 3 }} /></label>
            <label style={{ fontSize: 11, color: C.text2, fontWeight: 600 }}>{L.minOrder}<input data-sp-f="minOrder" inputMode="decimal" value={terms.minOrder} placeholder="0.00" onChange={ev => setTerms({ ...terms, minOrder: ev.target.value })} style={{ ...inp, marginTop: 3 }} /></label>
          </div>
        </div>
      )}
    </div>
  );
}
/* the sign-up form's check → '' or the first problem's words */
export function spSignupErr(desc, rows, terms, kind) {
  const L = spW(), d = spDescErr(desc); if (d) return L[d];
  const bad = (rows || []).map(spRowErr).find(Boolean); if (bad) return L[bad];
  if (kind === 'supplier' && terms) { const s = SP(); for (const k of ['deliveryFee', 'minOrder']) { const m = s ? s.money(terms[k]) : null; if (m !== m) return L.priceBad; } }
  return '';
}
export function spTermsOut(terms) { const s = SP(); const o = {}; ['deliveryFee', 'minOrder'].forEach(k => { const m = s ? s.money(terms && terms[k]) : null; o[k] = m === m ? m : null; }); return o; }

/* ── a read-only price list (My Profile, staff) ── */
function PriceList({ rows, sup, staff }) {
  const L = spW();
  if (!rows || !rows.length) return <div data-sp-noprices="1" style={{ fontSize: 13, color: C.text2 }}>{L.noPrices}</div>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table data-sp-table="1" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead><tr>{(sup ? [] : [L.colTrade]).concat([sup ? L.colItemSup : L.colItem, L.colPrice, L.colNotes]).map(h => <th key={h} style={{ textAlign: 'left', fontSize: 10, textTransform: 'uppercase', color: C.text2, padding: '4px 6px', borderBottom: `1px solid ${C.border}` }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.id || i} data-sp-line={i}>
            {!sup && <td style={{ padding: '5px 6px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'top' }}>{tradeL(r.trade) || '—'}</td>}
            <td style={{ padding: '5px 6px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'top', overflowWrap: 'anywhere' }}>{r.item}</td>
            <td style={{ padding: '5px 6px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'top', whiteSpace: 'nowrap', fontWeight: 700 }}>{r.call ? L.call : usd(r.price) + ' / ' + unitL(r.unit || 'each')}</td>
            <td style={{ padding: '5px 6px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'top', overflowWrap: 'anywhere', color: C.text2 }}>{r.notes}{r.updatedAt ? <div data-sp-upd-ro={i} style={{ fontSize: 11 }}>{L.updated} {day(r.updatedAt)}</div> : null}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
function Terms({ u }) {
  const L = spW(), has = typeof u.deliveryFee === 'number' || typeof u.minOrder === 'number';
  if (!has) return null;
  return <div data-sp-terms-ro="1" style={{ fontSize: 13, marginTop: 6 }}>{typeof u.deliveryFee === 'number' ? L.delivery + ': ' + usd(u.deliveryFee) : ''}{typeof u.deliveryFee === 'number' && typeof u.minOrder === 'number' ? ' · ' : ''}{typeof u.minOrder === 'number' ? L.minimum + ': ' + usd(u.minOrder) : ''}</div>;
}
function History({ id, sup }) {
  const L = spW(), [h, setH] = useState(null), [open, setOpen] = useState(false);
  function toggle() { if (open) { setOpen(false); return; } setOpen(true); if (!h) api('subprice-hist', id ? { id } : {}).then(r => setH((r && r.items) || [])).catch(() => setH([])); }
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" data-sp-hist="1" onClick={toggle} style={{ background: 'transparent', border: 'none', color: C.goldDk, fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: 12 }}>{open ? L.histHide : '🕘 ' + L.history}</button>
      {open && (h === null ? <div style={{ fontSize: 12, color: C.text2 }}>{L.loading}</div> : !h.length ? <div data-sp-hist-none="1" style={{ fontSize: 12, color: C.text2 }}>{L.histNone}</div> :
        <div data-sp-hist-list="1" style={{ fontSize: 12, color: C.text2, marginTop: 4 }}>{h.slice().reverse().slice(0, 60).map((r, i) => (
          <div key={i} style={{ padding: '2px 0' }}>{day(r.archivedAt)} · {r.why === 'removed' ? L.histRemoved : L.histChanged}: {sup ? '' : (tradeL(r.trade) ? tradeL(r.trade) + ' · ' : '')}{r.item} — {r.call ? L.call : usd(r.price) + ' / ' + unitL(r.unit || 'each')} <span style={{ color: '#94A3B8' }}>({L.updated} {day(r.updatedAt)})</span></div>))}</div>)}
    </div>
  );
}

/* ── My Profile: what we do + our prices (the sub / supplier) ── */
export function SpProfileCard({ user, onSave, showToast }) {
  const L = spW(), sup = user.role === 'supplier', s = SP();
  const [ed, setEd] = useState(null);
  const [showErr, setShowErr] = useState(false);
  const start = () => { setShowErr(false); setEd({ desc: user.description || '', rows: (user.prices || []).length ? rowsIn(user.prices) : [spBlankRow(sup ? '' : ((user.trades || [])[0] || ''), user.role)], terms: { deliveryFee: user.deliveryFee == null ? '' : String(user.deliveryFee), minOrder: user.minOrder == null ? '' : String(user.minOrder) } }); };
  function save() {
    setShowErr(true);
    const e = spSignupErr(ed.desc, ed.rows, ed.terms, user.role);
    if (e) { showToast(e, 'error'); return; }
    /* dates the way the server stamps them, so the page shows them at once (the server's own stamps win on the next load) */
    const out = spRowsOut(ed.rows), now = new Date().toISOString(), old = {}; (user.prices || []).forEach(r => { old[r.id] = r; });
    const same = (a, b) => b && a.trade === (b.trade || '') && a.item === b.item && (a.unit || '') === (b.unit || '') && (a.call ? null : a.price) === (b.call ? null : b.price) && !!a.call === !!b.call && (a.notes || '') === (b.notes || '');
    const prices = out.map(r => { const o = r.id && old[r.id]; return { ...r, id: r.id || ('p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), createdAt: (o && o.createdAt) || now, updatedAt: same(r, o) ? o.updatedAt : now }; });
    const patch = { description: s ? s.plain(ed.desc, 1000, true) : ed.desc, prices, pricesUpdatedAt: (s && s.lastUpdated(prices)) || user.pricesUpdatedAt || '', spBannerOffAt: user.spBannerOffAt || now };
    if (sup) Object.assign(patch, spTermsOut(ed.terms));
    onSave(patch); setEd(null); showToast(L.saved);
  }
  const last = user.pricesUpdatedAt || (s ? s.lastUpdated(user.prices) : '');
  return (
    <div id="sp-profile" data-sp-profile="1" style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: 22, marginBottom: 16, boxShadow: '0 1px 2px rgba(15,23,42,.04)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'start' }}>
        <div style={{ fontFamily: "'Oswald', 'Arial Narrow', sans-serif", fontSize: 16, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: C.navy }}>💲 {L.profileTitle}</div>
        {!ed && <button type="button" data-sp-edit="1" onClick={start} style={btn(false)}>{L.edit}</button>}
      </div>
      {ed ? (
        <div style={{ marginTop: 12 }}>
          <SpDesc value={ed.desc} onChange={v => setEd({ ...ed, desc: v })} kind={user.role} showErr={showErr} />
          <SpPrices rows={ed.rows} setRows={r => setEd({ ...ed, rows: r })} trades={user.trades || []} kind={user.role} terms={ed.terms} setTerms={tm => setEd({ ...ed, terms: tm })} showErr={showErr} dates />
          <div style={{ display: 'flex', gap: 8 }}><button type="button" data-sp-save="1" onClick={save} style={btn(true)}>{L.save}</button><button type="button" onClick={() => setEd(null)} style={btn(false)}>{L.cancel}</button></div>
        </div>
      ) : (
        <div style={{ marginTop: 10 }}>
          <div data-sp-desc-ro="1" style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', color: user.description ? C.text : C.text2, marginBottom: 12, overflowWrap: 'anywhere' }}>{user.description || L.noDesc}</div>
          {last ? <div data-sp-last="1" style={{ fontSize: 12, color: C.text2, marginBottom: 6 }}>{L.lastUpd} {day(last)}</div> : null}
          <PriceList rows={user.prices} sup={sup} />
          {sup && <Terms u={user} />}
          <div style={{ fontSize: 12, color: C.text2, marginTop: 8 }}>{L.privacy}</div>
          <History sup={sup} />
        </div>
      )}
    </div>
  );
}

/* ── the one-time banner for an existing sub / supplier ── */
/* patch SUBUX: the banner names only what is still missing — a sub who gave the description and the area at sign-up was asked for all three */
function spBannerTitle(user, L) {
  const es = L === W.es, u = user || {};
  const miss = [];
  if (!String(u.description || '').trim()) miss.push(es ? 'una descripción corta' : 'a short description');
  if (!String(u.serviceArea || '').trim() && !(Array.isArray(u.serviceAreas) && u.serviceAreas.length) && !(u.travelMiles > 0)) miss.push(es ? 'su área de servicio' : 'your service area');
  if (!(Array.isArray(u.prices) && u.prices.length)) miss.push(es ? 'sus precios' : 'your prices');
  if (miss.length === 3) return L.banner;
  if (miss.length === 1 && /prices|precios/.test(miss[0])) return es ? '💲 Agregue sus precios (opcional)' : '💲 Add your prices (optional)';
  return '📝 ' + (es ? 'Agregue ' : 'Add ') + miss.join(es ? ' y ' : ' and ');
}
export function SpBanner({ user, onGo, onDismiss }) {
  const L = spW(), s = SP();
  if (!s || !s.needsNudge(user)) return null;
  return (
    <div id="sp-banner" data-sp-banner="1" role="status" style={{ background: C.goldSoft, border: `1px solid ${C.gold}`, borderRadius: 12, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontFamily: C.font }}>
      <div style={{ flex: '1 1 260px' }}><div style={{ fontWeight: 800, color: C.navy, fontSize: 14 }}>{spBannerTitle(user, L)}</div><div style={{ fontSize: 13, color: C.text, marginTop: 2 }}>{L.bannerBody}</div></div>
      <button type="button" data-sp-banner-go="1" onClick={onGo} style={btn(true)}>{L.bannerGo}</button>
      <button type="button" data-sp-banner-no="1" onClick={onDismiss} style={btn(false)}>{L.bannerNo}</button>
    </div>
  );
}

/* ── GrayCo staff: the filter bar (trade, has prices, search) + lowest / median per unit ── */
export function spFilter(list, f) {
  const s = SP(); if (!s || !f) return list;
  const q = String(f.q || '').trim().toLowerCase();
  return list.filter(u => {
    const rows = u.prices || [];
    if (f.has && !rows.length) return false;
    if (f.trade && !((u.trades || []).some(t => s.tradeHit(t, f.trade)) || rows.some(r => s.tradeHit(r.trade, f.trade)))) return false;
    if (q && ![u.company, u.dbaName, u.name, u.description].concat(rows.map(r => r.item + ' ' + r.trade + ' ' + r.notes)).join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
}
export function SpStaffBar({ users, f, setF }) {
  const L = spW(), s = SP();
  if (!s) return null;
  const withP = (users || []).filter(u => (u.prices || []).length);
  const trades = Array.from(new Set((users || []).flatMap(u => (u.trades || []).filter(Boolean)).concat(s.tradesOf(withP)))).sort();
  const st = f.trade ? s.stats(withP.map(u => ({ id: u.id, company: u.company, prices: u.prices })), f.trade) : [];
  return (
    <div data-sp-staffbar="1" style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, marginBottom: 14, fontFamily: C.font }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input data-sp-q="1" value={f.q} placeholder={L.search} onChange={e => setF({ ...f, q: e.target.value })} style={{ ...inp, flex: '2 1 200px', width: 'auto' }} />
        <select data-sp-trade="1" value={f.trade} onChange={e => setF({ ...f, trade: e.target.value })} style={{ ...inp, flex: '1 1 160px', width: 'auto' }}>
          <option value="">{L.allTrades}</option>{trades.map(t => <option key={t} value={t}>{tradeL(t)}</option>)}
        </select>
        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" data-sp-has="1" checked={!!f.has} onChange={e => setF({ ...f, has: e.target.checked })} /> 💲 {L.hasPrices} ({withP.length})</label>
      </div>
      {f.trade && (
        <div data-sp-stats="1" style={{ marginTop: 10, fontSize: 13 }}>
          <b>{L.statsFor} — {tradeL(f.trade)}:</b>{' '}
          {st.length ? st.map(g => <span key={g.unit} data-sp-stat={g.unit} style={{ display: 'inline-block', margin: '3px 8px 3px 0', padding: '3px 8px', borderRadius: 999, background: '#f1f5f9' }}>{L.perUnit} {unitL(g.unit)}: {L.lowest} <b>{usd(g.low)}</b> ({g.lowCompany}) · {L.median} <b>{usd(g.median)}</b> · {g.n} {g.n === 1 ? L.price1 : L.prices}, {g.subs} {g.subs === 1 ? L.sub1 : L.subsN}</span>) : <span style={{ color: C.text2 }}>{L.noPrices}</span>}
          <div style={{ fontSize: 11, color: C.text2, marginTop: 4 }}>{L.staffOnly}</div>
        </div>
      )}
    </div>
  );
}
/* the sub's card (staff): what they do + prices */
export function SpStaffBox({ u }) {
  const L = spW(), sup = u.role === 'supplier', rows = u.prices || [];
  const [open, setOpen] = useState(false);
  if (!u.description && !rows.length && typeof u.deliveryFee !== 'number' && typeof u.minOrder !== 'number') return null;
  return (
    <div data-sp-staffbox={u.id} style={{ marginTop: 8, marginBottom: 8, padding: 10, border: `1px solid ${C.border}`, borderRadius: 8, background: C.cream, fontFamily: C.font }}>
      {u.description ? <div data-sp-staffdesc="1" style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><b>{L.staffDesc}:</b> {u.description}</div> : null}
      {rows.length ? (
        <div style={{ marginTop: 6 }}>
          <button type="button" data-sp-staffprices={u.id} onClick={() => setOpen(!open)} style={{ background: 'transparent', border: 'none', color: C.goldDk, fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: 13 }}>💲 {L.staffPrices} ({rows.length}){u.pricesUpdatedAt ? ' · ' + L.lastUpd + ' ' + day(u.pricesUpdatedAt) : ''} {open ? '▴' : '▾'}</button>
          {open && <div style={{ marginTop: 6 }}><PriceList rows={rows} sup={sup} staff /><History id={u.id} sup={sup} /><div style={{ fontSize: 11, color: C.text2, marginTop: 4 }}>{L.staffOnly}</div></div>}
        </div>) : null}
      {sup && <Terms u={u} />}
    </div>
  );
}

/* ── the estimate: the subs' price lists for this job's trades — a reference with source + date, never filled in ── */
export function SpEstimateRefs({ job, users }) {
  const L = spW(), s = SP();
  const [open, setOpen] = useState({});
  if (!s) return null;
  const jt = String((job && (job.tradesSought || job.trades)) || '').split(/\s*[,;\/]\s*/).filter(Boolean);
  const subs = (users || []).filter(u => (u.role === 'sub' || u.role === 'supplier') && (u.prices || []).length);
  const hit = subs.map(u => ({ u, rows: (u.prices || []).filter(r => !jt.length || jt.some(t => s.tradeHit(r.trade, t) || (u.trades || []).some(x => s.tradeHit(x, t)))) })).filter(x => x.rows.length);
  if (!hit.length) return null;
  return (
    <div data-sp-estref="1" style={{ border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 16, background: '#fff', fontFamily: C.font }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>💲 {L.refTitle}</div>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 8 }}>{L.refNote} {L.staffOnly}</div>
      {hit.slice(0, 30).map(({ u, rows }) => (
        <div key={u.id} data-sp-ref-sub={u.id} style={{ padding: '6px 0', borderTop: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
            <b>{u.company}</b><span style={{ color: C.text2 }}>{(u.trades || []).map(tradeL).join(', ')}</span>
            <button type="button" data-sp-useref={u.id} onClick={() => setOpen({ ...open, [u.id]: !open[u.id] })} style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: C.goldDk, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>{open[u.id] ? L.hideRef : L.useRef}</button>
          </div>
          {open[u.id] && <div data-sp-ref-rows={u.id} style={{ fontSize: 12, marginTop: 4 }}>{rows.map((r, i) => (
            <div key={i} style={{ padding: '2px 0' }}>{r.item}: <b>{r.call ? L.call : usd(r.price) + ' / ' + unitL(r.unit || 'each')}</b> <span style={{ color: C.text2 }}>— {L.source}: {u.company} {L.priceList}, {L.updated} {day(r.updatedAt || u.pricesUpdatedAt)}{r.notes ? ' · ' + r.notes : ''}</span></div>))}</div>}
        </div>))}
    </div>
  );
}
