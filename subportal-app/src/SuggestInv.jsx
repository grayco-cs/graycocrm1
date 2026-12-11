/* patch SUGGESTINV (owner: "when a job is on the bid portal, the CRM puts together the invite list and a person sends it with one click" —
   "dont auto email yet maybe one day"). The bid site's staff job page → ✉️ Invite subs → "📨 Suggested invites":
   · the CRM's own list (server: subportal action invite-suggest → bid-hub suggestFor, read only): approved active subs in the job's trades
     whose service area covers the job (or who have none on file), not ⛔ blocked / ⛔ Do not use, not invited yet; "⚠ License needed"
     (Electrical / HVAC / new-construction Plumbing with no license on file) shown but NOT ticked; each row says why (trade • area)
   · ticked by default, Select all / None, ONE "📨 Send N invites" → invite-send (the existing path: INVITEHOLD 6 PM – 7 AM → 7:00 AM, quiet
     hours, SUBBLOCK, ⛔ Do not use skipped, the send log), in chunks of ≤100
   · "⏰ Sends 7:00 AM" when the invites would wait; "No plans on this job yet — subs may skip it" (never blocks)
   Loads only when a person opens it — no timers, no popups. Staff only (the server answers 403 to anyone else).
   Owner 12/10: no service area on file → suggested but NOT ticked; "Select all" skips the "⚠ License needed" rows (one can still be ticked
   by hand, with the warning); ⭐ favorites (= the CRM's ⭐ Preferred flag): ☆ / ⭐ on each row (subportal action sub-star → bid-hub
   subStar, logged with who / when), starred subs first and ticked unless they need a license; "⭐ Favorites" shows only them. */
import React, { useState } from 'react';
import { api } from './auth.js';
import { rememberLoaded } from './storage.js';
import { curLang } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { teal: '#0D9488', tealDk: '#115E59', tealBg: '#F0FDFA', gold: '#D4A017', goldBg: '#FFFBEB', goldLine: '#FCD34D', amberTx: '#92400E', text: '#1F2937', text2: '#64748B', line: '#E2E8F0', green: '#166534', red: '#B91C1C', white: '#fff' };
const CHUNK = 100;

function leftText(c) {
  c = c || {}; const b = [];
  if (c.invited) b.push(c.invited + ' ' + Ls('already invited', 'ya invitados'));
  if (c.area) b.push(c.area + ' ' + Ls('outside their service area', 'fuera de su zona de servicio'));
  if (c.trade) b.push(c.trade + ' ' + Ls('not in these trades', 'no son de estos oficios'));
  if (c.inactive) b.push(c.inactive + ' ' + Ls('inactive', 'inactivos'));
  return (b.length ? Ls('Left out: ', 'Fuera de la lista: ') + b.join(' · ') + '. ' : '') + Ls('⛔ Blocked and ⛔ Do-not-use subs are never listed.', 'Los subs ⛔ bloqueados y ⛔ No usar nunca aparecen.');
}

