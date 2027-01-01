/* patch BIDINBOX (owner 12/28: "all messages for jobs in bid portal i want a button up top so i can answer them, be able to click the project when we
   are reading message too so i can see what they are asking about easier too"). GrayCo staff only.
   💬 Messages: every question, message and plan request from subs and suppliers on every bid job, newest on top, "To answer" first; answered right
   here through the server's own door (action bid-inbox), which saves with the same code as the job page. Tap the project name → the job next to the
   message (computer) or over it (phone): dates, that sub's scope, the plans, the sheet the question names first.
   What is typed stays on this device until it went; the list keeps its place; nothing is marked by reading. Rules: /bidinbox-core.js. */
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import '../../bidinbox-core.js';   // window._gcBidInbox — the same rules as the server
import { api } from './auth.js';
import { direct, openFile, openDriveLink, expandBig, bigPrefetch, bigOk, uploadBlob, planTag } from './storage.js';
import { curLang, dloc, Tx, tradeName } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { text: '#1C1917', text2: '#64748B', line: '#EDE9E0', soft: '#F5F3EE', gold: '#D4A017', goldDk: '#8A6206', goldSoft: '#FFF4D6', green: '#15803D', greenSoft: '#F0FDF4', red: '#B91C1C' };
const core = () => window._gcBidInbox;
const MANY = 12, PAGE = 40;

export function inboxEntries(o) { return o.box ? core().entries(o) : []; }
export function inboxWaiting(l) { return core().waiting(l); }

/* ── what is typed: kept on this device per person until it was sent ── */
const dKey = u => 'gc_bidinbox_drafts:' + u;
function readDrafts(u) { try { const d = JSON.parse(localStorage.getItem(dKey(u)) || '{}') || {}, old = Date.now() - 60 * 864e5; Object.keys(d).forEach(k => { if (!d[k] || !(d[k].at > old)) delete d[k]; }); return d; } catch (e) { return {}; } }
function keepDrafts(u, d) { try { localStorage.setItem(dKey(u), JSON.stringify(d)); } catch (e) { /* the page still has it */ } }
function newMid() { const b = new Uint8Array(8); crypto.getRandomValues(b); return 'msg_' + Date.now().toString(36) + Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); }

const when = v => { try { return v ? new Date(v).toLocaleString(dloc(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; } catch (e) { return ''; } };
const dayOf = (d, tm) => { const x = /^(\d{4}-\d{2}-\d{2})/.exec(String(d || '')); if (!x) return ''; let s = new Date(x[1] + 'T12:00:00').toLocaleDateString(dloc(), { weekday: 'short', month: 'short', day: 'numeric' });
  const h = /^(\d{1,2}):(\d{2})/.exec(String(tm || '')); if (h) s += ', ' + (+h[1] % 12 || 12) + ':' + h[2] + (+h[1] < 12 ? ' AM' : ' PM'); return s; };
function waits(at) { const w = core().waitText(at); if (curLang() !== 'es') return w === 'just now' ? 'New' : 'Waiting ' + w; return w === 'just now' ? 'Nuevo' : 'Espera ' + w.replace(/minutes?/, 'min').replace(/hours?/, 'h').replace(/days?/, 'días'); }
function dueWord(job) {
  const d = String((job && job.bidDueDate) || '').slice(0, 10); if (!/^\d{4}/.test(d)) return { t: Ls('No bid date', 'Sin fecha'), c: C.text2 };
  const n = Math.round((Date.parse(d + 'T12:00:00') - new Date().setHours(12, 0, 0, 0)) / 864e5);
  return { t: (n < 0 ? Ls('Bid was due ', 'La oferta venció ') : Ls('Bid due ', 'Oferta para ')) + dayOf(d) + (n === 0 ? Ls(' (today)', ' (hoy)') : n === 1 ? Ls(' (tomorrow)', ' (mañana)') : ''), c: n >= 0 && n <= 2 ? C.red : C.text2 };
}

function B({ kind, style, ...p }) {
  const k = { main: { background: C.gold, color: C.text, border: '1px solid ' + C.gold }, plain: { background: '#fff', color: C.text, border: '1px solid #D6D1C4' }, link: { background: 'none', color: C.goldDk, border: '1px solid transparent', padding: '8px 6px' } }[kind || 'plain'];
  return <button type="button" {...p} style={{ minHeight: 40, padding: '8px 14px', borderRadius: 10, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: p.disabled ? 'default' : 'pointer', opacity: p.disabled ? 0.55 : 1, ...k, ...style }} />;
}
function Files({ files }) {
  const l = (files || []).filter(f => f && f.dataUrl); if (!l.length) return null;
  return <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>{l.map((f, i) => <a key={i} data-bi-file="1" href={f.dataUrl} target="_blank" rel="noopener noreferrer"
    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.text, border: '1px solid ' + C.line, borderRadius: 8, padding: '6px 10px', textDecoration: 'none', background: '#fff' }}>
    {/^image\/(png|jpe?g|gif|webp)/.test(f.type || '') && /^(https:|data:image)/.test(f.dataUrl) ? <img src={f.dataUrl} alt="" loading="lazy" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6 }} /> : '📎'} {f.name}</a>)}</div>;
}
function openPlan(p, jobId) { openFile(p.dataUrl || '', p.name, { fileRef: p.fileRef, jobId, page: p.page }); }

