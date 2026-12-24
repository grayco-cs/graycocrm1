// test_ADDRSIGN_fn.mjs [repo] — patch ADDRSIGN (12/24): somebody still signed in from before with only the job address + the last 4 digits can look at
// the job, but cannot sign or turn down a paper: the signing pages ask for a sign-in with the 6-digit code first. Real functions, made-up job, nothing leaves here.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), W = await import(pathToFileURL(build + '/tools/tests/custportal_world.mjs').href);
Object.assign(process.env, { SUPABASE_URL: W.SB, SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY || 'made-up', RESEND_API_KEY: 're_made_up' }); delete process.env.PORTAL_MAIL_OFF;
const { S, TABLES: T } = W, say = console.log, R = []; console.log = console.warn = () => {};
const ok = (n, c, i) => { R.push(!!c); say((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); };
const call = W.handlerCall, at = () => new Date(Date.now()).toISOString(), CO2 = 'sr_' + S.pid + '_change_order_CO2', state = () => (W.get('gc_sign_requests') || []).find(x => x.id === CO2).status;
const paper = () => ({ action: 'sign', projectId: S.pid, id: CO2, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: at() }, strokes: [[[10, 10], [60, 50], [120, 20]]] });
/* a sign-in as the site made it before: how 'mark' (row av:), 'log' (only the address log), 'code' (row av: = code), '' (e-mail / own password) */
const sess = how => { const t = W.tok(), id = W.sha(t); (T.gc_portal_session = T.gc_portal_session || []).push({ id, kind: 'customer', ident: 'x', links: [S.link], created_at: at(), expires_at: '2027-12-01T00:00:00Z', revoked: false });
  if (how === 'mark' || how === 'code') (T.gc_portal_lock = T.gc_portal_lock || []).push({ id: 'av:' + id, fails: how === 'mark' ? 1 : 2, updated_at: at() });
  if (how === 'log') T.gc_lead_inbox_kv = (T.gc_lead_inbox_kv || []).filter(r => r.key !== 'gc_portal_addr_log').concat({ key: 'gc_portal_addr_log', value: [{ at: at(), ok: true, how: 'last4' }] });
  return { 'x-portal-session': t }; };
const fresh = () => { W.seedSample(); W.resetCaches(); W.RESEND.length = 0; };
try {
  for (const how of ['mark', 'log']) { fresh(); const h = sess(how), v = await call('portal-sign', { action: 'view', projectId: S.pid }, h), r = await call('portal-sign', paper(), h);
    ok('1 ' + how + ': the change order shows, signing asks for a sign-in with the code; nothing signed, nothing sent', v.data.items.some(x => x.id === CO2 && x.status === 'pending') && r.status === 403 && r.data.needCode && /6-digit code/.test(r.data.error) && state() === 'pending' && !W.RESEND.length, [v.status, r]);
    const no = await call('portal-sign', { action: 'decline', projectId: S.pid, id: CO2, reason: 'Not wanted' }, h); ok('1b ' + how + ': saying no to the paper asks for the code too, the paper still waits', no.status === 403 && no.data.needCode && state() === 'pending' && !W.RESEND.length, no);
    const o = [await call('selections', { action: 'sign', projectId: S.pid, choiceIds: ['x'], name: 'Sample Customer', agree: true }, h), await call('selections', { action: 'pick', projectId: S.pid, picks: [], name: 'Sample Customer', agree: true }, h), await call('walkthrough', { action: 'sign', projectId: S.pid, name: 'Sample Customer', agree: true }, h)];
    ok('2 ' + how + ': the same for selections and the final walkthrough', o.every(x => x.status === 403 && x.data.needCode), o);
    ok('3 ' + how + ': the job still opens', (await call('portal', { action: 'view', projectId: S.pid }, h)).data.ok); }
  { fresh(); const J = W.get('projects'), pay = (h) => call('portal', { action: 'payapp-approve', projectId: S.pid, id: 'PA1', name: 'Sample Customer' }, h); J.find(p => p.id === S.pid).type = 'Commercial'; W.put('projects', J); W.resetCaches();
    (T.gc_lead_inbox_kv = T.gc_lead_inbox_kv || []).push({ key: 'gc_gcp_jobs', updated_at: at(), value: { [S.pid]: { payapps: [{ id: 'PA1', number: '1', amount: 5000, status: 'sent' }], cos: [], rfis: [], log: [] } } }); const st = () => { const v = T.gc_lead_inbox_kv.find(x => x.key === 'gc_gcp_jobs').value; return (typeof v === 'string' ? JSON.parse(v) : v)[S.pid].payapps[0].status; }, r = await pay(sess('mark')), a = st(), q = await pay(sess('code'));
    ok('3b a commercial job: approving a pay app asks for the code too; with a code sign-in it is approved as before', r.status === 403 && r.data.needCode && a === 'sent' && q.data.ok && st() === 'approved', [r, a, q]); }
  { fresh(); const h = sess('mark'), r = await call('portal-sign', paper(), { ...h, 'x-portal-token': W.tok() + 'x' }), q = await call('portal-sign', paper(), { ...h, 'x-portal-token': W.tok() });
    ok('4 a made-up link beside that sign-in opens no way around', r.status === 403 && r.data.needCode && !q.data.ok && state() === 'pending', [r, q]); }
  { fresh(); const h = sess('mark'), f = globalThis.fetch; globalThis.fetch = (u, o) => /gc_portal_lock/.test(String(u)) ? Promise.resolve(new Response('no', { status: 500 })) : f(u, o);
    const r = await call('portal-sign', paper(), h); globalThis.fetch = f; ok('5 the mark cannot be read just now: "try again", not signed', r.status === 503 && state() === 'pending', r); }
  { fresh(); sess('mark'); await call('portal-access', { action: 'addr-signin', address: '123 Sample St', last4: '0123' }); const v = await call('portal-access', { action: 'addr-code-verify', address: '123 Sample St', last4: '0123', code: W.lastCode() });
    const r = await call('portal-sign', paper(), { 'x-portal-session': v.data.session }); ok('6 signed in again with the address and the code: the same person signs', v.data.session && r.data.ok && state() === 'signed', [v, r]); }
  for (const [n, h] of [['a sign-in with a code from before', () => sess('code')], ['an e-mail / own password sign-in', () => sess('')], ['the link we sent', () => ({ 'x-portal-token': S.link })]]) { fresh(); T.gc_portal_lock = []; const r = await call('portal-sign', paper(), h()); ok('7 ' + n + ' signs as before', r.data.ok && state() === 'signed', r); }
  { fresh(); const r = await call('portal-sign', { action: 'decline', projectId: S.pid, id: CO2, reason: 'Not wanted' }, sess('')); ok('8 saying no from an e-mail / own password sign-in works as before', r.data.ok && state() === 'declined', [r, state()]); }
} catch (e) { ok('threw ' + (e && e.stack || e), false); }
const f = R.filter(x => !x).length; say('ADDRSIGN ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
