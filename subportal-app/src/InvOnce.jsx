/* patch INVONCE (owner 12/14: "if I invite someone and it's framing and then I invite again on drywall because they do both, only send them
   the invite once"): one invite per sub per job — the sub sees every trade they were invited for (the job card, the job page, the invite
   landing page), and their bid form takes a price per trade (their own bid only; never another sub's). Staff: the job's invite list folds
   invites to subs not approved in the portal under "Not approved (N)" (no Copy Link — the link is off until approved; ✅ Approve). */
import React, { useState } from 'react';

const L = (en, es) => (typeof document !== 'undefined' && document.documentElement.lang === 'es' ? es : en);

export function myTradesOf(job) { return Array.isArray(job && job.myTrades) ? job.myTrades.filter(Boolean) : []; }

/* "You're invited for: Framing · Drywall" */
export function InvTrades({ job, trades, compact }) {
  const list = trades || myTradesOf(job);
  if (!list.length) return null;
  return (
    <div data-inv-trades={list.join('|')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: compact ? '0 0 10px' : '0 0 12px', fontSize: 12.5 }}>
      <span style={{ fontWeight: 700, color: '#065F46' }}>✉ {L('You are invited to bid', 'Le invitamos a ofertar')}:</span>
      {list.map(t => <span key={t} style={{ background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0', borderRadius: 999, padding: '2px 9px', fontWeight: 700 }}>{t}</span>)}
    </div>
  );
}

/* a price per invited trade (two or more) — optional; the Bid Amount stays the total */
export function TradeAmounts({ job, value, onChange, inputStyle }) {
  const list = myTradesOf(job);
  if (list.length < 2) return null;
  const v = {}; (value || []).forEach(x => { if (x && x.trade) v[String(x.trade).toLowerCase()] = x.amount == null ? '' : String(x.amount); });
  const set = (t, a) => onChange(list.map(tr => ({ trade: tr, amount: tr === t ? a : (v[tr.toLowerCase()] || '') })));
  return (
    <div data-trade-amounts={list.length} style={{ marginBottom: 14, padding: '10px 12px', border: '1px solid #A7F3D0', background: '#F0FDF4', borderRadius: 8 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>{L('Your price for each trade (optional)', 'Su precio por oficio (opcional)')}</div>
      {list.map(t => (
        <div key={t} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <span style={{ flex: '1 1 120px', fontSize: 13 }}>{t}</span>
          <input type="text" inputMode="decimal" placeholder="$" data-trade-amount={t} value={v[t.toLowerCase()] || ''} onChange={e => set(t, e.target.value)} style={{ ...(inputStyle || {}), width: 130, padding: '6px 8px' }} />
        </div>
      ))}
    </div>
  );
}
export function tradeAmountsOut(list) {
  return (list || []).filter(x => x && x.trade).map(x => { const n = String(x.amount == null ? '' : x.amount).replace(/[$,\s]/g, ''); return { trade: x.trade, amount: n === '' || !isFinite(+n) ? null : +n }; });
}

/* staff: invites to subs not approved in the portal (server-marked notApproved; a staff hand-add never is) */
export function splitApproved(list) { const ok = [], no = []; (list || []).forEach(i => (i && i.notApproved ? no : ok).push(i)); return { ok, no }; }
export function NotApprovedGroup({ list, api, onApproved, showToast }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  if (!list || !list.length) return null;
  async function approve(inv) {
    setBusy(inv.id);
    try { const r = await api('invite-approve', { id: inv.id }); onApproved && onApproved(inv); showToast && showToast(r.already ? L('Already approved.', 'Ya estaba aprobado.') : L('Approved — their invite link works now.', 'Aprobado — su enlace ya funciona.')); }
    catch (e) { showToast && showToast(e.message || 'Not approved.', 'error'); }
    setBusy('');
  }
  const word = s => s === 'denied' ? L('denied', 'rechazado') : s === 'archived' ? L('archived', 'archivado') : L('pending approval', 'esperando aprobación');
  return (
    <div data-inv-notapproved={list.length} style={{ marginTop: 8, border: '1px solid #FCD34D', background: '#FFFBEB', borderRadius: 6 }}>
      <button type="button" data-inv-notapproved-toggle="1" onClick={() => setOpen(!open)} aria-expanded={open} style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', padding: '8px 10px', fontWeight: 800, cursor: 'pointer', fontSize: 12.5, color: '#92400E' }}>
        {open ? '▾' : '▸'} {L('Not approved', 'No aprobados')} ({list.length}) <span style={{ fontWeight: 500 }}>— {L('their links are off until approved', 'sus enlaces están apagados hasta aprobarlos')}</span>
      </button>
      {open && list.map(inv => (
        <div key={inv.id} data-inv-notapproved-row={inv.email} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 10px', borderTop: '1px solid #FDE68A', fontSize: 12 }}>
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.company ? <><strong>{inv.company}</strong> · </> : null}{inv.email} <span style={{ color: '#92400E' }}>· {word(inv.notApproved)}</span></div>
          <button type="button" data-inv-approve={inv.email} disabled={busy === inv.id} onClick={() => approve(inv)} style={{ background: '#166534', color: '#fff', border: 'none', borderRadius: 4, padding: '4px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}>✅ {L('Approve', 'Aprobar')}</button>
        </div>
      ))}
    </div>
  );
}
