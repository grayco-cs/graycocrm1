/* patch SUBSIMPLE3 (owner 12/17: "I want subs to schedule themselves, upload photos and post invoices in their portal, and see public bids
   and their own jobs. Make it VERY simple. Their profile has their data and documents, and that's really it.")
   The sub's bid site has three areas: 📢 Bids (open bids + 📄 My bids — the bid form is unchanged) · 🧰 My jobs (this file) · 👤 Profile.
   🧰 My jobs: each awarded job with three big buttons — 📅 Schedule · 📷 Add photos · 🧾 Send invoice — that open the job in the GrayCo
   Portal, already signed in (portal-access bids-handoff), straight on that step (#job=<id>&do=sched|photos|invoice): the portal's own
   "When I'm working here" card, its photo upload (GrayCo Photos, tagged with the sub) and its quick invoice. "➕ I'm working at a job not
   listed" opens the portal's address form (#selfjob). Pay, agreements and insurance (the old My Work page) stay one tap away.
   No new server calls: the job list is the existing my-work answer. No timers. */
import React, { useState, useEffect } from 'react';
import { api, portalHandoffUrl } from './auth.js';
import { PORTAL_URL } from './config.js';
import { curLang } from './i18n.jsx';
import { SubSubmittals } from './Submittals.jsx';   // 📑 what GrayCo asked for (shop drawings, product data …) shows on My jobs, not only behind 💵 Pay & agreements

const L = (en, es) => (curLang() === 'es' ? es : en);
const K = { text: '#1F2937', text2: '#4B5563', line: '#E5E7EB', red: '#B91C1C', gold: '#D4A017', goldSoft: '#FFF8E1', ink: '#0F1D2F' };
const big = { minHeight: 56, borderRadius: 12, border: `1px solid ${K.gold}`, background: K.gold, color: K.ink, fontWeight: 700, fontSize: 15, cursor: 'pointer', padding: '6px 8px', lineHeight: 1.15, width: '100%' };
const soft = { ...big, background: '#fff', border: `1px solid ${K.line}`, fontSize: 16 };