export function SuggestInv({ job, setInvites, showToast }) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ t: '', bad: false });
  const [favOnly, setFavOnly] = useState(false);
  const [starBusy, setStarBusy] = useState('');
  async function load(keep, starred) {
    setErr('');
    try { const x = await api('invite-suggest', { jobId: job.id }); setR(x);
      setTick(prev => { const tk = {}; (x.rows || []).forEach(y => { if (keep && y.email in prev && y.email !== starred) { if (prev[y.email]) tk[y.email] = true; } else if (y.tick) tk[y.email] = true; }); return tk; }); }
    catch (e) { setR(null); setErr(e.message || Ls('Could not put the list together.', 'No se pudo armar la lista.')); }
  }
  function toggle() { if (!open && !r) load(); setOpen(!open); }
  const allRows = (r && r.rows) || [];
  const favN = allRows.filter(x => x.fav).length;
  const rows = favOnly ? allRows.filter(x => x.fav) : allRows;
  const grp = favGroupOf(job);   /* patch BIDKINDS: this job's group — a residential job stars 🏠 Residential preferred */
  async function star(x) {
    if (starBusy) return;
    setStarBusy(x.email);
    try { await api('sub-star', { crmId: x.crmId || '', email: x.email, company: x.company, on: !x.fav, group: grp });
      setMsg({ t: (x.fav ? '☆ ' : (grp === 'residential' ? '🏠 ' : '⭐ ')) + x.company + ' ' + (x.fav ? Ls('is no longer ', 'ya no es ') : Ls('is ', 'es ')) + favGroupName(grp), bad: false });
      await load(true, x.email); }
    catch (e) { setMsg({ t: e.message || Ls('Could not save the star.', 'No se pudo guardar la estrella.'), bad: true }); }
    setStarBusy('');
  }
  const picked = allRows.filter(x => tick[x.email]).map(x => x.email);
  const n = picked.length;
  async function send() {
    if (!n || busy) return;
    setBusy(true); setMsg({ t: '⏳ ' + Ls('Sending', 'Enviando') + ' ' + n + '…', bad: false });
    const got = []; let mailed = 0, queued = 0, failed = 0, skipped = 0; const notes = [];
    for (let i = 0; i < picked.length; i += CHUNK) {
      const part = picked.slice(i, i + CHUNK);
      try {
        const x = await api('invite-send', { jobId: job.id, emails: part, as: 'sub', skipDnu: true });
        (x.invites || []).forEach(g => got.push(g)); mailed += x.mailed || 0; queued += x.queued || 0; skipped += (x.skippedDnu || 0) + (x.skippedBlocked || 0);
        if (x.subBlockedMsg) notes.push(x.subBlockedMsg);
      } catch (e) { failed += part.length; notes.push(e.message || ''); }
    }
    if (got.length && setInvites) setInvites(prev => { const next = [...prev.filter(i => !got.some(g => g.id === i.id)), ...got]; try { rememberLoaded(['invites'], { invites: next }); } catch (e) { /* ignore */ } return next; });
    const t = got.length
      ? '✉️ ' + got.length + ' ' + Ls('invited', 'invitados') + (mailed ? ' · ' + mailed + ' ' + Ls('e-mailed', 'enviados') : '') + (queued ? ' · ⏰ ' + Ls('Sends 7:00 AM', 'Sale a las 7:00 AM') + ' (' + queued + ')' : '')
        + (skipped ? ' · ' + skipped + ' ' + Ls('skipped (Do not use / not a sub)', 'omitidos (No usar / no es sub)') : '') + (failed ? ' · ' + failed + ' ' + Ls('not sent (try again)', 'no enviados (intente otra vez)') : '') + (notes.filter(Boolean).length ? ' · ' + notes.filter(Boolean).join(' ') : '')
      : Ls('Nothing was sent', 'No se envió nada') + (notes.filter(Boolean).length ? ' — ' + notes.filter(Boolean).join(' ') : '');
    setMsg({ t, bad: !got.length || failed > 0 });
    if (showToast) showToast(t, got.length ? undefined : 'error');
    setBusy(false);
    await load(true);   /* the ones just invited drop off */
  }
  const pill = { border: `1px solid ${C.line}`, background: C.white, borderRadius: 999, padding: '5px 12px', cursor: 'pointer', fontWeight: 700, fontSize: 12.5, minHeight: 34, color: C.text };
  return (
    <div data-sugg="1" style={{ marginBottom: 12, border: `1px solid ${open ? C.teal : C.line}`, borderRadius: 8, background: open ? C.tealBg : C.white }}>
      <button type="button" data-sugg-open="1" onClick={toggle} style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', padding: '10px 12px', cursor: 'pointer', fontWeight: 800, fontSize: 13, color: C.tealDk, minHeight: 44 }}>
        📨 {Ls('Suggested invites', 'Invitaciones sugeridas')} <span style={{ fontWeight: 500, color: C.text2, fontSize: 12 }}>— {Ls('the subs the CRM suggests for this job; you pick, one click sends', 'los subs que el CRM sugiere para este trabajo; usted elige y un clic envía')}</span> <span style={{ float: 'right' }}>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div style={{ padding: '0 12px 12px', fontSize: 13, color: C.text }}>
          {err && <div data-sugg-err="1" style={{ color: C.red, fontWeight: 600 }}>{err}</div>}
          {!r && !err && <div style={{ color: C.text2 }}>{Ls('Putting the list together…', 'Armando la lista…')}</div>}
          {r && (
            <>
              <div data-sugg-what="1" style={{ color: C.text2, fontSize: 12.5, marginBottom: 6 }}>
                {(r.jobTrades || []).length ? <>{Ls('For', 'Para')} <b>{(r.jobTrades || []).join(', ')}</b>{r.place ? ' ' + Ls('in', 'en') + ' ' + r.place : ''}. </> : null}
                {Ls('Approved subs in these trades whose service area covers the job (or who have none on file), not invited yet — ⭐ favorites first, then past awards, then past bids. Nothing is sent until you press Send.',
                  'Subs aprobados de estos oficios cuya zona de servicio cubre el trabajo (o sin zona registrada), aún no invitados — ⭐ favoritos primero, luego premios y ofertas anteriores. No se envía nada hasta que presione Enviar.')}
              </div>
              {r.noTrades && <div data-sugg-notrades="1" style={{ background: C.goldBg, border: `1px solid ${C.goldLine}`, color: C.amberTx, borderRadius: 8, padding: '8px 10px', fontWeight: 600 }}>{Ls('This job has no trades listed yet — add them to get suggestions.', 'Este trabajo aún no tiene oficios — agréguelos para ver sugerencias.')}</div>}
              {!r.noTrades && !rows.length && <div data-sugg-none="1" style={{ margin: '8px 0' }}><b>{Ls('Nobody new to suggest.', 'Nadie nuevo que sugerir.')}</b><div style={{ color: C.text2, fontSize: 12.5 }}>{leftText(r.counts)}</div></div>}
              {rows.length > 0 && (
                <>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '8px 0 6px' }}>
                    <button type="button" data-sugg-all="1" disabled={busy} onClick={() => { const tk = {}; rows.forEach(x => { if (!x.license) tk[x.email] = true; }); setTick(tk); setMsg({ t: '', bad: false }); }} title={Ls('Every row but the ⚠ License needed ones (tick those by hand)', 'Todas menos las de ⚠ Licencia (márquelas a mano)')} style={pill}>☑ {Ls('Select all', 'Todos')}</button>
                    <button type="button" data-sugg-none-btn="1" disabled={busy} onClick={() => { setTick({}); setMsg({ t: '', bad: false }); }} style={pill}>☐ {Ls('None', 'Ninguno')}</button>
                    {favN > 0 && <button type="button" data-sugg-fav-only="1" aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)} style={{ ...pill, borderColor: favOnly ? C.gold : C.line, background: favOnly ? C.goldBg : C.white }}>⭐ {Ls('Favorites', 'Favoritos')} ({favN})</button>}
                    <span data-sugg-count={n} style={{ marginLeft: 'auto', fontWeight: 800, fontSize: 12.5, color: '#065F46', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 999, padding: '2px 10px' }}>{n} {Ls('of', 'de')} {allRows.length} {Ls('ticked', 'marcados')}</span>
                  </div>
                  <div data-sugg-list="1" style={{ border: `1px solid ${C.line}`, borderRadius: 10, background: C.white, maxHeight: rows.length > 10 ? 520 : 'none', overflow: 'auto' }}>
                    {rows.map(x => (
                      <label key={x.email} data-sugg-row={x.email} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '9px 10px', borderBottom: `1px solid #F1F5F9`, cursor: 'pointer', background: x.license ? C.goldBg : C.white }}>
                        <input type="checkbox" data-sugg-tick={x.email} checked={!!tick[x.email]} disabled={busy} onChange={e => { const v = e.target.checked; setTick(tk => ({ ...tk, [x.email]: v })); setMsg({ t: '', bad: false }); }} style={{ width: 18, height: 18, marginTop: 3, flex: 'none', accentColor: C.teal }} />
                        <FavStar on={!!x.fav} group={grp} busy={starBusy === x.email} name={x.company} onToggle={() => star(x)} data={{ 'data-sugg-star': x.email }} />
                        <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                          <b>{x.company}</b>{x.name ? <span style={{ color: C.text2 }}> · {x.name}</span> : null}<span style={{ color: C.text2 }}> · {x.email}</span>
                          {x.people ? <span style={{ color: C.text2 }}> ({x.people} {Ls('people at this company — the main contact gets it', 'personas en esta compañía — el contacto principal la recibe')})</span> : null}
                          <span data-sugg-why="1" style={{ display: 'block', color: '#0F766E', fontSize: 12.5, marginTop: 2 }}>{x.why}</span>
                          {x.license && <span data-sugg-lic="1" style={{ display: 'inline-block', marginTop: 4, background: '#FEF3C7', border: '1px solid #F59E0B', color: C.amberTx, borderRadius: 999, padding: '1px 9px', fontWeight: 700, fontSize: 11.5 }}>{x.licenseText || '⚠ License needed'} — {Ls('not ticked', 'sin marcar')}</span>}
                        </span>
                        {x.lang === 'es' && <span style={{ flex: 'none', alignSelf: 'center', border: `1px solid ${C.line}`, borderRadius: 999, padding: '0 7px', fontSize: 11, fontWeight: 700, color: '#475569' }}>ES</span>}
                      </label>
                    ))}
                  </div>
                  <div data-sugg-left="1" style={{ color: C.text2, fontSize: 12, marginTop: 6 }}>{leftText(r.counts)}</div>
                  {!(+r.plans > 0) && <div data-sugg-noplans="1" style={{ marginTop: 10, background: C.goldBg, border: `1px solid ${C.goldLine}`, color: C.amberTx, borderRadius: 8, padding: '8px 10px', fontWeight: 600 }}>⚠ {Ls('No plans on this job yet — subs may skip it', 'Este trabajo aún no tiene planos — los subs podrían saltárselo')}</div>}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                    <button type="button" data-sugg-send="1" disabled={!n || busy} onClick={send} style={{ border: '1px solid #B8860B', background: C.gold, color: C.text, borderRadius: 10, padding: '9px 16px', fontWeight: 800, fontSize: 14, cursor: !n || busy ? 'default' : 'pointer', opacity: !n || busy ? 0.5 : 1, minHeight: 42 }}>
                      📨 {Ls('Send', 'Enviar')} {n} {n === 1 ? Ls('invite', 'invitación') : Ls('invites', 'invitaciones')}
                    </button>
                    {r.hold && r.hold.held && <span data-sugg-hold="1" title={Ls('Invites made 6 PM – 7 AM wait for the morning', 'Las invitaciones de 6 PM a 7 AM esperan a la mañana')} style={{ fontWeight: 700, color: C.amberTx, background: C.goldBg, border: `1px solid ${C.goldLine}`, borderRadius: 999, padding: '3px 10px' }}>⏰ {Ls('Sends 7:00 AM', 'Sale a las 7:00 AM')}</span>}
                  </div>
                </>
              )}
              {msg.t && <div data-sugg-msg="1" role="status" style={{ marginTop: 8, fontWeight: 600, color: msg.bad ? C.red : C.green }}>{msg.t}</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
/* ☆ / ⭐ — a favorite sub (the ⭐ Preferred flag); a real button (not the row's checkbox) */
/* patch BIDKINDS (owner 12/11): two preferred groups — ⭐ Commercial preferred (the CRM's ⭐ Preferred flag, every older star) and
   🏠 Residential preferred (its own stars). Staff only; a sub never sees either. */
export function favGroupOf(job) { const v = String((job && job.projectType) || '').trim().toLowerCase(); return v === 'residential' || v === 'insurance' ? 'residential' : 'commercial'; }
export function favGroupName(g) { return g === 'residential' ? Ls('🏠 Residential preferred', '🏠 Preferido residencial') : Ls('⭐ Commercial preferred', '⭐ Preferido comercial'); }
export function FavStar({ on, busy, name, onToggle, data, group }) {
  const res = group === 'residential', gn = favGroupName(group);
  return (
    <button type="button" {...(data || {})} data-fav-on={on ? '1' : '0'} data-fav-group={res ? 'residential' : 'commercial'} aria-pressed={on} disabled={busy}
      title={on ? gn + Ls(' — tap to take off', ' — toque para quitar') : Ls('Add to ', 'Agregar a ') + gn}
      aria-label={(on ? Ls('Take off ', 'Quitar de ') : Ls('Add to ', 'Agregar a ')) + gn + ': ' + (name || '')}
      onClick={e => { e.preventDefault(); e.stopPropagation(); if (!busy && onToggle) onToggle(); }}
      style={{ flex: 'none', border: `1px solid ${on ? (res ? C.teal : C.gold) : C.line}`, background: on ? (res ? C.tealBg : C.goldBg) : C.white, color: on ? (res ? C.tealDk : '#B8860B') : C.text2, borderRadius: 999, width: 34, height: 34, fontSize: 17, lineHeight: '30px', cursor: busy ? 'default' : 'pointer', padding: 0, opacity: busy ? 0.5 : 1 }}>
      {res ? <span style={{ filter: on ? 'none' : 'grayscale(1)', opacity: on ? 1 : 0.45 }}>🏠</span> : (on ? '⭐' : '☆')}
    </button>
  );
}
/* the bid site's ⭐ list (subportal sub-favs) for the approved subs page */
export function useFavs() {
  const [st, setSt] = useState({ favs: [], favsRes: [], canStar: false, at: 0 });
  const [busy, setBusy] = useState('');
  async function reload() { try { const x = await api('sub-favs', {}); setSt({ favs: x.favs || [], favsRes: x.favsRes || [], canStar: !!x.canStar, at: Date.now() }); } catch (e) { setSt(p => ({ ...p, at: Date.now() })); } }
  React.useEffect(() => { reload(); }, []);
  const low = v => String(v || '').trim().toLowerCase();
  const hit = (l, u) => (l || []).some(f => (f.crmId && u.crmSubId && String(f.crmId) === String(u.crmSubId)) || (f.email && f.email === low(u.email)));
  function isFav(u, group) { return hit(group === 'residential' ? st.favsRes : st.favs, u); }   /* patch BIDKINDS: group 'commercial' (default) | 'residential' */
  async function toggle(u, showToast, group) {
    if (busy) return; const g = group === 'residential' ? 'residential' : 'commercial', on = !isFav(u, g); setBusy((u.id || u.email) + '|' + g);
    try { await api('sub-star', { crmId: u.crmSubId || '', email: low(u.email), company: u.company || '', on, group: g }); await reload(); if (showToast) showToast((u.company || u.email) + ' — ' + (on ? Ls('added to ', 'agregado a ') : Ls('taken off ', 'quitado de ')) + favGroupName(g)); }
    catch (e) { if (showToast) showToast(e.message || Ls('Could not save the star.', 'No se pudo guardar la estrella.'), 'error'); }
    setBusy('');
  }
  return { isFav, toggle, canStar: st.canStar, loaded: !!st.at, busy, n: st.favs.length, nRes: st.favsRes.length, isBusy: (u, g) => busy === (u.id || u.email) + '|' + (g === 'residential' ? 'residential' : 'commercial') };
}
export default SuggestInv;
