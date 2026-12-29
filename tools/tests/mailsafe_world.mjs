/* A made-up GrayCo server for the mail tests: the shared lists, the private inbox table, the guard's counters, the mail service and the
   background function. Nothing leaves this computer. Used by test_MAILKEEP_fn.mjs (and the other mail-safety tests). */
import { createRequire } from 'module';
export function world(root, o = {}) {
  const w0 = {}, req = createRequire(import.meta.url), W = root + '/netlify/functions/';
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'DEPLOY_PRIME_URL', 'TWILIO_AUTH_TOKEN', 'TWILIO_ACCOUNT_SID', 'BID_INBOUND_SECRET', 'RESEND_INBOUND_SECRET', 'BID_INBOX_INLINE']) delete process.env[k];
  Object.assign(process.env, { SUPABASE_SERVICE_KEY: 't', SUPABASE_SERVICE_ROLE_KEY: 't', SUPABASE_URL: 'https://sb.test', CLAIM_INBOX_INLINE: '1', BID_INBOX_TOKEN: 'tok', URL: 'https://crm.test', RESEND_API_KEY: 'k' });
  if (o.phones) { const c = req('crypto'), e = c.createECDH('prime256v1'); e.generateKeys(); const k = b => b.toString('base64url'); w0.sub = { p256dh: k(e.getPublicKey()), auth: k(c.randomBytes(16)) }; const v = c.createECDH('prime256v1'); v.generateKeys();   /* made-up keys, so texts and phone pushes really go out (to nowhere) */
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+19015550100', VAPID_PUBLIC_KEY: k(v.getPublicKey()), VAPID_PRIVATE_KEY: k(v.getPrivateKey()) }); }
  if (o.at) { const R = Date, off = R.parse(o.at) - R.now(); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }   /* a work day, not the time the test happens to run (quiet hours) */
  const DB = {}, hits = {}, out = [], tables = {}, mails = {}, bg = [];
  const J = (v, st = 200, h = {}) => new Response(st === 204 ? null : JSON.stringify(v), { status: st, headers: { 'content-type': 'application/json', ...h } });
  const iso = v => { const s = String(v), m = /\.(\d+)/.exec(s), f = ((m ? m[1] : '') + '000000').slice(0, 6); return new Date(s).toISOString().slice(0, 19) + (Number(f) ? '.' + f.replace(/0+$/, '') : '') + '+00:00'; };
  const w = { phone: w0.sub, DB, hits, out, tables, mails, bg, req, W, iso, lat: () => 1 + Math.random() * 12, fault: null, mailFault: null, noBackground: false, writes: 0,
    put: (k, v, T = 'gc_kv') => { DB[T + ':' + k] = { value: v, updated_at: iso(new Date().toISOString()) }; },
    get: (k, T = 'gc_kv') => { let v = (DB[T + ':' + k] || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; } };
  const db = async (u, init, m) => {
    await new Promise(r => setTimeout(r, w.lat()));
    const f = w.fault && w.fault(m, u, init); if (f === 'throw') throw new TypeError('fetch failed'); if (f && f !== 'lost') return J({ message: 'fault' }, f);
    const done = r => { if (f === 'lost') throw new TypeError('fetch failed'); return r; };
    if (u.includes('/rpc/gc_guard_hit')) { const b = JSON.parse(init.body); hits[b.p_k] = (hits[b.p_k] || 0) + b.p_n; return J(hits[b.p_k]); }
    if (u.includes('/rpc/')) return J(null, 404);
    if (u.includes('/storage/')) return J({});
    if (u.includes('/auth/')) return /Bearer admin/.test(JSON.stringify(init.headers || {})) ? J({ email: 'boss@grayco-cs.com' }) : J({}, 401);
    const T = /rest\/v1\/([a-z_0-9]+)/i.exec(u)[1], q = new URL(u).searchParams, id = k => T + ':' + k;
    if (!/^(gc_kv|gc_lead_inbox_kv|gc_guard_kv)$/.test(T)) {
      if (T === 'gc_staff' && m === 'GET') return J([{ email: 'boss@grayco-cs.com', role: 'admin', active: true }]);
      tables[T] = tables[T] || []; if (m === 'POST') { const l = [].concat(JSON.parse(init.body)); if (T === 'gc_portal_msg' && l.some(x => tables[T].some(y => y.id === x.id))) return J({ code: '23505' }, 409); tables[T].push(...l); return done(J([], 201)); }
      if (m !== 'GET') return J([]); const eqs = [...q].filter(([, v]) => v.startsWith('eq.')); return J(tables[T].filter(x => eqs.every(([k, v]) => String(x[k]) === v.slice(3))));
    }
    if (m === 'GET') {
      const k = q.get('key') || ''; if (!k) return J([]);
      if (k.startsWith('in.')) return J(k.slice(4, -1).split(',').map(x => x.replace(/"/g, '')).filter(x => DB[id(x)]).map(x => ({ key: x, ...DB[id(x)] })));
      if (k.startsWith('like.')) { const p = k.slice(5).replace(/[*%].*/, ''), st = q.get('value->>st'); return J(Object.keys(DB).filter(x => x.startsWith(id(p))).map(x => ({ key: x.slice(T.length + 1), ...DB[x] })).filter(x => !st || st.slice(4, -1).split(',').includes((x.value || {}).st))); }
      const r = DB[id(k.replace(/^eq\./, ''))]; return J(r ? [{ key: k.slice(3), ...r }] : []);
    }
    const b = JSON.parse(init.body || '{}'); w.writes++;
    if (m === 'POST') { for (const x of [].concat(b)) { if (q.get('on_conflict') || !DB[id(x.key)]) DB[id(x.key)] = { value: x.value, updated_at: iso(x.updated_at || new Date().toISOString()) }; else return J({ code: '23505' }, 409); } return done(J([], 201)); }
    if (m === 'PATCH') { const k = (q.get('key') || '').slice(3), r = DB[id(k)], at = q.get('updated_at'); if (!r || (at && iso(at.slice(3)) !== r.updated_at)) return J([]); DB[id(k)] = { value: b.value, updated_at: iso(b.updated_at) }; return done(J([{ key: k, ...DB[id(k)] }])); }
    return J([]);
  };
  globalThis.fetch = async (u, init = {}) => {
    u = String((u && u.url) || u); const m = (init.method || 'GET').toUpperCase();
    if (u.startsWith('https://sb.test')) return db(u, init, m);
    if (u.startsWith('https://crm.test/.netlify/functions/bid-inbox-background')) { if (w.noBackground === 'refused') return J({}, 500); if (!w.noBackground) bg.push(w.B().backgroundHandler({ httpMethod: 'POST', headers: init.headers, body: init.body })); return new Response(null, { status: 202 }); }
    const e = /api\.resend\.com\/emails\/receiving\/([^/?]+)(\/attachments)?(?:\/([^/?]+))?/.exec(u), dl = /^https:\/\/files\.test\/([^/]+)\/(\d+)/.exec(u);
    if (e || dl) {
      await new Promise(r => setTimeout(r, w.lat())); const f = w.mailFault && w.mailFault(u); if (f) return J({ message: 'Too many requests' }, f, f === 429 ? { 'retry-after': '0.2' } : {});
      const M = mails[decodeURIComponent((e || dl)[1])]; if (!M) return J({}, 404);
      if (dl) return new Response(M.files[+dl[2]].buf, { status: 200 });
      const at = M.files.map((x, i) => ({ id: 'a' + i, filename: x.name, content_type: x.type, size: x.buf.length, download_url: 'https://files.test/' + M.id + '/' + i }));
      if (e[2]) return J({ data: at });
      return J({ id: M.id, from: M.from, to: [M.to], subject: M.subject, text: M.text, html: M.html, created_at: M.at, message_id: M.mid, headers: M.headers });
    }
    if (w.ai && u.startsWith('https://api.anthropic.com/')) return J(w.ai(JSON.parse(init.body)));   /* a made-up reader (test_ALERTMAIL_fn) */
    if (w.outFault && w.outFault(m, u)) throw new TypeError('fetch failed');
    out.push([m, u.slice(0, 80), init.body ? String(init.body).slice(0, 4000) : '']); return J({ id: 'x' });
  };
  w.B = () => req(W + 'bid-inbox.js');
  let n = 0;
  w.mail = (from, to, subject, text, files = [], x = {}) => { const id = 'em' + (++n) + 'x', mid = x.mid || '<m' + n + '@x.example>';
    mails[id] = { id, from, to, subject, text, files, mid, html: x.html, at: new Date().toISOString(), headers: { 'authentication-results': 'mx; spf=pass; dkim=pass header.d=' + from.replace(/^.*@|>$/g, '') + '; dmarc=pass', 'message-id': mid, ...(x.headers || {}) } };
    return { type: 'email.received', created_at: mails[id].at, data: { email_id: id, message_id: mid, from, to: [to], subject, created_at: mails[id].at, attachments: files.map((f, i) => ({ id: 'a' + i, filename: f.name, content_type: f.type, content_disposition: f.inline ? 'inline' : 'attachment' })) } }; };
  w.send = evt => w.B().handler({ httpMethod: 'POST', headers: {}, queryStringParameters: { token: 'tok' }, body: JSON.stringify(evt) }).then(r => ({ status: r.statusCode, body: JSON.parse(r.body || '{}') }));
  w.idle = async () => { while (bg.length) await Promise.all(bg.splice(0)); };
  w.admin = (method, body) => w.B().handler({ httpMethod: method, headers: { authorization: 'Bearer admin' }, queryStringParameters: { mailrecv: '1' }, body: body ? JSON.stringify(body) : '' }).then(r => ({ status: r.statusCode, body: JSON.parse(r.body || '{}') }));
  w.pdf = x => ({ name: 'invoice-' + x + '.pdf', type: 'application/pdf', buf: Buffer.from('%PDF-1.4\n%' + x + '\nInvoice ' + x + '\n%%EOF') });
  w.logo = { name: 'image001.png', type: 'image/png', inline: true, buf: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('logo'.repeat(300))]) };
  w.kept = (mark, skip = /mailin:|mg_|recv|mailcenter|mail_log|email_center|gc_guard/i) => Object.entries(DB).filter(([k]) => !skip.test(k)).reduce((s, [k, v]) => s + (JSON.stringify(v.value).split(mark).length > 1 ? 1 : 0), 0);
  w.rows = () => Object.entries(DB).filter(([k]) => k.includes(':mailin:')).map(([, v]) => v.value);
  w.put('users', []); w.put('projects', []); w.put('vendors', [{ id: 'V1', name: 'Sample Supply', email: 'billing@supply-example.com' }]); w.put('subs', [{ id: 'S1', name: 'Sample Drywall LLC', email: 'pat@sub-example.com' }]);
  for (const k of ['gc_office_tasks', 'gc_job_messages', 'gc_mail_money', 'gc_text_notes']) w.put(k, []);
  return w;
}
export const quiet = () => { const say = console.log.bind(console); console.log = () => {}; console.error = () => {}; console.warn = () => {}; return say; };
