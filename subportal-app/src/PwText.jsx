/* patch BIDPATH PWTEXT (owner 12/16: "No limit for trying to sign in just let them reset password to their phones on file").
   On the sign-in card: "📱 Text me a code to reset" — small at first, BIG after 3 wrong passwords. It texts a 6-digit code to the phone
   already on file (shown masked "…1234"; the sub never types a number), then the code + a new password sets it and signs them in
   (stay signed in). No phone on file → the code comes by e-mail (the server says so). Never a lockout; no dialogs. */
import React, { useState } from 'react';
import { curLang } from './i18n.jsx';
import { api, signInWithSession } from './auth.js';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { text: '#1F2937', text2: '#4B5563', line: '#E5E7EB', green: '#065F46', greenBg: '#ECFDF5', red: '#B91C1C', soft: '#F9FAFB', gold: '#B8860B' };
const inp = { width: '100%', boxSizing: 'border-box', padding: '12px 12px', fontSize: 16, border: '1px solid ' + C.line, borderRadius: 8, marginTop: 6 };

export function PwTextReset({ email, wrong, onSignedIn, onNeedEmail }) {
  const [step, setStep] = useState('idle');   // idle | sending | code | saving
  const [info, setInfo] = useState(null);     // { masked, sent, message }
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const big = wrong >= 3;
  async function send() {
    setErr('');
    if (!String(email || '').includes('@')) { setErr(Ls('Type your e-mail above first.', 'Escriba su e-mail arriba primero.')); if (onNeedEmail) onNeedEmail(); return; }
    setStep('sending');
    try {
      const r = await api('pw-text-start', { email: String(email).trim().toLowerCase(), lang: curLang() }, { anonymous: true });
      if (!r || r.ok === false) { setErr((r && r.error) || Ls('The code could not be sent. Call GrayCo 901-585-0944.', 'No se pudo enviar el código. Llame a GrayCo 901-585-0944.')); setStep('idle'); return; }
      setInfo(r); setStep(r.sent === 'none' ? 'idle' : 'code');
    } catch (e) { setErr(e.message || Ls('Could not reach GrayCo. Check the internet connection and tap again.', 'No se pudo conectar con GrayCo. Revise el internet y toque otra vez.')); setStep('idle'); }
  }
  async function save() {
    setErr('');
    if (!/^\d{6}$/.test(code.replace(/\s+/g, ''))) { setErr(Ls('Type the 6-digit code from the text.', 'Escriba el código de 6 dígitos del texto.')); return; }
    if (pw.length < 8) { setErr(Ls('Pick a new password of at least 8 characters.', 'Elija una contraseña nueva de al menos 8 caracteres.')); return; }
    setStep('saving');
    try {
      const r = await api('pw-text-verify', { email: String(email).trim().toLowerCase(), code: code.replace(/\s+/g, ''), password: pw }, { anonymous: true });
      if (!r || r.ok === false) { setErr((r && r.error) || Ls('That did not work — try again.', 'No funcionó — intente otra vez.')); setStep('code'); return; }
      if (r.signedIn && r.session) {
        const res = await signInWithSession(r.session);
        if (res.user) { onSignedIn(res.user); return; }
        setErr(res.message || Ls('Your new password is saved — sign in with it now.', 'Su contraseña nueva está guardada — entre con ella ahora.')); setStep('idle'); return;
      }
      setErr(r.message || Ls('Your new password is saved — sign in with it now.', 'Su contraseña nueva está guardada — entre con ella ahora.')); setStep('idle');
    } catch (e) { setErr(e.message || Ls('Could not reach GrayCo. Your code still works for 10 minutes — tap Save again.', 'No se pudo conectar con GrayCo. Su código sirve 10 minutos — toque Guardar otra vez.')); setStep('code'); }
  }
  if (step === 'code' || step === 'saving') {
    return (
      <div data-pwtext="code" style={{ background: C.greenBg, border: '1px solid #A7F3D0', borderRadius: 10, padding: 14, marginBottom: 16, color: C.text }}>
        <div data-pwtext-sent={info && info.sent} style={{ fontWeight: 800, fontSize: 15 }}>
          {info && info.sent === 'text' ? <>📱 {Ls('Code texted to ', 'Código enviado por texto al ')}<span data-pwtext-masked="1">{info.masked}</span></> : <>📧 {Ls('Code e-mailed', 'Código enviado por e-mail')}</>}
        </div>
        {info && info.message && <div style={{ fontSize: 13, color: C.text2, marginTop: 4 }}>{info.message}</div>}
        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginTop: 10 }}>{Ls('6-digit code', 'Código de 6 dígitos')}
          <input data-pwtext-code="1" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={e => setCode(e.target.value)} style={inp} /></label>
        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginTop: 10 }}>{Ls('New password', 'Contraseña nueva')}
          <input data-pwtext-pw="1" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} style={inp} /></label>
        {err && <div data-pwtext-err="1" role="alert" style={{ color: C.red, fontWeight: 700, marginTop: 8 }}>{err}</div>}
        <button type="button" data-pwtext-save="1" disabled={step === 'saving'} onClick={save} style={{ width: '100%', marginTop: 12, padding: '13px 14px', borderRadius: 8, border: 'none', background: C.green, color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
          {step === 'saving' ? Ls('Saving…', 'Guardando…') : Ls('Save password & sign in', 'Guardar contraseña y entrar')}</button>
        <button type="button" data-pwtext-again="1" disabled={step === 'saving'} onClick={send} style={{ width: '100%', marginTop: 8, padding: 8, background: 'transparent', border: 'none', color: C.text2, fontWeight: 600, cursor: 'pointer' }}>{Ls('Send a new code', 'Enviar otro código')}</button>
      </div>
    );
  }
  return (
    <div data-pwtext="idle" style={{ marginBottom: 16 }}>
      <button type="button" data-pwtext-start="1" data-pwtext-big={big ? '1' : '0'} disabled={step === 'sending'} onClick={send} style={big
        ? { width: '100%', padding: '14px 14px', borderRadius: 10, border: 'none', background: C.gold, color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer' }
        : { width: '100%', padding: '8px', borderRadius: 8, border: '1px solid ' + C.line, background: C.soft, color: C.text, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
        {step === 'sending' ? Ls('Sending…', 'Enviando…') : '📱 ' + Ls('Text me a code to reset', 'Envíenme un código por texto')}</button>
      {info && info.sent === 'none' && <div data-pwtext-none="1" style={{ fontSize: 13, color: C.text2, marginTop: 6 }}>{info.message}</div>}
      {err && <div data-pwtext-err="1" role="alert" style={{ color: C.red, fontWeight: 700, marginTop: 6 }}>{err}</div>}
    </div>
  );
}