/* ── the job a message is about ── */
function Project({ job, e, users, invites, loadPlans, onBack, onWhole, phone }) {
  const [plans, setPlans] = useState(null), [all, setAll] = useState(false), [bad, setBad] = useState(false), [pages, setPages] = useState([]);
  const get = () => { setBad(false); setPlans(null); if (!(job.plans || []).length) { setPlans([]); return; } loadPlans(job.id).then(l => { setPlans(l || []); if (!(l || []).length) setBad(true); }, () => { setPlans([]); setBad(true); }); };
  useEffect(() => { get(); setAll(false); }, [job.id]);   // eslint-disable-line
  const sub = users.find(u => u.id === e.subId) || {}, em = String(sub.email || '').toLowerCase();
  const trades = [...(sub.trades || []), ...invites.filter(i => i.jobId === job.id && em && String(i.email || '').toLowerCase() === em).flatMap(i => i.trades || [])];
  const scopes = core().scopesFor(job, trades, (a, b) => !!(window._gcTrades && window._gcTrades.same(a, b, window._gcTradesVocab)));
  const said = core().sheets(e.text).length ? e.text : [e.text, ...(e.earlier || []).filter(h => !h.us).map(h => h.text)].join('\n');   /* this message names a sheet → only that one; else what they named before */
  const list = plans && plans.length ? plans : [], named = core().plansFor(said, list);
  /* the sheet sits inside one big plan set: the page the plan reader found it on (asked once, when no file carries that number) */
  const ask = list.length > 0 && !named.length && core().sheets(said).length ? said : '';
  useEffect(() => { let on = true; setPages([]); if (ask) api('bid-inbox', { op: 'job', jobId: job.id, text: ask }).then(r => { if (on) setPages(r.pages || []); }, () => {}); return () => { on = false; }; }, [job.id, ask]);   // eslint-disable-line
  const rest = list.filter(p => !named.includes(p)), show = all ? rest : rest.slice(0, 8), w = job.siteWalk && job.siteWalk.date ? job.siteWalk : null;
  const Row = ({ l, v, c }) => v ? <div style={{ display: 'flex', gap: 10, padding: '5px 0', fontSize: 14 }}><span style={{ flex: '0 0 118px', color: C.text2 }}>{l}</span><span style={{ fontWeight: 600, color: c || C.text }}>{v}</span></div> : null;
  const H = { fontSize: 13, fontWeight: 800, color: C.text2, margin: '18px 0 6px' }, d = dueWord(job);
  const Plan = ({ p, big }) => <button type="button" data-bi-plan={p.name} data-bi-page={p.page || undefined} onClick={() => openPlan(p, job.id)} style={{ display: 'block', width: '100%', textAlign: 'left', minHeight: 40, padding: '9px 12px', marginBottom: 6, borderRadius: 8, border: '1px solid ' + (big ? C.gold : C.line), background: big ? C.goldSoft : '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: big ? 800 : 500, color: C.text, cursor: 'pointer', overflowWrap: 'anywhere' }}>📐 {p.page ? [p.no, p.title].filter(Boolean).join(' ') + ' — ' + Ls('page ', 'página ') + p.page + Ls(' of ', ' de ') + p.name : p.name}</button>;
  return <aside data-bi-project={job.id} role="region" aria-label={job.title} style={phone ? { position: 'fixed', inset: 0, zIndex: 900, background: '#fff', overflow: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 16px 28px' }
    : { position: 'sticky', top: 12, alignSelf: 'start', maxHeight: 'calc(100vh - 24px)', overflow: 'auto', background: '#fff', border: '1px solid ' + C.line, borderRadius: 14, padding: '0 18px 18px' }}>
    <div style={{ position: 'sticky', top: 0, background: '#fff', padding: '10px 0', display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap', borderBottom: '1px solid ' + C.line, zIndex: 1 }}>
      <B kind="link" data-bi-back="1" onClick={onBack}>{Ls('← Back to messages', '← Volver a los mensajes')}</B>
      <B data-bi-whole="1" onClick={onWhole}>{Ls('Open the whole job', 'Abrir todo el trabajo')}</B>
    </div>
    <h2 style={{ margin: '14px 0 2px', fontSize: 20, lineHeight: 1.25, color: C.text, overflowWrap: 'anywhere' }}>{job.title}</h2>
    {job.address && <div style={{ fontSize: 14, color: C.text2, marginBottom: 6 }}>{job.address}</div>}
    <div style={{ background: C.soft, borderRadius: 10, padding: '10px 12px', margin: '10px 0', fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 150, overflow: 'auto' }}><b>{e.company}:</b> {e.text || Ls('Asks for the plans', 'Pide los planos')}</div>
    <Row l={Ls('Bid due', 'Oferta para')} v={dayOf(job.bidDueDate, job.bidDueTime) || Ls('No date yet', 'Sin fecha')} c={d.c === C.red ? C.red : ''} />
    <Row l={Ls('Questions due', 'Preguntas hasta')} v={dayOf(job.questionsDue)} />
    <Row l={Ls('Site walk', 'Visita al sitio')} v={w ? dayOf(w.date, w.time) + (w.mandatory ? Ls(' (must attend)', ' (obligatoria)') : '') + (w.location ? ' · ' + w.location : '') : ''} />
    {named.length + pages.length > 0 && <><div style={H}>{Ls('The sheet they mean', 'La hoja que mencionan')}</div><div data-bi-named="1">{named.concat(pages).map(p => <Plan key={(p.fileRef || p.name) + (p.page || '')} p={p} big />)}</div></>}
    <div style={H}>{scopes.length ? Ls('Scope for their trade', 'Alcance de su oficio') : Ls('Scope', 'Alcance')}</div>
    <div data-bi-scope="1" style={{ fontSize: 14, lineHeight: 1.5 }}>{scopes.length ? scopes.map((x, i) => <div key={i} style={{ marginBottom: 10 }}><b>{tradeName(x.trade)}</b><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text}</div></div>)
      : <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{job.scope || Ls('No scope written yet.', 'Todavía no hay alcance.')}</div>}</div>
    <div style={H}>{Ls('Plans', 'Planos')}{list.length ? ' (' + list.length + ')' : ''}</div>
    {plans === null && <div style={{ fontSize: 14, color: C.text2 }}>{Ls('Getting the plans…', 'Cargando los planos…')}</div>}
    {bad && <div style={{ fontSize: 14, color: C.text2 }}>{Ls('The plans did not load.', 'Los planos no cargaron.')} <B kind="link" onClick={get}>{Ls('Try again', 'Intentar de nuevo')}</B></div>}
    {plans && !bad && !list.length && !(job.plansLinks || []).length && <div style={{ fontSize: 14, color: C.text2 }}>{Ls('No plans posted yet.', 'Todavía no hay planos.')}</div>}
    {show.map(p => <Plan key={p.fileRef || p.name} p={p} />)}
    {rest.length > show.length && <B kind="link" onClick={() => setAll(true)}>{Ls('Show all ', 'Ver todos ') + rest.length}</B>}
    {(job.plansLinks || []).map((l, i) => { const u = typeof l === 'string' ? l : (l && l.url); return u && /^https?:/.test(u) ? <a key={i} href={u} target="_blank" rel="noopener noreferrer" onClick={ev => openDriveLink(ev, u, (l && l.label) || '', job.id)} style={{ display: 'block', padding: '9px 0', fontSize: 14, color: C.goldDk, fontWeight: 700 }}>🔗 {(l && l.label) || Ls('Plan link', 'Enlace de planos')}</a> : null; })}
  </aside>;
}

/* ── one question, message or plan request ── */
function Entry({ e, job, t, draft, put, setDraft, run, busy, err, taken, onProject, onOff, open, upload, needLabel }) {
  const [hist, setHist] = useState(false), [again, setAgain] = useState(false), [held, setHeld] = useState(false);   /* held: he is in the box right now */
  const d = dueWord(job), q = e.kind === 'question', m = e.kind === 'message', p = e.kind === 'planreq', a = e.answer, file = useRef(null);
  const kind = q ? Ls('Question', 'Pregunta') : m ? Ls('Message', 'Mensaje') : Ls('Asks for ', 'Pide ') + e.needs.map(needLabel).join(', ');
  /* words typed here never leave the screen by themselves: a colleague answered or put it away meanwhile → the box stays, with what can be done now */
  const txt = draft || '', no = busy || !txt.trim(), mine = (!!txt.trim() || held) && !put, late = !m && !!(a || taken), writing = late ? mine : e.off && !a ? mine : !a || again || mine;
  const said = a || (taken && { text: taken.text, by: taken.by, at: taken.at });
  const go = async how => { if (await run(how)) { setAgain(false); setHeld(false); } }, away = on => { setHeld(false); onOff(on); };
  return <article data-bi={e.key} data-bi-kind={e.kind} data-bi-waiting={e.waiting ? '1' : '0'} style={{ background: '#fff', border: '1px solid ' + (open ? C.gold : C.line), boxShadow: open ? '0 0 0 2px ' + C.goldSoft : 'none', borderRadius: 14, padding: 16, marginBottom: 14 }}>
    <button type="button" data-bi-open="1" title={Ls('See the project', 'Ver el proyecto')} onClick={onProject} style={{ display: 'block', background: 'none', border: 0, padding: '2px 0 4px', margin: 0, textAlign: 'left', fontFamily: 'inherit', fontSize: 18, fontWeight: 800, color: C.text, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: C.gold, textUnderlineOffset: 4, overflowWrap: 'anywhere', lineHeight: 1.3 }}>{job.title || e.jobId} <span aria-hidden="true" style={{ color: C.goldDk }}>›</span></button>
    <div style={{ fontSize: 14, color: C.text, marginBottom: 2 }}><b>{e.company}</b>{e.person && e.person !== e.company ? ' · ' + e.person : ''}{e.supplier ? ' · ' + Ls('supplier', 'proveedor') : ''}</div>
    <div style={{ fontSize: 13, color: C.text2, display: 'flex', gap: '2px 12px', flexWrap: 'wrap' }}><span>{kind}{q && e.num ? ' Q' + e.num : ''}</span>{e.waiting ? <b data-bi-wait="1" style={{ color: C.goldDk }}>{waits(e.since)}</b> : <span>{when(e.at)}</span>}<span style={{ color: d.c, fontWeight: d.c === C.red ? 700 : 400 }}>{d.t}</span></div>
    {e.text ? <div data-bi-text="1" style={{ fontSize: 16, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '10px 0 0' }}><Tx text={e.text} jobId={e.jobId} /></div> : null}
    <Files files={e.files} />
    {e.earlier.length > 0 && <div style={{ marginTop: 6 }}><B kind="link" data-bi-earlier="1" aria-expanded={hist} onClick={() => setHist(!hist)}>{(hist ? '▾ ' : '▸ ') + Ls('Earlier', 'Antes') + ' (' + e.earlier.length + ')'}</B>
      {hist && <div data-bi-hist="1" style={{ borderLeft: '3px solid ' + C.line, paddingLeft: 12 }}>{e.earlier.map((h, i) => <div key={i} style={{ fontSize: 14, marginBottom: 8 }}><span style={{ color: C.text2, fontSize: 12 }}>{(h.us ? (h.by || 'GrayCo') : (e.person || e.company)) + ' · ' + when(h.at)}</span><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{h.text || (h.req ? Ls('Asked for ', 'Pidió ') + (h.needs || []).map(needLabel).join(', ') : '')}</div><Files files={h.files} /></div>)}</div>}</div>}
    {said && <div data-bi-answer="1" style={{ background: C.greenSoft, borderRadius: 10, padding: '10px 12px', marginTop: 12, fontSize: 14 }}>
      <div style={{ fontWeight: 700, color: C.green }}>✓ {a && a.how === 'plans' ? Ls('The plans were posted', 'Se publicaron los planos') : a && a.how === 'sent' ? Ls('Plans sent', 'Planos enviados') + (said.by ? Ls(' by ', ' por ') + said.by : '') : (said.by || 'GrayCo') + Ls(' answered', ' respondió') + (a && a.all ? Ls(' everyone bidding', ' a todos') : '')}{said.at ? ' · ' + when(said.at) : ''}</div>
      {said.text && <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{said.text}</div>}
      {e.more.map((x, i) => <div key={x.id || i} data-bi-more-said="1" style={{ marginTop: 8 }}><div style={{ fontWeight: 700, color: C.green }}>✓ {x.by}{m ? '' : Ls(' wrote to them', ' les escribió')}{x.at ? ' · ' + when(x.at) : ''}</div><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{x.text}</div></div>)}
      {q && a && e.notice === 'waiting' && <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><B kind="main" data-bi-approve="1" disabled={busy} onClick={() => go('approve')}>{t.approveNotice}</B><span style={{ fontSize: 13, color: C.text2 }}>{Ls('They see it on the bid site now; the e-mail waits for you.', 'Ya la ven en el sitio; el correo espera su aprobación.')}</span></div>}
      {q && a && e.notice === 'sent' && <div style={{ fontSize: 13, color: C.text2 }}>{t.noticeSent}</div>}
    </div>}
    {e.off && !a && <div data-bi-offline="1" style={{ marginTop: 10, fontSize: 14, color: C.text2 }}>{Ls('No answer needed', 'Sin respuesta')} · {e.off.by} · {when(e.off.at)} <B kind="link" data-bi-on="1" disabled={busy} onClick={() => away(false)}>{Ls('Bring back', 'Recuperar')}</B></div>}
    {writing && <div style={{ marginTop: 12 }}>
      {late && !err && txt.trim() && <div data-bi-late="1" style={{ fontSize: 14, fontWeight: 700, color: C.goldDk, marginBottom: 6 }}>{Ls('Your words. Not sent, kept for you here.', 'Su texto. No se envió; está guardado aquí.')}</div>}
      <textarea data-bi-box="1" aria-label={Ls('Your answer', 'Su respuesta')} rows={txt.length > 160 ? 5 : 2} value={txt} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} onChange={x => setDraft(x.target.value)} placeholder={Ls('Your answer', 'Su respuesta')}
        style={{ width: '100%', boxSizing: 'border-box', minHeight: 64, padding: '10px 12px', borderRadius: 10, border: '1px solid #D6D1C4', fontFamily: 'inherit', fontSize: 16, lineHeight: 1.4, resize: 'vertical', background: '#fff', color: C.text }} />
      {err && <div role="alert" data-bi-err="1" style={{ color: C.red, fontSize: 14, margin: '4px 0' }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
        {late && <><B kind="main" data-bi-do="late" disabled={no} onClick={() => go('late')}>{Ls('Send as a message', 'Enviar como mensaje')}</B><B kind="link" data-bi-do="clear" disabled={busy} onClick={() => { setHeld(false); setDraft(''); }}>{Ls('Remove my words', 'Quitar mi texto')}</B></>}
        {q && !late && <><B kind="main" data-bi-do="private" disabled={no} onClick={() => go('private')}>{Ls('Answer them', 'Responderle')}</B><B data-bi-do="public" disabled={no} onClick={() => go('public')}>{Ls('Answer everyone bidding', 'Responder a todos')}</B></>}
        {m && <B kind="main" data-bi-do="send" disabled={no} onClick={() => go('send')}>{taken || a && !again ? Ls('Send mine too', 'Enviar también') : Ls('Send', 'Enviar')}</B>}
        {p && !late && <><B kind="main" data-bi-do="reply" disabled={no} onClick={() => go('reply')}>{Ls('Send', 'Enviar')}</B>
          <input ref={file} type="file" multiple style={{ display: 'none' }} data-bi-upload="1" onChange={x => { const l = Array.from(x.target.files || []); x.target.value = ''; upload(l); }} />
          <B data-bi-do="upload" disabled={busy} onClick={() => file.current && file.current.click()}>{Ls('⬆ Upload plans', '⬆ Subir planos')}</B><B data-bi-do="sent" disabled={busy} onClick={() => go('sent')}>{Ls('Mark sent', 'Marcar enviado')}</B></>}
        {!a && !late && !e.off && <B kind="link" data-bi-do="off" disabled={busy} onClick={() => away(true)}>{Ls('No answer needed', 'Sin respuesta')}</B>}
        {busy && <span style={{ fontSize: 13, color: C.text2 }}>{busy === 'upload' ? Ls('Uploading…', 'Subiendo…') : Ls('Sending…', 'Enviando…')}</span>}
      </div></div>}
    {!writing && err && <div role="alert" data-bi-err="1" style={{ color: C.red, fontSize: 14, marginTop: 6 }}>{err}</div>}
    {m && a && !writing && <B kind="link" data-bi-again="1" onClick={() => setAgain(true)}>{Ls('Write to them again', 'Escribirles otra vez')}</B>}
  </article>;
}

/* keep: a ref the app holds — filter, search, place in the list, the open project — so coming back finds everything as it was */
export function BidInbox({ t, entries, jobs, users, invites, user, box, keep, put, setBox, reload, onWhole, loadPlans, needLabel, allRe, showToast }) {
  const K = keep.current, [, again] = useState(0), draw = () => again(n => n + 1);
  const [drafts, setDraftsRaw] = useState(() => readDrafts(user.id)), dRef = useRef(drafts);
  const [busy, setBusy] = useState({}), lock = useRef({}), [err, setErr] = useState({}), [taken, setTaken] = useState({}), [more, setMore] = useState(PAGE);
  const [wide, setWide] = useState(() => window.innerWidth >= 900);
  useEffect(() => { const f = () => setWide(window.innerWidth >= 900); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const byId = useMemo(() => { const m = {}; jobs.forEach(j => { m[j.id] = j; }); return m; }, [jobs]);
  const byKey = {}; entries.forEach(e => { byKey[e.key] = e; });
  const waiting = inboxWaiting(entries), tab = K.tab || 'wait', q = K.q || '';
  /* the list of this visit: what waits; an answered one stays in its place until he leaves. New ones come in on top when he is at the top, else behind one button. */
  const typed = e => { const x = dRef.current[e.key]; return !!(x && !x.put && (x.t || '').trim()); };
  if (!K.order) K.order = entries.filter(e => e.waiting || typed(e)).map(e => e.key);   /* his own unsent words are never out of sight */
  const fresh = waiting.filter(e => !K.order.includes(e.key));
  const atTop = () => window.scrollY < 160 && !(document.activeElement && document.activeElement.tagName === 'TEXTAREA');
  if (fresh.length && (!K.order.length || atTop())) { K.order = [...fresh.map(e => e.key), ...K.order]; fresh.length = 0; }
  const find = e => { const s = q.trim().toLowerCase(); return !s || [(byId[e.jobId] || {}).title, (byId[e.jobId] || {}).address, e.company, e.person, e.text].join(' ').toLowerCase().includes(s); };
  const base = tab === 'wait' ? K.order.map(k => byKey[k]).filter(Boolean) : entries, list = base.filter(find), showQ = !!q || base.length > MANY;
  const oldest = waiting.length > 1 ? waiting.reduce((a, b) => b.since < a.since ? b : a) : null;
  const go = key => { const i = list.findIndex(e => e.key === key); if (i >= more) setMore(i + PAGE); setTimeout(() => { const el = document.querySelector('[data-bi="' + CSS.escape(key) + '"]'); if (el) el.scrollIntoView({ block: 'center' }); }, 60); };
  useLayoutEffect(() => { if (K.back) { const b = K.back; K.back = null; setMore(b.more || PAGE); setTimeout(() => window.scrollTo(0, b.y), 0); } }, []);   // eslint-disable-line
  useEffect(() => { if (K.project && !byKey[K.project]) { K.project = ''; draw(); } });   // eslint-disable-line

  function setDraft(k, v) { const d = { ...dRef.current }; if (v) d[k] = { ...(d[k] || { mid: newMid() }), t: v, at: Date.now(), put: false }; else delete d[k]; dRef.current = d; setDraftsRaw(d); keepDrafts(user.id, d); setErr(x => ({ ...x, [k]: '' })); }
  const failed = e => e && e.offline ? Ls('Not sent: there is no signal. Your words are kept — tap again when you are back.', 'No se envió: no hay señal. Su texto está guardado — toque de nuevo.') : (e && e.message) || Ls('Not sent. Try again.', 'No se envió. Intente de nuevo.');
  async function run(e, how) {
    if (lock.current[e.key]) return false; lock.current[e.key] = true; let went = false;   /* a double tap is one answer */
    const dr = dRef.current[e.key] || {}, text = (dr.t || '').trim(); setBusy(b => ({ ...b, [e.key]: how })); setErr(x => ({ ...x, [e.key]: '' }));
    const col = how === 'late' ? 'messages' : e.kind === 'question' ? 'questions' : e.kind === 'message' ? 'messages' : 'planreqs';
    const body = how === 'approve' ? { op: 'answer', approve: true } : how === 'late' ? { op: 'message', of: e.kind, text, mid: dr.mid } : e.kind === 'question' ? { op: 'answer', text, all: how === 'public' } : e.kind === 'message' ? { op: 'message', text, mid: dr.mid, also: !!(taken[e.key] || e.answer) } : { op: 'planreq', act: how, text };
    try {
      const r = await direct(col, () => api('bid-inbox', { id: e.id, ...body }));
      went = true; if (r.record) put(col, r.record);
      if (how !== 'approve' && (dRef.current[e.key] || {}).t === dr.t) setDraft(e.key, '');
      setTaken(x => ({ ...x, [e.key]: null }));
      showToast(how === 'approve' ? t.noticeSent : how === 'public' ? Ls('Everyone bidding sees it now.', 'Ya la ven todos.') : how === 'sent' ? Ls('Marked sent.', 'Marcado.') : e.company + Ls(' sees it on the bid site now.', ' ya lo ve en el sitio.'));
    } catch (x) {
      const a = x && x.data && x.data.answered;
      if (a) { if (x.data.record) put(col, x.data.record); setTaken(z => ({ ...z, [e.key]: a })); setErr(z => ({ ...z, [e.key]: (a.by || 'GrayCo') + Ls(' answered this just before you. Yours was not sent.', ' respondió justo antes. La suya no se envió.') })); }
      else setErr(z => ({ ...z, [e.key]: failed(x) }));
    }
    lock.current[e.key] = false; setBusy(b => ({ ...b, [e.key]: '' })); return went;
  }
  /* he put it away himself: his half-typed words rest with it (Bring back shows them) */
  function rest(k, put) { const x = dRef.current[k]; if (!x) return; const d = { ...dRef.current, [k]: { ...x, put } }; dRef.current = d; setDraftsRaw(d); keepDrafts(user.id, d); }
  async function off(e, on) {
    if (lock.current[e.key]) return; lock.current[e.key] = true; setBusy(b => ({ ...b, [e.key]: 'off' }));
    try { const r = await api('bid-inbox', { op: on ? 'off' : 'on', k: e.offKey }); rest(e.key, on); setBox(b => ({ ...b, off: (b.off || []).filter(x => x.k !== e.offKey).concat(on ? [r.off] : []) })); if (!on && !K.order.includes(e.key)) K.order = [e.key, ...K.order]; }
    catch (x) { setErr(z => ({ ...z, [e.key]: x && x.offline ? Ls('Not saved: there is no signal. Tap again.', 'No se guardó: no hay señal.') : failed(x) })); }
    lock.current[e.key] = false; setBusy(b => ({ ...b, [e.key]: '' }));
  }
  /* the same upload as "Upload plans" on the job (sorted by trade, the request closes and they are told as before) */
  async function upload(e, files) {
    if (!files.length || lock.current[e.key]) return; lock.current[e.key] = true; setBusy(b => ({ ...b, [e.key]: 'upload' })); setErr(x => ({ ...x, [e.key]: '' }));
    let n = 0, adds = 0; const no = [];
    try {
      files = await expandBig(files, m => showToast(m)); bigPrefetch(files);
      for (const f of files) {
        if (!allRe.test(f.name)) { no.push(f.name + ' ' + t.badType); continue; }
        if (f.size > 50 * 1024 * 1024 && !bigOk()) { no.push(f.name + ' ' + t.tooBig); continue; }
        const r = await api('plans-import', { jobId: e.jobId, fileRef: await uploadBlob(f, f.name), name: f.name, size: f.size, planSet: planTag(f) });
        n += (r.added || []).length + (r.scoped || []).length; adds += (r.addenda || []).length; (r.skipped || []).forEach(x => no.push(x.name + ' (' + x.why + ')'));
      }
      showToast((n ? t.plansUploaded.replace('{n}', n) : '') + (adds ? ' ' + Ls('An addendum is posted from the job page.', 'Una adenda se publica desde el trabajo.') : '') + (no.length ? ' ' + t.plansSkipped + ': ' + no.slice(0, 4).join(', ') : ''), n ? undefined : 'error');
      if (n) await reload(['jobs', 'planreqs', 'messages']);
    } catch (x) { setErr(z => ({ ...z, [e.key]: (x && x.message) || Ls('Not uploaded. Try again.', 'No se subió. Intente de nuevo.') })); }
    lock.current[e.key] = false; setBusy(b => ({ ...b, [e.key]: '' }));
  }
  const pe = K.project ? byKey[K.project] : null, pj = pe && byId[pe.jobId];
  const side = pj && <Project job={pj} e={pe} users={users} invites={invites} loadPlans={loadPlans} phone={!wide} onBack={() => { const k = K.project; K.project = ''; draw(); if (!wide) return; go(k); }}
    onWhole={() => { K.back = { y: window.scrollY, more }; onWhole(pj); }} />;
  const tabB = (id, l, n) => <button key={id} type="button" data-bi-tab={id} aria-pressed={tab === id} onClick={() => { K.tab = id; K.order = null; setMore(PAGE); draw(); }} style={{ border: '1px solid ' + (tab === id ? '#B45309' : C.line), background: tab === id ? '#FFFBEB' : '#fff', color: tab === id ? '#92400E' : C.text, borderRadius: 999, minHeight: 40, padding: '7px 16px', cursor: 'pointer', fontWeight: 700, fontSize: 14, fontFamily: 'inherit' }}>{l} ({n})</button>;
  return <div data-bidinbox="1">
    <h1 style={{ margin: '0 0 14px', fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: C.text }}>{Ls('Messages', 'Mensajes')}</h1>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
      {tabB('wait', Ls('To answer', 'Por responder'), waiting.length)}{tabB('all', Ls('All', 'Todos'), entries.length)}
      {showQ && <input type="search" data-bi-q="1" value={q} onChange={x => { K.q = x.target.value; draw(); }} placeholder={Ls('Find a job, company or word', 'Buscar trabajo, empresa o palabra')} style={{ flex: '1 1 220px', minWidth: 0, minHeight: 40, boxSizing: 'border-box', padding: '8px 12px', borderRadius: 10, border: '1px solid #D6D1C4', fontFamily: 'inherit', fontSize: 16 }} />}
    </div>
    {tab === 'wait' && oldest && core().waitText(oldest.since).includes('day') && <button type="button" data-bi-oldest={oldest.key} onClick={() => { K.q = ''; draw(); go(oldest.key); }} style={{ display: 'block', background: 'none', border: 0, padding: '0 0 12px', fontFamily: 'inherit', fontSize: 14, color: C.goldDk, fontWeight: 700, cursor: 'pointer', textAlign: 'left' }}>{Ls('Longest wait: ', 'La que más espera: ') + core().waitText(oldest.since) + ' — ' + ((byId[oldest.jobId] || {}).title || '') + ' ↓'}</button>}
    {fresh.length > 0 && tab === 'wait' && <B data-bi-new="1" style={{ position: 'sticky', top: 8, zIndex: 5, marginBottom: 12, background: C.goldSoft, borderColor: C.gold }} onClick={() => { K.order = [...fresh.map(e => e.key), ...K.order]; draw(); window.scrollTo(0, 0); }}>⬆ {fresh.length === 1 ? Ls('1 new message', '1 mensaje nuevo') : fresh.length + Ls(' new messages', ' mensajes nuevos')}</B>}
    {box.err && <div role="alert" style={{ color: C.red, fontSize: 14, marginBottom: 12 }}>{Ls('The messages did not load.', 'Los mensajes no cargaron.')} <B kind="link" onClick={() => reload(['bidinbox'])}>{Ls('Try again', 'Intentar de nuevo')}</B></div>}
    <div style={{ display: 'grid', gap: 18, gridTemplateColumns: side && wide ? 'minmax(0, 1fr) minmax(340px, 420px)' : 'minmax(0, 1fr)' }}>
      <div style={{ minWidth: 0, maxWidth: side && wide ? undefined : 860 }}>
        {!list.length && !box.err && <div data-bi-empty="1" style={{ background: '#fff', border: '1px solid ' + C.line, borderRadius: 14, padding: '28px 18px', textAlign: 'center', color: C.text2, fontSize: 16 }}>{q ? Ls('Nothing found.', 'No se encontró nada.') : tab === 'wait' ? Ls('All answered.', 'Todo respondido.') : Ls('No messages yet.', 'Todavía no hay mensajes.')}</div>}
        {list.slice(0, more).map(e => <Entry key={e.key} e={e} job={byId[e.jobId] || {}} t={t} draft={(drafts[e.key] || {}).t} put={(drafts[e.key] || {}).put} setDraft={v => setDraft(e.key, v)} run={how => run(e, how)} busy={busy[e.key]} err={err[e.key]} taken={taken[e.key]}
          open={K.project === e.key} onProject={() => { K.project = e.key; draw(); }} onOff={on => off(e, on)} upload={l => upload(e, l)} needLabel={needLabel} />)}
        {list.length > more && <B data-bi-more="1" onClick={() => setMore(more + PAGE)}>{Ls('Show more', 'Ver más')} ({list.length - more})</B>}
      </div>
      {side}
    </div>
  </div>;
}