/* open the GrayCo Portal signed in, on that step — the hand-off code keeps the step (portal.html saves it through the sign-in) */
async function openPortal(tail) {
  let u = await portalHandoffUrl('');
  window.location.href = u ? u + '&' + tail : PORTAL_URL + '/#' + tail;
}
export function bidsTabs(isSub) {
  if (!isSub) return null;
  return [{ id: 'jobs', label: L('📢 Bids', '📢 Ofertas'), alias: ['myBids'] }, { id: 'myJobs', label: L('🧰 My jobs', '🧰 Mis trabajos'), alias: ['myWork'] }, { id: 'mySettings', label: L('👤 Profile', '👤 Perfil') }];
}
/* 📢 Bids: open bids · 📄 My bids — one switch above the two lists */
export function BidsSwitch({ view, setView }) {
  const pill = on => ({ minHeight: 44, padding: '0 16px', borderRadius: 999, border: `1px solid ${on ? K.ink : K.line}`, background: on ? K.ink : '#fff', color: on ? '#fff' : K.text, fontWeight: 700, fontSize: 15, cursor: 'pointer' });
  return (
    <div data-bids-switch="1" style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
      <button type="button" data-bids-sw="jobs" style={pill(view === 'jobs')} onClick={() => setView('jobs')}>{L('📢 Open bids', '📢 Ofertas abiertas')}</button>
      <button type="button" data-bids-sw="myBids" style={pill(view === 'myBids')} onClick={() => setView('myBids')}>{L('📄 My bids', '📄 Mis ofertas')}</button>
    </div>
  );
}
export function SubJobs({ setView }) {
  const [data, setData] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState('');
  useEffect(() => { let on = true; api('my-work', {}).then(d => { if (on) setData(d); }, e => { if (on) setErr(e.message || 'Could not load'); }); return () => { on = false; }; }, []);
  const go = async (key, tail) => { setBusy(key); try { await openPortal(tail); } finally { setTimeout(() => setBusy(''), 4000); } };
  const jobs = data && data.linked ? (data.jobs || []).filter(j => j.pid && /award|progress|schedul/i.test(j.status || '')) : [];
  return (
    <div className="fade-in" data-subjobs="1" style={{ maxWidth: 720 }}>
      <h2 style={{ fontSize: 22, margin: '0 0 6px', color: K.text }}>{L('🧰 My jobs', '🧰 Mis trabajos')}</h2>
      <div style={{ fontSize: 14, color: K.text2, marginBottom: 12, lineHeight: 1.45 }}>{L('Tap a job to put in your days, add photos or send your invoice.', 'Toque un trabajo para poner sus días, subir fotos o mandar su factura.')}</div>
      <button type="button" data-sj-open="1" style={{ ...soft, marginBottom: 14 }} disabled={busy === 'sj'} onClick={() => go('sj', 'selfjob')}>{L('➕ I\'m working at a job not listed', '➕ Estoy trabajando en un trabajo que no aparece')}</button>
      {err && <div style={{ color: K.red, marginBottom: 10 }}>{err}</div>}
      {!data && !err && <div style={{ color: K.text2, padding: 20 }}>{L('Loading…', 'Cargando…')}</div>}
      {data && !jobs.length && <div data-subjobs-none="1" style={{ color: K.text2, padding: '14px 0' }}>{L('No awarded jobs here yet. Jobs you added yourself are in the GrayCo Portal.', 'Todavía no hay trabajos adjudicados aquí. Los trabajos que agregó usted están en el Portal GrayCo.')}</div>}
      {jobs.map(j => (
        <div key={j.id} data-subjob={j.pid} style={{ border: `1px solid ${K.line}`, borderRadius: 14, padding: 14, marginBottom: 12, background: '#fff' }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: K.text }}>{j.job}{j.trade ? <span style={{ fontWeight: 400, color: K.text2 }}> · {j.trade}</span> : null}</div>
          {j.address && <div style={{ fontSize: 13, color: K.text2, marginTop: 2 }}>📍 {j.address}</div>}
          {j.shared && ((j.shared.photos || []).length || (j.shared.notes || []).length) ? (
            /* patch PHOTOSHARE: the photos + notes GrayCo picked when it awarded this job from 📷 Photos (signed links, no prices) */
            <div data-sj-shared="1" style={{ marginTop: 10, padding: 10, borderRadius: 12, background: K.goldSoft, border: `1px solid ${K.line}` }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: K.text, marginBottom: 6 }}>{L('📷 From GrayCo — photos & notes for this job', '📷 De GrayCo — fotos y notas de este trabajo')}</div>
              {(j.shared.notes || []).map((n, i) => (
                <div key={i} data-sj-note="1" style={{ fontSize: 14, color: K.text, background: '#fff', border: `1px solid ${K.line}`, borderRadius: 10, padding: '8px 10px', marginBottom: 6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {n.label ? <div style={{ fontSize: 12, color: K.text2, fontWeight: 700 }}>{n.label}</div> : null}{n.text}
                </div>
              ))}
              {(j.shared.photos || []).length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 6 }}>
                  {j.shared.photos.map((x, i) => (
                    <a key={i} data-sj-photo="1" href={x.f} target="_blank" rel="noopener noreferrer" style={{ display: 'block', aspectRatio: '1 / 1', borderRadius: 8, overflow: 'hidden', background: K.line }}>
                      <img src={x.t} alt={x.tag || L('Job photo', 'Foto del trabajo')} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
            <button type="button" data-sj-do="sched" style={big} disabled={!!busy} onClick={() => go(j.pid + 's', 'job=' + encodeURIComponent(j.pid) + '&do=sched')}>{L('📅 Schedule', '📅 Horario')}</button>
            <button type="button" data-sj-do="photos" style={big} disabled={!!busy} onClick={() => go(j.pid + 'p', 'job=' + encodeURIComponent(j.pid) + '&do=photos')}>{L('📷 Add photos', '📷 Subir fotos')}</button>
            <button type="button" data-sj-do="invoice" style={big} disabled={!!busy} onClick={() => go(j.pid + 'i', 'job=' + encodeURIComponent(j.pid) + '&do=invoice')}>{L('🧾 Send invoice', '🧾 Mandar factura')}</button>
          </div>
        </div>
      ))}
      <SubSubmittals onlyItems cardStyle={{ border: `1px solid ${K.line}`, borderRadius: 14, padding: 14, marginBottom: 12, background: '#fff' }} titleStyle={{ fontSize: 16, margin: '0 0 4px', color: K.text }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
        <button type="button" data-sj-all="1" style={soft} disabled={busy === 'all'} onClick={() => go('all', 'go=jobs')}>{L('📂 All my jobs (Portal)', '📂 Todos mis trabajos (Portal)')}</button>
        <button type="button" data-sj-pay="1" style={soft} onClick={() => setView('myWork')}>{L('💵 Pay & agreements', '💵 Pagos y contratos')}</button>
      </div>
    </div>
  );
}
export default SubJobs;
