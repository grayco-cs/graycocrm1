/* patch BIDNOTE (owner 12/3: "be able to comment on the bids from here, jordans i want to say, can you please make sure labor is in there etc,
   and those should go as notifications on the sub portal and here in the bid portal for the sub").
   · BnStaff  — on every bid card in Bids received (GrayCo staff): "💬 Comment / ask the sub" → an inline box (quick notes + your own words),
                the thread under the bid ("You: … · time" / "Sub: … · time"), ↩ Retract (marks it, never deletes), "💬 1 new reply".
   · BnBadge  — "💬 1 new reply" on the sub's Activity card.
   · BnSubBanner — the sub, on that job: "GrayCo asked about your bid: …", the thread, Reply, and "Update my bid" (their bid form; what it
                was is kept as history on the server).
   · BnBell   — the sub's 🔔 in the header (unread GrayCo notes) → opens the job.
   Server: netlify/functions/_lib/bidnote.js (action 'bid-note'). Loads when the page opens / the job opens / the tab comes back into view —
   no timers. No popups. */
import React, { useState, useEffect } from 'react';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';   // patch BIDES

const C = { amber: '#B45309', amberBg: '#FFFBEB', amberLine: '#F59E0B', text: '#1F2937', text2: '#4B5563', line: '#E5E7EB', green: '#166534', greenBg: '#ECFDF5', red: '#B91C1C', white: '#fff' };
const S = { jobs: {}, jobAt: {}, mine: null, mineAt: 0, chips: [], subs: new Set(), busy: {} };
function emit() { S.subs.forEach(f => f()); }
function useBN() { const [, set] = useState(0); useEffect(() => { const f = () => set(x => x + 1); S.subs.add(f); return () => { S.subs.delete(f); }; }, []); }
export function bnLoadJob(jobId, force) {
  if (!jobId || S.busy['j' + jobId]) return Promise.resolve();
  if (!force && S.jobs[jobId] && Date.now() - (S.jobAt[jobId] || 0) < 30000) return Promise.resolve();
  S.busy['j' + jobId] = 1;
  return api('bid-note', { op: 'list', jobId }).then(r => { S.jobs[jobId] = { can: !!r.can, why: r.why || '', threads: r.threads || {} }; S.chips = r.chips || S.chips; S.jobAt[jobId] = Date.now(); emit(); })
    .catch(() => {}).then(() => { delete S.busy['j' + jobId]; });
}
export function bnLoadMine(force) {
  if (S.busy.mine) return Promise.resolve();
  if (!force && S.mine && Date.now() - S.mineAt < 30000) return Promise.resolve();
  S.busy.mine = 1;
  return api('bid-note', { op: 'mine' }).then(r => { S.mine = r.threads || []; S.mineAt = Date.now(); emit(); }).catch(() => { if (!S.mine) S.mine = []; }).then(() => { delete S.busy.mine; });
}
/* the tab comes back into view → fresh notes (no background timer) */
let hooked = false;
function hookFocus() {
  if (hooked || typeof window === 'undefined') return; hooked = true;
  const again = () => { if (document.visibilityState === 'hidden') return; Object.keys(S.jobs).forEach(id => bnLoadJob(id)); if (S.mine) bnLoadMine(); };
  window.addEventListener('focus', again); document.addEventListener('visibilitychange', again);
}
function when(t) { try { return t ? new Date(t).toLocaleString(curLang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; } catch (e) { return ''; } }
const btn = (on) => ({ border: `1px solid ${on ? C.amber : C.line}`, background: on ? C.amberBg : C.white, color: on ? C.amber : C.text, borderRadius: 999, padding: '6px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', minHeight: 32, font: 'inherit' });
const goBtn = { border: 0, background: '#D4A017', color: '#1F2937', borderRadius: 8, padding: '8px 14px', fontWeight: 700, fontSize: 13, cursor: 'pointer', minHeight: 36 };
const ghostBtn = { border: `1px solid ${C.line}`, background: C.white, color: C.text, borderRadius: 8, padding: '8px 12px', fontWeight: 600, fontSize: 13, cursor: 'pointer', minHeight: 36 };

function Thread({ list, staff, me, onRetract }) {
  if (!list || !list.length) return null;
  return (
    <div data-bn-thread="1" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
      {list.map(n => {
        const es = !staff && curLang() === 'es';   /* patch BIDES: the sub's side in Spanish (the notes themselves are about a bid — never sent to translation) */
        const who = staff ? (n.from === 'sub' ? 'Sub' : (me && n.by && n.by === me ? 'You' : (n.byName || 'GrayCo'))) : (n.from === 'sub' ? (es ? 'Usted' : 'You') : 'GrayCo');
        return (
          <div key={n.id} data-bn-note={n.id} data-bn-from={n.from} data-bn-retracted={n.retracted ? '1' : undefined}
            style={{ fontSize: 13, lineHeight: 1.45, padding: '6px 10px', borderRadius: 8, background: n.from === 'sub' ? C.greenBg : C.amberBg, borderLeft: `3px solid ${n.from === 'sub' ? '#16A34A' : C.amberLine}`, color: C.text, overflowWrap: 'anywhere' }}>
            <b>{who}:</b>{' '}
            {n.retracted ? <span style={{ textDecoration: staff ? 'line-through' : 'none', color: C.text2 }}>{staff ? n.text : (es ? 'retirado por GrayCo' : 'taken back by GrayCo')}</span> : <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span>}
            <span style={{ color: C.text2, fontSize: 11 }}> · {when(n.at)}{n.via === 'email' ? (es ? ' · por e-mail' : ' · by e-mail') : n.via === 'portal' ? (es ? ' · portal de subs' : ' · sub portal') : ''}{n.retracted && staff ? ' · retracted' + (n.retractedBy ? ' by ' + n.retractedBy : '') : ''}</span>
            {staff && n.from !== 'sub' && !n.retracted && onRetract && <button type="button" data-bn-retract={n.id} onClick={() => onRetract(n)} style={{ marginLeft: 8, border: 0, background: 'none', color: C.text2, textDecoration: 'underline', cursor: 'pointer', fontSize: 11, padding: 0 }}>↩ Retract</button>}
          </div>
        );
      })}
    </div>
  );
}

/* ── GrayCo staff: on a bid card ── */
export function BnStaff({ bid, job, me }) {
  useBN();
  useEffect(() => { hookFocus(); bnLoadJob(job.id); }, [job.id]);
  const J = S.jobs[job.id], th = (J && J.threads[bid.id]) || null;
  const [open, setOpen] = useState(false), [chips, setChips] = useState([]), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const can = !!(J && J.can);
  const put = (t) => { if (!S.jobs[job.id]) return; S.jobs[job.id] = { ...S.jobs[job.id], threads: { ...S.jobs[job.id].threads, [bid.id]: t } }; emit(); };
  function seen() { if (th && th.unread) api('bid-note', { op: 'seen', id: bid.id }).then(r => r.thread && put(r.thread)).catch(() => {}); }
  async function send() {
    if (busy) return; setErr(''); setMsg('');
    if (!chips.length && !txt.trim()) { setErr('Pick a quick note or type what to ask.'); return; }
    setBusy(true);
    try {
      const r = await api('bid-note', { op: 'add', id: bid.id, chips, text: txt, via: 'bidsite' });
      if (r.thread) put(r.thread);
      const sn = r.sent || {};
      setMsg(sn.deduped ? '✓ Added — they were messaged in the last 10 minutes, so this one is on their 🔔 and the bid site (no second e-mail / text).'
        : '✓ Sent' + [sn.notice ? ' 🔔 on their bid site & sub portal' : '', sn.mail ? ' · ✉ e-mail' : '', sn.text ? ' · 💬 text' : ''].join('') + ((sn.why || []).length ? ' (' + sn.why.join('; ') + ')' : ''));
      setChips([]); setTxt(''); setOpen(false);
    } catch (e) { setErr((e && e.message) || 'Could not send it.'); }
    setBusy(false);
  }
  async function retract(n) {
    try { const r = await api('bid-note', { op: 'retract', id: bid.id, noteId: n.id }); if (r.thread) put(r.thread); setMsg('↩ Retracted — kept, marked retracted.'); } catch (e) { setErr((e && e.message) || 'Could not retract it.'); }
  }
  const list = (th && th.comments) || [];
  return (
    <div data-bn-staff={bid.id} style={{ marginTop: 10, borderTop: `1px dashed ${C.line}`, paddingTop: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {can && !open && <button type="button" data-bn-open={bid.id} style={btn(false)} onClick={() => { setOpen(true); seen(); }}>💬 Comment / ask the sub</button>}
        {th && th.unread > 0 && <span data-bn-unread={bid.id} onClick={seen} style={{ fontSize: 12, fontWeight: 700, color: C.white, background: C.amber, borderRadius: 999, padding: '3px 10px', cursor: 'pointer' }}>💬 {th.unread} new repl{th.unread === 1 ? 'y' : 'ies'}</span>}
        {th && th.revisions > 0 && <span data-bn-revs={bid.id} style={{ fontSize: 11, color: C.text2 }}>✎ updated by the sub {th.revisions}× (history kept)</span>}
        {bid.revisesEmail && <span data-bn-revises={bid.id} style={{ fontSize: 11, color: C.text2 }}>↻ their update of the bid they e-mailed</span>}
      </div>
      <Thread list={list} staff me={me} onRetract={can ? retract : null} />
      {open && (
        <div data-bn-box={bid.id} style={{ marginTop: 8, padding: 10, border: `1px solid ${C.amberLine}`, borderRadius: 10, background: C.amberBg }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {(S.chips || []).map(c => { const on = chips.indexOf(c) > -1; return <button type="button" key={c} data-bn-chip={c} aria-pressed={on} style={btn(on)} onClick={() => setChips(on ? chips.filter(x => x !== c) : chips.concat([c]))}>{on ? '✓ ' : ''}{c}</button>; })}
          </div>
          <textarea data-bn-text={bid.id} value={txt} onChange={e => setTxt(e.target.value)} rows={3} placeholder="Your own words to the sub (optional with a quick note)"
            style={{ width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: 14, padding: 8, borderRadius: 8, border: `1px solid ${C.line}` }} />
          <div style={{ fontSize: 11, color: C.text2, margin: '4px 0 8px' }}>Goes to this sub only: 🔔 on their bid site and sub portal, one e-mail + text (texts wait 7 PM–7 AM; several notes in 10 minutes = one message). Never another sub or a customer.</div>
          {err && <div data-bn-err={bid.id} style={{ color: C.red, fontSize: 12, marginBottom: 6 }}>{err}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" data-bn-send={bid.id} disabled={busy} style={goBtn} onClick={send}>{busy ? 'Sending…' : '💬 Send to the sub'}</button>
            <button type="button" data-bn-cancel={bid.id} style={ghostBtn} onClick={() => { setOpen(false); setErr(''); }}>Cancel</button>
          </div>
        </div>
      )}
      {!open && err && <div data-bn-err={bid.id} style={{ color: C.red, fontSize: 12, marginTop: 6 }}>{err}</div>}
      {msg && <div data-bn-msg={bid.id} style={{ color: C.green, fontSize: 12, marginTop: 6 }}>{msg}</div>}
    </div>
  );
}
/* ── GrayCo staff: the Activity card ── */
export function BnBadge({ jobId, bidId }) {
  useBN();
  useEffect(() => { hookFocus(); bnLoadJob(jobId); }, [jobId]);
  const th = S.jobs[jobId] && S.jobs[jobId].threads[bidId];
  if (!th || !th.unread) return null;
  return <span data-bn-badge={bidId} style={{ fontSize: 11, fontWeight: 700, color: C.white, background: C.amber, padding: '3px 10px', borderRadius: 999 }}>💬 {th.unread} new repl{th.unread === 1 ? 'y' : 'ies'}</span>;
}

/* ── the sub ── */
const SUBT = {
  en: { asked: 'GrayCo asked about your bid', reply: 'Reply', ph: 'Your answer to GrayCo', update: '✎ Update my bid', sent: 'Sent to GrayCo', need: 'Type your answer.', bell: 'Notes from GrayCo' },
  es: { asked: 'GrayCo preguntó sobre su oferta', reply: 'Responder', ph: 'Su respuesta a GrayCo', update: '✎ Actualizar mi oferta', sent: 'Enviado a GrayCo', need: 'Escriba su respuesta.', bell: 'Notas de GrayCo' },
};
export function BnSubBanner({ job, lang, showToast }) {
  useBN();
  useEffect(() => { hookFocus(); bnLoadMine(); }, [job.id]);
  const L = SUBT[lang === 'es' ? 'es' : 'en'];
  const list = (S.mine || []).filter(x => x.jobId === job.id);
  const [txt, setTxt] = useState({}), [busy, setBusy] = useState(false);
  useEffect(() => { list.forEach(x => { if (x.unread) { x.unread = 0; api('bid-note', { op: 'seen', id: x.bidId }).catch(() => {}); } }); }, [list.length, job.id]);   // eslint-disable-line
  if (!list.length) return null;
  async function reply(x) {
    const v = String(txt[x.bidId] || '').trim(); if (!v) { showToast && showToast(L.need, 'error'); return; }
    setBusy(true);
    try { const r = await api('bid-note', { op: 'reply', id: x.bidId, text: v }); S.mine = (S.mine || []).map(y => y.bidId === x.bidId ? { ...y, comments: r.comments || y.comments, unread: 0 } : y); emit(); setTxt({ ...txt, [x.bidId]: '' }); showToast && showToast(L.sent); }
    catch (e) { showToast && showToast((e && e.message) || 'Error', 'error'); }
    setBusy(false);
  }
  function update() {
    const f = document.querySelector('[data-bid-form="1"]'); if (!f) return;
    try { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { f.scrollIntoView(); }
    const i = f.querySelector('input'); if (i) setTimeout(() => { try { i.focus({ preventScroll: true }); } catch (e) {} }, 400);
  }
  return (
    <div data-bn-banner={job.id} style={{ marginBottom: 18, padding: 14, borderRadius: 10, border: `1px solid ${C.amberLine}`, borderLeft: `5px solid ${C.amber}`, background: C.amberBg }}>
      {list.map(x => {
        const last = (x.comments || []).filter(n => n.from !== 'sub' && !n.retracted).pop();
        return (
          <div key={x.bidId} data-bn-sub={x.bidId}>
            <div style={{ fontWeight: 700, color: C.amber, marginBottom: 4 }}>💬 {L.asked}{last ? ': ' : ''}{last ? <span style={{ color: C.text, fontWeight: 600 }}>{last.text}</span> : null}</div>
            <Thread list={x.comments} staff={false} />
            <textarea data-bn-reply-text={x.bidId} rows={2} value={txt[x.bidId] || ''} onChange={e => setTxt({ ...txt, [x.bidId]: e.target.value })} placeholder={L.ph}
              style={{ width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: 15, padding: 8, borderRadius: 8, border: `1px solid ${C.line}`, marginTop: 8 }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <button type="button" data-bn-reply={x.bidId} disabled={busy} style={goBtn} onClick={() => reply(x)}>{L.reply}</button>
              {!job.biddingClosed && <button type="button" data-bn-update={x.bidId} style={ghostBtn} onClick={update}>{L.update}</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function BnBell({ jobs, lang, onOpen }) {
  useBN();
  useEffect(() => { hookFocus(); bnLoadMine(); }, []);
  const L = SUBT[lang === 'es' ? 'es' : 'en'];
  const un = (S.mine || []).filter(x => x.unread > 0);
  if (!un.length) return null;
  const go = () => { const j = (jobs || []).find(x => x.id === un[0].jobId); if (j) onOpen(j); };
  return (
    <button type="button" data-bn-bell={un.length} onClick={go} title={L.bell} aria-label={L.bell + ': ' + un.length}
      style={{ minHeight: 40, padding: '0 12px', fontSize: 14, fontWeight: 700, cursor: 'pointer', background: C.amberBg, color: C.amber, border: `1px solid ${C.amberLine}`, borderRadius: 999 }}>
      🔔 {un.length}
    </button>
  );
}
